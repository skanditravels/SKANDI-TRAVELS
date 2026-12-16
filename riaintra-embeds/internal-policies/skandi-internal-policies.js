
(()=>{
"use strict";
const SOURCE="SKANDI_LEGAL_DOCUMENT",PARENT="SKANDI_WIX_PARENT",$=id=>document.getElementById(id);let current=null;
function post(type,payload={}){window.parent.postMessage({source:SOURCE,type,payload,timestamp:new Date().toISOString()},"*")}
function esc(v){return String(v??"").replace(/[&<>'"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;","'":"&#39;","\"":"&quot;"}[c]))}
function safeUrl(value){
  const raw=String(value||"").trim();
  if (!raw || /[\\\u0000-\u001f]/.test(raw) || raw.startsWith("//")) return "";
  if (raw.startsWith("/") || raw.startsWith("#")) return raw;
  try {
    const url=new URL(raw);
    if (["https:","mailto:","tel:"].includes(url.protocol) && !url.username && !url.password) return url.href;
  } catch {}
  return "";
}
function cleanHtml(value){
  // Copy only document markup. Template contents remain inert during parsing.
  const template=document.createElement("template");
  template.innerHTML=String(value||"");
  const allowed=new Set("p br div span b strong em i u del s sub sup a blockquote code pre ul ol li hr table thead tbody tfoot th tr td caption h2 h3 h4 h5 h6".split(" "));
  for(const node of template.content.querySelectorAll("*")){
    const tag=node.localName;
    if(node.namespaceURI!=="http://www.w3.org/1999/xhtml" || !allowed.has(tag)){
      if(["script","style","iframe","object","form","template","svg","math"].includes(tag))node.remove();
      else node.replaceWith(...node.childNodes);
      continue;
    }
    const href=tag==="a"?safeUrl(node.getAttribute("href")):"";
    for(const a of Array.from(node.attributes)){
      if(["td","th"].includes(tag) && ["colspan","rowspan"].includes(a.name) && /^[1-9]\d?$/.test(a.value))continue;
      node.removeAttribute(a.name);
    }
    if(href){
      node.setAttribute("href",href);
      if(!href.startsWith("#"))node.setAttribute("target","_top");
      node.setAttribute("rel","noopener noreferrer");
    }
  }
  return template.innerHTML;
}
function formatDate(value,fallback="Not set"){if(!value)return fallback;const d=new Date(`${String(value).slice(0,10)}T12:00:00Z`);return Number.isNaN(d.getTime())?fallback:d.toLocaleDateString("en-US",{month:"long",day:"numeric",year:"numeric",timeZone:"UTC"})}
function normalize(payload){const v=payload?.document||payload?.policy||payload||{};return{documentId:v.documentId||v.document_id||"",title:v.title||"Legal Document",slug:v.slug||"",scope:String(v.scope||"internal").toLowerCase(),brand:v.brand||"SKANDI TRAVELS",summary:v.summary||"",introductionHtml:v.introductionHtml||v.introduction_html||"",sections:Array.isArray(v.sections)?v.sections:[],bodyHtml:v.bodyHtml||v.body_html||"",effectiveDate:v.effectiveDate||v.effective_date||"",reviewDate:v.reviewDate||v.review_date||"",owner:v.owner||"Legal / Compliance",approvedBySkId:v.approvedBySkId||v.approved_by_sk_id||"Not set",approvedByName:v.approvedByName||v.approved_by_name||"",version:v.version||"Not set",updatedAt:v.updatedAt||v.updated_at||v.publishedAt||v.published_at||"",pdfUrl:String(v.pdfStatus||v.pdf_status).toLowerCase()==="ready"?safeUrl(v.pdfUrl||v.pdf_url||""):""}}
function flatten(items,prefix=[]){const out=[];(Array.isArray(items)?items:[]).forEach((item,index)=>{const path=[...prefix,index+1],number=path.join(".");out.push({...item,number,label:path.length===1?`${number}.`:number,depth:path.length-1,anchor:`section-${number.replace(/\./g,"-")}`});out.push(...flatten(item.children||[],path))});return out}
function sectionHtml(item){const level=Math.min(5,2+item.depth);return`<section id="${esc(item.anchor)}"><h${level}><span>${esc(item.label)}</span> ${esc(item.title||"Untitled Section")}</h${level}>${cleanHtml(item.bodyHtml||item.body_html||"")}</section>`}
function renderSidebar(flat){$("sidebarToc").innerHTML=flat.length?flat.map(item=>`<li class="toc-item depth-${Math.min(item.depth,3)}"><a class="toc-link" href="#${esc(item.anchor)}"><span class="toc-number">${esc(item.label)}</span><span>${esc(item.title||"Untitled Section")}</span></a></li>`).join(""):`<li class="toc-empty">This document does not contain numbered sections.</li>`;const rows=[["Document ID",current.documentId||"—"],["Version",current.version||"—"],["Effective",formatDate(current.effectiveDate)],["Last Updated",formatDate(current.updatedAt)],["Approved By",current.approvedBySkId||"—"]];$("sidebarMeta").innerHTML=rows.map(([l,v])=>`<div class="toc-meta-row"><span>${esc(l)}</span><strong>${esc(v)}</strong></div>`).join("")}
function render(){if(!current)return;const flat=flatten(current.sections),internal=current.scope==="internal",approved=[current.approvedBySkId,current.approvedByName].filter(Boolean).join(" · ")||"Not set",toc=flat.length?`<nav class="document-toc"><h2>Table of Contents</h2><ol class="document-toc-list">${flat.map(item=>`<li class="document-toc-item depth-${Math.min(item.depth,3)}"><span class="number">${esc(item.label)}</span><a href="#${esc(item.anchor)}">${esc(item.title||"Untitled Section")}</a></li>`).join("")}</ol></nav>`:"";$("documentPage").innerHTML=`<article id="policyContent" class="controlled-policy-sheet"><div id="policyLetterhead"></div><h1>${esc(current.title)}</h1>${current.summary?`<p class="document-summary">${esc(current.summary)}</p>`:""}${current.introductionHtml?`<div class="document-introduction">${cleanHtml(current.introductionHtml)}</div>`:""}${toc}<div class="policy-body">${flat.map(sectionHtml).join("")||cleanHtml(current.bodyHtml)||`<div class="document-error">The published document does not contain any sections.</div>`}</div><section class="document-control"><h2>Document Control</h2><table class="control-table"><tr><th>Document ID:</th><td>${esc(current.documentId||"Not set")}</td></tr><tr><th>Version:</th><td>${esc(current.version)}</td></tr><tr><th>Effective Date:</th><td>${esc(formatDate(current.effectiveDate))}</td></tr><tr><th>Last Updated:</th><td>${esc(formatDate(current.updatedAt))}</td></tr><tr><th>Approved By:</th><td>${esc(approved)}</td></tr><tr><th>Owner:</th><td>${esc(current.owner)}</td></tr><tr><th>Classification:</th><td>${internal?"Internal Use Only":"External Publication"}</td></tr></table></section><div id="policyLetterFooter"></div></article>`;window.SkandiForm.decoratePolicy($("policyLetterhead"),$("policyLetterFooter"),current);renderSidebar(flat);$("workspaceEyebrow").textContent=internal?`${current.brand} Internal Legal`:"SKANDI Legal";$("classificationLabel").classList.toggle("visible",internal);$("pageTitle").textContent=current.title;$("pageSubtitle").textContent=current.summary||"";$("documentPanelTitle").textContent="Published policy";$("documentPanelMeta").textContent=[current.documentId||"Document ID not set",`Version ${current.version}`,`Effective ${formatDate(current.effectiveDate)}`].join(" · ");$("printBtn").disabled=false;$("downloadBtn").hidden=!/^https:\/\//i.test(current.pdfUrl);$("downloadBtn").href=current.pdfUrl||"#";document.title=`${current.title} | ${current.brand}`;requestHeight()}
let timer;
function reset(text) {
  current=null;
  $("printBtn").disabled=true;
  $("downloadBtn").hidden=true;
  $("downloadBtn").removeAttribute("href");
  $("workspaceEyebrow").textContent="Internal Legal";
  $("pageTitle").textContent="Internal policies";
  $("pageSubtitle").textContent=text;
  $("documentPanelTitle").textContent="Published policy";
  $("documentPanelMeta").textContent="";
  $("documentPage").textContent=text;
  $("sidebarToc").replaceChildren();
  $("sidebarMeta").replaceChildren();
  document.title="RIAINTRA Policies";
  requestHeight();
}
function load(type) {
  clearTimeout(timer);
  reset("Loading internal policy…");
  timer=setTimeout(()=>reset("The policy did not load. Refresh or return to the library."),20000);
  post(type,{viewerContext:"internal"});
}
let ht=0;
function requestHeight(){
  clearTimeout(ht);
  ht=setTimeout(()=>post("LEGAL_DOCUMENT_HEIGHT",{height:Math.ceil(document.documentElement.scrollHeight)}),50);
}
window.addEventListener("message",e=>{
  if(e.source!==window.parent)return;
  let m=e.data;
  if(typeof m==="string"){try{m=JSON.parse(m);}catch{return;}}
  if(m?.source!==PARENT)return;
  const p=m.payload||{};
  if(m.type==="LEGAL_DOCUMENT_DATA"){
    clearTimeout(timer);
    const d=p.document;
    if(d?.scope!=="internal" || d.status!=="Published" || !d.active)return reset("Internal policy unavailable.");
    current=normalize(p);
    render();
  }else if(m.type==="LEGAL_ERROR"){
    clearTimeout(timer);
    reset(p.message||"Internal policy unavailable.");
  }
});
$("refreshBtn").onclick=()=>load("LEGAL_DOCUMENT_REFRESH");
$("printBtn").onclick=()=>{if(current)window.print();};
$("backLink").onclick=()=>post("LEGAL_DOCUMENT_BACK");
if("ResizeObserver" in window)new ResizeObserver(requestHeight).observe(document.body);
else window.addEventListener("resize",requestHeight);
load("LEGAL_DOCUMENT_READY");
})();
