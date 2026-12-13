
(function(){
  "use strict";

  VIEW_TITLES.tours = "Guided Tours";
  VIEW_TITLES.activities = "Activities";
  VIEW_TITLES.partnerTickets = "Attraction & Partner Tickets";
  VIEW_TITLES.queues = "Booking Attention";
  GLOBAL_ONLY_VIEWS.add("queues");
  VIEW_TITLES.services = "Seats & Services";

  const originalRenderV12 = render;
  const originalPreferencesV12 = renderPreferences;
  const originalBookingFileV12 = renderBookingFile;
  EXCLUSIVE_ACTIONS.add("ALTEA_CREATE_EXTERNAL_EXPERIENCE_OFFER");EXCLUSIVE_ACTIONS.add("ALTEA_REQUEST_EXTERNAL_EXPERIENCE_PAYMENT");
  const originalOpenLocalBookingModalV12 = openLocalBookingModal;
  const terminalResponseTypes = new Set(["DUFFEL_ERROR", "ALTEA_ERROR"]);

  function activePnrSession(){ return isPnrSession(); }

function ensureTransferNav(){
  document.querySelector('.nav-item[data-view="transfers"]')?.remove();
  const cars=document.querySelector('.nav-item[data-view="cars"]');
  if(!cars)return;
  let previous=cars;
  for(const [view,label] of [["tours","Guided Tours"],["activities","Activities"],["partnerTickets","Attraction & Partner Tickets"]]){
    let button=document.querySelector(`.nav-item[data-view="${view}"]`);
    if(!button){button=document.createElement("button");button.type="button";button.className="nav-item";button.dataset.view=view;button.innerHTML='<span class="nav-icon">▤</span><span class="nav-label">'+label+'</span>';previous.insertAdjacentElement("afterend",button);}
    previous=button;
  }
  const orders=document.querySelector('.nav-item[data-view="orders"]');
  if(orders&&!document.querySelector('.nav-item[data-view="queues"]')){const button=document.createElement("button");button.type="button";button.className="nav-item";button.dataset.view="queues";button.innerHTML='<span class="nav-icon">▤</span><span class="nav-label">Booking Attention</span>';orders.insertAdjacentElement("afterend",button);}
}
  function configureAmadeusNavigation(){
    ensureTransferNav();
    const services=document.querySelector('.nav-item[data-view="services"]');
    const passengers=document.querySelector('.nav-item[data-view="passengers"]');
    if(services){
      const label=services.querySelector('.nav-label');
      if(label)label.textContent="Seats & Services";
      if(passengers && services.previousElementSibling!==passengers) passengers.insertAdjacentElement("afterend",services);
    }
    ["offer","workspace"].forEach(view=>{
      const button=document.querySelector(`.nav-item[data-view="${view}"]`);
      if(button){button.classList.add("pnr-internal-nav");button.setAttribute("aria-hidden","true");}
    });
  }

  function updatePnrLockUi(){
    configureAmadeusNavigation();
    const home=isHomeSession();
    const hasBooking=Boolean(state.alteaWorkspace?.booking);
    document.querySelectorAll('.nav-item[data-view]').forEach(btn=>{
      const view=btn.dataset.view||"";
      let frozen=false;
      let reason="";
      if(home && PNR_INTERNAL_VIEWS.has(view)){
        frozen=true;reason="Open or retrieve a PNR to use this function";
      }else if(!home && GLOBAL_ONLY_VIEWS.has(view)){
        frozen=true;reason="Switch to Home to use this global function";
      }else if(!home && PNR_REQUIRES_BOOKING_VIEWS.has(view) && !hasBooking){
        frozen=true;reason="Create the booking file before using this PNR function";
      }
      btn.classList.toggle("pnr-frozen",frozen);
      btn.setAttribute("aria-disabled",frozen?"true":"false");
      if(frozen)btn.title=reason;
      else if(!btn.classList.contains("pnr-internal-nav") && /^(Open or retrieve a PNR|Switch to Home|Create the booking file)/.test(btn.title||"")) btn.removeAttribute("title");
    });
    document.body.classList.toggle("altea-home-context",home);
    document.body.classList.toggle("altea-pnr-context",!home);
  }

  // Keep seat maps wholly inside the Seats & Services sub-page. Refreshing an
  // air offer must never re-insert or reload the seat module in Offer Review.
  const originalLoadSeatMapsV12=loadSeatMaps;
  loadSeatMaps=function loadSeatMapsV12Scoped(){
    if(state.activeView!=="services")return;
    return originalLoadSeatMapsV12();
  };

  openLocalBookingModal=function openLocalBookingModalV12Scoped(){
    if(isHomeSession()){
      const sessionId=createNewSession("packagebuilder");
      if(!sessionId)return;
    }
    return originalOpenLocalBookingModalV12();
  };

  function airlineLogoUrl(offer){
    const owner=offer?.owner||{};
    const code=owner.iataCode||owner.iata_code||offer?.slices?.[0]?.segments?.[0]?.marketingCarrier?.iataCode||"";
    return owner.logo_symbol_url||owner.logoSymbolUrl||owner.logo_lockup_url||owner.logoLockupUrl||(code?`https://images.kiwi.com/airlines/64/${encodeURIComponent(code)}.png`:"");
  }
  function carrierIdentity(offer){
    const owner=offer?.owner||{};
    const code=owner.iataCode||owner.iata_code||offer?.slices?.[0]?.segments?.[0]?.marketingCarrier?.iataCode||"";
    const name=owner.name||offer?.slices?.[0]?.segments?.[0]?.marketingCarrier?.name||code||"Operating airline";
    const url=airlineLogoUrl(offer);
    return `<div class="offer-carrier-identity">${url?`<img class="offer-carrier-logo" src="${escapeAttr(url)}" alt="${escapeAttr(name)}" onerror="this.style.display='none';this.nextElementSibling.style.display='grid'">`:""}<div class="offer-carrier-mark" style="${url?"display:none":""}">${escapeHTML(code||"AIR")}</div><div><div class="offer-carrier-name">${escapeHTML(name)}</div><div class="offer-carrier-meta">${escapeHTML(code||"—")} · supplier offer</div></div></div>`;
  }

  renderOffer=function renderOfferV12Fixed(){
    const offer=state.selectedOffer;
    if(!offer)return `${pageHead("Offer Review","A selected offer is refreshed here before checkout.")}${emptyState("▤","No offer selected","Search for flights and choose an offer to review.")}`;
    return `${pageHead("Offer Review","Refreshed live offer with agent review.",'<button class="secondary" data-action="refresh-selected-offer">Refresh price</button><button class="secondary" data-action="offer-notice">Offer Notice</button><button class="primary" data-view="workspace">Continue to order</button>')}
      ${skandiDuffelOfferExpiredNow(offer)?alertBox("danger","Offer expired","Return to flight search and choose a current offer."):""}
      ${carrierIdentity(offer)}
      ${window.skandiAlteaPqrRender(offer)}
      <div class="workspace-layout" style="margin-top:10px"><div>${itineraryMarkup(offer)}${supplierTravelDisclosure(offer)}<section class="panel" style="margin-top:10px"><div class="panel-head">Available baggage and airline services</div><div class="panel-body" style="padding:0">${serviceListMarkup(offer.availableServices||[])}</div></section><div class="alert info" style="margin-top:10px"><span>ℹ</span><div><strong>Seats & Services is a separate PNR step</strong>Refreshing this offer updates price and availability only. Seat maps load only when the Seats & Services page is opened.</div></div></div>
      <aside class="panel sticky"><div class="panel-head">Offer control</div><div class="panel-body"><div class="money-line"><span>Offer ID</span><strong class="mono">${escapeHTML(offer.id||"—")}</strong></div><div class="money-line"><span>Owner / validating carrier</span><strong>${escapeHTML(offer.owner?.iataCode||offer.owner?.iata_code||offer.owner?.name||"—")}</strong></div><div class="money-line"><span>Offer</span><strong>${money(offer.totalAmount,offer.totalCurrency)}</strong></div><div class="money-line"><span>Selected services</span><strong>${money(selectedServiceTotal(),offer.totalCurrency)}</strong></div><div class="money-line"><span>Total due</span><strong class="price-total">${money(orderTotal(),offer.totalCurrency)}</strong></div><div class="money-line"><span>Price guarantee</span><strong>${formatDateTime(offer.priceGuaranteeExpiresAt)}</strong></div></div><div class="panel-foot"><button class="primary" data-view="workspace" ${skandiDuffelOfferExpiredNow(offer)?"disabled":""}>Continue</button></div></aside></div>`;
  };

  renderServices=function renderServicesV12Fixed(){
    const offer=state.selectedOffer;
    const w=state.alteaWorkspace;
    return `${pageHead("Seats & Services","Airline-controlled seats, baggage and special-service requests for the active PNR.",'<button class="secondary" data-action="load-seat-maps">Refresh seat map</button>')}
      <div class="pnr-lock-note">This sub-page belongs to the active PNR. Transfers are package-only and never appear inside the seat map.</div>
      ${offer?`<section class="panel"><div class="panel-head"><span>Seats & Services Catalogue</span><span class="mono">${escapeHTML(offer.id||"")}</span></div><div class="panel-body" style="padding:0">${seatMapMarkup()}</div></section><section class="panel" style="margin-top:10px"><div class="panel-head">Live airline services</div><div class="panel-body" style="padding:0">${serviceListMarkup(offer.availableServices||[])}</div></section>`:emptyState("▦","No active airline offer","Search/select an air offer in this PNR before choosing airline seats and services.")}
      ${w?.passengers?.length?`<section class="panel" style="margin-top:10px"><div class="panel-head">Passenger operational status</div><div class="panel-body" style="padding:0">${passengerTable(w.passengers)}</div></section>`:""}`;
  };

  renderBaggageBoarding=function renderBaggageBoardingV12Fixed(){
    const w=state.alteaWorkspace;
    const baggage=(state.selectedOffer?.availableServices||[]).filter(s=>String(s.type||"").toLowerCase()==="baggage");
    return `${pageHead("Baggage & Boarding","Airline baggage services and boarding status for the active PNR.",'<button class="primary" data-view="services">Seats & Services</button>')}
      <div class="pnr-lock-note">Transfer inventory is not part of this module. Use Package Builder to match the airport and hotel.</div>
      <div class="grid grid-2"><section class="panel"><div class="panel-head">Baggage services</div><div class="panel-body" style="padding:0">${baggage.length?serviceListMarkup(baggage):'<div class="empty">No live baggage services returned for the current air offer.</div>'}</div></section><section class="panel"><div class="panel-head">Boarding / passenger status</div><div class="panel-body" style="padding:0">${w?.passengers?.length?passengerTable(w.passengers):'<div class="empty">Open a booking to display passenger boarding status.</div>'}</div></section></div>`;
  };

function experienceType(){return {tours:"GUIDED_TOUR",activities:"ACTIVITY",partnerTickets:"PARTNER_TICKET"}[state.activeView]||""}
function searchExperiences(supplierEntityId=""){
  const type=experienceType();if(!type)return;
  const criteria={query:document.getElementById("experienceQuery")?.value||"",serviceDate:document.getElementById("experienceDate")?.value||"",entityType:type};
  state.experienceSearchCriteria=criteria;state.experienceItems=[];state.experienceError="";
  const sessionId=state.activeSessionId,id=post("INVENTORY_SEARCH_SELLABLE",{...criteria,...(supplierEntityId?{supplierEntityId,currency:state.alteaWorkspace?.booking?.currency||state.preferences.currency||"USD"}:{})},{busy:false});state.experienceSearchRequestId=id||"";
  if(id)setTimeout(()=>{const target=state.activeSessionId===sessionId?state:state.sessions?.[sessionId];if(target?.experienceSearchRequestId!==id)return;target.experienceSearchRequestId="";target.experienceError="Inventory request timed out. Search again.";requestSessionById.delete(id);if(target===state)render();},supplierEntityId?55000:20000);
  render();
}
function experienceSupplierUrl(value){
  try{const u=new URL(value);return u.protocol==="https:"&&u.hostname==="www.tiqets.com"&&!u.username&&!u.password&&u.searchParams.has("partner")?u.href:""}catch(_){return ""}
}
function renderAffiliateExperience(i){
  const offer=i.supplierOffer,link=offer?.status==="READY"?experienceSupplierUrl(offer.affiliateUrl):"";
  const published=i.status==="PUBLISHED"&&i.customer_visible===true;
  const labels={NOT_PUBLISHED:"Awaiting publication",INVALID_SERVICE_DATE:"Choose a valid future service date",AVAILABILITY_UNVERIFIED:"Availability could not be verified",OFF_SALE:"Supplier not selling",NO_AVAILABLE_DATE:"No available dates in the selected period",VARIANTS_UNVERIFIED:"Ticket variants could not be verified",ATTRIBUTION_UNVERIFIED:"Affiliate attribution could not be verified",SUPPLIER_UNAVAILABLE:"Supplier lookup failed — retry",READY:"Supplier availability verified"};
  const variants=(offer?.variants||[]).map(v=>'<div><strong>'+escapeHTML(v.label||v.id)+'</strong> <small>'+escapeHTML(v.id)+'</small><br>'+escapeHTML(v.description||"")+(v.cancellation?'<br><small>Cancellation: '+escapeHTML(v.cancellation)+'</small>':"")+'</div>').join("");
  const dates=(offer?.dates||[]).map(d=>d.date+(d.times?.length?" ("+d.times.join(", ")+")":"")).join(" · ");
  const w=activeWorkspace(),canOffer=Boolean(w?.booking?.id&&w.externalExperienceOffersAvailable&&link&&w.booking.customerEmail&&w.passengers?.length);
  const offerAction=canOffer?' <button class="primary" data-experience-external-offer="'+escapeAttr(i.id)+'">Offer / send link</button>':"";
  const check=published?'<button class="secondary" data-experience-supplier="'+escapeAttr(i.id)+'">'+(offer?"Refresh supplier":"Check supplier")+'</button>':"Publication required";
  return '<tr><td><strong>'+escapeHTML(i.name)+'</strong><br><small>'+escapeHTML(i.publicId||i.code||"")+' · Tiqets / affiliate</small></td><td>'+escapeHTML(i.city||i.destination||"—")+'</td><td>External ticket<br><small>'+escapeHTML(i.status||"")+'</small></td><td>'+escapeHTML(offer?labels[offer.status]||"Supplier status unknown":published?"Check supplier":"Awaiting publication")+'</td><td>'+(offer?.price!=null&&offer.currency?money(offer.price,offer.currency)+'<br><small>From · supplier reference only</small>':"Supplier price")+'</td><td>'+check+(link?' <a class="link" href="'+escapeAttr(link)+'" target="_blank" rel="noopener noreferrer">Continue to Tiqets</a>':"")+offerAction+'</td></tr>'+
    (offer?'<tr><td colspan="6"><div class="panel-body"><strong>Supplier ticket options</strong><p class="muted">Essential API · Tiqets owns checkout, payment, cancellation and ticket delivery. No SKANDI capacity is allocated. Save a separate external offer against an open booking; customer selects date and ticket at supplier checkout.</p>'+ (offer.checkedAt?'<small>Supplier availability checked: '+escapeHTML(offer.checkedAt)+'</small>':"")+(dates?'<p>Available dates: '+escapeHTML(dates)+'</p>':"")+(variants||"<p>No verified variants returned.</p>")+'</div></td></tr>':"");
}
function externalExperiencePanel(w){
  if(!w?.booking)return "";
  if(w.externalExperienceOffersAvailable!==true)return '<section class="panel" style="margin-top:10px"><div class="panel-head">External supplier experience offers</div><div class="panel-body muted">Offer ledger is unavailable. Existing booking remains accessible; no referral or email can be created until the database service is ready.</div></section>';
  const list=w.externalExperienceOffers||[],labels={OFFER_CREATED:"Offer saved",DISPATCHING:"Dispatch in progress / review",LINK_REQUESTED:"Wix automation requested",DELIVERY_UNKNOWN:"Delivery outcome unknown — review"};
  return '<section class="panel" style="margin-top:10px"><div class="panel-head">External supplier experience offers</div><div class="panel-body"><p class="muted">Paid directly to supplier; excluded from SKANDI balance, confirmed itinerary and inventory allocations.</p>'+
    (list.length?'<table class="data-table"><thead><tr><th>Experience / variant</th><th>Date / travelers</th><th>Supplier</th><th>Email</th><th>Action</th></tr></thead><tbody>'+list.map(o=>'<tr><td><strong>'+escapeHTML(o.productName)+'</strong><br><small>'+escapeHTML(o.variantLabel)+'</small></td><td>'+escapeHTML(o.serviceDate)+' · '+escapeHTML(String(o.quantity))+'</td><td>Tiqets<br><small>Purchase not verified</small></td><td>'+escapeHTML(labels[o.deliveryStatus]||"Unknown")+'</td><td>'+(o.deliveryStatus==="OFFER_CREATED"?'<button class="secondary" data-experience-send="'+escapeAttr(o.id)+'">Request payment email</button>':"Review automation log")+'</td></tr>').join("")+'</tbody></table>':'<p class="muted">No external offers on this booking.</p>')+'<button class="secondary" data-view="partnerTickets">Find partner tickets</button></div></section>';
}
renderBookingFile=function renderBookingFileWithExternalOffers(){return originalBookingFileV12()+externalExperiencePanel(activeWorkspace());};
function openExternalExperienceOffer(item){
  const w=activeWorkspace(),b=w?.booking,offer=item?.supplierOffer;
  if(!b||!w.externalExperienceOffersAvailable||!b.customerEmail||!w.passengers?.length||offer?.status!=="READY"||!experienceSupplierUrl(offer.affiliateUrl))return toast("Offer not ready","Open a booking with customer email and travelers, then check supplier availability.","warning");
  const dateOptions=(offer.dates||[]).map(d=>'<option value="'+escapeAttr(d.date)+'">'+escapeHTML(d.date)+'</option>').join("");
  const variantOptions=(offer.variants||[]).map(v=>'<option value="'+escapeAttr(v.id)+'">'+escapeHTML(v.label||v.id)+'</option>').join("");
  const language=String(b.payload?.customerLanguage||b.payload?.language||"EN").toUpperCase();
  const langs=["EN","SV","NO","DA","FI"].map(v=>'<option value="'+v+'" '+(v===language?'selected':'')+'>'+v+'</option>').join("");
  const passengerOptions=w.passengers.map(p=>'<label style="display:block;margin:6px 0"><input type="checkbox" data-external-pax value="'+escapeAttr(p.id)+'" checked> '+escapeHTML(p.displayName||[p.firstName,p.lastName].filter(Boolean).join(" ")||p.passengerRef||"Traveler")+'</label>').join("");
  const body='<div class="field"><label>Experience</label><strong>'+escapeHTML(item.name)+'</strong></div><div class="form-grid"><div class="field"><label>Requested date</label><select id="externalExpDate">'+dateOptions+'</select></div><div class="field"><label>Recommended ticket</label><select id="externalExpVariant">'+variantOptions+'</select></div><div class="field"><label>Email language</label><select id="externalExpLanguage">'+langs+'</select></div></div><div class="field"><label>Travelers</label>'+passengerOptions+'</div><p>Recipient: <strong>'+escapeHTML(b.customerEmail)+'</strong></p><p class="muted">This is a product-level affiliate link, not a reserved ticket or variant-specific payment request. Final selection, price and payment are handled by Tiqets. No charge is added to the SKANDI booking.</p>';
  function submit(requestEmail){const passengerIds=[...document.querySelectorAll("[data-external-pax]:checked")].map(p=>p.value),serviceDate=document.getElementById("externalExpDate")?.value,variantId=document.getElementById("externalExpVariant")?.value,language=document.getElementById("externalExpLanguage")?.value;
    if(!passengerIds.length||!serviceDate||!variantId)return toast("Select travelers, date and ticket","Complete the offer details.","warning");
    if(state.alteaWorkspace?.booking?.id!==b.id)return toast("Booking changed","Reopen the offer in the correct PNR tab.","warning");
    closeModal();post("ALTEA_CREATE_EXTERNAL_EXPERIENCE_OFFER",{bookingId:b.id,entityId:item.id,serviceDate,variantId,passengerIds,language,requestEmail});}
  openModal("External supplier experience",body,[{label:"Cancel",className:"secondary",close:true},{label:"Save offer",className:"secondary",onClick:()=>submit(false)},{label:"Save & request email",className:"primary",onClick:()=>submit(true)}]);
}
function renderExperiences(){
  const b=state.alteaWorkspace?.booking,criteria=state.experienceSearchCriteria||{},type=experienceType(),items=criteria.entityType===type?(state.experienceItems||[]):[];
  const title=VIEW_TITLES[state.activeView];
  const rows=items.flatMap(i=>{
    if(i.distributionMode==="AFFILIATE_REDIRECT"||i.source==="TIQETS"||i.details?.distributionMode==="AFFILIATE_REDIRECT"||/^TIQ-[1-9][0-9]*$/.test(i.code||""))return [renderAffiliateExperience(i)];
    const lines=(i.dated||[]).filter(d=>d.reservationReady!==false&&!d.stopSale&&!d.blackout&&Number(d.available)>0&&["OPEN","AVAILABLE"].includes(String(d.status||"").toUpperCase())&&String(d.serviceDate||"")>=new Date().toISOString().slice(0,10));
    const eligible=i.status==="PUBLISHED"&&i.operations?.bookingAvailable===true&&i.operations?.requestOnly!==true&&(i.operations?.inventorySalesControlVersion!=="ALTEA_V1"||i.customer_visible===true);
    const added=(state.alteaWorkspace?.components||[]).some(c=>(c.sourceEntityId===i.id||c.payload?.inventoryEntityId===i.id)&&!["REMOVED","CANCELLED","CANCELED"].includes(String(c.status||"").toUpperCase()));
    return (lines.length?lines:[null]).map(d=>`<tr><td><strong>${escapeHTML(i.name)}</strong><br><small>${escapeHTML(i.publicId||i.code||"")}</small></td><td>${escapeHTML(i.city||i.destination||"—")}</td><td>${escapeHTML(d?.serviceDate||"No open departure")} ${escapeHTML(d?.start_time||"")}</td><td>${d?escapeHTML(String(d.available)):"—"}</td><td>${d&&Number(d.publicPrice)>0?money(d.publicPrice,d.currency):"Price not verified"}</td><td>${added?"Already on PNR":b&&d&&eligible&&Number(d.publicPrice)>0&&d.currency===b.currency?`<button class="primary" data-experience-entity="${escapeAttr(i.id)}" data-experience-line="${escapeAttr(d.id)}">Select</button>`:"Not ready to reserve"}</td></tr>`);
  }).join("");
  const actions=b?'<button class="secondary" data-view="booking">Booking File</button>':'<button class="primary" data-action="new-local-booking">New standalone booking</button>';
  return `${pageHead(title,"SKANDI departures and external partner experiences. Supplier offers can be associated with a PNR; checkout and payment remain external.",actions)}<section class="panel"><div class="panel-head">Search inventory</div><div class="panel-body"><div class="form-grid"><div class="field"><label>Product / destination</label><input id="experienceQuery" value="${escapeAttr(criteria.query||"")}"></div><div class="field"><label>Service date</label><input id="experienceDate" type="date" value="${escapeAttr(criteria.serviceDate||"")}"></div></div><button class="primary" data-experience-search ${state.experienceSearchRequestId?"disabled":""}>${state.experienceSearchRequestId?"Searching…":"Search"}</button><p class="muted">${b?"PNR "+escapeHTML(b.bookingReference||""):"Create a booking file to reserve a departure. No flight or hotel is required."}</p></div></section>${state.experienceError?alertBox("warning","Inventory search",state.experienceError):""}<section class="panel" style="margin-top:10px"><div class="panel-head">Inventory results</div>${rows?`<table class="data-table"><thead><tr><th>Product</th><th>Destination</th><th>Departure</th><th>Available</th><th>Price</th><th>Action</th></tr></thead><tbody>${rows}</tbody></table>`:'<div class="panel-body muted">'+(criteria.entityType===type&&!state.experienceSearchRequestId?"No matching inventory.":"Search to load published products. No availability is assumed.")+'</div>'}</section>`;
}
function renderAttention(){
  const bookings=(state.alteaBookings||[]).filter(b=>!["cancelled","canceled"].includes(String(b.status||"").toLowerCase()));
  const rows=bookings.map(b=>{const reasons=[];if(["draft","cart","priced","warning","payment_pending","payment_authorized"].includes(String(b.status||"").toLowerCase()))reasons.push("Booking status: "+b.status);if(["unpaid","payment_pending","payment_authorized"].includes(String(b.paymentStatus||"").toLowerCase()))reasons.push("Payment: "+b.paymentStatus);if(!b.customerName||!b.customerEmail)reasons.push("Contact details incomplete");return {b,reasons}}).filter(x=>x.reasons.length);
  return `${pageHead("Booking Attention","Read-only exceptions from loaded PNRs; not a persistent assigned queue.",'<button class="secondary" data-action="refresh-all">Refresh</button>')}<section class="panel"><div class="panel-head">Records requiring review · ${rows.length} of ${bookings.length} loaded</div><table class="data-table"><thead><tr><th>PNR</th><th>Departure</th><th>Attention</th><th></th></tr></thead><tbody>${rows.map(({b,reasons})=>`<tr><td>${escapeHTML(b.bookingReference||"")}</td><td>${escapeHTML(b.departureDate||"")}</td><td>${escapeHTML(reasons.join(" · "))}</td><td><button class="link" data-attention-booking="${escapeAttr(b.id)}">Retrieve</button></td></tr>`).join("")}</tbody></table>${rows.length?"":'<div class="panel-body muted">No matching exceptions in the loaded result set.</div>'}</section>`;
}
  function sampleBoardingPreview(){return `<div class="mini-atb"><div class="blue"><span>SKANDI TRAVELS</span><span>BOARDING PASS</span><span>SEQ 001</span></div><div class="body"><div class="name">ANDERSSON / ANNA</div><div class="route"><div><small>FROM</small><b>JFK</b></div><div><small>TO</small><b>ARN</b></div><div><small>FLIGHT</small><b>SK904</b></div></div><div class="seatbox">GATE 07 · SEAT 22A</div></div></div>`}
  function sampleTicketPreview(){return `<div class="mini-ticket"><div class="mini-doc-brand">SKANDI TRAVELS</div><div class="mini-doc-title">Electronic Ticket / Receipt</div><div class="mini-line short"></div><div class="mini-line mid"></div><div class="mini-line"></div><div class="mini-line mid"></div><hr><div class="mini-line short"></div><div class="mini-line"></div></div>`}
  function sampleConfirmationPreview(){return `<div class="mini-confirm"><div class="mini-doc-brand">SKANDI TRAVELS</div><div class="mini-doc-title">Booking Confirmation</div><div class="mini-line mid"></div><div class="mini-line short"></div><hr><div class="mini-line"></div><div class="mini-line"></div><div class="mini-line mid"></div><div class="mini-line short"></div></div>`}
  renderPreferences=function renderPreferencesV12Docs(){
    return `${originalPreferencesV12()}<section class="panel" style="margin-top:10px"><div class="panel-head">Document Templates · Samples</div><div class="panel-body"><div class="doc-sample-grid"><article class="doc-sample"><div class="doc-sample-head">Boarding Card · Flights & Transfers</div><div class="doc-sample-body">${sampleBoardingPreview()}</div><div class="doc-sample-foot"><button class="secondary" data-v12-doc-sample="boarding">Open sample</button></div></article><article class="doc-sample"><div class="doc-sample-head">e-Ticket PDF · Passenger Email</div><div class="doc-sample-body">${sampleTicketPreview()}</div><div class="doc-sample-foot"><button class="secondary" data-v12-doc-sample="eticket">Open sample</button></div></article><article class="doc-sample"><div class="doc-sample-head">Booking Confirmation · Completed Booking</div><div class="doc-sample-body">${sampleConfirmationPreview()}</div><div class="doc-sample-foot"><button class="secondary" data-v12-doc-sample="confirmation">Open sample</button></div></article></div></div></section>`;
  };

  function documentSampleHtml(kind){
    const common=`<style>body{margin:0;background:#ddd;font-family:Arial,sans-serif;color:#111}.toolbar{padding:10px;background:#263746;color:white}.paper{margin:18px auto;background:white;box-shadow:0 8px 30px #777}.toolbar button{margin-right:6px}</style>`;
    if(kind==="boarding")return `${common}<div class="toolbar"><button onclick="print()">Print / Save PDF</button>Boarding Card Sample</div><div class="paper" style="width:203.2mm;height:82.55mm;position:relative;overflow:hidden"><div style="height:12mm;background:#022e64;color:white;display:grid;grid-template-columns:1fr 1.6fr .6fr;align-items:center;padding:0 6mm;font-weight:900"><span style="font-size:7mm">SKANDI</span><span style="text-align:center;font-size:4.4mm;letter-spacing:.6mm">BOARDING PASS</span><span style="text-align:right">SEQ 001</span></div><div style="padding:6mm"><div style="font:900 5mm 'Courier New',monospace">ANDERSSON / ANNA</div><div style="display:grid;grid-template-columns:repeat(6,1fr);gap:5mm;margin-top:5mm"><div><small>FROM</small><b style="display:block;font-size:5mm">JFK</b></div><div><small>TO</small><b style="display:block;font-size:5mm">ARN</b></div><div><small>FLIGHT</small><b style="display:block">SK904</b></div><div><small>DATE</small><b style="display:block">11OCT</b></div><div><small>GATE</small><b style="display:block;font-size:5mm">07</b></div><div><small>SEAT</small><b style="display:block;font-size:5mm">22A</b></div></div><div style="position:absolute;right:8mm;bottom:7mm;font:700 3mm monospace">REF SK26AB</div></div></div>`;
    if(kind==="eticket")return `${common}<div class="toolbar"><button onclick="print()">Print / Save PDF</button>e-Ticket PDF Sample</div><main class="paper" style="width:210mm;min-height:297mm;padding:18mm"><h1 style="color:#022e64;margin:0">SKANDI TRAVELS</h1><h2>Electronic Ticket / Receipt</h2><p><b>Passenger:</b> Anna Andersson &nbsp; <b>Booking:</b> SK26AB</p><hr><h3>Itinerary</h3><table style="width:100%;border-collapse:collapse"><tr><th align="left">Flight</th><th align="left">Route</th><th align="left">Date</th><th align="left">Cabin</th></tr><tr><td>SK904</td><td>JFK → ARN</td><td>11 Oct 2026</td><td>Economy</td></tr></table><h3 style="margin-top:28px">Ticket</h3><p>117-1234567890 · OPEN FOR USE</p><h3>Payment / Fare</h3><p>Base fare, taxes, services and total are presented from the confirmed booking record.</p><p style="margin-top:40px;color:#666">Sample template for passenger email/PDF delivery after ticket issuance.</p></main>`;
    return `${common}<div class="toolbar"><button onclick="print()">Print / Save PDF</button>Booking Confirmation Sample</div><main class="paper" style="width:210mm;min-height:297mm;padding:18mm"><h1 style="color:#022e64;margin:0">SKANDI TRAVELS</h1><h2>Booking Confirmation</h2><p><b>Booking reference:</b> SK26AB</p><p><b>Passenger:</b> Anna Andersson</p><hr><h3>Your trip</h3><p>Flight SK904 · New York/JFK to Stockholm/ARN</p><p>Hotel · 7 nights · Stockholm</p><p>Transfer · Airport to hotel</p><h3>Payment</h3><p>Booking paid and confirmed.</p><h3>Important information</h3><p>Supplier references, baggage, transfer meeting points and service instructions are included from the confirmed PNR components.</p></main>`;
  }
  function openDocumentSample(kind){
    const win=window.open("","_blank","noopener,noreferrer");
    if(!win)return toast("Popup blocked","Allow pop-ups to open document samples.","warning");
    win.document.open();win.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>SKANDI Document Sample</title></head><body>${documentSampleHtml(kind)}</body></html>`);win.document.close();
  }

  render=function renderV12AmadeusSessionFixed(){
    if(sessionUiSuspended)return;
    if(experienceType()){
      main.innerHTML=`<section class="view">${renderExperiences()}</section>`;bindViewEvents();
    }else if(state.activeView==="queues"){
      main.innerHTML=`<section class="view">${renderAttention()}</section>`;bindViewEvents();
    }else{
      originalRenderV12();
    }
    syncSessionChrome();
    updatePnrLockUi();
  };

  // Every backend response carrying a requestId is applied to the PNR tab that
  // initiated it. This prevents a response from one PNR from overwriting the
  // tab the agent switched to while the provider request was in flight.
  function finishMessageSessionRoute(event){
    const message=typeof event.data==="string"?(()=>{try{return JSON.parse(event.data)}catch(_){return null}})():event.data;
    if(!message||message.source!==PARENT_SOURCE)return;
    const requestId=String(message.requestId||"");
    const targetSessionId=requestSessionById.get(requestId)||messageRouteTargetSessionId||"";

    if(targetSessionId&&state.sessions?.[targetSessionId])saveCurrentSession();
    if(messageRouteRestoreSessionId&&state.sessions?.[messageRouteRestoreSessionId]){
      const restoreId=messageRouteRestoreSessionId;
      messageRouteRestoreSessionId="";
      messageRouteTargetSessionId="";
      sessionUiSuspended=Math.max(0,sessionUiSuspended-1);
      loadSession(restoreId,{saveOutgoing:false,renderUi:false});
      syncSessionChrome();renderTabs();render();
    }else{
      messageRouteTargetSessionId="";
    }
    if(requestId && message.type!=="DUFFEL_PROGRESS")requestSessionById.delete(requestId);
    if(terminalResponseTypes.has(message.type)&&requestId)requestSessionById.delete(requestId);
  }
  window.addEventListener("message",finishMessageSessionRoute,false);

  document.addEventListener("click",event=>{
    const frozen=event.target.closest?.('.nav-item.pnr-frozen');
    if(frozen){event.preventDefault();event.stopImmediatePropagation();toast(isHomeSession()?"Open a PNR first":"Switch to Home",frozen.title||"This function is not available in the current context.","warning");return}
    const sample=event.target.closest?.("[data-v12-doc-sample]");
    if(sample){event.preventDefault();openDocumentSample(sample.dataset.v12DocSample);return}
    const search=event.target.closest?.("[data-experience-search]");
    if(search){event.preventDefault();searchExperiences();return}
    const supplier=event.target.closest?.("[data-experience-supplier]");
    if(supplier){event.preventDefault();if(!state.experienceSearchRequestId)searchExperiences(supplier.dataset.experienceSupplier);return;}
    const ext=event.target.closest?.("[data-experience-external-offer]");
    if(ext){event.preventDefault();openExternalExperienceOffer((state.experienceItems||[]).find(i=>i.id===ext.dataset.experienceExternalOffer));return;}
    const send=event.target.closest?.("[data-experience-send]");
    if(send){event.preventDefault();const b=activeWorkspace()?.booking,offer=(activeWorkspace()?.externalExperienceOffers||[]).find(o=>o.id===send.dataset.experienceSend);if(!b||offer?.deliveryStatus!=="OFFER_CREATED")return;
      openModal("Request supplier payment email",'<p>Send the verified Tiqets link to '+escapeHTML(b.customerEmail||"")+'?</p><p class="muted">Wix acceptance is not proof of delivery or purchase.</p>',[{label:"Cancel",className:"secondary",close:true},{label:"Request email",className:"primary",onClick:()=>{closeModal();post("ALTEA_REQUEST_EXTERNAL_EXPERIENCE_PAYMENT",{bookingId:b.id,offerId:offer.id});}}]);return;}
    const attention=event.target.closest?.("[data-attention-booking]");
    if(attention){event.preventDefault();post("ALTEA_GET_BOOKING",{bookingId:attention.dataset.attentionBooking});return}
    const add=event.target.closest?.("[data-experience-entity]");
    if(add){
      event.preventDefault();
      const b=state.alteaWorkspace?.booking,item=(state.experienceItems||[]).find(i=>i.id===add.dataset.experienceEntity),line=item?.dated?.find(d=>d.id===add.dataset.experienceLine);
      if(!b||!line||item.distributionMode==="AFFILIATE_REDIRECT"||item.source==="TIQETS"||line.reservationReady===false)return;
      openModal("Reserve experience",'<div class="field"><label>Participants</label><input id="experienceQty" type="number" min="1" max="'+Math.min(99,Number(line.available))+'" value="1"></div><p class="muted">This reserves real inventory capacity. Payment and fulfillment remain separate.</p>',[{label:"Cancel",className:"secondary",close:true},{label:"Reserve & add",className:"primary",onClick:()=>{const quantity=Number(document.getElementById("experienceQty")?.value);if(!Number.isInteger(quantity)||quantity<1||quantity>Math.min(99,Number(line.available)))return toast("Invalid quantity","Check available capacity.","warning");closeModal();post("ALTEA_ADD_INVENTORY_COMPONENT",{bookingId:b.id,entityId:item.id,datedInventoryId:line.id,quantity});}}]);return;
    }
  },true);

  configureAmadeusNavigation();
  // Reinitialize the page-tab model after all extension defaults exist so Home
  // is clean and permanent, then render the Amadeus-style starting context.
  state.sessions[AMADEUS_HOME_SESSION]=snapshotCurrentSession();
  state.sessions[AMADEUS_HOME_SESSION].__kind="home";
  state.sessions[AMADEUS_HOME_SESSION].activeView="dashboard";
  state.activeSessionId=AMADEUS_HOME_SESSION;
  applySessionState(state.sessions[AMADEUS_HOME_SESSION]);
  updatePnrLockUi();
  renderTabs();
  render();
})();
