/* Shared VOY editorial renderer. The public reader, editor and review print use
   the same authored content. This module performs no requests or publication. */
(function (global) {
  "use strict";
  const templateIds = Object.freeze([
    "cover", "contents", "brand-feature", "offers", "section-opener", "feature",
    "destination-grid", "nightlife", "experiences", "travel-well", "airline-guide",
    "airline-profile", "onboard-guide", "airport-guide", "route-map",
    "transfer-promise", "signature-collection", "back-cover",
    "advertisement", "photo-essay", "interview", "culinary", "itinerary", "spread-left", "spread-right"
  ]);
  const templates = new Set(templateIds);
  const fonts = new Set(["Montserrat", "Inter", "Playfair Display", "Cormorant Garamond", "Georgia", "Arial"]);
  const fitValues = new Set(["cover", "contain", "fill", "scale-down", "none"]);
  const factLabels = Object.freeze({
    code: "Code", location: "Location", stay: "Stay", do: "Do", eat: "Eat",
    gettingThere: "Getting there", seat: "Seat & comfort", baggage: "Baggage",
    food: "Food & drink", wifi: "Wi-Fi & power", airport: "Airport benefits",
    loyalty: "Loyalty", tip: "VOY tip", booking: "Know before you book",
    role: "Role", plan: "Plan for", note: "VOY note", label: "Label", caption: "Caption", credit: "Credit"
  });
  const blockRendered = new Set([
    "title", "kicker", "meta", "subtitle", "body", "price", "imageUrl", "secondaryImageUrl",
    "imageAlt", "alt", "imageCredit", "imageFit", "imagePosition", "logoUrl", "secondaryLogoUrl",
    "cta", "ctaLabel", "ctaPath", "path", "href", "url", "targetPage", "target_page", "pageTarget", "page", "pageNo",
    ...Object.keys(factLabels)
  ]);
  const recordFields = new Set([
    "id", "_id", "pageId", "issueId", "organizationId", "organization_id", "page_id", "issue_id",
    "status", "revision", "createdAt", "updatedAt", "created_at", "updated_at", "seoNotes", "seo_notes",
    "createdBy", "updatedBy", "created_by_wix_member_id", "updated_by_wix_member_id"
  ]);
  const text = value => value == null ? "" : String(value);
  const present = value => value !== undefined && value !== null && text(value).trim() !== "";
  const esc = value => text(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[char]));
  const object = value => value && typeof value === "object" && !Array.isArray(value) ? value : {};
  function parseBlocks(value) {
    let rows = value;
    if (typeof rows === "string") { try { rows = JSON.parse(rows); } catch (_) { return []; } }
    return Array.isArray(rows) ? rows.filter(row => row && typeof row === "object" && !Array.isArray(row)) : [];
  }
  function imageUrl(value) {
    const raw = text(value).trim();
    if (!raw || /[\u0000-\u0020\u007f\\]/.test(raw)) return "";
    try { const url = new URL(raw); return url.protocol === "https:" && !url.username && !url.password ? url.href : ""; }
    catch (_) { return ""; }
  }
  function destination(value) {
    const raw = text(value).trim();
    if (!raw || /[\u0000-\u0020\u007f\\]/.test(raw)) return null;
    if (raw.startsWith("/") && !raw.startsWith("//")) {
      try { const url = new URL(raw, "https://voy.invalid"); return url.origin === "https://voy.invalid" ? { type: "path", value: url.pathname + url.search + url.hash } : null; }
      catch (_) { return null; }
    }
    try {
      const url = new URL(raw);
      return ["https:", "http:", "mailto:", "tel:"].includes(url.protocol) && !url.username && !url.password
        ? { type: "url", value: url.href } : null;
    } catch (_) { return null; }
  }
  function action(item, allowPageAlias = true) {
    const target = [item.targetPage, item.target_page, item.pageTarget, ...(allowPageAlias ? [item.page, item.pageNo] : [])].find(present);
    if (present(target)) {
      const page = Number(target);
      return ["number", "string"].includes(typeof target) && Number.isInteger(page) && page > 0 && page <= 500 ? { type: "page", value: page } : null;
    }
    return destination(item.href || item.url || item.path || item.ctaPath);
  }
  function hasActionTarget(item, allowPageAlias = true) {
    return [item.href, item.url, item.path, item.ctaPath, item.targetPage, item.target_page, item.pageTarget, ...(allowPageAlias ? [item.page, item.pageNo] : [])].some(present);
  }
  function blockActionItem(block, page) {
    // Existing authored card actions can share their page's configured path.
    // An explicit but invalid card target is never replaced with another link.
    return present(block.ctaLabel || block.cta) && !hasActionTarget(block) && present(page.ctaPath)
      ? { ...block, ctaPath: page.ctaPath } : block;
  }
  function control(item, label = item.ctaLabel || item.cta, className = "voyp-cta", allowPageAlias = true) {
    const target = action(item, allowPageAlias);
    return target && present(label)
      ? `<button type="button" class="${className}" data-structured-${target.type}="${esc(target.value)}">${esc(label)}</button>` : "";
  }
  function hex(value, fallback) { return /^#[0-9a-f]{6}$/i.test(text(value)) ? value : fallback; }
  function vars(page) {
    const heading = fonts.has(page.headingFont) ? page.headingFont : "Montserrat";
    const body = fonts.has(page.bodyFont) ? page.bodyFont : "Inter";
    return `style="--p-bg:${hex(page.backgroundColor, "#ffffff")};--p-text:${hex(page.textColor, "#103154")};--p-accent:${hex(page.accentColor, "#4dcad6")};--p-heading:'${heading}';--p-body:'${body}'"`;
  }
  function media(value, page, className, alt = "") {
    const url = imageUrl(value);
    if (!url) return "";
    const fit = fitValues.has(page.imageFit) ? page.imageFit : "cover";
    const position = /^[a-z0-9.% -]{1,60}$/i.test(text(page.imagePosition).trim()) ? text(page.imagePosition).trim() : "center center";
    return `<figure class="voyp-media ${className}"><img src="${esc(url)}" alt="${esc(alt)}" loading="eager" decoding="async" style="object-fit:${fit};object-position:${position}"></figure>`;
  }
  function copy(value, className = "voyp-body-copy") {
    return present(value) ? `<div class="${className}" data-voy-content>${esc(value).replace(/\r\n?/g, "\n").replace(/\n/g, "<br>")}</div>` : "";
  }
  function heading(page) {
    return `<header class="voyp-heading" data-voy-content>${present(page.kicker) ? `<small class="voyp-kicker">${esc(page.kicker)}</small>` : ""}${present(page.title) ? `<h1>${esc(page.title)}</h1>` : ""}${present(page.deck) ? `<p class="voyp-lead">${esc(page.deck).replace(/\n/g, "<br>")}</p>` : ""}</header>`;
  }
  function logos(block) {
    const sources = [block.logoUrl, block.secondaryLogoUrl].map(imageUrl).filter(Boolean);
    return sources.length ? `<div class="voyp-partner-logos">${sources.map((url, index) => `<img src="${esc(url)}" alt="${index === 0 ? esc(block.title || "") : ""}" loading="eager" decoding="async">`).join("")}</div>` : "";
  }
  function valueText(value) {
    if (value === null || value === undefined) return "";
    return ["string", "number", "boolean"].includes(typeof value) ? text(value) : "";
  }
  function details(block) {
    const entries = Object.entries(factLabels).filter(([key]) => present(block[key])).map(([key, label]) => [label, block[key]]);
    return entries.length ? `<dl class="voyp-facts">${entries.map(([label, value]) => `<div><dt>${esc(label)}</dt><dd>${esc(valueText(value)).replace(/\n/g, "<br>")}</dd></div>`).join("")}</dl>` : "";
  }
  function blockMarkup(block, index, options = {}) {
    const title = present(block.title) ? (options.contents && action(block)
      ? control(block, block.title, "voyp-content-link") : `<h3>${esc(block.title)}</h3>`) : "";
    return `<section class="voyp-card" data-voy-block="${index}" data-voy-content>${media(block.imageUrl, block, "voyp-card-image", block.imageAlt || block.alt || "")}${logos(block)}${present(block.kicker) ? `<small>${esc(block.kicker)}</small>` : ""}${present(block.meta) ? `<small class="voyp-item-meta">${esc(block.meta)}</small>` : ""}${title}${copy(block.subtitle, "voyp-card-subtitle")}${copy(block.body, "voyp-card-body")}${present(block.price) ? `<p class="voyp-price">${esc(block.price)}</p>` : ""}${details(block)}${media(block.secondaryImageUrl, block, "voyp-card-secondary", block.imageAlt || block.alt || "")}${present(block.imageCredit) ? `<small class="voyp-image-credit">${esc(block.imageCredit)}</small>` : ""}${control(blockActionItem(block, options.page || {}))}</section>`;
  }
  function blocksMarkup(page) {
    const rows = parseBlocks(page.blocks);
    return rows.length ? `<div class="voyp-blocks">${rows.map((row, index) => blockMarkup(row, index, { contents: page.template === "contents", page })).join("")}</div>` : "";
  }
  function footer(page) {
    return `<footer class="voyp-footer">${present(page.footerText) ? `<span>${esc(page.footerText)}</span>` : ""}${present(page.imageCredit) ? `<span class="voyp-image-credit">${esc(page.imageCredit)}</span>` : ""}${present(page.pageNo) ? `<b>${esc(page.pageNo)}</b>` : ""}</footer>`;
  }
  function pageEnd(page) {
    return `${media(page.secondaryImageUrl, page, "voyp-editorial-secondary", page.secondaryImageAlt || page.imageAlt || "")}${present(page.destination) ? `<p class="voyp-destination" data-voy-content>${esc(page.destination)}</p>` : ""}${control(page, page.ctaLabel || page.cta, "voyp-cta", false)}`;
  }
  function renderPage(input = {}, issueInput = {}) {
    const page = object(input), issue = object(issueInput);
    const template = templates.has(page.template) ? page.template : "feature";
    const overlay = ["cover", "section-opener", "nightlife", "back-cover", "advertisement", "spread-left", "spread-right"].includes(template);
    const hero = media(page.imageUrl, page, "voyp-hero", page.imageAlt || "");
    const disclosure = template === "advertisement" ? '<p class="voyp-ad-disclosure" data-voy-content>Advertisement</p>' : "";
    const flow = `${disclosure}${heading(page)}${copy(page.body)}${blocksMarkup(page)}${pageEnd(page)}${template === "cover" && present(issue.edition) ? `<p class="voyp-edition" data-voy-content>${esc(issue.edition)}</p>` : ""}`;
    return `<section class="voyp voyp-rendered voyp-${template}${overlay ? " voyp-overlay" : ""}" data-voy-template="${esc(template)}" ${vars(page)}><div class="voyp-frame">${hero}<div class="voyp-flow">${flow}</div></div>${footer(page)}</section>`;
  }
  function renderArticle(input = {}, issueInput = {}) {
    const page = object(input), issue = object(issueInput);
    const template = templates.has(page.template) ? page.template : "feature";
    return `<article class="voy-article" data-voy-template="${esc(template)}" ${vars(page)}>${present(issue.edition) ? `<p class="voyp-edition">${esc(issue.edition)}</p>` : ""}${template === "advertisement" ? '<p class="voyp-ad-disclosure">Advertisement</p>' : ""}${heading(page)}${media(page.imageUrl, page, "voyp-article-image", page.imageAlt || "")}${copy(page.body)}${blocksMarkup(page)}${pageEnd(page)}${footer(page)}</article>`;
  }
  function pageText(input = {}) {
    const page = object(input);
    const fields = [page.kicker, page.title, page.deck, page.body, page.destination, page.imageCredit, page.footerText, page.ctaLabel];
    for (const block of parseBlocks(page.blocks)) for (const [key, value] of Object.entries(block)) {
      if (blockRendered.has(key) && !recordFields.has(key) && !/url|imagefit|imageposition|target_?page|pagetarget|^page(no)?$/i.test(key)) fields.push(valueText(value));
    }
    return fields.filter(present).join("\n");
  }
  function validatePage(input = {}) {
    const page = object(input), errors = [], warnings = [];
    if (!present(page.title)) errors.push("Add a page title.");
    if (present(page.template) && !templates.has(page.template)) errors.push("Select a supported page template.");
    let rawBlocks = page.blocks;
    if (typeof rawBlocks === "string") { try { rawBlocks = JSON.parse(rawBlocks); } catch (_) { rawBlocks = null; } }
    if (present(page.blocks) && (!Array.isArray(rawBlocks) || rawBlocks.some(row => !row || typeof row !== "object" || Array.isArray(row)))) errors.push("Template items must be an array of objects.");
    const check = (item, prefix) => {
      for (const key of ["imageUrl", "secondaryImageUrl", "logoUrl", "secondaryLogoUrl"]) if (present(item[key]) && !imageUrl(item[key])) warnings.push(`${prefix}: an image URL is invalid and will not be displayed.`);
      const label = item.ctaLabel || item.cta;
      const actionable = item === page ? item : blockActionItem(item, page);
      const hasTarget = hasActionTarget(actionable, item !== page);
      if (hasTarget && !action(actionable, item !== page)) errors.push(`${prefix}: enter a valid link or positive target page number.`);
      if (present(label) && !hasTarget) warnings.push(`${prefix}: add a target to display the button.`);
      if (hasTarget && !present(label) && !(page.template === "contents" && item !== page && present(item.title))) warnings.push(`${prefix}: add a label to display the button.`);
    };
    check(page, "Page");
    parseBlocks(page.blocks).forEach((item, index) => check(item, `Item ${index + 1}`));
    if (!present(page.body) && !parseBlocks(page.blocks).length && !present(page.deck)) warnings.push("This page has no authored text beyond its heading.");
    return { valid: errors.length === 0, errors, warnings };
  }
  // A spread uses two individually addressable pages. An even-numbered left
  // page and its following odd-numbered right page share a panoramic hero.
  function validateSpread(input, issuePages = []) {
    const page = object(input);
    if (!["spread-left", "spread-right"].includes(page.template)) return null;
    const invalid = message => ({ valid: false, message, pages: [] });
    const number = Number(page.pageNo);
    const leftNo = page.template === "spread-left" ? number : number - 1;
    if (!Number.isInteger(leftNo) || leftNo < 2 || leftNo % 2 !== 0 || leftNo + 1 > 500) {
      return invalid("A spread starts on an even-numbered left page (2, 4, 6…) and continues on the following odd page.");
    }
    const peers = (Array.isArray(issuePages) ? issuePages : []).filter(row => row && row.issueId === page.issueId && row.pageId !== page.pageId);
    const rows = [...peers, page];
    const left = rows.filter(row => Number(row.pageNo) === leftNo);
    const right = rows.filter(row => Number(row.pageNo) === leftNo + 1);
    if (left.length !== 1 || right.length !== 1 || left[0].template !== "spread-left" || right[0].template !== "spread-right") {
      return invalid("Add the matching Spread — Left and Spread — Right pages, with consecutive unique page numbers.");
    }
    const hero = imageUrl(left[0].imageUrl), other = imageUrl(right[0].imageUrl);
    const position = value => /^[a-z0-9.% -]{1,60}$/i.test(text(value).trim()) ? text(value).trim().toLowerCase() : "center center";
    if (!hero || hero !== other || (left[0].imageFit || "cover") !== "cover" || (right[0].imageFit || "cover") !== "cover" ||
        position(left[0].imagePosition) !== position(right[0].imagePosition)) {
      return invalid("Use the same HTTPS panoramic hero image, cover fit and image position on both facing pages.");
    }
    return { valid: true, message: "Facing pages match. The preview joins their panoramic image; each page keeps its own text.", pages: [left[0], right[0]] };
  }
  function measureOverflow(container) {
    const page = container?.matches?.(".voyp-rendered") ? container : container?.querySelector?.(".voyp-rendered");
    if (!page) return null;
    const box = page.getBoundingClientRect();
    if (!box.width || !box.height) return null;
    const foot = page.querySelector(".voyp-footer")?.getBoundingClientRect();
    const bottom = foot?.height ? foot.top : box.bottom;
    if (page.scrollWidth > page.clientWidth + 1 || page.scrollHeight > page.clientHeight + 1) return true;
    return [...page.querySelectorAll("[data-voy-content], .voyp-editorial-secondary, .voyp-cta")].some(node => {
      const rect = node.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0 && (rect.top < box.top - 1 || rect.bottom > bottom + 1 || rect.left < box.left - 1 || rect.right > box.right + 1);
    });
  }
  global.SKANDI_VOY_RENDERER = Object.freeze({ renderPage, renderArticle, pageText, validatePage, validateSpread, measureOverflow, templateIds });
})(window);
