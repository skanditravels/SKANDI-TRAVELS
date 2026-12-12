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
  if(Array.isArray(d.supplierCompliance)&&d.supplierCompliance.some(row=>row?.required===true)&&states["details.supplierCompliance"]!=="VERIFIED")throw new Error("Verify the required supplier compliance documents before activation.");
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

// ISO 3166-1 alpha-2 country/territory identities. Labels are localized in the editor.
export const INVENTORY_ISO_COUNTRY_CODES=Object.freeze("AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW".split(" "));


// Supplier agreement metadata never grants provider credentials, booking access or release.
export const SUPPLIER_TYPES=Object.freeze(["HOTEL","TOUR","TRANSFER","CAR_RENTAL","AIRLINE","TICKET","DMC","INSURANCE","DISTRIBUTION_PROVIDER","GROUND_TRANSPORT","CRUISE","RAIL","OTHER"]);
export const SUPPLIER_AGREEMENT_FIELDS=Object.freeze(["integrationMethod","apiProvider","distributionMode","distributionProducts","apiEnvironment","apiAccessLevel","fulfillmentOwner","pricingOwner","availabilityOwner"]);
export function registeredSupplierCode(record){
 if(record?.entityType!=="SUPPLIER")return "";
 const code=String(record.code||"").trim().toUpperCase();
 return ["DUFFEL","TIQETS"].includes(code)?code:"";
}
export function supplierIntegrationProfile(record,tiqetsConfig={}){
 const code=registeredSupplierCode(record);
 if(code==="TIQETS")return {provider:code,registration:"REGISTERED_CLIENT",environment:String(tiqetsConfig.environment||"").toUpperCase()||null,configuredAccess:tiqetsConfig.access||null,distributionMode:tiqetsConfig.distributionMode||null,nativeBooking:tiqetsConfig.nativeBooking===true,productCategories:["PARTNER_TICKET"],pricingOwner:"PROVIDER",availabilityOwner:"PROVIDER",fulfillmentOwner:"PROVIDER",connectionStatus:"NOT_TESTED",entitlementStatus:"NOT_VERIFIED"};
 if(code==="DUFFEL")return {provider:code,registration:"REGISTERED_CLIENT",environment:null,configuredAccess:null,distributionMode:null,nativeBooking:null,productCategories:["FLIGHT","HOTEL","CAR_RENTAL"],pricingOwner:"PROVIDER",availabilityOwner:"PROVIDER",fulfillmentOwner:null,connectionStatus:"NOT_TESTED",entitlementStatus:"NOT_VERIFIED"};
 return null;
}
function supplierDate(value){
 if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(value))return null;
 const stamp=Date.parse(value+"T00:00:00Z");
 return Number.isFinite(stamp)&&new Date(stamp).toISOString().slice(0,10)===value?stamp:null;
}
export function supplierContractTimeline(details={},today=new Date().toISOString().slice(0,10)){
 const start=supplierDate(details.contractStart),end=supplierDate(details.contractEnd),current=supplierDate(today),notice=Number(details.noticePeriodDays);
 const validNotice=details.noticePeriodDays!==undefined&&details.noticePeriodDays!==null&&details.noticePeriodDays!==""&&Number.isInteger(notice)&&notice>=0&&notice<=3650;
 const noticeDate=end!==null&&validNotice?new Date(end-notice*86400000).toISOString().slice(0,10):null;
 let effectiveStatus=details.contractStatus||"UNRECORDED";
 if(["ACTIVE","EXPIRING"].includes(effectiveStatus)&&current!==null){
  if(end!==null&&end<current)effectiveStatus="EXPIRED";
  else if(start!==null&&start>current)effectiveStatus="NOT_STARTED";
  else if(end!==null&&(noticeDate&&noticeDate<=today||end-current<=30*86400000))effectiveStatus="EXPIRING";
 }
 return {effectiveStatus,noticeDate,daysRemaining:end!==null&&current!==null?(end-current)/86400000:null};
}
export function supplierReviewIssues(record,today=new Date().toISOString().slice(0,10),verificationStates=null){
 if(record?.entityType!=="SUPPLIER"||record.status==="ARCHIVED")return [];
 const d=record.details||{},out=[],add=(path,issue)=>out.push({fieldPath:"details."+path,section:"details",issue});
 const timeline=supplierContractTimeline(d,today);
 if(record.active!==false&&record.status==="PUBLISHED"){
  if(!["ACTIVE","EXPIRING"].includes(timeline.effectiveStatus))add("contractStatus","Active supplier requires contract review: "+timeline.effectiveStatus.toLowerCase().replaceAll("_"," "));
  if(timeline.effectiveStatus==="EXPIRING")add("contractEnd","Contract renewal or notice requires review.");
 }
 for(const row of Array.isArray(d.supplierCompliance)?d.supplierCompliance:[]){
  if(row?.required!==true)continue;
  const expiry=supplierDate(row.validTo),current=supplierDate(today),from=supplierDate(row.validFrom);
  if(!row.reference||row.status!=="VERIFIED"||expiry!==null&&current!==null&&expiry<current||from!==null&&current!==null&&from>current)
   add("supplierCompliance","Required "+String(row.documentType||"compliance document").replaceAll("_"," ").toLowerCase()+" requires review.");
 }
 if(verificationStates&&Array.isArray(d.supplierCompliance)&&d.supplierCompliance.some(row=>row?.required===true)&&verificationStates["details.supplierCompliance"]!=="VERIFIED")add("supplierCompliance","Record current staff verification of the required compliance documents.");
 return out;
}
export function validateSupplierRecordChanges(record,previous={},today=new Date().toISOString().slice(0,10)){
 if(record?.entityType!=="SUPPLIER")return;
 const d=record.details||{},old=previous?.details||{};
 const changed=k=>JSON.stringify(d[k]??null)!==JSON.stringify(old[k]??null);
 const oldProvider=registeredSupplierCode({entityType:"SUPPLIER",code:previous?.code});
 const provider=registeredSupplierCode(record);
 if(oldProvider&&provider!==oldProvider)throw new Error("Registered provider codes cannot be renamed.");
 if(provider&&SUPPLIER_AGREEMENT_FIELDS.some(changed)){
  // Initial records may identify an API client; operational capabilities are never authored here.
  if(previous?.id||oldProvider)throw new Error("Registered provider settings are managed by the integration, not the supplier record.");
  if(SUPPLIER_AGREEMENT_FIELDS.some(k=>k!=="integrationMethod"&&k!=="apiProvider"&&changed(k)))throw new Error("Registered provider capabilities cannot be assigned manually.");
 }
 if(changed("supplierType")&&d.supplierType&&!SUPPLIER_TYPES.includes(d.supplierType))throw new Error("Choose a supported supplier type.");
 for(const key of ["contractStart","contractEnd"])if(changed(key)&&d[key]&&supplierDate(d[key])===null)throw new Error("Enter an actual calendar date for the supplier contract.");
 if(changed("noticePeriodDays")&&d.noticePeriodDays!==null&&d.noticePeriodDays!==undefined&&d.noticePeriodDays!==""&&(!Number.isInteger(Number(d.noticePeriodDays))||Number(d.noticePeriodDays)<0||Number(d.noticePeriodDays)>3650))throw new Error("Enter a whole number of notice days between 0 and 3650.");
 if(changed("distributionProducts")&&d.distributionProducts!=null&&(!Array.isArray(d.distributionProducts)||d.distributionProducts.some(v=>typeof v!=="string"||!/^[A-Z_]+$/.test(v))||new Set(d.distributionProducts).size!==d.distributionProducts.length))throw new Error("Choose distinct contracted product categories.");
 if(changed("supplierCompliance")){
  if(!Array.isArray(d.supplierCompliance)||d.supplierCompliance.length>100)throw new Error("Enter compliance documents as individual records.");
  for(const row of d.supplierCompliance){
   if(!row||typeof row!=="object"||Array.isArray(row)||typeof row.documentType!=="string"||!row.documentType.trim())throw new Error("Choose a compliance document type.");
   for(const key of ["validFrom","validTo"])if(row[key]&&supplierDate(row[key])===null)throw new Error("Enter valid compliance document dates.");
   if(row.validFrom&&row.validTo&&row.validFrom>row.validTo)throw new Error("Compliance document expiration cannot precede its start date.");
   if(row.required!=null&&typeof row.required!=="boolean")throw new Error("Choose whether the compliance document is required.");
   if(row.reference!=null&&typeof row.reference!=="string")throw new Error("Enter a document reference, not an embedded document.");
   if(row.status&&!["PENDING","VERIFIED","REJECTED"].includes(row.status))throw new Error("Choose a valid compliance review status.");
  }
 }
 const activating=record.status==="PUBLISHED"&&record.active!==false&&!(previous?.status==="PUBLISHED"&&previous?.active!==false);
 if(activating){
  if(!SUPPLIER_TYPES.includes(d.supplierType))throw new Error("Choose a supplier type before activation.");
  if(supplierReviewIssues(record,today).some(i=>i.fieldPath==="details.supplierCompliance"))throw new Error("Review required compliance documents before supplier activation.");
 }
}
