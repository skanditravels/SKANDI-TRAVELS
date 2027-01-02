// /src/backend/SKANDI_CORE/orgStructure.js
// SKANDI SuccessFactors v12 — 2026-10-05; preserves the B-011.30 service contracts.
// Canonical SuccessFactors / Human Experience Management core.
//
// Authority boundary:
// - Organization/job/base/access catalog: org_* + hr_* tables.
// - Staff identity projection: agent_users.
// - Effective organization assignment: org_employee_assignments.
// - Payroll commercial controls NEVER live here.
// - Roster/schedule/Crew Control NEVER live here.
// - Recruiting, performance/learning profile data, badge control and employee/member onboarding are HR-owned here.
// - This core does not read or write staff_payroll_profiles. Payroll owns all payroll state.

import { vacancyStatus, vacancyChange, interviewChange, planGates } from "backend/SKANDI_CORE/recruitingWorkflow";
import { recruitingNotice, recruitingReadiness } from "backend/SKANDI_CORE/recruitingNotices";
import { documentCreatorCore } from "backend/SKANDI_CORE/documentCreator";
import { randomInt } from "crypto";
import { restRequest, rpcRequest, storageCreateSignedReadUrl } from "backend/SKANDI_CORE/supabaseServer";
import { getSuccessFactorsApps, requireStaffPortalSessionCore } from "backend/SKANDI_CORE/staffAuth";
import { members, authentication as memberAuthentication } from "@wix/members";
import { auth } from "@wix/essentials";
import { authorization } from "wix-members-backend";
import { secrets } from "wix-secrets-backend.v2";
import { fetch } from "wix-fetch";
import { SkandiError, errorCode } from "backend/SKANDI_CORE/platformErrors";
import { dispatchHireAutomation, makeHireAutomationPayload } from "backend/SKANDI_CORE/hireAutomation";
import {
  firstRow,
  isoDateOnly,
  normalizeSkId,
  safeBoolean,
  stringArray,
  text,
  upper
} from "backend/SKANDI_CORE/platformValidation";

const RESTRICTED_ACCESS_ROLES = new Set(["SUPER_ADMIN", "OWNER", "COMPANY_OWNER"]);
const PRIVILEGED_ACCESS_ROLES = new Set(["SUPER_ADMIN", "OWNER", "COMPANY_OWNER"]);
const ACTIVE_EMPLOYMENT_BLOCK = new Set(["TERMINATED", "SUSPENDED", "FURLOUGHED", "INACTIVE"]);
const DEFAULT_ACCESS_ROLE = "READ_ONLY";
const DEFAULT_PERMISSION_PRESET = "read-only";
const CORPORATE_EMAIL_MAX = 320;

const elevatedCreateMember = auth.elevate(members.createMember);
const elevatedListMembers = auth.elevate(members.listMembers);
const elevatedGetMember = auth.elevate(members.getMember);
const elevatedGetSecret = auth.elevate(secrets.getSecretValue);
const addressLookupWindows = new Map();
const WIX_STAFF_ROLE_SECRET = "SKANDI_WIX_STAFF_ROLE_IDS";
const COMPLETE_ONBOARDING_TASK = new Set(["COMPLETE", "COMPLETED", "DONE"]);
const CANCELED_ONBOARDING_TASK = new Set(["CANCELLED", "CANCELED", "ARCHIVED"]);
const UUID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const elevatedUpdateMember = auth.elevate(members.updateMember);
const elevatedDeleteMember = auth.elevate(members.deleteMember);
const elevatedSendSetPasswordEmail = auth.elevate(memberAuthentication.sendSetPasswordEmail);

function rows(value) {
  return Array.isArray(value) ? value : [];
}

async function select(table, query = {}) {
  return rows(await restRequest({ table, method: "GET", query, prefer: "" }));
}

const SELECT_PAGE_SIZE = 500;

async function selectAllPaged(table, query = {}, { pageSize = SELECT_PAGE_SIZE, maxRows = 20000 } = {}) {
  const limit = Math.max(1, Math.min(Number(pageSize) || SELECT_PAGE_SIZE, 1000));
  const result = [];
  let offset = 0;

  while (result.length < maxRows) {
    const page = await select(table, {
      ...query,
      limit,
      offset
    });

    result.push(...page);
    if (page.length < limit) break;
    offset += page.length;
  }

  if (result.length >= maxRows) {
    throw new SkandiError("HR_CATALOG_TOO_LARGE", `SuccessFactors catalog exceeded ${maxRows} rows for ${table}.`, {
      publicMessage: "The SuccessFactors organization catalog is too large to load safely."
    });
  }

  return result;
}

function hasToken(values, candidates) {
  const source = new Set(stringArray(values).map((value) => String(value).trim().toLowerCase()));
  return candidates.some((candidate) => source.has(String(candidate).toLowerCase()));
}

function isPrivileged(session = {}) {
  return session.isSystemAdmin === true || PRIVILEGED_ACCESS_ROLES.has(upper(session.accessRole, 80));
}

function canReadHr(session = {}) {
  return isPrivileged(session) || session.isHr === true ||
    hasToken(session.allowedApps, ["successfactors", "hr", "employee-central"]) ||
    hasToken(session.permissionKeys, ["hr", "hr.read", "successfactors", "employee.read"]) ||
    hasToken(session.permissionGroups, ["hr", "hr-admin", "hr-manager", "system-admin"]);
}

function canManageHr(session = {}) {
  // isHr is derived from the permission preset, not from job title.
  return isPrivileged(session) || session.isHr === true ||
    hasToken(session.permissionKeys, ["hr.manage", "employee.manage", "organization.manage"]) ||
    hasToken(session.permissionGroups, ["hr-admin", "hr-manager", "system-admin"]);
}

function canReadRecruiting(session = {}) {
  return canReadHr(session) ||
    hasToken(session.allowedApps, ["recruiting", "careers", "careers-control"]) ||
    hasToken(session.permissionKeys, ["recruiting", "recruiting.read", "careers", "careers.read"]) ||
    hasToken(session.permissionGroups, ["recruiting", "recruiter", "talent-acquisition"]);
}

function canManageRecruiting(session = {}) {
  return canManageHr(session) ||
    hasToken(session.permissionKeys, ["recruiting.manage", "careers.manage"]) ||
    hasToken(session.permissionGroups, ["recruiting-admin", "recruiter", "talent-acquisition"]);
}

async function requireRecruiting({ manage = false } = {}) {
  const session = await requireStaffPortalSessionCore();
  const allowed = manage ? canManageRecruiting(session) : canReadRecruiting(session);
  if (!allowed) {
    throw new SkandiError(
      manage ? "RECRUITING_MANAGE_ACCESS_REQUIRED" : "RECRUITING_ACCESS_REQUIRED",
      "Recruiting access is required.",
      { publicMessage: "You do not have permission to use this Recruiting function." }
    );
  }
  return session;
}

async function requireHr({ manage = false } = {}) {
  const session = await requireStaffPortalSessionCore();
  const allowed = manage ? canManageHr(session) : canReadHr(session);
  if (!allowed) {
    throw new SkandiError(
      manage ? "HR_MANAGE_ACCESS_REQUIRED" : "HR_ACCESS_REQUIRED",
      "HR access is required.",
      { publicMessage: "You do not have permission to use this SuccessFactors function." }
    );
  }
  return session;
}

function safeSession(session = {}) {
  return {
    profile: session.profile || null,
    accessRole: text(session.accessRole, 80),
    permissionPreset: text(session.permissionPreset, 100),
    isHr: session.isHr === true,
    isSystemAdmin: session.isSystemAdmin === true,
    canReadHr: canReadHr(session),
    canManageHr: canManageHr(session),
    canReadRecruiting: canReadRecruiting(session),
    canManageRecruiting: canManageRecruiting(session)
  };
}

const EXTERNAL_OWNED_PROFILE_KEYS = new Set([
  "rosterGroup","scheduleGroup","monthlyClockedHours","currentMonthHours","rosterMonthlyHours","clockedHoursMonth",
  "approvedHours","monthlyApprovedHours","scheduledHours","monthlyScheduledHours","accumulatedOvertime","overtimeHours",
  "monthlyOvertimeHours","totalOvertimeHours","nightShiftPremiumHours","nightPremiumHours","monthlyNightHours","holidayHours",
  "monthlyHolidayHours","holidayPayMultiplier","holidayMultiplier","holidayPayRate","absenceHours","monthlyAbsenceHours",
  "lateMinutes","monthlyLateMinutes","missedPunchCount","monthlyMissedPunches","managerCorrectionRequired","timeCorrectionRequired",
  "clockedTimeStamps","lastClockEvents","timeClockLogs","myRosterLogs","lastRosterSyncAt","lastSyncedAt","annualLeaveHours",
  "vacationBalanceHours","personalLeaveHours","sickLeaveHours","holidayBalanceHours","unpaidLeaveHours","timeOffAsOfDate","asOfDate",
  "salaryAnnual","salary","annualSalary","baseSalary","hourlyBaseRate","hourlyRate","ratePerHour","hourlyBaseWageTier","wageTier",
  "currency","payCurrency","payFrequency","paySchedule","payGrade","grade","overtimeEligible","nightShiftEligible","holidayPayEligible",
  "taxWithholdingProfileStatus","taxWithholdingStatus","taxProfileStatus","skandiClubBalance","skandiClubPerkBalance","clubPerkBalance",
  "uniformAllowanceBalance","uniformBalance","payrollProvider","payrollProviderEmployeeId","payrollId","payrollNumber","paymentSetupStatus",
  "directDepositStatus","usDirectDepositStatus","sePayrollRoutingStatus","paymentMethod","bankName","usBankName","seBankName","accountType",
  "usAccountType","seClearingNumber","bankClearingNumber","clearingNumber","seAccountNumberLast4","bankAccountNumberLast4","accountNumberLast4",
  "usRoutingNumberLast4","routingLast4","routingNumberLast4","usAccountNumberLast4","accountLast4","lastPayrollSyncAt",
  "bankIban","bankBicSwift","bankAccountNumber","usRoutingNumber","usAccountNumber"
]);

const CORE_PROFILE_KEYS = new Set([
  "recordId","id","agentUserId","skId","skID","staffId","employeeId","employeeNumber","firstName","lastName","preferredName",
  "displayName","fullName","corporateEmail","corporateEmailAddress","email","personalEmail","wixLoginEmail","workEmail","companyEmail","badgePhotoUrl","photoUrl","active",
  "status","employmentStatus","recruitingApplicantId","passwordEmailForNewMemberOnly","companyCode","roleId","jobCode","jobTitle","departmentId","departmentCode","assignedDepartment","department",
  "baseCode","assignedBase","base","station","countryCode","managerAgentUserId","managerRoleId","managerSkId","managerName","managerEmail",
  "accessRole","permissionPreset","permissionPresetId","effectiveFrom","reason","sendPasswordEmail"
]);

const SELF_PROFILE_KEYS = new Set([
  "preferredName","personalEmail","phone","personalMobile","mobilePhone","personalPhone","homeAddressStreet","homeAddressCity","homeAddressState",
  "homeAddressPostalCode","homeAddressCountry","emergencyContactName","emergencyContactRelationship","emergencyContactPhone"
]);

function primitiveProfileValue(value) {
  if (value === null || value === undefined) return undefined;
  if (["string","number","boolean"].includes(typeof value)) return typeof value === "string" ? text(value, 5000) : value;
  if (Array.isArray(value)) return value.slice(0, 100).map((item) => text(item, 500)).filter(Boolean);
  return undefined;
}

function hrProfilePatch(input = {}) {
  const out = {};
  for (const [key, value] of Object.entries(input || {})) {
    if (!/^[A-Za-z][A-Za-z0-9_]{0,80}$/.test(key)) continue;
    if (CORE_PROFILE_KEYS.has(key) || EXTERNAL_OWNED_PROFILE_KEYS.has(key)) continue;
    const clean = primitiveProfileValue(value);
    if (["nationalIdLast4", "passportNumberLast4", "workPermitNumberLast4"].includes(key) && clean && !/^[a-z0-9]{4}$/i.test(String(clean))) {
      throw new SkandiError("HR_DOCUMENT_LAST4_INVALID", "Enter only the last four letters or digits of the document number.");
    }
    if (["passportIssueDate", "passportExpiryDate", "workPermitIssueDate", "workPermitExpiryDate", "deploymentStartDate", "deploymentEndDate"].includes(key) && clean && (!/^\d{4}-\d{2}-\d{2}$/.test(String(clean)) || isoDateOnly(String(clean)) !== String(clean))) {
      throw new SkandiError("HR_DOCUMENT_DATE_INVALID", "Enter a valid date.");
    }
    if (clean !== undefined) out[key] = clean;
  }
  validateDocumentDateOrder(out, out);
  return out;
}

function validateDocumentDateOrder(profile = {}, changed = {}) {
  for (const [issue, expiry] of [["passportIssueDate", "passportExpiryDate"], ["workPermitIssueDate", "workPermitExpiryDate"]]) {
    if (!(issue in changed) && !(expiry in changed)) continue;
    const issued = profile[issue], expires = profile[expiry];
    if (issued && expires && /^\d{4}-\d{2}-\d{2}$/.test(String(issued)) && /^\d{4}-\d{2}-\d{2}$/.test(String(expires)) && issued > expires) {
      throw new SkandiError("HR_DOCUMENT_DATE_ORDER", "The document expiry date must be on or after its issue date.");
    }
  }
  if (("deploymentStartDate" in changed || "deploymentEndDate" in changed) && profile.deploymentStartDate && profile.deploymentEndDate && profile.deploymentStartDate > profile.deploymentEndDate) {
    throw new SkandiError("HR_DEPLOYMENT_DATE_ORDER", "The deployment end date must be on or after its start date.");
  }
}

function storedHrProfile(row = {}) {
  const payload = row?.payload && typeof row.payload === "object" ? row.payload : {};
  const sf = payload?.successFactors && typeof payload.successFactors === "object" ? payload.successFactors : {};
  return sf?.profile && typeof sf.profile === "object" ? sf.profile : {};
}

function mergedSuccessFactorsPayload(row = {}, patch = {}) {
  const payload = row?.payload && typeof row.payload === "object" ? { ...row.payload } : {};
  const sf = payload?.successFactors && typeof payload.successFactors === "object" ? { ...payload.successFactors } : {};
  sf.profile = { ...(sf.profile && typeof sf.profile === "object" ? sf.profile : {}), ...patch };
  payload.successFactors = sf;
  return payload;
}

function safeBadge(row = {}) {
  const payload = row?.payload && typeof row.payload === "object" ? row.payload : {};
  const badge = payload?.successFactors?.badge && typeof payload.successFactors.badge === "object"
    ? payload.successFactors.badge
    : {};
  return {
    staffId: text(badge.staffId || row.sk_id, 80),
    template: text(badge.template || "SKANDI_STANDARD", 80),
    status: upper(badge.status || "NOT_REQUESTED", 60),
    expiryDate: text(badge.expiryDate, 32),
    photoUrl: text(badge.photoUrl || row.badge_photo_url, 1500),
    lastPrintedAt: text(badge.lastPrintedAt, 80),
    updatedAt: text(badge.updatedAt, 80)
  };
}

function safeAgent(row = {}) {
  const stored = { ...storedHrProfile(row) };
  for (const key of ["wixMemberId", "wix_member_id", "memberId", "member_id", "contactId", "contact_id"]) delete stored[key];
  const agentUserUuid = text(row.id, 80);
  const agentId = normalizeSkId(row.agent_id || row.sk_id);
  const personalEmail = text(row.payload?.successFactors?.personalEmail ?? stored.personalEmail ?? stored.primaryContactEmail ?? row.email, 320);
  return {
    ...stored,
    id: agentUserUuid,
    agentId,
    skId: agentId,
    agentUserUuid,
    agentUserId: agentUserUuid,
    firstName: text(row.first_name, 120),
    lastName: text(row.last_name, 120),
    preferredName: text(row.preferred_name, 120),
    displayName: text(row.preferred_name || row.display_name || [row.first_name, row.last_name].filter(Boolean).join(" ") || row.sk_id, 180),
    fullName: text(row.preferred_name || row.display_name || [row.first_name, row.last_name].filter(Boolean).join(" ") || row.sk_id, 180),
    email: text(row.corporate_email_address || row.email, 320),
    personalEmail,
    primaryContactEmail: personalEmail,
    corporateEmail: text(row.corporate_email_address || row.email, 320),
    corporateEmailAddress: text(row.corporate_email_address || row.email, 320),
    badgePhotoUrl: text(row.badge_photo_url, 1500),
    badge: safeBadge(row),
    badgeStatus: safeBadge(row).status,
    badgeExpiryDate: safeBadge(row).expiryDate,
    employmentStatus: text(row.employment_status || row.status, 80),
    status: text(row.status, 80),
    companyCode: text(row.company_code, 20),
    roleId: text(row.role_id, 80),
    jobCode: text(row.job_code, 80),
    jobTitle: text(row.job_title || row.position, 180),
    departmentId: text(row.department_id, 80),
    departmentCode: text(row.department_code, 40),
    department: text(row.department, 180),
    assignedDepartment: text(row.department, 180),
    baseCode: upper(row.base_code, 80),
    base: text(row.base || row.station, 180),
    assignedBase: text(row.base || row.station, 180),
    station: text(row.station || row.base, 180),
    countryCode: upper(row.country_code, 8),
    managerAgentId: normalizeSkId(row.manager_agent_id || row.manager_sk_id),
    managerAgentUserUuid: text(row.manager_agent_user_id, 80),
    managerAgentUserId: text(row.manager_agent_user_id, 80),
    managerRoleId: text(row.manager_role_id, 80),
    managerSkId: normalizeSkId(row.manager_sk_id),
    accessRole: upper(row.access_role || row.role, 80),
    permissionPreset: text(row.permission_preset, 100),
    permissions: stringArray(row.permission_keys),
    allowedApps: stringArray(row.allowed_apps),
    permissionGroups: stringArray(row.permission_groups),
    active: row.active === true,
    authorized: row.authorized === true,
    portalAccess: row.portal_access === true
  };
}

function safeStaffDirectoryRecord(row = {}) {
  const item = safeAgent({ ...row, payload: {} });
  const keys = ["id", "agentId", "skId", "agentUserUuid", "agentUserId", "firstName", "lastName", "preferredName", "displayName", "fullName", "corporateEmail", "corporateEmailAddress", "jobTitle", "roleId", "jobCode", "departmentId", "departmentCode", "department", "assignedDepartment", "baseCode", "base", "assignedBase", "station", "countryCode", "companyCode", "managerAgentId", "managerAgentUserId", "managerRoleId", "managerSkId", "active"];
  return Object.fromEntries(keys.map((key) => [key, item[key]]));
}

function safeAssignment(row = {}) {
  if (!row || !row.id) return null;
  return {
    id: text(row.id, 80),
    agentId: normalizeSkId(row.agent_id),
    agentUserUuid: text(row.agent_user_id, 80),
    agentUserId: text(row.agent_user_id, 80),
    companyCode: text(row.company_code, 20),
    roleId: text(row.role_id, 80),
    jobCode: text(row.job_code, 80),
    departmentId: text(row.department_id, 80),
    baseCode: upper(row.base_code, 80),
    managerAgentId: normalizeSkId(row.manager_agent_id),
    managerAgentUserUuid: text(row.manager_agent_user_id, 80),
    managerAgentUserId: text(row.manager_agent_user_id, 80),
    managerRoleId: text(row.manager_role_id, 80),
    accessRole: upper(row.access_role, 80),
    permissionPresetId: text(row.permission_preset_id, 100),
    effectiveFrom: text(row.effective_from, 32),
    effectiveTo: text(row.effective_to, 32),
    active: row.active === true,
    source: text(row.source, 120),
    updatedAt: text(row.updated_at, 80)
  };
}

async function findAgent({ agentId = "", agentUserUuid = "", agentUserId = "", skId = "" } = {}) {
  const legacy = text(agentUserId, 80);
  // normalizeSkId truncates to six characters. A full UUID may start with AB1234.
  const legacyAsAgentId = !UUID.test(legacy) && /^[A-Z]{2}\d{4}$/.test(normalizeSkId(legacy)) ? normalizeSkId(legacy) : "";
  const byAgentId = normalizeSkId(agentId || skId || legacyAsAgentId);
  if (byAgentId) {
    return firstRow(await select("agent_users", { select: "*", sk_id: `eq.${byAgentId}`, limit: 1 }));
  }
  const byUuid = text(agentUserUuid || (!legacyAsAgentId ? legacy : ""), 80);
  if (byUuid) {
    return firstRow(await select("agent_users", { select: "*", id: `eq.${byUuid}`, limit: 1 }));
  }
  return null;
}

async function currentAssignment(agentUserId) {
  const today = isoDateOnly();
  const list = await select("org_employee_assignments", {
    select: "*",
    agent_user_id: `eq.${text(agentUserId, 80)}`,
    active: "eq.true",
    effective_from: `lte.${today}`,
    or: `(effective_to.is.null,effective_to.gte.${today})`,
    order: "effective_from.desc",
    limit: 20
  });
  return list[0] || null;
}

async function loadCatalog() {
  const [departments, roles, bases, roleBaseRules, accessRoles, permissionPresets, countryRules, baseJurisdictions, roleRequirements] = await Promise.all([
    selectAllPaged("org_departments", { select: "*", active: "eq.true", order: "sort_order.asc,name.asc" }),
    selectAllPaged("org_job_roles", { select: "*", active: "eq.true", order: "sort_order.asc,title.asc" }),
    selectAllPaged("org_bases", { select: "*", active: "eq.true", order: "sort_order.asc,name.asc" }),
    selectAllPaged("org_role_base_rules", { select: "role_id,base_code,priority,active", active: "eq.true", order: "priority.asc,role_id.asc,base_code.asc" }),
    selectAllPaged("org_access_roles", { select: "access_role_code,purpose,preset_id,provisioning_rule,restricted,active", active: "eq.true", order: "access_role_code.asc" }),
    selectAllPaged("org_permission_presets", { select: "preset_id,name,description,permission_keys,allowed_apps,permission_groups,can_manage,can_access_payroll,can_access_grouptalk,is_hr,is_payroll_admin,is_system_admin,active", active: "eq.true", order: "preset_id.asc" }),
    selectAllPaged("hr_country_rules", { select: "country_code,country_name,currency_code,employment_enabled,bank_scheme,employment_type_options,required_hr_fields,required_payroll_fields,field_rules,bank_fields,compliance_checks,notes,active", active: "eq.true", order: "country_name.asc" }),
    selectAllPaged("hr_base_jurisdictions", { select: "base_code,country_code,region_code,payroll_region,legal_work_location,active", active: "eq.true", order: "base_code.asc" }),
    selectAllPaged("hr_role_requirements", { select: "role_id,required_hr_fields,required_payroll_fields,required_documents,field_rules,active", active: "eq.true", order: "role_id.asc" })
  ]);

  return {
    departments,
    roles,
    bases,
    roleBaseRules,
    accessRoles,
    permissionPresets,
    countryRules,
    baseJurisdictions,
    roleRequirements
  };
}

async function loadStaffSummary({ includePrivate = true } = {}) {
  const list = await selectAllPaged("agent_users", {
    select: "id,agent_id,sk_id,first_name,last_name,preferred_name,display_name,corporate_email_address,email,wix_member_id,member_id,contact_id,badge_photo_url,employment_status,status,active,authorized,portal_access,company_code,role_id,job_code,job_title,position,department_id,department_code,department,base_code,base,station,country_code,manager_agent_user_id,manager_role_id,manager_sk_id,access_role,permission_preset,permission_keys,allowed_apps,permission_groups,payload",
    ...(!includePrivate ? { active: "eq.true" } : {}),
    order: "last_name.asc,first_name.asc,sk_id.asc"
  });
  return list.map(includePrivate ? safeAgent : safeStaffDirectoryRecord);
}

async function loadAssignmentsSummary({ includePrivate = true } = {}) {
  const list = await selectAllPaged("org_employee_assignments", {
    select: "*",
    ...(!includePrivate ? { active: "eq.true", effective_from: `lte.${isoDateOnly()}`, or: `(effective_to.is.null,effective_to.gte.${isoDateOnly()})` } : {}),
    order: "updated_at.desc,id.asc"
  });
  return list.map(safeAssignment).filter(Boolean).map((item) => {
    if (includePrivate) return item;
    const { accessRole, permissionPresetId, source, updatedAt, ...directoryAssignment } = item;
    return directoryAssignment;
  });
}

function portalObject(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}

function portalStateFor(agent) {
  return portalObject(portalObject(portalObject(agent.payload).successFactors).portal);
}

function portalIds(value) {
  return [...new Set(rows(value).map((id) => text(id, 120)).filter(Boolean))];
}

// Every writer of the shared employee JSON uses the verified updated_at trigger
// as its compare-and-swap version. Retry against the latest payload, never a
// cached copy, so dashboard preferences cannot replace HR/profile/badge data.
async function patchAgentVersioned(target, makeBody) {
  let current = target;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    if (!current?.id) throw new SkandiError("HR_EMPLOYEE_NOT_FOUND", "Employee not found.");
    const body = await makeBody(current);
    const saved = firstRow(await restRequest({
      table: "agent_users",
      method: "PATCH",
      query: { id: `eq.${current.id}`, updated_at: current.updated_at ? `eq.${current.updated_at}` : "is.null" },
      body: { ...body, updated_at: new Date().toISOString() }
    }));
    if (saved) return saved;
    current = await findAgent({ agentUserId: current.id });
  }
  throw new SkandiError("HR_CONCURRENT_UPDATE", "Another update is in progress. Refresh and try again.");
}

function portalPersona(session) {
  const profile = session.profile || {};
  if (profile.isHr || profile.isHR || profile.isAdmin || profile.isPayrollAdmin) return "HR Admin";
  if (profile.canManage || profile.isManager || profile.manager === true) return "Manager";
  const role = text(profile.role || profile.systemRole || profile.position || profile.jobTitle, 180).toLowerCase().replace(/_/g, " ");
  if (role === "manager" || role.includes("operations manager") || role.includes("supervisor")) return "Manager";
  if (["hr admin", "hr manager", "payroll admin"].includes(role) || role.includes("human resources") || role.includes("hr administrator")) return "HR Admin";
  return "Driver";
}

// Match the existing embed's audience fields at the server boundary. Unknown
// nonempty audience formats are withheld rather than treated as public.
function portalAudienceAllows(item, session) {
  const profile = session.profile || {};
  const raw = item.audience ?? item.scope ?? item.targeting ?? {};
  if (Array.isArray(raw) ? raw.length > 0 : (raw !== null && typeof raw !== "object")) return false;
  const scope = portalObject(raw);
  const audienceKeys = new Set(["allowedRoleIds", "roleIds", "jobRoleIds", "rolesCanonical", "allowedDepartmentIds", "departmentIds", "departments", "allowedDepartmentCodes", "departmentCodes", "allowedBaseCodes", "baseCodes", "bases", "markets", "allowedDestinationCodes", "destinationCodes", "destinations", "allowedAccessRoles", "accessRoles", "alteaAccessRoles", "allowedCountries", "countryCodes", "countries", "permissionAny", "permissionsAny", "anyPermissions", "permissionAll", "permissionsAll", "allPermissions"]);
  if (Object.keys(scope).some((key) => !audienceKeys.has(key))) return false;
  const list = (value) => Array.isArray(value) ? value.map(String) : value && typeof value === "object"
    ? Object.keys(value).filter((key) => [true, "true", 1].includes(value[key]))
    : String(value || "").split(/[;,|]/).map((part) => part.trim()).filter(Boolean);
  const pick = (...keys) => {
    for (const key of keys) {
      if (scope[key] !== undefined) return list(scope[key]);
      if (item[key] !== undefined) return list(item[key]);
    }
    return [];
  };
  const matches = (required, actual) => !required.length || required.some((value) => actual.some((entry) => String(entry || "").toLowerCase() === String(value).toLowerCase()));
  const personas = list(item.allowedRoles || item.roles || item.allowedRole || item.roleKeys);
  if (!matches(personas, [portalPersona(session)])) return false;
  const checks = [
    [pick("allowedRoleIds", "roleIds", "jobRoleIds", "rolesCanonical"), [profile.roleId]],
    [pick("allowedDepartmentIds", "departmentIds", "departments"), [profile.departmentId]],
    [pick("allowedDepartmentCodes", "departmentCodes"), [profile.departmentCode]],
    [pick("allowedBaseCodes", "baseCodes", "bases", "markets"), [profile.baseCode, profile.base, profile.station]],
    [pick("allowedDestinationCodes", "destinationCodes", "destinations"), [profile.destinationCode]],
    [pick("allowedCountries", "countryCodes", "countries"), [profile.countryCode]],
    [pick("allowedAccessRoles", "accessRoles", "alteaAccessRoles"), [session.accessRole]]
  ];
  if (!checks.every(([required, actual]) => matches(required, actual))) return false;
  const permissions = stringArray(session.permissionKeys).map((value) => value.toLowerCase());
  const any = pick("permissionAny", "permissionsAny", "anyPermissions");
  const all = pick("permissionAll", "permissionsAll", "allPermissions");
  return matches(any, permissions) && all.every((value) => permissions.includes(String(value).toLowerCase()));
}

async function loadPortalNews(session) {
  const list = await selectAllPaged("intranet_news", {
    select: "id,title,body,image_url,audience,published_at,created_at,payload",
    active: "eq.true",
    status: "ilike.PUBLISHED",
    or: `(published_at.is.null,published_at.lte.${new Date().toISOString()})`,
    order: "published_at.desc.nullslast,id.asc"
  });
  return list.filter((row) => portalAudienceAllows(portalObject(row.payload), session) && portalAudienceAllows({ audience: row.audience ?? {} }, session)).map((row) => {
    const content = portalObject(row.payload);
    return {
      id: row.id, title: text(row.title, 500), body: text(row.body, 50000),
      summary: text(content.summary || content.description || content.excerpt, 3000),
      details: text(content.details || row.body, 50000),
      imageUrl: text(row.image_url, 2000), publishDate: row.published_at || row.created_at,
      eyebrow: text(content.eyebrow, 160), category: text(content.category, 160),
      icon: text(content.icon, 80) || "megaphone", cta: text(content.cta, 80) || "Read",
      audience: row.audience ?? content.audience ?? {},
      allowedRoles: content.allowedRoles || content.roles || []
    };
  }).filter((item) => item.title && portalAudienceAllows(item, session));
}

async function loadPortalTasks(agentUserId) {
  return selectAllPaged("career_onboarding_tasks", {
    select: "id,candidate_id,task_id,task_name,status,due_at,completed_at,owner_agent_user_id,payload",
    owner_agent_user_id: `eq.${agentUserId}`,
    order: "due_at.asc.nullslast,id.asc"
  });
}

function portalTaskView(row) {
  const content = portalObject(row.payload);
  return {
    id: row.id, title: text(row.task_name, 500), description: text(content.description, 3000),
    dueDate: row.due_at, status: row.status, reference: row.task_id || row.id,
    priority: ["high", "medium", "normal"].includes(content.priority) ? content.priority : "normal",
    category: "Onboarding", icon: "task", action: content.systemRequired === true ? "Review in Recruiting" : "Open",
    requiresReview: content.systemRequired === true, candidateId: content.systemRequired === true ? row.candidate_id : undefined
  };
}

function portalNotificationViews(agent, session) {
  return rows(portalStateFor(agent).notifications)
    .filter((item) => item && text(item.id, 120) && text(item.title, 500) && item.active !== false && portalAudienceAllows(item, session))
    .map((item) => ({ id: text(item.id, 120), title: text(item.title, 500), body: text(item.body || item.description, 3000), createdAt: text(item.createdAt, 80), time: text(item.time, 100), icon: text(item.icon, 80) || "bell" }));
}

function portalSelectionState(agent, session, taskRows) {
  const state = portalStateFor(agent);
  const apps = new Set(getSuccessFactorsApps(session).map((app) => String(app.id)));
  const notifications = new Set(portalNotificationViews(agent, session).map((item) => item.id));
  const tasks = new Set(taskRows.filter(item => item.payload?.systemRequired !== true).map((item) => String(item.id)));
  return {
    favoriteApps: portalIds(state.favoriteApps).filter((id) => apps.has(id)),
    readNotificationIds: portalIds(state.readNotificationIds).filter((id) => notifications.has(id)),
    dismissedTaskIds: portalIds(state.dismissedTaskIds).filter((id) => tasks.has(id)),
    completedTaskIds: taskRows.filter((item) => COMPLETE_ONBOARDING_TASK.has(upper(item.status, 40))).map((item) => String(item.id))
  };
}

async function buildSuccessFactorsPortal(session) {
  const id = text(session.profile?.agentUserId || session.profile?.id, 80);
  if (!id || session.authorized !== true) throw new SkandiError("STAFF_AUTH_REQUIRED", "Sign in to RIAINTRA to open SuccessFactors.");
  const [agent, news, taskRows] = await Promise.all([findAgent({ agentUserId: id }), loadPortalNews(session), loadPortalTasks(id)]);
  if (!agent) throw new SkandiError("HR_EMPLOYEE_NOT_FOUND", "Employee not found.");
  const apps = getSuccessFactorsApps(session);
  return {
    ok: true, version: "SKANDI-SUCCESSFACTORS-v12",
    profile: {
      ...storedHrProfile(agent), ...session.profile, personalEmail: safeAgent(agent).personalEmail,
      permissions: stringArray(session.permissionKeys), permissionKeys: stringArray(session.permissionKeys),
      allowedApps: stringArray(session.allowedApps), permissionGroups: stringArray(session.permissionGroups),
      successFactorsAccess: {
        fullHr: canReadHr(session), workforce: canReadHr(session), employee: canReadHr(session),
        organization: canReadHr(session), recruiting: canReadRecruiting(session),
        performance: canReadHr(session), badge: canManageHr(session), access: canManageHr(session),
        manage: canManageHr(session), manageRecruiting: canManageRecruiting(session)
      }
    },
    apps, news, tasks: taskRows.filter(row => !CANCELED_ONBOARDING_TASK.has(upper(row.status,40))).map(portalTaskView),
    quickActions: apps.filter((app) => app.path).slice(0, 6).map((app) => ({ id: app.id, target: app.id, title: app.title, subtitle: app.subtitle || app.description || "", icon: app.icon || "apps", path: app.path })),
    notifications: portalNotificationViews(agent, session),
    ...portalSelectionState(agent, session, taskRows),
    stats: {},
    hrAccess: { read: canReadHr(session), manage: canManageHr(session), recruiting: canReadRecruiting(session) }
  };
}

export async function saveSuccessFactorsPortalStateCore(input = {}) {
  const session = await requireStaffPortalSessionCore();
  const agentUserId = text(session.profile?.agentUserId || session.profile?.id, 80);
  const action = text(input.action, 100);
  if (!new Set(["INTRANET_TASK_COMPLETE", "INTRANET_TASK_DISMISS", "INTRANET_FAVORITES_UPDATE", "INTRANET_NOTIFICATIONS_READ"]).has(action)) {
    throw new SkandiError("INTRANET_ACTION_INVALID", "The dashboard action is not supported.");
  }
  const [target, taskRows] = await Promise.all([findAgent({ agentUserId }), loadPortalTasks(agentUserId)]);
  if (!target) throw new SkandiError("HR_EMPLOYEE_NOT_FOUND", "Employee not found.");
  const task = taskRows.find((row) => String(row.id) === String(input.id || ""));
  if (action === "INTRANET_TASK_DISMISS" && task?.payload?.systemRequired === true)
    throw new SkandiError("HR_ONBOARDING_GATE_REVIEW_REQUIRED", "Review this required check in Recruiting.");
  if (action.startsWith("INTRANET_TASK_") && !task) throw new SkandiError("INTRANET_TASK_NOT_FOUND", "This task is not assigned to you.");
  if (action === "INTRANET_TASK_COMPLETE") {
    if (task.payload?.systemRequired===true) throw new SkandiError("HR_ONBOARDING_GATE_REVIEW_REQUIRED","Complete required access gates through the HR Recruiting workflow with evidence.");
    if (CANCELED_ONBOARDING_TASK.has(upper(task.status, 40))) throw new SkandiError("INTRANET_TASK_CLOSED", "This task is closed and cannot be completed.");
    if (!COMPLETE_ONBOARDING_TASK.has(upper(task.status, 40))) {
      const saved = firstRow(await restRequest({
        table: "career_onboarding_tasks", method: "PATCH",
        query: { id: `eq.${task.id}`, owner_agent_user_id: `eq.${agentUserId}`, status: task.status === null ? "is.null" : `eq.${task.status}` },
        body: { status: "COMPLETED", completed_at: new Date().toISOString(), updated_at: new Date().toISOString() }
      }));
      if (!saved) throw new SkandiError("INTRANET_TASK_CHANGED", "The task changed. Refresh before trying again.");
      Object.assign(task, saved);
      await recruitingAudit(agentUserId, "ONBOARDING_TASK_COMPLETED", "ONBOARDING_TASK", task.id);
    }
    return { ok: true, ...portalSelectionState(target, session, taskRows) };
  }
  if (action.endsWith("UPDATE") || action.endsWith("READ")) {
    if (!Array.isArray(input.ids) || input.ids.length > 2000 || input.ids.some((id) => typeof id !== "string" || !id.trim() || id.length > 120)) {
      throw new SkandiError("INTRANET_IDS_INVALID", "The dashboard selection is invalid. Refresh and try again.");
    }
  }
  const saved = await patchAgentVersioned(target, (current) => {
    const payload = { ...portalObject(current.payload) };
    const sf = { ...portalObject(payload.successFactors) };
    const state = { ...portalObject(sf.portal) };
    const ids = portalIds(input.ids);
    if (action === "INTRANET_FAVORITES_UPDATE") {
      const allowed = new Set(getSuccessFactorsApps(session).map((app) => String(app.id)));
      if (ids.some((id) => !allowed.has(id))) throw new SkandiError("INTRANET_APP_ACCESS_DENIED", "An application is no longer available to your account.");
      state.favoriteApps = [...new Set([...portalIds(state.favoriteApps).filter((id) => !allowed.has(id)), ...ids])];
    } else if (action === "INTRANET_NOTIFICATIONS_READ") {
      const allowed = new Set(portalNotificationViews(current, session).map((item) => item.id));
      const previous = portalIds(state.readNotificationIds);
      if (ids.some((id) => !allowed.has(id) && !previous.includes(id))) throw new SkandiError("INTRANET_NOTIFICATION_NOT_FOUND", "A notification is no longer available to your account.");
      state.readNotificationIds = [...new Set([...previous, ...ids])];
    } else {
      state.dismissedTaskIds = [...new Set([...portalIds(state.dismissedTaskIds), String(task.id)])];
    }
    state.updatedAt = new Date().toISOString();
    sf.portal = state;
    payload.successFactors = sf;
    return { payload };
  });
  return { ok: true, ...portalSelectionState(saved, session, taskRows) };
}

export async function getSuccessFactorsPortalBootstrapCore() {
  return buildSuccessFactorsPortal(await requireStaffPortalSessionCore());
}

export async function getSuccessFactorsDirectoryCore({ query = "" } = {}) {
  await requireStaffPortalSessionCore();
  const staff = await loadStaffSummary();
  const needle = text(query, 180).toLowerCase();
  const items = staff.filter((item) => item.active !== false).filter((item) => !needle || [item.displayName,item.skId,item.jobTitle,item.department,item.baseCode,item.email].join(" ").toLowerCase().includes(needle));
  return {
    ok: true,
    items: items.slice(0, 500).map((item) => ({
      displayName: item.displayName,
      firstName: item.firstName,
      lastName: item.lastName,
      jobTitle: item.jobTitle,
      roleId: item.roleId,
      departmentId: item.departmentId,
      department: item.department,
      baseCode: item.baseCode,
      station: item.base,
      corporateEmailAddress: item.email,
      skId: item.skId
    }))
  };
}

// Address results are used to populate a saved employee address. Mapbox's
// permanent geocoding option is required for data that will be stored.
export async function suggestSuccessFactorsAddressCore({ query = "", country = "" } = {}) {
  const session = await requireStaffPortalSessionCore();
  const search = text(query, 150);
  if (search.length < 4 || search.includes(";") || search.split(/\s+/).length > 20) return { ok: true, items: [] };
  const subject = text(session?.profile?.agentUserId || session?.profile?.id, 80);
  if (!subject) throw new SkandiError("STAFF_AUTH_REQUIRED", "Sign in to use address search.");
  const now = Date.now(), previous = addressLookupWindows.get(subject);
  const window = previous && now - previous.startedAt < 60000 ? previous : { startedAt:now, count:0 };
  if (window.count >= 30) throw new SkandiError("ADDRESS_LOOKUP_RATE_LIMIT", "Please wait a moment before searching again.");
  window.count += 1; addressLookupWindows.set(subject, window);
  if (addressLookupWindows.size > 5000) for (const [key, item] of addressLookupWindows) { if (now - item.startedAt >= 60000) addressLookupWindows.delete(key); }
  let token;
  try {
    const secret = await elevatedGetSecret("SKANDI_MAPBOX_ADDRESS_TOKEN");
    token = text(typeof secret === "string" ? secret : secret?.value, 2000);
  } catch (_) { token = ""; }
  if (!/^pk\.[A-Za-z0-9._-]+$/.test(token)) {
    throw new SkandiError("ADDRESS_LOOKUP_UNAVAILABLE", "Address search is temporarily unavailable. Enter the address manually.");
  }
  const parameters = new URLSearchParams({ q: search, access_token: token, types: "address", autocomplete: "true", permanent: "true", limit: "5" });
  if (/^[A-Za-z]{2}$/.test(String(country))) parameters.set("country", String(country).toUpperCase());
  let response;
  try { response = await fetch(`https://api.mapbox.com/search/geocode/v6/forward?${parameters}`, { method: "GET", headers: { Accept: "application/json" }, timeout: 8000 }); }
  catch (_) { throw new SkandiError("ADDRESS_LOOKUP_UNAVAILABLE", "Address search is temporarily unavailable. Enter the address manually."); }
  if (!response.ok) throw new SkandiError("ADDRESS_LOOKUP_UNAVAILABLE", "Address search is temporarily unavailable. Enter the address manually.");
  const result = await response.json();
  const items = (Array.isArray(result?.features) ? result.features : []).slice(0, 5).map((feature) => {
    const p = feature?.properties || {}, context = p.context || {};
    return {
      label: text(p.full_address || [p.name, p.place_formatted].filter(Boolean).join(", "), 400),
      street: text(p.name, 240), city: text(context.place?.name || context.locality?.name, 120),
      state: text(context.region?.region_code || context.region?.name, 120),
      postalCode: text(context.postcode?.name, 40), country: text(context.country?.name, 120)
    };
  }).filter((item) => item.label && item.street);
  return { ok: true, items };
}

export async function saveSuccessFactorsSelfProfileCore(input = {}) {
  const session = await requireStaffPortalSessionCore();
  const agentUserId = text(session.profile?.agentUserId || session.profile?.id, 80);
  const target = await findAgent({ agentUserId });
  if (!target) throw new SkandiError("HR_EMPLOYEE_NOT_FOUND", "Employee not found.");
  const patch = {};
  for (const key of SELF_PROFILE_KEYS) {
    if (!Object.prototype.hasOwnProperty.call(input, key)) continue;
    const clean = primitiveProfileValue(input[key]);
    if (clean !== undefined) patch[key] = clean;
  }
  if (Object.prototype.hasOwnProperty.call(input, "personalEmail")) {
    const email = text(input.personalEmail, 320);
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new SkandiError("HR_PERSONAL_EMAIL_INVALID", "Enter a valid personal email address.");
    delete patch.personalEmail;
  }
  const saved = await patchAgentVersioned(target, (current) => {
    const body = { payload: mergedSuccessFactorsPayload(current, patch) };
    if (Object.prototype.hasOwnProperty.call(input, "personalEmail")) body.payload.successFactors.personalEmail = text(input.personalEmail, 320);
    if (Object.prototype.hasOwnProperty.call(input, "preferredName")) {
      body.preferred_name = text(input.preferredName, 120) || null;
      body.display_name = body.preferred_name || [current.first_name,current.last_name].filter(Boolean).join(" ");
    }
    return body;
  });
  return { ok: true, profile: safeAgent(saved) };
}

export async function getOrgStructureBootstrapCore() {
  const session = await requireStaffPortalSessionCore();
  if (session?.authorized !== true || !session?.profile) {
    throw new SkandiError("STAFF_AUTH_REQUIRED", "Authenticated staff session required.", {
      publicMessage: "Sign in to RIAINTRA to open SuccessFactors."
    });
  }
  const hrRead = canReadHr(session);
  const hrManage = canManageHr(session);
  const emptyCatalog = {
    departments: [], roles: [], bases: [], roleBaseRules: [], accessRoles: [],
    permissionPresets: [], countryRules: [], baseJurisdictions: [], roleRequirements: []
  };
  const [catalog, staff, assignments, portal] = await Promise.all([
    hrRead ? loadCatalog() : Promise.resolve(emptyCatalog),
    hrRead ? loadStaffSummary({ includePrivate: hrManage }) : Promise.resolve([]),
    hrRead ? loadAssignmentsSummary({ includePrivate: hrManage }) : Promise.resolve([]),
    buildSuccessFactorsPortal(session)
  ]);

  return {
    ok: true,
    version: "SKANDI-SUCCESSFACTORS-v12",
    portal,
    session: safeSession(session),
    catalog,
    staff,
    assignments,
    counts: {
      departments: catalog.departments.length,
      roles: catalog.roles.length,
      bases: catalog.bases.length,
      accessRoles: catalog.accessRoles.length,
      roleBaseRules: catalog.roleBaseRules.length,
      staff: staff.length,
      assignments: assignments.filter((item) => item?.active).length
    },
    boundaries: {
      payroll: "SEPARATE_APPLICATION",
      rosterSchedule: "SEPARATE_APPLICATION",
      recruiting: "SUCCESSFACTORS",
      badgeControl: "SUCCESSFACTORS",
      employeeMaster: "SUCCESSFACTORS"
    }
  };
}

export async function getEmployeeWorkspaceCore({ agentId = "", agentUserUuid = "", agentUserId = "", skId = "" } = {}) {
  const session = await requireStaffPortalSessionCore();
  const target = await findAgent({ agentId, agentUserUuid, agentUserId, skId });
  if (!target) throw new SkandiError("HR_EMPLOYEE_NOT_FOUND", "Employee not found.", { publicMessage: "Employee not found." });

  const self = text(session.profile?.agentUserId || session.profile?.id, 80) === text(target.id, 80);
  if (!self && !canReadHr(session)) {
    throw new SkandiError("HR_EMPLOYEE_ACCESS_DENIED", "Employee access denied.", { publicMessage: "You do not have permission to view this employee." });
  }

  const assignment = await currentAssignment(target.id);

  return {
    ok: true,
    employee: self || canManageHr(session) ? safeAgent(target) : safeStaffDirectoryRecord(target),
    assignment: self || canManageHr(session) ? safeAssignment(assignment) : null,
    permissions: {
      canManageEmployee: canManageHr(session)
    }
  };
}

async function validateAssignmentInput(input = {}) {
  const target = await findAgent({ agentId: input.agentId, agentUserUuid: input.agentUserUuid, agentUserId: input.agentUserId, skId: input.skId });
  if (!target) throw new SkandiError("HR_EMPLOYEE_NOT_FOUND", "Employee not found.");
  if (target.active !== true || ACTIVE_EMPLOYMENT_BLOCK.has(upper(target.employment_status || target.status, 80))) {
    throw new SkandiError("HR_EMPLOYEE_NOT_ACTIVE", "Employee is not active.", { publicMessage: "Organization assignment can only be changed for an active employee." });
  }

  const roleId = text(input.roleId, 80);
  const baseCode = upper(input.baseCode, 80);
  if (!roleId || !baseCode) throw new SkandiError("HR_ASSIGNMENT_ROLE_BASE_REQUIRED", "Role and base are required.");

  const [role, base, roleBase, jurisdiction] = await Promise.all([
    firstRow(await select("org_job_roles", { select: "*", role_id: `eq.${roleId}`, active: "eq.true", limit: 1 })),
    firstRow(await select("org_bases", { select: "*", code: `eq.${baseCode}`, active: "eq.true", limit: 1 })),
    firstRow(await select("org_role_base_rules", { select: "*", role_id: `eq.${roleId}`, base_code: `eq.${baseCode}`, active: "eq.true", limit: 1 })),
    firstRow(await select("hr_base_jurisdictions", { select: "*", base_code: `eq.${baseCode}`, active: "eq.true", limit: 1 }))
  ]);

  if (!role) throw new SkandiError("HR_ROLE_NOT_FOUND", "Role is not active.");
  if (!base) throw new SkandiError("HR_BASE_NOT_FOUND", "Base is not active.");
  if (!roleBase) throw new SkandiError("HR_ROLE_BASE_NOT_ALLOWED", "Role is not eligible for the selected base.", { publicMessage: "That position is not approved for the selected work location." });
  if (!jurisdiction) throw new SkandiError("HR_BASE_JURISDICTION_MISSING", "Base jurisdiction is not configured.");

  const countryCode = upper(input.countryCode || jurisdiction.country_code || base.country_code, 8);
  if (countryCode !== upper(jurisdiction.country_code || base.country_code, 8)) {
    throw new SkandiError("HR_COUNTRY_BASE_MISMATCH", "Country does not match selected base jurisdiction.");
  }

  const countryRule = firstRow(await select("hr_country_rules", {
    select: "*",
    country_code: `eq.${countryCode}`,
    active: "eq.true",
    employment_enabled: "eq.true",
    limit: 1
  }));
  if (!countryRule) throw new SkandiError("HR_COUNTRY_NOT_ENABLED", "Employment country is not enabled.");

  let accessRoleCode = upper(input.accessRole || role.default_access_role, 80);
  if (!accessRoleCode) throw new SkandiError("HR_ACCESS_ROLE_REQUIRED", "Access role is required.");
  const accessRole = firstRow(await select("org_access_roles", {
    select: "*",
    access_role_code: `eq.${accessRoleCode}`,
    active: "eq.true",
    limit: 1
  }));
  if (!accessRole) throw new SkandiError("HR_ACCESS_ROLE_INVALID", "Access role is not active.");
  if (accessRole.restricted === true || RESTRICTED_ACCESS_ROLES.has(accessRoleCode)) {
    throw new SkandiError(
      "HR_RESTRICTED_ACCESS_ROLE_SEPARATE_APPROVAL",
      "Restricted access role cannot be provisioned from SuccessFactors.",
      { publicMessage: "OWNER, COMPANY_OWNER and SUPER_ADMIN require the separate Identity & Access approval process." }
    );
  }

  const presetId = text(input.permissionPresetId || accessRole.preset_id || role.permission_preset_id, 100);
  const preset = firstRow(await select("org_permission_presets", {
    select: "*",
    preset_id: `eq.${presetId}`,
    active: "eq.true",
    limit: 1
  }));
  if (!preset) throw new SkandiError("HR_PERMISSION_PRESET_INVALID", "Permission preset is not active.");

  let manager = null;
  const expectedManagerRoleId = text(role.reports_to_role_id, 80);
  const requestedManagerId = text(input.managerAgentId || input.managerAgentUserId, 80);

  if (requestedManagerId) {
    manager = await findAgent({ agentId: input.managerAgentId, agentUserId: input.managerAgentUserId });
    if (!manager || manager.active !== true) throw new SkandiError("HR_MANAGER_INVALID", "Manager is not active.");
    const managerAssignment = await currentAssignment(manager.id);
    if (!managerAssignment || (expectedManagerRoleId && managerAssignment.role_id !== expectedManagerRoleId)) {
      throw new SkandiError("HR_MANAGER_ROLE_MISMATCH", "Selected manager does not hold the required reporting role.");
    }
  } else if (expectedManagerRoleId) {
    const candidates = await select("org_employee_assignments", {
      select: "agent_user_id,role_id,base_code,active,effective_from,effective_to",
      role_id: `eq.${expectedManagerRoleId}`,
      effective_from: `lte.${isoDateOnly()}`, or: `(effective_to.is.null,effective_to.gte.${isoDateOnly()})`,
      active: "eq.true",
      order: "effective_from.desc",
      limit: 200
    });
    const sameBase = candidates.filter((item) => upper(item.base_code, 80) === baseCode);
    const unique = sameBase.length === 1 ? sameBase[0] : (sameBase.length === 0 && candidates.length === 1 ? candidates[0] : null);
    if (unique) manager = await findAgent({ agentUserId: unique.agent_user_id });
    // If manager is not unique, leave unresolved instead of guessing.
  }

  return {
    target,
    role,
    base,
    countryRule,
    jurisdiction,
    accessRole,
    preset,
    accessRoleCode,
    presetId,
    manager,
    effectiveFrom: text(input.effectiveFrom, 32) || isoDateOnly(),
    reason: text(input.reason, 500) || "SuccessFactors organization assignment"
  };
}

function employeeProjection(plan) {
  return {
    company_code: "SK01",
    role_id: plan.role.role_id,
    job_code: plan.role.job_code,
    job_title: plan.role.title,
    position: plan.role.title,
    job_level: plan.role.level,
    department_id: plan.role.department_id,
    department_code: plan.role.department_code,
    department: plan.role.department_code,
    base_code: plan.base.code,
    base: plan.base.name,
    station: plan.base.name,
    country_code: plan.countryRule.country_code,
    manager_agent_user_id: plan.manager?.id || null,
    manager_role_id: plan.role.reports_to_role_id || null,
    manager_sk_id: plan.manager?.sk_id || null,
    manager_email: plan.manager?.corporate_email_address || plan.manager?.email || null,
    manager_name: plan.manager ? text(plan.manager.preferred_name || plan.manager.display_name || [plan.manager.first_name, plan.manager.last_name].filter(Boolean).join(" "), 180) : null,
    access_role: plan.accessRoleCode,
    permission_preset: plan.presetId,
    permission_keys: stringArray(plan.preset.permission_keys),
    allowed_apps: stringArray(plan.preset.allowed_apps),
    permission_groups: stringArray(plan.preset.permission_groups),
    can_manage: plan.preset.can_manage === true,
    can_access_payroll: plan.preset.can_access_payroll === true,
    can_access_grouptalk: plan.preset.can_access_grouptalk === true,
    org_assignment_source: "SUCCESSFACTORS",
    updated_at: new Date().toISOString()
  };
}

async function tryCompensate({ newAssignmentId, oldAgent, actorId }) {
  const failures = [];
  if (newAssignmentId) {
    try {
      await restRequest({ table: "org_employee_assignments", method: "PATCH", query: { id: `eq.${newAssignmentId}` }, body: { active: false, effective_to: isoDateOnly(), updated_at: new Date().toISOString() } });
    } catch (error) { failures.push(`assignment:${errorCode(error)}`); }
  }
  if (oldAgent?.id) {
    try {
      const restore = employeeProjection({
        role: { role_id: oldAgent.role_id, job_code: oldAgent.job_code, title: oldAgent.job_title, level: oldAgent.job_level, department_id: oldAgent.department_id, department_code: oldAgent.department_code, reports_to_role_id: oldAgent.manager_role_id },
        base: { code: oldAgent.base_code, name: oldAgent.base || oldAgent.station },
        countryRule: { country_code: oldAgent.country_code },
        manager: null,
        accessRoleCode: oldAgent.access_role,
        presetId: oldAgent.permission_preset,
        preset: { permission_keys: oldAgent.permission_keys, allowed_apps: oldAgent.allowed_apps, permission_groups: oldAgent.permission_groups, can_manage: oldAgent.can_manage, can_access_payroll: oldAgent.can_access_payroll, can_access_grouptalk: oldAgent.can_access_grouptalk }
      });
      restore.manager_agent_user_id = oldAgent.manager_agent_user_id || null;
      restore.manager_role_id = oldAgent.manager_role_id || null;
      restore.manager_sk_id = oldAgent.manager_sk_id || null;
      restore.manager_email = oldAgent.manager_email || null;
      restore.manager_name = oldAgent.manager_name || null;
      await restRequest({ table: "agent_users", method: "PATCH", query: { id: `eq.${oldAgent.id}` }, body: restore });
    } catch (error) { failures.push(`agent:${errorCode(error)}`); }
  }

  try {
    await restRequest({
      table: "org_assignment_audit",
      method: "POST",
      body: {
        agent_user_id: oldAgent?.id || null,
        actor_agent_user_id: actorId || null,
        action: "ASSIGNMENT_COMPENSATION",
        old_assignment: {},
        new_assignment: { failed_assignment_id: newAssignmentId, compensation_failures: failures },
        reason: "B-011.5 compensating rollback after partial SuccessFactors write"
      }
    });
  } catch (_) {}

  return failures;
}

// Internal only. All grants come from the current staff session or a fresh scheduled identity.
export function employeeCentralGrants(session) {
  return { read: canReadHr(session), manage: canManageHr(session), admin: isPrivileged(session) };
}

// Project only approved catalog fields. No role/preset override or raw agent payload crosses the bridge.
export async function employeeCentralPlanCore(input, companyCode) {
  const plan = await validateAssignmentInput({
    agentUserId: input.agentUserId, roleId: input.roleId, baseCode: input.baseCode,
    managerAgentUserId: input.managerId, effectiveFrom: input.effectiveFrom
  });
  const { target, role, base, manager, preset, accessRoleCode, presetId } = plan;
  const previous = await currentAssignment(target.id);
  if ((target.company_code || "SK01") !== companyCode || (previous && previous.company_code !== companyCode) ||
      (manager && (manager.id === target.id || (manager.company_code || "SK01") !== companyCode || !manager.active)) ||
      (role.reports_to_role_id && !manager) || preset.is_system_admin || PRIVILEGED_ACCESS_ROLES.has(previous?.access_role || target.access_role))
    throw new SkandiError("EC_ASSIGNMENT_INVALID", "Check the manager, company and access restrictions for this position.");
  return {
    skId: target.sk_id, previousId: previous?.id || null, effectiveFrom: plan.effectiveFrom,
    roleId: role.role_id, jobCode: role.job_code, jobTitle: role.title, departmentId: role.department_id,
    baseCode: base.code, baseName: base.name, countryCode: base.country_code,
    managerId: manager?.id || null, managerName: manager?.display_name || manager?.sk_id || "",
    accessRole: accessRoleCode, presetId,
    before: { jobTitle: target.job_title || target.position || "", baseCode: target.base_code || "",
      managerName: target.manager_name || "", accessRole: target.access_role || "" }
  };
}

export async function provisionStaffOrganizationCore(input = {}) {
  const session = await requireHr({ manage: true });
  const plan = await validateAssignmentInput(input);
  const oldAgent = { ...plan.target };
  const oldAssignment = await currentAssignment(plan.target.id);
  const actorId = text(session.profile?.agentUserId || session.profile?.id, 80) || null;
  if (oldAssignment || plan.effectiveFrom !== isoDateOnly()) {
    throw new SkandiError("HR_JOB_CHANGE_REQUIRED", "Use Submit job change for existing or future assignments.");
  }

  let newAssignment = null;
  try {
    const inserted = await restRequest({
      table: "org_employee_assignments",
      method: "POST",
      body: {
        agent_id: plan.target.sk_id,
        agent_user_id: plan.target.id,
        company_code: "SK01",
        role_id: plan.role.role_id,
        job_code: plan.role.job_code,
        department_id: plan.role.department_id,
        base_code: plan.base.code,
        manager_agent_id: plan.manager?.sk_id || null,
        manager_agent_user_id: plan.manager?.id || null,
        manager_role_id: plan.role.reports_to_role_id || null,
        access_role: plan.accessRoleCode,
        permission_preset_id: plan.presetId,
        effective_from: plan.effectiveFrom,
        effective_to: null,
        active: true,
        source: "SUCCESSFACTORS",
        assigned_by_agent_user_id: actorId
      }
    });
    newAssignment = firstRow(inserted);
    if (!newAssignment?.id) throw new SkandiError("HR_ASSIGNMENT_INSERT_FAILED", "New assignment did not return an ID.");

    await restRequest({
      table: "agent_users",
      method: "PATCH",
      query: { id: `eq.${plan.target.id}` },
      body: employeeProjection(plan)
    });

    // Only after the new assignment and employee identity projection succeed
    // do we retire earlier active assignments.
    if (oldAssignment?.id && oldAssignment.id !== newAssignment.id) {
      await restRequest({
        table: "org_employee_assignments",
        method: "PATCH",
        query: { id: `eq.${oldAssignment.id}` },
        body: { active: false, effective_to: plan.effectiveFrom, updated_at: new Date().toISOString() }
      });
    }

    await restRequest({
      table: "org_assignment_audit",
      method: "POST",
      body: {
        agent_id: plan.target.sk_id,
        agent_user_id: plan.target.id,
        actor_agent_user_id: actorId,
        action: "ASSIGNMENT_CHANGED",
        old_assignment: oldAssignment || {},
        new_assignment: newAssignment,
        reason: plan.reason
      }
    });

    return getEmployeeWorkspaceCore({ agentId: plan.target.sk_id });
  } catch (error) {
    const failures = await tryCompensate({
      newAssignmentId: text(newAssignment?.id, 80),
      oldAgent,
      actorId
    });
    throw new SkandiError(
      "HR_ASSIGNMENT_WRITE_FAILED",
      "Organization assignment could not be completed.",
      {
        publicMessage: "The assignment was not completed. The system attempted to restore the prior employee state.",
        details: { cause: errorCode(error), compensationFailures: failures }
      }
    );
  }
}


function normalizeCorporateEmail(value) {
  const email = text(value, CORPORATE_EMAIL_MAX).toLowerCase();
  if (!/^[^\s@,()%*"\\]+@[^\s@,()%*"\\]+\.[^\s@,()%*"\\]+$/.test(email)) {
    throw new SkandiError("HR_CORPORATE_EMAIL_INVALID", "Corporate email is invalid.", {
      publicMessage: "Enter a valid corporate email address."
    });
  }
  return email;
}

function plannedCorporateEmail(firstName, lastName) {
  const component = value => text(value, 120).normalize("NFKD")
    .replace(/[Øø]/g, "o").replace(/[Ææ]/g, "ae").replace(/[Œœ]/g, "oe")
    .replace(/[Łł]/g, "l").replace(/[ĐđÐð]/g, "d").replace(/[Þþ]/g, "th")
    .replace(/ß/g, "ss").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]/g, "");
  const first = component(firstName), last = component(lastName);
  const local = `${first}.${last}`;
  if (!first || !last || local.length > 64) {
    throw new SkandiError("HR_CORPORATE_EMAIL_NAME_INVALID", "Unable to generate a corporate address from the name.", { publicMessage: "The name needs review before a corporate email can be generated." });
  }
  return `${local}@skanditravels.com`;
}

function memberItem(result) {
  return result?.member || result?.item || result || null;
}

function memberSummary(result) {
  const item = memberItem(result);
  if (!item) return null;
  return {
    id: text(item._id || item.id, 120),
    loginEmail: text(item.loginEmail, 320).toLowerCase(),
    status: text(item.status, 80),
    activityStatus: text(item.activityStatus, 80),
    contactId: text(item.contactId || item.contact?.contactId, 120),
    nickname: text(item.profile?.nickname, 180)
  };
}

export async function findWixMemberByCorporateEmail(email) {
  const cleanEmail = normalizeCorporateEmail(email);
  const pageSize = 100;
  let offset = 0;

  // This lookup MUST be elevated. SuccessFactors creates PRIVATE members, and
  // ordinary SiteMember identity cannot reliably enumerate private members.
  for (let page = 0; page < 100; page += 1) {
    const result = await elevatedListMembers({
      fieldsets: ["FULL"],
      paging: { limit: pageSize, offset }
    });
    const items = rows(result?.members || result?.items || result?._items);
    const match = items.find((item) => text(item?.loginEmail, 320).toLowerCase() === cleanEmail);
    if (match) return match;

    const total = Number(result?.metadata?.total);
    offset += items.length;
    if (!items.length || items.length < pageSize || (Number.isFinite(total) && offset >= total)) break;
  }

  return null;
}

async function patchAgentMemberLink(agentUserId, member) {
  const snapshot = memberSummary(member);
  if (!snapshot?.id) throw new SkandiError("HR_WIX_MEMBER_ID_MISSING", "Wix member ID is missing.");
  const body = {
    wix_member_id: snapshot.id,
    member_id: snapshot.id,
    contact_id: snapshot.contactId || null,
    updated_at: new Date().toISOString()
  };
  const updated = firstRow(await restRequest({
    table: "agent_users",
    method: "PATCH",
    query: { id: `eq.${text(agentUserId, 80)}` },
    body
  }));
  return updated;
}

async function provisionWixMemberForAgent(agent, { sendPasswordEmail = true, onlyIfCreated = false } = {}) {
  const email = normalizeCorporateEmail(agent.payload?.successFactors?.wixLoginEmail || agent.corporate_email_address || agent.email);
  let member = await findWixMemberByCorporateEmail(email);
  let created = false;
  let memberRecord = memberItem(member);

  if (!memberRecord) {
    try {
      member = await elevatedCreateMember({
        member: {
          loginEmail: email,
          privacyStatus: "PRIVATE",
          contact: {
            firstName: text(agent.first_name, 120),
            lastName: text(agent.last_name, 120),
            emails: [email],
            company: "SKANDI",
            jobTitle: text(agent.job_title || agent.position, 100)
          },
          profile: {
            nickname: text(agent.preferred_name || agent.display_name || [agent.first_name, agent.last_name].filter(Boolean).join(" ") || email, 180)
          }
        }
      });
      created = true;
      memberRecord = memberItem(member);
    } catch (error) {
      // If Wix reports a duplicate, resolve it again using the elevated member list.
      const retry = await findWixMemberByCorporateEmail(email);
      if (!retry) throw error;
      memberRecord = retry;
    }
  }

  const snapshot = memberSummary(memberRecord);
  if (!snapshot?.id) {
    throw new SkandiError("HR_WIX_MEMBER_ID_MISSING", "Wix Member creation did not return a member ID.", {
      publicMessage: "The Wix Member account could not be verified."
    });
  }
  if (snapshot.loginEmail && snapshot.loginEmail !== email) {
    throw new SkandiError("HR_WIX_MEMBER_EMAIL_MISMATCH", "Wix Member login email does not match the employee corporate email.", {
      publicMessage: "The Wix Member login email does not match the employee corporate email."
    });
  }

  let linked;
  try {
    linked = await patchAgentMemberLink(agent.id, memberRecord);
  } catch (error) {
    // Keep employee/member creation atomic. If we created the Wix Member in
    // this attempt and linking failed, remove that newly-created member.
    if (created && snapshot.id) {
      try {
        await elevatedDeleteMember(snapshot.id);
      } catch (cleanupError) {
        console.warn("[SuccessFactors] Wix member rollback failed", { code: errorCode(cleanupError), memberId: snapshot.id });
      }
    }
    throw error;
  }

  let passwordEmailSent = false;
  let passwordEmailError = "";
  if (sendPasswordEmail && (!onlyIfCreated || created)) {
    try {
      const response = await elevatedSendSetPasswordEmail(email, { hideIgnoreMessage: false });
      passwordEmailSent = response?.accepted !== false;
    } catch (error) {
      passwordEmailError = errorCode(error);
      console.warn("[SuccessFactors] Wix password email failed", { code: passwordEmailError });
    }
  }

  return {
    ok: true,
    created,
    linked: true,
    passwordEmailSent,
    passwordEmailError,
    member: snapshot,
    employee: safeAgent(linked || agent)
  };
}

function skIdInitials(firstName, lastName) {
  const initial = (value) => {
    const normalized = text(value, 120).trim().normalize("NFKD")
      .replace(/[Øø]/g, "O").replace(/[Ææ]/g, "A").replace(/[Œœ]/g, "O")
      .replace(/[Łł]/g, "L").replace(/[ĐđÐð]/g, "D").replace(/[Þþ]/g, "T")
      .replace(/[ß]/g, "S").replace(/[\u0300-\u036f]/g, "").toUpperCase();
    return /^[A-Z]/.test(normalized) ? normalized[0] : "";
  };
  const prefix = initial(firstName) + initial(lastName);
  if (prefix.length !== 2) throw new SkandiError("HR_SKID_NAME_INITIAL_INVALID", "A Latin initial is required for each name.", { publicMessage: "First and last name must each begin with a supported letter to generate an SK-ID." });
  return prefix;
}

async function uniqueSkId(firstName, lastName) {
  const cleanPrefix = skIdInitials(firstName, lastName);
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const candidate = `${cleanPrefix}${String(randomInt(0, 10000)).padStart(4, "0")}`;
    const exists = firstRow(await select("agent_users", { select: "id", sk_id: `eq.${candidate}`, limit: 1 }));
    if (!exists) return candidate;
  }
  throw new SkandiError("HR_SKID_GENERATION_FAILED", "Could not generate a unique SK-ID.", { publicMessage: "Could not generate a unique SK-ID. Try again." });
}

export async function generateEmployeeSkIdCore({ firstName = "", lastName = "" } = {}) {
  await requireHr({ manage: true });
  return { ok: true, skId: await uniqueSkId(firstName, lastName) };
}

export async function createEmployeeCore(input = {}) {
  const session = await requireHr({ manage: true });
  const actorId = text(session.profile?.agentUserId || session.profile?.id, 80) || null;
  const firstName = text(input.firstName, 120);
  const lastName = text(input.lastName, 120);
  const preferredName = text(input.preferredName, 120);
  const email = normalizeCorporateEmail(input.corporateEmail || input.corporateEmailAddress || input.workEmail || input.companyEmail || input.email);
  const personalEmail = input.personalEmail ? normalizeCorporateEmail(input.personalEmail) : email;
  const wixLoginEmail = input.wixLoginEmail ? normalizeCorporateEmail(input.wixLoginEmail) : email;
  if (!firstName || !lastName) {
    throw new SkandiError("HR_EMPLOYEE_NAME_REQUIRED", "First and last name are required.", { publicMessage: "First name and last name are required." });
  }

  const duplicate = firstRow(await select("agent_users", {
    select: "id,sk_id,corporate_email_address,email",
    or: `(corporate_email_address.ilike.${email},email.ilike.${email},corporate_email_address.ilike.${wixLoginEmail},email.ilike.${wixLoginEmail})`,
    limit: 1
  }));
  if (duplicate) {
    throw new SkandiError("HR_EMPLOYEE_EMAIL_EXISTS", "Employee email already exists.", { publicMessage: "An employee already uses that corporate email." });
  }

  const now = new Date().toISOString();
  let skId = "";
  let inserted = null;
  for (let attempt = 0; attempt < 5 && !inserted; attempt += 1) {
    skId = await uniqueSkId(firstName, lastName);
    try {
      inserted = firstRow(await restRequest({
    table: "agent_users",
    method: "POST",
    body: {
      agent_id: skId,
      sk_id: skId,
      first_name: firstName,
      last_name: lastName,
      preferred_name: preferredName || null,
      phone: text(input.phone,80) || null,
      display_name: preferredName || `${firstName} ${lastName}`,
      corporate_email_address: email,
      // Keep the planned corporate address in the existing case-insensitive
      // unique email index, so concurrent hires cannot reserve it twice.
      email,
      active: true,
      status: "ONBOARDING",
      employment_status: "ONBOARDING",
      portal_access: true,
      authorized: true,
      company_code: "SK01",
      access_role: DEFAULT_ACCESS_ROLE,
      permission_preset: DEFAULT_PERMISSION_PRESET,
      permission_keys: [],
      allowed_apps: [],
      permission_groups: [],
      can_manage: false,
      can_access_payroll: false,
      can_access_grouptalk: false,
      badge_photo_url: text(input.badgePhotoUrl || input.photoUrl, 1500) || null,
      payload: {
        successFactors: {
          createdByAgentUserId: actorId,
          createdAt: now,
          source: "SUCCESSFACTORS",
          ...(input.personalEmail ? { personalEmail } : {}),
          ...(input.wixLoginEmail ? { wixLoginEmail, personalEmail, workspaceProvisioningStatus: "PLANNED" } : {}),
          recruitingApplicantId: text(input.recruitingApplicantId, 80) || undefined,
          badge: { staffId: skId, template: "SKANDI_STANDARD", status: "NOT_REQUESTED", photoUrl: text(input.badgePhotoUrl || input.photoUrl, 1500), updatedAt: now },
          profile: hrProfilePatch(input)
        }
      },
      updated_at: now
    }
      }));
    } catch (error) {
      // A concurrent hire can claim the same ID after the availability check.
      // Retry only when the unique violation is specifically for that SK-ID.
      if (error?.supabase?.code !== "23505" || !firstRow(await select("agent_users", { select: "id", sk_id: `eq.${skId}`, limit: 1 }))) throw error;
    }
  }
  if (!inserted?.id) throw new SkandiError("HR_EMPLOYEE_CREATE_FAILED", "Employee row was not created.");

  let wixMember;
  try {
    wixMember = await provisionWixMemberForAgent(inserted, { sendPasswordEmail: input.sendPasswordEmail !== false, onlyIfCreated: input.passwordEmailForNewMemberOnly === true });
    if (wixMember?.ok !== true || wixMember?.linked !== true || !wixMember?.member?.id) {
      throw new SkandiError("HR_WIX_MEMBER_PROVISION_INCOMPLETE", "Wix Member provisioning did not complete.");
    }
  } catch (error) {
    // SuccessFactors may not retain an employee that has no usable Wix Member
    // identity. Roll the employee projection back and surface one clear error.
    try {
      await restRequest({
        table: "agent_users",
        method: "DELETE",
        query: { id: `eq.${inserted.id}` },
        prefer: ""
      });
    } catch (cleanupError) {
      console.error("[SuccessFactors] Employee rollback failed after Wix Member provisioning error", {
        employeeId: inserted.id,
        code: errorCode(cleanupError)
      });
    }
    throw new SkandiError("HR_WIX_MEMBER_PROVISION_FAILED", "Employee creation was rolled back because Wix Member provisioning failed.", {
      publicMessage: "The employee was not created because the Wix Member account could not be created or linked."
    });
  }

  try {
    await restRequest({
      table: "org_assignment_audit",
      method: "POST",
      body: {
        agent_id: skId,
        agent_user_id: inserted.id,
        actor_agent_user_id: actorId,
        action: "EMPLOYEE_CREATED",
        old_assignment: {},
        new_assignment: { sk_id: skId, corporate_email_address: email, wix_member_id: wixMember.member.id },
        reason: "SuccessFactors employee creation"
      }
    });
  } catch (_) {}

  const finalAgent = await findAgent({ agentUserId: inserted.id });
  return { ok: true, employee: safeAgent(finalAgent || inserted), wixMember };
}

export async function updateEmployeeCore(input = {}) {
  await requireHr({ manage: true });
  const target = await findAgent({ agentId: input.agentId, agentUserUuid: input.agentUserUuid, agentUserId: input.agentUserId, skId: input.skId });
  if (!target) throw new SkandiError("HR_EMPLOYEE_NOT_FOUND", "Employee not found.");
  const body = { updated_at: new Date().toISOString() };
  if (input.firstName !== undefined) body.first_name = text(input.firstName, 120);
  if (input.lastName !== undefined) body.last_name = text(input.lastName, 120);
  if (input.preferredName !== undefined) body.preferred_name = text(input.preferredName, 120) || null;
  if (input.badgePhotoUrl !== undefined || input.photoUrl !== undefined) body.badge_photo_url = text(input.badgePhotoUrl || input.photoUrl, 1500) || null;
  if (input.corporateEmail !== undefined || input.corporateEmailAddress !== undefined || input.workEmail !== undefined || input.companyEmail !== undefined || input.email !== undefined) {
    const email = normalizeCorporateEmail(input.corporateEmail || input.corporateEmailAddress || input.workEmail || input.companyEmail || input.email);
    const linkedMemberId = text(target.wix_member_id || target.member_id, 120);
    if (linkedMemberId) {
      const currentEmail = normalizeCorporateEmail(target.corporate_email_address || target.email);
      if (email !== currentEmail) {
        throw new SkandiError("HR_WIX_LOGIN_EMAIL_IMMUTABLE", "A linked Wix Member login email cannot be changed.", {
          publicMessage: "Corporate email cannot be changed after the Wix Member account has been linked."
        });
      }
    }
    const duplicate = firstRow(await select("agent_users", { select: "id", or: `(corporate_email_address.ilike.${email},email.ilike.${email})`, limit: 2 }));
    if (duplicate && text(duplicate.id, 80) !== text(target.id, 80)) throw new SkandiError("HR_EMPLOYEE_EMAIL_EXISTS", "Corporate email already exists.");
    body.corporate_email_address = email;
    // Keep the unique planned address separate from the candidate's Wix login.
    body.email = target.payload?.successFactors?.wixLoginEmail ? target.email : email;
  }
  const first = body.first_name ?? target.first_name;
  const last = body.last_name ?? target.last_name;
  const preferred = body.preferred_name ?? target.preferred_name;
  body.display_name = preferred || [first, last].filter(Boolean).join(" ");
  const profilePatch = hrProfilePatch(input);
  if (input.personalEmail !== undefined && input.personalEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text(input.personalEmail, 320))) {
    throw new SkandiError("HR_PERSONAL_EMAIL_INVALID", "Enter a valid personal email address.");
  }
  const effective = await patchAgentVersioned(target, (current) => {
    validateDocumentDateOrder({ ...storedHrProfile(current), ...profilePatch }, profilePatch);
    return {
    ...body,
    display_name: (body.preferred_name !== undefined ? body.preferred_name : current.preferred_name) || [body.first_name ?? current.first_name, body.last_name ?? current.last_name].filter(Boolean).join(" "),
    ...(Object.keys(profilePatch).length || input.personalEmail !== undefined ? { payload: (() => {
      const payload = mergedSuccessFactorsPayload(current, profilePatch);
      if (input.personalEmail !== undefined) payload.successFactors.personalEmail = text(input.personalEmail, 320);
      return payload;
    })() } : {})
    };
  });

  const linkedMemberId = text(effective.wix_member_id || effective.member_id, 120);
  let wixMemberSync = null;
  if (linkedMemberId) {
    try {
      const updatedMember = await elevatedUpdateMember(linkedMemberId, {
        contact: {
          firstName: text(effective.first_name, 120),
          lastName: text(effective.last_name, 120),
          company: "SKANDI",
          jobTitle: text(effective.job_title || effective.position, 100)
        },
        profile: {
          nickname: text(effective.preferred_name || effective.display_name || [effective.first_name, effective.last_name].filter(Boolean).join(" "), 180)
        }
      });
      wixMemberSync = { ok: true, member: memberSummary(updatedMember) };
    } catch (error) {
      wixMemberSync = { ok: false, code: errorCode(error), message: "Employee updated, but Wix Member profile synchronization needs retry." };
    }
  }

  return { ok: true, employee: safeAgent(effective), wixMemberSync };
}

export async function setEmployeeActiveCore({ agentId = "", agentUserUuid = "", agentUserId = "", skId = "", active = true } = {}) {
  const session = await requireHr({ manage: true });
  const target = await findAgent({ agentId, agentUserUuid, agentUserId, skId });
  if (!target) throw new SkandiError("HR_EMPLOYEE_NOT_FOUND", "Employee not found.");
  const managed = portalObject(portalObject(target.payload).successFactors).wixStaffOnboarding;
  const employmentState = upper(target.employment_status || target.status, 40);
  if (active && employmentState !== "ACTIVE" && target.payload?.successFactors?.recruitingApplicantId && managed?.completed !== true) throw new SkandiError("HR_ONBOARDING_RELEASE_REQUIRED","Complete the required recruiting onboarding gates before activating this employee.");
  if (active && managed?.candidateId && employmentState !== "ACTIVE") {
    const assignment = await currentAssignment(target.id);
    const memberId = text(target.wix_member_id || target.member_id, 80);
    if (!managed.completed || assignment?.id !== managed.assignmentId || !UUID.test(memberId)) {
      throw new SkandiError("HR_WIX_STAFF_REACTIVATION_REQUIRED", "Verify completed onboarding and the current assignment before restoring this staff account.");
    }
    const roleIds = await staffOnboardingRoles(upper(assignment.access_role, 80));
    if (roleIds.some(id => !stringArray(managed.roleIds).includes(id))) {
      throw new SkandiError("HR_WIX_STAFF_REACTIVATION_REQUIRED", "The configured Wix roles changed. Review the staff account before reactivating it.");
    }
    for (const roleId of roleIds) {
      await authorization.assignRole(roleId, memberId, { suppressAuth: true });
    }
  }
  const selfId = text(session.profile?.agentUserId || session.profile?.id, 80);
  if (!active && selfId === text(target.id, 80)) throw new SkandiError("HR_SELF_DEACTIVATE_FORBIDDEN", "You cannot deactivate your own HR account.");
  const body = {
    active: active === true,
    employment_status: active === true ? "ACTIVE" : "INACTIVE",
    status: active === true ? "ACTIVE" : "INACTIVE",
    portal_access: active === true,
    authorized: active === true,
    updated_at: new Date().toISOString()
  };
  const saved = firstRow(await restRequest({ table: "agent_users", method: "PATCH", query: { id: `eq.${target.id}` }, body }));
  if (!active) {
    const memberId = text(target.wix_member_id || target.member_id, 80);
    if (UUID.test(memberId)) {
      for (const roleId of stringArray(managed?.roleIds).filter(id => UUID.test(id))) {
        try {
          await authorization.removeRole(roleId, memberId, { suppressAuth: true });
        } catch (_) {
          throw new SkandiError("HR_WIX_STAFF_REVOKE_FAILED", "The staff account was disabled. Wix role removal failed. Retry deactivation.");
        }
      }
    }
  }
  return { ok: true, employee: safeAgent(saved || { ...target, ...body }) };
}

export async function provisionEmployeeWixMemberCore({ agentId = "", agentUserUuid = "", agentUserId = "", skId = "", sendPasswordEmail = true } = {}) {
  await requireHr({ manage: true });
  const target = await findAgent({ agentId, agentUserUuid, agentUserId, skId });
  if (!target) throw new SkandiError("HR_EMPLOYEE_NOT_FOUND", "Employee not found.");
  return provisionWixMemberForAgent(target, { sendPasswordEmail });
}

export async function getBadgeControlCore({ query = "" } = {}) {
  await requireHr({ manage: true });
  const staff = await loadStaffSummary();
  const needle = text(query, 180).toLowerCase();
  const filtered = !needle ? staff : staff.filter((item) => [item.skId, item.displayName, item.email, item.jobTitle, item.baseCode].join(" ").toLowerCase().includes(needle));
  return { ok: true, items: filtered.map((item) => ({ ...item, badge: item.badge || {} })) };
}

export async function saveBadgeControlCore(input = {}) {
  const session = await requireHr({ manage: true });
  const target = await findAgent({ agentId: input.agentId, agentUserUuid: input.agentUserUuid, agentUserId: input.agentUserId, skId: input.skId });
  if (!target) throw new SkandiError("HR_EMPLOYEE_NOT_FOUND", "Employee not found.");
  const saved = await patchAgentVersioned(target, (current) => {
  const payload = current.payload && typeof current.payload === "object" ? { ...current.payload } : {};
  const sf = payload.successFactors && typeof payload.successFactors === "object" ? { ...payload.successFactors } : {};
  sf.badge = {
    ...(sf.badge && typeof sf.badge === "object" ? sf.badge : {}),
    staffId: text(input.staffId || current.sk_id, 80),
    template: text(input.template || "SKANDI_STANDARD", 80),
    status: upper(input.status || "REQUESTED", 60),
    expiryDate: text(input.expiryDate, 32) || null,
    photoUrl: text(input.photoUrl || current.badge_photo_url, 1500) || "",
    lastPrintedAt: input.markPrinted === true ? new Date().toISOString() : text(sf.badge?.lastPrintedAt, 80) || null,
    updatedAt: new Date().toISOString(),
    updatedByAgentUserId: text(session.profile?.agentUserId || session.profile?.id, 80) || null
  };
  payload.successFactors = sf;
  const body = {
    payload,
    badge_photo_url: text(input.photoUrl || current.badge_photo_url, 1500) || null,
    updated_at: new Date().toISOString()
  };
  return body;
  });
  return { ok: true, employee: safeAgent(saved), badge: safeBadge(saved) };
}

async function recruitingAudit(actorId, action, entityType, entityId, details = {}) {
  try {
    await restRequest({
      table: "career_audit_log",
      method: "POST",
      body: {
        action: text(action, 120),
        entity_id: text(entityId, 160),
        actor_agent_user_id: actorId || null,
        payload: { entityType: text(entityType, 80), ...(details && typeof details === "object" ? details : {}) },
        created_at: new Date().toISOString()
      }
    });
  } catch (_) {}
}

async function careerRows(table, order = "updated_at.desc", limit = 500) {
  return select(table, { select: "*", order, limit });
}

// Return only staff-facing fields. Candidate execution tokens, original files
// and signatures stay with Careers and its private download endpoint.
function recruitingDocumentSummary(row) {
  const {id,document_id,candidate_id,document_type,title,verification_status,verified_at,updated_at}=row;
  return {id,document_id,candidate_id,document_type,title,verification_status,verified_at,updated_at,hasFile:!!row.file_url};
}
function recruitingPacketSummary(row,manage=true) {
  const {id,packet_id,candidate_id,email,status,updated_at,resend_count,sent_at}=row;
  return {id,packet_id,candidate_id,email,status,updated_at,resend_count,sent_at,
    title:text(row.payload?.title,240)||packet_id,canResend:manage && ["CREATED","SENT"].includes(status) &&
      (!row.payload?.dueAt || String(row.payload.dueAt).slice(0,10)>=new Date().toISOString().slice(0,10)) &&
      (!row.payload?.accessTokenExpiresAt || Date.parse(row.payload.accessTokenExpiresAt)>Date.now())};
}
export async function getRecruitingBootstrapCore() {
  const session = await requireRecruiting({ manage: false });
  const canManage = canManageRecruiting(session);
  const [candidates, positions, interviews, documents, packets, history, gaps, vetting, training, onboarding, mailbox, maintenance, integrations, settingsRows, audit] = await Promise.all([
    careerRows("career_applicant_accounts"),
    careerRows("career_positions"),
    careerRows("career_interviews"),
    careerRows("career_documents"),
    careerRows("career_document_packets"),
    careerRows("career_candidate_history"),
    careerRows("career_history_gaps"),
    careerRows("career_sra_vetting"),
    careerRows("career_training_records"),
    careerRows("career_onboarding_tasks"),
    careerRows("career_mailbox_messages"),
    careerRows("career_maintenance_schedule"),
    canManage ? careerRows("career_integration_snapshots","checked_at.desc",20) : Promise.resolve([]),
    careerRows("career_settings"),
    canManage ? careerRows("career_audit_log", "created_at.desc") : Promise.resolve([])
  ]);
  const jobs=positions.map(job=>({...job,status:vacancyStatus(job),closingDate:job.payload?.deadline||"",positionId:job.position_id}));
  const normalizedAudit = audit.map((item) => ({ ...item, entity_type: text(item?.payload?.entityType, 80) }));
  const settingsRow = settingsRows.find((item) => text(item.setting_key, 120) === "successfactors-recruiting") || settingsRows[0] || {};
  const settings = settingsRow?.setting_value && typeof settingsRow.setting_value === "object"
    ? settingsRow.setting_value
    : (settingsRow?.payload && typeof settingsRow.payload === "object" ? settingsRow.payload : {});
  return {
    ok: true,
    canManage,
    candidates: candidates.map(row => safeRecruitingCandidate(row, { includeOffer: canManage && canManageHr(session) })),
    applicants: candidates.map(row => safeRecruitingCandidate(row, { includeOffer: canManage && canManageHr(session) })),
    positions:jobs,
    jobPostings:jobs,
    interviews:canManage?interviews:interviews.map(({payload,...i})=>({...i,payload:{duration:payload?.duration}})),
    documents:documents.filter(row=>upper(row.document_type,80)!=="EMPLOYMENT_OFFER"||canManageHr(session)).map(recruitingDocumentSummary),
    documentPackets: packets.filter(row=>upper(row.payload?.packetType,80)!=="EMPLOYMENT_OFFER"||canManageHr(session)).map(row=>recruitingPacketSummary(row,canManage)),
    history,
    historySegments: history,
    gaps,
    historyGaps: gaps,
    vetting,
    vettingCases: vetting,
    training,
    trainingRecords: training,
    onboarding,
    onboardingTasks: onboarding,
    mailbox,
    mailboxMessages: mailbox,
    maintenanceSchedule: maintenance,
    integrations,
    integrationSnapshots: integrations,
    settings,
    audit: normalizedAudit,
    auditEvents: normalizedAudit,
    counts: {
      candidates: candidates.length,
      activePositions: jobs.filter(x=>x.status==="PUBLISHED").length,
      interviews: interviews.filter((x) => upper(x.status, 40) === "SCHEDULED").length,
      onboardingOpen: onboarding.filter((x) => !COMPLETE_ONBOARDING_TASK.has(upper(x.status, 40)) && !CANCELED_ONBOARDING_TASK.has(upper(x.status, 40))).length
    }
  };
}

function generateBusinessKey(prefix) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
}

function safeRecruitingCandidate(row = {}, { includeOffer = false } = {}) {
  const hidden = new Set(["wix_member_id", "wixMemberId", "member_id", "memberId", "contact_id", "contactId"]);
  if (!includeOffer) { hidden.add("applicationRequisition"); hidden.add("offerDetails"); hidden.add("offerReview"); hidden.add("offerReturn"); hidden.add("manualApproval"); }
  function scrub(value) {
    if (Array.isArray(value)) return value.map(scrub);
    if (!value || typeof value !== "object") return value;
    return Object.fromEntries(Object.entries(value).filter(([key]) => !hidden.has(key)).map(([key, item]) => [key, scrub(item)]));
  }
  return scrub(row);
}

const OFFER_FIELD_LIMITS = Object.freeze({
  offer_date:32, candidate_first_name:120, candidate_full_name:240, legal_employer:240, operating_brand:180,
  job_title:180, department:180, reports_to:180, employment_type:80, start_date:32, work_location:240,
  schedule:600, travel:600, responsibilities:3000, base_pay:240, payday:240, classification:40,
  additional_pay:3000, benefits:3000, acceptance_deadline:32, contact_name:180, contact_email:320,
  contact_phone:80, signer_name:180, signer_title:180
});
const OPTIONAL_OFFER_FIELDS = new Set(["operating_brand", "contact_phone"]);

function normalizeHireOffer(input, candidate) {
  if (input === null || input === undefined) return null;
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new SkandiError("HR_OFFER_INVALID", "Offer details are invalid.");
  const result = {};
  for (const [key, limit] of Object.entries(OFFER_FIELD_LIMITS)) {
    if (input[key] !== undefined && typeof input[key] !== "string") throw new SkandiError("HR_OFFER_INVALID", "Offer details must be text.");
    const raw = String(input[key] || "").trim();
    if (raw.length > limit || (!OPTIONAL_OFFER_FIELDS.has(key) && !raw)) throw new SkandiError("HR_OFFER_INCOMPLETE", "Complete the offer letter fields before hiring.");
    result[key] = raw;
  }
  const same = (a,b) => String(a || "").trim().replace(/\s+/g," ").toLocaleLowerCase() === String(b || "").trim().replace(/\s+/g," ").toLocaleLowerCase();
  const expectedName = [candidate.first_name, candidate.last_name].filter(Boolean).join(" ");
  if (!same(result.candidate_first_name, candidate.first_name) || !same(result.candidate_full_name, expectedName)) {
    throw new SkandiError("HR_OFFER_CANDIDATE_MISMATCH", "The offer name does not match the selected candidate.", { publicMessage:"The offer name must match the selected candidate. Correct the letter or candidate record before hiring." });
  }
  for (const key of ["offer_date", "start_date", "acceptance_deadline"]) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(result[key]) || isoDateOnly(result[key]) !== result[key]) throw new SkandiError("HR_OFFER_DATE_INVALID", "An offer date is invalid.");
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(result.contact_email)) throw new SkandiError("HR_OFFER_EMAIL_INVALID", "The offer contact email is invalid.");
  if (!["Exempt", "Nonexempt"].includes(result.classification)) throw new SkandiError("HR_OFFER_CLASSIFICATION_INVALID", "The offer classification is invalid.");
  return result;
}

function approvedOfferHtml(value) {
  return String(value||"").replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch])).replace(/\r?\n/g,"<br>");
}

export async function issueRecruitingOfferCore(input={}) {
  const session=await requireHr({manage:true});
  const actorId=text(session.profile?.agentUserId||session.profile?.id,80);
  if(!UUID.test(actorId))throw new SkandiError("HR_ACTOR_REQUIRED","Verified HR identity is required.");
  if(input.action==="AGREEMENT"){
    const {row}=await documentCreatorCore({action:"OPEN",input:{id:text(input.templateId,80),assigned:input.assigned===true}});
    if(row?.kind!=="AGREEMENT"||row.status!=="PUBLISHED"||row.expiresOn&&row.expiresOn<isoDateOnly())
      throw new SkandiError("HR_AGREEMENT_REQUIRED","Choose a current published agreement you can open in Document Creator.");
    const body=row.design.sections.map(s=>[s.title,s.body].filter(Boolean).join("\n")).join("\n\n");
    if(!body||body.length>24000)throw new SkandiError("HR_TEMPLATE_LENGTH","Use an agreement with 1–24,000 characters.");
    return {agreement:{body,reference:[row.code,row.version].join(" · ")}};
  }
  const candidateId=text(input.candidateId,80);
  if(!UUID.test(candidateId))throw new SkandiError("RECRUITING_CANDIDATE_REQUIRED","Select a candidate.");
  const candidate=firstRow(await select("career_applicant_accounts",{id:"eq."+candidateId,limit:1}));
  if(!candidate||["HIRED","REJECTED","WITHDRAWN"].includes(upper(candidate.status,40))||candidate.payload?.recruitingOffer)
    throw new SkandiError("HR_OFFER_CANDIDATE_INVALID","This application cannot receive an offer.");
  const review=candidate.payload?.offerReview;
  if(candidate.updated_at!==input.revision)throw new SkandiError("HR_REVIEW_STALE","Reopen the latest application before reviewing this offer.");
  if(input.action==="APPROVE"){
    if(!review||review.author===actorId||input.approved!==true||review.deadline<isoDateOnly())
      throw new SkandiError("HR_OFFER_REVIEW_REQUIRED","A second HR manager must approve current terms.");
    if(review.requisition){
      const current=await checkRequisition(review.requisition);
      if(current.country!==review.requisition.country||current.region!==review.requisition.region||current.reportingRole!==review.requisition.reportingRole)
        throw new SkandiError("HR_REQUISITION_CHANGED","The employment jurisdiction or reporting line changed. Return the proposal for review.");
    }
    const result=await rpcRequest({functionName:"issue_career_offer",body:{p_candidate_id:candidateId,p_expected_updated_at:candidate.updated_at,p_actor:actorId,
      p_offer_details:review.details||{},p_deadline:review.deadline,p_start_date:review.startDate,p_body_html:`<div>${approvedOfferHtml(review.body)}</div>`}});
    if(result?.reason==="CAPACITY")throw new SkandiError("HR_OFFER_CAPACITY","All approved openings are reserved. Review current offers and headcount.");
    if(result?.ok!==true)throw new SkandiError("HR_OFFER_ISSUE_FAILED","Refresh the application and review the current offer.");
    await recruitingAudit(actorId,"EMPLOYMENT_OFFER_ISSUED","candidate",candidate.applicant_id||candidate.id,{packetId:result.packetId,documentId:result.documentId});
    const notice=await recruitingNotice(candidate,"OFFER",result.packetId);
    return {ok:true,packetId:result.packetId,documentId:result.documentId,message:"Offer published in the portal. Notification status · "+notice};
  }
  const payload={...candidate.payload};
  if(input.action==="RETURN"&&review){
    if(!text(input.reason,800))throw new SkandiError("HR_REVIEW_REASON","Explain the requested change.");
    delete payload.offerReview;
    payload.offerReturn={reason:text(input.reason,800),by:actorId};
  }else{
    if(review||input.action!=="SUBMIT")throw new SkandiError("HR_OFFER_PENDING","Resolve the pending review before submitting new terms.");
    const details=input.offerDetails?normalizeHireOffer(input.offerDetails,candidate):null;
    const deadline=text(details?.acceptance_deadline||input.acceptanceDeadline,32),startDate=text(details?.start_date||input.startDate,32);
    const body=text(input.approvedOfferText,24000),pay=text(details?.base_pay||input.pay,240);
    if(input.approved!==true||!pay||!body.includes(pay)||body.length<100||approvedOfferHtml(body).length>29980||
      !body.toLowerCase().includes([candidate.first_name,candidate.last_name].join(" ").toLowerCase())||/\{\{[^}]+\}\}/.test(body))
      throw new SkandiError("HR_OFFER_REVIEW_REQUIRED","Include the applicant’s full name and exact base pay in the reviewed text. Resolve any template fields.");
    if(![deadline,startDate].every(d=>/^\d{4}-\d\d-\d\d$/.test(d)&&isoDateOnly(d)===d)||deadline<isoDateOnly()||startDate<deadline)
      throw new SkandiError("HR_OFFER_DATE_INVALID","Check the acceptance deadline and start date.");
    const position=candidate.position_id?firstRow(await select("career_positions",{position_id:"eq."+candidate.position_id,limit:1})):null;
    const requisition=candidate.payload?.applicationRequisition||(position?.payload?.review?.approvedBy?position.payload.requisition:null);
    if(position?.payload?.requisition&&!requisition)throw new SkandiError("HR_REQUISITION_PENDING","Approve the requisition before submitting terms.");
    payload.offerReview={author:actorId,submittedAt:new Date().toISOString(),details,deadline,startDate,body,pay,requisition,source:text(input.reference,160)};
    delete payload.offerReturn;
  }
  const saved=firstRow(await restRequest({table:"career_applicant_accounts",method:"PATCH",query:{id:"eq."+candidateId,updated_at:"eq."+candidate.updated_at},body:{payload,updated_at:new Date().toISOString()}}));
  if(!saved)throw new SkandiError("HR_OFFER_CHANGED","The application changed. Refresh and try again.");
  await recruitingAudit(actorId,review?"OFFER_RETURNED":"OFFER_SUBMITTED","candidate",candidateId,{});
  return {ok:true,message:review?"Returned for changes.":"Submitted for independent pay and offer review."};
}

async function acceptedRecruitingOffer(candidate) {
  const offer=portalObject(candidate.payload?.recruitingOffer);
  if(!offer.documentId||!offer.packetId||!offer.acceptanceDeadline)throw new SkandiError("HR_OFFER_ACCEPTANCE_REQUIRED","Issue the approved employment offer and record candidate acceptance before hiring.");
  const [packet,doc,acknowledgements]=await Promise.all([
    select("career_document_packets",{packet_id:`eq.${offer.packetId}`,candidate_id:`eq.${candidate.id}`,limit:1}).then(firstRow),
    select("career_documents",{document_id:`eq.${offer.documentId}`,candidate_id:`eq.${candidate.id}`,limit:1}).then(firstRow),
    select("document_acknowledgements",{entity_id:`eq.${offer.documentId}`,status:"eq.ACKNOWLEDGED",active:"eq.true",limit:10})
  ]);
  const signed=acknowledgements.some(ack=>ack.payload?.domain==="CAREERS"&&ack.payload?.packetId===offer.packetId&&ack.payload?.candidateId===candidate.id&&ack.payload?.electronicConsent===true&&ack.member_id===candidate.email&&Boolean(ack.file_url)&&Number.isFinite(Date.parse(ack.payload?.executedAt))&&String(ack.payload.executedAt).slice(0,10)<=offer.acceptanceDeadline);
  if(!signed||packet?.status!=="COMPLETED"||!["ACKNOWLEDGED","VERIFIED"].includes(upper(doc?.verification_status,40)))throw new SkandiError("HR_OFFER_ACCEPTANCE_REQUIRED","Candidate acceptance of the issued offer is required before hiring.");
  return offer;
}

// Claim a persisted hire event before calling Wix. This is deliberately a
// manual-retry workflow: a timeout can mean Wix accepted an event even when
// the caller never received an acknowledgement.
async function dispatchRecruitingHireAutomation(candidate, actorId) {
  const currentPayload = { ...portalObject(candidate.payload) };
  const onboarding = { ...portalObject(currentPayload.staffOnboarding) };
  const event = { ...portalObject(onboarding.hireAutomation) };
  if (!event.eventId) return { state:"not_recorded" };
  if (event.state === "accepted") return { state:"accepted", contactLinked:event.contactLinked === true };
  if (event.state === "sending" && Date.now() - Date.parse(event.attemptedAt || "") < 300000) return { state:"sending" };
  const sending = { ...event, state:"sending", attemptedAt:new Date().toISOString() };
  onboarding.hireAutomation = sending;
  currentPayload.staffOnboarding = onboarding;
  const claimed = firstRow(await restRequest({
    table:"career_applicant_accounts", method:"PATCH",
    query:{ id:`eq.${candidate.id}`, status:"eq.hired", updated_at:candidate.updated_at ? `eq.${candidate.updated_at}` : "is.null" },
    body:{ payload:currentPayload, updated_at:new Date().toISOString() }
  }));
  if (!claimed) return { state:"conflict" };
  let delivery = { state:"unconfirmed", contactLinked:false };
  try {
    let employee = { sk_id:onboarding.skId || "", corporate_email_address:onboarding.corporateEmail || "" };
    if (UUID.test(String(onboarding.agentUserId || ""))) {
      const row = firstRow(await select("agent_users", { select:"id,sk_id,corporate_email_address,contact_id", id:`eq.${onboarding.agentUserId}`, limit:1 }));
      if (row) employee = row;
    }
    const positionId = text(candidate.position_id, 120);
    const position = positionId ? firstRow(await select("career_positions", { select:"position_id,title,department,location,employment_type", position_id:`eq.${positionId}`, limit:1 })) || {} : {};
    const payload = makeHireAutomationPayload({ candidate, employee, position, event, offer:onboarding.offerDetails || null });
    delivery = await dispatchHireAutomation(payload);
  } catch (_) {
    delivery = { state:"unconfirmed", contactLinked:false };
  }
  const finalPayload = { ...portalObject(claimed.payload) };
  const finalOnboarding = { ...portalObject(finalPayload.staffOnboarding) };
  finalOnboarding.hireAutomation = { ...sending, state:delivery.state, contactLinked:delivery.contactLinked === true, completedAt:new Date().toISOString() };
  finalPayload.staffOnboarding = finalOnboarding;
  try {
    const marked = firstRow(await restRequest({
      table:"career_applicant_accounts", method:"PATCH",
      query:{ id:`eq.${candidate.id}`, status:"eq.hired", updated_at:claimed.updated_at ? `eq.${claimed.updated_at}` : "is.null" },
      body:{ payload:finalPayload, updated_at:new Date().toISOString() }
    }));
    if (!marked) return { state:"unconfirmed", contactLinked:delivery.contactLinked === true };
  } catch (_) { return { state:"unconfirmed", contactLinked:delivery.contactLinked === true }; }
  await recruitingAudit(actorId, "HIRE_AUTOMATION_ATTEMPTED", "candidate", candidate.applicant_id || candidate.id, { eventId:event.eventId, state:delivery.state });
  return delivery;
}

export async function retryRecruitingHireAutomationCore({ id = "" } = {}) {
  const session = await requireRecruiting({ manage:true });
  await requireHr({ manage:true });
  const cleanId = text(id, 80);
  if (!UUID.test(cleanId)) throw new SkandiError("RECRUITING_CANDIDATE_NOT_FOUND", "Candidate not found.");
  const candidate = firstRow(await select("career_applicant_accounts", { select:"*", id:`eq.${cleanId}`, limit:1 }));
  if (!candidate || upper(candidate.status, 80) !== "HIRED") throw new SkandiError("HR_HIRE_AUTOMATION_CANDIDATE_REQUIRED", "Only a hired candidate can be retried.");
  const hireAutomation = await dispatchRecruitingHireAutomation(candidate, text(session.profile?.agentUserId || session.profile?.id, 80) || null);
  return { ok:true, candidate:safeRecruitingCandidate(candidate), hireAutomation };
}

export async function saveRecruitingCandidateCore(input = {}) {
  const session = await requireRecruiting({ manage: true });
  const actorId = text(session.profile?.agentUserId || session.profile?.id, 80) || null;
  const id = text(input.id, 80);
  const previous = id && UUID.test(id) ? firstRow(await select("career_applicant_accounts", { select: "id,applicant_id,candidate_profile_id,email,position_id,status,payload,updated_at", id: `eq.${id}`, limit: 1 })) : null;
  if (id && !previous) throw new SkandiError("RECRUITING_CANDIDATE_NOT_FOUND", "Candidate not found.");
  const applicantId = text(input.applicantId || input.candidateId, 120) || generateBusinessKey("CAND");
  const firstName = text(input.firstName, 120), lastName = text(input.lastName, 120), email = normalizeCorporateEmail(input.email);
  if(previous?.candidate_profile_id&&input.positionId&&input.positionId!==previous.position_id)throw new SkandiError("HR_APPLICATION_LOCKED","A verified application cannot be moved to a different vacancy.");
  if (previous?.candidate_profile_id && email !== normalizeCorporateEmail(previous.email)) throw new SkandiError("CAREERS_VERIFIED_EMAIL_IMMUTABLE","The verified candidate email cannot be edited through Recruiting.");
  if (upper(previous?.status,80)==="HIRED") throw new SkandiError("HR_HIRED_RECORD_IMMUTABLE","Use the employee workspace for changes to a completed hire.");
  const wantsHire = upper(input.status || input.stage, 80) === "HIRED";
  if (wantsHire) throw new SkandiError("HR_HIRE_WORKFLOW","Save this candidate first and use the hire action.");
  if (!firstName || !lastName) throw new SkandiError("RECRUITING_CANDIDATE_NAME_REQUIRED", "Candidate name is required.");
  const candidatePayload = { ...portalObject(input.payload) };
  delete candidatePayload.staffOnboarding;
  delete candidatePayload.recruitingOffer;
  delete candidatePayload.offerReview;
  delete candidatePayload.offerReturn;
  delete candidatePayload.applicationLanguage;
  delete candidatePayload.talentPoolConsentAt;
  delete candidatePayload.applicationRequisition;
  if(previous?.payload?.offerReview||previous?.payload?.recruitingOffer)throw new SkandiError("OFFER_IN_REVIEW","Resolve the offer before editing the applicant.");
  if(!wantsHire&&!["APPLIED","SCREENING","INTERVIEW","SRA","DGR"].includes(upper(input.status||input.stage||"APPLIED",80)))throw new SkandiError("RECRUITING_STAGE_INVALID","Use the stage action to change this application.");
  const body = {
    ...(!id ? { applicant_id: applicantId } : {}),
    position_id: text(input.positionId || previous?.position_id, 120) || null,
    first_name: firstName,
    last_name: lastName,
    email,
    phone: text(input.phone, 80) || null,
    status: text(input.status || input.stage, 80) || "applied",
    resume_url: text(input.resumeUrl, 1500) || null,
    cover_letter_url: text(input.coverLetterUrl, 1500) || null,
    payload: { ...portalObject(previous?.payload), ...candidatePayload, positionApplied: text(input.positionApplied, 180) || undefined, location: text(input.location, 180) || undefined },
    updated_at: new Date().toISOString()
  };
  const saved = id
    ? firstRow(await restRequest({ table: "career_applicant_accounts", method: "PATCH", query: { id: `eq.${id}`, updated_at: previous.updated_at ? `eq.${previous.updated_at}` : "is.null" }, body }))
    : firstRow(await restRequest({ table: "career_applicant_accounts", method: "POST", body }));
  if (!saved) throw new SkandiError("RECRUITING_CANDIDATE_CHANGED", "The candidate changed. Refresh before retrying.");
  await recruitingAudit(actorId, id ? "CANDIDATE_UPDATED" : "CANDIDATE_CREATED", "candidate", saved?.applicant_id || applicantId, { status: body.status, positionId: body.position_id });
  return { ok: true, candidate: safeRecruitingCandidate(saved || { id, ...body }) };
}

export async function updateRecruitingCandidateStageCore({ id = "", status = "", staffEmail = "", offerDetails = null, exceptionReference = "" } = {}) {
  const session = await requireRecruiting({ manage: true });
  const actorId = text(session.profile?.agentUserId || session.profile?.id, 80) || null;
  const cleanId = text(id, 80), cleanStatus = text(status, 80);
  if (!cleanId || !cleanStatus) throw new SkandiError("RECRUITING_STAGE_INPUT_REQUIRED", "Candidate and status are required.");
  const candidate = firstRow(await select("career_applicant_accounts", { select:"*", id:`eq.${cleanId}`, limit:1 }));
  if (!candidate) throw new SkandiError("RECRUITING_CANDIDATE_NOT_FOUND", "Candidate not found.");
  if (!["APPLIED","SCREENING","INTERVIEW","SRA","DGR","OFFER","REJECTED","WITHDRAWN","HIRED"].includes(upper(cleanStatus,80))) throw new SkandiError("RECRUITING_STAGE_INVALID","Choose a valid recruiting stage.");
  if (upper(candidate.status,80)==="HIRED" && upper(cleanStatus,80)!=="HIRED") throw new SkandiError("HR_HIRED_RECORD_IMMUTABLE","Use the employee lifecycle workflow to change a hired employee.");
  if (/^(WITHDRAWN|REJECTED)$/i.test(candidate.status))throw new SkandiError("CLOSED_APPLICATION","This application is closed.");
  if (upper(cleanStatus, 80) !== "HIRED") {
    if (candidate.payload?.recruitingOffer||candidate.payload?.offerReview)throw new SkandiError("HR_OFFER_OPEN","Resolve the offer before changing the stage.");
    if(upper(cleanStatus,80)==="OFFER")throw new SkandiError("HR_OFFER_ISSUE_REQUIRED","Use the approved offer action to issue the candidate offer.");
    const saved = firstRow(await restRequest({ table:"career_applicant_accounts", method:"PATCH", query:{id:`eq.${cleanId}`,...(candidate.updated_at?{updated_at:"eq."+candidate.updated_at}:{})}, body:{status:cleanStatus,updated_at:new Date().toISOString()} }));
    if (!saved) throw new SkandiError("RECRUITING_STAGE_SAVE_FAILED", "Candidate stage could not be saved.");
    await recruitingAudit(actorId,"CANDIDATE_STAGE_CHANGED","candidate",saved.applicant_id || cleanId,{status:cleanStatus});
    const notice=upper(cleanStatus,80)==="REJECTED"?await recruitingNotice(saved,"REJECTED",saved.id):"";
    return {ok:true,candidate:safeRecruitingCandidate(saved),...(notice?{message:"Application closed. Notification status · "+notice}:{})};
  }
  await requireHr({ manage:true });
  const isNewHire = upper(candidate.status, 80) !== "HIRED";
  const issuedOffer=(candidate.candidate_profile_id||candidate.payload?.recruitingOffer||candidate.payload?.offerReview||candidate.position_id) && isNewHire ? await acceptedRecruitingOffer(candidate) : null;
  if(isNewHire&&!issuedOffer&&!text(exceptionReference,300))
    throw new SkandiError("HR_MANUAL_HIRE_EVIDENCE","Record the HR approval reference for this manual hire.");
  const preparedOffer = normalizeHireOffer(issuedOffer ? (Object.keys(portalObject(issuedOffer.offerDetails)).length?issuedOffer.offerDetails:null) : offerDetails, candidate);
  const loginEmail = normalizeCorporateEmail(staffEmail || candidate.email);
  const personalEmail = normalizeCorporateEmail(candidate.email);
  const corporateEmail = plannedCorporateEmail(candidate.first_name, candidate.last_name);
  const existingCandidateMember = text(candidate.wix_member_id, 120);
  if (existingCandidateMember) {
    const found = memberSummary(await findWixMemberByCorporateEmail(loginEmail));
    if (!found?.id || found.id !== existingCandidateMember) throw new SkandiError("HR_CANDIDATE_MEMBER_MISMATCH", "The candidate member does not match the staff login email.", {publicMessage:"The candidate's existing account does not match that email. Check the account before continuing."});
  }
  if (!existingCandidateMember && candidate.email && normalizeCorporateEmail(candidate.email) !== loginEmail) {
    const applicantAccount = memberSummary(await findWixMemberByCorporateEmail(candidate.email));
    if (applicantAccount?.id) throw new SkandiError("HR_CANDIDATE_MEMBER_REVIEW_REQUIRED", "The candidate has an existing account with a different login.", {publicMessage:"The candidate already has an account under a different email. Review the account before continuing."});
  }
  const matches = await select("agent_users", {select:"*",or:`(corporate_email_address.ilike.${loginEmail},email.ilike.${loginEmail},corporate_email_address.ilike.${corporateEmail},email.ilike.${corporateEmail})`,limit:2});
  if (matches.length > 1) throw new SkandiError("HR_EMPLOYEE_EMAIL_AMBIGUOUS", "Staff email matches multiple employees.", {publicMessage:"That email matches more than one employee. Review the records before continuing."});
  const matched = firstRow(matches);
  const linkedCandidate = text(matched?.payload?.successFactors?.recruitingApplicantId, 80);
  if (matched && linkedCandidate !== cleanId) throw new SkandiError("HR_EMPLOYEE_EMAIL_EXISTS", "Staff email belongs to an existing employee.", {publicMessage:"That staff email is already assigned. Review the existing employee before continuing."});
  let memberId = text(matched?.wix_member_id || matched?.member_id, 120);
  let employee = matched ? safeAgent(matched) : null;
  let passwordSetupPending = candidate.payload?.staffOnboarding?.passwordSetupPending === true;
  if (matched && !memberId) {
    const recovered = await provisionWixMemberForAgent(matched, {onlyIfCreated:true});
    memberId = recovered.member?.id || "";
    employee = recovered.employee;
    passwordSetupPending = recovered.created === true && recovered.passwordEmailSent !== true;
  }
  if (!matched) {
    const created = await createEmployeeCore({firstName:candidate.first_name,lastName:candidate.last_name,phone:candidate.phone||"",corporateEmail,personalEmail,wixLoginEmail:loginEmail,recruitingApplicantId:cleanId,passwordEmailForNewMemberOnly:true,...(issuedOffer?{employmentStartDate:issuedOffer.startDate,employmentOfferReference:issuedOffer.documentId}:{})});
    memberId = created.wixMember?.member?.id || "";
    employee = created.employee;
    passwordSetupPending = created.wixMember?.created === true && created.wixMember?.passwordEmailSent !== true;
  }
  if (!memberId || (existingCandidateMember && memberId !== existingCandidateMember)) throw new SkandiError("HR_WIX_MEMBER_PROVISION_INCOMPLETE", "Staff account could not be verified.");
  const payload = candidate.payload && typeof candidate.payload === "object" ? {...candidate.payload} : {};
  const existingOnboarding = { ...portalObject(payload.staffOnboarding) };
  if(isNewHire&&!issuedOffer)existingOnboarding.manualApproval={reference:text(exceptionReference,300),actorId};
  if(isNewHire&&candidate.payload?.offerReview?.requisition)existingOnboarding.requisition=candidate.payload.offerReview.requisition;
  if (isNewHire && !preparedOffer) delete existingOnboarding.offerDetails;
  const hiredAt = new Date().toISOString();
  payload.staffOnboarding = {
    ...existingOnboarding, agentUserId:employee?.id || matched?.id, skId:employee?.skId || matched?.sk_id,
    corporateEmail:matched?.corporate_email_address || corporateEmail, workspaceProvisioningStatus:"PLANNED", passwordSetupPending,
    ...(preparedOffer ? { offerDetails:preparedOffer } : {}),
    ...(isNewHire ? { hireAutomation:{ eventId:`hire:${cleanId}:${Date.now()}`, occurredAt:hiredAt, state:"pending" } } : {})
  };
  const saved = firstRow(await restRequest({table:"career_applicant_accounts",method:"PATCH",query:{id:`eq.${cleanId}`,status:`eq.${candidate.status}`,...(candidate.updated_at?{updated_at:"eq."+candidate.updated_at}:{})},body:{status:"hired",wix_member_id:memberId,payload,updated_at:new Date().toISOString()}}));
  if (!saved) throw new SkandiError("RECRUITING_HIRE_RETRY", "Candidate changed during staff provisioning.", {publicMessage:"The staff account was created, but the candidate changed. Refresh and retry."});
  await recruitingAudit(actorId,"CANDIDATE_HIRED","candidate",saved.applicant_id || cleanId,{status:"hired",skId:employee?.skId || ""});
  let onboardingPlanPending=false;
  if (isNewHire) {
    try { await ensureHireOnboardingPlan(saved,actorId); }
    catch (_) { onboardingPlanPending=true; await recruitingAudit(actorId,"ONBOARDING_PLAN_RETRY_REQUIRED","candidate",saved.applicant_id||cleanId,{}); }
  }
  let hireAutomation = { state:"already_hired" };
  if (isNewHire) {
    try { hireAutomation = await dispatchRecruitingHireAutomation(saved, actorId); }
    catch (_) { hireAutomation = { state:"unconfirmed" }; }
  }
  return {ok:true,candidate:safeRecruitingCandidate(saved),employee,passwordSetupPending,onboardingPlanPending,hireAutomation};
}

async function checkRequisition(q) {
  if (!UUID.test(q.manager)||!/^[\w-]+$/.test(q.base)||!/^[\w-]+$/.test(q.role)) throw new SkandiError("INVALID_REQUISITION","Select an active manager, base and role.");
  const one = (table,filters)=>select(table,{...filters,active:"eq.true",limit:1}).then(firstRow);
  const [role,base,rule,manager,region]=await Promise.all([
    one("org_job_roles",{role_id:"eq."+q.role}),one("org_bases",{code:"eq."+q.base}),
    one("org_role_base_rules",{role_id:"eq."+q.role,base_code:"eq."+q.base}),
    one("agent_users",{id:"eq."+q.manager,select:"id,employment_status"}),one("hr_base_jurisdictions",{base_code:"eq."+q.base})
  ]);
  const country=base&&await one("hr_country_rules",{country_code:"eq."+base.country_code,employment_enabled:"eq.true"});
  if(!rule||!role||!country||!manager||ACTIVE_EMPLOYMENT_BLOCK.has(upper(manager.employment_status,80))||region&&region.country_code!==base.country_code)
    throw new SkandiError("INVALID_REQUISITION","Check role eligibility, employment country and active hiring manager.");
  if(role.reports_to_role_id){
    const assignment=await currentAssignment(q.manager);
    if(assignment?.role_id!==role.reports_to_role_id)throw new SkandiError("INVALID_MANAGER","Select the current reporting manager for this role.");
  }
  return {...q,reportingRole:role.reports_to_role_id||"",country:base.country_code,region:region?.region_code||"",payrollRegion:region?.payroll_region||""};
}

export async function saveRecruitingPositionCore(input = {}) {
  return changeVacancy(input,upper(input.action||"SAVE",20));
}
async function changeVacancy(input,action) {
  const session=await requireRecruiting({manage:true});
  const actor=text(session.profile?.agentUserId||session.profile?.id,80);
  const id=text(input.id,80);
  const previous=id&&UUID.test(id)?firstRow(await select("career_positions",{id:"eq."+id,limit:1})):null;
  if(id&&!previous)throw new SkandiError("RECRUITING_POSITION_NOT_FOUND","Position not found.");
  const positionId=previous?.position_id||generateBusinessKey("JOB");
  const body=vacancyChange({input,actor,previous,hr:canManageHr(session),positionId,action,now:new Date().toISOString()});
  if(["SUBMIT","PUBLISH"].includes(action))body.payload.requisition=await checkRequisition(body.payload.requisition);
  const position=firstRow(await restRequest({table:"career_positions",method:id?"PATCH":"POST",
    query:id?{id:"eq."+id,updated_at:"eq."+previous.updated_at}:{},body}));
  if(!position)throw new SkandiError("RECRUITING_CONFLICT","Refresh the current vacancy before saving.");
  await recruitingAudit(actor,"POSITION_"+action,"position",positionId,{status:body.payload.status});
  return {ok:true,position,message:({SAVE:"Draft saved.",SUBMIT:"Submitted for independent HR approval.",RETURN:"Returned for changes.",PUBLISH:"Approved. Careers follows the saved publication window.",CLOSE:"Vacancy closed."})[action]};
}

export async function saveRecruitingInterviewCore(input = {}) {
  const session=await requireRecruiting({manage:true});
  const actor=text(session.profile?.agentUserId||session.profile?.id,80);
  if(!UUID.test(input.candidateId))throw new SkandiError("RECRUITING_CANDIDATE_REQUIRED","Select a candidate.");
  const candidate=firstRow(await select("career_applicant_accounts",{id:"eq."+input.candidateId,limit:1}));
  if(!candidate||/^(HIRED|REJECTED|WITHDRAWN)$/i.test(candidate.status))throw new SkandiError("RECRUITING_INTERVIEW_CLOSED","Select an active application.");
  const old=input.id&&UUID.test(input.id)?firstRow(await select("career_interviews",{id:"eq."+input.id,limit:1})):null;
  if(input.id&&!old)throw new SkandiError("RECRUITING_INTERVIEW_MISSING","Interview not found.");
  const body=interviewChange(input,old,actor,new Date().toISOString());
  body.interview_id=old?.interview_id||generateBusinessKey("INT");
  const interview=firstRow(await restRequest({table:"career_interviews",method:old?"PATCH":"POST",
    query:old?{id:"eq."+old.id,updated_at:"eq."+old.updated_at}:{},body}));
  if(!interview)throw new SkandiError("RECRUITING_CONFLICT","The interview changed. Reload before saving.");
  await recruitingAudit(actor,"INTERVIEW_"+body.status,"interview",body.interview_id,{candidateId:input.candidateId});
  const kind=body.status==="SCHEDULED"&&old?.payload?.invitation!==body.payload.invitation?"INTERVIEW":
    body.status==="CANCELLED"&&old?.status==="SCHEDULED"?"CANCELLED":"";
  const notice=kind?await recruitingNotice(candidate,kind,interview.id+"-"+Date.parse(body.updated_at)):"";
  return {ok:true,interview,message:"Interview saved."+(notice?" Notification status · "+notice:"")};
}


export async function saveRecruitingVettingCore(input = {}) {
  const session = await requireRecruiting({ manage: true });
  const actorId = text(session.profile?.agentUserId || session.profile?.id, 80) || null;
  const id = text(input.id, 80);
  const vettingId = text(input.vettingId, 120) || generateBusinessKey("SRA");
  const candidateId = text(input.candidateId, 120);
  if (!candidateId) throw new SkandiError("RECRUITING_CANDIDATE_REQUIRED", "Candidate is required.");
  const body = {
    vetting_id: vettingId,
    candidate_id: candidateId,
    status: text(input.status, 80) || "STARTED",
    requested_by_agent_user_id: actorId,
    payload: input.payload && typeof input.payload === "object" ? input.payload : {},
    updated_at: new Date().toISOString()
  };
  const saved = id
    ? firstRow(await restRequest({ table: "career_sra_vetting", method: "PATCH", query: { id: `eq.${id}` }, body }))
    : firstRow(await restRequest({ table: "career_sra_vetting", method: "POST", body }));
  await recruitingAudit(actorId, id ? "VETTING_UPDATED" : "VETTING_STARTED", "vetting", saved?.vetting_id || vettingId, { candidateId, status: body.status });
  return { ok: true, vetting: saved || { id, ...body } };
}

// Required pre-access gates are deliberately manual HR attestations. No task
// grants access or asserts a provider has completed work.
const HIRE_ONBOARDING_GATES = Object.freeze([
  ["IDENTITY","Review identity and personal details"],
  ["EMPLOYMENT","Verify signed employment agreement and applicable right-to-work evidence"],
  ["REQUIREMENTS","Review role/base/jurisdiction requirements and required pre-access vetting"],
  ["ASSIGNMENT","Confirm effective organization assignment and reporting manager"],
  ["ACCOUNT","Verify Wix staff identity, password setup and working corporate mailbox"],
  ["RELEASE","Approve employee access release"]
]);

async function ensureHireOnboardingPlan(candidate, actorId) {
  if (!UUID.test(String(candidate?.id || "")) || upper(candidate.status,40) !== "HIRED" || !UUID.test(String(candidate.payload?.staffOnboarding?.agentUserId || ""))) {
    throw new SkandiError("HR_ONBOARDING_HIRE_REQUIRED","Hire and link the employee before preparing onboarding.");
  }
  const position=candidate.position_id?firstRow(await select("career_positions",{position_id:"eq."+candidate.position_id,limit:1})):null;
  const q=candidate.payload?.staffOnboarding?.requisition||candidate.payload?.applicationRequisition||position?.payload?.requisition;
  const role=q?.role?firstRow(await select("hr_role_requirements",{role_id:"eq."+q.role,active:"eq.true",limit:1})):null;
  const country=q?.country?firstRow(await select("hr_country_rules",{country_code:"eq."+q.country,active:"eq.true",limit:1})):null;
  const due=candidate.payload?.recruitingOffer?.startDate;
  const extra=planGates(q,role,country).map(([key,team,label])=>[key,label,team]);
  const tasks = [...HIRE_ONBOARDING_GATES,...extra].map(([key,taskName,team="HR"])=>({
    task_id:`ONB-${candidate.id}-${key}`, candidate_id:candidate.id, task_name:taskName,
    status:"OPEN", owner_agent_user_id:actorId,due_at:due?due+"T00:00:00Z":null,
    payload:{systemRequired:true,team,gate:key,applicantVisible:team==="HR"||team==="Manager",description:"Recruiting/HR must verify the applicable evidence and record a review reference before completion."},
    updated_at:new Date().toISOString()
  }));
  await restRequest({table:"career_onboarding_tasks",method:"POST",query:{on_conflict:"task_id"},prefer:"resolution=ignore-duplicates,return=representation",body:tasks});
  const saved=await selectAllPaged("career_onboarding_tasks",{select:"task_id,status,payload",candidate_id:`eq.${candidate.id}`,order:"id.asc"});
  if (!tasks.every(task=>saved.some(row=>row.task_id===task.task_id && row.payload?.systemRequired===true))) throw new SkandiError("HR_ONBOARDING_PLAN_INCOMPLETE","The onboarding plan was not fully created. Retry preparation.");
  return {ok:true,taskCount:tasks.length};
}

export async function prepareRecruitingOnboardingCore({candidateId=""}={}) {
  const session=await requireHr({manage:true});
  if (!UUID.test(candidateId)) throw new SkandiError("RECRUITING_CANDIDATE_REQUIRED","Select a hired candidate.");
  const candidate=firstRow(await select("career_applicant_accounts",{select:"*",id:`eq.${candidateId}`,limit:1}));
  const employeeId=candidate?.payload?.staffOnboarding?.agentUserId;
  const employee=UUID.test(String(employeeId||""))?await findAgent({agentUserId:employeeId}):null;
  if (!employee || employee.payload?.successFactors?.recruitingApplicantId!==candidateId || upper(employee.employment_status,40)!=="ONBOARDING") throw new SkandiError("HR_ONBOARDING_HIRE_REQUIRED","A linked employee in onboarding is required.");
  const actor=text(session.profile?.agentUserId||session.profile?.id,80)||null;
  const result=await ensureHireOnboardingPlan(candidate,actor);
  await recruitingAudit(actor,"ONBOARDING_PLAN_PREPARED","candidate",candidate.applicant_id||candidate.id,{taskCount:result.taskCount});
  return result;
}

export async function saveRecruitingOnboardingTaskCore(input = {}) {
  const session = await requireRecruiting({ manage: true });
  const actorId = text(session.profile?.agentUserId || session.profile?.id, 80) || null;
  const id = text(input.id, 80);
  const previous = id && UUID.test(id)
    ? firstRow(await select("career_onboarding_tasks", { id: `eq.${id}`, limit: 1 }))
    : null;
  if (id && !previous) throw new SkandiError("RECRUITING_ONBOARDING_TASK_NOT_FOUND", "Onboarding task not found.");
  const taskId = previous?.task_id || text(input.taskId, 120) || generateBusinessKey("ONB");
  const candidateId = previous?.candidate_id || text(input.candidateId, 120);
  const taskName = text(input.taskName ?? previous?.task_name, 180);
  if (!candidateId || !taskName) throw new SkandiError("RECRUITING_ONBOARDING_INPUT_REQUIRED", "Candidate and task name are required.");
  const status = upper(input.status || previous?.status || "OPEN", 80);
  const requiredGate = previous?.payload?.systemRequired === true;
  if (requiredGate) {
    await requireHr({manage:true});
    if (CANCELED_ONBOARDING_TASK.has(status) || upper(input.assignee,30)==="EMPLOYEE" ||
        (input.taskName!==undefined && text(input.taskName,180)!==previous.task_name))
      throw new SkandiError("HR_ONBOARDING_GATE_REQUIRED","Required HR access gates cannot be cancelled, renamed or assigned to the employee.");
    if (COMPLETE_ONBOARDING_TASK.has(status) && !text(input.notes ?? previous.payload?.notes,1000))
      throw new SkandiError("HR_ONBOARDING_EVIDENCE_REQUIRED","Record a review reference before completing this required gate.");
  }
  if (!["OPEN","IN_PROGRESS",...COMPLETE_ONBOARDING_TASK,...CANCELED_ONBOARDING_TASK].includes(status)) throw new SkandiError("HR_ONBOARDING_STATUS_INVALID","Choose a valid onboarding task status.");
  let owner = previous ? previous.owner_agent_user_id : actorId;
  const assignee = upper(input.assignee || "", 30);
  if (assignee === "RECRUITING") owner = actorId;
  else if (assignee === "EMPLOYEE") {
    if (!/^[A-Za-z0-9_-]+$/.test(candidateId)) throw new SkandiError("RECRUITING_CANDIDATE_REQUIRED", "Candidate is required.");
    const candidate = firstRow(await select("career_applicant_accounts", { select: "id,applicant_id,status,payload", ...(UUID.test(candidateId) ? { id:`eq.${candidateId}` } : { applicant_id:`eq.${candidateId}` }), limit: 1 }));
    const employeeId = text(candidate?.payload?.staffOnboarding?.agentUserId,80);
    const employee = UUID.test(employeeId) ? await findAgent({agentUserId:employeeId}) : null;
    if (upper(candidate?.status,40) !== "HIRED" || !employee || employee.active !== true || text(employee.payload?.successFactors?.recruitingApplicantId,80) !== text(candidate.id,80)) {
      throw new SkandiError("RECRUITING_ONBOARDING_EMPLOYEE_NOT_LINKED", "Hire and link the employee before assigning this task to them.");
    }
    owner = employee.id;
  } else if (assignee && assignee !== "KEEP") throw new SkandiError("RECRUITING_ONBOARDING_ASSIGNEE_INVALID", "Choose a valid task owner.");
  const body = {
    task_id: taskId,
    candidate_id: candidateId,
    task_name: taskName,
    status,
    due_at: input.dueAt === undefined ? previous?.due_at || null : text(input.dueAt, 80) || null,
    completed_at: COMPLETE_ONBOARDING_TASK.has(status) ? (previous?.completed_at || text(input.completedAt, 80) || new Date().toISOString()) : null,
    owner_agent_user_id: owner,
    payload: { ...portalObject(previous?.payload), ...Object.fromEntries(Object.entries(portalObject(input.payload)).filter(([key])=>!["systemRequired","gate","team","applicantVisible"].includes(key))), ...(input.notes !== undefined ? {notes:text(input.notes,1000)} : {}) },
    updated_at: new Date().toISOString()
  };
  const saved = previous
    ? firstRow(await restRequest({
      table: "career_onboarding_tasks",
      method: "PATCH",
      query: { id: `eq.${id}`, updated_at: previous.updated_at ? `eq.${previous.updated_at}` : "is.null" },
      body
    }))
    : firstRow(await restRequest({ table: "career_onboarding_tasks", method: "POST", body }));
  if (!saved) throw new SkandiError("RECRUITING_ONBOARDING_TASK_CHANGED", "The onboarding task changed. Refresh before retrying.");
  await recruitingAudit(actorId, id ? "ONBOARDING_TASK_UPDATED" : "ONBOARDING_TASK_CREATED", "onboarding", saved?.task_id || taskId, { candidateId, status });
  return { ok: true, task: saved || { id, ...body } };
}

async function staffOnboardingRoles(accessRole) {
  let configured;
  try {
    const secret = await elevatedGetSecret(WIX_STAFF_ROLE_SECRET);
    configured = JSON.parse(typeof secret === "string" ? secret : secret.value);
  } catch (_) {
    throw new SkandiError("HR_WIX_STAFF_ROLES_NOT_CONFIGURED", "Configure the Wix staff role IDs before completing onboarding.");
  }
  const baseRole = text(configured?.SKANDI_STAFF, 80);
  const hiredRole = text(configured?.[accessRole], 80);
  if (!UUID.test(baseRole) || !UUID.test(hiredRole) || baseRole.toLowerCase() === hiredRole.toLowerCase()) {
    throw new SkandiError("HR_WIX_STAFF_ROLE_NOT_MAPPED", "The Wix Staff role and the employee’s assigned access role need distinct role IDs.");
  }
  return [baseRole, hiredRole];
}

async function requireCompletedOnboardingTasks(candidate) {
  const candidateKeys = [...new Set([candidate.id, candidate.applicant_id])].filter(Boolean);
  if (candidateKeys.some(key => !/^[A-Za-z0-9_-]+$/.test(key))) {
    throw new SkandiError("HR_ONBOARDING_CANDIDATE_ID_INVALID", "This candidate’s recruiting reference needs review.");
  }
  const tasks = await selectAllPaged("career_onboarding_tasks", {
    select: "id,task_id,status,payload",
    candidate_id: `in.(${candidateKeys.join(",")})`,
    order: "id.asc"
  });
  const required = tasks.filter(task => !CANCELED_ONBOARDING_TASK.has(upper(task.status, 40)));
  const gatesComplete=HIRE_ONBOARDING_GATES.every(([key])=>tasks.some(task=>task.task_id===`ONB-${candidate.id}-${key}` && task.payload?.systemRequired===true && COMPLETE_ONBOARDING_TASK.has(upper(task.status,40)) && text(task.payload?.notes,1000)));
  const plan=candidate.payload?.staffOnboarding?.requisition;
  if(plan){
    const checks=planGates(plan,null,null);
    if(checks.some(([key])=>!tasks.some(task=>task.task_id===`ONB-${candidate.id}-${key}`&&task.payload?.systemRequired&&COMPLETE_ONBOARDING_TASK.has(upper(task.status,40))&&text(task.payload.notes,1000))))
      throw new SkandiError("HR_ONBOARDING_TASKS_INCOMPLETE","Review the role-specific onboarding requirements.");
  }
  if (!gatesComplete || !required.length || required.some(task => !COMPLETE_ONBOARDING_TASK.has(upper(task.status, 40)))) {
    throw new SkandiError("HR_ONBOARDING_TASKS_INCOMPLETE", "Complete all required onboarding tasks before granting staff access.");
  }
}

export async function completeRecruitingOnboardingCore({ candidateId = "", skId = "" } = {}) {
  const session = await requireHr({ manage: true });
  const actorId = text(session.profile?.agentUserId || session.profile?.id, 80);
  if (!UUID.test(candidateId) || !/^[A-Z]{2}\d{4}$/.test(skId)) {
    throw new SkandiError("HR_ONBOARDING_LINK_REQUIRED", "Select a hired candidate and enter their employee SK-ID.");
  }

  const [candidate, employee] = await Promise.all([
    select("career_applicant_accounts", { select: "id,applicant_id,status,wix_member_id,first_name,last_name,payload,updated_at", id: `eq.${candidateId}`, limit: 1 }).then(firstRow),
    findAgent({ skId })
  ]);
  if (upper(candidate?.status, 40) !== "HIRED" || employee?.active !== true || employee.authorized !== true || employee.portal_access !== true) {
    throw new SkandiError("HR_ONBOARDING_HIRE_REQUIRED", "The candidate must be hired and linked to an enabled employee record.");
  }

  const payload = portalObject(candidate.payload);
  const binding = portalObject(payload.staffOnboarding);
  const staffState = upper(employee.employment_status || employee.status, 40);
  const memberId = text(employee.wix_member_id || employee.member_id, 80);
  if (!UUID.test(memberId) ||
      (employee.wix_member_id && employee.member_id && employee.wix_member_id !== employee.member_id) ||
      (candidate.wix_member_id && candidate.wix_member_id !== memberId) ||
      (binding.agentUserId && binding.agentUserId !== employee.id)) {
    throw new SkandiError("HR_ONBOARDING_MEMBER_MISMATCH", "The candidate and employee must use the same approved Wix work account.");
  }
  if (staffState !== "ONBOARDING" && !(staffState === "ACTIVE" && binding.agentUserId === employee.id)) {
    throw new SkandiError("HR_ONBOARDING_EMPLOYEE_STATE_INVALID", "The selected employee is not in onboarding.");
  }
  const staffPayload = portalObject(employee.payload);
  const sf = portalObject(staffPayload.successFactors);
  const previousGrant = portalObject(sf.wixStaffOnboarding);
  if (previousGrant.candidateId && previousGrant.candidateId !== candidateId) {
    throw new SkandiError("HR_ONBOARDING_EMPLOYEE_ALREADY_LINKED", "This employee is linked to another onboarding record.");
  }
  const normalizedName = value => text(value, 120).normalize("NFKC").replace(/\s+/g, " ").toLowerCase();
  if (!candidate.wix_member_id && (
    normalizedName(candidate.first_name) !== normalizedName(employee.first_name) ||
    normalizedName(candidate.last_name) !== normalizedName(employee.last_name)
  )) {
    throw new SkandiError("HR_ONBOARDING_EMPLOYEE_NAME_MISMATCH", "Verify that the candidate and employee records belong to the same hire.");
  }
  await requireCompletedOnboardingTasks(candidate);

  const assignment = await currentAssignment(employee.id);
  const approvedJob=candidate.payload?.staffOnboarding?.requisition;
  if(approvedJob&&(approvedJob.role!==assignment?.role_id||approvedJob.base!==assignment?.base_code||approvedJob.reportingRole&&approvedJob.manager!==assignment?.manager_agent_user_id))
    throw new SkandiError("HR_ASSIGNMENT_MISMATCH","Review the role, base and reporting manager against the approved requisition.");
  const accessCode = upper(assignment?.access_role, 80);
  if (!assignment?.role_id || !/^[A-Z][A-Z_0-9]*$/.test(accessCode) || RESTRICTED_ACCESS_ROLES.has(accessCode)) {
    throw new SkandiError("HR_ONBOARDING_ASSIGNMENT_REQUIRED", "Save an effective, non-restricted organization assignment before completing onboarding.");
  }
  const [accessRole, role, member, otherCandidate] = await Promise.all([
    select("org_access_roles", { select: "restricted,preset_id", access_role_code: `eq.${accessCode}`, active: "eq.true", limit: 1 }).then(firstRow),
    select("org_job_roles", { select: "role_id", role_id: `eq.${assignment.role_id}`, active: "eq.true", limit: 1 }).then(firstRow),
    elevatedGetMember(memberId, { fieldsets: ["FULL"] }).then(memberSummary),
    select("career_applicant_accounts", { select: "id", wix_member_id: `eq.${memberId}`, id: `neq.${candidate.id}`, limit: 1 }).then(firstRow)
  ]);
  if (!role || !accessRole || accessRole.restricted !== false || assignment.permission_preset_id !== accessRole.preset_id) {
    throw new SkandiError("HR_ONBOARDING_ASSIGNMENT_NOT_APPROVED", "The hired role must use its approved access preset before onboarding can finish.");
  }
  if (otherCandidate || member?.id !== memberId || !employee.corporate_email_address ||
      member.loginEmail !== normalizeCorporateEmail(sf.wixLoginEmail || employee.corporate_email_address) ||
      upper(member.status, 40) !== "APPROVED") {
    throw new SkandiError("HR_ONBOARDING_WORK_ACCOUNT_INVALID", "Verify the unique Wix work account and its member status before completing onboarding.");
  }
  const [staffRoleId, hiredRoleId] = await staffOnboardingRoles(accessCode);
  const managedRoleIds = [staffRoleId, hiredRoleId];

  if (staffState === "ACTIVE") {
    if (previousGrant.assignmentId !== assignment.id) {
      throw new SkandiError("HR_ONBOARDING_ALREADY_COMPLETE", "Onboarding is complete. Use the employee access workflow for a later assignment change.");
    }
    return { ok: true, accessRole: accessCode, alreadyComplete: true };
  }

  const grant = { candidateId, assignmentId: assignment.id, roleIds: [...new Set([...managedRoleIds, ...stringArray(previousGrant.roleIds)])] };
  const saveEmployee = async (current, patch) => firstRow(await restRequest({
    table: "agent_users",
    method: "PATCH",
    query: { id: `eq.${current.id}`, updated_at: current.updated_at ? `eq.${current.updated_at}` : "is.null" },
    body: { ...patch, updated_at: new Date().toISOString() }
  }));
  const reserved = await saveEmployee(employee, {
    payload: { ...staffPayload, successFactors: { ...sf, wixStaffOnboarding: grant } }
  });
  if (!reserved) {
    throw new SkandiError("HR_ONBOARDING_EMPLOYEE_CHANGED", "The employee changed while onboarding was finishing. Refresh and retry.");
  }

  if (!binding.agentUserId) {
    const saved = firstRow(await restRequest({
      table: "career_applicant_accounts",
      method: "PATCH",
      query: { id: `eq.${candidate.id}`, updated_at: candidate.updated_at ? `eq.${candidate.updated_at}` : "is.null" },
      body: { wix_member_id: memberId, payload: { ...payload, staffOnboarding: { ...binding, agentUserId: employee.id } }, updated_at: new Date().toISOString() }
    }));
    if (!saved) throw new SkandiError("HR_ONBOARDING_CANDIDATE_CHANGED", "The candidate changed. Refresh before retrying onboarding.");
  }

  try {
    for (const roleId of stringArray(previousGrant.roleIds).filter(id => UUID.test(id) && !managedRoleIds.includes(id))) {
      await authorization.removeRole(roleId, memberId, { suppressAuth: true });
    }
    for (const roleId of managedRoleIds) {
      await authorization.assignRole(roleId, memberId, { suppressAuth: true });
    }
  } catch (error) {
    await recruitingAudit(actorId, "ONBOARDING_WIX_ROLE_FAILED", "candidate", candidate.applicant_id || candidate.id, { accessRole: accessCode, code: errorCode(error) });
    throw new SkandiError("HR_ONBOARDING_WIX_ROLE_FAILED", "Wix did not finish assigning staff roles. Check the configured roles and retry onboarding.");
  }

  const active = await saveEmployee(reserved, {
    status: "ACTIVE", employment_status: "ACTIVE",
    payload: { ...staffPayload, successFactors: { ...sf, wixStaffOnboarding: { ...grant, completed: true, roleIds: managedRoleIds } } }
  });
  if (!active) {
    const latest = await findAgent({ agentUserUuid: employee.id });
    const latestGrant = portalObject(portalObject(latest?.payload).successFactors).wixStaffOnboarding;
    if (upper(latest?.employment_status, 40) === "ACTIVE" && latestGrant?.candidateId === candidateId && latestGrant?.assignmentId === assignment.id) {
      return { ok: true, accessRole: accessCode, alreadyComplete: true };
    }
    if (latest?.active !== true || latest?.authorized !== true || latest?.portal_access !== true) {
      for (const roleId of managedRoleIds) {
        await authorization.removeRole(roleId, memberId, { suppressAuth: true });
      }
    }
    throw new SkandiError("HR_ONBOARDING_EMPLOYEE_CHANGED", "The employee changed while onboarding was finishing. Refresh and retry to reconcile access.");
  }
  await recruitingAudit(actorId, "ONBOARDING_STAFF_ACCESS_GRANTED", "candidate", candidate.applicant_id || candidate.id, {
    agentUserId: employee.id, jobRoleId: assignment.role_id, accessRole: accessCode
  });
  return { ok: true, accessRole: accessCode };
}

export async function saveRecruitingHistoryCore(input = {}) {
  const session = await requireRecruiting({ manage: true });
  const actorId = text(session.profile?.agentUserId || session.profile?.id, 80) || null;
  const id = text(input.id || input.historySegmentId || input.segmentId, 80);
  const candidateId = text(input.candidateId, 120);
  if (!candidateId) throw new SkandiError("RECRUITING_CANDIDATE_REQUIRED", "Candidate is required.");
  const body = {
    candidate_id: candidateId,
    start_date: text(input.startDate || input.start_date, 32) || null,
    end_date: text(input.endDate || input.end_date, 32) || null,
    verification_status: text(input.verificationStatus || input.status, 80) || "PENDING",
    payload: {
      employer: text(input.employer || input.organization, 240) || null,
      role: text(input.role || input.position, 180) || null,
      description: text(input.description, 3000) || null
    },
    updated_at: new Date().toISOString()
  };
  const saved = id
    ? firstRow(await restRequest({ table: "career_candidate_history", method: "PATCH", query: { id: `eq.${id}` }, body }))
    : firstRow(await restRequest({ table: "career_candidate_history", method: "POST", body }));
  await recruitingAudit(actorId, id ? "HISTORY_UPDATED" : "HISTORY_CREATED", "history", saved?.id || id || candidateId, { candidateId });
  return { ok: true, history: saved || { id, ...body } };
}

export async function verifyRecruitingHistoryCore({ historySegmentId = "", candidateId = "" } = {}) {
  const session = await requireRecruiting({ manage: true });
  const id = text(historySegmentId, 80);
  if (!id) throw new SkandiError("RECRUITING_HISTORY_ID_REQUIRED", "History segment is required.");
  const actorId = text(session.profile?.agentUserId || session.profile?.id, 80) || null;
  const saved = firstRow(await restRequest({ table: "career_candidate_history", method: "PATCH", query: { id: `eq.${id}` }, body: { verification_status: "VERIFIED", verified_by_agent_user_id: actorId, verified_at: new Date().toISOString(), updated_at: new Date().toISOString() } }));
  await recruitingAudit(actorId, "HISTORY_VERIFIED", "history", id, { candidateId });
  return { ok: true, history: saved };
}

export async function detectRecruitingHistoryGapsCore({ candidateId = "" } = {}) {
  const session = await requireRecruiting({ manage: true });
  const candidate = text(candidateId, 120);
  if (!candidate) throw new SkandiError("RECRUITING_CANDIDATE_REQUIRED", "Candidate is required.");
  const actorId = text(session.profile?.agentUserId || session.profile?.id, 80) || null;
  const history = await select("career_candidate_history", { select: "*", candidate_id: `eq.${candidate}`, order: "start_date.asc", limit: 100 });
  const valid = history.filter((row) => row.start_date).sort((a,b) => String(a.start_date).localeCompare(String(b.start_date)));
  const existing = await select("career_history_gaps", { select: "*", candidate_id: `eq.${candidate}`, limit: 100 });
  const wanted = [];
  const cutoff = new Date(); cutoff.setUTCFullYear(cutoff.getUTCFullYear() - 5);
  let cursor = cutoff.toISOString().slice(0,10);
  for (const segment of valid) {
    const start = String(segment.start_date || "").slice(0,10);
    if (start && start > cursor) wanted.push({ start, end: start, from: cursor, to: start, previous: null, next: segment.id });
    const end = String(segment.end_date || new Date().toISOString().slice(0,10)).slice(0,10);
    if (end > cursor) cursor = end;
  }
  const today = new Date().toISOString().slice(0,10);
  if (cursor < today) wanted.push({ from: cursor, to: today, previous: valid.at(-1)?.id || null, next: null });
  const created = [];
  for (const gap of wanted) {
    const start = new Date(`${gap.from}T00:00:00Z`), end = new Date(`${gap.to}T00:00:00Z`);
    const gapDays = Math.max(0, Math.round((end-start)/86400000));
    if (gapDays <= 30) continue;
    const key = `${candidate}:${gap.from}:${gap.to}`;
    const found = existing.find((row) => text(row.gap_key, 240) === key);
    if (found) { created.push(found); continue; }
    const row = firstRow(await restRequest({ table: "career_history_gaps", method: "POST", body: { gap_key: key, candidate_id: candidate, previous_history_id: gap.previous, next_history_id: gap.next, start_date: gap.from, end_date: gap.to, gap_days: gapDays, status: "OPEN", payload: {}, updated_at: new Date().toISOString() } }));
    if (row) created.push(row);
  }
  await recruitingAudit(actorId, "HISTORY_GAPS_DETECTED", "candidate", candidate, { gapCount: created.length });
  return { ok: true, gaps: created };
}

export async function resolveRecruitingGapCore({ gapId = "", candidateId = "", resolutionNote = "Reviewed by Recruiting" } = {}) {
  const session = await requireRecruiting({ manage: true });
  const id = text(gapId, 80);
  if (!id) throw new SkandiError("RECRUITING_GAP_ID_REQUIRED", "Gap is required.");
  const actorId = text(session.profile?.agentUserId || session.profile?.id, 80) || null;
  const saved = firstRow(await restRequest({ table: "career_history_gaps", method: "PATCH", query: { id: `eq.${id}` }, body: { status: "RESOLVED", resolved_by_agent_user_id: actorId, resolved_at: new Date().toISOString(), resolution_note: text(resolutionNote, 1000), updated_at: new Date().toISOString() } }));
  await recruitingAudit(actorId, "HISTORY_GAP_RESOLVED", "gap", id, { candidateId });
  return { ok: true, gap: saved };
}

export async function requestRecruitingDocumentCore({ candidateId = "", documentType = "GENERAL", title = "Requested document" } = {}) {
  const session = await requireRecruiting({ manage: true });
  const actorId = text(session.profile?.agentUserId || session.profile?.id, 80) || null;
  const candidate = text(candidateId, 120);
  if (!/^[A-Za-z0-9_-]+$/.test(candidate)) throw new SkandiError("RECRUITING_CANDIDATE_REQUIRED", "Candidate is required.");
  const applicant=firstRow(await select("career_applicant_accounts",{select:"id,applicant_id,email",...(UUID.test(candidate)?{id:`eq.${candidate}`}:{applicant_id:`eq.${candidate}`}),limit:1}));
  if(!applicant)throw new SkandiError("RECRUITING_CANDIDATE_NOT_FOUND","Candidate not found.");
  const documentId=generateBusinessKey("DOC"),packetId=generateBusinessKey("PACKET");
  const saved = firstRow(await restRequest({ table: "career_documents", method: "POST", body: { document_id: documentId, candidate_id: applicant.id, document_type: text(documentType,120), title: text(title,240), file_url: null, verification_status: "REQUESTED", requested_by_agent_user_id: actorId, payload: {applicantVisible:true,action:"UPLOAD",instructions:"Upload the requested document as PDF, DOC or DOCX."}, updated_at: new Date().toISOString() } }));
  if(!saved)throw new SkandiError("RECRUITING_DOCUMENT_CREATE_FAILED","Document request could not be saved.");
  const packet=firstRow(await restRequest({table:"career_document_packets",method:"POST",body:{packet_id:packetId,candidate_id:applicant.id,email:applicant.email,status:"CREATED",resend_count:0,created_by_agent_user_id:actorId,payload:{documentIds:[documentId],title:text(title,240),packetType:"UPLOAD"},updated_at:new Date().toISOString()}}));
  if(!packet)throw new SkandiError("RECRUITING_PACKET_CREATE_FAILED","The document request was saved but its packet was not created. Re-create the packet in Recruiting.");
  await recruitingAudit(actorId, "DOCUMENT_REQUESTED", "document", documentId, { candidateId: applicant.id,packetId });
  return { ok: true, document:recruitingDocumentSummary(saved),packet:recruitingPacketSummary(packet) };
}

async function recruitingFileCandidate(candidateId) {
  const id=text(candidateId,160);
  if(!/^[A-Za-z0-9_-]+$/.test(id))throw new SkandiError("RECRUITING_CANDIDATE_REQUIRED","Select a candidate.");
  const candidate=firstRow(await select("career_applicant_accounts",{select:"*",...(UUID.test(id)?{id:`eq.${id}`}:{applicant_id:`eq.${id}`}),limit:1}));
  if(!candidate)throw new SkandiError("RECRUITING_CANDIDATE_NOT_FOUND","Candidate not found.");
  return candidate;
}

export async function getRecruitingFileCore({candidateId="",documentId="",kind=""}={}) {
  const session=await requireRecruiting({manage:false});
  const candidate=await recruitingFileCandidate(candidateId);
  let reference="", label="Applicant file";
  if(documentId){
    const id=text(documentId,160);
    if(!/^[A-Za-z0-9_-]+$/.test(id))throw new SkandiError("RECRUITING_DOCUMENT_ID_REQUIRED","Select a document.");
    const doc=firstRow(await select("career_documents",{select:"*",...(UUID.test(id)?{id:`eq.${id}`}:{document_id:`eq.${id}`}),limit:1}));
    if(!doc||![candidate.id,candidate.applicant_id].filter(Boolean).includes(doc.candidate_id))throw new SkandiError("RECRUITING_DOCUMENT_NOT_FOUND","Document not found for this candidate.");
    if(upper(doc.document_type)==="EMPLOYMENT_OFFER"&&!canManageHr(session)) throw new SkandiError("HR_ACCESS_REQUIRED","HR access required.");
    reference=doc.file_url;label=text(doc.title,240)||label;
  } else if(kind==="CV"){reference=candidate.resume_url;label="CV / résumé";}
  else if(kind==="COVER"){reference=candidate.cover_letter_url;label="Cover letter";}
  const match=String(reference||"").match(/^storage:\/\/skandi-private-assets\/(careers\/[^?#]+)$/);
  if(!match||match[1].split("/").some(part=>part===".."||part==="."))throw new SkandiError("RECRUITING_PRIVATE_FILE_REQUIRED","No supported private attachment is available. Ask HR to review the original record.");
  const signed=await storageCreateSignedReadUrl({bucket:"skandi-private-assets",path:match[1],expiresIn:300,download:true});
  await recruitingAudit(text(session.profile?.agentUserId||session.profile?.id,80)||null,"RECRUITING_FILE_ACCESSED","candidate",candidate.id,{documentId:text(documentId,160),kind:text(kind,20)});
  return {ok:true,label,url:signed.signedUrl,expiresIn:300};
}

export async function verifyRecruitingDocumentCore({ documentId = "", candidateId = "", evidenceReference = "" } = {}) {
  const session = await requireRecruiting({ manage: true });
  const actorId = text(session.profile?.agentUserId || session.profile?.id, 80) || null;
  const id = text(documentId, 80);
  if (!id) throw new SkandiError("RECRUITING_DOCUMENT_ID_REQUIRED", "Document is required.");
  if (!/^[A-Za-z0-9_-]+$/.test(id)) throw new SkandiError("RECRUITING_DOCUMENT_ID_REQUIRED", "Document is required.");
  const existing = firstRow(await select("career_documents", {select:"*", ...(UUID.test(id) ? {id:`eq.${id}`} : {document_id:`eq.${id}`}), limit:1}));
  if (!existing) throw new SkandiError("RECRUITING_DOCUMENT_NOT_FOUND", "Document not found.");
  const candidate=await recruitingFileCandidate(candidateId);
  if(![candidate.id,candidate.applicant_id].filter(Boolean).includes(existing.candidate_id))throw new SkandiError("RECRUITING_DOCUMENT_NOT_FOUND","Document not found for this candidate.");
  if(portalObject(existing.payload).action==="UPLOAD" && (!existing.file_url||upper(existing.verification_status)!=="SUBMITTED"))throw new SkandiError("RECRUITING_UPLOAD_REQUIRED","Wait for the applicant to submit this attachment.");
  if(upper(existing.document_type)==="EMPLOYMENT_OFFER"&&!canManageHr(session)) throw new SkandiError("HR_ACCESS_REQUIRED","HR access required.");
  if(upper(existing.document_type)==="EMPLOYMENT_OFFER"&&!["ACKNOWLEDGED","VERIFIED"].includes(upper(existing.verification_status)))throw new SkandiError("RECRUITING_OFFER_ACCEPTANCE_REQUIRED","The applicant must accept the offer first.");
  const reference = text(evidenceReference,300);
  if (!existing.file_url && reference.length < 4) throw new SkandiError("RECRUITING_DOCUMENT_EVIDENCE_REQUIRED", "Attach the document or enter a reference to the record you reviewed.");
  const saved = firstRow(await restRequest({ table: "career_documents", method: "PATCH", query: { id:`eq.${existing.id}`, updated_at:existing.updated_at?`eq.${existing.updated_at}`:"is.null" }, body: { verification_status: "VERIFIED", verified_by_agent_user_id: actorId, verified_at: new Date().toISOString(), payload:{...portalObject(existing.payload), ...(reference?{verificationEvidenceReference:reference}:{})}, updated_at: new Date().toISOString() } }));
  if (!saved) throw new SkandiError("RECRUITING_DOCUMENT_CHANGED", "The document changed. Refresh and try again.");
  await recruitingAudit(actorId, "DOCUMENT_VERIFIED", "document", id, { candidateId, evidence:existing.file_url?"attached_file":"review_reference" });
  const payload=reference?{verificationEvidenceReference:saved.payload?.verificationEvidenceReference}:{};
  return {ok:true,document:{...recruitingDocumentSummary(saved),payload}};
}

export async function createRecruitingDocumentPacketCore({ candidateId = "", email = "" } = {}) {
  const session = await requireRecruiting({ manage: true });
  const actorId = text(session.profile?.agentUserId || session.profile?.id, 80) || null;
  const candidate = text(candidateId, 120);
  if (!/^[A-Za-z0-9_-]+$/.test(candidate)) throw new SkandiError("RECRUITING_CANDIDATE_REQUIRED", "Candidate is required.");
  const applicant=firstRow(await select("career_applicant_accounts",{select:"id,applicant_id,email",...(UUID.test(candidate)?{id:`eq.${candidate}`}:{applicant_id:`eq.${candidate}`}),limit:1}));
  if(!applicant)throw new SkandiError("RECRUITING_CANDIDATE_NOT_FOUND","Candidate not found.");
  const targetEmail=normalizeCorporateEmail(applicant.email);
  if(email&&normalizeCorporateEmail(email)!==targetEmail)throw new SkandiError("RECRUITING_PACKET_EMAIL_MISMATCH","Use the candidate's verified email.");
  const refs=[applicant.id,applicant.applicant_id].filter(value=>/^[A-Za-z0-9_-]+$/.test(String(value||"")));
  const docs=await selectAllPaged("career_documents",{select:"document_id,document_type,payload",candidate_id:`in.(${refs.join(",")})`,order:"id.asc"});
  const documentIds=docs.filter(doc=>doc.payload?.applicantVisible===true && upper(doc.document_type)!=="EMPLOYMENT_OFFER").map(doc=>doc.document_id).filter(Boolean);
  if(!documentIds.length)throw new SkandiError("RECRUITING_PACKET_DOCUMENTS_REQUIRED","No applicant-visible documents are assigned. Review the documents before creating a packet.");
  const packetId = generateBusinessKey("PACKET");
  const saved = firstRow(await restRequest({ table: "career_document_packets", method: "POST", body: { packet_id: packetId, candidate_id: applicant.id, email: targetEmail, status: "CREATED", resend_count: 0, created_by_agent_user_id: actorId, payload: {documentIds}, updated_at: new Date().toISOString() } }));
  if (!saved?.id) throw new SkandiError("RECRUITING_PACKET_CREATE_FAILED","The packet could not be confirmed.");
  await recruitingAudit(actorId, "DOCUMENT_PACKET_CREATED", "packet", packetId, { candidateId: candidate });
  return { ok: true, packet: recruitingPacketSummary(saved) };
}

async function staffPacket(session,input) {
  const candidate=await recruitingFileCandidate(input.candidateId);
  const id=text(input.packetId,120);
  if (!/^[A-Za-z0-9_-]+$/.test(id)) throw new SkandiError("RECRUITING_PACKET_NOT_FOUND","Select a packet.");
  const packet=firstRow(await select("career_document_packets",{select:"id,candidate_id,packet_id,status,email,updated_at,resend_count,payload",
    ...(UUID.test(id)?{id:"eq."+id}:{packet_id:"eq."+id}),limit:1}));
  const refs=[candidate.id,candidate.applicant_id].filter(v=>v && /^[A-Za-z0-9_-]+$/.test(v));
  if (!packet || !refs.includes(packet.candidate_id) || !candidate.email ||
      normalizeCorporateEmail(packet.email)!==normalizeCorporateEmail(candidate.email) ||
      (upper(packet.payload?.packetType)==="EMPLOYMENT_OFFER"&&!canManageHr(session))) {
    throw new SkandiError("RECRUITING_PACKET_NOT_FOUND","Packet unavailable for this candidate.");
  }
  if (!packet.updated_at || packet.updated_at!==input.updatedAt)
    throw new SkandiError("RECRUITING_PACKET_CHANGED","Refresh the candidate and review the current packet.");
  return {packet,candidate,refs};
}

export async function getRecruitingPacketReviewCore(input={}) {
  const session=await requireRecruiting({manage:false});
  const {packet,candidate,refs}=await staffPacket(session,input);
  const ids=portalIds(packet.payload?.documentIds||packet.payload?.document_ids);
  const docs=await selectAllPaged("career_documents",{select:"id,document_id,document_type,candidate_id,title,verification_status,payload",
    candidate_id:"in.("+refs.join(",")+")",order:"id.asc"});
  const assigned=docs.filter(d=>refs.includes(d.candidate_id) && d.payload?.applicantVisible!==false &&
    (ids.length ? ids.includes(d.document_id)||ids.includes(d.id) : d.payload?.applicantVisible===true) &&
    (upper(d.document_type)!=="EMPLOYMENT_OFFER"||canManageHr(session)));
  const acks=await selectAllPaged("document_acknowledgements",{select:"entity_id,member_id,status,active,file_url,payload",
    "payload->>packetId":"eq."+packet.packet_id,"payload->>candidateId":"eq."+candidate.id,active:"eq.true",order:"created_at.desc,id.asc"});
  return {packetId:packet.id,candidateId:candidate.id,status:packet.status,updatedAt:packet.updated_at,
    incomplete:ids.some(id=>!assigned.some(doc=>id===doc.document_id || id===doc.id)),
    items:assigned.map(d=>{
      const ack=acks.find(a=>a.active===true&&a.entity_id===d.document_id&&a.member_id===candidate.email &&
        a.payload?.domain==="CAREERS"&&a.payload?.candidateId===candidate.id&&a.payload?.packetId===packet.packet_id &&
        a.payload?.electronicConsent===true&&a.file_url&&Number.isFinite(Date.parse(a.payload.executedAt))&&
        ["ACKNOWLEDGED","NOT_APPROVED"].includes(a.status));
      return {title:d.title||d.document_id,status:d.verification_status,decision:ack?.status||"",at:ack?.payload?.executedAt||""};
    })};
}

export async function resendRecruitingDocumentPacketCore(input={}) {
  const session=await requireRecruiting({manage:true});
  const {packet:existing}=await staffPacket(session,input);
  if (!recruitingPacketSummary(existing).canResend)
    throw new SkandiError("RECRUITING_PACKET_CLOSED","This packet cannot be resent.");
  const saved=firstRow(await restRequest({table:"career_document_packets",method:"PATCH",
    query:{id:"eq."+existing.id,candidate_id:"eq."+existing.candidate_id,status:"eq."+existing.status,updated_at:"eq."+existing.updated_at},
    body:{status:"PENDING_SEND",resend_count:Number(existing.resend_count||0)+1,updated_at:new Date().toISOString()}}));
  if (!saved?.id || saved.id!==existing.id || saved.status!=="PENDING_SEND")
    throw new SkandiError("RECRUITING_PACKET_CHANGED","Refresh the candidate before retrying.");
  await recruitingAudit(text(session.profile?.agentUserId || session.profile?.id,80)||null,"DOCUMENT_PACKET_RESEND_QUEUED","packet",existing.packet_id,{});
  return {ok:true,packet:recruitingPacketSummary(saved),message:"Resend request recorded. Email delivery is unconfirmed."};
}

export async function publishRecruitingPositionCore({item={}}={}) {
  return changeVacancy(item,"PUBLISH");
}

export async function duplicateRecruitingPositionCore({ jobPostingId = "" } = {}) {
  const session = await requireRecruiting({ manage: true });
  const id = text(jobPostingId, 120);
  const existing = firstRow(await select("career_positions", { select: "*", or: `(id.eq.${id},position_id.eq.${id})`, limit: 1 }));
  if (!existing) throw new SkandiError("RECRUITING_POSITION_NOT_FOUND", "Position not found.");
  const positionId = generateBusinessKey("JOB");
  const saved = firstRow(await restRequest({ table: "career_positions", method: "POST", body: { position_id: positionId, title: `${text(existing.title,170)} Copy`, department: existing.department, location: existing.location, employment_type: existing.employment_type, salary_range: existing.salary_range, description: existing.description, active: false, payload: { ...(existing.payload && typeof existing.payload === "object" ? existing.payload : {}), status:"DRAFT",review:null,publishAt:"",deadline:"",requisition:{...existing.payload?.requisition,requestedBy:"",requestedAt:""}, duplicatedFrom: existing.position_id || existing.id }, updated_at: new Date().toISOString() } }));
  await recruitingAudit(text(session.profile?.agentUserId || session.profile?.id, 80) || null, "POSITION_DUPLICATED", "position", positionId, { source: existing.position_id || existing.id });
  return { ok: true, position: saved };
}

export async function saveRecruitingTrainingCore(input = {}) {
  const session = await requireRecruiting({ manage: true });
  const actorId = text(session.profile?.agentUserId || session.profile?.id, 80) || null;
  const id = text(input.id, 80), candidateId = text(input.candidateId, 120), course = text(input.course, 240);
  if (!candidateId || !course) throw new SkandiError("RECRUITING_TRAINING_INPUT_REQUIRED", "Candidate and course are required.");
  const trainingId = text(input.trainingRecordId,120) || generateBusinessKey("TRN");
  const body = { training_record_id: trainingId, candidate_id: candidateId, course, status: text(input.status,80) || "PENDING", valid_until: text(input.validUntil,32) || null, completed_at: text(input.completedAt,80) || null, owner_agent_user_id: actorId, payload: { notes: text(input.notes,3000) || null }, updated_at: new Date().toISOString() };
  const saved = id ? firstRow(await restRequest({ table:"career_training_records", method:"PATCH", query:{id:`eq.${id}`}, body })) : firstRow(await restRequest({ table:"career_training_records", method:"POST", body }));
  await recruitingAudit(actorId, id ? "TRAINING_UPDATED" : "TRAINING_CREATED", "training", saved?.training_record_id || trainingId, { candidateId });
  return { ok:true, training:saved };
}

export async function saveRecruitingSettingsCore(input = {}) {
  const session = await requireRecruiting({ manage: true });
  const actorId = text(session.profile?.agentUserId || session.profile?.id, 80) || null;
  const existing = firstRow(await select("career_settings", { select:"*", setting_key:"eq.successfactors-recruiting", limit:1 }));
  const settingValue = { defaultHub:text(input.defaultHub,180), careerSitePath:text(input.careerSitePath,300), documentPath:text(input.documentPath,300), mailboxMode:text(input.mailboxMode,80), notes:text(input.notes,3000) };
  const body = { setting_key:"successfactors-recruiting", setting_value:settingValue, payload:{ source:"SUCCESSFACTORS_V9" }, updated_by_agent_user_id:actorId, updated_at:new Date().toISOString() };
  const saved = existing ? firstRow(await restRequest({ table:"career_settings", method:"PATCH", query:{id:`eq.${existing.id}`}, body })) : firstRow(await restRequest({ table:"career_settings", method:"POST", body }));
  await recruitingAudit(actorId, "RECRUITING_SETTINGS_SAVED", "settings", "successfactors-recruiting", {});
  return { ok:true, settings:saved };
}

export async function testRecruitingIntegrationsCore() {
  const session = await requireRecruiting({ manage: true });
  const actorId = text(session.profile?.agentUserId || session.profile?.id, 80) || null;
  const key = generateBusinessKey("CHECK");
  const checks=await recruitingReadiness();
  const issues=Object.values(checks).filter(state=>!["VERIFIED","PRESENT","LISTED","READABLE","PRIVATE"].includes(state)).length;
  const status=issues?"ACTION_REQUIRED":"CONFIG_PRESENT";
  const saved=firstRow(await restRequest({table:"career_integration_snapshots",method:"POST",body:{
    integration_key:key,status,checked_at:new Date().toISOString(),payload:{version:2,checks},created_by_agent_user_id:actorId
  }}));
  if(!saved?.id)throw new SkandiError("RECRUITING_CHECK_NOT_SAVED","Could not save the readiness check.");
  return {ok:true,snapshot:saved,message:issues?"Review recruiting readiness ("+issues+" outstanding).":"Configuration checked. Test delivery and sign-in separately."};
}

export async function scheduleRecruitingMaintenanceCore(input = {}) {
  const session = await requireRecruiting({ manage: true });
  const actorId = text(session.profile?.agentUserId || session.profile?.id, 80) || null;
  const maintenanceId = generateBusinessKey("MAINT");
  const scheduledAt = text(input.scheduledAt,80) || new Date(Date.now()+3600000).toISOString();
  const saved = firstRow(await restRequest({ table:"career_maintenance_schedule", method:"POST", body:{ maintenance_id:maintenanceId, status:"SCHEDULED", scheduled_at:scheduledAt, requested_by_agent_user_id:actorId, payload:{ settings: input.settings && typeof input.settings === "object" ? input.settings : {}, source:text(input.source,80)||"SuccessFactors" }, updated_at:new Date().toISOString() } }));
  await recruitingAudit(actorId, "RECRUITING_MAINTENANCE_SCHEDULED", "maintenance", maintenanceId, { scheduledAt });
  return { ok:true, maintenance:saved };
}

export async function exportRecruitingAuditCore() {
  await requireRecruiting({ manage: true });
  const items = await careerRows("career_audit_log", "created_at.desc", 1000);
  return { ok:true, items, generatedAt:new Date().toISOString() };
}

export async function getManagerCandidatesCore({ roleId = "", baseCode = "" } = {}) {
  await requireHr({ manage: true });
  const role = firstRow(await select("org_job_roles", {
    select: "role_id,reports_to_role_id,reports_to_title",
    role_id: `eq.${text(roleId, 80)}`,
    active: "eq.true",
    limit: 1
  }));
  if (!role) throw new SkandiError("HR_ROLE_NOT_FOUND");
  const managerRoleId = text(role.reports_to_role_id, 80);
  if (!managerRoleId) return { ok: true, managerRoleId: "", candidates: [] };

  const assignments = await select("org_employee_assignments", {
    select: "agent_user_id,role_id,base_code,active,effective_from,effective_to",
    role_id: `eq.${managerRoleId}`,
    active: "eq.true",
    order: "effective_from.desc",
    limit: 500
  });
  const uniqueIds = [...new Set(assignments.map((item) => text(item.agent_user_id, 80)).filter(Boolean))].slice(0, 100);
  const agents = uniqueIds.length
    ? (await select("agent_users", {
        select: "id,sk_id,first_name,last_name,preferred_name,display_name,corporate_email_address,email,wix_member_id,member_id,contact_id,badge_photo_url,employment_status,status,active,authorized,portal_access,company_code,role_id,job_code,job_title,position,department_id,department_code,department,base_code,base,station,country_code,manager_agent_user_id,manager_role_id,manager_sk_id,access_role,permission_preset,permission_keys,allowed_apps,permission_groups,payload",
        id: `in.(${uniqueIds.join(",")})`,
        active: "eq.true",
        limit: 100
      }))
    : [];
  const assignmentByAgent = new Map(assignments.map((item) => [text(item.agent_user_id, 80), item]));
  const requestedBase = upper(baseCode, 80);
  const candidates = agents.map((agent) => {
    const assignment = assignmentByAgent.get(text(agent.id, 80)) || {};
    return {
      ...safeAgent(agent),
      managerRoleId,
      assignedBaseCode: upper(assignment.base_code, 80),
      sameBase: requestedBase ? upper(assignment.base_code, 80) === requestedBase : false
    };
  }).sort((a, b) => Number(b.sameBase) - Number(a.sameBase) || a.displayName.localeCompare(b.displayName));

  return { ok: true, managerRoleId, reportsToTitle: text(role.reports_to_title, 180), candidates };
}

