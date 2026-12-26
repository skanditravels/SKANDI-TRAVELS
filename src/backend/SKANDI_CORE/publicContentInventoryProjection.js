// /src/backend/SKANDI_CORE/publicContentInventoryProjection.js
// SKANDI V12 — canonical Inventory/Supabase projection adapter for public Travel Info.
//
// Data authority:
//   Duffel -> Inventory Control -> Supabase canonical record -> public consumers.
//
// This module does not create a second content model. It only overlays the publicContent
// Travel Info payload with the canonical `inventory_details` / `media_assets` values from
// the same travel_info_airlines and travel_info_airports rows. Legacy flat columns remain
// compatibility projections maintained by the accompanying database migration.

import { restRequest } from "backend/SKANDI_CORE/supabaseServer";
import { walkaroundClips } from "backend/SKANDI_CORE/walkaroundSettings";
import { inventoryCardImage, inventoryMediaUrl, preferredInventoryMedia, referenceInventoryBrand, brandfetchLogoUrl } from "public/inventoryMedia";
import { formatBaggageLimit, guideDepartureRules, airportServiceDetails, publicTerminalAirlines, projectAirportServiceRows } from "backend/SKANDI_CORE/inventoryTravelGuide";

const ACTIVE = "eq.true";
const PUBLISHED = "eq.PUBLISHED";
const OFFICIAL_AIRPORT_MAPS = Object.freeze({
  ARN: "https://www.swedavia.com/arlanda/finding-your-way-at-the-airport/",
  JFK: "https://www.jfkairport.com/explore-jfk/airport-map"
});

const clean = (value, max = 12000) => String(value ?? "").trim().slice(0, max);
const upper = (value, max = 120) => clean(value, max).toUpperCase();
const arr = value => Array.isArray(value) ? value : [];
const obj = value => value && typeof value === "object" && !Array.isArray(value) ? value : {};

function first(...values) {
  for (const value of values) {
    if (value !== undefined && value !== null && value !== "") return value;
  }
  return "";
}

function canonical(details, key, ...fallbacks) {
  return first(details?.[key], ...fallbacks);
}

function structured(value, fallback) {
  if (value === undefined || value === null || value === "") return fallback;
  if (typeof value === "object") return value;
  try { return JSON.parse(String(value)); }
  catch (_) { return value; }
}

function publicText(value, max = 12000, depth = 0) {
  if (depth > 7 || value === undefined || value === null || value === "") return "";
  const parsed = structured(value, value);
  if (parsed === undefined || parsed === null || parsed === "") return "";
  if (typeof parsed === "string" || typeof parsed === "number") return clean(parsed, max);
  if (typeof parsed === "boolean") return parsed ? "Yes" : "No";
  if (Array.isArray(parsed)) {
    return clean(parsed.map(item => publicText(item, max, depth + 1)).filter(Boolean).join(" · "), max);
  }
  if (typeof parsed === "object") {
    const preferred = first(
      parsed.description,
      parsed.summary,
      parsed.body,
      parsed.text,
      parsed.notes,
      parsed.information,
      parsed.value,
      parsed.label,
      parsed.title,
      parsed.name
    );
    if (preferred !== "") {
      const text = publicText(preferred, max, depth + 1);
      if (text) return text;
    }
    const values = Object.entries(parsed)
      .filter(([key]) => !["id", "uuid", "code", "source", "sourceReference", "source_reference", "payload", "duffel"].includes(key))
      .map(([, item]) => publicText(item, max, depth + 1))
      .filter(Boolean);
    return clean(values.join(" · "), max);
  }
  return "";
}

function finite(value, fallback = null) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function section(value, title = "") {
  if (value === undefined || value === null || value === "") return null;
  const parsed = structured(value, value);
  if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed;
  return { ...(title ? { title } : {}), body: parsed };
}

function canonicalSections(details = {}) {
  const stored = structured(details.sectionsJson, {});
  const sections = stored && typeof stored === "object" && !Array.isArray(stored) ? { ...stored } : {};
  const map = [
    ["arrival", "arrivalInfo", "Arrival"],
    ["departure", "departureInfo", "Departure"],
    ["checkin", "checkinInfo", "Check-in"],
    ["security", "securityInfo", "Security"],
    ["transfer", "transferInfo", "Transfer"],
    ["transport", "transportInfo", "Transport"],
    ["parking", "parkingInfo", "Parking"],
    ["wifi", "wifi", "Wi-Fi"],
    ["accessibility", "accessibility", "Accessibility"],
    ["assistance", "specialAssistance", "Special assistance"]
  ];
  for (const [sectionKey, detailKey, title] of map) {
    if (sections[sectionKey] !== undefined && sections[sectionKey] !== null && sections[sectionKey] !== "") continue;
    const next = section(details[detailKey], title);
    if (next) sections[sectionKey] = next;
  }
  return sections;
}

function mediaUrl(row = {}, preferredRoles = []) {
  const media = arr(structured(row.media_assets, [])).filter(item => item && item.active !== false && upper(item.mediaType??item.media_type??"IMAGE",40)==="IMAGE" &&
    !["LOGO", "LOGO_LIGHT", "LOGO_DARK", "FIDS_LOGO", "THUMBNAIL", "ICON", "COMBINED_LOGO", "COMBINED_THUMBNAIL"].includes(upper(item.role, 40)) && inventoryMediaUrl(item));
  for (const role of preferredRoles) {
    const wanted = upper(role, 40);
    const hit = media.find(item => upper(item.role, 40) === wanted);
    if (hit) return inventoryMediaUrl(hit);
  }
  const semantic = media.find(item => item.isHero === true || item.isPrimary === true || item.isCard === true);
  return inventoryMediaUrl(semantic || media[0]);
}

function guideLimits(fare,allowance){
  const limits={};
  for(const [key,alias] of [["under_seat_bag","underSeatBag"],["overhead_carry_on","overheadCarryOn"],["checked_bag","checkedBag"]]){
    const rule=fare?.structuredAllowance?.[key];
    if(!rule)continue;
    try{
      // Require the canonical saved text to agree with the rule. Ignore stale imports.
      if(formatBaggageLimit(rule)!==(allowance[key]??allowance[alias]))continue;
      const projected={mode:rule.mode,exceptions:Boolean(clean(rule.notes,800))};
      if(["PIECES","TOTAL_WEIGHT"].includes(rule.mode)){
        for(const k of ["weightKg","maxPieceKg","lengthCm","widthCm","heightCm","linearCm"])
          if(Number.isFinite(rule[k]))projected[k]=rule[k];
        if(rule.mode==="PIECES")projected.pieces=rule.pieces;
      }
      limits[alias]=projected;
    }catch(_){/* Keep the original guidance when a legacy limit fails validation. */}
  }
  return limits;
}

function publicBaggage(value) {
  const parsed = structured(value, null);
  if (Array.isArray(parsed)) {
    const cabins = parsed.slice(0, 20).map(cabin => ({
      cabinType: publicText(first(cabin?.cabin_type, cabin?.cabinType, cabin?.travel_class, cabin?.travelClass), 250),
      travelClass: publicText(first(cabin?.travel_class, cabin?.travelClass, cabin?.cabin_type, cabin?.cabinType), 250),
      fares: arr(cabin?.fares).slice(0, 30).map(fare => {
        const allowance = obj(first(fare?.baggage_allowance, fare?.baggageAllowance));
        return {
          name: publicText(fare?.name, 250),
          family: clean(fare?.fareFamilyCode,80),
          limits: guideLimits(fare,allowance),
          description: publicText(fare?.description, 2500),
          underSeatBag: publicText(first(allowance.under_seat_bag, allowance.underSeatBag), 1200),
          overheadCarryOn: publicText(first(allowance.overhead_carry_on, allowance.overheadCarryOn), 1200),
          checkedBag: publicText(first(allowance.checked_bag, allowance.checkedBag), 1200)
        };
      }).filter(fare => fare.name || fare.underSeatBag || fare.overheadCarryOn || fare.checkedBag)
    })).filter(cabin => cabin.cabinType || cabin.fares.length);
    if (cabins.length) return { mode: "structured", cabins };
  }
  const text = publicText(parsed ?? value, 16000);
  return text ? { mode: "narrative", text } : { mode: "none" };
}

async function referenceRows() {
  const [airlines, airports, masters] = await Promise.all([
    restRequest({
      table: "travel_info_airlines",
      method: "GET",
      query: {
        select: "ID,Title,shortName,iataCode,icaoCode,logoFile,logoIcon,inventory_details,media_assets,localized_content,sort_order,seo,slug",
        active: ACTIVE,
        customer_visible: ACTIVE,
        status: PUBLISHED,
        order: "sort_order.asc",
        limit: "250"
      },
      prefer: ""
    }),
    restRequest({
      table: "travel_info_airports",
      method: "GET",
      query: {
        select: "ID,title,iata,icao,logoUrl,logoIconUrl,terminalsJson,inventory_details,media_assets,sort_order,seo,slug",
        active: ACTIVE,
        customer_visible: ACTIVE,
        status: PUBLISHED,
        order: "sort_order.asc",
        limit: "500"
      },
      prefer: ""
    }),
    restRequest({
      table: "inventory_public_entities_v",
      method: "GET",
      query: {
        select: "id,entity_type,code,name,slug,details,localized,media,seo,sort_priority,parent_entity_id",
        entity_type: "in.(HOTEL,TRANSFER,GUIDED_TOUR,ACTIVITY,PARTNER_TICKET,AREA,CITY,DESTINATION)",
        order: "sort_priority.asc,name.asc",
        limit: "2000"
      },
      prefer: ""
    })
  ]);
  return {
    airlines: Array.isArray(airlines) ? airlines : [],
    airports: Array.isArray(airports) ? airports : [],
    masters: Array.isArray(masters) ? masters : []
  };
}

function indexes(rows, codeField, nameField) {
  const byId = new Map();
  const byCode = new Map();
  const byName = new Map();
  for (const row of rows) {
    const id = clean(row.ID || row.id, 180);
    const code = upper(row[codeField], 12);
    const name = clean(row[nameField], 500).toLowerCase();
    if (id) byId.set(id, row);
    if (code) byCode.set(code, row);
    if (name) byName.set(name, row);
  }
  return { byId, byCode, byName };
}

function matchReference(item = {}, index, codeFields = []) {
  const id = clean(item.id, 180);
  if (id && index.byId.has(id)) return index.byId.get(id);
  for (const field of codeFields) {
    const code = upper(item[field], 12);
    if (code && index.byCode.has(code)) return index.byCode.get(code);
  }
  const name = clean(first(item.name, item.title, item.shortName), 500).toLowerCase();
  return name ? index.byName.get(name) || null : null;
}

function projectAirline(item = {}, row = {}, language = "EN", relations = []) {
  const d = obj(structured(row.inventory_details, {}));
  const localized = localizedMaster({localized: row.localized_content}, language);
  const baggage = publicBaggage(canonical(d, "baggageAllowance", item.baggageAllowance));
  const hero = mediaUrl(row, ["HERO", "PRIMARY", "CARD"]);
  const brand = referenceInventoryBrand(row);
  const sections = structured(canonical(d, "sectionsJson", item.sections), {});
  return {
    ...item,
    id: clean(row.ID || item.id, 180),
    name: clean(first(row.Title, d.shortName, item.name), 500),
    title: clean(first(row.Title, d.shortName, item.title, item.name), 500),
    shortName: publicText(canonical(d, "shortName", row.shortName, item.shortName), 250),
    iataCode: upper(first(row.iataCode, item.iataCode), 8),
    icaoCode: upper(first(d.icaoCode, row.icaoCode, item.icaoCode), 12),
    code: upper(first(row.iataCode, item.code), 8),
    alliance: publicText(canonical(d, "alliance", item.alliance), 180),
    website: clean(canonical(d, "website", item.website), 2000),
    contactUrl: clean(canonical(d, "contactUrl", item.contactUrl), 2000),
    summary: publicText(first(localized.shortDescription, canonical(d, "summary", item.summary)), 5000),
    overview: publicText(first(localized.fullDescription, d.summary, item.summary), 12000),
    highlights: arr(localized.highlights).slice(0,12).map(value=>publicText(value,500)).filter(Boolean),
    importantInformation: publicText(localized.importantInformation,2500),
    country: publicText(canonical(d,"country",item.country),250),
    city: publicText(canonical(d,"city",item.city),250),
    lastReviewed: clean(d.lastReviewed,40),
    relatedInventory: arr(relations).filter(r=>["AIRPORT","COUNTRY"].includes(r.targetType)).map(r=>({
      type: r.targetType, code: clean(r.targetCode,12), name: clean(r.targetName,250), slug:clean(r.targetSlug,240)
    })).filter(r=>r.code&&r.name),
    primaryColor: clean(canonical(d, "primaryColor", item.primaryColor), 40),
    accentColor: clean(canonical(d, "accentColor", item.accentColor), 40),
    logo: brand.logoUrl || item.logo || brandfetchLogoUrl(canonical(d, "website", item.website)),
    logoLightUrl: brand.logoLightUrl || "",
    logoDarkUrl: brand.logoDarkUrl || "",
    logoIcon: brand.thumbnailUrl || item.logoIcon || brandfetchLogoUrl(canonical(d, "website", item.website), {type:"icon"}),
    brandfetchLogoUrl: brandfetchLogoUrl(canonical(d, "website", item.website)),
    heroImage: clean(first(hero, item.heroImage), 3000),
    departureRules: (()=>{try{return Array.isArray(d.departureRules)?guideDepartureRules(d.departureRules):[]}catch(_){return []}})(),
    checkInDeadline: structured(canonical(d, "checkIn", d.checkInDeadline, item.checkInDeadline), ""),
    boarding: structured(canonical(d, "boarding", item.boarding), ""),
    lounges: structured(canonical(d, "lounges", item.lounges), []),
    cabins: structured(canonical(d, "cabinsJson", item.cabins), []),
    sections: sections && typeof sections === "object" ? sections : {},
    seo:obj(row.seo),slug:clean(row.slug,240),
    fleetSummary: structured(canonical(d, "fleetSummaryJson", item.fleetSummary), []),
    baggage,
    baggageAllowance: baggage.mode === "narrative" ? baggage.text : "",
    mealInfo: structured(canonical(d, "foodDrinksJson", item.mealInfo), {}),
    wifiInfo: structured(canonical(d, "wifiOnboardJson", item.wifiInfo), {}),
    childrenInfants: structured(canonical(d, "childrenInfantsJson", item.childrenInfants), {}),
    ticketTypes: structured(canonical(d, "ticketTypesJson", item.ticketTypes), {}),
    loyaltyProgram: publicText(canonical(d, "loyaltyProgram", item.loyaltyProgram), 500),
    loyaltyProgramUrl: clean(canonical(d, "loyaltyProgramUrl", item.loyaltyProgramUrl), 2000),
    hubs: structured(canonical(d, "hubsJson", item.hubs), []),
    specialAssistance: structured(canonical(d, "specialAssistanceInfo", d.specialAssistance, item.specialAssistance), ""),
    disruption:structured(canonical(d,"delaysCancellationsJson",item.disruption),""),
    damagedBaggage:structured(canonical(d,"damagedBaggageJson",item.damagedBaggage),""),
    lostBaggage:structured(canonical(d,"lostFoundJson",item.lostBaggage),""),
    quickFacts:structured(canonical(d,"quickFactsJson",item.quickFacts),[]),
    sourceLinks:structured(canonical(d,"sourceUrlsJson",item.sourceLinks),[]),
    sortOrder: finite(row.sort_order, item.sortOrder ?? 100),
    canonicalSource: "INVENTORY_CONTROL_SUPABASE"
  };
}

function projectAirlineDirectory(items,rows,language="EN",relationIndex=new Map()){
  const index=indexes(rows,"iataCode","Title");
  const projected=arr(items).map(item=>{
    const row=matchReference(item,index,["iataCode","code"]);
    return row?projectAirline(item,row,language,relationIndex.get(clean(row.ID,180))||[]):item;
  });
  const byId=new Map(projected.map(item=>[item.id,item]));
  const grouped=new Set();
  for(const row of rows){
    const settings=obj(row.inventory_details?.publicDisplay);
    const primary=byId.get(clean(row.ID,180)),partner=byId.get(clean(settings.partnerId,180));
    if(!primary||!partner||primary===partner||primary.iataCode===partner.iataCode||grouped.has(primary.id)||grouped.has(partner.id))continue;
    let logos=[],thumbnails=[];
    if(settings.mode==="COMBINED"){
      logos=[inventoryMediaUrl(preferredInventoryMedia(row.media_assets,["COMBINED_LOGO"]))];
      thumbnails=[inventoryMediaUrl(preferredInventoryMedia(row.media_assets,["COMBINED_THUMBNAIL"]))];
      if(!logos[0]||!thumbnails[0])continue;
    }else if(settings.mode==="SIDE_BY_SIDE"){
      logos=[primary.logo,partner.logo];
      thumbnails=[primary.logoIcon||primary.logo,partner.logoIcon||partner.logo];
    }else continue;
    const displayGroup={
      id:primary.id,name:clean(settings.name,160)||primary.name,
      codes:[primary.iataCode,partner.iataCode],logos,thumbnails
    };
    primary.displayGroup=partner.displayGroup=displayGroup;
    grouped.add(primary.id);grouped.add(partner.id);
  }
  return projected;
}

export async function applyInventoryAuthorityToBaggageCore(payload){
  const {airlines}=await referenceRows();
  return {...payload,airlines:projectAirlineDirectory(payload.airlines,airlines)};
}

// Explicit opt-in. A stop can only display a public image on its own
// published entity. Do not pass through draft rows, service IDs or arbitrary URLs.
function publicGuideWalk(details,media,verified=new Map()){
  const raw=arr(details?.travelWalk);
  if(!raw.length)return [];
  const source=new Set(),clips=new Set();
  for(const asset of arr(structured(media,[]))){
    if(!asset||[asset.active,asset.customerVisible,asset.customer_visible].some(flag=>upper(flag)==="FALSE")||
      (asset.visibility&&upper(asset.visibility,20)!=="PUBLIC")||
      !["IMAGE","VIDEO"].includes(upper(asset.mediaType||asset.media_type||"IMAGE",16))||
      !["HERO","GALLERY","ROOM","MAP","PRIMARY"].includes(upper(asset.role,30)))continue;
    const url=inventoryMediaUrl(asset);
    if(upper(asset.mediaType||asset.media_type,16)==="VIDEO"){
      if(upper(asset.role,30)==="GALLERY" &&
        /^https:\/\/[^/?#@\\\s]+\/[^?#\\\s]+\.(mp4|webm)$/i.test(url))clips.add(url);
      continue;
    }
    if(/^https:\/\/[^/?#@\s]+\/[^\s#]*$/i.test(url)&&!/[?&](token|access_token|sig|signature|x-amz-signature|x-goog-signature)=/i.test(url))source.add(url);
  }
  const percent=v=>Number.isFinite(v)&&v>=0&&v<=100;
  const label=(value,limit)=>typeof value==="string"?clean(value,limit):"";
  return raw.slice(0,20).flatMap(scene=>{
    if(!scene||scene.active===false||!source.has(scene.url))return [];
    const title=label(scene.title,100);
    if(!title)return [];
    const points=arr(scene.points).slice(0,16).flatMap(point=>{
      if(!point||point.active===false||!percent(point.x)||!percent(point.y)||!label(point.title,100))return [];
      const pin={x:point.x,y:point.y,title:label(point.title,100),description:label(point.description,600)};
      if(point.mode==="measure"){
        if(!percent(point.bx)||!percent(point.by)||Math.hypot(point.x-point.bx,point.y-point.by)<1||
          !Number.isFinite(point.cm)||point.cm<0.01||point.cm>1000)return [];
        pin.walkaround_settings={version:1,mode:"measure",dimension:"length",unit:"cm",value:point.cm,
          ax:point.x,ay:point.y,bx:point.bx,by:point.by,offset:0,zoom:2,duration:420};
      }else if(point.mode==="video"){
        const url=verified.get(point.clipId);
        if(!pin.description||!url||!clips.has(url))return [];
        pin.walkaround_settings={version:1,mode:"video",url};
      }else pin.action="FOCUS";
      return [pin];
    });
    return [{title,image:scene.url,caption:label(scene.caption,400),points}];
  });
}

function projectAirport(item = {}, row = {}, hotels=[], airlines=[],verified) {
  const d = airportServiceDetails(structured(row.inventory_details, {}));
  const sections = canonicalSections(d);
  const hero = mediaUrl(row, ["HERO", "PRIMARY", "CARD"]);
  const brand = referenceInventoryBrand(row);
  const overview = canonical(d, "information", d.summary, item.body, item.summary);
  const iata = upper(first(row.iata, item.iata), 8);
  return {
    ...item,
    id: clean(row.ID || item.id, 180),
    guideWalk:publicGuideWalk(structured(row.inventory_details,{}),row.media_assets,verified),
    name: clean(first(row.title, item.name), 500),
    title: clean(first(row.title, item.title, item.name), 500),
    iata,
    iataCode: upper(first(row.iata, item.iataCode), 8),
    icao: upper(first(d.icaoCode, row.icao, item.icao), 12),
    icaoCode: upper(first(d.icaoCode, row.icao, item.icaoCode), 12),
    code: upper(first(row.iata, item.code), 8),
    city: publicText(canonical(d, "city", item.city), 250),
    metroCity: publicText(canonical(d, "metroCity", item.metroCity), 250),
    fidsDisplayName: publicText(canonical(d, "fidsDisplayName", item.fidsDisplayName), 180),
    country: publicText(canonical(d, "country", d.countryCode, item.country), 250),
    latitude: finite(canonical(d, "latitude", item.latitude), null),
    longitude: finite(canonical(d, "longitude", item.longitude), null),
    distanceToCityCenterKm: finite(canonical(d, "distanceToCityCenterKm", item.distanceToCityCenterKm), null),
    website: clean(canonical(d, "website", item.website), 2000),
    airportMapUrl: clean(canonical(d, "airportMapUrl", item.airportMapUrl, OFFICIAL_AIRPORT_MAPS[iata]), 2000),
    contactUrl: clean(canonical(d, "contactUrl", item.contactUrl), 2000),
    summary: publicText(canonical(d, "summary", item.summary, overview), 7000),
    body: publicText(overview, 16000),
    information: structured(canonical(d, "information", item.information, overview), ""),
    primaryColor: clean(canonical(d, "primaryColor", item.primaryColor), 40),
    accentColor: clean(canonical(d, "accentColor", item.accentColor), 40),
    heroImage: clean(first(hero, item.heroImage), 3000),
    image: clean(first(hero, item.image), 3000),
    logo: brand.logoUrl || item.logo,
    logoLightUrl: brand.logoLightUrl || "",
    logoDarkUrl: brand.logoDarkUrl || "",
    logoIcon: brand.thumbnailUrl || item.logoIcon,
    sections,
    seo:obj(row.seo),slug:clean(row.slug,240),
    arrival: structured(canonical(d, "arrivalInfo", item.arrival), ""),
    departure: structured(canonical(d, "departureInfo", item.departure), ""),
    checkIn: structured(canonical(d, "checkinInfo", d.checkInInfo, item.checkIn), ""),
    security: structured(canonical(d, "securityInfo", item.security), ""),
    transfer: structured(canonical(d, "transferInfo", item.transfer), ""),
    wifi: structured(canonical(d, "wifi", item.wifi), ""),
    accessibility: structured(canonical(d, "accessibility", item.accessibility), ""),
    parkingInfo: structured(canonical(d, "parkingInfo", item.parkingInfo), ""),
    lounges: projectAirportServiceRows(structured(canonical(d, "lounges", item.lounges), []),airlines,"lounge"),
    terminals: structured(canonical(d, "terminalsJson", item.terminals), []),
    transport: structured(canonical(d, "transportJson", item.transport), []),
    airportHotels: projectAirportServiceRows(structured(canonical(d, "airportHotels", item.airportHotels), []),hotels,"hotel"),
    foodDrinks: projectAirportServiceRows(structured(canonical(d, "foodDrinksJson", item.foodDrinks), [])),
    shops: projectAirportServiceRows(structured(canonical(d, "shopsJson", []), [])),
    amenities: projectAirportServiceRows(structured(canonical(d, "amenitiesJson", []), [])),
    lostFound: structured(canonical(d, "lostFoundJson", item.lostFound), {}),
    destinationsServing: structured(canonical(d, "destinationsServing", item.destinationsServing), []),
    timezone: publicText(canonical(d, "timezone", item.timezone), 160),
    sortOrder: finite(row.sort_order, item.sortOrder ?? 100),
    canonicalSource: "INVENTORY_CONTROL_SUPABASE"
  };
}

function localizedMaster(row = {}, language = "EN") {
  const wanted = upper(language, 8) || "EN";
  const localized = arr(structured(row.localized, []));
  const fallback=obj(localized.find(item=>upper(item?.language,8)==="EN")||localized[0]);
  const selected=obj(localized.find(item=>upper(item?.language,8)===wanted)||fallback);
  return Object.fromEntries([...new Set([...Object.keys(fallback),...Object.keys(selected)])].map(key=>{
    const value=selected[key];
    const empty=value==null||(typeof value==="string"&&!value.trim())||(Array.isArray(value)&&!value.length);
    return [key,empty?fallback[key]:value];
  }));
}

function masterMediaUrl(row = {}) {
  const media = arr(structured(row.media, [])).filter(item=>item?.active!==false && upper(item?.mediaType??item?.media_type??"IMAGE",40)==="IMAGE" && inventoryMediaUrl(item) &&
    !["LOGO","LOGO_LIGHT","LOGO_DARK","THUMBNAIL","ICON"].includes(upper(item?.role,40)));
  const preferred = media.find(item => item?.isPrimary === true || item?.is_primary === true || upper(item?.role, 40) === "PRIMARY") ||
    media.find(item => item?.isHero === true || item?.is_hero === true || upper(item?.role, 40) === "HERO") ||
    media.find(item => item?.isCard === true || item?.is_card === true || upper(item?.role, 40) === "CARD") ||
    media[0] || {};
  return inventoryMediaUrl(preferred);
}

function hotelAddress(details) {
  const address=structured(details.address, "");
  if(typeof address==="string")return clean(address,500);
  const fields=obj(address);
  return clean([
    first(fields.line1,fields.addressLine1,fields.streetAddress,fields.street),
    first(fields.line2,fields.addressLine2),
    first(fields.postalCode,fields.zip,details.postalCode)
  ].map(part=>publicText(part,250)).filter(Boolean).join(", "),500);
}

function masterPublicSections(type, details, localized) {
  const raw=structured(first(details.sections, details.sectionsJson), {});
  const sections=raw&&typeof raw==="object"&&!Array.isArray(raw)?{...raw}:{};
  const present=value=>value!==undefined&&value!==null&&value!==""&&(!Array.isArray(value)||value.length>0)&&(!(typeof value==="object"&&!Array.isArray(value))||Object.keys(value).length>0);
  const add=(key,title,body)=>{if(present(body)&&!present(sections[key]))sections[key]={title,body}};
  add("highlights","Highlights",localized.highlights);
  add("important","Important information",first(localized.importantInformation,localized.important_information,details.importantInformation));
  if(type==="HOTEL"){
    add("facilities","Facilities",arr(structured(details.facilities,[])).map(value=>typeof value==="string"?value.replace(/[_-]+/g," "):value));
    add("rooms","Rooms",arr(details.rooms).map(room=>({name:publicText(first(room.name,room.code),500),description:publicText(room.description,6000),bedType:publicText(room.bedType,300),size:room.sizeSqm?`${room.sizeSqm} m²`:"",capacity:room.maxGuests?`${room.maxGuests} guests`:"",roomType:publicText(room.roomType,300)})).filter(room=>room.name||room.description));
    add("board","Board options",details.boardOptions);
    const policy={};
    for(const [name,value] of [["Check-in",details.checkinTime],["Check-out",details.checkoutTime],["Minimum check-in age",details.minimumCheckinAge],["Pets allowed",details.petsAllowed],["Smoking",details.smokingPolicy]])if(present(value))policy[name]=value;
    add("policies","Hotel policies",policy);
    add("facts","Property facts",details.facts);
    add("included","Included",localized.included);
    add("notIncluded","Not included",first(localized.notIncluded,localized.not_included));
  }else if(type==="TRANSFER"){
    const meeting={};
    for(const [name,value] of [["Meeting point",details.meetingPoint],["Meeting instructions",details.meetingPointDescription],["Terminal",details.terminal],["Arrival hall",details.arrivalHall],["Airport exit",details.airportExitNumber],["Waiting area",details.waitingArea],["Transfer type",details.transferType],["Vehicle",details.vehicleType],["Luggage capacity",details.luggageCapacity],["Minimum journey time (minutes)",details.publishedTimeMin],["Maximum journey time (minutes)",details.publishedTimeMax],["Accessibility",details.accessibilityNotes]])if(present(value))meeting[name]=value;
    add("transferDetails","Transfer details",meeting);
  }else if(["GUIDED_TOUR","ACTIVITY","PARTNER_TICKET"].includes(type)){
    const practical={};
    for(const [name,value] of [["Duration",details.duration],["Duration minutes",details.durationMinutes],["Meeting point",first(details.meetingPoint,details.meetingLocation)],["Start location",details.startLocation],["Languages",details.languages],["Minimum age",details.minimumAge],["Maximum age",details.maximumAge],["Child policy",details.childPolicy],["Accessibility",details.accessibility],["Restrictions",details.restrictions]])if(present(value))practical[name]=value;
    add("practical","Practical information",practical);
    add("included","Included",localized.included);
    add("notIncluded","Not included",first(localized.notIncluded,localized.not_included));
  }
  return sections;
}

function projectMaster(row = {}, language = "EN",verified) {
  const d = obj(structured(row.details, {}));
  const localized = localizedMaster(row, language);
  const type=upper(row.entity_type,80);
  const image = masterMediaUrl(row);
  const brand = referenceInventoryBrand(row);
  const title = publicText(first(localized.pageTitle, localized.title, row.name, row.code), 500);
  const rawBody = first(
    localized.fullDescription,
    localized.full_description,
    localized.description,
    localized.shortDescription,
    localized.short_description,
    d.information,
    d.description,
    d.summary
  );
  const body = publicText(rawBody, 16000);
  const summary = publicText(first(localized.shortDescription, localized.short_description, d.summary, body), 3000);
  return {
    id: clean(row.id, 180),
    code: clean(row.code, 180),
    entityType: type,
    logoUrl: brand.logoUrl || "",
    logoLightUrl: brand.logoLightUrl || "",
    logoDarkUrl: brand.logoDarkUrl || "",
    title,
    name: title,
    slug: clean(row.slug, 300),
    seo:obj(row.seo),
    category: upper(row.entity_type, 80),
    body,
    description: body,
    summary,
    city:publicText(first(d.city,d.locationCity),250),
    country:publicText(first(d.countryName,d.country),250),
    timezone:publicText(d.timezone,160),
    durationText:publicText(first(d.duration,d.durationMinutes?`${d.durationMinutes} min`:""),250),
    meetingPoint:publicText(first(d.meetingPoint,d.meetingLocation),2000),
    fromLocation:publicText(first(d.fromLocation,d.origin),500),
    toLocation:publicText(first(d.toLocation,d.destination),500),
    starRating:finite(d.officialStarRating,null),
    ...(type==="HOTEL"?{address:hotelAddress(d)}:{}),
    website:clean(d.website,2000),
    contactUrl:clean(d.contactUrl,2000),
    image,
    image_url: image,
    heroImage: image,
    thumbnail: inventoryCardImage(row.media) || image,
    sections: masterPublicSections(type,d,localized),
    guideWalk:publicGuideWalk(d,row.media,verified),
    path: type==="HOTEL"?`/destinations/explore/hotel-list?view=hotel&hotelId=${encodeURIComponent(clean(row.id,180))}`:clean(d.path,1000),
    sortOrder: finite(row.sort_priority, 100),
    canonicalSource: "INVENTORY_CONTROL_SUPABASE"
  };
}

function masterLibraries(rows = [], language = "EN",verified) {
  const groups = { hotels: [], transfers: [], tours: [], activities: [], tickets: [] };
  const keyFor = {
    HOTEL: "hotels",
    TRANSFER: "transfers",
    GUIDED_TOUR: "tours",
    ACTIVITY: "activities",
    PARTNER_TICKET: "tickets"
  };
  for (const row of rows) {
    const key = keyFor[upper(row?.entity_type, 80)];
    if (key) groups[key].push(projectMaster(row, language,verified));
  }
  return groups;
}

// Internal staff preview adapter. The caller authenticates staff and supplies
// a bounded draft projection; never add draft records to a public query.
export function projectInventoryTravelInfoPreview(row, language="EN",verified){
  const groups=masterLibraries([row],language,verified);
  const library=Object.keys(groups).find(key=>groups[key].length===1);
  if(!library)throw new Error("INVENTORY_TRAVEL_INFO_PREVIEW_UNSUPPORTED");
  const item=groups[library][0];
  return {language,initialSection:library,initialItem:item.id,...groups};
}

// Public transfer discovery uses published inventory and the existing transfer
// operating controls. No dated capacity, fare, staffing or booking claim.
// Traverse only existing published city/area/destination links; never infer
// a route from hotel names, airport proximity, country or state membership.
function publishedHotelLocations(hotel,geography){
  const h=obj(hotel.details);
  const locations=new Set();
  const seen=new Set();
  for(let parent=String(hotel.parent_entity_id||"");parent&&!seen.has(parent)&&seen.size<6;){
    seen.add(parent);
    locations.add(parent);
    const row=geography.get(parent);
    if(!row)break;
    parent=String(row.parent_entity_id||"");
    if(!geography.has(parent))break;
  }
  // Explicit legacy associations remain supported; no free-text matching.
  for(const id of [h.areaId,h.destinationId])if(id)locations.add(String(id));
  return locations;
}
function publicSkandiTransferCoverage(masterRows, airportRows, eligibleIds, language){
  const airports=new Map(airportRows.map(row=>[upper(row.iata,8),row]));
  const byAirport=new Map(),byHotel=new Map();
  const hotels=masterRows.filter(row=>row.entity_type==="HOTEL");
  const geography=new Map(masterRows.filter(row=>["AREA","CITY","DESTINATION"].includes(row.entity_type)).map(row=>[String(row.id),row]));
  const hotelLocations=new Map(hotels.map(hotel=>[String(hotel.id),publishedHotelLocations(hotel,geography)]));
  for(const row of masterRows){
    if(row.entity_type!=="TRANSFER"||!eligibleIds.has(String(row.id)))continue;
    const d=obj(row.details),code=upper(d.airportIata,8),airport=airports.get(code);
    if(!airport||!/^([A-Z]{3})$/.test(code)||String(d.airportId||"")!==String(airport.ID)||!["INBOUND","ROUNDTRIP"].includes(upper(d.direction,40)))continue;
    const target=clean(d.areaId||d.destinationId,180);
    const meetingPoint=typeof d.meetingPoint==="string"?clean(d.meetingPoint,1000):"";
    if(!target||!meetingPoint)continue;
    const projected=projectMaster(row,language);
    const entry={id:projected.id,title:projected.title,meetingPoint,airport:code};
    if(!entry.id||!entry.title)continue;
    byAirport.set(code,[...(byAirport.get(code)||[]),entry]);
    for(const hotel of hotels){
      const h=obj(hotel.details);
      // Require the confirmed nearest-airport reference and an exact product
      // destination/area association or published ancestry. No name matching.
      if(String(h.nearestAirportId||"")!==String(airport.ID))continue;
      if(!hotelLocations.get(String(hotel.id))?.has(target))continue;
      const id=String(hotel.id);
      byHotel.set(id,[...(byHotel.get(id)||[]),entry]);
    }
  }
  return {byAirport,byHotel};
}

async function eligibleSkandiTransferIds(){
  const rows=await restRequest({table:"inventory_master_entities",method:"GET",query:{
    select:"id,operations",entity_type:"eq.TRANSFER",source:"in.(SKANDI,SKANDI_OWN_TRANSFER_SERVICE)",
    status:PUBLISHED,active:ACTIVE,customer_visible:ACTIVE,order:"id.asc",limit:"2000"
  },prefer:""});
  if(!Array.isArray(rows))throw new Error("Unexpected transfer discovery response");
  return new Set(rows.filter(row=>row.operations?.inventorySalesControlVersion==="ALTEA_V1"||
    (row.operations?.bookingAvailable===true&&row.operations?.requestOnly!==true)).map(row=>String(row.id)));
}

// Shared public discovery service for Travel Info and Destination Flow. It
// returns only public guide entries, never raw operations or live sale offers.
export async function getPublicSkandiTransferCoverageCore(masterRows,airportRows,language="EN"){
  try{
    const ids=await eligibleSkandiTransferIds();
    return {...publicSkandiTransferCoverage(masterRows,airportRows,ids,language),available:true};
  }catch(error){
    console.warn("[SKANDI Inventory] Transfer discovery unavailable",{code:error?.code||"READ_FAILED"});
    return {byAirport:new Map(),byHotel:new Map(),available:false};
  }
}

export async function applyInventoryAuthorityToTravelInfoCore(payload = {}) {
  const result = payload && typeof payload === "object" ? payload : {};
  const [refs, relationshipRows] = await Promise.all([
    referenceRows(),
    restRequest({table:"inventory_public_entities_v",method:"GET",query:{
      select:"id,relations",entity_type:"eq.AIRLINE",limit:"250"
    },prefer:""})
  ]);
  const relationIndex=new Map(arr(relationshipRows).map(row=>[clean(row.id,180),arr(row.relations)]));
  const airportIndex = indexes(refs.airports, "iata", "title");
  const clips=[...refs.masters,...refs.airports].flatMap(row=>{
    const d=structured(row.details||row.inventory_details,{});
    return arr(d?.travelWalk).slice(0,20).flatMap(view=>arr(view?.points).slice(0,16)
      .filter(p=>p?.mode==="video"&&p.clipId).map(p=>({walkaround_settings:{version:1,mode:"video",assetId:p.clipId}})));
  });
  const verified=clips.length?await walkaroundClips(clips,(table,query)=>restRequest({table,query,method:"GET",prefer:""})).catch(()=>new Map()):new Map();
  const masters = masterLibraries(refs.masters, result.language || "EN",verified);
  const coverage=await getPublicSkandiTransferCoverageCore(refs.masters,refs.airports,result.language||"EN");
  const airlines=projectAirlineDirectory(result.airlines,refs.airlines,result.language||"EN",relationIndex);
  const publishedIds=new Set(refs.airlines.map(row=>clean(row.ID,180)));
  const terminalCarriers=airlines.filter(airline=>publishedIds.has(airline.id));
  return {
    ...result,
    airlines,
    airports: arr(result.airports).map(item => {
      const row = matchReference(item, airportIndex, ["iata", "iataCode", "code"]);
      return row ? {...projectAirport(item, row,masters.hotels,terminalCarriers,verified),terminalAirlines:publicTerminalAirlines(row,terminalCarriers),skandiTransfers:coverage.byAirport.get(upper(row.iata,8))||[],skandiTransferDiscoveryAvailable:coverage.available} : item;
    }),
    hotels: masters.hotels.map(hotel=>({...hotel,skandiTransfers:coverage.byHotel.get(hotel.id)||[],skandiTransferDiscoveryAvailable:coverage.available})),
    transfers: masters.transfers,
    tours: masters.tours,
    activities: masters.activities,
    tickets: masters.tickets,
    dataAuthority: "DUFFEL_TO_INVENTORY_CONTROL_TO_SUPABASE_TO_CONSUMERS"
  };
}

let publishedAirlineBrands;
let brandLookup;
let brandLookupExpires = 0;

export async function getPublishedAirlineBrandsCore() {
  if (publishedAirlineBrands && Date.now() < brandLookupExpires) return publishedAirlineBrands;
  if (!brandLookup) {
    brandLookup = restRequest({
      table: "travel_info_airlines",
      query: {
        select: "iataCode,logoFile,logoIcon,primaryColor,inventory_details,media_assets",
        active: ACTIVE, customer_visible: ACTIVE, status: PUBLISHED, order: "sort_order.asc,ID.asc", limit: "500"
      },
      prefer: ""
    }).then(rows => {
      if (!Array.isArray(rows)) throw new Error("Unexpected airline media response");
      const brands = new Map();
      for (const row of rows) {
        const code = upper(row.iataCode, 4);
        const brand = referenceInventoryBrand(row);
        const color = clean(row.inventory_details?.primaryColor || row.primaryColor, 12);
        const apiLogo=brandfetchLogoUrl(obj(structured(row.inventory_details, {})).website);
        if (/^[A-Z0-9]{2}$/.test(code) && (brand.fidsLogoUrl || brand.logoUrl || apiLogo) && !brands.has(code)) {
          brands.set(code, { ...brand, brandfetchLogoUrl:apiLogo, color: /^#[0-9a-f]{6}$/i.test(color) ? color : "" });
        }
      }
      publishedAirlineBrands = brands;
      brandLookupExpires = Date.now() + 60_000;
      return brands;
    }).catch(error => {
      console.warn("[SKANDI Inventory] Airline branding unavailable", {code: error?.code || "READ_FAILED"});
      return new Map();
    }).finally(() => { brandLookup = null; });
  }
  return brandLookup;
}

/* FIDS-specific projection: never add these rows to booking or public airline guides.
 * All main IATA records (including unpublished records) shadow the FIDS-only identity. */
let fidsBrandCache=null,fidsBrandPending=null,fidsBrandExpiry=0;
export async function getFidsAirlineBrandsCore(){
  if(fidsBrandCache&&Date.now()<fidsBrandExpiry)return fidsBrandCache;
  if(fidsBrandPending)return fidsBrandPending;
  fidsBrandPending=(async()=>{
    const main=await getPublishedAirlineBrandsCore();
    const brands=new Map(main);
    try{
      const readAll=async(table,query)=>{
        const all=[];
        for(let offset=0;offset<20000;offset+=500){
          const rows=await restRequest({table,query:{...query,limit:"500",offset:String(offset)},prefer:""});
          if(!Array.isArray(rows))throw new Error("Unexpected FIDS directory response");
          all.push(...rows);if(rows.length<500)return all;
        }
        throw new Error("FIDS directory exceeds safe lookup limit");
      };
      const [canonical,rows]=await Promise.all([
        readAll("travel_info_airlines",{select:"iataCode,icaoCode",order:"ID.asc"}),
        readAll("inventory_fids_airlines",{select:"iata_code,icao_code,airline_name,supplier_logo_url,logo_light_asset_id,logo_dark_asset_id,fids_logo_asset_id",active:ACTIVE,order:"id.asc"})
      ]);
      const mainCodes=new Set(canonical.flatMap(row=>[upper(row.iataCode,8),upper(row.icaoCode,8)]).filter(Boolean));
      for(const row of canonical){
        const iata=upper(row.iataCode,8),icao=upper(row.icaoCode,8);
        if(icao&&brands.has(iata)&&!brands.has(icao))brands.set(icao,brands.get(iata));
      }
      const eligible=rows.filter(row=>!mainCodes.has(upper(row.iata_code,8))&&!mainCodes.has(upper(row.icao_code,8)));
      const ids=[...new Set(eligible.flatMap(row=>[row.logo_light_asset_id,row.logo_dark_asset_id,row.fids_logo_asset_id]).filter(id=>/^[0-9a-f-]{36}$/i.test(id||"")))];
      const assets=new Map();
      for(let offset=0;offset<ids.length;offset+=50){
        const found=await restRequest({table:"platform_assets",query:{select:"id,public_url",id:"in.("+ids.slice(offset,offset+50).join(",")+")",status:"eq.ACTIVE",visibility:"eq.PUBLIC",asset_type:"eq.IMAGE",limit:"50"},prefer:""});
        if(!Array.isArray(found))throw new Error("Unexpected FIDS artwork response");
        for(const asset of found)assets.set(asset.id,inventoryMediaUrl(asset.public_url));
      }
      const icaoCounts=new Map();
      for(const row of eligible){const icao=upper(row.icao_code,8);if(/^[A-Z]{3}$/.test(icao))icaoCounts.set(icao,(icaoCounts.get(icao)||0)+1)}
      for(const row of eligible){
        const iata=upper(row.iata_code,8),icao=upper(row.icao_code,8);
        if(!/^[A-Z0-9]{2}$/.test(iata)||brands.has(iata))continue;
        const brand={name:clean(row.airline_name,300),logoUrl:inventoryMediaUrl(row.supplier_logo_url),logoLightUrl:assets.get(row.logo_light_asset_id)||"",logoDarkUrl:assets.get(row.logo_dark_asset_id)||"",fidsLogoUrl:assets.get(row.fids_logo_asset_id)||""};
        brands.set(iata,brand);
        if(icaoCounts.get(icao)===1&&!brands.has(icao))brands.set(icao,brand);
      }
      fidsBrandCache=brands;fidsBrandExpiry=Date.now()+60_000;
      return brands;
    }catch(error){
      // A missing migration or reference read must not take the flight board offline.
      console.warn("[SKANDI Inventory] FIDS directory unavailable",{code:error?.code||"READ_FAILED"});
      return brands;
    }
  })().finally(()=>{fidsBrandPending=null});
  return fidsBrandPending;
}
