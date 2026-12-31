// Nuitée Connect adapter. Opaque, authenticated selections survive separate Wix
// workers without mutable process caches or exposing offer IDs / prebook IDs.
import { randomBytes } from "crypto";
import { encryptBookingData, decryptBookingData } from "backend/SKANDI_CORE/bookingSecurity";
import { nuiteeClient, nuiteeError } from "backend/SKANDI_CORE/nuiteeClient";

const list = value => Array.isArray(value) ? value : [];
const clean = (s,n=180) => typeof s === "string" ? s.trim().slice(0,n) : "";
const id = prefix => prefix + "_" + randomBytes(16).toString("hex");
const expire = minutes => new Date(Date.now() + minutes*60000).toISOString();
const hotelId = value => typeof value==="string" && /^lp[a-z0-9]{1,64}$/.test(value);
const changed = () => nuiteeError("STAY_RATE_REQUIRED", "The hotel rate or its conditions changed. Search again and select a current room.");
const invalid = () => nuiteeError("STAY_SEARCH_RESULT_REQUIRED", "This hotel selection is invalid or has expired. Search again.");
const positive = n => ["string","number"].includes(typeof n) && Number.isFinite(Number(n)) && Number(n)>0;
const minor = n => Math.round(Number(n)*100);
const fixed = n => (n/100).toFixed(2);
const validDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,10) === s;
const photo = url => /^https:\/\/[^\s"<>]+$/i.test(url || "") ? url : "";
const MAX_SELECTION = 90000;

async function seal(kind, ref, live, expiresAt, data) {
  return encryptBookingData({ purpose:"nuitee-"+kind, ref, live, expiresAt, data });
}
async function open(token, kind, ref, live) {
  if (!token || typeof token.ciphertext !== "string" || token.ciphertext.length > MAX_SELECTION ||
      token.iv?.length !== 16 || token.tag?.length !== 24) throw invalid();
  let item;
  try { item = await decryptBookingData(token); } catch (_) { throw invalid(); }
  if (!ref || item?.purpose !== "nuitee-"+kind || item.ref !== ref || item.live !== live ||
      !(Date.parse(item.expiresAt) > Date.now())) throw invalid();
  return item.data;
}

function party(input) {
  const guests = list(input.guests);
  const adultGuests = guests.filter(g=>g?.type==="adult").length;
  const childGuests = guests.filter(g=>g?.type==="child");
  const adults = Number(input.adults ?? (guests.length ? adultGuests : 2));
  const rooms = Number(input.rooms ?? 1);
  const ages = guests.length ? childGuests.map(g=>g.age) : [...list(input.childAges), ...list(input.infantAges)];
  if (!Number.isInteger(rooms) || rooms<1 || rooms>9 || !Number.isInteger(adults) || adults<rooms || adults+ages.length>18 ||
      (guests.length && (adultGuests!==adults || adultGuests+childGuests.length!==guests.length)) ||
      (input.children != null && Number(input.children)+Number(input.infants||0)!==ages.length) ||
      ages.some(age=>!Number.isInteger(age)||age<0||age>17))
    throw nuiteeError("STAY_GUESTS_INVALID","Choose one adult per room and enter the exact age of every child and infant.");
  const occupancies = Array.from({length:rooms},(_,i)=>({adults:Math.floor(adults/rooms)+(i<adults%rooms?1:0),children:[]}));
  ages.forEach((age,i)=>occupancies[i%rooms].children.push(age));
  return { occupancies, guests:[
    ...Array.from({length:adults},()=>({type:"adult"})), ...ages.map(age=>({type:"child",age}))
  ] };
}

function searchCriteria(input) {
  const checkin = input.checkInDate || input.departureDate, checkout = input.checkOutDate || input.returnDate;
  if (!validDate(checkin)||!validDate(checkout)||checkin<new Date().toISOString().slice(0,10)||checkout<=checkin||
      Date.parse(checkout)-Date.parse(checkin)>99*86400000) throw nuiteeError("INVALID_DATE", "Choose valid hotel dates.");
  const currency = String(input.currency || "USD").toUpperCase();
  if (!["USD","SEK","NOK","DKK","EUR"].includes(currency)) throw nuiteeError("INVALID_CURRENCY","Choose a supported hotel currency.");
  const market = ({SV:"SE",NO:"NO",NB:"NO",DA:"DK",FI:"FI",EN:"US"})[String(input.language||input.locale||"").slice(0,2).toUpperCase()];
  const guestNationality = String(input.guestNationality || market || ({SEK:"SE",NOK:"NO",DKK:"DK",EUR:"FI"})[currency] || "US").toUpperCase();
  if (!/^[A-Z]{2}$/.test(guestNationality)) throw nuiteeError("STAY_GUESTS_INVALID","Select the lead guest's nationality.");
  const { guests, occupancies } = party(input);
  const criteria = { checkin, checkout, currency, guestNationality, occupancies, sessionId:id("sk"),
    includeHotelData:true, timeout:12, roomMapping:true,
    ...(input.freeCancellationOnly===true?{refundableRatesOnly:true}:{}) };
  const location = input.location || input;
  const hotelIds = input.accommodationId ? [input.accommodationId] : list(input.accommodationIds);
  const latitude = Number(location.latitude), longitude = Number(location.longitude);
  const iataCode = clean(location.iata || input.destinationIata || input.destination).toUpperCase();
  let scope;
  if (hotelIds.length) {
    if (hotelIds.length>100 || !hotelIds.every(hotelId)) throw invalid();
    scope = {hotelIds};
  } else if (location.latitude!=null && location.longitude!=null && location.latitude!=="" && location.longitude!=="" &&
             Math.abs(latitude)<=90 && Math.abs(longitude)<=180 && (latitude || longitude)) {
    scope = {latitude,longitude,radius:Math.max(1000,Math.min(100000,Math.round((Number(input.radiusKm)||25)*1000)))};
  } else if (/^[A-Z]{3}$/.test(iataCode)) scope = {iataCode};
  else throw nuiteeError("LOCATION_REQUIRED","Choose a destination or airport from the list.");
  return {criteria, guests, scope};
}

function lodging(hotel) {
  if (!hotelId(hotel?.id) || !clean(hotel.name)) return null;
  const photos = [...new Set([photo(hotel.main_photo),photo(hotel.thumbnail)].filter(Boolean))];
  return { id:hotel.id, name:clean(hotel.name), photos,
    rating:positive(hotel.stars) ? Number(hotel.stars) : null,
    reviewScore:positive(hotel.rating) ? Number(hotel.rating) : null,
    address:{ lineOne:clean(hotel.address,350), city:clean(hotel.city || hotel.address,250), countryCode:clean(hotel.countryCode,2) } };
}
function roomMatches(rate, occupancy) {
  if (!occupancy || (rate.adultCount!=null && Number(rate.adultCount)!==occupancy.adults) ||
      (rate.childCount!=null && Number(rate.childCount)!==occupancy.children.length)) return false;
  if (Array.isArray(rate.childrenAges) && [...rate.childrenAges].sort().join(",")!==[...occupancy.children].sort().join(","))return false;
  return !rate.loyaltyMembershipIdRequired && (!list(rate.paymentTypes).length || rate.paymentTypes.includes("NUITEE_PAY"));
}

// One offer covers ALL rooms. Per-room retail totals include any included taxes.
// Excluded charges are displayed separately, never collected again by Stripe.
function rateSummary(rates, criteria, offerTotal) {
  const { currency, occupancies } = criteria;
  if (rates.length!==occupancies.length) return null;
  let total=0,tax=0,capacity=0;
  const used=new Set(), names=[], boards=[], fees=new Map(), conditions=new Set(), timeline=[];
  for (const rate of rates) {
    const number=Number(rate?.occupancyNumber);
    if(!Number.isInteger(number)||used.has(number)||!roomMatches(rate,occupancies[number-1]))return null;
    used.add(number);
    const retail=rate.retailRate||{};
    const price=list(retail.total).find(p=>p.currency===currency);
    if(!positive(price?.amount))return null;
    total+=minor(price.amount);
    capacity+=Number(rate.maxOccupancy)||0;
    names.push(clean(rate.name)||"Hotel room");
    boards.push(clean(rate.boardName||rate.boardType));
    for(const fee of list(retail.taxesAndFees)){
      if(fee.included===true){if(fee.currency===currency && positive(fee.amount))tax+=minor(fee.amount);}
      else if(fee.included===false && positive(fee.amount)){
        if(!/^[A-Z]{3}$/.test(fee.currency))return null;
        fees.set(fee.currency,(fees.get(fee.currency)||0)+minor(fee.amount));
      }
    }
    const policy=rate.cancellationPolicies||{};
    if(policy.refundableTag==="NRFN")conditions.add("Non-refundable");
    for(const penalty of list(policy.cancelPolicyInfos).slice(0,12)){
      const when=[clean(penalty.cancelTime),clean(penalty.timezone)].filter(Boolean).join(" ");
      const cost=[penalty.amount,penalty.type==="percent"?"%":clean(penalty.currency||penalty.type)].join(" ");
      timeline.push({description:`Room ${number} · ${when} · ${cost}`});
    }
    for(const note of [rate.remarks,...list(policy.hotelRemarks)]) {
      const value=clean(note,1200).replace(/<[^>]*>/g," ").trim();
      if(value)conditions.add(value);
    }
  }
  if(!Number.isSafeInteger(total)||total<=0 || (offerTotal && (offerTotal.currency!==currency || minor(offerTotal.amount)!==total)))return null;
  if(fees.size>1)return null; // The booking contract can display only one local currency.
  const due=fees.size===1?[...fees.entries()][0]:null;
  return {
    roomName:names.join(" + "), boardType:[...new Set(boards.filter(Boolean))].join(" / "),
    maxOccupancy:capacity||null, totalAmount:fixed(total), totalCurrency:currency, totalAmountConfirmed:true,
    taxAmount:fixed(tax), taxCurrency:currency, paymentType:"prepaid",
    dueAtAccommodationAmount:due?fixed(due[1]):null, dueAtAccommodationCurrency:due?.[0]||null,
    cancellationTimeline:timeline, conditions:[...conditions],
    occupancyNumbers:[...used].sort((a,b)=>a-b)
  };
}

function offers(row, criteria) {
  const eligible=[];
  for(const room of list(row?.roomTypes)){
    if(room?.rateType==="package" || room?.isPackageRate===true || room?.loyaltyMembershipIdRequired ||
       (list(room?.paymentTypes).length && !room.paymentTypes.includes("NUITEE_PAY")) ||
       !room?.offerId || typeof room.offerId!=="string" || room.offerId.length>30000)continue;
    const rate=rateSummary(list(room.rates),criteria,room.offerRetailRate);
    if(rate)eligible.push({rate,offerId:room.offerId});
  }
  return eligible.sort((a,b)=>Number(a.rate.totalAmount)-Number(b.rate.totalAmount));
}

// Home needs only display totals. No session, guest details, offer IDs,
// descriptions or checkout tokens ever enter the shared price cache.
export async function nuiteeHomePrices(search, ids) {
  const hotelIds=[...new Set(list(ids))].sort();
  if(!hotelIds.length || hotelIds.length>100 || !hotelIds.every(hotelId))throw invalid();
  const {criteria}=searchCriteria({...search,accommodationId:null,accommodationIds:hotelIds});
  const {sessionId,...stable}=criteria;
  const client=await nuiteeClient();
  return client.homeRates({...stable,hotelIds,limit:hotelIds.length,maxRatesPerHotel:5,includeHotelData:false},response=>{
    if(!Array.isArray(response.data))throw nuiteeError("NUITEE_INVALID_RESPONSE","The hotel results could not be verified.",502);
    const prices=new Map();
    for(const row of response.data){
      if(!hotelIds.includes(row?.hotelId))continue;
      const rate=offers(row,criteria)[0]?.rate;
      if(!rate || Number(prices.get(row.hotelId)?.amount)<=Number(rate.totalAmount))continue;
      prices.set(row.hotelId,{id:row.hotelId,amount:rate.totalAmount,currency:rate.totalCurrency});
    }
    return [...prices.values()];
  });
}

export async function searchNuiteeStays(input={},withRooms=false) {
  const {criteria, guests, scope}=searchCriteria(input);
  const client=await nuiteeClient();
  // An Inventory Control review already knows the exact hotel and needs
  // the room list. Return both from the same supplier request.
  const includeRates=withRooms===true && scope.hotelIds?.length===1;
  const response=await client.rates({...criteria,...scope,limit:40,maxRatesPerHotel:includeRates?40:5});
  if(!Array.isArray(response.data))throw nuiteeError("NUITEE_INVALID_RESPONSE","The hotel results could not be verified.",502);
  const hotels=new Map(list(response.hotels).map(h=>[h.id,lodging(h)]));
  const items=[], seen=new Set();
  for(const row of response.data){
    const a=hotels.get(row.hotelId);
    if(!a || seen.has(a.id) || (scope.hotelIds && !scope.hotelIds.includes(a.id)))continue;
    const rate=offers(row,criteria)[0]?.rate;
    if(!rate)continue;
    seen.add(a.id);
    const ref=id("nts"), expiresAt=expire(20);
    const stay={accommodation:a,accommodationId:a.id,checkInDate:criteria.checkin,checkOutDate:criteria.checkout,
      rooms:criteria.occupancies.length,guests,guestNationality:criteria.guestNationality};
    const nuiteeToken=await seal("search",ref,client.live,expiresAt,{criteria,stay});
    const available=includeRates ? await rateSelections(row,criteria,stay,ref,client.live) : null;
    items.push({...stay,id:ref,staySearchResultId:ref,provider:"Nuitee",nuiteeToken,expiresAt,
      ...(available?{available}:{}),
      title:a.name,name:a.name,imageUrl:a.photos[0]||"",address:a.address,rating:a.rating,
      cheapestRateTotalAmount:rate.totalAmount,cheapestRateTotalCurrency:rate.totalCurrency,
      cheapestRateDueAtAccommodationAmount:rate.dueAtAccommodationAmount,cheapestRateDueAtAccommodationCurrency:rate.dueAtAccommodationCurrency,
      total:rate.totalAmount,currency:rate.totalCurrency});
    if(items.length===40)break;
  }
  if(response.data.length && !hotels.size)throw nuiteeError("NUITEE_HOTEL_DATA_MISSING","Hotel information could not be verified.",502);
  return {provider:"Nuitee",items,generatedAt:new Date().toISOString()};
}

export async function fetchNuiteeRates({searchResultId,nuiteeToken}={}) {
  const client=await nuiteeClient();
  const {criteria,stay}=await open(nuiteeToken,"search",searchResultId,client.live);
  const response=await client.rates({...criteria,hotelIds:[stay.accommodationId],maxRatesPerHotel:40},true);
  if(!Array.isArray(response.data))throw invalid();
  const row=response.data.find(h=>h.hotelId===stay.accommodationId);
  return rateSelections(row,criteria,stay,searchResultId,client.live);
}

async function rateSelections(row,criteria,stay,searchResultId,live) {
  const rates=[];
  for(const option of offers(row,criteria).slice(0,40)) {
    const ref=id("ntr"),expiresAt=expire(15);
    const token=await seal("rate",ref,live,expiresAt,{searchResultId,stay,criteria,...option});
    if(token.ciphertext.length>MAX_SELECTION)continue;
    rates.push({...option.rate,id:ref,rateId:ref,expiresAt,nuiteeToken:token});
  }
  return {searchResultId,accommodation:stay,rates};
}


export async function quoteNuiteeRate({rateId,searchResultId,nuiteeToken}={}) {
  const client=await nuiteeClient();
  const selection=await open(nuiteeToken,"rate",rateId,client.live);
  if(searchResultId && selection.searchResultId!==searchResultId)throw invalid();
  return prebookSelection(client,selection,rateId);
}

// Recheck the same sealed offer immediately before a new authorization.
// Preserve the public quote ID for idempotency, replace the supplier hold.
export async function refreshNuiteeQuote({quoteId,nuiteeToken}={}) {
  const client=await nuiteeClient();
  const {quote,rateId,selection}=await open(nuiteeToken,"quote",quoteId,client.live);
  if(!selection?.offerId || quote.id!==quoteId)throw changed();
  return prebookSelection(client,selection,rateId,quote);
}

async function prebookSelection(client,selection,rateId,previous=null) {
  const {criteria,stay,rate,offerId}=selection;
  const {data}=await client.prebook(offerId,rateId,Boolean(previous));
  const providerId=clean(data.prebookId,180);
  const rooms=list(data.roomTypes).flatMap(group=>list(group.rates));
  const current=rateSummary(rooms,criteria);
  if (data.isPackageRate===true || data.loyaltyMembershipIdRequired ||
      (list(data.paymentTypes).length && !data.paymentTypes.includes("NUITEE_PAY")) ||
      !providerId || providerId!==data.prebookId || !current || data.hotelId!==stay.accommodationId ||
      data.checkin!==criteria.checkin || data.checkout!==criteria.checkout || data.currency!==criteria.currency ||
      (data.offerId && data.offerId!==offerId) || data.cancellationChanged || data.boardChanged ||
      !positive(data.price) || minor(data.price)!==minor(rate.totalAmount) || current.totalAmount!==rate.totalAmount ||
      current.taxAmount!==rate.taxAmount || current.roomName!==rate.roomName || current.boardType!==rate.boardType || current.dueAtAccommodationAmount!==rate.dueAtAccommodationAmount ||
      current.dueAtAccommodationCurrency!==rate.dueAtAccommodationCurrency ||
      current.conditions.includes("Non-refundable")!==rate.conditions.includes("Non-refundable") ||
      JSON.stringify(current.cancellationTimeline)!==JSON.stringify(rate.cancellationTimeline)) throw changed();
  // Local freshness limit, not a promise of inventory. Honor any shorter supplier deadline.
  const ceiling=previous ? Date.parse(previous.expiresAt) : Date.now()+15*60000;
  const deadline=data.expiresAt ? Math.min(ceiling,Date.parse(data.expiresAt)) : ceiling;
  if(!(deadline>Date.now()))throw changed();
  const expiresAt=new Date(deadline).toISOString(), ref=previous?.id||id("ntq");
  const terms=clean(data.termsAndConditions,4000).replace(/<[^>]*>/g," ").trim();
  if(terms)current.conditions.push(terms);
  if(previous && JSON.stringify(current.conditions)!==JSON.stringify(previous.conditions))throw changed();
  const quote={...stay,...current,id:ref,quoteId:ref,provider:"Nuitee",liveMode:client.live,expiresAt,
    room:{name:current.roomName,board:current.boardType,photos:[]}};
  const token=await seal("quote",ref,client.live,expiresAt,{quote,providerId,rateId,selection});
  if(token.ciphertext.length>MAX_SELECTION)throw changed();
  return {quote,nuiteeToken:token,rate:{...current,id:rateId,rateId},accommodation:stay.accommodation};
}

export async function getNuiteeQuote({quoteId,nuiteeToken}={}) {
  const client=await nuiteeClient();
  const {quote,rateId}=await open(nuiteeToken,"quote",quoteId,client.live);
  return {quote,rateId,nuiteeToken};
}

export function assertNuiteeSearch(quote,search) {
  const {guests,occupancies}=party(search);
  if(quote.rooms!==occupancies.length || JSON.stringify(quote.guests)!==JSON.stringify(guests) ||
     (search.accommodationId && search.accommodationId!==quote.accommodationId) ||
     (search.guestNationality && search.guestNationality!==quote.guestNationality) ||
     (search.currency && quote.totalCurrency!==search.currency) ||
     (search.checkOutDate || search.returnDate)!==quote.checkOutDate ||
     (search.tripType==="hotelOnly" && (search.checkInDate || search.departureDate)!==quote.checkInDate))throw invalid();
}

// A sandbox quote can never be paid with a live Stripe account, or vice versa.
export async function verifyNuiteePayment(quote,token,publishableKey) {
  const client=await nuiteeClient();
  const sealed=await open(token,"quote",quote.id,client.live);
  if(sealed.quote.totalAmount!==quote.totalAmount || sealed.quote.totalCurrency!==quote.totalCurrency)throw changed();
  if(!String(publishableKey||"").startsWith(client.live?"pk_live_":"pk_test_"))
    throw nuiteeError("HOTEL_PAYMENT_MODE_MISMATCH","Hotel and payment environments must match. Contact SKANDI.",503);
  await client.settlement();
}

function prefix(live){return live?"ntb_l_":"ntb_s_";}
function bookingData(data,live,quote={}) {
  if(!/^[A-Za-z0-9_-]{1,130}$/.test(data?.bookingId||""))return null;
  return {id:prefix(live)+data.bookingId,provider:"Nuitee",supplierBookingId:data.bookingId,
    reference:clean(data.hotelConfirmationCode)||data.bookingId,status:clean(data.status),liveMode:live,
    quoteId:quote.id||null,checkInDate:data.checkin,checkOutDate:data.checkout,rooms:quote.rooms||list(data.bookedRooms).length,
    totalAmount:fixed(minor(data.price)),totalCurrency:data.currency,boardType:quote.boardType||clean(data.bookedRooms?.[0]?.boardName),
    cancellationTimeline:quote.cancellationTimeline||[],paymentType:"prepaid",
    accommodation:quote.accommodation||{id:data.hotel?.hotelId,name:clean(data.hotel?.name)}};
}

export function verifyNuiteeGuests(quote,guests) {
  const adults=list(guests).filter((g,i)=>{
    const type=String(g?.type||g?.paxType||quote.guests?.[i]?.type||"").toLowerCase();
    if(!g||["child","infant","chd","inf","infant_without_seat"].includes(type))return false;
    if(!g.bornOn)return true;
    const threshold=String(Number(quote.checkInDate.slice(0,4))-18)+quote.checkInDate.slice(4);
    return validDate(g.bornOn)&&g.bornOn<=threshold;
  });
  if(adults.length<quote.rooms)throw nuiteeError("GUEST_REQUIRED","Provide one adult per room, with adults first.");
  if(adults[0]?.nationality&&adults[0].nationality!==quote.guestNationality)
    throw nuiteeError("STAY_GUESTS_INVALID","Update the lead guest nationality in the hotel search to get the correct rates.");
  return adults;
}

export async function createNuiteeBooking(input={}) {
  const client=await nuiteeClient();
  const {quote,providerId}=await open(input.nuiteeToken,"quote",input.quoteId,client.live);
  const ref=clean(input.internalReference,80);
  if(!ref || !/^[A-Za-z0-9-]+$/.test(ref))throw invalid();
  const customer=input.integration==="skandi_customer" || input.integration==="skandi_customer_package";
  if(customer && (input.stripeLive!==client.live || input.authorizedCurrency!==quote.totalCurrency ||
      minor(input.stayAmount)!==minor(quote.totalAmount)))throw changed();
  const email=clean(input.email,254),phone=clean(input.phoneNumber,30);
  const adults=verifyNuiteeGuests(quote,input.guests);
  const guests=quote.occupancyNumbers.map((occupancyNumber,i)=>({
    occupancyNumber,firstName:clean(adults[i]?.givenName,80),lastName:clean(adults[i]?.familyName,80),email,
    ...(i===0&&clean(input.specialRequests,500)?{remarks:clean(input.specialRequests,500)}:{})
  }));
  if(!/^\+[1-9]\d{7,14}$/.test(phone)||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || guests.some(g=>!g.firstName || !g.lastName))
    throw nuiteeError("GUEST_REQUIRED","Provide contact details and one named adult per hotel room.");
  const {firstName,lastName}=guests[0];
  const clientReference="SK-"+ref;
  const method=await client.settlement();
  let data;
  try {
    ({data}=await client.book({prebookId:providerId,clientReference,
      holder:{firstName,lastName,email,phone},guests,payment:{method}}));
  } catch(error) {
    if(error?.outcomeUnknown)error.correlationId=clientReference;
    throw error;
  }
  const providerStatus=clean(data?.status,40).toUpperCase();
  const booking=bookingData(data,client.live,quote);
  if(!booking || providerStatus!=="CONFIRMED" || data.clientReference!==clientReference ||
     data.hotel?.hotelId!==quote.accommodationId || data.checkin!==quote.checkInDate || data.checkout!==quote.checkOutDate ||
     data.currency!==quote.totalCurrency || minor(data.price)!==minor(quote.totalAmount)) {
    return {provider:"Nuitee",reconciliationRequired:true,providerStatus,correlationId:clientReference,
      requestId:booking?.id||null};
  }
  return {provider:"Nuitee",booking,providerStatus,correlationId:clientReference};
}

export async function getNuiteeBooking({bookingId}={}) {
  const client=await nuiteeClient();
  if(!String(bookingId).startsWith(prefix(client.live)))throw invalid();
  const raw=bookingId.slice(prefix(client.live).length);
  const {data}=await client.retrieve(raw);
  const booking=bookingData(data,client.live);
  if(!booking || booking.id!==bookingId || !positive(data.price) || !data.currency)throw invalid();
  return {booking,provider:"Nuitee",freeUntil:data.lastFreeCancellationDate||null};
}

export async function cancelNuiteeBooking({bookingId}={}) {
  const {booking,freeUntil}=await getNuiteeBooking({bookingId});
  if(!(Date.parse(freeUntil)>Date.now()+60000))throw nuiteeError("CANCELLATION_REVIEW_REQUIRED","Review cancellation charges directly with Nuitée before cancelling.");
  if(booking.status!=="CONFIRMED")throw nuiteeError("STAY_BOOKING_NOT_CONFIRMED","Check the current reservation status before cancelling.");
  const client=await nuiteeClient();
  if(client.live!==booking.liveMode)throw invalid();
  const {data}=await client.cancel(booking.supplierBookingId);
  if(data.bookingId!==booking.supplierBookingId || !["CANCELLED","CANCELLED_WITH_CHARGES","CANCELED"].includes(data.status))
    throw nuiteeError("NUITEE_OUTCOME_UNKNOWN","Check the cancellation with SKANDI. Do not retry.",409,true);
  return {provider:"Nuitee",booking:{...booking,status:data.status,cancelledAt:new Date().toISOString()},
    cancellationFee:data.cancellation_fee,refundAmount:data.refund_amount,currency:data.currency,requiresReconciliation:true};
}
