import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';
const source=await fs.readFile(new URL('../skandi-embeds/destinations/skandi-destinations.js',import.meta.url),'utf8');
const segment=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b));
test('atlas camera bounds follow the short antimeridian arc and use scoped zoom',()=>{
 const points=[[179,10],[-179,12],[-178,11]];
 const state={atlasShapes:new Map(),model:{inventoryHierarchy:[]}};
 const ctx=vm.createContext({state,validCoordinate:(lat,lng)=>Number.isFinite(lat)&&Number.isFinite(lng)&&Math.abs(lat)<=90&&Math.abs(lng)<=180,discoveryPosition:r=>r.position||null,validBoundary:g=>g||null,atlasUnder:(r,scope)=>r.parentId===scope.id});
 vm.runInContext(segment('function atlasBounds(','function fitDiscovery('),ctx);
 const bounds=ctx.atlasBounds(points,[179,10]);assert.equal(bounds[1][0]-bounds[0][0],3);
 assert.equal(bounds[0][0],179);assert.equal(bounds[1][0],182);
 const city=ctx.atlasCameraTarget({id:'city',type:'CITY',position:[18,59]});assert.equal(city.zoom,9);assert.deepEqual(Array.from(city.center),[18,59]);
 const area=ctx.atlasCameraTarget({id:'area',type:'AREA',position:[18.1,59.2]});assert.equal(area.zoom,11);
 state.model.inventoryHierarchy=[{id:'h',parentId:'region',position:[18,59]}];
 const region=ctx.atlasCameraTarget({id:'region',type:'REGION'});assert.deepEqual(Array.from(region.center),[18,59]);
 assert.equal(ctx.atlasCameraTarget({id:'missing',type:'AREA'}),null);
});
test('fitAtlasBounds sets absolute viewport padding once, not cumulatively',()=>{
 const calls=[],padding={top:20,bottom:20,left:340,right:20};
 const map={padding:{top:0,bottom:0,left:200,right:0},getPadding(){return this.padding},setPadding(p){this.padding=p;calls.push('padding')},fitBounds(b,o){calls.push(o)}};
 const ctx=vm.createContext({state:{map}});vm.runInContext(segment('function fitAtlasBounds(','function atlasBounds('),ctx);
 ctx.fitAtlasBounds([[10,50],[20,60]],padding,5,750);ctx.fitAtlasBounds([[10,50],[20,60]],padding,5,750);
 assert.equal(calls.filter(x=>x==='padding').length,1);assert.equal(calls[1].padding,0);assert.equal(calls[2].padding,0);
});
test('viewport padding leaves usable space and accounts for measured overlay edges',()=>{
 const rect=(left,top,right,bottom)=>({left,top,right,bottom,width:right-left,height:bottom-top});
 let mobile=false;let toolbar=rect(20,20,350,500);
 const el={networkHero:{clientWidth:1000,clientHeight:700,getBoundingClientRect:()=>rect(0,0,1000,700)},modeRail:{closest:()=>({getBoundingClientRect:()=>toolbar})},detailPanel:{getBoundingClientRect:()=>rect(700,20,980,680)},mobileSheet:{getBoundingClientRect:()=>rect(8,470,392,700)}};
 const ctx=vm.createContext({el,IS_MOBILE:()=>mobile});vm.runInContext(segment('function panelPadding(','function fitBoundsFor('),ctx);
 assert.equal(ctx.panelPadding().left,366);assert.equal(ctx.panelPadding(true).right,316);
 mobile=true;el.networkHero.clientWidth=400;el.networkHero.getBoundingClientRect=()=>rect(0,0,400,700);toolbar=rect(8,8,392,285);
 const p=ctx.panelPadding(true);assert.ok(p.top>200);assert.ok(p.bottom>180);assert.ok(p.top+p.bottom<=521);
});
