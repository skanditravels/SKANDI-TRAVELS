import {
  runDocumentCreator,getPolicyControlBootstrap,listPolicyDocuments,getPolicyDocument,savePolicyDocument,
  publishPolicyDocument,archivePolicyDocument,deletePolicyDocument,regeneratePolicyPdf,parsePolicyPdfText
} from "backend/SKANDI_CORE/policyControl.web";

const HTML_ID="#policyControlEmbed", CHILD="SKANDI_POLICY_CONTROL", PARENT="SKANDI_WIX_PARENT";
const send=(html,type,payload={})=>html.postMessage({source:PARENT,type,payload,timestamp:new Date().toISOString()});
$w.onReady(()=>{
  const html=$w(HTML_ID);
  html.onMessage(async event=>{
    const m=event.data||{}; if(m.source!==CHILD)return;
    if(m.type==="CREATOR_REQUEST"){
      const {requestId,action,input}=m.payload||{};
      if(!Number.isSafeInteger(requestId)||requestId<1)return;
      let result;
      try{result=await runDocumentCreator({action,input});}
      catch(_){result={ok:false,error:"CREATOR_UNCONFIRMED"};}
      send(html,"CREATOR_RESULT",{requestId,result});
      return;
    }
    try{
      let result;
      switch(m.type){
        case "POLICY_READY": result=await getPolicyControlBootstrap(); send(html,"POLICY_BOOTSTRAP",result); return;
        case "POLICY_LIST_REQUEST": result=await listPolicyDocuments(m.payload||{}); send(html,"POLICY_LIST",result); return;
        case "POLICY_GET_REQUEST": result=await getPolicyDocument(m.payload||{}); send(html,"POLICY_DETAIL",result); return;
        case "POLICY_SAVE_REQUEST": result=await savePolicyDocument(m.payload||{}); send(html,"POLICY_SAVED",result); return;
        case "POLICY_PUBLISH_REQUEST": result=await publishPolicyDocument(m.payload||{}); send(html,"POLICY_SAVED",result); return;
        case "POLICY_ARCHIVE_REQUEST": result=await archivePolicyDocument(m.payload||{}); send(html,"POLICY_SAVED",result); return;
        case "POLICY_DELETE_REQUEST": result=await deletePolicyDocument(m.payload||{}); send(html,"POLICY_DELETED",result); return;
        case "POLICY_PDF_REGENERATE_REQUEST": result=await regeneratePolicyPdf(m.payload||{}); send(html,"POLICY_SAVED",result); return;
        case "POLICY_PDF_PARSE_REQUEST": result=await parsePolicyPdfText(m.payload||{}); send(html,"POLICY_PDF_PARSED",result); return;
      }
    }catch(error){
      const errors={
        CREATOR_REFERENCE:"Update the broken section reference before publishing this policy.",
        DOCUMENT_FONT_SIZE:"Choose a body font size between 9 and 16 pt.",
        CREATOR_APPROVAL_REQUIRED:"This policy requires review. Check the approval, publishing author and effective date in Version history.",
        CREATOR_REVIEW_STATE:"Check the current policy review and schedule before continuing.",
        CREATOR_REVIEWER:"The reviewer’s access or department changed. Recall this draft and request a new review.",
        DOCUMENT_TRANSLATION_INCOMPLETE:"Complete all translation fields in the Translation Center before approval or publication.",
        DOCUMENT_TRANSLATION_REVIEW:"Open the Translation Center and approve the changed language editions before publishing.",
        POLICY_TRANSLATION_INCOMPLETE:"Refresh the translated sections in the Translation Center to match the policy outline.",
        CREATOR_BASE_CHANGED:"The source policy has changed. Check its latest publication and start a new revision.",
        CREATOR_METADATA:"Keep the document ID, address and audience. Use a newer version number.",
        CREATOR_RELEASE_DATE:"Enter a valid effective date before publishing.",
        CREATOR_STILL_PROCESSING:"Refresh after two minutes, then check the release in Review and history.",
        CREATOR_REVIEW_STATE:"Check the current revision and its review status before retrying.",
        CREATOR_SHARED_CHANGED:"Shared wording changed before save. Open Shared content to review the latest version or unlink the text.",
        CREATOR_SHARED_INVALID:"Check the shared section links and try again.",
        DOCUMENT_PROTECTED_TERMS:"Restore the protected names in Translation Center before approval.",
        POLICY_RELOAD_EDITIONS:"Check the current policy outline and reload its saved language editions.",
        POLICY_CHANGED_RELOAD:"The policy has changed. Reopen it before continuing.",
        POLICY_PDF_VERIFICATION_FAILED:"PDF verification failed. The previous file was retained.",
        POLICY_PDF_UPDATE_NOT_CONFIRMED:"The PDF could not be linked to this version. Reload and check its status.",
        POLICY_CONTROL_ACCESS_REQUIRED:"Policy administration access is required.",
        POLICY_REQUIRED_FIELDS:"Enter the document ID and policy title.",
        POLICY_NOT_FOUND:"This policy is no longer available for the selected action.",
        DOCUMENT_PDF_FONT_UNSUPPORTED:"A character cannot be rendered accurately. The web policy is still available.",
        DOCUMENT_PDF_CONTENT_INVALID:"Add a policy title, identifier, version and body before generating a PDF.",
        DOCUMENT_PDF_TOO_LARGE:"This policy exceeds the PDF size limit."
      };
      const code=String(error?.code||error?.message||"");
      send(html,"POLICY_ERROR",{message:Object.hasOwn(errors,code)?errors[code]:"The policy action could not be confirmed. Reload and check the revision history."});
    }
  });
});
