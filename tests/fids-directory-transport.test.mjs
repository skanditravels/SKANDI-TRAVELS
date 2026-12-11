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
