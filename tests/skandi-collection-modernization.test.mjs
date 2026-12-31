import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const stem='skandi-embeds/skandi-collection/skandi-skandi-collection';
const ui=read(stem+'.js'),html=read(stem+'.html'),registry=read('src/public/siteMap.js'),controller=read('src/pages/SKANDI Collection.lo9p5.js');
const core=read('src/backend/SKANDI_CORE/publicContent.js'),inventory=read('src/backend/SKANDI_CORE/inventory.js');
const sample=[{id:'a',tier:'SELECT',catalogType:'SKANDI_COLLECTION',title:'Los Angeles',country:'United States',region:'California',type:'destinations',interests:['City breaks']},{id:'b',tier:'SIGNATURE',catalogType:'SKANDI_COLLECTION',title:'Stockholm',country:'Sweden',region:'Stockholm',type:'hotels',interests:['Design']},{id:'c',tier:'PARTNER',catalogType:'SKANDI_PARTNER',title:'Airline',type:'airlines'},{id:'d',tier:'',catalogType:'SKANDI_COLLECTION',title:'Unassigned',type:'transfers'}];
test('dedicated Collection projection excludes partner airlines and unassigned records, shared projection remains compatible',async()=>{
 const part=core.slice(core.indexOf('export async function getPublicSkandiCollectionCore'),core.indexOf('export async function getPublicAboutPayloadCore')).replace(/^export /gm,'');
 const fn=new Function('upper','select','collectionItem','PUBLISHED','ACTIVE','COLLECTION_TYPES','MAX_PUBLIC_ROWS','PUBLIC_CONTENT_VERSION',part+';return getPublicSkandiCollectionCore;')(v=>String(v).toUpperCase(),async(table,query)=>{assert.equal(table,'inventory_searchable_catalog_v');assert.equal(query.status,'eq.PUBLISHED');assert.equal(query.customer_visible,'eq.true');assert.equal(query.searchable,'eq.true');return sample;},r=>({...r,searchPriority:1}),'eq.PUBLISHED','eq.true','in.(SKANDI_COLLECTION,SKANDI_PARTNER)','1000','test');
 const page=await fn({collectionPage:true,language:'SV'});
 assert.deepEqual(page.items.map(x=>x.id),['a','b']);assert.equal(page.partners.length,0);assert.equal(page.language,'SV');
 const shared=await fn({});assert.equal(shared.items.length,4);assert.equal(shared.partners.length,1);
});
test('explorer filters compose and deduplicate canonical products',()=>{
 const helpers=ui.slice(ui.indexOf('function admit('),ui.indexOf('function filters('));
 const f=new Function('TIERS','arr',helpers+';return {admit,filteredItems};')(['SELECT','SIGNATURE','EXCELSIOR'],v=>Array.isArray(v)?v:[]);
 const admitted=f.admit([...sample,sample[0]]);
 assert.equal(admitted.length,2);
 assert.deepEqual(f.filteredItems(admitted,{tier:'SELECT',country:'United States',region:'California',type:'destinations',interest:'City breaks',query:'angeles'}).map(x=>x.id),['a']);
 assert.equal(f.filteredItems(admitted,{tier:'SELECT',country:'Sweden'}).length,0);
});
test('Collection route uses canonical geography and provider-owned detail pages',()=>{
 const part=controller.slice(controller.indexOf('function routeFor('),controller.indexOf('function project('));
 const fn=new Function('geo','SITE_MAP',part+';return routeFor;')({geographyPath:(r,level)=>level==='hotel'?'/destinations/explore/hotel-list?hotelId='+r.id:'/destinations/explore?city='+r.slug},{tours:'/tours-activities',transfers:'/travel-info?section=transfers',carRental:'/car-rental'});
 assert.equal(fn({routeKey:'destinations'},{slug:'stockholm'}),'/destinations/explore?city=stockholm');
 assert.equal(fn({routeKey:'hotels'},{id:'abc'}),'/destinations/explore/hotel-list?hotelId=abc');
 assert.equal(fn({routeKey:'tours',id:'ticket'}),'/tours-activities?activity=ticket');
 assert.equal(fn({routeKey:'transfers'}),'/travel-info?section=transfers');
 assert.equal(fn({routeKey:'packages'}),'');
});
test('search retains authoritative collection selection and validates passenger/date criteria',()=>{
 const part=controller.slice(controller.indexOf('function searchCriteria('),controller.indexOf('async function searchPackages('));
 const record={id:'a',details:{duffelAccommodationId:'acc_abc'}};
 const list=[{id:'a',tier:'SELECT',type:'hotels',canPlan:true,destinationAirport:'LAX'},{id:'b',tier:'SIGNATURE',type:'destinations',canPlan:false,destinationAirport:'ARN'}];
 const d=v=>/^\d{4}-\d{2}-\d{2}$/.test(String(v))?v:'';
 const whole=(v,min,max)=>Number.isInteger(Number(v))&&Number(v)>=min&&Number(v)<=max?Number(v):null;
 const fn=new Function('items','geo','text','iata','date','whole','arr','lang','currency','object',part+';return searchCriteria;')(list,{byId:()=>record,stayMapping:r=>r.details.duffelAccommodationId,v9BookingSearch:v=>v},String,v=>/^[A-Z]{3}$/.test(v)?v:'',d,whole,v=>Array.isArray(v)?v:[],v=>v,v=>v,v=>v||{});
 const p={selectionId:'a',origin:'JFK',departureDate:'2099-01-03',returnDate:'2099-01-10',adults:2,rooms:1,childAges:[6],language:'SV',currency:'SEK'};
 const result=fn(p);assert.equal(result.accommodationId,'acc_abc');assert.equal(result.collectionLevel,'SELECT');assert.equal(result.destination,'LAX');assert.equal(result.children,1);assert.equal(result.currency,'SEK');
 assert.throws(()=>fn({...p,selectionId:'b'}),/COLLECTION_SELECTION_REQUIRED/);
 assert.throws(()=>fn({...p,childAges:[18]}),/COLLECTION_SEARCH_INVALID/);
 assert.throws(()=>fn({...p,returnDate:'2099-01-02'}),/COLLECTION_SEARCH_INVALID/);
 assert.throws(()=>fn({...p,origin:'LAX'}),/COLLECTION_SEARCH_INVALID/);
});
test('consultation uses real support reference, rejects unconsented requests and fails closed',async()=>{
 const part=controller.slice(controller.indexOf('async function concierge('),controller.indexOf('$w.onReady('));
 let calls=0,returned={ok:true,caseRef:'SK-123'},sent=[];
 const fn=new Function('text','date','whole','upper','items','currency','lang','send','createPublicSupportCase','SITE_MAP','TIERS','let conciergeBusy=false;'+part+';return concierge;')((v,n)=>String(v??'').slice(0,n),v=>v,(v,min,max)=>Number.isInteger(Number(v))&&Number(v)>=min&&Number(v)<=max?Number(v):null,v=>String(v).toUpperCase(),sample,v=>v,v=>v,(...args)=>sent.push(args),async p=>{calls++;assert.equal(p.input.category,'general');assert.equal(p.input.sourcePage,'/skandi-collection');assert.match(p.input.message,/EXCELSIOR/);return returned;},{skandiCollection:'/skandi-collection'},['SELECT','SIGNATURE','EXCELSIOR']);
 const p={name:'Test Customer',email:'test@example.com',destination:'Thailand',travelers:2,budget:5000,method:'VIDEO',tier:'EXCELSIOR',consent:true,currency:'USD',language:'EN'};
 await fn({}, {...p,consent:false},'1');assert.equal(calls,0);assert.equal(sent.at(-1)[1],'COLLECTION_CONCIERGE_ERROR');
 await fn({},p,'2');assert.equal(calls,1);assert.equal(sent.at(-1)[1],'COLLECTION_CONCIERGE_RESULT');assert.equal(sent.at(-1)[2].caseRef,'SK-123');
 returned={ok:true};await fn({},p,'3');assert.equal(sent.at(-1)[1],'COLLECTION_CONCIERGE_ERROR');
});
test('registered media hooks and all UI IDs are complete; use master assets and bounded correlated requests',()=>{
 for(const [,id] of html.matchAll(/data-content-id="([^"]+)"/g)){assert.ok(registry.includes('"'+id+'"'),id);assert.ok(ui.includes('"'+id+'"'),id);}
 for(const [,id] of html.matchAll(/data-media-slot="([^"]+)"/g))assert.ok(registry.includes('"'+id+'"'),id);
 for(const [,id] of ui.matchAll(/\$\("([^"]+)"\)/g))assert.ok(html.includes('id="'+id+'"'),id);
 const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(x=>x[1]);assert.equal(new Set(ids).size,ids.length);
 for(const key of ['collectionWhite','collectionSelectBadge','collectionSignatureBadge','collectionExcelsiorBadgeGold','collection-thumbnail-badge','SKANDI_PRESENTATION_READY','SKANDI_MASTER_CONFIG','CUSTOMER_SETTINGS_STATE','COLLECTION_CONCIERGE_RESULT'])assert.ok(ui.includes(key),key);
 assert.match(controller,/startBookingSearch\(searchCriteria\(payload\),"SKANDI_COLLECTION"\)/);
 assert.match(controller,/source!==SOURCE/);
 assert.match(inventory,/INVENTORY_COLLECTION_TIER_REQUIRED/);assert.match(inventory,/unchangedLegacy/);
 assert.match(inventory,/Excluded from the Collection storefront until reviewed/);
 assert.doesNotThrow(()=>new Function(ui));
});
