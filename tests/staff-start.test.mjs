import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import vm from "node:vm";
import * as registry from "../src/public/siteMap.js";
import * as session from "../src/public/riaintraSession.js";
import { inventory } from "../scripts/lib/inventory.mjs";
import { compilePage } from "../scripts/lib/compile.mjs";

const { JSDOM } = createRequire(new URL("../scripts/package.json",import.meta.url))("jsdom");
const { SITE_MAP, APP_ROUTES } = registry;
const root = fileURLToPath(new URL("../",import.meta.url));
const row = (await inventory(root)).rows.find(page => page.key === "staffStart");
const markup = await compilePage(root,row);
const master = (await readFile(root+"src/pages/masterPage.js","utf8"))
  .replace(/^import\s+[\s\S]*?\s+from\s+["'][^"']+["'];\s*/gm,"");
const source = "SKANDI_STAFF_START";
const fileId = "ce22859b-dc10-439d-84b3-e1316d705768";
const talk = {id:"grouptalk",title:"GroupTalk",path:APP_ROUTES.groupTalk};
const mail = {id:"mail",title:"Mail",path:SITE_MAP.mail};
const catalog = [
  mail, talk, {id:"altea",title:"ALTEA Operations",path:SITE_MAP.alteaLaunchpad},
  {id:"helpdesk",title:"HelpDesk",path:SITE_MAP.helpDesk}
];

function host() {
  const messages = [], routes = [], operations = [];
  const state = {active:true, authorized:true, portal:catalog, tools:[], pageAccess:undefined};
  const context = {
    ...registry, ...session, console, URL, URLSearchParams, setTimeout() {},
    local:{getItem:()=>null}, authentication:{logout:async()=>{}},
    wixLocationFrontend:{to:path => routes.push(path)},
    wixSiteFrontend:{currentPage:{url:SITE_MAP.staffStart}}, wixWindowFrontend:{formFactor:"Desktop"},
    $w:Object.assign(()=>null,{onReady(){}}),
    createStaffActivitySession:()=>({active:()=>state.active,clear:()=>{state.active=false;}}),
    getStaffPortalSession:async()=>({ok:true,loggedIn:true,authorized:state.authorized,apps:state.portal,
      profile:{displayName:"Test Employee",email:"unused@example.test"},pageAccess:state.pageAccess}),
    getAlteaLaunchpadApps:async()=>({ok:true,apps:state.tools}),
    getSuccessFactorsPortalBootstrap:async()=>state.portalData||({ok:true,tasks:[],news:[],notifications:[]}),
    getMyRosterBootstrap:async()=>({ok:true,assignments:[]}),
    getDocuNetViewerBootstrap:async()=>({documents:[]}),
    saveSuccessFactorsPortalState:async input=>{state.portalMutation=JSON.parse(JSON.stringify(input));return {ok:true,readNotificationIds:input.ids};},
    getPublicPagePresentation:async()=>({mediaSlots:[{slotId:"riaintra-wallpaper",assetUrl:"https://images.example.test/sea.jpg"}]}),
    handleMediaControlAssetAction:async input=>{
      operations.push(JSON.parse(JSON.stringify(input)));
      return state.response;
    }
  };
  vm.runInNewContext(master+"\nglobalThis.dispatch=handleMasterMessage;",context);
  const embed = {id:"startEmbed",onMessage(){},postMessage:m=>messages.push(m)};
  const send = (type, data={}) => context.dispatch(embed,{source,type,payload:{requestId:"r1",...data}});
  return {state, context, messages, routes, operations, embed, send};
}

test("Start is an exact staff-only full-screen route with a validated login return target",()=>{
  assert.equal(SITE_MAP.staffStart,"/riaintra/start");
  assert.equal(row.layout,"viewport");
  assert.equal(row.chrome,"none");
  assert.equal(row.mobileNavigation,false);
  assert.equal(row.requiresStaff,true);
  assert.equal(row.controller,"src/pages/masterPage.js");
  assert.deepEqual(row.embedIds,["#startEmbed"]);
  assert.deepEqual(row.issues,[]);
  assert.doesNotMatch(markup,/data-skandi-part="(?:header|footer|mobile-nav)"/);
  assert.equal(session.getRiaintraLoginPath("/riaintra/start"),"/riaintra?returnTo=%2Friaintra%2Fstart");
  for (const url of ["/riaintra/start/admin","/riaintra/start-old","//evil.test/riaintra/start","/riaintra/start%2Fsecret"])
    assert.equal(session.getSuccessFactorsReturnPath(url),"");
});

test("Master rejects other components, routes, expired sessions and unapproved actions", async()=>{
  const {state,context,embed,messages,operations,routes,send} = host();
  embed.id="staffHomeEmbed";
  await send("START_READY");
  embed.id="startEmbed";
  context.wixSiteFrontend.currentPage.url=SITE_MAP.staffHome;
  await send("START_LIST",{offset:0});
  context.wixSiteFrontend.currentPage.url=SITE_MAP.staffStart;
  await send("START_ARCHIVE");
  await context.dispatch(embed,{source:"UNRELATED",type:"START_LIST",payload:{requestId:"1",offset:0}});
  assert.equal(messages.length,0);
  state.active=false;
  await send("START_LIST",{offset:0});
  assert.equal(messages.at(-1).type,"START_LOCKED");
  state.active=true;
  state.authorized=false;
  await send("START_PREVIEW",{assetId:fileId});
  assert.equal(messages.at(-1).type,"START_LOCKED");
  assert.equal(operations.length,0);
  await send("START_SIGN_IN",{path:"//other.example.test"});
  assert.deepEqual(routes,[session.getRiaintraLoginPath(SITE_MAP.staffStart)]);
});

test("Desktop rechecks Launchpad grants and form factor, including on a stale tile click",async()=>{
  const {state,context,send,routes,messages} = host();
  const roster={id:"myroster",title:"MyRoster",path:APP_ROUTES.myRoster};
  const eos={id:"eos",title:"EOS",path:SITE_MAP.eos};
  state.tools=[talk,roster,eos,{id:"other",title:"Other",path:"https://outside.example.test"}];
  const ids=async()=>{
    await send("START_READY");
    const data=messages.findLast(m=>m.type==="START_DATA").payload;
    assert.doesNotMatch(JSON.stringify(data),/unused@|\/riaintra/);
    return Array.from(data.apps,a=>a.id);
  };
  assert.deepEqual(await ids(),["intranet","hr","mail","altea","grouptalk","myroster"]);
  context.wixWindowFrontend.formFactor="Mobile";
  assert.deepEqual(await ids(),["intranet","hr","mail","altea","grouptalk","eos"]);
  await send("START_OPEN_APP",{appId:"grouptalk",path:"//other.example.test"});
  state.tools=[];
  await send("START_OPEN_APP",{appId:"grouptalk"});
  assert.equal(messages.at(-1).type,"START_ERROR");
  await send("START_OPEN_APP",{appId:"intranet"});
  state.pageAccess={managed:[SITE_MAP.mail],allowed:[]};
  await send("START_OPEN_APP",{appId:"mail"});
  assert.deepEqual(routes,[APP_ROUTES.groupTalk,SITE_MAP.staffHome]);
  assert.deepEqual(await ids(),["intranet","hr","altea"]);
});

test("Only scoped asset pages and access URLs can pass through the desktop bridge",async()=>{
  const {state,send,messages,operations} = host();
  state.response={ok:true,assets:[{id:fileId,displayName:"Handbook",mimeType:"application/pdf",
    libraryRoot:"SKANDI",libraryFolder:"Team",librarySubfolder:"North/2026",storagePath:"internal",
    visibility:"PRIVATE",previewUrl:"https://private.example.test/",sha256:"secret"}],hasMore:true,nextOffset:200};
  await send("START_LIST",{offset:0,action:"ARCHIVE_ASSET",owner:"ignored",limit:999});
  assert.deepEqual(operations[0],{action:"LIST_ASSETS",payload:{offset:0,limit:200}});
  const data=messages.at(-1).payload;
  assert.deepEqual(Array.from(data.assets[0].folders),["SKANDI","Team","North","2026"]);
  assert.equal(data.nextOffset,200);
  assert.doesNotMatch(JSON.stringify(data),/internal|private.example|secret/);
  await send("START_LIST",{offset:-2});
  await send("START_PREVIEW",{assetId:"bad"});
  assert.equal(operations.length,1);
  state.response={ok:true,url:"https://storage.example.test/temporary"};
  await send("START_PREVIEW",{assetId:fileId,expiresIn:999999});
  assert.deepEqual(operations[1],{action:"GET_ACCESS_URL",payload:{assetId:fileId,expiresIn:300}});
  assert.equal(messages.at(-1).type,"START_FILE");
  state.response={ok:false,error:{code:"ASSET_AUTH_REQUIRED"}};
  await send("START_LIST",{offset:200});
  assert.equal(messages.at(-1).type,"START_LOCKED");
});

function mount(t) {
  const dom=new JSDOM(markup,{url:"https://example.test/riaintra/start",runScripts:"outside-only"});
  t.after(()=>dom.window.close());
  const w=dom.window,d=w.document,sent=[];
  const el=id=>d.getElementById(id);
  w.postMessage=m=>sent.push(m);
  w.eval(d.querySelector('script[data-skandi-part="staff-start"]').textContent);
  const reply=(type,payload={},msg=sent.at(-1),sender=w)=>w.dispatchEvent(new w.MessageEvent("message",{
    source:sender,data:{source:"SKANDI_WIX_PARENT",type,payload:{requestId:msg.payload.requestId,...payload}}
  }));
  return {w,d,el,sent,reply};
}

test("Compiled Start and the real master handler communicate in both directions",async t=>{
  const {el,sent,reply}=mount(t);
  const {context,embed,messages,routes}=host();
  embed.postMessage=m=>{messages.push(m);reply(m.type,m.payload);};
  assert.equal(sent[0].source,source);
  assert.equal(el("session").hidden,true);
  reply("START_DATA",{apps:catalog},sent[0],null);
  assert.equal(el("session").hidden,true);
  await context.dispatch(embed,sent[0]);
  assert.equal(el("session").hidden,false);
  assert.match(el("greeting").textContent,/Test/);
  assert.equal(el("dock").querySelector('[data-app="grouptalk"]'),null);
  el("dock").querySelector('[data-app="mail"]').click();
  await context.dispatch(embed,sent.at(-1));
  assert.deepEqual(routes,[SITE_MAP.mail]);
  el("profile").click();
  el("signOut").click();
  assert.equal(el("session").hidden,true);
  assert.equal(el("staffName").textContent,"");
  await context.dispatch(embed,sent.at(-1));
  assert.equal(routes.at(-1),SITE_MAP.staffLogin);
});

test("Asset browsing paginates, searches nested files, restores and discards stale links",t=>{
  const {w,el,sent,reply}=mount(t);
  reply("START_DATA",{apps:[mail,talk]});
  assert.equal(sent.filter(m=>m.type==="START_LIST").length,0,"no initial asset fetch");
  el("filesMenu").click();
  assert.equal(sent.at(-1).payload.offset,0);
  const file={id:fileId,folders:["Group","Media","Logos"],name:"Sign <svg>",mime:"image/png",private:true};
  reply("START_FILES",{assets:[file],nextOffset:200});
  assert.equal(sent.filter(m=>m.type==="START_LIST").length,1,"pagination waits for the employee");
  el("nextPage").click();
  assert.equal(sent.at(-1).payload.offset,200);
  reply("START_FILES",{assets:[{...file,id:"paper",mime:"application/pdf",name:"Policy",folders:["HR"]}],nextOffset:null});
  for (const title of file.folders) {
    const folder=el("results").querySelector('button[title="'+title+'"]');
    assert(folder,title);
    folder.click();
    assert.equal(sent.at(-1).type,"START_LIST");
    assert.equal(sent.at(-1).payload.libraryRoot,"Group");
    reply("START_FILES",{assets:[file],nextOffset:null});
  }
  assert.match(el("results").textContent,/Sign <svg>/);
  assert.equal(el("results").querySelector("button svg"),null);
  el("results").querySelector("button").click();
  const late=sent.at(-1);
  assert.equal(late.type,"START_PREVIEW");
  el("back").click();
  reply("START_FILE",{url:"https://example.test/temporary"},late);
  assert.equal(el("results").querySelector("a"),null);
  el("minimize").click();
  assert(el("finder").hidden);
  el("dock").querySelector('[data-app="files"]').click();
  assert(!el("finder").hidden);
  assert.match(el("crumbs").textContent,/Logos/);
  el("searchMenu").click();
  el("query").value="policy";
  el("query").dispatchEvent(new w.Event("input"));
  el("submitSearch").click();
  assert.equal(sent.at(-1).payload.search,"policy");
  reply("START_FILES",{assets:[{...file,id:"paper",mime:"application/pdf",name:"Policy",folders:["HR"]}],nextOffset:null});
  assert.equal(el("results").querySelector("button").title,"Policy");
  el("results").querySelector("button").click();
  reply("START_FILE",{url:"javascript:alert(1)"});
  assert.equal(el("results").querySelector("a"),null);
  el("results").querySelector("button").click();
  reply("START_FILE",{url:"https://example.test/policy.pdf"});
  assert.equal(el("results").querySelector("a").rel,"noopener noreferrer");
  el("reload").click();
  assert.equal(sent.at(-1).type,"START_LIST");
  assert.equal(el("query").value,"policy");
  reply("START_LOCKED");
  assert(el("session").hidden);
  assert.equal(el("results").childElementCount,0);
  assert.equal(el("dock").childElementCount,0);
  assert.equal(el("query").value,"");
  el("retry").click();
  assert.equal(sent.at(-1).type,"START_SIGN_IN");
});

test("Asset loading errors can be retried without presenting a partial library as complete", t=>{
  const {el,reply,sent}=mount(t);
  reply("START_DATA",{apps:[mail]});
  el("filesMenu").click();
  reply("START_ERROR",{message:"Try loading the library again."});
  assert.equal(el("resume").hidden,false);
  assert.doesNotMatch(el("results").textContent,/empty/);
  el("resume").click();
  assert.equal(sent.at(-1).type,"START_LIST");
  reply("START_FILES",{assets:[],nextOffset:null});
  assert.match(el("results").textContent,/empty/);
  assert(el("resume").hidden);
});

test("A minimized folder restores the latest results and the app list works without loading files",t=>{
  const {el,sent,reply}=mount(t);
  reply("START_DATA",{apps:[mail]});
  el("searchMenu").click();
  assert.equal(sent.filter(m=>m.type==="START_LIST").length,0);
  el("viewMode").click();
  assert(el("results").classList.contains("list"));
  el("filesMenu").click();
  el("minimize").click();
  reply("START_FILES",{assets:[{id:fileId,name:"Kit",folders:["Marketing"]}],nextOffset:null});
  el("dock").querySelector('[data-app="files"]').click();
  assert.match(el("results").textContent,/Marketing/);
  assert.doesNotMatch(el("summary").textContent,/Loading/);
  el("zoom").click();
  assert(el("finder").classList.contains("max"));
  el("closeWindow").click();
  assert(el("finder").hidden);
  assert.equal(el("results").childElementCount,0);
});


test("Workspace widgets project bounded data and mark only notifications through the canonical portal service",async()=>{
  const {state,send,messages}=host();
  state.portalData={ok:true,profile:{privateEmail:"private@example.test"},tasks:[{id:"one",title:"Complete safety training",status:"OPEN",description:"Training"},{id:"done",title:"Hidden",status:"COMPLETED"}],
    news:[{title:"Company update",summary:"New base",payload:{secret:"hidden"}}],
    notifications:[{id:"n1",title:"New message",body:"Read this"},{id:"n2",title:"Read"}],readNotificationIds:["n2"]};
  await send("START_WIDGETS");
  const p=messages.at(-1).payload;
  assert.equal(messages.at(-1).type,"START_WIDGET_DATA");
  assert.deepEqual(Array.from(p.tasks,t=>t.title),["Complete safety training"]);
  assert.equal(p.rosterStatus,"restricted");assert.equal(p.notifications[1].read,true);
  assert.doesNotMatch(JSON.stringify(p),/private@example|secret/);
  await send("START_MARK_READ",{ids:["n1"],action:"HR_PAYROLL"});
  assert.deepEqual(state.portalMutation,{action:"INTRANET_NOTIFICATIONS_READ",ids:["n1"]});
  await send("START_MARK_READ",{ids:["x".repeat(121)]});
  assert.equal(messages.at(-1).type,"START_ERROR");
  state.active=false;await send("START_WIDGETS");assert.equal(messages.at(-1).type,"START_LOCKED");
});

test("Asset search and organization pass only explicitly supported fields, enforce selection and version",async()=>{
  const {state,send,messages,operations}=host();
  state.response={ok:true,assets:[],hasMore:false};
  await send("START_LIST",{offset:0,search:"Arlanda",libraryRoot:"AIRPORTS",limit:500,visibility:"PRIVATE",action:"DELETE"});
  assert.deepEqual(operations[0],{action:"LIST_ASSETS",payload:{offset:0,limit:200,search:"Arlanda",libraryRoot:"AIRPORTS",workspace:true}});
  state.response={ok:true,assets:[{id:fileId}],failures:[]};
  await send("START_ORGANIZE",{assets:[{assetId:fileId,expectedUpdatedAt:"2026-12-27T00:00:00Z",displayName:"New name",metadata:{secret:true},visibility:"PUBLIC"}]});
  assert.equal(messages.at(-1).type,"START_ORGANIZED");
  assert.deepEqual(operations[1],{action:"ORGANIZE_ASSETS",payload:{assets:[{assetId:fileId,expectedUpdatedAt:"2026-12-27T00:00:00Z",displayName:"New name"}]}});
  await send("START_ORGANIZE",{assets:[{assetId:fileId,displayName:"No version"}]});
  assert.equal(messages.at(-1).type,"START_ERROR");assert.equal(operations.length,2);
  state.response={ok:false,error:{code:"ASSET_WRITE_ACCESS_DENIED",message:"Read-only access"}};
  await send("START_ORGANIZE",{assets:[{assetId:fileId,expectedUpdatedAt:"v1",displayName:"Rename"}]});
  assert.equal(messages.at(-1).type,"START_ERROR");assert.equal(messages.at(-1).payload.message,"Read-only access");
});

test("Personal preferences are scoped to staff and never store file metadata or grant app access",t=>{
  const {w,el,sent,reply}=mount(t);
  reply("START_DATA",{apps:[mail,talk],preferenceScope:fileId});
  const widgetRequest=sent.at(-1);
  assert.equal(widgetRequest.type,"START_WIDGETS");
  reply("START_WIDGET_DATA",{portalStatus:"ready",rosterStatus:"restricted",documentsStatus:"restricted",tasks:[{title:"Complete training"}],news:[],notifications:[{id:"n1",title:"Notice",read:false}]});
  assert.match(el("widgetCards").textContent,/Complete training/);
  assert.equal(el("unread").textContent,"1");
  el("notificationsMenu").click();
  assert.match(el("results").textContent,/Notice/);
  [...el("results").querySelectorAll("button")].find(b=>b.textContent==="Mark read").click();
  assert.equal(sent.at(-1).type,"START_MARK_READ");
  reply("START_READ_RESULT",{ids:["n1"]});assert(el("unread").hidden);
  el("profile").click();el("appearance").value="dark";el("appearance").dispatchEvent(new w.Event("change"));
  assert.equal(el("desktop").dataset.theme,"dark");
  el("editDock").click();
  const mailItem=[...el("results").querySelectorAll(".app-entry")].find(n=>n.textContent.includes("Mail"));
  mailItem.querySelector(".pin-button").click();
  assert.equal(el("dock").querySelector('[data-app="mail"]'),null);
  const saved=w.localStorage.getItem("skandi-start-v2:"+fileId);
  assert.match(saved,/dark/);assert.doesNotMatch(saved,/Notice|Complete training|n1/);
  el("refresh").click();
  reply("START_DATA",{apps:[mail],preferenceScope:"11111111-1111-1111-1111-111111111111"});
  assert.equal(el("dock").querySelector('[data-app="mail"]')!==null,true);
});

test("Workspace tabs preserve navigation but discard private links and re-query the authorized collection",t=>{
  const {w,el,sent,reply}=mount(t);
  reply("START_DATA",{apps:[mail,talk],preferenceScope:fileId});
  reply("START_WIDGET_DATA",{portalStatus:"ready",rosterStatus:"restricted",documentsStatus:"restricted",notifications:[],tasks:[],news:[]});
  el("filesMenu").click();
  const file={id:fileId,name:"Private handbook",mime:"application/pdf",private:true,folders:["HR Records"],updated:"v1"};
  reply("START_FILES",{assets:[file],nextOffset:null});
  el("results").querySelector('button[title="HR Records"]').click();
  reply("START_FILES",{assets:[file],nextOffset:null});
  el("query").value="handbook";el("query").dispatchEvent(new w.Event("input"));
  el("submitSearch").click();
  reply("START_FILES",{assets:[file],nextOffset:null});
  el("viewMode").click();
  el("results").querySelector('button[title="Private handbook"]').click();
  const firstPreview=sent.at(-1);
  reply("START_FILE",{url:"https://example.test/old-private-link"},firstPreview);
  assert.match(el("results").querySelector("a").href,/old-private-link/);
  el("notificationsMenu").click();
  assert.equal(el("workspaceTabs").querySelectorAll('[role="tab"]').length,2);
  assert.equal(el("results").querySelector("a"),null);
  const folderTab=[...el("workspaceTabs").querySelectorAll('[role="tab"]')].find(b=>b.textContent==="HR Records");
  folderTab.click();
  const list=sent.at(-1);
  assert.equal(list.type,"START_LIST");
  assert.equal(list.payload.libraryRoot,"HR Records");
  assert.equal(list.payload.search,"handbook");
  assert.equal(el("query").value,"handbook");
  assert.equal(el("results").querySelector('button[title="Private handbook"]'),null,"no stale collection is restored");
  reply("START_FILE",{url:"https://example.test/late-private-link"},firstPreview);
  assert.equal(el("results").querySelector("a"),null);
  reply("START_FILES",{assets:[file],nextOffset:null},list);
  assert(el("results").classList.contains("list"));
  el("results").querySelector('button[title="Private handbook"]').click();
  const pendingPreview=sent.at(-1);
  el("appsMenu").click();
  reply("START_FILE",{url:"https://example.test/cancelled-link"},pendingPreview);
  assert.equal(el("results").querySelector("a"),null);
  const active=el("workspaceTabs").querySelector('[aria-selected="true"]');
  active.dispatchEvent(new w.KeyboardEvent("keydown",{key:"Home",bubbles:true}));
  assert.equal(el("workspaceTabs").querySelector('[aria-selected="true"]').textContent,"HR Records");
  assert.equal(sent.at(-1).type,"START_LIST");
  assert.doesNotMatch(w.localStorage.getItem("skandi-start-v2:"+fileId)||"",/HR Records|handbook|private-link/);
  reply("START_LOCKED",{},pendingPreview);
  assert(el("session").hidden,"an authoritative denial from an abandoned request still locks this session");
  assert.equal(el("workspaceTabs").childElementCount,0);
  assert.equal(el("query").value,"");
  assert.equal(el("results").childElementCount,0);
});

test("Tab capacity, active tab close, minimize/restore and account reset are deterministic",t=>{
  const {el,sent,reply}=mount(t);
  reply("START_DATA",{apps:[mail],preferenceScope:fileId});
  el("appsMenu").click();
  for(let i=0;i<5;i++)el("newWorkspaceTab").click();
  assert.equal(el("workspaceTabs").querySelectorAll('[role="tab"]').length,6);
  assert(el("newWorkspaceTab").disabled);
  el("filesMenu").click();
  assert.match(el("notice").textContent,/Six workspace tabs/);
  assert.equal(sent.filter(m=>m.type==="START_LIST").length,0);
  el("closeWorkspaceTab").click();
  assert.equal(el("workspaceTabs").querySelectorAll('[role="tab"]').length,5);
  el("filesMenu").click();
  reply("START_FILES",{assets:[],nextOffset:null});
  const selected=el("workspaceTabs").querySelector('[aria-selected="true"]').id;
  el("minimize").click();
  el("dock").querySelector('[data-app="files"]').click();
  assert.equal(el("workspaceTabs").querySelector('[aria-selected="true"]').id,selected);
  el("closeWindow").click();
  assert.equal(el("workspaceTabs").childElementCount,0);
  assert(el("finder").hidden);
  el("appsMenu").click();
  assert.equal(el("workspaceTabs").querySelectorAll('[role="tab"]').length,1);
  el("profile").click();el("refresh").click();
  const boot=sent.at(-1);
  reply("START_DATA",{apps:[mail],preferenceScope:"11111111-1111-1111-1111-111111111111"},boot);
  assert.equal(el("workspaceTabs").childElementCount,0);
  assert(el("finder").hidden);
});

test("An active file organization form cannot be abandoned through tab changes, launch or close",t=>{
  const {w,el,sent,reply}=mount(t);
  reply("START_DATA",{apps:[mail,{id:"media-control",title:"Media Control",group:"Staff"}]});
  el("filesMenu").click();
  reply("START_FILES",{assets:[{id:fileId,name:"Handbook",folders:[],mime:"application/pdf",updated:"v1"}],nextOffset:null});
  el("results").querySelector('input[type="checkbox"]').click();
  [...el("workspaceActions").querySelectorAll("button")].find(b=>b.textContent==="Move selected").click();
  const form=el("results").querySelector("form");
  assert(form);
  assert(el("query").disabled);
  assert(el("newWorkspaceTab").disabled);
  el("appsMenu").click();el("closeWindow").click();el("minimize").click();
  el("dock").querySelector('[data-app="mail"]').click();
  assert.equal(el("results").querySelector("form"),form);
  assert.equal(sent.filter(m=>m.type==="START_OPEN_APP").length,0);
  form.querySelector('input').value="SKANDI";
  form.dispatchEvent(new w.Event("submit",{bubbles:true,cancelable:true}));
  const organize=sent.at(-1);
  assert.equal(organize.type,"START_ORGANIZE");
  assert.equal(organize.payload.assets[0].expectedUpdatedAt,"v1");
  assert.equal(organize.payload.location.libraryRoot,"SKANDI");
  assert([...form.querySelectorAll("button")].every(b=>b.disabled));
  el("notificationsMenu").click();
  assert.match(el("notice").textContent,/Wait for the file change/);
  reply("START_ERROR",{message:"Version conflict"},organize);
  assert.match(el("notice").textContent,/Version conflict/);
  [...form.querySelectorAll("button")].find(b=>b.textContent==="Cancel").click();
  assert.equal(el("query").disabled,false);
  el("appsMenu").click();
  assert.equal(el("windowTitle").textContent,"Applications");
});

test("Action center sorts calendar deadlines, searches authorized records and shows source freshness",t=>{
  const {w,el,sent,reply}=mount(t);
  reply("START_DATA",{apps:[mail,{id:"hr",title:"SuccessFactors"}]});
  const localDay=offset=>{
    const d=new w.Date();d.setDate(d.getDate()+offset);
    return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
  };
  reply("START_WIDGET_DATA",{portalStatus:"ready",rosterStatus:"restricted",documentsStatus:"restricted",notifications:[],
    news:[{title:"Company news",summary:"Airport base"}],
    tasks:[{title:"Future",dueDate:localDay(10)},{title:"Undated"},{title:"Safety briefing",dueDate:localDay(-1)},{title:"Today training",dueDate:localDay(0)},{title:"Invalid date",dueDate:"not-a-date"}]});
  assert.match(el("widgetCards").textContent,/Safety briefing.*Overdue/);
  el("openWork").click();
  const rows=[...el("results").querySelectorAll(".workspace-row strong")].map(n=>n.textContent);
  assert.deepEqual(rows.slice(0,3),["Safety briefing","Today training","Future"]);
  assert.match(el("results").querySelector(".urgent").textContent,/Overdue/);
  assert.match(el("results").textContent,/Due today/);
  assert.match(el("summary").textContent,/Last loaded/);
  assert.doesNotMatch(el("results").textContent,/Document acknowledgements|Upcoming assignments/);
  el("query").value="safety briefing";
  el("query").dispatchEvent(new w.Event("input"));
  assert.match(el("results").textContent,/Safety briefing/);
  assert.doesNotMatch(el("results").textContent,/Today training|Company newsAirport/);
  el("refreshWidgets").click();
  const refresh=sent.at(-1);
  assert.match(el("summary").textContent,/Refreshing/);
  reply("START_ERROR",{message:"Provider unavailable"},refresh);
  assert.match(el("summary").textContent,/Refresh failed/);
  assert.match(el("results").textContent,/Showing previously loaded information/);
  assert.match(el("results").textContent,/Safety briefing/);
});

test("Notification filters mark only displayed unread records and respect confirmed server results",t=>{
  const {w,el,sent,reply}=mount(t);
  reply("START_DATA",{apps:[mail]});
  reply("START_WIDGET_DATA",{portalStatus:"ready",rosterStatus:"restricted",documentsStatus:"restricted",tasks:[],news:[],
    notifications:[{id:"n1",title:"Operations bulletin",read:false},{id:"n2",title:"HR update",read:false},{id:"n3",title:"Operations archive",read:true}]});
  el("notificationsMenu").click();
  el("query").value="Operations";el("query").dispatchEvent(new w.Event("input"));
  [...el("workspaceActions").querySelectorAll("button")].find(b=>b.textContent==="Unread only").click();
  assert.doesNotMatch(el("results").textContent,/archive|HR update/);
  [...el("workspaceActions").querySelectorAll("button")].find(b=>b.textContent==="Mark shown as read").click();
  const request=sent.at(-1);
  assert.equal(request.type,"START_MARK_READ");
  assert.deepEqual(Array.from(request.payload.ids),["n1"]);
  assert.equal(el("unread").textContent,"2");
  reply("START_READ_RESULT",{ids:[]},request);
  assert.equal(el("unread").textContent,"2");
  assert.match(el("notice").textContent,/could not be marked/);
  [...el("results").querySelectorAll("button")].find(b=>b.textContent==="Mark read").click();
  reply("START_READ_RESULT",{ids:["n1"]});
  assert.equal(el("unread").textContent,"1");
  assert.match(el("results").textContent,/No matching notifications/);
  el("query").value="";el("query").dispatchEvent(new w.Event("input"));
  assert.match(el("results").textContent,/HR update/);
});
