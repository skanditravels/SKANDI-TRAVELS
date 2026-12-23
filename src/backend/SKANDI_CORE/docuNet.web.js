import { Permissions, webMethod } from "@wix/web-methods";
import {
 getDocuNetRevisionHistoryCore,getDocuNetAdminBootstrapCore,searchDocuNetAdminDocumentsCore,createDocuNetUploadCore,finalizeDocuNetUploadCore,
 saveDocuNetMetadataCore,setDocuNetDocumentStatusCore,deleteDocuNetDocumentCore,saveDocuNetCategoryCore,
 deleteDocuNetCategoryCore,searchDocuNetAuditCore,getDocuNetAdminPreviewCore,getDocuNetViewerBootstrapCore,
 getDocuNetDocumentAccessCore,acknowledgeDocuNetDocumentCore,
 listDocuNetStorageCore,getDocuNetStoragePreviewCore,registerDocuNetStoredPdfCore,
 renameDocuNetStorageObjectCore,deleteDocuNetUnregisteredStorageObjectCore
} from "backend/SKANDI_CORE/docuNet";

// Wix masks thrown exceptions at the web-method boundary. The current admin
// controller requests a structured failure. Older callers still get a rejection
// and cannot mistake an error object for a successful write.
async function adminResult(operation, input, reportErrors) {
  try {
    return await operation(input);
  } catch (error) {
    if (reportErrors !== true) throw error;
    const code = error?.message;
    if (typeof code === "string" && /^DOCUNET_[A-Z0-9_]{1,80}$/.test(code)) {
      return { ok: false, error: code };
    }
    return { ok: false, error: "DOCUNET_ACTION_UNCONFIRMED" };
  }
}
export const getDocuNetAdminBootstrap=webMethod(Permissions.SiteMember,getDocuNetAdminBootstrapCore);
export const searchDocuNetAdminDocuments=webMethod(Permissions.SiteMember,searchDocuNetAdminDocumentsCore);
export const createDocuNetUpload=webMethod(Permissions.SiteMember,(input,reportErrors)=>adminResult(createDocuNetUploadCore,input,reportErrors));
export const finalizeDocuNetUpload=webMethod(Permissions.SiteMember,(input,reportErrors)=>adminResult(finalizeDocuNetUploadCore,input,reportErrors));
export const saveDocuNetMetadata=webMethod(Permissions.SiteMember,(input,reportErrors)=>adminResult(saveDocuNetMetadataCore,input,reportErrors));
export const setDocuNetDocumentStatus=webMethod(Permissions.SiteMember,(input,reportErrors)=>adminResult(setDocuNetDocumentStatusCore,input,reportErrors));
export const deleteDocuNetDocument=webMethod(Permissions.SiteMember,deleteDocuNetDocumentCore);
export const saveDocuNetCategory=webMethod(Permissions.SiteMember,saveDocuNetCategoryCore);
export const deleteDocuNetCategory=webMethod(Permissions.SiteMember,deleteDocuNetCategoryCore);
export const searchDocuNetAudit=webMethod(Permissions.SiteMember,searchDocuNetAuditCore);
export const getDocuNetAdminPreview=webMethod(Permissions.SiteMember,getDocuNetAdminPreviewCore);
export const getDocuNetViewerBootstrap=webMethod(Permissions.SiteMember,getDocuNetViewerBootstrapCore);
export const getDocuNetDocumentAccess=webMethod(Permissions.SiteMember,getDocuNetDocumentAccessCore);
export const acknowledgeDocuNetDocument=webMethod(Permissions.SiteMember,acknowledgeDocuNetDocumentCore);
export const listDocuNetStorage=webMethod(Permissions.SiteMember,listDocuNetStorageCore);
export const getDocuNetStoragePreview=webMethod(Permissions.SiteMember,getDocuNetStoragePreviewCore);
export const registerDocuNetStoredPdf=webMethod(Permissions.SiteMember,(input,reportErrors)=>adminResult(registerDocuNetStoredPdfCore,input,reportErrors));
export const renameDocuNetStorageObject=webMethod(Permissions.SiteMember,renameDocuNetStorageObjectCore);
export const deleteDocuNetUnregisteredStorageObject=webMethod(Permissions.SiteMember,deleteDocuNetUnregisteredStorageObjectCore);

export const getDocuNetRevisionHistory=webMethod(Permissions.SiteMember,getDocuNetRevisionHistoryCore);
