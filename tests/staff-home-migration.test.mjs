import test from "node:test";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
const require=createRequire(new URL("../scripts/package.json",import.meta.url));
const {JSDOM}=require("jsdom");
import {fileURLToPath} from "node:url";
import {inventory} from "../scripts/lib/inventory.mjs";
import {compilePage} from "../scripts/lib/compile.mjs";
import {SITE_MAP,APP_ROUTES,PAGE_BUILD_INTEGRATIONS,getPageFamily,resolveBuildRoute} from "../src/public/siteMap.js";
import {getSuccessFactorsReturnPath} from "../src/public/riaintraSession.js";
const root=fileURLToPath(new URL("../",import.meta.url));
test("staff home owns the canonical staff route hierarchy and the new component",()=>{
 assert.equal(SITE_MAP.staffLogin,"/riaintra");
 assert.equal(SITE_MAP.staffHome,"/riaintra/home");
 assert.equal(SITE_MAP.successFactors,"/riaintra/home/success-factors");
 for(const [key,path] of Object.entries({...SITE_MAP,...APP_ROUTES})){
  if(path.startsWith("/riaintra/"))assert.ok(path===SITE_MAP.staffHome||path.startsWith(SITE_MAP.staffHome+"/"),key);
 }
 assert.equal(resolveBuildRoute(SITE_MAP.staffHome).key,"staffHome");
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
