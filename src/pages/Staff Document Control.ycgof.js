import wixLocationFrontend from "wix-location-frontend";
import {
  getDocumentControlBootstrap, listDocumentControlData, issueControlledDocument, createControlledDocument,
  downloadControlledDocument, getDocumentControlRecord, saveDocumentDefinition, changeControlledDocument
} from "backend/SKANDI_CORE/documentControl.web";

const HTML_ID = "#documentControlHtml", CHILD = "SKANDI_DOCUMENT_CONTROL", PARENT = "SKANDI_WIX_PARENT";
const errors = {
  DOCUMENT_CONTROL_ACCESS_REQUIRED:"You do not have permission for this action.",
  DOCUMENT_STATION_REQUIRED:"Your staff profile needs an assigned station and staff ID.",
  DOCUMENT_NOT_FOUND:"This record is unavailable at your station.",
  DOCUMENT_CHANGED_RELOAD:"This record changed. Reopen it before continuing.",
  DOCUMENT_VERSION_CONFLICT:"The saved revision differs from this copy. Contact Document Control.",
  DOCUMENT_TRANSITION_DENIED:"This action is unavailable for the current status. Reopen the document.",
  DOCUMENT_DEFINITION_NOT_FOUND:"Choose an active definition.",
  DOCUMENT_FORM_LOCKED:"This definition is managed outside the field editor.",
  DOCUMENT_FIELD_CONFIGURATION_INVALID:"Check for duplicate labels, invalid lengths or missing choices.",
  DOCUMENT_FIELD_NOT_EDITABLE:"One of these fields is locked. Reopen this document.",
  DOCUMENT_FIELD_VALUE_INVALID:"Check the format and length of each answer.",
  DOCUMENT_REQUIRED_FIELDS_MISSING:"Complete the required answers and check any missing source data.",
  DOCUMENT_BOOKING_REQUIRED:"Enter an existing, unambiguous booking cart ID.",
  DOCUMENT_REASON_REQUIRED:"Enter a reason of up to 400 characters.",
  DOCUMENT_PDF_FONT_UNSUPPORTED:"A character cannot be rendered accurately. Use the web copy.",
  DOCUMENT_NOT_ISSUED:"There is no current issued PDF for this document.",
  DOCUMENT_EVIDENCE_INVALID:"The sign-off record could not be verified. Return the document for review.",
  DOCUMENT_SIGNER_REQUIRED:"A signature requires an editable customer field on a booking document.",
  DOCUMENT_SIGNATURE_REQUIRED:"A signature is still required.",
  DOCUMENT_APPROVAL_REQUIRED:"Approval is still required.",
  DOCUMENT_NOT_READY:"This document cannot be issued in its current state.",
  INVALID_IDENTIFIER:"Check the document code and booking reference."
};

$w.onReady(() => {
  const html = $w(HTML_ID);
  html.onMessage(async event => {
    const m = event.data || {};
    if (m.source !== CHILD) return;
    const request = m.payload || {};
    const send = (type,payload) => html.postMessage({source:PARENT,type,payload,
      requestId:m.requestId,timestamp:new Date().toISOString()});
    try {
      switch (m.type) {
        case "DOCUMENT_CONTROL_READY":
          send("DOCUMENT_CONTROL_BOOTSTRAP",{...await getDocumentControlBootstrap(),
            openDocumentId:String(wixLocationFrontend.query?.documentId || "").slice(0,80),
            templateCode:String(wixLocationFrontend.query?.templateCode||""),
            templateVersion:String(wixLocationFrontend.query?.templateVersion||""),
            collection:String(wixLocationFrontend.query?.collection||"")});
          break;
        case "DOCUMENT_CONTROL_TAB":
        case "DOCUMENT_CONTROL_REFRESH":
          send("DOCUMENT_CONTROL_DATA",await listDocumentControlData({tab:request.tab || "instances"}));
          break;
        case "DOCUMENT_CONTROL_VIEW":
          send("DOCUMENT_CONTROL_OPEN_VIEWER",await getDocumentControlRecord(request));
          break;
        case "DOCUMENT_CONTROL_CREATE":
          send("DOCUMENT_CONTROL_CREATED",await createControlledDocument(request));
          break;
        case "DOCUMENT_CONTROL_SAVE_DEFINITION":
          send("DOCUMENT_CONTROL_SAVED",await saveDocumentDefinition(request));
          break;
        case "DOCUMENT_CONTROL_CHANGE":
          send("DOCUMENT_CONTROL_SAVED",await changeControlledDocument(request));
          break;
        case "DOCUMENT_CONTROL_PDF":
          send("DOCUMENT_CONTROL_PDF_RESULT",await downloadControlledDocument(request));
          break;
        case "DOCUMENT_CONTROL_ISSUE":
          send("DOCUMENT_CONTROL_SAVED",await issueControlledDocument(request));
          break;
        default: return;
      }
      // Receivers cached before the rollout expect a complete refresh on write.
      if (!m.requestId && ["DOCUMENT_CONTROL_CREATE","DOCUMENT_CONTROL_ISSUE"].includes(m.type)) {
        send("DOCUMENT_CONTROL_BOOTSTRAP",await getDocumentControlBootstrap());
      }
    } catch (error) {
      const code = String(error?.code || error?.message || "");
      send("DOCUMENT_CONTROL_ERROR",{message:Object.hasOwn(errors,code) ? errors[code] :
        "The action could not be confirmed. Refresh the register before retrying."});
    }
  });
});
