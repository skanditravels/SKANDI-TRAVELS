const SOURCE='SKANDI_BOOKING_OFFER', PARENT='SKANDI_WIX_PARENT';
const STEP_NAMES={offer:'Offer',extras:'Extras',hotels:'Hotel',transfer:'Transfer',upsell:'Experiences',apis:'Travelers',seats:'Seats',payment:'Payment',confirmation:'Confirmed',documents:'Documents'};
const steps=['offer','extras','hotels','transfer','upsell','apis','seats','payment','confirmation','documents'];
const S={step:'offer',search:null,offers:[],searchErrors:[],searchLoading:false,searchFailed:false,cart:null,extras:[],selectedExtras:new Map(),transfers:[],selectedTransfer:null,seatMaps:[],seatTravelers:[],seatSelections:{},activeSeatMap:0,activeSeatTraveler:0,rules:null,travelers:[],contact:{},payment:null,confirmation:null,documents:null,awaiting:false,initializing:true,canBackToResults:false,paymentBusy:false,paymentSubmitted:false,stripe:null,elements:null,paymentElement:null,handshakeSeen:false,openFlight:'',openDetails:'',selectedCabins:{},upsells:{},outboundChoice:null,filters:{stops:'any',airlines:[],cabin:'any',sort:'suggestion'},airlineMenuOpen:false,recommendation:null,suggestions:new Map()};
const el=id=>document.getElementById(id);
const esc=(v='')=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const arr=x=>Array.isArray(x)?x:[];
const num=v=>v===null||v===undefined||v===''?null:(Number.isFinite(Number(v))?Number(v):null);
const cash=(v,c=S.cart?.currency||S.search?.currency||'USD')=>{const n=num(v);if(n===null)return '—';try{return new Intl.NumberFormat(undefined,{style:'currency',currency:c}).format(n)}catch{return `${esc(c)} ${n.toFixed(2)}`}};
const str=(v,f='')=>String(v??f);
const price=x=>{if(x&&typeof x==='object')return cash(x.amount??x.totalAmount??x.total,x.currency??x.totalCurrency??S.cart?.currency);return cash(x)};
const dt=v=>{if(!v)return '—';const d=new Date(v);return Number.isNaN(d.getTime())?esc(v):esc(d.toLocaleString(undefined,{year:'numeric',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'}))};
const day=v=>{if(!v)return '—';const d=new Date(v);return Number.isNaN(d.getTime())?esc(v):esc(d.toLocaleDateString(undefined,{year:'numeric',month:'short',day:'numeric'}))};
const url=x=>{try{const u=new URL(str(x));return ['https:','http:'].includes(u.protocol)?u.href:''}catch{return ''}};
const card=(title,body,cls='')=>`<article class="panel ${cls}"><div class="panel-head"><h2>${esc(title)}</h2></div><div class="panel-body">${body}</div></article>`;
const message=(t,body={})=>{window.parent.postMessage({source:SOURCE,type:t,...body},'*')};
const status=(text,kind='',step=S.step)=>{
  const e=el('status-'+step),view=el('view-'+step);if(!e)return;
  view?.querySelectorAll('.action-error').forEach(node=>node.remove());
  if(text&&kind==='error'&&(step!=='offer'||S.cart)){
    const actions=view?.querySelector('.actions-right');
    if(actions){const note=document.createElement('p');note.className='action-error';note.setAttribute('role','alert');note.textContent=text;actions.prepend(note);e.textContent='';e.className='status';return}
  }
  e.textContent=text||'';e.className='status'+(text?' show':'')+(kind?' '+kind:'')
};
function busy(t){S.awaiting=!!t;document.querySelectorAll('.flow-view.active-view button').forEach(b=>{if(!b.dataset.localNav)b.disabled=S.awaiting});}
function fail(msg){busy(false);status(msg||'The booking request could not be completed.','error')}
function showSearchAgain() {
  const region = el('status-'+S.step);
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'btn secondary';
  button.dataset.action = 'search-again';
  button.textContent = 'Search again';
  region.classList.add('show');
  region.append(' ', button);
}
function tripMode(){return String(S.cart?.productType||S.search?.tripType||'FLIGHT').toUpperCase()}
function hasHotel(){return !!(S.cart?.hotel?.quote||S.cart?.stayQuote)}
function isHotelOnly(){return tripMode()==='HOTEL_ONLY'}
function isPackage(){return ['PACKAGE','MIXED_PACKAGE','SIGNATUREPACKAGE'].includes(tripMode())||Boolean(S.cart?.hotel)}
function isNoFlight(){return isHotelOnly()||tripMode()==='CAR_RENTAL_ONLY'}
function currency(){return S.cart?.currency||S.search?.currency||'USD'}
function firstLast(x){const slices=arr(x?.slices),segments=slices.flatMap(s=>arr(s.segments));return [segments[0]||null,segments[segments.length-1]||null]}
function endpoint(x){if(!x)return '';return str(x.iataCode||x.iata||x.code||x.name||x)}
function travelDate(){const s=S.cart?.search||S.search||{};return [s.departureDate||s.checkInDate,s.returnDate||s.checkOutDate].filter(Boolean).map(day).join(' – ')}
function summary(){const c=S.cart;if(!c)return '';const o=c.selectedOffer||{},slice=arr(o.slices)[0]||{},segments=arr(slice.segments),first=segments[0]||{},last=segments[segments.length-1]||{};const from=endpoint(first.origin)||endpoint(c.search?.origin),to=endpoint(last.destination)||endpoint(c.search?.destination);return [from&&to?`${from} → ${to}`:o.routeSummary||o.title||c.productType,travelDate()].filter(Boolean).join(' · ')}
function plannerLeg(slice,label){const segments=arr(slice?.segments),first=segments[0]||{},last=segments[segments.length-1]||{};if(!segments.length)return '';const flights=segments.map(s=>[s.marketingCarrier?.iataCode,s.marketingFlightNumber].filter(Boolean).join(' ')).filter(Boolean);return `<div class="planner-leg"><span>${esc(label)}</span><strong>${esc(endpoint(first.origin))} → ${esc(endpoint(last.destination))}</strong><small>${esc(flightDate(first.departingAt))} · ${esc(flightClock(first.departingAt))}–${esc(flightClock(last.arrivingAt))}</small>${flights.length?`<small>${esc(flights.join(' · '))}</small>`:''}</div>`}
function cartPanel(){
  const c=S.cart;
  if(!c){
    const choice=S.outboundChoice,chosen=choice&&S.offers.find(o=>str(o.id||o.offerId)===choice.offerId),matches=choice?S.offers.filter(o=>str(o.itemType).toLowerCase()==='flight'&&matchingOutbound(o)):[];
    const best=matches.slice().sort((a,b)=>(flightAmount(a)??Infinity)-(flightAmount(b)??Infinity))[0];
    return `<aside class="panel cart-sidebar travel-planner"><div class="panel-head"><div class="kicker">YOUR TRIP</div><h2>Travel Planner</h2><p>Your flights and extras in one place.</p></div><div class="panel-body">${chosen?`${plannerLeg(arr(chosen.slices)[0],'Outbound')}<div class="planner-ticket">${esc(cabinLabel(legCabin(chosen,0)))} · ${esc(legFareName(chosen,0))}</div><div class="planner-placeholder">Select a return flight to complete your itinerary.</div>${best?`<div class="planner-total"><span>Round trip from</span><strong>${cash(flightAmount(best),flightCurrency(best))}</strong><small>Total for all travelers; final price depends on your return and ticket.</small></div>`:''}<button type="button" class="planner-change" data-action="change-outbound">Change outbound flight</button>`:'<div class="planner-placeholder">Select a flight to start planning your trip.</div>'}<p class="secure-note">Selections are not reserved until your booking is confirmed.</p></div></aside>`;
  }
  const offer=c.selectedOffer||{},slices=arr(offer.slices),hotel=c.hotel?.quote||c.stayQuote;
  let extras=arr(c.extras).map(x=>({title:x.title||'Extra',quantity:x.quantity||1,amount:x.amount,currency:x.currency||c.currency}));
  if(S.step==='extras')extras=[...S.selectedExtras.entries()].map(([id,quantity])=>{const item=S.extras.find(x=>str(x.serviceId||x.id)===id)||{};return {title:item.title||'Extra',quantity,amount:item.price?.amount,currency:item.price?.currency||c.currency}});
  const extraLines=extras.map(x=>`<div class="planner-extra"><span>${esc(x.title)} × ${esc(x.quantity)}</span><strong>${num(x.amount)!==null?`${esc(x.quantity)} × ${cash(x.amount,x.currency)}`:'Price not provided'}</strong></div>`).join('');
  const seats=Object.values(S.step==='seats'?S.seatSelections:(c.seatSelections||{}));
  const seatLines=seats.map(seat=>{const service=S.step==='seats'?S.seatMaps.flatMap(seatServices).find(x=>str(x.serviceId||x.id)===str(seat.serviceId)):null;const amount=seat.amount??service?.totalAmount??service?.price?.amount,code=seat.currency||service?.totalCurrency||service?.price?.currency||c.currency;return `<div class="planner-extra"><span>Seat ${esc(seat.designator||'selection')}</span><strong>${num(amount)!==null?cash(amount,code):'Price not provided'}</strong></div>`}).join('');
  return `<aside class="panel cart-sidebar travel-planner"><div class="panel-head"><div class="kicker">YOUR TRIP</div><h2>Travel Planner</h2><p>${esc(summary())}</p></div><div class="panel-body">${slices.map((slice,i)=>plannerLeg(slice,i===0?'Outbound':'Return')).join('')}${num(offer.totalAmount)!==null?`<div class="planner-extra"><span>${slices.length>1?'Round-trip flights':'Flight'}</span><strong>${cash(offer.totalAmount,offer.totalCurrency||c.currency)}</strong></div>`:''}${hotel?`<div class="planner-extra"><span>${esc(hotel.accommodation?.name||hotel.room?.name||'Accommodation')}</span><strong>${num(hotel.totalAmount)!==null?cash(hotel.totalAmount,hotel.totalCurrency||c.currency):'Price not provided'}</strong></div>`:''}${extraLines}${c.transfer?`<div class="planner-extra"><span>${esc(c.transfer.title||c.transfer.name||'Transfer')}</span><strong>${num(c.transfer.price?.amount??c.transfer.amount)!==null?cash(c.transfer.price?.amount??c.transfer.amount,c.transfer.price?.currency||c.transfer.currency||c.currency):'Price not provided'}</strong></div>`:''}${seatLines}${num(c.taxes)!==null?`<div class="planner-extra"><span>Taxes and charges included</span><strong>${cash(c.taxes,c.currency)}</strong></div>`:''}<div class="planner-total"><span>${S.step==='payment'?'Total':'Current trip quote'}</span><strong>${cash(c.total,c.currency)}</strong><small>For all travelers</small></div><p class="secure-note">${(extras.length||seats.length)&&S.step!=='payment'?'Extras and seat prices are confirmed in the total during checkout. ':''}Prices and availability can change until the booking is confirmed.</p></div></aside>`;
}
function action(back,next,backText='Back',nextText='Continue',extra=''){return `<div class="actions">${back?`<button type="button" class="btn secondary" data-action="${esc(back)}">← ${esc(backText)}</button>`:'<span></span>'}<div class="actions-right">${extra}<button class="btn" type="button" data-action="${esc(next)}" ${S.awaiting?'disabled':''}>${esc(nextText)} →</button></div></div>`}
function visibleSteps(){return steps.filter(s=>s!=='upsell'&&s!=='documents').filter(s=>s!=='hotels'||isPackage()||isHotelOnly())}
function renderStepper(){const ss=visibleSteps();document.querySelectorAll('.flow-stepper').forEach(root=>{root.style.setProperty('--stepper-cols',ss.length);let ix=ss.indexOf(S.step);if(S.step==='documents')ix=ss.length-1;root.innerHTML=ss.map((x,i)=>`<div class="flow-step ${i<ix?'done':''} ${i===ix?'active':''}"><div class="flow-dot">${i<ix?'✓':i+1}</div><div class="flow-label">${esc(STEP_NAMES[x])}</div></div>`).join('')})}
function setStep(step){if(!steps.includes(step))return;if(S.step==='payment'&&step!=='payment'){destroyStripe();S.paymentIntentMounted=null}S.step=step;document.querySelectorAll('.flow-view').forEach(e=>e.classList.toggle('active-view',e.id==='view-'+step));renderStepper();render();try{window.scrollTo(0,0)}catch{}}
function hostNext(t,body){if(S.awaiting)return;busy(true);status('');message(t,body)}
function offerTile(x,index){const id=str(x.id||x.offerId||x.staySearchResultId);
  if(str(x.itemType||x.productType).toUpperCase()==='HOTEL'){
    const a=x.accommodation||{},img=url(x.imageUrl||a.photos?.[0]),name=x.title||x.name||a.name||'Accommodation';
    const cost=x.price?.amount??x.cheapestRateTotalAmount??x.total;
    const currencyCode=x.price?.currency||x.cheapestRateTotalCurrency||x.currency||currency();
    return `<article class="hotel-card"><div class="hotel-visual" style="${img?`background:linear-gradient(0deg,rgba(2,46,100,.65),rgba(2,46,100,.08)),url('${esc(img)}') center / cover`:'background:var(--sk-blue)'}"><div class="kicker" style="color:white">LIVE HOTEL</div></div><div class="hotel-main"><h3>${esc(name)}</h3><div class="hotel-location">${esc([a.address?.line1,a.address?.city].filter(Boolean).join(', '))}</div><p class="hotel-desc">${esc(x.summary||a.description||'')}</p><div class="hotel-room-meta"><span>Check-in: ${day(x.checkInDate||S.search?.checkInDate||S.search?.departureDate)}</span><span>Check-out: ${day(x.checkOutDate||S.search?.checkOutDate||S.search?.returnDate)}</span></div></div><div class="hotel-side"><div class="option-price">${cash(cost,currencyCode)}</div><button type="button" class="btn" data-action="select-offer" data-id="${esc(id)}">Select live rate →</button></div></article>`;
  }
  if(x.flight&&x.stay&&arr(x.flight.slices).length){
    const flight=x.flight,first=arr(arr(flight.slices)[0]?.segments)[0]||{},carrier=first.marketingCarrier||flight.owner||{},name=carrier.name||flight.owner?.name||carrier.iataCode||'Airline',logo=url(carrier.logoSymbolUrl||carrier.logoLockupUrl),details=S.openDetails===`package:${id}`,hotel=x.stay.title||x.stay.name||x.stay.accommodation?.name||'Accommodation';
    return `<article class="flight-offer-block flight-result"><div class="flight-result-main"><div class="flight-airline">${logo?`<img src="${esc(logo)}" alt="">`:`<span class="flight-airline-fallback">${esc(carrier.iataCode||'✈')}</span>`}<span>${esc(name)}</span></div><div class="flight-legs">${arr(flight.slices).map(renderSliceRow).join('')}<p class="package-hotel">Included hotel: <strong>${esc(hotel)}</strong></p></div><div class="flight-result-actions"><span class="flight-from">Package total</span><strong>${cash(x.price?.amount??x.total,x.price?.currency||x.currency||currency())}</strong><small>Total for all travelers</small><button type="button" class="btn" data-action="select-offer" data-id="${esc(id)}">Select package</button><button type="button" class="flight-info-button" data-action="package-details" data-group="${index}" aria-expanded="${details}">${details?'Hide info':'More info'}</button></div></div>${details?renderFlightDetails(flight):''}</article>`;
  }
  const flight=x.flight||x,stay=x.stay||null,[a,z]=firstLast(flight),operator=flight.owner?.name||flight.owner?.iataCode||flight.provider||x.sourceLabel||'',source=str(x.itemType||'').toLowerCase();const isFlight=!!a;const carry=arr(flight.slices?.[0]?.segments?.[0]?.passengers?.[0]?.baggages||flight.baggages);const extras=stay?`<p class="hotel-desc"><strong>Included hotel:</strong> ${esc(stay.title||stay.name||stay.accommodation?.name||'Accommodation')} · ${esc(stay.summary||'')}</p>`:'';const label=x.title||x.routeSummary||x.name||x.accommodation?.name||'Live travel option';const amt=x.price?.amount??x.totalAmount??x.total??x.cheapestRateTotalAmount;const curr=x.price?.currency||x.totalCurrency||x.currency||currency();const logo=url(flight.owner?.logoSymbolUrl||flight.owner?.logo_symbol_url);return `<article class="flight-offer-block"><div style="padding:9px 14px;border-bottom:1px solid var(--sk-border-soft);font-weight:800;color:var(--sk-blue)">${esc(label)}</div><div class="flight-matrix-row" style="--cabin-cols:1"><div class="flight-cell flight-logo-cell"><div class="flight-logo-box">${logo?`<img src="${esc(logo)}" alt="${esc(operator)}">`:esc(flight.owner?.iataCode||'SKANDI')}</div></div><div class="flight-cell flight-time-cell"><div class="flight-time-range">${isFlight?`${dt(a.departingAt)} – ${dt(z.arrivingAt)}`:esc(source==='hotel'?'Hotel stay':'Trip option')}</div><div class="flight-ft-stops">${esc(operator)}</div></div><div class="flight-cell flight-route-cell"><div class="flight-route-graphic"><span class="flight-iata">${esc(endpoint(a?.origin)||'')}</span><div class="flight-line-wrap"><div class="flight-line"></div></div><span class="flight-iata">${esc(endpoint(z?.destination)||'')}</span></div><div class="flight-operator">${esc(flight.routeSummary||flight.fareBrandName||x.summary||'')}</div>${extras}</div><button type="button" class="flight-cabin-btn" data-action="select-offer" data-id="${esc(id)}"><span class="flight-cabin-head">${esc(flight.cabinClassMarketingName||flight.cabinClass||source||'Option')}</span><span class="flight-cabin-price">${cash(amt,curr)}</span><span class="flight-cabin-sub">Select live offer →</span></button></div></article>`}
function flightKey(offer){
  const slices=arr(offer?.slices);if(!slices.length)return '';
  const keys=slices.map(slice=>{const segments=arr(slice.segments);if(!segments.length)return null;const values=segments.map(s=>{const carrier=str(s.marketingCarrier?.iataCode).toUpperCase(),number=str(s.marketingFlightNumber),origin=endpoint(s.origin),destination=endpoint(s.destination),departure=str(s.departingAt),arrival=str(s.arrivingAt),stops=arr(s.stops).map(stop=>[endpoint(stop.airport),str(stop.arrivingAt),str(stop.departingAt),str(stop.duration)]);return carrier&&number&&origin&&destination&&departure&&arrival&&!stops.some(stop=>!stop[0])?[carrier,number,origin,destination,departure,arrival,str(s.operatingCarrier?.iataCode).toUpperCase(),str(s.operatingFlightNumber),stops]:null});return values.some(x=>!x)?null:values});
  return keys.some(x=>!x)?'':JSON.stringify(keys);
}
const CABIN_RANK={economy:0,premium_economy:1,business:2,first:3,mixed:4,unknown:5};
const TIER_RANK={PARTNER:1,SELECT:2,SIGNATURE:3,EXCELSIOR:4};
const TIER_LABEL={PARTNER:'SKANDI Partner',SELECT:'SKANDI Select Collection',SIGNATURE:'SKANDI Signature Collection',EXCELSIOR:'SKANDI Excelsior Collection'};
function legIndex(){return S.outboundChoice?1:0}
function hasReturn(){return !!(S.search?.returnDate||arr(S.search?.slices).length>1||S.offers.some(x=>str(x.itemType).toLowerCase()==='flight'&&arr(x.slices).length>1))}
function flightCurrency(offer){return str(offer?.price?.currency||offer?.totalCurrency||'').toUpperCase()}
function flightAmount(offer){return num(offer?.price?.amount??offer?.totalAmount)}
function flightDuration(offer){const slices=arr(offer?.slices);if(!slices.length)return null;const values=slices.map(s=>durationMinutes(s.duration));return values.some(x=>x===null)?null:values.reduce((a,b)=>a+b,0)}
function legStops(slice){const segments=arr(slice?.segments);return segments.length?Math.max(0,segments.length-1)+segments.reduce((sum,s)=>sum+arr(s.stops).length,0):null}
function legKey(offer,index){const slice=arr(offer?.slices)[index];if(!slice)return '';return (flightKey({slices:[slice]})||`offer:${str(offer.id||offer.offerId)}:${index}`)+'|'+flightCurrency(offer)}
function legCabin(offer,index){const slice=arr(offer?.slices)[index],classes=[...new Set(arr(slice?.segments).map(s=>str(arr(s.passengers)[0]?.cabinClass).toLowerCase()).filter(Boolean))];return classes.length>1?'mixed':classes[0]||'unknown'}
function legFareName(offer,index){const slice=arr(offer?.slices)[index]||{},segment=arr(slice.segments)[0]||{};return str(slice.fareBrandName||arr(segment.passengers)[0]?.cabinClassMarketingName||'Fare details')}
function legFareKey(offer,index){const slice=arr(offer?.slices)[index]||{};return JSON.stringify([legFareName(offer,index),arr(slice.segments).map(segment=>{const p=arr(segment.passengers)[0]||{};return [str(p.cabinClass),str(p.cabinClassMarketingName),arr(p.baggages).map(b=>[str(b.type),b.quantity??null,b.weight??null,str(b.weightUnit)])]}),offer?.conditions||{}])}
function carrierFor(offer,index){const slice=arr(offer?.slices)[index]||{},segment=arr(slice.segments)[0]||{};return segment.marketingCarrier||offer.owner||{}}
function legAirlines(offer,index){const slice=arr(offer?.slices)[index]||{};return arr(slice.segments).map(s=>s.marketingCarrier).filter(c=>c&&/^[A-Z0-9]{2}$/.test(str(c.iataCode).toUpperCase()))}
function buildRecommendations(items,recommendation){
  const ranked=new Map(),airlines=arr(recommendation?.airlines),tiers=new Map();
  for(const a of airlines){const code=str(a.code).toUpperCase(),tier=str(a.tier).toUpperCase();if(/^[A-Z0-9]{2}$/.test(code)&&TIER_RANK[tier]>(TIER_RANK[tiers.get(code)]||0))tiers.set(code,tier)}
  const requested=str(S.search?.currency).toUpperCase(),firstCurrency=items.map(flightCurrency).find(Boolean),comparable=/^[A-Z]{3}$/.test(requested)?requested:firstCurrency;
  const unique=new Map();
  for(const offer of items){
    if(str(offer.itemType).toLowerCase()!=='flight'||flightCurrency(offer)!==comparable)continue;
    const price=flightAmount(offer),duration=flightDuration(offer),key=(flightKey(offer)||`offer:${str(offer.id||offer.offerId)}`)+'|'+str(offer.owner?.iataCode||carrierFor(offer,0).iataCode).toUpperCase();
    if(price===null||price<0||duration===null||duration<=0)continue;
    const previous=unique.get(key);if(!previous||price<previous.price)unique.set(key,{offer,price,duration});
  }
  const candidates=[...unique.values()];
  if(recommendation?.available!==true||!candidates.length)return ranked;
  const count=Math.max(1,Math.ceil(candidates.length*.1));
  const priceLimit=candidates.map(x=>x.price).sort((a,b)=>a-b)[count-1];
  const durationLimit=candidates.map(x=>x.duration).sort((a,b)=>a-b)[count-1];
  for(const x of candidates){const code=str(x.offer.owner?.iataCode||carrierFor(x.offer,0).iataCode).toUpperCase(),tier=tiers.get(code);if(tier&&x.price<=priceLimit&&x.duration<=durationLimit)ranked.set(str(x.offer.id||x.offer.offerId),{tier,price:x.price,duration:x.duration})}
  return ranked;
}
function matchingOutbound(offer){return !S.outboundChoice||(legKey(offer,0)===S.outboundChoice.legKey&&legFareKey(offer,0)===S.outboundChoice.fareKey)}
function flightGroups(items){
  const groups=[],byKey=new Map(),index=legIndex();
  for(const item of items){
    if(str(item.itemType).toLowerCase()!=='flight'||!arr(item.slices).length){if(!S.outboundChoice)groups.push({kind:'other',items:[item]});continue}
    if(!matchingOutbound(item)||!arr(item.slices)[index])continue;
    const key=legKey(item,index);let group=byKey.get(key);
    if(!group){group={kind:'flight',key,items:[],leg:index};byKey.set(key,group);groups.push(group)}group.items.push(item);
  }
  for(const group of groups)if(group.kind==='flight')group.items.sort((a,b)=>(flightAmount(a)??Infinity)-(flightAmount(b)??Infinity));
  return groups;
}
function groupBaseOffer(group){return (S.filters.cabin!=='any'&&arr(group.items).find(item=>legCabin(item,group.leg)===S.filters.cabin))||group.items[0]}
function groupSuggestion(group){return arr(group.items).filter(o=>S.filters.cabin==='any'||legCabin(o,group.leg)===S.filters.cabin).map(o=>S.suggestions.get(str(o.id||o.offerId))).filter(Boolean).sort((a,b)=>(TIER_RANK[b.tier]-TIER_RANK[a.tier])||(a.price-b.price)||(a.duration-b.duration))[0]||null}
function filterFlightGroups(groups){const f=S.filters;return groups.filter(g=>{if(g.kind!=='flight')return true;const slice=arr(g.items[0].slices)[g.leg],stops=legStops(slice);if(f.stops!=='any'&&(stops===null||(f.stops==='2+'?stops<2:stops!==Number(f.stops))))return false;if(f.airlines.length&&!g.items.some(item=>legAirlines(item,g.leg).some(c=>f.airlines.includes(str(c.iataCode).toUpperCase()))))return false;if(f.cabin!=='any'&&!g.items.some(item=>legCabin(item,g.leg)===f.cabin))return false;return true})}
function sortFlightGroups(groups){const mode=S.filters.sort;return groups.slice().sort((a,b)=>{if(a.kind!=='flight'||b.kind!=='flight')return 0;const aa=groupBaseOffer(a),bb=groupBaseOffer(b),ac=flightCurrency(aa),bc=flightCurrency(bb);if(mode==='suggestion'){const ar=groupSuggestion(a),br=groupSuggestion(b);if(!!ar!==!!br)return ar?-1:1;if(ar&&br){const d=(TIER_RANK[br.tier]-TIER_RANK[ar.tier])||(ar.price-br.price)||(ar.duration-br.duration);if(d)return d}}if(mode==='fastest'){const ad=durationMinutes(arr(aa.slices)[a.leg]?.duration)??Infinity,bd=durationMinutes(arr(bb.slices)[b.leg]?.duration)??Infinity;if(ad!==bd)return ad-bd}if(mode==='departure'){const at=str(arr(arr(aa.slices)[a.leg]?.segments)[0]?.departingAt),bt=str(arr(arr(bb.slices)[b.leg]?.segments)[0]?.departingAt);if(at!==bt)return at.localeCompare(bt)}if(ac!==bc)return ac.localeCompare(bc);return (flightAmount(aa)??Infinity)-(flightAmount(bb)??Infinity)})}
function renderFilters(groups){
  const flight=groups.filter(g=>g.kind==='flight'),airlines=new Map(),cabins=new Set();
  for(const g of flight)for(const item of g.items){for(const c of legAirlines(item,g.leg)){const code=str(c.iataCode).toUpperCase();if(!airlines.has(code))airlines.set(code,str(c.name||code))}cabins.add(legCabin(item,g.leg))}
  const selected=S.filters.airlines.length;
  const options=[...airlines.entries()].sort((a,b)=>a[1].localeCompare(b[1])).map(([code,name])=>`<label><input type="checkbox" name="filter-airline" value="${esc(code)}" ${S.filters.airlines.includes(code)?'checked':''}> <span>${esc(name)} (${esc(code)})</span></label>`).join('');
  const cabinOptions=[...cabins].sort((a,b)=>(CABIN_RANK[a]??99)-(CABIN_RANK[b]??99)).map(c=>`<option value="${esc(c)}" ${S.filters.cabin===c?'selected':''}>${esc(cabinLabel(c))}</option>`).join('');
  const stopOptions=[['any','Any number of stops'],['0','Nonstop'],['1','1 stop'],['2+','2+ stops']].map(([v,l])=>`<option value="${v}" ${S.filters.stops===v?'selected':''}>${l}</option>`).join('');
  const sortOptions=[['suggestion','SKANDI suggestion'],['cheapest','Price: low to high'],['fastest','Fastest'],['departure','Earliest departure']].map(([v,l])=>`<option value="${v}" ${S.filters.sort===v?'selected':''}>${l}</option>`).join('');
  return `<div class="booking-filters" aria-label="Flight filters and sorting"><label>Stops<select id="filter-stops">${stopOptions}</select></label><details class="airline-filter" ${S.airlineMenuOpen?'open':''}><summary>Airlines${selected?` (${selected})`:''}</summary><div class="airline-options">${options||'<p>No airlines available.</p>'}</div></details><label>Class<select id="filter-cabin"><option value="any">All available classes</option>${cabinOptions}</select></label><label>Sort by<select id="filter-sort">${sortOptions}</select></label></div>`;
}
function flightClock(value){const m=str(value).match(/^\d{4}-\d{2}-\d{2}T(\d{2}:\d{2})/);return m?m[1]:'—'}
function flightDate(value){const part=str(value).slice(0,10);if(!/^\d{4}-\d{2}-\d{2}$/.test(part))return 'Date unavailable';const date=new Date(part+'T12:00:00');return Number.isNaN(date.getTime())?part:date.toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric'})}
function durationMinutes(value){const m=str(value).match(/^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?$/);return m?(Number(m[1]||0)*1440+Number(m[2]||0)*60+Number(m[3]||0)):null}
function durationText(minutes){if(minutes===null||!Number.isFinite(minutes)||minutes<0)return '';const h=Math.floor(minutes/60),m=Math.round(minutes%60);return [h?`${h}h`:'',m?`${m}m`:(!h?'0m':'')].filter(Boolean).join(' ')}
function zonedInstant(value,zone){
  const raw=str(value);if(/[zZ]$|[+-]\d\d:\d\d$/.test(raw)){const t=Date.parse(raw);return Number.isFinite(t)?t:null}
  const m=raw.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?/);if(!m||!zone)return null;
  const wanted=m.slice(1).map(Number), wall=Date.UTC(wanted[0],wanted[1]-1,wanted[2],wanted[3],wanted[4],wanted[5]||0);
  try{const fmt=new Intl.DateTimeFormat('en-US',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});const parts=t=>Object.fromEntries(fmt.formatToParts(new Date(t)).filter(p=>p.type!=='literal').map(p=>[p.type,Number(p.value)]));const same=p=>p.year===wanted[0]&&p.month===wanted[1]&&p.day===wanted[2]&&p.hour===wanted[3]&&p.minute===wanted[4]&&p.second===(wanted[5]||0);let t=wall;for(let i=0;i<3;i++){const p=parts(t),actual=Date.UTC(p.year,p.month-1,p.day,p.hour,p.minute,p.second);t+=wall-actual}if(!same(parts(t))||same(parts(t-3600000))||same(parts(t+3600000)))return null;return t}catch{return null}
}
function transferText(first,second){
  const arrival=zonedInstant(first?.arrivingAt,first?.destination?.timeZone),departure=zonedInstant(second?.departingAt,second?.origin?.timeZone);
  const minutes=arrival!==null&&departure!==null?Math.round((departure-arrival)/60000):null;
  const from=endpoint(first?.destination),to=endpoint(second?.origin),location=from&&to&&from!==to?`${from} → ${to}`:(from||to||'connecting airport');
  return `${minutes!==null&&minutes>=0?durationText(minutes)+' transfer':'Transfer time unavailable'} · ${location}`;
}
function cabinFor(offer){const classes=[...new Set(arr(offer.slices).flatMap(s=>arr(s.segments)).map(s=>str(arr(s.passengers)[0]?.cabinClass).toLowerCase()).filter(Boolean))];return classes.length>1?'mixed':classes[0]||'unknown'}
function cabinLabel(value){return ({economy:'Economy',premium_economy:'Premium Economy',business:'Business',first:'First',mixed:'Mixed cabin',unknown:'Cabin not specified'})[value]||value.replace(/_/g,' ')}
function fareName(offer){const slices=arr(offer.slices),names=[...new Set(slices.map(s=>str(s.fareBrandName)).filter(Boolean))];if(names.length)return names.join(' / ');return str(arr(slices[0]?.segments)[0]?.passengers?.[0]?.cabinClassMarketingName)||'Fare details'}
function baggageSummary(offer){const passenger=arr(arr(offer.slices)[0]?.segments)[0]?.passengers?.[0],bags=arr(passenger?.baggages);if(!bags.length)return 'Baggage allowance not provided';return 'First traveler, first flight: '+bags.map(b=>`${str(b.type||'Bag').replace(/_/g,' ')}: ${b.quantity??'not specified'}${b.weight?` · ${b.weight} ${b.weightUnit||'kg'}`:''}`).join(' · ')}
function mealSummary(segment){const amenities=arr(segment?.passengers)[0]?.cabinAmenities||{},meal=amenities.meal||amenities.meals||amenities.food;if(!meal||typeof meal!=='object')return 'Meal information not provided';if(meal.available===false)return 'Traveler 1: Meal not included';if(meal.available===true&&meal.cost==='free')return 'Traveler 1: Meal included';if(meal.available===true&&['paid','chargeable'].includes(meal.cost))return 'Traveler 1: Meal available for purchase';return 'Meal inclusion not specified'}
function fareRules(offer){const c=offer.conditions||{},parts=[];for(const [key,label] of [['change_before_departure','Changes'],['refund_before_departure','Refund']]){const rule=c[key];if(rule&&typeof rule.allowed==='boolean'){let value=rule.allowed?'Allowed':'Not allowed';if(rule.allowed&&rule.penalty_amount!=null)value+=` · ${cash(rule.penalty_amount,rule.penalty_currency||offer.totalCurrency)}`;parts.push(`${label}: ${value}`)}}return parts.length?parts.join(' · '):'Fare conditions subject to airline confirmation'}
function renderSliceRow(slice,index){const segments=arr(slice.segments),first=segments[0]||{},last=segments[segments.length-1]||{},stops=Math.max(0,segments.length-1)+segments.reduce((n,s)=>n+arr(s.stops).length,0),duration=durationText(durationMinutes(slice.duration)),connections=segments.slice(0,-1).map((s,i)=>transferText(s,segments[i+1]));return `<div class="itinerary-leg"><span class="itinerary-direction">${index===0?'Outbound':'Return'}</span><div class="itinerary-time"><strong>${esc(flightClock(first.departingAt))}</strong><span>${esc(endpoint(first.origin))} · ${esc(flightDate(first.departingAt))}</span></div><div class="itinerary-duration"><span>${esc(duration||'Duration unavailable')}</span><div class="itinerary-line"></div><span>${!segments.length?'Stops unavailable':stops?`${stops} stop${stops===1?'':'s'}`:'Nonstop'}</span>${connections.map(value=>`<span>${esc(value)}</span>`).join('')}</div><div class="itinerary-time"><strong>${esc(flightClock(last.arrivingAt))}</strong><span>${esc(endpoint(last.destination))} · ${esc(flightDate(last.arrivingAt))}</span></div></div>`}
function renderFlightDetails(offer,onlyLeg=null){
  const slices=arr(offer.slices);
  const chosen=onlyLeg===null?slices.map((slice,i)=>({slice,i})):slices[onlyLeg]?[{slice:slices[onlyLeg],i:onlyLeg}]:[];
  const sections=chosen.map(({slice,i})=>`<section class="flight-detail-section"><div class="flight-detail-heading"><h4>${i===0?'Outbound flight':'Return flight'}</h4><span>${esc(durationText(durationMinutes(slice.duration))||'Duration unavailable')}</span></div><ol class="flight-detail-timeline">${arr(slice.segments).map((segment,j,segments)=>{
    const marketing=segment.marketingCarrier||{},operating=segment.operatingCarrier||{},flight=[marketing.iataCode,segment.marketingFlightNumber].filter(Boolean).join(' '),different=operating.name&&((operating.iataCode&&marketing.iataCode&&operating.iataCode!==marketing.iataCode)||(!operating.iataCode&&operating.name!==marketing.name));
    const airport=x=>str(x?.name||x?.cityName||endpoint(x));
    return `<li class="detail-flight"><div class="detail-route"><div><strong>${esc(flightClock(segment.departingAt))}</strong><span>${esc(flightDate(segment.departingAt))}</span><b>${esc(endpoint(segment.origin))}</b><small>${esc(airport(segment.origin))}${segment.originTerminal?` · Terminal ${esc(segment.originTerminal)}`:''}</small></div><div class="detail-track"><span>${esc(durationText(durationMinutes(segment.duration))||'Duration unavailable')}</span><div></div></div><div><strong>${esc(flightClock(segment.arrivingAt))}</strong><span>${esc(flightDate(segment.arrivingAt))}</span><b>${esc(endpoint(segment.destination))}</b><small>${esc(airport(segment.destination))}${segment.destinationTerminal?` · Terminal ${esc(segment.destinationTerminal)}`:''}</small></div></div><div class="detail-facts"><span><b>Flight</b> ${esc(flight||'Not provided')}</span><span><b>Airline</b> ${esc(marketing.name||'Not provided')}${different?` · Operated by ${esc(operating.name)}`:''}</span><span><b>Aircraft</b> ${esc(segment.aircraft?.name||segment.aircraft?.iataCode||'Not provided')}</span><span><b>Meals</b> ${esc(mealSummary(segment))}</span></div>${arr(segment.stops).map(stop=>`<p class="detail-stop">Stop at ${esc(endpoint(stop.airport)||'airport')} ${esc(durationText(durationMinutes(stop.duration)))}</p>`).join('')}</li>${j<segments.length-1?`<li class="detail-connection">${esc(transferText(segment,segments[j+1]))}</li>`:''}`;
  }).join('')}</ol></section>`).join('');
  return `<div class="flight-details"><div class="detail-intro"><strong>Flight details</strong><span>Shown for ${esc(fareName(offer))}</span></div>${sections}<p class="flight-emissions">${num(offer.totalEmissionsKg)!==null?`Estimated CO₂: ${esc(offer.totalEmissionsKg)} kg for all travelers on the full itinerary.`:'CO₂ estimate not provided for this offer.'}</p></div>`;
}
function legBaggageSummary(offer,index){const p=arr(arr(arr(offer.slices)[index]?.segments)[0]?.passengers)[0],bags=arr(p?.baggages);if(!bags.length)return 'Baggage allowance not provided';return 'First traveler, first flight: '+bags.map(b=>`${str(b.type||'Bag').replace(/_/g,' ')}: ${b.quantity??'not specified'}${b.weight?` · ${b.weight} ${b.weightUnit||'kg'}`:''}`).join(' · ')}
function renderFlightGroup(group,index){
  const offer=groupBaseOffer(group),leg=group.leg,slice=arr(offer.slices)[leg]||{},carrier=carrierFor(offer,leg),logo=url(carrier.logoSymbolUrl||carrier.logoLockupUrl),name=carrier.name||offer.owner?.name||carrier.iataCode||'Airline';
  const open=S.openFlight===group.key,details=S.openDetails===group.key,cabins=[...new Set(group.items.map(item=>legCabin(item,leg)))].sort((a,b)=>(CABIN_RANK[a]??99)-(CABIN_RANK[b]??99));
  const requested=S.filters.cabin!=='any'?S.filters.cabin:str(S.search?.cabinClass||S.search?.travelClass||'economy').toLowerCase().replace(/\s+/g,'_');
  const selected=cabins.includes(S.selectedCabins[group.key])?S.selectedCabins[group.key]:cabins.includes(requested)?requested:cabins[0];
  const fares=group.items.filter(item=>legCabin(item,leg)===selected),byFare=new Map();
  for(const item of fares){const key=legFareKey(item,leg);if(!byFare.has(key))byFare.set(key,item)}
  const baseId=str(offer.id||offer.offerId),upsell=S.upsells[baseId]||{},detailOffer=open?(fares[0]||offer):offer,suggestion=groupSuggestion(group);
  const priceText=hasReturn()?'Round-trip total for all travelers':'Total for all travelers';
  const cabinTabs=cabins.map(c=>{const amount=Math.min(...group.items.filter(item=>legCabin(item,leg)===c).map(item=>flightAmount(item)??Infinity));return `<button type="button" data-action="choose-cabin" data-group="${index}" data-cabin="${esc(c)}" aria-pressed="${c===selected}"><strong>${esc(cabinLabel(c))}</strong>${Number.isFinite(amount)?`<span>from ${cash(amount,flightCurrency(offer))}</span>`:''}</button>`}).join('');
  const options=[...byFare.values()].map(f=>`<article class="fare-option"><div class="fare-card-main"><strong>${esc(legFareName(f,leg))}</strong><ul><li>${esc(legBaggageSummary(f,leg))}</li><li>${esc(fareRules(f))}</li>${num(f.totalEmissionsKg)!==null?`<li>Estimated CO₂: ${esc(f.totalEmissionsKg)} kg for all travelers</li>`:''}</ul></div><div class="fare-price"><strong>${cash(f.price?.amount??f.totalAmount,f.price?.currency||f.totalCurrency||currency())}</strong><small>${esc(priceText)}</small><button type="button" class="btn" data-action="choose-flight-ticket" data-group="${index}" data-id="${esc(f.id||f.offerId)}">Choose ticket</button></div></article>`).join('');
  return `<article class="flight-offer-block flight-result">${suggestion?`<div class="suggestion-label">SKANDI suggestion · ${esc(TIER_LABEL[suggestion.tier]||'')}</div>`:''}<div class="flight-result-main"><div class="flight-airline">${logo?`<img src="${esc(logo)}" alt="">`:`<span class="flight-airline-fallback">${esc(carrier.iataCode||'✈')}</span>`}<span>${esc(name)}</span></div><div class="flight-legs">${renderSliceRow(slice,leg)}</div><div class="flight-result-actions"><span class="flight-from">From</span><strong>${cash(offer.price?.amount??offer.totalAmount,offer.price?.currency||offer.totalCurrency||currency())}</strong><small>${esc(priceText)}</small><button type="button" class="btn" data-action="flight-classes" data-group="${index}" aria-expanded="${open}">${open?'Close options':'Select Flights'}</button><button type="button" class="flight-info-button" data-action="flight-details" data-group="${index}" aria-expanded="${details}">${details?'Hide details':'Flight details'}</button></div></div>${details?renderFlightDetails(detailOffer,leg):''}${open?`<div class="flight-fares"><div class="fare-heading"><h3>Choose your class and ticket</h3><p>${hasReturn()&&leg===0?'Prices are for the complete round trip. Return options depend on the ticket selected.':'Prices shown are for all travelers.'}</p></div><div class="flight-cabin-tabs" role="group" aria-label="Travel class">${cabinTabs}</div>${upsell.status==='loading'?'<p class="fare-note">Checking other available classes and tickets…</p>':upsell.error?`<p class="fare-error">${esc(upsell.error)} <button type="button" data-action="retry-upsell" data-group="${index}">Try again</button></p>`:upsell.available===false?'<p class="fare-note">No additional tickets were returned for this flight.</p>':''}<h4 class="ticket-heading">Ticket type</h4><div class="fare-options">${options}</div></div>`:''}</article>`;
}
function renderOffer(){const c=S.cart;if(!c){
  const items=S.offers,hasSearch=!!S.search,unavailable=S.searchFailed||S.searchErrors.length>0;
  const budgetActive = S.search?.tripType === 'package' && S.search?.maxTripTotal && S.search.budgetCurrency === S.search.currency;
  const budgetLabel = budgetActive ? cash(S.search.maxTripTotal,S.search.budgetCurrency) : '';
  const empty=S.searchLoading?'Searching live availability…':!hasSearch?'Start a new travel search on Home.':unavailable?'We could not load availability. Please try again or change your search.':budgetActive&&S.budgetLimited?'No comparable offers fit your budget for these dates.':'No live offers are available for these search criteria. Change your search and try again.';
  const controls=hasSearch?action('back-home','refresh-results','Change search','Refresh availability'):'<div class="actions"><button type="button" class="btn secondary" data-action="back-home">← Go to Home</button></div>';
  const dateLabel = value => {
    const date = new Date(value+'T00:00:00Z');
    return Number.isFinite(date.valueOf()) ? date.toLocaleDateString(document.documentElement.lang||'en',{month:'short',day:'numeric',timeZone:'UTC'}) : '';
  };
  const alternatives = !items.length && !S.searchLoading && !unavailable ? arr(S.searchDateOptions) : [];
  const recovery = alternatives.length ? `<div class="actions booking-date-alternatives">${alternatives.map(option=>`<button type="button" class="btn secondary" data-action="try-dates" data-days="${esc(option.days)}">Try ${esc([dateLabel(option.from),dateLabel(option.to)].filter(Boolean).join(' – '))}</button>`).join('')}</div>` : '';
  const budgetControl = budgetActive ? `<div class="booking-budget-filter"><span>Max trip total ${esc(budgetLabel)}</span><button type="button" class="planner-change" data-action="clear-budget" ${S.searchLoading?'disabled':''}>Remove budget</button></div>` : '';
  const allGroups=flightGroups(items),groups=sortFlightGroups(filterFlightGroups(allGroups));S.flightGroups=groups;
  const flights=allGroups.some(g=>g.kind==='flight'),hasFilters=S.filters.stops!=='any'||S.filters.airlines.length||S.filters.cabin!=='any';
  const title=S.outboundChoice?'Choose your return flight':hasReturn()?'Choose your outbound flight':'Choose your flight';
  const noSuggestion=flights&&S.filters.sort==='suggestion'&&!allGroups.some(g=>g.kind==='flight'&&groupSuggestion(g));
  const hint=noSuggestion?(S.recommendation?.available===false?'SKANDI suggestions are temporarily unavailable. Other flights are shown by price.':'No flight meets the SKANDI suggestion criteria for this search. Other flights are shown by price.'):' ';
  const result=groups.length?groups.map((group,index)=>group.kind==='flight'?renderFlightGroup(group,index):offerTile(group.items[0],index)).join(''):`<div class="empty">${esc(hasFilters&&items.length?'No flights match these filters.':empty)}${hasFilters?' <button type="button" class="planner-change" data-action="clear-flight-filters">Clear filters</button>':''}</div>`;
  el('root-offer').innerHTML=`<div class="offer-workspace results-workspace"><section><div class="search-filter-bar"><strong>${esc([S.search?.origin||S.search?.from,S.search?.destination||S.search?.to].filter(Boolean).join(' → ')||'Travel search')}</strong><span aria-live="polite">${S.searchLoading?'Searching…':`${esc(groups.length)} results`}</span></div>${budgetControl}${flights?`<div class="flight-results-heading"><div><h2 tabindex="-1" id="flight-stage-heading">${esc(title)}</h2><p>${S.outboundChoice?'Showing return flights compatible with your selected outbound ticket.':hasReturn()?'Select an outbound ticket to see compatible return flights.':'Choose a flight, then compare available tickets.'}</p></div>${S.outboundChoice?'<button type="button" class="planner-change" data-action="change-outbound">Change outbound</button>':''}</div>${renderFilters(allGroups)}${noSuggestion?`<p class="recommendation-note">${esc(hint)}</p>`:''}`:''}${result}${recovery}${controls}</section>${cartPanel()}</div>`;
  status(unavailable?(items.length?'Some availability could not be loaded. You can select an available offer or try again.':'Availability could not be loaded. Please try again.'):(items.length?'':(hasSearch&&!S.searchLoading&&!budgetActive?'No provider offers returned.':'')),unavailable?'warn':(items.length?'':'warn'));return}const selected=c.selectedOffer||{};const p=c.hotel?.quote||c.stayQuote||{};el('root-offer').innerHTML=`<div class="offer-workspace"><section>${card('Review your selected trip',`<div class="summary-card"><h3>${esc(selected.routeSummary||selected.title||summary()||c.productType||'Selected travel')}</h3><div class="meta-list"><div class="meta-row"><span>Fare / rate</span><strong>${esc(selected.fareBrandName||selected.cabinClassMarketingName||'Provider offer')}</strong></div><div class="meta-row"><span>Travel dates</span><strong>${esc(travelDate())}</strong></div>${p?.id?`<div class="meta-row"><span>Hotel quote</span><strong>${esc(p.accommodation?.name||p.room?.name||p.id)}</strong></div>`:''}${!isNoFlight()?`<div class="meta-row"><span>Fare conditions</span><strong>${esc(fareRules(selected))}</strong></div>`:''}</div></div><label class="checkline"><input id="offerTerms" type="checkbox"><span>I accept the fare or rate conditions above and the <a href="https://www.skanditravels.com/about/legal" target="_blank" rel="noopener noreferrer">SKANDI booking terms</a>.</span></label>${action(S.canBackToResults?'back-to-results':'back-home','offer-accepted',S.canBackToResults?'Other offers':'Home','Continue to extras')}`)}</section>${cartPanel()}</div>`;status('')}
function renderExtras(){const items=S.extras;const saved=S.selectedExtras;el('root-extras').innerHTML=`<div class="offer-workspace"><section>${card(isHotelOnly()?'Trip extras':'Optional flight extras',`<div class="extras-list">${items.length?items.map(x=>{const id=str(x.serviceId||x.id),q=saved.get(id)||0;const limit=Math.max(1,Math.min(20,Number(x.maximumQuantity||1)));return `<div class="option-card ${q?'selected':''}"><input type="checkbox" data-extra="${esc(id)}" ${q?'checked':''}><div><h3>${esc(x.title||'Baggage')}</h3><p>${esc(x.description||'')}</p></div><div><div class="option-price">${price(x.price)}</div><select class="qty" data-qty="${esc(id)}" ${q?'':'disabled'}>${Array.from({length:limit},(_,i)=>`<option value="${i+1}" ${q===i+1?'selected':''}>× ${i+1}</option>`).join('')}</select></div></div>`}).join(''):'<div class="empty">There are no additional services available for this booking.</div>'}</div>${action('nav-offer','extras-save','Offer','Continue')}`)}</section>${cartPanel()}</div>`;status('')}
function renderHotels(){const c=S.cart,quote=c?.hotel?.quote||c?.stayQuote,accom=quote?.accommodation||{};const details=quote?`<article class="hotel-card selected-hotel" style="display:block"><div class="hotel-main"><h3>${esc(accom.name||quote.hotelName||quote.room?.name||'Included accommodation')}</h3><p class="hotel-desc">${esc([accom.address?.line1,accom.address?.city].filter(Boolean).join(', '))}</p><div class="meta-list"><div class="meta-row"><span>Room or quote</span><strong>${esc(quote.room?.name||quote.id)}</strong></div><div class="meta-row"><span>Stay dates</span><strong>${esc(travelDate())}</strong></div><div class="meta-row"><span>Quoted total</span><strong>${cash(quote.totalAmount,quote.totalCurrency||currency())}</strong></div></div></div></article>`:'<div class="empty">No hotel is included in this booking.</div>';el('root-hotels').innerHTML=`<div class="offer-workspace"><section>${card(quote?'Hotel selected in your live package':'Hotel options',details+action('nav-extras','hotel-continue','Extras','Continue to transfer'))}</section>${cartPanel()}</div>`;status('');el('hotelTitle').textContent=quote?'Your included hotel':'Hotel options';el('hotelDesc').textContent=quote?'The room and price shown are from your selected provider quote. Room changes require a new package offer.':'No hotel is included in this booking.'}
function renderTransfer(){const xs=S.transfers;el('root-transfer').innerHTML=`<div class="offer-workspace"><section>${card('Arrival transfer options',`${xs.length?xs.map(x=>{const id=str(x.id);return `<label class="option-card"><input type="radio" name="transfer" value="${esc(id)}" ${S.selectedTransfer===id?'checked':''}><div><h3>${esc(x.title||x.name||'Transfer')}</h3><p>${esc(x.description||'')}</p></div><div class="option-price">${price(x.price||x.amount)}</div></label>`}).join(''):'<div class="empty">There are no live transfer services for this booking.</div>'}${action((isPackage()||isHotelOnly())?'nav-hotels':'nav-extras','transfer-continue','Back',xs.length?'Continue':'Continue without transfer',xs.length?'<button type="button" class="btn secondary" data-action="transfer-skip">Skip transfer</button>':'')}`)}</section>${cartPanel()}</div>`;status('')}
function renderUpsell(){el('root-upsell').innerHTML=`<div class="offer-workspace"><section>${card('Destination experiences & protection',`<div class="empty">No experiences are available for this trip right now.</div>${action('nav-transfer','upsell-continue','Transfer','Continue to travelers')}`)}</section>${cartPanel()}</div>`;status('')}
function travelerCount(){const o=S.cart?.selectedOffer||{};const n=arr(o.passengers).length||Number(S.cart?.travelerCount)||Number(S.cart?.search?.passengers?.length)||Number(S.search?.adults)||1;return Math.min(12,Math.max(1,n))}
function savedTravelerPicker(index){
  const saved=arr(S.savedTravelers);
  if(!saved.length)return "";
  return `<div class="field">
    <label for="saved-traveler-${index}">Use a saved traveler</label>
    <select id="saved-traveler-${index}" data-saved-traveler="${index}" aria-describedby="saved-traveler-help-${index}">
      <option value="">Choose a traveler</option>
      ${saved.map(person=>`<option value="${esc(person.id)}">${esc([person.firstName,person.middleName,person.lastName].filter(Boolean).join(" "))}</option>`).join("")}
    </select>
    <p id="saved-traveler-help-${index}">Selecting a traveler replaces the details below. Review them against the traveler’s ID before continuing.</p>
  </div>`;
}

function applySavedTraveler(select){
  const saved=arr(S.savedTravelers).find(person=>person.id===select.value);
  const traveler=S.travelers[Number(select.dataset.savedTraveler)];
  if(!saved||!traveler)return;
  const gender={m:"m",male:"m",f:"f",female:"f"}[saved.gender]||"";
  const fields={
    givenName:[saved.firstName,saved.middleName].filter(Boolean).join(" "),
    familyName:saved.lastName, bornOn:saved.birthDate||"", gender,
    title:"",nationality:"",documentNumber:"",documentCountry:"",documentExpiry:""
  };
  Object.assign(traveler,fields);
  for(const control of select.closest(".traveler-card").querySelectorAll("[data-field]")){
    if(Object.hasOwn(fields,control.dataset.field))control.value=fields[control.dataset.field];
  }
  select.value="";
}

function renderApis(){const c=S.cart||{};const hotelOnly=isHotelOnly();const numTrav=hotelOnly?Math.max(1,Number(c.travelerCount)||Number(c.search?.adults)||1):travelerCount();while(S.travelers.length<numTrav)S.travelers.push({});if(S.travelers.length>numTrav)S.travelers.length=numTrav;const p=arr(c.selectedOffer?.passengers);const fields=S.travelers.map((t,i)=>`<article class="traveler-card"><div class="panel-head"><h2>${hotelOnly?'Guest':'Traveler'} ${i+1}</h2></div><div class="panel-body">${savedTravelerPicker(i)}<div class="grid-3"><div class="field"><label for="pax-${i}-title">Title</label><select id="pax-${i}-title" data-pax="${i}" data-field="title"><option value="">Choose</option>${['mr','ms','mrs','miss','dr'].map(v=>`<option ${t.title===v?'selected':''} value="${v}">${v.toUpperCase()}</option>`).join('')}</select></div><div class="field"><label for="pax-${i}-givenName">Given name</label><input id="pax-${i}-givenName" autocomplete="given-name" data-pax="${i}" data-field="givenName" value="${esc(t.givenName||'')}"></div><div class="field"><label for="pax-${i}-familyName">Family name</label><input id="pax-${i}-familyName" autocomplete="family-name" data-pax="${i}" data-field="familyName" value="${esc(t.familyName||'')}"></div>${hotelOnly?'':`<div class="field"><label for="pax-${i}-bornOn">Date of birth</label><input id="pax-${i}-bornOn" type="date" data-pax="${i}" data-field="bornOn" max="${new Date().toISOString().slice(0,10)}" value="${esc(t.bornOn||'')}"></div><div class="field"><label for="pax-${i}-gender">Gender (required by supplier)</label><select id="pax-${i}-gender" data-pax="${i}" data-field="gender"><option value="">Select</option><option value="m" ${t.gender==='m'?'selected':''}>Male</option><option value="f" ${t.gender==='f'?'selected':''}>Female</option></select></div><div class="field"><label for="pax-${i}-nationality">Nationality (2-letter code)</label><input id="pax-${i}-nationality" data-pax="${i}" data-field="nationality" maxlength="2" value="${esc(t.nationality||'')}"></div><div class="field"><label for="pax-${i}-documentNumber">Passport number</label><input id="pax-${i}-documentNumber" autocomplete="off" data-pax="${i}" data-field="documentNumber" value="${esc(t.documentNumber||'')}"></div><div class="field"><label for="pax-${i}-documentCountry">Passport issuing country (2-letter code)</label><input id="pax-${i}-documentCountry" data-pax="${i}" data-field="documentCountry" maxlength="2" value="${esc(t.documentCountry||'')}"></div><div class="field"><label for="pax-${i}-documentExpiry">Passport expiry date</label><input id="pax-${i}-documentExpiry" type="date" data-pax="${i}" data-field="documentExpiry" value="${esc(t.documentExpiry||'')}"></div>`}</div></div></article>`).join('');el('root-apis').innerHTML=`<div class="offer-workspace"><section>${S.rules?.summary?`<div class="rules-box">${esc(S.rules.summary)}</div>`:''}${S.savedTravelersUnavailable?'<p class="rules-box">Saved travelers are temporarily unavailable. You can enter passenger details below.</p>':""}<div class="traveler-stack">${fields}</div>${card('Booking contact',`<div class="grid-2"><div class="field"><label for="contactEmail">Email address</label><input type="email" id="contactEmail" autocomplete="email" value="${esc(S.contact.email||'')}"></div><div class="field"><label for="contactPhone">Phone number (+international format)</label><input type="tel" id="contactPhone" autocomplete="tel" value="${esc(S.contact.phoneNumber||'')}"></div></div>${action('nav-transfer','apis-save','Back','Continue to seats')}`)}</section>${cartPanel()}</div>`;status('')}
function seatServices(map){return arr(map?.seats).flatMap(seat=>arr(seat.availableServices).map(s=>({...s,designator:seat.designator,segmentId:s.segmentId||map.segmentId||map.id,cabinName:seat.cabinName}))).filter(x=>x.id||x.serviceId)}
function renderSeats(){if(isNoFlight()||S.seatMaps.length===0){el('root-seats').innerHTML=`<div class="offer-workspace"><section>${card('Seat selection',`<div class="empty">${esc(isNoFlight()?'Seats are not applicable to your hotel booking.':'Online seat selection is not selectable for this flight. Seats will be provided when Check-In opens. ')}</div>${action('nav-apis','seats-skip','Travelers','Continue without seats')}`)}</section>${cartPanel()}</div>`;status('');return}const m=S.seatMaps[S.activeSeatMap]||S.seatMaps[0];const travelers=S.seatTravelers;const t=travelers[S.activeSeatTraveler];const services=seatServices(m).filter(s=>!s.passengerId||str(s.passengerId)===str(t?.id||t?.travelerId));const rows=new Map();for(const s of services){let row=(str(s.designator).match(/^\d+/)||['Other'])[0];if(!rows.has(row))rows.set(row,[]);rows.get(row).push(s)}const selected=new Set(Object.values(S.seatSelections).map(x=>str(x.segmentId)+':'+str(x.designator)));el('root-seats').innerHTML=`<div class="offer-workspace"><section>${card('Choose your seats',`<div class="seat-layout"><div class="selector"><div class="kicker">Flight segment</div>${S.seatMaps.map((x,i)=>`<button data-action="seat-map" data-index="${i}" class="${i===S.activeSeatMap?'active':''}">${esc(x.segmentId||x.id||'Segment '+(i+1))}</button>`).join('')}<div class="kicker" style="margin-top:12px">Traveler</div>${travelers.map((x,i)=>`<button data-action="seat-traveler" data-index="${i}" class="${i===S.activeSeatTraveler?'active':''}">${esc(x.label||[x.firstName,x.lastName].filter(Boolean).join(' ')||'Traveler '+(i+1))}</button>`).join('')}</div><div><div class="legend"><span>White: Available</span><span>Navy: Selected</span><span>Gray: Unavailable</span></div><div class="seat-map">${[...rows.entries()].map(([r,ss])=>`<div class="seat-row"><span class="row-num">${esc(r)}</span>${ss.map(s=>{const id=str(s.serviceId||s.id),key=`${str(t?.id||t?.travelerId)}:${str(s.segmentId)}`;const chosen=S.seatSelections[key]?.serviceId===id;const occupied=selected.has(str(s.segmentId)+':'+str(s.designator))&&!chosen;const price=s.totalAmount??s.price?.amount;return `<button class="seat ${chosen?'selected':''}" type="button" data-action="seat-choose" data-id="${esc(id)}" data-segment="${esc(s.segmentId||'')}" ${occupied?'disabled':''} title="${esc(s.designator)}">${esc(s.designator)}<span class="seat-fee">${price!==undefined?cash(price,s.totalCurrency||s.price?.currency||currency()):''}</span></button>`}).join('')}</div>`).join('')||'<div class="empty">No available seats for this segment.</div>'}</div></div></div>${action('nav-apis','seats-save','Travelers','Save seat selections','<button type="button" class="btn secondary" data-action="seats-skip">Skip seats</button>')}`)}</section>${cartPanel()}</div>`;status('')}
function destroyStripe(){try{S.paymentElement?.unmount()}catch{}S.paymentElement=null;S.stripe=null;S.elements=null}
function renderPayment(){const p=S.payment?.payment||S.payment||{},c=S.payment?.cart||S.cart||{};if(!p.clientSecret||!p.publishableKey||!p.paymentIntentId||!window.Stripe){el('root-payment').innerHTML=card('Secure checkout','<div class="empty">Secure payment is unavailable or still initializing. Do not submit another payment until the current booking status has been checked.</div>'+action('','payment-status','Back','Check booking status'));status('Payment could not be loaded. Please check the status before trying again.','warn');return}if(S.paymentIntentMounted===p.paymentIntentId&&S.paymentElement)return;destroyStripe();S.paymentIntentMounted=p.paymentIntentId;el('root-payment').innerHTML=`<div class="payment-grid">${card('Secure payment',`<p>Amount to authorize: <strong>${cash(p.amount,p.currency||c.currency||currency())}</strong></p><div id="payment-element" style="min-height:110px;margin-top:18px"></div><label class="checkline"><input type="checkbox" id="payTerms"><span>I accept the fare conditions and <a href="https://www.skanditravels.com/about/legal" target="_blank" rel="noopener noreferrer">SKANDI booking and privacy terms</a>.</span></label><div class="secure-note"><span class="secure-dot"></span>${p.walletUnavailable?"Saved cards are temporarily unavailable. Enter a card to continue.":"Payment details are handled by the secure payment processor."}</div>${action('','payment-submit','Back','Authorize payment','<button type="button" class="btn secondary" data-action="payment-status">Check booking status</button>')}`)}${cartPanel()}</div>`;try{S.stripe=window.Stripe(p.publishableKey);S.elements=S.stripe.elements({clientSecret:p.clientSecret,...(p.customerSessionClientSecret?{customerSessionClientSecret:p.customerSessionClientSecret}:{}),appearance:{theme:'stripe',variables:{colorPrimary:'#022e64',borderRadius:'10px'}}});S.paymentElement=S.elements.create('payment',{layout:'tabs'});S.paymentElement.mount('#payment-element');S.paymentElement.on('loaderror',()=>fail('The secure payment form could not be loaded.'))}catch{fail('Secure payment could not be initialized.');return}status('')}
function renderConfirmation(){const v=S.confirmation||{},conf=v.confirmation||v;const segments=arr(conf.segments);el('root-confirmation').innerHTML=card(conf.status==='Confirmed'?'Booking confirmed':'Booking status',`<div class="confirmed-banner"><div><strong>${esc(conf.title||'Confirmed booking')}</strong><p>${esc(conf.summary||'')}</p></div><div class="ref">${esc(conf.bookingReference||'')}</div></div><div class="meta-list"><div class="meta-row"><span>SKANDI reference</span><strong>${esc(conf.bookingReference||'Not provided')}</strong></div><div class="meta-row"><span>Airline reference</span><strong>${esc(conf.pnrLocator||'Not provided')}</strong></div><div class="meta-row"><span>Status</span><strong>${esc(conf.status||'Not confirmed')}</strong></div></div>${segments.length?`<div class="route-list" style="margin-top:16px">${segments.map(s=>`<div class="route-item"><div class="route-code">${esc([s.marketingCarrier?.iataCode,s.flightNumber].filter(Boolean).join(' ')||'Flight')}</div><div class="route-main">${esc(endpoint(s.origin))} → ${esc(endpoint(s.destination))}${s.operatingCarrier?.name&&s.operatingCarrier?.name!==s.marketingCarrier?.name?`<small class="route-operator">Operated by ${esc(s.operatingCarrier.name)}</small>`:''}</div><div class="route-side">${esc(flightDate(s.departingAt))} ${esc(flightClock(s.departingAt))}<br>${esc(flightDate(s.arrivingAt))} ${esc(flightClock(s.arrivingAt))}</div></div>`).join('')}</div>`:''}${action('back-home','open-documents','Home','Travel documents')}`);status('')}
function renderDocuments(){const payload=S.documents||{},d=payload.documents||{},conf=d.confirmation||S.confirmation?.confirmation||S.confirmation||{},ticket=d.eTickets||{};const docs=arr(ticket.documents);const slices=arr(d.itinerary?.slices);el('root-documents').innerHTML=`<div class="doc-stack" style="border-top:20px solid #022e64">${d.controlled?.url?`<a href="${esc(d.controlled.url)}" target="_blank" rel="noopener noreferrer">${esc(({sv:"Bokningsbekräftelse",no:"Bestillingsbekreftelse",da:"Bookingbekræftelse",fi:"Varausvahvistus"})[d.controlled.language]||"Booking confirmation")} · v${esc(d.controlled.version)}</a>`:""}${card('Booking confirmation',`<div class="meta-row"><span>Booking reference</span><strong>${esc(conf.bookingReference||'Not available')}</strong></div><div class="meta-row"><span>Status</span><strong>${esc(conf.status||'Not issued')}</strong></div>`)}${card('Airline documents',docs.length?docs.map(x=>`<div class="ticket"><span>${esc(x.type||'Airline document')}</span><strong>${esc(x.ticketNumber||'Identifier not provided')}</strong></div>`).join(''):`<div class="empty">${esc(ticket.note||'No airline ticket documents were returned by the supplier.')}</div>`)}${slices.length?card('Itinerary',slices.map(x=>`<div class="ticket">${esc(x.origin?.iataCode||'')} → ${esc(x.destination?.iataCode||'')}</div>`).join('')):''}${action('nav-confirmation','print-documents','Confirmation','Print / Download PDF')}</div>`;status('')}
function render(){if(S.step==='offer')renderOffer();else if(S.step==='extras')renderExtras();else if(S.step==='hotels')renderHotels();else if(S.step==='transfer')renderTransfer();else if(S.step==='upsell')renderUpsell();else if(S.step==='apis')renderApis();else if(S.step==='seats')renderSeats();else if(S.step==='payment')renderPayment();else if(S.step==='confirmation')renderConfirmation();else if(S.step==='documents')renderDocuments()}
function handleHost(m){if(!m||m.source!==PARENT)return;const p=m.payload||{};if(m.type==='BOOKING_HOST_READY'){S.initializing=false;if(!S.handshakeSeen){S.handshakeSeen=true;message('BOOKING_OFFER_READY')}return}if(m.type==='BOOKING_STEP_ACTIVE'){busy(false);if(m.payload?.cart)S.cart=m.payload.cart;setStep(p.step||'offer');return}if(m.type==='BOOKING_SEARCH_LOADING'){S.searchDateOptions=[];S.offers=[];S.outboundChoice=null;S.filters={stops:'any',airlines:[],cabin:'any',sort:'suggestion'};S.airlineMenuOpen=false;S.suggestions=new Map();S.recommendation=null;S.search=p.search||S.search;S.searchLoading=true;S.searchFailed=false;S.searchErrors=[];setStep('offer');status('Searching live availability…');return}if(m.type==='BOOKING_SEARCH_RESULTS'){S.searchDateOptions=arr(p.dateOptions);S.budgetLimited=p.budgetLimited===true;busy(false);S.offers=arr(p.items);S.search=p.search||S.search;S.recommendation=p.recommendation||{available:false,airlines:[]};S.suggestions=buildRecommendations(S.offers,S.recommendation);S.searchErrors=arr(p.errors);S.searchLoading=false;S.searchFailed=false;S.canBackToResults=true;S.cart=null;setStep('offer');return}if(m.type==='BOOKING_CART_LOADED'){busy(false);S.cart=p.cart||null;S.search=S.cart?.search||S.search;setStep('offer');return}if(m.type==='BOOKING_EXTRAS_LOADED'){busy(false);S.cart=p.cart||S.cart;S.extras=arr(p.items);S.selectedExtras=new Map(arr(p.selectedExtras).map(x=>[str(x.id||x.serviceId),Number(x.quantity)||1]));setStep('extras');return}if(m.type==='SIGNATURE_TRANSFER_OPTIONS'){busy(false);S.cart=p.cart||S.cart;S.transfers=arr(p.options);setStep('transfer');return}if(m.type==='APIS_CART_RULES_LOADED'){busy(false);S.cart=p.cart||S.cart;S.rules=p.rules||null;S.savedTravelers=arr(p.savedTravelers);S.savedTravelersUnavailable=p.savedTravelersUnavailable===true;const all=arr(S.cart?.travelers);if(all.length)S.travelers=all.map(x=>({...x}));if(S.cart?.contact)S.contact={...S.cart.contact};setStep('apis');return}if(m.type==='APIS_REQUIREMENTS_RESULT'){S.rules=p.rules||S.rules;renderApis();return}if(m.type==='SEATMAP_LOADED'){busy(false);S.seatMaps=arr(p.seatMaps);S.seatTravelers=arr(p.travelers);S.seatSelections=p.existingSelections||{};S.activeSeatMap=0;S.activeSeatTraveler=0;setStep('seats');return}if(m.type==='PAYMENT_SESSION_LOADED'){busy(false);S.paymentSubmitted=false;S.payment=p;S.cart=p.cart||S.cart;S.paymentIntentMounted=null;setStep('payment');return}if(m.type==='PAYMENT_PROGRESS'){busy(true);status(m.message||'Verifying the payment and supplier booking…','warn','payment');return}if(m.type==='CONFIRMATION_LOADED'){busy(false);S.confirmation=p.confirmation||p;setStep('confirmation');return}if(m.type==='BOOKING_DOCUMENTS_LOADED'){busy(false);S.documents=p;setStep('documents');return}if(m.type==='BOOKING_ERROR'){if(S.step==='offer'&&!S.cart){if(S.searchLoading){S.searchFailed=true;S.searchLoading=false;S.offers=[]}renderOffer()}fail(m.message||p.message||'Booking request unsuccessful.');if(p.canSearchAgain===true)showSearchAgain();return}}
window.addEventListener('message',ev=>{if(ev.source!==window.parent)return;handleHost(ev.data)});
window.addEventListener('message',ev=>{
  const message=ev.data;if(ev.source!==window.parent||message?.source!==PARENT)return;
  if(message.type==='BOOKING_SEARCH_LOADING'){S.openFlight='';S.openDetails='';S.selectedCabins={};S.upsells={};return}
  if(message.type!=='BOOKING_UPSELL_RESULT')return;
  const p=message.payload||{},id=str(p.offerId);if(!id||!S.upsells[id])return;
  const known=new Set(S.offers.map(x=>str(x.id||x.offerId)));
  for(const item of arr(p.items)){const nextId=str(item.id||item.offerId);if(nextId&&!known.has(nextId)){S.offers.push(item);known.add(nextId)}}
  S.upsells[id]=p.error?{status:'error',error:'Other fares could not be loaded.'}:{status:'complete',available:p.available!==false};
  if(S.step==='offer'&&!S.cart)renderOffer();
});
document.addEventListener('click',event=>{
  const button=event.target.closest('button[data-action]');if(!button||S.awaiting||S.step!=='offer'||S.cart)return;
  const action=button.dataset.action;if(!['flight-classes','flight-details','choose-cabin','retry-upsell','package-details','choose-flight-ticket','change-outbound','clear-flight-filters'].includes(action))return;
  if(action==='change-outbound'){S.outboundChoice=null;S.openFlight='';S.openDetails='';S.filters.stops='any';S.filters.airlines=[];S.filters.cabin='any';S.airlineMenuOpen=false;renderOffer();el('flight-stage-heading')?.focus({preventScroll:true});return}
  if(action==='clear-flight-filters'){S.filters.stops='any';S.filters.airlines=[];S.filters.cabin='any';S.airlineMenuOpen=false;renderOffer();return}
  const group=arr(S.flightGroups)[Number(button.dataset.group)];if(!group)return;
  if(action==='package-details'){
    const key=`package:${str(group.items[0]?.id||group.items[0]?.offerId)}`;S.openDetails=S.openDetails===key?'':key;renderOffer();return;
  }
  if(group.kind!=='flight')return;
  if(action==='choose-flight-ticket'){
    const selected=group.items.find(item=>str(item.id||item.offerId)===str(button.dataset.id));if(!selected)return;
    if(group.leg===0&&hasReturn()){
      if(!arr(selected.slices)[1])return;
      S.outboundChoice={offerId:str(selected.id||selected.offerId),legKey:legKey(selected,0),fareKey:legFareKey(selected,0)};
      S.openFlight='';S.openDetails='';S.filters.stops='any';S.filters.airlines=[];S.filters.cabin='any';S.airlineMenuOpen=false;
      renderOffer();el('flight-stage-heading')?.focus({preventScroll:true});return;
    }
    return hostNext('BOOKING_SEARCH_SELECT',{offerId:str(selected.id||selected.offerId)});
  }
  const base=groupBaseOffer(group),id=str(base?.id||base?.offerId);
  if(action==='flight-details')S.openDetails=S.openDetails===group.key?'':group.key;
  if(action==='choose-cabin')S.selectedCabins[group.key]=str(button.dataset.cabin);
  if(action==='flight-classes')S.openFlight=S.openFlight===group.key?'':group.key;
  if((action==='flight-classes'&&S.openFlight===group.key&&!S.upsells[id])||action==='retry-upsell'){
    const request={status:'loading'};S.upsells[id]=request;message('BOOKING_UPSELL_REQUEST',{offerId:id});
    window.setTimeout(()=>{if(S.upsells[id]===request){S.upsells[id]={status:'error',error:'Other fares could not be loaded.'};if(S.step==='offer'&&!S.cart)renderOffer()}},60000);
  }
  renderOffer();
  [...document.querySelectorAll('button[data-action]')].find(next=>next.dataset.action===action&&next.dataset.group===button.dataset.group&&(action!=='choose-cabin'||next.dataset.cabin===button.dataset.cabin))?.focus({preventScroll:true});
});
function postStep(step){message('BOOKING_NAVIGATE',{path:'/booking/'+encodeURIComponent(step)})}
async function submitPayment(){if(S.paymentBusy||S.paymentSubmitted)return;const p=S.payment?.payment||{};if(!el('payTerms')?.checked){status('Accept the applicable payment and booking terms first.','warn');return}if(!p.paymentIntentId||!S.stripe||!S.elements){status('No secure payment session is available.','error');return}S.paymentBusy=true;busy(true);try{let intent=null;if(['requires_capture','succeeded'].includes(p.status)){intent={id:p.paymentIntentId,status:p.status}}else{const r=await S.stripe.confirmPayment({elements:S.elements,redirect:'if_required',confirmParams:{return_url:'https://www.skanditravels.com/booking?step=payment&cartId='+encodeURIComponent(S.cart?.cartId||'')}});if(r.error){status(r.error.message||'Payment could not be authorized.','error');return}intent=r.paymentIntent}if(!intent||!['requires_capture','succeeded'].includes(intent.status)){status('Payment processing or status is unclear. Check the existing booking status before retrying.','warn');return}S.paymentSubmitted=true;message('PAYMENT_COMMIT',{termsAccepted:true,paymentIntentId:intent.id});status('Finalizing your booking…')}catch{status('Payment status could not be verified. Check the booking status before retrying.','error')}finally{S.paymentBusy=false;busy(false)}}
function formTravelers(){
  const email=el('contactEmail')?.value?.trim(),phone=el('contactPhone')?.value?.trim();
  if(!/^\S+@\S+\.\S+$/.test(email||'')){status('Enter a valid booking email.','error');el('contactEmail')?.focus();return null}
  if(!/^\+[1-9]\d{7,14}$/.test(phone||'')){status('Enter a phone number with the country code, beginning with +.','error');el('contactPhone')?.focus();return null}
  S.contact={email,phoneNumber:phone};
  const count=isHotelOnly()?Math.max(1,Number(S.cart?.travelerCount)||Number(S.cart?.search?.adults)||1):travelerCount();
  const ids=arr(S.cart?.selectedOffer?.passengers);
  if(!isHotelOnly()&&ids.length!==count){status('The traveler details for this offer are unavailable. Please search again.','error');return null}
  const travelers=S.travelers.slice(0,count).map((x,i)=>{
    const tr={...x,id:ids[i]?.id||x.id||'',givenName:str(x.givenName).trim(),familyName:str(x.familyName).trim()};
    if(!isHotelOnly()){
      tr.nationality=str(tr.nationality).trim().toUpperCase();
      tr.documentNumber=str(tr.documentNumber).trim().toUpperCase();
      tr.documentCountry=str(tr.documentCountry).trim().toUpperCase();
      if(tr.documentNumber)tr.identityDocuments=[{type:'passport',uniqueIdentifier:tr.documentNumber,issuingCountryCode:tr.documentCountry,expiresOn:tr.documentExpiry}];
      else tr.identityDocuments=[];
    }
    return tr;
  });
  const date=new Date(),today=[date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
  for(let i=0;i<travelers.length;i++){
    const t=travelers[i],label='Traveler '+(i+1);
    if(!t.givenName||!t.familyName||(!isHotelOnly()&&(!t.id||!t.title||!t.bornOn||!t.gender))){status('Complete the required details for '+label+'.','error');return null}
    if(!isHotelOnly()&&t.bornOn>=today){status('Enter a valid date of birth for '+label+'.','error');return null}
    if(t.nationality&&!/^[A-Z]{2}$/.test(t.nationality)){status('Enter a 2-letter nationality code for '+label+'.','error');return null}
    if(t.documentNumber&&(!/^[A-Z0-9-]{3,50}$/.test(t.documentNumber)||!/^[A-Z]{2}$/.test(t.documentCountry)||!t.documentExpiry||t.documentExpiry<=today)){
      status('Enter a valid passport number, 2-letter issuing country and future expiry date for '+label+'.','error');return null
    }
    if(!isHotelOnly()&&S.cart?.selectedOffer?.identityDocumentRequired&&!t.documentNumber){status('Enter the required passport details for '+label+'.','error');return null}
    if(!t.documentNumber&&(t.documentCountry||t.documentExpiry)){status('Enter the passport number for '+label+', or clear the passport fields.','error');return null}
  }
  return travelers;
}
function bindDelegated(){document.addEventListener('change',e=>{const x=e.target;if(x.matches('[data-saved-traveler]')){applySavedTraveler(x);return}if(x.matches('[data-pax][data-field]')){const i=Number(x.dataset.pax);if(S.travelers[i])S.travelers[i][x.dataset.field]=x.value}if(x.matches('[data-extra]')){const id=x.dataset.extra;if(x.checked)S.selectedExtras.set(id,1);else S.selectedExtras.delete(id);renderExtras()}if(x.matches('[data-qty]')){const id=x.dataset.qty;if(S.selectedExtras.has(id))S.selectedExtras.set(id,Number(x.value));renderExtras()}if(x.name==='transfer'){S.selectedTransfer=x.value;renderTransfer()}});document.addEventListener('input',e=>{const x=e.target;if(x.matches('[data-pax][data-field]')){const i=Number(x.dataset.pax);if(S.travelers[i])S.travelers[i][x.dataset.field]=x.value}if(x.id==='contactEmail')S.contact.email=x.value;if(x.id==='contactPhone')S.contact.phoneNumber=x.value});document.addEventListener('click',async e=>{const b=e.target.closest('button[data-action]');if(!b||S.awaiting)return;const a=b.dataset.action;if(a==='select-offer')return hostNext('BOOKING_SEARCH_SELECT',{offerId:b.dataset.id});if(a==='refresh-results')return hostNext('BOOKING_SEARCH_REFRESH');if(a==='search-again')return hostNext('BOOKING_SEARCH_AGAIN');if(a==='offer-accepted'){if(!el('offerTerms')?.checked){status('Accept the supplier terms before continuing.','warn');return}return hostNext('BOOKING_OFFER_ACCEPTED',{termsAccepted:true})}if(a==='back-to-results')return hostNext('BOOKING_BACK_TO_RESULTS');if(a==='back-home')return message('BOOKING_NAVIGATE',{path:'/home'});if(a==='try-dates')return message('BOOKING_TRY_DATES',{days:Number(b.dataset.days)});if(a==='clear-budget')return message('BOOKING_CLEAR_BUDGET');if(a==='nav-offer')return postStep('offer');if(a==='nav-extras')return postStep('extras');if(a==='nav-hotels')return setStep('hotels');if(a==='nav-transfer')return postStep('transfer');if(a==='nav-upsell')return setStep('upsell');if(a==='nav-apis')return postStep('apis');if(a==='nav-seats')return postStep('seats');if(a==='nav-confirmation')return postStep('confirmation');if(a==='hotel-continue')return hostNext('BOOKING_HOTEL_CONTINUE');if(a==='upsell-continue')return hostNext('BOOKING_UPSELL_CONTINUE');if(a==='extras-save')return hostNext('BOOKING_EXTRAS_SAVE',{selectedExtras:[...S.selectedExtras.entries()].map(([id,quantity])=>({id,quantity}))});if(a==='transfer-skip')return hostNext('SIGNATURE_TRANSFER_SKIP');if(a==='transfer-continue'){const option=S.transfers.find(x=>str(x.id)===S.selectedTransfer);return option?hostNext('SIGNATURE_TRANSFER_SELECT',{transfer:option}):hostNext('SIGNATURE_TRANSFER_SKIP')}if(a==='apis-save'){const t=formTravelers();if(t)return hostNext('APIS_SAVE_AND_CONTINUE',{travelers:t,contact:S.contact});return}if(a==='seats-skip')return hostNext('SEATMAP_SKIP');if(a==='seats-save')return hostNext('SEATMAP_SAVE',{selections:S.seatSelections});if(a==='seat-map'){S.activeSeatMap=Number(b.dataset.index);renderSeats();return}if(a==='seat-traveler'){S.activeSeatTraveler=Number(b.dataset.index);renderSeats();return}if(a==='seat-choose'){const map=S.seatMaps[S.activeSeatMap];const service=seatServices(map).find(x=>str(x.serviceId||x.id)===b.dataset.id),t=S.seatTravelers[S.activeSeatTraveler];if(!service||!t||(service.passengerId&&str(service.passengerId)!==str(t.id||t.travelerId)))return;const travelerId=str(t.id||t.travelerId),key=travelerId+':'+str(service.segmentId||map.segmentId||map.id);for(const [k,v] of Object.entries(S.seatSelections)){if(v.serviceId===b.dataset.id)delete S.seatSelections[k]}S.seatSelections[key]={serviceId:b.dataset.id,travelerId,segmentId:str(service.segmentId),designator:str(service.designator)};renderSeats();return}if(a==='payment-submit')return submitPayment();if(a==='payment-status')return hostNext('BOOKING_RETRY');if(a==='open-documents')return postStep('documents');if(a==='print-documents')return window.print()})}
function bindFlightFilters(){document.addEventListener('change',event=>{const x=event.target;if(S.step!=='offer'||S.cart)return;let focus='';if(x.id==='filter-stops'){S.filters.stops=x.value;focus=x.id}else if(x.id==='filter-cabin'){S.filters.cabin=x.value;S.selectedCabins={};focus=x.id}else if(x.id==='filter-sort'){S.filters.sort=x.value;focus=x.id}else if(x.name==='filter-airline'){const value=str(x.value).toUpperCase(),set=new Set(S.filters.airlines);if(x.checked)set.add(value);else set.delete(value);S.filters.airlines=[...set];S.airlineMenuOpen=!!x.closest('details')?.open;focus='airline:'+value}else return;renderOffer();if(focus.startsWith('airline:'))[...document.querySelectorAll('input[name="filter-airline"]')].find(input=>input.value===focus.slice(8))?.focus({preventScroll:true});else el(focus)?.focus({preventScroll:true})})}
bindFlightFilters();bindDelegated();renderStepper();el('root-offer').innerHTML='<div class="empty">Connecting to your SKANDI next booking…</div>';status('');message('BOOKING_OFFER_READY');



/* Presentation enhancement for the existing, single-component booking journey. */
(function () {
  'use strict';
  const app = document.getElementById('skandi-app-root');
  if (!app || !window.matchMedia || !window.MutationObserver) return;
  const mobile = window.matchMedia('(max-width: 760px)');
  const state = {filters:false, planner:false};
  const header = document.createElement('header');
  header.className = 'booking-app-header';
  header.hidden = true;
  header.setAttribute('aria-label', 'Booking progress');
  header.innerHTML = '<div class="booking-app-headline"><span class="booking-app-brand">SKANDI TRAVELS</span><span class="booking-app-index" aria-hidden="true"></span></div><div class="booking-app-stage"></div><div class="booking-app-progress" role="progressbar" aria-label="Booking progress"><span class="booking-app-progress-fill"></span></div>';
  app.prepend(header);
  const stage = header.querySelector('.booking-app-stage');
  const index = header.querySelector('.booking-app-index');
  const progress = header.querySelector('.booking-app-progress');
  const fill = header.querySelector('.booking-app-progress-fill');
  let previousStage = '';
  function refreshHeader() {
    const view = app.querySelector('.flow-view.active-view');
    const steps = view ? Array.from(view.querySelectorAll('.flow-stepper .flow-step')) : [];
    const current = steps.findIndex(item => item.classList.contains('active'));
    if (!view || current < 0) {
      header.hidden = true;
      app.classList.remove('booking-app-enhanced');
      document.body.classList.remove('booking-app-enhanced');
      return;
    }
    const label = steps[current].querySelector('.flow-label')?.textContent?.trim() || '';
    const key = view.id + ':' + current + ':' + steps.length + ':' + label;
    header.hidden = false;
    app.classList.add('booking-app-enhanced');
    document.body.classList.add('booking-app-enhanced');
    if (key === previousStage) return;
    previousStage = key;
    stage.textContent = label;
    index.textContent = (current + 1) + ' / ' + steps.length;
    progress.setAttribute('aria-valuemin', '1');
    progress.setAttribute('aria-valuemax', String(steps.length));
    progress.setAttribute('aria-valuenow', String(current + 1));
    progress.setAttribute('aria-valuetext', label + ', ' + (current + 1) + ' / ' + steps.length);
    fill.style.width = Math.round(100 * (current + 1) / steps.length) + '%';
  }
  function restoreFocus(node) {
    if (node && node.isConnected && typeof node.focus === 'function') {
      try { node.focus({preventScroll:true}); } catch (_) { node.focus(); }
    }
  }
  function createDisclosure(content, kind) {
    const parent = content.parentElement;
    if (!parent || parent.classList.contains('booking-app-disclosure')) return;
    const focused = content.contains(document.activeElement) ? document.activeElement : null;
    const details = document.createElement('details');
    details.className = 'booking-app-disclosure booking-app-' + kind;
    details.open = state[kind] || Boolean(focused);
    const summary = document.createElement('summary');
    const title = document.createElement('span');
    title.className = 'booking-app-disclosure-title';
    if (kind === 'planner') {
      title.textContent = content.querySelector('.panel-head h2')?.textContent?.trim() || 'Travel Planner';
    } else {
      title.textContent = content.getAttribute('aria-label') || 'Flight filters and sorting';
    }
    summary.appendChild(title);
    if (kind === 'planner') {
      const total = content.querySelector('.planner-total');
      const totalLabel = total?.querySelector('span')?.textContent?.trim();
      const totalValue = total?.querySelector('strong')?.textContent?.trim();
      if (totalLabel && totalValue) {
        const amount = document.createElement('span');
        amount.className = 'booking-app-disclosure-total';
        const small = document.createElement('small');
        const strong = document.createElement('strong');
        small.textContent = totalLabel; strong.textContent = totalValue;
        amount.append(small, strong); summary.appendChild(amount);
      }
    }
    parent.insertBefore(details, content);
    details.append(summary, content);
    details.addEventListener('toggle', () => { if (mobile.matches && details.isConnected) state[kind] = details.open; });
    if (focused) { state[kind] = true; restoreFocus(focused); }
  }
  function unwrapDisclosures() {
    app.querySelectorAll('.booking-app-disclosure').forEach(details => {
      const content = details.querySelector('.travel-planner, .booking-filters');
      if (!content || !details.parentElement) return;
      const focused = content.contains(document.activeElement) ? document.activeElement : null;
      details.parentElement.replaceChild(content, details);
      restoreFocus(focused);
    });
  }
  function enhance() {
    if (mobile.matches) {
      app.querySelectorAll('.travel-planner').forEach(content => createDisclosure(content, 'planner'));
      app.querySelectorAll('.booking-filters').forEach(content => createDisclosure(content, 'filters'));
    } else {
      unwrapDisclosures();
    }
    refreshHeader();
  }
  // The booking runtime replaces result and cart markup after host responses.
  // Capture the open state before those handlers rebuild a filter control.
  app.addEventListener('change', event => {
    const details = event.target.closest?.('.booking-app-filters');
    if (mobile.matches && details) state.filters = details.open;
  }, true);
  let scheduled = false;
  function schedule() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => { scheduled = false; enhance(); });
  }
  const observer = new MutationObserver(schedule);
  app.querySelectorAll('.flow-view').forEach(view => observer.observe(view, {
    subtree:true, childList:true, attributes:true, attributeFilter:['class']
  }));
  if (mobile.addEventListener) mobile.addEventListener('change', schedule);
  else if (mobile.addListener) mobile.addListener(schedule);
  enhance();
})();
