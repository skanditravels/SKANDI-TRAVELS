// Shared by the public catalogue, application validation and Recruiting.
// Never expose the internal requisition, reviewer, interview notes or budget to Careers.
import { SkandiError } from "backend/SKANDI_CORE/platformErrors";
const clean = (v,n=180) => String(v??"").trim().slice(0,n);
const must = (test,message) => {
  if (!test) throw new SkandiError("RECRUITING_REVIEW_REQUIRED",message,{publicMessage:message});
};
const instant = v => {
  if (!v) return "";
  must(/(Z|[+-]\d\d:\d\d)$/.test(v)&&Number.isFinite(Date.parse(v)),"Use a valid time with an explicit time zone.");
  return new Date(v).toISOString();
};
const end = v => /^\d{4}-\d\d-\d\d$/.test(v) ? Date.parse(v+"T23:59:59.999Z") : Date.parse(v);
export function vacancyStatus(row,now=Date.now()){
  const p=row.payload||{},state=String(p.status||(row.active?"PUBLISHED":"DRAFT")).toUpperCase();
  if(!row.active||state!=="PUBLISHED")return state==="PUBLISHED"?"HIDDEN":state;
  const until=p.deadline||p.applicationDeadline;
  if(until&&!(end(until)>=now))return "CLOSED";
  if(p.publishAt&&!(Date.parse(p.publishAt)<=now))return "SCHEDULED";
  return "PUBLISHED";
}
export function vacancyChange({previous,input,actor,hr,action,now,positionId}){
  const old=previous?.payload||{}, req=old.requisition||{};
  must(actor,"A verified reviewer is required.");
  if(previous)must(input.revision===previous.updated_at,"This vacancy changed. Refresh and review the current version.");
  const update={updated_at:now};
  if(action==="CLOSE"){
    must(previous,"Choose a saved vacancy.");
    return {...update,active:false,payload:{...old,status:"CLOSED"}};
  }
  if(action==="RETURN"){
    must(hr&&previous&&old.status==="REVIEW","Only HR can return a pending requisition.");
    must(clean(input.reason),"Explain which terms need updating.");
    return {...update,active:false,payload:{...old,status:"DRAFT",review:{reason:clean(input.reason,750),by:actor,at:now}}};
  }
  if(action==="PUBLISH"){
    must(hr&&previous&&old.status==="REVIEW"&&req.requestedBy,"Submit the saved requisition for HR approval first.");
    must(req.requestedBy!==actor,"A different HR manager must approve this request.");
    must(end(old.deadline)>=Date.parse(now),"The closing date has passed.");
    return {...update,active:true,payload:{...old,status:"PUBLISHED",review:{approvedBy:actor,at:now}}};
  }
  must(["SAVE","SUBMIT"].includes(action),"Choose a valid requisition action.");
  must(!previous?.active,"Close this vacancy before changing its approved terms.");
  const body={...update,position_id:positionId,title:clean(input.title),department:clean(input.department),
    location:clean(input.location),employment_type:clean(input.employmentType,80),salary_range:clean(input.salaryRange,120),
    description:clean(input.description,5000),active:false};
  must(body.title,"Enter a job title.");
  const headcount=Number(input.headcount||1), deadline=clean(input.deadline,10),publishAt=instant(input.publishAt);
  must(Number.isInteger(headcount)&&headcount>0&&headcount<=10000,"Enter a positive whole number of openings.");
  if(deadline)must(Number.isFinite(end(deadline))&&new Date(end(deadline)).toISOString().slice(0,10)===deadline&&
    (!publishAt||end(deadline)>Date.parse(publishAt)),"Check the opening and closing dates.");
  const q={headcount,base:clean(input.base,32).toUpperCase(),role:clean(input.role,80),manager:clean(input.manager,80),
    budget:clean(input.budget),terms:clean(input.terms,1000),checks:["SRA","DGR","UNIFORM","DRIVING","TRAINING"].filter(k=>input[k]==="on"),
    requestedBy:action==="SUBMIT"?actor:"",requestedAt:action==="SUBMIT"?now:""};
  const translations={};
  for(const lang of ["sv","no","da","fi"]){
    const title=clean(input[lang+"Title"]),description=clean(input[lang+"Description"],5000);
    must(!!title===!!description,"Complete both title and description for "+lang.toUpperCase()+".");
    if(title)translations[lang]={title,description};
  }
  if(action==="SUBMIT")must(body.department&&body.location&&body.description&&body.employment_type&&body.salary_range&&q.base&&q.role&&q.manager&&q.budget&&q.terms&&deadline&&end(deadline)>=Date.parse(now),
    "Complete the vacancy, base, role, manager, budget, pay range, employment terms and closing date.");
  return {...body,payload:{...old,category:body.department,location:body.location,contractType:body.employment_type,
    summary:body.description.slice(0,350),requisition:q,translations,publishAt,deadline,review:null,
    status:action==="SUBMIT"?"REVIEW":"DRAFT"}};
}
export function interviewChange(input,old,actor,now){
  const p=old?.payload||{}, status=clean(input.status||"SCHEDULED").toUpperCase();
  must(["SCHEDULED","COMPLETED","CANCELLED"].includes(status),"Select an interview status.");
  if(old)must(old.updated_at===input.revision&&old.candidate_id===input.candidateId,"This interview changed. Refresh and reopen it.");
  const scheduled=instant(input.scheduledAt),duration=Number(input.duration||45);
  must(scheduled&&Number.isInteger(duration)&&duration>=10&&duration<=480,"Enter a start time and a duration of 10 to 480 minutes.");
  const panel=clean(input.panel,500),place=clean(input.place,500),notes=clean(input.notes,4000);
  must(panel&&place,"Enter panel members and a meeting location.");
  const scorecard={};
  for(const k of ["experience","communication","roleFit"]){
    const score=Number(input[k]);
    if(input[k]||status==="COMPLETED"){
      must(Number.isInteger(score)&&score>=1&&score<=5,"Score each criterion from 1 to 5.");
      scorecard[k]=score;
    }
  }
  if(status==="COMPLETED")must(notes,"Record the interview assessment.");
  const changed=!old||Date.parse(old.scheduled_at)!==Date.parse(scheduled)||p.duration!==duration||p.place!==place||old.status!=="SCHEDULED";
  if(changed&&status==="SCHEDULED")must(Date.parse(scheduled)>Date.parse(now),"Schedule an upcoming time.");
  return {candidate_id:input.candidateId,interview_type:clean(input.interviewType,80)||"Interview",
    owner_agent_user_id:actor,scheduled_at:scheduled,status,updated_at:now,payload:{...p,notes,panel,place,duration,scorecard,
      timeZone:clean(input.timeZone,80)||"UTC",response:changed?null:p.response,
      invitation:changed?now:p.invitation,decision:clean(input.decision,60)}};
}
export function planGates(q,role,country){
  const labels=v=>(Array.isArray(v)?v:[]).map(x=>clean(typeof x==="string"?x:x?.label||x?.name||x?.code)).filter(Boolean).join(", ");
  const rows=[["PAYROLL","Payroll","Confirm payroll handover and start date"],["EQUIPMENT","IT","Confirm equipment, credentials and access requests"],["DAY_ONE","Manager","Confirm induction, first shift and reporting instructions"]];
  if(q?.base){
    rows.push(["BASE","Local HR",clean([q.base,q.country,q.region,labels(country?.compliance_checks)||"Review local employment checks"].filter(Boolean).join(" · "),180)]);
    const docs=labels(role?.required_documents);
    if(docs)rows.push(["ROLE_DOCS","HR",clean("Verify required documents · "+docs)]);
    const checks={SRA:["Security","Verify site clearance"],DGR:["Training","Verify applicable DGR qualification"],UNIFORM:["Uniform Center","Arrange uniform issue"],DRIVING:["Operations","Verify driving qualifications"],TRAINING:["Training","Confirm role training and induction"]};
    for(const key of Object.keys(checks))if(q.checks?.includes(key))rows.push([key,...checks[key]]);
  }
  return rows;
}
