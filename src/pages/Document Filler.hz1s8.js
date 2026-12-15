// /src/pages/Document Filler.hz1s8.js
// Wix page identity is retained; the product surface is now Document Filler.
// This bridge is V12 canonical and supports the legacy viewer contract plus the forward Document Filler contract.

import wixWindowFrontend from "wix-window-frontend";
import { APP_ROUTES } from "public/siteMap";
import wixLocationFrontend from "wix-location-frontend";
import {
  getDocumentFillerPayload,
  saveDocumentFillerDraft,
  submitDocumentFiller,
  acknowledgeDocumentFiller, signDocumentFiller, downloadDocumentFiller
} from "backend/SKANDI_CORE/documentFiller.web";

const HTML_ID = "#documentViewerHtml";
const PARENT_SOURCE = "SKANDI_WIX_PARENT";
const CHILD_SOURCES = new Set(["SKANDI_DOCUMENT_VIEWER", "SKANDI_DOCUMENT_FILLER"]);

function send(html, type, payload = {}, message = "") {
  html.postMessage({
    source: PARENT_SOURCE,
    type,
    payload,
    ...(message ? { message } : {}),
    timestamp: new Date().toISOString()
  });
}
function contextData() {
  let lightbox = {};
  try { lightbox = wixWindowFrontend.lightbox.getContext() || {}; } catch (_) {}
  const query = wixLocationFrontend.query || {};
  return {
    bookingId: String(lightbox.bookingId || query.bookingId || query.booking || ""),
    documentId: String(lightbox.documentId || query.documentId || query.document || "")
  };
}

$w.onReady(() => {
  const html = $w(HTML_ID);
  let context = contextData();
  let revision = null;
  let sequence = 0;

  function writeContext(request, payload) {
    if (!revision || request.bookingId !== revision.bookingId || request.documentId !== revision.documentId ||
        (payload.expectedVersion !== undefined && payload.expectedVersion !== revision.expectedVersion) ||
        (payload.expectedUpdatedAt !== undefined && payload.expectedUpdatedAt !== revision.expectedUpdatedAt)) {
      throw new Error("DOCUMENT_CHANGED_RELOAD");
    }
    return { ...revision };
  }

  async function load(extra = {}) {
    const cycle = ++sequence;
    revision = null;
    context = { bookingId: extra.bookingId || context.bookingId, documentId: extra.documentId || context.documentId };
    if (!context.bookingId || !context.documentId) {
      send(html, "DOCUMENT_FILLER_ERROR", {
        code: "DOCUMENT_CONTEXT_REQUIRED",
        hasBooking: Boolean(context.bookingId),
        message: context.bookingId
          ? "Choose a form from your travel documents."
          : "Open a trip in My SKANDI and choose a booking form."
      });
      return;
    }
    let result;
    try { result = await getDocumentFillerPayload(context); }
    catch (error) {
      if (cycle === sequence) report(error);
      return;
    }
    if (cycle !== sequence) return;
    if (result?.instance?.id !== context.documentId || !result.instance.updated_at ||
        !Number.isSafeInteger(result.instance.version)) {
      report(new Error("DOCUMENT_CHANGED_RELOAD"));
      return;
    }
    revision = { ...context, expectedVersion: result.instance.version, expectedUpdatedAt: result.instance.updated_at };
    if (result.definition?.template_version != null) revision.expectedTemplateVersion = result.definition.template_version;
    send(html, "DOCUMENT_FILLER_LOAD", result);
    send(html, "DOCUMENT_VIEWER_LOAD", {
      instance: result.instance,
      definition: result.definition,
      fieldMappings: result.fieldMappings,
      editable: result.editable
    });
  }

  function report(error) {
    const code = String(error?.code || error?.message || "");
    const messages = {
      DOCUMENT_CHANGED_RELOAD: "This document changed. Reload it before continuing.",
      DOCUMENT_NOT_FOUND_OR_NOT_ACCESSIBLE: "This document is unavailable for this booking.",
      BOOKING_ACCESS_DENIED: "This document is unavailable for this booking.",
      DOCUMENT_REQUIRED_FIELDS_MISSING: "Complete all required fields before submitting.",
      DOCUMENT_FIELD_NOT_EDITABLE: "One or more fields cannot be edited.",
      DOCUMENT_FIELD_VALUE_INVALID: "Check the format and length of your answers.",
      DOCUMENT_NO_EDITABLE_FIELDS: "This form is currently read-only.",
      DOCUMENT_INSTANCE_NOT_EDITABLE: "This document is no longer open for editing.",
      DOCUMENT_SIGNATURE_CONSENT_REQUIRED: "Type your name and confirm your intent to sign.",
      DOCUMENT_NOT_ISSUED: "This document has no issued PDF available.",
      DOCUMENT_PDF_FONT_UNSUPPORTED: "A character could not be printed accurately. Use the web copy and contact SKANDI.",
      DOCUMENT_EVIDENCE_INVALID: "The receipt could not be verified. Reload the document.",
      DOCUMENT_NOT_ACKNOWLEDGEABLE: "This document is unavailable for acknowledgement."
    };
    send(html, "DOCUMENT_FILLER_ERROR", Object.hasOwn(messages, code) ? { code, message: messages[code] } :
      { code: "DOCUMENT_FILLER_ACTION_FAILED", message: "The document request failed. Reload and try again." });
  }

  html.onMessage(async event => {
    const message = event.data || {};
    if (!CHILD_SOURCES.has(message.source)) return;
    const payload = message.payload || {};
    const cycle = sequence;
    const requestContext = {
      bookingId: payload.bookingId || context.bookingId,
      documentId: payload.documentId || context.documentId
    };

    try {
      switch (message.type) {
        case "DOCUMENT_FILLER_READY":
        case "DOCUMENT_FILLER_LOAD_REQUEST":
        case "DOCUMENT_VIEWER_READY":
          await load(requestContext);
          return;

        case "DOCUMENT_FILLER_SAVE_DRAFT": {
          const result = await saveDocumentFillerDraft({ ...writeContext(requestContext, payload), fields: payload.fields ?? {} });
          if (cycle !== sequence) return;
          if (result?.ok !== true) throw new Error("DOCUMENT_FILLER_ACTION_FAILED");
          send(html, "DOCUMENT_FILLER_SAVE_RESULT", result, result?.message || "Draft saved.");
          await load(requestContext);
          return;
        }

        case "DOCUMENT_FILLER_SUBMIT": {
          const result = await submitDocumentFiller({ ...writeContext(requestContext, payload), fields: payload.fields ?? {} });
          if (cycle !== sequence) return;
          if (result?.ok !== true) throw new Error("DOCUMENT_FILLER_ACTION_FAILED");
          send(html, "DOCUMENT_FILLER_SUBMIT_RESULT", result, result?.message || "Document submitted.");
          await load(requestContext);
          return;
        }

        case "DOCUMENT_FILLER_SIGN": {
          const result=await signDocumentFiller({...writeContext(requestContext,payload),
            name:payload.name,consent:payload.consent===true,digest:payload.digest});
          if (cycle!==sequence) return;
          if (!result?.ok) throw new Error("DOCUMENT_FILLER_ACTION_FAILED");
          send(html,"DOCUMENT_FILLER_SIGN_RESULT",result);
          await load(requestContext);
          return;
        }

        case "DOCUMENT_FILLER_PDF":
        case "DOCUMENT_FILLER_PDF_RECEIVED": {
          const received=message.type==="DOCUMENT_FILLER_PDF_RECEIVED";
          const result=await downloadDocumentFiller({...writeContext(requestContext,payload),
            action:received?"RECEIVED":"PREPARE",deliveryId:payload.deliveryId,sha256:payload.sha256});
          if (cycle!==sequence) return;
          send(html,received?"DOCUMENT_FILLER_PDF_CONFIRMED":"DOCUMENT_FILLER_PDF_RESULT",result);
          return;
        }

        case "DOCUMENT_FILLER_ACKNOWLEDGE":
        case "DOCUMENT_VIEWER_ACKNOWLEDGE": {
          const result = await acknowledgeDocumentFiller(writeContext(requestContext, payload));
          if (cycle !== sequence) return;
          if (result?.ok !== true) throw new Error("DOCUMENT_FILLER_ACTION_FAILED");
          send(html, "DOCUMENT_FILLER_ACKNOWLEDGE_RESULT", result);
          await load(requestContext);
          return;
        }

        case "DOCUMENT_FILLER_BACK":
          if (context.bookingId) {
            wixLocationFrontend.to(APP_ROUTES.customerDocumentCenter+"?bookingId="+encodeURIComponent(context.bookingId));
          } else {
            wixLocationFrontend.to(APP_ROUTES.myTrips);
          }
          return;
        case "DOCUMENT_VIEWER_DOWNLOAD":
        case "DOCUMENT_FILLER_DOWNLOAD":
          send(html, "DOCUMENT_VIEWER_USE_PRINT_PDF", requestContext);
          return;

        default:
          return;
      }
    } catch (error) {
      if (cycle === sequence) report(error);
    }
  });

  load().catch(report);
});
