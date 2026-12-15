// Form revisions belong to document_definitions. Instances pin a reviewed
// schema at creation, so new field grants never reinterpret older answers.
import { restRequest } from "backend/SKANDI_CORE/supabaseServer";
import { SkandiError } from "backend/SKANDI_CORE/platformErrors";

const types = new Set(["string", "date", "integer", "number", "boolean", "choice"]);
const schemaKind = "SKANDI_FORM_V1";
const invalid = () => { throw new SkandiError("DOCUMENT_FIELD_CONFIGURATION_INVALID"); };
export function managedForm(schema) {
  return schema?.kind === schemaKind && Array.isArray(schema.order);
}
export function editableDefinition(def) {
  return def.active === true && !["CONTROLLED_PDF","CONTRACT_WORKFLOW"].includes(def.generation_mode) &&
    def.settings?.source !== "DOCUNET_CONTROLLED_PDF" && /^\d{1,6}\.\d{1,6}$/.test(def.template_version) &&
    (managedForm(def.field_schema) || (def.field_schema && !Array.isArray(def.field_schema) && !Object.keys(def.field_schema).length));
}
export function formFields(schema) {
  if (!managedForm(schema)) return [];
  return schema.order.map(key => {
    const field = schema.properties[key];
    return { key, label:field.label, type:field.enum ? "choice" : field.type,
      required:schema.required.includes(key), audience:field.customerEditable ? "customer" : "staff",
      options:field.enum || [], maxLength:field.maxLength };
  });
}
export function buildForm(fields, definition, mappings) {
  if (!Array.isArray(fields) || !fields.length || fields.length > 60) invalid();
  const locked = new Set(mappings.map(m => m.field_name));
  const schema = {kind:schemaKind, order:[], required:[], properties:{}};
  const labels = new Set();
  for (const row of fields) {
    const {key, label, type, audience, required} = row || {};
    if (typeof key !== "string" || !/^form_[a-z0-9_]{1,60}$/.test(key) ||
        locked.has(key) || Object.hasOwn(schema.properties,key) ||
        typeof label !== "string" || !label.trim() || label.length > 120 ||
        labels.has(label.trim().toLowerCase()) || !types.has(type) ||
        !["staff","customer"].includes(audience) || typeof required !== "boolean") invalid();
    const customer = audience === "customer";
    if (customer && definition.customer_instance_access !== "SECURE_MEMBER_OR_ACCESS_CODE") invalid();
    const field = {label:label.trim(), type:type === "choice" ? "string" : type,
      internal:!customer, customerEditable:customer, customerVisible:customer};
    if (type === "string") {
      if (!Number.isInteger(row.maxLength) || row.maxLength < 1 || row.maxLength > 4000) invalid();
      field.maxLength = row.maxLength;
    }
    if (type === "choice") {
      if (!Array.isArray(row.options) || row.options.length < 2 || row.options.length > 40 ||
          row.options.some(v => typeof v !== "string" || !v.trim() || v.length > 100)) invalid();
      field.enum = row.options.map(v => v.trim());
      if (new Set(field.enum.map(v => v.toLowerCase())).size !== field.enum.length) invalid();
    }
    labels.add(label.trim().toLowerCase());
    schema.properties[key] = field;
    schema.order.push(key);
    if (required) schema.required.push(key);
  }
  return schema;
}

export async function activeMappings(code) {
  const rows = await restRequest({table:"document_field_mappings",
    query:{select:"field_name,required", document_code:"eq."+code, active:"eq.true", order:"field_name.asc", limit:1000}});
  if (!Array.isArray(rows) || rows.length >= 1000) invalid();
  return rows;
}

export function validateValue(rule, value) {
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

export function staffAnswers(schema, stored, changes, mappings, complete) {
  if (!managedForm(schema)) throw new SkandiError("DOCUMENT_FORM_REQUIRED");
  if (!changes || typeof changes !== "object" || Array.isArray(changes)) invalid();
  const answers = {...stored};
  const locked = new Set(mappings.map(m => m.field_name));
  for (const [name,value] of Object.entries(changes)) {
    if (!schema.order.includes(name) || locked.has(name) || schema.properties[name]?.internal !== true) {
      throw new SkandiError("DOCUMENT_FIELD_NOT_EDITABLE");
    }
    validateValue(schema.properties[name], value);
    answers[name] = value;
  }
  if (complete) {
    const required = [...schema.required, ...mappings.filter(m => m.required).map(m => m.field_name)];
    for (const name of required) {
      if (!Object.hasOwn(answers,name) || answers[name] == null || String(answers[name]).trim() === "") {
        throw new SkandiError("DOCUMENT_REQUIRED_FIELDS_MISSING");
      }
    }
    for (const key of schema.order) {
      if (Object.hasOwn(answers,key)) validateValue(schema.properties[key], answers[key]);
    }
  }
  return answers;
}

export function pinDefinition(doc, definition) {
  const payload = doc.issued_payload || doc.live_payload;
  if (managedForm(payload?.form?.schema)) return {...definition, field_schema:payload.form.schema, template_version:payload.form.version};
  if (managedForm(definition.field_schema)) return {...definition,field_schema:{},template_version:null};
  return definition;
}
