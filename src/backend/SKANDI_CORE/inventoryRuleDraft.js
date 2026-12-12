// Inventory planning rules. These records are staff-maintained proposals,
// not live provider offers, calculated tax liability, or booking/refund rules.
// Persist under commercial.ruleDraft and operations.ruleDraft until the relevant
// downstream booking, finance and operations contracts have been verified.
const plain=value=>value!==null&&typeof value==="object"&&!Array.isArray(value);
const present=value=>value!==undefined&&value!==null&&value!=="";
const fail=message=>{throw new Error(message)};
const required=(value,label)=>{if(typeof value!=="string"||!value.trim()||value.length>300)fail("Enter "+label+".");return value.trim()};
const choice=(value,options,label)=>{if(!options.includes(value))fail("Choose "+label+".")};
const number=(value,min,max,label,integer=false)=>{
  if(typeof value!=="number"||!Number.isFinite(value)||value<min||value>max||(integer&&!Number.isInteger(value)))fail("Enter a valid "+label+".");
};
const optionalNumber=(value,min,max,label,integer=false)=>{if(present(value))number(value,min,max,label,integer)};
const currency=value=>{if(typeof value!=="string"||!/^[A-Z]{3}$/.test(value))fail("Choose a three-letter currency code.")};
const market=value=>{if(typeof value!=="string"||!/^(ALL|[A-Z]{2})$/.test(value))fail("Choose a market.")};
function date(value,label){
  if(!present(value))return;
  if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(value))fail("Enter a valid "+label+".");
  const stamp=Date.parse(value+"T00:00:00Z");
  if(!Number.isFinite(stamp)||new Date(stamp).toISOString().slice(0,10)!==value)fail("Enter a valid "+label+".");
}
function dates(row){
  date(row.validFrom,"start date");date(row.validTo,"end date");
  if(row.validFrom&&row.validTo&&row.validFrom>row.validTo)fail("End date cannot precede start date.");
}
function rows(value,label){
  if(value===undefined||value===null)return [];
  if(!Array.isArray(value)||value.length>100||value.some(row=>!plain(row)))fail("Enter valid "+label+" rows (maximum 100).");
  return value;
}
const passCategories=["ALL","ADULT","CHILD","INFANT","PRIVATE_GROUP"];
const priceBases=["PER_PERSON","PER_BOOKING","PER_NIGHT","PER_ROOM","PER_VEHICLE","PER_TICKET","PER_ITEM"];
const weekdays=["MON","TUE","WED","THU","FRI","SAT","SUN"];
function noDuplicate(keys,key,label){
  if(keys.has(key))fail("Duplicate "+label+".");
  keys.add(key);
}
export function validateCommercialRuleDraft(draft){
  if(draft==null)return;
  if(!plain(draft))fail("Commercial planning rules must be structured.");
  const priceRows=rows(draft.prices,"price rule"),codes=new Set();
  for(const row of priceRows){
    noDuplicate(codes,required(row.code,"price rule code").toUpperCase(),"price rule code");
    market(row.market);currency(row.currency);choice(row.passenger,passCategories,"passenger category");
    choice(row.basis,priceBases,"price basis");dates(row);
    number(row.sellingPrice,0,1e9,"selling price");
    optionalNumber(row.supplierCost,0,1e9,"supplier cost");
  }
  const tiers=new Set();
  for(const row of rows(draft.cancellation,"cancellation rule")){
    choice(row.owner,["CUSTOMER","SUPPLIER"],"cancellation rule owner");
    choice(row.event,["CANCEL","NO_SHOW"],"cancellation event");
    number(row.chargePercent,0,100,"cancellation percentage");
    if(row.event==="CANCEL")number(row.minimumHoursBefore,0,87600,"hours before service",true);
    const key=row.owner+":"+row.event+":"+(row.event==="NO_SHOW"?"":row.minimumHoursBefore);
    noDuplicate(tiers,key,"cancellation threshold");
  }
  for(const owner of ["CUSTOMER","SUPPLIER"]){
    const cancellations=(draft.cancellation||[]).filter(row=>row.owner===owner&&row.event==="CANCEL");
    if(cancellations.length&&!cancellations.some(row=>row.minimumHoursBefore===0))fail("Add a zero-hour cancellation tier for "+owner.toLowerCase()+" rules.");
    const ordered=[...cancellations].sort((a,b)=>a.minimumHoursBefore-b.minimumHoursBefore);
    for(let i=1;i<ordered.length;i++)if(ordered[i].chargePercent>ordered[i-1].chargePercent)fail("Cancellation charges cannot increase as notice becomes longer.");
  }
  const adjustments=new Set();
  for(const row of rows(draft.adjustments,"tax or commission rule")){
    noDuplicate(adjustments,required(row.code,"adjustment rule code").toUpperCase(),"adjustment rule code");
    choice(row.kind,["TAX","COMMISSION","FEE"],"adjustment type");market(row.market);
    choice(row.method,["PERCENT","FIXED"],"calculation method");dates(row);
    choice(row.basis,["SELLING_PRICE","SUPPLIER_COST","PER_BOOKING","PER_PERSON"],"calculation basis");
    if(row.method==="PERCENT"){
      choice(row.basis,["SELLING_PRICE","SUPPLIER_COST"],"percentage calculation basis");
      number(row.amount,0,100,"adjustment percentage");
    }else{
      choice(row.basis,["PER_BOOKING","PER_PERSON"],"fixed amount calculation basis");
      currency(row.currency);number(row.amount,0,1e9,"fixed adjustment amount");
    }
  }
}
export function validateOperationalRuleDraft(draft,type){
  if(draft==null)return;
  if(!plain(draft))fail("Operating rules must be structured.");
  const schedules=rows(draft.schedules,"schedule");
  const seen=new Set();
  for(const row of schedules){
    noDuplicate(seen,required(row.code,"schedule code").toUpperCase(),"schedule code");
    dates(row);
    if(!Array.isArray(row.weekdays)||!row.weekdays.length||row.weekdays.some(day=>!weekdays.includes(day))||new Set(row.weekdays).size!==row.weekdays.length)fail("Select the operating weekdays.");
    if(typeof row.localTime!=="string"||!/^([01]\d|2[0-3]):[0-5]\d$/.test(row.localTime))fail("Enter a valid local start time.");
    const zone=required(row.timezone,"schedule timezone");
    try{new Intl.DateTimeFormat("en",{timeZone:zone})}catch(_){fail("Enter a valid IANA timezone.")}
    optionalNumber(row.minimumParticipants,0,100000,"minimum participants",true);
    optionalNumber(row.maximumParticipants,1,100000,"maximum participants",true);
    if(present(row.minimumParticipants)&&present(row.maximumParticipants)&&row.minimumParticipants>row.maximumParticipants)fail("Minimum participants cannot exceed maximum participants.");
    optionalNumber(row.bookingCutoffMinutes,0,525600,"booking cutoff in minutes",true);
  }
  if(draft.staffing!=null){
    if(type!=="TRANSFER"||!plain(draft.staffing))fail("Transfer staffing rules require a transfer record.");
    const row=draft.staffing;
    choice(row.operation,["SKANDI_OWN_BUS","CONTRACTED_OPERATOR","OTHER"],"transfer operation");
    choice(row.driverRequirement,["REQUIRED","SUPPLIER_MANAGED"],"driver requirement");
    choice(row.hostRequirement,["REQUIRED","RECOMMENDED","NOT_REQUIRED"],"host requirement");
    if(row.operation==="SKANDI_OWN_BUS"){
      if(row.driverRequirement!=="REQUIRED"||row.missingDriverAlertMinutes!==120||!["REQUIRED","RECOMMENDED"].includes(row.hostRequirement)||row.hostAbsenceAcknowledgement!==true)fail("SKANDI buses require a driver, a 120-minute alert, and OPS acknowledgement when a host is absent.");
    }
    if(row.operation==="CONTRACTED_OPERATOR"){
      if(row.driverRequirement!=="SUPPLIER_MANAGED"||row.hostRequirement!=="REQUIRED"||row.hostAbsenceAcknowledgement!==false||row.missingDriverAlertMinutes!==240||row.missingHostAlertMinutes!==120)fail("Contracted buses require supplier driver and vehicle details four hours before departure and a SKANDI Host two hours before departure. Host absence cannot be approved.");
    }
    optionalNumber(row.missingDriverAlertMinutes,1,10080,"driver alert in minutes",true);
    optionalNumber(row.missingHostAlertMinutes,1,10080,"host alert in minutes",true);
    if(typeof row.hostAbsenceAcknowledgement!=="boolean")fail("Specify the host absence acknowledgement rule.");
  }
}
// Preview only: charges are based on the supplied amount and rule, not a
// determination of refundable amounts, package law or actual booking terms.
export function cancellationChargePreview(rules,owner,event,hoursBefore,amount){
  validateCommercialRuleDraft({cancellation:rules});
  choice(owner,["CUSTOMER","SUPPLIER"],"cancellation rule owner");
  choice(event,["CANCEL","NO_SHOW"],"cancellation event");
  number(amount,0,1e9,"preview amount");
  if(event==="CANCEL")number(hoursBefore,0,87600,"hours before service");
  const match=rules.filter(row=>row.owner===owner&&row.event===event&&(event==="NO_SHOW"||row.minimumHoursBefore<=hoursBefore)).sort((a,b)=>(b.minimumHoursBefore||0)-(a.minimumHoursBefore||0))[0];
  return match?{chargePercent:match.chargePercent,unroundedCharge:amount*match.chargePercent/100}:null;
}

// Explicit staff promotion of ONE saved proposal into the existing dated
// inventory contract. Never infer market applicability, missing prices, costs
// or capacity, never modify an existing departure, and start stopped for review.
export function composeOwnedTourDeparture(record,serviceDate,selection){
  const type=record.entity_type;
  if(!["GUIDED_TOUR","ACTIVITY"].includes(type)||record.source!=="SKANDI"||(type==="GUIDED_TOUR"&&record.details?.tourType!=="SKANDI_GUIDED"))fail("Only an explicitly SKANDI-guided tour or SKANDI-owned activity can use this departure setup.");
  if(record.active===false||!["REVIEW","PUBLISHED"].includes(record.status))fail("The tour must be active and reviewed before creating a departure.");
  date(serviceDate,"service date");if(!serviceDate)fail("Choose the departure date.");
  const commercial=record.commercial?.ruleDraft,operations=record.operations?.ruleDraft;
  validateCommercialRuleDraft(commercial);validateOperationalRuleDraft(operations,type);
  const price=(commercial?.prices||[]).find(row=>row.code===selection.priceCode);
  const schedule=(operations?.schedules||[]).find(row=>row.code===selection.scheduleCode);
  const validOn=row=>(!row.validFrom||row.validFrom<=serviceDate)&&(!row.validTo||row.validTo>=serviceDate);
  if(!price||price.market!=="ALL"||price.passenger!=="ALL"||price.basis!=="PER_PERSON"||!validOn(price))fail("Select a valid all-market, all-passenger per-person price proposal. The current dated inventory has no market-specific price dimension.");
  if(!present(price.supplierCost))fail("Confirm the actual supplier cost in the proposal; explicitly enter zero if there is no supplier cost.");
  if(price.sellingPrice<=0)fail("Enter a positive flat per-person selling price before staging a departure.");
  if(record.commercial?.currency&&record.commercial.currency!==price.currency)fail("The proposal must use the existing settlement currency.");
  if(!schedule||!validOn(schedule)||!present(schedule.maximumParticipants))fail("Select a valid schedule with a confirmed maximum participant count.");
  if(present(record.operations?.maximum)&&schedule.maximumParticipants>Number(record.operations.maximum))fail("Schedule capacity exceeds the confirmed product maximum.");
  if(present(record.operations?.minimum)&&(!present(schedule.minimumParticipants)||schedule.minimumParticipants<Number(record.operations.minimum)))fail("Confirm the schedule minimum at or above the product minimum.");
  const weekday=["SUN","MON","TUE","WED","THU","FRI","SAT"][new Date(serviceDate+"T00:00:00Z").getUTCDay()];
  if(!schedule.weekdays.includes(weekday))fail("The selected date is not an operating weekday for this schedule.");
  if(record.details?.timezone&&record.details.timezone!==schedule.timezone)fail("The schedule timezone must match the tour timezone.");
  if(!present(schedule.bookingCutoffMinutes)||schedule.bookingCutoffMinutes%60!==0)fail("Set a booking cutoff in whole hours in the schedule proposal; dated inventory stores whole hours.");
  return {
    inventoryType:type,serviceDate,startTime:schedule.localTime,
    capacityTotal:schedule.maximumParticipants,held:0,sold:0,overbookingLimit:0,waitlistLimit:0,
    currency:price.currency,priceBasis:"PER_PERSON",supplierCost:price.supplierCost,publicPrice:price.sellingPrice,
    adultPrice:price.sellingPrice,childPrice:price.sellingPrice,infantPrice:price.sellingPrice,privatePrice:0,
    bookingCutoffHours:schedule.bookingCutoffMinutes/60,stopSale:true,blackout:false,status:"STOP_SALE",
    payload:{proposalOrigin:{priceCode:price.code,scheduleCode:schedule.code,timezone:schedule.timezone,minimumParticipants:schedule.minimumParticipants??null,activation:"STAFF_REVIEW_REQUIRED"}}
  };
}


// Same dated inventory contract used by ALTEA package-transfer matching.
// This is an explicit staging operation for a SKANDI-operated inbound service,
// not a booking, price release, staffing assignment or supplier commitment.
export function composeOwnedTransferDeparture(record,serviceDate,selection){
  const d=record.details||{},c=record.commercial||{},o=record.operations||{};
  if(record.entity_type!=="TRANSFER"||!["SKANDI","SKANDI_OWN_TRANSFER_SERVICE"].includes(record.source)||o.ruleDraft?.staffing?.operation!=="SKANDI_OWN_BUS")fail("Only explicitly SKANDI-operated transfers can use this proposal.");
  if(d.direction!=="INBOUND"||c.priceBasis!=="PER_PERSON_ONE_WAY")fail("Choose an inbound transfer with an existing per-person one-way pricing contract.");
  if(!/^[A-Z]{3}$/.test(d.airportIata||"")||!(d.areaId||d.destinationId)||!textPresent(d.meetingPoint))fail("Confirm the airport, destination and meeting point first.");
  if(!Number.isSafeInteger(d.vehicleCapacity)||d.vehicleCapacity<1)fail("Enter the confirmed vehicle capacity.");
  // Adapt only the already ownership-validated in-memory proposal to the shared tour calculation.
  const composed=composeOwnedTourDeparture({...record,entity_type:"GUIDED_TOUR",source:"SKANDI",details:{...d,tourType:"SKANDI_GUIDED"},operations:{...o,ruleDraft:{...o.ruleDraft,staffing:undefined}}},serviceDate,selection);
  validateOperationalRuleDraft(o.ruleDraft,"TRANSFER");
  if(composed.capacityTotal>d.vehicleCapacity)fail("Schedule capacity cannot exceed the vehicle capacity.");
  if(composed.publicPrice<=0||composed.currency!==c.currency)fail("Choose a positive price in the existing transfer settlement currency.");
  return {...composed,inventoryType:"TRANSFER",priceBasis:"PER_PERSON_ONE_WAY",payload:{proposalOrigin:{...composed.payload.proposalOrigin,serviceType:"TRANSFER",staffingReviewRequired:true}}};
}
function textPresent(value){return typeof value==="string"&&!!value.trim()}
