import { htmlLetterhead } from "backend/SKANDI_CORE/documentLetterhead";
import { reservationEdition } from "backend/SKANDI_CORE/bookingDocuments";
// /src/backend/SKANDI_CORE/reservations.js
// SKANDI ALTEA Reservations — canonical SKANDI-owned booking/operations logic.
// SKANDI Backend Base 1.0 — B-007 Reservations core.
// Preserves the accepted R-006.9 booking, Inventory, Club, document and DCS behavior.
// Staff ground-product persistence is owned here; provider HTTP stays in duffelGround.js.
// Customer confirmed-cart -> ALTEA synchronization remains database-trigger owned.


import { createHash } from "crypto";
import { loadInventoryRankings, loadAllInventoryRows, rankInventoryRows } from "backend/SKANDI_CORE/inventoryRanking";
import { inventoryDatedSaleQuote } from "backend/SKANDI_CORE/inventorySales";
import { getTiqetsProductDetails, inspectTiqetsAvailability, verifiedTiqetsAffiliateUrl } from "backend/SKANDI_CORE/tiqetsClient";
import { experiencePaymentTriggerCore, dispatchExperiencePaymentEmailCore } from "backend/SKANDI_CORE/experiencePaymentEmail";
import { restRequest, rpcRequest, storageUploadBase64Object } from "backend/SKANDI_CORE/supabaseServer";
import { getStaffPortalSessionCore } from "backend/SKANDI_CORE/staffAuth";
import {
  prepareAssetUploadCore,
  finalizeAssetUploadCore,
  registerAssetUsageCore
} from "backend/SKANDI_CORE/assets";
import { checkExternalTravelRequirements } from "backend/SKANDI_CORE/travelRequirements";
import { renderBookingConfirmation } from "backend/SKANDI_CORE/bookingConfirmation";
import { renderAtbTicket, atbTicketPdf } from "backend/SKANDI_CORE/atbTicket";
import { renderBagTag } from "backend/SKANDI_CORE/bagTag";
import { renderInvoice } from "backend/SKANDI_CORE/invoice";


export const RESERVATIONS_CORE_VERSION = "BACKEND-BASE-1.0-B007.6";


const clean=(v,n=12000)=>String(v??"").trim().slice(0,n);
const upper=(v,n=12000)=>clean(v,n).toUpperCase();
const lower=(v,n=12000)=>clean(v,n).toLowerCase();
const arr=v=>Array.isArray(v)?v:[];
const obj=v=>v&&typeof v==="object"&&!Array.isArray(v)?v:{};
const isUuid=v=>/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(clean(v,80));
const qeq=v=>`eq.${clean(v,500)}`;
const now=()=>new Date().toISOString();


const PRODUCT_TYPES=new Set([
  "CHARTER_PACKAGE","FLIGHT_ONLY","HOTEL_ONLY","TRANSFER_ONLY",
  "EXCURSION_ONLY","CAR_RENTAL_ONLY","MIXED_PACKAGE"
]);
const BOOKING_STATUSES=new Set([
  "draft","cart","priced","payment_pending","payment_authorized",
  "confirmed","ticketed","cancelled","reopened","warning"
]);
const PAX_TYPES=new Set(["ADT","CHD","INF","YTH","SRC"]);
const APIS_STATUSES=new Set(["not_started","pending","passed","failed","manual_review"]);
const DOCUMENT_TYPES=new Set([
  "booking_confirmation","boarding_pass","baggage_tag","voucher",
  "ticket","emd","invoice","apis_report"
]);
const DOCUMENT_STATUSES=new Set(["draft","issued","voided","reissued","sent","failed"]);
const DOCUMENT_UI_TO_STORAGE=Object.freeze({
  DRAFT:"draft",ACTIVE:"issued",ISSUED:"issued",SENT:"sent",VOID:"voided",VOIDED:"voided",
  REFUNDED:"voided",SUPERSEDED:"reissued",REISSUED:"reissued",FAILED:"failed"
});
const DOCUMENT_STORAGE_TO_UI=Object.freeze({
  draft:"DRAFT",issued:"ACTIVE",sent:"ACTIVE",voided:"VOID",reissued:"SUPERSEDED",failed:"FAILED"
});
function storageDocumentStatus(value){
  const raw=upper(value,40);
  const mapped=DOCUMENT_UI_TO_STORAGE[raw]||lower(value,40);
  if(!DOCUMENT_STATUSES.has(mapped))throw new Error("DOCUMENT_STATUS_INVALID");
  return mapped;
}
function uiDocumentStatus(value){return DOCUMENT_STORAGE_TO_UI[lower(value,40)]||upper(value,40)||"DRAFT";}
const SELLABLE_TYPES=new Set([
  "HOTEL","TRANSFER","GUIDED_TOUR","ACTIVITY","PARTNER_TICKET",
  "PACKAGE","ANCILLARY","CAR_RENTAL"
]);


function normalizedPermissionValues(session){
  const p=obj(session?.profile);
  return new Set([
    ...arr(session?.permissionKeys),...arr(session?.permissions),
    ...arr(session?.allowedApps),...arr(session?.permissionGroups),
    ...arr(p.permissionKeys),...arr(p.allowedApps),...arr(p.permissionGroups)
  ].map(x=>lower(typeof x==="string"?x:(x?.id||x?.key||x?.permission),160)).filter(Boolean));
}
export async function requireReservationsAccessCore({write=false}={}){
  const session=await getStaffPortalSessionCore();
  if(!session?.loggedIn||!session?.authorized){
    const e=new Error("AUTH_REQUIRED");e.code="AUTH_REQUIRED";throw e;
  }
  const p=obj(session.profile),keys=normalizedPermissionValues(session);
  const all=lower(session.permissionPreset||p.permissionPreset,80)==="all"||keys.has("system-admin");
  const hasApp=all||keys.has("altea")||keys.has("occ_controller")||keys.has("sales")||keys.has("dcs")||
    arr(session.allowedApps).map(x=>lower(typeof x==="string"?x:(x?.id||x?.key),100)).includes("altea");
  if(!hasApp){
    const e=new Error("ALTEA_ACCESS_DENIED");e.code="ALTEA_ACCESS_DENIED";throw e;
  }
  if(write&&!all&&lower(session.permissionPreset||p.permissionPreset,80)==="read-only"){
    const e=new Error("ALTEA_WRITE_ACCESS_DENIED");e.code="ALTEA_WRITE_ACCESS_DENIED";throw e;
  }
  return session;
}
function actor(session){return isUuid(session?.profile?.id)?session.profile.id:null}
async function select(table,query={}){return arr(await restRequest({table,method:"GET",query,prefer:""}))}
async function insert(table,body){return arr(await restRequest({table,method:"POST",body,prefer:"return=representation"}))}
async function patch(table,query,body){return arr(await restRequest({table,method:"PATCH",query,body,prefer:"return=representation"}))}
async function remove(table,query){return restRequest({table,method:"DELETE",query,prefer:"return=minimal"})}


const BAGGAGE_RULE_CACHE_TTL_MS=10*60*1000;
let baggageRuleCache={expiresAt:0,rows:[]};

function referenceKey(value){return upper(value,240).replace(/[^A-Z0-9]+/g,"")}
function cabinFamily(value){
  const v=upper(value,160);
  if(!v)return"";
  if(v.includes("FIRST"))return"FIRST";
  if(v.includes("BUSINESS")||v.includes("DELTA ONE")||v.includes("CLUB WORLD"))return"BUSINESS";
  if(v.includes("PREMIUM"))return"PREMIUM_ECONOMY";
  if(v.includes("ECONOMY")||v.includes("MAIN CABIN")||v.includes("WORLD TRAVELLER"))return"ECONOMY";
  return referenceKey(v);
}
function carrierAliases(value){
  return upper(value,120).split(/[\/,;|]+/).map(x=>x.trim()).filter(Boolean);
}
function routeAliases(origin,destination){
  const a=upper(origin,8),b=upper(destination,8);
  if(!a||!b)return new Set();
  return new Set([`${a}${b}`,`${a}-${b}`,`${a}_${b}`,`${a}/${b}`,`${a}>${b}`].map(referenceKey));
}
function baggageTextFromDuffel(items=[]){
  const parts=arr(items).map(item=>{
    const quantity=Number.isFinite(Number(item?.quantity))?Number(item.quantity):null;
    const type=clean(item?.type||"baggage",80).replaceAll("_"," ");
    const weight=Number.isFinite(Number(item?.weight))?Number(item.weight):null;
    const unit=upper(item?.weightUnit||item?.weight_unit||"",10);
    const qty=quantity===null?"":`${quantity} × `;
    const wt=weight===null?"":` (${weight}${unit?` ${unit}`:""})`;
    return `${qty}${type}${wt}`.trim();
  }).filter(Boolean);
  return parts.join(" · ");
}
function baggageTextFromRule(rule={}){
  const payload=obj(rule.payload),allowance=obj(obj(payload.fare).baggage_allowance);
  const checked=clean(allowance.checked_bag||payload.checked_bag,300);
  const overhead=clean(allowance.overhead_carry_on||payload.overhead_carry_on,300);
  const underSeat=clean(allowance.under_seat_bag||payload.under_seat_bag,300);
  const detailed=[checked&&`Checked: ${checked}`,overhead&&`Cabin: ${overhead}`,underSeat&&`Personal item: ${underSeat}`].filter(Boolean);
  if(detailed.length)return detailed.join(" · ");
  const pieces=Number(rule.checkedBagsIncluded);
  const kg=Number(rule.checkedBagWeightKg);
  if(Number.isFinite(pieces)){
    if(pieces<=0)return"Checked baggage not included";
    return `${pieces} checked bag${pieces===1?"":"s"} included${Number.isFinite(kg)?` · ${kg} kg each`:""}`;
  }
  return clean(rule.body||rule.title,600);
}
async function loadBaggageRules(){
  if(baggageRuleCache.expiresAt>Date.now())return baggageRuleCache.rows;
  const rows=await select("baggage_allowance",{
    select:"id,ruleId,airlineCode,routeId,fareBrand,cabinClass,checkedBagsIncluded,checkedBagWeightKg,cabinBagsIncluded,cabinBagWeightKg,sportsEquipmentPolicy,infantPolicy,effectiveFrom,effectiveTo,sourceUrl,title,body,payload,active,sort_order",
    active:"eq.true",
    limit:"2000"
  });
  baggageRuleCache={expiresAt:Date.now()+BAGGAGE_RULE_CACHE_TTL_MS,rows};
  return rows;
}
function ruleIsEffective(rule,travelDate){
  const date=clean(travelDate,10).slice(0,10);
  if(!date)return true;
  const from=clean(rule.effectiveFrom,10),to=clean(rule.effectiveTo,10);
  if(from&&date<from)return false;
  if(to&&date>to)return false;
  return true;
}
function resolveBaggageRule({rules=[],carrierCodes=[],origin="",destination="",fareBrand="",cabinClass="",travelDate=""}={}){
  const codeRanks=new Map();
  carrierCodes.map(x=>upper(x,12)).filter(Boolean).forEach((code,index)=>{
    if(!codeRanks.has(code))codeRanks.set(code,Math.max(1,4-index));
  });
  if(!codeRanks.size)return null;
  const routeKeys=routeAliases(origin,destination);
  const fareKey=referenceKey(fareBrand);
  const cabinKey=cabinFamily(cabinClass);
  let best=null;
  for(const rule of rules){
    if(rule.active===false||!ruleIsEffective(rule,travelDate))continue;
    const aliases=carrierAliases(rule.airlineCode);
    const carrierRank=Math.max(0,...aliases.map(code=>codeRanks.get(code)||0));
    if(!carrierRank)continue;
    const ruleRoute=referenceKey(rule.routeId);
    if(ruleRoute&&routeKeys.size&&!routeKeys.has(ruleRoute))continue;
    const ruleFare=referenceKey(rule.fareBrand);
    const ruleCabin=cabinFamily(rule.cabinClass);
    let score=carrierRank*100;
    const matchedBy=["AIRLINE"];
    if(ruleRoute&&routeKeys.has(ruleRoute)){score+=90;matchedBy.push("ROUTE");}
    else if(!ruleRoute)score+=10;
    if(fareKey&&ruleFare){
      if(fareKey===ruleFare){score+=80;matchedBy.push("FARE_BRAND");}
      else if(fareKey.includes(ruleFare)||ruleFare.includes(fareKey)){score+=55;matchedBy.push("FARE_BRAND");}
    }
    if(cabinKey&&ruleCabin&&cabinKey===ruleCabin){score+=40;matchedBy.push("CABIN");}
    if(!fareKey&&!cabinKey&&rules.filter(x=>carrierAliases(x.airlineCode).some(code=>codeRanks.has(code))).length>1)continue;
    const sort=Number.isFinite(Number(rule.sort_order))?Number(rule.sort_order):999999;
    if(!best||score>best.score||(score===best.score&&sort<best.sort))best={rule,score,sort,matchedBy};
  }
  if(!best)return null;
  const r=best.rule;
  return{
    source:"SKANDI_BAGGAGE_ALLOWANCE",sourceRank:2,fallback:true,
    matchedBy:best.matchedBy,matchScore:best.score,
    confidence:best.matchedBy.includes("FARE_BRAND")||best.matchedBy.includes("ROUTE")?"HIGH":best.matchedBy.includes("CABIN")?"MEDIUM":"LOW",
    ruleId:r.ruleId||r.id||"",airlineCode:r.airlineCode||"",routeId:r.routeId||"",
    fareBrand:r.fareBrand||"",cabinClass:r.cabinClass||"",
    checkedBagsIncluded:r.checkedBagsIncluded??null,
    checkedBagWeightKg:r.checkedBagWeightKg==null?null:Number(r.checkedBagWeightKg),
    cabinBagsIncluded:r.cabinBagsIncluded??null,
    cabinBagWeightKg:r.cabinBagWeightKg==null?null:Number(r.cabinBagWeightKg),
    sportsEquipmentPolicy:r.sportsEquipmentPolicy||"",infantPolicy:r.infantPolicy||"",
    sourceUrl:r.sourceUrl||"",title:r.title||"",description:r.body||"",
    display:baggageTextFromRule(r)
  };
}
function duffelBaggageAllowance(passenger={}){
  const baggages=arr(passenger.baggages);
  if(!baggages.length)return null;
  return{
    source:"DUFFEL",sourceRank:1,fallback:false,matchedBy:["DUFFEL_SEGMENT_PASSENGER"],
    confidence:"AUTHORITATIVE",baggages,
    display:baggageTextFromDuffel(baggages)||"Duffel baggage allowance returned"
  };
}
async function enrichFlightEntityWithBaggage(entity={},rules=[]){
  const ownerCode=upper(entity.owner?.iataCode||entity.owner?.iata_code,12);
  let fallbackUsed=false;
  const slices=arr(entity.slices).map(slice=>{
    const fareBrand=clean(slice.fareBrandName||slice.fare_brand_name,160);
    const segments=arr(slice.segments).map(segment=>{
      const origin=upper(segment.origin?.iataCode||segment.origin?.iata_code||segment.origin,8);
      const destination=upper(segment.destination?.iataCode||segment.destination?.iata_code||segment.destination,8);
      const carrierCodes=[
        ownerCode,
        upper(segment.marketingCarrier?.iataCode||segment.marketing_carrier?.iata_code,12),
        upper(segment.operatingCarrier?.iataCode||segment.operating_carrier?.iata_code,12)
      ].filter(Boolean);
      const travelDate=clean(segment.departingAt||segment.departing_at,30).slice(0,10);
      const passengers=arr(segment.passengers).map(passenger=>{
        const primary=duffelBaggageAllowance(passenger);
        if(primary)return{...passenger,baggageAllowance:primary};
        const fallback=resolveBaggageRule({
          rules,carrierCodes,origin,destination,fareBrand,
          cabinClass:passenger.cabinClass||passenger.cabin_class||passenger.cabinClassMarketingName||passenger.cabin_class_marketing_name,
          travelDate
        });
        if(fallback)fallbackUsed=true;
        return{...passenger,baggageAllowance:fallback};
      });
      let segmentAllowance=null;
      if(!passengers.length||passengers.every(p=>!p.baggageAllowance)){
        segmentAllowance=resolveBaggageRule({rules,carrierCodes,origin,destination,fareBrand,cabinClass:"",travelDate});
        if(segmentAllowance)fallbackUsed=true;
      }
      return{...segment,passengers,baggageAllowance:segmentAllowance};
    });
    return{...slice,segments};
  });
  return{
    ...entity,slices,
    flightDataSources:["DUFFEL","SKANDI_BAGGAGE_ALLOWANCE"],
    baggageFallbackUsed:fallbackUsed
  };
}
export async function enrichDuffelFlightPayloadCore(payload={}){
  const rules=await loadBaggageRules();
  const out={...obj(payload)};
  if(Array.isArray(payload.offers)){
    out.offers=await Promise.all(payload.offers.map(offer=>enrichFlightEntityWithBaggage(offer,rules)));
  }
  if(payload.offer)out.offer=await enrichFlightEntityWithBaggage(payload.offer,rules);
  if(payload.order)out.order=await enrichFlightEntityWithBaggage(payload.order,rules);
  out.flightDataSources=["DUFFEL","SKANDI_BAGGAGE_ALLOWANCE"];
  return out;
}
function buildFlightDetails(source={}){
  const slices=arr(source.slices);
  const flattened=[];
  slices.forEach((slice,sliceIndex)=>{
    arr(slice.segments).forEach((segment,segmentIndex)=>{
      const marketingCode=upper(segment.marketingCarrier?.iataCode||segment.marketing_carrier?.iata_code,12);
      const operatingCode=upper(segment.operatingCarrier?.iataCode||segment.operating_carrier?.iata_code,12);
      flattened.push({
        segId:`${sliceIndex+1}.${segmentIndex+1}`,
        id:segment.id||"",
        flightNumber:`${marketingCode}${clean(segment.marketingFlightNumber||segment.marketing_carrier_flight_number,20)}`,
        marketingCarrierCode:marketingCode,
        operatingCarrierCode:operatingCode,
        operatingCarrier:segment.operatingCarrier?.name||segment.operating_carrier?.name||"",
        origin:segment.origin?.iataCode||segment.origin?.iata_code||segment.origin||"",
        originTerminal:segment.originTerminal||segment.origin_terminal||"",
        destination:segment.destination?.iataCode||segment.destination?.iata_code||segment.destination||"",
        destinationTerminal:segment.destinationTerminal||segment.destination_terminal||"",
        departingAt:segment.departingAt||segment.departing_at||null,
        arrivingAt:segment.arrivingAt||segment.arriving_at||null,
        aircraft:segment.aircraft?.name||segment.aircraft?.iataCode||segment.aircraft?.iata_code||"",
        aircraftCode:segment.aircraft?.iataCode||segment.aircraft?.iata_code||"",
        duration:segment.duration||slice.duration||"",
        rbd:"—",
        fareBrand:slice.fareBrandName||slice.fare_brand_name||"",
        passengers:arr(segment.passengers).map(p=>({
          passengerId:p.passengerId||p.passenger_id||p.id||"",
          fareBasisCode:p.fareBasisCode||p.fare_basis_code||"",
          cabinClass:p.cabinClass||p.cabin_class||"",
          cabinClassMarketingName:p.cabinClassMarketingName||p.cabin_class_marketing_name||"",
          cabinBrand:slice.fareBrandName||slice.fare_brand_name||p.cabinClassMarketingName||p.cabin_class_marketing_name||p.cabinClass||p.cabin_class||"",
          baggage:p.baggageAllowance?.display||"",
          baggageSource:p.baggageAllowance?.source||"",
          baggageSourceRank:p.baggageAllowance?.sourceRank||null,
          baggageAllowance:p.baggageAllowance||null
        })),
        baggageAllowance:segment.baggageAllowance||null
      });
    });
  });
  const conditions=obj(source.conditions);
  const refund=obj(conditions.refund_before_departure||conditions.refundBeforeDeparture);
  const change=obj(conditions.change_before_departure||conditions.changeBeforeDeparture);
  const total=Number(source.totalAmount??source.total_amount??0);
  const tax=Number(source.taxAmount??source.tax_amount??0);
  const baseRaw=source.baseAmount??source.base_amount;
  const base=baseRaw==null?Math.max(0,total-(Number.isFinite(tax)?tax:0)):Number(baseRaw);
  return{
    provider:"DUFFEL",
    sourcePriority:["DUFFEL","SKANDI_BAGGAGE_ALLOWANCE"],
    baggageFallbackUsed:flattened.some(seg=>seg.baggageAllowance?.sourceRank===2||seg.passengers.some(p=>p.baggageSourceRank===2)),
    slicesCount:slices.length,
    segments:flattened,
    pricingRecord:{
      baseAmount:Number.isFinite(base)?base:0,
      taxAmount:Number.isFinite(tax)?tax:0,
      totalAmount:Number.isFinite(total)?total:0,
      currency:upper(source.totalCurrency||source.total_currency||source.baseCurrency||source.base_currency||"USD",3),
      fareBrand:slices[0]?.fareBrandName||slices[0]?.fare_brand_name||"",
      validatingCarrier:source.owner?.iataCode||source.owner?.iata_code||flattened[0]?.marketingCarrierCode||"",
      paymentDeadline:source.paymentRequiredBy||source.payment_required_by||source.expiresAt||source.expires_at||null
    },
    miniRules:{
      refundable:refund.allowed===true,
      refundPenalty:refund.penalty_amount??refund.penaltyAmount??null,
      changeable:change.allowed===true,
      changePenalty:change.penalty_amount??change.penaltyAmount??null
    }
  };
}


function bookingView(r={}){
  const p=obj(r.payload);
  return{
    id:r.id,bookingReference:r.booking_reference||"",cartId:r.cart_id||"",
    pnrLocator:r.pnr_locator||"",bookingType:r.booking_type||"",
    productType:r.product_type||"FLIGHT_ONLY",customerMemberId:r.customer_member_id||"",
    customerEmail:r.customer_email||"",customerName:r.customer_name||"",
    status:r.status||"draft",paymentStatus:r.payment_status||"unpaid",
    fulfillmentStatus:r.fulfillment_status||"pending",origin:r.origin||"",
    destination:r.destination||"",departureDate:r.departure_date||"",
    returnDate:r.return_date||"",startDate:r.departure_date||"",endDate:r.return_date||"",
    currency:r.currency||"SEK",totalAmount:Number(r.total_amount||0),
    taxAmount:Number(r.tax_amount||0),sourcePage:r.source_page||"",
    sourceChannel:r.source_channel||"",supplier:r.supplier||"SKANDI",
    supplierOrderId:r.supplier_order_id||"",supplierBookingReference:r.supplier_booking_reference||"",
    supplierOfferId:r.supplier_offer_id||"",paymentReference:r.payment_reference||"",
    ticketingStatus:r.ticketing_status||"pending",assignedAgentUserId:r.assigned_agent_user_id||"",
    dcsAuthority:p.dcsAuthority||"",operatingControl:p.operatingControl||"",
    isCharter:p.isCharter===true,tripTitle:p.tripTitle||"",transferControl:p.transferControl||"",
    packageStatus:p.packageStatus||"",tourOperatorCode:p.tourOperatorCode||"",
    destinationResortZone:p.destinationResortZone||"",durationNights:Number(p.durationNights||0)||0,
    mealBoard:p.mealBoard||"",roomTypeCode:p.roomTypeCode||"",passengerAges:arr(p.passengerAges),
    notes:p.notes||"",flightDetails:p.flightDetails||null,payload:p,
    createdAt:r.created_at||"",updatedAt:r.updated_at||""
  };
}
function passengerView(r={}){
  const p=obj(r.payload);
  return{
    id:r.id,bookingId:r.booking_id,passengerRef:r.passenger_ref||"",
    paxType:r.pax_type||"ADT",firstName:r.first_name||"",lastName:r.last_name||"",
    displayName:r.display_name||[r.first_name,r.last_name].filter(Boolean).join(" "),
    gender:r.gender||"",dateOfBirth:r.date_of_birth||"",nationality:r.nationality||"",
    passportLast4:r.passport_last4||"",apisStatus:r.apis_status||"not_started",
    documentStatus:r.document_status||"not_checked",checkinStatus:r.checkin_status||"not_checked_in",
    seatNumber:r.seat_number||"",sequenceNumber:r.sequence_number||"",
    supplierPassengerId:r.supplier_passenger_id||"",boardingStatus:p.boardingStatus||"",
    baggageCount:Number(p.baggageCount||0),baggageWeight:Number(p.baggageWeight||0),
    payload:p,createdAt:r.created_at||"",updatedAt:r.updated_at||""
  };
}
function inventoryManagedComponent(row={}){
  const payload=obj(row.payload);
  return payload.source==="INVENTORY_CONTROL_V9_12"||Boolean(payload.datedInventoryId);
}
function matchesInventorySelection(row,entityId,datedId,quantity){
  return inventoryManagedComponent(row)&&upper(row.supplier,80)==="SKANDI"
    &&row.source_entity_id===entityId
    &&String(obj(row.payload).datedInventoryId||"")===String(datedId||"")
    &&Number(row.quantity)===quantity
    &&upper(row.status,80)==="CONFIRMED";
}
function componentView(r={}){
  const p=obj(r.payload);
  return{
    id:r.id,componentId:r.id,bookingId:r.booking_id,componentType:r.component_type,
    entityType:r.component_type,supplier:r.supplier||"SKANDI",sourceEntityId:r.source_entity_id||"",inventoryManaged:inventoryManagedComponent(r),
    supplierReference:r.supplier_reference||"",title:r.title||"",status:r.status||"",
    quantity:Number(r.quantity||1),currency:r.currency||"",
    unitAmount:Number(r.unit_amount||0),totalAmount:Number(r.total_amount||0),
    serviceDate:p.serviceDate||p.startDate||"",startDate:p.startDate||p.serviceDate||"",
    endDate:p.endDate||"",passengerCount:Number(p.passengerCount||0),
    operationalNotes:p.operationalNotes||"",payload:p,createdAt:r.created_at||"",updatedAt:r.updated_at||""
  };
}
function documentView(r={}){
  const p=obj(r.payload);
  return{
    id:r.id,bookingId:r.booking_id||"",passengerId:r.passenger_id||"",
    documentType:upper(p.renderVariant||r.document_type,80),storageDocumentType:r.document_type,
    documentNumber:r.document_number||"",status:uiDocumentStatus(r.status),
    storageStatus:lower(r.status,40),pdfUrl:r.pdf_url||"",htmlSnapshot:r.html_snapshot||"",
    assetId:p.assetId||"",assetCode:p.assetCode||"",assetStatus:p.assetStatus||"",
    contentType:p.contentType||"text/html",renderFormat:p.renderFormat||"HTML",
    provider:p.provider||"SKANDI",authority:p.authority||"",payload:p,
    issuedAt:r.issued_at||"",createdAt:r.created_at||"",updatedAt:r.updated_at||""
  };
}
function historyView(r={}){
  return{
    id:r.id,bookingId:r.booking_id||"",pnrLocator:r.pnr_locator||"",
    actorId:r.created_by_agent_user_id||"",command:r.command||"",eventType:r.event_type||"",beforeState:r.before_state||null,
    afterState:r.after_state||null,payload:obj(r.payload),supplier:r.supplier||"",
    createdAt:r.created_at||""
  };
}
function segmentView(r={}){
  return{
    id:r.id,bookingId:r.booking_id||"",segmentType:r.segment_type||"",
    segmentRef:r.segment_ref||"",supplier:r.supplier_code||r.supplier||"",status:r.status||"",
    origin:r.origin||"",destination:r.destination||"",departureDate:r.start_date||r.departure_date||"",
    returnDate:r.end_date||r.return_date||"",departureTime:r.start_time||r.departure_time||"",arrivalTime:r.end_time||r.arrival_time||"",
    flightNumber:r.flight_number||"",cabin:r.cabin_class||r.cabin||"",bookingClass:r.booking_class||"",
    hotelName:r.hotel_name||"",roomType:r.room_type||"",boardBasis:r.board_basis||"",
    transferType:r.transfer_type||"",excursionName:r.excursion_name||"",
    quantity:r.quantity??null,amount:r.total_amount??r.amount??null,currency:r.currency||"",payload:obj(r.payload)
  };
}
async function bookingRow(id){
  if(!isUuid(id))return null;
  return (await select("altea_bookings",{select:"*",id:qeq(id),limit:"1"}))[0]||null;
}
async function passengerRow(id){
  if(!isUuid(id))return null;
  return (await select("altea_passengers",{select:"*",id:qeq(id),limit:"1"}))[0]||null;
}
async function componentRow(id){
  if(!isUuid(id))return null;
  return (await select("altea_booking_components",{select:"*",id:qeq(id),limit:"1"}))[0]||null;
}
async function history(bookingId,eventType,payload={},session=null){
  const b=await bookingRow(bookingId);
  return insert("altea_pnr_history",{
    booking_id:isUuid(bookingId)?bookingId:null,pnr_locator:b?.pnr_locator||null,
    event_type:upper(eventType,100),payload:obj(payload),
    created_by_agent_user_id:actor(session),supplier:"SKANDI"
  });
}
function safeBookingStatus(v,fallback="draft"){
  const x=lower(v,80);return BOOKING_STATUSES.has(x)?x:fallback;
}
function safeProductType(v,fallback="FLIGHT_ONLY"){
  const x=upper(v,80);return PRODUCT_TYPES.has(x)?x:fallback;
}
function safePaxType(v){
  const x=upper(v,10);return PAX_TYPES.has(x)?x:"ADT";
}
function safeApis(v){
  const x=lower(v,40);return APIS_STATUSES.has(x)?x:"not_started";
}


export async function getAlteaBookingWorkspaceCore(input={}){
  await requireReservationsAccessCore();
  const id=clean(input.bookingId||input.id,80);
  let b=null;
  if(isUuid(id))b=await bookingRow(id);
  if(!b&&clean(input.bookingReference)){
    b=(await select("altea_bookings",{select:"*",booking_reference:qeq(clean(input.bookingReference,120)),limit:"1"}))[0]||null;
  }
  if(!b)throw new Error("BOOKING_NOT_FOUND");
  const [passengers,components,segments,documents,bookingDocuments,pnrHistory]=await Promise.all([
    select("altea_passengers",{select:"*",booking_id:qeq(b.id),order:"created_at.asc",limit:"500"}),
    select("altea_booking_components",{select:"*",booking_id:qeq(b.id),order:"created_at.asc",limit:"1000"}),
    select("altea_segments",{select:"*",booking_id:qeq(b.id),order:"created_at.asc",limit:"1000"}),
    select("altea_documents",{select:"*",booking_id:qeq(b.id),order:"created_at.desc",limit:"500"}),
    select("altea_booking_documents",{select:"*",booking_id:qeq(b.id),order:"created_at.desc",limit:"500"}),
    select("altea_pnr_history",{select:"*",booking_id:qeq(b.id),order:"created_at.desc",limit:"1000"})
  ]);
  let externalExperienceOffers=[],externalExperienceOffersAvailable=false;
  try{externalExperienceOffers=(await select("altea_external_experience_offers",{select:"*",booking_id:qeq(b.id),order:"created_at.desc",limit:"250"})).map(externalExperienceView);externalExperienceOffersAvailable=true;}catch(_){/* legacy booking access remains usable; referral panel reports unavailable */}
  return{ok:true,workspace:{
    externalExperienceOffers,externalExperienceOffersAvailable,
    booking:bookingView(b),passengers:passengers.map(passengerView),
    components:components.map(componentView),segments:segments.map(segmentView),
    documents:documents.map(r=>documentView(r.payload?.ticketLayout?{...r,html_snapshot:null}:r)),bookingDocuments,
    history:pnrHistory.map(historyView)
  }};
}


export async function searchAlteaBookingsCore(input={}){
  await requireReservationsAccessCore();
  const q=lower(input.query,250),status=lower(input.status,80);
  let rows=await select("altea_bookings",{select:"*",order:"updated_at.desc",limit:"800"});
  if(status)rows=rows.filter(r=>lower(r.status,80)===status);
  if(q)rows=rows.filter(r=>[
    r.booking_reference,r.pnr_locator,r.customer_name,r.customer_email,
    r.supplier_order_id,r.supplier_booking_reference,r.origin,r.destination,r.booking_type,r.product_type
  ].join(" ").toLowerCase().includes(q));
  return{ok:true,bookings:rows.slice(0,250).map(bookingView)};
}


export async function getAlteaUnifiedBootstrapCore(input={}){
  const session=await requireReservationsAccessCore();
  const [bookings,requirements]=await Promise.all([
    searchAlteaBookingsCore({query:input.query||""}),
    select("travel_requirements",{select:"*",active:"eq.true",order:"sort_order.asc",limit:"300"})
  ]);
  return{
    ok:true,version:RESERVATIONS_CORE_VERSION,bookings:bookings.bookings,
    requirements:requirements.map(r=>({id:r.id,title:r.title||"Travel requirement",category:r.category||"GUIDANCE",body:r.body||"",payload:obj(r.payload)})),
    travelRequirementsProvider:"SKANDI_GUIDANCE",
    session:{profile:obj(session.profile),accessRole:session.accessRole,permissionPreset:session.permissionPreset},
    capabilities:{
      unifiedReservations:true,inventoryControl:true,atomicInventory:true,transferDcs:true,
      transferDcsPersistence:true,skandiClub:true,documents:true,assetLibraryDocuments:true,
      packageBuilder:true,customerConfirmedSync:"DATABASE_TRIGGER"
    }
  };
}


export async function createAlteaLocalBookingCore(input={}){
  const session=await requireReservationsAccessCore({write:true});
  if(input.paymentStatus!==undefined&&lower(input.paymentStatus,80)!=="unpaid")throw new Error("PAYMENT_STATUS_CONTROLLED_BY_STRIPE");
  const ref=upper(input.bookingReference,120).replace(/[^A-Z0-9-]/g,"")||
    `SK${Date.now().toString().slice(-8)}${Math.random().toString(36).slice(2,4).toUpperCase()}`;
  const productType=safeProductType(input.productType||input.bookingType,"MIXED_PACKAGE");
  if(productType==="TRANSFER_ONLY"||upper(input.bookingType)==="TRANSFER_ONLY")throw new Error("TRANSFER_PACKAGE_REQUIRED");
  const bookingType=upper(input.bookingType||"SKANDI_LOCAL",80);
  const rows=await insert("altea_bookings",{
    booking_reference:ref,pnr_locator:clean(input.pnrLocator,80)||ref,
    booking_type:bookingType,product_type:productType,
    customer_member_id:clean(input.customerMemberId,160)||null,
    customer_email:lower(input.customerEmail,400)||null,
    customer_name:clean(input.customerName,300)||null,
    status:safeBookingStatus(input.status,"draft"),
    payment_status:"unpaid",
    fulfillment_status:lower(input.fulfillmentStatus||"pending",80),
    origin:upper(input.origin,12)||null,destination:upper(input.destination,12)||null,
    departure_date:clean(input.departureDate||input.startDate,20)||null,
    return_date:clean(input.returnDate||input.endDate,20)||null,
    currency:upper(input.currency||"USD",3),total_amount:Math.max(0,Number(input.totalAmount||0)),
    source_page:"ALTEA_RESERVATIONS",source_channel:"riaintra-altea",
    created_by_agent_user_id:actor(session),assigned_agent_user_id:actor(session),
    supplier:"SKANDI",ticketing_status:"pending",
    payload:{
      tripTitle:clean(input.tripTitle,300),notes:clean(input.notes,4000),
      dcsAuthority:upper(input.dcsAuthority,40),operatingControl:upper(input.operatingControl,40),
      isCharter:input.isCharter===true,createdIn:"SKANDI_CORE_RESERVATIONS"
    }
  });
  const booking=rows[0];if(!booking?.id)throw new Error("BOOKING_CREATE_FAILED");
  await history(booking.id,"LOCAL_BOOKING_CREATED",{bookingReference:ref},session);
  return getAlteaBookingWorkspaceCore({bookingId:booking.id});
}


function bookingPatch(input={}){
  const p=obj(input),db={},payload={};
  if(p.bookingType!==undefined)db.booking_type=upper(p.bookingType,80);
  if(p.productType!==undefined){db.product_type=safeProductType(p.productType);if(db.product_type==="TRANSFER_ONLY")throw new Error("TRANSFER_PACKAGE_REQUIRED");}
  if(upper(p.bookingType)==="TRANSFER_ONLY")throw new Error("TRANSFER_PACKAGE_REQUIRED");
  if(p.status!==undefined)db.status=safeBookingStatus(p.status);
  if(p.paymentStatus!==undefined)throw new Error("PAYMENT_STATUS_CONTROLLED_BY_STRIPE");
  if(p.fulfillmentStatus!==undefined)db.fulfillment_status=lower(p.fulfillmentStatus,80);
  if(p.customerName!==undefined)db.customer_name=clean(p.customerName,300)||null;
  if(p.customerEmail!==undefined)db.customer_email=lower(p.customerEmail,400)||null;
  if(p.origin!==undefined)db.origin=upper(p.origin,12)||null;
  if(p.destination!==undefined)db.destination=upper(p.destination,12)||null;
  if(p.startDate!==undefined||p.departureDate!==undefined)db.departure_date=clean(p.startDate||p.departureDate,20)||null;
  if(p.endDate!==undefined||p.returnDate!==undefined)db.return_date=clean(p.endDate||p.returnDate,20)||null;
  if(p.currency!==undefined)db.currency=upper(p.currency,3);
  if(p.totalAmount!==undefined)db.total_amount=Math.max(0,Number(p.totalAmount||0));
  if(p.assignedAgentUserId!==undefined)db.assigned_agent_user_id=isUuid(p.assignedAgentUserId)?p.assignedAgentUserId:null;
  for(const key of ["tripTitle","transferControl","packageStatus","dcsAuthority","operatingControl","isCharter","notes","tourOperatorCode","destinationResortZone","durationNights","mealBoard","roomTypeCode","passengerAges"]){
    if(p[key]!==undefined)payload[key]=p[key];
  }
  return{db,payload};
}
export async function updateAlteaBookingCore(input={}){
  const session=await requireReservationsAccessCore({write:true});
  const id=clean(input.bookingId,80);if(!isUuid(id))throw new Error("BOOKING_REQUIRED");
  const before=await bookingRow(id);if(!before)throw new Error("BOOKING_NOT_FOUND");
  const mapped=bookingPatch(input.patch||{});
  const body={...mapped.db,updated_at:now()};
  if(Object.keys(mapped.payload).length)body.payload={...obj(before.payload),...mapped.payload};
  const version=before.updated_at;
  if(input.expectedVersion&&input.expectedVersion!==version)throw new Error("WORK_CHANGED");
  const updated=(await patch("altea_bookings",{id:qeq(id),updated_at:qeq(version)},body))[0];
  if(!updated)throw new Error("WORK_CHANGED");
  const changed=Object.keys({...mapped.db,...mapped.payload});
  const compare=["origin","destination","departure_date","return_date","total_amount","currency","status","product_type"];
  const changes=compare.filter(k=>changed.includes(k)&&before[k]!==updated[k]).map(k=>({field:k,from:before[k],to:updated[k]}));
  await history(id,"BOOKING_UPDATED",{changed,changes},session);
  return{ok:true,booking:bookingView(updated)};
}


function passengerPatch(input={},before={}){
  const p=obj(input),body={},payload={...obj(before.payload)};
  if(p.firstName!==undefined)body.first_name=clean(p.firstName,160)||null;
  if(p.lastName!==undefined)body.last_name=clean(p.lastName,160)||null;
  if(p.displayName!==undefined)body.display_name=clean(p.displayName,300)||null;
  if(p.paxType!==undefined)body.pax_type=safePaxType(p.paxType);
  if(p.gender!==undefined)body.gender=upper(p.gender,20)||null;
  if(p.dateOfBirth!==undefined)body.date_of_birth=clean(p.dateOfBirth,20)||null;
  if(p.nationality!==undefined)body.nationality=upper(p.nationality,3)||null;
  if(p.apisStatus!==undefined)body.apis_status=safeApis(p.apisStatus);
  if(p.documentStatus!==undefined)body.document_status=lower(p.documentStatus,80);
  if(p.checkinStatus!==undefined)body.checkin_status=lower(p.checkinStatus,80);
  if(p.seatNumber!==undefined)body.seat_number=upper(p.seatNumber,20)||null;
  if(p.sequenceNumber!==undefined)body.sequence_number=clean(p.sequenceNumber,30)||null;
  if(p.boardingStatus!==undefined)payload.boardingStatus=upper(p.boardingStatus,80);
  if(p.baggageCount!==undefined)payload.baggageCount=Math.max(0,Number(p.baggageCount||0));
  if(p.baggageWeight!==undefined)payload.baggageWeight=Math.max(0,Number(p.baggageWeight||0));
  if(p.payload&&typeof p.payload==="object"){
    if(Object.prototype.hasOwnProperty.call(p.payload,"transferDcs"))throw new Error("TRANSFER_DCS_REQUIRES_SERVICE");
    if(Object.keys(p.payload).some(k=>/^bcbp/i.test(k)))throw new Error("DCS_PAYLOAD_READ_ONLY");
    Object.assign(payload,p.payload);
  }
  body.payload=payload;body.updated_at=now();
  return body;
}
export async function updateAlteaPassengerCore(input={}){
  const session=await requireReservationsAccessCore({write:true});
  const id=clean(input.passengerId,80);if(!isUuid(id))throw new Error("PASSENGER_REQUIRED");
  const before=await passengerRow(id);if(!before)throw new Error("PASSENGER_NOT_FOUND");
  const updated=(await patch("altea_passengers",{id:qeq(id)},passengerPatch(input.patch||input,before)))[0]||before;
  await history(input.bookingId||before.booking_id,"PASSENGER_UPDATED",{passengerId:id},session);
  return{ok:true,passenger:passengerView(updated)};
}
export async function createAlteaPassengerCore(input={}){
  const session=await requireReservationsAccessCore({write:true});
  const bookingId=clean(input.bookingId,80);if(!isUuid(bookingId)||!(await bookingRow(bookingId)))throw new Error("BOOKING_REQUIRED");
  const existing=await select("altea_passengers",{select:"id",booking_id:qeq(bookingId),limit:"500"});
  if(Object.keys(obj(input.payload)).some(k=>/^bcbp/i.test(k)))throw Error("DCS_PAYLOAD_READ_ONLY");
  const passengerRef=clean(input.passengerRef,80)||`PAX${existing.length+1}`;
  const first=clean(input.firstName,160),last=clean(input.lastName,160);
  const rows=await insert("altea_passengers",{
    booking_id:bookingId,passenger_ref:passengerRef,pax_type:safePaxType(input.paxType),
    first_name:first||null,last_name:last||null,
    display_name:clean(input.displayName,300)||[first,last].filter(Boolean).join(" ")||null,
    gender:upper(input.gender,20)||null,date_of_birth:clean(input.dateOfBirth,20)||null,
    nationality:upper(input.nationality,3)||null,apis_status:safeApis(input.apisStatus),
    document_status:lower(input.documentStatus||"not_checked",80),
    checkin_status:lower(input.checkinStatus||"not_checked_in",80),
    seat_number:upper(input.seatNumber,20)||null,sequence_number:clean(input.sequenceNumber,30)||null,
    payload:obj(input.payload),supplier_passenger_id:clean(input.supplierPassengerId,160)||null
  });
  const passenger=rows[0];if(!passenger?.id)throw new Error("PASSENGER_CREATE_FAILED");
  await history(bookingId,"PASSENGER_CREATED",{passengerId:passenger.id,passengerRef},session);
  return{ok:true,passenger:passengerView(passenger)};
}
export async function addAlteaHistoryNoteCore(input={}){
  const session=await requireReservationsAccessCore({write:true});
  const bookingId=clean(input.bookingId,80);if(!isUuid(bookingId))throw new Error("BOOKING_REQUIRED");
  const note=clean(input.note||input.message,4000);if(!note)throw new Error("HISTORY_NOTE_REQUIRED");
  if(/^EXTERNAL_EXPERIENCE_/.test(upper(input.eventType,100)))throw new Error("EXPERIENCE_EVENT_REQUIRES_SERVICE");
  if(/^AGENCY_PAYMENT_COLLECTED$|^STRIPE_(?:PAYMENT|CAPTURE|CHARGE)/.test(upper(input.eventType,100)))throw new Error("PAYMENT_EVENT_REQUIRES_PROVIDER_VERIFICATION");
  const rows=await history(bookingId,input.eventType||"AGENT_NOTE",{note},session);
  return{ok:true,history:rows.map(historyView)};
}
export async function getAlteaDocumentCore(input={}){
  await requireReservationsAccessCore();
  const id=clean(input.documentId,80);
  if(!isUuid(id))throw new Error("DOCUMENT_REQUIRED");
  const row=(await select("altea_documents",{select:"*",id:qeq(id),limit:"1"}))[0];
  if(!row)throw new Error("DOCUMENT_NOT_FOUND");
  if(input.bookingId&&clean(input.bookingId,80)!==String(row.booking_id||""))throw new Error("DOCUMENT_BOOKING_MISMATCH");
  return{ok:true,document:documentView(row)};
}

export async function updateAlteaDocumentStatusCore(input={}){
  const session=await requireReservationsAccessCore({write:true});
  const id=clean(input.documentId,80);if(!isUuid(id))throw new Error("DOCUMENT_REQUIRED");
  const before=(await select("altea_documents",{select:"*",id:qeq(id),limit:"1"}))[0];
  if(!before)throw new Error("DOCUMENT_NOT_FOUND");
  const status=storageDocumentStatus(input.status);
  const updated=(await patch("altea_documents",{id:qeq(id)},{status,updated_at:now()}))[0]||before;
  await patch("altea_booking_documents",{provider_document_id:qeq(id)},{
    status:status==="issued"||status==="sent"||status==="reissued"?"ACTIVE":status.toUpperCase(),
    updated_at:now()
  });
  await history(before.booking_id,"DOCUMENT_STATUS_UPDATED",{documentId:id,status},session);
  return{ok:true,document:documentView(updated)};
}
export async function updateAlteaBookingComponentCore(input={}){
  const session=await requireReservationsAccessCore({write:true});
  const id=clean(input.componentId,80);if(!isUuid(id))throw new Error("BOOKING_COMPONENT_NOT_FOUND");
  const before=await componentRow(id);if(!before)throw new Error("BOOKING_COMPONENT_NOT_FOUND");
  const p=obj(input.patch||input),requestedStatus=upper(p.status,80);
  if(inventoryManagedComponent(before)){
    // A generic status/quantity/payload edit cannot reserve, reprice or release
    // capacity. The existing transactional release operation is the sole path.
    if(["REMOVED","CANCELLED","CANCELED"].includes(requestedStatus))return releaseReservationInventoryComponentCore({componentId:id});
    if(["quantity","currency","unitAmount","totalAmount","supplierReference","payload","title"].some(key=>p[key]!==undefined)||(p.status!==undefined&&requestedStatus!==upper(before.status,80)))throw new Error("Inventory-managed components must be serviced through inventory reservation and release.");
    return {ok:true,component:componentView(before)};
  }
  if(requestedStatus==="REMOVED")return releaseReservationInventoryComponentCore({componentId:id});
  // Never let the general editor mint or change inventory ownership metadata.
  if(p.payload!==undefined&&["datedInventoryId","inventoryEntityId","inventoryPublicId","source"].some(key=>Object.prototype.hasOwnProperty.call(obj(p.payload),key)&&obj(p.payload)[key]!==obj(before.payload)[key]))throw new Error("Inventory reservation metadata is managed by the reservation service.");
  const body={};
  if(p.title!==undefined)body.title=clean(p.title,400);
  if(p.status!==undefined)body.status=upper(p.status,80);
  if(p.quantity!==undefined)body.quantity=Math.max(1,Math.min(99,Number(p.quantity||1)));
  if(p.currency!==undefined)body.currency=upper(p.currency,3)||null;
  if(p.unitAmount!==undefined)body.unit_amount=Math.max(0,Number(p.unitAmount||0));
  if(p.totalAmount!==undefined)body.total_amount=Math.max(0,Number(p.totalAmount||0));
  if(p.supplierReference!==undefined)body.supplier_reference=clean(p.supplierReference,300)||null;
  if(p.payload!==undefined)body.payload={...obj(before.payload),...obj(p.payload)};
  body.updated_at=now();
  const updated=(await patch("altea_booking_components",{id:qeq(id)},body))[0]||before;
  await history(before.booking_id,"COMPONENT_UPDATED",{componentId:id},session);
  return{ok:true,component:componentView(updated)};
}


function supplierStatus(order={}){
  const s=lower(order.status,80);
  if(s==="cancelled"||s==="canceled"||order.cancelledAt)return"cancelled";
  if(s==="ticketed")return"ticketed";
  if(s==="confirmed"||s==="active")return"confirmed";
  if(s==="held"||s==="pending")return"payment_pending";
  return"warning";
}
// Fail before starting a new supplier mutation if the matching transaction migration is absent.
export async function requireReservationSyncReadyCore(){
  await requireReservationsAccessCore({write:true});
  const ready=await rpcRequest({functionName:"altea_reservation_sync_ready_v1",body:{}});
  if(ready!==true)throw new Error("ALTEA_SYNC_MIGRATION_REQUIRED");
}
export async function recordSupplierSyncIssueCore({orderId,eventType,status="failed",code=""}={}){
  const session=await requireReservationsAccessCore({write:true});
  await insert("altea_sync_events",{source_system:"DUFFEL",event_type:upper(eventType,100),
    entity_type:"SUPPLIER_ORDER",entity_id:clean(orderId,160)||null,status:status==="pending"?"pending":"failed",
    message:"Supplier outcome requires reservation reconciliation.",
    payload:{code:upper(code,80)||"ALTEA_SYNC_REVIEW_REQUIRED"},created_by_agent_user_id:actor(session)});
}
export async function syncDuffelOrderToAlteaCore(input={}){
  const session=await requireReservationsAccessCore({write:true});
  const rawOrder=obj(input.order);if(!clean(rawOrder.id,160))throw new Error("DUFFEL_ORDER_REQUIRED");
  const bookingInput=obj(input.bookingInput);
  const enriched=await enrichDuffelFlightPayloadCore({order:rawOrder,offer:obj(bookingInput.offer)});
  const order=obj(enriched.order);
  // The booked order, not an old offer, owns the actual itinerary.
  const flightDetails=buildFlightDetails(order);
  const supplierId=clean(order.id,160);
  if(!/^ord_[A-Za-z0-9_]+$/.test(supplierId))throw new Error("DUFFEL_ORDER_REQUIRED");
  const matches=await select("altea_bookings",{select:"*",supplier:qeq("DUFFEL"),supplier_order_id:qeq(supplierId),limit:"2"});
  if(matches.length>1)throw new Error("ALTEA_SUPPLIER_ID_CONFLICT");
  const existing=matches[0]||null;
  // Airline locators are not globally unique. Never attach an order by locator alone.
  const ref=existing?.booking_reference||`DUF-${supplierId}`;
  if(!existing&&(await select("altea_bookings",{select:"id",booking_reference:qeq(ref),limit:"1"})).length)throw new Error("ALTEA_BOOKING_REFERENCE_CONFLICT");
  const preserveMaster=Boolean(existing?.cart_id||existing&&existing.product_type!=="FLIGHT_ONLY");
  const currentStatus=supplierStatus(order);
  const previousOrder=obj(existing?.payload?.duffelOrder||existing?.payload?.airOrder);
  if(previousOrder.updatedAt&&order.updatedAt&&Date.parse(previousOrder.updatedAt)>Date.parse(order.updatedAt))throw new Error("ALTEA_SUPPLIER_SNAPSHOT_STALE");
  const firstSlice=arr(order.slices)[0]||{};
  const lastSlice=arr(order.slices).at(-1)||firstSlice;
  const origin=upper(order.origin||firstSlice.origin?.iataCode||firstSlice.origin?.iata_code||firstSlice.origin,12);
  const destination=upper(order.destination||lastSlice.destination?.iataCode||lastSlice.destination?.iata_code||lastSlice.destination,12);
  const body={
    booking_reference:ref,pnr_locator:clean(order.bookingReference||order.booking_reference||ref,80),
    booking_type:existing?.booking_type||"DUFFEL_ORDER",product_type:existing?.product_type||"FLIGHT_ONLY",
    customer_email:existing?.customer_email||lower(bookingInput.customerEmail||bookingInput.email||order.email,400)||null,
    customer_name:existing?.customer_name||clean(bookingInput.customerName||order.customerName,300)||null,
    status:preserveMaster?(currentStatus==="cancelled"?(existing.product_type==="FLIGHT_ONLY"?"cancelled":"warning"):existing.status):(existing?.status==="ticketed"&&currentStatus==="confirmed"?"ticketed":currentStatus),payment_status:existing?.payment_status||"unpaid",
    fulfillment_status:existing?.fulfillment_status||"pending",
    origin:preserveMaster?existing.origin:origin||existing?.origin||null,destination:preserveMaster?existing.destination:destination||existing?.destination||null,
    departure_date:preserveMaster?existing.departure_date:clean(order.departureDate||firstSlice.departureDate||firstSlice.segments?.[0]?.departingAt,20).slice(0,10)||existing?.departure_date||null,
    return_date:preserveMaster?existing.return_date:clean(order.returnDate||lastSlice.arrivalDate,20).slice(0,10)||existing?.return_date||null,
    currency:preserveMaster?existing.currency:upper(order.currency||order.totalCurrency||bookingInput.currency||existing?.currency||"USD",3),
    total_amount:preserveMaster?existing.total_amount:Math.max(0,Number(order.totalAmount??order.total_amount??existing?.total_amount??0)),
    source_page:existing?.source_page||"ALTEA_RESERVATIONS",source_channel:existing?.source_channel||"riaintra-altea",
    assigned_agent_user_id:existing?existing.assigned_agent_user_id:actor(session),supplier:"DUFFEL",supplier_order_id:supplierId,
    supplier_booking_reference:clean(order.bookingReference||order.booking_reference,160)||null,
    supplier_offer_id:clean(order.offerId||existing?.supplier_offer_id||bookingInput.offerId,160)||null,
    ticketing_status:lower(order.ticketingStatus||existing?.ticketing_status||"pending",80),
    payload:{...obj(existing?.payload),duffelOrder:order,flightDetails:flightDetails.segments.length?flightDetails:existing?.payload?.flightDetails||null,
      flightDataSources:["DUFFEL","SKANDI_BAGGAGE_ALLOWANCE"],lastSupplierSyncAt:now()}
  };
  // Only real supplier passenger identifiers are accepted. A partial snapshot cannot create new passengers.
  const passengers=arr(order.passengers).map(p=>({
    supplier_passenger_id:clean(p.id,160),pax_type:clean(p.paxType||p.type,10)||null,
    first_name:clean(p.givenName||p.firstName||p.given_name,160)||null,
    last_name:clean(p.familyName||p.lastName||p.family_name,160)||null,
    gender:upper(p.gender,20)||null,date_of_birth:clean(p.bornOn||p.dateOfBirth||p.born_on,20)||null,
    nationality:upper(p.nationality,3)||null
  }));
  if(passengers.some(p=>!p.supplier_passenger_id)||new Set(passengers.map(p=>p.supplier_passenger_id)).size!==passengers.length)throw new Error("ALTEA_PASSENGER_ID_CONFLICT");
  if(!existing&&(!passengers.length||!flightDetails.segments.length))throw new Error("ALTEA_SUPPLIER_SNAPSHOT_INCOMPLETE");
  const result=await rpcRequest({functionName:"altea_sync_duffel_order_v1",body:{
    p_expected_id:existing?.id||null,p_expected_updated_at:existing?.updated_at||null,
    p_booking:body,p_passengers:passengers,p_actor:actor(session),p_event_type:upper(input.eventType||"DUFFEL_ORDER_SYNCED",100)
  }});
  const receipt=Array.isArray(result)?result[0]:result;
  if(!receipt?.booking_id||receipt.supplier_order_id!==supplierId)throw new Error("ALTEA_DUFFEL_SYNC_FAILED");
  return getAlteaBookingWorkspaceCore({bookingId:receipt.booking_id});
}


function groundBookingType(value){
  const t=upper(value,80);
  if(t==="HOTEL"||t==="STAY"||t==="STAYS")return"HOTEL";
  if(t==="CAR"||t==="CARS"||t==="CAR_RENTAL")return"CAR_RENTAL";
  throw new Error("GROUND_COMPONENT_TYPE_INVALID");
}
function groundBookingTitle(type,b={}){
  if(type==="HOTEL")return clean(b.accommodation?.name||b.title||"Hotel",220);
  return clean([b.car?.name,b.supplier?.name].filter(Boolean).join(" · ")||b.title||"Car Rental",220);
}
function groundBookingPayload(type,b={}){
  if(type==="HOTEL")return{
    provider:"DUFFEL",reference:b.reference||"",quoteId:b.quoteId||"",
    checkInDate:b.checkInDate||null,checkOutDate:b.checkOutDate||null,
    paymentType:b.paymentType||"",accommodation:b.accommodation||null,
    ...(Number.isInteger(b.rooms)&&b.rooms>0?{roomCount:b.rooms}:{}),
    ...(b.boardType?{boardType:clean(b.boardType,80)}:{}),
    guests:arr(b.guests),cancelledAt:b.cancelledAt||null,confirmedAt:b.confirmedAt||null
  };
  return{
    provider:"DUFFEL",reference:b.reference||"",quoteId:b.quoteId||"",paymentType:b.paymentType||"",
    pickupDate:b.pickupDate||null,pickupTime:b.pickupTime||"",dropoffDate:b.dropoffDate||null,
    dropoffTime:b.dropoffTime||"",pickupLocation:b.pickupLocation||null,dropoffLocation:b.dropoffLocation||null,
    car:b.car||null,supplier:b.supplier||null,driver:b.driver||null,conditions:arr(b.conditions),charges:arr(b.charges),
    privacyPolicies:arr(b.privacyPolicies),cancelledAt:b.cancelledAt||null,confirmedAt:b.confirmedAt||null
  };
}
export async function syncDuffelGroundBookingToAlteaCore(input={}){
  const session=await requireReservationsAccessCore({write:true});
  const bookingId=clean(input.alteaBookingId||input.bookingId,80);
  if(!isUuid(bookingId)||!(await bookingRow(bookingId)))throw new Error("BOOKING_NOT_FOUND");
  const providerBooking=obj(input.providerBooking||input.booking);
  const supplierReference=clean(providerBooking.id,180);
  if(!supplierReference)throw new Error("DUFFEL_GROUND_BOOKING_REQUIRED");
  const type=groundBookingType(input.componentType||input.type||input.productType);
  const existing=(await select("altea_booking_components",{
    select:"*",booking_id:qeq(bookingId),supplier:qeq("DUFFEL"),supplier_reference:qeq(supplierReference),limit:"1"
  }))[0]||null;
  const amount=Math.max(0,Number(providerBooking.totalAmount||0));
  const body={
    booking_id:bookingId,component_type:type,supplier:"DUFFEL",supplier_reference:supplierReference,
    title:groundBookingTitle(type,providerBooking),status:upper(providerBooking.status||"CONFIRMED",40),quantity:1,
    currency:upper(providerBooking.totalCurrency||existing?.currency||"USD",3),unit_amount:amount,total_amount:amount,
    payload:{...obj(existing?.payload),...groundBookingPayload(type,providerBooking),lastSupplierSyncAt:now()},updated_at:now()
  };
  let saved;
  if(existing?.id)saved=(await patch("altea_booking_components",{id:qeq(existing.id)},body))[0]||existing;
  else saved=(await insert("altea_booking_components",body))[0]||null;
  if(!saved?.id)throw new Error("ALTEA_GROUND_SYNC_FAILED");
  await history(bookingId,input.eventType||`DUFFEL_${type}_BOOKING_SYNCED`,{
    componentId:saved.id,supplierReference,eventType:input.eventType||null
  },session);
  return getAlteaBookingWorkspaceCore({bookingId});
}


function matchTransferGeography(transfer,airport,hotelLocations){
  const d=transfer.details||{},o=transfer.operations||{};
  const norm=v=>String(v||"").trim().toUpperCase();
  if(transfer.entity_type!=="TRANSFER"||transfer.status!=="PUBLISHED"||transfer.active!==true||transfer.altea_visible!==true||o.bookingAvailable!==true||o.requestOnly===true)return false;
  if(!airport||norm(d.airportIata)!==norm(airport))return false;
  const target=String(d.areaId||d.destinationId||"").trim();
  return Boolean(target&&hotelLocations.includes(target));
}
// Keep the existing package/airport/hotel matching contract, but do not
// advertise a managed departure that the transactional ALTEA guard rejects.
function managedPackageTransferQuote(transfer,line,quantity,currency,instant){
  const details=obj(transfer.details),commercial=obj(transfer.commercial),operations=obj(transfer.operations);
  if(operations.inventorySalesControlVersion!=="ALTEA_V1")return undefined;
  if(transfer.status!=="PUBLISHED"||transfer.active!==true||transfer.customer_visible!==true||transfer.altea_visible!==true||
     operations.bookingAvailable!==true||operations.requestOnly===true||details.direction!=="INBOUND"||
     !Number.isSafeInteger(quantity)||quantity<1||quantity>99)return null;
  const quote=inventoryDatedSaleQuote(line,{id:transfer.id,entityType:"TRANSFER",details,commercial,operations},instant);
  return quote&&quote.available>=quantity&&quote.currency===currency?quote:null;
}
export async function getPackageTransferMatchesCore(input={}){
  await requireReservationsAccessCore();
  const bookingId=clean(input.bookingId,80);
  if(!isUuid(bookingId))throw new Error("BOOKING_REQUIRED");
  const b=await bookingRow(bookingId);
  if(!b)throw new Error("BOOKING_NOT_FOUND");
  const empty=reason=>({bookingId,items:[],reason});
  if(!["MIXED_PACKAGE","CHARTER_PACKAGE"].includes(upper(b.product_type))&&!["DYNAMIC_PACKAGE","SKANDI_PACKAGE","GROUP_BOOKING"].includes(upper(b.booking_type)))return empty("Save the PNR as a package first.");
  if(["CANCELLED","CANCELED"].includes(upper(b.status)))return empty("The booking is cancelled.");
  const [components,segments,pax]=await Promise.all([
    select("altea_booking_components",{select:"*",booking_id:qeq(bookingId),limit:"1000"}),
    select("altea_segments",{select:"*",booking_id:qeq(bookingId),limit:"1000"}),
    select("altea_passengers",{select:"id",booking_id:qeq(bookingId),limit:"500"})
  ]);
  const live=row=>!["REMOVED","CANCELLED","CANCELED","VOID","UN","UC","HX","XX"].includes(upper(row.status));
  const hotels=components.filter(c=>upper(c.component_type)==="HOTEL"&&live(c));
  if(hotels.length!==1||!isUuid(hotels[0].source_entity_id))return empty("A single hotel linked to canonical Inventory Control is required. Unmapped supplier hotels cannot be matched safely.");
  const hotel=(await select("inventory_master_entities",{select:"id,entity_type,parent_entity_id,details,name",id:qeq(hotels[0].source_entity_id),limit:"1"}))[0];
  if(!hotel||hotel.entity_type!=="HOTEL")return empty("The selected hotel's inventory relationship is unavailable.");
  const order=obj(obj(b.payload).duffelOrder);
  const firstSlice=arr(order.slices)[0],last=arr(firstSlice?.segments).at(-1);
  // Do not use booking.destination: return itineraries can store the home airport there.
  let airport=upper(last?.destination?.iataCode||last?.destination?.iata_code,8);
  let arrival=clean(last?.arrivingAt||last?.arriving_at,40);
  if(!airport||!arrival){
    const air=segments.filter(s=>["AIR","FLIGHT"].includes(upper(s.segment_type))&&live(s)&&s.destination&&s.end_date&&s.end_time);
    if(air.length!==1)return empty("An unambiguous recorded arrival flight and arrival time are required.");
    airport=upper(air[0].destination,8);arrival=`${air[0].end_date}T${air[0].end_time}`;
  }
  if(!/^[A-Z]{3}$/.test(airport)||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(arrival))return empty("Recorded arrival details are incomplete.");
  const date=arrival.slice(0,10),time=arrival.slice(11,16);
  const hp=obj(hotel.details),locations=new Set([hp.areaId,hp.destinationId,hotel.parent_entity_id].filter(isUuid));
  let parent=hotel.parent_entity_id;
  for(let depth=0;isUuid(parent)&&depth<6;depth++){
    const row=(await select("inventory_master_entities",{select:"id,entity_type,parent_entity_id",id:qeq(parent),limit:"1"}))[0];
    if(!row||!["AREA","CITY","DESTINATION"].includes(upper(row.entity_type)))break;
    locations.add(row.id);parent=row.parent_entity_id;
  }
  const transfers=await loadAllInventoryRows(select,{select:"id,public_id,entity_type,code,name,status,active,customer_visible,altea_visible,details,commercial,operations",entity_type:"eq.TRANSFER",status:"eq.PUBLISHED",active:"eq.true",altea_visible:"eq.true",order:"name.asc,id.asc",limit:"1500"});
  const matches=transfers.filter(t=>matchTransferGeography(t,airport,[...locations]));
  const items=[];
  for(const t of matches){
    const d=obj(t.details),c=obj(t.commercial),n=pax.length;
    const lines=await select("inventory_dated_inventory",{select:"*",entity_id:qeq(t.id),service_date:qeq(date),order:"start_time.asc",limit:"250"});
    const alreadyAdded=components.some(x=>x.source_entity_id===t.id&&live(x));
    const eligible=lines.filter(x=>{
      if(alreadyAdded||!x.start_time||String(x.start_time).slice(0,5)<time)return false;
      const managed=managedPackageTransferQuote(t,x,n,upper(b.currency),Date.now());
      if(managed!==undefined)return managed!==null;
      // Unenrolled legacy products retain their existing staff workflow.
      return n>0&&n<=99&&Number(d.vehicleCapacity||0)>=n&&x.stop_sale!==true&&x.blackout!==true&&["OPEN","AVAILABLE"].includes(upper(x.status))&&Number(x.available)>=n&&date>=now().slice(0,10)&&["INBOUND","ROUNDTRIP"].includes(upper(d.direction))&&upper(x.price_basis||c.priceBasis)==="PER_PERSON_ONE_WAY"&&upper(x.currency||c.currency)===upper(b.currency)&&Number(x.public_price||x.adult_price||c.publicPrice)>0;
    });
    items.push({id:t.id,name:t.name,code:t.code,airport,hotel:hotel.name,serviceDate:date,arrivalTime:time,quantity:n,priceBasis:c.priceBasis||"",direction:d.direction||"",vehicleCapacity:d.vehicleCapacity??null,publicPrice:c.publicPrice??null,currency:c.currency||"",dated:eligible.map(x=>({id:x.id,serviceDate:x.service_date,startTime:x.start_time,available:x.available,publicPrice:Number(x.public_price||x.adult_price||c.publicPrice),currency:x.currency||c.currency})),reason:alreadyAdded?"Already present on the PNR":eligible.length?"Matching departure available":"Route matches; no verified eligible inbound departure / price / passenger capacity."});
  }
  return {bookingId,airport,hotel:hotel.name,serviceDate:date,arrivalTime:time,items,reason:items.length?"":"No published transfer matches both the arrival airport and hotel destination."};
}

// Provider tickets are discovery/redirect only. No local price, allocation or PNR mutation.
function reservationAffiliateTicket(row){
  return upper(row.source,80)==="TIQETS"||row.details?.distributionMode==="AFFILIATE_REDIRECT"||/^TIQ-[1-9][0-9]*$/.test(row.code||"");
}
async function reservationTiqetsOffer(row,input={}){
  const unavailable=(status)=>({status,variants:[],price:null,currency:"",affiliateUrl:"",dates:[],checkedAt:""});
  if(row.entity_type!=="PARTNER_TICKET"||row.source!=="TIQETS"||!row.source_reference||row.status!=="PUBLISHED"||row.active!==true||row.customer_visible!==true||row.altea_visible!==true)return unavailable("NOT_PUBLISHED");
  const start=clean(input.serviceDate,20)||now().slice(0,10);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(start)||!Number.isFinite(Date.parse(start))||new Date(start).toISOString().slice(0,10)!==start||start<now().slice(0,10))return unavailable("INVALID_SERVICE_DATE");
  const end=input.serviceDate?start:new Date(Date.parse(start)+30*86400000).toISOString().slice(0,10);
  const currency=/^[A-Z]{3}$/.test(upper(input.currency,3))?upper(input.currency,3):"USD";
  try{
    const [product,availability]=await Promise.all([getTiqetsProductDetails(row.source_reference,{language:"EN",currency}),inspectTiqetsAvailability(row.source_reference,start,end,{language:"EN",currency})]);
    const verified=availability.availabilityVerified===true;
    const dates=verified?arr(availability.dates).filter(d=>Number(d.availability)>0||arr(d.timeslots).some(t=>Number(t.availability)>0)).map(d=>({date:d.date,availability:d.availability,price:d.price,currency:d.currency,times:arr(d.timeslots).filter(t=>Number(t.availability)>0).map(t=>t.time)})):[];
    const variants=arr(product.variants).filter(v=>v.id&&v.addon!==true).map(v=>({id:v.id,label:v.label,description:v.description,cancellation:v.cancellation?.policy||"",ageFrom:v.ageFrom,ageTo:v.ageTo}));
    const live=verified&&availability.salesEnabled===true&&product.saleStatus==="available";
    const link=live&&dates.length&&Array.isArray(product.variants)&&variants.length?await verifiedTiqetsAffiliateUrl(product):"";
    const price=live&&dates.length&&product.currency===currency?(product.displayPrice??product.price):null;
    return {status:!verified?"AVAILABILITY_UNVERIFIED":!live?"OFF_SALE":!dates.length?"NO_AVAILABLE_DATE":!variants.length?"VARIANTS_UNVERIFIED":!link?"ATTRIBUTION_UNVERIFIED":"READY",
      variants,price:Number.isFinite(price)&&price>=0?price:null,currency:Number.isFinite(price)&&price>=0?currency:"",affiliateUrl:link,dates,checkedAt:availability.checkedAt||"",requestedDate:input.serviceDate||""};
  }catch(_){return unavailable("SUPPLIER_UNAVAILABLE");}
}
const EXPERIENCE_OFFER_TABLE="altea_external_experience_offers";
function experienceError(code,message){const e=new Error(code);e.code=code;e.publicMessage=message;return e;}
function experienceText(v,n=240){return clean(v,n).replace(/[<>\u0000-\u001F\u007F]/g," ").replace(/\$\{|\{\{|\}\}/g," ").trim();}
function externalExperienceView(r){
  return {id:r.id,bookingId:r.booking_id,entityId:r.entity_id,supplier:r.supplier,productName:r.product_name,variantId:r.variant_id,variantLabel:r.variant_label,serviceDate:r.service_date,quantity:r.quantity,passengerIds:arr(r.passenger_ids),currency:r.currency,referencePrice:r.reference_price==null?null:Number(r.reference_price),affiliateUrl:r.affiliate_url,checkedAt:r.checked_at,language:r.language,deliveryStatus:r.delivery_status,supplierStatus:r.supplier_status,createdByAgentUserId:r.created_by_agent_user_id,createdAt:r.created_at,triggerRequestedAt:r.trigger_requested_at};
}
const EXPERIENCE_EMAIL_COPY={
  EN:["Your selected SKANDI experience","Your travel advisor has selected this experience for you.","Complete booking with Tiqets","Payment is made directly to Tiqets. The selected date and ticket are recommendations; choose them at checkout. Final price, availability, cancellation terms and tickets are provided by Tiqets. No reservation or payment has been confirmed by SKANDI."],
  SV:["Din utvalda SKANDI-upplevelse","Din reserådgivare har valt denna upplevelse åt dig.","Slutför bokningen hos Tiqets","Betalning sker direkt till Tiqets. Valt datum och biljett är rekommendationer; välj dem vid bokningen. Slutpris, tillgänglighet, avbokningsvillkor och biljetter tillhandahålls av Tiqets. SKANDI har inte bekräftat någon bokning eller betalning."],
  NO:["Din utvalgte SKANDI-opplevelse","Reiserådgiveren din har valgt denne opplevelsen for deg.","Fullfør bestillingen hos Tiqets","Betaling skjer direkte til Tiqets. Valgt dato og billett er anbefalinger; velg dem ved bestilling. Endelig pris, tilgjengelighet, avbestillingsvilkår og billetter leveres av Tiqets. SKANDI har ikke bekreftet noen bestilling eller betaling."],
  DA:["Din udvalgte SKANDI-oplevelse","Din rejserådgiver har valgt denne oplevelse til dig.","Gennemfør bestillingen hos Tiqets","Betaling sker direkte til Tiqets. Valgt dato og billet er anbefalinger; vælg dem ved bestilling. Endelig pris, tilgængelighed, afbestillingsvilkår og billetter leveres af Tiqets. SKANDI har ikke bekræftet en bestilling eller betaling."],
  FI:["Valitsemasi SKANDI-elämys","Matkaneuvojasi on valinnut tämän elämyksen sinulle.","Viimeistele varaus Tiqetsissä","Maksu suoritetaan suoraan Tiqetsille. Valittu päivämäärä ja lippu ovat suosituksia; valitse ne varatessasi. Tiqets vahvistaa hinnan, saatavuuden ja peruutusehdot sekä toimittaa liput. SKANDI ei ole vahvistanut varausta tai maksua."]
};
function experienceAgeOn(dob,date){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(dob||"")||!Number.isFinite(Date.parse(dob))||dob>date)return null;
  return Number(date.slice(0,4))-Number(dob.slice(0,4))-(date.slice(5)<dob.slice(5)?1:0);
}
async function verifiedExternalSelection(input,booking){
  const entityId=clean(input.entityId,80),serviceDate=clean(input.serviceDate,20),variantId=clean(input.variantId,100),passengerIds=arr(input.passengerIds).map(v=>clean(v,80)).sort();
  if(!isUuid(entityId)||!variantId||!/^\d{4}-\d{2}-\d{2}$/.test(serviceDate)||!Number.isFinite(Date.parse(serviceDate))||new Date(serviceDate).toISOString().slice(0,10)!==serviceDate||serviceDate<now().slice(0,10)||!passengerIds.length||passengerIds.length>99||new Set(passengerIds).size!==passengerIds.length||passengerIds.some(v=>!isUuid(v)))throw experienceError("EXPERIENCE_SELECTION_INVALID","Choose a future service date, ticket variant and travelers from the booking.");
  if(booking.departure_date&&serviceDate<booking.departure_date||booking.return_date&&serviceDate>booking.return_date)throw experienceError("EXPERIENCE_DATE_OUTSIDE_TRIP","The selected experience date is outside this booking's travel dates.");
  const [entity,passengers]=await Promise.all([select("inventory_master_entities",{select:"*",id:qeq(entityId),limit:"1"}).then(r=>r[0]),select("altea_passengers",{select:"id,date_of_birth",booking_id:qeq(booking.id),limit:"500"})]);
  if(!entity)throw experienceError("EXPERIENCE_NOT_FOUND","The selected experience no longer exists.");
  const currency=upper(booking.currency,3);
  if(!/^[A-Z]{3}$/.test(currency))throw experienceError("EXPERIENCE_CURRENCY_INVALID","Set the booking currency before requesting the supplier link.");
  const offer=await reservationTiqetsOffer(entity,{serviceDate,currency});
  const variant=arr(offer.variants).find(v=>String(v.id)===variantId),date=arr(offer.dates).find(d=>d.date===serviceDate);
  if(offer.status!=="READY"||!variant||!date||!offer.affiliateUrl)throw experienceError("EXPERIENCE_SUPPLIER_UNAVAILABLE","Supplier availability, ticket selection or attributed link could not be verified. Refresh the product.");
  // Essential returns product-level availability, not a guaranteed variant/quantity hold.
  // Age constraints are checked when supplied by the provider, not invented.
  for(const id of passengerIds){const p=passengers.find(v=>v.id===id);if(!p)throw experienceError("EXPERIENCE_PASSENGER_INVALID","Select only travelers belonging to this booking.");
    const min=variant.ageFrom==null||variant.ageFrom===""?null:Number(variant.ageFrom),max=variant.ageTo==null||variant.ageTo===""?null:Number(variant.ageTo),age=experienceAgeOn(p.date_of_birth,serviceDate);
    if((Number.isFinite(min)||Number.isFinite(max))&&(age==null||Number.isFinite(min)&&age<min||Number.isFinite(max)&&age>max))throw experienceError("EXPERIENCE_AGE_REVIEW_REQUIRED","Check the selected travelers' dates of birth against the supplier's ticket age restrictions.");
  }
  return {entity,serviceDate,variantId,variant,passengerIds,currency,offer};
}
function experienceRecipient(booking){
  const email=lower(booking?.customer_email,254);
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw experienceError("EXPERIENCE_EMAIL_REQUIRED","Save a valid lead customer email in the booking file first.");
  return email;
}
async function experienceBooking(id){
  if(!isUuid(id))throw experienceError("BOOKING_REQUIRED","Open a booking file first.");
  const b=await bookingRow(id);
  if(!b||["CANCELLED","CANCELED"].includes(upper(b.status,80)))throw experienceError("BOOKING_NOT_AVAILABLE","The booking is unavailable or cancelled.");
  return b;
}
export async function createExternalExperienceOfferCore(input={}){
  const session=await requireReservationsAccessCore({write:true}),agentId=actor(session);
  if(!agentId)throw experienceError("EXPERIENCE_AGENT_REQUIRED","An identified staff account is required.");
  const booking=await experienceBooking(input.bookingId),customerEmail=experienceRecipient(booking);
  const selection=await verifiedExternalSelection(input,booking),{entity,variant,variantId,serviceDate,passengerIds,currency,offer}=selection;
  const language=upper(input.language||obj(booking.payload).language||obj(booking.payload).customerLanguage||"EN",2);
  if(!Object.hasOwn(EXPERIENCE_EMAIL_COPY,language))throw experienceError("EXPERIENCE_LANGUAGE_INVALID","Select a supported customer language.");
  const selectionKey=createHash("sha256").update(JSON.stringify([booking.id,entity.id,serviceDate,variantId,passengerIds])).digest("hex");
  const saved=await rpcRequest({functionName:"altea_create_external_experience_offer",body:{p_offer:{booking_id:booking.id,entity_id:entity.id,created_by_agent_user_id:agentId,supplier_product_id:String(entity.source_reference),selection_key:selectionKey,variant_id:variantId,variant_label:experienceText(variant.label||variantId),service_date:serviceDate,quantity:passengerIds.length,passenger_ids:passengerIds,currency,reference_price:offer.price,affiliate_url:offer.affiliateUrl,checked_at:offer.checkedAt||now(),customer_email:customerEmail,language}}});
  const row=Array.isArray(saved)?saved[0]:saved;
  if(!row?.id||row.booking_id!==booking.id||row.selection_key!==selectionKey)throw experienceError("EXPERIENCE_OFFER_NOT_SAVED","No verified offer record was returned. Refresh the booking before retrying.");
  return {ok:true,offer:externalExperienceView(row)};
}
export async function requestExternalExperiencePaymentCore(input={}){
  const session=await requireReservationsAccessCore({write:true}),agentId=actor(session);
  if(!agentId||!isUuid(input.offerId))throw experienceError("EXPERIENCE_OFFER_REQUIRED","Select a saved experience offer.");
  const booking=await experienceBooking(input.bookingId);
  const row=(await select(EXPERIENCE_OFFER_TABLE,{select:"*",id:qeq(input.offerId),booking_id:qeq(booking.id),limit:"1"}))[0];
  if(!row)throw experienceError("EXPERIENCE_OFFER_NOT_FOUND","The offer was not found on this booking.");
  if(row.delivery_status!=="OFFER_CREATED")return {ok:true,offer:externalExperienceView(row),alreadyRequested:true};
  const email=experienceRecipient(booking);
  if(email!==row.customer_email)throw experienceError("EXPERIENCE_RECIPIENT_CHANGED","The booking contact has changed. Reconcile the saved offer before sending.");
  const triggerId=await experiencePaymentTriggerCore();
  const {offer}=await verifiedExternalSelection({entityId:row.entity_id,serviceDate:row.service_date,variantId:row.variant_id,passengerIds:row.passenger_ids},booking);
  if(upper(booking.currency,3)!==row.currency)throw experienceError("EXPERIENCE_CURRENCY_CHANGED","The booking currency changed; review the offer before sending.");
  const claimResult=await rpcRequest({functionName:"altea_claim_external_experience_email",body:{p_booking_id:booking.id,p_offer_id:row.id,p_email:email,p_agent_id:agentId,p_url:offer.affiliateUrl,p_price:offer.price,p_checked_at:offer.checkedAt||now()}});
  const claimed=Array.isArray(claimResult)?claimResult[0]:claimResult;
  if(claimed?.id!==row.id||claimed.delivery_status!=="DISPATCHING")throw experienceError("EXPERIENCE_DISPATCH_ALREADY_CLAIMED","Another dispatch may be in progress. Refresh the booking; do not send again.");
  const [subject,intro,buttonLabel,notice]=EXPERIENCE_EMAIL_COPY[row.language]||EXPERIENCE_EMAIL_COPY.EN;
  const payload={eventType:"EXPERIENCE_PAYMENT_LINK_REQUESTED",offerId:row.id,bookingReference:experienceText(booking.booking_reference||booking.pnr_locator,120),customerEmail:email,customerName:experienceText(booking.customer_name),language:row.language,subject,intro,buttonLabel,notice,productName:experienceText(row.product_name),ticketVariant:experienceText(row.variant_label),serviceDate:row.service_date,quantity:row.quantity,supplier:"Tiqets",currency:row.currency,referencePrice:offer.price==null?"":row.currency+" "+String(offer.price),paymentUrl:offer.affiliateUrl,paymentRecipient:"Tiqets",paymentStatus:"EXTERNAL_UNVERIFIED"};
  let deliveryStatus="LINK_REQUESTED";
  try{await dispatchExperiencePaymentEmailCore(triggerId,payload);}catch(_){deliveryStatus="DELIVERY_UNKNOWN";}
  const result=await patch(EXPERIENCE_OFFER_TABLE,{id:qeq(row.id),delivery_status:"eq.DISPATCHING"},{delivery_status:deliveryStatus,trigger_requested_at:deliveryStatus==="LINK_REQUESTED"?now():null,updated_at:now()});
  if(result.length!==1)throw experienceError("EXPERIENCE_DISPATCH_RECONCILE","Dispatch may have been requested. Reconcile the automation log before any further action.");
  // The ledger is authoritative even if a separate audit append fails.
  try{await history(booking.id,"EXTERNAL_EXPERIENCE_"+deliveryStatus,{offerId:row.id,supplier:"TIQETS"},session);}catch(_){/* dispatch state remains persisted */}
  return {ok:true,offer:externalExperienceView(result[0])};
}
function reservationManagedDepartureQuote(row,entity){
  return inventoryDatedSaleQuote(row,{id:entity.id,entityType:entity.entity_type,details:obj(entity.details),commercial:obj(entity.commercial),operations:obj(entity.operations)});
}
export async function searchReservationInventoryCore(input={}){
  await requireReservationsAccessCore();
  const q=lower(input.query,200),type=upper(input.entityType||input.type,80),date=clean(input.serviceDate,20);
  const types=type&&SELLABLE_TYPES.has(type)?new Set([type]):SELLABLE_TYPES;
  const supplierEntityId=clean(input.supplierEntityId,80);
  if(supplierEntityId&&(!isUuid(supplierEntityId)||type!=="PARTNER_TICKET"))throw new Error("SUPPLIER_PRODUCT_SELECTION_INVALID");
  const rows=await loadAllInventoryRows(select,{
    select:"id,public_id,entity_type,code,name,slug,status,active,customer_visible,altea_visible,featured,details,commercial,operations,source,source_reference",
    active:"eq.true",altea_visible:"eq.true",...(supplierEntityId?{id:qeq(supplierEntityId)}:{}),limit:"1500",order:"name.asc,id.asc"
  });
  const rankedRows=rankInventoryRows(rows,await loadInventoryRankings(select));
  const items=rankedRows.filter(r=>types.has(upper(r.entity_type))&&["PUBLISHED","REVIEW"].includes(upper(r.status))&&(!["GUIDED_TOUR","ACTIVITY","PARTNER_TICKET"].includes(upper(r.entity_type))||upper(r.status)==="PUBLISHED"||(type==="PARTNER_TICKET"&&reservationAffiliateTicket(r)))&&
    (!supplierEntityId||r.id===supplierEntityId&&reservationAffiliateTicket(r))&&(!q||supplierEntityId||`${r.code} ${r.name} ${JSON.stringify(r.details||{})}`.toLowerCase().includes(q))).slice(0,300);
  const ids=items.filter(x=>!reservationAffiliateTicket(x)).map(x=>x.id);let dated=[];
  if(ids.length){
    const query={select:"*",entity_id:`in.(${ids.join(",")})`,order:"service_date.asc,start_time.asc",limit:"1800"};
    if(date)query.service_date=qeq(date);
    dated=await select("inventory_dated_inventory",query);
  }
  return{ok:true,items:await Promise.all(items.map(async r=>{
    const d=obj(r.details),c=obj(r.commercial),o=obj(r.operations),affiliate=reservationAffiliateTicket(r);
    const supplierOffer=affiliate&&supplierEntityId?await reservationTiqetsOffer(r,input):null;
    return{...r,publicId:r.public_id,entityType:r.entity_type,city:d.city||o.city||"",
      destination:d.destination||o.destination||"",category:d.category||"",
      distributionMode:affiliate?"AFFILIATE_REDIRECT":"LOCAL",supplierOffer,
      publicPrice:affiliate?null:Number(c.publicPrice??c.price??0)||0,currency:affiliate?"":upper(c.currency||"USD",3),
      dated:affiliate?[]:dated.filter(x=>x.entity_id===r.id).map(x=>({...x,datedInventoryId:x.id,serviceDate:x.service_date,
        reservationReady:o.inventorySalesControlVersion==="ALTEA_V1"?Boolean(reservationManagedDepartureQuote(x,r)):undefined,
        variantCode:x.variant_code,variantName:x.variant_name,publicPrice:Number(x.public_price??x.adult_price??0)||0,
        currency:upper(x.currency||c.currency||"USD",3),available:Number(x.available??0)||0,
        stopSale:x.stop_sale===true,blackout:x.blackout===true}))
    };
  })),serviceDate:date,entityType:type};
}
export async function addReservationInventoryComponentCore(input={}){
  const session=await requireReservationsAccessCore({write:true});
  if(!isUuid(input.bookingId)||!isUuid(input.entityId))throw new Error("INVENTORY_COMPONENT_INPUT_INVALID");
  const entity=(await select("inventory_master_entities",{select:"id,entity_type,code,source,source_reference,status,active,customer_visible,altea_visible,details,operations,commercial",id:qeq(input.entityId),limit:"1"}))[0];
  if(!entity)throw new Error("INVENTORY_ENTITY_NOT_FOUND");
  const type=upper(entity.entity_type),quantity=Number(input.quantity??1);
  if(reservationAffiliateTicket(entity))throw new Error("TIQETS_EXTERNAL_CHECKOUT_REQUIRED");
  if(["PACKAGE","ANCILLARY"].includes(type))throw new Error("INVENTORY_COMPONENT_QUOTE_REQUIRED");
  if(!Number.isInteger(quantity)||quantity<1||quantity>99)throw new Error("INVALID_QUANTITY");
  const booking=await bookingRow(input.bookingId);
  if(!booking||["CANCELLED","CANCELED"].includes(upper(booking.status,80)))throw new Error("BOOKING_NOT_AVAILABLE_FOR_INVENTORY");
  const datedId=isUuid(input.datedInventoryId)?input.datedInventoryId:null;
  if(input.datedInventoryId&&!datedId)throw new Error("DATED_INVENTORY_SELECTION_REQUIRED");
  const prior=await select("altea_booking_components",{select:"*",booking_id:qeq(input.bookingId),source_entity_id:qeq(input.entityId),limit:"100"});
  const live=prior.filter(row=>!["REMOVED","CANCELLED"].includes(upper(row.status,80)));
  if(live.length){
    if(live.length===1&&matchesInventorySelection(live[0],input.entityId,datedId,quantity))return{ok:true,component:live[0],alreadyReserved:true};
    throw new Error("This product is already on the booking with different reservation details. Review or service the existing component before adding it again.");
  }
  if(prior.length>1||prior.some(row=>!inventoryManagedComponent(row)||upper(row.supplier,80)!=="SKANDI"||upper(row.status,80)==="CANCELLED"))throw new Error("Existing components require manual reconciliation before this inventory can be reserved.");
  if(type==="TRANSFER"){
    const matches=await getPackageTransferMatchesCore({bookingId:input.bookingId});
    const match=matches.items.find(x=>x.id===input.entityId);
    if(!match||!match.dated.some(d=>d.id===input.datedInventoryId)||quantity!==match.quantity)throw new Error("TRANSFER_PACKAGE_MATCH_REQUIRED");
  }
  if(["GUIDED_TOUR","ACTIVITY","PARTNER_TICKET"].includes(type)){
    if(entity.status!=="PUBLISHED"||entity.active!==true||entity.altea_visible!==true||entity.operations?.bookingAvailable!==true||entity.operations?.requestOnly===true)throw new Error("EXPERIENCE_NOT_BOOKABLE");
    if(!isUuid(input.datedInventoryId))throw new Error("DATED_INVENTORY_SELECTION_REQUIRED");
    const line=(await select("inventory_dated_inventory",{select:"*",id:qeq(input.datedInventoryId),entity_id:qeq(input.entityId),limit:"1"}))[0];
    if(!line||line.stop_sale===true||line.blackout===true||!["OPEN","AVAILABLE"].includes(upper(line.status))||Number(line.available)<quantity||String(line.service_date)<now().slice(0,10))throw new Error("EXPERIENCE_DEPARTURE_UNAVAILABLE");
    const b=await bookingRow(input.bookingId);
    if(!b||upper(b.status)==="CANCELLED"||upper(line.currency||entity.commercial?.currency)!==upper(b.currency)||!(Number(line.public_price||line.adult_price||entity.commercial?.publicPrice)>0))throw new Error("EXPERIENCE_PRICE_OR_BOOKING_INVALID");
    if(Number(line.child_price)>0&&Number(line.child_price)!==Number(line.public_price||line.adult_price)||Number(line.infant_price)>0&&Number(line.infant_price)!==Number(line.public_price||line.adult_price))throw new Error("EXPERIENCE_MIXED_PASSENGER_PRICING_REQUIRES_QUOTE");
    if(entity.operations?.inventorySalesControlVersion==="ALTEA_V1"){const quote=reservationManagedDepartureQuote(line,entity);if(entity.customer_visible!==true||!quote||quote.available<quantity||quote.currency!==upper(b.currency))throw new Error("INVENTORY_SALE_QUOTE_CHANGED");}
  }
  const datedRows=await select("inventory_dated_inventory",{select:"id,status,stop_sale,blackout,available",entity_id:qeq(input.entityId),limit:"250"});
  if(datedRows.length&&!isUuid(input.datedInventoryId))throw new Error("DATED_INVENTORY_SELECTION_REQUIRED");
  const result=await rpcRequest({
    functionName:"inventory_altea_add_component_v9",
    body:{p_booking_id:input.bookingId,p_entity_id:input.entityId,
      p_dated_inventory_id:isUuid(input.datedInventoryId)?input.datedInventoryId:null,
      p_quantity:quantity,p_agent_user_id:actor(session)}
  });
  const component=Array.isArray(result)?result[0]:result;
  if(!component?.id||component.booking_id!==input.bookingId||!matchesInventorySelection(component,input.entityId,datedId,quantity))throw new Error("Reservation response differs from the requested selection. Refresh the booking before retrying.");
  return{ok:true,component};
}
export async function releaseReservationInventoryComponentCore(input={}){
  const session=await requireReservationsAccessCore({write:true});
  if(!isUuid(input.componentId))throw new Error("BOOKING_COMPONENT_NOT_FOUND");
  const c=await componentRow(input.componentId);if(!c)throw new Error("BOOKING_COMPONENT_NOT_FOUND");
  if(upper(c.supplier)!=="SKANDI")throw new Error("SUPPLIER_COMPONENT_MUST_BE_SERVICED_EXTERNALLY");
  if(obj(c.payload).datedInventoryId&&!isUuid(obj(c.payload).datedInventoryId))throw new Error("DATED_INVENTORY_REFERENCE_INVALID");
  if(obj(c.payload).datedInventoryId&&obj(c.payload).source!=="INVENTORY_CONTROL_V9_12")throw new Error("Inventory reservation ownership requires reconciliation before release.");
  // Already released rows are idempotent. A legacy CANCELLED row may still
  // have stranded capacity; do not infer that another decrement is safe.
  if(upper(c.status,80)==="REMOVED")return{ok:true,component:c,alreadyReleased:true};
  if(["CANCELLED","CANCELED"].includes(upper(c.status,80))&&inventoryManagedComponent(c))throw new Error("Cancelled inventory requires capacity reconciliation before further servicing.");
  const datedId=obj(c.payload).datedInventoryId;
  if(datedId){
    const dated=(await select("inventory_dated_inventory",{select:"id,entity_id,sold",id:qeq(datedId),limit:"1"}))[0];
    if(!dated||dated.entity_id!==c.source_entity_id||!Number.isInteger(Number(c.quantity))||Number(c.quantity)<1||Number(dated.sold)<Number(c.quantity)){
      // A parallel release may have finished since the first read.
      const latest=await componentRow(c.id);
      if(upper(latest?.status,80)==="REMOVED")return{ok:true,component:latest,alreadyReleased:true};
      throw new Error("Reservation capacity does not reconcile with the selected component. Review the departure before releasing it.");
    }
  }
  const result=await rpcRequest({
    functionName:"inventory_altea_release_component_v9",
    body:{p_component_id:input.componentId,p_agent_user_id:actor(session)}
  });
  const released=Array.isArray(result)?result[0]:result;
  if(released?.id!==c.id||upper(released.status,80)!=="REMOVED")throw new Error("Release was not confirmed. Refresh the booking before retrying.");
  return{ok:true,component:released};
}
export async function getReservationInventoryStatusCore(input={}){
  await requireReservationsAccessCore();
  if(!isUuid(input.bookingId))throw new Error("BOOKING_REQUIRED");
  const [booking,components]=await Promise.all([
    bookingRow(input.bookingId),
    select("altea_booking_components",{select:"*",booking_id:qeq(input.bookingId),order:"created_at.asc"})
  ]);
  return{ok:true,booking:booking?bookingView(booking):null,components:components.map(componentView)};
}

export async function resolveReservationDestinationCore(input={}){
  await requireReservationsAccessCore();
  const raw=clean(input.query||input.destination||input.locationText||input.iata,200);
  const lat=Number(input.latitude),lon=Number(input.longitude);
  if(Number.isFinite(lat)&&Number.isFinite(lon)&&Math.abs(lat)<=90&&Math.abs(lon)<=180&&(lat!==0||lon!==0)){
    return{ok:true,location:{latitude:lat,longitude:lon,label:raw||"Location",iata:upper(input.iata,3)}};
  }
  if(!raw)throw new Error("DESTINATION_REQUIRED");
  const q=lower(raw,200),iata=upper(raw,3);
  const rows=await select("inventory_master_entities",{select:"id,entity_type,code,name,slug,details,active,status",active:"eq.true",limit:"2000"});
  const allowed=new Set(["COUNTRY","DESTINATION","AREA","HOTEL"]);
  const candidates=rows.filter(r=>allowed.has(upper(r.entity_type,40)));
  const exact=candidates.find(r=>[r.code,r.slug,r.name,obj(r.details).searchAirportIata,obj(r.details).nearestAirportIata].some(v=>lower(v,200)===q||upper(v,3)===iata));
  const fuzzy=exact||candidates.find(r=>[r.code,r.slug,r.name,obj(r.details).countryName,obj(r.details).region].map(v=>lower(v,300)).join(" ").includes(q));
  if(!fuzzy)throw new Error("DESTINATION_NOT_MAPPED");
  const d=obj(fuzzy.details),latitude=Number(d.latitude),longitude=Number(d.longitude);
  if(!Number.isFinite(latitude)||!Number.isFinite(longitude)||(latitude===0&&longitude===0))throw new Error("DESTINATION_COORDINATES_REQUIRED");
  return{ok:true,location:{latitude,longitude,label:fuzzy.name||raw,iata:upper(d.searchAirportIata||d.nearestAirportIata,3)},entity:{id:fuzzy.id,entityType:fuzzy.entity_type,code:fuzzy.code,name:fuzzy.name}};
}


function customerProfileView(r={},tier=null,pointsBalance=0){
  const p=obj(r.payload),isClub=r.is_loyalty_member===true;
  return{
    id:r.id,customerProfileId:r.id,memberId:r.member_id||"",
    firstName:r.first_name||"",lastName:r.last_name||"",
    name:r.display_name||[r.first_name,r.last_name].filter(Boolean).join(" ")||r.email||r.member_id||"Customer",
    email:r.email||"",phone:r.phone||"",customerType:r.customer_type||"CUSTOMER",
    preferredCurrency:r.preferred_currency||"",status:r.status||"ACTIVE",
    isLoyaltyMember:isClub,memberNumber:isClub?String(r.club_number||""):"",
    tier:isClub?(tier?.tier_name||tier?.tier_key||"MEMBER"):"SKANDI MEMBER",
    pointsBalance:Number(pointsBalance||0)||0,
    accessibilityNeeds:r.accessibility_needs_general||"",
    marketingConsent:r.marketing_consent===true,
    payload:p,
    preferences:{
      seat:p.seatPreference||p.seat_preference||"",
      dietary:p.dietaryPrefs||p.dietary_prefs||"",
      meals:arr(p.mealPreferences||p.meal_preferences),
      frequentFlyer:arr(p.frequentFlyerPrograms||p.frequent_flyer_programs),
      hotelLoyalty:arr(p.hotelLoyaltyPrograms||p.hotel_loyalty_programs),
      carLoyalty:arr(p.carRentalLoyaltyPrograms||p.car_rental_loyalty_programs)
    },
    emergencyContacts:arr(p.emergencyContacts||p.emergency_contacts),
    billingAddress:obj(p.billingAddress||p.billing_address),
    storedPaymentMethods:arr(p.paymentMethods||p.payment_methods).map(x=>({
      id:clean(x?.id,120),brand:clean(x?.brand||x?.network,40),last4:clean(x?.last4,4),
      expMonth:Number(x?.expMonth||x?.exp_month||0)||null,expYear:Number(x?.expYear||x?.exp_year||0)||null,
      label:clean(x?.label||x?.displayName,120)
    }))
  };
}
async function customerPoints(memberId=""){
  if(!memberId)return 0;
  const rows=await select("skandi_points_ledger",{select:"amount,status",member_id:qeq(memberId),limit:"5000"});
  return rows.filter(x=>!['VOID','CANCELLED','REVERSED'].includes(upper(x.status,40))).reduce((sum,x)=>sum+(Number(x.amount)||0),0);
}
async function customerProfileById(id){
  if(!isUuid(id))return null;
  const row=(await select("customer_profiles",{select:"*",id:qeq(id),limit:"1"}))[0]||null;
  if(!row)return null;
  const tiers=await select("club_tiers",{select:"*",active:"eq.true",limit:"100"});
  const tier=tiers.find(t=>t.id===row.club_tier_id)||null;
  return customerProfileView(row,tier,await customerPoints(row.member_id));
}
export async function searchSkandiClubMembersCore(input={}){
  await requireReservationsAccessCore();
  const q=lower(input.query,200),searchType=lower(input.searchType||"all",30),membership=lower(input.membershipFilter||"all",30);
  const [rows,tiers]=await Promise.all([
    select("customer_profiles",{select:"*",limit:"500",order:"updated_at.desc"}),
    select("club_tiers",{select:"*",active:"eq.true",limit:"100"})
  ]);
  const tierMap=new Map(tiers.map(t=>[t.id,t]));
  let matched=rows;
  if(membership==="members")matched=matched.filter(r=>r.is_loyalty_member===true);
  if(membership==="not_enrolled")matched=matched.filter(r=>r.is_loyalty_member!==true);
  if(q){
    matched=matched.filter(r=>{
      const values={
        name:`${r.display_name||""} ${r.first_name||""} ${r.last_name||""}`,
        email:r.email||"",
        member:`${r.member_id||""} ${r.club_number||""}`,
        all:`${r.display_name||""} ${r.first_name||""} ${r.last_name||""} ${r.email||""} ${r.member_id||""} ${r.club_number||""} ${r.customer_type||""}`
      };
      return lower(values[searchType]??values.all,1000).includes(q);
    });
  }
  const members=[];
  for(const row of matched.slice(0,100)){
    members.push(customerProfileView(row,tierMap.get(row.club_tier_id)||null,await customerPoints(row.member_id)));
  }
  return{ok:true,members,source:"customer_profiles"};
}
export async function getCustomerProfileCore(input={}){
  await requireReservationsAccessCore();
  const profile=await customerProfileById(input.customerProfileId||input.memberId);
  if(!profile)throw new Error("CUSTOMER_PROFILE_NOT_FOUND");
  const [travelers,documents]=await Promise.all([
    select("customer_travelers",{select:"*",member_id:qeq(profile.memberId),active:"eq.true",order:"is_primary.desc,created_at.asc",limit:"100"}),
    select("customer_travel_documents",{select:"*",member_id:qeq(profile.memberId),order:"created_at.desc",limit:"200"})
  ]);
  return{ok:true,profile:{...profile,
    travelers:travelers.map(t=>({
      id:t.id,travelerType:t.traveler_type||"TRAVELER",firstName:t.first_name||"",middleName:t.middle_name||"",lastName:t.last_name||"",
      name:t.display_name||[t.first_name,t.middle_name,t.last_name].filter(Boolean).join(" "),dateOfBirth:t.date_of_birth||null,
      gender:t.gender||"",email:t.email||"",phone:t.phone||"",passportLast4:t.passport_last4||"",passportExpiry:t.passport_expiry||null,
      dietaryPrefs:t.dietary_prefs||"",accessibilityNeeds:t.accessibility_needs||"",isPrimary:t.is_primary===true,payload:obj(t.payload)
    })),
    documents:documents.map(d=>({
      id:d.id,travelerId:d.traveler_id||null,documentType:d.document_type||"",title:d.document_title||"",
      last4:d.document_number_last4||"",issueDate:d.issue_date||null,expiryDate:d.expiry_date||null,status:d.status||"",payload:obj(d.payload)
    }))
  }};
}
export async function linkSkandiClubMemberCore(input={}){
  const session=await requireReservationsAccessCore({write:true});
  const passengerId=clean(input.passengerId,80),profileId=clean(input.customerProfileId||input.memberId,80);
  if(!isUuid(passengerId)||!isUuid(profileId))throw new Error("CUSTOMER_LINK_INPUT_INVALID");
  const [passenger,profile]=await Promise.all([passengerRow(passengerId),customerProfileById(profileId)]);
  if(!passenger||!profile)throw new Error("CUSTOMER_PROFILE_OR_PASSENGER_NOT_FOUND");

  const travelerRows=await select("customer_travelers",{
    select:"*",member_id:qeq(profile.memberId),active:"eq.true",order:"is_primary.desc,created_at.asc",limit:"100"
  });
  const requestedTravelerId=clean(input.travelerId,80);
  const sourceTraveler=(isUuid(requestedTravelerId)?travelerRows.find(x=>x.id===requestedTravelerId):null)||travelerRows.find(x=>x.is_primary===true)||travelerRows[0]||null;
  const docs=sourceTraveler?await select("customer_travel_documents",{
    select:"id,traveler_id,document_type,document_title,document_number_last4,issue_date,expiry_date,status,payload",
    member_id:qeq(profile.memberId),traveler_id:qeq(sourceTraveler.id),order:"created_at.desc",limit:"50"
  }):[];

  const payload={
    ...obj(passenger.payload),
    customerProfile:profile,customerProfileId:profile.id,
    sourceCustomerTravelerId:sourceTraveler?.id||null,
    sourceTravelDocumentRefs:docs.map(d=>({
      id:d.id,documentType:d.document_type||"",title:d.document_title||"",last4:d.document_number_last4||"",
      issueDate:d.issue_date||null,expiryDate:d.expiry_date||null,status:d.status||""
    })),
    contact:{email:sourceTraveler?.email||profile.email||"",phone:sourceTraveler?.phone||profile.phone||""},
    travelPreferences:{
      seat:obj(sourceTraveler?.payload).seatPreference||profile.preferences?.seat||"",
      dietary:sourceTraveler?.dietary_prefs||profile.preferences?.dietary||"",
      meals:profile.preferences?.meals||[],
      accessibility:sourceTraveler?.accessibility_needs||profile.accessibilityNeeds||"",
      frequentFlyer:profile.preferences?.frequentFlyer||[],hotelLoyalty:profile.preferences?.hotelLoyalty||[],carLoyalty:profile.preferences?.carLoyalty||[]
    },
    ...(profile.isLoyaltyMember?{clubProfile:profile}:{})
  };
  const passengerBody={payload,updated_at:now()};
  if(sourceTraveler){
    passengerBody.first_name=clean(sourceTraveler.first_name,160)||passenger.first_name||null;
    passengerBody.last_name=clean(sourceTraveler.last_name,160)||passenger.last_name||null;
    passengerBody.display_name=clean(sourceTraveler.display_name,300)||[sourceTraveler.first_name,sourceTraveler.middle_name,sourceTraveler.last_name].filter(Boolean).join(" ")||passenger.display_name||null;
    passengerBody.date_of_birth=clean(sourceTraveler.date_of_birth,20)||passenger.date_of_birth||null;
    passengerBody.gender=upper(sourceTraveler.gender,20)||passenger.gender||null;
  }
  await patch("altea_passengers",{id:qeq(passenger.id)},passengerBody);

  let booking=null;
  if(isUuid(input.bookingId)){
    booking=await bookingRow(input.bookingId);
    await patch("altea_bookings",{id:qeq(input.bookingId)},{customer_member_id:profile.memberId,customer_email:profile.email||booking?.customer_email||null,customer_name:profile.name||booking?.customer_name||null,updated_at:now()});
    const existing=await select("customer_profiles_booking_links",{select:"id",booking_id:qeq(input.bookingId),member_id:qeq(profile.memberId),limit:"1"});
    if(!existing.length){
      await insert("customer_profiles_booking_links",{
        member_id:profile.memberId,booking_id:input.bookingId,booking_reference:booking?.booking_reference||null,
        last_name:profile.lastName||null,status:"ACTIVE",linked_at:now(),link_source:"ALTEA",verified_at:now(),
        payload:{customerProfileId:profile.id,passengerId:passenger.id,travelerId:sourceTraveler?.id||null,linkedByAgentUserId:actor(session)}
      });
    }
  }
  await history(input.bookingId||passenger.booking_id,"CUSTOMER_PROFILE_LINKED",{
    passengerId:passenger.id,customerProfileId:profile.id,memberId:profile.memberId,clubNumber:profile.memberNumber||null,
    travelerId:sourceTraveler?.id||null,transferredFields:sourceTraveler?["name","dateOfBirth","gender","contact","preferences","secureDocumentRefs"]:["customerProfile","contact","preferences"]
  },session);
  const refreshed=await customerProfileById(profile.id);
  return{ok:true,passengerId:passenger.id,customerProfile:refreshed||profile,member:refreshed||profile,
    message:profile.isLoyaltyMember?"SKANDI Club customer profile transferred to passenger.":"SKANDI Member customer profile transferred to passenger."};
}
export async function adjustSkandiClubPointsCore(input={}){
  const session=await requireReservationsAccessCore({write:true});
  const profile=await customerProfileById(input.customerProfileId||input.memberId);
  if(!profile||!profile.isLoyaltyMember)throw new Error("SKANDI_CLUB_MEMBER_REQUIRED");
  const delta=Math.trunc(Number(input.delta||0)),reason=clean(input.reason,1000);
  if(!delta)throw new Error("POINTS_DELTA_REQUIRED");if(!reason)throw new Error("POINTS_REASON_REQUIRED");
  const booking=isUuid(input.bookingId)?await bookingRow(input.bookingId):null;
  await insert("skandi_points_ledger",{
    transaction_id:`ALTEA-${Date.now()}-${Math.random().toString(36).slice(2,8).toUpperCase()}`,
    member_id:profile.memberId,booking_id:booking?.id||null,booking_reference:booking?.booking_reference||null,
    transaction_date:now(),type:delta>0?"MANUAL_CREDIT":"MANUAL_DEBIT",amount:delta,description:reason,
    status:"POSTED",is_manual_adjustment:true,admin_id:actor(session)||null,
    payload:{source:"ALTEA",passengerId:input.passengerId||null,customerProfileId:profile.id}
  });
  const updated={...profile,pointsBalance:await customerPoints(profile.memberId)};
  await history(input.bookingId,"SKANDI_CLUB_POINTS_ADJUSTED",{customerProfileId:profile.id,memberId:profile.memberId,passengerId:input.passengerId||null,delta,reason,balance:updated.pointsBalance},session);
  return{ok:true,passengerId:input.passengerId||"",customerProfile:updated,member:updated,message:`SKANDI Club points updated by ${delta}.`};
}


function normalizeRequirement(r={}){return{id:r.id,title:r.title||"Travel requirement",category:r.category||"GUIDANCE",body:r.body||"",payload:obj(r.payload)}}
export async function checkAlteaTravelRequirementsCore(input={}){
  const session=await requireReservationsAccessCore({write:true});
  const b=await bookingRow(input.bookingId),p=await passengerRow(input.passengerId);
  const traveler={id:p?.id||input.passengerId,nationality:upper(input.nationality||p?.nationality,3),
    residenceCountry:upper(input.residenceCountry,3),dateOfBirth:input.dateOfBirth||p?.date_of_birth||null,
    documentType:upper(input.documentType||"PASSPORT",40),documentIssuingCountry:upper(input.documentIssuingCountry,3),
    documentExpiry:input.documentExpiry||null};
  const cart={searchContext:{origin:upper(input.origin||b?.origin,12),destination:upper(input.destination||b?.destination,12),
    departureDate:b?.departure_date||"",returnDate:b?.return_date||"",transitPoints:arr(input.transitPoints)}};
  let external={connected:false,status:"NEEDS_PROVIDER",provider:"NONE"};
  try{external=await checkExternalTravelRequirements({cart,travelers:[traveler]})}catch(_){}
  const local=(await select("travel_requirements",{select:"*",active:"eq.true",order:"sort_order.asc",limit:"300"})).map(normalizeRequirement);
  const needles=[traveler.nationality,cart.searchContext.origin,cart.searchContext.destination,...arr(cart.searchContext.transitPoints)].filter(Boolean).map(x=>lower(x,100));
  const matches=local.filter(r=>{const hay=`${r.title} ${r.category} ${r.body} ${JSON.stringify(r.payload)}`.toLowerCase();return !needles.length||needles.some(k=>hay.includes(k))});
  const decision=external.connected
    ?{status:external.status,summary:external.summary,provider:external.provider,result:external.decision||external.raw||null,notices:external.notices||[]}
    :{status:matches.length?"SKANDI_GUIDANCE_MATCHED":"GUIDANCE_ONLY",
      summary:matches.length?"SKANDI guidance matched this passenger/route. This is not a live Timatic/IATA boarding decision.":"No route-specific SKANDI requirement record matched. Confirm official entry requirements before travel.",
      provider:"SKANDI_GUIDANCE",guidance:matches.slice(0,30),
      notices:["No live Timatic/IATA decision is represented unless an authorized external provider is connected."]};
  if(p){
    await patch("altea_passengers",{id:qeq(p.id)},{payload:{...obj(p.payload),travelRequirementStatus:decision.status,
      travelRequirementDecision:decision,travelRequirementCheckedAt:now()},updated_at:now()});
  }
  await history(input.bookingId||p?.booking_id,"TRAVEL_REQUIREMENTS_CHECKED",{passengerId:p?.id||input.passengerId,provider:decision.provider,status:decision.status},session);
  return{ok:true,provider:decision.provider,decision};
}



const SERVICE_TICKETS=["TRANSFER_TICKET","TOUR_TICKET","ACTIVITY_TICKET","EXCURSION_TICKET","SERVICE_VOUCHER"];
const atbVariant=v=>v==="BOARDING_CARD"||SERVICE_TICKETS.includes(v);
const inactiveTicketSource=r=>["CANCELED","CANCELLED","REMOVED","VOIDED","REFUNDED","HX"].includes(upper(r?.status,80));
function serviceVariant(component){
  const kind=upper(component?.component_type||component?.componentType,80);
  const sub=upper(component?.payload?.serviceType||component?.payload?.activityType||component?.payload?.tourType,80);
  if(kind.includes("TRANSFER"))return "TRANSFER_TICKET";
  if(kind.includes("EXCURSION")||(/TOUR|ACTIVITY|GUIDED/.test(kind)&&sub.includes("EXCURSION")))return "EXCURSION_TICKET";
  if(kind.includes("ACTIVITY"))return "ACTIVITY_TICKET";
  if(/TOUR|GUIDED/.test(kind))return "TOUR_TICKET";
  return "SERVICE_VOUCHER";
}
function requestedDocumentSpec(value,component=null){
  const t=upper(value||"BOOKING_CONFIRMATION",80).replace(/[\s-]+/g,"_");
  if(["ETKT","E_TICKET","EMD","AIRLINE_BOARDING_PASS","AIRLINE_BAG_TAG"].includes(t))throw new Error("SUPPLIER_DOCUMENT_AUTHORITY_REQUIRED");
  if(t==="BOOKING_CONFIRMATION"||t==="CONFIRMATION")return{storageType:"booking_confirmation",variant:"BOOKING_CONFIRMATION"};
  if(t==="BOARDING_PASS"||t==="BOARDING_CARD")return{storageType:"boarding_pass",variant:"BOARDING_CARD"};
  if(t==="BAG_TAG"||t==="BAGGAGE_TAG")return{storageType:"baggage_tag",variant:"BAGGAGE_TAG"};
  const family=t.match(/^(TRANSFER|TOUR|ACTIVITY|EXCURSION)(?:_|$)/)?.[1];
  if(family){
    // Old callers sent TOUR_TICKET for all activities and excursions.
    const resolved=serviceVariant(component);
    const variant=family==="TOUR"&&["ACTIVITY_TICKET","EXCURSION_TICKET"].includes(resolved)?resolved:family+"_TICKET";
    return {storageType:"voucher",variant};
  }
  if(t==="INVOICE")return{storageType:"invoice",variant:"INVOICE"};
  if(t==="APIS_REPORT")return{storageType:"apis_report",variant:"APIS_REPORT"};
  if(t==="TICKET"||t.includes("VOUCHER")){
    const variant=serviceVariant(component);
    return {storageType:t==="TICKET"&&variant==="SERVICE_VOUCHER"?"ticket":"voucher",variant};
  }
  return{storageType:"booking_confirmation",variant:"BOOKING_CONFIRMATION"};
}
function requestedDocNumber(value,variant){
  const v=upper(value,120).replace(/[^A-Z0-9-]/g,"").slice(0,80);
  const prefix={
    BOOKING_CONFIRMATION:"BC",BOARDING_CARD:"BP",BAGGAGE_TAG:"BAG",
    TRANSFER_TICKET:"TRF",TOUR_TICKET:"TOUR",ACTIVITY_TICKET:"ACT",EXCURSION_TICKET:"EXC",SERVICE_VOUCHER:"VCH",
    INVOICE:"INV",APIS_REPORT:"APIS"
  }[upper(variant,40)]||"DOC";
  return v||`SK-${prefix}-${Date.now().toString().slice(-10)}`;
}
function isSkandiDcsBooking(b={}){
  const p=obj(b.payload);
  const bookingType=upper(b.booking_type,80);
  const productType=upper(b.product_type,80);
  const dcsAuthority=upper(p.dcsAuthority,40);
  const operatingControl=upper(p.operatingControl,40);
  const explicitCharter=p.isCharter===true||lower(p.isCharter,20)==="true";

  return dcsAuthority==="SKANDI"||
    operatingControl==="SKANDI"||
    explicitCharter||
    bookingType.includes("CHARTER")||
    productType.includes("CHARTER");
}
// Resolve the DCS payload on the server. Never manufacture a boarding pass from
// displayed fields or accept barcode text posted by an embedded browser.
function resolveBoarding(booking,context,input){
  if(!isSkandiDcsBooking(booking))throw Error("SKANDI_DCS_AUTHORITY_REQUIRED");
  const flights=context.segments.filter(s=>!inactiveTicketSource(s)&&(/FLIGHT|^AIR$/.test(upper(s.segment_type,80))||s.flight_number));
  const segment=input.segmentId?flights.find(s=>s.id===input.segmentId):flights.length===1?flights[0]:null;
  if(!segment&&(input.segmentId||flights.length>1||context.segments.some(s=>s.flight_number||/FLIGHT|^AIR$/.test(upper(s.segment_type,80)))))
    throw Error("TICKET_FLIGHT_REQUIRED");
  context.segment=segment;
  const p=context.passenger,pp=obj(p.payload),sp=obj(segment?.payload),bp=obj(booking.payload);
  const singlePassenger=context.passengers.length===1,singleFlight=flights.length<=1;
  const candidates=[
    segment&&pp.bcbpBySegment?.[segment.id],sp.bcbpByPassenger?.[p.id],
    (pp.bcbpSegmentId?segment?.id===pp.bcbpSegmentId:singleFlight)&&(pp.bcbpPayload||pp.bcbp_payload),
    (sp.bcbpPassengerId?sp.bcbpPassengerId===p.id:singlePassenger)&&(sp.bcbpPayload||sp.bcbp_payload||sp.bcbp),
    singlePassenger&&singleFlight&&(bp.bcbpPayload||bp.bcbp_payload)
  ].filter(Boolean);
  if(new Set(candidates).size>1)throw Error("DCS_PAYLOAD_CONFLICT");
  if(!candidates.length)throw Error("AUTHORITATIVE_BCBP_PAYLOAD_REQUIRED");
  return candidates[0];
}
function ticketAuthority(booking,context,input,variant){
  if(inactiveTicketSource(booking))throw Error("TICKET_BOOKING_INACTIVE");
  if(!context.passenger||inactiveTicketSource(context.passenger)||context.passenger.booking_id!==booking.id||
    (input.passengerId?input.passengerId!==context.passenger.id:context.passengers.length!==1))throw Error("PASSENGER_REQUIRED");
  if(variant==="BOARDING_CARD"){
    context.component=null;
    context.bcbp=resolveBoarding(booking,context,input);
    return "SKANDI_CHARTER_DCS";
  }
  const c=context.component;
  if(!c&&(input.componentId||input.departureId||variant!=="SERVICE_VOUCHER"))throw Error("TICKET_COMPONENT_REQUIRED");
  if(c){
    if(c.booking_id!==booking.id||inactiveTicketSource(c)||input.departureId&&input.departureId!==c.id)
      throw Error("TICKET_COMPONENT_REQUIRED");
    if(opsManagedTransfer(c))throw Error("OPS_TRANSPORT_DCS_CHECKOFF_ONLY");
    if(upper(c.supplier,80)==="TIQETS"||reservationAffiliateTicket(obj(c.payload))||
       /^(AIR|FLIGHT|AIRLINE|ETKT|EMD)(_|$)/.test(upper(c.component_type,80)))throw Error("SUPPLIER_DOCUMENT_AUTHORITY_REQUIRED");
    const kind=serviceVariant(c);
    // Inventory also stores excursions under GUIDED_TOUR and ACTIVITY.
    if(kind!==variant&&!(variant==="EXCURSION_TICKET"&&["TOUR_TICKET","ACTIVITY_TICKET"].includes(kind)))
      throw Error("TICKET_COMPONENT_MISMATCH");
  }
  context.segment=null;
  return variant==="TRANSFER_TICKET"?"SKANDI_TRANSFER":variant==="SERVICE_VOUCHER"?"SKANDI_BOOKING":"SKANDI_TOUR";
}
function baggageLicensePlate(input={},booking={},passenger={},segments=[]){
  const bp=obj(booking.payload),pp=obj(passenger?.payload);
  const seg=arr(segments).find(s=>upper(s.segment_type||s.segmentType,80).includes("FLIGHT"))||arr(segments)[0]||{};
  const sp=obj(seg.payload);
  const candidate=clean(
    input.licensePlate||input.baggageLicensePlate||
    pp.baggageLicensePlate||pp.baggageTagLicensePlate||
    sp.baggageLicensePlate||bp.baggageLicensePlate,
    40
  ).replace(/\D/g,"");
  if(!/^\d{10}$/.test(candidate))throw new Error("BAGGAGE_LICENSE_PLATE_10_DIGITS_REQUIRED");
  return candidate;
}
async function generatedDocumentContext(bookingId,input={}){
  const [passengers,components,segments,documents]=await Promise.all([
    select("altea_passengers",{select:"*",booking_id:qeq(bookingId),order:"created_at.asc",limit:"500"}),
    select("altea_booking_components",{select:"*",booking_id:qeq(bookingId),order:"created_at.asc",limit:"1000"}),
    select("altea_segments",{select:"*",booking_id:qeq(bookingId),order:"created_at.asc",limit:"1000"}),
    select("altea_documents",{select:"*",booking_id:qeq(bookingId),order:"created_at.desc",limit:"500"})
  ]);
  const passenger=isUuid(input.passengerId)?passengers.find(x=>x.id===input.passengerId)||null:passengers[0]||null;
  const requestedComponentId=clean(input.componentId||input.departureId,80);
  const component=isUuid(requestedComponentId)?components.find(x=>x.id===requestedComponentId)||null:null;
  const requestedSegmentId=clean(input.segmentId,80);
  const segment=isUuid(requestedSegmentId)?segments.find(x=>x.id===requestedSegmentId)||null:
    segments.find(x=>upper(x.segment_type,80).includes("FLIGHT"))||segments[0]||null;
  return{passengers,components,segments,documents,passenger,component,segment};
}
function sheetText(value,limit){
  return clean(value,limit).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
}
function reservationSheet(title,body){
  const letter=htmlLetterhead();
  return `<!doctype html><html><head><meta charset="utf-8"><title>${title}</title>${letter.css}
    <style>body{margin:0;font:11pt Arial,sans-serif;color:#17212b}.reserve-page{padding:0 7vw 24pt}
    .sk-band{margin:0 -7vw}@media print{.reserve-page{padding:0}}</style></head>
    <body><div class="reserve-page">${letter.top}${body}${letter.end}</div></body></html>`;
}
function controlledFallbackHtml(variant,b,p=null,authority="SKANDI_BOOKING"){
  const ref=sheetText(b?.booking_reference||b?.pnr_locator||b?.id,120);
  const name=sheetText(p?.display_name||`${p?.first_name||""} ${p?.last_name||""}`.trim()||b?.customer_name||"Customer",300);
  const notice=authority==="SKANDI_TRANSFER"
    ?"SKANDI ground-service document."
    :authority==="SKANDI_TOUR"
      ?"SKANDI tour/activity service document."
      :"SKANDI-controlled booking document.";
  const title=sheetText(variant,120);
  return reservationSheet("SKANDI "+title,`<h2>${title.replaceAll("_"," ")}</h2>
    <p><b>Booking reference:</b> ${ref}</p><p><b>Passenger/Customer:</b> ${name}</p><p>${notice}</p>`);
}
function bagTagSegmentsFromFlightDetails(booking,context){
  if(arr(context?.segments).length)return context.segments;
  return arr(obj(obj(booking?.payload).flightDetails).segments).map(segment=>({
    id:segment.id||"",
    destination:segment.destination||"",
    departingAt:segment.departingAt||null,
    departureDate:clean(segment.departingAt,30).slice(0,10),
    marketingFlightNumber:clean(segment.flightNumber,30).replace(/^[A-Z0-9]{2,3}/,""),
    marketingCarrier:{iataCode:segment.marketingCarrierCode||clean(segment.flightNumber,3).replace(/[^A-Z0-9]/g,"")},
    carrier:segment.marketingCarrierCode||"",
    aircraft:segment.aircraftCode?{iataCode:segment.aircraftCode,name:segment.aircraft||""}:null
  }));
}
function renderGeneratedDocument({spec,booking,context,documentNumber,authority,input,edition}){
  if(spec.variant==="BOOKING_CONFIRMATION"){
    return renderBookingConfirmation({
      edition,booking,passengers:context.passengers,segments:context.segments,
      components:context.components,documents:context.documents,
      documentNumber,generatedAt:now(),preview:false
    });
  }
  if(spec.variant==="BAGGAGE_TAG"){
    const pp=obj(context.passenger?.payload);
    const segments=bagTagSegmentsFromFlightDetails(booking,context);
    const passenger={
      ...obj(context.passenger),
      bnNumber:input.bnNumber||context.passenger?.sequence_number||context.passenger?.sequenceNumber||"",
      baggageWeight:input.weightKg??pp.baggageWeight??0,
      baggageCount:input.pieceCount||pp.baggageCount||1,
      bagIndex:input.pieceNumber||pp.bagIndex||1,
      cabinClass:input.cabinClass||pp.cabinClass||"",
      firstName:context.passenger?.first_name||context.passenger?.firstName||"",
      lastName:context.passenger?.last_name||context.passenger?.lastName||"",
      title:pp.title||""
    };
    return renderBagTag({
      booking,passenger,segments,
      documentNumber,licensePlate:baggageLicensePlate(input,booking,context.passenger,segments),
      airlineName:input.airlineName||obj(booking.payload).flightDetails?.pricingRecord?.validatingCarrier||booking.supplier||"SKANDI"
    });
  }
  if(atbVariant(spec.variant)){
    return renderAtbTicket({
      variant:spec.variant,booking,passenger:context.passenger||{},
      segment:context.segment||{},component:context.component||{},
      documentNumber,authority,
      bcbpPayload:context.bcbp
    });
  }
  if(spec.variant==="INVOICE"){
    return renderInvoice({
      edition,booking,passengers:context.passengers,components:context.components,
      documentNumber,generatedAt:now()
    });
  }
  return controlledFallbackHtml(spec.variant,booking,context.passenger,authority);
}
async function prepareGeneratedHtmlAsset({html,booking,documentId,documentNumber,documentType,manifestId=""}){
  const isZpl=upper(documentType,80)==="BAGGAGE_TAG";
  const mimeType=isZpl?"text/plain":"text/html";
  const extension=isZpl?"zpl":"html";
  const bytes=new TextEncoder().encode(html);
  const sha256=createHash("sha256").update(html,"utf8").digest("hex");
  const ref=clean(booking.booking_reference||booking.pnr_locator||booking.id,120);
  const fileName=`${ref}-${documentNumber||documentType}.${extension}`.replace(/[^A-Za-z0-9._-]+/g,"-");
  const prepared=await prepareAssetUploadCore({
    file:{name:fileName,type:mimeType,size:bytes.byteLength},
    sha256,visibility:"PRIVATE",assetType:"DOCUMENT",
    libraryRoot:"SKANDI",libraryFolder:"ALTEA Reservations",
    librarySubfolder:`Bookings / ${ref}`,category:manifestId?"Manifests":"Documents",
    brand:"SKANDI",system:"ALTEA Reservations",contextSystem:"ALTEA Reservations",
    contextRecordType:manifestId?"OPERATIONAL_MANIFEST":"ALTEA_DOCUMENT",
    contextRecordId:manifestId||documentId,fieldName:"generated_file",role:documentType
  });
  if(prepared.duplicate&&prepared.exactDuplicates?.[0]){
    return{duplicate:true,asset:prepared.exactDuplicates[0]};
  }
  return{
    duplicate:false,requestId:prepared.requestId,upload:prepared.upload,
    content:html,mimeType,documentId,manifestId
  };
}
export async function previewAlteaBookingConfirmationCore(input={}){
  await requireReservationsAccessCore();
  const id=clean(input.bookingId,80);if(!isUuid(id))throw new Error("BOOKING_REQUIRED");
  const booking=await bookingRow(id);if(!booking)throw new Error("BOOKING_NOT_FOUND");
  const context=await generatedDocumentContext(id,input);
  return{ok:true,bookingId:id,bookingReference:booking.booking_reference||booking.pnr_locator||id,
    html:renderBookingConfirmation({edition:await reservationEdition(booking,"BOOKING_CONFIRMATION",true,context),booking,passengers:context.passengers,segments:context.segments,
      components:context.components,documents:context.documents,documentNumber:"PREVIEW",generatedAt:now(),preview:true})};
}

export async function generateAlteaBookingDocumentCore(input={}){
  const session=await requireReservationsAccessCore({write:true});
  const id=clean(input.bookingId,80);if(!isUuid(id))throw new Error("BOOKING_REQUIRED");
  const b=await bookingRow(id);if(!b)throw new Error("BOOKING_NOT_FOUND");
  const context=await generatedDocumentContext(id,input);
  const spec=requestedDocumentSpec(input.documentType,context.component);
  let authority="SKANDI_BOOKING";

  const ticket=atbVariant(spec.variant);
  if(ticket)authority=ticketAuthority(b,context,input,spec.variant);
  if(spec.variant==="BAGGAGE_TAG"){
    if(!isSkandiDcsBooking(b))throw new Error("SKANDI_DCS_AUTHORITY_REQUIRED");
    if(!context.passenger)throw new Error("PASSENGER_REQUIRED");
    authority="SKANDI_CHARTER_DCS";
  }

  const number=requestedDocNumber(input.documentNumber,spec.variant);
  const edition=await reservationEdition(b,spec.variant,false,context);
  const html=renderGeneratedDocument({edition,spec,booking:b,context,documentNumber:number,authority,input});
  const ticketPdf=ticket?await atbTicketPdf(html):null;
  const ticketMetadata=ticket?{ticketLayout:"ATB_V2",assetMimeType:"application/pdf"}:{};
  const rows=await insert("altea_documents",{
    booking_id:id,passenger_id:context.passenger?.id||null,document_type:spec.storageType,document_number:number,
    status:"draft",pdf_url:null,html_snapshot:html,issued_at:null,issued_by_agent_user_id:actor(session),
    payload:{source:"SKANDI_CORE_RESERVATIONS",bookingReference:b.booking_reference,provider:"SKANDI",
      authority,renderVariant:spec.variant,...ticketMetadata,...(edition?{documentCode:edition.code,templateVersion:edition.version,language:edition.layout.language}:{}),
      contentType:spec.variant==="BAGGAGE_TAG"?"text/plain":"text/html",
      renderFormat:spec.variant==="BAGGAGE_TAG"?"ZPL":"HTML",
      componentId:ticket?context.component?.id||null:input.componentId||input.departureId||null,
      segmentId:ticket?context.segment?.id||null:input.segmentId||context.segment?.id||null,assetStatus:"PENDING"}
  });
  const d=rows[0];if(!d?.id)throw new Error("DOCUMENT_CREATE_FAILED");
  const warnings=[];
  try{
    await insert("altea_booking_documents",{
      booking_id:id,passenger_id:context.passenger?.id||null,provider:"SKANDI",provider_document_id:d.id,
      document_type:spec.storageType,document_number:number,status:"DRAFT",
      payload:{alteaDocumentId:d.id,authority,renderVariant:spec.variant,...ticketMetadata,
        contentType:spec.variant==="BAGGAGE_TAG"?"text/plain":"text/html",
        renderFormat:spec.variant==="BAGGAGE_TAG"?"ZPL":"HTML",
        componentId:ticket?context.component?.id||null:input.componentId||input.departureId||null,
        segmentId:ticket?context.segment?.id||null:input.segmentId||context.segment?.id||null,assetStatus:"PENDING"}
    });
  }catch(error){
    warnings.push({code:"BOOKING_DOCUMENT_LINK_WRITE_FAILED",message:clean(error?.message,240)});
  }

  let assetUpload=null;
  try{
    if(ticket){
      if(warnings.length)throw Error("TICKET_DOCUMENT_LINK_REQUIRED");
      const asset=await persistTicketPdf(ticketPdf,d.id,number,spec.variant);
      await linkGeneratedAsset({documentId:d.id,asset,session,ticketPdfVerified:true});
    }else assetUpload=await prepareGeneratedHtmlAsset({html,booking:b,documentId:d.id,documentNumber:number,documentType:spec.variant});
    if(assetUpload?.duplicate&&assetUpload.asset){
      await linkGeneratedAsset({documentId:d.id,asset:assetUpload.asset,session});
      assetUpload=null;
    }
  }catch(error){
    const ticketError=error?.code==="ASSET_WRITE_ACCESS_DENIED"?"ASSET_WRITE_ACCESS_DENIED":"TICKET_PDF_STORAGE_FAILED";
    const assetCode=upper(ticket?ticketError:error?.code||error?.message||"ASSET_PREPARE_FAILED",80).replace(/[^A-Z0-9_]/g,"_").slice(0,80)||"ASSET_PREPARE_FAILED";
    warnings.push({code:assetCode,message:"Document generated, but Asset Library upload preparation failed."});
    try{
      await patch("altea_documents",{id:qeq(d.id),status:"eq.draft"},{
        payload:{...obj(d.payload),assetStatus:"PREPARE_FAILED",assetErrorCode:assetCode},updated_at:now()
      });
    }catch(_){}
  }

  await history(id,"DOCUMENT_GENERATED",{
    documentId:d.id,documentType:spec.storageType,renderVariant:spec.variant,
    documentNumber:number,authority,assetUploadRequired:!!assetUpload,warnings:warnings.map(x=>x.code)
  },session);
  const current=(await select("altea_documents",{select:"*",id:qeq(d.id),limit:"1"}))[0]||d;
  return{
    ok:true,document:documentView(current),assetUpload,warnings,
    message:warnings.length
      ?`SKANDI ${spec.variant.replaceAll("_"," ").toLowerCase()} generated. ${warnings.length} persistence warning(s) require review.`
      :`SKANDI ${spec.variant.replaceAll("_"," ").toLowerCase()} generated. File persistence is handled by the Platform Asset Library.`
  };
}

// Tickets have one private PDF and a matching HTML print snapshot. Do not
// expose storage credentials or ask the browser to upload the passenger data.
async function persistTicketPdf(pdf,id,number,variant){
  const sha256=createHash("sha256").update(pdf).digest("hex"),mimeType="application/pdf";
  const prepared=await prepareAssetUploadCore({
    file:{name:number+".pdf",type:mimeType,size:pdf.length},sha256,visibility:"PRIVATE",assetType:"DOCUMENT",
    libraryRoot:"SKANDI",libraryFolder:"ALTEA Reservations",librarySubfolder:"Tickets",category:"Documents",
    brand:"SKANDI",system:"ALTEA Reservations",contextSystem:"ALTEA Reservations",
    contextRecordType:"ALTEA_DOCUMENT",contextRecordId:id,fieldName:"generated_file",role:variant
  });
  let asset=prepared.duplicate&&prepared.exactDuplicates?.[0];
  if(!asset){
    const target=prepared.upload;
    if(!prepared.requestId||target?.bucket!=="skandi-private-assets"||!target.storagePath||target.contentType!==mimeType)
      throw Error("TICKET_PDF_UPLOAD_UNAVAILABLE");
    const saved=await storageUploadBase64Object({bucket:target.bucket,path:target.storagePath,
      dataBase64:pdf.toString("base64"),mimeType,upsert:false});
    if(!saved.ok||saved.path!==target.storagePath||saved.sizeBytes!==pdf.length)throw Error("TICKET_PDF_UPLOAD_FAILED");
    asset=(await finalizeAssetUploadCore({requestId:prepared.requestId})).asset;
  }
  if(!asset?.id||asset.visibility!=="PRIVATE"||asset.bucket!=="skandi-private-assets"||asset.system!=="ALTEA Reservations"||
      asset.sha256!==sha256||asset.sizeBytes!==pdf.length||asset.mimeType!==mimeType)throw Error("TICKET_ASSET_MISMATCH");
  return asset;
}
async function linkGeneratedAsset({documentId,manifestId,asset,session,ticketPdfVerified=false}){
  if(documentId){
    const d=(await select("altea_documents",{select:"*",id:qeq(documentId),limit:"1"}))[0];
    if(!d)throw new Error("DOCUMENT_NOT_FOUND");
    const payload={...obj(d.payload),assetId:asset.id,assetCode:asset.assetCode,assetStatus:"STORED"};
    if(d.payload?.ticketLayout==="ATB_V2"){
      if(d.status!=="draft"||!ticketPdfVerified)throw Error("TICKET_ASSET_MISMATCH");
      await registerAssetUsageCore({assetId:asset.id,system:"ALTEA Reservations",recordType:"ALTEA_DOCUMENT",recordId:documentId,usageRole:d.document_type,fieldName:"generated_file"},session);
      const links=await patch("altea_booking_documents",{booking_id:qeq(d.booking_id),provider_document_id:qeq(documentId),provider:"eq.SKANDI",status:"eq.DRAFT"},
        {status:"ACTIVE",payload:{...payload,alteaDocumentId:documentId}});
      if(links.length!==1||links[0].payload?.assetId!==asset.id)throw Error("TICKET_DOCUMENT_LINK_REQUIRED");
      const issued=await patch("altea_documents",{id:qeq(documentId),status:"eq.draft"},{status:"issued",issued_at:now(),payload,updated_at:now()});
      if(issued.length!==1||issued[0].status!=="issued")throw Error("TICKET_ISSUE_FAILED");
      return;
    }
    await patch("altea_documents",{id:qeq(documentId)},{status:"issued",issued_at:d.issued_at||now(),payload,updated_at:now()});
    await patch("altea_booking_documents",{provider_document_id:qeq(documentId)},{status:"ACTIVE",payload:{alteaDocumentId:documentId,assetId:asset.id,assetCode:asset.assetCode}});
    await registerAssetUsageCore({assetId:asset.id,system:"ALTEA Reservations",recordType:"ALTEA_DOCUMENT",recordId:documentId,usageRole:d.document_type,fieldName:"generated_file"},session);
    return;
  }
  if(manifestId){
    const m=(await select("operational_manifests",{select:"*",id:qeq(manifestId),limit:"1"}))[0];
    if(!m)throw new Error("MANIFEST_NOT_FOUND");
    await patch("operational_manifests",{id:qeq(manifestId)},{payload:{...obj(m.payload),assetId:asset.id,assetCode:asset.assetCode,assetStatus:"STORED"}});
    await registerAssetUsageCore({assetId:asset.id,system:"ALTEA Reservations",recordType:"OPERATIONAL_MANIFEST",recordId:manifestId,usageRole:"MANIFEST",fieldName:"generated_file"},session);
  }
}
export async function finalizeGeneratedReservationsAssetCore(input={}){
  const session=await requireReservationsAccessCore({write:true});
  const finalized=await finalizeAssetUploadCore({requestId:input.requestId});
  if(!finalized?.asset)throw new Error("GENERATED_ASSET_FINALIZE_FAILED");
  await linkGeneratedAsset({documentId:clean(input.documentId,80),manifestId:clean(input.manifestId,80),asset:finalized.asset,session});
  const workspace=isUuid(input.bookingId)?(await getAlteaBookingWorkspaceCore({bookingId:input.bookingId})).workspace:null;
  return{ok:true,asset:finalized.asset,workspace};
}
// A PNR event is a staff request only. Delivery requires separate provider evidence.
export async function requestAlteaDocumentDeliveryCore(input={}){
  const session=await requireReservationsAccessCore({write:true});
  const id=clean(input.bookingId,80), documentId=clean(input.documentId,80);
  const invalid=()=>{throw experienceError("DOCUMENT_REQUEST_STALE","Refresh the booking and select an issued document for this service.");};
  if (!isUuid(id)||!isUuid(documentId)||!input.updatedAt) invalid();
  const [booking,docs,links]=await Promise.all([
    bookingRow(id),
    select("altea_documents",{select:"id,booking_id,document_type,document_number,status,issued_at,updated_at,payload",
      booking_id:qeq(id),id:qeq(documentId),limit:"1"}),
    select("altea_booking_documents",{select:"booking_id,provider_document_id,provider,status,payload",
      booking_id:qeq(id),provider_document_id:qeq(documentId),provider:"eq.SKANDI",status:"eq.ACTIVE",limit:"2"})
  ]);
  const doc=docs[0],p=obj(doc?.payload),link=links[0];
  if (booking?.id!==id || doc?.booking_id!==id || doc.id!==documentId || !doc.issued_at ||
      !["issued","sent"].includes(doc.status) || doc.updated_at!==input.updatedAt ||
      p.provider!=="SKANDI" || p.assetStatus!=="STORED" || !p.assetId ||
      links.length!==1 || link.provider_document_id!==documentId || link.booking_id!==id ||
      link.provider!=="SKANDI" || link.status!=="ACTIVE" || link.payload?.assetId!==p.assetId) invalid();
  const componentId=clean(input.componentId,80);
  if (doc.document_type==="voucher") {
    if (!isUuid(componentId) || componentId!==p.componentId ||
        !SERVICE_TICKETS.includes(p.renderVariant) ||
        (await componentRow(componentId))?.booking_id!==id) invalid();
  } else if (doc.document_type!=="booking_confirmation" || p.renderVariant!=="BOOKING_CONFIRMATION" || componentId || p.componentId) invalid();
  const recipient=experienceRecipient(booking);
  if (recipient!==lower(input.recipient,400)) invalid();
  const [event]=await history(id,"DOCUMENT_DELIVERY_REQUESTED",{documentId,documentType:p.renderVariant,documentNumber:doc.document_number,
    documentUpdatedAt:doc.updated_at,assetId:p.assetId,componentId:componentId||null,recipient},session);
  if (!event?.id || event.booking_id!==id || event.event_type!=="DOCUMENT_DELIVERY_REQUESTED" || event.payload?.documentId!==documentId)
    throw experienceError("DOCUMENT_REQUEST_UNCONFIRMED","Check booking history before requesting delivery again.");
  return {ok:true,status:"REQUEST_RECORDED",bookingId:id,request:historyView(event),
    message:"Request recorded in booking history. Email delivery has not been confirmed."};
}
export async function updateAlteaDcsPassengerCore(input={}){
  const session=await requireReservationsAccessCore({write:true});
  const p=await passengerRow(input.passengerId);if(!p)throw new Error("PASSENGER_NOT_FOUND");
  const bookingId=input.bookingId||p.booking_id;
  const b=await bookingRow(bookingId);
  if(!b||!isSkandiDcsBooking(b))throw new Error("SKANDI_DCS_AUTHORITY_REQUIRED");
  const change=obj(input.patch),body=passengerPatch(change,p);
  const updated=(await patch("altea_passengers",{id:qeq(p.id)},body))[0]||p;
  await history(bookingId,"DCS_PASSENGER_UPDATED",{passengerId:p.id,patch:change},session);
  return{ok:true,passenger:passengerView(updated)};
}


function opsManagedTransfer(component){
  const p=obj(component?.payload);
  return upper(component?.component_type,80)==="TRANSFER"&&upper(component?.supplier,80)==="SKANDI"&&(p.source==="INVENTORY_CONTROL_V9_12"||!!p.datedInventoryId);
}
async function loadOpsTransferAllocationProjection(components){
  const managed=components.filter(opsManagedTransfer),rows=[],services=[],vehicles=[];
  if(!managed.length)return {available:true,allocations:new Map(),services:new Map(),vehicles:new Map()};
  try{
    for(let i=0;i<managed.length;i+=100){
      const ids=managed.slice(i,i+100).map(c=>c.id).filter(isUuid);
      if(ids.length)rows.push(...await select("ops_transfer_allocations",{select:"component_id,service_id,booking_id,dated_inventory_id,passenger_ids,quantity",component_id:"in.("+ids.join(",")+")",limit:"100"}));
    }
    const serviceIds=[...new Set(rows.map(a=>a.service_id).filter(isUuid))];
    for(let i=0;i<serviceIds.length;i+=100)services.push(...await select("vehicle_assignments",{select:"id,payload,route_id,start_time,end_time,status",id:"in.("+serviceIds.slice(i,i+100).join(",")+")",limit:"100"}));
    const vehicleIds=[...new Set(services.map(s=>obj(s.payload).vehicleId).filter(isUuid))];
    for(let i=0;i<vehicleIds.length;i+=100)vehicles.push(...await select("ops_transport_vehicles",{select:"id,display_name,registration,seat_capacity,status,inspection_due,insurance_due",id:"in.("+vehicleIds.slice(i,i+100).join(",")+")",limit:"100"}));
    return {available:true,allocations:new Map(rows.map(a=>[a.component_id,a])),services:new Map(services.map(a=>[a.id,a])),vehicles:new Map(vehicles.map(a=>[a.id,a]))};
  }catch(_){return {available:false,allocations:new Map(),services:new Map(),vehicles:new Map()};}
}
function projectOpsTransferDeparture(component,booking,passengers,projection){
  const p=obj(component.payload),base=transferDeparture(component,booking,[]),a=projection.allocations.get(component.id),s=a&&projection.services.get(a.service_id),sp=obj(s?.payload),v=projection.vehicles.get(sp.vehicleId);
  const selected=a?passengers.filter(x=>arr(a.passenger_ids).includes(x.id)&&x.booking_id===component.booking_id):[];
  const valid=projection.available&&a&&s&&v&&a.booking_id===component.booking_id&&a.dated_inventory_id===p.datedInventoryId&&s.route_id===a.dated_inventory_id&&sp.kind==="BUS"&&sp.operatorType==="OWN"&&upper(component.status,80)==="CONFIRMED"&&!!booking&&!["CANCELLED","CANCELED","VOID"].includes(upper(booking.status,80))&&Number(a.quantity)===Number(component.quantity)&&selected.length===Number(a.quantity)&&Number(sp.passengerCount)>=Number(a.quantity)&&Number(v.seat_capacity)>=Number(sp.passengerCount);
  const status=!projection.available?"UNAVAILABLE":!a?"UNALLOCATED":!valid?"REVIEW":s.status==="DRAFT"?"PLANNED":s.status==="COMPLETED"?"COMPLETED":["SCHEDULED","CONFIRMED"].includes(s.status)?"PUBLISHED":"REVIEW";
  const published=status==="PUBLISHED"||status==="COMPLETED";
  return {...base,opsAllocationManaged:true,opsAllocationStatus:status,opsServiceId:valid?s.id:"",serviceNumber:valid?clean(sp.label||s.id,120):base.serviceNumber,date:clean(p.serviceDate||p.startDate||"",20),scheduled:valid?clean(s.start_time,80):"—",estimated:valid?clean(s.start_time,80):"—",bay:clean(p.meetingPoint||p.bay||"",300),vehicle:valid?clean(v.display_name,300):"Not allocated",vehicleRegistration:valid?clean(v.registration,100):"",capacity:valid?Number(v.seat_capacity):0,booked:published?selected.length:0,driver:"See OPS roster",guide:"See OPS roster",associatedFlight:clean(p.associatedFlight||p.flightNumber,80),status:published?(status==="COMPLETED"?"CLOSED":"OPEN"):"HOLD",passengers:published?selected.map(x=>({...passengerView(x),transferDcs:obj(x.payload?.transferDcs)})):[],raw:{...component,payload:p,passengers:[]}};
}
function transferDeparture(component,booking,passengers){
  const p=obj(component.payload),state=obj(p.transferDcsState);
  const service=clean(p.serviceNumber||p.transferNumber||component.supplier_reference||`TRF-${String(component.id).slice(0,8).toUpperCase()}`,120);
  return{id:String(component.id),componentId:component.id,bookingId:component.booking_id,serviceNumber:service,
    origin:clean(p.pickupLocation||p.origin||booking?.origin||"Airport / pickup",500),
    destination:clean(p.dropoffLocation||p.destination||p.hotelName||booking?.destination||"Hotel / destination",500),
    date:clean(p.serviceDate||p.startDate||booking?.departure_date,20),
    scheduled:clean(p.serviceTime||p.pickupTime||"—",30),
    estimated:clean(state.estimated||p.estimatedDeparture||p.serviceTime||p.pickupTime||"—",30),
    bay:clean(state.bay||p.bay||p.meetingPoint||"—",300),
    vehicle:clean(state.vehicle||p.vehicleName||p.vehicleType||"Coach",300),
    vehicleRegistration:clean(state.vehicleRegistration||p.vehicleRegistration,100),
    capacity:Number(state.capacity||p.capacity||p.vehicleCapacity||50)||50,booked:passengers.length,
    driver:clean(state.driver||p.driverName||"—",300),guide:clean(state.guide||p.guideName||p.hostName||"—",300),
    terminal:clean(p.terminal||p.airportTerminal,80),associatedFlight:clean(p.associatedFlight||p.flightNumber,80),
    status:upper(state.status||p.transferStatus||p.operationalStatus||"OPEN",80),
    raw:{...component,payload:p,passengers:passengers.map(x=>({...passengerView(x),transferDcs:obj(x.payload?.transferDcs)}))}
  };
}
export async function getTransferDcsBootstrapCore(input={}){
  await requireReservationsAccessCore();
  const rows=await select("altea_booking_components",{select:"*",...(isUuid(input.bookingId)?{booking_id:qeq(input.bookingId)}:{}),order:"created_at.desc",limit:"1200"});
  let transfers=rows.filter(c=>upper(c.component_type,80).includes("TRANSFER")&&!["REMOVED","CANCELLED"].includes(upper(c.status,80)));
  if(isUuid(input.bookingId))transfers=transfers.filter(c=>c.booking_id===input.bookingId);
  const bids=[...new Set(transfers.map(c=>c.booking_id).filter(Boolean))];
  if(!bids.length)return{ok:true,departures:[],persistenceAvailable:true};
  const [bookings,pax]=await Promise.all([
    select("altea_bookings",{select:"*",id:`in.(${bids.join(",")})`,limit:"1000"}),
    select("altea_passengers",{select:"*",booking_id:`in.(${bids.join(",")})`,limit:"5000"})
  ]);
  const bm=new Map(bookings.map(b=>[b.id,b]));
  const opsProjection=await loadOpsTransferAllocationProjection(transfers);
  return{ok:true,departures:transfers.map(c=>{const b=bm.get(c.booking_id),people=pax.filter(x=>x.booking_id===c.booking_id);return opsManagedTransfer(c)?projectOpsTransferDeparture(c,b,people,opsProjection):transferDeparture(c,b,people);}),persistenceAvailable:true};
}
export async function updateTransferDcsPassengerCore(input={}){
  const session=await requireReservationsAccessCore({write:true});
  const p=await passengerRow(input.passengerId);if(!p)throw new Error("PASSENGER_NOT_FOUND");
  const dep=clean(input.departureId||input.componentId,100);if(!isUuid(dep))throw new Error("TRANSFER_DEPARTURE_REQUIRED");
  const c=await componentRow(dep);
  if(!c||!upper(c.component_type,80).includes("TRANSFER")||c.booking_id!==p.booking_id||input.bookingId&&input.bookingId!==p.booking_id||input.componentId&&input.componentId!==dep||["REMOVED","CANCELLED","CANCELED"].includes(upper(c.status,80)))throw new Error("TRANSFER_PASSENGER_COMPONENT_MISMATCH");
  if(opsManagedTransfer(c)){
    if(!actor(session))throw new Error("OPS_TRANSPORT_ACTOR_REQUIRED");
    const changes=obj(input.patch);
    if(Object.keys(changes).some(k=>!["acceptance","bags","weight","remarks","voucherVerified","boarding"].includes(k))||changes.boarding!==undefined&&changes.boarding!=="NOT_BOARDED")throw new Error("OPS_TRANSPORT_DCS_CHECKOFF_ONLY");
    const allowed=Object.fromEntries(Object.entries(changes).filter(([k])=>k!=="boarding"));
    if(!Object.keys(allowed).length)throw new Error("OPS_TRANSPORT_DCS_CHECKOFF_ONLY");
    const result=await rpcRequest({functionName:"ops_transfer_checkoff",body:{p_data:{componentId:c.id,bookingId:c.booking_id,passengerId:p.id,agentId:actor(session),patch:allowed}}});
    const row=Array.isArray(result)?result[0]:result;
    if(row?.ok!==true||row.passengerId!==p.id||row.componentId!==c.id)throw new Error("OPS_TRANSPORT_CHECKOFF_UNVERIFIED");
    return {ok:true,passengerId:p.id,opsManaged:true};
  }
  const payload=obj(p.payload),td=obj(payload.transferDcs);
  td[dep]={...obj(td[dep]),...obj(input.patch),updatedAt:now()};payload.transferDcs=td;
  if(input.patch?.bags!==undefined)payload.baggageCount=Math.max(0,Number(input.patch.bags||0));
  if(input.patch?.weight!==undefined)payload.baggageWeight=Math.max(0,Number(input.patch.weight||0));
  await patch("altea_passengers",{id:qeq(p.id)},{payload,updated_at:now()});
  await history(input.bookingId||p.booking_id,"TRANSFER_DCS_PASSENGER_UPDATED",{departureId:dep,passengerId:p.id,patch:obj(input.patch)},session);
  return{ok:true,passengerId:p.id};
}
export async function updateTransferDcsDepartureCore(input={}){
  const session=await requireReservationsAccessCore({write:true});
  const c=await componentRow(input.componentId||input.departureId);if(!c)throw new Error("TRANSFER_COMPONENT_NOT_FOUND");
  if(!upper(c.component_type,80).includes("TRANSFER"))throw new Error("TRANSFER_COMPONENT_REQUIRED");
  if(input.bookingId&&input.bookingId!==c.booking_id)throw new Error("TRANSFER_PASSENGER_COMPONENT_MISMATCH");
  if(opsManagedTransfer(c))throw new Error("OPS_TRANSPORT_DCS_CHECKOFF_ONLY");
  const payload={...obj(c.payload),transferDcsState:{...obj(c.payload?.transferDcsState),...obj(input.patch),updatedAt:now()}};
  if(["REMOVED","CANCELLED","CANCELED"].includes(upper(c.status,80)))throw new Error("Transfer component is no longer active.");
  const updated=await patch("altea_booking_components",{id:qeq(c.id),updated_at:qeq(c.updated_at)},{payload,updated_at:now()});
  if(!updated[0]?.id)throw new Error("The transfer changed during this update. Refresh the departure and retry.");
  await history(input.bookingId||c.booking_id,"TRANSFER_DCS_DEPARTURE_UPDATED",{componentId:c.id,patch:obj(input.patch)},session);
  return{ok:true,componentId:c.id};
}
export async function recordTransferDcsDocumentCore(input={}){
  await requireReservationsAccessCore({write:true});
  const c=await componentRow(input.componentId||input.departureId);
  if(!c||c.booking_id!==input.bookingId||!upper(c.component_type,80).includes("TRANSFER"))throw new Error("TRANSFER_COMPONENT_REQUIRED");
  if(opsManagedTransfer(c))throw new Error("OPS_TRANSPORT_DCS_CHECKOFF_ONLY");
  return generateAlteaBookingDocumentCore({...input,componentId:input.componentId||input.departureId,
    documentType:input.documentType||"TRANSFER_DOCUMENT"});
}
function manifestHtml(type,b,passengers,components,number){
  const rows=passengers.map((p,i)=>`<tr><td>${i+1}</td><td>${sheetText(p.display_name||`${p.first_name||""} ${p.last_name||""}`,300)}</td><td>${sheetText(p.pax_type,12)}</td><td>${sheetText(p.seat_number||"",20)}</td><td>${sheetText(p.checkin_status||"",80)}</td></tr>`).join("");
  const id=sheetText(number,120);
  return reservationSheet(id,`<h2>${sheetText(type,100)} MANIFEST</h2>
    <p><b>${id}</b> · Booking ${sheetText(b.booking_reference||b.pnr_locator||b.id,120)}</p>
    <p>${sheetText(b.origin,12)} → ${sheetText(b.destination,12)} · ${sheetText(b.departure_date,20)}</p>
    <table border="1" cellspacing="0" cellpadding="6"><tr><th>#</th><th>Passenger</th><th>Type</th><th>Seat</th><th>Status</th></tr>${rows}</table>
    <p>Components: ${components.length}</p>`);
}
export async function sendAlteaManifestCore(input={}){
  const session=await requireReservationsAccessCore({write:true});
  const b=await bookingRow(input.bookingId);if(!b)throw new Error("BOOKING_NOT_FOUND");
  const [passengers,components]=await Promise.all([
    select("altea_passengers",{select:"*",booking_id:qeq(b.id),order:"created_at.asc"}),
    select("altea_booking_components",{select:"*",booking_id:qeq(b.id),order:"created_at.asc"})
  ]);
  const type=upper(input.manifestType||"PASSENGERS",80),number=`MAN-${Date.now().toString().slice(-10)}`;
  const html=manifestHtml(type,b,passengers,components,number);
  const rows=await insert("operational_manifests",{
    title:`${type} · ${b.booking_reference||b.pnr_locator||b.id}`,status:"READY",
    manifest_number:number,route:[b.origin,b.destination].filter(Boolean).join("-")||null,
    departure:b.departure_date?`${b.departure_date}T00:00:00Z`:null,
    payload:{bookingId:b.id,bookingReference:b.booking_reference,pnrLocator:b.pnr_locator,manifestType:type,
      passengers,components,generatedAt:now(),assetStatus:"PENDING"}
  });
  const manifest=rows[0];if(!manifest?.id)throw new Error("MANIFEST_CREATE_FAILED");
  let assetUpload=await prepareGeneratedHtmlAsset({html,booking:b,manifestId:manifest.id,documentNumber:number,documentType:"manifest"});
  if(assetUpload.duplicate&&assetUpload.asset){await linkGeneratedAsset({manifestId:manifest.id,asset:assetUpload.asset,session});assetUpload=null}
  await history(b.id,"MANIFEST_GENERATED",{manifestId:manifest.id,manifestNumber:number,manifestType:type,assetUploadRequired:!!assetUpload},session);
  return{ok:true,manifest,assetUpload,message:"Operational manifest generated. File persistence is handled by the Platform Asset Library."};
}
