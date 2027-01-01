// Inventory Control only. No search by place, sales settings, or inventory writes.
import * as https from "https";
import { Buffer } from "buffer";
import { createHash } from "crypto";
import { encryptBookingData, decryptBookingData } from "backend/SKANDI_CORE/bookingSecurity";
import { prepareAssetUploadCore, finalizeAssetUploadCore } from "backend/SKANDI_CORE/assets";
import { storageUploadBase64Object } from "backend/SKANDI_CORE/supabaseServer";

const list=value=>Array.isArray(value)?value:[];
const fail=(code,publicMessage)=>Object.assign(new Error(code),{code,publicMessage});
const hash=value=>createHash("sha256").update(value).digest("hex");
const limit=10*1024*1024;
const purpose="inventory-nuitee-photo-v1";
function clean(value,max=200){
  if(typeof value!=="string" && typeof value!=="number")return "";
  return String(value).slice(0,50000).replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi," ")
    .replace(/<(br|\/p|\/li|\/div)\b[^>]*>/gi,"\n").replace(/<[^>]*>/g," ")
    .replace(/&(nbsp|amp|quot|apos|#39|#x27);/gi,(_,key)=>({nbsp:" ",amp:"&",quot:'"',apos:"'","#39":"'","#x27":"'"})[key.toLowerCase()])
    .replace(/[<>\u0000-\u0009\u000b-\u001f]/g," ").replace(/ +/g," ").replace(/ *\n\s*/g,"\n").trim().slice(0,max);
}
function number(value,min,max,integer=false){
  if(typeof value!=="number" && !(typeof value==="string" && /^\d+(\.\d+)?$|^-\d+(\.\d+)?$/.test(value.trim())))return;
  const n=Number(value);
  if(Number.isFinite(n)&&n>=min&&n<=max&&(!integer||Number.isInteger(n)))return n;
}
function time(value){
  const match=/^(\d{1,2}):([0-5]\d)(?::\d\d)?\s*(AM|PM)?$/i.exec(clean(value));
  if(!match)return "";
  let hour=Number(match[1]);
  if(match[3]){
    if(hour<1||hour>12)return "";
    hour=hour%12+(match[3].toUpperCase()==="PM"?12:0);
  }
  return hour>23?"":String(hour).padStart(2,"0")+":"+match[2];
}
function names(items){
  const result=new Map();
  for(const entry of list(items)){
    const name=clean(entry?.name??entry,120);
    if(name)result.set(name.toLowerCase(),name);
    if(result.size===150)break;
  }
  return [...result.values()];
}
function photoUrl(value){
  if(typeof value!=="string"||value.length>1500)return "";
  try{
    const u=new URL(value);
    if(u.protocol!=="https:"||u.username||u.password||u.port||u.hash)return "";
    // Only the supplier's static image hosts. Never follow a redirect.
    if(!/^(?:[a-z0-9-]+\.)*(?:snaphotelapi\.com|bstatic\.com)$/.test(u.hostname))return "";
    return u.href;
  }catch(_){return "";}
}
function roomFacts(row){
  const max=number(row.maxOccupancy,1,100,true);
  const size=number(row.roomSizeSquare,1,10000);
  const unit=clean(row.roomSizeUnit).toLowerCase();
  const beds=list(row.bedTypes).map(b=>[number(b?.quantity,1,50,true),clean(b?.bedType,90)].filter(Boolean).join(" ")).filter(Boolean).join(", ");
  return {name:clean(row.roomName||row.name),description:clean(row.description,2400),
    sizeSqm:/^(m2|m²|sqm)$/.test(unit)?size:/^(ft2|ft²|sqft)$/.test(unit)&&size?Math.round(size*0.92903)/10:undefined,
    adults:number(row.maxAdults,1,max??100,true),children:number(row.maxChildren,0,max??100,true),maxGuests:max,
    bedType:beds.slice(0,240),features:names(row.roomAmenities).slice(0,60)};
}

export async function previewNuiteeProperty(client,hotelId,actor){
  const data=await client.hotelDetails(hotelId),name=clean(data.name,240);
  if(!name||data.id!==hotelId)throw fail("NUITEE_PROPERTY_INVALID","Verify the hotel ID. A matching hotel name was not returned.");
  const times=data.checkinCheckoutTimes||{},location=data.location||{};
  const country=clean(data.country,100);
  const details={address:clean(data.address,500),city:clean(data.city),postalCode:clean(data.zip||data.postalCode||data.zipCode,32),
    countryName:/^[a-z]{2}$/i.test(country)?new Intl.DisplayNames(["en"],{type:"region"}).of(country.toUpperCase()):country,
    latitude:number(location.latitude,-90,90),longitude:number(location.longitude,-180,180),
    officialStarRating:number(data.starRating??data.stars,0.1,5),guestRating:number(data.rating,0.1,10),
    reviewCount:number(data.reviewCount,0,100000000,true),minimumCheckinAge:number(times.minimumAge??times.minAge,0,120,true),
    checkinTime:time(times.checkinStart||times.checkin),checkoutTime:time(times.checkout),
    facilities:names([...list(data.hotelFacilities),...list(data.facilities)])};
  const fullDescription=clean(data.hotelDescription||data.description,12000);
  const shortDescription=fullDescription.length<=300?fullDescription:fullDescription.slice(0,295).replace(/\s+\S*$/,"")+"…";
  const content={title:name,fullDescription,shortDescription,importantInformation:clean(data.hotelImportantInformation,7000)};
  const rooms=[],photos=[],seen=new Set(),roomIds=new Set();
  let skippedRooms=0,skippedPhotos=0;
  const add=(item,room="")=>{
    const url=photoUrl(item?.url??item)||photoUrl(item?.failoverPhoto);
    if(!url){skippedPhotos++;return;}
    const key=hash(url).slice(0,32);
    if(seen.has(key+":"+room))return;
    seen.add(key+":"+room);
    const caption=clean(item?.caption||item?.imageDescription,220);
    photos.push({url,key,caption,room});
  };
  const gallery=list(data.hotelImages).slice().sort((a,b)=>Number(b?.defaultImage===true)-Number(a?.defaultImage===true));
  if(!gallery.length&&(data.main_photo||data.thumbnail))add(data.main_photo||data.thumbnail);
  for(const item of gallery)add(item);
  const hotelPhotos=photos.splice(0);
  let roomBytes=0;
  for(const r of list(data.rooms)){
    const id=clean(r?.id,80);
    if(!id||roomIds.has(id)||!clean(r.roomName||r.name)){skippedRooms++;continue;}
    const room={id,fields:roomFacts(r)};
    const bytes=Buffer.byteLength(JSON.stringify(room));
    if(roomBytes+bytes>76000||rooms.length>=100){skippedRooms++;continue;}
    roomIds.add(id);rooms.push(room);roomBytes+=bytes;
    for(const photo of list(r.photos))add(photo,id);
  }
  // Prioritize the hotel and one cover per room before the remaining gallery.
  const covers=[],rest=[],covered=new Set();
  for(const p of photos){(covered.has(p.room)?rest:covers).push(p);covered.add(p.room);}
  const result={ok:true,mode:client.live?"live":"sandbox",hotelId,name,details,content,rooms,photos:[],skippedRooms};
  const expires=Date.now()+30*60*1000;
  let bytes=Buffer.byteLength(JSON.stringify(result));
  for(const p of [...hotelPhotos.slice(0,5),...covers,...hotelPhotos.slice(5),...rest]){
    if(result.photos.length>=200||bytes>380000){skippedPhotos++;continue;}
    const ticket=await encryptBookingData({purpose,actor,hotelId,name,expires,...p});
    result.photos.push({...p,ticket});
    bytes+=Buffer.byteLength(JSON.stringify({ ...p,ticket }));
  }
  return {...result,skippedPhotos};
}

function photoFile(bytes){
  const type=bytes.length>12 && (
    bytes.subarray(0,3).toString("hex")==="ffd8ff"?"jpeg":
    bytes.subarray(0,8).toString("hex")==="89504e470d0a1a0a"?"png":
    bytes.toString("ascii",0,4)==="RIFF"&&bytes.toString("ascii",8,12)==="WEBP"?"webp":"");
  if(!type)throw new Error("NUITEE_IMAGE_TYPE");
  return {type:"image/"+type,size:bytes.length,ext:type==="jpeg"?"jpg":type};
}
function download(url){
  return new Promise((resolve,reject)=>{
    const stop=()=>reject(new Error("NUITEE_IMAGE_DOWNLOAD"));
    const req=https.get(url,res=>{
      const chunks=[];
      let size=0;
      res.on("error",stop);res.on("aborted",stop);
      if(res.statusCode!==200||Number(res.headers["content-length"])>limit){res.destroy();stop();return;}
      res.on("data",chunk=>{
        size+=chunk.length;
        if(size>limit){res.destroy();stop();return;}
        chunks.push(chunk);
      });
      res.on("end",()=>resolve(Buffer.concat(chunks)));
    });
    req.on("error",stop);
    const timer=setTimeout(()=>{req.destroy();stop();},10000);
    req.on("close",()=>clearTimeout(timer));
  });
}

export async function importNuiteePhoto(ticket,actor){
  let photo;
  try{
    if(typeof ticket?.ciphertext==="string"&&ticket.ciphertext.length<10000)photo=await decryptBookingData(ticket);
  }catch(_){ /* Never expose transport, storage or key details. */ }
  if(!actor||photo?.purpose!==purpose||photo.actor!==actor||!(photo.expires>Date.now())||
    !photo.url||photoUrl(photo.url)!==photo.url)
    throw fail("NUITEE_IMAGE_EXPIRED","Reload the hotel to refresh the photo selection.");
  try{
    const bytes=await download(photo.url);
    const {type,size,ext}=photoFile(bytes),sha256=hash(bytes);
    const name=photo.hotelId+"-"+sha256.slice(0,18)+"."+ext;
    const setup=await prepareAssetUploadCore({visibility:"PUBLIC",assetType:"IMAGE",libraryRoot:"HOTELS",
      libraryFolder:photo.name,librarySubfolder:"Nuitée",category:photo.room?"ROOM":"GALLERY",brand:"SKANDI",
      system:"Inventory Control",contextRecordType:"HOTEL",sha256,file:{name,type,size},displayName:name,
      caption:photo.caption,altText:photo.caption||photo.name,credit:"Nuitée",tags:["Nuitée",photo.hotelId]});
    let asset;
    if(setup.duplicate){
      asset=setup.exactDuplicates?.find(a=>a.visibility==="PUBLIC"&&a.assetType==="IMAGE"&&a.publicUrl);
    }else{
      if(setup.needsReview)throw fail("NUITEE_IMAGE_REVIEW","Review the possible duplicate in the Asset Library.");
      const {bucket,storagePath}=setup.upload||{};
      if(!setup.requestId||bucket!=="skandi-public-assets"||!storagePath)throw new Error("UPLOAD_INVALID");
      const uploaded=await storageUploadBase64Object({bucket,path:storagePath,dataBase64:bytes.toString("base64"),mimeType:type,maxBytes:limit,upsert:false});
      if(!uploaded.ok||uploaded.sizeBytes!==size)throw new Error("UPLOAD_FAILED");
      asset=(await finalizeAssetUploadCore({requestId:setup.requestId})).asset;
    }
    if(!asset?.id||asset.visibility!=="PUBLIC"||asset.assetType!=="IMAGE"||!asset.publicUrl||
      asset.studio?.rights==="Restricted"||asset.studio?.expiry&&asset.studio.expiry<new Date().toISOString().slice(0,10))
      throw fail("NUITEE_IMAGE_RIGHTS","Review the image and its usage rights in the Asset Library.");
    const {id,assetType,assetCode,publicUrl,bucket,storagePath,displayName,altText}=asset;
    return {ok:true,key:photo.key,asset:{id,assetType,assetCode,publicUrl,bucket,storagePath,displayName,altText}};
  }catch(error){
    if(["NUITEE_IMAGE_REVIEW","NUITEE_IMAGE_RIGHTS"].includes(error.code))throw error;
    throw fail("NUITEE_IMAGE_FAILED","Photo transfer failed. Check Asset Library access, file type and the 10 MB limit.");
  }
}
