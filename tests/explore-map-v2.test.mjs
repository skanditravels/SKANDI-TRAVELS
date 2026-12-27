import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';
import * as routes from '../src/public/siteMap.js';
import {inventoryCardImage} from '../src/public/inventoryMedia.js';
const read=p=>fs.readFile(new URL('../'+p,import.meta.url),'utf8');
const strip=s=>s.replace(/^import .+;$/gm,'').replace(/^export /gm,'');
const stem='skandi-embeds/destinations/skandi-destinations';
test('canonical atlas projection keeps legacy network arrays and adds only actual tiers and precise product coordinates',async()=>{
 const rows=[{id:'us',entityType:'COUNTRY',name:'United States',code:'US',details:{latitude:40,longitude:-100}},
 {id:'city',entityType:'CITY',name:'Orlando',parentEntityId:'us',details:{latitude:28,longitude:-81}},
 {id:'hotel',entityType:'HOTEL',name:'Hotel',parentEntityId:'city',details:{latitude:28.1,longitude:-81.1}},
 {id:'car',entityType:'TRANSFER',name:'Car',parentEntityId:'city',details:{}},
 {id:'ticket',entityType:'PARTNER_TICKET',name:'Ticket',parentEntityId:'city',details:{}},
 {id:'tour',entityType:'GUIDED_TOUR',name:'Tour',parentEntityId:'city',details:{latitude:28.3,longitude:-81.3}}];
 const ctx=vm.createContext({...routes,inventoryCardImage,URLSearchParams,callPublicContentRpc:async()=>({destinations:[],hotels:[],airports:[],routes:[]}),getDestinationFlowCatalogCore:async()=>({ok:true,records:rows}),getPublicSkandiCollectionCore:async()=>({ok:true,items:[{id:'city',tier:'SIGNATURE'},{id:'ticket',tier:'SELECT'}]})});
 vm.runInContext(strip(await read('src/public/destinationContent.js')),ctx);vm.runInContext(strip(await read('src/backend/SKANDI_CORE/networkMap.js')),ctx);
 const result=await ctx.getPublicNetworkMapDataCore({language:'SV'});
 assert.equal(result.language,'SV');assert.equal(result.destinations.length,0);assert.equal(result.hotels.length,0);
 assert.equal(result.inventoryHierarchy.find(r=>r.id==='city').tier,'SIGNATURE');assert.equal(result.inventoryHierarchy.find(r=>r.id==='hotel').tier,'');
 assert.equal(result.atlasProducts.find(r=>r.id==='car').path,'/destinations?atlasLayer=transfers&transfer=car');
 assert.equal(result.atlasProducts.find(r=>r.id==='ticket').position,null);assert.match(result.atlasProducts.find(r=>r.id==='ticket').path,/activity=ticket/);assert.equal(result.atlasProducts.find(r=>r.id==='tour').position.latitude,28.3);
});
test('scope layers follow published ancestry, tier is not inherited and routes respect direction and airline together',async()=>{
 const source=await read(stem+'.js'),part=source.slice(source.indexOf('const ATLAS_GEO='),source.indexOf('function atlasButton('));
 const group=source.slice(source.indexOf('function groupRoutes('),source.indexOf('function mapAreaName('));
 const state={mode:'destinations',discoveryCountry:{id:'us',type:'COUNTRY'},collectionFilter:'',atlasOrigin:'',atlasAirline:'',model:{inventoryHierarchy:[{id:'us',type:'COUNTRY'},{id:'city',name:'City',type:'CITY',parentId:'us',path:'/destinations/explore',tier:'SIGNATURE',airportIata:'MCO'},{id:'h',name:'Hotel',type:'HOTEL',parentId:'city',tier:'SELECT'},{id:'foreign',type:'HOTEL',name:'Other',parentId:'se',tier:'SELECT'}],atlasProducts:[{id:'tour',type:'GUIDED_TOUR',name:'Tour',parentId:'city',tier:'SIGNATURE'}],routes:[],airports:[]}};
 const ctx=vm.createContext({state,cleanString:v=>String(v||''),unique:v=>[...new Set(v)],getObject:()=>null});
 vm.runInContext(group+'\n'+part,ctx);
 assert.deepEqual(Array.from(ctx.discoveryRows(),r=>r.id),['city']);
 state.mode='collection';state.collectionFilter='SIGNATURE';assert.equal(ctx.discoveryRows().length,0);
 state.collectionFilter='SELECT';assert.deepEqual(Array.from(ctx.discoveryRows(),r=>r.id),['h']);
 state.mode='experiences';state.collectionFilter='SIGNATURE';assert.deepEqual(Array.from(ctx.discoveryRows(),r=>r.id),['tour']);
 state.model.routes=ctx.groupRoutes([{id:'a',fromId:'ARN',toId:'MCO',airlineIds:['SK'],tags:[],priority:1},{id:'b',fromId:'MCO',toId:'ARN',airlineIds:['DL'],tags:[],priority:1}]);
 state.atlasOrigin='MCO';state.atlasAirline='SK';assert.equal(ctx.atlasRoutes().length,0);state.atlasAirline='DL';assert.equal(ctx.atlasRoutes().length,1);
});
test('Wix bridge validates booking search and preserves share filters without accepting arbitrary dates or airports',async()=>{
 let ready,handler;const messages=[],nav=[],saved=[];const embed={onMessage:fn=>handler=fn,postMessage:m=>messages.push(m)},$w=()=>embed;$w.onReady=fn=>ready=fn;
 const context=vm.createContext({...routes,$w,console,URLSearchParams,session:{getItem:()=>null,setItem(){}},wixLocation:{query:{atlasScope:'city',atlasLayer:'experiences',atlasTier:'SELECT',atlasOrigin:'ARN'},onChange(){},queryParams:{add(){},remove(){}},to:p=>nav.push(p)},getPublicNetworkMapData:async()=>({airports:[{iata:'ARN'},{iata:'MCO'}]}),startBookingSearch:(p,s)=>{saved.push({p,s});return '/booking?step=offer&searchId=verified';}});
 vm.runInContext(strip(await read('src/pages/Our Destinations.wfe5g.js')),context);ready();
 const send=(type,payload)=>handler({data:{source:'SKANDI_PUBLIC_NETWORK_MAP',type,payload}});
 await send('SKANDI_MAP_READY',{language:'SV'});assert.equal(messages.at(-1).payload.sharedScope,'city');assert.equal(messages.at(-1).payload.sharedView.collection,'SELECT');assert.equal(messages.at(-1).payload.sharedView.layer,'experiences');
 context.wixLocation.query={atlasLayer:'transfers',transfer:'car',airport:'ARN'};
 await send('SKANDI_MAP_READY',{language:'SV'});
 const view=messages.at(-1).payload;
 assert.equal(view.mapView.layer,'transfers');
 assert.equal(view.selection.id,undefined);
 assert.equal(view.transferAirport,'ARN');
 assert.equal(view.transferId,'car');
 const p={origin:'ARN',destination:'MCO',departureDate:'2099-01-01',returnDate:'2099-01-10',adults:2,childAges:[8],language:'SV',currency:'SEK'};
 await send('SKANDI_MAP_BOOKING_SEARCH',{...p,destination:'XXX'});assert.equal(saved.length,0);assert.equal(messages.at(-1).type,'SKANDI_MAP_BOOKING_ERROR');
 await send('SKANDI_MAP_BOOKING_SEARCH',{...p,departureDate:'2099-02-30'});assert.equal(saved.length,0);
 await send('SKANDI_MAP_BOOKING_SEARCH',p);assert.equal(saved[0].p.tripType,'flightOnly');assert.equal(saved[0].p.currency,'SEK');assert.equal(saved[0].p.children,1);assert.equal(saved[0].s,'SKANDI_EXPLORE');assert.match(nav[0],/searchId=verified/);
});
test('map controls and planning inputs have unique identifiers and valid script',async()=>{
 const html=await read(stem+'.html'),js=await read(stem+'.js');const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(x=>x[1]);assert.equal(new Set(ids).size,ids.length);
 for(const [,id] of js.matchAll(/document\.getElementById\("([^"]+)"\)/g))assert.ok(ids.includes(id),id);
 assert.match(js,/SKANDI_MAP_BOOKING_SEARCH/);assert.doesNotMatch(js,/navigate\(bookingUrl/);assert.doesNotThrow(()=>new Function(js));
});
