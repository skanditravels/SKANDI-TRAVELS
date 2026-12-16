// /src/pages/Finance Control.gboi3.js
// SKANDI V12 Corporate Finance Control page bridge.
// HTML embed -> this controller -> backend/SKANDI_CORE/financeControl.web.js -> financeControl.js -> canonical Supabase transport.

import wixLocationFrontend from "wix-location-frontend";
import { authentication } from "wix-members-frontend";
import { SITE_MAP, isSafeInternalRoute } from "public/siteMap";
import {
  getFinanceControlBootstrap, getFinanceInvoicePreview,
  saveFinanceExpenseReport,
  saveFinanceInvoice,
  saveFinanceRecord,
  saveFinancePurchaseRequest,
  getFinanceControlDiagnostics
} from "backend/SKANDI_CORE/financeControl.web";

const EMBED_ID = "#corporateFinanceEmbed";
const PARENT_SOURCE = "SKANDI_WIX_PARENT";
const CHILD_SOURCES = new Set([
  "SKANDI_CORPORATE_FINANCE_CONTROL",
  "SKANDI_CORPORATE_FINANCE",
  "SKANDI_FINANCE_CONTROL"
]);

function send(embed, type, payload = {}, message = "") {
  embed.postMessage({
    source: PARENT_SOURCE,
    type,
    payload,
    ...(message ? { message } : {}),
    timestamp: new Date().toISOString()
  });
}
function errMessage(error) {
  return String(error?.message || error || "Corporate Finance action failed.").slice(0, 1000);
}
const OWNER_KEYS=new Set(["documentControl","policyControl","docunetAdmin","inventoryControl","payroll","successFactors","alteaReservations","storeControl","uniformControl"]);
let bootstrapInFlight=null;
async function sendBootstrap(embed, payload = {}) {
  if(!bootstrapInFlight) bootstrapInFlight=Promise.resolve().then(()=>getFinanceControlBootstrap({})).finally(()=>{bootstrapInFlight=null;});
  const result=await bootstrapInFlight;
  send(embed,"CORPORATE_FINANCE_BOOTSTRAP",result);
}
function invoiceResultType(payload = {}) {
  const status = String(payload?.header?.postingStatus || payload?.header?.status || "").toUpperCase();
  return status === "POSTED" ? "INVOICE_ISSUE_RESULT" : "INVOICE_DRAFT_RESULT";
}

$w.onReady(() => {
  const embed = $w(EMBED_ID);

  embed.onMessage(async event => {
    const message = event.data || {};
    if (!CHILD_SOURCES.has(message.source)) return;
    const payload = message.payload || {};

    try {
      switch (message.type) {
        case "CORPORATE_FINANCE_READY":
        case "CORPORATE_FINANCE_REFRESH":
          await sendBootstrap(embed, payload);
          return;

        case "FINANCE_SAVE_EXPENSE_REPORT": {
          const result = await saveFinanceExpenseReport(payload);
          send(embed, "FINANCE_ACTION_RESULT", result, result?.message || "Expense report saved.");
          await sendBootstrap(embed, {});
          return;
        }

        case "FINANCE_SAVE_PURCHASE_REQUEST": {
          const result = await saveFinancePurchaseRequest(payload);
          send(embed, "FINANCE_ACTION_RESULT", result, result?.message || "Purchase request saved.");
          await sendBootstrap(embed, {});
          return;
        }

        case "FINANCE_INVOICE_PREVIEW": {
          send(embed,"FINANCE_INVOICE_FILE",await getFinanceInvoicePreview({id:payload.id,updatedAt:payload.updatedAt}));
          return;
        }
        case "FINANCE_SAVE_INVOICE": {
          const result = await saveFinanceInvoice(payload);
          send(embed, invoiceResultType(payload), result, result?.message || "Invoice saved.");
          await sendBootstrap(embed, {});
          return;
        }

        case "FINANCE_SAVE_RECORD": {
          const result = await saveFinanceRecord(payload);
          send(embed, "FINANCE_SAVE_RESULT", result, result?.message || "Finance record saved.");
          await sendBootstrap(embed, {});
          return;
        }

        case "FINANCE_DIAGNOSTICS_REQUEST":
          send(embed, "FINANCE_DIAGNOSTICS_RESULT", await getFinanceControlDiagnostics());
          return;

        case "FINANCE_EXPORT_REPORT":
          send(embed, "FINANCE_EXPORT_REQUEST", {
            ...payload,
            message: "Export is generated inside the Finance Control embed from the currently loaded canonical dataset."
          });
          return;

        case "INTERNAL_LOGOUT":
        case "CORPORATE_FINANCE_LOGOUT":
          await authentication.logout();
          wixLocationFrontend.to("/");
          return;

        case "CORPORATE_FINANCE_OPEN_OWNER":
          if (OWNER_KEYS.has(payload.owner) && SITE_MAP[payload.owner]) {
            const id=payload.owner==="documentControl" && /^[a-f0-9-]{36}$/i.test(payload.documentId||"") ? payload.documentId : "";
            wixLocationFrontend.to(SITE_MAP[payload.owner]+(id?"?documentId="+encodeURIComponent(id):""));
          }
          return;

        case "CORPORATE_FINANCE_OPEN_PATH":
        case "CORPORATE_FINANCE_NAVIGATE":
          if (isSafeInternalRoute(payload.path)) wixLocationFrontend.to(payload.path);
          return;

        default:
          return;
      }
    } catch (error) {
      const body = {
        code: String(error?.code || "CORPORATE_FINANCE_ACTION_FAILED"),
        message: errMessage(error)
      };
      const type = String(message.type || "").includes("INVOICE") ? "INVOICE_ERROR" : "CORPORATE_FINANCE_ERROR";
      send(embed, type, body, body.message);
    }
  });
});
