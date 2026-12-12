import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import vm from "node:vm";
const read=path=>fs.readFile(new URL("../"+path,import.meta.url),"utf8");
const flight=await read("src/backend/SKANDI_CORE/flightStatus.js");
const swedavia=await read("src/backend/SKANDI_CORE/swedaviaAirports.js");
const inventory=await read("src/backend/SKANDI_CORE/inventory.js");
const transport=await read("src/backend/SKANDI_CORE/supabaseServer.js");
const reference=await read("src/backend/SKANDI_CORE/travelReference.js");
const ui=await read("altea-embeds/inventory-control/skandi-inventory-control.js");
function extract(s,name){const i=s.indexOf("function "+name+"("),j=s.indexOf("\n}",i);assert.ok(i>=0&&j>i,name);return s.slice(s.slice(0,i).endsWith("async ")?i-6:i,j+2)}
function harness(names,ctx){const code=names.map(n=>extract(flight,n)).join("\n");return vm.runInNewContext(code+"\n({"+names.join(",")+"})",ctx)}
test("failed optional branding keeps genuine flight data",async()=>{
 const api=harness(["fidsDeadline","applyAirlineBranding"],{setTimeout,clearTimeout,console:{warn(){}},getFidsAirlineBrandsCore:async()=>{throw Error("directory unavailable")}});
 const rows=[{flightIata:"SK903",departure:{iata:"ARN"}}];
 assert.equal(await api.applyAirlineBranding(rows),rows);
});
test("branding and city lookups are independent and neither can erase the provider flights",async()=>{
 const api=harness(["enrichFidsItems"],{applyAirlineBranding:async()=>{throw Error("brand unavailable")},applyFlightCities:async rows=>rows.map(r=>({...r,arrival:{...r.arrival,city:"New York"}}))});
 const rows=[{flightIata:"SK903",departure:{iata:"ARN"},arrival:{iata:"JFK"}}];
 const result=await api.enrichFidsItems(rows);
 assert.equal(result[0].flightIata,"SK903");assert.equal(result[0].arrival.city,"New York");
});
test("AirLabs retains completed schedule pages after later provider rejection",async()=>{
 let calls=0;
 const api=harness(["fidsDeadline","readSchedules"],{setTimeout,clearTimeout,Date,SkandiError:Error,providerRows:x=>x.response,callAirlabs:async()=>{if(++calls>1)throw Error("quota");return {response:[{flight_iata:"SK903"}],request:{has_more:true}}}});
 const result=await api.readSchedules({dep_iata:"ARN"});
 assert.equal(result.rows[0].flight_iata,"SK903");assert.equal(result.partial,true);
});
test("AirLabs does not disguise failed initial schedule request as an empty success",async()=>{
 const api=harness(["fidsDeadline","readSchedules"],{setTimeout,clearTimeout,Date,SkandiError:Error,providerRows:x=>x.response,callAirlabs:async()=>{throw Error("quota")}});
 await assert.rejects(()=>api.readSchedules({dep_iata:"ARN"}),/quota/);
});
test("Swedavia selected-day flights survive unavailable adjacent UTC day",async()=>{
 const date="2026-12-12";
 const code=extract(swedavia,"getSwedaviaFlightBoardCore");
 const ctx={swedaviaAirportIata:x=>x,swedaviaFlightDateWindow:()=>({today:date,latest:"2027-03-01"}),addFlightDays:(d,n)=>new Date(Date.parse(d+"T00:00:00Z")+n*86400000).toISOString().slice(0,10),localClock:{format:()=>"04:00"},TTL:{flights:60,routes:3600},FLIGHT_INFO:"flightinfo/v2",normalizeBoard:()=>{},swedaviaLocalDate:()=>date,unavailable:()=>({status:"unavailable"}),readSection:async(_,path)=>path.endsWith(date)?{status:"ready",items:[{id:"flight",departure:{scheduled:"2026-12-12T08:00:00Z"}}],updatedAt:"2026-12-12T04:00:00Z"}:{status:"unavailable"}};
 const result=await vm.runInNewContext(code+"\ngetSwedaviaFlightBoardCore",ctx)({iata:"ARN",boardType:"departures",date});
 assert.equal(result.status,"ready");assert.equal(result.partial,true);assert.equal(result.items.length,1);
});
test("directory keeps strict server-only access and exposes specific runtime failures",()=>{
 assert.match(transport,/"inventory_fids_airlines"/);
 assert.match(inventory,/selectAllPaged\(FIDS_DIRECTORY_TABLE,\{select:"\*",order:"airline_name.asc,id.asc",limit:"5000"\},5000,true\)/);
 assert.match(inventory,/if\(strict&&!Array.isArray\(result\)\)/);
 assert.match(inventory,/FIDS_DIRECTORY_ACCESS_FAILED/);assert.match(inventory,/FIDS_DIRECTORY_SCHEMA_FAILED/);
 assert.match(ui,/artworkWarning/);assert.match(reference,/\["name", "iataCode", "icaoCode", "id"\]/);
});
