import { APP_ROUTES, SITE_MAP } from "public/siteMap";
// /src/backend/SKANDI_CORE/staffAuth.js
// SKANDI Backend Base 1.0 — canonical staff identity + authorization core.
// V12 — canonical agentId contract, authorized application catalog and published routes.
//
// Authority chain:
//   Wix Members -> authenticated browser/member session
//   Supabase agent_users -> SKANDI staff identity projection
//   org_employee_assignments -> effective organization assignment
//   org_access_roles -> system access role
//   org_permission_presets -> permissions/apps/groups/management flags
//
// Job titles and departments NEVER grant system permissions by themselves.

import { authentication, currentMember } from "wix-members-backend";
import { restRequest } from "backend/SKANDI_CORE/supabaseServer";
import { TtlCache } from "backend/SKANDI_CORE/platformCache";
import { SkandiError, errorCode, isTransientHttpStatus } from "backend/SKANDI_CORE/platformErrors";
import {
  email,
  firstRow,
  isoDateOnly,
  isValidSkId,
  lower,
  normalizeSkId,
  stringArray,
  text,
  upper
} from "backend/SKANDI_CORE/platformValidation";
import { tryWriteStaffLoginAudit } from "backend/SKANDI_CORE/platformAudit";

const AGENT_TABLE = "agent_users";
const ASSIGNMENT_TABLE = "org_employee_assignments";
const ACCESS_ROLE_TABLE = "org_access_roles";
const PRESET_TABLE = "org_permission_presets";

const BLOCKED_EMPLOYMENT = new Set(["TERMINATED", "SUSPENDED", "FURLOUGHED", "INACTIVE"]);
const PRIVILEGED_ACCESS_ROLES = new Set(["SUPER_ADMIN", "OWNER", "COMPANY_OWNER"]);
const controlCache = new TtlCache({ ttlMs: 5 * 60 * 1000, maxEntries: 50 });

const APP_CATALOG = Object.freeze({
  altea: Object.freeze({ id:"altea", title:"ALTEA Operations", subtitle:"Reservations, DCS and destination operations", path:SITE_MAP.alteaLaunchpad, group:"Operations", icon:"A" }),
  mail: Object.freeze({ id:"mail", title:"Mail", subtitle:"Internal messages and station notices", path:SITE_MAP.mail, group:"Communication", icon:"M" }),
  grouptalk: Object.freeze({ id:"grouptalk", title:"GroupTalk", subtitle:"Operational communication and team channels", path:APP_ROUTES.groupTalk, group:"Communication", icon:"G" }),
  uniform: Object.freeze({ id:"uniform", title:"Uniform Center", subtitle:"Uniform orders and staff issue", path:SITE_MAP.uniformCenter, group:"MyProfile", icon:"U" }),
  myroster: Object.freeze({ id:"myroster", title:"MyRoster", subtitle:"Shifts, duties and assignments", path:APP_ROUTES.myRoster, group:"MyProfile", icon:"R" }),
  payroll: Object.freeze({ id:"payroll", title:"Pay & Time", subtitle:"Payroll and staff pay information", path:SITE_MAP.payroll, group:"MyProfile", icon:"P" }),
  "inventory-control": Object.freeze({ id:"inventory-control", title:"Inventory Control", subtitle:"Product, capacity and aircraft inventory", path:SITE_MAP.inventoryControl, group:"Administration", icon:"I" }),
  "media-control": Object.freeze({ id:"media-control", title:"Media Control", subtitle:"Supabase asset library and controlled media uploads", path:SITE_MAP.mediaControl, group:"Administration", icon:"D" }),
  "store-control": Object.freeze({ id:"store-control", title:"Store Control", subtitle:"The Store catalog, inventory and order operations", path:SITE_MAP.storeControl, group:"Administration", icon:"S" }),
  hr: Object.freeze({ id:"hr", title:"SuccessFactors", subtitle:"Staff and organization management", path:SITE_MAP.successFactors, group:"Administration", icon:"H" }),
  policies: Object.freeze({ id:"policies", title:"Document Creator", subtitle:"Policy Control, manuals, forms and templates", path:SITE_MAP.policyControl, group:"Administration", icon:"document" }),
  "automation-control": Object.freeze({ id:"automation-control", title:"Automation Control", subtitle:"Workflows and system messages", path:SITE_MAP.automationControl, group:"Administration", icon:"A", systemAdminOnly:true }),
  "docunet-viewer": Object.freeze({ id:"docunet-viewer", title:"DocuNet", subtitle:"Staff documents and resources", path:SITE_MAP.docunet, group:"Resources", icon:"D", allStaff:true }),
  "docunet-admin": Object.freeze({ id:"docunet-admin", title:"DocuNet Administration", subtitle:"Manage document resources", path:SITE_MAP.docunetAdmin, group:"Administration", icon:"D", permissionAliases:["docunet","document-control","documents.manage"], managerAccess:true }),
  "legal-internal": Object.freeze({ id:"legal-internal", title:"Internal Legal", subtitle:"Policies and legal resources", path:SITE_MAP.legalInternal, group:"Resources", icon:"L", allStaff:true }),
  "service-desk": Object.freeze({ id:"service-desk", title:"Customer Service Desk", subtitle:"Customer service cases", path:SITE_MAP.serviceDesk, group:"Operations", icon:"S", permissionAliases:["customer-support","customer-service","support","support-agent","support-admin","contact-center"] }),
  helpdesk: Object.freeze({ id:"helpdesk", title:"HelpDesk", subtitle:"Internal support and requests", path:SITE_MAP.helpDesk, group:"Resources", icon:"H", allStaff:true }),
  "finance-control": Object.freeze({ id:"finance-control", title:"Finance Control", subtitle:"Finance and accounting", path:SITE_MAP.financeControl, group:"Administration", icon:"F", permissionAliases:["finance","finance.manage"] }),
  "document-control": Object.freeze({ id:"document-control", title:"Document Control", subtitle:"Controlled documents and issue", path:SITE_MAP.documentControl, group:"Administration", icon:"D", permissionAliases:["documents","documents.manage"], managerAccess:true }),
  "transport-compliance": Object.freeze({ id:"transport-compliance", title:"Transport Compliance", subtitle:"Transport document verification", path:SITE_MAP.transportCompliance, group:"Operations", icon:"T", permissionAliases:["transport-compliance.manage"] })
});

const ALTEA_APPS = Object.freeze([
  Object.freeze({ id:"ardw", title:"Amadeus Altéa Reservation Desktop Web (ARDW)", description:"Create and service passenger name records, air segments, ancillary services, and customer itineraries.", icon:"plane", code:"RESERVATIONS", accent:"#005eb8", path:SITE_MAP.alteaReservations, groups:Object.freeze(["sales","operations","occ","destination","system-admin"]) }),
  Object.freeze({ id:"inventory", title:"Amadeus Altéa Inventory", description:"Manage SKANDI flight, product, capacity, aircraft and inventory controls.", icon:"inventory", code:"INVENTORY", accent:"#006f8f", path:SITE_MAP.inventoryControl, requiredApp:"inventory-control", groups:Object.freeze(["inventory","system-admin"]) }),
  Object.freeze({ id:"uniform-control", title:"SKANDI Uniform Control", description:"Administer Uniform products, employee orders, SK-Points, policy and apparel-ERP operations.", icon:"inventory", code:"UNIFORM CONTROL", accent:"#022e64", path:SITE_MAP.uniformControl, requiredApp:"uniform", groups:Object.freeze(["uniform-admin","system-admin"]) }),
  Object.freeze({ id:"ticketing", title:"Amadeus Ticketing Platform", description:"Issue, revalidate, exchange, refund and audit electronic tickets and EMD transactions.", icon:"barcode", code:"TICKETING", accent:"#3155a6", path:"/riaintra/home/altea/ticketing", available:false, unavailableReason:"Application not yet published", groups:Object.freeze(["sales","operations","occ","system-admin"]) }),
  Object.freeze({ id:"pss-dcs", title:"Amadeus Altéa Passenger Service System (PSS / DCS)", description:"Run check-in, seating, baggage, boarding and departure-control workflows.", icon:"passenger", code:"PSS / DCS", accent:"#007a64", path:"/riaintra/home/altea/departure-control", available:false, unavailableReason:"Application not yet published", groups:Object.freeze(["airport","operations","occ","system-admin"]) }),
  Object.freeze({ id:"timatic", title:"IATA Timatic (Regulatory & Document Check)", description:"Validate passport, visa, health and destination entry requirements before passenger acceptance.", icon:"passport", code:"DOCUMENT CHECK", accent:"#6650a4", path:SITE_MAP.alteaTimatic, groups:Object.freeze(["sales","airport","destination","operations","occ","system-admin"]) }),
  Object.freeze({ id:"grouptalk", title:"GroupTalk", description:"Operational team communication, voice, field coordination and support channels.", icon:"communication", code:"GROUPTALK", accent:"#005eb8", path:APP_ROUTES.groupTalk, requiredApp:"grouptalk", requiresGroupTalk:true, groups:Object.freeze(["airport","sales","destination","operations","occ","managers","system-admin"]) }),
  Object.freeze({ id:"myroster", title:"MyRoster", description:"Shifts, duties and assignments.", icon:"passenger", code:"MYROSTER", accent:"#005eb8", path:APP_ROUTES.myRoster, requiredApp:"myroster", groups:Object.freeze([]) }),
  Object.freeze({ id:"info-control", title:"Info Control", description:"Manage travel information records.", icon:"passport", code:"INFO CONTROL", accent:"#005eb8", path:SITE_MAP.infoControl, available:false, unavailableReason:"The information service requires repair before this app can open.", requiredApp:"info-control", groups:Object.freeze([]) }),
  Object.freeze({ id:"eos", title:"EOS", description:"Mobile and tablet flight operations, personal duties and live station information.", icon:"plane", code:"EOS OPERATIONS", accent:"#0066cc", path:SITE_MAP.eos, groups:Object.freeze(["airport","destination","operations","occ","managers","system-admin"]) }),
  Object.freeze({ id:"occ", title:"OPS Control", description:"Coordinate workforce duties, transfers, tours, standby, disruption recovery, vacation, TripTrade and bidding control.", icon:"arrow", code:"OPERATIONS CONTROL", accent:"#6650a4", path:SITE_MAP.opsControl, groups:Object.freeze(["operations","occ","system-admin"]) })
]);

const ALTEA_LAUNCHPAD_PATHS = new Set(ALTEA_APPS.map(app => app.path));

export function getSuccessFactorsApps(session = {}) {
  const apps = Array.isArray(session.apps) ? session.apps : [];
  return apps.filter(app => !ALTEA_LAUNCHPAD_PATHS.has(app.path));
}

function memberId(member = {}) { return text(member?._id || member?.id, 160); }
function memberEmail(member = {}) {
  const emails = member?.contactDetails?.emails;
  const candidate = Array.isArray(emails) ? emails[0] : emails;
  return email(member?.loginEmail || (typeof candidate === "string" ? candidate : candidate?.email) || member?.contactDetails?.email || member?.profile?.email || member?.email);
}
function agentSelect() {
  return [
    "id","agent_id","wix_member_id","member_id","contact_id","email","corporate_email_address","phone",
    "sk_id","first_name","last_name","display_name","preferred_name","job_title","position",
    "department","station","base","employment_status","status","active","portal_access","authorized",
    "can_access_payroll","can_access_grouptalk","can_manage","last_login_at","badge_photo_url","company_code",
    "role_id","job_code","job_level","department_id","department_code","base_code","destination_code",
    "country_code","manager_agent_user_id","manager_role_id","manager_sk_id","manager_email","access_role",
    "permission_preset","permission_keys","allowed_apps","permission_groups","org_assignment_version",
    "org_assignment_source","role","payload"
  ].join(",");
}
function safeOrValue(value) { const cleanValue = text(value, 320); return /[(),]/.test(cleanValue) ? "" : cleanValue; }
function isTransientReadError(error) {
  const status = Number(error?.status || 0);
  return isTransientHttpStatus(status) || /SUPABASE_(NETWORK_ERROR|HTTP_(429|502|503|504))/.test(errorCode(error));
}
async function select(table, query = {}) {
  const started = Date.now();
  try {
    const result = await restRequest({ table, method:"GET", query, prefer:"" });
    return Array.isArray(result) ? result : [];
  } catch (error) {
    if (!isTransientReadError(error) || Date.now() - started > 2500) throw error;
    await new Promise(resolve => setTimeout(resolve, 250));
    const result = await restRequest({ table, method:"GET", query, prefer:"" });
    return Array.isArray(result) ? result : [];
  }
}
async function currentWixMember() {
  try { return await currentMember.getMember({ fieldsets:["FULL"] }) || null; }
  catch (_) { return null; }
}
async function findAgentBySkId(skId) {
  const value = normalizeSkId(skId);
  if (!value) return null;
  return firstRow(await select(AGENT_TABLE, { select: agentSelect(), sk_id: `eq.${value}`, limit: 1 }));
}
export async function findAgentByMember(member = {}) {
  const wixId = safeOrValue(memberId(member));
  const wixEmail = safeOrValue(memberEmail(member));
  const filters = [];
  if (wixId) filters.push(`wix_member_id.eq.${wixId}`, `member_id.eq.${wixId}`);
  if (wixEmail) filters.push(`corporate_email_address.ilike.${wixEmail}`, `email.ilike.${wixEmail}`);
  if (!filters.length) return null;
  const rows = await select(AGENT_TABLE, { select: agentSelect(), or: `(${filters.join(",")})`, limit: 8 });
  if (wixId) {
    const direct = rows.find(row => text(row?.wix_member_id, 160) === wixId) || rows.find(row => text(row?.member_id, 160) === wixId);
    if (direct) return direct;
  }
  if (wixEmail) return rows.find(row => email(row?.corporate_email_address) === wixEmail) || rows.find(row => email(row?.email) === wixEmail) || null;
  return null;
}
function assertIdentity(agent) {
  if (!agent) throw new SkandiError("STAFF_PROFILE_NOT_FOUND");
  if (agent.active !== true) throw new SkandiError("STAFF_PROFILE_INACTIVE");
  if (agent.authorized !== true) throw new SkandiError("STAFF_PROFILE_NOT_AUTHORIZED");
  if (agent.portal_access !== true) throw new SkandiError("STAFF_PROFILE_PORTAL_DISABLED");
  const state = upper(agent.employment_status || agent.status, 80);
  if (BLOCKED_EMPLOYMENT.has(state)) throw new SkandiError(`STAFF_EMPLOYMENT_${state}`);
}
async function syncMemberLink(agent, member) {
  const wixId = memberId(member);
  if (!agent?.id || !wixId) return agent;
  const existingWix = text(agent.wix_member_id, 160), existingMember = text(agent.member_id, 160);
  if ((existingWix && existingWix !== wixId) || (existingMember && existingMember !== wixId)) throw new SkandiError("WIX_MEMBER_LINK_MISMATCH");
  const now = new Date(), lastLogin = Date.parse(text(agent.last_login_at, 80)), patch = {};
  if (!existingWix) patch.wix_member_id = wixId;
  if (!existingMember) patch.member_id = wixId;
  if (!Number.isFinite(lastLogin) || now.getTime() - lastLogin >= 15 * 60 * 1000) patch.last_login_at = now.toISOString();
  if (!Object.keys(patch).length) return agent;
  patch.updated_at = now.toISOString();
  const rows = await restRequest({ table: AGENT_TABLE, method: "PATCH", query: { id: `eq.${agent.id}` }, body: patch });
  return firstRow(rows) || { ...agent, ...patch };
}
async function loadAssignment(agentId) {
  const id = text(agentId, 80); if (!id) return null;
  const today = isoDateOnly();
  const rows = await select(ASSIGNMENT_TABLE, {
    select: "id,agent_user_id,company_code,role_id,job_code,department_id,base_code,manager_agent_user_id,manager_role_id,access_role,permission_preset_id,effective_from,effective_to,active,source,updated_at",
    agent_user_id: `eq.${id}`, active: "eq.true", effective_from: `lte.${today}`, or: `(effective_to.is.null,effective_to.gte.${today})`, order: "effective_from.desc", limit: 5
  });
  return rows.find(row => row?.active === true) || null;
}
// Private, read-only eligibility check. A role or preset revoked since the
// last portal login must stop new mail immediately. Never link or edit users.
export async function isCurrentManagerForEmail(agent, companyCode) {
  const access = await resolveAuthorization(agent, true);
  return access.canManage === true && !!companyCode &&
    (access.assignment?.company_code || agent.company_code) === companyCode;
}
function controlValue(key, fresh, load) {
  return fresh ? load() : controlCache.getOrLoad(key, load);
}
async function loadAccessRole(code, fresh) {
  const key = upper(code, 80); if (!key) return null;
  return controlValue(`role:${key}`, fresh, async () => firstRow(await select(ACCESS_ROLE_TABLE, {
    select: "access_role_code,purpose,preset_id,provisioning_rule,restricted,active", access_role_code: `eq.${key}`, limit: 1
  })));
}
async function loadPreset(id, fresh) {
  const key = text(id, 100); if (!key) return null;
  return controlValue(`preset:${key}`, fresh, async () => firstRow(await select(PRESET_TABLE, {
    select: "preset_id,name,description,permission_keys,allowed_apps,permission_groups,grouptalk_group_keys,can_manage,can_access_payroll,can_access_grouptalk,is_hr,is_payroll_admin,is_system_admin,active",
    preset_id: `eq.${key}`, limit: 1
  })));
}
async function resolveAuthorization(agent, fresh = false) {
  assertIdentity(agent);
  const assignment = await loadAssignment(agent.id);
  const onboarding = upper(agent.employment_status || agent.status, 80) === "ONBOARDING";
  const accessRoleCode = onboarding ? "READ_ONLY" : upper(assignment?.access_role || agent.access_role || agent.role, 80);
  if (!accessRoleCode) throw new SkandiError("STAFF_ACCESS_ROLE_MISSING");
  const accessRole = await loadAccessRole(accessRoleCode, fresh);
  if (!accessRole || accessRole.active !== true) throw new SkandiError("STAFF_ACCESS_ROLE_INVALID");
  const presetId = text((!onboarding && assignment?.permission_preset_id) || accessRole.preset_id || (!onboarding && agent.permission_preset), 100);
  if (!presetId) throw new SkandiError("STAFF_PERMISSION_PRESET_MISSING");
  const preset = await loadPreset(presetId, fresh);
  if (!preset || preset.active !== true) throw new SkandiError("STAFF_PERMISSION_PRESET_INVALID");
  const superAdmin = !onboarding && accessRoleCode === "SUPER_ADMIN";
  const permissionKeys = onboarding ? [] : stringArray(preset.permission_keys);
  // Older staff services also recognize the system-admin permission key.
  if (superAdmin && !permissionKeys.some(key => lower(key, 100) === "system-admin")) {
    permissionKeys.push("system-admin");
  }
  return {
    assignment, accessRole, preset, accessRoleCode, presetId,
    permissionKeys,
    allowedApps: onboarding ? [] : stringArray(preset.allowed_apps),
    permissionGroups: onboarding ? [] : stringArray(preset.permission_groups),
    groupTalkGroupKeys: onboarding ? [] : stringArray(preset.grouptalk_group_keys),
    canManage: !onboarding && preset.can_manage === true, canAccessPayroll: superAdmin || (!onboarding && preset.can_access_payroll === true),
    canAccessGroupTalk: superAdmin || (!onboarding && preset.can_access_grouptalk === true), isHr: !onboarding && preset.is_hr === true,
    isPayrollAdmin: !onboarding && preset.is_payroll_admin === true, isSystemAdmin: superAdmin || (!onboarding && preset.is_system_admin === true)
  };
}
function displayName(agent = {}) {
  return text(agent.preferred_name || agent.display_name || [agent.first_name, agent.last_name].filter(Boolean).join(" ") || agent.corporate_email_address || agent.email || agent.sk_id || "Staff", 180);
}
function publicProfile(agent, auth) {
  const assignment = auth.assignment || {};
  const canonicalAgentId = normalizeSkId(agent.agent_id || agent.sk_id), agentUserUuid = text(agent.id, 80);
  return {
    id: agentUserUuid, agentId: canonicalAgentId, skId: canonicalAgentId, agentUserUuid, agentUserId: agentUserUuid,
    firstName: text(agent.first_name, 100), lastName: text(agent.last_name, 100), preferredName: text(agent.preferred_name, 100),
    displayName: displayName(agent), fullName: displayName(agent), email: email(agent.corporate_email_address || agent.email),
    corporateEmailAddress: email(agent.corporate_email_address || agent.email), jobTitle: text(agent.job_title || agent.position, 180),
    position: text(agent.position || agent.job_title, 180), roleId: text(assignment.role_id || agent.role_id, 80), jobCode: text(assignment.job_code || agent.job_code, 80),
    jobLevel: text(agent.job_level, 80), departmentId: text(assignment.department_id || agent.department_id, 80), departmentCode: text(agent.department_code, 80),
    department: text(agent.department, 180), baseCode: text(assignment.base_code || agent.base_code, 80), base: text(agent.base || agent.station, 160),
    station: text(agent.station || agent.base, 160), destinationCode: text(agent.destination_code, 80), countryCode: upper(agent.country_code, 8),
    employmentStatus: text(agent.employment_status || agent.status, 80), accessRole: auth.accessRoleCode, role: auth.accessRoleCode,
    permissionPreset: auth.presetId, permissionKeys: [...auth.permissionKeys], allowedApps: [...auth.allowedApps], permissionGroups: [...auth.permissionGroups],
    canManage: auth.canManage, canUsePayroll: auth.canAccessPayroll, canUseGroupTalk: auth.canAccessGroupTalk, isHr: auth.isHr,
    isPayrollAdmin: auth.isPayrollAdmin, isSystemAdmin: auth.isSystemAdmin, badgePhotoUrl: text(agent.badge_photo_url, 1200),
    organizationSource: text(assignment.source || agent.org_assignment_source, 120)
  };
}
function isWildcardAllowed(values = []) {
  const set = new Set(stringArray(values).map(value => lower(value, 100)));
  return set.has("*") || set.has("all");
}
function portalApps(auth) {
  const allowed = new Set(auth.allowedApps.map(value => lower(value, 100)));
  const permissions = new Set([...auth.permissionKeys, ...auth.permissionGroups].map(value => lower(value, 100)));
  const privileged = PRIVILEGED_ACCESS_ROLES.has(auth.accessRoleCode) || auth.isSystemAdmin || isWildcardAllowed(auth.allowedApps);
  const systemAdmin = PRIVILEGED_ACCESS_ROLES.has(auth.accessRoleCode) || auth.isSystemAdmin || permissions.has("system-admin");
  const launchpadApps = alteaApps({ ...auth, accessRole:auth.accessRoleCode });
  return Object.values(APP_CATALOG).filter(app => {
    if (app.systemAdminOnly) return systemAdmin;
    if (app.id === "altea" && launchpadApps.some(item => item.available)) return true;
    return privileged || app.allStaff || allowed.has(app.id) || permissions.has(app.id) ||
      (app.managerAccess && auth.canManage) ||
      (app.permissionAliases || []).some(key => allowed.has(key) || permissions.has(key));
  }).map(({systemAdminOnly, allStaff, managerAccess, permissionAliases, ...app}) => app);
}
// Uniform Control is a separate administrative grant, not employee Uniform Center.
// Normalize legacy permission spelling without using a map callback's index as a length.
function canAccessUniformControl(session = {}) {
  const normalize = values => new Set(stringArray(values).map(value => lower(value, 100).replace(/[\s_]+/g, "-")));
  const allowed = normalize(session.allowedApps), keys = normalize(session.permissionKeys), groups = normalize(session.permissionGroups);
  const role = upper(session.accessRole || session.accessRoleCode, 80);
  if (role === "UNIFORM_MANAGER" || PRIVILEGED_ACCESS_ROLES.has(role) || session.isSystemAdmin === true ||
      groups.has("system-admin") || isWildcardAllowed(session.allowedApps)) return true;
  return groups.has("uniform-admin") || keys.has("uniform-admin") || keys.has("uniform-manage") ||
    allowed.has("uniform-admin") || allowed.has("uniform-manage");
}
function alteaApps(session) {
  const allowedApps = new Set(stringArray(session.allowedApps).map(value => lower(value, 100)));
  const keys = new Set(stringArray(session.permissionKeys).map(value => lower(value, 100)));
  const groups = new Set(stringArray(session.permissionGroups).map(value => lower(value, 100)));
  const privileged = PRIVILEGED_ACCESS_ROLES.has(upper(session.accessRole, 80)) || session.isSystemAdmin === true || groups.has("system-admin") || isWildcardAllowed(session.allowedApps);
  const alteaAllowed = privileged || allowedApps.has("altea") || keys.has("altea");
  return ALTEA_APPS.filter(app => {
    if (app.id === "uniform-control") return canAccessUniformControl(session);
    if (privileged) return true;
    if (!alteaAllowed && !app.requiredApp) return false;
    if (app.requiredApp) {
      const required = lower(app.requiredApp, 100);
      if (!allowedApps.has(required) && !keys.has(required)) return false;
    }
    if (app.requiresGroupTalk && session.canAccessGroupTalk !== true) return false;
    const requiredGroups = stringArray(app.groups).map(value => lower(value, 100));
    return !requiredGroups.length || requiredGroups.some(group => groups.has(group));
  }).map(app => ({
    id: app.id, title: app.title, description: app.description, icon: app.icon, code: app.code, accent: app.accent, path: app.path,
    available: app.available !== false, unavailableReason: app.available === false ? text(app.unavailableReason, 240) : ""
  }));
}
function unauthorized({ loggedIn = false, reason = "STAFF_AUTH_REQUIRED" } = {}) {
  return { ok: true, loggedIn, authorized: false, reason, profile: null, agent: null, apps: [], allowedApps: [], permissionKeys: [], permissionGroups: [], permissions: [], accessRole: "", permissionPreset: "", canManage: false, canAccessPayroll: false, canAccessGroupTalk: false, isHr: false, isPayrollAdmin: false, isSystemAdmin: false };
}
function authorized(agent, auth) {
  const profile = publicProfile(agent, auth);
  return {
    ok: true, loggedIn: true, authorized: true, reason: "", profile, agent: profile, apps: portalApps(auth), allowedApps: [...auth.allowedApps],
    permissionKeys: [...auth.permissionKeys], permissionGroups: [...auth.permissionGroups], permissions: [...auth.permissionKeys], accessRole: auth.accessRoleCode,
    permissionPreset: auth.presetId, canManage: auth.canManage, canAccessPayroll: auth.canAccessPayroll, canAccessGroupTalk: auth.canAccessGroupTalk,
    isHr: auth.isHr, isPayrollAdmin: auth.isPayrollAdmin, isSystemAdmin: auth.isSystemAdmin,
    organization: { roleId: profile.roleId, jobCode: profile.jobCode, departmentId: profile.departmentId, baseCode: profile.baseCode, source: profile.organizationSource }
  };
}
function loginToken(result) {
  if (typeof result === "string") return text(result, 8000);
  return text(result?.sessionToken || result?.session_token || result?.token, 8000);
}
function publicLoginMessage(code) {
  const map = {
    STAFF_PROFILE_NOT_FOUND: "No active SKANDI staff profile is linked to this SK-ID.", STAFF_PROFILE_INACTIVE: "This staff account is inactive.",
    STAFF_PROFILE_NOT_AUTHORIZED: "This staff account is not authorized for RIAINTRA.", STAFF_PROFILE_PORTAL_DISABLED: "Portal access is disabled for this staff account.",
    STAFF_ACCESS_ROLE_MISSING: "No system access role is assigned to this staff account.", STAFF_ACCESS_ROLE_INVALID: "The assigned system access role is not active.",
    STAFF_PERMISSION_PRESET_MISSING: "No permission preset is assigned to this staff account.", STAFF_PERMISSION_PRESET_INVALID: "The assigned permission preset is not active."
  };
  return map[code] || "The SK-ID or password could not be verified.";
}

// Backend-only identity projection for a previously authenticated verification
// challenge. Never expose this function as a web method.
export async function resolveStaffVerificationIdentityCore(rawSkId) {
  const skId = normalizeSkId(rawSkId);
  if (!isValidSkId(skId)) throw new SkandiError("STAFF_SK_ID_INVALID");
  const agent = await findAgentBySkId(skId);
  assertIdentity(agent);
  await resolveAuthorization(agent);
  const loginEmail = email(agent.payload?.successFactors?.wixLoginEmail || agent.corporate_email_address || agent.email);
  const deliveryEmail = email(agent.corporate_email_address || agent.email || loginEmail);
  if (!loginEmail || !deliveryEmail) throw new SkandiError("STAFF_LOGIN_EMAIL_MISSING");
  return {
    skId,
    agentUserId: text(agent.id, 80),
    agentId: text(agent.agent_id || agent.sk_id, 80),
    memberId: text(agent.wix_member_id || agent.member_id, 160),
    contactId: text(agent.contact_id, 160),
    phone: text(agent.phone, 80),
    loginEmail,
    deliveryEmail
  };
}

export async function loginStaffWithSkIdCore({ skId, password } = {}, { pendingVerification = false } = {}) {
  const cleanSkId = normalizeSkId(skId), cleanPassword = typeof password === "string" ? password : "";
  if (!isValidSkId(cleanSkId)) throw new SkandiError("STAFF_SK_ID_INVALID", "Invalid SK-ID.", { publicMessage:"Enter a valid SK-ID in the AA0000 format." });
  if (!cleanPassword.trim()) throw new SkandiError("STAFF_PASSWORD_REQUIRED", "Password is required.", { publicMessage:"Enter your password." });
  if (cleanPassword.length > 256) throw new SkandiError("STAFF_PASSWORD_TOO_LONG", "Password is too long.");
  let agent = null, loginEmail = "";
  try {
    agent = await findAgentBySkId(cleanSkId); assertIdentity(agent); const auth = await resolveAuthorization(agent);
    loginEmail = email(agent.payload?.successFactors?.wixLoginEmail || agent.corporate_email_address || agent.email); if (!loginEmail) throw new SkandiError("STAFF_LOGIN_EMAIL_MISSING");
    const token = loginToken(await authentication.login(loginEmail, cleanPassword)); if (!token) throw new SkandiError("WIX_SESSION_TOKEN_MISSING");
    await tryWriteStaffLoginAudit({ agentUserId: agent.id, skId: cleanSkId, emailAddress: loginEmail, eventType: pendingVerification ? "STAFF_PASSWORD_VERIFIED" : "STAFF_LOGIN_OK", success: true });
    const session = authorized(agent, auth);
    return { ok: true, sessionToken: token, profile: session.profile, apps: session.apps, allowedApps: session.allowedApps, permissionKeys: session.permissionKeys, permissionGroups: session.permissionGroups, accessRole: session.accessRole, permissionPreset: session.permissionPreset, canManage: session.canManage };
  } catch (error) {
    const code = errorCode(error, "STAFF_LOGIN_FAILED");
    await tryWriteStaffLoginAudit({ agentUserId: agent?.id || null, skId: cleanSkId, emailAddress: loginEmail, eventType: "STAFF_LOGIN_FAILED", success: false, errorMessage: code });
    if (code.startsWith("STAFF_") || code.startsWith("WIX_")) throw new SkandiError(code, code, { publicMessage: publicLoginMessage(code) });
    throw new SkandiError("STAFF_CREDENTIALS_INVALID", "Credentials could not be verified.", { publicMessage:"The SK-ID or password could not be verified." });
  }
}
function staffApplicationAccess(session = {}) {
  const managed = [...Object.values(APP_CATALOG), ...ALTEA_APPS]
    .map(app => app.path).filter(path => path !== SITE_MAP.successFactors);
  const allowed = [...(session.apps || []), ...alteaApps(session).filter(app => app.available)].map(app => app.path);
  return { managed: [...new Set(managed)], allowed: [...new Set(allowed)] };
}

export async function getStaffPortalSessionCore() {
  const member = await currentWixMember(); if (!member) return unauthorized({ loggedIn:false, reason:"STAFF_AUTH_REQUIRED" });
  try {
    let agent = await findAgentByMember(member); if (!agent) return unauthorized({ loggedIn:true, reason:"STAFF_PROFILE_NOT_FOUND" });
    assertIdentity(agent);
    agent = await syncMemberLink(agent, member);
    const session = authorized(agent, await resolveAuthorization(agent));
    return { ...session, pageAccess: staffApplicationAccess(session) };
  } catch (error) { return unauthorized({ loggedIn:true, reason:errorCode(error, "STAFF_ACCESS_DENIED") }); }
}
export async function requireStaffPortalSessionCore() {
  const session = await getStaffPortalSessionCore();
  if (!session.loggedIn) throw new SkandiError("STAFF_AUTH_REQUIRED");
  if (!session.authorized) throw new SkandiError(session.reason || "STAFF_ACCESS_DENIED");
  return session;
}
// Backend-only lookup for a named reviewer or a previously scheduled release.
// Resolve the current assignment and grants without logging in or linking a member.
export async function documentStaffProfileCore(skId) {
  const agent=await findAgentBySkId(skId);
  assertIdentity(agent);
  const session=authorized(agent,await resolveAuthorization(agent,true));
  if(session.profile.skId!==skId)throw new SkandiError("STAFF_ACCESS_DENIED");
  return session;
}

export async function getPortalAppsCore() {
  const session = await requireStaffPortalSessionCore();
  return { ok:true, profile:session.profile, apps:session.apps, allowedApps:session.allowedApps, permissionKeys:session.permissionKeys, permissionGroups:session.permissionGroups, accessRole:session.accessRole, permissionPreset:session.permissionPreset, canManage:session.canManage };
}
export async function getAlteaLaunchpadAppsCore() {
  const session = await requireStaffPortalSessionCore();
  // DocuNet is still an all-staff resource in Employee File. Only offer the
  // shortcut to people who already have the reader in their session.
  const apps=alteaApps(session);
  if(session.apps?.some(app=>app.id==="docunet-viewer"&&app.path===SITE_MAP.docunet))
    apps.push({id:"docunet-viewer",title:"DocuNet manuals",code:"MANUALS",icon:"inventory",accent:"#1d2244",
      description:"Open assigned manuals, procedures and staff documents.",path:SITE_MAP.docunet,available:true});
  return { ok:true, profile:session.profile, apps, accessRole:session.accessRole, permissionPreset:session.permissionPreset };
}

// Server-side consumers must pass a freshly authorized staff session.
export function hasUniformControlAccessCore(session = {}) {
  return session.authorized === true && canAccessUniformControl(session);
}
