import assert from "node:assert/strict";
import { test } from "node:test";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";

const require=createRequire(new URL("../scripts/package.json",import.meta.url));
const {parse}=require("acorn");
const read=p=>readFile(new URL("../"+p,import.meta.url),"utf8");
const inventory="altea-embeds/inventory-control/",media="riaintra-embeds/media-control/",core="src/backend/SKANDI_CORE/";
const [ui,backend,settings,assets,studio,book]=await Promise.all([
  inventory+"skandi-inventory-control.js",core+"inventory.js",core+"walkaroundSettings.js",
  core+"assets.js",media+"skandi-asset-studio.js",inventory+"skandi-walkaround-workbook.js"
].map(read));
function declarations(source,names,globals={}){
  const declarations=parse(source,{ecmaVersion:"latest",sourceType:"module"}).body.map(n=>n.declaration||n)
    .filter(n=>names.includes(n.id?.name||n.declarations?.[0].id?.name));
  assert.equal(declarations.length,names.length);
  return vm.runInNewContext(declarations.map(n=>source.slice(n.start,n.end)).join("\n")+"\n({"+names.join(",")+"})",globals);
}
const window={};
vm.runInNewContext(studio+"\n"+book,{window});
const {SkandiAssetStudio:images,SkandiWalkBook:walk}=window;
const image=(name="a.jpg")=>({id:randomUUID(),originalName:name,visibility:"PUBLIC",assetType:"IMAGE",publicUrl:"https://example.test/"+name});
test("inventory loads the workspace and workbook viewer before the owner and keeps write integrations disabled",async()=>{
  const html=await read(inventory+"skandi-inventory-control.html");
  for(const file of ["skandi-asset-studio.js","skandi-walkaround-workbook.js"]){
    assert.ok(html.includes(file));
    assert.ok(html.indexOf(file)<html.indexOf("skandi-inventory-control.js"));
  }
  assert.match(html,/skandi-asset-studio\.css/);
  const facade=await read(core+"inventory.web.js");
  assert.doesNotMatch(facade+ui,/INVENTORY_V9_IMPORT_WALKAROUND/);
  assert.match(facade,/assetStudioCore\(\{operation:"usage",ids:input.ids\}\)/);
});
test("public image boundary, metadata discovery, similar files and rights dates",()=>{
  const a=image(),b=image();
  assert.ok(images.image(a));
  assert.ok(!images.image({...a,visibility:"PRIVATE"}));
  assert.ok(!images.image({...a,assetType:"VIDEO"}));
  assert.match(images.searchable({...a,relatedInventory:[{name:"Åland"}]}),/aland/);
  a.studio={visual:"0000000000000000",rights:"Cleared",expiry:"2026-05-11"};
  b.studio={visual:"0000000000000001"};
  assert.ok(images.similar(a,b));
  b.studio.visual="ffffffffffffffff";assert.ok(!images.similar(a,b));
  assert.equal(images.review(a,new Date("2026-05-12")),"Expired");
  assert.equal(images.review(a,new Date("2026-05-11")),"Expires soon");
  assert.equal(images.review(a,new Date("2026-01-01")),"Cleared");
  assert.equal(images.review(b),"Unverified");
  assert.equal(images.suggest({name:"hotel-room-1.png"},[]).category,"ROOM");
});
test("private preference writes bind the current actor and revision, and refuse incomplete usage scans",async()=>{
  const owner=randomUUID(),revision=randomUUID(),id=randomUUID(),calls=[];
  const session={loggedIn:true,authorized:true,canManage:true,profile:{id:owner}};
  const handlers=vm.runInNewContext(assets.replace(/^import\s+[^;]+;\n/gm,"").replace(/^export /gm,"")+
    "\n({assetStudioCore,studioMetadata,validateStudioVersion})",{randomUUID,getStaffPortalSessionCore:async()=>session,
      restRequest:async req=>{
        calls.push(req);
        if(req.method==="PATCH")return req.query.revision==="eq."+revision?[req.body]:[];
        if(req.table==="platform_asset_usages")return Array(1000).fill({asset_id:id});
        return [{id},{id:randomUUID()}];
      }});
  const saved=await handlers.assetStudioCore({operation:"save",owner_id:randomUUID(),revision,favorites:[id,id,"bad"]});
  assert.equal(calls[0].body.owner_id,owner);
  assert.equal(calls[0].query.owner_id,"eq."+owner);
  assert.deepEqual([...saved.preferences.favorites],[id]);
  await assert.rejects(handlers.assetStudioCore({operation:"save",revision:randomUUID()}),/RELOAD/);
  assert.throws(()=>handlers.studioMetadata({expiry:"2026-02-30"}),/DATE/);
  await assert.rejects(handlers.validateStudioVersion(id,{previous:id},session),/VERSION/);
  await assert.rejects(handlers.validateStudioVersion(id,{rights:"Cleared"},session),/EVIDENCE/);
  const use=await handlers.assetStudioCore({operation:"usage",ids:[id]});
  assert.deepEqual([...use.checked],[id]);
  session.canManage=false;
  await assert.rejects(handlers.assetStudioCore({operation:"usage",ids:[id]}),/DENIED/);
  session.loggedIn=false;
  await assert.rejects(handlers.assetStudioCore({operation:"load"}),/AUTH/);
});
test("replacement preview excludes provider rows, originals, artwork and URL-only references",()=>{
  const {replaceableImage,placementBox}=declarations(ui,["replacementMatches","replaceableImage","isManualMedia","isSupplierMedia","isReferenceMediaDefault","placementBox"],{text:v=>String(v??"")});
  const a=image(),m={role:"CARD",assetId:a.id,mediaType:"IMAGE",url:a.publicUrl,payload:{}};
  assert.ok(replaceableImage(m,a));
  for(const change of [{sourceKind:"LEGACY_PROJECTION_BACKFILL"},{source:"DUFFEL"},{assetId:null},{active:false},{role:"FIDS_LOGO"},{payload:{originalAssetId:a.id}}])
    assert.ok(!replaceableImage({...m,...change},a));
  const crop=placementBox(1200,800,1,{zoom:2,x:100,y:0});
  assert.equal(crop.w,400);assert.equal(crop.left,800);assert.equal(crop.top,0);
});
function fixture(){
  return {Aircraft:[],Scenes:[["S1",10,"X","Start","Start","", "S2","","Yes",0,"","a.jpg"],
    ["S2",20,"Y","End","End","","","S1","Yes",0,"","b.jpg"]],
    "Cabin views":[["V1",30,"Z","Cabin","Photo","J","No","Yes","Seat","","","c.jpg"]],
    Points:[["P1","S1","X","Yes",10,"","Next",10,20,"V1","Walk forward",50,50,1,600,"","","","move"],
      ["P2","V1","Z","Yes",15,"","Screen",50,20,"","","","","","","","","M1","measure"],
      ["P3","S2","Y","No"]],Measurements:[["M1","P2","Yes","Screen diagonal",12,"Inches",null,10,20,70,80,0,null,null,1.4,600,null,null,null,"https://example.test/screen","45100"]]};
}
const cabin={id:randomUUID(),cabinCode:"J"};
const lib=[image(),image("b.jpg"),image("c.jpg")];
test("workbook staging preserves inactive rows as excluded, ambiguity and exact view targets",()=>{
  const plan=walk.plan(fixture(),[...lib,image()],[cabin]);
  assert.equal(plan.rows.length,3);assert.equal(plan.rows[0].count,2);assert.equal(plan.rows[0].asset,null);
  assert.equal(plan.rows[0].points[0].action,"MOVE:VIEW:V1");
  assert.equal(plan.rows[1].points.length,0);
  const moved=walk.reorder(plan.rows,0,1);
  assert.equal(moved[0].record.forward_scene_code,"S1");assert.equal(moved[1].record.back_scene_code,"S2");
  assert.equal(moved[1].points[0].action,"MOVE:VIEW:V1");
  assert.equal(moved[2].record.cabin_id,cabin.id);
  assert.equal(walk.plan(fixture(),lib,[]).issues.length,1);
  const broken=fixture();broken.Points[0][9]="MISSING";assert.throws(()=>walk.plan(broken,lib,[cabin]),/movement/);
  const invalid=fixture();invalid.Points[0][7]=105;assert.throws(()=>walk.plan(invalid,lib,[cabin]),/invalid number/);
  const held=fixture();held.Measurements[0][2]="No";assert.throws(()=>walk.plan(held,lib,[cabin]),/measurement/);
});
test("import maps local keys to new IDs only after validation and makes one atomic write",async()=>{
  const calls=[],aircraftId=randomUUID(),aircraft={id:aircraftId,status:"DRAFT",aircraftCode:"123",airlineCode:"XX"};
  const source=walk.plan(fixture(),lib,[cabin]).rows;
  const input={aircraftId,equipment:"123",operator:"XX",stops:source.map(r=>({...r,assetId:r.asset.id}))};
  const {walkaroundSettings}=declarations(settings,["walkaroundSettings"],{URL});
  const {importWalkaroundCore}=declarations(backend,["array","object","isUuid","upper","clean","now","qeq","nullableNumber","bool","pick","AIRCRAFT_CHILDREN","aircraftChildBody","importWalkaroundCore"],{
    walkaroundSettings,randomUUID,requireInventoryAccess:async opts=>{assert.equal(opts.write,true);return {}},actorId:randomUUID,
    aircraftBundle:async()=>({aircraft,scenes:[],views:[],cabins:[cabin]}),
    select:async(table,q)=>{assert.equal(table,"platform_assets");assert.equal(q.visibility,"eq.PUBLIC");return lib.map(a=>({id:a.id,public_url:a.publicUrl}))},
    rpcRequest:async({functionName,body})=>{assert.equal(functionName,"inventory_import_walkaround");calls.push(body);return {aircraftId,stops:3,points:2}},audit:async()=>true
  });
  const bad=structuredClone(input);bad.stops[2].record.cabin_id=randomUUID();
  await assert.rejects(importWalkaroundCore(bad),/VIEW/);
  aircraft.customerVisible=true;await assert.rejects(importWalkaroundCore(input),/DRAFT/);aircraft.customerVisible=false;
  const tamper=structuredClone(input);tamper.stops[0].points[0].action="MOVE:SCENE:S1";
  await assert.rejects(importWalkaroundCore(tamper),/TARGET/);
  const other=structuredClone(input);other.stops[0].assetId=randomUUID();await assert.rejects(importWalkaroundCore(other),/IMAGE/);
  assert.equal(calls.length,0);
  input.stops[0].record.image_url="https://untrusted.invalid/other";
  await importWalkaroundCore(input);
  assert.equal(calls.length,1);
  const data=calls[0];
  assert.equal(data.p_scenes[0].image_url,lib[0].publicUrl);
  assert.equal(data.p_pins[0].action,"MOVE:VIEW:"+data.p_views[0].id.toUpperCase());
  assert.equal(data.p_points[0].walkaround_settings.unit,"in");
  assert.equal(data.p_points[0].view_id,data.p_views[0].id);
});
test("workspace prioritizes blockers and preserves distinct ownership and lineage",()=>{
  const {inventoryDeskRows}=declarations(ui,["inventoryDeskRows"],{text:v=>String(v??""),CONTROL_CENTER_FILTERS:[["publicationBlockers","Blocked"]]});
  const rows=inventoryDeskRows({session:{profile:{id:"a"}},records:[{id:"1",name:"Place"},{id:"2",entityType:"HOTEL",parentEntityId:"1",contentOwner:"A"}]},
    {issues:{publicationBlockers:[{type:"HOTEL",id:"2"}]}});
  assert.equal(rows[0].record.id,"2");assert.ok(rows[0].mine);assert.deepEqual([...rows[0].lineage],["Place"]);
});

test("folder drops read nested batches, skip non-images and cap the selection",async()=>{
  const file=type=>({isFile:true,file:resolve=>resolve({type})});
  const folder=(...batches)=>({isDirectory:true,createReader:()=>({readEntries:ok=>ok(batches.shift()||[])})});
  const transfer=()=>({items:[{webkitGetAsEntry:()=>folder([file("text/plain")],
    [folder([file("image/png")])],[file("image/jpeg")])}]});
  const batch=await images.droppedImages(transfer(),100);
  assert.deepEqual(Array.from(batch,f=>f.type),["image/png","image/jpeg"]);
  assert.equal((await images.droppedImages(transfer(),1)).length,1);
  assert.equal((await images.droppedImages({files:[{type:"image/png"}]},100)).length,1);
});
test("new inventory placements reject expired or restricted images while retained uses survive",async()=>{
  const {checkPlacementRights}=declarations(backend,["checkPlacementRights"],{now:()=>"2026-12-26T00:00:00Z"});
  for(const studio_metadata of [{rights:"Restricted"},{rights:"Cleared",expiry:"2026-12-25"}]){
    assert.throws(()=>checkPlacementRights({studio_metadata}),/rights/);
    checkPlacementRights({studio_metadata},true);
  }
  checkPlacementRights({studio_metadata:{rights:"Cleared",expiry:"2026-12-26"}});
  checkPlacementRights({});
});
test("migration contract guards empty hidden drafts and allows service execution only",async()=>{
  const sql=await read("supabase/migrations/20261226101500_inventory_import_walkaround.sql");
  assert.match(sql,/security invoker/);
  assert.match(sql,/status='DRAFT' and customer_visible is false[\s\S]*for update/);
  assert.ok(sql.indexOf("Draft is not empty")<sql.indexOf("insert into public."));
  for(const entity of ["views","walk_scenes","hotspots","scene_hotspots"])assert.ok(sql.includes("insert into public.travel_info_aircraft_"+entity));
  assert.match(sql,/revoke all on function [^\n]+ from public,anon,authenticated/);
  assert.match(sql,/grant execute on function [^\n]+ to service_role/);
  const prefs=await read("supabase/migrations/20261226100000_asset_studio.sql");
  assert.match(prefs,/enable row level security/);
  assert.match(prefs,/revoke all on public.platform_asset_preferences from public, anon, authenticated/);
});
