
/* =========================================================
   CONFIG / CONTRACT
   ========================================================= */
const HTML_SOURCE = "SKANDI_PUBLIC_NETWORK_MAP";
const PARENT_SOURCE = "SKANDI_WIX_PARENT";
const MAP_STYLE_URL = "https://tiles.openfreemap.org/styles/liberty";
let paths = { atlas:"/destinations", explore:"/destinations/explore", hotels:"/destinations/explore/hotel-list", booking:"/booking" };
const SAFE_PROTOCOLS = new Set(["http:","https:"]);
const REDUCED_MOTION = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const SAVE_DATA = Boolean(navigator.connection && navigator.connection.saveData);
const IS_MOBILE = () => window.matchMedia("(max-width: 820px)").matches;

/* =========================================================
   STATE
   ========================================================= */
const state = {
  mode:"destinations",
  palette:window.SKANDI_JOURNEY?.mapTheme?.()||"night",
  atlasButtons:new Map(), atlasHighlighted:"",
  atlasOrigin:"",atlasAirline:"",atlasProduct:null,atlasVisibleOnly:false,language:"EN",currency:"USD",atlasAssets:{},planBusy:false,planTimer:null,planTrigger:null,
  discovery:false, discoveryCountry:null, discoveryGeneration:0, countryShapes:null, boundaryCache:new Map(), discoveryHover:null, atlasShapes:new Map(),
  selectionType:null,
  selectionId:null,
  selectedAirlineId:null,
  selectedRegion:null,
  collectionFilter:"",
  restoredView:false, pendingView:null,
  searchOpen:false,
  panelOpen:false,
  mobileSheetState:"peek",
  mapReady:false,
  dataReceived:false,
  retryCount:0,
  hover:{type:null,id:null},
  model:{destinations:[],hotels:[],airports:[],airlines:[],routes:[],regions:[],stats:{}},
  map:null,
  mapInitialized:false,
  mapFailed:false,
  fallback:null,
  mapStartTimer:null,
  searchTrigger:null,
  browseOpen:false,
  linkedSelection:null,
  siteBridge:false,
  routeAnimationFrame:0,
  resizeObserver:null
};

const el = {};
function cacheElements(){
  ["networkHero","networkMap","fallbackMap","fallbackPins","fallbackCredit","modeRail","regionStrip",
    "mapCollectionFilter","mapCollectionSelect","searchOpen","browseOpen","searchLayer","searchClose","switchSearch","switchBrowse","searchInputWrap",
    "networkSearch","searchResults","mapTooltip","detailPanel","panelClose","panelImage","panelBody",
    "mobileSheet","mobileSheetContent","mobileSheetClose","sheetSnap","zoomIn","zoomOut","resetMap",
    "mapStatus","mapStatusText","mapRetry","selectionLive","directoryGrid"
  ].forEach(id=>{el[id]=document.getElementById(id)});
}

/* =========================================================
   UTILITIES / VALIDATION
   ========================================================= */
function firstDefined(...values){return values.find(v=>v!==undefined&&v!==null&&v!=="") ?? ""}
function cleanString(value,max=500){return String(value??"").trim().slice(0,max)}
function cleanId(value){return cleanString(value,160)}
function toNumber(value){
  if(typeof value==="number"&&Number.isFinite(value))return value;
  if(typeof value==="string"){
    if(!value.trim())return null;
    const n=Number(value.trim().replace(",","."));
    return Number.isFinite(n)?n:null;
  }
  return null;
}
function validCoordinate(lat,lng){return Number.isFinite(lat)&&Number.isFinite(lng)&&lat>=-90&&lat<=90&&lng>=-180&&lng<=180}
function toArray(value){
  if(Array.isArray(value))return value.map(v=>cleanString(typeof v==="object"?firstDefined(v.code,v.id,v.name,v.label):v,120)).filter(Boolean);
  if(typeof value==="string")return value.split(",").map(v=>v.trim()).filter(Boolean);
  return [];
}
function unique(values){return [...new Set((values||[]).map(v=>cleanString(v,180)).filter(Boolean))]}
function slugify(value){return cleanString(value,120).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")}
function safeUrl(value){
  const raw=cleanString(value,1500);
  if(!raw)return "";
  if(raw.startsWith("/"))return raw.startsWith("//")?"":raw;
  if(raw.startsWith("?"))return raw;
  if(/^[a-z0-9][a-z0-9/_-]*(\?.*)?$/i.test(raw))return "/"+raw.replace(/^\/+/,"");
  try{
    const url=new URL(raw,window.location.origin);
    if(!SAFE_PROTOCOLS.has(url.protocol))return "";
    return url.href;
  }catch{return ""}
}
function getLocation(item={}){
  const nested=item.location||item.geoLocation||item.coordinates||item.addressLocation||item.mapLocation||{};
  const lat=toNumber(firstDefined(item.lat,item.latitude,item.Latitude,nested.lat,nested.latitude,Array.isArray(item.coordinates)?item.coordinates[1]:""));
  const lng=toNumber(firstDefined(item.lng,item.lon,item.long,item.longitude,item.Longitude,nested.lng,nested.lon,nested.long,nested.longitude,Array.isArray(item.coordinates)?item.coordinates[0]:""));
  return {lat,lng,valid:validCoordinate(lat,lng)};
}
function imageUrl(item={}){return safeUrl(firstDefined(item.heroImage,item.image,item.mainImage,item.coverImage,item.imageUrl,item.media?.hero?.url,item.asset?.publicUrl))}
function pageUrl(item={}){
  const direct=safeUrl(firstDefined(item.pageUrl,item.url,item.link,item.pageLink,item.href));
  if(direct)return direct;
  if(Array.isArray(item.linked)){
    for(const linked of item.linked){const candidate=safeUrl(linked&&firstDefined(linked.url,linked.pageUrl,linked.href));if(candidate)return candidate}
  }
  return "";
}
function mapDataMessagePayload(data){
  if(typeof data==="string"){try{data=JSON.parse(data)}catch{return null}}
  if(!data||typeof data!=="object")return null;
  if(data.source&&data.source!==PARENT_SOURCE)return null;
  const type=cleanString(data.type).toUpperCase();
  if(type&&type!=="SKANDI_MAP_DATA"&&type!=="SKANDI-MAP-DATA")return null;
  const payload=data.payload||data.data||data;
  if(!payload||typeof payload!=="object")return null;
  if(!["destinations","routes","hotels","airports","airlines"].some(k=>Array.isArray(payload[k])))return null;
  return payload;
}
function logger(event,detail={}){console.info("[SKANDI NETWORK]",event,detail)}
function analytics(event,detail={}){
  try{window.parent?.postMessage({source:HTML_SOURCE,type:"SKANDI_MAP_ANALYTICS",event,detail},"*")}catch{}
}

/* =========================================================
   NORMALIZATION
   ========================================================= */
function normalizeDestination(item={},derived=false){
  const loc=getLocation(item);
  const id=cleanId(firstDefined(item.publicId,item.id,item.code,item.Code,item.slug,item._id,item.iata,item.IATA));
  const iata=cleanString(firstDefined(item.iata,item.IATA,item.airportCode),8).toUpperCase();
  return {
    id:id||slugify(firstDefined(item.name,item.title,item.city)),
    slug:cleanString(firstDefined(item.slug,item.urlSlug,slugify(firstDefined(item.name,item.title,item.city))),160),
    name:cleanString(firstDefined(item.name,item.title,item.destinationName,item.city,item.label,item.code),180),
    country:cleanString(firstDefined(item.country,item.Country,item.locationCountry),120),
    region:cleanString(firstDefined(item.region,item.Region,item.subRegion,item.continent,item.country),120),
    iata,
    lat:loc.lat,lng:loc.lng,mappable:loc.valid,
    summary:cleanString(item.placeSummary ?? item.summary ?? item.shortDescription,900),
    explorePath:cleanString(item.explorePath,1500),guideName:cleanString(item.guideName,180),
    hotelsPath:cleanString(item.hotelsPath,1500),
    tags:unique(toArray(firstDefined(item.tags,item.Tags,item.categories,item.goodFor))),
    pageUrl:pageUrl(item),
    heroImage:imageUrl(item),
    airportIds:unique(toArray(firstDefined(item.airportIds,item.airports))),
    hotelIds:unique(toArray(firstDefined(item.hotelIds,item.hotels))),
    routeIds:unique(toArray(firstDefined(item.routeIds,item.routes))),
    airlineIds:unique(toArray(firstDefined(item.airlineIds,item.airlines))),
    featured:Boolean(firstDefined(item.featured,item.homepageFeatured,item.homepage_featured,false)),
    priority:Number(firstDefined(item.searchPriority,item.displayPriority,item.sortPriority,item.sort_priority,9999))||9999,
    geoType:cleanString(item.geoType||"DESTINATION",30).toUpperCase(),inventoryId:cleanId(item.inventoryId),derived
  };
}
function looksAirportLike(item={}){
  const iata=cleanString(firstDefined(item.iata,item.IATA,item.airportCode,item.code),8);
  const text=[item.summary,item.description,item.title,item.name].map(v=>cleanString(v).toLowerCase()).join(" ");
  return Boolean(iata&&iata.length===3&&(text.includes("airport")||item.icao||item.ICAO||item.airportCode));
}
function normalizeAirport(item={}){
  const loc=getLocation(item);
  const iata=cleanString(firstDefined(item.iata,item.IATA,item.code,item.airportCode,item.id),8).toUpperCase();
  return {
    id:cleanId(firstDefined(item.id,item.publicId,iata,item._id))||iata,
    iata,
    searchPriority:Number.isFinite(Number(item.searchPriority))?Number(item.searchPriority):51,
    icao:cleanString(firstDefined(item.icao,item.ICAO),8).toUpperCase(),
    name:cleanString(firstDefined(item.airportName,item.title,item.name,iata),180),
    city:cleanString(firstDefined(item.city,item.locationCity,item.destination,item.name),140),
    country:cleanString(firstDefined(item.country,item.Country,item.locationCountry),120),
    region:cleanString(firstDefined(item.region,item.Region,item.country),120),
    lat:loc.lat,lng:loc.lng,mappable:loc.valid,
    summary:cleanString(firstDefined(item.summary,item.description,item.information),700),
    destinationIds:unique(toArray(firstDefined(item.destinationIds,item.destinations,item.destinationId))),
    airlineIds:unique(toArray(firstDefined(item.airlineIds,item.airlines))),
    pageUrl:pageUrl(item),heroImage:imageUrl(item)
  };
}
function normalizeHotel(item={}){
  const loc=getLocation(item);
  const explicitCollection=firstDefined(item.collectionStatus,item.isCollection,item.skandiCollection,item.collection,item.collectionApproved,item.selected,undefined);
  const isCollection=explicitCollection===undefined?false:Boolean(explicitCollection)&&String(explicitCollection).toLowerCase()!=="false";
  return {
    id:cleanId(firstDefined(item.publicId,item.id,item.hotelId,item.code,item._id)),inventoryId:cleanId(item.inventoryId),
    slug:cleanString(firstDefined(item.slug,item.urlSlug,slugify(firstDefined(item.name,item.title,item.hotelName))),160),
    name:cleanString(firstDefined(item.name,item.title,item.hotelName),180),
    destinationId:cleanId(firstDefined(item.destinationId,item.destinationCode,item.destCode,item.destination?.id,item.city)),
    area:cleanString(firstDefined(item.area,item.neighborhood,item.region,item.destination),140),
    city:cleanString(firstDefined(item.city,item.destination),140),
    country:cleanString(firstDefined(item.country),120),
    region:cleanString(firstDefined(item.region,item.country),120),
    lat:loc.lat,lng:loc.lng,mappable:loc.valid,
    summary:cleanString(firstDefined(item.summary,item.description,item.shortDescription,item.publicDescription),800),
    tags:unique(toArray(firstDefined(item.tags,item.publicTags,item.amenities,item.highlights))),
    pageUrl:pageUrl(item),image:imageUrl(item),detailPath:cleanString(item.detailPath,1500),
    starRating:cleanString(firstDefined(item.starRating,item.stars),20),
    tier:cleanString(firstDefined(item.collectionTier,item.tier,item.category),80),
    searchPriority:Number.isFinite(Number(item.searchPriority))?Number(item.searchPriority):51,
    isCollection
  };
}
function normalizeAirline(item={}){
  const iata=cleanString(firstDefined(item.iata,item.IATA,item.code,item.airlineCode),8).toUpperCase();
  return {
    id:cleanId(firstDefined(item.id,item.publicId,item.recordId,iata,item.icao,item.name))||iata||slugify(item.name),
    iata,
    icao:cleanString(firstDefined(item.icao,item.ICAO),8).toUpperCase(),
    name:cleanString(firstDefined(item.name,item.title,item.shortName,iata),160),
    searchPriority:Number.isFinite(Number(item.searchPriority))?Number(item.searchPriority):51,
    logo:safeUrl(firstDefined(item.logo,item.logoUrl,item.logoFile,item.logoIcon,item.logoIconUrl)),
    pageUrl:pageUrl(item),
    partnerStatus:Boolean(firstDefined(item.partnerStatus,item.partner,item.isPartner,item.selected,true))
  };
}
function normalizeRoute(item={}){
  const fromId=cleanId(firstDefined(item.fromId,item.fromCode,item.originId,item.originCode,item.from,item.origin,item.originIata)).toUpperCase();
  const toId=cleanId(firstDefined(item.toId,item.toCode,item.destinationId,item.destinationCode,item.to,item.destination,item.destinationIata)).toUpperCase();
  return {
    id:cleanId(firstDefined(item.publicId,item.id,item.code,item.routeCode,item._id,`${fromId}-${toId}`)),
    fromId,toId,
    via:unique(toArray(firstDefined(item.via,item.viaCodes,item.viaIds,item.stops,item.stopCodes))),
    label:cleanString(firstDefined(item.label,item.name,item.title),140),
    airlineIds:unique(toArray(firstDefined(item.airlineIds,item.airlines,item.carriers,item.airline))).map(v=>v.toUpperCase()),
    tags:unique(toArray(firstDefined(item.tags,item.Tags))),
    pageUrl:pageUrl(item),
    direct:firstDefined(item.direct,item.isDirect,item.nonstop,undefined),
    seasonal:firstDefined(item.seasonal,item.isSeasonal,undefined),
    priority:Number(firstDefined(item.displayPriority,item.priority,item.sortPriority,9999))||9999,
    featured:Boolean(firstDefined(item.featured,item.selected,false))
  };
}
function derivedDestinationsFromAirports(airports,hotels){
  const groups=new Map();
  airports.forEach(a=>{
    const key=[a.city||a.name,a.country].join("|").toLowerCase();
    if(!key.replace("|","").trim())return;
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(a);
  });
  return [...groups.values()].map(group=>{
    const primary=group.find(a=>a.mappable)||group[0];
    const relatedHotels=hotels.filter(h=>[h.city,h.destinationId].some(v=>cleanString(v).toLowerCase()===cleanString(primary.city||primary.name).toLowerCase()||cleanString(v).toUpperCase()===primary.iata));
    return normalizeDestination({
      id:`city:${slugify(primary.city||primary.name)}:${slugify(primary.country)}`,
      slug:slugify(primary.city||primary.name),
      name:primary.city||primary.name,
      country:primary.country,
      region:primary.region||primary.country,
      lat:primary.lat,lng:primary.lng,
      summary:relatedHotels[0]?.summary||"",
      airportIds:group.map(a=>a.iata||a.id),
      hotelIds:relatedHotels.map(h=>h.id),
      heroImage:relatedHotels[0]?.image||primary.heroImage||""
    },true);
  });
}
function groupRoutes(routes){
  const grouped=new Map();
  routes.forEach(route=>{
    if(!route.fromId||!route.toId)return;
    const pair=[route.fromId,route.toId].sort();
    const key=pair.join("↔");
    const current=grouped.get(key);
    if(!current){grouped.set(key,{...route,id:key,fromId:pair[0],toId:pair[1],airlineIds:[...route.airlineIds],sourceRouteIds:[route.id],directions:new Set([`${route.fromId}>${route.toId}`]),directionAirlines:[{from:route.fromId,to:route.toId,airlineIds:[...route.airlineIds]}]})}
    else{
      current.airlineIds=unique([...current.airlineIds,...route.airlineIds]);
      current.tags=unique([...current.tags,...route.tags]);
      current.sourceRouteIds.push(route.id);
      current.directions.add(`${route.fromId}>${route.toId}`);
      current.directionAirlines.push({from:route.fromId,to:route.toId,airlineIds:[...route.airlineIds]});
      current.featured=current.featured||route.featured;
      current.priority=Math.min(current.priority,route.priority);
      if(!current.label&&route.label)current.label=route.label;
    }
  });
  return [...grouped.values()].map(r=>({...r,directions:[...r.directions]}));
}
function mapAreaName(value){
  const name=cleanString(value,120);
  if(!/^[a-z]{2}$/i.test(name))return name;
  try{return new Intl.DisplayNames(["en"],{type:"region",fallback:"none"}).of(name.toUpperCase())||name}
  catch(_){return name}
}

function normalizePayload(payload={}){
  const rawDestinations=Array.isArray(payload.atlasDestinations)?payload.atlasDestinations:Array.isArray(payload.destinations)?payload.destinations:[];
  const rawAirports=Array.isArray(payload.airports)?payload.airports:[];
  const rawHotels=Array.isArray(payload.atlasHotels)?payload.atlasHotels:Array.isArray(payload.hotels)?payload.hotels:[];
  const rawAirlines=Array.isArray(payload.airlines)?payload.airlines:[];
  const rawRoutes=Array.isArray(payload.routes)?payload.routes:[];

  const hotels=rawHotels.map(normalizeHotel).filter(h=>h.id&&h.name);
  const explicitAirports=rawAirports.map(normalizeAirport).filter(a=>a.id&&a.iata);
  const legacyAirports=rawDestinations.filter(looksAirportLike).map(normalizeAirport).filter(a=>a.id&&a.iata);
  const airports=dedupeById(explicitAirports.length?explicitAirports:legacyAirports);
  let destinations=rawDestinations.filter(item=>!looksAirportLike(item)||rawAirports.length>0).map(item=>normalizeDestination(item,false)).filter(d=>d.id&&d.name);
  if(!destinations.length&&airports.length)destinations=derivedDestinationsFromAirports(airports,hotels);

  hotels.forEach(h=>{
    const destination=resolveDestinationForHotel(h,destinations,airports);
    if(destination){h.destinationId=destination.id;destination.hotelIds=unique([...destination.hotelIds,h.id])}
  });
  airports.forEach(a=>{
    const destination=destinations.find(d=>d.airportIds.some(id=>id.toUpperCase()===(a.iata||a.id).toUpperCase()))||destinations.find(d=>cleanString(d.name).toLowerCase()===cleanString(a.city).toLowerCase());
    if(destination){a.destinationIds=unique([...a.destinationIds,destination.id]);destination.airportIds=unique([...destination.airportIds,a.iata||a.id])}
  });

  const routes=groupRoutes(rawRoutes.map(normalizeRoute).filter(r=>r.fromId&&r.toId));
  const derivedAirlineCodes=unique(routes.flatMap(r=>r.airlineIds));
  const airlines=dedupeById([
    ...rawAirlines.map(normalizeAirline).filter(a=>a.id&&a.name&&a.partnerStatus),
    ...derivedAirlineCodes.map(code=>normalizeAirline({id:code,iata:code,name:code,partnerStatus:true}))
  ]);

  routes.forEach(r=>{
    const from=resolveNetworkNode(r.fromId,destinations,airports);
    const to=resolveNetworkNode(r.toId,destinations,airports);
    r.fromNode=from||null;r.toNode=to||null;r.mappable=Boolean(from?.mappable&&to?.mappable);
    destinations.forEach(d=>{
      const ids=new Set([d.id.toUpperCase(),d.iata.toUpperCase(),...d.airportIds.map(v=>v.toUpperCase())]);
      if(ids.has(r.fromId)||ids.has(r.toId)){d.routeIds=unique([...d.routeIds,r.id]);d.airlineIds=unique([...d.airlineIds,...r.airlineIds])}
    });
    airports.forEach(a=>{if([a.iata,a.id].map(v=>cleanString(v).toUpperCase()).includes(r.fromId)||[a.iata,a.id].map(v=>cleanString(v).toUpperCase()).includes(r.toId))a.airlineIds=unique([...a.airlineIds,...r.airlineIds])});
  });

  // Normalize presentation after deriving IDs so previously shared pins still resolve.
  const countries=new Map();
  for(const item of [...destinations,...airports,...hotels]){
    const country=mapAreaName(item.country);
    if(item.country)countries.set(item.country.toUpperCase(),country);
    if(item.region?.toUpperCase()===item.country.toUpperCase())item.region=country;
    item.country=country;
  }
  const providedRegions=Array.isArray(payload.regions)?payload.regions.map(value=>{
    const name=cleanString(typeof value==="object"&&value?firstDefined(value.name,value.label,value.id):value,120);
    return countries.get(name.toUpperCase())||name;
  }):[];
  const regions=unique([...providedRegions,...destinations.map(d=>d.region||d.country)]).sort((a,b)=>a.localeCompare(b));
  const countryPins=new Set(destinations.filter(d=>d.geoType==="COUNTRY"&&d.mappable).map(d=>d.country||d.name));
  for(const d of destinations)d.minZoom=countryPins.has(d.country)&&d.geoType!=="COUNTRY"?({STATE:3,REGION:3,DESTINATION:4,CITY:4,AREA:7}[d.geoType]||4):0;
  const stats={destinations:destinations.length,routes:routes.length,hotels:hotels.length,airlines:airlines.length,airports:airports.length};
  return {destinations,hotels,airports,airlines,routes,regions,inventoryHierarchy:Array.isArray(payload.inventoryHierarchy)?payload.inventoryHierarchy:null,atlasProducts:Array.isArray(payload.atlasProducts)?payload.atlasProducts:[],collectionAvailable:payload.collectionAvailable===true,stats,publicNote:cleanString(payload.publicNote,500),generatedAt:payload.generatedAt||""};
}
function dedupeById(items){const seen=new Set();return items.filter(item=>{const key=cleanString(item.id||item.iata||item.name).toLowerCase();if(!key||seen.has(key))return false;seen.add(key);return true})}
function resolveDestinationForHotel(h,destinations,airports){
  const exact=cleanString(h.destinationId).toLowerCase(),country=cleanString(h.country).toLowerCase();
  if(exact){const found=destinations.find(d=>[d.id,d.inventoryId].map(v=>cleanString(v).toLowerCase()).includes(exact));if(found)return found;}
  const keys=[h.destinationId,h.city,h.area].map(v=>cleanString(v).toLowerCase()).filter(Boolean);
  const candidates=destinations.filter(d=>(!country||cleanString(d.country).toLowerCase()===country)&&[d.slug,d.name,d.iata,...d.airportIds].map(v=>cleanString(v).toLowerCase()).some(v=>v&&keys.includes(v)));
  return candidates.length===1?candidates[0]:null;
}
function resolveNetworkNode(id,destinations=state.model.destinations,airports=state.model.airports){
  const key=cleanString(id).toUpperCase();
  return airports.find(a=>[a.id,a.iata,a.icao].map(v=>cleanString(v).toUpperCase()).includes(key))||destinations.find(d=>[d.id,d.iata,d.slug,...d.airportIds].map(v=>cleanString(v).toUpperCase()).includes(key))||null;
}

/* =========================================================
   GEO HELPERS
   ========================================================= */
function toRad(v){return v*Math.PI/180}function toDeg(v){return v*180/Math.PI}
function greatCircleGeometry(a,b,steps=96){
  if(!a?.mappable||!b?.mappable)return null;
  const φ1=toRad(a.lat),λ1=toRad(a.lng),φ2=toRad(b.lat),λ2=toRad(b.lng);
  const cosΔ=Math.sin(φ1)*Math.sin(φ2)+Math.cos(φ1)*Math.cos(φ2)*Math.cos(λ2-λ1);
  const Δ=Math.acos(Math.min(1,Math.max(-1,cosΔ)));
  if(!Number.isFinite(Δ)||Δ===0)return {type:"LineString",coordinates:[[a.lng,a.lat],[b.lng,b.lat]]};
  const points=[];
  for(let i=0;i<=steps;i++){
    const t=i/steps;
    const A=Math.sin((1-t)*Δ)/Math.sin(Δ),B=Math.sin(t*Δ)/Math.sin(Δ);
    const x=A*Math.cos(φ1)*Math.cos(λ1)+B*Math.cos(φ2)*Math.cos(λ2);
    const y=A*Math.cos(φ1)*Math.sin(λ1)+B*Math.cos(φ2)*Math.sin(λ2);
    const z=A*Math.sin(φ1)+B*Math.sin(φ2);
    const φ=Math.atan2(z,Math.sqrt(x*x+y*y));
    const λ=Math.atan2(y,x);
    points.push([toDeg(λ),toDeg(φ)]);
  }
  const lines=[[]];
  for(let i=0;i<points.length;i++){
    if(i&&Math.abs(points[i][0]-points[i-1][0])>180)lines.push([]);
    lines[lines.length-1].push(points[i]);
  }
  const validLines=lines.filter(line=>line.length>1);
  return validLines.length===1?{type:"LineString",coordinates:validLines[0]}:{type:"MultiLineString",coordinates:validLines};
}
function boundsForFeatures(items){
  if(!window.maplibregl)return null;
  const bounds=new maplibregl.LngLatBounds();let count=0;
  items.forEach(item=>{if(item?.mappable){bounds.extend([item.lng,item.lat]);count++}});
  return count?bounds:null;
}
function pointFeature(item,type,props={}){return {type:"Feature",id:item.id,geometry:{type:"Point",coordinates:[item.lng,item.lat]},properties:{id:item.id,type,name:item.name||item.city||item.iata||"",...props}}}
function emptyFC(){return {type:"FeatureCollection",features:[]}}

/* =========================================================
   MAP INITIALIZATION / STYLE
   ========================================================= */
function initMap(){
  if(state.mapInitialized)return;
  state.mapInitialized=true;
  if(!window.maplibregl){showMapFailure();return}
  try{
    const map=new maplibregl.Map({
      container:el.networkMap,style:MAP_STYLE_URL,center:[14,48],zoom:2.15,minZoom:1.25,maxZoom:13,
      attributionControl:false,renderWorldCopies:false,cooperativeGestures:false,
      dragRotate:false,pitchWithRotate:false,maxPitch:0,fadeDuration:REDUCED_MOTION?0:120
    });
    state.map=map;
    map.addControl(new maplibregl.AttributionControl({compact:true}),"bottom-right");
    map.on("load",()=>{
      if(state.map!==map)return;
      try{onMapLoad()}catch(error){logger("map_start_failed",{message:error.message});showMapFailure()}
    });
    map.on("zoomend",()=>applyZoomFilter());
    map.on("move",()=>{if(state.map===map)displayMapCenter(map.getCenter?.());});
    map.on("moveend",()=>{
      if(state.map!==map||!state.mapReady)return;
      saveMapView();
      if(state.discovery&&state.atlasVisibleOnly)renderAtlasRows(discoveryRows());
    });
    map.on("error",event=>{
      if(state.map!==map)return;
      logger("map_error",{message:event?.error?.message||"unknown"});
    });
    map.getCanvas().addEventListener("webglcontextlost",()=>{
      if(state.map===map)showMapFailure();
    });
    state.mapStartTimer=setTimeout(()=>{if(!state.mapReady)showMapFailure()},8000);
    if("ResizeObserver" in window){
      state.resizeObserver=new ResizeObserver(()=>{if(state.map===map)map.resize()});
      state.resizeObserver.observe(el.networkHero);
    }
  }catch(error){logger("map_init_failed",{message:error.message});showMapFailure()}
}
function onMapLoad(){
  clearTimeout(state.mapStartTimer);
  if(typeof state.map.setProjection==="function")state.map.setProjection({type:"globe"});
  installNetworkSourcesAndLayers();
  installDiscoveryLayers();
  rethemeBaseMap();
  installMapInteractions();
  state.mapReady=true;
  renderModel();
  if(state.dataReceived)setStatus("");
  const selected=getObject(state.selectionType,state.selectionId);
  if(selected)focusSelection(state.selectionType,selected);
  restoreCamera();
  logger("map_ready");
}
function renderOverview(){
  if(!state.fallback)return;
  if(state.discovery){
    const points=discoveryRows().flatMap(row=>{
      const p=discoveryPosition(row);
      const type=row.type==="HOTEL"?"hotel":row.type==="AIRPORT"?"airport":"destination";
      return p?[{type,item:{id:row.id,name:row.name,lat:p[1],lng:p[0],mappable:true},selected:state.atlasProduct?.id===row.id}]:[];
    });
    const lines=state.mode==="airlines"?atlasRoutes().flatMap(r=>{
      const g=greatCircleGeometry(r.fromNode,r.toNode);
      return !g?[]:g.type==="LineString"?[g.coordinates]:g.coordinates;
    }):[];
    state.fallback.setFeatures(points,lines);
    return;
  }
  const {destinations,hotels,airports,routes}=state.model, region=state.selectedRegion;
  const selected=(type,item)=>state.selectionType===type&&state.selectionId===item.id;
  const inRegion=item=>!region||item.region===region||item.country===region;
  const points=[
    ["destination",destinations,state.mode==="destinations"||state.mode==="explore"],
    ["hotel",hotels.filter(matchesCollection),state.mode==="collection"||state.mode==="explore"],
    ["airport",airports,state.mode==="airlines"||state.mode==="airports"]
  ].flatMap(([type,items,show])=>items.filter(item=>item.mappable&&(selected(type,item)||show&&inRegion(item)))
    .map(item=>({type,item,selected:selected(type,item)})));
  const lines=routes.filter(route=>route.mappable&&(selected("route",route)||
    state.mode==="airlines"&&(!state.selectedAirlineId||routeHasAirline(route,state.selectedAirlineId))&&
    [route.fromNode,route.toNode].some(inRegion)))
    .flatMap(route=>{const geometry=greatCircleGeometry(route.fromNode,route.toNode);
      return !geometry?[]:geometry.type==="LineString"?[geometry.coordinates]:geometry.coordinates;});
  state.fallback.setFeatures(points,lines);
}
function displayMapCenter(center){
  if(!center||!Number.isFinite(center.lat)||!Number.isFinite(center.lng))return;
  const pair=(n,a,b)=>Math.abs(n).toFixed(2)+"°"+(n<0?b:a);
  const text=pair(center.lat,"N","S")+"  "+pair(((center.lng+180)%360+360)%360-180,"E","W");
  const readout=document.getElementById("atlasCenter");
  if(readout.textContent!==text)readout.textContent=text;
  readout.hidden=false;
}
function rethemeBaseMap(){
  const map=state.map,c=journey?.charts?.[state.palette];
  if(!map||!c)return;
  journey.styleMap(map,state.palette);
  map.setSky?.({"atmosphere-blend":["interpolate",["linear"],["zoom"],1,0.65,4,0]});
  const paint=(layer,prop,value)=>map.setPaintProperty(layer,prop,value);
  paint("sk-chart-grid","line-color",c.grid);
  paint("sk-discovery-fill","fill-color",["case",["boolean",["feature-state","hover"],false],c.accent,state.palette==="night"?"#339fa6":"#0b587b"]);
  paint("sk-discovery-line","line-color",c.accent);
  paint("sk-discovery-point","circle-stroke-color",c.ink);
  paint("sk-discovery-point","circle-color",["match",["get","tier"],"SELECT","#4d9997","SIGNATURE","#36488a","EXCELSIOR","#bd9352",["match",["get","kind"],"HOTEL","#be8942","AIRPORT","#568ec2","TRANSFER","#277878",c.halo]]);
  paint("sk-discovery-ring","circle-color",c.accent);
  paint("sk-focus-ring","circle-stroke-color",c.accent);
  for(const id of ["sk-discovery-label","sk-airport-labels","sk-destination-labels"]){
    paint(id,"text-color",c.ink);paint(id,"text-halo-color",c.halo);
  }
  paint("sk-routes-base","line-color",["case",["boolean",["feature-state","selected"],false],"#f2bb78",c.accent]);
  displayMapCenter(map.getCenter?.());
}
function paintMapTools(){
  const day=state.palette==="day",button=document.getElementById("atlasTheme");
  el.networkHero.dataset.palette=state.palette;
  button.setAttribute("aria-pressed",String(day));
  button.setAttribute("aria-label",at("Light map"));
  button.title=at(day?"Dark map":"Light map");
  const mark=document.getElementById("atlasMark");
  const logo=safeUrl(state.atlasAssets?.logos?.skandiWhiteSide);
  if(logo && /^https:\/\//i.test(logo)){
    if(mark.getAttribute("src")!==logo){
      mark.hidden=true;
      mark.onload=()=>mark.hidden=false;
      mark.onerror=()=>mark.hidden=true;
      mark.src=logo;
    }
  }else{mark.onload=null;mark.hidden=true;mark.removeAttribute("src");}
  const fold=document.getElementById("atlasFold"),open=!el.networkHero.classList.contains("atlas-compact");
  fold.setAttribute("aria-expanded",String(open));
  fold.title=at(open?"Hide controls":"Show controls");
  fold.setAttribute("aria-label",fold.title);
}
function setCompact(value){
  el.networkHero.classList.toggle("atlas-compact",value);
  paintMapTools();
  if(state.mapReady)state.map.setPadding?.(panelPadding(state.panelOpen));
  state.fallback?.setPadding?.(panelPadding(state.panelOpen));
}
function atlasGrid(){
  // Thin graticules follow the globe and fade out at city scale.
  const coordinates=[];
  for(let x=-180;x<180;x+=20)coordinates.push(Array.from({length:81},(_,i)=>[x,i*2-80]));
  for(let y=-80;y<=80;y+=20)coordinates.push(Array.from({length:181},(_,i)=>[i*2-180,y]));
  return {type:"Feature",properties:{},geometry:{type:"MultiLineString",coordinates}};
}
function addGeoSource(id,options={}){if(!state.map.getSource(id))state.map.addSource(id,{type:"geojson",data:emptyFC(),...options})}
function installNetworkSourcesAndLayers(){
  const map=state.map;
  addGeoSource("sk-chart-grid",{data:atlasGrid()});
  map.addLayer({id:"sk-chart-grid",type:"line",source:"sk-chart-grid",maxzoom:5,paint:{
    "line-color":"#69b3c9","line-width":0.8,"line-opacity":["interpolate",["linear"],["zoom"],1,.24,4.8,0]
  }});
  addGeoSource("sk-destinations");
  addGeoSource("sk-airports");
  addGeoSource("sk-hotels",{cluster:true,clusterMaxZoom:9,clusterRadius:48}); 
  addGeoSource("sk-routes",{lineMetrics:true});
  addGeoSource("sk-route-pulse");

  map.addLayer({id:"sk-routes-base",type:"line",source:"sk-routes",paint:{"line-color":["case",["boolean",["feature-state","selected"],false],"#5FC7CF",["boolean",["feature-state","hover"],false],"#0B477E","#1F6BA3"],"line-width":["interpolate",["linear"],["zoom"],1,1.15,6,2],"line-opacity":["case",["boolean",["feature-state","dimmed"],false],.06,["boolean",["feature-state","selected"],false],.98,["boolean",["feature-state","hover"],false],.78,.30]}});
  map.addLayer({id:"sk-routes-hit",type:"line",source:"sk-routes",paint:{"line-color":"rgba(0,0,0,0)","line-width":16,"line-opacity":0}});
  map.addLayer({id:"sk-route-pulse",type:"circle",source:"sk-route-pulse",paint:{"circle-radius":4.5,"circle-color":"#022E64","circle-stroke-color":"rgba(255,255,255,.82)","circle-stroke-width":1.2,"circle-opacity":.92,"circle-blur":.32}});

  map.addLayer({id:"sk-hotel-clusters",type:"circle",source:"sk-hotels",filter:["has","point_count"],paint:{"circle-color":"#AD9270","circle-radius":["step",["get","point_count"],18,5,22,12,27],"circle-stroke-color":"#FBFAF6","circle-stroke-width":2,"circle-opacity":.97}});
  map.addLayer({id:"sk-hotel-cluster-count",type:"symbol",source:"sk-hotels",filter:["has","point_count"],layout:{"text-field":"{point_count_abbreviated}","text-size":10,"text-font":["Noto Sans Bold"]},paint:{"text-color":"#FBFAF6"}});
  // A missing glyph service must not remove otherwise usable hotel pins.
  map.addLayer({id:"sk-hotels",type:"circle",source:"sk-hotels",filter:["!",["has","point_count"]],
    paint:{"circle-color":"#be8942","circle-radius":["case",["boolean",["feature-state","selected"],false],9,6],
      "circle-stroke-width":2,"circle-stroke-color":"#fff","circle-opacity":["case",["boolean",["feature-state","dimmed"],false],.14,1]}});

  map.addLayer({id:"sk-airports",type:"symbol",source:"sk-airports",layout:{"text-field":"■","text-size":["interpolate",["linear"],["zoom"],2,8,8,12],"text-allow-overlap":true},paint:{"text-color":"#F5F1EA","text-halo-color":"#173747","text-halo-width":1.55,"text-opacity":["case",["boolean",["feature-state","dimmed"],false],.14,["boolean",["feature-state","selected"],false],1,.92]}});
  map.addLayer({id:"sk-airport-labels",type:"symbol",source:"sk-airports",minzoom:3.3,layout:{"text-field":["get","iata"],"text-size":9,"text-offset":[0,-1.8],"text-allow-overlap":false},paint:{"text-color":"rgba(2,46,100,.96)","text-halo-color":"rgba(245,241,234,.96)","text-halo-width":1.25}});

  map.addLayer({id:"sk-destination-halo",type:"circle",source:"sk-destinations",paint:{"circle-radius":["case",["boolean",["feature-state","selected"],false],21,["boolean",["feature-state","hover"],false],15,10],"circle-color":"rgba(95,199,207,0)","circle-stroke-color":"rgba(95,199,207,.68)","circle-stroke-width":["case",["boolean",["feature-state","selected"],false],2.5,1.25],"circle-opacity":["case",["boolean",["feature-state","dimmed"],false],.08,.82]}});
  map.addLayer({id:"sk-destinations",type:"circle",source:"sk-destinations",paint:{"circle-radius":["case",["boolean",["feature-state","selected"],false],7,["boolean",["feature-state","hover"],false],6,5],"circle-color":"#022E64","circle-stroke-color":"#72D5DC","circle-stroke-width":2.15,"circle-opacity":["case",["boolean",["feature-state","dimmed"],false],.24,1]}});
  map.addLayer({id:"sk-destination-labels",type:"symbol",source:"sk-destinations",layout:{"text-field":["get","name"],"text-size":["interpolate",["linear"],["zoom"],2,9,5,11,9,12],"text-offset":[0,-1.55],"text-anchor":"bottom","text-optional":true,"text-max-width":12},paint:{"text-color":"rgba(23,55,71,.92)","text-halo-color":"rgba(245,241,234,.96)","text-halo-width":1.4,"text-opacity":["case",["boolean",["feature-state","dimmed"],false],.17,1]}});
}

/* =========================================================
   MAP DATA SOURCES
   ========================================================= */
function restoreCamera(){const v=state.pendingView;if(!v||!state.mapReady||!Array.isArray(v.center)||!Number.isFinite(v.zoom))return;state.pendingView=null;state.map.jumpTo({center:v.center,zoom:v.zoom,padding:panelPadding(state.panelOpen)});applyZoomFilter();}
function saveMapView(){if(!state.siteBridge||!state.dataReceived)return;const center=state.mapReady?state.map.getCenter?.():null;window.parent.postMessage({source:HTML_SOURCE,type:"SKANDI_MAP_VIEW",view:{countryId:atlasCountry()?.id||"",scopeId:state.discoveryCountry?.id||"",layer:state.mode,origin:state.atlasOrigin,airline:state.atlasAirline,mode:state.mode,region:state.selectedRegion||"",collection:state.collectionFilter,center:center?[center.lng,center.lat]:null,zoom:state.mapReady?state.map.getZoom?.():null}},"*");}
function renderModel(){
  renderRegions();renderModes();renderDirectory();
  renderDiscovery();
  if(state.searchOpen&&!state.browseOpen)renderSearchResults(el.networkSearch.value);
  if(state.mapReady)updateMapSources();
  applyFeatureStates();
  if(state.discovery){void refreshDiscovery();return;}
  fitDefaultBounds(false);
}
function matchesCollection(h){return !state.collectionFilter||(h.isCollection&&h.tier.toUpperCase()===state.collectionFilter)||state.selectionType==="hotel"&&state.selectionId===h.id;}
function applyZoomFilter(){if(!state.mapReady||typeof state.map.getZoom!=="function"||typeof state.map.setFilter!=="function")return;const zoom=state.map.getZoom(),filter=["any",["<=",["get","minZoom"],zoom],["==",["get","id"],state.selectionType==="destination"?state.selectionId:""]];for(const layer of ["sk-destinations","sk-destination-halo","sk-destination-labels"])state.map.setFilter(layer,filter);}
function updateMapSources(){
  const {destinations,hotels,airports,routes}=state.model;
  const destFeatures=destinations.filter(d=>d.mappable).map(d=>pointFeature(d,"destination",{name:d.name,country:d.country,region:d.region,derived:d.derived?1:0,minZoom:d.minZoom||0}));
  const scopedHotelIds=state.discovery?new Set(discoveryRows().filter(r=>r.type==="HOTEL").map(r=>r.id)):null;
  const hotelFeatures=hotels.filter(h=>h.mappable&&matchesCollection(h)&&(!scopedHotelIds||scopedHotelIds.has(h.inventoryId||h.id))).map(h=>pointFeature(h,"hotel",{name:h.name,destinationId:h.destinationId,area:h.area,country:h.country}));
  const airportFeatures=airports.filter(a=>a.mappable).map(a=>pointFeature(a,"airport",{name:a.name,iata:a.iata,city:a.city,country:a.country}));
  const routeFeatures=(state.discovery?atlasRoutes():routes).filter(r=>r.mappable).map(r=>{
    const geometry=greatCircleGeometry(r.fromNode,r.toNode);
    return geometry?{type:"Feature",id:r.id,geometry,properties:{id:r.id,fromId:r.fromId,toId:r.toId,airlineIds:r.airlineIds.join("|"),featured:r.featured?1:0}}:null;
  }).filter(Boolean);
  state.map.getSource("sk-destinations")?.setData({type:"FeatureCollection",features:destFeatures});
  state.map.getSource("sk-hotels")?.setData({type:"FeatureCollection",features:hotelFeatures});
  state.map.getSource("sk-airports")?.setData({type:"FeatureCollection",features:airportFeatures});
  state.map.getSource("sk-routes")?.setData({type:"FeatureCollection",features:routeFeatures});
  applyZoomFilter();logger("payload_counts",state.model.stats);
}
function renderRegions(){
  el.regionStrip.replaceChildren();
  if(state.model.regions.length<2){el.regionStrip.hidden=true;return}
  el.regionStrip.hidden=false;
  const label=document.createElement("label");
  const name=document.createElement("span");name.textContent="Map area";
  const select=document.createElement("select");
  select.append(new Option("All places",""));
  state.model.regions.forEach(region=>select.append(new Option(region,region)));
  select.value=state.selectedRegion||"";
  select.addEventListener("change",()=>setRegion(select.value||null));
  label.append(name,select);el.regionStrip.append(label);
}
function renderModes(){
  const hasHotels=state.model.hotels.length>0||state.discovery&&state.model.inventoryHierarchy?.some(r=>r.type==="HOTEL");const hasAirlines=state.model.routes.length>0;
  el.modeRail.querySelector('[data-mode="collection"]').hidden=!hasHotels;
  el.modeRail.querySelector('[data-mode="airlines"]').hidden=!hasAirlines;
  el.modeRail.querySelector('[data-mode="airports"]').hidden=!state.model.airports.length;
  el.modeRail.querySelector('[data-mode="experiences"]').hidden=!state.discovery||!state.model.atlasProducts?.some(r=>r.type!=="TRANSFER");
  el.modeRail.querySelector('[data-mode="transfers"]').hidden=!state.discovery||!state.model.atlasProducts?.some(r=>r.type==="TRANSFER");
  const tiers=[...new Set(state.discovery?[...(state.model.inventoryHierarchy||[]),...(state.model.atlasProducts||[])].map(h=>h.tier).filter(t=>["SELECT","SIGNATURE","EXCELSIOR"].includes(t)):state.model.hotels.filter(h=>h.isCollection&&h.tier).map(h=>h.tier.toUpperCase()))].sort();el.mapCollectionSelect.replaceChildren(new Option(state.discovery?at("All collections"):"All hotels",""),...tiers.map(t=>new Option("SKANDI "+t,t)));if(!tiers.includes(state.collectionFilter))state.collectionFilter="";el.mapCollectionSelect.value=state.collectionFilter;el.mapCollectionFilter.hidden=state.discovery?!tiers.length||["airports","airlines"].includes(state.mode):state.mode!=="collection"||!tiers.length;
}

/* =========================================================
   MAP INTERACTIONS
   ========================================================= */
// Discovery is driven solely by published geography, not by network pins.
const ATLAS_ISO = {DK:["208","DNK"],FI:["246","FIN"],GR:["300","GRC"],NO:["578","NOR"],ES:["724","ESP"],SE:["752","SWE"],TH:["764","THA"],US:["840","USA"]};
const ADMIN_ALIASES = {"SE-NBL":["Norrbotten","Norrbottens län"],"SE-SSL":["Stockholm","Stockholms län"]};
function boundaryName(value){return String(value||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim()}
const ATLAS_GEO=["COUNTRY","STATE","REGION","CITY","DESTINATION","AREA"];
const ATLAS_TRANSLATIONS={
"Hide controls":["Dölj kontroller","Skjul kontroller","Skjul kontroller","Piilota säätimet"],
"Show controls":["Visa kontroller","Vis kontroller","Vis kontroller","Näytä säätimet"],
"Light map":["Ljus karta","Lyst kart","Lyst kort","Vaalea kartta"],
"Dark map":["Mörk karta","Mørkt kart","Mørkt kort","Tumma kartta"],
"Map center":["Kartans mitt","Kartets sentrum","Kortets centrum","Kartan keskipiste"],
"Fit to map":["Visa alla på kartan","Vis alle på kartet","Vis alle på kortet","Näytä kaikki kartalla"],
"Countries":["Länder","Land","Lande","Maat"],
"Loading places…":["Hämtar resmål…","Henter reisemål…","Henter rejsemål…","Ladataan kohteita…"],
"Loading map…":["Hämtar kartan…","Henter kartet…","Henter kortet…","Ladataan karttaa…"],
"Some boundaries are unavailable. All places remain accessible in the list.":["Vissa gränser saknas. Alla resmål finns i listan.","Noen grenser mangler. Alle reisemål vises i listen.","Visse grænser mangler. Alle rejsemål vises på listen.","Osa aluerajoista puuttuu. Kaikki kohteet näkyvät luettelossa."],
"Places couldn’t load. Try again.":["Det gick inte att hämta resmålen. Försök igen.","Kunne ikke hente reisemålene. Prøv igjen.","Rejsemålene kunne ikke hentes. Prøv igen.","Kohteita ei voitu ladata. Yritä uudelleen."],
"Map unavailable. Search or browse places to continue.":["Kartan är inte tillgänglig. Sök eller bläddra bland resmålen.","Kartet er utilgjengelig. Søk eller bla i reisemålene.","Kortet er ikke tilgængeligt. Søg eller gennemse rejsemålene.","Kartta ei ole käytettävissä. Hae tai selaa kohteita."],
"We couldn't load the network right now.":["Det gick inte att hämta linjenätet just nu.","Kunne ikke laste inn rutenettet nå.","Rutenettet kunne ikke hentes lige nu.","Reittiverkostoa ei voitu ladata juuri nyt."],
"Map key":["Teckenförklaring","Tegnforklaring","Signaturforklaring","Karttamerkit"],
"Map unavailable for this place":["Kartposition saknas","Kartposisjon mangler","Kortposition mangler","Sijainti puuttuu"],
"Search destinations or hotels":["Sök resmål eller hotell","Søk etter reisemål eller hotell","Søg efter rejsemål eller hoteller","Hae kohteita tai hotelleja"],
"Zoom in":["Zooma in","Zoom inn","Zoom ind","Lähennä"],
"Zoom out":["Zooma ut","Zoom ut","Zoom ud","Loitonna"],
"Reset map view":["Återställ kartan","Tilbakestill kartet","Nulstil kortet","Palauta karttanäkymä"],
"Close":["Stäng","Lukk","Luk","Sulje"],
"Countries and areas":["Länder och områden","Land og områder","Lande og områder","Maat ja alueet"],
"Hotel":["Hotell","Hotell","Hotel","Hotelli"],
"Airport":["Flygplats","Flyplass","Lufthavn","Lentoasema"],
"Destination":["Resmål","Reisemål","Destination","Kohde"],
"Partner route":["Partnerlinje","Partnerrute","Partnerrute","Kumppanin reitti"],
"Explore the world":["Utforska världen","Utforsk verden","Udforsk verden","Tutustu maailmaan"],"Places":["Resmål","Reisemål","Destinationer","Kohteet"],"Hotels":["Hotell","Hoteller","Hoteller","Hotellit"],"Experiences":["Upplevelser","Opplevelser","Oplevelser","Elämykset"],"Transfers":["Transfer","Transport","Transfer","Kuljetukset"],"Airports":["Flygplatser","Flyplasser","Lufthavne","Lentoasemat"],"Flight routes":["Flygrutter","Flyruter","Flyruter","Lentoreitit"],"All collections":["Alla Collection","Alle Collection","Alle Collection","Kaikki Collection"],"All airports":["Alla flygplatser","Alle flyplasser","Alle lufthavne","Kaikki lentoasemat"],"All airlines":["Alla flygbolag","Alle flyselskaper","Alle flyselskaber","Kaikki lentoyhtiöt"],"Choose a highlighted country":["Välj ett markerat land","Velg et markert land","Vælg et markeret land","Valitse korostettu maa"],"Explore this area":["Utforska området","Utforsk området","Udforsk området","Tutustu alueeseen"],"Open destination guide":["Öppna resmålsguide","Åpne reisemålsguide","Åbn destinationsguide","Avaa kohdeopas"],"View hotels":["Visa hotell","Vis hoteller","Vis hoteller","Näytä hotellit"],"View details":["Visa detaljer","Vis detaljer","Vis detaljer","Näytä tiedot"],"Search flights":["Sök flyg","Søk fly","Søg fly","Hae lentoja"],"Share view":["Dela vy","Del visning","Del visning","Jaa näkymä"],"Search this area":["Sök i kartområdet","Søk i kartområdet","Søg i kortområdet","Hae kartta-alueelta"],"Clear area filter":["Rensa kartfilter","Fjern kartfilter","Ryd kortfilter","Poista karttasuodatin"],"World":["Världen","Verden","Verden","Maailma"],"Back":["Tillbaka","Tilbake","Tilbage","Takaisin"],"Departure airport":["Avreseflygplats","Avreiseflyplass","Afrejselufthavn","Lähtölentoasema"],"Airline":["Flygbolag","Flyselskap","Flyselskab","Lentoyhtiö"],"Published connections, not live schedules or fares.":["Publicerade förbindelser, inte aktuella tidtabeller eller priser.","Publiserte forbindelser, ikke live rutetider eller priser.","Offentliggjorte forbindelser, ikke aktuelle tider eller priser.","Julkaistut yhteydet, eivät reaaliaikaiset aikataulut tai hinnat."],"No published places in this view.":["Inga publicerade platser i denna vy.","Ingen publiserte steder i denne visningen.","Ingen offentliggjorte steder i denne visning.","Ei julkaistuja paikkoja tässä näkymässä."],"From":["Från","Fra","Fra","Mistä"],"To":["Till","Til","Til","Mihin"],"Departure":["Avresa","Avreise","Afrejse","Lähtö"],"Return":["Hemresa","Hjemreise","Hjemrejse","Paluu"],"Adults":["Vuxna","Voksne","Voksne","Aikuiset"],"Children (2–17)":["Barn (2–17)","Barn (2–17)","Børn (2–17)","Lapset (2–17)"],"Search live flights":["Sök aktuella flyg","Søk aktuelle fly","Søg aktuelle fly","Hae saatavilla olevia lentoja"],"Child age":["Barnets ålder","Barnets alder","Barnets alder","Lapsen ikä"],"Choose travel dates and passengers. Live fares are returned by SKANDI Booking.":["Välj datum och resenärer. Aktuella priser hämtas i SKANDI Booking.","Velg datoer og reisende. Aktuelle priser hentes i SKANDI Booking.","Vælg datoer og rejsende. Aktuelle priser hentes i SKANDI Booking.","Valitse päivät ja matkustajat. Ajantasaiset hinnat haetaan SKANDI Bookingissa."],"Check the airports, dates and travelers, then try again.":["Kontrollera flygplatser, datum och resenärer och försök igen.","Kontroller flyplasser, datoer og reisende og prøv igjen.","Kontrollér lufthavne, datoer og rejsende og prøv igen.","Tarkista lentoasemat, päivät ja matkustajat ja yritä uudelleen."],"Opening SKANDI Booking…":["Öppnar SKANDI Booking…","Åpner SKANDI Booking…","Åbner SKANDI Booking…","Avataan SKANDI Booking…"],"List":["Lista","Liste","Liste","Luettelo"]};
function at(value){return ATLAS_TRANSLATIONS[value]?.[["SV","NO","DA","FI"].indexOf(state.language)]||value;}
function atlasRow(id){return (state.model.inventoryHierarchy||[]).find(r=>r.id===id);}
function atlasChain(row){const chain=[],seen=new Set();while(row&&!seen.has(row.id)&&chain.length<12){seen.add(row.id);chain.unshift(row);row=atlasRow(row.parentId);}return chain;}
function atlasCountry(){return atlasChain(state.discoveryCountry).find(r=>r.type==="COUNTRY")||null;}
function atlasUnder(row,scope){if(!scope)return true;return row.id===scope.id||atlasChain(atlasRow(row.parentId)).some(r=>r.id===scope.id);}
function atlasTierMatch(row){return !state.collectionFilter||row.tier===state.collectionFilter;}
function atlasScopeAirports(){const scope=state.discoveryCountry;return new Set((state.model.inventoryHierarchy||[]).filter(r=>ATLAS_GEO.includes(r.type)&&atlasUnder(r,scope)).map(r=>cleanString(r.airportIata).toUpperCase()).filter(Boolean));}
function atlasRouteDirections(r){return (r.directionAirlines||[]).filter(d=>(!state.atlasOrigin||d.from===state.atlasOrigin)&&(!state.atlasAirline||d.airlineIds.some(id=>{const airline=getObject("airline",state.atlasAirline);return [state.atlasAirline,airline?.iata,airline?.id].filter(Boolean).some(key=>String(key).toUpperCase()===String(id).toUpperCase());})));}
function atlasRoutes(){const codes=atlasScopeAirports(),scope=state.discoveryCountry;return state.model.routes.filter(r=>atlasRouteDirections(r).length&&(!scope||codes.has(r.fromId)||codes.has(r.toId)||codes.has(r.fromNode?.iata)||codes.has(r.toNode?.iata)));}
function atlasAirportRows(){const scope=state.discoveryCountry,codes=atlasScopeAirports(),routeCodes=new Set(atlasRoutes().flatMap(r=>[r.fromId,r.toId,r.fromNode?.iata,r.toNode?.iata]));return state.model.airports.filter(a=>state.mode==="airlines"?routeCodes.has(a.iata)||routeCodes.has(a.id):!scope||codes.has(a.iata)).map(a=>({id:"atlas-airport:"+a.id,sourceId:a.id,type:"AIRPORT",name:[a.city||a.name,a.iata].filter(Boolean).join(" · "),position:a.mappable?{latitude:a.lat,longitude:a.lng}:null,summary:a.name,airportIata:a.iata,path:a.pageUrl||""}));}
function atlasVisible(row){
  if(!state.atlasVisibleOnly||!state.mapReady||!state.map.getBounds)return true;
  const map=state.map,p=discoveryPosition(row);
  if(!p||!map.getBounds().contains(p))return false;
  if(!map.project||!map.unproject)return true;
  // A globe's bounding rectangle can include points on the far side.
  const xy=map.project(p),back=map.unproject(xy),pad=map.getPadding?.()||{};
  if(!back)return false;
  return Math.abs(back.lat-p[1])<.05&&Math.abs(((back.lng-p[0]+540)%360)-180)<.05
    &&xy.x>=(pad.left||0)&&xy.y>=(pad.top||0)
    &&xy.x<=el.networkHero.clientWidth-(pad.right||0)&&xy.y<=el.networkHero.clientHeight-(pad.bottom||0);
}
function discoveryRows(){
  const rows=state.model.inventoryHierarchy||[],scope=state.discoveryCountry;
  let items=[];
  if(state.mode==="collection")items=rows.filter(r=>r.type==="HOTEL"&&atlasUnder(r,scope)&&atlasTierMatch(r));
  else if(state.mode==="experiences"||state.mode==="transfers")items=(state.model.atlasProducts||[]).filter(r=>(state.mode==="transfers"?r.type==="TRANSFER":r.type!=="TRANSFER")&&atlasUnder(r,scope)&&atlasTierMatch(r));
  else if(["airports","airlines"].includes(state.mode))items=atlasAirportRows();
  else {items=rows.filter(r=>ATLAS_GEO.includes(r.type)&&r.path&&(scope?r.parentId===scope.id:r.type==="COUNTRY"));if(state.collectionFilter)items=items.filter(r=>rows.some(child=>atlasUnder(child,r)&&atlasTierMatch(child))||(state.model.atlasProducts||[]).some(child=>atlasUnder(child,r)&&atlasTierMatch(child)));}
  return items.sort((a,b)=>a.name.localeCompare(b.name));
}
function atlasButton(label,fn){const b=document.createElement("button");b.type="button";b.textContent=at(label);b.addEventListener("click",fn);return b;}
function atlasPreview(){
  const target=document.getElementById("atlasPreview"),row=state.atlasProduct||state.discoveryCountry;target.replaceChildren();target.hidden=!row;if(!row)return;
  if(state.atlasProduct){
    const close=atlasButton("×",()=>{
      state.atlasProduct=null;
      discoverNode("discoveryNote").textContent="";
      atlasPreview();syncAtlasFocus();renderOverview();
      (state.atlasButtons.get(row.id)||document.getElementById("atlasFold")).focus({preventScroll:true});
      fitDiscovery(true);
    });
    close.className="atlas-dismiss";
    close.setAttribute("aria-label",at("Close"));
    target.append(close);
  }
  const image=safeUrl(row.image);if(image){const img=document.createElement("img");img.src=image;img.alt="";img.loading="lazy";img.onerror=()=>img.remove();target.append(img);}
  const title=document.createElement("h2");title.textContent=row.name;target.append(title);
  if(["SELECT","SIGNATURE","EXCELSIOR"].includes(row.tier)){const badge=document.createElement("div");badge.className="atlas-badge";const key={SELECT:"collectionSelectBadge",SIGNATURE:"collectionSignatureBadge",EXCELSIOR:"collectionExcelsiorBadgeGold"}[row.tier],url=safeUrl(state.atlasAssets?.badges?.[key]);if(url){const img=document.createElement("img");img.src=url;img.alt="SKANDI "+row.tier;badge.append(img);}else badge.textContent="SKANDI "+row.tier;target.append(badge);}
  if(row.summary){const p=document.createElement("p");p.textContent=cleanString(row.summary,300);target.append(p);}
  if(ATLAS_GEO.includes(row.type)){
    const services=document.createElement("div");
    services.className="atlas-services";
    const products=(state.model.atlasProducts||[]).filter(r=>atlasUnder(r,row)&&atlasTierMatch(r));
    const totals=[
      ["collection","Hotels",state.model.inventoryHierarchy.filter(r=>r.type==="HOTEL"&&atlasUnder(r,row)&&atlasTierMatch(r)).length],
      ["experiences","Experiences",products.filter(r=>r.type!=="TRANSFER").length],
      ["transfers","Transfers",products.filter(r=>r.type==="TRANSFER").length]
    ];
    for(const [mode,label,count] of totals){
      if(!count)continue;
      const button=atlasButton(at(label)+" · "+count,()=>{
        setMode(mode);
        fitPublishedRows();
        const list=discoverNode("discoveryPlaces");
        list.querySelector("button")?.focus({preventScroll:true});
        list.scrollIntoView?.({block:"nearest"});
      });
      button.setAttribute("aria-pressed",String(state.mode===mode));
      services.append(button);
    }
    if(services.childElementCount)target.append(services);
  }
  const actions=document.createElement("div");actions.className="atlas-preview-links";
  if(row.path&&row.type!=="TRANSFER"&&!ATLAS_GEO.includes(row.type))actions.append(atlasButton("View details",()=>navigate(row.path)));
  if(row.path && window.SKANDI_JOURNEY){
    const pin=atlasButton("Save",()=>{});
    window.SKANDI_JOURNEY.pin(pin,row,state.language,()=>updateSavedPlace(row.id));
    actions.append(pin);
  }
  if(row.hotelsPath)actions.append(atlasButton("View hotels",()=>navigate(row.hotelsPath)));
  if(row.airportIata)actions.append(atlasButton("Search flights",()=>openAtlasPlan(row.type==="AIRPORT"?row.airportIata:state.atlasOrigin,row.type==="AIRPORT"?"":row.airportIata)));
  target.append(actions);
}
function renderAtlasFilters(){
  const origin=document.getElementById("atlasOrigin"),airline=document.getElementById("atlasAirline");origin.replaceChildren(new Option(at("All airports"),""),...state.model.airports.map(a=>new Option([a.iata,a.city||a.name].filter(Boolean).join(" · "),a.iata)));origin.value=state.atlasOrigin;
  airline.replaceChildren(new Option(at("All airlines"),""),...state.model.airlines.map(a=>new Option(a.name,a.id)));airline.value=state.atlasAirline;
  document.getElementById("atlasFlightFilters").hidden=state.mode!=="airlines"||!state.discovery;
}
function atlasLocale(){
  paintMapTools();
  for(const [id,label] of Object.entries({atlasFitText:"Fit to map",atlasSearchText:"Search destinations or hotels",atlasKey:"Map key"}))document.getElementById(id).textContent=at(label);
  for(const [id,label] of Object.entries({zoomIn:"Zoom in",zoomOut:"Zoom out",resetMap:"Reset map view"})){
    el[id].title=at(label);el[id].setAttribute("aria-label",at(label));
  }
  const center=document.getElementById("atlasCenter");
  center.title=at("Map center");
  document.querySelectorAll(".map-legend li").forEach((item,i)=>item.lastChild.textContent=at(["Destination","Hotel","Airport","Partner route"][i]));
  for(const [id,label] of Object.entries({browseOpen:"List",originLabel:"Departure airport",airlineLabel:"Airline",flightDisclaimer:"Published connections, not live schedules or fares.",atlasShare:"Share view",atlasPlanTitle:"Search flights",atlasPlanNotice:"Choose travel dates and passengers. Live fares are returned by SKANDI Booking.",planOriginLabel:"From",planDestinationLabel:"To",planDepartureLabel:"Departure",planReturnLabel:"Return",planAdultsLabel:"Adults",planChildrenLabel:"Children (2–17)",atlasPlanSubmit:"Search live flights"})){const el=document.getElementById(id);if(el)el.textContent=at(label);}
  for(const b of el.modeRail.querySelectorAll("[data-mode]"))b.textContent=at(({destinations:"Places",collection:"Hotels",experiences:"Experiences",transfers:"Transfers",airports:"Airports",airlines:"Flight routes"})[b.dataset.mode]||b.textContent);
  document.documentElement.lang=state.language.toLowerCase();
}
function discoveryPosition(row){
  if(!row)return null;
  const source=row.type==="HOTEL"?state.model.hotels:ATLAS_GEO.includes(row.type)?state.model.destinations:[];
  const p=row.position||source.find(d=>d.mappable&&(d.inventoryId||d.id)===row.id);
  if(!p)return null;
  const lat=p?.latitude??p?.lat,lng=p?.longitude??p?.lng;
  const numeric=v=>typeof v==="number"||typeof v==="string"&&v.trim()!=="";
  return numeric(lat)&&numeric(lng)&&validCoordinate(Number(lat),Number(lng))&&(Number(lat)||Number(lng))?[Number(lng),Number(lat)]:null;
}
function validBoundary(geometry){
  if(!geometry||!["Polygon","MultiPolygon"].includes(geometry.type))return null;
  let count=0;const polygons=geometry.type==="Polygon"?[geometry.coordinates]:geometry.coordinates;
  if(!Array.isArray(polygons)||!polygons.length)return null;
  for(const polygon of polygons){if(!Array.isArray(polygon)||!polygon.length)return null;for(const ring of polygon){
    if(!Array.isArray(ring)||ring.length<4)return null;
    for(const p of ring){if(++count>300000||!Array.isArray(p)||p.length<2||!Number.isFinite(p[0])||!Number.isFinite(p[1])||!validCoordinate(p[1],p[0]))return null;}
    if(ring[0][0]!==ring.at(-1)[0]||ring[0][1]!==ring.at(-1)[1])return null;
  }}
  return geometry;
}
function decodeCountryTopology(topology){
  const tr=topology.transform,arcs=topology.arcs.map(arc=>{let x=0,y=0;return arc.map(p=>{x+=p[0];y+=p[1];return [x*tr.scale[0]+tr.translate[0],y*tr.scale[1]+tr.translate[1]]})});
  function ring(ids){return ids.flatMap((i,n)=>{const a=i<0?arcs[~i].slice().reverse():arcs[i];return n?a.slice(1):a})}
  return topology.objects.countries.geometries.map(g=>({id:String(g.id||""),name:g.properties?.name||"",geometry:{type:g.type,coordinates:g.type==="Polygon"?g.arcs.map(ring):g.arcs.map(p=>p.map(ring))}}));
}
async function atlasJson(url){const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),12000);try{const response=await fetch(url,{signal:controller.signal,credentials:"omit"});if(!response.ok)throw Error("Boundary service unavailable");return await response.json()}finally{clearTimeout(timer)}}
async function worldShapes(){
  if(!state.countryShapes)state.countryShapes=atlasJson("https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-110m.json").then(decodeCountryTopology).catch(error=>{state.countryShapes=null;throw error});
  return state.countryShapes;
}
function countryShape(row,shapes){
  const code=String(row.iso2||row.code||"").toUpperCase(),id=ATLAS_ISO[code]?.[0];
  let standard="";try{if(/^[A-Z]{2}$/.test(code))standard=new Intl.DisplayNames(["en"],{type:"region"}).of(code)}catch(_){}
  const keys=[row.name,standard,code==="US"?"United States of America":"",code==="NO"?"Norway":""].filter(Boolean).map(boundaryName);
  const exact=id?shapes.filter(s=>String(Number(s.id))===String(Number(id))):[];
  const matches=exact.length?exact:shapes.filter(s=>keys.includes(boundaryName(s.name)));
  return matches.length===1?validBoundary(matches[0].geometry):null;
}
async function adminShapes(country){
  const iso=country.iso3||ATLAS_ISO[String(country.iso2||country.code).toUpperCase()]?.[1];
  if(!/^[A-Z]{3}$/.test(iso||""))return [];
  if(!state.boundaryCache.has(iso)){
    const promise=atlasJson("https://www.geoboundaries.org/api/current/gbOpen/"+iso+"/ADM1/").then(meta=>{
      const url=new URL(meta.simplifiedGeometryGeoJSON);
      if(meta.boundaryISO!==iso||meta.boundaryType!=="ADM1"||url.protocol!=="https:"||url.hostname!=="www.geoboundaries.org"||!url.pathname.startsWith("/data/")||!url.pathname.endsWith("/gbOpen/"+iso+"/ADM1/geoBoundaries-"+iso+"-ADM1_simplified.geojson"))throw Error("Unverified boundary source");
      return atlasJson(url.href);
    }).then(data=>Array.isArray(data.features)?data.features:[]).catch(error=>{state.boundaryCache.delete(iso);throw error});
    state.boundaryCache.set(iso,promise);
  }
  return state.boundaryCache.get(iso);
}
function adminShape(row,features){
  if(!["STATE","REGION"].includes(row.type))return null;
  const names=[row.name,...(ADMIN_ALIASES[row.code]||[])].map(boundaryName);
  const matches=features.filter(f=>names.includes(boundaryName(f.properties?.shapeName)));
  return matches.length===1?validBoundary(matches[0].geometry):null;
}
function discoveryFeature(row,geometry){return {type:"Feature",id:row.id,geometry,properties:{id:row.id,name:row.name,tier:row.tier||"",kind:row.type}}}
function installDiscoveryLayers(){
  const map=state.map;
  addGeoSource("sk-discovery-areas",{promoteId:"id",attribution:"Natural Earth · geoBoundaries / OpenStreetMap contributors"});
  addGeoSource("sk-discovery-points",{promoteId:"id"});
  map.addLayer({id:"sk-discovery-fill",type:"fill",source:"sk-discovery-areas",layout:{visibility:"none"},paint:{"fill-color":["case",["boolean",["feature-state","hover"],false],"#209aa5","#1D2244"],"fill-opacity":["case",["boolean",["feature-state","hover"],false],.8,.48]}});
  map.addLayer({id:"sk-discovery-line",type:"line",source:"sk-discovery-areas",layout:{visibility:"none"},paint:{"line-color":"#F7F4E8","line-width":1.2,"line-opacity":.9}});
  const hidden={visibility:"none"};
  map.addLayer({id:"sk-discovery-ring",type:"circle",source:"sk-discovery-points",layout:hidden,
    paint:{"circle-radius":15,"circle-color":"#5fc7cf","circle-opacity":.25}});
  map.addLayer({id:"sk-discovery-point",type:"circle",source:"sk-discovery-points",layout:hidden,
    paint:{"circle-radius":["case",["boolean",["feature-state","hover"],false],8,5],"circle-color":"#022e64","circle-stroke-color":"#fff","circle-stroke-width":2}});
  map.addLayer({id:"sk-discovery-label",type:"symbol",source:"sk-discovery-points",
    layout:{...hidden,"text-field":["get","name"],"text-font":["Noto Sans Bold"],"text-size":12,"text-anchor":"top","text-offset":[0,1.2],"text-max-width":12},
    paint:{"text-color":"#fff","text-halo-color":"#022e64","text-halo-width":1.6}});
  addGeoSource("sk-focus");
  map.addLayer({id:"sk-focus-ring",type:"circle",source:"sk-focus",paint:{"circle-color":"#fff","circle-opacity":.14,
    "circle-radius":18,"circle-stroke-width":3,"circle-stroke-color":"#68e0df"}});
}
const journey = window.SKANDI_JOURNEY;
const discoverNode = id => document.getElementById(id);
const discoverLabel = key => journey?.label(key,state.language) || key;
function showDiscover(open){
  const panel = discoverNode("atlasDiscover");
  panel.hidden = !open;
  for (const node of document.querySelectorAll(".map-interface,.map-utilities,.atlas-instruments,#networkMap,#fallbackMap")) node.inert = open;
  discoverNode("atlasDiscoverTab").setAttribute("aria-pressed",String(open));
  discoverNode("atlasMapTab").setAttribute("aria-pressed",String(!open));
  if(open){
    renderDiscover();
    panel.scrollTop=0;
    discoverNode("atlasReturn").focus();
  }else discoverNode("atlasDiscoverTab").focus();
}
function updateDiscover(){
  const tab=discoverNode("atlasDiscoverTab");
  if(!tab||!journey)return;
  const rows=state.model.inventoryHierarchy||[];
  tab.hidden=!rows.some(r=>r.type==="COUNTRY"&&r.path);
  discoverNode("atlasMapTab").textContent=discoverLabel("Map");
  discoverNode("atlasReturn").textContent="← "+discoverLabel("Map");
  discoverNode("discoveryTitle").textContent=tab.textContent=discoverLabel("Discover");
  const layers=discoverNode("layerLabel");
  const mode=el.modeRail.querySelector('[aria-pressed="true"]');
  layers.textContent=discoverLabel("Map layers")+(mode?" · "+mode.textContent:"");
  const month=discoverNode("discoverMonth"),interest=discoverNode("discoverInterest");
  const selected=month.value,filter=interest.value;
  const months=[...new Set(rows.flatMap(row=>(row.months||[]).map(m=>m.month)))].filter(m=>Number.isInteger(m)&&m>=1&&m<=12).sort((a,b)=>a-b);
  const fmt=new Intl.DateTimeFormat(state.language==="NO"?"nb":state.language||"en",{month:"long"});
  month.replaceChildren(new Option(discoverLabel("Choose month"),""),...months.map(m=>new Option(fmt.format(new Date(2000,m-1,1)),m)));
  month.hidden=!months.length;
  month.value=months.includes(Number(selected))?selected:"";
  const choices=["All","Saved","Recently explored"];
  if(rows.some(r=>r.type==="HOTEL"))choices.push("Hotels");
  if(state.model.atlasProducts?.some(r=>r.type!=="TRANSFER"))choices.push("Experiences");
  interest.replaceChildren(...choices.map(key=>new Option(discoverLabel(key),key)));
  interest.value=choices.includes(filter)?filter:"All";
  if(!discoverNode("atlasDiscover").hidden)renderDiscover();
}
function renderDiscover(){
  const result=discoverNode("discoverResults");
  const filter=discoverNode("discoverInterest").value;
  const term=discoverNode("discoverQuery").value.trim().toLowerCase();
  const month=Number(discoverNode("discoverMonth").value);
  const rows=(state.model.inventoryHierarchy||[]).filter(r=>r.path);
  const ids=journey.ids(filter==="Saved"?"pins":"recent");
  const chosen=["Saved","Recently explored"].includes(filter);
  const matches=rows.filter(row=>{
    if (chosen && !ids.includes(row.id))return false;
    if (!chosen && !term && row.type!=="COUNTRY")return false;
    if (term && !row.name.toLowerCase().includes(term))return false;
    if (filter==="Hotels" && !row.hotelsPath && row.type!=="HOTEL")return false;
    if (filter==="Experiences" && !state.model.atlasProducts.some(p=>p.type!=="TRANSFER"&&atlasUnder(p,row)))return false;
    return !month || row.months?.some(m=>m.month===month);
  });
  matches.sort((a,b)=>chosen?ids.indexOf(a.id)-ids.indexOf(b.id):a.name.localeCompare(b.name));
  result.replaceChildren();
  if(!matches.length){
    const empty=document.createElement("p");
    empty.textContent=at("No published places in this view.");
    empty.setAttribute("role","status");
    result.append(empty);
    return;
  }
  for(const row of matches){
    const card=document.createElement("article"),title=document.createElement("h3");
    const photo=safeUrl(row.image);
    if(photo){
      const img=document.createElement("img");
      img.alt="";img.loading="lazy";img.onerror=()=>img.remove();img.src=photo;
      card.append(img);
    }
    const open=atlasButton(row.name,()=>{journey.remember("recent",row.id);navigate(filter==="Hotels"&&row.hotelsPath||row.path)});
    open.textContent=row.name;title.append(open);card.append(title);
    const info=row.months?.find(m=>m.month===month),desc=document.createElement("p");
    desc.textContent=info?[Number.isFinite(info.temperature)?info.temperature+" °C":"",Number.isFinite(info.rain)?info.rain+" mm":""].filter(Boolean).join(" · "):cleanString(row.summary,180);
    if(desc.textContent)card.append(desc);
    const pin=atlasButton("Save",()=>{});
    journey.pin(pin,row,state.language,()=>{updateSavedPlace(row.id);if(filter==="Saved")renderDiscover()});
    card.append(pin);
    if(ATLAS_GEO.includes(row.type)||row.type==="HOTEL"&&discoveryPosition(row)){
      card.append(atlasButton(discoverLabel("Show on map"),()=>{
        showDiscover(false);
        state.collectionFilter="";
        if(row.type==="HOTEL")locateProduct(row);
        else openDiscoveryRow(row.id);
      }));
    }
    result.append(card);
  }
}
discoverNode("atlasDiscoverTab")?.addEventListener("click",()=>showDiscover(true));
discoverNode("atlasReturn")?.addEventListener("click",()=>showDiscover(false));
discoverNode("atlasMapTab")?.addEventListener("click",()=>{setCompact(false);el.searchOpen.focus();});
discoverNode("atlasDiscover")?.addEventListener("keydown",event=>{if(event.key==="Escape")showDiscover(false)});
for(const id of ["discoverQuery","discoverInterest","discoverMonth"])discoverNode(id)?.addEventListener("input",renderDiscover);
function updateSavedPlace(id){
  state.atlasButtons.get(id)?.classList.toggle("is-saved",journey.ids("pins").includes(id));
  if(!discoverNode("atlasDiscover").hidden&&id===(state.atlasProduct||state.discoveryCountry)?.id)atlasPreview();
}
function atlasMatch(row){
  // Stick to the row's own location. A hotel may have a guide without a map pin.
  const p=discoveryPosition(row);
  if(p)return [p];
  return [];
}
function fitPublishedRows(){
  const points=discoveryRows().filter(atlasVisible).flatMap(atlasMatch);
  if(!points.length)return;
  const padding=panelPadding();
  if(state.fallback){
    state.fallback.fit(points.map(([lng,lat])=>({lng,lat,mappable:true})),padding,95);
  }else if(state.mapReady){
    const bounds=atlasBounds(points);
    if(!bounds)return;
    if(bounds[0][0]===bounds[1][0]&&bounds[0][1]===bounds[1][1]){
      state.map.easeTo({center:points[0],zoom:state.mode==="destinations"&&!state.discoveryCountry?4:10,padding,duration:cameraDuration(550)});
    }else fitAtlasBounds(bounds,padding,state.mode==="destinations"?8:12,cameraDuration(650));
  }
}
function syncAtlasFocus(){
  const id=state.atlasHighlighted||state.atlasProduct?.id;
  const row=id&&(state.atlasButtons.get(id)?.row||(id===state.atlasProduct?.id?state.atlasProduct:null));
  const point=discoveryPosition(row);
  if(state.mapReady)state.map.getSource("sk-focus")?.setData({
    type:"FeatureCollection",features:state.discovery&&point?[discoveryFeature(row,{type:"Point",coordinates:point})]:[]
  });
  state.fallback?.highlight?.(state.discovery?id:"");
  for(const [key,button] of state.atlasButtons){
    button.classList.toggle("is-linked",key===state.atlasHighlighted);
    if(key===state.atlasProduct?.id)button.setAttribute("aria-current","true");
    else button.removeAttribute("aria-current");
  }
}
function focusAtlasItem(id){
  if((!state.discovery&&id)||state.atlasHighlighted===id)return;
  const old=state.atlasHighlighted;
  state.atlasHighlighted=id;
  if(state.mapReady){
    for(const source of ["sk-discovery-points","sk-discovery-areas"]){
      if(old)state.map.setFeatureState({source,id:old},{hover:false});
      if(id)state.map.setFeatureState({source,id},{hover:true});
    }
  }
  syncAtlasFocus();
}
function renderAtlasRows(rows){
  const list=discoverNode("discoveryPlaces"),items=rows.filter(atlasVisible);
  discoverNode("discoveryDock").classList.toggle("atlas-leaf",state.mode==="destinations"&&!state.atlasVisibleOnly&&!rows.length);
  if(state.atlasHighlighted&&!items.some(row=>row.id===state.atlasHighlighted))focusAtlasItem("");
  const pins=new Set(journey?.ids("pins")||[]);
  const selected=el.modeRail.querySelector("[aria-pressed=true]");
  const title=state.mode==="destinations"&&!state.discoveryCountry?at("Countries"):selected?.textContent||at("Places");
  discoverNode("discoveryPrompt").textContent=title+" · "+items.length;
  discoverNode("atlasFit").hidden=!(state.mapReady||state.fallback)||!items.some(discoveryPosition);
  const buttons=new Map(),fragment=document.createDocumentFragment();
  for(const row of items){
    const old=state.atlasButtons.get(row.id);
    const button=old?.row===row?old:atlasButton(row.name,()=>openDiscoveryRow(row.id));
    if(button!==old){
      button.row=row;
      button.textContent=row.name;
      const image=safeUrl(row.image);
      if(image&&!SAVE_DATA){
        const img=document.createElement("img");
        img.loading="lazy";img.alt="";img.onerror=()=>img.remove();img.src=image;
        button.prepend(img);
      }
      for(const event of ["pointerenter","focus"])button.addEventListener(event,()=>focusAtlasItem(row.id));
      for(const event of ["pointerleave","blur"])button.addEventListener(event,()=>focusAtlasItem(""));
    }
    button.classList.toggle("is-saved",pins.has(row.id));
    const mapped=discoveryPosition(row)||validBoundary(row.boundary)||state.mapReady&&state.atlasShapes.has(row.id);
    button.title=mapped?row.name:row.name+" · "+at("Map unavailable for this place");
    buttons.set(row.id,button);
  }
  if(!items.length){
    const empty=document.createElement("p");
    empty.textContent=at("No published places in this view.");
    fragment.append(empty);
  }else if(items.length===list.children.length&&[...buttons.values()].every((b,i)=>list.children[i]===b)){
    syncAtlasFocus();
    return;
  }else for(const button of buttons.values())fragment.append(button);
  list.replaceChildren(fragment);
  state.atlasButtons=buttons;
  syncAtlasFocus();
}
function renderDiscovery(){
  const dock=document.getElementById("discoveryDock");if(!dock)return;
  dock.hidden=!state.discovery;el.modeRail.hidden=false;el.regionStrip.hidden=state.discovery||state.model.regions.length<2;
  const key=document.querySelector(".map-key");if(key)key.hidden=false;
  if(!state.discovery){focusAtlasItem("");syncAtlasFocus();document.getElementById("atlasFlightFilters").hidden=true;document.getElementById("networkTitle").textContent="Destinations map";if(state.mapReady)for(const layer of ["sk-discovery-fill","sk-discovery-line","sk-discovery-point","sk-discovery-ring","sk-discovery-label"])state.map.setLayoutProperty(layer,"visibility","none");return;}
  renderModes();
  const scope=state.discoveryCountry,rows=discoveryRows();
  document.getElementById("networkTitle").textContent=scope?.name||at("Explore the world");
  if(state.mapReady)for(const layer of ["sk-discovery-fill","sk-discovery-line","sk-discovery-point","sk-discovery-ring","sk-discovery-label"])state.map.setLayoutProperty(layer,"visibility","visible");
  document.getElementById("discoveryBack").hidden=!scope;document.getElementById("discoveryBack").textContent="← "+at("Back");
  const guide=document.getElementById("discoveryGuide");guide.hidden=!scope?.path;guide.textContent=at("Open destination guide");guide.onclick=()=>{if(scope?.path)navigate(scope.path)};
  const crumb=document.getElementById("atlasBreadcrumbs");crumb.replaceChildren(atlasButton("World",()=>openAtlasScope(null)));
  for(const row of atlasChain(scope)){const b=atlasButton(row.name,()=>openAtlasScope(row));if(row.id===scope?.id)b.setAttribute("aria-current","location");crumb.append(b);}
  syncModeButtons();
  renderAtlasRows(rows);
  discoverNode("discoveryNote").textContent="";
  document.getElementById("atlasShare").hidden=!scope;const visible=document.getElementById("atlasVisible");visible.hidden=!state.mapReady||typeof state.map?.getBounds!=="function";visible.textContent=at(state.atlasVisibleOnly?"Clear area filter":"Search this area");
  renderAtlasFilters();atlasPreview();
  updateDiscover();
}
function openAtlasScope(row){
  if(state.panelOpen)clearSelection({history:false});
  if(el.networkHero.classList.contains("atlas-compact"))setCompact(false);
  state.discovery=true;state.discoveryCountry=row;state.atlasProduct=null;state.atlasVisibleOnly=false;state.mode="destinations";state.pendingView=null;
  state.map?.stop?.();
  renderDiscovery();
  applyFeatureStates();
  discoverNode("discoveryDock").scrollTop=0;
  discoverNode("discoveryPlaces").scrollLeft=0;
  void refreshDiscovery(true);
  saveMapView();
}
function openDiscoveryRow(id){
  const row=atlasRow(id)||(state.model.atlasProducts||[]).find(r=>r.id===id)||atlasAirportRows().find(r=>r.id===id);if(!row)return;
  if(ATLAS_GEO.includes(row.type)){journey?.remember("recent",row.id);openAtlasScope(row);return;}
  if(el.networkHero.classList.contains("atlas-compact"))setCompact(false);
  state.atlasProduct=row;
  atlasPreview();
  focusAtlasItem("");
  syncAtlasFocus();
  renderOverview();
  discoverNode("discoveryDock").scrollTop=0;
  const p=discoveryPosition(row);
  discoverNode("discoveryNote").textContent=p?"":at("Map unavailable for this place");
  if(p&&state.mapReady)state.map.easeTo({center:p,zoom:Math.max(row.type==="HOTEL"?11:9,state.map.getZoom()),duration:cameraDuration(500),padding:panelPadding()});
  else if(p&&state.fallback)state.fallback.fit([{lng:p[0],lat:p[1],mappable:true}],panelPadding(),95);
}
function locateProduct(row){
  if(el.networkHero.classList.contains("atlas-compact"))setCompact(false);
  if(state.panelOpen)clearSelection({history:false});
  state.discovery=true;state.atlasVisibleOnly=false;state.pendingView=null;state.collectionFilter="";
  state.mode=row.type==="HOTEL"?"collection":row.type==="TRANSFER"?"transfers":"experiences";
  state.discoveryCountry=atlasRow(row.parentId)||null;
  state.atlasProduct=null;
  renderDiscovery();applyFeatureStates();void refreshDiscovery();
  openDiscoveryRow(row.id);saveMapView();
}
function clearDiscoveryHover(){
  focusAtlasItem("");
  state.discoveryHover=null;if(state.mapReady)state.map.getCanvas().style.cursor="";if(state.discovery)hideTooltip();
}
function discoveryHit(point){
  if(!state.mapReady)return null;
  const radius=IS_MOBILE()?13:5;
  const layers=["sk-discovery-point","sk-discovery-fill"];
  if(state.mode==="collection")layers.push("sk-hotels");
  const hits=state.map.queryRenderedFeatures([[point.x-radius,point.y-radius],[point.x+radius,point.y+radius]],{layers});
  const pin=hits.find(f=>f.layer.id!=="sk-discovery-fill");
  if(pin?.layer.id==="sk-hotels"){
    const hotel=getObject("hotel",pin.properties.id);
    if(hotel)return {...pin,properties:{id:hotel.inventoryId||hotel.id,name:hotel.name}};
  }
  return pin||state.map.queryRenderedFeatures(point,{layers:["sk-discovery-fill"]})[0]||null;
}
function discoveryPointer(event){
  const hit=discoveryHit(event.point);
  if(!hit){clearDiscoveryHover();return;}
  const id=hit.properties.id;
  focusAtlasItem(id);
  state.map.getCanvas().style.cursor="pointer";
  el.mapTooltip.querySelector("strong").textContent=hit.properties.name;
  el.mapTooltip.querySelector("span").textContent=state.mode==="destinations"?at("Explore this area"):at("View details");
  el.mapTooltip.classList.add("visible");
  const x=Math.min(event.point.x,el.networkHero.clientWidth-el.mapTooltip.offsetWidth-24);
  el.mapTooltip.style.left=Math.max(0,x)+"px";
  el.mapTooltip.style.top=Math.max(el.mapTooltip.offsetHeight+10,event.point.y)+"px";
}
// MapLibre 5.24 fitBounds adds fit padding to existing camera padding.
// Set the viewport padding once, then fit within that viewport.
function fitAtlasBounds(bounds,padding,maxZoom,duration){
  const map=state.map;
  // Globe projection can zoom past the padded rectangle, notably at high latitudes.
  // Limit the fit using the available chart area in normalized Mercator units.
  const viewport=map.getContainer?.();
  if(Array.isArray(bounds)&&viewport?.clientWidth&&viewport.clientHeight){
    const [[west,south],[east,north]]=bounds;
    const y=lat=>Math.asinh(Math.tan(lat*Math.PI/180))/(2*Math.PI);
    const w=Math.max(1,viewport.clientWidth-padding.left-padding.right);
    const h=Math.max(1,viewport.clientHeight-padding.top-padding.bottom);
    const scale=Math.min(w/Math.max(1e-8,(east-west)/360),h/Math.max(1e-8,y(north)-y(south)));
    maxZoom=Math.min(maxZoom,Math.max(1.25,Math.log2(.84*scale/512)));
  }
  if(typeof map.setPadding==="function"){
    const current=map.getPadding?.();
    if(!current||Object.keys(padding).some(k=>current[k]!==padding[k]))map.setPadding(padding);
    map.fitBounds(bounds,{padding:0,maxZoom,duration,linear:true});
  }else map.fitBounds(bounds,{padding,maxZoom,duration,linear:true});
}
function atlasBounds(points,reference){
  const valid=points.filter(p=>Array.isArray(p)&&validCoordinate(p[1],p[0]));
  if(!valid.length)return null;
  // Largest empty longitude gap gives the shortest enclosing arc, including
  // antimeridian-crossing areas; avoid choosing the wrong hemisphere.
  const longitudes=valid.map(p=>(p[0]+360)%360).sort((a,b)=>a-b);
  let gap=-1,start=longitudes[0];
  for(let i=0;i<longitudes.length;i++){const next=i+1<longitudes.length?longitudes[i+1]:longitudes[0]+360;const distance=next-longitudes[i];if(distance>gap){gap=distance;start=next%360;}}
  const span=360-gap,mid=start+span/2,shift=360*Math.round(((reference?.[0]??0)-mid)/360);
  let south=90,north=-90;for(const p of valid){south=Math.min(south,p[1]);north=Math.max(north,p[1]);}
  return [[start+shift,Math.max(-85.05,south)],[start+shift+span,Math.min(85.05,north)]];
}
function atlasCameraTarget(row,shape){
  const center=discoveryPosition(row),geometry=validBoundary(row.boundary)||validBoundary(shape)||state.atlasShapes.get(row.id);
  const zoom=({COUNTRY:4.5,STATE:5.5,REGION:6.5,CITY:9,DESTINATION:9,AREA:11}[row.type]||8);
  if(geometry){const points=(geometry.type==="Polygon"?geometry.coordinates:geometry.coordinates.flat()).flat();const bounds=atlasBounds(points,center);
    if(bounds&&bounds[1][0]-bounds[0][0]<180)return {bounds,zoom,points};}
  if(center)return {center,zoom,points:[center]};
  const points=(state.model.inventoryHierarchy||[]).filter(r=>r.id!==row.id&&atlasUnder(r,row)).flatMap(r=>{const p=discoveryPosition(r);return p?[p]:[];});
  const bounds=atlasBounds(points);
  if(bounds){if(bounds[0][0]===bounds[1][0]&&bounds[0][1]===bounds[1][1])return {center:points[0],zoom,points};return {bounds,zoom,points};}
  return null;
}
function fitDiscovery(animate=false,shape=null){
  const country=state.discoveryCountry,padding=panelPadding();
  if(!state.mapReady){
    renderOverview();
    if(state.fallback){
      const target=country?atlasCameraTarget(country,shape):null;
      const points=target?.points||[];
      state.fallback.fit(points.map(([lng,lat])=>({lng,lat,mappable:true})),padding,country?Math.min(95,2**Math.max(1,(target?.zoom||5)-1)):12);
    }
    return;
  }
  const map=state.map;
  if(!country){
    const span=Math.min(el.networkHero.clientWidth-padding.left-padding.right,el.networkHero.clientHeight-padding.top-padding.bottom);
    const zoom=Math.max(1.25,Math.min(2,Math.log2(Math.max(320,span)/194)));
    map.easeTo({center:[12,35],zoom,padding,duration:animate?cameraDuration(650):0});
    return;
  }
  const target=atlasCameraTarget(country,shape);
  if(target?.bounds){fitAtlasBounds(target.bounds,padding,target.zoom,animate?cameraDuration(750):0);return;}
  if(target?.center){map.easeTo({center:target.center,zoom:target.zoom,padding,duration:animate?cameraDuration(650):0});return;}
  document.getElementById("discoveryNote").textContent=at("Map unavailable for this place");
}
async function refreshDiscovery(animate=false){
  const token=++state.discoveryGeneration,country=state.discoveryCountry,rows=discoveryRows();
  if(!state.discovery)return;
  renderOverview();
  if(!state.mapReady){fitDiscovery(animate);return;}
  const map=state.map;clearDiscoveryHover();
  map.getSource("sk-discovery-areas")?.setData(emptyFC());
  map.getSource("sk-discovery-points")?.setData({type:"FeatureCollection",features:rows.flatMap(row=>{if(state.mode==="collection"&&state.model.hotels.some(h=>(h.inventoryId||h.id)===row.id&&h.mappable))return [];const p=discoveryPosition(row);return p?[discoveryFeature(row,{type:"Point",coordinates:p})]:[]})});
  const restore=Boolean(state.pendingView&&Array.isArray(state.pendingView.center)&&Number.isFinite(state.pendingView.zoom));
  const shouldFit=!restore&&(animate||!state.atlasHasFit);const knownShape=country&&(validBoundary(country.boundary)||state.atlasShapes.get(country.id));
  if(restore)restoreCamera();else if(shouldFit){fitDiscovery(animate,knownShape);state.atlasHasFit=true;}
  if(state.mode!=="destinations"&&state.mode!=="explore"){updateMapSources();applyFeatureStates();return;}
  let world=[],admins=[],failed=false;
  try{world=await worldShapes()}catch(_){failed=true}
  if(token!==state.discoveryGeneration||!state.discovery||state.map!==map||!state.mapReady)return;
  if(country){const root=atlasCountry();if(root)try{admins=await adminShapes(root)}catch(_){failed=true};}
  if(token!==state.discoveryGeneration||!state.discovery||state.map!==map||!state.mapReady)return;
  // Never let a late boundary response reposition a newer selection.
  const resolved=country&&(knownShape||(country.type==="COUNTRY"?countryShape(country,world):adminShape(country,admins)));
  if(resolved){state.atlasShapes.set(country.id,resolved);if(shouldFit&&!knownShape)fitDiscovery(animate,resolved);}
  const areas=[],points=[];
  for(const row of rows){
    const geometry=validBoundary(row.boundary)||(country?adminShape(row,admins):countryShape(row,world));
    if(geometry){state.atlasShapes.set(row.id,geometry);areas.push(discoveryFeature(row,geometry));}else{const p=discoveryPosition(row);if(p)points.push(discoveryFeature(row,{type:"Point",coordinates:p}))}
  }
  map.getSource("sk-discovery-areas")?.setData({type:"FeatureCollection",features:areas});
  map.getSource("sk-discovery-points")?.setData({type:"FeatureCollection",features:points});
  renderAtlasRows(rows);
  const note=document.getElementById("discoveryNote");
  if(note&&!note.textContent&&failed&&rows.length)note.textContent=at("Some boundaries are unavailable. All places remain accessible in the list.");
}
function installMapInteractions(){
  const map=state.map;
  const layers=[
    {layer:"sk-hotels",type:"hotel"},
    {layer:"sk-destinations",type:"destination"},
    {layer:"sk-airports",type:"airport"},
    {layer:"sk-routes-hit",type:"route"}
  ];
  map.on("mousemove",event=>{
    if(state.discovery){discoveryPointer(event);return;}
    const hit=mapHit(event.point);
    if(hit?.layer!=="sk-hotel-clusters"&&hit)handleHover(hit.type,{features:[hit.feature],point:event.point});
    else clearHover();
  });
  map.getCanvas().addEventListener("mouseleave",()=>{clearHover();clearDiscoveryHover()});
  map.on("click",event=>{
    if(state.discovery){const hit=discoveryHit(event.point);if(hit){clearDiscoveryHover();openDiscoveryRow(hit.properties.id);return;}const item=mapHit(event.point);if(state.mode==="airlines"&&item?.type==="route")selectObject("route",item.feature.properties.id,{camera:true,history:false});if(state.mode==="collection"&&item?.layer==="sk-hotel-clusters"){const {properties,geometry}=item.feature;map.getSource("sk-hotels").getClusterExpansionZoom(properties.cluster_id).then(zoom=>map.easeTo({center:geometry.coordinates,zoom:Math.min(zoom,11),duration:cameraDuration(650)})).catch(()=>{});}else if(state.mode==="collection"&&item?.type==="hotel"){const h=getObject("hotel",item.feature.properties.id);if(h)openDiscoveryRow(h.inventoryId||h.id);}return;}
    const hit=mapHit(event.point);
    if(!hit)return;
    if(hit.layer!=="sk-hotel-clusters"){handleMapClick(hit.type,{features:[hit.feature]});return;}
    const {properties,geometry}=hit.feature;
    map.getSource("sk-hotels").getClusterExpansionZoom(properties.cluster_id).then(zoom=>{
      map.easeTo({center:geometry.coordinates,zoom:Math.min(zoom,11),duration:cameraDuration(650)});
    }).catch(()=>{});
  });
  function mapHit(point){
    const picks=[{layer:"sk-hotel-clusters"},...layers];
    if(state.mode==="airlines"){
      picks.sort((a,b)=>Number(b.type==="airport")-Number(a.type==="airport"));
    }
    const tolerance=IS_MOBILE()?15:5;
    const features=map.queryRenderedFeatures([[point.x-tolerance,point.y-tolerance],[point.x+tolerance,point.y+tolerance]],{layers:picks.map(p=>p.layer)});
    for(const pick of picks){
      const feature=features.find(f=>f.layer.id===pick.layer);
      if(feature)return {...pick,feature};
    }
    return null;
  }
}
function handleHover(type,event){
  const feature=event.features?.[0];if(!feature)return;
  const id=cleanId(feature.properties?.id||feature.id);if(!id)return;
  if(state.hover.id!==id||state.hover.type!==type){clearHover();state.hover={type,id};setFeatureState(type,id,{hover:true})}
  state.map.getCanvas().style.cursor="pointer";
  showTooltip(type,id,event.point);
}
function clearHover(){
  if(state.hover.id)setFeatureState(state.hover.type,state.hover.id,{hover:false});
  state.hover={type:null,id:null};if(state.map)state.map.getCanvas().style.cursor="";hideTooltip();
}
function handleMapClick(type,event){const feature=event.features?.[0];const id=cleanId(feature?.properties?.id||feature?.id);if(id)selectObject(type,id,{camera:true,history:true})}
function setFeatureState(type,id,value){
  const source={destination:"sk-destinations",hotel:"sk-hotels",airport:"sk-airports",route:"sk-routes"}[type];if(!source||!state.map?.getSource(source))return;
  try{state.map.setFeatureState({source,id},value)}catch{}
}
function showTooltip(type,id,point){
  if(IS_MOBILE())return;
  const obj=getObject(type,id);if(!obj)return;
  el.mapTooltip.querySelector("strong").textContent=obj.name||routeTitle(obj)||obj.iata||"Network";
  el.mapTooltip.querySelector("span").textContent=tooltipSecondary(type,obj);
  el.mapTooltip.style.left=`${point.x}px`;el.mapTooltip.style.top=`${point.y}px`;el.mapTooltip.classList.add("visible");
}
function hideTooltip(){el.mapTooltip.classList.remove("visible")}
function tooltipSecondary(type,obj){
  if(type==="destination")return [obj.country,countsForDestination(obj)].filter(Boolean).join(" · ");
  if(type==="hotel")return [obj.isCollection?"SKANDI "+(obj.tier||"Collection"):"Hotel",obj.area||obj.city].filter(Boolean).join(" · ");
  if(type==="airport")return [obj.iata,obj.city,obj.country].filter(Boolean).join(" · ");
  if(type==="route")return [obj.fromId+" → "+obj.toId,airlineNames(obj.airlineIds).join(", ")].filter(Boolean).join(" · ");
  return "";
}
function countsForDestination(dest){
  const hotelCount=state.model.hotels.filter(h=>h.destinationId===dest.id).length;
  const routeCount=state.model.routes.filter(r=>destinationTouchesRoute(dest,r)).length;
  return [hotelCount?`${hotelCount} ${hotelCount===1?"hotel":"hotels"}`:"",routeCount?`${routeCount} ${routeCount===1?"connection":"connections"}`:""].filter(Boolean).join(" · ");
}

/* =========================================================
   SELECTION / CAMERA / FILTER STATES
   ========================================================= */
function getObject(type,id){
  const list={destination:state.model.destinations,hotel:state.model.hotels,airport:state.model.airports,airline:state.model.airlines,route:state.model.routes}[type]||[];
  const key=cleanId(id).toLowerCase();
  return list.find(x=>cleanId(x.id).toLowerCase()===key)||
    list.find(x=>cleanId(x.iata).toLowerCase()===key||cleanId(x.slug).toLowerCase()===key)||null;
}
function selectObject(type,id,options={}){
  const obj=getObject(type,id);if(!obj)return;
  stopRouteAnimation();
  state.selectionType=type;state.selectionId=obj.id;state.panelOpen=true;
  if(type==="airline"){state.selectedAirlineId=obj.id;state.mode="airlines"}
  else if(state.mode==="airlines"&&type!=="route")state.selectedAirlineId=null;
  if(options.history!==false&&state.selectedRegion&&obj.country&&obj.country!==state.selectedRegion&&obj.region!==state.selectedRegion){
    state.selectedRegion=null;renderRegions();
  }
  renderSelection(obj,type);if(state.mapReady)updateMapSources();applyFeatureStates();applyZoomFilter();syncModeButtons();
  if(options.focus)(IS_MOBILE()?el.mobileSheetContent:el.panelBody).querySelector(".panel-title")?.focus();
  if(options.camera!==false)focusSelection(type,obj);
  if(options.history!==false)writeDeepLink(type,obj);
  analytics(`network_${type==="hotel"?"collection":type}_open`,{id:publicSelectionId(type,obj)});
  if(type==="route")startRouteAnimation(obj);
}
function clearSelection({camera=false,history=true}={}){
  stopRouteAnimation();state.selectionType=null;state.selectionId=null;state.panelOpen=false;state.selectedAirlineId=state.mode==="airlines"?state.selectedAirlineId:null;
  el.detailPanel.classList.remove("open");el.detailPanel.setAttribute("aria-hidden","true");el.detailPanel.inert=true;el.mobileSheet.classList.remove("open");el.mobileSheet.setAttribute("aria-hidden","true");el.mobileSheet.inert=true;
  if(state.mapReady)updateMapSources();applyFeatureStates();applyZoomFilter();if(camera)fitDefaultBounds(true);if(history)clearDeepLink();
}
function applyFeatureStates(){
  renderOverview();
  if(!state.mapReady)return;
  if(state.discovery){for(const layer of ["sk-destinations","sk-destination-halo","sk-destination-labels","sk-hotels","sk-hotel-clusters","sk-hotel-cluster-count","sk-airports","sk-airport-labels","sk-routes-base","sk-routes-hit","sk-route-pulse"])state.map.setLayoutProperty(layer,"visibility",(state.mode==="airlines"&&["sk-routes-base","sk-routes-hit"].includes(layer)||state.mode==="collection"&&["sk-hotels","sk-hotel-clusters","sk-hotel-cluster-count"].includes(layer))?"visible":"none");return;}
  const {destinations,hotels,airports,routes}=state.model;
  const selectedType=state.selectionType,selected=getObject(selectedType,state.selectionId);
  const selectedAirline=state.selectedAirlineId;
  const region=state.selectedRegion;
  const activeDestIds=new Set();const activeAirportIds=new Set();const activeHotelIds=new Set();const activeRouteIds=new Set();

  if(selectedType==="destination"&&selected){activeDestIds.add(selected.id);hotels.filter(h=>h.destinationId===selected.id).forEach(h=>activeHotelIds.add(h.id));airports.filter(a=>a.destinationIds.includes(selected.id)||selected.airportIds.includes(a.iata||a.id)).forEach(a=>activeAirportIds.add(a.id));routes.filter(r=>destinationTouchesRoute(selected,r)).forEach(r=>activeRouteIds.add(r.id))}
  if(selectedType==="hotel"&&selected){activeHotelIds.add(selected.id);if(selected.destinationId)activeDestIds.add(selected.destinationId)}
  if(selectedType==="airport"&&selected){activeAirportIds.add(selected.id);selected.destinationIds.forEach(id=>activeDestIds.add(id));routes.filter(r=>routeTouchesNode(r,selected)).forEach(r=>activeRouteIds.add(r.id))}
  if(selectedType==="route"&&selected){activeRouteIds.add(selected.id);[selected.fromNode,selected.toNode].forEach(node=>{if(!node)return;if(state.model.airports.includes(node))activeAirportIds.add(node.id);else activeDestIds.add(node.id)});const toDest=findDestinationForNode(selected.toNode);if(toDest)activeDestIds.add(toDest.id)}
  if(selectedAirline){routes.filter(r=>routeHasAirline(r,selectedAirline)).forEach(r=>{activeRouteIds.add(r.id);[r.fromNode,r.toNode].forEach(node=>{if(node&&state.model.airports.includes(node))activeAirportIds.add(node.id);const dest=findDestinationForNode(node);if(dest)activeDestIds.add(dest.id)})})}

  destinations.forEach(d=>setFeatureState("destination",d.id,{selected:selectedType==="destination"&&selected?.id===d.id,dimmed:shouldDimDestination(d,activeDestIds,region,selectedAirline)}));
  hotels.forEach(h=>setFeatureState("hotel",h.id,{selected:selectedType==="hotel"&&selected?.id===h.id,dimmed:shouldDimGeneric(h.id,activeHotelIds,region&&h.region!==region,Boolean(selectedType||selectedAirline))}));
  airports.forEach(a=>setFeatureState("airport",a.id,{selected:selectedType==="airport"&&selected?.id===a.id,dimmed:shouldDimGeneric(a.id,activeAirportIds,region&&a.region!==region,Boolean(selectedType||selectedAirline))}));
  routes.forEach(r=>setFeatureState("route",r.id,{selected:selectedType==="route"&&selected?.id===r.id,dimmed:shouldDimRoute(r,activeRouteIds,region,selectedAirline)}));

  const showPlaces=state.mode==="destinations"||state.mode==="explore"||selectedType==="destination";
  const showHotels=state.mode==="collection"||state.mode==="explore"||selectedType==="hotel";
  const showAirports=state.mode==="airlines"||state.mode==="airports"||selectedType==="airport"||selectedType==="route";
  const showRoutes=state.mode==="airlines"||selectedType==="route";
  [
    [showPlaces,["sk-destinations","sk-destination-halo","sk-destination-labels"]],
    [showHotels,["sk-hotels","sk-hotel-clusters","sk-hotel-cluster-count"]],
    [showAirports,["sk-airports","sk-airport-labels"]],
    [showRoutes,["sk-routes-base","sk-routes-hit","sk-route-pulse"]]
  ].forEach(([visible,layers])=>layers.forEach(layer=>state.map.setLayoutProperty(layer,"visibility",visible?"visible":"none")));
}
function shouldDimDestination(d,active,region,airline){if(region&&d.region!==region&&d.country!==region)return true;if((state.selectionType||airline)&&active.size)return !active.has(d.id);return false}
function shouldDimGeneric(id,active,regionMismatch,selectionPresent){if(regionMismatch)return true;if(selectionPresent&&active.size)return !active.has(id);return false}
function shouldDimRoute(r,active,region,airline){if(airline&&!routeHasAirline(r,airline))return true;if(state.selectionType&&active.size&&!active.has(r.id))return true;if(region){const a=findDestinationForNode(r.fromNode),b=findDestinationForNode(r.toNode);if(![a,b].some(d=>d&&(d.region===region||d.country===region)))return true}return false}
function destinationTouchesRoute(dest,route){const ids=new Set([dest.id.toUpperCase(),dest.iata.toUpperCase(),...dest.airportIds.map(v=>v.toUpperCase())]);return ids.has(route.fromId)||ids.has(route.toId)}
function routeTouchesNode(route,node){const ids=[node.id,node.iata,node.icao].map(v=>cleanString(v).toUpperCase());return ids.includes(route.fromId)||ids.includes(route.toId)}
function routeHasAirline(route,airlineId){const airline=getObject("airline",airlineId);const keys=new Set([airlineId,airline?.id,airline?.iata,airline?.icao].map(v=>cleanString(v).toUpperCase()));return route.airlineIds.some(id=>keys.has(id.toUpperCase()))}
function findDestinationForNode(node){if(!node)return null;if(state.model.destinations.includes(node))return node;return state.model.destinations.find(d=>d.airportIds.map(v=>v.toUpperCase()).includes(cleanString(node.iata||node.id).toUpperCase())||cleanString(d.name).toLowerCase()===cleanString(node.city).toLowerCase())||null}
function setMode(mode,track=true){
  if(state.discovery){
    if(!["destinations","collection","experiences","transfers","airports","airlines"].includes(mode))return;
    if(state.panelOpen)clearSelection({history:false});
    state.mode=mode;state.atlasProduct=null;state.atlasVisibleOnly=false;
    const layers=el.modeRail.closest("details");
    if(mode!=="airlines"&&layers.open){
      layers.open=false;
      layers.querySelector("summary").focus({preventScroll:true});
    }
    renderDiscovery();
    applyFeatureStates();
    void refreshDiscovery();
    saveMapView();
    return;
  }
  if(!["explore","destinations","collection","airports","airlines"].includes(mode))return;
  if(mode==="collection"&&!state.model.hotels.length)return;
  if(mode==="airlines"&&!state.model.routes.length)return;
  if(mode==="airports"&&!state.model.airports.length)return;
  if(state.panelOpen)clearSelection({history:true});
  state.mode=mode;
  if(mode!=="collection")state.collectionFilter="";
  state.selectedAirlineId=null;
  renderModes();if(state.mapReady)updateMapSources();
  syncModeButtons();applyFeatureStates();fitDefaultBounds(true);
  if(track){saveMapView();analytics("network_mode_change",{mode});}
}
function syncModeButtons(){
  el.modeRail.querySelectorAll("[data-mode]").forEach(button=>{
    const active=button.dataset.mode===state.mode;
    button.classList.toggle("active",active);button.setAttribute("aria-pressed",String(active));
  });
}
function setRegion(region){
  if(state.panelOpen)clearSelection({history:true});
  state.selectedRegion=region;applyFeatureStates();fitDefaultBounds(true);
  saveMapView();analytics("network_region_change",{region:region||"all"});
}
function focusSelection(type,obj){
  if(!obj)return;
  const duration=cameraDuration(type==="route"?850:630),padding=panelPadding(true);
  if(type==="route"){fitBoundsFor([obj.fromNode,obj.toNode].filter(Boolean),true,{duration,padding});return}
  if(type==="airline"){
    const routes=state.model.routes.filter(r=>routeHasAirline(r,obj.id));
    fitBoundsFor(routes.flatMap(r=>[r.fromNode,r.toNode]).filter(Boolean),true,{duration,padding});return;
  }
  if(!obj.mappable)return;
  if(state.fallback){state.fallback.fit([obj],padding,type==="hotel"?75:22);return}
  if(state.mapReady)state.map.easeTo({center:[obj.lng,obj.lat],zoom:type==="hotel"?9:type==="airport"?7:5.4,duration,padding});
}
function cameraDuration(ms){return REDUCED_MOTION?0:ms}
function panelPadding(selected=false){
  const hero=el.networkHero.getBoundingClientRect(),width=el.networkHero.clientWidth||hero.width||600,height=el.networkHero.clientHeight||hero.height||600;
  const toolbar=el.modeRail.closest(IS_MOBILE()?".map-control-dock":".map-interface")?.getBoundingClientRect(),margin=16;
  const positive=v=>Number.isFinite(v)?Math.max(0,v):0;
  let padding;
  if(IS_MOBILE()&&height<=520&&!selected){
    padding={top:margin,bottom:margin,left:positive(toolbar?.right-hero.left)+margin,right:margin};
  }else if(IS_MOBILE()){
    const sheet=selected?el.mobileSheet.getBoundingClientRect():state.discovery?discoverNode("discoveryDock").getBoundingClientRect():null;
    padding={top:Math.max(margin,positive(toolbar?.bottom-hero.top)+margin+38),bottom:sheet?.height?positive(hero.bottom-sheet.top)+margin:56,left:margin,right:margin};
  }else{
    const panel=selected?el.detailPanel.getBoundingClientRect():null;
    padding={top:margin,bottom:margin,left:Math.max(margin,positive(toolbar?.right-hero.left)+margin),right:panel?.width?positive(hero.right-panel.left)+margin:margin};
  }
  // Keep a usable camera rectangle even with two panels on small viewports.
  for(const [a,b,size] of [["left","right",width],["top","bottom",height]]){const max=Math.max(0,size-Math.min(size*.55,180)),sum=padding[a]+padding[b];if(sum>max&&sum){padding[a]*=max/sum;padding[b]*=max/sum;}}
  return Object.fromEntries(Object.entries(padding).map(([k,v])=>[k,Math.round(v)]));
}
function fitBoundsFor(items,animate=false,options={}){
  const padding=options.padding||panelPadding();
  if(state.fallback){state.fallback.fit(items,padding);return}
  if(!state.mapReady)return;
  const bounds=boundsForFeatures(items);
  if(bounds&&!bounds.isEmpty?.())fitAtlasBounds(bounds,padding,6.3,animate?cameraDuration(options.duration||760):0);
}
function fitDefaultBounds(animate=true){
  if(state.discovery){fitDiscovery(animate);return;}
  const {destinations,hotels,routes,airports}=state.model;
  const items=state.mode==="collection"?hotels.filter(matchesCollection):state.mode==="airports"?airports:state.mode==="airlines"?routes.flatMap(r=>[r.fromNode,r.toNode].filter(Boolean)):destinations;
  const region=state.selectedRegion,scope=items.filter(item=>item.mappable&&(!region||item.region===region||item.country===region));
  if(scope.length||state.fallback)fitBoundsFor(scope,animate);
  else if(state.mapReady)state.map.jumpTo({center:[12,45],zoom:2,padding:panelPadding()});
}

/* =========================================================
   SELECTION PANELS
   ========================================================= */
function renderSelection(obj,type){
  el.panelBody.replaceChildren(buildPanelFragment(obj,type));
  loadImage(el.panelImage,selectionImage(obj,type));
  el.detailPanel.scrollTop=0;
  el.detailPanel.classList.add("open");el.detailPanel.inert=false;el.detailPanel.setAttribute("aria-hidden","false");

  const image=document.createElement("img");image.className="panel-image";image.alt="";image.hidden=true;
  const body=document.createElement("div");body.className="panel-body";body.append(buildPanelFragment(obj,type));
  el.mobileSheetContent.replaceChildren(body,image);
  el.mobileSheetContent.scrollTop=0;
  loadImage(image,selectionImage(obj,type));
  el.mobileSheet.classList.add("open");el.mobileSheet.inert=false;el.mobileSheet.setAttribute("aria-hidden","false");
  setSheetSnap("medium");
  el.selectionLive.textContent=selectionAnnouncement(obj,type);
}
function buildPanelFragment(obj,type){
  const frag=document.createDocumentFragment();
  const context={destination:obj.country,hotel:obj.isCollection?"SKANDI "+(obj.tier||"Collection"):"Hotel",airport:"Airport",airline:"Partner airline",route:"Partner route"}[type];
  if(context){const label=document.createElement("div");label.className="panel-eyebrow";label.textContent=context;frag.append(label)}
  const title=document.createElement("h2");title.className="panel-title";title.tabIndex=-1;title.textContent=panelTitle(type,obj);frag.append(title);
  const metaText=panelMeta(type,obj);
  if(metaText){const meta=document.createElement("div");meta.className="panel-meta";meta.textContent=metaText;frag.append(meta)}
  const actions=document.createElement("div");actions.className="panel-actions";
  panelActions(type,obj).forEach((action,index)=>{
    const button=document.createElement("button");button.type="button";
    button.className="panel-action "+(index===0?"primary":"secondary");
    button.textContent=action.label;button.addEventListener("click",action.onClick);actions.append(button);
  });
  frag.append(actions);
  const raw=type==="route"?findDestinationForNode(obj.toNode)?.summary:obj.summary;
  const copy=cleanString(raw,900).split(/\n/)[0];
  if(copy){
    const text=document.createElement("p");text.className="panel-copy";
    text.textContent=copy.length>220?copy.slice(0,220).replace(/\s+\S*$/,"")+"…":copy;frag.append(text);
  }
  const related=panelRelated(type,obj);
  if(related.length){
    const wrap=document.createElement("div");
    const heading=document.createElement("p");heading.className="related-title";heading.textContent=relatedTitle(type);wrap.append(heading);
    related.slice(0,6).forEach(item=>{
      const button=document.createElement("button");button.type="button";button.className="related-item";
      const name=document.createElement("strong");name.textContent=item.label;
      const detail=document.createElement("span");detail.textContent=item.meta;
      button.append(name,detail);button.addEventListener("click",event=>selectObject(item.type,item.id,{focus:event.detail===0}));wrap.append(button);
    });
    frag.append(wrap);
  }
  const share=document.createElement("button");share.type="button";share.className="panel-share";share.textContent="Share map link";
  share.addEventListener("click",()=>shareMapLink(type,obj));frag.append(share);
  return frag;
}
function panelTitle(type,obj){return type==="route"?routeTitle(obj):obj.name||obj.iata||"Network"}
function panelMeta(type,obj){
  if(type==="destination")return "";
  const details={
    hotel:[obj.city||obj.area,obj.country,obj.starRating?`${obj.starRating} stars`:""],
    airport:[obj.iata,obj.city,obj.country],
    airline:[obj.iata,obj.icao],
    route:type==="route"?airlineNames(obj.airlineIds):[]
  };
  return unique(details[type]||[]).join(" · ");
}
function panelRelated(type,obj){
  if(type==="destination")return [...airportsForDestination(obj).map(a=>({type:"airport",id:a.id,label:`${a.iata} · ${a.city||a.name}`,meta:"Airport"})),...state.model.hotels.filter(h=>h.destinationId===obj.id).map(h=>({type:"hotel",id:h.id,label:h.name,meta:h.isCollection?"Collection":"Hotel"})),...state.model.routes.filter(r=>destinationTouchesRoute(obj,r)).map(r=>({type:"route",id:r.id,label:routeTitle(r),meta:airlineNames(r.airlineIds).slice(0,2).join(", ")||"Connection"}))];
  if(type==="airport")return state.model.routes.filter(r=>routeTouchesNode(r,obj)).map(r=>({type:"route",id:r.id,label:routeTitle(r),meta:airlineNames(r.airlineIds).slice(0,2).join(", ")||"Connection"}));
  if(type==="airline")return state.model.routes.filter(r=>routeHasAirline(r,obj.id)).map(r=>({type:"route",id:r.id,label:routeTitle(r),meta:"Connection"}));
  if(type==="route")return collectionAtRouteDestination(obj).map(h=>({type:"hotel",id:h.id,label:h.name,meta:h.isCollection?"Collection":"Hotel"}));
  return [];
}
function relatedTitle(type){return {destination:"In this destination",airport:"Published connections",airline:"Airline network",route:"Hotels at destination"}[type]||"Related"}
function panelActions(type,obj){
  const actions=[];
  if(type==="destination"){
    if(obj.explorePath)actions.push({label:`Explore ${obj.guideName||obj.name}`,onClick:()=>navigate(obj.explorePath)});
    if(obj.hotelsPath)actions.push({label:"View hotels",onClick:()=>navigate(obj.hotelsPath)});
    if(!obj.explorePath&&!obj.hotelsPath)actions.push({label:"Plan a trip",onClick:()=>bookDestination(obj)});
  }
  if(type==="hotel"){
    actions.push({label:"View hotel",onClick:()=>bookHotel(obj)});
  }
  if(type==="airport"){
    if(obj.pageUrl)actions.push({label:"View airport guide",onClick:()=>navigate(obj.pageUrl,{type:"airport",id:obj.iata})});
    actions.push({label:`Search from ${obj.iata||"airport"}`,onClick:()=>bookFromAirport(obj)});
  }
  if(type==="airline"){
    if(obj.pageUrl)actions.push({label:"View airline guide",onClick:()=>navigate(obj.pageUrl,{type:"airline",id:obj.iata||obj.id})});
    actions.push({label:"Show network",onClick:()=>{state.selectedAirlineId=obj.id;applyFeatureStates();focusSelection("airline",obj)}});
  }
  if(type==="route"){
    const destination=findDestinationForNode(obj.toNode);if(destination?.explorePath)actions.push({label:"Explore destination",onClick:()=>navigate(destination.explorePath)});
    actions.push({label:"Search this route",onClick:()=>bookRoute(obj)});
  }
  return actions;
}
function selectionImage(obj,type){if(type==="route")return findDestinationForNode(obj.toNode)?.heroImage||"";if(type==="airline")return obj.logo||"";return obj.heroImage||obj.image||""}
function loadImage(img,url){
  img.hidden=true;img.removeAttribute("src");
  if(!url||SAVE_DATA)return;
  img.onload=()=>{img.hidden=false};
  img.onerror=()=>{img.hidden=true};
  img.src=url;
}
function selectionAnnouncement(obj,type){if(type==="destination")return `${obj.name} selected. ${countsForDestination(obj)||"Destination details available."}`;if(type==="hotel")return `${obj.name} selected. ${obj.isCollection?"SKANDI Collection stay":"Hotel"}.`;if(type==="airport")return `${obj.iata||obj.name} selected. Airport details available.`;if(type==="airline")return `${obj.name} selected. Partner airline network highlighted.`;if(type==="route")return `${routeTitle(obj)} selected. Journey details available.`;return "Selection updated."}
function routeTitle(route){const from=route.fromNode?.city||route.fromNode?.name||route.fromId;const to=route.toNode?.city||route.toNode?.name||route.toId;return `${from} to ${to}`}
function airlineNames(ids){return unique(ids.map(id=>getObject("airline",id)?.name||getObject("airline",id)?.iata||id))}
function airportsForDestination(dest){return state.model.airports.filter(a=>a.destinationIds.includes(dest.id)||dest.airportIds.map(v=>v.toUpperCase()).includes((a.iata||a.id).toUpperCase())||cleanString(a.city).toLowerCase()===cleanString(dest.name).toLowerCase())}
function collectionAtRouteDestination(route){const d=findDestinationForNode(route.toNode);return d?state.model.hotels.filter(h=>h.destinationId===d.id):[]}

/* =========================================================
   SELECTED ROUTE MOTION
   ========================================================= */
function startRouteAnimation(route){
  if(REDUCED_MOTION||!state.mapReady||!route.mappable)return;
  const geometry=greatCircleGeometry(route.fromNode,route.toNode,160);if(!geometry)return;
  const points=geometry.type==="LineString"?geometry.coordinates:geometry.coordinates.flat();if(points.length<2)return;
  let start=performance.now();
  const tick=now=>{
    if(state.selectionType!=="route"||state.selectionId!==route.id)return;
    const duration=Math.max(4200,Math.min(9000,points.length*42));const t=((now-start)%duration)/duration;const idx=Math.min(points.length-1,Math.floor(t*(points.length-1)));
    state.map.getSource("sk-route-pulse")?.setData({type:"FeatureCollection",features:[{type:"Feature",geometry:{type:"Point",coordinates:points[idx]},properties:{}}]});
    state.routeAnimationFrame=requestAnimationFrame(tick);
  };
  state.routeAnimationFrame=requestAnimationFrame(tick);
}
function stopRouteAnimation(){if(state.routeAnimationFrame)cancelAnimationFrame(state.routeAnimationFrame);state.routeAnimationFrame=0;state.map?.getSource("sk-route-pulse")?.setData(emptyFC())}

/* =========================================================
   SEARCH
   ========================================================= */
function openSearch(browse=false){
  state.searchOpen=true;
  state.searchTrigger=browse?el.browseOpen:el.searchOpen;
  el.searchLayer.classList.add("open");el.searchLayer.inert=false;el.searchLayer.setAttribute("aria-hidden","false");
  setSearchView(browse);
}
function setSearchView(browse){
  state.browseOpen=browse;
  el.switchSearch.setAttribute("aria-pressed",String(!browse));
  el.switchBrowse.setAttribute("aria-pressed",String(browse));
  el.searchInputWrap.hidden=browse;
  el.searchResults.hidden=browse;
  el.directoryGrid.hidden=!browse;
  if(browse){renderDirectory();el.directoryGrid.querySelector("select")?.focus()}
  else{renderSearchResults(el.networkSearch.value);el.networkSearch.focus()}
}
function closeSearch(){
  if(!state.searchOpen)return;
  state.searchOpen=false;
  el.searchLayer.classList.remove("open");el.searchLayer.inert=true;el.searchLayer.setAttribute("aria-hidden","true");
  state.searchTrigger?.focus();
}
function placeType(type){return {atlasProduct:at("Experiences"),country:"Country",state:"State",region:"Region",city:"City",destination:"Destination",area:"Area",hotel:"Hotel",collection:"Collection",airport:"Airport",airline:"Airline",route:"Route"}[type]}
function renderSearchResults(query=""){
  const tokens=slugify(query).split("-").filter(Boolean);
  const hierarchy=state.model.inventoryHierarchy||[];
  const groups=[
    ["destination","Places",state.model.destinations,item=>[item.name,item.country,item.region,item.iata,item.slug]],
    ["collection","Hotels",state.model.hotels,item=>[item.name,item.city,item.country,item.area]],
    ["hotel","Hotels",hierarchy.filter(row=>row.path&&row.type==="HOTEL"&&!state.model.hotels.some(h=>h.detailPath===row.path||h.id===row.id)),item=>[item.name,...(item.parentNames||[])]],
    ["geography","Countries and areas",hierarchy.filter(row=>row.path&&ATLAS_GEO.includes(row.type)),item=>[item.name,...(item.parentNames||[])]],
    ["atlasProduct","Experiences and transfers",state.model.atlasProducts||[],item=>[item.name,...(item.parentNames||[])]],
    ["airport","Airports",state.model.airports,item=>[item.iata,item.icao,item.name,item.city,item.country]],
    ["airline","Airlines",state.model.airlines,item=>[item.iata,item.icao,item.name]],
    ["route","Routes",state.model.routes,item=>[item.fromId,item.toId,routeTitle(item),...item.airlineIds]]
  ];
  el.searchResults.replaceChildren();
  for(const [type,label,list,terms] of groups){
    if(state.discovery&&type==="destination")continue;
    const matched=list.filter(item=>{
      const text=slugify(terms(item).filter(Boolean).join(" "));
      return tokens.every(token=>text.includes(token));
    }).sort((a,b)=>(a.searchPriority??a.priority??51)-(b.searchPriority??b.priority??51)||String(a.name||a.iata||"").localeCompare(String(b.name||b.iata||""))).slice(0,tokens.length?8:4);
    if(!matched.length)continue;
    const group=document.createElement("section");group.className="search-group";
    const heading=document.createElement("h3");heading.className="search-group-label";heading.textContent=label;group.append(heading);
    matched.forEach(item=>group.append(buildSearchResult(type,item)));
    el.searchResults.append(group);
  }
  if(!el.searchResults.children.length){
    const empty=document.createElement("p");empty.className="search-empty";
    empty.textContent=!state.dataReceived?"Loading places…":"No places match this search.";el.searchResults.append(empty);
  }
}
function buildSearchResult(type,item){
  const button=document.createElement("button");button.type="button";button.className="search-result";
  const copy=document.createElement("span");copy.className="result-copy";
  const name=document.createElement("strong");name.textContent=type==="route"?routeTitle(item):item.name||item.iata;
  const sub=document.createElement("span");sub.textContent=searchSecondary(type,item);
  const kind=document.createElement("span");kind.className="result-type";kind.textContent=placeType(type==="geography"?item.type.toLowerCase():type==="collection"&&!item.isCollection?"hotel":type);
  copy.append(name,sub);button.append(copy,kind);
  button.addEventListener("click",()=>{
    closeSearch();
    if(state.discovery&&type==="geography"){openDiscoveryRow(item.id);return;}
    if(type==="atlasProduct"){if(state.discovery)locateProduct(item);else navigate(item.path);return;}
    if(state.discovery&&type==="collection"){const row=atlasRow(item.inventoryId||item.id);if(row)locateProduct(row);else bookHotel(item);return;}
    if(type==="geography"||type==="hotel")navigate(item.path);
    else if(type==="destination"&&item.explorePath)navigate(item.explorePath);
    else selectObject(type==="collection"?"hotel":type,item.id,{focus:true});
  });
  return button;
}
function searchSecondary(type,item){
  const labels={
    destination:[item.country,item.region],collection:[item.city||item.area,item.country],airport:[item.iata,item.city,item.country],
    route:type==="route"?airlineNames(item.airlineIds):[]
  };
  return unique(labels[type]||item.parentNames||[]).join(" · ");
}

function renderDirectory(){
  el.directoryGrid.replaceChildren();
  const hierarchy=state.model.inventoryHierarchy;
  if(!Array.isArray(hierarchy)||!hierarchy.length){
    const message=document.createElement("p");message.textContent=state.dataReceived?"Search to browse the places on this map.":"Loading places…";
    el.directoryGrid.append(message);
    state.model.destinations.slice(0,20).forEach(item=>el.directoryGrid.append(buildSearchResult("destination",item)));
    return;
  }
  const byId=new Map();
  hierarchy.forEach(row=>{byId.set(row.id,row);if(row.publicId)byId.set(row.publicId,row)});
  const types=["COUNTRY","STATE","REGION","CITY","AREA"],rank={COUNTRY:6,STATE:5,REGION:4,DESTINATION:3,CITY:2,AREA:1};
  const selected=state.directorySelection||(state.directorySelection={});
  function ancestors(row){
    const seen=new Set([row.id]),path=[],queue=[row];
    while(queue.length){
      const current=queue.shift();
      const ids=[current.parentId];
      for(const id of ids){
        const parent=byId.get(id);
        if(!parent||seen.has(parent.id)||(rank[parent.type]||0)<=(rank[current.type]||0))continue;
        seen.add(parent.id);path.push(parent);queue.push(parent);
      }
    }
    return path;
  }
  const under=(row,id)=>!id||row.id===id||ancestors(row).some(place=>place.id===id);
  const filters=document.createElement("div");filters.className="directory-filters";
  types.forEach((type,index)=>{
    const label=document.createElement("label"),name=document.createElement("span"),select=document.createElement("select");
    name.textContent=placeType(type.toLowerCase());
    select.setAttribute("aria-label",name.textContent);
    select.append(new Option(["All countries","All states","All regions","All cities","All areas"][index],""));
    const options=hierarchy.filter(row=>row.type===type&&types.slice(0,index).every(t=>under(row,selected[t])))
      .sort((a,b)=>a.name.localeCompare(b.name));
    options.forEach(row=>select.append(new Option(row.name,row.id)));
    select.value=selected[type]||"";select.disabled=!options.length;
    select.addEventListener("change",()=>{
      selected[type]=select.value;types.slice(index+1).forEach(t=>selected[t]="");
      renderDirectory();
      el.directoryGrid.querySelectorAll("select")[index]?.focus();
    });
    label.append(name,select);filters.append(label);
  });
  el.directoryGrid.append(filters);
  const filtered=types.some(type=>selected[type]);
  const choices=hierarchy.filter(row=>filtered?types.every(t=>under(row,selected[t])):row.type==="COUNTRY")
    .sort((a,b)=>(rank[b.type]||0)-(rank[a.type]||0)||a.name.localeCompare(b.name)).slice(0,34);
  if(!choices.length){const empty=document.createElement("p");empty.textContent="No places match these filters.";el.directoryGrid.append(empty)}
  for(const row of choices){
    const button=document.createElement("button");button.type="button";button.className="directory-link";
    const name=document.createElement("strong");name.textContent=row.name;
    const type=document.createElement("span");type.className="result-type";type.textContent=placeType(row.type.toLowerCase());
    button.append(name,type);
    button.addEventListener("click",()=>{
      closeSearch();
      if(state.discovery&&ATLAS_GEO.includes(row.type)&&row.path){openDiscoveryRow(row.id);return;}if(state.discovery&&row.type==="HOTEL"&&row.path){state.mode="collection";state.discoveryCountry=atlasRow(row.parentId)||null;state.atlasProduct=row;renderDiscovery();void refreshDiscovery(true);return;}
      if(row.path){navigate(row.path);return}
      const chain=[row,...ancestors(row)],params=new URLSearchParams();
      types.forEach(level=>{
        const item=chain.find(place=>place.type===level);
        if(item)params.set(level.toLowerCase(),item.slug||slugify(item.name));
      });
      if(row.type==="HOTEL")params.set("hotelId",row.id);
      navigate((row.type==="HOTEL"?paths.hotels:paths.explore)+"?"+params);
    });
    el.directoryGrid.append(button);
  }
}

/* =========================================================
   NAVIGATION / BOOKING / DEEP LINKS
   ========================================================= */
function navigate(url,context={}){
  const safe=safeUrl(url);if(!safe)return;
  saveMapView();
  analytics("network_navigation",context);
  if(!state.siteBridge || window.parent===window || /^https?:\/\//i.test(safe)){
    window.open(new URL(safe,"https://www.skanditravels.com").href,"_top");
    return;
  }
  window.parent.postMessage({source:HTML_SOURCE,type:"SKANDI_MAP_NAVIGATE",url:safe,context},"*");
}
function openAtlasPlan(origin="",destination=""){
  const form=document.getElementById("atlasPlan");state.planTrigger=document.activeElement;form.hidden=false;
  const options=state.model.airports.filter(a=>/^[A-Z]{3}$/.test(a.iata)).map(a=>[a.iata,[a.iata,a.city||a.name].filter(Boolean).join(" · ")]);
  for(const [id,value] of [["planOrigin",origin],["planDestination",destination]]){const select=document.getElementById(id);select.replaceChildren(new Option("—",""),...options.map(([v,l])=>new Option(l,v)));select.value=value||"";}
  atlasLocale();const today=new Date().toISOString().slice(0,10);document.getElementById("planDeparture").min=today;document.getElementById("planReturn").min=today;document.getElementById("planOrigin").focus();
}
function closeAtlasPlan(){document.getElementById("atlasPlan").hidden=true;state.planTrigger?.focus();}
function atlasChildAges(){const list=document.getElementById("planChildAges"),old=[...list.querySelectorAll("input")].map(i=>i.value),count=Math.min(6,Math.max(0,Number(document.getElementById("planChildren").value)||0));list.replaceChildren();for(let i=0;i<count;i++){const label=document.createElement("label"),input=document.createElement("input");label.textContent=at("Child age")+" "+(i+1);input.type="number";input.min="2";input.max="17";input.required=true;input.value=old[i]||"";label.append(input);list.append(label);}}
function atlasBookingStatus(busy,msg){state.planBusy=busy;document.getElementById("atlasPlanSubmit").disabled=busy;document.getElementById("atlasPlanStatus").textContent=at(msg);}
function submitAtlasPlan(event){event.preventDefault();if(state.planBusy)return;const val=id=>document.getElementById(id).value;
  const payload={origin:val("planOrigin"),destination:val("planDestination"),departureDate:val("planDeparture"),returnDate:val("planReturn"),adults:Number(val("planAdults")),childAges:[...document.querySelectorAll("#planChildAges input")].map(i=>Number(i.value)),language:state.language,currency:state.currency};
  if(!state.siteBridge||payload.origin===payload.destination||payload.returnDate<=payload.departureDate||payload.adults+payload.childAges.length>9){atlasBookingStatus(false,"Check the airports, dates and travelers, then try again.");return;}
  atlasBookingStatus(true,"Opening SKANDI Booking…");saveMapView();window.parent.postMessage({source:HTML_SOURCE,type:"SKANDI_MAP_BOOKING_SEARCH",payload},"*");clearTimeout(state.planTimer);state.planTimer=setTimeout(()=>atlasBookingStatus(false,"Check the airports, dates and travelers, then try again."),20000);
}
async function shareAtlasView(){const scope=state.discoveryCountry;if(!scope)return;const q=new URLSearchParams({atlasScope:scope.id,atlasLayer:state.mode});if(state.collectionFilter)q.set("atlasTier",state.collectionFilter);if(state.atlasOrigin)q.set("atlasOrigin",state.atlasOrigin);if(state.atlasAirline)q.set("atlasAirline",state.atlasAirline);const url=new URL(paths.atlas+"?"+q,"https://www.skanditravels.com").href;try{if(navigator.share)await navigator.share({title:scope.name,url});else await navigator.clipboard.writeText(url);el.selectionLive.textContent="Map link ready";}catch(_){document.getElementById("discoveryNote").textContent=url;}}
function bookRoute(route){const d=atlasRouteDirections(route)[0]||route.directionAirlines?.[0];openAtlasPlan(d?.from||route.fromNode?.iata||route.fromId,d?.to||route.toNode?.iata||route.toId);}
function bookDestination(dest){const airport=airportsForDestination(dest)[0];openAtlasPlan(state.atlasOrigin,airport?.iata||dest.iata||"");}
function bookHotel(hotel){
  const query=new URLSearchParams({hotelId:hotel.id});
  if(hotel.slug) query.set("hotel",hotel.slug);
  navigate(hotel.detailPath||paths.hotels+"?"+query.toString(),{kind:"hotel",hotel:hotel.id});
}
function bookFromAirport(airport){openAtlasPlan(airport.iata,"");}
function publicSelectionId(type,obj){
  return type==="route"?`${obj.fromId}-${obj.toId}`:type==="airport"?(obj.iata||obj.id):obj.id;
}
function mapLink(type,obj){
  const query=new URLSearchParams({pin:type+":"+publicSelectionId(type,obj)});
  return paths.atlas+"?"+query.toString();
}
async function shareMapLink(type,obj){
  const url=new URL(mapLink(type,obj),"https://www.skanditravels.com").href;
  try {
    if(navigator.share) await navigator.share({title:panelTitle(type,obj),url});
    else await navigator.clipboard.writeText(url);
    el.selectionLive.textContent="Map link ready";
  } catch(error){
    if(error?.name!=="AbortError") el.selectionLive.textContent="Copy the map link from the address bar.";
  }
}
function writeDeepLink(type,obj){
  const id=publicSelectionId(type,obj);
  if(window.parent===window) history.replaceState({type,id},"",mapLink(type,obj));
  else window.parent.postMessage({source:HTML_SOURCE,type:"SKANDI_MAP_STATE",state:{type,id}},"*");
}
function clearDeepLink(){
  if(window.parent===window) history.replaceState({},"",paths.atlas);
  else window.parent.postMessage({source:HTML_SOURCE,type:"SKANDI_MAP_STATE",state:{}},"*");
}
function applyDeepLink(selection){
  const {type,id}=selection||{};
  if(!["destination","hotel","airport","airline","route"].includes(type)||!id)return;
  const obj=type==="route"?state.model.routes.find(r=>publicSelectionId(type,r)===id||`${r.toId}-${r.fromId}`===id):getObject(type,id);
  if(obj && (state.selectionId!==obj.id || state.selectionType!==type)) selectObject(type,obj.id,{camera:true,history:false});
}

/* =========================================================
   MOBILE SHEET
   ========================================================= */
function setSheetSnap(snap){
  state.mobileSheetState=snap;el.mobileSheet.dataset.snap=snap;
  el.sheetSnap.textContent=snap==="full"?"Show less":"Expand";
  el.sheetSnap.setAttribute("aria-label",snap==="full"?"Collapse details":"Expand details");
}
function cycleSheet(){setSheetSnap(state.mobileSheetState==="full"?"medium":"full")}
function installSheetGestures(){
  const handle=el.sheetSnap.parentElement;
  let start=null;
  handle.addEventListener("pointerdown",event=>{
    if(event.target.closest("button"))return;
    start=event.clientY;handle.setPointerCapture?.(event.pointerId);
  });
  handle.addEventListener("pointerup",event=>{
    if(start!==null&&Math.abs(event.clientY-start)>30)setSheetSnap(event.clientY<start?"full":"medium");
    start=null;
  });
  handle.addEventListener("pointercancel",()=>{start=null});
}

/* =========================================================
   STATUS / ERROR / BRIDGE
   ========================================================= */
function setStatus(message,{tone="info",retry=false}={}){el.mapStatusText.textContent=at(message)||"";el.mapStatus.dataset.tone=tone;el.mapRetry.hidden=!retry;el.mapStatus.hidden=!message}
function showMapFailure(){
  state.mapReady=false;state.mapFailed=true;
  clearTimeout(state.mapStartTimer);
  state.resizeObserver?.disconnect();
  stopRouteAnimation();
  const oldMap=state.map;state.map=null;
  try{oldMap?.remove()}catch{}
  el.networkMap.hidden=true;
  try{state.fallback=createNetworkOverview(el.fallbackMap,el.fallbackPins,
    (type,id,focus)=>state.discovery?openDiscoveryRow(id):selectObject(type,id,{focus}),
    {onCenter:displayMapCenter,onHighlight:focusAtlasItem,palette:()=>journey?.charts?.[state.palette]})}
  catch(error){logger("overview_unavailable",{message:error.message})}
  el.fallbackMap.hidden=!state.fallback;
  el.fallbackCredit.hidden=!state.fallback;
  [el.zoomIn,el.zoomOut,el.resetMap].forEach(button=>{button.disabled=!state.fallback});
  if(state.discovery)renderDiscovery();
  renderOverview();fitDefaultBounds(false);
  if(state.dataReceived){
    setStatus(state.fallback?"":"Map unavailable. Search or browse places to continue.");
    if(state.selectionId)focusSelection(state.selectionType,getObject(state.selectionType,state.selectionId));
  }
}
function requestRefresh(){
  window.parent?.postMessage({source:HTML_SOURCE,type:"SKANDI_MAP_REFRESH",payload:{language:state.language}},"*");
  setStatus("Loading places…");
}
function notifyReady(){try{window.parent?.postMessage({source:HTML_SOURCE,type:"SKANDI_MAP_READY",payload:{language:state.language}},"*")}catch{}}
function applyPayload(payload){
  try{
    if(payload.paths){paths={...paths,...payload.paths};state.siteBridge=true;}
    if(payload.selection)state.linkedSelection=payload.selection;
    const previousSelection={type:state.selectionType,id:state.selectionId};state.model=normalizePayload(payload);state.dataReceived=true;
    state.discovery=Boolean(state.model.inventoryHierarchy?.some(row=>row.type==="COUNTRY"))&&!state.linkedSelection?.id&&(!previousSelection.id||state.discovery);
    if(state.discovery){const remembered=state.discoveryCountry?.id||(!state.restoredView?(payload.sharedScope||payload.mapView?.scopeId||payload.mapView?.countryId):"");state.discoveryCountry=state.model.inventoryHierarchy.find(row=>ATLAS_GEO.includes(row.type)&&row.id===remembered)||null;state.atlasProduct=null;}
    const transferLink=!state.restoredView&&state.discovery&&payload.mapView?.layer==="transfers"&&!payload.sharedScope;
    if(!state.restoredView){state.restoredView=true;const view=payload.mapView;if(view){if(["destinations","collection","experiences","transfers","airports","airlines","explore"].includes(view.layer||view.mode))state.mode=view.layer||view.mode;state.atlasOrigin=view.origin||"";state.atlasAirline=view.airline||"";if(state.model.regions.includes(view.region))state.selectedRegion=view.region;state.collectionFilter=view.collection||"";state.pendingView=view;}if(payload.sharedScope){const shared=payload.sharedView||{};state.mode=["destinations","collection","experiences","transfers","airports","airlines"].includes(shared.layer)?shared.layer:"destinations";state.collectionFilter=shared.collection||"";state.atlasOrigin=shared.origin||"";state.atlasAirline=shared.airline||"";state.pendingView=null;}}
    if(payload.language&&payload.language!==state.language){requestRefresh();return;}
    if(transferLink){
      const offers=(state.model.atlasProducts||[]).filter(row=>row.type==="TRANSFER");
      const match=payload.transferId&&(offers.find(row=>row.id===payload.transferId)||offers.find(row=>row.slug===payload.transferId));
      const nearby=payload.transferAirport&&offers.find(row=>row.airportIata===payload.transferAirport);
      if(match)state.atlasProduct=match;
      if(match||nearby)state.discoveryCountry=atlasRow((match||nearby).parentId)||null;
      if(!offers.length)state.mode="destinations";
    }
    if(state.discovery&&state.mode==="collection"&&!state.model.inventoryHierarchy.some(r=>r.type==="HOTEL"))state.mode="destinations";
    if(state.atlasOrigin&&!state.model.airports.some(a=>a.iata===state.atlasOrigin))state.atlasOrigin="";if(state.atlasAirline&&!state.model.airlines.some(a=>a.id===state.atlasAirline))state.atlasAirline="";
    syncModeButtons();
    updateDiscover();
    renderModel();
    setStatus(state.mapReady||state.fallback?"":state.mapFailed?"Map unavailable. Search or browse places to continue.":"Loading map…");
    if(previousSelection.id&&getObject(previousSelection.type,previousSelection.id))selectObject(previousSelection.type,previousSelection.id,{camera:false,history:false});else if(previousSelection.id)clearSelection({camera:false,history:false});
    else applyDeepLink(state.linkedSelection);
    restoreCamera();
    analytics("network_view",state.model.stats);
  }catch(error){logger("payload_render_failed",{message:error.message});setStatus("We couldn't load the network right now.",{tone:"error",retry:true})}
}
window.loadMapData=applyPayload;

/* Listener-first bridge: attached before READY is ever sent. */
window.addEventListener("message",event=>{
  let data=event.data;if(typeof data==="string"){try{data=JSON.parse(data)}catch{return}}
  if(event.source!==window.parent||!data||typeof data!=="object")return;
  if(data.source&&data.source!==PARENT_SOURCE)return;
  const type=cleanString(data.type).toUpperCase();
  if(type==="SKANDI_MASTER_CONFIG"||type==="CUSTOMER_SETTINGS_STATE"||type==="SKANDI_MASTER_ASSETS"){const p=data.payload||{},settings=type==="SKANDI_MASTER_CONFIG"?p.settings||{}:p;const previous=state.language;if(type==="SKANDI_MASTER_CONFIG"&&p.brand?.assets)state.atlasAssets=p.brand.assets;if(type==="SKANDI_MASTER_ASSETS")state.atlasAssets=p;if(["EN","SV","NO","DA","FI"].includes(settings.language))state.language=settings.language;if(["USD","SEK","NOK","DKK","EUR"].includes(settings.currency))state.currency=settings.currency;if(el.modeRail){atlasLocale();renderDiscovery();if(previous!==state.language)requestRefresh();}return;}
  if(type==="SKANDI_MAP_BOOKING_ERROR"){clearTimeout(state.planTimer);atlasBookingStatus(false,"Check the airports, dates and travelers, then try again.");return;}
  if(type==="SKANDI_MAP_BOOKING_NAVIGATING"){atlasBookingStatus(true,"Opening SKANDI Booking…");return;}
  if(type==="SKANDI_MAP_SELECTION"){
    state.linkedSelection=data.payload;
    if(state.linkedSelection?.id&&state.discovery){state.discovery=false;renderDiscovery();if(state.mapReady)updateMapSources();applyFeatureStates();}
    if(!state.linkedSelection?.id && state.panelOpen)clearSelection({history:false});
    else applyDeepLink(state.linkedSelection);
    return;
  }
  if(type==="SKANDI_MAP_ERROR"){
    logger("parent_error",{message:cleanString(data.message||data.payload?.message)});
    if(state.retryCount<1){state.retryCount++;setTimeout(requestRefresh,900);return}
    setStatus("We couldn't load the network right now.",{tone:"error",retry:true});return;
  }
  const payload=mapDataMessagePayload(data);if(payload)applyPayload(payload);
});

/* =========================================================
   BOOTSTRAP / EVENTS
   ========================================================= */
document.addEventListener("DOMContentLoaded",()=>{
  cacheElements();
  // Keep results visible before the secondary links on phones. Match the tab order.
  const compactLayout=window.matchMedia("(max-width: 820px)");
  const dock=discoverNode("discoveryDock");
  const arrangeResults=()=>{
    const anchor=compactLayout.matches?dock.querySelector(".discovery-actions"):discoverNode("atlasPreview");
    const heading=dock.querySelector(".atlas-results-head");
    if(anchor.nextElementSibling!==heading)anchor.after(heading,discoverNode("discoveryPlaces"));
  };
  arrangeResults();
  compactLayout.addEventListener?.("change",arrangeResults);
  if("ResizeObserver" in window){
    const toolbar=el.modeRail.closest(".map-control-dock");
    state.dockObserver=new ResizeObserver(()=>{
      el.networkHero.style.setProperty("--chart-top",(toolbar.offsetTop+toolbar.offsetHeight)+"px");
      if(!state.dataReceived||state.searchOpen)return;
      const padding=panelPadding(state.panelOpen);
      if(state.mapReady&&!state.map.isMoving?.())state.map.setPadding?.(padding);
      state.fallback?.setPadding?.(padding);
    });
    for(const node of [el.networkHero,toolbar,discoverNode("discoveryDock")])state.dockObserver.observe(node);
  }
  document.getElementById("atlasFold").addEventListener("click",()=>setCompact(!el.networkHero.classList.contains("atlas-compact")));
  document.getElementById("atlasFit").addEventListener("click",fitPublishedRows);
  const layers=el.modeRail.closest("details");
  document.addEventListener("pointerdown",event=>{
    if(layers.open&&!layers.contains(event.target))layers.open=false;
    const key=document.querySelector(".map-key");
    if(key.open&&!key.contains(event.target))key.open=false;
  });

  document.getElementById("atlasTheme").addEventListener("click",()=>{
    state.palette=state.palette==="night"?"day":"night";
    try{sessionStorage.setItem("SKANDI_MAP_PALETTE",state.palette)}catch(_){}
    paintMapTools();
    if(state.mapReady)rethemeBaseMap();
    state.fallback?.redraw?.();
  });
  el.mapCollectionSelect.addEventListener("change",()=>{state.collectionFilter=el.mapCollectionSelect.value;if(state.discovery){state.atlasProduct=null;renderDiscovery();void refreshDiscovery();saveMapView();return;}if(state.panelOpen)clearSelection({history:true});if(state.mapReady)updateMapSources();applyFeatureStates();fitDefaultBounds(true);saveMapView();});
  el.modeRail.addEventListener("click",event=>{const button=event.target.closest("[data-mode]");if(button)setMode(button.dataset.mode)});
  el.searchOpen.addEventListener("click",()=>openSearch());
  document.getElementById("discoveryBack")?.addEventListener("click",()=>openAtlasScope(atlasRow(state.discoveryCountry?.parentId)||null));
  document.getElementById("atlasOrigin").addEventListener("change",event=>{state.atlasOrigin=event.target.value;state.atlasProduct=null;renderDiscovery();void refreshDiscovery();saveMapView();});
  document.getElementById("atlasAirline").addEventListener("change",event=>{state.atlasAirline=event.target.value;renderDiscovery();void refreshDiscovery();saveMapView();});
  document.getElementById("atlasShare").addEventListener("click",shareAtlasView);
  document.getElementById("atlasVisible").addEventListener("click",()=>{state.atlasVisibleOnly=!state.atlasVisibleOnly;renderDiscovery();});
  document.getElementById("atlasPlanClose").addEventListener("click",closeAtlasPlan);document.getElementById("atlasPlanForm").addEventListener("submit",submitAtlasPlan);document.getElementById("planChildren").addEventListener("input",atlasChildAges);document.getElementById("planDeparture").addEventListener("change",event=>{document.getElementById("planReturn").min=event.target.value;});
  document.getElementById("atlasPlanForm").addEventListener("keydown",event=>{if(event.key!=="Tab")return;const list=[...event.currentTarget.querySelectorAll("button,input,select")].filter(x=>!x.disabled);if(event.shiftKey&&document.activeElement===list[0]){event.preventDefault();list.at(-1)?.focus();}else if(!event.shiftKey&&document.activeElement===list.at(-1)){event.preventDefault();list[0]?.focus();}});
  el.browseOpen.addEventListener("click",()=>openSearch(true));
  el.switchSearch.addEventListener("click",()=>setSearchView(false));
  el.switchBrowse.addEventListener("click",()=>setSearchView(true));
  el.searchClose.addEventListener("click",closeSearch);
  el.searchLayer.addEventListener("click",event=>{if(event.target===el.searchLayer)closeSearch()});
  el.searchLayer.addEventListener("keydown",event=>{
    if(event.key!=="Tab")return;
    const controls=[...el.searchLayer.querySelectorAll("button,input,select")].filter(control=>!control.disabled&&!control.closest("[hidden]"));
    const first=controls[0],last=controls.at(-1);
    if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus()}
    else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus()}
  });
  el.networkSearch.addEventListener("input",event=>renderSearchResults(event.target.value));
  el.networkSearch.addEventListener("keydown",event=>{
    if(event.key==="ArrowDown"){event.preventDefault();el.searchResults.querySelector(".search-result")?.focus()}
  });
  el.searchResults.addEventListener("keydown",event=>{
    const buttons=[...el.searchResults.querySelectorAll(".search-result")],index=buttons.indexOf(document.activeElement);
    if(event.key==="ArrowDown"){event.preventDefault();buttons[Math.min(buttons.length-1,index+1)]?.focus()}
    if(event.key==="ArrowUp"){event.preventDefault();(buttons[index-1]||el.networkSearch).focus()}
  });
  const closePanel=()=>{clearSelection({history:true});el.searchOpen.focus()};
  el.panelClose.addEventListener("click",closePanel);
  el.mobileSheetClose.addEventListener("click",closePanel);
  el.sheetSnap.addEventListener("click",cycleSheet);installSheetGestures();
  el.zoomIn.addEventListener("click",()=>{
    if(state.fallback)state.fallback.zoom(1.5);
    else state.map?.zoomIn({duration:cameraDuration(220)});
  });
  el.zoomOut.addEventListener("click",()=>{
    if(state.fallback)state.fallback.zoom(1/1.5);
    else state.map?.zoomOut({duration:cameraDuration(220)});
  });
  el.resetMap.addEventListener("click",()=>{
    if(state.model.inventoryHierarchy?.some(row=>row.type==="COUNTRY")){state.discovery=true;state.discoveryCountry=null;state.atlasProduct=null;state.atlasVisibleOnly=false;state.atlasOrigin="";state.atlasAirline="";state.pendingView=null;state.mode="destinations";state.selectedRegion=null;state.selectedAirlineId=null;state.collectionFilter="";clearSelection();renderDiscovery();applyFeatureStates();void refreshDiscovery(true);saveMapView();return;}
    state.selectedRegion=null;state.selectedAirlineId=null;state.collectionFilter="";state.mode="destinations";renderModes();
    clearSelection();syncModeButtons();renderRegions();fitDefaultBounds(true);
  });
  el.mapRetry.addEventListener("click",requestRefresh);
  document.addEventListener("keydown",event=>{
    if(event.key!=="Escape")return;
    if(!document.getElementById("atlasPlan").hidden)closeAtlasPlan();
    else if(state.searchOpen)closeSearch();
    else if(layers.open){layers.open=false;layers.querySelector("summary").focus();}
    else if(state.panelOpen)closePanel();
    else if(state.atlasProduct)discoverNode("atlasPreview").querySelector(".atlas-dismiss")?.click();
  });

  setStatus("Loading places…");
  initMap();
  notifyReady();atlasLocale();window.parent.postMessage({source:HTML_SOURCE,type:"MASTER_CONFIG_REQUEST"},"*");
  setTimeout(()=>{if(!state.dataReceived&&state.retryCount<1){state.retryCount++;requestRefresh()}},4500);
  setTimeout(()=>{if(!state.dataReceived)setStatus("Places couldn’t load. Try again.",{tone:"error",retry:true})},16000);
});
window.addEventListener("pagehide",event=>{
  saveMapView();
  if(event.persisted)return;
  clearTimeout(state.mapStartTimer);
  stopRouteAnimation();state.dockObserver?.disconnect();state.resizeObserver?.disconnect();state.fallback?.destroy();
  try{state.map?.remove()}catch{}
});
