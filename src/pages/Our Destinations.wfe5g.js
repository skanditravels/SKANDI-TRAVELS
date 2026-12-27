import wixLocation from "wix-location-frontend";
import { session } from "wix-storage";
import { startBookingSearch } from "public/bookingSearch";
import { getPublicNetworkMapData } from "backend/SKANDI_CORE/networkMap.web";
import { APP_ROUTES, SITE_MAP, isSafeInternalRoute } from "public/siteMap";

const HTML_ID = "#htmlSkandiMap";
const HTML_SOURCE = "SKANDI_PUBLIC_NETWORK_MAP";
const PARENT_SOURCE = "SKANDI_WIX_PARENT";
const TYPES = ["destination", "hotel", "airport", "airline", "route"];

const MAP_VIEW_KEY="SKANDI_ATLAS_VIEW";
function validMapView(raw={}){
  if(!raw||typeof raw!=="object")return null;
  const mode=["destinations","collection","airports","airlines","explore"].includes(raw.mode)?raw.mode:"destinations";
  const region=typeof raw.region==="string"?raw.region.slice(0,120):"";
  const collection=["SELECT","SIGNATURE","EXCELSIOR"].includes(raw.collection)?raw.collection:"";
  const center=Array.isArray(raw.center)&&raw.center.length===2&&raw.center.every(v=>typeof v==="number"&&Number.isFinite(v))&&Math.abs(raw.center[0])<=180&&Math.abs(raw.center[1])<=85.05?raw.center:null;
  const zoom=typeof raw.zoom==="number"&&Number.isFinite(raw.zoom)&&raw.zoom>=1.25&&raw.zoom<=13?raw.zoom:null;
  const countryId=typeof raw.countryId==="string"&&/^[a-z0-9_:-]{1,160}$/i.test(raw.countryId)?raw.countryId:"";
  const scopeId=typeof raw.scopeId==="string"&&/^[a-z0-9_:-]{1,160}$/i.test(raw.scopeId)?raw.scopeId:countryId;
  const origin=/^[A-Z]{3}$/.test(raw.origin||"")?raw.origin:"";
  const airline=typeof raw.airline==="string"&&/^[a-z0-9_:-]{1,160}$/i.test(raw.airline)?raw.airline:"";
  const layer=["destinations","collection","experiences","transfers","airports","airlines"].includes(raw.layer)?raw.layer:mode;
  return {mode,region,collection,center,zoom,countryId,scopeId,origin,airline,layer};
}
function readMapView(){try{return validMapView(JSON.parse(session.getItem(MAP_VIEW_KEY)||"null"));}catch(_){return null;}}
function selection(query = {}) {
  const [type, ...parts] = String(query.pin || "").split(":");
  const id=parts.join(":");
  if (TYPES.includes(type) && id) return { type, id };
  const legacy = TYPES.find(key => query[key]);
  return legacy ? { type:legacy, id:String(query[legacy]) } : {};
}

$w.onReady(function () {
  const query=wixLocation.query||{};
  // Earlier Explore links used the map route with geographic query parameters.
  const legacyNetworkPin=/^city:[a-z0-9-]+:[a-z0-9-]*$/i.test(query.destination||"");
  if(!query.pin&&!legacyNetworkPin&&(query.country||query.state||query.region||query.destination||query.city||query.area||query.hotel||query.hotelId||query.view)) {
    const params=new URLSearchParams();
    for(const key of ["country","state","region","destination","city","area","hotel","hotelId","view"]) {
      if(typeof query[key]==="string"&&query[key].trim())params.set(key,query[key].trim().slice(0,160));
    }
    const route=params.has("hotel")||params.has("hotelId")||["hotels","hotel"].includes(params.get("view"))?APP_ROUTES.hotelList:APP_ROUTES.country;
    wixLocation.to(route+"?"+params.toString());
    return;
  }
  const mapHtml = $w(HTML_ID);
  let request,requestLanguage="",generation=0,lastMapData=null;
  const languages=["EN","SV","NO","DA","FI"],currencies=["USD","SEK","NOK","DKK","EUR"];
  const normalizeLanguage=v=>languages.includes(v)?v:"EN";
  const send = (type, payload) => mapHtml.postMessage({ source:PARENT_SOURCE, type, payload });

  async function sendMapData(input={}) {
    const token=++generation,language=normalizeLanguage(input.language);
    const params=wixLocation.query||{};
    const transfers=params.atlasLayer==="transfers"&&!params.atlasScope&&!params.pin;
    try {
      if(!request||requestLanguage!==language){requestLanguage=language;const job=getPublicNetworkMapData({language});request=job;job.then(()=>{if(request===job)request=null;},()=>{if(request===job)request=null;});}
      const mapData = await request;
      if(token!==generation)return;
      lastMapData=mapData;
      send("SKANDI_MAP_DATA", {
        ...mapData,
        selection:transfers?{}:selection(params),
        mapView:transfers?validMapView({layer:"transfers"}):readMapView(),
        transferId:transfers&&typeof params.transfer==="string"?params.transfer.slice(0,160):"",
        transferAirport:transfers&&/^[A-Z]{3}$/.test(params.airport||"")?params.airport:"",
        sharedScope:typeof wixLocation.query?.atlasScope==="string"&&/^[a-z0-9_:-]{1,160}$/i.test(wixLocation.query.atlasScope)?wixLocation.query.atlasScope:"",
        sharedView:validMapView({layer:wixLocation.query?.atlasLayer,collection:wixLocation.query?.atlasTier,origin:wixLocation.query?.atlasOrigin,airline:wixLocation.query?.atlasAirline}),
        paths:{ atlas:SITE_MAP.destinations, explore:APP_ROUTES.country, hotels:APP_ROUTES.hotelList, booking:APP_ROUTES.bookingFlow }
      });
    } catch (error) {
      console.error("[Our Destinations]", error);
      if(token===generation)send("SKANDI_MAP_ERROR", { message:"The map couldn’t load. Try again." });
    }
  }

  mapHtml.onMessage(async event => {
    const message = event.data || {};
    if (message.source !== HTML_SOURCE) return;
    if (message.type === "SKANDI_MAP_READY" || message.type === "SKANDI_MAP_REFRESH") await sendMapData(message.payload||{});
    if(message.type==="SKANDI_MAP_BOOKING_SEARCH"){
      try{
        const p=message.payload||{},origin=String(p.origin||"").toUpperCase(),destination=String(p.destination||"").toUpperCase();
        const known=new Set((lastMapData?.airports||[]).map(a=>String(a.iata||a.iataCode||a.iata_code||a.code||a.id||"").toUpperCase()));
        const validDate=v=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
        const adults=Number(p.adults),departureDate=p.departureDate,returnDate=p.returnDate;
        if(!/^[A-Z]{3}$/.test(origin)||!/^[A-Z]{3}$/.test(destination)||!known.has(origin)||!known.has(destination)||origin===destination||!validDate(departureDate)||departureDate<new Date().toISOString().slice(0,10)||!validDate(returnDate)||returnDate<=departureDate||!Number.isInteger(adults)||adults<1||adults>9)throw Error("INVALID_SEARCH");
        const childAges=Array.isArray(p.childAges)?p.childAges:[];
        if(childAges.length>6||adults+childAges.length>9||childAges.some(a=>!Number.isInteger(a)||a<2||a>17))throw Error("INVALID_SEARCH");
        const path=startBookingSearch({tripType:"flightOnly",origin,originIata:origin,destination,destinationIata:destination,departureDate,returnDate,adults,children:childAges.length,childAges,language:normalizeLanguage(p.language),currency:currencies.includes(p.currency)?p.currency:"USD"},"SKANDI_EXPLORE");
        send("SKANDI_MAP_BOOKING_NAVIGATING",{});wixLocation.to(path);
      }catch(_){send("SKANDI_MAP_BOOKING_ERROR",{code:"INVALID_SEARCH"});}
      return;
    }
    if(message.type==="SKANDI_MAP_VIEW"){const view=validMapView(message.view);if(view)try{session.setItem(MAP_VIEW_KEY,JSON.stringify(view));}catch(_){}return;}
    if (message.type === "SKANDI_MAP_STATE") {
      const { type, id } = message.state || {};
      if (TYPES.includes(type) && typeof id === "string" && /^[a-z0-9_:-]{1,160}$/i.test(id)) {
        const pin = type + ":" + id;
        if (wixLocation.query?.pin !== pin) wixLocation.queryParams.add({ pin });
      } else if (!type && !id) {
        const keys = ["pin", ...TYPES].filter(key => wixLocation.query?.[key] !== undefined);
        if (keys.length) wixLocation.queryParams.remove(keys);
      }
    }
    if (message.type === "SKANDI_MAP_NAVIGATE") {
      const path = String(message.url || "");
      if (isSafeInternalRoute(path) && !/^\/_(?:functions|api)(?:\/|$)/i.test(path)) wixLocation.to(path);
    }
  });

  wixLocation.onChange(() => send("SKANDI_MAP_SELECTION", selection(wixLocation.query)));
});
