(()=>{"use strict";
const SOURCE="SKANDI_STAFF_HOME",PARENT="SKANDI_WIX_PARENT",$=id=>document.getElementById(id);
let config={},data=null,timeout,apps=[];
const post=(type,payload={})=>window.parent.postMessage({source:SOURCE,type,payload,timestamp:new Date().toISOString()},"*");
const safePath=p=>typeof p==="string"&&p.startsWith("/riaintra/home/")&&!p.includes("\\")&&!p.includes("..")&&!/[?#]/.test(p);
const el=(tag,value,cls)=>{const n=document.createElement(tag);if(value!=null)n.textContent=String(value);if(cls)n.className=cls;return n;};
function appButton(app){const b=el("button",app.title);b.type="button";b.onclick=()=>post("STAFF_HOME_NAVIGATE",{path:app.path});return b;}
function fill(id,items){$(id).replaceChildren(...items);}
function note(s){return el("p",s,"sh-muted");}
const find=id=>apps.find(a=>a.id===id);
function clock(){const now=new Date();$("shClock").textContent=new Intl.DateTimeFormat("en-GB",{hour:"2-digit",minute:"2-digit",second:"2-digit",timeZone:"UTC"}).format(now)+" UTC · "+new Intl.DateTimeFormat("en-GB",{hour:"2-digit",minute:"2-digit",timeZone:"Europe/Stockholm",timeZoneName:"short"}).format(now);}
function logo(){const url=config?.brand?.assets?.logos?.riaLight||config?.brand?.assets?.riaLight||config?.brand?.assets?.logos?.riaHeader;if(typeof url==="string"&&/^(https:\/\/|data:image\/)/.test(url)){$("shLogo").onload=()=>{$("shLogo").hidden=false;$("shWordmark").hidden=true;};$("shLogo").src=url;}}
function calendar(offset){const now=new Date(),start=new Date(now.getFullYear(),now.getMonth()+offset,1),end=new Date(start.getFullYear(),start.getMonth()+1,0),box=el("div",null,"sh-month"),grid=el("div",null,"sh-days");box.append(el("strong",new Intl.DateTimeFormat("en",{month:"long",year:"numeric"}).format(start)));["M","T","W","T","F","S","S"].forEach(x=>grid.append(el("span",x)));for(let i=0;i<(start.getDay()+6)%7;i++)grid.append(el("span",""));for(let day=1;day<=end.getDate();day++){const date=new Date(start.getFullYear(),start.getMonth(),day),key=[date.getFullYear(),String(date.getMonth()+1).padStart(2,"0"),String(day).padStart(2,"0")].join("-");const active=(data.roster||[]).some(x=>String(x.date||x.start||x.startAt||"").slice(0,10)===key);grid.append(el("span",day,date.toDateString()===now.toDateString()?"sh-today":active?"sh-duty":""));}box.append(grid);return box;}
function entry(title,body,meta){const a=el("article",null,"sh-entry");a.append(el("strong",title));if(meta)a.append(el("small",meta));if(body)a.append(el("p",body));return a;}
function newsArticle(n){const d=el("details",null,"sh-news-details sh-entry");d.append(el("summary",n.title),el("small",[n.category,n.publishDate?.slice(0,10)].filter(Boolean).join(" · ")),el("p",n.details||n.body||n.summary||""));return d;}
function render(){
 const p=data.profile||{};apps=(data.apps||[]).filter(a=>safePath(a.path));if(config.routes?.successFactors&&!apps.some(a=>a.path===config.routes.successFactors))apps.unshift({id:"hr-self",title:"SuccessFactors",path:config.routes.successFactors,group:"Employee services"});
 $("shUser").textContent=p.displayName||p.firstName||"Staff member";$("shMeta").textContent=[p.skId,p.jobTitle,p.baseCode].filter(Boolean).join(" · ");$("shGreeting").textContent=p.firstName?"Welcome, "+p.firstName:"RIAINTRA Home";
 const nav=[],home=el("button","RIAINTRA Home");home.setAttribute("aria-current","page");home.onclick=()=>window.scrollTo(0,0);nav.push(home);for(const group of [...new Set(apps.map(a=>a.group||"Applications"))]){nav.push(el("h3",group));nav.push(...apps.filter(a=>(a.group||"Applications")===group).map(appButton));}fill("shNav",nav);
 const roster=el("div",null,"sh-calendar");roster.append(calendar(0),calendar(1));const upcoming=(data.roster||[]).filter(x=>Date.parse(x.endAt||x.startAt)>=Date.now()).sort((a,b)=>Date.parse(a.startAt)-Date.parse(b.startAt)).slice(0,3);fill("shRoster",[roster,note(data.rosterStatus==="ready"?"Highlighted dates have assigned duties. Open MyRoster for complete details.":"Calendar only. Duty details are available in MyRoster when authorized."),...upcoming.map(x=>entry(x.label||"Scheduled duty",x.status||"",new Date(x.startAt).toLocaleString()))]);
 fill("shDutyLinks",["myroster","altea","grouptalk"].map(find).filter(Boolean).map(appButton));
 const done=new Set([...(data.completedTaskIds||[]),...(data.dismissedTaskIds||[])]),tasks=(data.tasks||[]).filter(t=>!done.has(t.id)&&!/complete|cancel/i.test(t.status||""));const actions=tasks.map(t=>entry(t.title,t.description,t.dueDate?"Due "+String(t.dueDate).slice(0,10):"Assigned task"));
 if(data.documentsStatus==="ready")for(const d of data.documents||[])actions.push(entry(d.title,"Read and acknowledge in DocuNet",d.code||""));
 if(find("docunet-viewer")&&data.documentsStatus!=="ready")actions.push(note("DocuNet acknowledgement status could not be loaded. Open DocuNet to check."));
 if(find("docunet-viewer"))actions.push(appButton(find("docunet-viewer")));if(find("hr")||find("hr-self"))actions.push(appButton(find("hr")||find("hr-self")));
 fill("shActions",actions.length?actions:[note("No assigned items returned.")]);
 const unread=new Set(data.readNotificationIds||[]),messages=(data.notifications||[]).filter(n=>!unread.has(n.id));fill("shMessages",[...(messages.length?messages.map(n=>entry(n.title,n.body,n.time||n.createdAt)):[note("No unread portal notifications returned.")]),...(find("mail")?[appButton(find("mail"))]:[])]);
 const news=data.news||[],operational=news.filter(n=>/operat|safety|station|bulletin/i.test(n.category||""));fill("shNotices",operational.length?operational.slice(0,6).map(newsArticle):[note("No published operational notices returned.")]);
 const lead=news[0];fill("shLeadNews",lead?[newsArticle(lead)]:[note("No published company news returned.")]);if(lead&&/^https:\/\//i.test(lead.imageUrl||"")){const img=el("img");img.alt="";img.src=lead.imageUrl;$("shLeadNews").prepend(img);}
 fill("shNews",news.length>1?news.slice(1,7).map(newsArticle):[note("No additional news.")]);
 fill("shSystems",apps.filter(a=>["hr","hr-self","altea","myroster","docunet-viewer","mail","grouptalk","payroll","uniform"].includes(a.id)).map(appButton));
 fill("shServices",apps.filter(a=>["helpdesk","legal-internal","service-desk","uniform","payroll"].includes(a.id)).map(appButton));
 $("shWorkspace").hidden=false;$("shLogout").hidden=false;$("shStatus").textContent="";$("shStatus").dataset.error="false";
}
function request(){clearTimeout(timeout);$("shStatus").dataset.error="false";$("shStatus").textContent="Refreshing staff information…";post("STAFF_HOME_READY");timeout=setTimeout(()=>{$("shStatus").textContent="Staff information could not be confirmed. Refresh to retry.";$("shStatus").dataset.error="true";},18000);}
window.addEventListener("message",e=>{if(e.source!==window.parent||e.data?.source!==PARENT)return;const m=e.data;if(m.type==="SKANDI_MASTER_CONFIG"){config=m.payload||{};logo();if(data)render();}if(m.type==="STAFF_HOME_DATA"){clearTimeout(timeout);data=m.payload||{};render();}if(m.type==="STAFF_HOME_ERROR"){clearTimeout(timeout);data=null;$("shWorkspace").hidden=true;$("shLogout").hidden=true;fill("shNav",[]);$("shStatus").textContent=m.payload?.message||"Staff access unavailable.";$("shStatus").dataset.error="true";}});
$("shRefresh").onclick=request;$("shLogout").onclick=()=>post("STAFF_HOME_LOGOUT");clock();setInterval(clock,1000);request();
})();