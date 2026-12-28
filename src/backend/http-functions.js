// /src/backend/http-functions.js
// V12 canonical Wix HTTP-function entry point: Alexandra, Travel Info, WhatsApp and Duffel endpoints.
// Wix registers these endpoints from this exact filename.

import { ok, badRequest, forbidden, serverError } from "wix-http-functions";
import {
  verifyAlexandraGatewayTokenCore,
  getSupportWorkflowTrustedCore,
  createSupportCaseTrustedCore,
  updateSupportCaseTrustedCore,
  getHumanSupportAvailabilityCore,
  requestHumanHandoffTrustedCore
} from "backend/SKANDI_CORE/customerSupport";
import { verifyAndRecordDuffelAssistantWebhookCore } from "backend/SKANDI_CORE/duffelAssistant";
import { verifyWhatsAppWebhookChallengeCore, receiveWhatsAppWebhookCore } from "backend/SKANDI_CORE/whatsAppCustomerCare";
import { receiveTwilioWhatsAppCore, receiveTwilioWhatsAppStatusCore } from "backend/SKANDI_CORE/twilioWhatsApp";
import { alexandraTravelInfoQuery } from "backend/SKANDI_CORE/alexandraTravelInfo";
import { getStoreEmailRecommendationsCore } from "backend/SKANDI_CORE/storefront";
import { authorizeStoreCartRecovery, processStoreCartRecovery } from "backend/SKANDI_CORE/storeCartRecovery";

function header(request, name) {
  const lowerName = String(name || "").toLowerCase();
  try {
    if (typeof request?.headers?.get === "function") return request.headers.get(name) || request.headers.get(lowerName) || "";
  } catch (_) {}
  const headers = request?.headers || {};
  return headers[name] || headers[lowerName] || headers[Object.keys(headers).find(key => String(key).toLowerCase() === lowerName)] || "";
}
function bearer(request) {
  const value = String(header(request, "authorization") || "").trim();
  return /^Bearer\s+/i.test(value) ? value.replace(/^Bearer\s+/i, "").trim() : "";
}
async function jsonBody(request) {
  try {
    if (typeof request?.body?.json === "function") return await request.body.json();
    if (typeof request?.body?.text === "function") return JSON.parse(await request.body.text());
    if (typeof request?.body === "string") return JSON.parse(request.body);
    if (request?.body && typeof request.body === "object") return request.body;
  } catch (_) {}
  return {};
}
function responseBody(value) {
  return {
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
    body: JSON.stringify(value)
  };
}

// A Wix automation authenticates here after its delay. The endpoint never
// returns customer information, checkout contents, links or rendered HTML.
export async function post_skandiStoreCartRecovery(request) {
  try {
    const raw = await request.body.text();
    if (raw.length > 8192) return badRequest(responseBody({ ok: false, error: "REQUEST_TOO_LARGE" }));
    let input;
    try { input = JSON.parse(raw); }
    catch (_) { return badRequest(responseBody({ ok: false, error: "INVALID_JSON" })); }
    if (!input || typeof input !== "object" || Array.isArray(input)) {
      return badRequest(responseBody({ ok: false, error: "INVALID_REQUEST" }));
    }
    const token = bearer(request) || input.automationToken;
    if (!await authorizeStoreCartRecovery(token)) {
      return forbidden(responseBody({ ok: false, error: "UNAUTHORIZED" }));
    }
    const fields = Object.keys(input).filter(key => key !== "automationToken" && key !== "mode");
    const supported = [
      ["abandonedCheckoutId"],
      ["checkoutId", "contactId"],
      ["contact_id", "checkout_url", "created_date"]
    ].some(expected => expected.length === fields.length &&
      expected.every(key => fields.includes(key) && typeof input[key] === "string"));
    if (!supported ||
        (input.mode !== undefined && !["preview", "send"].includes(input.mode))) {
      return badRequest(responseBody({ ok: false, error: "INVALID_REQUEST" }));
    }
    return ok(responseBody(await processStoreCartRecovery(input)));
  } catch (error) {
    const code = error?.recoveryCode || "CART_RECOVERY_SERVICE_UNAVAILABLE";
    if (error?.status === 400 && error?.recoveryCode) return badRequest(responseBody({ ok: false, error: code }));
    console.error("[SKANDI Cart Recovery]", { code });
    return serverError(responseBody({ ok: false, error: code }));
  }
}
async function authorized(request) {
  const token = bearer(request);
  if (!token) return false;
  try { await verifyAlexandraGatewayTokenCore(token); return true; } catch (_) { return false; }
}
async function run(request, handler) {
  if (!await authorized(request)) return forbidden(responseBody({ ok: false, error: "UNAUTHORIZED" }));
  try {
    const body = await jsonBody(request);
    return ok(responseBody(await handler(body || {})));
  } catch (error) {
    const code = String(error?.code || error?.message || "SUPPORT_GATEWAY_ERROR").slice(0, 120);
    if (/REQUIRED|INVALID|EMPTY/i.test(code)) return badRequest(responseBody({ ok: false, error: code }));
    console.error("[R-007.3 Alexandra Support Gateway]", { code });
    return serverError(responseBody({ ok: false, error: code }));
  }
}
export function post_alexandraSupportWorkflow(request) {
  return run(request, body => getSupportWorkflowTrustedCore(body));
}
export function post_alexandraTravelInfo(request) {
  return run(request, alexandraTravelInfoQuery);
}

export function post_alexandraCreateSupportCase(request) {
  return run(request, body => createSupportCaseTrustedCore(body));
}
export function post_alexandraUpdateSupportCase(request) {
  return run(request, body => updateSupportCaseTrustedCore(body));
}
export function post_alexandraHumanSupportAvailability(request) {
  return run(request, () => getHumanSupportAvailabilityCore());
}
export function post_alexandraRequestHumanHandoff(request) {
  return run(request, body => requestHumanHandoffTrustedCore(body));
}

// Configure Duffel's existing test/live webhook subscriptions to include
// assistant.conversation.updated; do NOT register a second webhook for the same mode.
export async function post_duffelAssistantWebhook(request) {
  try {
    // Signature calculation requires the original, unparsed raw request body.
    const raw = typeof request?.body?.text === "function" ? await request.body.text() : "";
    const signature = header(request, "X-Duffel-Signature");
    const result = await verifyAndRecordDuffelAssistantWebhookCore(raw, signature);
    return ok(responseBody(result));
  } catch (cause) {
    const code = String(cause?.code || "ASSISTANT_WEBHOOK_FAILED").slice(0, 100);
    if (code === "ASSISTANT_WEBHOOK_UNAUTHORIZED") return forbidden(responseBody({ ok: false, error: code }));
    if (/INVALID|BAD_JSON|BAD_MODE/.test(code)) return badRequest(responseBody({ ok: false, error: code }));
    console.error("[Duffel Assistant webhook]", { code });
    return serverError(responseBody({ ok: false, error: code }));
  }
}

// Meta WhatsApp Cloud API: webhook GET challenge and HMAC-authenticated POST events.
// Register https://www.skanditravels.com/_functions/skandiWhatsAppWebhook in Meta.
export async function get_skandiWhatsAppWebhook(request) {
  const q = request?.query || {};
  try {
    const challenge = await verifyWhatsAppWebhookChallengeCore({
      mode: String(q["hub.mode"] || ""),
      token: String(q["hub.verify_token"] || ""),
      challenge: String(q["hub.challenge"] || "")
    });
    return ok({ headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" }, body: challenge });
  } catch (error) {
    return forbidden(responseBody({ ok: false, error: "WHATSAPP_WEBHOOK_VERIFICATION_FAILED" }));
  }
}
export async function post_skandiWhatsAppWebhook(request) {
  try {
    // Verification needs the exact bytes Meta signed: do not parse before HMAC verification.
    const raw = typeof request?.body?.text === "function" ? await request.body.text() : "";
    const signature = header(request, "X-Hub-Signature-256");
    const result = await receiveWhatsAppWebhookCore(raw, signature);
    return ok(responseBody(result));
  } catch (error) {
    const code = String(error?.code || "WHATSAPP_WEBHOOK_FAILED").slice(0, 140);
    if (code === "WHATSAPP_WEBHOOK_UNAUTHORIZED" || code === "WHATSAPP_WABA_ID_MISMATCH" || code === "WHATSAPP_PHONE_ID_MISMATCH") {
      return forbidden(responseBody({ ok: false, error: "WHATSAPP_WEBHOOK_UNAUTHORIZED" }));
    }
    if (/WHATSAPP_WEBHOOK_(?:BAD_JSON|BODY_INVALID|OBJECT_INVALID)|WHATSAPP_INBOUND_(?:ID_INVALID|TIMESTAMP_INVALID)/.test(code)) {
      return badRequest(responseBody({ ok: false, error: code }));
    }
    console.error("[WhatsApp Customer Care] Signed webhook processing failed", { code });
    // A transient failure must not be falsely acknowledged; Meta may retry.
    return serverError(responseBody({ ok: false, error: "WHATSAPP_WEBHOOK_RETRY_REQUIRED" }));
  }
}

async function twilioWhatsAppWebhook(request, receive) {
  try {
    const url = String(request.url || "");
    const queryStart = url.indexOf("?");
    await receive({
      raw: await request.body.text(),
      signature: header(request, "X-Twilio-Signature"),
      contentType: header(request, "Content-Type"),
      query: queryStart === -1 ? "" : url.slice(queryStart)
    });
    return ok({ headers: { "Content-Type": "text/xml; charset=utf-8", "Cache-Control": "no-store" }, body: "<Response/>" });
  } catch (error) {
    if (error?.code === "TWILIO_WHATSAPP_UNAUTHORIZED") return forbidden(responseBody({ ok: false, error: "UNAUTHORIZED" }));
    if (error?.code === "TWILIO_WHATSAPP_BAD_REQUEST") return badRequest(responseBody({ ok: false, error: "INVALID_REQUEST" }));
    console.error("[Twilio WhatsApp] Webhook processing failed.", { code: error?.code || "TWILIO_WHATSAPP_WEBHOOK_FAILED" });
    return serverError(responseBody({ ok: false, error: "TWILIO_WHATSAPP_WEBHOOK_FAILED" }));
  }
}

export function post_skandiTwilioWhatsAppInbound(request) {
  return twilioWhatsAppWebhook(request, receiveTwilioWhatsAppCore);
}

export function post_skandiTwilioWhatsAppStatus(request) {
  return twilioWhatsAppWebhook(request, receiveTwilioWhatsAppStatusCore);
}

// Read-only public product suggestions for Wix's Send HTTP request automation action.
// Only product_id and line_items are read. No recipient details or recovery URL are required.
export async function post_skandiStoreEmailRecommendations(request) {
  try {
    const body = await jsonBody(request);
    const result = await getStoreEmailRecommendationsCore({
      product_id: body.product_id,
      line_items: body.line_items === undefined ? [] : body.line_items
    });
    return ok(responseBody(result));
  } catch (error) {
    const code = String(error?.code || error?.message || "STORE_EMAIL_RECOMMENDATIONS_UNAVAILABLE");
    if (/^STORE_EMAIL_(?:PRODUCT_ID|LINE_ITEMS)_INVALID$/.test(code)) {
      return badRequest(responseBody({ ok: false, error: code }));
    }
    console.error("[Store email recommendations] Catalog/provider read failed");
    return serverError(responseBody({ ok: false, error: "STORE_EMAIL_RECOMMENDATIONS_UNAVAILABLE" }));
  }
}
