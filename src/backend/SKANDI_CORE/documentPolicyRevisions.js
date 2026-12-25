// Policy replacements are separate from legal_policies until release. They
// share the policy register's staff grant, never the public read path. The
// database assigns each draft its own UUID. A prefixed key routes editor calls.
import { restRequest } from "backend/SKANDI_CORE/supabaseServer";

const table="document_templates",source="SKANDI_POLICY_REVISION_V1";
const scope={active:"eq.false","payload->>source":"eq."+source};
const key=id=>"DCR-"+id;
const columns="id,member_id,updated_at,active,status,payload";
const check=ok=>{if(!ok)throw Error("POLICY_CHANGED_RELOAD");};
export const replacementKey=id=>/^DCR-[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id);
function unpack(record){
  const data=record?.payload;
  check(record?.active===false&&replacementKey(key(record.id))&&data?.source===source&&
    data.base.id===data.policy.policy_id&&data.policy.active===false&&record.updated_at);
  return {...data.policy,updated_at:record.updated_at,
    replacement:{...data.base,...(data.prior?{prior:data.prior}:{}),key:key(record.id),owner:record.member_id,lock:record.status}};
}
export async function readReplacement(id,expected){
  check(replacementKey(id));
  const records=await restRequest({table,query:{...scope,id:"eq."+id.slice(4),select:columns,limit:1}});
  check(records?.length===1&&key(records[0].id)===id&&["DRAFT","PROCESSING"].includes(records[0].status)&&
    records[0].payload?.card?.review_state!=="ARCHIVED");
  const row=unpack(records[0]);
  if(expected!==undefined)check(row.updated_at===expected);
  return row;
}
export async function listReplacements(){
  // Registry cards exclude text, images, comments and review evidence.
  const records=await restRequest({table,query:{...scope,status:"in.(DRAFT,PROCESSING)","payload->card->>review_state":"neq.ARCHIVED",
    select:"id,updated_at,status,card:payload->card",order:"updated_at.desc,id.asc",limit:500}});
  check(Array.isArray(records));
  return records.map(r=>({...r.card,policy_id:key(r.id),updated_at:r.updated_at,
    ...(r.status==="PROCESSING"?{review_state:"PROCESSING"}:{})}));
}
export async function dueReplacements(day){
  const records=await restRequest({table,query:{...scope,status:"eq.DRAFT",select:columns,
    "payload->card->>review_state":"eq.SCHEDULED","payload->card->>run_at":"lte."+day,
    order:"updated_at.asc,id.asc",limit:20}});
  return records.map(unpack);
}
export async function writeReplacement(row,previous,status="DRAFT",prior=null){
  const {replacement:link,...policy}=row;
  const {id,stamp,version}=link;
  const root=policy.sections[0].editions;
  const flow=root.flow;
  const card={policy_id:id,document_id:policy.document_id,version:policy.version,scope:policy.scope,title:policy.title,
    category:policy.category,status:policy.status,brand:policy.brand,owner:policy.owner,original_language:root.language,
    edition_index:Object.fromEntries(Object.keys(root.translations).map(code=>[code,{}])),
    effective_date:policy.effective_date,review_state:flow.state,reviewer:flow.reviewer,run_at:flow.runAt,
    reminded_on:flow.remindedOn,due:flow.due,base_version:version,last_action:flow.events?.at(-1)?.action};
  const body={active:false,status,member_id:link.owner,entity_id:policy.document_id,title:policy.title,
    updated_at:new Date(Math.max(Date.now(),previous?Date.parse(previous.updated_at)+1:0)).toISOString(),
    payload:{source,base:{id,stamp,version},...(prior?{prior}:{}),policy,card,sharedIds:root.sharedIds||[],sharedVersions:root.sharedVersions||{}}};
  const query=previous?{...scope,id:"eq."+link.key.slice(4),member_id:"eq."+link.owner,
    status:"eq."+previous.replacement.lock,updated_at:"eq."+previous.updated_at}:{};
  const records=await restRequest({table,method:previous?"PATCH":"POST",query,body,prefer:"return=representation"});
  check(records?.length===1&&records[0].status===status&&records[0].member_id===link.owner&&
    (!previous||key(records[0].id)===link.key));
  return unpack(records[0]);
}
