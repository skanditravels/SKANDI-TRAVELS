// Tiqets Essential production adapter. Server only; never expose credentials or raw responses.
import { fetch } from "wix-fetch";
import { elevate } from "wix-auth";
import { secrets } from "wix-secrets-backend.v2";

const getSecret = elevate(secrets.getSecretValue);
const BASE = "https://api.tiqets.com/v2";
export const TIQETS_CONFIG = Object.freeze({provider:"TIQETS",partnerId:"192199",environment:"production",access:"ESSENTIAL",distributionMode:"AFFILIATE_REDIRECT",nativeBooking:false,mediaImport:false});
const cache = new Map(), pending = new Map();
let blockedUntil = 0, nextRequest = 0;
const fail=(code,message)=>Object.assign(new Error(code),{code,publicMessage:message});
const clean=(v,max=300)=>typeof v==="string"?v.trim().slice(0,max):"";
export function tiqetsProductId(value){
  const id=String(value??"").trim();
  if(!/^[1-9][0-9]{0,15}$/.test(id))throw fail("TIQETS_ID_INVALID","Enter a valid numeric Tiqets product ID.");
  return id;
}
function timeout(promise,ms){
  let timer;return Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(fail("TIQETS_TIMEOUT","Tiqets did not respond. Try again later.")),ms)})]).finally(()=>clearTimeout(timer));
}
async function get(path,ttl=60000){
  if(!/^\/products(?:\/[1-9][0-9]{0,15}(?:\/(?:checkout_information|availability))?)?(?:\?start_date=\d{4}-\d{2}-\d{2}&end_date=\d{4}-\d{2}-\d{2})?$/.test(path))throw fail("TIQETS_PATH_INVALID","Unsupported supplier request.");
  const old=cache.get(path);if(old&&old.expires>Date.now())return old.value;
  if(pending.has(path))return pending.get(path);
  const work=(async()=>{
    if(Date.now()<blockedUntil)throw fail("TIQETS_RATE_LIMIT","Tiqets is rate limiting requests. Try again later.");
    const start=Math.max(Date.now(),nextRequest);
    if(start-Date.now()>2000)throw fail("TIQETS_BUSY","Supplier requests are busy. Try again later.");
    nextRequest=start+250;
    if(start>Date.now())await new Promise(resolve=>setTimeout(resolve,start-Date.now()));
    if(Date.now()<blockedUntil)throw fail("TIQETS_RATE_LIMIT","Tiqets is rate limiting requests. Try again later.");
    let token;
    try{token=(await getSecret("TIQETS_API_KEY"))?.value}catch(_){throw fail("TIQETS_SECRET_MISSING","Tiqets credentials are not configured.")}
    if(!clean(token,4000))throw fail("TIQETS_SECRET_MISSING","Tiqets credentials are not configured.");
    let response;
    try{response=await timeout(fetch(BASE+path,{method:"GET",headers:{Accept:"application/json",Authorization:"Token "+token.trim(),"User-Agent":"SKANDI Travels / Tiqets integration"}}),12000)}
    catch(e){throw e.code==="TIQETS_TIMEOUT"?e:fail("TIQETS_NETWORK","Could not reach Tiqets. Try again later.")}
    if(response.status===429){blockedUntil=Date.now()+60000;throw fail("TIQETS_RATE_LIMIT","Tiqets is rate limiting requests. Try again later.")}
    if(response.status===401||response.status===403)throw fail("TIQETS_ACCESS_DENIED","Tiqets credentials or endpoint permissions could not be verified.");
    if(response.status===404)throw fail("TIQETS_NOT_FOUND","The Tiqets resource is not available.");
    if(!response.ok)throw fail("TIQETS_HTTP_"+Number(response.status),"Tiqets could not complete the request.");
    let value;
    try{value=await timeout(response.json(),12000)}catch(_){throw fail("TIQETS_RESPONSE_INVALID","Tiqets returned an unreadable response.")}
    if(!value||typeof value!=="object")throw fail("TIQETS_RESPONSE_INVALID","Tiqets returned an unexpected response.");
    if(cache.size>=100)cache.delete(cache.keys().next().value);
    cache.set(path,{value,expires:Date.now()+ttl});return value;
  })();pending.set(path,work);try{return await work}finally{pending.delete(path)}
}
export function normalizeTiqetsProduct(raw){
  if(!raw||typeof raw!=="object"||Array.isArray(raw))throw fail("TIQETS_RESPONSE_INVALID","Unexpected Tiqets product format.");
  const id=tiqetsProductId(raw.id??raw.product_id),name=clean(raw.title);
  if(!name)throw fail("TIQETS_RESPONSE_INVALID","Tiqets product title is missing.");
  // No restricted creative copy, images, raw data or invented price.
  return {id,name,saleStatus:clean(raw.sale_status,80),timezone:clean(raw.timezone,100),
    city:clean(raw.city?.name??raw.venue?.city?.name??raw.city,200),country:clean(raw.country?.name??raw.venue?.country?.name??raw.country,200),
    instantTicket:typeof raw.instant_ticket_delivery==="boolean"?raw.instant_ticket_delivery:null,
    smartphoneTicket:typeof raw.smartphone_ticket==="boolean"?raw.smartphone_ticket:null,
    wheelchairAccess:typeof raw.wheelchair_access==="boolean"?raw.wheelchair_access:null};
}
export async function getTiqetsProduct(id){
  id=tiqetsProductId(id);
  const body=await get("/products/"+id,60000),product=normalizeTiqetsProduct(body.product??body);
  if(product.id!==id)throw fail("TIQETS_RESPONSE_INVALID","Tiqets returned a different product.");
  return product;
}
export async function listTiqetsProducts(){
  const body=await get("/products",300000),rows=Array.isArray(body)?body:body.products;
  if(!Array.isArray(rows))throw fail("TIQETS_RESPONSE_INVALID","Tiqets catalogue response format needs verification.");
  return rows.slice(0,200).map(normalizeTiqetsProduct);
}
function validDate(value){
  const d=String(value??"");
  if(!/^\d{4}-\d{2}-\d{2}$/.test(d)||!Number.isFinite(Date.parse(d))||new Date(d).toISOString().slice(0,10)!==d)throw fail("TIQETS_DATE_INVALID","Enter a valid visit date.");
  return d;
}
export async function inspectTiqetsAvailability(id,startDate,endDate){
  id=tiqetsProductId(id);const start=validDate(startDate),end=validDate(endDate);
  if(end<start||Date.parse(end)-Date.parse(start)>30*86400000)throw fail("TIQETS_DATE_RANGE","Choose a date range of up to 31 days.");
  const body=await get("/products/"+id+"/availability?start_date="+start+"&end_date="+end,60000);
  return {productId:id,startDate:start,endDate:end,salesEnabled:typeof body.sales_enabled==="boolean"?body.sales_enabled:null,responseFields:Object.keys(body).slice(0,50),checkedAt:new Date().toISOString(),availabilityVerified:false};
}
// Native transaction boundary deliberately fails closed. Never call order endpoints with Essential credentials.
export function requireTiqetsNativeBooking(){throw fail("TIQETS_BOOKING_NOT_ENABLED","Native Tiqets reservations require approved Booking API access and sandbox acceptance.");}
