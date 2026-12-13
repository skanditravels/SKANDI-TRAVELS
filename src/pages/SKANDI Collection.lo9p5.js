// Canonical Collection bridge. Booking and support remain with their existing owners.
import wixLocationFrontend from "wix-location-frontend";
import { getPublicSkandiCollection } from "backend/SKANDI_CORE/publicContent.web";
import { getDestinationFlowCatalog } from "backend/SKANDI_CORE/destinationFlow.web";
import { createPublicSupportCase } from "backend/SKANDI_CORE/customerSupport.web";
import { createDestinationContent } from "public/destinationContent";
import { startBookingSearch } from "public/bookingSearch";
import { SITE_MAP, APP_ROUTES, isSafeInternalRoute } from "public/siteMap";

const SOURCE = "SKANDI_SIGNATURE_COLLECTION";
const PARENT = "SKANDI_WIX_PARENT";
const VERSION = "COLLECTION-2.0";
const EMBED_IDS = ["#skandiCollectionEmbed","#signatureCollectionEmbed","#skandiCollectionHtml","#signatureCollectionHtml","#html1"];
const LANGUAGES = ["EN","SV","NO","DA","FI"];
const CURRENCIES = ["USD","SEK","NOK","DKK","EUR"];
const TIERS = ["SELECT","SIGNATURE","EXCELSIOR"];
const text = (v,n=240) => String(v??"").trim().slice(0,n);
const upper = v=>text(v).toUpperCase();
const object = v=>v&&typeof v==="object"&&!Array.isArray(v)?v:{};
const arr = v=>Array.isArray(v)?v:[];
const lang = v=>LANGUAGES.includes(upper(v))?upper(v):"EN";
const currency = v=>CURRENCIES.includes(upper(v))?upper(v):"USD";
const date = v=>{const s=text(v,10);return /^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s?s:"";};
const iata = v=>/^[A-Z]{3}$/.test(upper(v))?upper(v):"";
const whole=(v,min,max)=>Number.isInteger(Number(v))&&Number(v)>=min&&Number(v)<=max?Number(v):null;
let catalog=[], items=[], revision=0, lastLanguage="", conciergeBusy=false;
const geo=createDestinationContent(()=>catalog,()=>({}),LANGUAGES);

function send(html,type,payload={},requestId=""){html.postMessage({source:PARENT,type,requestId,payload,timestamp:new Date().toISOString()});}
function navigate(path){if(!isSafeInternalRoute(path))throw Error("INVALID_COLLECTION_ROUTE");wixLocationFrontend.to(path);}
function getHtml(){for(const id of EMBED_IDS){try{const element=$w(id);if(element&&typeof element.onMessage==="function"&&typeof element.postMessage==="function")return{id,element};}catch(_){}}return null;}
function parseMessage(v){if(typeof v==="string"){try{return JSON.parse(v)}catch(_){return null}}return object(v);}
function routeFor(item,record){
  const key=item.routeKey;
  if(key==="destinations")return record?geo.geographyPath(record):"";
  if(key==="hotels")return record?geo.geographyPath(record,"hotel"):"";
  if(key==="tours")return SITE_MAP.tours+"?activity="+encodeURIComponent(item.id);
  if(key==="transfers")return SITE_MAP.transfers;
  if(key==="packages")return ""; // no released package-definition checkout contract
  return key==="carRental"?SITE_MAP.carRental:"";
}
function project(item){
  const record=geo.byId(item.id), hierarchy=record?geo.hierarchy(record):{}, d=object(record?.details);
  const country=hierarchy.country, region=hierarchy.region, city=hierarchy.city||hierarchy.destination;
  const airport=record?geo.airportFor(record):null;
  const destinationAirport=iata(airport?.details?.iata||airport?.code);
  const accommodationId=/^acc_[a-z0-9]+$/i.test(text(d.duffelAccommodationId||d.providerAccommodationId))?text(d.duffelAccommodationId||d.providerAccommodationId):"";
  const interests=[...arr(d.tags),...arr(d.goodFor),...arr(d.interests)].filter(v=>typeof v==="string").map(v=>text(v,80)).filter(Boolean).slice(0,30);
  return {...item,path:routeFor(item,record),country:country?.name||item.country||"",countryCode:country?.code||"",region:region?.name||"",city:city?.name||item.city||"",interests:[...new Set(interests)],destinationAirport,
    canPlan:Boolean(destinationAirport&&item.tier==="SELECT"&&item.type==="destinations"||destinationAirport&&item.tier==="SELECT"&&item.type==="hotels"&&accommodationId),
    canExplore:Boolean(routeFor(item,record))};
}
async function loadCollection(html,payload={},requestId=""){
  const token=++revision,language=lang(payload.language||payload.locale);
  lastLanguage=language;send(html,"SIGNATURE_COLLECTION_LOADING",{language},requestId);
  try{
    const [result,geography]=await Promise.all([getPublicSkandiCollection({language,collectionPage:true}),getDestinationFlowCatalog({})]);
    if(token!==revision)return;
    if(result?.ok!==true)throw Error("COLLECTION_UNAVAILABLE");
    catalog=geography?.ok===true?arr(geography.records):[];
    const seen=new Set();items=arr(result.items).filter(x=>x.catalogType==="SKANDI_COLLECTION"&&TIERS.includes(x.tier)&&x.id&&!seen.has(x.id)&&seen.add(x.id)).map(project);
    send(html,"SIGNATURE_COLLECTION_DATA",{...result,items,collectionItems:items,partners:[],airports:geo.airportDirectory(),geographyAvailable:geography?.ok===true,routes:{voy:SITE_MAP.voy,support:SITE_MAP.support,about:SITE_MAP.about},initialTier:TIERS.includes(upper(wixLocationFrontend.query?.tier))?upper(wixLocationFrontend.query.tier):""},requestId);
  }catch(error){if(token===revision)send(html,"SIGNATURE_COLLECTION_ERROR",{language,code:"COLLECTION_UNAVAILABLE"},requestId);}
}
function searchCriteria(payload){
  const id=text(payload.selectionId), selected=items.find(x=>x.id===id), record=selected&&geo.byId(id);
  if(!selected||!record||selected.canPlan!==true||selected.tier!=="SELECT")throw Error("COLLECTION_SELECTION_REQUIRED");
  const origin=iata(payload.origin), destination=selected.destinationAirport, departureDate=date(payload.departureDate),returnDate=date(payload.returnDate),adults=whole(payload.adults,1,9);
  const children=arr(payload.childAges).map(x=>whole(x,0,17)),rooms=whole(payload.rooms,1,9);
  if(!origin||origin===destination||!departureDate||!returnDate||returnDate<=departureDate||departureDate<new Date().toISOString().slice(0,10)||!adults||!rooms||children.length>6||children.includes(null))throw Error("COLLECTION_SEARCH_INVALID");
  const search=geo.v9BookingSearch({tripType:"package",origin,originIata:origin,destination,destinationIata:destination,departureDate,returnDate,adults,children:children.length,childAges:children,rooms,language:lang(payload.language),currency:currency(payload.currency),collectionLevel:"SELECT",skandiTier:"SELECT"},record);
  if(selected.type==="hotels"){
    const d=object(record.details),aid=text(d.duffelAccommodationId||d.providerAccommodationId);
    if(!/^acc_[a-z0-9]+$/i.test(aid))throw Error("COLLECTION_HOTEL_NOT_MAPPED");
    search.accommodationId=aid;
  }
  return search;
}
async function searchPackages(html,payload,requestId){
  try{const path=startBookingSearch(searchCriteria(payload),"SKANDI_COLLECTION");send(html,"SIGNATURE_PACKAGE_NAVIGATING",{path},requestId);navigate(path);}
  catch(_){send(html,"SIGNATURE_PACKAGE_ERROR",{code:"COLLECTION_SEARCH_INVALID"},requestId);}
}
async function concierge(html,p,requestId){
  if(conciergeBusy)return;
  const name=text(p.name,200),email=text(p.email,254),destination=text(p.destination,200),details=text(p.details,2000),travelDate=date(p.travelDate),travelers=whole(p.travelers,1,30);
  const budget=whole(p.budget,0,10000000),method=["VIDEO","WRITTEN"].includes(p.method)?p.method:"WRITTEN";
  const tier=TIERS.includes(upper(p.tier))?upper(p.tier):"EXCELSIOR";
  const selected=items.find(x=>x.id===text(p.selectionId)&&x.tier===tier);
  if(!name||!/^\S+@\S+\.\S+$/.test(email)||!destination||!travelers||p.consent!==true||budget===null){send(html,"COLLECTION_CONCIERGE_ERROR",{code:"INVALID_REQUEST"},requestId);return;}
  conciergeBusy=true;
  try{
    const result=await createPublicSupportCase({input:{fullName:name,email,category:"general",subCategory:"general-question",subject:"SKANDI "+tier+" travel consultation",source:"skandi-collection",sourcePage:SITE_MAP.skandiCollection,hasBooking:"no",destination,travelDate,message:["Collection: "+tier,selected?"Selection: "+selected.title:"", "Travelers: "+travelers, "Budget: "+(budget?budget+" "+currency(p.currency):"Not decided"),"Preferred contact: "+method,"Language: "+lang(p.language),details].filter(Boolean).join("\n")}});
    if(result?.ok!==true||!result.caseRef)throw Error("CASE_NOT_CONFIRMED");
    send(html,"COLLECTION_CONCIERGE_RESULT",{caseRef:text(result.caseRef,160)},requestId);
  }catch(_){send(html,"COLLECTION_CONCIERGE_ERROR",{code:"REQUEST_NOT_CONFIRMED"},requestId);}
  finally{conciergeBusy=false;}
}
$w.onReady(()=>{
  const resolved=getHtml();if(!resolved)return;
  const html=resolved.element;
  html.onMessage(async event=>{
    const message=parseMessage(event?.data);
    if(!message?.type||message.source!==SOURCE)return;
    const payload=object(message.payload),id=text(message.requestId,80);
    switch(message.type){
      case "SIGNATURE_COLLECTION_READY":case "SKANDI_COLLECTION_READY":case "SIGNATURE_COLLECTION_REFRESH":await loadCollection(html,payload,id);break;
      case "SIGNATURE_PACKAGE_SEARCH":await searchPackages(html,payload,id);break;
      case "COLLECTION_CONCIERGE_SUBMIT":await concierge(html,payload,id);break;
      case "COLLECTION_NAVIGATE":try{navigate(payload.path||message.path)}catch(_){send(html,"COLLECTION_NAVIGATION_ERROR",{},id)}break;
    }
  });
  send(html,"SIGNATURE_COLLECTION_HOST_READY",{protocolVersion:VERSION,embedId:resolved.id,route:SITE_MAP.skandiCollection});
});
