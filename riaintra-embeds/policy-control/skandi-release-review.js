// Shared, read-only version comparison for authored designs and controlled policies.
(()=>{
"use strict";
const esc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const dialog=document.getElementById("releaseHistory");
const events={RESTORE:"Earlier wording restored to draft",REMIND:"Review reminder",DEADLINE:"Review deadline changed",CREATE:"Draft created",REVISE:"Revision opened",SUBMIT:"Sent for review",COMMENT:"Comment",
  RECALL:"Recalled for editing",RETURN:"Changes requested",APPROVE:"Approved",SCHEDULE:"Publication scheduled",
  UNSCHEDULE:"Schedule cancelled",STAGE:"Staged in DocuNet",PUBLISH:"Published",WITHDRAW:"Withdrawn",
  ARCHIVE:"Archived",RELEASE_FAILED:"Release needs attention",LANGUAGES:"Translation approved"};
const labels={title:"Title",code:"Document code",documentId:"Document ID",owner:"Owner",category:"Category",
  profile:"Design profile",language:"Original language",style:"Layout",brand:"Brand",approval:"Individual approval",signature:"Signature",
  booking:"Booking access",requiresAcknowledgement:"Acknowledgement",acknowledgementRequired:"Acknowledgement",
  effectiveDate:"Effective date",expiresOn:"Expiry date",revision:"Revision",version:"Version",summary:"Summary",
  instructions:"Instructions",completedBy:"Completed by",returnTo:"Return to",confidential:"Confidential",
  classification:"Classification",reference:"Reference",recipient:"Recipient",contact:"Contact",
  services:"Services",audiences:"Audiences",markets:"Markets",toc:"Table of contents",footerStyle:"Footer style",
  footerText:"Footer",scope:"Audience",reviewDate:"Review date",slug:"Link",publicType:"Public category",
  sortOrder:"Sort order",featured:"Featured",reviewMode:"Review cycle",reviewIntervalMonths:"Review interval",hold:"Held from publication"};
function plain(html){
  const t=document.createElement("template");
  t.innerHTML=String(html||"").replace(/<img\b[^>]*>/gi," [Image] ").replace(/<br\s*\/?>|<\/(?:p|div|li|tr)>/gi,"\n").replace(/<\/t[dh]>/gi,"  ");
  return t.content.textContent.trim();
}
function value(v){
  if(typeof v==="boolean")return v?"Yes":"No";
  if(Array.isArray(v))return v.join(" · ");
  return String(v??"");
}
function fields(d,shared){
  const result=new Map();
  function add(id,label,text,raw=text){
    if((text==null||text==="")&&!raw)return;
    result.set(id,{label,text:value(text),raw:value(raw)});
  }
  function part(code,edition){
    const prefix=code?code.toUpperCase()+" · ":"",key=code+"/";
    for(const [prop,label] of Object.entries(labels)){
      if(prop==="toc"&&Array.isArray(edition.toc))continue;
      add(key+prop,prefix+label,edition[prop]??edition.header?.[prop]);
    }
    for(const [prop,v] of Object.entries(edition.issuerDetails||{}))
      add(key+"issuer/"+prop,prefix+(prop==="fontSize"?"Body font size (pt)":"Issuer · "+prop),v);
    if(edition.introductionHtml)add(key+"intro",prefix+"Introduction",plain(edition.introductionHtml),edition.introductionHtml);
    function sections(items,path=""){
      (items||[]).forEach((s,i)=>{
        const number=path+(i+1);
        const base=key+"section/"+(s.id||shared.has(s.reviewId)&&s.reviewId||number);
        const name=prefix+"Section "+number;
        add(base+"/title",name+" · Heading",s.title);
        add(base+"/text",name+" · Text",s.bodyHtml?plain(s.bodyHtml):s.body,s.bodyHtml||s.body);
        add(base+"/layout",name+" · Position and style",[number,s.format||"heading",Number(s.depth||0)+1]);
        if(s.repeat)add(base+"/table",name+" · Booking table",[s.repeat.source,...s.repeat.columns,s.repeat.required?"Required":"Optional"]);
        if(s.standalone)add(base+"/standalone",name+" · Separate page",true);
        if(s.shared)add(base+"/shared",name+" · Shared content","Version "+s.shared.revision,s.shared.id+"/"+s.shared.revision);
        if(s.anchor)add(base+"/anchor",name+" · Reference",s.anchor);
        if(s.when)add(base+"/condition",name+" · Display rule",[s.when.source,s.when.op,s.when.value].filter(Boolean));
        sections(s.children,number+".");
      });
    }
    sections(edition.sections);
    for(const [index,f] of (d.fields||[]).entries()){
      const item=code?edition.fields?.[f.key]:f;
      if(!item)continue;
      const id=key+"field/"+f.key+"/",name=prefix+(f.label||f.key);
      for(const [prop,label] of Object.entries({label:"Label",group:"Group",type:"Type",audience:"Audience",required:"Required",
        source:"Data source",options:"Choices",box:"Format",afterSection:"After section",maxLength:"Maximum length",width:"Width"}))
        add(id+prop,name+" · "+label,item[prop]);
      if(!code)add(id+"order",name+" · Position",index+1);
    }
  }
  part("",d);
  for(const [lang,t] of Object.entries(d.translations||{}))if(!t.hold)part(lang,t);
  return result;
}
// Bound the work on large manuals. Unchanged words between separate edits
// stay legible. Very long paragraphs use a single changed range.
function marked(a,b){
  if(!a)return "—";
  if(a===b)return esc(a);
  const tokens=s=>s.match(/[\p{L}\p{N}\p{M}]+|\s+|[^\s]/gu)||[];
  const x=tokens(a),y=tokens(b);
  if(x.length<=1200&&y.length<=1200&&x.length*y.length<160000){
    const table=Array.from({length:x.length+1},()=>new Uint16Array(y.length+1));
    for(let i=x.length-1;i>=0;i--)for(let j=y.length-1;j>=0;j--)
      table[i][j]=x[i]===y[j]?1+table[i+1][j+1]:Math.max(table[i+1][j],table[i][j+1]);
    let result="",changed="",i=0,j=0;
    function flush(){
      if(changed)result+="<mark>"+esc(changed)+"</mark>";
      changed="";
    }
    while(i<x.length){
      if(x[i]===y[j]){flush();result+=esc(x[i++]);j++;}
      else if(j<y.length&&table[i][j+1]>table[i+1][j])j++;
      else changed+=x[i++];
    }
    flush();return result;
  }
  return changedRange(a,b);
}
function changedRange(a,b){
  if(!a)return "—";
  let start=0,end=0;
  while(start<a.length&&a[start]===b[start])start++;
  while(start>0&&/\S/.test(a[start-1]))start--;
  while(end<a.length-start&&end<b.length-start&&a[a.length-end-1]===b[b.length-end-1])end++;
  while(end&&/\S/.test(a[a.length-end]))end--;
  return esc(a.slice(0,start))+"<mark>"+esc(a.slice(start,a.length-end))+"</mark>"+esc(a.slice(a.length-end));
}
function differences(before,after){
  const all=[...(before.sections||[]),...(after.sections||[])];
  // Compare by stable IDs whenever both copies have them. Index fallback is
  // reserved for older designs that predate review IDs.
  const shared=new Set(all.every(s=>s.reviewId)?all.map(s=>s.reviewId):[]);
  const a=fields(before,shared),b=fields(after,shared),rows=[];
  for(const id of new Set([...b.keys(),...a.keys()])){
    const left=a.get(id),right=b.get(id);
    if(left?.raw===right?.raw)continue;
    const change=!left?"Added":!right?"Removed":left.text===right.text?"Formatting or media changed":"Changed";
    const x=left?.text||"",y=right?.text||"";
    rows.push(`<section class="rv-change"><h4>${esc((right||left).label)} <small>${change}</small></h4>
      <div><span>Earlier</span>${marked(x,y)}</div><div><span>Current</span>${marked(y,x)}</div></section>`);
  }
  return rows.length?`<h3>${rows.length} ${rows.length===1?"difference":"differences"}</h3>${rows.join("")}`:
    "<p>No differences in the compared content and settings.</p>";
}
function sectionPicker(sections,id){
  const options=[];
  function visit(items,prefix=""){
    for(const [i,s] of (items||[]).entries()){
      const key=s.id||s.reviewId,number=prefix+(i+1);
      if(key)options.push(`<option value="${esc(key)}">${esc(number+" · "+(s.title||"Untitled section"))}</option>`);
      visit(s.children,number+".");
    }
  }
  visit(sections);
  return options.length?`<label>Comment on<select id="${id}"><option value="">Whole document</option>${options.join("")}</select></label>`:"";
}
function deadline(due,remindedOn){
  const day=new Date().toISOString().slice(0,10);
  const days=Math.round((Date.parse(due)-Date.parse(day))/86400000);
  const age=days<0?"Overdue":days===0?"Due today":days===1?"Due tomorrow":days<=3?"Due soon":"Due";
  return [remindedOn&&"Reminder · "+remindedOn,due&&age+" · "+due].filter(Boolean).join(" · ");
}
function timeline(entries){
  return `<ol class="rv-timeline">${[...entries].reverse().map(e=>`<li><b>${esc(events[e.action]||e.action)}</b>
    ${esc([e.by,e.reviewer&&"→ "+e.reviewer,e.departmentName,e.fromVersion&&"From v"+e.fromVersion,e.version&&"v"+e.version,e.languages?.join(", ").toUpperCase(),
      e.due&&"Due "+e.due,e.runAt&&"Release "+e.runAt,e.scheduled&&"Scheduled job"].filter(Boolean).join(" · "))}
    ${e.section?`<strong class="rv-anchor">${esc("Section "+e.section.number+" · "+(e.section.title||"Untitled section"))}</strong>`:""}
    <time>${esc(e.at?.slice(0,16).replace("T"," "))} UTC</time>${e.comment?`<p>${esc(e.comment)}</p>`:""}</li>`).join("")}</ol>`;
}
let serial=0;
const stateNames={PUBLISHED:"Published",DRAFT:"Draft",IN_REVIEW:"In review",APPROVED:"Approved",
  STAGED:"In DocuNet review",SCHEDULED:"Scheduled",SUPERSEDED:"Superseded",WITHDRAWN:"Withdrawn",
  ARCHIVED:"Archived",PROCESSING:"Processing",EXPIRED:"Expired"};
function open({title,current,versions,load,restore,log="",truncated=false}){
  const id=++serial;
  dialog.innerHTML=`<div class="rv-title"><div><small>DOCUMENT CREATOR</small><h2 id="rvHeading">Version history</h2>
    <p>${esc(title)}</p></div><button type="button" id="rvClose">Close</button></div>
    <div class="rv-body">${versions.length?`<label>Compare the saved document with<select id="rvVersion">
      ${versions.map(v=>`<option value="${esc(v.id)}">${esc(v.label)}</option>`).join("")}</select></label>
      <div id="rvDiff" aria-live="polite"></div>
      <details id="rvRestore" hidden><summary>Restore as a new draft</summary>
        <p>The current publication stays available. Check the restored wording, dates and translations before requesting independent approval.</p>
        <label>Reason for restoring<input type="text" id="rvReason" maxlength="1000" required></label>
        <button type="button" id="rvRestoreButton">Create draft from this version</button>
        <p id="rvFeedback" role="alert"></p></details>`:"<p>No earlier linked release is available for comparison.</p>"}
      ${truncated?"<p>Only verified, linked versions are shown. Earlier history may be incomplete.</p>":""}${log}</div>`;
  const el=selector=>dialog.querySelector(selector);
  const close=el("#rvClose");
  close.onclick=()=>dialog.close();
  dialog.showModal();
  const select=el("#rvVersion");
  if(!select)return;
  const panel=el("#rvRestore"),button=el("#rvRestoreButton"),reason=el("#rvReason"),feedback=el("#rvFeedback");
  let ready=null;
  async function compare(){
    const version=select.value;
    select.disabled=true;ready=null;
    panel.open=false;panel.hidden=true;reason.value="";feedback.textContent="";
    el("#rvDiff").textContent="Loading saved version…";
    try{
      const before=await load(version);
      if(id!==serial||!dialog.open)return;
      el("#rvDiff").innerHTML=differences(before.design,before.current||current);
      if(restore&&before.restorable){
        ready=version;
        panel.hidden=false;
      }
    }catch(_){
      if(id===serial)el("#rvDiff").textContent="This version could not be compared. Close and reopen the saved record.";
    }finally{select.disabled=false;}
  }
  button.onclick=async()=>{
    if(!ready||ready!==select.value||button.disabled||!restore)return;
    if(!reason.value.trim()){feedback.textContent="Enter a reason for restoring this version.";reason.focus();return;}
    if(!window.confirm("Create a new draft from this earlier publication?"))return;
    button.disabled=select.disabled=close.disabled=true;
    dialog.oncancel=e=>e.preventDefault();
    feedback.textContent="Checking the published version…";
    try{await restore(ready,reason.value.trim());dialog.close();}
    catch(error){feedback.textContent=error.message||"The draft could not be confirmed. Reopen the document.";}
    finally{dialog.oncancel=null;button.disabled=select.disabled=close.disabled=false;}
  };
  select.onchange=compare;
  compare();
}
function creatorHistory(row,result,request,restore){
  const versions=result.history.slice(1).map(v=>({id:v.id,
    label:["Version "+v.version,stateNames[v.status],v.updatedAt.slice(0,10)].filter(Boolean).join(" · ")}));
  const log=result.history.map(v=>`<details class="rv-log" ${v.id===row.id?"open":""}>
    <summary>${esc([v.version?"v"+v.version:"",stateNames[v.id===row.id?row.status:v.status]||"Saved version",v.updatedAt.slice(0,10),v.title].filter(Boolean).join(" · "))}</summary>
    ${v.events.length?timeline(v.events):"<p>No private event details are available for this version.</p>"}</details>`).join("");
  open({title:row.title,current:row.design,versions,log,truncated:result.truncated,
    load:async versionId=>({...await request(versionId),restorable:true}),restore});
}
function policyHistory(p,revisions,request,restore){
  const current={...p,...p.editions,issuerDetails:p.editions?.letterhead};
  const versions=[];
  if(p.replacement)versions.push({id:"@published",label:"Currently published · v"+p.replacement.version});
  for(const v of revisions){
    if(v.action==="PUBLISHED"&&v.version_from&&v.version_from!==v.version_to)
      versions.push({id:"prior:"+v.revision_id,label:"Previous publication · v"+v.version_from+" · "+(v.created_at||"").slice(0,10)});
    versions.push({id:v.revision_id,label:[v.version_to&&"v"+v.version_to,v.action,v.created_at?.slice(0,16).replace("T"," "),v.created_by_name].filter(Boolean).join(" · ")});
  }
  const resolve=id=>[id.replace(/^prior:/,""),id.startsWith("prior:")];
  open({title:p.title,current,versions,load:id=>request(...resolve(id)),
    restore:restore?(id,reason)=>restore(...resolve(id),reason):null});
}
const states={
  ready:"Ready",staged:"Staged",scheduled:"Scheduled",attention:"Needs attention",
  available:"Available",conditional:"Conditional",restricted:"Restricted",unlinked:"Not linked"
};
function destination(item) {
  let link="";
  try {
    const url=new URL(item.href);
    if(url.protocol==="https:"&&!url.username&&!url.password)
      link=`<a href="${esc(url.href)}" rel="noopener noreferrer" target="_blank">Open ${esc(item.name)}<svg aria-hidden="true" width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M3 13 13 3M4 3h9v9"/></svg></a>`;
  } catch { /* No reader link until the active revision is confirmed. */ }
  return `<li><div><strong>${esc(item.name)}</strong><span data-state="${esc(item.status)}">${esc(states[item.status])}</span></div>
    <p>${esc(item.detail)}</p>${link}</li>`;
}
function distribution(report) {
  if(!report?.checks?.length||!report?.destinations?.length)throw Error("CREATOR_UNCONFIRMED");
  const time=value=>new Date(value).toLocaleString("en-GB",{dateStyle:"medium",timeStyle:"short"});
  const evidence=[report.version?"Version "+report.version:"Saved draft",
    report.publishedAt?"Published "+time(report.publishedAt):"", "Checked "+time(report.checkedAt)].filter(Boolean);
  return `<div class="dist-summary">${esc(evidence.join(" · "))}</div>
    <div class="dist-grid">
      <section><h3>Destinations</h3><ul>${report.destinations.map(destination).join("")}</ul></section>
      <section><h3>Release checks</h3><ul>${report.checks.map(c=>`<li>
        <div><strong>${esc(c.label)}</strong><span data-state="${c.ok?"pass":"attention"}">${c.ok?"Passed":"Check"}</span></div>
        <p>${esc(c.detail)}</p></li>`).join("")}</ul></section>
    </div><p class="dist-note">Availability reflects the saved revision at the time shown. Checking again never publishes, sends a copy or creates a record.</p>`;
}
window.SkandiRelease=Object.freeze({distribution,creatorHistory,policyHistory,timeline,sectionPicker,deadline});
})();
