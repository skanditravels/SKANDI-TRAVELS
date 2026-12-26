// This module shares Policy Control's Wix component and import pipeline.
(()=>{
"use strict";
const root=document.getElementById("creator"),app=document.getElementById("policyApp");
const esc=x=>String(x??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const text=x=>esc(x).replace(/\n/g,"<br>");
const kinds={POLICY:"Policy",MANUAL:"Manual",HANDBOOK:"Handbook",SOP:"Operating procedure",BLANK:"Printable form",FORM:"Form",REPORT:"Incident report",AGREEMENT:"Agreement",CONFIRMATION:"Booking confirmation",INVOICE:"Booking invoice"};
const manual=d=>["MANUAL","HANDBOOK","SOP","BLANK"].includes(d.kind);
const hasFields=d=>!manual(d)||d.kind==="BLANK";
const labels={IN_REVIEW:"In review",SCHEDULED:"Scheduled",WITHDRAWN:"Withdrawn",EXPIRED:"Expired",DRAFT:"Draft","IN REVIEW":"In review",APPROVED:"Approved",ARCHIVED:"Archived",SUPERSEDED:"Superseded",DELETED:"Deleted",STAGED:"In DocuNet review",PUBLISHED:"Published",PROCESSING:"Check destination"};
const baseSources={reference:"Booking reference",date:"Booking created",currency:"Currency",total:"Booking total",status:"Booking status"};
let sourceNames=baseSources,bindings=false;
const presets=[
  ["policy","Policy","Internal or public legal pages","Policy register"],
  ["manual","Manual","Numbered chapters and instructions","DocuNet"],
  ["form","Form","Staff or booking member responses","Document Control"],
  ["agreement","Agreement","Parties, terms and signature fields","Document Control"],
  ["booking","Booking confirmation","Booking values from the saved cart","C01"],
  ["minor","Unaccompanied minor","Guardian, journey and handover","PA01"],
  ["incident","Incident report","Facts, action taken and review","OPS01"],
  ["invoice","Booking invoice","Booking reference and amounts","C02"],
  ["handbook","Employee handbook","Scope, sections and acknowledgement","DocuNet"],
  ["sop","Operating procedure","Responsibilities and working steps","DocuNet"],
  ["employment","Employment agreement","Blank bilingual form for controlled use","DocuNet"],
  ["blank","Field form","Printable sections and answer boxes","DocuNet"]
];
const errors={
  CREATOR_STILL_PROCESSING:"The last request may still be running. Refresh the status now or retry after two minutes.",
  CREATOR_NOT_AVAILABLE:"The current destination does not match this publication. Check its active version and distribution.",
  CREATOR_RETRY_PENDING:"A previous attempt needs to be checked. Use Retry to resume the saved request.",
  DOCUNET_UPLOAD_SESSION_OWNER_MISMATCH:"Only the original author can resume this upload.",
  DOCUNET_DOCUMENT_ID_CODE_MISMATCH:"The document code no longer matches this DocuNet record.",
  DOCUNET_SAVE_METADATA_FIRST:"Save the document details in DocuNet Administration first.",
  DOCUNET_REVISION_NOT_FOUND:"The saved DocuNet revision is unavailable. Check revision history.",
  DOCUNET_DOCUMENT_NOT_FOUND:"DocuNet could not find this publication. Check the register.",
  DOCUNET_DEFINITION_MANAGED_ELSEWHERE:"Another workflow controls this code. Check the destination register.",
  CREATOR_CONDITION:"Check the booking condition and comparison value.",
  DOCUMENT_RICH_CONTENT_TOO_LARGE:"The rich section or document exceeds its supported size. Reduce the number or size of images.",
  DOCUMENT_RICH_CONTENT_INVALID:"This section contains an unsupported rich-text structure.",
  DOCUMENT_RICH_IMAGE_INVALID:"An image is invalid or too large. Import it again.",
  DOCUMENT_RICH_IMAGE_REIMPORT:"An external image must be imported as a local image for the PDF.",
  DOCUMENT_RICH_TABLE_COMPLEX:"Simplify the table to 12 columns or fewer and remove merged rows or embedded objects.",
  CREATOR_SECTION_DEPTH:"The section hierarchy is invalid. A heading may be only one level deeper than the preceding heading, with a maximum of 12 levels.",
  CREATOR_SHARED_CHANGED:"Shared wording changed before this draft was saved. Review its latest version or unlink the text to keep this copy.",
  CREATOR_SHARED_INVALID:"Check the original and each included language. Use a heading and text without images or internal links.",
  CREATOR_SHARED_LIMIT:"This document already has 150 sections.",
  CREATOR_SHARED_UNAVAILABLE:"Shared content could not be loaded. Reopen the library to retry.",
  DOCUMENT_PROTECTED_TERMS:"Keep protected names such as SKANDI Travels and DocuNet unchanged in every language.",
  CREATOR_BOOKING_TABLE:"Check the booking table source and columns. Tables are available on unsigned booking templates.",
  DOCUMENT_BOOKING_ROWS_MISSING:"A required booking table has no usable rows. Check its selected columns, booking data or test rows.",
  DOCUMENT_BOOKING_ROWS_LIMIT:"This booking exceeds the document limit. Check the number of rows and selected columns.",
  DOCUMENT_BOOKING_ROW_INVALID:"A booking value cannot be printed. Check the source record.",
  CREATOR_LAYOUT_VERSION:"Update the Wix Document Creator runtime and reload before saving or releasing advanced blocks.",
  CREATOR_FIELD_POSITION:"Place each answer after a section that always appears, or use the default position.",
  CREATOR_LETTERHEAD:"Select an approved brand and footer layout.",
  DOCUMENT_BRAND_ASSET_UNAVAILABLE:"The approved brand logo could not be loaded. Retry after checking Media Control.",
  DOCUMENT_BRAND_ASSET_INVALID:"The approved brand asset is not suitable for secure PDF rendering. Check the asset in Media Control.",
  DOCUMENT_BRAND_ASSET_TOO_LARGE:"The selected brand asset is too large for a document.",
  DOCUMENT_FONT_SIZE:"Choose a body font size between 9 and 16 pt.",
  CREATOR_REFERENCE:"A section link no longer has a unique, visible target. Update it before publication.",
  DOCUMENT_LETTERHEAD_CONTACT_TOO_LONG:"Shorten the issuing office or contact information to fit the letterhead.",
  DOCUMENT_LETTERHEAD_FOOTER_TOO_LONG:"Shorten the footer text to fit the footer area.",
  DOCUMENT_LETTERHEAD_ROUTING_TOO_LONG:"Shorten the recipient or routing information to fit the first page.",
  DOCUMENT_LETTERHEAD_FORM_HEADING_TOO_LONG:"Shorten the form instructions to fit the document.",

  DOCUMENT_LANGUAGE_UNAVAILABLE:"Select a supported language and check the document editions.",
  DOCUMENT_ISSUER_INVALID:"Check the registered issuer and office. A US letter needs a contact and a Swedish letter needs an organisation number.",
  DOCUMENT_TRANSLATION_REVIEW:"Review changed translations in the Translation Center or hold them out of this release.",
  DOCUMENT_TRANSLATION_INCOMPLETE:"Finish the translated fields and sections in Languages.",
  CREATOR_BASE_CHANGED:"The published policy changed. Open its latest version before starting another revision.",
  CREATOR_REVIEW_SECTION:"Select a section from the saved document and retry.",
  CREATOR_ALREADY_REMINDED:"This review already has a reminder today.",
  CREATOR_REVIEWER:"Choose a different, active staff reviewer with the right department and document permissions.",
  CREATOR_SELF_APPROVAL:"A different staff member must approve this version.",
  CREATOR_APPROVAL_REQUIRED:"Complete independent review for this version before publication.",
  CREATOR_REVIEW_STATE:"This action is unavailable for the saved version. Reopen it to check its status.",
  CREATOR_REVIEW_NOTE:"Enter a comment or reason before continuing.",
  CREATOR_RELEASE_DATE:"Check the effective date, expiry and review dates. Scheduled publication must be on a future UTC date.",
  CREATOR_ACCESS:"Your account cannot author documents for this destination.",
  CREATOR_CODE:"Use a unique document code with letters, numbers, underscores or hyphens. Reserved codes require their matching starter.",
  CREATOR_EMPTY:"Add at least one complete section or form field.",
  CREATOR_INVALID:"Check the title, owner, category and all section headings and text.",
  CREATOR_VERSION:"Use a revision such as 1.0 or 2.1.",
  CREATOR_METADATA:"For a new revision, keep the existing destination and publication details. Manage distribution changes in DocuNet Administration.",
  CREATOR_RECIPIENT:"Keep a booking reference for booking documents. Customer forms need a booking member field.",
  CREATOR_MAPPING_REQUIRED:"A required system mapping must be configured by Document Control.",
  CREATOR_EXISTS:"This code is already in use. Open the saved template to create a revision, or choose a new code.",
  DOCUMENT_FORM_LOCKED:"This definition is managed by another workflow or has incompatible access.",
  DOCUMENT_FIELD_CONFIGURATION_INVALID:"Check field labels, unique names, answer types and choices. A list needs at least two distinct options.",
  DOCUMENT_SIGNER_REQUIRED:"Member signing requires a booking form with member answers and no automatic booking values.",
  DOCUMENT_CHANGED_RELOAD:"The document changed. Reopen the saved version before continuing.",
  DOCUNET_STORAGE_EXPECTED_PDF:"DocuNet could not confirm the stored file is a PDF. Check the file type in DocuNet Administration.",
  DOCUNET_VALID_PDF_REQUIRED:"DocuNet requires a nonempty PDF no larger than 50 MB.",
  DOCUNET_STORAGE_CHANGED_REFRESH:"The stored file changed or its size differs from the upload. Refresh and review the PDF before trying again.",
  DOCUNET_PDF_INVALID:"DocuNet could not read this PDF. Check that it opens without a password and that the file is complete.",
  DOCUNET_PDF_SOURCE_FAILED:"DocuNet could not read the private PDF. Check its storage preview before retrying.",
  DOCUNET_PDF_ACCESS_FAILED:"DocuNet could not authenticate with Adobe PDF Services. Ask an administrator to check the service connection.",
  DOCUNET_PDF_UPLOAD_FAILED:"The PDF could not be transferred to Adobe PDF Services for verification.",
  DOCUNET_PDF_JOB_FAILED:"Adobe PDF Services could not complete the PDF properties check. Check that the PDF opens correctly.",
  DOCUNET_PDF_TIMEOUT:"PDF verification timed out. Check the revision history before retrying.",
  DOCUNET_PDF_VALIDATION_FAILED:"DocuNet could not verify the file with Adobe PDF Services. Check the PDF and the service before retrying.",
  DOCUNET_STORAGE_PDF_PAGE_COUNT_UNVERIFIED:"DocuNet could not verify the PDF page count. Check that the file opens and contains at least one page.",
  DOCUNET_ACTIVE_CATEGORY_REQUIRED:"Select an active DocuNet category.",
  DOCUNET_SCOPE_REQUIRED:"Choose services, markets and audiences. Use ALL on its own or enter comma-separated codes.",
  DOCUNET_NOT_YET_EFFECTIVE:"This edition is staged. Publish on or after its effective date.",
  DOCUNET_REVISION_ALREADY_EXISTS:"This revision exists in DocuNet. Check its status before creating a later revision.",
  DOCUNET_DOCUMENT_CODE_ALREADY_EXISTS:"This code exists in DocuNet. Check its revision history first.",
  DOCUNET_DOCUMENT_CHANGED_REFRESH:"DocuNet has changed. Check the current document and its staged revision.",
  DOCUMENT_PDF_FONT_UNSUPPORTED:"A character cannot be printed accurately. Check for unsupported symbols.",
  DOCUMENT_PDF_TOO_LARGE:"The PDF exceeds the supported length or file size.",
  TIMEOUT:"No confirmation arrived. Check the saved record and destination before retrying."
};
const unknown="The action could not be confirmed. Check the register and destination before retrying.";
let profiles=null,tableSources=null;
let distributionEnabled=false,revisionManagement=false,releaseWorkflow=false,releaseChecks=false,inboxRows=[],reviewActor="";
let state="checking",listWarning="",formHeadings=false;
let shared,caps={},categories=[],rows=[],row=null,d=null,step="details",dirty=false,waiting=false,seq=0,pending,started=false;
const $=id=>document.getElementById(id);
function request(action,input={}){
  if(pending)return Promise.reject(Error("CREATOR_BUSY"));
  if(!tableSources&&["SAVE","DRAFT_PDF","STAGE","PUBLISH"].includes(action)&&(input.design||d)?.sections?.some(s=>s.repeat))
    return Promise.reject(Error("CREATOR_LAYOUT_VERSION"));
  if(!profiles&&["SAVE","DRAFT_PDF","STAGE","PUBLISH"].includes(action)){
    const model=input.design||d;
    if(model&&(model.profile||model.fields?.some(f=>f.afterSection)||
      [model,...Object.values(model.translations||{})].some(v=>v.sections?.some(s=>s.standalone||s.bodyHtml?.includes("data-block=")))))
      return Promise.reject(Error("CREATOR_LAYOUT_VERSION"));
  }
  return new Promise((resolve,reject)=>{
    const requestId=++seq;
    const timer=setTimeout(()=>{pending=null;reject(Error("TIMEOUT"));},action==="LIST"?9000:75000);
    pending={requestId,resolve,reject,timer};
    shared.post("CREATOR_REQUEST",{action,input,requestId});
  });
}
window.addEventListener("message",event=>{
  if(event.source!==parent||event.data?.source!=="SKANDI_WIX_PARENT"||event.data.type!=="CREATOR_RESULT")return;
  const {requestId,result}=event.data.payload||{};
  if(!pending||requestId!==pending.requestId)return;
  const job=pending;clearTimeout(job.timer);pending=null;
  if(result?.ok===true)job.resolve(result);else job.reject(Error(result?.error||"CREATOR_UNCONFIRMED"));
});
function notice(message,bad=false){
  const el=$("dcNotice");if(!el)return;
  el.textContent=message;el.hidden=!message;el.classList.toggle("dc-bad",bad);
}
async function run(message,task){
  if(waiting)return;
  if(saving){notice("A draft save is in progress. Please retry shortly.");return;}
  waiting=true;notice(message);root.setAttribute("aria-busy","true");
  const controls=root.querySelectorAll("button:not(:disabled),input:not(:disabled),textarea:not(:disabled),select:not(:disabled)");
  controls.forEach(el=>el.disabled=true);
  const page=$("dcPage"),panel=root.querySelector(".dc-panel");
  if(page)page.inert=true;
  if(panel)panel.inert=true;
  try{const done=await task();notice(done||"");}
  catch(err){notice(errors[err.message]||unknown,true);}
  finally{
    waiting=false;root.removeAttribute("aria-busy");controls.forEach(el=>el.disabled=false);
    if(page)page.inert=false;
    if(panel)panel.inert=false;
    historyControls();
  }
}
function field(label,group="Details",width=6,type="string",audience="staff",required=false,source=""){
  return {key:"form_"+crypto.randomUUID().replaceAll("-",""),label,group,width,type,audience,required,source,maxLength:500,options:[]};
}
const hierarchy=d=>["MANUAL","HANDBOOK","SOP"].includes(d.kind);
const letterheaded=d=>hierarchy(d)||d.kind==="AGREEMENT";
const brandChoices={travels:"SKANDI Travels",group:"SKANDI Group",altea:"ALTEA",riaintra:"RIA INTRA",eos:"EOS ALTEA",collection:"SKANDI Collection",club:"SKANDI Club",store:"The Store",voy:"VOY"};
let layoutTools=false,manualLetterhead=false,richSections=false,actualPreview=false;
function sectionNumbers(sections){
  const n=[];
  return sections.map((s,i)=>{
    const depth=Math.min(11,Math.max(0,Number(s.depth)||0),n.length);
    // Free-standing inserts do not consume the next clause number. Keep
    // existing paragraph numbering and any parent with nested subsections.
    if(s.standalone&&s.format==="paragraph"&&!(sections[i+1]?.depth>depth))return {...s,depth,number:""};
    n[depth]=(n[depth]||0)+1;n.length=depth+1;
    return {...s,depth,number:n.join(".")};
  });
}
function repairDepth(){
  if(!hierarchy(d))return;
  d.sections=sectionNumbers(d.sections).map(({number,...s})=>s);
}
function subtreeEnd(sections,i){
  const depth=sections[i].depth||0;let end=i+1;
  while(end<sections.length&&(sections[end].depth||0)>depth)end++;
  return end;
}
function starter(key){
  const kind={manual:"MANUAL",handbook:"HANDBOOK",sop:"SOP",form:"FORM",agreement:"AGREEMENT",blank:"BLANK",employment:"BLANK",minor:"FORM",booking:"CONFIRMATION",invoice:"INVOICE",incident:"REPORT"}[key];
  const model={kind,title:"",code:"",owner:"",category:"",revision:"1.0",effectiveDate:"",fields:[],sections:[],
    audiences:["ALL"],markets:["ALL"],services:["ALL"],booking:false,signature:false,approval:false,requiresAcknowledgement:false};
  if(letterheaded(model))Object.assign(model,{brand:"travels",footerStyle:"standard",contact:"",footerText:"",recipient:"",reference:"",classification:"",toc:hierarchy(model)});
  const chapters=(...names)=>names.map(title=>({title,body:"",...(hierarchy(model)?{depth:0}:{})}));
  const f=model.fields;
  if(manual(model)){
    model.category=categories.includes("Operations")?"Operations":categories[0]||"";
    if(kind==="SOP")model.sections=chapters("Purpose and scope","Responsibilities","Procedure","Records and follow-up");
    if(kind==="MANUAL")model.sections=chapters("Purpose and scope","Responsibilities");
    if(kind==="HANDBOOK")Object.assign(model,{title:"Employee handbook",requiresAcknowledgement:true,sections:chapters("About this handbook","Working at SKANDI","Guest service","Support and reporting")});
  }
  if(key==="employment"){
    model.title="Employment Agreement";
    const employer="Employer / Arbetsgivare",employee="Employee details / Uppgifter om den anställde",details="Employment details / Anställning";
    f.push(field("Legal employer name",employer,8),field("Organisation number",employer,4),field("Address",employer,6),field("Postal code",employer,2),field("City",employer,4),
      field("Last name",employee,4),field("First name",employee,4),field("Employee number",employee,4),field("Telephone",employee,6),field("Email",employee,6),
      field("Employment form","Employment form / Anställningsform",6),field("Start and end dates","Employment form / Anställningsform",6),
      field("Position / job title",details,6),field("Workplace / department",details,6),field("Main duties",details,12),field("Pay and currency",details,6),
      field("Working hours",details,6),field("Applicable terms and attachments",details,12),
      field("Employer signature / name / date","Signatures / Underskrifter",6),field("Employee signature / name / date","Signatures / Underskrifter",6));
  }else if(key==="agreement"){
    f.push(field("First party","Parties",6,"string","staff",true),field("Second party","Parties",6,"string","staff",true),
      field("Effective date","Agreement details",6,"date"),field("End date","Agreement details",6,"date"),
      field("First party signature / date","Signatures"),field("Second party signature / date","Signatures"));
    model.sections=chapters("Scope of agreement","Terms and responsibilities");
    model.approval=true;
  }else if(key==="incident"){
    Object.assign(model,{title:"General Incident Report",owner:"Safety & Security",category:"Operations",code:"OPS01",approval:true});
    f.push(field("Incident date","Occurrence",4,"date","staff",true),field("Local time","Occurrence",4),field("Location","Occurrence",4,"string","staff",true),
      field("What happened?","Report",12,"string","staff",true),field("Immediate action taken","Report",12),
      field("Escalated to","Follow-up"),field("Follow-up due","Follow-up",6,"date"));
  }else if(key==="minor"){
    Object.assign(model,{title:"Unaccompanied Minor Form",owner:"Customer Operations",category:"Passenger Assistance",code:"PA01",booking:true,signature:true,approval:true});
    for(const [label,group,type] of [["Traveler name","Journey"],["Date of travel","Journey","date"],["Parent or guardian","Guardian"],["Contact telephone","Guardian"],["Person meeting the traveler","Arrival"],["Arrival contact telephone","Arrival"]]){
      f.push(field(label,group,6,type||"string","customer",true));
    }
    f.push(field("Handover review","Staff review",12));
  }else if(key==="booking"||key==="invoice"){
    Object.assign(model,{title:kind==="INVOICE"?"Booking Invoice":"Booking Confirmation",owner:"Customer Operations",category:"Customer",code:kind==="INVOICE"?"C02":"C01",booking:true,approval:true});
    for(const source of ["reference","date","status","currency","total"])f.push(field(sourceNames[source],"Booking",source==="status"?12:6,"string","staff",true,source));
  }else if(hasFields(model))f.push(field("","Details",12));
  const headers={
    minor:["Booking member","Complete the journey and contact details. SKANDI staff complete the handover review separately.","Travel documents",true],
    incident:["Reporting employee","Record what you observed and the action you took. Identify any follow-up still required.","Document Control",true],
    employment:["Employer and employee","Check the employment details and the attached terms before signing. Both parties sign and date the form.","Human Resources",true],
    agreement:["Parties to the agreement","Review the details and terms before signing. Keep a copy of the signed agreement.","Document Control",true],
    form:["","Complete the applicable fields and check your answers before submitting.","",false],
    blank:["","Use one form for each submission. Write clearly or complete the fields electronically.","",false]
  };
  if(headers[key]){
    [model.completedBy,model.instructions,model.returnTo,model.confidential]=headers[key];
    for(const item of f){
      if(item.group.startsWith("Signatures"))item.box="signature";
      else if(["What happened?","Immediate action taken","Handover review","Main duties"].includes(item.label))item.box="long";
    }
  }
  return model;
}
function button(action,label,extra="",style=""){
  return `<button type="button" class="dc-btn ${style}" data-dc="${action}" ${extra}>${esc(label)}</button>`;
}
// Focus can pan the fixed mobile shell toward the offscreen drawer. Only
// the outline and toolbar should scroll horizontally during editing.
const shell=root.closest('#skandi-shell-root[data-skandi-key="policyControl"]');
shell?.addEventListener("scroll",()=>{
  if((!root.hidden||!app.hidden||window.SkandiTranslations?.active)&&shell.scrollLeft&&document.documentElement.hasAttribute("data-skandi-mobile-navigation"))
    shell.scrollLeft=0;
},{passive:true});
function scrollHome(){
  const container=root.closest("#skandi-app-root");
  if(container)container.scrollTop=0;
  window.scrollTo(0,0);
}
function show(){
  app.hidden=true;root.hidden=false;root.closest(".app")?.removeAttribute("hidden");
  scrollHome();
  draw();
}
function policies(create,id){
  if(!leave())return;
  root.hidden=true;app.hidden=false;shared.openPolicy(create,id);scrollHome();
}
function leave(){
  if(saving){notice("Wait for the current draft save to finish.");return false;}
  if(dirty&&!window.confirm("Discard unsaved changes and leave this document?"))return false;
  resetWorkspace();row=null;d=null;dirty=false;return true;
}

const defaultFilters={query:"",status:"all",type:"all",destination:"all",language:"all",sort:"recent"};
const filters={...defaultFilters};
const filterKeys={dcSearch:"query",dcKind:"type",dcDestination:"destination",dcLanguage:"language",dcSort:"sort"};
function rowLanguages(r){
  const codes=r.kind==="POLICY"?r.languages||[]:[r.language,...Object.keys(r.translationStatus||{})];
  return [...new Set(codes.filter(code=>Object.hasOwn(languages,code)))];
}
function languageList(r){
  return rowLanguages(r).map(code=>{
    const state=r.translationStatus?.[code];
    const warning=["incomplete","outdated","review"].includes(state);
    return `<span class="${warning?"dc-review-language":""}" title="${esc(languages[code]+(state?" · "+state:""))}">${code.toUpperCase()}${state==="held"?" (held)":warning?"*":""}</span>`;
  }).join(" ")||"—";
}
function catalog(){
  const today=new Date().toISOString().slice(0,10);
  const due=r=>revisionManagement?window.SkandiRelease.deadline(r.due,r.remindedOn):r.due?"Due "+r.due:"";
  const policies=(shared?.policyRows?.()||[]).map(p=>({
    id:p._id,kind:"POLICY",languages:p.languages,title:p.title,code:p.documentId,owner:p.owner,version:p.version,
    due:p.due,remindedOn:p.remindedOn,status:p.reviewState==="PROCESSING"?"PROCESSING":p.reviewState==="SCHEDULED"?"SCHEDULED":String(p.status||"").toUpperCase(),updatedAt:p.updatedAt,
    assigned:p.reviewState==="IN_REVIEW"&&p.reviewer===reviewActor,
    destination:p.scope==="internal"?"Internal Policies":"Public Policies",
    issue:p.reviewState==="PROCESSING"?"Check publication status":p.reviewState==="SCHEDULED"?"Release "+p.runAt:p.reviewState==="IN_REVIEW"?
      (p.reviewer===reviewActor?"Assigned to you":"With "+p.reviewer)+(due(p)?" · "+due(p):""):
      p.lastAction==="RELEASE_FAILED"?"Check failed release":p.reviewState==="CHANGES"?(p.baseVersion&&p.lastAction!=="RETURN"?"Revising v"+p.baseVersion:"Changes requested"):p.reviewState==="APPROVED"?"Ready to release":
      p.status==="In Review"?"Policy awaiting review":p.status==="Published"&&p.reviewDate&&p.reviewDate.slice(0,10)<=today?"Review due · "+p.reviewDate.slice(0,10):""
  }));
  const superseded=new Set(rows.filter(r=>r.parentId&&["PUBLISHED","WITHDRAWN","SUPERSEDED"].includes(r.status)).map(r=>r.parentId));
  return [...[...inboxRows,...rows].map(r=>({...r,destination:manual(r)?"DocuNet":"Document Control",
    status:superseded.has(r.id)?"SUPERSEDED":r.status==="PUBLISHED"&&r.expiresOn&&r.expiresOn<=today?"EXPIRED":r.status,
    issue:superseded.has(r.id)?"":r.releaseFailed?"Check failed release":r.status==="IN_REVIEW"?(r.assigned?"Assigned to you":"With "+r.reviewer)+
      (due(r)?" · "+due(r):""):r.status==="SCHEDULED"?"Release "+r.releaseDate:
      r.status==="APPROVED"?"Ready to release":r.reviewState==="CHANGES"?"Changes requested":
      r.status==="PUBLISHED"&&r.expiresOn&&r.expiresOn<=new Date(Date.now()+7*86400000).toISOString().slice(0,10)?
      (r.expiresOn<=today?"Expired ":"Expires ")+r.expiresOn:
      r.status==="DRAFT"&&Object.values(r.translationStatus||{}).some(s=>["outdated","incomplete","review"].includes(s))?
      "Translation review needed":r.status==="STAGED"?"Ready for DocuNet review":r.status==="PROCESSING"?"Check publication status":""})),...policies]
    .sort((a,b)=>String(b.updatedAt||"").localeCompare(String(a.updatedAt||"")));
}
function urgent(r){
  return r.assigned&&(r.remindedOn||r.due&&r.due<=new Date(Date.now()+3*86400000).toISOString().slice(0,10));
}
function listRows(){
  const words=filters.query.trim().toLowerCase().split(/\s+/);
  const matches=catalog().filter(r=>{
    const codes=rowLanguages(r);
    if(filters.destination!=="all"&&r.destination!==filters.destination||
        filters.language!=="all"&&!codes.includes(filters.language))return false;
    const parts=[r.title,r.code,r.owner,kinds[r.kind],r.destination,...codes,...codes.map(c=>languages[c]),r.issue,labels[r.status]||r.status].join(" ").toLowerCase();
    return (filters.type==="all"||r.kind===filters.type)&&words.every(s=>parts.includes(s))&&
      (filters.status==="all"||filters.status===r.status||filters.status==="STAGED"&&["IN REVIEW","IN_REVIEW"].includes(r.status)||filters.status==="assigned"&&r.assigned||filters.status==="reminders"&&urgent(r)||filters.status==="ARCHIVED"&&["SUPERSEDED","WITHDRAWN","EXPIRED"].includes(r.status)||filters.status==="attention"&&r.issue);
  });
  if(filters.status==="reminders")matches.sort((a,b)=>(a.due||"z").localeCompare(b.due||"z"));
  if(filters.sort==="title")matches.sort((a,b)=>String(a.title||"").localeCompare(b.title||"",undefined,{numeric:true,sensitivity:"base"}));
  if(filters.sort==="oldest")matches.reverse();
  if(!matches.length)return `<div class="dc-empty"><p>${listWarning?"Some documents could not be loaded. Refresh to retry.":filters.status==="attention"?"No items in this view need review.":"No matching documents."}</p>
    ${Object.keys(filters).some(k=>filters[k]!==defaultFilters[k])?button("reset-filters","Clear filters"):button("templates","Create a document")}</div>`;
  return `<div class="dc-list-labels" aria-hidden="true"><span>Document</span><span>Owner / Destination</span><span>Languages</span><span>Status</span><span>Modified</span></div>`+
    matches.map(r=>`<button type="button" class="dc-row dc-record" data-dc="${r.kind==="POLICY"?"open-policy":"open"}" data-id="${esc(r.id)}" data-assigned="${r.assigned?"yes":"no"}" data-open="${r.issue==="Translation review needed"?"languages":r.issue?"review":"details"}">
    <span class="dc-list-title"><span class="dc-paper-icon ${esc(r.kind?.toLowerCase())}" aria-hidden="true"><i></i><i></i><i></i></span>
      <span><strong>${esc(r.title||"Untitled document")}</strong><small>${esc([r.code||"No code yet",kinds[r.kind],r.version&&"v"+r.version].filter(Boolean).join(" · "))}</small></span></span>
    <span>${esc(r.owner||"Unassigned")}<small>${esc(r.destination)}</small></span>
    <span class="dc-language-list">${languageList(r)}</span>
    <span class="dc-list-status"><span class="dc-pill ${esc(r.status)}">${esc(labels[r.status]||r.status)}</span>${r.issue?`<small class="dc-due">${esc(r.issue)}</small>`:""}</span>
    <span class="dc-modified">${esc(r.updatedAt?.slice(0,10)||"—")}</span></button>`).join("");
}
function library(){
  const records=catalog(),count=records.filter(r=>r.issue).length;
  const reminders=revisionManagement?records.filter(urgent).length:0;
  return `<section class="dc-library"><div class="dc-between"><h2>Document library</h2>${button("refresh","Refresh")}</div>
    <nav class="dc-filters" aria-label="Document status">${Object.entries({all:"All documents",attention:"Needs attention"+(count?" ("+count+")":""),...(releaseWorkflow?{assigned:"Assigned to me",...(reminders||filters.status==="reminders"?{reminders:"Review reminders ("+reminders+")"}:{})}:{}),DRAFT:"Drafts",STAGED:"In review",...(releaseWorkflow?{APPROVED:"Approved",SCHEDULED:"Scheduled"}:{}),PUBLISHED:"Published",ARCHIVED:"Archived"}).map(([k,label])=>button("filter",label,`data-key="${k}" aria-pressed="${filters.status===k}"`)).join("")}</nav>
    <div class="dc-search"><input type="search" id="dcSearch" placeholder="Search title, code, owner or destination" value="${esc(filters.query)}" aria-label="Search documents">
      <select id="dcKind" aria-label="Filter by type">${options({all:"All types",...kinds},filters.type)}</select>
      <select id="dcDestination" aria-label="Filter by destination">${options({all:"All destinations",DocuNet:"DocuNet","Document Control":"Document Control","Internal Policies":"Internal Policies","Public Policies":"Public Policies"},filters.destination)}</select>
      <select id="dcLanguage" aria-label="Filter by language">${options({all:"All languages",...languages},filters.language)}</select>
      <select id="dcSort" aria-label="Sort documents">${options({recent:"Newest first",oldest:"Oldest first",title:"Title A–Z"},filters.sort)}</select></div>
    ${listWarning?`<p class="dc-hint">${esc(listWarning)}</p>`:""}
    <div id="dcRows" aria-live="polite">${listRows()}</div>
    <p class="dc-muted">Your documents, assigned reviews and authorized policies. An asterisk marks a translation needing review.</p></section>`;
}
function landing(){
  const permitted=presets.filter(([k])=>k==="policy"||(["manual","handbook","sop","employment","blank"].includes(k)?caps.manual:caps.template));
  const card=([id,title,help,tag])=>`<button type="button" class="dc-card" data-dc="start" data-key="${id}">
    <span aria-hidden="true" class="dc-paper-icon ${id}"><i></i><i></i><i></i></span>
    <span><small>${esc(tag)}</small><strong>${esc(title)}</strong><span>${esc(help)}</span></span></button>`;
  return `<div class="dc-head"><div><small>RIAINTRA &nbsp; / &nbsp; DOCUMENTS</small><h1>Document Creator</h1></div>
    <div class="dc-actions">${libraryEnabled?button("library","Shared content"):""}${button("policies","Policy register")}${button("templates","+ New document",'aria-haspopup="dialog"',"dc-primary")}</div></div>
    <div class="dc-landing">
      ${state==="offline"?`<section class="dc-connection" role="alert"><h2>Document Creator could not connect</h2><p>${esc(listWarning)}</p>
        <p>The policy register is available. New templates and saved documents need the Wix page code and backend for Document Creator.</p>
        ${button("refresh","Retry connection","","dc-primary")}</section>`:""}
      ${state==="online"&&(!caps.manual||!caps.template)?`<p class="dc-hint">${!caps.manual?"Manuals and printable forms require DocuNet Administration. ":""}${!caps.template?"Operational templates require document management access.":""}</p>`:""}
      ${state==="online"?library():""}
      <dialog id="dcStart" aria-labelledby="dcStartTitle">
        <div class="dc-between"><h2 id="dcStartTitle">New document</h2>${button("close-templates","Close")}</div>
        <input id="dcFindTemplate" type="search" aria-label="Find a template" placeholder="Find a template or destination" autofocus>
        <div class="dc-cards">${permitted.map(card).join("")}</div>
        <p id="dcNoTemplate" hidden>No matching templates. Try another search.</p>
      </dialog></div>`;
}

function route(){
  return manual(d)?"DocuNet Administration → DocuNet":d.booking?"Document Control → Booking member":"Document Control → Staff only";
}
const options=(map,value)=>Object.entries(map).map(([k,v])=>`<option value="${esc(k)}" ${String(value)===k?"selected":""}>${esc(v)}</option>`).join("");
function control(label,key,value,choices=null,type="text",extra=""){
  const fixed=row?.revising&&step==="details"&&(["code","owner","category","booking"].includes(key)||
    (manual(d)&&["title","services","audiences","markets"].includes(key)));
  const attrs=`data-prop="${key}" ${extra} ${fixed?"disabled":""}`;
  return `<label><span>${esc(label)}</span>${choices?`<select ${attrs}>${options(choices,value)}</select>`:type==="textarea"?`<textarea ${attrs}>${esc(value)}</textarea>`:`<input type="${type}" value="${esc(value)}" ${attrs}>`}</label>`;
}
const check=(name,label,v)=>`<label class="dc-check"><input type="checkbox" data-prop="${name}" ${row?.revising&&name==="requiresAcknowledgement"?"disabled":""} ${v?"checked":""}>${esc(label)}</label>`;

const languages={en:"English",sv:"Svenska",no:"Norsk",da:"Dansk",fi:"Suomi"};
let editions=false,viewLanguage="",translationCenter=false;
const defaultLanguage=()=>d.language||"en";
const variant=()=>d.translations?.[viewLanguage];
function profilePicker(){
  const cards=Object.entries(profiles).filter(([,p])=>p.style!=="form"||hasFields(d)).map(([key,p])=>
    `<button type="button" data-dc="profile" data-key="${esc(key)}" aria-pressed="${d.profile===key}">
      <span class="dc-profile-sample" data-style="${esc(key)}" aria-hidden="true"><i></i><i></i><i></i></span>
      <span><strong>${esc(p.name)}</strong><small>${esc(p.description)} · ${esc(p.fontSize)} pt</small></span></button>`).join("");
  openPicker("Choose a design",`<p>Set the layout, type size, table of contents and footer for all languages. Your text, issuer, logo and access stay the same.</p><div class="dc-profiles">${cards}</div>`);
}
function designPanel(){
  const h=d.issuerDetails||{};
  return `<h2>Page design</h2>${rows.some(r=>r.id!==row?.id)?button("reuse","Reuse a saved design"):""}<p>The navy band, page number and issuer footer appear on every PDF page.</p>
    ${profiles?`<div class="dc-profile-choice">${button("profiles",d.profile?"Change design":"Choose a design")}${profiles[d.profile]?`<span>Based on ${esc(profiles[d.profile].name)}</span>`:""}</div>`:""}
    ${d.fields.some(f=>f.afterSection)&&!window.SkandiForm.applies(d)?'<p class="dc-hint">Switch to a grouped form to use the saved answer positions.</p>':""}
    ${control("Layout","style",d.style||(window.SkandiForm.applies(d)?"form":"sections"),
      {sections:"Numbered sections",form:"Form with grouped answer boxes",letter:"Letter with plain headings",...(d.booking||["CONFIRMATION","INVOICE"].includes(d.kind)?{}:{record:"Confidential record"})})}
    ${profiles&&!letterheaded(d)?control("Footer","footerStyle",d.footerStyle||"standard",{standard:"Standard",minimal:"Minimal",group:"Group identification"}):""}
    ${layoutTools?`<label><span>Body font size</span><select data-prop="fontSize">${window.SkandiRich.fontSizes(h.fontSize)}</select></label>`:""}
    <div class="dc-pair">${letterheaded(d)?"":control("Brand / logo","brand",d.brand||"travels",brandChoices)}
    ${control("Issuer location and paper","region",h.region||"INT",{INT:"General · A4",US:"United States · Letter",SE:"Sweden · A4"})}</div>
    ${control("Registered issuer","issuer",h.issuer||"",null,"text",'maxlength="100"')}
    ${control(h.region==="SE"?"Registered municipality and office":"Registered office and address","office",h.office||"",null,"text",'maxlength="120"')}
    ${h.region==="SE"?control("Organisationsnummer","registration",h.registration||"",null,"text",'maxlength="16"'):""}
    ${control("Registered contact","contact",h.contact||"",null,"text",'maxlength="90"')}
    <p>Use verified company details. Do not include personal identifiers in a reusable heading. Distribution and access are set under Details.</p>
    ${button("next","Continue","","dc-primary")}`;
}
function languageMenu(){
  const options=[defaultLanguage(),...Object.keys(d.translations||{}).filter(code=>editable()||!d.translations[code].hold)];
  return `<label class="dc-lang">Preview language<select data-lang="preview">${options.map(v=>`<option value="${v}" ${v===(viewLanguage||defaultLanguage())?"selected":""}>${languages[v]}</option>`).join("")}</select></label>`;
}
function copyField(label,key,value="",multi=false){
  const attr=`data-copy="${esc(key)}"`;
  return `<label>${esc(label)}${multi?`<textarea ${attr} rows="4">${esc(value)}</textarea>`:`<input ${attr} value="${esc(value)}">`}</label>`;
}
function openTranslations(){
  if(!translationCenter||saving||waiting||pending||window.SkandiTranslations.active)return;
  clearTimeout(autosaveTimer);
  const locked=!editable();
  window.SkandiTranslations.open({
    root,design:d,saved:row?.design,report:row?.translationReview,locked,published:row?.status==="PUBLISHED",
    language:viewLanguage,sources:rows.filter(item=>item.id!==row?.id),
    error:message=>errors[message]||unknown,
    load:async id=>(await request("OPEN",{id})).row,
    preview:actualPreview?async(design,language)=>{
      const stamp={id:row?.id,updatedAt:row?.updatedAt,assigned:row?.assigned===true,language,customerCopy};
      const {file}=await request(locked?"PDF":"DRAFT_PDF",locked?stamp:{...stamp,design});
      await window.SkandiRich.showPdf(file);
    }:null,
    save:async(design,code)=>{
      const {row:saved}=await request("SAVE",{design,id:row?.id,updatedAt:row?.updatedAt,approveLanguages:[code],confirmed:true});
      if(saved?.status!=="DRAFT"||!saved.updatedAt||saved.translationReview?.[code]?.state!=="approved")throw Error("CREATOR_UNCONFIRMED");
      select(saved);viewLanguage=code;step="languages";return saved;
    },
    apply:(design,code)=>{
      design.sections.forEach((s,i)=>{if(s.anchor)d.sections[i].anchor=s.anchor;});
      d.translations=design.translations;
      if(!Object.keys(d.translations).length&&!row?.design?.translations)delete d.translations;
      viewLanguage=d.translations?.[code]?code:"";step="languages";
    },
    done:()=>{draw();if(!locked)scheduleSave();}
  });
}
function languagesPanel(){
  if(translationCenter){
    return `<h2>Languages</h2>
      ${control("Original language","language",defaultLanguage(),Object.fromEntries(Object.entries(languages).filter(([key])=>!d.translations?.[key])))}
      <p>Edit each edition alongside the original. Changing approved wording flags it for review.</p>
      ${window.SkandiTranslations.summary(d,row?.design,row?.translationReview)}
      ${button("translations","Open Translation Center","","dc-primary")}
      <p>Automatic delivery needs an approved edition in the requested language. Held languages stay in this draft.</p>
      ${button("next","Review")}`;
  }
  const t=variant(),available=Object.keys(languages).filter(k=>!d.translations?.[k]&&k!==defaultLanguage());
  return `<h2>Languages</h2><p>Each edition uses this document’s code, fields and permissions. Enter reviewed translations. Automated delivery requires a matching edition.</p>
    ${control("Original language","language",defaultLanguage(),Object.fromEntries(Object.entries(languages).filter(([key])=>!d.translations?.[key])))}
    <div class="dc-actions">${[defaultLanguage(),...Object.keys(d.translations||{})].map(lang=>button("language",languages[lang],`data-key="${lang}" aria-pressed="${(viewLanguage||defaultLanguage())===lang}"`)).join("")}</div>
    ${available.length?`<label>Add an edition<select data-lang="add"><option value="">Select a language</option>${available.map(lang=>`<option value="${lang}">${languages[lang]}</option>`).join("")}</select></label>`:""}
    ${!t?"<p>Edit the original under Details, Sections and Fields.</p>":`<h3>${languages[viewLanguage]}</h3>${copyField("Title · "+d.title,"title",t.title)}
      ${["completedBy","instructions","returnTo"].filter(k=>d[k]).map(k=>copyField(d[k],"header/"+k,t.header[k],k==="instructions")).join("")}
      ${d.sections.map((s,i)=>`<article><h3>${i+1} · ${esc(s.title)}</h3><p>${text(s.body)}</p>
        ${s.format==="paragraph"?"":copyField("Heading","sections/"+i+"/title",t.sections[i]?.title)}
        ${s.repeat?"":copyField("Text","sections/"+i+"/body",t.sections[i]?.body,true)}</article>`).join("")}
      ${d.fields.map(f=>`<article><h3>${esc(f.label)}</h3>${copyField("Label","fields/"+f.key+"/label",t.fields[f.key]?.label)}
        ${f.group?copyField("Group · "+f.group,"fields/"+f.key+"/group",t.fields[f.key]?.group):""}
        ${f.type==="choice"?copyField("One option per line · "+f.options.join(" / "),"fields/"+f.key+"/options",t.fields[f.key]?.options?.join("\n"),true):""}</article>`).join("")}
      ${button("drop-language","Remove "+languages[viewLanguage])}`}
      ${button("next","Review","","dc-primary")}`;
}
function syncVariants(){
  for(const t of Object.values(d.translations||{})){
    t.sections=d.sections.map((s,i)=>({...t.sections[i],repeat:s.repeat,anchor:s.anchor,format:s.format,standalone:s.standalone,depth:s.depth}));
    t.fields=Object.fromEntries(d.fields.map(f=>[f.key,t.fields[f.key]||{}]));
  }
}
function previewDesign(){
  const t=variant();
  return t?{...d,language:viewLanguage,title:t.title,sections:t.sections.map((s,i)=>({...s,repeat:d.sections[i]?.repeat,anchor:d.sections[i]?.anchor,standalone:d.sections[i]?.standalone})),...t.header,
    fields:d.fields.map(f=>({...f,...t.fields[f.key],label:t.fields[f.key]?.label||"",group:t.fields[f.key]?.group||""}))}:d;
}

function details(){
  const basic=`<div class="dc-pair">${control("Document code","code",d.code,null,"text",'maxlength="40" placeholder="e.g. OPS-ARR-01"')}
    ${control("Owner","owner",d.owner,null,"text",'maxlength="100" placeholder="Team or department"')}</div>`;
  const categoriesMap=Object.fromEntries(["",...categories].map(x=>[x,x||"Choose category"]));
  return `<h2>Document details</h2>${row?.revising?"<p>Revisions keep the original code and destination. Choose Use as template on the review tab for a separate document.</p>":""}${control("Title","title",d.title,null,"text",'maxlength="200"')}${basic}
    ${control("Category","category",d.category,manual(d)?categoriesMap:null)}
    ${manual(d)?`<div class="dc-pair">${control("Revision","revision",d.revision)}${control("Effective date","effectiveDate",d.effectiveDate,null,"date")}</div>
    <h3>Who can read it in DocuNet?</h3><p>Use ALL or a comma-separated list of the codes used in DocuNet.</p>
    ${["services","markets","audiences"].map(k=>control(k[0].toUpperCase()+k.slice(1),k,d[k].join(", "))).join("")}
    ${check("requiresAcknowledgement","Require staff acknowledgement",d.requiresAcknowledgement)}`:
    `${d.kind==="FORM"?control("Who completes the form?","booking",String(d.booking),{false:"Staff only",true:"Booking member and staff"}):""}
    ${releaseWorkflow?`<div class="dc-pair">${control("Effective date","effectiveDate",d.effectiveDate||"",null,"date")}${control("Expires on","expiresOn",d.expiresOn||"",null,"date")}</div>
      <p class="dc-hint">New use stops at the start of the expiry date in UTC. Leave dates blank for immediate, open-ended use.</p>`:""}
    ${check("approval","Require approval for each issued copy",d.approval)}
    ${d.code==="C01"?'<p class="dc-hint">If approval is required, a matching approved member copy must already exist at checkout. There is no automatic retry. For automatic delivery, turn off approval, use booking fields only and publish each customer language.</p>':""}
    ${d.kind==="FORM"&&d.booking?check("signature","Request the booking member’s signature",d.signature):""}`}
    ${window.SkandiForm.applies(d)&&!formHeadings?'<p class="dc-hint">This Wix backend cannot save new form headings or spacing. Existing versions remain available.</p>':""}
    ${window.SkandiForm.applies(d)?`<h3>Form heading</h3>
    <p>These details appear on every copy. Keep internal notes in staff fields.</p>
    ${control("To be completed by","completedBy",d.completedBy||"",null,"text",'maxlength="100"')}
    ${control("Instructions","instructions",d.instructions||"",null,"textarea",'maxlength="600" rows="3"')}
    ${control("Return to","returnTo",d.returnTo||"",null,"text",'maxlength="160"')}
    ${check("confidential","Mark as confidential",d.confidential)}`:""}
    ${letterheaded(d)?`<h3>Letterhead and footer</h3>
      ${!manualLetterhead?'<p class="dc-hint">Update the Wix backend before saving these settings.</p>':""}
      ${control("Brand / logo","brand",d.brand||"travels",brandChoices)}
      ${control("Issuing office / contact information","contact",d.contact||"",null,"textarea",'maxlength="300" rows="4"')}
      ${control("Recipient / addressee (optional)","recipient",d.recipient||"",null,"textarea",'maxlength="240" rows="3"')}
      <div class="dc-pair">${control("Classification","classification",d.classification||"",null,"text",'maxlength="60"')}${control("Reference / case","reference",d.reference||"",null,"text",'maxlength="80"')}</div>
      ${hierarchy(d)?check("confidential","Mark as confidential",d.confidential):""}
      ${control("Footer layout","footerStyle",d.footerStyle||"standard",{standard:"Standard letterhead",group:"Group affiliation",minimal:"Minimal / page numbering"})}
      ${control("Footer text / legal information","footerText",d.footerText||"",null,"textarea",'maxlength="500" rows="4"')}
      <p class="dc-hint">Use approved legal entity and contact information. Sample registration numbers and addresses are not automatically added.</p>`:""}
    <p class="dc-hint">${esc(route())}</p>${button("next","Continue","","dc-primary")}`;
}
function tools(i,n){
  let up=i>0,down=i<n-1;
  if(step==="sections"&&hierarchy(d)){
    const depth=d.sections[i].depth||0,end=subtreeEnd(d.sections,i);
    up=false;
    for(let j=i-1;j>=0;j--){const n=d.sections[j].depth||0;if(n<depth)break;if(n===depth){up=true;break;}}
    down=end<d.sections.length&&(d.sections[end].depth||0)===depth;
  }
  return `<div class="dc-actions">${up?button("up","↑",'aria-label="Move up"'):""}${down?button("down","↓",'aria-label="Move down"'):""}${button("clone-block","Duplicate")}${button("remove","Remove","","dc-link")}</div>`;
}
const canAddTable=()=>tableSources&&d.booking&&!d.signature;
function tablePicker(){
  openPicker("Insert a booking table",`<p>Each saved record becomes a row. All selected columns are visible on the customer copy.</p>
    <div class="dc-choices dc-data-choices">${Object.entries(tableSources).map(([key,t])=>
      `<button type="button" data-dc="add-table" data-key="${esc(key)}" class="dc-btn"><strong>${esc(t.title.en)}</strong>
      <span>${t.defaults.map(k=>esc(t.columns[k].en)).join(" · ")}</span></button>`).join("")}</div>
    <p>Passenger tables include names only. Flights include connections. Hotel stays use the booked room count. Booking items list services and quantities.</p>`);
}
function tableControls(s){
  const table=tableSources?.[s.repeat.source];
  if(!table)return '<p class="dc-hint">Update the Document Creator backend to edit this table.</p>';
  const selected=s.repeat.columns;
  const order=[...selected,...Object.keys(table.columns).filter(k=>!selected.includes(k))];
  return `${control("Table heading","title",s.title,null,"text",'maxlength="200"')}
    <fieldset class="dc-condition dc-table-columns"><legend>${esc(table.title.en)} · Columns</legend>
    <small>Choose up to six columns. The order applies to all languages.</small>
    ${order.map((key,i)=>{
      const checked=i<selected.length,label=table.columns[key].en;
      const arrow=(by,symbol,disabled)=>button("move-column",symbol,`data-key="${esc(key)}" data-by="${by}" aria-label="Move ${esc(label)} ${by<0?"up":"down"}" ${disabled?"disabled":""}`);
      return `<div><label class="dc-check"><input type="checkbox" data-column="${esc(key)}" ${checked?"checked":""} ${checked?selected.length===1?"disabled":"":selected.length===6?"disabled":""}>${esc(label)}</label>
       ${checked?arrow(-1,"↑",i===0)+arrow(1,"↓",i===selected.length-1):""}</div>`;
    }).join("")}</fieldset>
    <label class="dc-check dc-require"><input type="checkbox" data-require-rows ${s.repeat.required?"checked":""}>Require booking rows</label>
    <p>${s.repeat.required?"Missing rows stop document creation.":"If no data is available, this table and its heading are omitted."} Use Test booking to preview sample rows.</p>`;
}
function refreshTable(control,key){
  const index=control.closest("[data-index]").dataset.index;
  const scroll=control.closest(".dc-edit").scrollTop;
  syncVariants();draw();
  const panel=root.querySelector(".dc-edit");
  panel.scrollTop=scroll;
  const article=panel.querySelector('[data-index="'+index+'"]');
  const target=article?.querySelector(key?'[data-column="'+key+'"]':"[data-require-rows]");
  target?.focus({preventScroll:true});
}
function tableOutlines(model){
  const lang=model.language||"en";
  $("dcPage").querySelectorAll(".sf-prose,.dc-prose").forEach((node,i)=>{
    const r=model.sections[i]?.repeat;
    if(!r)return;
    const table=tableSources?.[r.source],body=node.querySelector(".sf-instructions,.sf-rich-content,.document-rich-content");
    if(!body)return;
    const host=document.createElement("div");
    host.className="document-rich-content dc-table-outline";
    if(table)host.innerHTML=`<table aria-label="${esc(table.title[lang])}"><thead><tr>${r.columns.map(k=>"<th>"+esc(table.columns[k][lang])+"</th>").join("")}</tr></thead>
      <tbody><tr>${r.columns.map(()=>"<td>—</td>").join("")}</tr></tbody></table>`;
    else host.textContent="Booking table unavailable";
    body.replaceWith(host);
  });
}
function chapters(){
  return `<div class="dc-between"><h2>Sections</h2>${libraryEnabled?button("library","Shared content"):""}${canAddTable()?button("tables","Insert booking table"):""}${button("import","Import text")}</div>
    <p>${d.booking?"Any included section is visible to booking members. Keep private notes in staff fields.":"Write the text that will appear on the document."} Import a PDF, Word file, HTML, Markdown or plain text to append sections for review.</p>
    <input type="file" id="dcFile" hidden accept=".pdf,.docx,.html,.htm,.txt,.md,.markdown">
    ${hierarchy(d)?`${check("toc","Generate Table of Contents with page numbers in the PDF",d.toc)}<p>Subsections follow the parent heading. Use Indent / Outdent to change the level (up to 12 levels); moving a heading moves its whole subsection group.</p>`:""}
    ${sectionNumbers(d.sections).map((s,i)=>`<article data-index="${i}" style="margin-left:${hierarchy(d)?Math.min(s.depth*10,60):0}px"><div class="dc-between"><h3>${s.number?"Section "+esc(s.number):"Content block"}</h3><div class="dc-actions">${hierarchy(d)?`${i>0&&s.depth<11&&s.depth<=(d.sections[i-1].depth||0)?button("indent","Indent"):""}${s.depth?button("outdent","Outdent"):""}${s.depth<11?button("child","Add subsection"):""}`:""}${tools(i,d.sections.length)}</div></div>
      ${s.shared&&libraryEnabled?button("library","Review shared text · v"+s.shared.revision,'data-id="'+esc(s.shared.id)+'"'):""}
      ${condition(s)}
      ${s.repeat?tableControls(s):`${editions?control("Block style","format",s.format||"numbered",{numbered:"Numbered section",heading:"Plain heading",paragraph:"Paragraph",break:"Start on a new page"}):""}
      ${s.format==="paragraph"?"":control("Heading","title",s.title,null,"text",'maxlength="200"')}${richSections?`<div class="doc-rich-editor">${window.SkandiRich.toolbar()}<div data-dc-rich class="document-rich-content doc-rich-input" contenteditable="true" role="textbox" aria-label="Section text" aria-multiline="true">${s.bodyHtml!==undefined?window.SkandiForm.richHtml(s.bodyHtml):text(s.body)}</div></div>`:control("Text","body",s.body,null,"textarea",'rows="6" maxlength="60000"')}`}</article>`).join("")}
    <div class="dc-between">${button("add","Add section")}${button("next","Continue","","dc-primary")}</div>`;
}
function placement(f){
  if(!profiles||!window.SkandiForm.applies(d))return "";
  const choices={"":d.kind==="AGREEMENT"?"Default · before terms":"Default · after sections",start:"Before all sections"};
  let current=f.afterSection||"";
  d.sections.forEach((s,i)=>{
    if(s.when||s.repeat)return;
    const key="section-"+i;
    choices[key]="After "+(i+1)+" · "+blockName("sections",s,i).slice(0,58);
    if(s.anchor&&s.anchor===f.afterSection)current=key;
  });
  choices.end="After all sections";
  return `<label><span>Answer position</span><select data-placement>${options(choices,current)}</select></label>`;
}
function fields(){
  const types={string:"Text",date:"Date",number:"Number",integer:"Whole number",boolean:"Yes / No",choice:"Dropdown"};
  const origins={staff:d.kind==="BLANK"?"Blank box":"Staff only"};
  if(d.booking&&d.kind==="FORM")origins.customer="Booking member";
  if(d.booking&&!d.signature)for(const [k,name] of Object.entries(sourceNames))origins[k]="Booking · "+name;
  return `<h2>Form layout</h2><p>Use the same section label on consecutive fields to group them. Each row has 12 columns. ${d.kind==="BLANK"?"Print or download blank copies for completion.":"Only booking fields and booking member answers appear on customer copies."}</p>
    ${d.booking&&!d.signature&&bindings?button("binding","Insert data field"):""}
    ${d.fields.map((f,i)=>`<article data-index="${i}"><div class="dc-between"><h3>Field ${i+1}</h3>${tools(i,d.fields.length)}</div>
    ${placement(f)}${control("Field label","label",f.label,null,"text",'maxlength="120"')+control("Section label","group",f.group,null,"text",'maxlength="100"')}
    <div class="dc-pair">${control("Filled by","origin",f.source||f.audience,origins)}
    ${control("Width","width",f.width,{2:"2 / 12",3:"Quarter",4:"Third",6:"Half",8:"Two thirds",9:"Three quarters",12:"Full row"})}</div>
    ${!f.source?`<div class="dc-pair">${control("Answer type","type",f.type,types)}
    ${f.type==="string"?control("Character limit","maxLength",f.maxLength,null,"number",'min="1" max="4000"'):""}</div>
    ${f.type==="choice"?control("Options, one per line","options",f.options.join("\n"),null,"textarea"):""}`:""}
    ${window.SkandiForm.applies(d)&&!f.source&&f.type==="string"?control("Answer space","box",f.box||"standard",
      {standard:"Single line",long:"Multiple lines",signature:"Manual signature area"}):""}
    ${check("required","Required",f.required)}</article>`).join("")}
    <div class="dc-between">${button("add","Add field")}${button("next",editions?"Languages":"Review","","dc-primary")}</div>`;
}
function missingItems(){
  const todo=[];
  const targets=new Set(d.sections.filter(s=>s.anchor&&!s.when).map(s=>s.anchor));
  for(const [code,edition] of [[defaultLanguage(),d],...Object.entries(d.translations||{})]){
    edition.sections.forEach((s,i)=>{
      if(!edition.hold&&[...(s.bodyHtml||"").matchAll(/href="#(ref-[^"]*)"/g)].some(([,id])=>!targets.has(id)))
        todo.push([edition===d?"sections":"languages","Repair the "+languages[code]+" link in section "+(i+1),i]);
    });
  }
  const h=d.issuerDetails||{};
  if((d.style==="record"&&!h.issuer)||(["SE","US"].includes(h.region)&&(!h.issuer||!h.office||
    (h.region==="US"?!h.contact:!/^\d{6}-?\d{4}$/.test(h.registration)))))todo.push(["design","Complete the legal issuer details"]);
  if(translationCenter){
    for(const code of window.SkandiTranslations.blockers(d,row?.design,row?.translationReview))
      todo.push(["languages","Review "+languages[code]]);
  }else for(const [code,t] of Object.entries(d.translations||{})){
    if(!t.title?.trim()||["returnTo","completedBy","instructions"].some(k=>d[k]&&!t.header[k]?.trim())||
      t.sections.some((s,i)=>!d.sections[i]?.repeat&&!s.body?.trim()||s.format!=="paragraph"&&!s.title?.trim())||
      d.fields.some(f=>!t.fields[f.key]?.label?.trim()||f.group&&!t.fields[f.key].group?.trim()||
        f.type==="choice"&&t.fields[f.key].options?.length!==f.options.length))
      todo.push(["languages","Complete "+languages[code]]);
  }
  for(const key of ["title","code","owner","category"])if(!d[key]?.trim())todo.push(["details","Enter the document "+key]);
  if(manual(d)&&!d.revision?.trim())todo.push(["details","Enter the revision"]);
  if(!hasFields(d)&&!d.sections.length)todo.push(["sections","Add at least one section"]);
  d.sections.forEach((s,i)=>{
    if(s.repeat&&(!canAddTable()||!tableSources[s.repeat.source]))todo.push(["sections","Check booking table "+(i+1),i]);
    if(s.when&&(!d.booking||d.signature||!sourceNames[s.when.source]||
      ["equals","above","below"].includes(s.when.op)&&!s.when.value?.trim()||
      ["above","below"].includes(s.when.op)&&!Number.isFinite(Number(s.when.value))))
      todo.push(["sections","Check the condition for section "+(i+1),i]);
    if((s.format!=="paragraph"&&!s.title.trim())||!s.repeat&&!s.body.trim())todo.push(["sections","Complete or remove section "+(i+1),i]);
  });
  if(hasFields(d)&&!d.fields.length)todo.push(["fields","Add at least one field"]);
  const seen=new Set();
  d.fields.forEach((f,i)=>{
    const label=f.label.trim().toLowerCase();
    if(!label||seen.has(label))todo.push(["fields","Give field "+(i+1)+" a unique label",i]);
    if(f.type==="choice"&&(f.options.length<2||f.options.some(v=>!v.trim())))todo.push(["fields","Complete the choices for field "+(i+1),i]);
    seen.add(label);
  });
  if(d.booking&&d.kind==="FORM"&&!d.fields.some(f=>f.audience==="customer"||(!d.signature&&f.source)))
    todo.push(["fields","Add a field for the booking member"]);
  if(["CONFIRMATION","INVOICE"].includes(d.kind)&&!d.fields.some(f=>f.source==="reference"))
    todo.push(["fields","Add a booking reference from the saved cart"]);
  return todo;
}
function checkPanel(disabled){
  if(!releaseChecks||row.assigned||!["DRAFT","APPROVED","PUBLISHED","PROCESSING","STAGED","SCHEDULED"].includes(row.status))return "";
  const published=row.status==="PUBLISHED",pending=row.status==="PROCESSING";
  const check=published?"Verify publication":row.staged?"Check staged PDF":"Check before release";
  return `<section class="dc-check"><div class="dc-between"><h3>${published?"Publication":"Release checks"}</h3>
    ${pending?button("reload-release","Refresh status"):button("check-release",check,disabled)}</div>
    <p>${esc([row.receipt?.destination||route(),row.receipt?.version?"v"+row.receipt.version:"",
      row.receipt?.pages?row.receipt.pages+" page"+(row.receipt.pages===1?"":"s"):"",row.receipt?.publishedAt?utcTime(row.receipt.publishedAt):""].filter(Boolean).join(" · "))}</p>
    ${pending?`<p>The last request has no confirmation. Refresh first. ${row.recovery?"After two minutes you can resume the saved request.":"Check the destination register before taking further action."}</p>
      ${row.recovery?button("recover",row.recovery==="STAGE"?"Resume DocuNet review":"Resume publication"):""}`:
      row.releaseFailed?"<p>Retry checks the last attempt before writing to the destination.</p>":""}
    <div id="dcCheckResult" role="status" aria-live="polite"></div></section>`;
}
function utcTime(value){
  const time=Date.parse(value);
  return Number.isFinite(time)?new Date(time).toISOString().slice(0,16).replace("T"," ")+" UTC":"";
}
function showCheck(report){
  const target=$("dcCheckResult");
  const {state,checkedAt,version,destination,href,pages,audienceMatch,services,markets,audiences,publishedAt}=report||{};
  const active=state==="PUBLISHED",staged=state==="STAGED";
  if(!target||!["READY","STAGED","PUBLISHED"].includes(state)||!checkedAt||!destination||!report.languages?.length)
    throw Error("CREATOR_UNCONFIRMED");
  const items=[["Destination",[destination,version&&"v"+version].filter(Boolean).join(" · ")],
    ["Languages",report.languages.map(code=>languages[code]||code).join(", ")],
    [active&&!pages?"Template":"PDF",pages?pages+" verified page"+(pages===1?"":"s"):active?"Active":"Preview generated"]];
  if(report.effectiveDate)items.push(["Effective",report.effectiveDate]);
  if(services){
    for(const [label,values] of [["Services",services],["Markets",markets],["Audience",audiences]])
      items.push([label,values.join(", ")]);
    items.push(["Your account",audienceMatch?"Matches this audience":"Outside this audience"]);
  }
  if(publishedAt)items.push(["Published",utcTime(publishedAt)]);
  const label=active?"Current at destination":staged?"Private draft verified":"Checks passed";
  target.innerHTML=`<strong>${label}</strong><dl>${items.map(([title,value])=>`<div><dt>${esc(title)}</dt><dd>${esc(value)}</dd></div>`).join("")}</dl>
    <small>Checked ${esc(utcTime(checkedAt))}</small>
    ${active&&audienceMatch&&/^https:\/\//i.test(href)?`<a target="_blank" rel="noopener noreferrer" href="${esc(href)}">Open in DocuNet</a>`:""}
    ${active&&row.status!=="PUBLISHED"?"<p>The destination already has this version. Retry publication to confirm it in Creator.</p>":""}`;
}
function releasePanel(disabled){
  if(!row)return "";
  const {status,assigned,staged}=row,f=row.flow||{};
  const action=(key,label,style="",attr="")=>button("workflow",label,`data-key="${key}" ${attr}`,style);
  const note='<label><span>Comment or reason</span><textarea id="rvNote" maxlength="1000" rows="3" placeholder="Required when returning, withdrawing or archiving"></textarea></label>';
  const when=new Date().toISOString().slice(0,10);
  const later=d.effectiveDate&&d.effectiveDate>when;
  const expired=d.expiresOn&&d.expiresOn<=when;
  const locked=!["DRAFT","APPROVED","STAGED"].includes(status);
  const ready=!locked&&(!f.required||f.state==="APPROVED");
  const stage=manual(d)&&!staged;
  const retry=releaseChecks&&row.releaseFailed;
  const releaseButton=ready?button(stage?"stage":"publish",retry?(stage?"Retry DocuNet review":"Retry publication"):stage?"Send to DocuNet review":manual(d)?"Publish to DocuNet":"Publish template",
    disabled||(!stage&&(later||expired)?"disabled":""),"dc-primary"):"";
  const history=button("history","Version history",dirty?"disabled":"");
  const dates=[d.effectiveDate&&"Effective "+d.effectiveDate,d.expiresOn&&"Expires "+d.expiresOn].filter(Boolean).join(" · ");
  const info=f.reviewer?`<p>${esc(f.author)} → <b>${esc(f.reviewer)}</b> · ${esc(f.departmentName)}${status==="IN_REVIEW"&&(f.due||f.remindedOn)?" · "+esc(window.SkandiRelease.deadline(f.due,f.remindedOn)):""}</p>`:"";
  const log=f.events?.length?`<details ${["IN_REVIEW","CHANGES"].includes(f.state)?"open":""}><summary>Activity and comments</summary>${window.SkandiRelease.timeline(f.events)}</details>`:"";
  let controls="";
  if(status==="IN_REVIEW"){
    controls=(revisionManagement?window.SkandiRelease.sectionPicker(d.sections,"rvSection"):"")+note+`<div class="dc-actions">${action("COMMENT","Add comment")}
      ${assigned?action("RETURN","Request changes")+action("APPROVE","Approve version","dc-primary"):action("RECALL","Recall for editing")}</div>`;
    if(revisionManagement&&!assigned)controls+=`<details><summary>Deadline and reminders</summary>
      <p>Reviews appear in the reviewer's reminders three days before the deadline. Flag one earlier in Document Creator. No email is sent.</p>
      <label>Review due date (UTC)<input type="date" id="rvDue" min="${when}" value="${esc(f.due)}"></label>
      <div class="dc-actions">${action("DEADLINE","Update deadline")}
        ${f.remindedOn===when?"Reminder posted today":action("REMIND","Post reminder")}</div></details>`;
  }else if(status==="SCHEDULED"){
    controls=`<p>Scheduled for ${esc(f.runAt)} UTC. The hourly job checks the current permissions and saved version before release.</p>${action("UNSCHEDULE","Cancel schedule")}`;
  }else if(status==="DRAFT"){
    controls=`<details ${f.required?"open":""}><summary>${f.required?"Independent review required":"Request independent review"}</summary>
      <p>Send this saved version to one authorized reviewer. You can recall it for edits. Every later revision will need approval.</p>
      <label><span>Reviewer staff ID</span><input id="rvReviewer" maxlength="6" autocapitalize="characters" placeholder="AB1234" value="${esc(f.reviewer)}"></label>
      <label><span>Review due date (optional)</span><input type="date" id="rvDue" min="${when}"></label>${note}
      ${action("SUBMIT","Send for review","dc-primary",disabled)}</details>
      <details><summary>Archive draft</summary><label><span>Reason</span><textarea id="rvArchive" maxlength="1000" rows="2"></textarea></label>
        ${action("ARCHIVE","Archive draft","rv-danger",dirty?"disabled":"")}</details>`;
  }else if(status==="PUBLISHED"||status==="WITHDRAWN"){
    controls=`<div class="dc-actions">${status!=="WITHDRAWN"||!manual(d)?button("revise","New revision","","dc-primary"):""}</div>
      ${status==="PUBLISHED"?`<details><summary>Withdraw version</summary>
      <p>${manual(d)?"Archive the current DocuNet revision.":"Stop new use of this version. Existing issued copies stay available."}</p>${note}
      ${action("WITHDRAW","Withdraw version","rv-danger")}</details>`:""}`;
  }else if(f.state==="APPROVED"&&status!=="PROCESSING"){
    controls=`${staged?"":action("RECALL","Reopen for editing")}
      ${!stage?`<details ${later?"open":""}><summary>Schedule publication</summary>
        <label><span>Publication date (UTC)</span><input type="date" id="rvRun" value="${later?esc(d.effectiveDate):""}"></label>
        <p>Release at the first successful hourly check on or after this date.</p>${action("SCHEDULE","Schedule publication")}</details>`:""}`;
  }
  return `<section class="rv-panel"><h3>${assigned?"Assigned to you":f.state==="CHANGES"?"Changes requested":labels[status]||"Release"}</h3>
    ${info}${dates?`<p>${esc(dates)} · UTC</p>`:""}
    ${row.revising&&!["PUBLISHED","WITHDRAWN","SUPERSEDED"].includes(status)?"<p>Preparing this revision does not replace the published copy.</p>":""}
    ${manual(d)&&d.requiresAcknowledgement?"<p>Staff must acknowledge each new DocuNet revision separately.</p>":""}
    ${!manual(d)?`<p>Approval for individual copies · <b>${d.approval?"Required":"Not required"}</b></p>`:""}
    ${expired?"<p>This version has expired. Create a revision to resume use.</p>":later&&!stage?"<p>Publication is unavailable before the effective date. An independently approved version can be scheduled.</p>":""}
    <div class="dc-actions">${history}${releaseButton}</div>${controls}${log}</section>`;
}
function reviewAction(key){
  const comment=$(key==="ARCHIVE"?"rvArchive":"rvNote")?.value.trim()||"";
  const input={id:row.id,updatedAt:row.updatedAt,assigned:row.assigned===true,confirmed:true,comment,
    sectionId:$("rvSection")?.value,reviewer:$("rvReviewer")?.value,due:$("rvDue")?.value,runAt:$("rvRun")?.value};
  if(["RETURN","ARCHIVE","WITHDRAW","COMMENT"].includes(key)&&!comment)return notice(errors.CREATOR_REVIEW_NOTE,true);
  const confirmation={REMIND:"Post a reminder in the reviewer's Document Creator inbox?",DEADLINE:"Change this review deadline?",
    SUBMIT:"Lock this version and send it for independent review?",APPROVE:"Approve this exact version? The author must publish it separately.",
    RECALL:"Return this version to editing and clear any approval?",RETURN:"Send this version back for changes?",
    SCHEDULE:"Authorize automatic publication on the selected UTC date?",WITHDRAW:"Withdraw this version from its destination?",
    UNSCHEDULE:"Cancel the scheduled publication?",ARCHIVE:"Archive this private draft?"};
  if(confirmation[key]&&!window.confirm(confirmation[key]))return;
  return run("Checking the saved version…",async()=>{
    const result=await request(key,input);
    if(result.decided){
      inboxRows=inboxRows.filter(item=>item.id!==input.id);leave();draw();scrollHome();
      return key==="APPROVE"?"Version approved. Publication is a separate action.":"Changes requested.";
    }
    if(!result.row?.updatedAt)throw Error("CREATOR_UNCONFIRMED");
    select(result.row);navigate("review");
    return ({REMIND:"In-app reminder posted.",DEADLINE:"Deadline updated.",SUBMIT:"Sent for review.",COMMENT:"Comment added.",RECALL:"Ready for editing.",SCHEDULE:"Publication scheduled.",
      UNSCHEDULE:"Schedule cancelled.",WITHDRAW:"Version withdrawn.",ARCHIVE:"Draft archived."})[key];
  });
}

function review(){
  const state=row?.status,receipt=row?.receipt;
  const staged=state==="STAGED",done=state==="PUBLISHED";
  const todo=!state||state==="DRAFT"?missingItems():[];
  const disabled=dirty||!row||todo.length?"disabled":"";
  const msg=state==="SUPERSEDED"?"A newer revision has replaced this version.":row?.assigned?"Check this saved version and its changes. Approval returns it to the author for publication.":
    state==="IN_REVIEW"?"Editing is locked while the reviewer checks this version.":
    state==="WITHDRAWN"?"This version was withdrawn.":state==="ARCHIVED"?"This draft has been archived.":
    done?`Published to ${esc(receipt.destination)} · version ${esc(receipt.version)}`:staged?"The PDF is registered in DocuNet Administration as a draft. Verify the audience and effective date before publication.":
    manual(d)?"Send the saved PDF for DocuNet validation. It stays private until you publish the registered revision.":
    "Publishing makes this template available for new instances in Document Control. Existing documents keep their original version.";
  return `<h2>${done?"Publication record":"Review & publish"}</h2><p class="dc-hint">${esc(route())}</p><p>${msg}</p>
    ${manual(d)?`<dl>${["services","markets","audiences"].map(k=>`<dt>${k}</dt><dd>${esc(d[k].join(", "))}</dd>`).join("")}</dl>`:
    `<p>${d.booking?"Create a copy for a verified booking. A document manager is required to copy booking values. Booking members can fill in assigned forms and receive issued documents.":"Staff create and review a copy in Document Control."} Publishing sends no email.</p>`}
    ${window.SkandiForm.applies(d)?'<p>Fillable previews are for checking the layout. PDF entries stay in the file. Submit assigned forms in the portal.</p>':""}
    ${d.kind==="AGREEMENT"||d.kind==="BLANK"?'<p>Signature boxes are for manual completion. Use the separate approved HR process for employment offers.</p>':""}
    ${todo.length?`<h3>Before publication</h3><div class="dc-actions">${todo.map(([tab,label,index])=>button("tab",label,`data-step="${tab}" data-pos="${index??0}"`)).join("")}</div>`:""}
    ${Object.values(d.translations||{}).some(t=>t.hold)?"<p>Held languages stay in the private design and are excluded from this release.</p>":""}
    ${dirty?'<p>Save the changes before downloading or publishing.</p>':""}
    ${row?checkPanel(disabled):""}${releaseWorkflow?releasePanel(disabled):""}
    <div class="dc-actions">${button("pdf","Preview saved PDF",disabled)}
    ${row&&!dirty&&!row.assigned?button("duplicate","Use as template"):""}
    ${releaseWorkflow?"":done?button("revise","New revision","","dc-primary"):state==="PROCESSING"?"Check the destination before retrying.":button(manual(d)&&!staged?"stage":"publish",manual(d)?staged?"Publish to DocuNet":"Send to DocuNet review":"Publish template",disabled,"dc-primary")}</div>`;
}
let customerCopy=false;
function renderSheet(){
  const d={brand:"travels",...previewDesign()};
  if(!window.SkandiForm.applies(d)){
    window.SkandiForm.decorate?.($("dcLetterhead"),$("dcLetterFooter"),{layout:d,number:d.code,version:manual(d)?d.revision:row?.version,date:d.effectiveDate,mode:"Layout preview"});
    tableOutlines(d);return;
  }
  window.SkandiForm.mount($("dcPage"),{layout:d,title:d.title,number:d.code,version:manual(d)?d.revision:row?.version,
    fields:d.fields.filter(f=>!customerCopy||f.source||f.audience==="customer"),sections:d.sections,
    mode:customerCopy?"Member preview":"Layout preview"});
  tableOutlines(d);
}
function sheet(){
  const d={brand:"travels",...previewDesign()};
  if(window.SkandiForm.applies(d))return "";
  const numbered=sectionNumbers(d.sections);
  const heading=s=>(s.format==="heading"||d.style==="letter"?"":s.number+". ")+(s.title||"Section heading");
  const links=numbered.map((s,i)=>s.format==="paragraph"?"":`<a href="#dc-heading-${i}" style="padding-left:${Math.min(s.depth*9,70)}px">${esc(heading(s))}</a>`).join("");
  const contents=hierarchy(d)&&d.toc&&links?`<nav class="dc-toc"><h3>Table of Contents</h3>${links}<small>Page numbers are calculated in the PDF.</small></nav>`:"";
  const sections=numbered.map((s,i)=>{
    const start=i?s.format==="break":!!contents;
    const title=s.format==="paragraph"?"":`<h3 id="dc-heading-${i}" style="--heading:${Math.max((d.issuerDetails?.fontSize||10.5)+1,15-s.depth)}pt">${esc(heading(s))}</h3>`;
    return `<div class="dc-prose${start?" dc-break":""}" data-reference="${esc(s.anchor||"")}">${title}<div class="document-rich-content">${s.bodyHtml!==undefined?window.SkandiForm.richHtml(s.bodyHtml):`<p>${text(s.body)}</p>`}</div></div>`;
  }).join("");
  let last="";
  const cells=d.fields.filter(f=>!customerCopy||f.source||f.audience==="customer").map(f=>{
    const group=last!==f.group?f.group:"";last=f.group;
    return `${group?`<h4>${esc(group)}</h4>`:""}<div style="grid-column:span ${Number(f.width)}"><b>${esc(f.label||"Field")}${f.required?" *":""}</b>
      <span>${esc(f.source?({sv:"Hämtas från bokningen",no:"Hentes fra bestillingen",da:"Hentes fra bookingen",fi:"Varauksesta",en:"From booking"})[d.language||"en"]:f.type==="choice"?f.options.join(" / "):"")}</span></div>`;
  }).join("");
  return `<section class="dc-sheet"><div class="sf-letter-band" aria-hidden="true"></div><article><div id="dcLetterhead"></div>
    <h2>${esc(d.title||kinds[d.kind])}</h2>
    ${contents}${d.kind==="AGREEMENT"?"":sections}<div class="dc-boxes">${cells}</div>${d.kind==="AGREEMENT"?sections:""}
    </article><div id="dcLetterFooter"></div></section>`;
}

// Work on the same design object the existing editor previews and publishes.
// Snapshots are private to this page and are discarded when it closes.
let position={sections:0,fields:0},undo=[],redo=[],previous="",baseline="",lastEdit=0,editTarget=null;
let autosaveTimer,saving=false,savePaused=false,reuse=null,drag=null;
const editable=()=>d&&(!row||row.status==="DRAFT");
const activeIndex=type=>Math.min(position[type]||0,Math.max(0,(d[type]?.length||0)-1));
const blockName=(type,item,i)=>type==="sections"?item.title||item.body?.slice(0,40)||"Section "+(i+1):item.label||"Field "+(i+1);
function resetWorkspace(){
  hideEditor=false;hideOutline=false;
  clearTimeout(autosaveTimer);
  position={sections:0,fields:0};undo=[];redo=[];previous="";baseline="";
  reuse=null;editTarget=null;savePaused=false;drag=null;
}
function historyControls(){
  for(const [action,stack] of [["undo",undo],["redo",redo]]){
    const b=root.querySelector('[data-dc="'+action+'"]');
    if(b)b.disabled=!stack.length;
  }
  const status=$("dcState");
  if(status&&editable())status.textContent=saving?"Saving draft…":dirty?(savePaused?"Unsaved · check draft":"Unsaved changes"):row?"Saved draft":"New document";
}
function rememberChange(target=null){
  if(!editable())return;
  const now=Date.now(),snapshot=JSON.stringify(d);
  if(snapshot!==previous){
    if(previous&&(!target||target!==editTarget||now-lastEdit>850)){
      undo.push(previous);
      if(undo.length>24)undo.shift();
    }
    previous=snapshot;
    redo=[];editTarget=target;lastEdit=now;
  }
  dirty=snapshot!==baseline;
  historyControls();
  scheduleSave();
}
function travelHistory(back){
  const source=back?undo:redo;
  if(!editable()||!source.length)return;
  (back?redo:undo).push(previous);
  previous=source.pop();d=JSON.parse(previous);editTarget=null;
  if(!d.translations?.[viewLanguage])viewLanguage="";
  if(!d.booking)customerCopy=false;
  dirty=previous!==baseline;draw();
}
function scheduleSave(){
  clearTimeout(autosaveTimer);
  if(window.SkandiTranslations?.active||!bindings||!richSections||!editions||!formHeadings||!manualLetterhead||!editable()||!row||!dirty||saving||savePaused||!d.title?.trim())return;
  autosaveTimer=setTimeout(autosave,2400);
}
async function autosave(){
  if(waiting||pending)return scheduleSave();
  if(!editable()||!row||!dirty||savePaused||saving)return;
  const snapshot=JSON.stringify(d),id=row.id;
  saving=true;historyControls();
  try{
    const result=await request("SAVE",{id,updatedAt:row.updatedAt,design:JSON.parse(snapshot)});
    if(result.row?.id!==id||!result.row.updatedAt||result.row.status!=="DRAFT")throw Error("CREATOR_UNCONFIRMED");
    row=result.row;rows=[row,...rows.filter(x=>x.id!==id)];
    // Do not redraw the canvas while typing, even when the server normalizes whitespace.
    baseline=snapshot;dirty=JSON.stringify(d)!==baseline;
    if(step==="review"||step==="distribution")root.querySelector(".dc-panel").innerHTML=panel();
  }catch(err){
    savePaused=true;dirty=true;
    notice("Autosave paused. "+(errors[err.message]||unknown),true);
  }finally{
    saving=false;historyControls();scheduleSave();
  }
}
function outlineGroup(type,label){
  return `<section><div class="dc-between"><h3>${label}</h3>${button("insert","+ Add",`data-key="${type}" aria-label="Add to ${label}"`)}</div>
    ${d[type].map((item,i)=>`<button type="button" class="dc-item" data-dc="locate" data-key="${type}" data-pos="${i}" draggable="true"
      aria-pressed="${step===type&&i===activeIndex(type)}" style="padding-left:${6+Math.min(item.depth||0,8)*9}px">
      <span aria-hidden="true">⠿</span><span>${esc(blockName(type,item,i))}${item.when?" · If":""}</span></button>`).join("")}
  </section>`;
}
function outline(){
  const sections=outlineGroup("sections",d.kind==="AGREEMENT"?"Terms":"Sections");
  const fields=hasFields(d)?outlineGroup("fields","Fields"):"";
  return `<aside class="dc-outline"><h2>Outline</h2>
    ${d.kind==="AGREEMENT"?fields+sections:sections+fields}
    <div class="dc-insert">${profiles?button("blocks","Add block"):""}${button("paragraph","Add paragraph")}
      ${d.booking&&!d.signature&&bindings?button("binding","Insert data field"):""}
      ${canAddTable()?button("tables","Insert booking table"):""}
      ${libraryEnabled?button("library","Shared content"):""}
      ${rows.some(r=>r.id!==row?.id)?button("reuse","From another document"):""}
    </div>
    <p class="dc-muted">Drag within a group or use the move buttons. Subsections move with their heading.</p>
  </aside>`;
}
function inspector(){
  if(!editable())return;
  const page=$("dcPage");
  const direct=!variant()&&!customerCopy&&step!=="languages"&&step!=="review"&&step!=="distribution";
  const bind=(element,type,i,key,value)=>{
    if(!element)return;
    const rich=key==="body"&&richSections;
    if(rich&&element.tagName==="P"){
      const block=document.createElement("div");
      block.className="sf-rich-content";block.textContent=element.textContent;
      element.replaceWith(block);element=block;
    }
    element.dataset.live=key;element.dataset.part=type;element.dataset.pos=String(i);
    element.setAttribute("contenteditable",rich?"true":"plaintext-only");
    element.setAttribute("role","textbox");
    element.setAttribute("aria-label",type==="details"?"Document title":(type==="sections"?"Section ":"Field ")+(i+1)+" "+key);
    if(key!=="body"){
      element.textContent=value||"";
      element.dataset.placeholder=key==="label"?"Field label":type==="details"?"Document title":"Section heading";
    }else{
      element.dataset.placeholder="Write here…";
      if(!value&&!element.querySelector("img,table"))element.replaceChildren();
      if(rich){
        element.dataset.dcRich="";
        element.insertAdjacentHTML("beforebegin",window.SkandiRich.toolbar());
      }else element.textContent=value||"";
    }
    if(step===type&&i===activeIndex(type))element.classList.add("dc-selected");
  };
  if(direct){
    if(!row?.revising||!manual(d))bind(page.querySelector(".sf-title,.dc-sheet>article>h2"),"details",0,"title",d.title);
    const headings=sectionNumbers(d.sections);
    page.querySelectorAll(".sf-prose,.dc-prose").forEach((node,i)=>{
      const item=headings[i],heading=node.querySelector(":scope > .sf-heading,:scope > h3");
      if(!item)return;
      if(heading&&item.format!=="heading"&&d.style!=="letter")heading.dataset.prefix=item.number+". ";
      bind(heading,"sections",i,"title",item.title);
      if(item.repeat)return;
      const content=node.querySelector(".sf-rich-content,.sf-instructions,.document-rich-content");
      bind(content,"sections",i,"body",item.body);
    });
    page.querySelectorAll(".sf-cell .sf-label,.dc-boxes>div>b").forEach((node,i)=>{
      const fieldKey=node.closest(".sf-cell")?.dataset.fieldKey;
      if(fieldKey)i=d.fields.findIndex(f=>f.key===fieldKey);
      const f=d.fields[i];if(!f)return;
      if(f.required)node.dataset.required="true";
      bind(node,"fields",i,"label",f.label);
    });
  }
  selectBlock();
}
function selectBlock(){
  const pane=root.querySelector(".dc-panel");
  if(!pane||!editable())return;
  if(step==="fields"||step==="sections"){
    const active=activeIndex(step);
    pane.querySelectorAll("article[data-index]").forEach(node=>node.hidden=Number(node.dataset.index)!==active);
  }
  for(const node of root.querySelectorAll(".dc-item")){
    const selected=step===node.dataset.key&&Number(node.dataset.pos)===activeIndex(step);
    node.setAttribute("aria-pressed",String(selected));
  }
  for(const node of root.querySelectorAll("[data-live]")){
    node.classList.toggle("dc-selected",step===node.dataset.part&&(step==="details"||Number(node.dataset.pos)===activeIndex(step)));
  }
}
function focusBlock(type,i){
  if(!editable()||waiting)return;
  if(type!=="details")position[type]=i;
  if(step!==type){
    step=type;
    root.querySelector(".dc-panel").innerHTML=panel();
    for(const tab of root.querySelectorAll('nav [data-step]'))tab.setAttribute("aria-pressed",String(tab.dataset.step===step));
  }
  selectBlock();
}
function liveInput(el){
  if(!editable()||waiting)return;
  const {live:key,part:type,pos}=el.dataset,i=Number(pos);
  const record=type==="details"?d:d[type][i];
  if(!record||row?.revising&&manual(d)&&type==="details")return;
  const prop=key==="body"&&richSections?root.querySelector('.dc-panel article[data-index="'+i+'"] [data-dc-rich]'):
    root.querySelector('.dc-panel '+(type==="details"?"":'article[data-index="'+i+'"] ')+'[data-prop="'+key+'"]');
  if(key==="body"&&richSections){
    record.bodyHtml=window.SkandiForm.richHtml(el.innerHTML);
    record.body=el.innerText||el.textContent||"";
    if(prop)prop.innerHTML=record.bodyHtml;
  }else{
    record[key]=key==="body"?el.textContent:el.textContent.replace(/[\r\n]+/g," ");
    if(prop)prop.value=record[key];
  }
  $("dcName").textContent=d.title||"Untitled document";
  if(type==="sections"&&key==="title"){
    const link=root.querySelector('.dc-toc a[href="#dc-heading-'+i+'"]');
    if(link)link.textContent=(el.dataset.prefix||"")+(record.title||"Section heading");
  }
  const item=root.querySelector('.dc-item[data-key="'+type+'"][data-pos="'+i+'"] span:last-child');
  if(item)item.textContent=blockName(type,record,i)+(record.when?" · If":"");
  rememberChange(el);
}
root.addEventListener("focusin",e=>{
  const node=e.target.closest("[data-live]");
  if(node)focusBlock(node.dataset.part,Number(node.dataset.pos));
});
root.addEventListener("keydown",e=>{
  if(e.target.dataset.live&&e.target.dataset.live!=="body"&&e.key==="Enter"){e.preventDefault();e.target.blur();}
  if(!editable()||waiting||e.target.closest("dialog")||!(e.ctrlKey||e.metaKey)||e.altKey)return;
  const key=e.key.toLowerCase();
  if(key==="s"){e.preventDefault();if(!saving)root.querySelector('[data-dc="save"]')?.click();}
  if(key==="z"||key==="y"){e.preventDefault();travelHistory(key==="z"&&!e.shiftKey);}
});
function insertBlock(type,item){
  if(!editable()||type==="fields"&&!hasFields(d))return;
  if(d[type].length>=(type==="sections"?150:60))return notice("The document has reached its field or section limit.",true);
  position[type]=d[type].length;
  d[type].push(item);
  syncVariants();viewLanguage="";customerCopy=false;step=type;draw();
  scrollToBlock(type);
}
function scrollToBlock(type){
  const selected=root.querySelector('[data-live][data-part="'+type+'"][data-pos="'+activeIndex(type)+'"]');
  selected?.scrollIntoView?.({block:"nearest"});
  if(!selected||window.innerWidth>790)root.querySelector(".dc-panel article:not([hidden])")?.scrollIntoView?.({block:"nearest"});
}
function moveGroup(type,from,to){
  if(!editable()||from===to||!d[type]?.[from]||!d[type][to])return;
  const group=type==="sections"&&hierarchy(d);
  const data=d[type],depth=data[from].depth||0;
  const end=group?subtreeEnd(data,from):from+1;
  // Only siblings can trade places. Crossing a parent would change the hierarchy.
  if(group&&(depth!==(data[to].depth||0)||data.slice(Math.min(from,to),Math.max(from,to)).some(s=>(s.depth||0)<depth)))
    return notice("Move between sibling headings. Use Indent or Outdent to change the parent.",true);
  const dest=to<from?to:(group?subtreeEnd(data,to):to+1)-(end-from);
  const move=items=>{const moved=items.splice(from,end-from);items.splice(dest,0,...moved);};
  move(data);
  if(type==="sections")for(const t of Object.values(d.translations||{}))move(t.sections);
  position[type]=dest;step=type;viewLanguage="";customerCopy=false;draw();
}
root.addEventListener("dragstart",e=>{
  const node=e.target.closest(".dc-item");
  if(!node||waiting)return;
  drag={type:node.dataset.key,index:Number(node.dataset.pos)};
  e.dataTransfer.setData("text/plain",node.textContent);
  e.dataTransfer.effectAllowed="move";
});
root.addEventListener("dragover",e=>{if(drag&&e.target.closest(".dc-item")?.dataset.key===drag.type)e.preventDefault();});
root.addEventListener("drop",e=>{
  if(!drag)return;
  e.preventDefault();
  const node=e.target.closest(".dc-item");
  if(node?.dataset.key===drag.type&&!waiting)moveGroup(drag.type,drag.index,Number(node.dataset.pos));
  drag=null;
});
root.addEventListener("dragend",()=>{drag=null;});

function condition(s){
  if(!bindings||!d.booking||d.signature)return "";
  const w=s.when||{},compare=["equals","above","below"].includes(w.op);
  const operators={present:"Has a value",missing:"Has no value",equals:"Equals",...(w.source==="total"?{above:"Greater than",below:"Less than"}:{})};
  return `<fieldset class="dc-condition"><legend>Show this section</legend>
    <label>Booking field<select data-when="source">${options({"":"Always show",...sourceNames},w.source||"")}</select></label>
    ${w.source?`<label>Condition<select data-when="op">${options(operators,w.op)}</select></label>
    ${compare?`<label>Compare with<input data-when="value" maxlength="240" value="${esc(w.value)}"></label>`:""}
    <small>Checked when the document is created. Preview shows all sections until you test a booking.</small>`:""}
  </fieldset>`;
}
function canInspect(){
  return distributionEnabled&&!row?.assigned&&row?.status!=="PROCESSING";
}
function distribution(){
  return `<div class="dist-heading"><h2>Distribution</h2><div class="dc-actions">
    ${button("verify-distribution","Check again",dirty||!row?"disabled":"")}
    ${button("go-review","Back to review")}</div></div>
    <div id="dcDistribution" aria-live="polite">${dirty||!row?"Save your draft to check this revision.":"Check this saved revision to see where it can be used."}</div>`;
}
async function loadDistribution(){
  const slot=$("dcDistribution");
  if(!slot||!canInspect()||dirty||!row)return;
  slot.textContent="Checking the saved revision and its destinations…";
  try{
    const {report}=await request("DISTRIBUTION",{id:row.id,updatedAt:row.updatedAt});
    slot.innerHTML=window.SkandiRelease.distribution(report);
  }catch(e){slot.textContent=errors[e.message]||"Could not check distribution. Refresh the document and try again.";}
}
function panel(){
  return ({details,distribution,design:designPanel,languages:languagesPanel,sections:chapters,fields,review})[step]();
}
function openPicker(title,html){
  const dialog=$("dcPicker");
  dialog.innerHTML=`<div class="dc-between"><h2 id="dcPickerTitle">${esc(title)}</h2>${button("cancel-picker","Close")}</div>${html}`;
  if(!dialog.open)dialog.showModal();
}
function bindingPicker(){
  const used=new Set(d.fields.map(f=>f.source));
  openPicker("Insert a booking field",`<p>Values are read from the saved booking and are visible to the customer. Optional values are blank when unavailable.</p>
    <input id="dcFindSource" type="search" placeholder="Find a booking field" aria-label="Find a booking field">
    <div class="dc-choices">${Object.entries(sourceNames).map(([k,v])=>button("add-binding",v+(used.has(k)?" · in use":""),`data-key="${k}" ${used.has(k)?"disabled":""}`)).join("")}</div>`);
}
// One shared dialog for the library, designs and the policy editor.
// Only explicit insertion or replacement changes the open document.
let libraryEnabled=false;
const libraryApi=(action,input={})=>request("SHARED_"+action,input);
function sharedText(s){
  return {title:s?.title||"",bodyHtml:s?.bodyHtml??esc(s?.body||"").replace(/\n/g,"<br>")};
}
function linkedSections(model){
  return model.sections.flatMap((s,i)=>!s.shared?[]:[{...s.shared,index:i,title:s.title,
    copies:{[model.language||"en"]:sharedText(s),...Object.fromEntries(Object.entries(model.translations||{})
      .map(([code,t])=>[code,sharedText(t.sections[i])]))}}]);
}
function applyContent(item,index){
  if(!editable()||!libraryEnabled||saving||waiting)throw Error("CREATOR_BUSY");
  const insert=index==null;
  if(insert&&d.sections.length>=150)throw Error("CREATOR_SHARED_LIMIT");
  const i=insert?d.sections.length:index;
  const from=lang=>{
    const c=item.copies[lang]||{title:"",bodyHtml:""};
    return {...c,body:shared.richPlain(c.bodyHtml)};
  };
  const section=insert?{depth:0,format:"heading"}:d.sections[i];
  Object.assign(section,from(defaultLanguage()),{shared:{id:item.id,revision:item.revision}});
  if(insert)d.sections.push(section);
  for(const [lang,t] of Object.entries(d.translations||{}))t.sections[i]={...t.sections[i],...from(lang)};
  position.sections=i;viewLanguage="";customerCopy=false;step="sections";syncVariants();draw();scrollToBlock("sections");
  notice("Shared text added to this draft. Check translations and review before release.");
}
function sharedLibrary(target=null,selected=null){
  if(!libraryEnabled||pending||saving||$("dcShared"))return;
  clearTimeout(autosaveTimer);
  const dialog=document.createElement("dialog");
  dialog.id="dcShared";dialog.setAttribute("aria-labelledby","scTitle");root.before(dialog);
  const find=s=>dialog.querySelector(s);
  const btn=(action,label,attr="")=>`<button type="button" data-sc="${action}" ${attr}>${esc(label)}</button>`;
  let items=[],categories=[],canCreate=false,more=false,entry=null,usage,offset=0,busy=false,editing=false,query="";
  const leave=()=>!editing||confirm("Discard changes to the shared wording?");
  const close=()=>{
    dialog.close();dialog.remove();
    if(editable()&&!root.hidden)scheduleSave();
  };
  const page=(title,body)=>{
    dialog.innerHTML=`<header><h2 id="scTitle">${esc(title)}</h2>${btn("close","Close")}</header>
      <p role="status" id="scStatus" hidden></p>${body}`;
    dialog.scrollTop=0;
  };
  function status(text,bad=false){
    const node=find("#scStatus");
    node.textContent=text;node.hidden=false;node.classList.toggle("sc-error",bad);
    dialog.scrollTop=0;
  }
  async function task(fn){
    if(busy)return;
    busy=true;dialog.setAttribute("aria-busy","true");
    try{await fn();}
    catch(e){status(errors[e.message]||"Shared content could not be confirmed. Close and reopen the library to check the latest version.",true);}
    finally{busy=false;dialog.removeAttribute("aria-busy");}
  }
  function filter(){
    let shown=0;
    for(const card of dialog.querySelectorAll(".sc-card")){
      card.hidden=!card.textContent.toLowerCase().includes(query.trim().toLowerCase());
      if(!card.hidden)shown++;
    }
    find("#scEmpty").hidden=!!shown;
  }
  function browse(){
    editing=false;
    const links=target?.links||[];
    const cards=items.map(item=>{
      const linked=links.filter(s=>s.id===item.id);
      const old=linked.some(s=>s.revision<item.revision);
      const label=old?"Update available":linked.length?"In this document":"";
      return `<button type="button" class="sc-card" data-sc="get" data-id="${esc(item.id)}">
        <small>${esc(item.category)} · v${item.revision}</small><strong>${esc(item.title)}</strong>
        <span>${item.languages.map(k=>esc(languages[k])).join(" · ")}</span>${label?`<b>${label}</b>`:""}</button>`;
    }).join("");
    page("Shared content",`<p>Approved wording for Document Creator and policies. Each document keeps its saved copy until an author accepts an update.</p>
      <div class="sc-bar"><input type="search" id="scSearch" aria-label="Search shared content" placeholder="Find a title, category or language" value="${esc(query)}">
      ${canCreate?btn("new","New shared text",'class="sc-primary"'):""}</div>
      ${links.length?`<h3>In this document</h3><div class="sc-bar">${links.map(s=>btn("get",s.title+" · v"+s.revision,'data-id="'+esc(s.id)+'"')).join("")}</div>`:""}
      <div class="sc-grid">${cards}</div>
      <p id="scEmpty">${items.length?"No matches in the loaded content.":"No shared content has been approved yet."}</p>
      ${more?btn("more","Load more"):""}`);
    filter();
  }
  async function list(reset=false){
    const result=await libraryApi("LIST",{offset:reset?0:items.length});
    items=reset?result.items:[...items,...result.items];
    more=result.more;categories=result.categories;canCreate=result.canCreate;browse();
  }
  function edit(item){
    editing=true;
    const source=item?.language||target?.language||"en";
    const copies=item?.copies||{};
    page(item?"Revise shared text":"New shared text",`<p>Only include wording suitable for all authorized Document Creator staff. Do not enter booking details or private information.</p>
      <div class="sc-grid"><label>Category<select id="scCategory">${categories.map(c=>`<option ${c===item?.category?"selected":""}>${esc(c)}</option>`).join("")}</select></label>
      <label>Original language<select id="scBase">${options(languages,source)}</select></label></div>
      ${[source,...Object.keys(languages).filter(k=>k!==source)].map(code=>`<details data-lang="${code}" ${code===source?"open":""}>
        <summary>${languages[code]}${copies[code]?" · Included":""}</summary>
        <label>Heading<input type="text" maxlength="200" lang="${code}" value="${esc(copies[code]?.title||"")}"></label>
        <div class="sc-bar">${btn("bold","Bold")}${btn("italic","Italic")}${btn("insertUnorderedList","Bullet list")}</div>
        <div contenteditable="true" class="document-rich-content sc-body" lang="${code}" role="textbox" aria-multiline="true" aria-label="${languages[code]} text">${window.SkandiForm.richHtml(copies[code]?.bodyHtml||"")}</div></details>`).join("")}
      <p>Complete both fields for each included language. Leave both empty to omit a language. Documents already using this text stay unchanged.</p>
      <footer>${btn("back","Cancel")}${btn("approve",item?"Approve new version":"Approve shared text",'class="sc-primary"')}</footer>`);
  }
  async function approve(){
    const copies={};
    for(const group of dialog.querySelectorAll("[data-lang]")){
      const title=group.querySelector("input").value.trim();
      const bodyHtml=window.SkandiForm.richHtml(group.querySelector(".sc-body").innerHTML);
      if(title||shared.richPlain(bodyHtml).trim())copies[group.dataset.lang]={title,bodyHtml};
    }
    if(!confirm("Approve all included languages for use by Document Creator staff? Existing documents will keep their saved wording."))return;
    const result=await libraryApi("APPROVE",{id:entry?.id,updatedAt:entry?.updatedAt,language:find("#scBase").value,
      category:find("#scCategory").value,copies,confirmed:true});
    entry=result.item;editing=false;offset=0;
    await inspectEntry();
    status("Version "+entry.revision+" approved. Review each affected document separately.");
  }
  const display=c=>c?`<div class="sc-copy document-rich-content"><strong>${esc(c.title)}</strong>${window.SkandiForm.richHtml(c.bodyHtml)}</div>`:"<p>No approved text in this language.</p>";
  async function inspectEntry(){
    const r=entry;
    try{usage=await libraryApi("USAGE",{id:r.id,offset});}
    catch(_){usage={documents:[],unavailable:true};}
    const links=target?.links.filter(s=>s.id===r.id)||[];
    const available=target&&r.copies[target.language];
    page(r.copies[r.language].title,`<div class="sc-bar">${btn("back","All shared content")}${r.canEdit?btn("edit","Revise shared text"):""}</div>
      <p>${esc(r.category)} · Approved version ${r.revision} · ${esc(r.updatedAt.slice(0,10))}</p>
      ${Object.entries(r.copies).map(([k,c])=>`<details ${k===(available?target.language:r.language)?"open":""}><summary>${languages[k]}</summary>${display(c)}</details>`).join("")}
      ${target&&!available?`<p>Approve a ${languages[target.language]} edition before inserting it into this document.</p>`:""}
      ${available?btn("insert",links.length?"Insert another copy":"Insert into document",'class="sc-primary"'):""}
      ${links.map((s,i)=>`<h3>${esc(s.title)} · Document copy v${s.revision}</h3>
        ${Object.keys(s.copies).map(k=>`<details ${k===target.language?"open":""}><summary>${languages[k]}</summary>
          <div class="sc-grid"><div><small>In this document</small>${display(s.copies[k])}</div>
          <div><small>Approved v${r.revision}</small>${display(r.copies[k])}</div></div></details>`).join("")}
        <div class="sc-bar">${available?btn("update","Apply version "+r.revision,'data-index="'+i+'" class="sc-primary"'):""}
        ${btn("detach","Keep text and unlink",'data-index="'+i+'"')}</div>`).join("")}
      <h3>Where used</h3>
      ${usage.documents.map((doc,i)=>`<div class="sc-usage"><div><strong>${esc([doc.code,doc.title].filter(Boolean).join(" · "))}</strong>
        <small>${esc(doc.status)} · v${doc.revision}${doc.revision<r.revision?" · Review update":""}</small></div>
        ${!target?btn("open","Open",'data-index="'+i+'"'):""}</div>`).join("")}
      ${usage.restricted?`<p>${usage.restricted} additional private document(s) on this page. Only their authors can review those copies.</p>`:""}
      ${usage.unavailable?`<p role="alert">Could not load affected documents. ${btn("usage","Retry")}</p>`:
        !usage.documents.length&&!usage.restricted?"<p>No linked documents on this page.</p>":""}
      <footer>${offset?btn("prev","Previous"):""}${usage.more?btn("next","Next"):""}</footer>`);
  }
  dialog.addEventListener("cancel",event=>{event.preventDefault();if(!busy&&leave())close();});
  dialog.addEventListener("input",event=>{if(event.target.id==="scSearch"){query=event.target.value;filter();}});
  dialog.addEventListener("paste",event=>{
    if(!event.target.closest(".sc-body"))return;
    event.preventDefault();document.execCommand("insertText",false,event.clipboardData.getData("text/plain"));
  });
  dialog.addEventListener("click",event=>{
    const node=event.target.closest("[data-sc]");
    if(event.target.closest("a"))event.preventDefault();
    if(!node||busy)return;
    const action=node.dataset.sc,index=Number(node.dataset.index);
    if(action==="close"){if(leave())close();return;}
    if(["bold","italic","insertUnorderedList"].includes(action)){
      node.closest("details").querySelector(".sc-body").focus();document.execCommand(action);return;
    }
    task(async()=>{
      if(action==="back"&&leave())return list(true);
      if(action==="more")return list();
      if(action==="usage")return inspectEntry();
      if(action==="new"){entry=null;return edit(null);}
      if(action==="edit")return edit(entry);
      if(action==="approve")return approve();
      if(action==="get"){
        entry=(await libraryApi("GET",{id:node.dataset.id})).item;offset=0;return inspectEntry();
      }
      if(action==="next"||action==="prev"){offset+=action==="next"?100:-100;return inspectEntry();}
      if(action==="open"){
        const doc=usage.documents[index];
        if(doc.kind==="POLICY"){close();return policies(false,doc.id);}
        const saved=(await request("OPEN",{id:doc.id})).row;
        close();select(saved);navigate("sections");return;
      }
      if(["insert","update","detach"].includes(action)&&target){
        const link=target.links.filter(s=>s.id===entry.id)[index];
        if(action==="update"&&!confirm("Replace this section and its translations with the approved wording? Local edits will be replaced. Missing languages will need translation."))return;
        if(action==="detach")target.detach(link.index);
        else target.apply(entry,action==="insert"?null:link.index);
        close();
      }
    });
  });
  page("Shared content","<p>Loading approved wording…</p>");dialog.showModal();
  task(async()=>{
    await list(true);
    if(selected){entry=(await libraryApi("GET",{id:selected})).item;await inspectEntry();}
  });
}
function openLibrary(id){
  sharedLibrary(editable()?{language:defaultLanguage(),links:linkedSections(d),apply:applyContent,
    detach:i=>{delete d.sections[i].shared;draw();}}:null,id);
}


function reusePicker(){
  openPicker("Reuse saved content",`<p>Choose one of your own documents to copy its page design, a section or a field. The original stays unchanged.</p>
    <div class="dc-choices">${rows.filter(r=>r.id!==row?.id&&["DRAFT","PUBLISHED","STAGED"].includes(r.status)).map(r=>button("reuse-open",[r.code,r.title].filter(Boolean).join(" · "),`data-id="${esc(r.id)}"`)).join("")||"<p>No other eligible documents.</p>"}</div>`);
}
// A page layout carries no content, recipients, workflow, distribution or document IDs.
function copyableLayout(){
  if(!editions||!reuse)return null;
  const style=reuse.style||(window.SkandiForm.applies(reuse)?"form":"sections");
  if(style==="record"&&d.booking)return null;
  const layout={style,profile:profiles?reuse.profile:undefined,brand:reuse.brand||"travels",issuerDetails:structuredClone(reuse.issuerDetails||{})};
  if(letterheaded(d)||profiles){
    layout.footerStyle=reuse.footerStyle||"standard";
    layout.footerText=reuse.footerText||"";
    layout.contact=reuse.contact||"";
  }
  if(hierarchy(d)&&hierarchy(reuse))layout.toc=!!reuse.toc;
  return layout;
}
function choicesForReuse(){
  const compatible=!!reuse.booking===!!d.booking&&(reuse.language||"en")===defaultLanguage();
  const sections=compatible?reuse.sections.map((s,i)=>s.repeat&&!canAddTable()||s.when&&(!bindings||d.signature)?"":button("reuse-block",blockName("sections",s,i),`data-key="sections" data-pos="${i}"`)).join(""):"";
  const fields=compatible&&hasFields(d)?reuse.fields.map((f,i)=>{
    if(f.source&&(!d.booking||d.signature||!Object.hasOwn(sourceNames,f.source)))return "";
    if(f.audience==="customer"&&(!d.booking||d.kind!=="FORM"))return "";
    return button("reuse-block",f.label||"Field "+(i+1),`data-key="fields" data-pos="${i}"`);
  }).join(""):"";
  const layout=copyableLayout();
  openPicker(reuse.title,`${layout?`<h3>Page design</h3><p>${esc(brandChoices[layout.brand])} · ${esc(layout.style)} · ${esc(layout.issuerDetails.region==="US"?"Letter":"A4")}</p>
      ${button("reuse-design","Apply layout, branding and issuer")}`:""}
    <h3>Content</h3><p>${compatible?"Choose a block to copy. Review its label, translations and any required fields.":"Choose a document with the same audience and original language for content."}</p>
    ${sections?`<h3>Sections</h3><div class="dc-choices">${sections}</div>`:""}
    ${fields?`<h3>Fields</h3><div class="dc-choices">${fields}</div>`:""}
    ${compatible&&!sections&&!fields?"<p>No compatible blocks.</p>":""}${button("reuse","Back to documents")}`);
}
function copyBlock(source,type,i){
  const item=structuredClone(source[type][i]),original=item?.key;
  if(!item||!!source.booking!==!!d.booking)return;
  if(d[type].length>=(type==="sections"?150:60))return notice("The document has reached its block limit.",true);
  if(type==="fields"){
    item.key=field("").key;
    if(source!==d&&item.afterSection?.startsWith("ref-"))delete item.afterSection;
    if(d.fields.some(f=>f.label===item.label))item.label=(item.label+" copy").slice(0,120);
  }else {item.depth=0;delete item.reviewId;delete item.anchor;}
  // Language copies follow the source block, never its position in the target.
  const base=source.language||"en";
  if(base!==defaultLanguage())return notice("Choose a document with the same original language.",true);
  const copies={};
  for(const lang of Object.keys(d.translations||{})){
    const t=source.translations?.[lang];
    copies[lang]=structuredClone((type==="fields"?t?.fields?.[original]:t?.sections?.[i])||{});
  }
  d[type].push(item);
  for(const [lang,translation] of Object.entries(d.translations||{})){
    if(type==="fields")translation.fields[item.key]=copies[lang];
    else translation.sections.push(copies[lang]);
  }
  position[type]=d[type].length-1;
  reuse=null;step=type;customerCopy=false;viewLanguage="";syncVariants();draw();scrollToBlock(type);
}
// Examples live only in the test dialog. Never put sample values into d,
// draft snapshots, translation state or autosave requests.
function testSources(){
  const map=new Map();
  for(const {repeat:r} of d.sections){
    if(!r||!tableSources?.[r.source])continue;
    if(!map.has(r.source))map.set(r.source,new Set());
    for(const k of r.columns)map.get(r.source).add(k);
  }
  return map;
}
function exampleRow(key,columns){
  const t=tableSources[key],language=viewLanguage||defaultLanguage();
  return `<div class="dc-example"><div class="dc-sample">${[...columns].map(col=>
    `<label>${esc(t.columns[col][language])}<input data-example-cell="${esc(col)}" maxlength="120" autocomplete="off"></label>`).join("")}</div>
    ${button("remove-example","Remove row","","dc-link")}</div>`;
}
function exampleTables(){
  return [...testSources()].map(([key,columns])=>`<fieldset class="dc-examples" data-examples="${esc(key)}">
    <legend>${esc(tableSources[key].title[viewLanguage||defaultLanguage()])}</legend>
    <div class="dc-example-rows">${exampleRow(key,columns)}</div>
    ${button("add-example","Add example row",`data-key="${esc(key)}"`)}</fieldset>`).join("");
}
function exampleValues(){
  return Object.fromEntries([...$("dcPicker").querySelectorAll("[data-examples]")].map(group=>[
    group.dataset.examples,[...group.querySelectorAll(".dc-example")].map(row=>
      Object.fromEntries([...row.querySelectorAll("[data-example-cell]")].map(el=>[el.dataset.exampleCell,el.value.trim()]))
    ).filter(row=>Object.values(row).some(Boolean))
  ]));
}
function testPicker(){
  const seen=new Set(d.fields.map(f=>f.source).filter(Boolean));
  for(const s of d.sections)if(s.when)seen.add(s.when.source);
  openPicker("Test a booking",`<p>Use example values only. Leave a field blank to test missing information. Missing required values can prevent delivery. These values appear only in this preview.</p>
    <div class="dc-sample">${[...seen].map(key=>`<label>${esc(sourceNames[key])}<input type="text" data-sample="${esc(key)}" maxlength="240" autocomplete="off"></label>`).join("")}</div>
    ${exampleTables()}${button("test-pdf","Preview test PDF","","dc-primary")}`);
}

function tabs(){return {details:"Details",...(editions?{design:"Design"}:{}),sections:d.kind==="AGREEMENT"?"Terms":"Sections",...(hasFields(d)?{fields:"Fields"}:{}),...(editions?{languages:"Languages"}:{}),review:"Review",...(canInspect()?{distribution:"Distribution"}:{})};}
let hideOutline=false,hideEditor=false;
function panelControls(){
  return `<div class="dc-layout" role="group" aria-label="Workspace layout">
    ${button("toggle-outline","Outline",`aria-pressed="${!hideOutline}"`)}
    ${button("toggle-editor","Properties",`aria-pressed="${!hideEditor}"`)}
    ${button("focus",hideOutline&&hideEditor?"Exit focus":"Focus",`aria-pressed="${hideOutline&&hideEditor}"`)}
    ${button("go-review","Review")}
  </div>`;
}
function setPanels(left,right){
  hideOutline=left;hideEditor=right;
  const grid=root.querySelector(".dc-studio");
  if(!grid)return;
  grid.classList.toggle("dc-no-outline",left);
  grid.classList.toggle("dc-no-editor",right);
  const control=action=>root.querySelector(`[data-dc="${action}"]`);
  control("toggle-outline").setAttribute("aria-pressed",String(!left));
  control("toggle-editor").setAttribute("aria-pressed",String(!right));
  const focus=control("focus");
  focus.textContent=left&&right?"Exit focus":"Focus";
  focus.setAttribute("aria-pressed",String(left&&right));
}
root.addEventListener("keydown",e=>{
  if(e.key==="Escape"&&hideEditor&&hideOutline&&!e.target.closest("dialog"))setPanels(false,false);
});
function editor(){
  const locked=row&&row.status!=="DRAFT";
  const inspecting=canInspect()&&step==="distribution";
  if(locked&&!inspecting)step="review";
  const menu=locked?(canInspect()?{review:"Review",distribution:"Distribution"}:{}):tabs();
  return `<div class="dc-head"><div><small>${esc(kinds[d.kind].toUpperCase())} &nbsp; / &nbsp; <span id="dcState">${dirty?"Unsaved changes":esc(labels[row?.status])}</span></small>
    <h1 id="dcName">${esc(d.title||"New "+kinds[d.kind].toLowerCase())}</h1></div><div class="dc-actions">${button("home","All documents")}
    ${releaseWorkflow&&row&&step!=="review"?button("history","Version history"):""}
    ${translationCenter?button("translations","Translation Center"):""}
    ${locked?"":button("undo","Undo",'title="Undo (Ctrl/Command Z)"')+button("redo","Redo",'title="Redo (Ctrl/Command Shift Z)"')+button("save","Save draft","","dc-primary")}</div></div>
    ${locked||inspecting?"":panelControls()}
    <dialog id="dcPicker" aria-labelledby="dcPickerTitle"></dialog>
    <div class="dc-work ${inspecting?"dc-distributing":locked?"":`dc-studio${hideOutline?" dc-no-outline":""}${hideEditor?" dc-no-editor":""}`}">${locked||inspecting?"":outline()}<div class="dc-edit">${!Object.keys(menu).length?"":`<nav>${Object.entries(menu).map(([id,label])=>button("tab",label,`data-step="${id}" aria-pressed="${id===step}"`)).join("")}</nav>`}
      ${locked||inspecting?"":button("canvas","Back to canvas","","dc-jump")}<div class="dc-panel">${panel()}</div></div>
    <aside class="dc-preview"><div class="dc-between">${Object.keys(d.translations||{}).length?languageMenu():(locked?"<strong>Preview</strong>":"<strong>Document canvas</strong>")}${!locked&&d.booking&&bindings&&actualPreview&&!d.signature?button("test","Test booking"):""}${actualPreview?button("actual-pdf","Actual PDF preview"): ""}${d.booking?button("copy",customerCopy?"Show staff copy":"Show customer copy"):""}${locked?"":button("properties","Properties","","dc-jump")}</div>
    ${richSections&&window.SkandiPages?`<div class="dc-canvas-tools">${window.SkandiRich.toolbar()}</div>`:""}<p class="dc-hint">${locked||variant()||customerCopy||step==="review"||step==="languages"||inspecting?"Read-only preview.":"Edit text on the page. Select a block to adjust its properties."} Use Actual PDF preview to check the final print layout.${!locked&&bindings?(row?" Changes autosave.":" Save once to enable autosave."):""}</p><div id="dcPage">${sheet()}</div></aside></div>`;
}
function draw(){
  window.SkandiPages?.clear();
  const pageTop=root.querySelector(".dc-preview")?.scrollTop||0;
  const outlineLeft=root.querySelector(".dc-outline")?.scrollLeft||0;
  const outlineTop=root.querySelector(".dc-outline")?.scrollTop||0;
  const html=d?editor():landing();
  root.innerHTML=`<div id="dcNotice" role="status" aria-live="polite" hidden></div>${html}`;
  if(d&&step==="distribution"){rememberChange();return;}
  if(d){
    renderSheet();inspector();window.SkandiPages?.mount($("dcPage"),previewDesign());rememberChange();
    root.querySelector(".dc-preview").scrollTop=pageTop;
    const nav=root.querySelector(".dc-outline");
    if(nav){nav.scrollTop=outlineTop;nav.scrollLeft=outlineLeft;}
  }
}
function update(target=document.activeElement){
  rememberChange(target);
  $("dcName").textContent=d.title||"New "+kinds[d.kind].toLowerCase();
  const oldScroll=$("dcPage").querySelector(".dc-viewport")?.scrollLeft;
  $("dcPage").innerHTML=sheet();renderSheet();inspector();window.SkandiPages?.mount($("dcPage"),previewDesign());
  if(oldScroll)$("dcPage").querySelector(".dc-viewport").scrollLeft=oldScroll;
  const nav=root.querySelector(".dc-outline");
  if(nav){
    const top=nav.scrollTop,left=nav.scrollLeft;nav.outerHTML=outline();
    const next=root.querySelector(".dc-outline");next.scrollTop=top;next.scrollLeft=left;
  }
}
function navigate(target){
  const switching=!!root.querySelector(".dc-work");
  step=target;draw();
  if(target==="distribution")scrollHome();
  else if(switching&&window.innerWidth<=790)root.querySelector(".dc-edit")?.scrollIntoView?.({block:"start"});
  else scrollHome();
}
function select(saved){
  if(saved.id&&rows.some(r=>r.parentId===saved.id&&["PUBLISHED","WITHDRAWN","SUPERSEDED"].includes(r.status)))saved.status="SUPERSEDED";
  if(saved.id!==row?.id)resetWorkspace();
  savePaused=false;
  baseline=JSON.stringify(saved.design);
  previous=baseline;
  row=saved;d=structuredClone(saved.design);if(!variant()||!editable()&&variant()?.hold)viewLanguage="";dirty=false;customerCopy=false;
  if(saved.status==="DRAFT"&&letterheaded(d)&&!d.brand){
    Object.assign(d,{brand:"travels",footerStyle:"standard",toc:hierarchy(d)&&d.toc!==false});dirty=true;
  }
  if(saved.assigned)inboxRows=[saved,...inboxRows.filter(x=>x.id!==saved.id)];
  else rows=[saved,...rows.filter(x=>x.id!==saved.id)];
}
async function load(){
  state="checking";listWarning="";
  draw();notice("Loading templates and saved documents…");
  try{
    const result=await request("LIST");
    if(!result.caps||!Array.isArray(result.rows)||!Array.isArray(result.categories))throw Error("CREATOR_UNCONFIRMED");
    libraryEnabled=!!(result.sharedContent&&result.translationCenter&&result.richSections&&result.editions);
    state="online";caps=result.caps;rows=result.rows;categories=result.categories;
    releaseWorkflow=!!(result.releaseWorkflow&&window.SkandiRelease);
    releaseChecks=releaseWorkflow&&result.releaseChecks===true;
    distributionEnabled=releaseChecks&&result.distribution===true&&!!window.SkandiRelease.distribution;
    revisionManagement=releaseWorkflow&&result.revisionManagement===true;
    inboxRows=releaseWorkflow?result.inbox||[]:[];reviewActor=result.reviewActor||"";
    if(result.inboxUnavailable)listWarning+=" Review assignments are unavailable. Refresh to retry.";
    editions=result.editions===true;
    layoutTools=!!(result.layoutTools&&window.SkandiRich);
    tableSources=result.bookingSources&&result.editions&&result.richSections&&result.bookingTables||null;
    profiles=layoutTools&&editions&&result.richSections&&result.designProfiles&&window.SkandiRich.openBlocks?result.designProfiles:null;
    translationCenter=!!(result.translationCenter&&editions&&window.SkandiTranslations&&window.SkandiRich);
    bindings=!!result.bookingSources;
    sourceNames=bindings?result.bookingSources:baseSources;
    formHeadings=result.formHeadings===true;manualLetterhead=result.manualLetterhead===true;richSections=result.richSections===true&&!!window.SkandiRich;actualPreview=result.actualPreview===true&&!!window.SkandiRich;
    if(!formHeadings)listWarning="The Wix backend is an earlier version. Update the Document Creator runtime to save form headings and answer spacing.";
    if(result.draftsUnavailable)listWarning+=" Saved documents could not be loaded. Refresh before starting a second copy.";
    if(result.categoriesUnavailable)listWarning+=" DocuNet categories are unavailable. Refresh to load them before publication.";
  }catch(err){
    state="offline";libraryEnabled=false;profiles=null;tableSources=null;caps={};rows=[];categories=[];
    listWarning=err.message==="TIMEOUT"?"The Wix controller did not answer the Document Creator request.":errors[err.message]||"The authoring service did not confirm access.";
  }
  if(!root.hidden)draw();
}
function pdfLink(file){
  if(!file?.base64||!file.base64.startsWith("JVBER"))throw Error("CREATOR_UNCONFIRMED");
  const url=URL.createObjectURL(new Blob([Uint8Array.from(atob(file.base64),c=>c.charCodeAt(0))],{type:"application/pdf"}));
  const link=document.createElement("a");
  link.download="preview-"+file.fileName;link.href=url;link.textContent="Download PDF preview";
  root.querySelector(".dc-panel").append(link);link.click();
  setTimeout(()=>{URL.revokeObjectURL(url);link.remove();},90000);
}
async function importFile(file){
  if(!file)return;
  const result=await shared.extractFile(file);
  if(result.source.length>200000)return "This source is too long. Import it in chapters.";
  const a=shared.analyzeDocument(result.source,file.name,result.hints||[]);
  const plain=html=>shared.richPlain(String(html||"").replace(/<br\s*\/?>|<\/(?:p|li|div|tr)>/gi,"\n").replace(/<\/(?:td|th)>/gi,"  ")).trim();
  const added=shared.flatten(a.sections).map(({s,depth})=>({title:s.title,body:plain(s.bodyHtml),...(richSections?{bodyHtml:window.SkandiForm.richHtml(s.bodyHtml)}:{}),...(hierarchy(d)?{depth:Math.min(11,depth)}:{})}));
  const intro=plain(a.introductionHtml);
  if(intro)added.unshift({title:"Introduction",body:intro,...(richSections?{bodyHtml:window.SkandiForm.richHtml(a.introductionHtml)}:{})});
  if(!added.length)added.push({title:"Source text",body:result.source});
  const before=d.sections.filter(s=>s.title.trim()||s.body.trim());
  if(before.length&&before.every(s=>!s.body.trim())&&window.confirm("Replace the empty section headings with imported headings? Cancel keeps both."))before.length=0;
  if(before.length+added.length>150)return "Too many sections. Split the source into smaller documents.";
  for(const t of Object.values(d.translations||{}))t.sections=before.map(s=>t.sections[d.sections.indexOf(s)]);
  d.sections=[...before,...added];repairDepth();syncVariants();dirty=true;draw();
  return `${added.length} sections imported for review. Check headings, tables and extracted text before saving. ${(result.warnings||[]).join(" ")}`;
}
root.addEventListener("input",e=>{
  const el=e.target;

  if(el.id==="dcFindSource"){
    for(const b of root.querySelectorAll('[data-dc="add-binding"]'))b.hidden=!b.textContent.toLowerCase().includes(el.value.trim().toLowerCase());
    return;
  }
  if(el.dataset.live){liveInput(el);return;}
  if(el.hasAttribute("data-placement")&&profiles&&editable()&&!waiting){
    const field=d.fields[Number(el.closest("[data-index]").dataset.index)];
    if(!el.value)delete field.afterSection;
    else if(["start","end"].includes(el.value))field.afterSection=el.value;
    else{
      const section=d.sections[Number(el.value.slice("section-".length))];
      if(!section||section.when||section.repeat)return;
      field.afterSection=(section.anchor??="ref-"+crypto.randomUUID());
    }
    syncVariants();draw();scrollToBlock("fields");return;
  }
  if((el.dataset.column||el.hasAttribute("data-require-rows"))&&editable()&&!waiting&&canAddTable()){
    const r=d.sections[Number(el.closest("[data-index]").dataset.index)]?.repeat;
    if(!r)return;
    const key=el.dataset.column;
    if(!key)r.required=el.checked;
    else if(el.checked&&r.columns.length<6&&Object.hasOwn(tableSources[r.source].columns,key)&&!r.columns.includes(key))r.columns.push(key);
    else if(!el.checked&&r.columns.length>1)r.columns=r.columns.filter(k=>k!==key);
    return refreshTable(el,key);
  }
  if(el.dataset.when&&editable()&&!waiting){
    const item=d.sections[Number(el.closest("[data-index]").dataset.index)];
    const k=el.dataset.when;
    if(k==="source"){
      if(el.value&&item.anchor&&d.fields.some(f=>f.afterSection===item.anchor)){
        el.value="";return notice("Move the attached fields to a different position before making this section conditional.",true);
      }
      if(el.value)item.when={source:el.value,op:"present",value:""};
      else delete item.when;
    }else if(k==="op")Object.assign(item.when,{op:el.value,value:""});
    else item.when.value=el.value;
    if(k==="value")update(el);else draw();
    return;
  }

  if(Object.hasOwn(filterKeys,el.id)){
    filters[filterKeys[el.id]]=el.value;$("dcRows").innerHTML=listRows();return;
  }
  if(el.id==="dcFindTemplate"){
    const words=el.value.trim().toLowerCase().split(/\s+/);
    for(const card of root.querySelectorAll(".dc-card"))card.hidden=!words.every(word=>card.textContent.toLowerCase().includes(word));
    $("dcNoTemplate").hidden=!!root.querySelector(".dc-card:not([hidden])");return;
  }
  if(el.matches("[data-dc-rich]")&&d&&step==="sections"&&!waiting){
    const record=d.sections[Number(el.closest("[data-index]").dataset.index)];
    record.bodyHtml=window.SkandiForm.richHtml(el.innerHTML);record.body=el.innerText||el.textContent||"";update();return;
  }
  if(el.dataset.copy&&variant()&&!waiting){
    const keys=el.dataset.copy.split("/"),key=keys.pop();
    const target=keys.reduce((v,k)=>v[k],variant());
    if(key==="body")delete target.bodyHtml;
    target[key]=key==="options"?el.value.split("\n"):el.value;
    update();return;
  }
  const key=el.dataset.prop;if(!d||!key||waiting)return;
  const parent=el.closest("[data-index]");
  const record=step==="design"&&!["style","brand","footerStyle"].includes(key)?(d.issuerDetails??={}):parent?d[step][Number(parent.dataset.index)]:d;
  let value=el.type==="checkbox"?el.checked:el.value;
  if(key==="options")value=value.split("\n");
  if(["markets","audiences","services"].includes(key))value=value.split(",").map(x=>x.trim().toUpperCase()).filter(Boolean);
  if(key==="width"||key==="maxLength")value=Number(value);
  if(key==="signature"&&value&&(d.fields.some(f=>f.source)||d.sections.some(s=>s.when||s.repeat))){
    el.checked=false;notice("Remove booking values, tables and conditional sections before requesting a member signature. Only answers entered by the member can be signed.",true);return;
  }
  if(key==="footerStyle")d.brand||="travels";
  if(key==="fontSize"){
    if(value)record.fontSize=Number(value);
    else delete record.fontSize;
  }else if(key==="origin"){
    record.source=Object.hasOwn(sourceNames,value)?value:"";
    record.audience=value==="customer"?"customer":"staff";
    if(record.source){record.type="string";record.box="standard";}
  }else if(key==="booking"){
    if(value==="false"&&d.sections.some(s=>s.when||s.repeat)){
      el.value="true";notice("Remove booking tables and conditions before switching to a staff form.",true);return;
    }
    d.booking=value==="true";
    if(!d.booking){d.signature=false;customerCopy=false;d.fields.forEach(f=>{f.audience="staff";f.source="";});}
  }else {record[key]=value;if(key==="type"&&value!=="string")record.box="standard";}
  update();
  if(key==="language")viewLanguage="";
  if(key==="format"){if(value!=="paragraph")delete record.standalone;syncVariants();}
  if(["type","origin","booking","signature","style","language","region","format"].includes(key))draw();
});
root.addEventListener("change",e=>{
  if(e.target.dataset.lang&&!waiting){
    const code=e.target.value;
    if(!Object.hasOwn(languages,code))return;
    if(e.target.dataset.lang==="add"){
      d.translations??={};
      d.translations[code]={title:"",header:{},sections:[],fields:{}};
      syncVariants();dirty=true;
    }
    viewLanguage=code;draw();return;
  }
  if(e.target.id==="dcFile")run("Reading document…",()=>importFile(e.target.files?.[0]));
});
window.addEventListener("beforeunload",e=>{if(dirty||waiting&&d){e.preventDefault();e.returnValue="";}});
root.addEventListener("click",e=>{
  const btn=e.target.closest("[data-dc]");if(!btn)return;
  if(waiting&&!(state==="checking"&&["policies","start"].includes(btn.dataset.dc)))return;
  const {dc:action,key,id}=btn.dataset;
  if(saving&&["check-release","reload-release","recover","translations","save","actual-pdf","pdf","home","test","test-pdf","publish","stage","reuse-open","import","duplicate"].includes(action)){
    notice("A private draft save is in progress. Try again in a moment.");return;
  }

  if(action==="library"){
    if(saving||pending)return notice("Wait for the current request to finish.");
    return openLibrary(id);
  }
  if(action==="history"&&row&&releaseWorkflow){
    if(dirty)return notice("Save this draft before comparing versions.",true);
    const identity={id:row.id,updatedAt:row.updatedAt,assigned:row.assigned===true};
    const fetchVersion=versionId=>request("HISTORY",{...identity,versionId});
    return run("Loading version history…",async()=>{
      const result=await fetchVersion();
      const restore=revisionManagement&&row.status==="PUBLISHED"&&!row.assigned?async(versionId,comment)=>{
        let res;
        try{res=await request("RESTORE",{...identity,versionId,comment,confirmed:true});}
        catch(error){throw Error(errors[error.message]||unknown);}
        if(!res.row?.revising||res.row.status!=="DRAFT")throw Error(unknown);
        select(res.row);navigate("details");
        notice("Earlier wording restored to a new draft. Check dates and translations before review.");
      }:null;
      window.SkandiRelease.creatorHistory(row,result,fetchVersion,restore);
    });
  }
  if(action==="workflow"&&row&&releaseWorkflow&&!dirty)return reviewAction(key);
  if(action==="profiles"&&profiles&&editable())return profilePicker();
  if(action==="profile"&&profiles&&Object.hasOwn(profiles,key)&&editable()){
    const p=profiles[key];
    $("dcPicker").close();
    if(d.style==="record"&&!window.confirm("This changes the confidential record layout. Apply this design?"))return;
    d.profile=key;d.style=p.style;d.brand||="travels";d.footerStyle=p.footerStyle;
    d.issuerDetails={...d.issuerDetails,fontSize:p.fontSize};
    if(hierarchy(d))d.toc=!!p.toc;
    draw();return;
  }
  if(action==="blocks"&&profiles&&editable())return window.SkandiRich.openBlocks(html=>{
    const el=document.createElement("div");el.innerHTML=html;
    insertBlock("sections",{title:"",body:el.textContent,bodyHtml:html,format:"paragraph",standalone:true,depth:0});
  });
  if(action==="translations")return openTranslations();
  if(action==="undo"||action==="redo")return travelHistory(action==="undo");
  if(action==="toggle-editor")return setPanels(hideOutline,!hideEditor);
  if(action==="toggle-outline")return setPanels(!hideOutline,hideEditor);
  if(action==="focus")return setPanels(!(hideOutline&&hideEditor),!(hideOutline&&hideEditor));
  if(action==="go-review"){hideEditor=false;return navigate("review");}
  if(action==="properties"){
    setPanels(hideOutline,false);
    root.querySelector(".dc-edit")?.scrollIntoView?.({block:"start"});return;
  }
  if(action==="locate"){
    viewLanguage="";customerCopy=false;
    hideEditor=false;step=key;position[key]=Number(btn.dataset.pos);draw();scrollToBlock(key);return;
  }
  if(action==="insert"||action==="paragraph"){
    const type=action==="paragraph"?"sections":key;
    return insertBlock(type,type==="fields"?field("",d.fields.at(-1)?.group||"Details"):{title:"",body:"",depth:0,...(action==="paragraph"?{format:"paragraph"}:{})});
  }
  if(action==="tables"&&editable()&&canAddTable())return tablePicker();
  if(action==="add-table"&&editable()&&canAddTable()&&Object.hasOwn(tableSources,key)){
    const table=tableSources[key];$("dcPicker").close();
    return insertBlock("sections",{title:table.title[defaultLanguage()],body:"",format:"heading",
      repeat:{source:key,columns:[...table.defaults],required:false}});
  }
  if(action==="move-column"&&editable()&&canAddTable()){
    const columns=d.sections[Number(btn.closest("[data-index]").dataset.index)].repeat.columns;
    const from=columns.indexOf(key),to=from+Number(btn.dataset.by);
    if(from>=0&&to>=0&&to<columns.length)[columns[from],columns[to]]=[columns[to],columns[from]];
    return refreshTable(btn,key);
  }
  if(action==="binding")return bindingPicker();
  if(action==="cancel-picker"){$("dcPicker").close();reuse=null;return;}
  if(action==="test")return testPicker();
  if(action==="add-example"||action==="remove-example"){
    const host=btn.closest("[data-examples]"),items=host.querySelector(".dc-example-rows");
    const add=host.querySelector('[data-dc="add-example"]');
    if(action==="remove-example")btn.closest(".dc-example").remove();
    else if(items.childElementCount<12){
      items.insertAdjacentHTML("beforeend",exampleRow(key,testSources().get(key)));
      items.lastElementChild.querySelector("input").focus();
    }
    add.disabled=items.childElementCount>=12;
    return;
  }
  if(action==="test-pdf"){
    const sampleRows=exampleValues();
    const sample=Object.fromEntries([...root.querySelectorAll("[data-sample]")].map(x=>[x.dataset.sample,x.value]));
    $("dcPicker").close();
    return run("Generating test copy…",async()=>{
      const {file}=await request("DRAFT_PDF",{id:row?.id,updatedAt:row?.updatedAt,design:d,language:viewLanguage||defaultLanguage(),customerCopy:true,sample,...(Object.keys(sampleRows).length?{sampleRows}:{})});
      await window.SkandiRich.showPdf(file);
      return "Test PDF only. No document was issued or sent.";
    });
  }
  if(action==="add-binding"&&Object.hasOwn(sourceNames,key)){
    $("dcPicker").close();
    const group=["carrier","flight","origin","destination","departure","arrival","airReference"].includes(key)?"Flight":
      ["hotel","room","hotelReference","checkIn","checkOut"].includes(key)?"Accommodation":
      ["car","carReference","pickup","dropoff"].includes(key)?"Car rental":key==="transfer"?"Transfer":"Booking";
    return insertBlock("fields",field(sourceNames[key],group,6,"string","staff",false,key));
  }
  if(action==="reuse")return reusePicker();
  if(action==="reuse-design"&&reuse&&editions){
    const layout=copyableLayout();
    if(!layout)return;
    $("dcPicker").close();
    Object.assign(d,layout);
    reuse=null;viewLanguage="";customerCopy=false;step="design";draw();
    notice("Layout applied. Check the issuer and contact details before publishing.");
    return;
  }
  if(action==="reuse-open"){
    $("dcPicker").close();
    return run("Loading the selected document…",async()=>{
      reuse=(await request("OPEN",{id})).row.design;
      choicesForReuse();
    });
  }
  if(action==="reuse-block"&&reuse){
    $("dcPicker").close();return copyBlock(reuse,key,Number(btn.dataset.pos));
  }
  if(action==="clone-block")return copyBlock(d,step,Number(btn.closest("[data-index]").dataset.index));

  if(action==="reconnect"){window.location.reload();return;}
  if(action==="policies")return policies(false);
  if(action==="open-policy")return policies(false,id);
  if(action==="filter"){
    filters.status=key;
    for(const b of root.querySelectorAll('[data-dc="filter"]'))b.setAttribute("aria-pressed",String(b===btn));
    $("dcRows").innerHTML=listRows();return;
  }
  if(action==="canvas"){
    root.querySelector(".dc-preview")?.scrollIntoView?.({block:"start"});return;
  }
  if(action==="reset-filters"){Object.assign(filters,defaultFilters);draw();$("dcSearch")?.focus();return;}
  if(action==="templates"){
    const picker=$("dcStart");
    $("dcFindTemplate").value="";
    $("dcNoTemplate").hidden=true;
    for(const card of picker.querySelectorAll(".dc-card"))card.hidden=false;
    picker.showModal();$("dcFindTemplate").focus();return;
  }
  if(action==="close-templates"){$("dcStart").close();return;}
  if(action==="start"){
    if($("dcStart")?.open)$("dcStart").close();
    if(key==="policy")return policies(true);
    resetWorkspace();viewLanguage="";d=starter(key);dirty=true;customerCopy=false;return navigate("details");
  }
  if(action==="home"){if(leave()){draw();scrollHome();}return;}
  if(action==="refresh"){shared.refreshPolicies?.();return run("Loading documents…",load);}
  if(action==="language"){viewLanguage=key;draw();return;}
  if(action==="drop-language"&&variant()&&window.confirm("Remove this edition from the draft?")){
    delete d.translations[viewLanguage];viewLanguage="";dirty=true;draw();return;
  }
  if(action==="verify-distribution"||action==="tab"&&btn.dataset.step==="distribution"){
    if(!canInspect())return;
    if(saving)return notice("Wait for the draft save to finish.");
    if(action==="tab")navigate("distribution");
    if(!dirty&&row)return run("Checking distribution…",loadDistribution);
    return;
  }
  if(action==="tab"){
    if(btn.dataset.pos!==undefined)position[btn.dataset.step]=Number(btn.dataset.pos);
    if(!["review","languages"].includes(btn.dataset.step))viewLanguage="";
    return navigate(btn.dataset.step);
  }
  if(action==="next"){const keys=Object.keys(tabs());return navigate(keys[keys.indexOf(step)+1]);}
  if(action==="duplicate"){
    if(!row||dirty)return;
    viewLanguage="";
    d={...structuredClone(d),code:"",title:("Copy of "+d.title).slice(0,200),revision:"1.0",effectiveDate:""};
    resetWorkspace();row=null;dirty=true;customerCopy=false;navigate("details");
    notice("Enter a new code for this copy. The original document stays unchanged.");return;
  }
  if(action==="copy"){customerCopy=!customerCopy;draw();return;}
  if(action==="import")return $("dcFile").click();
  if(["add","up","down","remove","indent","outdent","child"].includes(action)){
    const data=d[step],previous=data.slice(),i=Number(btn.closest("[data-index]")?.dataset.index);
    if(action==="add")position[step]=data.length;
    if(action==="remove"&&step==="sections"&&data[i].anchor&&d.fields.some(f=>f.afterSection===data[i].anchor))
      return notice("Move the attached fields to another position before deleting this section.",true);
    if(action==="remove")position[step]=Math.max(0,i-1);
    if(action==="down"||action==="up")position[step]=i+(action==="up"?-1:1);
    if(step==="sections"&&hierarchy(d)&&action!=="add"){
      const end=subtreeEnd(data,i),depth=data[i].depth||0;
      if(action==="child"){
        if(data.length>=150||depth>=11)return notice("Section limit reached.",true);
        data.splice(end,0,{title:"",body:"",depth:depth+1});
      }else if(action==="remove"){
        if(end>i+1&&!window.confirm("Remove this heading and all of its subsections?"))return;
        data.splice(i,end-i);
      }else if(action==="indent"||action==="outdent"){
        const change=action==="indent"?1:-1;
        if(depth+change<0||data.slice(i,end).some(x=>(x.depth||0)+change>11))return notice("Section depth limit reached.",true);
        if(change===1&&(i===0||depth>(data[i-1].depth||0)))return;
        // Moving out of a parent must not absorb following siblings into the moved group.
        if(change===-1){let dest=end;while(dest<data.length&&(data[dest].depth||0)>=depth)dest++;
          const group=data.splice(i,end-i);group.forEach(x=>x.depth=(x.depth||0)-1);data.splice(dest-(end-i),0,...group);
        }else data.slice(i,end).forEach(x=>x.depth=(x.depth||0)+1);
      }else{
        let neighbor=-1;
        if(action==="up"){for(let j=i-1;j>=0;j--){const n=data[j].depth||0;if(n<depth)break;if(n===depth){neighbor=j;break;}}}
        else if(end<data.length&&(data[end].depth||0)===depth)neighbor=end;
        if(neighbor<0)return;
        const group=data.splice(i,end-i);
        const target=action==="up"?neighbor:subtreeEnd(data,i);
        data.splice(target,0,...group);
      }
      for(const t of Object.values(d.translations||{}))t.sections=data.map(s=>t.sections[previous.indexOf(s)]||{});
      if(action!=="remove")position.sections=action==="child"?end:data.indexOf(previous[i]);
      repairDepth();syncVariants();dirty=true;draw();return;
    }
    if(action==="add"){
      if(data.length>=(step==="fields"?60:150))return notice("The document has reached its field or section limit.",true);
      data.push(step==="fields"?field("",data.at(-1)?.group||"Details"):{title:"",body:"",...(hierarchy(d)?{depth:0}:{})});
    }else if(action==="remove")data.splice(i,1);
    else {const n=i+(action==="up"?-1:1);[data[i],data[n]]=[data[n],data[i]];}
    if(step==="sections")for(const t of Object.values(d.translations||{})){
      if(action==="remove")t.sections.splice(i,1);
      if(action==="up"||action==="down"){
        const n=i+(action==="up"?-1:1);[t.sections[i],t.sections[n]]=[t.sections[n],t.sections[i]];
      }
    }
    syncVariants();dirty=true;draw();
    if(action==="add")scrollToBlock(step);
    return;
  }
  if(action==="save"&&!bindings&&(d.sections.some(s=>s.when||s.repeat)||d.fields.some(f=>f.source&&!Object.hasOwn(baseSources,f.source))))
    return notice("Update the Document Creator runtime before saving booking fields or conditions.",true);
  if(action==="save"&&d.sections.some(s=>s.bodyHtml!==undefined)&&!richSections)return notice("Update the Wix backend before saving rich sections.",true);
  if(action==="save"&&letterheaded(d)&&!manualLetterhead)return notice("Update the Wix Document Creator backend before saving letterhead or hierarchy changes.",true);
  if(action==="save"&&!editions&&(d.style||d.language||d.translations||d.issuerDetails))return notice("Update the Wix runtime to preserve this layout and its languages.",true);
  if(action==="save"&&window.SkandiForm.applies(d)&&!formHeadings&&
      (d.completedBy||d.instructions||d.returnTo||d.confidential||d.fields.some(f=>f.box&&f.box!=="standard"))){
    return notice("This Wix backend cannot preserve the new form layout. Update the Document Creator runtime and reload before saving this layout.",true);
  }
  const stamp={assigned:row?.assigned===true,language:d?(viewLanguage||defaultLanguage()):"",id:row?.id,updatedAt:row?.updatedAt};
  if(action==="open")return run("Opening…",async()=>{
    const saved=(await request("OPEN",{id,assigned:btn.dataset.assigned==="yes"})).row;
    select(saved);navigate(btn.dataset.open==="languages"&&editions?"languages":btn.dataset.open==="review"?"review":"details");
  });
  if(action==="save")return run("Saving private draft…",async()=>{
    select((await request("SAVE",{...stamp,design:d})).row);draw();return "Draft saved. Nothing has been published.";
  });
  if(action==="actual-pdf")return run("Preparing exact PDF preview…",async()=>{
    const saved= row&&row.status!=="DRAFT";
    const result=await request(saved?"PDF":"DRAFT_PDF",saved?{...stamp,customerCopy}:{...stamp,customerCopy,design:d});
    await window.SkandiRich.showPdf(result.file);return "Actual PDF preview ready. Nothing was published.";
  });
  if(action==="pdf")return run("Preparing PDF…",async()=>{const result=await request("PDF",{...stamp,customerCopy});if(actualPreview)await window.SkandiRich.showPdf(result.file);else pdfLink(result.file);return "Preview ready.";});
  if(action==="revise")return run("Creating a revision…",async()=>{
    select((await request("REVISE",stamp)).row);navigate("details");return "New draft created. The current publication remains in place.";
  });
  if(action==="check-release"&&row&&releaseChecks&&!dirty){
    return run("Checking the saved document and destination…",async()=>{
      const result=$("dcCheckResult");
      result.replaceChildren();
      try{showCheck((await request("CHECK_RELEASE",{id:row.id,updatedAt:row.updatedAt})).report);}
      catch(error){result.textContent=errors[error.message]||unknown;throw error;}
    });
  }
  if(action==="reload-release"&&row&&releaseChecks&&!dirty)return run("Refreshing…",async()=>{
    select((await request("OPEN",{id:row.id})).row);navigate("review");
  });
  if(action==="publish"||action==="stage"||action==="recover"){
    const showResult=async()=>{
      if(row.status==="PUBLISHED"&&canInspect()){
        navigate("distribution");
        await loadDistribution();
      }else navigate("review");
    };
    const staging=action==="stage"||action==="recover"&&row?.recovery==="STAGE";
    const question=staging?"Send this PDF to DocuNet Administration for review?":manual(d)?"Publish this revision to the selected DocuNet audience?":"Publish this template in Document Control for new documents?";
    if(dirty||!window.confirm(question))return;
    run("Checking the saved revision…",async()=>{
      try{select((await request(action.toUpperCase(),{...stamp,confirmed:true})).row);}
      catch(err){
        try{
          const saved=(await request("OPEN",{id:stamp.id})).row;
          select(saved);await showResult();
          if(saved.receipt&&saved.status===(staging?"STAGED":"PUBLISHED"))
            return staging?"DocuNet draft confirmed. Review before publishing.":"Publication confirmed in "+saved.receipt.destination+".";
        }catch{/* keep the current view */}
        throw err;
      }
      await showResult();
      return staging?"DocuNet draft verified. Publish after review.":"Published to "+row.receipt.destination+".";
    });
  }
});
function referenceContext(){
  let context;
  const translation=window.SkandiTranslations?.referenceSource;
  const source=translation||d;
  if((!root.hidden||translation)&&source&&source.kind!=="POLICY"){
    const outline=sectionNumbers(source.sections);
    context={staff:!source.booking,sections:outline.flatMap((s,i)=>{
      if(s.when||s.repeat)return [];
      return [{text:(s.format==="paragraph"?"Paragraph "+(i+1):s.number+" "+(s.title||"Section")),label:s.title,anchor:s.anchor,
        assign(){
          const anchor=source.sections[i].anchor??="ref-"+crypto.randomUUID();
          const target=$("dcPage")?.querySelectorAll(".sf-prose,.dc-prose")[i];
          if(target&&!translation)target.dataset.reference=anchor;
          return anchor;
        }}];
    })};
  }else context=shared.policyReferences?.();
  if(!context)return null;
  return {...context,list:()=>request("REFERENCES",{staff:context.staff})};
}
window.SKANDICreator={show,referenceContext,sharedLibrary,hasLibrary:()=>libraryEnabled,libraryApi,supportsLayout:()=>layoutTools,supportsBlocks:()=>!!profiles,refreshLibrary(){
  if(!d&&$("dcRows")){
    $("dcRows").innerHTML=listRows();
    const records=catalog(),count=records.filter(r=>r.issue).length;
    const reminders=root.querySelector('[data-dc="filter"][data-key="reminders"]');
    if(revisionManagement&&records.some(urgent)&&!reminders){draw();return;}
    if(reminders)reminders.textContent="Review reminders ("+records.filter(urgent).length+")";
    root.querySelector('[data-dc="filter"][data-key="attention"]').textContent="Needs attention"+(count?" ("+count+")":"");
  }
},async comparePolicy(policyId,updatedAt,revisionId,prior=false){return request("POLICY_COMPARE",{policyId,updatedAt,revisionId,prior});},
async policyDistribution(input){
  try{return (await request("POLICY_DISTRIBUTION",input)).report;}
  catch(error){throw Error(errors[error.message]||unknown);}
},async reviewPolicy(input){
  try{return await request("POLICY_REVIEW",input);}
  catch(error){throw Error(errors[error.message]||unknown);}
},async previewPolicy(policy,language){if(!actualPreview||pending)throw Error("The actual PDF preview is not available. Update the Wix backend or finish the current request.");return (await request("POLICY_PREVIEW",{policy,language})).file;},supportsRich:()=>richSections,connection(reason){
  if(started)return;
  root.innerHTML=`<div class="dc-head"><h1>Document Creator</h1></div>
    <div class="dc-landing"><section role="alert"><p>${esc(reason)}</p>${button("reconnect","Retry connection")}</section></div>`;
},init(api){
  if(started)return;
  started=true;shared=api;
  $("creatorBtn").classList.remove("hidden");
  if(shared.canOpen())show();
  run("Loading…",load);
}};
})();
