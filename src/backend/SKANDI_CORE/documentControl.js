import { loadBookingRows, expandBookingTables } from "backend/SKANDI_CORE/documentBookingTables";
import { templateAvailable, localizedSchema, bookingLanguage, documentFacts, resolveBookingSections, bookingProjection } from "backend/SKANDI_CORE/documentEditions";
// /src/backend/SKANDI_CORE/documentControl.js
// V12 canonical document-instance, customer-document and transport-compliance core.

import { getCurrentCustomerMemberCore } from "backend/SKANDI_CORE/customerSession";
import { restRequest } from "backend/SKANDI_CORE/supabaseServer";
import { requireStaffPortalSessionCore } from "backend/SKANDI_CORE/staffAuth";

import { renderDocumentPdf } from "backend/SKANDI_CORE/documentPdf";
import { executionSettings, prepareExecution, mayDecide, decideRevision, reopenRevision, verifyExecution, executionSummary } from "backend/SKANDI_CORE/documentExecution";
import { activeMappings, buildForm, editableDefinition, formFields, managedForm, pinDefinition, staffAnswers } from "backend/SKANDI_CORE/documentForms";

const clean=(v,n=500)=>String(v??"").trim().slice(0,n);
const arr=v=>Array.isArray(v)?v:[];
const first=v=>Array.isArray(v)&&v.length?v[0]:null;
const lower=v=>clean(v,300).toLowerCase();
const uuid=v=>/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(v||""));
function tokens(s={}){const p=s.profile||{};return new Set([...arr(s.permissionKeys),...arr(s.permissions),...arr(s.allowedApps),...arr(s.permissionGroups),...arr(s.apps),...arr(p.permissionKeys),...arr(p.allowedApps),...arr(p.permissionGroups)].map(x=>lower(typeof x==="string"?x:(x?.id||x?.key||x?.permission))).filter(Boolean))}
async function staff(write=false){const s=await requireStaffPortalSessionCore();if(!write)return s;const k=tokens(s);if(!(s.isSystemAdmin===true||s.canManage===true||k.has("*")||k.has("all")||k.has("document-control")||k.has("documents")||k.has("documents.manage")))throw new Error("DOCUMENT_CONTROL_ACCESS_REQUIRED");return s}
async function transportStaff(){const s=await requireStaffPortalSessionCore(),k=tokens(s);if(!(s.isSystemAdmin===true||k.has("*")||k.has("all")||k.has("transport-compliance")||k.has("transport-compliance.manage")))throw new Error("DOCUMENT_CONTROL_ACCESS_REQUIRED");return s}
function actor(s={}){const p=s.profile||{},a=s.staff||{};return{skId:clean(s.skId||a.skId||p.skId||p.sk_id,40).toUpperCase(),station:clean(s.station||a.station||p.station||"GLOBAL",40).toUpperCase(),name:clean(s.displayName||a.displayName||a.name||p.displayName||p.name||"Staff",180)}}
// Project the register explicitly. A list response must never include form
// answers, revision contents, event payloads or arbitrary definition settings.
const instanceColumns = "id,document_number,document_code,booking_id,service_id,station_code,status,version,updated_at,issued_at,sent_at,acknowledged_at,requires_signature,requires_approval,superseded_by_document_id";
const catalogColumns = "id,code,name,category,generation_mode,owner,template_version,customer_instance_access,active,updated_at";
const tabs = {
  instances:["document_instances", instanceColumns, "updated_at.desc"],
  definitions:["document_definitions", catalogColumns + ",field_schema,settings->>source", "code.asc"],
  rules:["document_rules","id,rule_key,event_type,document_code,mode,scope,priority,auto_issue,auto_send,active","priority.asc"],
  events:["document_events","id,event_type,station_code,booking_id,service_id,processing_status,occurred_at","occurred_at.desc"],
  compliance:["compliance_records","id,requirement_code,subject_type,subject_id,status,expires_at,verified_by,verified_at","verified_at.desc"]
};
const project = (row,columns) => Object.fromEntries(columns.split(",").map(key => [key, row[key]]));
const currentTime = previous => new Date(Math.max(Date.now(),Date.parse(previous)+1)).toISOString();
function catalogItem(row) {
  const l=row.field_schema?.layout;
  const collection=l?.creator&&(l.kind==="REPORT"?"reports":l.kind==="AGREEMENT"?"agreements":"");
  return {...project(row,catalogColumns),...(collection?{collection}:{}),...(l?.release&&!templateAvailable(l)?{active:false}:{}),...(l?.language?{languages:[l.language,...Object.keys(l.translations||{})]}:{}),booking_required:row.field_schema?.layout?.booking===true || formFields(row.field_schema).some(f=>f.audience==="customer"),
    ...(row.field_schema?.layout?.creator && (Object.values(row.field_schema.properties).some(f=>f.bookingSource)||row.field_schema.layout.sections?.some(s=>s.when||s.repeat)) ? {requires_booking_facts:true} : {}),
    configurable:!row.field_schema?.layout?.creator && editableDefinition(row) && row.source !== "DOCUNET_CONTROLLED_PDF",
    field_count:managedForm(row.field_schema) ? row.field_schema.order.length : null};
}
async function documentStaff() {
  return documentActor(await staff(true));
}
function documentActor(s) {
  const keys = new Set([...arr(s.permissionKeys),...arr(s.profile?.permissionKeys)].map(lower));
  const manage = s.isSystemAdmin === true || keys.has("*") || keys.has("all") || keys.has("documents.manage");
  const {skId} = actor(s);
  const station = clean(s.station || s.staff?.station || s.profile?.station || s.profile?.baseCode,80).toUpperCase();
  const valid = /^[A-Z0-9_-]{1,40}$/.test(station);
  if (!skId || (!manage && (!valid || station === "GLOBAL"))) throw new Error("DOCUMENT_STATION_REQUIRED");
  return {skId,manage,station:valid ? station : "GLOBAL"};
}
function stationFilter(user) {
  return user.manage ? {} : {station_code:"eq."+user.station};
}
async function registerRows(user,tab) {
  if (!Object.hasOwn(tabs,tab)) throw new Error("INVALID_IDENTIFIER");
  const [table,select,order] = tabs[tab];
  const local = tab === "instances" || tab === "events";
  const filters = local ? stationFilter(user) : {};
  if (tab === "compliance" && !user.manage) filters["metadata->>station"] = "eq."+user.station;
  const rows = await restRequest({table,query:{select,order,...filters,limit:1000}});
  if (tab === "definitions") return rows.map(catalogItem);
  return rows.filter(r => !local || user.manage || r.station_code === user.station).map(r => project(r,select));
}
export async function getDocumentControlBootstrapCore() {
  const user = await documentStaff();
  const groups = await Promise.all(Object.keys(tabs).map(async tab => [tab,await registerRows(user,tab)]));
  return {...Object.fromEntries(groups), agent:user.skId, station:user.station, canConfigure:user.manage};
}
export async function listDocumentControlDataCore({tab="instances"}={}) {
  return {tab,rows:await registerRows(await documentStaff(),tab)};
}
async function readDefinition(code) {
  identifier(code,80);
  const row = first(await restRequest({table:"document_definitions",query:{
    select:catalogColumns+",field_schema,settings",code:"eq."+code,limit:1
  }}));
  if (!row || row.code !== code) throw new Error("DOCUMENT_DEFINITION_NOT_FOUND");
  return row;
}
async function readInstance(user,id) {
  if (typeof id !== "string" || !uuid(id)) throw new Error("DOCUMENT_NOT_FOUND");
  const row = first(await restRequest({table:"document_instances",query:{
    select:instanceColumns+",live_payload,issued_payload",id:"eq."+id,...stationFilter(user),limit:1
  }}));
  if (row?.id !== id || (!user.manage && row.station_code !== user.station)) throw new Error("DOCUMENT_NOT_FOUND");
  return row;
}
function reason(input) {
  if (typeof input.reason !== "string" || !input.reason.trim() || input.reason.length > 400) {
    throw new Error("DOCUMENT_REASON_REQUIRED");
  }
  return input.reason.trim();
}
function definitionView(def,mappings,user) {
  const definition = catalogItem(def);
  return {kind:"definition",definition,
    requirements:{signature:def.settings?.requires_signature===true,approval:def.settings?.requires_approval===true},canConfigure:user.manage && definition.configurable,
    mappings:mappings.map(m=>project(m,"field_name,required")),fields:formFields(def.field_schema),
    history:arr(def.settings?.formRevisions).map(r=>({
      version:r.version, at:r.at, by:r.by, reason:r.reason, fields:formFields(r.schema)
    })).reverse()};
}
export async function saveDocumentDefinitionCore(input={}) {
  return writeDefinition(input);
}

// Only the server-side creator can attach a document layout. The ordinary field
// editor cannot erase grouped fields or downgrade a booking value to user input.
// Only the internal creator can provide a freshly resolved scheduled actor.
// All public web methods still resolve the current staff session.
export async function publishCreatorDefinitionCore(input,layout,scheduledActor) {
  return writeDefinition(input,layout,scheduledActor);
}
async function writeDefinition(input,layout,scheduledActor) {
  const user = scheduledActor ? documentActor(scheduledActor) : await documentStaff();
  if (!user.manage) throw new Error("DOCUMENT_CONTROL_ACCESS_REQUIRED");
  const create=layout && input.newCode===true;
  const def=create ? {code:input.code,name:input.title,active:true,template_version:"1.0",
    customer_instance_access:layout.booking?"SECURE_MEMBER_OR_ACCESS_CODE":"NONE",settings:{},field_schema:{}}
    : await readDefinition(input.code);
  if (!layout && def.field_schema?.layout?.creator) throw new Error("DOCUMENT_FORM_LOCKED");
  if (!editableDefinition(def)) throw new Error("DOCUMENT_FORM_LOCKED");
  if (!create && (input.expectedTemplateVersion !== def.template_version || input.expectedUpdatedAt !== def.updated_at)) {
    throw new Error("DOCUMENT_CHANGED_RELOAD");
  }
  const mappings = await activeMappings(def.code);
  const schema = buildForm(input.fields,def,mappings);
  if (layout) {
    if (layout.booking !== (def.customer_instance_access==="SECURE_MEMBER_OR_ACCESS_CODE")) throw new Error("DOCUMENT_FORM_LOCKED");
    schema.layout=layout;
    for (const field of input.fields) {
      if (field.source) Object.assign(schema.properties[field.key],{
        bookingSource:field.source,internal:false,customerVisible:true,customerEditable:false,readOnly:true
      });
    }
  }
  const settings=executionSettings(def.settings,input.requirements,formFields(schema).some(f=>f.audience==="customer"));
  if (create) {
    const rows=await restRequest({table:"document_definitions",method:"POST",prefer:"return=representation",body:{
      code:def.code,name:def.name,category:input.category,owner:input.owner,document_type:layout.kind,
      generation_mode:layout.booking?"AUTO_PREFILL":"AUTO_PREFILL_STAFF",render_profile:"form",
      field_schema:schema,settings:{...settings,source:"DOCUMENT_CREATOR",createdBy:user.skId},template_version:"1.0",
      public_template_access:"HIDDEN",customer_instance_access:def.customer_instance_access,active:true,
      allow_blank_fill:false,allow_blank_download:false,allow_self_start:false,docunet_available:false,
      docunet_admin_available:false,reservations_available:false,departure_control_available:false
    }});
    if(rows?.length!==1||!rows[0].id||rows[0].code!==def.code||!rows[0].active||
      rows[0].field_schema?.layout?.creator!==layout.creator)throw new Error("CREATOR_UNCONFIRMED");
    return {ok:true,definition:catalogItem(rows[0])};
  }
  const [major,minor] = def.template_version.split(".");
  if (Number(minor) >= 999999 || (def.settings?.formRevisions != null && !Array.isArray(def.settings?.formRevisions))) {
    throw new Error("DOCUMENT_FORM_LOCKED");
  }
  // Archive the old schema in the same conditional row update. Changing a
  // definition never migrates existing answers or rewrites an issued copy.
  const at = currentTime(def.updated_at);
  const previous = {version:def.template_version,schema:def.field_schema,approval:def.settings?.requires_approval===true,signature:def.settings?.requires_signature===true,at,by:user.skId,reason:reason(input)};
  const revisions = [...arr(def.settings?.formRevisions),previous];
  const result = await restRequest({table:"document_definitions",method:"PATCH",prefer:"return=representation",
    query:{id:"eq."+def.id,code:"eq."+def.code,active:"eq.true",updated_at:"eq."+def.updated_at,
      template_version:"eq."+def.template_version,customer_instance_access:"eq."+def.customer_instance_access},
    body:{field_schema:schema,settings:{...settings,formRevisions:revisions},
      template_version:major+"."+(Number(minor)+1),updated_at:at}});
  if (result?.length !== 1 || result[0]?.id !== def.id || (layout && (result[0].field_schema?.layout?.creator!==layout.creator || result[0].template_version===def.template_version))) throw new Error("DOCUMENT_CHANGED_RELOAD");
  return {ok:true,definition:catalogItem(result[0])};
}
async function bookingReference(value,withFacts=false,projection="") {
  if (!value) return null;
  const key = identifier(value,160);
  const clauses = ["cart_id.eq."+key];
  if (uuid(key)) clauses.push("id.eq."+key);
  const select=withFacts?["id,cart_id,status,total,currency,created_at,updated_at,payload->>language,payload->>documentLanguage",
    "payload->>customerLanguage,payload->>locale,searchLanguage:payload->search->>language",projection].filter(Boolean).join(","):"id,cart_id";
  const matches = await restRequest({table:"booking_carts",query:{select,or:"("+clauses.join(",")+")",limit:2}});
  if (matches?.length !== 1 || ![matches[0].id,matches[0].cart_id].includes(key)) throw new Error("DOCUMENT_BOOKING_REQUIRED");
  return withFacts?matches[0]:key;
}
export async function createControlledDocumentCore(input={}) {
  const user = await documentStaff();
  const code = identifier(input.documentCode || input.code,80).toUpperCase();
  const def = await readDefinition(code);
  if (!def.active) throw new Error("DOCUMENT_DEFINITION_NOT_FOUND");
  if (def.field_schema?.layout?.release&&!templateAvailable(def.field_schema.layout)) throw new Error("DOCUMENT_RELEASE_CLOSED");
  if (input.expectedTemplateVersion != null && input.expectedTemplateVersion !== def.template_version) {
    throw new Error("DOCUMENT_CHANGED_RELOAD");
  }
  const now = new Date().toISOString();
  const number = code+"-"+now.slice(0,10).replace(/-/g,"")+"-"+Math.random().toString(36).slice(2,8).toUpperCase();
  const layout=def.field_schema?.layout;
  // The cart has no station binding. Only a document manager can copy its facts.
  const copyFacts=layout?.creator && (Object.values(def.field_schema.properties).some(f=>f.bookingSource)||layout.sections?.some(s=>s.when||s.repeat));
  if(copyFacts && !user.manage) throw new Error("DOCUMENT_CONTROL_ACCESS_REQUIRED");
  const includeLocale=!!(layout?.booking&&layout.language);
  const linked=await bookingReference(input.bookingId,!!copyFacts||includeLocale,copyFacts?bookingProjection(def.field_schema):"");
  const booking=copyFacts||includeLocale ? linked?.cart_id || linked?.id : linked;
  if ((layout?.booking || formFields(def.field_schema).some(f=>f.audience==="customer")) &&
      (!booking || def.customer_instance_access !== "SECURE_MEMBER_OR_ACCESS_CODE")) throw new Error("DOCUMENT_BOOKING_REQUIRED");
  const payload = {createdBy:user.skId,definitionName:def.name,fields:{},lastChange:{by:user.skId,action:"Created"}};
  if (layout?.creator) {
    if(layout.language){
      const lang=includeLocale?bookingLanguage({payload:{...linked,...linked?.payload}})||linked?.searchLanguage:input.language;
      def.field_schema=localizedSchema(def.field_schema,lang);
      payload.documentLanguage=def.field_schema.layout.language;
    }
    payload.definitionName=def.field_schema.layout.title;
    if(copyFacts) {
      const facts=documentFacts({...linked,booking_reference:booking});
      const resolved=resolveBookingSections(def.field_schema.layout,facts);
      def.field_schema.layout=resolved.sections?.some(s=>s.repeat)
        ?expandBookingTables(resolved,await loadBookingRows(resolved,restRequest,{cart:linked})):resolved;
      for(const key of def.field_schema.order){
        const field=def.field_schema.properties[key];
        if(!field.bookingSource)continue;
        if(!Object.hasOwn(facts,field.bookingSource))throw new Error("DOCUMENT_FORM_LOCKED");
        const value=facts[field.bookingSource];
        if(value!=null&&value!=="")payload.fields[key]=String(value);
        else if(def.field_schema.required.includes(key))throw new Error("DOCUMENT_REQUIRED_FIELDS_MISSING");
      }
    }
  }
  if (managedForm(def.field_schema)) payload.form = {schema:def.field_schema,version:def.template_version};
  const links = {};
  for (const key of ["traveler","service","supplier","driver","vehicle","contract","incident"]) {
    links[key+"_id"] = clean(input[key+"Id"],160) || null;
  }
  const result = await restRequest({table:"document_instances",method:"POST",prefer:"return=representation",
    body:{document_number:number,document_code:code,booking_id:booking,...links,station_code:user.station,
      status:"DRAFT",version:1,live_payload:payload,source_event_ids:[],
      requires_signature:Boolean(def.settings?.requires_signature),requires_approval:Boolean(def.settings?.requires_approval),
      generated_at:now,created_at:now,updated_at:now}});
  if (result?.length !== 1 || !result[0]?.id) throw new Error("DOCUMENT_CREATE_FAILED");
  return {ok:true,document:project(result[0],instanceColumns)};
}

function allowedActions(doc,user,def) {
  if (doc.superseded_by_document_id || !def) return [];
  const manager = user.manage;
  if (["REVOKED","CANCELLED"].includes(doc.status)) return manager ? ["ARCHIVE"] : [];
  if (["ISSUED","SENT","ACKNOWLEDGED"].includes(doc.status)) return manager ? ["REVOKE"] : [];
  if (doc.issued_at || doc.issued_payload || doc.sent_at || doc.acknowledged_at || !doc.live_payload) return [];
  const actions = [];
  const fields = formFields(doc.live_payload.form?.schema);
  const draft = ["DRAFT","REQUIRED","WAITING_FOR_DATA"].includes(doc.status);
  const review = doc.status === "UNDER_REVIEW";
  if (def.active && fields.length && (draft || review)) {
    if (fields.some(f=>f.audience==="staff")) actions.push("SAVE");
    if (draft && !fields.some(f=>f.audience==="customer")) actions.push("REVIEW");
    if (review) actions.push("READY");
  }
  if (def.active && mayDecide(doc,user)) actions.push("APPROVE","REJECT");
  const waiting=["WAITING_FOR_APPROVAL","WAITING_FOR_SIGNATURE"].includes(doc.status) && !!doc.live_payload.execution;
  if (review || doc.status === "READY" || waiting) actions.push("RETURN");
  if (def.active && doc.status === "READY" && doc.requires_approval === false && doc.requires_signature === false) {
    actions.unshift("ISSUE");
  }
  if (draft || review || doc.status === "READY" || waiting) actions.push("CANCEL");
  return actions;
}
function snapshot(doc) {
  return project(doc,"document_code,status,version,updated_at,live_payload,issued_payload,issued_at,sent_at,acknowledged_at,requires_signature,requires_approval,booking_id,station_code");
}
function revision(doc,version) {
  const last = doc.live_payload?.lastChange || {};
  return {version,at:doc.updated_at,status:doc.status,by:last.by || doc.live_payload?.createdBy,
    action:last.action || "Recorded",reason:last.reason,template:doc.live_payload?.form?.version};
}
async function instanceView(doc,def,user) {
  const [mappings,versions] = await Promise.all([
    activeMappings(doc.document_code),
    restRequest({table:"document_versions",query:{select:"version,payload",document_id:"eq."+doc.id,
      version:"lt."+doc.version,order:"version.desc",limit:50}})
  ]);
  const payload = doc.issued_payload || doc.live_payload;
  const fields = formFields(payload?.form?.schema).map(field=>{
    const value = payload.fields?.[field.key];
    return {...field,locked:!!payload.form.schema.properties[field.key].bookingSource || mappings.some(m=>m.field_name===field.key),
      value:["number","string","boolean"].includes(typeof value) ? value : null};
  });
  const history = versions.filter(v => v.version < doc.version && v.payload?.document_code === doc.document_code)
    .map(v => revision(v.payload,v.version));
  return {kind:"instance",document:project(doc,instanceColumns),name:payload?.definitionName || def.name,
    template:payload?.form?.version,layout:payload?.form?.schema?.layout,fields,actions:allowedActions(doc,user,def),
    missingMappings:mappings.filter(m=>m.required && !String(payload?.fields?.[m.field_name] ?? "").trim()).map(m=>m.field_name),
    canDownload:staffPdfAvailable(doc),execution:await executionSummary(doc),history:[revision(doc,doc.version),...history]};
}
function staffPdfAvailable(doc) {
  return ["ISSUED","SENT","ACKNOWLEDGED"].includes(doc.status) && !!doc.issued_at &&
    !doc.superseded_by_document_id && doc.requires_signature===false && doc.requires_approval===false &&
    managedForm(doc.issued_payload?.form?.schema);
}
export async function downloadControlledDocumentCore(input={}) {
  const user=await documentStaff();
  const doc=await readInstance(user,input.documentId);
  assertDocumentRevision(doc,input);
  if (!staffPdfAvailable(doc)) throw new Error("DOCUMENT_NOT_ISSUED");
  const payload=doc.issued_payload;
  const sections=formFields(payload.form.schema).map(f=>{
    const value=payload.fields?.[f.key];
    return {...(payload.form.schema.layout?{key:f.key}:{}),label:f.label,...(typeof value==="boolean"?{boolean:value}:{}),text:value===true?"Yes":value===false?"No":String(value??"—")};
  });
  const {signed,approved}=payload.execution||{};
  if (signed) sections.push({label:"Booking member signature",text:signed.name+" · "+signed.at});
  if (approved) sections.push({label:"Approved by",text:approved.by+" · "+approved.at});
  const file=await renderDocumentPdf({title:payload.definitionName,number:doc.document_number,
    version:payload.form.version,date:doc.issued_at,classification:"Issued · Internal staff copy",layout:payload.form.schema.layout,sections});
  assertDocumentRevision(await readInstance(user,doc.id),input);
  return {documentId:doc.id,version:doc.version,fileName:"internal-"+file.fileName,base64:file.base64};
}
export async function getDocumentControlRecordCore(input={}) {
  const user = await documentStaff();
  if (input.code) {
    const def = await readDefinition(input.code);
    if (input.templateVersion!==undefined&&(!def.field_schema?.layout?.creator||!catalogItem(def).active||
        def.template_version!==input.templateVersion)) throw Error("DOCUMENT_CHANGED_RELOAD");
    return definitionView(def,await activeMappings(def.code),user);
  }
  const doc = await readInstance(user,input.documentId);
  return instanceView(doc,await readDefinition(doc.document_code),user);
}
const transitions = {
  REVIEW:"UNDER_REVIEW", READY:"READY", RETURN:"DRAFT", CANCEL:"CANCELLED", REVOKE:"REVOKED", ARCHIVE:"ARCHIVED"
};
export async function changeControlledDocumentCore(input={}) {
  const user = await documentStaff();
  const doc = await readInstance(user,input.documentId);
  assertDocumentRevision(doc,input);
  const def = await readDefinition(doc.document_code);
  const action = input.action;
  if (action === "ISSUE" || !allowedActions(doc,user,def).includes(action)) throw new Error("DOCUMENT_TRANSITION_DENIED");
  const changes = {status:transitions[action] || doc.status};
  const audit = {by:user.skId,action};
  if (["SAVE","REVIEW","READY"].includes(action)) {
    const payload = doc.live_payload;
    const fields = staffAnswers(payload.form.schema,payload.fields,input.fields ?? {},
      await activeMappings(doc.document_code),action !== "SAVE");
    changes.live_payload = {...payload,fields};
    if (action==="READY" && (doc.requires_signature || doc.requires_approval)) {
      Object.assign(changes,prepareExecution(doc,changes.live_payload,user.skId));
    }
  } else if (action==="APPROVE" || action==="REJECT") {
    audit.reason=reason(input);
    const {decisionId,...next}=await decideRevision(doc,user,action==="APPROVE",audit.reason);
    audit.decisionId=decisionId;
    Object.assign(changes,next);
  } else if (action==="RETURN" && doc.live_payload.execution) {
    audit.reason=reason(input);
    Object.assign(changes,reopenRevision(doc));
  } else {
    audit.reason = reason(input);
  }
  const updated = await updateCurrentDocument(doc,changes,audit);
  return {ok:true,document:project(updated,instanceColumns)};
}

// Archive the existing revision first. A retry may reuse an identical archive
// but must never replace a different snapshot under the same version number.
function canonical(value) {
  if (Array.isArray(value)) return "["+value.map(canonical).join(",")+"]";
  if (!value || typeof value !== "object") return JSON.stringify(value);
  return "{"+Object.keys(value).filter(k=>value[k]!==undefined).sort().map(k=>JSON.stringify(k)+":"+canonical(value[k])).join(",")+"}";
}
async function preserveVersion(doc) {
  const payload = snapshot(doc), entry = revision(doc,doc.version);
  const inserted = await restRequest({table:"document_versions",method:"POST",
    query:{on_conflict:"document_id,version"},prefer:"resolution=ignore-duplicates,return=representation",
    body:{document_id:doc.id,version:doc.version,payload,created_by:entry.by || null,reason:entry.reason || entry.action}});
  if (inserted?.length === 1 && inserted[0]?.document_id === doc.id && inserted[0]?.version === doc.version) return;
  const saved = first(await restRequest({table:"document_versions",query:{select:"payload",document_id:"eq."+doc.id,
    version:"eq."+doc.version,limit:1}}));
  if (canonical(saved?.payload) !== canonical(payload)) throw new Error("DOCUMENT_VERSION_CONFLICT");
}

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
  return {keys,memberId};
}

const customerStates = new Set([
  "DRAFT", "REQUIRED", "WAITING_FOR_DATA", "WAITING_FOR_SIGNATURE",
  "WAITING_FOR_APPROVAL", "UNDER_REVIEW", "READY", "ISSUED", "SENT", "ACKNOWLEDGED"
]);
const customerColumns = "id,document_code,document_number,booking_id,status,version,updated_at,issued_at,sent_at,acknowledged_at,superseded_by_document_id";
const definitionColumns = "code,name,category,active,customer_instance_access";

function customerVisible(doc, definition, keys) {
  const kind=definition?.creator_kind || definition?.field_schema?.layout?.kind;
  if (["CONFIRMATION","INVOICE"].includes(kind) && !["ISSUED","SENT","ACKNOWLEDGED"].includes(doc.status)) return false;
  return Boolean(doc && definition && definition.code === doc.document_code &&
    definition.active === true && definition.customer_instance_access === "SECURE_MEMBER_OR_ACCESS_CODE" &&
    keys.includes(doc.booking_id) && !doc.superseded_by_document_id && customerStates.has(doc.status));
}

export function customerDocumentSummary(doc, definition) {
  return {
    id: doc.id, document_code: doc.document_code, document_number: doc.document_number,
    definition_name: doc.issued_name || doc.assigned_name || definition.name || doc.document_code, category: definition.category || "",
    status: doc.status, version: doc.version, updated_at: doc.updated_at,
    issued_at: doc.issued_at, sent_at: doc.sent_at, acknowledged_at: doc.acknowledged_at
  };
}

export async function listMyBookingDocumentsCore({ bookingId } = {}) {
  const {keys} = await ownedBookingKeys(bookingId);
  const documents = await restRequest({
    table: "document_instances",
    query: { select: customerColumns+",issued_name:issued_payload->>definitionName,assigned_name:live_payload->>definitionName", booking_id: "in.(" + keys.join(",") + ")",
      superseded_by_document_id: "is.null", order: "updated_at.desc", limit: 500 }
  });
  const codes = [...new Set(documents.map(doc => doc.document_code).filter(code => /^[a-zA-Z0-9_-]{1,80}$/.test(code)))];
  const definitions = codes.length ? await restRequest({
    table: "document_definitions",
    query: { select: definitionColumns + ",creator_kind:field_schema->layout->>kind", code: "in.(" + codes.join(",") + ")", active: "eq.true",
      customer_instance_access: "eq.SECURE_MEMBER_OR_ACCESS_CODE", limit: 500 }
  }) : [];
  const byCode = new Map(definitions.map(def => [def.code, def]));
  return { documents: documents.filter(doc => customerVisible(doc, byCode.get(doc.document_code), keys))
    .map(doc => customerDocumentSummary(doc, byCode.get(doc.document_code))) };
}

// Server-only. The web methods return projections, never this internal pair.
export async function ownedCustomerDocument({ bookingId, documentId } = {}) {
  if (typeof documentId !== "string" || !uuid(documentId)) throw new Error("DOCUMENT_NOT_FOUND_OR_NOT_ACCESSIBLE");
  const {keys,memberId} = await ownedBookingKeys(bookingId);
  const doc = first(await restRequest({
    table: "document_instances",
    query: { select: customerColumns + ",station_code,live_payload,issued_payload,requires_approval,requires_signature",
      id: "eq." + documentId, booking_id: "in.(" + keys.join(",") + ")", superseded_by_document_id: "is.null", limit: 1 }
  }));
  if (!doc || doc.id !== documentId || !keys.includes(doc.booking_id)) throw new Error("DOCUMENT_NOT_FOUND_OR_NOT_ACCESSIBLE");
  const definition = first(await restRequest({
    table: "document_definitions",
    query: { select: definitionColumns + ",field_schema,template_version", code: "eq." + identifier(doc.document_code, 80),
      active: "eq.true", customer_instance_access: "eq.SECURE_MEMBER_OR_ACCESS_CODE", limit: 1 }
  }));
  if (!customerVisible(doc, definition, keys)) throw new Error("DOCUMENT_NOT_FOUND_OR_NOT_ACCESSIBLE");
  return { doc, definition:pinDefinition(doc,definition), memberId };
}

// Check what the customer saw, then repeat the database predicates on the
// update. A concurrent edit, reassignment, issue or replacement writes no row.
export function assertDocumentRevision(doc, input) {
  if (!Number.isSafeInteger(input.expectedVersion) || input.expectedVersion !== doc.version ||
      !input.expectedUpdatedAt || input.expectedUpdatedAt !== doc.updated_at) {
    throw new Error("DOCUMENT_CHANGED_RELOAD");
  }
}

export async function updateCurrentDocument(doc, changes, audit) {
  if (!Number.isSafeInteger(doc.version) || doc.version < 1 || !Number.isFinite(Date.parse(doc.updated_at)) ||
      doc.superseded_by_document_id || (doc.acknowledged_at && !["REVOKE","ARCHIVE"].includes(audit.action))) throw new Error("DOCUMENT_CHANGED_RELOAD");
  const match = value => value == null ? "is.null" : "eq." + value;
  await preserveVersion(doc);
  const updatedAt = currentTime(doc.updated_at);
  const live_payload = {...(changes.live_payload || doc.live_payload),lastChange:audit};
  const updated = await restRequest({
    table: "document_instances", method: "PATCH", prefer: "return=representation",
    query: {
      id: match(doc.id), booking_id: match(doc.booking_id), document_code: match(doc.document_code),
      station_code: match(doc.station_code), status: match(doc.status), version: match(doc.version), updated_at: match(doc.updated_at),
      issued_at: match(doc.issued_at), sent_at: match(doc.sent_at), acknowledged_at: match(doc.acknowledged_at),
      requires_signature: match(doc.requires_signature), requires_approval: match(doc.requires_approval),
      superseded_by_document_id: "is.null"
    },
    body: { ...changes, live_payload, version:doc.version+1, updated_at:updatedAt }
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
  const { doc, memberId } = await ownedCustomerDocument(input);
  if (!canAcknowledgeDocument(doc)) {
    throw new Error("DOCUMENT_NOT_ACKNOWLEDGEABLE");
  }
  assertDocumentRevision(doc, input);
  const result = await updateCurrentDocument(doc, { status: "ACKNOWLEDGED", acknowledged_at: new Date().toISOString() },
    {by:memberId,action:"Acknowledged"});
  return { ok: true, documentId: result.id, acknowledgedAt: result.acknowledged_at, version:doc.version, currentVersion:result.version };
}

export async function issueControlledDocumentCore(input = {}) {
  const user = await documentStaff();
  const doc = await readInstance(user,input.documentId);
  assertDocumentRevision(doc,input);
  if (doc.requires_signature !== false) throw new Error("DOCUMENT_SIGNATURE_REQUIRED");
  if (doc.requires_approval !== false) throw new Error("DOCUMENT_APPROVAL_REQUIRED");
  const def = await readDefinition(doc.document_code);
  if (!allowedActions(doc,user,def).includes("ISSUE")) throw new Error("DOCUMENT_NOT_READY");
  if (managedForm(doc.live_payload.form?.schema)) {
    staffAnswers(doc.live_payload.form.schema, doc.live_payload.fields, {}, await activeMappings(doc.document_code), true);
  }
  await verifyExecution(doc);
  const audit = {by:user.skId,action:"Issued"};
  const issued=JSON.parse(JSON.stringify({...doc.live_payload,lastChange:audit}));
  const updated = await updateCurrentDocument(doc, {
    status:"ISSUED", issued_payload:issued, issued_at:new Date().toISOString()
  },audit);
  return {ok:true,document:project(updated,instanceColumns),issuedBy:user.skId};
}

// OPS owns subjects. Compliance owns the evidence attached to each subject.
// Unclassified requirements need human applicability review, never clearance.
function requirementView(row) {
  const app=row.applicability || {};
  const types=arr(app.subjectTypes || app.subject_types).map(t=>clean(t,40).toUpperCase()).filter(Boolean);
  return {code:row.requirement_code,name:row.name,authority:row.authority,jurisdiction:row.jurisdiction,
    evidenceType:row.evidence_type,renewalPeriodDays:row.renewal_period_days,sourceUrl:row.source_url,
    notes:row.notes,subjectTypes:types};
}
function applies(req,subject) {
  return !req.subjectTypes.length || req.subjectTypes.includes(subject.type) || req.subjectTypes.includes("ALL");
}
function evidenceStatus(rec,today) {
  if (!rec) return "MISSING";
  if (rec.issued_at && rec.issued_at>today) return "NOT_YET_VALID";
  if (rec.expires_at && rec.expires_at<today) return "EXPIRED";
  if (!["VALID","VERIFIED"].includes(rec.status)) return rec.status || "NOT_VERIFIED";
  if (!clean(rec.reference_number) && !rec.evidence_document_id) return "NOT_VERIFIED";
  return rec.status;
}
async function complianceRows(table,select,order,filters={}) {
  const rows=await restRequest({table,query:{select,order,...filters,limit:1000}});
  if (!Array.isArray(rows) || rows.length>=1000) throw new Error("COMPLIANCE_INCOMPLETE");
  return rows;
}
const evidenceColumns="id,requirement_code,subject_type,subject_id,status,reference_number,issued_at,expires_at,verified_at,verified_by,evidence_document_id";
const subjectKey=(type,id)=>type+":"+id;
async function complianceRegister() {
  const [rules,stored,fleet,staffRows]=await Promise.all([
    complianceRows("compliance_requirements","requirement_code,name,authority,jurisdiction,applicability,evidence_type,renewal_period_days,source_url,notes","requirement_code.asc",{active:"eq.true"}),
    complianceRows("compliance_records",evidenceColumns+",metadata","id.asc"),
    complianceRows("ops_transport_vehicles","id,display_name,registration,base_code,supplier_entity_id","id.asc",{status:"neq.RETIRED"}),
    complianceRows("ops_transport_staff","employee_id,role,status","employee_id.asc",{role:"eq.DRIVER",status:"in.(SCHEDULED,CONFIRMED)"})
  ]);
  const requirements=rules.map(requirementView);
  const subjects=new Map();
  function add(type,id,name,station) {
    if (!type || !id) return;
    const key=subjectKey(type,id);
    if (!subjects.has(key)) subjects.set(key,{type,id,name:name||id,station:station||""});
  }
  for (const row of fleet) add("VEHICLE",row.id,row.display_name || row.registration,row.base_code);
  for (const row of staffRows) add("DRIVER",row.employee_id,row.employee_id);
  const suppliers=[...new Set(fleet.map(v=>v.supplier_entity_id).filter(uuid))];
  for (let i=0;i<suppliers.length;i+=50) {
    const rows=await complianceRows("inventory_master_entities","id,name","id.asc",
      {entity_type:"eq.SUPPLIER",active:"eq.true",id:"in.("+suppliers.slice(i,i+50).join(",")+")"});
    for (const row of rows) add("COMPANY",row.id,row.name);
  }
  const today=new Date().toISOString().slice(0,10), index=new Map();
  const records=stored.map(row=>{
    add(row.subject_type,row.subject_id,row.metadata?.subject_name || row.metadata?.name,row.metadata?.station);
    const key=subjectKey(row.subject_type,row.subject_id);
    if (!index.has(key)) index.set(key,new Map());
    const record={...project(row,evidenceColumns),effectiveStatus:evidenceStatus(row,today)};
    index.get(key).set(row.requirement_code,record);
    return record;
  });
  for (const [key,subject] of subjects) {
    const applicable=requirements.filter(req=>applies(req,subject));
    subject.dispatchBlocked=!applicable.length || applicable.some(req=>!req.subjectTypes.length ||
      !["VALID","VERIFIED"].includes(index.get(key)?.get(req.code)?.effectiveStatus));
  }
  return {subjects:[...subjects.values()],records,requirements,asOf:today};
}
export async function getTransportComplianceBootstrapCore() {
  await transportStaff();
  return complianceRegister();
}
function evidenceDate(value) {
  if (!value) return null;
  if (typeof value!=="string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
      !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0,10)!==value) {
    throw new Error("COMPLIANCE_DATE_INVALID");
  }
  return value;
}
export async function verifyTransportComplianceCore(input={}) {
  const user=actor(await transportStaff());
  if (!user.skId) throw new Error("DOCUMENT_CONTROL_ACCESS_REQUIRED");
  const register=await complianceRegister();
  const subject=register.subjects.find(s=>s.id===input.subject?.id && s.type===input.subject?.type);
  const req=register.requirements.find(r=>r.code===input.requirementCode);
  if (!subject || !req || !applies(req,subject)) throw new Error("COMPLIANCE_SUBJECT_AND_REQUIREMENT_REQUIRED");
  const existing=register.records.find(r=>r.subject_id===subject.id && r.subject_type===subject.type &&
    r.requirement_code===req.code);
  if (input.expectedId!==(existing?.id ?? null) || input.expectedVerifiedAt!==(existing?.verified_at ?? null)) {
    throw new Error("COMPLIANCE_CHANGED");
  }
  const reference=typeof input.referenceNumber==="string" ? input.referenceNumber.trim() : "";
  if (!reference || reference.length>160 || input.evidenceReviewed!==true) throw new Error("COMPLIANCE_EVIDENCE_REQUIRED");
  const issued=evidenceDate(input.issuedAt), expires=evidenceDate(input.expiresAt);
  if ((issued && issued>register.asOf) || (expires && expires<register.asOf) || (issued && expires && issued>expires) ||
      Boolean(expires)===(input.noExpiry===true)) throw new Error("COMPLIANCE_DATE_INVALID");
  const body={status:"VERIFIED",reference_number:reference,issued_at:issued,expires_at:expires,
    verified_at:new Date().toISOString(),verified_by:user.skId};
  // Never accept a replacement attachment or subject metadata from the browser.
  // The unique requirement/subject key prevents simultaneous first inserts.
  let result;
  if (existing) {
    const match=v=>v==null?"is.null":"eq."+v;
    result=await restRequest({table:"compliance_records",method:"PATCH",query:{select:evidenceColumns,
      id:match(existing.id),subject_id:match(subject.id),subject_type:match(subject.type),
      requirement_code:match(req.code),verified_at:match(existing.verified_at),status:match(existing.status),
      evidence_document_id:match(existing.evidence_document_id),issued_at:match(existing.issued_at),
      expires_at:match(existing.expires_at)},body});
  } else {
    result=await restRequest({table:"compliance_records",method:"POST",
      prefer:"resolution=ignore-duplicates,return=representation",
      query:{select:evidenceColumns,on_conflict:"requirement_code,subject_type,subject_id"},
      body:{...body,subject_type:subject.type,subject_id:subject.id,requirement_code:req.code,
        metadata:{subject_name:subject.name,station:subject.station}}});
  }
  if (result?.length!==1 || !result[0]?.id) throw new Error("COMPLIANCE_CHANGED");
  return {ok:true,record:project(result[0],evidenceColumns)};
}
