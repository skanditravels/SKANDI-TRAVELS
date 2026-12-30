// /src/backend/SKANDI_CORE/orgStructure.web.js
// SKANDI SuccessFactors v12 — canonical Wix web-method boundary.
// Payroll and MyRoster/scheduling remain separate application boundaries.

import { employeeCentralCore } from "backend/SKANDI_CORE/employeeCentral";
import { Permissions, webMethod } from "@wix/web-methods";
import {
  completeRecruitingOnboardingCore,
  issueRecruitingOfferCore,
  prepareRecruitingOnboardingCore,
  createEmployeeCore,
  createRecruitingDocumentPacketCore,
  detectRecruitingHistoryGapsCore,
  duplicateRecruitingPositionCore,
  exportRecruitingAuditCore,
  generateEmployeeSkIdCore,
  getBadgeControlCore,
  getEmployeeWorkspaceCore,
  getManagerCandidatesCore,
  getOrgStructureBootstrapCore,
  getRecruitingBootstrapCore,
  getSuccessFactorsDirectoryCore,
  getSuccessFactorsPortalBootstrapCore,
  provisionEmployeeWixMemberCore,
  provisionStaffOrganizationCore,
  publishRecruitingPositionCore,
  requestRecruitingDocumentCore,
  resendRecruitingDocumentPacketCore,
  retryRecruitingHireAutomationCore,
  resolveRecruitingGapCore,
  saveBadgeControlCore,
  saveRecruitingCandidateCore,
  saveRecruitingHistoryCore,
  saveRecruitingInterviewCore,
  saveRecruitingOnboardingTaskCore,
  saveRecruitingPositionCore,
  saveRecruitingSettingsCore,
  saveRecruitingTrainingCore,
  saveRecruitingVettingCore,
  saveSuccessFactorsSelfProfileCore,
  suggestSuccessFactorsAddressCore,
  saveSuccessFactorsPortalStateCore,
  scheduleRecruitingMaintenanceCore,
  setEmployeeActiveCore,
  testRecruitingIntegrationsCore,
  updateEmployeeCore,
  updateRecruitingCandidateStageCore,
  getRecruitingFileCore,
  getRecruitingPacketReviewCore,
  verifyRecruitingDocumentCore,
  verifyRecruitingHistoryCore
} from "backend/SKANDI_CORE/orgStructure";

const input = (value) => value && typeof value === "object" ? value : {};
function withoutMemberIdentity(result) {
  if (!result || typeof result !== "object") return result;
  const clean = { ...result };
  for (const key of ["wixMember", "wixMemberSync"]) if (clean[key]) {
    const { member, ...rest } = clean[key];
    clean[key] = rest;
  }
  if (clean.member) delete clean.member;
  return clean;
}

export const getSuccessFactorsPortalBootstrap = webMethod(Permissions.SiteMember, async () => {
  return getSuccessFactorsPortalBootstrapCore();
});

export const getSuccessFactorsDirectory = webMethod(Permissions.SiteMember, async (payload) => {
  return getSuccessFactorsDirectoryCore(input(payload));
});

export const suggestSuccessFactorsAddress = webMethod(Permissions.SiteMember, async (payload) => {
  return suggestSuccessFactorsAddressCore(input(payload));
});

export const saveSuccessFactorsSelfProfile = webMethod(Permissions.SiteMember, async (payload) => {
  return saveSuccessFactorsSelfProfileCore(input(payload));
});

export const getOrgStructureBootstrap = webMethod(Permissions.SiteMember, async (payload) => {
  return getOrgStructureBootstrapCore(input(payload));
});

export const getEmployeeWorkspace = webMethod(Permissions.SiteMember, async (payload) => {
  return getEmployeeWorkspaceCore(input(payload));
});

export const getManagerCandidates = webMethod(Permissions.SiteMember, async (payload) => {
  return getManagerCandidatesCore(input(payload));
});

export const provisionStaffOrganization = webMethod(Permissions.SiteMember, async (payload) => {
  return provisionStaffOrganizationCore(input(payload));
});

export const generateEmployeeSkId = webMethod(Permissions.SiteMember, async (payload) => {
  return generateEmployeeSkIdCore(input(payload));
});

export const createEmployee = webMethod(Permissions.SiteMember, async (payload) => {
  return withoutMemberIdentity(await createEmployeeCore(input(payload)));
});

export const updateEmployee = webMethod(Permissions.SiteMember, async (payload) => {
  return withoutMemberIdentity(await updateEmployeeCore(input(payload)));
});

export const setEmployeeActive = webMethod(Permissions.SiteMember, async (payload) => {
  return setEmployeeActiveCore(input(payload));
});

export const provisionEmployeeWixMember = webMethod(Permissions.SiteMember, async (payload) => {
  return withoutMemberIdentity(await provisionEmployeeWixMemberCore(input(payload)));
});

export const getBadgeControl = webMethod(Permissions.SiteMember, async (payload) => {
  return getBadgeControlCore(input(payload));
});

export const saveBadgeControl = webMethod(Permissions.SiteMember, async (payload) => {
  return saveBadgeControlCore(input(payload));
});

export const getRecruitingBootstrap = webMethod(Permissions.SiteMember, async (payload) => {
  return getRecruitingBootstrapCore(input(payload));
});

export const saveRecruitingCandidate = webMethod(Permissions.SiteMember, async (payload) => {
  return saveRecruitingCandidateCore(input(payload));
});

export const updateRecruitingCandidateStage = webMethod(Permissions.SiteMember, async (payload) => {
  return updateRecruitingCandidateStageCore(input(payload));
});

export const retryRecruitingHireAutomation = webMethod(Permissions.SiteMember, async (payload) => {
  return retryRecruitingHireAutomationCore(input(payload));
});

export const saveRecruitingPosition = webMethod(Permissions.SiteMember, async (payload) => {
  return saveRecruitingPositionCore(input(payload));
});

export const publishRecruitingPosition = webMethod(Permissions.SiteMember, async (payload) => {
  return publishRecruitingPositionCore(input(payload));
});

export const duplicateRecruitingPosition = webMethod(Permissions.SiteMember, async (payload) => {
  return duplicateRecruitingPositionCore(input(payload));
});

export const saveRecruitingInterview = webMethod(Permissions.SiteMember, async (payload) => {
  return saveRecruitingInterviewCore(input(payload));
});

export const saveRecruitingVetting = webMethod(Permissions.SiteMember, async (payload) => {
  return saveRecruitingVettingCore(input(payload));
});

export const issueRecruitingOffer = webMethod(Permissions.SiteMember, async payload=>issueRecruitingOfferCore(input(payload)));
export const prepareRecruitingOnboarding = webMethod(Permissions.SiteMember, async (payload) => prepareRecruitingOnboardingCore(input(payload)));
export const completeRecruitingOnboarding = webMethod(Permissions.SiteMember, async (payload) => {
  return completeRecruitingOnboardingCore(input(payload));
});

export const saveRecruitingOnboardingTask = webMethod(Permissions.SiteMember, async (payload) => {
  return saveRecruitingOnboardingTaskCore(input(payload));
});

export const saveRecruitingTraining = webMethod(Permissions.SiteMember, async (payload) => {
  return saveRecruitingTrainingCore(input(payload));
});

export const saveRecruitingHistory = webMethod(Permissions.SiteMember, async (payload) => {
  return saveRecruitingHistoryCore(input(payload));
});

export const verifyRecruitingHistory = webMethod(Permissions.SiteMember, async (payload) => {
  return verifyRecruitingHistoryCore(input(payload));
});

export const detectRecruitingHistoryGaps = webMethod(Permissions.SiteMember, async (payload) => {
  return detectRecruitingHistoryGapsCore(input(payload));
});

export const resolveRecruitingGap = webMethod(Permissions.SiteMember, async (payload) => {
  return resolveRecruitingGapCore(input(payload));
});

export const requestRecruitingDocument = webMethod(Permissions.SiteMember, async (payload) => {
  return requestRecruitingDocumentCore(input(payload));
});

export const verifyRecruitingDocument = webMethod(Permissions.SiteMember, async (payload) => {
  return verifyRecruitingDocumentCore(input(payload));
});

export const createRecruitingDocumentPacket = webMethod(Permissions.SiteMember, async (payload) => {
  return createRecruitingDocumentPacketCore(input(payload));
});

export const resendRecruitingDocumentPacket = webMethod(Permissions.SiteMember, async (payload) => {
  return resendRecruitingDocumentPacketCore(input(payload));
});

export const saveRecruitingSettings = webMethod(Permissions.SiteMember, async (payload) => {
  return saveRecruitingSettingsCore(input(payload));
});

export const testRecruitingIntegrations = webMethod(Permissions.SiteMember, async (payload) => {
  return testRecruitingIntegrationsCore(input(payload));
});

export const scheduleRecruitingMaintenance = webMethod(Permissions.SiteMember, async (payload) => {
  return scheduleRecruitingMaintenanceCore(input(payload));
});

export const exportRecruitingAudit = webMethod(Permissions.SiteMember, async (payload) => {
  return exportRecruitingAuditCore(input(payload));
});

export const saveSuccessFactorsPortalState = webMethod(Permissions.SiteMember, async (payload) => {
  return saveSuccessFactorsPortalStateCore(input(payload));
});



export const getRecruitingPacketReview = webMethod(Permissions.SiteMember, async (payload) => getRecruitingPacketReviewCore(input(payload)));
export const getRecruitingFile = webMethod(Permissions.SiteMember, async (payload) => getRecruitingFileCore(input(payload)));

export const employeeCentral = webMethod(Permissions.SiteMember, async payload => employeeCentralCore(input(payload)));
