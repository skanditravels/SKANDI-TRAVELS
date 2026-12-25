// Deliberately shared, approved wording. Never enumerate or copy another
// author's private text. An inserted section is a snapshot in the normal editor.
import { restRequest } from "backend/SKANDI_CORE/supabaseServer";
import { normalizeRichHtml, richPlainText } from "backend/SKANDI_CORE/documentRich";
import { missingTerms } from "backend/SKANDI_CORE/documentTranslations";

const table="document_templates",source="SKANDI_CONTENT_V1";
const scope={active:"eq.false",status:"eq.PUBLISHED","payload->>source":"eq."+source};
const categories=["Booking conditions","Cancellation terms","Privacy notices","Emergency contacts",
  "Company registration","Signature declarations","Baggage regulations","Unaccompanied Minor declarations","Other"];
const languages=["en","sv","no","da","fi"];
const validId=id=>typeof id==="string"&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id);
const ensure=(value,code="CREATOR_SHARED_INVALID")=>{if(!value)throw Error(code);};
const pageSize=100;
const mayEdit=(r,actor)=>actor.admin||(r.member_id===actor.skId&&actor.manage);

function normalize(input){
  const {category,language,copies}=input;
  ensure(categories.includes(category)&&languages.includes(language)&&copies?.[language]&&
    !Array.isArray(copies)&&JSON.stringify(copies).length<=120000);
  const clean={};
  for(const [code,c] of Object.entries(copies)){
    ensure(languages.includes(code)&&typeof c?.title==="string"&&typeof c.bodyHtml==="string");
    const title=c.title.trim(),bodyHtml=normalizeRichHtml(c.bodyHtml);
    // Links within a document have no portable target. Images and booking
    // values belong to the host document, never the shared text library.
    ensure(title&&title.length<=200&&bodyHtml.length<=50000&&richPlainText(bodyHtml).trim()&&
      !/<img\b|href="#/i.test(bodyHtml)&&!/[\u0000-\u001f]/.test(title));
    clean[code]={title,bodyHtml};
  }
  for(const c of Object.values(clean)){
    ensure(!missingTerms(clean[language].title,c.title).length&&
      !missingTerms(clean[language].bodyHtml,c.bodyHtml).length,"DOCUMENT_PROTECTED_TERMS");
  }
  return {category,language,copies:clean};
}
async function read(id){
  ensure(validId(id));
  const rows=await restRequest({table,query:{...scope,id:"eq."+id,select:"id,status,member_id,title,updated_at,active,payload",limit:2}});
  const row=rows?.[0];
  ensure(rows?.length===1&&row.id===id&&row.active===false&&row.status==="PUBLISHED"&&row.payload?.source===source,
    "CREATOR_SHARED_UNAVAILABLE");
  return row;
}
function detail(r,actor){
  const {revision,category,language,copies}=r.payload;
  return {id:r.id,updatedAt:r.updated_at,revision,category,language,copies,canEdit:mayEdit(r,actor)};
}
function offsetOf(input){
  const offset=input.offset??0;
  ensure(Number.isSafeInteger(offset)&&offset>=0&&offset%pageSize===0);
  return offset;
}
async function catalog(input,actor){
  const offset=offsetOf(input);
  const list=await restRequest({table,query:{...scope,order:"title.asc,id.asc",offset,limit:pageSize+1,
    select:"id,member_id,title,updated_at,category:payload->>category,language:payload->>language,revision:payload->revision,languages:payload->languages"}});
  ensure(Array.isArray(list),"CREATOR_SHARED_UNAVAILABLE");
  return {categories,canCreate:actor.manage,more:list.length>pageSize,items:list.slice(0,pageSize).map(r=>({
    id:r.id,title:r.title,category:r.category,language:r.language,languages:r.languages,
    revision:r.revision,updatedAt:r.updated_at,canEdit:mayEdit(r,actor)
  }))};
}

// This index is private authoring metadata. Only the selected text enters a
// released layout. Multiple copies keep the oldest linked revision visible.
export function contentIndex(links){
  const versions={};
  for(const link of links){
    ensure(validId(link?.id)&&Number.isSafeInteger(link.revision)&&link.revision>0);
    versions[link.id]=Math.min(versions[link.id]??link.revision,link.revision);
  }
  return {sharedIds:Object.keys(versions),sharedVersions:versions};
}
// A saved link may keep referring to an earlier approved snapshot. A new
// link must name the version actually on offer, even on a direct web call.
export async function verifyContentLinks(links,previous=[]){
  const known=new Set(previous.map(r=>r.id+":"+r.revision));
  const fresh=links.filter(r=>!known.has(r.id+":"+r.revision));
  const ids=[...new Set(fresh.map(r=>r.id))];
  for(let start=0;start<ids.length;start+=60){
    const batch=ids.slice(start,start+60);
    const rows=await restRequest({table,query:{...scope,id:"in.("+batch.join(",")+")",
      select:"id,revision:payload->revision",limit:batch.length}});
    const matches=new Map(rows.map(row=>[row.id,row.revision]));
    for(const link of fresh)if(batch.includes(link.id))
      ensure(matches.get(link.id)===link.revision,"CREATOR_SHARED_CHANGED");
  }
}
export function retainContentLinks(design,raw){
  design.sections.forEach((s,i)=>{
    const link=raw.sections[i].shared;
    if(link!=null){
      ensure(!s.repeat);
      s.shared={id:link.id,revision:link.revision};
    }
  });
  contentIndex(design.sections.map(s=>s.shared).filter(Boolean));
}
export function policyContentLinks(root,raw,ids){
  if(!raw?.length)return;
  ensure(Array.isArray(raw)&&raw.length<=ids.length&&new Set(raw.map(v=>v.sectionId)).size===raw.length);
  root.shared=raw.map(({sectionId,id,revision})=>{
    ensure(ids.includes(sectionId));
    return {sectionId,id,revision};
  });
  Object.assign(root,contentIndex(root.shared));
}

async function usage(row,input,actor){
  const offset=offsetOf(input),contains='cs.["'+row.id+'"]';
  const query={order:"updated_at.desc,id.asc",offset,limit:pageSize+1};
  const [designs,policies,replacements]=await Promise.all([
    restRequest({table,query:{...query,active:"eq.false","payload->>source":"eq.SKANDI_CREATOR_V1","payload->sharedIds":contains,
      select:"id,title,entity_id,status,member_id,kind:payload->design->>kind,versions:payload->sharedVersions,state:payload->flow->>state"}}),
    restRequest({table:"legal_policies",query:{...query,order:"updated_at.desc,policy_id.asc",deleted_at:"is.null",
      "sections->0->editions->sharedIds":contains,select:"policy_id,document_id,title,status,scope,versions:sections->0->editions->sharedVersions"}}),
    restRequest({table,query:{...query,active:"eq.false",status:"eq.DRAFT","payload->>source":"eq.SKANDI_POLICY_REVISION_V1",
      "payload->card->>review_state":"neq.ARCHIVED","payload->sharedIds":contains,select:"id,title,entity_id,versions:payload->sharedVersions,card:payload->card"}})
  ]);
  ensure(Array.isArray(designs)&&Array.isArray(policies)&&Array.isArray(replacements),"CREATOR_SHARED_UNAVAILABLE");
  const documents=[];
  let restricted=0;
  for(const r of designs.slice(0,pageSize)){
    if(r.member_id!==actor.skId||!(["MANUAL","HANDBOOK","SOP","BLANK"].includes(r.kind)?actor.manual:actor.template)){
      restricted++;continue;
    }
    documents.push({id:r.id,title:r.title,code:r.entity_id,kind:r.kind,revision:r.versions?.[row.id],status:r.state||r.status});
  }
  for(const r of policies.slice(0,pageSize))documents.push({id:r.policy_id,code:r.document_id,title:r.title,
    kind:"POLICY",scope:r.scope,status:r.status,revision:r.versions?.[row.id]});
  for(const r of replacements.slice(0,pageSize))documents.push({id:"DCR-"+r.id,code:r.entity_id,title:r.title,
    kind:"POLICY",scope:r.card.scope,status:r.card.status,revision:r.versions?.[row.id]});
  return {documents,restricted,more:Math.max(designs.length,policies.length,replacements.length)>pageSize};
}

export async function sharedContent(action,input,session,skId,caps){
  const actor={skId,...caps,admin:session.isSystemAdmin===true,manage:caps.manual||caps.template};
  if(action==="SHARED_LIST")return catalog(input,actor);
  if(action==="SHARED_GET"||action==="SHARED_USAGE"){
    const row=await read(input.id);
    if(action==="SHARED_USAGE")return usage(row,input,actor);
    return {item:detail(row,actor)};
  }
  ensure(action==="SHARED_APPROVE"&&actor.manage&&input.confirmed===true,"CREATOR_ACCESS");
  const old=input.id?await read(input.id):null;
  if(old){
    ensure(mayEdit(old,actor),"CREATOR_ACCESS");
    ensure(old.updated_at===input.updatedAt,"DOCUMENT_CHANGED_RELOAD");
  }
  const clean=normalize(input);
  const revision=(old?.payload.revision||0)+1;
  const updated_at=new Date(Math.max(Date.now(),old?Date.parse(old.updated_at)+1:0)).toISOString();
  const body={title:clean.copies[clean.language].title,active:false,status:"PUBLISHED",member_id:old?.member_id||skId,
    updated_at,payload:{source,...clean,languages:Object.keys(clean.copies),revision,approvedBy:skId,approvedAt:updated_at}};
  const rows=await restRequest({table,method:old?"PATCH":"POST",prefer:"return=representation",body,
    query:old?{...scope,id:"eq."+old.id,member_id:"eq."+old.member_id,updated_at:"eq."+old.updated_at}:{}});
  const saved=rows?.[0];
  ensure(rows?.length===1&&validId(saved.id)&&(!old||saved.id===old.id)&&saved.member_id===body.member_id&&
    saved.active===false&&saved.status==="PUBLISHED"&&saved.payload?.source===source&&saved.payload.revision===revision,
    "DOCUMENT_CHANGED_RELOAD");
  return {item:detail(saved,actor)};
}
