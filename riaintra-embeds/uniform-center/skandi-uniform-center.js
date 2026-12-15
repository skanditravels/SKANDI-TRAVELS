
    /* =========================================
       SKANDI UNIFORM SHOP JAVASCRIPT
       ========================================= */
    const SOURCE = "SKANDI_UNIFORM_EMPLOYEE";
    const PARENT = "SKANDI_WIX_PARENT";
    let policyWait;
    let state = {
      profile: {},
      wallet: {},
      catalog: [],
      catalogAccess: {adminPreview:false,eligibleCount:0,visibleCount:0},
      categories: [],
      orders: [],
      policy: null,
      cart: [],
      saved: [],
      activeCategory: "",
      activeFilters: { subCategory: "", size: "", sort: "recommended" },
      currentView: "home",
      activeProduct: null,
      activeSize: "",
      activeFit: "",
      activeImageIndex: 0,
      cardVariantByGroup: {},
      requestNote: "",
      lastOrderCode: "",
      lastOrderPoints: 0,
      policyAcknowledged: false,
      bootstrapReceived: false,
      lastSyncAt: ""
    };

    function post(type, payload={}) {
      window.parent.postMessage({ source: SOURCE, type: type, payload: payload || {} }, "*");
    }

    function arr(v) {
      return Array.isArray(v) ? v.map(x=>String(x).trim()).filter(Boolean) : String(v||"").split(",").map(x=>x.trim()).filter(Boolean);
    }
    
    function itemId(x) { return x.itemId || x._id; }
    function itemGallery(x) {
      var raw = Array.isArray(x.imageGallery) ? x.imageGallery : (Array.isArray(x.imageUrls) ? x.imageUrls : []);
      var urls = raw.map(function(entry) {
        if (typeof entry === "string") return entry;
        return entry && (entry.url || entry.imageUrl || entry.image_url);
      }).filter(Boolean);
      if (!urls.length && x.imageUrl) urls.push(x.imageUrl);
      return urls;
    }
    function itemImage(x) { return itemGallery(x)[0] || x.imageUrl || ""; }
    
    function setStatus(msg, mode="") {
      const e = document.getElementById("status-banner");
      e.textContent = msg || "";
      e.className = msg ? `status-banner show ${mode}` : "status-banner";
    }

    function byId(id) { return document.getElementById(id); }
    
    function formatPoints(value) {
      return Number(value || 0) + " points";
    }

    function escapeHtml(value) {
      return String(value || "").replace(/[&<>"']/g, function(character) {
        var map = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" };
        return map[character];
      });
    }

    function getProductById(id) {
      return (state.catalog || []).find(x => itemId(x) === id);
    }

    function getBagCount() {
      return state.cart.reduce(function(total, item) { return total + (Number(item.quantity) || 1); }, 0);
    }

    function calculateTotalPoints() {
      return state.cart.reduce(function(total, item) {
        return total + (Number(item.pointsCost || 0) * (Number(item.quantity) || 1));
      }, 0);
    }

    function showToast(message) {
      var toast = byId("toast");
      toast.textContent = message;
      toast.classList.add("is-visible");
      window.clearTimeout(showToast.timer);
      showToast.timer = window.setTimeout(function() { toast.classList.remove("is-visible"); }, 2600);
    }

    function renderHeaderBadges() {
      document.querySelectorAll("[data-bag-count]").forEach(n => n.textContent = String(getBagCount()));
      document.querySelectorAll("[data-favorites-count]").forEach(n => n.textContent = String(state.saved.length));
      byId("orders-count").textContent = String((state.orders || []).length);
      
      byId("staff-name").textContent = state.profile?.displayName || state.profile?.skId || "Staff";
      var pts = formatPoints(state.wallet?.availablePoints || 0);
      byId("wallet-points").textContent = pts;
      const syncText = state.lastSyncAt
        ? ` · Synced ${new Date(state.lastSyncAt).toLocaleTimeString([], {hour:"2-digit", minute:"2-digit"})}`
        : "";
      byId("promo-ticker").textContent =
        `You have ${pts} available for uniform requests.` +
        (state.policy?.policyVersion ? ` · Uniform Regulations ${state.policy.policyVersion}` : "") +
        syncText;

      document.querySelectorAll(".nav-item").forEach(function(node) {
        var cat = node.getAttribute("data-category");
        node.classList.toggle("is-active", (state.currentView === "plp" && cat === state.activeCategory) || (cat === "" && state.currentView === "plp" && !state.activeCategory));
      });
    }

    function renderNavFromCategories() {
      const cats = state.categories || [];
      const nav = byId("main-nav-rail");
      let html = `<button class="nav-item ${!state.activeCategory ? "is-active" : ""}" type="button" data-action="route-category" data-category="">All</button>`;
      
      if (cats.length) {
        cats.forEach(c => {
          let title = c.title || c.categoryKey;
          let active = state.activeCategory === title ? "is-active" : "";
          html += `<button class="nav-item ${active}" type="button" data-action="route-category" data-category="${escapeHtml(title)}">${escapeHtml(title)}</button>`;
        });
      }
      nav.innerHTML = html;
    }

    function navigate(view, payload) {
      if (payload && payload.category !== undefined) {
        state.activeCategory = payload.category;
        state.activeFilters = { subCategory: "", size: "", sort: "recommended" };
      }
      if (payload && payload.productId) {
        state.activeProduct = getProductById(payload.productId);
        const initialSizes = availableFamilySizes(state.activeProduct);
        state.activeSize = initialSizes[0] || "Standard";
        const initialFits = availableFamilyFits(state.activeProduct, state.activeSize);
        state.activeFit = initialFits[0] || "";
        state.activeProduct = resolveFamilyVariant(state.activeProduct, {
          size: state.activeSize,
          fit: state.activeFit,
          colorKey: variantColorKey(state.activeProduct)
        }) || state.activeProduct;
        state.activeImageIndex = 0;
      }

      state.currentView = view;
      document.querySelectorAll("[data-view]").forEach(s => s.classList.add("d-none"));
      
      var activeSection = byId("view-" + view);
      if (activeSection) activeSection.classList.remove("d-none");

      renderHeaderBadges();
      renderNavFromCategories();
      renderView(view);

      var targetHash = "#view-" + view;
      if (window.location.hash !== targetHash) {
        window.history.pushState({ view: view }, "", targetHash);
      }
      window.scrollTo({ top: 0, behavior: "smooth" });
    }

    function renderView(view) {
      if (view === "plp") renderPLP();
      if (view === "pdp") renderPDP();
      if (view === "bag") renderBag();
      if (view === "checkout") renderCheckout();
      if (view === "orders") renderOrders();
      if (view === "regulations") renderRegulations();
    }


    function skuParts(value) {
      return String(value || "").trim().toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean);
    }

    function erpData(p) {
      return (p && p.erp && typeof p.erp === "object")
        ? p.erp
        : ((p && p.payload && p.payload.erp && typeof p.payload.erp === "object") ? p.payload.erp : {});
    }

    function productIdentityKey(p) {
      const erp = erpData(p);
      const variantTokens = new Set([
        ...skuParts(p?.colorName),
        ...arr(p?.sizes).flatMap(skuParts),
        ...arr(p?.fitOptions).flatMap(skuParts),
        ...skuParts(erp.supplierColor),
        ...skuParts(erp.supplierSize)
      ]);
      const baseTitle = skuParts(p?.title).filter(part => !variantTokens.has(part)).join("-");
      return [
        baseTitle,
        String(p?.category || p?.categoryKey || "").trim().toUpperCase(),
        String(p?.subCategory || "").trim().toUpperCase(),
        String(erp.genderFit || "").trim().toUpperCase(),
        String(erp.program || "").trim().toUpperCase(),
        String(erp.collection || "").trim().toUpperCase()
      ].join("|");
    }

    function meaningfulSkuPrefix(parts) {
      if(parts.length >= 2) return true;
      return parts.length === 1 && String(parts[0] || "").length >= 5;
    }

    function inferredSkuFamilyKey(p) {
      const sku = String(p?.itemCode || "").trim().toUpperCase();
      const style = String(p?.styleGroup || "").trim().toUpperCase();

      if(style && style !== sku) return `STYLE:${style}`;

      const erp = erpData(p);
      const supplierStyle = String(erp.supplierStyle || erp.style || "").trim().toUpperCase();
      if(supplierStyle && supplierStyle !== sku) return `SUPPLIER:${supplierStyle}`;

      if(!sku) return `ITEM:${String(itemId(p) || "").toUpperCase()}`;

      const parts = skuParts(sku);
      const identity = productIdentityKey(p);
      const peers = (state.catalog || []).filter(peer =>
        peer !== p &&
        peer?.itemCode &&
        productIdentityKey(peer) === identity
      );

      // Common delimited SKU stem.
      if(parts.length >= 2) {
        let family = parts;
        const maxTrim = Math.min(3, parts.length - 1);
        for(let trim = 1; trim <= maxTrim; trim += 1) {
          const prefix = parts.slice(0, parts.length - trim);
          if(!meaningfulSkuPrefix(prefix)) continue;

          const hasSibling = peers.some(peer => {
            const peerParts = skuParts(peer.itemCode);
            return peerParts.length > prefix.length &&
              prefix.every((part, index) => peerParts[index] === part);
          });

          if(hasSibling) family = prefix;
        }
        if(family.length < parts.length) return `SKU:${family.join("-")}`;
      }

      // Meaningful repeated token anywhere in the SKU.
      const generic = new Set(["SK", "SKU", "UNIFORM", "ITEM", "PRODUCT", "STYLE"]);
      const sharedTokens = parts
        .filter(part => !generic.has(part) && (part.length >= 4 || /\d/.test(part)))
        .filter(part => peers.some(peer => skuParts(peer.itemCode).includes(part)))
        .sort((a,b) => b.length - a.length || a.localeCompare(b));
      if(sharedTokens.length) return `SKU-TOKEN:${sharedTokens[0]}`;

      // Compact/non-delimited SKU family fallback.
      const compactSku = sku.replace(/[^A-Z0-9]/g, "");
      let bestPrefix = "";
      peers.forEach(peer => {
        const peerSku = String(peer.itemCode || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
        let i = 0;
        while(i < compactSku.length && i < peerSku.length && compactSku[i] === peerSku[i]) i += 1;
        const prefix = compactSku.slice(0, i);
        if(prefix.length >= 5 && prefix.length > bestPrefix.length) bestPrefix = prefix;
      });
      if(bestPrefix) return `SKU-PREFIX:${bestPrefix}`;

      return `SKU:${sku}`;
    }

    function productGroupKey(p) {
      return String(p?.shopGroupKey || inferredSkuFamilyKey(p) || p?.styleGroup || p?.itemCode || itemId(p) || "").toUpperCase();
    }

    function productVariants(p) {
      const key = productGroupKey(p);
      return (state.catalog || [])
        .filter(x => productGroupKey(x) === key)
        .sort((a,b) => String(a.itemCode||"").localeCompare(String(b.itemCode||"")));
    }

    function variantColorKey(v) {
      const name = String(v?.colorName || "").trim().toLowerCase();
      const hex = String(v?.colorHex || "").trim().toUpperCase();
      return name || hex ? `${name}|${hex}` : "";
    }

    function sameVariantColor(a, b) {
      const aKey = variantColorKey(a);
      const bKey = variantColorKey(b);
      if(!aKey && !bKey) return true;
      return aKey === bKey;
    }

    function uniqueOptions(values) {
      const seen = new Set();
      return values.filter(value => {
        const key = String(value || "").trim().toLowerCase();
        if(!key || seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    }

    function availableFamilySizes(p, fitValue="") {
      if(!p) return [];
      const family = productVariants(p).filter(v => sameVariantColor(v, p));
      const fitKey = String(fitValue || "").trim().toLowerCase();
      const candidates = fitKey
        ? family.filter(v => {
            const fits = arr(v.fitOptions).map(x => x.toLowerCase());
            return !fits.length || fits.includes(fitKey);
          })
        : family;
      return uniqueOptions(candidates.flatMap(v => arr(v.sizes)));
    }

    function availableFamilyFits(p, sizeValue="") {
      if(!p) return [];
      const family = productVariants(p).filter(v => sameVariantColor(v, p));
      const sizeKey = String(sizeValue || "").trim().toLowerCase();
      const candidates = sizeKey
        ? family.filter(v => {
            const sizes = arr(v.sizes).map(x => x.toLowerCase());
            return !sizes.length || sizes.includes(sizeKey);
          })
        : family;
      return uniqueOptions(candidates.flatMap(v => arr(v.fitOptions)));
    }

    function resolveFamilyVariant(p, { size="", fit="", colorKey="" } = {}) {
      if(!p) return null;
      let candidates = productVariants(p);
      const wantedColor = colorKey || variantColorKey(p);
      if(wantedColor) {
        const sameColor = candidates.filter(v => variantColorKey(v) === wantedColor);
        if(sameColor.length) candidates = sameColor;
      }

      const sizeKey = String(size || "").trim().toLowerCase();
      if(sizeKey && sizeKey !== "standard") {
        const sized = candidates.filter(v => {
          const sizes = arr(v.sizes).map(x => x.toLowerCase());
          return !sizes.length || sizes.includes(sizeKey);
        });
        if(sized.length) candidates = sized;
      }

      const fitKey = String(fit || "").trim().toLowerCase();
      if(fitKey) {
        const fitted = candidates.filter(v => {
          const fits = arr(v.fitOptions).map(x => x.toLowerCase());
          return !fits.length || fits.includes(fitKey);
        });
        if(fitted.length) candidates = fitted;
      }

      return candidates.find(v => itemId(v) === itemId(p)) || candidates[0] || p;
    }

    function coloredVariants(p) {
      const groups = new Map();
      productVariants(p).forEach(v => {
        const key = variantColorKey(v);
        if(!key || !v.colorName || !v.colorHex) return;
        if(!groups.has(key)) groups.set(key, []);
        groups.get(key).push(v);
      });

      return Array.from(groups.values()).map(group => {
        const preferred = group.find(v => {
          const sizes = arr(v.sizes);
          const fits = arr(v.fitOptions);
          const sizeOk = !state.activeSize || state.activeSize === "Standard" || !sizes.length || sizes.includes(state.activeSize);
          const fitOk = !state.activeFit || !fits.length || fits.includes(state.activeFit);
          return sizeOk && fitOk;
        });
        return preferred || group[0];
      });
    }

    function selectedProductForGroup(p, allowedGroup=[]) {
      const key = productGroupKey(p);
      const selectedId = state.cardVariantByGroup[key];
      const selected = selectedId ? getProductById(selectedId) : null;
      if(selected && (!allowedGroup.length || allowedGroup.some(item => itemId(item) === itemId(selected)))) return selected;
      return allowedGroup.find(item=>item.orderEligible!==false) || allowedGroup[0] || p;
    }

    function getFilteredProducts() {
      let items = (state.catalog || []).filter(x => x.active !== false && !["HIDDEN","ARCHIVED","DELETED","RETIRED"].includes(String(x.stockStatus||"").toUpperCase()));
      
      if (state.activeCategory && state.activeCategory !== "Favorites") {
        const normalize=v=>String(v||"").trim().toUpperCase().replace(/[^A-Z0-9]+/g,"_");
        const selected=(state.categories||[]).find(c=>normalize(c.title)===normalize(state.activeCategory)||normalize(c.categoryKey)===normalize(state.activeCategory));
        const keys=new Set([state.activeCategory,selected?.title,selected?.categoryKey].filter(Boolean).map(normalize));
        items = items.filter(x=>[x.category,x.categoryKey].some(v=>keys.has(normalize(v))));
      } else if (state.activeCategory === "Favorites") {
        items = items.filter(x => state.saved.includes(itemId(x)));
      }

      if (state.activeFilters.subCategory) {
        items = items.filter(x => String(x.subCategory || "").toLowerCase() === state.activeFilters.subCategory.toLowerCase());
      }

      if (state.activeFilters.size) {
        items = items.filter(x => arr(x.sizes).includes(state.activeFilters.size));
      }

      const grouped = new Map();
      items.forEach(function(p){
        const key = productGroupKey(p);
        if(!grouped.has(key)) grouped.set(key, []);
        grouped.get(key).push(p);
      });

      items = Array.from(grouped.values()).map(function(group){
        const base = group[0];
        return selectedProductForGroup(base, group);
      });

      const sort = state.activeFilters.sort;
      if (sort === "pointsAsc") items.sort((a,b) => Number(a.pointsCost||0) - Number(b.pointsCost||0));
      if (sort === "pointsDesc") items.sort((a,b) => Number(b.pointsCost||0) - Number(a.pointsCost||0));
      if (sort === "newest") items.reverse();

      return items;
    }

    function getCategoryTitle() {
      if (state.activeCategory === "Favorites") return "Saved Items";
      return state.activeCategory || "All Uniform Items";
    }

    function renderPLP() {
      var root = byId("plp-root");
      var products = getFilteredProducts();

      root.innerHTML =
        '<div class="plp-header">' +
          '<div>' +
            '<h1 class="plp-title serif">' + escapeHtml(getCategoryTitle()) + '</h1>' +
            '<p class="plp-count">' + products.length + ' product styles' + (state.catalogAccess?.adminPreview ? ' · Authorized catalog preview · ' + Number(state.catalogAccess.eligibleCount||0) + ' eligible SKUs for your profile' : ' available for your profile') + '</p>' +
          '</div>' +
          '<button class="btn btn-light btn-small" type="button" data-action="reset-filters">Clear Filters</button>' +
        '</div>' +
        '<div class="toolbar" aria-label="Product filters">' +
          '<div>' +
            '<label for="filter-subcategory">Sub Category</label>' +
            '<select id="filter-subcategory" data-filter="subCategory">' +
              '<option value="">All Sub Categories</option>' +
              [...new Set((state.catalog || []).map(x => x.subCategory).filter(Boolean))].sort().map(function(v){ return '<option value="' + escapeHtml(v) + '"' + (state.activeFilters.subCategory === v ? ' selected' : '') + '>' + escapeHtml(v) + '</option>'; }).join("") +
            '</select>' +
          '</div>' +
          '<div>' +
            '<label for="filter-size">Filter by Size</label>' +
            '<select id="filter-size" data-filter="size">' +
              '<option value="">All Sizes</option>' +
              '<option value="XS"' + (state.activeFilters.size === "XS" ? " selected" : "") + '>XS</option>' +
              '<option value="S"' + (state.activeFilters.size === "S" ? " selected" : "") + '>S</option>' +
              '<option value="M"' + (state.activeFilters.size === "M" ? " selected" : "") + '>M</option>' +
              '<option value="L"' + (state.activeFilters.size === "L" ? " selected" : "") + '>L</option>' +
              '<option value="XL"' + (state.activeFilters.size === "XL" ? " selected" : "") + '>XL</option>' +
            '</select>' +
          '</div>' +
          '<div>' +
            '<label for="filter-sort">Sort By</label>' +
            '<select id="filter-sort" data-filter="sort">' +
              '<option value="recommended"' + (state.activeFilters.sort === "recommended" ? " selected" : "") + '>Recommended</option>' +
              '<option value="newest"' + (state.activeFilters.sort === "newest" ? " selected" : "") + '>New Arrivals</option>' +
              '<option value="pointsAsc"' + (state.activeFilters.sort === "pointsAsc" ? " selected" : "") + '>Points: Low to High</option>' +
              '<option value="pointsDesc"' + (state.activeFilters.sort === "pointsDesc" ? " selected" : "") + '>Points: High to Low</option>' +
            '</select>' +
          '</div>' +
        '</div>' +
        renderProductGrid(products);
    }

    function renderProductGrid(products) {
      if (products.length === 0) {
        if(!state.bootstrapReceived)return '<div class="empty-state"><h2 class="serif">Catalog not synchronized</h2><p>Refresh to retry the Uniform Center connection.</p><button class="btn btn-small" type="button" data-action="sync-catalog">Refresh catalog</button></div>';
        if(!(state.catalog||[]).length)return '<div class="empty-state"><h2 class="serif">No uniform items available for your profile</h2><p>Uniform Control must assign active items to your current job role, department and base. Contact Uniform Control if you believe your eligibility is incorrect.</p><button class="btn btn-small" type="button" data-action="sync-catalog">Refresh catalog</button></div>';
        return '<div class="empty-state"><h2 class="serif">No pieces found</h2><p>Try clearing filters or checking other categories.</p></div>';
      }
      var html = '<div class="product-grid">';
      products.forEach(function(p) {
        var id = itemId(p);
        var isFav = state.saved.includes(id);
        var imgUrl = itemImage(p);
        
        var imgTag = imgUrl ? `<img class="product-card-image" src="${escapeHtml(imgUrl)}" alt="${escapeHtml(p.title)}">` : `<div class="fallback-img" style="width:100%;height:100%;background:#eef2f7;display:flex;align-items:center;justify-content:center;font-weight:900;color:#94a3b8;font-size:14px;">SKANDI</div>`;
        var saleTag = p.stockStatus === "LOW_STOCK" ? '<span class="sale-tag" style="background:#b45309;">Low Stock</span>' : (p.stockStatus === "OUT_OF_STOCK" ? '<span class="sale-tag" style="background:#b42318;">Out of Stock</span>' : "");

        html +=
          '<article class="product-card" tabindex="0" data-action="open-product" data-product-id="' + escapeHtml(id) + '" aria-label="Open ' + escapeHtml(p.title) + '">' +
            '<div class="product-media">' +
              saleTag +
              '<button class="favorite-btn' + (isFav ? " is-favorite" : "") + '" type="button" data-action="toggle-favorite" data-product-id="' + escapeHtml(id) + '">♥</button>' +
              imgTag +
            '</div>' +
            '<div class="product-info">' +
              '<h2 class="product-title">' + escapeHtml(p.title) + '</h2>' +
              '<p class="product-price">' + formatPoints(p.pointsCost) + '</p>' +
              (p.orderEligible===false ? '<p class="product-rating" style="font-weight:800;color:#9a3412;">Catalog preview · not eligible to request</p>' : '') +
              '<p class="product-rating">' + escapeHtml(p.category || "Uniform") + (p.subCategory ? ` / ${escapeHtml(p.subCategory)}` : "") + (p.itemCode ? ` · ${escapeHtml(p.itemCode)}` : "") + '</p>' +
              (function(){
                const variants=coloredVariants(p);
                if(variants.length<=1) return "";
                return '<div class="swatch-row">' +
                  variants.map(function(v){
                    return '<button class="swatch ' + (itemId(v)===id?'is-active':'') + '" type="button" data-action="select-card-color" data-product-id="' + escapeHtml(itemId(v)) + '" title="' + escapeHtml(v.colorName) + '" aria-label="' + escapeHtml(v.colorName) + '" style="background-color:' + escapeHtml(v.colorHex) + ';"></button>';
                  }).join("") +
                '</div><div class="swatch-label">' + escapeHtml(p.colorName || "") + '</div>';
              })() +
            '</div>' +
          '</article>';
      });
      html += '</div>';
      return html;
    }

    function renderPDP() {
      var p = state.activeProduct;
      if (!p) { navigate("home"); return; }

      var sizes = availableFamilySizes(p, state.activeFit);
      if(!sizes.length) sizes = ["Standard"];
      if(!state.activeSize || !sizes.includes(state.activeSize)) state.activeSize = sizes[0];

      var fits = availableFamilyFits(p, state.activeSize);
      if(fits.length && !fits.includes(state.activeFit)) state.activeFit = fits[0];
      if(!fits.length) state.activeFit = "";

      var resolvedVariant = resolveFamilyVariant(p, {
        size: state.activeSize,
        fit: state.activeFit,
        colorKey: variantColorKey(p)
      });
      if(resolvedVariant) {
        p = resolvedVariant;
        state.activeProduct = resolvedVariant;
      }

      // Recalculate selectors against the resolved SKU so every option shown is available
      // within the selected color family.
      sizes = availableFamilySizes(p, state.activeFit);
      if(!sizes.length) sizes = ["Standard"];
      if(!sizes.includes(state.activeSize)) state.activeSize = sizes[0];
      fits = availableFamilyFits(p, state.activeSize);
      if(fits.length && !fits.includes(state.activeFit)) state.activeFit = fits[0];
      if(!fits.length) state.activeFit = "";

      var finalVariant = resolveFamilyVariant(p, {
        size: state.activeSize,
        fit: state.activeFit,
        colorKey: variantColorKey(p)
      });
      if(finalVariant) {
        p = finalVariant;
        state.activeProduct = finalVariant;
      }

      var gallery = itemGallery(p);
      if(state.activeImageIndex >= gallery.length) state.activeImageIndex = 0;
      var activeImage = gallery[state.activeImageIndex] || "";

      var galleryHtml =
        '<div>' +
          '<div class="pdp-gallery-main">' +
            (activeImage
              ? '<img src="' + escapeHtml(activeImage) + '" alt="' + escapeHtml(p.title) + '">'
              : '<div style="font-size:24px;font-weight:900;color:#94a3b8;">SKANDI</div>') +
          '</div>' +
          (gallery.length > 1
            ? '<div class="pdp-thumbnails">' +
                gallery.map(function(imgUrl,index){
                  return '<button class="pdp-thumb ' + (index===state.activeImageIndex?'is-active':'') + '" type="button" data-action="select-pdp-image" data-image-index="' + index + '"><img src="' + escapeHtml(imgUrl) + '" alt="' + escapeHtml(p.title) + ' image ' + (index+1) + '"></button>';
                }).join("") +
              '</div>'
            : '') +
        '</div>';

      var sizeButtons = sizes.map(s =>
        '<button class="size-option ' + (state.activeSize === s ? "is-active" : "") + '" type="button" data-action="select-pdp-size" data-size="' + escapeHtml(s) + '">' + escapeHtml(s) + '</button>'
      ).join("");

      var fitHtml = fits.length
        ? '<div class="selector-block">' +
            '<div class="selector-label">Fit <span class="selected-meta">' + escapeHtml(state.activeFit || "") + '</span></div>' +
            '<div class="size-grid">' +
              fits.map(function(f){
                return '<button class="size-option ' + (state.activeFit===f?'is-active':'') + '" type="button" data-action="select-pdp-fit" data-fit="' + escapeHtml(f) + '">' + escapeHtml(f) + '</button>';
              }).join("") +
            '</div>' +
          '</div>'
        : "";

      var variants = coloredVariants(p);
      var colorHtml = variants.length > 1
        ? '<div class="selector-block">' +
            '<div class="selector-label">Color <span class="selected-meta">' + escapeHtml(p.colorName || "") + '</span></div>' +
            '<div class="variant-selector">' +
              variants.map(function(v){
                return '<button class="variant-color-button ' + (variantColorKey(v)===variantColorKey(p)?'is-active':'') + '" type="button" data-action="select-pdp-color" data-product-id="' + escapeHtml(itemId(v)) + '" title="' + escapeHtml(v.colorName) + '" aria-label="' + escapeHtml(v.colorName) + '" style="background:' + escapeHtml(v.colorHex) + '"></button>';
              }).join("") +
            '</div>' +
          '</div>'
        : "";

      var entitlementDisabled = p.orderEligible === false;
      var replacementDisabled = p.replacementEligible === false;
      var replacementText = p.replacementPending
        ? "REQUEST IN PROGRESS"
        : (p.replacementNextEligibleAt
            ? "REPLACEMENT AVAILABLE " + new Date(p.replacementNextEligibleAt).toLocaleDateString()
            : "REPLACEMENT NOT YET AVAILABLE");

      byId("pdp-root").innerHTML =
        '<div class="pdp-layout">' +
          '<div>' + galleryHtml + '</div>' +
          '<aside class="pdp-panel" aria-label="Product purchase panel">' +
            '<div class="breadcrumb">' +
              '<button type="button" data-action="route-category" data-category="' + escapeHtml(p.category) + '">' + escapeHtml(p.category || "Catalog") + '</button>' +
              (p.subCategory ? ' / <button type="button" data-action="route-subcategory" data-subcategory="' + escapeHtml(p.subCategory) + '">' + escapeHtml(p.subCategory) + '</button>' : '') +
              ' / <span>' + escapeHtml(p.itemCode || "") + '</span>' +
            '</div>' +
            '<h1 class="pdp-title serif">' + escapeHtml(p.title) + '</h1>' +
            '<p class="pdp-price">' + formatPoints(p.pointsCost) + '</p>' +
            '<div class="pdp-review">' +
              (p.colorName ? escapeHtml(p.colorName) + ' · ' : '') +
              (p.stockStatus === "LOW_STOCK" ? '<span style="color:#b45309;font-weight:800;">Low Stock</span>' : (p.stockStatus === "OUT_OF_STOCK" ? '<span style="color:#b42318;font-weight:800;">Out of Stock</span>' : 'In Stock')) +
            '</div>' +

            colorHtml +

            '<div class="selector-block">' +
              '<div class="selector-label">Size <button class="size-guide-link" type="button" data-action="open-size-guide">Size Guide</button></div>' +
              '<div class="size-grid">' + sizeButtons + '</div>' +
              '<p id="pdp-message" class="pdp-message"></p>' +
            '</div>' +

            fitHtml +

            (p.itemRegulations ? '<div class="item-regulation-callout"><strong>ITEM UNIFORM REGULATION</strong>' + escapeHtml(p.itemRegulations) + '</div>' : '') +

            (entitlementDisabled ? '<p class="item-regulation-callout">Catalog preview only. Your staff profile does not match this item’s eligibility requirements.</p>' : '') +
            '<button class="btn btn-full' + ((p.stockStatus === "OUT_OF_STOCK" || replacementDisabled || entitlementDisabled) ? ' btn-disabled' : '') + '" type="button" data-action="add-to-bag"' + ((p.stockStatus === "OUT_OF_STOCK" || replacementDisabled || entitlementDisabled) ? ' disabled' : '') + '>' +
              (entitlementDisabled ? 'NOT ELIGIBLE TO REQUEST' : p.stockStatus === "OUT_OF_STOCK" ? 'OUT OF STOCK' : (replacementDisabled ? escapeHtml(replacementText) : 'ADD TO REQUEST BAG')) +
            '</button>' +

            '<div class="accordion">' +
              '<div class="accordion-item is-open">' +
                '<button class="accordion-header" type="button" data-action="toggle-accordion">Description <span>+</span></button>' +
                '<div class="accordion-body"><p>' + escapeHtml(p.description || "Approved SKANDI uniform item.") + '</p></div>' +
              '</div>' +
              '<div class="accordion-item">' +
                '<button class="accordion-header" type="button" data-action="toggle-accordion">Details <span>+</span></button>' +
                '<div class="accordion-body"><p>' + escapeHtml(p.details || "No additional product details have been added.") + '</p></div>' +
              '</div>' +
              '<div class="accordion-item">' +
                '<button class="accordion-header" type="button" data-action="toggle-accordion">Care Instructions <span>+</span></button>' +
                '<div class="accordion-body"><p>' + escapeHtml(p.careInstructions || "Follow the care label attached to the garment.") + '</p></div>' +
              '</div>' +
              '<div class="accordion-item">' +
                '<button class="accordion-header" type="button" data-action="toggle-accordion">Issue & Replacement <span>+</span></button>' +
                '<div class="accordion-body"><div class="issue-cycle-grid">' +
                  '<div class="issue-cycle-card"><strong>Initial Issue</strong><span>' + (Number(p.initialIssueQuantity||0) ? escapeHtml(String(p.initialIssueQuantity)) + ' in starting pack' : 'Not configured') + '</span></div>' +
                  '<div class="issue-cycle-card"><strong>Replacement Cycle</strong><span>' + (Number(p.replacementCycleMonths||0) ? escapeHtml(String(p.replacementCycleMonths)) + ' months' : 'No cycle configured') + '</span></div>' +
                '</div>' +
                (p.replacementMessage ? '<p style="margin-top:12px;font-weight:800;color:#b42318;">' + escapeHtml(p.replacementMessage) + '</p>' : '') +
                '</div>' +
              '</div>' +
              '<div class="accordion-item">' +
                '<button class="accordion-header" type="button" data-action="toggle-accordion">Item Uniform Regulations <span>+</span></button>' +
                '<div class="accordion-body"><p>' + escapeHtml(p.itemRegulations || "No additional item-specific regulation. The general SKANDI Uniform Regulations apply.") + '</p></div>' +
              '</div>' +
              '<div class="accordion-item">' +
                '<button class="accordion-header" type="button" data-action="toggle-accordion">Eligibility <span>+</span></button>' +
                '<div class="accordion-body"><div class="eligibility-grid">' +
                  '<div class="eligibility-chip"><strong>Role</strong><span>' + escapeHtml(arr(p.availableRoles).join(", ") || "ALL") + '</span></div>' +
                  '<div class="eligibility-chip"><strong>Department</strong><span>' + escapeHtml(arr(p.availableDepartments).join(", ") || "ALL") + '</span></div>' +
                  '<div class="eligibility-chip"><strong>Base</strong><span>' + escapeHtml(arr(p.availableBases).join(", ") || "ALL") + '</span></div>' +
                '</div></div>' +
              '</div>' +
              '<div class="accordion-item">' +
                '<button class="accordion-header" type="button" data-action="toggle-accordion">Uniform Regulations <span>+</span></button>' +
                '<div class="accordion-body">' +
                  '<p>' + escapeHtml(state.policy?.title || "SKANDI Uniform Regulations") + ' · Version ' + escapeHtml(state.policy?.policyVersion || "Current") + '</p>' +
                  '<div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:12px;">' +
                    '<button class="btn btn-light btn-small" type="button" data-action="route-regulations">READ FULL REGULATIONS</button>' +
                    '<button class="btn btn-light btn-small" type="button" data-action="download-regulations">DOWNLOAD PDF</button>' +
                  '</div>' +
                '</div>' +
              '</div>' +
            '</div>' +
          '</aside>' +
        '</div>';
    }

    function addToBag() {
      var p = resolveFamilyVariant(state.activeProduct, {
        size: state.activeSize,
        fit: state.activeFit,
        colorKey: variantColorKey(state.activeProduct)
      }) || state.activeProduct;
      state.activeProduct = p;
      if(!p || !state.activeSize || p.stockStatus === "OUT_OF_STOCK" || p.replacementEligible === false || p.orderEligible === false) return;
      if(availableFamilyFits(p, state.activeSize).length && !state.activeFit) return;
      var id = itemId(p);
      var existing = state.cart.find(x => x.itemId === id && x.size === state.activeSize && x.fit === state.activeFit);
      
      if(existing) existing.quantity += 1;
      else {
        state.cart.push({
          itemId: id, title: p.title, itemCode: p.itemCode, category: p.category,
          styleGroup: p.styleGroup || p.itemCode, colorName: p.colorName || "",
          size: state.activeSize, fit: state.activeFit || "", quantity: 1,
          pointsCost: Number(p.pointsCost || 0), imageUrl: itemImage(p)
        });
      }
      
      renderHeaderBadges();
      var msg = byId("pdp-message");
      if(msg) { msg.style.color = "var(--hm-success)"; msg.textContent = "Added to uniform request."; }
      showToast(p.title + " added to bag");
    }

    function renderBag() {
      var root = byId("bag-root");
      var totalPts = calculateTotalPoints();
      
      if (state.cart.length === 0) {
        root.innerHTML =
          '<div style="padding: 44px 0 82px;">' +
            '<h1 class="page-heading serif">Request Bag</h1>' +
            '<div class="empty-state"><h2 class="serif">Your bag is empty</h2><p>Add approved uniform items to submit a request.</p><button class="btn" type="button" data-action="route-category" data-category="">CONTINUE SHOPPING</button></div>' +
          '</div>';
        return;
      }

      var itemsHtml = "";
      state.cart.forEach(function(item, index) {
        var imgUrl = item.imageUrl;
        var imgHtml = imgUrl ? `<img src="${escapeHtml(imgUrl)}" alt="${escapeHtml(item.title)}">` : `<div class="fallback-img">SKANDI</div>`;
        itemsHtml +=
          '<article class="bag-line">' +
            imgHtml +
            '<div>' +
              '<h2 class="bag-line-title serif">' + escapeHtml(item.title) + '</h2>' +
              '<p class="bag-line-meta">Code: ' + escapeHtml(item.itemCode || "") + '</p>' +
              (item.colorName ? '<p class="bag-line-meta">Color: ' + escapeHtml(item.colorName) + '</p>' : '') +
              '<p class="bag-line-meta">Size: ' + escapeHtml(item.size) + '</p>' +
              (item.fit ? '<p class="bag-line-meta">Fit: ' + escapeHtml(item.fit) + '</p>' : '') +
              '<p class="bag-line-price">' + formatPoints(item.pointsCost) + ' each</p>' +
              '<div class="quantity-row">' +
                '<button class="qty-btn" type="button" data-action="decrement-cart" data-cart-index="' + index + '">−</button>' +
                '<span class="qty-value">' + item.quantity + '</span>' +
                '<button class="qty-btn" type="button" data-action="increment-cart" data-cart-index="' + index + '">+</button>' +
                '<button class="trash-btn" type="button" data-action="remove-cart" data-cart-index="' + index + '">🗑</button>' +
              '</div>' +
            '</div>' +
          '</article>';
      });

      root.innerHTML =
        '<div class="bag-layout">' +
          '<section>' +
            '<h1 class="page-heading serif">Request Bag</h1>' +
            '<div class="bag-items">' + itemsHtml + '</div>' +
          '</section>' +
          '<aside class="summary-card">' +
            '<h2 class="summary-title serif">Request Summary</h2>' +
            '<div class="summary-row"><span>Available Points</span><strong>' + formatPoints(state.wallet?.availablePoints || 0) + '</strong></div>' +
            '<div class="summary-row summary-total" style="border-top:1px solid var(--hm-border-muted);"><span>Total Cost</span><strong>' + formatPoints(totalPts) + '</strong></div>' +
            '<p class="shipping-note">Points will be held upon submission pending Uniform Control approval.</p>' +
            '<button class="btn btn-full" type="button" data-action="route-checkout">PROCEED TO SUBMIT</button>' +
          '</aside>' +
        '</div>';
    }

    function renderCheckout() {
      var root = byId("checkout-root");
      var totalPts = calculateTotalPoints();

      if (state.lastOrderCode && state.cart.length === 0) {
        root.innerHTML =
          '<div style="padding: 44px 0 82px;">' +
            '<div class="success-panel">' +
              '<div class="success-icon">✓</div>' +
              '<h2 class="serif">Request Submitted</h2>' +
              '<p>Your uniform request has been successfully sent to Uniform Control.</p>' +
              '<p><strong>Total points reserved:</strong> ' + formatPoints(state.lastOrderPoints) + '</p>' +
              '<button class="btn" type="button" data-action="route-home" style="margin-top:20px;">RETURN TO PORTAL</button>' +
            '</div>' +
          '</div>';
        return;
      }

      if (state.cart.length === 0) {
        navigate("bag"); return;
      }

      root.innerHTML =
        '<div class="checkout-layout">' +
          '<section>' +
            '<h1 class="page-heading serif">Submit Request</h1>' +
            '<div class="checkout-accordion">' +
              '<article class="checkout-step is-open">' +
                '<button class="checkout-step-header" type="button" style="cursor:default;">' +
                  '<span>Step 1: Request Details</span>' +
                '</button>' +
                '<div class="checkout-step-body" style="max-height:760px; padding:20px;">' +
                  '<div class="form-grid">' +
                    '<div class="form-field form-field-full">' +
                      '<label>Employee Name</label>' +
                      '<input type="text" readonly disabled value="' + escapeHtml(state.profile?.displayName || state.profile?.skId || "Staff") + '">' +
                    '</div>' +
                    '<div class="form-field form-field-full">' +
                      '<label for="req-note">Note for Uniform Control (Optional)</label>' +
                      '<textarea id="req-note" rows="3" placeholder="Add any necessary sizing notes or duty details here...">' + escapeHtml(state.requestNote) + '</textarea>' +
                    '</div>' +
                  '</div>' +
                  '<p id="submit-error" class="form-error"></p>' +
                  '<button class="btn" type="button" data-action="submit-order" style="margin-top:16px;">CONFIRM & SUBMIT (' + formatPoints(totalPts) + ')</button>' +
                '</div>' +
              '</article>' +
            '</div>' +
          '</section>' +
          '<aside class="summary-card">' +
            '<h2 class="summary-title serif">Request Summary</h2>' +
            '<div class="summary-row"><span>Items</span><strong>' + getBagCount() + '</strong></div>' +
            '<div class="summary-row summary-total"><span>Total Cost</span><strong>' + formatPoints(totalPts) + '</strong></div>' +
            '<p class="shipping-note">Review your selections carefully. Once approved by Uniform Control, items will be dispatched to your base station.</p>' +
          '</aside>' +
        '</div>';
    }
    
    function renderPolicyBody(body) {
      const raw = String(body || "").trim();
      if(!raw) return '<p>No Uniform Regulations have been published yet.</p>';

      const lines = raw.split(/\r?\n/);
      let html = "";
      let listOpen = false;

      function closeList(){
        if(listOpen){ html += "</ul>"; listOpen = false; }
      }

      lines.forEach(function(line){
        const t = String(line || "").trim();
        if(!t){ closeList(); return; }

        if(/^[-•]\s+/.test(t)){
          if(!listOpen){ html += "<ul>"; listOpen = true; }
          html += "<li>" + escapeHtml(t.replace(/^[-•]\s+/, "")) + "</li>";
          return;
        }

        closeList();

        if(/^\d+(\.\d+)*[\.\s]/.test(t) || /^[A-Z][A-Z0-9 &/()'-]{5,}$/.test(t)){
          html += "<h2>" + escapeHtml(t) + "</h2>";
        } else {
          html += "<p>" + escapeHtml(t) + "</p>";
        }
      });

      closeList();
      return html;
    }

    function downloadUniformRegulations() {
      const policyUrl = String(state.policy?.pdfUrl || "").trim();

      if(/^https:\/\//i.test(policyUrl)){
        const a = document.createElement("a");
        a.href = policyUrl;
        a.target = "_blank";
        a.rel = "noopener";
        a.download = "";
        document.body.appendChild(a);
        a.click();
        a.remove();
        return;
      }

      if(!state.policy?.updatedAt)return showToast("No current policy is available.");
      post("UNIFORM_EMPLOYEE_POLICY_PDF",{policyId:state.policy.id,policyVersion:state.policy.policyVersion,updatedAt:state.policy.updatedAt});
    }

    function receiveRegulations(file){
      if(!state.policy || file?.policyId!==state.policy.id || file.updatedAt!==state.policy.updatedAt) return;
      try{
        const raw=atob(file.base64);
        if(!raw.startsWith("%PDF-")) throw Error();
        const url=URL.createObjectURL(new Blob([Uint8Array.from(raw,c=>c.charCodeAt(0))],{type:"application/pdf"}));
        const a=document.createElement("a");a.href=url;a.download=file.fileName;a.click();
        setTimeout(()=>URL.revokeObjectURL(url),60000);
      }catch{showToast("Could not open the current regulations PDF.")}
    }

    function renderRegulations() {
      const root = byId("regulations-root");
      const policy = state.policy || {};
      if(!policy.updatedAt || !policy.body){
        root.innerHTML='<div class="reg-card"><h3>Uniform Regulations</h3><p>No current regulations are available for acknowledgement.</p><button class="btn" data-action="route-category" data-category="">Back to catalog</button></div>';
        return;
      }

      root.innerHTML =
        '<div class="regulations-shell">' +
          '<section class="regulations-hero">' +
            '<div>' +
              '<p class="regulations-kicker">SKANDI Staff Uniform</p>' +
              '<h1 class="regulations-title serif">' + escapeHtml(policy.title || "Uniform Regulations") + '</h1>' +
              '<div class="regulations-meta">' +
                '<span>Version: <strong>' + escapeHtml(policy.policyVersion || "Current") + '</strong></span>' +
                (policy.effectiveDate ? '<span>Effective: <strong>' + escapeHtml(policy.effectiveDate) + '</strong></span>' : '') +
                (policy.documentId ? '<span>Document: <strong>' + escapeHtml(policy.documentId) + '</strong></span>' : '') +
              '</div>' +
            '</div>' +
            '<div class="regulations-actions">' +
              '<button class="btn btn-light" type="button" data-action="download-regulations">Download PDF</button>' +
              '<button class="btn" type="button" data-action="route-category" data-category="">Back to Catalog</button>' +
            '</div>' +
          '</section>' +
          '<div class="regulations-layout">' +
            '<article class="regulations-document">' + renderPolicyBody(policy.body) + '</article>' +
            '<aside class="regulations-side">' +
              '<div class="reg-card">' +
                '<h3>Applies together</h3>' +
                '<p>General Uniform Regulations apply to every uniform item. Product-specific regulations shown on an item page apply in addition to this document.</p>' +
              '</div>' +
              '<div class="reg-card">' +
                '<h3>Acknowledgement</h3>' +
                '<p>Confirm that you have read the current Uniform Regulations. Your acknowledgement is recorded against the active policy version.</p>' +
                '<label class="policy-ack"><input id="policy-ack-checkbox" type="checkbox" ' + (state.policyAcknowledged ? 'checked disabled' : '') + '> <span>I have read and understand the current SKANDI Uniform Regulations.</span></label>' +
                '<button class="btn btn-full' + (state.policyAcknowledged ? ' btn-disabled' : '') + '" style="margin-top:14px;" type="button" data-action="ack-regulations" ' + (state.policyAcknowledged ? 'disabled' : '') + '>' + (state.policyAcknowledged ? 'ACKNOWLEDGED' : 'ACKNOWLEDGE REGULATIONS') + '</button>' +
              '</div>' +
              '<div class="reg-card">' +
                '<h3>Product eligibility</h3>' +
                '<p>The catalog is already filtered for your staff profile. Role, department and base requirements are shown on each product detail page.</p>' +
              '</div>' +
            '</aside>' +
          '</div>' +
        '</div>';
    }

    function renderOrders() {
      var root = byId("orders-root");
      if(!state.orders || !state.orders.length) {
        root.innerHTML = '<div class="empty-state"><h2 class="serif">No Orders</h2><p>You have not submitted any uniform requests yet.</p></div>';
        return;
      }
      var html = '<div style="display:grid;gap:14px;">';
      state.orders.forEach(o => {
        html += `<div class="bag-line" style="grid-template-columns:1fr; padding:24px;">
          <h2 class="bag-line-title serif">Order ${escapeHtml(o.orderNumber)}</h2>
          <p class="bag-line-meta">Status: <strong>${escapeHtml(o.status)}</strong></p>
          <p class="bag-line-meta">${escapeHtml(o.summary||"")}</p>
          <p class="bag-line-price" style="margin-bottom:0;">${formatPoints(o.totalPoints)}</p>
        </div>`;
      });
      html += '</div>';
      root.innerHTML = html;
    }

    function toggleFav(id) {
      if(state.saved.includes(id)) state.saved = state.saved.filter(x=>x!==id);
      else state.saved.push(id);
      renderHeaderBadges();
      if(state.currentView === "plp") renderPLP();
    }


    function requestUniformSync(showMessage=true) {
      if(showMessage) setStatus("Synchronizing Uniform Center...");
      post("UNIFORM_EMPLOYEE_BOOTSTRAP");
    }

    function installUniformSyncRecovery() {
      // Startup retries cover the Wix iframe/Velo listener race.
      [250, 1200, 3500, 7000].forEach(function(delay) {
        window.setTimeout(function() {
          if(!state.bootstrapReceived) {
            requestUniformSync(delay > 250);
          }
        }, delay);
      });

      // Keep staff eligibility, balances, policy, orders and catalog current.
      window.setInterval(function() {
        if(document.visibilityState === "visible") {
          requestUniformSync(false);
        }
      }, 60000);

      document.addEventListener("visibilitychange", function() {
        if(document.visibilityState === "visible" && state.bootstrapReceived) {
          requestUniformSync(false);
        }
      });
    }

    // EVENT LISTENERS
    document.addEventListener("click", function(e) {
      var btn = e.target.closest("[data-action]");
      if(!btn) return;
      var action = btn.getAttribute("data-action");
      if(action==="sync-catalog"){e.preventDefault();requestUniformSync();return;}
      if (action === "admin-login") {
        const modal = byId("admin-auth-modal");
        const copy = byId("admin-auth-copy");
        if (modal) modal.classList.remove("d-none");
        if (copy) copy.textContent = "Checking your staff permissions…";
        post("UNIFORM_EMPLOYEE_ADMIN_LOGIN", {});
        return;
      }
      if (action === "close-admin-auth") {
        const modal = byId("admin-auth-modal");
        if (modal) modal.classList.add("d-none");
        return;
      }
      
      if (action !== "open-product") { e.preventDefault(); e.stopPropagation(); }

      if (action === "route-home") navigate("home");
      if (action === "route-bag") navigate("bag");
      if (action === "route-checkout") {
        if(state.cart.length) navigate("checkout");
        else showToast("Your bag is empty.");
      }
      if (action === "sync-uniform") {
        requestUniformSync(true);
        showToast("Synchronizing Uniform Center…");
      }
      if (action === "route-regulations") navigate("regulations");
      if (action === "download-regulations") downloadUniformRegulations();
      if (action === "ack-regulations") {
        const box = byId("policy-ack-checkbox");
        if(!box || !box.checked){
          showToast("Confirm that you have read the regulations first.");
        } else if(state.policy?.policyId || state.policy?.id) {
          btn.textContent = "RECORDING...";
          btn.disabled = true;
          post("UNIFORM_EMPLOYEE_ACK_POLICY", {
            policyId: state.policy.policyId || state.policy.id,
            policyVersion: state.policy.policyVersion || "",
            updatedAt:state.policy.updatedAt,confirmed:true
          });
          clearTimeout(policyWait);
          policyWait=setTimeout(()=>{if(state.currentView==="regulations")renderRegulations();showToast("Receipt unconfirmed. Refresh to check.")},20000);
        }
      }
      if (action === "route-orders") navigate("orders");
      if (action === "route-favorites") navigate("plp", {category: "Favorites"});
      
      if (action === "route-category") {
        navigate("plp", {category: btn.getAttribute("data-category") || ""});
      }
      if (action === "route-subcategory") {
        state.activeCategory = "";
        state.activeFilters = { subCategory: btn.getAttribute("data-subcategory") || "", size: "", sort: "recommended" };
        navigate("plp");
      }
      if (action === "open-product") {
        navigate("pdp", {productId: btn.getAttribute("data-product-id")});
      }
      if (action === "toggle-favorite") toggleFav(btn.getAttribute("data-product-id"));
      if (action === "select-card-color") {
        const variant=getProductById(btn.getAttribute("data-product-id"));
        if(variant){
          state.cardVariantByGroup[productGroupKey(variant)]=itemId(variant);
          renderPLP();
        }
      }
      if (action === "reset-filters") { state.activeFilters = {subCategory:"", size:"", sort:"recommended"}; renderPLP(); }
      
      if (action === "select-pdp-size") {
        state.activeSize = btn.getAttribute("data-size");
        state.activeProduct = resolveFamilyVariant(state.activeProduct, {
          size: state.activeSize,
          fit: state.activeFit,
          colorKey: variantColorKey(state.activeProduct)
        }) || state.activeProduct;
        renderPDP();
      }
      if (action === "select-pdp-fit") {
        state.activeFit = btn.getAttribute("data-fit");
        state.activeProduct = resolveFamilyVariant(state.activeProduct, {
          size: state.activeSize,
          fit: state.activeFit,
          colorKey: variantColorKey(state.activeProduct)
        }) || state.activeProduct;
        renderPDP();
      }
      if (action === "select-pdp-image") { state.activeImageIndex = Number(btn.getAttribute("data-image-index")||0); renderPDP(); }
      if (action === "select-pdp-color") {
        const variant=getProductById(btn.getAttribute("data-product-id"));
        if(variant){
          const nextSizes = availableFamilySizes(variant, state.activeFit);
          if(!state.activeSize || !nextSizes.includes(state.activeSize)) state.activeSize = nextSizes[0] || "Standard";

          const nextFits = availableFamilyFits(variant, state.activeSize);
          if(nextFits.length && !nextFits.includes(state.activeFit)) state.activeFit = nextFits[0];
          if(!nextFits.length) state.activeFit = "";

          state.activeProduct = resolveFamilyVariant(variant, {
            size: state.activeSize,
            fit: state.activeFit,
            colorKey: variantColorKey(variant)
          }) || variant;
          state.activeImageIndex=0;
          state.cardVariantByGroup[productGroupKey(variant)]=itemId(state.activeProduct);
          renderPDP();
        }
      }
      if (action === "add-to-bag") addToBag();
      
      if (action === "open-size-guide") byId("size-guide-modal").classList.remove("d-none");
      if (action === "close-size-guide") byId("size-guide-modal").classList.add("d-none");
      
      if (action === "toggle-accordion") {
        var item = btn.closest(".accordion-item");
        if(item) item.classList.toggle("is-open");
      }
      
      if (action === "increment-cart") { var idx = Number(btn.getAttribute("data-cart-index")); if(state.cart[idx]) { state.cart[idx].quantity++; renderHeaderBadges(); renderBag(); } }
      if (action === "decrement-cart") { var idx = Number(btn.getAttribute("data-cart-index")); if(state.cart[idx]) { state.cart[idx].quantity--; if(state.cart[idx].quantity<=0) state.cart.splice(idx,1); renderHeaderBadges(); renderBag(); } }
      if (action === "remove-cart") { var idx = Number(btn.getAttribute("data-cart-index")); if(state.cart[idx]) { state.cart.splice(idx,1); renderHeaderBadges(); renderBag(); } }
      
      if (action === "submit-order") {
        if(!state.cart.length) { showToast("Bag is empty"); return; }
        state.requestNote = byId("req-note") ? byId("req-note").value : "";
        post("UNIFORM_EMPLOYEE_SUBMIT_ORDER", { items: state.cart, note: state.requestNote });
        // Disable button visually
        btn.textContent = "SUBMITTING...";
        btn.style.opacity = "0.7";
        btn.style.pointerEvents = "none";
      }
    });

    document.addEventListener("change", function(e) {
      var filter = e.target.getAttribute("data-filter");
      if (filter) {
        state.activeFilters[filter] = e.target.value;
        renderPLP();
      }
    });

    // SKANDI BACKEND MESSAGE LISTENER
    window.addEventListener("message", e => {
      const m = e.data || {};
      if(m.source !== PARENT) return;
      
      if(m.type === "UNIFORM_EMPLOYEE_HOST_READY") {
        if(!state.bootstrapReceived) post("UNIFORM_EMPLOYEE_BOOTSTRAP", {});
      }

      if(m.type === "UNIFORM_EMPLOYEE_ADMIN_GRANTED") {
        const copy = byId("admin-auth-copy");
        if (copy) copy.textContent = "Access confirmed. Opening Uniform Control…";
        showToast("Uniform Control access confirmed.");
      }

      if(m.type === "UNIFORM_EMPLOYEE_ADMIN_DENIED") {
        const modal = byId("admin-auth-modal");
        const copy = byId("admin-auth-copy");
        if (modal) modal.classList.remove("d-none");
        if (copy) copy.textContent = m.payload?.message || m.message || "Your current staff role is not authorized to open Uniform Control.";
      }

      if(m.type === "UNIFORM_EMPLOYEE_BOOTSTRAP_RESULT") {
        if(!Array.isArray(m.payload?.catalog)){setStatus("Uniform Center received an incomplete catalog response. Refresh and try again.","error");return;}
        const previousProductId=state.activeProduct?itemId(state.activeProduct):"";
        state = { ...state, ...(m.payload || {}),policyAcknowledged:m.payload?.policyAcknowledged===true };
        state.cart = state.cart || [];
        if(previousProductId)state.activeProduct=getProductById(previousProductId)||null;
        state.bootstrapReceived = true;
        state.lastSyncAt = m.payload?.lastSync || new Date().toISOString();
        setStatus("");
        renderHeaderBadges();
        renderNavFromCategories();
        // Just refresh current view safely
        if(["home","plp","pdp","bag","checkout","orders","regulations"].includes(state.currentView)) {
           renderView(state.currentView);
        } else {
           navigate("home");
        }
      }
      
      if(m.type === "UNIFORM_EMPLOYEE_ORDER_SUBMITTED") {
        const result = m.payload || {};
        state.lastOrderPoints = calculateTotalPoints();
        state.lastOrderCode = result.order?.orderNumber || "REQ-SUBMITTED";
        if(result.wallet) state.wallet = result.wallet;
        state.cart = [];
        state.requestNote = "";
        renderHeaderBadges();
        if(state.currentView === "checkout") renderCheckout();
        showToast("Uniform request submitted.");
        post("UNIFORM_EMPLOYEE_BOOTSTRAP");
      }
      
      if(m.type==="UNIFORM_EMPLOYEE_POLICY_PDF_READY") receiveRegulations(m.payload);
      if(m.type === "UNIFORM_EMPLOYEE_ACK_OK") {
        clearTimeout(policyWait);
        const p=m.payload;
        if(!p?.acknowledged || !p.acknowledgedAt || !state.policy || p.policy?.id!==state.policy.id ||
           p.policy.updatedAt!==state.policy.updatedAt || p.policy.policyVersion!==state.policy.policyVersion){
          post("UNIFORM_EMPLOYEE_BOOTSTRAP");return;
        }
        state.policyAcknowledged = true;
        if(state.currentView === "regulations") renderRegulations();
        showToast("Uniform Regulations acknowledged.");
      }

      if(m.type === "UNIFORM_EMPLOYEE_ERROR") {
        clearTimeout(policyWait);
        if(state.currentView==="regulations")renderRegulations();
        const message=m.payload?.message||m.message||"Uniform Center synchronization failed.";
        setStatus(message, "error");
        showToast(message);
        // Reset submit button if on checkout
        var btn = document.querySelector('[data-action="submit-order"]');
        if(btn) { btn.textContent = "CONFIRM & SUBMIT"; btn.style.opacity="1"; btn.style.pointerEvents="auto"; }
      }
    });

    // INIT
    function initUniformCenter(){
      renderHeaderBadges();
      renderNavFromCategories();
      setStatus("Synchronizing Uniform Center...");
      post("UNIFORM_EMPLOYEE_READY");
      installUniformSyncRecovery();
    }
    if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", initUniformCenter, { once:true });
    else initUniformCenter();
  