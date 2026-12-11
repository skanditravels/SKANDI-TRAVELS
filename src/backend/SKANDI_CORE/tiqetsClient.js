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
const obj=v=>v&&typeof v==="object"&&!Array.isArray(v)?v:{};
const arr=v=>Array.isArray(v)?v:[];
const num=v=>typeof v==="number"&&Number.isFinite(v)?v:null;
const flag=v=>typeof v==="boolean"?v:null;
const strs=(v,max=100)=>arr(v).slice(0,max).map(x=>clean(x,1000)).filter(Boolean);
const langOf=v=>["en","sv","no","da","fi","de","fr","es","it","nl","pt"].includes(clean(v,5).toLowerCase())?clean(v,5).toLowerCase():"en";
const currencyOf=v=>/^[A-Z]{3}$/.test(clean(v,3).toUpperCase())?clean(v,3).toUpperCase():"EUR";
const idOrEmpty=v=>/^[1-9][0-9]{0,15}$/.test(String(v??""))?String(v):"";
function pathWith(path,params){const q=new URLSearchParams();for(const [key,value] of Object.entries(params))if(value!==""&&value!==null&&value!==undefined)q.set(key,String(value));return path+"?"+q.toString();}
function pageOf(input){const n=Number(input.page);return Number.isInteger(n)&&n>=1&&n<=10000?n:1;}
function pageSize(input){const n=Number(input.pageSize);return Number.isInteger(n)&&n>=1&&n<=100?n:50;}
function pagination(body,input){const p=obj(body.pagination),page=Number(p.page)||pageOf(input),size=Number(p.page_size)||pageSize(input),total=num(p.total);return {page,pageSize:size,total,hasMore:total!==null?page*size<total:false};}
function safeProductUrl(value,id){try{const u=new URL(value);if(u.protocol!=="https:"||u.hostname!=="www.tiqets.com"||u.username||u.password||!new RegExp("-p"+id+"(?:/|$)").test(u.pathname))return "";return u.href;}catch(_){return "";}}

export function tiqetsProductId(value){
  const id=String(value??"").trim();
  if(!/^[1-9][0-9]{0,15}$/.test(id))throw fail("TIQETS_ID_INVALID","Enter a valid numeric Tiqets product ID.");
  return id;
}
function timeout(promise,ms){
  let timer;return Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(fail("TIQETS_TIMEOUT","Tiqets did not respond. Try again later.")),ms)})]).finally(()=>clearTimeout(timer));
}
async function get(path,ttl=60000){
  const endpoint=path.split("?")[0];
  if(!/^\/(?:products(?:\/[1-9][0-9]{0,15}(?:\/(?:checkout_information|availability|opening_times|product-variants))?)?|countries|cities|tags|experiences|temporary-events)$/.test(endpoint))throw fail("TIQETS_PATH_INVALID","Unsupported supplier request.");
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
    if(!value||typeof value!=="object"||value.success===false)throw fail("TIQETS_RESPONSE_INVALID","Tiqets returned an unexpected response.");
    if(cache.size>=100)cache.delete(cache.keys().next().value);
    cache.set(path,{value,expires:Date.now()+ttl});return value;
  })();pending.set(path,work);try{return await work}finally{pending.delete(path)}
}
export function normalizeTiqetsProduct(raw,{imageAccess=false}={}){
  if(!raw||typeof raw!=="object"||Array.isArray(raw))throw fail("TIQETS_RESPONSE_INVALID","Unexpected Tiqets product format.");
  const id=tiqetsProductId(raw.id??raw.product_id),name=clean(raw.title);
  if(!name)throw fail("TIQETS_RESPONSE_INVALID","Tiqets product title is missing.");
  const venue=obj(raw.venue),start=obj(raw.starting_point),rating=obj(raw.ratings),geo=obj(raw.geolocation),cancel=obj(raw.cancellation);
  const images=imageAccess?arr(raw.images).slice(0,30).flatMap(image=>{try{const u=new URL(image.large||image.medium||image.small);if(u.protocol!=="https:"||u.username||u.password)return [];return [{url:u.href,altText:clean(image.alt_text,500),credit:clean(image.credits,500)}]}catch(_){return []}}):null;
  // Creative descriptions and images remain excluded pending rights. Preserve permitted facts and provider links.
  return {id,name,...(images!==null?{images,imageAccess:true,imagesCheckedAt:new Date().toISOString()}:{}),language:clean(raw.language,8),promoLabel:clean(raw.promo_label,100),saleStatus:clean(raw.sale_status,80),saleStatusReason:clean(raw.sale_status_reason,300),reopenDate:clean(raw.sale_status_expected_reopen,10),timezone:clean(raw.timezone,100),
    city:clean(raw.city_name??raw.city?.name??raw.city,200),country:clean(raw.country_name??raw.country?.name??raw.country,200),cityId:idOrEmpty(raw.city_id),countryId:idOrEmpty(raw.country_id),tagIds:arr(raw.tag_ids).map(idOrEmpty).filter(Boolean).slice(0,100),
    venue:{id:clean(venue.id,100),name:clean(venue.name,300),address:clean(venue.address,500),postalCode:clean(venue.postal_code,50)},
    meetingPoint:clean(start.address||venue.address,500),meetingLabel:clean(start.label,300),latitude:num(start.lat??geo.lat),longitude:num(start.lng??geo.lng),
    rating:num(rating.average),reviewCount:num(rating.total),tagline:clean(raw.tagline,1000),duration:clean(raw.duration,40),
    included:clean(raw.whats_included,4000),excluded:clean(raw.whats_excluded,4000),languages:strs(raw.languages),guideLanguages:strs(raw.live_guide_languages),audioGuideLanguages:strs(raw.audio_guide_languages),languageSelection:strs(raw.language_selection),
    advanceArrivalTime:clean(raw.advance_arrival_time,40),lastAdmissionWindow:clean(raw.last_admission_window,40),startingTime:clean(raw.starting_time,40),
    cancellation:{policy:clean(cancel.policy,100),window:num(cancel.window)},
    price:num(raw.price),displayPrice:num(raw.display_price),displayBookingFee:num(raw.display_booking_fee),currency:clean(raw.currency,3),
    productUrl:safeProductUrl(raw.product_url,id),checkoutUrl:safeProductUrl(raw.product_checkout_url,id),
    marketingRestrictions:strs(raw.marketing_restrictions),marketingRestrictionsDetailed:arr(raw.marketing_restrictions_detailed).slice(0,100).map(x=>({type:clean(x?.type,100),scope:clean(x?.scope,100),languages:strs(x?.languages),parameters:strs(x?.parameters),scopeGeolocation:clean(x?.scope_geolocation,300)})),
    instantTicket:flag(raw.instant_ticket_delivery),smartphoneTicket:flag(raw.smartphone_ticket),wheelchairAccess:flag(raw.wheelchair_access),skipLine:flag(raw.skip_line),ticketDelivery:clean(raw.ticket_delivery,100),daysBeforeVisitDelivery:num(raw.days_before_visit_delivery),exhibitions:arr(raw.exhibitions).slice(0,50).map(x=>({id:idOrEmpty(x.id),title:clean(x.title,300),fromDate:clean(x.from_date,10),toDate:clean(x.to_date,10)})),isPackage:flag(raw.is_package),packageProducts:arr(raw.package_products).map(idOrEmpty).filter(Boolean)};
}
async function hasTiqetsImageAccess(){try{return clean((await getSecret("TIQETS_IMAGE_ACCESS"))?.value,20).toLowerCase()==="enabled"}catch(_){return false}}
export async function getTiqetsProduct(id,input={}){
  id=tiqetsProductId(id);
  const body=await get(pathWith("/products/"+id,{lang:langOf(input.language),currency:currencyOf(input.currency)}),60000),product=normalizeTiqetsProduct(body.product??body,{imageAccess:await hasTiqetsImageAccess()});
  if(product.id!==id)throw fail("TIQETS_RESPONSE_INVALID","Tiqets returned a different product.");
  return product;
}
export async function searchTiqetsProducts(input={}){
  const params={lang:langOf(input.language),currency:currencyOf(input.currency),page_size:pageSize(input),page:pageOf(input),query:clean(input.query,160),country_id:idOrEmpty(input.countryId),city_id:idOrEmpty(input.cityId),tag_id:idOrEmpty(input.tagId)};
  const body=await get(pathWith("/products",params),300000),rows=Array.isArray(body)?body:body.products;
  if(!Array.isArray(rows))throw fail("TIQETS_RESPONSE_INVALID","Tiqets catalogue response format needs verification.");
  const imageAccess=await hasTiqetsImageAccess();
  return {items:rows.map(row=>normalizeTiqetsProduct(row,{imageAccess})),pagination:pagination(body,input)};
}
export async function listTiqetsProducts(input={}){return (await searchTiqetsProducts(input)).items;}
export async function listTiqetsReference(input={}){
  const type=clean(input.type,40);if(!["countries","cities","tags","experiences","temporary-events"].includes(type))throw fail("TIQETS_REFERENCE_INVALID","Choose a supported catalogue reference.");
  const params={lang:langOf(input.language),page_size:pageSize(input),page:pageOf(input)};
  if(["cities","experiences","temporary-events"].includes(type))params.country_id=idOrEmpty(input.countryId);
  if(type==="experiences")Object.assign(params,{currency:currencyOf(input.currency),city_id:idOrEmpty(input.cityId)});
  const body=await get(pathWith("/"+type,params),300000),rows=body[type==="temporary-events"?"events":type];
  if(!Array.isArray(rows))throw fail("TIQETS_RESPONSE_INVALID","Supplier reference response needs verification.");
  return {items:rows.slice(0,100).map(x=>({id:String(x.id??""),name:clean(x.name||x.title,300),countryId:idOrEmpty(x.country_id),country:clean(x.country_name,200),cityId:idOrEmpty(x.city_id)})).filter(x=>x.id&&x.name),pagination:pagination(body,input)};
}
function variantOf(v){return {id:idOrEmpty(v.id),label:clean(v.label,300),description:clean(v.description,1000),type:clean(v.variant_type,80),ageFrom:num(v.age_range?.age_from),ageTo:num(v.age_range?.age_to),minPerOrder:num(v.min_per_order),maxPerOrder:num(v.max_per_order),maxVisitors:num(v.maximum_visitors_per_ticket),addon:flag(v.is_addon),languages:strs(v.languages),languageSelection:strs(v.language_selection),requiresVisitorDetails:arr(v.requires_visitors_details).length>0,groupIds:arr(v.group_ids).map(idOrEmpty).filter(Boolean),validWith:arr(v.valid_with_variant_ids).map(idOrEmpty).filter(Boolean),cancellation:{policy:clean(v.cancellation?.policy,100),window:num(v.cancellation?.window)}};}
export async function getTiqetsProductDetails(id,input={}){
  const product=await getTiqetsProduct(id,input),lang=langOf(input.language);
  const results=await Promise.allSettled([get(pathWith("/products/"+product.id+"/checkout_information",{lang}),300000),get(pathWith("/products/"+product.id+"/product-variants",{lang}),300000)]);
  const checkout=results[0].status==="fulfilled"?obj(results[0].value):null;
  const variants=results[1].status==="fulfilled"&&Array.isArray(results[1].value.variants)?results[1].value.variants.map(variantOf).filter(v=>v.id):null;
  return {...product,checkout:checkout?{hasTimeslots:flag(checkout.has_timeslots),dynamicPricing:flag(checkout.has_dynamic_pricing),customerDetailsRequired:flag(checkout.customer_data_required_on_create_order),information:Object.fromEntries(["must_know","good_to_know","pre_purchase","usage","excluded","included","post_purchase"].map(key=>[key,clean(checkout.additional_information?.[key],4000)]))}:null,variants,resourceErrors:results.flatMap((r,i)=>r.status==="rejected"?[{resource:i?"variants":"checkout",code:r.reason?.code||"TIQETS_REQUEST_FAILED"}]:[])};
}
export async function getTiqetsOpeningTimes(id,startDate,endDate,input={}){
  id=tiqetsProductId(id);const start=validDate(startDate),end=validDate(endDate);
  if(end<start||Date.parse(end)-Date.parse(start)>89*86400000)throw fail("TIQETS_DATE_RANGE","Choose a range of up to 90 days.");
  const body=await get(pathWith("/products/"+id+"/opening_times",{lang:langOf(input.language),start_date:start,end_date:end}),300000);
  return {productId:id,startDate:start,endDate:end,openingTimes:body.opening_times??body.dates??null};
}
function validDate(value){
  const d=String(value??"");
  if(!/^\d{4}-\d{2}-\d{2}$/.test(d)||!Number.isFinite(Date.parse(d))||new Date(d).toISOString().slice(0,10)!==d)throw fail("TIQETS_DATE_INVALID","Enter a valid visit date.");
  return d;
}
export async function inspectTiqetsAvailability(id,startDate,endDate,input={}){
  id=tiqetsProductId(id);const start=validDate(startDate),end=validDate(endDate);
  if(end<start||Date.parse(end)-Date.parse(start)>30*86400000)throw fail("TIQETS_DATE_RANGE","Choose a date range of up to 31 days.");
  const body=await get(pathWith("/products/"+id+"/availability",{lang:langOf(input.language),currency:currencyOf(input.currency),start_date:start,end_date:end}),60000);
  const dates=Array.isArray(body.dates)&&body.dates.every(d=>typeof d?.date==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(d.date)&&d.date>=start&&d.date<=end)?body.dates.map(d=>({date:clean(d.date,10),availability:num(d.availability),price:num(d.price),currency:clean(d.currency,3),timeslots:arr(d.timeslots).map(t=>({id:idOrEmpty(t.id??t.timeslot_id),time:clean(t.time,40),timezone:clean(t.timezone,100),availability:num(t.availability),variants:arr(t.variants).map(v=>({id:idOrEmpty(v.id),maxTickets:num(v.max_tickets),currency:clean(v.currency,3),retailPrice:num(v.price_mediation?.total_retail_price_incl_vat??v.price_son?.total_retail_price_incl_vat),bookingFee:num(v.price_mediation?.booking_fee_incl_vat??v.price_son?.booking_fee_incl_vat),pricingRestriction:clean(v.pricing_restriction,300)}))}))})):null;
  return {productId:id,startDate:start,endDate:end,salesEnabled:flag(body.sales_enabled),nextAvailableDate:clean(body.next_available_date,10),maxTickets:num(body.max_tickets_per_order),minTickets:num(body.min_tickets_per_order),dynamicPricing:flag(body.dynamic_pricing),dates,variants:arr(body.variants).map(variantOf),responseFields:Object.keys(body).slice(0,50),checkedAt:new Date().toISOString(),availabilityVerified:Array.isArray(dates)&&typeof body.sales_enabled==="boolean"};
}
// A configured Sitebrand must match the attribution returned by the live API; never assume numeric partner ID.
export async function verifiedTiqetsAffiliateUrl(product){
  let sitebrand="";try{sitebrand=clean((await getSecret("TIQETS_SITEBRAND"))?.value,150)}catch(_){}
  if(!sitebrand||!/^[A-Za-z0-9_-]+$/.test(sitebrand)||product.saleStatus!=="available")return "";
  const raw=safeProductUrl(product.productUrl,product.id);if(!raw)return "";
  const u=new URL(raw);if(u.searchParams.get("partner")!==sitebrand)return "";
  return u.href;
}
// Native transaction boundary deliberately fails closed. Never call order endpoints with Essential credentials.
export function requireTiqetsNativeBooking(){throw fail("TIQETS_BOOKING_NOT_ENABLED","Native Tiqets reservations require approved Booking API access and sandbox acceptance.");}
