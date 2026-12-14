// VOY public reader. Shared authored-page rendering lives in voy-page-renderer.js.
const SOURCE="SKANDI_VOY_MAGAZINE";
const PARENT="SKANDI_WIX_PARENT";
let MASTER_CONFIG_STATE=null;
function renderMasterBranding(payload){
  MASTER_CONFIG_STATE=payload||MASTER_CONFIG_STATE||{};
  const language=String(MASTER_CONFIG_STATE.settings?.language||"EN").toLowerCase();
  const slogans=MASTER_CONFIG_STATE.brand?.slogans?.voy||{};
  const target=document.getElementById("voyMasterSlogan");
  if(target)target.textContent=slogans[language]||slogans.en||"";
  document.documentElement.lang=({en:"en",sv:"sv",no:"no",da:"da",fi:"fi"})[language]||"en";
}
let state={issues:[],structuredPages:[],categories:[],banners:[],travelCards:[],globalInteractions:[],activeInteractions:[],activeIssue:null,pdf:null,pdfTask:null,pages:[],issuePages:[],pageElements:[],totalPages:0,textIndex:[],flip:null,currentPage:0,programmaticPage:null,pageInteractionCounts:{},showInteractiveHints:true,mode:'magazine',loadId:0,overflowPages:new Set(),saving:false,saveTimer:null};

const $=id=>document.getElementById(id);
function post(type,payload={}){window.parent.postMessage({source:SOURCE,type,...payload},"*")}
function esc(v=""){return String(v??"").replace(/[&<>"']/g,s=>({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[s]))}
function status(msg,mode=""){const e=$("status");e.textContent=msg||"";e.className=msg?`status show ${mode}`:"status"}
function arr(v){return Array.isArray(v)?v:String(v||"").split(",").map(x=>x.trim()).filter(Boolean)}
function fmt(v){if(!v)return "";try{return new Date(v).toLocaleDateString(undefined,{month:"short",year:"numeric"})}catch(e){return String(v)}}

function parseList(v){
  if(Array.isArray(v))return v;
  if(!v)return [];
  if(typeof v==="string"){
    try{const parsed=JSON.parse(v);return Array.isArray(parsed)?parsed:[]}catch(e){return []}
  }
  return [];
}
function clamp(v,min,max){return Math.min(max,Math.max(min,v))}
function pct(v,fallback=0){
  if(v===undefined||v===null||v==="")return fallback;
  const raw=String(v).trim();
  let n=Number(raw.replace("%",""));
  if(!Number.isFinite(n))return fallback;
  if(!raw.includes("%")&&Math.abs(n)<=1)n*=100;
  return clamp(n,0,100);
}
function issueKey(issue=state.activeIssue){return String(issue?.issueId||issue?._id||"")}
// Browser-local, public-issue reading positions; never transmitted to the parent/provider.
const VOY_POSITION_KEY='skandi.voy.reading-position.v1';
const VOY_POSITION_MAX=12, VOY_POSITION_AGE=90*24*60*60*1000;
function issueRevision(issue){
  const value=Number(issue?.snapshotRevision||issue?.revision);
  return Number.isSafeInteger(value)&&value>0?value:0;
}
function readPositions(){
  try{
    const rows=JSON.parse(window.localStorage.getItem(VOY_POSITION_KEY)||'[]');
    if(!Array.isArray(rows))return [];
    const now=Date.now();
    return rows.filter(row=>row&&typeof row.issueId==='string'&&row.issueId.length<=180&&Number.isSafeInteger(row.revision)&&row.revision>0&&Number.isInteger(row.page)&&row.page>1&&row.page<=500&&Number.isFinite(row.updatedAt)&&row.updatedAt<=now&&now-row.updatedAt<=VOY_POSITION_AGE).sort((a,b)=>b.updatedAt-a.updatedAt).slice(0,VOY_POSITION_MAX);
  }catch(_){return []}
}
function savedPosition(issue){
  const revision=issueRevision(issue);if(!revision)return 0;
  return readPositions().find(row=>row.issueId===issueKey(issue)&&row.revision===revision)?.page||0;
}
function storePositions(rows){
  try{if(rows.length)window.localStorage.setItem(VOY_POSITION_KEY,JSON.stringify(rows.slice(0,VOY_POSITION_MAX)));else window.localStorage.removeItem(VOY_POSITION_KEY)}catch(_){}
}
function rememberPosition(){
  const issue=state.activeIssue,revision=issueRevision(issue),key=issueKey(issue),page=state.currentPage+1;
  if(!state.positionReady||!key||!revision||!state.totalPages||page>state.totalPages)return;
  const rows=readPositions().filter(row=>row.issueId!==key);
  if(page>1)rows.unshift({issueId:key,revision,page,updatedAt:Date.now()});
  storePositions(rows);updateDiscovery();renderFeaturedResume();
}
function renderFeaturedResume(){
  const issue=featuredIssue(),page=savedPosition(issue),button=$('featuredResumeBtn');
  button.hidden=!issue||!page;button.textContent=page?'Continue reading · page '+page:'';
}
function featuredIssue(){
  return state.issues.find(issue=>issue.featured)||[...state.issues].sort((a,b)=>(Date.parse(b.publishDate||b.publishedAt)||0)-(Date.parse(a.publishDate||a.publishedAt)||0))[0];
}
function renderFeatured(){
  const issue=featuredIssue(),section=$('featuredIssue'),cover=$('featuredIssueCover'),stories=$('featuredStoryList');
  section.hidden=!issue;cover.replaceChildren();stories.replaceChildren();$('featuredStories').hidden=true;
  if(!issue){renderFeaturedResume();return}
  $('featuredIssueTitle').textContent=issue.title||'VOY Magazine';
  $('featuredIssueEdition').textContent=['Featured issue',issue.edition,fmt(issue.publishDate)].filter(Boolean).join(' · ');
  $('featuredIssueSummary').textContent=issue.summary||issue.subtitle||'';
  $('featuredIssueTags').innerHTML=arr(issue.destinations||issue.destinationTags).slice(0,6).map(tag=>'<span class="pill">'+esc(tag)+'</span>').join('');
  const image=safeHttpUrl(issue.coverImageUrl||issue.imageUrl);
  if(image){const img=document.createElement('img');img.src=image;img.alt='';img.addEventListener('error',()=>{img.remove();cover.classList.add('is-empty')},{once:true});cover.appendChild(img);cover.classList.remove('is-empty')}
  else cover.classList.add('is-empty');
  const entries=state.structuredPages.filter(row=>String(row.issueId||row.issue_id||'')===issueKey(issue)).sort((a,b)=>Number(a.pageNo||a.page_no)-Number(b.pageNo||b.page_no));
  entries.map((row,index)=>({row,index})).filter(({row})=>['feature','section-opener','destination-grid','experiences','nightlife','photo-essay','interview','culinary','itinerary','spread-left'].includes(row.template)&&String(row.title||'').trim()).slice(0,4).forEach(({row,index})=>{
    const button=document.createElement('button');button.type='button';button.className='voy-featured-story';button.dataset.featuredPage=String(index+1);
    const title=document.createElement('strong');title.textContent=row.title;const label=document.createElement('span');label.textContent='Page '+(index+1);
    button.append(title,label);button.addEventListener('click',()=>openIssueForReading(issueKey(issue),{page:index+1}).catch(readerError));stories.appendChild(button);
  });
  $('featuredStories').hidden=!stories.children.length;renderFeaturedResume();
}
function renderChapters(){
  const select=$('chapterSelect'),items=new Map();select.replaceChildren(new Option('Choose a chapter',''));
  state.issuePages.forEach((row,index)=>{
    if(['cover','contents','section-opener'].includes(row.template)&&String(row.title||'').trim())items.set(index+1,row.title);
  });
  state.issuePages.forEach((row,index)=>{
    if(row.template!=='contents')return;
    state.pageElements[index]?.querySelectorAll('[data-structured-page]').forEach(link=>{
      const page=pageNumberFromAuthored(link.getAttribute('data-structured-page')),title=link.textContent.trim();
      if(page&&title&&!items.has(page))items.set(page,title);
    });
  });
  [...items].sort((a,b)=>a[0]-b[0]).forEach(([page,title])=>select.add(new Option(title+' · '+page,String(page))));
  $('chapterControl').hidden=!items.size;
}
function updateDiscovery(){
  const total=state.totalPages,page=total?state.currentPage+1:0,progress=$('readingProgress'),select=$('chapterSelect');
  $('readerProgress').hidden=!total;progress.max=total||1;progress.value=page;
  $('readingProgressLabel').textContent=total?page+' / '+total:'';
  $('restartReadingBtn').hidden=!total||(!savedPosition(state.activeIssue)&&page===1);
  const choices=Array.from(select.options).map(option=>Number(option.value)).filter(value=>value>0&&value<=page);
  select.value=choices.length?String(Math.max(...choices)):'';
}
function normalizeInteraction(raw,index=0){
  const type=String(raw.type||raw.actionType||raw.kind||"link").toLowerCase().replace(/[ _]+/g,"-");
  return {
    ...raw,
    id:String(raw.id||raw.interactionId||raw._id||`interaction-${index+1}`),
    page:Number(raw.page||raw.pageNumber||raw.pdfPage||1),
    type,
    x:pct(raw.x??raw.left,0),
    y:pct(raw.y??raw.top,0),
    width:pct(raw.width??raw.w,12),
    height:pct(raw.height??raw.h,6),
    label:String(raw.label||raw.buttonLabel||raw.title||""),
    tooltip:String(raw.tooltip||raw.accessibilityLabel||raw.ariaLabel||raw.label||raw.title||"Open interactive content"),
    display:String(raw.display||raw.style||raw.appearance||(raw.label?"button":"region")).toLowerCase(),
    url:raw.url||raw.href||raw.externalUrl||raw.videoUrl||raw.downloadUrl||"",
    path:raw.path||raw.internalPath||raw.wixPath||"",
    targetPage:Number(raw.targetPage||raw.jumpToPage||raw.destinationPage||0),
    eventType:raw.eventType||raw.messageType||"VOY_INTERACTIVE_ACTION"
  };
}
function getIssueInteractions(issue){
  const own=[
    ...parseList(issue?.interactions),
    ...parseList(issue?.hotspots),
    ...parseList(issue?.interactiveElements),
    ...parseList(issue?.interactiveButtons)
  ];
  const key=issueKey(issue);
  const global=state.globalInteractions.filter(x=>!x.issueId&&!x.issue_id||String(x.issueId||x.issue_id)===key);
  const seen=new Set();
  return [...own,...global].map(normalizeInteraction).filter(i=>{
    const k=`${i.id}:${i.page}`;
    if(seen.has(k))return false;
    seen.add(k);return true;
  });
}
function interactionIcon(type){
  if(type.includes("video"))return "▶";
  if(type.includes("page")||type.includes("jump")||type==="pdf-destination")return "↪";
  if(type.includes("product")||type.includes("shop")||type.includes("booking")||type.includes("offer"))return "+";
  if(type.includes("email"))return "@";
  if(type.includes("phone"))return "☎";
  if(type.includes("download"))return "↓";
  if(type.includes("popup")||type.includes("info"))return "i";
  return "↗";
}
function safeOpenUrl(url,newTab=true){
  const value=String(url||"").trim();
  if(!value||/[\u0000-\u001f\u007f]/.test(value))return false;
  let target;try{target=new URL(value)}catch(_){return false}
  if(!['https:','http:','mailto:','tel:'].includes(target.protocol)||target.username||target.password)return false;
  if(newTab&&/^https?:$/i.test(target.protocol))window.open(target.href,"_blank","noopener,noreferrer");
  else window.location.href=target.href;
  return true;
}
function videoEmbedUrl(url){
  const value=String(url||"").trim();
  let m=value.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([A-Za-z0-9_-]{6,})/i);
  if(m)return `https://www.youtube-nocookie.com/embed/${m[1]}?rel=0`;
  m=value.match(/vimeo\.com\/(?:video\/)?(\d+)/i);
  if(m)return `https://player.vimeo.com/video/${m[1]}`;
  if(/^https?:\/\//i.test(value))return value;
  return "";
}
function closeReaderModal(){
  $("readerModal").classList.remove("show");$("readerModal").hidden=true;
  $("readerModalBody").replaceChildren();document.body.classList.remove("voy-modal-open");
  if(modalReturnFocus?.isConnected)modalReturnFocus.focus({preventScroll:true});modalReturnFocus=null;
}
function openReaderModal(interaction){
  const modal=$("readerModal"),body=$("readerModalBody"),title=$("readerModalTitle");
  title.textContent=interaction.title||interaction.label||"VOY interactive content";
  body.replaceChildren();
  const image=interaction.imageUrl||interaction.image;
  if(image&&/^https?:\/\//i.test(image)){
    const img=document.createElement("img");img.src=image;img.alt=interaction.imageAlt||interaction.title||"VOY interactive image";body.appendChild(img);
  }
  if(interaction.type.includes("video")){
    const src=videoEmbedUrl(interaction.videoUrl||interaction.url);
    if(src){const box=document.createElement("div");box.className="reader-video";const frame=document.createElement("iframe");frame.src=src;frame.title=interaction.title||"VOY video";frame.allow="autoplay; encrypted-media; picture-in-picture";frame.allowFullscreen=true;frame.referrerPolicy="strict-origin-when-cross-origin";box.appendChild(frame);body.appendChild(box)}
  }
  const copy=interaction.body||interaction.description||interaction.summary;
  if(copy){const p=document.createElement("p");p.textContent=String(copy);body.appendChild(p)}
  const ctaUrl=interaction.ctaUrl||interaction.linkUrl;
  const ctaPath=interaction.ctaPath;
  if(ctaUrl||ctaPath){const b=document.createElement("button");b.type="button";b.className="btn navy";b.textContent=interaction.ctaLabel||"Continue";b.addEventListener("click",()=>{if(ctaPath)post("VOY_NAVIGATE",{path:ctaPath,issueId:issueKey(),page:interaction.page});else safeOpenUrl(ctaUrl,true)});body.appendChild(b)}
  modalReturnFocus=document.activeElement;modal.hidden=false;modal.classList.add("show");document.body.classList.add("voy-modal-open");$("readerModalClose").focus();
}
async function goToPdfDestination(dest){
  const pdf=state.pdf,loadId=state.loadId;if(!pdf)return;
  try{
    const resolved=typeof dest==="string"?await pdf.getDestination(dest):dest;
    if(!resolved||resolved[0]===undefined||resolved[0]===null)return;
    const ref=resolved[0];
    const index=typeof ref==="number"?ref:await pdf.getPageIndex(ref);
    if(loadId!==state.loadId)return;
    if(index>=state.totalPages){status('Open the original PDF to read that page.','warn');return}
    goToPage(index+1);
  }catch(e){if(loadId===state.loadId)status("That internal PDF destination could not be opened.","warn")}
}
function postInteraction(interaction){
  post("VOY_INTERACTION_CLICKED",{
    issueId:issueKey(),interactionId:interaction.id,page:interaction.page,type:interaction.type,label:interaction.label||interaction.title||""
  });
}
async function activateInteraction(interaction){
  postInteraction(interaction);
  const type=interaction.type;
  if(type==="pdf-destination"){await goToPdfDestination(interaction.dest);return}
  if(type==="pdf-action"){
    const map={NextPage:state.currentPage+2,PrevPage:Math.max(1,state.currentPage),FirstPage:1,LastPage:state.pdf?.numPages||1};
    if(map[interaction.namedAction])goToPage(map[interaction.namedAction]);return;
  }
  if(type.includes("page")||type.includes("jump")){goToPage(interaction.targetPage||interaction.page);return}
  if(type.includes("video")||type.includes("popup")||type.includes("info")){openReaderModal(interaction);return}
  if(type.includes("email")){safeOpenUrl(interaction.url||`mailto:${interaction.email||""}`,false);return}
  if(type.includes("phone")){safeOpenUrl(interaction.url||`tel:${interaction.phone||""}`,false);return}
  if(interaction.path){post("VOY_NAVIGATE",{path:interaction.path,issueId:issueKey(),page:interaction.page,interactionId:interaction.id});return}
  if(interaction.url&&safeOpenUrl(interaction.url,interaction.openInNewTab!==false))return;
  post(interaction.eventType||"VOY_INTERACTIVE_ACTION",{issueId:issueKey(),page:interaction.page,interaction});
}
function interactionForPage(pageNumber){return state.activeInteractions.filter(i=>Number(i.page)===Number(pageNumber)||i.allPages===true)}
function renderInteractionLayer(pageElement,pageNumber,interactions){
  const layer=document.createElement("div");layer.className="interactive-layer";layer.dataset.page=pageNumber;
  interactions.forEach((interaction,index)=>{
    const i=interaction;
    const b=document.createElement("button");b.type="button";
    const appearance=i.display.includes("button")?"is-button":i.display.includes("invisible")?"is-invisible":"is-region";
    b.className=`mag-hotspot ${appearance}`;
    b.style.left=`${i.x}%`;b.style.top=`${i.y}%`;b.style.width=`${Math.max(i.width,.8)}%`;b.style.height=`${Math.max(i.height,.8)}%`;
    b.dataset.icon=interactionIcon(i.type);b.setAttribute("aria-label",i.tooltip);b.title=i.tooltip;
    if(appearance==="is-button")b.textContent=i.label||"Open";
    else{const tip=document.createElement("span");tip.className="hotspot-tooltip";tip.textContent=i.tooltip;b.appendChild(tip)}
    ["pointerdown","mousedown","touchstart"].forEach(evt=>b.addEventListener(evt,e=>e.stopPropagation(),{passive:true}));
    b.addEventListener("click",e=>{e.preventDefault();e.stopPropagation();activateInteraction(i)});
    layer.appendChild(b);
  });
  pageElement.appendChild(layer);
}
async function pdfAnnotationInteractions(page,viewport,pageNumber){
  try{
    const annotations=await page.getAnnotations({intent:"display"});
    return annotations.filter(a=>a.subtype==="Link"&&a.rect).map((a,index)=>{
      const r=viewport.convertToViewportRectangle(a.rect);
      const left=Math.min(r[0],r[2]),top=Math.min(r[1],r[3]);
      return normalizeInteraction({
        id:`pdf-link-${pageNumber}-${index+1}`,page:pageNumber,
        type:a.url?"link":a.dest?"pdf-destination":a.action?"pdf-action":"link",
        url:a.url||"",dest:a.dest,namedAction:a.action,
        x:left/viewport.width,y:top/viewport.height,
        width:Math.abs(r[2]-r[0])/viewport.width,height:Math.abs(r[3]-r[1])/viewport.height,
        tooltip:a.title||a.contents||"Open link",display:"region",source:"pdf-annotation"
      },index);
    });
  }catch(e){return []}
}
function updateInteractiveInfo(){
  const page=state.currentPage+1;
  const count=state.pageInteractionCounts[page]||0;
  $("interactiveInfo").textContent=count?`${count} interactive feature${count===1?"":"s"}`:"No interactive features";
}


// Reader state is replaced atomically on issue changes; every asynchronous load
// captures loadId so an earlier PDF cannot overwrite the newly selected issue.
const narrowReader=window.matchMedia?window.matchMedia('(max-width:760px)'):null;
const reducedMotion=window.matchMedia?window.matchMedia('(prefers-reduced-motion:reduce)'):null;
const pageRenderer=()=>window.SKANDI_VOY_RENDERER;
let readerResizeTimer=null,overflowFrame=null,modalReturnFocus=null;

function safeHttpUrl(value){
  try{const url=new URL(String(value||''));return url.protocol==='https:'&&!url.username&&!url.password?url.href:''}catch(_){return ''}
}
function imageStyle(url){const safe=safeHttpUrl(url);return safe?`background-image:url("${safe.replace(/["'()\\<>]/g,c=>encodeURIComponent(c))}")`:''}
function setBusy(busy){$('readerStage').setAttribute('aria-busy',String(busy))}
function resizeFlip(){
  if(!state.flip||state.mode==='article')return;
  const selected=state.currentPage;state.programmaticPage=selected;
  try{state.flip.update();state.flip.turnToPage(selected)}catch(_){}finally{state.currentPage=selected;state.programmaticPage=null}
}
function readerError(error){status(error?.message||'This issue could not be loaded. Please choose it again.','error');setBusy(false)}
function cancelPdf(){
  const task=state.pdfTask,document=state.pdf;state.pdfTask=null;state.pdf=null;
  try{Promise.resolve(task?.destroy?.()).catch(()=>{})}catch(_){}
  try{Promise.resolve(document?.destroy?.()).catch(()=>{})}catch(_){}
}
function replaceBook(){
  if(state.flip){try{state.flip.destroy()}catch(_){}state.flip=null}
  const book=document.createElement('div');book.id='flipBook';
  $('bookMount').replaceChildren(book);return book;
}
function resetReader({cancel=true}={}){
  state.positionReady=false;if(cancel)cancelPdf();replaceBook();closeReaderModal();
  state.pages=[];state.pageElements=[];state.issuePages=[];state.totalPages=0;state.currentPage=0;
  state.textIndex=[];state.pageInteractionCounts={};state.overflowPages=new Set();state.pdfMode=false;
  $('thumbnailRail').replaceChildren();$('articleContent').replaceChildren();$('fallbackFrame').removeAttribute('src');$('fallbackFrame').style.display='none';
  $('openPdfBtn').hidden=true;$('openPdfBtn').style.display='none';$('overflowNotice').hidden=true;
  $('bookMount').hidden=false;$('articlePanel').hidden=true;$('readingModeBtn').disabled=true;$('readerStage').classList.remove('is-article');
  $('readingModeBtn').setAttribute('aria-pressed','false');$('readingModeBtn').textContent='Read text';$('indexInfo').textContent='Choose an issue to search its pages';
  renderChapters();updatePageInfo();
}
function showPlaceholder(title,copy){
  $('placeholder').style.display='block';$('placeholder').querySelector('strong').textContent=title;
  $('placeholder').querySelector('p').textContent=copy;$('bookMount').hidden=true;$('articlePanel').hidden=true;
}
function setMode(mode,{focus=false}={}){
  state.mode=mode==='article'?'article':'magazine';
  const article=state.mode==='article'&&state.totalPages>0;
  $('readingModeBtn').setAttribute('aria-pressed',String(article));$('readingModeBtn').textContent=article?'Magazine view':'Read text';
  $('articlePanel').hidden=!article;$('bookMount').hidden=article||!state.totalPages;
  $('readerStage').classList.toggle('is-article',article);
  if(article){renderCurrentArticle();if(focus)$('articleContent').focus({preventScroll:true})}
  else if(state.flip){const selected=state.currentPage;state.programmaticPage=selected;try{state.flip.update();state.flip.turnToPage(selected)}catch(_){}finally{state.currentPage=selected;state.programmaticPage=null}}
  scheduleOverflowCheck();updatePageInfo();
}
function pageNumberFromAuthored(value){
  const n=Number(value);if(!Number.isInteger(n)||n<1)return 0;
  const authored=state.issuePages.findIndex(page=>Number(page.pageNo||page.page_no)===n);
  return authored>=0?authored+1:(n<=state.totalPages?n:0);
}
function bindStructuredActions(container){
  container.querySelectorAll('[data-structured-path],[data-structured-url],[data-structured-page]').forEach(button=>{
    ['pointerdown','mousedown','touchstart'].forEach(type=>button.addEventListener(type,event=>event.stopPropagation(),{passive:true}));
    button.addEventListener('click',event=>{
      event.preventDefault();event.stopPropagation();
      const pageTarget=button.getAttribute('data-structured-page'),path=button.getAttribute('data-structured-path'),url=button.getAttribute('data-structured-url');
      if(pageTarget){const page=pageNumberFromAuthored(pageTarget);if(page)goToPage(page);else status('That page is not available in this issue.','warn')}
      else if(path)post('VOY_NAVIGATE',{path,issueId:issueKey(),page:state.currentPage+1});
      else if(url&&!safeOpenUrl(url,true))status('That link is not available.','warn');
    });
  });
}
function renderCurrentArticle(){
  const page=state.issuePages[state.currentPage],host=$('articleContent');
  if(page)host.innerHTML=pageRenderer().renderArticle(page,state.activeIssue||{});
  else{
    const indexed=state.textIndex.find(x=>x.page===state.currentPage+1);
    host.innerHTML=`<article class="voy-article"><header><p class="voy-article-kicker">${esc(state.activeIssue?.title||'VOY')}</p><h1>Page ${state.currentPage+1}</h1></header><p class="pdf-readable-text">${esc(indexed?.text||'Text is not available for this PDF page. Use magazine view or open the original PDF.')}</p></article>`;
  }
  bindStructuredActions(host);
  const interactions=[...(state.pages[state.currentPage]?.nativeInteractions||[]),...interactionForPage(state.currentPage+1)];
  if(interactions.length){const actions=document.createElement('div');actions.className='article-interactions';actions.setAttribute('aria-label','Page links');interactions.forEach(i=>{const button=document.createElement('button');button.type='button';button.className='btn light';button.textContent=i.label||i.tooltip||'Open page link';button.addEventListener('click',()=>activateInteraction(i));actions.appendChild(button)});host.appendChild(actions)}
  $('articlePageLabel').textContent=`Page ${state.currentPage+1} of ${state.totalPages}`;
}
function scheduleOverflowCheck(){
  if(overflowFrame!==null)cancelAnimationFrame(overflowFrame);
  overflowFrame=requestAnimationFrame(()=>{overflowFrame=null;checkOverflow()});
}
function checkOverflow(){
  if(state.mode==='article'||!state.issuePages.length){$('overflowNotice').hidden=true;return}
  const indexes=visiblePageIndexes();let overflowing=false;
  for(const index of indexes){
    const element=state.pageElements[index];if(!element)continue;
    const result=pageRenderer()?.measureOverflow?.(element);
    if(result===true||result?.overflow===true)state.overflowPages.add(index);
    else if(result===false||result?.overflow===false)state.overflowPages.delete(index);
    if(state.overflowPages.has(index))overflowing=true;
  }
  $('overflowNotice').hidden=!overflowing;
}
function visiblePageIndexes(){
  const total=state.totalPages;
  if(state.mode==='article')return total?[state.currentPage]:[];
  const index=state.flip?.getCurrentPageIndex?.()??state.currentPage;
  if(state.flip?.getOrientation?.()==='landscape'&&index>0&&index<total-1)return [index,index+1].filter(i=>i<total);
  return total?[index]:[];
}
function addThumbnail(pageNumber,title,image='',structured=false){
  const button=document.createElement('button');button.type='button';button.className='page-thumb';button.dataset.page=pageNumber;
  button.setAttribute('aria-label',`Page ${pageNumber}${title?': '+title:''}`);
  if(image){const img=document.createElement('img');img.src=image;img.alt='';if(structured){img.loading='lazy';img.decoding='async';img.addEventListener('error',()=>{img.remove();button.classList.remove('image-led')},{once:true})}button.appendChild(img)}
  if(structured||!image){const caption=document.createElement('span');caption.className='structured-thumb-view';caption.textContent=title||'Page '+pageNumber;button.appendChild(caption)}
  if(structured){button.classList.add('structured-thumbnail');if(image)button.classList.add('image-led')}
  const number=document.createElement('span');number.className='thumb-number';number.textContent=pageNumber;button.appendChild(number);
  button.addEventListener('click',()=>goToPage(pageNumber));$('thumbnailRail').appendChild(button);
}
function initializeFlip(book,{ratio=650/460}={}){
  if(window.St?.PageFlip){
    try{
      const flip=new window.St.PageFlip(book,{width:460,height:Math.round(460*ratio),size:'stretch',minWidth:250,maxWidth:620,minHeight:350,maxHeight:900,drawShadow:true,flippingTime:reducedMotion?.matches?1:650,usePortrait:true,startZIndex:1,autoSize:true,maxShadowOpacity:.28,showCover:true,mobileScrollSupport:true,swipeDistance:30,clickEventForward:true,useMouseEvents:true,disableFlipByClick:true});
      state.flip=flip;flip.loadFromHTML(book.querySelectorAll(':scope > .page'));
      flip.on('flip',event=>{if(state.flip!==flip)return;state.currentPage=state.programmaticPage??clamp(Number(event.data)||0,0,Math.max(0,state.totalPages-1));if(state.mode==='article')renderCurrentArticle();updatePageInfo();if(state.programmaticPage===null)rememberPosition();scheduleOverflowCheck()});
      flip.on('changeOrientation',()=>{updatePageInfo();scheduleOverflowCheck()});
      flip.on('changeState',event=>{if(event.data==='read')scheduleOverflowCheck()});
      return;
    }catch(_){
      const pages=state.pageElements;book=replaceBook();pages.forEach(element=>book.appendChild(element));
    }
  }
  state.flip=null;book.classList.add('structured-static');showStaticPage();
}
function showStaticPage(){
  if(state.flip)return;
  state.pageElements.forEach((element,index)=>{element.hidden=index!==state.currentPage;element.setAttribute('aria-hidden',String(index!==state.currentPage))});
}
async function renderStructuredFlipPages(rows,loadId=state.loadId){
  if(loadId!==state.loadId)return;
  const book=$('flipBook');state.issuePages=rows;state.totalPages=rows.length;state.pageElements=[];
  rows.forEach((page,index)=>{
    const pageNumber=index+1,element=document.createElement('div');element.className='page structured-page';element.dataset.pageNumber=pageNumber;
    if(index===0||index===rows.length-1)element.dataset.density='hard';
    element.innerHTML=pageRenderer().renderPage(page,state.activeIssue||{});bindStructuredActions(element);
    element.querySelectorAll('img').forEach(image=>image.addEventListener('load',scheduleOverflowCheck,{once:true}));
    const interactions=interactionForPage(pageNumber);renderInteractionLayer(element,pageNumber,interactions);
    state.pageInteractionCounts[pageNumber]=interactions.length+element.querySelectorAll('[data-structured-path],[data-structured-url],[data-structured-page]').length;
    book.appendChild(element);state.pageElements.push(element);state.pages.push({pageNumber,pageId:page.pageId});
    state.textIndex.push({page:pageNumber,text:pageRenderer().pageText(page)});addThumbnail(pageNumber,page.title,safeHttpUrl(page.imageUrl)||safeHttpUrl(page.secondaryImageUrl)||(index===0?safeHttpUrl(state.activeIssue?.coverImageUrl):''),true);
  });
  renderChapters();initializeFlip(book);$('readingModeBtn').disabled=false;$('indexInfo').textContent=`${rows.length} pages available to search`;
  setMode(state.mode);setBusy(false);status('');scheduleOverflowCheck();
  if(document.fonts?.ready)document.fonts.ready.then(()=>{if(loadId===state.loadId)scheduleOverflowCheck()});
}
async function loadPdf(url,loadId=state.loadId){
  const safe=safeHttpUrl(url);
  if(!safe){showPlaceholder('This issue is unavailable','Please choose another issue.');status('There are no published pages or a usable PDF for this issue.','warn');setBusy(false);return}
  $('openPdfBtn').hidden=false;$('openPdfBtn').style.display='inline-flex';state.pdfMode=true;
  try{
    if(!window.pdfjsLib)throw new Error('PDF renderer unavailable');
    window.pdfjsLib.GlobalWorkerOptions.workerSrc='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    const task=window.pdfjsLib.getDocument(safe);state.pdfTask=task;
    const pdf=await task.promise;
    if(loadId!==state.loadId){try{await pdf.destroy()}catch(_){}return}
    state.pdf=pdf;state.pdfTask=null;
    await renderFlipPages(pdf,loadId);
    if(loadId!==state.loadId)return;
    $('readingModeBtn').disabled=false;setMode(state.mode);setBusy(false);status('');
  }catch(error){
    if(loadId!==state.loadId)return;
    cancelPdf();replaceBook();state.totalPages=0;state.pageElements=[];state.pages=[];state.textIndex=[];
    $('thumbnailRail').replaceChildren();$('bookMount').hidden=true;$('articlePanel').hidden=true;$('readingModeBtn').disabled=true;
    $('fallbackFrame').src=safe;$('fallbackFrame').style.display='block';setBusy(false);updatePageInfo();
    status('The page-turn reader is unavailable. You can read this issue in the PDF viewer or open the original PDF.','warn');
  }
}
async function renderFlipPages(pdf=state.pdf,loadId=state.loadId){
  const book=$('flipBook');const total=Math.min(pdf.numPages,120);state.totalPages=total;let ratio=650/460;
  for(let number=1;number<=total;number++){
    if(loadId!==state.loadId)return;
    const page=await pdf.getPage(number);if(loadId!==state.loadId)return;
    const viewport=page.getViewport({scale:Math.min(1.55,1400/Math.max(page.getViewport({scale:1}).width,1))});
    if(number===1)ratio=viewport.height/viewport.width;
    const canvas=document.createElement('canvas');canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
    await page.render({canvasContext:canvas.getContext('2d',{alpha:false}),viewport,background:'#ffffff'}).promise;if(loadId!==state.loadId)return;
    const element=document.createElement('div');element.className='page';element.dataset.pageNumber=number;
    if(number===1||number===total)element.dataset.density='hard';
    const image=document.createElement('img');image.src=canvas.toDataURL('image/jpeg',.9);image.alt=`${state.activeIssue?.title||'VOY'}, page ${number}`;element.appendChild(image);
    const annotations=await pdfAnnotationInteractions(page,viewport,number);if(loadId!==state.loadId)return;
    const interactions=[...annotations,...interactionForPage(number)];renderInteractionLayer(element,number,interactions);state.pageInteractionCounts[number]=interactions.length;
    state.pages.push({pageNumber:number,nativeInteractions:annotations});state.pageElements.push(element);book.appendChild(element);
    const thumbnail=document.createElement('canvas');thumbnail.width=92;thumbnail.height=Math.round(92*ratio);thumbnail.getContext('2d').drawImage(canvas,0,0,thumbnail.width,thumbnail.height);
    addThumbnail(number,'',thumbnail.toDataURL('image/jpeg',.65));
    try{const content=await page.getTextContent();if(loadId!==state.loadId)return;state.textIndex.push({page:number,text:content.items.map(item=>item.str+(item.hasEOL?'\n':' ')).join('').trim()})}catch(_){if(loadId!==state.loadId)return;state.textIndex.push({page:number,text:''})}
    canvas.width=canvas.height=0;
    $('indexInfo').textContent=`Preparing page ${number} of ${total}`;
  }
  if(loadId!==state.loadId)return;initializeFlip(book,{ratio});
  $('indexInfo').textContent=pdf.numPages>total?`${total} pages in this reader; open PDF for all ${pdf.numPages} pages`:`${total} PDF pages available to search`;
}
async function renderBootstrap(payload){
  const previousKey=issueKey(),previousRevision=issueRevision(state.activeIssue),previousPage=state.currentPage+1;
  state.issues=Array.isArray(payload.issues)?payload.issues:[];state.structuredPages=Array.isArray(payload.pages||payload.voyPages)?(payload.pages||payload.voyPages):[];
  state.categories=Array.isArray(payload.categories)?payload.categories:[];state.banners=Array.isArray(payload.banners)?payload.banners:[];state.travelCards=Array.isArray(payload.travelCards)?payload.travelCards:[];
  state.globalInteractions=parseList(payload.interactions||payload.hotspots||payload.interactiveElements);
  renderFilters();renderIssues();renderFeatured();renderTravelCards();renderBanners();
  const requested=String(payload.requestedIssue||previousKey||'');
  const latest=(requested?state.issues.find(issue=>issueKey(issue)===requested||String(issue.slug||'')===requested):null)||state.issues.find(issue=>issue.featured)||sortedIssues()[0];
  if(!latest){
    ++state.loadId;state.activeIssue=null;state.activeInteractions=[];resetReader();
    $('issueTitle').textContent='VOY Magazine';$('issueMeta').textContent='New editions will appear here.';
    $('activeIssueTitle').textContent='VOY Magazine';$('activeIssueEdition').textContent='';$('activeIssueSummary').textContent='New editions will appear here.';$('activeIssueTags').replaceChildren();
    $('searchResults').replaceChildren();showPlaceholder('No issues published yet','Please return soon for the next edition of VOY.');setBusy(false);status('');return;
  }
  const explicitPage=Number(payload.requestedPage),matchedRequest=!payload.requestedIssue||issueKey(latest)===String(payload.requestedIssue)||String(latest.slug||'')===String(payload.requestedIssue);
  const requestedPage=matchedRequest&&Number.isInteger(explicitPage)&&explicitPage>0?explicitPage:(issueKey(latest)===previousKey&&issueRevision(latest)===previousRevision?previousPage:undefined);
  const selected=await selectIssue(issueKey(latest),{page:requestedPage});
  if(selected&&payload.publicationWarnings?.[0]?.message)status(payload.publicationWarnings[0].message,'warn');
}
function sortedIssues(){
  const items=[...state.issues];return $('sort').value==='title'?items.sort((a,b)=>String(a.title||'').localeCompare(String(b.title||''))):items.sort((a,b)=>(Date.parse(b.publishDate||b.publishedAt)||0)-(Date.parse(a.publishDate||a.publishedAt)||0));
}
function matchesIssue(issue){return (!$('category').value||arr(issue.categories).includes($('category').value))&&(!$('destination').value||arr(issue.destinations||issue.destinationTags).includes($('destination').value))}
function renderFilters(){
  const current={category:$('category').value,destination:$('destination').value};
  const cats=[...new Set([...state.categories.map(c=>typeof c==='string'?c:(c.title||c.name||'')),...state.issues.flatMap(issue=>arr(issue.categories))])].filter(Boolean).sort();
  $('category').innerHTML='<option value="">All categories</option>'+cats.map(c=>`<option>${esc(c)}</option>`).join('');
  const destinations=[...new Set(state.issues.flatMap(issue=>arr(issue.destinations||issue.destinationTags)))].filter(Boolean).sort();
  $('destination').innerHTML='<option value="">All destinations</option>'+destinations.map(d=>`<option>${esc(d)}</option>`).join('');
  $('issueSelect').innerHTML='<option value="">Select issue</option>'+sortedIssues().map(issue=>`<option value="${esc(issueKey(issue))}">${esc(issue.title)}</option>`).join('');
  for(const id of ['category','destination'])if([...$(id).options].some(option=>option.value===current[id]))$(id).value=current[id];
  $('openLatestBtn').disabled=!state.issues.length;
}
function renderIssues(){
  $('issueList').innerHTML=sortedIssues().filter(matchesIssue).map(issue=>`<button type="button" class="issue" data-issue="${esc(issueKey(issue))}"><div class="issue-cover" style="${esc(imageStyle(issue.coverImageUrl||issue.imageUrl))}"><span>${esc(issue.edition||'VOY')}</span></div><div class="issue-body"><strong>${esc(issue.title)}</strong><span>${esc(issue.summary||issue.subtitle||'')}</span><div class="pill-row">${arr(issue.categories).slice(0,4).map(c=>`<span class="pill">${esc(c)}</span>`).join('')}</div></div></button>`).join('')||'<p class="empty-state">No published issues match these filters.</p>';
  $('issueList').querySelectorAll('[data-issue]').forEach(button=>button.addEventListener('click',()=>openIssueForReading(button.dataset.issue).catch(readerError)));
}
async function openIssueForReading(issueId,options={}){
  if(await selectIssue(issueId,options)){$('voyReader').scrollIntoView({behavior:reducedMotion?.matches?'auto':'smooth',block:'start'});$('voyReader').focus({preventScroll:true})}
}
function renderTravelCards(){
  const cards=state.travelCards.filter(card=>card.title&&(card.path||safeHttpUrl(card.url||card.href)));
  $('travelSection').hidden=!cards.length;
  $('travelCards').innerHTML=cards.map(card=>`<button type="button" class="travel-card" ${card.path?`data-structured-path="${esc(card.path)}"`:`data-structured-url="${esc(safeHttpUrl(card.url||card.href))}"`}><div class="travel-img" style="${esc(imageStyle(card.imageUrl||card.image))}"></div><div class="travel-body"><strong>${esc(card.title)}</strong><span>${esc(card.summary||card.description||'')}</span>${arr(card.tags).map(tag=>`<span class="pill">${esc(tag)}</span>`).join('')}</div></button>`).join('');bindStructuredActions($('travelCards'));
}
function renderBanners(){
  const available=state.banners.filter(banner=>banner.title&&banner.active!==false);const used=new Set();
  for(const [id,slot] of [['adTop','top'],['adSide','side']]){
    const banner=available.find(b=>b.slot===slot&&!used.has(b))||available.find(b=>!used.has(b));const host=$(id);host.replaceChildren();host.hidden=!banner;
    if(!banner)continue;used.add(banner);
    const image=safeHttpUrl(banner.imageUrl||banner.assetUrl||banner.image),url=safeHttpUrl(banner.url||banner.href),path=String(banner.path||banner.ctaPath||'');
    const label=banner.sponsored===true||banner.isAdvertisement===true?'Advertisement':(banner.label||banner.kicker||'Featured in VOY');
    host.innerHTML=`${image?`<img class="banner-image" src="${esc(image)}" alt="${esc(banner.imageAlt||'')}" loading="lazy">`:''}<div class="journey-copy"><div class="side-kicker">${esc(label)}</div><h2>${esc(banner.title)}</h2><p>${esc(banner.summary||banner.description||'')}</p>${path||url?`<button class="btn light" type="button" ${path?`data-structured-path="${esc(path)}"`:`data-structured-url="${esc(url)}"`}>${esc(banner.ctaLabel||banner.cta||'Explore')}</button>`:''}</div>`;bindStructuredActions(host);
  }
}
async function selectIssue(issueId,{page}={}){
  const issue=state.issues.find(item=>issueKey(item)===String(issueId));if(!issue)return false;
  const loadId=++state.loadId;resetReader();state.activeIssue=issue;state.activeInteractions=getIssueInteractions(issue);setBusy(true);
  $('issueSelect').value=issueKey(issue);$('issueTitle').textContent=issue.title||'VOY Magazine';
  $('issueMeta').textContent=[issue.edition,fmt(issue.publishDate),arr(issue.categories).join(', ')].filter(Boolean).join(' · ');
  $('activeIssueTitle').textContent=issue.title||'VOY Magazine';$('activeIssueEdition').textContent=[issue.edition,fmt(issue.publishDate)].filter(Boolean).join(' · ')||'VOY Magazine';
  $('activeIssueSummary').textContent=issue.summary||issue.subtitle||'';$('activeIssueTags').innerHTML=arr(issue.categories).map(c=>`<span class="pill">${esc(c)}</span>`).join('');
  $('placeholder').style.display='none';status('Preparing your issue…');post('VOY_ISSUE_OPENED',{issueId:issueKey(issue)});
  const rows=state.structuredPages.filter(item=>String(item.issueId||item.issue_id||'')===issueKey(issue)).sort((a,b)=>Number(a.pageNo||a.page_no||0)-Number(b.pageNo||b.page_no||0));
  try{if(rows.length)await renderStructuredFlipPages(rows,loadId);else await loadPdf(issue.pdfUrl||issue.fileUrl||issue.latestFileUrl,loadId);if(loadId!==state.loadId)return false;if(state.totalPages){const saved=savedPosition(issue);const requested=page===undefined?(saved<=state.totalPages&&saved>0?saved:1):page;goToPage(requested,{remember:false});state.positionReady=true;updateDiscovery()}return true}catch(error){if(loadId===state.loadId){resetReader();showPlaceholder('Unable to open this issue','Choose the issue again to retry.');readerError(error)}return false}
}
function updatePageInfo(){
  const total=state.totalPages,index=clamp(state.currentPage||0,0,Math.max(total-1,0)),page=total?index+1:0;state.currentPage=index;
  $('bookMount').classList.toggle('voy-spread-single',state.flip?.getOrientation?.()!=='landscape');
  const visible=visiblePageIndexes();const visibleStart=(visible[0]??index)+1;$('pageInfo').textContent=total?`Page ${visible.length===2?`${visibleStart}–${visibleStart+1}`:visibleStart} / ${total}`:'Page —';
  $('pageRange').max=String(total||1);$('pageRange').value=String(page||1);$('pageRange').disabled=!total;
  $('pageJumpInput').max=String(total||1);$('pageJumpInput').value=String(page||1);$('pageJumpInput').disabled=!total;$('pageJumpBtn').disabled=!total;
  $('prevBtn').disabled=!total||index===0;$('nextBtn').disabled=!total||visible.includes(total-1);$('saveIssueBtn').disabled=!state.activeIssue||state.saving;$('shareBtn').disabled=!state.activeIssue;
  $('thumbnailRail').querySelectorAll('.page-thumb').forEach(thumb=>{const selected=Number(thumb.dataset.page)===page;thumb.classList.toggle('active',selected);if(selected)thumb.setAttribute('aria-current','page');else thumb.removeAttribute('aria-current')});
  const thumb=$('thumbnailRail').querySelector(`[data-page="${page}"]`),rail=$('thumbnailRail');
  if(thumb&&rail.clientWidth){const left=thumb.offsetLeft-rail.offsetLeft,right=left+thumb.offsetWidth;if(left<rail.scrollLeft)rail.scrollLeft=left;else if(right>rail.scrollLeft+rail.clientWidth)rail.scrollLeft=right-rail.clientWidth}
  updateInteractiveInfo();updateDiscovery();
}
function goToPage(value,{remember=true}={}){
  const raw=Number(value);if(!state.totalPages||!Number.isFinite(raw))return false;
  const index=clamp(Math.trunc(raw),1,state.totalPages)-1;state.currentPage=index;
  if(state.flip&&state.mode==='magazine'){state.programmaticPage=index;try{state.flip.turnToPage(index)}catch(_){}finally{state.currentPage=index;state.programmaticPage=null}}
  else if(!state.flip)showStaticPage();
  if(state.mode==='article')renderCurrentArticle();updatePageInfo();if(remember)rememberPosition();scheduleOverflowCheck();return true;
}
function stepPage(direction){
  if(!state.totalPages)return;
  if(state.flip&&state.mode==='magazine'){try{if(direction<0)state.flip.flipPrev();else state.flip.flipNext();return}catch(_){}}
  goToPage(state.currentPage+1+direction);
}
function doSearch(){
  const query=$('query').value.trim().toLowerCase(),results=[];renderIssues();
  for(const issue of sortedIssues().filter(matchesIssue)){
    const text=[issue.title,issue.summary,issue.subtitle,...arr(issue.categories),...arr(issue.destinations)].filter(Boolean).join(' ').toLowerCase();
    if(!query||text.includes(query))results.push({issueId:issueKey(issue),title:issue.title,summary:issue.summary||issue.subtitle||'Open issue'});
  }
  if(query&&state.activeIssue&&matchesIssue(state.activeIssue))state.textIndex.forEach(hit=>{const index=hit.text.toLowerCase().indexOf(query);if(index>=0)results.push({issueId:issueKey(),title:state.issuePages[hit.page-1]?.title||`Page ${hit.page}`,summary:hit.text.slice(Math.max(0,index-60),index+160),page:hit.page})});
  $('searchResults').innerHTML=results.slice(0,40).map(result=>`<button type="button" class="result" data-result-issue="${esc(result.issueId)}" data-result-page="${result.page||''}"><strong>${esc(result.title)}</strong><span>${esc(result.summary)}</span>${result.page?`<small>Page ${result.page}</small>`:''}</button>`).join('')||'<p class="empty-state">No matches. Try another phrase or change the filters.</p>';
  $('searchResults').querySelectorAll('[data-result-issue]').forEach(button=>button.addEventListener('click',async()=>{if(issueKey()!==button.dataset.resultIssue){const selected=await selectIssue(button.dataset.resultIssue);if(!selected)return}if(button.dataset.resultPage)goToPage(Number(button.dataset.resultPage))}));
}
function refreshInteractions(){
  state.activeInteractions=getIssueInteractions(state.activeIssue);
  state.pageElements.forEach((element,index)=>{
    element.querySelector('.interactive-layer')?.remove();const interactions=[...(state.pages[index]?.nativeInteractions||[]),...interactionForPage(index+1)];renderInteractionLayer(element,index+1,interactions);
    state.pageInteractionCounts[index+1]=interactions.length+element.querySelectorAll('[data-structured-path],[data-structured-url],[data-structured-page]').length;
  });if(state.mode==='article')renderCurrentArticle();updatePageInfo();
}
$('featuredReadBtn').addEventListener('click',()=>{const issue=featuredIssue();if(issue)openIssueForReading(issueKey(issue),{page:1}).catch(readerError)});
$('featuredResumeBtn').addEventListener('click',()=>{const issue=featuredIssue();if(issue)openIssueForReading(issueKey(issue)).catch(readerError)});
$('chapterSelect').addEventListener('change',event=>{if(event.target.value)goToPage(Number(event.target.value))});
$('restartReadingBtn').addEventListener('click',()=>goToPage(1));
$('searchBtn').addEventListener('click',doSearch);$('query').addEventListener('keydown',event=>{if(event.key==='Enter')doSearch()});
['category','destination','sort'].forEach(id=>$(id).addEventListener('change',doSearch));
$('issueSelect').addEventListener('change',event=>selectIssue(event.target.value).catch(readerError));
$('openLatestBtn').addEventListener('click',()=>{const latest=[...state.issues].sort((a,b)=>(Date.parse(b.publishDate||b.publishedAt)||0)-(Date.parse(a.publishDate||a.publishedAt)||0))[0];if(latest)openIssueForReading(issueKey(latest)).catch(readerError)});
$('scrollIssuesBtn').addEventListener('click',()=>$('issuesBlock').scrollIntoView({behavior:reducedMotion?.matches?'auto':'smooth'}));
$('prevBtn').addEventListener('click',()=>stepPage(-1));$('nextBtn').addEventListener('click',()=>stepPage(1));
$('readingModeBtn').addEventListener('click',()=>setMode(state.mode==='article'?'magazine':'article',{focus:true}));
$('readFullArticleBtn').addEventListener('click',()=>setMode('article',{focus:true}));
$('readingSize').addEventListener('change',event=>{const size=[100,115,130].includes(Number(event.target.value))?Number(event.target.value):100;$('articleContent').style.setProperty('--voy-reading-scale',String(size/100));scheduleOverflowCheck()});
$('pageRange').addEventListener('input',event=>goToPage(event.target.value));$('pageJumpBtn').addEventListener('click',()=>goToPage($('pageJumpInput').value));$('pageJumpInput').addEventListener('keydown',event=>{if(event.key==='Enter')goToPage(event.target.value)});
$('interactiveToggleBtn').addEventListener('click',()=>{state.showInteractiveHints=!state.showInteractiveHints;document.body.classList.toggle('hide-interactive-hints',!state.showInteractiveHints);$('interactiveToggleBtn').textContent=state.showInteractiveHints?'Links visible':'Links hidden';$('interactiveToggleBtn').setAttribute('aria-pressed',String(state.showInteractiveHints))});
function setFocusMode(active){
  document.body.classList.toggle('focus-reader',active);
  $('focusModeBtn').textContent=active?'Exit focus':'Focus mode';$('focusModeBtn').setAttribute('aria-pressed',String(active));
  requestAnimationFrame(()=>{resizeFlip();scheduleOverflowCheck()});
}
const fullscreenSlots=['status','readerModal'].map(id=>{const node=$(id),slot=document.createComment('VOY '+id+' home');node.before(slot);return {node,slot}});
function syncFullscreen(){
  const reader=$('voyReader'),active=document.fullscreenElement===reader,focused=document.activeElement;
  fullscreenSlots.forEach(({node,slot})=>{
    const preserve=node.contains(focused);
    if(active&&node.parentNode!==reader){if(node.id==='status')reader.insertBefore(node,$('readerStage'));else reader.appendChild(node)}
    else if(!active&&node.parentNode!==slot.parentNode)slot.after(node);
    if(preserve&&focused.isConnected)focused.focus({preventScroll:true});
  });
  $('fullscreenBtn').textContent=active?'Exit full screen':'Full screen';
  $('fullscreenBtn').setAttribute('aria-pressed',String(active));
  requestAnimationFrame(()=>{resizeFlip();updatePageInfo();scheduleOverflowCheck()});
}
$('focusModeBtn').addEventListener('click',()=>setFocusMode(!document.body.classList.contains('focus-reader')));
$('fullscreenBtn').addEventListener('click',async()=>{
  const reader=$('voyReader');
  try{
    if(document.fullscreenElement===reader){await document.exitFullscreen();return}
    if(reader.requestFullscreen){await reader.requestFullscreen();return}
  }catch(_){}
  if(document.fullscreenElement!==reader){setFocusMode(true);status('Full screen is unavailable here. Focus mode is active.','warn');$('focusModeBtn').focus({preventScroll:true})}
});
document.addEventListener('fullscreenchange',syncFullscreen);
$('shareBtn').addEventListener('click',async()=>{
  const issue=state.activeIssue;if(!issue)return;
  // Public issue URLs come from the owning backend; never share the iframe URL.
  const supplied=String(issue.publicUrl||issue.shareUrl||'');let url=safeHttpUrl(supplied);
  const base=safeHttpUrl(MASTER_CONFIG_STATE?.baseUrl);
  if(!url&&base&&supplied.startsWith('/')&&!supplied.startsWith('//')){try{const resolved=new URL(supplied,base);if(resolved.origin===new URL(base).origin)url=resolved.href}catch(_){}}
  if(!url){status('The share link is unavailable. Open this issue on the SKANDI website to share it.','warn');return}
  const shared=new URL(url);shared.searchParams.set('page',String(state.currentPage+1));url=shared.href;
  try{if(navigator.share)await navigator.share({title:issue.title||'VOY Magazine',text:issue.summary||'',url});else if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(url);status('Issue link copied.','ok')}else{openReaderModal({title:'Share this issue',body:url,type:'info'});return}post('VOY_SHARE_ISSUE',{issueId:issueKey(),page:state.currentPage+1})}catch(error){if(error?.name!=='AbortError')status('The link could not be shared. Please try again.','warn')}
});
$('saveIssueBtn').addEventListener('click',()=>{
  if(!state.activeIssue||state.saving)return;
  const pending={issueId:issueKey(),title:state.activeIssue.title||'VOY issue',requestId:`voy-save-${Date.now()}-${state.saveSequence=(state.saveSequence||0)+1}`};
  state.pendingSave=pending;state.saving=true;$('saveIssueBtn').disabled=true;
  post('VOY_SAVE_ISSUE',{issueId:pending.issueId,requestId:pending.requestId});status('Saving this issue to your SKANDI profile…');
  clearTimeout(state.saveTimer);state.saveTimer=setTimeout(()=>{if(state.pendingSave===pending){state.saving=false;state.pendingSave=null;$('saveIssueBtn').disabled=!state.activeIssue;status('Saving is taking longer than expected. Please check your profile before trying again.','warn')}},15000);
});
$('openPdfBtn').addEventListener('click',()=>{const issue=state.activeIssue||{};safeOpenUrl(safeHttpUrl(issue.pdfUrl||issue.fileUrl||issue.latestFileUrl),true)});
$('readerModalClose').addEventListener('click',closeReaderModal);$('readerModal').addEventListener('click',event=>{if(event.target===$('readerModal'))closeReaderModal()});
document.addEventListener('keydown',event=>{
  if(!$('readerModal').hidden){
    if(event.key==='Escape'){event.preventDefault();closeReaderModal();return}
    if(event.key==='Tab'){const nodes=[...$('readerModal').querySelectorAll('button,a[href],input,select,textarea,iframe,[tabindex="0"]')].filter(el=>!el.disabled);const first=nodes[0],last=nodes[nodes.length-1];if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus()}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus()}}
    return;
  }
  if(event.key==='Escape'&&!document.fullscreenElement&&document.body.classList.contains('focus-reader')){event.preventDefault();setFocusMode(false);$('focusModeBtn').focus({preventScroll:true});return}
  if(event.altKey||event.ctrlKey||event.metaKey||event.target?.closest?.('input,select,textarea,button,a,[contenteditable="true"]'))return;
  if(!$('voyReader').contains(event.target)&&!$('voyReader').contains(document.activeElement))return;
  if(state.mode==='article')return;
  if(['ArrowLeft','PageUp'].includes(event.key)){event.preventDefault();stepPage(-1)}
  else if(['ArrowRight','PageDown',' '].includes(event.key)){event.preventDefault();stepPage(1)}
  else if(event.key==='Home'){event.preventDefault();goToPage(1)}else if(event.key==='End'){event.preventDefault();goToPage(state.totalPages)}
});
window.addEventListener('resize',()=>{clearTimeout(readerResizeTimer);readerResizeTimer=setTimeout(()=>{resizeFlip();scheduleOverflowCheck()},100)});
window.addEventListener('message',event=>{
  const message=event.data||{};if(message.source!==PARENT||event.source!==window.parent)return;
  if(message.type==='SKANDI_MASTER_CONFIG'){renderMasterBranding(message.payload||{});return}
  if(message.type==='VOY_BOOTSTRAP_RESULT'){renderBootstrap(message.payload||{}).catch(readerError);return}
  if(message.type==='VOY_INTERACTIONS_UPDATE'){state.globalInteractions=parseList(message.payload?.interactions||message.interactions);if(state.activeIssue)refreshInteractions();return}
  if(message.type==='VOY_GO_TO_PAGE'){goToPage(message.page||message.payload?.page);return}
  if(message.type==='VOY_ISSUE_SAVED'){
    const result=message.payload||message,pending=state.pendingSave;
    if(!pending||result.issueId!==pending.issueId||(result.requestId&&result.requestId!==pending.requestId))return;
    state.saving=false;state.pendingSave=null;clearTimeout(state.saveTimer);$('saveIssueBtn').disabled=!state.activeIssue;
    const sameIssue=issueKey()===pending.issueId;
    if(result.saved===true)status(sameIssue?'Issue saved to your SKANDI profile.':`Saved “${pending.title}” to your SKANDI profile.`,'ok');
    else status(sameIssue?'This issue was not saved. Sign in and complete your SKANDI profile, then try again.':`“${pending.title}” was not saved. Sign in and complete your SKANDI profile, then try again.`,'warn');return;
  }
  if(message.type==='VOY_ERROR'){
    const result=message.payload||message;
    if(result.action==='VOY_SAVE_ISSUE'&&state.pendingSave&&(!result.requestId||result.requestId===state.pendingSave.requestId)){state.saving=false;state.pendingSave=null;clearTimeout(state.saveTimer);$('saveIssueBtn').disabled=!state.activeIssue}
    if(result.action==='VOY_BOOTSTRAP'||result.action==='VOY_READY'||result.action==='VOY_REFRESH')setBusy(false);
    status(message.message||result.message||'VOY could not complete that action. Please try again.','error');
  }
});
updatePageInfo();post('MASTER_CONFIG_REQUEST',{context:'voy'});post('VOY_READY');

/* SKANDI V12 Presentation Runtime — Magazine Manager controlled presentation only. */
(function(){
  "use strict";
  const PARENT="SKANDI_WIX_PARENT";
  function safeUrl(v){try{const u=new URL(String(v||""),location.href);return u.protocol==="https:"?u.href:""}catch(_){return""}}
  function apply(payload){
    const blocks=Array.isArray(payload?.contentBlocks)?payload.contentBlocks:[];
    const media=Array.isArray(payload?.mediaSlots)?payload.mediaSlots:[];
    blocks.forEach(item=>{const id=String(item.contentId||"");if(!id)return;document.querySelectorAll(`[data-content-id="${CSS.escape(id)}"]`).forEach(el=>{if(item.value!==undefined)el.textContent=String(item.value??"")})});
    media.forEach(item=>{const slot=String(item.slotId||"");if(!slot||String(item.ownership||"").toUpperCase()==="INVENTORY")return;const url=safeUrl(item.assetUrl||item.imageUrl);if(!url)return;document.querySelectorAll(`[data-media-slot="${CSS.escape(slot)}"]`).forEach(el=>{if(el.tagName==="IMG"){el.src=url;if(item.alt)el.alt=String(item.alt)}else{el.style.backgroundImage=`url("${url.replace(/"/g,"%22")}")`}})});
  }
  window.addEventListener("message",e=>{const m=e.data||{};if(e.source===window.parent&&m.source===PARENT&&m.type==="SKANDI_PRESENTATION_DATA")apply(m.payload||{})});
  window.parent.postMessage({source:"SKANDI_PRESENTATION_RUNTIME",type:"SKANDI_PRESENTATION_READY",payload:{path:location.pathname}},"*");
})();
