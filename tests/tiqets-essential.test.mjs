import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const source=read("src/backend/SKANDI_CORE/tiqetsClient.js");
function load(fetch,secret="test-token"){
  const code=source.replace(/^import .*;$/gm,"").replace(/^export /gm,"");
  return new Function("fetch","elevate","secrets",code+"\nreturn {TIQETS_CONFIG,tiqetsProductId,normalizeTiqetsProduct,getTiqetsProduct,listTiqetsProducts,inspectTiqetsAvailability,requireTiqetsNativeBooking};")(fetch,v=>v,{getSecretValue:async()=>({value:secret})});
}
const response=(data,status=200)=>({ok:status>=200&&status<300,status,json:async()=>data});
test("Essential configuration locks booking and supplier media",()=>{
  const c=load(async()=>{throw Error("unexpected network")});
  assert.equal(c.TIQETS_CONFIG.partnerId,"192199");
  assert.equal(c.TIQETS_CONFIG.nativeBooking,false);
  assert.equal(c.TIQETS_CONFIG.mediaImport,false);
  assert.throws(()=>c.requireTiqetsNativeBooking(),{code:"TIQETS_BOOKING_NOT_ENABLED"});
  for(const id of ["../orders","1?x=2","0","https://evil.test","123abc"])assert.throws(()=>c.tiqetsProductId(id));
});
test("catalog uses authenticated GET and omits unapproved content",async()=>{
  let calls=0;
  const c=load(async(url,req)=>{
    calls++;assert.equal(url,"https://api.tiqets.com/v2/products");assert.equal(req.method,"GET");assert.equal(req.headers.Authorization,"Token test-token");assert.ok(req.headers["User-Agent"]);
    return response({products:[{id:123,title:"Museum",sale_status:"unavailable",description:"restricted",images:["restricted"],supplier_cost:12}]});
  });
  const products=await c.listTiqetsProducts();assert.equal(products[0].id,"123");assert.equal(products[0].saleStatus,"unavailable");
  assert.equal(products[0].description,undefined);assert.equal(products[0].images,undefined);assert.equal(products[0].supplier_cost,undefined);
  await c.listTiqetsProducts();assert.equal(calls,1);
});
test("unverified response shapes, wrong IDs and permissions fail closed",async()=>{
  await assert.rejects(load(async()=>response({data:[]})).listTiqetsProducts(),{code:"TIQETS_RESPONSE_INVALID"});
  await assert.rejects(load(async()=>response({product:{id:124,title:"Wrong"}})).getTiqetsProduct("123"),{code:"TIQETS_RESPONSE_INVALID"});
  await assert.rejects(load(async()=>response({},403)).getTiqetsProduct("123"),{code:"TIQETS_ACCESS_DENIED"});
  await assert.rejects(load(async()=>response({},404)).getTiqetsProduct("123"),{code:"TIQETS_NOT_FOUND"});
});
test("availability diagnostics enforce documented date range and don't fabricate inventory",async()=>{
  const c=load(async(url)=>{assert.equal(url,"https://api.tiqets.com/v2/products/123/availability?start_date=2027-01-01&end_date=2027-01-31");return response({sales_enabled:false})});
  await assert.rejects(c.inspectTiqetsAvailability("123","2027-01-01","2027-02-01"),{code:"TIQETS_DATE_RANGE"});
  const a=await c.inspectTiqetsAvailability("123","2027-01-01","2027-01-31");
  assert.equal(a.salesEnabled,false);assert.equal(a.availabilityVerified,false);
});
test("existing inventory dispatcher and staff workspace wire Tiqets without changing routes",()=>{
  const core=read("src/backend/SKANDI_CORE/inventory.js"),facade=read("src/backend/SKANDI_CORE/inventory.web.js"),ui=read("altea-embeds/inventory-control/skandi-inventory-control.js");
  assert.match(core,/TIQETS_EXTERNAL_CAPACITY/);assert.match(core,/TIQETS_RELEASE_NOT_ENABLED/);assert.match(core,/source:"TIQETS",sourceReference:providerId/);
  assert.match(facade,/action\("INVENTORY_TIQETS_AVAILABILITY_RESULT", inspectInventoryTiqetsAvailabilityCore\)/);
  assert.match(ui,/request\("INVENTORY_TIQETS_AVAILABILITY"/);
});
