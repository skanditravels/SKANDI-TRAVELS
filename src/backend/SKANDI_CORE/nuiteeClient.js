// Server-only Nuitée Connect v3 transport. Never forward provider bodies or credentials
// into web errors, analytics or logs. A booking or cancellation is never replayed here.
import { fetch } from "wix-fetch";
import { elevate } from "wix-auth";
import { secrets } from "wix-secrets-backend.v2";

const readSecret = elevate(secrets.getSecretValue);
const API = "https://api.liteapi.travel/v3.0";
const BOOK = "https://book.liteapi.travel/v3.0";

export function nuiteeError(code, publicMessage, status = 409, outcomeUnknown = false) {
  return Object.assign(new Error(publicMessage), { provider:"Nuitee", code, status, publicMessage, outcomeUnknown });
}
async function secret(name) {
  let raw;
  try { raw = await readSecret(name); } catch (_) { /* Do not surface the Wix error. */ }
  const value = String(typeof raw === "string" ? raw : raw?.value || "").trim();
  if (!value) throw nuiteeError("SECRET_CONFIGURATION_ERROR", "The hotel connection is not configured.", 503);
  return value;
}

export async function nuiteeClient() {
  const key = await secret("NUITEE_API_KEY");
  if (!/^(prod|sandbox|sand)_[A-Za-z0-9._-]+$/.test(key))
    throw nuiteeError("SECRET_CONFIGURATION_ERROR", "The hotel connection is not configured.", 503);
  const live = key.startsWith("prod_");

  async function settlement() {
    if (!live) return "ACC_CREDIT_CARD";
    // Stripe remains the traveler payment processor. The agency chooses how
    // to settle with Nuitée separately, never from a browser-provided value.
    const method = await secret("NUITEE_PAYMENT_METHOD");
    if (!["WALLET", "CREDIT", "ACC_CREDIT_CARD"].includes(method))
      throw nuiteeError("SECRET_CONFIGURATION_ERROR", "Hotel settlement is not configured.", 503);
    return method;
  }

  async function request(path, method, body, timeoutMs, mutation = false) {
    let timer;
    const run = async () => {
      const response = await fetch(path, {
        method, redirect:"error", headers: { "X-API-Key":key, "Content-Type":"application/json", Accept:"application/json" },
        ...(body ? { body:JSON.stringify(body) } : {})
      });
      let json;
      try { json = JSON.parse(await response.text()); } catch (_) { /* Treat invalid success as unknown. */ }
      const status = Number(response.status);
      const reason = String(json?.error?.code || "");
      if (!response.ok || json?.error) {
        // Duplicate clientReference, timeouts and non-definitive errors may refer to an existing booking.
        if (mutation && (reason === "4005" || ![400,401,403,404,422].includes(status) || !json?.error))
          throw nuiteeError("NUITEE_OUTCOME_UNKNOWN", "The hotel reservation requires verification. Do not retry.", 409, true);
        if (status === 401 || status === 403) throw nuiteeError("NUITEE_UNAUTHORIZED", "The hotel connection is not authorized.", status);
        if (status === 429) throw nuiteeError("NUITEE_RATE_LIMIT", "The hotel service is busy. Try again shortly.", 429);
        if (reason === "2001" || status === 409 || status === 410)
          throw nuiteeError("STAY_RATE_REQUIRED", "This room or its terms have changed. Search again.");
        throw nuiteeError("NUITEE_REQUEST_FAILED", "The hotel provider could not complete the request.", status >= 400 ? status : 502);
      }
      if (!json || json.data == null || (typeof json.sandbox === "boolean" && json.sandbox === live))
        throw nuiteeError("NUITEE_INVALID_RESPONSE", "The hotel provider could not verify this request.", 502, mutation);
      return json;
    };
    try {
      return await Promise.race([run(), new Promise((_, reject) => {
        timer = setTimeout(() => reject(nuiteeError("NUITEE_TIMEOUT", "The hotel service took too long to respond.", 504, mutation)), timeoutMs);
      })]);
    } catch (error) {
      if (error?.provider === "Nuitee") throw error;
      throw nuiteeError("NUITEE_CONNECTION_ERROR", "The hotel connection was interrupted.", 502, mutation);
    } finally { clearTimeout(timer); }
  }

  function bookingPath(id) {
    if (!/^[A-Za-z0-9_-]{1,130}$/.test(id || "")) throw nuiteeError("STAY_BOOKING_NOT_FOUND", "Invalid hotel booking reference.");
    return BOOK + "/bookings/" + encodeURIComponent(id);
  }
  return {
    live, settlement,
    rates: body => request(API + "/hotels/rates", "POST", body, 20000),
    prebook: offerId => request(BOOK + "/rates/prebook", "POST", { offerId, usePaymentSdk:false }, 25000),
    book: body => request(BOOK + "/rates/book", "POST", body, 55000, true),
    retrieve: id => request(bookingPath(id), "GET", null, 18000),
    cancel: id => request(bookingPath(id), "PUT", null, 40000, true)
  };
}
