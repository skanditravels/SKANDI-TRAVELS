// RES-01 through RES-09. These functions share the existing compiled Reservations scope.
// The master amount is already inclusive on cart imports. No cross-currency arithmetic.
function recordedTotals(ws){
  const b=ws?.booking;
  if(!b||!b.currency||b.totalAmount==null||b.totalAmount==="")return "Unpriced";
  return money(b.totalAmount,b.currency);
}
var agentTools;
function agentCloseGuard(id){return !agentTools || agentTools.close(id);}
(function(){
  "use strict";
  const escape=v=>escapeHTML(String(v??""));
  const upper=v=>String(v||"").toUpperCase();
  const array=x=>Array.isArray(x)?x:[];
  const ws=()=>state.alteaWorkspace||{};
  const file=()=>ws().booking||{};
  const key=()=>state.activeSessionId+"|"+(file().id||"");
  const active=x=>!["REMOVED","CANCELED","CANCELLED","VOID","RELEASED","REFUNDED"].includes(upper(x.status));
  const services=()=>array(ws().components).filter(active);
  const date=x=>String(x||"").slice(0,10);
  const day=86400000;
  const time=t=>Date.parse(t)||0;
  const name=p=>p?.displayName||[p?.firstName,p?.lastName].filter(Boolean).join(" ")||p?.passengerRef||"Traveler";
  const codes=["New reservations","Payment outstanding","Ticketing","Schedule change","Supplier confirmation","Refund or cancellation","Passenger information","Service requests","Pre-departure","Reconciliation","Callback","Supervisor review"];
  const queues=codes.map((_,i)=>"Q"+String(i+1).padStart(2,"0"));
  const requests={WCHR:"Wheelchair · ramp",WCHS:"Wheelchair · stairs",WCHC:"Wheelchair · cabin",MEAL:"Special meal",PETC:"Pet in cabin",AVIH:"Pet in hold",UMNR:"Unaccompanied minor",MEDA:"Medical clearance",SPEQ:"Sports equipment",BSCT:"Bassinet",XBAG:"Extra baggage",OSI:"Other service information",OTHER:"Other request"};
  const pending=new Map(),views=new Map(),dirty=new Set(),queue={filter:"",mine:false,closed:false,offset:0};
  const sectionNames={plan:"Itinerary",records:"PNR tools",tasks:"Tasks & SSR",finance:"Finance",assistant:"Alexandra"};
  const button=(action,label,extra="",primary=false)=>`<button type="button" class="${primary?"primary":"secondary"}" data-res="${action}" ${extra}>${escape(label)}</button>`;
  const options=(pairs,selected="")=>pairs.map(([id,label])=>`<option value="${escapeAttr(id)}" ${id===selected?"selected":""}>${escape(label)}</option>`).join("");
  const queueOptions=selected=>options(queues.map((q,i)=>[q,q+" · "+codes[i]]),selected);
  function view(){
    if(!views.has(key()))views.set(key(),{section:"",presence:"",resume:false});
    return views.get(key());
  }
  function dateTime(t){
    if(!time(t))return "No deadline";
    const min=Math.ceil((time(t)-Date.now())/60000);
    return new Date(t).toLocaleString([], {month:"short",day:"numeric",hour:"2-digit",minute:"2-digit"})+
      (min<0?" · overdue":min<=180?" · "+min+" min left":"");
  }
  function table(cols,rows,empty="No entries"){
    if(!rows.length)return `<p class="muted">${escape(empty)}</p>`;
    return `<div class="res-scroll"><table class="data-table"><thead><tr>${cols.map(x=>"<th>"+escape(x)+"</th>").join("")}</tr></thead><tbody>${rows.map(r=>"<tr>"+r.map(x=>"<td>"+escape(x)+"</td>").join("")+"</tr>").join("")}</tbody></table></div>`;
  }
  function itinerary(record){
    const b=record.booking||{};
    const rows=[];
    for(const s of array(record.segments).filter(active)){
      rows.push({type:upper(s.segmentType),title:[s.flightNumber,s.origin,s.destination,s.hotelName,s.excursionName].filter(Boolean).join(" ")||s.segmentType,
        from:s.departureDate,to:s.returnDate,start:s.departureTime,end:s.arrivalTime,status:s.status});
    }
    for(const c of array(record.components).filter(active)){
      const p=c.payload||{};
      rows.push({type:upper(c.componentType),title:c.title||c.componentType,from:c.startDate||p.checkInDate,to:c.endDate||p.checkOutDate,
        start:p.startTime,end:p.endTime,status:c.status,component:c});
    }
    for(const s of array(b.payload?.itineraryPlan))rows.push({type:"PLAN",title:[s.flightNumber,s.origin,s.destination,s.hotelName].filter(Boolean).join(" ")||s.segmentType,from:s.departureDate,to:s.returnDate,status:"Draft · reprice"});
    for(const x of array(record.externalExperienceOffers))rows.push({type:"EXTERNAL",title:x.productName||x.title||"External offer",from:x.serviceDate||x.requestedDate,status:"Offered · external"});
    return rows.sort((a,z)=>(a.from||"9999").localeCompare(z.from||"9999")||String(a.start||"").localeCompare(String(z.start||"")));
  }
  function checks(record,order,quote,transferMatches){
    const b=record.booking;if(!b)return [];
    const rows=itinerary(record),people=array(record.passengers),alerts=[];
    const warn=(text,screen,person="")=>alerts.push({text,screen,person});
    const paymentDue=order?.paymentRequiredBy||b.flightDetails?.paymentDeadline||b.payload?.duffelOrder?.paymentRequiredBy;
    if(!["PAID","CAPTURED","SETTLED","REFUNDED"].includes(upper(b.paymentStatus))&&upper(b.status)!=="CANCELLED")
      warn("Review payment · "+(paymentDue?dateTime(paymentDue):b.paymentStatus||"unverified"),"finance");
    if(upper(b.ticketingStatus)==="PENDING"&&["CONFIRMED","WARNING"].includes(upper(b.status))&&/FLIGHT|PACKAGE/.test(upper(b.productType)))warn("Review ticket issuance","ticketing");
    if(b.payload?.scheduleChanged)warn("Review airline schedule change","actions");
    if(!b.customerEmail)warn("Lead contact email missing","booking");
    if(!people.length)warn("Add travelers","passengers");
    for(const [i,p] of people.entries()){
      if(!p.firstName||!p.lastName||(["CHD","INF"].includes(p.paxType)&&!p.dateOfBirth))warn("Traveler "+(i+1)+" · check name or age","passengers",p.id);
      if(["failed","manual_review","pending"].includes(p.apisStatus))warn("Traveler "+(i+1)+" · APIS "+humanize(p.apisStatus),"requirements",p.id);
    }
    const flights=rows.filter(r=>/FLIGHT|^AIR$/.test(r.type)),hotels=rows.filter(r=>r.type==="HOTEL");
    const lastLeg=flights.find(r=>r.title.endsWith(" "+b.destination))||flights[0];
    const arrival=lastLeg?.to||date(order?.slices?.[0]?.segments?.at(-1)?.arrivingAt)||b.departureDate;
    if(quote?.expiresAt&&time(quote.expiresAt)<=Date.now())warn("Hotel quote expired · refresh rates","hotels");
    if(quote?.totalCurrency&&b.currency&&quote.totalCurrency!==b.currency)warn("Quote currency differs · keep prices separate","finance");
    if(quote?.checkInDate&&arrival&&quote.checkInDate!==arrival)warn("Check hotel arrival against the arriving flight","hotels");
    if(/PACKAGE/.test(b.productType)){
      let covered=arrival;
      for(const h of hotels){
        const p=h.component?.payload||{};
        if(covered&&h.from&&h.from>covered)warn("Uncovered night from "+covered,"hotels");
        if(h.from&&arrival&&h.from<arrival)warn("Room starts before flight arrival","hotels");
        if(h.to&&(!covered||h.to>covered))covered=h.to;
        const capacity=Number(p.maxOccupancy||p.roomCapacity)*Number(h.component?.quantity||1);
        if(capacity>0&&people.length>capacity)warn("Room capacity below party size","hotels");
      }
      if(!hotels.length||covered&&b.returnDate&&covered<b.returnDate)warn("Check accommodation through "+(b.returnDate||"return"),"hotels");
      if(!rows.some(r=>r.type.includes("TRANSFER")))warn(transferMatches?.items?.length?"Review matched transfer options":"Check airport, hotel and transfer coverage","packagebuilder");
      for(const r of rows.filter(r=>r.type.includes("TRANSFER")&&r.component)){
        const n=Number(r.component.passengerCount||r.component.payload?.capacity);
        if(n>0&&n<people.length)warn("Transfer covers fewer travelers than the party","packagebuilder");
      }
    }
    const seen=new Set(),periods=[];
    for(const r of rows.filter(r=>r.component)){
      const c=r.component,ref=c.supplierReference||c.sourceEntityId;
      if(ref){
        const k=[r.type,ref,r.from,r.start,c.payload?.passengerId].join("|");
        if(seen.has(k))warn("Possible duplicate · "+r.title,"plan");seen.add(k);
      }
      if(!/TOUR|ACTIVITY|TICKET/.test(r.type)||!r.start||!r.end)continue;
      const start=time(r.from+"T"+r.start),end=time((r.to||r.from)+"T"+r.end);
      if(start&&end>start){
        if(periods.some(p=>p.start<end&&start<p.end))warn("Overlapping activities · "+r.title,"plan");
        periods.push({start,end});
      }
    }
    return alerts;
  }
  function alerts(){
    const a=checks(ws(),state.selectedOrder,state.stayQuote,state.packageTransferMatches);
    if(state.servicingReconciliation||state.customerRefundRequired)a.unshift({text:"Review unresolved supplier or refund outcome",screen:"actions"});
    return a;
  }
  function plan(){
    const b=file(),rows=itinerary(ws());
    const quote=state.stayQuote;
    if(quote)rows.push({type:"QUOTE",title:quote.accommodation?.name||"Room",from:quote.checkInDate,to:quote.checkOutDate,status:"Separate quote · "+money(quote.totalAmount,quote.totalCurrency)});
    rows.sort((a,z)=>String(a.from||"9999").localeCompare(z.from||"9999"));
    return `<div class="res-row"><strong>${escape([b.origin,b.destination].filter(Boolean).join(" → "))} · ${escape(b.departureDate)} — ${escape(b.returnDate)}</strong>${button("open-packagebuilder","Package Builder")}</div>`+
      table(["From","To","Service","Description","Status"],rows.map(r=>[[r.from,r.start].filter(Boolean).join(" "),[r.to,r.end].filter(Boolean).join(" "),r.type,r.title,r.status]),"No itinerary recorded.")+
      '<p class="muted">Check local times, ages, room limits and transfer capacity against supplier terms. Only dated services with reported times can be checked for overlap.</p>';
  }
  function changes(){
    const format=x=>typeof x==="string"||typeof x==="number"?String(x):"—";
    return array(ws().history).flatMap(h=>{
      const changes=array(h.payload?.changes);
      return (changes.length?changes:[null]).map(x=>[formatDateTime(h.createdAt),h.actorId||"System",h.eventType,x?.field||h.payload?.note||h.payload?.reference||"",format(x?.from),format(x?.to)]);
    });
  }
  function records(){
    const links=array(ws().history).filter(h=>h.payload?.relatedId&&h.payload?.reference);
    return `<div class="res-row">${button("link","Link PNR")}${button("copy","Copy itinerary")}${button("split","Split draft")}${button("open-history","Full history")}
      ${links.map(h=>button("retrieve",h.payload.reference,`data-id="${escapeAttr(h.payload.relatedId)}"`)).join("")}</div>
      <p>Copies are unpriced drafts. Only uncommitted local adult drafts can be split. For supplier records, request servicing through Q05.</p>
      ${table(["Time","Employee","Event","Change","Before","After"],changes(),"No recorded changes.")}`;
  }
  function finance(){
    const v=view(),r=v.finance;
    if(!r)return `<p>${escape(v.financeMessage||"Load the statement with your Finance Control permissions.")}</p>${button("statement","Load statement")}`;
    const list=services().map(c=>[c.title,c.status,money(c.totalAmount,c.currency)]);
    const total=Object.entries(r.balances||{}).flatMap(([ccy,m])=>{
      const fields=Object.entries(m).map(([k,n])=>[humanize(k),money(n,ccy)]);
      if(m.SALE!==undefined&&m.SUPPLIER_COST!==undefined)fields.push(["Gross margin",money(m.SALE-m.SUPPLIER_COST,ccy)]);
      return fields;
    });
    return `<div class="res-row"><strong>Recorded ${escape(money(r.recorded,r.currency))} · ${escape(r.payment)}</strong>${button("statement","Update")}</div>
      <p>Service details may already be included. Quotes are separate. Missing cost, commission or refund records remain unverified.</p>
      ${table(["Service","State","Recorded"],list)}
      ${table(["Posted account","Net"],total,"No categorized ledger entries.")}
      ${table(["Invoice","Due","Total","Paid","Balance","State"],array(r.invoices).map(i=>[i.invoice_number,i.due_date,...[i.total,i.paid_total,i.balance_due].map(n=>money(n,i.currency)),i.status]))}
      ${table(["Payment event","Provider","Amount","State"],array(r.events).map(x=>[formatDateTime(x.created_at),x.provider,money(x.amount,x.currency),x.status]))}
      ${table(["Date","Ledger account","Debit","Credit","State"],array(r.ledger).map(x=>[x.transaction_date,x.account_name||x.account_code,money(x.debit,x.currency),money(x.credit,x.currency),x.status]))}`;
  }

  // No order, payment mutation, staff data or conversation goes to public chat.
  function assist(question,record,offer,offers,issues){
    const q=String(question||"").toLowerCase(),b=record.booking||{};
    const route=[b.origin,b.destination].filter(Boolean).join(" → ");
    const todo=issues.map(x=>"• "+x.text).join("\n")||"No automatic flags. Verify the current supplier record before confirming.";
    if(/draft|email|swedish|svensk|mejl/.test(q)){
      const swedish=/swedish|svensk|mejl/.test(q);
      if(!b.payload?.scheduleChanged&&!array(record.history).some(h=>/SCHEDULE_CHANGE/.test(h.eventType)))return "No schedule change is recorded. Check the airline response before drafting a change notice.";
      return swedish?`Utkast · kontrollera avgångstiden innan du skickar\n\nHej!\nFlygbolaget har ändrat tidtabellen för din resa ${route} ${b.departureDate||""}. Vi går igenom hur ändringen påverkar din resa och återkommer med uppdaterade tider och eventuella alternativ.\n\nVänliga hälsningar,\nSKANDI Travels`:
        `Draft · verify the airline times before sending\n\nHello,\nThe airline has changed the schedule for your ${route} journey on ${b.departureDate||"the booked date"}. We’re checking how this affects your trip and will follow up with updated times and available options.\n\nSKANDI Travels`;
    }
    if(/cheap|alternative|lower|billigare/.test(q)){
      if(!offer?.id)return "Select a flight in this tab first. I can compare unexpired offers for the same dates and party.";
      const match=x=>JSON.stringify([x.totalCurrency,x.passengers?.map(p=>[p.type,p.age]),x.slices?.map(s=>{
        const legs=s.segments||[];return [legs[0]?.origin?.iataCode,legs.at(-1)?.destination?.iataCode,date(legs[0]?.departingAt),date(legs.at(-1)?.arrivingAt)];
      })]);
      const best=array(offers).filter(x=>Number(x.totalAmount)>0&&Number(x.totalAmount)<Number(offer.totalAmount)&&!skandiDuffelOfferExpiredNow(x)&&match(x)===match(offer)).sort((a,b)=>a.totalAmount-b.totalAmount)[0];
      return best?`${best.owner?.name||"Alternative flight"} · ${money(best.totalAmount,best.totalCurrency)}. Flight only. Compare fare rules and recheck the same hotel before quoting. No services changed.`:"No cheaper matching flight in the current results. Refresh availability to compare again.";
    }
    if(/cancel|refund|avbok/.test(q)){
      const c=offer?.conditions||{},rule=c.refundBeforeDeparture||c.refund_before_departure;
      if(typeof rule?.allowed!=="boolean")return "No confirmed refund rule on this selection. Open supplier actions to request a current quote.";
      const fee=rule.penaltyAmount??rule.penalty_amount,ccy=rule.penaltyCurrency||rule.penalty_currency;
      return (rule.allowed?"Selected fare permits a pre-departure refund.":"Selected fare does not permit a pre-departure refund.")+(fee!=null&&ccy?" Penalty "+money(fee,ccy)+".":"")+" Verify the current order and separate hotel terms.";
    }
    if(/missing|check|ready|saknas|confirm/.test(q))return todo;
    if(/summary|summari|shift|handover|hand.?off|sammanfatta/.test(q)){
      return [b.bookingReference,route,b.departureDate,array(record.passengers).length+" travelers",b.status,"payment "+b.paymentStatus,"ticketing "+b.ticketingStatus].filter(Boolean).join(" · ")+"\n"+todo;
    }
    return "I can check missing items, compare cheaper flights, explain refund terms, prepare a handover or draft a schedule change email.";
  }
  function assistant(){
    return `<strong>Alexandra · staff only</strong><p>Ask about this PNR. Uses this tab’s records only. No messages or changes will be sent.</p>
      <div class="res-row">${["What is missing?","Cheaper flights","Refund rules","Shift handover","Draft Swedish email"].map(t=>button("ask",t)).join("")}</div>
      <form data-res-form="ask" class="res-row"><input aria-label="Ask Alexandra" name="question" placeholder="What needs attention?" maxlength="300" required><button class="primary">Ask</button></form>
      <div role="status" class="res-reply">${escape(view().answer||"")}</div>`;
  }

  function call(command,data,done,quiet=false){
    const origin=key(),session=state.activeSessionId;
    const write=!["QUEUE","PRESENCE","FINANCE"].includes(command);
    if(write&&[...pending.values()].some(p=>p.write&&p.session===session))return toast("Save pending","Wait for the prior request.","warning");
    const id=makeRequestId();
    const timer=setTimeout(()=>{
      pending.delete(id);
      if(state.sessions?.[session])done(null,"No acknowledgement. Refresh before retrying.");
    },30000);
    pending.set(id,{command,origin,session,timer,done,write,quiet});
    window.parent.postMessage({source:CHILD_SOURCE,type:"ALTEA_AGENT_WORK",requestId:id,payload:{...data,command}},"*");
  }
  window.addEventListener("message",event=>{
    const m=event.data;
    if(event.source!==window.parent||m?.source!==PARENT_SOURCE||!pending.has(m.requestId))return;
    if(!["ALTEA_AGENT_RESULT","ALTEA_ERROR"].includes(m.type))return;
    event.stopImmediatePropagation();
    const p=pending.get(m.requestId);pending.delete(m.requestId);clearTimeout(p.timer);
    const error=m.type==="ALTEA_ERROR"?m.payload?.message||"Not available.":null;
    if(state.sessions?.[p.session])p.done(error?null:m.payload,error);
  },true);

  function refreshQueue(global=false){
    const owner=key(),v=global?queue:view(),generation=(v.generation||0)+1;
    v.generation=generation;v.notice="Retrieving work…";v.items=null;
    call("QUEUE",global?{queue:v.filter,mine:v.mine,offset:v.offset,closed:v.closed}:{bookingId:file().id,closed:true,offset:v.offset||0},(result,error)=>{
      if(generation!==v.generation)return;
      v.notice=error||"";v.items=result?.items||null;
      if(owner===key())updatePanel();
    });
    updatePanel();
  }
  function workItems(v,global){
    let controls=global?`<div class="res-row"><select aria-label="Queue" data-res-filter="filter"><option value="">All queues</option>${queueOptions(v.filter)}</select>
      <label><input type="checkbox" data-res-filter="mine" ${v.mine?"checked":""}> Mine</label>
      <label><input type="checkbox" data-res-filter="closed" ${v.closed?"checked":""}> Include closed</label>
      ${button("scan","Find exceptions")}${button("work-refresh","Refresh")}</div>
      <p>Find exceptions checks stored reservations and adds outstanding work. Sort order uses overdue status, priority and team deadlines.</p>`:
      `<div class="res-row">${button("add","Add task","",true)}${button("service","New SSR / OSI")}${button("work-refresh","Refresh")}</div><p>Service records are local. Record a supplier reply only after verifying it. No request is sent automatically.</p>`;
    if(!v.items)return controls+`<p role="status">${escape(v.notice||"Retrieve the queue to see assignments.")}</p>`;
    const rows=v.items.slice(0,100).map((r,i)=>{
      const p=r.payload||{},closed=["cancelled","done"].includes(r.status);
      const passenger=array(ws().passengers).find(x=>x.id===p.passenger);
      const segment=array(ws().segments).find(x=>x.id===p.segment);
      const context=[passenger&&name(passenger),segment&&[segment.flightNumber,segment.origin,segment.destination].filter(Boolean).join(" "),p.supplierStatus&&"Supplier record · "+p.supplierStatus].filter(Boolean);
      return `<article class="res-task ${!closed&&time(p.due)&&time(p.due)<Date.now()?"res-late":""}">
        <div><b>${escape(r.queue_number)} · ${escape(r.booking_reference)} · ${escape(r.title)}</b><div>${escape(context.join(" · "))}</div>
        <small>${escape([r.description,p.lastNote,p.evidence].filter((x,j,a)=>x&&x!==r.title&&a.indexOf(x)===j).join(" · "))}</small></div>
        <div>${escape(dateTime(p.due))}<div>${escape(r.owner||"Unassigned")} · ${escape(r.status)}</div></div>
        <div>${global?button("retrieve","Open PNR",`data-id="${escapeAttr(r.booking_id)}"`):""}
        ${closed?"":button("task",r.owner?"Manage":"Claim / manage",`data-row="${i}"`)}</div></article>`;
    }).join("");
    return controls+(rows||'<p>No work matches these filters.</p>')+`<div class="res-row">${v.offset?button("prev","Previous"):""}${v.items.length>100?button("next","Next"):""}</div>`;
  }
  function workForm(action,row,preset={}){
    const b=file(),origin=key(),global=state.activeView==="queues";
    const forms={
      link:["Link PNR",'<label>Other booking reference<input name="reference" required maxlength="80"></label>'],
      copy:["Copy itinerary","Create an empty draft with the same route and itinerary plan. No payment, traveler or reservation is copied."],
      split:["Split eligible draft",'<p>Move selected adults to a linked draft. Keep at least one adult on this file. Check contacts on both files.</p>'+array(ws().passengers).map(p=>`<label><input type="checkbox" name="passengers" value="${escapeAttr(p.id)}"> ${escape(name(p))}</label>`).join("")],
      scan:["Find exceptions","Check stored bookings and add any new exceptions to the team queues? Existing assignments will be kept."]
    };
    const due=new Date(Date.now()+day-new Date().getTimezoneOffset()*60000).toISOString().slice(0,16);
    const add=action==="service"||action==="add";
    if(add)forms[action]=[action==="service"?"Record a service request":"New queue task",
      (action==="service"?`<input type="hidden" name="queue" value="Q08">
        <label>Request<select name="service">${options(Object.entries(requests),preset.code)}</select></label>
        <label>Traveler<select name="passengerId" required>${options(array(ws().passengers).map(p=>[p.id,name(p)]),preset.passenger)}</select></label>
        <label>Segment<select name="segmentId" required>${options(array(ws().segments).filter(active).map(s=>[s.id,[s.flightNumber,s.origin,s.destination,s.departureDate].filter(Boolean).join(" ")||s.segmentType]))}</select></label>
        <small>Requires an existing traveler and segment. Local request only.</small>`:
        `<label>Queue<select name="queue">${options(queues.filter(q=>q!=="Q08").map(q=>[q,q+" · "+codes[queues.indexOf(q)]]),"Q11")}</select></label>`)+
        `<label>Due · local time<input type="datetime-local" name="due" value="${due}" required></label>`];
    if(action==="task")forms.task=["Manage "+row.queue_number,`<p>${escape(row.title)}</p>
      <label>Action<select name="decision">${options([["CLAIM","Assign to me"],["TRANSFER","Hand over"],["ESCALATE","Escalate to supervisor"],...(row.payload?.kind==="service"?[["EVIDENCE","Record verified supplier response"]]:[]),["DONE","Resolve"]])}</select></label>
      <label>Hand over to employee ID<input name="assignee" maxlength="40"></label>
      ${row.payload?.kind==="service"?'<label>External status when recording evidence<select name="supplierStatus"><option>SUBMITTED</option><option>VERIFIED</option><option>DECLINED</option><option>WITHDRAWN</option></select></label>':""}`];
    const [title,body]=forms[action],operationKey=makeRequestId();
    openModal(title,`<div class="res-form">${body}${add||row?'<label>Note or supplier reference · omit sensitive details<textarea name="note" maxlength="600" rows="3" '+(add?'required':'')+'></textarea></label>':""}</div>`,[
      {label:"Cancel",close:true},{label:"Confirm",className:"primary",onClick:()=>{
        if(origin!==key())return closeModal();
        const inputs=$$(".res-form [name]");
        if(inputs.some(el=>!el.reportValidity()))return;
        const data={key:operationKey,bookingId:row?.booking_id||b.id,taskId:row?.id,version:row?.updated_at||b.updatedAt,passengers:[]};
        for(const e of inputs){
          if(e.type==="checkbox"){if(e.checked)data.passengers.push(e.value);}
          else data[e.name]=e.value.trim();
        }
        if(data.due)data.due=new Date(data.due).toISOString();
        if(data.decision!=="EVIDENCE")delete data.supplierStatus;
        if(data.decision==="TRANSFER"&&!data.assignee||["TRANSFER","EVIDENCE","DONE"].includes(data.decision)&&!data.note||action==="split"&&(!data.passengers.length||data.passengers.length===ws().passengers.length))
          return toast("Check selection","Complete the required action details.","warning");
        closeModal();
        call(add?"ADD":action==="scan"?"SWEEP":upper(action),data,(result,error)=>{
          if(!result?.saved&&!result?.refreshed)return toast("Refresh before retrying",error||"Change unverified.","warning");
          toast(result.detail?.reference?"Related PNR "+result.detail.reference:"Work saved",row?.booking_reference||b.bookingReference||"Refresh complete","success");
          if(origin!==key())return;
          if(add||row||global)refreshQueue(global);
          else post("ALTEA_GET_BOOKING",{bookingId:b.id});
        });
      }}
    ]);
    if(preset.note&&$('.res-form textarea'))$('.res-form textarea').value=preset.note;
  }

  function restoreList(){
    if(!state.agentKey)return [];
    try{return JSON.parse(sessionStorage.getItem("res-open:"+state.agentKey)||"[]").filter(id=>state.alteaBookings.some(b=>b.id===id));}
    catch(_){return [];}
  }
  function remember(id,remove=false){
    if(!state.agentKey||!id)return;
    try{
      const ids=restoreList().filter(x=>x!==id);
      if(!remove)ids.unshift(id);
      sessionStorage.setItem("res-open:"+state.agentKey,JSON.stringify(ids.slice(0,MAX_PNR_TABS)));
    }catch(_){}
  }
  function retrieve(id,reference){
    const existing=Object.entries(state.sessions).find(([,s])=>s.alteaWorkspace?.booking&&
      (id?s.alteaWorkspace.booking.id===id:s.alteaWorkspace.booking.bookingReference===reference));
    if(existing)return loadSession(existing[0]);
    if(!isHomeSession()&&!createNewSession("booking"))return;
    post("ALTEA_GET_BOOKING",id?{bookingId:id}:{bookingReference:reference});
  }
  function commandDate(raw){
    if(/^\d{4}-\d\d-\d\d$/.test(raw))return time(raw)&&new Date(raw).toISOString().startsWith(raw)?raw:"";
    const m=/^(\d{1,2})([A-Z]{3})(\d{4})?$/.exec(raw);
    if(!m)return "";
    const month="JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC".split(" ").indexOf(m[2]);
    if(month<0)return "";
    const year=Number(m[3]||new Date().getFullYear());
    let d=new Date(Date.UTC(year,month,Number(m[1])));
    if(!m[3]&&isoDate(d)<isoDate(new Date()))d=new Date(Date.UTC(year+1,month,Number(m[1])));
    return d.getUTCMonth()===month&&d.getUTCDate()===Number(m[1])?d.toISOString().slice(0,10):"";
  }
  function command(raw){
    const line=upper(raw).trim().replace(/\s+/g," ");
    const invalid=()=>toast("Check command","RT ABC123 · AN 15MAR JFK ARN · HT STO 15MAR 7N · SM · RH · QT · DOC · TRF","warning");
    if(/^RT [A-Z0-9-]{2,80}$/.test(line))return retrieve("",line.slice(3));
    if(line==="QT"){loadSession(AMADEUS_HOME_SESSION);navigate("queues");return;}
    const target={SM:"services",RH:"history",DOC:"ticketing",TRF:"packagebuilder"}[line];
    if(target)return navigate(target);
    const [op,x,y,z]=line.split(" ");
    if(line.split(" ").length!==4)return invalid();
    if(op==="AN"&&commandDate(x)&&/^[A-Z]{3}$/.test(y)&&/^[A-Z]{3}$/.test(z)&&y!==z){
      if(!createNewSession("search"))return;
      state.search={origin:y,destination:z,departureDate:commandDate(x),tripType:"one_way"};
      render();$("#departureDate")?.focus();return;
    }
    if(op==="HT"&&commandDate(y)&&/^[A-Z]{3}$/.test(x)&&/^[1-9]\d?N$/.test(z)){
      if(!createNewSession("hotels"))return;
      state.hotelSearchDraft={...state.hotelSearchDraft,destination:x,checkInDate:commandDate(y),checkOutDate:new Date(time(commandDate(y))+parseInt(z,10)*day).toISOString().slice(0,10)};
      render();$("#stayIn74")?.focus();return;
    }
    invalid();
  }
  function runPresence(){
    const id=file().id,origin=key(),v=view();
    if(!id||document.hidden||!state.canWriteWork||v.nextPulse>Date.now())return;
    v.nextPulse=Date.now()+45000;
    call("PRESENCE",{bookingId:id},(result,error)=>{
      if(error)v.nextPulse=Date.now()+180000;
      v.presence=error?"Shared editing status unavailable":array(result?.others).length?"Also viewing · "+result.others.join(", "):"";
      if(result?.version&&key()===origin&&time(result.version)!==time(file().updatedAt))v.presence="This record changed · refresh before editing";
      if(key()===origin&&$("#res-presence"))$("#res-presence").textContent=v.presence;
    },true);
  }
  function updatePanel(){
    const node=$("#res-body");if(!node)return;
    if(state.activeView==="queues"){node.innerHTML=workItems(queue,true);return;}
    const v=view(),section=v.section;
    node.hidden=!section;
    node.innerHTML=({plan,records,assistant,finance,tasks:()=>workItems(v,false)})[section]?.()||"";
    for(const el of $$("[data-res='section']"))el.setAttribute("aria-pressed",String(el.dataset.key===section));
  }
  function show(section){
    const v=view();v.section=section;
    if(section==="tasks")refreshQueue();
    else updatePanel();
    if(section)$("#res-body")?.scrollIntoView?.({block:"nearest"});
  }
  function mount(){
    if(sessionUiSuspended)return;
    const b=file(),v=view(),global=state.activeView==="queues";
    if(global)main.innerHTML='<section class="view"><h1 class="res-heading">Reservations queues</h1></section>';
    const panel=document.createElement("section");panel.className="res-agent";
    const recent=isHomeSession()&&!global?restoreList().map(id=>button("retrieve","Resume "+state.alteaBookings.find(x=>x.id===id)?.bookingReference,`data-id="${escapeAttr(id)}"`)).join(""):"";
    const controls=`<form data-res-form="cmd" class="res-row">
      <input name="cmd" placeholder="RT ABC123 · AN 15MAR JFK ARN · QT" aria-label="Reservations command" maxlength="100" autocomplete="off">
      <button class="secondary">Go</button>${button("help","Commands")}${recent}</form>`;
    if(b.id&&!isHomeSession()){
      remember(b.id);
      const issues=alerts();
      const fields=[["PNR",b.bookingReference],["Status",b.status],["Payment",b.paymentStatus],["Tickets",b.ticketingStatus],["Departure",b.departureDate],["Recorded",recordedTotals(ws())]];
      panel.innerHTML=`<div class="res-meta">${fields.map(([k,n])=>`<div><small>${k}</small><strong>${escape(n||"—")}</strong></div>`).join("")}</div>
        <div id="res-presence" role="status">${escape(v.presence)}</div>
        ${issues.length?`<details class="res-warnings" ${state.activeView==="booking"?"open":""}><summary>${issues.length} to review · ${escape(issues[0].text)}</summary>
          ${issues.map((x,i)=>button("issue",x.text,`data-i="${i}"`)).join("")}</details>`:""}
        <div class="res-row">${Object.entries(sectionNames).map(([k,title])=>button("section",title,`data-key="${k}"`)).join("")}</div>
        <div id="res-body"></div>${controls}`;
    }else panel.innerHTML=controls+(global?'<div id="res-body"></div>':"");
    main.prepend(panel);
    const status=document.createElement("div");
    status.id="reservationHealth";status.setAttribute("role","status");
    main.prepend(status);
    updateDeskStatus();
    updatePanel();
    if(global&&!queue.items&&!queue.notice)refreshQueue(true);
    if(b.id)runPresence();
  }
  const previous=render;
  render=function renderAgentWorkspace(){if(sessionUiSuspended)return;previous();mount();};
  function ask(q){
    view().answer=assist(q,ws(),state.selectedOffer||state.selectedOrder,state.offers,alerts());
    const reply=$(".res-reply");if(reply)reply.textContent=view().answer;
  }
  main.addEventListener("submit",e=>{
    const type=e.target.dataset.resForm;
    if(!type)return;e.preventDefault();
    if(type==="cmd")command(e.target.elements.cmd.value);
    if(type==="ask")ask(e.target.elements.question.value);
  });
  main.addEventListener("change",e=>{
    const field=e.target.dataset.resFilter;if(!field)return;
    queue[field]=field==="filter"?e.target.value:e.target.checked;
    queue.offset=0;refreshQueue(true);
  });
  main.addEventListener("click",e=>{
    const el=e.target.closest("[data-res]");if(!el)return;
    const a=el.dataset.res,v=view(),global=state.activeView==="queues",scope=global?queue:v;
    if(a==="help")return openModal("Agent commands",table(["Command","Action"],[["RT ABC123","Retrieve reference"],["AN 15MAR JFK ARN","Prepare air search"],["HT STO 15MAR 7N","Prepare hotel search"],["SM","Seats"],["RH","History"],["QT","Queues"],["DOC","Documents"],["TRF","Package transfers"],["Ctrl / ⌘ + K","Focus commands"]])+"<p>Check dates, route and travelers before searching.</p>",[{label:"Close",close:true}]);
    if(a==="retrieve")return retrieve(el.dataset.id);
    if(a==="section")return show(v.section===el.dataset.key?"":el.dataset.key);
    if(a==="issue"){
      const issue=alerts()[Number(el.dataset.i)];if(!issue)return;
      if(issue.person)state.selectedPassengerId=issue.person;
      if(sectionNames[issue.screen])return show(issue.screen);
      v.section="";navigate(issue.screen);return;
    }
    if(a.startsWith("open-")){v.section="";navigate(a.slice(5));return;}
    if(a==="work-refresh"||a==="prev"||a==="next"){
      if(a!=="work-refresh")scope.offset=Math.max(0,(scope.offset||0)+(a==="next"?100:-100));
      return refreshQueue(global);
    }
    if(a==="statement"){
      const origin=key();v.finance=null;v.financeMessage="Checking Finance Control…";updatePanel();
      return call("FINANCE",{bookingId:file().id},(r,error)=>{
        v.finance=r;v.financeMessage=error||"";
        if(origin===key())updatePanel();
      });
    }
    if(a==="ask")return ask(el.textContent);
    if(a==="task")return workForm(a,scope.items[Number(el.dataset.row)]);
    if(["copy","link","split","service","add","scan"].includes(a))return workForm(a);
  });
  document.addEventListener("keydown",e=>{
    if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==="k"&&!$("#modalRoot .modal")){
      e.preventDefault();$('input[name="cmd"]')?.focus();
    }
  });
  // Mark data entry only. No payment fields or traveler details are written to browser storage.
  document.addEventListener("input",e=>{
    if(e.target.closest?.(".res-form")){e.target.closest(".res-form").dataset.edited="true";return;}
    if(isPnrSession()&&e.target.closest?.(".passenger-card,#orderForm,.modal-body,[id^='package']"))dirty.add(state.activeSessionId);
  });
  window.addEventListener("beforeunload",e=>{
    if(dirty.size||$(".res-form[data-edited]")||[...pending.values()].some(x=>x.write)){e.preventDefault();e.returnValue="";}
  });
  window.addEventListener("message",e=>{
    if(e.source!==window.parent||e.data?.source!==PARENT_SOURCE)return;
    const m=e.data,workspace=m.payload?.workspace||m.payload?.alteaWorkspace;
    if(workspace?.booking?.id&&workspace.booking.id===file().id){
      const v=view();delete v.finance;v.answer="";v.presence="";
      if(["ALTEA_BOOKING_UPDATED","ALTEA_PASSENGER_UPDATED","ALTEA_PASSENGER_CREATED","DUFFEL_ORDER_CREATED"].includes(m.type))dirty.delete(state.activeSessionId);
      updatePanel();
    }
  });
  agentTools={
    service:preset=>workForm("service",null,preset),
    close(id){
      if([...pending.values()].some(p=>p.session===id&&p.write)){toast("Save pending","Wait for acknowledgement before closing.","warning");return false;}
      if((dirty.has(id)||(id===state.activeSessionId&&$(".res-form[data-edited]")))&&!window.confirm("This tab has edited fields. Close and discard any unsaved changes?"))return false;
      if(id===state.activeSessionId&&$(".res-form"))closeModal();
      const target=id===state.activeSessionId?state:state.sessions[id];
      remember(target?.alteaWorkspace?.booking?.id,true);
      dirty.delete(id);
      for(const v of views.keys())if(v.startsWith(id+"|"))views.delete(v);
      return true;
    }
  };
  setInterval(()=>{if(file().id&&!sessionUiSuspended)runPresence();},45000);
  VIEW_TITLES.queues="Reservations queues";
  const queueLabel=$('.nav-item[data-view="queues"] .nav-label');if(queueLabel)queueLabel.textContent=VIEW_TITLES.queues;
  render();
})();
