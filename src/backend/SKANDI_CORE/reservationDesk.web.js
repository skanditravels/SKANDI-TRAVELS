// SiteMember alone is insufficient. reservationWorkCore also checks the active
// staff session, Reservations permissions and the requested command.
import { webMethod, Permissions } from "@wix/web-methods";
import { readReservationLedgerCore } from "backend/SKANDI_CORE/reservationLedger";
import { reservationWorkCore } from "backend/SKANDI_CORE/reservationWork";

export const handleReservationWork = webMethod(Permissions.SiteMember, async (payload = {}) => {
  try {
    const result = await reservationWorkCore(payload || {});
    return { responseType:"ALTEA_AGENT_RESULT", payload:result };
  } catch (error) {
    const code = String(error?.code || "");
    const safe = /^[A-Z][A-Z0-9_]{2,70}$/.test(code) ? code : "WORK_UNAVAILABLE";
    const messages = {
      AUTH_REQUIRED:"Sign in to Reservations again.",
      ALTEA_ACCESS_DENIED:"Reservations access required.",
      ALTEA_WRITE_ACCESS_DENIED:"This action requires write access.",
      FINANCE_ACCESS_DENIED:"Finance Control access required."
    };
    const message = messages[safe] || String(error?.publicMessage || "The request could not be verified. Refresh the booking before retrying.").slice(0,400);
    return { responseType:"ALTEA_ERROR", payload:{ok:false,action:"ALTEA_AGENT_WORK",code:safe,message} };
  }
});

export const handleReservationSearch = webMethod(Permissions.SiteMember, async (payload = {}) => {
  try {
    return { responseType:"ALTEA_BOOKINGS_RESULT", payload:await readReservationLedgerCore(payload || {}) };
  } catch (error) {
    const messages = {
      AUTH_REQUIRED:"Sign in to Reservations again.",
      ALTEA_ACCESS_DENIED:"Reservations access required.",
      MODULE_LOAD_ERROR:"Wix could not load the Reservations desk."
    };
    const code = Object.prototype.hasOwnProperty.call(messages,error?.code) ? error.code : "LEDGER_READ_FAILED";
    return { responseType:"ALTEA_ERROR", payload:{ok:false,action:"ALTEA_SEARCH_BOOKINGS",code,
      message:messages[code] || "The booking list could not be retrieved. Retry the connection."} };
  }
});
