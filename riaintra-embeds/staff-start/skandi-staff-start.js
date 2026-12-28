(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const finder = $("finder"), query = $("query"), results = $("results");
  const pending = new Map();
  const files = new Map();
  const category = {
    apps:"Applications", files:"All assets", images:"Images", video:"Videos",
    documents:"Documents", audio:"Audio", other:"Other files", search:"Search"
  };
  const stamps = {
    files:"M3 3h7v7H3ZM14 3h7v7h-7ZM3 14h7v7H3ZM14 14h7v7h-7Z",
    images:"M3 4h18v16H3ZM3 17l6-6 4 4 3-3 5 5M16 8a1 1 0 1 0 0 .1",
    video:"M3 5h12v14H3ZM15 10l6-3v10l-6-3",
    documents:"M5 2h9l5 5v15H5ZM14 2v6h5M9 12h6m-6 5h6",
    audio:"M9 17V5l11-2v12M9 17a3 3 0 1 1-3-3h3m11 1a3 3 0 1 1-3-3h3",
    other:"M2 5h8l2 2h10v13H2Z"
  };
  let staff, appLogos = {}, sequence = 0, clockTimer, noticeTimer, expiryTimer, locale = "en-GB";
  let mode = "apps", folders = [], listView = false, visible = 80, preview, minimized, trigger;
  let nextOffset = 0, loadError = "", dragging, busy = false;

  function node(tag, text, cls) {
    const el = document.createElement(tag);
    if (text != null) el.textContent = text;
    if (cls) el.className = cls;
    return el;
  }
  function button(title, action, cls) {
    const el = node("button", title, cls);
    el.type = "button";
    el.addEventListener("click", action);
    return el;
  }
  function svg(key) {
    const ns = "http://www.w3.org/2000/svg";
    const art = document.createElementNS(ns, "svg");
    art.setAttribute("aria-hidden", "true");
    if (stamps[key]) {
      const path = document.createElementNS(ns, "path");
      art.setAttribute("viewBox", "0 0 24 24");
      for (const [k,v] of Object.entries({d:stamps[key], fill:"none", stroke:"currentColor", "stroke-width":1.9, "stroke-linejoin":"round", "stroke-linecap":"round"})) path.setAttribute(k,v);
      art.append(path);
    } else {
      const use = document.createElementNS(ns, "use");
      use.setAttribute("href", "#sd" + key);
      art.append(use);
    }
    return art;
  }
  function folderArt(key) {
    const art = node("span", null, "folder-art");
    art.append(svg("Folder"));
    if (key) {
      const stamp = svg(key);
      stamp.classList.add("stamp");
      art.append(stamp);
    }
    return art;
  }
  function appIcon(id, title) {
    const icon = node("span", null, "icon " + id);
    icon.setAttribute("aria-hidden","true");
    const icons = {apps:"Apps", intranet:"Intra", grouptalk:"Talk", mail:"Mail", altea:"Plane", "docunet-viewer":"Docs"};
    if (id === "files") icon.append(folderArt());
    else if (id === "myroster") {
      const day = new Date();
      icon.append(node("small", day.toLocaleDateString(locale,{weekday:"short"})), day.getDate());
    } else if (icons[id]) icon.append(svg(icons[id]));
    else icon.textContent = title.split(/\s+/).slice(0,2).map(word => word[0]).join("").toUpperCase();
    const logo = secureUrl(appLogos[id === "hr" ? "successFactors" : id]);
    if (logo) {
      const art = node("img");
      art.alt = "";
      art.referrerPolicy = "no-referrer";
      art.onload = () => icon.replaceChildren(art);
      art.src = logo;
    }
    return icon;
  }
  function tile(title, art, click, detail) {
    const el = button("", click, "tile");
    const label = node("span", title, "label");
    if (detail) label.append(node("small", detail));
    el.title = title;
    el.setAttribute("aria-label", title);
    el.append(art, label);
    return el;
  }
  function notice(text) {
    clearTimeout(noticeTimer);
    $("notice").textContent = text;
    $("notice").hidden = !text;
    if (text) noticeTimer = setTimeout(() => notice(""), 5500);
  }

  // One outstanding request per operation. Closing or refreshing invalidates
  // any pending responses, including delayed private preview links.
  function cancel(op) {
    clearTimeout(pending.get(op)?.timer);
    pending.delete(op);
  }
  function request(op, input, done, fail) {
    cancel(op);
    const requestId = "desktop-" + (++sequence);
    const timer = setTimeout(() => {
      pending.delete(op);
      fail("The request timed out. Try again.");
    }, 20000);
    pending.set(op, {requestId, timer, done, fail});
    window.parent.postMessage({source:"SKANDI_STAFF_START", type:op, payload:{...input, requestId}}, "*");
  }
  function secureUrl(raw) {
    try {
      const u = new URL(raw);
      if (u.protocol === "https:" && !u.username && !u.password) return u.href;
    } catch (_) {}
    return "";
  }
  window.addEventListener("message", event => {
    if (event.source !== window.parent || event.data?.source !== "SKANDI_WIX_PARENT") return;
    const {type, payload:p = {}} = event.data;
    if (type === "SKANDI_MASTER_CONFIG") {
      const assets = p.brand?.assets;
      appLogos = assets?.appLogos || {};
      const wordmark = assets?.toolWordmarks?.riaintra || assets?.logos?.riaLight;
      const url = /^data:image\/png;base64,/i.test(wordmark) ? wordmark : secureUrl(wordmark);
      if (url && $("mark").src !== url) {
        $("mark").onload = () => { $("brandText").hidden = true; $("mark").hidden = false; };
        $("mark").src = url;
      }
      locale = ({EN:"en-GB", SV:"sv-SE", NO:"nb-NO", DA:"da-DK", FI:"fi-FI"})[p.settings?.language] || "en-GB";
      if (staff) clock();
      return;
    }
    if (type === "SKANDI_PRESENTATION_DATA" && staff) {
      const url = secureUrl(p.mediaSlots?.find(s => s.slotId === "riaintra-wallpaper")?.assetUrl);
      const image = $("wallpaper");
      image.hidden = true;
      if (url) {
        image.onload = () => { if (staff) image.hidden = false; };
        image.src = url;
      }
      return;
    }
    const responses = {START_READY:"START_DATA", START_LIST:"START_FILES", START_PREVIEW:"START_FILE", START_OPEN_APP:"START_OPENING"};
    for (const [op,r] of pending) {
      if (r.requestId !== p.requestId) continue;
      if (type === "START_LOCKED") {
        clearSession("Your staff session could not be verified.");
        $("retry").textContent = "Sign in to RIAINTRA";
        $("retry").onclick = () => {
          $("retry").hidden = true;
          request("START_SIGN_IN", {}, () => {}, clearSession);
        };
        return;
      }
      if (type !== "START_ERROR" && responses[op] !== type) return;
      cancel(op);
      if (type === "START_ERROR") r.fail(p.message || "The request failed. Try again.");
      else r.done(p);
      return;
    }
  });

  function clearSession(message) {
    staff = null;
    busy = false;
    clearTimeout(clockTimer);
    for (const op of pending.keys()) cancel(op);
    closeWindow();
    account(false);
    notice("");
    for (const id of ["dock","folders","staffName","profile","greeting"]) $(id).replaceChildren();
    $("wallpaper").hidden = true;
    $("wallpaper").removeAttribute("src");
    $("session").hidden = true;
    $("gate").hidden = false;
    $("status").textContent = message || "Opening your desktop…";
    $("retry").textContent = "Try again";
    $("retry").onclick = boot;
    $("retry").hidden = !message;
  }
  function boot() {
    clearSession();
    request("START_READY", {}, data => {
      if (!Array.isArray(data.apps)) return clearSession("Applications are unavailable.");
      staff = data;
      const name = data.displayName?.trim() || "Staff";
      $("staffName").textContent = name;
      $("profile").textContent = name.split(/\s+/).slice(0,2).map(part => part[0]).join("").toUpperCase();
      $("gate").hidden = true;
      $("session").hidden = false;
      clock();
      shortcuts();
      if (staff.launchpadUnavailable) notice("Some ALTEA apps could not load. Refresh the desktop to retry.");
    }, clearSession);
  }
  function clock() {
    clearTimeout(clockTimer);
    const now = new Date();
    const hour = now.getHours(), first = staff.displayName?.trim().split(/\s+/)[0];
    const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
    $("greeting").textContent = first ? greeting + ", " + first : greeting;
    $("time").textContent = now.toLocaleTimeString(locale, {hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
    $("date").textContent = now.toLocaleDateString(locale,{weekday:"long",day:"numeric",month:"long"});
    $("today").textContent = now.toLocaleDateString(locale,{weekday:"short",day:"numeric",month:"short"}) + "  " + $("time").textContent;
    if (hour === 0 && now.getMinutes() === 0) shortcuts();
    clockTimer = setTimeout(clock, 60000 - Date.now() % 60000 + 30);
  }
  function account(open) {
    $("account").hidden = !open;
    $("profile").setAttribute("aria-expanded", String(open));
  }
  function launch(app) {
    if (!staff || busy) return;
    busy = true;
    notice("Opening " + app.title + "…");
    request("START_OPEN_APP", {appId:app.id}, () => { busy = false; notice(""); },
      message => { busy = false; notice(message); });
  }
  function shortcuts() {
    const dock = $("dock");
    dock.replaceChildren();
    for (const id of ["apps","intranet","grouptalk","mail","myroster","docunet-viewer","altea","files"]) {
      const app = staff.apps.find(a => a.id === id);
      if (!app && !category[id]) continue;
      const title = ({apps:"Apps",altea:"ALTEA",files:"Assets"})[id] || app.title;
      const el = tile(title, appIcon(id,title), () => app ? launch(app) : openWindow(id, true));
      el.dataset.app = id;
      if (["myroster","docunet-viewer","altea"].includes(id)) el.classList.add("aux");
      if (id === "files" || id === "intranet") dock.append(node("span",null,"divider"));
      dock.append(el);
    }
    $("folders").replaceChildren(...["files","images","video","documents"].map(key => {
      const el = button("", () => openWindow(key), "folder");
      el.append(folderArt(key), category[key]);
      return el;
    }));
    $("sidebar").replaceChildren(...Object.keys(category).filter(key => key !== "search").map(key => {
      const el = button("", () => browse(key));
      el.dataset.mode = key;
      el.append(svg(key === "apps" ? "Grid" : key), category[key]);
      return el;
    }));
    const media = staff.apps.find(app => app.id === "media-control");
    if (media) $("sidebar").append(button(media.title + " ↗", () => launch(media), "manage"));
  }

  function resetPosition() {
    dragging = null;
    finder.style.left = finder.style.top = "";
  }
  function zoom(expand) {
    resetPosition();
    finder.classList.toggle("max", expand);
    $("zoom").title = expand ? "Restore size" : "Maximize";
    $("zoom").setAttribute("aria-label",$("zoom").title);
  }
  function markMinimized(key) {
    minimized = key;
    for (const el of $("dock").querySelectorAll("button")) el.classList.toggle("restore",el.dataset.app === key);
  }
  function closeWindow() {
    finder.hidden = true;
    markMinimized("");
    zoom(false);
    clearPreview();
    resetFiles();
    results.replaceChildren();
    $("crumbs").replaceChildren();
    $("summary").textContent = query.value = "";
    trigger?.focus();
    trigger = null;
  }
  function openWindow(key, fromDock = false) {
    if (!staff) return;
    account(false);
    if (finder.hidden) trigger = document.activeElement;
    const restore = fromDock && minimized === key;
    markMinimized("");
    finder.hidden = false;
    if (!restore) browse(key);
    else { loadPage(); render(); }
    if (key === "search" || window.innerWidth > 760) query.focus({preventScroll:true});
    else $("closeWindow").focus();
  }
  function browse(key, path = []) {
    clearPreview();
    mode = key;
    folders = path;
    visible = 80;
    query.value = "";
    $("scrollArea").scrollTop = 0;
    $("windowTitle").textContent = key === "apps" ? category.apps : key === "search" ? "Search" : "Assets";
    query.placeholder = key === "apps" ? "Search apps" : key === "search" ? "Apps and assets" : "Search this folder";
    query.setAttribute("aria-label",query.placeholder);
    for (const el of $("sidebar").children) {
      if (el.dataset.mode === key) el.setAttribute("aria-current","page");
      else el.removeAttribute("aria-current");
    }
    if (key !== "apps") loadPage();
    render();
  }
  function resetFiles() {
    cancel("START_LIST");
    files.clear();
    nextOffset = 0;
    loadError = "";
  }
  function loadPage() {
    if (mode === "apps" || (mode === "search" && !query.value.trim()) ||
        finder.hidden || nextOffset == null || loadError || pending.has("START_LIST")) return;
    function fail(message) {
      loadError = message;
      render();
    }
    request("START_LIST", {offset:nextOffset}, page => {
      if (!Array.isArray(page.assets) || (page.nextOffset !== null &&
          (!Number.isSafeInteger(page.nextOffset) || page.nextOffset <= nextOffset || !page.assets.length))) {
        return fail("The library returned an incomplete page.");
      }
      for (const file of page.assets) {
        if (!file.id || files.has(file.id)) {
          resetFiles();
          return fail("The library changed while loading. Try again.");
        }
        file.type = fileType(file);
        file.folders = file.folders.map(part => part.trim()).filter(Boolean);
        files.set(file.id, file);
      }
      nextOffset = page.nextOffset;
      loadPage();
      render();
    },fail);
  }
  function fileType(file) {
    const mime = file.mime || "";
    if (mime.startsWith("image/") || file.kind === "IMAGE") return "images";
    if (mime.startsWith("video/") || file.kind === "VIDEO") return "video";
    if (mime.startsWith("audio/") || file.kind === "AUDIO") return "audio";
    if (/^(text\/|application\/(pdf|msword|vnd\.))/.test(mime) || ["DOCUMENT","FORM"].includes(file.kind)) return "documents";
    return "other";
  }
  function size(file) {
    if (!file.size) return "";
    return file.size > 1048575 ? (file.size/1048576).toFixed(1) + " MB" : Math.ceil(file.size/1024) + " KB";
  }
  function fileArt(file) {
    const paper = node("span", (file.name.split(".").pop() || "File").slice(0,4).toUpperCase(), "paper");
    paper.setAttribute("aria-hidden","true");
    const url = !file.private && secureUrl(file.thumbnail);
    if (!url) return paper;
    const img = node("img", null, "thumb");
    img.alt = "";
    img.loading = "lazy";
    img.referrerPolicy = "no-referrer";
    img.onerror = () => img.replaceWith(paper);
    img.src = url;
    return img;
  }
  function entries() {
    const terms = query.value.trim().toLocaleLowerCase().split(/\s+/);
    const matches = s => terms.every(term => s.toLocaleLowerCase().includes(term));
    const apps = [], dirs = new Map(), items = [];
    if (mode === "apps" || mode === "search") {
      for (const app of staff.apps) if (matches(app.title + " " + app.group)) apps.push({
        title:app.title, render:() => tile(app.title, appIcon(app.id,app.title), () => launch(app), listView ? app.group : "")
      });
    }
    if (mode !== "apps") for (const file of files.values()) {
      if (!["files","search",file.type].includes(mode)) continue;
      if (!folders.every((part,i) => file.folders[i] === part)) continue;
      if (mode === "search" && !terms[0]) continue;
      const next = file.folders[folders.length];
      if (next && !terms[0]) {
        if (!dirs.has(next)) dirs.set(next,{title:next, render:() => tile(next, folderArt(), () => browse(mode,[...folders,next]))});
      } else if (matches([file.name,...file.folders,file.mime].join(" "))) {
        const detail = [file.private ? "Private" : "", terms[0] ? file.folders.join(" / ") : "", listView ? size(file) : ""].filter(Boolean).join(" · ");
        items.push({title:file.name, render:() => tile(file.name,fileArt(file),() => openFile(file),detail)});
      }
    }
    const collator = new Intl.Collator(locale,{numeric:true, sensitivity:"base"});
    const sort = (a,b) => collator.compare(a.title,b.title);
    return [...apps.sort(sort), ...[...dirs.values()].sort(sort), ...items.sort(sort)];
  }
  function render() {
    if (!staff || finder.hidden) return;
    const crumbs = $("crumbs");
    crumbs.replaceChildren(button(category[mode], () => browse(mode)));
    folders.forEach((name,i) => crumbs.append("›",button(name, () => browse(mode,folders.slice(0,i+1)))));
    if (preview) crumbs.append("›",node("span",preview.name));
    crumbs.scrollLeft = crumbs.scrollWidth;
    $("back").disabled = !preview && !folders.length && !query.value;
    $("reload").hidden = mode === "apps" || (mode === "search" && !query.value.trim());
    $("viewMode").hidden = Boolean(preview);
    $("more").hidden = $("resume").hidden = true;
    if (preview) return;
    const rows = entries();
    const loading = mode !== "apps" && (mode !== "search" || query.value.trim()) && nextOffset != null;
    const failed = loading && loadError;
    $("viewMode").title = listView ? "Grid view" : "List view";
    $("viewMode").setAttribute("aria-label",$("viewMode").title);
    $("viewMode").replaceChildren(svg(listView ? "Grid" : "List"));
    results.classList.toggle("list",listView);
    results.replaceChildren(...rows.slice(0, visible).map(item => item.render()));
    if (!rows.length && !loading) results.append(node("p",query.value.trim() ? "No matches found." : "This folder is empty.","empty"));
    $("more").hidden = rows.length <= visible;
    $("summary").textContent = failed || (loading ? "Loading assets… " + files.size + " available so far" :
      rows.length + (rows.length === 1 ? " item" : " items"));
    $("resume").hidden = !failed;
  }
  function clearPreview() {
    clearTimeout(expiryTimer);
    cancel("START_PREVIEW");
    if (preview) results.replaceChildren();
    preview = null;
  }
  function openFile(file) {
    clearPreview();
    preview = file;
    render();
    const panel = node("div", null, "preview");
    panel.append(node("strong",file.name), node("span",[...file.folders,size(file),file.private ? "Private" : ""].filter(Boolean).join(" · ")));
    results.classList.remove("list");
    results.replaceChildren(panel);
    $("scrollArea").scrollTop = 0;
    $("summary").textContent = "Checking access…";
    const fail = message => {
      $("summary").textContent = message;
      panel.replaceChildren(node("strong",file.name), button("Try again",() => openFile(file),"primary"));
    };
    request("START_PREVIEW", {assetId:file.id}, data => {
      const url = secureUrl(data.url);
      if (!url) return fail("This file could not be opened.");
      const kind = {images:"img",video:"video",audio:"audio"}[file.type];
      if (kind) {
        const media = node(kind);
        if (kind === "img") { media.alt = file.name; media.referrerPolicy = "no-referrer"; }
        else { media.controls = true; media.preload = "metadata"; }
        media.onerror = () => media.replaceWith(node("span","Preview unavailable. Open the original to view this file."));
        media.src = url;
        panel.append(media);
      }
      const open = node("a","Open original ↗","primary");
      open.href = url;
      open.target = "_blank";
      open.rel = "noopener noreferrer";
      panel.append(open);
      $("summary").textContent = file.private ? "Private file · temporary link" : "Asset library";
      if (file.private) expiryTimer = setTimeout(() => fail("This temporary link has expired."), 285000);
    },fail);
  }
  function back() {
    if (preview) { clearPreview(); render(); }
    else if (query.value) { query.value = ""; render(); }
    else if (folders.length) browse(mode,folders.slice(0,-1));
    else closeWindow();
  }
  $("refresh").onclick = boot;
  $("profile").onclick = () => account($("account").hidden);
  $("signOut").onclick = () => {
    clearSession("Signing out…");
    $("retry").hidden = true;
    request("START_LOGOUT",{}, () => {}, () => clearSession("Sign-out could not be confirmed. Please try again."));
  };
  $("appsMenu").onclick = () => openWindow("apps");
  $("filesMenu").onclick = () => openWindow("files");
  $("searchMenu").onclick = () => openWindow("search");
  $("closeWindow").onclick = closeWindow;
  $("back").onclick = back;
  $("minimize").onclick = () => {
    finder.hidden = true;
    markMinimized(mode === "apps" ? "apps" : "files");
    for (const media of results.querySelectorAll("video,audio")) media.pause();
    $("dock").querySelector(".restore")?.focus();
  };
  $("zoom").onclick = () => zoom(!finder.classList.contains("max"));
  $("viewMode").onclick = () => { listView = !listView; render(); };
  $("reload").onclick = () => {
    clearPreview();
    resetFiles();
    loadPage();
    render();
  };
  $("resume").onclick = () => { loadError = ""; loadPage(); render(); };
  $("more").onclick = () => { visible += 80; render(); };
  query.oninput = () => {
    clearPreview();
    visible = 80;
    $("scrollArea").scrollTop = 0;
    if (mode === "search" && query.value.trim()) loadPage();
    render();
  };
  window.addEventListener("keydown", e => {
    if (!staff) return;
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      openWindow("search");
    } else if (e.key === "Escape") {
      e.preventDefault();
      if (!$("account").hidden) { account(false); $("profile").focus(); }
      else if (!finder.hidden) back();
    } else if (e.key === "Enter" && e.target === query) {
      results.querySelector("button")?.click();
    }
  });
  window.addEventListener("pointerdown", e => {
    if (!$("account").contains(e.target) && !$("profile").contains(e.target)) account(false);
  });
  $("handle").onpointerdown = e => {
    if (e.button || window.innerWidth <= 760 || finder.classList.contains("max") || e.target.closest("button,label")) return;
    const rect = finder.getBoundingClientRect();
    dragging = {x:e.clientX - rect.left, y:e.clientY - rect.top};
    $("handle").setPointerCapture(e.pointerId);
  };
  $("handle").onpointermove = e => {
    if (!dragging) return;
    const x = Math.max(0,Math.min(window.innerWidth - finder.offsetWidth,e.clientX - dragging.x));
    const y = Math.max($("profile").parentElement.offsetHeight,Math.min(window.innerHeight - finder.offsetHeight,e.clientY - dragging.y));
    finder.style.left = (x + finder.offsetWidth/2) + "px";
    finder.style.top = (y + finder.offsetHeight/2) + "px";
  };
  $("handle").onlostpointercapture = () => { dragging = null; };
  window.addEventListener("resize",resetPosition);
  window.addEventListener("pagehide", () => clearSession());
  window.addEventListener("pageshow", e => { if (e.persisted) boot(); });
  boot();

  // One static, local illustration. An image published in Media Control covers it.
  function drawFjord(canvas) {
    if (!window.CanvasRenderingContext2D) return;
    const c = canvas.getContext("2d");
    if (!c) return;
    const w = canvas.width, h = canvas.height, shore = 691, sun = 1050;
    let seed = 429;
    function random() {
      seed = (1664525 * seed + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    function gradient(y, bottom, colors) {
      const g = c.createLinearGradient(0,y,0,bottom);
      colors.forEach((color,i) => g.addColorStop(i/(colors.length-1),color));
      return g;
    }
    function glow(x,y,r,colors) {
      const g = c.createRadialGradient(x,y,0,x,y,r);
      colors.forEach((color,i) => g.addColorStop(i/(colors.length-1),color));
      c.fillStyle = g;
      c.fillRect(x-r,y-r,r*2,r*2);
    }
    c.fillStyle = gradient(0,shore,["#061948","#123b79","#326ab3","#629acf","#efadc3","#ffcc96"]);
    c.fillRect(0,0,w,h);
    glow(1140,615,655,["#ffeda3","#ffba979e","#f381ac44","#fb83ba00"]);
    glow(400,270,460,["#07699655","#1977bf00"]);
    for (let i=0;i<180;i++) {
      c.fillStyle = "rgba(250,253,255," + random()*.64 + ")";
      const radius = random()*1.8;
      c.fillRect(random()*w,random()*335,radius,radius);
    }
    // Long, fine clouds catch the light above the mountains.
    for (let i=0;i<62;i++) {
      const x = random()*w, y = 345 + random()*265, width = 45 + random()*390;
      c.fillStyle = i%2 ? "#fff5c42b" : "#ffb6cd36";
      c.beginPath();
      c.moveTo(x-width/2,y+8);
      c.quadraticCurveTo(x,y-3-random()*6,x+width/2,y-8);
      c.fill();
    }
    glow(sun,546,209,["#fffab7","#ffe89c75","#ffdc9700"]);
    c.fillStyle = "#fff8d7";
    c.beginPath();
    c.arc(sun,546,59,0,Math.PI*2);
    c.fill();

    // A distant aircraft and a vanishing contrail.
    c.save();
    c.translate(1250,232);
    c.rotate(-.30);
    const trail = c.createLinearGradient(-540,0,0,0);
    trail.addColorStop(0,"#fcf3ff00"); trail.addColorStop(1,"#fff4e8cb");
    c.fillStyle = trail;
    c.beginPath();
    c.moveTo(-545,-5); c.lineTo(-24,0); c.lineTo(-545,5); c.fill();
    c.fillStyle = "#fff9ef";
    c.fill(new Path2D("M-20 -7L-16 -7L-10 -2L-2 -2L-9 -16L-5 -16L7 -2L17 -2Q27 0 17 2L7 2L-5 16L-9 16L-2 2L-10 2L-16 7L-20 7L-17 0Z"));
    c.restore();

    function ridge(points, color, bottom, roughness, trees = 0) {
      // Subdivide straight contours to give each range its own rocky skyline.
      function edge(ax,ay,bx,by) {
        if (bx - ax < 3) {
          c.lineTo(bx,by);
          if (trees && random() < .75) {
            const t = (random()*.8 + .2) * trees;
            c.lineTo(bx-t*.15,by+1);
            c.lineTo(bx,by-t);
            c.lineTo(bx+t*.15,by+1);
            c.lineTo(bx,by);
          }
          return;
        }
        const x = (ax + bx)/2, y = (ay + by)/2 + (random()-.5) * Math.pow(bx-ax,.68) * roughness;
        edge(ax,ay,x,y);
        edge(x,y,bx,by);
      }
      c.beginPath();
      c.moveTo(points[0][0],bottom);
      c.lineTo(...points[0]);
      for (let i=1;i<points.length;i++) edge(...points[i-1],...points[i]);
      c.lineTo(points.at(-1)[0],bottom);
      c.fillStyle = color;
      c.fill();
    }
    ridge([[0,430],[360,515],[548,450],[672,518],[748,491],[875,574],[936,549],[1064,598],[1158,547],[1246,559],[1392,405],[1800,448]],gradient(480,675,["#906fa5","#e89fa7"]),shore,1.4);
    ridge([[0,510],[310,495],[505,588],[615,552],[820,611],[923,589],[986,623],[1092,617],[1237,553],[1277,581],[1437,488],[1510,521],[1800,329]],gradient(510,690,["#565591","#c28ba5"]),shore,.87);
    ridge([[0,353],[125,403],[265,478],[335,470],[455,530],[602,575],[720,631],[900,665],[1005,679],[1114,656],[1300,596],[1442,539],[1565,457],[1718,365],[1800,344]],gradient(400,690,["#243978","#6569a0"]),shore,.9);
    ridge([[0,471],[136,504],[224,557],[363,554],[511,606],[676,678],[972,691]],gradient(540,700,["#11336c","#426498"]),shore,.5,4);
    ridge([[1080,691],[1283,654],[1426,599],[1571,590],[1725,482],[1800,460]],gradient(530,698,["#172c61","#3a4d87"]),shore,.7,4);

    c.save();
    c.translate(0,2*shore); c.scale(1,-1);
    c.drawImage(canvas,0,shore-(h-shore),w,h-shore,0,shore-(h-shore),w,h-shore);
    c.restore();
    c.fillStyle = gradient(shore,h,["#ffcedc35","#1a71a47a","#083767e0","#001740"]);
    c.fillRect(0,shore,w,h-shore);
    for (let i=0;i<3000;i++) {
      const y = random()*(h-shore), x = random()*w;
      c.fillStyle = Math.abs(x-sun) < (18+y*.41)*random() ? "#ffe8ba9c" : i%2 ? "#6cbee026" : "#224c881c";
      c.fillRect(x,shore+y,random()*(y*.21+18),random()*2);
    }
    ridge([[0,538],[110,583],[240,595],[419,681],[580,706],[702,732],[816,749]],"#103968",750,.36,11);
    ridge([[1170,781],[1325,744],[1416,708],[1555,663],[1690,601],[1800,545]],"#0d305d",782,.45,15);
    ridge([[0,622],[191,688],[264,754],[440,785],[517,804],[683,831]],"#0a264e",832,.42,18);
    ridge([[1270,885],[1450,824],[1523,808],[1634,748],[1800,666]],"#071c42",886,.5,21);
    ridge([[0,726],[163,791],[382,935],[652,1047],[865,1100]],"#061937",h,.59,45);
    ridge([[955,1100],[1320,1024],[1521,954],[1680,866],[1800,820]],"#051532",h,.53,50);
  }
  drawFjord($("landscape"));
})();
