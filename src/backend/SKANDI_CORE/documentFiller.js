// V12 Document Filler. The database definition grants field access, never the browser.
import { restRequest } from "backend/SKANDI_CORE/supabaseServer";
import {
  ownedCustomerDocument, customerDocumentSummary, assertDocumentRevision,
  updateCurrentDocument, canAcknowledgeDocument, acknowledgeCustomerDocumentCore
} from "backend/SKANDI_CORE/documentControl";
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
    : Object.entries(properties);
  const required = new Set(Array.isArray(schema?.required) ? schema.required : []);
  const mapped = await restRequest({
    table: "document_field_mappings",
    query: { select: "field_name,required", document_code: "eq." + definition.code, active: "eq.true", limit: 1000 }
  });
  if (!Array.isArray(mapped) || mapped.length >= 1000) throw new SkandiError("DOCUMENT_FIELD_CONFIGURATION_INVALID");
  const locked = new Set(mapped.map(row => row.field_name));
  for (const row of mapped) if (row.required === true) required.add(row.field_name);
  const seen = new Set(), visible = new Map(), editable = new Map();
  for (const [name, field] of entries) {
    if (!fieldName(name) || seen.has(name) || !isRecord(field)) throw new SkandiError("DOCUMENT_FIELD_CONFIGURATION_INVALID");
    seen.add(name);
    if (field.required === true) required.add(name);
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

function validateValue(rule, value) {
  const invalid = () => { throw new SkandiError("DOCUMENT_FIELD_VALUE_INVALID"); };
  if (value === null || value === "") return; // A draft may clear a value. Submission checks required fields.
  if (rule.enum && !rule.enum.includes(value)) invalid();
  if (rule.type === "boolean") {
    if (typeof value !== "boolean") invalid();
  } else if (rule.type === "number" || rule.type === "integer") {
    if (!Number.isFinite(value) || (rule.type === "integer" && !Number.isSafeInteger(value)) ||
        value < rule.minimum || value > rule.maximum) invalid();
  } else {
    if (typeof value !== "string" || value.length > Math.min(rule.maxLength ?? 10000, 10000) ||
        value.length < rule.minLength) invalid();
    if ((rule.type === "date" || rule.format === "date") &&
        (!/^\d{4}-\d\d-\d\d$/.test(value) || !Number.isFinite(Date.parse(value)) ||
          new Date(value).toISOString().slice(0, 10) !== value)) invalid();
  }
}

function customerInstance(doc, definition, policy) {
  const issued = ["ISSUED", "SENT", "ACKNOWLEDGED"].includes(doc.status);
  const fields = object((issued ? doc.issued_payload : doc.live_payload)?.fields);
  const exposed = Object.fromEntries(Object.entries(fields).filter(([name, value]) => policy.visible.has(name) && scalar(value)));
  return { ...customerDocumentSummary(doc, definition),
    [issued ? "issued_payload" : "live_payload"]: { fields: exposed } };
}

export async function getDocumentFillerPayloadCore(input = {}) {
  const { doc, definition } = await ownedCustomerDocument(input);
  const policy = await fieldPolicy(definition);
  const schema = Array.isArray(definition.field_schema) ? [...policy.visible.values()] : {
    properties: Object.fromEntries(policy.visible),
    required: [...policy.required].filter(name => policy.visible.has(name))
  };
  return {
    ok: true, instance: customerInstance(doc, definition, policy),
    definition: { code: definition.code, name: definition.name, category: definition.category,
      template_version: definition.template_version, field_schema: schema },
    fieldMappings: [...policy.locked].filter(name => policy.visible.has(name))
      .map(field_name => ({ field_name, required: policy.required.has(field_name) })),
    editable: canEdit(doc) && policy.editable.size > 0,
    canAcknowledge: canAcknowledgeDocument(doc)
  };
}

async function saveFields(input, submit) {
  const { doc, definition } = await ownedCustomerDocument(input);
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
    live_payload: { ...payload, fields: merged }, status: submit ? "READY" : "DRAFT"
  });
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
