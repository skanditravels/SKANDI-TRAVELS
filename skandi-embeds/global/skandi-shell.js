/** SKANDI compiled public-shell runtime — no alternate backend, no local cart. */
const SKANDI_SHELL_SOURCE = 'SKANDI_SHELL';
const SKANDI_SHELL_PARENT = 'SKANDI_WIX_PARENT';
const shellRoot = document.getElementById('skandi-shell-root');
if (!shellRoot) throw new Error('SKANDI shell mount missing');
const appRoot = document.getElementById('skandi-app-root');
function scrollContainer() {
  return appRoot && /^(auto|scroll)$/.test(getComputedStyle(appRoot).overflowY)
    ? appRoot : document.scrollingElement || document.documentElement;
}
function setScrollPosition(top, container = scrollContainer()) {
  if (container.scrollTo) container.scrollTo({top,behavior:'instant'});
  else container.scrollTop = top;
}
let toolWordmarks = {};
function appWordmark(system, label) {
  const logo = Object.hasOwn(toolWordmarks, system) ? toolWordmarks[system] : '';
  if (!/^data:image\/png;base64,[a-z0-9+/=]+$/i.test(logo || '')) return '';
  const mark = document.createElement('span');
  mark.className = 'skandi-app-wordmark';
  mark.setAttribute('aria-hidden','true');
  const systemLogo = document.createElement('img');
  systemLogo.src = logo;
  systemLogo.alt = '';
  const software = document.createElement('strong');
  software.className = 'skandi-app-software';
  if (label === 'GroupTalk') {
    const accent = document.createElement('span');
    accent.textContent = 'talk';
    software.append('group', accent);
  } else {
    software.textContent = label;
  }
  mark.append(systemLogo,software);
  return mark.outerHTML;
}
window.__SKANDI_SHELL__ = Object.freeze({
  mode:'compiled-single-embed',
  page:shellRoot.dataset.skandiPage || '',
  root:shellRoot,
  scrollContainer,
  setScrollPosition,
  appWordmark
});
// A single iframe passes Home, Header, Footer and Mobile messages to the
// same Wix Velo HtmlComponent. Existing message source/type values remain.
// The Wix master controller supplies canonical route and session data.
window.addEventListener('message', event => {
  if (event.source !== window.parent) return;
  let message = event.data;
  if (typeof message === 'string') {
    try { message = JSON.parse(message); } catch (_) { return; }
  }
  if (!message || message.source !== SKANDI_SHELL_PARENT) return;
  if (message.type === 'SKANDI_MASTER_CONFIG') {
    shellRoot.dataset.skandiPath = String(message.payload?.currentPath || '/');
    const marks = message.payload?.brand?.assets?.toolWordmarks;
    if (marks && typeof marks === 'object') toolWordmarks = marks;
  }
  if (message.type === 'SKANDI_SCROLL_TOP' || message.type === 'MASTER_SCROLL_TOP') {
    setScrollPosition(0);
  }
});
window.parent?.postMessage({
  source:SKANDI_SHELL_SOURCE,
  type:'SKANDI_SHELL_READY',
  payload:{page:shellRoot.dataset.skandiPage || ''},
  timestamp:new Date().toISOString()
}, '*');

if (appRoot && document.documentElement.hasAttribute('data-skandi-mobile-navigation') && window.matchMedia) {
  const mobile = window.matchMedia('(max-width: 1020px)');
  const backToTop = document.createElement('button');
  backToTop.type = 'button';
  backToTop.className = 'skandi-back-to-top';
  backToTop.hidden = true;
  backToTop.textContent = '↑';
  const labels = {EN:'Back to top',SV:'Till toppen',NO:'Til toppen',DA:'Til toppen',FI:'Takaisin ylös'};
  const setLabel = language => {
    const label = labels[String(language || '').toUpperCase()] || labels.EN;
    backToTop.setAttribute('aria-label', label);
    backToTop.title = label;
  };
  setLabel('EN');
  const nav = document.getElementById('skandi-mobile-nav-container');
  shellRoot.insertBefore(backToTop, nav);
  backToTop.addEventListener('click', () => {
    if (!appRoot.hasAttribute('tabindex')) appRoot.tabIndex = -1;
    appRoot.focus({preventScroll:true});
    setScrollPosition(0, appRoot);
  });
  const updateBackToTop = () => { backToTop.hidden = !mobile.matches || appRoot.scrollTop < 500; };
  appRoot.addEventListener('scroll', updateBackToTop, {passive:true});
  mobile.addEventListener?.('change', updateBackToTop);

  // A standalone top document can measure browser chrome and keyboard through
  // VisualViewport. In Wix, the outer HtmlComponent owns the browser viewport:
  // use its actual frame size, never try to read a cross-origin parent document.
  const viewport = window.top === window ? window.visualViewport : null;
  const embedded = window.top !== window;
  const textEntry = 'input:not([type]),input[type="text"],input[type="search"],input[type="email"],input[type="tel"],input[type="url"],input[type="password"],input[type="number"],textarea,[contenteditable="true"],[contenteditable="plaintext-only"]';
  let frameWidth = window.innerWidth;
  let frameHeight = Number(viewport?.height) || window.innerHeight;
  let wasEditing = false;
  let pendingFrame = 0;
  function updateMobileViewport() {
    const active = document.activeElement;
    const editingInApp = appRoot.contains(active);
    const editingInDrawer = document.body.classList.contains('drawer-open') && Boolean(nav?.contains(active));
    const editing = (editingInApp || editingInDrawer) && active?.matches(textEntry) && !active.readOnly && active.inputMode !== 'none';
    const normalScale = !viewport || Math.abs((viewport.scale ?? 1) - 1) < .02;
    const measuredHeight = Number(viewport?.height ?? window.innerHeight);
    const heightValid = Number.isFinite(measuredHeight) && measuredHeight > 0;
    const visibleHeight = heightValid ? measuredHeight : window.innerHeight;
    const widthChanged = frameWidth !== window.innerWidth;
    // Reset the baseline on rotation or once editing ends. A toolbar resize
    // while not editing is geometry only, not a software keyboard.
    if (normalScale && (widthChanged || !editing || !wasEditing && visibleHeight > frameHeight)) frameHeight = visibleHeight;
    frameWidth = window.innerWidth;
    wasEditing = Boolean(editing);
    const keyboard = mobile.matches && editing && normalScale && frameHeight - visibleHeight > 120;
    document.body.classList.toggle('skandi-mobile-keyboard', Boolean(keyboard));
    // Follow address-bar expansion/collapse as well as the keyboard. At a
    // non-default zoom, leave sizing to CSS rather than snapping the viewport.
    if (mobile.matches && normalScale && heightValid && (viewport || embedded)) {
      const measuredTop = Number(viewport?.offsetTop ?? 0);
      const top = Number.isFinite(measuredTop) ? Math.max(0, Math.round(measuredTop)) : 0;
      shellRoot.style.setProperty('--skandi-visible-height', `${Math.round(visibleHeight)}px`);
      shellRoot.style.setProperty('--skandi-visible-top', `${top}px`);
    } else {
      shellRoot.style.removeProperty('--skandi-visible-height');
      shellRoot.style.removeProperty('--skandi-visible-top');
    }
    // The drawer has its own flex scroll area. Do not scroll the inert page
    // underneath it when a drawer input receives focus.
    if (keyboard && editingInApp) {
      const field = active.getBoundingClientRect();
      const bounds = appRoot.getBoundingClientRect();
      if (field.bottom > bounds.bottom - 12) setScrollPosition(appRoot.scrollTop + field.bottom - bounds.bottom + 12, appRoot);
      else if (field.top < bounds.top + 12) setScrollPosition(appRoot.scrollTop + field.top - bounds.top - 12, appRoot);
    }
    updateBackToTop();
  }
  function queueMobileViewportUpdate() {
    if (pendingFrame) return;
    pendingFrame = requestAnimationFrame(() => {
      pendingFrame = 0;
      updateMobileViewport();
    });
  }
  document.addEventListener('focusin', queueMobileViewportUpdate);
  document.addEventListener('focusout', queueMobileViewportUpdate);
  mobile.addEventListener?.('change', queueMobileViewportUpdate);
  window.addEventListener('resize', queueMobileViewportUpdate, {passive:true});
  viewport?.addEventListener('resize', queueMobileViewportUpdate, {passive:true});
  viewport?.addEventListener('scroll', queueMobileViewportUpdate, {passive:true});
  window.addEventListener('pageshow', queueMobileViewportUpdate);
  window.addEventListener('message', event => {
    const message = event.data;
    if (event.source === window.parent && message?.source === SKANDI_SHELL_PARENT &&
      ['SKANDI_MASTER_CONFIG','CUSTOMER_SETTINGS_STATE'].includes(message.type)) {
      setLabel(message.payload?.settings?.language || message.payload?.language);
    }
  });
  updateMobileViewport();
}

// Renew staff sessions only in response to real interactions, never a timer.
if (shellRoot.dataset.skandiFamily === 'riaintra' || shellRoot.dataset.skandiFamily === 'altea') {
  let lastStaffActivity = 0;
  const reportStaffActivity = event => {
    if (!event.isTrusted || Date.now() - lastStaffActivity < 5000) return;
    const context = window.__SKANDI_RECEIVER_CONTEXT__;
    if (!context?.allowed || context.key !== shellRoot.dataset.skandiKey) return;
    lastStaffActivity = Date.now();
    window.parent.postMessage({source:SKANDI_SHELL_SOURCE,type:'SKANDI_STAFF_ACTIVITY',payload:{key:context.key}}, '*');
  };
  for (const type of ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart']) {
    window.addEventListener(type, reportStaffActivity, {passive:true});
  }
}

// The universal receiver supplies this context only after canonical parent,
// manifest and digest validation. Legacy Home never opts into this handshake.
let shellAttempts = 0;
let shellConfigReceived = false;
let shellTimer;
function requestShellConfig() {
  if (++shellAttempts > 40 || shellConfigReceived) { clearInterval(shellTimer); return; }
  window.parent.postMessage({source:SKANDI_SHELL_SOURCE,type:'MASTER_CONFIG_REQUEST',payload:{context:'compiled-shell'}},'*');
}
window.addEventListener('message', event => {
  if (event.source !== window.parent) return;
  let message=event.data;
  if(typeof message==='string'){try{message=JSON.parse(message);}catch(_){return;}}
  if(message?.source===SKANDI_SHELL_PARENT && message.type==='SKANDI_MASTER_CONFIG') {
    shellConfigReceived=true;clearInterval(shellTimer);
  }
});
function startCompiledShell() {
  const context=window.__SKANDI_RECEIVER_CONTEXT__;
  if(context?.allowed===true && context.key===shellRoot.dataset.skandiKey) {
    window.parent.postMessage({source:SKANDI_SHELL_SOURCE,type:'SKANDI_COMPILED_READY',payload:{key:context.key}},'*');
  }
  shellTimer=setInterval(requestShellConfig,500);requestShellConfig();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',startCompiledShell,{once:true});
else startCompiledShell();

// Keep automatically populated photo cards distinct on the currently visible
// public page. Leave the card and its actions intact when no unique image exists.
if (shellRoot.dataset.skandiFamily === 'public') {
  (() => {
    const selectors = [
      '.mixed-card', '.dest-card .card-img', '.hotel-card .hotel-img',
      '.offer-card .offer-img', '.inspo-card', '.route-feature',
      '.route-stack-card', '.recent-card .recent-img', '.season-card',
      '.flight-card .flight-card-image', '.destination-card .destination-image',
      '.feature-card .feature-image', '.cruise-card .cruise-media > img',
      '.ta-dest-card > img', '.ta-exp-card .ta-exp-img > img', '.hs-card > img',
      '.product-card .product-media > img', '.category-orb-media',
      '.campaign-card', '.editorial-card', '.spotlight-card .spotlight-image',
      '.story-card .story-image', '.region-card > img', '.inspire-card > img',
      '.offer > img', '.collection-card-media > img',
      '#featuredDestinations .feature-card > img', '.saved-card > img',
      '.commerce-card .commerce-card-media',
      '.ti-entity-media:not(.ti-logo-media) > img', '.result-card .result-image'
    ].join(',');
    const duplicateClass = 'skandi-duplicate-card-image';
    const identity = raw => {
      if (!raw) return '';
      try {
        const u = new URL(raw, document.baseURI);
        if (u.protocol === 'data:') return raw;
        if (!['http:', 'https:'].includes(u.protocol)) return '';
        // Wix and Supabase can deliver the same asset at multiple image sizes.
        if (u.hostname === 'static.wixstatic.com') u.pathname = u.pathname.replace(/(\/media\/[^/]+)\/v1\/.*$/, '$1');
        const supabaseImage = u.pathname.includes('/storage/v1/render/image/public/') || u.pathname.includes('/storage/v1/object/public/');
        u.pathname = u.pathname.replace('/storage/v1/render/image/public/', '/storage/v1/object/public/');
        if (supabaseImage || u.hostname === 'static.wixstatic.com' || u.hostname === 'images.unsplash.com') {
          for (const key of ['width','height','quality','format','resize','fit','auto','w','h','q']) u.searchParams.delete(key);
        }
        u.searchParams.sort();
        u.hash = '';
        return u.href;
      } catch (_) { return ''; }
    };
    const visible = el => {
      for (let node = el; node && node !== shellRoot; node = node.parentElement) {
        if (node.hidden || getComputedStyle(node).display === 'none' || getComputedStyle(node).visibility === 'hidden' && !node.classList.contains(duplicateClass)) return false;
      }
      return true;
    };
    const source = el => {
      if (el.tagName === 'IMG') return el.currentSrc || el.getAttribute('src') || '';
      const value = el.style.backgroundImage || '';
      const match = value.match(/url\(\s*["']?([^"')]+)["']?\s*\)/i);
      return match ? match[1] : '';
    };
    let scheduled = false;
    const observer = new MutationObserver(schedule);
    function schedule() {
      if (scheduled) return;
      scheduled = true;
      (window.requestAnimationFrame || (callback => window.setTimeout(callback, 0)))(reconcile);
    }
    function reconcile() {
      scheduled = false;
      observer.disconnect();
      const used = new Set();
      shellRoot.querySelectorAll(selectors).forEach(el => {
        const key = identity(source(el));
        const show = visible(el);
        const duplicate = !!key && show && used.has(key);
        if (key && show && !duplicate) used.add(key);
        el.classList.toggle(duplicateClass, duplicate);
      });
      observer.observe(shellRoot, {subtree:true, childList:true, attributes:true, attributeFilter:['src','srcset','style','class','hidden']});
    }
    shellRoot.addEventListener('load', schedule, true);
    window.addEventListener('resize', schedule, {passive:true});
    schedule();
  })();
}
