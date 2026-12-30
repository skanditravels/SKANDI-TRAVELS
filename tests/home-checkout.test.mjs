import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import * as routes from '../src/public/siteMap.js';
import {inventory} from '../scripts/lib/inventory.mjs';
import {compilePage} from '../scripts/lib/compile.mjs';
const {JSDOM,VirtualConsole}=createRequire(new URL('../scripts/package.json',import.meta.url))('jsdom');
const root=new URL('..',import.meta.url).pathname;
const source=file=>readFileSync(root+file,'utf8');
const row=(await inventory(root)).rows.find(p=>p.key==='home');
const compiled=await compilePage(root,row);
const child='SKANDI_BOOKING_OFFER';
const search={origin:'ARN',destination:'JFK',departureDate:'2090-04-01',tripType:'flightOnly',adults:2,currency:'USD',oneWay:true};
const guest='a'.repeat(64);
function module(file,bindings,names=[]){
  const code=source(file).replace(/^import [^;]*;/gm,'').replace(/^export /gm,'');
  return new Function(...Object.keys(bindings),code+'\nreturn {'+names.join(',')+'}')(...Object.values(bindings));
}
function harness(initial={},extra={}){
  const calls=[],navigations=[],received=[],storage=new Map(),query={...initial};
  const session={getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
  const location={query,to:p=>navigations.push(p),queryParams:{add:v=>Object.assign(query,v),remove:ks=>ks.forEach(k=>delete query[k])}};
  const planning=module('src/public/bookingSearch.js',{...routes,session,local:session},['startBookingSearch','readBookingSearch','rememberResumableBooking','readResumableBooking','readRecentTravelSearch','rememberCreatedCart','shiftedBookingDates']);
  const bindings={...routes,...planning,session,preferredDocumentLanguage:()=>'EN',authentication:{loggedIn:()=>false},
    getHomeContent:async()=>({airports:[],searchDestinations:[],destinations:[],hotels:[]}),getVoyFeaturedStory:async()=>null,
    searchUnifiedOffers:async({search})=>{calls.push(search.destination);return {items:[{id:'off',itemType:'flight',price:{amount:420,currency:'USD'}}]}},
    beginGuestBookingSession:async()=>({cartToken:guest}),
    createBookingCartFromOffer:async input=>{calls.push('create');return {cartId:'one',cartToken:input.cartToken}},
    loadBookingCart:async({cartId,cartToken})=>{calls.push(cartId);assert.equal(cartToken,guest);return {cartId,status:'Open',flow:{currentStep:'offer'},productType:'FLIGHT_ONLY'}},
    ...extra};
  const api=module('src/public/bookingFlowHost.js',bindings,['createBookingFlowHost']);
  let incoming,deliver=()=>{};
  const html={id:'#htmlHome',onMessage:fn=>incoming=fn,postMessage:m=>{received.push(m);deliver(m)}};
  const $w=id=>id==='#htmlHome'?html:null;
  $w.onReady=fn=>fn();
  module('src/pages/Home.n73w8.js',{...bindings,...api,$w,wixLocationFrontend:location,wixWindowFrontend:{formFactor:'Desktop'}});
  const send=(type,payload={})=>incoming({data:{source:'SKANDI_HOME',type,payload,requestId:'test'}});
  const act=(bookingChannel,type,more={})=>incoming({data:{source:child,bookingChannel,type,...more}});
  const latest=type=>received.filter(m=>m.type===type).at(-1);
  const channel=()=>latest('HOME_BOOKING_OPEN').payload.bookingChannel;
  return {calls,navigations,received,query,storage,planning,act,channel,send,latest,
    bind:fn=>{deliver=fn},fromFrame:m=>incoming({data:m})};
}
test('The compiled Home changes views in place and reuses one checkout and one chat component',async t=>{
  const phone=harness();
  const log=new VirtualConsole(),errors=[];
  log.on('jsdomError',e=>{if(!/parse CSS|HTMLCanvasElement/.test(e.message))errors.push(e.message)});
  const dom=new JSDOM(compiled,{url:'https://example.test',runScripts:'outside-only',pretendToBeVisual:true,virtualConsole:log});
  const w=dom.window,d=w.document,id=k=>d.getElementById(k);
  t.after(()=>{w.close();assert.deepEqual(errors,[])});
  const pending=[];
  w.postMessage=m=>pending.push(phone.fromFrame(m));
  w.matchMedia=()=>({matches:true,addEventListener(){},removeEventListener(){}});
  w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};
  phone.bind(m=>w.dispatchEvent(new w.MessageEvent('message',{source:w,data:m})));
  const drain=async()=>{for(let i=0;i<15&&pending.length;i++)await Promise.all(pending.splice(0))};
  for(const key of ['home-booking','home'])w.eval(d.querySelector('script[data-skandi-part="'+key+'"]').textContent);
  await drain();
  assert.equal(d.querySelectorAll('#skandi-support-chat-root').length,1);
  assert.equal(d.querySelectorAll('script[src*="js.stripe.com"]').length,0);
  assert.equal(id('skandi-home-booking').hidden,true);
  const hero=id('hero-wrap');assert.ok(hero);
  await phone.send('HOME_SEARCH',{search});await drain();
  assert.deepEqual(phone.calls,['JFK']);
  assert.equal(id('skandi-home-content').hidden,true);
  assert.equal(id('skandi-home-booking').hidden,false);
  assert.equal(d.querySelectorAll('.flow-view.active-view').length,1);
  const first=phone.channel();
  assert.ok(phone.latest('BOOKING_SEARCH_RESULTS'));
  const back=d.querySelector('#root-offer [data-action="back-home"]');
  assert.ok(back);back.click();await drain();
  assert.equal(id('skandi-home-content').hidden,false);
  assert.equal(id('hero-wrap'),hero);
  assert.equal(id('skandi-home-booking').childElementCount,0);
  assert.deepEqual(phone.query,{});
  await phone.send('HOME_SEARCH',{search:{...search,destination:'CPH'}});await drain();
  assert.notEqual(first,phone.channel());
  await phone.act(first,'BOOKING_SEARCH_SELECT',{offerId:'off'});
  assert.deepEqual(phone.calls,['JFK','CPH']);
  await phone.act(phone.channel(),'BOOKING_SEARCH_SELECT',{offerId:'off'});
  assert.deepEqual(phone.calls,['JFK','CPH','create','one']);
  assert.equal(phone.query.cartId,'one');
  assert.ok(phone.latest('BOOKING_CART_LOADED'));
  assert.ok(!JSON.stringify(phone.received).includes(guest));
  assert.deepEqual(phone.navigations,[]);
});
test('Home resumes only the session cart, cleans return URLs and respects confirmed status',async()=>{
  let loads=0;
  const h=harness({cartId:'mine',step:'payment',cartToken:'untrusted',payment_intent_client_secret:'untrusted'},{
    loadBookingCart:async input=>{loads++;assert.equal(input.cartToken,guest);return {cartId:'mine',status:'Confirmed'}},
    loadBookingConfirmation:async()=>({bookingReference:'TEST'})});
  h.planning.rememberCreatedCart({cartId:'mine',cartToken:guest});
  await h.send('HOME_READY');await h.send('HOME_READY');
  assert.equal(h.received.filter(m=>m.type==='HOME_BOOKING_OPEN').length,1);
  await h.act(h.channel(),'BOOKING_OFFER_READY');
  assert.equal(loads,2);
  assert.ok(h.latest('CONFIRMATION_LOADED'));
  assert.equal(h.query.cartToken,undefined);assert.equal(h.query.payment_intent_client_secret,undefined);
  assert.deepEqual(h.navigations,[]);
  await h.act(h.channel(),'BOOKING_NAVIGATE',{path:'/home'});
  await h.send('HOME_NAVIGATE',{path:'/?cartId=mine'});
  await h.act(h.channel(),'BOOKING_OFFER_READY');
  assert.equal(loads,4);
});
test('Edit links keep Home open. Expired sessions show recovery.',async()=>{
  const h=harness({editSearch:'1',searchId:'old'});
  await h.send('HOME_READY');
  assert.equal(h.latest('HOME_BOOKING_OPEN'),undefined);
  await h.send('HOME_NAVIGATE',{path:'/?step=offer&searchId=expired'});
  await h.act(h.channel(),'BOOKING_OFFER_READY');
  assert.equal(h.latest('BOOKING_ERROR').code,'BOOKING_SEARCH_EXPIRED');
  assert.deepEqual(h.calls,[]);
  assert.deepEqual(h.navigations,[]);
});
test('Old links forward to Home without secrets. In-progress legacy payment callbacks keep their host.',()=>{
  const paths=[],hostCalls=[];
  const $w=()=>({onMessage(){},postMessage(){}});$w.onReady=fn=>fn();
  const run=query=>module('src/pages/Booking.e8twe.js',{...routes,$w,wixLocationFrontend:{query,to:p=>paths.push(p)},
    createBookingFlowHost:()=>({announceReady:()=>hostCalls.push('ready'),startFromLocation:async()=>{}})});
  run({cartId:'cart',step:'extras',cartToken:guest,next:'https://example.test/'});
  run({});run({cartId:'cart',payment_intent:'pi_example'});
  assert.deepEqual(paths,['/?cartId=cart&step=extras','/']);
  assert.deepEqual(hostCalls,['ready']);
  assert.match(compiled,/skanditravels\.com\/\?step=payment&cartId=/);
});
