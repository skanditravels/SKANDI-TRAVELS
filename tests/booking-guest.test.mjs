import assert from 'node:assert/strict';
import test from 'node:test';
import { SITE_MAP, APP_ROUTES } from '../src/public/siteMap.js';
import { EMAIL_PLATFORM } from '../src/backend/SKANDI_CORE/automationEmailConfig.js';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import {createRequire} from 'node:module';
import {createHash, randomBytes, randomUUID} from 'node:crypto';

const require = createRequire(new URL('../scripts/package.json', import.meta.url));
const {parse} = require('acorn');
const read = file => fs.readFile(new URL('../' + file, import.meta.url), 'utf8');
const clone = value => value == null ? value : structuredClone(value);
const text = (x='',max=10000) => String(x ?? '').trim().slice(0,max);
const lower = (x='',max=10000) => text(x,max).toLowerCase();
const upper = (x='',max=10000) => text(x,max).toUpperCase();
const record = x => x && typeof x === 'object' && !Array.isArray(x) ? x : {};
const error = (code,message) => Object.assign(new Error(message),{code,publicMessage:message});

async function moduleInVm(path, bindings, exports) {
  let code = await read(path);
  const ast = parse(code,{ecmaVersion:'latest',sourceType:'module'});
  for (const node of ast.body.filter(n => n.type === 'ImportDeclaration').reverse()) {
    code = code.slice(0,node.start) + code.slice(node.end);
  }
  code = code.replace(/^export\s+/gm,'');
  const context = vm.createContext({console,URL,URLSearchParams,Date,Map,Set,Promise,setTimeout,clearTimeout,APP_ROUTES,SITE_MAP,EMAIL_PLATFORM,...bindings});
  vm.runInContext(code + '\n;globalThis.__exports = {' + exports.join(',') + '};',context,{filename:path});
  return context.__exports;
}

function database() {
  const carts = [];
  const matches = (r,q={}) => Object.entries(q).every(([k,v]) => {
    if (['select','limit','order'].includes(k)) return true;
    const actual = k.startsWith('payload->>') ? r.payload?.[k.slice(10)] : r[k];
    if (v === 'is.null') return actual == null;
    if (String(v).startsWith('eq.')) return String(actual ?? '') === String(v).slice(3);
    if (String(v).startsWith('gte.')) return String(actual ?? '') >= String(v).slice(4);
    return false;
  });
  async function restRequest({table,method='GET',query={},body}) {
    assert.equal(table,'booking_carts');
    if (method === 'POST') {carts.push(clone(body));return [clone(body)]}
    const found = carts.filter(r => matches(r,query));
    if (method === 'PATCH') found.forEach(r => Object.assign(r,clone(body)));
    return clone(found.slice(0,query.limit || found.length));
  }
  return {carts,restRequest};
}

test('guest capabilities scope every read and write, expire, and do not replace member ownership', async () => {
  const db = database();
  const api = await moduleInVm('src/backend/SKANDI_CORE/bookingCart.js',
    {...db,randomUUID,text,lower,record},
    ['createOwnedCart','getOwnedCart','getOwnedCartByOffer','listOwnedCarts','updateOwnedCart','transitionOwnedCart']);
  const a={guestHash:'a'.repeat(64)},b={guestHash:'b'.repeat(64)},member={memberId:'member-1'};
  const guest=await api.createOwnedCart(a,{cartId:'cart-a',selectedOfferId:'off-a',payload:{trip:'flight'}});
  const originalExpiry=guest.payload.guestAccessExpiresAt;
  assert.equal(guest.member_id,null);
  assert.equal(guest.payload.guestAccessHash,a.guestHash);
  assert.ok(Date.parse(originalExpiry)>Date.now()+6*86400000);
  await api.createOwnedCart(member,{cartId:'member-cart'});
  assert.equal((await api.getOwnedCart(a,'cart-a')).cart_id,'cart-a');
  assert.equal(await api.getOwnedCart(b,'cart-a'),null);
  assert.equal(await api.getOwnedCart(member,'cart-a'),null);
  assert.equal(await api.getOwnedCart(a,'member-cart'),null);
  assert.equal(await api.getOwnedCartByOffer(b,'off-a'),null);
  await assert.rejects(() => api.listOwnedCarts(a),{code:'LOGIN_REQUIRED'});
  assert.equal(await api.updateOwnedCart(b,'cart-a',{status:'Confirmed'}),null);
  assert.equal(await api.transitionOwnedCart(b,'cart-a','Open','Committing'),null);
  const changed=await api.updateOwnedCart(a,'cart-a',{payload:{trip:'updated',guestAccessHash:b.guestHash,guestAccessExpiresAt:'9999-01-01'}});
  assert.equal(changed.payload.guestAccessHash,a.guestHash);
  assert.equal(changed.payload.guestAccessExpiresAt,originalExpiry);
  assert.equal((await api.transitionOwnedCart(a,'cart-a','Open','Committing')).status,'Committing');
  assert.equal(await api.transitionOwnedCart(a,'cart-a','Open','Committing'),null);
  db.carts.find(x=>x.cart_id==='cart-a').payload.guestAccessExpiresAt='2000-01-01T00:00:00.000Z';
  assert.equal(await api.getOwnedCart(a,'cart-a'),null);
  assert.equal(await api.transitionOwnedCart(a,'cart-a','Committing','Confirmed'),null);
});

test('visitor-facing checkout authenticates the capability server-side and guards ownership', async () => {
  const allowed = new Map();
  const calls=[];
  let member=null;
  const coreNames=['searchLiveFlightOffersCore','getFlightUpsellsCore','searchUnifiedOffersCore',
    'createFlightCartCore','listCustomerBookingCartsCore','acceptBookingOfferCore','loadBookingExtrasCore',
    'storeBookingExtrasCore','loadSignatureTransfersCore','storeSignatureTransferCore','saveBookingTravelersCore',
    'loadSeatMapsCore','storeSeatSelectionsCore','prepareBookingPaymentCore','commitBookingCore','reconcileBookingCore',
    'loadBookingConfirmationCore','loadBookingDocumentsCore','searchLiveStaysCore','fetchStayRatesCore','quoteStayCore',
    'createHotelCartCore','saveHotelGuestsCore','prepareHotelPaymentCore','commitHotelBookingCore','searchLiveCarsCore',
    'quoteCarCore','getCarQuoteCore','createCarCartCore','saveCarDriverCore','prepareCarCheckoutCore','commitCarBookingCore',
    'createCustomerCarBookingCore','loadBookingRequirementsCore','refreshBookingRequirementsCore',
    'createCarComponentClientKeyCore','loadCustomerCarBookingCore','cancelCustomerCarBookingCore'];
  const stubs=Object.fromEntries(coreNames.map(name=>[name,async (ctx,input)=>{calls.push({name,ctx,input});return {ok:true}}]));
  Object.assign(stubs,{
    createBookingCartFromOfferCore:async (ctx)=>{allowed.set('cart-1',ctx.guestHash||ctx.memberId);return {cartId:'cart-1'}},
    loadBookingCartCore:async (ctx,input)=>{
      if(allowed.get(input.cartId)!==(ctx.guestHash||ctx.memberId))throw error('CART_NOT_FOUND','Not found');
      return {row:{cart_id:input.cartId,status:'TravelersSaved',payload:{}},cart:{cartId:input.cartId}};
    },
    dispatchConfirmedBookingEmailCore:async()=>{},prepareGuestConfirmationCore:async()=>{}
  });
  const api=await moduleInVm('src/backend/SKANDI_CORE/customerBooking.web.js',{
    ...stubs,randomBytes,createHash,currentMember:{getMember:async()=>member},
    Permissions:{Anyone:'anyone',SiteMember:'member'},webMethod:(permission,fn)=>Object.assign(fn,{permission})
  },['beginGuestBookingSession','createBookingCartFromOffer','loadBookingCart','saveBookingTravelers','listCustomerBookingCarts']);
  const capability=(await api.beginGuestBookingSession()).cartToken;
  assert.match(capability,/^[a-f0-9]{64}$/);
  const created=await api.createBookingCartFromOffer({cartToken:capability,memberId:'forged'});
  assert.equal(created.cartToken,capability);
  assert.equal(allowed.get('cart-1'),createHash('sha256').update(capability).digest('hex'));
  assert.deepEqual(JSON.parse(JSON.stringify(await api.loadBookingCart({cartId:'cart-1',cartToken:capability}))),{cartId:'cart-1'});
  assert.equal(api.loadBookingCart.permission,'anyone');
  assert.equal(api.listCustomerBookingCarts.permission,'member');
  await assert.rejects(()=>api.saveBookingTravelers({cartId:'cart-1',cartToken:'b'.repeat(64),memberId:'forged'}),{code:'CART_NOT_FOUND'});
  await assert.rejects(()=>api.saveBookingTravelers({cartId:'cart-1',cartToken:'bad'}),{code:'BOOKING_SESSION_EXPIRED'});
  await assert.rejects(()=>api.saveBookingTravelers({cartId:'cart-1',memberId:'forged'}),{code:'LOGIN_REQUIRED'});
  assert.equal(calls.length,0,'no handler should run for an unauthorized cart');
  member={_id:'signed-in',loginEmail:'member@example.com'};
  await api.saveBookingTravelers({cartId:'cart-1',cartToken:capability});
  assert.equal(calls.at(-1).ctx.guestHash,allowed.get('cart-1'),'signing in must not strand an existing guest cart');
});

async function hostHarness(query,store,handlers={}) {
  const messages=[], observed=[], navigations=[];
  const storage={getItem:key=>store.get(key)||null,setItem:(key,val)=>store.set(key,val),removeItem:key=>store.delete(key)};
  const current={...query};
  const location={query:current,to:path=>navigations.push(path),queryParams:{remove:keys=>keys.forEach(k=>delete current[k]),add:values=>Object.assign(current,values)}};
  const offer={id:'off_1',itemType:'flight',price:{amount:100,currency:'USD'}};
  const data={status:'Open',cartId:'cart-1',productType:'FLIGHT_ONLY',flow:{currentStep:'offer'}};
  const defaults={
    searchUnifiedOffers:async()=>({items:[offer]}),
    beginGuestBookingSession:async()=>({cartToken:'a'.repeat(64)}),
    createBookingCartFromOffer:async input=>({cartId:'cart-1',cartToken:input.cartToken}),
    loadBookingCart:async input=>{observed.push(clone(input));if(input.cartToken!=='a'.repeat(64))throw error('CART_NOT_FOUND','Not found');return clone(data)}
  };
  const names=['getFlightUpsells','acceptBookingOffer','loadBookingExtras','storeBookingExtras','loadSignatureTransfers','storeSignatureTransfer','saveBookingTravelers','saveHotelGuests','loadBookingRequirements','refreshBookingRequirements','loadSeatMaps','storeSeatSelections','prepareBookingPayment','prepareHotelPayment','commitBooking','commitHotelBooking','loadBookingConfirmation','loadBookingDocuments'];
  for(const name of names)defaults[name]=async()=>({});
  const planning=await moduleInVm('src/public/bookingSearch.js',
    {session:storage,local:storage,SITE_MAP},
    ['startBookingSearch','readBookingSearch','readRecentTravelSearch','readResumableBooking','rememberResumableBooking','shiftedBookingDates']);
  const api=await moduleInVm('src/public/bookingFlowHost.js',{
    preferredDocumentLanguage:()=> 'SV',
    ...defaults,...planning,
    readBookingSearch:id=>planning.readBookingSearch(id)||{search:{origin:'JFK',destination:'ARN'}},
    ...handlers,session:storage,
    SITE_MAP:{home:'/',carRental:'/car-rental',support:'/about/support',travelInfo:'/travel-info',search:'/search'},
    APP_ROUTES:{...APP_ROUTES,bookingFlow:'/booking',myProfile:'/my-profile'},isSafeInternalRoute:()=>true
  },['createBookingFlowHost']);
  const host=api.createBookingFlowHost({html:{postMessage:m=>messages.push(m)},location});
  return {host,messages,observed,current,planning,navigations};
}

test('trip planning retries shift both dates and filter actual same-currency package totals', async () => {
  const store=new Map(), searches=[];
  const offer=(id,amount,currency)=>({id,itemType:'PACKAGE',price:{amount,currency}});
  const page=await hostHarness({},store,{
    searchUnifiedOffers:async({search})=>{
      searches.push(clone(search));
      return {items:[offer('over',1500,'USD'),offer('different-currency',950,'EUR')]};
    }
  });
  const search={tripType:'package',origin:'JFK',destination:'ARN',departureDate:'2090-06-01',returnDate:'2090-06-08',adults:2,children:1,childAges:[7],currency:'USD',budgetCurrency:'USD',maxTripTotal:1400};
  const path=page.planning.startBookingSearch(search,'HOME');
  await page.host.startSearch(new URL(path,'https://skanditravels.com').searchParams.get('searchId'));
  const command=(type,extra={})=>page.host.handleMessage({source:'SKANDI_BOOKING_OFFER',type,...extra});
  await command('BOOKING_OFFER_READY');
  const result=()=>page.messages.filter(m=>m.type==='BOOKING_SEARCH_RESULTS').at(-1).payload;
  assert.equal(result().items.length,0);
  assert.equal(result().budgetLimited,true);
  assert.equal(result().dateOptions[1].from,'2090-06-04');
  await command('BOOKING_TRY_DATES',{days:3});
  assert.equal(searches.at(-1).departureDate,'2090-06-04');
  assert.equal(searches.at(-1).returnDate,'2090-06-11');
  assert.deepEqual(searches.at(-1).childAges,[7]);
  await command('BOOKING_CLEAR_BUDGET');
  assert.equal(result().items.length,2);
  assert.equal(page.planning.readRecentTravelSearch().departureDate,'2090-06-04');
});

test('the homepage resume link is limited to an unexpired same-tab draft and omits its capability', async () => {
  const store=new Map([['SKANDI_BOOKING_CART_ID','cart-1'],['SKANDI_BOOKING_CART_TOKEN','a'.repeat(64)]]);
  const page=await hostHarness({},store);
  const cart={cartId:'cart-1',status:'ExtrasSaved',expiresAt:new Date(Date.now()+60000).toISOString()};
  page.planning.rememberResumableBooking(cart);
  assert.equal(page.planning.readResumableBooking().path,'/?cartId=cart-1');
  assert.doesNotMatch(store.get('SKANDI_RESUMABLE_BOOKING'),/aaaa/);
  page.planning.rememberResumableBooking({...cart,status:'PaymentPending'});
  assert.equal(page.planning.readResumableBooking(),null);
  page.planning.rememberResumableBooking({...cart,expiresAt:'2000-01-01T00:00:00Z'});
  assert.equal(page.planning.readResumableBooking(),null);
});

test('an expired offer reruns the same search without creating a cart for the stale offer', async () => {
  const store=new Map(), searches=[];
  let guestSessions=0;
  const page=await hostHarness({},store,{
    searchUnifiedOffers:async({search})=>{
      searches.push(clone(search));
      return {items:[searches.length===1
        ? {id:'off_expired', expiresAt:'2000-01-01T00:00:00Z'}
        : {id:'off_fresh', expiresAt:'2090-06-01T00:00:00Z'}]};
    },
    beginGuestBookingSession:async()=>{guestSessions++;return {cartToken:'a'.repeat(64)};}
  });
  const search={tripType:'flightOnly',origin:'ARN',destination:'JFK',departureDate:'2090-06-01',returnDate:'2090-06-08'};
  const path=page.planning.startBookingSearch(search,'HOME');
  await page.host.startSearch(new URL(path,'https://skanditravels.com').searchParams.get('searchId'));
  const command=(type,extra={})=>page.host.handleMessage({source:'SKANDI_BOOKING_OFFER',type,...extra});
  await command('BOOKING_OFFER_READY');
  await command('BOOKING_SEARCH_SELECT',{offerId:'off_expired'});
  assert.equal(page.messages.at(-1).payload.canSearchAgain,true);
  assert.equal(guestSessions,0);
  await command('BOOKING_SEARCH_AGAIN');
  assert.deepEqual(searches,[search,search]);
  assert.equal(page.messages.at(-1).payload.items[0].id,'off_fresh');
  assert.doesNotMatch(store.get('SKANDI_RECENT_TRAVEL_SEARCH'),/off_expired|off_fresh/);
});

test('selecting an offer starts a guest checkout and reload restores it without a login dialog', async () => {
  const store=new Map();
  const first=await hostHarness({searchId:'search-1'},store);
  await first.host.startFromLocation();
  await first.host.handleMessage({source:'SKANDI_BOOKING_OFFER',type:'BOOKING_OFFER_READY'});
  await first.host.handleMessage({source:'SKANDI_BOOKING_OFFER',type:'BOOKING_SEARCH_SELECT',offerId:'off_1'});
  assert.equal(store.get('SKANDI_BOOKING_CART_ID'),'cart-1');
  assert.equal(store.get('SKANDI_BOOKING_CART_TOKEN'),'a'.repeat(64));
  assert.equal(first.current.cartId,'cart-1');
  assert.equal(first.current.cartToken,undefined);
  assert.ok(first.messages.some(m=>m.type==='BOOKING_CART_LOADED'));
  const reloaded=await hostHarness(first.current,store);
  await reloaded.host.startFromLocation();
  assert.equal(reloaded.observed[0].cartToken,'a'.repeat(64));
  await reloaded.host.handleMessage({source:'SKANDI_BOOKING_OFFER',type:'BOOKING_OFFER_READY'});
  assert.ok(reloaded.messages.some(m=>m.type==='BOOKING_CART_LOADED'));
  assert.ok(reloaded.messages.every(m=>!JSON.stringify(m).includes('a'.repeat(64))));
});

test('a token in a URL is ignored and cannot authorize a different cart', async () => {
  const store=new Map([['SKANDI_BOOKING_CART_ID','cart-1'],['SKANDI_BOOKING_CART_TOKEN','a'.repeat(64)]]);
  const page=await hostHarness({cartId:'another-cart',cartToken:'a'.repeat(64)},store);
  await page.host.startFromLocation();
  assert.equal(page.observed[0].cartToken,'');
  assert.equal(page.current.cartToken,undefined);
  assert.equal(store.get('SKANDI_BOOKING_CART_ID'),'cart-1');
});

test('a guest can return to results and safely retry an offer with the original capability', async () => {
  const store=new Map(),tokens=[];
  const page=await hostHarness({searchId:'search-1'},store,{
    createBookingCartFromOffer:async input=>{tokens.push(input.cartToken);return {cartId:'cart-1',cartToken:input.cartToken}}
  });
  await page.host.startFromLocation();
  await page.host.handleMessage({source:'SKANDI_BOOKING_OFFER',type:'BOOKING_OFFER_READY'});
  await page.host.handleMessage({source:'SKANDI_BOOKING_OFFER',type:'BOOKING_SEARCH_SELECT',offerId:'off_1'});
  await page.host.handleMessage({source:'SKANDI_BOOKING_OFFER',type:'BOOKING_BACK_TO_RESULTS'});
  await page.host.handleMessage({source:'SKANDI_BOOKING_OFFER',type:'BOOKING_SEARCH_SELECT',offerId:'off_1'});
  assert.deepEqual(tokens,['a'.repeat(64),'a'.repeat(64)]);
});

for (const type of ['flight','package','hotel']) {
  test('overlapping '+type+' confirmations make at most one supplier request', async () => {
    const productType=type==='package'?'PACKAGE':type==='hotel'?'HOTEL_ONLY':'FLIGHT_ONLY';
    let row={cart_id:'cart-1',member_id:'member',status:'PaymentPending',total:'100.00',currency:'USD',
      payload:{productType,flightOfferId:'off_1',secureTravelers:'encrypted',payment:{paymentIntentId:'pi_1',amountMinor:10000,currency:'USD'},stayQuote:{id:'quote_1'}}};
    let requests=0;
    const sensitive={passengers:[{id:'p1',givenName:'Sam',familyName:'Example'}],guests:[{givenName:'Sam',familyName:'Example'}],contact:{email:'test@example.com',phoneNumber:'+12125550123'}};
    const api=await moduleInVm('src/backend/SKANDI_CORE/customerBooking.js',{
      text,upper,lower,record,bookingError:error,
      getOwnedCart:async()=>clone(row),toPublicCart:r=>clone(r),
      decryptBookingData:async()=>clone(sensitive),
      transitionOwnedCart:async (_context,_id,from,to)=>{if(row.status!==from)return null;row={...row,status:to};return clone(row)},
      updateOwnedCart:async (_context,_id,patch)=>{row={...row,...clone(patch)};return clone(row)},
      combineServiceSelections:()=>[],toDuffelOrderPassengers:x=>x,
      createDuffelOrderCore:async()=>{requests++;await new Promise(r=>setTimeout(r,15));return {order:{id:'order_1',bookingReference:'ABC123'}}},
      createDuffelStayBookingCore:async()=>{requests++;await new Promise(r=>setTimeout(r,15));return {reconciliationRequired:true}},
      retrieveStripePaymentIntent:async()=>({status:'requires_capture'}),assertStripeAuthorization:()=>{},
      captureStripePaymentIntent:async()=>({status:'succeeded'}),recordPaymentEventOnce:async()=>{},
      markBookingReconciliationRequired:async()=>{row={...row,status:'ReconciliationRequired'};return clone(row)}
    },['commitBookingCore','commitHotelBookingCore']);
    const fn=type==='hotel'?api.commitHotelBookingCore:api.commitBookingCore;
    const input={cartId:'cart-1',termsAccepted:true,paymentIntentId:'pi_1'};
    const outcomes=await Promise.allSettled([fn({memberId:'member'},input),fn({memberId:'member'},input)]);
    assert.equal(requests,1);
    assert.ok(outcomes.some(x=>x.status==='rejected'&&x.reason.code==='BOOKING_COMMIT_IN_PROGRESS'));
  });
}

test('guest confirmation uses the verified cart email without creating a contact', async () => {
  const guest={guestHash:'a'.repeat(64)};
  let row={cart_id:'cart-1',email:'guest@example.com',status:'PaymentReady',payload:{guestAccessHash:guest.guestHash}};
  const api=await moduleInVm('src/backend/SKANDI_CORE/bookingConfirmationEmail.js',{
    text,auth:{elevate:fn=>fn},elevate:fn=>fn,
    customTrigger:{runTrigger:async()=>{}},secrets:{getSecretValue:async name=>({value:name==='SKANDI_GUEST_BOOKING_CONFIRMATION_READY'?'true':'d6e83a13-8b05-45d0-965e-a4515f340342'})},
    restRequest:async()=>[],loadBookingCartCore:async()=>({row:clone(row),cart:{}}),
    updateOwnedCart:async (_context,_id,patch)=>{row={...row,...clone(patch)};return clone(row)}
  },['prepareGuestConfirmationCore','dispatchConfirmedBookingEmailCore']);
  await api.prepareGuestConfirmationCore(guest,'cart-1');
  assert.equal(row.payload.guestReceiptEmail,'guest@example.com');
  row.email='different@example.com';
  row.status='Confirmed';
  await assert.rejects(()=>api.dispatchConfirmedBookingEmailCore(guest,'cart-1'),{code:'BOOKING_EMAIL_RECIPIENT_MISMATCH'});
});

test('flight checkout skips hotel placeholders and preserves guest capability after redirect', async () => {
  const store=new Map(),steps=[];
  let status='Open';
  const page=await hostHarness({searchId:'search-1'},store,{
    loadBookingCart:async input=>({cartId:input.cartId,status,productType:'FLIGHT_ONLY',flow:{currentStep:status==='Open'?'offer':status==='OfferAccepted'?'extras':'transfer'}}),
    acceptBookingOffer:async()=>{status='OfferAccepted'},
    loadBookingExtras:async()=>({items:[]}),
    storeBookingExtras:async()=>{status='ExtrasSaved'},
    loadSignatureTransfers:async()=>({options:[]})
  });
  const advance=async type=>page.host.handleMessage({source:'SKANDI_BOOKING_OFFER',type,termsAccepted:true,selectedExtras:[]});
  await page.host.startFromLocation();
  await advance('BOOKING_OFFER_READY');
  await page.host.handleMessage({source:'SKANDI_BOOKING_OFFER',type:'BOOKING_SEARCH_SELECT',offerId:'off_1'});
  await advance('BOOKING_OFFER_ACCEPTED');
  await advance('BOOKING_EXTRAS_SAVE');
  steps.push(...page.messages.filter(m=>m.type==='BOOKING_STEP_ACTIVE').map(m=>m.payload.step));
  assert.ok(steps.includes('transfer'));
  assert.ok(!steps.includes('hotels'));
  assert.equal(store.get('SKANDI_BOOKING_CART_TOKEN'),'a'.repeat(64));
});

test('traveler details and contact are restored, and passport errors appear beside the action', async t => {
  const {JSDOM}=require('jsdom');
  const outer=new JSDOM('<!doctype html><iframe></iframe>',{runScripts:'outside-only',url:'https://www.skanditravels.com/'});
  t.after(()=>outer.window.close());
  const frame=outer.window.document.querySelector('iframe').contentWindow;
  frame.scrollTo=()=>{};
  frame.document.body.innerHTML=await read('skandi-embeds/booking/skandi-booking-flow.html');
  const sent=[];
  outer.window.postMessage=m=>sent.push(m);
  frame.eval(await read('skandi-embeds/booking/skandi-booking-flow.js'));
  const cart={cartId:'cart-1',productType:'FLIGHT_ONLY',travelerCount:1,selectedOffer:{passengers:[{id:'p1'}]},search:{adults:1},
    travelers:[{id:'p1',title:'mr',givenName:'Sam',familyName:'Example',bornOn:'1990-01-01',gender:'m',nationality:'US',documentNumber:'ABC123',documentCountry:'US',documentExpiry:'2035-01-01'}],
    contact:{email:'guest@example.com',phoneNumber:'+12125550123'}};
  frame.dispatchEvent(new frame.MessageEvent('message',{source:outer.window,data:{source:'SKANDI_WIX_PARENT',type:'APIS_CART_RULES_LOADED',payload:{cart}}}));
  const doc=frame.document;
  assert.equal(doc.querySelector('#pax-0-title').value,'mr');
  assert.equal(doc.querySelector('#pax-0-documentNumber').value,'ABC123');
  assert.equal(doc.querySelector('#contactEmail').value,'guest@example.com');
  const issuing=doc.querySelector('#pax-0-documentCountry');
  issuing.value='USA';issuing.dispatchEvent(new frame.Event('input',{bubbles:true}));
  doc.querySelector('[data-action="apis-save"]').click();
  assert.match(doc.querySelector('.action-error').textContent,/passport/i);
  assert.equal(sent.filter(x=>x.type==='APIS_SAVE_AND_CONTINUE').length,0);
  issuing.value='US';issuing.dispatchEvent(new frame.Event('input',{bubbles:true}));
  doc.querySelector('[data-action="apis-save"]').click();
  const message=sent.find(x=>x.type==='APIS_SAVE_AND_CONTINUE');
  assert.equal(message.contact.email,'guest@example.com');
  assert.equal(message.travelers[0].identityDocuments[0].issuingCountryCode,'US');
});

test('an existing supplier order must match the cart and payment before it can be recovered', async () => {
  let reference='another-cart',verifyCount=0,postOrders=0;
  const api=await moduleInVm('src/backend/SKANDI_CORE/duffelAir.js',{
    duffelRequest:async (path,options)=>{
      if(path.includes('/actions/price'))return {data:{id:'off_1',total_amount:'100.00',total_currency:'USD'}};
      if(path==='/air/orders'&&options.method==='POST'){postOrders++;throw new Error('unexpected order creation')}
      if(path==='/air/orders')return {data:[{id:'ord_1',offer_id:'off_1',type:'instant',metadata:{internal_reference:reference,payment_intent_id:'pi_1'}}]};
      throw new Error('unexpected request '+path);
    },
    retrieveStripePaymentIntent:async()=>({id:'pi_1'}),assertStripeAuthorization:()=>{verifyCount++},
    ProviderError:class extends Error{}
  },['createDuffelOrderCore','orderMatchesCheckout']);
  const input={offerId:'off_1',orderType:'instant',internalReference:'cart-1',paymentIntentId:'pi_1',passengers:[]};
  const wrong=await api.createDuffelOrderCore(input);
  assert.equal(wrong.reconciliationRequired,true);
  assert.equal(wrong.order,null);
  assert.equal(verifyCount,0);
  reference='cart-1';
  const valid=await api.createDuffelOrderCore(input);
  assert.equal(valid.recoveredExistingOrder,true);
  assert.equal(verifyCount,1);
  assert.equal(postOrders,0);
});

test('flight reconciliation does not capture funds for an unrelated supplier order', async () => {
  let captures=0;
  const api=await moduleInVm('src/backend/SKANDI_CORE/bookingReconciliation.js',{
    bookingError:error,
    getDuffelOrderByOfferCore:async()=>({order:{id:'ord_1',metadata:{internal_reference:'other-cart'}}}),
    orderMatchesCheckout:()=>false,
    retrieveStripePaymentIntent:async()=>{throw new Error('must not retrieve')},
    captureStripePaymentIntent:async()=>{captures++}
  },['reconcileFlightCart']);
  const result=await api.reconcileFlightCart({memberId:'member'},{cart_id:'cart-1',payload:{flightOfferId:'off_1',payment:{paymentIntentId:'pi_1'}}});
  assert.equal(result.resolved,false);
  assert.equal(result.order,undefined);
  assert.equal(captures,0);
});

test('package reconciliation never finalizes only the flight portion', async () => {
  let flightReconciliations=0;
  const row={cart_id:'cart-1',status:'ReconciliationRequired',payload:{productType:'PACKAGE'}};
  const api=await moduleInVm('src/backend/SKANDI_CORE/customerBooking.js',{
    text,upper,lower,record,bookingError:error,getOwnedCart:async()=>clone(row),
    toPublicCart:r=>clone(r),reconcileFlightCart:async()=>{flightReconciliations++;return {}}
  },['reconcileBookingCore']);
  const result=await api.reconcileBookingCore({memberId:'member'},{cartId:'cart-1'});
  assert.equal(result.resolved,false);
  assert.equal(flightReconciliations,0);
});

test('cart selections cannot be modified while a payment session is active', async () => {
  const row={cart_id:'cart-1',status:'PaymentPending',payload:{productType:'FLIGHT_ONLY'}};
  const api=await moduleInVm('src/backend/SKANDI_CORE/customerBooking.js',{
    text,upper,lower,record,bookingError:error,getOwnedCart:async()=>clone(row)
  },['storeSeatSelectionsCore']);
  await assert.rejects(()=>api.storeSeatSelectionsCore({memberId:'member'},{cartId:'cart-1',skipped:true}),{code:'BOOKING_PAYMENT_IN_PROGRESS'});
});

for (const released of [false,true]) {
  test('supplier rejection '+(released?'only retries after confirmed cancellation':'holds the cart for review when cancellation is unknown'), async () => {
    let row={cart_id:'cart-1',status:'PaymentPending',currency:'USD',total:'100.00',
      payload:{productType:'FLIGHT_ONLY',flightOfferId:'off_1',secureTravelers:'x',payment:{paymentIntentId:'pi_1'}}};
    const api=await moduleInVm('src/backend/SKANDI_CORE/customerBooking.js',{
      text,upper,lower,record,bookingError:error,getOwnedCart:async()=>clone(row),
      toPublicCart:r=>clone(r),decryptBookingData:async()=>({passengers:[{id:'p1'}]}),
      transitionOwnedCart:async()=>{row.status='Committing';return clone(row)},
      combineServiceSelections:()=>[],toDuffelOrderPassengers:x=>x,
      createDuffelOrderCore:async()=>{throw error('DUFFEL_REJECTED','Declined')},
      voidUnusedAuthorization:async()=>released?{status:'canceled'}:null,
      updateOwnedCart:async (_context,_id,patch)=>{row={...row,...clone(patch)};return clone(row)},
      markBookingReconciliationRequired:async (_context,_row,details)=>{row={...row,status:'ReconciliationRequired',payload:{...row.payload,reconciliation:details}};return clone(row)}
    },['commitBookingCore']);
    await assert.rejects(()=>api.commitBookingCore({memberId:'member'},{cartId:'cart-1',termsAccepted:true,paymentIntentId:'pi_1'}),
      {code:released?'DUFFEL_REJECTED':'BOOKING_RECONCILIATION_REQUIRED'});
    assert.equal(row.status,released?'PaymentReady':'ReconciliationRequired');
    if(released)assert.equal(row.payload.payment.status,'authorization_released');
  });
}

test('a new payment attempt uses a stable new idempotency key after a released authorization', async () => {
  const keys=[];
  const api=await moduleInVm('src/backend/SKANDI_CORE/duffelAir.js',{
    duffelRequest:async()=>({data:{id:'off_1',total_amount:'100.00',total_currency:'USD'}}),
    createStripePaymentIntent:async input=>{keys.push(input.idempotencyKey);return {id:'pi_new',status:'requires_payment_method'}},
    getStripePublishableKey:async()=>('pk_test'),
    ProviderError:class extends Error{}
  },['prepareDuffelPaymentCore']);
  const input={offerId:'off_1',idempotencyContext:'cart-1',idempotencySuffix:'_pi_previous'};
  await api.prepareDuffelPaymentCore(input);await api.prepareDuffelPaymentCore(input);
  assert.deepEqual(keys,['skandi_auth_cart-1_10000_usd_pi_previous','skandi_auth_cart-1_10000_usd_pi_previous']);
});

test('guest confirmation payload includes only verified itinerary and fare data', async () => {
  const api=await moduleInVm('src/backend/SKANDI_CORE/bookingConfirmationEmail.js',{
    text,auth:{elevate:fn=>fn},elevate:fn=>fn,customTrigger:{runTrigger:async()=>{}},
    secrets:{getSecretValue:async()=>({value:''})}
  },['confirmedPayload']);
  const row={cart_id:'cart-1',email:'guest@example.com',status:'Confirmed',total:'850.00',currency:'USD',created_at:'2026-11-09T10:00:00Z',
    payload:{productType:'FLIGHT_ONLY',bookingReference:'ABC123',airOrder:{id:'ord_1',bookingReference:'ABC123'},
      payment:{status:'succeeded'},selectedOffer:{conditions:{refund_before_departure:{allowed:false},change_before_departure:{allowed:true,penalty_amount:'30.00',penalty_currency:'USD'}}},
      flow:{confirmedAt:'2026-11-09T10:10:00Z'}}};
  const cart={travelerCount:1,travelers:[{givenName:'Alex',familyName:'Example'}],
    airOrder:{slices:[{segments:[{marketingCarrier:{iataCode:'SK',name:'SAS'},operatingCarrier:{name:'SAS'},marketingFlightNumber:'904',origin:{iataCode:'JFK'},destination:{iataCode:'ARN'},departingAt:'2027-02-14T17:25:00',arrivingAt:'2027-02-15T07:35:00'}]}]}};
  const data=api.confirmedPayload(row,cart,'','');
  assert.equal(data.customerEmail,'guest@example.com');
  assert.equal(data.bookingDate,'2026-11-09');
  assert.equal(data.confirmationDate,'2026-11-09T10:10:00Z');
  assert.match(data.flightDetails,/JFK → ARN/);
  assert.match(data.cancellationTerms,/Refund before departure: not allowed/);
  assert.match(data.cancellationTerms,/USD 30.00/);
  assert.equal(data.manageBookingUrl,'https://www.skanditravels.com/help');
  assert.equal(data.documentCenterUrl,data.manageBookingUrl);
  assert.equal('contactId' in data,false);
  assert.equal('memberId' in data,false);
  row.created_at='2026-11-09T23:30:00.987-05:00';
  row.payload.flow.confirmedAt='2026-11-10T04:35:12.123Z';
  const normalized=api.confirmedPayload(row,cart,'','');
  assert.equal(normalized.bookingDate,'2026-11-10');
  assert.equal(normalized.confirmationDate,'2026-11-10T04:35:12Z');
  row.created_at='invalid';
  row.payload.flow.confirmedAt='invalid';
  const missingDates=api.confirmedPayload(row,cart,'','');
  assert.equal('bookingDate' in missingDates,false);
  assert.equal('confirmationDate' in missingDates,false);
});

test('guest payment fails closed when confirmation delivery has not been enabled', async () => {
  let writes=0;
  const row={cart_id:'cart-1',email:'guest@example.com',status:'PaymentReady',payload:{}};
  const api=await moduleInVm('src/backend/SKANDI_CORE/bookingConfirmationEmail.js',{
    text,auth:{elevate:fn=>fn},elevate:fn=>fn,customTrigger:{runTrigger:async()=>{}},
    secrets:{getSecretValue:async name=>({value:name==='SKANDI_GUEST_BOOKING_CONFIRMATION_READY'?'false':'d6e83a13-8b05-45d0-965e-a4515f340342'})},
    loadBookingCartCore:async()=>({row,cart:{}}),updateOwnedCart:async()=>{writes++}
  },['prepareGuestConfirmationCore']);
  await assert.rejects(()=>api.prepareGuestConfirmationCore({guestHash:'a'.repeat(64)},'cart-1'),{code:'BOOKING_CONFIRMATION_UNAVAILABLE'});
  assert.equal(writes,0);
});

test('a card verification return restores the cart only with its same-tab capability', async () => {
  const store=new Map([['SKANDI_BOOKING_CART_ID','cart-1'],['SKANDI_BOOKING_CART_TOKEN','a'.repeat(64)]]);
  const page=await hostHarness({cartId:'cart-1',step:'payment',payment_intent:'pi_1',payment_intent_client_secret:'pi_1_secret_fake'},store,{
    loadBookingCart:async input=>({cartId:input.cartId,status:'PaymentPending',productType:'FLIGHT_ONLY',flow:{currentStep:'payment'}}),
    prepareBookingPayment:async input=>({cart:{cartId:input.cartId},payment:{paymentIntentId:'pi_1'}})
  });
  await page.host.startFromLocation();
  await page.host.handleMessage({source:'SKANDI_BOOKING_OFFER',type:'BOOKING_OFFER_READY'});
  assert.ok(page.messages.some(m=>m.type==='PAYMENT_SESSION_LOADED'));
  assert.equal(page.current.payment_intent_client_secret,undefined);
  assert.equal(store.get('SKANDI_BOOKING_CART_TOKEN'),'a'.repeat(64));
});

test('choosing a different offer creates a different guest capability', async () => {
  const store=new Map(),tokens=[];
  let count=0;
  const page=await hostHarness({searchId:'search-1'},store,{
    searchUnifiedOffers:async()=>({items:[{id:'off_1',itemType:'flight'},{id:'off_2',itemType:'flight'}]}),
    beginGuestBookingSession:async()=>({cartToken:(++count===1?'a':'b').repeat(64)}),
    createBookingCartFromOffer:async input=>{tokens.push(input.cartToken);return {cartId:input.offer.id,cartToken:input.cartToken}},
    loadBookingCart:async input=>({cartId:input.cartId,status:'Open',productType:'FLIGHT_ONLY'})
  });
  await page.host.startFromLocation();
  await page.host.handleMessage({source:'SKANDI_BOOKING_OFFER',type:'BOOKING_OFFER_READY'});
  await page.host.handleMessage({source:'SKANDI_BOOKING_OFFER',type:'BOOKING_SEARCH_SELECT',offerId:'off_1'});
  await page.host.handleMessage({source:'SKANDI_BOOKING_OFFER',type:'BOOKING_BACK_TO_RESULTS'});
  await page.host.handleMessage({source:'SKANDI_BOOKING_OFFER',type:'BOOKING_SEARCH_SELECT',offerId:'off_2'});
  assert.deepEqual(tokens,['a'.repeat(64),'b'.repeat(64)]);
});

test('a verified pending payment session can be resumed after a failed request', async t => {
  const {JSDOM}=require('jsdom');
  const outer=new JSDOM('<!doctype html><iframe></iframe>',{runScripts:'outside-only',url:'https://www.skanditravels.com/'});
  t.after(()=>outer.window.close());
  const frame=outer.window.document.querySelector('iframe').contentWindow;
  frame.scrollTo=()=>{};
  frame.Stripe=()=>({elements:()=>({create:()=>({mount(){},on(){},destroy(){}})})});
  frame.document.body.innerHTML=await read('skandi-embeds/booking/skandi-booking-flow.html');
  const sent=[];outer.window.postMessage=m=>sent.push(m);
  frame.eval(await read('skandi-embeds/booking/skandi-booking-flow.js'));
  const host=(type,payload={},extra={})=>frame.dispatchEvent(new frame.MessageEvent('message',{source:outer.window,data:{source:'SKANDI_WIX_PARENT',type,payload,...extra}}));
  const payload={cart:{cartId:'cart-1',productType:'FLIGHT_ONLY',currency:'USD'},payment:{clientSecret:'fake',publishableKey:'pk_test_fake',paymentIntentId:'pi_1',status:'requires_capture',amount:100,currency:'USD'}};
  host('PAYMENT_SESSION_LOADED',payload);
  frame.document.querySelector('#payTerms').checked=true;
  frame.document.querySelector('[data-action="payment-submit"]').click();
  await new Promise(resolve=>setTimeout(resolve,0));
  assert.equal(sent.filter(x=>x.type==='PAYMENT_COMMIT').length,1);
  host('BOOKING_ERROR',{}, {message:'Please check your booking status.'});
  host('PAYMENT_SESSION_LOADED',payload);
  frame.document.querySelector('#payTerms').checked=true;
  frame.document.querySelector('[data-action="payment-submit"]').click();
  await new Promise(resolve=>setTimeout(resolve,0));
  assert.equal(sent.filter(x=>x.type==='PAYMENT_COMMIT').length,2);
});

const holidaySearch={origin:'JFK',destination:'ARN',adults:2,departureDate:'2090-06-01',returnDate:'2090-06-09',currency:'USD',tripType:'package'};
function holidayFlight(id,amount,arrival='02'){
  const segment=(from,to,depart,arrive)=>({id:'seg_'+from,origin:{iataCode:from},destination:{iataCode:to},
    departingAt:depart,arrivingAt:arrive,passengers:[{cabinClass:'economy',baggages:[{type:'checked',quantity:1}]}]});
  return {id,price:{amount,currency:'USD'},owner:{name:'Example Air'},slices:[
    {segments:[segment('JFK','ARN','2090-06-01T22:00:00','2090-06-'+arrival+'T10:00:00')]},
    {segments:[segment('ARN','JFK','2090-06-09T11:00:00','2090-06-09T14:00:00')]}]};
}
function holidayFixture(){
  const flights=[holidayFlight('off_basic',400),holidayFlight('off_later',460)];
  const items=['First','Second','Third','Fourth'].map((name,i)=>{
    const id='srr_'+i;
    const stay={id,staySearchResultId:id,accommodationId:'acc_'+i,title:name+' Hotel',price:{amount:500,currency:'USD'},
      checkInDate:'2090-06-02',checkOutDate:'2090-06-09',editorial:{tier:'SIGNATURE',photos:['https://example.test/hotel.jpg'],facilities:['Pool','Family rooms']}};
    return {id:'PKG-off_basic-'+id,itemType:'PACKAGE',flight:flights[0],flightOfferId:'off_basic',staySearchResultId:id,
      compatibleFlightIds:flights.map(f=>f.id),stay,price:{amount:900,currency:'USD'}};
  });
  return {items,packageFlights:flights,errors:[],search:holidaySearch};
}
function availableRates(){
  return [{id:'rat_1',roomName:'Double room',boardType:'room_only',totalAmount:500,totalCurrency:'USD'},
    {id:'rat_2',roomName:'Double Deluxe',boardType:'half_board',totalAmount:650,totalCurrency:'USD'}];
}
test('published property information is matched only by one exact accommodation ID',async()=>{
  const row={entityType:'HOTEL',details:{officialStarRating:4,duffelAccommodationId:'acc_1'},skandiTransfers:[{airport:'ARN'}]};
  const records=[row];
  const api=await moduleInVm('src/backend/SKANDI_CORE/customerBooking.js',{
    text,upper,lower,record,getDestinationFlowCatalogCore:async()=>({ok:true,records}),
    createDestinationContent:()=>({sameAccommodation:(item,r)=>item.accommodationId===r.details.duffelAccommodationId,
      previewHotel:()=>({name:'Published',collectionTier:'SELECT',photos:['https://example.test/public.png'],commercial:'private'})})
  },['decorateStays']);
  const first={accommodationId:'acc_1',price:{amount:150}},second={accommodationId:'acc_2'};
  const [enriched,untouched]=await api.decorateStays([first,second],holidaySearch);
  assert.equal(enriched.editorial.tier,'SELECT');assert.equal(enriched.editorial.transferAirport,'ARN');
  assert.equal(enriched.editorial.commercial,undefined);assert.equal(enriched.price.amount,150);
  assert.equal(untouched.editorial,undefined);
  records.push(row);assert.equal((await api.decorateStays([first],holidaySearch))[0].editorial,undefined);
});
test('packages match check-in after an overnight flight, currency, room identity and exact re-quote',async()=>{
  const calls=[];
  const api=await moduleInVm('src/backend/SKANDI_CORE/customerBooking.js',{text,upper,lower,record,bookingError:error,
    fetchDuffelStayRatesCore:async()=>({rates:availableRates()}),
    quoteDuffelStayCore:async({rateId})=>{calls.push(rateId);return {quote:{id:'quo_1',totalAmount:650,totalCurrency:'USD'}}}
  },['packageSearchItems','packageSelectionId','quotedRoom','validatePackageDates']);
  const {items,packageFlights:flights}=holidayFixture(),stay=items[0].stay;
  const wrongCurrency={...holidayFlight('off_wrong',50),price:{amount:50,currency:'EUR'}};
  const early=holidayFlight('off_early',60,'01');
  const matches=api.packageSearchItems([early,wrongCurrency,...flights],[stay],holidaySearch);
  assert.equal(matches.length,1);assert.equal(matches[0].price.amount,900);
  assert.deepEqual(Array.from(matches[0].compatibleFlightIds),['off_basic','off_later']);
  assert.match(matches[0].summary,/7 nights/);
  assert.throws(()=>api.validatePackageDates(early,stay),/dates no longer match/);
  assert.notEqual(api.packageSelectionId('off_1','srr_1','rat_1'),api.packageSelectionId('off_1','srr_1','rat_2'));
  assert.equal((await api.quotedRoom('srr_1','rat_2')).quote.room.name,'Double Deluxe');
  await assert.rejects(api.quotedRoom('srr_1','rat_removed'),/no longer available/);
  assert.deepEqual(calls,['rat_2']);
});
test('normalized Home searches pass Duffel-format offers through the live adapters, Wix host and booking frame',async t=>{
  const {JSDOM}=require('jsdom');
  const plus=days=>new Date(Date.now()+days*86400000).toISOString().slice(0,10);
  const search={...holidaySearch,departureDate:plus(60),returnDate:plus(67),destinationIata:'ARN',accommodationId:'acc_test',
    guests:[{type:'adult'},{type:'adult'}],location:{latitude:59.33,longitude:18.06,iata:'ARN'}};
  const slice=(from,to,depart,land)=>({
    origin:{iata_code:from},destination:{iata_code:to},segments:[{
      origin:{iata_code:from},destination:{iata_code:to},departing_at:depart+'T19:00:00',
      arriving_at:land+'T08:30:00',marketing_carrier:{name:'Example Air',iata_code:'EX'},
      marketing_carrier_flight_number:'123',passengers:[{passenger_id:'pas_a',cabin_class:'economy'}]
    }]
  });
  const calls=[];
  const fetch=async(url,init)=>{
    const path=new URL(url).pathname, {data}=JSON.parse(init.body);
    calls.push([path,data]);
    let result;
    if(path==='/air/offer_requests'){
      result={id:'orq_a',offers:[{id:'off_first',owner:{iata_code:'EX',name:'Example Air'},
        total_amount:'400.00',total_currency:'USD',expires_at:new Date(Date.now()+600000).toISOString(),
        slices:[slice('JFK','ARN',plus(60),plus(61)),slice('ARN','JFK',plus(67),plus(68))]}]};
    }else if(path==='/stays/search'){
      const sameDay=data.check_in_date===plus(60);
      result={results:Array.from({length:sameDay?21:1},(_,i)=>({
        id:'srr_'+(sameDay?'d':'n')+i,accommodation:{id:'acc_'+i,name:'Test Stay '+i,photos:[{url:'https://example.test/photo.jpg'}]},
        check_in_date:data.check_in_date,check_out_date:data.check_out_date,guests:data.guests,rooms:data.rooms,
        cheapest_rate_currency:'USD',cheapest_rate_total_amount:sameDay?'200.00':'300.00'
      }))};
    }else throw new Error('Unexpected request '+path);
    return {ok:true,status:200,text:async()=>JSON.stringify({data:result})};
  };
  const load=(name,bindings,keys)=>moduleInVm('src/backend/SKANDI_CORE/'+name+'.js',bindings,keys);
  const transport=await load('duffelClient',{fetch,elevate:x=>x,secrets:{getSecretValue:async()=>({value:'test-only'})}},['duffelRequest','ProviderError']);
  const air=await load('duffelAir',transport,['searchDuffelOffersCore']);
  const ground=await load('duffelGround',transport,['searchDuffelStaysCore']);
  const mapping=await load('bookingMapper',{text,upper,lower,record},['bookingError','toDuffelOfferSearch','mapOfferForHome']);
  const core=await load('customerBooking',{...air,...ground,...mapping,text,upper,lower,record,
    getDestinationFlowCatalogCore:async()=>({ok:false}),getPublishedAirlineBrandsCore:async()=>new Map(),
    getPublicAirlineRecommendationTiersCore:async()=>[]},['searchUnifiedOffersCore']);
  const outer=new JSDOM('<iframe></iframe>',{runScripts:'outside-only',pretendToBeVisual:true});
  t.after(()=>outer.window.close());
  const w=outer.window.document.querySelector('iframe').contentWindow;
  w.scrollTo=()=>{};
  w.document.body.innerHTML=await read('skandi-embeds/booking/skandi-booking-flow.html');
  w.eval(await read('skandi-embeds/booking/skandi-booking-flow.js'));
  for(const tripType of ['package','flightOnly','hotelOnly']){
    const page=await hostHarness({},new Map(),{searchUnifiedOffers:core.searchUnifiedOffersCore});
    const path=page.planning.startBookingSearch({...search,tripType},'HOME');
    await page.host.startSearch(new URL(path,'https://example.test').searchParams.get('searchId'));
    await page.host.handleMessage({type:'BOOKING_OFFER_READY',source:'SKANDI_BOOKING_OFFER'});
    const result=page.messages.at(-1);
    assert.equal(result.type,'BOOKING_SEARCH_RESULTS');
    assert.equal(result.payload.errors.length,0);
    if(tripType==='package'){
      assert.equal(result.payload.items.length,1);
      assert.equal(result.payload.items[0].price.amount,700);
      assert.equal(result.payload.items[0].stay.checkInDate,plus(61));
    }
    for(const message of page.messages){
      w.dispatchEvent(new w.MessageEvent('message',{source:outer.window,data:clone(message)}));
    }
    assert(w.document.querySelector(tripType==='flightOnly'?'.flight-result':'.bk-card'),tripType);
  }
  assert.equal(calls.length,5);
  assert(calls.every(([path,data])=>(path==='/stays/search'?data.guests:data.passengers).length===2));
});

test('denied room search offers scoped public profiles and a new flight search without a cart',async()=>{
  const {createDestinationContent}=await moduleInVm('src/public/destinationContent.js',
    {inventoryCardImage:()=> 'https://example.org/photo.jpg'},['createDestinationContent']);
  const records=[
    {id:'arn',entityType:'AIRPORT',code:'ARN'},
    {id:'sto',entityType:'CITY',code:'STO',name:'Stockholm',details:{searchAirportIata:'ARN'}},
    {id:'only',entityType:'HOTEL',name:'Test Property',parentEntityId:'sto',details:{contactPhone:'private'}},
    {id:'outside',entityType:'HOTEL',name:'Elsewhere'}
  ];
  let stays=0,flights=0,carts=0;
  const api=await moduleInVm('src/backend/SKANDI_CORE/customerBooking.js',{
    text,upper,lower,record,createDestinationContent,getDestinationFlowCatalogCore:async()=>({ok:true,records}),
    getPublishedAirlineBrandsCore:async()=>new Map(),getPublicAirlineRecommendationTiersCore:async()=>[],
    toDuffelOfferSearch:()=>({coreRequest:{},searchContext:{}}),mapOfferForHome:x=>x,
    searchDuffelOffersCore:async()=>{flights++;return {offers:[{...holidayFlight('off_live',400),totalAmount:'400',totalCurrency:'USD'}]}},
    searchNuiteeStays:async()=>{stays++;throw Object.assign(new Error('private detail'),{provider:'Nuitee',status:403,code:'NUITEE_UNAUTHORIZED'})}
  },['searchUnifiedOffersCore']);
  const page=await hostHarness({},new Map(),{searchUnifiedOffers:api.searchUnifiedOffersCore,
    beginGuestBookingSession:async()=>{carts++}});
  const command=(type,extra={})=>page.host.handleMessage({source:'SKANDI_BOOKING_OFFER',type,...extra});
  const search={...holidaySearch,destinationCode:'STO',destinationType:'CITY',location:{latitude:59,longitude:18},maxTripTotal:500};
  const path=page.planning.startBookingSearch(search,'HOME');
  await page.host.startSearch(new URL(path,'https://example.test').searchParams.get('searchId'));
  await command('BOOKING_OFFER_READY');
  const result=page.messages.at(-1).payload;
  assert.equal(result.errors[0].code,'NUITEE_UNAUTHORIZED');
  assert.equal(stays,1);
  assert.equal(result.items.length,0);
  assert.equal(result.standalone.flightOnly.amount,400);
  assert.equal(result.hotelDirectory.length,1);
  assert.equal(result.hotelDirectory[0].name,'Test Property');
  assert.doesNotMatch(JSON.stringify(result),/private|Elsewhere|INSUFFICIENT_PERMISSIONS/);
  await command('BOOKING_BROWSE_HOTEL',{id:'outside',path:'https://example.org'});
  assert.equal(page.navigations.length,0);
  await command('BOOKING_BROWSE_HOTEL',{id:'only',path:'https://example.org'});
  assert.equal(page.navigations[0],result.hotelDirectory[0].path);
  assert.match(page.navigations[0],/hotelId=only/);
  await command('BOOKING_SEARCH_COMPONENT',{tripType:'flightOnly'});
  const next=page.messages.at(-1).payload;
  assert.equal(next.search.tripType,'flightOnly');
  assert.equal(next.search.maxTripTotal,undefined);
  assert.equal(next.items[0].id,'off_live');
  assert.equal(flights,2);
  assert.equal(stays,1);
  await command('BOOKING_BROWSE_HOTEL',{id:'only'});
  assert.equal(page.navigations.length,1);
  assert.equal(carts,0);
  const airport=await api.searchUnifiedOffersCore({...search,tripType:'hotelOnly',destinationType:'AIRPORT',destinationCode:'ARN'});
  assert.deepEqual(clone(airport.hotelDirectory.map(h=>h.id)),['only']);
  const unknown=await api.searchUnifiedOffersCore({...search,tripType:'hotelOnly',destinationCode:'NONE'});
  assert.equal(unknown.hotelDirectory.length,0);
});

test('offer limits apply after matching, and keep the cheapest compatible flight for each stay',async()=>{
  const api=await moduleInVm('src/backend/SKANDI_CORE/customerBooking.js',{text,upper,lower,record},['packageSearchItems','packageChoices']);
  const one=holidayFixture().items[0].stay;
  const earlier=Array.from({length:24},(_,index)=>holidayFlight('off_'+index,50+index,'01'));
  const overnight=holidayFlight('off_night',300);
  const cheaper=Array.from({length:22},(_,index)=>({...one,staySearchResultId:'srr_'+index,
    checkInDate:'2090-06-01',price:{amount:index+1,currency:'EUR'}}));
  const items=api.packageSearchItems([...earlier,overnight],[...cheaper,one],holidaySearch);
  assert.equal(items.length,1);
  assert.equal(items[0].flightOfferId,overnight.id);
  const both=api.packageSearchItems([...earlier,overnight],[one,{...one,staySearchResultId:'srr_same',checkInDate:'2090-06-01'}],holidaySearch);
  const options=api.packageChoices([...earlier,overnight],both);
  assert.equal(options.length,24);
  assert.equal(both.length,2);
  for(const item of both){
    assert(item.compatibleFlightIds.includes(item.flightOfferId));
    assert(item.compatibleFlightIds.every(id=>options.some(option=>option.id===id)));
  }
});

test('host rejects forged, cross-property, expired and mismatched options and passes the exact chosen pair',async()=>{
  const selected=[],data=holidayFixture();
  const page=await hostHarness({},new Map(),{
    searchUnifiedOffers:async()=>data,
    fetchStayRates:async({searchResultId})=>({searchResultId,rates:[...availableRates(),
      {...availableRates()[0],id:'rat_old',expiresAt:'2000-01-01'},
      {...availableRates()[0],id:'rat_wrong',totalCurrency:'EUR'}]}),
    createBookingCartFromOffer:async({offer})=>{selected.push(offer);return {cartId:'cart-1',cartToken:'a'.repeat(64)}}
  });
  const command=(type,extra={})=>page.host.handleMessage({source:'SKANDI_BOOKING_OFFER',type,...extra});
  const path=page.planning.startBookingSearch(holidaySearch,'HOME');
  await page.host.startSearch(new URL(path,'https://example.test').searchParams.get('searchId'));
  await command('BOOKING_OFFER_READY');
  const choice={offerId:data.items[0].id,rateId:'rat_2',flightId:'off_later'};
  await command('BOOKING_ROOMS_REQUEST',{offerId:choice.offerId,requestId:'2'});
  assert.equal(page.messages.at(-1).payload.rates.length,2);
  for(const patch of [{offerId:data.items[1].id},{flightId:'off_forged'},{rateId:'rat_old'},{rateId:'rat_wrong'}]){
    await command('BOOKING_SEARCH_SELECT',{...choice,...patch});assert.equal(page.messages.at(-1).type,'BOOKING_ERROR');
  }
  assert.equal(selected.length,0);
  await command('BOOKING_SEARCH_SELECT',{...choice,price:1});
  assert.equal(selected.length,1);assert.equal(selected[0].price.amount,1110);
  assert.equal(selected[0].flightOfferId,'off_later');assert.equal(selected[0].stayRateId,'rat_2');
});
for(const productType of ['HOTEL_ONLY','PACKAGE','FLIGHT_ONLY']){
  test(productType+' guided checkout skips empty services and pauses on review before preparing payment',async()=>{
    const cart={status:'Open',cartId:'cart-1',productType,flow:{currentStep:'offer'},total:800,currency:'USD'};
    const calls=[];
    const stage=(currentStep,status)=>{Object.assign(cart,{flow:{journey:2,currentStep},status});return clone(cart)};
    const payment=async()=>{calls.push('pay');return {cart:stage('payment','PaymentPending'),payment:{}}};
    const page=await hostHarness({searchId:'search-1'},new Map(),{
      authentication:{loggedIn:()=>false},loadBookingCart:async()=>clone(cart),
      acceptBookingOffer:async()=>stage('apis','OfferAccepted'),
      saveHotelGuests:async()=>stage('seats','TravelersSaved'),saveBookingTravelers:async()=>stage('extras','TravelersSaved'),
      loadBookingExtras:async()=>{calls.push('bags');return {items:[]}},
      storeBookingExtras:async()=>stage('transfer','ExtrasSaved'),loadSignatureTransfers:async()=>({options:[]}),
      storeSignatureTransfer:async()=>stage('seats','TravelersPending'),
      loadSeatMaps:async()=>{calls.push('seats');return {unavailable:true}},
      storeSeatSelections:async input=>{assert.equal(input.skipped,true);return {cart:stage('review','PaymentReady')}},
      prepareBookingPayment:payment,prepareHotelPayment:payment
    });
    const command=(type,extra={})=>page.host.handleMessage({source:'SKANDI_BOOKING_OFFER',type,...extra});
    await page.host.startFromLocation();await command('BOOKING_OFFER_READY');
    await command('BOOKING_SEARCH_SELECT',{offerId:'off_1'});
    await command('BOOKING_OFFER_ACCEPTED',{termsAccepted:true,journey:2});
    assert.equal(page.messages.at(-1).type,'APIS_CART_RULES_LOADED');
    await command('APIS_SAVE_AND_CONTINUE',{travelers:[]});
    assert.equal(page.messages.at(-1).type,'BOOKING_REVIEW_LOADED');
    assert.equal(page.messages.some(m=>['BOOKING_EXTRAS_LOADED','SIGNATURE_TRANSFER_OPTIONS','SEATMAP_LOADED'].includes(m.type)),false);
    assert.deepEqual(calls,productType==='HOTEL_ONLY'?[]:['bags','seats']);
    await command('BOOKING_NAVIGATE',{path:'/booking/payment'});
    assert.equal(page.messages.at(-1).type,'BOOKING_REVIEW_LOADED');
    await command('BOOKING_REVIEW_ACCEPT');assert.equal(page.messages.at(-1).type,'PAYMENT_SESSION_LOADED');
    await command('BOOKING_BACK_TO_RESULTS');assert.equal(page.messages.at(-1).type,'BOOKING_ERROR');
    assert.equal(calls.filter(c=>c==='pay').length,1);
  });
}
test('mobile package UI compares three stays, ignores stale rooms, updates totals and posts only selected IDs',async t=>{
  const {JSDOM}=require('jsdom');
  const outer=new JSDOM('<iframe></iframe>',{runScripts:'outside-only',pretendToBeVisual:true});
  t.after(()=>outer.window.close());
  const w=outer.window.document.querySelector('iframe').contentWindow,doc=w.document;
  const errors=[],sent=[];w.addEventListener('error',event=>errors.push(event.error));
  w.matchMedia=()=>({matches:true,addEventListener(){}});w.scrollTo=()=>{};
  doc.body.innerHTML='<div id="skandi-app-root">'+await read('skandi-embeds/booking/skandi-booking-flow.html')+'</div>';
  outer.window.postMessage=m=>sent.push(m);
  w.eval(await read('skandi-embeds/booking/skandi-booking-flow.js'));
  const post=(type,payload)=>w.dispatchEvent(new w.MessageEvent('message',{source:outer.window,data:{source:'SKANDI_WIX_PARENT',journey:2,type,payload}}));
  const find=key=>doc.querySelector('.active-view [data-bk="'+key+'"]');
  const data=holidayFixture();
  post('BOOKING_SEARCH_RESULTS',data);
  assert.deepEqual(errors,[]);
  assert.equal(doc.querySelectorAll('.bk-card').length,4);
  const country=doc.querySelector('.active-view #bk-nationality');
  assert.equal(country.value,'US');
  country.value='SE';
  doc.querySelector('.active-view [data-action="rate-nationality"]').click();
  assert.equal(sent.at(-1).guestNationality,'SE');
  post('BOOKING_SEARCH_RESULTS',{...data,search:{...data.search,guestNationality:'SE'}});
  assert.equal(doc.querySelector('.active-view #bk-nationality').value,'SE');
  assert.equal(doc.querySelectorAll('.active-view .flow-step').length,5);
  for(let i=0;i<3;i++)doc.querySelectorAll('[data-bk="compare"]')[i].click();
  assert.equal(doc.querySelectorAll('[data-bk="compare"]')[3].disabled,true);
  find('table').click();assert.equal(doc.querySelectorAll('.bk-compare .bk-card').length,3);
  find('rooms').click();
  const {offerId,requestId}=sent.at(-1);
  assert.equal(sent.at(-1).type,'BOOKING_ROOMS_REQUEST');
  post('BOOKING_ROOMS_RESULT',{offerId,requestId:'stale',rates:availableRates()});
  assert.equal(find('rate'),null);
  post('BOOKING_ROOMS_RESULT',{offerId,requestId,rates:availableRates()});
  assert.deepEqual(errors,[]);
  doc.querySelectorAll('[data-bk="rate"]')[1].click();doc.querySelectorAll('[data-bk="air"]')[1].click();
  await new Promise(resolve=>setTimeout(resolve,70));
  assert.deepEqual(errors,[]);
  assert.match(doc.querySelector('#bk-dock').textContent,/1,110/);
  doc.querySelector('#bk-dock .bk-open').click();
  assert.equal(doc.querySelector('.booking-app-planner').open,true);
  doc.querySelector('#bk-dock .bk-open').click();
  doc.querySelector('#bk-dock .btn').click();
  assert.deepEqual(clone(sent.at(-1)),{type:'BOOKING_SEARCH_SELECT',source:'SKANDI_BOOKING_OFFER',offerId,rateId:'rat_2',flightId:'off_later'});
  const cart={total:1150,currency:'USD',search:holidaySearch,productType:'PACKAGE',selectedOffer:data.packageFlights[1],
    stayQuote:{accommodation:{name:'First Hotel'},room:{name:'Double Deluxe'},totalAmount:650,totalCurrency:'USD'}};
  post('BOOKING_CART_LOADED',{cart,estimate:{amount:1110,currency:'USD'}});
  assert.match(doc.getElementById('root-offer').textContent,/price changed/);
  post('BOOKING_REVIEW_LOADED',{cart:{...cart,flow:{journey:2}},editable:true});
  doc.querySelector('[data-action="bk-pay"]').click();assert.equal(sent.at(-1).type,'BOOKING_REVIEW_ACCEPT');
  assert.deepEqual(errors,[]);
});

test('Wix host keeps Nuitée selections private and binds the chosen room to the original package',async()=>{
  const data=holidayFixture(), selected=[],searches=[];
  let roomRequests=0;
  const hotel=data.items[0],searchResultId="nts_"+"a".repeat(32),rateId="ntr_"+"b".repeat(32);
  hotel.staySearchResultId=searchResultId;
  Object.assign(hotel.stay,{id:searchResultId,staySearchResultId:searchResultId,provider:"Nuitee",
    nuiteeToken:{ciphertext:"search-only"}});
  const page=await hostHarness({},new Map(),{
    searchUnifiedOffers:async({search})=>{searches.push(search);return data},
    fetchStayRates:async input=>{
      roomRequests++;
      assert.equal(input.searchResultId,searchResultId);
      assert.equal(input.nuiteeToken.ciphertext,'search-only');
      return {searchResultId,rates:[{...availableRates()[1],rateId,id:rateId,nuiteeToken:{ciphertext:'selected-rate'}}]};
    },
    createBookingCartFromOffer:async({offer})=>{selected.push(offer);return {cartId:'cart-1',cartToken:'a'.repeat(64)}}
  });
  const command=(type,extra={})=>page.host.handleMessage({source:'SKANDI_BOOKING_OFFER',type,...extra});
  const path=page.planning.startBookingSearch(holidaySearch,'HOME');
  await page.host.startSearch(new URL(path,'https://example.test').searchParams.get('searchId'));
  await command('BOOKING_OFFER_READY');
  assert.doesNotMatch(JSON.stringify(page.messages),/search-only/);
  await command('BOOKING_SEARCH_REFRESH',{guestNationality:'NO'});
  assert.equal(searches.at(-1).guestNationality,'NO');
  await Promise.all(['1','2'].map(requestId=>command('BOOKING_ROOMS_REQUEST',{offerId:hotel.id,requestId})));
  assert.equal(roomRequests,1);
  assert.deepEqual(page.messages.slice(-2).map(r=>r.payload.requestId),['1','2']);
  assert.equal(page.messages.at(-1).payload.rates[0].id,rateId);
  assert.doesNotMatch(JSON.stringify(page.messages),/selected-rate/);
  await command('BOOKING_SEARCH_SELECT',{offerId:hotel.id,rateId,flightId:'off_later',nuiteeToken:{ciphertext:'forged'}});
  assert.equal(selected[0].nuiteeToken.ciphertext,'selected-rate');
  assert.equal(selected[0].price.amount,1110);
});
