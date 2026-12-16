import { reviewEditions, requireReviewedEditions } from "backend/SKANDI_CORE/documentTranslations";
import { letterhead, translateDesign, bookingSources, validateCondition, resolveBookingSections } from "backend/SKANDI_CORE/documentEditions";
// Authoring sources only. Never expose a draft as a public Careers template.
// Each destination remains authoritative for versions, permissions and delivery.
import { randomUUID } from "crypto";
import { normalizeRichHtml, richPlainText } from "backend/SKANDI_CORE/documentRich";
import { policyCreatorSessionCore, previewPolicyPdfCore } from "backend/SKANDI_CORE/policyControl";
import { publishCreatorDefinitionCore } from "backend/SKANDI_CORE/documentControl";
import { buildForm, activeMappings, editableDefinition } from "backend/SKANDI_CORE/documentForms";
import { renderDocumentPdf } from "backend/SKANDI_CORE/documentPdf";
import { restRequest, storageUploadBase64Object } from "backend/SKANDI_CORE/supabaseServer";
import { getDocuNetAdminBootstrapCore, createDocuNetUploadCore, finalizeDocuNetUploadCore,
  getDocuNetRevisionHistoryCore, setDocuNetDocumentStatusCore } from "backend/SKANDI_CORE/docuNet";

const table="document_templates", source="SKANDI_CREATOR_V1";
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
        const original=sections[i]||{},rich=s.bodyHtml===undefined?null:normalizeRichHtml(text(s.bodyHtml,200000));
        return {title:original.format==="paragraph"?"":text(s.title,200,strict),body:text(rich===null?s.body:richPlainText(rich),60000,strict),
          ...(rich===null?{}:{bodyHtml:rich}),...blockFormat(original),...(original.when?{when:original.when}:{}),...(original.depth!==undefined?{depth:original.depth}:{})};
      })};
  }
  return {issuerDetails:head,style,language,translations};
}
function blockFormat(s){return ["heading","paragraph","break"].includes(s.format)?{format:s.format}:{};}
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
  const branded=hierarchy||kind==="AGREEMENT"||d.brand!==undefined;
  let priorDepth=0;
  const cleanSections=sections.map((s,i)=>{
    const depth=s.depth??0;
    requireThat(!hierarchy||(Number.isInteger(depth)&&depth>=0&&depth<=11&&depth<=(i?priorDepth+1:0)),"CREATOR_SECTION_DEPTH");
    priorDepth=depth;
    const rich=s.bodyHtml!==undefined?normalizeRichHtml(text(s.bodyHtml,200000)):null;
    const body=text(rich===null?s.body:richPlainText(rich),60000,strict);
    if(s.when)requireThat(booking&&!d.signature,"CREATOR_CONDITION");
    return {title:text(s.title,200,strict&&s.format!=="paragraph"),...blockFormat(s),body,...(s.when?{when:validateCondition(s.when,strict)}:{}),...(rich===null?{}:{bodyHtml:rich}),...(hierarchy&&s.depth!==undefined?{depth}:{})};
  });
  const brand=d.brand||"travels",footerStyle=d.footerStyle||"standard";
  requireThat(!branded||(["travels","group","altea","riaintra","eos","collection","club","store","voy"].includes(brand)&&["standard","group","minimal"].includes(footerStyle)),"CREATOR_LETTERHEAD");
  const letterhead=branded&&(d.brand!==undefined||!strict)?{brand,footerStyle,contact:text(d.contact,300),footerText:text(d.footerText,500),
    recipient:text(d.recipient,240),reference:text(d.reference,80),classification:text(d.classification,60),...(!manual?{}:{confidential:d.confidential===true})}:{};

  const cleanFields=fields.map(f=>{
    const type=f.type,origin=f.source||"",audience=f.audience;
    requireThat(["date","string","integer","number","boolean","choice"].includes(type)&&
      ["staff","customer"].includes(audience)&&(!origin||typeof origin==="string"&&Object.hasOwn(bookingSources,origin))&&
      ([2,3,4,6,8,9,12].includes(f.width)),"DOCUMENT_FIELD_CONFIGURATION_INVALID");
    requireThat((!origin||(booking&&type==="string"&&audience==="staff"))&&
      (audience!=="customer"||booking&&kind==="FORM"),"DOCUMENT_FIELD_CONFIGURATION_INVALID");
    requireThat(Array.isArray(f.options||[])&&(f.options||[]).length<=40);
    return {key:text(f.key,65,true),group:text(f.group,100),label:text(f.label,120,strict),width:f.width,
      box:!origin&&type==="string"&&["long","signature"].includes(f.box)?f.box:"standard",source:origin,type,audience,required:f.required===true,maxLength:origin?240:Number(f.maxLength||500),
      options:(f.options||[]).map(v=>text(v,100))};
  });
  requireThat(!manual || kind==="BLANK" || !fields.length);
  const editions=editionSettings(d,cleanSections,cleanFields,strict);
  const signature=d.signature===true,approval=d.approval===true;
  if(strict){
    requireThat(manual&&kind!=="BLANK"?sections.length:fields.length,"CREATOR_EMPTY");
    if(booking)requireThat(cleanFields.some(f=>f.audience==="customer"||f.source),"CREATOR_RECIPIENT");
    if(signature)requireThat(booking&&cleanFields.some(f=>f.audience==="customer")&&!cleanFields.some(f=>f.source),"DOCUMENT_SIGNER_REQUIRED");
    if(["CONFIRMATION","INVOICE"].includes(kind))requireThat(cleanFields.some(f=>f.source==="reference"),"CREATOR_RECIPIENT");
    if(fields.length)for(const language of [editions.language,...Object.keys(editions.translations)])buildForm(translateDesign({...editions,fields:cleanFields},language).fields,{customer_instance_access:booking?"SECURE_MEMBER_OR_ACCESS_CODE":"NONE"},[]);
  }
  const dnet=manual?{services:scope(d.services),markets:scope(d.markets),audiences:scope(d.audiences),
    effectiveDate:text(d.effectiveDate,10),requiresAcknowledgement:d.requiresAcknowledgement===true,
    revision:text(d.revision,40,strict)}:{};
  if(manual&&strict)requireThat(/^\d{1,6}\.\d{1,6}$/.test(dnet.revision),"CREATOR_VERSION");
  return {kind,title,code,booking,signature,approval,...header,...editions,...letterhead,...(hierarchy?{toc:d.toc===true}:{}),sections:cleanSections,fields:cleanFields,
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
  if(!Object.keys(design.translations||{}).length)return;
  const seen=new Set();
  design.sections.forEach((s,i)=>{
    const key=source.sections[i]?.reviewId;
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
function summary(r){
  return {id:r.id,title:r.title,code:r.entity_id,status:r.status,updatedAt:r.updated_at,
    translationStatus:r.payload?.translationStatus||r.translationStatus||{},
    owner:r.payload?.design?.owner||r.owner||"",language:r.payload?.design?.language||r.language||"en",
    kind:r.payload?.design?.kind||r.kind,version:r.payload?.receipt?.version||r.version};
}
function detail(r){return {...summary(r),revising:!!r.payload.previous,translationReview:reviewInfo(r.payload,r.status==="PUBLISHED"),design:r.payload.design,receipt:r.payload.receipt||null};}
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
  const body={member_id:key,title:payload.design.title,entity_id:payload.design.code||null,active:false,
    updated_at,status,payload:{...payload,translationStatus,source}};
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
  return {creator:id,language:d.language,translations:d.translations,style:d.style,title:d.title,kind:d.kind,booking:d.booking,sections:d.sections,
    letterhead:{...d.issuerDetails,registeredContact:d.issuerDetails?.contact,brand:d.brand||"travels",footerStyle:d.footerStyle||"standard",contact:d.contact||d.issuerDetails?.contact,
      footerText:d.footerText,recipient:d.recipient,reference:d.reference,classification:d.classification,owner:d.owner,
      confidential:d.confidential===true||d.style==="record"},
    ...(d.toc===true?{toc:true}:{}),
    ...(d.completedBy!==undefined?{header:{completedBy:d.completedBy,instructions:d.instructions,returnTo:d.returnTo,confidential:d.confidential}}:{}),
    grid:Object.fromEntries(d.fields.map(f=>[f.key,{group:f.group,width:f.width,box:f.box}]))};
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
  const args=lang=>pdfInput(translateDesign(d,lang),id,preview,member);
  // DocuNet stores one verified binary per revision. Keep every language in
  // that binary so every recipient reviews the exact same version and hash.
  const editions=preview?[]:Object.keys(d.translations||{}).map(args);
  return renderDocumentPdf({...args(language),editions});
}
async function stage(d,id,previous){
  const file=await pdf(d,id),requestId="creator-"+randomUUID();
  const metadata={...previous,documentCode:d.code,title:d.title,revision:d.revision,category:d.category,owner:d.owner,
    documentType:d.kind,services:d.services,markets:d.markets,audiences:d.audiences,effectiveDate:d.effectiveDate,
    requiresAcknowledgement:d.requiresAcknowledgement,searchText:d.sections.map(s=>s.title+" "+s.body).join("\n")};
  const session=await createDocuNetUploadCore({requestId,metadata,file:{name:file.fileName,size:file.size,type:"application/pdf"}});
  requireThat(session.requestId===requestId&&session.bucket==="docunet-controlled"&&session.path,"CREATOR_UNCONFIRMED");
  const result=await storageUploadBase64Object({bucket:session.bucket,path:session.path,dataBase64:file.base64,
    mimeType:"application/pdf",upsert:false});
  requireThat(result.ok&&result.sizeBytes===file.size&&result.path===session.path,"CREATOR_UNCONFIRMED");
  const draft=await finalizeDocuNetUploadCore({requestId});
  requireThat(draft?.ok&&draft.status==="DRAFT"&&draft.documentId&&draft.revisionId,"CREATOR_UNCONFIRMED");
  const h=await getDocuNetRevisionHistoryCore({documentId:draft.documentId});
  const current=h.revisions.find(r=>r.current);
  requireThat(current&&h.updatedAt&&h.revisions.some(r=>r.revisionId===draft.revisionId&&r.revision===d.revision&&r.status==="DRAFT"),
    "CREATOR_UNCONFIRMED");
  return {destination:"DocuNet Administration",version:d.revision,documentId:draft.documentId,revisionId:draft.revisionId,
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
  return {destination:"DocuNet",version,documentId,revisionId,expectedRevisionId:revisionId,expectedUpdatedAt:verified.updatedAt};
}
async function publishTemplate(row,d){
  const target=row.payload.target;
  requireThat(target,"CREATOR_CODE");
  for(const lang of [d.language,...Object.keys(d.translations)])await pdf(d,row.id,true,false,lang); // Check all layout text with the actual renderer before activation.
  const mappings=await activeMappings(d.code);
  requireThat(!mappings.some(m=>m.required),"CREATOR_MAPPING_REQUIRED");
  const r=await publishCreatorDefinitionCore({...target,code:d.code,title:d.title,category:d.category,owner:d.owner,
    fields:d.fields,requirements:{signature:d.signature,approval:d.approval},reason:"Published from Document Creator "+row.id},layout(d,row.id));
  requireThat(r?.ok&&r.definition?.code===d.code&&r.definition.template_version&&r.definition.active===true,"CREATOR_UNCONFIRMED");
  return {destination:"Document Control",version:r.definition.template_version,code:d.code};
}
export async function documentCreatorCore({action,input={}}={}){
  const {session,skId}=await policyCreatorSessionCore();
  const keys=[...(session.permissionKeys||[]),...(session.profile?.permissionKeys||[])].map(k=>String(k).toLowerCase());
  const caps={manual:session.apps?.some(a=>a?.id==="docunet-admin")===true,
    template:session.isSystemAdmin===true||keys.some(k=>["*","all","documents.manage"].includes(k))};
  if(action==="POLICY_PREVIEW")return {file:await previewPolicyPdfCore(input)};
  if(action==="DRAFT_PDF"){
    const draft=normalize(input.design);
    access(draft,caps);
    if(input.id){const saved=await read(input.id,skId,caps);requireThat(saved.status==="DRAFT"&&saved.updated_at===input.updatedAt,"DOCUMENT_CHANGED_RELOAD");}
    requireThat(draft.sections.length||draft.fields.length,"CREATOR_EMPTY");
    const design={...draft,code:draft.code||"DRAFT",revision:draft.revision||"1.0"};
    if(input.sample!==undefined){
      // Render directly without loading a booking, creating a document or persisting test values.
      const values=input.sample;
      requireThat(draft.booking&&!draft.signature&&values&&typeof values==="object"&&!Array.isArray(values)&&
        Object.entries(values).every(([key,v])=>Object.hasOwn(bookingSources,key)&&typeof v==="string"&&v.length<=240&&!/[\u0000-\u001f]/.test(v)),"CREATOR_CONDITION");
      const args=pdfInput(translateDesign(design,input.language),"preview",true,true);
      args.layout=resolveBookingSections(args.layout,values);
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
    const [listing,admin]=await Promise.allSettled([
      restRequest({table,query:{...who(skId),select:"id,title,entity_id,status,updated_at,kind:payload->design->>kind,owner:payload->design->>owner,language:payload->design->>language,translationStatus:payload->translationStatus,version:payload->receipt->>version",
        order:"updated_at.desc",limit:500}}),
      caps.manual?getDocuNetAdminBootstrapCore():Promise.resolve({categories:[]})
    ]);
    const rows=listing.value,categories=admin.value?.categories;
    return {caps,translationCenter:true,bookingSources,formHeadings:true,editions:true,manualLetterhead:true,richSections:true,actualPreview:true,draftsUnavailable:!Array.isArray(rows),categoriesUnavailable:!Array.isArray(categories),
      categories:Array.isArray(categories)?categories.filter(c=>c.active===true).map(c=>c.title):[],
      rows:Array.isArray(rows)?rows.map(summary).filter(r=>publications.includes(r.kind)?caps.manual:caps.template):[]};
  }
  if(action==="SAVE"){
    const d=normalize(input.design);
    access(d,caps);
    const row=input.id?await read(input.id,skId,caps):null;
    if(row)requireThat(row.status==="DRAFT"&&input.updatedAt===row.updated_at,"DOCUMENT_CHANGED_RELOAD");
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
    const approve=input.approveLanguages||[];
    requireThat(!approve.length||input.confirmed===true,"DOCUMENT_TRANSLATION_REVIEW");
    const {reviews}=reviewEditions(d,existing?.reviews,approve,skId);
    return {row:detail(await write(skId,row,"DRAFT",{...existing,design:d,target:binding,reviews}))};
  }
  const row=await read(input.id,skId,caps);
  if(action==="OPEN")return {row:detail(row)};
  requireThat(row.updated_at===input.updatedAt,"DOCUMENT_CHANGED_RELOAD");
  const selected=included(row.payload.design);
  const d=normalize(selected,true),manual=publications.includes(d.kind);
  if(action==="PDF")return {file:await pdf(d,row.id,true,input.customerCopy===true,input.language)};
  if(action==="REVISE"){
    requireThat(row.status==="PUBLISHED","DOCUMENT_CHANGED_RELOAD");
    const previous=row.payload.receipt;
    if(manual){
      const [major,minor]=d.revision.split(".");
      d.revision=major+"."+(Number(minor)+1);
    }
    const design=normalize(row.payload.design);
    identifySections(design,row.payload.design);
    if(manual)design.revision=d.revision;
    // Only a real published predecessor may provide a legacy review baseline.
    const reviews=row.payload.reviews??reviewEditions(design,{},Object.keys(d.translations),"",true).reviews;
    return {row:detail(await write(skId,null,"DRAFT",{design,reviews,previous,target:await target(d,row)}))};
  }
  requireThat(input.confirmed===true&&(
    (action==="STAGE"&&manual&&row.status==="DRAFT")||
    (action==="PUBLISH"&&row.status===(manual?"STAGED":"DRAFT"))),"DOCUMENT_CHANGED_RELOAD");
  // Staged manuals already have a verified immutable PDF. Do not re-author it.
  if(row.status==="DRAFT")requireReviewedEditions(selected,row.payload.reviews);
  const lock=await write(skId,row,"PROCESSING",row.payload);
  let receipt;
  try{
    receipt=action==="STAGE"?await stage(d,row.id,row.payload.previous):
      manual?await publishManual(row.payload.receipt):await publishTemplate(row,d);
  }catch(e){
    // Destination writes have independent code and revision guards. Restore the
    // editable source, never report success from the draft write alone.
    await write(skId,lock,row.status,row.payload);
    throw e;
  }
  return {row:detail(await write(skId,lock,action==="STAGE"?"STAGED":"PUBLISHED",{...row.payload,receipt}))};
}
