import { publicWalkaroundPoint, walkaroundClips } from "backend/SKANDI_CORE/walkaroundSettings";
// /src/backend/SKANDI_CORE/publicContent.js
// SKANDI Public Content v12 — canonical public-experience and editorial read core.
//
// One public-content authority for About, SKANDI Collection and Travel Info.
// Reads only existing public-safe Inventory/Travel Info projections through the
// canonical Supabase transport. No page routing, booking mutation, support
// mutation, provider secrets, supplier costs or operational fields live here.

import { inventorySearchPriority, inventoryCatalogTier } from "backend/SKANDI_CORE/inventoryRanking";
import { reconcileAircraftSeats } from "backend/SKANDI_CORE/aircraftSeatConfiguration";
import { publicTerminalAirlines } from "backend/SKANDI_CORE/inventoryTravelGuide";
import { currentMember } from "wix-members-backend";
import { rpcRequest, restRequest } from "backend/SKANDI_CORE/supabaseServer";
import { requireStaffPortalSessionCore } from "backend/SKANDI_CORE/staffAuth";
import { checkExternalTravelRequirements } from "backend/SKANDI_CORE/travelRequirements";
import { inventoryCardImage, referenceInventoryBrand } from "public/inventoryMedia";
import { resolveVoyNavigation } from "public/voyNavigation";
import { getVoyPlacementSnapshotCore, getVoyRevisionEvidenceCore } from "backend/SKANDI_CORE/voyMagazine";

export const PUBLIC_CONTENT_VERSION = "SKANDI-PUBLIC-CONTENT-V12";

const READ_RPCS = new Set(["get_public_about_payload", "get_public_network_map_payload"]);
const COLLECTION_TYPES = "in.(SKANDI_COLLECTION,SKANDI_PARTNER)";
const PUBLISHED = "eq.PUBLISHED";
const ACTIVE = "eq.true";
const MAX_PUBLIC_ROWS = "1000";

const clean = (value, max = 6000) => String(value ?? "").trim().slice(0, max);
const upper = (value, max = 120) => clean(value, max).toUpperCase();
const arr = value => Array.isArray(value) ? value : [];
const obj = value => value && typeof value === "object" && !Array.isArray(value) ? value : {};
const num = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;

function jsonValue(value, fallback) {
  if (value === null || value === undefined || value === "") return fallback;
  if (typeof value === "object") return value;
  try { return JSON.parse(String(value)); }
  catch (_) { return fallback; }
}

function first(...values) {
  for (const value of values) {
    if (value !== null && value !== undefined && value !== "") return value;
  }
  return "";
}

async function select(table, query = {}) {
  const result = await restRequest({ table, method: "GET", query, prefer: "" });
  return Array.isArray(result) ? result : [];
}

export async function callPublicContentRpc(functionName) {
  if (!READ_RPCS.has(functionName)) throw new Error("PUBLIC_CONTENT_RPC_NOT_ALLOWED");
  return rpcRequest({ functionName, body: {} });
}

function localizedRecord(row = {}, language = "EN") {
  const wanted = upper(language, 5) || "EN";
  const localized = arr(row.localized);
  return obj(
    localized.find(item => upper(item?.language, 5) === wanted) ||
    localized.find(item => upper(item?.language, 5) === "EN") ||
    localized[0]
  );
}

function publicImage(row = {}) {
  const details = obj(row.details);
  const media = arr(row.media);
  const card = ["AIRLINE","AIRPORT"].includes(upper(row.entity_type,80))
    ? referenceInventoryBrand(row).thumbnailUrl : inventoryCardImage(media);
  if (card) return card;
  const preferred = media.find(item => item?.isPrimary === true || item?.is_primary === true) || media[0] || {};
  return clean(first(
    preferred.publicUrl,
    preferred.public_url,
    preferred.imageUrl,
    preferred.image_url,
    preferred.url,
    details.heroImageUrl,
    details.hero_image_url
  ), 2000);
}

function collectionTypeFor(entityType) {
  switch (upper(entityType, 80)) {
    case "CITY": case "STATE": case "REGION": case "DESTINATION": case "COUNTRY": case "AREA": return "destinations";
    case "HOTEL": return "hotels";
    case "GUIDED_TOUR": case "TOUR": case "ACTIVITY": case "PARTNER_TICKET": return "tours";
    case "AIRLINE": return "airlines";
    case "AIRPORT": return "airports";
    case "PACKAGE": return "packages";
    case "TRANSFER": return "transfers";
    case "CAR_RENTAL": return "car-rental";
    default: return "selected";
  }
}

function routeKeyFor(entityType) {
  switch (upper(entityType, 80)) {
    case "CITY": case "STATE": case "REGION": case "DESTINATION": case "COUNTRY": case "AREA": return "destinations";
    case "HOTEL": return "hotels";
    case "GUIDED_TOUR": case "TOUR": case "ACTIVITY": case "PARTNER_TICKET": return "tours";
    case "AIRLINE": case "AIRPORT": return "travelInfo";
    case "PACKAGE": return "packages";
    case "TRANSFER": return "transfers";
    case "CAR_RENTAL": return "carRental";
    default: return "";
  }
}

function collectionItem(row = {}, language = "EN") {
  const details = obj(row.details);
  const payload = obj(row.payload);
  const localized = localizedRecord(row, language);
  const catalogType = upper(row.collection_type || payload.catalogType, 80);
  const tier = inventoryCatalogTier(row);

  return {
    id: clean(row.id, 160),
    publicId: clean(row.public_id, 200),
    entityType: upper(row.entity_type, 80),
    type: collectionTypeFor(row.entity_type),
    routeKey: routeKeyFor(row.entity_type),
    typeLabel: clean(row.entity_type, 100).replace(/_/g, " "),
    code: clean(row.code, 100),
    slug: clean(row.slug, 300),
    title: clean(first(localized.pageTitle, localized.title, row.name, row.code), 500),
    summary: clean(first(localized.shortDescription, localized.short_description, localized.fullDescription, localized.description, details.summary), 2000),
    city: clean(first(details.city, details.locationCity), 200),
    country: clean(first(details.countryName, details.country), 200),
    imageUrl: publicImage(row),
    tier,
    catalogType,
    collectionLabel: clean(first(payload.publicLabel, catalogType === "SKANDI_PARTNER" ? "SKANDI Partners" : "SKANDI Collection"), 180),
    featured: row.featured === true,
    searchPriority: inventorySearchPriority(row)
  };
}

// Booking recommendations use the same published Inventory ownership boundary.
// Airline visibility is distinct from the searchable flag used by the editorial catalog.
export async function getPublicAirlineRecommendationTiersCore() {
  const rows = await select("inventory_canonical_entities_v", {
    select: "code,collection_type,partner_tier",
    entity_type: "eq.AIRLINE",
    status: PUBLISHED,
    active: ACTIVE,
    customer_visible: ACTIVE,
    collection_type: COLLECTION_TYPES,
    limit: MAX_PUBLIC_ROWS
  });
  return rows.map(row => ({ code:upper(row.code,80),tier:inventoryCatalogTier(row) }))
    .filter(item => /^[A-Z0-9]{2}$/.test(item.code) && item.tier);
}

export async function getPublicSkandiCollectionCore(input = {}) {
  const language = upper(input.language || "EN", 5) || "EN";
  const rows=[];
  for(let offset=0;offset<20000;offset+=1000){
    const page=await select("inventory_searchable_catalog_v", {
    select: "id,public_id,entity_type,code,name,slug,status,active,customer_visible,searchable,collection_type,partner_tier,search_priority,featured,details,payload,localized,media",
    status: PUBLISHED,
    active: ACTIVE,
    customer_visible: ACTIVE,
    searchable: ACTIVE,
    collection_type: COLLECTION_TYPES,
    order: "name.asc,id.asc",
    limit: MAX_PUBLIC_ROWS,offset:String(offset)
    });
    rows.push(...page);if(page.length<1000)break;
  }

  const projected = rows.map(row => collectionItem(row, language)).filter(item => item.title).sort((a,b)=>a.searchPriority-b.searchPriority||a.title.localeCompare(b.title));
  // The dedicated Collection storefront excludes airline partners and unassigned
  // memberships. Shared About/booking consumers keep the established projection.
  const items = input.collectionPage === true ? projected.filter(item => item.catalogType === "SKANDI_COLLECTION" && ["SELECT","SIGNATURE","EXCELSIOR"].includes(item.tier) && !["airlines","airports","selected"].includes(item.type)) : projected;
  const tiers = items.reduce((memo, item) => {
    const key = item.tier || "UNASSIGNED";
    memo[key] = (memo[key] || 0) + 1;
    return memo;
  }, {});
  const counts = items.reduce((memo, item) => {
    memo[item.type] = (memo[item.type] || 0) + 1;
    return memo;
  }, {});

  return {
    ok: true,
    source: "SUPABASE_INVENTORY_SEARCHABLE_CATALOG",
    version: PUBLIC_CONTENT_VERSION,
    language,
    items,
    collectionItems: items.filter(item => item.catalogType === "SKANDI_COLLECTION"),
    partners: items.filter(item => item.catalogType === "SKANDI_PARTNER"),
    tiers,
    counts,
    settings: {},
    generatedAt: new Date().toISOString()
  };
}

export async function getPublicAboutPayloadCore(input = {}) {
  const [about, collection] = await Promise.all([
    callPublicContentRpc("get_public_about_payload"),
    getPublicSkandiCollectionCore(input)
  ]);

  const base = obj(about);
  return {
    ...base,
    ok: base.ok !== false,
    source: "SKANDI_PUBLIC_CONTENT",
    version: PUBLIC_CONTENT_VERSION,
    partners: collection.partners,
    collection: {
      items: collection.collectionItems,
      tiers: collection.tiers,
      counts: collection.counts
    },
    generatedAt: new Date().toISOString()
  };
}

function genericTravelRow(row = {}) {
  return {
    id: clean(row.id || row.ID, 160),
    title: clean(first(row.title, row.Title, row.name), 500),
    slug: clean(row.slug, 300),
    category: clean(row.category, 160),
    body: clean(first(row.body, row.summary, row.information), 12000),
    summary: clean(first(row.summary, row.subtitle, row.body), 2500),
    image: clean(first(row.image_url, row.heroImageUrl, row.hero_image_url), 2000),
    image_url: clean(first(row.image_url, row.heroImageUrl, row.hero_image_url), 2000),
    sortOrder: num(first(row.sort_order, row.sortOrder), 100)
  };
}

function publicBaggagePayload(value) {
  const parsed = jsonValue(value, null);
  if (Array.isArray(parsed)) {
    const cabins = parsed.slice(0, 20).map(cabin => ({
      cabinType: clean(first(cabin?.cabin_type, cabin?.cabinType, cabin?.travel_class, cabin?.travelClass), 250),
      travelClass: clean(first(cabin?.travel_class, cabin?.travelClass, cabin?.cabin_type, cabin?.cabinType), 250),
      fares: arr(cabin?.fares).slice(0, 30).map(fare => {
        const allowance = obj(first(fare?.baggage_allowance, fare?.baggageAllowance));
        return {
          name: clean(fare?.name, 250),
          description: clean(fare?.description, 2500),
          underSeatBag: clean(first(allowance.under_seat_bag, allowance.underSeatBag), 1200),
          overheadCarryOn: clean(first(allowance.overhead_carry_on, allowance.overheadCarryOn), 1200),
          checkedBag: clean(first(allowance.checked_bag, allowance.checkedBag), 1200)
        };
      }).filter(fare => fare.name || fare.underSeatBag || fare.overheadCarryOn || fare.checkedBag)
    })).filter(cabin => cabin.cabinType || cabin.fares.length);
    if (cabins.length) return { mode: "structured", cabins };
  }
  const text = clean(value, 16000);
  return text ? { mode: "narrative", text } : { mode: "none" };
}

function publicAirline(row = {}) {
  const baggage = publicBaggagePayload(row.baggageAllowence);
  const cabins = jsonValue(row.cabinsJson, []);
  const sections = jsonValue(row.sectionsJson, {});
  const fleet = jsonValue(row.fleetSummaryJson, []);
  return {
    id: clean(row.ID || row.id, 160),
    name: clean(first(row.Title, row.shortName, row.iataCode), 500),
    title: clean(first(row.Title, row.shortName, row.iataCode), 500),
    shortName: clean(row.shortName, 250),
    iataCode: upper(row.iataCode, 8),
    icaoCode: upper(row.icaoCode, 12),
    code: upper(row.iataCode, 8),
    alliance: clean(row.alliance, 180),
    website: clean(row.website, 2000),
    contactUrl: clean(row.contactUrl, 2000),
    summary: clean(row.summary, 5000),
    primaryColor: clean(row.primaryColor, 40),
    accentColor: clean(row.accentColor, 40),
    logo: clean(first(row.logoFile, row.logoIcon), 2000),
    logoIcon: clean(row.logoIcon, 2000),
    heroImage: clean(row.heroAircraftUrl, 2000),
    checkInDeadline: clean(row.checkInDeadline, 2500),
    boarding: clean(row.boarding, 5000),
    lounges: jsonValue(row.lounges, []),
    cabins,
    sections,
    fleetSummary: fleet,
    baggage,
    baggageAllowance: baggage.mode === "narrative" ? baggage.text : "",
    mealInfo: jsonValue(row.foodDrinksJson, {}),
    wifiInfo: jsonValue(row.wifiOnboardJson, {}),
    childrenInfants: jsonValue(row.childrenInfantsJson, {}),
    ticketTypes: jsonValue(row.ticketTypesJson, {}),
    loyaltyProgram: clean(row.loyaltyProgram, 500),
    loyaltyProgramUrl: clean(row.loyaltyProgramUrl, 2000),
    hubs: jsonValue(row.hubsJson, []),
    disruption: jsonValue(row.delayCancellationJson,row.delayCancellationJson),
    damagedBaggage: jsonValue(row.damagedBaggageJson,row.damagedBaggageJson),
    lostBaggage: jsonValue(row.lostFoundJson,row.lostFoundJson),
    quickFacts: jsonValue(row.quickFactsJson,[]),
    sourceLinks: jsonValue(row.sourceUrlsJson,[]),
    sortOrder: num(row.sort_order, 100)
  };
}

function publicAirport(row = {}) {
  return {
    id: clean(row.ID || row.id, 160),
    name: clean(first(row.title, row.iata), 500),
    title: clean(first(row.title, row.iata), 500),
    iata: upper(row.iata, 8),
    iataCode: upper(row.iata, 8),
    icao: upper(row.icao, 12),
    icaoCode: upper(row.icao, 12),
    code: upper(row.iata, 8),
    city: clean(row.locationCity, 250),
    country: clean(row.country, 250),
    latitude: Number(row.latitude),
    longitude: Number(row.longitude),
    distanceToCityCenterKm: row.distanceToCityCenterKm ?? null,
    website: clean(row.website, 2000),
    contactUrl: clean(row.contactUrl, 2000),
    summary: clean(first(row.summary, row.body, row.information), 7000),
    body: clean(first(row.body, row.information, row.summary), 12000),
    heroImage: clean(first(row.heroImageUrl, row.image_url), 2000),
    image: clean(first(row.heroImageUrl, row.image_url), 2000),
    lounges: jsonValue(row.lounges, []),
    terminals: jsonValue(row.terminalsJson, []),
    transport: jsonValue(row.transportJson, []),
    airportHotels: jsonValue(row.airportHotels, []),
    foodDrinks: jsonValue(row.foodDrinksJson, []),
    lostFound: jsonValue(row.lostFoundJson, {}),
    destinationsServing: jsonValue(row.destinationsServing, []),
    timezone: clean(row.timezone, 160),
    sortOrder: num(first(row.sort_order, row.sortOrder), 100)
  };
}

async function loadPublicTravelInfoRows() {
  const [airlines, airports, articles, groups, topics, requirements] = await Promise.all([
    select("travel_info_airlines", { select: "*", active: ACTIVE, customer_visible: ACTIVE, status: PUBLISHED, order: "sort_order.asc", limit: "250" }),
    select("travel_info_airports", { select: "*", active: ACTIVE, customer_visible: ACTIVE, status: PUBLISHED, order: "sort_order.asc", limit: "500" }),
    select("travel_info_articles", { select: "id,title,slug,category,body,image_url,excerpt,path,kicker,tags,active,status,customer_visible,homepage_featured,sort_order", active: ACTIVE, customer_visible: ACTIVE, status: PUBLISHED, order: "sort_order.asc", limit: "1000" }),
    select("travel_info_faq_groups", { select: "id,group_id,title,subtitle,eyebrow,icon,active,sort_order", active: ACTIVE, order: "sort_order.asc", limit: "100" }),
    select("travel_info_faq", { select: "id,title,slug,category,body,image_url,active,sort_order,topicId,groupId,subtitle,bulletsJson,tags,featured,actionType,actionTarget,linkedLibrary", active: ACTIVE, order: "sort_order.asc", limit: "1000" }),
    select("travel_requirements", { select: "id,title,slug,category,body,image_url,active,sort_order", active: ACTIVE, order: "sort_order.asc", limit: "1000" })
  ]);

  return {
    airlines: airlines.map(publicAirline),
    airports: airports.map(row=>({...publicAirport(row),terminalAirlines:publicTerminalAirlines(row,airlines)})),
    // Product libraries are populated only by applyInventoryAuthorityToTravelInfoCore.
    // Legacy product tables are retained as historical data, not read by this path.
    hotels: [],
    transfers: [],
    tours: [],
    activities: [],
    tickets: [],
    articles: articles.map(row => ({ ...genericTravelRow(row), excerpt: clean(row.excerpt, 2500), path: clean(row.path, 500), kicker: clean(row.kicker, 300), tags: arr(row.tags) })),
    helpCenter: {
      groups: groups.map(row => ({ id: clean(row.group_id || row.id, 160), groupId: clean(row.group_id || row.id, 160), title: clean(row.title, 500), subtitle: clean(row.subtitle, 2500), eyebrow: clean(row.eyebrow, 300), icon: clean(row.icon, 120), sortOrder: num(row.sort_order, 100) })),
      topics: topics.map(row => ({ id: clean(row.id, 160), topicId: clean(row.topicId || row.id, 160), groupId: clean(row.groupId, 160), title: clean(row.title, 500), subtitle: clean(row.subtitle, 2500), body: clean(row.body, 12000), category: clean(row.category, 160), image: clean(row.image_url, 2000), bullets: jsonValue(row.bulletsJson, []), tags: clean(row.tags, 2000), featured: row.featured === true, actionType: clean(row.actionType, 100), actionTarget: clean(row.actionTarget, 500), linkedLibrary: clean(row.linkedLibrary, 100), sortOrder: num(row.sort_order, 100) }))
    },
    travelRequirements: requirements.map(genericTravelRow)
  };
}

export async function getPublicTravelInfoPayloadCore(input = {}) {
  const language = upper(input.language || "EN", 5) || "EN";
  const payload = await loadPublicTravelInfoRows();
  return {
    ok: true,
    source: "SUPABASE_TRAVEL_INFO",
    version: PUBLIC_CONTENT_VERSION,
    language,
    ...payload,
    generatedAt: new Date().toISOString()
  };
}

function publicAircraft(row = {}) {
  return {
    id: clean(row.id, 160), airlineId: clean(row.airline_id, 160), airlineCode: upper(row.airline_code, 8),
    aircraftCode: upper(row.aircraft_code, 30), aircraftName: clean(row.aircraft_name, 500), manufacturer: clean(row.manufacturer, 250),
    family: clean(row.family, 250), variant: clean(row.variant, 250), totalSeats: num(row.total_seats, 0), configuration: obj(row.configuration),
    displayTitle: clean(row.display_title, 500), displaySummary: clean(row.display_summary, 5000), heroImageUrl: clean(row.hero_image_url, 2000),
    exteriorImageUrl: clean(row.exterior_image_url, 2000), seatmapImageUrl: clean(row.seatmap_image_url, 2000), thumbnailImageUrl: clean(row.thumbnail_image_url, 2000),
    defaultCabinCode: clean(row.default_cabin_code, 80), defaultViewType: clean(row.default_view_type, 80), walkthroughTitle: clean(row.walkthrough_title, 500),
    walkthroughSubtitle: clean(row.walkthrough_subtitle, 2500), walkthroughStartSceneCode: clean(row.walkthrough_start_scene_code, 120),
    walkthroughAccuracyLabel: clean(row.walkthrough_accuracy_label, 500), sortOrder: num(row.sort_order, 100)
  };
}

async function selectWalkaroundPoints(table, query) {
  try {
    const rows = await select(table, { ...query, select: query.select + ",walkaround_settings" });
    const clips = await walkaroundClips(rows,select).catch(()=>new Map());
    return rows.map(row=>publicWalkaroundPoint(row,clips));
  } catch (error) {
    // Older installations may still have the original point tables. Do not mask permission or transport failures.
    const code = error?.supabase?.code || error?.details?.code || error?.code;
    if (!["42703","PGRST204"].includes(code) || !/walkaround_settings/i.test(error?.message || "")) throw error;
    return select(table, query);
  }
}

export async function getPublicTravelInfoAircraftCore(input = {}) {
  const airlineCode = upper(input.airlineCode, 8);
  const airlineId = clean(input.airlineId, 160);
  const query = { select: "*", active: ACTIVE, customer_visible: ACTIVE, status: PUBLISHED, order: "sort_order.asc", limit: "500" };
  if (airlineCode) query.airline_code = `eq.${airlineCode}`;
  else if (airlineId) query.airline_id = `eq.${airlineId}`;

  const aircraftRows = await select("travel_info_aircraft", query);
  const aircraftIds = aircraftRows.map(row => clean(row.id, 160)).filter(Boolean);
  if (!aircraftIds.length) return { ok: true, aircraft: [], cabins: [], views: [], hotspots: [], walkScenes: [], sceneHotspots: [] };
  const ids = `in.(${aircraftIds.join(",")})`;
  const [cabins, views, scenes] = await Promise.all([
    select("travel_info_aircraft_cabins", { select: "id,aircraft_id,cabin_code,cabin_name,rank,seat_count,summary,description,meal_title,meal_description,amenities,display_settings,active,sort_order", aircraft_id: ids, active: ACTIVE, order: "sort_order.asc", limit: "3000" }),
    select("travel_info_aircraft_views", { select: "id,aircraft_id,cabin_id,view_code,label,view_type,image_url,mobile_image_url,thumbnail_url,alt_text,caption,credit,is_default,active,sort_order", aircraft_id: ids, active: ACTIVE, order: "sort_order.asc", limit: "3000" }),
    select("travel_info_aircraft_walk_scenes", { select: "id,aircraft_id,scene_code,title,short_title,summary,image_url,mobile_image_url,forward_scene_code,back_scene_code,forward_label,back_label,active,sort_order", aircraft_id: ids, active: ACTIVE, order: "sort_order.asc", limit: "3000" })
  ]);
  const viewIds = views.map(row => row.id).filter(Boolean);
  const sceneIds = scenes.map(row => row.id).filter(Boolean);
  const [hotspots, sceneHotspots] = await Promise.all([
    viewIds.length ? selectWalkaroundPoints("travel_info_aircraft_hotspots", { select: "id,view_id,hotspot_code,label,title,description,x,y,action,focus_x,focus_y,focus_zoom,target_cabin_code,thumbnail_url,active,sort_order", view_id: `in.(${viewIds.join(",")})`, active: ACTIVE, order: "sort_order.asc", limit: "5000" }) : [],
    sceneIds.length ? selectWalkaroundPoints("travel_info_aircraft_scene_hotspots", { select: "id,scene_id,hotspot_code,label,title,description,hotspot_type,x,y,action,target_cabin_code,active,sort_order", scene_id: `in.(${sceneIds.join(",")})`, active: ACTIVE, order: "sort_order.asc", limit: "5000" }) : []
  ]);
  const byAircraft=new Map();
  for(const cabin of cabins){
    const rows=byAircraft.get(cabin.aircraft_id)||[];
    rows.push(cabin);
    byAircraft.set(cabin.aircraft_id,rows);
  }
  const aircraft=aircraftRows.map(row=>{
    const item=publicAircraft(row);
    const seats=reconcileAircraftSeats(row,byAircraft.get(row.id)||[]);
    if(seats.reconciled)item.configuration=seats.configuration;
    return item;
  });
  return { ok: true, source: "SUPABASE_TRAVEL_INFO_AIRCRAFT", version: PUBLIC_CONTENT_VERSION, aircraft, cabins, views, hotspots, walkScenes: scenes, sceneHotspots };
}

export async function getPublicBaggagePayloadCore(input = {}) {
  const payload = await getPublicTravelInfoPayloadCore(input);
  return {
    ok: true,
    source: "SUPABASE_TRAVEL_INFO_AIRLINES",
    version: PUBLIC_CONTENT_VERSION,
    airlines: payload.airlines.map(({ id, name, title, shortName, iataCode, icaoCode, logo, website, contactUrl, baggage, baggageAllowance }) => ({
      id, name, title, shortName, iataCode, icaoCode, logo, website, contactUrl, baggage, baggageAllowance
    })),
    guidance: [...payload.helpCenter.topics.filter(item=>item.topicId==="baggage"),...payload.articles.filter(item => /baggage|bagage/i.test(`${item.category} ${item.title} ${item.tags?.join?.(" ") || ""}`))],
    generatedAt: payload.generatedAt
  };
}

export async function getPublicPassportVisaPayloadCore(input = {}) {
  const [travel, destinations] = await Promise.all([
    getPublicTravelInfoPayloadCore(input),
    select("inventory_public_entities_v", { select: "id,entity_type,code,name,slug,details,localized,media,sort_priority", entity_type: "in.(COUNTRY,STATE,REGION,CITY,DESTINATION,AREA)", order: "sort_priority.asc,name.asc", limit: "2000" })
  ]);
  return {
    ok: true,
    version: PUBLIC_CONTENT_VERSION,
    requirements: travel.travelRequirements,
    guidance: travel.articles.filter(item => /passport|visa|entry|requirement/i.test(`${item.category} ${item.title} ${item.tags?.join?.(" ") || ""}`)),
    destinations: destinations.map(row => {
      const details = obj(row.details);
      const localized = localizedRecord(row, input.language || "EN");
      return {
        id: clean(row.id, 160), type: upper(row.entity_type, 80), code: clean(row.code, 100), slug: clean(row.slug, 300),
        title: clean(first(localized.pageTitle, localized.title, row.name), 500),
        passportSummary: clean(details.passportSummary, 8000), visaSummary: clean(details.visaSummary, 8000),
        importantInformation: clean(first(localized.importantInformation, localized.important_information), 8000)
      };
    }).filter(item => item.passportSummary || item.visaSummary || item.importantInformation),
    generatedAt: travel.generatedAt
  };
}

function publicRequirementRow(row = {}) {
  return {
    id: clean(row.id, 160),
    title: clean(row.title || "Travel requirement", 500),
    slug: clean(row.slug, 300),
    category: clean(row.category || "GUIDANCE", 160),
    body: clean(row.body, 12000),
    image: clean(row.image_url, 2000),
    payload: obj(row.payload),
    sortOrder: num(row.sort_order, 100)
  };
}

function publicProviderField(field = {}) {
  return {
    key: clean(first(field.key, field.code, field.name, field.label), 160),
    label: clean(first(field.label, field.title, field.name, field.key), 500),
    value: clean(first(field.value, field.summary, field.text, field.status), 5000),
    status: clean(field.status, 120),
    category: clean(field.category, 160),
    required: field.required === true
  };
}

export async function searchPublicTravelRequirementsCore(input = {}) {
  const nationality = upper(input.nationality, 3);
  const residenceCountry = upper(input.residenceCountry, 3);
  const origin = upper(input.origin, 12);
  const destination = upper(input.destination, 12);
  const departureDate = clean(input.departureDate, 20);
  const returnDate = clean(input.returnDate, 20);
  const documentType = upper(input.documentType || "PASSPORT", 40);

  if (!nationality || !destination) {
    return {
      ok: false,
      source: "ALTEA_SHARED_TRAVEL_REQUIREMENTS",
      version: PUBLIC_CONTENT_VERSION,
      status: "INPUT_REQUIRED",
      provider: "NONE",
      summary: "Nationality and destination are required to check travel requirements.",
      fields: [],
      notices: ["Enter your nationality and destination to continue."],
      guidance: []
    };
  }

  const localRows = (await select("travel_requirements", {
    select: "id,title,slug,category,body,image_url,payload,active,sort_order",
    active: ACTIVE,
    order: "sort_order.asc",
    limit: "300"
  })).map(publicRequirementRow);

  const needles = [nationality, residenceCountry, origin, destination]
    .filter(Boolean)
    .map(value => value.toLowerCase());
  const guidance = localRows.filter(row => {
    const haystack = `${row.title} ${row.category} ${row.body} ${JSON.stringify(row.payload)}`.toLowerCase();
    return !needles.length || needles.some(needle => haystack.includes(needle));
  }).slice(0, 30);

  let external = { connected: false, status: "NEEDS_PROVIDER", provider: "NONE", fields: [], notices: [] };
  try {
    external = await checkExternalTravelRequirements({
      cart: { searchContext: { origin, destination, departureDate, returnDate } },
      travelers: [{ id: "PUBLIC_LOOKUP", nationality, residenceCountry, documentType }]
    });
  } catch (_) {
    external = { connected: false, status: "PROVIDER_UNAVAILABLE", provider: "NONE", fields: [], notices: [] };
  }

  if (external.connected) {
    return {
      ok: true,
      source: "ALTEA_SHARED_TRAVEL_REQUIREMENTS",
      version: PUBLIC_CONTENT_VERSION,
      connected: true,
      provider: clean(external.provider || "CONFIGURED", 120),
      status: clean(external.status || "PROVIDER_RESULT", 120),
      summary: clean(external.summary || "Travel requirements checked.", 5000),
      fields: arr(external.fields).slice(0, 60).map(publicProviderField),
      notices: arr(external.notices).slice(0, 30).map(item => clean(item, 2500)).filter(Boolean),
      guidance,
      officialSourcesRequired: true,
      generatedAt: new Date().toISOString()
    };
  }

  return {
    ok: true,
    source: "ALTEA_SHARED_TRAVEL_REQUIREMENTS",
    version: PUBLIC_CONTENT_VERSION,
    connected: false,
    provider: "SKANDI_GUIDANCE",
    status: guidance.length ? "SKANDI_GUIDANCE_MATCHED" : "GUIDANCE_ONLY",
    summary: guidance.length
      ? "SKANDI guidance matched this nationality or route. This is not a live Timatic/IATA boarding decision."
      : "No route-specific SKANDI requirement record matched. Confirm official entry requirements before travel.",
    fields: [],
    notices: ["No live Timatic/IATA decision is represented unless the approved external provider is connected."],
    guidance,
    officialSourcesRequired: true,
    generatedAt: new Date().toISOString()
  };
}

function publicInsuranceProduct(row = {}, language = "EN") {
  const details = obj(row.details);
  const localized = localizedRecord(row, language);
  return {
    id: clean(row.id, 160),
    code: clean(row.code, 100),
    slug: clean(row.slug, 300),
    title: clean(first(localized.pageTitle, localized.title, row.name, row.code), 500),
    summary: clean(first(localized.shortDescription, localized.short_description, localized.fullDescription, localized.description, details.summary), 3000),
    imageUrl: publicImage(row),
    provider: clean(first(details.insurer, details.provider, details.supplierName, details.supplier), 500),
    market: clean(first(details.market, details.marketCode, details.country), 160),
    markets: arr(first(details.markets, details.marketCodes, details.countries)).map(item => clean(item, 100)).filter(Boolean),
    destinations: arr(first(details.destinations, details.destinationCodes)).map(item => clean(item, 160)).filter(Boolean),
    priceLabel: clean(first(details.priceLabel, details.displayPrice), 300),
    termsUrl: clean(first(details.termsUrl, details.policyTermsUrl), 2000),
    ipidUrl: clean(first(details.ipidUrl, details.productInformationDocumentUrl), 2000)
  };
}

export async function getPublicInsurancePayloadCore(input = {}) {
  const language = upper(input.language || "EN", 5) || "EN";
  const [travel, ancillaryRows] = await Promise.all([
    getPublicTravelInfoPayloadCore(input),
    select("inventory_public_entities_v", {
      select: "id,entity_type,code,name,slug,details,localized,media,sort_priority",
      entity_type: "eq.ANCILLARY",
      order: "sort_priority.asc,name.asc",
      limit: "500"
    })
  ]);
  const guidance = travel.articles.filter(item => /insurance|försäkring|forsikring|travel protection|cancellation protection/i.test(`${item.category} ${item.title} ${item.tags?.join?.(" ") || ""} ${item.body || ""}`));
  const products = ancillaryRows
    .map(row => publicInsuranceProduct(row, language))
    .filter(item => /insurance|försäkring|forsikring|travel protection|cancellation protection/i.test(`${item.title} ${item.summary} ${item.code} ${item.provider}`));
  return {
    ok: true,
    source: "SUPABASE_PUBLIC_INSURANCE_CONTENT",
    version: PUBLIC_CONTENT_VERSION,
    configured: guidance.length > 0 || products.length > 0,
    products,
    guidance,
    disclaimer: "Insurance availability, insurer, eligibility, price, coverage, exclusions and terms vary by booking and market. Only the terms shown for the specific offered product at checkout are authoritative.",
    generatedAt: travel.generatedAt
  };
}


// -----------------------------------------------------------------------------
// SKANDI v12 Editorial / VOY + Newsroom admin core
// Existing publicContent.js remains the single content authority. This section
// restores the full Magazine Manager feature contract against the live
// magazine_manager + newsroom tables without reintroducing FINAL/RIA services.
// -----------------------------------------------------------------------------

const EDITORIAL_SCHEMA = "magazine_manager";
const EDITORIAL_ENTITY_TYPES = new Set([
  "article", "asset", "campaign", "approval", "category", "banner",
  "travel_card", "brand_kit", "quality_report", "distribution_kit",
  "print_package", "api_attribution"
]);
const EDITORIAL_ISSUE_STATUSES = new Set(["DRAFT", "REVIEW", "PUBLISHED", "ARCHIVED"]);
const EDITORIAL_PAGE_STATUSES = new Set(["DRAFT", "IN PROGRESS", "REVIEW", "APPROVED", "PUBLISHED"]);
const EDITORIAL_PAGE_TEMPLATES = new Set([
  "cover", "contents", "brand-feature", "offers", "section-opener", "feature",
  "destination-grid", "nightlife", "experiences", "travel-well", "airline-guide",
  "airline-profile", "onboard-guide", "airport-guide", "route-map",
  "transfer-promise", "signature-collection", "back-cover",
    "advertisement", "photo-essay", "interview", "culinary", "itinerary", "spread-left", "spread-right"
]);
const EDITORIAL_FONTS = new Set([
  "Montserrat", "Inter", "Playfair Display", "Cormorant Garamond", "Georgia", "Arial"
]);
const EDITORIAL_IMAGE_FITS = new Set(["cover", "contain", "fill", "scale-down", "none"]);

function editorialText(value, max = 5000) { return String(value ?? "").trim().slice(0, max); }
function editorialObject(value) { return value && typeof value === "object" && !Array.isArray(value) ? value : {}; }
function editorialArray(value) { return Array.isArray(value) ? value : []; }
function editorialNow() { return new Date().toISOString(); }
function editorialEq(value) { return `eq.${editorialText(value, 500)}`; }
function editorialKey(prefix) {
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
}
function editorialRequiredId(value, label) {
  const v = editorialText(value, 180);
  if (!v || !/^[A-Za-z0-9._:-]+$/.test(v)) throw new Error(`VOY_INVALID_${String(label).toUpperCase()}`);
  return v;
}
function editorialOptionalId(value) {
  const v = editorialText(value, 180);
  return v ? editorialRequiredId(v, "id") : "";
}
function editorialInteger(value, min, max, label) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < min || n > max) throw new Error(`VOY_INVALID_${String(label).toUpperCase()}`);
  return n;
}
function editorialDate(value) {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
}
function editorialUrl(value) {
  const v = editorialText(value, 4000);
  return !v || /^https:\/\//i.test(v) ? v : "";
}
function editorialUrlOrPath(value) {
  const v = editorialText(value, 4000);
  if (!v) return "";
  if (/^https:\/\//i.test(v) || /^\/[A-Za-z0-9/_?&=.%+-]*$/.test(v)) return v;
  return "";
}
function editorialPath(value) {
  const v = editorialText(value, 1000);
  if (!v) return "";
  const route = resolveVoyNavigation(v);
  if (!route) throw new Error("VOY_INVALID_CTA_PATH: Choose a registered public SKANDI route.");
  return route;
}
function editorialHex(value, fallback) {
  const v = editorialText(value, 20);
  return /^#[0-9A-Fa-f]{6}$/.test(v) ? v : fallback;
}
function editorialFont(value, fallback) {
  const v = editorialText(value, 80);
  return EDITORIAL_FONTS.has(v) ? v : fallback;
}
function editorialImagePosition(value) {
  const v = editorialText(value || "center center", 60);
  return /^[a-z0-9.% -]+$/i.test(v) ? v : "center center";
}
function editorialStrings(value, maxItems = 50, maxLen = 160) {
  const list = Array.isArray(value) ? value : String(value || "").split(",");
  return list.map(x => editorialText(x, maxLen)).filter(Boolean).slice(0, maxItems);
}
function editorialJsonArray(value) {
  let list = value;
  if (typeof value === "string") {
    try { list = JSON.parse(value); } catch (_) { list = []; }
  }
  if (!Array.isArray(list)) return [];
  return JSON.parse(JSON.stringify(list.slice(0, 100)));
}
function editorialJsonObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const cleanValue = JSON.parse(JSON.stringify(value));
  if (JSON.stringify(cleanValue).length > 100000) throw new Error("VOY_ENTITY_TOO_LARGE");
  return cleanValue;
}
function editorialSlug(value) {
  const slug = editorialText(value, 240).toLowerCase().normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "").slice(0, 180);
  if (!slug) throw new Error("VOY_INVALID_SLUG");
  return slug;
}
function editorialProfileName(profile = {}) {
  return editorialText(profile.displayName || profile.fullName || profile.preferredName ||
    [profile.firstName, profile.lastName].filter(Boolean).join(" ") || profile.email || "VOY Editor", 240);
}
function editorialRole(session = {}) {
  if (session.isSystemAdmin === true) return "super_admin";
  if (session.canManage === true) return "admin";
  return "manager";
}
function editorialCanAccess(session = {}) {
  if (session.isSystemAdmin === true || session.canManage === true) return true;
  const values = [
    ...editorialArray(session.allowedApps), ...editorialArray(session.permissionKeys),
    ...editorialArray(session.permissionGroups), ...editorialArray(session.permissions),
    ...editorialArray(session.profile?.allowedApps), ...editorialArray(session.profile?.permissionKeys)
  ].map(v => editorialText(typeof v === "string" ? v : (v?.id || v?.key || v?.permission), 120).toLowerCase());
  return values.some(v => ["*", "all", "media-control", "marketing", "content", "newsroom", "system-admin"].includes(v));
}
async function editorialRows(table, query = {}, schema = EDITORIAL_SCHEMA) {
  const rows = await restRequest({ table, schema, method: "GET", query, prefer: "" });
  return Array.isArray(rows) ? rows : [];
}
async function editorialFirst(table, query = {}, schema = EDITORIAL_SCHEMA) {
  return (await editorialRows(table, { ...query, limit: query.limit || "1" }, schema))[0] || null;
}
async function editorialInsert(table, body, schema = EDITORIAL_SCHEMA) {
  const rows = await restRequest({ table, schema, method: "POST", body, prefer: "return=representation" });
  return Array.isArray(rows) ? rows[0] || null : rows || null;
}
async function editorialPatch(table, query, body, schema = EDITORIAL_SCHEMA) {
  const rows = await restRequest({ table, schema, method: "PATCH", query, body, prefer: "return=representation" });
  return Array.isArray(rows) ? rows[0] || null : rows || null;
}
async function editorialDelete(table, query, schema = EDITORIAL_SCHEMA) {
  return restRequest({ table, schema, method: "DELETE", query, prefer: "return=representation" });
}
async function currentWixMemberIdForEditorial() {
  const member = await currentMember.getMember().catch(() => null);
  return editorialText(member?._id || member?.id, 200);
}
export async function ensureEditorialContext() {
  const session = await requireStaffPortalSessionCore();
  if (!editorialCanAccess(session)) throw new Error("VOY_EDITOR_ACCESS_DENIED");
  const wixMemberId = await currentWixMemberIdForEditorial();
  if (!wixMemberId) throw new Error("VOY_NOT_AUTHENTICATED");

  // Canonical staffAuth is the authorization source of truth. The magazine
  // organization is only the relational partition key for VOY content; the
  // legacy dashboard_members table is not used as a second permission store.
  const organization = await editorialFirst("organizations", {
    select: "id,name,is_active", is_active: "eq.true", order: "created_at.asc"
  });
  const organizationId = editorialText(organization?.id, 80);
  if (!organizationId) throw new Error("VOY_ORGANIZATION_NOT_CONFIGURED");

  const role = editorialRole(session);
  return {
    session, wixMemberId, organizationId, role,
    profile: {
      ...editorialObject(session.profile),
      name: editorialProfileName(session.profile),
      role
    }
  };
}

function normalizeVoyIssue(input = {}) {
  const issueId = editorialRequiredId(input.issueId || input.issue_id || input._id, "issueId");
  const title = editorialText(input.title, 240);
  if (!title) throw new Error("VOY_ISSUE_TITLE_REQUIRED");
  const requestedStatus = String(input.publishStatus || input.publish_status || "DRAFT").toUpperCase();
  return {
    issue_id: issueId,
    title,
    edition: editorialText(input.edition, 160),
    slug: editorialSlug(input.slug || title),
    summary: editorialText(input.summary, 6000),
    cover_image_url: editorialUrl(input.coverImageUrl || input.cover_image_url),
    publish_status: EDITORIAL_ISSUE_STATUSES.has(requestedStatus) ? requestedStatus : "DRAFT",
    publish_date: editorialDate(input.publishDate || input.publish_date),
    featured: input.featured === true,
    categories: editorialStrings(input.categories, 40, 120),
    destinations: editorialStrings(input.destinations, 60, 160),
    search_text: editorialText(input.searchText || input.search_text, 20000),
    print_settings: editorialText(input.printSettings || input.print_settings, 6000),
    pdf_url: editorialUrl(input.pdfUrl || input.pdf_url || input.fileUrl),
    public_url: editorialUrlOrPath(input.publicUrl || input.public_url)
  };
}
function normalizeVoyPage(input = {}) {
  const pageId = editorialRequiredId(input.pageId || input.page_id || input._id, "pageId");
  const issueId = editorialRequiredId(input.issueId || input.issue_id, "issueId");
  const title = editorialText(input.title, 300);
  if (!title) throw new Error("VOY_PAGE_TITLE_REQUIRED");
  const template = editorialText(input.template, 80) || "feature";
  if (!EDITORIAL_PAGE_TEMPLATES.has(template)) throw new Error(`VOY_UNSUPPORTED_TEMPLATE:${template}`);
  const status = String(input.status || "DRAFT").toUpperCase();
  const imageFit = editorialText(input.imageFit || input.image_fit, 40);
  return {
    issue_id: issueId,
    page_id: pageId,
    page_no: editorialInteger(input.pageNo || input.page_no, 1, 500, "pageNo"),
    template,
    status: EDITORIAL_PAGE_STATUSES.has(status) ? status : "DRAFT",
    category: editorialText(input.category, 160),
    kicker: editorialText(input.kicker, 300),
    title,
    deck: editorialText(input.deck, 6000),
    body: editorialText(input.body, 100000),
    image_url: editorialUrl(input.imageUrl || input.image_url),
    secondary_image_url: editorialUrl(input.secondaryImageUrl || input.secondary_image_url),
    image_credit: editorialText(input.imageCredit || input.image_credit, 1000),
    image_fit: EDITORIAL_IMAGE_FITS.has(imageFit) ? imageFit : "cover",
    image_position: editorialImagePosition(input.imagePosition || input.image_position),
    destination: editorialText(input.destination, 300),
    cta_label: editorialText(input.ctaLabel || input.cta_label, 160),
    cta_path: editorialPath(input.ctaPath || input.cta_path),
    background_color: editorialHex(input.backgroundColor || input.background_color, "#ffffff"),
    text_color: editorialHex(input.textColor || input.text_color, "#103154"),
    accent_color: editorialHex(input.accentColor || input.accent_color, "#4dcad6"),
    heading_font: editorialFont(input.headingFont || input.heading_font, "Montserrat"),
    body_font: editorialFont(input.bodyFont || input.body_font, "Inter"),
    footer_text: editorialText(input.footerText || input.footer_text || "VOY by SKANDI · skanditravels.com", 500),
    blocks: editorialJsonArray(input.blocks),
    seo_notes: editorialText(input.seoNotes || input.seo_notes, 10000)
  };
}
function mapVoyIssue(row = {}) {
  return {
    issueId: row.issue_id, title: row.title, edition: row.edition || "", slug: row.slug || "",
    summary: row.summary || "", coverImageUrl: row.cover_image_url || "",
    publishStatus: row.publish_status || "DRAFT", publishDate: row.publish_date || null,
    publishedAt: row.published_at || null, featured: row.featured === true,
    categories: row.categories || [], destinations: row.destinations || [],
    searchText: row.search_text || "", printSettings: row.print_settings || "",
    pdfUrl: row.pdf_url || "", publicUrl: row.public_url || "", revision: row.revision || 1,
    createdAt: row.created_at, updatedAt: row.updated_at
  };
}
function mapVoyPage(row = {}) {
  return {
    pageId: row.page_id, issueId: row.issue_id, pageNo: row.page_no, template: row.template,
    status: row.status, category: row.category || "", kicker: row.kicker || "", title: row.title || "",
    deck: row.deck || "", body: row.body || "", imageUrl: row.image_url || "",
    secondaryImageUrl: row.secondary_image_url || "", imageCredit: row.image_credit || "",
    imageFit: row.image_fit || "cover", imagePosition: row.image_position || "center center",
    destination: row.destination || "", ctaLabel: row.cta_label || "", ctaPath: row.cta_path || "",
    backgroundColor: row.background_color || "#ffffff", textColor: row.text_color || "#103154",
    accentColor: row.accent_color || "#4dcad6", headingFont: row.heading_font || "Montserrat",
    bodyFont: row.body_font || "Inter", footerText: row.footer_text || "VOY by SKANDI · skanditravels.com",
    blocks: row.blocks || [], seoNotes: row.seo_notes || "", revision: row.revision || 1,
    createdAt: row.created_at, updatedAt: row.updated_at
  };
}
function normalizeVoyEntityType(value) {
  const type = editorialText(value, 80).toLowerCase();
  if (!EDITORIAL_ENTITY_TYPES.has(type)) throw new Error("VOY_INVALID_ENTITY_TYPE");
  return type;
}
function inferVoyEntityId(type, item = {}) {
  const keys = {
    article: ["articleId", "article_id", "_id"], asset: ["assetId", "asset_id", "_id", "id"],
    campaign: ["campaignId", "campaign_id", "_id"], approval: ["approvalId", "approval_id", "_id"],
    category: ["categoryId", "category_id", "_id"], banner: ["bannerId", "banner_id", "_id"],
    travel_card: ["cardId", "card_id", "_id"], brand_kit: ["brandKitId", "brand_kit_id", "name"],
    quality_report: ["reportId", "report_id", "_id"], distribution_kit: ["kitId", "kit_id", "_id"],
    print_package: ["packageId", "package_id", "_id"], api_attribution: ["attributionId", "attribution_id", "_id"]
  };
  for (const key of keys[type] || []) if (item[key]) return String(item[key]);
  return editorialKey(type.toUpperCase());
}
function mapVoyEntity(row = {}) {
  return {
    ...editorialObject(row.data), entityType: row.entity_type, entityId: row.entity_id,
    issueId: row.issue_id || "", active: row.is_active !== false, updatedAt: row.updated_at
  };
}
function groupVoyEntities(rows = []) {
  const out = {};
  for (const row of rows) {
    const key = row.entity_type;
    if (!out[key]) out[key] = [];
    out[key].push(mapVoyEntity(row));
  }
  return out;
}
function buildVoyAdminPayload(issueRows, pageRows, entityRows) {
  const grouped = groupVoyEntities(entityRows);
  return {
    issues: issueRows.map(mapVoyIssue), pages: pageRows.map(mapVoyPage),
    articles: grouped.article || [], assets: grouped.asset || [], campaigns: grouped.campaign || [],
    approvals: grouped.approval || [], categories: grouped.category || [], banners: grouped.banner || [],
    travelCards: grouped.travel_card || [], brandKits: grouped.brand_kit || [],
    qualityReports: grouped.quality_report || [], distributionKits: grouped.distribution_kit || [],
    printPackages: grouped.print_package || [], apiAttributions: grouped.api_attribution || []
  };
}
async function saveVoyIssueWithContext(context, input = {}) {
  const issue = normalizeVoyIssue(input);
  const existing = await editorialFirst("voy_issues", {
    select: "*", organization_id: editorialEq(context.organizationId), issue_id: editorialEq(issue.issue_id)
  });
  if (existing?.publish_status === "PUBLISHED" || existing?.publish_status === "ARCHIVED") {
    issue.publish_status = existing.publish_status;
  } else if (!["DRAFT", "REVIEW"].includes(issue.publish_status)) {
    issue.publish_status = "DRAFT";
  }
  const body = {
    organization_id: context.organizationId, ...issue, revision: Number(existing?.revision || 1),
    created_by_wix_member_id: existing?.created_by_wix_member_id || context.wixMemberId,
    updated_by_wix_member_id: context.wixMemberId, updated_at: editorialNow()
  };
  const saved = existing
    ? await editorialPatch("voy_issues", { id: editorialEq(existing.id) }, body)
    : await editorialInsert("voy_issues", { ...body, created_at: editorialNow() });
  if (!saved) throw new Error("VOY_SERVICE_UNAVAILABLE:save_issue");
  return mapVoyIssue(saved);
}
async function saveVoyPagesWithContext(context, inputPages, fallbackIssueId = "", { singlePage = false } = {}) {
  if (!Array.isArray(inputPages) || !inputPages.length || inputPages.length > 500) throw new Error("VOY_INVALID_PAGES");
  const output = [];
  for (const raw of inputPages) {
    const page = normalizeVoyPage({ ...raw, issueId: raw.issueId || fallbackIssueId });
    const existing = await editorialFirst("voy_pages", {
      select: "*", organization_id: editorialEq(context.organizationId), page_id: editorialEq(page.page_id)
    });
    if (singlePage) {
      const issue = await editorialFirst("voy_issues", {
        select: "organization_id,issue_id,publish_status", organization_id: editorialEq(context.organizationId), issue_id: editorialEq(page.issue_id)
      });
      if (!issue || issue.organization_id !== context.organizationId || issue.issue_id !== page.issue_id || issue.publish_status === "ARCHIVED") {
        throw new Error("VOY_INVALID_PAGE_ISSUE: Choose a current issue in your organization.");
      }
      if (existing && (existing.organization_id !== context.organizationId || existing.issue_id !== page.issue_id)) {
        throw new Error("VOY_PAGE_OWNERSHIP_MISMATCH");
      }
      const occupied = await editorialRows("voy_pages", {
        select: "organization_id,issue_id,page_id,page_no", organization_id: editorialEq(context.organizationId),
        issue_id: editorialEq(page.issue_id), page_no: editorialEq(page.page_no), limit: "2"
      });
      if (occupied.some(row => row.organization_id !== context.organizationId || row.issue_id !== page.issue_id || row.page_id !== page.page_id)) {
        throw new Error("VOY_DUPLICATE_PAGE_NUMBER: Another page already uses this number.");
      }
      // A new page is always a draft. Copying a previously approved page
      // cannot transfer its approval or publication state.
      if (!existing) page.status = "DRAFT";
    }
    const body = {
      organization_id: context.organizationId, ...page, revision: Number(existing?.revision || 1),
      created_by_wix_member_id: existing?.created_by_wix_member_id || context.wixMemberId,
      updated_by_wix_member_id: context.wixMemberId, updated_at: editorialNow()
    };
    const saved = existing
      ? await editorialPatch("voy_pages", { id: editorialEq(existing.id) }, body)
      : await editorialInsert("voy_pages", { ...body, created_at: editorialNow() });
    if (!saved) throw new Error("VOY_SERVICE_UNAVAILABLE:save_page");
    output.push(mapVoyPage(saved));
  }
  return output.sort((a, b) => a.pageNo - b.pageNo);
}

export async function getVoyAdminBootstrapCore() {
  const context = await ensureEditorialContext();
  const [issues, pages, entities] = await Promise.all([
    editorialRows("voy_issues", { select: "*", organization_id: editorialEq(context.organizationId), order: "updated_at.desc", limit: "500" }),
    editorialRows("voy_pages", { select: "*", organization_id: editorialEq(context.organizationId), order: "issue_id.asc,page_no.asc", limit: "2000" }),
    editorialRows("voy_entities", { select: "*", organization_id: editorialEq(context.organizationId), is_active: "eq.true", order: "updated_at.desc", limit: "3000" })
  ]);
  return { ok: true, profile: context.profile, role: context.role, apps: context.session.apps || [], ...buildVoyAdminPayload(issues, pages, entities) };
}
export async function saveVoyIssueCore(input = {}) {
  const context = await ensureEditorialContext();
  return { ok: true, issue: await saveVoyIssueWithContext(context, input.issue || input.item || input) };
}
export async function saveVoyIssuePackageCore(input = {}) {
  const context = await ensureEditorialContext();
  const issue = await saveVoyIssueWithContext(context, input.issue || {});
  const pages = await saveVoyPagesWithContext(context, input.pages || [], issue.issueId);
  return { ok: true, issue, pages };
}
export async function saveVoyPageCore(input = {}) {
  const context = await ensureEditorialContext();
  const pages = await saveVoyPagesWithContext(context, [input.page || input.item || input], "", { singlePage: true });
  return { ok: true, page: pages[0] };
}
export async function saveVoyPagesCore(input = {}) {
  const context = await ensureEditorialContext();
  const issueId = editorialRequiredId(input.issueId || input.pages?.[0]?.issueId || input.pages?.[0]?.issue_id, "issueId");
  if (input.replaceIssuePages === true) {
    await editorialDelete("voy_pages", {
      organization_id: editorialEq(context.organizationId),
      issue_id: editorialEq(issueId)
    });
  }
  const pages = await saveVoyPagesWithContext(context, input.pages || [], issueId);
  return { ok: true, pages };
}
export async function reorderVoyPagesCore(input = {}) {
  const context = await ensureEditorialContext();
  const issueId = editorialRequiredId(input.issueId, "issueId");
  const rows = editorialArray(input.pages);
  if (!rows.length || rows.length > 500) throw new Error("VOY_INVALID_PAGE_ORDER");
  const seen = new Set();
  for (const item of rows) {
    const pageId = editorialRequiredId(item.pageId, "pageId");
    const pageNo = editorialInteger(item.pageNo, 1, 500, "pageNo");
    if (seen.has(pageNo)) throw new Error("VOY_DUPLICATE_PAGE_NUMBER");
    seen.add(pageNo);
    await editorialPatch("voy_pages", {
      organization_id: editorialEq(context.organizationId), issue_id: editorialEq(issueId), page_id: editorialEq(pageId)
    }, { page_no: pageNo, updated_by_wix_member_id: context.wixMemberId, updated_at: editorialNow() });
  }
  return { ok: true, issueId, count: rows.length };
}
export async function deleteVoyPageCore(input = {}) {
  const context = await ensureEditorialContext();
  const pageId = editorialRequiredId(input.pageId, "pageId");
  await editorialDelete("voy_pages", { organization_id: editorialEq(context.organizationId), page_id: editorialEq(pageId) });
  return { ok: true, pageId };
}
export async function deleteVoyIssueCore(input = {}) {
  const context = await ensureEditorialContext();
  const issueId = editorialRequiredId(input.issueId, "issueId");
  const existing = await editorialFirst("voy_issues", {
    select: "id,publish_status", organization_id: editorialEq(context.organizationId), issue_id: editorialEq(issueId)
  });
  if (!existing) return { ok: true, issueId };
  if (existing.publish_status === "PUBLISHED") throw new Error("VOY_ARCHIVE_BEFORE_DELETE");
  await editorialDelete("voy_issues", { id: editorialEq(existing.id) });
  return { ok: true, issueId };
}
function validateVoyPublishPages(pages, context, issueId) {
  if (!Array.isArray(pages) || !pages.length || pages.length > 500) {
    throw new Error("VOY_ISSUE_HAS_NO_PAGES: Add and approve the issue pages before publishing.");
  }
  const numbers = new Set(), identifiers = new Set(), normalized = new Map();
  const validHttps = value => {
    if (typeof value !== "string" || /[\s\\<>]/.test(value)) return false;
    try { const url = new URL(value); return url.protocol === "https:" && !url.username && !url.password; }
    catch (_) { return false; }
  };
  const validLink = value => resolveVoyNavigation(value) || validHttps(value) ||
    typeof value === "string" && /^(mailto:[^<>\s\\]+|tel:\+?[0-9(). -]+)$/.test(value);
  for (const raw of pages) {
    if (raw.organization_id !== context.organizationId || raw.issue_id !== issueId) {
      throw new Error("VOY_PUBLICATION_OWNERSHIP_MISMATCH");
    }
    // APPROVED is the existing VOY page-editor status; READY belongs to the
    // separate website-presentation workflow and is not publication authority.
    if (!["APPROVED", "PUBLISHED"].includes(raw.status)) {
      throw new Error("VOY_PAGES_NOT_APPROVED: Review every page and set its status to APPROVED before publishing.");
    }
    const page = normalizeVoyPage(raw);
    if (numbers.has(page.page_no) || identifiers.has(page.page_id)) {
      throw new Error("VOY_DUPLICATE_PAGE_NUMBER: Give every page a unique number and identifier.");
    }
    numbers.add(page.page_no); identifiers.add(page.page_id); normalized.set(page.page_no, page);
    if (Boolean(page.cta_label) !== Boolean(page.cta_path)) {
      throw new Error("VOY_INVALID_CTA: Supply both the CTA label and its public path, or clear both.");
    }
    for (const field of ["image_url", "secondary_image_url"]) {
      if (raw[field] && !validHttps(raw[field])) throw new Error("VOY_INVALID_PAGE_IMAGE: Choose an HTTPS image from the approved asset library.");
    }
    if (!Array.isArray(raw.blocks) || raw.blocks.length > 100) throw new Error("VOY_INVALID_PAGE_BLOCKS");
    for (const block of raw.blocks) {
      if (!block || typeof block !== "object" || Array.isArray(block)) throw new Error("VOY_INVALID_PAGE_BLOCKS");
      for (const field of ["imageUrl", "secondaryImageUrl", "logoUrl", "secondaryLogoUrl"]) {
        if (block[field] && !validHttps(block[field])) throw new Error("VOY_INVALID_BLOCK_IMAGE: Choose an HTTPS image from the approved asset library.");
      }
      for (const field of ["path", "ctaPath"]) {
        if (block[field] && !resolveVoyNavigation(block[field])) throw new Error("VOY_INVALID_CTA_PATH: Choose a registered public SKANDI route.");
      }
      for (const field of ["href", "url"]) {
        if (block[field] && !validLink(block[field])) throw new Error("VOY_INVALID_BLOCK_LINK: Correct the block link before publishing.");
      }
      const targets = ["targetPage", "target_page", "pageTarget", "page", "pageNo"].map(field => block[field])
        .filter(value => value != null && !(typeof value === "string" && !value.trim()));
      for (const target of targets) {
        if (!["number", "string"].includes(typeof target) || !Number.isInteger(Number(target)) || Number(target) < 1 || Number(target) > pages.length) {
          throw new Error("VOY_INVALID_PAGE_TARGET: Link only to a page in this issue.");
        }
      }
      if ((block.cta || block.ctaLabel) && !block.path && !block.ctaPath && !block.href && !block.url && !targets.length && !page.cta_path) {
        throw new Error("VOY_INVALID_BLOCK_CTA: Add a destination for the block action or clear its label.");
      }
    }
  }
  if ([...numbers].some(number => number > pages.length)) {
    throw new Error("VOY_PAGE_ORDER_INCOMPLETE: Number issue pages consecutively from 1 before publishing.");
  }
  for (const page of normalized.values()) {
    if (!["spread-left", "spread-right"].includes(page.template)) continue;
    const leftNo = page.template === "spread-left" ? page.page_no : page.page_no - 1;
    const left = normalized.get(leftNo), right = normalized.get(leftNo + 1);
    if (leftNo < 2 || leftNo % 2 !== 0 || left?.template !== "spread-left" || right?.template !== "spread-right" ||
        !validHttps(left.image_url) || !validHttps(right.image_url) ||
        new URL(left.image_url).href !== new URL(right.image_url).href ||
        left.image_fit !== "cover" || right.image_fit !== "cover" ||
        left.image_position.toLowerCase() !== right.image_position.toLowerCase()) {
      throw new Error("VOY_INVALID_SPREAD: Pair an even left page with the following right page and use the same hero image, cover fit and position.");
    }
  }
}
async function strictVoyRead(table,query) {
  const rows = await restRequest({table,schema:EDITORIAL_SCHEMA,method:"GET",query,prefer:""});
  if (!Array.isArray(rows)) throw new Error("VOY_READ_UNAVAILABLE");
  return rows;
}
function assertVoyPublicationStamp(expected,issue,pages) {
  const validStamp = value => typeof value === "string" && Number.isFinite(Date.parse(value));
  const validRevision = value => Number.isSafeInteger(value) && value >= 1;
  if (!expected || !validRevision(expected.issueRevision) || !validStamp(expected.issueUpdatedAt) ||
      !Array.isArray(expected.pages) || expected.pages.length > 500 ||
      expected.pages.some(page=>!page||typeof page.pageId!=="string"||!validRevision(page.revision)||!validStamp(page.updatedAt))) {
    throw new Error("VOY_PUBLISH_REFRESH_REQUIRED: Reload the issue and all pages before publishing.");
  }
  const stamps = new Map(expected.pages.map(page=>[page.pageId,page]));
  if (issue.revision !== expected.issueRevision || issue.updated_at !== expected.issueUpdatedAt ||
      stamps.size !== expected.pages.length || stamps.size !== pages.length ||
      pages.some(page=>{const stamp=stamps.get(page.page_id);return !stamp||stamp.revision!==page.revision||stamp.updatedAt!==page.updated_at;})) {
    throw new Error("VOY_PUBLISH_CONFLICT: The saved issue or its pages changed. Reload and review before publishing.");
  }
}
export async function publishVoyIssueCore(input = {}) {
  const context = await ensureEditorialContext();
  if (input.issue != null || input.pages != null) throw new Error("VOY_PUBLISH_SAVE_FIRST: Save and review the issue separately before publishing.");
  const issueId = editorialRequiredId(input.issueId, "issueId");
  const issues = await strictVoyRead("voy_issues",{
    select:"organization_id,issue_id,publish_status,revision,updated_at",
    organization_id:editorialEq(context.organizationId),issue_id:editorialEq(issueId),limit:"2"
  });
  if (issues.length!==1 || issues[0].organization_id!==context.organizationId || issues[0].issue_id!==issueId ||
      !["DRAFT","REVIEW","PUBLISHED"].includes(issues[0].publish_status)) throw new Error("VOY_INVALID_ISSUE");
  const pages = await strictVoyRead("voy_pages", {
    select: "*", organization_id: editorialEq(context.organizationId), issue_id: editorialEq(issueId),
    order: "page_no.asc", limit: "501"
  });
  validateVoyPublishPages(pages, context, issueId);
  assertVoyPublicationStamp(input.expected,issues[0],pages);
  // The existing RPC creates the immutable snapshot transactionally. It has no
  // expected-revision argument: concurrent editor changes between this preflight
  // and the RPC remain a provider-contract limitation, not a claimed lock.
  const result = await rpcRequest({
    schema: EDITORIAL_SCHEMA,
    functionName: "publish_voy_issue",
    body: { p_organization_id: context.organizationId, p_issue_id: issueId, p_wix_member_id: context.wixMemberId }
  });
  const published = Array.isArray(result) ? result[0] : result;
  if (!published) throw new Error("VOY_PUBLISH_EMPTY_RESULT");
  const slug = published.payload?.issue?.slug || issueId;
  return {
    ok: true, issueId, revision: published.revision,
    publishedAt: published.published_at || editorialNow(),
    publicUrl: `/voy-magazine?issue=${encodeURIComponent(slug)}`
  };
}
export async function archiveVoyIssueCore(input = {}) {
  const context = await ensureEditorialContext();
  const issueId = editorialRequiredId(input.issueId, "issueId");
  await editorialPatch("voy_issues", {
    organization_id: editorialEq(context.organizationId), issue_id: editorialEq(issueId)
  }, { publish_status: "ARCHIVED", featured: false, updated_by_wix_member_id: context.wixMemberId, updated_at: editorialNow() });
  await restRequest({
    table: "voy_publications", schema: EDITORIAL_SCHEMA, method: "PATCH",
    query: { organization_id: editorialEq(context.organizationId), issue_id: editorialEq(issueId), is_current: "eq.true" },
    body: { is_current: false }, prefer: "return=minimal"
  });
  return { ok: true, issueId };
}
// Advertising planning is a subtype of the existing campaign entity, not a
// financial system. No contract terms, rates, personal contacts or tracking
// data are accepted here. Approval and public page publication remain separate.
const VOY_AD_SCOPE = "VOY_ADVERTISING";
const VOY_AD_KIND = "ADVERTISING_CAMPAIGN";
function isVoyAdvertising(item = {}) {
  return String(item.scope || "").toUpperCase() === VOY_AD_SCOPE ||
    String(item.presentationKind || "").toUpperCase() === VOY_AD_KIND;
}
function voyAdvertisingDate(value) {
  if (value == null || value === "") return "";
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error("VOY_AD_INVALID_DATE");
  const date = new Date(value + "T00:00:00Z");
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) throw new Error("VOY_AD_INVALID_DATE");
  return value;
}
async function normalizeVoyAdvertising(context, item, entityId, issueId, existing) {
  if (item.scope !== VOY_AD_SCOPE || item.presentationKind !== VOY_AD_KIND ||
      item.campaignId !== entityId || item.issueId !== issueId) throw new Error("VOY_AD_INVALID_IDENTITY");
  const name = editorialText(item.name, 240), advertiserName = editorialText(item.advertiserName, 240);
  if (!name || !advertiserName) throw new Error("VOY_AD_NAME_REQUIRED: Enter a campaign and public advertiser name.");
  const status = String(item.status || "DRAFT");
  if (!["DRAFT", "REVIEW", "ON_HOLD", "ARCHIVED"].includes(status)) throw new Error("VOY_AD_INVALID_STATUS: This workflow does not grant commercial or publication approval.");
  if (status === "ARCHIVED" && !existing) throw new Error("VOY_AD_INVALID_STATUS");
  const placement = String(item.placement || "FULL_PAGE");
  if (!["FULL_PAGE", "INSIDE_FRONT", "BACK_COVER"].includes(placement)) throw new Error("VOY_AD_INVALID_PLACEMENT");
  const startDate = voyAdvertisingDate(item.startDate), endDate = voyAdvertisingDate(item.endDate);
  if (Boolean(startDate) !== Boolean(endDate) || (startDate && startDate > endDate)) throw new Error("VOY_AD_INVALID_DATE_RANGE");
  const pageId = editorialOptionalId(item.pageId);
  if (status === "REVIEW" && (!issueId || !pageId || !startDate)) throw new Error("VOY_AD_REVIEW_INCOMPLETE: Assign a saved advertisement page and both planning dates.");
  if (pageId && !issueId) throw new Error("VOY_AD_ISSUE_REQUIRED");
  // Archive is non-destructive and permits holding a historical plan even
  // when the assigned draft page has subsequently been removed.
  if (status === "ARCHIVED") {
    const old = editorialObject(existing.data);
    if (issueId !== (existing.issue_id || "") || pageId !== (old.pageId || "") ||
        placement !== old.placement || startDate !== (old.startDate || "") || endDate !== (old.endDate || "")) {
      throw new Error("VOY_AD_ARCHIVE_CHANGED: Save placement changes before archiving.");
    }
  } else if (issueId) {
    const issue = await editorialFirst("voy_issues", {
      select: "organization_id,issue_id,publish_status", organization_id: editorialEq(context.organizationId), issue_id: editorialEq(issueId)
    });
    if (!issue || issue.organization_id !== context.organizationId || issue.issue_id !== issueId || issue.publish_status === "ARCHIVED") {
      throw new Error("VOY_AD_INVALID_ISSUE: Select a current issue in your organization.");
    }
    if (pageId) {
      const pages = await editorialRows("voy_pages", {
        select: "organization_id,issue_id,page_id,page_no,template,status", organization_id: editorialEq(context.organizationId),
        issue_id: editorialEq(issueId), order: "page_no.asc", limit: "501"
      });
      if (pages.length > 500 || pages.some(page => page.organization_id !== context.organizationId || page.issue_id !== issueId)) throw new Error("VOY_AD_INVALID_ISSUE_PAGES");
      const page = pages.find(row => row.page_id === pageId);
      const last = Math.max(0, ...pages.map(row => Number(row.page_no) || 0));
      if (!page || page.template !== "advertisement" || !Number.isInteger(Number(page.page_no)) || Number(page.page_no) < 2 ||
          (placement === "INSIDE_FRONT" && Number(page.page_no) !== 2) ||
          (placement === "BACK_COVER" && Number(page.page_no) !== last)) {
        throw new Error("VOY_AD_INVALID_PAGE: Assign a saved, labeled advertisement page in the correct placement.");
      }
    }
  }
  // Explicit allowlist also prevents accidental storage of restricted
  // commercial data supplied by a caller of the generic campaign endpoint.
  return { scope: VOY_AD_SCOPE, presentationKind: VOY_AD_KIND, campaignId: entityId, issueId, name, advertiserName,
    placement, pageId, startDate, endDate, status, channel: "VOY Magazine", published: false };
}
// Read-only, issue-scoped placement evidence. Planning and publication are
// independent authorities; a matching page ID does not prove that the
// advertiser approved the creative or that a reader saw the advertisement.
// Revision history is inspection only: it does not restore, republish,
 // change the current flag or return raw snapshots/staff identifiers.
export async function getVoyRevisionHistoryCore(input = {}) {
  const context = await ensureEditorialContext();
  const issueId = editorialRequiredId(input.issueId,"issueId");
  const revision = input.revision == null ? null : (
    typeof input.revision === "number" && Number.isSafeInteger(input.revision) &&
    input.revision >= 1 && input.revision <= 2147483647 ? input.revision : null
  );
  if (input.revision != null && revision === null) throw new Error("VOY_INVALID_REVISION");
  const issue = await editorialFirst("voy_issues",{
    select:"organization_id,issue_id,title,publish_status",organization_id:editorialEq(context.organizationId),issue_id:editorialEq(issueId)
  });
  if (!issue || issue.organization_id !== context.organizationId || issue.issue_id !== issueId) throw new Error("VOY_INVALID_ISSUE");
  const evidence = await getVoyRevisionEvidenceCore(context.organizationId,issueId,revision);
  return {ok:true,issueId,issueTitle:editorialText(issue.title,240),issueStatus:editorialText(issue.publish_status,30),...evidence};
}

// Recovery creates a fresh draft only. The original issue, publication flags,
// campaign records and approvals are never written. Bulk page INSERT is one
// statement, but issue and page creation are two provider requests. An empty
// recovered issue after interruption is safe to retry with the same identifier.
function recoveryCanonical(value) {
  if(Array.isArray(value)) return value.map(recoveryCanonical);
  if(value && typeof value==="object") return Object.fromEntries(Object.keys(value).sort().map(key=>[key,recoveryCanonical(value[key])]));
  return value;
}
function recoveryMatches(row,expected,context) {
  return row?.organization_id===context.organizationId &&
    row.created_by_wix_member_id===context.wixMemberId &&
    Object.keys(expected).every(key=>JSON.stringify(recoveryCanonical(row[key]))===JSON.stringify(recoveryCanonical(expected[key])));
}
export async function recoverVoyRevisionDraftCore(input = {}) {
  const context=await ensureEditorialContext();
  const issueId=editorialRequiredId(input.issueId,"issueId");
  const targetIssueId=editorialRequiredId(input.targetIssueId,"targetIssueId");
  if(!/^RECOVERY-[0-9]{10,17}-[a-z0-9]{5,30}$/.test(targetIssueId)||targetIssueId===issueId) throw new Error("VOY_INVALID_RECOVERY_ID");
  const revision=input.revision;
  if(!Number.isSafeInteger(revision)||revision<1||revision>2147483647) throw new Error("VOY_INVALID_REVISION");
  const source=await strictVoyRead("voy_issues",{select:"organization_id,issue_id",organization_id:editorialEq(context.organizationId),issue_id:editorialEq(issueId),limit:"2"});
  if(source.length!==1||source[0].organization_id!==context.organizationId||source[0].issue_id!==issueId) throw new Error("VOY_INVALID_ISSUE");
  const evidence=await getVoyRevisionEvidenceCore(context.organizationId,issueId,revision);
  if(evidence.issue?.issueId!==issueId||evidence.revision!==revision||!Array.isArray(evidence.pages)||!evidence.pages.length||evidence.pages.length>500) throw new Error("VOY_RECOVERY_NO_STRUCTURED_PAGES");
  const marker=" — recovery r"+revision;
  const expectedIssue=normalizeVoyIssue({
    issueId:targetIssueId,slug:targetIssueId.toLowerCase(),title:editorialText(evidence.issue.title,240-marker.length)+marker,
    edition:editorialText(evidence.issue.edition,160-marker.length)+marker,
    summary:evidence.issue.summary,coverImageUrl:evidence.issue.coverImageUrl,
    categories:evidence.issue.categories,destinations:evidence.issue.destinations,
    publishStatus:"DRAFT",featured:false,publishDate:null,pdfUrl:"",publicUrl:""
  });
  const expectedPages=evidence.pages.map((page,index)=>{
    if(page.issueId!==issueId||page.pageNo!==index+1||page.snapshotRevision!==revision) throw new Error("VOY_RECOVERY_INVALID_SNAPSHOT");
    return normalizeVoyPage({...page,issueId:targetIssueId,pageId:targetIssueId+"-p"+page.pageNo,status:"DRAFT",seoNotes:""});
  });
  if(JSON.stringify(expectedPages).length>4000000) throw new Error("VOY_RECOVERY_TOO_LARGE: Review this revision using the history viewer.");
  const scope={organization_id:editorialEq(context.organizationId),issue_id:editorialEq(targetIssueId)};
  const matches=await strictVoyRead("voy_issues",{select:"*",...scope,limit:"2"});
  if(matches.length>1||matches.length===1&&!recoveryMatches(matches[0],expectedIssue,context)) throw new Error("VOY_RECOVERY_CONFLICT: The target draft already exists and differs from this recovery.");
  let existingPages=await strictVoyRead("voy_pages",{select:"*",...scope,order:"page_no.asc",limit:"501"});
  const verified=rows=>rows.length===expectedPages.length&&rows.every((row,index)=>recoveryMatches(row,expectedPages[index],context));
  if(existingPages.length&&(!matches.length||!verified(existingPages))) throw new Error("VOY_RECOVERY_CONFLICT: Existing target pages differ; no overwrite was attempted.");
  if(!matches.length){
    const now=editorialNow();
    const saved=await editorialInsert("voy_issues",{...expectedIssue,organization_id:context.organizationId,revision:1,created_by_wix_member_id:context.wixMemberId,updated_by_wix_member_id:context.wixMemberId,created_at:now,updated_at:now});
    if(!recoveryMatches(saved,expectedIssue,context)) throw new Error("VOY_RECOVERY_UNCONFIRMED: Reload or retry using the same recovery ID.");
  }
  if(!existingPages.length){
    const now=editorialNow();
    try {
      const inserted=await restRequest({table:"voy_pages",schema:EDITORIAL_SCHEMA,method:"POST",prefer:"return=representation",
        body:expectedPages.map(page=>({...page,organization_id:context.organizationId,revision:1,created_by_wix_member_id:context.wixMemberId,updated_by_wix_member_id:context.wixMemberId,created_at:now,updated_at:now}))});
      if(!Array.isArray(inserted)||!verified([...inserted].sort((a,b)=>a.page_no-b.page_no))) throw new Error("VOY_RECOVERY_UNCONFIRMED");
    } catch (_) {
      throw new Error("VOY_RECOVERY_INCOMPLETE: A draft issue may exist. Retry this recovery using the same ID; no original issue was modified.");
    }
  }
  return {ok:true,issueId:targetIssueId,sourceIssueId:issueId,sourceRevision:revision,pageCount:expectedPages.length,publishStatus:"DRAFT"};
}

export async function getVoyAdvertisingReportCore(input = {}) {
  const context = await ensureEditorialContext();
  const issueId = editorialRequiredId(input.issueId, "issueId");
  const issue = await editorialFirst("voy_issues", {
    select: "organization_id,issue_id,title,publish_status",
    organization_id: editorialEq(context.organizationId), issue_id: editorialEq(issueId)
  });
  if (!issue || issue.organization_id !== context.organizationId || issue.issue_id !== issueId) throw new Error("VOY_AD_INVALID_ISSUE");
  const campaigns = await restRequest({
    table: "voy_entities", schema: EDITORIAL_SCHEMA, method: "GET", prefer: "",
    query: { select: "organization_id,entity_type,entity_id,issue_id,is_active,data",
      organization_id: editorialEq(context.organizationId), entity_type: "eq.campaign",
      issue_id: editorialEq(issueId), is_active: "eq.true", "data->>scope": "eq.VOY_ADVERTISING",
      order: "entity_id.asc", limit: "501" }
  });
  if (!Array.isArray(campaigns) || campaigns.length > 500) throw new Error("VOY_AD_REPORT_UNAVAILABLE: Campaign result unavailable or exceeds the report limit.");
  const plans = campaigns.filter(row => row?.organization_id === context.organizationId &&
    row.issue_id === issueId && row.entity_type === "campaign" && row.is_active === true &&
    row.data?.scope === VOY_AD_SCOPE && row.data?.presentationKind === VOY_AD_KIND &&
    row.data?.campaignId === row.entity_id && row.data?.issueId === issueId);
  let snapshot = null, snapshotStatus = issue.publish_status === "ARCHIVED" ? "ARCHIVED" : "NOT_PUBLISHED";
  if (issue.publish_status === "PUBLISHED") {
    try {
      snapshot = await getVoyPlacementSnapshotCore(context.organizationId, issueId);
      snapshotStatus = snapshot ? "AVAILABLE" : "UNAVAILABLE";
    } catch (_) { snapshotStatus = "UNAVAILABLE"; }
  }
  const lastPage = snapshot?.pages.length || 0;
  const assignmentCounts = new Map();
  for (const row of plans) {
    if (!row.data.pageId || ["ARCHIVED","ON_HOLD"].includes(row.data.status)) continue;
    assignmentCounts.set(row.data.pageId, (assignmentCounts.get(row.data.pageId) || 0) + 1);
  }
  const placements = plans.map(row => {
    const plan = row.data, page = snapshot?.pages.find(item => item.pageId === plan.pageId);
    let evidence = "UNASSIGNED";
    if (plan.pageId) {
      if (snapshotStatus === "ARCHIVED") evidence = "ISSUE_ARCHIVED";
      else if (snapshotStatus === "NOT_PUBLISHED") evidence = "ISSUE_NOT_PUBLISHED";
      else if (snapshotStatus === "UNAVAILABLE") evidence = "SNAPSHOT_UNAVAILABLE";
      else if (!page) evidence = "PAGE_NOT_PUBLISHED";
      else if (page.template !== "advertisement") evidence = "NOT_ADVERTISEMENT";
      else if (page.pageNo < 2 || !["FULL_PAGE","INSIDE_FRONT","BACK_COVER"].includes(plan.placement) ||
               (plan.placement === "INSIDE_FRONT" && page.pageNo !== 2) ||
               (plan.placement === "BACK_COVER" && page.pageNo !== lastPage)) evidence = "PLACEMENT_MISMATCH";
      else evidence = "SNAPSHOT_MATCH";
    }
    return {
      campaignId: editorialText(row.entity_id,180), name: editorialText(plan.name,240),
      advertiserName: editorialText(plan.advertiserName,240), pageId: editorialText(plan.pageId,180),
      placement: editorialText(plan.placement,30), planningStatus: editorialText(plan.status,30),
      startDate: editorialText(plan.startDate,10), endDate: editorialText(plan.endDate,10),
      evidence, publishedPageNo: page?.pageNo ?? null,
      duplicateAssignment: !["ARCHIVED","ON_HOLD"].includes(plan.status) && (assignmentCounts.get(plan.pageId) || 0) > 1,
      creativeVerified: false
    };
  });
  return {
    ok: true, issueId, issueTitle: editorialText(issue.title,240), issueStatus: issue.publish_status,
    snapshotStatus, revision: snapshot?.revision ?? null, publishedAt: snapshot?.publishedAt ?? null,
    placements, generatedAt: editorialNow(),
    measurement: { status: "NOT_MEASURED", impressions: null, clicks: null, ctr: null }
  };
}

export async function saveVoyEntityCore(input = {}) {
  const context = await ensureEditorialContext();
  const entityType = normalizeVoyEntityType(input.entityType || input.type);
  let item = editorialJsonObject(input.item || input.data || {});
  const entityId = editorialRequiredId(input.entityId || inferVoyEntityId(entityType, item), "entityId");
  const issueId = editorialOptionalId(input.issueId || item.issueId || item.issue_id);
  const existing = await editorialFirst("voy_entities", {
    select: "*", organization_id: editorialEq(context.organizationId), entity_type: editorialEq(entityType), entity_id: editorialEq(entityId)
  });
  const advertising = isVoyAdvertising(item), wasAdvertising = isVoyAdvertising(editorialObject(existing?.data));
  if ((advertising || wasAdvertising) && entityType !== "campaign") throw new Error("VOY_AD_INVALID_ENTITY_TYPE");
  if (existing && advertising !== wasAdvertising) throw new Error("VOY_AD_TYPE_IMMUTABLE");
  if (advertising) {
    if (input.isActive === false) throw new Error("VOY_AD_USE_ARCHIVE");
    if (existing && (typeof item.expectedUpdatedAt !== "string" || item.expectedUpdatedAt !== existing.updated_at)) throw new Error("VOY_AD_EDIT_CONFLICT: Reload the campaign before saving again.");
    item = await normalizeVoyAdvertising(context, item, entityId, issueId, existing);
  }
  const body = {
    organization_id: context.organizationId, entity_type: entityType, entity_id: entityId,
    issue_id: issueId || null, data: { ...item, entityId }, is_active: input.isActive !== false,
    created_by_wix_member_id: existing?.created_by_wix_member_id || context.wixMemberId,
    updated_by_wix_member_id: context.wixMemberId, updated_at: editorialNow()
  };
  const saved = existing
    ? await editorialPatch("voy_entities", { id: editorialEq(existing.id), ...(advertising ? { organization_id: editorialEq(context.organizationId), updated_at: editorialEq(existing.updated_at) } : {}) }, body)
    : await editorialInsert("voy_entities", { ...body, created_at: editorialNow() });
  if (!saved) throw new Error(advertising && existing ? "VOY_AD_EDIT_CONFLICT: Reload the campaign before saving again." : "VOY_SERVICE_UNAVAILABLE:save_entity");
  return { ok: true, entity: mapVoyEntity(saved) };
}
export async function deleteVoyEntityCore(input = {}) {
  const context = await ensureEditorialContext();
  const entityType = normalizeVoyEntityType(input.entityType || input.type);
  const entityId = editorialRequiredId(input.entityId, "entityId");
  if (entityType === "campaign") {
    const existing = await editorialFirst("voy_entities", {
      select: "data", organization_id: editorialEq(context.organizationId), entity_type: editorialEq(entityType), entity_id: editorialEq(entityId)
    });
    if (isVoyAdvertising(editorialObject(existing?.data))) throw new Error("VOY_AD_USE_ARCHIVE: Archive advertising plans instead of deleting them.");
  }
  await editorialDelete("voy_entities", {
    organization_id: editorialEq(context.organizationId), entity_type: editorialEq(entityType), entity_id: editorialEq(entityId)
  });
  return { ok: true, entityType, entityId };
}

function safeNewsroomUrl(value) {
  const url = editorialText(value, 2000);
  return /^https:\/\//i.test(url) ? url : "";
}
function mapNewsroomCategory(row = {}) {
  return { ...editorialObject(row.payload), id: row.id || "", categoryId: row.category_id || row.id || "", title: row.title || "", slug: row.slug || "", active: row.active === true, payload: row.payload || {} };
}
// Public newsroom and staff announcements are separate storage and authorization domains.
function internalNewsMarker(item = {}) {
  const p=editorialObject(item.payload);
  return [item.publicationChannel,p.publicationChannel].some(v=>String(v||"").trim().toUpperCase()==="INTERNAL") ||
    [item.contentType,item.type,p.contentType,p.type].some(v=>String(v||"").trim().toLowerCase()==="company news");
}
function isInternalNewsId(value) {return /^INTERNAL:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(value||""));}
function mapIntranetPost(row = {}) {
  const p=editorialObject(row.payload), postId="INTERNAL:"+row.id;
  return {id:postId,postId,articleId:postId,publicationChannel:"INTERNAL",contentType:"Company news",
    title:row.title||"",summary:p.summary||"",excerpt:p.summary||"",body:row.body||"",bodyHtml:row.body||"",
    imageUrl:safeNewsroomUrl(row.image_url),heroImage:safeNewsroomUrl(row.image_url),
    status:row.status||"DRAFT",active:row.active===true,publishedAt:row.published_at||"",
    publishDate:row.published_at||null,audience:row.audience??{},payload:p};
}
async function internalNewsOne(id) {
  if(!isInternalNewsId(id))throw new Error("INTRANET_NEWS_INVALID_ID");
  return editorialFirst("intranet_news",{select:"*",id:editorialEq(String(id).slice(9))},"public");
}
function canManageIntranetNews(row,session) {
  if(session?.isSystemAdmin===true)return true;
  const p=editorialObject(row.payload);
  const emptyScope=v=>v==null||(Array.isArray(v)?v.length===0:typeof v==="object"&&Object.keys(v).length===0);
  // Media editors may manage all-staff announcements; do not disclose targeted or unknown legacy audiences.
  return [row.audience,p.audience,p.scope,p.targeting].every(emptyScope) &&
    !Object.keys(p).some(k=>/^(allowed|roles|roleKeys|roleIds|jobRoleIds|rolesCanonical|department|base|market|destination|country|permission|accessRoles|alteaAccessRoles)/i.test(k));
}
async function saveIntranetNews(item,session) {
  const key=editorialText(item.postId||item.articleId||item.id,180);
  const existing=key?await internalNewsOne(key):null;
  if(key&&(!existing||!canManageIntranetNews(existing,session)))throw new Error("INTRANET_NEWS_NOT_FOUND");
  const title=editorialText(item.title,500);
  if(!title)throw new Error("NEWSROOM_TITLE_REQUIRED");
  // New records are all-staff drafts. Existing server-owned audience and status are not widened by this editor.
  const payload={...editorialObject(existing?.payload),summary:editorialText(item.summary||item.excerpt,3000),category:"Company news"};
  delete payload.details;delete payload.description;delete payload.excerpt;
  const body={title,body:editorialText(item.bodyPlainText||item.body||item.bodyHtml,50000)||null,
    image_url:safeNewsroomUrl(item.heroImage||item.imageUrl)||null,payload,
    updated_at:editorialNow(),...(existing?{}:{status:"DRAFT",active:false,audience:{}})};
  const saved=existing?await editorialPatch("intranet_news",{id:editorialEq(existing.id)},body,"public"):
    await editorialInsert("intranet_news",body,"public");
  if(!saved?.id)throw new Error("INTRANET_NEWS_SAVE_FAILED");
  return {ok:true,post:mapIntranetPost(saved)};
}
async function changeIntranetNewsStatus(id,status,session) {
  const existing=await internalNewsOne(id);
  if(!existing||!canManageIntranetNews(existing,session))throw new Error("INTRANET_NEWS_NOT_FOUND");
  const saved=await editorialPatch("intranet_news",{id:editorialEq(existing.id)},
    {status,active:status==="PUBLISHED",updated_at:editorialNow(),...(status==="PUBLISHED"?{published_at:editorialNow()}:{})},"public");
  if(!saved?.id)throw new Error("INTRANET_NEWS_SAVE_FAILED");
  return {ok:true,post:mapIntranetPost(saved)};
}
function mapNewsroomPost(row = {}) {
  return {
    ...editorialObject(row.payload),
    publicationChannel:"PUBLIC", legacyInternal:internalNewsMarker(row),
    id: row.id || "", articleId: row.article_id || row.id || "", postId: row.article_id || row.id || "",
    categoryId: row.category_id || "", title: row.title || "", excerpt: row.excerpt || "", summary: row.excerpt || editorialObject(row.payload).summary || "",
    body: row.body || "", bodyHtml: editorialObject(row.payload).bodyHtml || row.body || "",
    imageUrl: safeNewsroomUrl(row.image_url), heroImage: safeNewsroomUrl(row.image_url),
    status: row.status || "DRAFT", publishedAt: row.published_at || "", publishDate: row.published_at || editorialObject(row.payload).publishDate || null,
    payload: row.payload || {}
  };
}
function mapNewsroomMedia(row = {}) {
  return { ...editorialObject(row.payload), ...row, assetId: row.asset_id || row.id || "", mimeType: row.mime_type || "", url: row.url || "" };
}
function mapNewsroomContact(row = {}) {
  return { ...editorialObject(row.payload), id: row.id || "", contactId: row.contact_id || row.id || "", name: row.name || "", email: row.email || "", phone: row.phone || "", active: row.active !== false, payload: row.payload || {} };
}
function newsroomPublicPayload(row = {}) {
  return editorialObject(row?.payload);
}

function newsroomPublicMedia(row = {}) {
  const mapped = mapNewsroomMedia(row);
  const payload = newsroomPublicPayload(row);
  const url = safeNewsroomUrl(mapped.url || payload.fileUrl || payload.imageUrl || payload.previewImage);
  const mimeType = editorialText(mapped.mimeType || payload.mimeType || payload.mime_type, 120);
  const isImage = /^image\//i.test(mimeType);

  return {
    ...mapped,
    fileUrl: safeNewsroomUrl(payload.fileUrl) || url,
    previewImage: safeNewsroomUrl(payload.previewImage || payload.imageUrl) || (isImage ? url : ""),
    description: editorialText(payload.description, 3000),
    licenseType: editorialText(payload.licenseType, 160) || "Press Use",
    creditLine: editorialText(payload.creditLine, 500) || "© SKANDI Group",
    usageRights: editorialText(payload.usageRights, 3000) || "Use only according to the listed rights.",
    downloadName: editorialText(payload.downloadName, 240),
    publicVisible: payload.publicVisible !== false && payload.active !== false && payload.archived !== true
  };
}

function newsroomPublicPost(row = {}) {
  const mapped = mapNewsroomPost(row);
  const payload = newsroomPublicPayload(row);
  return {
    ...mapped,
    kicker: editorialText(payload.kicker, 240),
    contentType: editorialText(payload.contentType || payload.type, 120),
    location: editorialText(payload.location, 240),
    tags: editorialArray(payload.tags).map(v => editorialText(v, 120)).filter(Boolean),
    featured: payload.featured === true,
    heroVideoUrl: safeNewsroomUrl(payload.heroVideoUrl || payload.videoUrl),
    thumbnailImage: safeNewsroomUrl(payload.thumbnailImage) || mapped.heroImage || mapped.imageUrl || "",
    bodyPlainText: editorialText(payload.bodyPlainText || mapped.body, 50000)
  };
}

export async function getPublicNewsroomDataCore() {
  const [categoryRows, postRows, mediaRows, contactRows] = await Promise.all([
    editorialRows(
      "newsroom_categories",
      { select: "*", active: "eq.true", order: "title.asc", limit: "500" },
      "public"
    ),
    editorialRows(
      "newsroom_articles",
      { select: "*", status: "eq.PUBLISHED", order: "published_at.desc", limit: "1000" },
      "public"
    ),
    editorialRows(
      "newsroom_media_assets",
      { select: "*", order: "updated_at.desc", limit: "1000" },
      "public"
    ),
    editorialRows(
      "newsroom_press_contacts",
      { select: "*", active: "eq.true", order: "name.asc", limit: "500" },
      "public"
    )
  ]);

  const categories = categoryRows
    .map(mapNewsroomCategory)
    .filter(item => item.active === true);

  const posts = postRows
    .filter(row => !internalNewsMarker(row))
    .map(newsroomPublicPost)
    .filter(item => String(item.status || "").toUpperCase() === "PUBLISHED");

  const mediaAssets = mediaRows
    .map(newsroomPublicMedia)
    .filter(item => item.publicVisible !== false && Boolean(item.fileUrl || item.url));

  const pressContacts = contactRows
    .map(mapNewsroomContact)
    .filter(item => item.active !== false);

  return {
    ok: true,
    source: "MEDIA_CONTROL",
    categories,
    posts,
    mediaAssets,
    pressContacts,
    settings: {}
  };
}

async function requireNewsroomEditor() { return ensureEditorialContext(); }
async function newsroomOne(table, id, namedColumn) {
  const value = editorialText(id, 180);
  if (!value) return null;
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
  return editorialFirst(table, { select: "*", [isUuid ? "id" : namedColumn]: editorialEq(value) }, "public");
}
async function newsroomAdminDataCore() {
  const context=await requireNewsroomEditor();
  const [categories, posts, media, contacts, internal] = await Promise.all([
    editorialRows("newsroom_categories", { select: "*", order: "title.asc", limit: "500" }, "public"),
    editorialRows("newsroom_articles", { select: "*", order: "updated_at.desc", limit: "1000" }, "public"),
    editorialRows("newsroom_media_assets", { select: "*", order: "updated_at.desc", limit: "1000" }, "public"),
    editorialRows("newsroom_press_contacts", { select: "*", order: "name.asc", limit: "500" }, "public"),
    editorialRows("intranet_news", { select: "*", order: "updated_at.desc", limit: "1000" }, "public")
  ]);
  return { ok: true, publicationChannels:true, categories: categories.map(mapNewsroomCategory), posts: [...posts.map(mapNewsroomPost),...internal.filter(row=>canManageIntranetNews(row,context.session)).map(mapIntranetPost)], media: media.map(mapNewsroomMedia), contacts: contacts.map(mapNewsroomContact) };
}
export async function listNewsroomAdminDataCore() { return newsroomAdminDataCore(); }
export async function getNewsroomAdminBootstrapCore() {
  const context = await requireNewsroomEditor();
  return { ...(await newsroomAdminDataCore()), profile: context.profile, apps: context.session.apps || [] };
}
export async function saveNewsroomCategoryCore(input = {}) {
  await requireNewsroomEditor();
  const item = input.item || input;
  const categoryId = editorialText(item.categoryId || item.id, 160) || editorialKey("CAT");
  const existing = await newsroomOne("newsroom_categories", categoryId, "category_id");
  const body = {
    category_id: categoryId, title: editorialText(item.title, 240) || "Untitled category",
    slug: editorialText(item.slug, 240) || null, active: item.active !== false,
    payload: { ...editorialObject(existing?.payload), ...editorialObject(item) }, updated_at: editorialNow()
  };
  const saved = existing
    ? await editorialPatch("newsroom_categories", { id: editorialEq(existing.id) }, body, "public")
    : await editorialInsert("newsroom_categories", { ...body, created_at: editorialNow() }, "public");
  return { ok: true, category: mapNewsroomCategory(saved || body) };
}
export async function saveNewsroomPostCore(input = {}) {
  const context=await requireNewsroomEditor();
  const item = input.item || input;
  if(item.publicationChannel==="INTERNAL")return saveIntranetNews(item,context.session);
  if(internalNewsMarker(item)||isInternalNewsId(item.postId||item.articleId||item.id))throw new Error("NEWSROOM_INTERNAL_CHANNEL_REQUIRED");
  const articleId = editorialText(item.articleId || item.postId || item.id, 160) || editorialKey("NEWS");
  const existing = await newsroomOne("newsroom_articles", articleId, "article_id");
  if(existing&&internalNewsMarker(existing))throw new Error("NEWSROOM_LEGACY_INTERNAL_ARCHIVE_REQUIRED");
  const body = {
    article_id: existing?.article_id || articleId, category_id: editorialText(item.categoryId, 160) || null,
    title: editorialText(item.title, 500) || "Untitled post", excerpt: editorialText(item.summary ?? item.excerpt, 3000) || null,
    body: editorialText(item.bodyHtml ?? item.body ?? item.content, 50000) || null,
    image_url: safeNewsroomUrl(item.heroImage ?? item.imageUrl ?? item.image_url) || null,
    status: existing?.status || "DRAFT",
    published_at: item.publishedAt || existing?.published_at || null,
    payload: { ...editorialObject(existing?.payload), ...editorialObject(item) }, updated_at: editorialNow()
  };
  const saved = existing
    ? await editorialPatch("newsroom_articles", { id: editorialEq(existing.id) }, body, "public")
    : await editorialInsert("newsroom_articles", { ...body, created_at: editorialNow() }, "public");
  if(!saved?.id)throw new Error("NEWSROOM_SAVE_FAILED");
  return { ok: true, post: mapNewsroomPost(saved) };
}
export async function publishNewsroomPostCore(input = {}) {
  const context=await requireNewsroomEditor();
  const id = editorialText(input.id || input.articleId || input.postId, 160);
  if(isInternalNewsId(id))return changeIntranetNewsStatus(id,"PUBLISHED",context.session);
  const existing = await newsroomOne("newsroom_articles", id, "article_id");
  if (!existing) throw new Error("NEWSROOM_POST_NOT_FOUND");
  if(internalNewsMarker(existing))throw new Error("NEWSROOM_LEGACY_INTERNAL_ARCHIVE_REQUIRED");
  const saved = await editorialPatch("newsroom_articles", { id: editorialEq(existing.id) }, { status: "PUBLISHED", published_at: editorialNow(), updated_at: editorialNow() }, "public");
  if(!saved?.id)throw new Error("NEWSROOM_SAVE_FAILED");
  return { ok: true, post: mapNewsroomPost(saved) };
}
export async function archiveNewsroomPostCore(input = {}) {
  const context=await requireNewsroomEditor();
  const id = editorialText(input.id || input.articleId || input.postId, 160);
  if(isInternalNewsId(id))return changeIntranetNewsStatus(id,"ARCHIVED",context.session);
  const existing = await newsroomOne("newsroom_articles", id, "article_id");
  if (!existing) throw new Error("NEWSROOM_POST_NOT_FOUND");
  const saved = await editorialPatch("newsroom_articles", { id: editorialEq(existing.id) }, { status: "ARCHIVED", updated_at: editorialNow() }, "public");
  if(!saved?.id)throw new Error("NEWSROOM_SAVE_FAILED");
  return { ok: true, post: mapNewsroomPost(saved) };
}
export async function saveNewsroomMediaAssetCore(input = {}) {
  await requireNewsroomEditor();
  const item = input.item || input;
  const assetId = editorialText(item.assetId || item.id, 160) || editorialKey("MEDIA");
  const existing = await newsroomOne("newsroom_media_assets", assetId, "asset_id");
  const body = {
    asset_id: assetId, title: editorialText(item.title, 500) || null,
    url: safeNewsroomUrl(item.url || item.fileUrl || item.imageUrl) || null,
    mime_type: editorialText(item.mimeType || item.mime_type, 120) || null,
    payload: { ...editorialObject(existing?.payload), ...editorialObject(item) }, updated_at: editorialNow()
  };
  const saved = existing
    ? await editorialPatch("newsroom_media_assets", { id: editorialEq(existing.id) }, body, "public")
    : await editorialInsert("newsroom_media_assets", { ...body, created_at: editorialNow() }, "public");
  return { ok: true, media: mapNewsroomMedia(saved || body) };
}
export async function saveNewsroomPressContactCore(input = {}) {
  await requireNewsroomEditor();
  const item = input.item || input;
  const contactId = editorialText(item.contactId || item.id, 160) || editorialKey("PRESS");
  const existing = await newsroomOne("newsroom_press_contacts", contactId, "contact_id");
  const body = {
    contact_id: contactId, name: editorialText(item.name, 240) || null,
    email: editorialText(item.email, 240).toLowerCase() || null, phone: editorialText(item.phone, 80) || null,
    active: item.active !== false, payload: { ...editorialObject(existing?.payload), ...editorialObject(item) }, updated_at: editorialNow()
  };
  const saved = existing
    ? await editorialPatch("newsroom_press_contacts", { id: editorialEq(existing.id) }, body, "public")
    : await editorialInsert("newsroom_press_contacts", { ...body, created_at: editorialNow() }, "public");
  return { ok: true, contact: mapNewsroomContact(saved || body) };
}
