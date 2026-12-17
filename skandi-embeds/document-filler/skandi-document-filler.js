(() => {
"use strict";
const SOURCE="SKANDI_DOCUMENT_FILLER", PARENT="SKANDI_WIX_PARENT";
const $=id=>document.getElementById(id);
let revision, signature, download, timer, waiting=false, dirty=false, resultMessage="";
const inputs=new Map();
const display=v=>v===false?"No":v===true?"Yes":v==null||v===""?"—":String(v);
function notice(text,error=false) {
  $("formMessage").textContent=text;
  $("formMessage").classList.toggle("error",error);
}
function post(type,payload={}) {
  window.parent.postMessage({source:SOURCE,type:"DOCUMENT_FILLER_"+type,payload,timestamp:new Date().toISOString()},"*");
}
function clearDocument() {
  revision=null;
  signature=null;
  download=null;
  dirty=false;
  resultMessage="";
  inputs.clear();
  $("bookingForm").hidden=true;
  $("bookingAnswers").replaceChildren();
  $("bookingAnswers").classList.remove("has-sheet");
  $("signing").hidden=true;
  $("signer").value="";
  $("consent").checked=false;
  $("consentText").textContent="";
  $("formStatus").textContent="My SKANDI";
  $("formTitle").textContent="Booking form";
  $("formNumber").textContent="";
}
function busy(active) {
  clearTimeout(timer);
  waiting=active;
  $("bookingAnswers").disabled=active;
  $("signing").disabled=active;
  for (const button of document.querySelectorAll(".booking-form button")) button.disabled=active;
  if (active) timer=setTimeout(()=>{
    busy(false);
    clearDocument();
    notice("The request could not be confirmed. Reload to check your document.",true);
  },20000);
}
function request(type,fields) {
  if (waiting) return;
  busy(true);
  notice(type==="READY" || type==="LOAD_REQUEST" ? "Loading document…" : "Saving…");
  post(type,revision ? {...revision,fields} : {});
}
function field(name,rule,value,editable,cell) {
  const writable=editable && rule.customerEditable===true && !rule.readOnly;
  const row=document.createElement(writable?"label":"div");
  row.textContent=(rule.label||name)+(writable && rule.required?" *":"");

  if (!writable) {
    row.className="entry";
    const text=document.createElement("span");
    text.textContent=display(value);
    row.append(text);
    return row;
  }
  const choices=rule.enum || (rule.type==="boolean"?[true,false]:null);
  const multiline=cell?cell.box==="long":rule.type==="text" || (rule.type==="string" && rule.maxLength>200);
  const node=document.createElement(choices?"select":multiline?"textarea":"input");
  node.required=!!rule.required;
  node.autocomplete="off";
  if (choices) {
    node.add(new Option("Choose an answer",""));
    choices.forEach((v,i)=>node.add(new Option(display(v),String(i),false,v===value)));
  } else {
    if (!multiline) {
      node.type=rule.type==="date" || rule.format==="date" ? "date" :
        ["number","integer"].includes(rule.type) ? "number":"text";
      if (node.type==="number") node.step=rule.type==="integer"?"1":"any";
    }
    for (const [from,to] of [["maxLength","maxLength"],["minLength","minLength"],["minimum","min"],["maximum","max"]]) {
      if (rule[from]!=null) node[to]=rule[from];
    }
    node.value=value??"";
  }
  row.append(node);
  inputs.set(name,{node,choices});
  return row;
}
function load(data) {
  const doc=data.instance, def=data.definition;
  if (!doc?.id || !doc.updated_at || !Number.isSafeInteger(doc.version) || !def) {
    clearDocument();
    notice("Document details are incomplete. Reload to try again.",true);
    return;
  }
  revision={documentId:doc.id,expectedVersion:doc.version,expectedUpdatedAt:doc.updated_at};
  dirty=false;
  signature=data.signature;
  download=null;
  $("signing").hidden=!signature?.digest;
  $("signer").value="";
  $("consent").checked=false;
  $("consentText").textContent=signature?.consent||"";
  $("downloadCopy").hidden=!data.canDownload;
  inputs.clear();
  $("bookingAnswers").replaceChildren();
  $("bookingAnswers").classList.remove("has-sheet");
  $("formTitle").textContent=def.name||doc.definition_name||"Booking form";
  $("formStatus").textContent=String(doc.status||"").replaceAll("_"," ");
  $("formNumber").textContent=[doc.document_number,"Version "+doc.version].filter(Boolean).join(" · ");
  const schema=def.field_schema||{};
  const entries=Array.isArray(schema)?schema.map(r=>[r.name,r]):Object.entries(schema.properties||{});
  const values=(doc.issued_payload||doc.live_payload)?.fields||{};
  const sheet=window.SkandiForm?.applies(def.layout);
  const answer=(r,cell)=>field(r.key,r,Object.hasOwn(values,r.key)?values[r.key]:null,data.editable,cell);
  $("bookingAnswers").style.borderTop=sheet?"":"18px solid #022e64";
  if(sheet){
    $("formNumber").textContent="Document revision "+doc.version;
    $("bookingAnswers").classList.add("has-sheet");
    window.SkandiForm.mount($("bookingAnswers"),{layout:def.layout,title:def.name,number:doc.document_number,
      version:def.template_version,mode:"Booking member",sections:def.instructions,answer,
      fields:entries.map(([key,rule])=>({...rule,key}))});
  }else{
    for(const [i,section] of (def.instructions||[]).entries()){
      const wrap=document.createElement("section");
      const title=document.createElement("h3"),copy=document.createElement("div");
      if(section.anchor)wrap.dataset.reference=section.anchor;
      copy.className="document-rich-content";
      title.textContent=(i+1)+". "+section.title;
      if(section.bodyHtml){copy.className="document-rich-content";copy.innerHTML=window.SkandiForm.richHtml(section.bodyHtml);}
      else{copy.textContent=section.body;copy.style.whiteSpace="pre-wrap";}
      wrap.append(title,copy);$("bookingAnswers").append(wrap);
    }
    for(const [key,r] of entries)$("bookingAnswers").append(answer({...r,key}));
    window.SkandiForm?.decorateRecord?.($("bookingAnswers"),{layout:def.layout,number:doc.document_number,
      version:def.template_version,mode:"Booking member"});
  }
  const edit=inputs.size>0;
  const receipt=data.canAcknowledge===true && !!doc.issued_payload && entries.length>0;
  $("submitAnswers").hidden=$("saveAnswers").hidden=!edit;
  $("ackReceipt").hidden=!receipt;
  $("printAnswers").hidden=edit || !entries.length;
  $("bookingForm").hidden=false;
  const hint=signature?.digest?"Review these answers before signing. You can contact SKANDI to request corrections.":
    doc.status==="WAITING_FOR_APPROVAL"?"Your document is awaiting staff approval.":edit?"Complete the required fields marked * or save a draft to finish later.":
    !entries.length?"There are no fields to display for this version. Contact SKANDI if you expected a document.":
    receipt?"Review this copy before confirming that you received it. This records receipt only.":
    doc.status==="ACKNOWLEDGED"?"Receipt confirmed.":doc.status==="UNDER_REVIEW"?"Your answers are with our team for review.":
    "This version is read only.";
  notice([resultMessage,hint].filter(Boolean).join(" "));
  resultMessage="";
}
function save(submit) {
  if (!revision || !inputs.size || waiting) return;
  const fields={};
  for (const [key,{node,choices}] of inputs) {
    if ((submit || node.value || node.validity.badInput) && !node.reportValidity()) return;
    fields[key]=node.value==="" ? null : choices ? choices[Number(node.value)] :
      node.type==="number"?node.valueAsNumber:node.value;
  }
  request(submit?"SUBMIT":"SAVE_DRAFT",fields);
}
$("bookingForm").oninput=()=>{dirty=true;};
$("bookingForm").onsubmit=e=>{e.preventDefault();save(true);};
$("saveAnswers").onclick=()=>save(false);
$("ackReceipt").onclick=()=>{if (revision && !$("ackReceipt").hidden) request("ACKNOWLEDGE");};
$("printAnswers").onclick=()=>window.print();
$("signCopy").onclick=()=>{
  if(waiting||!revision||!signature?.digest)return;
  const name=$("signer").value.trim();
  if (!name || !$("consent").checked) return notice("Enter your full name and confirm your intent to sign.",true);
  busy(true);notice("Recording your signature…");
  post("SIGN",{...revision,name,digest:signature.digest,consent:true});
};
$("downloadCopy").onclick=()=>{
  if(waiting||!revision||$("downloadCopy").hidden)return;
  download=revision;busy(true);notice("Preparing your issued PDF…");
  post("PDF",revision);
};
async function receivePdf(p) {
  const stamp=download;
  if(!waiting || !stamp || stamp!==revision || p.documentId!==stamp.documentId || p.version!==stamp.expectedVersion)return;
  try {
    const bytes=Uint8Array.from(atob(p.base64),s=>s.charCodeAt(0));
    if(String.fromCharCode(...bytes.slice(0,5))!=="%PDF-"||!p.deliveryId)throw new Error();
    const hash=new Uint8Array(await crypto.subtle.digest("SHA-256",bytes));
    if(!waiting || stamp!==revision || download!==stamp)return;
    const sha256=Array.from(hash,b=>b.toString(16).padStart(2,"0")).join("");
    download={stamp,deliveryId:p.deliveryId,bytes,fileName:p.fileName};
    post("PDF_RECEIVED",{...stamp,deliveryId:p.deliveryId,sha256});
  } catch {
    download=null;busy(false);notice("This PDF could not be verified. Try again.",true);
  }
}
function releasePdf(p){
  if(!waiting||!download?.stamp||download.stamp!==revision||!p.ok||p.deliveryId!==download.deliveryId||
    p.documentId!==revision.documentId||p.version!==revision.expectedVersion)return;
  const link=document.createElement("a");
  const url=URL.createObjectURL(new Blob([download.bytes],{type:"application/pdf"}));
  link.href=url;link.download=download.fileName;link.textContent="Save PDF";
  download=null;busy(false);notice("PDF received. ");
  $("formMessage").append(link);link.click();
  setTimeout(()=>{URL.revokeObjectURL(url);link.remove();},60000);
}
function leave(action) {
  if (dirty) {
    notice("You have unsaved changes. ");
    const discard=document.createElement("button");
    discard.type="button";
    discard.textContent="Discard changes and continue";
    discard.onclick=()=>{dirty=false;action();};
    $("formMessage").append(discard);
  } else action();
}
$("formsBack").onclick=()=>leave(()=>post("BACK"));
$("formsRetry").onclick=()=>leave(()=>{clearDocument();request("LOAD_REQUEST");});
window.addEventListener("message",event=>{
  if (event.source!==window.parent) return;
  let m=event.data;
  if (typeof m==="string") {try {m=JSON.parse(m);} catch {return;}}
  if (m?.source!==PARENT) return;
  const p=m.payload||{};
  if (m.type==="DOCUMENT_FILLER_PDF_RESULT") return receivePdf(p);
  if (m.type==="DOCUMENT_FILLER_PDF_CONFIRMED") return releasePdf(p);
  if (m.type==="DOCUMENT_FILLER_LOAD") {
    if (!waiting && dirty) return;
    busy(false);
    $("formsRetry").hidden=false;
    $("formsBack").textContent="‹ Travel documents";
    load(p);
  } else if (m.type==="DOCUMENT_FILLER_ERROR") {
    busy(false);
    resultMessage="";
    if (!["DOCUMENT_REQUIRED_FIELDS_MISSING","DOCUMENT_FIELD_VALUE_INVALID"].includes(p.code)) {
      clearDocument();
    }
    const incomplete=p.code==="DOCUMENT_CONTEXT_REQUIRED";
    $("formsRetry").hidden=incomplete;
    $("formsBack").textContent=incomplete&&!p.hasBooking?"‹ My trips":"‹ Travel documents";
    notice(incomplete
      ? (p.hasBooking?"Choose a form from your travel documents.":"Open a trip in My SKANDI and choose a booking form.")
      : (p.message || "The request failed. Reload before continuing."),!incomplete);
  } else if (["DOCUMENT_FILLER_SIGN_RESULT","DOCUMENT_FILLER_SAVE_RESULT","DOCUMENT_FILLER_ACKNOWLEDGE_RESULT","DOCUMENT_FILLER_SUBMIT_RESULT"].includes(m.type) && p.ok) {
    // The controller reloads the newly committed version before accepting edits.
    revision=null;
    dirty=false;
    resultMessage=m.type==="DOCUMENT_FILLER_ACKNOWLEDGE_RESULT"?"":p.message||m.message||"";
    notice("Updating this copy…");
    busy(true);
  }
});
request("READY");
})();
