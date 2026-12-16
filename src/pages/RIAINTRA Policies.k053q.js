import { preferredDocumentLanguage } from "public/documentLanguage";
import wixLocation from "wix-location-frontend";
import { SITE_MAP } from "public/siteMap";
import { getInternalLegalDocument } from "backend/SKANDI_CORE/policyControl.web";

const EMBED_ID="#internalLegalPolicyEmbed", HTML_SOURCE="SKANDI_LEGAL_DOCUMENT", PARENT_SOURCE="SKANDI_WIX_PARENT";

$w.onReady(()=>{
  const embed=$w(EMBED_ID);
  const send=(type,payload)=>embed.postMessage({source:PARENT_SOURCE,type,payload,timestamp:new Date().toISOString()});
  let cycle=0;
  async function load(language="") {
    const request=++cycle;
    const slug=String(wixLocation.query?.slug || "").trim();
    if (!slug) {
      wixLocation.to(SITE_MAP.legalInternal);
      return;
    }
    try {
      const result=await getInternalLegalDocument({slug,language:language||preferredDocumentLanguage()});
      if (request!==cycle) return;
      const doc=result?.document;
      if (!result?.ok || doc?.scope!=="internal" || doc.status!=="Published" || doc.active!==true || doc.slug!==slug) {
        send("LEGAL_ERROR",{message:"This internal policy is unavailable. Choose a published policy from the library."});
        return;
      }
      send("LEGAL_DOCUMENT_DATA",{document:doc,context:"internal",viewerContext:"internal"});
    } catch (_) {
      if (request===cycle) send("LEGAL_ERROR",{message:"Unable to open this policy. Check your staff session and try again."});
    }
  }
  embed.onMessage(event=>{
    const m=event.data || {};
    if (m.source!==HTML_SOURCE) return;
    if (m.type==="LEGAL_DOCUMENT_READY" || m.type==="LEGAL_DOCUMENT_REFRESH") return load(m.payload?.language);
    if (m.type==="LEGAL_DOCUMENT_BACK") return wixLocation.to(SITE_MAP.legalInternal);
    if (m.type==="LEGAL_DOCUMENT_HEIGHT" && Number.isFinite(m.payload?.height)) {
      embed.height=Math.max(700,Math.min(24000,m.payload.height));
    }
  });
});
