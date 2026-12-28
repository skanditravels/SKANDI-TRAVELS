(() => {
"use strict";
const SOURCE = "SKANDI_MEDIA_CONTROL", PARENT = "SKANDI_WIX_PARENT";
const $ = id => document.getElementById(id);
const find = selector => document.querySelector(selector);
const esc = value => String(value ?? "").replace(/[&<>"']/g, ch => ({"&":"&amp;", "<":"&lt;", ">":"&gt;", "\"":"&quot;", "'":"&#39;"}[ch]));
const asArray = value => Array.isArray(value) ? value : [];
const PAGE_SIZE = 24;
const media = {
  assets: [], locations: new Map(), selected: new Set(), query: "", location: "", type: "", access: "",
  sort: "name", view:"list", collection:"", orientation:"", scope:"", favorites:new Set(), libraryPage: 0, pickerPage: 0, pickerLocation: "", pickerQuery: "", target: "",
  roots: [], canWrite: false, legacy: false, cycle: 0, loaded: false, loading: false, error: "", notice: "", busy: false
};
try { media.favorites = new Set(JSON.parse(localStorage.getItem("skandi-dam-device-favorites")||"[]")); } catch (_) {}
const requests = new Map();
let serial = 0, pickerTrigger, detailTrigger;

function request(action, response, input = {}, legacyMatch = null) {
  const id = `media-${Date.now()}-${++serial}`;
  const payload = {...input, requestId: input.requestId || id, clientRequestId: id};
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      requests.delete(id);
      reject(new Error("The request timed out. Refresh the library and try again."));
    }, 30000);
    requests.set(id, {action, response, resolve, reject, timer, legacyMatch, backendId:input.requestId});
    window.parent.postMessage({source: SOURCE, type: action, payload}, "*");
  });
}
window.addEventListener("message", event => {
  const m = event.data || {}, p = m.payload || {};
  if (event.source !== window.parent || m.source !== PARENT) return;
  let id = p.clientRequestId || p.requestId;
  let pending = requests.get(id);
  if (!pending && media.legacy) {
    const prior = [...requests].find(([,entry]) => id ?
      entry.action === p.action && entry.backendId === id :
      entry.response === m.type && entry.legacyMatch?.(p));
    if (prior) [id,pending] = prior;
  }
  if (!pending) return;
  const failed = ["VOY_ADMIN_ERROR","MEDIA_CONTROL_ERROR"].includes(m.type) && p.action === pending.action;
  if (!failed && m.type !== pending.response) return;
  clearTimeout(pending.timer);
  requests.delete(id);
  if (failed || p.ok === false) pending.reject(new Error(p.error?.message || p.message || "The Asset Library request failed."));
  else pending.resolve(p);
});

const byName = (a, b) => a.name.localeCompare(b.name, undefined, {numeric: true}) || a.assetId.localeCompare(b.assetId);
const subfolders = value => String(value || "").split("/").map(part => part.trim()).filter(Boolean);
const locationOf = a => [a.libraryRoot, a.libraryFolder, ...subfolders(a.librarySubfolder)].filter(Boolean);
const pathKey = parts => JSON.stringify(parts);
const pathLabel = parts => parts.join(" / ");
const shortPath = parts => parts.length > 3 ? pathLabel([parts[0], "…", ...parts.slice(-2)]) : pathLabel(parts);
const validPart = part => !!part && !/[\\/\x00-\x1f]/.test(part) && ![".",".."].includes(part);
const safeUrl = value => /^https?:\/\//i.test(String(value || "")) ? String(value) : "";
function normalizeAsset(a = {}) {
  const isPublic = a.public === true || a.visibility === "PUBLIC";
  const isImage = a.isImage === true || a.assetType === "IMAGE" || String(a.mimeType || "").startsWith("image/");
  return {
    ...a, assetId: String(a.id || a.assetId || ""), public: isPublic, isImage,
    url: isPublic ? safeUrl(a.publicUrl || a.previewUrl || a.imageUrl || a.url || a.readUrl) : "",
    name: String(a.displayName || a.name || a.originalName || a.assetCode || "Untitled file"),
    type: a.assetType || (isImage ? "IMAGE" : "OTHER"),
    size: Number(a.sizeBytes ?? a.size ?? 0), location: locationOf(a)
  };
}
const assetById = id => media.assets.find(a => a.assetId === id);
const usable = a => !!(a?.public && a.isImage && a.url);
const canUpload = () => media.canWrite || media.legacy;
const bytes = size => size >= 1048576 ? `${(size / 1048576).toFixed(1)} MB` :
  size >= 1024 ? `${Math.round(size / 1024)} KB` : `${size} B`;

function updateIndex(rows) {
  const counts=new Map();const duplicateKey=a=>a.sha256?"SHA:"+a.sha256:a.legacyEtag&&a.sizeBytes?"LEG:"+a.legacyEtag+":"+a.sizeBytes:"";
  for(const a of rows){const k=duplicateKey(a);if(k)counts.set(k,(counts.get(k)||0)+1)}
  media.assets = rows.map(a=>({...a,isKnownDuplicate:!!duplicateKey(a)&&counts.get(duplicateKey(a))>1,duplicateCount:counts.get(duplicateKey(a))||1}));rows=media.assets;
  const locations = new Map(media.roots.map(root=>[pathKey([root]),[root]]));
  for (const a of rows) {
    for (let depth = 1; depth <= a.location.length; depth++) {
      const parts = a.location.slice(0, depth);
      locations.set(pathKey(parts), parts);
    }
  }
  media.locations = new Map([...locations].sort(([,a],[,b]) => pathLabel(a).localeCompare(pathLabel(b))));
  for (const id of media.selected) {
    if (!assetById(id)) media.selected.delete(id);
  }
  if (!locations.has(media.location)) media.location = "";
  if (!locations.has(media.pickerLocation)) media.pickerLocation = "";
  document.dispatchEvent(new CustomEvent("SKANDI_MEDIA_LIBRARY_UPDATED", {detail: rows}));
}
async function requestMedia(force = false, trigger = null) {
  if (!force && (media.loaded || media.loading)) return;
  const cycle = ++media.cycle, rows = new Map();
  media.loading = true;
  media.error = "";
  media.errorAnchor = trigger;
  renderViews();
  try {
    let offset = 0, organization;
    for (;;) {
      const result = await request("VOY_MEDIA_LIBRARY_REQUEST","VOY_MEDIA_LIBRARY_RESULT",{offset, limit: 250, workspace: true});
      if (cycle !== media.cycle) return;
      if (!Array.isArray(result.assets)) throw new Error("The Asset Library returned an incomplete list.");
      const priorSize = rows.size;
      for (const row of result.assets) {
        const asset = normalizeAsset(row);
        if (asset.assetId) rows.set(asset.assetId, asset);
      }
      organization = result.organization || organization;
      if (result.hasMore !== true) break;
      const next = Number(result.nextOffset);
      if (!Number.isSafeInteger(next) || next <= offset || rows.size === priorSize) {
        throw new Error("The Asset Library could not load every page. Refresh and try again.");
      }
      offset = next;
    }
    media.loaded = true;
    media.canWrite = organization?.canWrite === true;
    // The receiver can load the new embed before the Wix controller is published.
    // Retain the original signed upload and preview flows during that interval.
    media.legacy = !organization;
    media.roots = organization ? asArray(organization.roots) :
      [...new Set(["SKANDI","VOY",...[...rows.values()].map(a => a.libraryRoot).filter(Boolean)])].sort();
    updateIndex([...rows.values()]);
  } catch (error) {
    if (cycle === media.cycle) media.error = error.message;
  } finally {
    if (cycle === media.cycle) {
      media.loading = false;
      renderViews();
    }
  }
}

function folderOptions(picked, selection = false) {
  const options = [...media.locations].filter(([,parts]) => !selection ||
    (parts.length >= 2 && media.roots.includes(parts[0]) && parts.slice(1).every(validPart)));
  return `<option value="">${selection ? "Choose a folder" : "All folders"}</option>` +
    options.map(([key,parts]) => `<option value="${esc(key)}" ${key === picked ? "selected" : ""}>${esc(pathLabel(parts))}</option>`).join("");
}
function damSearchText(v){return String(v??"").normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim()}
function filteredAssets(picker) {
  const query = (picker ? media.pickerQuery : media.query).trim().toLowerCase();
  const path = media.locations.get(picker ? media.pickerLocation : media.location) || [];
  const searching=!!query;
  const filtered = media.assets.filter(a => {
    if (picker && !usable(a)) return false;
    if (!picker && ((media.type && a.type !== media.type) || (media.access && a.visibility !== media.access))) return false;
    if (!path.every((part,i) => a.location[i] === part)) return false;
    if (!picker&&path.length&&!searching&&a.location.length!==path.length) return false;
    if(!picker&&((media.collection&&!asArray(a.collections||[a.libraryRoot]).includes(media.collection))||(media.orientation&&a.orientation!==media.orientation)||(media.scope==="favorites"&&!media.favorites.has(a.assetId))||(media.scope==="untagged"&&asArray(a.tags).length)||(media.scope==="duplicates"&&!a.isKnownDuplicate)))return false;
    const hay=damSearchText([a.name,a.originalName,a.assetCode,a.mimeType,pathLabel(a.location),a.category,a.brand,a.system,a.altText,a.caption,...asArray(a.tags),...asArray(a.collections),...asArray(a.relatedInventory).flatMap(x=>[x.name,x.code,x.type])].join(" "));
    return damSearchText(query).split(/\s+/).filter(Boolean).every(term=>hay.includes(term));
  });
  return filtered.sort((a,b) => !picker && media.sort === "recent" ?
    String(b.createdAt || "").localeCompare(String(a.createdAt || "")) || byName(a,b) :
    !picker&&media.sort==="modified"?String(b.updatedAt||"").localeCompare(String(a.updatedAt||""))||byName(a,b):
    !picker&&media.sort==="size"?b.size-a.size||byName(a,b):byName(a,b));
}
function mediaCard(a, picker) {
  const id = esc(a.assetId), name = esc(a.name), path = esc(pathLabel(a.location));
  const selected = media.selected.has(a.assetId);
  return `<article class="sk-media-card" data-asset-id="${id}" data-selected="${selected}">
    <div class="sk-media-thumb">
      <span>${esc(a.extension?.toUpperCase() || a.type)}</span>
      ${a.isImage && a.url ? `<img src="${esc(a.url)}" loading="lazy" decoding="async" alt="">` : ""}
    </div>
    <div class="sk-media-card-body">
      <div class="sk-media-card-title" title="${name}">${name}</div>
      ${a.location.length && !picker ? `<button type="button" class="sk-media-path" data-sk-media-path="${esc(pathKey(a.location))}" title="${path}" aria-label="Browse ${path}">${esc(shortPath(a.location))}</button>` :
        `<div class="sk-media-card-location" title="${path}">${esc(shortPath(a.location))}</div>`}
      ${a.relatedInventory?.length?`<div class="sk-media-card-location" title="${esc(a.relatedInventory.map(x=>x.name+" ("+x.code+")").join(" · "))}">${esc(a.relatedInventory.slice(0,2).map(x=>x.name).join(" · "))}</div>`:""}
      <div class="sk-media-card-meta">${a.public ? "Public" : "Private"} · ${esc(a.type.toLowerCase())}${a.size ? ` · ${bytes(a.size)}` : ""}</div>
      <div class="sk-media-card-actions">
        <button type="button" class="btn" aria-pressed="${media.favorites.has(a.assetId)}" data-sk-media-favorite="${id}" aria-label="Toggle device favorite">${media.favorites.has(a.assetId)?"★":"☆"}</button>
        <button type="button" class="btn" data-sk-media-preview="${id}" aria-label="Preview ${name}">Preview</button>
        ${picker ? `<button type="button" class="btn primary" data-sk-media-use="${id}">Use image</button>` :
          media.canWrite ? `<button type="button" class="btn" data-sk-media-edit="${id}" ${a.updatedAt ? "" : "disabled"} aria-label="Organize ${name}">Organize</button>` : ""}
      </div>
    </div>
    ${!picker && media.canWrite ? `<label class="sk-media-check"><input type="checkbox" data-sk-media-select="${id}" aria-label="Select ${name}" ${selected ? "checked" : ""} ${a.updatedAt ? "" : "disabled"}></label>` : ""}
  </article>`;
}
// Explorer paths are logical metadata; never derive them from physical object keys.
function explorerChildren(locations,parts){
  return [...locations.values()].filter(path=>path.length===parts.length+1&&parts.every((part,i)=>part===path[i]));
}
function explorerDescendants(assets,parts){
  return assets.filter(a=>parts.every((part,i)=>part===a.location[i]));
}
function renderExplorer(){
  const host=find("[data-sk-explorer-nav]");if(!host)return;
  const parts=media.locations.get(media.location)||[];
  const crumbs=[[],...parts.map((_,i)=>parts.slice(0,i+1))];
  const children=explorerChildren(media.locations,parts);
  host.innerHTML=`<nav class="sk-explorer-crumbs" aria-label="Folder path">${crumbs.map((path,i)=>`<button type="button" class="btn" data-sk-explorer-path="${esc(path.length?pathKey(path):"root")}" ${i===crumbs.length-1?'aria-current="location"':""}>${esc(path.at(-1)||"All files")}</button>`).join('<span aria-hidden="true">/</span>')}</nav>
    ${children.length?`<div class="sk-explorer-folders">${children.map(path=>`<button type="button" class="sk-explorer-folder" data-sk-explorer-path="${esc(pathKey(path))}"><span aria-hidden="true">▰</span><b>${esc(path.at(-1))}</b><small>${explorerDescendants(media.assets,path).length} files</small></button>`).join("")}</div>`:""}
    ${media.canWrite&&parts.length>=2&&media.loaded&&!media.loading&&!media.error?`<button type="button" class="btn" data-sk-explorer-rename-folder>Rename / move folder</button>`:""}
    <p class="sk-media-note">${media.query.trim()?"Search includes files inside subfolders.":parts.length?"Files in this folder. Open a subfolder above.":"All files. Open a folder above to browse by location."}</p>`;
}
function explorerRow(a){
  const id=esc(a.assetId),name=esc(a.name);
  return `<article class="sk-media-card sk-explorer-row" data-asset-id="${id}" data-selected="${media.selected.has(a.assetId)}">
    ${media.canWrite?`<label><input type="checkbox" data-sk-media-select="${id}" aria-label="Select ${name}" ${media.selected.has(a.assetId)?"checked":""} ${a.updatedAt?"":"disabled"}></label>`:'<span aria-hidden="true"></span>'}
    <div class="sk-explorer-file"><button type="button" class="sk-explorer-name" data-sk-media-preview="${id}">${name}</button><small>${esc(a.extension?.toUpperCase()||a.type)} · ${esc(pathLabel(a.location))}</small></div>
    <small>${esc(bytes(a.size))}</small><small>${esc(String(a.updatedAt||"").slice(0,10)||"—")}</small><small>${a.public?"Public":"Private"}</small>
    <div class="sk-explorer-actions"><button type="button" class="btn" data-sk-media-preview="${id}">Open</button>${media.canWrite&&a.updatedAt?`<button type="button" class="btn" data-sk-explorer-rename="${id}">Rename</button><button type="button" class="btn" data-sk-media-edit="${id}">Move / details</button>`:""}</div>
  </article>`;
}
function renderPage(picker) {
  const host = picker ? $("skMediaPickerGrid") : find("[data-sk-media-assets]");
  if (!host) return;
  const pageKey = picker ? "pickerPage" : "libraryPage";
  const rows = filteredAssets(picker), last = Math.max(0, Math.ceil(rows.length / PAGE_SIZE) - 1);
  const page = media[pageKey] = Math.min(last, Math.max(0, media[pageKey]));
  const start = page * PAGE_SIZE, items = rows.slice(start, start + PAGE_SIZE);
  const empty = media.loading ? "Loading assets…" : media.error && !media.loaded ? "Assets could not be loaded." :
    picker ? "No public images match this view." : "No assets match this view.";
  if(!picker){renderExplorer();host.classList.toggle("sk-explorer-list",media.view==="list");}
  host.innerHTML = items.length ? items.map(a => !picker&&media.view==="list"?explorerRow(a):mediaCard(a,picker)).join("") : `<div class="empty">${empty}</div>`;
  const count = picker ? $("skMediaPickerCount") : find("[data-sk-media-count]");
  count.textContent = rows.length ? `${start + 1}–${start + items.length} of ${rows.length}` : media.loading ? "" : "0 assets";
  const back = picker ? $("skMediaPickerPrev") : find("[data-sk-media-prev]");
  const next = picker ? $("skMediaPickerNext") : find("[data-sk-media-next]");
  back.disabled = page === 0;
  next.disabled = page >= last;
}
function renderSelection() {
  const clear = find("[data-sk-media-clear]"), move = find("[data-sk-media-move]");
  if (!move) return;
  find("[data-sk-media-selection]").hidden = !media.canWrite;
  move.textContent = media.selected.size ? `Move ${media.selected.size} selected` : "Move selected";
  move.disabled = clear.disabled = media.selected.size === 0;
  const rename=find("[data-sk-explorer-bulk-rename]");if(rename)rename.disabled=!media.selected.size;
  const page = [...document.querySelectorAll("[data-sk-media-select]:enabled")];
  const selectPage = find("[data-sk-media-select-page]");
  selectPage.disabled = !page.length;
  selectPage.textContent = page.length && page.every(input => input.checked) ? "Deselect page" : "Select page";
}
function renderViews() {
  const main = find("[data-sk-media-folder]"), picker = $("skMediaBucketFilter");
  const view=find("[data-sk-explorer-view]");if(view)view.value=media.view;
  if (main) main.innerHTML = folderOptions(media.location);
  if (picker) picker.innerHTML = folderOptions(media.pickerLocation);
  const collection=find("[data-sk-dam-collection]");if(collection){const options=[...new Set(media.assets.flatMap(a=>asArray(a.collections||[a.libraryRoot])).filter(Boolean))].sort();collection.innerHTML='<option value="">All collections</option>'+options.map(v=>`<option value="${esc(v)}" ${v===media.collection?"selected":""}>${esc(v)}</option>`).join("");}
  renderPage(false);
  if ($("skMediaPicker").open) renderPage(true);
  renderSelection();
  const upload = find("[data-sk-media-upload='library']");
  if (upload) upload.disabled = !canUpload();
  $("skMediaUpload").disabled = !canUpload();
  const status = find("[data-sk-media-status]");
  if (status) status.textContent = media.loading ? "Refreshing asset library…" : media.notice;
  for (const alert of document.querySelectorAll("[data-sk-media-error]")) alert.remove();
  if (media.error) {
    const alert = document.createElement("span");
    alert.className = "mc-inline-error";
    alert.dataset.skMediaError = "";
    alert.setAttribute("role","alert");
    alert.textContent = media.error;
    const anchor = media.errorAnchor?.isConnected ? media.errorAnchor :
      $("skMediaPicker").open ? $("skMediaRefresh") : find("[data-sk-media-refresh]");
    anchor?.after(alert);
  }
}

function showDialog(dialog) {
  if (dialog.open) return;
  if (typeof dialog.showModal === "function") dialog.showModal();
  else dialog.open = true;
}
function closeDialog(dialog, trigger) {
  if (typeof dialog.close === "function") dialog.close();
  else dialog.open = false;
  if (trigger?.isConnected) trigger.focus();
}
const closePicker = () => closeDialog($("skMediaPicker"), pickerTrigger);
function openPicker(trigger) {
  pickerTrigger = trigger;
  media.target = trigger.dataset.skMediaChoose;
  media.pickerQuery = "";
  media.pickerLocation = "";
  media.pickerPage = 0;
  $("skMediaQuery").value = "";
  showDialog($("skMediaPicker"));
  renderViews();
  $("skMediaQuery").focus();
  void requestMedia();
}
const detail = () => $("skMediaDetails");
const detailStatus = text => { $("skMediaDetailStatus").textContent = text; };
function openDetail(trigger, title, content) {
  detailTrigger = trigger;
  $("skMediaDetailTitle").textContent = title;
  $("skMediaDetailBody").innerHTML = content;
  detailStatus("");
  showDialog(detail());
  $("skMediaDetailBody").querySelector("input,select,a")?.focus();
}
function closeDetail() {
  if (media.busy) return;
  closeDialog(detail(), detailTrigger?.isConnected ? detailTrigger :
    find("[data-sk-media-library-query]"));
  $("skMediaDetailBody").replaceChildren();
  detailStatus("");
}

function destinationFields(location, keepAllowed, defaultFolder = "") {
  const parts = media.locations.get(location) || [];
  const selected = parts.length >= 2 && parts.slice(1).every(validPart) ? location : "";
  const newFolder = !keepAllowed && !selected && !!defaultFolder;
  const roots = media.roots.map(root => `<option ${root === (parts[0] || "SKANDI") ? "selected" : ""}>${esc(root)}</option>`).join("");
  return `<label>Destination<select name="destinationMode">
      ${keepAllowed ? '<option value="keep">Keep current folder</option>' : ""}
      <option value="existing">Use an existing folder</option>
      <option value="new" ${newFolder ? "selected" : ""}>Create a folder</option>
    </select></label>
    <label data-media-destination="existing" ${keepAllowed || newFolder ? "hidden" : ""}>Folder<select name="existing">${folderOptions(selected,true)}</select></label>
    <div class="sk-media-destination" data-media-destination="new" ${newFolder ? "" : "hidden"}>
      <label>Collection<select name="libraryRoot">${roots}</select></label>
      <label>Folder<input name="libraryFolder" maxlength="240" value="${esc(selected ? parts[1] : defaultFolder)}"></label>
      <label>Subfolders (optional)<input name="librarySubfolder" maxlength="500" placeholder="Separate levels with /"></label>
    </div>`;
}
function readDestination(form) {
  const fields = form.elements, mode = fields.destinationMode.value;
  if (mode === "keep") return null;
  const parts = mode === "existing" ? media.locations.get(fields.existing.value) || [] :
    [fields.libraryRoot.value, fields.libraryFolder.value.trim(), ...subfolders(fields.librarySubfolder.value)];
  if (parts.length < 2 || !media.roots.includes(parts[0]) || !parts.slice(1).every(validPart) ||
      pathLabel(parts.slice(2)).length > 500) {
    throw new Error("Choose a folder or enter a valid folder name and subfolders.");
  }
  return {libraryRoot: parts[0], libraryFolder: parts[1], librarySubfolder: pathLabel(parts.slice(2))};
}
function setBusy(form, busy) {
  media.busy = busy;
  form.querySelector("fieldset").disabled = busy;
  $("skMediaDetailClose").disabled = busy;
  form.setAttribute("aria-busy",String(busy));
}
function openOrganize(trigger, list) {
  if (!media.canWrite || !list.length) return;
  const single = list.length === 1 ? list[0] : null;
  const place = single ? pathKey(single.location) : media.location;
  openDetail(trigger, single ? "Asset details & metadata" : `Edit ${list.length} assets`, `<form><fieldset>
    ${single ? `<label>Display name<input name="displayName" maxlength="300" required value="${esc(single.name)}"></label>
      <p class="sk-media-note">${esc(pathLabel(single.location))}</p>` : ""}
    ${single ? `<label>Subject / category<input name="category" value="${esc(single.category||"")}"></label><label>Tags (comma separated)<input name="tags" value="${esc(asArray(single.tags).join(", "))}"></label><label>Alternative text<input name="altText" value="${esc(single.altText||"")}"></label><label>Caption<input name="caption" value="${esc(single.caption||"")}"></label><label>Credit (not permission)<input name="credit" value="${esc(single.credit||"")}"></label>${single.isImage&&single.url?`<img class="sk-media-preview-image" data-dam-measure src="${esc(single.url)}" alt=""><p data-dam-size></p>`:""}`:`<label>Subject / category (blank = unchanged)<input name="category"></label><label>Add tags (comma separated)<input name="tags"></label>`}
    ${single?`<details><summary>Registered usage</summary><div data-dam-usage><button type="button" class="btn" data-dam-load-usage>Load usage</button><p class="sk-media-note">Registered references only; historical URL use may not be recorded.</p></div></details>`:""}
    <p class="sk-media-note">Use collection:Name tags for additional virtual collections.</p>
    ${destinationFields(place,true)}
    <p class="sk-media-note">Existing links to these files will still work.</p>
    <button type="submit" class="btn primary">${single ? "Save changes" : "Move selected"}</button>
  </fieldset></form>`);
  const form = detail().querySelector("form");
  const usageButton=form.querySelector("[data-dam-load-usage]");if(usageButton)usageButton.addEventListener("click",async()=>{usageButton.disabled=true;try{const result=await request("MEDIA_CONTROL_ASSET_DETAILS","MEDIA_CONTROL_ASSET_DETAILS_RESULT",{assetId:single.assetId});if(!form.isConnected)return;if(result.asset?.id!==single.assetId)throw new Error("Asset details response did not match.");const target=form.querySelector("[data-dam-usage]");target.innerHTML=result.usageVisible?`<p>${result.usages.length}${result.usageTruncated?"+":""} registered references</p>${result.usages.map(u=>`<p>${esc(u.system)} · ${esc(u.record_type||"General")} · ${esc(u.usage_role||u.field_name||"Asset")}</p>`).join("")}`:"Usage access is restricted.";}catch(e){if(form.isConnected){detailStatus(e.message);usageButton.disabled=false;}}});
  const measure=form.querySelector("[data-dam-measure]");if(measure){const show=()=>{form.querySelector("[data-dam-size]").textContent=measure.naturalWidth?`${measure.naturalWidth} × ${measure.naturalHeight} px`:"Dimensions unavailable";};measure.addEventListener("load",show);if(measure.complete)show();}
  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (media.busy) return;
    try {
      const location = readDestination(form);
      const displayName = single ? form.elements.displayName.value.trim() : undefined;
      if (single && !displayName) throw new Error("Enter a display name.");
      const tags=form.elements.tags.value.split(",").map(x=>x.trim()).filter(Boolean),category=form.elements.category.value.trim();
      const image=form.querySelector("[data-dam-measure]");
      const meta=single?{category,tags,altText:form.elements.altText.value,caption:form.elements.caption.value,credit:form.elements.credit.value,...(image?.naturalWidth&&image?.naturalHeight?{widthPx:image.naturalWidth,heightPx:image.naturalHeight}:{})}:{};
      const assets = list.map(a => ({assetId: a.assetId, expectedUpdatedAt: a.updatedAt, ...(single ? {displayName,metadata:meta} : {metadata:{...(category?{category}:{}),...(tags.length?{tags:[...new Set([...asArray(a.tags),...tags])]}:{})}})}));
      setBusy(form,true);
      detailStatus("Saving…");
      const result = await request("MEDIA_CONTROL_ORGANIZE","MEDIA_CONTROL_ORGANIZED",{assets,location});
      if (!Array.isArray(result.assets) || !Array.isArray(result.failures) ||
          result.assets.length + result.failures.length !== list.length) throw new Error("The save could not be confirmed. Refresh the library.");
      const updated = new Map(result.assets.map(row => [row.id,normalizeAsset(row)]));
      updated.forEach((_,id) => media.selected.delete(id));
      updateIndex(media.assets.map(a => updated.has(a.assetId)?{...a,...updated.get(a.assetId)}:a));
      list = list.filter(a => !updated.has(a.assetId));
      media.notice = updated.size ? `${updated.size} ${updated.size === 1 ? "asset updated" : "assets updated"}.` : "";
      renderViews();
      setBusy(form,false);
      if (!list.length) { closeDetail(); return; }
      const changed = result.failures.some(f => ["ASSET_CHANGED_RELOAD","ASSET_NOT_FOUND"].includes(f.code));
      detailStatus(`${media.notice} ${list.length} could not be saved. ${changed ? "Close this window and refresh the library to load the current versions." : "Try saving the remaining assets again."}`.trim());
    } catch (error) {
      setBusy(form,false);
      detailStatus(error.message);
    }
  });
}

// Explicit rename-only action; no metadata edits or physical Storage changes.
function openRename(trigger,asset){
  if(!media.canWrite||!asset?.updatedAt)return;
  openDetail(trigger,"Rename file",`<form><fieldset><label>Name<input name="displayName" required maxlength="300" value="${esc(asset.name)}"></label><p class="sk-media-note">Existing links and file contents remain unchanged.</p><button class="btn primary" type="submit">Rename</button></fieldset></form>`);
  const form=detail().querySelector("form");
  form.addEventListener("submit",async event=>{
    event.preventDefault();if(media.busy)return;
    try{
      const displayName=form.elements.displayName.value.trim();if(!validPart(displayName)||displayName.length>300)throw Error("Enter a valid file name without folder separators.");
      setBusy(form,true);const result=await request("MEDIA_CONTROL_ORGANIZE","MEDIA_CONTROL_ORGANIZED",{assets:[{assetId:asset.assetId,expectedUpdatedAt:asset.updatedAt,displayName}]});
      if(result.assets?.length!==1||result.assets[0].id!==asset.assetId||result.failures?.length!==0)throw Error("Rename not confirmed. Refresh and review the file.");
      updateIndex(media.assets.map(a=>a.assetId===asset.assetId?{...a,...normalizeAsset(result.assets[0])}:a));media.notice="File renamed.";renderViews();setBusy(form,false);closeDetail();
    }catch(error){setBusy(form,false);detailStatus(error.message)}
  });
}
function bulkRenamePlan(assets,findText,replaceText,prefix,suffix){
  if(!findText&&!prefix&&!suffix)throw Error("Enter text to find, a prefix or a suffix.");
  return assets.map(asset=>{
    const name=asset.name;
    const dot=name.lastIndexOf(".");
    const hasExtension=dot>0&&asset.extension&&name.slice(dot+1).toLowerCase()===asset.extension.toLowerCase();
    const base=hasExtension?name.slice(0,dot):name;
    const nextBase=(prefix+(findText?base.split(findText).join(replaceText):base)+suffix).trim();
    if(!validPart(nextBase))throw Error("A proposed file name is invalid.");
    const next=nextBase+(hasExtension?name.slice(dot):"");
    if(!next.trim()||next.length>300||/[\\/\x00-\x1f]/.test(next))throw Error("A proposed file name is invalid.");
    return {assetId:asset.assetId,expectedUpdatedAt:asset.updatedAt,displayName:next,previousName:name};
  }).filter(row=>row.displayName!==row.previousName);
}
function openBulkRename(trigger){
  const assets=[...media.selected].map(assetById).filter(a=>a?.updatedAt);
  if(!media.canWrite||!assets.length)return;
  openDetail(trigger,"Rename selected files",`<form><fieldset><p class="sk-media-note">${assets.length} selected files. Only display names will change; extensions, original file contents and URLs are preserved.</p><label>Find text (case-sensitive)<input name="find"></label><label>Replace with<input name="replace"></label><label>Add prefix<input name="prefix"></label><label>Add suffix<input name="suffix"></label><div data-sk-rename-preview></div><button class="btn" type="button" data-sk-rename-review>Preview names</button><button class="btn primary" type="submit" disabled>Apply reviewed names</button></fieldset></form>`);
  const form=detail().querySelector("form");
  const preview=form.querySelector("[data-sk-rename-preview]");
  const apply=form.querySelector("[type=submit]");
  let plan=null;
  form.addEventListener("input",()=>{plan=null;apply.disabled=true;preview.textContent=""});
  form.querySelector("[data-sk-rename-review]").addEventListener("click",()=>{
    try{plan=bulkRenamePlan(assets,form.elements.find.value,form.elements.replace.value,form.elements.prefix.value,form.elements.suffix.value);preview.innerHTML=plan.length?`<ul>${plan.map(row=>`<li>${esc(row.previousName)} → ${esc(row.displayName)}</li>`).join("")}</ul>`:"No names would change.";apply.disabled=!plan.length;detailStatus("")}
    catch(error){plan=null;apply.disabled=true;detailStatus(error.message)}
  });
  form.addEventListener("submit",async event=>{
    event.preventDefault();if(!plan?.length||media.busy)return;
    try{
      setBusy(form,true);
      const result=await request("MEDIA_CONTROL_ORGANIZE","MEDIA_CONTROL_ORGANIZED",{assets:plan.map(({previousName,...row})=>row)});
      if(!Array.isArray(result.assets)||!Array.isArray(result.failures)||result.assets.length+result.failures.length!==plan.length)throw Error("Rename result could not be confirmed. Refresh before retrying.");
      const updates=new Map(result.assets.map(a=>[a.id,normalizeAsset(a)]));
      for(const id of updates.keys())media.selected.delete(id);
      updateIndex(media.assets.map(a=>updates.has(a.assetId)?{...a,...updates.get(a.assetId)}:a));
      media.notice=updates.size+" renamed; "+result.failures.length+" require review.";
      setBusy(form,false);closeDetail();renderViews();
    }catch(error){setBusy(form,false);plan=null;apply.disabled=true;detailStatus(error.message)}
  });
}
function folderMovePlan(assets,source,target){
  if(source.length<2||target.length<2||source.every((part,i)=>target[i]===part))throw Error("Choose a different destination outside this folder.");
  return explorerDescendants(assets,source).map(a=>{
    const parts=[...target,...a.location.slice(source.length)];
    if(parts.slice(1).some(p=>!validPart(p))||pathLabel(parts.slice(2)).length>500||parts[1].length>240)throw Error("A destination path is invalid or too long.");
    if(!a.updatedAt)throw Error("Refresh the library before moving this folder.");
    return {assetId:a.assetId,expectedUpdatedAt:a.updatedAt,location:{libraryRoot:parts[0],libraryFolder:parts[1],librarySubfolder:pathLabel(parts.slice(2))}};
  });
}
function openFolderMove(trigger){
  if(!media.canWrite||!media.loaded||media.loading||media.error)return;
  const source=media.locations.get(media.location)||[];
  if(source.length<2)return;
  const count=explorerDescendants(media.assets,source).length;
  if(!count)return;
  openDetail(trigger,"Rename / move folder",`<form><fieldset><p class="sk-media-note">${esc(pathLabel(source))} · ${count} files, including subfolders.</p><label>Destination collection<select name="root">${media.roots.map(root=>`<option ${root===source[0]?"selected":""}>${esc(root)}</option>`).join("")}</select></label><label>New folder path<input name="path" required maxlength="740" value="${esc(pathLabel(source.slice(1)))}"></label><p class="sk-media-note">Existing subfolder structure is preserved. Existing destination folders are not overwritten. Large moves are saved in batches; failures remain at their original location.</p><button class="btn primary" type="submit">Review and move</button></fieldset></form>`);
  const form=detail().querySelector("form");
  form.addEventListener("submit",async event=>{
    event.preventDefault();if(media.busy)return;
    try{
      const target=[form.elements.root.value,...form.elements.path.value.split("/").map(x=>x.trim())];
      if(!media.roots.includes(target[0])||target.slice(1).some(p=>!validPart(p)))throw Error("Enter a valid destination path.");
      if(media.locations.has(pathKey(target)))throw Error("Destination already exists. Choose a different name or move selected files individually.");
      const plan=folderMovePlan(media.assets,source,target);
      if(!plan.length||!confirm("Move "+plan.length+" files to "+pathLabel(target)+"? Existing links will be preserved."))return;
      setBusy(form,true);
      const groups=new Map();
      for(const item of plan){const key=JSON.stringify(item.location),group=groups.get(key)||{location:item.location,assets:[]};group.assets.push({assetId:item.assetId,expectedUpdatedAt:item.expectedUpdatedAt});groups.set(key,group)}
      let saved=0,failed=0,uncertain=false;
      for(const group of groups.values()){
        for(let i=0;i<group.assets.length;i+=24){
          const assets=group.assets.slice(i,i+24);
          detailStatus("Moving files… "+saved+" of "+plan.length+" confirmed.");
          try{
            const result=await request("MEDIA_CONTROL_ORGANIZE","MEDIA_CONTROL_ORGANIZED",{assets,location:group.location});
            if(!Array.isArray(result.assets)||!Array.isArray(result.failures)||result.assets.length+result.failures.length!==assets.length)throw Error("Unconfirmed batch");
            saved+=result.assets.length;failed+=result.failures.length;
          }catch(_){uncertain=true;break}
        }
        if(uncertain)break;
      }
      setBusy(form,false);
      media.notice=saved+" moved; "+failed+" reported failures"+(uncertain?"; an unconfirmed batch stopped the move. Refresh before retrying.":".");
      closeDetail();await requestMedia(true);
      if(media.locations.has(pathKey(target))){media.location=pathKey(target);media.libraryPage=0;renderViews()}
    }catch(error){setBusy(form,false);detailStatus(error.message)}
  });
}
function targetInput(target) {
  const fields = {"website:media":"webMediaUrl","website:mobile":"homeMobileAsset","issue:cover":"issueCoverImage","page:imageUrl":"pageImageUrl","page:secondaryImageUrl":"pageSecondaryImageUrl",
    "travelCard:imageUrl":"cardImageUrl","newsPost:heroImage":"newsPostImage"};
  if (fields[target]) return $(fields[target]);
  const block = target.match(/^block:(\d+):(imageUrl|logoUrl|secondaryLogoUrl)$/);
  return block ? find(`[data-block-index="${block[1]}"][data-block-field="${block[2]}"]`) : null;
}
function applyAsset(asset, input) {
  if (!usable(asset)) throw new Error("Choose a public image for this field.");
  if (!input?.isConnected) throw new Error("The image field has closed. Reopen it to choose this image.");
  input.value = asset.url;
  const actions = input.parentElement?.querySelector(".sk-media-field-actions");
  if (actions) {
    const thumb = actions.querySelector("img") || document.createElement("img");
    thumb.className = "sk-media-mini";
    thumb.src = asset.url;
    thumb.alt = "";
    actions.prepend(thumb);
  }
  input.dispatchEvent(new Event("input",{bubbles:true}));
  input.dispatchEvent(new Event("change",{bubbles:true}));
  closePicker();
}
async function uploadFile(file, location, visibility, target) {
  if (!file.size || !file.type) throw new Error("Choose a nonempty file with a supported format.");
  if (file.size > (visibility === "PUBLIC" ? 100 : 200) * 1024 * 1024) throw new Error("File exceeds the upload limit.");
  const digest = await crypto.subtle.digest("SHA-256",await file.arrayBuffer());
  const sha256 = Array.from(new Uint8Array(digest),b => b.toString(16).padStart(2,"0")).join("");
  const central = target === "library";
  const input = {...location, visibility, sha256, file:{name:file.name,type:file.type,size:file.size},
    displayName:file.name, brand:"SKANDI", system:central ? "MEDIA_CONTROL" : "VOY",
    contextRecordType:central ? "MEDIA_LIBRARY" : "MAGAZINE_MEDIA", fieldName:target};
  const prepare = options => request("VOY_MEDIA_UPLOAD_CREATE","VOY_MEDIA_UPLOAD_READY",{...input,...options});
  let ready = await prepare();
  if (ready.needsReview) {
    if (!confirm(`A legacy asset matches the size and type of ${file.name}. Upload this file anyway?`)) return {skipped:true};
    ready = await prepare({allowPossibleDuplicate:true});
  }
  if (ready.duplicate) {
    const existing = ready.exactDuplicates?.[0];
    if (!existing?.id) throw new Error("The matching asset could not be identified.");
    return {asset:normalizeAsset(existing),duplicate:true};
  }
  const signed = ready.upload;
  if (!ready.requestId || !safeUrl(signed?.signedUrl)) throw new Error("Upload authorization is incomplete.");
  const controller = new AbortController(), timer = setTimeout(() => controller.abort(),300000);
  try {
    const response = await fetch(signed.signedUrl,{method:"PUT",body:file,signal:controller.signal,
      headers:{"Content-Type":signed.contentType || file.type}});
    if (!response.ok) throw new Error(`Storage rejected this upload (${response.status}).`);
  } catch (error) {
    if (controller.signal.aborted) throw new Error("The file upload timed out.");
    throw error;
  } finally { clearTimeout(timer); }
  const result = await request("VOY_MEDIA_UPLOAD_FINALIZE","VOY_MEDIA_UPLOAD_COMPLETE",{requestId:ready.requestId},
    payload => payload.asset?.sha256 === sha256);
  if (!result.asset?.id) throw new Error("Storage received the file, but the library registration could not be confirmed.");
  return {asset:normalizeAsset(result.asset),duplicate:result.duplicate === true};
}
function openUpload(trigger, target) {
  if (!canUpload()) {
    media.error = media.loaded ? "Your staff account has read-only access to the Asset Library." : "Wait for the Asset Library to load before uploading.";
    media.errorAnchor = trigger;
    renderViews();
    return;
  }
  const central = target === "library", imageInput = central ? null : targetInput(target);
  openDetail(trigger,central ? "Upload files" : "Upload image",`<form><fieldset>
    <label>${central ? "Files (up to 100)" : "Image"}<input type="file" name="files" ${central?"":"required"}
      ${central ? "multiple" : 'accept="image/jpeg,image/png,image/webp,image/avif,image/gif"'}></label>
    ${central ? `<label>Or choose folder and contents<input type="file" name="folderFiles" multiple webkitdirectory directory></label><label>Access<select name="visibility"><option value="PUBLIC">Public</option><option value="PRIVATE">Private</option></select></label>
      <p class="sk-media-note">Public files can be opened by anyone with the link. Choose Private for staff files.</p>
      ${destinationFields(media.location,false,"Media Control")}` : ""}
    <button type="submit" class="btn primary">Upload</button>
  </fieldset></form>`);
  const form = detail().querySelector("form");
  form.addEventListener("submit",async event => {
    event.preventDefault();
    if (media.busy) return;
    let completed = 0, reused = 0, skipped = 0;
    const errors = [], uploaded = new Map(), files = [...form.elements.files.files,...(central?Array.from(form.elements.folderFiles?.files||[]):[])];
    try {
      if (!files.length || files.length > (central?100:1)) throw new Error(central?"Choose between 1 and 100 files.":"Choose one image.");
      const location = central ? readDestination(form) : {libraryRoot:"VOY",libraryFolder:"Magazine",librarySubfolder:"Uploads"};
      const visibility = central ? form.elements.visibility.value : "PUBLIC";
      setBusy(form,true);
      for (const [index,file] of files.entries()) {
        detailStatus(`Uploading ${index+1} of ${files.length} · ${file.name}`);
        try {
          const parts=String(file.webkitRelativePath||"").split("/").filter(Boolean);if(parts.length)parts.pop();
          const destination={...location,librarySubfolder:[location.librarySubfolder,...parts].filter(Boolean).join(" / ")};
          const result = await uploadFile(file,destination,visibility,target);
          if (result.skipped) { skipped++; continue; }
          uploaded.set(result.asset.assetId,result.asset);
          if (result.duplicate) reused++;
          else completed++;
          if (!central) applyAsset(result.asset,imageInput);
        } catch (error) { errors.push(`${file.name} · ${error.message}`); }
      }
      if (uploaded.size) {
        const all = new Map(media.assets.map(a => [a.assetId,a]));
        uploaded.forEach((asset,id) => all.set(id,asset));
        updateIndex([...all.values()]);
      }
      media.notice = [completed && `${completed} uploaded`, reused && `${reused} already in the library`, skipped && `${skipped} skipped`].filter(Boolean).join(" · ");
      renderViews();
      form.elements.files.value = "";if(central&&form.elements.folderFiles)form.elements.folderFiles.value="";
      setBusy(form,false);
      if (!errors.length) { closeDetail(); return; }
      detailStatus([media.notice,...errors].filter(Boolean).join("\n"));
    } catch (error) {
      setBusy(form,false);
      detailStatus(error.message);
    }
  });
}

async function previewAsset(trigger,asset) {
  if (!asset) return;
  openDetail(trigger, asset.name, `<p class="sk-media-note">${esc(pathLabel(asset.location))} · ${asset.public ? "Public" : "Private"} · ${bytes(asset.size)}</p><div data-media-preview></div>`);
  const preview = find("[data-media-preview]");
  try {
    let url = asset.url;
    if (!url) {
      detailStatus("Opening file…");
      const result = await request("VOY_MEDIA_REFRESH_URL","VOY_MEDIA_REFRESH_URL_RESULT",{assetId:asset.assetId,expiresIn:600},
        payload => payload.assetId === asset.assetId);
      if (result.assetId !== asset.assetId) throw new Error("The preview response did not match this file.");
      url = safeUrl(result.url);
    }
    if (!preview.isConnected) return;
    if (!url) throw new Error("This file could not be opened.");
    preview.innerHTML = `${asset.isImage ? `<img class="sk-media-preview-image" src="${esc(url)}" alt="${esc(asset.name)}">` : ""}
      <a class="btn primary sk-media-open-file" href="${esc(url)}" target="_blank" rel="noopener noreferrer">Open file</a>`;
    detailStatus(asset.public ? "" : "This private preview link expires in 10 minutes.");
  } catch (error) {
    if (preview.isConnected) detailStatus(error.message);
  }
}

function mountLibrary() {
  const host = find("[data-mc-library-host]");
  if (!host || host.querySelector("[data-sk-media-library]")) return;
  host.insertAdjacentHTML("beforeend",`<div data-sk-media-library>
    <div class="sk-media-library-tools">
      <label>Search assets<input type="search" class="input" data-sk-media-library-query placeholder="Name, folder or tag"></label>
      <button class="btn" type="button" data-sk-media-refresh>Refresh</button>
      <button class="btn primary" type="button" data-sk-media-upload="library" disabled>Upload files</button>
    </div>
    <div class="sk-media-filters">
      <label>Collection<select class="input" data-sk-dam-collection><option value="">All collections</option></select></label>
      <label>Orientation<select class="input" data-sk-dam-orientation><option value="">Any orientation</option><option>Landscape</option><option>Portrait</option><option>Square</option><option>Unknown</option></select></label>
      <label>Review<select class="input" data-sk-dam-scope><option value="">All assets</option><option value="favorites">Favorites (device)</option><option value="untagged">Untagged</option><option value="duplicates">Duplicate review</option></select></label>
      <label>Jump to folder<select class="input" data-sk-media-folder></select></label>
      <label>File type<select class="input" data-sk-media-type><option value="">All files</option><option value="IMAGE">Images</option>
        <option value="DOCUMENT">Documents</option><option value="VIDEO">Video</option><option value="AUDIO">Audio</option>
        <option value="FORM">Forms</option><option value="OTHER">Other</option></select></label>
      <label>Access<select class="input" data-sk-media-access><option value="">All access</option><option value="PUBLIC">Public</option><option value="PRIVATE">Private</option></select></label>
      <label>Sort<select class="input" data-sk-media-sort><option value="name">Name A–Z</option><option value="recent">Newest first</option><option value="modified">Recently modified</option><option value="size">Largest first</option></select></label>
    </div>
    <div class="sk-media-selection"><label>View<select class="input" data-sk-explorer-view><option value="list">Details list</option><option value="grid">Thumbnails</option></select></label></div>
    <div data-sk-explorer-nav></div>
    <div class="sk-media-selection" data-sk-media-selection hidden><button class="btn" type="button" data-sk-media-select-page>Select page</button>
      <button class="btn primary" type="button" data-sk-media-move disabled>Move selected</button><button class="btn" type="button" data-sk-explorer-bulk-rename disabled>Rename selected</button><button class="btn" type="button" data-sk-media-clear disabled>Clear selection</button></div>
    <p class="sk-media-note" data-sk-media-status role="status"></p>
    <div class="sk-media-grid" data-sk-media-assets></div>
    <div class="sk-media-paging"><button class="btn" type="button" data-sk-media-prev>Previous</button><span data-sk-media-count aria-live="polite"></span>
      <button class="btn" type="button" data-sk-media-next>Next</button></div>
  </div>`);
  void requestMedia();
}
function enhanceFields() {
  const fields = [["issue:cover","issueCoverImage"],["page:imageUrl","pageImageUrl"],["page:secondaryImageUrl","pageSecondaryImageUrl"],
    ["travelCard:imageUrl","cardImageUrl"],["newsPost:heroImage","newsPostImage"]].map(([target,id]) => [target,$(id)]);
  for (const input of document.querySelectorAll("[data-block-field='imageUrl'],[data-block-field='logoUrl'],[data-block-field='secondaryLogoUrl']")) {
    if (input.dataset.blockIndex !== undefined) fields.push([`block:${input.dataset.blockIndex}:${input.dataset.blockField}`,input]);
  }
  for (const [target,input] of fields) {
    if (!input || input.dataset.supabaseAsset) continue;
    input.dataset.supabaseAsset = "1";
    input.readOnly = true;
    input.placeholder = "Choose or upload an image";
    const field = input.closest(".field"), label = field?.querySelector(".label");
    if (label) label.textContent = label.textContent.replace(/\bURL\b/i,"asset");
    const url = safeUrl(input.value);
    field?.insertAdjacentHTML("beforeend",`<div class="sk-media-field-actions">
      ${url ? `<img class="sk-media-mini" src="${esc(url)}" alt="">` : ""}
      <button type="button" class="btn" data-sk-media-choose="${target}">Choose asset</button>
      <button type="button" class="btn" data-sk-media-upload="${target}">Upload</button>
    </div>`);
  }
  mountLibrary();
}
function setSelection(input, checked) {
  if (checked && media.selected.size >= PAGE_SIZE && !media.selected.has(input.dataset.skMediaSelect)) {
    input.checked = false;
    media.notice = `Move up to ${PAGE_SIZE} assets at a time.`;
    find("[data-sk-media-status]").textContent = media.notice;
    return;
  }
  const id = input.dataset.skMediaSelect;
  if (checked) media.selected.add(id);
  else media.selected.delete(id);
  input.checked = checked;
  input.closest(".sk-media-card").dataset.selected = String(checked);
}
document.addEventListener("click",event => {
  const button = event.target.closest("button");
  if (!button) return;
  const data = button.dataset;
  if (button.matches('[data-action="open-asset-upload"]')) {
    event.preventDefault();
    event.stopImmediatePropagation();
    openUpload(button,"library");
    return;
  }
  if(data.skExplorerPath){media.location=data.skExplorerPath==="root"?"":data.skExplorerPath;media.libraryPage=0;media.query="";const input=find("[data-sk-media-library-query]");if(input)input.value="";renderViews();return}
  if(data.skExplorerRename)openRename(button,assetById(data.skExplorerRename));
  if(data.skExplorerRenameFolder!==undefined)openFolderMove(button);
  if(data.skExplorerBulkRename!==undefined)openBulkRename(button);
  if (data.skMediaChoose) openPicker(button);
  if (data.skMediaUpload) openUpload(button,data.skMediaUpload);
  if(data.skMediaFavorite){const id=data.skMediaFavorite;if(media.favorites.has(id))media.favorites.delete(id);else media.favorites.add(id);try{localStorage.setItem("skandi-dam-device-favorites",JSON.stringify([...media.favorites]))}catch(_){}renderViews();}
  if (data.skMediaPreview) void previewAsset(button,assetById(data.skMediaPreview));
  if (data.skMediaEdit) openOrganize(button,[assetById(data.skMediaEdit)].filter(Boolean));
  if (data.skMediaUse) {
    try { applyAsset(assetById(data.skMediaUse),targetInput(media.target)); }
    catch (error) { media.error = error.message; media.errorAnchor = button; renderViews(); }
  }
  if (data.skMediaMove !== undefined) openOrganize(button,[...media.selected].map(assetById).filter(a => a?.updatedAt));
  if (data.skMediaClear !== undefined) { media.selected.clear(); renderPage(false); renderSelection(); }
  if (data.skMediaSelectPage !== undefined) {
    const items = [...document.querySelectorAll("[data-sk-media-select]:enabled")];
    const checked = items.some(input => !input.checked);
    items.forEach(input => setSelection(input,checked));
    renderSelection();
  }
  if (data.skMediaRefresh !== undefined) void requestMedia(true,button);
  if (data.skMediaPath) {
    media.location = data.skMediaPath;
    media.libraryPage = 0;
    find("[data-sk-media-folder]").value = media.location;
    renderPage(false);
    renderSelection();
    find("[data-sk-media-folder]").focus();
  }
  if (data.skMediaPrev !== undefined || data.skMediaNext !== undefined) {
    media.libraryPage += data.skMediaPrev !== undefined ? -1 : 1;
    renderPage(false);
    renderSelection();
  }
},true);
document.addEventListener("change",event => {
  const input = event.target;
  if(input.matches("[data-sk-explorer-view]")){media.view=input.value;renderPage(false);renderSelection();return;}
  for(const [selector,key] of [["[data-sk-dam-collection]","collection"],["[data-sk-dam-orientation]","orientation"],["[data-sk-dam-scope]","scope"]])if(input.matches(selector)){media[key]=input.value;media.libraryPage=0;renderPage(false);renderSelection();return;}
  if (input.matches("[data-sk-media-select]")) {
    setSelection(input,input.checked);
    renderSelection();
  }
  const filter = [["folder","location"],["type","type"],["access","access"],["sort","sort"]]
    .find(([key]) => input.matches(`[data-sk-media-${key}]`));
  if (filter) {
    media[filter[1]] = input.value;
    media.libraryPage = 0;
    renderPage(false);
    renderSelection();
  }
  if (input.name === "destinationMode" && detail().contains(input)) {
    detail().querySelectorAll("[data-media-destination]").forEach(region => {
      region.hidden = region.dataset.mediaDestination !== input.value;
    });
  }
});
document.addEventListener("input",event => {
  if (!event.target.matches("[data-sk-media-library-query]")) return;
  media.query = event.target.value;
  media.libraryPage = 0;
  renderPage(false);
  renderSelection();
});

$("skMediaQuery").addEventListener("input",event => {
  media.pickerQuery = event.target.value;
  media.pickerPage = 0;
  renderPage(true);
});
$("skMediaBucketFilter").addEventListener("change",event => {
  media.pickerLocation = event.target.value;
  media.pickerPage = 0;
  renderPage(true);
});
$("skMediaPickerPrev").addEventListener("click",() => { media.pickerPage--; renderPage(true); });
$("skMediaPickerNext").addEventListener("click",() => { media.pickerPage++; renderPage(true); });
$("skMediaClose").addEventListener("click",closePicker);
$("skMediaPicker").addEventListener("cancel",event => { event.preventDefault(); closePicker(); });
$("skMediaDetailClose").addEventListener("click",closeDetail);
detail().addEventListener("cancel",event => { event.preventDefault(); closeDetail(); });
$("skMediaRefresh").addEventListener("click",event => void requestMedia(true,event.currentTarget));
$("skMediaUpload").addEventListener("click",event => openUpload(event.currentTarget,media.target));
$("skMediaOpenControl").addEventListener("click",() => {
  closePicker();
  document.dispatchEvent(new CustomEvent("SKANDI_MEDIA_SHOW_ASSETS"));
  find("[data-sk-media-library-query]")?.focus();
});
document.addEventListener("error",event => {
  if (event.target.matches?.(".sk-media-thumb img,.sk-media-preview-image")) event.target.hidden = true;
},true);
let queued = false;
const observer = new MutationObserver(() => {
  if (queued || !document?.body?.isConnected) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    if (document?.body?.isConnected) enhanceFields();
  });
});
observer.observe(document.body,{childList:true,subtree:true});
enhanceFields();
})();
