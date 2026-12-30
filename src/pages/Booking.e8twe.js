// Compatibility entrance for previously saved links and outstanding payment returns.
import wixLocationFrontend from "wix-location-frontend";
import { createBookingFlowHost } from "public/bookingFlowHost";
import { SITE_MAP } from "public/siteMap";

const BOOKING_EMBED_ID = "#bookingFlowEmbed";
const BOOKING_SOURCE = "SKANDI_BOOKING_OFFER";

function bookingEmbed() {
  try {
    const html = $w(BOOKING_EMBED_ID);
    if (html && typeof html.onMessage === "function" && typeof html.postMessage === "function") return html;
  } catch (_) {}
  console.error("[Booking] #bookingFlowEmbed is missing or is not an HTML component.");
  return null;
}

function parseMessage(data) {
  if (typeof data === "string") {
    try { return JSON.parse(data); } catch (_) { return null; }
  }
  return data && typeof data === "object" && !Array.isArray(data) ? data : null;
}

$w.onReady(function () {
  const query = wixLocationFrontend.query || {};
  // Existing payment redirects finish on their original host. Other links
  // move to Home without copying capabilities or arbitrary parameters.
  if (!query.payment_intent && !query.payment_intent_client_secret && !query.redirect_status) {
    const params = new URLSearchParams();
    for (const key of ["cartId","searchId","step","editSearch"]) {
      if (query[key]) params.set(key, String(query[key]).slice(0,160));
    }
    wixLocationFrontend.to(SITE_MAP.home + (params.toString() ? "?" + params.toString() : ""));
    return;
  }
  const html = bookingEmbed();
  if (!html) return;

  const host = createBookingFlowHost({
    html,
    location:wixLocationFrontend,
    onReturnHome(searchId, {restoreSearch = false} = {}) {
      const params = new URLSearchParams();
      if (searchId || restoreSearch) params.set("editSearch", "1");
      if (searchId) params.set("searchId", searchId);
      wixLocationFrontend.to(SITE_MAP.home + (params.size ? "?"+params.toString() : ""));
    }
  });

  html.onMessage(event => {
    const message = parseMessage(event?.data);
    if (message?.source !== BOOKING_SOURCE) return;
    void host.handleMessage(message);
  });

  host.announceReady();
  host.startFromLocation().catch(error => host.reportError(error));
});
