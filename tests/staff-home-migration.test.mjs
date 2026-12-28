import test from "node:test";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
const require=createRequire(new URL("../scripts/package.json",import.meta.url));
const {JSDOM}=require("jsdom");
import {fileURLToPath} from "node:url";
import {inventory} from "../scripts/lib/inventory.mjs";
import {compilePage} from "../scripts/lib/compile.mjs";
import {SITE_MAP,APP_ROUTES,PAGE_BUILD_INTEGRATIONS,getPageFamily,getPageChrome,hasPageMobileNavigation,resolveBuildRoute} from "../src/public/siteMap.js";
import {getSuccessFactorsReturnPath} from "../src/public/riaintraSession.js";
const root=fileURLToPath(new URL("../",import.meta.url));
test("staff home owns the canonical staff route hierarchy and the new component",()=>{
 assert.equal(SITE_MAP.staffLogin,"/riaintra");
 assert.equal(SITE_MAP.staffHome,"/riaintra/home");
 assert.equal(SITE_MAP.successFactors,"/riaintra/home/success-factors");
 for(const [key,path] of Object.entries({...SITE_MAP,...APP_ROUTES})){
  if(path.startsWith("/riaintra/") && key!=="staffStart")assert.ok(path===SITE_MAP.staffHome||path.startsWith(SITE_MAP.staffHome+"/"),key);
 }
 assert.equal(resolveBuildRoute(SITE_MAP.staffHome).key,"staffHome");
 assert.equal(getPageFamily(SITE_MAP.staffHome),"riaintra");
 assert.equal(getPageChrome(SITE_MAP.staffHome+"/?from=login"),"none");
 assert.equal(hasPageMobileNavigation(SITE_MAP.staffHome),false);
 assert.equal(getPageChrome(SITE_MAP.successFactors),"riaintra");
 assert.equal(hasPageMobileNavigation(SITE_MAP.successFactors),true);
 assert.equal(getPageFamily(APP_ROUTES.myRoster),"altea");
 assert.equal(getSuccessFactorsReturnPath(SITE_MAP.staffHome),SITE_MAP.staffHome);
 assert.equal(getSuccessFactorsReturnPath(SITE_MAP.successFactors),SITE_MAP.successFactors);
 assert.deepEqual(PAGE_BUILD_INTEGRATIONS.staffHome.embedIds,["#staffHomeEmbed"]);
 assert.equal(PAGE_BUILD_INTEGRATIONS.staffHome.controller,"src/pages/masterPage.js");
});
test("new staff homepage compiles without static demo records",async()=>{
 const {rows}=await inventory(root);
 const row=rows.find(x=>x.key==="staffHome");
 assert.ok(row);
 const html=await compilePage(root,row);
 assert.match(html,/SKANDI_STAFF_HOME/);
 assert.doesNotMatch(html,/data-skandi-part="(?:header|footer|mobile-nav)"/);
 assert.match(html,/class="sh-art"/);
 assert.match(html,/My day &amp; roster|My day & roster/);
 assert.match(html,/STAFF_HOME_NAVIGATE/);
 assert.doesNotMatch(html,/CREW_PROFILES|NOV_ROSTER/);
});

test("Staff Home renders protected data and published images, refreshes, navigates and clears denied access",async()=>{
 const {rows}=await inventory(root);
 const markup=await compilePage(root,rows.find(x=>x.key==="staffHome"));
 const dom=new JSDOM(markup,{url:"https://example.test/riaintra/home",runScripts:"outside-only"});
 const w=dom.window,d=w.document,sent=[];
 w.postMessage=m=>sent.push(m);
 w.eval(d.querySelector('script[data-skandi-part="staff-home"]').textContent);
 const receive=(type,payload)=>w.dispatchEvent(new w.MessageEvent("message",{source:w,data:{source:"SKANDI_WIX_PARENT",type,payload}}));
 assert(d.getElementById("shWorkspace").hidden);
 assert(sent.some(m=>m.type==="STAFF_HOME_READY"));
 receive("SKANDI_MASTER_CONFIG",{routes:SITE_MAP});
 receive("SKANDI_PRESENTATION_DATA",{mediaSlots:[{slotId:"riaintra-welcome",assetUrl:"https://assets.example.test/welcome.png"},{slotId:"riaintra-team",assetUrl:"https://assets.example.test/team.png"}]});
 receive("STAFF_HOME_DATA",{profile:{firstName:"Test"},apps:[{id:"docunet-viewer",title:"DocuNet",path:SITE_MAP.docunet}],tasks:[],news:[],notifications:[]});
 assert(!d.getElementById("shWorkspace").hidden);
 assert.match(d.getElementById("shGreeting").textContent,/Welcome, Test/);
 assert.equal(d.getElementById("shWelcomeImage").src,"https://assets.example.test/welcome.png");
 assert.equal(d.getElementById("shTeamImage").src,"https://assets.example.test/team.png");
 [...d.getElementById("shNav").querySelectorAll("button")].find(x=>x.textContent==="Start").click();
 assert(sent.some(m=>m.type==="STAFF_HOME_NAVIGATE"&&m.payload.path===SITE_MAP.staffStart));
 [...d.getElementById("shNav").querySelectorAll("button")].find(x=>x.textContent==="DocuNet").click();
 assert(sent.some(m=>m.type==="STAFF_HOME_NAVIGATE"&&m.payload.path===SITE_MAP.docunet));
 assert.doesNotMatch(d.getElementById("shSystems").textContent,/Document Creator/);
 receive("STAFF_HOME_DATA",{profile:{firstName:"Test"},apps:[{id:"policies",title:"Policy Control",path:SITE_MAP.policyControl}]});
 const creator=[...d.querySelectorAll("#shSystems button")].find(x=>x.textContent==="Document Creator");
 assert.ok(creator);
 creator.click();
 assert(sent.some(m=>m.type==="STAFF_HOME_NAVIGATE"&&m.payload.path===SITE_MAP.policyControl));
 d.getElementById("shRefresh").click();
 assert(sent.some(m=>m.type==="STAFF_HOME_REFRESH"));
 receive("STAFF_HOME_ERROR",{message:"Access denied"});
 assert(d.getElementById("shWorkspace").hidden);
 assert.equal(d.getElementById("shNav").children.length,0);
 dom.window.close();
});

test("Home separates company stories from notices, reads the selected story and clears it on lost access",async t=>{
 const {rows}=await inventory(root);
 const html=await compilePage(root,rows.find(x=>x.key==="staffHome"));
 const dom=new JSDOM(html,{url:"https://example.test/riaintra/home",runScripts:"outside-only"});
 t.after(()=>dom.window.close());
 const w=dom.window,d=w.document,dialog=d.getElementById("shArticle");
 dialog.showModal=()=>dialog.open=true;
 dialog.close=()=>dialog.open=false;
 w.postMessage=()=>{};
 w.eval(d.querySelector('script[data-skandi-part="staff-home"]').textContent);
 const receive=(type,payload,source=w)=>w.dispatchEvent(new w.MessageEvent("message",{source,data:{source:"SKANDI_WIX_PARENT",type,payload}}));
 const news=[
  {title:"Operations",category:"Station",publishDate:"2026-01-03"},
  {title:"Unpublished",category:"Company news",status:"DRAFT"},
  {title:"Archived",category:"Company news",active:false},
  {title:"Press release",category:"Company news",publicationChannel:"PUBLIC"},
  {title:"Future",category:"Company news",publishDate:"2099-01-01"},
  {title:"Older",category:"Company news",imageUrl:"javascript:alert(1)",publishDate:"2026-01-01"},
  {title:"Latest",category:"Company news",summary:"Read the update",details:"Full text <script>example</script>",
    imageUrl:"https://assets.example.test/news.png",publishDate:"2026-01-02"}
 ];
 const payload={profile:{displayName:"Test employee"},news};
 receive("STAFF_HOME_DATA",payload,null);
 assert.equal(d.getElementById("shWorkspace").hidden,true);
 receive("STAFF_HOME_DATA",payload);
 assert.equal(d.querySelector("#shLeadNews strong").textContent,"Latest");
 assert.equal(d.querySelector("#shLeadNews img").src,news.at(-1).imageUrl);
 assert.equal(d.querySelector("#shNotices strong").textContent,"Operations");
 assert.equal(d.querySelectorAll("#shNews .sh-story").length,1);
 assert.equal(d.querySelector("#shNews strong").textContent,"Older");
 assert.equal(d.querySelector("#shNews img").hasAttribute("src"),false);
 d.querySelector("#shLeadNews img").dispatchEvent(new w.Event("error"));
 assert(d.querySelector("#shLeadNews img").hidden&&d.querySelector("#shLeadNews .sh-wing"));
 d.querySelector(".sh-headline").click();
 assert(dialog.open);
 assert.equal(dialog.querySelector("p").textContent,news.at(-1).details);
 assert.equal(dialog.querySelector("script"),null);
 receive("STAFF_HOME_DATA",{news:news.slice(0,1)});
 assert(!dialog.open);
 assert.equal(d.querySelector(".sh-headline"),null);
 assert.equal(d.querySelector("#shNewsPanel").hidden,true);
 assert.equal(d.querySelectorAll("#shNews .sh-story").length,0);
 receive("STAFF_HOME_DATA",payload);
 d.querySelector(".sh-headline").click();
 receive("STAFF_HOME_ERROR",{message:"Access denied"});
 assert(!dialog.open);
 assert.doesNotMatch(d.querySelector("#staffHome").textContent,/Test employee|Latest|Full text/);
 assert.equal(d.getElementById("shWorkspace").hidden,true);
});
