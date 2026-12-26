// Versioned, server-owned per-field attestations. Only values on this
// allowlist can be attested. Digests avoid storing duplicate private data.
import { createHash } from "crypto";

const obj=v=>v&&typeof v==="object"&&!Array.isArray(v)?v:{};
const common=["name","code","details.website"];
const byType={
  STATE:["parentEntityId","details.subdivisionCode"],REGION:["parentEntityId"],
  CITY:["parentEntityId","details.latitude","details.longitude","details.timezone"],
  DESTINATION:["parentEntityId","details.latitude","details.longitude","details.timezone"],
  AREA:["parentEntityId","details.latitude","details.longitude"],
  HOTEL:["parentEntityId","details.address","details.checkinTime","details.checkoutTime","details.officialStarRating","details.boardOptions","details.rooms"],
  GUIDED_TOUR:["parentEntityId","details.meetingPoint","details.durationMinutes","details.languages","details.accessibility"],
  ACTIVITY:["parentEntityId","details.startLocation","details.meetingPoint","details.durationMinutes","details.accessibility"],
  PARTNER_TICKET:["parentEntityId","details.meetingLocation","details.validityType","details.restrictions","details.vendorTicketId"],
  TRANSFER:["parentEntityId","details.airportId","details.fromLocation","details.toLocation","details.meetingPoint","details.terminal","details.vehicleCapacity","details.accessibilityNotes"],
  CAR_RENTAL:["parentEntityId","details.airportId","details.pickupLocation","details.dropoffLocation","details.minimumDriverAge","details.mileagePolicy","details.vehicleCategory"],
  PACKAGE:["parentEntityId","details.packageType","details.startDate","details.endDate"],
  ANCILLARY:["details.extraType","details.description"],
  FLIGHT:["details.airlineId","details.flightNumber","details.originAirportId","details.destinationAirportId"],
  AIRLINE:["details.icaoCode","details.baggageAllowance","details.ticketTypesJson","details.boarding"],
  AIRPORT:["details.icaoCode","details.country","details.city","details.terminalsJson","details.runwaysJson"],
  SUPPLIER:["details.legalName","details.registrationNumber","details.contractStatus","details.contactEmail","details.supplierCompliance","details.contractStart","details.contractEnd"],
  MANUFACTURER:["details.manufacturerType","details.legalName"],
  VEHICLE_MODEL:["details.vehicleType","details.seats","details.luggageCapacity"]
};
export function inventoryVerificationFields(type){
  if(type==="COUNTRY")return [];
  return [...new Set([...common,...(byType[type]||[])])];
}
function fieldValue(record,path){
  const value=path.split(".").reduce((item,key)=>item?.[key],record);
  if(path==="name")return typeof value==="string"?value.trim().slice(0,300):value;
  if(path==="code")return typeof value==="string"?value.trim().toUpperCase().slice(0,record.entityType==="AIRLINE"||record.entityType==="AIRPORT"?8:180):value;
  if(path==="parentEntityId")return typeof value==="string"?value.trim():value;
  return value;
}
function populated(value){
  return typeof value==="string"?!!value.trim():typeof value==="number"?Number.isFinite(value):typeof value==="boolean"?true:Array.isArray(value)?value.length>0:Object.keys(obj(value)).length>0;
}
function digest(value){
  return createHash("sha256").update(JSON.stringify(value,(_key,item)=>item&&typeof item==="object"&&!Array.isArray(item)?Object.fromEntries(Object.keys(item).sort().map(k=>[k,item[k]])):item)).digest("hex");
}
export function fieldVerificationState(record,entries,today=new Date().toISOString().slice(0,10)){
  return Object.fromEntries(inventoryVerificationFields(record.entityType).map(path=>{
    const row=obj(entries?.[path]),value=fieldValue(record,path);
    if(!populated(value))return [path,"MISSING"];
    const currentDigest=digest(value);
    if(row.conflict?.digest===currentDigest&&row.conflict.recordedAt&&row.conflict.recordedBy)return [path,"CONFLICT"];
    if(row.digest===currentDigest&&row.verifiedAt&&row.verifiedBy){
      return [path,row.reviewBy&&row.reviewBy<today?"EXPIRED":"VERIFIED"];
    }
    return [path,row.digest||row.conflict?.digest?"STALE":"UNVERIFIED"];
  }));
}
export function applyFieldVerification(record,previous,request){
  const publication={...obj(record.publication)};
  if(record.entityType==="COUNTRY"&&request!=null)throw new Error("Choose a category that supports verification. Countries use ISO and hierarchy checks.");
  const allowed=inventoryVerificationFields(record.entityType);
  // Strip every client-supplied entry; restore only server-side prior evidence.
  // Country data is validated structurally. Keep historical evidence immutable.
  const stored=obj(previous?.publication?.fieldVerification);
  const entries=record.entityType==="COUNTRY"?{...stored}:Object.fromEntries(Object.entries(stored).filter(([key])=>allowed.includes(key)));
  const paths=request?.fields;
  if(paths!==undefined){
    if(!Array.isArray(paths)||paths.length>allowed.length||paths.some(path=>!allowed.includes(path))||new Set(paths).size!==paths.length)throw new Error("Choose valid distinct verification fields.");
    if(paths.length){
      const evidence=publication.verification;
      if(!evidence?.verifiedAt||!evidence?.verifiedBy)throw new Error("Verification evidence and a staff identity are required.");
      for(const path of paths){
        const value=fieldValue(record,path);
        if(!populated(value))throw new Error("Enter a value before verifying "+path+".");
        const source={digest:digest(value),sourceType:evidence.sourceType,sourceUrl:evidence.sourceUrl,scope:evidence.scope,...(evidence.reviewBy?{reviewBy:evidence.reviewBy}:{})};
        if(evidence.kind==="STAFF_CONFLICT"){
          entries[path]={...obj(entries[path]),conflict:{...source,recordedAt:evidence.verifiedAt,recordedBy:evidence.verifiedBy}};
        }else{
          entries[path]={...source,verifiedAt:evidence.verifiedAt,verifiedBy:evidence.verifiedBy,kind:"STAFF_ATTESTATION"};
        }
      }
    }
  }
  publication.fieldVerification=entries;
  delete publication.fieldVerificationState;
  return {...record,publication};
}
export function decorateFieldVerification(record){
  return {...record,publication:{...obj(record.publication),fieldVerificationState:fieldVerificationState(record,record.publication?.fieldVerification)}};
}
// Gate new public publication / re-publication only; do not block corrections
// to legacy published records. Each group is one required verified fact, with
// alternate location paths where the existing product contract permits them.
export function requiredPublicationFields(type){
  const category={
    HOTEL:[["parentEntityId"],["details.address"],["details.checkinTime"],["details.checkoutTime"]],
    GUIDED_TOUR:[["parentEntityId"],["details.meetingPoint"],["details.durationMinutes"]],
    ACTIVITY:[["parentEntityId"],["details.startLocation","details.meetingPoint"],["details.durationMinutes"]],
    PARTNER_TICKET:[["parentEntityId"],["details.meetingLocation"],["details.validityType"]],
    TRANSFER:[["parentEntityId"],["details.airportId"],["details.fromLocation"],["details.toLocation"]],
    CAR_RENTAL:[["parentEntityId","details.airportId"],["details.pickupLocation"],["details.vehicleCategory"]],
    PACKAGE:[["parentEntityId"],["details.packageType"]],
    ANCILLARY:[["details.extraType"],["details.description"]],
    FLIGHT:[["details.airlineId"],["details.flightNumber"],["details.originAirportId"],["details.destinationAirportId"]]
  }[type];
  return category?[["name"],["code"],...category]:[];
}
export function enforcePublicationEvidence(record,previous){
  if(record.status!=="PUBLISHED"||record.customerVisible!==true||record.active===false)return;
  if(previous?.status==="PUBLISHED"&&previous?.customer_visible===true&&previous?.active!==false)return;
  const required=requiredPublicationFields(record.entityType);
  const states=fieldVerificationState(record,record.publication?.fieldVerification);
  const missing=required.filter(group=>!group.some(path=>states[path]==="VERIFIED"));
  if(missing.length)throw new Error("Before public publication, record current verification for: "+missing.map(group=>group.join(" or ")).join(", ")+". Use the Verification evidence section.");
}
