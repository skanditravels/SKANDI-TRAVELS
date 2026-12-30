// /src/pages/ALTEA Reservations.ly2n8.js
// SKANDI Backend Base 1.0 — B-011.28 ALTEA Reservations service isolation.
//
// Wix page boundary only.
// Keep ledger, service and supplier reads independent of ticketing and email.
// All mutations continue through their original SiteMember entry points.
//
// HTML Embed: #alteaReservationsEmbed


import { handleReservationWork, handleReservationSearch } from "backend/SKANDI_CORE/reservationDesk.web";
import { readReservationServices } from "backend/SKANDI_CORE/reservationServices.web";
import { readReservationOrders } from "backend/SKANDI_CORE/reservationOrders.web";
import wixLocation from "wix-location-frontend";
import { handleReservationsAction } from "backend/SKANDI_CORE/reservations.web";


const EMBED_ID = "#alteaReservationsEmbed";
const STAFF_LOGIN_PATH = "/riaintra";
const CHILD_SOURCE = "SKANDI_DUFFEL_RESERVATIONS";
const PARENT_SOURCE = "SKANDI_WIX_PARENT";
const VERSION = "B-011.28-ALTEA-RESERVATIONS";


function parse(value) {
  if (typeof value === "string") {
    try {
      return JSON.parse(value);
    } catch (_) {
      return null;
    }
  }
  return value && typeof value === "object" ? value : null;
}


function cleanRequestId(value) {
  const requestId = String(value || "");
  return /^[A-Za-z0-9_-]{1,100}$/.test(requestId) ? requestId : "";
}


function cleanActionType(value) {
  const type = String(value || "").trim().toUpperCase();
  return /^[A-Z0-9_]{3,100}$/.test(type) ? type : "";
}


function postToEmbed(embed, type, payload = {}, requestId = "") {
  embed.postMessage({
    source: PARENT_SOURCE,
    type,
    payload,
    requestId,
    timestamp: new Date().toISOString()
  });
}


function errorCode(error) {
  const raw = String(
    error?.code ||
    error?.details?.applicationError?.code ||
    error?.message ||
    "ALTEA_ACTION_FAILED"
  ).toUpperCase();


  return raw.match(/[A-Z][A-Z0-9_]{2,80}/)?.[0] || "ALTEA_ACTION_FAILED";
}


function publicMessage(error, fallback = "The reservation action could not be completed.") {
  const raw =
    error?.publicMessage ||
    error?.details?.applicationError?.data?.message ||
    error?.details?.applicationError?.message ||
    error?.message ||
    fallback;


  const text = String(raw).trim();
  if (!text || /unable to handle the request/i.test(text)) {
    return fallback;
  }


  return text.slice(0, 600);
}


function progressFor(type) {
  const messages = {
    DUFFEL_APP_READY: "Connecting to live travel providers…",
    DUFFEL_SEARCH_OFFERS: "Searching live airline offers…",
    DUFFEL_REFRESH_OFFER: "Refreshing price and availability…",
    DUFFEL_GET_SEAT_MAPS: "Loading live seat maps…",
    DUFFEL_PREPARE_PAYMENT: "Preparing secure payment…",
    DUFFEL_LIST_ORDERS: "Loading supplier orders…",
    DUFFEL_GET_ORDER: "Retrieving supplier order…",
    DUFFEL_CREATE_ORDER: "Creating supplier order…",
    DUFFEL_CREATE_CANCELLATION: "Calculating cancellation terms…",
    DUFFEL_CONFIRM_CANCELLATION: "Confirming cancellation…",
    DUFFEL_SEARCH_ORDER_CHANGES: "Searching airline change options…",
    DUFFEL_CREATE_ORDER_CHANGE: "Creating pending airline change…",
    DUFFEL_GET_ORDER_CHANGE: "Loading pending airline change…",
    DUFFEL_PREPARE_CHANGE_PAYMENT: "Preparing secure change payment…",
    DUFFEL_CONFIRM_ORDER_CHANGE: "Confirming supplier order change…",
    DUFFEL_SEARCH_STAYS: "Searching live hotel stays…",
    DUFFEL_FETCH_STAY_RATES: "Loading live room rates…",
    DUFFEL_QUOTE_STAY: "Confirming hotel price and availability…",
    DUFFEL_CREATE_STAY_BOOKING: "Creating hotel booking…",
    DUFFEL_GET_STAY_BOOKING: "Retrieving hotel booking…",
    DUFFEL_CANCEL_STAY_BOOKING: "Cancelling hotel booking…",
    DUFFEL_SEARCH_CARS: "Searching live car rentals…",
    DUFFEL_QUOTE_CAR: "Confirming car price and availability…",
    DUFFEL_PREPARE_CAR_CARD: "Preparing secure supplier card entry…",
    DUFFEL_CREATE_CAR_BOOKING: "Creating car-rental booking…",
    DUFFEL_GET_CAR_BOOKING: "Retrieving car-rental booking…",
    DUFFEL_CANCEL_CAR_BOOKING: "Cancelling car-rental booking…",
    ALTEA_GENERATE_DOCUMENT: "Generating SKANDI document…",
    ALTEA_SEND_MANIFEST: "Generating operations manifest…"
  };


  return messages[type] || "";
}


function isProviderAction(type) {
  return type.startsWith("DUFFEL_");
}


async function dispatchAction(type, payload = {}) {
  let result;
  if (type === "ALTEA_SEARCH_BOOKINGS") result = await handleReservationSearch(payload);
  else if (type === "ALTEA_AGENT_WORK") result = await handleReservationWork(payload);
  else if (type === "DUFFEL_APP_READY" || type === "DUFFEL_LIST_ORDERS") {
    result = await readReservationOrders({ type, payload });
  } else if (["ALTEA_UNIFIED_BOOTSTRAP", "ALTEA_GET_BOOKING", "ALTEA_TRANSFER_DCS_BOOTSTRAP", "INVENTORY_SEARCH_SELLABLE"].includes(type)) {
    result = await readReservationServices({ type, payload });
  } else result = await handleReservationsAction({ type, payload });


  return {
    responseType: String(result?.responseType || ""),
    payload:
      result?.payload && typeof result.payload === "object"
        ? result.payload
        : {}
  };
}


$w.onReady(() => {
  const embed = $w(EMBED_ID);


  // Listener must be registered before the parent-ready handshake.
  embed.onMessage(async (event) => {
    const input = parse(event?.data);


    if (!input || input.source !== CHILD_SOURCE) {
      return;
    }


    const type = cleanActionType(input.type);
    const payload =
      input.payload && typeof input.payload === "object"
        ? input.payload
        : {};
    const requestId = cleanRequestId(input.requestId);


    // masterPage owns the footer. Never dispatch connection status to a web method.
    if (!type || type === "ALTEA_SYSTEM_CONTEXT") {
      return;
    }


    if (type === "MASTER_NAVIGATE") {
      const path = String(payload?.path || input?.path || "").trim();
      if (path.startsWith("/") && !path.startsWith("//")) {
        wixLocation.to(path);
      }
      return;
    }


    if (type === "ALTEA_SEARCH_BOOKINGS") {
      postToEmbed(embed, "ALTEA_LEDGER_PROGRESS", { independentServiceReads:true }, requestId);
    }
    const progress = progressFor(type);
    if (progress) {
      postToEmbed(
        embed,
        "DUFFEL_PROGRESS",
        { message: progress },
        requestId
      );
    }


    try {
      const result = await dispatchAction(type, payload);


      if (!result.responseType) {
        throw Object.assign(
          new Error("ALTEA_EMPTY_RESPONSE_TYPE"),
          {
            code: "ALTEA_EMPTY_RESPONSE_TYPE",
            publicMessage: "The reservation backend returned an incomplete response."
          }
        );
      }


      postToEmbed(
        embed,
        result.responseType,
        result.payload,
        requestId
      );

      // The canonical facade catches authorization failures and returns
      // ALTEA_ERROR/DUFFEL_ERROR instead of rejecting the web method promise.
      // Redirect for that response shape as well as for thrown failures.
      if (
        (result.responseType === "ALTEA_ERROR" || result.responseType === "DUFFEL_ERROR") &&
        String(result.payload?.code || "").toUpperCase() === "AUTH_REQUIRED"
      ) {
        wixLocation.to(STAFF_LOGIN_PATH);
      }
    } catch (error) {
      const code = errorCode(error);
      const providerAction = isProviderAction(type);


      console.error("[ALTEA]", { version:VERSION, type, code, requestId });


      postToEmbed(
        embed,
        providerAction ? "DUFFEL_ERROR" : "ALTEA_ERROR",
        {
          code,
          action: type,
          message: code === "MODULE_LOAD_ERROR"
            ? (type === "ALTEA_AGENT_WORK" || type === "ALTEA_SEARCH_BOOKINGS"
              ? "Wix could not load the Reservations desk. Check the published desk, ledger, access and work modules before retrying."
              : "Wix could not load the Reservations backend. Verify the published modules before retrying.")
            : publicMessage(
            error,
            providerAction
              ? `Supplier action ${type} failed (${code}).`
              : `ALTEA action ${type} failed (${code}).`
          )
        },
        requestId
      );


      if (code === "AUTH_REQUIRED") {
        wixLocation.to(STAFF_LOGIN_PATH);
      }
    }
  });


  // Parent handshake only after the listener exists.
  postToEmbed(embed, "DUFFEL_PARENT_READY", {
    embedId: EMBED_ID,
    version: VERSION,
    unified: true,
    wixBoundaryFix: true,
    independentLedger: true,
    independentServiceReads: true,
    providerWebMethodsPageBound: false,
    providerInternalized: true,
    inventoryDispatcherImported: false,
    inventoryControl: true,
    enterprise: true,
    transferDcs: true,
    skandiClub: true,
    documents: true,
    platformAssetDocuments: true
  });
});
