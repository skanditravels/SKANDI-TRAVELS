import { preferredDocumentLanguage } from "public/documentLanguage";
// /src/pages/Booking.e8twe.js
// SKANDI V12 — single HTML booking journey using the existing canonical booking API.
// The complete offer-to-confirmation journey is mounted inside the Home embed.
import { session } from 'wix-storage';
import { authentication } from 'wix-members-frontend';
import { getCustomerCheckoutTravelers } from 'backend/SKANDI_CORE/customerProfile.web';
import { searchToursActivities } from 'backend/SKANDI_CORE/toursActivities.web';
import { readBookingSearch, startBookingSearch, shiftedBookingDates, rememberResumableBooking } from 'public/bookingSearch';
import { SITE_MAP, APP_ROUTES, isSafeInternalRoute } from 'public/siteMap';
import {
  searchUnifiedOffers, fetchStayRates, getFlightUpsells, beginGuestBookingSession, createBookingCartFromOffer, loadBookingCart,
  acceptBookingOffer, loadBookingExtras, storeBookingExtras,
  loadSignatureTransfers, storeSignatureTransfer, saveBookingTravelers,
  saveHotelGuests, loadBookingRequirements, refreshBookingRequirements,
  loadSeatMaps, storeSeatSelections, prepareBookingPayment,
  prepareHotelPayment, commitBooking, commitHotelBooking,
  loadBookingConfirmation, loadBookingDocuments
} from 'backend/SKANDI_CORE/customerBooking.web';

const SOURCE='SKANDI_BOOKING_OFFER';
const PARENT='SKANDI_WIX_PARENT';
const STEP_ORDER=['offer','extras','hotels','transfer','upsell','apis','seats','review','payment','confirmation','documents'];
const SEARCH_RECOVERY_CODES=new Set(['BOOKING_OFFER_EXPIRED','BOOKING_SEARCH_EXPIRED','OFFER_NOT_FOUND','STAY_QUOTE_REQUIRED']);
const MUTATIONS=new Set(['BOOKING_REVIEW_ACCEPT','BOOKING_SEARCH_SELECT','BOOKING_OFFER_ACCEPTED','BOOKING_EXTRAS_SAVE','SIGNATURE_TRANSFER_SELECT','SIGNATURE_TRANSFER_SKIP','APIS_SAVE_AND_CONTINUE','SEATMAP_SAVE','SEATMAP_SKIP','PAYMENT_COMMIT']);
// Each open view owns a separate cart, pending reads, selection and handshake.
export function createBookingFlowHost({html,location:locationApi,onReturnHome=()=>{}}={}) {
  if(!html||typeof html.postMessage!=='function')throw new Error('A booking HTML component is required.');
  if(!locationApi)throw new Error('Wix location context is required for the booking flow.');
let searchContext=null, cartId='', cartToken='', step='offer', ready=false, startupDone=false, startupError='', currentSearch=null, inFlight=false, paymentInFlight=false, lastResponse=null;
let searchJob=null, selectedSearchItem=null;
const upsellJobs=new Map();
const roomRates = new Map();
const roomReads = new Map();
function readRooms(id,nuiteeToken) {
  const pending=roomReads.get(id);
  if(pending)return pending;
  const job=bounded(fetchStayRates({searchResultId:id,...(nuiteeToken?{nuiteeToken}:{})}),45000)
    .finally(()=>{if(roomReads.get(id)===job)roomReads.delete(id)});
  roomReads.set(id,job);
  return job;
}
const guided = c => c?.flow?.journey === 2;
const locked = c => ['Confirmed','Committing','ReconciliationRequired','PaymentPending'].includes(c?.status);
const itemId = item => text(item?.id || item?.staySearchResultId);
const stayId = item => text(item?.staySearchResultId || item?.stay?.staySearchResultId || item?.stay?.id);
function offerOptions(item, result) {
  const allowed = new Set(item.compatibleFlightIds || []);
  return (result.packageFlights || []).filter(air => allowed.has(air.id) && air.price?.currency === item.price?.currency);
}
function chosenOffer(item, msg) {
  if (!msg.rateId && !msg.flightId) return item;
  const rate = roomRates.get(stayId(item))?.find(r => r.id === text(msg.rateId));
  const air = offerOptions(item, currentSearch).find(f => f.id === text(msg.flightId));
  const packageTrip = !!item.flightOfferId;
  if (!rate || (packageTrip ? !air : !!msg.flightId)) throw new Error('Select a current room and flight option.');
  if (offerExpired(rate) || (air && offerExpired(air))) throw expiredOfferError();
  const amount = Math.round((Number(rate.totalAmount) + Number(air?.price?.amount || 0))*100)/100;
  const search = currentSearch.search;
  if (packageTrip && search.budgetCurrency === rate.totalCurrency && amount > search.maxTripTotal)
    throw new Error('This choice exceeds your trip budget. Change your selection or remove the budget.');
  return {...item, ...(rate.nuiteeToken?{nuiteeToken:rate.nuiteeToken}:{}), rateId:rate.id, stayRateId:rate.id, staySearchResultId:stayId(item),
    ...(air ? {flight:air,flightOfferId:air.id} : {}), price:{amount,currency:rate.totalCurrency}};
}
async function loadRooms(msg) {
  const source = currentSearch;
  const item = source?.items.find(x => itemId(x) === text(msg.offerId));
  const id = stayId(item);
  if (!item || !id) throw new Error('This stay is no longer available. Refresh the search.');
  const response = {offerId:itemId(item), requestId:text(msg.requestId)};
  try {
    const nuiteeToken=item.nuiteeToken||item.stay?.nuiteeToken;
    const result = await readRooms(id,nuiteeToken);
    if (source !== currentSearch || cartId) return;
    if (result?.searchResultId !== id) throw new Error('We could not verify these rooms. Try again.');
    const rates = result.rates.filter(r => r.totalAmountConfirmed !== false && Number(r.totalAmount)>0 &&
      r.totalCurrency === item.price?.currency && r.quantityAvailable !== 0 && !offerExpired(r) &&
      !r.loyaltyProgrammeRequired && (nuiteeToken ? r.nuiteeToken && /^ntr_[a-f0-9]{32}$/.test(r.id) : /^rat_[a-z0-9_]+$/i.test(r.rateId || r.id)))
      .map(r => ({
        id:r.rateId || r.id, ...(r.nuiteeToken?{nuiteeToken:r.nuiteeToken}:{}), roomName:r.roomName, roomDescription:r.roomDescription, roomPhotos:r.roomPhotos,
        roomBeds:r.roomBeds, maxOccupancy:r.maxOccupancy, name:r.name, boardType:r.boardType, benefits:r.benefits,
        totalAmount:r.totalAmount, totalCurrency:r.totalCurrency, cancellationTimeline:r.cancellationTimeline,
        conditions:r.conditions, dueAtAccommodationAmount:r.dueAtAccommodationAmount,
        dueAtAccommodationCurrency:r.dueAtAccommodationCurrency, expiresAt:r.expiresAt
      })).sort((a,b)=>a.totalAmount-b.totalAmount);
    roomRates.set(id,rates);
    send('BOOKING_ROOMS_RESULT',{...response,rates:rates.map(({nuiteeToken,...room})=>room)});
  } catch(error) {
    if(source === currentSearch && !cartId)send('BOOKING_ROOMS_RESULT',{...response,error:bookingError(error)});
  }
}
// Two adjacent departures are checked only when the traveler opens flexible dates.
// The totals are previews. Choosing a date always starts a new live search.
async function compareDates(msg) {
  const source=currentSearch;
  if (!source?.dateOptions.length) return;
  if (!source.dateQuotes) {
    source.dateQuotes = Promise.all(source.dateOptions.map(async ({days}) => {
      const search=shiftedBookingDates(source.search,days);
      try {
        if (!search) return [days,{message:'Date unavailable'}];
        const result=await bounded(searchUnifiedOffers({search}),85000);
        const code=search.currency || source.items[0]?.price?.currency;
        const totals=result.items.filter(item => item?.price?.currency===code)
          .map(item=>Number(item.price.amount)).filter(amount=>amount>0);
        return [days,totals.length ? {currency:code,amount:Math.min(...totals)}
          : {message:result.errors?.length?'Check availability':'No matching price'}];
      } catch (_) {return [days,{message:'Check availability'}]}
    })).then(rows=>Object.fromEntries(rows));
  }
  const estimates=await source.dateQuotes;
  if (source===currentSearch && step==='offer' && !cartId)
    send('BOOKING_DATE_QUOTES',{estimates,requestId:text(msg.requestId)});
}


const text=(x='')=>String(x??'');
function bookingError(error){
  const code=text(error?.code).toUpperCase();
  const translations={
    LOGIN_REQUIRED:'Your secure booking session has expired. Start a new search or contact SKANDI for help.',
    BOOKING_SESSION_EXPIRED:'Your secure booking session has expired. Start a new search or contact SKANDI for help.',
    CART_NOT_FOUND:'Your booking could not be found in this session. Start a new search or contact SKANDI for help.',
    BOOKING_OFFER_EXPIRED:'The selected offer has expired. Search again.',
    BOOKING_CART_NOT_FOUND:'Your secure booking session could not be found.',
    BOOKING_CART_ACCESS_DENIED:'You do not have access to this booking.',
    BOOKING_RECONCILIATION_REQUIRED:'Your supplier booking is being reconciled. Do not pay again; contact SKANDI.',
    BOOKING_COMMIT_IN_PROGRESS:'Your booking is being processed. Do not pay again; check its status or contact SKANDI.',
    BOOKING_CONFIRMATION_UNAVAILABLE:'Booking confirmation is temporarily unavailable. Please try again or contact SKANDI before paying.',
    PAYMENT_NOT_AUTHORIZED:'Payment authorization is not ready.',
    PAYMENT_AMOUNT_MISMATCH:'Your booking price changed. Verify your total before paying.',
    SERVICE_UNAVAILABLE:'A selected service is no longer available.',
    SEAT_UNAVAILABLE:'The selected seat is no longer available.'
  };
  return translations[code]||text(error?.publicMessage||error?.message||'The booking request could not be completed.').replace(/BOOKING_[A-Z0-9_]+/g,'booking');
}
function send(type,payload={},extra={}){
  if(!html||typeof html.postMessage!=='function')return;
  // Keep sealed hotel selections on the host, including restored searches.
  if(type==='BOOKING_SEARCH_RESULTS'&&Array.isArray(payload.items)){
    payload={...payload,items:payload.items.map(({nuiteeToken,stay,...item})=>{
      if(!stay)return item;
      const {nuiteeToken:stayToken,...publicStay}=stay;
      return {...item,stay:publicStay};
    })};
  }
  const message={source:PARENT,type,payload,journey:2,language:preferredDocumentLanguage(),...extra,timestamp:new Date().toISOString()};
  if(['BOOKING_SEARCH_RESULTS','BOOKING_CART_LOADED','BOOKING_EXTRAS_LOADED','SIGNATURE_TRANSFER_OPTIONS','APIS_CART_RULES_LOADED','SEATMAP_LOADED','BOOKING_REVIEW_LOADED','PAYMENT_SESSION_LOADED','CONFIRMATION_LOADED','BOOKING_DOCUMENTS_LOADED'].includes(type))lastResponse=message;
  if(ready)html.postMessage(message);
}
function errorToUi(error,retryable=true){
  const code=text(error?.code||'BOOKING_REQUEST_FAILED');
  const canSearchAgain=STEP_ORDER.indexOf(step)<STEP_ORDER.indexOf('payment') && SEARCH_RECOVERY_CODES.has(code);
  console.error('[SKANDI][Booking]',step,code);
  send('BOOKING_ERROR',{canSearchAgain}, {message:bookingError(error),code,retryable});
}
function offerExpired(item) {
  return [item?.expiresAt,item?.flight?.expiresAt,item?.stay?.expiresAt,item?.selectedOffer?.expiresAt,item?.hotel?.quote?.expiresAt]
    .some(value=>Date.parse(value || '')<=Date.now());
}
function expiredOfferError() {
  return Object.assign(new Error('The selected offer has expired. Search again.'), {code:'BOOKING_OFFER_EXPIRED'});
}
function bounded(promise,timeout=30000){let timer;return Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Object.assign(new Error('The booking request timed out; check your existing booking before trying again.'),{code:'BOOKING_TIMEOUT'})),timeout)})]).finally(()=>clearTimeout(timer))}
function persistCart(id,token=''){
  cartId=text(id);cartToken=text(token);
  if(cartId)session.setItem('SKANDI_BOOKING_CART_ID',cartId);else session.removeItem('SKANDI_BOOKING_CART_ID');
  if(cartToken)session.setItem('SKANDI_BOOKING_CART_TOKEN',cartToken);else session.removeItem('SKANDI_BOOKING_CART_TOKEN');
}
function access(msg={}){
  const requested=text(msg.cartId||msg.payload?.cartId);
  if(requested&&cartId&&requested!==cartId)throw Object.assign(new Error('This action references another booking.'),{code:'BOOKING_CART_ACCESS_DENIED'});
  if(!cartId)throw new Error('No booking cart is active. Search and select an offer.');
  return {cartId,cartToken};
}
function isHotelCart(cart){return text(cart?.productType).toUpperCase()==='HOTEL_ONLY'}
function isPackageCart(cart){return ['PACKAGE','MIXED_PACKAGE'].includes(text(cart?.productType).toUpperCase())}
function lastServerStep(cart={}){
  if(cart.status==='Confirmed')return 'confirmation';
  if(['PaymentPending','Committing','ReconciliationRequired'].includes(cart.status))return 'payment';
  const flow=text(cart.flow?.currentStep).toLowerCase();
  if(STEP_ORDER.includes(flow))return flow;
  const byStatus={Open:'offer',OfferAccepted:'extras',ExtrasSaved:'transfer',TravelersPending:'apis',TravelersSaved:'seats',PaymentReady:'payment',PaymentPending:'payment',Confirmed:'confirmation'};
  return byStatus[cart.status]||'offer';
}
function normalStep(requested){let v=text(requested).toLowerCase();return STEP_ORDER.includes(v)?v:'offer'}
async function cart(){
  const current = await bounded(loadBookingCart(access()),30000);
  rememberResumableBooking(current);
  return current;
}
async function withLoginCart(read){
  return read();
}
function allowedStep(requested,c){
  const want=normalStep(requested),resume=lastServerStep(c);
  if(c.status==='Confirmed')return want==='documents'?'documents':'confirmation';
  if(['PaymentPending','Committing','ReconciliationRequired'].includes(c.status))return 'payment';
  if (guided(c)) {
    const order = ['offer','apis','extras','transfer','seats','review','payment'];
    const index = order.indexOf(want);
    return index >= 0 && index <= order.indexOf(resume) && !(isHotelCart(c) && ['extras','transfer','seats'].includes(want)) ? want : resume;
  }
  if (want==='review') return resume;
  const index=STEP_ORDER.indexOf(want),max=STEP_ORDER.indexOf(resume);
  if(want==='hotels'&&max>=STEP_ORDER.indexOf('transfer'))return want;
  if(want==='upsell'&&max>=STEP_ORDER.indexOf('apis')&&isPackageCart(c))return want;
  return index<=max?want:resume;
}
function updateUrl(){
  if(!locationApi.queryParams?.add)return;
  try{locationApi.queryParams?.remove(['cartToken','payment_intent_client_secret']);const params={step};if(cartId)params.cartId=cartId;locationApi.queryParams.add(params)}catch(_){/* URL sync is optional; the backend cart remains authoritative. */}
}
async function goStep(next,{silentUrl=false}={}){
  step=normalStep(next);
  if(!silentUrl)updateUrl();
  lastResponse=null;
  send('BOOKING_STEP_ACTIVE',{step,loading:true});
  if(!ready)return;
  try{await initialize()}catch(e){errorToUi(e,step!=='payment')}
}
async function initialize(){
  if(startupError){errorToUi(startupError,false);return}
  if(step==='offer'){
    if(!cartId)return searchOffers();
    const c=await withLoginCart(cart);
    if (c.status==='Open' && offerExpired(c)) throw expiredOfferError();
    send('BOOKING_CART_LOADED',{cart:c, editable:!!searchContext && !locked(c), estimate:selectedSearchItem?.price || null});
    return;
  }
  const c=await withLoginCart(cart);
  if(c.status==='Confirmed'&&!['confirmation','documents'].includes(step)){await goStep('confirmation');return}
  if(['Committing','ReconciliationRequired'].includes(c.status)&&step!=='payment'){await goStep('payment');return}
  if(step==='extras'){
    const data=await bounded(loadBookingExtras(access()),45000);
    if(guided(c) && !data.items?.length && !c.extras?.length) {
      await bounded(storeBookingExtras({...access(),selectedExtras:[]}),45000);
      return goStep('transfer');
    }
    send('BOOKING_EXTRAS_LOADED',data);
  }
  else if(step==='hotels'||step==='upsell')send('BOOKING_STEP_ACTIVE',{step,cart:c});
  else if(step==='transfer'){
    const data=await bounded(loadSignatureTransfers(access()));
    if(guided(c) && !data.options?.length && !c.transfer){
      await bounded(storeSignatureTransfer({...access(),transfer:null}));
      return goStep('seats');
    }
    send('SIGNATURE_TRANSFER_OPTIONS',{...data,cart:c});
  }
  else if(step==='apis'){
    const saved = authentication.loggedIn()
      ? bounded(getCustomerCheckoutTravelers(), 4500).catch(() => ({ travelers: [], unavailable: true }))
      : Promise.resolve({ travelers: [] });
    const [view,rules,profiles]=await bounded(Promise.all([loadBookingCart({...access(),view:'apis'}),loadBookingRequirements(access()),saved]));
    send('APIS_CART_RULES_LOADED',{cart:view,rules,savedTravelers:profiles.travelers,savedTravelersUnavailable:profiles.unavailable===true});
  }
  else if(step==='seats'){
    const data = isHotelCart(c) && guided(c) ? {unavailable:true} : await bounded(loadSeatMaps(access()));
    if (guided(c) && data.unavailable && !Object.keys(c.seatSelections || {}).length) {
      await bounded(storeSeatSelections({...access(),skipped:true,selections:{}}),45000);
      return goStep('review');
    }
    send('SEATMAP_LOADED',{...data,cart:c});
  }
  else if(step==='review'){
    if(!guided(c) || c.status !== 'PaymentReady'){
      const resume=lastServerStep(c);
      if(resume==='review')throw new Error('Your trip needs to be checked before payment. Please retry.');
      return goStep(resume);
    }
    send('BOOKING_REVIEW_LOADED',{cart:c,editable:!!searchContext});
  }
  else if(step==='payment'){
    if(c.status==='Confirmed'){await goStep('confirmation');return}
    if(['Committing','ReconciliationRequired'].includes(c.status)){
      send('BOOKING_ERROR',{}, {message:'Your booking is processing or awaiting reconciliation. Do not authorize payment again.',code:'BOOKING_RECONCILIATION_REQUIRED',retryable:false});
      return;
    }
    const payment=isHotelCart(c)?await bounded(prepareHotelPayment(access()),45000):await bounded(prepareBookingPayment(access()),45000);
    send('PAYMENT_SESSION_LOADED',payment);
  }
  else if(step==='confirmation'){
    const confirmation=await bounded(loadBookingConfirmation(access()),45000);
    const member=authentication.loggedIn() && !cartToken;
    send('CONFIRMATION_LOADED',{confirmation,cart:c,managePath:member?APP_ROUTES.myTrips:SITE_MAP.support});
  }
  else if(step==='documents')send('BOOKING_DOCUMENTS_LOADED',await bounded(loadBookingDocuments(access()),45000));
}
// Suggestions are available separately. Never add an unconfirmed service to a cart.
async function tripIdeas(){
  const current = cartId, c=await cart(), stay=c.hotel?.quote || c.stayQuote;
  const query=c.search || {};
  const city=stay?.accommodation?.address?.city || c.selectedOffer?.slices?.[0]?.destination?.cityName;
  const destination=city || query.destination;
  const from=stay?.checkInDate || query.departureDate;
  const to=stay?.checkOutDate || query.returnDate;
  const links=[{title:'Travel insurance information',path:APP_ROUTES.travelInsurance},{title:'VOY Magazine',path:SITE_MAP.voy}];
  if(destination && from && to && from<to){
    const rental=new URLSearchParams({pickup:destination,pickupDate:from,dropoffDate:to});
    links.unshift({title:'Find a rental car',path:SITE_MAP.carRental+'?'+rental.toString()});
  }
  let activities=[],unavailable=false;
  if(city && from && to){
    try{
      const result=await bounded(searchToursActivities({language:preferredDocumentLanguage(),fromDate:from,toDate:to}),12000);
      activities=result.items.filter(item=>item.destinationName?.toLowerCase()===city.toLowerCase() &&
        item.id && item.availability?.some(slot=>slot.date>=from && slot.date<=to && slot.available>0))
        .slice(0,3).map(item=>({title:item.title,image:item.image,path:SITE_MAP.tours+'?activity='+encodeURIComponent(item.id)}));
    }catch(_){unavailable=true}
  }
  if(current===cartId && ['review','confirmation'].includes(step))
    send('BOOKING_TRIP_IDEAS',{activities,links,unavailable});
}
async function searchOffers(){
  if(cartId)return;
  if(!searchContext)throw new Error('Your search has expired. Return to Home and start a new search.');
  if (searchJob) return searchJob;
  const search = searchContext.search;
  currentSearch=null;
  lastResponse=null;
  roomRates.clear();
  roomReads.clear();
  upsellJobs.clear();
  send('BOOKING_SEARCH_LOADING',{search});
  const promise=bounded(searchUnifiedOffers({search}),85000);
  searchJob=promise;
  try{
    const result=await promise;
    if(searchJob!==promise)return;
    if(!Array.isArray(result?.items))throw new Error('No valid live search result was returned.');
    const budget = search.tripType === "package" && search.budgetCurrency === search.currency ? search.maxTripTotal : null;
    const items = budget ? result.items.filter(item=>{
      const amount = Number(item?.price?.amount);
      return item?.price?.currency === search.budgetCurrency && amount > 0 && amount <= budget;
    }) : result.items;
    const errors = Array.isArray(result.errors) ? result.errors : [];
    const dateOptions = !errors.length && (!items.length || ['package','signaturePackage','hotelOnly'].includes(search.tripType))
      ? [-3,3].map(days=>{
        const alternate = shiftedBookingDates(search,days);
        return alternate && {days,from:alternate.departureDate || alternate.checkInDate,to:alternate.returnDate || alternate.checkOutDate || ""};
      }).filter(Boolean) : [];
    const hotelDirectory = !result.items.length && Array.isArray(result.hotelDirectory)
      ? result.hotelDirectory.filter(h => h?.id && h.name && typeof h.path==='string' &&
        h.path.startsWith(APP_ROUTES.hotelList+'?') && isSafeInternalRoute(h.path)).slice(0,6) : [];
    const standalone = !result.items.length && ['package','signaturePackage'].includes(search.tripType)
      ? result.standalone || {} : {};
    currentSearch={items,search,errors,dateOptions,standalone,hotelDirectory,packageFlights:result.packageFlights || [],budgetLimited:Boolean(budget && items.length < result.items.length),recommendation:result.recommendation||null};
    send('BOOKING_SEARCH_RESULTS',currentSearch);
  }finally{if(searchJob===promise)searchJob=null}
}
async function selectOffer(msg){
  const id=text(msg.offerId||msg.payload?.offerId);
  const original=currentSearch?.items?.find(x=>itemId(x)===id);
  const item=original && chosenOffer(original,msg);
  if(!item)throw Object.assign(new Error('That offer is no longer available. Refresh the search.'),{code:'BOOKING_LIVE_OFFER_INVALID'});
  if(offerExpired(item))throw expiredOfferError();
  const choice = [id,item.stayRateId,item.flightOfferId].filter(Boolean).join('|');
  if(!cartToken||text(session.getItem('SKANDI_BOOKING_GUEST_OFFER'))!==choice){
    const started=await bounded(beginGuestBookingSession());
    if(!/^[a-f0-9]{64}$/.test(text(started?.cartToken)))throw new Error('Your secure booking session could not be started. Please try again.');
    persistCart('',started.cartToken);
    session.setItem('SKANDI_BOOKING_GUEST_OFFER',choice);
  }
  const result=await bounded(createBookingCartFromOffer({documentLanguage:preferredDocumentLanguage(),offer:item,search:searchContext.search,cartToken}),80000);
  if(!result?.cartId)throw new Error('A booking could not be created. Verify My Booking before selecting another offer.');
  persistCart(result.cartId,result.cartToken||'');selectedSearchItem=item;
  if(!result.cartToken)session.removeItem('SKANDI_BOOKING_GUEST_OFFER');
  if(result.recoveredExistingCart) {
    const c = await cart();
    if (locked(c)) return goStep(lastServerStep(c));
  }
  await goStep('offer');
}
function routeForPath(path){
  const [pathname='',query='']=text(path).split('?',2);
  const p=pathname.toLowerCase();
  if(p==='/home')return 'home';
  if(p==='/'){
    const requested=new URLSearchParams(query).get('step');
    return STEP_ORDER.includes(requested)?requested:'home';
  }
  const parts=p.split('/').filter(Boolean);
  if(parts[0]==='booking'&&STEP_ORDER.includes(parts[1]))return parts[1];
  return '';
}
async function navigate(raw){
  const path=text(raw);
  const page=routeForPath(path);
  if(page==='home'){
    const canRestore = ['HOME','BOOKING_RETRY'].includes(searchContext?.source);
    if (!cartId && searchContext?.source === 'FLIGHTS') locationApi.to(SITE_MAP.flights);
    else onReturnHome(canRestore && !cartId ? searchContext.id : '');
    return;
  }
  if(page){if(!cartId){await goStep('offer');return}const c=await withLoginCart(cart);await goStep(allowedStep(page,c));return}
  if(!isSafeInternalRoute(path))throw new Error('Invalid SKANDI navigation destination.');
  const allow=[SITE_MAP.home,APP_ROUTES.bookingFlow,APP_ROUTES.myProfile,SITE_MAP.travelInfo,SITE_MAP.support,SITE_MAP.search].some(x=>path===x||path.startsWith(`${x}/`)||path.startsWith(`${x}?`));
  if(!allow)throw new Error('This booking link is not allowed.');
  locationApi.to(path);
}
async function processMessage(msg){
  const t=text(msg.type);
  if(t==='BOOKING_OFFER_READY'){
    if(ready){send('BOOKING_HOST_READY',{step});if(lastResponse)html.postMessage(lastResponse);return}
    ready=true;send('BOOKING_HOST_READY',{step});
    if(startupDone)await goStep(step,{silentUrl:true});
    return;
  }
  if(!ready||!startupDone)return;
  if(t==='BOOKING_NAVIGATE')return navigate(msg.path);
  if(t==='BOOKING_TRIP_IDEAS_REQUEST' && ['review','confirmation'].includes(step) && cartId)return tripIdeas();
  if(t==='BOOKING_SEARCH_AGAIN'){
    if(!cartId && searchContext)return searchOffers();
    if(searchContext?.source==='FLIGHTS')return locationApi.to(SITE_MAP.flights);
    return onReturnHome(searchContext?.id || '', {restoreSearch:true});
  }
  if(t==='BOOKING_RETRY'){
    if(!cartId)return searchOffers();
    const c=await withLoginCart(cart);
    return goStep(allowedStep(step,c));
  }
  if(t==='BOOKING_SEARCH_REFRESH'&&!cartId){
    if(msg.guestNationality && step==='offer' && searchContext && !searchJob){
      const code=text(msg.guestNationality).toUpperCase();
      if(!/^[A-Z]{2}$/.test(code))throw Error('Enter a two-letter nationality code.');
      const path=startBookingSearch({...searchContext.search,guestNationality:code},'BOOKING_RETRY');
      return startSearch(new URLSearchParams(path.split('?')[1]).get('searchId'));
    }
    return searchOffers();
  }
  if(t==='BOOKING_BROWSE_HOTEL' && step==='offer' && !cartId && !searchJob){
    const row=currentSearch?.hotelDirectory?.find(h=>h.id===text(msg.id));
    if(row)return locationApi.to(row.path);
    return;
  }
  if(t==='BOOKING_SEARCH_COMPONENT' && step==='offer' && !cartId && !searchJob && currentSearch && searchContext){
    const type=msg.tripType;
    const option=currentSearch.standalone?.[type];
    if(!['flightOnly','hotelOnly'].includes(type)||!(option?.amount>0))throw new Error('Refresh availability to see current options.');
    const next={...searchContext.search,tripType:type};
    for(const field of ['maxTripTotal','budgetCurrency','productType','collectionLevel','skandiTier'])delete next[field];
    if(type==='flightOnly'){
      for(const field of ['location','guests','checkInDate','checkOutDate','rooms','hotelSlug','accommodationId','accommodationType'])delete next[field];
    }else{
      for(const field of ['origin','originLabel','originIata','originType','departureLabel','cabinClass','travelClass','maxConnections','maxStops','directOnly','nonStop'])delete next[field];
      next.checkInDate=next.departureDate=option.checkInDate||next.checkInDate||next.departureDate;
      next.checkOutDate=next.returnDate=option.checkOutDate||next.checkOutDate||next.returnDate;
    }
    const path=startBookingSearch(next,'BOOKING_RETRY');
    return startSearch(new URLSearchParams(path.split('?')[1]).get('searchId'));
  }
  if ((t==='BOOKING_TRY_DATES' || t==='BOOKING_CLEAR_BUDGET') && step==='offer' && !cartId && !searchJob && currentSearch && searchContext) {
    const days = Number(msg.days);
    const canShift = currentSearch.dateOptions.some(option=>option.days===days);
    const next = t==='BOOKING_CLEAR_BUDGET'
      ? {...searchContext.search,maxTripTotal:undefined,budgetCurrency:undefined}
      : canShift && shiftedBookingDates(searchContext.search,days);
    if (!next) return;
    const source = searchContext.source==='FLIGHTS' ? 'FLIGHTS' : 'BOOKING_RETRY';
    const path = startBookingSearch(next,source);
    const id = new URLSearchParams(path.split('?')[1]).get('searchId');
    return startSearch(id);
  }
  if(t==='BOOKING_UPSELL_REQUEST'&&step==='offer'&&!cartId){
    const offerId=text(msg.offerId), current=currentSearch;
    const item=current?.items?.find(x=>text(x.id)===offerId && text(x.itemType).toLowerCase()==='flight');
    if(!item)return;
    if(!upsellJobs.has(offerId)) upsellJobs.set(offerId,bounded(getFlightUpsells({offerId,search:current.search}),55000));
    try {
      const result=await upsellJobs.get(offerId);
      if(current!==currentSearch)return;
      const items=Array.isArray(result?.items)?result.items:[];
      const existing=new Set(current.items.map(x=>text(x.id)));
      for(const next of items)if(next?.id&&!existing.has(text(next.id))){current.items.push(next);existing.add(text(next.id))}
      send('BOOKING_UPSELL_RESULT',{offerId,items,available:result?.available!==false});
    } catch(error) {
      upsellJobs.delete(offerId);
      if(current===currentSearch)send('BOOKING_UPSELL_RESULT',{offerId,items:[],error:bookingError(error)});
    }
    return;
  }
  if(t==='BOOKING_DATE_QUOTES_REQUEST' && step==='offer' && !cartId)return compareDates(msg);
  if(t==='BOOKING_ROOMS_REQUEST' && step==='offer' && !cartId)return loadRooms(msg);
  if(t==='BOOKING_BACK_TO_RESULTS'&&searchContext){
    if(cartId && locked(await cart()))throw new Error('Check your booking status before choosing another offer.');
    persistCart('',cartToken);selectedSearchItem=null;
    try{locationApi.queryParams?.remove(['cartId','cartToken'])}catch(_){}
    if(currentSearch) {
      step='offer'; updateUrl();
      const {dateQuotes,...restored}=currentSearch;
      return send('BOOKING_SEARCH_RESULTS',{...restored,restored:true});
    }
    return goStep('offer');
  }
  if(t==='BOOKING_SEARCH_SELECT'&&step==='offer'&&!cartId)return selectOffer(msg);
  if(t==='BOOKING_OFFER_ACCEPTED'&&step==='offer'){
    if(msg.termsAccepted!==true)throw Object.assign(new Error('Accept the supplier conditions to continue.'),{code:'TERMS_REQUIRED'});
    const accepted=await bounded(acceptBookingOffer({...access(msg),termsAccepted:true,journey:msg.journey}),45000);
    return goStep(guided(accepted)?'apis':'extras');
  }
  if(t==='BOOKING_EXTRAS_SAVE'&&step==='extras'){
    const selections=Array.isArray(msg.selectedExtras)?msg.selectedExtras:[];
    await bounded(storeBookingExtras({...access(msg),selectedExtras:selections}),45000);
    const c=await withLoginCart(cart);
    return goStep(!guided(c) && (isHotelCart(c)||isPackageCart(c))?'hotels':'transfer');
  }
  if(t==='BOOKING_HOTEL_CONTINUE'&&step==='hotels')return goStep('transfer');
  if((t==='SIGNATURE_TRANSFER_SELECT'||t==='SIGNATURE_TRANSFER_SKIP')&&step==='transfer'){
    await bounded(storeSignatureTransfer({...access(msg),transfer:t==='SIGNATURE_TRANSFER_SKIP'?null:msg.transfer||null}),45000);
    const c=await withLoginCart(cart);
    return goStep(guided(c)?'seats':'apis');
  }
  if(t==='BOOKING_UPSELL_CONTINUE'&&step==='upsell')return goStep('apis');
  if(t==='APIS_RULES_REFRESH'&&step==='apis'){
    send('APIS_REQUIREMENTS_RESULT',{rules:await bounded(refreshBookingRequirements({...access(msg),travelers:Array.isArray(msg.travelers)?msg.travelers:[]}))});return;
  }
  if(t==='APIS_SAVE_AND_CONTINUE'&&step==='apis'){
    const c=await withLoginCart(cart);
    const travelers=Array.isArray(msg.travelers)?msg.travelers:[];
    if(isHotelCart(c))await bounded(saveHotelGuests({...access(msg),guests:travelers,email:msg.contact?.email,phoneNumber:msg.contact?.phoneNumber||msg.contact?.phone}),65000);
    else await bounded(saveBookingTravelers({...access(msg),travelers,contact:msg.contact||{}}),65000);
    return goStep(guided(c) && !isHotelCart(c)?'extras':'seats');
  }
  if(['SEATMAP_SAVE','SEATMAP_SKIP'].includes(t)&&step==='seats'){
    const saved=await bounded(storeSeatSelections({...access(msg),selections:t==='SEATMAP_SKIP'?{}:msg.selections||{},skipped:t==='SEATMAP_SKIP'}),45000);
    return goStep(guided(saved?.cart)?'review':'payment');
  }
  if(t==='BOOKING_REVIEW_ACCEPT' && step==='review'){
    const c=await cart();
    if(c.status!=='PaymentReady'||!guided(c))return goStep(lastServerStep(c));
    return goStep('payment');
  }
  if(t==='PAYMENT_COMMIT'&&step==='payment'){
    if(paymentInFlight)return;
    if(msg.termsAccepted!==true)throw Object.assign(new Error('Payment terms must be accepted.'),{code:'TERMS_REQUIRED'});
    paymentInFlight=true;
    send('PAYMENT_PROGRESS',{}, {message:'Verifying payment and creating the supplier booking…'});
    try{
      const c=await withLoginCart(cart);
      const fn=isHotelCart(c)?commitHotelBooking:commitBooking;
      const result=await bounded(fn({...access(msg),termsAccepted:true,paymentIntentId:text(msg.paymentIntentId)}),95000);
      if(result?.reconciliationRequired||result?.status==='ReconciliationRequired')throw Object.assign(new Error('The supplier booking is being reconciled. Do not pay again.'),{code:'BOOKING_RECONCILIATION_REQUIRED'});
      if(result?.status!=='Confirmed')throw Object.assign(new Error('The booking status could not be confirmed. Check the existing booking before attempting another payment.'),{code:'BOOKING_PAYMENT_NOT_COMPLETE'});
      return goStep('confirmation');
    }finally{paymentInFlight=false}
  }
}

function announceReady(){
  if(!html||typeof html.postMessage!=='function')return;
  html.postMessage({source:PARENT,type:'BOOKING_HOST_READY',payload:{step},timestamp:new Date().toISOString()});
}
async function startSearch(searchId){
  const next=readBookingSearch(text(searchId));
  if(!next)throw Object.assign(new Error('Your search has expired. Return to Home and start a new search.'),{code:'BOOKING_SEARCH_EXPIRED'});
  searchContext=next;persistCart('');session.removeItem('SKANDI_BOOKING_GUEST_OFFER');currentSearch=null;selectedSearchItem=null;searchJob=null;upsellJobs.clear();startupError='';step='offer';startupDone=true;
  try{locationApi.queryParams?.remove(['cartId','cartToken']);locationApi.queryParams?.add({step:'offer',searchId:text(searchId)})}catch(_){}
  if(ready)await goStep('offer',{silentUrl:true});
}
async function startFromLocation(){
  const query=locationApi.query||{};
  const searchId=text(query.searchId),queryCart=text(query.cartId),queryStep=text(query.step);
  try{
    searchContext=searchId?readBookingSearch(searchId):null;
    try{locationApi.queryParams?.remove(['cartToken','payment_intent_client_secret'])}catch(_){}
    const restoredCart=session.getItem('SKANDI_BOOKING_CART_ID')||'';
    const restoredToken=session.getItem('SKANDI_BOOKING_CART_TOKEN')||'';
    if(queryCart){
      if(queryCart===restoredCart)persistCart(queryCart,restoredToken);
      else {cartId=queryCart;cartToken=''}
    }else if(searchId){
      // Keep an unclaimed capability so retry after a lost response can recover
      // the same cart. A new search with an old cart starts a fresh session.
      persistCart('',restoredCart?'':restoredToken);
      if(restoredCart)session.removeItem('SKANDI_BOOKING_GUEST_OFFER');
    }else persistCart(restoredCart,restoredToken);
    if(cartId){
      const c=await withLoginCart(cart);
      if(c.productType==='CAR_RENTAL_ONLY'){locationApi.to(SITE_MAP.carRental+'?cartId='+encodeURIComponent(cartId));return true}
      step=allowedStep(queryStep||lastServerStep(c),c);
    }else if(!searchContext){
      step=normalStep(queryStep||'offer');
      startupError=Object.assign(new Error('Your search session is missing or has expired. Return to Home and search again.'), {code:'BOOKING_SEARCH_EXPIRED'});
    }else {step='offer';startupError=''}
    startupDone=true;
    if(ready)await goStep(step,{silentUrl:true});
    return true;
  }catch(e){startupDone=true;startupError=e;errorToUi(e,false);return true}
}
async function handleMessage(msg){
  if(!msg||msg.source!==SOURCE)return;
  if(inFlight&&msg.type!=='BOOKING_OFFER_READY')return;
  const mutation=MUTATIONS.has(msg.type);
  if(mutation)inFlight=true;
  try{await processMessage(msg)}
  catch(e){errorToUi(e,!['PAYMENT_COMMIT','BOOKING_SEARCH_SELECT'].includes(msg.type))}
  finally{if(mutation)inFlight=false}
}
function reportError(error){errorToUi(error,false)}

  return {announceReady,startSearch,startFromLocation,handleMessage,reportError};
}
