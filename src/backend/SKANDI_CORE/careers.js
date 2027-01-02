// /src/backend/SKANDI_CORE/careers.js
// SKANDI Careers Hub — B-011.1 canonical public recruiting/applicant core.

import {
  restRequest,
  rpcRequest,
  storageCreateSignedUploadUrl,
  storageCreateSignedReadUrl,
  storageGetObjectInfo,
  storageUploadBase64Object
} from "backend/SKANDI_CORE/supabaseServer";
import { createHash, randomBytes, randomInt, randomUUID, timingSafeEqual } from "crypto";

import { applicantAccessAvailable } from "backend/SKANDI_CORE/recruitingNotices";
import { vacancyStatus } from "backend/SKANDI_CORE/recruitingWorkflow";
import { notifyApplicationRecorded, notifyApplicantChallenge } from "backend/SKANDI_CORE/automationEmailEvents";

export const CAREERS_VERSION = "B-011.1";

const PRIVATE_BUCKET = "skandi-private-assets";
const CODE_TTL_MS = 15 * 60 * 1000;
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const UPLOAD_TTL_MS = 2 * 60 * 60 * 1000;
const MAX_APPLICATION_FILE_BYTES = 10 * 1024 * 1024;
const MAX_SIGNATURE_BYTES = 1536 * 1024;

const clean = (value, max = 6000) => String(value ?? "").trim().slice(0, max);
const lower = (value, max = 6000) => clean(value, max).toLowerCase();
const upper = (value, max = 6000) => clean(value, max).toUpperCase();
const arr = value => Array.isArray(value) ? value : [];
const obj = value => value && typeof value === "object" && !Array.isArray(value) ? value : {};
const first = (...values) => values.find(value => value !== undefined && value !== null && value !== "") ?? "";

function fail(code, publicMessage, status = 400) {
  const error = new Error(code);
  error.code = code;
  error.status = status;
  error.publicMessage = publicMessage || "The Careers request could not be completed.";
  throw error;
}

function sha(value) {
  return createHash("sha256").update(String(value ?? ""), "utf8").digest("hex");
}

async function candidateProfileForEmail(email) {
  return (await select("career_candidate_profiles", { email: `eq.${email}`, limit: "1" }))[0] || null;
}

async function ensureVerifiedCandidateProfile(email) {
  let profile = await candidateProfileForEmail(email);
  if (!profile) {
    const latest = (await select("career_applicant_accounts", {
      select: "first_name,last_name,phone,payload", email: `eq.${email}`, order: "created_at.desc", limit: "1"
    }))[0] || {};
    const now = new Date().toISOString();
    await restRequest({ table: "career_candidate_profiles", method: "POST", query: { on_conflict: "email" },
      prefer: "resolution=ignore-duplicates,return=representation", body: {
        email, first_name: clean(latest.first_name,120), last_name: clean(latest.last_name,120),
        phone: clean(latest.phone,80), preferred_base: clean(obj(latest.payload).preferredBase,180),
        email_verified_at: now, updated_at: now
      } });
    profile = await candidateProfileForEmail(email);
  }
  if (!profile?.id || !profile.email_verified_at) fail("CAREERS_PROFILE_UNAVAILABLE", "Your candidate profile could not be opened. Please try again.", 503);
  // Link legacy applications only after mailbox ownership has been verified.
  await patch("career_applicant_accounts", {email: `eq.${email}`, candidate_profile_id: "is.null"}, {candidate_profile_id: profile.id});
  return profile;
}

async function requireCandidateProfile(input = {}) {
  const session = await applicantSession(input.sessionToken);
  const profile = await candidateProfileForEmail(session.email);
  if (!profile?.id || !profile.email_verified_at || obj(session.row.payload).candidateProfileId !== profile.id) fail("CAREERS_SESSION_REQUIRED", "Sign in again to verify your candidate account.", 401);
  return { session, profile };
}

export async function saveApplicantProfileCore(input = {}) {
  const { profile } = await requireCandidateProfile(input);
  const firstName = clean(input.firstName,120), lastName = clean(input.lastName,120), phone = clean(input.phone,80);
  if (!firstName || !lastName || !phone) fail("CAREERS_PROFILE_REQUIRED_FIELDS", "First name, last name and phone are required.");
  const updated = await patch("career_candidate_profiles", { id: `eq.${profile.id}` }, {
    first_name:firstName, last_name:lastName, phone, preferred_base:clean(input.preferredBase,180), updated_at:new Date().toISOString()
  });
  if (!updated.length) fail("CAREERS_PROFILE_SAVE_FAILED", "Your profile was not saved. Please try again.");
  return getApplicantPortalDataCore(input);
}

function candidateReferences(applications) {
  return new Set(applications.flatMap(row => [row.id, row.applicant_id])
    .map(value => clean(value, 160)).filter(value => /^[A-Za-z0-9_-]+$/.test(value)));
}

function sameSecret(left, right) {
  if (!left || !right) return false;
  return timingSafeEqual(Buffer.from(sha(left), "hex"), Buffer.from(sha(right), "hex"));
}

function randomToken(bytes = 32) {
  return randomBytes(bytes).toString("hex");
}

function businessKey(prefix) {
  return `${prefix}-${Date.now()}-${randomUUID().slice(0, 8).toUpperCase()}`;
}

function normalizeEmail(value) {
  const email = lower(value, 254);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    fail("CAREERS_EMAIL_INVALID", "Enter a valid email address.");
  }
  return email;
}

function list(value, maxItems = 30, maxLength = 700) {
  const source = Array.isArray(value)
    ? value
    : typeof value === "string"
      ? value.split(/\r?\n|,/)
      : [];
  return source
    .map(item => clean(typeof item === "string" ? item : first(item?.title, item?.label, item?.name), maxLength))
    .filter(Boolean)
    .slice(0, maxItems);
}

function safeUrl(value) {
  const raw = clean(value, 5000);
  if (!raw) return "";
  try {
    const url = new URL(raw);
    return ["https:", "http:"].includes(url.protocol) ? url.href : "";
  } catch (_) {
    return "";
  }
}

function safeInternalPath(value) {
  const path = clean(value, 1200);
  if (!path.startsWith("/") || path.startsWith("//") || /[\x00-\x1F\x7F\\]/.test(path)) return "";
  return path;
}

function storageReference(bucket, path) {
  return `storage://${clean(bucket, 180)}/${clean(path, 3000).replace(/^\/+/, "")}`;
}

function parseStorageReference(value) {
  const raw = clean(value, 5000);
  const match = /^storage:\/\/([^/]+)\/(.+)$/i.exec(raw);
  return match ? { bucket: match[1], path: match[2] } : null;
}

async function select(table, query = {}) {
  const result = await restRequest({ table, method: "GET", query, prefer: "" });
  return Array.isArray(result) ? result : [];
}

async function insert(table, body) {
  const result = await restRequest({ table, method: "POST", body, prefer: "return=representation" });
  return Array.isArray(result) ? result[0] || null : result || null;
}

async function patch(table, query, body) {
  const result = await restRequest({ table, method: "PATCH", query, body, prefer: "return=representation" });
  return Array.isArray(result) ? result : [];
}

async function audit(action, entityId, payload = {}) {
  try {
    await restRequest({
      table: "career_audit_log",
      method: "POST",
      body: {
        action: clean(action, 120),
        entity_id: clean(entityId, 180) || null,
        actor_agent_user_id: null,
        actor_sk_id: null,
        payload: obj(payload),
        created_at: new Date().toISOString()
      },
      prefer: "return=minimal"
    });
  } catch (_) {}
}

function publicPosition(row = {},language="en") {
  const payload = obj(row.payload);
  const status=vacancyStatus(row);
  if(status!=="PUBLISHED")return null;
  const lang=lower(language,5).slice(0,2);
  const translation=obj(payload.translations?.[lang==="nb"?"no":lang]);

  return {
    id: clean(row.id, 100),
    positionId: clean(first(row.position_id, row.id), 160),
    title: clean(translation.title||row.title, 240),
    location: clean(first(payload.location, row.location), 240),
    category: clean(first(payload.category, payload.area, row.department), 180),
    contractType: clean(first(payload.contractType, payload.employmentType, row.employment_type), 120),
    level: clean(first(payload.level, payload.seniority), 120),
    workModel: clean(first(payload.workModel, payload.work_model), 120),
    deadline: clean(first(payload.deadline, payload.applicationDeadline), 40),
    summary: clean(first(translation.description,payload.summary, payload.shortDescription, row.description), 2200),
    description: clean(translation.description||row.description, 8000),
    salaryRange: clean(row.salary_range, 200),
    tags: list(payload.tags, 12, 100),
    responsibilities: list(first(payload.responsibilities, payload.whatYouWillDo), 30, 700),
    requirements: list(first(payload.requirements, payload.whatYouBring), 30, 700),
    benefits: list(first(payload.benefits, payload.whySkandi), 30, 700),
    featured: payload.featured === true,
    status
  };
}

function publicCareerSettings(rows = []) {
  const source = rows.find(row => clean(row.setting_key, 120) === "successfactors-recruiting") || rows[0] || {};
  const value = obj(source.setting_value);
  const publicValue = obj(first(value.public, obj(source.payload).public));
  return {
    heroEyebrow: clean(publicValue.heroEyebrow, 120),
    heroTitle: clean(publicValue.heroTitle, 240),
    heroCopy: clean(publicValue.heroCopy, 1200),
    talentPoolEnabled: publicValue.talentPoolEnabled !== false
  };
}

async function activePositionRow(positionId) {
  const id = clean(positionId, 160);
  if (!id) fail("CAREERS_POSITION_REQUIRED", "Select a current position before applying.");
  const rows = await select("career_positions", {
    select: "*",
    active: "eq.true",
    order: "updated_at.desc",
    limit: "500"
  });
  const row = rows.find(item => clean(item.position_id, 160) === id || clean(item.id, 160) === id);
  const mapped = row ? publicPosition(row) : null;
  if (!row || !mapped) fail("CAREERS_POSITION_NOT_AVAILABLE", "This position is no longer available.");
  return { row, mapped };
}

// A slow status lookup must not take down the vacancy list. An inconclusive
// result permits a retry, never the creation of an unchecked challenge.
async function accessStatus(language, timeoutMs, issuing=false){
  let timer;
  try {
    return await Promise.race([
      applicantAccessAvailable(language,{issuing}),
      new Promise(resolve=>{timer=setTimeout(()=>resolve(null),timeoutMs);})
    ]);
  } finally {clearTimeout(timer);}
}
export async function getPublicCareerDataCore({language="en"}={}) {
  const [positionRows, settingsRows, accessAvailable] = await Promise.all([
    select("career_positions", { select: "*", active: "eq.true", order: "created_at.desc", limit: "500" }),
    select("career_settings", { select: "setting_key,setting_value,payload,updated_at", order: "updated_at.desc", limit: "50" }),
    accessStatus(language,2500)
  ]);

  const positions = positionRows.map(row=>publicPosition(row,language)).filter(Boolean);

  return {
    ok: true,
    source: "SUPABASE_CAREERS",
    accessAvailable,
    version: CAREERS_VERSION,
    positions,
    settings: publicCareerSettings(settingsRows),
    counts: {
      open: positions.length,
      bases: [...new Set(positions.map(item => item.location).filter(Boolean))].length,
      areas: [...new Set(positions.map(item => item.category).filter(Boolean))].length
    },
    generatedAt: new Date().toISOString()
  };
}

function safeFileName(value) {
  const name = clean(value, 220)
    .replace(/[^\w.\- ]+/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^\.+/, "");
  return name || `document-${randomUUID().slice(0, 8)}`;
}

function validateApplicationFile(file = {}) {
  const fileName = safeFileName(file.fileName || file.name);
  const sizeBytes = Number(file.sizeBytes || file.size || 0);
  const mimeType = lower(file.mimeType || file.type, 180);
  const extension = (fileName.split(".").pop() || "").toLowerCase();
  const allowedExtensions = new Set(["pdf", "doc", "docx"]);
  const allowedMime = new Set([
    "",
    "application/pdf",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/octet-stream"
  ]);

  if (!allowedExtensions.has(extension) || !allowedMime.has(mimeType)) {
    fail("CAREERS_FILE_TYPE_INVALID", "Resume and cover-letter files must be PDF, DOC or DOCX.");
  }
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0 || sizeBytes > MAX_APPLICATION_FILE_BYTES) {
    fail("CAREERS_FILE_SIZE_INVALID", "Each application document must be 10 MB or smaller.");
  }

  return {
    kind: upper(file.kind, 30) === "COVER" ? "COVER" : "CV",
    fileName,
    mimeType: mimeType || "application/octet-stream",
    sizeBytes
  };
}

export async function prepareCareerApplicationUploadsCore(input = {}) {
  const {session, profile} = await requireCandidateProfile(input);
  const email = session.email;
  if (normalizeEmail(input.email) !== email) fail("CAREERS_EMAIL_MISMATCH", "Use your verified candidate email.", 403);
  const { mapped: position } = await activePositionRow(input.positionId);
  const files = arr(input.files).map(validateApplicationFile).slice(0, 2);

  if (!files.some(file => file.kind === "CV")) fail("CAREERS_CV_REQUIRED", "Resume / CV is required.");

  const today = new Date().toISOString().slice(0, 7).replace("-", "/");
  const emailHash = sha(email);
  const expiresAt = new Date(Date.now() + UPLOAD_TTL_MS).toISOString();
  const uploads = [];

  for (const file of files) {
    const uploadId = businessKey("APPFILE");
    const storagePath = `careers/applications/${today}/${randomUUID()}-${file.fileName}`;
    const signed = await storageCreateSignedUploadUrl({ bucket: PRIVATE_BUCKET, path: storagePath, upsert: false });

    await insert("career_application_files", {
      title: file.fileName,
      status: "UPLOAD_PENDING",
      payload: {
        kind: file.kind,
        bucket: PRIVATE_BUCKET,
        storagePath,
        mimeType: file.mimeType,
        sizeBytes: file.sizeBytes,
        expiresAt,
        emailHash,
        candidateProfileId: profile.id,
        positionId: position.positionId
      },
      entity_id: uploadId,
      member_id: null,
      body: null,
      file_url: storageReference(PRIVATE_BUCKET, storagePath),
      active: true,
      updated_at: new Date().toISOString()
    });

    uploads.push({
      uploadId,
      kind: file.kind,
      fileName: file.fileName,
      method: "PUT",
      contentType: file.mimeType,
      signedUrl: signed.signedUrl,
      expiresAt
    });
  }

  return { ok: true, version: CAREERS_VERSION, uploads };
}

async function verifiedApplicationUpload(uploadId, { emailHash, positionId, candidateProfileId } = {}) {
  const id = clean(uploadId, 180);
  const row = (await select("career_application_files", {
    select: "*",
    entity_id: `eq.${id}`,
    active: "eq.true",
    limit: "1"
  }))[0];

  if (!row) fail("CAREERS_UPLOAD_NOT_FOUND", "An application upload could not be verified.");

  const payload = obj(row.payload);
  if (row.status !== "UPLOAD_PENDING" || payload.emailHash !== emailHash || payload.candidateProfileId !== candidateProfileId || clean(payload.positionId, 160) !== clean(positionId, 160)) {
    fail("CAREERS_UPLOAD_OWNERSHIP_MISMATCH", "The uploaded document does not belong to this application.");
  }
  if (new Date(clean(payload.expiresAt, 80)).getTime() < Date.now()) {
    fail("CAREERS_UPLOAD_EXPIRED", "The application upload expired. Choose the file again.");
  }

  const info = await storageGetObjectInfo({ bucket: clean(payload.bucket, 180), path: clean(payload.storagePath, 3000) });
  const actualSize = Number(info?.metadata?.size ?? info?.metadata?.contentLength ?? info?.size ?? 0);

  if (!Number.isFinite(actualSize) || actualSize<=0 || actualSize>MAX_APPLICATION_FILE_BYTES || actualSize !== Number(payload.sizeBytes)) {
    fail("CAREERS_UPLOAD_SIZE_MISMATCH", "An uploaded application document failed verification.");
  }

  return { row, payload };
}

export async function submitCareerApplicationCore(input = {}) {
  const application = obj(input);
  const { session, profile } = await requireCandidateProfile(application);
  const email = session.email;
  if (normalizeEmail(application.email) !== email) fail("CAREERS_EMAIL_MISMATCH", "Use your verified candidate email.", 403);
  const firstName = clean(application.firstName, 120);
  const lastName = clean(application.lastName, 120);
  const phone = clean(application.phone, 80);

  if (!firstName || !lastName || !phone) {
    fail("CAREERS_APPLICATION_REQUIRED_FIELDS", "First name, last name, email and phone are required.");
  }
  if (application.consent !== true) {
    fail("CAREERS_APPLICATION_CONSENT_REQUIRED", "Recruitment data consent is required.");
  }

  const { mapped: position,row:opening } = await activePositionRow(application.positionId);
  const emailHash = sha(email);
  const verifiedUploads = [];

  for (const upload of arr(application.uploads).slice(0, 2)) {
    const verified = await verifiedApplicationUpload(upload.uploadId, { emailHash, positionId: position.positionId, candidateProfileId: profile.id });
    verifiedUploads.push({
      kind: upper(upload.kind, 30) === "COVER" ? "COVER" : clean(verified.payload.kind, 30),
      ...verified
    });
  }

  const cv = verifiedUploads.find(item => item.kind === "CV");
  if (!cv) fail("CAREERS_CV_REQUIRED", "Resume / CV is required.");
  const cover = verifiedUploads.find(item => item.kind === "COVER") || null;

  const applicantId = businessKey("CAND");
  const appliedAt = new Date().toISOString();
  const fileSummary = verifiedUploads.map(item => ({
    uploadId: clean(item.row.entity_id, 180),
    kind: item.kind,
    fileName: clean(item.row.title, 240),
    storagePath: clean(item.payload.storagePath, 3000),
    bucket: clean(item.payload.bucket, 180),
    mimeType: clean(item.payload.mimeType, 180),
    sizeBytes: Number(item.payload.sizeBytes || 0)
  }));

  await insert("career_applicant_accounts", {
    applicant_id: applicantId,
    candidate_profile_id: profile.id,
    submission_key: clean(cv.row.entity_id,180),
    wix_member_id: null,
    position_id: position.positionId,
    first_name: firstName,
    last_name: lastName,
    email,
    phone,
    status: "APPLIED",
    resume_url: storageReference(cv.payload.bucket, cv.payload.storagePath),
    cover_letter_url: cover ? storageReference(cover.payload.bucket, cover.payload.storagePath) : null,
    payload: {
      ...(opening.payload?.review?.approvedBy?{applicationRequisition:opening.payload.requisition}:{}),
      applicationLanguage:clean(application.language,10),
      positionTitle: position.title,
      preferredBase: clean(application.preferredBase, 180),
      earliestStartDate: clean(application.startDate, 40),
      motivation: clean(application.motivation, 8000),
      source: clean(application.source, 180),
      applicationFiles: fileSummary,
      ...(application.talentPool===true?{talentPoolConsentAt:appliedAt}:{}),
      consentAt: appliedAt,
      appliedAt,
      sourceSystem: "SKANDI_CAREERS_HUB"
    },
    created_at: appliedAt,
    updated_at: appliedAt
  });

  for (const item of verifiedUploads) {
    await patch("career_application_files", { id: `eq.${item.row.id}` }, {
      status: "UPLOADED",
      member_id: applicantId,
      payload: { ...item.payload, applicantId, uploadedAt: appliedAt },
      updated_at: appliedAt
    });
  }

  await patch("career_candidate_profiles", {id: `eq.${profile.id}`}, {first_name:firstName,last_name:lastName,phone,preferred_base:clean(application.preferredBase,180),updated_at:appliedAt});
  await audit("PUBLIC_APPLICATION_SUBMITTED", applicantId, { positionId: position.positionId, status: "APPLIED" });
  await notifyApplicationRecorded({ applicationId:applicantId, positionId:position.positionId, email, language:application.language });

  return {
    ok: true,
    applicationId: applicantId,
    applicantId,
    positionId: position.positionId,
    status: "APPLIED",
    message: "Application received. Keep your applicant email available for portal access."
  };
}

function genericAccessMessage() {
  return "Check your inbox for a Careers access code. If it doesn’t arrive, contact Careers.";

}

export async function requestApplicantPortalCodeCore(input = {}) {
  const email = normalizeEmail(input.email);
  // Independent of the address, registration and previous delivery history.
  // Preserve any still-valid code on a system-wide outage.
  if(await accessStatus(input.language,9000,true)!==true){
    return {ok:false,code:"CAREERS_ACCESS_UNAVAILABLE",message:"New access codes are temporarily unavailable."};
  }
  const applicants = await select("career_applicant_accounts", {
    select: "id,applicant_id,email,status,created_at",
    email: `eq.${email}`,
    order: "created_at.desc",
    limit: "50"
  });

  const recent = await select("career_applicant_access_codes", {
    select: "id", member_id: `eq.${email}`, created_at: `gte.${new Date(Date.now()-60*60*1000).toISOString()}`, limit:"5"
  });
  if (recent.length >= 5) return { ok:true, queued:true, message:genericAccessMessage() };

  const existing = await select("career_applicant_access_codes", {
    select: "*",
    member_id: `eq.${email}`,
    active: "eq.true",
    order: "created_at.desc",
    limit: "10"
  });

  const newestAt = existing[0]?.created_at ? new Date(existing[0].created_at).getTime() : 0;
  if (newestAt && Date.now() - newestAt < 60_000) {
    return { ok: true, queued: true, message: genericAccessMessage() };
  }

  if (existing.length) {
    await patch("career_applicant_access_codes", { member_id: `eq.${email}`, active: "eq.true" }, {
      status: "SUPERSEDED",
      active: false,
      updated_at: new Date().toISOString()
    });
  }

  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const salt = randomToken(16);
  const codeHash = sha(`${salt}:${code}`);
  const expiresAt = new Date(Date.now() + CODE_TTL_MS).toISOString();

  await insert("career_applicant_access_codes", {
    title: "Applicant portal access",
    entity_id: codeHash,
    member_id: email,
    status: "PENDING",
    body: null,
    file_url: null,
    active: true,
    payload: {
      salt,
      expiresAt,
      attempts: 0,
      maxAttempts: 5,
      applicantIds: applicants.map(item => clean(item.applicant_id, 160)).filter(Boolean),
      registration: applicants.length === 0,
      requestedAt: new Date().toISOString()
    },
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString()
  });

  // The access code only enters the verified private trigger. Never persist it
  // as readable mailbox text or include delivery state in a public response.
  const providerStatus = await notifyApplicantChallenge({
    email, code, codeHash, applicantId: applicants[0]?.applicant_id || "", registration: applicants.length === 0, language: input.language
  });
  await audit("APPLICANT_ACCESS_CODE_REQUESTED", sha(email).slice(0, 24), { providerStatus });
  return { ok: true, queued: true, message: genericAccessMessage() };
}

export async function verifyApplicantPortalCodeCore(input = {}) {
  const email = normalizeEmail(input.email);
  const code = clean(input.code, 20);

  if (!/^\d{6}$/.test(code)) {
    return { ok: false, code: "CAREERS_ACCESS_CODE_INVALID", error: "The access code is invalid or expired." };
  }

  const row = (await select("career_applicant_access_codes", {
    select: "*",
    member_id: `eq.${email}`,
    active: "eq.true",
    status: "eq.PENDING",
    order: "created_at.desc",
    limit: "1"
  }))[0];

  if (!row) return { ok: false, code: "CAREERS_ACCESS_CODE_INVALID", error: "The access code is invalid or expired." };

  const payload = obj(row.payload);
  // Serialize attempts and consumption in the database. A concurrent wrong
  // guess counts toward the same five-attempt budget; a code is used once.
  const valid = await rpcRequest({functionName:"consume_career_applicant_code",body:{
    p_id:row.id,p_expected_hash:sha(`${clean(payload.salt,200)}:${code}`)
  }});
  if (valid!==true) return {ok:false,code:"CAREERS_ACCESS_CODE_INVALID",error:"The access code is invalid or expired."};

  await patch("career_applicant_sessions", { member_id: `eq.${email}`, active: "eq.true" }, {
    status: "SUPERSEDED",
    active: false,
    updated_at: new Date().toISOString()
  });

  const profile = await ensureVerifiedCandidateProfile(email);
  const sessionToken = randomToken(32);
  const sessionHash = sha(sessionToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();

  await insert("career_applicant_sessions", {
    title: "Applicant portal session",
    entity_id: sessionHash,
    member_id: email,
    status: "ACTIVE",
    body: null,
    file_url: null,
    active: true,
    payload: { expiresAt, candidateProfileId:profile.id, createdAt: new Date().toISOString() },
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString()
  });

  await audit("APPLICANT_PORTAL_LOGIN", sha(email).slice(0, 24), { ok: true });

  return { ok: true, sessionToken, expiresAt };
}

async function applicantSession(sessionToken) {
  const token = clean(sessionToken, 300);
  if (!token) fail("CAREERS_SESSION_REQUIRED", "Sign in to the applicant portal again.", 401);

  const tokenHash = sha(token);
  const row = (await select("career_applicant_sessions", {
    select: "*",
    entity_id: `eq.${tokenHash}`,
    active: "eq.true",
    status: "eq.ACTIVE",
    limit: "1"
  }))[0];

  if (!row) fail("CAREERS_SESSION_INVALID", "Your applicant session expired. Sign in again.", 401);

  const payload = obj(row.payload);
  if (!payload.expiresAt || new Date(payload.expiresAt).getTime() < Date.now()) {
    await patch("career_applicant_sessions", { id: `eq.${row.id}` }, {
      status: "EXPIRED",
      active: false,
      updated_at: new Date().toISOString()
    });
    fail("CAREERS_SESSION_INVALID", "Your applicant session expired. Sign in again.", 401);
  }

  return { row, email: normalizeEmail(row.member_id) };
}

export async function logoutApplicantPortalSessionCore(input = {}) {
  const session = await applicantSession(input.sessionToken);
  await patch("career_applicant_sessions", { id: `eq.${session.row.id}` }, {
    status: "LOGGED_OUT",
    active: false,
    updated_at: new Date().toISOString()
  });
  return { ok: true };
}

function applicantApplication(row = {}, positionMap = new Map()) {
  const payload = obj(row.payload);
  const position = positionMap.get(clean(row.position_id, 160)) || {};
  return {
    applicationId: clean(first(row.applicant_id, row.id), 160),
    positionId: clean(row.position_id, 160),
    positionTitle: clean(first(payload.positionTitle, position.title, "SKANDI opportunity"), 240),
    location: clean(first(position.location, payload.preferredBase), 180),
    stage: clean(first(row.status, "Application received"), 100),
    status: clean(first(row.status, "Active"), 100),
    createdAt: clean(row.created_at, 80),
    updatedAt: clean(row.updated_at, 80)
  };
}

function publicPortalMessage(row = {}) {
  const payload = obj(row.payload);
  return {
    id: clean(row.id, 100),
    direction: clean(row.direction, 40),
    subject: clean(row.subject, 300),
    body: clean(row.body, 6000),
    createdAt: clean(first(row.received_at, row.created_at), 80),
    type: clean(payload.type, 100)
  };
}

function packetSummary(row = {}, documentCount = 0) {
  const payload = obj(row.payload);
  return {
    packetId: clean(first(row.packet_id, row.id), 160),
    title: clean(first(payload.title, payload.packetTitle, "Applicant documents"), 240),
    status: clean(first(row.status, "Pending"), 100),
    dueAt: clean(first(payload.dueAt, payload.due_at), 80),
    packetType: clean(first(payload.packetType, payload.type, "Document request"), 120),
    documentCount,
    createdAt: clean(row.created_at, 80)
  };
}

export async function getApplicantPortalDataCore(input = {}) {
  const { session, profile } = await requireCandidateProfile(input);
  const applications = await select("career_applicant_accounts", {
    select: "*",
    candidate_profile_id: `eq.${profile.id}`,
    order: "created_at.desc",
    limit: "50"
  });

  const applicant = { candidateId:profile.id, firstName:clean(profile.first_name,120),lastName:clean(profile.last_name,120),email:session.email,phone:clean(profile.phone,80),preferredBase:clean(profile.preferred_base,180) };
  if (!applications.length) return {ok:true,version:CAREERS_VERSION,applicant,applications:[],documentRequests:[],messages:[],generatedAt:new Date().toISOString()};

  const positionRows = await select("career_positions", {
    select: "position_id,title,location,department,employment_type,payload",
    order: "updated_at.desc",
    limit: "500"
  });
  const positionMap = new Map(positionRows.map(row => [clean(row.position_id, 160), row]));
  const applicantIds = candidateReferences(applications);
  const candidateFilter = `in.(${[...applicantIds].join(",")})`;

  const [packetRows, documentRows, messageRows, onboardingRows, interviews] = await Promise.all([
    select("career_document_packets", { select: "*", candidate_id: candidateFilter, order: "updated_at.desc", limit: "1000" }),
    select("career_documents", {
      select: "document_id,candidate_id,verification_status,payload,updated_at",
      candidate_id: candidateFilter,
      order: "updated_at.desc",
      limit: "1000"
    }),
    select("career_mailbox_messages", {
      select: "id,message_key,candidate_id,direction,subject,body,received_at,payload,created_at",
      candidate_id: candidateFilter,
      order: "created_at.desc",
      limit: "500"
    }),
    select("career_onboarding_tasks",{select:"candidate_id,task_name,status,payload",candidate_id:candidateFilter,order:"created_at.asc",limit:"1000"}),
    select("career_interviews",{select:"id,candidate_id,interview_type,scheduled_at,status,updated_at,payload",candidate_id:candidateFilter,status:"eq.SCHEDULED",scheduled_at:"gt."+new Date().toISOString(),order:"scheduled_at.asc",limit:100})
  ]);

  const relatedPackets = packetRows.filter(row => applicantIds.has(clean(row.candidate_id, 160)));
  const relatedDocuments = documentRows.filter(row => applicantIds.has(clean(row.candidate_id, 160)));

  const documentCountByCandidate = new Map();
  relatedDocuments.forEach(row => {
    const key = clean(row.candidate_id, 160);
    documentCountByCandidate.set(key, (documentCountByCandidate.get(key) || 0) + 1);
  });

  const messages = messageRows
    .filter(row => applicantIds.has(clean(row.candidate_id, 160)))
    .filter(row => {
      const payload = obj(row.payload);
      return payload.portalVisible === true || upper(payload.visibility, 40) === "APPLICANT";
    })
    .filter(row => upper(obj(row.payload).type, 80) !== "APPLICANT_ACCESS_CODE")
    .map(publicPortalMessage);

   return {
    ok: true,
    version: CAREERS_VERSION,
    applicant,
    applications: applications.map(row => ({
      ...applicantApplication(row,positionMap),
      interviews:/^(rejected|withdrawn|hired)$/i.test(row.status)?[]:interviews.filter(i=>i.candidate_id===row.id&&i.payload?.invitation).map(i=>({
        id:i.id,revision:i.updated_at,type:clean(i.interview_type,80),scheduledAt:i.scheduled_at,
        duration:Number(i.payload.duration)||45,place:clean(i.payload.place,500),response:clean(i.payload.response?.status,32)
      })),
      onboarding:upper(row.status,40)==="HIRED"?onboardingRows.filter(task=>candidateReferences([row]).has(clean(task.candidate_id,160))&&obj(task.payload).applicantVisible===true).map(task=>({title:clean(task.task_name,180),status:clean(task.status,40)})):[]
    })),
    documentRequests: relatedPackets.map(row =>
      packetSummary(row, documentCountByCandidate.get(clean(row.candidate_id, 160)) || 0)
    ),
    messages,
    generatedAt: new Date().toISOString()
  };
}

export async function respondToInterviewCore(input={}){
  const {profile}=await requireCandidateProfile(input);
  const id=clean(input.id,40),status=upper(input.status,30),availability=clean(input.availability,500);
  if(!/^[a-f0-9-]{36}$/i.test(id)||!["CONFIRMED","RESCHEDULE"].includes(status)||status==="RESCHEDULE"&&!availability)
    fail("INTERVIEW_RESPONSE_REQUIRED","Confirm or suggest alternate times with a time zone.");
  const [interview]=await select("career_interviews",{id:"eq."+id,status:"eq.SCHEDULED",limit:1});
  const [candidate]=interview?.payload?.invitation?await select("career_applicant_accounts",{select:"id,status",id:"eq."+interview.candidate_id,candidate_profile_id:"eq."+profile.id,limit:1}):[];
  if(!candidate||/^(rejected|withdrawn|hired)$/i.test(candidate.status)||interview.updated_at!==input.revision||Date.parse(interview.scheduled_at)<=Date.now())
    fail("INTERVIEW_UNAVAILABLE","Reopen the current interview invitation.",409);
  const now=new Date().toISOString();
  const saved=await patch("career_interviews",{id:"eq."+id,updated_at:"eq."+interview.updated_at,status:"eq.SCHEDULED"},
    {payload:{...interview.payload,response:{status,availability:status==="RESCHEDULE"?availability:"",at:now}},updated_at:now});
  if(!saved.length)fail("INTERVIEW_CHANGED","Refresh your applications before replying.",409);
  await audit("INTERVIEW_RESPONSE",id,{status});
  return {ok:true};
}

async function signedDocumentUrl(row = {}) {
  const direct = safeUrl(row.file_url);
  if (direct) return direct;

  const payload = obj(row.payload);
  const storage = parseStorageReference(row.file_url) || (
    payload.storagePath ? {
      bucket: clean(payload.bucket || PRIVATE_BUCKET, 180),
      path: clean(payload.storagePath, 3000)
    } : null
  );

  if (!storage?.path) return "";

  try {
    const signed = await storageCreateSignedReadUrl({
      bucket: storage.bucket || PRIVATE_BUCKET,
      path: storage.path,
      expiresIn: 900,
      download: false
    });
    return signed.signedUrl || "";
  } catch (_) {
    return "";
  }
}

async function publicCareerDocument(row = {}) {
  const payload = obj(row.payload);
  return {
    id: clean(row.id, 100),
    documentId: clean(first(row.document_id, row.id), 160),
    title: clean(first(row.title, payload.title, "Applicant document"), 240),
    documentType: clean(first(row.document_type, payload.documentType, "Document"), 120),
    status: clean(first(row.verification_status, "PENDING"), 100),
    fileUrl: await signedDocumentUrl(row),
    bodyHtml: clean(first(payload.bodyHtml, payload.body_html), 30000),
    instructions: clean(payload.instructions, 3000),
    action: clean(payload.action||"SIGN",30)
  };
}

async function packetAuthorization(input = {}) {
  const sessionToken = clean(input.sessionToken, 300);
  const packetId = clean(input.packetId, 180);
  const directEmail = input.email ? normalizeEmail(input.email) : "";
  const directToken = clean(input.token, 500);

  let session = null;
  let applications = [];

  if (sessionToken) {
    const access=await requireCandidateProfile({sessionToken});
    session=access.session;
    applications = await select("career_applicant_accounts", {
      select: "id,applicant_id,email,first_name,last_name,phone",
      candidate_profile_id: `eq.${access.profile.id}`,
      limit: "50"
    });
  }

  let packet = null;

  if (packetId) {
    packet = (await select("career_document_packets", {
      select: "*",
      packet_id: `eq.${packetId}`,
      limit: "1"
    }))[0] || null;

    if (!packet) {
      packet = (await select("career_document_packets", {
        select: "*",
        id: `eq.${packetId}`,
        limit: "1"
      }))[0] || null;
    }
  } else if (directToken) {
    packet = (await select("career_document_packets", {
      select: "*",
      access_token: `eq.${directToken}`,
      limit: "1"
    }))[0] || null;
  }

  if (!packet) fail("CAREERS_DOCUMENT_PACKET_NOT_FOUND", "The document request could not be found.", 404);

  if (session) {
    if (!candidateReferences(applications).has(clean(packet.candidate_id, 160))) {
      fail("CAREERS_DOCUMENT_ACCESS_DENIED", "This document request does not belong to your applicant session.", 403);
    }
  } else {
    if (!directToken || !directEmail) {
      fail("CAREERS_DOCUMENT_ACCESS_REQUIRED", "Enter the document email and access token.", 401);
    }
    const expires = Date.parse(obj(packet.payload).accessTokenExpiresAt || "");
    if (!sameSecret(directToken, packet.access_token) ||
        !Number.isFinite(expires) || expires <= Date.now() ||
        lower(packet.email, 254) !== directEmail) {
      fail("CAREERS_DOCUMENT_ACCESS_DENIED", "The document email and access token do not match or the link expired. Sign in to the applicant portal.", 403);
    }
    applications = await select("career_applicant_accounts", {
      select: "id,applicant_id,email,first_name,last_name,phone", email: `eq.${directEmail}`, limit: "50"
    });
    if (!candidateReferences(applications).has(clean(packet.candidate_id, 160))) {
      fail("CAREERS_DOCUMENT_ACCESS_DENIED", "The document request does not belong to this applicant.", 403);
    }
  }

  const candidate=applications.find(row=>candidateReferences([row]).has(clean(packet.candidate_id,160)));
  if (!candidate) fail("CAREERS_DOCUMENT_ACCESS_DENIED","This document request does not belong to your applicant account.",403);
  return { packet, session, candidate, candidateFilter:`in.(${[...candidateReferences([candidate])].join(",")})`, email: session?.email || directEmail };
}

async function documentsForPacket(auth) {
  const packet=auth.packet;
  const payload = obj(packet.payload);
  const rows = await select("career_documents", {
    select: "*",
    candidate_id: auth.candidateFilter,
    order: "created_at.asc",
    limit: "100"
  });

  const requestedIds = new Set(list(first(payload.documentIds, payload.document_ids), 100, 180));
  const selected = requestedIds.size
    ? rows.filter(row =>
        requestedIds.has(clean(row.document_id, 180)) ||
        requestedIds.has(clean(row.id, 180))
      )
    : rows.filter(row=>obj(row.payload).applicantVisible===true);

  return Promise.all(selected.filter(row=>obj(row.payload).applicantVisible!==false).map(publicCareerDocument));
}

export async function getCareerDocumentPacketCore(input = {}) {
  const auth = await packetAuthorization(input);
  const docs = await documentsForPacket(auth);
  const candidate=auth.candidate;

  const payload = obj(auth.packet.payload);

  return {
    ok: true,
    version: CAREERS_VERSION,
    packet: {
      packetId: clean(first(auth.packet.packet_id, auth.packet.id), 160),
      title: clean(first(payload.title, payload.packetTitle, "Applicant Document Review"), 240),
      instructions: clean(first(payload.instructions, "Review the assigned document and complete the requested acknowledgement."), 4000),
      status: clean(auth.packet.status, 100),
      documents: docs
    },
    identity: {
      firstName: clean(candidate.first_name, 120),
      lastName: clean(candidate.last_name, 120),
      email: auth.email,
      phone: clean(candidate.phone, 80)
    }
  };
}

async function requestedUploadDocument(input) {
  const auth=await packetAuthorization(input);
  if(!auth.session)fail("CAREERS_SESSION_REQUIRED","Sign in to upload requested documents.",401);
  const documents=await documentsForPacket(auth);
  const document=documents.find(doc=>doc.documentId===clean(input.documentId,180));
  if(!document||document.action!=="UPLOAD"||!["REQUESTED","REJECTED"].includes(upper(document.status,40)))fail("CAREERS_UPLOAD_REQUEST_CLOSED","This document request is not open for upload.",409);
  return {auth,document};
}

export async function prepareCareerRequestedUploadCore(input={}) {
  const {auth,document}=await requestedUploadDocument(input);
  const file=validateApplicationFile(input.file||{});
  const uploadId=businessKey("REQUESTFILE"),storagePath=`careers/requested/${auth.candidate.id}/${randomUUID()}-${file.fileName}`;
  const expiresAt=new Date(Date.now()+UPLOAD_TTL_MS).toISOString();
  const signed=await storageCreateSignedUploadUrl({bucket:PRIVATE_BUCKET,path:storagePath,upsert:false});
  await insert("career_application_files",{title:file.fileName,entity_id:uploadId,status:"UPLOAD_PENDING",member_id:auth.candidate.applicant_id,active:true,file_url:storageReference(PRIVATE_BUCKET,storagePath),
    payload:{purpose:"REQUESTED_DOCUMENT",candidateId:auth.candidate.id,documentId:document.documentId,packetId:auth.packet.packet_id,bucket:PRIVATE_BUCKET,storagePath,mimeType:file.mimeType,sizeBytes:file.sizeBytes,expiresAt},updated_at:new Date().toISOString()});
  return {ok:true,uploadId,documentId:document.documentId,packetId:auth.packet.packet_id,signedUrl:signed.signedUrl,contentType:file.mimeType,method:"PUT"};
}

export async function completeCareerRequestedUploadCore(input={}) {
  const {auth,document}=await requestedUploadDocument(input);
  const upload=(await select("career_application_files",{entity_id:`eq.${clean(input.uploadId,180)}`,status:"eq.UPLOAD_PENDING",active:"eq.true",limit:"1"}))[0];
  const p=obj(upload?.payload);
  if(!upload||p.purpose!=="REQUESTED_DOCUMENT"||p.candidateId!==auth.candidate.id||p.documentId!==document.documentId||p.packetId!==auth.packet.packet_id||Date.parse(p.expiresAt)<=Date.now()||p.bucket!==PRIVATE_BUCKET||!clean(p.storagePath,3000).startsWith(`careers/requested/${auth.candidate.id}/`))fail("CAREERS_UPLOAD_OWNERSHIP_MISMATCH","The upload could not be verified.",403);
  const info=await storageGetObjectInfo({bucket:p.bucket,path:p.storagePath});
  const actualSize=Number(info?.metadata?.size??info?.metadata?.contentLength??info?.size??0);
  if(!Number.isFinite(actualSize)||actualSize<=0||actualSize>MAX_APPLICATION_FILE_BYTES||actualSize!==Number(p.sizeBytes))fail("CAREERS_UPLOAD_SIZE_MISMATCH","The uploaded file could not be verified.");
  const stored=(await select("career_documents",{id:`eq.${document.id}`,candidate_id:auth.candidateFilter,limit:"1"}))[0];
  if(!stored||!["REQUESTED","REJECTED"].includes(upper(stored.verification_status,40)))fail("CAREERS_UPLOAD_REQUEST_CLOSED","The document request is no longer open.",409);
  const now=new Date().toISOString();
  const saved=await patch("career_documents",{id:`eq.${stored.id}`,verification_status:`eq.${stored.verification_status}`,updated_at:`eq.${stored.updated_at}`},{file_url:storageReference(p.bucket,p.storagePath),verification_status:"SUBMITTED",payload:{...obj(stored.payload),fileName:clean(upload.title,240),submittedAt:now},updated_at:now});
  if(!saved.length)fail("CAREERS_UPLOAD_REQUEST_CHANGED","The document request changed. Refresh the portal.",409);
  await patch("career_application_files",{id:`eq.${upload.id}`,status:"eq.UPLOAD_PENDING"},{status:"UPLOADED",updated_at:now});
  await patch("career_document_packets",{id:`eq.${auth.packet.id}`},{status:"IN_PROGRESS",updated_at:now});
  await audit("APPLICANT_DOCUMENT_UPLOADED",document.documentId,{packetId:auth.packet.packet_id});
  return {ok:true,documentId:document.documentId,status:"SUBMITTED",message:"Document submitted for HR review."};
}

export async function submitCareerDocumentExecutionCore(input = {}) {
  const auth = await packetAuthorization(input);
  const docs = await documentsForPacket(auth);
  const documentId = clean(input.documentId, 180);
  const document = docs.find(item => item.documentId === documentId || item.id === documentId);

  if (!document) fail("CAREERS_DOCUMENT_NOT_FOUND", "The selected applicant document could not be found.", 404);
  if(document.action!=="SIGN"||["ACKNOWLEDGED","VERIFIED","NOT_APPROVED","REJECTED"].includes(upper(document.status,40))) fail("CAREERS_DOCUMENT_DECISION_CLOSED","This document has already been reviewed.",409);
  if (input.electronicConsent !== true) {
    fail("CAREERS_DOCUMENT_CONSENT_REQUIRED", "Electronic consent is required.");
  }

  const signatureName = clean(input.signatureName, 240);
  if (!signatureName) fail("CAREERS_DOCUMENT_SIGNATURE_NAME_REQUIRED", "Typed legal signature is required.");
  if(upper(obj(auth.packet.payload).packetType,40)==="EMPLOYMENT_OFFER"){
    const name=value=>clean(value,240).normalize("NFKC").replace(/\s+/g," ").toLowerCase();
    if(!auth.session||input.relationship!=="Applicant"||name(signatureName)!==name([auth.candidate.first_name,auth.candidate.last_name].join(" ")))fail("CAREERS_OFFER_SIGNATURE_INVALID","Sign in as the applicant and use your legal name.",403);
  }

  const decision = input.decision === "notApproved" ? "NOT_APPROVED" : "ACKNOWLEDGED";
  const signatureImageData = clean(input.signatureImageData, 2_500_000);

  if (input.hasSignature !== true || !/^data:image\/png;base64,/i.test(signatureImageData)) {
    fail("CAREERS_DOCUMENT_SIGNATURE_REQUIRED", "Drawn signature is required.");
  }

  const executedAt = new Date().toISOString();
  const signaturePath = `careers/signatures/${clean(auth.packet.candidate_id, 120)}/${randomUUID()}.png`;

  await storageUploadBase64Object({
    bucket: PRIVATE_BUCKET,
    path: signaturePath,
    dataBase64: signatureImageData,
    mimeType: "image/png",
    maxBytes: MAX_SIGNATURE_BYTES,
    upsert: false
  });

  const acknowledgement = await rpcRequest({functionName:"record_career_document_decision",body:{
    p_candidate_id:auth.candidate.id,p_packet_id:auth.packet.id,p_document_id:document.id,p_decision:decision,
    p_signature_path:storageReference(PRIVATE_BUCKET,signaturePath),p_comment:clean(input.comment,6000),
    p_signature_name:signatureName,p_relationship:clean(input.relationship,120),p_email:auth.email
  }});
  if(acknowledgement?.ok!==true)fail("CAREERS_DOCUMENT_DECISION_CHANGED","The document request changed or expired. Refresh the portal.",409);

  await audit("APPLICANT_DOCUMENT_EXECUTED", document.documentId, {
    packetId: clean(first(auth.packet.packet_id, auth.packet.id), 160),
    decision
  });

  return {
    ok: true,
    acknowledgementId: acknowledgement.acknowledgementId,
    documentId: document.documentId,
    status: decision,
    message: decision === "ACKNOWLEDGED"
      ? "Document acknowledgement recorded."
      : "Your decision was recorded."
  };
}

export async function getCareerPublicFormsCore() {
  const rows = await select("document_templates", {
    select: "*",
    active: "eq.true",
    order: "updated_at.desc",
    limit: "500"
  });

  const forms = [];

  for (const row of rows) {
    const payload = obj(row.payload);
    const scopes = list(first(payload.scope, payload.audience, payload.portals), 20, 120)
      .map(value => upper(value, 120));

    const careerPublic =
      payload.careerPublic === true ||
      payload.publicCareers === true ||
      scopes.some(value => ["CAREERS", "RECRUITING", "APPLICANT", "APPLICANTS"].includes(value));

    if (!careerPublic) continue;

    let fileUrl = safeUrl(row.file_url);
    if (!fileUrl) {
      const storage = parseStorageReference(row.file_url) || (
        payload.storagePath
          ? { bucket: clean(payload.bucket || PRIVATE_BUCKET, 180), path: clean(payload.storagePath, 3000) }
          : null
      );

      if (storage?.path) {
        try {
          fileUrl = (await storageCreateSignedReadUrl({
            bucket: storage.bucket || PRIVATE_BUCKET,
            path: storage.path,
            expiresIn: 900,
            download: false
          })).signedUrl || "";
        } catch (_) {}
      }
    }

    forms.push({
      id: clean(row.id, 100),
      code: clean(first(payload.code, row.entity_id, row.id), 120),
      title: clean(first(row.title, payload.title, "Career form"), 240),
      category: clean(first(payload.category, "Careers"), 120),
      summary: clean(first(payload.summary, row.body), 1800),
      allowBlankFill: payload.allowBlankFill === true && Boolean(safeInternalPath(payload.onlinePath)),
      onlinePath: safeInternalPath(payload.onlinePath),
      allowBlankDownload: payload.allowBlankDownload === true && Boolean(fileUrl),
      fileUrl,
      officialSourceUrl: safeUrl(payload.officialSourceUrl)
    });
  }

  return { ok: true, version: CAREERS_VERSION, documents: forms };
}
