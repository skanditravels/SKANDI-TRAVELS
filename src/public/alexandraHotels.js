// Only Explore's public projection is accepted. Keep presentation and navigation
// separate from the small set of facts sent back to the LiveKit participant.
import { createDestinationContent } from 'public/destinationContent';
import { inventoryMediaUrl } from 'public/inventoryMedia';

const text = (value, max = 120) => typeof value === 'string'
  ? value.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '';
const fold = value => text(value, 1500).normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/ø/g, 'o').replace(/æ/g, 'ae').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const terms = {
  center: /\b(city cent(er|re)|downtown|centrally located|central location|centrum|sentrum|i centrum|keskusta)\b/,
  airport: /\b(airport hotel|airport terminal|airside|flygplatshotell|lufthavnhotel|lentoasemahotelli)\b/,
  beach: /\b(beachfront|beachside|on the beach|strandlage|strandhotell|rannalla)\b/,
  pool: /\b(pool|swimming pool|basseng|uima allas)\b/,
  spa: /\b(spa|wellness|kylpyla)\b/,
  family: /\b(family|families|kids club|familjevanligt|barnvanligt|familievennlig|familievenlig|perheille)\b/,
  quiet: /\b(quiet|peaceful|tranquil|lugnt|lugn|rolig|rauhallinen)\b/,
  boutique: /\bboutique\b/
};
function km(value) {
  if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 && n < 99999 ? n : null;
}
function publicRow(row) {
  return row?.id && row.customerVisible !== false && row.customer_visible !== false &&
    (!row.status || row.status === 'PUBLISHED');
}

export function alexandraHotels(catalog, input, language) {
  if (!catalog?.ok || !Array.isArray(catalog.records)) throw new Error('CATALOG_UNAVAILABLE');
  const place = fold(text(input.place)), hotel = fold(text(input.hotel));
  if (place.length < 2 && hotel.length < 3) throw new Error('MISSING_PLACE');
  const requested = fold(text(input.preferences)).replace(/\b(?:city )?(?:centre|downtown|central)\b/g, 'center');
  const wanted = [...new Set(requested.split(' ').filter(k => Object.hasOwn(terms, k)))];
  if (requested && !wanted.length) return [];
  const records = catalog.records.filter(publicRow);
  const view = createDestinationContent(() => records, undefined, ['EN', 'SV', 'NO', 'DA', 'FI']);
  const ranked = [];
  for (const row of view.records('HOTEL')) {
    const name = text(row.name), details = row.details || {};
    if (!name || (hotel && !(' ' + fold(name) + ' ').includes(' ' + hotel + ' '))) continue;
    const chain = view.ancestors(row);
    const labels = chain.flatMap(p => [p.name, p.slug, ...((Array.isArray(p.localized) ? p.localized : []).map(l => l?.title))]);
    // Linked geography wins over old free-text fields.
    if (!chain.some(p => ['CITY','DESTINATION'].includes(p.entityType))) labels.push(details.city, details.destinationName);
    if (place && !labels.some(label => fold(label) === place)) continue;

    const location = [...new Set([chain.find(p => p.entityType === 'AREA')?.name,
      chain.find(p => ['CITY','DESTINATION'].includes(p.entityType))?.name || details.city || details.destinationName,
      chain.find(p => p.entityType === 'COUNTRY')?.name].map(s => text(s, 65)).filter(Boolean))].join(', ');
    const summary = text(view.summaryOf(row, language), 220);
    const amenities = [details.propertyType, ...[details.facilities, details.tags].flatMap(v => Array.isArray(v) ? v : [])]
      .map(v => text(typeof v === 'string' ? v : v?.label || v?.name, 45)).filter(Boolean).slice(0, 18);
    const centerKm = km(details.distanceToCenter), beachKm = km(details.distanceToBeach);
    const airport = /\b(airport|arlanda|flygplats|lufthavn|lentoasema)\b/.test(fold([name, location].join(' ')));
    const evidence = [name, location, ...amenities, ...summary.split(/[.!?]/)]
      .map(fold).filter(v => !/\b(no|not|without|closed|outside|away from|ingen|utan|stangd|ikke|uden|ei)\b/.test(v));
    const matches = wanted.filter(key => {
      if (key === 'center' && centerKm !== null) return centerKm <= 2;
      if (key === 'beach' && beachKm !== null) return beachKm <= 0.5;
      if (key === 'airport' && airport) return true;
      return evidence.some(s => terms[key].test(s));
    });
    if (wanted.includes('center') && airport) continue;
    if (wanted.some(key => !matches.includes(key))) continue;
    const stars = Number(details.officialStarRating);
    const facts = { name, location, summary, amenities, matches };
    if (stars >= 1 && stars <= 5) facts.officialStars = stars;
    if (centerKm !== null) facts.centerKm = centerKm;
    if (beachKm !== null) facts.beachKm = beachKm;
    ranked.push({ row, facts, distance: wanted.includes('center') ? centerKm : wanted.includes('beach') ? beachKm : null });
  }

  ranked.sort((a,b) => (a.distance ?? Infinity) - (b.distance ?? Infinity) ||
    Number(b.row.featured) - Number(a.row.featured));
  const images = new Set(), names = new Set(), items = [], alternatives = [];
  for (const { row, facts } of ranked) {
    const key = fold(facts.name + ' ' + facts.location);
    if (names.has(key)) continue;
    names.add(key);
    const preview = view.previewHotel(row, language);
    const photos = [preview.image, ...preview.photos].map(inventoryMediaUrl).filter(url => /^https:\/\//i.test(url));
    const image = photos.find(url => !images.has(url)) || '';
    alternatives.push(photos);
    if (image) images.add(image);
    items.push({ facts, path: preview.path, image });
    if (items.length === 3) break;
  }
  // Only use a fallback photo from this property after every card has its first choice.
  items.forEach((item, index) => {
    const backup = alternatives[index].find(url => !images.has(url));
    if (backup) { item.backup = backup; images.add(backup); }
  });
  return items;
}
