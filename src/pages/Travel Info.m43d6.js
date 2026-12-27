// /src/pages/Travel Info.m43d6.js
// SKANDI Travel Info v12 — canonical public Travel Info page bridge with airport guide and airport FIDS integration.
// Public reference content remains owned by SKANDI_CORE/publicContent; airport live/context requests reuse SKANDI_CORE/flightStatus.
/* global $w */

import wixSeoFrontend from "wix-seo-frontend";
import { inventoryGuidePath, inventorySeo, applyInventorySeo } from "public/inventorySeo";
import wixLocationFrontend from "wix-location-frontend";
import { currentMember } from "wix-members-frontend";
import { getCustomerTravelInfo } from "backend/SKANDI_CORE/customerProfile.web";
import { getAlexandraGlobal } from "public/alexandraGlobalBridge";
import {
  getPublicTravelInfoPayload,
  getPublicTravelInfoAircraft,
  searchPublicTravelRequirements
} from "backend/SKANDI_CORE/publicContent.web";
import { createPublicSupportCase } from "backend/SKANDI_CORE/customerSupport.web";
import { handleFlightStatusAction } from "backend/SKANDI_CORE/flightStatus.web";
import { getSwedaviaAirportInfo } from "backend/SKANDI_CORE/swedaviaAirports.web";
import { SITE_MAP, APP_ROUTES, isSafeInternalRoute } from "public/siteMap";

const SOURCE = "SKANDI_PUBLIC_TRAVEL_INFO";
const PARENT = "SKANDI_WIX_PARENT";
const VERSION = "SKANDI-TRAVEL-INFO-V12-AIRPORT-FIDS";
const BOOTSTRAP_TIMEOUT_MS = 15000;
let loadPromise = null;
let loadGeneration = 0;
let lastPayload = null;
let lastLanguage = "";
let pendingLanguage = "";
let latestAirportContext = 0;
let latestAirportFlights = 0;
let latestTripRequest = 0;

const clean = (value, max = 4000) => String(value ?? "").trim().slice(0, max);
const object = value => value && typeof value === "object" && !Array.isArray(value) ? value : {};

function resolveHtmlComponent(id) {
  try {
    const element = $w(id);
    if (!element) return null;
    if (typeof element.onMessage !== "function" || typeof element.postMessage !== "function") return null;
    return { id, element };
  } catch (_) { return null; }
}
function getHtml() {
  return resolveHtmlComponent("#travelInfoHtml") || resolveHtmlComponent("#travelInfoEmbed") || resolveHtmlComponent("#html1");
}
function parse(value) {
  if (typeof value === "string") { try { return JSON.parse(value); } catch (_) { return null; } }
  return value && typeof value === "object" ? value : null;
}
function post(html, type, payload = {}) {
  try { html.postMessage({ source: PARENT, type, payload, timestamp: new Date().toISOString() }); } catch (_) {}
}
function postError(html, error) {
  post(html, "TRAVEL_INFO_ERROR", { message: clean(error?.publicMessage || error?.message || "Travel information is temporarily unavailable.", 500) });
}
function travelInfoView(payload) {
  const query=wixLocationFrontend.query||{};
  const allowed=["airlines","airports"];
  const section=clean(query.section,40).toLowerCase();
  const tab=clean(query.tab,40).toLowerCase();
  const {hotels,transfers,tours,activities,tickets,...guides}=payload;
  return {...guides,airportFlightLookup:true,initialSection:allowed.includes(section)?section:"",initialItem:clean(query.item,240),initialTab:/^[a-z][a-z0-9-]*$/.test(tab)?tab:""};
}
async function applyTravelInfoSeo(payload){
  const {initialSection,initialItem}=travelInfoView(payload);
  const requested=initialItem.toLowerCase();
  const item=payload[initialSection]?.find(row=>[row.id,row.slug,row.iataCode,row.iata,row.code].some(value=>requested&&clean(value,240).toLowerCase()===requested));
  if(!item)return;
  const type=({airlines:"AIRLINE",airports:"AIRPORT"})[initialSection]||item.entityType;
  const record={...item,entityType:type,code:item.iataCode||item.iata||item.code,
    details:{summary:item.summary},media:[{role:"HERO",url:item.heroImage||item.image||item.logo}]};
  const path=inventoryGuidePath({...record,code:item.displayGroup?.codes?.[0]||record.code});
  if(path)await applyInventorySeo(wixSeoFrontend,inventorySeo(record,{path,location:item.city}));
}
function withTimeout(promise, timeoutMs, message) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const error = new Error(message);
      error.code = "TRAVEL_INFO_BOOTSTRAP_TIMEOUT";
      error.publicMessage = message;
      reject(error);
    }, timeoutMs);
  });
  return Promise.race([Promise.resolve(promise), timeout]).finally(() => clearTimeout(timer));
}
async function loadData(html, force = false, settings = {}) {
  const requested=clean(settings.language || lastLanguage || "EN",8).toUpperCase();
  const language=["EN","SV","NO","DA","FI"].includes(requested)?requested:"EN";
  if (loadPromise && !force && pendingLanguage===language) return loadPromise;
  if (lastPayload && !force && lastLanguage===language && !loadPromise) { post(html, "TRAVEL_INFO_DATA", travelInfoView(lastPayload)); return lastPayload; }
  pendingLanguage=language;
  const generation = ++loadGeneration;
  let currentLoad;
  currentLoad = (async () => {
    try {
      post(html, "TRAVEL_INFO_PROGRESS", { message: "Loading SKANDI Travel Info…" });
      const payload = await withTimeout(
        getPublicTravelInfoPayload({ language }),
        BOOTSTRAP_TIMEOUT_MS,
        "Travel information is taking longer than expected. Please try again."
      );
      if (generation !== loadGeneration) return null;
      if (!payload || typeof payload !== "object" || Array.isArray(payload) || payload.ok === false) throw new Error("Travel information could not be loaded. Please try again.");
      lastPayload = payload;
      lastLanguage = language;
      post(html, "TRAVEL_INFO_DATA", travelInfoView(payload));
      if(wixLocationFrontend.query?.item) await applyTravelInfoSeo(payload).catch(error=>console.warn("[Travel info metadata]",error?.message));
      return payload;
    } catch (error) {
      if (generation === loadGeneration) postError(html, error);
      return null;
    } finally { if (loadPromise === currentLoad) loadPromise = null; }
  })();
  loadPromise = currentLoad;
  return currentLoad;
}
async function createSupport(html, payload = {}) {
  const result = await withTimeout(createPublicSupportCase({
    input: {
      fullName: clean(payload.name || payload.fullName, 160), email: clean(payload.email, 320),
      bookingRef: clean(payload.bookingReference || payload.bookingRef, 80), category: clean(payload.category || "Travel Info", 120),
      message: clean(payload.message, 6000), sourcePage: SITE_MAP.travelInfo, source: "travel-info"
    }
  }), BOOTSTRAP_TIMEOUT_MS, "We could not confirm whether your request was sent. Please check for confirmation before sending again.");
  post(html, "TRAVEL_SUPPORT_RESULT", result || { ok: false, message: "We could not confirm whether your request was sent. Please check for confirmation before sending again." });
}
function navigate(path) {
  const target = clean(path, 1000);
  if (!target || !isSafeInternalRoute(target)) return;
  wixLocationFrontend.to(target);
}
function routeWithQuery(base, params = {}) {
  const [pathname, existing = ""] = base.split("?", 2);
  const query = new URLSearchParams(existing);
  for (const [key, value] of Object.entries(params)) { const next = clean(value, 240); if (next) query.set(key, next); }
  const suffix = query.toString();
  return suffix ? `${pathname}?${suffix}` : pathname;
}

async function requestTripInformation(html,payload={}){
  const requestId=clean(payload.requestId,100);
  if(!/^[A-Za-z0-9_-]{1,100}$/.test(requestId))return;
  const generation=++latestTripRequest;
  const reply=(body)=>{if(generation===latestTripRequest)post(html,"TRAVEL_INFO_TRIP_RESULT",{...body,requestId});};
  const getIdentity=async()=>{try{const member=await currentMember.getMember();return clean(member?._id||member?.id,180)}catch(_){return ""}};
  const memberId=await getIdentity();
  if(!memberId){reply({ok:false,status:"login-required"});return;}
  try{
    const bookingId=clean(payload.bookingId,80);
    if(bookingId&&!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(bookingId)){reply({ok:false,status:"unavailable"});return;}
    const result=await withTimeout(getCustomerTravelInfo(bookingId?{bookingId}:{}),20000,"Trip information is temporarily unavailable.");
    if(await getIdentity()!==memberId){reply({ok:false,status:"login-required"});return;}
    reply(result?.ok===true?result:{ok:false,status:"unavailable"});
  }catch(_){reply({ok:false,status:"unavailable"});}
}
async function openTravelInfoAlexandra(payload={}){
  const context=object(payload.context),library=clean(context.library,40);
  const allowed=["airlines","airports"];
  const code=clean(context.code,16).toUpperCase(),requested=clean(context.title,500);
  const item=allowed.includes(library)&&Array.isArray(lastPayload?.[library])?lastPayload[library].find(row=>
    (code&&[row.iataCode,row.iata,row.code].some(v=>clean(v,16).toUpperCase()===code))||
    (!code&&[row.name,row.title].some(v=>clean(v,500)===requested))):null;
  let contextPath=SITE_MAP.travelInfo;
  if(item){
    const key=library==="airlines"||library==="airports"?clean(item.iataCode||item.iata||item.code,16):clean(item.slug||item.id,180);
    const tab=clean(context.tab,40).toLowerCase();
    contextPath=routeWithQuery(SITE_MAP.travelInfo,{section:library,item:key,tab:/^[a-z][a-z0-9-]*$/.test(tab)?tab:""});
  }
  const bridge=getAlexandraGlobal();
  if(bridge&&await bridge.open({payload:{contextPath}}))return;
  wixLocationFrontend.to(SITE_MAP.support);
}
function handleAirportAction(payload = {}) {
  const kind = clean(payload.kind, 40).toUpperCase();
  const item = object(payload.item);
  const entityType = clean(item.entityType, 40).toUpperCase();
  const slug = clean(item.slug, 240);
  const destinationSlug = clean(item.destinationSlug, 240);
  if (kind === "TRANSFER") return wixLocationFrontend.to(routeWithQuery(SITE_MAP.transfers, { airport: payload.airportIata }));
  if (kind === "HOTEL") return wixLocationFrontend.to(routeWithQuery(SITE_MAP.hotels, { hotel: slug, destination: destinationSlug, airport: payload.airportIata }));
  if (kind === "EXPERIENCE") {
    const route = entityType === "ACTIVITY" ? SITE_MAP.activities : SITE_MAP.tours;
    return wixLocationFrontend.to(routeWithQuery(route, { item: slug, destination: destinationSlug, airport: payload.airportIata }));
  }
  if (kind === "DESTINATION") return wixLocationFrontend.to(routeWithQuery("/destinations/country/destination", { destination: destinationSlug || slug, airport: payload.airportIata }));
}
async function callFlightStatus(action, payload = {}) {
  const result = await handleFlightStatusAction({ action, payload: object(payload) });
  if (!result || result.ok === false) {
    const error = new Error(clean(result?.error || result?.message, 500) || "Flight information request failed.");
    error.publicMessage = clean(result?.publicMessage || result?.message, 500);
    throw error;
  }
  return result;
}

async function lookupAirportFlight(html, payload) {
  const requestId = clean(payload.requestId, 100);
  if (!/^[A-Za-z0-9_-]{1,100}$/.test(requestId)) return;
  const airport = clean(payload.iata, 8).toUpperCase();
  const boardType = clean(payload.boardType, 16);
  const date = clean(payload.date, 12);
  const parsedDate = new Date(`${date}T00:00:00Z`);
  const context = { requestId, iata: airport, boardType, date };
  const reply = result => post(html, "TRAVEL_INFO_AIRPORT_LOOKUP_RESULT", { ...result, ...context });
  if (!/^[A-Z]{3}$/.test(airport) || !["arrivals", "departures"].includes(boardType) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== date) {
    reply({ status: "unavailable" });
    return;
  }
  try {
    const result = await withTimeout(callFlightStatus("SEARCH", { mode: "airport", airport, boardType, date }),
      BOOTSTRAP_TIMEOUT_MS, "Airport flight information is taking longer than expected.");
    reply({ status: "ready", items: Array.isArray(result.items) ? result.items : [], meta: object(result.meta) });
  } catch (_) {
    reply({ status: "unavailable" });
  }
}

// Old product bookmarks belong in the existing product views, outside Travel Info.
function legacyProductPath(query) {
  const section=clean(query?.section,40).toLowerCase(),item=clean(query?.item,240);
  if(section==="hotels")return item?routeWithQuery(APP_ROUTES.hotelList,{hotelId:item}):SITE_MAP.hotels;
  if(section==="transfers"){
    const airport=clean(query.airport,16).toUpperCase();
    return routeWithQuery(SITE_MAP.destinations,{atlasLayer:"transfers",transfer:item,airport:/^[A-Z]{3}$/.test(airport)?airport:""});
  }
  if(["activities","tours","tickets"].includes(section))return routeWithQuery(SITE_MAP.tours,{activity:item});
  return "";
}

$w.onReady(() => {
  const target=legacyProductPath(wixLocationFrontend.query);
  if(target){wixLocationFrontend.to(target);return;}
  const resolved = getHtml();
  if (!resolved) { console.error("[SKANDI Travel Info v12] No compatible HTML component found. Tried #travelInfoHtml, #travelInfoEmbed, #html1."); return; }
  const html = resolved.element;
  html.onMessage(async event => {
    const message = parse(event?.data);
    if (!message || (message.source && message.source !== SOURCE)) return;
    const payload = object(message.payload);
    try {
      switch (clean(message.type, 120)) {
        case "TRAVEL_INFO_READY":
        case "TRAVEL_INFO_HTML_READY": await loadData(html, false, payload.settings || payload); return;
        case "TRAVEL_INFO_REFRESH": await loadData(html, true, payload.settings || payload); return;
        case "TRAVEL_INFO_REQUEST_AIRCRAFT": {
          const context = { scope: "aircraft", airlineKey: clean(payload.airlineKey || payload.airlineId || payload.airlineCode, 160), requestId: clean(payload.requestId, 160) };
          try {
            const result = await withTimeout(getPublicTravelInfoAircraft(payload), BOOTSTRAP_TIMEOUT_MS, "Aircraft information is taking longer than expected. Please try again.");
            if (!result || typeof result !== "object" || !Array.isArray(result.aircraft) || result.ok === false) throw new Error("Aircraft information could not be loaded. Please try again.");
            post(html, "TRAVEL_INFO_AIRCRAFT_DATA", { ...result, ...context });
          } catch (error) { post(html, "TRAVEL_INFO_ERROR", { ...context, message: clean(error?.publicMessage || "Aircraft information is temporarily unavailable. Please try again.", 500) }); }
          return;
        }
        case "TRAVEL_INFO_AIRPORT_CONTEXT_REQUEST": {
          const requestNumber = ++latestAirportContext;
          const requestId = clean(payload.requestId, 160);
          try {
            const result = await withTimeout(callFlightStatus("AIRPORT_CONTEXT", {
              iata: clean(payload.iata || payload.airport, 8), boardType: clean(payload.boardType || "departures", 20), requestSerial: requestNumber
            }), BOOTSTRAP_TIMEOUT_MS, "Airport information is taking longer than expected. Please try again.");
            if (requestNumber !== latestAirportContext) return;
            post(html, "TRAVEL_INFO_AIRPORT_CONTEXT_RESULT", { ...object(result), requestId });
          } catch (error) {
            if (requestNumber !== latestAirportContext) return;
            post(html, "TRAVEL_INFO_AIRPORT_CONTEXT_ERROR", { requestId, message: clean(error?.publicMessage || error?.message || "This airport guide is temporarily unavailable.", 500) });
          }
          return;
        }
        case "TRAVEL_INFO_AIRPORT_FLIGHTS_REQUEST": {
          const requestNumber = ++latestAirportFlights;
          const requestId = clean(payload.requestId, 160);
          try {
            const result = await withTimeout(callFlightStatus("SEARCH", {
              mode: "airport", airport: clean(payload.iata || payload.airport, 8), boardType: clean(payload.boardType || "departures", 20),
              includeBoth: payload.includeBoth === true
            }), BOOTSTRAP_TIMEOUT_MS, "Flight information is taking longer than expected. Please try again.");
            if (requestNumber !== latestAirportFlights) return;
            post(html, "TRAVEL_INFO_AIRPORT_FLIGHTS_RESULT", {
              items: Array.isArray(result.items) ? result.items : [], meta: object(result.meta), requestId,
              ...(result.error ? { error: clean(result.error, 500) } : {}),
              ...(result.alternate ? { alternate: object(result.alternate) } : {})
            });
          } catch (error) {
            if (requestNumber !== latestAirportFlights) return;
            post(html, "TRAVEL_INFO_AIRPORT_FLIGHTS_ERROR", { requestId, message: clean(error?.publicMessage || error?.message || "Flight information is temporarily unavailable.", 500) });
          }
          return;
        }
        case "TRAVEL_INFO_AIRPORT_LOOKUP_REQUEST": await lookupAirportFlight(html, payload); return;
        case "TRAVEL_INFO_AIRPORT_SCHEDULE": {
          const airport = clean(payload.iata, 3).toUpperCase();
          const boardType = payload.boardType === "arrivals" ? "arrivals" : "departures";
          if (/^[A-Z]{3}$/.test(airport)) wixLocationFrontend.to(routeWithQuery(APP_ROUTES.flightStatus, { airport, boardType, upcoming: payload.upcoming === false ? "" : "1" }));
          return;
        }
        case "TRAVEL_INFO_SWEDAVIA_REQUEST": {
          const requestId = clean(payload.requestId, 160);
          const iata = clean(payload.iata, 8).toUpperCase();
          const scope = clean(payload.scope, 20).toLowerCase();
          const language = clean(payload.language || "en", 8).toLowerCase();
          if (!requestId) return;
          try {
            const result = await withTimeout(
              getSwedaviaAirportInfo({ iata, scope, language }),
              BOOTSTRAP_TIMEOUT_MS,
              "Swedavia airport information is taking longer than expected."
            );
            post(html, "TRAVEL_INFO_SWEDAVIA_RESULT", { ...object(result), requestId, iata, scope, language });
          } catch (_) {
            post(html, "TRAVEL_INFO_SWEDAVIA_RESULT", { status: "unavailable", requestId, iata, scope, language });
          }
          return;
        }
        case "TRAVEL_INFO_AIRPORT_ACTION": handleAirportAction(payload); return;
        case "TRAVEL_INFO_REQUIREMENTS_SEARCH":
          post(html, "TRAVEL_INFO_REQUIREMENTS_SEARCHING", { message: "Checking current travel requirements…" });
          try {
            post(html, "TRAVEL_INFO_REQUIREMENTS_RESULT", await withTimeout(searchPublicTravelRequirements({
              language: clean(payload.language || "EN", 10), nationality: clean(payload.nationality, 120), residenceCountry: clean(payload.residenceCountry, 120),
              origin: clean(payload.origin, 120), transit: clean(payload.transit, 120), destination: clean(payload.destination, 120),
              departureDate: clean(payload.departureDate, 40), returnDate: clean(payload.returnDate, 40), documentType: clean(payload.documentType || "PASSPORT", 40)
            }), BOOTSTRAP_TIMEOUT_MS, "Travel requirements are taking longer than expected. Please try again."));
          } catch (error) { post(html, "TRAVEL_INFO_REQUIREMENTS_ERROR", { message: clean(error?.publicMessage || error?.message || "Travel requirements are temporarily unavailable.", 500) }); }
          return;
        case "TRAVEL_SUPPORT_REQUEST":
          try { await createSupport(html, payload); }
          catch (error) { post(html, "TRAVEL_SUPPORT_RESULT", { ok: false, message: clean(error?.publicMessage || "Your support request could not be confirmed. Please check for confirmation before sending again.", 500) }); }
          return;
        case "TRAVEL_INFO_WEATHER_REQUEST": post(html, "TRAVEL_INFO_WEATHER", { ok: false, locations: [], message: "Live weather is not configured in the canonical SKANDI backend yet." }); return;
        case "TRAVEL_INFO_TRIP_REQUEST": await requestTripInformation(html,payload); return;
        case "TRAVEL_INFO_OPEN_ALEXANDRA": await openTravelInfoAlexandra(payload); return;
        case "ALEXANDRA_MESSAGE":
        case "TRAVEL_INFO_AI_ASK": wixLocationFrontend.to(SITE_MAP.support); return;
        case "ALEXANDRA_RESET": post(html, "ALEXANDRA_RESPONSE", { ok: true, redirected: true, message: "Alexandra is available in SKANDI Support." }); return;
        case "MASTER_NAVIGATE":
        case "TRAVEL_INFO_NAVIGATE": navigate(payload.path || message.path); return;
        case "TRAVEL_INFO_OPEN_MY_TRIPS": wixLocationFrontend.to(APP_ROUTES.myTrips); return;
        case "TRAVEL_INFO_OPEN_PASSPORT_VISA": wixLocationFrontend.to(APP_ROUTES.passportVisa); return;
        case "TRAVEL_INFO_OPEN_BAGGAGE": wixLocationFrontend.to(APP_ROUTES.baggageAllowance); return;
        case "TRAVEL_INFO_OPEN_INSURANCE": wixLocationFrontend.to(APP_ROUTES.travelInsurance); return;
        default: return;
      }
    } catch (error) { postError(html, error); }
  });
  post(html, "TRAVEL_INFO_HOST_READY", { protocolVersion: VERSION, embedId: resolved.id, route: SITE_MAP.travelInfo });
  // The ready handshake supplies the selected language; metadata is applied to the accepted payload.
});
