// Public VOY reader core. Editable issues/pages are never public content sources.
// Contract inspected read-only on 2026-12-14 (PostgreSQL 17.6):
// magazine_manager.publish_voy_issue writes voy_publications.payload {issue,pages}
// in camelCase, with PUBLISHED statuses and matching issue/revision. No entity
// snapshots are written by that RPC. Existing Active ancillary presentation is
// a separate authority, projected explicitly below. No schema change is required.
import { restRequest } from "backend/SKANDI_CORE/supabaseServer";
import { SITE_MAP } from "public/siteMap";
import { resolveVoyNavigation } from "public/voyNavigation";

const SCHEMA = "magazine_manager";
const clean = (value, max = 5000) => String(value ?? "").trim().slice(0, max);
const object = value => value && typeof value === "object" && !Array.isArray(value) ? value : null;
const qeq = value => "eq." + clean(value, 1200);
const now = () => new Date().toISOString();
const id = value => typeof value === "string" && /^[A-Za-z0-9._:-]{1,180}$/.test(value);
const PAGE_TEMPLATES = new Set([
  "cover", "contents", "brand-feature", "offers", "section-opener", "feature",
  "destination-grid", "nightlife", "experiences", "travel-well", "airline-guide",
  "airline-profile", "onboard-guide", "airport-guide", "route-map",
  "transfer-promise", "signature-collection", "back-cover",
    "advertisement", "photo-essay", "interview", "culinary", "itinerary", "spread-left", "spread-right"
]);
const PAGE_TEXT_FIELDS = [
  "category", "kicker", "title", "deck", "body", "imageCredit", "imageFit", "imagePosition",
  "destination", "ctaLabel", "backgroundColor", "textColor", "accentColor",
  "headingFont", "bodyFont", "footerText"
];
const BLOCK_TEXT_FIELDS = [
  "id", "title", "subtitle", "body", "meta", "kicker", "price", "code", "stay", "do", "eat", "gettingThere",
  "seat", "baggage", "food", "wifi", "airport", "loyalty", "tip", "booking", "location", "role", "plan", "note",
  "label", "caption", "credit", "alt", "imageAlt", "imageCredit", "cta", "ctaLabel", "imageFit", "imagePosition"
];
const PUBLIC_ENTITY_TYPES = new Set(["category", "banner", "travel_card", "interaction", "hotspot"]);
const PUBLIC_ENTITY_SCOPES = new Set(["", "PUBLIC", "VOY", "MAGAZINE", "VOY_MAGAZINE"]);

function httpsUrl(value) {
  if (typeof value !== "string" || !value || value.length > 4000 || /[\s\\<>]/.test(value)) return "";
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : "";
  } catch (_) { return ""; }
}
function publicLink(value) {
  const route = resolveVoyNavigation(value);
  if (route) return route;
  const web = httpsUrl(value);
  if (web) return web;
  return typeof value === "string" && /^(mailto:[^<>\s\\]+|tel:\+?[0-9(). -]+)$/.test(value) ? value : "";
}
function strings(value) { return Array.isArray(value) ? value.filter(item => typeof item === "string") : []; }
function pickText(source, keys) {
  const result = {};
  for (const key of keys) {
    if (typeof source[key] === "string") result[key] = source[key];
    else if (typeof source[key] === "number" && Number.isFinite(source[key])) result[key] = String(source[key]);
  }
  return result;
}
async function rows(table, query = {}, schema = SCHEMA) {
  const result = await restRequest({ table, schema, method: "GET", query, prefer: "" });
  if (!Array.isArray(result)) throw new Error("VOY_PUBLICATION_UNAVAILABLE");
  return result;
}
async function publicOrg() {
  // The existing schema has no public-tenant selector. A single active
  // organization is required; choosing the first of several is not authority.
  const organizations = await rows("organizations", {
    select: "id,is_active", is_active: "eq.true", order: "created_at.asc", limit: "2"
  });
  if (!organizations.length) throw new Error("VOY_PUBLIC_ORGANIZATION_NOT_CONFIGURED");
  if (organizations.length !== 1) throw new Error("VOY_PUBLIC_ORGANIZATION_AMBIGUOUS");
  if (!organizations[0]?.id || organizations[0].is_active !== true) throw new Error("VOY_PUBLIC_ORGANIZATION_NOT_CONFIGURED");
  return organizations[0];
}
function publicBlock(raw) {
  if (!object(raw)) throw new Error("VOY_PUBLICATION_INVALID");
  const block = pickText(raw, BLOCK_TEXT_FIELDS);
  for (const field of ["imageUrl", "secondaryImageUrl", "logoUrl", "secondaryLogoUrl"]) {
    if (raw[field]) block[field] = httpsUrl(raw[field]);
  }
  for (const field of ["href", "url", "path", "ctaPath"]) {
    const value = raw[field];
    if (value == null || typeof value === "string" && !value.trim()) continue;
    const target = field === "path" || field === "ctaPath" ? resolveVoyNavigation(value) : publicLink(value);
    // Removing an invalid explicit target could make the renderer inherit the
    // page CTA instead. Withhold that malformed snapshot rather than redirect it.
    if (!target) throw new Error("VOY_PUBLICATION_INVALID");
    block[field] = target;
  }
  for (const field of ["targetPage", "target_page", "pageTarget", "page", "pageNo"]) {
    const value = raw[field];
    if (value == null || typeof value === "string" && !value.trim()) continue;
    const number = Number(value);
    if (!["number", "string"].includes(typeof value) || !Number.isInteger(number) || number < 1 || number > 500) {
      throw new Error("VOY_PUBLICATION_INVALID");
    }
    block[field] = number;
  }
  return block;
}
function publicPage(raw, publication, pageIds, pageNumbers) {
  if (!object(raw) || raw.issueId !== publication.issue_id || !id(raw.pageId) ||
      raw.status !== "PUBLISHED" || !PAGE_TEMPLATES.has(raw.template) ||
      !Number.isInteger(raw.pageNo) || raw.pageNo < 1 || raw.pageNo > 500 ||
      pageIds.has(raw.pageId) || pageNumbers.has(raw.pageNo) ||
      typeof raw.title !== "string" || !raw.title.trim() ||
      !Array.isArray(raw.blocks) || raw.blocks.length > 100) {
    throw new Error("VOY_PUBLICATION_INVALID");
  }
  for (const key of PAGE_TEXT_FIELDS) {
    if (raw[key] != null && typeof raw[key] !== "string") throw new Error("VOY_PUBLICATION_INVALID");
  }
  pageIds.add(raw.pageId); pageNumbers.add(raw.pageNo);
  return {
    pageId: raw.pageId, issueId: raw.issueId, pageNo: raw.pageNo, template: raw.template,
    status: "PUBLISHED", ...pickText(raw, PAGE_TEXT_FIELDS),
    imageUrl: httpsUrl(raw.imageUrl), secondaryImageUrl: httpsUrl(raw.secondaryImageUrl),
    ctaPath: resolveVoyNavigation(raw.ctaPath), blocks: raw.blocks.map(publicBlock),
    snapshotRevision: publication.revision
  };
}
function publicPublication(row, organizationId, { historical = false } = {}) {
  const payload = object(row?.payload), source = object(payload?.issue);
  const publishedAt = Date.parse(row?.published_at || "");
  if (!object(row) || row.organization_id !== organizationId || typeof row.is_current !== "boolean" || (!historical && row.is_current !== true) ||
      !id(row.issue_id) || !Number.isInteger(row.revision) || row.revision < 1 ||
      !Number.isFinite(publishedAt) || !source || source.issueId !== row.issue_id ||
      source.publishStatus !== "PUBLISHED" || source.revision !== row.revision ||
      Date.parse(source.publishedAt || "") !== publishedAt ||
      typeof source.title !== "string" || !source.title.trim() ||
      !Array.isArray(payload.pages) || payload.pages.length > 500) {
    throw new Error("VOY_PUBLICATION_INVALID");
  }
  const pageIds = new Set(), pageNumbers = new Set();
  const pages = payload.pages.map(raw => publicPage(raw, row, pageIds, pageNumbers)).sort((a, b) => a.pageNo - b.pageNo);
  if (pages.some((page, index) => page.pageNo !== index + 1)) throw new Error("VOY_PUBLICATION_INVALID");
  const position = value => typeof value === "string" && /^[a-z0-9.% -]{1,60}$/i.test(value.trim()) ? value.trim().toLowerCase() : "center center";
  for (const page of pages) {
    if (!["spread-left", "spread-right"].includes(page.template)) continue;
    const leftNo = page.template === "spread-left" ? page.pageNo : page.pageNo - 1;
    const left = pages[leftNo - 1], right = pages[leftNo];
    if (leftNo < 2 || leftNo % 2 !== 0 || left?.template !== "spread-left" || right?.template !== "spread-right" ||
        !left.imageUrl || left.imageUrl !== right.imageUrl ||
        (left.imageFit || "cover") !== "cover" || (right.imageFit || "cover") !== "cover" ||
        position(left.imagePosition) !== position(right.imagePosition)) throw new Error("VOY_PUBLICATION_INVALID");
  }
  for (const page of pages) for (const block of page.blocks) {
    if (["targetPage", "target_page", "pageTarget", "page", "pageNo"].some(field => block[field] > pages.length)) {
      throw new Error("VOY_PUBLICATION_INVALID");
    }
  }
  const pdfUrl = httpsUrl(source.pdfUrl);
  if (!pages.length && !pdfUrl) throw new Error("VOY_PUBLICATION_INVALID");
  const slug = typeof source.slug === "string" ? source.slug : "";
  const publicUrl = resolveVoyNavigation(source.publicUrl) || httpsUrl(source.publicUrl) ||
    SITE_MAP.voy + "?issue=" + encodeURIComponent(slug || row.issue_id);
  return {
    issue: {
      issueId: row.issue_id, title: source.title,
      edition: typeof source.edition === "string" ? source.edition : "",
      slug, summary: typeof source.summary === "string" ? source.summary : "",
      coverImageUrl: httpsUrl(source.coverImageUrl), publishStatus: "PUBLISHED",
      publishDate: source.publishDate || new Date(publishedAt).toISOString().slice(0, 10),
      publishedAt: row.published_at, featured: source.featured === true,
      categories: strings(source.categories), destinations: strings(source.destinations),
      pdfUrl, publicUrl, revision: row.revision, snapshotRevision: row.revision,
      publicationMode: "SNAPSHOT"
    },
    pages
  };
}
async function publishedCatalog(organization, { requestedIssue = "", onlyIssueId = "" } = {}) {
  // Mutable rows supply only publication/archival membership. Never expose
  // their draft titles, URLs, featured edits, page bodies or internal notes.
  const scope = { organization_id: qeq(organization.id), ...(onlyIssueId ? { issue_id: qeq(onlyIssueId) } : {}) };
  let issueRows, publications;
  try {
    [issueRows, publications] = await Promise.all([
      rows("voy_issues", { select: "organization_id,issue_id,slug,publish_status", ...scope, publish_status: "eq.PUBLISHED", order: "published_at.desc", limit: "200" }),
      rows("voy_publications", { select: "organization_id,issue_id,revision,payload,is_current,published_at", ...scope, is_current: "eq.true", order: "published_at.desc,revision.desc", limit: "200" })
    ]);
  } catch (_) { throw new Error("VOY_PUBLICATION_UNAVAILABLE"); }
  const published = issueRows.filter(row => row?.organization_id === organization.id &&
    row.publish_status === "PUBLISHED" && id(row.issue_id) && (!onlyIssueId || row.issue_id === onlyIssueId));
  const current = publications.filter(row => row?.organization_id === organization.id && row.is_current === true);
  const available = [], unavailable = [];
  for (const gate of published) {
    const matches = current.filter(row => row.issue_id === gate.issue_id);
    try {
      if (matches.length !== 1) throw new Error("VOY_PUBLICATION_INVALID");
      available.push(publicPublication(matches[0], organization.id));
    } catch (error) {
      if (error.message !== "VOY_PUBLICATION_INVALID") throw error;
      unavailable.push(gate);
    }
  }
  if (unavailable.length && (!available.length || unavailable.some(row => row.issue_id === requestedIssue || row.slug === requestedIssue))) {
    throw new Error("VOY_PUBLICATION_UNAVAILABLE");
  }
  available.sort((a, b) => Number(b.issue.featured) - Number(a.issue.featured) ||
    Date.parse(b.issue.publishedAt) - Date.parse(a.issue.publishedAt));
  // Publishing a new featured issue clears editable flags on older issues.
  // Of their immutable snapshots, only the most recent featured one wins.
  let featuredChosen = false;
  for (const item of available) {
    if (!item.issue.featured) continue;
    if (featuredChosen) item.issue.featured = false;
    else featuredChosen = true;
  }
  return {
    issues: available.map(item => item.issue),
    pages: available.flatMap(item => item.pages),
    publicationWarnings: unavailable.length ? [{
      code: "VOY_PUBLICATION_UNAVAILABLE",
      message: "Some issues are temporarily unavailable. Please try again later."
    }] : []
  };
}
function publicInteraction(data) {
  const result = pickText(data, [
    "type", "actionType", "kind", "label", "buttonLabel", "title", "tooltip",
    "accessibilityLabel", "ariaLabel", "display", "style", "appearance",
    "body", "description", "summary", "imageAlt", "email", "phone", "ctaLabel", "eventType", "messageType"
  ]);
  for (const field of ["page", "pageNumber", "pdfPage", "targetPage", "jumpToPage", "destinationPage"]) {
    const value = Number(data[field]);
    if (Number.isInteger(value) && value > 0 && value <= 500) result[field] = value;
  }
  for (const field of ["x", "y", "left", "top", "width", "height", "w", "h"]) {
    const value = data[field];
    if (typeof value === "number" && Number.isFinite(value) ||
        typeof value === "string" && /^\d+(?:\.\d+)?%?$/.test(value)) result[field] = value;
  }
  for (const field of ["image", "imageUrl", "videoUrl", "downloadUrl"]) if (data[field]) result[field] = httpsUrl(data[field]);
  for (const field of ["url", "href", "externalUrl", "ctaUrl", "linkUrl"]) if (data[field]) result[field] = publicLink(data[field]);
  for (const field of ["path", "internalPath", "wixPath", "ctaPath"]) if (data[field]) result[field] = resolveVoyNavigation(data[field]);
  if (typeof data.allPages === "boolean") result.allPages = data.allPages;
  if (typeof data.openInNewTab === "boolean") result.openInNewTab = data.openInNewTab;
  return result;
}
function publicEntity(row, organizationId, issueIds) {
  const data = object(row?.data), type = row?.entity_type;
  if (!data || row.organization_id !== organizationId || row.is_active !== true ||
      data.active === false || data.published === false || !PUBLIC_ENTITY_TYPES.has(type) ||
      !PUBLIC_ENTITY_SCOPES.has(clean(data.scope, 50).toUpperCase())) return null;
  for (const field of ["status", "publishStatus", "publish_status"]) {
    if (data[field] && clean(data[field], 30).toUpperCase() !== "PUBLISHED") return null;
  }
  const rowIssue = clean(row.issue_id, 180), dataIssue = clean(data.issueId || data.issue_id, 180);
  if (rowIssue && dataIssue && rowIssue !== dataIssue) return null;
  const issueId = rowIssue || dataIssue;
  if (issueId && !issueIds.has(issueId)) return null;
  const common = { entityType: type, entityId: clean(row.entity_id, 180), issueId, active: true };
  if (type === "interaction" || type === "hotspot") {
    return { ...publicInteraction(data), ...common, id: common.entityId };
  }
  const result = { ...pickText(data, ["title", "summary", "description", "label", "kicker", "slot", "cta", "ctaLabel", "alt", "imageAlt", "credit", "imageFit", "imagePosition"]), ...common };
  for (const field of ["sponsored", "isAdvertisement"]) {
    if (typeof data[field] === "boolean") result[field] = data[field];
  }
  if (Number.isFinite(Number(data.sortOrder))) result.sortOrder = Number(data.sortOrder);
  if (type === "category") result.categoryId = common.entityId;
  if (type === "banner") result.bannerId = common.entityId;
  if (type === "travel_card") { result.cardId = common.entityId; result.tags = strings(data.tags); }
  if (type !== "category") {
    result.path = resolveVoyNavigation(data.path);
    result.ctaPath = resolveVoyNavigation(data.ctaPath);
    result.url = publicLink(data.url || data.href);
    result.imageUrl = httpsUrl(data.imageUrl || data.image_url || data.assetUrl || data.image);
    if (data.image) result.image = httpsUrl(data.image);
  }
  return result;
}
async function ancillaryPresentation(organization, issueIds) {
  const records = await rows("voy_entities", {
    select: "organization_id,entity_type,entity_id,issue_id,is_active,data",
    organization_id: qeq(organization.id), is_active: "eq.true",
    entity_type: "in.(category,banner,travel_card,interaction,hotspot)", order: "updated_at.desc", limit: "3000"
  });
  const entities = records.map(row => publicEntity(row, organization.id, issueIds)).filter(Boolean);
  const by = type => entities.filter(row => row.entityType === type);
  return {
    categories: by("category"), banners: by("banner"), travelCards: by("travel_card"),
    interactions: entities.filter(row => row.entityType === "interaction" || row.entityType === "hotspot")
  };
}
// Backend-only evidence helper for the authorized Media Control report.
// Reuse the public catalogue validator; never infer publication from editable
// pages, expose campaign data publicly, or claim live delivery.
export async function getVoyPlacementSnapshotCore(organizationId, issueId) {
  if (!id(organizationId) || !id(issueId)) throw new Error("VOY_PUBLICATION_INVALID");
  const organization = await publicOrg();
  if (organization.id !== organizationId) throw new Error("VOY_PUBLICATION_UNAVAILABLE");
  const catalog = await publishedCatalog(organization, { requestedIssue: issueId, onlyIssueId: issueId });
  const issue = catalog.issues.find(row => row.issueId === issueId);
  if (!issue) return null;
  return {
    revision: issue.snapshotRevision, publishedAt: issue.publishedAt,
    pages: catalog.pages.filter(page => page.issueId === issueId).map(({pageId,pageNo,template}) => ({pageId,pageNo,template}))
  };
}

// Backend-only history access. The staff facade verifies issue ownership and
// supplies the organization ID; public readers still accept current rows only.
// List metadata separately from the potentially large immutable payload.
export async function getVoyRevisionEvidenceCore(organizationId, issueId, revision = null) {
  if (!id(organizationId) || !id(issueId) || (revision !== null && (!Number.isSafeInteger(revision) || revision < 1 || revision > 2147483647))) throw new Error("VOY_INVALID_REVISION");
  const organization = await publicOrg();
  if (organization.id !== organizationId) throw new Error("VOY_PUBLICATION_UNAVAILABLE");
  const scope = {organization_id:qeq(organizationId),issue_id:qeq(issueId)};
  const metadata = row => {
    if (!object(row) || row.organization_id !== organizationId || row.issue_id !== issueId ||
        !Number.isSafeInteger(row.revision) || row.revision < 1 || row.revision > 2147483647 ||
        typeof row.is_current !== "boolean" || !Number.isFinite(Date.parse(row.published_at || ""))) {
      throw new Error("VOY_REVISION_HISTORY_INVALID");
    }
    return {revision:row.revision,publishedAt:row.published_at,isCurrent:row.is_current};
  };
  if (revision === null) {
    const records = await rows("voy_publications",{select:"organization_id,issue_id,revision,published_at,is_current",...scope,order:"revision.desc",limit:"101"});
    if (records.length > 101) throw new Error("VOY_REVISION_HISTORY_INVALID");
    const revisions = records.map(metadata).sort((left,right)=>right.revision-left.revision);
    if (new Set(revisions.map(row=>row.revision)).size !== revisions.length || revisions.filter(row=>row.isCurrent).length > 1) throw new Error("VOY_REVISION_HISTORY_INVALID");
    return {revisions:revisions.slice(0,100),truncated:revisions.length > 100};
  }
  const records = await rows("voy_publications",{select:"organization_id,issue_id,revision,published_at,is_current,payload",...scope,revision:qeq(revision),limit:"2"});
  if (records.length !== 1 || metadata(records[0]).revision !== revision) throw new Error("VOY_REVISION_UNAVAILABLE");
  const record = records[0], validated = publicPublication(record,organizationId,{historical:true});
  const {issue,pages}=validated;
  return {
    revision, publishedAt:issue.publishedAt, isCurrent:record.is_current,
    issue:{issueId:issue.issueId,title:issue.title,edition:issue.edition,summary:issue.summary,coverImageUrl:issue.coverImageUrl,categories:issue.categories,destinations:issue.destinations,revision,publishedAt:issue.publishedAt},
    pages, hasPdf:Boolean(issue.pdfUrl)
  };
}

export async function getVoyPublicBootstrapCore(input = {}) {
  const organization = await publicOrg();
  const catalog = await publishedCatalog(organization, { requestedIssue: clean(input.requestedIssue, 180) });
  const ancillary = await ancillaryPresentation(organization, new Set(catalog.issues.map(row => row.issueId)));
  return {
    ok: true, version: "VOY-PUBLIC-SNAPSHOT-2026.12.14", publicationMode: "SNAPSHOT",
    ...catalog, ...ancillary, requestedIssue: clean(input.requestedIssue, 180), generatedAt: now()
  };
}
export async function getVoyFeaturedStoryCore() {
  const organization = await publicOrg();
  const catalog = await publishedCatalog(organization);
  const latest = catalog.issues[0];
  if (!latest) return null;
  const pages = catalog.pages.filter(page => page.issueId === latest.issueId);
  const article = pages.find(page => page.template === "feature" && clean(page.title));
  return {
    title: clean(article?.title || latest.title, 160),
    issue: clean(latest.slug || latest.issueId, 180),
    index: article ? pages.indexOf(article) + 1 : 0,
    image: clean(latest.coverImageUrl || article?.imageUrl, 4000),
    revision: latest.snapshotRevision
  };
}
export async function trackVoyInteractionCore(input = {}) {
  return { ok: true, recorded: false, eventType: clean(input.eventType, 120), issueId: clean(input.issueId, 180), generatedAt: now() };
}
export async function saveVoyIssueForMemberCore(context = {}, input = {}) {
  const memberId = clean(context.memberId, 180);
  if (!memberId) throw new Error("VOY_NOT_AUTHENTICATED");
  const issueId = clean(input.issueId, 180);
  if (!id(issueId)) throw new Error("VOY_ISSUE_ID_REQUIRED");
  const organization = await publicOrg();
  const catalog = await publishedCatalog(organization, { onlyIssueId: issueId, requestedIssue: issueId });
  const found = catalog.issues.find(row => row.issueId === issueId);
  if (!found) throw new Error("VOY_ISSUE_NOT_FOUND");
  const profiles = await rows("customer_profiles", {
    select: "id,member_id,wix_member_id", wix_member_id: qeq(memberId), limit: "1"
  }, "public");
  const profile = profiles.find(row => row.wix_member_id === memberId);
  if (!profile?.member_id) return { ok: true, saved: false, reason: "CUSTOMER_PROFILE_NOT_LINKED", issueId };
  const existing = await rows("customer_favorites", {
    select: "id,member_id,item_type,item_id", member_id: qeq(profile.member_id),
    item_type: "eq.VOY_ISSUE", item_id: qeq(issueId), limit: "1"
  }, "public");
  const favorite = existing.find(row => row.member_id === profile.member_id && row.item_type === "VOY_ISSUE" && row.item_id === issueId);
  const itemUrl = SITE_MAP.voy + "?issue=" + encodeURIComponent(found.slug || issueId);
  if (favorite?.id) {
    const updated = await restRequest({
      table: "customer_favorites", method: "PATCH",
      query: { id: qeq(favorite.id), member_id: qeq(profile.member_id), item_type: "eq.VOY_ISSUE", item_id: qeq(issueId) },
      body: { active: true, item_title: found.title, item_image_url: found.coverImageUrl || null, item_url: itemUrl, updated_at: now() },
      prefer: "return=representation"
    });
    const saved = Array.isArray(updated) ? updated[0] : updated;
    if (saved?.id !== favorite.id) throw new Error("VOY_SAVE_FAILED");
    return { ok: true, saved: true, issueId, favoriteId: favorite.id };
  }
  const inserted = await restRequest({
    table: "customer_favorites", method: "POST",
    body: {
      member_id: profile.member_id, wix_member_id: memberId, item_type: "VOY_ISSUE", item_id: issueId,
      item_slug: found.slug || null, item_title: found.title, item_image_url: found.coverImageUrl || null,
      item_url: itemUrl, active: true, created_at: now(), updated_at: now()
    },
    prefer: "return=representation"
  });
  const saved = Array.isArray(inserted) ? inserted[0] : inserted;
  if (!saved?.id) throw new Error("VOY_SAVE_FAILED");
  return { ok: true, saved: true, issueId, favoriteId: saved.id };
}
