// /src/backend/SKANDI_CORE/documentControl.js
// V12 canonical document-instance, customer-document and transport-compliance core.

import { getCurrentCustomerMemberCore } from "backend/SKANDI_CORE/customerSession";
import { restRequest } from "backend/SKANDI_CORE/supabaseServer";
import { requireStaffPortalSessionCore } from "backend/SKANDI_CORE/staffAuth";

const clean=(v,n=500)=>String(v??"").trim().slice(0,n);
const arr=v=>Array.isArray(v)?v:[];
const first=v=>Array.isArray(v)&&v.length?v[0]:null;
const lower=v=>clean(v,300).toLowerCase();
const uuid=v=>/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(v||""));
function tokens(s={}){const p=s.profile||{};return new Set([...arr(s.permissionKeys),...arr(s.permissions),...arr(s.allowedApps),...arr(s.permissionGroups),...arr(s.apps),...arr(p.permissionKeys),...arr(p.allowedApps),...arr(p.permissionGroups)].map(x=>lower(typeof x==="string"?x:(x?.id||x?.key||x?.permission))).filter(Boolean))}
async function staff(write=false){const s=await requireStaffPortalSessionCore();if(!write)return s;const k=tokens(s);if(!(s.isSystemAdmin===true||s.canManage===true||k.has("*")||k.has("all")||k.has("document-control")||k.has("documents")||k.has("documents.manage")))throw new Error("DOCUMENT_CONTROL_ACCESS_REQUIRED");return s}
async function transportStaff(){const s=await requireStaffPortalSessionCore(),k=tokens(s);if(!(s.isSystemAdmin===true||k.has("*")||k.has("all")||k.has("transport-compliance")||k.has("transport-compliance.manage")))throw new Error("DOCUMENT_CONTROL_ACCESS_REQUIRED");return s}
function actor(s={}){const p=s.profile||{},a=s.staff||{};return{skId:clean(s.skId||a.skId||p.skId||p.sk_id,40).toUpperCase(),station:clean(s.station||a.station||p.station||"GLOBAL",40).toUpperCase(),name:clean(s.displayName||a.displayName||a.name||p.displayName||p.name||"Staff",180)}}
async function rows(table,order="updated_at.desc",limit=1000){return restRequest({table,query:{select:"*",order,limit}})}
export async function getDocumentControlBootstrapCore(){const s=await staff(true);const [definitions,instances,rules,events,compliance]=await Promise.all([rows("document_definitions","code.asc",2000),rows("document_instances"),rows("document_rules","priority.asc",1000),rows("document_events","occurred_at.desc",1000),rows("compliance_records","verified_at.desc",1000)]);return{definitions,instances,rules,events,compliance,agent:actor(s).skId,station:actor(s).station}}
export async function listDocumentControlDataCore({tab="instances"}={}){await staff(true);const map={instances:["document_instances","updated_at.desc"],definitions:["document_definitions","code.asc"],rules:["document_rules","priority.asc"],events:["document_events","occurred_at.desc"],compliance:["compliance_records","verified_at.desc"]};const def=map[tab]||map.instances;return{tab,rows:await rows(def[0],def[1],2000)}}
export async function createControlledDocumentCore(input={}){const s=await staff(true),a=actor(s),code=clean(input.documentCode||input.code,40).toUpperCase(),definition=first(await restRequest({table:"document_definitions",query:{select:"*",code:`eq.${code}`,active:"eq.true",limit:1}}));if(!definition)throw new Error("DOCUMENT_DEFINITION_NOT_FOUND");const now=new Date().toISOString(),number=`${code}-${new Date().toISOString().slice(0,10).replace(/-/g,"")}-${Math.random().toString(36).slice(2,8).toUpperCase()}`;const payload={...(definition.settings||{}),createdBy:a.skId,definitionName:definition.name,fields:{}};const result=await restRequest({table:"document_instances",method:"POST",body:{document_number:number,document_code:code,booking_id:clean(input.bookingId,160)||null,traveler_id:clean(input.travelerId,160)||null,service_id:clean(input.serviceId,160)||null,supplier_id:clean(input.supplierId,160)||null,driver_id:clean(input.driverId,160)||null,vehicle_id:clean(input.vehicleId,160)||null,contract_id:clean(input.contractId,160)||null,incident_id:clean(input.incidentId,160)||null,station_code:clean(input.station||a.station,40)||null,status:"DRAFT",version:1,live_payload:payload,source_event_ids:[],requires_signature:Boolean(definition.settings?.requires_signature),requires_approval:Boolean(definition.settings?.requires_approval),generated_at:now,created_at:now,updated_at:now}});return{ok:true,document:first(result)}}

function identifier(value, max = 180) {
  if (typeof value !== "string" || value.length > max || !/^[a-zA-Z0-9_-]+$/.test(value)) {
    throw new Error("INVALID_IDENTIFIER");
  }
  return value;
}

// Match the member-first policy used by My SKANDI. A contact address or a
// verified login belonging to another member never overrides an assigned cart.
async function ownedBookingKeys(bookingId) {
  const member = await getCurrentCustomerMemberCore();
  const memberId = clean(member?._id || member?.id, 180);
  if (!memberId) throw new Error("CUSTOMER_SIGN_IN_REQUIRED");
  const key = identifier(bookingId);
  const clauses = ["cart_id.eq." + key];
  if (uuid(key)) clauses.push("id.eq." + key);
  const rows = await restRequest({
    table: "booking_carts",
    query: { select: "id,cart_id,member_id,email", or: "(" + clauses.join(",") + ")", limit: 2 }
  });
  if (!Array.isArray(rows) || rows.length !== 1) throw new Error("BOOKING_ACCESS_DENIED");
  const cart = rows[0];
  const owner = clean(cart.member_id, 180);
  const email = member.loginEmailVerified === true && lower(member.loginEmail);
  if (owner ? owner !== memberId : !email || email !== lower(cart.email)) {
    throw new Error("BOOKING_ACCESS_DENIED");
  }
  const keys = [...new Set([cart.id, cart.cart_id].filter(Boolean).map(value => identifier(value)))];
  if (!keys.includes(key)) throw new Error("BOOKING_ACCESS_DENIED");
  // The internal id and the cart reference share a text column on instances.
  // Refuse ambiguous aliases, including collisions on the unrequested key.
  const alias = keys.find(value => value !== key);
  if (alias) {
    const other = ["cart_id.eq." + alias];
    if (uuid(alias)) other.push("id.eq." + alias);
    const conflicts = await restRequest({
      table: "booking_carts",
      query: { select: "id", id: "neq." + cart.id, or: "(" + other.join(",") + ")", limit: 1 }
    });
    if (!Array.isArray(conflicts) || conflicts.length) throw new Error("BOOKING_ACCESS_DENIED");
  }
  return keys;
}

const customerStates = new Set([
  "DRAFT", "REQUIRED", "WAITING_FOR_DATA", "WAITING_FOR_SIGNATURE",
  "WAITING_FOR_APPROVAL", "UNDER_REVIEW", "READY", "ISSUED", "SENT", "ACKNOWLEDGED"
]);
const customerColumns = "id,document_code,document_number,booking_id,status,version,updated_at,issued_at,sent_at,acknowledged_at,superseded_by_document_id";
const definitionColumns = "code,name,category,active,customer_instance_access";

function customerVisible(doc, definition, keys) {
  return Boolean(doc && definition && definition.code === doc.document_code &&
    definition.active === true && definition.customer_instance_access === "SECURE_MEMBER_OR_ACCESS_CODE" &&
    keys.includes(doc.booking_id) && !doc.superseded_by_document_id && customerStates.has(doc.status));
}

export function customerDocumentSummary(doc, definition) {
  return {
    id: doc.id, document_code: doc.document_code, document_number: doc.document_number,
    definition_name: definition.name || doc.document_code, category: definition.category || "",
    status: doc.status, version: doc.version, updated_at: doc.updated_at,
    issued_at: doc.issued_at, sent_at: doc.sent_at, acknowledged_at: doc.acknowledged_at
  };
}

export async function listMyBookingDocumentsCore({ bookingId } = {}) {
  const keys = await ownedBookingKeys(bookingId);
  const documents = await restRequest({
    table: "document_instances",
    query: { select: customerColumns, booking_id: "in.(" + keys.join(",") + ")",
      superseded_by_document_id: "is.null", order: "updated_at.desc", limit: 500 }
  });
  const codes = [...new Set(documents.map(doc => doc.document_code).filter(code => /^[a-zA-Z0-9_-]{1,80}$/.test(code)))];
  const definitions = codes.length ? await restRequest({
    table: "document_definitions",
    query: { select: definitionColumns, code: "in.(" + codes.join(",") + ")", active: "eq.true",
      customer_instance_access: "eq.SECURE_MEMBER_OR_ACCESS_CODE", limit: 500 }
  }) : [];
  const byCode = new Map(definitions.map(def => [def.code, def]));
  return { documents: documents.filter(doc => customerVisible(doc, byCode.get(doc.document_code), keys))
    .map(doc => customerDocumentSummary(doc, byCode.get(doc.document_code))) };
}

// Server-only. The web methods return projections, never this internal pair.
export async function ownedCustomerDocument({ bookingId, documentId } = {}) {
  if (typeof documentId !== "string" || !uuid(documentId)) throw new Error("DOCUMENT_NOT_FOUND_OR_NOT_ACCESSIBLE");
  const keys = await ownedBookingKeys(bookingId);
  const doc = first(await restRequest({
    table: "document_instances",
    query: { select: customerColumns + ",live_payload,issued_payload,requires_approval,requires_signature",
      id: "eq." + documentId, booking_id: "in.(" + keys.join(",") + ")", superseded_by_document_id: "is.null", limit: 1 }
  }));
  if (!doc || doc.id !== documentId || !keys.includes(doc.booking_id)) throw new Error("DOCUMENT_NOT_FOUND_OR_NOT_ACCESSIBLE");
  const definition = first(await restRequest({
    table: "document_definitions",
    query: { select: definitionColumns + ",field_schema,template_version", code: "eq." + identifier(doc.document_code, 80),
      active: "eq.true", customer_instance_access: "eq.SECURE_MEMBER_OR_ACCESS_CODE", limit: 1 }
  }));
  if (!customerVisible(doc, definition, keys)) throw new Error("DOCUMENT_NOT_FOUND_OR_NOT_ACCESSIBLE");
  return { doc, definition };
}

// Check what the customer saw, then repeat the database predicates on the
// update. A concurrent edit, reassignment, issue or replacement writes no row.
export function assertDocumentRevision(doc, input) {
  if (!Number.isSafeInteger(input.expectedVersion) || input.expectedVersion !== doc.version ||
      !input.expectedUpdatedAt || input.expectedUpdatedAt !== doc.updated_at) {
    throw new Error("DOCUMENT_CHANGED_RELOAD");
  }
}

export async function updateCurrentDocument(doc, changes) {
  if (!Number.isSafeInteger(doc.version) || doc.version < 1 || !Number.isFinite(Date.parse(doc.updated_at)) ||
      doc.superseded_by_document_id || doc.acknowledged_at) throw new Error("DOCUMENT_CHANGED_RELOAD");
  const match = value => value == null ? "is.null" : "eq." + value;
  const updatedAt = new Date(Math.max(Date.now(), Date.parse(doc.updated_at) + 1)).toISOString();
  const updated = await restRequest({
    table: "document_instances", method: "PATCH", prefer: "return=representation",
    query: {
      id: match(doc.id), booking_id: match(doc.booking_id), document_code: match(doc.document_code),
      status: match(doc.status), version: match(doc.version), updated_at: match(doc.updated_at),
      issued_at: match(doc.issued_at), sent_at: match(doc.sent_at), acknowledged_at: "is.null",
      requires_signature: match(doc.requires_signature), requires_approval: match(doc.requires_approval),
      superseded_by_document_id: "is.null"
    },
    body: { ...changes, updated_at: updatedAt }
  });
  if (!Array.isArray(updated) || updated.length !== 1 || updated[0]?.id !== doc.id) {
    throw new Error("DOCUMENT_CHANGED_RELOAD");
  }
  return updated[0];
}

export function canAcknowledgeDocument(doc) {
  return ["ISSUED", "SENT"].includes(doc.status) && Boolean(doc.issued_at && doc.issued_payload) &&
    !doc.superseded_by_document_id && !doc.acknowledged_at &&
    doc.requires_signature === false && doc.requires_approval === false;
}

export async function acknowledgeCustomerDocumentCore(input = {}) {
  const { doc } = await ownedCustomerDocument(input);
  if (!canAcknowledgeDocument(doc)) {
    throw new Error("DOCUMENT_NOT_ACKNOWLEDGEABLE");
  }
  assertDocumentRevision(doc, input);
  const result = await updateCurrentDocument(doc, { status: "ACKNOWLEDGED", acknowledged_at: new Date().toISOString() });
  return { ok: true, documentId: result.id, acknowledgedAt: result.acknowledged_at, version: result.version };
}

export async function issueControlledDocumentCore({ documentId } = {}) {
  const session = await staff(true);
  if (typeof documentId !== "string" || !uuid(documentId)) throw new Error("DOCUMENT_NOT_FOUND");
  const doc = first(await restRequest({ table: "document_instances", query: { select: "*", id: "eq." + documentId, limit: 1 } }));
  if (!doc) throw new Error("DOCUMENT_NOT_FOUND");
  if (doc.status !== "READY" || doc.issued_at || doc.issued_payload || doc.sent_at || !doc.live_payload) {
    throw new Error("DOCUMENT_NOT_READY");
  }
  if (doc.requires_signature !== false) throw new Error("DOCUMENT_SIGNATURE_REQUIRED");
  if (doc.requires_approval !== false) throw new Error("DOCUMENT_APPROVAL_REQUIRED");
  const document = await updateCurrentDocument(doc, {
    status: "ISSUED", issued_payload: doc.live_payload, issued_at: new Date().toISOString()
  });
  return { ok: true, document, issuedBy: actor(session).skId };
}

function subjectTypes(app={}){const raw=arr(app.subjectTypes||app.subject_types);return raw.map(x=>clean(x,40).toUpperCase()).filter(Boolean)}
export async function getTransportComplianceBootstrapCore(){await transportStaff();const [requirements,records]=await Promise.all([restRequest({table:"compliance_requirements",query:{select:"*",active:"eq.true",order:"requirement_code.asc",limit:1000}}),restRequest({table:"compliance_records",query:{select:"*",limit:2000}})]);const subjects=new Map();for(const r of records){const key=`${r.subject_type}:${r.subject_id}`;if(!subjects.has(key))subjects.set(key,{type:r.subject_type,id:r.subject_id,name:clean(r.metadata?.subject_name||r.metadata?.name||r.subject_id,180),station:clean(r.metadata?.station||"",40),dispatchBlocked:false})}const req=requirements.map(q=>({code:q.requirement_code,name:q.name,authority:q.authority,jurisdiction:q.jurisdiction,evidenceType:q.evidence_type,renewalPeriodDays:q.renewal_period_days,sourceUrl:q.source_url,notes:q.notes,subjectTypes:subjectTypes(q.applicability||{})}));for(const sub of subjects.values()){const applicable=req.filter(q=>!q.subjectTypes.length||q.subjectTypes.includes(String(sub.type).toUpperCase()));sub.dispatchBlocked=applicable.some(q=>!records.some(r=>r.subject_type===sub.type&&r.subject_id===sub.id&&r.requirement_code===q.code&&["VALID","VERIFIED"].includes(String(r.status).toUpperCase())&&(!r.expires_at||Date.parse(`${r.expires_at}T23:59:59Z`)>=Date.now())))}return{subjects:[...subjects.values()],records,requirements:req}}
export async function verifyTransportComplianceCore(input={}){const s=await transportStaff(),a=actor(s),subject=input.subject||{},code=clean(input.requirementCode,80).toUpperCase();if(!subject.type||!subject.id||!code)throw new Error("COMPLIANCE_SUBJECT_AND_REQUIREMENT_REQUIRED");const req=first(await restRequest({table:"compliance_requirements",query:{select:"*",requirement_code:`eq.${code}`,active:"eq.true",limit:1}}));if(!req)throw new Error("COMPLIANCE_REQUIREMENT_NOT_FOUND");const existing=first(await restRequest({table:"compliance_records",query:{select:"*",subject_type:`eq.${clean(subject.type,40)}`,subject_id:`eq.${clean(subject.id,160)}`,requirement_code:`eq.${code}`,limit:1}}));const now=new Date().toISOString(),body={requirement_code:code,subject_type:clean(subject.type,40),subject_id:clean(subject.id,160),status:"VERIFIED",reference_number:clean(input.referenceNumber,160)||existing?.reference_number||null,issued_at:clean(input.issuedAt,10)||existing?.issued_at||null,expires_at:clean(input.expiresAt,10)||existing?.expires_at||null,verified_at:now,verified_by:a.skId||a.name,evidence_document_id:uuid(input.evidenceDocumentId)?input.evidenceDocumentId:(existing?.evidence_document_id||null),metadata:{...(existing?.metadata||{}),subject_name:clean(subject.name||existing?.metadata?.subject_name||subject.id,180),station:clean(subject.station||existing?.metadata?.station||"",40)}};const out=existing?await restRequest({table:"compliance_records",method:"PATCH",query:{id:`eq.${existing.id}`},body}):await restRequest({table:"compliance_records",method:"POST",body});return{ok:true,record:first(out)}}
