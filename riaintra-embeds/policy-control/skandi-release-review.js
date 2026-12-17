// Shared, read-only version comparison for authored designs and controlled policies.
(()=>{
"use strict";
const esc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const dialog=document.getElementById("releaseHistory");
const events={CREATE:"Draft created",REVISE:"Revision opened",SUBMIT:"Sent for review",COMMENT:"Comment",
  RECALL:"Recalled for editing",RETURN:"Changes requested",APPROVE:"Approved",SCHEDULE:"Publication scheduled",
  UNSCHEDULE:"Schedule cancelled",STAGE:"Staged in DocuNet",PUBLISH:"Published",WITHDRAW:"Withdrawn",
  ARCHIVE:"Archived",RELEASE_FAILED:"Release needs attention",LANGUAGES:"Translation approved"};
const labels={title:"Title",code:"Document code",documentId:"Document ID",owner:"Owner",category:"Category",
  language:"Original language",style:"Layout",brand:"Brand",approval:"Individual approval",signature:"Signature",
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
        source:"Data source",options:"Choices",box:"Format",maxLength:"Maximum length",width:"Width"}))
        add(id+prop,name+" · "+label,item[prop]);
      if(!code)add(id+"order",name+" · Position",index+1);
    }
  }
  part("",d);
  for(const [lang,t] of Object.entries(d.translations||{}))if(!t.hold)part(lang,t);
  return result;
}
function marked(a,b){
  if(!a)return "—";
  let start=0,end=0;
  while(start<a.length&&a[start]===b[start])start++;
  while(start>0&&/\S/.test(a[start-1]))start--;
  while(end<a.length-start&&end<b.length-start&&a[a.length-end-1]===b[b.length-end-1])end++;
  while(end&&/\S/.test(a[a.length-end]))end--;
  return esc(a.slice(0,start))+"<mark>"+esc(a.slice(start,a.length-end))+"</mark>"+esc(a.slice(a.length-end));
}
function differences(before,after){
  const oldIds=new Set((before.sections||[]).map(s=>s.reviewId).filter(Boolean));
  const shared=new Set((after.sections||[]).map(s=>s.reviewId).filter(id=>oldIds.has(id)));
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
function timeline(entries){
  return `<ol class="rv-timeline">${[...entries].reverse().map(e=>`<li><b>${esc(events[e.action]||e.action)}</b>
    ${esc([e.by,e.reviewer&&"→ "+e.reviewer,e.departmentName,e.version&&"v"+e.version,e.languages?.join(", ").toUpperCase(),
      e.due&&"Due "+e.due,e.runAt&&"Release "+e.runAt,e.scheduled&&"Scheduled job"].filter(Boolean).join(" · "))}
    <time>${esc(e.at?.slice(0,16).replace("T"," "))} UTC</time>${e.comment?`<p>${esc(e.comment)}</p>`:""}</li>`).join("")}</ol>`;
}
let serial=0;
function open({title,current,versions,load,log="",truncated=false}){
  const id=++serial;
  dialog.innerHTML=`<div class="rv-title"><div><small>DOCUMENT CREATOR</small><h2 id="rvHeading">Version history</h2>
    <p>${esc(title)}</p></div><button type="button" id="rvClose">Close</button></div>
    <div class="rv-body">${versions.length?`<label>Compare the saved document with<select id="rvVersion">
      ${versions.map(v=>`<option value="${esc(v.id)}">${esc(v.label)}</option>`).join("")}</select></label>
      <div id="rvDiff" aria-live="polite"></div>`:"<p>No earlier linked release is available for comparison.</p>"}
      ${truncated?"<p>Only verified, linked versions are shown. Earlier history may be incomplete.</p>":""}${log}</div>`;
  const el=selector=>dialog.querySelector(selector);
  el("#rvClose").onclick=()=>dialog.close();
  dialog.showModal();
  const select=el("#rvVersion");
  if(!select)return;
  async function compare(){
    const version=select.value;
    select.disabled=true;
    el("#rvDiff").textContent="Loading saved version…";
    try{
      const before=await load(version);
      if(id===serial&&dialog.open)el("#rvDiff").innerHTML=before.current?differences(before.design,before.current):differences(before,current);
    }catch(_){
      if(id===serial)el("#rvDiff").textContent="This version could not be compared. Close and reopen the saved record.";
    }finally{select.disabled=false;}
  }
  select.onchange=compare;
  compare();
}
function creatorHistory(row,result,request){
  const versions=result.history.slice(1).map(v=>({id:v.id,label:"Version "+v.version+" · "+v.updatedAt.slice(0,10)}));
  const log=result.history.map(v=>`<details class="rv-log" ${v.id===row.id?"open":""}>
    <summary>${esc([v.version?"v"+v.version:"Working draft",v.updatedAt.slice(0,10),v.title].join(" · "))}</summary>
    ${v.events.length?timeline(v.events):"<p>No private event details are available for this version.</p>"}</details>`).join("");
  open({title:row.title,current:row.design,versions,log,truncated:result.truncated,
    load:async versionId=>(await request(versionId)).design});
}
function policyHistory(p,revisions,request){
  const current={...p,...p.editions,issuerDetails:p.editions?.letterhead};
  const versions=revisions.map(v=>({id:v.revision_id,label:[v.version_to&&"v"+v.version_to,v.action,v.created_at?.slice(0,16).replace("T"," "),v.created_by_name].filter(Boolean).join(" · ")}));
  open({title:p.title,current,versions,load:request});
}
window.SkandiRelease=Object.freeze({creatorHistory,policyHistory,timeline});
})();
