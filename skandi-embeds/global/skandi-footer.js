const SOURCE = "SKANDI_CUSTOMER_FOOTER";
const PARENT = "SKANDI_WIX_PARENT";
const $ = id => document.getElementById(id);

let master = null;
let signingUp = false;
let currentSettings = { language: "EN", currency: "USD" };

const safePath = path => {
  const value = String(path || "").trim();
  return /^\/(?!\/)/.test(value) && !/[\\\u0000-\u0020]/.test(value) &&
    !/%5c|%0[0-9a-f]|%1[0-9a-f]/i.test(value) ? value : "";
};

const safeExternal = url => {
  try {
    const result = new URL(url);
    return result.protocol === "https:" ? result.href : "";
  } catch (_) {
    return "";
  }
};

const post = (type, payload = {}) => window.parent.postMessage({
  source: SOURCE,
  type,
  payload,
  timestamp: new Date().toISOString()
}, "*");

function link(label, target) {
  const path = safePath(target);
  if (!path) return null;
  const anchor = document.createElement("a");
  anchor.href = path;
  anchor.textContent = String(label || "").slice(0, 120);
  anchor.addEventListener("click", event => {
    event.preventDefault();
    post("FOOTER_NAVIGATE", { path });
  });
  return anchor;
}

function syncPreferenceUI() {
  const lang = String(currentSettings.language || "EN").toUpperCase();
  const curr = String(currentSettings.currency || "USD").toUpperCase();

  if ($("skf-lang-label")) $("skf-lang-label").textContent = lang;
  if ($("skf-curr-label")) $("skf-curr-label").textContent = curr;
  for (const id of ["skf-lang-btn", "skf-curr-btn"]) {
    const button = $(id);
    if (button) button.disabled = !master?.settings;
  }

  document.querySelectorAll("#skf-lang-options .skf-tray-option").forEach(button => {
    button.classList.toggle("active", button.dataset.lang === lang);
  });
  document.querySelectorAll("#skf-curr-options .skf-tray-option").forEach(button => {
    button.classList.toggle("active", button.dataset.curr === curr);
  });
}

function closeTrays() {
  ["skf-lang-tray", "skf-curr-tray"].forEach(id => {
    const tray = $(id);
    const isLang = id === "skf-lang-tray";
    const button = $(isLang ? "skf-lang-btn" : "skf-curr-btn");
    const arrow = $(isLang ? "skf-lang-arrow" : "skf-curr-arrow");

    tray?.classList.remove("open");
    button?.classList.remove("active");
    button?.setAttribute("aria-expanded", "false");
    if (arrow) arrow.style.transform = "rotate(0deg)";
  });
}

function toggleTray(trayId) {
  const tray = $(trayId);
  if (!tray) return;

  const wasOpen = tray.classList.contains("open");
  closeTrays();

  if (!wasOpen) {
    const isLang = trayId === "skf-lang-tray";
    const button = $(isLang ? "skf-lang-btn" : "skf-curr-btn");
    const arrow = $(isLang ? "skf-lang-arrow" : "skf-curr-arrow");

    tray.classList.add("open");
    button?.classList.add("active");
    button?.setAttribute("aria-expanded", "true");
    if (arrow) arrow.style.transform = "rotate(180deg)";
  }
}

function render() {
  if (!master) return;

  const footer = master.customer?.footer || {};
  const newsletter = footer.newsletter || {};

  if ($("skf-newsletter-heading")) {
    $("skf-newsletter-heading").textContent =
      newsletter.title || "Travel inspiration from SKANDI";
  }
  if ($("skf-newsletter-description")) {
    $("skf-newsletter-description").textContent =
      newsletter.description || "Subscribe to destination news and travel offers.";
  }
  if ($("skf-newsletter-button")) {
    $("skf-newsletter-button").textContent = newsletter.buttonLabel || "Subscribe";
  }
  if ($("skf-newsletter-email")) {
    $("skf-newsletter-email").placeholder = newsletter.placeholder || "Your email address";
  }

  if (master.settings) {
    currentSettings = {
      language: String(master.settings.language || currentSettings.language).toUpperCase(),
      currency: String(master.settings.currency || currentSettings.currency).toUpperCase()
    };
    syncPreferenceUI();
  }

  const logos = master.brand?.assets?.logos || {};
  const mainLogo = logos.customerFooter;

  if (mainLogo && $("skf-logo")) {
    $("skf-logo").src = mainLogo;
    $("skf-logo").hidden = false;
  }

  const wave = $("skf-wave");
  const waveLogo = safeExternal(logos.skandiWave || "");
  if (wave) {
    wave.hidden = !waveLogo;
    if (waveLogo) wave.src = waveLogo;
    else wave.removeAttribute("src");
  }

  if (logos.groupFooter && $("skf-group-mark")) {
    $("skf-group-mark").src = logos.groupFooter;
    $("skf-group-mark").hidden = false;
  }

  const language = String(master.settings?.language || "EN").toLowerCase();
  const branch = String(master.brand?.currentBranch || "travels");
  const slogans = master.brand?.slogans?.[branch] || {};
  if ($("skf-slogan")) $("skf-slogan").textContent = slogans[language] || slogans.en || "";

  const columns = $("skf-columns");
  if (columns) {
    columns.replaceChildren();

    for (const column of Array.isArray(footer.columns) ? footer.columns : []) {
      const section = document.createElement("section");
      section.className = "skf-column";

      const heading = document.createElement("h3");
      heading.textContent = String(column.title || "");
      section.appendChild(heading);

      const list = document.createElement("ul");
      for (const item of Array.isArray(column.links) ? column.links : []) {
        const anchor = link(item.label, item.path);
        if (anchor) {
          const li = document.createElement("li");
          li.appendChild(anchor);
          list.appendChild(li);
        }
      }

      section.appendChild(list);
      columns.appendChild(section);
    }
  }

  const social = $("skf-social-links");
  if (social) {
    social.replaceChildren();

    for (const item of Array.isArray(footer.socialLinks) ? footer.socialLinks : []) {
      const url = safeExternal(item.url);
      if (!url) continue;

      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.target = "_blank";
      anchor.rel = "noopener noreferrer";

      const icon = safeExternal(item.iconUrl || master.brand?.assets?.icons?.[item.iconAssetKey] || master.brand?.assets?.[item.iconAssetKey] || "");
      if (icon) {
        const image = document.createElement("img");
        image.src = icon;
        image.alt = "";
        image.loading = "lazy";
        anchor.appendChild(image);
      }

      const caption = document.createElement("span");
      caption.textContent = String(item.label || "Social");
      anchor.appendChild(caption);
      anchor.setAttribute("aria-label", String(item.label || "Social"));
      social.appendChild(anchor);
    }
  }

  if ($("skf-terms")) $("skf-terms").textContent = String(footer.termsText || "");

  const bottom = $("skf-legal-links");
  if (bottom) {
    bottom.replaceChildren();

    const policies = safePath(master.routes?.policies);
    const legal = safePath(master.routes?.legal);
    const utility = policies ? [
      ["Cookies", "skandi-travels-cookies-policy"],
      ["Privacy Policy", "privacy-policy"],
      ["Accessibility Statement", "accessibility"],
      ["Booking Terms", "booking-terms"],
      ["Website Disclaimer", "disclaimer"]
    ] : [];

    for (const [label, slug] of utility) {
      const anchor = link(label, `${policies}?slug=${encodeURIComponent(slug)}`);
      if (anchor) bottom.appendChild(anchor);
    }

    if (legal) {
      const anchor = link("Legal", legal);
      if (anchor) bottom.appendChild(anchor);
    }

    const cookiePreferences = safePath(master.routes?.cookiePreferences);
    if (cookiePreferences) {
      const anchor = link("Cookie preferences", cookiePreferences);
      if (anchor) bottom.appendChild(anchor);
    }
  }
}

function choosePreference(update) {
  if (!master?.settings) return;
  currentSettings = { ...currentSettings, ...update };
  syncPreferenceUI();
  closeTrays();
  // Compiled pages share the header's established Wix preferences bridge.
  const request = new window.CustomEvent("skandi:footer-settings-request", {
    detail:update,
    cancelable:true
  });
  if (window.dispatchEvent(request)) post("UPDATE_SETTINGS", update);
}

$("skf-year").textContent = String(new Date().getFullYear());
syncPreferenceUI();

$("skf-staff-login")?.addEventListener("click", event => {
  event.preventDefault();
  const staffPath = safePath(master?.routes?.staffLogin || master?.routes?.riaintra) || "/riaintra";
  post("FOOTER_NAVIGATE", { path: staffPath });
});

$("skf-lang-btn")?.addEventListener("click", event => window.skandiMarket ? window.skandiMarket.open(event.currentTarget) : toggleTray("skf-lang-tray"));
$("skf-curr-btn")?.addEventListener("click", () => toggleTray("skf-curr-tray"));

document.querySelectorAll("#skf-lang-options .skf-tray-option").forEach(button => {
  button.addEventListener("click", () => choosePreference({ language:button.dataset.lang }));
});

document.querySelectorAll("#skf-curr-options .skf-tray-option").forEach(button => {
  button.addEventListener("click", () => choosePreference({ currency:button.dataset.curr }));
});

$("skf-newsletter-form")?.addEventListener("submit", event => {
  event.preventDefault();
  if (signingUp) return;

  const email = $("skf-newsletter-email")?.value.trim() || "";
  if (!email || !$("skf-newsletter-email").checkValidity()) {
    $("skf-newsletter-email").reportValidity();
    return;
  }

  signingUp = true;
  $("skf-newsletter-button").disabled = true;
  $("skf-newsletter-result").textContent = "Submitting…";
  post("FOOTER_NEWSLETTER_SIGNUP", { email, source: "Footer" });
});

window.addEventListener("message", event => {
  if (event.source !== window.parent) return;

  let message = event.data;
  if (typeof message === "string") {
    try { message = JSON.parse(message); }
    catch (_) { return; }
  }

  if (!message || message.source !== PARENT) return;

  if (message.type === "SKANDI_MASTER_CONFIG") {
    master = message.payload || {};
    render();
  }

  if (message.type === "FOOTER_NEWSLETTER_RESULT") {
    signingUp = false;
    $("skf-newsletter-button").disabled = false;
    $("skf-newsletter-result").textContent =
      String(message.payload?.message || "The request could not be completed.");
  }
});

post("MASTER_CONFIG_REQUEST", { context: "customer-footer" });
post("FOOTER_READY");
