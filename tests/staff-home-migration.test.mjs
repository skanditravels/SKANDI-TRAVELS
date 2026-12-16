import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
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
 const manifest=await inventory(root);
 const row=manifest.pages.find(x=>x.key==="staffHome");
 assert.ok(row);
 const html=await compilePage(root,row);
 assert.match(html,/SKANDI_STAFF_HOME/);
 assert.match(html,/My day &amp; roster|My day & roster/);
 assert.match(html,/STAFF_HOME_NAVIGATE/);
 assert.doesNotMatch(html,/CREW_PROFILES|NOV_ROSTER/);
});
