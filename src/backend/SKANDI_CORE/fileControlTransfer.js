// Backend only. No caller-supplied URL, bucket, read grant or write path.
import * as https from "https";
import { Buffer } from "buffer";
import { createHash } from "crypto";
import { getAssetDetailsCore, getAssetAccessUrlCore, prepareAssetUploadCore, finalizeAssetUploadCore } from "backend/SKANDI_CORE/assets";
import { getInventoryRecordCore } from "backend/SKANDI_CORE/inventory";
import { getDocuNetAdminBootstrapCore, getDocuNetAdminPreviewCore, createDocuNetUploadCore, finalizeDocuNetUploadCore } from "backend/SKANDI_CORE/docuNet";
import { storageCreateSignedReadUrl, storageUploadBase64Object } from "backend/SKANDI_CORE/supabaseServer";

const MAX=16777216;
const rejectTarget=()=>{throw Error("TARGET_NOT_VERIFIED")};
function uuid(value){
 if(typeof value!=="string"||!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value))rejectTarget();
 return value.toLowerCase();
}

async function verifiedBytes(url,row){
 const u=new URL(url);
 if(u.protocol!=="https:"||u.username||u.password||u.port||!(/^[a-z0-9-]+\.supabase\.co$/.test(u.hostname))||
    !/^\/storage\/v1\/object\/(sign|public)\//.test(u.pathname)||!(row.bytes>0&&row.bytes<=MAX))rejectTarget();
 const bytes=await new Promise((resolve,reject)=>{
  const fail=()=>reject(Error("TARGET_NOT_VERIFIED"));
  const req=https.get(u,res=>{
   res.on("error",fail);
   res.on("aborted",fail);
   if(res.statusCode!==200){res.destroy();fail();return;}
   let size=0;
   const chunks=[];
   res.on("data",chunk=>{
    size+=chunk.length;
    if(size>row.bytes){res.destroy();fail();return;}
    chunks.push(chunk);
   });
   res.on("end",()=>size===Number(row.bytes)?resolve(Buffer.concat(chunks)):fail());
  });
  req.on("error",fail);
  const timer=setTimeout(()=>{req.destroy();fail();},20000);
  req.on("close",()=>clearTimeout(timer));
 });
 if(createHash("sha256").update(bytes).digest("hex")!==row.sha256)rejectTarget();
 return bytes;
}

export async function fileControlCategories(){
 const bootstrap=await getDocuNetAdminBootstrapCore();
 return bootstrap.categories.filter(c=>c.active===true).map(c=>c.title);
}

// Recheck both record membership and actual bytes, even for an exact registry hash.
export async function verifyFileTarget(row,target){
 const destination=target.destination;
 if(destination==="DOCUNET"){
  if(row.classification.mimeType!=="application/pdf")rejectTarget();
  const documentId=uuid(target.targetId),revisionId=uuid(target.revisionId);
  const preview=await getDocuNetAdminPreviewCore({documentId,revisionId});
  if(preview.documentId!==documentId||preview.revisionId!==revisionId)rejectTarget();
  await verifiedBytes(preview.signedUrl,row);
  return {target_id:documentId,target_revision_id:revisionId,canonical_asset_id:null};
 }
 if(!["MEDIA","INVENTORY"].includes(destination))rejectTarget();
 const assetId=uuid(target.assetId);
 const {asset}=await getAssetDetailsCore({assetId});
 if(asset?.id!==assetId||asset.status!=="ACTIVE"||asset.mimeType!==row.classification.mimeType)rejectTarget();
 let targetId=assetId;
 if(destination==="INVENTORY"){
  targetId=uuid(target.targetId);
  const bundle=await getInventoryRecordCore({id:targetId});
  if(asset.visibility!=="PUBLIC"||bundle.record?.id!==targetId||!bundle.media?.some(m=>
    m.active!==false&&m.entity_id===targetId&&m.payload?.assetId===assetId))rejectTarget();
 }
 const url=asset.visibility==="PUBLIC"
   ?(await storageCreateSignedReadUrl({bucket:asset.bucket,path:asset.storagePath})).signedUrl
   :(await getAssetAccessUrlCore({assetId,expiresIn:60})).url;
 await verifiedBytes(url,row);
 return {target_id:targetId,target_revision_id:null,canonical_asset_id:assetId};
}

// Resolve permissions, duplicate warnings and all preparatory checks before writing bytes.
export async function prepareFileTarget(row,input){
 const destination=input.destination;
 if(!["MEDIA","DOCUNET"].includes(destination))rejectTarget();
 const file={name:row.display_name,size:Number(row.bytes),type:row.classification.mimeType};
 const source=await storageCreateSignedReadUrl({bucket:"skandi-file-control-intake",path:row.object_path,expiresIn:60});
 const bytes=await verifiedBytes(source.signedUrl,row);
 const upload=async(bucket,path)=>{
  const result=await storageUploadBase64Object({bucket,path,dataBase64:bytes.toString("base64"),mimeType:file.type,maxBytes:MAX,upsert:false});
  if(!result?.ok||result.sizeBytes!==file.size)rejectTarget();
 };
 if(destination==="MEDIA"){
  const session=await prepareAssetUploadCore({visibility:"PRIVATE",system:"MEDIA_CONTROL",libraryRoot:"SKANDI",
   libraryFolder:"Reviewed intake",category:row.classification.category,brand:row.classification.brand,
   contextRecordType:"FILE_CONTROL_ITEM",contextRecordId:row.id,role:"SOURCE",fieldName:"canonical_asset_id",sha256:row.sha256,file});
  if(session.duplicate)return ()=>verifyFileTarget(row,{destination,assetId:session.exactDuplicates?.[0]?.id});
  if(session.needsReview)throw Error("CHECK_MEDIA_DUPLICATE");
  if(!session.ok||!session.requestId||session.upload?.bucket!=="skandi-private-assets"||!session.upload.storagePath)rejectTarget();
  return async()=>{
   await upload(session.upload.bucket,session.upload.storagePath);
   const result=await finalizeAssetUploadCore({requestId:session.requestId});
   if(!result.ok)rejectTarget();
   return verifyFileTarget(row,{destination,assetId:result.asset?.id});
  };
 }
 const {documentCode,title,owner,category,documentRevision}=input;
 if(file.type!=="application/pdf"||!(await fileControlCategories()).includes(category))rejectTarget();
 const requestId="fc-"+row.id+"-"+row.revision;
 const session=await createDocuNetUploadCore({requestId,metadata:{documentCode,title,owner,category,revision:documentRevision},file});
 if(session.requestId!==requestId||session.bucket!=="docunet-controlled"||!session.path)rejectTarget();
 return async()=>{
  await upload(session.bucket,session.path);
  const result=await finalizeDocuNetUploadCore({requestId});
  if(!result.ok||result.status!=="DRAFT")rejectTarget();
  return verifyFileTarget(row,{destination,targetId:result.documentId,revisionId:result.revisionId});
 };
}
