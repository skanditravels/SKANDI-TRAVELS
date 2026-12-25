// Preserve legacy baggage and airport guide shapes. Numeric allowances are
// authored explicitly; do not infer a limit from narrative or route exceptions.
const obj=v=>v&&typeof v==="object"&&!Array.isArray(v)?v:{};
const present=v=>v!==undefined&&v!==null&&v!=="";
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
export function parseGuideValue(value){
  if(typeof value==="string"){try{return JSON.parse(value)}catch(_){return value}}
  return value;
}
export function airportGuideRows(value){
  const parsed=parseGuideValue(value);
  return Array.isArray(parsed)?parsed.map(parseGuideValue):parsed;
}
export const AIRPORT_ARRAY_GUIDES=["terminalsJson","runwaysJson","transportJson","foodDrinksJson","lostFoundJson","quickFactsJson","sourceUrlsJson"];
export const AIRPORT_SERVICE_ALIASES={wifi:"wifiInfo",accessibility:"accessibilityInfo"};
const AIRPORT_TEXT_GUIDES=["lounges","airportHotels"];
export const AIRPORT_TERMINAL_SERVICES=["foodDrinksJson",...AIRPORT_TEXT_GUIDES,"shopsJson","amenitiesJson"];

export function airportServiceDetails(value={}){
  const details={...obj(value)};
  for(const [key,alias] of Object.entries(AIRPORT_SERVICE_ALIASES)){
    if(!own(details,key)&&present(details[alias]))details[key]=details[alias];
    // Suppress empty/equivalent compatibility aliases, retaining genuinely
    // different historical evidence for explicit reconciliation.
    if(own(details,alias)&&(!present(details[alias])||!own(details,key)||JSON.stringify(details[key])===JSON.stringify(details[alias])))delete details[alias];
  }
  return details;
}

export function airportGuideDetails(row={}){
  const details=airportServiceDetails(row.inventory_details);
  for(const key of AIRPORT_ARRAY_GUIDES)if(!own(details,key)&&row[key]!=null)details[key]=airportGuideRows(row[key]);
  for(const key of AIRPORT_TEXT_GUIDES)if(!own(details,key)&&row[key]!=null)details[key]=parseGuideValue(row[key]);
  if(!own(details,"contactUrl")&&row.contactUrl!=null)details.contactUrl=row.contactUrl;
  return details;
}
export function airportGuidePatch(details={},existing={}){
  const patch={},old=airportGuideDetails(existing);
  details=reconcileAirportServiceGuides(details,existing);
  validateAirportServiceTerminals({...old,...details},old);
  for(const key of AIRPORT_ARRAY_GUIDES){
    if(!own(details,key)||JSON.stringify(airportGuideRows(details[key]))===JSON.stringify(airportGuideRows(old[key])))continue;
    const rows=airportGuideRows(details[key]);
    if(!Array.isArray(rows))throw new Error("Airport guide lists must contain individual entries.");
    const publicRows=key==="foodDrinksJson"?projectAirportServiceRows(rows):rows;
    patch[key]=publicRows.map(row=>typeof row==="string"?row:JSON.stringify(row));
  }
  for(const key of AIRPORT_TEXT_GUIDES){
    if(!own(details,key)||JSON.stringify(parseGuideValue(details[key]))===JSON.stringify(parseGuideValue(old[key])))continue;
    const publicRows=projectAirportServiceRows(details[key],[],key==="airportHotels"?"hotel":"lounge");
    patch[key]=publicRows==null?null:typeof publicRows==="string"?publicRows:JSON.stringify(publicRows);
  }
  if(own(details,"contactUrl")&&details.contactUrl!==old.contactUrl)patch.contactUrl=details.contactUrl||null;
  return patch;
}

function airportServiceRows(value){
  const parsed=airportGuideRows(value);
  if(Array.isArray(parsed))return parsed;
  return parsed&&typeof parsed==="object"?[parsed]:[];
}

function validateAirportServiceTerminals(details,old){
  const terminals=new Set(terminalChoices({inventory_details:details}).map(row=>row.code));
  const previous=new Set(terminalChoices({inventory_details:old}).map(row=>row.code));
  for(const key of AIRPORT_TERMINAL_SERVICES){
    const saved=airportServiceRows(old[key]);
    for(const [index,row] of airportServiceRows(details[key]).entries()){
      const terminal=typeof row?.terminal==="string"?row.terminal.trim():"";
      if(!terminal||terminals.has(terminal))continue;
      const previouslyUnresolved=!previous.has(terminal)&&
        (saved[index]?.terminal===row.terminal||saved.some(item=>JSON.stringify(item)===JSON.stringify(row)));
      if(!previouslyUnresolved)throw new Error("Choose an existing airport terminal for each linked service before saving.");
    }
  }
}

const SERVICE_DAYS=["MON","TUE","WED","THU","FRI","SAT","SUN"];
const SERVICE_CLOCK=/^([01]\d|2[0-3]):[0-5]\d$/;
const SERVICE_SECTIONS={foodDrinksJson:"Dining",lounges:"Lounge",airportHotels:"Airport hotel",shopsJson:"Shop",amenitiesJson:"Amenity"};
const sameGuide=(a,b)=>JSON.stringify(a??null)===JSON.stringify(b??null);
function serviceDate(value){
 if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
 const stamp=Date.parse(value+"T00:00:00Z");
 return Number.isFinite(stamp)&&new Date(stamp).toISOString().slice(0,10)===value;
}
function validateHoursPeriod(row){
 if(!row||typeof row!=="object"||!["OPEN","CLOSED","24_HOURS"].includes(row.status))throw new Error("Choose a service opening status.");
 if(row.status==="OPEN"&&(!SERVICE_CLOCK.test(row.opens||"")||!SERVICE_CLOCK.test(row.closes||"")||row.opens===row.closes))throw new Error("Enter distinct local opening and closing times, or choose 24 hours.");
}
export function airportHoursDescription(schedule){
 if(!schedule||typeof schedule!=="object")return "";
 const format=row=>row.status==="CLOSED"?"Closed":row.status==="24_HOURS"?"24 hours":row.opens+"–"+row.closes+(row.closes<row.opens?" (next day)":"");
 const weekly=(Array.isArray(schedule.weekly)?schedule.weekly:[]).map(row=>(row.days||[]).map(day=>day[0]+day.slice(1).toLowerCase()).join(", ")+": "+format(row));
 const exceptions=(Array.isArray(schedule.exceptions)?schedule.exceptions:[]).map(row=>row.date+": "+format(row));
 return [...weekly,...exceptions.map(value=>"Exception "+value)].join("; ");
}
function validateServiceHours(schedule){
 if(!schedule||typeof schedule!=="object"||Array.isArray(schedule)||!Array.isArray(schedule.weekly)||!Array.isArray(schedule.exceptions)||schedule.weekly.length>7||schedule.exceptions.length>100)throw new Error("Enter a structured weekly service schedule.");
 const days=new Set(),dates=new Set();
 for(const row of schedule.weekly){
  validateHoursPeriod(row);
  if(!Array.isArray(row.days)||!row.days.length)throw new Error("Choose the opening days.");
  for(const day of row.days){if(!SERVICE_DAYS.includes(day)||days.has(day))throw new Error("Assign each weekday only once.");days.add(day)}
 }
 for(const row of schedule.exceptions){
  validateHoursPeriod(row);
  if(!serviceDate(row.date)||dates.has(row.date))throw new Error("Choose distinct valid exception dates.");dates.add(row.date);
 }
 if(!days.size&&!dates.size)throw new Error("Enter opening hours or use the existing narrative opening-hours field.");
}
export function reconcileAirportServiceGuides(details={},previous={}){
 const old=airportGuideDetails(previous),next={...details};
 for(const key of AIRPORT_TERMINAL_SERVICES){
  if(!Object.prototype.hasOwnProperty.call(next,key)||sameGuide(airportGuideRows(next[key]),airportGuideRows(old[key])))continue;
  const rows=airportGuideRows(next[key]);
  if(!Array.isArray(rows)){if(["shopsJson","amenitiesJson"].includes(key))throw new Error("Enter individual airport service records.");continue}
  if(rows.length>500)throw new Error("Use no more than 500 entries in one airport service category.");
  const before=airportServiceRows(old[key]);
  next[key]=rows.map(row=>{
   if(before.some(prior=>sameGuide(prior,row)))return row;
   if(!row||typeof row!=="object"||Array.isArray(row))return row;
   const prior=before.find(item=>item&&typeof item==="object"&&item.name===row.name&&item.terminal===row.terminal);
   if((["shopsJson","amenitiesJson"].includes(key)||row.hoursSchedule||row.propertyId||row.operatingAirlineId)&&!(typeof row.name==="string"&&row.name.trim())&&!row.propertyId)throw new Error("Enter a name for the airport service.");
   if(row.website&&row.website!==prior?.website){let url;try{url=new URL(row.website)}catch(_){}if(!url||!["https:","http:"].includes(url.protocol)||url.username||url.password)throw new Error("Enter a valid public service website.");}
   if(row.hoursSchedule&&!sameGuide(row.hoursSchedule,prior?.hoursSchedule)){validateServiceHours(row.hoursSchedule);}
   return row.hoursSchedule?{...row,openingHours:airportHoursDescription(row.hoursSchedule)}:row;
  });
 }
 validateAirportServiceTerminals({...old,...next},old);
 return next;
}
export function airportServiceFindings(details={}){
 const terminals=new Set(terminalChoices({inventory_details:details}).map(t=>t.code)),issues=[];
 for(const key of AIRPORT_TERMINAL_SERVICES)for(const row of airportServiceRows(details[key])){
  if(!row||typeof row!=="object")continue;
  const name=row.name||SERVICE_SECTIONS[key];
  if(row.terminal&&!terminals.has(String(row.terminal).trim()))issues.push({fieldPath:"details."+key,issue:name+" refers to a missing or ambiguous terminal."});
  if(row.hoursSchedule)try{validateServiceHours(row.hoursSchedule)}catch(error){issues.push({fieldPath:"details."+key,issue:name+": "+error.message});}
 }
 return issues;
}
// Linked references are resolved only against the already public inventory.
export function projectAirportServiceRows(value,records=[],kind=""){
 const parsed=airportGuideRows(value);
 if(!Array.isArray(parsed)){
  if(parsed&&typeof parsed==="object"&&(parsed.propertyId||parsed.operatingAirlineId||parsed.hoursSchedule))return projectAirportServiceRows([parsed],records,kind)[0]||null;
  return parsed;
 }
 const publicById=new Map(records.map(record=>[String(record.id??record.ID),record]));
 return parsed.flatMap(row=>{
  if(!row||typeof row!=="object"||Array.isArray(row))return [row];
  const {hoursSchedule,propertyId,operatingAirlineId,...result}=row;
  if(propertyId&&kind==="hotel"){
   const property=publicById.get(String(propertyId));if(!property)return [];
   result.name=property.name||property.title||result.name;
  }
  if(operatingAirlineId&&kind==="lounge"){
   const airline=publicById.get(String(operatingAirlineId));if(airline)result.operator=airline.name||airline.title||result.operator;
   else delete result.operator;
  }
  if(hoursSchedule)try{validateServiceHours(hoursSchedule);result.openingHours=airportHoursDescription(hoursSchedule)}catch(_){}
  return [result];
 });
}

const BAG_KEYS=["under_seat_bag","overhead_carry_on","checked_bag"];
const ALIASES={under_seat_bag:"underSeatBag",overhead_carry_on:"overheadCarryOn",checked_bag:"checkedBag"};
function limit(value,label,min,max,integer=false){
  if(!present(value))return null;
  if(typeof value!=="number"||!Number.isFinite(value)||value<min||value>max||(integer&&!Number.isInteger(value)))throw new Error("Enter a valid "+label+".");
  return value;
}
export function formatBaggageLimit(rule){
  if(!rule||typeof rule!=="object"||Array.isArray(rule))throw new Error("Choose a structured baggage allowance.");
  if(!["NOT_INCLUDED","PIECES","TOTAL_WEIGHT","UNKNOWN"].includes(rule.mode))throw new Error("Choose the baggage allowance basis.");
  const pieces=limit(rule.pieces,"baggage piece count",1,99,true);
  const weight=limit(rule.weightKg,"baggage weight",0.01,500);
  const maxPiece=limit(rule.maxPieceKg,"maximum piece weight",0.01,500);
  const length=limit(rule.lengthCm,"baggage length",0.01,1000);
  const width=limit(rule.widthCm,"baggage width",0.01,1000);
  const height=limit(rule.heightCm,"baggage height",0.01,1000);
  const linear=limit(rule.linearCm,"combined dimensions",0.01,3000);
  const dimensions=[length,width,height].filter(v=>v!==null);
  if(dimensions.length&&dimensions.length!==3)throw new Error("Enter all three baggage dimensions or leave them unset.");
  if(rule.mode==="PIECES"&&pieces===null)throw new Error("Enter the number of included baggage pieces.");
  if(rule.mode==="TOTAL_WEIGHT"&&weight===null)throw new Error("Enter the total baggage weight.");
  let text=rule.mode==="NOT_INCLUDED"?"Not included":rule.mode==="UNKNOWN"?"Not confirmed":rule.mode==="TOTAL_WEIGHT"?weight+" kg total":pieces+(pieces===1?" piece":" pieces")+(weight!==null?" × "+weight+" kg":"");
  if(["PIECES","TOTAL_WEIGHT"].includes(rule.mode)){
    if(maxPiece!==null)text+="; maximum "+maxPiece+" kg per piece";
    if(dimensions.length===3)text+="; "+dimensions.join(" × ")+" cm";
    if(linear!==null)text+="; combined dimensions "+linear+" cm";
  }
  if(typeof rule.notes==="string"&&rule.notes.trim())text+=". "+rule.notes.trim().slice(0,800);
  return text;
}
// A code is stable only when explicitly assigned by staff; never match unrelated
// legacy products by guessing from marketing names.
export function fareFamilyChoices(value){
  const parsed=parseGuideValue(value);
  return Array.isArray(parsed)?parsed.filter(row=>row&&typeof row==="object"&&typeof row.code==="string"&&row.code.trim()&&typeof row.name==="string"&&row.name.trim()).map(row=>({code:row.code.trim(),name:row.name.trim(),cabin:row.cabin||""})):[];
}
// Optional route rules are operator-owned. Never derive times from prose.
export function guideDepartureRules(rows){
  if(!Array.isArray(rows)||rows.length>100)throw new Error("Use up to 100 departure rules per airline.");
  const date=s=>typeof s==="string"&&/^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
  const result=[];
  for(const raw of rows){
    const {origin,destination,from,until,sourceUrl}=obj(raw);
    if(![origin,destination].every(v=>typeof v==="string"&&/^[A-Z]{3}$/.test(v))||origin===destination||
      !date(from)||!date(until)||until<from)throw new Error("Enter two different IATA airports and a valid departure date range.");
    if(typeof sourceUrl!=="string"||!/^https:\/\/[^\s]+$/i.test(sourceUrl)||sourceUrl.length>1500)throw new Error("Add the public airline source for this departure rule.");
    const url=new URL(sourceUrl);
    if(url.username||url.password||url.search||url.hash)throw new Error("Use a public airline URL without query parameters or fragments.");
    const rule={origin,destination,from,until,sourceUrl:url.href};
    if(result.some(r=>r.origin===origin&&r.destination===destination&&from<=r.until&&until>=r.from))throw new Error("Resolve overlapping departure dates for this route.");
    let count=0;
    for(const field of ["online","arrival","drop","boarding","gate"]){
      if(!present(raw[field]))continue;
      rule[field]=limit(raw[field],"minutes before departure",1,10080,true);
      count++;
    }
    if(!count||rule.gate>rule.boarding||rule.gate>rule.drop||rule.drop>rule.arrival||rule.boarding>rule.arrival||rule.gate>rule.arrival||rule.drop>rule.online||rule.gate>rule.online)
      throw new Error("Check the order of airport timings and enter at least one deadline.");
    result.push(rule);
  }
  return result;
}

export function reconcileAirlineGuide(details={},previous={}){
  const next={...details},old=obj(previous.inventory_details);
  const changed=key=>own(next,key)&&JSON.stringify(parseGuideValue(next[key]))!==JSON.stringify(parseGuideValue(own(old,key)?old[key]:previous[key==="baggageAllowance"?"baggageAllowence":key]));
  if(changed("departureRules"))next.departureRules=guideDepartureRules(next.departureRules);
  if(!changed("baggageAllowance")&&!changed("ticketTypesJson"))return next;
  const tickets=own(next,"ticketTypesJson")?next.ticketTypesJson:old.ticketTypesJson??previous.ticketTypesJson;
  const ticketRows=parseGuideValue(tickets);
  if(Array.isArray(ticketRows))for(const row of ticketRows){
    if(row&&typeof row==="object"&&present(row.code)&&(!String(row.code).trim()||typeof row.name!=="string"||!row.name.trim()))throw new Error("Enter a marketing name for each coded fare family.");
  }
  const families=fareFamilyChoices(tickets),codes=new Set();
  for(const item of families){
    const code=item.code.toUpperCase();
    if(!/^[A-Z0-9][A-Z0-9._-]{0,79}$/.test(code)||codes.has(code))throw new Error("Fare family codes must be unique system codes.");
    codes.add(code);
  }
  const bag= parseGuideValue(own(next,"baggageAllowance")?next.baggageAllowance:old.baggageAllowance??previous.baggageAllowence);
  if(!Array.isArray(bag))return next;
  let edited=false;
  const cabins=bag.map(cabin=>{
    if(!cabin||typeof cabin!=="object"||!Array.isArray(cabin.fares))return cabin;
    return {...cabin,fares:cabin.fares.map(fare=>{
      if(!fare||typeof fare!=="object")return fare;
      let result=fare;
      if(fare.fareFamilyCode){
        const family=families.find(item=>item.code===fare.fareFamilyCode);
        if(!family)throw new Error("A baggage allowance links to a missing fare family. Relink it before saving.");
        if(fare.name!==family.name){result={...result,name:family.name};edited=true}
      }
      const structured=obj(fare.structuredAllowance);
      if(Object.keys(structured).length){
        const allowance={...obj(fare.baggage_allowance??fare.baggageAllowance)};
        for(const key of BAG_KEYS){
          if(!own(structured,key)||structured[key]==null)continue;
          const formatted=formatBaggageLimit(structured[key]);
          if(allowance[key]!==formatted){allowance[key]=formatted;delete allowance[ALIASES[key]];edited=true}
        }
        result={...result,baggage_allowance:allowance};
      }
      return result;
    })};
  });
  if(edited||changed("baggageAllowance"))next.baggageAllowance=cabins;
  return next;
}

export function terminalChoices(row={}){
  const list=airportGuideRows(airportGuideDetails(row).terminalsJson);
  if(!Array.isArray(list))return [];
  const result=[];
  for(const terminal of list){
    if(!terminal||typeof terminal!=="object"||Array.isArray(terminal))continue;
    const code=typeof terminal.terminal==="string"?terminal.terminal.trim():"";
    if(!code)continue;
    result.push({code,name:typeof terminal.name==="string"?terminal.name.trim():"",arrivalHall:typeof terminal.arrivalHall==="string"?terminal.arrivalHall:"",meetingPoint:typeof terminal.meetingPoint==="string"?terminal.meetingPoint:"",accessInstructions:typeof terminal.accessInstructions==="string"?terminal.accessInstructions:""});
  }
  return result.filter(row=>result.filter(other=>other.code===row.code).length===1);
}

// One canonical assignment list on the airport record, keyed by an existing
// terminal identifier. Airline IDs are references, never copied names/codes.
export function validateTerminalAirlineAssignments(details={},previous={},airlines=[]){
  const old=airportGuideDetails(previous),assignments=details.terminalAirlineAssignments;
  if(assignments===undefined&&old.terminalAirlineAssignments===undefined)return;
  if(assignments===undefined)throw new Error("Retain the terminal airline assignments or explicitly remove them.");
  if(!Array.isArray(assignments)||assignments.length>200)throw new Error("Enter valid terminal airline assignments.");
  const terminals=new Set(terminalChoices({inventory_details:details}).map(row=>row.code));
  const known=new Map(airlines.map(row=>[String(row.ID??row.id),row]));
  const prior=Array.isArray(old.terminalAirlineAssignments)?old.terminalAirlineAssignments:[];
  const codes=new Set();
  for(const row of assignments){
    if(!row||typeof row!=="object"||Array.isArray(row)||typeof row.terminalCode!=="string"||!terminals.has(row.terminalCode)||codes.has(row.terminalCode))throw new Error("Select a unique existing airport terminal for each airline assignment. Remove or reassign links for renamed or deleted terminals.");
    codes.add(row.terminalCode);
    if(!Array.isArray(row.airlineIds)||!row.airlineIds.length||row.airlineIds.length>500||new Set(row.airlineIds).size!==row.airlineIds.length)throw new Error("Choose distinct airlines for each terminal.");
    const previousIds=prior.find(item=>item?.terminalCode===row.terminalCode)?.airlineIds||[];
    for(const id of row.airlineIds){
      if(typeof id!=="string"||!id.trim()||id.length>160||id!==id.trim())throw new Error("Choose an airline from Inventory Control.");
      const airline=known.get(id);
      // Allow a previously assigned inactive/missing airline to remain until
      // staff review it. Public projection never displays an unresolved link.
      if((!airline||airline.active===false)&&!previousIds.includes(id))throw new Error("Choose an existing active airline from Inventory Control.");
    }
  }
}
export function publicTerminalAirlines(row={},publishedAirlines=[]){
  const details=airportGuideDetails(row);
  const assignments=Array.isArray(details.terminalAirlineAssignments)?details.terminalAirlineAssignments:[];
  const terminals=terminalChoices(row);
  const byId=new Map(publishedAirlines.filter(a=>a.active!==false&&a.customer_visible!==false&&a.customerVisible!==false&&(!a.status||a.status==="PUBLISHED")).map(a=>[String(a.id??a.ID),a]));
  const result=[];
  for(const terminal of terminals){
    const rows=assignments.filter(a=>a?.terminalCode===terminal.code);
    if(rows.length!==1||!Array.isArray(rows[0].airlineIds))continue;
    const airlines=[...new Set(rows[0].airlineIds)].map(id=>byId.get(id)).filter(Boolean).map(airline=>{
      const name=[airline.shortName,airline.name,airline.Title].map(value=>String(value||"").trim()).find(Boolean)?.slice(0,500)||"";
      const code=String(airline.iataCode||airline.code||"").trim().toUpperCase().slice(0,8);
      return {name,code,logo:String(airline.logo||airline.logoIcon||airline.logoFile||"").slice(0,3000)};
    }).filter(airline=>airline.name&&airline.code).sort((a,b)=>a.name.localeCompare(b.name)||a.code.localeCompare(b.code));
    if(airlines.length)result.push({terminal:terminal.code,name:terminal.name,airlines});
  }
  return result;
}
