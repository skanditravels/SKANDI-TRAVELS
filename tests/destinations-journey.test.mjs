import assert from "node:assert/strict";
import test from "node:test";
import vm from "node:vm";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import * as routes from "../src/public/siteMap.js";
import { inventoryCardImage } from "../src/public/inventoryMedia.js";

const { JSDOM } = createRequire(new URL("../scripts/package.json",import.meta.url))("jsdom");
const read = path => readFile(new URL("../"+path,import.meta.url),"utf8");
const base = "skandi-embeds/";
const book = {checkInDate:"2099-08-10",checkOutDate:"2099-08-13",adults:2,rooms:1,childAges:[0,7]};
const listPath="/destinations/explore/hotel-list?country=sweden&city=stockholm&view=hotels";
const guidePath="/destinations/explore?country=sweden&city=stockholm";
const property=(i,details={})=>({id:"h"+i,entityType:"HOTEL",name:"Stay "+i,parentEntityId:"sto",details});
const place={id:"sto",name:"Stockholm",entityType:"CITY",parentEntityId:"se",details:{latitude:59,longitude:18}};
const country={id:"se",entityType:"COUNTRY",name:"Sweden",details:{}};
const records=[country,place,property(1),property(2,{duffelAccommodationId:"acc_123",latitude:59.1,longitude:18.1})];
async function runtime(extra={}){
  const ctx=vm.createContext({...routes,inventoryCardImage,URL,URLSearchParams,setTimeout,clearTimeout,...extra});
  for(const module of ["destinationContent","destinationFlowBridge"]){
    const code=await read("src/public/"+module+".js");
    vm.runInContext(code.replace(/^import .+;$/gm,"").replace(/^export /gm,""),ctx);
  }
  return ctx;
}
async function frame(t,slug="hotel-list"){
  const file=base+slug+"/skandi-"+slug;
  const dom=new JSDOM(await read(file+".html"),{url:"https://viewer.example/",runScripts:"outside-only"});
  const w=dom.window,doc=w.document,messages=[];
  t.after(()=>w.close());
  w.matchMedia=()=>({matches:false,addEventListener(){}});
  w.postMessage=m=>messages.push(m);
  w.HTMLElement.prototype.scrollIntoView=()=>{};
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
  w.HTMLDialogElement.prototype.close=function(){this.open=false};
  w.eval(await read(base+"shared/skandi-journey.js"));
  w.eval(await read(base+"shared/skandi-location-map.js"));
  if(slug==="destinations")w.eval(await read(file+"-fallback.js"));
  w.eval(await read(file+".js"));
  if(slug==="hotel-list")w.eval(await read(base+"hotel-list/skandi-room-detail.js"));
  const deliver=(type,page,requestId=messages.findLast(m=>["COUNTRY_READY","HOTEL_SEARCH_READY"].includes(m.type))?.requestId)=>{
    w.dispatchEvent(new w.MessageEvent("message",{source:w,data:{source:"SKANDI_WIX_PARENT",type,requestId,payload:{page}}}));
  };
  return {w,doc,messages,deliver,get:id=>doc.getElementById(id)};
}

test("a single guide hides filters and compare, keeps scoped search separate and uses only hotel pictures",async t=>{
  const {doc,deliver,get}=await frame(t);
  const image="https://media.example/stay.jpg";
  deliver("HOTEL_SEARCH_PAGE_RESULT",{slug:"city",name:"Stockholm",destinationName:"Stockholm",scopeSearchAvailable:true,
    previewHotels:[{...property(1),path:listPath+"&hotelId=h1",image,photos:[image,"javascript:alert(1)"]}],heroImage:image});
  assert.equal(get("hotelVisual").hidden,true);
  assert.equal(get("stayFilterDrawer").hidden,true);
  assert.equal(get("hotelBooking").open,false);
  assert.equal(get("hotelBooking").hidden,false);
  assert.equal(get("hotelProperty").value,"");
  assert.equal(doc.querySelectorAll("[data-compare]").length,0);
  assert.equal(doc.querySelectorAll("#hotelCards img").length,1);
  assert.equal(get("stayViews").hidden,true);
  deliver("DESTINATION_ROUTE_CHANGED");
  deliver("HOTEL_DETAIL_DATA",{...property(1),alternatives:[{path:listPath,name:"Stockholm",searchOnly:true}]});
  assert.equal(get("hotelBooking").hidden,true);
  assert.equal(get("hotelAvailabilityLink").hidden,true);
  assert.equal(get("hotelAlternative").firstChild.dataset.path,listPath);
  assert.match(get("hotelAlternative").textContent,/Search stays in Stockholm/);
});

test("filtering updates real map points, resets empty matches and caps comparisons",async t=>{
  const {w,doc,deliver,get}=await frame(t);
  const hotels=Array.from({length:4},(_,i)=>({...property(i),path:listPath+"&hotelId=h"+i,latitude:i===0?null:59+i,
    longitude:18,facilities:i===0?["Pool"]:["Gym"],classification:4}));
  deliver("HOTEL_SEARCH_PAGE_RESULT",{slug:"city",previewHotels:hotels});
  assert.equal(doc.querySelector("[data-facet=classification]"),null);
  assert.match(get("hotelFacets").textContent,/Pool \(1\)/);
  doc.querySelector("button[data-layout=map]").click();
  assert.equal(get("stayMap").querySelectorAll(".sj-location-item").length,3);
  doc.querySelector("input[value=Pool]").click();
  assert.equal(get("stayMap").hidden,true);
  get("hotelFilter").value="absent";
  get("hotelFilter").dispatchEvent(new w.Event("input"));
  assert.equal(get("stayReset").hidden,false);
  get("stayReset").click();
  for(let i=0;i<3;i++)doc.querySelectorAll("[data-compare]")[i].click();
  assert.equal(doc.querySelectorAll("[data-compare]")[3].disabled,true);
  get("hotelClearComparison").click();
  assert.equal(get("hotelComparison").hidden,true);
  doc.querySelector(".stay-pin").click();
  assert.deepEqual([...w.SKANDI_JOURNEY.ids("pins")],["h0"]);
  doc.querySelector(".stay-pin").click();
  assert.equal(w.SKANDI_JOURNEY.ids("pins").length,0);
});

test("photo mosaic, keyboard gallery, room comparison, draft and mapped handoff use the current property",async t=>{
  const {w,doc,messages,deliver,get}=await frame(t);
  const images=Array.from({length:5},(_,i)=>"https://media.example/property-"+i+".jpg");
  const rooms=[{name:"Double",capacity:2},{name:"Suite",capacity:3},{name:"Family",capacity:4},{name:"Twin"}];
  deliver("HOTEL_DETAIL_DATA",{...property(2),bookable:true,gallery:[...images,images[0]],galleryMedia:[{url:images[4],caption:"Dining",role:"DINING"}],
    rooms,searchCriteria:book,policies:{checkIn:"15:00"},poolBeach:"Pool",food:"Breakfast"});
  await new Promise(resolve=>w.setTimeout(resolve,0));
  assert.equal(get("hotelHeroGallery").children.length,4);
  get("hotelPhotosLink").click();
  get("stayPhotos").dispatchEvent(new w.KeyboardEvent("keydown",{key:"ArrowLeft"}));
  assert.equal(get("stayCaption").textContent,"Dining");
  get("stayClose").click();
  assert.ok(get("hotelDetail").querySelector('[data-panel="facilities"]').textContent.includes("Pool"));
  assert.equal(doc.querySelector(".hs-room-card img"),null);
  assert.doesNotMatch(get("hotelDetail").textContent,/photo unavailable/i);
  const choices=doc.querySelectorAll("[data-room]");
  for(const input of [...choices].slice(0,3))input.click();
  assert.equal(choices[3].disabled,true);
  assert.equal(get("roomDifferences").querySelectorAll(".is-different").length,1);
  get("stayAsk").click();
  assert.equal(messages.at(-1).type,"DESTINATION_OPEN_ALEXANDRA");
  assert.match(messages.at(-1).payload.suggestion,/Double \/ Suite \/ Family/);
  assert.equal(messages.length,2);
  get("hotelBookingForm").requestSubmit();
  get("hotelBookingForm").requestSubmit();
  assert.equal(messages.filter(m=>m.type==="HOTEL_SEARCH_RUN").length,1);
  assert.equal(messages.at(-1).payload.hotelId,"h2");
  assert.deepEqual([...messages.at(-1).payload.search.childAges],[0,7]);
});

test("country guide favors the name, skips missing measurements and can jump straight to a city",async t=>{
  const {deliver,get,doc}=await frame(t,"country");
  deliver("COUNTRY_PAGE_RESULT",{...country,slug:"sweden",level:"country",hero:{title:"An editorial title"},hotelCount:0,
    directPlaces:[{name:place.name,path:guidePath}],info:[{title:"Practical information",summary:"Guide"}],
    climate:[{month:2,temperature:0,rain:0},{month:3,temperature:null},{month:4,rain:15}]});
  assert.equal(get("heroTitle").textContent,"Sweden");
  assert.equal(get("hotelBtn").hidden,true);
  assert.equal(get("cityShortcuts").firstChild.dataset.nav,guidePath);
  assert.equal(get("climate").children.length,2);
  get("climate").firstChild.click();
  assert.match(get("climateDetails").textContent,/0 °C/);
  assert.equal(doc.querySelector("#infoGrid details").open,false);
});

test("the atlas Discover view joins saved IDs with current rows and only offers published months",async t=>{
  const {w,get}=await frame(t,"destinations");
  w.document.dispatchEvent(new w.Event("DOMContentLoaded"));
  w.loadMapData({destinations:[],inventoryHierarchy:[
    {...country,type:"COUNTRY",path:"/destinations/explore?country=sweden",months:[{month:1,temperature:0}]},
    {...place,type:"CITY",parentId:"se",path:guidePath}]});
  get("atlasDiscoverTab").click();
  assert.equal(get("discoverMonth").options.length,2);
  get("discoverMonth").value="1";
  get("discoverMonth").dispatchEvent(new w.Event("input"));
  assert.match(get("discoverResults").textContent,/0 °C/);
  get("discoverResults").querySelector("[aria-pressed]").click();
  get("discoverInterest").value="Saved";
  get("discoverInterest").dispatchEvent(new w.Event("input"));
  assert.equal(get("discoverResults").querySelectorAll("article").length,1);
  get("atlasReturn").click();
  assert.equal(get("atlasDiscover").hidden,true);
});

test("the actual Wix bridge rejects unmapped requests and hands mapped party details to the booking search once",async()=>{
  let receive;
  const sent=[],paths=[],calls=[];
  const ctx=await runtime({wixLocation:{query:{country:"sweden",city:"stockholm",view:"hotels"},to:path=>paths.push(path),onChange(){}},
    getDestinationFlowCatalog:async()=>({ok:true,records}),startBookingSearch:(search,from)=>{calls.push({search,from});return "/booking?search=fixture";}});
  const component={id:"hotelsEmbed",onMessage:fn=>receive=fn,postMessage:message=>sent.push(message)};
  const source="SKANDI_AREA_HOTEL_SEARCH";
  ctx.bindDestinationFlow(()=>component,"hotels",{embedId:"#hotelsEmbed",sources:[source]});
  const send=(type,hotelId)=>receive({data:{type,source,requestId:type+hotelId,payload:{hotelId,search:book}}});
  await send("HOTEL_SEARCH_READY","");
  await send("HOTEL_SEARCH_RUN","h1");
  assert.equal(sent.at(-1).payload.code,"HOTEL_MAPPING_REQUIRED");
  assert.equal(calls.length,0);
  await send("HOTEL_SEARCH_RUN","h2");
  assert.equal(calls.length,1);
  assert.equal(calls[0].from,"DESTINATIONS");
  assert.equal(calls[0].search.accommodationId,"acc_123");
  assert.deepEqual([...calls[0].search.infantAges],[0]);
  assert.deepEqual([...calls[0].search.childAges],[7]);
  assert.deepEqual(paths,["/booking?search=fixture"]);
});

test("Alexandra accepts only registered destination hosts and preserves a previous draft",async()=>{
  const storage=new Map(),paths=[];
  const ctx=vm.createContext({...routes,URL,URLSearchParams,setTimeout,clearTimeout,
    session:{getItem:key=>storage.get(key),setItem:(key,val)=>storage.set(key,val),removeItem:key=>storage.delete(key)},
    currentMember:{getMember:async()=>null}});
  const code=await read("src/public/alexandraGlobalBridge.js");
  vm.runInContext(code.replace(/^import [^;]+;/gm,"").replace(/^export /gm,""),ctx);
  const bridge=ctx.bindAlexandraGlobal({enabled:()=>true,settings:()=>({language:"EN"}),navigate:path=>paths.push(path),
    wixSelector:()=>null,initialPath:routes.APP_ROUTES.hotelList});
  const send=(id,suggestion)=>bridge.handlePageChatMessage({id},{
    type:"DESTINATION_OPEN_ALEXANDRA",source:"SKANDI_SUPPORT_CHAT",payload:{suggestion}});
  assert.equal(await send("exploreEmbed","wrong host"),false);
  assert.equal(await send("hotelsEmbed","Compare rooms"),true);
  assert.deepEqual(paths,[routes.SITE_MAP.support]);
  bridge.onRouteChange(routes.APP_ROUTES.country);
  assert.equal(await send("exploreEmbed","Another place"),true);
  const saved=[...storage.values()].find(item=>item.includes("Compare rooms"));
  assert.ok(saved);
  assert.equal(saved.includes("Another place"),false);
  bridge.onRouteChange(routes.SITE_MAP.home);
  assert.equal(await send("hotelsEmbed","wrong page"),false);
});
