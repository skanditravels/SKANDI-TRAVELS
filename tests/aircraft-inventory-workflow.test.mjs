import { reconcileAircraftSeats } from '../src/backend/SKANDI_CORE/aircraftSeatConfiguration.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
const source=await fs.readFile(new URL('../src/backend/SKANDI_CORE/inventory.js',import.meta.url),'utf8');
const ui=await fs.readFile(new URL('../altea-embeds/inventory-control/skandi-inventory-control.js',import.meta.url),'utf8');
function extract(name){const start=source.indexOf(`async function ${name}(`);assert.ok(start>=0);const match=source.slice(start+1).search(/\n(?:async function |function |export )/);return match<0?source.slice(start):source.slice(start,start+1+match)}
function links(records){
 const calls=[];const clean=v=>String(v??'').trim(),upper=v=>clean(v).toUpperCase();
 const select=async(table,query)=>{calls.push({table,query});return (records[table]||[]).filter(row=>Object.entries(query).every(([k,v])=>k==='select'||k==='limit'||String(row[k])===v.slice(3)))};
 const context=vm.createContext({clean,upper,select,isUuid:v=>/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(v),qeq:v=>'eq.'+v});vm.runInContext(extract('validateAircraftChildLinks')+'\nthis.validate=validateAircraftChildLinks',context);return {validate:context.validate,calls};
}
test('cabin images cannot point to another aircraft and blank cabin is allowed',async()=>{
 const {validate}=links({travel_info_aircraft:[{id:'a'}],travel_info_aircraft_cabins:[{id:'own',aircraft_id:'a'},{id:'other',aircraft_id:'b'}]});
 await assert.doesNotReject(()=>validate('view',{aircraft_id:'a',cabin_id:'own'}));
 await assert.doesNotReject(()=>validate('view',{aircraft_id:'a',cabin_id:null}));
 await assert.rejects(()=>validate('view',{aircraft_id:'a',cabin_id:'other'}),/belonging to this aircraft/);
});
test('hotspots use the cabin belonging to the selected image aircraft',async()=>{
 const {validate}=links({travel_info_aircraft_views:[{id:'view',aircraft_id:'a'}],travel_info_aircraft_cabins:[{id:'c',aircraft_id:'a',cabin_code:'J'},{id:'x',aircraft_id:'b',cabin_code:'F'}]});
 await assert.doesNotReject(()=>validate('hotspot',{view_id:'view',target_cabin_code:'J'}));
 await assert.rejects(()=>validate('hotspot',{view_id:'view',target_cabin_code:'F'}),/target cabin/);
 await assert.rejects(()=>validate('hotspot',{view_id:'view'}, {id:'h',view_id:'different'}),/cannot be moved/);
});
test('walkthrough links stay within the aircraft and cannot target the same scene',async()=>{
 const {validate}=links({travel_info_aircraft:[{id:'a'}],travel_info_aircraft_walk_scenes:[{id:'s2',aircraft_id:'a',scene_code:'SECOND'},{id:'s3',aircraft_id:'b',scene_code:'OTHER'}]});
 await assert.doesNotReject(()=>validate('scene',{aircraft_id:'a',scene_code:'FIRST',forward_scene_code:'SECOND'}));
 await assert.rejects(()=>validate('scene',{aircraft_id:'a',scene_code:'FIRST',forward_scene_code:'OTHER'}),/belonging to this aircraft/);
 await assert.rejects(()=>validate('scene',{aircraft_id:'a',scene_code:'FIRST',forward_scene_code:'FIRST'}),/itself/);
});
test('aircraft form provides linked selections and a creation path',()=>{
 assert.match(ui,/\+ Add Aircraft/);assert.match(ui,/Operating airline/);assert.match(ui,/cabin_ref:cabins\.map/);assert.match(ui,/scene_ref:stops\.filter/);assert.match(ui,/request\("INVENTORY_V9_SAVE_AIRCRAFT_CHILD",\{kind,item\}\)/);
});
test('movement points target active images on the same aircraft',async()=>{
 const from='00000000-0000-4000-8000-000000000001';
 const view='00000000-0000-4000-8000-000000000002';
 const other='00000000-0000-4000-8000-000000000003';
 const inactive='00000000-0000-4000-8000-000000000004';
 const {validate}=links({
  travel_info_aircraft_walk_scenes:[{id:from,aircraft_id:'a',active:true,image_url:'https://media.example/scene.jpg'}],
  travel_info_aircraft_views:[
   {id:view,aircraft_id:'a',active:true,image_url:'https://media.example/cabin.jpg'},
   {id:other,aircraft_id:'b',active:true,image_url:'https://media.example/other.jpg'},
   {id:inactive,aircraft_id:'a',active:false,image_url:'https://media.example/archived.jpg'}
  ]
 });
 await assert.doesNotReject(()=>validate('sceneHotspot',{scene_id:from,action:'MOVE:VIEW:'+view}));
 await assert.rejects(()=>validate('sceneHotspot',{scene_id:from,action:'MOVE:SCENE:'+from}),/own scene/);
 await assert.rejects(()=>validate('sceneHotspot',{scene_id:from,action:'MOVE:VIEW:'+other}),/this aircraft/);
 await assert.rejects(()=>validate('sceneHotspot',{scene_id:from,action:'MOVE:VIEW:'+inactive}),/active destination/);
 await assert.rejects(()=>validate('sceneHotspot',{scene_id:from,action:'MOVE:'}),/destination scene/);
 await assert.doesNotReject(()=>validate('sceneHotspot',{scene_id:from,action:'MOVE:VIEW:'+inactive,active:false}));
});
test('generated child codes do not collide with existing or inactive items',()=>{
 const start=ui.indexOf('function nextAircraftChildCode('),end=ui.indexOf('\nfunction AircraftStudio(',start);assert.ok(start>=0&&end>start);
 const c=vm.createContext({text:v=>String(v??''),Set});vm.runInContext(ui.slice(start,end)+'\nthis.next=nextAircraftChildCode',c);
 assert.equal(c.next('VIEW',[{view_code:'VIEW_1'},{view_code:'view_2',active:false}],'view_code'),'VIEW_3');
});
test('saving an aircraft uses the selected airline record as the code authority',async()=>{
 const start=source.indexOf('export async function saveAircraftCore('),end=source.indexOf('\nexport async function archiveAircraftCore(',start);assert.ok(start>=0&&end>start);
 const writes=[];const clean=v=>String(v??'').trim(),upper=v=>clean(v).toUpperCase();
 const context=vm.createContext({object:v=>v&&typeof v==='object'&&!Array.isArray(v)?v:{},clean,upper,qeq:v=>'eq.'+v,nullableNumber:v=>v==null||v===''?null:Number(v),bool:(v,d)=>v==null?d:v===true,safeStatus:v=>v||'DRAFT',uniqueStrings:v=>Array.isArray(v)?v:[],normalizeAircraft:v=>v,resolveAircraftAssetFields:async()=>({}),requireInventoryAccess:async()=>({}),audit:async()=>{},select:async(table)=>table==='travel_info_airlines'?[{ID:'thai',iataCode:'TG'}]:[],restRequest:async arg=>{writes.push(arg);return [{...arg.body,id:'aircraft'}]}});
 vm.runInContext(extract('resolveAircraftManufacturer')+'\n'+source.slice(start,end).replace('export async function','async function')+'\nthis.save=saveAircraftCore',context);
 await context.save({aircraft:{airlineId:'thai',airlineCode:'XX',aircraftCode:'359',aircraftName:'A350',configuration:{}}});
 assert.equal(writes.length,1);assert.equal(writes[0].body.airline_id,'thai');assert.equal(writes[0].body.airline_code,'TG');
});

test('seat reconciliation derives a summary only from complete matching cabin counts',()=>{
 const cabins=[{cabin_name:'Business',seat_count:20},{cabin_name:'Economy',seat_count:120},{cabin_name:'Economy',seat_count:10},{cabin_name:'Archived',seat_count:40,active:false}];
 const good=reconcileAircraftSeats({total_seats:150},cabins);
 assert.equal(good.knownSeats,150);assert.equal(good.reconciled,true);
 assert.deepEqual(good.configuration,{Business:20,Economy:130});
 const mismatch=reconcileAircraftSeats({total_seats:151},cabins);
 assert.equal(mismatch.reconciled,false);assert.equal(mismatch.configuration,null);
 const incomplete=reconcileAircraftSeats({total_seats:150},[...cabins,{cabin_name:'Unknown',seat_count:null}]);
 assert.equal(incomplete.missing,1);assert.equal(incomplete.reconciled,false);
 assert.equal(reconcileAircraftSeats({total_seats:null},cabins).configuration,null);
 assert.equal(reconcileAircraftSeats({total_seats:0},[]).configuration,null);
});

test('manufacturer selection uses the canonical ID and name and rejects incompatible references',async()=>{
 const airbus='00000000-0000-4000-8000-000000000101', inactive='00000000-0000-4000-8000-000000000102',road='00000000-0000-4000-8000-000000000103',other='00000000-0000-4000-8000-000000000104';
 const rows=[
  {id:airbus,name:'Airbus',entity_type:'MANUFACTURER',active:true,details:{manufacturerType:'AIRCRAFT'}},
  {id:inactive,name:'Archived Aircraft Maker',entity_type:'MANUFACTURER',active:false,details:{manufacturerType:'AIRCRAFT'}},
  {id:road,name:'Road Maker',entity_type:'MANUFACTURER',active:true,details:{manufacturerType:'ROAD_VEHICLE'}},
  {id:other,name:'Hotel',entity_type:'HOTEL',active:true,details:{}}
 ];
 const ctx=vm.createContext({clean:v=>String(v??'').trim(),isUuid:v=>/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(v),qeq:v=>'eq.'+v,select:async(table,query)=>{assert.equal(table,'inventory_master_entities');return rows.filter(row=>query.id==='eq.'+row.id)}});
 vm.runInContext(extract('resolveAircraftManufacturer')+'\nthis.resolve=resolveAircraftManufacturer',ctx);
 const selected=await ctx.resolve({manufacturerId:airbus,manufacturer:'Spoofed name'},{});
 assert.equal(selected.manufacturer_id,airbus);assert.equal(selected.manufacturer,'Airbus');
 const legacy=await ctx.resolve({manufacturer:'Unknown maker'},{});
 assert.equal(legacy.manufacturer_id,null);assert.equal(legacy.manufacturer,'Unknown maker');
 assert.equal((await ctx.resolve({manufacturer:'old text'},{manufacturer_id:airbus})).manufacturer,'Airbus');
 await assert.rejects(()=>ctx.resolve({manufacturerId:road},{}),/active aircraft manufacturer/);
 await assert.rejects(()=>ctx.resolve({manufacturerId:other},{}),/active aircraft manufacturer/);
 await assert.rejects(()=>ctx.resolve({manufacturerId:inactive},{}),/active aircraft manufacturer/);
 assert.equal((await ctx.resolve({manufacturerId:inactive},{manufacturer_id:inactive})).manufacturer_id,inactive);
 await assert.rejects(()=>ctx.resolve({manufacturerId:'invalid'},{}),/valid aircraft manufacturer/);
});
test('manufacturer UI uses IDs and the database migration retains a protected compatibility name',async()=>{
 const sql=await fs.readFile(new URL('../supabase/migrations/20261207211714_aircraft_manufacturer_reference.sql',import.meta.url),'utf8');
 assert.match(ui,/label="Manufacturer reference"/);
 assert.match(ui,/manufacturerId:id,manufacturer:ref\?\.name/);
 assert.match(source,/manufacturerId:clean\(row\.manufacturer_id/);
 assert.match(sql,/foreign key \(manufacturer_id\) references public\.inventory_master_entities\(id\) on delete restrict/i);
 assert.match(sql,/security invoker/i);
 assert.match(sql,/new\.manufacturer=manufacturer_name/);
 assert.match(sql,/having count\(\*\)=1/);
});
