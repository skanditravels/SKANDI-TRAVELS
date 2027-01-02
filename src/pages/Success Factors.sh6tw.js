// /src/pages/Success Factors.sh6tw.js
// SKANDI SuccessFactors v12 — canonical single-bootstrap and persisted dashboard actions.
// UI source: supplied SAP/Fiori SuccessFactors V9 generation.
// SuccessFactors owns Employee/HR, Organization, Recruiting, Performance/Learning, Badge and Access diagnostics.
// Payroll remains separate. Time requests use the existing MyRoster service.

import wixLocation from "wix-location";
import { authentication } from "wix-members-frontend";
import { APP_ROUTES, SITE_MAP } from "public/siteMap";
import {
  employeeCentral,
  completeRecruitingOnboarding,
  issueRecruitingOffer,
  prepareRecruitingOnboarding,
  createEmployee,
  createRecruitingDocumentPacket,
  detectRecruitingHistoryGaps,
  duplicateRecruitingPosition,
  exportRecruitingAudit,
  generateEmployeeSkId,
  getBadgeControl,
  getEmployeeWorkspace,
  getManagerCandidates,
  getOrgStructureBootstrap,
  getRecruitingBootstrap,
  getSuccessFactorsDirectory,
  provisionEmployeeWixMember,
  provisionStaffOrganization,
  publishRecruitingPosition,
  requestRecruitingDocument,
  resendRecruitingDocumentPacket,
  retryRecruitingHireAutomation,
  resolveRecruitingGap,
  saveBadgeControl,
  saveRecruitingCandidate,
  saveRecruitingHistory,
  saveRecruitingInterview,
  saveRecruitingOnboardingTask,
  saveRecruitingPosition,
  saveRecruitingSettings,
  saveRecruitingTraining,
  saveRecruitingVetting,
  saveSuccessFactorsSelfProfile,
  suggestSuccessFactorsAddress,
  saveSuccessFactorsPortalState,
  scheduleRecruitingMaintenance,
  setEmployeeActive,
  testRecruitingIntegrations,
  updateEmployee,
  updateRecruitingCandidateStage,
  getRecruitingFile,
  getRecruitingPacketReview,
  verifyRecruitingDocument,
  verifyRecruitingHistory
} from "backend/SKANDI_CORE/orgStructure.web";

const EMBED_ID = "#staffHrEmbed";
const CHILD_SOURCES = new Set(["SKANDI_HR_STAFF", "SKANDI_SUCCESSFACTORS"]);
const PARENT_SOURCE = "SKANDI_WIX_PARENT";
let portalBootstrapCache = null;
let portalBootstrapInFlight = null;
let hrBootstrapInFlight = null;
let orgBootstrapCache = null;
let orgBootstrapInFlight = null;
let signingOut = false;
let portalMutationChain = Promise.resolve();

function send(type, payload = {}) {
  if (signingOut && type !== "INTRANET_SIGNED_OUT" && type !== "INTRANET_ERROR") return;
  $w(EMBED_ID).postMessage({
    source: PARENT_SOURCE,
    type,
    payload: payload || {},
    timestamp: new Date().toISOString()
  });
}

function cleanError(error) {
  const message = String(error?.message || error?.details?.applicationError?.description || "").trim();
  return {
    code: String(error?.code || error?.details?.applicationError?.code || "HR_ACTION_FAILED"),
    message: message && message.length <= 420 ? message : "The SuccessFactors action could not be completed."
  };
}

function employeeInput(item = {}) {
  const result = {
    ...item,
    agentUserId: item.agentUserId || item.recordId || item.id || ""
  };
  // An unrelated tab does not contain these fields. Omitting them preserves
  // the existing account and photo rather than sending empty replacements.
  const has = (key) => Object.prototype.hasOwnProperty.call(item, key);
  if (["corporateEmail", "corporateEmailAddress", "workEmail", "companyEmail", "email"].some(has)) {
    result.corporateEmail = item.corporateEmail || item.corporateEmailAddress || item.workEmail || item.companyEmail || item.email || "";
  }
  if (has("badgePhotoUrl") || has("photoUrl")) result.badgePhotoUrl = item.badgePhotoUrl || item.photoUrl || "";
  return result;
}

function organizationInput(item = {}, agentUserId = "") {
  return {
    agentUserId: agentUserId || item.agentUserId || item.recordId || item.id || "",
    skId: item.skId || item.skID || "",
    countryCode: item.countryCode || item.employmentCountry || item.taxCountry || "",
    baseCode: item.baseCode || item.assignedBaseId || "",
    roleId: item.roleId || item.jobCode || "",
    managerAgentUserId: item.managerAgentUserId || "",
    accessRole: item.accessRole || "",
    permissionPresetId: item.permissionPresetId || item.permissionPreset || "",
    effectiveFrom: item.effectiveFrom || "",
    reason: item.reason || "SuccessFactors V9 Employee Central"
  };
}

function orgCatalogPayload(bootstrap = {}) {
  const catalog = bootstrap.catalog || {};
  return {
    ok: true,
    companyCode: "SK01",
    departments: catalog.departments || [],
    bases: catalog.bases || [],
    roles: catalog.roles || [],
    accessRoles: catalog.accessRoles || [],
    permissionPresets: catalog.permissionPresets || [],
    roleBaseRules: catalog.roleBaseRules || [],
    countries: catalog.countryRules || [],
    countryRules: catalog.countryRules || [],
    baseJurisdictions: catalog.baseJurisdictions || [],
    roleRequirements: catalog.roleRequirements || [],
    audit: bootstrap.assignments || [],
    smartLogicVersion: "B-011.30-V9"
  };
}

function normalizePortalBootstrapFromHr(data = {}) {
  if (!data.portal || data.portal.ok !== true || !data.portal.profile) {
    throw new Error("The Success Factors page and backend must both be updated to v12.");
  }
  return data.portal;
}

async function ensureOrgBootstrap({ refresh = false } = {}) {
  if (!refresh && orgBootstrapCache) return orgBootstrapCache;
  if (orgBootstrapInFlight) return orgBootstrapInFlight;

  orgBootstrapInFlight = getOrgStructureBootstrap({})
    .then((data) => {
      orgBootstrapCache = data;
      return data;
    })
    .finally(() => {
      orgBootstrapInFlight = null;
    });

  return orgBootstrapInFlight;
}

async function ensurePortalBootstrap({ refresh = false } = {}) {
  if (!refresh && portalBootstrapCache) return portalBootstrapCache;
  if (portalBootstrapInFlight) return portalBootstrapInFlight;

  portalBootstrapInFlight = ensureOrgBootstrap({ refresh })
    .then((data) => {
      const portal = normalizePortalBootstrapFromHr(data);
      portalBootstrapCache = portal;
      return portal;
    })
    .finally(() => {
      portalBootstrapInFlight = null;
    });

  return portalBootstrapInFlight;
}

async function sendPortalBootstrap({ refresh = false } = {}) {
  await portalMutationChain;
  const data = await ensurePortalBootstrap({ refresh });
  send("INTRANET_BOOTSTRAP", data);
  return data;
}

async function sendHrBootstrap({ refreshPortal = false } = {}) {
  if (hrBootstrapInFlight) return hrBootstrapInFlight;

  hrBootstrapInFlight = (async () => {
    const data = await ensureOrgBootstrap({ refresh: refreshPortal });
    const portal = normalizePortalBootstrapFromHr(data);
    portalBootstrapCache = portal;
    if (portal?.hrAccess?.read !== true && portal?.hrAccess?.recruiting !== true) {
      send("HR_SESSION", { authorized: false, canManage: false });
      return false;
    }
    const staff = Array.isArray(data.staff) ? data.staff : [];
    const active = staff.filter((item) => item?.active !== false && !/inactive|terminated|archived|former|offboard/i.test(String(item?.employmentStatus || item?.status || "")));
    const archive = staff.filter((item) => !active.includes(item));

    send("HR_SESSION", { authorized: true, canManage: data?.session?.canManageHr === true });
    send("HR_BOOTSTRAP", {
      authorized: true,
      canManage: data?.session?.canManageHr === true,
      staff: active,
      archive,
      organization: data.assignments || [],
      selectedId: "",
      reports: { goals: [], qualifications: [], expiries: [], training: [], compliance: [] },
      access: { roles: data.catalog?.accessRoles || [], permissionCatalog: data.catalog?.permissionPresets || [], portalResults: [] },
      lastUpdatedAt: new Date().toISOString()
    });
    send("HR_ORG_CATALOG", orgCatalogPayload(data));
    return true;
  })().finally(() => {
    hrBootstrapInFlight = null;
  });

  return hrBootstrapInFlight;
}

async function sendRecruitingBootstrap(type = "CAREERS_DATA") {
  const data = await getRecruitingBootstrap({});
  send(type, data);
  return data;
}

function careerOk(message, result = {}) {
  send("CAREERS_ACTION_OK", { ok: true, message, ...result });
}

function hireResultMessage(result = {}) {
  const state = result.hireAutomation?.state;
  const prefix = (result.passwordSetupPending ? "Staff account created; password setup email needs attention. " : "") + (result.onboardingPlanPending ? "Onboarding plan incomplete; prepare it from Recruiting → Onboarding. " : "");
  if (state === "accepted") return prefix + (result.hireAutomation.contactLinked ? "Hire saved and the notification was queued." : "Hire saved, but the notification has no linked contact.");
  if (state === "not_configured") return prefix + "Hire saved, but the notification is not configured.";
  if (state === "unconfirmed") return prefix + "Hire saved; the notification was not confirmed. Check its history before retrying.";
  if (state === "sending" || state === "conflict") return prefix + "Hire saved; the automation attempt is in progress or the record changed. Refresh before retrying.";
  if (state === "already_hired") return prefix + "The candidate was already hired; no new automation was triggered.";
  if (state === "not_recorded") return prefix + "No hire automation event was recorded for this candidate.";
  return result.employee?.skId ? prefix + `Staff account linked. SK-ID: ${result.employee.skId}` : "Candidate saved.";
}

function careerUnsupported(message) {
  send("CAREERS_ERROR", { code: "RECRUITING_PROVIDER_NOT_CONFIGURED", message });
}

async function saveEmployeeFromV9(payload = {}) {
  const item = payload.item && typeof payload.item === "object" ? payload.item : {};
  const isNew = payload.isNew === true || !String(item.id || item.recordId || "").trim();
  if (item.roleId && item.baseCode && (!isNew || (item.effectiveFrom && item.effectiveFrom !== new Date().toISOString().slice(0,10)))) {
    throw new Error("Submit the assignment through Job change. New staff must be created before scheduling future changes.");
  }
  let result;
  if (isNew) {
    result = await createEmployee(employeeInput(item));
  } else {
    result = await updateEmployee(employeeInput(item));
  }

  let employee = result?.employee || null;
  if (employee && item.roleId && item.baseCode) {
    const assigned = await provisionStaffOrganization(organizationInput(item, employee.id));
    employee = assigned?.employee || assigned?.target || employee;
  }

  send("HR_STAFF_SAVED", {
    ok: true,
    item: employee || result?.employee || item,
    message: isNew ? "Employee created." : "Employee updated."
  });

  if (isNew && result?.wixMember) {
    if (result.wixMember.ok === true) {
      send("HR_WIX_RESULT", {
        ok: true,
        item: employee || result.employee,
        created: result.wixMember.created === true,
        linked: result.wixMember.linked === true,
        passwordEmailSent: result.wixMember.passwordEmailSent === true,
        message: result.wixMember.created ? "Staff account created." : "Existing staff account linked."
      });
    } else {
      send("HR_ERROR", {
        action: "HR_WIX_MEMBER_PROVISION",
        code: result.wixMember.code || "WIX_MEMBER_PROVISION_PENDING",
        message: result.wixMember.message || "Employee saved, but the staff account needs a retry."
      });
    }
  }

  portalBootstrapCache = null;
  orgBootstrapCache = null;
  await sendPortalBootstrap({ refresh: true });
  await sendHrBootstrap();
}

async function handleMessage(type, payload) {
  switch (type) {
    // Global configuration and navigation belong to masterPage. Sending a
    // second configuration here would overwrite the shared brand and routes.
    case "EC_REQUEST": {
      const requestId = String(payload.requestId || "");
      if (!/^[A-Za-z0-9_-]{8,100}$/.test(requestId)) return;
      try {
        const result = await employeeCentral(payload);
        if (result?.ok !== true) throw new Error("Employee Central did not confirm the action.");
        if (result.state === "APPLIED") {
          orgBootstrapCache = null;
          portalBootstrapCache = null;
        }
        send("EC_RESULT", { requestId, result });
      } catch (error) {
        const safe = cleanError(error);
        const message = /^(EC_|HR_|MYROSTER_)/.test(safe.code) ? safe.message :
          "Employee Central could not confirm this operation. Refresh the records before retrying.";
        send("EC_RESULT", { requestId, error: message });
      }
      return;
    }
    case "INTRANET_READY":
      await sendPortalBootstrap();
      return;
    case "INTRANET_REFRESH":
      await sendPortalBootstrap({ refresh: true });
      await sendHrBootstrap();
      return;
    case "INTRANET_COLLEAGUES_REQUEST": {
      const result = await getSuccessFactorsDirectory(payload);
      send("INTRANET_COLLEAGUES", { items: result.items || [], background: payload.background === true });
      return;
    }
    case "HR_ADDRESS_SUGGEST": {
      const result = await suggestSuccessFactorsAddress({ query: payload.query, country: payload.country });
      send("HR_ADDRESS_SUGGESTIONS", { items: result.items || [], requestId: payload.requestId });
      return;
    }
    case "INTRANET_PROFILE_SAVE": {
      const result = await saveSuccessFactorsSelfProfile(payload.profile || payload);
      send("INTRANET_PROFILE_SAVED", result);
      await sendPortalBootstrap({ refresh: true });
      return;
    }
    case "INTRANET_SIGN_OUT":
      if (signingOut) return;
      signingOut = true;
      try {
        // logout() may return void. Navigation happens only in onLogout below.
        await authentication.logout();
      } catch (error) {
        signingOut = false;
        throw error;
      }
      return;
    case "INTRANET_TASK_COMPLETE":
    case "INTRANET_TASK_DISMISS":
    case "INTRANET_FAVORITES_UPDATE":
    case "INTRANET_NOTIFICATIONS_READ": {
      const operation = portalMutationChain.then(async () => {
        const result = await saveSuccessFactorsPortalState({ ...payload, action: type });
        if (result?.ok !== true) throw new Error("The dashboard update was not confirmed.");
        // Discard any older bootstrap result before invalidating its caches.
        await Promise.allSettled([portalBootstrapInFlight, orgBootstrapInFlight].filter(Boolean));
        portalBootstrapCache = null;
        orgBootstrapCache = null;
        send("INTRANET_BOOTSTRAP", { ...result, partial: true, action: type, requestId: payload.requestId });
      });
      portalMutationChain = operation.catch(() => {});
      await operation;
      return;
    }

    case "HR_READY":
      await sendHrBootstrap();
      return;
    case "HR_REFRESH":
    case "HR_ORG_REFRESH":
      await sendPortalBootstrap({ refresh: true });
      await sendHrBootstrap();
      return;
    case "HR_GET_EMPLOYEE":
      send("HR_EMPLOYEE", await getEmployeeWorkspace(payload));
      return;
    case "HR_GET_MANAGER_CANDIDATES":
      send("HR_MANAGER_CANDIDATES", await getManagerCandidates(payload));
      return;
    case "HR_PROVISION_ORGANIZATION": {
      const result = await provisionStaffOrganization(payload);
      portalBootstrapCache = null;
      orgBootstrapCache = null;
      send("HR_ORGANIZATION_SAVED", result);
      await sendPortalBootstrap({ refresh: true });
      await sendHrBootstrap();
      return;
    }
    case "HR_GENERATE_SKID":
      send("HR_SKID_GENERATED", await generateEmployeeSkId(payload));
      return;
    case "HR_STAFF_SAVE":
      await saveEmployeeFromV9(payload);
      return;
    case "HR_STAFF_ARCHIVE": {
      const result = await setEmployeeActive({ agentUserId: payload.id, active: false });
      portalBootstrapCache = null;
      orgBootstrapCache = null;
      send("HR_STAFF_SAVED", { ok: true, item: result.employee, message: "Employee archived." });
      await sendPortalBootstrap({ refresh: true });
      await sendHrBootstrap();
      return;
    }
    case "HR_PRINT_BADGE": {
      const badge = payload.badge && typeof payload.badge === "object" ? payload.badge : {};
      const result = await saveBadgeControl({
        agentUserId: payload.employeeId || badge.id || badge.agentUserId,
        staffId: badge.skId || badge.staffId,
        template: badge.template || "SKANDI_STANDARD",
        status: "PRINTED",
        expiryDate: badge.badgeExpiryDate || badge.expiryDate || "",
        photoUrl: badge.photoUrl || badge.badgePhotoUrl || "",
        markPrinted: true
      });
      portalBootstrapCache = null;
      orgBootstrapCache = null;
      send("HR_BADGE_PRINTED", { ok: true, item: result.employee, badge: result.badge, message: "Badge print recorded." });
      await sendPortalBootstrap({ refresh: true });
      await sendHrBootstrap();
      return;
    }
    case "HR_PROVISION_WIX_MEMBER": {
      const result = await provisionEmployeeWixMember(payload);
      portalBootstrapCache = null;
      orgBootstrapCache = null;
      send("HR_WIX_RESULT", result);
      await sendPortalBootstrap({ refresh: true });
      await sendHrBootstrap();
      return;
    }
    case "HR_BADGE_CONTROL_REFRESH":
      send("HR_BADGE_CONTROL_DATA", await getBadgeControl(payload));
      return;
    case "HR_BADGE_CONTROL_SAVE":
      portalBootstrapCache = null;
      orgBootstrapCache = null;
      send("HR_BADGE_CONTROL_SAVED", await saveBadgeControl(payload));
      await sendPortalBootstrap({ refresh: true });
      await sendHrBootstrap();
      return;

    case "CAREERS_READY":
      await sendRecruitingBootstrap("CAREERS_BOOTSTRAP");
      return;
    case "CAREERS_REFRESH":
      await sendRecruitingBootstrap("CAREERS_REFRESH_RESULT");
      return;
    case "CAREERS_SAVE_CANDIDATE": {
      const result = await saveRecruitingCandidate(payload.item || payload);
      careerOk(hireResultMessage(result), result);
      return;
    }
    case "CAREERS_MOVE_CANDIDATE_STAGE": {
      const result = await updateRecruitingCandidateStage({ id: payload.candidateId, status: payload.targetStage, staffEmail: payload.staffEmail, offerDetails:payload.offerDetails, exceptionReference:payload.exceptionReference });
      careerOk(result.hireAutomation ? hireResultMessage(result) : "Candidate stage updated.", result);
      return;
    }
    case "CAREERS_RETRY_HIRE_AUTOMATION": {
      const result = await retryRecruitingHireAutomation({ id:payload.candidateId });
      careerOk(hireResultMessage(result), result);
      return;
    }
    case "CAREERS_SAVE_JOB_POSTING":
      careerOk("Job posting saved.", await saveRecruitingPosition(payload.item || payload));
      return;
    case "CAREERS_PUBLISH_JOB_POSTING":
      careerOk("Job posting published.", await publishRecruitingPosition(payload));
      return;
    case "CAREERS_DUPLICATE_JOB_POSTING":
      careerOk("Job posting duplicated as draft.", await duplicateRecruitingPosition(payload));
      return;
    case "CAREERS_SAVE_INTERVIEW":
      careerOk("Interview saved.", await saveRecruitingInterview(payload.item || payload));
      return;
    case "CAREERS_START_SRA_VETTING":
      careerOk("SRA vetting started.", await saveRecruitingVetting({ candidateId: payload.candidateId, status: "STARTED" }));
      return;
    case "CAREERS_SAVE_TRAINING_RECORD":
      careerOk("Training record saved.", await saveRecruitingTraining(payload.item || payload));
      return;
    case "CAREERS_ISSUE_OFFER": {
      const result=await issueRecruitingOffer(payload);
      if(result.agreement)send("CAREERS_AGREEMENT",result);
      else careerOk(result.message,result);
      return;
    }
    case "CAREERS_PREPARE_ONBOARDING":
      careerOk("Onboarding plan prepared.", await prepareRecruitingOnboarding(payload));
      return;
    case "CAREERS_COMPLETE_ONBOARDING": {
      const result = await completeRecruitingOnboarding(payload);
      careerOk(`Onboarding complete. Staff access role: ${result.accessRole}.`, result);
      return;
    }
    case "CAREERS_SAVE_ONBOARDING_TASK":
      careerOk("Onboarding task saved.", await saveRecruitingOnboardingTask(payload.item || payload));
      return;
    case "CAREERS_SAVE_HISTORY_SEGMENT":
      careerOk("History segment saved.", await saveRecruitingHistory(payload.item || payload));
      return;
    case "CAREERS_VERIFY_HISTORY_SEGMENT":
      careerOk("History segment verified.", await verifyRecruitingHistory(payload));
      return;
    case "CAREERS_DETECT_HISTORY_GAPS":
      careerOk("History gap detection completed.", await detectRecruitingHistoryGaps(payload));
      return;
    case "CAREERS_RESOLVE_GAP_REQUEST":
      careerOk("History gap resolved.", await resolveRecruitingGap(payload));
      return;
    case "CAREERS_DOCUMENT_UPLOAD_REQUEST":
      careerOk("Document request created.", await requestRecruitingDocument(payload));
      return;
    case "CAREERS_OPEN_FILE":
      send("CAREERS_FILE_READY", await getRecruitingFile(payload));
      return;
    case "CAREERS_VERIFY_DOCUMENT":
      careerOk("Document verified.", await verifyRecruitingDocument(payload));
      return;
    case "CAREERS_CREATE_DOCUMENT_PACKET":
      careerOk("Document packet created.", await createRecruitingDocumentPacket(payload));
      return;
    case "CAREERS_RESEND_DOCUMENT_PACKET":
      careerOk("Document packet resend recorded; external email delivery is not configured.", await resendRecruitingDocumentPacket(payload));
      return;
    case "CAREERS_OPEN_DOCUMENT_EXECUTION":
      send("CAREERS_PACKET_REVIEW",await getRecruitingPacketReview(payload));
      return;
    case "CAREERS_SAVE_SETTINGS":
      careerOk("Recruiting settings saved.", await saveRecruitingSettings(payload.item || payload));
      return;
    case "CAREERS_TEST_INTEGRATIONS":
      careerOk("Recruiting integration status checked.", await testRecruitingIntegrations(payload));
      return;
    case "CAREERS_SCHEDULE_MAINTENANCE":
      careerOk("Recruiting maintenance scheduled.", await scheduleRecruitingMaintenance(payload));
      return;
    case "CAREERS_EXPORT_AUDIT":
      careerOk("Recruiting audit package prepared.", { export: await exportRecruitingAudit(payload) });
      return;
    case "CAREERS_DISPATCH_QUEUED_EMAILS":
    case "CAREERS_SYNC_MAILBOX_REPLIES":
      careerUnsupported("No external Recruiting mailbox provider is configured in the canonical B011.6 runtime.");
      return;

    default:
      return;
  }
}

$w.onReady(function () {
  const embed = $w(EMBED_ID);

  authentication.onLogout(() => {
    signingOut = true;
    portalBootstrapCache = null;
    orgBootstrapCache = null;
    const redirectPath = SITE_MAP.staffLogin || SITE_MAP.riaintra;
    send("INTRANET_SIGNED_OUT", { redirectPath });
    wixLocation.to(redirectPath);
  });

  embed.onMessage(async (event) => {
    const message = event.data || {};
    if (!CHILD_SOURCES.has(message.source)) return;
    const type = String(message.type || "");
    if (signingOut && type !== "INTRANET_SIGN_OUT") return;
    const payload = message.payload && typeof message.payload === "object" ? message.payload : {};
    try {
      await handleMessage(type, payload);
    } catch (error) {
      const safe = cleanError(error);
      const responseType = type.startsWith("CAREERS_") ? "CAREERS_ERROR" : type.startsWith("INTRANET_") ? "INTRANET_ERROR" : "HR_ERROR";
      send(responseType, { action: type, requestId: payload.requestId, background: payload.background === true, ...safe });
    }
  });

  // SuccessFactors is event-driven. A full organization catalog can be large, so do not
  // refetch and retransmit it on a timer. The embed requests HR_REFRESH / HR_ORG_REFRESH
  // explicitly and every successful HR mutation refreshes the relevant state.

  send("SUCCESSFACTORS_HOST_READY", {
    version: "SKANDI-SUCCESSFACTORS-v12",
    embedId: EMBED_ID,
    payrollOwner: SITE_MAP.payroll,
    rosterOwner: APP_ROUTES.myRoster
  });
});

