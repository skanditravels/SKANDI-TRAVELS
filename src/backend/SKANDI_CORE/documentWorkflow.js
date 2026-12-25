// Workflow state is private to authoring. None of it grants access to a
// destination, approves an issued document or becomes part of a rendered PDF.
import { createHash } from "crypto";
import { documentStaffProfileCore } from "backend/SKANDI_CORE/staffAuth";

const check=(ok,reason="CREATOR_REVIEW_STATE")=>{if(!ok)throw Error(reason);};
const date=()=>new Date().toISOString().slice(0,10);
const department=s=>String(s.profile?.departmentId||s.organization?.departmentId||"").trim();
export function releaseDate(value){
  if(!value)return "";
  check(typeof value==="string"&&/^\d{4}-\d\d-\d\d$/.test(value)&&Number.isFinite(Date.parse(value))&&
    new Date(value).toISOString().slice(0,10)===value,"CREATOR_RELEASE_DATE");
  return value;
}
export function reviewNote(value,required=false){
  const str=typeof value==="string"?value.trim():"";
  check((!required||str)&&str.length<=1000&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(str),"CREATOR_REVIEW_NOTE");
  return str;
}
// JSONB may reorder object keys. Hash a canonical representation of the
// saved design including delivery settings, destination version and languages.
export function releaseFingerprint(content){
  const canonical=JSON.stringify(content,(_,v)=>v&&typeof v==="object"&&!Array.isArray(v)?
    Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
  return createHash("sha256").update(canonical).digest("hex");
}
export function recordEvent(flow,action,by,comment="",details={}){
  const entry={action,by,at:new Date().toISOString(),comment,...details};
  return {...flow,events:[...(flow?.events||[]),entry]};
}
export function publicFlow(flow){
  if(!flow)return null;
  const {state,author,reviewer,departmentName,due,runAt,required,events,remindedOn}=flow;
  return {state,author,reviewer,departmentName,due,runAt,required,events,remindedOn};
}
export function assignedTo(flow,session){
  return !!(flow?.state==="IN_REVIEW"&&flow.author!==flow.reviewer&&
    session.profile?.skId===flow.reviewer&&flow.departmentId&&flow.departmentId===department(session));
}
export function checkDecision(flow,content){
  check(flow?.fingerprint===releaseFingerprint(content),"DOCUMENT_CHANGED_RELOAD");
}
export async function checkedProfile(id,authorize){
  check(/^[A-Z]{2}\d{4}$/.test(id),"CREATOR_REVIEWER");
  const session=await documentStaffProfileCore(id).catch(()=>{throw Error("CREATOR_REVIEWER");});
  check(session?.profile?.skId===id&&session.authorized===true,"CREATOR_REVIEWER");
  authorize(session);
  return session;
}
// Resolve the anchor against the locked copy. Ignore client-supplied headings
// and keep a readable label even if this section moves in a later revision.
function reviewTarget(content,id){
  if(id===undefined||id==="")return {};
  const found=[];
  function visit(items,path=""){
    (items||[]).forEach((s,i)=>{
      const number=path+(i+1);
      if(id&&(s.id||s.reviewId)===id)found.push({sectionId:id,number,title:String(s.title||"").slice(0,200)});
      visit(s.children,number+".");
    });
  }
  visit((content.design||content).sections);
  check(found.length===1,"CREATOR_REVIEW_SECTION");
  return {section:found[0]};
}
export async function reviewTransition({flow={},action,input,content,session,actor,owner,authorize}){
  check(input.confirmed===true);
  const comment=reviewNote(input.comment,action==="RETURN");
  if(action==="SUBMIT"){
    check(actor===owner&&(!flow.state||flow.state==="CHANGES"));
    const reviewer=String(input.reviewer||"").trim().toUpperCase();
    check(reviewer!==owner,"CREATOR_SELF_APPROVAL");
    const due=releaseDate(input.due);
    check(!due||due>=date(),"CREATOR_RELEASE_DATE");
    const peer=await checkedProfile(reviewer,authorize);
    const departmentId=department(peer);
    // Department narrows an existing grant. It can never grant access.
    check(departmentId&&(session.isSystemAdmin===true||departmentId===department(session)),"CREATOR_REVIEWER");
    const departmentName=peer.profile.department||peer.profile.departmentCode||departmentId;
    const next={...flow,required:true,author:owner,reviewer,departmentId,departmentName,due,remindedOn:"",
      state:"IN_REVIEW",fingerprint:releaseFingerprint(content)};
    return recordEvent(next,action,actor,comment,{reviewer,due,departmentName});
  }
  if(action==="RECALL"){
    check(actor===owner&&["IN_REVIEW","APPROVED"].includes(flow.state));
    return recordEvent({...flow,state:"CHANGES",fingerprint:null},action,actor,comment);
  }
  if(action==="REMIND"||action==="DEADLINE"){
    check(flow.state==="IN_REVIEW"&&actor===owner&&flow.author===owner);
    checkDecision(flow,content);
    const peer=await checkedProfile(flow.reviewer,authorize);
    check(assignedTo(flow,peer)&&(session.isSystemAdmin===true||department(session)===flow.departmentId),"CREATOR_REVIEWER");
    if(action==="DEADLINE"){
      const due=releaseDate(input.due);
      check(due&&due>=date()&&due!==flow.due,"CREATOR_RELEASE_DATE");
      return recordEvent({...flow,due},action,actor,comment,{due});
    }
    check(flow.remindedOn!==date(),"CREATOR_ALREADY_REMINDED");
    return recordEvent({...flow,remindedOn:date()},action,actor,comment,{reviewer:flow.reviewer,due:flow.due});
  }
  check(["RETURN","APPROVE","COMMENT"].includes(action)&&flow.state==="IN_REVIEW");
  check(assignedTo(flow,session)||action==="COMMENT"&&actor===owner,"CREATOR_REVIEWER");
  checkDecision(flow,content);
  if(action==="COMMENT"){
    check(comment,"CREATOR_REVIEW_NOTE");
    return recordEvent(flow,action,actor,comment,reviewTarget(content,input.sectionId));
  }
  check(actor!==owner&&actor===flow.reviewer,"CREATOR_SELF_APPROVAL");
  return recordEvent({...flow,state:action==="APPROVE"?"APPROVED":"CHANGES"},action,actor,comment,
    comment?reviewTarget(content,input.sectionId):{});
}
export async function requireRelease(flow,content,owner,authorize,session,scheduled=false){
  if(!flow?.required){
    check(!scheduled&&!flow?.state);
    return;
  }
  check(flow.author===owner&&flow.reviewer!==owner&&flow.state===(scheduled?"SCHEDULED":"APPROVED"),
    "CREATOR_APPROVAL_REQUIRED");
  checkDecision(flow,content);
  check(session?.isSystemAdmin===true||department(session)===flow.departmentId,"CREATOR_REVIEWER");
  const peer=await checkedProfile(flow.reviewer,authorize);
  check(department(peer)===flow.departmentId,"CREATOR_REVIEWER");
}
export function scheduleRelease(flow,input,actor,design){
  check(input.confirmed===true&&flow?.required&&flow.author===actor);
  if(flow.state==="SCHEDULED"){
    return recordEvent({...flow,state:"APPROVED",runAt:""},"UNSCHEDULE",actor,reviewNote(input.comment));
  }
  const runAt=releaseDate(input.runAt);
  check(flow.state==="APPROVED"&&runAt>date()&&(!design.effectiveDate||design.effectiveDate<=runAt)&&
    (!design.expiresOn||design.expiresOn>runAt),"CREATOR_RELEASE_DATE");
  return recordEvent({...flow,state:"SCHEDULED",runAt},"SCHEDULE",actor,reviewNote(input.comment),{runAt});
}
