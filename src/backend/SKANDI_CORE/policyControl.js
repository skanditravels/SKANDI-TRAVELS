import { reviewEditions, requireReviewedEditions } from "backend/SKANDI_CORE/documentTranslations";
import { documentLanguage, policyEdition, policyLabel, letterhead } from "backend/SKANDI_CORE/documentEditions";
// /src/backend/SKANDI_CORE/policyControl.js
// V12 canonical Policy Control + internal legal read model.

import { normalizeRichHtml } from "backend/SKANDI_CORE/documentRich";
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
async function staff(write=false){const s=await requireStaffPortalSessionCore();if(!write)return s;const k=new Set(values(s));if(!(s.isSystemAdmin===true||s.canManage===true||k.has("*")||k.has("all")||k.has("policies")||k.has("policy-control")||k.has("policy.manage")||k.has("legal.manage")))throw new Error("POLICY_CONTROL_ACCESS_REQUIRED");return s}
// Internal entry point. The creator also checks each destination's own grant.
export async function policyCreatorSessionCore(){
  const session=await staff(true);
  if(lower(session.permissionPreset)==="read-only" || !actor(session).skId) throw new Error("POLICY_CONTROL_ACCESS_REQUIRED");
  return {session,skId:actor(session).skId};
}
function actor(s={}){const p=s.profile||{},a=s.staff||{};return{skId:clean(s.skId||a.skId||p.skId||p.sk_id,40).toUpperCase(),name:clean(s.displayName||a.displayName||a.name||p.displayName||p.name||"Staff",180)}}
function sanitizeHtml(v){return normalizeRichHtml(String(v||""),true)}
function sections(items,depth=0){if(depth>3)return[];return arr(items).slice(0,150).map(i=>({id:clean(i?.id,80)||uid("SEC"),title:clean(i?.title,300)||"Untitled Section",bodyHtml:sanitizeHtml(i?.bodyHtml||i?.body_html||""),children:sections(i?.children,depth+1)}))}
function flatten(items,p=[]){const out=[];arr(items).forEach((i,n)=>{const path=[...p,n+1],number=path.join("."),entry={id:i.id,number,label:path.length===1?`${number}.`:number,depth:path.length-1,anchor:`section-${number.replace(/\./g,"-")}`,title:i.title,bodyHtml:i.bodyHtml};out.push(entry,...flatten(i.children,path))});return out}
function plain(v){return clean(String(v||"").replace(/<br\s*\/?>/gi,"\n").replace(/<\/(p|li)>/gi,"\n").replace(/<[^>]+>/g," ").replace(/&nbsp;/gi," ").replace(/&amp;/gi,"&").replace(/\s{2,}/g," "),100000)}
function doc(intro,ss){const f=flatten(ss),body=[intro,...f.map(i=>`<section id="${i.anchor}"><h${Math.min(6,2+i.depth)}>${i.label} ${i.title}</h${Math.min(6,2+i.depth)}>${i.bodyHtml}</section>`)].join("");return{toc:f.map(({id,number,label,depth,anchor,title})=>({id,number,label,depth,anchor,title})),bodyHtml:body,bodyPlainText:[plain(intro),...f.map(i=>`${i.label} ${i.title}\n${plain(i.bodyHtml)}`)].filter(Boolean).join("\n\n")}}
function hash(v){let h=2166136261,s=JSON.stringify(v);for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}return`fnv1a-${(h>>>0).toString(16).padStart(8,"0")}`}
function map(r={}){return{_id:r.policy_id,policyId:r.policy_id,documentId:r.document_id,title:r.title,slug:r.slug,scope:r.scope,brand:r.brand,publicType:r.public_type||"custom",status:r.status,category:r.category,summary:r.summary,introductionHtml:r.introduction_html,sections:r.sections||[],toc:r.toc||[],bodyHtml:r.body_html||"",bodyPlainText:r.body_plain_text||"",effectiveDate:r.effective_date||"",reviewMode:r.review_mode||"none",reviewIntervalMonths:r.review_interval_months,reviewDate:r.review_date||"",owner:r.owner,approvedBySkId:r.approved_by_sk_id||"",approvedByName:r.approved_by_name||"",version:r.version,pdfUrl:"",pdfFileName:r.pdf_file_name||"",pdfStatus:r.pdf_status||"pending",pdfError:r.pdf_error||"",sourcePdfName:r.source_pdf_name||"",acknowledgementRequired:r.acknowledgement_required===true,featured:r.featured===true,active:r.active===true,sortOrder:Number(r.sort_order||999),publishedAt:r.published_at||"",updatedAt:r.updated_at||"",route:r.scope==="external"?`/about/legal/policies?slug=${encodeURIComponent(r.slug)}`:`/riaintra/success-factors/legal-internal/policies-internal?slug=${encodeURIComponent(r.slug)}`}}
function reviewSummary(rows=[]){const now=Date.now(),soon=now+31*86400000;let overdue=0,dueSoon=0;for(const r of rows){const t=Date.parse(r.review_date||"");if(Number.isFinite(t)){if(t<now)overdue++;else if(t<=soon)dueSoon++}}return{overdue,dueSoon}}
async function listRows(filters={}){let q={select:POLICY_REGISTRY_COLUMNS,deleted_at:"is.null",order:"sort_order.asc,title.asc",limit:500};if(filters.scope&&filters.scope!=="all")q.scope=`eq.${filters.scope}`;if(filters.status&&filters.status!=="all")q.status=`eq.${filters.status}`;let rows=await restRequest({table:POLICY,query:q});const s=lower(filters.search);if(s)rows=rows.filter(r=>[r.title,r.document_id,r.slug,r.brand,r.category,r.summary].join(" ").toLowerCase().includes(s));return rows}
async function revision(action,before,after,who,summary="",details={}){await restRequest({table:REVISIONS,method:"POST",body:{revision_id:uid("REV"),policy_id:after?.policy_id||before?.policy_id,action,version_from:before?.version||null,version_to:after?.version||null,change_summary:clean(summary,2000),changed_fields:details,previous_snapshot:before||{},snapshot:after||{},created_by_sk_id:who.skId||null,created_by_name:who.name||null},prefer:"return=minimal"})}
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
function checkPolicyEditions(row){
  if(row.sections?.[0]?.editions)requireReviewedEditions(policyDesign(row),previousReviews(row));
}
function reviewPolicy(body,before,input,who,session){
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
    const {reviews,...editions}=row.sections?.[0]?.editions||{language:"en",translations:{}};
    policy.editions=editions;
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
export async function getPolicyControlBootstrapCore(){const s=await staff(true),rows=await listRows();return{ok:true,editions:true,translationCenter:true,profile:actor(s),policies:rows.map(map),reviewSummary:reviewSummary(rows)}}
export async function listPolicyDocumentsCore(filters={}){await staff(true);const rows=await listRows(filters);return{ok:true,policies:rows.map(map),reviewSummary:reviewSummary(rows)}}
export async function getPolicyDocumentCore(input={}){await staff(true);const id=clean(input._id||input.policyId,100);const row=first(await restRequest({table:POLICY,query:{select:"*",policy_id:`eq.${id}`,limit:1}}));if(!row)throw new Error("POLICY_NOT_FOUND");const revisions=await restRequest({table:REVISIONS,query:{select:REVISION_HISTORY_COLUMNS,policy_id:`eq.${id}`,order:"created_at.desc",limit:100}});return{ok:true,policy:await withPdf(row),revisions}}
export async function savePolicyDocumentCore(input={}){const s=await staff(true),who=actor(s),p=input.policy||input,id=clean(p._id||p.policyId,100);let before=id?first(await restRequest({table:POLICY,query:{select:"*",policy_id:`eq.${id}`,limit:1}})):null;const body=toDb(input,who,before);let rows;
if (id && !before) throw new Error("POLICY_CHANGED_RELOAD");
const query=before?policyVersion(before,p.updatedAt):null;
reviewPolicy(body,before,input,who,s);
if (before) {
  if (["document_id","scope","title","summary","introduction_html","content_hash","version","effective_date","brand"]
    .some(key=>before[key]!==body[key])) {
    Object.assign(body,{pdf_status:"pending",pdf_file_url:null,pdf_file_name:null,pdf_generated_at:null,pdf_error:null});
  }
  rows=await restRequest({table:POLICY,method:"PATCH",query,body});
}else{body.created_by_sk_id=who.skId||null;body.created_by_name=who.name||null;rows=await restRequest({table:POLICY,method:"POST",body})}const after=first(rows);
if(!after||after.policy_id!==body.policy_id||after.content_hash!==body.content_hash)throw new Error("POLICY_SAVE_NOT_CONFIRMED");
await revision(before?"SAVE":"CREATE",before,after,who,input.changeSummary);return{ok:true,policy:await withPdf(after),message:"Policy saved.",pdfWarning:after.pdf_status!=="ready"?"Generate a PDF from the saved policy when ready.":""}}
async function statusCore(input,status){const s=await staff(true),who=actor(s),id=clean(input._id||input.policyId,100),before=first(await restRequest({table:POLICY,query:{select:"*",policy_id:`eq.${id}`,limit:1}}));if(!before)throw new Error("POLICY_NOT_FOUND");if(status==="Published")checkPolicyEditions(before);const patch={status,active:status==="Published",updated_at:new Date().toISOString(),updated_by_sk_id:who.skId||null,updated_by_name:who.name||null,...(status==="Published"?{published_at:new Date().toISOString()}:{})};const rows=await restRequest({table:POLICY,method:"PATCH",query:policyVersion(before,input.expectedUpdatedAt),body:patch});const after=first(rows);
if(!after||after.policy_id!==before.policy_id||after.status!==status||after.active!==(status==="Published")||(status==="Published"&&!after.published_at))throw new Error("POLICY_STATUS_NOT_CONFIRMED");
await revision(status.toUpperCase(),before,after,who,input.changeSummary);return{ok:true,policy:await withPdf(after),message:`Policy ${status.toLowerCase()}.`}}
export const publishPolicyDocumentCore=i=>statusCore(i,"Published");
export const archivePolicyDocumentCore=i=>statusCore(i,"Archived");
export async function deletePolicyDocumentCore(input={}){const s=await staff(true),who=actor(s),id=clean(input._id||input.policyId,100),before=first(await restRequest({table:POLICY,query:{select:"*",policy_id:`eq.${id}`,limit:1}}));if(!before)throw new Error("POLICY_NOT_FOUND");const patch={status:"Deleted",active:false,deleted_at:new Date().toISOString(),deleted_by_sk_id:who.skId||null,deleted_by_name:who.name||null,updated_at:new Date().toISOString()};const rows=await restRequest({table:POLICY,method:"PATCH",query:policyVersion(before,input.expectedUpdatedAt),body:patch});const after=first(rows);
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
