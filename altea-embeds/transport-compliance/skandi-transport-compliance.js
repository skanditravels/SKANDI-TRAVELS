(() => {
"use strict";
const SOURCE="SKANDI_TRANSPORT_COMPLIANCE_CONTROL", PARENT="SKANDI_WIX_PARENT";
const $=id=>document.getElementById(id);
const label=value=>String(value||"").replaceAll("_"," ").toLowerCase().replace(/^./,c=>c.toUpperCase());
const esc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
let subjects=[],records=[],requirements=[],selected=null,asOf="",pending=null,seq=0,confirmed=false;
function feedback(text,error=false){
  $("feedback").textContent=text;
  $("feedback").classList.toggle("error",error);
}
function unlock(){
  clearTimeout(pending?.timer);
  pending=null;
  document.querySelectorAll(".compliance-grid, #refreshBtn").forEach(el=>el.removeAttribute("inert"));
  $("refreshBtn").disabled=false;
}
function fail(message){
  const action=pending?.action;
  unlock();
  if (action==="REFRESH" || action==="READY") {
    subjects=[]; records=[]; requirements=[]; selected=null;
    $("review").replaceChildren();
    $("subjects").replaceChildren();
    $("requirements").replaceChildren();
    $("dispatchState").textContent="Unavailable";
    $("subjectTitle").textContent="Register unavailable";
  }
  if ($("reviewError")) $("reviewError").textContent=message;
  else feedback((confirmed?"Verification saved. ":"")+message,true);
}
function post(action,payload={}){
  if(pending)return;
  const requestId=++seq;
  pending={action,id:requestId,timer:setTimeout(()=>fail("No confirmation received. Refresh the register before retrying."),20000)};
  $("refreshBtn").disabled=true;
  document.querySelector(".compliance-grid").setAttribute("inert","");
  feedback(action==="VERIFY"?"Saving verification…":action==="OPEN"?"Opening requirement…":"Loading register…");
  window.parent.postMessage({source:SOURCE,type:"TRANSPORT_COMPLIANCE_"+action,payload,requestId,timestamp:new Date().toISOString()},"*");
}
function same(a,b){return a && b && a.id===b.id && a.type===b.type;}
function applicable(q){return selected && (!q.subjectTypes.length || q.subjectTypes.includes("ALL") || q.subjectTypes.includes(selected.type));}
function evidence(q){
  return records.find(r=>r.subject_id===selected.id && r.subject_type===selected.type && r.requirement_code===q.code);
}
function renderSubjects(){
  const search=$("subjectSearch").value.trim().toLowerCase();
  $("subjects").innerHTML=subjects.map((s,i)=>{
    if(![s.name,s.id,s.station,s.type].some(v=>String(v||"").toLowerCase().includes(search)))return "";
    return '<button data-subject="'+i+'" aria-pressed="'+!!same(s,selected)+'" class="'+(same(s,selected)?"active":"")+'"><strong>'+
      esc(s.name||s.id)+'</strong><span>'+esc([label(s.type),s.station].filter(Boolean).join(" · "))+'</span></button>';
  }).join("") || '<p class="empty">'+(subjects.length?"No matching subjects.":"No registered subjects. You can still review the requirements.")+'</p>';
}
function renderRequirements(){
  $("subjectTitle").textContent=selected?[label(selected.type),selected.name].join(" · "):"Requirement catalog";
  $("dispatchState").textContent=!selected?"Read only":selected.dispatchBlocked?"Review required":"Evidence current";
  $("dispatchState").className="status "+(!selected?"":selected.dispatchBlocked?"warn":"ok");
  $("filter").disabled=!selected;
  $("requirements").innerHTML=requirements.map((q,i)=>{
    if(selected && !applicable(q))return "";
    const record=selected?evidence(q):null, status=record?.effectiveStatus || "MISSING";
    const valid=["VALID","VERIFIED"].includes(status),filter=$("filter").value;
    if(selected && ((filter==="verified" && !valid) || (filter==="attention" && valid) ||
       (filter==="unclassified" && q.subjectTypes.length)))return "";
    const details=[q.code,q.authority,q.jurisdiction].filter(Boolean).join(" · ");
    return '<div class="req"><div><strong>'+esc(q.name)+'</strong><p>'+esc(details)+'</p>'+
      (selected?'<p><span class="status '+(valid?"ok":status==="EXPIRED"?"bad":"warn")+'">'+esc(label(status))+'</span>'+
      (record?.expires_at?" · Expires "+esc(record.expires_at):"")+'</p>':"")+
      (!q.subjectTypes.length?'<p>Check applicability for this subject and service.</p>':"")+
      (!selected?'<p>'+esc(q.notes)+'</p>':"")+'</div>'+
      (selected?'<button data-req="'+i+'">Review</button>':"")+'</div>';
  }).join("") || '<p class="empty">No matching requirements.</p>';
}
function openRecord(payload){
  const q=requirements.find(r=>r.code===payload.requirementCode);
  if(!same(payload.subject,selected) || !q || !applicable(q))return fail("Refresh and select the requirement again.");
  const rec=evidence(q);
  const url=/^https:\/\/[^\s]+$/i.test(q.sourceUrl||"")?q.sourceUrl:"";
  $("review").innerHTML='<form id="reviewEvidence"><h2 tabindex="-1" id="reviewTitle">'+esc(q.name)+'</h2>'+
    '<p>'+esc([q.code,q.authority,label(q.evidenceType)].filter(Boolean).join(" · "))+'</p>'+
    (q.notes?'<p>'+esc(q.notes)+'</p>':"")+
    (url?'<p><a target="_blank" rel="noopener noreferrer" href="'+esc(url)+'">View source</a></p>':"")+
    (rec?'<p>'+esc([label(rec.effectiveStatus),rec.verified_by,rec.verified_at?.slice(0,10)].filter(Boolean).join(" · "))+'</p>':"")+
    '<label>Evidence reference<input id="reference" required maxlength="160" autocomplete="off" value="'+esc(rec?.reference_number)+'"></label>'+
    '<div class="dates"><label>Issued on (optional)<input id="issued" type="date" max="'+esc(asOf)+'" value="'+esc(rec?.issued_at)+'"></label>'+
    '<label>Expires on<input id="expires" type="date" required min="'+esc(asOf)+'" value="'+esc(rec?.expires_at)+'"></label></div>'+
    '<label class="check"><input type="checkbox" id="noExpiry">The evidence has no expiry date</label>'+
    '<label class="check"><input type="checkbox" required id="checked">I reviewed the evidence and confirmed this requirement applies to the selected subject.</label>'+
    '<div id="reviewError" role="alert"></div><div class="actions"><button class="primary" type="submit">Verify evidence</button>'+
    '<button type="button" id="cancelReview">Cancel</button></div></form>';
  $("reviewTitle").focus();
  $("reviewTitle").scrollIntoView?.({block:"center"});
  $("noExpiry").onchange=()=>{$("expires").disabled=$("noExpiry").checked;};
  $("cancelReview").onclick=()=>{$("review").replaceChildren();};
  $("reviewEvidence").onsubmit=e=>{
    e.preventDefault();
    $("reviewError").textContent="";
    post("VERIFY",{subject:{id:selected.id,type:selected.type},requirementCode:q.code,
      referenceNumber:$("reference").value.trim(),issuedAt:$("issued").value||null,
      expiresAt:$("noExpiry").checked?null:$("expires").value,noExpiry:$("noExpiry").checked,
      evidenceReviewed:$("checked").checked,expectedId:rec?.id??null,expectedVerifiedAt:rec?.verified_at??null});
  };
}
$("subjectSearch").oninput=renderSubjects;
$("filter").onchange=renderRequirements;
$("subjects").onclick=e=>{
  const b=e.target.closest("[data-subject]");
  if(!b || pending)return;
  selected=subjects[Number(b.dataset.subject)];
  $("review").replaceChildren();
  renderSubjects();
  renderRequirements();
};
$("requirements").onclick=e=>{
  const b=e.target.closest("[data-req]");
  if(b && selected)post("OPEN",{subject:{type:selected.type,id:selected.id},requirementCode:requirements[Number(b.dataset.req)].code});
};
$("refreshBtn").onclick=()=>post("REFRESH");
window.addEventListener("message",e=>{
  if(e.source!==window.parent || !pending)return;
  let m=e.data;
  if(typeof m==="string"){try{m=JSON.parse(m);}catch{return;}}
  if(m?.source!==PARENT || m.requestId!==pending.id)return;
  const p=m.payload||{};
  if(m.type==="TRANSPORT_COMPLIANCE_ERROR")return fail(p.message||"Refresh and try again.");
  const reply={READY:"LOAD",REFRESH:"LOAD",OPEN:"OPEN_RECORD",VERIFY:"VERIFIED"}[pending.action];
  if(m.type!=="TRANSPORT_COMPLIANCE_"+reply)return;
  unlock();
  feedback("");
  if(reply==="OPEN_RECORD")return openRecord(p);
  if(reply==="VERIFIED"){
    if(!p.ok || !p.record?.id)return fail("Verification was not confirmed. Refresh before retrying.");
    confirmed=true;
    $("review").replaceChildren();
    post("REFRESH");
    return;
  }
  if(![p.subjects,p.records,p.requirements].every(Array.isArray))return fail("Incomplete register. Refresh to retry.");
  subjects=p.subjects;
  records=p.records;
  requirements=p.requirements;
  asOf=p.asOf;
  selected=subjects.find(s=>same(s,selected)) || subjects[0] || null;
  $("review").replaceChildren();
  renderSubjects();
  renderRequirements();
  feedback((confirmed?"Verification saved. ":"")+"Register date · "+asOf+" (UTC).");
  confirmed=false;
});
post("READY");
})();
