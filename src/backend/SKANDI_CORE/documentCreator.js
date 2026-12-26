import { contentIndex, retainContentLinks, sharedContent, verifyContentLinks } from "backend/SKANDI_CORE/documentContent";
import { bookingTables, tableConfig, testTableRows, expandBookingTables } from "backend/SKANDI_CORE/documentBookingTables";
import { SITE_MAP } from "public/siteMap";
import { EMAIL_PLATFORM } from "backend/SKANDI_CORE/automationEmailConfig";
import { releaseFingerprint, releaseDate, reviewNote, recordEvent, publicFlow, assignedTo, checkDecision, checkedProfile,
  reviewTransition, requireRelease, scheduleRelease } from "backend/SKANDI_CORE/documentWorkflow";
import { reviewEditions, requireReviewedEditions } from "backend/SKANDI_CORE/documentTranslations";
import { templateAvailable, letterhead, translateDesign, bookingSources, validateCondition, resolveBookingSections } from "backend/SKANDI_CORE/documentEditions";
// Authoring sources only. Never expose a draft as a public Careers template.
// Each destination remains authoritative for versions, permissions and delivery.
import { randomUUID, createHash } from "crypto";
import { checkSectionReferences, normalizeRichHtml, richPlainText } from "backend/SKANDI_CORE/documentRich";
import { distributionReport } from "backend/SKANDI_CORE/documentDistribution";
import { policyDistributionCore, listPolicyDocumentsCore, policyReviewCore, comparePolicyRevisionCore, policyCreatorAccessCore, policyCreatorSessionCore, previewPolicyPdfCore } from "backend/SKANDI_CORE/policyControl";
import { publishCreatorDefinitionCore } from "backend/SKANDI_CORE/documentControl";
import { buildForm, activeMappings, editableDefinition } from "backend/SKANDI_CORE/documentForms";
import { renderDocumentPdf } from "backend/SKANDI_CORE/documentPdf";
import { restRequest, storageUploadBase64Object } from "backend/SKANDI_CORE/supabaseServer";
import { resumeCreatorUploadCore, checkCreatorDocuNetCore, getDocuNetAdminBootstrapCore, createDocuNetUploadCore, finalizeDocuNetUploadCore,
  getDocuNetRevisionHistoryCore, getDocuNetViewerBootstrapCore, publishScheduledDocuNetCore, setDocuNetDocumentStatusCore } from "backend/SKANDI_CORE/docuNet";

const table="document_templates", source="SKANDI_CREATOR_V1";
// Style defaults only. The author keeps the issuer, logo, language and release route.
// Persist the applied values so changing a preset never restyles an existing release.
const designProfiles={
  corporate:{name:"Corporate",style:"letter",fontSize:11,footerStyle:"standard",description:"Plain headings for letters and notices"},
  regulatory:{name:"Regulatory",style:"sections",fontSize:11,footerStyle:"standard",toc:true,description:"Numbered clauses and contents for manuals"},
  operational:{name:"Operational",style:"sections",fontSize:12,footerStyle:"minimal",description:"Larger type for procedures and checklists"},
  form:{name:"Form",style:"form",fontSize:11,footerStyle:"standard",description:"Grouped answers beside instructions"},
  agreement:{name:"Agreement",style:"form",fontSize:10,footerStyle:"standard",description:"Compact terms and grouped signature fields"},
  commercial:{name:"Commercial",style:"letter",fontSize:12,footerStyle:"group",description:"Open spacing and a group footer"},
  financial:{name:"Financial",style:"sections",fontSize:10,footerStyle:"standard",description:"Compact numbered sections for statements"},
  certificate:{name:"Certificate",style:"letter",fontSize:14,footerStyle:"minimal",description:"Centred title with a gold rule"}
};
const publications=["MANUAL","HANDBOOK","SOP","BLANK"];
const kinds=[...publications,"FORM","REPORT","AGREEMENT","CONFIRMATION","INVOICE"];
const reserved={C01:"CONFIRMATION",C02:"INVOICE",PA01:"FORM",OPS01:"REPORT",D19:"REPORT"};
const requireThat=(ok,code="CREATOR_INVALID")=>{if(!ok)throw new Error(code);};
const uuid=v=>typeof v==="string"&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(v);
function text(value,max,required=false){
  requireThat(value==null || typeof value==="string");
  const s=(value||"").trim();
  requireThat(s.length<=max && (!required||s) && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(s));
  return s;
}
function scope(v){
  requireThat(Array.isArray(v)&&v.length>0&&v.length<=40&&v.every(x=>typeof x==="string"&&/^[A-Z0-9_-]{2,24}$/.test(x))&&
    !(v.includes("ALL")&&v.length>1),"DOCUNET_SCOPE_REQUIRED");
  return [...new Set(v)];
}
function editionSettings(d,sections,fields,strict){
  const languages=["en","sv","no","da","fi"],language=d.language||"en",translations={};
  const sheet=["FORM","REPORT","AGREEMENT","BLANK"].includes(d.kind);
  const style=d.style||(sheet?"form":"sections");
  requireThat(languages.includes(language)&&["form","sections","letter","record"].includes(style),"DOCUMENT_LANGUAGE_UNAVAILABLE");
  const head=letterhead(d.issuerDetails,strict);
  if(strict&&style==="record")requireThat(!d.booking&&!["CONFIRMATION","INVOICE"].includes(d.kind)&&head.issuer,"DOCUMENT_ISSUER_INVALID");
  for(const [code,t] of Object.entries(d.translations||{})){
    requireThat(code!==language&&languages.includes(code)&&t&&Array.isArray(t.sections)&&t.sections.length<=150,"DOCUMENT_LANGUAGE_UNAVAILABLE");
    const header={},labels={};
    if(sheet||style==="form")for(const [key,max] of [["instructions",600],["completedBy",100],["returnTo",160]])
      header[key]=text(d[key],max)?text(t.header?.[key],max,strict):"";
    for(const f of fields){
      const v=t.fields?.[f.key]||{},choice=f.type==="choice";
      requireThat(!choice||Array.isArray(v.options||[])&&(v.options||[]).length<=40);
      const options=choice?(v.options||[]).map(o=>text(o,100,strict)):[];
      if(strict&&choice)requireThat(options.length===f.options.length,"DOCUMENT_TRANSLATION_INCOMPLETE");
      labels[f.key]={label:text(v.label,120,strict),group:f.group?text(v.group,100,strict):"",options};
    }
    if(strict)requireThat(sections.length===t.sections.length,"DOCUMENT_TRANSLATION_INCOMPLETE");
    translations[code]={...(!strict&&t.hold===true?{hold:true}:{}),title:text(t.title,200,strict),header,fields:labels,
      sections:t.sections.map((s,i)=>{
        const original=sections[i]||{};
        if(original.repeat)return {...original,title:text(s.title,200,strict)};
        const rich=s.bodyHtml===undefined?null:normalizeRichHtml(text(s.bodyHtml,200000));
        return {title:original.format==="paragraph"?"":text(s.title,200,strict),body:text(rich===null?s.body:richPlainText(rich),60000,strict),
          ...(rich===null?{}:{bodyHtml:rich}),...(original.anchor?{anchor:original.anchor}:{}),...blockFormat(original),...(original.when?{when:original.when}:{}),...(original.depth!==undefined?{depth:original.depth}:{})};
      })};
  }
  return {issuerDetails:head,style,language,translations};
}
function blockFormat(s){
  if(s.format==="paragraph"&&s.standalone===true)return {format:s.format,standalone:true};
  return ["heading","paragraph","break"].includes(s.format)?{format:s.format}:{};
}
function normalize(data,strict=false){
  const d=data||{},kind=d.kind;
  requireThat(kinds.includes(kind)&&JSON.stringify(d).length<350000);
  const manual=publications.includes(kind),booking=["CONFIRMATION","INVOICE"].includes(kind)||
    (kind==="FORM"&&d.booking===true);
  const code=text(d.code,40,strict).toUpperCase(),title=text(d.title,200,true);
  requireThat(!code||/^[A-Z0-9][A-Z0-9_-]{0,39}$/.test(code),"CREATOR_CODE");
  requireThat(!Object.hasOwn(reserved,code)||reserved[code]===kind,"CREATOR_CODE");
  requireThat(!["C01","C02","PA01"].includes(code)||booking,"CREATOR_CODE");
  const sections=d.sections||[],fields=d.fields||[];
  requireThat(Array.isArray(sections)&&sections.length<=150&&Array.isArray(fields)&&fields.length<=60);
  // This header is printed on both copies. Staff-only notes belong in private fields.
  const header=d.style==="form"||["FORM","REPORT","AGREEMENT","BLANK"].includes(kind)?{
    completedBy:text(d.completedBy,100),instructions:text(d.instructions,600),
    returnTo:text(d.returnTo,160),confidential:d.confidential===true
  }:{};
  const hierarchy=["MANUAL","HANDBOOK","SOP"].includes(kind);
  const profile=d.profile;
  requireThat(profile===undefined||typeof profile==="string"&&Object.hasOwn(designProfiles,profile),"CREATOR_LETTERHEAD");
  const branded=!!profile||hierarchy||kind==="AGREEMENT"||d.brand!==undefined;
  let priorDepth=0;
  const anchors=new Set();
  const cleanSections=sections.map((s,i)=>{
    if(s.repeat!==undefined){
      requireThat(booking&&!d.signature&&!s.anchor&&!s.bodyHtml&&!s.body,"CREATOR_BOOKING_TABLE");
      return {title:text(s.title,200,strict),format:"heading",body:"",repeat:tableConfig(s.repeat),
        ...(s.when?{when:validateCondition(s.when,strict)}:{})};
    }
    if(s.anchor!==undefined){
      requireThat(typeof s.anchor==="string"&&/^ref-[a-zA-Z0-9_-]{1,80}$/.test(s.anchor)&&!anchors.has(s.anchor),"CREATOR_REFERENCE");
      anchors.add(s.anchor);
    }
    const depth=s.depth??0;
    requireThat(!hierarchy||(Number.isInteger(depth)&&depth>=0&&depth<=11&&depth<=(i?priorDepth+1:0)),"CREATOR_SECTION_DEPTH");
    priorDepth=depth;
    const rich=s.bodyHtml!==undefined?normalizeRichHtml(text(s.bodyHtml,200000)):null;
    const body=text(rich===null?s.body:richPlainText(rich),60000,strict);
    if(s.when)requireThat(booking&&!d.signature,"CREATOR_CONDITION");
    return {title:text(s.title,200,strict&&s.format!=="paragraph"),...blockFormat(s),body,...(s.anchor?{anchor:s.anchor}:{}),...(s.when?{when:validateCondition(s.when,strict)}:{}),...(rich===null?{}:{bodyHtml:rich}),...(hierarchy&&s.depth!==undefined?{depth}:{})};
  });
  const brand=d.brand||"travels",footerStyle=d.footerStyle||"standard";
  requireThat(!branded||(["travels","group","altea","riaintra","eos","collection","club","store","voy"].includes(brand)&&["standard","group","minimal"].includes(footerStyle)),"CREATOR_LETTERHEAD");
  const letterhead=branded&&(profile||d.brand!==undefined||!strict)?{...(profile?{profile}:{}),brand,footerStyle,contact:text(d.contact,300),footerText:text(d.footerText,500),
    recipient:text(d.recipient,240),reference:text(d.reference,80),classification:text(d.classification,60),...(!manual?{}:{confidential:d.confidential===true})}:{};

  const cleanFields=fields.map(f=>{
    if(f.afterSection!==undefined){
      requireThat(["start","end"].includes(f.afterSection)||cleanSections.some(s=>s.anchor===f.afterSection&&!s.when),"CREATOR_FIELD_POSITION");
    }
    const type=f.type,origin=f.source||"",audience=f.audience;
    requireThat(["date","string","integer","number","boolean","choice"].includes(type)&&
      ["staff","customer"].includes(audience)&&(!origin||typeof origin==="string"&&Object.hasOwn(bookingSources,origin))&&
      ([2,3,4,6,8,9,12].includes(f.width)),"DOCUMENT_FIELD_CONFIGURATION_INVALID");
    requireThat((!origin||(booking&&type==="string"&&audience==="staff"))&&
      (audience!=="customer"||booking&&kind==="FORM"),"DOCUMENT_FIELD_CONFIGURATION_INVALID");
    requireThat(Array.isArray(f.options||[])&&(f.options||[]).length<=40);
    return {...(f.afterSection?{afterSection:f.afterSection}:{}),key:text(f.key,65,true),group:text(f.group,100),label:text(f.label,120,strict),width:f.width,
      box:!origin&&type==="string"&&["long","signature"].includes(f.box)?f.box:"standard",source:origin,type,audience,required:f.required===true,maxLength:origin?240:Number(f.maxLength||500),
      options:(f.options||[]).map(v=>text(v,100))};
  });
  requireThat(!manual || kind==="BLANK" || !fields.length);
  const editions=editionSettings(d,cleanSections,cleanFields,strict);
  if(strict){
    checkSectionReferences(cleanSections);
    for(const t of Object.values(editions.translations))checkSectionReferences(t.sections);
  }
  const signature=d.signature===true,approval=d.approval===true;
  if(strict){
    requireThat(manual&&kind!=="BLANK"?sections.length:fields.length,"CREATOR_EMPTY");
    if(booking)requireThat(cleanFields.some(f=>f.audience==="customer"||f.source),"CREATOR_RECIPIENT");
    if(signature)requireThat(booking&&cleanFields.some(f=>f.audience==="customer")&&!cleanFields.some(f=>f.source),"DOCUMENT_SIGNER_REQUIRED");
    if(["CONFIRMATION","INVOICE"].includes(kind))requireThat(cleanFields.some(f=>f.source==="reference"),"CREATOR_RECIPIENT");
    if(fields.length)for(const language of [editions.language,...Object.keys(editions.translations)])buildForm(translateDesign({...editions,fields:cleanFields},language).fields,{customer_instance_access:booking?"SECURE_MEMBER_OR_ACCESS_CODE":"NONE"},[]);
  }
  const dnet=manual?{services:scope(d.services),markets:scope(d.markets),audiences:scope(d.audiences),
    requiresAcknowledgement:d.requiresAcknowledgement===true,
    revision:text(d.revision,40,strict)}:{};
  if(manual&&strict)requireThat(/^\d{1,6}\.\d{1,6}$/.test(dnet.revision),"CREATOR_VERSION");
  const effectiveDate=releaseDate(d.effectiveDate),expiresOn=manual?"":releaseDate(d.expiresOn);
  if(strict&&expiresOn)requireThat(!effectiveDate||expiresOn>effectiveDate,"CREATOR_RELEASE_DATE");
  return {kind,title,code,booking,signature,approval,effectiveDate,...(expiresOn?{expiresOn}:{}),...header,...editions,...letterhead,...(hierarchy?{toc:d.toc===true}:{}),sections:cleanSections,fields:cleanFields,
    owner:text(d.owner,100,strict),category:text(d.category,100,strict),...dnet};
}
function access(d,caps){
  requireThat(publications.includes(d.kind)?caps.manual:caps.template,"CREATOR_ACCESS");
}
const who=key=>({member_id:"eq."+key,active:"eq.false","payload->>source":"eq."+source});
// Release only the selected editions. Held work stays in the author's private
// design and can be resumed on the next revision, never in the delivered schema.
function included(design){
  return {...design,translations:Object.fromEntries(Object.entries(design.translations||{}).filter(([,t])=>!t.hold))};
}
function identifySections(design,source){
  const seen=new Set();
  design.sections.forEach((s,i)=>{
    const key=source.sections?.[i]?.reviewId;
    s.reviewId=uuid(key)&&!seen.has(key)?key:randomUUID();
    seen.add(s.reviewId);
  });
}
function reviewInfo(payload,published=false){
  const {design,reviews}=payload;
  if(!Object.keys(design.translations||{}).length)return {};
  if(published&&!reviews)
    return reviewEditions(design,{},Object.keys(included(design).translations),"",true).report;
  return reviewEditions(design,reviews).report;
}
function destinationAccess(session,kind){
  if(kind)policyCreatorAccessCore(session);
  const keys=[...(session.permissionKeys||[]),...(session.profile?.permissionKeys||[])].map(k=>String(k).toLowerCase());
  const caps={manual:session.apps?.some(a=>a?.id==="docunet-admin")===true,
    template:session.isSystemAdmin===true||keys.some(k=>["*","all","documents.manage"].includes(k))};
  if(kind)access({kind},caps);
  return caps;
}
const today=()=>new Date().toISOString().slice(0,10);
const envelope=payload=>({design:payload.design,target:payload.target||null,previous:payload.previous||null});
const privateRows={active:"eq.false","payload->>source":"eq."+source};
const assignedRows=key=>({...privateRows,status:"eq.DRAFT","payload->flow->>state":"eq.IN_REVIEW","payload->flow->>reviewer":"eq."+key});
const previewState=(status,flow)=>status==="DRAFT"&&["APPROVED","IN_REVIEW","SCHEDULED","ARCHIVED"].includes(flow?.state)?flow.state:
  status==="STAGED"&&flow?.state==="SCHEDULED"?"SCHEDULED":
  status==="PUBLISHED"&&flow?.state==="WITHDRAWN"?"WITHDRAWN":status;
function summary(r){
  const f=r.payload?.flow||r,d=r.payload?.design;
  return {id:r.id,title:r.title,code:r.entity_id,status:previewState(r.status,f),updatedAt:r.updated_at,
    translationStatus:r.payload?.translationStatus||r.translationStatus||{},
    reviewer:f.reviewer,due:f.due,remindedOn:f.remindedOn,releaseDate:f.runAt,reviewState:f.state,
    releaseFailed:(f.events?.at(-1)?.action||r.lastAction)==="RELEASE_FAILED",
    expiresOn:d?.expiresOn||r.expiresOn,parentId:r.payload?.parentId||r.parentId,
    owner:d?.owner||r.owner||"",language:d?.language||r.language||"en",
    kind:d?.kind||r.kind,version:r.payload?.receipt?.version||r.version||d?.revision||r.draftVersion};
}
function detail(r,assigned=false){
  const payload=r.payload;
  const design=assigned?included(payload.design):payload.design;
  const data=summary(r);
  if(assigned)delete data.translationStatus;
  return {...data,assigned,flow:publicFlow(payload.flow),revising:!!payload.previous,
    recovery:!assigned&&r.status==="PROCESSING"&&payload.attempt?payload.attempt.action:null,
    translationReview:reviewInfo({...payload,design},r.status==="PUBLISHED"),design,
    receipt:payload.receipt||null,staged:r.status==="STAGED"};
}
async function readAssigned(id,session,caps){
  requireThat(uuid(id));
  const [r]=await restRequest({table,query:{...assignedRows(session.profile.skId),id:"eq."+id,select:"*",limit:1}});
  requireThat(r?.id===id&&r.active===false&&r.status==="DRAFT"&&r.payload?.source===source&&
    r.member_id===r.payload.flow?.author&&assignedTo(r.payload.flow,session),"CREATOR_ACCESS");
  access(r.payload.design,caps);
  checkDecision(r.payload.flow,envelope(r.payload));
  return r;
}
async function inbox(session,caps){
  const rows=await restRequest({table,query:{...assignedRows(session.profile.skId),
    select:"id,title,entity_id,status,updated_at,member_id,kind:payload->design->>kind,language:payload->design->>language,draftVersion:payload->design->>revision,owner:payload->design->>owner,author:payload->flow->>author,departmentId:payload->flow->>departmentId,state:payload->flow->>state,reviewer:payload->flow->>reviewer,due:payload->flow->>due,remindedOn:payload->flow->>remindedOn,runAt:payload->flow->>runAt",
    order:"updated_at.asc,id.asc",limit:500}});
  requireThat(Array.isArray(rows),"CREATOR_UNCONFIRMED");
  return rows.flatMap(r=>{
    const flow=r.payload?.flow||r;
    if(r.status!=="DRAFT"||!assignedTo(flow,session)||flow.author!==r.member_id)return [];
    const data=summary(r);
    if(!(publications.includes(data.kind)?caps.manual:caps.template))return [];
    delete data.translationStatus;
    return [{...data,author:flow.author,assigned:true}];
  });
}
async function history(row,caps,input,assigned){
  // Read a thin index once. Never load every historical PDF, image or
  // translation into the Wix function just to show the revision list.
  const sourceDesign=row.payload.design,owner=row.member_id;
  const records=row.payload.previous?await restRequest({table,query:{...who(owner),status:"eq.PUBLISHED",
    entity_id:"eq."+sourceDesign.code,order:"updated_at.desc,id.desc",limit:500,
    select:"id,member_id,active,title,entity_id,status,updated_at,kind:payload->design->>kind,previous:payload->previous,parentId:payload->>parentId,receipt:payload->receipt"+
      (assigned?"":",events:payload->flow->events")}}):[];
  const chain=[],seen=new Set();
  let r=row,more=false,replaced=false;
  while(r&&!seen.has(r.id)){
    seen.add(r.id);
    const p=r.payload||r;
    const status=replaced?"SUPERSEDED":summary(r).status;
    chain.push({id:r.id,title:r.title,version:p.receipt?.version||p.design?.revision||"",
      status,updatedAt:r.updated_at,events:assigned?[]:p.flow?.events||r.events||[]});
    if(input.versionId===r.id){
      requireThat(r.id!==row.id&&r.status==="PUBLISHED","CREATOR_ACCESS");
      const snapshot=await read(r.id,owner,caps);
      requireThat(snapshot.status==="PUBLISHED"&&snapshot.payload.design.kind===sourceDesign.kind&&
        snapshot.entity_id===sourceDesign.code&&snapshot.payload.receipt?.version===p.receipt.version,"DOCUMENT_CHANGED_RELOAD");
      return {design:included(snapshot.payload.design),version:p.receipt.version};
    }
    more=!!p.previous;
    if(!more)break;
    if(r.status==="PUBLISHED")replaced=true;
    // Legacy versions without a parent link must have a single matching
    // publication receipt from this author, destination, code and version.
    const match=records.filter(x=>{
      const q=x.payload||x;
      return x.active===false&&x.member_id===owner&&x.status==="PUBLISHED"&&
        (q.design?.kind||x.kind)===sourceDesign.kind&&x.entity_id===sourceDesign.code&&
        q.receipt?.version===p.previous.version&&q.receipt?.documentId===p.previous.documentId&&
        (!p.parentId||x.id===p.parentId);
    });
    if(match.length!==1)break;
    r=match[0];
  }
  requireThat(!input.versionId,"CREATOR_ACCESS");
  return {history:chain,truncated:more};
}
async function read(id,key,caps){
  requireThat(uuid(id));
  const [r]=await restRequest({table,query:{...who(key),id:"eq."+id,select:"*",limit:1}});
  requireThat(r?.id===id&&r.active===false&&r.member_id===key&&r.payload?.source===source,"CREATOR_ACCESS");
  access(r.payload.design,caps);
  return r;
}
async function write(key,row,status,payload){
  const updated_at=new Date(Math.max(Date.now(),row?Date.parse(row.updated_at)+1:0)).toISOString();
  const report=reviewInfo(payload);
  const translationStatus=Object.fromEntries(Object.entries(report).map(([code,entry])=>
    [code,payload.design.translations[code].hold?"held":entry.state]));
  const links=payload.design.sections.map(s=>s.shared).filter(Boolean);
  const index=links.length?contentIndex(links):{sharedIds:[],sharedVersions:{}};
  const body={member_id:key,title:payload.design.title,entity_id:payload.design.code||null,active:false,
    updated_at,status,payload:{...payload,...index,translationStatus,source,lastAction:payload.flow?.events?.at(-1)?.action||""}};
  const rows=await restRequest({table,method:row?"PATCH":"POST",body,prefer:"return=representation",
    query:row?{...who(key),id:"eq."+row.id,status:"eq."+row.status,updated_at:"eq."+row.updated_at}:{}});
  const r=rows?.[0];
  requireThat(rows?.length===1&&uuid(r?.id)&&(!row||r.id===row.id)&&r.status===status&&
    r.payload?.source===source&&r.member_id===key&&r.active===false&&r.updated_at,"DOCUMENT_CHANGED_RELOAD");
  return r;
}
async function target(d,prior){
  if(!d.code||publications.includes(d.kind))return null;
  const [def]=await restRequest({table:"document_definitions",query:{code:"eq."+d.code,limit:1,
    select:"id,code,name,active,generation_mode,customer_instance_access,template_version,updated_at,settings,field_schema"}});
  if(!def){
    requireThat(!Object.hasOwn(reserved,d.code)&&!prior,"CREATOR_CODE");
    return {newCode:true};
  }
  requireThat(def.code===d.code&&editableDefinition(def)&&
    (def.customer_instance_access==="SECURE_MEMBER_OR_ACCESS_CODE")===d.booking,"DOCUMENT_FORM_LOCKED");
  // Only the empty catalog starter or our own previous publication can be revised.
  if(prior)requireThat(def.field_schema?.layout?.creator===prior.id && def.template_version===prior.payload.receipt.version,
    "DOCUMENT_CHANGED_RELOAD");
  else requireThat(Object.hasOwn(reserved,d.code)&&Object.keys(def.field_schema).length===0,"CREATOR_EXISTS");
  requireThat(def.updated_at,"DOCUMENT_CHANGED_RELOAD");
  return {newCode:false,expectedTemplateVersion:def.template_version,expectedUpdatedAt:def.updated_at};
}
function layout(d,id){
  return {creator:id,...(d.profile?{profile:d.profile}:{}),...(!publications.includes(d.kind)&&(d.effectiveDate||d.expiresOn)?
    {release:{effectiveDate:d.effectiveDate||"",expiresOn:d.expiresOn||""}}:{}),language:d.language,translations:d.translations,style:d.style,title:d.title,kind:d.kind,booking:d.booking,sections:d.sections,
    letterhead:{...d.issuerDetails,registeredContact:d.issuerDetails?.contact,brand:d.brand||"travels",footerStyle:d.footerStyle||"standard",contact:d.contact||d.issuerDetails?.contact,
      footerText:d.footerText,recipient:d.recipient,reference:d.reference,classification:d.classification,owner:d.owner,
      confidential:d.confidential===true||d.style==="record"},
    ...(d.toc===true?{toc:true}:{}),
    ...(d.completedBy!==undefined?{header:{completedBy:d.completedBy,instructions:d.instructions,returnTo:d.returnTo,confidential:d.confidential}}:{}),
    grid:Object.fromEntries(d.fields.map(f=>[f.key,{group:f.group,width:f.width,box:f.box,...(f.afterSection?{afterSection:f.afterSection}:{})}]))};
}
function pdfInput(d,id,preview=false,customerCopy=false){
  const isManual=publications.includes(d.kind);
  const member=d.booking&&customerCopy;
  const fields=d.fields.filter(f=>!member||f.audience==="customer"||f.source);
  const sections=fields.map(f=>({key:f.key,label:f.label+(f.required?" *":""),
    text:f.type==="choice"&&["CONFIRMATION","INVOICE"].includes(d.kind)?f.options.join(" / "):"",
    entry:{type:f.type,source:f.source,options:f.options,maxLength:f.maxLength,required:f.required}}));
  return {title:d.title,number:d.code,version:isManual?d.revision:"",date:d.effectiveDate,
    classification:(preview?"Preview · ":"")+(member?"Member copy":d.kind.replace("BLANK","Blank form")),
    metadata:isManual?[["Version",d.revision],["Document ID",d.code],["Effective date",d.effectiveDate||"On publication"],
      ["Applies to",d.audiences.join(", ")]]:[],layout:layout(d,id),sections};
}
function pdf(d,id,preview=false,member=false,language){
  const args=lang=>{
    const copy=pdfInput(translateDesign(d,lang),id,preview,member);
    if(copy.layout.sections.some(s=>s.repeat))copy.layout=expandBookingTables(copy.layout,{},true);
    return copy;
  };
  // DocuNet stores one verified binary per revision. Keep every language in
  // that binary so every recipient reviews the exact same version and hash.
  const editions=preview?[]:Object.keys(d.translations||{}).map(args);
  return renderDocumentPdf({...args(language),editions});
}
function manualMetadata(d,previous){
  return {...previous,documentCode:d.code,title:d.title,revision:d.revision,category:d.category,owner:d.owner,
    documentType:d.kind,services:d.services,markets:d.markets,audiences:d.audiences,effectiveDate:d.effectiveDate,
    requiresAcknowledgement:d.requiresAcknowledgement,searchText:d.sections.map(s=>s.title+" "+s.body).join("\n")};
}
async function upload(file,metadata,attempt){
  const {requestId,checksum}=attempt;
  const session=await createDocuNetUploadCore({requestId,metadata,file:{name:file.fileName,size:file.size,type:"application/pdf"}});
  requireThat(session.requestId===requestId&&session.bucket==="docunet-controlled"&&session.path,"CREATOR_UNCONFIRMED");
  const result=await storageUploadBase64Object({bucket:session.bucket,path:session.path,dataBase64:file.base64,
    mimeType:"application/pdf",upsert:false});
  requireThat(result.ok&&result.sizeBytes===file.size&&result.path===session.path,"CREATOR_UNCONFIRMED");
  return finalizeDocuNetUploadCore({requestId},checksum);
}
async function stageReceipt(d,draft){
  requireThat(draft?.ok&&draft.status==="DRAFT"&&draft.documentId&&draft.revisionId,"CREATOR_UNCONFIRMED");
  const h=await getDocuNetRevisionHistoryCore({documentId:draft.documentId});
  const current=h.revisions.find(r=>r.current);
  requireThat(current&&h.updatedAt&&h.revisions.some(r=>r.revisionId===draft.revisionId&&r.revision===d.revision&&r.status==="DRAFT"),
    "CREATOR_UNCONFIRMED");
  return {destination:"DocuNet Administration",pages:draft.pageCount,version:d.revision,documentId:draft.documentId,revisionId:draft.revisionId,
    expectedUpdatedAt:h.updatedAt,expectedRevisionId:current.revisionId};
}
async function publishManual(receipt){
  const {documentId,revisionId,version}=receipt;
  const h=await getDocuNetRevisionHistoryCore({documentId});
  const published=r=>r?.current&&r.revisionId===revisionId&&r.status==="PUBLISHED"&&r.revision===version;
  if(!h.revisions.some(published)){
    const r=await setDocuNetDocumentStatusCore({...receipt,publishStatus:"PUBLISHED"});
    requireThat(r?.ok&&r.document?.id===documentId&&r.document.revisionId===revisionId&&r.document.publishStatus==="PUBLISHED",
      "CREATOR_UNCONFIRMED");
  }
  const verified=await getDocuNetRevisionHistoryCore({documentId});
  requireThat(verified.revisions.some(published),"CREATOR_UNCONFIRMED");
  requireThat(verified.available===true,"CREATOR_NOT_AVAILABLE");
  return {destination:"DocuNet",version,documentId,revisionId,...(receipt.editionIndex?{editionIndex:receipt.editionIndex}:{}),expectedRevisionId:revisionId,
    pages:verified.pages,publishedAt:verified.publishedAt,expectedUpdatedAt:verified.updatedAt};
}
async function renderTemplate(row,d){
  for(const lang of [d.language,...Object.keys(d.translations)])await pdf(d,row.id,true,false,lang);
}
async function checkTemplate(row,d,render=true){
  const target=row.payload.target;
  requireThat(target,"CREATOR_CODE");
  if(render)await renderTemplate(row,d);
  const mappings=await activeMappings(d.code);
  requireThat(!mappings.some(m=>m.required),"CREATOR_MAPPING_REQUIRED");
}
async function publishTemplate(row,d,scheduledActor,publicationId){
  const target=row.payload.target;
  await checkTemplate(row,d);
  const r=await publishCreatorDefinitionCore({...target,code:d.code,title:d.title,category:d.category,owner:d.owner,
    fields:d.fields,requirements:{signature:d.signature,approval:d.approval},reason:"Published from Document Creator "+row.id},{...layout(d,row.id),publicationId},scheduledActor);
  requireThat(r?.ok&&r.definition?.code===d.code&&r.definition.template_version&&r.definition.active===true,"CREATOR_UNCONFIRMED");
  return {destination:"Document Control",version:r.definition.template_version,code:d.code};
}
async function currentTemplate(row,d){
  const rows=await restRequest({table:"document_definitions",query:{code:"eq."+d.code,limit:2,
    select:"code,active,template_version,updated_at,customer_instance_access,field_schema"}});
  const def=rows.length===1?rows[0]:null;
  const layout=def?.field_schema?.layout;
  // A later draft can have the same authoring ID. Reconcile a lost response
  // only with the exact operation that wrote the active layout.
  if(row.payload.attempt&&(!row.payload.attempt.publicationId||
      layout?.publicationId!==row.payload.attempt.publicationId))return null;
  return def?.code===d.code&&def.active===true&&def.template_version&&layout?.creator===row.id&&templateAvailable(layout)&&
    layout.kind===d.kind&&layout.booking===d.booking&&(def.customer_instance_access==="SECURE_MEMBER_OR_ACCESS_CODE")===d.booking?
    {destination:"Document Control",version:def.template_version,code:d.code}:null;
}

// Run checks on the author's saved version. Checks never issue a document,
// create an upload session, record a view or authorize a later release.
async function checkRelease(row,d,session){
  const {design,reviews,flow={}}=row.payload;
  requireThat(["DRAFT","STAGED","PUBLISHED"].includes(row.status)&&
    !["IN_REVIEW","ARCHIVED","WITHDRAWN"].includes(flow.state),"CREATOR_REVIEW_STATE");
  const released=row.status==="PUBLISHED";
  const selected=included(design);
  if(!released){
    requireReviewedEditions(selected,reviews);
    await requireRelease(flow,envelope(row.payload),row.member_id,peer=>destinationAccess(peer,d.kind),session,flow.state==="SCHEDULED");
  }
  if(!publications.includes(d.kind))requireThat(!d.expiresOn||d.expiresOn>today(),"CREATOR_RELEASE_DATE");
  return inspectDestination(row,d,true);
}
async function inspectDestination(row,d,render=false){
  requireThat(d.code,"CREATOR_CODE");
  const {receipt,previous}=row.payload,manual=publications.includes(d.kind),released=row.status==="PUBLISHED";
  const report={checkedAt:new Date().toISOString(),version:receipt?.version||d.revision,effectiveDate:d.effectiveDate,
    languages:[d.language,...Object.keys(d.translations||{})],destination:manual?"DocuNet":"Document Control"};
  if(manual){
    if(!receipt){
      if(row.payload.attempt?.requestId)throw Error("CREATOR_RETRY_PENDING");
      if(render)await pdf(d,row.id);
    }
    requireThat(!!receipt===(row.status!=="DRAFT"),"CREATOR_UNCONFIRMED");
    const status=await checkCreatorDocuNetCore(manualMetadata(d,previous),receipt);
    if(released&&status.state!=="PUBLISHED")throw Error("CREATOR_NOT_AVAILABLE");
    if(status.state==="PUBLISHED"&&status.audienceMatch){
      const url=new URL(SITE_MAP.docunet,EMAIL_PLATFORM.siteUrl);
      url.searchParams.set("documentId",receipt.documentId);
      report.href=url.href;
    }
    return {...report,...status};
  }
  if(released){
    const active=await currentTemplate(row,d);
    requireThat(active&&active.version===receipt?.version,"CREATOR_NOT_AVAILABLE");
    return {...report,state:"PUBLISHED"};
  }
  if(row.payload.attempt&&await currentTemplate(row,d))throw Error("CREATOR_RETRY_PENDING");
  const binding=row.payload.target;
  const [existing]=await restRequest({table:"document_definitions",query:{code:"eq."+d.code,limit:1,
    select:"code,template_version,updated_at"}});
  requireThat(binding&&(binding.newCode?!existing:existing&&existing.template_version===binding.expectedTemplateVersion&&
    existing.updated_at===binding.expectedUpdatedAt),"DOCUMENT_CHANGED_RELOAD");
  await checkTemplate(row,d,render);
  return {...report,state:"READY"};
}

async function inspectDistribution(row,session){
  const p=row.payload,design=included(p.design),flow=p.flow||{},manual=publications.includes(design.kind);
  const published=row.status==="PUBLISHED",scheduled=flow.state==="SCHEDULED";
  const event=flow.events?.slice().reverse().find(e=>e.action==="PUBLISH");
  let clean;
  return distributionReport({
    channel:manual?"manual":"template",design,published,scheduled,pageAccess:session.pageAccess,storedPdf:!!p.receipt,publishedAt:p.receipt?.publishedAt||event?.at,
    version:p.receipt?.version||design.revision||"",held:Object.keys(p.design.translations||{}).filter(k=>!design.translations[k]),
    closed:!["DRAFT","STAGED","PUBLISHED"].includes(row.status)||["ARCHIVED","WITHDRAWN"].includes(flow.state),
    fields:()=>{
      clean=normalize(design,true);
      if(["C01","C02"].includes(clean.code)&&!clean.approval)
        requireThat(!clean.fields.some(f=>f.required&&!f.source),"DOCUMENT_REQUIRED_FIELDS_MISSING");
    },
    links:()=>{for(const edition of [design,...Object.values(design.translations)])checkSectionReferences(edition.sections);},
    lookup:referenceOptions,
    translations:()=>{if(!published||p.reviews)requireReviewedEditions(design,p.reviews);},
    approval:async()=>{
      await requireRelease(flow,envelope(p),row.member_id,peer=>destinationAccess(peer,design.kind),session,scheduled);
      requireThat((scheduled||!design.effectiveDate||design.effectiveDate<=today())&&
        (!design.expiresOn||today()<design.expiresOn),"CREATOR_RELEASE_DATE");
    },
    inspect:async()=>{
      const proof=await inspectDestination(row,clean||design);
      requireThat(published||proof.state!=="PUBLISHED","CREATOR_RETRY_PENDING");
      return proof;
    },
    render:()=>manual?pdf(clean,row.id):renderTemplate(row,clean)
  });
}

// Only stable reader routes. Never return signed files, instances or unpublished drafts.
async function referenceOptions(includeStaff){
  const {policies}=await listPolicyDocumentsCore();
  const documents=policies.filter(p=>p.active&&p.status==="Published"&&p.slug&&
    (p.scope==="external"||includeStaff&&p.scope==="internal")).map(p=>({
    title:p.title,code:p.documentId,source:p.scope==="internal"?"Internal policy":"Public policy",
    href:new URL(p.route,EMAIL_PLATFORM.siteUrl).href
  }));
  if(includeStaff){
    let library;
    try{library=await getDocuNetViewerBootstrapCore();}
    catch{return {documents,libraryUnavailable:true};}
    for(const item of library.documents){
      const url=new URL(SITE_MAP.docunet,EMAIL_PLATFORM.siteUrl);
      url.searchParams.set("documentId",item.id);
      documents.push({title:item.title,code:item.code,source:"DocuNet",href:url.href});
    }
  }
  return {documents};
}
export async function documentCreatorCore({action,input={}}={}){
  const {session,skId}=await policyCreatorSessionCore();
  const caps=destinationAccess(session);
  if(typeof action==="string"&&action.startsWith("SHARED_"))return sharedContent(action,input,session,skId,caps);
  if(action==="REFERENCES")return referenceOptions(input.staff===true);
  if(action==="POLICY_DISTRIBUTION")return {report:await policyDistributionCore(input,referenceOptions)};
  if(action==="POLICY_COMPARE")return comparePolicyRevisionCore(input);
  if(action==="POLICY_REVIEW")return policyReviewCore(input);
  if(action==="POLICY_PREVIEW")return {file:await previewPolicyPdfCore(input)};
  if(action==="DRAFT_PDF"){
    const draft=normalize(input.design);
    access(draft,caps);
    if(input.id){const saved=await read(input.id,skId,caps);requireThat(summary(saved).status==="DRAFT"&&saved.updated_at===input.updatedAt,"DOCUMENT_CHANGED_RELOAD");}
    requireThat(draft.sections.length||draft.fields.length,"CREATOR_EMPTY");
    const design={...draft,code:draft.code||"DRAFT",revision:draft.revision||"1.0"};
    if(input.sample!==undefined){
      // Render directly without loading a booking, creating a document or persisting test values.
      const values=input.sample;
      requireThat(draft.booking&&!draft.signature&&values&&typeof values==="object"&&!Array.isArray(values)&&
        Object.entries(values).every(([key,v])=>Object.hasOwn(bookingSources,key)&&typeof v==="string"&&v.length<=240&&!/[\u0000-\u001f]/.test(v)),"CREATOR_CONDITION");
      const args=pdfInput(translateDesign(design,input.language),"preview",true,true);
      const examples=testTableRows(args.layout,input.sampleRows);
      args.layout=expandBookingTables(resolveBookingSections(args.layout,values),examples);
      args.classification="TEST · Sample booking";
      const automatic=["CONFIRMATION","INVOICE"].includes(draft.kind);
      if(automatic&&values.reference?.trim())args.number=values.reference.trim();
      args.sections=args.sections.flatMap(({entry,...block})=>{
        const text=entry?.source?(values[entry.source]||"").trim():"";
        if(automatic&&entry?.source&&!text&&!entry.required)return [];
        if(automatic&&entry?.required)block.label=block.label.replace(/ \*$/,"");
        return [{...block,text}];
      });
      return {file:await renderDocumentPdf(args)};
    }
    return {file:await pdf(design,"preview",true,input.customerCopy===true,input.language)};
  }
  if(action==="LIST"){
    // A missing category or draft listing must not hide the authorized workspace.
    // All save and publish calls recheck access and destination independently.
    const [listing,admin,assignedList]=await Promise.allSettled([
      restRequest({table,query:{...who(skId),select:"id,title,entity_id,status,updated_at,kind:payload->design->>kind,owner:payload->design->>owner,language:payload->design->>language,expiresOn:payload->design->>expiresOn,parentId:payload->>parentId,state:payload->flow->>state,reviewer:payload->flow->>reviewer,due:payload->flow->>due,remindedOn:payload->flow->>remindedOn,runAt:payload->flow->>runAt,translationStatus:payload->translationStatus,lastAction:payload->>lastAction,version:payload->receipt->>version,draftVersion:payload->design->>revision",
        order:"updated_at.desc",limit:500}}),
      caps.manual?getDocuNetAdminBootstrapCore():Promise.resolve({categories:[]}),inbox(session,caps)
    ]);
    const rows=listing.value,categories=admin.value?.categories;
    return {caps,distribution:true,revisionManagement:true,sharedContent:true,bookingTables,designProfiles,releaseChecks:true,layoutTools:true,releaseWorkflow:true,reviewActor:skId,inbox:assignedList.value||[],inboxUnavailable:assignedList.status!=="fulfilled",translationCenter:true,bookingSources,formHeadings:true,editions:true,manualLetterhead:true,richSections:true,actualPreview:true,draftsUnavailable:!Array.isArray(rows),categoriesUnavailable:!Array.isArray(categories),
      categories:Array.isArray(categories)?categories.filter(c=>c.active===true).map(c=>c.title):[],
      rows:Array.isArray(rows)?rows.map(summary).filter(r=>publications.includes(r.kind)?caps.manual:caps.template):[]};
  }
  if(action==="SAVE"){
    const d=normalize(input.design);
    access(d,caps);
    const row=input.id?await read(input.id,skId,caps):null;
    if(row)requireThat(summary(row).status==="DRAFT"&&input.updatedAt===row.updated_at,"DOCUMENT_CHANGED_RELOAD");
    const existing=row?.payload;
    if(existing?.previous){
      const old=existing.design;
      for(const key of ["code","kind","booking","category","owner",...(publications.includes(d.kind)?
        ["title","services","markets","audiences","requiresAcknowledgement"]:[])]){
        requireThat(JSON.stringify(old[key])===JSON.stringify(d[key]),"CREATOR_METADATA");
      }
    }
    const binding=existing?.design.code===d.code&&existing.design.booking===d.booking&&existing.design.kind===d.kind?
      existing.target:await target(d);
    identifySections(d,input.design);
    if(input.design.sections?.some(s=>s.shared)){
      retainContentLinks(d,input.design);
      const links=design=>(design?.sections||[]).map(s=>s.shared).filter(Boolean);
      await verifyContentLinks(links(d),links(existing?.design));
    }
    const approve=input.approveLanguages||[];
    requireThat(!approve.length||input.confirmed===true,"DOCUMENT_TRANSLATION_REVIEW");
    const {reviews}=reviewEditions(d,existing?.reviews,approve,skId);
    let flow=existing?.flow||recordEvent({},"CREATE",skId);
    if(approve.length)flow=recordEvent(flow,"LANGUAGES",skId,"",{languages:approve});
    // Re-saving without changes must not lose a recoverable upload. A changed
    // design must never reuse the PDF or definition of a previous attempt.
    const attempt=existing?.attempt&&releaseFingerprint(existing.design)===releaseFingerprint(d)?existing.attempt:null;
    return {row:detail(await write(skId,row,"DRAFT",{...existing,attempt,design:d,target:binding,reviews,flow}))};
  }
  const assigned=input.assigned===true;
  const row=assigned?await readAssigned(input.id,session,caps):await read(input.id,skId,caps);
  if(action==="OPEN")return {row:detail(row,assigned)};
  requireThat(row.updated_at===input.updatedAt,"DOCUMENT_CHANGED_RELOAD");
  const {design:sourceDesign,flow={},receipt}=row.payload,owner=row.member_id;
  const authorize=peer=>destinationAccess(peer,sourceDesign.kind);
  if(action==="HISTORY")return history(row,caps,input,assigned);
  if(["SUBMIT","RETURN","APPROVE","COMMENT","RECALL","REMIND","DEADLINE"].includes(action)){
    requireThat(row.status==="DRAFT"&&(action==="COMMENT"||assigned===["RETURN","APPROVE"].includes(action)),"CREATOR_ACCESS");
    if(action==="SUBMIT"||action==="APPROVE"){
      const selected=included(sourceDesign);
      const clean=normalize(selected,true);
      requireReviewedEditions(selected,row.payload.reviews);
      requireThat(!clean.expiresOn||clean.expiresOn>today(),"CREATOR_RELEASE_DATE");
    }
    const next=await reviewTransition({flow,action,input,content:envelope(row.payload),actor:skId,session,owner,authorize});
    const saved=await write(owner,row,row.status,{...row.payload,flow:next});
    // A reviewer loses access as soon as the assignment ends.
    return assigned&&next.state!=="IN_REVIEW"?{decided:true}:{row:detail(saved,assigned)};
  }
  requireThat(!assigned||action==="PDF","CREATOR_ACCESS");
  if(action==="DISTRIBUTION")return {report:await inspectDistribution(row,session)};
  if(action==="ARCHIVE"){
    requireThat(input.confirmed===true&&row.status==="DRAFT"&&!["APPROVED","IN_REVIEW","SCHEDULED"].includes(flow.state),"CREATOR_REVIEW_STATE");
    const next=recordEvent({...flow,state:"ARCHIVED"},action,skId,reviewNote(input.comment,true));
    return {row:detail(await write(owner,row,"DRAFT",{...row.payload,flow:next}))};
  }
  if(action==="WITHDRAW"){
    requireThat(input.confirmed===true&&row.status==="PUBLISHED"&&flow.state!=="WITHDRAWN"&&receipt,"CREATOR_REVIEW_STATE");
    const next=recordEvent({...flow,state:"WITHDRAWN"},action,skId,reviewNote(input.comment,true));
    return {row:detail(await withdraw(row,next))};
  }
  const selected=included(sourceDesign);
  const d=normalize(selected,true),manual=publications.includes(d.kind);
  if(action==="PDF")return {file:await pdf(d,row.id,true,input.customerCopy===true,input.language)};
  if(action==="CHECK_RELEASE")return {report:await checkRelease(row,d,session)};
  if(action==="RECOVER"){
    const attempt=row.payload.attempt;
    requireThat(input.confirmed===true&&row.status==="PROCESSING"&&attempt&&
      (attempt.action==="STAGE"&&manual||attempt.action==="PUBLISH"),"CREATOR_REVIEW_STATE");
    requireThat(Date.now()-Date.parse(row.updated_at)>=120000,"CREATOR_STILL_PROCESSING");
    if(attempt.scheduled)requireThat(flow.state==="SCHEDULED"&&flow.runAt&&flow.runAt<=today(),"CREATOR_RELEASE_DATE");
    return {row:detail(await dispatch(row,attempt.action,d,session,attempt.scheduled===true))};
  }
  if(action==="REVISE"||action==="RESTORE"){
    requireThat(row.status==="PUBLISHED"&&!(manual&&flow.state==="WITHDRAWN"),"DOCUMENT_CHANGED_RELOAD");
    const previous=receipt;
    const restore=action==="RESTORE";
    let original=sourceDesign;
    let reason="",fromVersion;
    if(restore){
      requireThat(input.confirmed===true&&uuid(input.versionId)&&flow.state!=="WITHDRAWN","CREATOR_REVIEW_STATE");
      reason=reviewNote(input.comment,true);
      // Only the server-verified parent chain is restorable. Nothing from the
      // supplied design, old delivery rules or review decision is copied.
      const prior=await history(row,caps,{versionId:input.versionId},false);
      fromVersion=prior.version;
      original={...prior.design,effectiveDate:"",expiresOn:""};
      for(const key of ["kind","code","owner","category","booking","approval","signature",
        ...(manual?["title","services","audiences","markets","requiresAcknowledgement"]:[])])
        original[key]=sourceDesign[key];
    }
    if(manual){
      const live=await getDocuNetRevisionHistoryCore({documentId:receipt.documentId});
      requireThat(live.updatedAt===receipt.expectedUpdatedAt&&live.revisions.some(r=>
        r.current&&r.status==="PUBLISHED"&&r.revisionId===receipt.revisionId&&r.revision===receipt.version),
        "DOCUMENT_CHANGED_RELOAD");
      const [major,minor]=d.revision.split(".");
      d.revision=major+"."+(Number(minor)+1);
    }
    const design=normalize(original);
    identifySections(design,original);
    if(original.sections.some(s=>s.shared))retainContentLinks(design,original);
    if(manual)design.revision=d.revision;
    const reviews=restore?{}:row.payload.reviews??reviewEditions(design,{},Object.keys(d.translations),"",true).reviews;
    const revision=recordEvent({required:restore||!!flow.required},action,skId,reason,
      {version:previous.version,...(restore?{fromVersion,fromId:input.versionId}:{})});
    return {row:detail(await write(skId,null,"DRAFT",{design,reviews,previous,parentId:row.id,flow:revision,target:await target(d,row)}))};
  }
  if(action==="SCHEDULE"||action==="UNSCHEDULE"){
    requireThat(row.status===(manual?"STAGED":"DRAFT")&&(action==="UNSCHEDULE")===(flow.state==="SCHEDULED"),"CREATOR_REVIEW_STATE");
    if(action==="SCHEDULE")await requireRelease(flow,envelope(row.payload),owner,authorize,session);
    const next=scheduleRelease(flow,input,skId,d);
    return {row:detail(await write(owner,row,row.status,{...row.payload,flow:next}))};
  }
  requireThat(input.confirmed===true&&(
    (action==="STAGE"&&manual&&row.status==="DRAFT")||
    (action==="PUBLISH"&&row.status===(manual?"STAGED":"DRAFT"))),"DOCUMENT_CHANGED_RELOAD");
  return {row:detail(await dispatch(row,action,d,session))};
}

async function dispatch(row,action,d,session,scheduled=false){
  const scheduledActor=scheduled?session:null;
  const owner=row.member_id,p=row.payload,flow=p.flow||{};
  const stage=action==="STAGE",manual=publications.includes(d.kind);
  const originalStatus=manual&&!stage?"STAGED":"DRAFT";
  if(originalStatus==="DRAFT")requireReviewedEditions(included(p.design),p.reviews);
  await requireRelease(flow,envelope(p),owner,peer=>destinationAccess(peer,d.kind),session,scheduled);
  if(!stage)requireThat((!d.effectiveDate||d.effectiveDate<=today())&&
    (!d.expiresOn||today()<d.expiresOn),"CREATOR_RELEASE_DATE");
  // Store the recovery key privately before a destination write. The row's
  // timestamp and status protect both first attempts and explicit retries.
  const prior=p.attempt?.action===action?p.attempt:null;
  let attempt={...prior,action,scheduled};
  if(!manual&&!prior)attempt.publicationId=randomUUID();
  let lock=await write(owner,row,"PROCESSING",{...p,attempt});
  let receipt;
  try{
    if(stage){
      const meta=manualMetadata(d,p.previous);
      let draft=prior?.requestId?await resumeCreatorUploadCore(prior,meta):null;
      if(!draft){
        const file=await pdf(d,row.id);
        attempt={action,scheduled,requestId:"creator-"+randomUUID(),
          editionPages:file.editionPages,checksum:createHash("sha256").update(file.base64,"base64").digest("hex")};
        lock=await write(owner,lock,"PROCESSING",{...p,attempt});
        draft=await upload(file,meta,attempt);
      }
      receipt=await stageReceipt(d,draft);
      if(attempt.editionPages)receipt.editionIndex={pages:attempt.editionPages,checksum:attempt.checksum};
    }else if(!manual){
      if(prior)receipt=await currentTemplate(row,d);
      if(!receipt)receipt=await publishTemplate(row,d,scheduledActor,attempt.publicationId);
    }else if(!scheduledActor||row.status==="PROCESSING")receipt=await publishManual(p.receipt);
    else{
      const r=await publishScheduledDocuNetCore(p.receipt,scheduledActor);
      const doc=r?.document;
      requireThat(r?.ok&&doc?.id===p.receipt.documentId&&doc.revisionId===p.receipt.revisionId&&
        doc.publishStatus==="PUBLISHED"&&doc.updatedAt,"CREATOR_UNCONFIRMED");
      receipt={...p.receipt,destination:"DocuNet",expectedRevisionId:doc.revisionId,expectedUpdatedAt:doc.updatedAt};
    }
  }catch(e){
    const failed=recordEvent({...flow,...(scheduledActor?{state:"APPROVED",runAt:""}:{})},
      "RELEASE_FAILED",owner,"",{scheduled:!!scheduledActor});
    await write(owner,lock,originalStatus,{...p,flow:failed,attempt});
    throw e;
  }
  const next=recordEvent({...flow,...(action==="PUBLISH"?{state:"PUBLISHED",runAt:""}:{})},
    action,owner,"",{scheduled:!!scheduledActor,version:receipt.version});
  return write(owner,lock,action==="STAGE"?"STAGED":"PUBLISHED",{...p,flow:next,receipt,attempt:null});
}

async function withdraw(row,flow){
  const {design:d,receipt}=row.payload,owner=row.member_id;
  const lock=await write(owner,row,"PROCESSING",row.payload);
  try{
    if(publications.includes(d.kind)){
      const result=await setDocuNetDocumentStatusCore({...receipt,publishStatus:"ARCHIVED"});
      requireThat(result?.ok&&result.document?.revisionId===receipt.revisionId&&result.document.publishStatus==="ARCHIVED","CREATOR_UNCONFIRMED");
    }else{
      // Retire only new use of this exact version. Its active definition must
      // remain readable by the owners of already issued, pinned documents.
      const [def]=await restRequest({table:"document_definitions",query:{code:"eq."+d.code,limit:1,
        select:"id,code,active,template_version,updated_at,field_schema"}});
      const layout=def?.field_schema?.layout;
      requireThat(def?.active&&def.updated_at&&layout?.creator===row.id&&def.template_version===receipt.version,"DOCUMENT_CHANGED_RELOAD");
      const at=new Date(Math.max(Date.now(),Date.parse(def.updated_at)+1)).toISOString();
      const fields={...def.field_schema,layout:{...layout,release:{...layout.release,withdrawnAt:at}}};
      const rows=await restRequest({table:"document_definitions",method:"PATCH",prefer:"return=representation",
        query:{id:"eq."+def.id,active:"eq.true",updated_at:"eq."+def.updated_at,template_version:"eq."+receipt.version},
        body:{field_schema:fields,updated_at:at}});
      requireThat(rows?.length===1&&rows[0].field_schema?.layout?.release?.withdrawnAt===at,"DOCUMENT_CHANGED_RELOAD");
    }
  }catch(e){
    await write(owner,lock,row.status,row.payload);throw e;
  }
  return write(owner,lock,"PUBLISHED",{...row.payload,flow});
}

// Wix job only, never accepted as a CREATOR_REQUEST action. Resolve current
// identities and permissions from staff records, without a browser session.
export async function runDocumentReleaseSchedule(){
  const rows=await restRequest({table,query:{...privateRows,"payload->flow->>state":"eq.SCHEDULED",
    "payload->flow->>runAt":"lte."+today(),status:"in.(DRAFT,STAGED)",select:"*",order:"updated_at.asc,id.asc",limit:20}});
  const counts={published:0,failed:0};
  for(const row of rows){
    const p=row.payload;
    if(row.active!==false||p?.source!==source||p.flow?.state!=="SCHEDULED"||!uuid(row.id)||
      row.member_id!==p.flow?.author||!p.flow.runAt||p.flow.runAt>today())continue;
    try{
      const d=normalize(included(p.design),true);
      requireThat(row.status===(publications.includes(d.kind)?"STAGED":"DRAFT"),"CREATOR_REVIEW_STATE");
      const author=await checkedProfile(row.member_id,peer=>destinationAccess(peer,d.kind));
      await dispatch(row,"PUBLISH",d,author,true);
      counts.published++;
    }catch(_){
      counts.failed++;
      // A stale job can never undo a cancellation, a concurrent dispatch or a
      // successful publication. A live failure must be reviewed before retry.
      const failed=recordEvent({...p.flow,state:"APPROVED",runAt:""},"RELEASE_FAILED",row.member_id,"",{scheduled:true});
      try{await write(row.member_id,row,row.status,{...p,flow:failed});}
      catch(error){if(error.message!=="DOCUMENT_CHANGED_RELOAD")throw error;}
    }
  }
  if(counts.failed)throw Error("CREATOR_SCHEDULE_FAILED");
  return counts;
}
