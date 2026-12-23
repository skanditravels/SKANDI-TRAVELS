
const SOURCE="SKANDI_DOCUNET_ADMIN";
const MODULE="SKANDI_DOCUNET_ADMIN";
const SCHEMA_VERSION="SKANDI_DOCUNET_V1";
const SERVICE_LABELS={ALL:"All Services",DESTINATION:"Destination Services",TRANSFERS:"Transfers",TOURS:"Tours & Activities",PACKAGES:"Travel Packages"};
const MARKET_LABELS={ALL:"All Markets",USNYC:"USNYC · New York",SESTO:"SESTO · Stockholm",GRHER:"GRHER · Crete"};
const AUDIENCE_LABELS={ALL:"All Teams",OPERATIONS:"Operations",DESTINATION_STAFF:"Destination Staff",CUSTOMER_CARE:"Customer Care",PARTNER_MANAGEMENT:"Partner Management"};
let state={session:{},categories:[],documents:[],audit:[],storageFiles:[],existingStoragePath:"",editingDocId:"",editingCatId:"",previewUrl:"",selectedPdfFile:null,pendingUpload:null,uploadRequestId:"",uploadInFlight:false};
const MAX_PDF_BYTES=50*1024*1024;
const pdfErrors={
  DOCUNET_ACTION_UNCONFIRMED:"DocuNet could not confirm this action. Refresh the register and check Revisions before trying again.",
  DOCUNET_ADMIN_ACCESS_REQUIRED:"You need DocuNet Administration access for this action.",
  DOCUNET_ACTIVE_CATEGORY_REQUIRED:"Choose an active DocuNet category.",
  DOCUNET_SCOPE_REQUIRED:"Select services, markets and audiences. Use All on its own.",
  DOCUNET_DOCUMENT_CODE_ALREADY_EXISTS:"This code is already registered. Open its revision history before uploading another copy.",
  DOCUNET_REVISION_ALREADY_EXISTS:"This revision already exists. Open Revisions to review it.",
  DOCUNET_DOCUMENT_CHANGED_REFRESH:"The document changed. Refresh the register and review the current revision.",
  DOCUNET_REVISION_CHANGED_REFRESH:"The revision changed. Reopen the revision history.",
  DOCUNET_NOT_YET_EFFECTIVE:"This revision can be published on or after its effective date.",
  DOCUNET_DRAFT_REQUIRED:"Only a draft can be published. Check the current revision status.",
  DOCUNET_SAVE_METADATA_FIRST:"Save the document details before publishing.",
  DOCUNET_UPLOAD_SESSION_EXPIRED:"The upload session expired. Check Supabase PDF files before uploading again.",
  DOCUNET_STORAGE_REFERENCED_BY_OTHER_SYSTEM:"The file is reserved by another record or an active upload. Check its reference in the storage list.",
  DOCUNET_STORAGE_ALREADY_REGISTERED_OR_PENDING:"This PDF is already registered or pending. Check the register and its revision history.",
  DOCUNET_STORAGE_EXPECTED_PDF:"DocuNet could not confirm the stored file is a PDF. Check the file type in the storage list.",
  DOCUNET_VALID_PDF_REQUIRED:"DocuNet requires a nonempty PDF no larger than 50 MB.",
  DOCUNET_STORAGE_CHANGED_REFRESH:"The stored file changed or its size differs from the upload. Refresh and review the PDF before trying again.",
  DOCUNET_PDF_INVALID:"DocuNet could not read this PDF. Check that it opens without a password and that the file is complete.",
  DOCUNET_PDF_SOURCE_FAILED:"DocuNet could not read the private PDF. Check its storage preview before retrying.",
  DOCUNET_PDF_ACCESS_FAILED:"DocuNet could not authenticate with Adobe PDF Services. Ask an administrator to check the service connection.",
  DOCUNET_PDF_UPLOAD_FAILED:"The PDF could not be transferred to Adobe PDF Services for verification.",
  DOCUNET_PDF_JOB_FAILED:"Adobe PDF Services could not complete the PDF properties check. Check that the PDF opens correctly.",
  DOCUNET_PDF_TIMEOUT:"PDF verification timed out. Check the revision history before retrying.",
  DOCUNET_PDF_VALIDATION_FAILED:"DocuNet could not verify the file with Adobe PDF Services. Check the PDF and the service before retrying.",
  DOCUNET_STORAGE_PDF_PAGE_COUNT_UNVERIFIED:"DocuNet could not verify the PDF page count. Check that the file opens and contains at least one page."
};
function adminMessage(m){
  const message=m.message||"";
  if(Object.hasOwn(pdfErrors,message))return pdfErrors[message];
  if(/^DOCUNET_[A-Z0-9_]+$/.test(message))return "DocuNet stopped the action ("+message+"). Check the record before retrying.";
  if(/unable to handle the request/i.test(message))return pdfErrors.DOCUNET_ACTION_UNCONFIRMED;
  return message||"Admin action failed.";
}
let bootstrapRequestId="",bootstrapRetryTimer=null,bootstrapDeadlineTimer=null,bootstrapAttempts=0;
function stopBootstrap(){
  clearTimeout(bootstrapRetryTimer);clearTimeout(bootstrapDeadlineTimer);
  bootstrapRetryTimer=null;bootstrapDeadlineTimer=null;bootstrapRequestId="";
}
function sendBootstrap(){
  if(!bootstrapRequestId)return;
  bootstrapAttempts++;
  post(bootstrapAttempts===1?"ADMIN_READY":"ADMIN_BOOTSTRAP",{requestId:bootstrapRequestId});
  if(bootstrapAttempts<4)bootstrapRetryTimer=setTimeout(sendBootstrap,3000);
}
function bootstrapMatches(message){
  return !!bootstrapRequestId&&(!message.requestId||message.requestId===bootstrapRequestId);
}

const $=id=>document.getElementById(id);
function post(type,payload={}){window.parent.postMessage({source:SOURCE,module:MODULE,schemaVersion:SCHEMA_VERSION,type,...payload},"*")}
function initLocalUtilities(){
  document.querySelectorAll("[data-global-path]").forEach(button=>{
    button.onclick=()=>post("NAVIGATE",{path:button.dataset.globalPath});
  });
  const security=$("globalSecurityBtn");
  if(security)security.onclick=()=>alert("Authenticated staff session · Controlled internal access · Supabase credentials remain backend-only.");
}
function esc(v=""){return String(v??"").replace(/[&<>"']/g,s=>({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[s]))}
function arr(v){return Array.isArray(v)?v:String(v||"").split(",").map(x=>x.trim()).filter(Boolean)}
function selectedCodes(id){
  const values=[...$(id).selectedOptions].map(o=>o.value).filter(Boolean);
  return values;
}
function setSelectedCodes(id,values){
  const selected=arr(values);const normalized=selected.length?selected:["ALL"];
  for(const value of normalized){
    if(![...$(id).options].some(option=>option.value===value)&&$(id).add)$(id).add(new Option(value+" (previous assignment)",value));
  }
  [...$(id).options].forEach(option=>option.selected=normalized.includes(option.value));
}
function labels(values,map){return arr(values).map(value=>map[value]||value)}
function normalizedAudienceValues(d){
  const values=arr(d.audiences||d.applicability?.audiences||d.audience);
  const aliases={"All staff":"ALL","Ground Operations":"OPERATIONS","Admin":"OPERATIONS","Management":"OPERATIONS"};
  return values.length?values.map(value=>aliases[value]||value):["ALL"];
}
function status(msg,mode=""){const e=$("status");e.textContent=msg||"";e.className=msg?`status show ${mode}`:"status"}
function fmt(v){
  if(!v)return "";
  if(/^\d{4}-\d{2}-\d{2}$/.test(v))return String(v);
  try{return new Date(v).toLocaleDateString()}catch(e){return String(v)}
}
function activePanel(name){
  if(name==="storage")refreshStorage();
  document.querySelectorAll("[data-panel]").forEach(b=>b.classList.toggle("active",b.dataset.panel===name));
  document.querySelectorAll(".panel").forEach(p=>p.classList.toggle("active",p.id===`panel-${name}`));
}
function categoryTitles(){return state.categories.map(c=>c.title||c.name||c.category).filter(Boolean)}
function setCategoryOptions(){
  const opts=`<option value="">All</option>`+categoryTitles().map(c=>`<option>${esc(c)}</option>`).join("");
  $("docCategory").innerHTML=opts;
  const selected=$("category").value;
  const active=state.categories.filter(c=>c.active!==false).map(c=>c.title||c.name).filter(Boolean);
  $("category").innerHTML='<option value="">Select a category</option>'+active.map(c=>`<option>${esc(c)}</option>`).join("");
  if(active.includes(selected))$("category").value=selected;
}
function docFilters(){return {query:$("docQuery").value.trim(),category:$("docCategory").value,publishStatus:$("docStatus").value,documentType:$("docType").value,service:$("docService").value,market:$("docMarket").value,audience:$("docAudience").value,admin:true,schemaVersion:SCHEMA_VERSION}}
function load(){
  stopBootstrap();bootstrapAttempts=0;
  bootstrapRequestId="DOCUNET-BOOT-"+Date.now()+"-"+Math.random().toString(36).slice(2,9);
  status("Loading document control...");
  bootstrapDeadlineTimer=setTimeout(()=>{
    stopBootstrap();
    status("DocuNet could not connect to its Wix page controller. Check the staff session and published page connection, then select Refresh.","error");
  },20000);
  sendBootstrap();
}
function searchDocs(){status("Searching documents...");post("ADMIN_SEARCH_DOCS",{filters:docFilters()})}
function distributionOptions(payload){
  for(const [field,filter,map,rows,key] of [
    ["audiences","docAudience",AUDIENCE_LABELS,payload.departments,"id"],
    ["markets","docMarket",MARKET_LABELS,payload.bases,"code"]
  ]){
    if(!Array.isArray(rows)||!rows.length)continue;
    const options=rows.map(row=>{
      const code=row[key];
      map[code]=row.name+" · "+code;
      return `<option value="${esc(code)}">${esc(map[code])}</option>`;
    }).join("");
    const values=selectedCodes(field),selected=$(filter).value;
    $(field).innerHTML=`<option value="ALL">${map.ALL}</option>`+options;
    $(filter).innerHTML='<option value="">All</option>'+options;
    setSelectedCodes(field,values);$(filter).value=selected;
  }
}
function renderBootstrap(payload){
  distributionOptions(payload);
  state.session=payload.session||{};state.categories=payload.categories||[];setCategoryOptions();
  renderCategories();
  post("ADMIN_SEARCH_DOCS",{filters:docFilters()});
  post("ADMIN_AUDIT_SEARCH",{});
}
function pills(d){
  const p=[];
  p.push(`<span class="pill ${d.publishStatus==="PUBLISHED"?"green":d.publishStatus==="ARCHIVED"?"red":"orange"}">${esc(d.publishStatus||"DRAFT")}</span>`);
  p.push(`<span class="pill">${esc(d.category||"Uncategorised")}</span>`);
  p.push(`<span class="pill">${esc(d.documentType||"Document")}</span>`);
  if(d.revision)p.push(`<span class="pill gray">Rev ${esc(d.revision)}</span>`);
  const serviceValues=arr(d.services||d.applicability?.services);
  const marketValues=arr(d.markets||d.applicability?.markets);
  const audienceValues=normalizedAudienceValues(d);
  if(serviceValues.length)p.push(`<span class="pill">${esc(labels(serviceValues,SERVICE_LABELS).join(", "))}</span>`);
  if(marketValues.length)p.push(`<span class="pill gray">${esc(labels(marketValues,MARKET_LABELS).join(", "))}</span>`);
  if(audienceValues.length)p.push(`<span class="pill gray">${esc(labels(audienceValues,AUDIENCE_LABELS).join(", "))}</span>`);
  if(d.requiresAcknowledgement)p.push(`<span class="pill orange">Ack required</span>`);
  if(d.publishStatus==="PUBLISHED"&&d.distributed===false)p.push(`<span class="pill orange">Unavailable in staff viewer</span>`);
  if(d.isCritical)p.push(`<span class="pill red">Critical</span>`);
  return p.join("");
}
function renderDocs(payload){
  state.documents=payload.documents||[];
  if(!state.documents.length){
    const filtered=Object.entries(docFilters()).some(([key,value])=>!["admin","schemaVersion"].includes(key)&&Boolean(value));
    $("docTable").innerHTML=filtered
      ?'<div class="card"><p>No registered documents match these filters.</p></div>'
      :'<div class="card"><h3>No registered documents yet</h3><p>PDFs already stored in the private Supabase bucket are not automatically published. Open Storage files to register an existing PDF as a controlled draft, or add a new document.</p><div class="actions"><button class="btn secondary" id="docunetEmptyStorageBtn">Open storage files</button><button class="btn" id="docunetEmptyCreateBtn">Add document</button></div></div>';
    const storage=$("docunetEmptyStorageBtn"),create=$("docunetEmptyCreateBtn");
    if(storage)storage.onclick=()=>activePanel("storage");
    if(create)create.onclick=()=>{clearDoc();activePanel("editor");};
    status("");return;
  }
  $("docTable").innerHTML=state.documents.map(d=>`
    <article class="row">
      <div>
        <div class="meta">${pills(d)}</div>
        <h3>${esc(d.title)}</h3>
        <p>${esc(d.documentCode||"")} · ${esc(d.summary||"")} ${d.effectiveDate?" · Effective "+esc(fmt(d.effectiveDate)):""}</p>
      </div>
      <div class="actions">
        ${(d.latestStoragePath||d.publishStatus==="PUBLISHED")?`<button class="btn secondary" data-preview-id="${esc(d._id)}" data-title="${esc(d.title)}">Read/preview</button>`:""}
        <button class="btn secondary" data-edit="${esc(d._id)}">Adjust</button>
        <button class="btn secondary" data-history="${esc(d._id)}" aria-expanded="false">Revisions</button>
        ${d.publishStatus==="ARCHIVED"?'<button class="btn" data-status="DRAFT">Restore as draft</button>':`
          <button class="btn" data-revise="${esc(d._id)}">New revision</button>
          ${d.publishStatus==="DRAFT"&&d.revisionId?'<button class="btn green" data-status="PUBLISHED">Review &amp; publish</button>':""}
          ${d.publishStatus==="PUBLISHED"?'<button class="btn secondary" data-status="DRAFT">Unpublish</button>':""}
          <button class="btn warn" data-status="ARCHIVED">Archive</button>`}
        <button class="btn danger" data-delete="${esc(d._id)}">Delete</button>
      </div>
      <div class="revision-history" hidden aria-live="polite"></div>
    </article>`).join("");
  document.querySelectorAll("[data-preview-id]").forEach(b=>b.onclick=()=>post("ADMIN_DOC_PREVIEW",{documentId:b.dataset.previewId,title:b.dataset.title}));
  document.querySelectorAll("[data-edit]").forEach(b=>b.onclick=()=>editDoc(b.dataset.edit,false));
  document.querySelectorAll("[data-revise]").forEach(b=>b.onclick=()=>editDoc(b.dataset.revise,true));
  document.querySelectorAll("[data-history]").forEach(button=>{
    const doc=state.documents.find(d=>d._id===button.dataset.history);
    const row=button.closest("article"),history=row.querySelector(".revision-history");
    row.querySelectorAll("[data-status]").forEach(b=>b.onclick=()=>changeStatus(doc,b.dataset.status));
    row.querySelector("[data-delete]").onclick=()=>{
      if(confirm("Remove this document from the register? Revisions and audit history will be retained."))
        post("ADMIN_DOC_DELETE",{documentId:doc.id,...versionOf(doc)});
    };
    button.onclick=()=>{
      history.hidden=!history.hidden;
      button.setAttribute("aria-expanded",String(!history.hidden));
      if(!history.hidden){
        history.textContent="Loading revisions…";
        post("ADMIN_DOC_HISTORY",{documentId:doc.id});
        setTimeout(()=>{if(history.textContent==="Loading revisions…")history.textContent="Revisions unavailable. Close and reopen to retry.";},20000);
      }
    };
  });
  status("");
}
function versionOf(d){
  return {expectedUpdatedAt:d.updatedAt,expectedRevisionId:d.revisionId};
}
function changeStatus(doc,publishStatus,revision=doc){
  const distribution=[labels(doc.services,SERVICE_LABELS),labels(doc.markets,MARKET_LABELS),labels(doc.audiences,AUDIENCE_LABELS)]
    .map(values=>values.join(", ")).join(" · ");
  const action=publishStatus==="PUBLISHED"?"Publish":publishStatus==="ARCHIVED"?"Archive":doc.publishStatus==="ARCHIVED"?"Restore as draft":"Unpublish";
  const ap=doc.accessPolicy||{};
  const channels=[ap.docunetAvailable!==false&&"DocuNet",ap.publicTemplateAccess==="OPEN"&&"Public template",
    ap.customerInstanceAccess==="SECURE_MEMBER_OR_ACCESS_CODE"&&"Customer",ap.reservationsAvailable&&"Reservations",
    ap.departureControlAvailable&&"Departure Control"].filter(Boolean).join(", ");
  const summary=[action+" "+doc.documentCode+" · Rev "+revision.revision+"?",doc.title,distribution,
    "Channels · "+(channels||"None"),doc.requiresAcknowledgement?"Acknowledgement required":"Acknowledgement optional",
    revision.effectiveDate?"Effective "+revision.effectiveDate:"",revision!==doc?"Replaces the current PDF.":""].filter(Boolean);
  if(publishStatus==="PUBLISHED"&&!doc.services.includes("ALL"))summary.push("Only profiles with an explicit service assignment will match. Use departments for staff assigned by team.");
  if(!confirm(summary.join("\n")))return;
  status("Checking the selected revision…");
  clearTimeout(state.releaseDeadline);
  state.releaseDeadline=setTimeout(()=>status("Status change not confirmed. Refresh the register before retrying.","error"),120000);
  post("ADMIN_DOC_STATUS",{documentId:doc.id,...versionOf(doc),publishStatus,revisionId:revision.revisionId});
}
function renderHistory(payload){
  const button=[...document.querySelectorAll("[data-history]")].find(b=>b.dataset.history===payload.documentId);
  if(!button)return;
  const history=button.closest("article").querySelector(".revision-history");
  const doc=state.documents.find(d=>d.id===payload.documentId);
  if(!doc||doc.updatedAt!==payload.updatedAt){history.textContent="The document changed. Refresh the register.";return;}
  history.innerHTML=payload.revisions.map((r,i)=>`
    <div class="revision-item">
      <div><b>Rev ${esc(r.revision)}</b> · ${esc(r.status)}${r.current?" · Current":""}
        <p>${esc(r.fileName)} · Saved ${esc(fmt(r.createdAt))}${r.effectiveDate?" · Effective "+esc(r.effectiveDate):""}</p>
      </div>
      <div class="actions"><button class="btn secondary" data-view-rev="${i}">Preview PDF</button>
        ${r.status==="DRAFT"&&doc.publishStatus!=="ARCHIVED"?`<button class="btn green" data-publish-rev="${i}">Review &amp; publish</button>`:""}
      </div>
    </div>`).join("")||"No revisions recorded.";
  if(payload.truncated)history.insertAdjacentText("beforeend","Showing the latest 500 revisions.");
  history.querySelectorAll("[data-view-rev]").forEach(b=>b.onclick=()=>{
    const r=payload.revisions[b.dataset.viewRev];
    post("ADMIN_DOC_PREVIEW",{documentId:doc.id,revisionId:r.revisionId,title:doc.title+" · Rev "+r.revision});
  });
  history.querySelectorAll("[data-publish-rev]").forEach(b=>b.onclick=()=>changeStatus(doc,"PUBLISHED",payload.revisions[b.dataset.publishRev]));
}
// The universal receiver rejects nested frames in initial HTML.
// Only create the native PDF viewer after the authenticated parent returns
// a signed, short-lived URL for the private controlled document bucket.
function controlledPdfUrl(value){
  try{
    const url=new URL(String(value||""));
    if(url.protocol!=="https:"||url.username||url.password||
      !url.pathname.startsWith("/storage/v1/object/sign/docunet-controlled/")||
      !url.searchParams.get("token"))return "";
    url.hash="";return url.href;
  }catch(_){return "";}
}
function closePreview(){
  $("pdfPreviewHost").replaceChildren();
  $("viewer").classList.remove("open");
  $("viewerMeta").textContent="";
  state.previewUrl="";
}
function preview(value,title){
  const url=controlledPdfUrl(value);
  closePreview();
  if(!url){status("A valid private DocuNet PDF link was not returned. Try opening the preview again.","error");return;}
  const frame=document.createElement("iframe");
  frame.id="pdfFrame";frame.className="pdf";frame.title="Document preview";
  frame.referrerPolicy="no-referrer";
  frame.src=url+"#toolbar=1&navpanes=1&view=FitH";
  $("pdfPreviewHost").replaceChildren(frame);
  state.previewUrl=url;
  $("viewerTitle").textContent=title||"Document preview";
  $("viewerMeta").textContent="Private PDF · temporary signed access";
  $("viewer").classList.add("open");window.scrollTo({top:0,behavior:"smooth"});
}
function bytesLabel(bytes){
  const units=["B","KB","MB","GB"];let value=Number(bytes||0),i=0;
  while(value>=1024&&i<units.length-1){value/=1024;i++;}
  return `${value.toFixed(i?1:0)} ${units[i]}`;
}
function fileState(message,mode=""){
  const el=$("uploadFileState");if(!el)return;
  el.textContent=message;el.className=`file-state ${mode}`.trim();
}
function validatePdf(file){
  if(!file)return "Select a PDF file.";
  const name=String(file.name||"");
  const pdfType=file.type==="application/pdf"||/\.pdf$/i.test(name);
  if(!pdfType)return "Only PDF files are accepted.";
  if(!file.size)return "The selected PDF is empty.";
  if(file.size>MAX_PDF_BYTES)return `The PDF exceeds the ${bytesLabel(MAX_PDF_BYTES)} limit.`;
  return "";
}
function selectPdf(file){
  const error=validatePdf(file);
  if(error){state.selectedPdfFile=null;fileState(error,"error");status(error,"warn");return false;}
  state.existingStoragePath="";$("saveDocBtn").textContent="Upload PDF as draft";state.selectedPdfFile=file;
  fileState(`${file.name} · ${bytesLabel(file.size)} · PDF READY`,"ready");
  $("uploadEngineStatus").textContent="PDF selected and ready for secure Supabase upload.";
  status("PDF selected. Complete the metadata and save the draft for review.","ok");
  return true;
}
function setUploadBusy(busy,message=""){
  state.uploadInFlight=busy;
  clearTimeout(state.uploadDeadline);
  if(busy)state.uploadDeadline=setTimeout(()=>{
    setUploadBusy(false);
    state.pendingUpload=null;
    status("Save not confirmed. Refresh and check the register and storage files before retrying.","error");
  },120000);
  $("clearDocBtn").disabled=busy;
  $("saveDocBtn").disabled=busy;
  $("docControlUploadButton").disabled=busy||!!state.existingStoragePath||$("saveDocBtn").hidden;
  if(message)fileState(message,busy?"uploading":"ready");
}
function validMetadata(meta){
  const problems=[];
  if(!meta.title||!meta.documentCode||!meta.revision||!meta.category||!$("owner").value.trim())problems.push("Enter the title, code, revision, owner and an active category.");
  for(const key of ["services","markets","audiences"]){
    const list=meta[key];
    if(!list.length || (list.length>1&&list.includes("ALL")))problems.push("Choose either all "+key+" or specific "+key+".");
  }
  if(problems.length)status(problems.join(" "),"warn");
  return !problems.length;
}
function requestSupabaseUpload(){
  const meta=collectDoc();
  if(!validMetadata(meta))return;
  const input=$("docControlUploadButton");
  const file=state.selectedPdfFile||input.files?.[0];
  const error=validatePdf(file);
  if(error){fileState(error,"error");return status(error,"warn");}
  state.selectedPdfFile=file;
  state.uploadRequestId=`DOCUP-${Date.now()}-${Math.random().toString(36).slice(2,8)}`;
  state.pendingUpload={metadata:meta,file};
  setUploadBusy(true,`REQUESTING SIGNED SUPABASE URL · ${file.name}`);
  status("Requesting secure Supabase upload authorization...","warn");
  post("ADMIN_SUPABASE_UPLOAD_INIT",{
    requestId:state.uploadRequestId,
    metadata:meta,
    file:{name:file.name,size:file.size,type:file.type||"application/pdf",lastModified:file.lastModified},
    storageProvider:"SUPABASE"
  });
}
async function uploadToSupabase(payload){
  const pending=state.pendingUpload;
  if(!pending||!pending.file)return status("The selected PDF is no longer available. Select it again.","error");
  if(payload.requestId&&payload.requestId!==state.uploadRequestId)return;
  const uploadUrl=payload.uploadUrl||payload.signedUrl;
  if(!uploadUrl){setUploadBusy(false);return status("Supabase upload authorization did not include an upload URL.","error");}
  try{
    const headers={"Content-Type":pending.file.type||"application/pdf",...(payload.headers||{})};
    setUploadBusy(true,`UPLOADING TO SUPABASE · ${pending.file.name} · ${bytesLabel(pending.file.size)}`);
    status("Uploading PDF directly to Supabase Storage...","warn");
    const response=await fetch(uploadUrl,{method:payload.method||"PUT",headers,body:pending.file});
    if(state.pendingUpload!==pending)return;
    if(!response.ok)throw new Error(`Upload failed (${response.status})`);
    fileState(`${pending.file.name} · UPLOAD COMPLETE · WAITING FOR RECORD SAVE`,"ready");
    status("PDF uploaded. Saving the controlled document record...","warn");
    post("ADMIN_DOC_SAVE_WITH_UPLOAD",{
      requestId:state.uploadRequestId,
      metadata:pending.metadata,
      storageProvider:"SUPABASE",
      file:{name:pending.file.name,size:pending.file.size,type:pending.file.type||"application/pdf",lastModified:pending.file.lastModified},
      storage:{bucket:payload.bucket||"",path:payload.path||payload.storagePath||"",publicUrl:payload.publicUrl||"",signedReadUrl:payload.signedReadUrl||""}
    });
  }catch(error){
    setUploadBusy(false);
    fileState(`UPLOAD FAILED · ${error.message}`,"error");
    status(error.message||"Supabase PDF upload failed.","error");
    post("ADMIN_SUPABASE_UPLOAD_FAILED",{requestId:state.uploadRequestId,message:error.message||"Upload failed"});
  }
}
function bindPdfUpload(){
  const input=$("docControlUploadButton"),drop=$("pdfDropzone");
  input.addEventListener("change",()=>selectPdf(input.files?.[0]));
  ["dragenter","dragover"].forEach(type=>drop.addEventListener(type,e=>{e.preventDefault();if(!state.uploadInFlight)drop.classList.add("dragover")}));
  ["dragleave","drop"].forEach(type=>drop.addEventListener(type,e=>{e.preventDefault();drop.classList.remove("dragover")}));
  drop.addEventListener("drop",e=>{if(state.uploadInFlight)return;const file=e.dataTransfer?.files?.[0];if(file&&selectPdf(file)){try{const dt=new DataTransfer();dt.items.add(file);input.files=dt.files}catch(_e){}}});
  drop.addEventListener("keydown",e=>{if((e.key==="Enter"||e.key===" ")&&!state.uploadInFlight&&e.target===drop){e.preventDefault();input.click()}});
}
function configureEditor(mode){
  const upload=mode==="upload"||mode==="revision";
  const locked=mode==="revision"&&state.editingDoc?.publishStatus==="PUBLISHED";
  document.querySelectorAll("#panel-editor .form-section input,#panel-editor .form-section select,#panel-editor .form-section textarea").forEach(field=>{
    field.disabled=locked && !["revision","effectiveDate","searchText"].includes(field.id);
  });
  $("pdfDropzone").hidden=!upload;
  $("pdfEngine").classList.toggle("no-upload",!upload);
  $("pdfHeading").textContent=upload?"PDF upload":mode==="storage"?"Stored PDF":"Current PDF";
  $("docControlUploadButton").disabled=!upload;
  $("saveMetaBtn").hidden=mode!=="metadata";
  $("saveDocBtn").hidden=mode==="metadata";
  $("publishStatus").disabled=true;
  $("pageCount").readOnly=true;
  $("documentCode").readOnly=!!state.editingDocId;
  for(const id of ["revision","effectiveDate","searchText"])$(id).readOnly=mode==="metadata";
}
function clearDoc(){clearTimeout(state.uploadDeadline);$("clearDocBtn").disabled=false;state.existingStoragePath="";state.storageStamp="";state.editingDoc=null;$("saveDocBtn").textContent="Upload PDF as draft";
  state.editingDocId="";state.selectedPdfFile=null;state.pendingUpload=null;state.uploadRequestId="";state.uploadInFlight=false;$("editorTitle").textContent="Add document / new revision";
  ["title","shortTitle","documentCode","revision","effectiveDate","tags","summary","searchText"].forEach(id=>$(id).value="");
  $("owner").value="SKANDI Travels";$("pageCount").value="";$("documentType").value="Manual";$("publishStatus").value="DRAFT";$("category").value="";$("requiresAcknowledgement").value="false";$("isCritical").value="false";
  setSelectedCodes("services",["ALL"]);setSelectedCodes("markets",["ALL"]);setSelectedCodes("audiences",["ALL"]);
  const input=$("docControlUploadButton");if(input){input.value="";input.disabled=false;}$("saveDocBtn").disabled=false;
  fileState("No PDF selected");$("uploadEngineStatus").textContent="File type and size are checked before upload. DocuNet verifies the stored PDF before saving a draft.";
  if($("publicTemplateAccess"))$("publicTemplateAccess").value="HIDDEN";
  if($("customerInstanceAccess"))$("customerInstanceAccess").value="NONE";
  if($("allowBlankDownload"))$("allowBlankDownload").value="false";
  if($("allowBlankFill"))$("allowBlankFill").value="false";
  if($("allowSelfStart"))$("allowSelfStart").value="false";
  if($("reservationsAvailable"))$("reservationsAvailable").value="false";
  if($("departureControlAvailable"))$("departureControlAvailable").value="false";
  if($("docunetAvailable"))$("docunetAvailable").value="true";
  if($("sensitivityClass"))$("sensitivityClass").value="STANDARD";
  if($("officialSourceUrl"))$("officialSourceUrl").value="";
  configureEditor("upload");
}
function editDoc(id,revisionMode){
  clearDoc();
  const d=state.documents.find(x=>x._id===id)||{};
  activePanel("editor");state.editingDocId=id;state.editingDoc=d;
  configureEditor(revisionMode?"revision":"metadata");
  $("editorTitle").textContent=revisionMode?"Add new revision":"Adjust document";
  $("title").value=d.title||"";$("shortTitle").value=d.shortTitle||d.short||"";$("documentCode").value=d.documentCode||d.code||"";$("owner").value=d.owner||"SKANDI Travels";$("revision").value=revisionMode?"":(d.revision||"");$("pageCount").value=Number(d.pageCount||d.pages||1);
  $("documentType").value=d.documentType||"Manual";$("category").value=d.category||d.group||"";
  setSelectedCodes("services",d.services||d.applicability?.services||["ALL"]);setSelectedCodes("markets",d.markets||d.applicability?.markets||["ALL"]);setSelectedCodes("audiences",normalizedAudienceValues(d));
  $("effectiveDate").value=d.effectiveDate?String(d.effectiveDate).slice(0,10):"";$("publishStatus").value=revisionMode?"DRAFT":d.publishStatus;
  $("tags").value=arr(d.tags).join(", ");$("requiresAcknowledgement").value=String(!!d.requiresAcknowledgement);$("isCritical").value=String(!!d.isCritical);$("summary").value=d.summary||"";$("searchText").value=d.searchText||"";const ap=d.accessPolicy||{};if($("publicTemplateAccess"))$("publicTemplateAccess").value=ap.publicTemplateAccess||d.publicTemplateAccess||"HIDDEN";if($("customerInstanceAccess"))$("customerInstanceAccess").value=ap.customerInstanceAccess||d.customerInstanceAccess||"NONE";if($("allowBlankDownload"))$("allowBlankDownload").value=String(!!(ap.allowBlankDownload??d.allowBlankDownload));if($("allowBlankFill"))$("allowBlankFill").value=String(!!(ap.allowBlankFill??d.allowBlankFill));if($("allowSelfStart"))$("allowSelfStart").value=String(!!(ap.allowSelfStart??d.allowSelfStart));if($("reservationsAvailable"))$("reservationsAvailable").value=String(!!(ap.reservationsAvailable??d.reservationsAvailable));if($("departureControlAvailable"))$("departureControlAvailable").value=String(!!(ap.departureControlAvailable??d.departureControlAvailable));if($("docunetAvailable"))$("docunetAvailable").value=String(ap.docunetAvailable??d.docunetAvailable??true);if($("sensitivityClass"))$("sensitivityClass").value=ap.sensitivityClass||d.sensitivityClass||"STANDARD";if($("officialSourceUrl"))$("officialSourceUrl").value=ap.officialSourceUrl||d.officialSourceUrl||"";
  const note=revisionMode?(d.publishStatus==="PUBLISHED"?"The current PDF stays published. This draft uses the document’s existing distribution. Publish it from Revisions.":"Select a PDF and enter its new revision."):"Use New revision to replace the PDF, change its effective date or update its search text.";
  $("uploadEngineStatus").textContent=note;
  if(revisionMode){$("effectiveDate").value="";$("pageCount").value="";}
  status(note,"warn");
}
function collectDoc(){
  const services=selectedCodes("services"),markets=selectedCodes("markets"),audiences=selectedCodes("audiences");
  const metadata={documentId:state.editingDocId,title:$("title").value.trim(),shortTitle:$("shortTitle").value.trim(),documentCode:$("documentCode").value.trim(),owner:$("owner").value.trim()||"SKANDI Travels",revision:$("revision").value.trim(),documentType:$("documentType").value,category:$("category").value,group:$("category").value,services,markets,audiences,audience:audiences.join(","),applicability:{services,markets,audiences},effectiveDate:$("effectiveDate").value,publishStatus:$("publishStatus").value,pageCount:Math.max(1,Number($("pageCount").value||1)),pages:Math.max(1,Number($("pageCount").value||1)),tags:arr($("tags").value),requiresAcknowledgement:$("requiresAcknowledgement").value==="true",isCritical:$("isCritical").value==="true",summary:$("summary").value.trim(),searchText:$("searchText").value.trim(),schemaVersion:SCHEMA_VERSION};
  metadata.accessPolicy={publicTemplateAccess:$("publicTemplateAccess")?.value||"HIDDEN",customerInstanceAccess:$("customerInstanceAccess")?.value||"NONE",allowBlankDownload:$("allowBlankDownload")?.value==="true",allowBlankFill:$("allowBlankFill")?.value==="true",allowSelfStart:$("allowSelfStart")?.value==="true",reservationsAvailable:$("reservationsAvailable")?.value==="true",departureControlAvailable:$("departureControlAvailable")?.value==="true",docunetAvailable:$("docunetAvailable")?.value!=="false",docunetAdminAvailable:true,sensitivityClass:$("sensitivityClass")?.value||"STANDARD",officialSourceUrl:$("officialSourceUrl")?.value.trim()||""};metadata.viewerMapping={id:metadata.documentId||metadata.documentCode.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,""),code:metadata.documentCode,title:metadata.title,short:metadata.shortTitle||metadata.title,group:metadata.group,owner:metadata.owner,revision:metadata.revision,revisionDate:metadata.effectiveDate,status:metadata.publishStatus==="PUBLISHED"?"Active":metadata.publishStatus==="ARCHIVED"?"Archived":"Draft",updated:true,services,markets,audiences,pages:metadata.pages};
  if(state.editingDoc)Object.assign(metadata,versionOf(state.editingDoc));
  return metadata;
}
function renderCategories(){
  setCategoryOptions();
  if(!state.categories.length){$("catTable").innerHTML=`<p>No categories yet.</p>`;return;}
  $("catTable").innerHTML=state.categories.map(c=>`
    <article class="row">
      <div>
        <div class="meta"><span class="pill ${c.active===false?"red":"green"}">${c.active===false?"Hidden":"Active"}</span><span class="pill gray">Order ${esc(c.sortOrder??"")}</span></div>
        <h3>${esc(c.title||c.name)}</h3><p>${esc(c.description||"")}</p>
      </div>
      <div class="actions"><button class="btn secondary" data-catedit="${esc(c._id)}">Adjust</button><button class="btn danger" data-catdelete="${esc(c._id)}">Delete</button></div>
    </article>`).join("");
  document.querySelectorAll("[data-catedit]").forEach(b=>b.onclick=()=>editCat(b.dataset.catedit));
  document.querySelectorAll("[data-catdelete]").forEach(b=>b.onclick=()=>{if(confirm("Delete category? Documents keep their category text but this folder option is removed."))post("ADMIN_CATEGORY_DELETE",{categoryId:b.dataset.catdelete})});
}
function clearCat(){state.editingCatId="";$("catEditorTitle").textContent="Add category";$("catTitle").value="";$("catDescription").value="";$("catSortOrder").value="10";$("catActive").value="true"}
function editCat(id){const c=state.categories.find(x=>x._id===id)||{};state.editingCatId=id;$("catEditorTitle").textContent="Adjust category";$("catTitle").value=c.title||c.name||"";$("catDescription").value=c.description||"";$("catSortOrder").value=c.sortOrder||10;$("catActive").value=String(c.active!==false)}
function collectCat(){return {categoryId:state.editingCatId,title:$("catTitle").value.trim(),description:$("catDescription").value.trim(),sortOrder:Number($("catSortOrder").value||0),active:$("catActive").value==="true"}}

function refreshStorage(){
  const query=$('storageQuery').value.trim();
  state.storageFiles=[];$("storageTable").innerHTML="";
  $('storageSummary').textContent='Checking PDF ownership and registration…';
  clearTimeout(state.storageDeadline);
  state.storageDeadline=setTimeout(()=>{$('storageSummary').textContent='The file check timed out. Refresh to try again.';},30000);
  post('ADMIN_STORAGE_LIST',{filters:{search:query}});
}
function storagePreview(path){post('ADMIN_STORAGE_PREVIEW',{path});}
function renderStorage(data={}){
  clearTimeout(state.storageDeadline);
  state.storageFiles=data.files||[];
  state.storageTruncated=data.truncated;
  filterStorage();
}
function filterStorage(){
  const files=state.storageFiles;
  const group=f=>f.linkedElsewhere?"protected":f.registered?"registered":f.canRegister?"ready":"invalid";
  const filter=$("storageFilter").value;
  const selected=files.filter(f=>!filter||group(f)===filter);
  const count=key=>files.filter(f=>group(f)===key).length;
  $("storageSummary").textContent=`${selected.length} of ${files.length} PDFs · ${count("ready")} ready to review · ${count("protected")} protected · ${count("registered")} registered`+(state.storageTruncated?" · Partial listing":"");
  $("storageTable").innerHTML=selected.length?selected.map(f=>{
    const label=f.reference||(f.registered?"Registered revision":f.canRegister?"Ready for review":"Check PDF type, path or size");
    return `<article class="row">
      <div><div class="meta"><span class="pill ${f.canRegister?"green":"gray"}">${esc(label)}</span> ${esc(bytesLabel(f.bytes))}</div>
        <h3>${esc(f.name)}</h3><p>${esc(f.path)}</p></div>
      <div class="actions">
        <button class="btn secondary" data-store-preview="${esc(f.path)}">Preview</button>
        ${f.canRegister?`<button class="btn" data-store-register="${esc(f.path)}">Register draft</button>`:""}
        ${!f.linkedElsewhere?`<button class="btn secondary" data-store-move="${esc(f.path)}">Rename / move</button>`:""}
        ${!f.registered&&!f.linkedElsewhere?`<button class="btn danger" data-store-delete="${esc(f.path)}">Delete PDF</button>`:""}
      </div>
    </article>`;
  }).join(""):'<div class="card"><div class="card-body">No PDFs match this selection.</div></div>';
  document.querySelectorAll('[data-store-preview]').forEach(b=>b.onclick=()=>storagePreview(b.dataset.storePreview));
  document.querySelectorAll('[data-store-register]').forEach(b=>b.onclick=()=>{
    const file=files.find(f=>f.path===b.dataset.storeRegister);
    if(!file?.canRegister)return;
    clearDoc();state.existingStoragePath=file.path;state.storageStamp=file.objectStamp;
    activePanel('editor');configureEditor("storage");
    $('title').value=file.name.replace(/\.pdf$/i,'').replace(/[-_]/g,' ');
    $('pageCount').value="";
    $('uploadEngineStatus').textContent=file.path;
    $('editorTitle').textContent='Register a stored PDF';
    $('saveDocBtn').textContent='Register as draft';
    status('Confirm the document code, revision, category and distribution. Publication is a separate step.','warn');
  });
  document.querySelectorAll('[data-store-move]').forEach(b=>b.onclick=()=>{
    const path=b.dataset.storeMove;
    const target=prompt('Enter the complete new PDF path (folder/filename.pdf). The original path will be retired only after references have been updated.',path);
    if(target&&target!==path&&confirm(`Move this PDF?\n${path}\n→ ${target}`)){
      status('Copying PDF and updating revision references…');post('ADMIN_STORAGE_MOVE',{path,destinationPath:target});
    }
  });
  document.querySelectorAll('[data-store-delete]').forEach(b=>b.onclick=()=>{
    const path=b.dataset.storeDelete;
    if(confirm(`PERMANENTLY delete this unregistered, unreferenced PDF from Supabase Storage?\n${path}\nThis cannot be undone.`)){
      status('Checking references before physical deletion…');post('ADMIN_STORAGE_DELETE',{path});
    }
  });
}
function registerExistingStoragePdf(){
  const metadata=collectDoc();
  if(!validMetadata(metadata)||state.uploadInFlight)return;
  if(!confirm(`Register ${state.existingStoragePath} as a DRAFT? It will not be automatically published.`))return;
  status('Checking the stored PDF and registering a private draft…');
  setUploadBusy(true);
  post('ADMIN_STORAGE_REGISTER',{path:state.existingStoragePath,objectStamp:state.storageStamp,metadata:{...metadata,publishStatus:'DRAFT'}});
}

function renderAudit(payload){
  state.audit=payload.events||[];
  $("auditTable").innerHTML=state.audit.length?state.audit.map(a=>`<article class="row"><div><div class="meta"><span class="pill">${esc(a.eventType)}</span><span class="pill gray">${esc(fmt(a.createdAt))}</span></div><h3>${esc(a.staffName||a.staffEmail||"System")}</h3><p>${esc(JSON.stringify(a.payload||{}))}</p></div></article>`).join(""):`<div class="card"><p>No audit events found.</p></div>`;
}
document.querySelectorAll("[data-panel]").forEach(b=>b.onclick=()=>activePanel(b.dataset.panel));
$("refreshBtn").onclick=load;$("staffPageBtn").onclick=()=>post("ADMIN_NAVIGATE_STAFF");$("searchDocsBtn").onclick=searchDocs;$("docQuery").addEventListener("keydown",e=>{if(e.key==="Enter")searchDocs()});
["docCategory","docStatus","docType","docService","docMarket","docAudience"].forEach(id=>$(id).onchange=searchDocs);
$("saveDocBtn").onclick=()=>state.existingStoragePath?registerExistingStoragePdf():requestSupabaseUpload();
$("storageFilter").onchange=filterStorage;
$("storageRefreshBtn").onclick=refreshStorage;$("storageQuery").addEventListener("keydown",e=>{if(e.key==="Enter")refreshStorage()});
$("saveMetaBtn").onclick=()=>{const meta=collectDoc();if(!validMetadata(meta))return;
  if(state.editingDoc?.publishStatus==="PUBLISHED"&&!confirm("Save changes to the published document? Audience and channel changes take effect immediately."))return;
  status("Saving metadata...");post("ADMIN_DOC_SAVE_METADATA",{metadata:meta})};
$("clearDocBtn").onclick=clearDoc;$("saveCatBtn").onclick=()=>{const category=collectCat();if(!category.title)return status("Category title is required.","warn");post("ADMIN_CATEGORY_SAVE",{category})};$("clearCatBtn").onclick=clearCat;
$("closeViewerBtn").onclick=closePreview;$("openFullBtn").onclick=()=>state.previewUrl?window.open(state.previewUrl,"_blank","noopener,noreferrer"):"";
window.addEventListener("message",e=>{
  const m=e.data||{};if(e.source!==window.parent||m.source!=="SKANDI_WIX_PARENT"||!String(m.type||"").startsWith("ADMIN_"))return;
  if(m.type==="ADMIN_BOOTSTRAP_RESULT"){
    if(!bootstrapMatches(m))return;
    stopBootstrap();renderBootstrap(m.payload||{});
  }
  if(m.type==="ADMIN_SUPABASE_UPLOAD_READY")uploadToSupabase(m.payload||m);
  if(m.type==="ADMIN_SUPABASE_UPLOAD_ERROR"){
    const message=adminMessage(m);
    setUploadBusy(false);fileState(message,"error");status(message,"error");
  }
  if(m.type==="ADMIN_DOC_HISTORY_RESULT")renderHistory(m.payload||{});
  if(m.type==="ADMIN_DOC_SEARCH_RESULT")renderDocs(m.payload||{documents:[]});
  if(m.type==="ADMIN_DOC_PREVIEW_RESULT"){const p=m.payload||{};if(p.signedUrl)preview(p.signedUrl,p.title||"Document preview");else status("Preview URL was not returned.","error");}
  if(m.type==="ADMIN_CATEGORIES_RESULT"){state.categories=m.payload.categories||[];renderCategories();status(m.message||"Categories updated.","ok");}
  if(m.type==="ADMIN_DOC_RESULT"||m.action==="ADMIN_DOC_STATUS")clearTimeout(state.releaseDeadline);
  if(m.type==="ADMIN_DOC_RESULT"){status(m.message||"Document saved.","ok");clearDoc();activePanel("documents");searchDocs();post("ADMIN_AUDIT_SEARCH",{});}
  if(m.type==="ADMIN_STORAGE_LIST_RESULT")renderStorage(m.payload||{});
  if(m.type==="ADMIN_STORAGE_PREVIEW_RESULT"){const p=m.payload||{};if(p.signedUrl)preview(p.signedUrl,p.title||"PDF preview");else status("Storage PDF preview URL unavailable.","error");}
  if(m.type==="ADMIN_STORAGE_REGISTER_RESULT"){state.existingStoragePath="";clearDoc();status(m.message||"Existing PDF registered as draft.","ok");activePanel("storage");post("ADMIN_SEARCH_DOCS",{filters:{}});post("ADMIN_AUDIT_SEARCH",{});}
  if(m.type==="ADMIN_STORAGE_MUTATION_RESULT"){status(m.message||"Storage file updated.","ok");refreshStorage();post("ADMIN_SEARCH_DOCS",{filters:{}});post("ADMIN_AUDIT_SEARCH",{});}
  if(m.type==="ADMIN_AUDIT_RESULT")renderAudit(m.payload||{events:[]});
  if(m.type==="ADMIN_ERROR"){
    const bootError=["ADMIN_READY","ADMIN_BOOTSTRAP"].includes(m.action);
    if(bootError){if(!bootstrapMatches(m))return;stopBootstrap();}
    if(m.action==="ADMIN_STORAGE_LIST"){
      clearTimeout(state.storageDeadline);
      $("storageSummary").textContent="Could not load private storage. Select Refresh to try again.";
    }
    const message=adminMessage(m);
    if(["ADMIN_DOC_SAVE_WITH_UPLOAD","ADMIN_STORAGE_REGISTER"].includes(m.action)){
      setUploadBusy(false);fileState(message,"error");
    }
    status(message,"error");
  }
});
bindPdfUpload();
initLocalUtilities();
clearDoc();
load();
