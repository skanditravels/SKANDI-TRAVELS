import { callPublicContentRpc, getPublicSkandiCollectionCore } from "backend/SKANDI_CORE/publicContent";
import { getDestinationFlowCatalogCore } from "backend/SKANDI_CORE/destinationFlow";
import { SITE_MAP } from "public/siteMap";
import { createDestinationContent } from "public/destinationContent";


export async function getPublicNetworkMapDataCore(input={}) {
  const language=["EN","SV","NO","DA","FI"].includes(input?.language)?input.language:"EN";
  const [payload, hierarchyResult] = await Promise.all([callPublicContentRpc("get_public_network_map_payload"),getDestinationFlowCatalogCore()]);


  if (!payload || typeof payload !== "object") {
    throw new Error("NETWORK_PAYLOAD_INVALID");
  }


  const inventory = hierarchyResult?.ok ? hierarchyResult.records : [];
  const content = createDestinationContent(() => inventory,()=>({}),["EN","SV","NO","DA","FI"]);
  let collection=null;
  try{collection=await getPublicSkandiCollectionCore({language,collectionPage:true});}catch(_){/* map stays usable without Collection classification */}
  const tiers=new Map((collection?.ok?collection.items:[]).map(item=>[item.id,item.tier]));
  const publishedLocations = inventory.filter(r => ["COUNTRY", "STATE", "REGION", "DESTINATION", "CITY", "AREA", "HOTEL"].includes(r.entityType));
  const keyOf = value => String(value || "").trim().normalize("NFD").replace(/[\u0300-\u036f]/g,"").toUpperCase();
  const countryFor = item => content.byTypeSlug("COUNTRY", item.country) || content.byTypeSlug("COUNTRY",item.countryCode);
  const ranked = (items, type) => (Array.isArray(items) ? items : []).map(item => {
    const keys = [item.id, item.publicId, item.code, item.slug, item.iata].map(keyOf).filter(Boolean);
    const country = type==="DESTINATION"?countryFor(item):null;
    const candidates = inventory.filter(row=>(row.entityType===type||(type==="DESTINATION"&&row.entityType==="CITY"))&&(!country||content.isUnder(row,country)));
    const exact = candidates.filter(row=>[row.id,row.publicId,row.code,row.slug].map(keyOf).some(key=>keys.includes(key)));
    const byName = type==="DESTINATION"&&country&&item.name
      ? candidates.filter(row=>keyOf(row.name)===keyOf(item.name)):[];
    const match = exact.length===1?exact[0]:byName.length===1?byName[0]:null;
    const rankedItem = {...item, searchPriority: match?.sortPriority ?? 51};
    if(type==="HOTEL"&&match){rankedItem.detailPath=content.geographyPath(match);rankedItem.inventoryId=match.id;rankedItem.collectionStatus=Boolean(match.catalogTier);rankedItem.collectionTier=match.catalogTier||"";}
    if(type==="DESTINATION") {
      const place=match||country;
      rankedItem.guideName=place?.name||"";
      rankedItem.inventoryId=match?.id||"";
      rankedItem.geoType=match?.entityType||"DESTINATION";
      rankedItem.explorePath=place?content.geographyPath(place):"";
      rankedItem.hotelsPath=match&&content.hotelsForScope(match).length?content.geographyPath(match,"hotels"):"";
      rankedItem.placeSummary=match?content.summaryOf(match):"";
    }
    return rankedItem;
  }).sort((a,b) => a.searchPriority-b.searchPriority || String(a.name || a.title || a.iata || '').localeCompare(String(b.name || b.title || b.iata || '')));
  const destinations=ranked(payload.destinations,"DESTINATION"), hotels=ranked(payload.hotels,"HOTEL");
  const networkDestinations=destinations.slice(),networkHotels=hotels.slice();
  const knownPlaces=new Set(destinations.map(item=>item.inventoryId).filter(Boolean));
  const knownHotels=new Set(hotels.map(item=>item.inventoryId).filter(Boolean));
  const position=r=>{const d=r.details||{},lat=d.latitude,lng=d.longitude;return lat!=null&&lng!=null&&lat!==""&&lng!==""&&Number.isFinite(Number(lat))&&Number.isFinite(Number(lng))&&Math.abs(Number(lat))<=85.05&&Math.abs(Number(lng))<=180&&(Number(lat)||Number(lng))?{latitude:Number(lat),longitude:Number(lng)}:null;};
  for(const row of publishedLocations){
    const coords=position(row);if(!coords)continue;
    const country=content.countryOf(row),region=content.regionOf(row),city=content.destinationOf(row);
    if(row.entityType==="HOTEL"){
      if(knownHotels.has(row.id))continue;
      const h=content.previewHotel(row);
      hotels.push({id:row.id,name:row.name,slug:row.slug,...coords,city:city?.name||"",country:country?.name||"",region:region?.name||country?.name||"",destinationId:city?.id||"",area:content.areaOf(row)?.name||"",image:h.image,summary:h.summary,starRating:h.classification,collectionStatus:Boolean(h.collectionTier),collectionTier:h.collectionTier,detailPath:h.path,inventoryId:row.id,searchPriority:row.sortPriority});
    }else{
      if(knownPlaces.has(row.id))continue;
      destinations.push({id:row.id,name:row.name,slug:row.slug,...coords,country:country?.name||"",region:region?.name||country?.name||"",geoType:row.entityType,inventoryId:row.id,guideName:row.name,explorePath:content.geographyPath(row),hotelsPath:content.hotelsForScope(row).length?content.geographyPath(row,"hotels"):"",placeSummary:content.summaryOf(row),heroImage:content.cardImageOf(row),searchPriority:row.sortPriority});
    }
  }
  const productTypes=["GUIDED_TOUR","ACTIVITY","PARTNER_TICKET","TRANSFER"];
  const publicProducts=inventory.filter(r=>productTypes.includes(r.entityType)).map(r=>({
    id:r.id,type:r.entityType,name:r.name,slug:r.slug||"",parentId:content.ancestors(r)[0]?.id||"",
    position:position(r),summary:content.summaryOf(r,language),image:content.cardImageOf(r),
    tier:tiers.get(r.id)||"",parentNames:content.breadcrumbsFor(r).filter(c=>c.name!==r.name).map(c=>c.name),
    path:r.entityType==="TRANSFER"?SITE_MAP.destinations+"?atlasLayer=transfers&transfer="+encodeURIComponent(r.id):"/tours-activities?activity="+encodeURIComponent(r.id),
    airportIata:content.airportFor(r)?.details?.iata||content.airportFor(r)?.code||""
  }));
  return {
    type: "SKANDI_MAP_DATA",
    source: "SKANDI_WIX_PARENT",
    generatedAt: payload.generatedAt || new Date().toISOString(),
    atlasVersion:2,language,collectionAvailable:collection?.ok===true,atlasProducts:publicProducts,
    destinations:networkDestinations,
    atlasDestinations:destinations,
    inventoryHierarchy: hierarchyResult?.ok ? publishedLocations.map(r=>({
      id:r.id,publicId:r.publicId,type:r.entityType,code:r.code,name:r.name,slug:r.slug,searchPriority:r.sortPriority,
      parentId:content.ancestors(r)[0]?.id||"",
      position:position(r),
      ...(r.entityType==="COUNTRY" ? {months:content.climate(r).filter(item=>item.temperature!==null||item.rain!==null)
        .map(({month,temperature,rain})=>({month,temperature,rain})).slice(0,12)} : {}),
      tier:tiers.get(r.id)||"",summary:content.summaryOf(r,language),image:content.cardImageOf(r),
      airportIata:content.airportFor(r)?.details?.iata||content.airportFor(r)?.code||"",
      hotelsPath:r.entityType!=="HOTEL"&&content.hotelsForScope(r).length?content.geographyPath(r,"hotels"):"",
      iso2:r.entityType==="COUNTRY"?String(r.details?.countryCode||r.code||"").toUpperCase():"",
      iso3:r.entityType==="COUNTRY"?String(r.details?.iso3||r.details?.countryCode3||"").toUpperCase():"",
      boundary:r.details?.mapBoundary?.type==="Polygon"||r.details?.mapBoundary?.type==="MultiPolygon"?r.details.mapBoundary:null,
      details:{countryId:r.details?.countryId||r.details?.countryEntityId,stateId:r.details?.stateId,regionId:r.details?.regionId||r.details?.regionEntityId,
        destinationId:r.details?.destinationId||r.details?.destinationEntityId,cityId:r.details?.cityId,areaId:r.details?.areaId||r.details?.areaEntityId},
      relations:(r.relations||[]).filter(x=>["COUNTRY","STATE","REGION","DESTINATION","CITY","AREA","PARENT"].includes(x.relationType))
        .map(x=>({type:x.relationType,id:x.targetEntityId})),
      path:content.geographyPath(r),
      parentNames:content.breadcrumbsFor(r).filter(crumb=>crumb.name!==r.name).map(crumb=>crumb.name)
    })) : null,
    routes: Array.isArray(payload.routes) ? payload.routes : [],
    hotels:networkHotels,
    atlasHotels:hotels.map(h=>({...h,collectionStatus:Boolean(tiers.get(h.inventoryId)),collectionTier:tiers.get(h.inventoryId)||""})),
    airports: ranked(payload.airports,"AIRPORT"),
    airlines: ranked(payload.airlines,"AIRLINE"),
    stats: payload.stats || { destinations: 0, routes: 0, hotels: 0 },
    publicNote: payload.publicNote || "Only published, customer-visible network records are shown."
  };
}
