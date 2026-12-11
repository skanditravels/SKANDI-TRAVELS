// Inventory Control: category capabilities, separate from persistence status.
const information=["COUNTRY","STATE","REGION","CITY","DESTINATION","AREA","AIRPORT","AIRLINE"];
const products=["HOTEL","GUIDED_TOUR","ACTIVITY","PARTNER_TICKET","TRANSFER","CAR_RENTAL","PACKAGE","ANCILLARY"];
const references=["BRAND","AIRLINE_GROUP","AIRLINE_ALLIANCE","HOTEL_GROUP","CORPORATE_GROUP","MANUFACTURER","VEHICLE_MODEL","PORT_TERMINAL","POINT_OF_INTEREST","CRUISE_LINE","RAIL_OPERATOR"];
const defaults={content:false,seo:false,catalog:false,commercial:false,operations:false,salesReview:false,partnerPlacement:false};
const definitions=[
 [information,"INFORMATION",{content:true,seo:true,catalog:true}],
 [products,"PRODUCT",{content:true,seo:true,catalog:true,commercial:true,operations:true,salesReview:true}],
 [references,"REFERENCE",{}],
 [["SUPPLIER"],"SUPPLIER",{partnerPlacement:true}],
 [["FLIGHT"],"SCHEDULE",{}],
 [["FIDS_AIRLINE"],"REFERENCE",{}],
 [["AIRCRAFT"],"CONFIGURATION",{}],
 [["DATED_INVENTORY","FLIGHT_LEG","SCHEDULE_LINE"],"OPERATIONAL",{}],
 [["BOOKING_CLASS","NESTING_CONTROL","RATE_PLAN"],"REVENUE",{}]
];
export const INVENTORY_CATEGORY_CAPABILITIES=Object.freeze(Object.fromEntries(definitions.flatMap(([types,purpose,flags])=>types.map(type=>[type,Object.freeze({...defaults,purpose,...flags})]))));
export function inventoryCategoryCapabilities(type){
 return INVENTORY_CATEGORY_CAPABILITIES[type]||Object.freeze({...defaults,purpose:"UNKNOWN"});
}
export function inventoryActivationRequirements(type){
 const purpose=inventoryCategoryCapabilities(type).purpose;
 if(purpose==="SUPPLIER")return [["name"],["code"],["details.legalName"],["details.contractStatus"]];
 if(purpose==="SCHEDULE")return [["name"],["code"],["details.airlineId"],["details.flightNumber"],["details.originAirportId"],["details.destinationAirportId"]];
 return purpose==="REFERENCE"?[["name"],["code"]]:[];
}
export function validateInventoryActivation(record,previous={},states={},today=new Date().toISOString().slice(0,10)){
 const requirements=inventoryActivationRequirements(record.entityType);
 if(!requirements.length||record.status!=="PUBLISHED"||record.active===false)return;
 // Existing activated records are not retroactively blocked on unrelated edits.
 if(previous?.status==="PUBLISHED"&&previous?.active!==false)return;
 const missing=requirements.filter(group=>!group.some(path=>states[path]==="VERIFIED"));
 if(missing.length)throw new Error("Verify these facts before activation: "+missing.map(group=>group.join(" or ")).join(", ")+".");
 if(record.entityType==="SUPPLIER"){
  const d=record.details||{};
  if(!["ACTIVE","EXPIRING"].includes(d.contractStatus))throw new Error("Choose an active or expiring supplier contract before activation.");
  if(d.contractStart&&d.contractStart>today)throw new Error("The supplier contract has not started.");
  if(d.contractEnd&&d.contractEnd<today)throw new Error("The supplier contract has expired.");
 }
 if(record.entityType==="FLIGHT"&&record.details?.originAirportId===record.details?.destinationAirportId)throw new Error("Choose different departure and arrival airports.");
}

export function applyInternalLifecycle(record,previous){
 const kind=inventoryCategoryCapabilities(record.entityType).purpose;
 if(!["REFERENCE","SUPPLIER","SCHEDULE"].includes(kind))return record;
 const status=record.status||"DRAFT";
 const sameLegacyStatus=previous&&previous.status===status;
 const active=status==="PUBLISHED"?record.active!==false:
  (["DRAFT","REVIEW"].includes(status)&&sameLegacyStatus?previous.active!==false:false);
 return {...record,active,customerVisible:false};
}

export function geographicFactSource(ancestors,key){
 if(!["currency","timezone"].includes(key))return null;
 for(const row of ancestors||[]){
  if(row.active===false||row.status==="ARCHIVED")break;
  const d=row.details||{};
  if(Array.isArray(d.geographyInheritance)&&d.geographyInheritance.includes(key))continue;
  if(typeof d[key]==="string"&&d[key].trim())return {value:d[key],sourceId:row.id,sourceName:row.name,sourceType:row.entityType};
 }
 return null;
}
export function applyGeographicFactInheritance(record,ancestors){
 const d={...(record.details||{})};
 const modes=Array.isArray(d.geographyInheritance)?d.geographyInheritance:[];
 if(!["STATE","REGION","DESTINATION","CITY","AREA"].includes(record.entityType)||!modes.length)return record;
 for(const key of ["currency","timezone"]){
  if(!modes.includes(key))continue;
  d[key]=geographicFactSource(ancestors,key)?.value||"";
 }
 return {...record,details:d};
}
