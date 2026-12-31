import {
  searchNuiteeStays, fetchNuiteeRates, quoteNuiteeRate, getNuiteeQuote, refreshNuiteeQuote,
  createNuiteeBooking, getNuiteeBooking, cancelNuiteeBooking
} from "backend/SKANDI_CORE/nuiteeStays";
// /src/backend/SKANDI_CORE/reservations.web.js
// SKANDI ALTEA Reservations — canonical SKANDI-owned web-method facade.
// V12 Reservations action contract. Provider calls remain internal to SKANDI_CORE.

import { webMethod, Permissions } from "@wix/web-methods";
import { reservationEdition } from "backend/SKANDI_CORE/bookingDocuments";
import { experiencePaymentTriggerCore, dispatchExperiencePaymentEmailCore } from "backend/SKANDI_CORE/experiencePaymentEmail";
import { renderBookingConfirmation } from "backend/SKANDI_CORE/bookingConfirmation";
import { renderAtbTicket, atbTicketPdf } from "backend/SKANDI_CORE/atbTicket";
import { renderBagTag } from "backend/SKANDI_CORE/bagTag";
import { renderInvoice } from "backend/SKANDI_CORE/invoice";
import {
  RESERVATIONS_FACADE_VERSION as VERSION, RESERVATIONS_ACTION_CONTRACT_VERSION as ACTION_CONTRACT_VERSION,
  RESERVATIONS_CORE_VERSION, requireReservationsAccessCore, requireReservationSyncReadyCore, recordSupplierSyncIssueCore, unifiedBootstrap,
  searchAlteaBookingsCore, getAlteaBookingWorkspaceCore, createAlteaLocalBookingCore,
  updateAlteaBookingCore, updateAlteaPassengerCore, createAlteaPassengerCore,
  addAlteaHistoryNoteCore, updateAlteaDocumentStatusCore, updateAlteaBookingComponentCore,
  syncDuffelOrderToAlteaCore, syncDuffelGroundBookingToAlteaCore, searchReservationInventoryCore,
  addReservationInventoryComponentCore, releaseReservationInventoryComponentCore,
  getReservationInventoryStatusCore, resolveReservationDestinationCore, searchSkandiClubMembersCore,
  getCustomerProfileCore, linkSkandiClubMemberCore, adjustSkandiClubPointsCore,
  checkAlteaTravelRequirementsCore, generateAlteaBookingDocumentCore,
  previewAlteaBookingConfirmationCore, getAlteaDocumentCore, finalizeGeneratedReservationsAssetCore,
  requestAlteaDocumentDeliveryCore, updateAlteaDcsPassengerCore, getTransferDcsBootstrapCore,
  updateTransferDcsPassengerCore, updateTransferDcsDepartureCore, recordTransferDcsDocumentCore,
  sendAlteaManifestCore, enrichDuffelFlightPayloadCore, createExternalExperienceOfferCore, requestExternalExperiencePaymentCore
} from "backend/SKANDI_CORE/reservations";
import {
  getDuffelWorkspaceBootstrapCore, searchDuffelOffersCore, refreshDuffelOfferCore,
  getDuffelSeatMapsCore, listDuffelOrdersCore, getDuffelOrderCore,
  createDuffelOrderCore, createDuffelOrderCancellationCore, confirmDuffelOrderCancellationCore
} from "backend/SKANDI_CORE/duffelAir";
import {
  searchDuffelOrderChangesCore, createDuffelPendingOrderChangeCore, getDuffelPendingOrderChangeCore,
  prepareDuffelOrderChangePaymentCore, confirmDuffelOrderChangeCore
} from "backend/SKANDI_CORE/duffelServicing";
import {
  searchDuffelStaysCore, fetchDuffelStayRatesCore, quoteDuffelStayCore, createDuffelStayBookingCore,
  getDuffelStayBookingCore, cancelDuffelStayBookingCore, searchDuffelCarsCore, quoteDuffelCarCore,
  createDuffelCarBookingCore, getDuffelCarBookingCore, cancelDuffelCarBookingCore,
  createDuffelComponentClientKeyCore
} from "backend/SKANDI_CORE/duffelGround";
import {
  searchReservationAirportsCore, getReservationComponentSuggestionsCore, deleteUnconfirmedAlteaBookingCore
} from "backend/SKANDI_CORE/reservationsExperience";

// These dependencies only run on the server. Inputs cannot supply renderers or a mailer.
const renderers=Object.freeze({reservationEdition,renderBookingConfirmation,renderAtbTicket,atbTicketPdf,renderBagTag,renderInvoice});
const experienceMailer=Object.freeze({experiencePaymentTriggerCore,dispatchExperiencePaymentEmailCore});

const clean=(v,max=500)=>String(v??"").trim().slice(0,max);
const upper=(v,max=500)=>clean(v,max).toUpperCase();
function actionError(code,publicMessage=""){const e=new Error(code);e.code=code;if(publicMessage)e.publicMessage=publicMessage;return e;}
async function workspace(bookingId){if(!bookingId)return null;try{return(await getAlteaBookingWorkspaceCore({bookingId})).workspace||null;}catch(_){return null;}}
async function refreshResult(input={},result={}){const bookingId=input.bookingId||result?.booking?.id||result?.component?.booking_id||result?.component?.bookingId||result?.passenger?.booking_id||result?.passenger?.bookingId||null;return{...result,workspace:await workspace(bookingId)};}
async function updatePassengerAndRefresh(i={}){return refreshResult(i,await updateAlteaPassengerCore(i));}
async function addHistoryAndRefresh(i={}){return refreshResult(i,await addAlteaHistoryNoteCore(i));}
async function updateDocumentAndRefresh(i={}){return refreshResult(i,await updateAlteaDocumentStatusCore(i));}
async function createPassengerAndRefresh(i={}){return refreshResult(i,await createAlteaPassengerCore(i));}
async function updateComponentAndRefresh(i={}){if(upper(i.status||i.patch?.status)==="REMOVED")return refreshResult(i,await releaseReservationInventoryComponentCore({componentId:i.componentId,bookingId:i.bookingId}));return refreshResult(i,await updateAlteaBookingComponentCore(i));}
async function createExperienceAndRefresh(i={}){
  const saved=await createExternalExperienceOfferCore(i);
  if(i.requestEmail!==true)return refreshResult(i,saved);
  try{return refreshResult(i,await requestExternalExperiencePaymentCore({bookingId:i.bookingId,offerId:saved.offer.id},experienceMailer));}
  catch(e){return refreshResult(i,{...saved,dispatchWarning:clean(e?.publicMessage||"Offer saved. Email request could not be verified; review the offer before retrying.",500)});}
}
async function requestExperienceAndRefresh(i={}){return refreshResult(i,await requestExternalExperiencePaymentCore(i,experienceMailer));}
async function addInventoryAndRefresh(i={}){return refreshResult(i,await addReservationInventoryComponentCore(i));}
async function releaseInventoryAndRefresh(i={}){return refreshResult(i,await releaseReservationInventoryComponentCore(i));}
async function updateBookingAndRefresh(i={}){return refreshResult(i,await updateAlteaBookingCore(i));}
async function linkClubAndRefresh(i={}){return refreshResult(i,await linkSkandiClubMemberCore(i));}
async function pointsAndRefresh(i={}){return refreshResult(i,await adjustSkandiClubPointsCore(i));}
async function requirementsAndRefresh(i={}){return refreshResult(i,await checkAlteaTravelRequirementsCore(i));}
async function documentAndRefresh(i={}){return refreshResult(i,await generateAlteaBookingDocumentCore(i,renderers));}
async function dcsPassengerAndRefresh(i={}){return refreshResult(i,await updateAlteaDcsPassengerCore(i));}
async function transferPassengerAndRefresh(i={}){const result=await updateTransferDcsPassengerCore(i);const[currentWorkspace,dcs]=await Promise.all([workspace(i.bookingId),getTransferDcsBootstrapCore({bookingId:i.bookingId})]);return{...result,workspace:currentWorkspace,departures:dcs?.departures||[]};}
async function transferDepartureAndRefresh(i={}){const result=await updateTransferDcsDepartureCore(i);const[currentWorkspace,dcs]=await Promise.all([workspace(i.bookingId),getTransferDcsBootstrapCore({bookingId:i.bookingId})]);return{...result,workspace:currentWorkspace,departures:dcs?.departures||[]};}
async function transferDocumentAndRefresh(i={}){return refreshResult(i,await recordTransferDcsDocumentCore(i,renderers));}
async function syncSupplierOrder(order,bookingInput={},eventType="DUFFEL_ORDER_SYNCED"){
  if(!order?.id)throw actionError("ALTEA_SUPPLIER_ORDER_REQUIRED");
  const sync=await syncDuffelOrderToAlteaCore({order,bookingInput,eventType});
  if(!sync?.workspace?.booking?.id)throw actionError("ALTEA_WORKSPACE_NOT_SYNCED");
  return sync.workspace;
}
// Provider outcomes must survive a local sync failure; never encourage a second supplier mutation.
async function withOrderSync(result,order,eventType,bookingInput={}){
  if(result?.reconciliationRequired===true||!order?.id){
    const syncAuditRecorded=await recordSyncIssue(order?.id,eventType,"pending","ALTEA_SUPPLIER_OUTCOME_PENDING");
    return {...result,reconciliationRequired:true,alteaWorkspace:null,syncAuditRecorded};
  }
  try{
    const alteaWorkspace=await syncSupplierOrder(order,bookingInput,eventType);
    return {...result,order:alteaWorkspace.booking?.payload?.duffelOrder||order,alteaWorkspace,syncStatus:"success"};
  }catch(error){
    const code=errorCode(error);
    console.error("[ALTEA SUPPLIER SYNC]",JSON.stringify({eventType,code}));
    const syncAuditRecorded=await recordSyncIssue(order.id,eventType,"failed",code);
    return {...result,alteaWorkspace:null,syncStatus:"failed",syncErrorCode:code,reconciliationRequired:true,syncAuditRecorded};
  }
}
async function recordSyncIssue(orderId,eventType,status,code){
  try{await recordSupplierSyncIssueCore({orderId,eventType,status,code});return true;}catch(error){console.error("[ALTEA SYNC AUDIT]",JSON.stringify({eventType,code:errorCode(error)}));return false;}
}
async function prepareStaffOrderPayment(){
  await requireReservationsAccessCore({write:true});
  throw actionError("ALTEA_STAFF_PAYMENT_REVIEW_REQUIRED","Direct staff flight purchases require the verified customer-payment capture and reconciliation workflow. Use the customer checkout; airline holds remain available where supported.");
}
async function createAndSyncOrder(i={}){
  await requireReservationsAccessCore({write:true});
  if(String(i.orderType||"instant").toLowerCase()!=="hold")return prepareStaffOrderPayment();
  await requireReservationSyncReadyCore();
  const providerResult=await createDuffelOrderCore(i);
  return withOrderSync(providerResult,providerResult?.order,providerResult?.recoveredExistingOrder?"DUFFEL_ORDER_RECOVERED":"DUFFEL_ORDER_CREATED",{...i,offer:providerResult?.offer||null});
}
async function retrieveAndSyncOrder(i={}){
  await requireReservationsAccessCore();
  const result=await getDuffelOrderCore(i);
  return withOrderSync(result,result?.order,"DUFFEL_ORDER_RETRIEVED");
}
async function cancelAndSyncOrder(i={}){
  await requireReservationSyncReadyCore();
  const result=await confirmDuffelOrderCancellationCore(i);
  if(result.reconciliationRequired)return {...result,alteaWorkspace:null};
  if(result.order?.status==="cancelled")return withOrderSync(result,result.order,"DUFFEL_ORDER_CANCELLED");
  try{
    const id=result.cancellation?.orderId;
    if(!id)return {...result,reconciliationRequired:true,alteaWorkspace:null};
    const latest=await getDuffelOrderCore({orderIdOrReference:id});
    if(latest?.order?.status!=="cancelled")return {...result,order:latest?.order||null,reconciliationRequired:true,alteaWorkspace:null};
    return withOrderSync({...result,order:latest.order},latest.order,"DUFFEL_ORDER_CANCELLED");
  }catch(_){return {...result,reconciliationRequired:true,alteaWorkspace:null,syncStatus:"failed"};}
}
async function confirmChangeAndSyncOrder(i={}){
  await requireReservationSyncReadyCore();
  const result=await confirmDuffelOrderChangeCore(i);
  if(result.reconciliationRequired||result.customerPaymentCaptureRequired)return {...result,alteaWorkspace:null};
  try{
    const latest=await getDuffelOrderCore({orderIdOrReference:result?.orderId});
    return withOrderSync({...result,order:latest?.order||null},latest?.order,"DUFFEL_ORDER_CHANGED");
  }catch(_){return {...result,reconciliationRequired:true,alteaWorkspace:null,syncStatus:"failed"};}
}
async function retrieveExplicitOrderSync(i={}){
  await requireReservationsAccessCore({write:true});
  const id=clean(i.order?.id||i.orderId,160);
  if(!/^ord_[A-Za-z0-9_]+$/.test(id))throw actionError("ALTEA_SUPPLIER_ORDER_REQUIRED");
  const result=await getDuffelOrderCore({orderIdOrReference:id});
  if(result?.order?.id!==id)throw actionError("ALTEA_SUPPLIER_ID_CONFLICT");
  return syncDuffelOrderToAlteaCore({order:result.order,eventType:"DUFFEL_ORDER_RETRIEVED"});
}
function providerBooking(r){if(r?.booking?.id)return r.booking;if(r?.id)return r;return null;}
function normalizedGroundResult(r){if(r?.booking||r?.reconciliationRequired)return r||{};return r?.id?{booking:r}:{...(r||{})};}
async function syncGroundResult(input,result,componentType,eventType){const out=normalizedGroundResult(result),booking=providerBooking(out),alteaBookingId=clean(input.alteaBookingId||input.bookingId,80);if(!booking?.id||!alteaBookingId)return out;const synced=await syncDuffelGroundBookingToAlteaCore({alteaBookingId,componentType,providerBooking:booking,eventType});return{...out,alteaWorkspace:synced?.workspace||null};}
// Keep the existing page and receiver message names. Only server-verified
// selections or a linked PNR component can authorize a Nuitée operation.
async function staffRoomRates(i={}){
  return String(i.searchResultId).startsWith("nts_")?fetchNuiteeRates(i):fetchDuffelStayRatesCore(i);
}
async function staffRoomQuote(i={}){
  if(!String(i.rateId).startsWith("ntr_"))return quoteDuffelStayCore(i);
  const {quote,nuiteeToken}=await quoteNuiteeRate(i);
  return {provider:"Nuitee",quote:{...quote,nuiteeToken}};
}
async function stayFile(i,requireLink){
  await requireReservationsAccessCore({write:true});
  const id=clean(i.alteaBookingId,80);
  const file=await workspace(id);
  if(!id||file?.booking?.id!==id||["CANCELLED","CANCELED","VOID","ARCHIVED"].includes(upper(file.booking.status,40)))
    throw actionError("BOOKING_NOT_FOUND","Open an active ALTEA file before booking a hotel.");
  if(requireLink&&!file.components?.some(c=>c.componentType==="HOTEL"&&c.supplier==="NUITEE"&&c.supplierReference===i.bookingId))
    throw actionError("ALTEA_SUPPLIER_ID_CONFLICT");
  return file;
}
async function syncNuitee(i,call,eventType){
  let out;
  try{
    out=await call();
    if(!out?.booking?.id||out.reconciliationRequired)return {...out,reconciliationRequired:true};
    return await syncGroundResult(i,out,"HOTEL",eventType);
  }catch(error){
    if(!out&&!error?.outcomeUnknown)throw error;
    // A reservation may already exist even when the subsequent ALTEA write fails.
    return {provider:"Nuitee",reconciliationRequired:true,booking:out?.booking||null,
      correlationId:out?.correlationId||error?.correlationId||null,syncStatus:"review"};
  }
}
async function createStayAndSync(i={}){
  if(!String(i.quoteId).startsWith("ntq_"))return syncGroundResult(i,await createDuffelStayBookingCore(i),"HOTEL","DUFFEL_STAY_BOOKING_CREATED");
  const file=await stayFile(i,false);
  const {rateId,quote}=await getNuiteeQuote(i);
  if(file.components.some(c=>c.supplier==="NUITEE"&&c.payload?.quoteId===quote.id))throw actionError("HOTEL_ALREADY_BOOKED");
  const {nuiteeToken}=await refreshNuiteeQuote(i);
  return syncNuitee(i,()=>createNuiteeBooking({quoteId:quote.id,nuiteeToken,guests:i.guests,
    email:i.email,phoneNumber:i.phoneNumber,internalReference:"A-"+rateId.slice(4)}),"NUITEE_STAY_BOOKING_CREATED");
}
async function getStayAndSync(i={}){
  if(!String(i.bookingId).startsWith("ntb_"))return syncGroundResult(i,await getDuffelStayBookingCore(i),"HOTEL","DUFFEL_STAY_BOOKING_RETRIEVED");
  await stayFile(i,true);
  return syncNuitee(i,()=>getNuiteeBooking(i),"NUITEE_STAY_BOOKING_RETRIEVED");
}
async function cancelStayAndSync(i={}){
  if(!String(i.bookingId).startsWith("ntb_"))return syncGroundResult(i,await cancelDuffelStayBookingCore(i),"HOTEL","DUFFEL_STAY_BOOKING_CANCELLED");
  await stayFile(i,true);
  return syncNuitee(i,()=>cancelNuiteeBooking(i),"NUITEE_STAY_BOOKING_CANCELLED");
}
async function createCarAndSync(i={}){return syncGroundResult(i,await createDuffelCarBookingCore(i),"CAR_RENTAL","DUFFEL_CAR_BOOKING_CREATED");}
async function getCarAndSync(i={}){return syncGroundResult(i,await getDuffelCarBookingCore(i),"CAR_RENTAL","DUFFEL_CAR_BOOKING_RETRIEVED");}
async function cancelCarAndSync(i={}){return syncGroundResult(i,await cancelDuffelCarBookingCore(i),"CAR_RENTAL","DUFFEL_CAR_BOOKING_CANCELLED");}
async function searchOffersWithReference(i={}){return enrichDuffelFlightPayloadCore(await searchDuffelOffersCore(i));}
async function refreshOfferWithReference(i={}){return enrichDuffelFlightPayloadCore(await refreshDuffelOfferCore(i));}
async function searchResolvedStays(i={}){
  const ids=i.accommodationId?[i.accommodationId]:Array.isArray(i.accommodationIds)?i.accommodationIds:[];
  if(ids.length&&ids.every(id=>/^acc_[a-z0-9_]+$/i.test(id)))return searchDuffelStaysCore(i);
  if(ids.length||i.location?.latitude!=null||i.latitude!=null)return searchNuiteeStays(i);
  const resolved=await resolveReservationDestinationCore(i);
  return searchNuiteeStays({...i,location:resolved.location});
}

const ACTIONS=Object.freeze({
DUFFEL_APP_READY:["DUFFEL_BOOTSTRAP_RESULT",getDuffelWorkspaceBootstrapCore],DUFFEL_SEARCH_OFFERS:["DUFFEL_OFFERS_RESULT",searchOffersWithReference],DUFFEL_REFRESH_OFFER:["DUFFEL_OFFER_RESULT",refreshOfferWithReference],DUFFEL_GET_SEAT_MAPS:["DUFFEL_SEAT_MAPS_RESULT",getDuffelSeatMapsCore],DUFFEL_PREPARE_PAYMENT:["DUFFEL_PAYMENT_RESULT",prepareStaffOrderPayment],DUFFEL_LIST_ORDERS:["DUFFEL_ORDERS_RESULT",listDuffelOrdersCore],DUFFEL_GET_ORDER:["DUFFEL_ORDER_RESULT",retrieveAndSyncOrder],DUFFEL_CREATE_ORDER:["DUFFEL_ORDER_CREATED",createAndSyncOrder],DUFFEL_CREATE_CANCELLATION:["DUFFEL_CANCELLATION_QUOTED",createDuffelOrderCancellationCore],DUFFEL_CONFIRM_CANCELLATION:["DUFFEL_CANCELLATION_CONFIRMED",cancelAndSyncOrder],
DUFFEL_SEARCH_ORDER_CHANGES:["DUFFEL_ORDER_CHANGE_OFFERS",searchDuffelOrderChangesCore],DUFFEL_CREATE_ORDER_CHANGE:["DUFFEL_ORDER_CHANGE_PENDING",createDuffelPendingOrderChangeCore],DUFFEL_GET_ORDER_CHANGE:["DUFFEL_ORDER_CHANGE_PENDING",getDuffelPendingOrderChangeCore],DUFFEL_PREPARE_CHANGE_PAYMENT:["DUFFEL_CHANGE_PAYMENT_RESULT",prepareDuffelOrderChangePaymentCore],DUFFEL_CONFIRM_ORDER_CHANGE:["DUFFEL_ORDER_CHANGE_CONFIRMED",confirmChangeAndSyncOrder],
DUFFEL_SEARCH_STAYS:["DUFFEL_STAYS_RESULT",searchResolvedStays],DUFFEL_FETCH_STAY_RATES:["DUFFEL_STAY_RATES_RESULT",staffRoomRates],DUFFEL_QUOTE_STAY:["DUFFEL_STAY_QUOTE_RESULT",staffRoomQuote],DUFFEL_CREATE_STAY_BOOKING:["DUFFEL_STAY_BOOKING_RESULT",createStayAndSync],DUFFEL_GET_STAY_BOOKING:["DUFFEL_STAY_BOOKING_RESULT",getStayAndSync],DUFFEL_CANCEL_STAY_BOOKING:["DUFFEL_STAY_CANCEL_RESULT",cancelStayAndSync],
DUFFEL_SEARCH_CARS:["DUFFEL_CARS_RESULT",searchDuffelCarsCore],DUFFEL_QUOTE_CAR:["DUFFEL_CAR_QUOTE_RESULT",quoteDuffelCarCore],DUFFEL_PREPARE_CAR_CARD:["DUFFEL_CAR_CARD_READY",createDuffelComponentClientKeyCore],DUFFEL_CREATE_CAR_BOOKING:["DUFFEL_CAR_BOOKING_RESULT",createCarAndSync],DUFFEL_GET_CAR_BOOKING:["DUFFEL_CAR_BOOKING_RESULT",getCarAndSync],DUFFEL_CANCEL_CAR_BOOKING:["DUFFEL_CAR_CANCEL_RESULT",cancelCarAndSync],
ALTEA_UNIFIED_BOOTSTRAP:["ALTEA_UNIFIED_BOOTSTRAP_RESULT",unifiedBootstrap],ALTEA_SEARCH_BOOKINGS:["ALTEA_BOOKINGS_RESULT",searchAlteaBookingsCore],ALTEA_GET_BOOKING:["ALTEA_BOOKING_RESULT",getAlteaBookingWorkspaceCore],ALTEA_UPDATE_PASSENGER:["ALTEA_PASSENGER_UPDATED",updatePassengerAndRefresh],ALTEA_ADD_HISTORY_NOTE:["ALTEA_HISTORY_UPDATED",addHistoryAndRefresh],ALTEA_UPDATE_DOCUMENT_STATUS:["ALTEA_DOCUMENT_UPDATED",updateDocumentAndRefresh],ALTEA_CREATE_LOCAL_BOOKING:["ALTEA_LOCAL_BOOKING_CREATED",createAlteaLocalBookingCore],ALTEA_UPDATE_COMPONENT:["ALTEA_COMPONENT_UPDATED",updateComponentAndRefresh],ALTEA_CREATE_PASSENGER:["ALTEA_PASSENGER_CREATED",createPassengerAndRefresh],ALTEA_UPDATE_BOOKING:["ALTEA_BOOKING_UPDATED",updateBookingAndRefresh],ALTEA_DELETE_DRAFT_BOOKING:["ALTEA_DRAFT_BOOKING_DELETED",deleteUnconfirmedAlteaBookingCore],ALTEA_AIRPORT_SUGGEST:["ALTEA_AIRPORT_SUGGESTIONS_RESULT",searchReservationAirportsCore],ALTEA_COMPONENT_SUGGESTIONS:["ALTEA_COMPONENT_SUGGESTIONS_RESULT",getReservationComponentSuggestionsCore],
ALTEA_SYNC_DUFFEL_ORDER:["ALTEA_DUFFEL_SYNC_RESULT",retrieveExplicitOrderSync],INVENTORY_SEARCH_SELLABLE:["INVENTORY_SEARCH_RESULT",searchReservationInventoryCore],ALTEA_CREATE_EXTERNAL_EXPERIENCE_OFFER:["ALTEA_EXTERNAL_EXPERIENCE_RESULT",createExperienceAndRefresh],ALTEA_REQUEST_EXTERNAL_EXPERIENCE_PAYMENT:["ALTEA_EXTERNAL_EXPERIENCE_RESULT",requestExperienceAndRefresh],INVENTORY_ADD_COMPONENT:["INVENTORY_COMPONENT_ADDED",addInventoryAndRefresh],INVENTORY_RELEASE_COMPONENT:["INVENTORY_COMPONENT_RELEASED",releaseInventoryAndRefresh],INVENTORY_BOOKING_STATUS:["INVENTORY_BOOKING_STATUS_RESULT",getReservationInventoryStatusCore],ALTEA_ADD_INVENTORY_COMPONENT:["ALTEA_COMPONENT_UPDATED",addInventoryAndRefresh],
ALTEA_CLUB_SEARCH:["ALTEA_CLUB_SEARCH_RESULT",searchSkandiClubMembersCore],ALTEA_CUSTOMER_PROFILE_GET:["ALTEA_CUSTOMER_PROFILE_RESULT",getCustomerProfileCore],ALTEA_CLUB_LINK_MEMBER:["ALTEA_CLUB_MEMBER_LINKED",linkClubAndRefresh],ALTEA_CLUB_ADJUST_POINTS:["ALTEA_CLUB_MEMBER_UPDATED",pointsAndRefresh],ALTEA_TRAVEL_REQUIREMENTS_CHECK:["ALTEA_TRAVEL_REQUIREMENTS_RESULT",requirementsAndRefresh],
ALTEA_GENERATE_DOCUMENT:["ALTEA_DOCUMENT_GENERATED",documentAndRefresh],ALTEA_PREVIEW_BOOKING_CONFIRMATION:["ALTEA_BOOKING_CONFIRMATION_PREVIEW",i=>previewAlteaBookingConfirmationCore(i,renderers)],ALTEA_GET_DOCUMENT:["ALTEA_DOCUMENT_RESULT",getAlteaDocumentCore],ALTEA_SEND_DOCUMENT:["ALTEA_DOCUMENT_SENT",requestAlteaDocumentDeliveryCore],ALTEA_FINALIZE_GENERATED_ASSET:["ALTEA_GENERATED_ASSET_FINALIZED",finalizeGeneratedReservationsAssetCore],ALTEA_DCS_UPDATE_PASSENGER:["ALTEA_DCS_PASSENGER_UPDATED",dcsPassengerAndRefresh],ALTEA_DCS_RECORD_DOCUMENT:["ALTEA_DCS_DOCUMENT_RECORDED",documentAndRefresh],ALTEA_TRANSFER_DCS_BOOTSTRAP:["ALTEA_TRANSFER_DCS_BOOTSTRAP_RESULT",getTransferDcsBootstrapCore],ALTEA_TRANSFER_DCS_UPDATE_PASSENGER:["ALTEA_TRANSFER_DCS_PASSENGER_UPDATED",transferPassengerAndRefresh],ALTEA_TRANSFER_DCS_UPDATE_DEPARTURE:["ALTEA_TRANSFER_DCS_DEPARTURE_UPDATED",transferDepartureAndRefresh],ALTEA_TRANSFER_DCS_RECORD_DOCUMENT:["ALTEA_DCS_DOCUMENT_RECORDED",transferDocumentAndRefresh],ALTEA_SEND_MANIFEST:["ALTEA_MANIFEST_SENT",sendAlteaManifestCore]
});

function resolveActionEntry(type,entry){if(!entry)throw actionError("ALTEA_ACTION_NOT_SUPPORTED","This ALTEA action is not supported by the current backend generation.");let responseType="",handler=null;if(Array.isArray(entry)){responseType=clean(entry[0],100);handler=entry[1];}else if(entry&&typeof entry==="object"){responseType=clean(entry.responseType||entry.resultType,100);handler=entry.handler||entry.run;}if(!responseType)throw actionError("ALTEA_ACTION_CONTRACT_INVALID",`The ${type||"Reservations"} action does not define a valid response contract.`);if(typeof handler!=="function")throw actionError("ALTEA_ACTION_HANDLER_INVALID",`The ${type||"Reservations"} action is not connected to a callable backend handler.`);return{responseType,handler};}
function actionRegistryDiagnostics(){const invalidActions=[];for(const[type,entry]of Object.entries(ACTIONS)){try{resolveActionEntry(type,entry);}catch(error){invalidActions.push({type,code:clean(error?.code||"ALTEA_ACTION_CONTRACT_INVALID",80)});}}return{actionCount:Object.keys(ACTIONS).length,invalidActionCount:invalidActions.length,invalidActions};}
function errorCode(error){const raw=upper(error?.code||error?.message||"ALTEA_ACTION_FAILED",120);return raw.match(/[A-Z][A-Z0-9_]{2,80}/)?.[0]||"ALTEA_ACTION_FAILED";}
function safeErrorMessage(error,code){const explicit=clean(error?.publicMessage||"",500);if(explicit)return explicit;const known={
  WORK_CHANGED:"This booking changed. Refresh before saving to avoid overwriting another agent.",
  AUTHORITATIVE_BCBP_PAYLOAD_REQUIRED:"No boarding barcode is available from DCS for this passenger and flight.",
  BCBP_FORMAT_M_PAYLOAD_REQUIRED:"Check the boarding barcode supplied by DCS.",
  DCS_PAYLOAD_CONFLICT:"DCS boarding data conflicts. Verify the selected passenger and flight.",
  TICKET_FLIGHT_REQUIRED:"Select one active flight for the boarding card.",
  TICKET_COMPONENT_MISMATCH:"Select the ticket type for this service.",
  TICKET_COMPONENT_REQUIRED:"Select an active service on this booking.",
  TICKET_BARCODE_SIZE:"The barcode does not fit this ticket. Verify the source data.",
  TICKET_FONT_UNSUPPORTED:"An unsupported character would change the printed ticket. Review the details with Document Control.",
  TICKET_FIELD_TOO_LONG:"A ticket field exceeds the printable space. Review the booking details.",
  OPS_TRANSPORT_DCS_CHECKOFF_ONLY:"This OPS booking group supports passenger check-off only. Coach-wide seating, boarding, dispatch and documents require coach-level control.",OPS_TRANSPORT_ALLOCATION_NOT_FOUND:"Passenger is not allocated to this coach. Refresh Transfer DCS.",OPS_TRANSPORT_ALLOCATION_NOT_PUBLISHED:"Publish the coach service in OPS before check-off.",TRANSFER_PASSENGER_COMPONENT_MISMATCH:"Passenger and transfer do not belong to the same booking.",TRANSFER_DCS_REQUIRES_SERVICE:"Use the Transfer DCS service to change transfer passenger records.",OPS_TRANSPORT_CHECKOFF_UNVERIFIED:"The check-off outcome could not be verified. Refresh before retrying.",AUTH_REQUIRED:"Your ALTEA staff session has expired. Sign in again.",BOOKING_REQUIRED:"Open a booking before running this action.",BOOKING_NOT_FOUND:"The booking could not be found.",BOOKING_DELETE_NOT_ALLOWED:"Only an empty, unconfirmed booking file can be deleted.",PASSENGER_REQUIRED:"Select a passenger before generating this document.",SKANDI_TRANSFER_AUTHORITY_REQUIRED:"A live SKANDI transfer component is required before a transfer document can be generated.",SKANDI_DCS_AUTHORITY_REQUIRED:"This document requires SKANDI DCS authority.",BAGGAGE_LICENSE_PLATE_10_DIGITS_REQUIRED:"A valid 10-digit baggage license plate is required.",ALTEA_ACTION_NOT_SUPPORTED:"This ALTEA action is not supported by the current backend generation.",ALTEA_ACTION_CONTRACT_INVALID:"The Reservations action contract is invalid. No backend action was executed.",ALTEA_ACTION_HANDLER_INVALID:"The Reservations action is not connected to a callable backend handler."};return known[code]||`ALTEA action failed (${code}).`;}
async function dispatch(input={}){const type=upper(input.type,100),payload=input.payload&&typeof input.payload==="object"?input.payload:{};try{await requireReservationsAccessCore();if(type==="ALTEA_ENTERPRISE_MODULE_READY"){const diagnostics=actionRegistryDiagnostics();return{responseType:"ALTEA_ENTERPRISE_MODULE_ACK",payload:{version:VERSION,reservationsCoreVersion:RESERVATIONS_CORE_VERSION,actionContractVersion:ACTION_CONTRACT_VERSION,actionCount:diagnostics.actionCount,invalidActionCount:diagnostics.invalidActionCount,invalidActions:diagnostics.invalidActions,capabilities:Object.keys(ACTIONS)}};}const{responseType,handler}=resolveActionEntry(type,ACTIONS[type]);const result=await handler(payload);return{responseType,payload:result||{}};}catch(error){const code=errorCode(error);console.error("[ALTEA B-007.7 ACTION]",JSON.stringify({type,code,message:clean(error?.message,500)}));return{responseType:type.startsWith("DUFFEL_")?"DUFFEL_ERROR":"ALTEA_ERROR",payload:{ok:false,action:type,code,message:safeErrorMessage(error,code)}};}}
export const handleReservationsAction=webMethod(Permissions.SiteMember,dispatch);
