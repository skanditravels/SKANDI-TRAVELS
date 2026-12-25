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
const {walkaroundSettings,publicWalkaroundPoint}=await import("data:text/javascript;base64,"+Buffer.from(logic).toString("base64"));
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
