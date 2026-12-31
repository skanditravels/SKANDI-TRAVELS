// /src/pages/Baggage Allowance.tf8xc.js
// V12 canonical bridge for /travel-info/baggage-allowance.

import wixLocationFrontend from "wix-location-frontend";
import { getPublicBaggagePayload } from "backend/SKANDI_CORE/publicContent.web";
import { APP_ROUTES, isSafeInternalRoute } from "public/siteMap";

const SOURCE = "SKANDI_BAGGAGE_PAGE";
const PARENT = "SKANDI_WIX_PARENT";
const VERSION = "V12-BAGGAGE-2026.10.11";
const EMBED_ID = "#baggageInfoEmbed";

function parse(v) {
  if (typeof v === "string") {
    try { return JSON.parse(v); } catch (_) { return null; }
  }
  return v && typeof v === "object" ? v : null;
}

function send(embed, type, payload = {}) {
  embed.postMessage({
    source: PARENT,
    type,
    payload,
    timestamp: new Date().toISOString()
  });
}

function nav(path) {
  const target = String(path || "").trim();
  if (target && isSafeInternalRoute(target)) wixLocationFrontend.to(target);
}

// A slower request from the previous market must not replace the current catalogue.
let latestLoad = 0;
async function load(embed, payload = {}) {
  const revision = ++latestLoad;
  try {
    send(embed, "BAGGAGE_LOADING", {});
    const data = await getPublicBaggagePayload({language: payload.language || "EN"});
    if (revision === latestLoad) send(embed, "BAGGAGE_DATA", data);
  } catch (error) {
    if (revision !== latestLoad) return;
    send(embed, "BAGGAGE_ERROR", {
      message: error?.publicMessage || error?.message || "Baggage guidance is unavailable."
    });
  }
}

$w.onReady(() => {
  let embed;
  try {
    embed = $w(EMBED_ID);
  } catch (error) {
    console.error(`[Baggage V12] Missing ${EMBED_ID}.`, error);
    return;
  }

  if (!embed || typeof embed.onMessage !== "function" || typeof embed.postMessage !== "function") {
    console.error(`[Baggage V12] ${EMBED_ID} is not a compatible HTML Component.`);
    return;
  }

  embed.onMessage(async event => {
    const message = parse(event?.data);
    if (!message || (message.source && message.source !== SOURCE)) return;
    const payload = message.payload || {};

    if (message.type === "BAGGAGE_READY" || message.type === "BAGGAGE_REFRESH") {
      await load(embed, payload);
      return;
    }

    if (message.type === "BAGGAGE_NAVIGATE") {
      nav(payload.path || message.path);
    }
  });

  send(embed, "BAGGAGE_HOST_READY", {
    version: VERSION,
    embedId: EMBED_ID,
    route: APP_ROUTES.baggageAllowance
  });
});
