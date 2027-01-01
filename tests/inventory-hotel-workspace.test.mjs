import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import {requiredPublicationFields} from "../src/backend/SKANDI_CORE/inventoryFieldVerification.js";

const {parse}=createRequire(new URL("../scripts/package.json",import.meta.url))("acorn");
const source=readFileSync(new URL("../altea-embeds/inventory-control/skandi-inventory-control.js",import.meta.url),"utf8");
const statements=parse(source,{sourceType:"module",ecmaVersion:"latest"}).body;
const helpers=[
  "GEOGRAPHY","hotelSections","text","getPath","normalizeLocalized","normalizeMedia","mediaWithLibraryAsset",
  "isSupplierMedia","isReferenceMediaDefault","isManualMedia","roomPhotoCandidate","roomMediaLink","roomMediaMatches",
  "roomMediaRows","physicalRoomFor","hotelRoomIndex","hotelSearchKey","hotelTierForDisplay","hotelDirectoryIndex",
  "filterHotelDirectory","hotelFieldGaps","prettyKey","hotelChecks","hotelSection","hotelDisplayPhoto","hotelPhotoSwap",
  "hotelPhotoSelection","hotelPhotoRetry","nuiteePropertyLink","copyHotelPhotos","addNuiteePhoto","registerHotelMedia"
];
const code=helpers.map(name=>{
  const node=statements.find(s=>s.id?.name===name||s.declarations?.some(d=>d.id?.name===name));
  assert.ok(node,"Missing editor helper "+name);
  return source.slice(node.start,node.end);
}).join("\n");
const editor=request=>new Function("request",code+"\nreturn {"+helpers.join(",")+"}")(request);
const ui=editor();
const places=[
  {id:"se",entityType:"COUNTRY",name:"Sverige",code:"SE"},
  {id:"sto",entityType:"CITY",name:"Stockholm",parentEntityId:"se"},
  {id:"area",entityType:"AREA",name:"Norrmalm",parentEntityId:"sto"}
];
const property={entityType:"HOTEL",id:"a",name:"Stjärnan",code:"SE-1",contentOwner:"Erik",
  parentEntityId:"area",status:"PUBLISHED",customerVisible:true,updatedAt:"2027-01-01"};
const index=ui.hotelDirectoryIndex([...places,property,
  {...property,id:"b",name:"A Stjärnan",code:"SE-2",contentOwner:"",status:"REVIEW",updatedAt:"2026-12-01"},
  {...property,id:"c",code:"SE-3",name:"Port",parentEntityId:"missing",customerVisible:false}
],[
  {targetEntityId:"a",catalogType:"SKANDI_COLLECTION",partnerTier:"SELECT",active:false},
  {targetEntityId:"a",catalogType:"SKANDI_COLLECTION",partnerTier:"SIGNATURE",active:true}
]);
const find=options=>ui.filterHotelDirectory(index,options).map(row=>row.record.id);

test("Hotel search uses bootstrap geography, handles accents, and ranks exact names first",()=>{
  assert.equal(index.length,3);
  assert.equal(index[0].location,"Norrmalm · Stockholm · Sverige");
  assert.deepEqual(find({query:"stjarnan"}),["a","b"]);
  assert.deepEqual(find({query:"erik stockholm SE-1"}),["a"]);
  assert.deepEqual(find({query:"stjarnan",order:"RECENT"}),["a","b"]);
  assert.deepEqual(find({country:"se",order:"RECENT"}),["a","b"]);
  assert.deepEqual(index.map(row=>row.record.id),["a","b","c"]);
});

test("Hotel work queues combine with country, status and the active collection",()=>{
  assert.deepEqual(find({tier:"SIGNATURE",country:"se"}),["a"]);
  assert.deepEqual(find({tier:"SELECT"}),[]);
  assert.deepEqual(find({tier:"NONE",status:"REVIEW",work:"OWNER"}),["b"]);
  assert.deepEqual(find({work:"DRAFT"}),["b"]);
  assert.deepEqual(find({work:"HIDDEN"}),["c"]);
  assert.deepEqual(find({work:"LOCATION"}),["c"]);
});

test("Broken and archived geography chains are flagged without blocking directory load",()=>{
  for(const patch of [{parentEntityId:"area"},{active:false},{status:"ARCHIVED"},{parentEntityId:"missing"}]){
    const [row]=ui.hotelDirectoryIndex([property,...places,{...places[1],...patch}],[]);
    assert.equal(row.needsLocation,true);
  }
});

test("The hotel checklist follows the server field groups and accepts structured addresses",()=>{
  const required=requiredPublicationFields("HOTEL");
  const record={...property,details:{address:{street:"Street 1"},checkinTime:"15:00",checkoutTime:"10:00"}};
  assert.deepEqual(ui.hotelFieldGaps(record,required),[]);
  assert.deepEqual(ui.hotelFieldGaps({...record,details:{...record.details,address:{city:"City",line1:" "}}},required),["details.address"]);
  assert.deepEqual(ui.hotelFieldGaps(record,[["details.areaId","parentEntityId"]]),[]);
  const checks=ui.hotelChecks({draft:{record:{...record,id:"new"},catalog:{catalogType:"SKANDI_COLLECTION"}},
    requirements:required,geography:places,directory:index,review:{SV:true,FI:false}});
  assert.ok(!checks.some(c=>c.kind==="Required"));
  for(const path of ["name","code","catalog.partnerTier","details.rooms","details.hotelInventoryMode","media"])
    assert.ok(checks.some(c=>c.path===path),path);
  assert.deepEqual(checks.filter(c=>c.kind==="Before saving").map(c=>c.language),["SV"]);
  const collection=ui.hotelChecks({draft:{record,catalog:{catalogType:"SKANDI_COLLECTION",partnerTier:"SELECT",
    validFrom:"2027-10-01",validTo:"2027-09-01"}},requirements:required,geography:places,directory:index,review:{}});
  assert.equal(collection.find(c=>c.kind==="Before saving").path,"catalog.validTo");
  for(const [path,section] of [["details.checkinTime","MASTER"],["details.channels","CHANNELS"],
    ["details.rooms","ROOMS"],["details.facts","GUEST"],["publication.owner","AUDIT"],["media.0","MEDIA"]])
    assert.equal(ui.hotelSection("",path),section);
});

const asset=key=>({id:"asset-"+key,publicUrl:"https://static.example/"+key+".jpg"});
const photo=(role,key,extra={})=>ui.normalizeMedia({role,assetId:key,url:asset(key).publicUrl,...extra});
test("Room review associates configurations and visible photos only with the right physical rooms",()=>{
  const rows=ui.hotelRoomIndex([{id:"a",name:"Suite",maxGuests:2,nuiteeRoomId:"r1"},{id:"b",name:"Studio",maxGuests:0}],
    [{physId:"a",name:"Sea view"}],[photo("ROOM","one",{payload:{roomLink:"a",physicalRoom:true}}),
      photo("ROOM","two",{payload:{roomLink:"b"},visibility:"PRIVATE"}),photo("CARD","card")]);
  assert.match(rows[0].search,/r1.*sea view/);
  assert.deepEqual(rows.map(r=>[r.photos,r.occupancy,r.configurations]),[[1,true,1],[0,false,0]]);
});

test("Moving a gallery image preserves storage, crop, attribution, captions and room links",()=>{
  const hero=photo("HERO","a",{credit:"Author",payload:{role:"HERO",crop:{x:1},nuiteePhotoKey:"a"}});
  const gallery=photo("GALLERY","b",{caption:"Pool",storagePath:"b.jpg"});
  const room=photo("ROOM","r",{payload:{roomLink:"room1"}});
  const rows=[hero,gallery,room],before=structuredClone(rows);
  const after=ui.hotelPhotoSwap(rows,1,"HERO");
  assert.deepEqual(after,[{...hero,role:"GALLERY",payload:{...hero.payload,role:"GALLERY"}},{...gallery,role:"HERO"},room]);
  assert.deepEqual(rows,before);
  assert.equal(ui.hotelPhotoSwap(rows,2,"CARD"),rows);
});

test("The photo board protects private, supplier, language-specific and conflicting placements",()=>{
  const gallery=photo("GALLERY","g");
  for(const patch of [{language:"SV"},{active:false},{visibility:"PRIVATE"},{customerVisible:false},
    {payload:{roomLink:"r1"}},{sourceKind:"SUPPLIER"}]){
    const rows=[{...gallery,...patch}];
    assert.equal(ui.hotelPhotoSwap(rows,0,"CARD"),rows);
  }
  for(const occupied of [[photo("CARD","a"),photo("CARD","b")],[photo("CARD","p",{sourceKind:"SUPPLIER"})]]){
    const rows=[gallery,...occupied];
    assert.equal(ui.hotelPhotoSwap(rows,0,"CARD"),rows);
  }
});

const photos=["one","two","three","four"].map((key,i)=>({key,path:"photo:"+i,ticket:key,room:["","","r1","r2"][i]}));
const selected=new Set(["name","room:r1","photo:1"]);
test("Photo presets honor linked rooms and remaining space without touching field choices",()=>{
  const pick=(mode,limit=50)=>[...ui.hotelPhotoSelection(photos,selected,limit,mode)];
  assert.deepEqual(pick("covers"),["name","room:r1","photo:0","photo:2"]);
  assert.deepEqual(pick("all",1),["name","room:r1","photo:0"]);
  assert.deepEqual(pick("all",0),["name","room:r1"]);
  assert.deepEqual(pick("none"),["name","room:r1"]);
  assert.equal(selected.has("photo:1"),true);
});

const hotelId="lp100",links=new Map([["r1","room1"]]);
const makeDraft=()=>({record:{name:"Staff edit",details:{channels:[{provider:"NUITEE",propId:hotelId}],
  rooms:[{id:"room1",nuiteeHotelId:hotelId,nuiteeRoomId:"r1"}]}},catalog:{partnerTier:"SIGNATURE"},media:[]});
const report={pending:[photos[2]],hotelId,links,expires:Date.now()+100000};
test("Partial import retries only failed transfers and never replays the property lookup or staff fields",async()=>{
  const draft=makeDraft(),before=structuredClone(draft),calls=[];
  const client=editor(async (action,{ticket})=>{
    assert.equal(action,"INVENTORY_V9_NUITEE_PHOTO");
    calls.push(ticket);
    if(ticket==="three"&&calls.length===3)throw Error("offline");
    return {key:ticket,asset:asset(ticket)};
  });
  const copy=items=>client.copyHotelPhotos(draft,links,items,{current:false},()=>{});
  const batch=await copy(photos.slice(0,3));
  assert.equal(batch.added,2);
  assert.deepEqual(batch.pending,report.pending);
  const retry=client.hotelPhotoRetry(draft,report);
  assert.equal((await copy(retry.photos)).added,1);
  assert.deepEqual(calls,["one","two","three","three"]);
  assert.equal(draft.media[2].payload.roomLink,"room1");
  assert.deepEqual(draft.record,before.record);
  assert.deepEqual(draft.catalog,before.catalog);
  assert.deepEqual(client.hotelPhotoRetry(draft,report).photos,[]);
  assert.equal(JSON.stringify(draft).includes("ticket"),false);
});

test("Retries reject expired previews, relinked hotels, replaced rooms and full galleries",()=>{
  const draft=makeDraft();
  assert.throws(()=>ui.hotelPhotoRetry(draft,{...report,expires:0}),/expired/);
  assert.throws(()=>ui.hotelPhotoRetry(draft,{...report,hotelId:"lp200"}),/supplier link/);
  draft.record.details.rooms[0].id="new";
  assert.throws(()=>ui.hotelPhotoRetry(draft,report),/room changed/);
  assert.throws(()=>ui.hotelPhotoRetry({...makeDraft(),media:Array(80).fill({})},report),/enough space/);
});

test("Stop retains unprocessed photos, rejects mismatched replies and reuses identical tickets",async()=>{
  const stop={current:false},calls=[];
  const client=editor(async (action,{ticket})=>{
    calls.push(ticket);stop.current=true;
    return {key:"other",asset:asset(ticket)};
  });
  const batch=await client.copyHotelPhotos(makeDraft(),links,[photos[0],photos[0],photos[2]],stop,()=>{});
  assert.deepEqual(calls,["one"]);
  assert.equal(batch.added,0);
  assert.equal(batch.pending.length,3);
});

test("Media registration deduplicates uses, limits parallel calls and counts failed registrations",async()=>{
  let busy=0,maxBusy=0;
  const uses=[];
  const client=editor(async(action,body)=>{
    assert.equal(action,"INVENTORY_ASSET_REGISTER_USAGE");
    assert.equal(body.recordId,"hotel");
    uses.push([body.assetId,body.usageRole]);
    maxBusy=Math.max(maxBusy,++busy);
    await Promise.resolve();
    busy--;
    if(body.assetId==="b")throw Error("failed");
    return {ok:body.assetId!=="c"};
  });
  const failed=await client.registerHotelMedia({record:{id:"hotel"},media:[photo("ROOM","a"),photo("ROOM","a"),
    photo("HERO","a"),{payload:{assetId:"b"},role:"CARD"},photo("GALLERY","c"),{}]});
  assert.equal(failed,2);
  assert.equal(maxBusy,2);
  assert.deepEqual(uses,[["a","ROOM"],["a","HERO"],["b","CARD"],["c","GALLERY"]]);
});
