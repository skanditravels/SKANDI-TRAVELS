import { preferredDocumentLanguage } from "public/documentLanguage";
// /src/pages/Uniform Center.lukfc.js
// Direct Wix Uniform employee methods; all authorization remains server-side.
import wixLocation from "wix-location-frontend";
import { getStaffPortalSession } from "backend/SKANDI_CORE/staffAuth.web";
import {
  getUniformEmployeeBootstrap, checkUniformAdminAccess,
  submitUniformEmployeeOrder, acknowledgeUniformPolicy, getUniformPolicyPdf
} from "backend/SKANDI_CORE/uniform.web";
import { SITE_MAP, isSafeInternalRoute } from "public/siteMap";

const HTML_ID = "#uniformCenterEmbed";
const CHILD_SOURCE = "SKANDI_UNIFORM_EMPLOYEE";
const PARENT_SOURCE = "SKANDI_WIX_PARENT";
const LOGIN_PATH = SITE_MAP.riaintra || "/riaintra";
let bootstrapPromise = null;

function postFlat(html,type,payload={}){
  html.postMessage({source:PARENT_SOURCE,type,...(payload||{}),timestamp:new Date().toISOString()});
}
function connectionError(){
  const error=new Error("Uniform Center could not connect to its published backend. Refresh or contact system administration.");
  error.code="UNIFORM_WEB_FACADE_MISMATCH";
  return error;
}
function publicError(error){
  return {code:error?.code||"UNIFORM_EMPLOYEE_ERROR",message:error?.code==="UNIFORM_WEB_FACADE_MISMATCH"?error.message:"Uniform Center could not complete the request. Please try again."};
}
async function callUniform(method, input){
  if(typeof method!=="function")throw connectionError();
  const result=await (input===undefined?method():method(input));
  if(!result||typeof result.ok!=="boolean"||!result.responseType||!result.payload)throw connectionError();
  return result;
}
async function requirePortalSession(){
  if(typeof getStaffPortalSession!=="function")throw connectionError();
  const session=await getStaffPortalSession();
  if(!session||session.authorized!==true){wixLocation.to(LOGIN_PATH);return null;}
  return session;
}
function sendResult(html,result){
  postFlat(html,result.responseType,result.ok?{payload:result.payload}:result.payload);
}
async function bootstrap(html){
  if(!bootstrapPromise){
    bootstrapPromise=(async()=>{
      const session=await requirePortalSession();if(!session)return null;
      return callUniform(getUniformEmployeeBootstrap,{language:preferredDocumentLanguage()});
    })().finally(()=>{bootstrapPromise=null;});
  }
  const result=await bootstrapPromise;
  if(result)sendResult(html,result);
  return result;
}
async function checkAdminAccess(html){
  const session=await requirePortalSession();if(!session)return;
  const result=await callUniform(checkUniformAdminAccess);
  if(result.ok===true&&result.payload.authorized===true){
    postFlat(html,"UNIFORM_EMPLOYEE_ADMIN_GRANTED",{payload:{authorized:true}});
    wixLocation.to(SITE_MAP.uniformControl);return;
  }
  if(result.ok===true)throw connectionError();
  const denied=result.payload.code==="UNIFORM_ADMIN_ACCESS_REQUIRED";
  postFlat(html,"UNIFORM_EMPLOYEE_ADMIN_DENIED",{payload:{
    authorized:false,code:result.payload.code||"UNIFORM_ADMIN_ACCESS_CHECK_FAILED",
    message:denied?"Your current staff role is not authorized to open Uniform Control.":(result.payload.message||"Uniform Control access could not be verified. Try again.")
  }});
}
$w.onReady(function(){
  const html=$w(HTML_ID);
  html.onMessage(async event=>{
    const msg=event.data||{},type=String(msg.type||""),payload=msg.payload||{};
    if(msg.source!==CHILD_SOURCE)return;
    try{
      if(type==="UNIFORM_EMPLOYEE_READY"||type==="UNIFORM_EMPLOYEE_BOOTSTRAP"){await bootstrap(html);return;}
      if(type==="UNIFORM_EMPLOYEE_ADMIN_LOGIN"){await checkAdminAccess(html);return;}
      if(type==="UNIFORM_EMPLOYEE_SUBMIT_ORDER"){
        const result=await callUniform(submitUniformEmployeeOrder,{items:msg.items||payload.items||[],note:msg.note||payload.note||""});
        sendResult(html,result);return;
      }
      if(type==="UNIFORM_EMPLOYEE_ACK_POLICY"||type==="UNIFORM_EMPLOYEE_POLICY_PDF"){
        const result=await callUniform(type==="UNIFORM_EMPLOYEE_ACK_POLICY"?acknowledgeUniformPolicy:getUniformPolicyPdf,{
          language:msg.language||payload.language||preferredDocumentLanguage(),policyId:msg.policyId||payload.policyId||"",policyVersion:msg.policyVersion||payload.policyVersion||"",
          updatedAt:msg.updatedAt||payload.updatedAt||"",confirmed:(msg.confirmed??payload.confirmed)===true});
        sendResult(html,result);return;
      }
      if(type==="UNIFORM_EMPLOYEE_NAVIGATE"){
        const path=String(msg.path||payload.path||"");
        if(isSafeInternalRoute(path)&&(path==="/riaintra"||path.startsWith("/riaintra/")||path.startsWith("/altea/")))wixLocation.to(path);
      }
    }catch(error){
      const body=publicError(error);
      if(type==="UNIFORM_EMPLOYEE_ADMIN_LOGIN")postFlat(html,"UNIFORM_EMPLOYEE_ADMIN_DENIED",{payload:{authorized:false,...body}});
      else postFlat(html,"UNIFORM_EMPLOYEE_ERROR",body);
    }
  });
  // The child requests its first read after installing its listener. Existing
  // ready/recovery requests can safely coalesce without a speculative host read.
  postFlat(html,"UNIFORM_EMPLOYEE_HOST_READY",{payload:{version:"V12-2026.12.10"}});
});
