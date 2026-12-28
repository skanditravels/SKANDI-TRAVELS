import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
const read=name=>readFile(new URL("../"+name,import.meta.url),"utf8");
const [studio,reader,core,projection,logic]=await Promise.all([
  "altea-embeds/inventory-control/skandi-inventory-control.js",
  "skandi-embeds/travel-info/skandi-travel-info.part-03.js",
  "src/backend/SKANDI_CORE/inventory.js","src/backend/SKANDI_CORE/publicContent.js","src/backend/SKANDI_CORE/walkaroundSettings.js"
].map(read));
const {walkaroundSettings,publicWalkaroundPoint,walkaroundClips}=await import("data:text/javascript;base64,"+Buffer.from(logic).toString("base64"));
const api=vm.createContext({URL,text:v=>String(v??"")});
vm.runInContext(studio.slice(studio.indexOf("function walkaroundPointType"),studio.indexOf("function WalkaroundPointEditor")),api);
const ui=vm.createContext({URL});
vm.runInContext(reader.slice(reader.indexOf("const list="),reader.indexOf("function PanoramaCanvas(")),ui);
const evidence={source:"https://airline.example/aircraft",verifiedOn:"2020-01-01"};
const screen={...api.newWalkaroundSettings("measure",{}),...evidence,ax:6,ay:18,bx:35,by:48,value:16};
const point={id:"pt",x:20,y:32,action:"DETAIL",label:"Entertainment",scene_id:"a",walkaround_settings:screen};
const img="https://media.example/cabin.jpg";
const scenes=["a","b","c"].map(id=>({id,scene_code:id,title:id,aircraft_id:"plane",image_url:img}));
function model(extra={}){return ui.makeWalkaround({walkScenes:scenes,sceneHotspots:[publicWalkaroundPoint(point)],...extra},{id:"plane"},{});}
test("measurement survives authoring and public projection without staff evidence or extra settings",()=>{
  assert.equal(api.walkaroundIssue(point),"");
  const p=publicWalkaroundPoint({...point,walkaround_settings:{...screen,secret:"drop this"}});
  assert.doesNotMatch(JSON.stringify(p),/source|verifiedOn|secret|airline.example/);
  const projected=model().stops[0].points[0];
  assert.equal(projected.kind,"measure");
  assert.equal(ui.measurementLabel(projected.settings),"16″ / 40.6 cm");
  assert.equal(ui.measurementLabel({...screen,value:38}),"38″ / 96.5 cm");
  assert.equal(ui.measurementLabel({...screen,value:19}),"19″ / 48.3 cm");
  const legacy=model({walkScenes:[],sceneHotspots:[],views:[{id:"vv",label:"Old view",aircraft_id:"plane",image_url:img}],hotspots:[{...p,view_id:"vv"}]});
  assert.equal(legacy.stops[0].points[0].kind,"measure");
});
test("a sourced measurement needs no verification step or date",()=>{
  const {verifiedOn,...settings}=screen;
  assert.equal(api.walkaroundIssue({...point,walkaround_settings:settings}),"");
  assert.equal(walkaroundSettings(settings,"DETAIL").source,settings.source);
  assert.equal(walkaroundSettings(settings,"DETAIL").verifiedOn,undefined);
  assert.equal(publicWalkaroundPoint({...point,walkaround_settings:settings}).walkaround_settings.value,screen.value);
});
test("invalid settings fail at write and omit the broken enhancement on read",()=>{
  for(const patch of [{version:2},{source:"http://untrusted.example"},{source:"https://x.example/?token=123"},{verifiedOn:"2030-02-30"},{verifiedOn:"2999-03-01"},{bx:110},{ax:null},{bx:6,by:18},{value:0},{value:NaN},{offset:36},{zoom:4},{duration:-1},{unit:"deg"},{dimension:"guess"}]){
    const s={...screen,...patch};
    assert.throws(()=>walkaroundSettings(s,"DETAIL"));
    assert.equal(publicWalkaroundPoint({...point,walkaround_settings:s}).walkaround_settings,undefined);
  }
  assert.throws(()=>walkaroundSettings(screen,"MOVE:SCENE:B"));
  assert.equal(api.walkaroundPointType({action:"DETAIL"}),"note");
  assert.equal(ui.pointSettings({walkaround_settings:{...screen,ax:-1}}),null);
});
test("guided route terminates at cycles, never adds adjacent or inactive scenes",()=>{
  const chain=scenes.map((s,i)=>({...s,forward_scene_code:i===0?"b":i===1?"a":""}));
  assert.equal(model({walkScenes:chain}).guide.map(s=>s.id).join(","),"A,B");
  chain[1].active=false;
  assert.equal(model({walkScenes:chain}).guide.length,0);
  assert.equal(model().guide.length,0);
  const move={...point,action:"MOVE:SCENE:B",walkaround_settings:api.newWalkaroundSettings("move",{})};
  const visible=model({sceneHotspots:[publicWalkaroundPoint(move)]}).stops[0].points[0];
  assert.equal(visible.title,"b");assert.equal(visible.settings.transition,"walk");
  assert.equal(model({sceneHotspots:[{...move,action:"MOVE:SCENE:UNKNOWN"}]}).stops[0].points.length,0);
});
test("offset guides stay relative at different sizes and keep long measurements visible",()=>{
  const s={...screen,dimension:"pitch",ax:25,ay:80,bx:75,by:80,offset:-30,zoom:3};
  for(const width of [360,1280]){
    const g=ui.measureGeometry(s,width,500);
    assert.equal(g.from[1],250);assert.equal(g.a[1],400);assert.equal(g.to[0],.75*width);
    const camera=ui.measurementCamera(s,{width:1600,height:900},{width,height:width*.5625});
    assert.ok(camera.zoom<2&&camera.zoom>1);assert.equal(camera.x,.5);
  }
  const angle=walkaroundSettings({...screen,unit:"deg",dimension:"recline",value:15,ax:50,ay:50,bx:50,by:10},"DETAIL");
  assert.match(ui.measureGeometry(angle,800,500).arc,/ A200 200 /);
});
test("authoring modes allow only known actions and fixed My Trips handoff",()=>{
  for(const [type,action] of [["move","MOVE:SCENE:B"],["seat","SEAT_ROW"],["trip","DETAIL"],["service","DETAIL"]]){
    const s=api.newWalkaroundSettings(type,{x:20,y:40});
    const result=walkaroundSettings({...s,href:"https://bad.example"},action);
    assert.equal(result.href,undefined);assert.ok(result.mode);
  }
  assert.throws(()=>walkaroundSettings({...api.newWalkaroundSettings("move",{}),transition:"unknown"},"MOVE:SCENE:B"));
  assert.match(core,/walkaroundSettings\(item.walkaround_settings,body.action\)/);
});
test("both public point tables fall back only on an absent optional column",async()=>{
  const calls=[];
  const ctx=vm.createContext({publicWalkaroundPoint,select:async(_table,q)=>{
    calls.push(q.select);if(q.select.includes("walkaround_settings"))throw Object.assign(Error("walkaround_settings missing"),{supabase:{code:"42703"}});
    return [{id:"a"}];
  }});
  vm.runInContext(projection.slice(projection.indexOf("async function selectWalkaroundPoints"),projection.indexOf("export async function getPublicTravelInfoAircraftCore")),ctx);
  assert.equal((await ctx.selectWalkaroundPoints("points",{select:"id"}))[0].id,"a");
  assert.deepEqual(calls,["id,walkaround_settings","id"]);
  ctx.select=async()=>{throw Error("denied")};
  await assert.rejects(ctx.selectWalkaroundPoints("points",{select:"id"}),/denied/);
});

test("the aircraft child writer normalizes both original point shapes and enforces same-aircraft destinations",async()=>{
  const part=(first,last)=>core.slice(core.indexOf(first),core.indexOf(last,core.indexOf(first)));
  const parentId="2581972a-6e32-422a-b245-000000000001",targetId="2581972a-6e32-422a-b245-000000000002";
  const ctx=vm.createContext({walkaroundSettings,select:async(table,q)=>{
    if(q.id==="eq."+parentId)return [{id:parentId,aircraft_id:"aircraft"}];
    assert.equal(q.aircraft_id,"eq.aircraft");
    assert.equal(q.active,"eq.true");
    return [];
  }});
  vm.runInContext(part("const AIRCRAFT_CHILDREN","function numberOrZero")+part("function pick(","async function select(")+part("function aircraftChildBody(","// A saved walkaround node"),ctx);
  for(const [kind,key] of [["hotspot","view_id"],["sceneHotspot","scene_id"]]){
    const row=ctx.aircraftChildBody(kind,{...point,[key]:parentId});
    assert.equal(row.walkaround_settings.ax,6);
    assert.equal(row.walkaround_settings.source,evidence.source);
    await ctx.validateAircraftChildLinks(kind,row);
    await assert.rejects(ctx.validateAircraftChildLinks(kind,row,{id:"existing",[key]:"other"}),/cannot be moved/);
    const link=ctx.aircraftChildBody(kind,{[key]:parentId,action:"MOVE:SCENE:"+targetId,label:"Next",walkaround_settings:api.newWalkaroundSettings("move",{})});
    await assert.rejects(ctx.validateAircraftChildLinks(kind,link),/belonging to this aircraft/);
  }
});

const clipId="54dc165b-3f13-4694-9a92-2a858878fa04";
const clipUrl="https://assets.example/cabin.webm";
const video={...point,description:"Seat controls",walkaround_settings:{mode:"video",version:1,assetId:clipId,url:"https://untrusted.example/override.mp4"}};
test("clips resolve once by active public library ID and never use a supplied URL",async()=>{
  let calls=0;
  const clips=await walkaroundClips([video,video,point],async (table,q)=>{
    calls++;assert.equal(table,"platform_assets");
    assert.equal(q.asset_type,"eq.VIDEO");assert.equal(q.status,"eq.ACTIVE");assert.equal(q.visibility,"eq.PUBLIC");
    assert.equal(q.id,"in.("+clipId+")");
    return [{id:clipId,public_url:clipUrl,mime_type:"video/webm"}];
  });
  assert.equal(calls,1);
  const projected=publicWalkaroundPoint(video,clips);
  assert.deepEqual(projected.walkaround_settings,{version:1,mode:"video",url:clipUrl});
  assert.equal(model({sceneHotspots:[projected]}).stops[0].points[0].kind,"video");
  assert.equal(publicWalkaroundPoint(video,new Map()).walkaround_settings,undefined);
  assert.equal(publicWalkaroundPoint({...video,description:""},clips).walkaround_settings,undefined);
  assert.equal(publicWalkaroundPoint({...video,action:"SEAT_ROW"},clips).walkaround_settings,undefined);
  assert.throws(()=>walkaroundSettings({...video.walkaround_settings,assetId:"bad,id"},"DETAIL"));
  for(const bad of ["javascript:alert(1)","http://example.org/a.mp4",clipUrl+"?token=123","https://a:b@example.org/a.webm","https://example.org/a.html"]){
    const map=await walkaroundClips([video],async()=>[{id:clipId,public_url:bad,mime_type:"video/webm"}]);
    assert.equal(map.size,0);
    assert.equal(ui.pointSettings({walkaround_settings:{...video.walkaround_settings,url:bad}}),null);
  }
  const ctx=vm.createContext({publicWalkaroundPoint,walkaroundClips,select:async table=>{
    if(table==="platform_assets")throw Error("offline");
    return [video];
  }});
  vm.runInContext(projection.slice(projection.indexOf("async function selectWalkaroundPoints"),projection.indexOf("export async function getPublicTravelInfoAircraftCore")),ctx);
  const [fallback]=await ctx.selectWalkaroundPoints("points",{select:"id"});
  assert.equal(fallback.description,video.description);
  assert.equal(fallback.walkaround_settings,undefined);
});

test("video saves require both a passenger alternative and an approved asset for each point table",async()=>{
  const part=(first,last)=>core.slice(core.indexOf(first),core.indexOf(last,core.indexOf(first)));
  let active=false;
  const ctx=vm.createContext({walkaroundSettings,walkaroundClips,select:async table=>{
    if(table==="platform_assets")return active?[{id:clipId,public_url:clipUrl,mime_type:"video/webm"}]:[];
    return [{id:"parent",aircraft_id:"plane"}];
  }});
  vm.runInContext(part("const AIRCRAFT_CHILDREN","function numberOrZero")+part("function pick(","async function select(")+part("function aircraftChildBody(","// A saved walkaround node"),ctx);
  for(const kind of ["sceneHotspot","hotspot"]){
    active=false;
    const draft={...video,view_id:"parent",scene_id:"parent"};
    assert.throws(()=>ctx.aircraftChildBody(kind,{...draft,description:""}),/passenger note/);
    const body=ctx.aircraftChildBody(kind,draft);
    assert.equal(body.walkaround_settings.url,undefined);
    await assert.rejects(ctx.validateAircraftChildLinks(kind,body),/public MP4/);
    active=true;
    await ctx.validateAircraftChildLinks(kind,body);
    assert.equal(body.walkaround_settings.url,clipUrl);
  }
});

test("guide clips require a matching public gallery attachment and a resolved asset",async()=>{
  const source=await read("src/backend/SKANDI_CORE/publicContentInventoryProjection.js");
  const ctx=vm.createContext({inventoryMediaUrl:m=>m.url});
  vm.runInContext(source.replace(/^import .*;$/gm,"").replace(/^export /gm,""),ctx);
  const scene={title:"Entrance",url:img,points:[{mode:"video",x:40,y:70,clipId,title:"Door",description:"Step-free entrance"}]};
  const clip={url:clipUrl,role:"GALLERY",mediaType:"VIDEO",visibility:"PUBLIC"};
  const project=(asset,lookup=new Map([[clipId,clipUrl]]))=>ctx.publicGuideWalk({travelWalk:[scene]},[{url:img,role:"ROOM"},asset],lookup)[0].points;
  assert.equal(project(clip)[0].walkaround_settings.url,clipUrl);
  assert.equal(project(clip,new Map()).length,0);
  for(const patch of [{active:false},{visibility:"PRIVATE"},{customerVisible:false},{role:"LOGO"},{url:clipUrl+"?token=123"}])
    assert.equal(project({...clip,...patch}).length,0);
});

test("route checks flag unreachable views, loops, close pins and missing targets without following reverse links forever",()=>{
  vm.runInContext(studio.slice(studio.indexOf("function inspectWalkaround("),studio.indexOf("function RouteInspector(")),api);
  const stops=scenes.map(record=>({record:{...record},kind:"scene",points:[],ref:"SCENE:"+record.id.toUpperCase()}));
  stops[0].record.forward_scene_code="b";
  stops[1].record.back_scene_code="a";
  stops[0].points=[point,{...point,x:21,action:"MOVE:SCENE:missing",label:"broken"}];
  const report=api.inspectWalkaround(stops,"a");
  assert.equal(report.start.ref,"SCENE:A");
  assert.match(report.nodes[0].warnings.join(" "),/Check destination.*spacing/);
  assert.equal(report.nodes[1].warnings.length,0);
  assert.match(report.nodes[2].warnings[0],/Map access only/);
  stops[1].record.forward_scene_code="a";
  assert.ok(api.inspectWalkaround(stops,"bad").missingStart);
  assert.match(JSON.stringify(api.inspectWalkaround(stops,"a")),/loops/);
  const preview=api.walkaroundPreview({id:"plane",private:"omit"},stops,[]);
  assert.doesNotMatch(JSON.stringify(preview),/verifiedOn|source|omit/);
  assert.equal(model(preview).stops[0].points[0].kind,"measure");
});

test("touch targets retain their anchors and comparisons only use matching dimensions",()=>{
  const points=ui.placePins([0,1,2,3].map(i=>({x:150+i,y:120,point:{title:"Demo"}})),320,440,125);
  assert.equal(points.length,4);
  for(const [i,p] of points.entries()){
    assert.equal(p.ax,150+i);
    assert.ok(p.x>=22&&p.y>=82&&p.y<=293);
    for(const q of points.slice(0,i))assert.ok(Math.hypot(p.x-q.x,p.y-q.y)>=44);
  }
  const tour=model({sceneHotspots:[point,{...point,scene_id:"b",walkaround_settings:{...screen,unit:"cm",value:40.64}},{...point,scene_id:"c",walkaround_settings:{...screen,dimension:"pitch"}}]});
  const [a]=tour.stops;
  const peers=ui.comparablePoints(tour,a,a.points[0]);
  assert.equal(peers.length,1);
  assert.equal(ui.canonicalSize(peers[0].p.settings),ui.canonicalSize(screen));
  for(const transition of ["sit","stand","dayNight","open","close"]){
    const s=walkaroundSettings({...api.newWalkaroundSettings("move",{}),transition},"MOVE:SCENE:B");
    assert.equal(ui.pointSettings({walkaround_settings:s}).transition,transition);
  }
});
