// Read-only inspection of one saved revision. Each owner supplies its own
// validation and publication evidence. Nothing here issues or sends a copy.
import { SITE_MAP, APP_ROUTES } from "public/siteMap";
import { EMAIL_PLATFORM } from "backend/SKANDI_CORE/automationEmailConfig";
import { letterhead } from "backend/SKANDI_CORE/documentEditions";

function address(path, params={}) {
  if (!path) return "";
  const url=new URL(path,EMAIL_PLATFORM.siteUrl);
  for (const [key,value] of Object.entries(params)) url.searchParams.set(key,value);
  return url.href;
}

// Resolve controlled links against the same permission-filtered picker as the
// editor. Never fetch an author-entered URL or return details of a private target.
function controlledLink(raw) {
  let url;
  try { url=new URL(raw.replace(/&amp;/g,"&"),EMAIL_PLATFORM.siteUrl); }
  catch { return null; }
  if (url.origin!==new URL(EMAIL_PLATFORM.siteUrl).origin) return null;
  const path=url.pathname.replace(/\/+$/,"");
  const key=path===SITE_MAP.docunet?"documentId":
    [SITE_MAP.internalPolicies,SITE_MAP.policies].includes(path)?"slug":"";
  if (!key||!url.searchParams.has(key)) return null;
  const values=url.searchParams.getAll(key);
  if (values.length!==1||!values[0]) throw Error("CREATOR_REFERENCE");
  return address(path,{[key]:values[0]});
}
async function verifyLinks(design,lookup,staff) {
  const targets=new Set();
  function scan(html) {
    for (const [,raw] of String(html||"").matchAll(/\shref=["']([^"']+)["']/gi)) {
      const target=controlledLink(raw);
      if (target) targets.add(target);
    }
  }
  function sections(items) {
    for (const s of items||[]) {
      scan(s.bodyHtml||s.body_html);
      sections(s.children);
    }
  }
  for (const edition of [design,...Object.values(design.translations||{})]) {
    scan(edition.introductionHtml);
    sections(edition.sections);
  }
  if (!targets.size) return "Section references checked";
  const {documents,libraryUnavailable}=await lookup(staff);
  const accessible=new Set(documents.map(x=>controlledLink(x.href)));
  for (const url of targets) if (!accessible.has(url)) {
    if (libraryUnavailable&&new URL(url).pathname===SITE_MAP.docunet) throw Error("CREATOR_LIBRARY");
    throw Error("CREATOR_REFERENCE");
  }
  return "Section references and "+targets.size+" linked document"+(targets.size===1?"":"s")+" checked";
}

const messages={
  CREATOR_REFERENCE:"Check broken section links and linked documents. Staff links require staff access.",
  DOCUNET_PDF_TIMEOUT:"PDF verification timed out. Check the stored revision in Review.",
  DOCUNET_ACTIVE_CATEGORY_REQUIRED:"Choose an active DocuNet category.",
  DOCUNET_REVISION_ALREADY_EXISTS:"Check the matching revision in DocuNet before retrying.",
  DOCUNET_DOCUMENT_CODE_ALREADY_EXISTS:"The document code already exists in DocuNet.",
  CREATOR_LIBRARY:"DocuNet could not confirm a linked document. Check again.",
  CREATOR_APPROVAL_REQUIRED:"Complete the independent review before release.",
  CREATOR_REVIEWER:"Recheck the reviewer’s current department and permissions.",
  CREATOR_BASE_CHANGED:"The published policy changed. Refresh the replacement.",
  CREATOR_RECIPIENT:"Check the booking fields and required reference.",
  DOCUMENT_REQUIRED_FIELDS_MISSING:"Automatic delivery needs a booking source for each mandatory field.",
  CREATOR_CODE:"Check the code and destination binding.",
  CREATOR_MAPPING_REQUIRED:"Resolve required field mappings in Document Control.",
  CREATOR_RETRY_PENDING:"Reconcile the previous attempt in Review.",
  CREATOR_RELEASE_DATE:"Check the effective and expiry dates.",
  DOCUMENT_CHANGED_RELOAD:"The destination version changed. Reload before continuing.",
  CREATOR_NOT_AVAILABLE:"This revision is no longer the active copy.",
  DOCUNET_DOCUMENT_CHANGED_REFRESH:"The DocuNet revision changed. Reload to check the current copy.",
  DOCUMENT_ISSUER_INVALID:"Complete the company letterhead for the selected region.",
  DOCUMENT_FONT_SIZE:"Check the document font size."
};

export async function distributionReport({design,channel,version,published,publishedAt,closed,scheduled,held=[],pageAccess,storedPdf=false,
  fields,links,lookup,translations,approval,render,inspect,uniform}) {
  const checks=[],destinations=[];
  const languages=[design.language||"en",...Object.keys(design.translations||{})];
  async function check(label,task,fallback) {
    try {
      const detail=await task();
      checks.push({label,ok:true,detail});
      return true;
    } catch (e) {
      checks.push({label,ok:false,detail:Object.hasOwn(messages,e?.message)?messages[e.message]:fallback});
      return false;
    }
  }
  const policy=channel==="policy",manual=channel==="manual";
  const internal=policy?design.scope==="internal":!design.booking;
  const brand=await check("Letterhead",()=>{
    const head=letterhead(design.issuerDetails,true);
    if (design.style==="record"&&!head.issuer) throw Error("DOCUMENT_ISSUER_INVALID");
    return "Company letterhead · navy band on every page";
  },"Review the logo, issuer and regional details.");
  const valid=await check("Required fields",async()=>{
    await fields();
    return "Saved content and required fields checked";
  },"Complete the required document details and content.");
  await check("References",()=>{
    links();
    return verifyLinks(design,lookup,internal);
  },"Could not verify all references. Check the saved links again.");
  await check("Languages",()=>{
    translations();
    return languages.join(" · ").toUpperCase()+(held.length?" · Held back "+held.join(", ").toUpperCase():"");
  },"Review the selected translations or hold them back.");
  await check("Release access",async()=>{
    if (closed) throw Error("CREATOR_NOT_AVAILABLE");
    if (!published) await approval();
    return published?"Authorized to inspect this publication":"Access and review requirements checked";
  },"Check the review state and publishing permissions.");
  let proof;
  const connected=await check("Destination",async()=>{
    if (closed) throw Error("CREATOR_NOT_AVAILABLE");
    proof=await inspect();
    if (!proof||published&&proof.state!=="PUBLISHED") throw Error("CREATOR_NOT_AVAILABLE");
    return published?"Active revision confirmed":proof.state==="STAGED"?"Staged in DocuNet":"Destination binding confirmed";
  },"Destination could not confirm this revision. Refresh and check again.");
  if (manual&&storedPdf) {
    const verified=connected&&Number.isInteger(proof.pages)&&proof.pages>0;
    checks.push({label:"PDF",ok:verified,detail:verified?
      "Stored PDF verified · "+proof.pages+(proof.pages===1?" page":" pages"):
      "Could not verify the PDF stored in DocuNet. Recheck the revision in Review."});
  } else if (brand&&valid) {
    await check("PDF",async()=>{
      await render(languages);
      return "Rendered all included languages";
    },"Could not render every edition. Check the layout and brand assets.");
  } else checks.push({label:"PDF",ok:false,detail:"Fix the document details before rendering."});

  const active=published&&connected;
  const ready=checks.every(c=>c.ok);
  const state=active?"available":!ready?"attention":scheduled?"scheduled":proof?.state==="STAGED"?"staged":"ready";
  // The resolver can confirm a publication even when its editor cannot open
  // the destination. Never turn a staff shortcut into a permission grant.
  const denied=path=>pageAccess?.managed?.includes(path)&&!pageAccess.allowed?.includes(path);
  const add=(name,detail,href="",status=state,requires="")=>{
    if (href&&(denied(new URL(href).pathname)||requires&&denied(requires))) {
      destinations.push({name,status:"restricted",detail:"This account does not have the required application access."});
    } else destinations.push({name,detail,status,...(href?{href}:{})});
  };
  if (policy) {
    const path=internal?SITE_MAP.internalPolicies:SITE_MAP.policies;
    add(internal?"Internal Policies":"Legal Policies",internal?"Staff sign-in required":"Public policy reader",
      active?address(path,{slug:design.slug}):"");
    if (internal) {
      let linked=false,failed=false;
      if (active) {
        try { linked=await uniform(); } catch { failed=true; }
      }
      add("Uniform Center",failed?"Could not verify the current Uniform Control link.":
        linked?"The active uniform policy matches this version and content.":"Uniform Control must link this exact published revision.",
        linked?address(SITE_MAP.uniformCenter):"",failed?"attention":linked?"available":"unlinked");
    }
  } else if (manual) {
    const canOpen=active&&proof.audienceMatch;
    const detail=active&&!canOpen?"Published for the assigned audience. This account is outside it.":"Access follows the DocuNet audience.";
    const scope=proof?["Services","Markets","Audiences"].map(key=>{
      const codes=proof[key.toLowerCase()];
      return codes?.length?key+" · "+codes.join(", "):"";
    }).filter(Boolean).join(" / "):"";
    add("DocuNet",scope?detail+" "+scope:detail,canOpen?proof.href:"",active&&!canOpen?"restricted":state);
    add("ALTEA manuals","Open DocuNet from the Launchpad. "+detail,canOpen?address(SITE_MAP.alteaLaunchpad):"",active&&!canOpen?"restricted":state,SITE_MAP.docunet);
    if (["HANDBOOK","BLANK"].includes(design.kind))
      add("HR / Employee File","Employee File opens the assigned DocuNet library. No personnel record is created.",
        canOpen?address(SITE_MAP.successFactors):"",active&&!canOpen?"restricted":state,SITE_MAP.docunet);
  } else {
    const code=design.code;
    add("Document Control","Staff definition · existing issued copies keep their original version.",
      active?address(SITE_MAP.documentControl,{templateCode:code,templateVersion:version}):"");
    const linked=(name,detail,path,requires)=>add(name,detail,active?address(path):"",active?"conditional":state,requires);
    if (["C01","C02"].includes(code)) {
      const gated=design.signature||design.approval;
      linked("ALTEA Reservations",gated?"Issue the approved copy before delivery.":
        "Requires the booking language and all mandatory booking data.",SITE_MAP.alteaReservations);
    } else if (["CONFIRMATION","INVOICE"].includes(design.kind)) {
      const codeNeeded=design.kind==="CONFIRMATION"?"C01":"C02";
      add("ALTEA Reservations","Automatic selection uses "+codeNeeded+". This template is for manual issue.","","unlinked");
    }
    if (design.booking)
      linked("My Trips",design.kind==="FORM"?"Only the booking owner can open an assigned form.":
        "Only the booking owner can see an issued copy.",APP_ROUTES.myTrips);
    if (code==="C02"||String(design.category).toUpperCase()==="FINANCE")
      linked("Finance Control",code==="C02"?"Invoice preview uses the booking language. No accounting entry is posted.":"Finance definition register only.",SITE_MAP.financeControl);
    if (design.kind==="REPORT")
      linked("Operations","Open report definitions from OPS Control with Document Control access.",SITE_MAP.opsControl,SITE_MAP.documentControl);
    if (design.kind==="AGREEMENT")
      linked("HR / Employee File","Authorized staff can open agreements in Document Control. Hiring and signatures remain separate.",SITE_MAP.successFactors,SITE_MAP.documentControl);
  }
  return {checkedAt:new Date().toISOString(),version,checks,destinations,state,ready,
    publishedAt:active?proof.publishedAt||publishedAt||"":""};
}
