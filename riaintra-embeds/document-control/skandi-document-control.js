(() => {
"use strict";
const SOURCE = "SKANDI_DOCUMENT_CONTROL", PARENT = "SKANDI_WIX_PARENT";
const $ = id => document.getElementById(id);
const drawer = $("staffDocumentDrawer"), body = $("drawerBody");
const tabs = {
  instances:["Documents","document_number","status","booking_id","station_code","version","updated_at"],
  definitions:["Definitions","name","code","category","field_count","template_version","owner"],
  rules:["Automation rules","rule_key","event_type","document_code","mode","active"],
  events:["Events","event_type","booking_id","service_id","processing_status","occurred_at"],
  compliance:["Compliance","requirement_code","subject_type","subject_id","status","expires_at","verified_by"]
};
const headings = {document_number:"Document",booking_id:"Booking",station_code:"Station",updated_at:"Updated",
  template_version:"Version",field_count:"Form fields",document_code:"Code",service_id:"Service",occurred_at:"Occurred"};
const typeNames = {string:"Text",choice:"Choice",boolean:"Yes or no",integer:"Whole number",number:"Decimal",date:"Date"};
const actions = {SAVE:"Save answers",REVIEW:"Send for review",READY:"Mark ready",RETURN:"Return to draft",
  APPROVE:"Approve",REJECT:"Reject",ISSUE:"Issue document",REVOKE:"Revoke",ARCHIVE:"Archive",CANCEL:"Cancel document"};
const state = {instances:[],definitions:[],rules:[],events:[],compliance:[]};
const size = 25;
let tab = "instances", visible = [], page = 0, ready = false, sequence = 0, pending, dirty = false, editor, returnTo;
const esc = v => String(v ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const words = value => String(value || "").toLowerCase().replaceAll("_"," ").replace(/^./,c=>c.toUpperCase());
const date = value => value && Number.isFinite(Date.parse(value)) ? new Date(value).toLocaleString("en-GB",
  {day:"numeric",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit"}) : "—";
const option = (value,label,selected) => '<option value="'+esc(value)+'"'+(value===selected?" selected":"")+'>'+esc(label)+'</option>';
const pair = (key,value) => '<div class="pair"><span>'+esc(key)+'</span><strong>'+esc(value ?? "—")+'</strong></div>';
const note = (text,warning=false) => '<p class="note'+(warning?" warning":"")+'">'+esc(text)+'</p>';
function status(value) {
  const style = ["ISSUED","SENT","ACKNOWLEDGED","READY","VALID","VERIFIED"].includes(value) ? "good" :
    ["DRAFT","UNDER_REVIEW","PENDING"].includes(value) ? "wait" :
    ["ERROR","REVOKED","REJECTED","INVALID","EXPIRED"].includes(value) ? "bad" : "";
  return '<span class="tag '+style+'">'+esc(words(value))+'</span>';
}
function message(text="",error=false) {
  const box = $(drawer.classList.contains("open") ? "drawerStatus" : "feedback");
  box.textContent = text;
  box.classList.toggle("error",error);
  if (box.id==="drawerStatus" && text) drawer.scrollTop = 0;
}
function finish() {
  clearTimeout(pending?.timer);
  pending = null;
  body.removeAttribute("inert");
  body.removeAttribute("aria-busy");
  $("newBtn").disabled = !ready || !state.definitions.some(d=>d.active);
}
function request(type,payload={}) {
  if (pending?.write) return; // Wait for the previous write to finish.
  finish();
  const requestId = ++sequence;
  const write = ["CREATE","ISSUE","CHANGE","SAVE_DEFINITION"].includes(type);
  const timer = setTimeout(()=>{
    if (pending?.id !== requestId) return;
    finish();
    message(write ? "The change could not be confirmed. Refresh before retrying." :
      "No response from Document Control. Close this view and refresh the register.",true);
  },20000);
  pending = {id:requestId,type,write,timer,stamp:type==="PDF"?payload:null};
  if (write) {
    body.setAttribute("inert","");
    body.setAttribute("aria-busy","true");
    $("newBtn").disabled = true;
  }
  message(write ? "Saving…" : "Loading…");
  window.parent.postMessage({source:SOURCE,type:"DOCUMENT_CONTROL_"+type,payload,requestId,timestamp:new Date().toISOString()},"*");
}
function display(row,key) {
  const value = row[key];
  if (key==="field_count") return value==null ? (row.configurable ? "Set up" : "Read only") : String(value);
  if (typeof value==="boolean") return value ? "Yes" : "No";
  if (key.endsWith("_at")) return date(value);
  if (key==="category") return words(value);
  return value ?? "—";
}
let collection="";
const collections={reports:"Report templates",agreements:"Agreement templates"};
function records() {
  if(tab==="definitions"&&collection)return state.definitions.filter(d=>d.active&&d.collection===collection);
  const definitions = new Map(state.definitions.map(r=>[r.code,r]));
  return state[tab].map(r=>{
    const def = definitions.get(r.document_code);
    return {...r,category:r.category || def?.category,definitionName:def?.name};
  });
}
function filters(reset=false) {
  const rows = records();
  if (reset) { $("search").value=""; page=0; }
  $("search").placeholder = tab==="instances" ? "Number, booking or name" : "Search "+tabs[tab][0].toLowerCase();
  for (const [id,label,get] of [["category","All categories",r=>r.category],
    ["statusFilter","All statuses",r=>r.status || r.processing_status],["stationFilter","All stations",r=>r.station_code]]) {
    const node = $(id), previous = reset ? "" : node.value;
    const values = [...new Set(rows.map(get).filter(Boolean))].sort();
    node.parentElement.hidden = !values.length;
    node.innerHTML = option("",label)+values.map(v=>option(v,id==="stationFilter"?v:words(v),previous)).join("");
  }
  render();
}
function render() {
  const q = $("search").value.trim().toLowerCase(), statusValue = $("statusFilter").value;
  const rows = records().filter(r=>
    (!q || Object.values(r).some(v=>String(v??"").toLowerCase().includes(q))) &&
    (!statusValue || statusValue===(r.status || r.processing_status)) &&
    (!$("category").value || $("category").value===r.category) &&
    (!$("stationFilter").value || $("stationFilter").value===r.station_code));
  page = Math.max(0,Math.min(page,Math.ceil(rows.length/size)-1));
  const start = page*size;
  visible = rows.slice(start,start+size);
  const [title,...cols] = tabs[tab];
  $("pageTitle").textContent = collections[collection]||title;
  $("thead").innerHTML = "<tr>"+cols.map(k=>"<th>"+(headings[k]||words(k))+"</th>").join("")+'<th aria-label="Open record"></th></tr>';
  $("tbody").innerHTML = visible.map((r,i)=>"<tr>"+cols.map(k=>
    '<td data-label="'+(headings[k]||words(k))+'">'+(k.endsWith("status") ? status(r[k]) : esc(display(r,k)))+"</td>"
  ).join("")+'<td><button data-row="'+i+'" aria-label="Open '+esc(r[cols[0]])+'">Open</button></td></tr>').join("");
  $("count").textContent = (rows.length ? (start+1)+"–"+(start+visible.length)+" of " : "")+rows.length+
    (state[tab].length>=1000 ? " · first 1,000 loaded" : "");
  $("empty").hidden = !!visible.length || !ready;
  $("empty").textContent = collection?"No active templates match. Select Definitions to see all templates.":state[tab].length ? "No matches. Try a different search or filter." : "No records to show.";
  $("prevPage").disabled = page===0;
  $("nextPage").disabled = start+size>=rows.length;
}
function show(title,content="") {
  if (!drawer.classList.contains("open")) {
    returnTo=document.activeElement;
    drawer.classList.add("open");
    if (drawer.showModal) drawer.showModal();
    else drawer.setAttribute("open","");
  }
  $("drawerTitle").textContent=title;
  body.innerHTML=content;
  drawer.scrollTop=0;
  dirty=false;
  editor=null;
  message();
}
function closeDrawer() {
  if (dirty && $("discardEdits")) return;
  if (dirty) {
    message("Discard the unsaved changes? ");
    $("drawerStatus").insertAdjacentHTML("beforeend",'<button id="discardEdits">Discard</button> <button id="keepEditing">Keep editing</button>');
    $("discardEdits").onclick=()=>{dirty=false;closeDrawer();};
    $("keepEditing").onclick=()=>message();
    return;
  }
  if (pending?.type==="VIEW") finish();
  dirty=false;
  drawer.classList.remove("open");
  if (drawer.close) drawer.close();
  else drawer.removeAttribute("open");
  body.innerHTML="";
  editor=null;
  returnTo?.focus();
}
function openRow(row) {
  show(row.document_number || row.name || row[tabs[tab][1]] || "Record");
  if (tab==="instances") return request("VIEW",{documentId:row.id});
  if (tab==="definitions") return request("VIEW",{code:row.code});
  body.innerHTML="<div>"+Object.keys(row).filter(k=>k!=="id" && row[k]!=null)
    .map(k=>pair(headings[k]||words(k),display(row,k))).join("")+"</div>";
}
function newDraft() {
  const defs = state.definitions.filter(r=>r.active && (!r.requires_booking_facts || state.canConfigure));
  show("New document",'<form id="createDocument"><label>Definition<select id="newCode" required>'+
    option("","Choose a definition")+defs.map(r=>option(r.code,r.code+" · "+r.name)).join("")+
    '</select></label><div id="templateInfo" class="muted"></div><label>Booking cart ID<input id="newBooking" maxlength="160" pattern="[a-zA-Z0-9_\\-]+" autocomplete="off"></label>'+
    '<label id="newLanguageBox" hidden>Language<select id="newLanguage"></select></label><label>Service ID (optional)<input id="newService" maxlength="160"></label>'+
    '<p class="muted">The document will be created at '+esc(state.station)+'. A linked customer form needs a valid booking.</p>'+
    '<button class="primary">Create draft</button></form>');
  $("newCode").onchange=()=>{
    const d = defs.find(x=>x.code===$("newCode").value);
    $("templateInfo").textContent = d ? "Version "+d.template_version+" · "+(d.field_count ? d.field_count+" fields" :
      "No managed fields. Configure the definition before creating an editable form.") : "";
    $("newLanguageBox").hidden=!!d?.booking_required||!d?.languages?.length;
    $("newLanguage").innerHTML=(d?.languages||[]).map(k=>option(k,({en:"English",sv:"Svenska",no:"Norsk",da:"Dansk",fi:"Suomi"})[k])).join("");
    $("newBooking").required=!!d?.booking_required;
    $("newBooking").parentElement.firstChild.textContent=d?.booking_required ? "Booking cart ID (required)" : "Booking cart ID (optional)";
  };
  $("createDocument").onsubmit=e=>{
    e.preventDefault();
    const def=defs.find(x=>x.code===$("newCode").value);
    if (def) request("CREATE",{documentCode:def.code,expectedTemplateVersion:def.template_version,
      language:$("newLanguage").value,bookingId:$("newBooking").value.trim(),serviceId:$("newService").value.trim()});
  };
}
function fieldCard(field,index,canShare) {
  const choice=field.type==="choice",text=field.type==="string";
  return '<div class="field-card" data-index="'+index+'"><div class="field-head"><h3>Field '+(index+1)+'</h3><div class="buttons">'+
    '<button type="button" data-move="-1" aria-label="Move up"'+(!index?" disabled":"")+'>↑</button>'+
    '<button type="button" data-move="1" aria-label="Move down"'+(index+1===editor.fields.length?" disabled":"")+'>↓</button>'+
    '<button type="button" data-remove class="danger">Remove</button></div></div>'+
    '<label>Field label<input required data-prop="label" maxlength="120" value="'+esc(field.label)+'"></label>'+
    '<div class="two"><label>Answer type<select data-prop="type">'+Object.entries(typeNames).map(([v,l])=>option(v,l,field.type)).join("")+
    '</select></label><label>Answered by<select data-prop="audience">'+option("staff","Staff only",field.audience)+
    (canShare?option("customer","Booking customer",field.audience):"")+'</select></label></div>'+
    (text?'<label>Character limit<input required type="number" min="1" max="4000" data-prop="maxLength" value="'+esc(field.maxLength??500)+'"></label>':"")+
    (choice?'<label>Choices (one per line)<textarea required data-prop="options" rows="4">'+esc(field.options.join("\n"))+'</textarea></label>':"")+
    '<label class="check"><input type="checkbox" data-prop="required"'+(field.required?" checked":"")+'>Required</label></div>';
}
function drawFields() {
  $("fieldRows").innerHTML=editor.fields.map((f,i)=>fieldCard(f,i,editor.definition.customer_instance_access==="SECURE_MEMBER_OR_ACCESS_CODE")).join("");
  $("addField").disabled=editor.fields.length>=60;
  $("saveTemplate").disabled=!editor.fields.length;
}
function fieldSummary(fields) {
  return fields.map(f=>pair(f.label,typeNames[f.type]+" · "+words(f.audience)+(f.required?" · Required":"")+
    (f.type==="choice"?" · "+f.options.join(", "):f.type==="string"?" · "+f.maxLength+" characters":""))).join("") ||
    '<p class="muted">No managed fields.</p>';
}
function log(history,definition=false) {
  return '<details><summary>Version history</summary><ol class="log">'+history.map(h=>
    '<li><strong>v'+esc(h.version)+' · '+esc(definition?"Replaced":words(actions[h.action]||h.action)+" · "+words(h.status))+'</strong>'+
    '<p>'+esc(date(h.at))+(h.by?" · "+esc(h.by):"")+'</p>'+(h.reason?"<p>"+esc(h.reason)+"</p>":"")+
    (definition?fieldSummary(h.fields):"")+'</li>').join("")+'</ol>'+
    (!history.length?'<p class="muted">No earlier revisions.</p>':"")+
    (history.length===51?'<p class="muted">Showing the latest 50 earlier revisions.</p>':"")+'</details>';
}
function definitionView(data) {
  const d=data.definition;
  show(d.name);
  editor=data;
  body.innerHTML='<div>'+pair("Definition",d.code)+pair("Current version",d.template_version)+pair("Owner",d.owner)+
    pair("Customer access",d.customer_instance_access==="SECURE_MEMBER_OR_ACCESS_CODE"?"Linked bookings":"Staff only")+'</div>'+
    (data.mappings.length?'<section><h3>Source fields · read only</h3>'+data.mappings.map(m=>pair(m.field_name,m.required?"Required":"Optional")).join("")+'</section>':"")+
    (data.canConfigure ? note("Changes apply to new documents. Existing drafts and issued copies keep their original fields.")+
      '<form id="templateEditor"><div id="fieldRows" class="stack"></div><button type="button" id="addField">+ Add field</button>'+
      '<section><h3>Before issuance</h3>'+
      '<label class="check"><input id="requireSignature" type="checkbox"'+(data.requirements?.signature?' checked':'')+'>Booking member signature</label>'+
      '<label class="check"><input id="requireApproval" type="checkbox"'+(data.requirements?.approval?' checked':'')+'>Independent administrator approval</label>'+
      note("Signatures require a customer field and a linked booking. Approval must come from someone other than the creator or preparer.")+'</section>'+
      '<label>Reason for this revision<textarea id="revisionReason" required maxlength="400" placeholder="Describe what changed and why"></textarea></label>'+
      '<button class="primary" id="saveTemplate">Save new version</button></form>' :
      note(d.configurable?"A document administrator can edit these fields.":"This definition is read only in Document Control.")+
      '<div>'+fieldSummary(data.fields)+'</div>')+log(data.history,true);
  if (!data.canConfigure) return;
  drawFields();
  $("addField").onclick=()=>{
    dirty=true;
    editor.fields.push({key:"form_"+crypto.randomUUID().replaceAll("-",""),label:"",type:"string",audience:"staff",required:false,options:[],maxLength:500});
    drawFields();
    $("fieldRows").lastElementChild.querySelector("input").focus();
  };
  $("fieldRows").oninput=e=>{
    const prop=e.target.dataset.prop;
    if (!prop) return;
    const i=Number(e.target.closest("[data-index]").dataset.index);
    const value=e.target.value;
    const field=editor.fields[i];
    field[prop]=prop==="required" ? e.target.checked : prop==="options" ? value.split("\n") : prop==="maxLength" ? Number(value) : value;
    if (prop==="type") {
      if (value==="string" && field.maxLength==null) field.maxLength=500;
      drawFields();
      $("fieldRows").children[i].querySelector('[data-prop="type"]').focus();
    }
  };
  $("fieldRows").onclick=e=>{
    const button=e.target.closest("button");
    if (!button) return;
    const i=Number(button.closest("[data-index]").dataset.index);
    const [field]=editor.fields.splice(i,1);
    if (button.dataset.move) editor.fields.splice(i+Number(button.dataset.move),0,field);
    dirty=true;
    drawFields();
  };
  $("templateEditor").onsubmit=e=>{
    e.preventDefault();
    const fields=editor.fields.map(f=>({...f,options:f.options.map(v=>v.trim()).filter(Boolean)}));
    const requirements={approval:$("requireApproval").checked,signature:$("requireSignature").checked};
    if(requirements.signature && !fields.some(f=>f.audience==="customer"))return message("Add a customer field before requiring a booking signature.",true);
    request("SAVE_DEFINITION",{code:d.code,fields,requirements,reason:$("revisionReason").value.trim(),
      expectedTemplateVersion:d.template_version,expectedUpdatedAt:d.updated_at});
  };
}
function answer(field,writable,cell) {
  const value=field.value;
  if (!writable || field.locked || field.audience!=="staff") {
    return pair(field.label+(field.required?" *":"")+" · "+(field.locked?"Source":words(field.audience)),
      value===true?"Yes":value===false?"No":value==null || value===""?"Unanswered":value);
  }
  const attr=' data-answer="'+esc(field.key)+'" data-type="'+esc(field.type)+'"'+(field.required?" required":"");
  let control;
  if (field.type==="choice" || field.type==="boolean") {
    const options=field.type==="choice"?field.options:[true,false];
    control='<select'+attr+'>'+option("","Choose an answer")+options.map(v=>option(String(v),
      v===true?"Yes":v===false?"No":v,value==null?null:String(value))).join("")+'</select>';
  } else if (field.type==="string" && cell && cell.box!=="long") {
    control='<input'+attr+' type="text" maxlength="'+esc(field.maxLength)+'" value="'+esc(value)+'">';
  } else if (field.type==="string") {
    control='<textarea'+attr+' maxlength="'+esc(field.maxLength)+'">'+esc(value)+'</textarea>';
  } else {
    control='<input'+attr+' type="'+(field.type==="date"?"date":"number")+'" step="'+(field.type==="number"?"any":"1")+'" value="'+esc(value)+'">';
  }
  return "<label>"+esc(field.label)+(field.required?" *":"")+control+"</label>";
}
function executionPanel(data) {
  const {signature,approval,delivery=[]}=data.execution||{};
  const d=data.document;
  const entries=[
    signature?pair("Signed by",signature.name+" · Revision "+signature.revision+" · "+date(signature.at)):"",
    approval?pair("Approved by",approval.by+" · "+date(approval.at)):"",
    d.status==="WAITING_FOR_SIGNATURE"?note("The booking member can review and sign in Travel documents."):"",
    d.status==="WAITING_FOR_APPROVAL"&&!data.actions.includes("APPROVE")?note("Waiting for an independent document administrator."):"",
    ...delivery.map(row=>pair("Member portal · v"+row.version,
      (row.status==="BROWSER_RECEIVED"?"Received by browser":"Prepared only")+" · "+date(row.at)))
  ].filter(Boolean);
  return entries.length?"<section><h3>Sign-off and delivery</h3>"+entries.join("")+"</section>":"";
}
function instanceView(data) {
  const d=data.document, allowed=data.actions;
  show(d.document_number);
  const guarded=["RETURN","REVOKE","ARCHIVE","CANCEL","APPROVE","REJECT"];
  const writable=allowed.includes("SAVE");
  const controls=allowed.map(a=>'<button type="button" data-action="'+a+'"'+(a==="ISSUE"?' data-issue="true"':"")+
    ' class="'+(guarded.includes(a)&&a!=="APPROVE"?"danger":a==="SAVE" && allowed.length>1?"":"primary")+'">'+(a==="READY"&&(d.requires_approval||d.requires_signature)?"Request sign-off":actions[a])+'</button>').join("");
  body.innerHTML='<section><div class="field-head"><h3>'+esc(data.name)+'</h3>'+status(d.status)+'</div>'+
    pair("Version",d.version)+(data.template?pair("Form version",data.template):"")+pair("Booking",d.booking_id||"Unlinked")+
    pair("Station",d.station_code)+pair("Updated",date(d.updated_at))+'</section>'+
    (d.requires_signature||d.requires_approval?note("Issuance blocked pending "+[d.requires_approval?"approval":"",d.requires_signature?"signature":""].filter(Boolean).join(" and ")+".",true):"")+
    executionPanel(data)+
    (data.missingMappings.length?note("Missing source values · "+data.missingMappings.join(", "),true):"")+
    (!data.fields.length?note("This record has no editable form. New fields apply only to new documents."):"")+
    (data.fields.some(f=>f.audience==="customer") && d.status==="DRAFT"?note("The booking customer must submit this draft before staff review."):"")+
    '<form id="answers"><div id="documentFields" class="stack"></div>'+
    '<div class="buttons">'+(data.canDownload?'<button type="button" id="staffPdf">Download staff PDF</button>':"")+controls+'</div><div id="reasonPanel" hidden class="stack"><label>Reason for the change<textarea id="actionReason" maxlength="400"></textarea></label>'+
    '<div class="buttons"><button type="button" class="danger" id="confirmAction"></button><button type="button" id="back">Go back</button></div></div></form>'+
    log(data.history);
  const fields=$("documentFields");
  if(window.SkandiForm?.applies(data.layout)){
    window.SkandiForm.mount(fields,{layout:data.layout,fields:data.fields,sections:data.layout.sections,
      number:d.document_number,version:data.template,title:data.name,mode:"Staff copy",
      answer:(field,cell)=>{
        const wrap=document.createElement("div");
        wrap.innerHTML=answer(field,writable,cell);
        return wrap.firstElementChild;
      }});
  }else{
    fields.innerHTML=(data.layout?.sections||[]).map((s,i)=>'<section data-reference="'+esc(s.anchor||"")+'"><h3>'+(i+1)+'. '+esc(s.title)+'</h3><div class="document-rich-content">'+(s.bodyHtml?window.SkandiForm.richHtml(s.bodyHtml):esc(s.body).replace(/\n/g,'<br>'))+'</div></section>').join("")+
      data.fields.map((f,i)=>{
        const group=data.layout?.grid?.[f.key]?.group;
        return (group&&group!==data.layout?.grid?.[data.fields[i-1]?.key]?.group?'<h3>'+esc(group)+'</h3>':'')+answer(f,writable);
      }).join("");
    window.SkandiForm?.decorateRecord?.(fields,{layout:data.layout,number:d.document_number,version:data.template,mode:"Staff copy"});
  }
  const stamp={documentId:d.id,expectedVersion:d.version,expectedUpdatedAt:d.updated_at};
  if ($("staffPdf")) $("staffPdf").onclick=()=>request("PDF",stamp);
  $("answers").onsubmit=e=>e.preventDefault();
  $("back").onclick=()=>{$("reasonPanel").hidden=true;};
  $("answers").onclick=e=>{
    const action=e.target.dataset.action;
    if (!allowed.includes(action)) return;
    if (guarded.includes(action)) {
      $("reasonPanel").hidden=false;
      $("actionReason").focus();
      $("confirmAction").className=action==="APPROVE"?"primary":"danger";
      $("confirmAction").textContent="Confirm · "+actions[action];
      $("confirmAction").onclick=()=>{
        const reason=$("actionReason").value.trim();
        if (!reason) return message("Enter a reason before confirming.",true);
        request("CHANGE",{...stamp,action,reason});
      };
      return;
    }
    if (action==="ISSUE") return request("ISSUE",stamp);
    const fields={};
    for (const node of body.querySelectorAll("[data-answer]")) {
      if ((action!=="SAVE" || node.value || node.validity.badInput) && !node.reportValidity()) return;
      const value=node.value,type=node.dataset.type;
      fields[node.dataset.answer]=value===""?null:type==="boolean"?value==="true":
        ["integer","number"].includes(type)?Number(value):value;
    }
    request("CHANGE",{...stamp,action,fields});
  };
}
function switchTab(next,filter="") {
  collection=filter;
  tab=next;
  document.querySelectorAll(".dc [data-tab]").forEach(b=>{
    if (b.dataset.tab===tab) b.setAttribute("aria-current","page");
    else b.removeAttribute("aria-current");
  });
  filters(true);
}
document.querySelectorAll(".dc [data-tab]").forEach(b=>b.onclick=()=>{
  if (!ready || pending?.write) return;
  switchTab(b.dataset.tab);
  request("TAB",{tab});
});
$("tbody").onclick=e=>{
  const b=e.target.closest("[data-row]");
  if (b && !pending?.write) openRow(visible[Number(b.dataset.row)]);
};
for (const id of ["search","category","statusFilter","stationFilter"]) $(id).oninput=()=>{page=0;render();};
$("prevPage").onclick=()=>{page--;render();};
$("nextPage").onclick=()=>{page++;render();};
$("refreshBtn").onclick=()=>request("READY");
$("newBtn").onclick=newDraft;
$("staffDocumentDrawerClose").onclick=closeDrawer;
drawer.oncancel=e=>{e.preventDefault();closeDrawer();};
body.addEventListener("input",()=>{dirty=true;});

window.addEventListener("message",e=>{
  if (e.source!==window.parent) return;
  let m=e.data;
  if (typeof m==="string") {try {m=JSON.parse(m);} catch {return;}}
  if (m?.source!==PARENT || !pending || (m.requestId!=null && m.requestId!==pending.id)) return;
  const p=m.payload || {};
  const replies={PDF:"PDF_RESULT",READY:"BOOTSTRAP",TAB:"DATA",REFRESH:"DATA",VIEW:"OPEN_VIEWER",CREATE:"CREATED",ISSUE:"SAVED",CHANGE:"SAVED",SAVE_DEFINITION:"SAVED"};
  const operation=pending.type,stamp=pending.stamp;
  if (m.type==="DOCUMENT_CONTROL_ERROR") {
    finish();
    message(p.message || "The action could not be confirmed.",true);
    return;
  }
  if (m.type!=="DOCUMENT_CONTROL_"+replies[operation]) return;
  finish();
  message();
  if (operation==="PDF") {
    try {
      if (p.documentId!==stamp.documentId || p.version!==stamp.expectedVersion || !drawer.classList.contains("open"))return;
      const bytes=Uint8Array.from(atob(p.base64),c=>c.charCodeAt(0));
      if(String.fromCharCode(...bytes.slice(0,5))!=="%PDF-")throw new Error();
      const link=document.createElement("a");
      const url=URL.createObjectURL(new Blob([bytes],{type:"application/pdf"}));
      link.href=url;link.download=p.fileName;link.textContent="Save internal PDF";
      message("Internal staff copy · ");$("drawerStatus").append(link);link.click();
      setTimeout(()=>{URL.revokeObjectURL(url);link.remove();},60000);
    } catch {message("The staff PDF could not be opened. Refresh and retry.",true);}
    return;
  }
  if (operation==="READY") {
    for (const key of Object.keys(tabs)) state[key]=Array.isArray(p[key])?p[key]:[];
    state.agent=p.agent;
    state.canConfigure=p.canConfigure===true;
    state.station=p.station;
    $("agent").textContent=p.agent||"";
    $("station").textContent=p.station||"";
    ready=true;
    $("newBtn").disabled=!state.definitions.some(d=>d.active);
    filters();
    if (p.openDocumentId) request("VIEW",{documentId:p.openDocumentId});
    else if (p.templateCode||p.templateVersion) {
      switchTab("definitions");
      if (/^[A-Z0-9][A-Z0-9_-]{0,39}$/.test(p.templateCode)&&/^\d{1,6}\.\d{1,6}$/.test(p.templateVersion))
        request("VIEW",{code:p.templateCode,templateVersion:p.templateVersion});
      else message("Invalid template link. Check the current version.",true);
    } else if (Object.hasOwn(collections,p.collection)) switchTab("definitions",p.collection);
  } else if (operation==="TAB" || operation==="REFRESH") {
    if (p.tab===tab && Array.isArray(p.rows)) {state[tab]=p.rows;filters();}
  } else if (operation==="VIEW") {
    if (p.kind==="definition") definitionView(p);
    else if (p.kind==="instance") instanceView(p);
    else message("The Wix page needs the updated Document Control integration.",true);
  } else {
    if (!p.ok || !(p.definition || p.document)) return message("Refresh to verify the saved record.",true);
    dirty=false;
    closeDrawer();
    if (p.definition) {
      state.definitions=state.definitions.map(r=>r.code===p.definition.code?p.definition:r);
      filters();
      message(p.definition.code+" · Saved version "+p.definition.template_version+".");
    } else {
      state.instances=[p.document,...state.instances.filter(r=>r.id!==p.document.id)];
      if (operation==="CREATE") switchTab("instances");
      else filters();
      message(p.document.document_number+" · "+words(p.document.status)+" · Version "+p.document.version+" saved.");
      if (operation==="CREATE" && tab==="instances") openRow(p.document);
    }
  }
});
request("READY");
})();
