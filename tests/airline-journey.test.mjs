import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createRequire} from "node:module";
import vm from "node:vm";
import * as rules from "../src/backend/SKANDI_CORE/inventoryTravelGuide.js";
const {JSDOM}=createRequire(new URL("../scripts/package.json",import.meta.url))("jsdom");
const read=p=>readFile(new URL("../"+p,import.meta.url),"utf8");
const ti="skandi-embeds/travel-info/skandi-travel-info";
const backend="src/backend/SKANDI_CORE/";
const [markup,guide,profile,projection,editor]=await Promise.all([ti+".html",ti+".js",backend+"customerProfile.js",backend+"publicContentInventoryProjection.js","altea-embeds/inventory-control/skandi-inventory-control.js"].map(read));
const displayGroup={id:"ha",name:"Hawaiian Airlines | Alaska Airlines",codes:["HA","AS"]};
const bag={mode:"PIECES",pieces:1,lengthCm:55,heightCm:20,widthCm:40,weightKg:8,linearCm:115};
const baggage={mode:"structured",cabins:[{travelClass:"Economy",fares:[
  {name:"Light",underSeatBag:"Small",checkedBag:"Not included"},
  {name:"Plus",checkedBag:"23 kg",overheadCarryOn:"Cabin bag",limits:{overheadCarryOn:bag}}
]}]};
const departure={origin:"ARN",destination:"JFK",from:"2032-01-01",until:"2032-12-31",sourceUrl:"https://example.org/deadlines",drop:60,gate:25};
const carriers=[
  {id:"ha",iataCode:"HA",name:"Hawaiian Airlines",displayGroup,baggage},
  {id:"as",iataCode:"AS",icaoCode:"ASA",name:"Alaska Airlines",displayGroup,boarding:"Follow Hawaiian Airlines boarding",departureRules:[departure]},
  {id:"sk",iataCode:"SK",name:"SAS",baggage,departureRules:[departure]}
];
function fixture(t,airlines=carriers,initial={}){
  const dom=new JSDOM(markup,{url:"https://example.org/travel-info",runScripts:"outside-only"});
  const w=dom.window,out=[],errors=[];
  w.addEventListener("error",e=>errors.push(e.error));
  w.postMessage=m=>out.push(m);w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};
  w.CSS??={};w.CSS.escape??=v=>v;w.matchMedia=()=>({matches:true,addEventListener(){}});w.requestAnimationFrame=()=>0;
  w.eval(guide);
  t.after(()=>{w.close();assert.deepEqual(errors,[])});
  const receive=(type,payload)=>w.dispatchEvent(new w.MessageEvent("message",{source:w,data:{source:"SKANDI_WIX_PARENT",type,payload}}));
  const get=s=>w.document.querySelector(s);
  const all=s=>Array.from(w.document.querySelectorAll(s));
  const set=(s,value,type="change")=>{const el=typeof s==="string"?get(s):s;el.value=value;el.dispatchEvent(new w.Event(type,{bubbles:true}))};
  receive("TRAVEL_INFO_DATA",{airlines,initialSection:"airlines",...initial});
  return {w,out,receive,get,all,set};
}
test("directory and global topics route to the individual operator even with shared artwork",t=>{
  const {get,all,set,w}=fixture(t);
  assert.equal(all(".ti-airline-choice").length,2);
  for(const q of ["AS","ASA","Alaska Airlines","AS baggage"]){
    set("#tiDirectorySearch",q,"input");
    assert.equal(all("[data-directory-index]").length,1);
    assert.equal(get("[data-directory-index]").dataset.operator,"as");
  }
  get("[data-directory-index]").click();
  assert.equal(get("#tiOperatingAirline").value,"as");
  assert.equal(get("#tiAirlinePanel-baggage").hidden,false);
  assert.doesNotMatch(get("#tiDetailMount").textContent,/Hawaiian Airlines boarding|Not published|23 kg/);
  get("#tiAirlinePanel-baggage [data-action=my-trips]").click();
  get("#tiBack").click();
  get("#tiHeroSearch").value="AS check-in";get("#tiHeroSearchForm").dispatchEvent(new w.Event("submit",{cancelable:true}));
  get("[data-search-index]").click();
  assert.equal(get("#tiOperatingAirline").value,"as");
  assert.equal(get("#tiAirlinePanel-before").hidden,false);
  assert.equal(all("[data-main-tab]").length,5);
});
test("operator switch clears the prior product, fit result and differences",t=>{
  const {get,set,all}=fixture(t,carriers.map(a=>({...a,baggage})),{initialItem:"HA",initialTab:"baggage"});
  set("#tiAirlineFare","1");set("[data-compare]","0");
  assert.match(get("[data-differences]").textContent,/23 kg/);
  const inputs=all(".ti-fit input");[20,55,40,8].forEach((v,i)=>set(inputs[i],v,"input"));
  assert.match(get(".ti-fit output").textContent,/Within/);
  set(inputs[0],21,"input");assert.match(get(".ti-fit output").textContent,/Above/);
  set("#tiOperatingAirline","as");
  assert.equal(get("#tiAirlineFare").value,"");
  assert.equal(get("[data-differences]").textContent,"");
  assert.equal(get(".ti-fit"),null);
  assert.equal(new URL(get(".ti-guide-share input").value).searchParams.get("item"),"AS");
});
test("verified limits omit author data, reject stale text and respect total weight and exceptions",()=>{
  const ctx=vm.createContext({...rules,URL});
  vm.runInContext(projection.replace(/^import .*;$/gm,"").replace(/^export /gm,""),ctx);
  const raw={...bag,notes:"Only some routes",staffOnly:"private"};
  const limits=ctx.guideLimits({structuredAllowance:{checked_bag:raw}},{checked_bag:rules.formatBaggageLimit(raw)});
  assert.equal(limits.checkedBag.exceptions,true);
  assert.doesNotMatch(JSON.stringify(limits),/private|Only some/);
  assert.equal(Object.keys(ctx.guideLimits({structuredAllowance:{checked_bag:raw}},{checked_bag:"stale"})).length,0);
  vm.runInContext(guide.slice(guide.indexOf("function checkBag("),guide.indexOf("function guideFares(")),ctx);
  assert.match(ctx.checkBag(limits.checkedBag,[20,40,55,8]),/exceptions/);
  assert.match(ctx.checkBag({...bag,linearCm:114},[20,40,55,8]),/Above/);
  assert.match(ctx.checkBag({...bag,mode:"TOTAL_WEIGHT"},[20,40,55,8]),/total/);
  assert.equal(ctx.checkBag({mode:"NOT_INCLUDED"},[20,40,55,8]),"");
  assert.equal(ctx.checkBag(bag,[1,2,-1,1]),"");
});
test("route validation and local timestamps withhold ambiguous and missing times",()=>{
  assert.throws(()=>rules.guideDepartureRules([departure,departure]),/overlapping/);
  for(const invalid of [{until:"2032-02-30"},{drop:-2},{sourceUrl:"javascript:alert(1)"},{origin:"JFK"}])
    assert.throws(()=>rules.reconcileAirlineGuide({departureRules:[{...departure,...invalid}]}));
  const ctx=vm.createContext({text:String});
  vm.runInContext(guide.slice(guide.indexOf("function airportInstant("),guide.indexOf("function routeChooser(")),ctx);
  assert.equal(ctx.airportInstant("2026-11-01T01:30","America/New_York"),null);
  assert.equal(ctx.airportInstant("2026-03-08T02:30","America/New_York"),null);
  assert.equal(ctx.airportInstant("2026-12-09T02:30",""),null);
  assert.equal(ctx.airportInstant("2026-12-09T02:30","Europe/Stockholm"),Date.parse("2026-12-09T01:30Z"));
});
test("selected segment, zero bags, route timings, offers and logout use private context only",t=>{
  const {get,set,receive,out}=fixture(t);
  const id="private-booking";
  const respond=data=>receive("TRAVEL_INFO_TRIP_RESULT",{requestId:out.findLast(m=>m.type==="TRAVEL_INFO_TRIP_REQUEST").payload.requestId,ok:true,...data});
  get("#tiTripToggle").click();respond({trips:[{id,title:"Holiday"}]});set("#tiTripSelect",id);
  const leg={operatingCarrier:"SK",marketingCarrier:"HA",flightNumber:"123",origin:"ARN",destination:"JFK",originZone:"Europe/Stockholm",departingAt:"2032-04-04T10:15",fareBrandName:"Plus",travelers:[{cabin:"Economy",baggage:[{type:"checked",quantity:0}]}],baggageAvailable:true};
  respond({trip:{id},retrievedAt:new Date().toISOString(),air:{status:"confirmed",segments:[leg,{...leg,operatingCarrier:"AS",destination:"LHR",baggageAvailable:false}]}});
  get('[data-trip-guide="airlines"]').click();
  assert.equal(get(".ti-flight-header h1").textContent,"SAS");
  assert.equal(get("#tiAirlineFare").value,"1");
  assert.equal(get("#tiDetailMount .ti-trip-traveler dd").textContent,"0");
  assert.ok(get(".ti-offer"));assert.match(get(".ti-flight-line").textContent,/9:15/);
  assert.doesNotMatch(get(".ti-guide-share input").value,/private|ARN|123|Plus/);
  set("#tiChooseFlight","1");
  assert.equal(get("#tiOperatingAirline").value,"as");
  assert.equal(get(".ti-offer"),null);assert.doesNotMatch(get(".ti-flight-line").textContent,/9:15/);
  receive("SKANDI_MASTER_CONFIG",{customerSession:{loggedIn:false}});
  assert.equal(get("#tiChooseFlight"),null);assert.doesNotMatch(get("#tiDetailMount").textContent,/ARN → LHR|LHR|HA123|2032-04-04/);
  assert.equal(get("[data-flight-leg]"),null);
});
test("offer is limited to the correct passenger, segment and confirmed order with no purchased bag or disruption",()=>{
  const ctx=vm.createContext({arr:x=>Array.isArray(x)?x:[],clean:v=>v||"",upper:v=>v||"",travelTimestamp:String});
  vm.runInContext(profile.slice(profile.indexOf("function travelInfoBookedFlight"),profile.indexOf("function travelInfoBookedStay")),ctx);
  const order={id:"private-order",status:"confirmed",airlineInitiatedChanges:[],slices:[{segments:[{id:"s",passengers:[{id:"private-person"}]}]}]};
  const offer={type:"baggage",maximumQuantity:1,segmentIds:["s"],passengerIds:["private-person"]};
  const project=(o,v)=>ctx.travelInfoBookedFlight(o,[v]).segments[0];
  assert.equal(project(order,offer).baggageAvailable,true);
  assert.doesNotMatch(JSON.stringify(project(order,offer)),/private/);
  for(const changes of [{maximumQuantity:0},{passengerIds:["other"]},{segmentIds:[]},{type:"seat"}])assert.equal(project(order,{...offer,...changes}).baggageAvailable,false);
  assert.equal(project({...order,airlineInitiatedChanges:[{}]},offer).baggageAvailable,false);
  assert.equal(project({...order,services:[{type:"baggage"}]},offer).baggageAvailable,false);
});
test("Inventory health catches operator, date, locale and missing fare gaps without mutating drafts",()=>{
  const ctx=vm.createContext({parseStructuredInput:x=>x,airlineFieldValue:(r,f)=>r.details[f.path.split(".")[1]],AIRLINE_GROUPS:[]});
  vm.runInContext(editor.slice(editor.indexOf("function airlineGuideFindings"),editor.indexOf("function AirlineHealth")),ctx);
  const a={id:"a",name:"Alaska Airlines",details:{publicDisplay:{partnerId:"ha"},boarding:"Hawaiian Airlines",reviewDue:"2024-01-01"}};
  const saved=JSON.stringify(a);
  const body=JSON.stringify(ctx.airlineGuideFindings(a,[{entityType:"AIRLINE",id:"ha",name:"Hawaiian Airlines"}],[{language:"SV"}],[],"2026-12-25"));
  for(const expected of ["Hawaiian Airlines","SV","Review is due","No baggage"])assert.ok(body.includes(expected));
  assert.equal(JSON.stringify(a),saved);
});
test("localized tabs and aircraft deep links retain the operating code",t=>{
  const {get,receive,all}=fixture(t,carriers,{initialItem:"AS",initialTab:"aircraft"});
  for(const [language,title] of [["SV","Ditt flyg"],["NO","Flyreisen din"],["DA","Din flyrejse"],["FI","Lentosi"],["EN","Your flight"]]){
    receive("CUSTOMER_SETTINGS_STATE",{language});
    assert.equal(get("[data-main-tab]").textContent,title);
    assert.equal(get("#tiAirlineTab-onboard").getAttribute("aria-selected"),"true");
    assert.equal(all('[role="tab"][aria-selected="true"]').length,1);
    assert.equal(get("#tiAirlinePanel-aircraft").hidden,false);
    const url=new URL(get(".ti-guide-share input").value);
    assert.equal(url.searchParams.get("item"),"AS");
    assert.equal(url.searchParams.get("tab"),"aircraft");
  }
});
test("route chooser only offers dated guidance and no clock without a booked flight",t=>{
  const {get,set}=fixture(t,carriers,{initialItem:"SK",initialTab:"before"});
  set("[data-air-route]","0");
  assert.match(get("[data-route-times]").textContent,/Bag drop closes60/);
  assert.equal(get("[data-route-times] a").hostname,"example.org");
  assert.doesNotMatch(get(".ti-flight-line").textContent,/\d\d:\d\d/);
});
test("marketed aircraft and cabins without a unique match cannot claim an assignment",async()=>{
  const src=await read(ti+".part-03.js");
  const ctx=vm.createContext({URL});
  vm.runInContext(src.slice(src.indexOf("const list="),src.indexOf("function PanoramaCanvas(")),ctx);
  const stops=[{title:"Seat",cabinId:"Y"},{title:"Cabin",cabinId:"Y",isDefault:true},{title:"Suite"}];
  const cabins=[{id:"y",cabin_name:"Economy"},{id:"j",cabin_name:"Suite"},{id:"other",cabin_name:"Premium"}];
  const pages=ctx.cabinStops(stops,cabins);
  assert.equal(pages[0].entry.title,"Cabin");
  assert.equal(pages[1].entry.title,"Suite");
  assert.equal(pages[2].entry,null);
  assert.equal(ctx.cabinStops([...stops,{title:"Suite"}],cabins)[1].entry,null);
});
