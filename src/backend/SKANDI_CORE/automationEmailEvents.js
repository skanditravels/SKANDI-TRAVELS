// Private event bindings for the existing Wix Automation actions. No public web
// method. A missing release profile always means off, never a fallback recipient.
import { createHash } from "crypto";
import { members } from "@wix/members";
import { customTrigger, automationsV2 } from "@wix/automations";
import { automationEmailAction } from "@wix/automations-email-actions";
import { auth } from "@wix/essentials";
import { secrets } from "wix-secrets-backend.v2";
import { SITE_MAP, APP_ROUTES } from "public/siteMap";
import { restRequest } from "backend/SKANDI_CORE/supabaseServer";
import { EMAIL_PLATFORM } from "backend/SKANDI_CORE/automationEmailConfig";
import { compileAutomationEmailContent } from "backend/SKANDI_CORE/automationEmailTemplates";

const secret = auth.elevate(secrets.getSecretValue);
const member = auth.elevate(members.getMember);
const getLive = auth.elevate(automationsV2.getAutomation);
const getRevision = auth.elevate(automationsV2.getAutomationRevision);
const getSettings = auth.elevate(automationEmailAction.getAutomationEmailAction);
const getContent = auth.elevate(automationEmailAction.getEmailContent);
const runTrigger = auth.elevate(customTrigger.runTrigger);
const guid = v => typeof v === "string" && /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i.test(v);
const sha = text => createHash("sha256").update(text).digest("hex");
function website(path) {
  check(typeof path === "string" && /^\/(?!\/)/.test(path));
  return new URL(path, EMAIL_PLATFORM.siteUrl).href;
}
const mail = v => String(v || "").trim().toLowerCase();
const plain = v => typeof v === "string" && v.trim() === v && v.length > 0 && v.length <= 220 &&
  !/[<>{}\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(v);
function check(ok) {
  if (!ok) throw new Error("EMAIL_BINDING_UNVERIFIED");
}
async function readOne(table, query, select) {
  const rows = await restRequest({ table, method: "GET", query: { ...query, select, limit: 2 }, prefer: "" });
  check(rows?.length === 1);
  return rows[0];
}
async function release(key) {
  let value;
  try { value = await secret("SKANDI_EMAIL_" + key); } catch (_) { return null; }
  const raw = typeof value === "string" ? value : value?.value || value?.secretValue || value?.secret?.value;
  if (!raw) return null;
  const profile = JSON.parse(raw);
  if (profile?.ready !== true) return null;
  check(profile.siteId === EMAIL_PLATFORM.siteId && profile.workflow === key &&
    profile.singleMarketApproved === true && typeof profile.market === "string" && /^[A-Z]{2}$/.test(profile.market) &&
    plain(profile.legalName) && plain(profile.postalAddress) && plain(profile.locale) &&
    guid(profile.automationId) && guid(profile.actionId) && guid(profile.senderDetailsId) &&
    /^\d+$/.test(profile.revision) && /^[a-f0-9]{64}$/.test(profile.contentHash));
  return profile;
}

// One direct action only. Never reuse a signup split, owner notification or a
// preinstalled workflow. A changed provider revision or editor body needs review.
async function verifyRoute(p, compiled, customEmail) {
  const { automationId, actionId } = p;
  const live = await getLive(automationId);
  const row = live?.automation || live;
  check((row?._id || row?.id) === automationId && !row.draftInfo && !row.archived && row.origin === "USER" &&
    row.configuration?.status === "ACTIVE" && String(row.revision) === p.revision);
  const { automation } = await getRevision(automationId, { revision: p.revision, fields: ["OVERRIDE_SCHEMA"] });
  check((automation?._id || automation?.id) === automationId && String(automation.revision) === p.revision);
  const { trigger, rootActionIds, actions, status } = automation.configuration;
  const step = actions?.[actionId];
  check(status === "ACTIVE" && trigger?.triggerKey === "wix_automations-custom_trigger" &&
    guid(trigger.automationConfigMapping?.hookId) && !trigger.filters?.length &&
    rootActionIds?.length === 1 && rootActionIds[0] === actionId && Object.keys(actions).length === 1 &&
    step?.type === "APP_DEFINED" && step.appDefinedInfo?.actionKey === "triggered-emails");
  const fields = trigger.overrideSchema?.properties;
  const recipientKey = customEmail ? "recipientEmail" : "contactId";
  check([recipientKey, "eventId", ...compiled.requiredPlaceholders].every(k => fields?.[k]?.type === "string"));
  check(customEmail ? fields.recipientEmail.format === "email" : fields.contactId.identityType === "contact");
  const { automationEmailAction: settings } = await getSettings({ automationId, actionId });
  check(settings?.emailType === compiled.emailType && settings.senderDetailsId === p.senderDetailsId);
  check(compiled.emailType === "BUSINESS_TRANSACTIONAL"
    ? guid(p.topicId) && settings.notificationTopicId === p.topicId
    : compiled.emailType === "BUSINESS_CRITICAL" && !settings.notificationTopicId && !p.topicId);
  const to = settings.recipients;
  if (customEmail) {
    const list = to.customOptions?.audiences;
    const entries = list?.[0]?.audienceProviderData?.participants;
    check(to.recipientType === "CUSTOM" && list?.length === 1 &&
      list[0].audienceProviderId === "explicitData_triggerMainContact" && entries?.length === 1 &&
      entries[0].type === "EMAIL" && entries[0].value === '{{var("recipientEmail")}}');
  } else {
    check(to.recipientType === "TRIGGER_CONTACT" && to.triggerContactOptions?.contactIdPath === "contactId");
  }
  const { content } = await getContent({ automationId, actionId });
  const markup = JSON.parse(content.composer.composerDataJson).mjml;
  check(content.editorType === "MJML" && content.emailSubject === compiled.content.emailSubject &&
    content.emailPreheader === compiled.content.emailPreheader && typeof markup === "string" &&
    sha(markup) === p.contentHash && !markup.includes("{{"));
  const referenced = new Set([...markup.matchAll(/\$\{([^}]+)\}/g)].map(m => m[1]));
  check(referenced.size === compiled.requiredPlaceholders.length && compiled.requiredPlaceholders.every(k => referenced.has(k)));
  return trigger.automationConfigMapping.hookId;
}

async function verifiedContact(id, expectedEmail) {
  check(guid(id));
  const m = await member(id, { fieldsets: ["FULL"] });
  check(m?._id === id && m.status === "APPROVED" && guid(m.contactId) &&
    (!expectedEmail || mail(m.loginEmail) === mail(expectedEmail)));
  return m.contactId;
}

// No guest, legacy email-only match, staff case, chat transcript or private
// note is a valid customer notification source.
async function caseRecipient(key, event) {
  const { caseId, messageId, status, changedAt } = event;
  check(/^case_[a-f0-9]{32}$/.test(caseId));
  const row = await readOne("customer_support_cases", { case_id: "eq." + caseId },
    "case_id,member_id,wix_member_id,email,status,payload,updated_at,source");
  const ref = row.payload?.caseRef;
  check(row.case_id === caseId && row.wix_member_id && row.member_id === row.wix_member_id &&
    !!row.email && row.payload?.requesterType === "CUSTOMER" &&
    !/whatsapp|internal|helpdesk/i.test([row.source,row.payload.sourceChannel].join(" ")) &&
    /^SKS-\d{4}-\d{7}-[A-Z0-9]{1,3}$/.test(ref) && row.status === status);
  if (messageId) {
    check(/^[\w-]{1,160}$/.test(messageId));
    const msg = await readOne("customer_support_messages", { case_id: "eq." + caseId, message_id: "eq." + messageId },
      "case_id,message_id,sender_type,channel,payload");
    check(msg.case_id === caseId && msg.message_id === messageId && msg.channel !== "internal" &&
      msg.payload?.private === false && msg.payload.kind === "public" &&
      msg.sender_type === (key === "SUPPORT_AGENT_REPLY" ? "agent" : "customer"));
  } else {
    check(changedAt && Date.parse(changedAt) === Date.parse(row.updated_at));
  }
  return { contactId: await verifiedContact(row.wix_member_id, row.email),
    caseReference: ref, caseStatus: status, time: row.updated_at,
    actionUrl: website(APP_ROUTES.myProfile + "?section=support&view=cases") };
}

async function applicationRecipient(key, event, profile) {
  check(/^CAND-\d{13}-[A-F0-9]{8}$/.test(event.applicationId));
  const applicant = await readOne("career_applicant_accounts", { applicant_id: "eq." + event.applicationId },
    "applicant_id,status,email,position_id");
  check(applicant.applicant_id === event.applicationId && applicant.status === "APPLIED" &&
    applicant.position_id === event.positionId && mail(applicant.email) === event.email);
  if (key === "RECRUITING_APPLICATION_RECEIVED") {
    return { recipientEmail: mail(applicant.email), applicationRef: event.applicationId, actionUrl: website(APP_ROUTES.careers) };
  }
  // An explicitly designated reviewer must still have access to this position.
  check(guid(profile.reviewerId) && profile.positionIds?.includes(applicant.position_id) &&
    Array.isArray(profile.positionIds) && profile.locale === "en-US");
  const staff = await readOne("agent_users", { id: "eq." + profile.reviewerId },
    "id,wix_member_id,contact_id,corporate_email_address,active,authorized,portal_access,permission_keys");
  check(staff.id === profile.reviewerId && staff.active === true && staff.authorized === true &&
    staff.portal_access === true && !!staff.corporate_email_address && Array.isArray(staff.permission_keys) &&
    staff.permission_keys.some(v => ["recruiting.read","recruiting.manage","careers.read","careers.manage"].includes(v)));
  const contactId = await verifiedContact(staff.wix_member_id, staff.corporate_email_address);
  check(contactId === staff.contact_id);
  return { contactId, reference: applicant.applicant_id, actionUrl: website(SITE_MAP.successFactors) };
}

// Use the existing delivery and private Careers tables. A database without
// a unique conflict target rejects the claim. A timeout never permits replay.
async function claim(key, id, careers) {
  const table = careers ? "career_mailbox_messages" : "customer_notifications";
  const column = careers ? "message_key" : "notification_id";
  const payload = { workflow: key, deliveryState: "DISPATCHING", portalVisible: false };
  const body = careers
    ? { message_key: id, candidate_id: null, direction: "OUTBOUND", subject: "Recruiting notification",
        body: "Delivery record", payload, created_at: new Date().toISOString() }
    : { notification_id: id, member_id: null, wix_member_id: null, title: "Service email", type: "SERVICE_EMAIL",
        message: "Delivery record", entity_type: "EMAIL", entity_id: id, read: true, payload };
  const rows = await restRequest({ table, method: "POST", query: { on_conflict: column }, body,
    prefer: "resolution=ignore-duplicates,return=representation" });
  if (Array.isArray(rows) && !rows.length) return null;
  check(rows?.length === 1 && rows[0].id && rows[0][column] === id);
  return async state => {
    const saved = await restRequest({ table, method: "PATCH",
      query: { id: "eq." + rows[0].id, [column]: "eq." + id },
      body: { payload: { ...payload, deliveryState: state, updatedAt: new Date().toISOString() } } });
    check(saved?.length === 1 && saved[0].payload?.deliveryState === state);
  };
}

async function notify(key, eventKey, resolve, { careers = false, staff = false, email = false } = {}) {
  let finish, attempted = false, accepted = false;
  try {
    const profile = await release(key);
    if (!profile) return "NOT_CONFIGURED";
    const compiled = compileAutomationEmailContent({ workflowKey: key, audience: staff ? "EMPLOYEE" : "CUSTOMER", packageLocale: profile.locale });
    const triggerId = await verifyRoute(profile, compiled, email);
    const eventId = sha([EMAIL_PLATFORM.siteId, key, eventKey].join("|"));
    finish = await claim(key, eventId, careers);
    if (!finish) return "ALREADY_CLAIMED";
    const data = await resolve(profile);
    const source = { ...data, legalName: profile.legalName, postalAddress: profile.postalAddress,
      privacyUrl: EMAIL_PLATFORM.privacyPolicyUrl, supportUrl: website(staff ? SITE_MAP.staffLogin : SITE_MAP.support),
      greeting: profile.greeting };
    const payload = { eventId };
    if (email) {
      check(/^[^\s@<>{}]+@[^\s@<>{}]+\.[^\s@<>{}]+$/.test(data.recipientEmail));
      payload.recipientEmail = data.recipientEmail;
    } else {
      check(guid(data.contactId));
      payload.contactId = data.contactId;
    }
    for (const field of compiled.requiredPlaceholders) {
      let value = source[field];
      if (field === "time") value = new Intl.DateTimeFormat(profile.locale, {
        dateStyle:"medium", timeStyle:"short", timeZone:"UTC"
      }).format(new Date(value)) + " UTC";
      check(plain(value));
      if (field.endsWith("Url")) check(new URL(value).origin === new URL(EMAIL_PLATFORM.siteUrl).origin);
      payload[field] = value;
    }
    attempted = true;
    await runTrigger({triggerId, payload});
    accepted = true;
    await finish("TRIGGER_ACCEPTED");
    return "TRIGGER_ACCEPTED";
  } catch (_) {
    const status = accepted ? "ACCEPTED_AUDIT_UNCONFIRMED" : attempted ? "REQUIRES_REVIEW" : "BLOCKED";
    if (finish && !accepted) { try { await finish(status); } catch (_) { /* Claim remains reserved. */ } }
    console.warn("[SKANDI][Email]", key, status);
    return status;
  }
}

export async function notifySupportEvent(event) {
  const { caseId, messageId, previous, status, changedAt, kind } = event;
  const closed = s => ["solved","closed"].includes(s);
  let key;
  if (kind === "created" && status === "open" && messageId) key = "SUPPORT_CASE_CREATED";
  if (kind === "reply" && status === "open" && messageId) key = "SUPPORT_AGENT_REPLY";
  if (kind === "status" && changedAt && previous !== status && !messageId &&
      ["open","on-hold","pending","closed","solved"].includes(status)) {
    if (closed(previous) && closed(status)) return "SUPPRESSED";
    key = closed(status) ? "SUPPORT_CASE_CLOSED" : closed(previous) ? "SUPPORT_REOPENED" : "SUPPORT_CASE_UPDATED";
  }
  if (!key) return "SUPPRESSED";
  const revision = kind === "created" ? "open" : messageId || changedAt;
  return notify(key, caseId + "/" + revision, () => caseRecipient(key,event));
}

export async function notifyApplicationRecorded(event) {
  const options = { careers: true };
  return Promise.all(["RECRUITING_APPLICATION_RECEIVED","HIRING_APPLICATION"].map(key =>
    notify(key, event.applicationId, p => applicationRecipient(key,event,p),
      { ...options, staff:key === "HIRING_APPLICATION", email:key === "RECRUITING_APPLICATION_RECEIVED" })));
}

export async function notifyApplicantChallenge({ email, code, codeHash, applicantId, registration = false }) {
  return notify("RECRUITING_ACCESS", codeHash, async () => {
    check(/^\d{6}$/.test(code) && /^[a-f0-9]{64}$/.test(codeHash) && mail(email) === email);
    const row = await readOne("career_applicant_access_codes", { member_id:"eq." + email, active:"eq.true" },
      "member_id,entity_id,active,status,payload");
    const p = row.payload;
    check(row.member_id === email && row.active === true && row.status === "PENDING" &&
      row.entity_id === codeHash && plain(p?.salt) && sha(p.salt + ":" + code) === codeHash &&
      Number.isInteger(p.attempts) && p.attempts >= 0 && p.attempts < p.maxAttempts &&
      Array.isArray(p.applicantIds) && (registration === true ? p.registration === true && p.applicantIds.length === 0 && !applicantId : Boolean(applicantId) && p.applicantIds.includes(applicantId)) &&
      Date.parse(p.expiresAt) > Date.now());
    return { recipientEmail: email, applicantCode: code };
  }, { careers:true, email:true });
}

export async function notifyTravelPoints(event, readAccount) {
  return notify("CLUB_POINTS_UPDATE", event.transactionId, async () => {
    const { transactionId, memberId, wixMemberId, accountId, bookingId } = event;
    check(guid(wixMemberId) && /^[\w:-]{1,180}$/.test(transactionId));
    const ledger = await readOne("skandi_points_ledger", { transaction_id:"eq." + transactionId },
      "transaction_id,member_id,wix_member_id,booking_id,type,status,amount");
    check(ledger.transaction_id === transactionId && ledger.member_id === memberId && ledger.wix_member_id === wixMemberId &&
      ledger.booking_id === bookingId && ledger.status === "POSTED" && ledger.type === "TRAVEL_EARN" &&
      Number.isSafeInteger(ledger.amount) && ledger.amount > 0);
    const account = await readAccount();
    check((account?._id || account?.id) === accountId && Number.isSafeInteger(account.points?.balance));
    return { contactId: await verifiedContact(wixMemberId), clubPoints: String(account.points.balance),
      clubPointsChange: "+" + ledger.amount, actionUrl: website(APP_ROUTES.myProfile + "?section=club&view=activity") };
  });
}
