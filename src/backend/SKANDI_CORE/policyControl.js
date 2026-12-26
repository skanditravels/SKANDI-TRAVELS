import { replacementKey, readReplacement, listReplacements, dueReplacements, writeReplacement } from "backend/SKANDI_CORE/documentPolicyRevisions";
import { policyContentLinks, verifyContentLinks } from "backend/SKANDI_CORE/documentContent";
import { distributionReport } from "backend/SKANDI_CORE/documentDistribution";
import { uniformPolicyLinkedCore } from "backend/SKANDI_CORE/uniform";
import { SITE_MAP } from "public/siteMap";
import { checkedProfile, recordEvent, publicFlow, requireRelease, reviewNote, releaseDate, reviewTransition, scheduleRelease } from "backend/SKANDI_CORE/documentWorkflow";
import { reviewEditions, requireReviewedEditions } from "backend/SKANDI_CORE/documentTranslations";
import { documentLanguage, policyEdition, policyLabel, letterhead } from "backend/SKANDI_CORE/documentEditions";
// /src/backend/SKANDI_CORE/policyControl.js
// V12 canonical Policy Control + internal legal read model.

import { checkSectionReferences, normalizeRichHtml } from "backend/SKANDI_CORE/documentRich";
import { generatePolicyFile, policyFileUrl, renderPolicyPdf } from "backend/SKANDI_CORE/documentPdf";
import { restRequest } from "backend/SKANDI_CORE/supabaseServer";
import { requireStaffPortalSessionCore } from "backend/SKANDI_CORE/staffAuth";

const POLICY="legal_policies", REVISIONS="legal_policy_revisions";
// Registry reads are intentionally lightweight. Full sections/content are fetched on document selection.
const POLICY_REGISTRY_COLUMNS="edition_index:sections->0->editions->index,policy_id,document_id,title,slug,scope,brand,public_type,status,category,summary,effective_date,review_mode,review_interval_months,review_date,owner,approved_by_sk_id,approved_by_name,version,pdf_file_url,pdf_file_name,pdf_status,pdf_error,source_pdf_name,acknowledgement_required,featured,active,sort_order,published_at,updated_at";
const REVISION_HISTORY_COLUMNS="revision_id,policy_id,action,version_from,version_to,change_summary,created_by_sk_id,created_by_name,created_at";
const STATUSES=new Set(["Draft","In Review","Approved","Published","Archived","Superseded","Deleted"]);
const SCOPES=new Set(["external","internal"]);
const BRANDS=new Set(["SKANDI TRAVELS","ALTEA"]);
const REVIEW=new Set(["none","months","custom"]);
const clean=(v,n=5000)=>String(v??"").trim().slice(0,n);
const arr=v=>Array.isArray(v)?v:[];
const lower=v=>clean(v,300).toLowerCase();
const slug=v=>clean(v,180).toLowerCase().replace(/&/g," and ").replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"").slice(0,120);
const uid=p=>`${p}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,10)}`.toUpperCase();
const first=v=>Array.isArray(v)&&v.length?v[0]:null;
function values(session={}){const p=session.profile||{};return [...arr(session.permissionKeys),...arr(session.permissions),...arr(session.allowedApps),...arr(session.permissionGroups),...arr(session.apps),...arr(p.permissionKeys),...arr(p.allowedApps),...arr(p.permissionGroups)].map(x=>lower(typeof x==="string"?x:(x?.id||x?.key||x?.permission))).filter(Boolean)}
function checkPolicyAccess(s){
  const k=new Set(values(s));
  if(!(s.isSystemAdmin===true||s.canManage===true||k.has("*")||k.has("all")||k.has("policies")||
    k.has("policy-control")||k.has("policy.manage")||k.has("legal.manage")))throw Error("POLICY_CONTROL_ACCESS_REQUIRED");
}
async function staff(write=false){
  const s=await requireStaffPortalSessionCore();
  if(write)checkPolicyAccess(s);
  return s;
}
// Internal only. Check the same policy permission for interactive and scheduled work.
export function policyCreatorAccessCore(session){
  checkPolicyAccess(session);
  if(/^read[_-]only$/.test(lower(session.permissionPreset))||!actor(session).skId)throw Error("POLICY_CONTROL_ACCESS_REQUIRED");
  return {session,skId:actor(session).skId};
}
export async function policyCreatorSessionCore(){
  return policyCreatorAccessCore(await staff(true));
}
function actor(s={}){const p=s.profile||{},a=s.staff||{};return{skId:clean(s.skId||a.skId||p.skId||p.sk_id,40).toUpperCase(),name:clean(s.displayName||a.displayName||a.name||p.displayName||p.name||"Staff",180)}}
function sanitizeHtml(v){return normalizeRichHtml(String(v||""),true)}
function sections(items,depth=0){if(depth>3)return[];return arr(items).slice(0,150).map(i=>({id:clean(i?.id,80)||uid("SEC"),title:clean(i?.title,300)||"Untitled Section",bodyHtml:sanitizeHtml(i?.bodyHtml||i?.body_html||""),children:sections(i?.children,depth+1)}))}
function flatten(items,p=[]){const out=[];arr(items).forEach((i,n)=>{const path=[...p,n+1],number=path.join("."),entry={id:i.id,number,label:path.length===1?`${number}.`:number,depth:path.length-1,anchor:`section-${number.replace(/\./g,"-")}`,title:i.title,bodyHtml:i.bodyHtml};out.push(entry,...flatten(i.children,path))});return out}
function plain(v){return clean(String(v||"").replace(/<br\s*\/?>/gi,"\n").replace(/<\/(p|li)>/gi,"\n").replace(/<[^>]+>/g," ").replace(/&nbsp;/gi," ").replace(/&amp;/gi,"&").replace(/\s{2,}/g," "),100000)}
function doc(intro,ss){const f=flatten(ss),body=[intro,...f.map(i=>`<section id="${i.anchor}"><h${Math.min(6,2+i.depth)}>${i.label} ${i.title}</h${Math.min(6,2+i.depth)}>${i.bodyHtml}</section>`)].join("");return{toc:f.map(({id,number,label,depth,anchor,title})=>({id,number,label,depth,anchor,title})),bodyHtml:body,bodyPlainText:[plain(intro),...f.map(i=>`${i.label} ${i.title}\n${plain(i.bodyHtml)}`)].filter(Boolean).join("\n\n")}}
function hash(v){let h=2166136261,s=JSON.stringify(v);for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}return`fnv1a-${(h>>>0).toString(16).padStart(8,"0")}`}
function map(r={}){return{
  ...(Object.hasOwn(r,"original_language")?{languages:[r.original_language||"en",...Object.keys(r.edition_index||{})]}:{}),...(r.review_state?{reviewState:r.review_state,remindedOn:r.reminded_on,baseVersion:r.base_version,lastAction:r.last_action,reviewer:r.reviewer,due:r.due,runAt:r.run_at}:{}),_id:r.policy_id,policyId:r.policy_id,documentId:r.document_id,title:r.title,slug:r.slug,scope:r.scope,brand:r.brand,publicType:r.public_type||"custom",status:r.status,category:r.category,summary:r.summary,introductionHtml:r.introduction_html,sections:r.sections||[],toc:r.toc||[],bodyHtml:r.body_html||"",bodyPlainText:r.body_plain_text||"",effectiveDate:r.effective_date||"",reviewMode:r.review_mode||"none",reviewIntervalMonths:r.review_interval_months,reviewDate:r.review_date||"",owner:r.owner,approvedBySkId:r.approved_by_sk_id||"",approvedByName:r.approved_by_name||"",version:r.version,pdfUrl:"",pdfFileName:r.pdf_file_name||"",pdfStatus:r.pdf_status||"pending",pdfError:r.pdf_error||"",sourcePdfName:r.source_pdf_name||"",acknowledgementRequired:r.acknowledgement_required===true,featured:r.featured===true,active:r.active===true,sortOrder:Number(r.sort_order||999),publishedAt:r.published_at||"",updatedAt:r.updated_at||"",route:(r.scope==="external"?SITE_MAP.policies:SITE_MAP.internalPolicies)+"?slug="+encodeURIComponent(r.slug)}}
function reviewSummary(rows=[]){const now=Date.now(),soon=now+31*86400000;let overdue=0,dueSoon=0;for(const r of rows){const t=Date.parse(r.review_date||"");if(Number.isFinite(t)){if(t<now)overdue++;else if(t<=soon)dueSoon++}}return{overdue,dueSoon}}
async function listRows(filters={}){let q={select:POLICY_REGISTRY_COLUMNS+",original_language:sections->0->editions->>language,review_state:sections->0->editions->flow->>state,reviewer:sections->0->editions->flow->>reviewer,due:sections->0->editions->flow->>due,reminded_on:sections->0->editions->flow->>remindedOn,run_at:sections->0->editions->flow->>runAt",deleted_at:"is.null",order:"sort_order.asc,title.asc",limit:500};if(filters.scope&&filters.scope!=="all")q.scope=`eq.${filters.scope}`;if(filters.status&&filters.status!=="all")q.status=`eq.${filters.status}`;let rows=await restRequest({table:POLICY,query:q});
if(!q.status||["eq.Draft","eq.In Review","eq.Approved"].includes(q.status)){
  const pending=await listReplacements();
  rows=rows.concat(pending.filter(r=>(!q.status||q.status==="eq."+r.status)&&(!q.scope||q.scope==="eq."+r.scope)));
}
const s=lower(filters.search);if(s)rows=rows.filter(r=>[r.title,r.document_id,r.slug,r.brand,r.category,r.summary].join(" ").toLowerCase().includes(s));return rows}
async function revision(action,before,after,who,summary="",details={},revisionId=uid("REV")){await restRequest({table:REVISIONS,method:"POST",body:{revision_id:revisionId,policy_id:after?.policy_id||before?.policy_id,action,version_from:before?.version||null,version_to:after?.version||null,change_summary:clean(summary,2000),changed_fields:details,previous_snapshot:before||{},snapshot:after||{},created_by_sk_id:who.skId||null,created_by_name:who.name||null},prefer:"return=minimal"})}
function attachEditions(ss,p,existing){
  const old=existing?.sections?.[0]?.editions;
  if(!p.editions&&!old)return ss;
  if(!ss.length||!p.editions)throw new Error("POLICY_RELOAD_EDITIONS");
  const {language="en",translations={},letterhead:head}=p.editions;
  const valid=["en","sv","no","da","fi"],root={language,translations:{},index:{},
    letterhead:letterhead({...head,brand:p.brand==="ALTEA"?"ALTEA":"TRAVELS"},true)};
  if(!valid.includes(language)||JSON.stringify(translations).length>750000)throw new Error("POLICY_LANGUAGE_INVALID");
  const source=flatten(ss);
  const hasBody=html=>plain(html)||/<img\b/i.test(html);
  if(Object.keys(translations).length&&new Set(source.map(s=>s.id)).size!==source.length)
    throw new Error("POLICY_RELOAD_EDITIONS");
  for(const [key,t] of Object.entries(translations)){
    if(!valid.includes(key)||key===language||!t)throw new Error("POLICY_LANGUAGE_INVALID");
    const local=sections(t.sections);
    const target=flatten(local);
    if(!target.length||target.length!==source.length||target.some((s,i)=>s.id!==source[i].id||s.number!==source[i].number))
      throw new Error("POLICY_TRANSLATION_INCOMPLETE");
    // Unlike source headings, incomplete translated headings must stay empty.
    const align=(items,original,base)=>items.forEach((item,i)=>{
      item.title=clean(original[i].title,300);
      if(!hasBody(base[i].bodyHtml))item.bodyHtml="";
      if(item.children.length)align(item.children,original[i].children,base[i].children);
    });
    align(local,t.sections,ss);
    const title=clean(t.title,300),summary=clean(p.summary,8000)?clean(t.summary,8000):"";
    root.translations[key]={title,summary,introductionHtml:hasBody(sanitizeHtml(p.introductionHtml))?sanitizeHtml(t.introductionHtml):"",sections:local};
    root.index[key]={title,summary:summary.slice(0,3000)};
  }
  if(p.editions.shared?.length)policyContentLinks(root,p.editions.shared,source.map(s=>s.id));
  ss[0].editions=root;
  return ss;
}
function toDb(input={},who,existing=null){const p=input.policy||input;const ss=attachEditions(sections(p.sections),p,existing),built=doc(sanitizeHtml(p.introductionHtml),ss),status=STATUSES.has(p.status)?p.status:(existing?.status||"Draft"),scope=SCOPES.has(p.scope)?p.scope:"external",brand=BRANDS.has(p.brand)?p.brand:"SKANDI TRAVELS";const id=clean(p._id||p.policyId||existing?.policy_id,100)||uid("POL");const documentId=clean(p.documentId||existing?.document_id,120);const title=clean(p.title,300);if(!documentId||!title)throw new Error("POLICY_REQUIRED_FIELDS");return{policy_id:id,document_id:documentId,title,slug:slug(p.slug||title),scope,brand,public_type:clean(p.publicType||"custom",60)||null,status,category:clean(p.category||"Legal",120),summary:clean(p.summary,8000),introduction_html:sanitizeHtml(p.introductionHtml),sections:ss,toc:built.toc,body_html:built.bodyHtml,body_plain_text:built.bodyPlainText,effective_date:clean(p.effectiveDate,10)||null,review_mode:REVIEW.has(p.reviewMode)?p.reviewMode:"none",review_interval_months:p.reviewMode==="months"?Math.max(1,Math.min(120,Number(p.reviewIntervalMonths)||12)):null,review_date:clean(p.reviewDate,10)||null,owner:clean(p.owner||"Legal / Compliance",180),approved_by_sk_id:clean(p.approvedBySkId||who.skId,40)||null,approved_by_name:clean(p.approvedByName||who.name,180)||null,version:clean(p.version||existing?.version||"1.0",30),content_hash:hash({title,ss,built}),pdf_status:existing?.pdf_status||"pending",pdf_file_url:existing?.pdf_file_url||null,pdf_file_name:existing?.pdf_file_name||null,pdf_generated_at:existing?.pdf_generated_at||null,pdf_error:existing?.pdf_error||null,source_pdf_name:clean(p.sourcePdfName||existing?.source_pdf_name,240)||null,acknowledgement_required:p.acknowledgementRequired===true,featured:p.featured===true,active:p.active===true,sort_order:Math.max(0,Number(p.sortOrder)||999),updated_at:new Date().toISOString(),updated_by_sk_id:who.skId||null,updated_by_name:who.name||null}}
function policyDesign(row){
  const root=row.sections[0].editions;
  return {kind:"POLICY",language:root.language,title:row.title,summary:row.summary,introductionHtml:row.introduction_html,
    sections:row.sections,translations:root.translations};
}
function previousReviews(row){
  const root=row?.sections?.[0]?.editions;
  if(!root)return {};
  if(root.reviews)return root.reviews;
  // Approved text published before the center existed is a comparison baseline.
  return row.status==="Published"&&row.active?
    reviewEditions(policyDesign(row),{},Object.keys(root.translations),"",true).reviews:{};
}
function checkPolicyLinks(row){
  const translations=row.sections?.[0]?.editions?.translations||{};
  for(const edition of [row,...Object.values(translations)]){
    const targets=flatten(edition.sections).map(s=>({anchor:"ref-"+s.id,bodyHtml:s.bodyHtml}));
    checkSectionReferences(targets,edition.introduction_html||edition.introductionHtml);
  }
}
function checkPolicyEditions(row){
  checkPolicyLinks(row);
  if(row.sections?.[0]?.editions)requireReviewedEditions(policyDesign(row),previousReviews(row));
}
function reviewPolicy(body,before,input,who,session){
  if(body.status==="Published"||body.active)checkPolicyLinks(body);
  const root=body.sections?.[0]?.editions;
  if(!root)return;
  const approve=input.approveLanguages||[];
  if(approve.length&&(!who.skId||lower(session.permissionPreset)==="read-only"||input.confirmTranslation!==true))
    throw Error("POLICY_CONTROL_ACCESS_REQUIRED");
  const design=policyDesign(body);
  root.reviews=reviewEditions(design,previousReviews(before),approve,who.skId).reviews;
  // Saving a published policy may immediately change its public or internal page.
  if(body.status==="Published"||body.active)requireReviewedEditions(design,root.reviews);
}
async function withPdf(row,reader=false,requested) {
  const selected=policyEdition(row,requested),policy=map(selected);
  if(!reader){
    const {reviews,flow,...editions}=row.sections?.[0]?.editions||{language:"en",translations:{}};
    policy.editions=editions;
    if(flow)policy.releaseFlow=publicFlow(flow);
    if(row.replacement){
      const {key,id,version,lock}=row.replacement;
      policy._id=policy.policyId=key;
      policy.replacement={policyId:id,version,processing:lock==="PROCESSING"};
    }
    policy.reviewAuthor=flow?.author||row.updated_by_sk_id||row.created_by_sk_id;
    if(Object.keys(editions.translations).length)
      policy.translationReview=reviewEditions(policyDesign(row),previousReviews(row)).report;
  }
  policy.language=selected.language;
  policy.languages=selected.languages;
  policy.letterhead=selected.letterhead;
  if(reader){
    try{policy.currentPdf=await renderPolicyPdf(selected);}
    catch(_){policy.downloadError=true;}
  }
  policy.pdfUrl=await policyFileUrl(row);
  return policy;
}
function policyVersion(before,expected) {
  if (!before || before.deleted_at || !expected || before.updated_at!==expected) throw new Error("POLICY_CHANGED_RELOAD");
  return {policy_id:"eq."+before.policy_id,updated_at:"eq."+before.updated_at,deleted_at:"is.null"};
}
export async function getPolicyControlBootstrapCore(){const s=await staff(true),rows=await listRows();return{ok:true,editions:true,translationCenter:true,releaseWorkflow:true,revisionManagement:true,distribution:true,profile:actor(s),policies:rows.map(map),reviewSummary:reviewSummary(rows)}}
export async function listPolicyDocumentsCore(filters={}){await staff(true);const rows=await listRows(filters);return{ok:true,policies:rows.map(map),reviewSummary:reviewSummary(rows)}}
export async function getPolicyDocumentCore(input={}){
  const session=await staff(true),id=clean(input._id||input.policyId,100);
  if(replacementKey(id))policyCreatorAccessCore(session);
  const row=replacementKey(id)?await readReplacement(id):
    first(await restRequest({table:POLICY,query:{select:"*",policy_id:"eq."+id,limit:1}}));
  if(!row)throw Error("POLICY_NOT_FOUND");
  const revisions=await restRequest({table:REVISIONS,query:{select:REVISION_HISTORY_COLUMNS,
    policy_id:"eq."+row.policy_id,order:"created_at.desc",limit:100}});
  return {ok:true,policy:await withPdf(row),revisions};
}
export async function savePolicyDocumentCore(input={}){const s=await staff(true),who=actor(s),p=input.policy||input,id=clean(p._id||p.policyId,100);
if(replacementKey(id))return saveReplacement(input,p,s,await readReplacement(id,p.updatedAt));
const before=id?first(await restRequest({table:POLICY,query:{select:"*",policy_id:`eq.${id}`,limit:1}})):null;
const body=toDb(input,who,before);let rows;
if (id && !before) throw new Error("POLICY_CHANGED_RELOAD");
const query=before?policyVersion(before,p.updatedAt):null;
if(before)body.updated_at=policyStamp(before);
carryPolicyReview(body,before,who);
reviewPolicy(body,before,input,who,s);
const linked=body.sections?.[0]?.editions?.shared;
if(linked?.length)await verifyContentLinks(linked,before?.sections?.[0]?.editions?.shared);
if (before) {
  if (["document_id","scope","title","summary","introduction_html","content_hash","version","effective_date","brand"]
    .some(key=>before[key]!==body[key])) {
    Object.assign(body,{pdf_status:"pending",pdf_file_url:null,pdf_file_name:null,pdf_generated_at:null,pdf_error:null});
  }
  rows=await restRequest({table:POLICY,method:"PATCH",query,body});
}else{body.created_by_sk_id=who.skId||null;body.created_by_name=who.name||null;rows=await restRequest({table:POLICY,method:"POST",body})}const after=first(rows);
if(!after||after.policy_id!==body.policy_id||after.content_hash!==body.content_hash)throw new Error("POLICY_SAVE_NOT_CONFIRMED");
await revision(before?"SAVE":"CREATE",before,after,who,input.changeSummary);return{ok:true,policy:await withPdf(after),message:"Policy saved.",pdfWarning:after.pdf_status!=="ready"?"Generate a PDF from the saved policy when ready.":""}}
// Review metadata stays in the private part of the same versioned policy.
// policyEdition strips that envelope for all public and staff readers.
const policyFlow=row=>row?.sections?.[0]?.editions?.flow;
const policyStamp=row=>new Date(Math.max(Date.now(),Date.parse(row.updated_at)+1)).toISOString();
function policySnapshot(row){
  const saved=map(policyEdition(row));
  const root=row.sections?.[0]?.editions;
  return {...(row.replacement?{basedOn:row.replacement.stamp}:{}),title:saved.title,documentId:saved.documentId,slug:saved.slug,version:saved.version,scope:saved.scope,
    publicType:saved.publicType,brand:saved.brand,category:saved.category,owner:saved.owner,summary:saved.summary,
    introductionHtml:saved.introductionHtml,sections:saved.sections,acknowledgementRequired:saved.acknowledgementRequired,
    effectiveDate:saved.effectiveDate,reviewMode:saved.reviewMode,reviewDate:saved.reviewDate,
    reviewIntervalMonths:saved.reviewIntervalMonths,featured:saved.featured,sortOrder:saved.sortOrder,
    language:root?.language||"en",issuerDetails:root?.letterhead,translations:root?.translations||{}};
}
async function selectedPolicy(input){
  const id=clean(input.policyId,100);
  if(!id||!/^[-_a-z0-9]+$/i.test(id))throw Error("POLICY_NOT_FOUND");
  if(replacementKey(id)){
    const draft=await readReplacement(id,input.updatedAt);
    policyVersion(draft,input.updatedAt);
    if(draft.replacement.lock!=="DRAFT")throw Error("CREATOR_STILL_PROCESSING");
    return draft;
  }
  const row=first(await restRequest({table:POLICY,query:{select:"*",policy_id:"eq."+id,deleted_at:"is.null",limit:1}}));
  if(row?.policy_id!==id)throw Error("POLICY_NOT_FOUND");
  policyVersion(row,input.updatedAt);
  return row;
}
export async function policyDistributionCore(input,lookup){
  const {session,skId}=await policyCreatorSessionCore();
  const row=await selectedPolicy(input),design=policySnapshot(row),flow=policyFlow(row);
  const published=row.status==="Published"&&row.active===true,scheduled=flow?.state==="SCHEDULED";
  return distributionReport({
    design,channel:"policy",version:row.version,published,publishedAt:row.published_at,scheduled,pageAccess:session.pageAccess,
    closed:["Archived","Superseded","Deleted"].includes(row.status)||row.status==="Published"&&!published,
    fields:()=>{
      if(!row.title||!row.document_id||!row.slug||!row.version||!SCOPES.has(row.scope)||
        !(row.sections?.length||row.introduction_html))throw Error("POLICY_REQUIRED_FIELDS");
      if(row.replacement&&(!releaseDate(row.effective_date)||!newerVersion(row.version,row.replacement.version)))
        throw Error("CREATOR_RELEASE_DATE");
    },
    links:()=>checkPolicyLinks(row),lookup,
    translations:()=>{if(row.sections?.[0]?.editions)requireReviewedEditions(policyDesign(row),previousReviews(row));},
    approval:async()=>{
      if(flow?.required){
        if(!scheduled&&row.effective_date>new Date().toISOString().slice(0,10))throw Error("CREATOR_RELEASE_DATE");
        if(row.status!=="Approved"||row.active)throw Error("CREATOR_APPROVAL_REQUIRED");
        await requireRelease(flow,design,skId,policyCreatorAccessCore,session,scheduled);
      }
    },
    render:async languages=>{for(const language of languages)await renderPolicyPdf(policyEdition(row,language),true);},
    inspect:async()=>{
      const base=row.replacement?await liveBase(row):null;
      const rows=await restRequest({table:POLICY,query:{select:"policy_id,version,updated_at",
        slug:"eq."+row.slug,scope:"eq."+row.scope,deleted_at:"is.null",active:"eq.true",status:"eq.Published",limit:2}});
      const expected=published?row:base;
      if(expected?(rows.length!==1||rows[0].policy_id!==expected.policy_id||
          rows[0].version!==expected.version||rows[0].updated_at!==expected.updated_at):rows.length!==0)
        throw Error("CREATOR_BASE_CHANGED");
      return {state:published?"PUBLISHED":"READY"};
    },
    uniform:()=>uniformPolicyLinkedCore(row.document_id,row.version)
  });
}

async function policyHistoryEntry(row,id,prior){
  if(!id||!/^[-_a-z0-9]+$/i.test(id)||id.length>100)throw Error("POLICY_NOT_FOUND");
  const field=prior?"previous_snapshot":"snapshot";
  const r=first(await restRequest({table:REVISIONS,query:{select:"revision_id,policy_id,"+field,
    policy_id:"eq."+row.policy_id,revision_id:"eq."+id,limit:1}}));
  if(r?.revision_id!==id||r.policy_id!==row.policy_id||r[field]?.policy_id!==row.policy_id)
    throw Error("POLICY_NOT_FOUND");
  return r[field];
}
export async function comparePolicyRevisionCore(input){
  await policyCreatorSessionCore();
  const row=await selectedPolicy(input);
  const other=input.revisionId==="@published"&&row.replacement?
    await liveBase(row):await policyHistoryEntry(row,input.revisionId,input.prior===true);
  return {design:policySnapshot(other),current:policySnapshot(row),
    restorable:!!(row.active&&row.status==="Published"&&other.active&&other.status==="Published"&&
      other.version&&other.version!==row.version&&other.document_id===row.document_id&&other.scope===row.scope)};
}
function carryPolicyReview(body,before,who){
  const f=policyFlow(before);
  if(!f?.required)return;
  if(!["CHANGES","ARCHIVED"].includes(f.state)||body.status!=="Draft"||body.active||!body.sections?.[0]?.editions)
    throw Error("CREATOR_APPROVAL_REQUIRED");
  // Saving a returned draft makes its latest editor the author. A new review
  // must be requested even if the previous approver made the changes.
  body.sections[0].editions.flow={...f,author:who.skId,state:"CHANGES",fingerprint:null};
  body.approved_by_sk_id=null;body.approved_by_name=null;
}
async function changePolicyFlow(row,flow,who,summary){
  const sections=structuredClone(row.sections);
  sections[0].editions.flow=flow;
  const status=flow.state==="IN_REVIEW"?"In Review":flow.state==="CHANGES"?"Draft":"Approved";
  const patch={sections,status,updated_at:policyStamp(row),updated_by_sk_id:who.skId,updated_by_name:who.name};
  if(flow.state==="CHANGES"||flow.state==="IN_REVIEW")Object.assign(patch,{approved_by_sk_id:null,approved_by_name:null});
  else if(flow.events.at(-1).action==="APPROVE")Object.assign(patch,{approved_by_sk_id:who.skId,approved_by_name:who.name});
  if(row.replacement)return writeReplacement({...row,...patch},row);
  const saved=first(await restRequest({table:POLICY,method:"PATCH",query:policyVersion(row,row.updated_at),body:patch}));
  if(saved?.policy_id!==row.policy_id||saved.status!==status||policyFlow(saved)?.state!==flow.state||saved.active)
    throw Error("POLICY_CHANGED_RELOAD");
  await revision("SAVE",row,saved,who,summary,{reviewAction:flow.events.at(-1).action});
  return saved;
}
export async function policyReviewCore(input){
  const {session,skId}=await policyCreatorSessionCore(),row=await selectedPolicy(input);
  const flow=policyFlow(row)||{},action=input.decision;
  if(action==="REVISE"||action==="RESTORE")return startReplacement(row,input,session);
  if(row.active||!row.sections?.[0]?.editions||!["Draft","In Review","Approved"].includes(row.status))
    throw Error("CREATOR_REVIEW_STATE");
  const owner=flow.author||row.updated_by_sk_id||row.created_by_sk_id;
  const content=policySnapshot(row);
  if(action==="SUBMIT"||action==="APPROVE"){
    if(!row.effective_date||!row.document_id||!row.title||action==="SUBMIT"&&row.status!=="Draft")throw Error("CREATOR_REVIEW_STATE");
    checkPolicyEditions(row);
  }
  let next;
  if(["SCHEDULE","UNSCHEDULE"].includes(action)){
    if((action==="UNSCHEDULE")!==(flow.state==="SCHEDULED"))throw Error("CREATOR_REVIEW_STATE");
    if(action==="SCHEDULE")await requireRelease(flow,content,skId,policyCreatorAccessCore,session);
    next=scheduleRelease(flow,input,skId,content);
  }else{
    next=await reviewTransition({flow,action,input,content,session,actor:skId,owner,authorize:policyCreatorAccessCore});
  }
  const last=next.events.at(-1);
  const saved=await changePolicyFlow(row,next,actor(session),[last.action,last.comment].filter(Boolean).join(" · "));
  return {policy:await withPdf(saved)};
}
async function statusCore(input,status){
  const s=await staff(true);
  const id=clean(input._id||input.policyId,100);
  if(replacementKey(id))return replacementStatus(input,status,s,id);
  const before=first(await restRequest({table:POLICY,query:{select:"*",policy_id:`eq.${id}`,limit:1}}));
  if(!before)throw Error("POLICY_NOT_FOUND");
  policyVersion(before,input.expectedUpdatedAt);
  const after=await setPolicyStatus(before,status,s,input.changeSummary,false);
  return {ok:true,policy:await withPdf(after),message:`Policy ${status.toLowerCase()}.`};
}
async function setPolicyStatus(before,status,session,summary,scheduled){
  const who=actor(session),flow=policyFlow(before),publish=status==="Published",now=policyStamp(before);
  if(publish)checkPolicyEditions(before);
  const patch={status,active:publish,updated_at:now,updated_by_sk_id:who.skId||null,updated_by_name:who.name||null,
    ...(publish?{published_at:now}:{})};
  if(flow?.required){
    policyCreatorAccessCore(session);
    if(publish){
      if(before.status!=="Approved"||before.active||before.effective_date>now.slice(0,10))throw Error("CREATOR_APPROVAL_REQUIRED");
      await requireRelease(flow,policySnapshot(before),who.skId,policyCreatorAccessCore,session,scheduled);
    }else if(flow.state==="SCHEDULED")throw Error("CREATOR_REVIEW_STATE");
    patch.sections=structuredClone(before.sections);
    patch.sections[0].editions.flow=recordEvent({...flow,state:status.toUpperCase(),runAt:""},
      publish?"PUBLISH":"ARCHIVE",who.skId,"",{scheduled});
  }else if(scheduled)throw Error("CREATOR_REVIEW_STATE");
  const after=first(await restRequest({table:POLICY,method:"PATCH",query:policyVersion(before,before.updated_at),body:patch}));
  if(!after||after.policy_id!==before.policy_id||after.status!==status||after.active!==publish||(publish&&!after.published_at))
    throw Error("POLICY_STATUS_NOT_CONFIRMED");
  await revision(status.toUpperCase(),before,after,who,summary);
  return after;
}
// This job is separate from the public status web methods. A browser cannot
// substitute a scheduled identity or override the current date.
export async function runPolicyReleaseSchedule(){
  const day=new Date().toISOString().slice(0,10);
  const rows=await restRequest({table:POLICY,query:{select:"*",active:"eq.false",status:"eq.Approved",deleted_at:"is.null",
    "sections->0->editions->flow->>state":"eq.SCHEDULED","sections->0->editions->flow->>runAt":"lte."+day,
    order:"updated_at.asc,policy_id.asc",limit:20}});
  let published=0,failed=0;
  for(const row of rows){
    const flow=policyFlow(row);
    if(flow?.state!=="SCHEDULED"||!flow.required||!flow.runAt||flow.runAt>day||row.active||row.deleted_at)continue;
    try{
      const session=await checkedProfile(flow.author,policyCreatorAccessCore);
      await setPolicyStatus(row,"Published",session,"Scheduled policy publication",true);
      published++;
    }catch(_){
      failed++;
      const next=recordEvent({...flow,state:"APPROVED",runAt:""},"RELEASE_FAILED",flow.author,"",{scheduled:true});
      try{await changePolicyFlow(row,next,{skId:flow.author,name:"Scheduled release"},"Scheduled release needs attention");}
      catch(error){if(error.message!=="POLICY_CHANGED_RELOAD")throw error;}
    }
  }
  for(const row of await dueReplacements(day)){
    const flow=policyFlow(row);
    if(flow?.state!=="SCHEDULED"||!flow.required||!flow.runAt||flow.runAt>day||row.replacement.lock!=="DRAFT")continue;
    try{
      const author=await checkedProfile(flow.author,policyCreatorAccessCore);
      await releaseReplacement(row,author,true);
      published++;
    }catch(_){
      failed++;
      try{await markFailed(row);}
      catch(error){if(error.message!=="POLICY_CHANGED_RELOAD")throw error;}
    }
  }
  if(failed)throw Error("CREATOR_SCHEDULE_FAILED");
  return {published};
}

export const publishPolicyDocumentCore=i=>statusCore(i,"Published");
export const archivePolicyDocumentCore=i=>statusCore(i,"Archived");
export async function deletePolicyDocumentCore(input={}){const s=await staff(true),who=actor(s),id=clean(input._id||input.policyId,100),before=first(await restRequest({table:POLICY,query:{select:"*",policy_id:`eq.${id}`,limit:1}}));if(!before)throw new Error("POLICY_NOT_FOUND");if(policyFlow(before)?.state==="SCHEDULED")throw Error("CREATOR_REVIEW_STATE");const patch={status:"Deleted",active:false,deleted_at:new Date().toISOString(),deleted_by_sk_id:who.skId||null,deleted_by_name:who.name||null,updated_at:new Date().toISOString()};const rows=await restRequest({table:POLICY,method:"PATCH",query:policyVersion(before,input.expectedUpdatedAt),body:patch});const after=first(rows);
if(!after||after.policy_id!==before.policy_id||after.status!=="Deleted"||after.active!==false||!after.deleted_at)throw new Error("POLICY_DELETE_NOT_CONFIRMED");
await revision("DELETE",before,after,who,input.changeSummary);const left=await listRows();return{ok:true,policies:left.map(map),reviewSummary:reviewSummary(left),message:"Policy removed from use; audit history retained."}}
// Render only the draft supplied by an authorized editor. No storage upload,
// registry write, approval, or publication is performed by this operation.
export async function previewPolicyPdfCore(input={}){
  const {session}=await policyCreatorSessionCore();
  if(JSON.stringify(input).length>450000)throw Error("DOCUMENT_RICH_CONTENT_TOO_LARGE");
  const policy={...(input.policy||input)};
  if(!policy.title)throw Error("POLICY_REQUIRED_FIELDS");
  if(!policy.documentId)policy.documentId="DRAFT";
  if(!policy.version)policy.version="1.0";
  const draft=toDb({policy},actor(session));
  const language=documentLanguage(input.language)||draft.sections?.[0]?.editions?.language||"en";
  const selected=policyEdition(draft,language);
  if(selected.language!==language)throw Error("DOCUMENT_LANGUAGE_UNAVAILABLE");
  return renderPolicyPdf(selected,true);
}
export async function regeneratePolicyPdfCore(input={}) {
  const who=actor(await staff(true));
  const id=clean(input._id||input.policyId,100);
  if (!who.skId || !id) throw new Error("POLICY_CONTROL_ACCESS_REQUIRED");
  const before=first(await restRequest({table:POLICY,query:{select:"*",policy_id:"eq."+id,deleted_at:"is.null",limit:1}}));
  const query=policyVersion(before,input.expectedUpdatedAt);
  if (before.policy_id!==id || !["Draft","In Review","Approved","Published"].includes(before.status)) throw new Error("POLICY_NOT_FOUND");
  const file=await generatePolicyFile(policyEdition(before));
  const now=new Date().toISOString();
  const patch={pdf_status:"ready",pdf_file_url:file.url,pdf_file_name:file.fileName,pdf_generated_at:now,
    pdf_error:null,updated_at:now,updated_by_sk_id:who.skId,updated_by_name:who.name};
  const rows=await restRequest({table:POLICY,method:"PATCH",query,body:patch});
  const after=first(rows);
  if (rows?.length!==1 || after?.policy_id!==id || after.pdf_file_url!==file.url || after.pdf_status!=="ready") {
    throw new Error("POLICY_PDF_UPDATE_NOT_CONFIRMED");
  }
  await revision("PDF_GENERATED",before,after,who,"Verified PDF from saved policy",
    {sha256:file.sha256,pages:file.pages,version:before.version});
  const policy=await withPdf(after);
  return {ok:true,policy,message:policy.pdfUrl?"PDF generated and verified.":"PDF verified. Reopen the policy for a new download link."};
}
export async function parsePolicyPdfTextCore(input={}){await staff(true);const raw=clean(input.text,100000),fileName=clean(input.fileName,240);if(!raw)throw new Error("POLICY_PDF_TEXT_REQUIRED");const lines=raw.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);const title=lines[0]||"Imported Policy";const sec=[];let cur=null;for(const line of lines.slice(1)){const heading=/^(?:\d+(?:\.\d+)*[.)]?\s+)?([A-Z][A-Z0-9 /&()'-]{4,}|.{1,90}:)$/.test(line)&&line.length<120;if(heading){cur={id:uid("SEC"),title:line.replace(/^\d+(?:\.\d+)*[.)]?\s*/,"").replace(/:$/,""),bodyHtml:"",children:[]};sec.push(cur)}else{if(!cur){cur={id:uid("SEC"),title:"Policy Content",bodyHtml:"",children:[]};sec.push(cur)}cur.bodyHtml+=`<p>${line.replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]))}</p>`}}return{ok:true,prefill:{title,documentId:"",slug:slug(title),summary:"",sections:sec.length?sec:[{id:uid("SEC"),title:"Policy Content",bodyHtml:`<p>${plain(raw)}</p>`,children:[]}],sourcePdfName:fileName},message:"PDF text extracted into an editable draft. Verify structure and content before publishing."}}
export async function getInternalLegalHubCore(input={}){await staff(false);const rows=await restRequest({table:POLICY,query:{select:POLICY_REGISTRY_COLUMNS,scope:"eq.internal",status:"eq.Published",active:"eq.true",deleted_at:"is.null",order:"sort_order.asc,title.asc",limit:500}});return{ok:true,policies:rows.map(r=>map(policyLabel(r,input.language)))}}
export async function getInternalLegalDocumentCore(input={}){await staff(false);const key=clean(input.slug,140);const row=first(await restRequest({table:POLICY,query:{select:"*",scope:"eq.internal",status:"eq.Published",active:"eq.true",deleted_at:"is.null",slug:`eq.${key}`,limit:1}}));return row?.scope==="internal"&&row.active===true&&row.status==="Published"&&!row.deleted_at?{ok:true,document:await withPdf(row,true,input.language)}:{ok:false,message:"Internal policy unavailable."}}

// The original policy ID, route and audience stay on the published row. A
// replacement holds the authoring copy and a lock on that exact publication.
function matchesBase(row,live){
  const base=row.replacement;
  return live?.policy_id===base.id&&live.updated_at===base.stamp&&live.version===base.version&&
    live.active===true&&!live.deleted_at&&live.status==="Published"&&live.scope===row.scope&&
    live.document_id===row.document_id&&live.slug===row.slug;
}
async function publishedPolicy(id){
  const live=first(await restRequest({table:POLICY,query:{select:"*",policy_id:"eq."+id,deleted_at:"is.null",limit:1}}));
  if(!live||live.policy_id!==id||live.deleted_at)throw Error("POLICY_CHANGED_RELOAD");
  return live;
}
async function liveBase(row){
  const live=await publishedPolicy(row.replacement.id);
  if(!matchesBase(row,live))throw Error("CREATOR_BASE_CHANGED");
  return live;
}
function newerVersion(version,base){
  if(!version||version===base)return false;
  const numeric=/^\d{1,9}(?:\.\d{1,9})*$/;
  if(!numeric.test(base))return true;
  if(!numeric.test(version))return false;
  const previous=base.split(".").map(Number),next=version.split(".").map(Number);
  for(let i=0;i<Math.max(previous.length,next.length);i++){
    const delta=(next[i]||0)-(previous[i]||0);
    if(delta)return delta>0;
  }
  return false;
}
function nextPolicyVersion(version){
  const parts=version.split(".");
  if(parts.length>1&&/^\d{1,8}$/.test(parts.at(-1))){
    parts.push(String(Number(parts.pop())+1));
    return parts.join(".");
  }
  return clean(version,27)+".1";
}
async function startReplacement(live,input,session){
  if(input.confirmed!==true||live.replacement||!live.active||live.status!=="Published"||!live.version)
    throw Error("CREATOR_REVIEW_STATE");
  const who=actor(session),restore=input.decision==="RESTORE",reason=reviewNote(input.comment,restore);
  const from=restore?await policyHistoryEntry(live,input.revisionId,input.prior===true):live;
  if(!from.active||from.status!=="Published"||from.deleted_at||from.scope!==live.scope||
    from.document_id!==live.document_id||!from.version||restore&&from.version===live.version)
    throw Error("CREATOR_REVIEW_STATE");
  const p=map(policyEdition(from)),old=from.sections?.[0]?.editions;
  // Never take a draft, PDF location, review decision or delivery setting from the browser.
  Object.assign(p,{version:nextPolicyVersion(live.version),active:false,status:"Draft",effectiveDate:"",
    slug:live.slug,publicType:live.public_type,owner:live.owner,brand:live.brand,category:live.category,
    acknowledgementRequired:live.acknowledgement_required,featured:live.featured,sortOrder:live.sort_order,
    editions:{language:old?.language||"en",translations:old?.translations||{},shared:old?.shared,letterhead:old?.letterhead}});
  const draft=toDb({policy:p},who);
  if(!draft.sections.length)throw Error("POLICY_RELOAD_EDITIONS");
  const root=draft.sections[0].editions;
  root.reviews=restore?{}:previousReviews(live);
  root.flow=recordEvent({required:true,author:who.skId,state:"CHANGES"},input.decision,who.skId,reason,
    {version:live.version,...(restore?{fromVersion:from.version,fromId:input.revisionId}:{})});
  Object.assign(draft,{approved_by_sk_id:null,approved_by_name:null,slug:live.slug,
    replacement:{id:live.policy_id,version:live.version,stamp:live.updated_at,owner:who.skId}});
  const saved=await writeReplacement(draft,null);
  return {policy:await withPdf(saved)};
}
async function saveReplacement(input,p,session,before){
  policyCreatorAccessCore(session);
  const who=actor(session);
  policyVersion(before,p.updatedAt);
  if(before.replacement.lock!=="DRAFT"||policyFlow(before).state!=="CHANGES"||p.active||p.status!=="Draft")
    throw Error("CREATOR_APPROVAL_REQUIRED");
  const body=toDb({policy:{...p,_id:before.policy_id}},who,before);
  if(body.document_id!==before.document_id||body.scope!==before.scope||body.slug!==before.slug||
    !newerVersion(body.version,before.replacement.version))throw Error("CREATOR_METADATA");
  releaseDate(body.effective_date);
  carryPolicyReview(body,before,who);
  reviewPolicy(body,before,input,who,session);
  const links=body.sections[0].editions.shared;
  if(links?.length)await verifyContentLinks(links,before.sections[0].editions.shared);
  const saved=await writeReplacement({...body,replacement:before.replacement},before);
  return {ok:true,policy:await withPdf(saved),message:"Revision saved. The published policy is unchanged."};
}
async function markFailed(row){
  const flow=policyFlow(row);
  const next=recordEvent({...flow,state:"APPROVED",runAt:""},"RELEASE_FAILED",flow.author,"",
    {scheduled:flow.state==="SCHEDULED"});
  return changePolicyFlow(row,next,{skId:flow.author,name:"Document Creator"},"Release needs attention");
}
async function releaseReplacement(row,session,scheduled){
  const {skId}=policyCreatorAccessCore(session),flow=policyFlow(row);
  if(row.status!=="Approved"||row.active||!flow?.required||!releaseDate(row.effective_date)||
    row.effective_date>new Date().toISOString().slice(0,10)||!newerVersion(row.version,row.replacement.version)||
    (scheduled&&(!flow.runAt||flow.runAt>new Date().toISOString().slice(0,10))))throw Error("CREATOR_APPROVAL_REQUIRED");
  checkPolicyEditions(row);
  await requireRelease(flow,policySnapshot(row),skId,policyCreatorAccessCore,session,scheduled);
  const before=await liveBase(row);
  // Keep the prior snapshot only during the claim. On a lost response we
  // can reconcile history without touching the reader copy a second time.
  const lock=await writeReplacement(row,row,"PROCESSING",before);
  const {replacement,...body}=row;
  const now=policyStamp(before),who=actor(session);
  Object.assign(body,{active:true,status:"Published",updated_at:now,published_at:now,
    updated_by_sk_id:who.skId,updated_by_name:who.name,sections:structuredClone(body.sections)});
  body.sections[0].editions.flow=recordEvent({...flow,state:"PUBLISHED",runAt:"",replacementId:replacement.key},
    "PUBLISH",skId,"",{scheduled,version:row.version});
  // One conditional update is the switch for every reader. A simultaneous
  // edit, withdrawal, cancellation or second release cannot win this lock.
  const query={...policyVersion(before,replacement.stamp),active:"eq.true",status:"eq.Published"};
  const after=first(await restRequest({table:POLICY,method:"PATCH",query,body}));
  if(after?.policy_id!==before.policy_id||!after.active||after.status!=="Published"||
    policyFlow(after)?.replacementId!==replacement.key||after.version!==row.version){
    await markFailed(lock);
    throw Error("POLICY_CHANGED_RELOAD");
  }
  await finishReplacement(lock,after,who);
  return after;
}
async function finishReplacement(lock,after,who,recovering=false){
  const {prior,key}=lock.replacement;
  if(!matchesBase(lock,prior)||policyFlow(after)?.replacementId!==key||after.version!==lock.version)
    throw Error("POLICY_CHANGED_RELOAD");
  const id="REV-"+key.slice(4);
  const existing=recovering&&first(await restRequest({table:REVISIONS,query:{select:"revision_id,policy_id,version_to",
    revision_id:"eq."+id,policy_id:"eq."+after.policy_id,limit:1}}));
  if(existing){
    if(existing.revision_id!==id||existing.policy_id!==after.policy_id||existing.version_to!==after.version)
      throw Error("POLICY_CHANGED_RELOAD");
  }else{
    await revision("PUBLISHED",prior,after,who,policyFlow(lock).state==="SCHEDULED"?
      "Scheduled revision released":"Revision released",{replacementId:key},id);
  }
  await writeReplacement(lock,lock,"PUBLISHED");
}
async function replacementStatus(input,status,session,id){
  const {skId}=policyCreatorAccessCore(session);
  const row=await readReplacement(id,input.expectedUpdatedAt),flow=policyFlow(row);
  policyVersion(row,input.expectedUpdatedAt);
  if(flow.author!==skId)throw Error("CREATOR_APPROVAL_REQUIRED");
  if(row.replacement.lock==="PROCESSING"){
    if(status!=="Published"||Date.now()-Date.parse(row.updated_at)<120000)throw Error("CREATOR_STILL_PROCESSING");
    const live=await publishedPolicy(row.policy_id);
    if(policyFlow(live)?.replacementId===id&&live.version===row.version&&live.active&&live.status==="Published"){
      await finishReplacement(row,live,actor(session),true);
      return {ok:true,policy:await withPdf(live),message:"Published revision confirmed."};
    }
    const retry=await markFailed(row);
    return {ok:true,policy:await withPdf(retry),message:"Publication could not be confirmed. Check the current version before retrying."};
  }
  if(status==="Archived"){
    if(!["CHANGES","APPROVED"].includes(flow.state))throw Error("CREATOR_REVIEW_STATE");
    const live=await publishedPolicy(row.policy_id);
    const archived=structuredClone(row);
    archived.sections[0].editions.flow=recordEvent({...flow,state:"ARCHIVED"},"ARCHIVE",skId);
    await writeReplacement(archived,row);
    return {ok:true,policy:await withPdf(live),message:"Draft archived. The published policy was not changed."};
  }
  const after=await releaseReplacement(row,session,false);
  return {ok:true,policy:await withPdf(after),message:"Approved revision published."};
}
