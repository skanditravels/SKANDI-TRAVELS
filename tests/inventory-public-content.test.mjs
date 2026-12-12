import { inventoryCatalogTier } from '../src/backend/SKANDI_CORE/inventoryRanking.js';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import * as routes from '../src/public/siteMap.js';
import * as inventoryMedia from '../src/public/inventoryMedia.js';
import {airportServiceDetails,publicTerminalAirlines,projectAirportServiceRows} from '../src/backend/SKANDI_CORE/inventoryTravelGuide.js';

const require=createRequire(new URL('../scripts/package.json',import.meta.url));
const {JSDOM}=require('jsdom');
const {parse}=require('acorn');
const source=name=>fs.readFile(new URL('../'+name,import.meta.url),'utf8');
const withoutImports=code=>code.replace(/^import .+;$/gm,'').replace(/^export /gm,'');

test('Inventory structured editors preserve nested values instead of serializing them',async()=>{
  const text=await source('altea-embeds/inventory-control/skandi-inventory-control.js');
  const tree=parse(text,{ecmaVersion:'latest',sourceType:'module'});
  const names=['parseStructuredInput','normalizeStructuredRows'];
  const code=names.map(name=>{const n=tree.body.find(x=>x.type==='FunctionDeclaration'&&x.id.name===name);assert.ok(n);return text.slice(n.start,n.end)}).join('\n');
  const context=vm.createContext({JSON});
  vm.runInContext(`${code}\nthis.inspect={parseStructuredInput,normalizeStructuredRows}`,context);
  assert.equal(context.inspect.parseStructuredInput('[{"month":"July"}]')[0].month,'July');
  const rows=context.inspect.normalizeStructuredRows({first:{text:'hello'}},[{path:'name'},{path:'description'}]);
  assert.equal(rows[0].description.text,'hello');
  assert.equal(typeof rows[0].description,'object');
});

test('hotel projection keeps localised details, images, units and assigned airport',async()=>{
  const airport={id:'airport-1',entityType:'AIRPORT',code:'ARN',name:'Arlanda',details:{}};
  const h={id:'hotel-1',entityType:'HOTEL',name:'Hotel One',details:{nearestAirportId:'airport-1',providerAccommodationId:'acc_123',distanceToBeach:1.5,address:{line1:'Main St 2',line2:'Floor 1'},postalCode:'123',city:'Town',facilities:['Wi-Fi','Pool'],boardOptions:['Breakfast'],checkinTime:'15:00',checkoutTime:'11:00',petsAllowed:false,rooms:[{code:'STD',name:'Standard',roomType:'City view',description:'A quiet room',maxGuests:2}]},localized:[{language:'EN',highlights:['Central'],included:['Breakfast'],notIncluded:['Parking']}],media:[{url:'https://example.com/hotel.jpg',role:'HERO',altText:'Front',caption:'The hotel'}]};
  const context=vm.createContext({...routes,...inventoryMedia,URLSearchParams});
  vm.runInContext(withoutImports(await source('src/public/destinationContent.js')),context);
  const page=context.createDestinationContent(()=>[h,airport]).hotelPage(h,'EN');
  assert.equal(page.flightsAvailable,true);
  assert.equal(page.locationTransfer.beachDistance,'1.5 km');
  assert.equal(page.locationTransfer.address,'Main St 2, Floor 1, 123, Town');
  assert.equal(page.highlights[0],'Central');
  assert.equal(page.facilities[1],'Pool');
  assert.equal(page.policies.petsAllowed,false);
  assert.equal(page.rooms[0].roomType,'City view');
  assert.equal(page.galleryMedia[0].alt,'Front');
});

test('hotel room galleries resolve physical and selling links and sort primary images first',async()=>{
  const hotel={entityType:'HOTEL',details:{
    rooms:[
      {id:'r1',code:'STD',name:'Standard Twin',image:'https://example.com/fallback.jpg'},
      {id:'r2',code:'FAM',name:'Family',photo:'https://example.com/family.jpg'}
    ],
    sellingRooms:[{id:'s1',code:'ADV',key:'s1-stable',physId:'STD'},{id:'s2',physId:'missing'}]
  },media:[
    {url:'https://example.com/hotel.jpg',role:'HERO'},
    {url:'https://example.com/general.jpg',payload:{roomLink:'s2'}},
    {url:'https://example.com/inactive.jpg',payload:{roomLink:'r1'},active:false},
    {url:'https://example.com/not-a-photo',payload:{roomLink:'r1'},media_type:'VIDEO'},
    {url:'https://example.com/twin.jpg',room_link:'standard_twin',sortOrder:5},
    {url:'https://example.com/window.jpg',roomLink:'STD',sortOrder:20},
    {url:'https://example.com/chair.jpg',roomLink:'ADV',sortOrder:3},
    {url:'https://example.com/desk.jpg',payload:{roomLink:'s1-stable'},role:'ROOM',isPrimary:true,sortOrder:22},
    {url:'https://example.com/bed.jpg',payload:{roomLink:'s1'},role:'PRIMARY',sortOrder:24},
    {url:'https://example.com/primary.jpg',room_link:'r1',is_primary:true,alt_text:'Bed and window',caption:'A twin room',role:'ROOM',sort_order:21}
  ]};
  const context=vm.createContext({...routes,...inventoryMedia,URLSearchParams});
  vm.runInContext(withoutImports(await source('src/public/destinationContent.js')),context);
  const content=context.createDestinationContent(()=>[hotel]);
  const [twin,family]=content.hotelPage(hotel,'EN').rooms;
  assert.deepEqual(JSON.parse(JSON.stringify(twin.gallery)),[
    {url:'https://example.com/primary.jpg',alt:'Bed and window',caption:'A twin room',primary:true,role:'ROOM',sortOrder:21},
    {url:'https://example.com/desk.jpg',alt:'',caption:'',primary:true,role:'ROOM',sortOrder:22},
    {url:'https://example.com/bed.jpg',alt:'',caption:'',primary:true,role:'PRIMARY',sortOrder:24},
    {url:'https://example.com/chair.jpg',alt:'',caption:'',primary:false,role:'',sortOrder:3},
    {url:'https://example.com/twin.jpg',alt:'',caption:'',primary:false,role:'',sortOrder:5},
    {url:'https://example.com/window.jpg',alt:'',caption:'',primary:false,role:'',sortOrder:20}
  ]);
  assert.equal(twin.image,twin.gallery[0].url);
  assert.equal(family.gallery.length,0);
  assert.equal(family.image,'https://example.com/family.jpg');
});

test('Destination Flow recovers room links only for media already in the published hotel catalog',async()=>{
  const assetId='00000000-0000-4000-8000-000000000001';
  const wrongOwnerId='00000000-0000-4000-8000-000000000002';
  const otherAssetId='00000000-0000-4000-8000-000000000003';
  const hotelId='00000000-0000-4000-8000-000000000010';
  const hotel={id:hotelId,entity_type:'HOTEL',details:{skandiTier:'SELECT',rooms:[{code:'STD'}]},media:[
    {id:assetId,url:'https://example.com/room.jpg'},{id:wrongOwnerId,url:'https://example.com/stale.jpg'}
  ]};
  const country={id:'country',entity_type:'COUNTRY',media:[{id:otherAssetId}]};
  const requests=[];
  let fail=false;
  const restRequest=async request=>{
    requests.push(request);
    if(request.table==='inventory_public_entities_v')return structuredClone([hotel,country]);
    if(fail)throw new Error('Database unavailable');
    if(request.table==='inventory_catalog_entries')return [{target_entity_id:hotelId,catalog_type:'SKANDI_COLLECTION',partner_tier:'Signature Collection',active:true}];
    return [
      {id:assetId,entity_id:hotelId,legacy_room_link:'STD',payload:{private:'never expose'}},
      {id:wrongOwnerId,entity_id:'other-hotel',room_link:'wrong'},
      {id:otherAssetId,entity_id:'country',room_link:'unrelated'}
    ];
  };
  const context=vm.createContext({restRequest,inventoryCatalogTier,console:{error() {}}});
  vm.runInContext(withoutImports(await source('src/backend/SKANDI_CORE/destinationFlow.js')),context);
  const result=await context.getDestinationFlowCatalogCore();
  assert.equal(result.ok,true);
  assert.deepEqual(JSON.parse(JSON.stringify(requests.find(item=>item.table==="inventory_media_assets"))),{
    table:'inventory_media_assets',query:{
      select:'id,entity_id,room_link:payload->>roomLink,legacy_room_link:payload->>room_link',
      id:`in.(${assetId},${wrongOwnerId})`,active:'eq.true',media_type:'eq.IMAGE'
    }
  });
  assert.equal(result.records[0].catalogTier,'SIGNATURE');
  assert.equal(result.records[0].details.skandiTier,'SIGNATURE');
  assert.deepEqual(result.records[0].media[0],{...hotel.media[0],roomLink:'STD'});
  assert.equal(result.records[0].media[1].roomLink,undefined);
  assert.equal(result.records[1].media[0].roomLink,undefined);
  fail=true;
  const fallback=await context.getDestinationFlowCatalogCore({force:true});
  assert.equal(fallback.ok,true);
  assert.deepEqual(fallback.records[0].media,hotel.media);
  assert.equal(fallback.records[0].details.skandiTier,"");
});

test('Inventory room links track selling configurations and preserve physical associations',async()=>{
  const code=await source('altea-embeds/inventory-control/skandi-inventory-control.js');
  const tree=parse(code,{ecmaVersion:'latest',sourceType:'module'});
  const names=['sellingRoomKey','roomLinkOptions','withRoomLink','physicalRoomOptions','renamePhysicalRoom'];
  const functions=tree.body.filter(node=>names.includes(node.id?.name)).map(node=>code.slice(node.start,node.end));
  const context=vm.createContext({text:value=>String(value??'')});
  vm.runInContext(functions.join('\n'),context);
  const options=(rooms,value)=>Array.from(context.roomLinkOptions(rooms,value));
  const selling=[{id:'s1',name:'Twin',physId:'STD'},{code:'S2',name:'Double',physId:'DBL'}];
  assert.deepEqual(options(selling,'s1').map(option=>option.value),['','s1','S2']);
  const updated=[{...selling[0],name:'Twin with breakfast'},{key:'s3',name:'Suite',physId:'suite'}];
  assert.deepEqual(options(updated,'s1').map(option=>option.label),['No room link','Twin with breakfast','Suite']);
  assert.equal(options(updated,'S2').at(-1).disabled,true);
  const linked=context.withRoomLink({room_link:'STD',payload:{room_link:'STD',tag:'photo'}},'s1');
  assert.equal(JSON.stringify(linked),JSON.stringify({payload:{tag:'photo',roomLink:'s1'}}));
  assert.equal(context.withRoomLink(linked,'').payload.roomLink,'');

  const rooms=[{code:'STD',name:'Standard'},{id:'dbl',code:'DBL'}];
  assert.deepEqual(Array.from(context.physicalRoomOptions(rooms,'DBL'),option=>option.value),['','STD','DBL']);
  const details=context.renamePhysicalRoom({rooms,sellingRooms:selling},0,'',()=> 'std-id');
  assert.equal(details.sellingRooms[0].physId,'std-id');
  assert.equal(details.sellingRooms[1].physId,'DBL');
  const renamed=context.renamePhysicalRoom(details,0,'TWN',()=> 'unused');
  assert.equal(renamed.rooms[0].id,'std-id');
  assert.equal(renamed.sellingRooms[0].physId,'std-id');
  assert.equal(context.physicalRoomOptions(renamed.rooms,'std-id')[1].label,'TWN · Standard');
  assert.equal(context.physicalRoomOptions(renamed.rooms.slice(1),'std-id').at(-1).disabled,true);
});

test('hotel page renders structured content as readable labelled details',async t=>{
  const base='skandi-embeds/hotel-list/skandi-hotel-list';
  const dom=new JSDOM(await source(base+'.html'),{runScripts:'outside-only',url:'https://example.test'});t.after(()=>dom.window.close());
  const w=dom.window,sent=[];w.postMessage=message=>sent.push(message);w.eval(await source(base+'.js'));
  const page={id:'h-1',name:'Hotel One',bookable:false,summary:'A stay',about:'A place',gallery:['https://example.com/h.jpg'],galleryMedia:[{url:'https://example.com/h.jpg',alt:'Hotel front',caption:'Entrance'}],facilities:['FREE_WIFI','Pool'],policies:{petsAllowed:false,checkIn:'15:00'},included:['Breakfast'],notIncluded:['Parking'],highlights:['Central'],rooms:[{name:'Standard',roomType:'City view',description:'A quiet room'}],food:{breakfast:'{"description":"Buffet"}'},locationTransfer:{beachDistance:'1.5 km'}};
  w.dispatchEvent(new w.MessageEvent('message',{source:w,data:{source:'SKANDI_WIX_PARENT',type:'HOTEL_DETAIL_DATA',requestId:sent.at(-1).requestId,payload:{page,routes:{...routes.SITE_MAP,...routes.APP_ROUTES}}}}));
  const detail=w.document.getElementById('hotelDetail');
  assert.match(detail.textContent,/Buffet/);assert.match(detail.textContent,/Pets allowedNo/);
  assert.match(detail.textContent,/Not included/);assert.match(detail.textContent,/1.5 km/);
  assert.ok(!detail.textContent.includes('[object Object]'));assert.ok(!detail.textContent.includes('{"description"'));
  assert.equal(detail.querySelector('.hs-gallery img').alt,'Hotel front');
  assert.match(detail.querySelector('.hs-room-card h3').textContent,/Standard/);
});

test('Travel Info receives public hotel details and omits operational fields',async()=>{
  const master={id:'h-1',entity_type:'HOTEL',name:'Hotel One',details:{address:{line1:'Main Street 2',line2:'Entrance B',privateNote:'private'},postalCode:'10001',facilities:['Pool','FREE_WIFI'],rooms:[{name:'Standard',description:'Comfortable',internalNotes:'private'}],checkinTime:'15:00',petsAllowed:false,internalNotes:'private'},localized:[{language:'EN',shortDescription:'A stay',highlights:['Central'],included:['Breakfast']},{language:'SV',shortDescription:''}],media:[]};
  const restRequest=async({table})=>table==='inventory_public_entities_v'?[master]:[];
  const ctx=vm.createContext({restRequest,URLSearchParams,...inventoryMedia});vm.runInContext(withoutImports(await source('src/backend/SKANDI_CORE/publicContentInventoryProjection.js')),ctx);
  const out=await ctx.applyInventoryAuthorityToTravelInfoCore({language:'SV',airlines:[],airports:[]});
  const hotel=out.hotels[0];
  assert.equal(hotel.summary,'A stay');assert.equal(hotel.address,'Main Street 2, Entrance B, 10001');assert.equal(hotel.sections.facilities.body[0],'Pool');assert.equal(hotel.sections.facilities.body[1],'FREE WIFI');
  assert.equal(hotel.sections.policies.body['Pets allowed'],false);
  assert.equal(hotel.sections.rooms.body[0].name,'Standard');
  assert.equal(hotel.sections.rooms.body[0].internalNotes,undefined);
  assert.equal(hotel.internalNotes,undefined);
  assert.match(hotel.path,/hotelId=h-1/);
});

test('Travel Info shares the selected brand asset while keeping card thumbnails separate from hero photos',async()=>{
  const suppliedLogo='https://assets.example/sas.svg',suppliedThumb='https://assets.example/sas-icon.svg';
  const customLogo='https://library.example/sas.svg',customThumb='https://library.example/sas-icon.svg';
  const view={
    AIRLINE:{ID:'sas',iataCode:'SK',Title:'SAS',media_assets:[
      {role:'LOGO',url:suppliedLogo,payload:{provider:'DUFFEL'},sortOrder:10},
      {role:'THUMBNAIL',url:suppliedThumb,sourceKind:'DUFFEL',sortOrder:20},
      {role:'LOGO',url:customLogo,sourceKind:'UPLOAD',sortOrder:300}
    ]},
    HOTEL:{id:'hotel',name:'Hotel Example',entity_type:'HOTEL',media:[
      {role:'THUMBNAIL',url:'https://assets.example/thumb.jpg'},
      {role:'THUMBNAIL',url:'https://library.example/thumb.jpg',sourceKind:'UPLOAD'},
      {role:'HERO',url:'https://assets.example/hero.jpg'}
    ]}
  };
  const restRequest=async({table})=>table==='travel_info_airlines'?[view.AIRLINE]:table==='inventory_public_entities_v'?[view.HOTEL]:[];
  const ctx=vm.createContext({restRequest,...inventoryMedia});
  vm.runInContext(withoutImports(await source('src/backend/SKANDI_CORE/publicContentInventoryProjection.js')),ctx);
  const project=()=>ctx.applyInventoryAuthorityToTravelInfoCore({airlines:[{id:'sas'}]});
  let projected=await project();
  assert.equal(projected.airlines[0].logo,customLogo);
  assert.equal(projected.airlines[0].logoIcon,customLogo);
  assert.equal(projected.airlines[0].heroImage,'');
  assert.equal(projected.hotels[0].thumbnail,'https://library.example/thumb.jpg');
  assert.equal(projected.hotels[0].heroImage,'https://assets.example/hero.jpg');
  view.AIRLINE.media_assets.push({role:'THUMBNAIL',url:customThumb,sourceKind:'UPLOAD',sortOrder:900});
  projected=await project();
  assert.equal(projected.airlines[0].logo,customLogo);
  assert.equal(projected.airlines[0].logoIcon,customThumb);
  view.AIRLINE.media_assets.splice(2);
  const fallback=(await project()).airlines[0];
  assert.equal(fallback.logo,suppliedLogo);
  assert.equal(fallback.logoIcon,suppliedThumb);
  const snapshot=inventoryMedia.referenceInventoryBrand({inventory_details:{duffel:{logoLockupUrl:suppliedLogo,logoSymbolUrl:suppliedThumb}}});
  assert.deepEqual(snapshot,{logoUrl:suppliedLogo,thumbnailUrl:suppliedThumb});
  const legacy=inventoryMedia.referenceInventoryBrand({
    logoFile:'wix:vector://v1/example_logo.svg/branding.svg',
    logoIcon:'wix:image://v1/example_airline~mv2.png/icon.png#originWidth=72'
  });
  assert.deepEqual(legacy,{
    logoUrl:'https://static.wixstatic.com/shapes/example_logo.svg',
    thumbnailUrl:'https://static.wixstatic.com/media/example_airline~mv2.png'
  });
});

test('airline directory and baggage share public brands while preserving separate operating allowances',async()=>{
  const main={ID:'one',iataCode:'DY',Title:'Primary',logoFile:'https://example.test/dy.svg',
    inventory_details:{publicDisplay:{partnerId:'two',mode:'SIDE_BY_SIDE',name:'Shared brand'},baggageAllowance:'Allowance DY'}};
  const second={ID:'two',iataCode:'D8',Title:'Other',logoFile:'https://example.test/d8.svg',
    inventory_details:{baggageAllowance:'Allowance D8'}};
  const ctx=vm.createContext({restRequest:async({table})=>table==='travel_info_airlines'?[main,second]:[],...inventoryMedia});
  vm.runInContext(withoutImports(await source('src/backend/SKANDI_CORE/publicContentInventoryProjection.js')),ctx);
  const candidates=[{id:'one',iataCode:'DY'},{id:'two',iataCode:'D8'}];
  const guide=await ctx.applyInventoryAuthorityToTravelInfoCore({airlines:candidates});
  const baggage=await ctx.applyInventoryAuthorityToBaggageCore({airlines:candidates});
  for(const {airlines} of [guide,baggage]){
    assert.deepEqual(Array.from(airlines[0].displayGroup.codes),['DY','D8']);
    assert.deepEqual(Array.from(airlines[0].displayGroup.logos),[main.logoFile,second.logoFile]);
    assert.deepEqual(Array.from(airlines,item=>item.baggage.text),['Allowance DY','Allowance D8']);
  }
  main.inventory_details.publicDisplay.mode='COMBINED';
  main.media_assets=[
    {role:'COMBINED_LOGO',url:'https://example.test/both.svg',sourceKind:'UPLOAD'},
    {role:'COMBINED_THUMBNAIL',url:'https://example.test/both-icon.svg',sourceKind:'UPLOAD'}
  ];
  const combined=(await ctx.applyInventoryAuthorityToTravelInfoCore({airlines:candidates})).airlines[0];
  assert.equal(combined.logo,main.logoFile);
  assert.equal(combined.displayGroup.logos[0],'https://example.test/both.svg');
  assert.equal(combined.displayGroup.thumbnails[0],'https://example.test/both-icon.svg');
});

test('Travel Info airport projection uses canonical airline branding and excludes missing public carriers',async()=>{
 const airline={ID:'sas',Title:'SAS',iataCode:'SK',media_assets:[{role:'LOGO',url:'https://example.test/new-sas.svg'}]};
 const airport={ID:'arn',title:'Arlanda',iata:'ARN',inventory_details:{terminalAirlineAssignments:[{terminalCode:'5',airlineIds:['sas','hidden']}]},terminalsJson:['{"terminal":"5","notes":"Existing text"}']};
 const restRequest=async({table})=>table==='travel_info_airlines'?[airline]:table==='travel_info_airports'?[airport]:[];
 const ctx=vm.createContext({restRequest,...inventoryMedia,airportServiceDetails,publicTerminalAirlines,projectAirportServiceRows});
 vm.runInContext(withoutImports(await source('src/backend/SKANDI_CORE/publicContentInventoryProjection.js')),ctx);
 const out=await ctx.applyInventoryAuthorityToTravelInfoCore({airlines:[{id:'sas',iataCode:'SK'},{id:'hidden',iataCode:'XX',name:'Hidden'}],airports:[{id:'arn',iata:'ARN'}]});
 assert.deepEqual(JSON.parse(JSON.stringify(out.airports[0].terminalAirlines)),[{terminal:'5',name:'',airlines:[{name:'SAS',code:'SK',logo:'https://example.test/new-sas.svg'}]}]);
 assert.ok(!JSON.stringify(out.airports[0]).includes('terminalAirlineAssignments'));
});
test('airport terminal airlines render accessible guide links and escaped airline names',async()=>{
 const js=await source('skandi-embeds/travel-info/skandi-travel-info.js');
 const tree=parse(js,{ecmaVersion:'latest',sourceType:'module'});
 const findFunction=node=>{if(!node||typeof node!=='object')return undefined;if(node.type==='FunctionDeclaration'&&node.id?.name==='airportTerminalAirlinesHtml')return node;for(const child of Object.values(node)){if(Array.isArray(child)){for(const item of child){const match=findFunction(item);if(match)return match}}else if(child&&typeof child==='object'){const match=findFunction(child);if(match)return match}}};
 const node=findFunction(tree);
 assert.ok(node);
 const context=vm.createContext({arr:v=>Array.isArray(v)?v:[],text:v=>String(v??'').trim(),esc:v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),safeExternal:v=>String(v||'').startsWith('https://')?v:'',t:v=>v,URLSearchParams,icon:()=>'',guideCard:(title,body)=>'<section><h2>'+title+'</h2>'+body+'</section>'});
 vm.runInContext(js.slice(node.start,node.end),context);
 assert.equal(context.airportTerminalAirlinesHtml({}), '');
 const result=context.airportTerminalAirlinesHtml({terminalAirlines:[{terminal:'5',airlines:[{name:'Air <Test>',code:'AT',logo:'javascript:alert(1)'}]}]});
 const dom=new JSDOM(result);
 assert.equal(dom.window.document.querySelector('h3').textContent,'Terminal 5');
 const button=dom.window.document.querySelector('button');
 assert.equal(button.dataset.detailPath,'/travel-info?section=airlines&item=AT');
 assert.equal(button.querySelector('strong').textContent,'Air <Test>');
 assert.equal(button.querySelector('img'),null);
 dom.window.close();
});


test('Travel Info only discovers eligible published SKANDI transfers with matching airport and hotel geography',async()=>{
 const airport={ID:'arn',title:'Arlanda',iata:'ARN',inventory_details:{}};
 const transfer=(id,patch={})=>({id,entity_type:'TRANSFER',name:'Transfer '+id,details:{airportId:'arn',airportIata:'ARN',destinationId:'city',direction:'ROUNDTRIP',meetingPoint:'Arrivals hall',...patch},localized:[],media:[]});
 const hotel=(id,parent,nearest)=>({id,entity_type:'HOTEL',name:'Hotel '+id,parent_entity_id:parent,details:{nearestAirportId:nearest}});
 const masterRows=[transfer('valid'),transfer('wrong-airport',{airportId:'wrong'}),transfer('outbound',{direction:'OUTBOUND'}),transfer('missing-meeting',{meetingPoint:''}),transfer('request-only'),transfer('disabled'),transfer('unowned'),hotel('h1','city','arn'),hotel('h2','other','arn'),hotel('h3','city','other'),hotel('h4','area','arn'),{id:'area',entity_type:'AREA',parent_entity_id:'city'},{id:'city',entity_type:'CITY'}];
 const requests=[];
 const restRequest=async request=>{
   requests.push(request);
   if(request.table==='travel_info_airports')return [airport];
   if(request.table==='inventory_master_entities')return ['valid','wrong-airport','outbound','missing-meeting','request-only','disabled','hidden'].map(id=>({id,operations:{bookingAvailable:id!=='disabled',requestOnly:id==='request-only',privateNote:'private'}}));
   if(request.table==='inventory_public_entities_v'&&request.query.entity_type!=='eq.AIRLINE')return masterRows;
   return [];
 };
 const ctx=vm.createContext({restRequest,...inventoryMedia,airportServiceDetails,publicTerminalAirlines,projectAirportServiceRows});
 vm.runInContext(withoutImports(await source('src/backend/SKANDI_CORE/publicContentInventoryProjection.js')),ctx);
 const out=await ctx.applyInventoryAuthorityToTravelInfoCore({language:'EN',airlines:[],airports:[{id:'arn',iata:'ARN'}]});
 const keys=rows=>Array.from(rows,x=>x.id);
 assert.deepEqual(keys(out.airports[0].skandiTransfers),['valid']);
 assert.deepEqual(keys(out.hotels[0].skandiTransfers),['valid']);
 assert.equal(out.hotels[1].skandiTransfers.length,0);
 assert.equal(out.hotels[2].skandiTransfers.length,0);
 assert.deepEqual(keys(out.hotels[3].skandiTransfers),['valid']);
 const req=requests.find(x=>x.table==='inventory_master_entities');
 assert.equal(req.query.source,'in.(SKANDI,SKANDI_OWN_TRANSFER_SERVICE)');
 assert.equal(req.query.status,'eq.PUBLISHED');
 assert.equal(req.query.active,'eq.true');
 assert.equal(req.query.customer_visible,'eq.true');
 assert.equal(JSON.stringify(out.airports[0].skandiTransfers).includes('private'),false);
 assert.deepEqual(Object.keys(out.airports[0].skandiTransfers[0]).sort(),['airport','id','meetingPoint','title']);
});

test('SKANDI transfer card links to existing transfer guide and does not claim availability',async()=>{
 const js=await source('skandi-embeds/travel-info/skandi-travel-info.js');
 const tree=parse(js,{ecmaVersion:'latest',sourceType:'module'});
 const find=node=>{if(!node||typeof node!=='object')return undefined;if(node.type==='FunctionDeclaration'&&node.id?.name==='skandiTransferGuideHtml')return node;for(const value of Object.values(node)){for(const item of Array.isArray(value)?value:[value]){const hit=find(item);if(hit)return hit}}};
 const node=find(tree);
 assert.ok(node);
 const context=vm.createContext({arr:v=>Array.isArray(v)?v:[],text:v=>String(v??'').trim(),esc:v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),t:v=>v,URLSearchParams,icon:()=>'',guideCard:(title,body)=>'<section><h2>'+title+'</h2>'+body+'</section>'});
 vm.runInContext(js.slice(node.start,node.end),context);
 assert.equal(context.skandiTransferGuideHtml({}), '');
 assert.match(context.skandiTransferGuideHtml({skandiTransferDiscoveryAvailable:false}),/temporarily unavailable/);
 const markup=context.skandiTransferGuideHtml({skandiTransfers:[{id:'tr1',title:'Transfer <Test>',meetingPoint:'<script>bad</script>'}]});
 const dom=new JSDOM(markup);
 const button=dom.window.document.querySelector('button');
 assert.equal(button.dataset.detailPath,'/travel-info?section=transfers&item=tr1');
 assert.equal(button.querySelector('strong').textContent,'Transfer <Test>');
 assert.equal(dom.window.document.querySelector('script'),null);
 assert.match(dom.window.document.body.textContent,/Confirm the service, date and exact meeting instructions/);
 dom.window.close();
});


test('transfer discovery failure preserves the published airport guide with an explicit unavailable status',async()=>{
 const airport={ID:'arn',title:'Arlanda',iata:'ARN',inventory_details:{}};
 const ctx=vm.createContext({console:{warn(){}},restRequest:async({table})=>{
   if(table==='inventory_master_entities')throw new Error('read failure');
   return table==='travel_info_airports'?[airport]:[];
 },...inventoryMedia,airportServiceDetails,publicTerminalAirlines,projectAirportServiceRows});
 vm.runInContext(withoutImports(await source('src/backend/SKANDI_CORE/publicContentInventoryProjection.js')),ctx);
 const out=await ctx.applyInventoryAuthorityToTravelInfoCore({airports:[{id:'arn',iata:'ARN'}]});
 assert.equal(out.airports[0].title,'Arlanda');
 assert.equal(out.airports[0].skandiTransferDiscoveryAvailable,false);
 assert.equal(out.airports[0].skandiTransfers.length,0);
});


test('Destination Flow uses canonical published transfer discovery and localizes hotel guide links',async()=>{
 const airport={id:'arn',entity_type:'AIRPORT',code:'ARN',name:'Arlanda'};
 const city={id:'city',entity_type:'CITY',name:'Stockholm'};
 const area={id:'area',entity_type:'AREA',parent_entity_id:'city'};
 const hotel={id:'hotel',entity_type:'HOTEL',parent_entity_id:'area',name:'Hotel',details:{nearestAirportId:'arn'}};
 const transfer={id:'tr',entity_type:'TRANSFER',name:'Shared transfer',details:{airportId:'arn',airportIata:'ARN',destinationId:'city',direction:'ROUNDTRIP',meetingPoint:'Arrival hall'},localized:[{language:'SV',title:'Gemensam transfer'}]};
 const data=[airport,city,area,hotel,transfer];
 const ctx=vm.createContext({restRequest:async({table})=>table==='inventory_public_entities_v'?structuredClone(data):table==='inventory_master_entities'?[{id:'tr',operations:{bookingAvailable:true,requestOnly:false,internalNote:'private'}}]:[],...inventoryMedia,airportServiceDetails,publicTerminalAirlines,projectAirportServiceRows,console});
 vm.runInContext(withoutImports(await source('src/backend/SKANDI_CORE/publicContentInventoryProjection.js')),ctx);
 // Isolate the modules as the real Wix module scopes do.
 const catalog=vm.createContext({restRequest:async({table})=>table==='inventory_public_entities_v'?structuredClone(data):[],getPublicSkandiTransferCoverageCore:ctx.getPublicSkandiTransferCoverageCore,console});
 vm.runInContext(withoutImports(await source('src/backend/SKANDI_CORE/destinationFlow.js')),catalog);
 const result=await catalog.getDestinationFlowCatalogCore();
 assert.equal(result.ok,true);
 const published=result.records.find(row=>row.id==='hotel');
 assert.deepEqual(JSON.parse(JSON.stringify(published.skandiTransfers)),[{id:'tr',airport:'ARN',meetingPoint:'Arrival hall'}]);
 assert.equal(published.skandiTransferDiscoveryAvailable,true);
 const pageCtx=vm.createContext({...routes,...inventoryMedia,URLSearchParams});
 vm.runInContext(withoutImports(await source('src/public/destinationContent.js')),pageCtx);
 const page=pageCtx.createDestinationContent(()=>result.records).hotelPage(published,'SV');
 assert.equal(page.locationTransfer.skandiTransfers[0].title,'Gemensam transfer');
 assert.equal(JSON.stringify(page.locationTransfer).includes('private'),false);
});

test('Hotel details show a safe transfer-guide link without a purchasable transfer',async t=>{
 const base='skandi-embeds/hotel-list/skandi-hotel-list';
 const dom=new JSDOM(await source(base+'.html'),{runScripts:'outside-only',url:'https://example.test'});t.after(()=>dom.window.close());
 const w=dom.window,sent=[];w.postMessage=message=>sent.push(message);w.eval(await source(base+'.js'));
 const page={id:'hotel',name:'Hotel',bookable:false,locationTransfer:{skandiTransferDiscoveryAvailable:true,skandiTransfers:[{id:'tr',title:'Transfer <Test>',airport:'ARN',meetingPoint:'Arrivals <script>bad</script>'}]}};
 w.dispatchEvent(new w.MessageEvent('message',{source:w,data:{source:'SKANDI_WIX_PARENT',type:'HOTEL_DETAIL_DATA',requestId:sent.at(-1).requestId,payload:{page,routes:{...routes.SITE_MAP,...routes.APP_ROUTES}}}}));
 const panel=w.document.querySelector('[data-panel="location"]');
 assert.ok(panel);
 assert.match(panel.textContent,/SKANDI Transfer/);
 assert.match(panel.textContent,/Confirm the service, date and exact meeting instructions/);
 assert.equal(panel.querySelector('script'),null);
 assert.equal(panel.querySelector('a').dataset.path,'/travel-info?section=transfers&item=tr');
});

test('Brandfetch links use the canonical airline website without replacing approved directory artwork',async()=>{
 const logo=inventoryMedia.brandfetchLogoUrl('https://www.flysas.com/en/');
 assert.match(logo,/^https:\/\/cdn\.brandfetch\.io\/flysas\.com\/w\/240\/h\/80\/theme\/light\/fallback\/404\/type\/logo\?c=/);
 for(const v of ['', 'javascript:alert(1)', 'http://user:password@example.com','https://127.0.0.1','https://example.com:81'])assert.equal(inventoryMedia.brandfetchLogoUrl(v),'');
 const airline={iataCode:'SK',logoFile:'https://inventory.example/sas.svg',inventory_details:{website:'https://www.flysas.com/en/'}};
 const ctx=vm.createContext({restRequest:async()=>[airline,{iataCode:'AY',inventory_details:{website:'https://finnair.com'}}],...inventoryMedia,console});
 vm.runInContext(withoutImports(await source('src/backend/SKANDI_CORE/publicContentInventoryProjection.js')),ctx);
 const directory=await ctx.getPublishedAirlineBrandsCore();
 assert.equal(directory.get('SK').logoUrl,airline.logoFile);
 assert.equal(directory.get('SK').brandfetchLogoUrl,logo);
 assert.match(directory.get('AY').brandfetchLogoUrl,/finnair\.com/);
});

test('dedicated FIDS logo leaves guide branding unchanged and ignores inactive assignments',()=>{
  const row={media_assets:[
    {role:'LOGO',url:'https://example.test/guide.svg',active:true,sourceKind:'UPLOAD'},
    {role:'THUMBNAIL',url:'https://example.test/thumb.svg',active:true,sourceKind:'UPLOAD'},
    {role:'FIDS_LOGO',url:'https://example.test/old.png',active:false,sourceKind:'UPLOAD'},
    {role:'FIDS_LOGO',url:'https://example.test/fids.png',active:true,sourceKind:'UPLOAD'}
  ]};
  assert.deepEqual(inventoryMedia.referenceInventoryBrand(row),{logoUrl:'https://example.test/guide.svg',thumbnailUrl:'https://example.test/thumb.svg',fidsLogoUrl:'https://example.test/fids.png'});
});

test('airline FIDS preview and display placement are available in the active editor',async()=>{
  const code=await source('altea-embeds/inventory-control/skandi-inventory-control.js');
  const markup=await source('altea-embeds/inventory-control/skandi-inventory-control.html');
  assert.match(code,/function AirlineFidsPreview/);
  assert.match(code,/FIDS_LOGO:"FIDS logo"/);
  const tree=parse(code,{ecmaVersion:"latest",sourceType:"module"});
  const node=tree.body.find(x=>x.type==="FunctionDeclaration"&&x.id.name==="recordSections");
  assert.ok(node);
  const sections=vm.runInNewContext(code.slice(node.start,node.end)+"\nrecordSections");
  const caps={content:true,catalog:true};
  assert.ok(sections({entityType:"AIRLINE"},caps).includes("fids"));
  assert.ok(!sections({entityType:"AIRPORT"},caps).includes("fids"));
  assert.ok(!sections({entityType:"MANUFACTURER"},{content:false,catalog:false}).includes("fids"));
  assert.match(markup,/flight-status\/airport-fids\.js/);
  assert.match(markup,/flight-status\/airport-fids\.css/);
});

test('logo variants select the intended background and keep the neutral fallback',()=>{
 const brand=inventoryMedia.referenceInventoryBrand({media:[
   {role:'LOGO',url:'https://example.test/neutral.svg',active:true},
   {role:'LOGO_LIGHT',url:'https://example.test/light.svg',active:true},
   {role:'LOGO_DARK',url:'https://example.test/dark.svg',active:true},
   {role:'LOGO_DARK',url:'https://example.test/inactive.svg',active:false}
 ]});
 assert.equal(brand.logoUrl,'https://example.test/neutral.svg');
 assert.equal(inventoryMedia.inventoryLogoForTheme(brand,'light'),'https://example.test/light.svg');
 assert.equal(inventoryMedia.inventoryLogoForTheme(brand,'dark'),'https://example.test/dark.svg');
 assert.equal(inventoryMedia.inventoryLogoForTheme({logoUrl:brand.logoUrl},'dark'),brand.logoUrl);
});

test('FIDS reference directory never modifies main resolver and respects unpublished and active main carriers',async()=>{
 const main=[{iataCode:'SK',icaoCode:'SAS',logoFile:'https://example.test/main.svg'},{iataCode:'LH',icaoCode:'DLH'}];
 const supplemental=[
  {iata_code:'SK',icao_code:'SAS',airline_name:'Duplicate',supplier_logo_url:'https://example.test/duplicate.svg'},
  {iata_code:'LH',icao_code:'DLH',airline_name:'Unpublished duplicate',supplier_logo_url:'https://example.test/unpublished.svg'},
  {iata_code:'WS',icao_code:'WJA',airline_name:'WestJet',supplier_logo_url:'https://example.test/ws.svg'}
 ];
 const ctx=vm.createContext({...inventoryMedia,console,restRequest:async({table,query})=>{
  if(table==='travel_info_airlines')return query.status?[main[0]]:main;
  if(table==='inventory_fids_airlines')return supplemental;
  throw Error('Unexpected table '+table);
 }});
 vm.runInContext(withoutImports(await source('src/backend/SKANDI_CORE/publicContentInventoryProjection.js')),ctx);
 const primary=await ctx.getPublishedAirlineBrandsCore();
 const fids=await ctx.getFidsAirlineBrandsCore();
 assert.equal(primary.has('WS'),false);
 assert.equal(fids.get('SK').logoUrl,'https://example.test/main.svg');
 assert.equal(fids.has('LH'),false);
 assert.equal(fids.get('WS').logoUrl,'https://example.test/ws.svg');
 assert.equal(fids.get('WJA').name,'WestJet');
 assert.equal(fids.get('SAS').logoUrl,'https://example.test/main.svg');
});

test('FIDS themed presentation preserves dedicated FIDS artwork',async()=>{
 const ctx=vm.createContext({URL,matchMedia:()=>({matches:true})});
 vm.runInContext((await source('skandi-embeds/flight-status/airport-fids.js'))+'\nthis.fids=airportFids;',ctx);
 assert.match(ctx.fids.carrier({code:'WS',name:'WestJet',logoLight:'https://example.test/light.svg',logoDark:'https://example.test/dark.svg'}),/src="https:\/\/example\.test\/dark\.svg"/);
 assert.match(ctx.fids.carrier({code:'WS',name:'WestJet',fidsLogo:'https://example.test/fids.svg',logoDark:'https://example.test/dark.svg'}),/src="https:\/\/example\.test\/fids\.svg"/);
 assert.match(ctx.fids.airportBrand({iata:'ARN',logoDarkUrl:'https://example.test/dark.svg'}),/data-logo-theme="dark"/);
});

test('FIDS supplier writes only target the dedicated table and reuse staff authorization',async()=>{
 const code=await source('src/backend/SKANDI_CORE/inventory.js');
 const section=code.slice(code.indexOf('const FIDS_DIRECTORY_TABLE='));
 assert.match(section,/inventory_fids_airlines/);
 assert.match(section,/requireInventoryAccess\(\{write:true\}\)/);
 assert.match(section,/if\(main.has\(iata\)\)/);
 assert.match(section,/table:FIDS_DIRECTORY_TABLE,method:"POST"/);
 assert.doesNotMatch(section,/table:"travel_info_airlines",method:"(?:POST|PATCH)"/);
});
