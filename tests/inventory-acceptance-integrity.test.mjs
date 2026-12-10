import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {inventorySearchPriority} from '../src/backend/SKANDI_CORE/inventoryRanking.js';
import {keepInventorySaleState} from '../src/backend/SKANDI_CORE/inventorySales.js';
import {validateHotelDistributionLinks} from '../src/backend/SKANDI_CORE/hotelRatePlans.js';
const require=createRequire(new URL('../scripts/package.json',import.meta.url));
const {parse}=require('acorn');
async function extract(file,name){
 const code=await fs.readFile(new URL('../src/backend/SKANDI_CORE/'+file,import.meta.url),'utf8');
 const n=parse(code,{ecmaVersion:'latest',sourceType:'module'}).body.map(x=>x.type==='ExportNamedDeclaration'?x.declaration:x).find(x=>x?.type==='FunctionDeclaration'&&x.id.name===name);
 assert.ok(n,name);return code.slice(n.start,n.end);
}
test('IC-08 supplier refresh requires current explicit review before any save',async()=>{
 let writes=0,audits=0;
 const ctx=vm.createContext({requireInventoryAccess:async()=>({}),readInventoryProviderRefresh:async()=>({record:{sourceReference:'supplier'},type:'HOTEL',id:'hotel',merged:{},resource:{}}),providerRefreshReview:()=>({revision:'current'}),saveInventoryBundleCore:async()=>{writes++;return {bundle:{record:{}}}},audit:async()=>{audits++},providerSuggestedFields:()=>({})});
 vm.runInContext(await extract('inventory.js','refreshInventoryProviderResourceCore'),ctx);
 for(const value of [undefined,null,'','stale',123])await assert.rejects(()=>ctx.refreshInventoryProviderResourceCore({expectedReview:value}),/INVENTORY_PROVIDER_REVIEW_CHANGED/);
 assert.equal(writes,0);assert.equal(audits,0);
 await ctx.refreshInventoryProviderResourceCore({expectedReview:'current'});
 assert.equal(writes,1);assert.equal(audits,1);
});
test('IC-06 a removed selected supplier rate never silently changes the room or terms',async()=>{
 let quotes=[];
 const ctx=vm.createContext({arr:v=>Array.isArray(v)?v:[],numberValue:Number,text:(v,max)=>String(v??'').trim().slice(0,max),bookingError:(code,message)=>Object.assign(new Error(message),{code}),fetchDuffelStayRatesCore:async()=>({rates:[{id:'cheap',totalAmount:50},{id:'selected',totalAmount:100}]}),quoteDuffelStayCore:async({rateId})=>{quotes.push(rateId);return {quote:{id:'q'}}}});
 vm.runInContext(await extract('customerBooking.js','quoteStaySearchResult'),ctx);
 await assert.rejects(()=>ctx.quoteStaySearchResult('search','removed'),e=>e.code==='STAY_RATE_REQUIRED');
 assert.deepEqual(quotes,[]);
 await ctx.quoteStaySearchResult('search','selected');await ctx.quoteStaySearchResult('search');
 assert.deepEqual(quotes,['selected','cheap']);
});
const details={rooms:[{id:'room',code:'STD'}],sellingRooms:[{id:'sell',physId:'room'}],channels:[{id:'channel'}],mappings:[{roomId:'sell',channelId:'channel',roomCode:'R1',rateCode:'A'}]};
test('IC-03 duplicate physical, selling, channel and mapping identifiers cannot be introduced',()=>{
 assert.throws(()=>validateHotelDistributionLinks({...details,rooms:[...details.rooms,{id:'other',code:'STD'}]},details),/Physical room identifiers/);
 assert.throws(()=>validateHotelDistributionLinks({...details,sellingRooms:[...details.sellingRooms,{id:'sell',physId:'room'}]},details),/Selling configuration identifiers/);
 assert.throws(()=>validateHotelDistributionLinks({...details,channels:[...details.channels,{id:'channel'}]},details),/Property channel identifiers/);
 assert.throws(()=>validateHotelDistributionLinks({...details,mappings:[...details.mappings,{...details.mappings[0],rateCode:'B'}]},details),/Only one distribution mapping/);
 const legacy={...details,mappings:[...details.mappings,{...details.mappings[0],rateCode:'B'}]};
 assert.doesNotThrow(()=>validateHotelDistributionLinks({...legacy,channels:[...legacy.channels,{id:'other'}]},legacy));
 assert.doesNotThrow(()=>validateHotelDistributionLinks(details,legacy));
});

const array=v=>Array.isArray(v)?v:[];
const object=v=>v&&typeof v==="object"&&!Array.isArray(v)?v:{};
const clean=(v,n)=>String(v??"").trim().slice(0,n);
const upper=(v,n)=>clean(v,n).toUpperCase();
const plain=v=>JSON.parse(JSON.stringify(v));
async function loadInventory(ctx,names){
 vm.runInContext((await Promise.all(names.map(name=>extract('inventory.js',name)))).join('\n'),ctx);
}
test('IC-08 bulk classification dry-run, exact approved target, atomic write and audit',async()=>{
 const snapshot={primary:{entity_type:'HOTEL',status:'PUBLISHED',details:{skandiTier:'SELECT',keep:'original'},operations:{bookingAvailable:true}},catalog:[{id:'entry',target_entity_id:'hotel',catalog_type:'SKANDI_COLLECTION',active:true,partner_tier:'SELECT',search_priority:31,featured:false}]};
 const commits=[];
 const ctx=vm.createContext({array,object,clean,upper,isUuid:x=>['entry','hotel'].includes(x),SELLABLE_TYPES:new Set(['HOTEL']),MASTER_TYPES:new Set(['HOTEL']),createHash,inventorySearchPriority,inventoryBundleRevision:()=>JSON.stringify(snapshot),readInventoryWriteSnapshot:async()=>snapshot,requireInventoryAccess:async()=>({}),actorId:()=>null,inventoryConcurrentEdit:()=>Error('changed'),commitInventoryPlan:async(_session,plan)=>commits.push(plain(plan))});
 await loadInventory(ctx,['readBulkCatalogClassification','previewBulkCatalogClassificationCore','applyBulkCatalogClassificationCore']);
 const input={id:'hotel',entityType:'HOTEL',tier:'SIGNATURE'};
 const p=await ctx.previewBulkCatalogClassificationCore(input);
 assert.equal(p.before.tier,'SELECT');assert.equal(p.after.searchPriority,21);assert.equal(commits.length,0);
 await assert.rejects(()=>ctx.applyBulkCatalogClassificationCore({...input,revision:p.revision}),/changed/);
 await assert.rejects(()=>ctx.applyBulkCatalogClassificationCore({...input,tier:'EXCELSIOR',approved:true,revision:p.revision}),/changed/);
 snapshot.primary.details.keep='changed';
 await assert.rejects(()=>ctx.applyBulkCatalogClassificationCore({...input,approved:true,revision:p.revision}),/changed/);
 assert.equal(commits.length,0);
 const refreshed=await ctx.previewBulkCatalogClassificationCore(input);
 await ctx.applyBulkCatalogClassificationCore({...input,approved:true,revision:refreshed.revision});
 assert.equal(commits.length,1);
 assert.deepEqual(commits[0].body,{entity_type:'HOTEL',details:{skandiTier:'SIGNATURE',keep:'changed'},updated_by_agent_user_id:null});
 assert.equal(commits[0].changes[0].body.partner_tier,'SIGNATURE');
 assert.equal(commits[0].payload.fieldChanges.length,3);
 snapshot.catalog.push({...snapshot.catalog[0],id:'other'});
 await assert.rejects(()=>ctx.previewBulkCatalogClassificationCore(input),/REVIEW_REQUIRED/);
});
test('IC-03 terminal airline dependencies use typed references and traverse incoming links',async()=>{
 const ctx=vm.createContext({array,object,clean});
 await loadInventory(ctx,['inventoryImpactGraph']);
 const rows=[{id:'airline',entity_type:'AIRLINE'},{id:'airport',entity_type:'AIRPORT',details:{terminalAirlineAssignments:[{terminalCode:'C',airlineIds:['airline','hotel','missing']}]}},{id:'hotel',entity_type:'HOTEL',details:{nearestAirportId:'airport'}}];
 const graph=ctx.inventoryImpactGraph(rows,[],'airline');
 assert.deepEqual(Array.from(graph.dependents,r=>r.id),['airport','hotel']);
 assert.equal(graph.dependents[0].kinds[0],'Terminal airline assignment');
 assert.equal(ctx.inventoryImpactGraph(rows,[],'hotel').dependents.length,0);
});
test('IC-08 released ALTEA products require re-review after substantive changes but not reordered draft keys',()=>{
 const rules={prices:[{code:'A',sellingPrice:30}],cancellation:[]};
 const record={entityType:'TRANSFER',source:'SKANDI',sourceReference:'',supplierEntityId:'',parentEntityId:'city',status:'PUBLISHED',active:true,customerVisible:true,alteaVisible:true,details:{airportId:'airport',terminalReference:{airportId:'airport',terminalCode:'C'}},commercial:{currency:'USD',priceBasis:'PER_PERSON_ONE_WAY',ruleDraft:rules},operations:{bookingAvailable:true,ruleDraft:{staffing:{operation:'SKANDI_OWN_BUS'}}}};
 const prior={source:'SKANDI',source_reference:null,supplier_entity_id:null,parent_entity_id:'city',status:'PUBLISHED',active:true,customer_visible:true,details:record.details,commercial:record.commercial,operations:{...record.operations,inventorySalesControlVersion:'ALTEA_V1'}};
 assert.equal(keepInventorySaleState(record,prior).operations.bookingAvailable,true);
 assert.equal(keepInventorySaleState({...record,commercial:{...record.commercial,ruleDraft:{cancellation:[],prices:[{sellingPrice:30,code:'A'}]}}},prior).operations.bookingAvailable,true);
 for(const next of [{...record,commercial:{...record.commercial,ruleDraft:{prices:[{code:'A',sellingPrice:31}]}}},{...record,details:{...record.details,terminalReference:{airportId:'airport',terminalCode:'A'}}},{...record,operations:{...record.operations,ruleDraft:{staffing:{operation:'SKANDI_OWN_BUS',hostRequirement:'REQUIRED'}}}},{...record,customerVisible:false},{...record,alteaVisible:false}]){
  assert.equal(keepInventorySaleState(next,prior).operations.bookingAvailable,false);
 }
});
test('IC-06 saved supplier scope and exact stay criteria are checked before quoting; missing totals are not confirmed',async()=>{
 const checkInDate=new Date(Date.now()+86400000*2).toISOString().slice(0,10),checkOutDate=new Date(Date.now()+86400000*4).toISOString().slice(0,10);
 const guests=[{type:'adult'},{type:'adult'},{type:'child',age:5}];
 const snapshot={primary:{entity_type:'HOTEL',status:'PUBLISHED',details:{channels:[{id:'channel',provider:'DUFFEL',active:true,propId:'acc_test'}]}}};
 const criteria={id:'hotel',bundleRevision:'current',channelId:'channel',checkInDate,checkOutDate,adults:2,childAges:[5]};
 const stay={id:'srr_test',accommodationId:'acc_test',checkInDate,checkOutDate,rooms:1,guests};
 let current={...stay},calls=0,quoteConfirmed=true;
 const ctx=vm.createContext({array,object,clean,upper,isUuid:x=>x==='hotel',requireInventoryAccess:async()=>({}),readInventoryWriteSnapshot:async()=>snapshot,inventoryBundleRevision:()=> 'current',inventoryConcurrentEdit:()=>Error('changed'),now:()=>new Date().toISOString(),
   searchDuffelStaysCore:async()=>({items:[stay]}),fetchDuffelStayRatesCore:async()=>({accommodation:current,rates:[{rateId:'rat_test',roomName:'King',totalAmount:'100.00',totalCurrency:'USD',totalAmountConfirmed:true}]}),
   quoteDuffelStayCore:async()=>{calls++;return {quote:{...stay,id:'quo_test',accommodation:{id:'acc_test'},totalAmount:'100.00',totalCurrency:'USD',totalAmountConfirmed:quoteConfirmed}}}});
 await loadInventory(ctx,['readHotelSupplierAvailability','assertHotelSupplierResult','hotelSupplierRateProjection','getInventoryHotelSupplierRatesCore','getInventoryHotelSupplierQuoteCore']);
 assert.equal((await ctx.getInventoryHotelSupplierRatesCore(criteria)).rates.length,1);
 assert.equal(ctx.hotelSupplierRateProjection({totalAmount:'0.00',totalCurrency:'USD'}).totalAmount,null);
 await assert.rejects(()=>ctx.getInventoryHotelSupplierRatesCore({...criteria,bundleRevision:'old'}),/changed/);
 await assert.rejects(()=>ctx.getInventoryHotelSupplierRatesCore({...criteria,childAges:[18]}),/guest counts/);
 const quoteInput={...criteria,searchResultId:'srr_test',rateId:'rat_test'};
 current={...stay,accommodationId:'acc_other'};
 await assert.rejects(()=>ctx.getInventoryHotelSupplierQuoteCore(quoteInput),/RESULT_MISMATCH/);
 current={...stay,guests:[{type:'adult'}]};
 await assert.rejects(()=>ctx.getInventoryHotelSupplierQuoteCore(quoteInput),/GUESTS_MISMATCH/);
 current=stay;
 await assert.rejects(()=>ctx.getInventoryHotelSupplierQuoteCore({...quoteInput,rateId:'rat_missing'}),/RATE_UNAVAILABLE/);
 assert.equal(calls,0);
 quoteConfirmed=false;
 await assert.rejects(()=>ctx.getInventoryHotelSupplierQuoteCore(quoteInput),/QUOTE_UNCONFIRMED/);
 quoteConfirmed=true;
 const result=await ctx.getInventoryHotelSupplierQuoteCore(quoteInput);
 assert.equal(result.state,'QUOTE_RETURNED');assert.equal(result.mappingVerified,false);assert.equal(result.salesReleased,false);
});
test('IC-05 Travel Info preview is authorized, does not transmit staff bundle, and skips unowned legacy media',async()=>{
 let auth=0,projected;
 const ctx=vm.createContext({array,object,clean,upper,isUuid:x=>x==='hotel',requireInventoryAccess:async()=>{auth++},
   readInventoryWriteSnapshot:async()=>({primary:{entity_type:'HOTEL'},media:[{id:'existing',role:'HERO',url:'https://assets.example/a.jpg'}]}),
   inventoryMediaUrl:r=>r?.url||'',resolveAssetBackedMedia:async()=>({role:'CARD',url:'https://assets.example/approved.jpg'}),
   projectInventoryTravelInfoPreview:(row,language)=>{projected=plain(row);return {language,initialSection:'hotels'}}});
 await loadInventory(ctx,['getInventoryTravelInfoPreviewCore']);
 const draft={record:{id:'hotel',entityType:'HOTEL',name:'Hotel',commercial:{supplierCost:500},operations:{internalNotes:'private'},payload:{secret:'never'}},localizedContent:[],media:[{id:'existing',url:'https://assets.example/a.jpg'},{id:'other',url:'https://assets.example/private.jpg'},{assetId:'approved'}]};
 const result=await ctx.getInventoryTravelInfoPreviewCore({draft,language:'SV'});
 assert.equal(result.payload.language,'SV');assert.equal(auth,1);
 assert.equal(projected.commercial,undefined);assert.equal(projected.operations,undefined);assert.equal(projected.payload,undefined);
 assert.deepEqual(projected.media.map(r=>r.url),['https://assets.example/a.jpg','https://assets.example/approved.jpg']);
 await assert.rejects(()=>ctx.getInventoryTravelInfoPreviewCore({draft:{record:{entityType:'AIRLINE'}}}),/PREVIEW_INPUT_INVALID/);
});
test('IC-05 Travel Info compiled source has isolated parent-only preview protocol',async()=>{
 const source=await fs.readFile(new URL('../skandi-embeds/travel-info/skandi-travel-info.js',import.meta.url),'utf8');
 const editor=await fs.readFile(new URL('../altea-embeds/inventory-control/skandi-inventory-control.js',import.meta.url),'utf8');
 assert.doesNotThrow(()=>parse(source,{ecmaVersion:'latest',sourceType:'script'}));
 assert.doesNotThrow(()=>parse(editor,{ecmaVersion:'latest',sourceType:'module'}));
 assert.ok(source.includes('if(STAFF_PREVIEW)return;'));
 assert.ok(source.includes('event.source!==window.parent'));
 assert.ok(editor.includes('Staff-only Travel Info product guide preview'));
 assert.ok(editor.includes('sandbox="allow-scripts"'));
});
