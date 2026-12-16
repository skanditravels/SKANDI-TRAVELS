// /src/backend/SKANDI_CORE/presentation.js
// V12 public presentation projection for Magazine Manager website copy and non-inventory presentation media.
import { getPublishedWebsiteDesignCore } from "backend/SKANDI_CORE/websiteDesign";
import { SITE_MAP } from "public/siteMap";
import { restRequest } from "backend/SKANDI_CORE/supabaseServer";
const SCHEMA="magazine_manager",clean=(v,m=5000)=>String(v??"").trim().slice(0,m),qeq=v=>`eq.${clean(v,1200)}`,obj=v=>v&&typeof v==="object"&&!Array.isArray(v)?v:{};
async function rows(table,query={}){const r=await restRequest({table,schema:SCHEMA,method:"GET",query,prefer:""});return Array.isArray(r)?r:[]}
function safePath(v){const x=clean(v,600);return /^\/(?!\/)[A-Za-z0-9_~!$&'()*+,;=:@%/?#.-]*$/.test(x)?x:""}
function publishable(d){const st=clean(d.status,40).toUpperCase();return d.published===true||["PUBLISHED","LIVE","READY","APPROVED","ACTIVE"].includes(st)}
// Store promotion is a single explicitly published presentation record, not commerce data.
function storeAdProjection(d){
  const type=clean(d.promotionType,20).toUpperCase();
  if(d.status!=="PUBLISHED"||d.published!==true||!["PRODUCT","SEASON","OFFER","OFF"].includes(type))return null;
  const date=v=>{const x=clean(v,10);return /^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x?x:""};
  const start=date(d.promotionStart),end=date(d.promotionEnd);
  if((d.promotionStart&&!start)||(d.promotionEnd&&!end)||(start&&end&&start>end))return null;
  const productId=clean(d.promotionProductId,180);
  const headline=clean(d.promotionHeadline,120);
  if(type!=="OFF"&&!headline)return null;
  return {type,headline,copy:clean(d.promotionCopy,500),cta:clean(d.promotionCta,60),productId:/^[a-zA-Z0-9_.:-]{1,180}$/.test(productId)?productId:"",start,end};
}
export async function getPublicPagePresentationCore(input={}){const path=safePath(input.path||input.pagePath);if(!path)return{ok:true,path:"",contentBlocks:[],mediaSlots:[],pagePlans:[]};const org=(await rows("organizations",{select:"id",is_active:"eq.true",order:"created_at.asc",limit:"1"}))[0];if(!org?.id)return{ok:true,path,contentBlocks:[],mediaSlots:[],pagePlans:[]};const entities=await rows("voy_entities",{select:"entity_type,entity_id,data,is_active,updated_at",organization_id:qeq(org.id),is_active:"eq.true","data->>presentationKind":"in.(CONTENT_BLOCK,MEDIA_SLOT,PAGE_PLAN)",order:"updated_at.desc",limit:"3000"});const contentBlocks=[],mediaSlots=[],pagePlans=[],legacyStaffSlots=[];for(const row of entities){const d=obj(row.data),scope=clean(d.scope||d.channel,40).toUpperCase(),kind=clean(d.presentationKind,50).toUpperCase(),p=safePath(d.pagePath||d.path);const legacyStaffMedia=path===SITE_MAP.staffHome&&p==="/riaintra/success-factors"&&kind==="MEDIA_SLOT"&&["riaintra-welcome","riaintra-team"].includes(clean(d.slotId||d.key,180));if(scope!=="WEBSITE"||!publishable(d)||!(p===path||p==="/*"||legacyStaffMedia))continue;if(row.entity_type==="article"&&kind==="CONTENT_BLOCK")contentBlocks.push({contentId:clean(d.contentId||d.key,180),value:clean(d.value??d.body??d.text,40000),updatedAt:row.updated_at});else if(row.entity_type==="banner"&&kind==="MEDIA_SLOT"&&clean(d.ownership,40).toUpperCase()!=="INVENTORY"){
  const slotId=clean(d.slotId||d.key,180),isStoreAd=slotId==="home-store-ad";
  const promotion=isStoreAd&&p==="/"&&path==="/"?storeAdProjection(d):null;
  if(isStoreAd&&!promotion)continue;
  (legacyStaffMedia?legacyStaffSlots:mediaSlots).push({slotId,assetId:clean(d.assetId,180),assetUrl:/^https:\/\//i.test(clean(d.assetUrl||d.imageUrl,4000))?clean(d.assetUrl||d.imageUrl,4000):"",alt:clean(d.alt,500),ownership:"MAGAZINE_MANAGER",updatedAt:row.updated_at,...(promotion?{promotion}:{})});
}else if(row.entity_type==="campaign"&&kind==="PAGE_PLAN")pagePlans.push({pagePath:p,title:clean(d.title,300),status:clean(d.status,40),notes:clean(d.notes||d.summary,10000),updatedAt:row.updated_at});}for(const slot of legacyStaffSlots)if(!mediaSlots.some(x=>x.slotId===slot.slotId))mediaSlots.push(slot);const websiteDesign=await getPublishedWebsiteDesignCore({organizationId:org.id,path});return{ok:true,path,contentBlocks,mediaSlots,pagePlans,websiteDesign,generatedAt:new Date().toISOString()}}
