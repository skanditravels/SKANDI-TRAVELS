# Customer Document Center

## INFO / LOG · 2026-12-15 · Document acceptance

The customer page now sets a light background inside the shared receiver. A link without a booking directs the traveler to My trips and hides Refresh until a booking is available. The existing component, route and message types remain in use. See [verification and rollout](../../docs/releases/document-acceptance-phase-8.md).

## INFO / LOG · 2026-12-15 · Document execution

A document awaiting the member’s signature now offers **Review & sign**. The existing Document Filler handoff uses the booking and document identifiers. Document Filler rechecks ownership, displayed revision and answers. The center’s controller and receiver are unchanged.

See [Phase 5 deployment and checks](../../docs/releases/document-execution-phase-5.md).

## INFO / LOG · 2026-12-14 · Registered page

The standalone page at `/travel-info/docu-sign` (jtp4b) uses `#customerDocumentCenterHtml`, child `SKANDI_CUSTOMER_DOCUMENT_CENTER` and parent `SKANDI_WIX_PARENT`. Verify the component ID in Wix before rollout. My SKANDI passes the linked cart key. Only documents returned by the current owned-booking request can open. The original lightbox returns actions when given booking context.

Current sources are `skandi-customer-document-center.{html,css,js}` in this directory. Registration in `src/public/siteMap.js` supersedes the unregistered status below. Keep the universal receiver if installed. See [Phase 2](../../docs/releases/document-lifecycle-phase-2.md).

## Historical unregistered notes

> Current document: `skandi-embeds/_unregistered/jtp4b/README.md`. Original reference: `HTML_REF/skandi/Customer Document Center.md`.


Existing controller: src/pages/Customer Document Center.jtp4b.js.

Canonical route and HTML component mapping are unverified. These source slots cannot be compiled or installed until their route and integration are verified in the existing canonical registry. Preserve the installed Wix implementation.

## INFO / LOG · 2026-12-14 · Document access

The Wix directory lists the standalone path `/travel-info/docu-sign`. The existing controller still uses a lightbox. The retained script now displays customer summaries and errors as text. The historical HTML below predates this change. The route remains unregistered and no receiver is installed by this change. See [Phase 1 and acceptance checks](../../docs/releases/document-access-phase-1.md).

## Imported source

The HTML/CSS/JavaScript payload from `HTML_REF/skandi/Customer Document Center.md` is present as `jtp4b.*`, including any numbered companion files. Existing controller is preserved; this source is not assigned a new canonical route.

---

# SKANDI INFO / LOG — V12 DOCUMENT SYSTEM CONVERGENCE

- Source identity: `/HTML_REF/skandi/Customer Document Center.md`.
- Display/page name: Customer Document Center.
- System area: `SKANDI`.
- Wix controller: `/src/pages/Customer Document Center.jtp4b.js`.
- Route/context: `Wix lightbox / booking context`.
- Wix HTML element: `#customerDocumentCenterHtml`.
- Child source: `SKANDI_CUSTOMER_DOCUMENT_CENTER`; parent source: `SKANDI_WIX_PARENT`.
- Current status: **STATICALLY VERIFIED — REQUIRES LIVE TEST** after Wix installation/publication.
- Source-of-truth status: complete intended V12 HTML payload below.
- Canonical ownership: `backend/SKANDI_CORE/documentControl.web.js` → `documentControl.js` → owned `booking_carts` + `document_instances` / `document_definitions`.
- Authentication/authorization: customer booking ownership is verified server-side against the signed-in Wix member before document instances are returned. Client-provided booking IDs do not grant access.
- Database verification: `booking_carts`, `document_instances`, and `document_definitions` were inspected read-only against the active SKANDI Supabase project on 2026-10-13. No database writes were performed during this repair.
- Document source archive: the supplied Dropbox folder could not be opened from the available runtime. No Dropbox document content was guessed or imported.
- Last verified: 2026-10-13 UTC.
- Change log:
  - 2026-10-13 — Converged the lightbox onto `backend/SKANDI_CORE/documentControl`, restored the missing booking badge, Refresh and Close controls referenced by the supplied script, fixed the strict-mode undeclared click-handler variable, and added explicit load-error rendering. `Complete` remains a workflow handoff; it does not fabricate a signature, acknowledgement or completed form.

## COMPLETE INTENDED HTML

```html
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>SKANDI My Travel Documents</title>
<link href="https://fonts.googleapis.com/css2?family=Montserrat:wght@500;600;700;800;900&display=swap" rel="stylesheet">
<style>
:root{
  --navy:#022e64;
  --navy2:#011f45;
  --cyan:#5fc7cf;
  --bg:#eef2f6;
  --panel:#ffffff;
  --line:#d7dde5;
  --line-dark:#aeb8c4;
  --text:#101828;
  --muted:#667085;
  --ok:#087443;
  --warn:#986b16;
  --danger:#b42318;
  --soft:#f7f9fb;
  --sk-blue:#022e64;
  --sk-blue-soft:#285ca8;
  --sk-blue2:#0b3a7a;
  --sk-light:#d7e6ff;
  --sk-pale:#f6faff;
  --sk-bg:#f7faff;
  --sk-border:#dbe3ef;
  --sk-border-soft:#eef2f7;
  --sk-text:#111;
  --sk-body:#555;
  --sk-muted:#667085;
  --sk-cyan:#5FC7CF;
  --sk-ok:#087443;
  --sk-danger:#8a1f1f;
  --sk-warning-bg:#fffbeb;
  --sk-warning-border:#fde68a;
  --sk-warning-text:#92400e;
  --sk-shadow:0 8px 26px rgba(0,0,0,.08);
  --sk-shadow-strong:0 14px 34px rgba(0,0,0,.12);

}
*{box-sizing:border-box;margin:0;padding:0}
html,body{  
  width:100%;
  min-height:100%;
  font-family:"Montserrat",system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;
  background:#fff;
  color:var(--sk-text);
  overflow-x:hidden;}
button,input,select,textarea{font:inherit}
button{cursor:pointer}
.shell{min-height:100vh;display:flex;flex-direction:column}
.topbar{
  transition: all 0.3s ease;    
  width:100%;
  min-height:420px;
  background: linear-gradient(rgba(2, 46, 100, 0.6), rgba(2, 46, 100, 0.8)), url("https://static.wixstatic.com/media/394052_7dff68b5293446059793713ff847242a~mv2.png") center/cover;
  padding:76px 32px 54px;
  display:flex;
  flex-direction:column;
  align-items:center;
  justify-content:center;
  text-align:center;
}
.brand{  
    font-size:12px;
  font-weight:800;
  color:var(--sk-cyan);
  text-transform:uppercase;
  letter-spacing:.14em;
  margin-bottom:10px;
}
.brand small{  
  font-size:clamp(36px,4vw,56px);
  line-height:1.1;
  letter-spacing:-.04em;
  font-weight:700;
  color:#fff;
  margin-bottom:16px;
}
.topmeta{display:flex;align-items:center;gap:9px;flex-wrap:wrap;justify-content:flex-end}
.badge{border:1px solid rgba(255,255,255,.28);padding:5px 7px;font-size:8px;font-weight:800;text-transform:uppercase;letter-spacing:.04em}
.main{flex:1;display:flex;min-height:0}
.sidebar{width:220px;background:#fff;border-right:1px solid var(--line);padding:12px 0;flex:0 0 auto}
.navbtn{width:100%;border:0;background:transparent;text-align:left;padding:10px 14px;color:#344054;font-weight:800;font-size:10px;border-left:3px solid transparent}
.navbtn:hover,.navbtn.active{background:#f3f8fb;color:var(--navy);border-left-color:var(--cyan)}
.content{flex:1;min-width:0;padding:18px}
.pagehead{display:flex;align-items:flex-start;justify-content:space-between;gap:14px;margin-bottom:14px}
.pagehead h1{  font-size:30px;
  font-weight:700;
  color:var(--sk-blue);
  margin-bottom:12px;
  letter-spacing:-.04em;
  text-align:center;}
.pagehead p{  color:#555;
  font-size:15px;
  line-height:1.6;
  margin-bottom:32px;
  max-width:780px;
  text-align:center;
  margin-inline:auto;
}
.actions{display:flex;gap:7px;flex-wrap:wrap;justify-content:flex-end}
.btn{min-height:36px;border:1px solid var(--navy);background:#fff;color:var(--navy);font-size:9px;font-weight:900;padding:0 11px;text-transform:uppercase;letter-spacing:.04em}
.btn.primary{background:var(--navy);color:#fff}
.btn.secondary{border-color:#9da9b7;color:#344054}
.btn.danger{border-color:var(--danger);color:var(--danger)}
.btn:disabled{opacity:.5;cursor:not-allowed}
.card{background:#fff;border:1px solid var(--line);margin-bottom:12px}
.cardhead{padding:9px 11px;border-bottom:1px solid var(--line);display:flex;align-items:center;justify-content:space-between;gap:10px}
.cardhead strong{font-size:10px;color:var(--navy);text-transform:uppercase;letter-spacing:.05em}
.cardbody{padding:11px}
.metrics{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:9px;margin-bottom:12px}
.metric{  background: #fff;
  border: 1px solid var(--sk-border);
  border-radius: 16px;
  padding: 32px;
  box-shadow: var(--sk-shadow);
  display: flex;
  flex-direction: column;}
.metric .n{  font-size: 20px;
  color: var(--sk-blue);
  line-height: 1.3;}
.metric .l{  color: var(--sk-body);
  font-size: 14px;
  line-height: 1.6;
  flex-grow: 1;}
.tablewrap{overflow:auto}
table{width:100%;border-collapse:collapse;background:#fff;font-size:9px}
th{background:#f4f6f8;color:#344054;text-align:left;font-size:8px;text-transform:uppercase;letter-spacing:.04em;padding:7px;border-bottom:1px solid var(--line);white-space:nowrap}
td{padding:7px;border-bottom:1px solid #edf0f3;vertical-align:top}
tr:hover td{background:#fbfcfd}
.status{font-size:8px;font-weight:900;text-transform:uppercase;padding:4px 6px;display:inline-block;border:1px solid #bbc6d2;background:#f7f9fb;color:#344054}
.status.ok{color:var(--ok);border-color:#9dceb6;background:#f1faf5}
.status.warn{color:var(--warn);border-color:#ddc586;background:#fff9e8}
.status.bad{color:var(--danger);border-color:#e1aaa5;background:#fff4f3}
.filters{display:grid;grid-template-columns:2fr repeat(3,1fr);gap:8px}
.field label{display:block;font-size:7px;text-transform:uppercase;font-weight:900;color:var(--muted);margin:0 0 4px}
.control{width:100%;height:35px;border:1px solid #bcc6d1;background:#fff;padding:0 8px;color:#101828;font-size:9px;outline:0}
textarea.control{height:auto;min-height:70px;padding:8px;resize:vertical}
.control:focus{border-color:var(--cyan);box-shadow:0 0 0 2px rgba(95,199,207,.16)}
.grid2{display:grid;grid-template-columns:1fr 1fr;gap:9px}
.grid3{display:grid;grid-template-columns:repeat(3,1fr);gap:9px}
.notice{  background: var(--sk-warning-bg);
  border: 1px solid var(--sk-warning-border);
  border-radius: 12px;
  padding: 24px;
  display: flex;
  gap: 20px;
  margin-bottom: 40px;
  box-shadow: var(--sk-shadow);}
.notice.warn{border-left-color:#c89f45;background:#fff9ea}
.notice.bad{border-left-color:var(--danger);background:#fff4f3}
.drawer{position:fixed;top:58px;right:-560px;bottom:0;width:min(560px,100vw);background:#fff;border-left:1px solid var(--line);z-index:50;transition:.2s;box-shadow:-20px 0 45px rgba(1,31,69,.14);overflow:auto}
.drawer.open{right:0}
.drawerhead{position:sticky;top:0;background:#fff;border-bottom:1px solid var(--line);padding:12px;display:flex;align-items:center;justify-content:space-between;gap:10px;z-index:2}
.drawerbody{padding:12px}
.empty{padding:25px;text-align:center;color:var(--muted);font-size:10px}
.code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:8px;color:#344054;background:#f3f5f7;padding:3px 5px}
@media(max-width:900px){
 .sidebar{display:none}.content{padding:10px}.metrics{grid-template-columns:1fr 1fr}.filters{grid-template-columns:1fr 1fr}.grid3{grid-template-columns:1fr}
}
@media(max-width:560px){
 .topbar{height:auto;min-height:58px;padding:10px}.main{display:block}.metrics,.filters,.grid2{grid-template-columns:1fr}.pagehead{display:block}.actions{justify-content:flex-start;margin-top:10px}
}

.customer-shell{max-width:1050px;margin:auto}.timeline{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}.docitem{border:1px solid var(--line);background:#fff;padding:10px;display:grid;grid-template-columns:44px 1fr auto;gap:9px;align-items:start}.docicon{width:40px;height:40px;background:#f2f7fb;border:1px solid #c9d5e0;display:grid;place-items:center;color:var(--navy);font-weight:900}.docitem h3{font-size:10px;margin:0 0 4px;color:var(--navy)}.docitem p{font-size:8px;color:var(--muted);margin:0;line-height:1.4}.docactions{display:flex;gap:5px;flex-wrap:wrap;justify-content:flex-end}.sectiontitle{font-size:11px;color:var(--navy);margin:17px 0 7px;text-transform:uppercase;letter-spacing:.05em}@media(max-width:700px){.timeline{grid-template-columns:1fr 1fr}.docitem{grid-template-columns:40px 1fr}.docactions{grid-column:1/-1;justify-content:flex-start}}
</style></head>
<body>
<div class="shell">
<div class="topbar"><div class="brand">SKANDI TRAVELS<br><small>MY TRAVEL DOCUMENTS</small></div><div class="topmeta"><span class="badge" id="bookingBadge">BOOKING</span><button class="btn secondary" id="refreshBtn" type="button">Refresh</button><button class="btn secondary" id="closeBtn" type="button">Close</button></div></div>
<main class="content customer-shell">
<div class="pagehead"><div><h1>Travel documents</h1><p>Your documents are generated from your booking and update automatically until they are formally issued.</p></div></div>
<div class="notice">Documents marked <strong>Action required</strong> need information, acceptance, or a signature from you. Internal operational documents are not shown here.</div>
<div class="metrics"><div class="metric"><div class="n" id="mReady">0</div><div class="l">Ready</div></div><div class="metric"><div class="n" id="mAction">0</div><div class="l">Action required</div></div><div class="metric"><div class="n" id="mIssued">0</div><div class="l">Issued</div></div><div class="metric"><div class="n" id="mChanges">0</div><div class="l">Travel changes</div></div></div>
<div id="documents"></div>
</main></div>
<script>
(() => {
"use strict";
const SOURCE="SKANDI_CUSTOMER_DOCUMENT_CENTER",PARENT="SKANDI_WIX_PARENT"; const $=id=>document.getElementById(id);
let bookingId="",docs=[];
function post(type,payload={}){window.parent.postMessage({source:SOURCE,type,payload,timestamp:new Date().toISOString()},"*")}
function statusClass(s){s=String(s||"").toUpperCase();if(["ISSUED","SENT","ACKNOWLEDGED","READY"].includes(s))return"ok";if(["WAITING_FOR_DATA","WAITING_FOR_SIGNATURE","WAITING_FOR_APPROVAL","REQUIRED"].includes(s))return"warn";if(["CANCELLED","REJECTED"].includes(s))return"bad";return""}
function friendlyStatus(s){return String(s||"DRAFT").replaceAll("_"," ")}
function groupFor(doc){const s=String(doc.status||"").toUpperCase();if(["WAITING_FOR_DATA","WAITING_FOR_SIGNATURE","WAITING_FOR_APPROVAL","REQUIRED"].includes(s))return"Action required";if(["ISSUED","SENT","ACKNOWLEDGED"].includes(s))return"Issued documents";if(String(doc.document_code||"").startsWith("F")||String(doc.document_code||"").startsWith("P10"))return"Travel changes";return"Upcoming / preparing"}
function render(){
 const root=$("documents");root.innerHTML="";
 const groups={"Action required":[],"Upcoming / preparing":[],"Issued documents":[],"Travel changes":[]};
 docs.forEach(d=>(groups[groupFor(d)]||groups["Upcoming / preparing"]).push(d));
 $("mAction").textContent=groups["Action required"].length;$("mReady").textContent=groups["Upcoming / preparing"].filter(d=>["READY","DRAFT"].includes(String(d.status).toUpperCase())).length;$("mIssued").textContent=groups["Issued documents"].length;$("mChanges").textContent=groups["Travel changes"].length;
 Object.entries(groups).forEach(([name,rows])=>{if(!rows.length)return;const h=document.createElement("div");h.className="sectiontitle";h.textContent=name;root.appendChild(h);rows.forEach(doc=>{const item=document.createElement("div");item.className="docitem";item.innerHTML=`<div class="docicon">${String(doc.document_code||"DOC").slice(0,3)}</div><div><h3>${doc.definition_name||doc.document_code||"Document"}</h3><p>${doc.document_number||"Preparing"} · ${friendlyStatus(doc.status)}</p></div><div class="docactions"><button class="btn secondary" data-open="${doc.id}">Open</button>${["WAITING_FOR_SIGNATURE","WAITING_FOR_DATA","REQUIRED"].includes(String(doc.status).toUpperCase())?`<button class="btn primary" data-action="${doc.id}">Complete</button>`:""}</div>`;root.appendChild(item)})});
 if(!docs.length)root.innerHTML='<div class="empty">No travel documents have been created for this booking yet.</div>';
}
const rootClick=e=>{const open=e.target.closest("[data-open]"),action=e.target.closest("[data-action]");if(open)post("CUSTOMER_DOCUMENT_OPEN",{documentId:open.dataset.open});if(action)post("CUSTOMER_DOCUMENT_COMPLETE",{documentId:action.dataset.action})};
$("documents").addEventListener("click",rootClick);$("refreshBtn").addEventListener("click",()=>post("CUSTOMER_DOCUMENT_REFRESH",{bookingId}));$("closeBtn").addEventListener("click",()=>post("CUSTOMER_DOCUMENT_CLOSE"));
window.addEventListener("message",e=>{let m=e.data;if(typeof m==="string"){try{m=JSON.parse(m)}catch{return}}if(!m||typeof m!=="object")return;if(m.source&&m.source!==PARENT)return;const p=m.payload||{};if(m.type==="CUSTOMER_DOCUMENTS_LOAD"){bookingId=String(p.bookingId||"");$("bookingBadge").textContent=bookingId||"BOOKING";docs=Array.isArray(p.documents)?p.documents:[];render()}if(m.type==="CUSTOMER_DOCUMENTS_ERROR"){document.getElementById("documents").innerHTML=`<div class="notice bad">${String(p.message||"Travel documents are unavailable.")}</div>`}});
post("CUSTOMER_DOCUMENT_CENTER_READY");
})();
</script>
</body></html>
```
