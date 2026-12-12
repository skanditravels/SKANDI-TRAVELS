import { inventoryDepartureInstant, inventoryCommercialReleaseReadiness, keepInventorySaleState } from '../src/backend/SKANDI_CORE/inventorySales.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import {createHash} from 'node:crypto';
import { inventorySearchPriority, inventoryCatalogTier } from '../src/backend/SKANDI_CORE/inventoryRanking.js';
import {applyFieldVerification, fieldVerificationState} from '../src/backend/SKANDI_CORE/inventoryFieldVerification.js';
import { terminalChoices, publicTerminalAirlines, airportServiceFindings } from '../src/backend/SKANDI_CORE/inventoryTravelGuide.js';
import * as inventoryMedia from '../src/public/inventoryMedia.js';
import { createRequire } from 'node:module';
const require=createRequire(new URL('../scripts/package.json',import.meta.url));
const {parse}=require('acorn');
const code=await fs.readFile(new URL('../src/backend/SKANDI_CORE/inventory.js',import.meta.url),'utf8');
const ast=parse(code,{ecmaVersion:'latest',sourceType:'module'});
function functionCode(name){const n=ast.body.map(x=>x.type==='ExportNamedDeclaration'?x.declaration:x).find(x=>x?.type==='FunctionDeclaration'&&x.id.name===name);assert.ok(n,name);return code.slice(n.start,n.end)}
const clean=(v,max=5000)=>String(v??'').trim().slice(0,max);
const base={...inventoryMedia,inventoryCatalogTier,clean,array:v=>Array.isArray(v)?v:[],upper:(v,max=80)=>clean(v,max).toUpperCase(),object:v=>v&&typeof v==='object'&&!Array.isArray(v)?v:{},JSON,Set,Map,console};

test('localized JSONB entries remain structured when saved',()=>{
 const ctx=vm.createContext({...base});vm.runInContext([functionCode('localizedList'),functionCode('localizedBody'),'this.make=localizedBody'].join('\n'),ctx);
 const record=ctx.make('entity',{highlights:['Central',{label:'Beach',description:'Nearby'}],included:[{name:'Breakfast'}],notIncluded:['Parking']});
 assert.equal(record.highlights[1].label,'Beach');assert.equal(record.included[0].name,'Breakfast');assert.notEqual(record.highlights[1],'[object Object]');
});

test('media cannot be moved from another product or replaced with a raw URL',async()=>{
 const snapshot={media:[{id:'existing',url:'https://example.test/old.jpg'}]};
 const changes=[];
 const ctx=vm.createContext({...base,resolveAssetBackedMedia:async(_id,item)=>({url:item.url})});
 vm.runInContext(functionCode('prepareMasterChildren')+'\nthis.prepare=prepareMasterChildren',ctx);
 await assert.rejects(()=>ctx.prepare({id:'product'},{media:[{id:'other',url:'https://example.test/old.jpg'}]},snapshot,changes),/INVENTORY_MEDIA_RECORD_MISMATCH/);
 await assert.rejects(()=>ctx.prepare({id:'product'},{media:[{id:'existing',url:'https://example.test/new.jpg'}]},snapshot,changes),/INVENTORY_ASSET_LIBRARY_REQUIRED/);
 assert.equal(changes.length,0);
});

test('airline media saves protect supplier rows and only activate approved Asset Library links',async()=>{
  const supplier={role:'LOGO',url:'https://supplier.example/new.svg',payload:{provider:'DUFFEL'}};
  const oldFlat='https://legacy.example/sas-thumbnail.svg';
  const current={media_assets:[supplier],logoIcon:oldFlat};
  const assetId='11111111-1111-4111-8111-111111111111';
  const asset={id:assetId,visibility:'PUBLIC',asset_type:'IMAGE',public_url:'https://library.example/sas.svg'};
  const ctx=vm.createContext({...base,qeq:x=>'eq.'+x,isUuid:x=>x===assetId,select:async()=>[asset],
    nullableNumber:()=>null,MEDIA_ROLES:new Set(['LOGO','THUMBNAIL'])});
  vm.runInContext(functionCode('resolveReferenceMediaRows')+'\nthis.resolve=resolveReferenceMediaRows',ctx);
  const changes=[{...supplier,url:'https://supplier.example/stale.svg'},
    {role:'LOGO',assetId,url:'https://untrusted.example/wrong.svg'}];
  const merged=await ctx.resolve(current,changes);
  assert.equal(merged[0].url,asset.public_url);
  assert.equal(merged[0].sourceKind,'UPLOAD');
  assert.ok(merged.includes(supplier));
  assert.ok(merged.some(row=>row.url===oldFlat&&row.role==='THUMBNAIL'));
  const reset=await ctx.resolve(current,[]);
  assert.ok(reset.includes(supplier));
  await assert.rejects(()=>ctx.resolve(current,[{role:'LOGO',url:'https://untrusted.example/wrong.svg'}]),/INVENTORY_ASSET_LIBRARY_REQUIRED/);
  asset.visibility='PRIVATE';
  await assert.rejects(()=>ctx.resolve(current,changes),/INVENTORY_PUBLIC_ASSET_REQUIRED/);
});

function bundleContext(overrides={}){
 const ctx=vm.createContext({...base,validateInventoryFields:()=>{},validateHotelDistributionLinks:()=>{},validateHotelRatePlans:()=>{},
   validateHierarchyRelations:async()=>{},catalogBody:()=>null,MASTER_TYPES:new Set(['HOTEL']),REFERENCE_TYPES:new Set(),
   requireInventoryAccess:async()=>({}),readInventoryWriteSnapshot:async()=>({}),
   preparePrimary:async()=>({id:'hotel',table:'inventory_master_entities',record:{id:'hotel',status:'PUBLISHED',customerVisible:true},body:{details:{unchanged:'kept'}}}),
   prepareBundleCatalog:()=>null,prepareMasterChildren:async()=>{},prepareBundleRelations:()=>{},actorId:()=>null,actorName:()=>null,
   qeq:x=>'eq.'+x,select:async()=>[],inventoryEditorialChanges:()=>[],inventoryLocalizedChanges:()=>[],normalizeMaster:x=>x,normalizeAirline:x=>x,normalizeAirport:x=>x,randomUUID:()=>'transaction-id',
   ...overrides});
 vm.runInContext(['canonicalCollectionTier','inventoryConcurrentEdit','commitInventoryPlan','validatePackageAncillaryChanges','saveInventoryBundleCore'].map(functionCode).join('\n'),ctx);
 return ctx;
}

test('transaction failures do not issue compensating writes or claim a save',async()=>{
 const calls=[];
 const ctx=bundleContext({
   rpcRequest:async request=>{calls.push(request);throw Object.assign(Error('timeout'),{status:504})},
   getInventoryRecordCore:async()=>assert.fail('Unconfirmed commit must not be reported as success')
 });
 await assert.rejects(()=>ctx.saveInventoryBundleCore({record:{entityType:'HOTEL'}}),e=>/could not be confirmed/.test(e.publicMessage));
 assert.equal(calls.length,1);
 assert.equal(calls[0].functionName,'inventory_commit_bundle');
 assert.equal(calls[0].body.p_commit_id,'transaction-id');
});

test('hotel tier display recognizes existing collection aliases',async()=>{
 const text=await fs.readFile(new URL('../altea-embeds/inventory-control/skandi-inventory-control.js',import.meta.url),'utf8');
 const tree=parse(text,{ecmaVersion:'latest',sourceType:'module'});const n=tree.body.find(x=>x.type==='FunctionDeclaration'&&x.id.name==='hotelTierForDisplay');assert.ok(n);
 const ctx=vm.createContext({text:v=>String(v??'')});vm.runInContext(text.slice(n.start,n.end)+'\nthis.tier=hotelTierForDisplay',ctx);
 assert.equal(ctx.tier('SIGNATURE','SIGNATURE COLLECTION'),'SIGNATURE');
 assert.equal(ctx.tier('SELECT','EXCELSIOR'),'EXCELSIOR');
 assert.equal(ctx.tier(null,'SIGNATURE COLLECTION'),'SIGNATURE');
 assert.equal(ctx.tier('','CUSTOM'),'CUSTOM');
});

test('tour text renders structured entries as readable labels',async()=>{
 const text=await fs.readFile(new URL('../src/backend/SKANDI_CORE/toursActivities.js',import.meta.url),'utf8');const tree=parse(text,{ecmaVersion:'latest',sourceType:'module'});
 const n=tree.body.find(x=>x.type==='FunctionDeclaration'&&x.id.name==='lists');assert.ok(n);
 const ctx=vm.createContext({arr:v=>Array.isArray(v)?v:[],clean});vm.runInContext(text.slice(n.start,n.end)+'\nthis.lists=lists',ctx);
 assert.equal(ctx.lists([{name:'Breakfast'},'Central'])[0],'Breakfast');
 assert.equal(ctx.lists([{name:'Breakfast'},'Central'])[1],'Central');
 assert.equal(ctx.lists([{unknown:'Private'}]).length,0);
});

test('catalog owns merchandising and recognized collection tier remains aligned',async()=>{
 const calls=[];
 let catalog={catalogType:'SKANDI_COLLECTION',partnerTier:'SIGNATURE COLLECTION',featured:true};
 const ctx=bundleContext({
   prepareBundleCatalog:()=>catalog,rpcRequest:async request=>{calls.push(request);return request.body.p_commit_id},
   getInventoryRecordCore:async()=>({record:{id:'hotel'}})
 });
 await ctx.saveInventoryBundleCore({record:{entityType:'HOTEL'}});
 const body=calls[0].body.p_primary;
 assert.equal(body.details.skandiTier,'SIGNATURE');
 assert.equal(body.details.unchanged,'kept');
 assert.equal(body.featured,true);
 assert.equal('partner_tier' in body,false);
 assert.equal('collection_type' in body,false);
 catalog={catalogType:'SKANDI_PARTNER',partnerTier:'SIGNATURE'};
 await ctx.saveInventoryBundleCore({record:{entityType:'HOTEL'}});
 assert.equal('skandiTier' in calls[1].body.p_primary.details,false);
});

test('SKANDI Partner is limited to suppliers and airlines and collection levels are valid',()=>{
 const ctx=vm.createContext({...base,STAFF_REFERENCE_TYPES:new Set(['HOTEL_GROUP']),CATALOG_TYPES:new Set(['NONE','SKANDI_COLLECTION','SKANDI_PARTNER']),REFERENCE_TYPES:new Set(['AIRLINE']),bool:(v,d)=>v===undefined?d:!!v,nullableNumber:()=>100,uniqueStrings:()=>[],inventorySearchPriority});
 vm.runInContext(functionCode('catalogBody')+'\nthis.catalogBody=catalogBody',ctx);
 assert.throws(()=>ctx.catalogBody({entityType:'HOTEL',id:'h'},{catalogType:'SKANDI_PARTNER'}),/only for suppliers/);
 assert.doesNotThrow(()=>ctx.catalogBody({entityType:'SUPPLIER',id:'s'},{catalogType:'SKANDI_PARTNER'}));
 assert.doesNotThrow(()=>ctx.catalogBody({entityType:'HOTEL',id:'h'},{catalogType:'SKANDI_COLLECTION',partnerTier:'EXCELSIOR'}));
 assert.throws(()=>ctx.catalogBody({entityType:'HOTEL',id:'h'},{catalogType:'SKANDI_COLLECTION',partnerTier:'CLASSIC'}),/Select, Signature, Excelsior/);
});

test('hierarchy rejects duplicate levels and invalid target types',async()=>{
 const ctx=vm.createContext({...base,qeq:x=>'eq.'+x,select:async()=>[],REFERENCE_TYPES:new Set(),HIERARCHY_RELATIONS:{COUNTRY:['COUNTRY'],AREA:['AREA']},resolveCanonicalReference:async(id,types)=>id==='country'&&types.includes('COUNTRY')?{id}:null});
 vm.runInContext(functionCode('validateHierarchyRelations')+'\nthis.validate=validateHierarchyRelations',ctx);
 const link=(type,id)=>({relationType:type,targetEntityId:id});
 await assert.doesNotReject(()=>ctx.validate({record:{id:'hotel'},relations:[link('COUNTRY','country')]}));
 await assert.rejects(()=>ctx.validate({record:{id:'hotel'},relations:[link('COUNTRY','country'),link('COUNTRY','country')]}),/Only one/);
 await assert.rejects(()=>ctx.validate({record:{id:'hotel'},relations:[link('AREA','country')]}),/existing area/);
});

test('only the canonical parent selector can change the containing geography',async()=>{
 const ui=await fs.readFile(new URL('../altea-embeds/inventory-control/skandi-inventory-control.js',import.meta.url),'utf8');
 const tree=parse(ui,{ecmaVersion:'latest',sourceType:'module'});const fn=name=>{const n=tree.body.find(x=>x.type==='FunctionDeclaration'&&x.id.name===name);assert.ok(n);return ui.slice(n.start,n.end)};
 const ctx=vm.createContext({JSON,Set,Map,clone:v=>JSON.parse(JSON.stringify(v)),text:v=>String(v??'')});
 vm.runInContext(['normalizeRelation','ownsGeographicParent','geographyAncestors','hydrateHierarchy','withHierarchyEdit','withCanonicalParent'].map(fn).join('\n')+'\nthis.hydrate=hydrateHierarchy;this.edit=withHierarchyEdit;this.parent=withCanonicalParent',ctx);
 const records=[{id:'area',entityType:'AREA',publicId:'A',parentEntityId:'city'},{id:'city',entityType:'CITY',code:'CITY',parentEntityId:'country'},{id:'country',entityType:'COUNTRY'},{id:'other',entityType:'CITY',code:'OTHER',publicId:'OTHER-PUBLIC',parentEntityId:'country'}];
 const bundle=ctx.hydrate({record:{entityType:'HOTEL',parentEntityId:'area',details:{areaId:'area',destinationId:'city'}},relations:[{id:'old',relationType:'AREA',targetEntityId:'area',active:true}]},records);
 assert.equal(bundle.relations.length,1);
 const edited=ctx.edit(bundle,[...bundle.relations,{relationType:'BRAND',targetEntityId:'brand',active:true}]);
 assert.equal(edited.record.parentEntityId,'area');
 const changed=ctx.parent(edited,'other',records);
 assert.equal(changed.record.details.areaId,undefined);assert.equal(changed.record.details.destinationId,undefined);
 assert.equal(changed.record.parentEntityId,'other');assert.equal(changed.record.details.cityId,'other');
 assert.equal(changed.record.details.countryId,'country');assert.equal(changed.record.details.parentPublicId,'OTHER-PUBLIC');
 assert.equal(changed.relations.find(x=>x.id==='old').active,false);assert.equal(changed.relations.find(x=>x.relationType==='BRAND').active,true);
});

test('unchanged legacy relationships remain editable without permitting new duplicates',async()=>{
 const existing=[{id:'old',relation_type:'DESTINATION',target_entity_id:'country',active:true}];
 const ctx=vm.createContext({...base,qeq:x=>'eq.'+x,select:async()=>existing,REFERENCE_TYPES:new Set(),HIERARCHY_RELATIONS:{DESTINATION:['DESTINATION']},resolveCanonicalReference:async()=>null});
 vm.runInContext(functionCode('validateHierarchyRelations')+'\nthis.validate=validateHierarchyRelations',ctx);
 const row={id:'old',relationType:'DESTINATION',targetEntityId:'country',active:true};
 await assert.doesNotReject(()=>ctx.validate({record:{id:'hotel'},relations:[row]}));
 await assert.rejects(()=>ctx.validate({record:{id:'hotel'},relations:[row,{relationType:'DESTINATION',targetEntityId:'country'}]}),/existing destination|Only one/);
});

test('a new geographic link cannot contradict the selected parent',async()=>{
 const records={fl:{id:'fl',entityType:'REGION',parentEntityId:'us',details:{}},us:{id:'us',entityType:'COUNTRY',details:{}},se:{id:'se',entityType:'COUNTRY',details:{}}};
 const ctx=vm.createContext({...base,qeq:x=>'eq.'+x,select:async()=>[],REFERENCE_TYPES:new Set(),HIERARCHY_RELATIONS:{COUNTRY:['COUNTRY'],REGION:['REGION']},resolveCanonicalReference:async(id,types)=>types.includes(records[id]?.entityType)?records[id]:null});
 vm.runInContext(functionCode('validateHierarchyRelations')+'\nthis.validate=validateHierarchyRelations',ctx);
 const link=(type,id)=>({relationType:type,targetEntityId:id});
 await assert.doesNotReject(()=>ctx.validate({record:{id:'h'},relations:[link('REGION','fl'),link('COUNTRY','us')]}));
 await assert.rejects(()=>ctx.validate({record:{id:'h'},relations:[link('REGION','fl'),link('COUNTRY','se')]}),/does not belong/);
});

test('new inventory reference families have matching frontend and backend type contracts',async()=>{
 const ui=await fs.readFile(new URL('../altea-embeds/inventory-control/skandi-inventory-control.js',import.meta.url),'utf8');
 const tree=parse(ui,{ecmaVersion:'latest',sourceType:'module'});
 const getDecl=(source,body,name)=>{
   const n=body.find(x=>x.type==='VariableDeclaration'&&x.declarations[0]?.id?.name===name);
   assert.ok(n,name);
   return source.slice(n.start,n.end);
 };
 const uiCtx=vm.createContext({});
 vm.runInContext(['GEOGRAPHY','NEW_REFERENCE_TYPES','COMPANY_TYPES','STAFF_REFERENCE_TYPES','TYPES','LABEL','MASTER_FILTERS','MASTER_FILTER_LABEL','RELATION_TYPES','SMART_ENUMS','ENUM','SF','SL','SR','AIRPORT_SERVICE_LOCATION_FIELDS','ENTITY_SCHEMAS'].map(n=>getDecl(ui,tree.body,n)).join('\n')+'\n'+ui.slice(ui.indexOf('const companyReferenceFields='),ui.indexOf('const DEFAULT_COMMERCIAL='))+'\nthis.types=TYPES;this.filters=MASTER_FILTERS;this.labels=LABEL;this.schemas=ENTITY_SCHEMAS;this.newTypes=NEW_REFERENCE_TYPES;this.relations=RELATION_TYPES;',uiCtx);
 const backendCtx=vm.createContext({});
 vm.runInContext(['STAFF_REFERENCE_TYPES','MASTER_TYPES','INTERNAL_TYPES','HIERARCHY_RELATIONS'].map(n=>getDecl(code,ast.body,n)).join('\n')+'\nthis.types=MASTER_TYPES;this.internal=INTERNAL_TYPES;this.relations=HIERARCHY_RELATIONS;',backendCtx);
 for(const type of uiCtx.newTypes){
   assert.ok(backendCtx.types.has(type),type);
   assert.ok(backendCtx.internal.has(type),type);
   assert.ok(uiCtx.types.includes(type),type);
   assert.ok(uiCtx.filters.includes(type),type);
   assert.ok(uiCtx.labels[type],type);
   assert.ok(uiCtx.schemas[type].details.length,type);
   assert.ok(backendCtx.relations[type].includes(type),type);
 }
 assert.equal(new Set(uiCtx.types).size,uiCtx.types.length);
});

test('staff reference categories cannot enable customer visibility or catalog placement',()=>{
 const families=new Set(['HOTEL_GROUP','CORPORATE_GROUP','MANUFACTURER','VEHICLE_MODEL','PORT_TERMINAL','POINT_OF_INTEREST','CRUISE_LINE','RAIL_OPERATOR']);
 const ctx=vm.createContext({...base,STAFF_REFERENCE_TYPES:families,INTERNAL_TYPES:families,GEOGRAPHY_LEVELS:['COUNTRY','STATE','REGION','CITY','AREA'],CATALOG_TYPES:new Set(['NONE','SKANDI_COLLECTION','SKANDI_PARTNER']),REFERENCE_TYPES:new Set(),safeStatus:v=>v,isUuid:()=>true});
 vm.runInContext([functionCode('validateMasterRecord'),functionCode('catalogBody'),'this.validate=validateMasterRecord;this.catalog=catalogBody;'].join('\n'),ctx);
 for(const type of families){
   const record=ctx.validate({entityType:type,status:'PUBLISHED',customerVisible:true,featured:true,homepageFeatured:true,seo:{indexable:true}},{});
   assert.equal(record.customerVisible,false);
   assert.equal(record.featured,false);
   assert.equal(record.homepageFeatured,false);
   assert.equal(record.seo.indexable,false);
   assert.equal(ctx.catalog({entityType:type},{catalogType:'NONE'}),null);
   assert.throws(()=>ctx.catalog({entityType:type},{catalogType:'SKANDI_COLLECTION'}),/Staff reference records/);
 }
});

test('room occupancy limits are independent, not the sum of adult and child limits',()=>{
 const ctx=vm.createContext({...base});
 vm.runInContext(functionCode('validatePhysicalRooms')+'\nthis.validate=validatePhysicalRooms',ctx);
 assert.doesNotThrow(()=>ctx.validate({rooms:[{id:'r',adults:3,children:2,maxGuests:3,sizeSqm:28.5}]},{}));
 assert.throws(()=>ctx.validate({rooms:[{id:'r',adults:4,maxGuests:3}]},{}),/cannot exceed/);
 assert.throws(()=>ctx.validate({rooms:[{id:'r',children:1.5,maxGuests:3}]},{}),/whole numbers/);
 assert.throws(()=>ctx.validate({rooms:[{id:'r',sizeSqm:-1}]},{}),/non-negative/);
 assert.doesNotThrow(()=>ctx.validate({rooms:[{id:'legacy',sizeSqm:'unknown'}]},{rooms:[{id:'legacy',sizeSqm:'unknown'}]}));
});

test('fixed package duration uses calendar dates and rejects invalid dates',()=>{
 const ctx=vm.createContext({});
 vm.runInContext(functionCode('fixedPackageDuration')+'\nthis.duration=fixedPackageDuration',ctx);
 assert.equal(ctx.duration('2026-12-31','2027-01-07').numberOfDays,8);
 assert.equal(ctx.duration('2026-12-31','2027-01-07').numberOfNights,7);
 assert.equal(ctx.duration('2027-01-01','2027-01-01').numberOfNights,0);
 assert.equal(ctx.duration('','2027-01-01'),null);
 assert.throws(()=>ctx.duration('2027-02-30','2027-03-05'),/valid package dates/);
 assert.throws(()=>ctx.duration('2027-01-02','2027-01-01'),/cannot precede/);
});

test('new supplier fields validate changed inputs without rewriting legacy facts',()=>{
 const ctx=vm.createContext({...base,MASTER_TYPES:new Set(['SUPPLIER','CAR_RENTAL','HOTEL'])});
 vm.runInContext([functionCode('validatePhysicalRooms'),functionCode('validateInventoryFields'),'this.validate=validateInventoryFields'].join('\n'),ctx);
 assert.doesNotThrow(()=>ctx.validate({entityType:'SUPPLIER',code:'SUP',details:{contractStart:'2026-01-01',contractEnd:'2026-12-31',departmentContacts:[{department:'FINANCE',email:'finance@example.test'}]}},{}));
 assert.throws(()=>ctx.validate({entityType:'SUPPLIER',code:'SUP',details:{contractStart:'2026-12-31',contractEnd:'2026-01-01'}},{}),/expiration cannot precede/);
 assert.throws(()=>ctx.validate({entityType:'SUPPLIER',code:'SUP',details:{departmentContacts:[{department:'FINANCE',email:'bad-email'}]}},{}),/valid department contact email/);
 assert.throws(()=>ctx.validate({entityType:'AIRLINE',code:'SK',details:{ticketingPrefix:'ABC'}},{}),/three digits/);
 assert.throws(()=>ctx.validate({entityType:'CAR_RENTAL',code:'RENT',details:{acrissCode:'INVALID'}},{}),/four-letter/);
});

test('corporate ownership metadata rejects invalid percentages and dates',()=>{
 const ctx=vm.createContext({...base});
 vm.runInContext(functionCode('validateOwnershipMetadata')+'\nthis.validate=validateOwnershipMetadata',ctx);
 assert.doesNotThrow(()=>ctx.validate({ownershipPercent:51.5,effectiveFrom:'2026-01-01',effectiveTo:'2026-12-31'}));
 assert.throws(()=>ctx.validate({ownershipPercent:101}),/between 0 and 100/);
 assert.throws(()=>ctx.validate({effectiveFrom:'2026-02-30'}),/valid ownership effective date/);
 assert.throws(()=>ctx.validate({effectiveFrom:'2026-05-01',effectiveTo:'2026-04-01'}),/cannot precede/);
});
test('corporate ownership traversal rejects cycles',async()=>{
 const links={parent:[{target_entity_id:'grandparent'}],grandparent:[{target_entity_id:'child'}]};
 const ctx=vm.createContext({...base,qeq:x=>'eq.'+x,select:async(_table,query)=>links[query.source_entity_id.slice(3)]||[]});
 vm.runInContext(functionCode('assertNoCorporateOwnershipCycle')+'\nthis.validate=assertNoCorporateOwnershipCycle',ctx);
 await assert.rejects(()=>ctx.validate('child','parent'),/circular/);
 await assert.doesNotReject(()=>ctx.validate('unrelated','parent'));
});
test('package components allow distinct records of the same type, never repeated identical targets',async()=>{
 const ctx=vm.createContext({...base,qeq:x=>'eq.'+x,select:async()=>[],REFERENCE_TYPES:new Set(),HIERARCHY_RELATIONS:{HOTEL:['HOTEL'],COUNTRY:['COUNTRY']},resolveCanonicalReference:async(id,types)=>({id,entityType:types[0],details:{}})});
 vm.runInContext([functionCode('multipleInventoryRelations'),functionCode('validateHierarchyRelations'),'this.validate=validateHierarchyRelations'].join('\n'),ctx);
 const link=(type,id)=>({relationType:type,targetEntityId:id});
 await assert.doesNotReject(()=>ctx.validate({record:{id:'p',entityType:'PACKAGE'},relations:[link('HOTEL','h1'),link('HOTEL','h2')]}));
 await assert.rejects(()=>ctx.validate({record:{id:'p',entityType:'PACKAGE'},relations:[link('HOTEL','h1'),link('HOTEL','h1')]}),/same related record/);
 await assert.rejects(()=>ctx.validate({record:{id:'p',entityType:'PACKAGE'},relations:[link('COUNTRY','c1'),link('COUNTRY','c2')]}),/Only one/);
});

test('verification evidence preserves server-owned identity and time on ordinary saves',()=>{
 const ctx=vm.createContext({...base,URL,now:()=> '2026-12-09T12:00:00.000Z',actorId:session=>session?.profile?.id||null});
 vm.runInContext(functionCode('applyInventoryVerification')+'\nthis.apply=applyInventoryVerification',ctx);
 const previous={publication:{verification:{verifiedAt:'2026-01-01',verifiedBy:'old'}}};
 const spoofed={publication:{reviewStatus:'APPROVED',verification:{verifiedAt:'fake',verifiedBy:'fake'}}};
 const unchanged=ctx.apply(spoofed,previous,null,{});
 assert.equal(unchanged.publication.verification.verifiedBy,'old');
 assert.equal(unchanged.publication.reviewStatus,'APPROVED');
 assert.equal(ctx.apply(spoofed,null,null,{}).publication.verification,undefined);
 const evidence={sourceType:'OFFICIAL_WEBSITE',sourceUrl:'https://example.test/info',scope:'Check-in time',verifiedAt:'fake',verifiedBy:'fake'};
 const record=ctx.apply(spoofed,previous,evidence,{profile:{id:'agent'}});
 assert.equal(record.publication.verification.verifiedBy,'agent');
 assert.notEqual(record.publication.verification.verifiedAt,'fake');
 assert.equal(record.publication.verification.kind,'STAFF_ATTESTATION');
 assert.throws(()=>ctx.apply({},null,{...evidence,action:'CONFLICT',fields:[]},{profile:{id:'agent'}}),/affected field/);
 assert.equal(ctx.apply({},null,{...evidence,action:'CONFLICT',fields:['name']},{profile:{id:'agent'}}).publication.verification.kind,'STAFF_CONFLICT');
 assert.throws(()=>ctx.apply({},null,{...evidence,reviewBy:'2026-02-30'},{profile:{id:'agent'}}),/valid review date/);
 assert.throws(()=>ctx.apply({},null,{...evidence,reviewBy:'2026-12-08'},{profile:{id:'agent'}}),/valid review date/);
 assert.equal(ctx.apply({},null,{...evidence,reviewBy:'2026-12-10'},{profile:{id:'agent'}}).publication.verification.reviewBy,'2026-12-10');
 assert.throws(()=>ctx.apply({},null,{...evidence,sourceUrl:''},{profile:{id:'agent'}}),/official source URL/);
 assert.throws(()=>ctx.apply({},null,evidence,{}),/authenticated staff identity/);
 assert.throws(()=>ctx.apply({},null,{...evidence,sourceUrl:'javascript:alert(1)'},{profile:{id:'agent'}}),/valid verification source URL/);
});

test('explicit room occupancy combinations respect individual and combined capacity',()=>{
 const ctx=vm.createContext({...base});
 vm.runInContext(functionCode('validatePhysicalRooms')+'\nthis.validate=validatePhysicalRooms',ctx);
 const room={id:'r',adults:3,children:2,infants:1,maxGuests:4,occupancyCombinations:[{adults:2,children:1,infants:1}]};
 assert.doesNotThrow(()=>ctx.validate({rooms:[room]},{}));
 assert.throws(()=>ctx.validate({rooms:[{...room,maxGuests:3}]},{rooms:[room]}),/total occupancy limit/);
 assert.throws(()=>ctx.validate({rooms:[{...room,children:0}]},{rooms:[room]}),/passenger-category maximum/);
 assert.throws(()=>ctx.validate({rooms:[{...room,occupancyCombinations:[{adults:0,children:2,infants:0}]}]},{}),/at least one adult/);
 assert.throws(()=>ctx.validate({rooms:[{...room,occupancyCombinations:[room.occupancyCombinations[0],room.occupancyCombinations[0]]}]},{}),/Duplicate room occupancy/);
 assert.throws(()=>ctx.validate({rooms:[{...room,maxGuests:null}]},{}),/total occupancy limit/);
});

test('linked vehicle model does not override supplier service capacity or existing classification',()=>{
 const ctx=vm.createContext({...base});
 vm.runInContext([functionCode('inheritMissing'),functionCode('applyVehicleReferenceDefaults'),'this.apply=applyVehicleReferenceDefaults'].join('\n'),ctx);
 const model={entityType:'VEHICLE_MODEL',details:{vehicleType:'COACH',seats:50,luggageCapacity:40,accessibilityNotes:'Lift available'}};
 const result=ctx.apply({entityType:'TRANSFER',details:{vehicleCapacity:40}},model);
 assert.equal(result.details.vehicleType,'COACH');
 assert.equal(result.details.vehicleCapacity,40);
 assert.equal(result.details.luggageCapacity,undefined);
 assert.equal(result.details.accessibilityNotes,undefined);
 assert.equal(ctx.apply({entityType:'TRANSFER',details:{vehicleType:'MINIBUS'}},model).details.vehicleType,'MINIBUS');
 assert.equal(ctx.apply({entityType:'CAR_RENTAL',details:{}},model).details.vehicleName,undefined);
});


test('record validation failure leaves the transaction uncalled',async()=>{
 const ctx=bundleContext({
   preparePrimary:async()=>{throw Error('Before public publication, record current verification for: name.')},
   rpcRequest:async()=>assert.fail('Validation failure must not write')
 });
 await assert.rejects(()=>ctx.saveInventoryBundleCore({record:{entityType:'HOTEL'}}),/Before public publication/);
});

test('validation-only bundle operation never writes child records or audit entries',async()=>{
 const ctx=bundleContext({rpcRequest:async()=>assert.fail('Preflight must not write')});
 const result=await ctx.saveInventoryBundleCore({record:{entityType:'HOTEL'}},{validateOnly:true});
 assert.equal(result.valid,true);
});

test('stale record revision rejects a write before modifying primary or children',async()=>{
 const ctx=bundleContext({
   readInventoryWriteSnapshot:async()=>({primary:{id:'hotel',updated_at:'newer'}}),
   preparePrimary:async()=>assert.fail('Stale drafts must not proceed to write planning'),
   rpcRequest:async()=>assert.fail('Stale drafts must not write')
 });
 await assert.rejects(()=>ctx.saveInventoryBundleCore({record:{entityType:'HOTEL',id:'hotel',updatedAt:'older'}}),/INVENTORY_RECORD_CHANGED/);
});

test('revenue QA uses the same managed-sale predicate and distinguishes missing dates, cutoff and invalid pricing',async()=>{
 const id=n=>'11111111-1111-4111-8111-'+String(n).padStart(12,'0');
 const product=(n,patch={})=>({id:id(n),entityType:'TRANSFER',code:'TR'+n,name:'Transfer '+n,active:true,customerVisible:true,alteaVisible:true,status:'PUBLISHED',source:'SKANDI_OWN_TRANSFER_SERVICE',parentEntityId:'dest',details:{airportId:'airport',airportIata:'ARN',direction:'INBOUND',destinationId:'dest',meetingPoint:'Arrivals',vehicleCapacity:30,timezone:'Europe/Stockholm'},commercial:{currency:'SEK',priceBasis:'PER_PERSON_ONE_WAY'},operations:{bookingAvailable:true,ruleDraft:{staffing:{operation:'SKANDI_OWN_BUS'}}},...patch});
 const row=(n,patch={})=>({id:'row-'+n,entity_id:id(n),inventory_type:'TRANSFER',service_date:'2027-01-01',status:'OPEN',start_time:'12:00',available:20,capacity_total:20,held:0,sold:0,overbooking_limit:0,waitlist_limit:0,public_price:100,price_basis:'PER_PERSON_ONE_WAY',currency:'SEK',booking_cutoff_hours:2,...patch});
 const data=[row(2,{stop_sale:true}),row(3),row(4,{public_price:0}),row(5,{price_basis:'PER_BOOKING'}),row(6,{currency:'USD'}),row(7,{service_date:'2026-12-09',start_time:'12:00'}),row(8,{held:15,sold:15}),row(9,{entity_id:'unmatched'})];
 const calls=[];
 const ctx=vm.createContext({...base,Date,usesAlteaInventorySales:type=>type==='TRANSFER'||type==='ACTIVITY',inventoryCommercialReleaseReadiness,selectAllPaged:async(table,query)=>{calls.push({table,query});return data}});
 vm.runInContext(functionCode('inventoryRevenueQuality'),ctx);
 const report=await ctx.inventoryRevenueQuality([1,2,3,4,5,6,7,8].map(n=>product(n)).concat(product(10,{entityType:'PACKAGE'})),Date.parse('2026-12-09T10:00:00Z'));
 assert.deepEqual(Array.from(report.missingTransferDepartures,x=>x.code),['TR1','TR2','TR4','TR5','TR6','TR7']);
 assert.match(report.missingTransferDepartures[0].issue,/No dated departures/);
 assert.match(report.missingTransferDepartures[1].issue,/No future open one-way departure/);
 assert.ok(report.missingTransferDepartures.every(x=>x.section==='dated'));
 assert.equal(report.datedIntegrity[0].datedId,'row-8');
 assert.match(report.datedIntegrity[0].issue,/Held and sold exceed/);
 assert.match(report.commercialReadiness.find(x=>x.code==='TR10').issue,/no managed ALTEA release/);
 assert.equal(report.scope.unmatchedRows,1);
 assert.equal(calls[0].query.service_date,'gte.2026-12-08');
});

test('dated editor preserves reservations, rejects stale revisions and blocks occupied capacity reductions',async()=>{
 const id='11111111-1111-4111-8111-111111111111',entity='22222222-2222-4222-8222-222222222222';
 const current={id,entity_id:entity,updated_at:'2026-12-09T12:00:00.000001+00:00',service_date:'2027-01-05',inventory_type:'TRANSFER',start_time:'10:00:00',held:2,sold:3,capacity_total:10,overbooking_limit:0,status:'OPEN'};
 const writes=[],events=[];let booked=false,conflict=false;
 const ctx=vm.createContext({...base,qeq:v=>'eq.'+v,isUuid:v=>[id,entity].includes(v),numberOrZero:v=>Number(v)||0,bool:v=>v===true,actorId:()=>null,requireInventoryAccess:async()=>({}),select:async(table)=>table==='inventory_dated_inventory'?[current]:booked?[{id:'component'}]:[],audit:async()=>events.push('audit'),normalizeDated:v=>v,restRequest:async req=>{writes.push(req);return conflict?[]:[{...current,...req.body}]}});
 vm.runInContext(['inventoryConcurrentEdit','datedRevisionQuery','datedIdentityChanged','datedHasBookingHistory','saveDatedInventoryCore','deleteDatedInventoryCore'].map(functionCode).join('\n'),ctx);
 const input={id,entityId:entity,updatedAt:current.updated_at,serviceDate:current.service_date,inventoryType:'TRANSFER',startTime:'10:00',capacityTotal:12,held:2,sold:3};
 await assert.rejects(()=>ctx.saveDatedInventoryCore({row:{...input,updatedAt:'stale'}}),/INVENTORY_RECORD_CHANGED/);
 await assert.rejects(()=>ctx.saveDatedInventoryCore({row:{...input,held:0}}),/managed by reservation/);
 await assert.rejects(()=>ctx.saveDatedInventoryCore({row:{...input,capacityTotal:4}}),/below/);
 await assert.rejects(()=>ctx.saveDatedInventoryCore({row:{...input,startTime:'11:00'}}),/reservation history/);
 await assert.rejects(()=>ctx.deleteDatedInventoryCore({id,updatedAt:current.updated_at}),/reservations or booking history/);
 assert.equal(writes.length,0);
 const result=await ctx.saveDatedInventoryCore({row:input});
 assert.equal(result.ok,true);assert.equal(writes[0].query.updated_at,'eq.'+current.updated_at);
 assert.equal(writes[0].query.held,'eq.2');assert.equal(writes[0].query.sold,'eq.3');
 assert.equal('held' in writes[0].body,false);assert.equal('sold' in writes[0].body,false);assert.equal('available' in writes[0].body,false);
 conflict=true;
 await assert.rejects(()=>ctx.saveDatedInventoryCore({row:input}),/INVENTORY_RECORD_CHANGED/);
 assert.equal(events.length,1);
 current.held=0;current.sold=0;booked=true;
 await assert.rejects(()=>ctx.deleteDatedInventoryCore({id,updatedAt:current.updated_at}),/booking history/);
 await assert.rejects(()=>ctx.saveDatedInventoryCore({row:{...input,held:0,sold:0,serviceDate:'2027-01-06'}}),/reservation history/);
 booked=false;
 await assert.rejects(()=>ctx.deleteDatedInventoryCore({id,updatedAt:current.updated_at}),/INVENTORY_RECORD_CHANGED/);
 assert.equal(events.length,1);
});

test('new dated inventory starts without manually minted reservations',async()=>{
 const entity='22222222-2222-4222-8222-222222222222';const writes=[];
 let source='SKANDI';
 const ctx=vm.createContext({...base,qeq:v=>'eq.'+v,isUuid:v=>v===entity,numberOrZero:v=>Number(v)||0,bool:v=>v===true,actorId:()=>null,requireInventoryAccess:async()=>({}),select:async(table,query)=>{
   assert.equal(table,'inventory_master_entities');
   assert.equal(query.id,'eq.'+entity);
   assert.equal(query.select,'source,entity_type,details,commercial,operations,supplier_entity_id');
   return [{source}];
 },audit:async()=>{},normalizeDated:v=>v,restRequest:async req=>{writes.push(req);return[{id:'new',...req.body}]}});
 vm.runInContext(functionCode('saveDatedInventoryCore'),ctx);
 const row={entityId:entity,serviceDate:'2027-01-05',capacityTotal:20};
 source='TIQETS';
 await assert.rejects(()=>ctx.saveDatedInventoryCore({row}),/TIQETS_EXTERNAL_CAPACITY/);
 assert.equal(writes.length,0);
 source='SKANDI';
 await assert.rejects(()=>ctx.saveDatedInventoryCore({row:{...row,sold:5}}),/managed by reservation/);
 assert.equal(writes.length,0);
 await ctx.saveDatedInventoryCore({row});
 assert.equal(writes[0].body.sold,0);assert.equal(writes[0].body.held,0);
});


test('IC-01 field audit compares selected fields without copying supplier or private content',()=>{
 const ctx=vm.createContext({...base});
 vm.runInContext(functionCode('inventoryEditorialChanges'),ctx);
 const before={name:'Old',code:'H',parentEntityId:'a',status:'PUBLISHED',customerVisible:true,seo:{title:'Old SEO'},commercial:{cost:100},payload:{provider:'private'}};
 const after={...before,name:'New',parentEntityId:'b',status:'HIDDEN',customerVisible:false,seo:{title:'New SEO'},commercial:{cost:999},payload:{provider:'other'}};
 const changes=JSON.parse(JSON.stringify(ctx.inventoryEditorialChanges(before,after)));
 assert.deepEqual(changes.map(x=>x.path),['name','status','customerVisible','parentEntityId','seo.title']);
 assert.deepEqual(changes[0],{path:'name',before:'Old',after:'New'});
 assert.equal(JSON.stringify(changes).includes('private'),false);
 assert.equal(JSON.stringify(changes).includes('999'),false);
 assert.equal(ctx.inventoryEditorialChanges(null,after).length,0);
});

test('IC-03 impact graph follows canonical parents and incoming relations, deduplicates cycles and checks reference types',()=>{
 const ctx=vm.createContext({...base});
 vm.runInContext(functionCode('inventoryImpactGraph'),ctx);
 const rows=[
  {id:'city',entity_type:'CITY',name:'City'},
  {id:'area',entity_type:'AREA',parent_entity_id:'city',name:'Area'},
  {id:'hotel',entity_type:'HOTEL',parent_entity_id:'area',name:'Hotel',active:true,customer_visible:true,status:'PUBLISHED',seo:{canonicalUrl:'https://www.skanditravels.com/hotel'}},
  {id:'transfer',entity_type:'TRANSFER',details:{destinationId:'city'},name:'Transfer'},
  {id:'package',entity_type:'PACKAGE',name:'Package'},
  {id:'airport',entity_type:'AIRPORT',name:'Airport'},
  {id:'bad',entity_type:'PACKAGE',name:'Wrong external type'}
 ];
 const links=[{active:true,source_entity_id:'package',target_entity_id:'hotel',relation_type:'HOTEL'},{active:true,source_entity_id:'city',target_entity_id:'package',relation_type:'RELATED'},{active:true,source_entity_id:'city',target_record_type:'AIRPORT',target_record_id:'airport',relation_type:'AIRPORT'},{active:true,source_entity_id:'bad',target_record_type:'AIRLINE',target_record_id:'airport',relation_type:'AIRLINE'}];
 const graph=ctx.inventoryImpactGraph(rows,links,'city');
 assert.deepEqual(Array.from(graph.dependents,x=>x.id).sort(),['area','hotel','package','transfer']);
 assert.equal(graph.dependents.find(x=>x.id==='hotel').depth,2);
 assert.equal(graph.dependents.find(x=>x.id==='hotel').publicUrl,'https://www.skanditravels.com/hotel');
 assert.deepEqual(Array.from(graph.direct,x=>x.id).sort(),['airport','package']);
 assert.equal(graph.affectedIds.length,5);
});

test('IC-08 global language readiness keeps untracked and manually edited copy distinct',()=>{
 const ctx=vm.createContext({...base});
 vm.runInContext(functionCode('inventoryLanguageReadiness'),ctx);
 const records=[{id:'h',entityType:'HOTEL',code:'H',name:'Hotel',localized:[
  {language:'EN',title:'New',short_description:'Short',full_description:'Long',seo_title:'SEO'},
  {language:'SV',title:'Old Swedish',short_description:'Manual',full_description:'Edited',seo_title:'SEO SV',content:{translationReviewSource:{title:{source:'Old',target:'Old Swedish'},fullDescription:{source:'Long',target:'Earlier'},seoTitle:{source:'SEO',target:'SEO SV'}}}}
 ]},{id:'a',entityType:'AIRPORT',name:'Airport',localized:[]}];
 const result=ctx.inventoryLanguageReadiness(records,['EN','SV','NO']);
 assert.deepEqual(JSON.parse(JSON.stringify(result.totals.SV)),{missing:0,changed:1,edited:1,untracked:1,current:1});
 assert.equal(result.totals.NO.missing,4);
 assert.equal(result.findings[0].section,'CMS');
 assert.equal(result.noEnglish[0].id,'a');
 assert.equal(result.records,2);
});


test('IC-01 bundle revision detects child-only changes and ignores read ordering',()=>{
 const ctx=vm.createContext({...base,createHash});
 vm.runInContext(functionCode('inventoryBundleRevision'),ctx);
 const snapshot={primary:{id:'h',updated_at:'same'},localized:[{id:'en',title:'English'},{id:'sv',title:'Swedish'}],media:[{id:'m',url:'https://example.test/old'}],relations:[{id:'r',target_entity_id:'city'}],catalog:[{id:'c',partner_tier:'SELECT'}]};
 const revision=ctx.inventoryBundleRevision(snapshot);
 assert.equal(ctx.inventoryBundleRevision({...snapshot,localized:[...snapshot.localized].reverse()}),revision);
 assert.notEqual(ctx.inventoryBundleRevision({...snapshot,localized:[{id:'en',title:'Changed'},snapshot.localized[1]]}),revision);
 assert.notEqual(ctx.inventoryBundleRevision({...snapshot,media:[{...snapshot.media[0],url:'https://example.test/new'}]}),revision);
 assert.notEqual(ctx.inventoryBundleRevision({...snapshot,relations:[{id:'r',target_entity_id:'different'}]}),revision);
 assert.notEqual(ctx.inventoryBundleRevision({...snapshot,catalog:[]}),revision);
 assert.throws(()=>ctx.inventoryBundleRevision({...snapshot,media:Array.from({length:1000},(_,id)=>({id}))}),/safe save limit/);
});

test('IC-01 stale child revision and missing bundle revision fail before mutation',async()=>{
 const snapshot={primary:{id:'h',updated_at:'same'},localized:[{id:'en',title:'New'}]};
 let writes=0;
 const ctx=vm.createContext({...base,createHash,MASTER_TYPES:new Set(['HOTEL']),REFERENCE_TYPES:new Set(),requireInventoryAccess:async()=>({}),validateHierarchyRelations:async()=>{},readInventoryWriteSnapshot:async()=>snapshot,preparePrimary:async()=>{writes++}});
 vm.runInContext(['inventoryConcurrentEdit','inventoryBundleRevision','saveInventoryBundleCore'].map(functionCode).join('\n'),ctx);
 const record={id:'h',entityType:'HOTEL',updatedAt:'same'};
 await assert.rejects(()=>ctx.saveInventoryBundleCore({bundle:{record}}),/INVENTORY_RECORD_CHANGED/);
 await assert.rejects(()=>ctx.saveInventoryBundleCore({bundle:{record,bundleRevision:'old'}}),/INVENTORY_RECORD_CHANGED/);
 assert.equal(writes,0);
});


test('IC-06 room equipment requires verified limits and eligible guests',()=>{
 const ctx=vm.createContext({...base});
 vm.runInContext(functionCode('validatePhysicalRooms'),ctx);
 const party={adults:2,children:1,infants:1,extraBeds:1,cots:1};
 const room={id:'room',maxGuests:4,extraBeds:1,cots:1,occupancyCombinations:[party]};
 assert.doesNotThrow(()=>ctx.validatePhysicalRooms({rooms:[room]},{}));
 assert.throws(()=>ctx.validatePhysicalRooms({rooms:[{...room,cots:null}]},{}),/lacks a recorded/);
 assert.throws(()=>ctx.validatePhysicalRooms({rooms:[{...room,occupancyCombinations:[{...party,infants:0}]}]},{}),/eligible guests/);
});

test('IC-01 localized evidence records editable content without review snapshots',()=>{
 const ctx=vm.createContext({...base});
 vm.runInContext(['stableProviderValue','localizedList','localizedBody','inventoryLocalizedChanges'].map(functionCode).join('\n'),ctx);
 const changes=ctx.inventoryLocalizedChanges([{language:'SV',short_description:'Tidigare',content:{translationReviewSource:'private'}}],[{language:'SV',shortDescription:'Ny'}],'hotel');
 assert.equal(changes[0].path,'localized.SV.shortDescription');
 assert.equal(changes[0].before,'Tidigare');
 assert.equal(changes[0].after,'Ny');
 assert.ok(changes.every(change=>!change.path.includes('translationReviewSource')));
});


test('IC-02 dated evidence is current through the review day and becomes expired afterward',()=>{
 const draft={entityType:'HOTEL',name:'Hotel',publication:{verification:{verifiedAt:'2026-12-01T12:00:00Z',verifiedBy:'staff',reviewBy:'2026-12-10'}}};
 const record=applyFieldVerification(draft,{}, {fields:['name']});
 const entries=record.publication.fieldVerification;
 assert.equal(fieldVerificationState(record,entries,'2026-12-10').name,'VERIFIED');
 assert.equal(fieldVerificationState(record,entries,'2026-12-11').name,'EXPIRED');
 assert.equal(fieldVerificationState({...record,name:'Renamed'},entries,'2026-12-11').name,'STALE');
 assert.equal(fieldVerificationState(record,{name:{...entries.name,reviewBy:undefined}},'2026-12-11').name,'VERIFIED');
});


test('IC-01 a lost response can be resolved from the matching transactional audit receipt',async()=>{
 const ctx=bundleContext({
   rpcRequest:async()=>{throw Object.assign(Error('timeout'),{status:504})},
   select:async(table,query)=>{
     assert.equal(table,'master_inventory_audit');
     assert.equal(query.id,'eq.transaction-id');
     assert.equal(query.entity_id,'eq.hotel');
     return [{id:'transaction-id'}];
   },
   getInventoryRecordCore:async()=>({record:{id:'hotel'}})
 });
 const result=await ctx.saveInventoryBundleCore({record:{entityType:'HOTEL'}});
 assert.equal(result.ok,true);
 assert.equal(result.bundle.record.id,'hotel');
});


test('IC-02 verification findings identify each exact field and keep an expired fact distinct',()=>{
 const ctx=vm.createContext({...base,lower:v=>String(v).toLowerCase(),SELLABLE_TYPES:new Set(['HOTEL']),
   requiredPublicationFields:()=>[['name'],['details.address','parentEntityId']]});
 vm.runInContext(functionCode('inventoryVerificationFindings'),ctx);
 const record={id:'h',entityType:'HOTEL',name:'Property',status:'REVIEW',publication:{fieldVerification:{name:{reviewBy:'2026-12-08'}}}};
 const states={name:'EXPIRED','details.address':'UNVERIFIED',parentEntityId:'VERIFIED'};
 const result=ctx.inventoryVerificationFindings(record,states);
 assert.equal(result.required.length,1);
 assert.equal(result.required[0].fieldPath,'name');
 assert.equal(result.expired[0].fieldPath,'name');
 assert.equal(result.expired[0].section,'MASTER');
 assert.match(result.expired[0].issue,/2026-12-08/);
 const unresolved=ctx.inventoryVerificationFindings(record,{...states,parentEntityId:'STALE'});
 assert.equal(unresolved.required.length,3);
 assert.match(unresolved.required[2].issue,/Verify one of/);
});

test('IC-02 airport findings reuse Travel Info eligibility and locate bad, hidden and orphaned assignments',()=>{
 const ctx=vm.createContext({...base,terminalChoices,publicTerminalAirlines,airportServiceFindings});
 vm.runInContext(functionCode('airportTerminalQualityFindings'),ctx);
 const airport={id:'airport',entityType:'AIRPORT',details:{
   terminalsJson:['A','B','C','D','E'].map(terminal=>({terminal})),
   terminalAirlineAssignments:[{terminalCode:'A',airlineIds:['live','live','inactive']},{terminalCode:'B',airlineIds:['inactive']},
     {terminalCode:'D',airlineIds:['live']},{terminalCode:'D',airlineIds:['live']},{terminalCode:'E',airlineIds:['live']},{terminalCode:'Z',airlineIds:['live']},null]
 }};
 const findings=ctx.airportTerminalQualityFindings(airport,[
   {id:'live',name:'Live airline',code:'L1',status:'PUBLISHED',active:true,customerVisible:true},
   {id:'inactive',name:'Inactive airline',code:'I1',status:'PUBLISHED',active:false,customerVisible:true}
 ]);
 assert.deepEqual(JSON.parse(JSON.stringify(findings.map(row=>row.terminalCode))),['A','A','B','C','D','Z','']);
 assert.ok(findings.every(row=>row.fieldPath==='details.terminalAirlineAssignments'));
 assert.equal(ctx.airportTerminalQualityFindings({entityType:'AIRPORT',details:{terminalsJson:[{terminal:'X'},{terminal:'X'}]}},[])[0].fieldPath,'details.terminalsJson');
});

test('IC-02 source conflicts preserve earlier evidence and require a new attestation to resolve',()=>{
 const original={entityType:'HOTEL',name:'Hotel',publication:{verification:{
   verifiedAt:'2026-12-01T12:00:00Z',verifiedBy:'reader',sourceType:'OFFICIAL_WEBSITE',sourceUrl:'https://example.test/original'
 }}};
 const verified=applyFieldVerification(original,{}, {fields:['name']});
 const conflictRequest={...original,publication:{verification:{
   verifiedAt:'2026-12-09T13:00:00Z',verifiedBy:'reviewer',sourceType:'DIRECT_CONTRACT',
   sourceUrl:'https://example.test/contract',scope:'Different property name',kind:'STAFF_CONFLICT'
 }}};
 const conflict=applyFieldVerification(conflictRequest,verified,{fields:['name']});
 const entries=conflict.publication.fieldVerification;
 assert.equal(entries.name.verifiedBy,'reader');
 assert.equal(entries.name.conflict.recordedBy,'reviewer');
 assert.equal(entries.name.conflict.sourceUrl,'https://example.test/contract');
 assert.equal(fieldVerificationState(conflict,entries,'2026-12-09').name,'CONFLICT');
 assert.equal(fieldVerificationState({...conflict,name:'Different Hotel'},entries,'2026-12-09').name,'STALE');
 const ordinarySave=applyFieldVerification(conflict,conflict,null);
 assert.equal(fieldVerificationState(ordinarySave,ordinarySave.publication.fieldVerification).name,'CONFLICT');
 const resolved=applyFieldVerification(original,conflict,{fields:['name']});
 assert.equal(resolved.publication.fieldVerification.name.conflict,undefined);
 assert.equal(fieldVerificationState(resolved,resolved.publication.fieldVerification).name,'VERIFIED');
});

test('sale state is independent of publication and positive ALTEA release is server controlled',()=>{
 const next={entityType:'TRANSFER',active:true,status:'PUBLISHED',customerVisible:true,operations:{bookingAvailable:true,inventorySalesControlVersion:'ALTEA_V1'}};
 const prior={status:'REVIEW',active:true,customer_visible:false,operations:{}};
 assert.deepEqual(keepInventorySaleState(next,prior).operations,{bookingAvailable:false});
 assert.equal(keepInventorySaleState({...next,entityType:'HOTEL'},prior).operations.bookingAvailable,false);
 assert.throws(()=>keepInventorySaleState(next,{...prior,status:'PUBLISHED',customer_visible:true}),/Release for sale/);
 const released={...prior,status:'PUBLISHED',customer_visible:true,operations:{bookingAvailable:true,inventorySalesControlVersion:'ALTEA_V1'}};
 assert.equal(keepInventorySaleState({...next,operations:{bookingAvailable:false}},released).operations.bookingAvailable,true);
});

test('ALTEA release rejects unverifiable price, capacity and local cutoff while keeping booking flags separate',()=>{
 const instant=Date.parse('2027-01-03T08:00:00Z');
 const transfer={id:'route',active:true,customerVisible:true,alteaVisible:true,entityType:'TRANSFER',status:'PUBLISHED',
   parentEntityId:'area',source:'SKANDI',details:{timezone:'Europe/Stockholm',airportId:'airport',airportIata:'LLA',direction:'INBOUND',vehicleCapacity:4,areaId:'area',meetingPoint:'Arrivals'},
   commercial:{currency:'SEK',priceBasis:'PER_PERSON_ONE_WAY'},operations:{ruleDraft:{staffing:{operation:'SKANDI_OWN_BUS'}}}};
 const departure={id:'line',entity_id:'route',service_date:'2027-01-03',start_time:'13:00',status:'OPEN',available:4,public_price:25,currency:'SEK',booking_cutoff_hours:2,price_basis:'PER_PERSON_ONE_WAY',capacity_total:4};
 const review=(change,now=instant)=>inventoryCommercialReleaseReadiness(transfer,[{...departure,...change}],now);
 assert.equal(review({}).ready,true);
 assert.equal(review({}).released,false);
 assert.equal(review({currency:'EUR'}).ready,false);
 assert.equal(review({stop_sale:true}).ready,false);
 assert.equal(review({public_price:null}).ready,false);
 assert.equal(review({child_price:20}).ready,false);
 assert.equal(review({capacity_total:5}).ready,false);
 assert.equal(review({start_time:'12:00'},Date.parse('2027-01-03T09:00Z')).ready,false);
 assert.equal(inventoryDepartureInstant('2026-03-29','02:30','Europe/Stockholm'),null);
 assert.equal(inventoryDepartureInstant('2026-10-25','02:30','Europe/Stockholm'),Date.parse('2026-10-25T00:30:00Z'));
});

test('private inventory drafts exclude controlled fields and remain staff scoped',async()=>{
 const calls=[];
 const ctx=vm.createContext({...base,isUuid:x=>x==='staff'||x==='draft',
   MASTER_TYPES:new Set(['HOTEL']),REFERENCE_TYPES:new Set(),actorId:s=>s.profile.id,qeq:x=>'eq.'+x,now:()=> '2026-12-09T20:30:00Z',
   requireInventoryAccess:async input=>{assert.equal(input.write,true);return {profile:{id:'staff'}}},
   select:async(table,query)=>{calls.push(query);return [{bundle_revision:'a'.repeat(64),draft_revision:'draft',changes:{record:{name:'Draft'}}}]}
 });
 vm.runInContext(['staffInventoryDraftTarget','staffInventoryDraftChanges','getInventoryStoredDraftCore'].map(functionCode).join('\n'),ctx);
 const changes=ctx.staffInventoryDraftChanges({record:{id:'changing-id',name:'Revised',payload:{duffel:'private'},
   details:{duffel:'private',checkinTime:'15:00'},operations:{bookingAvailable:true,inventorySalesControlVersion:'ALTEA_V1',requestOnly:true},
   publication:{verification:{scope:'secret'},fieldVerification:{},owner:'Editorial'}}});
 assert.deepEqual(JSON.parse(JSON.stringify(changes)),{record:{name:'Revised',details:{checkinTime:'15:00'},operations:{requestOnly:true},publication:{owner:'Editorial'}}});
 const stale=await ctx.getInventoryStoredDraftCore({id:'hotel',entityType:'HOTEL',bundleRevision:'b'.repeat(64),owner:'another'});
 assert.equal(calls[0].agent_user_id,'eq.staff');
 assert.equal(stale.draft.compatible,false);
 assert.equal(stale.draft.changes,null);
 const matching=await ctx.getInventoryStoredDraftCore({id:'hotel',entityType:'HOTEL',bundleRevision:'a'.repeat(64)});
 assert.equal(matching.draft.changes.record.name,'Draft');
});


test('bulk translation preview skips edited and untracked fields and applies only the approved revision',async()=>{
 const writes=[];
 const snapshot={primary:{entity_type:'HOTEL',status:'REVIEW'},localized:[
   {id:'en',language:'EN',title:'New title',eyebrow:'Location',short_description:'New introduction',full_description:'Latest details'},
   {id:'sv',language:'SV',title:'Tidigare titel',short_description:'Handskriven text',full_description:'Manuellt granskat innehåll',content:{verifiedByEditor:true,
     translationReviewSource:{title:{source:'Previous title',target:'Tidigare titel'},shortDescription:{source:'Previous intro',target:'Tidigare intro'}}}}
 ]};
 const ctx=vm.createContext({...base,MASTER_TYPES:new Set(['HOTEL']),REFERENCE_TYPES:new Set(),
   actorId:()=>null,readInventoryWriteSnapshot:async()=>snapshot,inventoryBundleRevision:()=>'revision',
   requireInventoryAccess:async input=>assert.equal(input.write,true),
   translateInventoryContentCore:async input=>{assert.deepEqual(Object.keys(input.source),['title','eyebrow']);return{translated:{title:'Ny titel',eyebrow:'Plats'}}},
   commitInventoryPlan:async(session,plan)=>writes.push(plan)
 });
 const mapping=ast.body.find(x=>x.type==='VariableDeclaration'&&x.declarations[0].id.name==='LOCALIZED_DB_FIELDS');
 vm.runInContext([code.slice(mapping.start,mapping.end),...['localizedList','localizedBody','stableProviderValue','inventoryConcurrentEdit','inventoryTranslationError',
   'inventoryTranslationStructure','planInventoryTranslation','readBulkInventoryTranslation','previewBulkInventoryTranslationCore','applyBulkInventoryTranslationCore'].map(functionCode)].join('\n'),ctx);
 const target={id:'hotel',entityType:'HOTEL',language:'SV'};
 const preview=await ctx.previewBulkInventoryTranslationCore(target);
 assert.equal(preview.fields.length,2);
 assert.equal(writes.length,0);
 await assert.rejects(ctx.applyBulkInventoryTranslationCore({...target,revision:'stale',proposed:preview.proposed,approved:true}),/INVENTORY_RECORD_CHANGED/);
 await assert.rejects(ctx.applyBulkInventoryTranslationCore({...target,revision:preview.revision,proposed:preview.proposed}),/INVENTORY_TRANSLATION_FAILED/);
 const result=await ctx.applyBulkInventoryTranslationCore({...target,revision:preview.revision,proposed:preview.proposed,approved:true});
 assert.equal(result.fields,2);
 assert.equal(writes.length,1);
 const entry=writes[0].changes[0];
 assert.equal(entry.method,'PATCH');
 assert.equal(entry.id,'sv');
 assert.equal(entry.body.title,'Ny titel');
 assert.equal(entry.body.short_description,'Handskriven text');
 assert.equal(entry.body.full_description,'Manuellt granskat innehåll');
 assert.equal(entry.body.content.verifiedByEditor,true);
 assert.deepEqual(JSON.parse(JSON.stringify(entry.body.content.translationReviewSource.title)),{source:'New title',target:'Ny titel'});
 assert.equal(writes[0].payload.action,'BULK_TRANSLATION_APPROVED');
});
