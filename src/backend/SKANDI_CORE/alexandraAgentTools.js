// Read-only adapters. The model sees a small public projection, never provider payloads.
import { createDestinationContent } from "public/destinationContent";
import { getDestinationFlowCatalogCore } from "backend/SKANDI_CORE/destinationFlow";
import { searchFlightStatusCore } from "backend/SKANDI_CORE/flightStatus";
import { alexandraTravelInfoQuery } from "backend/SKANDI_CORE/alexandraTravelInfo";

const languages = ["EN", "SV", "NO", "DA", "FI"];
const text = (value, limit = 180) => typeof value === "string"
  ? value.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, limit) : "";
const fold = value => text(value, 900).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const places = new Set(["COUNTRY", "STATE", "REGION", "DESTINATION", "CITY", "AREA"]);
const query = { type: "string", description: "One place, property, carrier, airport or topic. No personal data." };

function tool(name, description, properties) {
  return { type: "function", name, description, strict: true, parameters: {
    type: "object", properties, required: Object.keys(properties), additionalProperties: false
  } };
}

export const ALEXANDRA_TOOLS = [
  tool("search_travel_info", "Published SKANDI airline, airport, baggage, transfer, activity and help information. Use a specific name or code and topic.", { query }),
  tool("find_places", "Find published destinations or hotels by name or area. For a comparison look up each property separately. No rates or bookability.", {
    query, kind: { type: "string", enum: ["destination", "hotel"] }
  }),
  tool("check_flight_status", "Closest reported flight only. Use a flight number supplied by the traveler. No booking lookup, no arbitrary date search.", {
    flightNumber: { type: "string" }
  })
];

async function catalog(query, kind, language) {
  const result = await getDestinationFlowCatalogCore();
  if (!result?.ok || !Array.isArray(result.records)) throw new Error("CATALOG_UNAVAILABLE");
  const view = createDestinationContent(() => result.records, undefined, languages);
  const needle = fold(query);
  const terms = needle.split(/\s+/).filter(Boolean);
  const hotel = kind === "hotel";
  const ranked = [];
  for (const item of result.records) {
    if (hotel ? item.entityType !== "HOTEL" : !places.has(item.entityType)) continue;
    const name = text(item.name);
    if (!name) continue;
    const localized = view.localized(item, language);
    const title = text(localized.title || localized.pageTitle);
    const heading = fold([name, title].join(" "));
    const details = item.details || {};
    const parents = view.ancestors(item).filter(row => places.has(row.entityType));
    const location = parents.map(p => text(p.name, 80)).filter(Boolean).slice(0, 6);
    const scope = fold([heading, ...location, text(details.city), text(details.country)].join(" "));
    if (!terms.length || !terms.every(word => scope.includes(word))) continue;
    const score = fold(name) === needle || fold(title) === needle ? 3 : heading.includes(needle) ? 2 : 1;
    const fields = { title: name, type: item.entityType, location, summary: text(view.summaryOf(item,language), 450) };
    if (hotel) {
      const stars = Number(details.officialStarRating);
      if (stars >= 1 && stars <= 5) fields.officialStars = stars;
      if (["SELECT", "SIGNATURE", "EXCELSIOR"].includes(item.catalogTier)) fields.collection = item.catalogTier;
      fields.facilities = (Array.isArray(details.facilities) ? details.facilities : [])
        .map(value => text(value, 60)).filter(Boolean).slice(0, 8);
      fields.checkIn = text(details.checkinTime, 40);
      fields.checkOut = text(details.checkoutTime, 40);
    } else fields.season = text(details.highSeason || details.popularSeason);
    ranked.push({ score, fields });
  }
  return ranked.sort((a,b) => b.score - a.score).slice(0, 5).map(row => row.fields);
}

function leg(value) {
  return {
    airport: text(value?.iata || value?.airport, 4), terminal: text(value?.terminal, 24),
    gate: text(value?.gate, 24), scheduled: text(value?.scheduled, 40),
    estimated: text(value?.estimated, 40), actual: text(value?.actual, 40),
    scheduledDateLocal: text(value?.scheduledDateLocal, 10), scheduledLocal: text(value?.scheduledLocal, 5)
  };
}

async function status(flightNumber) {
  const result = await searchFlightStatusCore({ mode: "flight", flightNumber });
  if (!result?.ok || !Array.isArray(result.items) || !Number.isFinite(Date.parse(result.meta?.searchedAt))) {
    throw new Error("STATUS_UNAVAILABLE");
  }
  return result.items.filter(item => [item.flightIata, item.flightIcao].some(value =>
    text(value).replace(/\s/g, "").toUpperCase() === flightNumber)).slice(0, 3).map(item => ({
      title: flightNumber, status: text(item.status, 60), departure: leg(item.departure), arrival: leg(item.arrival),
      checkedAt: text(result.meta?.searchedAt, 32), partial: Boolean(result.meta?.partial)
    }));
}

// Validate even strict function calls. No arbitrary target, URL or database is accepted.
export async function readAlexandraTool(name, args, language, travelerText) {
  const spec = ALEXANDRA_TOOLS.find(tool => tool.name === name);
  if (!spec || !args || typeof args !== "object" || Array.isArray(args) ||
    Object.keys(args).length !== spec.parameters.required.length ||
    !spec.parameters.required.every(key => Object.hasOwn(args,key) && typeof args[key] === "string")) {
    throw new Error("TOOL_INVALID");
  }
  if (name === "check_flight_status") {
    const code = args.flightNumber.toUpperCase().replace(/\s/g, "");
    if (!/^(?:[A-Z0-9]{2}|[A-Z]{3})\d{1,4}[A-Z]?$/.test(code) ||
      !travelerText.toUpperCase().replace(/([A-Z0-9]{2,3})[ -]+(?=\d)/g, "$1").split(/[^A-Z0-9]+/).includes(code)) {
      throw new Error("FLIGHT_NUMBER_REQUIRED");
    }
    return { page: "flightStatus", rows: await status(code) };
  }
  const term = args.query.trim();
  if (term.length < 2 || term.length > 100 || /[<>{}@/\\\x00-\x1f]/.test(term)) throw new Error("QUERY_INVALID");
  if (name === "find_places") {
    if (!["hotel", "destination"].includes(args.kind)) throw new Error("KIND_INVALID");
    return { page: "destinations", rows: await catalog(term, args.kind, language) };
  }
  const result = await alexandraTravelInfoQuery({ query: term, locale: language });
  if (!result?.ok || !Array.isArray(result.results)) throw new Error("INFO_UNAVAILABLE");
  return { page: "travelInfo", rows: result.results.slice(0, 4).map(row => ({
    title: text(row.title), category: text(row.category, 30), code: text(row.code, 12), summary: text(row.summary, 850)
  })) };
}
