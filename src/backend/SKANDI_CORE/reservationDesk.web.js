// SiteMember alone is insufficient. reservationWorkCore also checks the active
// staff session, Reservations permissions and the requested command.
import { webMethod, Permissions } from "@wix/web-methods";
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
