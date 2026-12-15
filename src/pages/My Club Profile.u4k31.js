// /src/pages/My Club Profile.u4k31.js
// B-011.31 / V12.2 — SKANDI customer My Profile + SKANDI Club page controller.
// V12.2 adds branded Wix email preference controls without changing the embed contract.

import wixSiteFrontend from "wix-site-frontend";
import wixLocationFrontend from "wix-location-frontend";
import { getCustomerSupportBootstrap, listCustomerSupportCases, getCustomerSupportCase, addCustomerSupportMessage, createCustomerSupportCase } from "backend/SKANDI_CORE/customerSupport.web";
import { getCustomerEmailPreferences, updateCustomerEmailPreferences } from "backend/SKANDI_CORE/customerSession.web";
import { authentication } from "wix-members-frontend";
import { APP_ROUTES, isSafeInternalRoute } from "public/siteMap";
import {
  getCustomerProfileBootstrap,
  openCustomerTravelWallet,
  getCustomerClubRewards,
  updateCustomerProfile,
  saveCustomerTraveler,
  removeCustomerTraveler,
  markCustomerNotificationRead,
  removeCustomerFavorite,
  linkCustomerBooking,
  getCustomerBookingDetail,
  quoteCustomerFlightCancellation,
  confirmCustomerFlightCancellation,
  searchCustomerFlightChanges,
  createCustomerPendingFlightChange,
  prepareCustomerFlightChangePayment,
  confirmCustomerFlightChange,
  listCustomerPostBookingBaggage,
  prepareCustomerPostBookingBaggage,
  confirmCustomerPostBookingBaggage,
  listCustomerAirlineInitiatedChanges,
  acceptCustomerAirlineInitiatedChange,
  cancelCustomerStay,
  cancelCustomerCar,
  getCustomerDocument
} from "backend/SKANDI_CORE/customerProfile.web.js";

const HTML_SOURCE = "SKANDI_MY_PROFILE";
const DOCUMENT_SOURCE = "SKANDI_CUSTOMER_DOCUMENT_CENTER";
const PARENT_SOURCE = "SKANDI_WIX_PARENT";
const VERSION = "MY-SKANDI-2026.12.12";
const BOOTSTRAP_CACHE_MS = 5000;
const BOOTSTRAP_TIMEOUT_MS = 22000;
const STARTUP_BOOTSTRAP_DELAY_MS = 250;
const HOST_READY_DELAYS_MS = Object.freeze([0, 450, 1400, 3200]);
const STARTUP_REPLAY_DELAYS_MS = Object.freeze([650, 1800, 4200]);

let embed = null;
let inboundSeen = false;
let bootstrapPromise = null;
let bootstrapCache = null;
let bootstrapCacheAt = 0;
let bootstrapRevision = 0;

function post(type, payload = {}) {
  try {
    embed?.postMessage({
      source: PARENT_SOURCE,
      type,
      payload,
      timestamp: new Date().toISOString()
    });
  } catch (_) {}
}

function safeError(error) {
  return {
    code: String(error?.code || "MY_PROFILE_REQUEST_FAILED").slice(0, 100),
    message: String(error?.publicMessage || error?.message || "The request could not be completed.").slice(0, 500)
  };
}

function safePath(value) {
  const path = String(value || "").trim();
  if (path.length > 1200) return "";
  if (isSafeInternalRoute(path)) return path;
  try {
    const url = new URL(path);
    if (!["https://www.skanditravels.com", "https://skanditravels.com"].includes(url.origin) || url.username || url.password) return "";
    const localPath = url.pathname + url.search + url.hash;
    return isSafeInternalRoute(localPath) ? localPath : "";
  } catch (_) {
    return "";
  }
}

function requestId(payload = {}) {
  return String(payload.requestId || "").slice(0, 120);
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function withTimeout(promise, timeoutMs, code, message) {
  let timer;
  try {
    return await Promise.race([
      promise,
      new Promise((_, reject) => {
        timer = setTimeout(() => {
          const error = new Error(message);
          error.code = code;
          error.publicMessage = message;
          reject(error);
        }, timeoutMs);
      })
    ]);
  } finally {
    clearTimeout(timer);
  }
}

const VALID_PAGES = Object.freeze({
  home: new Set(["overview"]),
  club: new Set(["overview", "activity", "rewards", "program"]),
  trips: new Set(["upcoming", "past", "drafts", "detail", "documents"]),
  profile: new Set(["details", "travelers", "wallet", "saved"]),
  account: new Set(["notifications", "settings"]),
  support: new Set(["cases", "new"])
});

const LEGACY_TABS = Object.freeze({
  overview: ["home", "overview"],
  club: ["club", "overview"],
  trips: ["trips", "upcoming"],
  orders: ["trips", "drafts"],
  documents: ["trips", "documents"],
  travelers: ["profile", "travelers"],
  wallet: ["profile", "wallet"],
  saved: ["profile", "saved"],
  favourites: ["profile", "saved"],
  notifications: ["account", "notifications"],
  settings: ["account", "settings"],
  support: ["support", "cases"]
});

function bookingId(value) {
  const id = String(value || "");
  return /^[a-zA-Z0-9_-]{1,80}$/.test(id) ? id : "";
}

function resolvePage() {
  const q = wixLocationFrontend.query || {};
  let section = String(q.section || "").toLowerCase().slice(0, 40);
  let view = String(q.view || "").toLowerCase().slice(0, 40);
  if (!VALID_PAGES[section]?.has(view)) {
    const legacy = String(q.tab || "overview").toLowerCase().slice(0, 40);
    [section, view] = LEGACY_TABS[legacy] || ["home", "overview"];
  }
  const tripId = section === "trips" && view === "detail" ? bookingId(q.trip) : "";
  if (view === "detail" && !tripId) view = "upcoming";
  return { section, view, tripId };
}

function legacyTab(section, view) {
  if (section === "home") return "overview";
  if (section === "support") return "support";
  if (section === "trips" && view === "documents") return "documents";
  if (section === "trips" && view === "drafts") return "orders";
  if (section === "trips") return "trips";
  if (section === "profile" && view === "travelers") return "travelers";
  if (section === "profile" && view === "wallet") return "wallet";
  if (section === "profile" && view === "saved") return "saved";
  if (section === "account" && view === "notifications") return "notifications";
  if (section === "account" && view === "settings") return "settings";
  return "club";
}

function invalidateBootstrapCache() {
  bootstrapCache = null;
  bootstrapCacheAt = 0;
  bootstrapRevision += 1;
}

async function loadBootstrap(tab, { force = false } = {}) {
  if (force) bootstrapCache = null;
  if (!force && bootstrapCache && Date.now() - bootstrapCacheAt <= BOOTSTRAP_CACHE_MS) {
    return bootstrapCache;
  }

  const revision = bootstrapRevision;
  if (bootstrapPromise?.revision !== revision) {
    const promise = withTimeout(
      getCustomerProfileBootstrap({ tab }),
      BOOTSTRAP_TIMEOUT_MS,
      "MY_PROFILE_BOOTSTRAP_TIMEOUT",
      "Your profile is taking too long to load. Please retry."
    ).then((data) => {
      if (revision === bootstrapRevision) {
        bootstrapCache = data;
        bootstrapCacheAt = Date.now();
      }
      return data;
    });
    bootstrapPromise = { revision, promise };
  }

  const load = bootstrapPromise;
  try {
    const data = await load.promise;
    return revision === bootstrapRevision ? data : loadBootstrap(tab);
  } finally {
    if (bootstrapPromise === load) bootstrapPromise = null;
  }
}

// Wix owns private app URLs. Resolve a single published app page per action.
// Never accept a URL from the embedded account or construct a member slug.
function memberDestinations() {
  const targets = {};
  const names = {
    settings: ["account settings", "my account", "settings"],
    wallet: ["my wallet", "stored payment method", "stored payment methods", "saved payment methods"],
    addresses: ["my addresses"],
    orders: ["my orders"]
  };
  try {
    const pages = wixSiteFrontend.getSiteStructure().pages;
    for (const [action, titles] of Object.entries(names)) {
      const matches = pages.filter(page => page.applicationId &&
        titles.includes(String(page.name || "").trim().toLowerCase()) &&
        /^\/[a-z0-9_-]+(?:\/[a-z0-9_-]+)*\/?$/i.test(page.url) &&
        !/^\/(?:riaintra|my-profile)(?:\/|$)/i.test(page.url));
      if (matches.length === 1) targets[action] = matches[0].url;
    }
  } catch (_) { /* Some Studio versions expose only the member container. */ }
  return targets;
}

let openingWallet = false;

function shapeBootstrap(data, page, tab) {
  return {
    ...data,
    memberActions: Object.keys(memberDestinations()),
    requestedTab: tab,
    requestedSection: page.section,
    requestedView: page.view,
    requestedTripId: page.tripId
  };
}

function replayStartupMessage(type, payload) {
  for (const ms of STARTUP_REPLAY_DELAYS_MS) {
    setTimeout(() => {
      if (!inboundSeen) post(type, payload);
    }, ms);
  }
}

async function bootstrap({ force = false, startupReplay = false } = {}) {
  const initialPage = resolvePage();
  const data = await loadBootstrap(legacyTab(initialPage.section, initialPage.view), { force });
  const page = resolvePage();
  const shaped = shapeBootstrap(data, page, legacyTab(page.section, page.view));
  post("MY_PROFILE_DATA", shaped);
  if (startupReplay) replayStartupMessage("MY_PROFILE_DATA", shaped);
  return shaped;
}

async function bootstrapDocuments(payload = {}, { force = false } = {}) {
  // Load documents independently; do not reset the selected workspace by emitting MY_PROFILE_DATA.
  const data = await loadBootstrap("trips", { force });
  const bookingId = String(payload.bookingId || "");
  post("CUSTOMER_DOCUMENTS_LOAD", {
    bookingId,
    documents: bookingId
      ? (data.documents || []).filter((document) => String(document.bookingId || "") === bookingId)
      : (data.documents || [])
  });
  return data;
}

async function run(type, payload = {}) {
  const request = requestId(payload);
  try {
    let result;
    switch (type) {
      case "MY_PROFILE_READY":
        await bootstrap();
        return;
      case "MY_PROFILE_REFRESH":
        result = await bootstrap({ force: true });
        post("MY_PROFILE_RESULT", { requestId: request, action: type, result });
        return;
      case "MY_PROFILE_SUPPORT_LOAD": {
        const [bootstrapResult, casesResult] = await Promise.all([getCustomerSupportBootstrap(), listCustomerSupportCases({})]);
        result = { workflows: bootstrapResult?.workflows || [], cases: casesResult?.cases || [] };
        break;
      }
      case "MY_PROFILE_SUPPORT_OPEN":
        result = await getCustomerSupportCase({ caseId: String(payload.caseId || "").slice(0, 160) });
        break;
      case "MY_PROFILE_SUPPORT_REPLY":
        result = await addCustomerSupportMessage({ caseId: String(payload.caseId || "").slice(0, 160), content: String(payload.content || "").slice(0, 12000) });
        break;
      case "MY_PROFILE_SUPPORT_CREATE":
        result = await createCustomerSupportCase({ input: { ...payload.input, source: "member-helpdesk", sourceChannel: "MEMBER_HELPDESK", sourcePage: "/my-profile", memberPriority: true } });
        break;
      case "MY_PROFILE_CLUB_REWARDS":
        result = await getCustomerClubRewards();
        break;
      case "MY_PROFILE_SAVE_PROFILE":
        result = await updateCustomerProfile(payload);
        break;
      case "MY_PROFILE_EMAIL_PREFERENCES_LOAD":
        result = await getCustomerEmailPreferences({});
        break;
      case "MY_PROFILE_EMAIL_PREFERENCES_SAVE":
        result = await updateCustomerEmailPreferences({
          subscribed: payload.subscribed,
          consentConfirmed: payload.consentConfirmed === true
        });
        break;
      case "MY_PROFILE_SAVE_TRAVELER":
        result = await saveCustomerTraveler(payload);
        break;
      case "MY_PROFILE_REMOVE_TRAVELER":
        result = await removeCustomerTraveler(payload);
        break;
      case "MY_PROFILE_MARK_NOTIFICATION_READ":
        result = await markCustomerNotificationRead(payload);
        break;
      case "MY_PROFILE_REMOVE_FAVORITE":
        result = await removeCustomerFavorite(payload);
        break;
      case "MY_PROFILE_LINK_BOOKING":
        result = await linkCustomerBooking(payload);
        break;
      case "MY_PROFILE_BOOKING_DETAIL":
        result = await getCustomerBookingDetail(payload);
        if (result?.documentCartId) {
          result = { ...result, documentCenterUrl: APP_ROUTES.customerDocumentCenter +
            "?bookingId=" + encodeURIComponent(result.documentCartId) };
        }
        break;
      case "MY_PROFILE_FLIGHT_CANCEL_QUOTE":
        result = await quoteCustomerFlightCancellation(payload);
        break;
      case "MY_PROFILE_FLIGHT_CANCEL_CONFIRM":
        result = await confirmCustomerFlightCancellation(payload);
        break;
      case "MY_PROFILE_FLIGHT_CHANGE_SEARCH":
        result = await searchCustomerFlightChanges(payload);
        break;
      case "MY_PROFILE_FLIGHT_CHANGE_SELECT":
        result = await createCustomerPendingFlightChange(payload);
        break;
      case "MY_PROFILE_FLIGHT_CHANGE_PREPARE_PAYMENT":
        result = await prepareCustomerFlightChangePayment(payload);
        break;
      case "MY_PROFILE_FLIGHT_CHANGE_CONFIRM":
        result = await confirmCustomerFlightChange(payload);
        break;
      case "MY_PROFILE_BAGGAGE_LIST":
        result = await listCustomerPostBookingBaggage(payload);
        break;
      case "MY_PROFILE_BAGGAGE_PREPARE_PAYMENT":
        result = await prepareCustomerPostBookingBaggage(payload);
        break;
      case "MY_PROFILE_BAGGAGE_CONFIRM":
        result = await confirmCustomerPostBookingBaggage(payload);
        break;
      case "MY_PROFILE_AIRLINE_CHANGES":
        result = await listCustomerAirlineInitiatedChanges(payload);
        break;
      case "MY_PROFILE_AIRLINE_CHANGE_ACCEPT":
        result = await acceptCustomerAirlineInitiatedChange(payload);
        break;
      case "MY_PROFILE_STAY_CANCEL":
        result = await cancelCustomerStay(payload);
        break;
      case "MY_PROFILE_CAR_CANCEL":
        result = await cancelCustomerCar(payload);
        break;
      case "CUSTOMER_DOCUMENT_CENTER_READY":
        await bootstrapDocuments(payload);
        return;
      case "CUSTOMER_DOCUMENT_OPEN":
        result = await getCustomerDocument(payload);
        post("CUSTOMER_DOCUMENT_RESULT", { requestId: request, ...result });
        return;
      case "CUSTOMER_DOCUMENT_REFRESH":
        await bootstrapDocuments(payload, { force: true });
        return;
      case "CUSTOMER_DOCUMENT_COMPLETE":
        result = await getCustomerDocument(payload);
        post("CUSTOMER_DOCUMENT_ACTION_REQUIRED", {
          requestId: request,
          document: result.document,
          recommendedSection: result.document?.source === "CUSTOMER_PROFILE" ? "profile" : "trips",
          recommendedView: result.document?.source === "CUSTOMER_PROFILE" ? "travelers" : "upcoming",
          recommendedTab: result.document?.source === "CUSTOMER_PROFILE" ? "travelers" : "trips"
        });
        return;
      case "CUSTOMER_DOCUMENT_CLOSE":
        post("MY_PROFILE_SET_PAGE", { section: "trips", view: "upcoming" });
        return;
      case "MY_PROFILE_QUERY_UPDATE": {
        const section = String(payload.section || "").toLowerCase().slice(0, 40);
        const view = String(payload.view || "").toLowerCase().slice(0, 40);
        const trip = view === "detail" ? bookingId(payload.tripId) : "";
        if (!VALID_PAGES[section]?.has(view) || (view === "detail" && !trip)) {
          post("MY_PROFILE_URL_SYNC_ERROR", { code: "MY_PROFILE_INVALID_PAGE" });
          return;
        }
        try {
          // Wix Location updates the address bar without navigating or rebuilding this page.
          wixLocationFrontend.queryParams.add({ section, view, ...(trip ? { trip } : {}) });
          if (!trip && wixLocationFrontend.query?.trip) wixLocationFrontend.queryParams.remove(["trip"]);
        } catch (error) {
          console.error("[My Profile] Unable to update the current page query parameters.", error);
          post("MY_PROFILE_URL_SYNC_ERROR", { code: "MY_PROFILE_QUERY_SYNC_FAILED" });
        }
        return;
      }
      case "MY_PROFILE_MEMBER_ACTION": {
        const targets = memberDestinations();
        if (payload.action === "reset") {
          await authentication.promptForgotPassword();
        } else if (payload.action === "travelWallet") {
          if (openingWallet) throw new Error("A wallet request is already in progress.");
          openingWallet = true;
          try {
            const { url } = await openCustomerTravelWallet();
            const target = new URL(url);
            if (target.origin !== "https://billing.stripe.com" || target.username || target.password ||
              !/^\/p\/session(?:\/|$)/.test(target.pathname)) throw new Error("Wallet unavailable.");
            wixLocationFrontend.to(target.href);
          } catch (_) {
            throw new Error("The travel wallet could not be opened.");
          } finally { openingWallet = false; }
        } else {
          if (typeof payload.action !== "string" || !Object.hasOwn(targets, payload.action)) {
            throw new Error("This member page is unavailable.");
          }
          wixLocationFrontend.to(targets[payload.action]);
        }
        result = { ok: true };
        break;
      }
      case "MY_PROFILE_NAVIGATE": {
        const path = safePath(payload.path);
        if (!path) throw new Error("This link is unavailable.");
        wixLocationFrontend.to(path);
        return;
      }
      case "MY_PROFILE_LOGOUT":
        await authentication.logout();
        post("MY_PROFILE_RESULT", { requestId: request, action: type, result: { ok: true } });
        wixLocationFrontend.to("/");
        return;
      default:
        return;
    }

    post("MY_PROFILE_RESULT", { requestId: request, action: type, result });

    if ([
      "MY_PROFILE_SAVE_PROFILE",
      "MY_PROFILE_SAVE_TRAVELER",
      "MY_PROFILE_REMOVE_TRAVELER",
      "MY_PROFILE_MARK_NOTIFICATION_READ",
      "MY_PROFILE_REMOVE_FAVORITE",
      "MY_PROFILE_LINK_BOOKING",
      "MY_PROFILE_FLIGHT_CANCEL_CONFIRM",
      "MY_PROFILE_FLIGHT_CHANGE_CONFIRM",
      "MY_PROFILE_BAGGAGE_CONFIRM",
      "MY_PROFILE_AIRLINE_CHANGE_ACCEPT",
      "MY_PROFILE_STAY_CANCEL",
      "MY_PROFILE_CAR_CANCEL"
    ].includes(type)) {
      invalidateBootstrapCache();
      try {
        await bootstrap({ force: true });
      } catch (error) {
        post("MY_PROFILE_ERROR", { action: "MY_PROFILE_REFRESH", ...safeError(error) });
      }
    }
  } catch (error) {
    const safe = safeError(error);
    const errorPayload = { requestId: request, action: type, ...safe };
    post(type.startsWith("CUSTOMER_DOCUMENT_") ? "CUSTOMER_DOCUMENT_ERROR" : "MY_PROFILE_ERROR", errorPayload);
  }
}

function announceHostReady(page) {
  const payload = {
    version: VERSION,
    section: page.section,
    view: page.view,
    tab: legacyTab(page.section, page.view)
  };
  for (const ms of HOST_READY_DELAYS_MS) {
    setTimeout(() => {
      if (!inboundSeen) post("MY_PROFILE_HOST_READY", payload);
    }, ms);
  }
}

async function startupFallback() {
  await delay(STARTUP_BOOTSTRAP_DELAY_MS);
  if (inboundSeen) return;
  try {
    await bootstrap({ startupReplay: true });
  } catch (error) {
    const safe = safeError(error);
    const payload = { requestId: "", action: "MY_PROFILE_READY", ...safe };
    post("MY_PROFILE_ERROR", payload);
    replayStartupMessage("MY_PROFILE_ERROR", payload);
  }
}

$w.onReady(() => {
  embed = $w("#htmlMyProfile");

  embed.onMessage((event) => {
    let message = event.data;
    if (typeof message === "string") {
      try { message = JSON.parse(message); } catch (_) { return; }
    }
    if (!message || typeof message !== "object") return;
    if (message.source && message.source !== HTML_SOURCE && message.source !== DOCUMENT_SOURCE) return;

    const type = String(message.type || "");
    if (!type.startsWith("MY_PROFILE_") && !type.startsWith("CUSTOMER_DOCUMENT_")) return;
    inboundSeen = true;
    run(type, message.payload || {});
  });

  if (typeof wixLocationFrontend.onChange === "function") {
    wixLocationFrontend.onChange(() => {
      post("MY_PROFILE_SET_PAGE", resolvePage());
    });
  }

  const page = resolvePage();
  announceHostReady(page);
  startupFallback();
});
