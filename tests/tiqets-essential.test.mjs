import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const source=read("src/backend/SKANDI_CORE/tiqetsClient.js");
function load(fetch,secret="test-token"){
  const code=source.replace(/^import .*;$/gm,"").replace(/^export /gm,"");
  return new Function("fetch","elevate","secrets",code+"\nreturn {TIQETS_CONFIG,tiqetsProductId,normalizeTiqetsProduct,getTiqetsProduct,listTiqetsProducts,searchTiqetsProducts,getTiqetsProductDetails,listTiqetsReference,getTiqetsOpeningTimes,verifiedTiqetsAffiliateUrl,inspectTiqetsAvailability,requireTiqetsNativeBooking};")(fetch,v=>v,{getSecretValue:async name=>({value:typeof secret==="object"?secret[name]:secret})});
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
    calls++;assert.equal(new URL(url).pathname,"/v2/products");assert.equal(new URL(url).searchParams.get("lang"),"en");assert.equal(new URL(url).searchParams.get("currency"),"EUR");assert.equal(req.method,"GET");assert.equal(req.headers.Authorization,"Token test-token");assert.ok(req.headers["User-Agent"]);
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
  const c=load(async(url)=>{const u=new URL(url);assert.equal(u.pathname,"/v2/products/123/availability");assert.equal(u.searchParams.get("start_date"),"2027-01-01");assert.equal(u.searchParams.get("end_date"),"2027-01-31");return response({sales_enabled:false})});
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

test("server search sends query filters and pagination",async()=>{
 const c=load(async url=>{
  const u=new URL(url);assert.equal(u.searchParams.get("query"),"Museum & tours");assert.equal(u.searchParams.get("city_id"),"113");assert.equal(u.searchParams.get("page"),"2");
  return response({success:true,pagination:{total:123,page_size:50,page:2},products:[{id:"123",title:"Museum",city_name:"Barcelona",country_name:"Spain",ratings:{average:4.5,total:1081},venue:{name:"Museum",address:"Address"}}]});
 });
 const d=await c.searchTiqetsProducts({query:"Museum & tours",cityId:"113",page:2});
 assert.equal(d.pagination.hasMore,true);assert.equal(d.items[0].city,"Barcelona");assert.equal(d.items[0].rating,4.5);assert.equal(d.items[0].venue.address,"Address");
});
test("checkout and variant structures",async()=>{
 const c=load(async url=>{
  const p=new URL(url).pathname;
  if(p.endsWith("checkout_information"))return response({success:true,additional_information:{must_know:"Bring identification",usage:"Show ticket"},has_timeslots:true});
  if(p.endsWith("product-variants"))return response({success:true,variants:[{id:14239,label:"Adult",variant_type:"adult",age_range:{age_from:18,age_to:null},cancellation:{policy:"never"}}]});
  return response({success:true,product:{id:"123",title:"Museum",sale_status:"available",city_name:"London",country_name:"United Kingdom",description:"Not licensed"}});
 });
 const d=await c.getTiqetsProductDetails("123");assert.equal(d.checkout.information.must_know,"Bring identification");assert.equal(d.variants[0].ageFrom,18);assert.equal(d.variants[0].cancellation.policy,"never");assert.equal(d.description,undefined);
});
test("availability maps supplier retail price",async()=>{
 const c=load(async()=>response({success:true,sales_enabled:true,dates:[{date:"2027-01-01",availability:12,price:18.5,currency:"EUR",timeslots:[{time:"whole_day",availability:12,variants:[{id:14239,currency:"EUR",max_tickets:12,price_mediation:{total_retail_price_incl_vat:18.5,booking_fee_incl_vat:0}}]}]}]}));
 const d=await c.inspectTiqetsAvailability("123","2027-01-01","2027-01-01");assert.equal(d.availabilityVerified,true);assert.equal(d.dates[0].timeslots[0].variants[0].retailPrice,18.5);
});
test("affiliate links require actual Sitebrand and verified origin",async()=>{
 const c=load(async()=>response({}),{TIQETS_API_KEY:"test",TIQETS_SITEBRAND:"skandi-site"});
 const base={id:"123",saleStatus:"available",productUrl:"https://www.tiqets.com/en/museum-p123?partner=skandi-site"};
 assert.equal(await c.verifiedTiqetsAffiliateUrl(base),base.productUrl);
 for(const productUrl of ["https://www.tiqets.com/en/museum-p123?partner=192199","https://www.tiqets.com/en/museum-p124?partner=skandi-site","https://www.tiqets.com.evil.test/en/museum-p123?partner=skandi-site"])assert.equal(await c.verifiedTiqetsAffiliateUrl({...base,productUrl}),"");
});
test("image access requires explicit authorization and retains credits",async()=>{
 const mock=async()=>response({product:{id:123,title:"Museum",images:[{large:"https://images.example.test/1.jpg",alt_text:"Museum",credits:"Venue"}]}});
 assert.equal((await load(mock).getTiqetsProduct("123")).images,undefined);
 const p=await load(mock,{TIQETS_API_KEY:"test",TIQETS_IMAGE_ACCESS:"enabled"}).getTiqetsProduct("123");
 assert.deepEqual(p.images,[{url:"https://images.example.test/1.jpg",altText:"Museum",credit:"Venue"}]);
});
