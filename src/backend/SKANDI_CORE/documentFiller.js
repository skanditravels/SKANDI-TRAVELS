// V12 Document Filler. The database definition grants field access, never the browser.
import { validateValue, activeMappings, managedForm } from "backend/SKANDI_CORE/documentForms";
import {
  ownedCustomerDocument, customerDocumentSummary, assertDocumentRevision,
  updateCurrentDocument, canAcknowledgeDocument, acknowledgeCustomerDocumentCore
} from "backend/SKANDI_CORE/documentControl";
import { signatureOffer, signRevision, prepareDelivery, confirmDelivery } from "backend/SKANDI_CORE/documentExecution";
import { renderDocumentPdf } from "backend/SKANDI_CORE/documentPdf";
import { SkandiError } from "backend/SKANDI_CORE/platformErrors";

const isRecord = value => value !== null && typeof value === "object" && !Array.isArray(value);
const object = value => isRecord(value) ? value : {};
const scalar = value => typeof value === "string" || typeof value === "boolean" || Number.isFinite(value);
const blank = value => value == null || (typeof value === "string" && !value.trim());
const fieldName = name => typeof name === "string" && /^[a-zA-Z_][a-zA-Z0-9_-]{0,119}$/.test(name) &&
  !["__proto__", "prototype", "constructor"].includes(name);

function canEdit(doc) {
  return ["DRAFT", "REQUIRED", "WAITING_FOR_DATA"].includes(doc.status) &&
    !doc.issued_at && !doc.sent_at && !doc.issued_payload && !doc.acknowledged_at && !doc.superseded_by_document_id;
}

// Existing array definitions and JSON Schema properties share one explicit
// grant. Mapping rows describe system-supplied values, never a customer grant.
async function fieldPolicy(definition) {
  const schema = definition.field_schema;
  const properties = object(schema?.properties);
  const entries = Array.isArray(schema)
    ? schema.map(field => [field?.name || field?.id, field])
    : managedForm(schema) ? schema.order.map(name => [name,properties[name]]) : Object.entries(properties);
  const required = new Set(Array.isArray(schema?.required) ? schema.required : []);
  const mapped = await activeMappings(definition.code);
  const locked = new Set(mapped.map(row => row.field_name));
  for (const row of mapped) if (!managedForm(schema) && row.required === true) required.add(row.field_name);
  const seen = new Set(), visible = new Map(), editable = new Map();
  for (const [name, field] of entries) {
    if (!fieldName(name) || seen.has(name) || !isRecord(field)) throw new SkandiError("DOCUMENT_FIELD_CONFIGURATION_INVALID");
    seen.add(name);
    if (field.required === true) required.add(name);
    if (managedForm(schema) && (field.internal || locked.has(name))) {
      required.delete(name);
      continue;
    }
    if (field.hidden === true || field.internal === true || field.customerVisible === false || field.writeOnly === true) continue;
    const writable = field.customerEditable === true && field.readOnly !== true && field.readonly !== true &&
      field.editable !== false && field.disabled !== true && field.computed !== true &&
      field.systemManaged !== true && !locked.has(name);
    if (!writable && field.customerVisible !== true) continue;
    const type = field.type ?? "string";
    if (!["string", "text", "date", "boolean", "number", "integer"].includes(type)) {
      throw new SkandiError("DOCUMENT_FIELD_CONFIGURATION_INVALID");
    }
    const rule = { name, type, label: typeof field.label === "string" ? field.label.slice(0, 200) : name,
      required: required.has(name), readOnly: !writable, customerEditable: writable };
    if (field.enum !== undefined) {
      if (!Array.isArray(field.enum) || !field.enum.length || !field.enum.every(scalar)) {
        throw new SkandiError("DOCUMENT_FIELD_CONFIGURATION_INVALID");
      }
      rule.enum = field.enum;
    }
    for (const key of ["minLength", "maxLength", "minimum", "maximum"]) {
      if (field[key] !== undefined) {
        if (!Number.isFinite(field[key])) throw new SkandiError("DOCUMENT_FIELD_CONFIGURATION_INVALID");
        rule[key] = field[key];
      }
    }
    if (field.format === "date") rule.format = "date";
    visible.set(name, rule);
    if (writable) editable.set(name, rule);
  }
  if ([...required].some(name => !fieldName(name) || !(seen.has(name) || locked.has(name)))) {
    throw new SkandiError("DOCUMENT_FIELD_CONFIGURATION_INVALID");
  }
  return { visible, editable, required, locked };
}

function customerInstance(doc, definition, policy) {
  const issued = ["ISSUED", "SENT", "ACKNOWLEDGED"].includes(doc.status);
  const fields = object((issued ? doc.issued_payload : doc.live_payload)?.fields);
  const exposed = Object.fromEntries(Object.entries(fields).filter(([name, value]) => policy.visible.has(name) && scalar(value)));
  return { ...customerDocumentSummary(doc, definition),
    [issued ? "issued_payload" : "live_payload"]: { fields: exposed } };
}

// Only the geometry for visible answers may cross the member boundary. In
// particular, never forward the author ID or hidden group labels.
function memberLayout(layout,visible){
  if(!layout?.creator)return {};
  const grid={};
  for(const key of visible.keys()){
    const cell=layout.grid?.[key];
    if(cell)grid[key]={group:cell.group,width:cell.width,box:cell.box,...(cell.afterSection?{afterSection:cell.afterSection}:{})};
  }
  const {completedBy,instructions,returnTo,confidential}=layout.header||{};
  return {layout:{kind:layout.kind,...(layout.profile?{profile:layout.profile}:{}),booking:true,style:layout.style,letterhead:layout.letterhead,language:layout.language,header:{completedBy,instructions,returnTo,confidential},grid}};
}
export async function getDocumentFillerPayloadCore(input = {}) {
  const { doc, definition } = await ownedCustomerDocument(input);
  const policy = await fieldPolicy(definition);
  if (doc.live_payload?.form?.version && doc.live_payload.definitionName) definition.name=doc.live_payload.definitionName;
  const schema = Array.isArray(definition.field_schema) ? [...policy.visible.values()] : {
    properties: Object.fromEntries(policy.visible),
    required: [...policy.required].filter(name => policy.visible.has(name))
  };
  return {
    ok: true, instance: customerInstance(doc, definition, policy),
    definition: { code: definition.code, name: definition.name, category: definition.category,
      ...(definition.field_schema?.layout?.creator ? {instructions:definition.field_schema.layout.sections,...memberLayout(definition.field_schema.layout,policy.visible)} : {}),
      template_version: definition.template_version, field_schema: schema },
    fieldMappings: [...policy.locked].filter(name => policy.visible.has(name))
      .map(field_name => ({ field_name, required: policy.required.has(field_name) })),
    editable: canEdit(doc) && policy.editable.size > 0,
    signature: signatureOffer(doc,policy.visible),
    canDownload: canDownload(doc,policy),
    canAcknowledge: canAcknowledgeDocument(doc)
  };
}

async function saveFields(input, submit) {
  const { doc, definition, memberId } = await ownedCustomerDocument(input);
  if (!canEdit(doc)) throw new SkandiError("DOCUMENT_INSTANCE_NOT_EDITABLE");
  assertDocumentRevision(doc, input);
  if (input.expectedTemplateVersion !== undefined && input.expectedTemplateVersion !== definition.template_version) {
    throw new SkandiError("DOCUMENT_CHANGED_RELOAD");
  }
  const policy = await fieldPolicy(definition);
  if (!policy.editable.size) throw new SkandiError("DOCUMENT_NO_EDITABLE_FIELDS");
  const fields = input.fields;
  if (!isRecord(fields) || Object.keys(fields).length > policy.editable.size) {
    throw new SkandiError("DOCUMENT_FIELD_NOT_EDITABLE");
  }
  const payload = object(doc.live_payload);
  const merged = { ...object(payload.fields) };
  for (const [name, value] of Object.entries(fields)) {
    const rule = policy.editable.get(name);
    if (!rule) throw new SkandiError("DOCUMENT_FIELD_NOT_EDITABLE");
    validateValue(rule, value);
    merged[name] = value;
  }
  if (submit) {
    for (const name of policy.required) {
      if (!Object.hasOwn(merged, name) || blank(merged[name])) throw new SkandiError("DOCUMENT_REQUIRED_FIELDS_MISSING");
    }
    for (const [name, rule] of policy.editable) {
      if (Object.hasOwn(merged, name)) validateValue(rule, merged[name]);
    }
  }
  const updated = await updateCurrentDocument(doc, {
    live_payload: { ...payload, fields: merged },
    status: submit ? (managedForm(definition.field_schema) ? "UNDER_REVIEW" : "READY") : "DRAFT"
  }, { by: memberId, action: submit ? "Customer submitted" : "Customer saved a draft" });
  return { ok: true, instance: customerInstance(updated, definition, policy),
    message: submit ? "Document submitted for review." : "Document draft saved." };
}

export async function saveDocumentFillerDraftCore(input = {}) {
  return saveFields(input, false);
}
export async function submitDocumentFillerCore(input = {}) {
  return saveFields(input, true);
}
export async function acknowledgeDocumentFillerCore(input = {}) {
  return acknowledgeCustomerDocumentCore(input);
}

export async function signDocumentFillerCore(input={}) {
  const {doc,memberId,definition}=await ownedCustomerDocument(input);
  assertDocumentRevision(doc,input);
  const policy=await fieldPolicy(definition);
  const changes=await signRevision(doc,memberId,policy.visible,input);
  const updated=await updateCurrentDocument(doc,changes,{action:"Signed by booking member",by:memberId});
  return {ok:true,documentId:doc.id,version:updated.version,message:"Signature recorded."};
}

function canDownload(doc,policy) {
  return ["ISSUED","SENT","ACKNOWLEDGED"].includes(doc.status) && !!doc.issued_at && managedForm(doc.issued_payload?.form?.schema) &&
    doc.requires_signature===false && doc.requires_approval===false && policy.visible.size>0;
}

export async function downloadDocumentFillerCore(input={}) {
  const {doc,memberId,definition}=await ownedCustomerDocument(input);
  assertDocumentRevision(doc,input);
  const policy=await fieldPolicy(definition);
  if (!canDownload(doc,policy)) throw new Error("DOCUMENT_NOT_ISSUED");
  if (input.action==="RECEIVED") return confirmDelivery(doc,memberId,input);
  if (input.action!=="PREPARE") throw new Error("DOCUMENT_TRANSITION_DENIED");
  const customer=customerInstance(doc,definition,policy);
  const fields=customer.issued_payload.fields;
  const payload=doc.issued_payload;
  const signed=payload.execution?.signed;
  const sections=[...policy.visible].map(([key,rule])=>({
    ...(payload.form?.schema?.layout?{key}:{}),label:rule.label,...(typeof fields[key]==="boolean"?{boolean:fields[key]}:{}), text:fields[key]===true?"Yes":fields[key]===false?"No":String(fields[key]??"—")
  }));
  if (signed) sections.push({label:"Electronically signed",text:signed.name+" · "+signed.at});
  const pdf=await renderDocumentPdf({title:payload.definitionName || definition.name,number:doc.document_number,
    version:payload.form?.version || definition.template_version,date:doc.issued_at,
    classification:"Issued · Customer copy",layout:payload.form?.schema?.layout,sections});
  // Re-read the authorized record after rendering, before releasing the copy.
  const current=await ownedCustomerDocument(input);
  assertDocumentRevision(current.doc,input);
  if (memberId!==current.memberId || !canDownload(current.doc,policy)) throw new Error("DOCUMENT_NOT_ISSUED");
  return prepareDelivery(doc,memberId,pdf);
}
