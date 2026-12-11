// /src/backend/SKANDI_CORE/destinationFlow.js
// SKANDI Backend Base 1.0 — B-009 Destination Flow public-content core.
//
// Canonical responsibilities:
// - Read the published/public Inventory projection used by the customer Destination Flow.
// - Return only the public-safe DTO contract already consumed by the V9.2 page controller.
// - Reuse the canonical SKANDI Supabase transport.
// 
// This file must NOT own booking/cart/payment logic, Wix page routing, HTML state,
// Duffel transport, Inventory authoring, or a second Supabase client.

import { inventoryCatalogTier } from "backend/SKANDI_CORE/inventoryRanking";
import { restRequest } from "backend/SKANDI_CORE/supabaseServer";
import { getPublicSkandiTransferCoverageCore } from "backend/SKANDI_CORE/publicContentInventoryProjection";

const PUBLIC_VIEW = "inventory_public_entities_v";
const MAX_ROWS = 5000;
const CACHE_TTL_MS = 60_000;
const PROTOCOL_VERSION = "BACKEND-BASE-1.0-B009";
const MEDIA_ID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const MEDIA_BATCH_SIZE = 75;

let cache = null;
let cacheExpiresAt = 0;
let inFlight = null;

function clean(value, max = 5000) {
  return String(value ?? "").trim().slice(0, max);
}

function objectValue(value) {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value
    : {};
}

function arrayValue(value) {
  return Array.isArray(value) ? value : [];
}

function publicRecord(row = {}) {
  return {
    id: clean(row.id, 120),
    publicId: clean(row.public_id, 160),
    entityType: clean(row.entity_type, 60).toUpperCase(),
    code: clean(row.code, 80),
    name: clean(row.name, 500),
    slug: clean(row.slug, 240),
    featured: row.featured === true,
    homepageFeatured: row.homepage_featured === true,
    sortPriority: Number(row.sort_priority || 0),
    parentEntityId: clean(row.parent_entity_id, 120),
    details: objectValue(row.details),
    commercial: objectValue(row.commercial),
    seo: objectValue(row.seo),
    localized: arrayValue(row.localized),
    media: arrayValue(row.media),
    relations: arrayValue(row.relations),
    updatedAt: row.updated_at || null
  };
}

function countsFor(records = []) {
  return records.reduce((acc, record) => {
    const type = clean(record?.entityType, 60).toUpperCase() || "UNKNOWN";
    acc[type] = (acc[type] || 0) + 1;
    return acc;
  }, {});
}

async function addHotelRoomLinks(records) {
  // The public view omits media payloads. Only look up images already in that view.
  const publishedMedia = new Map();
  for (const record of records) {
    if (record.entityType !== "HOTEL" || !arrayValue(record.details.rooms).length) continue;
    for (const image of record.media) {
      if (!MEDIA_ID.test(image?.id || "")) continue;
      publishedMedia.set(image.id, { entityId: record.id, image });
    }
  }

  const ids = [...publishedMedia.keys()];
  for (let start = 0; start < ids.length; start += MEDIA_BATCH_SIZE) {
    const batch = ids.slice(start, start + MEDIA_BATCH_SIZE);
    const links = await restRequest({
      table: "inventory_media_assets",
      query: {
        select: "id,entity_id,room_link:payload->>roomLink,legacy_room_link:payload->>room_link",
        id: `in.(${batch.join(",")})`,
        active: "eq.true",
        media_type: "eq.IMAGE"
      }
    });
    for (const row of arrayValue(links)) {
      const published = publishedMedia.get(row.id);
      const roomLink = clean(row.room_link, 160) || clean(row.legacy_room_link, 160);
      if (roomLink && published?.entityId === row.entity_id) published.image.roomLink = roomLink;
    }
  }
}

export async function applyPublishedHotelTiers(records) {
  const hotels = records.filter(record => record.entityType === "HOTEL");
  // The public master view deliberately clears merchandising columns.
  // Look up the catalog owner only for already-published hotels.
  const byId = new Map();
  for (const hotel of hotels) {
    hotel.catalogTier = "";
    hotel.details = { ...hotel.details, skandiTier: "", collection: "" };
    if (MEDIA_ID.test(hotel.id)) byId.set(hotel.id, hotel);
  }
  const ids = [...byId.keys()];
  const today = new Date().toISOString().slice(0,10);
  for (let start = 0; start < ids.length; start += MEDIA_BATCH_SIZE) {
    const batch = ids.slice(start,start+MEDIA_BATCH_SIZE);
    const rows = await restRequest({table:"inventory_catalog_entries",query:{
      select:"id,target_entity_id,catalog_type,partner_tier,active,valid_from,valid_to",
      target_entity_id:`in.(${batch.join(",")})`,catalog_type:"eq.SKANDI_COLLECTION",active:"eq.true",order:"id.asc",limit:String(MEDIA_BATCH_SIZE)
    }});
    if (!Array.isArray(rows)) throw new Error("Published hotel catalog classification could not be read.");
    for (const row of rows) {
      const hotel=byId.get(row.target_entity_id);
      if(!hotel||row.active!==true||row.catalog_type!=="SKANDI_COLLECTION"||(row.valid_from&&row.valid_from>today)||(row.valid_to&&row.valid_to<today))continue;
      hotel.catalogTier=inventoryCatalogTier(row);
      hotel.details={...hotel.details,skandiTier:hotel.catalogTier,collection:hotel.catalogTier};
    }
  }
}

async function readCatalogFromSource() {
  const rows = await restRequest({
    table: PUBLIC_VIEW,
    query: {
      select: [
        "id",
        "public_id",
        "entity_type",
        "code",
        "name",
        "slug",
        "featured",
        "homepage_featured",
        "sort_priority",
        "parent_entity_id",
        "details",
        "commercial",
        "seo",
        "localized",
        "media",
        "relations",
        "updated_at"
      ].join(","),
      order: "sort_priority.asc,name.asc",
      limit: MAX_ROWS
    }
  });

  if (!Array.isArray(rows)) {
    const error = new Error("DESTINATION_PUBLIC_VIEW_NOT_ARRAY");
    error.code = "DESTINATION_PUBLIC_VIEW_NOT_ARRAY";
    throw error;
  }

  const records = rows.map(publicRecord);
  try {
    await applyPublishedHotelTiers(records);
  } catch (error) {
    console.error("[SKANDI Destination Flow] Catalog tiers unavailable.", error?.code || "LOOKUP_FAILED");
  }
  try {
    await addHotelRoomLinks(records);
  } catch (error) {
    console.error("[SKANDI Destination Flow] Hotel room image links unavailable.", error?.code || "LOOKUP_FAILED");
  }
  // Use the same published transfer eligibility as Travel Info. The cached
  // catalog is language-neutral; the page resolves titles from localized rows.
  if (records.some(record=>record.entityType==="HOTEL") && records.some(record=>record.entityType==="TRANSFER")) {
    const airports=rows.filter(row=>row.entity_type==="AIRPORT").map(row=>({ID:row.id,iata:row.code}));
    const coverage=await getPublicSkandiTransferCoverageCore(rows,airports);
    for (const record of records) if(record.entityType==="HOTEL"){
      record.skandiTransferDiscoveryAvailable=coverage.available;
      record.skandiTransfers=(coverage.byHotel.get(record.id)||[]).map(({id,airport,meetingPoint})=>({id,airport,meetingPoint}));
    }
  }
  return records;
}

async function loadCatalog({ force = false } = {}) {
  const now = Date.now();

  if (!force && cache && now < cacheExpiresAt) {
    return cache;
  }

  if (!inFlight) {
    inFlight = readCatalogFromSource()
      .then((records) => {
        cache = records;
        cacheExpiresAt = Date.now() + CACHE_TTL_MS;
        return records;
      })
      .finally(() => {
        inFlight = null;
      });
  }

  return inFlight;
}

function publicError(error) {
  const raw = clean(error?.code || error?.message || "", 160).toUpperCase();

  if (raw.includes("SUPABASE_OBJECT_NOT_ALLOWED")) {
    return "DESTINATION_SOURCE_NOT_REGISTERED";
  }
  if (raw.includes("SUPABASE_HTTP_")) {
    return raw;
  }
  if (raw.includes("DESTINATION_PUBLIC_VIEW_")) {
    return raw;
  }

  return "DESTINATION_BACKEND_REQUEST_FAILED";
}

export async function getDestinationFlowCatalogCore(input = {}) {
  try {
    const records = await loadCatalog({ force: input?.force === true });

    return {
      ok: true,
      source: "SUPABASE_PUBLIC_INVENTORY",
      protocolVersion: PROTOCOL_VERSION,
      records,
      counts: countsFor(records),
      generatedAt: new Date().toISOString()
    };
  } catch (error) {
    console.error(
      "[SKANDI Destination Flow] Public catalog load failed.",
      error?.code || error?.message || error
    );

    return {
      ok: false,
      source: "SUPABASE_PUBLIC_INVENTORY",
      protocolVersion: PROTOCOL_VERSION,
      code: publicError(error),
      publicMessage: "Destination information is temporarily unavailable.",
      records: [],
      counts: {},
      generatedAt: new Date().toISOString()
    };
  }
}
