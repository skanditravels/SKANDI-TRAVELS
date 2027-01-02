// Server-only. The applicant portal owns messages. A private Wix trigger sends a
// generic prompt to sign in. No notes, document URLs, links with tokens or scores.
import { customTrigger } from "@wix/automations";
import { auth } from "@wix/essentials";
import { secrets } from "wix-secrets-backend.v2";
import { checkRecruitingEmail } from "backend/SKANDI_CORE/automationEmailEvents";
import { restRequest, rpcAvailability, storageIsPrivate } from "backend/SKANDI_CORE/supabaseServer";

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
const identityTables={
  career_candidate_profiles:"id,email,email_verified_at,first_name,last_name,phone,preferred_base",
  career_applicant_accounts:"id,applicant_id,email,candidate_profile_id,submission_key",
  career_applicant_access_codes:"id,member_id,entity_id,active,status,payload",
  career_applicant_sessions:"id,member_id,entity_id,active,status,payload",
  career_mailbox_messages:"id,message_key,candidate_id,direction,subject,body,payload"
};
const accessRpc="consume_career_applicant_code";
const routines=[accessRpc,"issue_career_offer","record_career_document_decision","apply_employee_central_assignment"];
async function checkTables(tables){
  return Object.fromEntries(await Promise.all(Object.entries(tables).map(async ([table,select])=>{
    try {
      await restRequest({table,method:"HEAD",prefer:"",query:{select,limit:0}});
      return [table,"READABLE"];
    } catch {return [table,"CHECK"];}
  })));
}
async function checkRoutines(names){
  let listed;
  try {listed=await rpcAvailability(names);} catch { /* Discovery can be disabled independently. */ }
  return Object.fromEntries(names.map(key=>[key,listed?.[key]===true?"LISTED":listed?.[key]===false?"CHECK":"UNVERIFIED"]));
}

// Bounded shared preflight per supported language. No identities, tokens,
// secrets or recipient-level outcomes enter the cache. Delivery still checks
// the live route independently, even on a cache hit.
const preflights=new Map();
export async function applicantAccessAvailable(language="en",{issuing=false}={}){
  const code=String(language??"").trim().toLowerCase();
  const locale=["","en","en-us"].includes(code)?"en":["sv","se","sv-se"].includes(code)?"sv":"";
  if(!locale)return false;
  const last=preflights.get(locale);
  if(last?.expires>Date.now()&&(!issuing||last.pending||last.blocked))return last.result;
  const result=(async()=>{
    if(await checkRecruitingEmail("RECRUITING_ACCESS",locale)!=="VERIFIED")return false;
    const checks=await checkTables(identityTables);
    if(Object.values(checks).includes("CHECK"))return false;
    // A disabled OpenAPI catalogue is inconclusive, not proof of a missing function.
    return (await checkRoutines([accessRpc]))[accessRpc]!=="CHECK";
  })().catch(()=>false);
  const entry={result,expires:Date.now()+30000,pending:true};
  preflights.set(locale,entry);
  result.then(ready=>{
    entry.pending=false;
    entry.blocked=!ready;
    if(!ready)entry.expires=Date.now()+10000;
  });
  return result;
}
async function settingStatus(key){
  const raw=await value("SKANDI_"+key);
  if(!raw)return "NOT_CONFIGURED";
  if(key.endsWith("TRIGGER_ID"))return uuid.test(raw)?"PRESENT":"CHECK";
  try {
    const roles=JSON.parse(raw);
    if(uuid.test(roles.SKANDI_STAFF)&&Object.values(roles).some(id=>typeof id==="string"&&uuid.test(id)&&id.toLowerCase()!==roles.SKANDI_STAFF.toLowerCase()))return "PRESENT";
  } catch { /* No values or parse errors go into the snapshot. */ }
  return "CHECK";
}
export async function recruitingReadiness(){
  const settings=["HR_HIRE_AUTOMATION_TRIGGER_ID","WIX_STAFF_ROLE_IDS","HR_RECRUITING_NOTICE_TRIGGER_ID"];
  const emails=[["RECRUITING_ACCESS","en"],["RECRUITING_ACCESS","sv"],
    ["RECRUITING_APPLICATION_RECEIVED","en"],["RECRUITING_APPLICATION_RECEIVED","sv"],["HIRING_APPLICATION","en"]];
  const [tables,rpcs,bucket,profiles,config]=await Promise.all([
    checkTables({...identityTables,employee_central_work:"id"}),
    checkRoutines(routines),
    storageIsPrivate("skandi-private-assets").then(ok=>ok?"PRIVATE":"CHECK",()=>"UNVERIFIED"),
    Promise.all(emails.map(async ([key,lang])=>["EMAIL_"+key+"_"+lang.toUpperCase(),await checkRecruitingEmail(key,lang)])),
    Promise.all(settings.map(async key=>[key,await settingStatus(key)]))
  ]);
  preflights.clear();
  return {...tables,...rpcs,private_assets:bucket,...Object.fromEntries(profiles),...Object.fromEntries(config)};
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
