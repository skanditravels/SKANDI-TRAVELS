// Employee Central. Session identity, reporting lines and reviewer grants are server-owned.
// The only web entry point is employeeCentral in orgStructure.web.js.
import { restRequest, rpcRequest } from "backend/SKANDI_CORE/supabaseServer";
import { requireStaffPortalSessionCore, documentStaffProfileCore } from "backend/SKANDI_CORE/staffAuth";
import { employeeCentralGrants, employeeCentralPlanCore } from "backend/SKANDI_CORE/orgStructure";
import { getMyRosterBootstrapCore, requestTimeOffCore } from "backend/SKANDI_CORE/myRoster";
import { getDocuNetViewerBootstrapCore } from "backend/SKANDI_CORE/docuNet";
import { isoDateOnly, text } from "backend/SKANDI_CORE/platformValidation";
import { SkandiError } from "backend/SKANDI_CORE/platformErrors";

const WORK = "employee_central_work";
const HR = new Set(["ASSIGNMENT","COMPENSATION","BENEFIT","OFFBOARDING","SUCCESSION"]);
const APPROVAL = new Set(["ASSIGNMENT","BENEFIT","COMPENSATION","OFFBOARDING"]);
const TEAM = new Set(["GOAL","REVIEW","LEARNING","DEVELOPMENT"]);
const ALL = [...HR, ...TEAM, "FEEDBACK"];
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const ITEM = "id,company_code,kind,subject_id,author_id,reviewer_id,state,title,due_on,details,history,revision,created_at,updated_at";
const PERSON = "id,sk_id,company_code,status,display_name,first_name,last_name,job_title,department,base_code,manager_agent_user_id,active,employment_status";
const eq = v => "eq." + v;
const label = p => p?.display_name || [p?.first_name,p?.last_name].filter(Boolean).join(" ") || p?.sk_id || "";
const company = p => p?.company_code || "SK01";
const active = p => p?.active === true && !/^(INACTIVE|TERMINATED|SUSPENDED|FURLOUGHED|ONBOARDING)$/i.test(p.employment_status || p.status || "");
const invalid = (message="This action is not available for your account.") => { throw new SkandiError("EC_ACTION_INVALID",message); };
function date(value) {
  if (!/^\d{4}-\d\d-\d\d$/.test(value || "") || isoDateOnly(value)!==value) invalid("Choose a valid calendar date.");
  return value;
}
async function read(table, query) {
  const result = await restRequest({table,query,method:"GET",prefer:""});
  if (!Array.isArray(result)) invalid("The records could not be loaded.");
  return result;
}
async function pages(table,query) {
  const result=[];
  for(let offset=0;offset<20000;offset+=500){
    const rows=await read(table,{...query,offset,limit:500});
    result.push(...rows);
    if(rows.length<500)return result;
  }
  invalid("Too many results. Ask HR to narrow the reporting scope.");
}
function reportingScope(){
  const day=isoDateOnly();
  return {select:"id,agent_user_id,manager_agent_user_id,company_code,base_code",active:"eq.true",
    effective_from:"lte."+day,or:"(effective_to.is.null,effective_to.gte."+day+")",order:"effective_from.desc,id.asc"};
}
// Team privileges follow the currently effective assignment. A stale staff cache must never grant access.
function withReportingLine(person,assignment){
  if(!person)return null;
  return {...person,manager_agent_user_id:assignment?.manager_agent_user_id||null,
    company_code:assignment?.company_code||person.company_code,base_code:assignment?.base_code||person.base_code};
}
async function assigned(person){
  if(!person)return null;
  const rows=await read("org_employee_assignments",{...reportingScope(),agent_user_id:eq(person.id),limit:1});
  return withReportingLine(person,rows[0]);
}
async function staff(id) {
  if (!UUID.test(id)) invalid();
  return assigned((await read("agent_users",{select:PERSON,id:eq(id),limit:1}))[0]);
}
async function context(write){
  const session=await requireStaffPortalSessionCore();
  const id=session.profile?.agentUserId || session.profile?.id;
  if(!session.authorized || !UUID.test(id)) invalid();
  const actor=await staff(id);
  if(!active(actor)||!actor.sk_id||actor.sk_id!==session.profile.skId) invalid();
  const permissions=write?await documentStaffProfileCore(actor.sk_id):session;
  if(permissions.profile?.agentUserId!==id)invalid();
  return {id,actor,session:permissions,company:company(actor),...employeeCentralGrants(permissions)};
}
async function bySkId(c, value){
  const skId=text(value,20).toUpperCase();
  if(!/^[A-Z]{2}\d{4}$/.test(skId)) invalid("Choose an employee from the directory.");
  const p=await assigned((await read("agent_users",{select:PERSON,sk_id:eq(skId),limit:1}))[0]);
  if(!active(p)||company(p)!==c.company) invalid();
  return p;
}
function managed(c,target){
  return c.session.canManage===true && active(target) && target.manager_agent_user_id===c.id && target.id!==c.id;
}
async function reviewer(c,skId,excluded=[]){
  const person=await bySkId(c,skId);
  if(excluded.includes(person.id)) invalid("Choose an independent HR reviewer.");
  const current=await documentStaffProfileCore(person.sk_id);
  if(current.profile?.agentUserId!==person.id || !employeeCentralGrants(current).manage)
    invalid("That employee cannot review HR changes.");
  return person.id;
}
function event(c,action,note="",extra={}){
  return {action,at:new Date().toISOString(),by:c?.actor?.sk_id || "Employee Central",note:text(note,1000),...extra};
}
function visible(c,w,person){
  if(w.company_code!==c.company)return false;
  if(w.kind==="FEEDBACK")return c.id===w.author_id||c.id===w.subject_id;
  if(w.kind==="SUCCESSION"||w.kind==="OFFBOARDING")return c.manage;
  if(w.kind==="COMPENSATION")return c.manage || (w.subject_id===c.id && w.state==="COMPLETED");
  if(w.subject_id===c.id || c.manage)return true;
  return TEAM.has(w.kind) && managed(c,person);
}
function actions(c,w,target){
  const self=c.id===w.subject_id, owner=c.id===w.author_id;
  const manager=c.manage||managed(c,target);
  const list=[];
  if(APPROVAL.has(w.kind)){
    const review=c.manage && !owner && !self && (!w.reviewer_id||w.reviewer_id===c.id||c.admin);
    if(w.state==="PENDING" && review)list.push("APPROVE","SEND_BACK","DECLINE","DELEGATE","ESCALATE");
    if(w.state==="RETURNED" && owner)list.push("RESUBMIT");
    if(owner&&["PENDING","RETURNED","SCHEDULED","BLOCKED"].includes(w.state))list.push("WITHDRAW");
    if(w.state==="APPROVED" && c.manage && !self && w.due_on<=isoDateOnly())list.push("CONFIRM");
    if(w.state==="BLOCKED" && c.manage && !owner && !self)list.push("RECHECK","SEND_BACK");
    if(w.state==="SCHEDULED" && c.manage && !self && !owner && w.due_on<=isoDateOnly())list.push("APPLY");
  }else if(w.kind==="FEEDBACK"){
    if(self && w.state==="ACTIVE")list.push("ACKNOWLEDGE");
  }else if(w.kind==="SUCCESSION"){
    if(c.manage&&w.state==="ACTIVE")list.push("COMPLETE");
  }else if(TEAM.has(w.kind)){
    if(w.state==="ACTIVE" && self)list.push("UPDATE","SUBMIT");
    if(w.state==="SUBMITTED" && manager && !self)list.push("VERIFY","RETURN");
    if(w.state==="ACTIVE" && owner)list.push("WITHDRAW");
  }
  if(["PENDING","RETURNED","ACTIVE","SUBMITTED","APPROVED","BLOCKED","SCHEDULED"].includes(w.state))list.push("COMMENT");
  return list;
}
function projected(c,w,target,reviewer){
  const d=w.details || {}, plan=d.plan;
  const data={...d};
  if(plan){
    const {previousId,managerId,presetId,...summary}=plan;
    data.plan=summary;
  }
  const allowed=actions(c,w,target);
  return {
    id:w.id,kind:w.kind,state:w.state,title:w.title,due:w.due_on,revision:w.revision,
    employee:label(target)||d.employee,skId:target?.sk_id||d.skId,own:w.subject_id===c.id,createdByMe:w.author_id===c.id,
    details:data,reviewer:label(reviewer),history:w.history,actions:allowed,updated:w.updated_at,
    attention:allowed.some(a=>["APPROVE","RESUBMIT","SUBMIT","VERIFY","ACKNOWLEDGE","CONFIRM","RECHECK","APPLY"].includes(a))
  };
}
async function work(c,people){
  const team=[...people.values()].filter(p=>managed(c,p)).map(p=>p.id);
  const scope=c.manage?{}:{or:"(subject_id.eq."+c.id+",author_id.eq."+c.id+(team.length?",and(kind.in.(GOAL,REVIEW,LEARNING,DEVELOPMENT),subject_id.in.("+team.join(",")+"))":"")+")"};
  const query={select:ITEM,company_code:eq(c.company),order:"updated_at.desc,id.asc",...scope};
  // Keep every open request. Bound the closed history separately so it cannot bury an approval.
  const [open,closed]=await Promise.all([
    pages(WORK,{...query,state:"in.(PENDING,RETURNED,ACTIVE,SUBMITTED,SCHEDULED,APPROVED,BLOCKED)"}),
    read(WORK,{...query,state:"in.(COMPLETED,DECLINED,WITHDRAWN,APPLIED)",limit:300})
  ]);
  const items=[...new Map([...open,...closed].map(w=>[w.id,w])).values()]
    .filter(w=>visible(c,w,people.get(w.subject_id))).map(w=>projected(c,w,people.get(w.subject_id),people.get(w.reviewer_id)));
  return {items,historyLimited:closed.length===300};
}
function personView(p,people){
  return {skId:p.sk_id,name:label(p),job:p.job_title,department:p.department,base:p.base_code,manager:people.get(p.manager_agent_user_id)?.sk_id||""};
}
async function credentials(c,people){
  // Do not return files or raw HR payloads. Managers receive renewal dates for their own reports.
  const owners=[...people.values()].filter(p=>c.manage||p.id===c.id||managed(c,p));
  const byKey=new Map(owners.flatMap(p=>[[p.sk_id,p],[p.id,p]]));
  const ids=[...byKey.keys()].filter(k=>UUID.test(k)||/^[A-Z]{2}\d{4}$/.test(k));
  const certificates=[],renewals=[];
  for(let i=0;i<ids.length;i+=80){
    const rows=await pages("employee_certifications",{select:"employee_id,title,certification_type,expiry_date,status",
      employee_id:"in.("+ids.slice(i,i+80).join(",")+")",order:"expiry_date.asc,id.asc"});
    for(const row of rows){
      const person=byKey.get(row.employee_id);
      if(!person)continue;
      const cert={title:row.title||row.certification_type,expiry:row.expiry_date,status:row.status};
      if(person.id===c.id)certificates.push(cert);
      if(c.manage||managed(c,person))renewals.push({employee:label(person),skId:person.sk_id,base:person.base_code,...cert});
    }
  }
  return {certificates,renewals};
}
function rosterAccess(c){
  return c.session.apps?.some(app=>app.id==="myroster")===true &&
    (c.session.accessRole==="SUPER_ADMIN"||!(c.session.isHr||c.session.isSystemAdmin||c.session.isPayrollAdmin));
}
async function workspace(c){
  const [employees,lines]=await Promise.all([
    pages("agent_users",{select:PERSON,active:"eq.true",order:"sk_id.asc,id.asc"}),
    pages("org_employee_assignments",reportingScope())
  ]);
  const effective=new Map();
  for(const a of lines)if(!effective.has(a.agent_user_id))effective.set(a.agent_user_id,a);
  const people=new Map(employees.map(p=>withReportingLine(p,effective.get(p.id)))
    .filter(p=>active(p)&&company(p)===c.company&&p.sk_id).map(p=>[p.id,p]));
  const directory=[...people.values()].map(p=>personView(p,people));
  const team=[...people.values()].filter(p=>managed(c,p)).map(p=>p.sk_id);
  const [queue,certificates,assignments]=await Promise.allSettled([
    work(c,people),
    credentials(c,people),
    pages("org_employee_assignments",{select:"job_code,role_id,base_code,effective_from,effective_to,manager_agent_id,active",agent_user_id:eq(c.id),order:"effective_from.desc,created_at.desc"})
  ]);
  const issues=[];
  if(queue.status==="rejected")issues.push("Workflows could not be loaded. Refresh or contact HR.");
  if(certificates.status==="rejected")issues.push("The certification register is unavailable.");
  if(assignments.status==="rejected")issues.push("Assignment history is unavailable.");
  return {directory,team,manage:c.manage,read:c.read,admin:c.admin,issues,
    enabled:queue.status==="fulfilled",items:queue.value?.items||[],historyLimited:queue.value?.historyLimited===true,
    certificates:certificates.value?.certificates||[],renewals:certificates.value?.renewals||[],
    timeAccess:rosterAccess(c),timeReadOnly:c.session.accessRole==="SUPER_ADMIN",
    assignments:assignments.value||[],today:isoDateOnly()};
}
async function attachment(c,value){
  if(!value)return null;
  if(!c.session.apps?.some(app=>app.id==="docunet-viewer"))invalid();
  const doc=(await getDocuNetViewerBootstrapCore()).documents.find(d=>d.revisionId===value);
  if(!doc)invalid("Choose a published document you can access.");
  return {code:doc.code,revision:doc.revision,revisionId:doc.revisionId};
}
async function create(c,input){
  const kind=text(input.kind,32), title=text(input.title,160), description=text(input.description,1000);
  if(!ALL.includes(kind)||!title||!description)invalid("Enter a title and description.");
  if(!/^[A-Za-z0-9_-]{8,100}$/.test(input.requestId||""))invalid();
  const target=input.skId?await bySkId(c,input.skId):c.actor;
  const self=target.id===c.id;
  if(HR.has(kind)&&!c.manage&&!(kind==="BENEFIT"&&self))invalid();
  if(TEAM.has(kind)&&!self&&!c.manage&&!managed(c,target))invalid();
  if((kind==="FEEDBACK"||kind==="OFFBOARDING"||kind==="ASSIGNMENT"||kind==="COMPENSATION")&&self)invalid("Select another employee.");
  const due=input.due?date(input.due):null;
  if(kind!=="FEEDBACK"&&(!due||due<isoDateOnly()))invalid("Choose today or a future date.");
  const details={employee:label(target),skId:target.sk_id,description};
  if(kind==="ASSIGNMENT"){
    if(input.managerId&&!UUID.test(input.managerId))invalid("Choose a manager from the position list.");
    details.plan=await employeeCentralPlanCore({agentUserId:target.id,roleId:text(input.roleId,80),baseCode:text(input.baseCode,80),managerId:input.managerId,effectiveFrom:due},c.company);
  }
  if(kind==="COMPENSATION"){
    if(!/^[A-Z]{3}$/.test(input.currency)||!/^\d{1,9}(\.\d{1,2})?$/.test(input.amount)||!(Number(input.amount)>0)||
        !["Annual salary","Hourly rate","Bonus","Allowance"].includes(input.type))invalid("Check the proposed amount, currency and pay type.");
    Object.assign(details,{amount:Number(input.amount),currency:input.currency,type:input.type});
  }
  if(kind==="SUCCESSION"){
    const position=(await read("org_job_roles",{select:"role_id,title",role_id:eq(text(input.roleId,80)),active:"eq.true",limit:1}))[0];
    if(!position||!["Ready now","Within 12 months","Longer term"].includes(input.readiness))invalid("Choose a target position and readiness.");
    Object.assign(details,{targetRole:position.title,readiness:input.readiness});
  }
  if(kind==="LEARNING"){
    details.course=text(input.course,100);
    if(!details.course)invalid("Enter a course or certification.");
  }
  if(kind==="BENEFIT")details.type=text(input.type,80)||"Eligibility review";
  if(kind==="REVIEW"){
    details.cycle=text(input.cycle,80);
    if(!details.cycle)invalid("Enter a review cycle.");
  }
  const reference=await attachment(c,input.revisionId);
  const reviewerId=APPROVAL.has(kind)&&input.reviewer?await reviewer(c,input.reviewer,[c.id,target.id]):null;
  const body={company_code:c.company,kind,subject_id:target.id,author_id:c.id,reviewer_id:reviewerId,
    state:APPROVAL.has(kind)?"PENDING":"ACTIVE",title,due_on:due,details,request_key:input.requestId,
    history:[event(c,"CREATED","",{reference,reviewer:reviewerId?text(input.reviewer,20):""})]};
  const saved=(await restRequest({table:WORK,method:"POST",body}))[0];
  if(!saved?.id)invalid("Submission was not confirmed. Refresh My Work before trying again.");
  return {id:saved.id,state:saved.state};
}
async function amend(w,patch,entry){
  if(w.history.length>=500)invalid("This request has reached its history limit. Contact HR.");
  const result=await restRequest({table:WORK,method:"PATCH",
    query:{id:eq(w.id),revision:eq(w.revision),state:eq(w.state)},
    body:{...patch,history:[...w.history,entry],revision:w.revision+1,updated_at:new Date().toISOString()}});
  if(!result?.[0])invalid("The request changed. Refresh My Work and review it again.");
  return result[0];
}
async function revalidate(w){
  const previous=w.details.plan;
  const next=await employeeCentralPlanCore({agentUserId:w.subject_id,roleId:previous.roleId,baseCode:previous.baseCode,
    managerId:previous.managerId,effectiveFrom:w.due_on},w.company_code);
  if(Object.keys(next).some(key=>key==="before"?
    Object.keys(next.before).some(k=>next.before[k]!==previous.before?.[k]):next[key]!==previous[key]))
    invalid("The employee or position changed. Send back this transfer for a new review.");
  return next;
}
async function applyDue(w){
  if(w.state!=="SCHEDULED"||w.kind!=="ASSIGNMENT"||w.due_on>isoDateOnly()||
    !w.reviewer_id||[w.author_id,w.subject_id].includes(w.reviewer_id))invalid();
  for(const id of [w.author_id,w.reviewer_id]){
    const p=await staff(id);
    if(!active(p)||company(p)!==w.company_code)invalid();
    const fresh=await documentStaffProfileCore(p.sk_id);
    if(fresh.profile?.agentUserId!==id||!employeeCentralGrants(fresh).manage)invalid();
  }
  const plan=await revalidate(w);
  const result=await rpcRequest({functionName:"apply_employee_central_assignment",body:{p_id:w.id,p_revision:w.revision,p_plan:plan}});
  if(result?.ok!==true||result.state!=="APPLIED")invalid("Assignment activation was not confirmed. Refresh My Work.");
  return {state:result.state,id:w.id};
}
export async function runEmployeeCentralSchedule(){
  const due=await read(WORK,{select:ITEM,kind:"eq.ASSIGNMENT",state:"eq.SCHEDULED",due_on:"lte."+isoDateOnly(),order:"due_on.asc,id.asc",limit:100});
  const result={applied:0,blocked:0,unconfirmed:0};
  for(const w of due){
    try{await applyDue(w); result.applied++;}
    catch{
      // A competing release may already have succeeded. The version predicate prevents clobbering it.
      try{await amend(w,{state:"BLOCKED"},event(null,"BLOCKED","HR must recheck the assignment, grants and activation result."));result.blocked++;}
      catch{result.unconfirmed++;}
    }
  }
  return result;
}
async function change(c,input){
  if(!UUID.test(input.id))invalid();
  const w=(await read(WORK,{select:ITEM,id:eq(input.id),company_code:eq(c.company),limit:1}))[0];
  if(!w||w.revision!==Number(input.revision))invalid("Refresh My Work. This request may have changed.");
  const target=await staff(w.subject_id);
  const action=text(input.action,30);
  if(!target||company(target)!==c.company||!visible(c,w,target)||!actions(c,w,target).includes(action))invalid();
  if(action==="APPLY")return applyDue(w);
  const note=text(input.note,1000);
  if(["COMMENT","SEND_BACK","DECLINE","RETURN","SUBMIT","VERIFY","ESCALATE","CONFIRM","RESUBMIT"].includes(action)&&!note)
    invalid("Enter a comment or evidence reference.");
  const patch={}, extra={};
  if(input.revisionId)extra.reference=await attachment(c,input.revisionId);
  if(["APPROVE","RECHECK"].includes(action)){
    if(!active(target))invalid();
    if(w.kind==="ASSIGNMENT"){
      if(action==="APPROVE"&&w.due_on<isoDateOnly())invalid("The proposed effective date has passed. Withdraw and submit a new date.");
      await revalidate(w);
    }
    patch.reviewer_id=c.id;
    patch.state=w.kind==="ASSIGNMENT"?"SCHEDULED":"APPROVED";
  }else if(action==="DELEGATE"){
    patch.reviewer_id=await reviewer(c,input.reviewer,[w.author_id,w.subject_id,c.id]);
    extra.reviewer=text(input.reviewer,20);
  }else if(action==="ESCALATE"){
    patch.reviewer_id=null;
    patch.details={...w.details,escalated:true};
  }else if(action==="RESUBMIT"){
    patch.details={...w.details,description:note};
    patch.state="PENDING";
  }else if(action==="UPDATE"){
    const progress=Number(input.progress);
    if(input.progress==null || String(input.progress).trim()==="" || !Number.isInteger(progress)||progress<0||progress>100)invalid("Enter a percentage from 0 to 100.");
    patch.details={...w.details,progress};extra.progress=progress;
  }else if(action==="CONFIRM"){
    if(w.due_on>isoDateOnly())invalid("Wait until the effective date to confirm fulfillment.");
    if(w.kind==="OFFBOARDING"&&target.active)invalid("Complete the employee archive in Employee Central first.");
    patch.state="COMPLETED";
  }else{
    patch.state=({SEND_BACK:"RETURNED",DECLINE:"DECLINED",WITHDRAW:"WITHDRAWN",SUBMIT:"SUBMITTED",VERIFY:"COMPLETED",
      RETURN:"ACTIVE",ACKNOWLEDGE:"COMPLETED",COMPLETE:"COMPLETED",COMMENT:w.state})[action];
    if(!patch.state)invalid();
  }
  const saved=await amend(w,patch,event(c,action,note,extra));
  return {id:saved.id,state:saved.state};
}
export async function employeeCentralCore(input={}){
  const op=text(input.op,24);
  const c=await context(["CREATE","CHANGE","TIME_OFF"].includes(op));
  if(op==="WORKSPACE")return {ok:true,...await workspace(c)};
  if(op==="CREATE")return {ok:true,...await create(c,input)};
  if(op==="CHANGE")return {ok:true,...await change(c,input)};
  if(op==="DOCUMENTS"){
    if(!c.session.apps?.some(a=>a.id==="docunet-viewer"))invalid();
    const {documents}=await getDocuNetViewerBootstrapCore();
    return {ok:true,documents:documents.map(({code,revisionId,title,revision,requiresAcknowledgement,acknowledgedAt})=>
      ({code,revisionId,title,revision,requiresAcknowledgement,acknowledgedAt}))};
  }
  if(op==="TIME"||op==="TIME_OFF"){
    if(!rosterAccess(c))invalid();
    if(op==="TIME_OFF"){
      if(c.session.accessRole==="SUPER_ADMIN")invalid();
      date(input.startDate);date(input.endDate);
      const saved=await requestTimeOffCore({requestId:input.requestId,startDate:input.startDate,endDate:input.endDate,notes:text(input.notes,400)});
      if(!saved?.ok||!saved.recordId)invalid("MyRoster did not confirm this request. Refresh before retrying.");
      return saved;
    }
    const {requests,timeOffBalances,hoursLast30Days,readOnly}=await getMyRosterBootstrapCore();
    return {ok:true,requests,timeOffBalances,hoursLast30Days,readOnly};
  }
  invalid();
}
