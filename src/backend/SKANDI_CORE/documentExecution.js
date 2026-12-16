// Backend-only evidence helpers. The controlled instance selects the accepted evidence
// IDs via its conditional revision update. A loose ledger entry cannot unlock issuance.
import { createHash } from "crypto";
import { restRequest } from "backend/SKANDI_CORE/supabaseServer";

function ordered(value) {
  if (Array.isArray(value)) return value.map(ordered);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(Object.keys(value).sort().map(k=>[k,ordered(value[k])]));
}
const digest = value => createHash("sha256").update(JSON.stringify(ordered(value))).digest("hex");
const reject = () => { throw new Error("DOCUMENT_EVIDENCE_INVALID"); };
const consent = "I have reviewed the answers shown here. I intend to sign this document electronically using my typed name.";
const pending = doc => !doc.issued_at && !doc.issued_payload && !doc.sent_at && !doc.acknowledged_at && !doc.superseded_by_document_id;

export function executionSettings(settings,input,customer) {
  const next={...settings};
  if (input===undefined) return next;
  if (typeof input?.approval!=="boolean" || typeof input?.signature!=="boolean" ||
      (input.signature && !customer)) throw new Error("DOCUMENT_SIGNER_REQUIRED");
  next.requires_approval=input.approval;
  next.requires_signature=input.signature;
  return next;
}

export function prepareExecution(doc,payload,skId) {
  const execution={approval:doc.requires_approval,signature:doc.requires_signature,preparedBy:skId,revision:doc.version+1};
  return {status:execution.signature?"WAITING_FOR_SIGNATURE":"WAITING_FOR_APPROVAL",live_payload:{...payload,execution}};
}

function fingerprint(doc) {
  const p=doc.live_payload, e=p.execution;
  return digest({id:doc.id,code:doc.document_code,number:doc.document_number,booking:doc.booking_id,
    station:doc.station_code,title:p.definitionName,form:p.form,fields:p.fields,created:p.createdBy,
    prepared:e.preparedBy,revision:e.revision,approval:e.approval,signature:e.signature});
}

function customerCopy(doc) {
  const p=doc.live_payload;
  const {order,properties}=p.form.schema;
  return order.filter(key=>properties[key]?.customerEditable===true && properties[key]?.customerVisible===true &&
    properties[key].internal===false).map(key=>({key,label:properties[key].label,value:p.fields[key]??null}));
}

export function signatureOffer(doc,visible) {
  const e=doc.live_payload?.execution;
  if (!pending(doc) || doc.status!=="WAITING_FOR_SIGNATURE" || !doc.requires_signature ||
      !e?.signature || e.revision!==doc.version || e.signed || !doc.booking_id) return null;
  const p=doc.live_payload;
  const answers=customerCopy(doc);
  if (!answers.length || answers.length!==visible.size || answers.some(a=>!visible.has(a.key))) return null;
  return {consent,digest:digest({id:doc.id,number:doc.document_number,version:doc.version,
    title:doc.live_payload.definitionName,formVersion:doc.live_payload.form.version,
    ...(p.form.schema.layout?.language?{language:p.form.schema.layout.language,style:p.form.schema.layout.style,
      letterhead:p.form.schema.layout.letterhead}:{}),
    instructions:doc.live_payload.form.schema.layout?.sections,header:doc.live_payload.form.schema.layout?.header,answers,consent})};
}

async function record(table,body) {
  const rows=await restRequest({table,method:"POST",prefer:"return=representation",body});
  const row=rows?.[0];
  if (rows?.length!==1 || !row?.id || row.document_id!==body.document_id) reject();
  return row;
}

export async function signRevision(doc,memberId,visible,input) {
  const offer=signatureOffer(doc,visible);
  if (!offer || !memberId || offer.digest!==input.digest) throw new Error("DOCUMENT_CHANGED_RELOAD");
  const name=typeof input.name==="string" ? input.name.trim() : "";
  if (input.consent!==true || name.length>150 || !/\p{L}/u.test(name) || /[\u0000-\u001f\u007f]/.test(name)) {
    throw new Error("DOCUMENT_SIGNATURE_CONSENT_REQUIRED");
  }
  const e=doc.live_payload.execution;
  const at=new Date().toISOString();
  const sig=await record("document_signatures",{document_id:doc.id,signer_type:"BOOKING_MEMBER",
    signer_id:memberId,signer_name:name,signature_method:"TYPED_NAME",signature_data:offer.digest,signed_at:at,
    metadata:{revision:doc.version,content:fingerprint(doc),consent,formVersion:doc.live_payload.form.version}});
  const signed={id:sig.id,at,memberId,name,digest:offer.digest};
  return {status:e.approval?"WAITING_FOR_APPROVAL":"READY",requires_signature:false,
    live_payload:{...doc.live_payload,execution:{...e,signed}}};
}

export function mayDecide(doc,user) {
  const p=doc.live_payload, e=p?.execution;
  return !!(pending(doc) && doc.status==="WAITING_FOR_APPROVAL" && doc.requires_approval===true &&
    doc.requires_signature===false && e?.approval && !e.approved && user.manage && e.preparedBy && p.createdBy &&
    user.skId!==p.createdBy && user.skId!==e.preparedBy);
}

async function evidence(table,id,doc,select) {
  if (!id) reject();
  const rows=await restRequest({table,query:{select:"id,document_id,"+select,id:"eq."+id,document_id:"eq."+doc.id,limit:1}});
  if (rows?.length!==1 || rows[0].id!==id || rows[0].document_id!==doc.id) reject();
  return rows[0];
}

const stage = doc => "ISSUE:"+digest({content:fingerprint(doc),signature:doc.live_payload.execution.signed?.id || null});

export async function verifyExecution(doc,issuing=true) {
  const e=doc.live_payload?.execution;
  if (!e) return;
  if (!e.preparedBy || !Number.isSafeInteger(e.revision) || doc.version!==e.revision+Number(e.signature)+Number(issuing && e.approval)) reject();
  if (e.signature) {
    const s=e.signed;
    const row=await evidence("document_signatures",s?.id,doc,"signature_method,signer_name,signer_id,signer_type,signature_data,metadata,signed_at");
    if (row.metadata?.content!==fingerprint(doc) || row.metadata?.revision!==e.revision || row.metadata?.consent!==consent ||
        row.signer_type!=="BOOKING_MEMBER" || row.signer_id!==s.memberId || row.signer_name!==s.name ||
        row.signature_method!=="TYPED_NAME" || row.signature_data!==s.digest || Date.parse(row.signed_at)!==Date.parse(s.at)) reject();
  }
  if (issuing && e.approval) {
    const a=e.approved;
    const row=await evidence("document_approvals",a?.id,doc,"approver_id,decision,approval_stage,decided_at");
    if (row.decision!=="APPROVED" || row.approval_stage!==stage(doc) || !row.approver_id ||
        row.approver_id!==a.by || row.approver_id===e.preparedBy || row.approver_id===doc.live_payload.createdBy ||
        Date.parse(row.decided_at)!==Date.parse(a.at)) reject();
  }
}

export async function decideRevision(doc,user,approve,comment) {
  if (!mayDecide(doc,user)) throw new Error("DOCUMENT_TRANSITION_DENIED");
  await verifyExecution(doc,false);
  const at=new Date().toISOString();
  const row=await record("document_approvals",{document_id:doc.id,approval_stage:stage(doc),approver_id:user.skId,
    decision:approve?"APPROVED":"REJECTED",comment,decided_at:at});
  if (!approve) return {...reopenRevision(doc),decisionId:row.id};
  const approved={id:row.id,at,by:user.skId};
  return {status:"READY",requires_approval:false,decisionId:row.id,
    live_payload:{...doc.live_payload,execution:{...doc.live_payload.execution,approved}}};
}

export function reopenRevision(doc) {
  const {execution,...live_payload}=doc.live_payload;
  return {status:"DRAFT",live_payload,requires_approval:execution.approval,requires_signature:execution.signature};
}

export async function executionSummary(doc) {
  const e=(doc.issued_payload || doc.live_payload)?.execution;
  const result={};
  if (e?.signed) result.signature={name:e.signed.name,at:e.signed.at,revision:e.revision};
  if (e?.approved) result.approval={by:e.approved.by,at:e.approved.at};
  if (doc.issued_at) {
    const rows=await restRequest({table:"document_delivery_log",query:{
      select:"channel,delivery_status,delivered_at,created_at,destination",document_id:"eq."+doc.id,
      channel:"eq.MEMBER_PORTAL",order:"created_at.desc",limit:20}});
    result.delivery=rows.map(row=>({status:row.delivery_status,at:row.delivered_at||row.created_at,
      version:/^v(\d+):/.exec(row.destination||"")?.[1] || ""}));
  }
  return result;
}

// Prepared means the server produced bytes. Only an authenticated receipt
// matching the byte hash can confirm arrival in the member's browser.
export async function prepareDelivery(doc,memberId,pdf) {
  const row=await record("document_delivery_log",{document_id:doc.id,recipient_type:"BOOKING_MEMBER",
    recipient_id:memberId,channel:"MEMBER_PORTAL",destination:"v"+doc.version+":"+pdf.sha256,
    delivery_status:"PREPARED",delivered_at:null});
  return {deliveryId:row.id,documentId:doc.id,version:doc.version,base64:pdf.base64,fileName:pdf.fileName};
}

export async function confirmDelivery(doc,memberId,input) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(input.deliveryId) ||
      !/^[a-f0-9]{64}$/.test(input.sha256)) reject();
  const rows=await restRequest({table:"document_delivery_log",method:"PATCH",prefer:"return=representation",
    query:{id:"eq."+input.deliveryId,document_id:"eq."+doc.id,recipient_type:"eq.BOOKING_MEMBER",
      recipient_id:"eq."+memberId,channel:"eq.MEMBER_PORTAL",delivery_status:"eq.PREPARED",delivered_at:"is.null",
      destination:"eq.v"+doc.version+":"+input.sha256},
    body:{delivery_status:"BROWSER_RECEIVED",delivered_at:new Date().toISOString()}});
  if (rows?.length!==1 || rows[0].id!==input.deliveryId || !rows[0].delivered_at) reject();
  return {ok:true,documentId:doc.id,version:doc.version,deliveryId:input.deliveryId};
}
