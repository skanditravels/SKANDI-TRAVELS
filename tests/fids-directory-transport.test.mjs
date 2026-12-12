import assert from "node:assert/strict";
import fs from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
const source=path=>fs.readFile(new URL("../"+path,import.meta.url),"utf8");
test("FIDS directory is in the actual server REST allowlist and unrelated objects remain blocked",async()=>{
 const s=await source("src/backend/SKANDI_CORE/supabaseServer.js");
 const set=s.match(/const REST_OBJECTS = new Set\(\[[\s\S]*?\]\);/)[0];
 const fn=s.match(/function restObject\(name\) \{[\s\S]*?\n\}/)[0];
 const check=vm.runInNewContext(set+"\n"+fn+"\nrestObject",{text:String,SkandiError:Error});
 assert.equal(check("inventory_fids_airlines"),"inventory_fids_airlines");
 assert.throws(()=>check("unknown_private_table"),/SUPABASE_OBJECT_NOT_ALLOWED/);
});
test("FIDS directory dispatcher has all five staff actions",async()=>{
 const core=await source("src/backend/SKANDI_CORE/inventory.js");
 const facade=await source("src/backend/SKANDI_CORE/inventory.web.js");
 const ui=await source("altea-embeds/inventory-control/skandi-inventory-control.js");
 for(const action of ["LIST","SEARCH","IMPORT","SAVE","REFRESH"]){
   assert.match(facade,new RegExp("INVENTORY_FIDS_"+action+": action"));
   assert.ok(ui.includes('request("INVENTORY_FIDS_'+action+'"'));
 }
 assert.match(core,/FIDS_IMPORT_NOT_CONFIRMED/);
});

test("FIDS staff search, import and list round trip uses only reference table and preserves main precedence",async()=>{
 const code=await source("src/backend/SKANDI_CORE/inventory.js");
 const section=code.slice(code.indexOf("const FIDS_DIRECTORY_TABLE="),code.indexOf("/* Only safe, factual supplier values")).replace(/^export /gm,"");
 const rows=[],writes=[],auth=[];
 const main=[{iataCode:"SK"}],supplier=[{id:"arl_test",name:"WestJet",iataCode:"WS",icaoCode:"WJA",logoLockupUrl:"https://example.test/ws.svg"},{id:"arl_main",name:"SAS",iataCode:"SK"}];
 let blocked=false;
 const clean=(v,max)=>String(v??"").trim().slice(0,max);
 const ctx=vm.createContext({URL,console,clean,upper:(v,max)=>clean(v,max).toUpperCase(),array:v=>Array.isArray(v)?v:[],isUuid:v=>Boolean(v),qeq:v=>"eq."+v,now:()=>new Date().toISOString(),actorId:()=>null,audit:async()=>true,requireInventoryAccess:async input=>{auth.push(input?.write===true);return{}},
 selectAllPaged:async table=>{if(table==="travel_info_airlines")return main;if(blocked)throw Object.assign(new Error("SUPABASE_OBJECT_NOT_ALLOWED"),{code:"SUPABASE_OBJECT_NOT_ALLOWED"});return rows;},
 select:async(table,query)=>rows.filter(v=>"eq."+v.iata_code===query.iata_code),
 restRequest:async({table,body})=>{writes.push(table);const row={...body,id:"test-id"};rows.push(row);return [row];},
 listDuffelAirlinesCore:async()=>({items:supplier}),getDuffelAirlineCore:async({id})=>({item:supplier.find(v=>v.id===id)})});
 vm.runInContext(section,ctx);
 assert.equal((await ctx.listInventoryFidsAirlinesCore()).rows.length,0);
 const search=await ctx.searchInventoryFidsAirlinesCore();
 assert.equal(search.items[0].icao,"WJA");
 assert.equal(search.items[1].main,true);
 const imported=await ctx.importInventoryFidsAirlinesCore({providerIds:["arl_test","arl_main"]});
 assert.equal(imported.results[0].status,"IMPORTED");
 assert.equal(imported.results[1].status,"MAIN_INVENTORY");
 assert.equal(rows[0].supplier_logo_url,"https://example.test/ws.svg");
 assert.deepEqual(writes,["inventory_fids_airlines"]);
 assert.equal((await ctx.listInventoryFidsAirlinesCore()).rows.length,1);
 assert.ok(auth.includes(true));
 assert.equal((await ctx.importInventoryFidsAirlinesCore({providerIds:["arl_test"]})).results[0].status,"EXISTS");
 blocked=true;
 await assert.rejects(()=>ctx.listInventoryFidsAirlinesCore(),{code:"FIDS_RUNTIME_OUTDATED"});
});
test("distributor editor uses its own sections without customer catalog or product pricing; Tiqets snapshot uses current draft",async()=>{
 const ui=await source("altea-embeds/inventory-control/skandi-inventory-control.js");
 const policy=(await source("src/public/inventoryRecordCapabilities.js")).replace(/^export /gm,"");
 const functions=["isDistributionProvider","recordCapabilities","recordSections"].map(name=>{
  const start=ui.indexOf("function "+name+"(");
  const end=ui.indexOf("\n}",start);
  // isDistributionProvider is a single-line declaration.
  return name==="isDistributionProvider"?ui.slice(start,ui.indexOf("\n",start)):ui.slice(start,end+2);
 }).join("\n");
 const ctx=vm.createContext({});
 vm.runInContext(policy+"\n"+functions+"\nthis.registry=INVENTORY_CATEGORY_CAPABILITIES;this.cap=recordCapabilities;this.sections=recordSections;",ctx);
 const record={entityType:"SUPPLIER",details:{supplierType:"DISTRIBUTION_PROVIDER"}};
 const caps=ctx.cap(record,ctx.registry);
 assert.equal(caps.content,false);
 assert.equal(caps.catalog,false);
 assert.equal(caps.commercial,false);
 assert.equal(caps.salesReview,false);
 assert.deepEqual(Array.from(ctx.sections(record,caps)),["identity","details","media","relations","publishing"]);
 assert.equal(ctx.cap({entityType:"SUPPLIER",details:{supplierType:"HOTEL"}},ctx.registry).catalog,true);
 assert.match(ui,/DISTRIBUTION_PROVIDER_GROUPS/);
 assert.match(ui,/if\(!capabilities\.catalog\)delete payload\.catalog/);
 assert.match(ui,/if\(!capabilities\.content\)payload\.record\.customerVisible=false/);
 const detailsStart=ui.indexOf('tab==="details"?html');
 assert.ok(detailsStart>=0);
 const snapshotStart=ui.indexOf('rec.source==="TIQETS"',detailsStart);
 assert.ok(snapshotStart>=detailsStart&&snapshotStart<detailsStart+5000,"Tiqets snapshot uses the current details draft");
 assert.match(ui.slice(detailsStart,snapshotStart),/rec.entityType==="AIRPORT"/);
 assert.doesNotMatch(ui,/tab==="details"\?html`<div>\$\{record.source/);
});
