// Readiness for the existing ALTEA reservation path. Supplier offers and
// customer-cart sales retain their own booking authority.
const text = value => typeof value === "string" ? value.trim() : "";
const rows = value => Array.isArray(value) ? value : [];
const number = value => value === "" || value == null ? NaN : Number(value);
const serviceTypes = new Set(["GUIDED_TOUR", "ACTIVITY", "PARTNER_TICKET", "TRANSFER"]);
const currencyCode = value => /^[A-Z]{3}$/.test(text(value));

export function usesAlteaInventorySales(type) {
  return serviceTypes.has(type);
}

function localStamp(format, instant) {
  const data = Object.fromEntries(format.formatToParts(instant).map(part => [part.type, part.value]));
  return `${data.year}-${data.month}-${data.day}T${data.hour}:${data.minute}`;
}

export function inventoryDepartureInstant(date, time, timezone) {
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})(?::[0-5]\d(?:\.\d+)?)?$/.exec(`${date}T${time}`);
  if (!match || !text(timezone)) return null;
  const local = `${match[1]}T${match[2]}`;
  const base = Date.parse(local + ":00Z");
  if (!Number.isFinite(base) || new Date(base).toISOString().slice(0, 16) !== local) return null;
  let format;
  try {
    format = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", hourCycle: "h23"
    });
  } catch (_) { return null; }
  // Check both offsets at clock changes. For a repeated local time use the
  // earlier occurrence, and reject a local time that does not exist.
  const day = 24 * 60 * 60 * 1000;
  const candidates = [base - day, base + day].map(nearby => {
    const offset = Date.parse(localStamp(format, new Date(nearby)) + ":00Z") - nearby;
    return base - offset;
  }).filter(value => localStamp(format, new Date(value)) === local);
  return candidates.length ? Math.min(...candidates) + Number(time.slice(6) || 0) * 1000 : null;
}

export function inventoryDatedSaleQuote(row, record, now = Date.now()) {
  const operations = record.operations || {};
  const details = record.details || {};
  const commercial = record.commercial || {};
  const isTransfer = record.entityType === "TRANSFER";
  const unit = number(row.public_price);
  const cutoff = number(row.booking_cutoff_hours);
  const currency = text(row.currency);
  const basis = text(row.price_basis);
  const available = number(row.available);
  const start = inventoryDepartureInstant(row.service_date, row.start_time, row.payload?.proposalOrigin?.timezone || details.timezone);
  const usable = row.entity_id === record.id && !row.stop_sale && !row.blackout &&
    ["OPEN", "AVAILABLE"].includes(row.status) && Number.isSafeInteger(available) && available > 0 &&
    Number.isFinite(unit) && unit > 0 && currencyCode(currency) && currency === commercial.currency &&
    (isTransfer ? basis === "PER_PERSON_ONE_WAY" : basis === "PER_PERSON") &&
    [row.adult_price, row.child_price, row.infant_price].every(v => !Number.isFinite(number(v)) || number(v) === 0 || number(v) === unit) &&
    Number.isSafeInteger(cutoff) && cutoff >= 0 && start !== null && start > now + cutoff * 3600000 &&
    (!isTransfer || (Number.isSafeInteger(number(details.vehicleCapacity)) &&
      number(details.vehicleCapacity) >= number(row.capacity_total) + (number(row.overbooking_limit) || 0))) &&
    operations.requestOnly !== true;
  return usable ? { id: row.id, serviceDate: row.service_date, currency, unit, available } : null;
}

export function inventoryCommercialReleaseReadiness(record, departures, now = Date.now()) {
  const type = record.entityType;
  const { details = {}, operations = {}, commercial = {} } = record;
  const managed = usesAlteaInventorySales(type);
  const released = managed && operations.bookingAvailable === true && operations.requestOnly !== true;
  const issues = [];
  const issue = (path, label, section = "operations") => issues.push({ fieldPath: path, issue: label, section });

  if (!managed) {
    issue("operations.bookingAvailable", "This category requires a validated booking or provider rate before Inventory Control can release it.");
    return { managed, released, ready: false, issues };
  }
  if (record.status !== "PUBLISHED" || record.active !== true || record.customerVisible !== true || record.alteaVisible !== true)
    issue("status", "Publish an active record for customer and ALTEA visibility first.", "identity");
  if (operations.requestOnly === true) issue("operations.requestOnly", "Clear Request only and save the operating policy before release.");
  if (!currencyCode(commercial.currency)) issue("commercial.currency", "Confirm the settlement currency.", "commercial");
  const isTransfer = type === "TRANSFER";
  if (isTransfer) {
    if (!["SKANDI", "SKANDI_OWN_TRANSFER_SERVICE"].includes(record.source) || operations.ruleDraft?.staffing?.operation !== "SKANDI_OWN_BUS")
      issue("operations.ruleDraft", "Verify the contracted operator and staffing before release.");
    if (details.direction !== "INBOUND" || commercial.priceBasis !== "PER_PERSON_ONE_WAY")
      issue("commercial.priceBasis", "Select the existing inbound package-transfer price basis.", "commercial");
    if (!text(details.airportId) || !/^[A-Z]{3}$/.test(details.airportIata || ""))
      issue("details.airportId", "Link the arrival airport.", "details");
    if (!text(record.parentEntityId) || !text(details.areaId || details.cityId || details.destinationId))
      issue("parentEntityId", "Link the eligible destination or area.", "identity");
    if (!text(details.meetingPoint)) issue("details.meetingPoint", "Confirm the pickup meeting point.", "details");
    if (!Number.isSafeInteger(number(details.vehicleCapacity)) || number(details.vehicleCapacity) < 1)
      issue("details.vehicleCapacity", "Confirm the vehicle passenger capacity.", "details");
  } else if (record.source !== "SKANDI" || (type === "GUIDED_TOUR" && details.tourType !== "SKANDI_GUIDED")) {
    issue("supplierEntityId", "Confirm the supplier booking and approved rate contract.", "relations");
  }
  const open = rows(departures).map(row => inventoryDatedSaleQuote(row, record, now)).filter(Boolean);
  if (!open.length) issue("datedInventory", "No open departure has available capacity, a confirmed price and currency, and a valid booking cutoff.", "dated");
  return { managed, released, ready: !issues.length, issues, openDepartures: open.length };
}

// Publishing is a visibility operation. The only affirmative release is the
// authenticated sales action. Older editors cannot open sales by posting a flag.
export function keepInventorySaleState(record, previous) {
  const managed = usesAlteaInventorySales(record.entityType);
  const current = previous?.operations || {};
  const operations = { ...record.operations };
  const becamePublic = record.status === "PUBLISHED" && record.active !== false && record.customerVisible === true &&
    (previous?.status !== "PUBLISHED" || previous?.active !== true || previous?.customer_visible !== true);
  const becomesBookable = operations.bookingAvailable === true && operations.requestOnly !== true &&
    (current.bookingAvailable !== true || current.requestOnly === true);
  if (managed && becomesBookable && !becamePublic) {
    const error = new Error("Use Release for sale to enable managed inventory sales.");
    error.publicMessage = error.message;
    throw error;
  }
  delete operations.inventorySalesControlVersion;
  if (managed && current.inventorySalesControlVersion === "ALTEA_V1") {
    operations.inventorySalesControlVersion = "ALTEA_V1";
    const details = record.details || {}, prior = previous.details || {};
    const stable = value => JSON.stringify(value ?? null, (_key, item) => item && typeof item === "object" && !Array.isArray(item)
      ? Object.fromEntries(Object.keys(item).sort().map(key => [key, item[key]])) : item);
    const differs = (a,b) => stable(a) !== stable(b);
    const changedRoute = ["airportId", "airportIata", "direction", "areaId", "destinationId", "meetingPoint", "vehicleCapacity", "timezone", "terminal", "terminalReference",
      "durationMinutes", "languages", "tourType", "meetingLocation", "startLocation", "vendorTicketId"].some(key => differs(details[key],prior[key]));
    const changedAuthority = record.source !== previous.source ||
      text(record.sourceReference) !== text(previous.source_reference) ||
      text(record.parentEntityId) !== text(previous.parent_entity_id) ||
      text(record.supplierEntityId) !== text(previous.supplier_entity_id) ||
      ["currency","priceBasis","publicPrice","adultPrice","childPrice","infantPrice","ruleDraft"].some(key => differs(record.commercial?.[key],previous.commercial?.[key])) ||
      ["ruleDraft","bookingCutoff","bookingCutoffHours","cancellationRule","amendmentRule","minimumParticipants","maximumParticipants"].some(key => differs(operations[key],current[key]));
    const remainsPublished = record.status === "PUBLISHED" && record.active === true && record.customerVisible === true && record.alteaVisible !== false;
    operations.bookingAvailable = current.bookingAvailable === true && operations.requestOnly !== true && remainsPublished && !changedRoute && !changedAuthority;
  }
  if (becamePublic) operations.bookingAvailable = false;
  return { ...record, operations };
}
