import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import {createRequire} from 'node:module';
import * as routes from '../src/public/siteMap.js';
const require=createRequire(new URL('../scripts/package.json',import.meta.url));
const {parse}=require('acorn');
const {JSDOM,VirtualConsole}=require('jsdom');

test('canonical merged routes and transfers resolve to their intended pages',()=>{
  assert.equal(routes.SITE_MAP.tours,'/tours-activities');
  assert.equal(routes.SITE_MAP.activities,routes.SITE_MAP.tours);
  assert.equal(routes.SITE_MAP.ourNetwork,routes.SITE_MAP.destinations);
  assert.equal(routes.SITE_MAP.transfers,'/travel-info?section=transfers');
  assert.equal(routes.resolveBuildRoute(routes.SITE_MAP.transfers).key,'travelInfo');
});

test('Inventory generates product links separately from airline and airport guides',async()=>{
  const source=await fs.readFile(new URL('../src/public/inventorySeo.js',import.meta.url),'utf8');
  const ctx={...routes,URLSearchParams};
  vm.runInNewContext(source.replace(/^import .*;$/gm,'').replace(/^export /gm,''),ctx);
  const path=entityType=>ctx.inventoryGuidePath({entityType,code:'XY',id:'x1',slug:'test-guide'});
  assert.equal(path('AIRLINE'),'/travel-info?section=airlines&item=XY');
  assert.equal(path('AIRPORT'),'/travel-info?section=airports&item=XY');
  assert.equal(path('TRANSFER'),'/destinations?atlasLayer=transfers&transfer=x1');
  for(const type of ['GUIDED_TOUR','ACTIVITY','PARTNER_TICKET'])assert.equal(path(type),'/tours-activities?activity=test-guide');
});

test('the published Help Center and password reset paths select their existing builds',()=>{
  const support = {key:'support',route:'/help'};
  assert.equal(routes.SITE_MAP.support,support.route);
  assert.deepEqual(routes.resolveBuildRoute(support.route),support);
  assert.deepEqual(routes.resolveBuildRoute('/about/support?category=booking'),support);

  const reset = {key:'forgotPassword',route:'/my-profile/forgot-password'};
  assert.equal(routes.SITE_MAP.forgotPassword,reset.route);
  assert.deepEqual(routes.resolveBuildRoute(reset.route),reset);
  assert.deepEqual(routes.resolveBuildRoute('/forgot-password'),reset);
  assert.deepEqual(routes.resolveBuildRoute('/travel-info/um-form'),reset);
  assert.equal(routes.resolveBuildRoute('/help/missing'),null);
});

test('airport actions preserve the transfer section when adding airport information',async()=>{
  for(const filename of ['Travel Info.m43d6.js','Flight Status.cn7ah.js']) {
    let source=await fs.readFile(new URL('../src/pages/'+filename,import.meta.url),'utf8');
    for(const node of parse(source,{ecmaVersion:'latest',sourceType:'module'}).body.filter(n=>n.type==='ImportDeclaration').reverse())source=source.slice(0,node.start)+source.slice(node.end);
    const c={URLSearchParams,console,setTimeout,clearTimeout,$w:{onReady:()=>{}},wixLocationFrontend:{query:{}},SITE_MAP:routes.SITE_MAP,APP_ROUTES:routes.APP_ROUTES};
    vm.createContext(c);vm.runInContext(source+'\nglobalThis.makeRoute=routeWithQuery;',c);
    assert.equal(c.makeRoute(routes.SITE_MAP.transfers,{airport:'JFK'}),'/travel-info?section=transfers&airport=JFK');
  }
});

test('legacy product links go to product pages and stale transfer messages cannot expose a directory',async t=>{
  let source=await fs.readFile(new URL('../src/pages/Travel Info.m43d6.js',import.meta.url),'utf8');
  for(const node of parse(source,{ecmaVersion:'latest',sourceType:'module'}).body.filter(n=>n.type==='ImportDeclaration').reverse())source=source.slice(0,node.start)+source.slice(node.end);
  const nav=[];
  let ready;
  const c={...routes,URLSearchParams,console,$w:{onReady:cb=>ready=cb},wixLocationFrontend:{query:{section:'transfers',airport:'ARN'},to:path=>nav.push(path)}};
  vm.runInNewContext(source,c);
  ready();
  assert.deepEqual(nav,['/destinations?atlasLayer=transfers&airport=ARN']);
  assert.equal(c.legacyProductPath({section:'transfers',item:'car'}),'/destinations?atlasLayer=transfers&transfer=car');
  assert.equal(c.legacyProductPath({section:'hotels',item:'coast'}),'/destinations/explore/hotel-list?hotelId=coast');
  for(const section of ['tours','activities','tickets']){
    assert.equal(c.legacyProductPath({section,item:'museum&x=1'}),'/tours-activities?activity=museum%26x%3D1');
  }
  assert.equal(c.legacyProductPath({section:'airports'}),'');
  assert.equal(c.legacyProductPath(null),'');
  const payload=c.travelInfoView({airlines:[],airports:[],hotels:[1],transfers:[2],activities:[3],tickets:[4],tours:[5]});
  assert.equal(payload.initialSection,'');
  assert.deepEqual(Object.keys(payload).sort(),['airlines','airportFlightLookup','airports','initialItem','initialSection','initialTab']);
  const html=await fs.readFile(new URL('../skandi-embeds/travel-info/skandi-travel-info.html',import.meta.url),'utf8');
  const js=await fs.readFile(new URL('../skandi-embeds/travel-info/skandi-travel-info.js',import.meta.url),'utf8');
  const dom=new JSDOM(html,{runScripts:'outside-only',url:'https://example.test',virtualConsole:new VirtualConsole()});t.after(()=>dom.window.close());
  const w=dom.window;w.matchMedia=()=>({matches:false});w.HTMLElement.prototype.scrollIntoView=function(){};w.requestAnimationFrame=cb=>w.setTimeout(cb,0);
  w.eval(js);
  w.dispatchEvent(new w.MessageEvent('message',{data:{source:'SKANDI_WIX_PARENT',type:'TRAVEL_INFO_DATA',payload:{initialSection:'transfers'}}}));
  assert.equal(w.document.getElementById('tiWorkspace').hidden,true);
  assert.equal(w.document.querySelector('[data-filter="transfers"]'),null);
});

test('Explore renders the selected country even when Wix keeps the current page mounted',async()=>{
  let source=await fs.readFile(new URL('../src/pages/Explore.nxtpn.js',import.meta.url),'utf8');
  for(const node of parse(source,{ecmaVersion:'latest',sourceType:'module'}).body.filter(n=>n.type==='ImportDeclaration').reverse()) {
    source=source.slice(0,node.start)+source.slice(node.end);
  }
  const records=[{id:'gr',slug:'greece',name:'Greece',entityType:'COUNTRY'},{id:'se',slug:'sweden',name:'Sweden',entityType:'COUNTRY'}];
  const stockholm={id:'sto',slug:'stockholm',name:'Stockholm',entityType:'DESTINATION'};
  const posted=[],navigated=[];
  let ready,change;
  const embed={id:'exploreEmbed',postMessage:message=>posted.push(message),onMessage:()=>{}};
  const $w=()=>embed;
  $w.onReady=fn=>{ready=fn;};
  const context={
    ...routes,console,setTimeout,clearTimeout,URL,URLSearchParams,$w,wixSeoFrontend:{},applyInventorySeo:async()=>{},
    wixLocationFrontend:{query:{country:'greece'},to:path=>navigated.push(path),onChange:fn=>{change=fn;}},
    getDestinationFlowCatalog:async()=>({ok:true,records}),
    createDestinationContent:()=>({
      records:()=>records,resolveGeography:scope=>scope.destinationSlug==='stockholm'?stockholm:records.find(row=>row.slug===scope.countrySlug)??null,
      countryPage:record=>({...record,paths:{}}),countryOf:record=>record===stockholm?records[1]:record,airportFor:()=>null,
      isUnder:()=>false,airportDirectory:()=>[],pageSeo:()=>({})
    })
  };
  vm.createContext(context);vm.runInContext(source,context);
  ready();
  await context.receive({data:{source:'SKANDI_DYNAMIC_COUNTRY_PAGE',type:'COUNTRY_READY',requestId:'ready'}},embed);
  await context.receive({data:{source:'SKANDI_DYNAMIC_COUNTRY_PAGE',type:'COUNTRY_SELECT_COUNTRY',requestId:'select',payload:{slug:'sweden'}}},embed);
  const selected=posted.findLast(message=>message.type==='COUNTRY_PAGE_RESULT');
  assert.equal(selected.requestId,'select');
  assert.equal(selected.payload.page.name,'Sweden');
  assert.deepEqual(navigated,['/destinations/explore?country=sweden']);
  const detail='/destinations/explore?country=sweden&destination=stockholm';
  await context.receive({data:{source:'SKANDI_DYNAMIC_COUNTRY_PAGE',type:'COUNTRY_NAVIGATE',requestId:'link',payload:{path:detail}}},embed);
  assert.equal(navigated.at(-1),detail);
  assert.equal(posted.at(-1).type,'DESTINATION_ROUTE_CHANGED');
  await context.receive({data:{source:'SKANDI_DYNAMIC_COUNTRY_PAGE',type:'COUNTRY_READY',requestId:'retained',payload:{slug:'greece'}}},embed);
  assert.equal(posted.at(-1).payload.page.name,'Stockholm');
  change({path:['destinations','explore'],query:{}});
  await context.receive({data:{source:'SKANDI_DYNAMIC_COUNTRY_PAGE',type:'COUNTRY_READY',requestId:'index',payload:{slug:'sweden'}}},embed);
  assert.equal(posted.at(-1).payload.page,null);
});
