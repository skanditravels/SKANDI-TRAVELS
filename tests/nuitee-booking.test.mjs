import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

// Exercise actual Velo modules in memory. Only the network, secrets manager,
// ownership database, flight service and payment processor are synthetic.
function load(name, context, names) {
  const src=readFileSync(new URL('../src/backend/SKANDI_CORE/'+name+'.js',import.meta.url),'utf8')
    .replace(/^import\s+[^;]*;\s*$/gm,'').replace(/^export /gm,'');
  return new Function(...Object.keys(context),src+'\nreturn {'+names+'}')( ...Object.values(context) );
}
const day=n=>new Date(Date.now()+n*86400000).toISOString().slice(0,10);
const customer={memberId:'test-member'};
const search={tripType:'hotelOnly',destination:'ARN',destinationIata:'ARN',language:'SV',currency:'SEK',
  departureDate:day(30),returnDate:day(34),rooms:2,adults:3,children:1,childAges:[6]};
const guests=['Anna','Bea','Cam','Dan'].map(givenName=>({givenName,familyName:'Example',nationality:'SE'}));
const contact={email:'guest@example.invalid',phoneNumber:'+12025550103'};
const cartId='32345678-1234-4234-8234-123456789012';
const offerId='test-private-offer-'+'.'.repeat(1200);
const prebookId='test-private-hold';
const hotelId='lp1a02f';
const pay={cartId,paymentIntentId:'pi_test',termsAccepted:true};

function fixture(opts={}) {
  const events=[],calls=[],payments=[],items=[];
  const config={NUITEE_API_KEY:'sandbox_fixture',BOOKING_PAYLOAD_KEY:randomBytes(32).toString('hex'),...opts.config};
  const secrets={getSecretValue:async key=>({value:config[key]})};
  const base={createCipheriv,createDecipheriv,createHash,randomBytes,secrets,elevate:f=>f};
  const validation=load('platformValidation',{},'text,upper,lower,record');
  const security=load('bookingSecurity',{...base,...validation},'encryptBookingData,decryptBookingData');
  const mapper=load('bookingMapper',validation,'bookingError,toPublicCart,combineServiceSelections,mapOfferForCart');
  const {assertStripeAuthorization}=load('stripeClient',base,'assertStripeAuthorization');
  let row, intent, request, booked;
  function respond(url,params) {
    const {method,headers}=params, body=params.body?JSON.parse(params.body):null;
    const path=new URL(url).pathname;
    assert.equal(headers['X-API-Key'],config.NUITEE_API_KEY);
    assert.equal(new URL(url).origin,path==='/v3.0/hotels/rates'?'https://api.liteapi.travel':'https://book.liteapi.travel');
    calls.push({path,method,body});
    const reply=(data,status=200)=>({ok:status<300,status,text:async()=>JSON.stringify(data)});
    if(opts.status)return reply({error:{code:opts.status,message:'sensitive-provider-text'}},opts.status);
    if(path==='/v3.0/hotels/rates')request=body;
    const rates=()=>request.occupancies.map(({adults,children},i)=>({
      name:'Test room',boardType:'BB',boardName:'Breakfast',occupancyNumber:i+1,
      adultCount:adults,childCount:children.length,childrenAges:children,paymentTypes:['NUITEE_PAY'],
      retailRate:{total:[{amount:100.25,currency:request.currency}],taxesAndFees:[
        {amount:12.10,included:true,currency:'SEK'},{amount:5,included:false,currency:'EUR'}]},
      cancellationPolicies:{refundableTag:'RFN',cancelPolicyInfos:[
        {cancelTime:day(26)+' 02:00:00',timezone:'GMT',currency:'SEK',type:'amount',amount:100.25}]}
    }));
    const total=()=>request.occupancies.length*100.25;
    if(path==='/v3.0/hotels/rates'){
      events.push('rates');
      const rate={offerId,rates:rates(),offerRetailRate:{amount:total(),currency:request.currency}};
      opts.editRate?.(rate);
      return reply({data:[{hotelId,roomTypes:[rate]}],hotels:[{id:hotelId,name:'Test Hotel',
        main_photo:'https://example.invalid/hotel.jpg',rating:8.6,address:'Test address'}]});
    }
    if(path==='/v3.0/rates/prebook'){
      events.push('prebook');
      const data={offerId,prebookId,hotelId,checkin:request.checkin,checkout:request.checkout,currency:request.currency,
        price:total(),roomTypes:[{rates:rates()}],boardChanged:false,cancellationChanged:false,secretKey:'private-transaction'};
      opts.editPrebook?.(data,events.filter(e=>e==='prebook').length);
      return reply({data});
    }
    if(path==='/v3.0/rates/book'){
      events.push('book');
      if(opts.duplicate)return reply({error:{code:4005}},400);
      if(opts.disconnect)throw new Error('sensitive-provider-text');
      booked={bookingId:'T987',status:'CONFIRMED',hotelConfirmationCode:'HOTEL1',clientReference:body.clientReference,
        hotel:{hotelId,name:'Test Hotel'},checkin:request.checkin,checkout:request.checkout,price:total(),currency:'SEK',
        lastFreeCancellationDate:day(24),...opts.booking};
      return reply({data:booked});
    }
    if(method==='GET')return reply({data:booked});
    if(method==='PUT')return reply({data:{bookingId:booked.bookingId,status:'CANCELLED',refund_amount:booked.price,currency:'SEK'}});
    throw Error('Unexpected network request');
  }
  const meterCalls=[];
  const rpcRequest=async ({functionName,body})=>{
    assert.equal(functionName,'nuitee_request_v1');
    meterCalls.push(body);
    if(opts.meter)return opts.meter(body);
    const {p_action,p_args}=body;
    if(p_action==='begin')return {state:'allowed',ticket:randomBytes(16).toString('hex')};
    return p_args.prices ? {state:'cached',prices:p_args.prices,checkedAt:new Date().toISOString(),expiresAt:new Date(Date.now()+600000).toISOString()} : {state:'finished'};
  };
  const usage=load('nuiteeUsage',{createHash,rpcRequest},'meteredNuitee');
  const client=load('nuiteeClient',{...base,...usage,fetch:respond},'nuiteeClient,nuiteeError');
  const hotel=load('nuiteeStays',{...base,...client,...security},
    'searchNuiteeStays,nuiteeHomePrices,refreshNuiteeQuote,fetchNuiteeRates,quoteNuiteeRate,getNuiteeQuote,assertNuiteeSearch,verifyNuiteeGuests,verifyNuiteePayment,createNuiteeBooking,getNuiteeBooking,cancelNuiteeBooking');
  const store={
    addCartItem:async(_,item)=>items.push(item),
    createOwnedCart:async(_,input)=>row={cart_id:cartId,...input},
    getOwnedCartByOffer:async(_,id)=>row?.selectedOfferId===id?row:null,
    getOwnedCart:async()=>row,
    updateOwnedCart:async(_,id,patch)=>row={...row,...patch},
    transitionOwnedCart:async(_,id,from,to)=>{
      if(from!==row.status)return false;
      row={...row,status:to};return true;
    },
    recordPaymentEventOnce:async event=>payments.push(event)
  };
  const stripe={
    assertStripeAuthorization,
    duffelAmountToMinor:n=>Math.round(100*n),
    getStripePublishableKey:async()=>opts.key||'pk_test_local',
    createStripePaymentIntent:async input=>{
      events.push('authorize');
      return intent={...input,id:'pi_test',capture_method:input.captureMethod,livemode:opts.live||false,status:'requires_capture'};
    },
    retrieveStripePaymentIntent:async()=>intent,
    cancelStripePaymentIntent:async()=>({status:'canceled'}),
    captureStripePaymentIntent:async()=>{
      events.push('capture');
      if(opts.captureError)throw Error('Processor temporarily unavailable');
      return {...intent,status:'succeeded'};
    }
  };
  const recovery=load('bookingReconciliation',{...store,...stripe,...mapper},'markBookingReconciliationRequired,voidUnusedAuthorization');
  const flight={id:'off_test',liveMode:opts.airLive||false,totalAmount:'800.00',totalCurrency:opts.airCurrency||'SEK',
    expiresAt:day(2),slices:[{segments:[{arrivingAt:day(30)}]},{segments:[{departingAt:day(34)}]}]};
  const flights={
    refreshDuffelOfferCore:async()=>({offer:flight}),priceDuffelOfferCore:async()=>({offer:flight}),
    toDuffelOfferSearch:s=>({searchContext:s}),assertOfferMatchesSearch:()=>{},toDuffelOrderPassengers:p=>p,
    createDuffelOrderCore:async()=>{events.push('flight');if(opts.airFail)throw Error('air');
      return {order:{id:'ord_test',bookingReference:'AIR1',status:'confirmed'}};}
  };
  const core=load('customerBooking',{...hotel,...validation,...mapper,...security,...recovery,...store,...stripe,...flights,
    getDestinationFlowCatalogCore:async()=>({ok:false})},
    'searchUnifiedOffersCore,fetchStayRatesCore,createBookingCartFromOfferCore,saveHotelGuestsCore,prepareHotelPaymentCore,commitHotelBookingCore,prepareBookingPaymentCore,commitPackageBookingCore');
  async function select(){
    const result=await core.searchUnifiedOffersCore({search:{...search}});
    assert.deepEqual(result.errors,[]);
    const item=result.items[0];
    const response=await core.fetchStayRatesCore({searchResultId:item.id,nuiteeToken:item.nuiteeToken});
    const rate=response.rates[0];
    return {...item,nuiteeToken:rate.nuiteeToken,rateId:rate.id,stayRateId:rate.id,price:{amount:1,currency:'EUR'}};
  }
  async function ready(pack=false){
    const offer=await select(), criteria={...search};
    if(pack){
      criteria.tripType='package';
      Object.assign(offer,{itemType:'PACKAGE',flightOfferId:flight.id});
    }
    await core.createBookingCartFromOfferCore(customer,{search:criteria,offer});
    if(pack){
      row.payload.secureTravelers=await security.encryptBookingData({passengers:guests,contact});
      await core.prepareBookingPaymentCore(customer,{cartId});
    }else{
      await core.saveHotelGuestsCore(customer,{cartId,...contact,guests});
      await core.prepareHotelPaymentCore(customer,{cartId});
    }
  }
  return {hotel,core,config,select,ready,meterCalls,calls,events,items,payments,get row(){return row},get intent(){return intent}};
}

test('Nuitée hotel, from search through an authorized Stripe capture and retrieval',async()=>{
  const f=fixture();
  await f.ready();
  const [destination,detail,prebook]=f.calls;
  assert.equal(destination.body.guestNationality,'SE');
  assert.equal(destination.body.iataCode,'ARN');
  assert.deepEqual(destination.body.occupancies,[{adults:2,children:[6]},{adults:1,children:[]}]);
  assert.deepEqual(detail.body.hotelIds,[hotelId]);
  assert.equal(detail.body.sessionId,destination.body.sessionId);
  assert.deepEqual(prebook.body,{offerId,usePaymentSdk:false});
  assert.equal(f.intent.amount,20050);
  assert.equal(f.intent.capture_method,'manual');
  assert.equal(f.row.payload.stayQuote.taxAmount,'24.20');
  assert.equal(f.row.payload.stayQuote.dueAtAccommodationAmount,'10.00');
  assert.equal(f.row.payload.stayQuote.dueAtAccommodationCurrency,'EUR');
  assert.doesNotMatch(JSON.stringify(f.row),/test-private|private-transaction|sandbox_fixture/);
  const result=await f.core.commitHotelBookingCore(customer,pay);
  assert.equal(result.bookingReference,'HOTEL1');
  assert.equal(result.orderId,'ntb_s_T987');
  assert.equal(f.payments[0].payload.nuiteeStayBookingId,result.orderId);
  await f.core.commitHotelBookingCore(customer,pay);
  assert.deepEqual(f.events,['rates','rates','prebook','prebook','authorize','book','capture']);
  const body=f.calls.at(-1).body;
  assert.equal(body.clientReference,'SK-'+cartId);
  assert.equal(body.prebookId,prebookId);
  assert.deepEqual(body.payment,{method:'ACC_CREDIT_CARD'});
  assert.deepEqual(body.guests.map(g=>[g.occupancyNumber,g.firstName]),[[1,'Anna'],[2,'Bea']]);
  assert.equal(body.holder.phone,contact.phoneNumber);
  assert.doesNotMatch(JSON.stringify(body),/pi_test|cardNumber|passport|sandbox_fixture/);
  assert.equal((await f.hotel.getNuiteeBooking({bookingId:result.orderId})).booking.reference,'HOTEL1');
  assert.equal((await f.hotel.cancelNuiteeBooking({bookingId:result.orderId})).booking.status,'CANCELLED');
  assert.equal(f.calls.at(-1).method,'PUT');
  await assert.rejects(f.hotel.getNuiteeBooking({bookingId:'ntb_l_T987'}));
});
test('Nuitée + Duffel package captures only once after both suppliers confirm',async()=>{
  const f=fixture();
  await f.ready(true);
  assert.equal(f.intent.amount,100050);
  assert.deepEqual(f.items.map(i=>i.payload.provider),['Duffel','Nuitee']);
  await f.core.commitPackageBookingCore(customer,pay);
  await f.core.commitPackageBookingCore(customer,pay);
  assert.deepEqual(f.events,['rates','rates','prebook','prebook','authorize','book','flight','capture']);
  assert.equal(f.row.payload.stayBooking.id,'ntb_s_T987');
  assert.equal(f.row.payload.airOrder.id,'ord_test');
});


for(const [label,editPrebook] of Object.entries({
  'price':d=>d.price+=1,'property':d=>d.hotelId='lp11','currency':d=>d.currency='EUR',
  'board':d=>d.boardChanged=true,'dates':d=>d.checkout=day(35),
  'fee':d=>d.roomTypes[0].rates[0].retailRate.taxesAndFees[1].amount+=1,
  'cancellation':d=>d.roomTypes[0].rates[0].cancellationPolicies.cancelPolicyInfos[0].amount=9999,
  'guest count':d=>d.roomTypes[0].rates[1].adultCount=2,
  'expiry':d=>d.expiresAt=day(-1)
})){
  test('Nuitée rejects a change to '+label+' before any payment',async()=>{
    const f=fixture({editPrebook});
    await assert.rejects(f.ready(),{code:'STAY_RATE_REQUIRED'});
    assert.deepEqual(f.events,['rates','rates','prebook']);
    assert.equal(f.row,undefined);
  });
}
test('Nuitée refuses forged, swapped, expired or cross-environment selections',async()=>{
  const f=fixture();
  const {items}=await f.hotel.searchNuiteeStays({...search,accommodationId:hotelId});
  const {id:searchResultId,nuiteeToken}=items[0];
  const bad={...nuiteeToken,ciphertext:'!'+nuiteeToken.ciphertext.slice(1)};
  await assert.rejects(f.hotel.fetchNuiteeRates({searchResultId,nuiteeToken:bad}),{code:'STAY_SEARCH_RESULT_REQUIRED'});
  await assert.rejects(f.hotel.fetchNuiteeRates({searchResultId:'nts_other',nuiteeToken}));
  await assert.rejects(f.hotel.quoteNuiteeRate({rateId:searchResultId,nuiteeToken}));
  f.config.NUITEE_API_KEY='prod_unit';
  await assert.rejects(f.hotel.fetchNuiteeRates({searchResultId,nuiteeToken}));
  f.config.NUITEE_API_KEY='sandbox_fixture';
  const now=Date.now;
  try{
    Date.now=()=>now()+21*60000;
    await assert.rejects(f.hotel.fetchNuiteeRates({searchResultId,nuiteeToken}));
  }finally{Date.now=now}
  assert.equal(f.calls.length,1);
});
test('Nuitée filters property-paid or inconsistent offers and requires exact guest ages',async()=>{
  for(const editRate of [r=>r.rates[0].paymentTypes=['PROPERTY_PAY'],r=>r.rates[0].occupancyNumber=2,
    r=>r.offerRetailRate.amount=501,r=>r.rates[0].childrenAges=[7]]){
    const f=fixture({editRate});
    assert.deepEqual((await f.hotel.searchNuiteeStays(search)).items,[]);
  }
  const f=fixture();
  await assert.rejects(f.hotel.searchNuiteeStays({...search,childAges:[]}));
  await assert.rejects(f.hotel.searchNuiteeStays({...search,adults:1}));
  await assert.rejects(f.hotel.searchNuiteeStays({...search,accommodationId:'lp1?foo'}));
  assert.equal(f.calls.length,0);
  const exact=await f.hotel.searchNuiteeStays({...search,accommodationId:'lp2'});
  assert.deepEqual(exact.items,[]);
});
test('Nationality and market are independent. Only verification of the current room can start a cart',async()=>{
  const f=fixture();
  await f.hotel.searchNuiteeStays({...search,guestNationality:'NO',location:{latitude:60,longitude:18},radiusKm:3});
  assert.equal(f.calls[0].body.guestNationality,'NO');
  assert.equal(f.calls[0].body.currency,'SEK');
  assert.equal(f.calls[0].body.radius,3000);
  const offer=await f.select();
  await assert.rejects(f.core.createBookingCartFromOfferCore(customer,{offer,search:{...search,adults:2}}));
  await assert.rejects(f.core.createBookingCartFromOfferCore(customer,{offer,search:{...search,guestNationality:'NO'}}));
  await f.core.createBookingCartFromOfferCore(customer,{offer,search});
  const resumed=await f.core.createBookingCartFromOfferCore(customer,{offer,search});
  assert.equal(resumed.recoveredExistingCart,true);
  assert.equal(f.items.length,1);
  await assert.rejects(f.core.saveHotelGuestsCore(customer,{cartId,...contact,guests:guests.map(g=>({...g,nationality:'NO'}))}),
    {code:'STAY_GUESTS_INVALID'});
});
test('Nuitée fails closed on missing keys, authorization denial, mixed mode and mixed currencies',async()=>{
  const f=fixture({config:{NUITEE_API_KEY:''}});
  await assert.rejects(f.hotel.searchNuiteeStays(search),{code:'SECRET_CONFIGURATION_ERROR'});
  assert.equal(f.calls.length,0);
  const denied=fixture({status:401});
  await assert.rejects(denied.hotel.searchNuiteeStays(search),error=>{
    assert.equal(error.code,'NUITEE_UNAUTHORIZED');
    assert.doesNotMatch(String(error)+JSON.stringify(error),/sensitive-provider-text|sandbox_fixture/);
    return true;
  });
  const mismatch=fixture({key:'pk_live_simulated'});
  await assert.rejects(mismatch.ready(),{code:'HOTEL_PAYMENT_MODE_MISMATCH'});
  assert.ok(!mismatch.intent);
  await assert.rejects(fixture({airLive:true}).ready(true),{code:'PACKAGE_MODE_MISMATCH'});
  await assert.rejects(fixture({airCurrency:'EUR'}).ready(true),{code:'PACKAGE_CURRENCY_MISMATCH'});
  const noMethod=fixture({config:{NUITEE_API_KEY:'prod_simulated'},key:'pk_live_simulated'});
  await assert.rejects(noMethod.ready(),{code:'SECRET_CONFIGURATION_ERROR'});
  assert.ok(!noMethod.intent);
});
test('The agency settlement method comes only from the backend, with no real payment or supplier call',async()=>{
  const f=fixture({config:{NUITEE_API_KEY:'prod_simulated',NUITEE_PAYMENT_METHOD:'WALLET'},key:'pk_live_simulated',live:true});
  await f.ready();
  await f.core.commitHotelBookingCore(customer,{...pay,payment:{method:'ACC_CREDIT_CARD'}});
  assert.deepEqual(f.calls.at(-1).body.payment,{method:'WALLET'});
  assert.equal(f.row.payload.stayBooking.id,'ntb_l_T987');
});
for(const [label,opts] of Object.entries({
  disconnect:{disconnect:true},duplicate:{duplicate:true},pending:{booking:{status:'PENDING'}},
  'changed hotel':{booking:{hotel:{hotelId:'lp123'}}}, 'changed amount':{booking:{price:200.51}},
  'wrong reference':{booking:{clientReference:'SK-other'}}, 'partial package':{airFail:true},
  'capture failure':{captureError:true}
})){
  test('Nuitée recovery preserves '+label+' for review without rebooking',async()=>{
    const f=fixture(opts);
    await f.ready(Boolean(opts.airFail));
    const commit=opts.airFail?f.core.commitPackageBookingCore:f.core.commitHotelBookingCore;
    try{
      const result=await commit(customer,pay);
      assert.equal(result.reconciliationRequired,true);
    }catch(err){assert.equal(err.code,'BOOKING_RECONCILIATION_REQUIRED')}
    assert.equal(f.row.status,'ReconciliationRequired');
    await assert.rejects(commit(customer,pay),{code:'BOOKING_RECONCILIATION_REQUIRED'});
    assert.equal(f.events.filter(x=>x==='book').length,1);
    assert.equal(f.events.filter(x=>x==='capture').length,opts.captureError?1:0);
    assert.equal(f.payments.length,0);
    if(opts.airFail||opts.captureError)assert.equal(f.row.payload.stayBooking.id,'ntb_s_T987');
  });
}
test('Paid cancellation or no free deadline requires staff review without submitting a cancellation',async()=>{
  const f=fixture({booking:{lastFreeCancellationDate:null}});
  await f.ready();
  const {orderId}=await f.core.commitHotelBookingCore(customer,pay);
  await assert.rejects(f.hotel.cancelNuiteeBooking({bookingId:orderId}),{code:'CANCELLATION_REVIEW_REQUIRED'});
  assert.ok(!f.calls.some(c=>c.method==='PUT'));
});
test('Published property mapping prefers an exact active channel and rejects ambiguities',()=>{
  const src=readFileSync(new URL('../src/public/destinationContent.js',import.meta.url),'utf8')
    .replace(/^import.*$/gm,'').replace(/^export /gm,'');
  const {stayMapping}=new Function(src+';return createDestinationContent(()=>[])')();
  const record={details:{duffelAccommodationId:'acc_ABC',channels:[{provider:'NUITEE',propId:hotelId}]}};
  assert.equal(stayMapping(record),hotelId);
  record.details.channels.push({provider:'NUITEE',propId:'lp188'});
  assert.equal(stayMapping(record),'');
  record.details.channels.forEach(c=>c.active=false);
  assert.equal(stayMapping(record),'acc_ABC');
});


test('Reservations requires a writable, active booking and never treats a failed PNR sync as success',async()=>{
  const f=fixture();
  let writable=false, syncAllowed=false, booking={id:cartId,status:'CANCELLED'};
  const src=readFileSync(new URL('../src/backend/SKANDI_CORE/reservations.web.js',import.meta.url),'utf8');
  const code=src.slice(src.indexOf('const clean='),src.indexOf('async function refreshResult'))+
    src.slice(src.indexOf('function providerBooking'),src.indexOf('async function createCarAndSync'))+
    src.slice(src.indexOf('async function searchResolvedStays'),src.indexOf('const ACTIONS='));
  const context={...f.hotel,
    requireReservationsAccessCore:async input=>{assert.equal(input.write,true);if(!writable)throw Error('Denied')},
    getAlteaBookingWorkspaceCore:async()=>({workspace:{booking,components:[]}}),
    syncDuffelGroundBookingToAlteaCore:async input=>{
      assert.equal(input.componentType,'HOTEL');
      assert.equal(input.providerBooking.provider,'Nuitee');
      if(!syncAllowed)throw Error('Sync failed');
      return {workspace:{booking}};
    }};
  const staff=new Function(...Object.keys(context),code+
    ';return {searchResolvedStays,staffRoomRates,staffRoomQuote,createStayAndSync,cancelStayAndSync}')(...Object.values(context));
  const [item]=(await staff.searchResolvedStays({...search,accommodationId:hotelId})).items;
  const [rate]=(await staff.staffRoomRates({searchResultId:item.id,nuiteeToken:item.nuiteeToken})).rates;
  const {quote}=await staff.staffRoomQuote({searchResultId:item.id,rateId:rate.id,nuiteeToken:rate.nuiteeToken});
  const order={alteaBookingId:cartId,quoteId:quote.id,nuiteeToken:quote.nuiteeToken,guests,...contact,
    internalReference:'client-forged',integration:'client-forged'};
  await assert.rejects(staff.createStayAndSync(order),/Denied/);
  writable=true;
  await assert.rejects(staff.createStayAndSync(order),/BOOKING_NOT_FOUND/);
  booking.status='DRAFT';
  await assert.rejects(staff.cancelStayAndSync({...order,bookingId:'ntb_s_987'}),/CONFLICT/);
  assert.deepEqual(f.events,['rates','rates','prebook']);
  const result=await staff.createStayAndSync(order);
  assert.equal(result.reconciliationRequired,true);
  assert.equal(result.booking.id,'ntb_s_T987');
  assert.match(f.calls.at(-1).body.clientReference,/^SK-A-[0-9a-f]{32}$/);
});
test('Inventory quotes use the saved Nuitée channel, check membership and never release sales',async()=>{
  const src=readFileSync(new URL('../src/backend/SKANDI_CORE/inventory.js',import.meta.url),'utf8');
  const code=src.slice(src.indexOf('async function readHotelSupplierAvailability'),
    src.indexOf('mappingVerified:false,salesReleased:false};',src.indexOf('async function readHotelSupplierAvailability'))+
    'mappingVerified:false,salesReleased:false};'.length)+'\n}';
  const f=fixture(),channel={provider:'NUITEE',active:true,propId:hotelId,id:'ch'};
  let allowed=false;
  const context={...f.hotel,clean:v=>v,now:()=>new Date().toISOString(),isUuid:()=>true,array:v=>Array.isArray(v)?v:[],
    requireInventoryAccess:async()=>{if(!allowed)throw Error('Denied')},
    readInventoryWriteSnapshot:async()=>({primary:{entity_type:'HOTEL',details:{channels:[channel]}}}),
    inventoryBundleRevision:()=>1,inventoryConcurrentEdit:()=>Error('Stale')};
  const inv=new Function(...Object.keys(context),code.replaceAll('export ','')+
    ';return {getInventoryHotelSupplierRatesCore,getInventoryHotelSupplierQuoteCore}')(...Object.values(context));
  const criteria={id:'property',checkInDate:day(30),checkOutDate:day(34),guestNationality:'SE',adults:2,
    childAges:[],bundleRevision:1,channelId:'ch',accommodationId:'lpBAD'};
  await assert.rejects(inv.getInventoryHotelSupplierRatesCore(criteria),/Denied/);
  allowed=true;
  const result=await inv.getInventoryHotelSupplierRatesCore(criteria);
  assert.deepEqual(f.calls[0].body.hotelIds,[hotelId]);
  assert.deepEqual(f.events,["rates"]);
  const rate=result.rates[0];
  const input={...criteria,searchResultId:result.searchResultId,rateId:rate.rateId,nuiteeToken:rate.nuiteeToken};
  const review=await inv.getInventoryHotelSupplierQuoteCore(input);
  assert.equal(review.mappingVerified,false);
  assert.equal(review.salesReleased,false);
  assert.doesNotMatch(JSON.stringify(review),/nuiteeToken|prebookId|secretKey/);
  channel.active=false;
  await assert.rejects(inv.getInventoryHotelSupplierQuoteCore(input),/active supplier/);
  assert.ok(!f.events.includes('book'));
});

test('Home coalesces a sorted batch, keeps prices only, and separates occupancy and market',async()=>{
  const f=fixture();
  const [one,two]=await Promise.all([
    f.hotel.nuiteeHomePrices(search,['lpzz',hotelId,hotelId]),
    f.hotel.nuiteeHomePrices(search,[hotelId,'lpzz'])
  ]);
  assert.equal(f.calls.length,1);
  assert.deepEqual(f.calls[0].body.hotelIds,[hotelId,'lpzz']);
  assert.equal(f.calls[0].body.includeHotelData,false);
  assert.doesNotMatch(JSON.stringify(f.calls[0].body),/sessionId|iataCode|longitude|latitude|placeId/);
  assert.deepEqual(one,two);
  assert.deepEqual(one.prices,[{id:hotelId,amount:'200.50',currency:'SEK'}]);
  assert.doesNotMatch(JSON.stringify(f.meterCalls),/test-private|sandbox_fixture|secretKey|occupancies|nationality|prebookId|guests/i);
  await Promise.all([f.hotel.nuiteeHomePrices({...search,childAges:[8]},[hotelId,'lpzz']),
    f.hotel.nuiteeHomePrices({...search,currency:'USD'},[hotelId,'lpzz']),
    f.hotel.nuiteeHomePrices({...search,language:'NO'},[hotelId,'lpzz']),
    f.hotel.nuiteeHomePrices({...search,returnDate:day(35)},[hotelId,'lpzz'])]);
  assert.equal(new Set(f.meterCalls.filter(c=>c.p_action==='begin').map(c=>c.p_args.key)).size,5);
  assert.deepEqual((await f.hotel.nuiteeHomePrices(search,['lpzz'])).prices,[]);
  await assert.rejects(f.hotel.nuiteeHomePrices(search,['fake-place']));
  await assert.rejects(f.hotel.nuiteeHomePrices(search,[]));
  assert.equal(f.calls.length,6);
});
test('Another Wix worker can serve cached prices without any supplier request',async()=>{
  const prices=[{id:hotelId,amount:'205.00',currency:'SEK'}];
  const f=fixture({meter:()=>({state:'cached',prices})});
  assert.deepEqual((await f.hotel.nuiteeHomePrices(search,[hotelId])).prices,prices);
  assert.equal(f.calls.length,0);
});
test('A limit, missing migration or previous pending lookup prevents outbound rate requests',async()=>{
  for(const [state,code] of [['limit','NUITEE_RATE_LIMIT'],['pending','NUITEE_REQUEST_BUSY'],['missing','NUITEE_METER_UNAVAILABLE']]){
    const f=fixture({meter:()=>{if(state==='missing')throw Error('internal');return {state}}});
    await assert.rejects(f.hotel.searchNuiteeStays(search),{code});
    assert.equal(f.calls.length,0);
  }
});
test('A hotel checkout rechecks the exact offer, uses the replacement hold and resumes once',async()=>{
  const f=fixture({editPrebook:(d,n)=>{d.prebookId='hold-'+n}});
  await f.ready();
  await f.core.prepareHotelPaymentCore(customer,{cartId});
  await f.core.commitHotelBookingCore(customer,pay);
  assert.deepEqual(f.events,['rates','rates','prebook','prebook','authorize','book','capture']);
  assert.equal(f.calls.at(-1).body.prebookId,'hold-2');
  assert.deepEqual(f.meterCalls.filter(c=>c.p_action==='begin').map(c=>c.p_args.operation),
    ['search','rooms','prebook','verify','book']);
  assert.doesNotMatch(JSON.stringify(f.meterCalls),/sandbox_fixture|hold-|Anna|@example|private-offer|pi_test/);
});
for(const pack of [false,true]) {
  test((pack?'Package':'Hotel')+' checkout stops before payment on a final price or condition change',async()=>{
    for(const change of [d=>d.price++,d=>d.termsAndConditions='New condition',d=>d.roomTypes[0].rates[0].retailRate.taxesAndFees[0].amount++,
      d=>d.roomTypes[0].rates[1].retailRate.taxesAndFees[1].amount++,d=>d.cancellationChanged=true,d=>d.hotelId='lpother']){
      const f=fixture({editPrebook:(d,n)=>{if(n===2)change(d)}});
      await assert.rejects(f.ready(pack),{code:'STAY_RATE_REQUIRED'});
      assert.deepEqual(f.events,['rates','rates','prebook','prebook']);
      assert.equal(f.intent,undefined);
    }
  });
}
test('A guarded purchase cannot be replayed across workers and is sent for reconciliation',async()=>{
  const f=fixture({meter:body=>body.p_args.operation==='book'?{state:'held'}:{state:'allowed',ticket:'example'}});
  await f.ready();
  await assert.rejects(f.core.commitHotelBookingCore(customer,pay),{code:'BOOKING_RECONCILIATION_REQUIRED'});
  assert.equal(f.row.status,'ReconciliationRequired');
  assert.ok(!f.events.includes('book')&&!f.events.includes('capture'));
});
test('Inventory readers see usage. Only a system admin can save audited settings for the active account',async()=>{
  const src=readFileSync(new URL('../src/backend/SKANDI_CORE/inventory.js',import.meta.url),'utf8');
  const code=src.slice(src.indexOf('async function requireInventoryAccess('),src.indexOf('function actorName('))+
    src.slice(src.indexOf('async function inventoryNuiteeUsageCore('),src.indexOf('async function readHotelSupplierAvailability('));
  let session={},saved;
  const actor='3f742235-188b-49bd-888f-8c59e5cd9283';
  const usage={mode:'sandbox',remaining:50};
  const ctx={getStaffPortalSessionCore:async()=>session,object:x=>x||{},array:x=>Array.isArray(x)?x:[],
    lower:s=>String(s).toLowerCase(),isUuid:v=>v===actor,nuiteeClient:async()=>({live:false}),
    nuiteeUsageStatus:async()=>usage,configureNuiteeUsage:async(live,settings)=>{saved={live,settings};return usage}};
  const act=new Function(...Object.keys(ctx),code+';return inventoryNuiteeUsageCore')(...Object.values(ctx));
  await assert.rejects(act(),/INVENTORY_AUTH_REQUIRED/);
  session={loggedIn:true,authorized:true,profile:{id:actor},permissionKeys:['inventory-control']};
  assert.equal((await act()).canEdit,false);
  const settings={save:true,limit:1000,revision:1,mode:'sandbox',unitMicros:null,budgetCents:null,actor:'forged',isSystemAdmin:true};
  await assert.rejects(act(settings),/INVENTORY_WRITE_ACCESS_DENIED/);
  session.isSystemAdmin=true;
  for(const invalid of [{mode:'live'},{revision:0},{limit:-1},{limit:1.4},{budgetCents:100},{unitMicros:0,budgetCents:10}]){
    await assert.rejects(act({...settings,...invalid}),/INVENTORY_NUITEE_LIMIT_INVALID/);
  }
  assert.equal(saved,undefined);
  assert.equal((await act({...settings,limit:0})).canEdit,true);
  assert.deepEqual(saved,{live:false,settings:{limit:0,revision:1,actor,unitMicros:null,budgetCents:null}});
});

test('Home sends one batch, filters hidden or unrelated hotels and applies estimates by published ID',async()=>{
  const src=readFileSync(new URL('../src/backend/SKANDI_CORE/homeContent.js',import.meta.url),'utf8');
  const destination=readFileSync(new URL('../src/public/destinationContent.js',import.meta.url),'utf8')
    .replace(/^import.*$/gm,'').replace(/^export /gm,'');
  const createDestinationContent=new Function(destination+';return createDestinationContent')();
  const city={id:'city',entityType:'CITY',name:'City'};
  const record=(id,propId,parentEntityId='city',status='PUBLISHED')=>({
    entityType:'HOTEL',id,name:id,parentEntityId,details:{status,providerAccommodationId:propId}});
  const hotel=record('hotel',hotelId), other=record('other','lpother','elsewhere');
  const unknown=record('unknown',''),old=record('old','acc_x');
  const baseline={...record('baseline','lpbase','elsewhere'),homePriceConfigured:true,
    livePriceFound:true,priceExpiresAt:day(1),fromPrice:55};
  const content={hotels:[hotel,other,unknown,old,baseline],destinations:[city]};
  const records=[city,...content.hotels,record('child','lpchild'),record('hidden','lphidden','city','HIDDEN')];
  let requests=[],legacy=[],expired=false;
  const ctx={createDestinationContent,catalog:async()=>records,getHomeContentCore:async()=>content,
    searchLiveStaysCore:async query=>{
      legacy.push(query);
      return {items:[{accommodationId:'acc_x',currency:'SEK',total:90}]};
    },
    nuiteeHomePrices:async (query,ids)=>{
      requests.push({query,ids});
      return {prices:[[hotelId,'500.00'],['lpchild','300.00'],['lpother','100.00'],['lphidden','10.00'],['lpfake','5.00']]
        .map(([id,amount])=>({id,amount,currency:'SEK'})),checkedAt:new Date().toISOString(),expiresAt:day(expired?-1:1)};
    }};
  const code=src.slice(src.indexOf('function clean('),src.indexOf('function publicRecord('))+
    src.slice(src.indexOf('function visibleHomeRecords('),src.indexOf('export async function getHomeContentCore('))+
    src.slice(src.indexOf('function priceSearch(')).replace(/^export /gm,'');
  const run=new Function(...Object.keys(ctx),code+';return getHomeLivePricesCore')(...Object.values(ctx));
  const input={recordIds:['city','unknown','other','hotel','old','baseline'],language:'SV',priceSearch:{...search,
    placeId:'test',accommodationId:'lpfake',location:{latitude:1,longitude:1}}};
  const {cards}=await run(input);
  assert.equal(requests.length,1);
  assert.deepEqual(requests[0].ids.sort(),[hotelId,'lpchild','lpother'].sort());
  assert.doesNotMatch(JSON.stringify(requests),/lpfake|placeId|latitude|iataCode/);
  assert.deepEqual(legacy[0].accommodationIds,['acc_x']);
  assert.deepEqual(Object.fromEntries(cards.map(c=>[c.id,c.fromPrice])),{city:300,hotel:500,unknown:null,other:100,old:90,baseline:55});
  assert.equal(cards.find(c=>c.id==='city').resolvedNuiteeHotelId,'lpchild');
  await assert.rejects(run({recordId:'forged'}));
  assert.equal((await run({...input,recordIds:undefined,recordId:'unknown'})).card.livePriceFound,false);
  assert.equal(requests.length,1);
  expired=true;
  assert.equal((await run(input)).cards.find(c=>c.id==='hotel').fromPrice,null);
  const page=readFileSync(new URL('../src/pages/Home.n73w8.js',import.meta.url),'utf8');
  const hydrate=page.slice(page.indexOf('async function hydrateLiveHomePrices'),page.indexOf('async function sendHomeBootstrap'));
  let sent=0,posts=0;
  const job={content:structuredClone(content),settings:{language:'SV',currency:'SEK'},priceSearch:{}};
  const host=new Function('bootstrapJob','getHomeLivePrices','postBootstrap',
    'const boundedRead=p=>p,arr=x=>x||[];'+hydrate+';return hydrateLiveHomePrices')(job,async payload=>{
      sent++;assert.equal(payload.priceSearch.currency,'SEK');
      assert.deepEqual(payload.recordIds.sort(),[...input.recordIds].sort());
      return {cards:[...cards].reverse()};
    },()=>posts++);
  await host({},job);
  assert.equal(sent,1);assert.equal(posts,1);assert.equal(job.complete,true);
  assert.equal(job.content.hotels[0].fromPrice,500);
  assert.equal(job.content.destinations[0].fromPrice,300);
});
