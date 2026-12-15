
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
 Object.entries(groups).forEach(([name,rows])=>{
   if (!rows.length) return;
   const heading = document.createElement("div");
   heading.className = "sectiontitle";
   heading.textContent = name;
   root.appendChild(heading);
   rows.forEach(doc => {
     const item = document.createElement("div");
     item.className = "docitem";
     const icon = document.createElement("div");
     icon.className = "docicon";
     icon.textContent = String(doc.document_code || "DOC").slice(0,3);
     const info = document.createElement("div");
     const title = document.createElement("h3");
     title.textContent = doc.definition_name || doc.document_code || "Document";
     const subtitle = document.createElement("p");
     subtitle.textContent = (doc.document_number || "Preparing") + " · " + friendlyStatus(doc.status);
     info.append(title, subtitle);
     const actions = document.createElement("div");
     actions.className = "docactions";
     const open = document.createElement("button");
     open.className = "btn secondary";
     open.dataset.open = doc.id;
     open.textContent = "Open";
     actions.appendChild(open);
     if (["WAITING_FOR_SIGNATURE","WAITING_FOR_DATA","REQUIRED"].includes(String(doc.status).toUpperCase())) {
       const complete = document.createElement("button");
       complete.className = "btn primary";
       complete.dataset.action = doc.id;
       complete.textContent = "Complete";
       actions.appendChild(complete);
     }
     item.append(icon, info, actions);
     root.appendChild(item);
   });
 });
 if(!docs.length)root.innerHTML='<div class="empty">No travel documents have been created for this booking yet.</div>';
}
const rootClick=e=>{const open=e.target.closest("[data-open]"),action=e.target.closest("[data-action]");if(open)post("CUSTOMER_DOCUMENT_OPEN",{documentId:open.dataset.open});if(action)post("CUSTOMER_DOCUMENT_COMPLETE",{documentId:action.dataset.action})};
$("documents").addEventListener("click",rootClick);$("refreshBtn").addEventListener("click",()=>post("CUSTOMER_DOCUMENT_REFRESH",{bookingId}));$("closeBtn").addEventListener("click",()=>post("CUSTOMER_DOCUMENT_CLOSE"));
window.addEventListener("message", event => {
  if (event.source !== window.parent) return;
  let message = event.data;
  if (typeof message === "string") {
    try { message = JSON.parse(message); } catch { return; }
  }
  if (message?.source !== PARENT) return;
  const payload = message.payload || {};
  if (message.type === "CUSTOMER_DOCUMENTS_LOAD") {
    bookingId = String(payload.bookingId || "");
    $("bookingBadge").textContent = bookingId || "BOOKING";
    docs = Array.isArray(payload.documents) ? payload.documents : [];
    render();
  } else if (message.type === "CUSTOMER_DOCUMENTS_ERROR") {
    docs = [];
    render();
    const notice = document.createElement("div");
    notice.className = "notice bad";
    notice.textContent = String(payload.message || "Travel documents are unavailable.");
    $("documents").replaceChildren(notice);
  }
});
post("CUSTOMER_DOCUMENT_CENTER_READY");
})();
