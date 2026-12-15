import { getTransportComplianceBootstrap, verifyTransportCompliance } from "backend/SKANDI_CORE/documentControl.web";

const HTML_ID="#transportComplianceHtml",CHILD="SKANDI_TRANSPORT_COMPLIANCE_CONTROL",PARENT="SKANDI_WIX_PARENT";
const errors={
  DOCUMENT_CONTROL_ACCESS_REQUIRED:"Your staff account needs Transport Compliance access.",
  COMPLIANCE_CHANGED:"The record changed. Refresh and review the current evidence.",
  COMPLIANCE_INCOMPLETE:"The register could not load all records. Contact Operations.",
  COMPLIANCE_EVIDENCE_REQUIRED:"Review the evidence and provide a reference number.",
  COMPLIANCE_DATE_INVALID:"Check the issue and expiry dates. Only current evidence can be verified.",
  COMPLIANCE_SUBJECT_AND_REQUIREMENT_REQUIRED:"Refresh and choose an available subject and requirement."
};
$w.onReady(()=>{
  const html=$w(HTML_ID);
  html.onMessage(async event=>{
    const m=event.data || {};
    if (m.source!==CHILD) return;
    const send=(type,payload)=>html.postMessage({source:PARENT,type,payload,requestId:m.requestId,timestamp:new Date().toISOString()});
    try {
      switch (m.type) {
        case "TRANSPORT_COMPLIANCE_READY":
        case "TRANSPORT_COMPLIANCE_REFRESH":
          send("TRANSPORT_COMPLIANCE_LOAD",await getTransportComplianceBootstrap());
          break;
        case "TRANSPORT_COMPLIANCE_OPEN":
          send("TRANSPORT_COMPLIANCE_OPEN_RECORD",m.payload || {});
          break;
        case "TRANSPORT_COMPLIANCE_VERIFY":
          send("TRANSPORT_COMPLIANCE_VERIFIED",await verifyTransportCompliance(m.payload || {}));
          break;
      }
    } catch(error) {
      const code=String(error?.code || error?.message || "");
      send("TRANSPORT_COMPLIANCE_ERROR",{message:Object.hasOwn(errors,code)?errors[code]:
        "The request could not be confirmed. Refresh before trying again."});
    }
  });
});
