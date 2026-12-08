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
export function airportGuideDetails(row={}){
  const details={...obj(row.inventory_details)};
  for(const key of AIRPORT_ARRAY_GUIDES)if(!own(details,key)&&row[key]!=null)details[key]=airportGuideRows(row[key]);
  if(!own(details,"contactUrl")&&row.contactUrl!=null)details.contactUrl=row.contactUrl;
  return details;
}
export function airportGuidePatch(details={},existing={}){
  const patch={},old=airportGuideDetails(existing);
  for(const key of AIRPORT_ARRAY_GUIDES){
    if(!own(details,key)||JSON.stringify(airportGuideRows(details[key]))===JSON.stringify(airportGuideRows(old[key])))continue;
    const rows=airportGuideRows(details[key]);
    if(!Array.isArray(rows))throw new Error("Airport guide lists must contain individual entries.");
    patch[key]=rows.map(row=>typeof row==="string"?row:JSON.stringify(row));
  }
  if(own(details,"contactUrl")&&details.contactUrl!==old.contactUrl)patch.contactUrl=details.contactUrl||null;
  return patch;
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
export function reconcileAirlineGuide(details={},previous={}){
  const next={...details},old=obj(previous.inventory_details);
  const changed=key=>own(next,key)&&JSON.stringify(parseGuideValue(next[key]))!==JSON.stringify(parseGuideValue(own(old,key)?old[key]:previous[key==="baggageAllowance"?"baggageAllowence":key]));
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
