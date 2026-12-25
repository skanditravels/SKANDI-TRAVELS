// /src/backend/SKANDI_CORE/docuNet.js
// V12 canonical DocuNet viewer/publisher implementation.

import {
  restRequest,
  storageCreateSignedUploadUrl,
  storageCreateSignedReadUrl,
  storageGetObjectInfo,
  storageListObjects,
  storageCopyObject,
  storageRemoveObjects
} from "backend/SKANDI_CORE/supabaseServer";
import { requireStaffPortalSessionCore } from "backend/SKANDI_CORE/staffAuth";
import { inspectDocuNetPdf } from "backend/SKANDI_CORE/docuNetPdf";

const BUCKET = "docunet-controlled";
const clean = (v, n = 500) => String(v ?? "").trim().slice(0, n);
const arr = v => Array.isArray(v) ? v : [];
const first = v => Array.isArray(v) && v.length ? v[0] : null;
const lower = v => clean(v, 300).toLowerCase();
const codes = v => {
  const values = [...new Set(arr(v).map(x => clean(x, 100).toUpperCase()))];
  if (!values.length || values.some(x => !/^[A-Z0-9_-]{2,24}$/.test(x)) ||
      (values.length > 1 && values.includes("ALL"))) throw new Error("DOCUNET_SCOPE_REQUIRED");
  return values;
};

// Use the same server-computed application grant as the RIAINTRA launchpad
// and universal receiver. A viewer grant or client-supplied permission is
// never authority for administrative operations.
async function access(admin = false) {
  const s = await requireStaffPortalSessionCore();
  if (admin && !arr(s.apps).some(app => app?.id === "docunet-admin")) {
    throw new Error("DOCUNET_ADMIN_ACCESS_REQUIRED");
  }
  return s;
}

function actor(s = {}) {
  const p = s.profile || {};
  const a = s.staff || {};
  return {
    id: clean(s.agentId || a.id || p.id, 100),
    skId: clean(s.skId || a.skId || p.skId || p.sk_id, 40).toUpperCase(),
    name: clean(s.displayName || a.displayName || a.name || p.displayName || p.name || "Staff", 180),
    email: clean(s.email || a.email || p.email, 254),
    service: clean(s.service || a.service || p.service || "ALL", 30).toUpperCase(),
    market: clean(s.market || a.market || p.market || p.baseCode || "ALL", 30).toUpperCase(),
    audience: clean(s.audience || a.audience || p.audience || p.departmentId || "ALL", 40).toUpperCase()
  };
}

function applies(doc, a) {
  const match = (xs, v) => arr(xs).includes("ALL") || (v !== "ALL" && arr(xs).includes(v));
  return match(doc.services, a.service) &&
    match(doc.markets, a.market) &&
    match(doc.audiences, a.audience);
}

function matchesFilter(values, filter) {
  const target = clean(filter, 40).toUpperCase();
  if (!target) return true;
  const normalized = arr(values).map(x => clean(x, 40).toUpperCase());
  return normalized.includes("ALL") || normalized.includes(target);
}

async function defs(codesList = []) {
  const list = [...new Set(codesList.map(x => clean(x, 40).toUpperCase()).filter(Boolean))];
  if (!list.length) return new Map();
  const rows = await restRequest({
    table: "document_definitions",
    query: {
      select: "code,active,template_version,generation_mode,settings->>source,public_template_access,customer_instance_access,allow_blank_fill,allow_blank_download,allow_self_start,reservations_available,departure_control_available,docunet_available,docunet_admin_available,sensitivity_class,official_source_url",
      code: `in.(${list.join(",")})`,
      limit: 1000
    }
  });
  return new Map(rows.map(r => [r.code, r]));
}

function accessPolicy(r) {
  return {
    publicTemplateAccess: r?.public_template_access || "HIDDEN",
    customerInstanceAccess: r?.customer_instance_access || "NONE",
    allowBlankFill: r?.allow_blank_fill === true,
    allowBlankDownload: r?.allow_blank_download === true,
    allowSelfStart: r?.allow_self_start === true,
    reservationsAvailable: r?.reservations_available === true,
    departureControlAvailable: r?.departure_control_available === true,
    docunetAvailable: r?.docunet_available !== false,
    docunetAdminAvailable: r?.docunet_admin_available !== false,
    sensitivityClass: r?.sensitivity_class || "STANDARD",
    officialSourceUrl: r?.official_source_url || ""
  };
}

function adminDoc(d, r) {
  return {
    _id: d.id,
    id: d.id,
    title: d.title,
    shortTitle: d.short_title,
    documentCode: d.document_code,
    code: d.document_code,
    owner: d.owner,
    documentType: d.document_type,
    category: d.category_text,
    group: d.group_name,
    summary: d.summary,
    tags: d.tags || [],
    services: d.services || ["ALL"],
    markets: d.markets || ["ALL"],
    audiences: d.audiences || ["ALL"],
    audience: (d.audiences || []).join(","),
    publishStatus: d.publish_status,
    requiresAcknowledgement: d.requires_acknowledgement,
    isCritical: d.is_critical,
    pageCount: d.page_count,
    pages: d.page_count,
    revisionId: r?.id || "",
    revision: r?.revision || "",
    effectiveDate: r?.effective_date || "",
    revisionStatus: r?.revision_status || "",
    latestFileName: r?.file_name || "",
    latestStoragePath: r?.storage_path || "",
    createdAt: d.created_at,
    updatedAt: d.updated_at
  };
}

async function revisionMap(docs) {
  const ids = docs.map(d => d.current_revision_id).filter(Boolean);
  if (!ids.length) return new Map();
  const rows = await restRequest({
    table: "docunet_revisions",
    query: { select: "*", id: `in.(${ids.join(",")})`, limit: 1000 }
  });
  return new Map(rows.map(r => [r.id, r]));
}

async function audit(a, event, payload = {}, documentId = null, revisionId = null) {
  await restRequest({
    table: "docunet_audit_events",
    method: "POST",
    body: {
      event_type: event,
      document_id: documentId,
      revision_id: revisionId,
      actor_id: a.id || a.skId || null,
      actor_name: a.name,
      actor_email: a.email || null,
      payload
    }
  });
}

export async function getDocuNetAdminBootstrapCore() {
  const s = await access(true);
  const [cats, departments, bases] = await Promise.all([
    restRequest({ table: "docunet_categories", query: { select: "*", order: "sort_order.asc", limit: 500 } }),
    restRequest({ table: "org_departments", query: { select: "id,name", active: "eq.true", order: "name.asc", limit: 500 } }),
    restRequest({ table: "org_bases", query: { select: "code,name", active: "eq.true", order: "name.asc", limit: 500 } })
  ]);
  return {
    session: actor(s), departments, bases,
    categories: cats.map(c => ({
      _id: c.id,
      id: c.id,
      title: c.title,
      name: c.title,
      description: c.description,
      sortOrder: c.sort_order,
      active: c.active
    }))
  };
}

export async function searchDocuNetAdminDocumentsCore(filters = {}) {
  await access(true);
  let rows = await restRequest({
    table: "docunet_documents",
    query: { select: "*", deleted_at: "is.null", order: "updated_at.desc", limit: 500 }
  });
  const q = lower(filters.query);
  if (filters.publishStatus) rows = rows.filter(x => x.publish_status === filters.publishStatus);
  if (filters.documentType) rows = rows.filter(x => x.document_type === filters.documentType);
  if (filters.category) rows = rows.filter(x => x.category_text === filters.category);
  if (filters.service) rows = rows.filter(x => matchesFilter(x.services, filters.service));
  if (filters.market) rows = rows.filter(x => matchesFilter(x.markets, filters.market));
  if (filters.audience) rows = rows.filter(x => matchesFilter(x.audiences, filters.audience));
  if (q) {
    rows = rows.filter(x => [
      x.title,
      x.short_title,
      x.document_code,
      x.category_text,
      x.summary,
      ...arr(x.tags)
    ].join(" ").toLowerCase().includes(q));
  }
  const rm = await revisionMap(rows);
  const dm = await defs(rows.map(x => x.document_code));
  return {
    documents: rows
      .map(d => ({
        ...adminDoc(d, rm.get(d.current_revision_id)),
        distributed: released(d, rm.get(d.current_revision_id), dm.get(d.document_code)),
        accessPolicy: accessPolicy(dm.get(d.document_code))
      }))
      .filter(d => d.accessPolicy.docunetAdminAvailable !== false)
  };
}

function safeFile(name) {
  const n = clean(name, 180).replace(/[^A-Za-z0-9._-]/g, "-").replace(/-+/g, "-");
  return n.toLowerCase().endsWith(".pdf") ? n : `${n || "document"}.pdf`;
}

function metadata(m = {}) {
  const code = String(m.documentCode || "").trim().toUpperCase();
  const revision = String(m.revision || "").trim();
  if (!/^[A-Z0-9][A-Z0-9._-]{0,39}$/.test(code)) throw new Error("DOCUNET_DOCUMENT_CODE_REQUIRED");
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,39}$/.test(revision)) throw new Error("DOCUNET_REVISION_REQUIRED");
  const title = clean(m.title, 240);
  if (!title) throw new Error("DOCUNET_TITLE_REQUIRED");
  if (!clean(m.category, 120) || !clean(m.owner, 120)) throw new Error("DOCUNET_CATEGORY_AND_OWNER_REQUIRED");
  const date = clean(m.effectiveDate, 10);
  if (date && (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) ||
      new Date(date).toISOString().slice(0, 10) !== date)) throw new Error("DOCUNET_EFFECTIVE_DATE_INVALID");
  return {
    documentId: clean(m.documentId, 80),
    expectedRevisionId: clean(m.expectedRevisionId, 80),
    expectedUpdatedAt: clean(m.expectedUpdatedAt, 80),
    revision,
    title,
    shortTitle: clean(m.shortTitle || title, 100),
    documentCode: code,
    owner: clean(m.owner, 120),
    documentType: clean(m.documentType || "Manual", 40),
    category: clean(m.category, 120),
    group: clean(m.group || m.category || "Company Manuals", 120),
    services: codes(m.services),
    markets: codes(m.markets),
    audiences: codes(m.audiences || m.audience),
    effectiveDate: clean(m.effectiveDate, 10) || null,
    publishStatus: "DRAFT",
    tags: arr(m.tags).length
      ? arr(m.tags).map(x => clean(x, 60)).filter(Boolean)
      : String(m.tags || "").split(",").map(x => clean(x, 60)).filter(Boolean),
    requiresAcknowledgement: m.requiresAcknowledgement === true,
    isCritical: m.isCritical === true,
    summary: clean(m.summary, 4000),
    searchText: clean(m.searchText, 50000),
    accessPolicy: m.accessPolicy || {}
  };
}

export async function createDocuNetUploadCore({ requestId, metadata: meta, file } = {}) {
  const s = await access(true);
  const a = actor(s);
  const m = metadata(meta);
  const request = clean(requestId, 100);
  if (!/^[A-Za-z0-9_-]{1,100}$/.test(request)) throw new Error("DOCUNET_REQUEST_ID_REQUIRED");
  if (!file || file.type !== "application/pdf" || !Number.isSafeInteger(Number(file.size)) || Number(file.size) <= 0 || Number(file.size) > 50 * 1024 * 1024) {
    throw new Error("DOCUNET_VALID_PDF_REQUIRED");
  }
  await checkIntake(m);
  const path = safeStoragePdfPath(`${m.documentCode.toLowerCase()}/${m.revision}/${request}-${safeFile(file.name)}`);
  await restRequest({
    table: "docunet_upload_sessions",
    method: "POST",
    body: {
      request_id: request,
      actor_id: a.id || a.skId,
      storage_bucket: BUCKET,
      storage_path: path,
      metadata: {
        ...m,
        file: {
          name: safeFile(file.name),
          size: Number(file.size),
          type: "application/pdf",
          lastModified: Number(file.lastModified || 0)
        }
      },
      expires_at: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString()
    }
  });
  const signed = await storageCreateSignedUploadUrl({ bucket: BUCKET, path, upsert: false });
  return {
    requestId: request,
    uploadUrl: signed.signedUrl,
    method: "PUT",
    headers: { "x-upsert": "false" },
    bucket: BUCKET,
    path
  };
}

function owned(def) {
  return def?.generation_mode === "CONTROLLED_PDF" && (def.settings?.source || def.source) === "DOCUNET_CONTROLLED_PDF";
}

async function definitionForEdit(code) {
  const def = first(await restRequest({
    table: "document_definitions",
    query: { select: "id,code,generation_mode,settings->>source,docunet_admin_available,updated_at", code: `eq.${code}`, limit: 1 }
  }));
  if (def && (!owned(def) || def.docunet_admin_available === false)) throw new Error("DOCUNET_DEFINITION_MANAGED_ELSEWHERE");
  return def;
}

async function updateDefinition(def, body) {
  const rows = await restRequest({
    table: "document_definitions", method: "PATCH",
    query: { id: `eq.${def.id}`, code: `eq.${def.code}`, generation_mode: "eq.CONTROLLED_PDF",
      "settings->>source": "eq.DOCUNET_CONTROLLED_PDF", updated_at: def.updated_at ? `eq.${def.updated_at}` : "is.null" },
    body: { ...body, updated_at: new Date().toISOString() }
  });
  if (!first(rows)?.id) throw new Error("DOCUNET_DEFINITION_CHANGED_REFRESH");
}

async function syncDefinition(m, existing, active = false) {
  const ap = m.accessPolicy || {};
  const patch = {
    name: m.title,
    public_template_access: ap.publicTemplateAccess === "OPEN" ? "OPEN" : "HIDDEN",
    customer_instance_access: ap.customerInstanceAccess === "SECURE_MEMBER_OR_ACCESS_CODE"
      ? "SECURE_MEMBER_OR_ACCESS_CODE"
      : "NONE",
    allow_blank_fill: ap.allowBlankFill === true,
    allow_blank_download: ap.allowBlankDownload === true,
    allow_self_start: ap.allowSelfStart === true,
    reservations_available: ap.reservationsAvailable === true,
    departure_control_available: ap.departureControlAvailable === true,
    docunet_available: ap.docunetAvailable !== false,
    docunet_admin_available: true,
    sensitivity_class: clean(ap.sensitivityClass || "STANDARD", 60).toUpperCase(),
    official_source_url: clean(ap.officialSourceUrl, 1500) || null,
    active,
    owner: m.owner,
    template_version: m.revision,
    category: m.category.toUpperCase().replace(/[^A-Z0-9_]+/g, "_"),
    document_type: m.documentType.toUpperCase().replace(/[^A-Z0-9_]+/g, "_"),
    updated_at: new Date().toISOString()
  };
  if (existing) {
    await updateDefinition(existing, patch);
  } else {
    const created = await restRequest({
      table: "document_definitions",
      method: "POST",
      body: {
        code: m.documentCode,
        ...patch,
        generation_mode: "CONTROLLED_PDF",
        render_profile: "pdf",
        field_schema: {},
        settings: { source: "DOCUNET_CONTROLLED_PDF" },
        retention_years: 7
      }
    });
    if (!first(created)?.id) throw new Error("DOCUNET_DEFINITION_WRITE_FAILED");
  }
}

async function findDocument(id) {
  const doc = first(await restRequest({
    table: "docunet_documents",
    query: { select: "*", id: `eq.${clean(id, 80)}`, deleted_at: "is.null", limit: 1 }
  }));
  if (!doc) throw new Error("DOCUNET_DOCUMENT_NOT_FOUND");
  return doc;
}

function checkVersion(doc, expected) {
  if (!expected.expectedUpdatedAt || doc.updated_at !== expected.expectedUpdatedAt ||
      (doc.current_revision_id || "") !== (expected.expectedRevisionId || "")) {
    throw new Error("DOCUNET_DOCUMENT_CHANGED_REFRESH");
  }
}

async function changeDocument(doc, a, fields) {
  const rows = await restRequest({
    table: "docunet_documents", method: "PATCH",
    query: { id: `eq.${doc.id}`, deleted_at: "is.null", updated_at: `eq.${doc.updated_at}`,
      current_revision_id: doc.current_revision_id ? `eq.${doc.current_revision_id}` : "is.null" },
    body: { ...fields, updated_by: a.skId || a.id, updated_at: new Date().toISOString() }
  });
  if (!first(rows)?.id) throw new Error("DOCUNET_DOCUMENT_CHANGED_REFRESH");
  return first(rows);
}

async function checkCategory(category) {
  const row = first(await restRequest({ table: "docunet_categories",
    query: { select: "id", title: `eq.${category}`, active: "eq.true", limit: 1 } }));
  if (!row) throw new Error("DOCUNET_ACTIVE_CATEGORY_REQUIRED");
  return row.id;
}

async function checkIntake(m) {
  const doc = first(await restRequest({ table: "docunet_documents",
    query: { select: "*", document_code: `eq.${m.documentCode}`, limit: 1 } }));
  if (doc && (!m.documentId || doc.deleted_at)) throw new Error("DOCUNET_DOCUMENT_CODE_ALREADY_EXISTS");
  if (m.documentId && doc?.id !== m.documentId) throw new Error("DOCUNET_DOCUMENT_ID_CODE_MISMATCH");
  const definition = await definitionForEdit(m.documentCode);
  if (!doc && definition) throw new Error("DOCUNET_DOCUMENT_CODE_ALREADY_EXISTS");
  if (doc) {
    checkVersion(doc, m);
    if (doc.publish_status === "ARCHIVED") throw new Error("DOCUNET_RESTORE_AS_DRAFT_FIRST");
    const existing = await restRequest({ table: "docunet_revisions",
      query: { select: "id", document_id: `eq.${doc.id}`, revision: `eq.${m.revision}`, limit: 1 } });
    if (existing.length) throw new Error("DOCUNET_REVISION_ALREADY_EXISTS");
  }
  return { doc, definition, categoryId: await checkCategory(m.category) };
}

function documentFields(m, categoryId) {
  return {
    title: m.title, short_title: m.shortTitle, owner: m.owner,
    document_type: m.documentType, category_text: m.category, category_id: categoryId,
    group_name: m.group, summary: m.summary, tags: m.tags,
    services: m.services, markets: m.markets, audiences: m.audiences,
    requires_acknowledgement: m.requiresAcknowledgement, is_critical: m.isCritical
  };
}

// /object/list nests system metadata. /object/info returns it at the top
// level and reserves "metadata" for the uploader. Never mix the two sources.
function storageFacts(info) {
  const flat = info && ["content_type", "contentType", "size", "etag", "last_modified", "lastModified"]
    .some(key => Object.hasOwn(info, key));
  const system = flat ? info : info?.metadata;
  const type = flat ? info.content_type ?? info.contentType ?? info.mimetype ?? info.mime_type
    : info?.mimetype ?? info?.mime_type ?? system?.mimetype ?? system?.mime_type;
  const bytes = system?.size;
  const size = typeof bytes === "number" || (typeof bytes === "string" && /^\d+$/.test(bytes)) ? Number(bytes) : NaN;
  const modified = info?.last_modified ?? info?.lastModified ?? info?.updated_at ?? info?.updatedAt;
  const tag = system?.etag || system?.eTag || Date.parse(modified);
  return { size, mimeType: typeof type === "string" ? lower(type) : "",
    stamp: JSON.stringify([info?.id, tag, size]) };
}

async function storedPdf(path) {
  const file = storageFacts(await storageGetObjectInfo({ bucket: BUCKET, path }));
  if (file.mimeType !== "application/pdf") throw new Error("DOCUNET_STORAGE_EXPECTED_PDF");
  if (!Number.isSafeInteger(file.size) || file.size < 1 || file.size > 50 * 1024 * 1024) {
    throw new Error("DOCUNET_VALID_PDF_REQUIRED");
  }
  return file;
}

async function verifyPdf(path, stamp, expectedSize, checksum) {
  safeStoragePdfPath(path);
  const { size, stamp: before } = await storedPdf(path);
  if ((expectedSize && size !== Number(expectedSize)) || (stamp && before !== stamp)) {
    throw new Error("DOCUNET_STORAGE_CHANGED_REFRESH");
  }
  const signed = await storageCreateSignedReadUrl({ bucket: BUCKET, path, expiresIn: 120 });
  const { pageCount: pages, pdfVersion, sha256 } = await inspectDocuNetPdf({ url: signed.signedUrl, size, checksum });
  if (!Number.isSafeInteger(pages) || pages < 1 || !/^[0-9a-f]{64}$/.test(sha256)) {
    throw new Error("DOCUNET_STORAGE_PDF_PAGE_COUNT_UNVERIFIED");
  }
  if ((await storedPdf(path)).stamp !== before) {
    throw new Error("DOCUNET_STORAGE_CHANGED_REFRESH");
  }
  return { pages, size, sha256, pdfValidation: { provider: "PDF_LIB", pdfVersion, encrypted: false } };
}

async function ingestDraft(a, m, path, stamp, upload = null, checksum) {
  const checkReferences = async () => {
    const refs = await referenceReport(path);
    if (refs.revisions.length) throw new Error("DOCUNET_STORAGE_ALREADY_REGISTERED_OR_PENDING");
    if (upload) {
      if (!refs.activeUploads.some(u => u.request_id === upload.request_id)) throw new Error("DOCUNET_UPLOAD_SESSION_EXPIRED");
      refs.activeUploads = refs.activeUploads.filter(u => u.request_id !== upload.request_id);
    }
    assertNoExternalReferences(refs);
  };
  await checkReferences();
  if (!upload) await checkIntake(m);
  const { pages, size, sha256, pdfValidation } = await verifyPdf(path, stamp, upload?.metadata.file.size, checksum);
  await checkReferences();
  const { doc, definition, categoryId } = await checkIntake(m);
  const who = a.skId || a.id;
  const now = new Date().toISOString();
  const fields = documentFields(m, categoryId);
  // Hold a replacement separately while the published revision and its audience remain unchanged.
  const staged = doc?.publish_status === "PUBLISHED";
  const target = doc || first(await restRequest({ table: "docunet_documents", method: "POST", body: {
    ...fields, document_code: m.documentCode, publish_status: "DRAFT", page_count: pages,
    created_by: who, created_at: now, updated_by: who, updated_at: now
  }}));
  if (!target?.id) throw new Error("DOCUNET_STORAGE_DOCUMENT_WRITE_FAILED");
  const rev = first(await restRequest({ table: "docunet_revisions", method: "POST", body: {
    document_id: target.id, revision: m.revision, effective_date: m.effectiveDate,
    revision_status: "DRAFT", storage_bucket: BUCKET, storage_path: path,
    file_name: upload?.metadata.file.name || path.split("/").pop(), file_size: size,
    mime_type: "application/pdf", search_text: m.searchText, checksum_sha256: sha256, created_by: who
  }}));
  if (!rev?.id) throw new Error("DOCUNET_STORAGE_REVISION_WRITE_FAILED");
  if (!staged) {
    await changeDocument(target, a, { ...fields, page_count: pages, current_revision_id: rev.id });
    await syncDefinition(m, definition);
    if (target.current_revision_id) await supersede(target.id, target.current_revision_id);
  }
  if (upload) {
    const changed = await restRequest({ table: "docunet_upload_sessions", method: "PATCH",
      query: { request_id: `eq.${upload.request_id}`, completed_at: "is.null" }, body: { completed_at: now } });
    if (!first(changed)) throw new Error("DOCUNET_UPLOAD_SESSION_CHANGED_REFRESH");
  }
  await audit(a, upload ? "DOCUNET_REVISION_CREATED" : "DOCUNET_STORAGE_REGISTERED",
    { path, revision: m.revision, staged, pageCount: pages, ...pdfValidation }, target.id, rev.id);
  return { ok: true, documentId: target.id, revisionId: rev.id, status: "DRAFT", staged, pageCount: pages, pdfValidation };
}

export async function finalizeDocuNetUploadCore({ requestId } = {}, checksum) {
  const a = actor(await access(true));
  const session = first(await restRequest({ table: "docunet_upload_sessions",
    query: { select: "*", request_id: `eq.${clean(requestId, 100)}`, limit: 1 } }));
  if (!session || session.storage_bucket !== BUCKET) throw new Error("DOCUNET_UPLOAD_SESSION_NOT_FOUND");
  if (session.actor_id !== (a.id || a.skId)) throw new Error("DOCUNET_UPLOAD_SESSION_OWNER_MISMATCH");
  if (session.completed_at) throw new Error("DOCUNET_UPLOAD_ALREADY_FINALIZED");
  if (!(Date.parse(session.expires_at) > Date.now())) throw new Error("DOCUNET_UPLOAD_SESSION_EXPIRED");
  return ingestDraft(a, metadata(session.metadata), safeStoragePdfPath(session.storage_path), "", session, checksum);
}

// Backend only. An upload ID and digest come from the locked Creator row, never
// from the browser. A code and revision alone cannot identify a reviewed file.
export async function resumeCreatorUploadCore({ requestId, checksum }, meta) {
  const a = actor(await access(true));
  const m = metadata(meta);
  if (!/^creator-[a-f0-9-]{36}$/.test(requestId) || !/^[0-9a-f]{64}$/.test(checksum))
    throw new Error("DOCUNET_STORAGE_CHANGED_REFRESH");
  const session = first(await restRequest({ table: "docunet_upload_sessions",
    query: { select: "*", request_id: `eq.${requestId}`, limit: 1 } }));
  if (!session) return null;
  if (session.actor_id !== (a.id || a.skId) || session.storage_bucket !== BUCKET)
    throw new Error("DOCUNET_UPLOAD_SESSION_OWNER_MISMATCH");
  const original = metadata(session.metadata);
  const path = safeStoragePdfPath(session.storage_path);
  if (JSON.stringify(original) !== JSON.stringify(m) ||
      path !== `${m.documentCode.toLowerCase()}/${m.revision}/${requestId}-${safeFile(session.metadata.file.name)}`)
    throw new Error("DOCUNET_STORAGE_CHANGED_REFRESH");
  const rev = first(await restRequest({ table: "docunet_revisions", query: {
    select: "*", storage_bucket: `eq.${BUCKET}`, storage_path: `eq.${path}`, limit: 1
  }}));
  if (rev) {
    const doc = await findDocument(rev.document_id);
    const def = await definitionForEdit(doc.document_code);
    const replacing = doc.publish_status === "PUBLISHED";
    const unchanged = doc.title === m.title && doc.owner === m.owner && doc.category_text === m.category &&
      doc.requires_acknowledgement === m.requiresAcknowledgement &&
      ["services", "markets", "audiences"].every(key => JSON.stringify(doc[key]) === JSON.stringify(m[key]));
    if (!unchanged || !session.completed_at || !controlledRevision(doc, rev) || rev.checksum_sha256 !== checksum ||
        rev.revision !== m.revision || rev.revision_status !== "DRAFT" || doc.document_code !== m.documentCode ||
        !def || (m.documentId && m.documentId !== doc.id) || (replacing ?
          doc.current_revision_id === rev.id || doc.current_revision_id !== m.expectedRevisionId || doc.updated_at !== m.expectedUpdatedAt :
          doc.publish_status !== "DRAFT" || doc.current_revision_id !== rev.id))
      throw new Error("DOCUNET_DOCUMENT_CHANGED_REFRESH");
    const { pages } = await verifyPdf(path, "", rev.file_size, checksum);
    return { ok: true, documentId: doc.id, revisionId: rev.id, status: "DRAFT", pageCount: pages };
  }
  if (session.completed_at) throw new Error("DOCUNET_DOCUMENT_CHANGED_REFRESH");
  // Confirm that no conflicting revision exists before creating another session.
  await checkIntake(m);
  if (Date.parse(session.expires_at) <= Date.now()) return null;
  try {
    return await finalizeDocuNetUploadCore({ requestId }, checksum);
  } catch (error) {
    if (error?.code === "SUPABASE_HTTP_404") {
      // Only replace an absent upload. A failed reference or metadata lookup
      // must never be treated as proof that the file is missing.
      try { await storageGetObjectInfo({ bucket: BUCKET, path }); }
      catch (readError) { if (readError?.code === "SUPABASE_HTTP_404") return null; }
    }
    throw error;
  }
}

// Read-only verification of the exact destination and audience. No signed URL,
// staff receipt or register mutation is created by this check.
export async function checkCreatorDocuNetCore(meta, receipt) {
  const a = actor(await access(true));
  const m = metadata(meta);
  if (!receipt) {
    await checkIntake(m);
    return { state: "READY", audienceMatch: applies(m, a), services:m.services, markets:m.markets, audiences:m.audiences };
  }
  const doc = await findDocument(receipt.documentId);
  const rev = await findRevision(doc, receipt.revisionId);
  if (doc.document_code !== m.documentCode || rev.revision !== m.revision || receipt.version !== rev.revision)
    throw new Error("DOCUNET_DOCUMENT_CHANGED_REFRESH");
  await definitionForEdit(doc.document_code);
  const def = (await defs([doc.document_code])).get(doc.document_code);
  const active = released(doc, rev, def);
  if (!active) {
    if (rev.revision_status !== "DRAFT" || doc.publish_status === "ARCHIVED" ||
        (doc.current_revision_id === rev.id && doc.publish_status !== "DRAFT") || !def || def.docunet_available !== true)
      throw new Error("DOCUNET_DOCUMENT_CHANGED_REFRESH");
    checkVersion(doc, receipt);
    await checkCategory(doc.category_text);
    assertNoExternalReferences(await referenceReport(rev.storage_path));
  }
  const { pages } = await verifyPdf(rev.storage_path, "", rev.file_size, rev.checksum_sha256);
  const latest = await findDocument(doc.id);
  if (latest.updated_at !== doc.updated_at || latest.current_revision_id !== doc.current_revision_id)
    throw new Error("DOCUNET_DOCUMENT_CHANGED_REFRESH");
  return { state: active ? "PUBLISHED" : "STAGED", pages, audienceMatch: applies(doc, a),
    publishedAt: active ? rev.published_at : null, services: doc.services, markets: doc.markets, audiences: doc.audiences };
}

export async function saveDocuNetMetadataCore(meta = {}) {
  const a = actor(await access(true));
  const m = metadata(meta);
  const doc = await findDocument(m.documentId);
  checkVersion(doc, m);
  if (doc.document_code !== m.documentCode) throw new Error("DOCUNET_DOCUMENT_ID_CODE_MISMATCH");
  const rev = await findRevision(doc, doc.current_revision_id);
  if (rev.revision !== m.revision) throw new Error("DOCUNET_REVISION_MISMATCH");
  const def = await definitionForEdit(doc.document_code);
  const categoryId = await checkCategory(m.category);
  await changeDocument(doc, a, documentFields(m, categoryId));
  await syncDefinition(m, def, doc.publish_status === "PUBLISHED");
  await audit(a, "DOCUNET_METADATA_SAVED", { services: m.services, markets: m.markets, audiences: m.audiences }, doc.id, rev.id);
  return { ok: true, documentId: doc.id };
}

function controlledRevision(doc, rev) {
  if (!rev || rev.document_id !== doc.id || rev.storage_bucket !== BUCKET || rev.mime_type !== "application/pdf") return false;
  try { return safeStoragePdfPath(rev.storage_path) === rev.storage_path; } catch { return false; }
}

async function findRevision(doc, id) {
  if (!id) throw new Error("DOCUNET_REVISION_NOT_FOUND");
  const rev = first(await restRequest({ table: "docunet_revisions",
    query: { select: "*", id: `eq.${id}`, document_id: `eq.${doc.id}`, limit: 1 } }));
  if (!controlledRevision(doc, rev)) throw new Error("DOCUNET_REVISION_NOT_FOUND");
  return rev;
}

async function setRevisionStatus(documentId, id, fields, condition = {}) {
  const rows = await restRequest({ table: "docunet_revisions", method: "PATCH",
    query: { id: `eq.${id}`, document_id: `eq.${documentId}`, ...condition }, body: fields });
  if (!first(rows)?.id) throw new Error("DOCUNET_REVISION_CHANGED_REFRESH");
}

async function supersede(documentId, id) {
  return setRevisionStatus(documentId, id, { revision_status: "SUPERSEDED" });
}

export async function getDocuNetRevisionHistoryCore({ documentId } = {}) {
  await access(true);
  const doc = await findDocument(documentId);
  await definitionForEdit(doc.document_code);
  const rows = await restRequest({ table: "docunet_revisions", query: {
    select: "id,revision,effective_date,revision_status,file_name,created_at,published_at",
    document_id: `eq.${doc.id}`, order: "created_at.desc", limit: 501
  }});
  const rev = doc.current_revision_id ? await findRevision(doc, doc.current_revision_id) : null;
  const available = !!rev && released(doc, rev, (await defs([doc.document_code])).get(doc.document_code));
  return { documentId: doc.id, updatedAt: doc.updated_at, available, pages: doc.page_count,
    publishedAt: available ? rev.published_at : null, truncated: rows.length > 500,
    revisions: rows.slice(0, 500).map(r => ({ revisionId: r.id, revision: r.revision, status: r.revision_status,
      current: r.id === doc.current_revision_id, fileName: r.file_name, effectiveDate: r.effective_date,
      createdAt: r.created_at, publishedAt: r.published_at })) };
}

export async function setDocuNetDocumentStatusCore(input = {}) {
  return applyDocumentStatus(input,actor(await access(true)));
}
// Backend job only. Keep the web method above bound to the current session.
export async function publishScheduledDocuNetCore(receipt,session) {
  if(!session?.authorized||!arr(session.apps).some(app=>app?.id==="docunet-admin"))
    throw Error("DOCUNET_ADMIN_ACCESS_REQUIRED");
  return applyDocumentStatus({...receipt,publishStatus:"PUBLISHED"},actor(session));
}
async function applyDocumentStatus(input,a) {
  const status = clean(input.publishStatus, 20).toUpperCase();
  if (!["DRAFT", "PUBLISHED", "ARCHIVED"].includes(status)) throw new Error("DOCUNET_STATUS_INVALID");
  const doc = await findDocument(input.documentId);
  checkVersion(doc, input);
  const def = await definitionForEdit(doc.document_code);
  const rev = await findRevision(doc, input.revisionId || doc.current_revision_id);
  const switching = rev.id !== doc.current_revision_id;
  const now = new Date().toISOString();
  const publishing = status === "PUBLISHED";
  if (switching && (!publishing || rev.revision_status !== "DRAFT")) throw new Error("DOCUNET_REVISION_MISMATCH");
  const change = { current_revision_id: rev.id, publish_status: status, archived_at: status === "ARCHIVED" ? now : null };
  if (publishing) {
    if (!def) throw new Error("DOCUNET_SAVE_METADATA_FIRST");
    if (doc.publish_status === "ARCHIVED" || rev.revision_status !== "DRAFT") throw new Error("DOCUNET_DRAFT_REQUIRED");
    if (rev.effective_date && rev.effective_date > now.slice(0, 10)) throw new Error("DOCUNET_NOT_YET_EFFECTIVE");
    await checkCategory(doc.category_text);
    codes(doc.services); codes(doc.markets); codes(doc.audiences);
    assertNoExternalReferences(await referenceReport(rev.storage_path));
    const { pages } = await verifyPdf(rev.storage_path, "", rev.file_size, rev.checksum_sha256);
    assertNoExternalReferences(await referenceReport(rev.storage_path));
    change.page_count = pages;
  }
  // A reader requires the document pointer, revision state and owned definition to agree.
  const changed = await changeDocument(doc, a, change);
  await setRevisionStatus(doc.id, rev.id, { revision_status: status, ...(publishing ? { published_at: now } : {}) },
    { revision_status: `eq.${rev.revision_status}`, storage_path: `eq.${rev.storage_path}` });
  if (def) await updateDefinition(def, { active: publishing, template_version: rev.revision });
  if (switching && doc.current_revision_id) await supersede(doc.id, doc.current_revision_id);
  await audit(a, "DOCUNET_STATUS_CHANGED", { from: doc.publish_status, to: status,
    previousRevisionId: doc.current_revision_id, revision: rev.revision }, doc.id, rev.id);
  return { ok: true, document: adminDoc(changed, { ...rev, revision_status: status }) };
}

export async function deleteDocuNetDocumentCore(input = {}) {
  const a = actor(await access(true));
  const doc = await findDocument(input.documentId);
  checkVersion(doc, input);
  const def = await definitionForEdit(doc.document_code);
  await changeDocument(doc, a, { deleted_at: new Date().toISOString() });
  if (def) await updateDefinition(def, { active: false });
  await audit(a, "DOCUNET_DOCUMENT_DELETED", {}, doc.id, doc.current_revision_id);
  return { ok: true, documentId: doc.id };
}

export async function saveDocuNetCategoryCore(category = {}) {
  await access(true);
  const id = clean(category.id || category._id || category.categoryId, 80);
  const body = {
    title: clean(category.title || category.name, 160),
    description: clean(category.description, 1000),
    sort_order: Number(category.sortOrder || 0),
    active: category.active !== false,
    updated_at: new Date().toISOString()
  };
  if (!body.title) throw new Error("DOCUNET_CATEGORY_TITLE_REQUIRED");
  const rows = id
    ? await restRequest({ table: "docunet_categories", method: "PATCH", query: { id: `eq.${id}` }, body })
    : await restRequest({ table: "docunet_categories", method: "POST", body });
  return { ok: true, category: first(rows) || body };
}

export async function deleteDocuNetCategoryCore({ categoryId } = {}) {
  await access(true);
  await restRequest({
    table: "docunet_categories",
    method: "DELETE",
    query: { id: `eq.${clean(categoryId, 80)}` }
  });
  return { ok: true };
}

export async function searchDocuNetAuditCore() {
  await access(true);
  const rows = await restRequest({
    table: "docunet_audit_events",
    query: { select: "*", order: "created_at.desc", limit: 500 }
  });
  return {
    events: rows.map(r => ({
      ...r,
      eventType: r.event_type,
      createdAt: r.created_at,
      staffName: r.actor_name,
      staffEmail: r.actor_email
    }))
  };
}

export async function getDocuNetAdminPreviewCore({ documentId, revisionId } = {}) {
  return documentAccess(documentId, true, revisionId);
}

function published(doc, rev, def, a) {
  return applies(doc, a) && released(doc, rev, def);
}

function released(doc, rev, def) {
  return doc.publish_status === "PUBLISHED" && !doc.deleted_at &&
    controlledRevision(doc, rev) && doc.current_revision_id === rev.id && rev.revision_status === "PUBLISHED" &&
    (!rev.effective_date || rev.effective_date <= new Date().toISOString().slice(0, 10)) &&
    owned(def) && def.active === true && def.docunet_available === true && def.template_version === rev.revision;
}

async function resolveRevision(a, documentId, admin, revisionId) {
  const doc = await findDocument(documentId);
  if (admin) await definitionForEdit(doc.document_code);
  const rev = await findRevision(doc, (admin && revisionId) || doc.current_revision_id);
  if (!admin) {
    const def = (await defs([doc.document_code])).get(doc.document_code);
    if (!published(doc, rev, def, a)) throw new Error("DOCUNET_DOCUMENT_UNAVAILABLE");
    if (revisionId && rev.id !== revisionId) throw new Error("DOCUNET_REVISION_CHANGED_REFRESH");
  }
  return { doc, rev };
}

// Only after resolving the viewer grant. An index belongs to the exact bytes
// of a Creator revision. Legacy and separately uploaded PDFs open normally.
async function creatorPages(doc,rev){
  if(!/^[a-f0-9]{64}$/.test(rev.checksum_sha256||""))return {};
  try{
    const rows=await restRequest({table:"document_templates",query:{active:"eq.false",status:"eq.PUBLISHED",
      "payload->>source":"eq.SKANDI_CREATOR_V1","payload->receipt->>documentId":"eq."+doc.id,
      "payload->receipt->>revisionId":"eq."+rev.id,select:"idx:payload->receipt->editionIndex",limit:2}});
    const idx=rows?.[0]?.idx;
    if(rows?.length!==1||idx?.checksum!==rev.checksum_sha256||!idx.pages)return {};
    const pairs=Object.entries(idx.pages),starts=new Set(Object.values(idx.pages));
    if(starts.size!==pairs.length||!starts.has(1)||pairs.length<2||!Number.isInteger(doc.page_count)||
      pairs.some(([lang,p])=>!["en","sv","no","da","fi"].includes(lang)||!Number.isInteger(p)||p<1||p>doc.page_count))return {};
    return {editionPages:idx.pages};
  }catch(_){return {editionIndexUnavailable:true};}
}

async function documentAccess(documentId, admin = false, revisionId) {
  const session=await access(admin);
  const a = actor(session);
  const { doc, rev } = await resolveRevision(a, documentId, admin, revisionId);
  const id = doc.id;
  const signed = await storageCreateSignedReadUrl({
    bucket: rev.storage_bucket,
    path: rev.storage_path,
    expiresIn: 600
  });

  if (!admin) {
    const receipt = first(await restRequest({
      table: "docunet_receipts",
      query: {
        select: "*",
        document_id: `eq.${id}`,
        revision_id: `eq.${rev.id}`,
        staff_id: `eq.${a.skId || a.id}`,
        limit: 1
      }
    }));
    if (receipt) {
      await restRequest({
        table: "docunet_receipts",
        method: "PATCH",
        query: { id: `eq.${receipt.id}` },
        body: {
          last_viewed_at: new Date().toISOString(),
          view_count: Number(receipt.view_count || 0) + 1,
          updated_at: new Date().toISOString()
        }
      });
    } else {
      await restRequest({
        table: "docunet_receipts",
        method: "POST",
        body: {
          document_id: id,
          revision_id: rev.id,
          staff_id: a.skId || a.id,
          staff_name: a.name,
          staff_email: a.email || null,
          first_viewed_at: new Date().toISOString(),
          last_viewed_at: new Date().toISOString(),
          view_count: 1
        }
      });
    }
    await audit(a, "DOCUNET_VIEWED", {}, id, rev.id);
  }

  return {
    documentId: id,
    title: doc.title,
    code: doc.document_code,
    revisionId: rev.id,
    revision: rev.revision,
    revisionDate: rev.effective_date || "",
    pages: doc.page_count,
    requiresAcknowledgement: doc.requires_acknowledgement,
    isCritical: doc.is_critical,
    ...await creatorPages(doc,rev),
    preferredLanguage:clean(session.profile?.preferredLanguage||session.profile?.preferred_language||
      session.staff?.preferredLanguage||session.staff?.preferred_language||session.profile?.language||session.language,16),
    signedUrl: signed.signedUrl,
    expiresIn: 600
  };
}

export async function getDocuNetViewerBootstrapCore() {
  const s = await access(false);
  const a = actor(s);
  const rows = (await restRequest({
    table: "docunet_documents",
    query: {
      select: "*",
      publish_status: "eq.PUBLISHED",
      deleted_at: "is.null",
      order: "group_name.asc,title.asc",
      limit: 500
    }
  })).filter(d => applies(d, a));
  const rm = await revisionMap(rows);
  const dm = await defs(rows.map(x => x.document_code));
  const receipts = await restRequest({
    table: "docunet_receipts",
    query: {
      select: "document_id,revision_id,last_viewed_at,acknowledged_at",
      staff_id: `eq.${a.skId || a.id}`,
      limit: 1000
    }
  });
  const rec = new Map(receipts.map(r => [`${r.document_id}:${r.revision_id}`, r]));
  const documents = rows.filter(d => published(d, rm.get(d.current_revision_id), dm.get(d.document_code), a)).map(d => {
    const r = rm.get(d.current_revision_id);
    const receipt = r ? rec.get(`${d.id}:${r.id}`) : null;
    const ap = accessPolicy(dm.get(d.document_code));
    return {
      id: d.id,
      code: d.document_code,
      title: d.title,
      short: d.short_title || d.title,
      group: d.group_name || d.category_text || "Company Manuals",
      owner: d.owner,
      revisionId: r.id,
      revision: r.revision,
      revisionDate: r?.effective_date || "",
      status: "Active",
      updated: Boolean(r?.published_at && Date.parse(r.published_at) > Date.now() - 30 * 86400000),
      services: d.services,
      markets: d.markets,
      audiences: d.audiences,
      pages: d.page_count,
      summary: d.summary,
      searchText: r?.search_text || "",
      requiresAcknowledgement: d.requires_acknowledgement,
      isCritical: d.is_critical,
      acknowledgedAt: receipt?.acknowledged_at || null,
      viewedAt: receipt?.last_viewed_at || null,
      accessPolicy: ap
    };
  }).filter(d => d.accessPolicy.docunetAvailable !== false);
  return {
    session: a,
    documents,
    categories: [...new Set(documents.map(d => d.group))]
  };
}

export async function getDocuNetDocumentAccessCore({ documentId, revisionId } = {}) {
  return documentAccess(documentId, false, revisionId);
}

export async function acknowledgeDocuNetDocumentCore({ documentId, revisionId } = {}) {
  const a = actor(await access(false));
  if (!revisionId) throw new Error("DOCUNET_REVISION_REQUIRED");
  const { doc, rev } = await resolveRevision(a, documentId, false, revisionId);
  if (!doc.requires_acknowledgement) throw new Error("DOCUNET_ACKNOWLEDGEMENT_NOT_REQUIRED");
  const key = { document_id: `eq.${doc.id}`, revision_id: `eq.${rev.id}`, staff_id: `eq.${a.skId || a.id}` };
  const receipt = first(await restRequest({ table: "docunet_receipts", query: { select: "*", ...key, limit: 1 } }));
  if (!receipt?.last_viewed_at || !(receipt.view_count > 0)) throw new Error("DOCUNET_VIEW_REQUIRED_BEFORE_ACKNOWLEDGEMENT");
  const result = { ok: true, documentId: doc.id, revisionId: rev.id };
  if (receipt.acknowledged_at) return { ...result, acknowledgedAt: receipt.acknowledged_at };
  const now = new Date().toISOString();
  const saved = first(await restRequest({ table: "docunet_receipts", method: "PATCH",
    query: { ...key, id: `eq.${receipt.id}`, acknowledged_at: "is.null" },
    body: { acknowledged_at: now, acknowledgement_revision: rev.revision, updated_at: now } }));
  if (!saved?.acknowledged_at) throw new Error("DOCUNET_RECEIPT_CHANGED_REFRESH");
  await audit(a, "DOCUNET_ACKNOWLEDGED", { revision: rev.revision }, doc.id, rev.id);
  return { ...result, acknowledgedAt: saved.acknowledged_at };
}

// V12 controlled bucket administration. Raw files are NOT automatically approved staff documents.
// Every entry point authorizes staff on the server; never trust client-provided role/status.
function safeStoragePdfPath(value) {
  const path = clean(value, 900);
  if (!path || path.startsWith("/") || path.includes("\\") || path.includes("//") ||
      path.split("/").some(v => v === ".." || v === "." || !v) ||
      /[?#%\x00-\x1f]/.test(path) || !/^[a-z0-9_.@()\- /]+\.pdf$/i.test(path)) {
    throw new Error("DOCUNET_STORAGE_PDF_PATH_INVALID");
  }
  return path;
}
function standardPath(path) {
  return `supabase://${BUCKET}/${path}`;
}
async function referenceReport(path) {
  const [revisions, sessions, legal, current, prior, attachments, templates] = await Promise.all([
    restRequest({ table: "docunet_revisions", query: { select: "id,document_id,revision,revision_status,storage_path", storage_bucket: `eq.${BUCKET}`, storage_path: `eq.${path}`, limit: 100 } }),
    restRequest({ table: "docunet_upload_sessions", query: { select: "request_id,completed_at,expires_at", completed_at: "is.null", expires_at: `gt.${new Date().toISOString()}`, storage_bucket: `eq.${BUCKET}`, storage_path: `eq.${path}`, limit: 100 } }),
    restRequest({ table: "legal_policies", query: { select: "policy_id,status", pdf_file_url: `eq.${standardPath(path)}`, limit: 100 } }),
    restRequest({ table: "legal_policy_revisions", query: { select: "revision_id", "snapshot->>pdf_file_url": `eq.${standardPath(path)}`, limit: 1 } }),
    restRequest({ table: "legal_policy_revisions", query: { select: "revision_id", "previous_snapshot->>pdf_file_url": `eq.${standardPath(path)}`, limit: 1 } }),
    restRequest({ table: "document_attachments", query: { select: "id", storage_key: `in.("${path}","${BUCKET}/${path}","${standardPath(path)}")`, limit: 1 } }),
    restRequest({ table: "document_templates", query: { select: "id", file_url: `eq.${standardPath(path)}`, limit: 100 } })
  ]);
  const activeUploads = arr(sessions).filter(v => !v.completed_at && Date.parse(v.expires_at || "") > Date.now());
  return { revisions: arr(revisions), activeUploads, legal: arr(legal), history: [...current, ...prior], attachments: arr(attachments), templates: arr(templates) };
}
function assertNoExternalReferences(report) {
  if (report.legal.length || report.history.length || report.attachments.length || report.templates.length || report.activeUploads.length) {
    throw new Error("DOCUNET_STORAGE_REFERENCED_BY_OTHER_SYSTEM");
  }
}

// Fetch only link fields. A database page limit must never make older policy evidence look free.
async function linkRows(table, select, order, filters = {}) {
  const rows = [];
  for (let offset = 0; offset < 50000; offset += 500) {
    const page = await restRequest({ table, query: { select, order, ...filters, limit: 500, offset } });
    rows.push(...page);
    if (page.length < 500) return rows;
  }
  throw new Error("DOCUNET_REFERENCE_SCAN_INCOMPLETE");
}

export async function listDocuNetStorageCore({ prefix = "", search = "" } = {}) {
  await access(true);
  const match = lower(search).slice(0, 150);
  const start = clean(prefix, 400).replace(/^\/+|\/+$/g, "");
  if (start && (start.includes("..") || start.includes("\\") || /[?#%]/.test(start))) throw new Error("DOCUNET_STORAGE_PREFIX_INVALID");
  const folders = [start];
  const seenDirs = new Set();
  const files = [];
  const seenPaths = new Set();
  let truncated = false;
  while (folders.length) {
    if (seenDirs.size >= 200 || files.length >= 1000) { truncated = true; break; }
    const folder = folders.shift();
    if (seenDirs.has(folder)) continue;
    seenDirs.add(folder);
    if (folder.split("/").length > 10) { truncated = true; continue; }
    for (let offset = 0; offset < 1000; offset += 100) {
      const batch = await storageListObjects({ bucket: BUCKET, prefix: folder, limit: 100, offset });
      if (!Array.isArray(batch)) throw new Error("DOCUNET_STORAGE_LIST_INVALID");
      for (const obj of batch) {
        const name = clean(obj?.name, 600);
        if (!name) continue;
        const path = !folder || !name.startsWith(`${folder}/`) ? [folder, name].filter(Boolean).join("/") : name;
        if (!obj.id && !obj.metadata) {
          if (!folders.includes(path) && !seenDirs.has(path)) folders.push(path);
          continue;
        }
        if (!path.toLowerCase().endsWith(".pdf") || seenPaths.has(path)) continue;
        seenPaths.add(path);
        if (match && !path.toLowerCase().includes(match)) continue;
        const { size, mimeType, stamp } = storageFacts(obj);
        files.push({ path, name: path.split("/").pop(), bytes: size || 0, createdAt: obj.created_at || "", mimeType, objectStamp: stamp });
      }
      if (batch.length < 100) break;
      if (offset === 900) truncated = true;
    }
  }
  const [revisions, legal, history, attachments, templates, sessions] = await Promise.all([
    linkRows("docunet_revisions", "storage_path", "id.asc", { storage_bucket: `eq.${BUCKET}` }),
    linkRows("legal_policies", "pdf_file_url", "policy_id.asc", { pdf_file_url: "not.is.null" }),
    linkRows("legal_policy_revisions", "current:snapshot->>pdf_file_url,prior:previous_snapshot->>pdf_file_url", "revision_id.asc"),
    linkRows("document_attachments", "storage_key", "id.asc"),
    linkRows("document_templates", "file_url", "id.asc", { file_url: "not.is.null" }),
    linkRows("docunet_upload_sessions", "storage_path", "request_id.asc", {
      storage_bucket: `eq.${BUCKET}`, completed_at: "is.null", expires_at: `gt.${new Date().toISOString()}` })
  ]);
  const registeredPaths = new Set(revisions.map(r => r.storage_path));
  const legalPaths = new Set(legal.map(r => r.pdf_file_url));
  const historicPaths = new Set(history.flatMap(r => [r.current, r.prior]));
  const attachmentKeys = new Set(attachments.map(r => r.storage_key));
  const templatePaths = new Set(templates.map(r => r.file_url));
  const pending = new Set(sessions.map(r => r.storage_path));
  return {
    bucket: BUCKET, private: true, truncated,
    files: files.map(f => {
      const url = standardPath(f.path);
      const registered = registeredPaths.has(f.path);
      const reference = legalPaths.has(url) ? "Current legal policy" : historicPaths.has(url) ? "Legal policy history" :
        templatePaths.has(url) ? "Document template" :
        [url, f.path, `${BUCKET}/${f.path}`].some(k => attachmentKeys.has(k)) ? "Document attachment" :
        pending.has(f.path) ? "Upload in progress" : "";
      let valid = f.bytes > 0 && f.bytes <= 50 * 1024 * 1024 && lower(f.mimeType) === "application/pdf";
      try { safeStoragePdfPath(f.path); } catch { valid = false; }
      return { ...f, registered, revisionCount: registered ? 1 : 0,
        linkedElsewhere: !!reference, reference, canRegister: valid && !registered && !reference };
    })
  };
}

export async function getDocuNetStoragePreviewCore({ path } = {}) {
  await access(true);
  const source = safeStoragePdfPath(path);
  await storageGetObjectInfo({ bucket: BUCKET, path: source });
  const signed = await storageCreateSignedReadUrl({ bucket: BUCKET, path: source, expiresIn: 600 });
  return { path: source, title: source.split("/").pop(), signedUrl: signed.signedUrl, expiresIn: 600 };
}

export async function registerDocuNetStoredPdfCore({ path, objectStamp: stamp, metadata: raw } = {}) {
  const a = actor(await access(true));
  if (!stamp || typeof stamp !== "string") throw new Error("DOCUNET_STORAGE_CHANGED_REFRESH");
  return ingestDraft(a, metadata(raw), safeStoragePdfPath(path), stamp);
}

export async function renameDocuNetStorageObjectCore({ path, destinationPath } = {}) {
  const session = await access(true);
  const a = actor(session);
  const source = safeStoragePdfPath(path);
  const target = safeStoragePdfPath(destinationPath);
  if (source === target) throw new Error("DOCUNET_STORAGE_NO_RENAME_CHANGE");
  await storageGetObjectInfo({ bucket: BUCKET, path: source });
  const refs = await referenceReport(source);
  assertNoExternalReferences(refs);
  const targetRefs = await referenceReport(target);
  assertNoExternalReferences(targetRefs);
  if (targetRefs.revisions.length) {
    throw new Error("DOCUNET_STORAGE_DESTINATION_REFERENCED");
  }
  // Copy first, preserve the old object until the authoritative revision path has been updated.
  await storageCopyObject({ bucket: BUCKET, sourcePath: source, destinationPath: target });
  if (refs.revisions.length) {
    // One PostgREST update statement relinks every revision referencing this object.
    const changed = await restRequest({
      table: "docunet_revisions", method: "PATCH",
      query: { storage_bucket: `eq.${BUCKET}`, storage_path: `eq.${source}` },
      body: { storage_path: target, file_name: target.split("/").pop() }
    });
    if (changed.length !== refs.revisions.length) throw new Error("DOCUNET_STORAGE_REVISION_RELINK_INCOMPLETE_SOURCE_PRESERVED");
  }
  const remaining = await referenceReport(source);
  assertNoExternalReferences(remaining);
  if (remaining.revisions.length) throw new Error("DOCUNET_STORAGE_SOURCE_STILL_REFERENCED_CLEANUP_REQUIRED");
  // Storage removal is deliberately last; a cleanup failure leaves the copied file recoverable.
  await storageRemoveObjects({ bucket: BUCKET, paths: [source] });
  await audit(a, "DOCUNET_STORAGE_MOVED", { source, destination: target, revisionCount: refs.revisions.length }, refs.revisions[0]?.document_id || null, refs.revisions[0]?.id || null);
  return { ok: true, path: target, movedRevisions: refs.revisions.length };
}

export async function deleteDocuNetUnregisteredStorageObjectCore({ path } = {}) {
  const session = await access(true);
  const a = actor(session);
  const source = safeStoragePdfPath(path);
  const refs = await referenceReport(source);
  assertNoExternalReferences(refs);
  if (refs.revisions.length) throw new Error("DOCUNET_STORAGE_REVISION_MUST_BE_RETAINED");
  await storageGetObjectInfo({ bucket: BUCKET, path: source });
  await storageRemoveObjects({ bucket: BUCKET, paths: [source] });
  await audit(a, "DOCUNET_STORAGE_UNLINKED_PDF_DELETED", { path: source });
  return { ok: true, path: source };
}
