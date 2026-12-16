// This module shares Policy Control's Wix component and import pipeline.
(()=>{
"use strict";
const root=document.getElementById("creator"),app=document.getElementById("policyApp");
const esc=x=>String(x??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const text=x=>esc(x).replace(/\n/g,"<br>");
const kinds={MANUAL:"Manual",HANDBOOK:"Handbook",SOP:"Operating procedure",BLANK:"Printable form",FORM:"Form",REPORT:"Incident report",AGREEMENT:"Agreement",CONFIRMATION:"Booking confirmation",INVOICE:"Booking invoice"};
const manual=d=>["MANUAL","HANDBOOK","SOP","BLANK"].includes(d.kind);
const hasFields=d=>!manual(d)||d.kind==="BLANK";
const labels={DRAFT:"Draft",STAGED:"In DocuNet review",PUBLISHED:"Published",PROCESSING:"Check destination"};
const sourceNames={reference:"Booking reference",date:"Booking created",currency:"Currency",total:"Booking total",status:"Booking status"};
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
  DOCUMENT_RICH_CONTENT_TOO_LARGE:"The rich section or document exceeds its supported size. Reduce the number or size of images.",
  DOCUMENT_RICH_CONTENT_INVALID:"This section contains an unsupported rich-text structure.",
  DOCUMENT_RICH_IMAGE_INVALID:"An image is invalid or too large. Import it again.",
  DOCUMENT_RICH_IMAGE_REIMPORT:"An external image must be imported as a local image for the PDF.",
  DOCUMENT_RICH_TABLE_COMPLEX:"Simplify the table to 12 columns or fewer and remove merged rows or embedded objects.",
  CREATOR_SECTION_DEPTH:"The section hierarchy is invalid. A heading may be only one level deeper than the preceding heading, with a maximum of 12 levels.",
  CREATOR_LETTERHEAD:"Select an approved brand and footer layout.",
  DOCUMENT_BRAND_ASSET_UNAVAILABLE:"The approved brand logo could not be loaded. Retry after checking Media Control.",
  DOCUMENT_BRAND_ASSET_INVALID:"The approved brand asset is not suitable for secure PDF rendering. Check the asset in Media Control.",
  DOCUMENT_BRAND_ASSET_TOO_LARGE:"The selected brand asset is too large for a document.",
  DOCUMENT_LETTERHEAD_CONTACT_TOO_LONG:"Shorten the issuing office or contact information to fit the letterhead.",
  DOCUMENT_LETTERHEAD_FOOTER_TOO_LONG:"Shorten the footer text to fit the footer area.",
  DOCUMENT_LETTERHEAD_ROUTING_TOO_LONG:"Shorten the recipient or routing information to fit the first page.",
  DOCUMENT_LETTERHEAD_FORM_HEADING_TOO_LONG:"Shorten the form instructions to fit the document.",

  DOCUMENT_LANGUAGE_UNAVAILABLE:"Select a supported language and check the document editions.",
  DOCUMENT_ISSUER_INVALID:"Check the registered issuer and office. A US letter needs a contact and a Swedish letter needs an organisation number.",
  DOCUMENT_TRANSLATION_INCOMPLETE:"Finish the translated fields and sections in Languages.",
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
let state="checking",listWarning="",formHeadings=false;
let shared,caps={},categories=[],rows=[],row=null,d=null,step="details",dirty=false,waiting=false,seq=0,pending,started=false;
const $=id=>document.getElementById(id);
function request(action,input={}){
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
  waiting=true;notice(message);root.setAttribute("aria-busy","true");
  const controls=root.querySelectorAll("button:not(:disabled),input:not(:disabled),textarea:not(:disabled),select:not(:disabled)");
  controls.forEach(el=>el.disabled=true);
  try{const done=await task();notice(done||"");}
  catch(err){notice(errors[err.message]||unknown,true);}
  finally{waiting=false;root.removeAttribute("aria-busy");controls.forEach(el=>el.disabled=false);}
}
function field(label,group="Details",width=6,type="string",audience="staff",required=false,source=""){
  return {key:"form_"+crypto.randomUUID().replaceAll("-",""),label,group,width,type,audience,required,source,maxLength:500,options:[]};
}
const hierarchy=d=>["MANUAL","HANDBOOK","SOP"].includes(d.kind);
const letterheaded=d=>hierarchy(d)||d.kind==="AGREEMENT";
const brandChoices={travels:"SKANDI Travels",group:"SKANDI Group",altea:"ALTEA",riaintra:"RIA INTRA",eos:"EOS ALTEA",collection:"SKANDI Collection",club:"SKANDI Club",store:"The Store",voy:"VOY"};
let manualLetterhead=false,richSections=false,actualPreview=false;
function sectionNumbers(sections){
  const n=[];
  return sections.map(s=>{
    const depth=Math.min(11,Math.max(0,Number(s.depth)||0),n.length);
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
function show(){
  app.hidden=true;root.hidden=false;root.closest(".app")?.removeAttribute("hidden");
  window.scrollTo(0,0);
  draw();
}
function policies(create){
  if(!leave())return;
  root.hidden=true;app.hidden=false;shared.openPolicy(create);window.scrollTo(0,0);
}
function leave(){
  if(dirty&&!window.confirm("Discard unsaved changes and leave this document?"))return false;
  row=null;d=null;dirty=false;return true;
}
function listRows(filter=""){
  const all=rows.filter(r=>[r.title,r.code,kinds[r.kind],labels[r.status]].join(" ").toLowerCase().includes(filter.trim().toLowerCase()));
  return all.map(r=>`<button class="dc-row" data-dc="open" data-id="${esc(r.id)}"><span><strong>${esc(r.title)}</strong><small>${esc(r.code||"No code yet")} · ${esc(kinds[r.kind])}${r.version?" · v"+esc(r.version):""}</small></span><span class="dc-pill ${r.status==="PUBLISHED"?"is-published":""}">${esc(labels[r.status])}</span><time>${esc(new Date(r.updatedAt).toLocaleDateString())}</time><span>›</span></button>`).join("")||`<p class="dc-muted">${filter?"No matching documents.":"Your drafts and published editions will appear here."}</p>`;
}
function landing(){
  const cards=presets.filter(([k])=>k==="policy"||(["manual","handbook","sop","employment","blank"].includes(k)?caps.manual:caps.template));
  function card([id,title,help,tag],compact=false){
    return `<button type="button" class="dc-card ${compact?"compact":""}" data-dc="start" data-key="${id}">
      <span aria-hidden="true" class="dc-paper-icon ${id}"><i></i><i></i><i></i></span>
      <span><small>${tag}</small><strong>${title}</strong><span>${help}</span></span></button>`;
  }
  return `<div class="dc-head"><div><small>RIAINTRA &nbsp; / &nbsp; POLICY CONTROL</small><h1>Document Creator</h1></div>${button("policies","Policy register")}</div>
    <div class="dc-landing">
    ${state==="offline"?`<section class="dc-connection" role="alert"><h2>Document Creator could not connect</h2><p>${esc(listWarning)}</p>
    <p>The policy register is available. New templates and saved documents need the Wix page code and backend for Document Creator.</p>
    ${button("refresh","Retry connection","","dc-primary")}</section>`:""}
    ${state==="online"&&(!caps.manual||!caps.template)?`<p class="dc-hint">${!caps.manual?"Manuals and printable forms require DocuNet Administration. ":""}${!caps.template?"Operational templates require document management access.":""}</p>`:""}
    <section><h2>Start a document</h2><div class="dc-cards">${cards.filter(x=>presets.indexOf(x)<4).map(x=>card(x)).join("")}</div></section>
    ${caps.manual||caps.template?`<section><h2>Use a template</h2><div class="dc-cards">${cards.filter(x=>presets.indexOf(x)>=4).map(x=>card(x,true)).join("")}</div></section>`:""}
    ${state==="online"?`<section><div class="dc-between"><h2>My documents</h2><div class="dc-actions"><input type="search" id="dcSearch" placeholder="Search title, code or type" aria-label="Search documents">${button("refresh","Refresh")}</div></div>${listWarning?`<p class="dc-hint" role="alert">${esc(listWarning)}</p>`:""}
    <div id="dcRows">${listWarning&&rows.length===0?"":listRows()}</div></section>`:""}</div>`;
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
let editions=false,viewLanguage="";
const defaultLanguage=()=>d.language||"en";
const variant=()=>d.translations?.[viewLanguage];
function designPanel(){
  const h=d.issuerDetails||{};
  return `<h2>Page design</h2><p>The navy band, page number and issuer footer appear on every PDF page.</p>
    ${control("Layout","style",d.style||(window.SkandiForm.applies(d)?"form":"sections"),
      {sections:"Numbered sections",form:"Form with grouped answer boxes",letter:"Letter with plain headings",...(d.booking||["CONFIRMATION","INVOICE"].includes(d.kind)?{}:{record:"Confidential record"})})}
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
  const options=[defaultLanguage(),...Object.keys(d.translations||{})];
  return `<label class="dc-lang">Preview language<select data-lang="preview">${options.map(v=>`<option value="${v}" ${v===(viewLanguage||defaultLanguage())?"selected":""}>${languages[v]}</option>`).join("")}</select></label>`;
}
function copyField(label,key,value="",multi=false){
  const attr=`data-copy="${esc(key)}"`;
  return `<label>${esc(label)}${multi?`<textarea ${attr} rows="4">${esc(value)}</textarea>`:`<input ${attr} value="${esc(value)}">`}</label>`;
}
function languagesPanel(){
  const t=variant(),available=Object.keys(languages).filter(k=>!d.translations?.[k]&&k!==defaultLanguage());
  return `<h2>Languages</h2><p>Each edition uses this document’s code, fields and permissions. Enter reviewed translations. Automated delivery requires a matching edition.</p>
    ${control("Original language","language",defaultLanguage(),Object.fromEntries(Object.entries(languages).filter(([key])=>!d.translations?.[key])))}
    <div class="dc-actions">${[defaultLanguage(),...Object.keys(d.translations||{})].map(lang=>button("language",languages[lang],`data-key="${lang}" aria-pressed="${(viewLanguage||defaultLanguage())===lang}"`)).join("")}</div>
    ${available.length?`<label>Add an edition<select data-lang="add"><option value="">Select a language</option>${available.map(lang=>`<option value="${lang}">${languages[lang]}</option>`).join("")}</select></label>`:""}
    ${!t?"<p>Edit the original under Details, Sections and Fields.</p>":`<h3>${languages[viewLanguage]}</h3>${copyField("Title · "+d.title,"title",t.title)}
      ${["completedBy","instructions","returnTo"].filter(k=>d[k]).map(k=>copyField(d[k],"header/"+k,t.header[k],k==="instructions")).join("")}
      ${d.sections.map((s,i)=>`<article><h3>${i+1} · ${esc(s.title)}</h3><p>${text(s.body)}</p>
        ${s.format==="paragraph"?"":copyField("Heading","sections/"+i+"/title",t.sections[i]?.title)}
        ${copyField("Text","sections/"+i+"/body",t.sections[i]?.body,true)}</article>`).join("")}
      ${d.fields.map(f=>`<article><h3>${esc(f.label)}</h3>${copyField("Label","fields/"+f.key+"/label",t.fields[f.key]?.label)}
        ${f.group?copyField("Group · "+f.group,"fields/"+f.key+"/group",t.fields[f.key]?.group):""}
        ${f.type==="choice"?copyField("One option per line · "+f.options.join(" / "),"fields/"+f.key+"/options",t.fields[f.key]?.options?.join("\n"),true):""}</article>`).join("")}
      ${button("drop-language","Remove "+languages[viewLanguage])}`}
      ${button("next","Review","","dc-primary")}`;
}
function syncVariants(){
  for(const t of Object.values(d.translations||{})){
    t.sections=d.sections.map((s,i)=>({...t.sections[i],format:s.format,depth:s.depth}));
    t.fields=Object.fromEntries(d.fields.map(f=>[f.key,t.fields[f.key]||{}]));
  }
}
function previewDesign(){
  const t=variant();
  return t?{...d,language:viewLanguage,title:t.title,sections:t.sections,...t.header,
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
    ${check("approval","Require independent approval before issue",d.approval)}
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
      ${control("Recipient / addressee","recipient",d.recipient||"",null,"textarea",'maxlength="240" rows="3"')}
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
  return `<div class="dc-actions">${up?button("up","↑",'aria-label="Move up"'):""}${down?button("down","↓",'aria-label="Move down"'):""}${button("remove","Remove","","dc-link")}</div>`;
}
function chapters(){
  return `<div class="dc-between"><h2>Sections</h2>${button("import","Import text")}</div>
    <p>${d.booking?"Booking members can read every section. Keep private notes in staff fields.":"Write the text that will appear on the document."} Import a PDF, Word file, HTML, Markdown or plain text to append sections for review.</p>
    <input type="file" id="dcFile" hidden accept=".pdf,.docx,.html,.htm,.txt,.md,.markdown">
    ${hierarchy(d)?`${check("toc","Generate Table of Contents with page numbers in the PDF",d.toc)}<p>Subsections follow the parent heading. Use Indent / Outdent to change the level (up to 12 levels); moving a heading moves its whole subsection group.</p>`:""}
    ${sectionNumbers(d.sections).map((s,i)=>`<article data-index="${i}" style="margin-left:${hierarchy(d)?Math.min(s.depth*10,60):0}px"><div class="dc-between"><h3>Section ${esc(s.number)}</h3><div class="dc-actions">${hierarchy(d)?`${i>0&&s.depth<11&&s.depth<=(d.sections[i-1].depth||0)?button("indent","Indent"):""}${s.depth?button("outdent","Outdent"):""}${s.depth<11?button("child","Add subsection"):""}`:""}${tools(i,d.sections.length)}</div></div>
      ${editions?control("Block style","format",s.format||"numbered",{numbered:"Numbered section",heading:"Plain heading",paragraph:"Paragraph",break:"Start on a new page"}):""}
      ${s.format==="paragraph"?"":control("Heading","title",s.title,null,"text",'maxlength="200"')}${richSections?`<div class="doc-rich-editor">${window.SkandiRich.toolbar()}<div data-dc-rich class="document-rich-content doc-rich-input" contenteditable="true" role="textbox" aria-label="Section text" aria-multiline="true">${s.bodyHtml!==undefined?window.SkandiForm.richHtml(s.bodyHtml):text(s.body)}</div></div>`:control("Text","body",s.body,null,"textarea",'rows="6" maxlength="60000"')}</article>`).join("")}
    <div class="dc-between">${button("add","Add section")}${button("next","Continue","","dc-primary")}</div>`;
}
function fields(){
  const types={string:"Text",date:"Date",number:"Number",integer:"Whole number",boolean:"Yes / No",choice:"Dropdown"};
  const origins={staff:d.kind==="BLANK"?"Blank box":"Staff only"};
  if(d.booking&&d.kind==="FORM")origins.customer="Booking member";
  if(d.booking&&!d.signature)for(const [k,name] of Object.entries(sourceNames))origins[k]="Booking · "+name;
  return `<h2>Form layout</h2><p>Use the same section label on consecutive fields to group them. Each row has 12 columns. ${d.kind==="BLANK"?"Print or download blank copies for completion.":"Only booking fields and booking member answers appear on customer copies."}</p>
    ${d.fields.map((f,i)=>`<article data-index="${i}"><div class="dc-between"><h3>Field ${i+1}</h3>${tools(i,d.fields.length)}</div>
    ${control("Field label","label",f.label,null,"text",'maxlength="120"')+control("Section label","group",f.group,null,"text",'maxlength="100"')}
    <div class="dc-pair">${control("Filled by","origin",f.source||f.audience,origins)}
    ${control("Width","width",f.width,{2:"2 / 12",3:"Quarter",4:"Third",6:"Half",8:"Two thirds",9:"Three quarters",12:"Full row"})}</div>
    ${!f.source?`<div class="dc-pair">${control("Answer type","type",f.type,types)}
    ${f.type==="string"?control("Character limit","maxLength",f.maxLength,null,"number",'min="1" max="4000"'):""}</div>
    ${f.type==="choice"?control("Options, one per line","options",f.options.join("\n"),null,"textarea"):""}`:""}
    ${window.SkandiForm.applies(d)&&!f.source&&f.type==="string"?control("Answer space","box",f.box||"standard",
      {standard:"Single line",long:"Multiple lines",signature:"Manual signature area"}):""}
    ${check("required","Required",f.required)}</article>`).join("")}
    <div class="dc-between">${button("add","Add field")}${button("next","Review","","dc-primary")}</div>`;
}
function missingItems(){
  const todo=[];
  const h=d.issuerDetails||{};
  if((d.style==="record"&&!h.issuer)||(["SE","US"].includes(h.region)&&(!h.issuer||!h.office||
    (h.region==="US"?!h.contact:!/^\d{6}-?\d{4}$/.test(h.registration)))))todo.push(["design","Complete the legal issuer details"]);
  for(const [code,t] of Object.entries(d.translations||{})){
    if(!t.title?.trim()||["returnTo","completedBy","instructions"].some(k=>d[k]&&!t.header[k]?.trim())||
      t.sections.some(s=>!s.body?.trim()||s.format!=="paragraph"&&!s.title?.trim())||
      d.fields.some(f=>!t.fields[f.key]?.label?.trim()||f.group&&!t.fields[f.key].group?.trim()||
        f.type==="choice"&&t.fields[f.key].options?.length!==f.options.length))
      todo.push(["languages","Complete "+languages[code]]);
  }
  for(const key of ["title","code","owner","category"])if(!d[key]?.trim())todo.push(["details","Enter the document "+key]);
  if(manual(d)&&!d.revision?.trim())todo.push(["details","Enter the revision"]);
  if(!hasFields(d)&&!d.sections.length)todo.push(["sections","Add at least one section"]);
  d.sections.forEach((s,i)=>{
    if((s.format!=="paragraph"&&!s.title.trim())||!s.body.trim())todo.push(["sections","Complete or remove section "+(i+1)]);
  });
  if(hasFields(d)&&!d.fields.length)todo.push(["fields","Add at least one field"]);
  const seen=new Set();
  d.fields.forEach((f,i)=>{
    const label=f.label.trim().toLowerCase();
    if(!label||seen.has(label))todo.push(["fields","Give field "+(i+1)+" a unique label"]);
    if(f.type==="choice"&&(f.options.length<2||f.options.some(v=>!v.trim())))todo.push(["fields","Complete the choices for field "+(i+1)]);
    seen.add(label);
  });
  if(d.booking&&d.kind==="FORM"&&!d.fields.some(f=>f.audience==="customer"||(!d.signature&&f.source)))
    todo.push(["fields","Add a field for the booking member"]);
  if(["CONFIRMATION","INVOICE"].includes(d.kind)&&!d.fields.some(f=>f.source==="reference"))
    todo.push(["fields","Add a booking reference from the saved cart"]);
  return todo;
}
function review(){
  const state=row?.status,receipt=row?.receipt;
  const staged=state==="STAGED",done=state==="PUBLISHED";
  const todo=!state||state==="DRAFT"?missingItems():[];
  const disabled=dirty||todo.length?"disabled":"";
  const msg=done?`Published to ${esc(receipt.destination)} · version ${esc(receipt.version)}`:staged?"The PDF is registered in DocuNet Administration as a draft. Verify the audience and effective date before publication.":
    manual(d)?"Send the saved PDF for DocuNet validation. It stays private until you publish the registered revision.":
    "Publishing makes this template available for new instances in Document Control. Existing documents keep their original version.";
  return `<h2>${done?"Publication record":"Review & publish"}</h2><p class="dc-hint">${esc(route())}</p><p>${msg}</p>
    ${manual(d)?`<dl>${["services","markets","audiences"].map(k=>`<dt>${k}</dt><dd>${esc(d[k].join(", "))}</dd>`).join("")}</dl>`:
    `<p>${d.booking?"Create a copy for a verified booking. A document manager is required to copy booking values. Booking members can fill in assigned forms and receive issued documents.":"Staff create and review a copy in Document Control."} Publishing sends no email.</p>`}
    ${window.SkandiForm.applies(d)?'<p>Fillable previews are for checking the layout. PDF entries stay in the file. Submit assigned forms in the portal.</p>':""}
    ${d.kind==="AGREEMENT"||d.kind==="BLANK"?'<p>Signature boxes are for manual completion. Use the separate approved HR process for employment offers.</p>':""}
    ${todo.length?`<h3>Before publication</h3><div class="dc-actions">${todo.map(([tab,label])=>button("tab",label,`data-step="${tab}"`)).join("")}</div>`:""}
    ${dirty?'<p>Save the changes before downloading or publishing.</p>':""}
    <div class="dc-actions">${button("pdf","Preview saved PDF",disabled)}
    ${row&&!dirty?button("duplicate","Use as template"):""}
    ${done?button("revise","New revision","","dc-primary"):state==="PROCESSING"?"Check the destination before retrying.":button(manual(d)&&!staged?"stage":"publish",manual(d)?staged?"Publish to DocuNet":"Send to DocuNet review":"Publish template",disabled,"dc-primary")}</div>`;
}
let customerCopy=false;
function renderSheet(){
  const d=previewDesign();
  if(!window.SkandiForm.applies(d)){
    if(d.brand)window.SkandiForm.decorate?.($("dcLetterhead"),$("dcLetterFooter"),{layout:d,number:d.code,version:d.revision,date:d.effectiveDate,mode:"Layout preview"});
    return;
  }
  window.SkandiForm.mount($("dcPage"),{layout:d,title:d.title,number:d.code,version:manual(d)?d.revision:row?.version,
    fields:d.fields.filter(f=>!customerCopy||f.source||f.audience==="customer"),sections:d.sections,
    mode:customerCopy?"Member preview":"Layout preview"});
}
function sheet(){
  const d=previewDesign();
  if(window.SkandiForm.applies(d))return "";
  const meta=manual(d)?[["Version",d.revision],["Document ID",d.code],["Effective date",d.effectiveDate||"On publication"],["Applies to",d.audiences.join(", ")]]:[];
  const numbered=sectionNumbers(d.sections);
  const heading=s=>(s.format==="heading"||d.style==="letter"?"":s.number+". ")+(s.title||"Section heading");
  const links=numbered.map((s,i)=>s.format==="paragraph"?"":`<a href="#dc-heading-${i}" style="padding-left:${Math.min(s.depth*9,70)}px">${esc(heading(s))}</a>`).join("");
  const contents=hierarchy(d)&&d.toc&&links?`<nav class="dc-toc"><h3>Table of Contents</h3>${links}<small>Page numbers are calculated in the PDF.</small></nav>`:"";
  const sections=numbered.map((s,i)=>{
    const start=s.format==="break"&&i?'<hr><small>New page</small>':"";
    const title=s.format==="paragraph"?"":`<h3 id="dc-heading-${i}" style="font-size:${Math.max(12,17-s.depth)}px">${esc(heading(s))}</h3>`;
    return `${start}${title}<div class="document-rich-content">${s.bodyHtml!==undefined?window.SkandiForm.richHtml(s.bodyHtml):`<p>${text(s.body)}</p>`}</div>`;
  }).join("");
  let last="";
  const cells=d.fields.filter(f=>!customerCopy||f.source||f.audience==="customer").map(f=>{
    const group=last!==f.group?f.group:"";last=f.group;
    return `${group?`<h4>${esc(group)}</h4>`:""}<div style="grid-column:span ${Number(f.width)}"><b>${esc(f.label||"Field")}${f.required?" *":""}</b>
      <span>${esc(f.source?({sv:"Hämtas från bokningen",no:"Hentes fra bestillingen",da:"Hentes fra bookingen",fi:"Varauksesta",en:"From booking"})[d.language||"en"]:f.type==="choice"?f.options.join(" / "):"")}</span></div>`;
  }).join("");
  return `<section class="dc-sheet"><div>${esc((brandChoices[d.brand||"travels"]||"SKANDI Travels").toUpperCase())} &nbsp; | &nbsp; ${esc(kinds[d.kind].toUpperCase())}</div><article>${d.brand?'<div id="dcLetterhead"></div>':""}
    <h2>${esc(d.title||kinds[d.kind])}</h2>${meta.length&&!(letterheaded(d)&&d.brand)?`<table>${meta.map(([k,v])=>`<tr><th>${k}</th><td>${esc(v||"—")}</td></tr>`).join("")}</table>`:`<small>${esc(d.code)}</small>`}
    ${contents}${d.kind==="AGREEMENT"?"":sections}<div class="dc-boxes">${cells}</div>${d.kind==="AGREEMENT"?sections:""}
    </article>${d.brand?'<div id="dcLetterFooter"></div>':`<footer>${esc(d.code)}<span>Layout preview</span></footer>`}</section>`;
}
function tabs(){return {details:"Details",...(editions?{design:"Design"}:{}),sections:d.kind==="AGREEMENT"?"Terms":"Sections",...(hasFields(d)?{fields:"Fields"}:{}),...(editions?{languages:"Languages"}:{}),review:"Review"};}
function editor(){
  const locked=row&&row.status!=="DRAFT";
  if(locked)step="review";
  return `<div class="dc-head"><div><small>${esc(kinds[d.kind].toUpperCase())} &nbsp; / &nbsp; <span id="dcState">${dirty?"Unsaved changes":esc(labels[row?.status])}</span></small>
    <h1 id="dcName">${esc(d.title||"New "+kinds[d.kind].toLowerCase())}</h1></div><div class="dc-actions">${button("home","All documents")}
    ${locked?"":button("save","Save draft","","dc-primary")}</div></div>
    <div class="dc-work"><div class="dc-edit">${locked?"":`<nav>${Object.entries(tabs()).map(([id,label])=>button("tab",label,`data-step="${id}" aria-pressed="${id===step}"`)).join("")}</nav>`}
      <div class="dc-panel">${({details,design:designPanel,languages:languagesPanel,sections:chapters,fields,review})[step]()}</div></div>
    <aside class="dc-preview"><div class="dc-between">${Object.keys(d.translations||{}).length?languageMenu():"<strong>Quick layout preview</strong>"}${actualPreview?button("actual-pdf","Actual PDF preview"): ""}${d.booking?button("copy",customerCopy?"Show staff copy":"Show customer copy"):""}</div>
    <p class="dc-hint">Quick view is responsive. Actual PDF preview shows the generated PDF at its real page dimensions, including breaks, tables and images.</p><div id="dcPage">${sheet()}</div></aside></div>`;
}
function draw(){
  const html=d?editor():landing();
  root.innerHTML=`<div id="dcNotice" role="status" aria-live="polite" hidden></div>${html}`;
  if(d)renderSheet();
}
function update(){
  dirty=true;
  $("dcState").textContent="Unsaved changes";
  $("dcName").textContent=d.title||"New "+kinds[d.kind].toLowerCase();
  $("dcPage").innerHTML=sheet();renderSheet();
}
function navigate(target){step=target;draw();window.scrollTo(0,0);}
function select(saved){
  row=saved;d=structuredClone(saved.design);if(!variant())viewLanguage="";dirty=false;customerCopy=false;
  if(saved.status==="DRAFT"&&letterheaded(d)&&!d.brand){
    Object.assign(d,{brand:"travels",footerStyle:"standard",toc:hierarchy(d)&&d.toc!==false});dirty=true;
  }
  rows=[saved,...rows.filter(x=>x.id!==saved.id)];
}
async function load(){
  state="checking";listWarning="";
  draw();notice("Loading templates and saved documents…");
  try{
    const result=await request("LIST");
    if(!result.caps||!Array.isArray(result.rows)||!Array.isArray(result.categories))throw Error("CREATOR_UNCONFIRMED");
    state="online";caps=result.caps;rows=result.rows;categories=result.categories;
    editions=result.editions===true;
    formHeadings=result.formHeadings===true;manualLetterhead=result.manualLetterhead===true;richSections=result.richSections===true;actualPreview=result.actualPreview===true;
    if(!formHeadings)listWarning="The Wix backend is an earlier version. Update the Document Creator runtime to save form headings and answer spacing.";
    if(result.draftsUnavailable)listWarning+=" Saved documents could not be loaded. Refresh before starting a second copy.";
    if(result.categoriesUnavailable)listWarning+=" DocuNet categories are unavailable. Refresh to load them before publication.";
  }catch(err){
    state="offline";caps={};rows=[];categories=[];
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
  if(el.id==="dcSearch"){$("dcRows").innerHTML=listRows(el.value);return;}
  if(el.matches("[data-dc-rich]")&&d&&step==="sections"&&!waiting){
    const record=d.sections[Number(el.closest("[data-index]").dataset.index)];
    record.bodyHtml=window.SkandiForm.richHtml(el.innerHTML);record.body=el.innerText||el.textContent||"";update();return;
  }
  if(el.dataset.copy&&variant()&&!waiting){
    const keys=el.dataset.copy.split("/"),key=keys.pop();
    const target=keys.reduce((v,k)=>v[k],variant());
    target[key]=key==="options"?el.value.split("\n"):el.value;
    update();return;
  }
  const key=el.dataset.prop;if(!d||!key||waiting)return;
  const parent=el.closest("[data-index]");
  const record=step==="design"&&!["style","brand"].includes(key)?(d.issuerDetails??={}):parent?d[step][Number(parent.dataset.index)]:d;
  let value=el.type==="checkbox"?el.checked:el.value;
  if(key==="options")value=value.split("\n");
  if(["markets","audiences","services"].includes(key))value=value.split(",").map(x=>x.trim().toUpperCase()).filter(Boolean);
  if(key==="width"||key==="maxLength")value=Number(value);
  if(key==="signature"&&value&&d.fields.some(f=>f.source)){
    el.checked=false;notice("Remove booking values before requesting a member signature. Only answers entered by the member can be signed.",true);return;
  }
  if(key==="origin"){
    record.source=Object.hasOwn(sourceNames,value)?value:"";
    record.audience=value==="customer"?"customer":"staff";
    if(record.source){record.type="string";record.box="standard";}
  }else if(key==="booking"){
    d.booking=value==="true";
    if(!d.booking){d.signature=false;customerCopy=false;d.fields.forEach(f=>{f.audience="staff";f.source="";});}
  }else {record[key]=value;if(key==="type"&&value!=="string")record.box="standard";}
  update();
  if(key==="language")viewLanguage="";
  if(key==="format")syncVariants();
  if(["type","origin","booking","style","language","region","format"].includes(key))draw();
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
  if(action==="reconnect"){window.location.reload();return;}
  if(action==="policies")return policies(false);
  if(action==="start"){
    if(key==="policy")return policies(true);
    viewLanguage="";d=starter(key);dirty=true;customerCopy=false;return navigate("details");
  }
  if(action==="home"){if(leave()){draw();window.scrollTo(0,0);}return;}
  if(action==="refresh")return run("Loading documents…",load);
  if(action==="language"){viewLanguage=key;draw();return;}
  if(action==="drop-language"&&variant()&&window.confirm("Remove this edition from the draft?")){
    delete d.translations[viewLanguage];viewLanguage="";dirty=true;draw();return;
  }
  if(action==="tab"){
    if(!["review","languages"].includes(btn.dataset.step))viewLanguage="";
    return navigate(btn.dataset.step);
  }
  if(action==="next"){const keys=Object.keys(tabs());return navigate(keys[keys.indexOf(step)+1]);}
  if(action==="duplicate"){
    if(!row||dirty)return;
    d={...structuredClone(d),code:"",title:("Copy of "+d.title).slice(0,200),revision:"1.0",effectiveDate:""};
    row=null;dirty=true;customerCopy=false;navigate("details");
    notice("Enter a new code for this copy. The original document stays unchanged.");return;
  }
  if(action==="copy"){customerCopy=!customerCopy;draw();return;}
  if(action==="import")return $("dcFile").click();
  if(["add","up","down","remove","indent","outdent","child"].includes(action)){
    const data=d[step],previous=data.slice(),i=Number(btn.closest("[data-index]")?.dataset.index);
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
    if(action==="add")root.querySelector(".dc-panel article:last-of-type input")?.focus();
    return;
  }
  if(action==="save"&&d.sections.some(s=>s.bodyHtml!==undefined)&&!richSections)return notice("Update the Wix backend before saving rich sections.",true);
  if(action==="save"&&letterheaded(d)&&!manualLetterhead)return notice("Update the Wix Document Creator backend before saving letterhead or hierarchy changes.",true);
  if(action==="save"&&!editions&&(d.style||d.language||d.translations||d.issuerDetails))return notice("Update the Wix runtime to preserve this layout and its languages.",true);
  if(action==="save"&&window.SkandiForm.applies(d)&&!formHeadings&&
      (d.completedBy||d.instructions||d.returnTo||d.confidential||d.fields.some(f=>f.box&&f.box!=="standard"))){
    return notice("This Wix backend cannot preserve the new form layout. Update the Document Creator runtime and reload before saving this layout.",true);
  }
  const stamp={language:d?(viewLanguage||defaultLanguage()):"",id:row?.id,updatedAt:row?.updatedAt};
  if(action==="open")return run("Opening…",async()=>{select((await request("OPEN",{id})).row);navigate("details");});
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
  if(action==="publish"||action==="stage"){
    const question=action==="stage"?"Send this PDF to DocuNet Administration for review?":manual(d)?"Publish this revision to the selected DocuNet audience?":"Publish this template in Document Control for new documents?";
    if(dirty||!window.confirm(question))return;
    run("Checking the saved revision…",async()=>{
      try{select((await request(action.toUpperCase(),{...stamp,confirmed:true})).row);}
      catch(err){
        if(err.message!=="TIMEOUT"){
          try{select((await request("OPEN",{id:stamp.id})).row);draw();}catch{/* keep the current view */}
        }
        throw err;
      }
      navigate("review");return action==="stage"?"DocuNet draft verified. Publish after review.":"Published to "+row.receipt.destination+".";
    });
  }
});
window.SKANDICreator={show,async previewPolicy(policy){if(!actualPreview||pending)throw Error("The actual PDF preview is not available. Update the Wix backend or finish the current request.");return (await request("POLICY_PREVIEW",{policy})).file;},supportsRich:()=>richSections,connection(reason){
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
