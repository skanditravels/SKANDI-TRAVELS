
(()=>{'use strict';
const SOURCE='SKANDI_POLICY_CONTROL',PARENT='SKANDI_WIX_PARENT';
const $=id=>document.getElementById(id);const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clean=v=>String(v??'').trim(),uid=()=>`SEC-${Math.random().toString(36).slice(2,10).toUpperCase()}`, slugify=v=>clean(v).toLowerCase().replace(/&/g,' and ').replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');
const STATES=['Draft','In Review','Approved','Published','Archived','Superseded','Deleted'],NAV=[['documents','Documents'],['editor','Editor'],['preview','Website Preview'],['import','Document Import'],['history','History']];
let policyCatalog=[];
let profile={},policies=[],current=null,revisions=[],reviewSummary={overdue:0,dueSoon:0},filterState={search:'',scope:'all',status:'all'},view='documents',dirty=false,pendingAction='',busy=false,bootstrapped=false,selectedEditor=null,savedSelection=null,importState=null,requestStamp=0,leaveTarget=null,saveIntent='',requestContext='',lastSaveNotice='',documentGeneration=0,editorRevision=0,saveRevision=0;
const post=(type,payload={})=>window.parent.postMessage({source:SOURCE,type,payload,timestamp:new Date().toISOString()},'*');
const safeUrl=v=>{const s=clean(v);if(!s)return "";if(s.startsWith('/')&&!s.startsWith('//'))return s;try{const u=new URL(s,location.origin);return ['https:','http:','mailto:','tel:'].includes(u.protocol)?u.href:''}catch{return''}};
const sanitize=v=>window.SkandiForm.richHtml(v,true);
const richPlain=v=>{const d=document.createElement('div');d.innerHTML=sanitize(v);return d.textContent||''};
const makeSection=(title='',bodyHtml='<p></p>',children=[])=>({id:uid(),title,bodyHtml,children});
const defaultPolicy=()=>({_id:'',policyId:'',documentId:'',title:'',slug:'',scope:'external',brand:'SKANDI TRAVELS',publicType:'custom',status:'Draft',category:'Legal',summary:'',introductionHtml:'',sections:[makeSection('Purpose')],effectiveDate:'',reviewMode:'none',reviewIntervalMonths:12,reviewDate:'',owner:'Legal / Compliance',approvedBySkId:'',approvedByName:'',version:'1.0',acknowledgementRequired:false,featured:false,active:false,sortOrder:999});
const toast=m=>{const e=$('toast');e.textContent=m;e.classList.add('show');clearTimeout(toast.timer);toast.timer=setTimeout(()=>e.classList.remove('show'),4800)};
const status=(m,kind='')=>{const e=$('status');if(!m){e.className='hidden';e.textContent='';return}e.className=`notice ${kind}`;e.textContent=m};
const isNew=()=>!!current&&!current._id;
const stateDisplay=(message,kind)=>{const e=$('documentState');e.textContent=message;e.dataset.state=kind||'';e.classList.toggle('hidden',!message)};
function refreshDocumentState(){
 if(busy&&saveIntent){stateDisplay(saveIntent==='publish'?'Publishing policy…':'Saving policy…','saving');return}
 if(!current){stateDisplay('Select an existing policy or choose New Policy.','');return}
 if(dirty||isNew()){stateDisplay(isNew()?'NEW POLICY · Not yet saved to the policy register. Complete the fields and choose Save Draft.':'UNSAVED CHANGES · Your edits have not been stored.','unsaved');return}
 if(current.status==='Published'&&current.active===true){stateDisplay(`PUBLISHED · ${current.documentId||'Policy'}${current.publishedAt?' · '+new Date(current.publishedAt).toLocaleString():''}. Changes saved to this published record are live.`, 'published');return}
 stateDisplay(`SAVED · ${current.documentId||'Policy'} · ${current.status||'Draft'}. This is not a newly published change.`, 'saved')
}
const setDirty=b=>{dirty=!!b;if(dirty)editorRevision++;$('dirtyState').textContent=dirty?'Unsaved edits':(current?._id?'Saved':'New document');updateButtons();refreshDocumentState()};
function closeLeaveGuard(){leaveTarget=null;$('leaveGuard').classList.add('hidden')}
function performDestination(target){if(!target)return;if(target.kind==='creator'){current=null;capturePolicy(null);revisions=[];view='documents';setDirty(false);window.SKANDICreator.show();filterState={search:"",scope:"all",status:"all"};requestList();return}if(target.kind==='policy'){post('POLICY_GET_REQUEST',{_id:target.id});status('Loading controlled policy…');return}if(target.kind==='new'){current=defaultPolicy();capturePolicy(null);documentGeneration++;revisions=[];view='editor';importState=null;setDirty(true);render();status('New document: not saved or published.','warning');return}if(target.kind==='view'){if(view==='editor')syncEditor();if(target.id==='documents'&&isNew()){current=null;revisions=[];setDirty(false)}view=target.id;status('');render()}}
function attemptLeave(target){if(busy){toast('Finish the current policy action before switching.');return}if(view==='editor')syncEditor();if(current&&(dirty||isNew())){leaveTarget=target;$('leaveGuard').classList.remove('hidden');$('guardCancel').focus();return}performDestination(target)}
const fmtDate=v=>{if(!v)return'—';const d=new Date(v);return Number.isNaN(d.getTime())?String(v):d.toLocaleDateString()};
const flatten=(items,depth=0,path=[],out=[])=>{(items||[]).forEach((s,i)=>{const nums=[...path,i+1];out.push({s,number:nums.join('.'),depth});flatten(s.children,depth+1,nums,out)});return out};
const searchNode=(id,items=current?.sections||[])=>{for(let i=0;i<items.length;i++){if(items[i].id===id)return{node:items[i],items,index:i};const child=searchNode(id,items[i].children||[]);if(child)return child}return null};
const reviewDateSummary=()=>`${Number(reviewSummary.overdue||0)} overdue · ${Number(reviewSummary.dueSoon||0)} due within 31 days`;
function updateButtons(){const has=!!current;for(const id of ['saveBtn','publishBtn','archiveBtn','deleteBtn','pdfBtn'])$(id).disabled=busy||!has; if(policyFrozen()){
  $("saveBtn").disabled=true;$("publishBtn").disabled=busy||current.releaseFlow?.state!=="APPROVED"||profile.skId!==current.reviewAuthor;
  if(current.releaseFlow?.state==="SCHEDULED")$("deleteBtn").disabled=$("archiveBtn").disabled=true;
 }else if(current?.releaseFlow?.required)$("publishBtn").disabled=true;
 if(current?.replacement){
   $("pdfBtn").disabled=$("deleteBtn").disabled=true;
   const author=profile.skId===current.reviewAuthor;
   $("archiveBtn").disabled=busy||!author||current.replacement.processing||!["CHANGES","APPROVED"].includes(current.releaseFlow?.state);
   if(current.replacement.processing)$("publishBtn").disabled=true;
 }
 $("downloadBtn").classList.toggle('hidden',!has||dirty||!safeUrl(current?.pdfUrl));$('downloadBtn').href=has?safeUrl(current?.pdfUrl)||'#':'#';$('exportHtmlBtn').disabled=!has;}
let distributionEnabled=false,inspection=null;
function navigation(){const entries=distributionEnabled?[...NAV,["distribution","Distribution"]]:NAV;const s=entries.map(([id,title])=>`<button class="nav ${view===id?'active':''}" type="button" data-view="${id}">${esc(title)}</button>`).join('');$('desktopNav').innerHTML=s;$('mobileNav').innerHTML=s}
function shell(){navigation();const titles={documents:'Policy documents',editor:'Document editor',preview:'Website preview',import:'Smart document import',history:'Policy history',distribution:'Distribution'};$('pageTitle').textContent=titles[view];$('pageSubtitle').textContent=({documents:'Search and manage the official policy register.',editor:'Edit metadata, formatting, sections and controlled links.',preview:'Preview the structured web policy before publication.',import:'Extract and review source evidence before applying any values.',history:'View authoritative revision and approval history.',distribution:'Check the saved revision and where readers can find it.'})[view];$('counter').textContent=view==='documents'?`${policies.length} policies`:current?`${current.documentId||'Unsaved policy'} · ${current.status||'Draft'}`:'';updateButtons()}
function render(){window.SkandiPages?.clear();shell();const renderers={documents:renderDocuments,editor:renderEditor,preview:renderPreview,import:renderImport,history:renderHistory,distribution:renderDistribution};renderers[view]();
  if(view==="history")policyReviewPanel();
  if(view==="editor"&&reviewEnabled&&current?._id){
    const frozen=policyFrozen();
    if(frozen){
      for(const el of $("content").querySelectorAll("input,select,textarea,button"))el.disabled=true;
      for(const el of $("content").querySelectorAll("[contenteditable]"))el.contentEditable="false";
    }
    if(current.replacement){
      for(const id of ["documentId","slug","scope","statusField","active","approvedByName","approvedBySkId"])if($(id))$(id).disabled=true;
    }
    const bar=document.createElement("div");
    bar.className="card card-head";bar.innerHTML='<span></span><button type="button" class="button" data-view="history">Review and history</button>';
    bar.firstChild.textContent=current.replacement?`Revision v${current.version} · Based on v${current.replacement.version} · ${current.status}`:
      revisionsEnabled&&current.active&&current.status==="Published"?"Published · Start a new revision in Review and history.":frozen?"Locked policy · "+current.status:"Compare saved versions or request independent review.";
    $("content").prepend(bar);
  }
}
function renderDocuments(){const rows=filteredPolicies();$('content').innerHTML=`<div class="summary-cards"><div><strong>${policies.length}</strong><small>Controlled policies</small></div><div><strong>${Number(reviewSummary.overdue||0)}</strong><small>Overdue reviews</small></div><div><strong>${Number(reviewSummary.dueSoon||0)}</strong><small>Reviews due within 31 days</small></div></div><div class="card"><div class="card-head"><h2>Document register</h2><button id="refreshBtn" class="button">Refresh</button></div><div class="filters"><input class="input" id="search" value="${esc(filterState.search)}" placeholder="Search title, ID, description"><select class="select" id="scopeFilter"><option value="all">All scopes</option><option value="external">External</option><option value="internal">Internal</option></select><select class="select" id="statusFilter"><option value="all">All statuses</option>${STATES.map(s=>`<option>${esc(s)}</option>`).join('')}</select></div><div class="table-scroll"><table><thead><tr><th>Document</th><th>Status</th><th>Scope / brand</th><th>Effective</th><th>Review</th></tr></thead><tbody>${rows.map(p=>`<tr data-id="${esc(p._id)}"><td><strong>${esc(p.title||'Untitled')}</strong><div class="small muted">${esc(p.documentId||'No ID')} · v${esc(p.version||'1.0')}</div><div class="small muted">${esc(p.approvedBySkId||'')} · PDF: ${esc(p.pdfStatus||'pending')}</div></td><td class="tag">${esc(p.status||'Draft')}</td><td>${esc(p.scope||'')}<div class="small muted">${esc(p.brand||'')}</div></td><td>${esc(fmtDate(p.effectiveDate))}</td><td>${esc(fmtDate(p.reviewDate))}</td></tr>`).join('')||'<tr><td colspan="5" class="empty">No documents match the register filters.</td></tr>'}</tbody></table></div></div>`;
$('scopeFilter').value=filterState.scope;$('statusFilter').value=filterState.status;$('refreshBtn').onclick=()=>requestList();const filter=()=>{filterState={search:$('search').value,scope:$('scopeFilter').value,status:$('statusFilter').value};requestList()};for(const id of ['search','scopeFilter','statusFilter'])$(id).addEventListener(id==='search'?'input':'change',debounce(filter,220));$('content').querySelectorAll('tr[data-id]').forEach(row=>row.onclick=()=>openPolicy(row.dataset.id));}
function filteredPolicies(){return policies}
function debounce(fn,delay){let t;return(...v)=>{clearTimeout(t);t=setTimeout(()=>fn(...v),delay)}}
function requestList(){post('POLICY_LIST_REQUEST',{search:filterState.search,scope:filterState.scope,status:filterState.status})}
function field(id,title,value,type='text',hint=''){return `<div class="field"><label for="${id}">${esc(title)}</label><input class="input" id="${id}" type="${type}" value="${esc(value??'')}">${hint?`<small>${esc(hint)}</small>`:''}</div>`}
function selectField(id,title,value,options){return `<div class="field"><label for="${id}">${esc(title)}</label><select class="select" id="${id}">${options.map(s=>{const op=typeof s==='string'?{value:s,label:s}:s;return `<option value="${esc(op.value)}" ${String(value)===String(op.value)?'selected':''}>${esc(op.label)}</option>`}).join('')}</select></div>`}
function checklistField(id,title,on){return `<label class="check"><input id="${id}" type="checkbox" ${on?'checked':''}>${esc(title)}</label>`}
function richToolbar(id){return `<div class="rich-toolbar" data-editor="${esc(id)}"><button type="button" data-cmd="bold" title="Bold"><b>B</b></button><button type="button" data-cmd="italic" title="Italic"><i>I</i></button><button type="button" data-cmd="underline" title="Underline"><u>U</u></button><button type="button" data-cmd="insertUnorderedList">• List</button><button type="button" data-cmd="insertOrderedList">1. List</button><button type="button" data-cmd="formatBlock" data-value="h3">Heading</button><button type="button" data-cmd="formatBlock" data-value="p">Paragraph</button><button type="button" data-special="link">Link</button>${window.SKANDICreator?.supportsLayout?.()?"":'<button type="button" data-special="policy-link">Policy Link</button>'}<button type="button" data-cmd="undo" title="Undo">↶</button><button type="button" data-cmd="redo" title="Redo">↷</button><button type="button" data-cmd="removeFormat">Clear</button>${window.SKANDICreator?.supportsRich?.()?window.SkandiRich.extraToolbar():""}</div>`}
function richArea(id,html,placeholder){return `${richToolbar(id)}<div class="rich" data-rich-id="${esc(id)}" data-placeholder="${esc(placeholder)}" contenteditable="true" spellcheck="true" role="textbox" aria-multiline="true">${sanitize(html)}</div>`}
function sectionHTML(s,index=1,depth=0){return `<div class="section" data-section-id="${esc(s.id)}"><div class="section-head"><span class="small muted">${index}.</span><input class="input section-title" aria-label="Section title" data-title-id="${esc(s.id)}" value="${esc(s.title||'')}" placeholder="Section heading"><div class="section-actions"><button class="micro" data-op="child" data-id="${esc(s.id)}" title="Add subsection">+ Sub</button><button class="micro" data-op="up" data-id="${esc(s.id)}" title="Move up">↑</button><button class="micro" data-op="down" data-id="${esc(s.id)}" title="Move down">↓</button><button class="micro" data-op="remove" data-id="${esc(s.id)}">Delete</button></div></div><div class="section-body">${richArea(s.id,s.bodyHtml||'','Write policy text, tables and lists…')}${depth<3?(s.children||[]).map((x,i)=>sectionHTML(x,`${index}.${i+1}`,depth+1)).join(''):''}</div></div>`}

let policyEditionsEnabled=false,centerEnabled=false,reviewEnabled=false,revisionsEnabled=false;
let policyBaseline=null,approvalQueue={};
function policySource(p){
  return {kind:"POLICY",title:p.title,documentId:p.documentId,sections:p.sections||[],
    summary:p.summary,introductionHtml:p.introductionHtml,language:p.editions?.language||"en",translations:p.editions?.translations||{}};
}
function capturePolicy(p){
  policyBaseline=p?structuredClone(policySource(p)):null;
  approvalQueue={};
}
function policyRequest(p){
  const request={policy:p,changeSummary:"Saved from Policy Control V12 responsive editor."};
  if(!centerEnabled||!p.editions)return request;
  const d=policySource(p);
  if(p.editions.shared){
    const ids=new Set(flatten(p.sections).map(({s})=>s.id));
    p.editions.shared=p.editions.shared.filter(v=>ids.has(v.sectionId));
  }
  window.SkandiTranslations.align(d);
  const approveLanguages=Object.keys(approvalQueue).filter(lang=>d.translations[lang]&&
    approvalQueue[lang]===window.SkandiTranslations.snapshot(d,lang));
  if(approveLanguages.length){
    Object.assign(request,{approveLanguages,confirmTranslation:true,
      changeSummary:"Reviewed language editions · "+approveLanguages.join(", ")});
  }
  return request;
}
function openPolicyTranslations(p){
  if(busy||current!==p||window.SkandiTranslations.active)return;
  syncEditor();
  const source=policySource(p);
  window.SkandiTranslations.open({
    root:$("policyApp"),design:source,saved:policyBaseline||source,report:p.translationReview,pending:approvalQueue,
    preview:async(design,language)=>{
      const policy={...p,editions:{...p.editions,translations:design.translations}};
      await window.SkandiRich.showPdf(await window.SKANDICreator.previewPolicy(policy,language));
    },
    error:()=> "The policy PDF could not be prepared. Check the language, headings and issuer details.",
    apply:(d,code,pending)=>{
      if(current!==p)return;
      const changed=JSON.stringify([source.translations,approvalQueue])!==JSON.stringify([d.translations,pending]);
      p.editions.translations=d.translations;approvalQueue=pending;
      if(changed)setDirty(true);
      policyLanguagesEditor(p);
      $("policyLanguages").querySelector("details").open=true;
      if(Object.keys(pending).length)status("Save the policy to record the reviewed language editions.","warning");
    }
  });
}
const policyLanguages={en:"English",sv:"Svenska",no:"Norsk",da:"Dansk",fi:"Suomi"};
function policyLanguagesEditor(p){
  const panel=$("policyLanguages");
  if(!policyEditionsEnabled)return;
  p.editions??={language:"en",translations:{}};
  const e=p.editions,h=e.letterhead??={},translations=e.translations;
  const choices=(items,code)=>Object.entries(items).map(([key,name])=>`<option value="${esc(key)}" ${key===code?"selected":""}>${esc(name)}</option>`).join("");
  const available=Object.fromEntries(Object.entries(policyLanguages).filter(([k])=>!translations[k]));
  const head=(key,label)=>`<label>${label}<input class="input" data-letter="${key}" value="${esc(h[key]||"")}"></label>`;
  panel.innerHTML=`<details class="card"><summary class="card-head">Letterhead and languages · ${Object.keys(translations).length+1} editions</summary><div class="card-body">
    <label>Original language<select class="input" id="policyLanguage">${choices(available,e.language)}</select></label>
    <label>Paper and issuer<select class="input" data-letter="region">${choices({INT:"General · A4",SE:"Sweden · A4",US:"United States · Letter"},h.region||"INT")}</select></label>
    ${window.SKANDICreator?.supportsLayout?.()?`<label>Body font size<select class="input" data-letter="fontSize">${window.SkandiRich.fontSizes(h.fontSize)}</select></label>`:""}
    ${head("issuer","Registered issuer")}${head("office","Registered office or municipality")}${head("contact","Contact")}
    ${h.region==="SE"?head("registration","Organisationsnummer"):""}
    <p>Translations share the current version, audience and effective date. Review every section before saving.</p>
    <label>Add an edition<select class="input" id="policyAddLanguage"><option value="">Select language</option>${choices(Object.fromEntries(Object.entries(available).filter(([k])=>k!==e.language)))}</select></label>
    <div id="policyTranslations"></div></div></details>`;
  const refresh=()=>{policyLanguagesEditor(p);panel.querySelector("details").open=true;setDirty(true);};
  panel.querySelectorAll("[data-letter]").forEach(el=>el.oninput=()=>{if(el.dataset.letter==="fontSize"){if(el.value)h.fontSize=Number(el.value);else delete h.fontSize;}else h[el.dataset.letter]=el.value;setDirty(true);if(el.dataset.letter==="region")refresh();});
  $("policyLanguage").onchange=ev=>{e.language=ev.target.value;refresh();};
  $("policyAddLanguage").onchange=ev=>{
    const key=ev.target.value;
    if(!key)return;
    syncEditor();translations[key]={title:"",summary:"",introductionHtml:"",sections:[]};refresh();
  };
  if(centerEnabled){
    const target=$("policyTranslations");
    $("policyAddLanguage").parentElement.remove();
    target.innerHTML=`<button class="button" type="button" id="policyTranslationCenter">Open Translation Center</button>
      ${window.SkandiTranslations.summary(policySource(p),policyBaseline,p.translationReview,approvalQueue)}`;
    $("policyTranslationCenter").onclick=()=>openPolicyTranslations(p);
    return;
  }
  for(const [code,t] of Object.entries(translations)){
    const box=document.createElement("details");
    box.innerHTML=`<summary class="card-head">${esc(policyLanguages[code])}</summary>`;
    const input=(owner,key,label,html=false)=>{
      const wrap=document.createElement("label");wrap.textContent=label;
      const el=document.createElement(key==="title"?"input":"textarea");
      el.className=key==="title"?"input":"textarea";el.value=html?richPlain(owner[key]||""):owner[key]||"";
      el.oninput=()=>{owner[key]=html?esc(el.value).replace(/\n/g,"<br>"):el.value;setDirty(true);};
      wrap.append(el);box.append(wrap);
    };
    input(t,"title","Title");input(t,"summary","Summary");input(t,"introductionHtml","Introduction",true);
    const prior=new Map(flatten(t.sections).map(({s})=>[s.id,s]));
    const walk=items=>(items||[]).map(node=>{
      const item=prior.get(node.id)||{id:node.id,title:"",bodyHtml:""};
      input(item,"title",node.title);input(item,"bodyHtml","Translated text",true);
      item.children=walk(node.children);return item;
    });
    t.sections=walk(p.sections);
    const remove=document.createElement("button");remove.className="button";remove.textContent="Remove "+policyLanguages[code];
    remove.onclick=()=>{if(confirm("Remove this translation from the draft?")){delete translations[code];refresh();}};
    box.append(remove);$("policyTranslations").append(box);
  }
}


function sharedPolicy(p){
  if(busy||policyFrozen()||current!==p)return;
  syncEditor();
  const e=p.editions,model=policySource(p);
  window.SkandiTranslations.align(model);
  const records=flatten(p.sections).map(({s})=>s);
  const translated=(lang,id)=>flatten(e.translations[lang].sections).find(({s})=>s.id===id)?.s;
  const links=(e.shared||[]).flatMap(ref=>{
    const s=records.find(item=>item.id===ref.sectionId);
    if(!s)return [];
    const copies={[e.language]:s};
    for(const lang of Object.keys(e.translations))copies[lang]=translated(lang,s.id);
    return [{...ref,title:s.title,index:s.id,copies}];
  });
  const unlink=id=>{e.shared=(e.shared||[]).filter(ref=>ref.sectionId!==id);};
  const update=()=>{approvalQueue={};setDirty(true);renderEditor();};
  window.SKANDICreator.sharedLibrary({links,language:e.language,
    detach(id){unlink(id);update();},
    apply(item,id){
      if(current!==p||busy||policyFrozen())throw Error("DOCUMENT_CHANGED_RELOAD");
      const section=id?records.find(s=>s.id===id):makeSection();
      if(!id&&p.sections.length>=150)throw Error("CREATOR_SHARED_LIMIT");
      if(!id)p.sections.push(section);
      Object.assign(section,item.copies[e.language]);
      window.SkandiTranslations.align(model);
      for(const lang of Object.keys(e.translations)){
        Object.assign(translated(lang,section.id),item.copies[lang]||{title:"",bodyHtml:""});
      }
      unlink(section.id);
      e.shared.push({sectionId:section.id,id:item.id,revision:item.revision});
      update();
    }
  });
}
function renderEditor(){if(!current){$('content').innerHTML='<div class="card empty">Select a policy or create a new one to start editing.</div>';return}const p=current;const reconcileBanner=p.__controlledImportWarning?`<div class="notice warning">Source version ${esc(p.__controlledImportWarning.sourceVersion)} differs from the observed published version ${esc(p.__controlledImportWarning.liveVersion)} for ${esc(p.__controlledImportWarning.documentId)}. This is an unsaved review draft. Save is blocked until the matching current policy has been compared and the import re-applied with explicit reconciliation.</div>`:'';const metadata=`<div class="grid">${field('title','Policy Name',p.title)}${field('documentId','Document ID',p.documentId)}${field('slug','Web URL slug',p.slug||'')}${selectField('scope','Audience / scope',p.scope,['external','internal'])}${selectField('brand','Brand',p.brand,['SKANDI TRAVELS','ALTEA'])}${selectField('publicType','Public policy type',p.publicType||'custom',['custom','cookies','privacy','accessibility','terms','bookingTerms'])}${field('category','Category',p.category)}${field('owner','Policy owner',p.owner)}${field('version','Version',p.version)}${field('approvedBySkId','Approved by SK-ID',profile.skId||p.approvedBySkId||'')}${field('effectiveDate','Effective date',String(p.effectiveDate||'').slice(0,10),'date')}${selectField('statusField','Document status',p.status||'Draft',STATES)}${field('sortOrder','Sort order',p.sortOrder,'number')}<div class="field full"><label for="summary">Summary</label><textarea class="textarea" id="summary" rows="3">${esc(p.summary||'')}</textarea></div></div>`;
$('content').innerHTML=`${reconcileBanner}<div id="policyLanguages"></div><div class="card"><div class="card-head"><h2>Document metadata</h2><span class="small muted">Required: name, document ID, effective date</span></div><div class="card-body">${metadata}</div></div><div class="card"><div class="card-head"><h2>Review, compliance and display</h2></div><div class="card-body"><div class="grid">${selectField('reviewMode','Review schedule',p.reviewMode||'none',[{value:'none',label:'No scheduled review'},{value:'months',label:'Every N months'},{value:'custom',label:'Specific review date'}])}${field('reviewIntervalMonths','Review every (months)',p.reviewIntervalMonths||12,'number')}${field('reviewDate','Review date',String(p.reviewDate||'').slice(0,10),'date')}<div class="field full"><div class="flex">${checklistField('acknowledgementRequired','Acknowledgement required',p.acknowledgementRequired)}${checklistField('featured','Featured policy',p.featured)}${checklistField('active','Active',p.active)}</div></div></div></div></div><div class="card"><div class="card-head"><h2>Introduction</h2></div><div class="card-body">${richArea('__intro__',p.introductionHtml||'','Enter introduction, applicability and background…')}</div></div><div class="card"><div class="card-head"><h2>Policy sections</h2><button class="button" id="addSectionBtn">+ Add Section</button></div><div class="card-body" id="sections">${(p.sections||[]).map((s,i)=>sectionHTML(s,i+1)).join('')||'<div class="tip">This policy has no sections. Add one below.</div>'}</div></div><div class="sticky-actions no-print"><button class="button" id="editorImport">Import document</button><button class="button" id="editorPreview">Preview</button><button class="button primary" id="editorSave">Save changes</button></div>`;
policyLanguagesEditor(p);
$('approvedBySkId').readOnly=true;$('approvedBySkId').title='Verified staff identity from your session';for(const id of ['title','documentId','slug','scope','brand','publicType','category','owner','version','effectiveDate','statusField','sortOrder','summary','reviewMode','reviewIntervalMonths','reviewDate'])$(id).addEventListener('input',e=>{const name=id==='statusField'?'status':id;p[name]=id==='sortOrder'||id==='reviewIntervalMonths'?Number(e.target.value||0):e.target.value;setDirty(true);if(id==='title'&&(!p.slug||p.slug===slugify(p._lastTitle||''))){p.slug=slugify(p.title);$('slug').value=p.slug}if(id==='title')p._lastTitle=p.title;});
for(const id of ['acknowledgementRequired','featured','active'])$(id).addEventListener('change',e=>{p[id]=e.target.checked;setDirty(true)});
if(centerEnabled&&p.editions&&window.SKANDICreator?.hasLibrary?.()&&!policyFrozen()){
  const button=document.createElement("button");
  button.type="button";button.className="button";button.id="policyShared";button.textContent="Shared content";
  button.onclick=()=>sharedPolicy(p);$("addSectionBtn").before(button);
}
$('addSectionBtn').onclick=()=>{syncEditor();p.sections=p.sections||[];p.sections.push(makeSection(`New Section ${p.sections.length+1}`));setDirty(true);renderEditor()};
$('editorImport').onclick=()=>{syncEditor();view='import';render()};$('editorPreview').onclick=()=>{syncEditor();view='preview';render()};$('editorSave').onclick=()=>savePolicy();bindRichHandlers();
}
function syncEditor(){if(view!=='editor'||!current)return;document.querySelectorAll('[data-rich-id]').forEach(el=>{const id=el.dataset.richId,html=sanitize(el.innerHTML);if(id==='__intro__')current.introductionHtml=html;else {const n=searchNode(id);if(n)n.node.bodyHtml=html}});document.querySelectorAll('[data-title-id]').forEach(el=>{const n=searchNode(el.dataset.titleId);if(n)n.node.title=el.value})}
function bindRichHandlers(){document.querySelectorAll('[data-rich-id]').forEach(el=>{el.addEventListener('focus',()=>selectedEditor=el);el.addEventListener('input',()=>{setDirty(true)});el.addEventListener('keyup',saveSelection);el.addEventListener('mouseup',saveSelection)});document.querySelectorAll('.rich-toolbar').forEach(tb=>tb.addEventListener('mousedown',e=>{if(e.target.closest('button'))e.preventDefault()}));}
function saveSelection(){const s=window.getSelection();if(!s?.rangeCount||!selectedEditor?.contains(s.anchorNode))return;savedSelection=s.getRangeAt(0).cloneRange()}
function restoreSelection(){if(!selectedEditor)return;selectedEditor.focus();if(savedSelection){const s=window.getSelection();s.removeAllRanges();try{s.addRange(savedSelection)}catch{}}}
function editCommand(cmd,val){restoreSelection();document.execCommand(cmd,false,val||null);setDirty(true);saveSelection()}
function renderPreview(){if(view==='editor')syncEditor();if(!current){$('content').innerHTML='<div class="card empty">No document selected.</div>';return}const p=current;const sections=flatten(p.sections||[]);$('content').innerHTML=`<div class="card"><div class="card-head"><h2>Policy preview</h2><div class="flex">${window.SkandiPages?'<button id="policyPages" class="button">Page layout</button>':""}<button id="actualPolicyPreview" class="button primary">Actual PDF preview</button><button id="printPreview" class="button">Print web view</button><button id="editPreview" class="button primary">Back to editor</button></div></div><p class="small muted">Website view is responsive. Actual PDF preview uses the final PDF renderer and includes true page sizes and breaks.</p><article class="preview controlled-policy-sheet document-rich-content" aria-label="Policy website preview"><div id="policyLetterhead"></div><h1>${esc(p.title||'Untitled policy')}</h1><p>${esc(p.summary||'')}</p>${sections.length?`<nav class="toc"><strong>Contents</strong>${sections.map(x=>`<a style="padding-left:${x.depth*13}px" href="#pv-${esc(x.number.replaceAll('.','-'))}">${esc(x.number)} ${esc(x.s.title)}</a>`).join('')}</nav>`:''}${p.scope==='internal'?'<p class="small"><b>Internal Use Only</b></p>':''}${p.introductionHtml?`<div class="policy-intro">${sanitize(p.introductionHtml)}</div>`:''}${sections.map(x=>`<section data-reference="ref-${esc(x.s.id)}" id="pv-${esc(x.number.replaceAll('.','-'))}"><h${Math.min(6,2+x.depth)}>${esc(x.number)} ${esc(x.s.title)}</h${Math.min(6,2+x.depth)}>${sanitize(x.s.bodyHtml||'')}</section>`).join('')}<div id="policyLetterFooter"></div></article></div>`;$('editPreview').onclick=()=>{view='editor';render()};window.SkandiForm.decoratePolicy($('policyLetterhead'),$('policyLetterFooter'),p);$('printPreview').onclick=()=>window.print();
 if($('policyPages'))$('policyPages').onclick=()=>{
   if($('policyPaper')){window.SkandiPages.clear();renderPreview();return;}
   const original=$('policyLetterhead').closest('article');
   const holder=document.createElement('div'),paper=document.createElement('section');
   holder.id="policyPaper";holder.className="dc-preview";
   paper.className="dc-sheet controlled-policy-sheet";paper.style.cssText=original.style.cssText;
   original.replaceWith(holder);holder.append(paper);
   const band=original.querySelector('.sf-letter-band'),footer=original.querySelector('#policyLetterFooter');
   original.className='document-rich-content';paper.append(band,original,footer);
   const toc=original.querySelector('.toc');
   if(toc?.nextElementSibling)toc.nextElementSibling.classList.add('dc-break');
   $('policyPages').textContent="Website view";$('printPreview').style.display='none';
   window.SkandiPages.mount(holder,{issuerDetails:p.editions?.letterhead||p.letterhead});
 };
 $('actualPolicyPreview').onclick=async()=>{
 const button=$('actualPolicyPreview');if(busy)return;button.disabled=true;const generation=documentGeneration;
 status('Generating actual PDF preview without saving or publishing…');
 try{const file=await window.SKANDICreator.previewPolicy(structuredClone(p));if(generation!==documentGeneration||view!=='preview')return;await window.SkandiRich.showPdf(file);status('Draft PDF preview prepared. No policy record was changed.','success');}
 catch(error){const messages={CREATOR_REFERENCE:'Update the missing section reference before rendering.',DOCUMENT_RICH_IMAGE_REIMPORT:'Import external images from a local file before rendering.',DOCUMENT_RICH_TABLE_COMPLEX:'Simplify merged or nested tables before rendering.',DOCUMENT_RICH_CONTENT_TOO_LARGE:'Reduce the size of the document and its images.',DOCUMENT_PDF_CONTENT_INVALID:'Enter a title and complete the policy content.'};status(messages[error.message]||error.message||'Preview could not be generated.','error');}
 finally{button.disabled=false;}
};}
function policyFrozen(){
  if(revisionsEnabled&&current?.active&&current.status==="Published")return true;
  return !!current?.releaseFlow?.required&&!["CHANGES","ARCHIVED"].includes(current.releaseFlow.state);
}
function policyReviewPanel(){
  if(!reviewEnabled||!current?._id)return;
  const p=current,f=p.releaseFlow||{},author=p.reviewAuthor===profile.skId;
  const assigned=f.reviewer===profile.skId&&f.author!==profile.skId;
  const action=(key,label)=>`<button class="button" data-policy-review="${key}" type="button">${label}</button>`;
  const comment='<label>Comment or reason<textarea id="prComment" class="input" rows="3" maxlength="1000"></textarea></label>';
  let controls="";
  if(dirty)controls="<p>Save changes before opening a comparison or requesting a review.</p>";
  else if(p.replacement?.processing){
    controls=`<p>This release is being checked. If interrupted, refresh after two minutes and reconcile the result.</p>${author?action("VERIFY","Check release"):""}`;
  }else if(revisionsEnabled&&p.active&&p.status==="Published"){
    controls=`<p>Version ${esc(p.version)} stays published until an approved revision replaces it. The new draft keeps this document ID, address and audience.</p>
      ${action("REVISE","New revision")}`;
  }else if(!p.active&&p.status==="Draft"&&author){
    controls=`<p>Send this saved policy to another authorized reviewer. Enter the effective date in the editor before submitting.</p>
      <div class="pr-pair"><label>Reviewer staff ID<input type="text" maxlength="6" placeholder="AB1234" class="input" id="prReviewer" value="${esc(f.reviewer)}"></label>
      <label>Review due date<input type="date" class="input" id="prDue"></label></div>${comment}${action("SUBMIT","Send for review")}`;
  }else if(f.state==="IN_REVIEW"&&(assigned||author)){
    controls=(revisionsEnabled?window.SkandiRelease.sectionPicker(p.sections,"prSection"):"")+comment+action("COMMENT","Add comment")+(assigned?action("RETURN","Request changes")+action("APPROVE","Approve policy"):action("RECALL","Recall for editing"));
    if(revisionsEnabled&&author)controls+=`<details><summary>Deadline and reminders</summary>
      <p>Reviews appear in Document Creator reminders three days before the deadline. Post a reminder to flag one earlier.</p>
      <label>Review due date (UTC)<input type="date" class="input" id="prDue" value="${esc(f.due)}" min="${new Date().toISOString().slice(0,10)}"></label>
      ${action("DEADLINE","Update deadline")}${f.remindedOn===new Date().toISOString().slice(0,10)?"Reminder posted today":action("REMIND","Post reminder")}</details>`;
  }else if(f.state==="APPROVED"&&author){
    controls=`<p>Publish from the toolbar on or after the effective date, or schedule a future release.</p>
      <label>Publication date (UTC)<input type="date" class="input" id="prRun" value="${esc(p.effectiveDate)}"></label>
      ${action("SCHEDULE","Schedule publication")}${action("RECALL","Reopen for editing")}`;
  }else if(f.state==="SCHEDULED"){
    controls=`<p>Scheduled for ${esc(f.runAt)} UTC. The job checks the current grants and revision before release.</p>${author?action("UNSCHEDULE","Cancel schedule"):""}`;
  }else if(f.state==="PUBLISHED")controls="<p>This controlled release is locked. Archiving removes reader access before you start a new draft.</p>";
  else if(p.status==="Draft"&&!author)controls="<p>The person who saved the draft can submit it for review.</p>";
  const card=document.createElement("section");
  card.className="card pr-panel";
  card.innerHTML=`<div class="card-head"><h2>Policy review</h2>
    ${(revisions.length||p.replacement)&&!p.replacement?.processing&&!dirty?'<button class="button" id="prCompare">Compare versions</button>':""}</div>
    <div class="card-body">${p.replacement?`<p>Working revision v${esc(p.version)} · Based on published v${esc(p.replacement.version)}</p>`:""}${f.reviewer?`<p>${esc(f.author)} → ${esc(f.reviewer)} · ${esc(f.departmentName)}${f.state==="IN_REVIEW"&&(f.due||f.remindedOn)?" · "+esc(window.SkandiRelease.deadline(f.due,f.remindedOn)):""}</p>`:""}
      ${controls}${f.events?.length?window.SkandiRelease.timeline(f.events):""}</div>`;
  $("content").prepend(card);
  async function beginReplacement(decision,options={}){
    if(current!==p||dirty)throw Error("Reopen the published version before continuing.");
    const result=await window.SKANDICreator.reviewPolicy({policyId:p._id,updatedAt:p.updatedAt,decision,confirmed:true,...options});
    if(current!==p||result.policy?.replacement?.policyId!==p._id||result.policy.status!=="Draft")
      throw Error("The new draft could not be confirmed. Refresh the register before retrying.");
    current=result.policy;documentGeneration++;capturePolicy(current);view="editor";setDirty(false);render();requestList();
    status("New revision saved. Set its effective date and review the wording before submission.","success");
  }
  if($("prCompare"))$("prCompare").onclick=()=>window.SkandiRelease.policyHistory(p,revisions,
    (revisionId,prior)=>window.SKANDICreator.comparePolicy(p._id,p.updatedAt,revisionId,prior),
    revisionsEnabled&&p.active&&p.status==="Published"?(revisionId,prior,comment)=>
      beginReplacement("RESTORE",{revisionId,prior,comment}):null);
  for(const button of card.querySelectorAll("[data-policy-review]"))button.onclick=async()=>{
    if(busy||dirty||current!==p)return;
    const decision=button.dataset.policyReview;
    if(decision==="VERIFY")return changeStatus("publish");
    const input={policyId:p._id,updatedAt:p.updatedAt,decision,confirmed:true,reviewer:$("prReviewer")?.value,
      sectionId:$("prSection")?.value,runAt:$("prRun")?.value,due:$("prDue")?.value,comment:$("prComment")?.value.trim()};
    if(["COMMENT","RETURN"].includes(decision)&&!input.comment)return status("Enter a comment before continuing.","error");
    if(decision!=="COMMENT"&&!window.confirm(button.textContent+" for “"+p.title+"”?"))return;
    busy=true;card.inert=true;updateButtons();
    try{
      if(decision==="REVISE")return await beginReplacement(decision);
      const result=await window.SKANDICreator.reviewPolicy(input);
      if(current!==p)return;
      if(result.policy?._id!==p._id)throw Error("The review could not be confirmed. Reopen the policy.");
      current=result.policy;capturePolicy(current);setDirty(false);
      status("Policy review updated.","success");render();requestList();
      post("POLICY_GET_REQUEST",{_id:current._id});
    }catch(error){status(error.message,"error");}
    finally{busy=false;card.inert=false;updateButtons();}
  };
}

async function renderDistribution(){
 const p=current;
 if(!p?._id||dirty||busy){
   $("content").innerHTML=`<div class="card empty">${busy?"Wait for the current request to finish.":p?"Save your changes before checking distribution.":"Open a policy to check distribution."}</div>`;
   return;
 }
 $("content").innerHTML=`<div class="card"><div class="card-head dist-heading"><h2>${esc(p.title)}</h2>
   <button type="button" class="button" id="checkPolicyDistribution" disabled>Check again</button></div>
   <div class="card-body" id="policyDistribution" aria-live="polite">Checking this policy and its destinations…</div></div>`;
 const slot=$("policyDistribution"),btn=$("checkPolicyDistribution");
 const key=p._id+"@"+p.updatedAt;
 btn.onclick=renderDistribution;
 if(inspection?.key!==key)
   inspection={key,result:window.SKANDICreator.policyDistribution({policyId:p._id,updatedAt:p.updatedAt})};
 const task=inspection;
 try{
   const report=await task.result;
   if(slot===$("policyDistribution")&&current===p&&!dirty)slot.innerHTML=window.SkandiRelease.distribution(report);
 }catch(error){slot.textContent=error.message||"Check distribution again.";}
 finally{btn.disabled=false;if(inspection===task)inspection=null;}
}
function renderHistory(){if(!current){$('content').innerHTML='<div class="card empty">Select a policy to inspect its version history.</div>';return}$('content').innerHTML=`<div class="card"><div class="card-head"><h2>Controlled revision history</h2><span class="small muted">Read-only Supabase revision log</span></div><div class="table-scroll"><table><thead><tr><th>Date</th><th>Action</th><th>Version</th><th>Changed by</th><th>Summary</th></tr></thead><tbody>${revisions.map(r=>`<tr><td>${esc(fmtDate(r.created_at))}</td><td>${esc(r.action)}</td><td>${esc(r.version_from||'—')} → ${esc(r.version_to||'—')}</td><td>${esc(r.created_by_name||r.created_by_sk_id||'System')}</td><td>${esc(r.change_summary||'')}</td></tr>`).join('')||'<tr><td colspan="5" class="empty">No revision events have been recorded.</td></tr>'}</tbody></table></div></div>`;}
function openPolicy(id){if(current?._id===id){view='editor';render();return}attemptLeave({kind:'policy',id})}
function savePolicy(after=''){if(!current)return;if(view==='editor')syncEditor();const p=current;if(!window.SKANDICreator?.supportsRich?.()&&/data:image\/(?:jpeg|png);base64,/.test(JSON.stringify(p))){status('Update the Wix backend before saving embedded images.','error');return}if(p.__controlledImportWarning){status(`Version reconciliation required: controlled source ${p.__controlledImportWarning.sourceVersion} vs observed live policy ${p.__controlledImportWarning.liveVersion}. Compare the published record before saving.`, 'error');return}if(!clean(p.title)||!clean(p.documentId)||!clean(p.effectiveDate)){status('Policy name, document ID and effective date are required.','error');view='editor';render();return}if(!(p.sections||[]).length){status('Add at least one policy section.','error');view='editor';render();return}if(busy)return;busy=true;pendingAction=after;saveIntent='save';saveRevision=editorRevision;updateButtons();refreshDocumentState();status('Saving policy to the controlled register…');post('POLICY_SAVE_REQUEST',policyRequest(current))}
function changeStatus(kind){if(!current?._id)return;if(view==='editor'&&!policyFrozen())syncEditor();if(dirty){savePolicy(kind==='publish'?'publish':'');return}const messages={publish:['POLICY_PUBLISH_REQUEST','Publishing'],archive:['POLICY_ARCHIVE_REQUEST','Archiving'],delete:['POLICY_DELETE_REQUEST','Deleting']};const [type,verb]=messages[kind];if((kind==='delete'||kind==='archive')&&!confirm(current.replacement?"Archive this working revision? The published policy will remain available.":`${verb} ${current.title}? ${kind==='delete'?'Audit history will be retained.':''}`))return;busy=true;saveIntent=kind;updateButtons();refreshDocumentState();status(`${verb} policy…`);post(type,{_id:current._id,expectedUpdatedAt:current.updatedAt,changeSummary:`${verb} from Policy Control editor.`})}
let pdfTimer;
function pdfGenerate(){
 if(busy||!current?._id)return;
 if(dirty||!current.updatedAt){status('Save the policy before generating a PDF.','warning');return}
 busy=true;saveIntent='pdf';saveRevision=editorRevision;updateButtons();
 status('Generating and verifying the saved PDF…');
 clearTimeout(pdfTimer);
 pdfTimer=setTimeout(()=>{
   if(saveIntent==='pdf'){busy=false;saveIntent='';updateButtons();status('PDF generation could not be confirmed. Reopen the policy to check its status.','warning')}
 },45000);
 post('POLICY_PDF_REGENERATE_REQUEST',{_id:current._id,expectedUpdatedAt:current.updatedAt});
}
function download(){
  if(!current)return;
  if(view==='editor')syncEditor();
  const doc=document.implementation.createHTMLDocument(current.title||'Policy');
  const size=current.editions?.letterhead?.fontSize||current.letterhead?.fontSize;
  const points=Number.isInteger(size)&&size>=9&&size<=16?size:10.5;
  doc.body.innerHTML=`<style>body{font:${points}pt Arial;color:#17283b;margin:0;padding:0 18mm 18mm}h1,h2,h3{color:#022e64}
    .sf-letter-band{height:31pt;background:#022e64;print-color-adjust:exact;-webkit-print-color-adjust:exact;margin:0 -18mm}
    .sf-letterhead,.sf-letter-page,.sf-letter-footer{display:flex;justify-content:space-between;align-items:center;gap:12px;font:8pt/1.4 Arial;color:#465e7d;overflow-wrap:anywhere;break-inside:avoid}
    .sf-letterhead{position:relative;padding:13pt 0;border-bottom:1px solid #d8e2ec}
    .sf-letterhead:after{content:"";position:absolute;bottom:-1px;left:0;width:13%;border-bottom:1px solid #009fa5}
    .sf-office{text-align:right;white-space:pre-wrap}.sf-brand,.sf-control-title,.sf-identity{font-weight:bold;color:#022e64}
    .sf-identity{text-transform:uppercase;letter-spacing:.035em;font-size:8.4pt}.sf-contact{margin-top:2pt}
    .sf-brand{flex:0 0 min(26%,112pt)}.sf-brand img{display:block;width:100%;height:36pt;object-fit:contain;object-position:left center}
    .sf-letter-footer{margin-top:16pt;border-top:1px solid #d8e2ec;padding-top:10pt}.sf-footer-copy{white-space:pre-wrap}
    .sf-member{flex:0 0 min(25%,94pt);text-align:right}.sf-member img{height:14pt;object-position:right center}
    .sf-control{break-inside:avoid;margin-top:18pt;border-top:1px solid #022e64;display:grid;grid-template-columns:1fr 1fr;gap:6px 12px}
    .sf-control-title{grid-column:1/-1;text-transform:uppercase}.sf-routing-key{margin-right:8px;color:#516a86}
    .sf-letter-page{font-size:8pt;margin-top:8pt}img{max-width:100%}
    @media print{@page{margin:0 0 32pt}body{box-decoration-break:clone;-webkit-box-decoration-break:clone;padding:44pt 36pt 0}.sf-letter-band{position:fixed;top:0;left:0;right:0;margin:0}.sf-letterhead{padding-top:0}}</style><div id="exportHead"></div><h1>${esc(current.title)}</h1>${sanitize(current.introductionHtml||'')}${flatten(current.sections||[]).map(x=>`<h${Math.min(6,2+x.depth)} id="ref-${esc(x.s.id)}">${esc(x.number)} ${esc(x.s.title)}</h${Math.min(6,2+x.depth)}>${sanitize(x.s.bodyHtml)}`).join('')}<div id="exportFoot"></div>`;
  window.SkandiForm.decoratePolicy(doc.getElementById("exportHead"),doc.getElementById("exportFoot"),current);
  doc.querySelectorAll(".sf-read-language").forEach(el=>el.remove());
  const blob=new Blob(['<!DOCTYPE html><meta charset="utf-8"><title>Policy</title>',doc.body.innerHTML],{type:'text/html;charset=utf-8'}),u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=(current.documentId||'policy').replace(/[^a-z0-9_-]/gi,'_')+'.html';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}
function renderLinkOptions(){const q=clean($('linkSearch').value).toLowerCase();const items=policies.filter(p=>[p.title,p.documentId,p.category].join(' ').toLowerCase().includes(q)).filter(p=>p.slug&&p._id&&p.status==='Published'&&((current?.scope==='internal')||p.scope==='external'));$('linkOptions').innerHTML=items.slice(0,70).map(p=>`<button class="button" style="width:100%;justify-content:flex-start;margin-bottom:7px" data-insert-policy="${esc(p._id)}">${esc(p.title)} <small class="muted">${esc(p.documentId)} · ${esc(p.scope)}</small></button>`).join('')||'<p class="muted">No matching policies with published routes.</p>'}
function insertLink(id){const p=policies.find(x=>x._id===id);if(!p||p.status!=='Published'||(current?.scope==='external'&&p.scope!=='external'))return;const path=p.route;const safe=safeUrl(path);if(!safe)return;restoreSelection();const label=window.getSelection()?.toString()||p.title;document.execCommand('insertHTML',false,`<a href="${esc(safe)}" rel="noopener noreferrer">${esc(label)}</a>`);$('policyLinkModal').classList.add('hidden');setDirty(true)}
function onMessage(e){if(e.source!==window.parent)return;const m=e.data||{};if(m.source!==PARENT)return;const p=m.payload||{};if(m.type==='POLICY_BOOTSTRAP'){reviewEnabled=!!(p.releaseWorkflow&&window.SkandiRelease);revisionsEnabled=reviewEnabled&&p.revisionManagement===true;distributionEnabled=!!(reviewEnabled&&p.distribution===true&&window.SkandiRelease.distribution);policyEditionsEnabled=p.editions===true;centerEnabled=!!(p.translationCenter&&window.SkandiTranslations&&window.SkandiRich);bootstrapped=true;busy=false;if(!p.ok){window.SKANDICreator.connection('Staff access to Policy Control is required. Check your session and try again.');return}profile=p.profile||{};policies=p.policies||[];policyCatalog=policies;reviewSummary=p.reviewSummary||{};status('');render();if(window.SKANDICreator && !current){
  window.SKANDICreator.init({post,extractFile,analyzeDocument,flatten,richPlain,canOpen:()=>!current&&!dirty,
    policyRows:()=>policyCatalog,
    policyReferences:()=>{
      if(!current)return null;
      syncEditor();
      return {staff:current.scope==="internal",sections:flatten(current.sections||[]).map(({s,number})=>({
        text:number+" "+s.title,label:s.title,anchor:"ref-"+s.id
      }))};
    },
    refreshPolicies:()=>{filterState={search:"",scope:"all",status:"all"};requestList()},
    openPolicy(create,id){
      if(id){view="editor";render();attemptLeave({kind:"policy",id})}
      else if(create)attemptLeave({kind:'new'});
      else {view='documents';render();requestList()}
      syncToolbarOffset();
    }
  });

  $('creatorBtn').onclick=()=>attemptLeave({kind:'creator'});
}else if(!current&&policies[0])post('POLICY_GET_REQUEST' ,{_id:policies[0]._id});return}if(m.type==='POLICY_LIST'){policies=p.policies||[];
 if(!filterState.search&&filterState.scope==='all'&&filterState.status==='all'){
  policyCatalog=policies;window.SKANDICreator.refreshLibrary();
 }reviewSummary=p.reviewSummary||reviewSummary;if(view==='documents')render();return}if(m.type==='POLICY_DETAIL'){if(dirty||isNew())return;busy=false;current=p.policy||null;capturePolicy(current);documentGeneration++;revisions=p.revisions||[];setDirty(false);status('');if(current)render();return}if(m.type==='POLICY_SAVED'){
 const released=current?.replacement&&["archive","publish"].includes(saveIntent)&&p.policy?._id===current.replacement.policyId;
 if(!saveIntent||(!released&&current?._id&&p.policy?._id&&current._id!==p.policy._id))return;
 if(released)revisions=[];
 clearTimeout(pdfTimer);
 const intent=saveIntent;saveIntent='';busy=false;
 if(p.ok!==true||!p.policy){status(p.message||'The server did not confirm the policy action.','error');pendingAction='';refreshDocumentState();updateButtons();return}
 capturePolicy(p.policy);
 const wasEditedDuringSave=editorRevision!==saveRevision&&['save','pdf'].includes(intent);
 if(wasEditedDuringSave){const persisted=p.policy;current._id=persisted._id;current.policyId=persisted.policyId;current.publishedAt=persisted.publishedAt;current.updatedAt=persisted.updatedAt;current.pdfUrl='';status('The previous version was saved; newer edits are still unsaved.','warning');setDirty(true)}
 else{current=p.policy;setDirty(false)}
 if(intent==='save'&&pendingAction==='publish'&&!wasEditedDuringSave){pendingAction='';changeStatus('publish');return}
 pendingAction='';
 if(wasEditedDuringSave)status('Saved content processed. Your latest changes are still unsaved.','warning');
 else if(intent==='publish'&&current.replacement)status(p.message||"Check the published version before retrying.","warning");
 else if(released)status(p.message,"success");
 else if(intent==='publish')status(`Published successfully: ${current.documentId||current.title}${current.publishedAt?' · '+new Date(current.publishedAt).toLocaleString():''}.`,'success');
 else if(intent==='archive')status('Policy archived successfully.','success');
 else if(intent==='save')status(`Policy changes saved${current.documentId?' · '+current.documentId:''}. ${current.status==='Published'?'This record remains Published and saved edits may already be visible publicly.':'The policy has not been published.'}`, 'success');
 else status(p.message||'Policy action completed.','success');
 if(p.pdfWarning&&intent==='save')toast(p.pdfWarning);
 if(distributionEnabled&&intent==="publish"&&current.active&&current.status==="Published"&&!dirty)view="distribution";
 render();
 if(current?._id&&view!=='editor')post('POLICY_GET_REQUEST',{_id:current._id});
 requestList();
 if(intent==='save'&&!wasEditedDuringSave&&leaveTarget){const target=leaveTarget;closeLeaveGuard();performDestination(target)}
 return}
 if(m.type==='POLICY_DELETED'){busy=false;current=null;revisions=[];policies=p.policies||[];reviewSummary=p.reviewSummary||{};view='documents';setDirty(false);status('');toast(p.message||'Policy archived from use.');render();return}if(m.type==='POLICY_PDF_PARSED'){busy=false;if(p.prefill){importState={...(importState||{}),backendPrefill:p.prefill};status('Legacy parser prefill available for manual review.')}return}if(m.type==='POLICY_ERROR'){if(!bootstrapped){window.SKANDICreator.connection(p.message||'Staff access could not be verified.');return}clearTimeout(pdfTimer);busy=false;saveIntent='';pendingAction='';status(p.message||'Policy Control action failed. No save/publication was confirmed.','error');updateButtons();refreshDocumentState();}}
function handleClick(e){const nav=e.target.closest('[data-view]');if(nav){const next=nav.dataset.view;if(next==='documents'&&next!==view){attemptLeave({kind:'view',id:next});return}if(view==='editor')syncEditor();view=next;status('');render();return}const op=e.target.closest('[data-op]');if(op){syncEditor();const r=searchNode(op.dataset.id);if(!r)return;const depth=flatten(current.sections||[]).find(x=>x.s.id===r.node.id)?.depth||0;if(op.dataset.op==='child'){if(depth>=3){toast('Maximum of four heading levels.');return}r.node.children=r.node.children||[];r.node.children.push(makeSection('New subsection'))}if(op.dataset.op==='up'&&r.index>0)[r.items[r.index-1],r.items[r.index]]=[r.items[r.index],r.items[r.index-1]];if(op.dataset.op==='down'&&r.index<r.items.length-1)[r.items[r.index+1],r.items[r.index]]=[r.items[r.index],r.items[r.index+1]];if(op.dataset.op==='remove'){if(!confirm(`Delete ${r.node.title} and all subsections?`))return;r.items.splice(r.index,1)}setDirty(true);renderEditor();return}const command=e.target.closest('[data-cmd], [data-special]');if(command){const bar=command.closest('.rich-toolbar');const el=document.querySelector(`[data-rich-id="${CSS.escape(bar.dataset.editor)}"]`);if(el)selectedEditor=el;if(command.dataset.cmd)editCommand(command.dataset.cmd,command.dataset.value||null);else if(command.dataset.special==='link'){const entered=prompt('Enter an HTTPS, mailto or telephone link');if(entered){const url=safeUrl(entered);if(url)editCommand('createLink',url);else toast('Enter a valid HTTPS, mailto or telephone link.')}}else{$('policyLinkModal').classList.remove('hidden');$('linkSearch').value='';renderLinkOptions()}return}const insert=e.target.closest('[data-insert-policy]');if(insert){insertLink(insert.dataset.insertPolicy);return}}
document.addEventListener('click',handleClick);$('closeLinkModal').onclick=()=>$('policyLinkModal').classList.add('hidden');$('linkSearch').addEventListener('input',renderLinkOptions);$('policyLinkModal').addEventListener('click',e=>{if(e.target===$('policyLinkModal'))$('policyLinkModal').classList.add('hidden')});
$('newBtn').onclick=()=>attemptLeave({kind:'new'});$('saveBtn').onclick=()=>savePolicy();$('guardCancel').onclick=closeLeaveGuard;$('guardDiscard').onclick=()=>{const target=leaveTarget;closeLeaveGuard();dirty=false;performDestination(target)};$('guardSave').onclick=()=>{if(busy)return;savePolicy()};$('publishBtn').onclick=()=>{if(!current)return;if(!current._id||dirty)savePolicy('publish');else changeStatus('publish')};$('archiveBtn').onclick=()=>changeStatus('archive');$('deleteBtn').onclick=()=>changeStatus('delete');$('pdfBtn').onclick=pdfGenerate;$('exportHtmlBtn').onclick=download;
window.addEventListener('message',onMessage);window.addEventListener('beforeunload',e=>{if(dirty||isNew()){e.preventDefault();e.returnValue=''}});document.addEventListener('visibilitychange',()=>{if(!document.hidden&& !bootstrapped)post('POLICY_READY',{path:location.pathname})});
// Keep mobile tab navigation immediately below the sticky action toolbar.
const policyToolbar=document.querySelector('.toolbar');
const syncToolbarOffset=()=>document.documentElement.style.setProperty('--policy-toolbar-height',`${Math.ceil(policyToolbar?.getBoundingClientRect().height||0)}px`);
syncToolbarOffset();window.addEventListener('resize',syncToolbarOffset);
if(window.ResizeObserver&&policyToolbar){new ResizeObserver(syncToolbarOffset).observe(policyToolbar)}
setDirty(false);render();post('POLICY_READY',{path:location.pathname});[800,2400,6000].forEach(ms=>setTimeout(()=>{if(!bootstrapped)post('POLICY_READY',{path:location.pathname})},ms));setTimeout(()=>{if(!bootstrapped)window.SKANDICreator.connection('The Wix page did not confirm your staff session. Check your connection and try again.')},9500);
// DOCUMENT IMPORT AND EXTRACTION IMPLEMENTATION
const FIELD_MAP=[
['title','Policy title'],['documentId','Document ID'],['slug','Web URL slug'],['version','Controlled source version'],['effectiveDate','Source effective date'],['reviewDate','Next review date'],['reviewMode','Review mode'],['reviewIntervalMonths','Review interval (months)'],['owner','Policy owner / department code'],['category','Category'],['summary','Summary'],['scope','Scope / audience'],['brand','Brand'],['publicType','Public type'],['sortOrder','Sort order'],['acknowledgementRequired','Acknowledgement required'],['featured','Featured policy']
];
const HEADING_NAMES=/^(purpose|scope|applicability|overview|introduction|policy statement|responsibilities|roles and responsibilities|definitions|procedure|procedures|requirements|guidelines|general provisions|compliance|exceptions|enforcement|monitoring|record keeping|records and retention|data protection|privacy|security|approval|review|revision history|related documents|references|appendix|appendices|contact information|objectives|eligibility|effective date|terms and conditions|background)$/i;
const LABELS={
 title:/^(?:policy\s+(?:name|title)|document\s+title|title)\s*[:\-–]\s*(.+)$/i,
 documentId:/^(?:document\s*(?:id|number|no\.?|reference|ref\.?)|policy\s*(?:id|number|no\.?|reference)|reference\s+(?:id|number|no\.?)|doc\s*(?:id|no\.?))\s*[:#\-–]\s*(.+)$/i,
 version:/^(?:(?:document|policy)\s+)?(?:version|revision(?:\s+number)?|rev\.?)\s*[:#\-–]\s*(.+)$/i,
 effectiveDate:/^(?:effective\s+(?:date|from)|date\s+(?:effective|of effect)|takes\s+effect(?:\s+on)?|in\s+effect\s+from)\s*[:\-–]\s*(.+)$/i,
 reviewDate:/^(?:next\s+(?:review|scheduled review)(?:\s+date)?|review\s+due(?:\s+date)?|due\s+for\s+review)\s*[:\-–]\s*(.+)$/i,
 owner:/^(?:(?:policy|document)\s+)?(?:owner|responsible\s+(?:department|person|party)|policy\s+custodian|document\s+controller)\s*[:\-–]\s*(.+)$/i,
 category:/^(?:(?:policy|document)\s+)?(?:category|classification|topic)\s*[:\-–]\s*(.+)$/i,
 summary:/^(?:executive\s+summary|policy\s+summary|summary|abstract)\s*[:\-–]\s*(.+)$/i,
 scope:/^(?:audience|policy\s+scope|intended\s+audience|access\s+scope|scope\s+type)\s*[:\-–]\s*(.+)$/i,
 brand:/^(?:company|brand|organisation|organization|operating\s+brand)\s*[:\-–]\s*(.+)$/i,
 publicType:/^(?:public\s+(?:policy\s+)?type|policy\s+type)\s*[:\-–]\s*(.+)$/i
};
function detectDate(raw){const v=clean(raw.replace(/^(?:on|from|the)\s+/i,'').replace(/[.,;]$/,'')).slice(0,80);if(!v)return'';
 let m=v.match(/^([12]\d{3})[-/.](0?[1-9]|1[0-2])[-/.](0?[1-9]|[12]\d|3[01])$/);if(m)return validISO(`${m[1]}-${m[2].padStart(2,'0')}-${m[3].padStart(2,'0')}`);
 m=v.match(/^(0?[1-9]|[12]\d|3[01])[\/.-](0?[1-9]|[12]\d|3[01])[\/.-]([12]\d{3})$/);if(m){const a=Number(m[1]),b=Number(m[2]);if(a<=12&&b<=12)return'';const month=a>12?b:a,day=a>12?a:b;return validISO(`${m[3]}-${String(month).padStart(2,'0')}-${String(day).padStart(2,'0')}`)}
 m=v.match(/^([12]\d{3})\-(0?[1-9]|1[0-2])\-(0?[1-9]|[12]\d|3[01])T/);if(m)return validISO(`${m[1]}-${m[2].padStart(2,'0')}-${m[3].padStart(2,'0')}`);
 const months={january:1,february:2,march:3,april:4,may:5,june:6,july:7,august:8,september:9,october:10,november:11,december:12};
 m=v.match(/^(?:(\d{1,2})(?:st|nd|rd|th)?\s+)?(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2})(?:st|nd|rd|th)?(?:,\s*|\s+)([12]\d{3})$/i);if(m&&m[1]==null)return validISO(`${m[4]}-${String(months[m[2].toLowerCase()]).padStart(2,'0')}-${String(Number(m[3])).padStart(2,'0')}`);
 m=v.match(/^(\d{1,2})(?:st|nd|rd|th)?\s+(January|February|March|April|May|June|July|August|September|October|November|December)(?:,?\s+)([12]\d{3})$/i);if(m)return validISO(`${m[3]}-${String(months[m[2].toLowerCase()]).padStart(2,'0')}-${String(Number(m[1])).padStart(2,'0')}`);
 return'';
}
function validISO(v){const d=new Date(v+'T12:00:00Z');return Number.isNaN(d.getTime())||d.toISOString().slice(0,10)!==v?'':v}
function inferMetadata(source,fileName){const lines=source.split(/\r?\n/).map(x=>clean(x).replace(/\s+/g,' ')).filter(Boolean);const proposals={};const warnings=[];
 function add(key,value,evidence,confidence='high'){if(!value||proposals[key])return;proposals[key]={value,evidence,confidence,selected:confidence==='high'&&!['scope','brand','publicType'].includes(key)};}
 lines.forEach((line,index)=>{if(index>3500)return;for(const [key,rx] of Object.entries(LABELS)){const m=line.match(rx);if(!m)continue;let val=clean(m[1]).slice(0,key==='summary'?3000:350);if(key==='effectiveDate'||key==='reviewDate'){const iso=detectDate(val);if(!iso){warnings.push(`${key==='effectiveDate'?'Effective':'Review'} date could not be resolved unambiguously: ${val}`);continue}val=iso}if(key==='version'){val=val.match(/^([A-Za-z0-9][\w.\-]{0,24})\b/)?.[1]||''}if(key==='documentId'){val=val.match(/^[A-Za-z0-9][A-Za-z0-9._\-\/]{0,118}/)?.[0]||''}if(key==='scope'){if(/\bexternal|public|customer\b/i.test(val))val='external';else if(/\binternal|staff|employee\b/i.test(val))val='internal';else continue}if(key==='brand'){if(/SKANDI\s*TRAVELS/i.test(val))val='SKANDI TRAVELS';else if(/\bALTEA|ALT[ÉE]A/i.test(val))val='ALTEA';else continue}if(key==='title'&&val.length>300)continue;add(key,val,`Line ${index+1}: ${line}`,index>65?'medium':'high')}});
 const twoLineLabels={title:/^(?:policy\s+(?:title|name)|document\s+title|title)\s*:?$/i,documentId:/^(?:document\s+(?:id|number|no\.?|reference)|policy\s+(?:id|number|no\.?))\s*:?$/i,version:/^version\s*:?$/i,effectiveDate:/^effective\s+date\s*:?$/i,reviewDate:/^(?:review\s+date|next\s+review(?:\s+date)?)\s*:?$/i,owner:/^(?:policy\s+owner|owner|responsible\s+department)\s*:?$/i,category:/^category\s*:?$/i,summary:/^summary\s*:?$/i};
 lines.slice(0,350).forEach((line,i)=>{for(const [key,rx] of Object.entries(twoLineLabels)){if(proposals[key]||!rx.test(line))continue;const next=lines[i+1]||'';if(!next||next.length>210||/^(?:\d+\.)?\s*(?:Purpose|Scope|Version|Effective Date|Review Date|Document ID|Owner)\s*:/i.test(next))continue;let value=next;if(key==='effectiveDate'||key==='reviewDate')value=detectDate(next);if(key==='documentId')value=next.match(/^[a-z0-9][\w.\/\-]{0,118}/i)?.[0]||'';if(key==='version')value=next.match(/^[a-z0-9][\w.\-]{0,24}/i)?.[0]||'';add(key,value,`Two-line field near line ${i+1}: ${line} / ${next}`,'medium')}});
 if(!proposals.title){const ignore=/^(skandi\s+(group|travels)|policy\s+control|internal|confidential|document\s+control|page\s+\d+\s+of\s+\d+|table\s+of\s+contents|contents|version\s*[:#]|effective\s+date\s*[:#])/i;const title=lines.slice(0,15).find(x=>x.length>=8&&x.length<=160&&!ignore.test(x)&&!/^(?:\d+(?:\.\d+)*\s+)?(?:purpose|scope|definitions|introduction)$/i.test(x)&&!x.includes(' | ')&&!x.includes('@')&&!/^(?:document|policy)\s*(?:id|no|number)\s*[:#\-]/i.test(x));if(title)add('title',title,`First-page header: ${title}`,'medium')}
 if(!proposals.documentId){const m=fileName.match(/(?:POL|SK|DOC)[-_]?[A-Z]{0,4}[-_]?\d{2,7}/i);if(m)add('documentId',m[0],`Filename: ${fileName}`,'medium')}
 const match=source.match(/\b(?:review(?:ed)?|revised)\s+(?:at\s+least\s+)?every\s+(\d{1,3})\s+(months?|years?)\b/i);if(match){const n=Number(match[1])*(match[2].startsWith('year')?12:1);if(n>0&&n<=120)add('reviewIntervalMonths',n,`Review schedule: ${match[0]}`,'medium')}
 return{proposals,warnings};
}
function classifyHeading(line,next='',hint=''){const v=clean(line);if(!v||v.length>140||v.length<3)return null;let match=v.match(/^(\d+(?:\.\d+){0,3})[.)]?\s+(.{3,115})$/);if(match&&match[2].split(/\s+/).length<=15&&!/[.;]$/.test(match[2]))return{title:match[2],level:Math.min(3,match[1].split('.').length-1),confidence:'high',number:match[1]};
 match=v.match(/^([A-Z])[.)]\s+(.{3,115})$/);if(match&&!/[.;]$/.test(match[2]))return{title:v,level:1,confidence:'high',letter:match[1]};
 match=v.match(/^#{1,4}\s+(.{3,115})$/);if(match)return{title:match[1],level:Math.min(3,Math.max(0,v.match(/^#+/)[0].length-2)),confidence:'high'};
 if(hint==='heading'&&!/[.;]$/.test(v)&&v.split(/\s+/).length<=14)return{title:v,level:0,confidence:'high'};
 if(HEADING_NAMES.test(v.replace(/:$/,''))&&next&&!/^[:;,]/.test(next))return{title:v.replace(/:$/,''),level:0,confidence:'medium'};
 return null;
}
function textToMarkup(lines){return controlledParagraphs(lines)}
function inferSections(source,hints=[]){const lines=String(source||'').split(/\r?\n/).map(s=>s.replace(/\u00a0/g,' ').trim());const headings=[];const startLimit=Math.min(lines.length,10000);let inToc=false;
 for(let i=0;i<startLimit;i++){const s=lines[i];if(/^(table\s+of\s+contents|contents)$/i.test(s)){inToc=true;continue}if(inToc){if(!s){inToc=false;continue}if(/\.{3,}\s*\d+$/.test(s)||(/^\d+(?:\.\d+)*\s+/.test(s)&&/\s+\d{1,3}$/.test(s)))continue;inToc=false}
 const h=classifyHeading(s,lines[i+1],hints[i]);if(h){const following=lines.slice(i+1,i+4).join(' ');if(/^(?:page\s*\d+\s*\/\s*\d+|\d+\s*of\s*\d+)$/i.test(following))continue;headings.push({index:i,...h})}}
 const introduction=lines.slice(0,headings[0]?.index||0);const sections=[],stack=[];const problems=[];
 if(!headings.length){return{sections:[makeSection('Document Content',textToMarkup(lines))],introductionHtml:'',warnings:['No reliable section headings detected. Full source text is preserved in one editable section.'],headingCount:0}}
 for(let h=0;h<headings.length;h++){const item=headings[h],next=headings[h+1]?.index??lines.length;const body=textToMarkup(lines.slice(item.index+1,next));const entry=makeSection(item.title,body);let depth=item.level;
 if(item.number==null&&item.confidence==='medium')depth=0;
 if(depth>stack.length){depth=stack.length;problems.push(`Heading "${item.title}" was flattened because a parent level was missing.`)}
 if(depth===0){sections.push(entry);stack.length=0;stack[0]=entry}else {const parent=stack[depth-1];if(!parent){sections.push(entry);stack.length=0;stack[0]=entry;continue}parent.children.push(entry);stack.length=depth;stack[depth]=entry}
 }
 return{sections,introductionHtml:textToMarkup(introduction),warnings:problems,headingCount:headings.length};
}
// Controlled SKANDI policy markdown: YAML scalar front matter, labelled fields,
// provenance and complete controlled source are distinct regions of the document.
function scalarValue(raw){let s=String(raw||'').trim();if((s.startsWith('"')&&s.endsWith('"'))||(s.startsWith("'")&&s.endsWith("'")))s=s.slice(1,-1);return s.replace(/^`|`$/g,'').trim()}
function boolSource(v){const s=scalarValue(v).toLowerCase();return ['true','yes','y','required','1'].includes(s)?true:['false','no','n','not required','0'].includes(s)?false:null}
function controlledInfo(source){const lines=String(source||'').replace(/\r\n?/g,'\n').split('\n'),fields={},evidence={},notices=[];let frontEnd=-1,controlledStart=-1,fieldSectionSeen=false,inProvenance=false;
 if(lines[0]?.trim()==='---')for(let i=1;i<Math.min(lines.length,100);i++){if(lines[i].trim()==='---'){frontEnd=i;break}const m=lines[i].match(/^([a-z_][a-z0-9_]*)\s*:\s*(.*?)\s*$/i);if(m){const key=m[1].toLowerCase();fields[key]=scalarValue(m[2]);evidence[key]=`Front matter, line ${i+1}`}}
 let inFields=false;for(let i=frontEnd+1;i<lines.length;i++){const l=lines[i].trim();const h=l.match(/^#{1,4}\s+(.+)$/)||l.match(/^(Policy Control fields|Document control & provenance|Full controlled source text)\s*$/i);if(h){const name=h[1].trim().toLowerCase();if(/^(full controlled source text|full source text|controlled source text|full policy text|complete source text|policy body)$/.test(name)){controlledStart=i+1;break}inFields=/^policy control fields$/.test(name);inProvenance=/^document control\s*(?:&|and)\s*provenance$/.test(name);if(inFields)fieldSectionSeen=true;continue}
 if(!inFields&&!inProvenance)continue;if(inProvenance&&/^[-*]?\s*(?:\*\*)?existing live policy control record/i.test(l)){const v=l.match(/\bversion\s+([0-9]+(?:\.[0-9]+)*)/i),st=l.match(/\b(published|draft|approved|archived)\b/i);if(v&&!fields.live_policy_version_observed)fields.live_policy_version_observed=v[1];if(st&&!fields.live_policy_status_observed)fields.live_policy_status_observed=st[1];}const m=l.match(/^[-*]\s+\*\*([^*]+?)\*\*\s*:\s*(.*)$/)||l.match(/^(?:[-*•]\s+)?([A-Za-z][A-Za-z &()/?-]{2,80}?)\s*:\s*(.*)$/);if(m){const key=m[1].trim().toLowerCase().replace(/[^a-z0-9]+/g,'_').replace(/^_|_$/g,'');const val=scalarValue(m[2]);if(val)fields['label_'+key]=val}}
 return{lines,fields,evidence,controlledStart,frontEnd,notices,isControlled:controlledStart>=0&&(frontEnd>=0||fieldSectionSeen)};}
function markdownInline(value){let s=esc(value);s=s.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,(_,$1,$2)=>`<a href="${$2}" rel="noopener noreferrer">${$1}</a>`);s=s.replace(/\*\*([^*\n]+)\*\*/g,'<strong>$1</strong>');s=s.replace(/`([^`\n]+)`/g,'<code>$1</code>');return s}
function controlledParagraphs(lines){let out=[],para=[],list=[],listType='';const flushPara=()=>{if(!para.length)return;const content=para.map(v=>v.trim()).filter(Boolean);if(content.length){const contact=content.some(v=>/^(?:attn:|phone:|email:|website:|\+\d|\d{2,}\s+\w)/i.test(v))||content.some(v=>/^SKANDI\s+TRAVELS\s*\|/i.test(v));out.push(`<p>${content.map(markdownInline).join(contact?'<br>':' ')}</p>`)}para=[]};const flushList=()=>{if(list.length){out.push(`<${listType}>${list.map(s=>`<li>${markdownInline(s)}</li>`).join('')}</${listType}>`);list=[];listType=''}};
 for(const raw of lines){const text=raw.trim();if(!text){flushPara();continue}let li=text.match(/^[-*•]\s+(.+)$/);let typ=li?'ul':'';if(!li){li=text.match(/^\d+[.)]\s+(.+)$/);if(li)typ='ol'}if(li){flushPara();if(list.length&&typ!==listType)flushList();listType=typ;list.push(li[1]);continue}flushList();para.push(text)}flushPara();flushList();return out.join('')||'<p></p>'}
function controlledSections(sourceLines,start){const lines=sourceLines.slice(start),sections=[],stack=[],warnings=[],intro=[],entries=[];let first=-1;
 for(let i=0;i<lines.length;i++){const l=lines[i].trim(),m=l.match(/^(#{2,5})\s+(.+)$/)||(/^\d{1,3}[.)]\s+[A-Z][^.;]{3,115}$/.test(l)?['', '##',l]:null)||(/^[A-Z][.)]\s+[A-Z][^.;]{3,115}$/.test(l)?['','###',l]:null)||(entries.some(e=>e.depth===0)&&i>0&&!lines[i-1].trim()&&!lines[i+1]?.trim()&&/^[A-Z][A-Za-z &-]{5,100}$/.test(l)&&l.trim().split(/\s+/).length>=3?['','###',l]:null);if(!m)continue;const header=m[2].trim(),number=header.match(/^(\d{1,3})(?:[.)]|\s*[-–])\s+(.+)$/);const roman=header.match(/^([A-Z])[.)]\s+(.+)$/);const hierarchy=m[1].length;
 if(first<0&&hierarchy<=2&&!number){warnings.push(`Unexpected heading before numbered policy sections: ${header}. Verify heading order.`)}
 const title=number?number[2]:header,depth=hierarchy<=2?0:hierarchy-2;
 entries.push({index:i,title,depth:Math.min(3,depth),number:number?.[1]||'',roman:roman?.[1]||''});if(first<0)first=i}
 if(first<0)return{sections:[makeSection('Document Content',controlledParagraphs(lines))],introductionHtml:'',headingCount:0,warnings:['No structured legal headings were identified. Source text was retained in one section.']};
 intro.push(...lines.slice(0,first));for(let i=0;i<entries.length;i++){const e=entries[i],following=entries[i+1]?.index??lines.length,item=makeSection(e.title,controlledParagraphs(lines.slice(e.index+1,following)));let depth=e.depth;if(depth>stack.length){warnings.push(`Heading \\"${e.title}\\" has no parent and was promoted one level.`);depth=stack.length}if(depth===0){sections.push(item);stack.length=0;stack[0]=item}else{stack[depth-1].children.push(item);stack.length=depth;stack[depth]=item}}
 return{sections,introductionHtml:controlledParagraphs(intro),headingCount:entries.length,warnings};}
function parseControlledMarkdown(source,fileName){const c=controlledInfo(source);if(!c.isControlled)return null;const f=c.fields,proposals={},warnings=[],notes=[];const from=(key,label)=>f[key]!==undefined?{value:f[key],evidence:`${c.evidence[key]||label}: ${key}`,key}:null;
 function pick(key,value,evidence,selected=true,confidence='high'){if(value===null||value===undefined||value==='')return;proposals[key]={value,confidence,evidence,selected}}
 const name=from('policy_name')||from('label_policy_name','Policy Control fields');if(name)pick('title',name.value,name.evidence);
 const doc=from('document_id')||from('label_document_id','Document control');if(doc)pick('documentId',doc.value,doc.evidence);
 const cat=from('category')||from('label_category','Policy Control fields');if(cat)pick('category',cat.value,cat.evidence);
 const slug=from('slug')||from('label_slug','Policy Control fields');if(slug)pick('slug',slug.value,slug.evidence);
 const owner=from('policy_owner_department_code')||from('label_policy_owner_full_department_code','Policy Control fields');if(owner)pick('owner',owner.value,owner.evidence);
 const visibility=from('visibility')||from('label_external_or_internal','Policy Control fields');if(visibility){const v=visibility.value.toLowerCase();if(v==='external'||v==='internal')pick('scope',v,visibility.evidence);else warnings.push(`Scope needs review: ${visibility.value}`)}
 const brand=from('brand')||from('label_brand','Policy Control fields');if(brand&&['SKANDI TRAVELS','ALTEA'].includes(brand.value.toUpperCase()))pick('brand',brand.value.toUpperCase(),brand.evidence);
 const order=from('sort_order')||from('label_sort_order','Policy Control fields');if(order){const n=Number(order.value);if(Number.isSafeInteger(n)&&n>=0&&n<=100000)pick('sortOrder',n,order.evidence);else warnings.push(`Invalid sort order: ${order.value}`)}
 const interval=from('review_interval_months')||from('review_schedule')||from('label_review_schedule','Policy Control fields');let months=0;if(interval){const s=interval.value.toLowerCase(),m=s.match(/(?:every\s+)?(\d{1,3})\s+(months?|years?)\b/);months=/^\d{1,3}$/.test(s)?Number(s):m?Number(m[1])*(m[2].startsWith('year')?12:1):0;if(months>0&&months<=120){pick('reviewMode','months',interval.evidence);pick('reviewIntervalMonths',months,interval.evidence)}else warnings.push(`Review schedule could not be interpreted: ${interval.value}`)}
 if(f.review_mode&&['none','months','custom'].includes(f.review_mode)&&!proposals.reviewMode)pick('reviewMode',f.review_mode,'Front matter: review_mode');
 const ack=from('acknowledgement_required')||from('label_acknowledgment_required','Policy Control fields')||from('label_acknowledgement_required','Policy Control fields');if(ack){const v=boolSource(ack.value);if(v!==null)pick('acknowledgementRequired',v,ack.evidence);else warnings.push(`Unrecognized acknowledgement setting: ${ack.value}`)}
 const feat=from('featured')||from('label_featured_policy','Policy Control fields');if(feat){const v=boolSource(feat.value);if(v!==null)pick('featured',v,feat.evidence)}
 const effective=from('source_effective_date')||from('label_source_effective_date','Document control');if(effective){const d=detectDate(effective.value);if(d)pick('effectiveDate',d,effective.evidence);else warnings.push(`Source effective date requires manual review: ${effective.value}`)}
 const vers=from('source_version')||from('label_controlled_source_version','Document control');if(vers)pick('version',vers.value,vers.evidence,false);
 const live=from('live_policy_version_observed'),liveStatus=from('live_policy_status_observed');const actual=policies.find(p=>doc?.value&&String(p.documentId||'').toUpperCase()===String(doc.value).toUpperCase());const currentVersion=String(actual?.version||live?.value||'');const currentStatus=String(actual?.status||liveStatus?.value||'');const conflict=!!(currentVersion&&vers?.value&&currentVersion!==vers.value);
 if(currentVersion){notes.push(`Observed existing live policy version: ${currentVersion}${currentStatus?' ('+currentStatus+')':''}. This is provenance, not imported document version.`)}
 if(conflict)warnings.push(`VERSION RECONCILIATION REQUIRED: controlled source ${vers.value}; observed live record ${currentVersion}. Never overwrite the live document without comparing content and approved revisions.`);
 const proposed=from('metadata_assignment_status');if(proposed?.value)notes.push(`Metadata assignment status: ${proposed.value}. Suggested classifications remain reviewable and are not published by import.`);
 if(f.live_next_review_date_observed)notes.push(`Observed live review date ${f.live_next_review_date_observed} was not imported as a new source review-date proposal.`);
 const structure=controlledSections(c.lines,c.controlledStart);warnings.push(...structure.warnings);
 // Policy type is suggested, not asserted: only the explicit policy title supports this classification.
 const type=String(name?.value||'').toLowerCase();const inferred=/\bcookies?\b/.test(type)?'cookies':/\bprivacy\b/.test(type)?'privacy':/\baccessibility\b/.test(type)?'accessibility':'';
 if(inferred)pick('publicType',inferred,`Inferred from policy name: ${name.value}`,false,'medium');
 return{fileName,source,proposals,sections:structure.sections,introductionHtml:structure.introductionHtml,warnings,notes,headings:structure.headingCount,createdAt:new Date().toISOString(),preserveSource:true,controlled:true,sourceVersion:vers?.value||'',observedLiveVersion:currentVersion,observedLiveStatus:currentStatus,reconciliationRequired:conflict,documentId:doc?.value||''};}

function analyzeDocument(source,fileName,hints=[]){const data=String(source||'').replace(/\r\n?/g,'\n').replace(/[\u2028\u2029]/g,'\n').replace(/\u0000/g,'').slice(0,200000);if(data.trim().length<35)throw new Error('Not enough readable document text was detected. Try OCR or a clearer source document.');const special=parseControlledMarkdown(data,fileName);if(special)return special;const meta=inferMetadata(data,fileName);const blocks=inferSections(data,hints);return{fileName,source:data,proposals:meta.proposals,sections:blocks.sections,introductionHtml:blocks.introductionHtml,warnings:[...meta.warnings,...blocks.warnings],headings:blocks.headingCount,createdAt:new Date().toISOString(),preserveSource:true};}
function scriptOnce(src){return new Promise((resolve,reject)=>{const el=document.createElement('script');el.src=src;el.async=true;el.onload=resolve;el.onerror=()=>reject(new Error(`Import library unavailable: ${src.split('/').pop()}. Check browser/network access.`));document.head.appendChild(el)})}
async function getTesseract(){if(!window.Tesseract?.createWorker)await scriptOnce('https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js');return window.Tesseract}
function ocrLayout(data){const blocks=Array.isArray(data?.blocks)?data.blocks:[];let regions=[];for(const b of blocks){const paras=Array.isArray(b.paragraphs)?b.paragraphs:[];for(const p of paras){let out=[];for(const line of p.lines||[]){const words=(line.words||[]).map(w=>String(w.text||'').trim()).filter(Boolean);const txt=words.join(' ').trim();if(txt)out.push(txt)}if(out.length)regions.push(out.join('\n'))}}return regions.length?regions.join('\n\n'):String(data?.text||'');}
async function imageOcr(file){const t=await getTesseract(),worker=await t.createWorker('eng');try{const r=await worker.recognize(file,{}, {text:true,blocks:true});return{source:ocrLayout(r.data),confidence:r.data?.confidence||0}}finally{await worker.terminate()}}
function setImportProgress(percent,message){const p=$('importProgress'),m=$('importMessage');if(p)p.style.width=`${Math.max(0,Math.min(100,percent))}%`;if(m)m.textContent=message||''}
async function getPdfJs(){const pdfjs=await import('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.10.38/pdf.min.mjs');pdfjs.GlobalWorkerOptions.workerSrc='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.10.38/pdf.worker.min.mjs';return pdfjs}
async function extractPdf(file,allowOcr=true){const pdfjs=await getPdfJs();const buffer=await file.arrayBuffer();const pdf=await pdfjs.getDocument({data:buffer,useSystemFonts:true}).promise;const pages=[],notes=[],maxPages=80;let ocrWorker=null;
 try{for(let num=1;num<=Math.min(pdf.numPages,maxPages);num++){const page=await pdf.getPage(num);const content=await page.getTextContent({includeMarkedContent:false});const raw=content.items.filter(x=>typeof x.str==='string');const byRow=[];
 for(const item of raw){const t=item.transform||[],x=Number(t[4]||0),y=Number(t[5]||0),size=Math.hypot(t[0]||0,t[1]||0)||Math.abs(t[3]||0)||10,entry={txt:item.str,x,y,size};let row=byRow.find(r=>Math.abs(r.y-y)<=Math.max(2.5,Math.min(5,size*.28)));if(!row){row={y,entries:[]};byRow.push(row)}row.entries.push(entry)}
 byRow.sort((a,b)=>b.y-a.y);const textLines=byRow.map(r=>{r.entries.sort((a,b)=>a.x-b.x);return{text:r.entries.map(e=>e.txt).join(' ').replace(/\s+/g,' ').trim(),size:Math.max(...r.entries.map(e=>e.size)),y:r.y}}).filter(x=>x.text);const median=textLines.map(x=>x.size).sort((a,b)=>a-b)[Math.floor(textLines.length/2)]||11;let previous=null;let pageText=textLines.map(r=>{const space=previous&&previous.y-r.y>median*1.7?'\n':'';previous=r;const heading=/^\d{1,3}[.)]\s+[A-Z]/.test(r.text)?`## ${r.text}`:/^[A-Z][.)]\s+[A-Z]/.test(r.text)?`### ${r.text}`:(r.size>median*1.26&&r.text.length<120?`## ${r.text}`:r.text);return space+heading}).join('\n');
 if(clean(pageText).length<50&&allowOcr){setImportProgress(Math.round(num/pdf.numPages*85),`Page ${num}/${pdf.numPages}: image-only page, running OCR locally…`);try{if(!ocrWorker){const t=await getTesseract();ocrWorker=await t.createWorker('eng')}const vp=page.getViewport({scale:2});const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{alpha:false});canvas.width=Math.ceil(vp.width);canvas.height=Math.ceil(vp.height);await page.render({canvasContext:ctx,viewport:vp}).promise;const r=await ocrWorker.recognize(canvas,{}, {text:true,blocks:true});pageText=ocrLayout(r.data).trim();if(!pageText)notes.push(`Page ${num}: OCR produced no readable text.`);else if((r.data?.confidence||0)<70)notes.push(`Page ${num}: OCR confidence is low; verify imported content against source.`)}catch(error){notes.push(`Page ${num}: OCR unavailable (${error.message}).`)}}
 pages.push(pageText);setImportProgress(Math.round(num/pdf.numPages*85),`Reading page ${num} of ${pdf.numPages}…`)}
 if(pdf.numPages>maxPages)notes.push(`PDF contains ${pdf.numPages} pages; only the first ${maxPages} were processed. Import the remaining pages separately.`);
 return{source:pages.join('\n\n'),warnings:notes};}
 finally{if(ocrWorker)await ocrWorker.terminate().catch(()=>{});await pdf.destroy()}}
async function extractDocx(file){if(!window.mammoth?.extractRawText)await scriptOnce('https://cdn.jsdelivr.net/npm/mammoth@1.13.0/mammoth.browser.min.js');const buff=await file.arrayBuffer();const [raw,styled]=await Promise.all([window.mammoth.extractRawText({arrayBuffer:buff}),window.mammoth.convertToHtml({arrayBuffer:buff})]);const warns=[...(raw.messages||[]),...(styled.messages||[])].filter(m=>m.type==='warning').map(m=>m.message).slice(0,12);let text=raw.value||'';const doc=document.createElement('div');doc.innerHTML=sanitize(styled.value||'');const heads=[];if(doc.querySelector('h1,h2,h3,h4')){const walk=(node)=>{if(node.nodeType!==1)return'';if(/^H[1-4]$/.test(node.tagName))return`\n${'#'.repeat(Number(node.tagName.slice(1)))} ${node.textContent.trim()}\n`;if(node.tagName==='P')return`\n${node.textContent.trim()}\n`;if(node.tagName==='LI')return`\n• ${node.textContent.trim()}\n`;if(node.tagName==='TABLE')return`\n${[...node.querySelectorAll('tr')].map(tr=>[...tr.querySelectorAll('th,td')].map(t=>t.textContent.trim()).join(' | ')).join('\n')}\n`;if(node.tagName==='UL'||node.tagName==='OL')return[...node.children].map(walk).join('');return[...node.childNodes].map(walk).join('')};const refined=walk(doc);if(refined.trim().length>text.trim().length*.65)text=refined}return{source:text,warnings:warns}}
async function extractFile(file){const name=file.name||'uploaded-document',ext=name.split('.').pop().toLowerCase();if(file.size>14*1024*1024)throw new Error('File exceeds 14 MB. Split large documents into smaller parts.');
 if(ext==='pdf')return extractPdf(file,true);if(ext==='docx')return extractDocx(file);if(['jpg','jpeg','png','webp','bmp'].includes(ext)){setImportProgress(13,'Recognizing image text locally (OCR)…');const r=await imageOcr(file);return{source:r.source,warnings:r.confidence<70?['Image OCR confidence is low. Verify every extracted field and paragraph.']:[]}}
 if(['txt','md','markdown','csv'].includes(ext))return{source:await file.text(),warnings:[]};if(['html','htm'].includes(ext)){const text=await file.text();const doc=new DOMParser().parseFromString(text,'text/html');doc.querySelectorAll('script,style,noscript,iframe').forEach(x=>x.remove());return{source:doc.body?.innerText||doc.body?.textContent||'',warnings:[]}}throw new Error('Supported formats: PDF, DOCX, TXT, Markdown, HTML, PNG, JPG, WebP and BMP.')}
function fieldControl(key,value){if(key==='summary')return `<textarea class="textarea" rows="3" data-suggestion="${key}">${esc(value)}</textarea>`;if(['scope','brand','reviewMode','publicType','acknowledgementRequired','featured'].includes(key)){const options={scope:[['external','External'],['internal','Internal']],brand:[['SKANDI TRAVELS','SKANDI TRAVELS'],['ALTEA','ALTEA']],reviewMode:[['none','No scheduled review'],['months','Every N months'],['custom','Specific date']],publicType:[['custom','Custom'],['cookies','Cookies'],['privacy','Privacy'],['accessibility','Accessibility'],['terms','Terms'],['bookingTerms','Booking terms']],acknowledgementRequired:[['true','Yes'],['false','No']],featured:[['true','Yes'],['false','No']]};return `<select class="select" data-suggestion="${key}">${options[key].map(([v,label])=>`<option value="${esc(v)}" ${String(value)===v?'selected':''}>${esc(label)}</option>`).join('')}</select>`}if(['effectiveDate','reviewDate'].includes(key))return `<input class="input" type="date" data-suggestion="${key}" value="${esc(value)}">`;return `<input class="input" ${['sortOrder','reviewIntervalMonths'].includes(key)?'type="number"':'type="text"'} data-suggestion="${key}" value="${esc(value)}">`}

function importReview(){const a=importState;if(!a)return'';const existingMatch=!!(current?._id&&a.documentId&&String(current.documentId||'').toUpperCase()===String(a.documentId).toUpperCase());return `<div class="card"><div class="card-head"><h2>Extraction review</h2><span class="small muted">${esc(a.fileName)} · ${a.headings} headings</span></div><div class="card-body"><div class="notice">No document content is automatically published. Review suggested values, choose what to apply, and save the resulting policy as a draft. A missing or ambiguous value is never invented.</div>${a.notes?.length?`<div class="notice">${a.notes.map(esc).join(' · ')}</div>`:''}${a.warnings.length?`<div class="notice warning">${a.warnings.slice(0,12).map(esc).join(' · ')}</div>`:''}<div class="review-list">${FIELD_MAP.map(([key,label])=>{const v=a.proposals[key];return `<div class="review-row ${v?.confidence==='medium'?'warn':''}"><input type="checkbox" data-include="${key}" aria-label="Use ${esc(label)}" ${v?.selected?'checked':''} ${!v?'disabled':''}><div><strong>${esc(label)}</strong><small>${v?'Match: '+v.confidence:'Not identified in source'}</small></div><div class="review-value">${v?`${fieldControl(key,v.value)}<div class="source">Evidence: ${esc(v.evidence)}</div>`:'<span class="muted">Review manually in the editor if needed.</span>'}</div></div>`}).join('')}</div><div class="card" style="margin-top:14px"><div class="card-head"><h2>Document body and heading structure</h2></div><div class="card-body"><label class="check"><input id="includeSections" type="checkbox" checked>Include ${esc(a.sections.length)} top-level sections (${esc(a.headings)} headings detected)</label><label class="check"><input id="includeIntro" type="checkbox" checked>Include document introduction</label><p class="small muted">For SKANDI controlled Markdown, provenance and Policy Control field blocks are excluded from legal content; the body starts at Full controlled source text. Numbered and nested headings, paragraphs and bulleted lists are preserved. Verify OCR and complex PDF layouts against their source.</p>${a.reconciliationRequired?`<div class="notice warning"><strong>Controlled document protection:</strong> The source version differs from the observed published version. You may review this import as an unsaved draft, or explicitly compare it against the currently selected matching published record. No overwrite occurs automatically.</div>`:''}${a.reconciliationRequired?(existingMatch?`<label class="check"><input type="checkbox" id="reconciledImport">I have compared the full source with the selected current policy (${esc(current.version)}); I authorize importing these reviewed changes into that existing record.</label>`:`<div class="notice warning">To reconcile, open the matching policy in the Documents register, then return to Document Import and compare both versions. The extracted suggestions will remain available.</div>`):''}<label class="field"><span class="field-title">Apply destination</span><select class="select" id="importDestination"><option value="new">Create a new unsaved draft for reconciliation</option>${current&&(!a.reconciliationRequired||existingMatch)?'<option value="existing">Apply reviewed content to selected policy (requires Save)</option>':''}</select></label><div class="flex end" style="margin-top:13px"><button class="button" id="newImport">Import another document</button><button class="button" id="showExtracted">Review original extracted text</button><button class="button primary" id="applyImport">Apply to editor</button></div><div id="sourceTextPreview" class="source-view hidden" style="margin-top:13px"></div></div></div></div></div>`}
function renderImport(){if(!importState){$('content').innerHTML=`<div class="card"><div class="card-head"><h2>Import policy or controlled document</h2></div><div class="card-body"><label class="drop" id="dropZone"><strong>Upload a document for structured extraction</strong><span>PDF · DOCX · TXT · Markdown · HTML · JPG · PNG · WebP · BMP</span><input id="pdfFile" type="file" accept=".pdf,.docx,.txt,.md,.markdown,.csv,.html,.htm,.png,.jpg,.jpeg,.webp,.bmp,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"><span>PDF/DOCX paragraphs, numbering and headings are analyzed. Scanned pages use on-device OCR when browser support is available.</span></label><div style="margin:16px 0"><label class="field-title" for="pastedImport">Paste full policy text or controlled Markdown</label><textarea class="textarea" id="pastedImport" rows="9" placeholder="Paste the entire Markdown policy, including the --- metadata block, Policy Control fields, provenance and Full controlled source text…"></textarea><p class="small muted">You can paste directly from a .md file. The importer separates source metadata from the legal body and does not write to the live policy until saved.</p></div><div class="flex" style="margin:13px 0"><label class="check"><input id="ocrEnabled" type="checkbox" checked>Use local OCR for scanned PDF pages and images</label></div><button class="button primary" id="importPdfBtn">Read and analyze document</button><div class="progress" style="margin-top:14px"><div id="importProgress"></div></div><p class="small muted" id="importMessage" role="status" style="margin-top:8px"></p><div class="tip">Document text is processed in your browser. PDF, Word and OCR libraries are loaded from public CDNs; a network connection is needed. Import does not upload source files or write to Supabase until Save. For legally sensitive material, verify every field, including dates and section boundaries, before publishing.</div></div></div>`;
 const zone=$('dropZone');for(const ev of ['dragenter','dragover'])zone.addEventListener(ev,e=>{e.preventDefault();zone.classList.add('over')});for(const ev of ['dragleave','drop'])zone.addEventListener(ev,e=>{e.preventDefault();zone.classList.remove('over')});zone.addEventListener('drop',e=>{const f=e.dataTransfer?.files?.[0];if(f){const target=$('pdfFile');try{const dt=new DataTransfer();dt.items.add(f);target.files=dt.files}catch{zone.dataset.fileName=f.name}zone._droppedFile=f}});
 $('importPdfBtn').onclick=async()=>{const file=zone._droppedFile||$('pdfFile')?.files?.[0];const pasted=clean($('pastedImport')?.value);if(!file&&!pasted){status('Choose a source file or paste document text first.','error');return}zone._droppedFile=null;const btn=$('importPdfBtn');btn.disabled=true;status('');try{setImportProgress(5,file?`Opening ${file.name}…`:'Analyzing pasted document text…');const ext=file?file.name.split('.').pop().toLowerCase():'';let result;if(pasted)result={source:pasted,warnings:file?['Pasted text was used instead of the selected file.']:[]};else if(ext==='pdf'&&!$('ocrEnabled').checked)result=await extractPdf(file,false);else result=await extractFile(file);setImportProgress(93,'Detecting document fields and section hierarchy…');const parsed=analyzeDocument(result.source,pasted?'Pasted document text':file.name);parsed.warnings.unshift(...(result.warnings||[]));importState=parsed;setImportProgress(100,'Extraction complete. Review suggestions and source evidence.');renderImport()}catch(error){status(error.message||'Document extraction failed.','error');setImportProgress(0,'Import failed.')}finally{btn.disabled=false}};
 }else{$('content').innerHTML=importReview();$('showExtracted').onclick=()=>{const el=$('sourceTextPreview');el.textContent=importState.source;el.classList.toggle('hidden')};$('applyImport').onclick=applyImport;$('newImport').onclick=()=>{importState=null;renderImport()}}}
function applyImport(){if(!importState)return;const a=importState;const dest=$('importDestination').value;if(dest==='existing'&&a.reconciliationRequired&&(!current?._id||String(current.documentId||'').toUpperCase()!==String(a.documentId).toUpperCase()||!$('reconciledImport')?.checked)){status('First compare the selected existing policy against the controlled source and explicitly confirm reconciliation.','error');return}if(dest==='existing'&&current){if(!confirm(`Replace the currently selected policy's content with imported values and sections? This will not save or publish until you explicitly save.`))return}else if(dirty&&!confirm('Start a new unsaved policy from this import? Existing unsaved changes will be lost.'))return;
 const p=dest==='existing'&&current?current:defaultPolicy();let count=0;for(const [key] of FIELD_MAP){if(!$(`content`)?.querySelector(`[data-include="${key}"]`)?.checked)continue;const input=$('content').querySelector(`[data-suggestion="${key}"]`);if(!input)continue;let val=clean(input.value);if(!val)continue;if(['effectiveDate','reviewDate'].includes(key)&&!validISO(val)){status(`Invalid ${key}. Review the original document.`, 'error');return}if(key==='reviewIntervalMonths'||key==='sortOrder'){val=Number(val);if(!Number.isSafeInteger(val)||(key==='reviewIntervalMonths'?(val<1||val>120):(val<0||val>100000))){status(`Invalid ${key}. Review original document.`, 'error');return}if(key==='reviewIntervalMonths')p.reviewMode='months'}if(key==='acknowledgementRequired'||key==='featured')val=val==='true';if(key==='version'&&a.reconciliationRequired){status('The controlled source version is older than the observed published version. Import it as supporting evidence rather than assigning that version.','error');return}p[key]=val;count++}
 if($('includeSections').checked){p.sections=JSON.parse(JSON.stringify(a.sections));count++}if($('includeIntro').checked){p.introductionHtml=a.introductionHtml;count++}if(dest!=='existing'){p.status='Draft';p.active=false;p._id='';p.policyId='';if(a.reconciliationRequired)p.version='1.0'}if(p.title&&!p.slug)p.slug=slugify(p.title);if(a.fileName.toLowerCase().endsWith('.pdf'))p.sourcePdfName=a.fileName;
 p.__controlledImportWarning=a.reconciliationRequired&&dest!=='existing'?{sourceVersion:a.sourceVersion,liveVersion:a.observedLiveVersion,documentId:a.documentId}:null;current=p;revisions=dest==='existing'?revisions:[];view='editor';setDirty(true);render();status(`Imported ${count} selected fields/content groups from ${a.fileName}. Review all metadata and sections before saving.`);toast('Document imported into an unsaved draft.');}
})();
