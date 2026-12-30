// Read-only desk services. No document generation, payment, mailer or
// airline client is needed to retrieve an existing file or available services.
import { webMethod, Permissions } from "@wix/web-methods";
import { requireReservationsAccessCore } from "backend/SKANDI_CORE/reservationAccess";
import {
  unifiedBootstrap, searchReservationInventoryCore,
  getTransferDcsBootstrapCore, getAlteaBookingWorkspaceCore
} from "backend/SKANDI_CORE/reservations";

const reads = Object.freeze({
  ALTEA_UNIFIED_BOOTSTRAP:["ALTEA_UNIFIED_BOOTSTRAP_RESULT",unifiedBootstrap],
  ALTEA_GET_BOOKING:["ALTEA_BOOKING_RESULT",getAlteaBookingWorkspaceCore],
  ALTEA_TRANSFER_DCS_BOOTSTRAP:["ALTEA_TRANSFER_DCS_BOOTSTRAP_RESULT",getTransferDcsBootstrapCore],
  INVENTORY_SEARCH_SELLABLE:["INVENTORY_SEARCH_RESULT",searchReservationInventoryCore]
});

export const readReservationServices = webMethod(Permissions.SiteMember, async (input = {}) => {
  const action = String(input?.type || "").trim().toUpperCase();
  try {
    await requireReservationsAccessCore();
    if (!Object.prototype.hasOwnProperty.call(reads,action)) throw new Error("UNSUPPORTED_SERVICE_READ");
    const [responseType,read] = reads[action];
    const payload = await read(input.payload || {});
    if (!payload || payload.ok === false) throw new Error("SERVICE_READ_FAILED");
    return {responseType,payload};
  } catch (error) {
    const messages = {
      AUTH_REQUIRED:"Sign in to Reservations again.",
      ALTEA_ACCESS_DENIED:"Reservations access required.",
      BOOKING_NOT_FOUND:"Booking not found. Check the reference and try again.",
      SUPPLIER_PRODUCT_SELECTION_INVALID:"Choose a valid supplier product.",
      MODULE_LOAD_ERROR:"Wix could not load the Reservations service module."
    };
    const key = String(error?.code || error?.message || "");
    const code = Object.prototype.hasOwnProperty.call(messages,key) ? key : "SERVICE_READ_FAILED";
    return {responseType:"ALTEA_ERROR",payload:{ok:false,action,code,
      message:messages[code] || "Could not load the requested reservation data. Retry the lookup."}};
  }
});
