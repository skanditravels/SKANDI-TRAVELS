// Read-only supplier boundary. Order creation, payment and reconciliation
// remain on the Reservations action facade.
import { webMethod, Permissions } from "@wix/web-methods";
import { requireReservationsAccessCore } from "backend/SKANDI_CORE/reservationAccess";
import { getDuffelWorkspaceBootstrapCore, listDuffelOrdersCore } from "backend/SKANDI_CORE/duffelAir";

export const readReservationOrders = webMethod(Permissions.SiteMember, async (input = {}) => {
  const action = input?.type;
  try {
    await requireReservationsAccessCore();
    if (action !== "DUFFEL_APP_READY" && action !== "DUFFEL_LIST_ORDERS") {
      throw new Error("UNSUPPORTED_ORDER_READ");
    }
    const bootstrap = action === "DUFFEL_APP_READY";
    const payload = bootstrap
      ? await getDuffelWorkspaceBootstrapCore()
      : await listDuffelOrdersCore(input.payload || {});
    if (!Array.isArray(payload?.orders)) throw new Error("INVALID_ORDER_RESPONSE");
    return { responseType:bootstrap ? "DUFFEL_BOOTSTRAP_RESULT" : "DUFFEL_ORDERS_RESULT", payload };
  } catch (error) {
    const code = ["AUTH_REQUIRED","ALTEA_ACCESS_DENIED","MODULE_LOAD_ERROR"].includes(error?.code)
      ? error.code : "SUPPLIER_ORDERS_UNAVAILABLE";
    return { responseType:"DUFFEL_ERROR", payload:{ ok:false, action, code,
      message:code === "AUTH_REQUIRED" ? "Sign in to Reservations again."
        : code === "ALTEA_ACCESS_DENIED" ? "Reservations access required."
        : "Could not retrieve supplier orders. Retry the supplier connection." } };
  }
});
