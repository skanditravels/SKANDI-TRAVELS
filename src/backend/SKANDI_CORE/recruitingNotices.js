// Server-only. The applicant portal owns messages. A private Wix trigger sends a
// generic prompt to sign in. No notes, document URLs, links with tokens or scores.
import { customTrigger } from "@wix/automations";
import { auth } from "@wix/essentials";
import { secrets } from "wix-secrets-backend.v2";
import { restRequest } from "backend/SKANDI_CORE/supabaseServer";

const run=auth.elevate(customTrigger.runTrigger);
const get=auth.elevate(secrets.getSecretValue);
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const kinds={
  INTERVIEW:["Interview invitation","Please review the time and respond in Applications."],
  CANCELLED:["Interview cancelled","The earlier interview is cancelled. Ignore its calendar entry."],
  REMINDER:["Interview reminder","Your interview is coming up. Check Applications for the latest time."],
  REJECTED:["Application update","Thank you for applying. We will not be moving forward with this application."],
  OFFER:["Offer ready for review","Please review your employment offer under Documents."],
  DEADLINE:["Offer deadline approaching","Please review your pending offer under Documents."]
};
const textsSv={
  INTERVIEW:["Intervjuinbjudan","Se tiden och svara under Ansökningar."],
  CANCELLED:["Intervjun är inställd","Ta bort den tidigare tiden från kalendern."],
  REMINDER:["Påminnelse om intervju","Se aktuell tid för din intervju under Ansökningar."],
  REJECTED:["Besked om din ansökan","Tack för din ansökan. Vi har valt att gå vidare med andra kandidater."],
  OFFER:["Anställningserbjudande","Läs ditt anställningserbjudande under Dokument."],
  DEADLINE:["Påminnelse om erbjudande","Se ditt erbjudande under Dokument innan svarstiden går ut."]
};
async function value(key){
  try {const r=await get(key);return String(typeof r==="string"?r:r?.value||r?.secretValue||r?.secret?.value||"").trim();}
  catch {return "";}
}
export async function recruitingReadiness(){
  const keys=["EMAIL_RECRUITING_ACCESS","EMAIL_RECRUITING_APPLICATION_RECEIVED","EMAIL_HIRING_APPLICATION","HR_HIRE_AUTOMATION_TRIGGER_ID","WIX_STAFF_ROLE_IDS","HR_RECRUITING_NOTICE_TRIGGER_ID"];
  const checks=await Promise.all(keys.map(async key=>{
    const raw=await value("SKANDI_"+key);
    let valid=false;
    try {
      if(key.endsWith("TRIGGER_ID"))valid=uuid.test(raw);
      else if(key==="WIX_STAFF_ROLE_IDS"){
        const roles=JSON.parse(raw);
        valid=uuid.test(roles.SKANDI_STAFF)&&Object.values(roles).some(id=>id!==roles.SKANDI_STAFF&&uuid.test(id));
      }else valid=JSON.parse(raw)?.ready===true;
    } catch {valid=false;}
    return [key,valid?"PRESENT":"CHECK"];
  }));
  for(const [table,select] of [["career_candidate_profiles","id"],["career_applicant_accounts","candidate_profile_id,submission_key"],["employee_central_work","id"]]){
    try {await restRequest({table,method:"GET",query:{select,limit:1}});checks.push([table,"READABLE"]);}
    catch {checks.push([table,"CHECK"]);}
  }
  return Object.fromEntries(checks);
}
export async function recruitingNotice(candidate,kind,key){
  if(!candidate?.id||!kinds[kind]||!key)return "unavailable";
  const lang=/^sv/i.test(candidate.payload?.applicationLanguage||"")?"sv":"en";
  const [subject,body]=(lang==="sv"?textsSv:kinds)[kind];
  const eventId="HR-"+kind+"-"+key;
  const now=new Date().toISOString();
  const triggerId=await value("SKANDI_HR_RECRUITING_NOTICE_TRIGGER_ID");
  const state=uuid.test(triggerId)&&candidate.candidate_profile_id?"dispatching":"portal_only";
  const payload={portalVisible:true,type:kind,notice:true,delivery:state};
  try{
    const rows=await restRequest({table:"career_mailbox_messages",method:"POST",query:{on_conflict:"message_key"},prefer:"resolution=ignore-duplicates,return=representation",
      body:{message_key:eventId,candidate_id:candidate.id,direction:"OUTBOUND",subject,body,received_at:now,payload}});
    if(!rows?.length)return "already_recorded";
    if(state!=="dispatching")return candidate.candidate_profile_id?state:"unverified";
    let delivery="unconfirmed";
    try{
      await run({triggerId,payload:{eventId,eventType:kind,language:lang,candidateEmail:candidate.email,subject,body}});
      delivery="accepted";
    }catch{/* Do not automatically replay a potentially accepted event. */}
    await restRequest({table:"career_mailbox_messages",method:"PATCH",query:{id:"eq."+rows[0].id},body:{payload:{...payload,delivery},updated_at:new Date().toISOString()}});
    return delivery;
  }catch{return "unconfirmed";}
}
export async function runRecruitingSchedule(){
  const now=Date.now(),iso=t=>new Date(t).toISOString(),day=86400000;
  const scan=async(table,query,visit)=>{
    for(let offset=0;;offset+=100){
      const rows=await restRequest({method:"GET",table,query:{...query,order:"id.asc",offset,limit:100}});
      for(const row of rows)await visit(row);
      if(rows.length<100)break;
    }
  };
  const accounts="career_applicant_accounts";
  await scan("career_interviews",{select:"id,candidate_id,scheduled_at,payload",status:"eq.SCHEDULED",scheduled_at:"gt."+iso(now),and:`(scheduled_at.lte.${iso(now+day)})`},async interview=>{
    if(!uuid.test(interview.candidate_id)||!interview.payload?.invitation||interview.payload?.response?.status==="RESCHEDULE")return;
    const [candidate]=await restRequest({table:accounts,method:"GET",query:{id:"eq."+interview.candidate_id,limit:1}});
    if(candidate&&!/^(rejected|withdrawn|hired)$/i.test(candidate.status))await recruitingNotice(candidate,"REMINDER",interview.id+"-"+Date.parse(interview.scheduled_at));
  });
  await scan(accounts,{select:"id,email,candidate_profile_id,status,payload",status:"ilike.offer"},async candidate=>{
    const offer=candidate.payload?.recruitingOffer;
    if(!offer?.packetId||!offer.acceptanceDeadline)return;
    const left=Date.parse(offer.acceptanceDeadline+"T23:59:59Z")-now;
    if(!(left>0&&left<=2*day))return;
    const [packet]=await restRequest({table:"career_document_packets",method:"GET",query:{packet_id:"eq."+offer.packetId,candidate_id:"eq."+candidate.id,limit:1}});
    if(["CREATED","SENT"].includes(packet?.status))await recruitingNotice(candidate,"DEADLINE",offer.packetId);
  });
}
