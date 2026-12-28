(()=>{"use strict";
const SOURCE="SKANDI_STAFF_HOME",PARENT="SKANDI_WIX_PARENT",$=id=>document.getElementById(id);
let config={},data=null,timeout,apps=[],mediaSlots=[];
const post=(type,payload={})=>window.parent.postMessage({source:SOURCE,type,payload,timestamp:new Date().toISOString()},"*");
const safePath=p=>typeof p==="string"&&p.startsWith("/riaintra/home/")&&!p.includes("\\")&&!p.includes("..")&&!/[?#]/.test(p);
const el=(tag,value,cls)=>{const n=document.createElement(tag);if(value!=null)n.textContent=String(value);if(cls)n.className=cls;return n;};
function appButton(app){
  const label=app.id==="policies"&&app.title==="Policy Control"?"Document Creator":app.title;
  const b=button(label,()=>post("STAFF_HOME_NAVIGATE",{path:app.path}));
  if(label==="SuccessFactors")b.replaceChildren("Success",el("wbr"),"Factors");
  return b;
}
function fill(id,items){$(id).replaceChildren(...items);}
function note(s){return el("p",s,"sh-muted");}
const find=id=>apps.find(a=>a.id===id);

const button=(title,action,style)=>{
  const b=el("button",title,style);
  b.type="button";
  b.onclick=action;
  return b;
};
const stationClock=new Intl.DateTimeFormat("en-GB",{hour:"2-digit",minute:"2-digit",timeZone:"Europe/Stockholm",timeZoneName:"short"});
function clock(){
  const now=new Date();
  $("shClock").dateTime=now.toISOString();
  $("shClock").textContent=now.toISOString().slice(11,19)+" UTC   ·   "+stationClock.format(now);
}
function picture(img,url,alt="",failure){
  img.alt=alt||"";
  img.hidden=true;
  img.referrerPolicy="no-referrer";
  img.removeAttribute("src");
  if(typeof url!=="string"||!/^https:\/\/[^\s/]+(?:\/|$)/i.test(url))return;
  img.onerror=()=>{
    img.hidden=true;
    img.removeAttribute("src");
    failure?.();
  };
  img.src=url;
  img.hidden=false;
}
function logo(){
  const assets=config.brand?.assets||{},url=assets.logos?.riaLight||assets.riaLight||assets.logos?.riaHeader;
  const img=$("shLogo");
  $("shWordmark").hidden=false;
  img.onload=()=>{$("shWordmark").hidden=true;};
  if(typeof url==="string"&&/^data:image\//i.test(url)){
    img.src=url;img.hidden=false;
  }else picture(img,url,"RIAINTRA",()=>{$("shWordmark").hidden=false;});
}
function renderEditorial(){
  const welcome=mediaSlots.find(s=>s.slotId==="riaintra-welcome");
  const team=mediaSlots.find(s=>s.slotId==="riaintra-team");
  picture($("shWelcomeImage"),welcome?.assetUrl,welcome?.alt);
  picture($("shTeamImage"),team?.assetUrl,team?.alt,()=>{$("shTeamPanel").hidden=true;});
  $("shTeamPanel").hidden=$("shTeamImage").hidden;
}

// The parent already checks staff identity and each app path. Preserve that
// projection in both the main navigation and the compact application links.
const glyphs={
  home:"M2 10 10 3l8 7M5 9v8h10V9M9 17v-5h2v5",
  person:"M10 3a3 3 0 1 0 .01 0M3 17v-1a7 5 0 0 1 14 0v1Z",
  calendar:"M3 5h14v12H3ZM3 9h14M7 3v4m6-4v4M7 13h1m3 0h1",
  document:"M5 2h7l4 4v12H5ZM11 2v5h5m-8 4h5m-5 3h5",
  mail:"M2 4h16v12H2ZM2 5l8 6 8-6",
  headset:"M3 14V9a7 7 0 0 1 14 0v5h-3V9h3M3 9h3v5H3m13 0q0 4-6 3",
  plane:"M9 4Q10 0 11 4l.4 4 6 4v2l-6-2-.4 4 2 2H7l2-2-.4-4-6 2v-2l6-4Z",
  book:"M2 4q4-1 8 1 4-2 8-1v12q-4-1-8 1-4-2-8-1ZM10 5v12",
  apps:"M3 3h5v5H3ZM12 3h5v5h-5ZM3 12h5v5H3ZM12 12h5v5h-5Z"
};
const appIcons={hr:"person","hr-self":"person",payroll:"person",altea:"plane",policies:"document","document-control":"document","docunet-viewer":"book","docunet-admin":"book",myroster:"calendar",mail:"mail",helpdesk:"headset","service-desk":"headset",grouptalk:"headset"};
function icon(key){
  const ns="http://www.w3.org/2000/svg",svg=document.createElementNS(ns,"svg"),path=document.createElementNS(ns,"path");
  svg.setAttribute("viewBox","0 0 20 20");
  svg.setAttribute("class","sh-icon");
  svg.setAttribute("aria-hidden","true");
  path.setAttribute("d",glyphs[key]||glyphs.apps);
  svg.append(path);
  return svg;
}
function toggleApps(open){
  $("shToggle").setAttribute("aria-expanded",String(open));
  $("shNav").classList.toggle("sh-expanded",open);
}
function renderNav(){
  apps=(data.apps||[]).filter(a=>safePath(a.path));
  if(safePath(config.routes?.successFactors)&&!apps.some(a=>a.path===config.routes.successFactors))
    apps.unshift({id:"hr-self",title:"SuccessFactors",path:config.routes.successFactors,group:"Employee services"});
  const home=button("RIAINTRA Home",()=>{toggleApps(false);window.scrollTo(0,0);});
  home.prepend(icon("home"));
  home.setAttribute("aria-current","page");
  const nav=[home];
  if(config.routes?.staffStart){
    const desktop=button("Start",()=>post("STAFF_HOME_NAVIGATE",{path:config.routes.staffStart}));
    desktop.prepend(icon("apps"));
    nav.push(desktop);
  }
  for(const group of new Set(apps.map(a=>a.group||"Applications"))){
    nav.push(el("h2",group));
    for(const a of apps.filter(a=>(a.group||"Applications")===group)){
      const b=appButton(a);
      b.prepend(icon(appIcons[a.id]));
      nav.push(b);
    }
  }
  fill("shNav",nav);
  $("shToggle").hidden=false;
}
function entry(title,body,meta){
  const a=el("article",null,"sh-entry");
  a.append(el("strong",title));
  if(meta)a.append(el("small",meta));
  if(body)a.append(el("p",body));
  return a;
}
const dayLabel=date=>date.toLocaleDateString("en-GB",{weekday:"short",day:"numeric",month:"short"});
const dateKey=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
function renderRoster(){
  const now=new Date(),today=dateKey(now),ready=data.rosterStatus==="ready";
  const upcoming=(ready?data.roster:[])||[],duties=new Map();
  for(const duty of upcoming){
    const date=new Date(duty.startAt);
    if(!Number.isFinite(date.getTime()))continue;
    const key=dateKey(date);
    if(!duties.has(key))duties.set(key,[]);
    duties.get(key).push(duty);
  }
  const calendar=el("div",null,"sh-calendar"),detail=el("div",null,"sh-day");
  detail.setAttribute("aria-live","polite");
  const time=v=>new Date(v).toLocaleTimeString("en-GB",{hour:"2-digit",minute:"2-digit"});
  function show(date,selected){
    for(const day of calendar.querySelectorAll("button"))day.setAttribute("aria-pressed",String(day===selected));
    const rows=duties.get(dateKey(date))||[];
    detail.replaceChildren(el("strong",dayLabel(date)));
    if(!ready)detail.append(note(find("myroster")?"Roster unavailable. Open MyRoster to check your duties.":"Personal roster unavailable."));
    else if(!rows.length)detail.append(note("No duty listed for this date."));
    for(const d of rows){
      const range=time(d.startAt)+(d.endAt&&Number.isFinite(Date.parse(d.endAt))?" – "+time(d.endAt):"");
      detail.append(el("p",[range,d.label,d.status].filter(Boolean).join(" · ")));
    }
  }
  const picker=el("div",null,"sh-month-switch");
  let selected;
  for(let offset=0;offset<2;offset++){
    const start=new Date(now.getFullYear(),now.getMonth()+offset,1),month=start.getMonth(),year=start.getFullYear();
    const box=el("div",null,"sh-month"),grid=el("div",null,"sh-days");
    box.append(el("strong",start.toLocaleDateString("en-GB",{month:"long",year:"numeric"})));
    for(const name of ["Mo","Tu","We","Th","Fr","Sa","Su"])grid.append(el("span",name));
    for(let i=0;i<(start.getDay()+6)%7;i++)grid.append(el("i"));
    for(let n=1;n<=new Date(year,month+1,0).getDate();n++){
      const date=new Date(year,month,n),key=dateKey(date),hasDuty=duties.has(key);
      const day=button(n,()=>show(date,day),hasDuty?"sh-duty":"");
      day.setAttribute("aria-label",dayLabel(date)+(hasDuty?", duty scheduled":""));
      if(key===today){selected=day;day.setAttribute("aria-current","date");}
      grid.append(day);
    }
    const switchMonth=button(box.firstChild.textContent,()=>{
      for(const child of calendar.children)child.classList.toggle("sh-current-month",child===box);
      for(const tab of picker.children)tab.setAttribute("aria-pressed",String(tab===switchMonth));
      grid.querySelector(offset?"button":'[aria-current="date"]').click();
    });
    switchMonth.setAttribute("aria-pressed",String(offset===0));
    if(offset===0)box.classList.add("sh-current-month");
    picker.append(switchMonth);
    box.append(grid);calendar.append(box);
  }
  show(now,selected);
  const schedule=upcoming.filter(x=>Date.parse(x.endAt||x.startAt)>=now.getTime()&&dateKey(new Date(x.startAt))!==today)
    .sort((a,b)=>Date.parse(a.startAt)-Date.parse(b.startAt)).slice(0,3);
  fill("shRoster",[picker,calendar,detail,...schedule.map(x=>entry(x.label,x.status,dayLabel(new Date(x.startAt))+" · "+time(x.startAt)))]);
  fill("shDutyLinks",["altea","grouptalk","myroster"].map(find).filter(Boolean).map(appButton));
}
function renderActions(){
  const done=new Set([...(data.completedTaskIds||[]),...(data.dismissedTaskIds||[])]);
  const tasks=(data.tasks||[]).filter(t=>!done.has(t.id)&&!/^(complete|completed|cancelled|canceled)$/i.test(t.status||""));
  const actions=tasks.map(t=>entry(t.title,t.description,t.dueDate?"Due "+String(t.dueDate).slice(0,10):"Assigned task"));
  if(data.documentsStatus==="ready")for(const d of data.documents||[])actions.push(entry(d.title,"Read and acknowledge in DocuNet",d.code||""));
  $("shPending").textContent=actions.length?"("+actions.length+")":"";
  if(find("docunet-viewer")&&data.documentsStatus!=="ready")actions.push(note("Acknowledgements unavailable. Open DocuNet to check."));
  if(!actions.length)actions.push(note("No pending tasks."));
  for(const a of [find("docunet-viewer"),find("hr")||find("hr-self")])if(a)actions.push(appButton(a));
  fill("shActions",actions);
  const read=new Set(data.readNotificationIds||[]),messages=(data.notifications||[]).filter(n=>!read.has(n.id));
  $("shUnread").textContent=messages.length?"("+messages.length+")":"";
  fill("shMessages",[...(messages.length?messages.map(n=>entry(n.title,n.body,n.time||n.createdAt)):[note("No unread notifications.")]),...(find("mail")?[appButton(find("mail"))]:[])]);
}


// Media Control saves internal posts with category "Company news". The staff
// bootstrap filters intranet_news by publication time, status and audience.
// Keep article text as text, including when an older story contains markup.
const publishedTime=story=>Date.parse(story.publishDate||story.publishedAt||"")||0;
function storyDate(story){
  const dateOnly=String(story.publishDate||story.publishedAt).length===10;
  return publishedTime(story)?new Date(publishedTime(story)).toLocaleDateString("en-GB",{
    day:"numeric",month:"short",year:"numeric",...(dateOnly?{timeZone:"UTC"}:{})
  }):"";
}
function closeStory(){
  const dialog=$("shArticle");
  if(dialog.open)dialog.close();
  fill("shArticleContent",[]);
  $("shArticleSection").textContent="";
}
function readStory(story){
  const title=el("h2",story.title);
  title.id="shArticleTitle";
  const image=el("img");
  picture(image,story.imageUrl);
  const content=[title,el("small",storyDate(story)),image];
  const body=story.body||story.details;
  if(story.summary&&story.summary!==body)content.push(el("strong",story.summary));
  if(body)content.push(el("p",body));
  fill("shArticleContent",content);
  $("shArticleSection").textContent=story.category||"Staff notice";
  $("shArticle").showModal();
  $("shArticleContent").scrollTop=0;
}
function newsCard(story,lead=false){
  const card=button(null,()=>readStory(story),lead?"sh-headline":"sh-story");
  const visual=el("span",null,"sh-visual"),img=el("img"),info=el("span",null,"sh-story-copy");
  const fallback=lead?$("shWing").content.cloneNode(true):icon("document");
  visual.append(img,fallback);
  picture(img,story.imageUrl);
  info.append(el("small",storyDate(story)),el("strong",story.title));
  if(story.summary)info.append(el("span",story.summary,"sh-excerpt"));
  if(lead)info.append(el("span","Read story","sh-read"));
  card.append(visual,info);
  return card;
}
function renderNews(){
  closeStory();
  const news=(data.news||[]).filter(n=>n.title&&n.active!==false&&(!n.status||/^published$/i.test(n.status))&&
    (!n.publicationChannel||n.publicationChannel==="INTERNAL")&&publishedTime(n)<=Date.now())
    .sort((a,b)=>publishedTime(b)-publishedTime(a));
  const company=[],notices=[];
  for(const n of news){
    if(String(n.category||n.contentType||"").trim().toLowerCase()==="company news")company.push(n);
    else notices.push(n);
  }
  if(company.length)fill("shLeadNews",[newsCard(company[0],true)]);
  else {
    const blank=el("div",null,"sh-empty");
    blank.append(note("No company news has been published for you yet."),$("shWing").content.cloneNode(true));
    fill("shLeadNews",[blank]);
  }
  $("shNewsPanel").hidden=company.length<2;
  fill("shNews",[]);
  let cursor=1;
  function showMore(){
    $("shNews").append(...company.slice(cursor,cursor+4).map(n=>newsCard(n)));
    cursor+=4;
    $("shMore").hidden=cursor>=company.length;
  }
  $("shMore").onclick=showMore;
  showMore();
  fill("shNotices",notices.length?notices.map(n=>{
    const item=button(null,()=>readStory(n),"sh-notice");
    item.append(el("small",[n.category,storyDate(n)].filter(Boolean).join(" · ")),el("strong",n.title));
    if(n.summary)item.append(el("span",n.summary,"sh-excerpt"));
    return item;
  }):[note("No current notices.")]);
}
function renderTools(){
 fill("shSystems",apps.filter(a=>["hr","hr-self","policies","altea","myroster","docunet-viewer","mail","grouptalk","payroll","uniform"].includes(a.id)).map(appButton));
 fill("shServices",apps.filter(a=>["helpdesk","legal-internal","service-desk","uniform","payroll"].includes(a.id)).map(appButton));
  for(const id of ["shServices","shSystems"])$(id).closest("section").hidden=!$(id).childElementCount;
  const shortcuts=[];
  for(const id of ["docunet-viewer","mail","uniform"]){
    const app=find(id);
    if(!app)continue;
    const link=appButton(app);
    link.className="sh-shortcut";
    link.prepend(icon(appIcons[id]||"person"));
    if(app.subtitle)link.append(el("span",app.subtitle));
    shortcuts.push(link);
  }
  fill("shShortcuts",shortcuts);
}
function render(){
  const p=data.profile||{};
  $("shUser").textContent=p.displayName||p.firstName||"Staff member";
  $("shMeta").textContent=[p.skId,p.jobTitle,p.baseCode].filter(Boolean).join(" · ");
  $("shGreeting").textContent=p.firstName?"Welcome, "+p.firstName:"RIAINTRA Home";
  renderNav();
  renderRoster();
  renderActions();
  renderNews();
  renderTools();
  $("shWorkspace").hidden=false;
  $("shLogout").hidden=false;
  $("shStatus").textContent="";
  $("shStatus").dataset.error="false";
}
function clearSession(message){
  clearTimeout(timeout);
  data=null;apps=[];mediaSlots=[];
  closeStory();
  toggleApps(false);
  for(const id of ["shWorkspace","shLogout","shToggle"])$(id).hidden=true;
  for(const id of ["shNav","shRoster","shDutyLinks","shActions","shMessages","shNotices","shLeadNews","shNews","shSystems","shServices","shShortcuts"])fill(id,[]);
  $("shMore").onclick=null;
  $("shGreeting").textContent="RIAINTRA Home";
  $("shUser").textContent="Staff workspace";
  for(const id of ["shMeta","shPending","shUnread"])$(id).textContent="";
  renderEditorial();
  $("shStatus").textContent=message;
  $("shStatus").dataset.error="true";
}
function request(refresh=false){
  clearTimeout(timeout);
  $("shStatus").dataset.error="false";
  $("shStatus").textContent=refresh?"Refreshing staff information…":"Connecting to your staff session…";
  post(refresh?"STAFF_HOME_REFRESH":"STAFF_HOME_READY");
  timeout=setTimeout(()=>clearSession("Staff information could not be confirmed. Refresh to retry."),18000);
}
window.addEventListener("message",e=>{
  if(e.source!==window.parent||e.data?.source!==PARENT)return;
  const {type,payload}=e.data;
  if(type==="SKANDI_MASTER_CONFIG"){
    config=payload||{};
    logo();
    if(data){renderNav();renderTools();}
  }else if(type==="SKANDI_PRESENTATION_DATA"){
    mediaSlots=Array.isArray(payload?.mediaSlots)?payload.mediaSlots:[];
    renderEditorial();
  }else if(type==="STAFF_HOME_DATA"){
    clearTimeout(timeout);
    data=payload||{};
    render();
  }else if(type==="STAFF_HOME_ERROR"){
    clearSession(payload?.message||"Staff access unavailable.");
  }
});
$("shToggle").onclick=()=>toggleApps($("shToggle").getAttribute("aria-expanded")!=="true");
$("shClose").onclick=closeStory;
$("shArticle").addEventListener("click",e=>{if(e.target===$("shArticle"))closeStory();});
$("shRefresh").onclick=()=>request(true);
$("shLogout").onclick=()=>{clearSession("Signing out…");post("STAFF_HOME_LOGOUT");};
clock();
setInterval(clock,1000);
request();
})();
