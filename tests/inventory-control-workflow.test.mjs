import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import {createRequire} from 'node:module';
import test from 'node:test';
import vm from 'node:vm';

const require=createRequire(new URL('../scripts/package.json',import.meta.url));
const {parse}=require('acorn');
const read=path=>fs.readFile(new URL('../'+path,import.meta.url),'utf8');
const ui=await read('altea-embeds/inventory-control/skandi-inventory-control.js');
const backend=await read('src/backend/SKANDI_CORE/inventory.js');
const text=value=>String(value??'');
const object=value=>value&&typeof value==='object'&&!Array.isArray(value)?value:{};

function loadDeclarations(source,names,globals){
  const declarations=parse(source,{ecmaVersion:'latest',sourceType:'module'}).body
    .map(node=>node.type==='ExportNamedDeclaration'?node.declaration:node)
    .filter(node=>node&&names.includes(node.id?.name||node.declarations?.[0]?.id?.name));
  assert.equal(declarations.length,names.length);
  const context=vm.createContext(globals);
  vm.runInContext(declarations.map(node=>source.slice(node.start,node.end)).join('\n'),context);
  return context;
}
const plain=value=>JSON.parse(JSON.stringify(value));

test('room workflow uses stable links and saved supplier property IDs',()=>{
  const {physicalRoomFor,hotelProviderPropertyId,nextHotelRateCode}=loadDeclarations(ui,
    ['physicalRoomFor','hotelProviderPropertyId','nextHotelRateCode'],{text});
  const rooms=[{id:'room-a',code:'TWIN'},{id:'room-b',code:'FAM'}];
  assert.equal(physicalRoomFor(rooms,'room-a'),rooms[0]);
  assert.equal(physicalRoomFor(rooms,'TWIN'),rooms[0]);
  assert.equal(physicalRoomFor([...rooms,{id:'room-c',code:'TWIN'}],'TWIN'),null);
  assert.equal(hotelProviderPropertyId({amadeusHotelId:'ABC12345',providerAccommodationId:'not-an-amadeus-id'},'AMADEUS'),'ABC12345');
  assert.equal(hotelProviderPropertyId({providerAccommodationId:'unknown-provider'},'DUFFEL'),'');
  assert.equal(nextHotelRateCode([{code:'TWIN-R1'}],{code:'Twin'}),'TWIN-R2');
});

test('airport facilities offer only uniquely named recorded terminals and retain the source narrative',()=>{
  const {savedGuideRows,guideRow,airportTerminalOptions,airportTerminalInUse}=loadDeclarations(ui,
    ['parseStructuredInput','savedGuideRows','guideRow','airportTerminalOptions','airportTerminalInUse','AIRPORT_SERVICE_ROW_FIELDS'],{text});
  const details={terminalsJson:['{"terminal":"T2","name":"Terminal 2"}',{terminal:'T5'},{terminal:'T5'}],
    lounges:[{name:'Guest lounge',terminal:'T2'}]};
  assert.deepEqual(plain(airportTerminalOptions(details)),[{value:'T2',label:'T2 · Terminal 2'}]);
  assert.equal(airportTerminalInUse(details,'T2'),true);
  assert.equal(airportTerminalInUse(details,'T5'),false);
  assert.deepEqual(plain(savedGuideRows('Previously recorded guidance')),['Previously recorded guidance']);
  assert.deepEqual(plain(guideRow('Previously recorded guidance','description')),{description:'Previously recorded guidance'});
});

test('workspace finder ranks exact identifiers and finds records and aircraft',()=>{
  const {findInventoryRecords}=loadDeclarations(ui,['findInventoryRecords'],{text});
  const boot={
    records:[
      {id:'hotel',entityType:'HOTEL',name:'Hôtel Central',code:'HOTEL',sourceReference:'acc_central'},
      {id:'airport',entityType:'AIRPORT',name:'Central Airport',code:'CTY'},
      {id:'city',entityType:'CITY',name:'Örebro',code:'ORB'}
    ],
    aircraft:[{id:'aircraft',aircraftCode:'A321',aircraftName:'Airbus A321',airlineCode:'SK'}]
  };
  assert.deepEqual(plain(findInventoryRecords(boot,'acc_central')).map(row=>row.id),['hotel']);
  assert.deepEqual(plain(findInventoryRecords(boot,'hotel central')).map(row=>row.id),['hotel']);
  assert.deepEqual(plain(findInventoryRecords(boot,'orebro')).map(row=>row.id),['city']);
  assert.deepEqual(plain(findInventoryRecords(boot,'A321')).map(row=>row.type),['AIRCRAFT']);
  assert.equal(findInventoryRecords(boot,'c').length,0);
});

test('QA findings open the existing specialist section for each record type',()=>{
  const {inventoryIssueGroups,openInventoryIssue}=loadDeclarations(ui,['inventoryIssueGroups','openInventoryIssue'],{});
  const groups=inventoryIssueGroups({
    cabinSeatMismatches:[{id:'aircraft',name:'A321'}],
    aircraftWithoutViews:[{id:'another-aircraft',name:'A319'}],
    publicRecordsWithoutMedia:[{id:'hotel',type:'HOTEL',name:'Hotel'},{id:'place',type:'CITY',name:'Town'}]
  });
  const opened=[];
  for(const group of groups)for(const row of group.rows)openInventoryIssue(group,row,item=>opened.push(plain(item)));
  assert.deepEqual(opened.map(item=>[item.id,item.type,item.section]),[
    ['aircraft','AIRCRAFT','cabins'],['another-aircraft','AIRCRAFT','walkaround'],['hotel','HOTEL','CMS'],['place','CITY','media']
  ]);
});

test('fill-missing translation preserves manual fields and accepts only requested values',()=>{
  const {inventoryTranslationInput,mergeInventoryTranslation}=loadDeclarations(ui,[
    'TRANSLATABLE_FIELDS','hasLocalizedText','inventoryTranslationInput','mergeInventoryTranslation'
  ],{});
  const source={title:'Airport',shortDescription:'A short description',highlights:['Airport trains']};
  const draft={language:'SV',title:'Manuellt namn',shortDescription:' ',highlights:['Anpassad punkt']};
  const input=inventoryTranslationInput(source,draft,true);
  assert.deepEqual(plain(input),{shortDescription:source.shortDescription});
  assert.deepEqual(plain(mergeInventoryTranslation(draft,input,{shortDescription:'Kort beskrivning',title:'Unexpected'},true)),{
    ...draft,shortDescription:'Kort beskrivning'
  });
  assert.equal(mergeInventoryTranslation({...draft,shortDescription:'Latest edit'},input,{shortDescription:'Generated'},true).shortDescription,'Latest edit');
  assert.equal(mergeInventoryTranslation(draft,inventoryTranslationInput(source,draft,false),{
    title:'Flygplats',shortDescription:'Kort beskrivning',highlights:['Flygplatståg']
  },false).title,'Flygplats');
});

test('supplier refresh preview is read-only and rejects a changed proposal before save',async()=>{
  const calls=[];
  const record={id:'hotel',source:'DUFFEL',sourceReference:'acc_1',updatedAt:'2026-11-30T08:00:00Z',
    details:{rating:4,address:{city:'Local override'}},
    payload:{duffel:{normalized:{id:'acc_1',name:'Old hotel',rating:3},fetchedAt:'2026-11-28T08:00:00Z'}}};
  let provider={id:'acc_1',name:'New hotel',rating:5,reviewScore:9,location:{address:{city:'Supplier city'}}};
  const context=loadDeclarations(backend,[
    'providerSnapshot','providerDetails','providerPayload','defaultProviderCatalog','mergeProviderIntoExisting','providerSuggestedFields',
    'readInventoryProviderRefresh','stableProviderValue','supplierInventoryComparison','comparableSupplierRating','providerRefreshReview','previewInventoryProviderRefreshCore','refreshInventoryProviderResourceCore'
  ],{
    createHash, object, array:value=>Array.isArray(value)?value:[], clean:text, upper:value=>text(value).toUpperCase(),
    now:()=>new Date().toISOString(), PROVIDER_IMPORT_TYPES:new Set(['HOTEL']),
    requireInventoryAccess:async input=>calls.push(['auth',input.write]),
    getInventoryRecordCore:async()=>({record}),
    providerResource:async()=>({item:provider,raw:{internal:'excluded'}}),
    saveInventoryBundleCore:async input=>{calls.push(['save',input.bundle.record]);return{ok:true,bundle:input.bundle}},
    audit:async()=>calls.push(['audit'])
  });
  const request={id:'hotel',entityType:'HOTEL'};
  const preview=await context.previewInventoryProviderRefreshCore(request);
  assert.deepEqual(calls,[['auth',true]]);
  assert.equal(preview.changes.find(row=>row.field==='name').after,'New hotel');
  assert.ok(preview.filledFields.includes('reviewScore'));
  assert.ok(!preview.filledFields.includes('rating'));
  assert.ok(!preview.filledFields.includes('address'));
  assert.ok(!JSON.stringify(preview).includes('excluded'));

  provider={...provider,reviewScore:10};
  await assert.rejects(context.refreshInventoryProviderResourceCore({...request,expectedReview:preview.revision}),{
    message:'INVENTORY_PROVIDER_REVIEW_CHANGED'
  });
  assert.ok(!calls.some(call=>call[0]==='save'));
  const fresh=await context.previewInventoryProviderRefreshCore(request);
  assert.equal((await context.refreshInventoryProviderResourceCore({...request,expectedReview:fresh.revision})).ok,true);
  const saved=calls.find(call=>call[0]==='save')[1];
  assert.equal(saved.details.rating,4);
  assert.equal(saved.details.address.city,'Local override');
  assert.equal(saved.details.reviewScore,10);
});


test('quality findings route to evidence and catalog reconciliation',()=>{
 const {inventoryIssueGroups,openInventoryIssue}=loadDeclarations(ui,['inventoryIssueGroups','openInventoryIssue'],{});
 const groups=inventoryIssueGroups({verificationRequired:[{id:'h',type:'HOTEL',section:'AUDIT'}],catalogMismatches:[{id:'h',type:'HOTEL',section:'MASTER'}],missingParents:[{id:'t',type:'TRANSFER',section:'relations'}]});
 const opened=[];for(const group of groups)for(const row of group.rows)openInventoryIssue(group,row,item=>opened.push(item.section));
 assert.deepEqual(opened,['AUDIT','MASTER','relations']);
});

test('inline verification invalidates changed values and handles unknown facts',()=>{
 const {verificationDraftState}=loadDeclarations(ui,['verificationDraftState'],{});
 const baseline={details:{checkinTime:'15:00'},publication:{fieldVerificationState:{'details.checkinTime':'VERIFIED'}}};
 assert.equal(verificationDraftState(baseline,baseline,'details.checkinTime'),'VERIFIED');
 assert.equal(verificationDraftState({...baseline,details:{checkinTime:'14:00'}},baseline,'details.checkinTime'),'CHANGED — REVIEW');
 assert.equal(verificationDraftState({...baseline,details:{}},baseline,'details.checkinTime'),'MISSING');
});


test('occupancy simulator never treats unknown limits as approval',()=>{
 const {occupancyResult}=loadDeclarations(ui,['occupancyResult'],{});
 const party={adults:2,children:1,infants:0};
 assert.equal(occupancyResult({maxGuests:2},party).state,'NO');
 assert.equal(occupancyResult({maxGuests:4,adults:2},party).state,'UNKNOWN');
 assert.equal(occupancyResult({maxGuests:4,adults:2,children:2},party).state,'REVIEW');
 assert.equal(occupancyResult({maxGuests:4,adults:2,children:2,occupancyCombinations:[party]},party).state,'YES');
 assert.equal(occupancyResult({maxGuests:4,occupancyCombinations:[{adults:2,children:0,infants:0}]},party).state,'NO');
});

test('distribution readiness requires a complete linked room, channel and active rate plan',()=>{
 const {hotelDistributionReadiness}=loadDeclarations(ui,['hotelDistributionReadiness'],{sellingRoomKey:row=>row.id||row.code||''});
 const details={rooms:[{id:'room',name:'Twin',maxGuests:2}],sellingRooms:[{id:'sell',name:'Twin selling',physId:'room'}],channels:[{id:'channel',provider:'DUFFEL',propId:'supplier-id'}],mappings:[{roomId:'sell',channelId:'channel',roomCode:'RM',rateCode:'RT'}]};
 const commercial={hotelRatePlans:[{code:'BB',sellingRoomId:'sell',channelId:'channel',board:'BB',flexibility:'SUPPLIER_TERMS',active:true}]};
 assert.equal(hotelDistributionReadiness(details,commercial)[0].reasons.length,0);
 assert.ok(hotelDistributionReadiness({...details,channels:[{...details.channels[0],active:false}]},commercial)[0].reasons.length);
 assert.ok(hotelDistributionReadiness({...details,mappings:[]},commercial)[0].reasons.length);
 assert.ok(hotelDistributionReadiness({...details,rooms:[]},commercial)[0].reasons.length);
});

test('translation refresh targets missing and changed English fields, not untracked or manually edited translations',()=>{
 const ctx=loadDeclarations(ui,['TRANSLATABLE_FIELDS','hasLocalizedText','translationFieldState','inventoryTranslationInput','mergeInventoryTranslation'],{});
 const source={title:'New name',shortDescription:'Short',fullDescription:'Full',seoTitle:'SEO'};
 const existing={title:'Old translated name',shortDescription:'Manual copy',fullDescription:'Manual updated copy',content:{translationReviewSource:{title:{source:'Old name',target:'Old translated name'},fullDescription:{source:'Full',target:'Old translated copy'}}}};
 assert.equal(ctx.translationFieldState(source,existing,'title'),'CHANGED');
 assert.equal(ctx.translationFieldState(source,existing,'shortDescription'),'UNTRACKED');
 assert.equal(ctx.translationFieldState(source,existing,'fullDescription'),'EDITED');
 assert.deepEqual(plain(ctx.inventoryTranslationInput(source,existing,'changed')),{title:'New name',seoTitle:'SEO'});
 const result=ctx.mergeInventoryTranslation(existing,{title:'New name',seoTitle:'SEO'},{title:'New translated name',seoTitle:'Translated SEO'},'changed');
 assert.equal(result.title,'New translated name');
 assert.equal(result.shortDescription,'Manual copy');
});


test('transfer capacity findings select the dated inventory workspace',()=>{
 const {inventoryIssueGroups,openInventoryIssue}=loadDeclarations(ui,['inventoryIssueGroups','openInventoryIssue'],{});
 const group=inventoryIssueGroups({missingTransferDepartures:[{id:'transfer',type:'TRANSFER',section:'dated'}]}).find(x=>x.rows.length);
 let opened;openInventoryIssue(group,group.rows[0],item=>opened=plain(item));
 assert.equal(opened.id,'transfer');
 assert.equal(opened.section,'dated');
 assert.match(ui,/initialEntityId=\$\{activeTarget\?\.entityId\|\|""\}/);
});


test('IC-01 draft recovery requires an existing exact record revision and unchanged baseline',()=>{
 const {inventoryDraftKey,inventoryDraftCompatible}=loadDeclarations(ui,['inventoryDraftKey','inventoryDraftCompatible'],{});
 const baseline={record:{id:'h',entityType:'HOTEL',updatedAt:'rev1',name:'Hotel'},relations:[{id:'rel'}]};
 const entry={revision:'rev1',baseline:JSON.stringify(baseline)};
 assert.equal(inventoryDraftKey(baseline.record),'HOTEL:h');
 assert.equal(inventoryDraftKey({entityType:'HOTEL'}),'');
 assert.equal(inventoryDraftCompatible(entry,baseline),true);
 assert.equal(inventoryDraftCompatible(entry,{...baseline,record:{...baseline.record,updatedAt:'rev2'}}),false);
 assert.equal(inventoryDraftCompatible(entry,{...baseline,relations:[]}),false);
 assert.match(ui,/ownerStore\.current===store/);
});

test('IC-03 only identity or location changes trigger the recorded dependency review',()=>{
 const {inventoryImpactNeeded}=loadDeclarations(ui,['inventoryImpactNeeded'],{});
 const before={id:'hotel',name:'Hotel',code:'H',slug:'hotel',parentEntityId:'city',details:{website:'old'}};
 assert.equal(inventoryImpactNeeded(before,{...before,details:{website:'new'}}),false);
 assert.equal(inventoryImpactNeeded(before,{...before,name:'New hotel'}),true);
 assert.equal(inventoryImpactNeeded(before,{...before,parentEntityId:'area'}),true);
 assert.equal(inventoryImpactNeeded({},before),false);
});

test('IC-02/08 terminal and translation findings retain their actual record destinations',()=>{
 const {inventoryIssueGroups,openInventoryIssue}=loadDeclarations(ui,['inventoryIssueGroups','openInventoryIssue'],{});
 const groups=inventoryIssueGroups({terminalAssignmentsMissing:[{id:'a',type:'AIRPORT',section:'details'}],translationReviewRequired:[{id:'h',type:'HOTEL',section:'CMS'}],translationSourceMissing:[{id:'t',type:'TRANSFER',section:'content'}]});
 const opened=[];for(const group of groups)for(const row of group.rows)openInventoryIssue(group,row,x=>opened.push(x.section));
 assert.deepEqual(opened,['details','CMS','content']);
});


test('IC-01 selected historical SEO restoration changes draft only and leaves protected data untouched',()=>{
 const ctx=loadDeclarations(ui,['TRANSLATABLE_FIELDS','normalizeLocalized','inventoryEditorialRestoreTarget','restoreInventoryEditorialField'],{text});
 const draft={record:{id:'h',status:'PUBLISHED',seo:{title:'New',description:'Keep'},commercial:{currency:'SEK'},publication:{fieldVerification:{name:{digest:'x'}}}},localizedContent:[{language:'EN',seoTitle:'New',title:'Hotel'},{language:'SV',seoTitle:'Swedish'}]};
 const restored=ctx.restoreInventoryEditorialField(draft,{path:'seo.title',before:'Old'});
 assert.equal(restored.record.seo.title,'Old');
 assert.equal(restored.localizedContent[0].seoTitle,'Old');
 assert.equal(restored.localizedContent[1].seoTitle,'Swedish');
 assert.equal(restored.record.seo.description,'Keep');
 assert.deepEqual(plain(restored.record.publication),draft.record.publication);
 assert.equal(draft.record.seo.title,'New');
 assert.equal(ctx.restoreInventoryEditorialField(draft,{path:'status',before:'HIDDEN'}),draft);
});


test('IC-06 occupancy distinguishes confirmed equipment, insufficient limits and unknown legacy equipment',()=>{
 const {occupancyResult}=loadDeclarations(ui,['occupancyResult'],{});
 const party={adults:2,children:1,infants:1,extraBeds:1,cots:1};
 const room={maxGuests:4,extraBeds:1,cots:1,occupancyCombinations:[party]};
 assert.equal(occupancyResult(room,party).state,'YES');
 assert.equal(occupancyResult({...room,cots:0},party).state,'NO');
 assert.equal(occupancyResult({...room,cots:null},party).state,'UNKNOWN');
 assert.equal(occupancyResult({...room,occupancyCombinations:[{adults:2,children:1,infants:1}]},party).state,'UNKNOWN');
});

test('IC-01 a localized field restores only that language and never edits saved data',()=>{
 const ctx=loadDeclarations(ui,['TRANSLATABLE_FIELDS','normalizeLocalized','inventoryEditorialRestoreTarget','restoreInventoryEditorialField'],{text});
 const draft={record:{seo:{title:'Current'}},localizedContent:[{language:'EN',shortDescription:'Keep'},{language:'SV',shortDescription:'Ny'}]};
 const restored=ctx.restoreInventoryEditorialField(draft,{path:'localized.SV.shortDescription',before:'Tidigare'});
 assert.equal(restored.localizedContent[0].shortDescription,'Keep');
 assert.equal(restored.localizedContent[1].shortDescription,'Tidigare');
 assert.equal(draft.localizedContent[1].shortDescription,'Ny');
 assert.equal(restored.record,draft.record);
 assert.equal(ctx.restoreInventoryEditorialField(draft,{path:'localized.SV.content',before:'Protected'}),draft);
});


test('IC-05 detects duplicate asset assignments within a placement and allows reuse across placements',()=>{
 const {inventoryMediaPlacementDuplicates}=loadDeclarations(ui,['inventoryMediaPlacementDuplicates'],{});
 const card={role:'CARD',assetId:'image-a',url:'https://example.test/img'};
 const byId={...card,url:'https://example.test/alternative'};
 const byUrl={role:card.role,url:card.url};
 assert.deepEqual(plain(inventoryMediaPlacementDuplicates([card,{...card,role:'HERO'},byId,byUrl])),[byId,byUrl]);
});


test('IC-02 review links preserve field and terminal focus for exact QA findings',()=>{
 const {inventoryIssueGroups,openInventoryIssue}=loadDeclarations(ui,['inventoryIssueGroups','openInventoryIssue'],{});
 const expired={id:'hotel',type:'HOTEL',section:'AUDIT',fieldPath:'details.checkinTime'};
 const missing={id:'airport',type:'AIRPORT',section:'details',fieldPath:'details.terminalAirlineAssignments',terminalCode:'T5'};
 const groups=inventoryIssueGroups({expiredVerification:[expired],terminalAssignmentsMissing:[missing]});
 const opened=[];
 for(const group of groups)for(const row of group.rows)openInventoryIssue(group,row,item=>opened.push(plain(item)));
 assert.deepEqual(opened,[expired,missing]);
 assert.match(ui,/fieldPath:row\.fieldPath,terminalCode:row\.terminalCode,bundle/);
 assert.match(ui,/initialField=\$\{active===target\?\.bundle\?target\.fieldPath/);
});


test('IC-02 conflict bundles use distinct actions so older Wix backends cannot treat a conflict as verification',async()=>{
 const {inventoryEvidenceBundleAction}=loadDeclarations(ui,['inventoryEvidenceBundleAction'],{});
 assert.equal(inventoryEvidenceBundleAction(undefined,true),'INVENTORY_V9_VALIDATE_BUNDLE');
 assert.equal(inventoryEvidenceBundleAction({action:'ATTEST'},false),'INVENTORY_V9_SAVE_BUNDLE');
 assert.equal(inventoryEvidenceBundleAction({action:'CONFLICT'},true),'INVENTORY_V9_VALIDATE_CONFLICT_BUNDLE');
 assert.equal(inventoryEvidenceBundleAction({action:'CONFLICT'},false),'INVENTORY_V9_SAVE_CONFLICT_BUNDLE');
 assert.match(ui,/canRecordConflict=\$\{boot\.evidenceConflictActions===true\}/);
 const facade=await read('src/backend/SKANDI_CORE/inventory.web.js');
 assert.match(facade,/INVENTORY_V9_VALIDATE_CONFLICT_BUNDLE:\s*action\("INVENTORY_V9_VALIDATION", validateInventoryBundleCore\)/);
 assert.match(facade,/INVENTORY_V9_SAVE_CONFLICT_BUNDLE:\s*action\("INVENTORY_V9_SAVED", saveInventoryBundleCore/);
});

test('supplier reconciliation distinguishes unknown ratings, equivalent units and conflicting facts',()=>{
 const {supplierInventoryComparison}=loadDeclarations(backend,['comparableSupplierRating','supplierInventoryComparison'],{});
 const record={source:'DUFFEL',sourceReference:'acc_1',entityType:'HOTEL',name:'Nordic Hotel',
   details:{address:{line1:'Main Street 47'},checkinTime:'15:00',guestRating:3.6,guestRatingScale:5}};
 const supplier={id:'acc_1',name:'Nordic Hotel',location:{address:{lineOne:'main street 47'}},checkInInformation:{check_in_after_time:'14:00:00'},reviewScore:7.2};
 const map=(item,snapshot)=>Object.fromEntries(supplierInventoryComparison(item,snapshot).map(row=>[row.fieldPath,row.decision]));
 assert.deepEqual(map(record,supplier),{name:'Match','details.address':'Match','details.checkinTime':'Review','details.checkoutTime':'Unknown','details.guestRating':'Equivalent'});
 assert.equal(map({...record,details:{...record.details,guestRatingScale:null}},supplier)['details.guestRating'],'Unknown');
 assert.deepEqual(map(record,{...supplier,id:'unlinked'}),{});
});


test('every existing Inventory record entry point passes sales and recovery support from the authenticated bootstrap',()=>{
 const editors=ui.split('<${RecordEditor}').slice(1).map(segment=>segment.split('/>')[0]);
 assert.equal(editors.length,2);
 for(const editor of editors){
   assert.ok(editor.includes('canReviewSales=${boot.inventorySalesReview===true}'));
   assert.ok(editor.includes('canKeepDraft=${boot.staffDraftRecovery===true}'));
 }
});
