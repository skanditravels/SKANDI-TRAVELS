// VOY Magazine public bridge. The canonical route registry and backend own
// navigation and publication authority; the HTML component only requests them.
import wixLocation from "wix-location";
import { getVoyPublicBootstrap, trackVoyInteraction, saveVoyIssueForMember } from "backend/SKANDI_CORE/voyMagazine.web";
import { resolveVoyNavigation } from "public/voyNavigation";

const EMBED_ID = "#voyMagazineEmbed";
const CHILD_SOURCE = "SKANDI_VOY_MAGAZINE";
const PARENT_SOURCE = "SKANDI_WIX_PARENT";
let embed = null, bootstrapPromise = null, bootstrapEpoch = 0;

function send(type, payload = {}) {
  embed?.postMessage({ source: PARENT_SOURCE, type, payload, timestamp: new Date().toISOString() });
}
function errorCode(error) {
  return String(error?.message || error || "").match(/\bVOY_[A-Z0-9_]+\b/)?.[0] || "VOY_ACTION_FAILED";
}
function userMessage(error) {
  const code = errorCode(error);
  if (code === "VOY_NOT_AUTHENTICATED") return "Sign in to your SKANDI account to save this issue.";
  if (code === "VOY_PUBLIC_ORGANIZATION_NOT_CONFIGURED" || code === "VOY_PUBLIC_ORGANIZATION_AMBIGUOUS") return "VOY Magazine is not configured for public publishing yet. Please contact SKANDI support.";
  if (code === "VOY_ISSUE_NOT_FOUND") return "This VOY issue is no longer available. Refresh the issue list and try again.";
  if (code === "VOY_PUBLICATION_UNAVAILABLE") return "The published version of this issue is temporarily unavailable. Refresh the issue list or try again later.";
  if (code === "VOY_NAVIGATION_NOT_ALLOWED") return "This link is not available. Please choose another link or use the SKANDI site menu.";
  return "VOY Magazine could not complete that action. Please try again.";
}
function report(type, error, requestId = "") {
  const code = errorCode(error);
  console.warn("[VOY] " + type + " failed (" + code + ").");
  send("VOY_ERROR", { code, action: type, message: userMessage(error), requestId: String(requestId || "").slice(0, 180) });
}
async function load(force = false) {
  if (bootstrapPromise && !force) return bootstrapPromise;
  const epoch = ++bootstrapEpoch;
  const request = (async () => {
    try {
      const result = await getVoyPublicBootstrap({ requestedIssue: wixLocation.query?.issue || "" });
      if (epoch !== bootstrapEpoch) return null;
      if (!result || result.ok === false) throw new Error(result?.error || "VOY_PUBLICATION_UNAVAILABLE");
      send("VOY_BOOTSTRAP_RESULT", {
        ...result,
        requestedIssue: wixLocation.query?.issue || "",
        requestedPage: Number(wixLocation.query?.page) || 0
      });
      return result;
    } catch (error) {
      if (epoch !== bootstrapEpoch) return null;
      throw error;
    }
  })();
  bootstrapPromise = request;
  try { return await request; }
  finally { if (bootstrapPromise === request) bootstrapPromise = null; }
}
async function track(eventType, payload = {}) {
  if (!payload.issueId) return;
  try {
    await trackVoyInteraction({
      issueId: payload.issueId, interactionId: payload.interactionId || "", eventType, page: payload.page || null,
      metadata: { label: payload.label || "", interactionType: payload.type || "", path: payload.path || "" }
    });
  } catch (_) { console.warn("[VOY] Interaction tracking is unavailable."); }
}

$w.onReady(function () {
  try { embed = $w(EMBED_ID); }
  catch (_) { console.error("[VOY] Missing HTML Component " + EMBED_ID + "."); return; }
  embed.onMessage(async event => {
    const message = event?.data || {};
    if (message.source !== CHILD_SOURCE) return;
    const type = String(message.type || "");
    const payload = message.payload && typeof message.payload === "object" && !Array.isArray(message.payload) ? message.payload : message;
    try {
      if (type === "VOY_READY") { await load(); return; }
      if (type === "VOY_REFRESH") { await load(true); return; }
      if (type === "VOY_NAVIGATE") {
        const path = resolveVoyNavigation(payload.path);
        if (!path) throw new Error("VOY_NAVIGATION_NOT_ALLOWED");
        wixLocation.to(path);
        return;
      }
      if (type === "VOY_ISSUE_OPENED") { await track("ISSUE_OPENED", payload); return; }
      if (type === "VOY_INTERACTION_CLICKED") { await track("INTERACTION_CLICKED", payload); return; }
      if (type === "VOY_SAVE_ISSUE") {
        if (!payload.issueId) throw new Error("VOY_ISSUE_ID_REQUIRED");
        const result = await saveVoyIssueForMember({ issueId: payload.issueId });
        const requestId = String(payload.requestId || message.requestId || "").replace(/[\x00-\x1f\x7f]/g, "").trim().slice(0, 180);
        send("VOY_ISSUE_SAVED", { ...result, requestId });
        return;
      }
      if (type === "VOY_SHARE_ISSUE") { await track("ISSUE_SHARED", payload); return; }
      if (type.startsWith("VOY_INTERACTIVE_")) await track(type, payload);
    } catch (error) { report(type, error, payload.requestId); }
  });
  void load().catch(error => report("VOY_BOOTSTRAP", error));
});
