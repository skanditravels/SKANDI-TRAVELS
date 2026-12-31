// masterPage.js
// SKANDI GLOBAL CHROME CONTROL — Backend Base 1.0 / B-011 canonical route convergence
// Single source of truth for public/internal chrome, routes, assets and safe navigation.

import wixLocationFrontend from "wix-location-frontend";
import wixSiteFrontend from "wix-site-frontend";
import wixWindowFrontend, { consentPolicy } from "wix-window-frontend";
import { currentMember, authentication } from "wix-members-frontend";
import { local, memory, session } from "wix-storage-frontend";
import { createStaffActivitySession, getRiaintraLoginPath, getSuccessFactorsLocation, getSuccessFactorsReturnPath } from "public/riaintraSession.js";
import { getCustomerHeaderSession, subscribeCustomerNewsletter } from "backend/SKANDI_CORE/customerSession.web";
import { getSuccessFactorsPortalBootstrap, saveSuccessFactorsPortalState } from "backend/SKANDI_CORE/orgStructure.web";
import { getDocuNetViewerBootstrap } from "backend/SKANDI_CORE/docuNet.web";
import { handleMediaControlAssetAction } from "backend/SKANDI_CORE/mediaControl.web";
import { getMyRosterBootstrap } from "backend/SKANDI_CORE/myRoster.web";
import { getAlteaLaunchpadApps, getStaffPortalSession } from "backend/SKANDI_CORE/staffAuth.web";
import { getPublicTravelInfoPayload } from "backend/SKANDI_CORE/publicContent.web";
import { getPublicPagePresentation } from "backend/SKANDI_CORE/presentation.web";
import { createFlightsPageHost } from "public/flightsPageHost";
import { getCruisesBootstrap, refreshCruises } from "backend/SKANDI_CORE/cruises.web";
import { getEosBootstrap, searchEosFlights, searchEosStations, createEosClockEvent, submitEosOpsAction } from "backend/SKANDI_CORE/eos.web";
import { SITE_MAP, APP_ROUTES, GLOBAL_CHROME, isSafeInternalRoute, PAGE_BUILD_INTEGRATIONS, INTERNAL_PATH_PREFIXES, CHROME_FREE_PATHS, getPageFamily, getPageChrome, hasPageMobileNavigation, resolveBuildRoute } from "public/siteMap";
import { bindAlexandraGlobal, ALEXANDRA_GLOBAL_PANEL_ID, LEGACY_LAUNCHER_ID } from "public/alexandraGlobalBridge.js";

const MASTER_VERSION = "BACKEND-BASE-1.0-B011.20-BRANCH-MEDIA-CONTROL";
const MASTER_ENV = "PRD";
const SETTINGS_STORAGE_KEY = "skandi_customer_settings_v1";
const RIAINTRA_MANUAL_SESSION_KEY = "skandi_riaintra_manual_session_v1";
const RIAINTRA_EXIT_LOGOUT_PENDING_KEY = "skandi_riaintra_exit_logout_pending_v1";
const PARENT_SOURCE = "SKANDI_WIX_PARENT";
const FLIGHTS_EMBED_ID = "#flightsEmbed";
const FLIGHTS_SOURCE = "SKANDI_FLIGHTS_PAGE";
const flightsHosts = new WeakMap();
const CUSTOMER_HEADER_SOURCE = GLOBAL_CHROME.customerHeader.source;
const CUSTOMER_FOOTER_SOURCE = GLOBAL_CHROME.customerFooter.source;
const COOKIE_BANNER_SOURCE = GLOBAL_CHROME.cookieBanner?.source || "SKANDI_COOKIE_BANNER";
const COOKIE_PREFERENCES_SOURCE = "SKANDI_COOKIE_PREFERENCES";
const COOKIE_CONSENT_SOURCES = new Set([COOKIE_BANNER_SOURCE, COOKIE_PREFERENCES_SOURCE]);
const RIAINTRA_HEADER_SOURCE = GLOBAL_CHROME.riaintraHeader.source;
const ALTEA_HEADER_SOURCE = GLOBAL_CHROME.alteaHeader.source;
const ALTEA_FOOTER_SOURCE = GLOBAL_CHROME.alteaFooter.source;
const SPECIAL_ASSISTANCE_SOURCE = "SKANDI_ASSISTANCE_PAGE";
const EOS_SOURCE = "SKANDI_EOS_EMBED";
const EOS_EMBED_ID = "#eosEmbed";
const MOBILE_APP_SOURCE = "SKANDI_HOME_MOBILE_APP";
const GLOBAL_MOBILE_NAV_ID = "#skandiMobileAppNavEmbed";
const GLOBAL_MOBILE_TOP_COVER_ID = "#skandiMobileTopCoverEmbed";
const LEGACY_HOME_MOBILE_NAV_ID = "#homeMobileAppEmbed";
const MOBILE_APP_BAR_HEIGHT = 88;
const MOBILE_TOP_COVER_HEIGHT = 52;
const SCROLL_TOP_MESSAGE_TYPES = new Set(["MASTER_SCROLL_TOP", "SKANDI_SCROLL_TOP", "SKANDI_VIEW_OPENED", "SKANDI_PAGE_OPENED"]);
const CONTENT_RESIZE_SOURCES = new Set([
  "SKANDI_INSURANCE_PAGE",
  "SKANDI_PASSPORT_VISA_PAGE",
  "SKANDI_ASSISTANCE_PAGE",
  "SKANDI_BAGGAGE_PAGE",
  "SKANDI_SIGNATURE_COLLECTION",
  COOKIE_PREFERENCES_SOURCE
]);
const CONTENT_RESIZE_MIN = 680;
const CONTENT_RESIZE_MAX = 30000;
const BRAND_ASSET_ROOT = "https://muvpffdnugzxjbnbpgac.supabase.co/storage/v1/object/public/skandi-public-assets/";
const brandLogo = file => `${BRAND_ASSET_ROOT}logos/${file}`;
const CUSTOMER_FOOTER_LOGO = brandLogo("SKANDI_TRAVELS-LIGHT-STACKED-WAVE.svg");
const brandBadge = file => `${BRAND_ASSET_ROOT}icons/${file}`;
const brandSocial = file => `${BRAND_ASSET_ROOT}icons/social_icons/${file}`;
const LANGUAGE_ALIASES = Object.freeze({ SE:"SV", DK:"DA" });

const MASTER_CONFIG = Object.freeze({
  brand: Object.freeze({
    groupName: "SKANDI Group",
    travelName: "SKANDI Travels",
    internalName: "RIAINTRA",
    alteaName: "ALTEA",
    slogans: Object.freeze({
      travels:Object.freeze({
        en:"Unforgettable Holidays", sv:"När du längtar bort", no:"Når du lengter bort", da:"Når du længes væk", fi:"Kun kaipaat pois"
      }),
      store:Object.freeze({
        en:"Your Holiday Starts Here", sv:"Semestern börjar här", no:"Ferien starter her", da:"Når du længes væk", fi:"Lomasi alkaa tästä"
      }),
      club:Object.freeze({
        en:"Travel. Earn. Repeat.", sv:"Mer av varje resa", no:"Mer ut av hver reise", da:"Mere ud af hver rejse", fi:"Enemmän irti jokaisesta matkasta"
      }),
      collection:Object.freeze({}),
      voy:Object.freeze({
        en:"More to Discover", sv:"Mer att upptäcka", no:"Mer å oppdage", da:"Mere at opdage", fi:"Aina uutta löydettävää"
      }),
      altea:Object.freeze({ en:"Excellence On Site" }),
      eos:Object.freeze({}),
      riaintra:Object.freeze({ en:"One Team. One Platform" }),
      group:Object.freeze({})
    }),
    languages: Object.freeze(["EN", "SV", "NO", "DA", "FI"]),
    currencies: Object.freeze(["USD", "SEK", "NOK", "DKK", "EUR"]),
    assets: Object.freeze({
      // Raster derivatives of the approved ALTEA and RIAINTRA light wordmarks.
      toolWordmarks:Object.freeze({
        altea:"data:image/png;base64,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",
        riaintra:"data:image/png;base64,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"
      }),
      // Approved application artwork, kept with the shared brand assets.
      appLogos:Object.freeze({
        altea:brandLogo("app-logos/ALTEA-BG.png"),
        successFactors:brandLogo("app-logos/SUCCESS_FACTORS.png"),
        grouptalk:brandLogo("app-logos/GROUPTALK_BY_ALTEA.png")
        
      }),
      logos: Object.freeze({
        groupMemberLoader:brandLogo("SKANDI_GROUP-MEMBER-LIGHT.svg"),
        groupMemberHeader:brandLogo("SKANDI_GROUP-MEMBER-NAVY.svg"),
        groupFooter:brandLogo("SKANDI_GROUP-WHITE.svg"),
        groupNavy:brandLogo("SKANDI_GROUP-NAVY.svg"),
        groupWhite:brandLogo("SKANDI_GROUP-WHITE.svg"),
        groupMemberWhite:brandLogo("SKANDI_GROUP-MEMBER-LIGHT.svg"),
        groupMemberNavy:brandLogo("SKANDI_GROUP-MEMBER-NAVY.svg"),
        skandiSoloNavy:brandLogo("SKANDI-NAVY.svg"),
        customerHeader:brandLogo("SKANDI_TRAVELS-NAVY-SIDE-WAVE.svg"),
        customerFooter:brandLogo("SKANDI_TRAVELS-NAVY-TEXTMARK.svg"),
        customerLoader:brandLogo("SKANDI_TRAVELS_LIGHT-WORDMARK.svg"),
        skandiNavyStacked:brandLogo("SKANDI_TRAVELS_LIGHT.svg"),
        skandiWhiteStacked:brandLogo("SKANDI_TRAVELS-LIGHT-STACKED-WAVE.svg"),
        skandiNavySide:brandLogo("SKANDI_TRAVELS-NAVY-SIDE-WAVE.svg"),
        skandiWhiteSide:brandLogo("SKANDI_TRAVELS-LIGHT-SIDE-WAVE.svg"),
        skandiNavyNoWave:brandLogo("SKANDI-NAVY.svg"),
        skandiWhiteNoWave:brandLogo("SKANDI_TRAVELS_LIGHT.svg"),
        skandiWave:brandLogo("SKANDI_TRAVELS_WAVE.svg"),
        skandiBadgeRound:brandLogo("SKANDI_TRAVELS-ROUND.svg"),
        storeNavy:brandLogo("THE_STORE_NAVY.svg"),
        storeWhite:brandLogo("THE_STORE_LIGHT.svg"),
        clubPremium:brandLogo("SKANDI-CLUB__club-premium-travel-logo__2172x724.png"),
        clubWhite:brandLogo("SKANDI_CLUB-LIGHT.svg"),
        collectionWhite:brandLogo("SKANDI_COLLECTION-LIGHT.svg"),
        collectionNavy:brandLogo("SKANDI_COLECTION-NAVY.svg"),
        collectionWaveNavy:brandLogo("SKANDI_COLLECTION-NAV-WAVE.svg"),
        collectionWaveLight:brandLogo("SKANDI_COLLECTION-WHITE.svg"),
        voyBySkNavy:brandLogo("VOY-NAVY-BY_SKANDI.svg"),
        voyBySkWhite:brandLogo("VOY-LIGHT-BY_SKANDI.svg"),
        voyLightBlue:brandLogo("VOY-NAVY.svg"),
        alteaNavy:brandLogo("ALTEA_LOGO-NAVY.svg"),
        alteaLight:brandLogo("ALTEA_LOGO-LIGHT.svg"),
        alteaHeader:brandLogo("ALTEA_LOGO-LIGHT.svg"),
        alteaFooter:brandLogo("ALTEA_LOGO-LIGHT.svg"),
        alteaIconNavy:brandLogo("ALTEAEOS_LOGO-NAVY.svg"),
        alteaIconLight:brandLogo("ALTEAEOS_LOGO-LIGHT.svg"),
        eosNavy:brandLogo("ALTEAEOS_LOGO-NAVY.svg"),
        eosLight:brandLogo("ALTEAEOS_LOGO-LIGHT.svg"),
        eosIconNavy:brandLogo("ALTEAEOS_LOGO-NAVY.svg"),
        eosIconLight:brandLogo("ALTEAEOS_LOGO-LIGHT.svg"),
        riaNavy:brandLogo("RIAINTRA-NAVY.svg"),
        riaLight:brandLogo("RIAINTRA-LIGHT.svg"),
        riaHeader:brandLogo("RIAINTRA-LIGHT.svg"),
        riaFooter:brandLogo("RIAINTRA-LIGHT.svg")
      }),
      images: Object.freeze({
        clubLoginHero: "https://muvpffdnugzxjbnbpgac.supabase.co/storage/v1/object/public/skandi-public-assets/branding/skandi_club/SKANDI_MARKETING_CUSTOMER-LIFESTYLE_GREECE_SANTORINI_PREMIUM-TRAVEL_01.png"
      }),
      badges: Object.freeze({
        collectionSelectBadge:brandBadge("SELECT_COLECTION-BADGE.svg"),
        collectionSignatureBadge:brandBadge("SIGNATURE_COLLECTION-BADGE.svg"),
        collectionExcelsiorBadgeGold:brandBadge("EXCELSIOR_COLLECTION-GOLD-BADGE.svg"),
        collectionExcelsiorBadgeCrystal:brandBadge("EXCELSIOR_COLLECTION-CRYSTAL-BADGE.svg")
      }),
      icons: Object.freeze({
        home: "", bookings: "", favorites: "", documents: "", travelers: "",
        wallet: "", support: "", settings: "", notifications: "", snapchat: "", 
        instagram:brandSocial("instagram-icon.png"), 
        facebook:brandSocial("facebook-icon.png"), 
        linkedin:brandSocial("linkedin-icon.png")
      })
    })
  }),
  routes: Object.freeze({ ...SITE_MAP, ...APP_ROUTES }),
  customer: Object.freeze({
    header: Object.freeze({
      primaryNav: Object.freeze([
        { id:"home", label:"Book", path:SITE_MAP.home },
        { id:"packages", label:"SKANDI Charter", path:SITE_MAP.packages },
        { id:"destinations", label:"Destinations", path:SITE_MAP.destinations },
        { id:"tours", label:"Tours & Activities", path:SITE_MAP.tours },
        { id:"travelInfo", label:"Travel Info", path:SITE_MAP.travelInfo }
      ]),
      secondaryNav: Object.freeze([
        { id:"signature", label:"SKANDI Collection", path:SITE_MAP.skandiCollection },
        { id:"voy", label:"VOY Magazine", path:SITE_MAP.voy },
        { id:"newsroom", label:"Newsroom", path:SITE_MAP.newsroom }
      ]),
      accountNav: Object.freeze([
        { id:"myTrip", label:"My Trips", path:"/my-profile?tab=trips" },
        { id:"club", label:"SKANDI Club", path:SITE_MAP.club }
      ])
    }),
    footer: Object.freeze({
      columns: Object.freeze([
        Object.freeze({
          title:"BOOK & TRAVEL",
          links:Object.freeze([
            { label:"Book a trip", path:SITE_MAP.home },
            { label:"Flights", path:SITE_MAP.flights },
            { label:"Airport Transfer", path:SITE_MAP.transfers },
            { label:"Our Destinations", path:SITE_MAP.destinations },
            { label:"Hotels", path:SITE_MAP.hotels },
            { label:"Cruises", path:SITE_MAP.cruises },
            { label:"Tours & Activities", path:SITE_MAP.tours },
            { label:"Rent a Car", path:SITE_MAP.carRental },
            { label:"Last Chance", path:APP_ROUTES.sale }
          ])
        }),
        Object.freeze({
          title:"MY TRIP & TRAVEL INFO",
          links:Object.freeze([
            { label:"Log In to My Club", path:APP_ROUTES.myProfile },
            { label:"Manage your booking", path:"/my-profile?tab=trips" },
            { label:"THE STORE", path:SITE_MAP.theStore },
            { label:"Travel assistant", path:APP_ROUTES.travelAssistant },
            { label:"Passport & Visa", path:APP_ROUTES.passportVisa },
            { label:"Baggage Allowance", path:APP_ROUTES.baggageAllowance },
            { label:"Travel Insurance", path:APP_ROUTES.travelInsurance },
            { label:"Flight Status", path:APP_ROUTES.flightStatus },
          ])
        }),
        Object.freeze({
          title:"SKANDI",
          links:Object.freeze([
            { label:"Join SKANDI Club", path:SITE_MAP.club },
            { label:"SKANDI Collection", path:SITE_MAP.skandiCollection },
            { label:"About SKANDI", path:SITE_MAP.about },
            { label:"Careers", path:APP_ROUTES.careers },
            { label:"Newsroom", path:SITE_MAP.newsroom },
            { label:"VOY Magazine", path:SITE_MAP.voy }
          ])
        }),
        Object.freeze({
          title:"HELP",
          links:Object.freeze([
            { label:"Information Center", path:SITE_MAP.travelInfo },
            { label:"Special Assistance", path:APP_ROUTES.specialAssistance },
            { label:"Search", path:SITE_MAP.search },
            { label:"Help Center", path:SITE_MAP.help }
          ])
        })
      ]),
      newsletter:Object.freeze({
        title:"Get SKANDI Travel offers and travel inspiration",
        description:"Receive destination guides, SKANDI Collections updates.",
        buttonLabel:"Sign up",
        placeholder:"Email address"
      }),
      socialLinks:Object.freeze([
        Object.freeze({ label:"Instagram", url:"https://www.instagram.com/skanditravels", iconAssetKey:"instagram" }),
        Object.freeze({ label:"Facebook", url:"https://www.facebook.com/skanditravels", iconAssetKey:"facebook" }),
        Object.freeze({ label:"LinkedIn", url:"https://www.linkedin.com/en/skanditravels", iconAssetKey:"linkedin" })
      ]),
      bottomLinks:Object.freeze([
        Object.freeze({ label:"Legal", path:SITE_MAP.legal }),
        Object.freeze({ label:"Policies", path:SITE_MAP.policies }),
        Object.freeze({ label:"Staff Login", path:SITE_MAP.riaintra })
      ]),
      termsText:"Payment methods, supplier terms and package travel conditions may vary by product.",
      staffLogin:Object.freeze({ label:"Staff Login", path:SITE_MAP.riaintra })
    })
  }),
  internal: Object.freeze({
    header:Object.freeze({
      productName:"RIAINTRA",
      productContext:"Enterprise Workforce Suite",
      primaryNav:Object.freeze([
        { id:"my-roster", label:"MyRoster", path:APP_ROUTES.myRoster },
        { id:"alteaLaunchpad", label:"ALTEA", path:SITE_MAP.alteaLaunchpad },
        { id:"mail", label:"Mail", path:SITE_MAP.mail },
        { id:"docunet", label:"DocuNet", path:SITE_MAP.docunet },
        { id:"helpdesk", label:"HelpDesk", path:SITE_MAP.serviceDesk }
      ]),
      managementNav:Object.freeze([
        { id:"magazine-manager", label:"Media Control", path:SITE_MAP.mediaControl },
        { id:"automation-control", label:"Automation Control", path:SITE_MAP.automationControl },
        { id:"payroll", label:"Payroll", path:SITE_MAP.payroll }
      ])
    }),
    footer:Object.freeze({
      links:Object.freeze([
        { label:"RIAINTRA", path:SITE_MAP.riaintra },
        { label:"SKANDI TRAVELS.com", path:SITE_MAP.home },
        { label:"DocuNet", path:SITE_MAP.docunet },
        { label:"HelpDesk", path:SITE_MAP.serviceDesk }
      ])
    })
  }),
  altea:Object.freeze({
    header:Object.freeze({
      productName:"ALTEA",
      productContext:"SKANDI SYSTEMS",
      primaryNav:Object.freeze([
        Object.freeze({ id:"reservations", label:"Reservations", path:SITE_MAP.alteaReservations }),
        Object.freeze({ id:"inventory", label:"Inventory", path:SITE_MAP.inventoryControl }),
        Object.freeze({ id:"my-roster", label:"MyRoster", path:APP_ROUTES.myRoster }),
        Object.freeze({ id:"grouptalk", label:"GroupTalk", path:APP_ROUTES.groupTalk }),
        Object.freeze({ id:"info-control", label:"Info Control", path:SITE_MAP.infoControl }),
        Object.freeze({ id:"helpdesk", label:"HelpDesk", path:SITE_MAP.serviceDesk })
      ])
    })
  })
});

const IDS = Object.freeze({
  customerHeaders:[...GLOBAL_CHROME.customerHeader.elementIds],
  customerFooters:[...GLOBAL_CHROME.customerFooter.elementIds],
  cookieBanners:[...(GLOBAL_CHROME.cookieBanner?.elementIds || ["#skandiCookieBannerEmbed"])],
  cookiePreferenceEmbeds:["#cookiePreferencesEmbed"],
  internalHeaders:[...GLOBAL_CHROME.riaintraHeader.elementIds],
  internalFooters:["#riaintraFooterEmbed", "#riaintraFooter"],
  alteaHeaders:[...GLOBAL_CHROME.alteaHeader.elementIds],
  alteaFooters:[...GLOBAL_CHROME.alteaFooter.elementIds]
});

const INTERNAL_PREFIXES = INTERNAL_PATH_PREFIXES;

const MOBILE_FOOTER_GATE_PATHS = Object.freeze(new Set([
  "/search",
  "/flights",
  "/car-rental",
  "/hotels",
  "/packages",
  "/tours-activities",
  "/activities",
  "/my-profile/support",
  "/riaintra/home",
  "/riaintra/home/legal-internal",
  "/riaintra/home/legal-internal/policies-internal",
  "/riaintra/home/policy-control",
  "/riaintra/home/altea",
  "/riaintra/home/altea/reservations",
  "/riaintra/home/altea/inventory-control",
  "/riaintra/home/altea/info-control",
  "/riaintra/home/altea/timatic",
  "/riaintra/home/mail",
  "/riaintra/home/docunet",
  "/riaintra/home/helpdesk",
  "/riaintra/home/media-control",
  "/riaintra/home/store-control",
  "/riaintra/home/payroll",
  "/riaintra/home/uniform",
  "/riaintra/home/uniform/admin-control",
  "/my-profile",
  APP_ROUTES.myRoster,
  "/travel-info/flight-status"
].map(normalizePath)));
const MOBILE_FOOTER_GATE_POLL_MS = 120;
const MOBILE_FOOTER_GATE_SCROLL_THRESHOLD = 1;

let alteaRuntimeContext = { workArea:"A", crypticActive:false, officeId:"", lmcMode:false };
// A default EN/USD value is not evidence that the visitor chose a market.
let customerSettingsSaved = false;
let customerSettings = readCustomerSettings();
const wiredEmbeds = new WeakSet();
const receiverRequests = new WeakMap();
let locationChangeWired = false;
let presentationState = { path:"", value:null, promise:null };
let mobileFooterGateTimer = null;
let mobileFooterGatePath = "";
let mobileFooterGateRevealed = false;
let mobileFooterGateBusy = false;
let mobileDrawerResizeEpoch = 0;
let alexandraGlobal = null;
const staffActivitySession = createStaffActivitySession(local);
let manualRiaintraSessionActive = false;
let riaintraLogoutPromise = null;
let riaintraLifecycleWired = false;

// Only a successfully loaded universal receiver opts into compiled chrome.
// Legacy Home and all other existing embeds keep their current behavior.
const compiledEmbeds = new Map();
function compiledIdentity(embed, staff = {}) {
  const match = resolveBuildRoute(currentPathString());
  const binding = match && PAGE_BUILD_INTEGRATIONS[match.key];
  if (!binding || binding.binding === "multi-component") return { allowed:false, reason:"No verified single-component integration for this route." };
  if (match.key === "eos" && wixWindowFrontend.formFactor !== "Mobile") return { allowed:false, reason:"This app is available on phones." };
  if (match.key === "myRoster" && wixWindowFrontend.formFactor !== "Desktop") return { allowed:false, reason:"This page is available on desktop." };
  const id = "#" + String(embed.id || "").replace(/^#/, "");
  let correct = binding.embedIds.includes(id);
  if (binding.binding === "handshake") {
    const chromeIds = new Set(Object.values(GLOBAL_CHROME).flatMap(part => part.elementIds || []).concat([
      GLOBAL_MOBILE_NAV_ID, GLOBAL_MOBILE_TOP_COVER_ID, LEGACY_HOME_MOBILE_NAV_ID, ALEXANDRA_GLOBAL_PANEL_ID, LEGACY_LAUNCHER_ID
    ]));
    const content = allHtmlComponents().filter(el => !chromeIds.has("#" + el.id));
    correct = content.length === 1 && content[0] === embed;
  }
  if (!correct) return { allowed:false, reason:"Install the receiver in the owning page HTML component; its ID could not be verified." };
  const family = getPageFamily(match.route);
  const requiresStaff = family !== "public" && binding.publicEntry !== true;
  if (requiresStaff && staff.authorized !== true) return { allowed:false, reason:"An authorized staff session is required." };
  if (requiresStaff && staff.pageAccess?.managed.includes(match.route) && !staff.pageAccess.allowed.includes(match.route)) {
    return { allowed:false, reason:"Your staff role does not grant access to this application." };
  }
  return { allowed:true, key:match.key, route:match.route, family, chrome:getPageChrome(match.route), embedId:id, staffAuthorized:staff.authorized === true };
}
function activeCompiledPage() {
  const match = resolveBuildRoute(currentPathString());
  return match && Array.from(compiledEmbeds.values()).find(p => p.key === match.key);
}

const CHROME_BY_SOURCE = Object.freeze(Object.fromEntries(
  Object.values(GLOBAL_CHROME).map(definition => [definition.source, definition])
));

function normalizeCustomerSettings(value = {}, fallback = { language:"EN", currency:"USD" }) {
  const requestedLanguage = String(value?.language || "").trim().toUpperCase();
  const language = LANGUAGE_ALIASES[requestedLanguage] || requestedLanguage;
  const currency = String(value?.currency || "").trim().toUpperCase();
  return {
    language:MASTER_CONFIG.brand.languages.includes(language) ? language : fallback.language,
    currency:MASTER_CONFIG.brand.currencies.includes(currency) ? currency : fallback.currency
  };
}
function readCustomerSettings(fallback = { language:"EN", currency:"USD" }) {
  try {
    const raw = local.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return fallback;
    const saved = normalizeCustomerSettings(JSON.parse(raw), {});
    if (!saved.language || !saved.currency) return fallback;
    customerSettingsSaved = true;
    return saved;
  } catch (_) {
    return fallback;
  }
}
function persistCustomerSettings(value = {}) {
  customerSettings = normalizeCustomerSettings(value, readCustomerSettings(customerSettings));
  customerSettingsSaved = true;
  try { local.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(customerSettings)); } catch (_) {}
  return { ...customerSettings };
}

function normalizeConsentPolicy(value = {}, { gpc = false } = {}) {
  return {
    essential:true,
    functional:value?.functional === true,
    analytics:value?.analytics === true,
    advertising:value?.advertising === true,
    dataToThirdParty:gpc ? false : value?.dataToThirdParty === true
  };
}
function normalizeConsentDetails(details = {}) {
  const created = details?.createdDate instanceof Date
    ? details.createdDate.toISOString()
    : (details?.createdDate ? String(details.createdDate) : "");
  return {
    ok:true,
    defaultPolicy:details?.defaultPolicy === true,
    createdDate:created,
    policy:normalizeConsentPolicy(details?.policy || {})
  };
}
function readConsentDetails() {
  try {
    return normalizeConsentDetails(consentPolicy.getCurrentConsentPolicy() || {});
  } catch (error) {
    console.error("[MasterPage] Consent policy read failed.", error);
    return { ok:false, defaultPolicy:true, createdDate:"", policy:normalizeConsentPolicy({}), message:"Privacy preferences are temporarily unavailable." };
  }
}
function pushConsentState(embed) {
  if (embed) postToEmbed(embed, "SKANDI_CONSENT_STATE", readConsentDetails());
}
function pushConsentStateToAll() {
  const state = readConsentDetails();
  for (const embed of allHtmlComponents()) postToEmbed(embed, "SKANDI_CONSENT_STATE", state);
}
async function saveConsentPolicy(embed, value = {}, { gpc = false } = {}) {
  const policy = normalizeConsentPolicy(value, { gpc });
  try {
    const details = await consentPolicy.setConsentPolicy(policy);
    const state = normalizeConsentDetails(details || consentPolicy.getCurrentConsentPolicy() || { policy, defaultPolicy:false });
    postToEmbed(embed, "SKANDI_CONSENT_SAVED", { ...state, ok:true, reloadRequired:true });
    postToEmbed(embed, "SKANDI_CONSENT_STATE", state);
    return state;
  } catch (error) {
    console.error("[MasterPage] Consent policy save failed.", error);
    postToEmbed(embed, "SKANDI_CONSENT_SAVED", { ok:false, message:"We could not save your privacy preferences. Please try again." });
    return null;
  }
}

async function currentPagePresentation({ force = false } = {}) {
  const path = currentPathString();
  if (!force && presentationState.path === path && presentationState.value && Date.now() - (presentationState.loadedAt || 0) < 60000) return presentationState.value;
  if (!force && presentationState.path === path && presentationState.promise) return presentationState.promise;
  const promise = getPublicPagePresentation({ path })
    .then(result => {
      const value = result || { ok:true, path, contentBlocks:[], mediaSlots:[], pagePlans:[] };
      presentationState = { path, value, promise:null, loadedAt:Date.now() };
      return value;
    })
    .catch(error => {
      if (presentationState.path === path) presentationState = { path, value:null, promise:null };
      throw error;
    });
  presentationState = { path, value:null, promise };
  return promise;
}

function safeEl(id) {
  try { return $w(id); } catch (_) { return null; }
}
function isHtmlEmbed(element) {
  return Boolean(element && typeof element.onMessage === "function" && typeof element.postMessage === "function");
}
function firstExisting(ids = []) {
  for (const id of ids) {
    const el = safeEl(id);
    if (el) return el;
  }
  return null;
}
function firstHtml(ids = []) {
  for (const id of ids) {
    const el = safeEl(id);
    if (isHtmlEmbed(el)) return el;
  }
  return null;
}
function globalMobileNavEl() { return firstHtml([GLOBAL_MOBILE_NAV_ID]); }
function globalMobileTopCoverEl() { return firstHtml([GLOBAL_MOBILE_TOP_COVER_ID]); }
function isPublicMobileChromePath(path = currentPathString()) {
  return isMobileDevice() && !isInternalPath(path);
}
function isGlobalMobileNavMessage(embed, message) {
  return isHtmlEmbed(embed) && embed.id === GLOBAL_MOBILE_NAV_ID.slice(1) && message?.source === MOBILE_APP_SOURCE;
}
function postGlobalMobileNav(type, payload = {}, requestId = "") {
  const embed = globalMobileNavEl();
  if (!embed) return false;
  try {
    embed.postMessage({ source:PARENT_SOURCE, type, payload, requestId, timestamp:new Date().toISOString() });
    return true;
  } catch (error) {
    console.warn("[MasterPage] Mobile navigation response failed.", error);
    return false;
  }
}
async function resetGlobalMobileDrawer() {
  ++mobileDrawerResizeEpoch;
  const nav = globalMobileNavEl();
  if (!nav) return;
  try {
    nav.customClassList?.remove("skandi-mobile-nav-open");
    nav.customClassList?.add("skandi-mobile-nav-closed");
  } catch (_) {}
  postGlobalMobileNav("HOME_APP_DRAWER_FORCE_CLOSE", {});
}

async function handleGlobalMobileDrawerResize(embed, message) {
  const requestId = String(message.requestId || "").slice(0, 160);
  const opening = message.payload?.open === true;
  const epoch = ++mobileDrawerResizeEpoch;

  if (isInternalPath()) {
    postGlobalMobileNav("HOME_APP_DRAWER_RESIZE_ERROR", { open: opening, message: "This menu is unavailable on this page." }, requestId);
    return;
  }

  try {
    let height = MOBILE_APP_BAR_HEIGHT;
    if (opening) {
      const dimensions = await wixWindowFrontend.getBoundingRect();
      const viewportHeight = Number(dimensions?.window?.height) || 844;
      height = Math.max(220, Math.floor(viewportHeight) - MOBILE_TOP_COVER_HEIGHT);
    }
    if (epoch !== mobileDrawerResizeEpoch) return;

    // Toggle the global.css height classes instead of embed.height
    if (opening) {
      embed.customClassList?.remove("skandi-mobile-nav-closed");
      embed.customClassList?.add("skandi-mobile-nav-open");
    } else {
      embed.customClassList?.remove("skandi-mobile-nav-open");
      embed.customClassList?.add("skandi-mobile-nav-closed");
    }

    // Send the ACK that the embed is waiting for before sliding the drawer open!
    postGlobalMobileNav("HOME_APP_DRAWER_RESIZE_ACK", { open: opening, height }, requestId);
  } catch (error) {
    console.warn("[MasterPage] Global mobile drawer failed.", error);
    postGlobalMobileNav("HOME_APP_DRAWER_RESIZE_ERROR", { open: opening, message: "The menu could not be displayed. Please try again." }, requestId);
  }
}
function customerHeaderEl() { return firstHtml(IDS.customerHeaders); }
function customerFooterEl() { return firstHtml(IDS.customerFooters); }
function cookieBannerEl() { return firstHtml(IDS.cookieBanners); }
function internalHeaderEl() { return firstHtml(IDS.internalHeaders); }
function internalFooterEl() { return firstHtml(IDS.internalFooters); }
function alteaHeaderEl() { return firstHtml(IDS.alteaHeaders); }
function alteaFooterEl() { return firstHtml(IDS.alteaFooters); }

function allHtmlComponents() {
  try {
    const result = $w("HtmlComponent");
    if (!result) return [];
    if (Array.isArray(result)) return result.filter(isHtmlEmbed);
    if (typeof result[Symbol.iterator] === "function") return Array.from(result).filter(isHtmlEmbed);
    if (typeof result.length === "number") return Array.from(result).filter(isHtmlEmbed);
    return isHtmlEmbed(result) ? [result] : [];
  } catch (error) {
    console.warn("[MasterPage] Could not enumerate HTML Components.", error);
    return [];
  }
}

function currentWixPageInfo() {
  try {
    const page = wixSiteFrontend.currentPage || {};
    return {
      name:String(page.name || "").trim(),
      url:String(page.url || "").trim(),
      type:String(page.type || "").trim(),
      isHomePage:page.isHomePage === true
    };
  } catch (_) {
    return { name:"", url:"", type:"", isHomePage:false };
  }
}
function currentPathString() {
  const page = currentWixPageInfo();
  // Wix reports the static homepage URL as "/home" even though its canonical
  // route in SITE_MAP is "/". Resolve the explicit homepage marker first so
  // compiledIdentity can find the verified Home integration and receiver.
  if (page.isHomePage) return SITE_MAP.home;
  // Wix router paths can exclude their prefix. Resolve the two registered
  // authentication-system pages from the prefix and path before using the
  // page's relative URL, which can also omit that prefix.
  const path = wixLocationFrontend.path || [];
  const prefix = String(wixLocationFrontend.prefix || "").trim().toLowerCase();
  if (prefix === "auth" && Array.isArray(path)) {
    const segments = path.map(part => String(part)).filter(Boolean);
    if (String(segments[0] || "").toLowerCase() !== prefix) segments.unshift(prefix);
    const routed = resolveBuildRoute("/" + segments.join("/"));
    if (routed && (routed.key === "accessRestricted" || routed.key === "expiredResetLink")) return routed.route;
  }
  if (page.url && page.url.startsWith("/")) return page.url.split("?")[0].replace(/\/+$/, "") || "/";
  return "/" + path.join("/");
}
function normalizePath(path = "") {
  return String(path || "").toLowerCase().split("?")[0].split("#")[0].replace(/\/+$/, "") || "/";
}
function isRiaintraPath(path = currentPathString()) {
  const value = normalizePath(path);
  return value === "/riaintra" || value.startsWith("/riaintra/");
}
function isRiaintraChildPath(path = currentPathString()) {
  return normalizePath(path).startsWith("/riaintra/");
}
async function logoutRiaintraSession() {
  manualRiaintraSessionActive = false;
  staffActivitySession.clear();
  try { memory.removeItem(RIAINTRA_MANUAL_SESSION_KEY); } catch (_) {}
  try { local.removeItem(RIAINTRA_EXIT_LOGOUT_PENDING_KEY); } catch (_) {}
  if (riaintraLogoutPromise) return riaintraLogoutPromise;
  riaintraLogoutPromise = (async () => {
    try { await authentication.logout(); }
    catch (error) { console.warn("[MasterPage] RIAINTRA logout could not be confirmed.", error); }
  })();
  try { await riaintraLogoutPromise; }
  finally { riaintraLogoutPromise = null; }
}
function hasManualRiaintraSession() {
  manualRiaintraSessionActive = staffActivitySession.active();
  return manualRiaintraSessionActive;
}
async function requireManualRiaintraLogin() {
  const requestedPath = currentPathString();
  const locationTarget = getSuccessFactorsLocation(wixLocationFrontend.url);
  const target = normalizePath(locationTarget) === normalizePath(requestedPath) ? locationTarget : requestedPath;
  await logoutRiaintraSession();
  if (isRiaintraChildPath() && normalizePath(currentPathString()) === normalizePath(requestedPath)) {
    wixLocationFrontend.to(getRiaintraLoginPath(target), { disableScrollToTop:false });
  }
}
function wireRiaintraLifecycle() {
  if (riaintraLifecycleWired) return;
  riaintraLifecycleWired = true;
  // No heartbeat: only actual user interaction renews the inactivity deadline.
  setInterval(() => {
    if (isRiaintraChildPath() && !hasManualRiaintraSession()) void requireManualRiaintraLogin();
  }, 10000);
  try {
    let lastWrite = 0;
    const onActivity = event => {
      if (!event.isTrusted || !isRiaintraChildPath() || Date.now() - lastWrite < 5000) return;
      lastWrite = Date.now();
      if (!staffActivitySession.touch()) void requireManualRiaintraLogin();
    };
    for (const type of ["pointerdown", "pointermove", "keydown", "wheel", "touchstart"]) {
      window.addEventListener(type, onActivity, { passive:true });
    }
  } catch (_) { /* The compiled application reports its own user interaction. */ }
}
function isInternalPath(path = currentPathString()) {
  const value = normalizePath(path);
  return INTERNAL_PREFIXES.some(prefix => value === prefix || value.startsWith(prefix + "/"));
}
function isAlteaPath(path = currentPathString()) {
  return getPageFamily(path) === "altea";
}
function isChromeFreePath(path = currentPathString()) {
  return CHROME_FREE_PATHS.includes(normalizePath(path));
}
function isMobileDevice() {
  try { return wixWindowFrontend.formFactor === "Mobile"; } catch (_) { return false; }
}
function isMobileFooterGatePath(path = currentPathString()) {
  const value = normalizePath(path);
  return !activeCompiledPage() && isMobileDevice() && !isChromeFreePath(value) && MOBILE_FOOTER_GATE_PATHS.has(value);
}
function footerElementForPath(path = currentPathString()) {
  const internal = isInternalPath(path);
  if (!internal) return firstExisting(IDS.customerFooters);
  if (isAlteaPath(path)) return firstExisting(IDS.alteaFooters);
  return firstExisting(IDS.internalFooters);
}
function isSafeRoute(path) { return isSafeInternalRoute(path); }

function postToEmbed(embed, type, payload = {}) {
  if (!isHtmlEmbed(embed)) return false;
  try {
    embed.postMessage({ source:PARENT_SOURCE, type, payload, timestamp:new Date().toISOString() });
    return true;
  } catch (error) {
    console.warn(`[MasterPage] postMessage failed for ${embed.id || "unknown embed"}.`, error);
    return false;
  }
}
function pushScrollTopToEmbeds(reason = "") {
  for (const embed of allHtmlComponents()) postToEmbed(embed, "SKANDI_SCROLL_TOP", { reason });
}
function scrollViewportToTop(reason = "") {
  try {
    const result = wixWindowFrontend.scrollTo(0, 0);
    if (result && typeof result.catch === "function") result.catch(() => {});
  } catch (_) {}
  pushScrollTopToEmbeds(reason);
}
function wireLocationChangeScroll() {
  if (locationChangeWired || typeof wixLocationFrontend.onChange !== "function") return;
  locationChangeWired = true;
  try {
    wixLocationFrontend.onChange(async () => {
      const nextPath = currentPathString();
      alexandraGlobal?.onRouteChange(nextPath);
      if (isRiaintraChildPath(nextPath) && !hasManualRiaintraSession()) {
        await requireManualRiaintraLogin();
        return;
      }
      await resetGlobalMobileDrawer();
      stopMobileFooterGate();
      await applyChromeVisibility();
      startMobileFooterGate();
      if (!isInternalPath(nextPath)) wireAllHtmlComponents();
      customerSettings = readCustomerSettings(customerSettings);
      pushConfigToAll();
      pushConsentStateToAll();
    });
  } catch (_) {}
}

function resolveBrandBranch(path = currentPathString()) {
  const value = normalizePath(path);
  const under = route => Boolean(route) && (value === route || value.startsWith(route + "/"));
  if (under(SITE_MAP.eos)) return "eos";
  if (under(SITE_MAP.theStore)) return "store";
  if (under(SITE_MAP.club)) return "club";
  if (under(SITE_MAP.skandiCollection)) return "collection";
  if (value === SITE_MAP.voy || value === "/voy") return "voy";
  if (under(SITE_MAP.alteaLaunchpad) || isAlteaPath(value)) return "altea";
  if (under(SITE_MAP.riaintra)) return "riaintra";
  if (under(SITE_MAP.ourNetwork)) return "group";
  return "travels";
}
function masterPayload(extra = {}) {
  const page = currentWixPageInfo();
  const path = currentPathString();
  const altea = isAlteaPath(path);
  const branch = resolveBrandBranch(path);
  return {
    version:MASTER_VERSION,
    env:MASTER_ENV,
    settings:{ ...customerSettings },
    customerSettingsSaved,
    mode:isInternalPath(path) ? "internal" : "customer",
    isInternal:isInternalPath(path),
    isAltea:altea,
    currentPath:path,
    currentPage:page,
    baseUrl:String(wixLocationFrontend.baseUrl || "").trim(),
    brand:{ ...MASTER_CONFIG.brand, currentBranch:branch },
    routes:MASTER_CONFIG.routes,
    customer:MASTER_CONFIG.customer,
    internal:MASTER_CONFIG.internal,
    altea:{
      ...MASTER_CONFIG.altea,
      env:MASTER_ENV,
      ...(altea ? { systemName:page.name || "", pageName:page.name || "", pageUrl:page.url || "" } : {}),
      ...alteaRuntimeContext
    },
    ...extra
  };
}
function pushMasterConfig(embed, extra = {}) { postToEmbed(embed, "SKANDI_MASTER_CONFIG", masterPayload(extra)); }
function pushNavigation(embed) {
  postToEmbed(embed, "SKANDI_MASTER_NAVIGATION", {
    customer:MASTER_CONFIG.customer,
    internal:MASTER_CONFIG.internal,
    altea:MASTER_CONFIG.altea,
    routes:MASTER_CONFIG.routes,
    currentPath:currentPathString()
  });
}
function closeCustomerHeaderPanels() { postToEmbed(customerHeaderEl(), "CLOSE_CUSTOMER_HEADER_PANELS", {}); }
function navigate(path) {
  const value = String(path || "").trim();
  if (!isSafeRoute(value)) {
    console.warn("[MasterPage] Blocked unsafe navigation path:", value);
    return;
  }
  closeCustomerHeaderPanels();
  const needsStaffLogin = getSuccessFactorsReturnPath(value) && !hasManualRiaintraSession();
  const destination = needsStaffLogin ? getRiaintraLoginPath(value) : value;
  wixLocationFrontend.to(destination, { disableScrollToTop:normalizePath(destination) === normalizePath(currentPathString()) });
}

async function getCustomerState() {
  try {
    const member = await currentMember.getMember();
    if (!member) return { loggedIn:false, displayName:"", points:null, tierName:"", menu:[] };
    const session = await getCustomerHeaderSession();
    return {
      loggedIn:true,
      displayName:session?.displayName || member?.profile?.nickname || member?.loginEmail || "",
      email:session?.email || member?.loginEmail || "",
      points:Number.isFinite(session?.points) ? session.points : null,
      pointsName:session?.pointsName || "Points",
      loyaltyAvailable:session?.loyaltyAvailable === true,
      tierName:session?.tierName || session?.tier || "",
      menu:Array.isArray(session?.menu) ? session.menu : []
    };
  } catch (error) {
    console.warn("[MasterPage] Customer session unavailable.", error);
    return { loggedIn:false, displayName:"", points:null, tierName:"", menu:[] };
  }
}
async function pushCustomerHeaderState(embed = customerHeaderEl()) {
  if (embed) postToEmbed(embed, "CUSTOMER_HEADER_STATE", await getCustomerState());
}
async function getStaffState() {
  try {
    const result = await getStaffPortalSession();
    if (!result || result.ok === false || result.authorized === false) return { authorized:false, profile:{} };
    return {
      authorized:true,
      profile:result.profile || {},
      permissions:result.permissions || [],
      apps:result.apps || [],
      pageAccess:result.pageAccess
    };
  } catch (error) {
    console.warn("[MasterPage] Staff session unavailable.", error);
    return { authorized:false, profile:{} };
  }
}
async function staffMobileNavigation(staff) {
  const family = getPageFamily(currentPathString());
  const navigation = { family, tabs:[], groups:[] };
  if (!staff.authorized) return navigation;

  const workspace = { label:"RIAINTRA Home", shortLabel:"Home", icon:"workspace", path:SITE_MAP.staffHome };
  const launchpad = { label:"ALTEA Launchpad", shortLabel:"ALTEA", icon:"altea", path:SITE_MAP.alteaLaunchpad };
  const shared = [
    workspace,
    { label:"DocuNet", icon:"docs", path:SITE_MAP.docunet },
    { label:"HelpDesk", path:SITE_MAP.serviceDesk },
    { label:"Staff legal", path:SITE_MAP.legalInternal }
  ];
  const staffTools = (staff.apps || [])
    .filter(app => app.path && isSafeRoute(app.path))
    .map(app => ({ label:app.title, path:app.path }));
  const hasLaunchpad = family === "altea" || staffTools.some(app => app.path === launchpad.path);
  if (hasLaunchpad) shared.push(launchpad);

  if (family === "altea") {
    let tools = [];
    try {
      const result = await getAlteaLaunchpadApps();
      if (result?.ok === true && Array.isArray(result.apps)) {
        tools = result.apps.filter(app =>
          app.available !== false && isSafeRoute(app.path) &&
          (app.path !== SITE_MAP.eos || isMobileDevice())
        ).map(app => ({ label:app.title, path:app.path }));
      }
    } catch (error) {
      console.warn("[MasterPage] ALTEA navigation unavailable.", error);
    }
    navigation.tabs = [
      launchpad,
      ...tools.filter(app => [SITE_MAP.alteaReservations, SITE_MAP.eos].includes(app.path))
        .map(app => ({ ...app, shortLabel:app.path === SITE_MAP.eos ? "EOS" : "Reservations", icon:app.path === SITE_MAP.eos ? "eos" : "reservations" })),
      workspace
    ];
    navigation.groups = [{ title:"ALTEA applications", links:tools }, { title:"Staff workspace", links:shared }];
    return navigation;
  }

  const tools = staffTools.filter(app =>
    !shared.some(link => link.path === app.path) &&
    getPageFamily(app.path) === "riaintra"
  );
  navigation.tabs = [workspace, ...tools.filter(app => app.path === SITE_MAP.mail).map(app => ({ ...app, icon:"mail" })), shared[1], ...(hasLaunchpad ? [launchpad] : [])];
  navigation.groups = [{ title:"Staff workspace", links:shared }, { title:"Staff applications", links:tools }];
  return navigation;
}
async function pushStaffHeaderState(embed = internalHeaderEl()) {
  if (!embed) return;
  const staff = await getStaffState();
  pushMasterConfig(embed, { staff });
  postToEmbed(embed, "RIAINTRA_HEADER_STATE", {
    ...staff,
    navigation:MASTER_CONFIG.internal.header,
    assets:MASTER_CONFIG.brand.assets
  });
}
function pushCustomerSettingsState(embed = customerHeaderEl(), type = "CUSTOMER_SETTINGS_STATE") {
  if (embed) postToEmbed(embed, type, { ...customerSettings });
}

function alteaChromeState(staff = { authorized:false, profile:{} }) {
  const page = currentWixPageInfo();
  const profile = staff?.profile || {};
  const context = String(
    alteaRuntimeContext.systemContext || alteaRuntimeContext.context || page.name || "ALTEA DASHBOARD"
  ).trim();
  return {
    env:MASTER_ENV,
    connected:alteaRuntimeContext.connected !== undefined ? Boolean(alteaRuntimeContext.connected) : Boolean(staff?.authorized),
    context,
    systemName:String(alteaRuntimeContext.systemName || page.name || "ALTEA").trim(),
    pageName:page.name || "",
    pageUrl:page.url || "",
    station:String(alteaRuntimeContext.station || profile.station || profile.stationCode || "").trim().toUpperCase(),
    timeZone:String(alteaRuntimeContext.timeZone || profile.timeZone || "").trim(),
    workArea:String(alteaRuntimeContext.workArea || "A").trim().toUpperCase().slice(0,1) || "A",
    crypticActive:Boolean(alteaRuntimeContext.crypticActive),
    officeId:String(alteaRuntimeContext.officeId || profile.officeId || profile.office_id || "").trim().toUpperCase(),
    lmcMode:Boolean(alteaRuntimeContext.lmcMode),
    systemMessage:alteaRuntimeContext.systemMessage || {
      text:staff?.authorized ? "READY" : "SESSION REQUIRED",
      type:staff?.authorized ? "success" : "error"
    },
    profile
  };
}
async function pushAlteaChromeState() {
  if (!isAlteaPath() || isChromeFreePath()) return;
  const staff = await getStaffState();
  const state = alteaChromeState(staff);
  const active = activeCompiledPage();
  const compiled = active ? safeEl(active.embedId) : null;
  if (compiled) {
    pushMasterConfig(compiled, { staff });
    postToEmbed(compiled, "ALTEA_HEADER_STATE", state);
    postToEmbed(compiled, "ALTEA_FOOTER_STATE", state);
    return;
  }
  const header = alteaHeaderEl();
  const footer = alteaFooterEl();
  if (header) {
    pushMasterConfig(header, { staff });
    postToEmbed(header, "ALTEA_HEADER_STATE", state);
    postToEmbed(header, "ALTEA_HEADER_CONTEXT", state);
  }
  if (footer) {
    pushMasterConfig(footer, { staff });
    postToEmbed(footer, "ALTEA_FOOTER_STATE", state);
  }
}

// Keep app selection on the Wix side. In particular, a portal tile alone
// does not establish GroupTalk access. Launchpad applies the additional grants.
async function staffStartApps(staff) {
  const portal = Array.isArray(staff.apps) ? staff.apps : [];
  const apps = new Map();
  function add({ id, title, path, group, available }) {
    const match = resolveBuildRoute(path);
    if (!id || !title || !match || match.route !== path || !PAGE_BUILD_INTEGRATIONS[match.key] ||
        !isRiaintraChildPath(path) || available === false || path === SITE_MAP.staffStart) return;
    if (staff.pageAccess?.managed.includes(path) && !staff.pageAccess.allowed.includes(path)) return;
    if (path === SITE_MAP.eos && wixWindowFrontend.formFactor !== "Mobile") return;
    if (path === APP_ROUTES.myRoster && wixWindowFrontend.formFactor !== "Desktop") return;
    if (!apps.has(path)) apps.set(path, { id, title, path, group:group || "ALTEA" });
  }
  add({id:"intranet", title:"INTRANET", path:SITE_MAP.staffHome, group:"Staff"});
  add({id:"hr", title:"SuccessFactors", path:SITE_MAP.successFactors, group:"Staff"});
  for (const app of portal) {
    if ([APP_ROUTES.groupTalk, APP_ROUTES.myRoster, SITE_MAP.inventoryControl, SITE_MAP.eos].includes(app.path)) continue;
    add(app);
  }
  let launchpadUnavailable = false;
  if (apps.has(SITE_MAP.alteaLaunchpad)) {
    const result = await getAlteaLaunchpadApps().catch(() => null);
    if (result?.ok === true && Array.isArray(result.apps)) {
      for (const app of result.apps) add(app);
    } else launchpadUnavailable = true;
  }
  return { apps:[...apps.values()], launchpadUnavailable };
}

async function handleStaffStart(embed, type, payload) {
  const requestId = String(payload.requestId || "");
  if ("#" + String(embed.id || "").replace(/^#/, "") !== "#startEmbed" ||
      !/^[\w-]{1,64}$/.test(requestId) ||
      !["START_READY","START_OPEN_APP","START_LIST","START_PREVIEW","START_DETAILS","START_ORGANIZE","START_WIDGETS","START_MARK_READ","START_LOGOUT","START_SIGN_IN"].includes(type)) return;
  const current = () => resolveBuildRoute(currentPathString())?.key === "staffStart";
  const reply = (event, data) => {
    if (!current()) return;
    if (!hasManualRiaintraSession()) event = "START_LOCKED";
    postToEmbed(embed, event, event === "START_LOCKED" ? {requestId} : {requestId, ...data});
  };
  if (!current()) return;
  if (type === "START_SIGN_IN") {
    wixLocationFrontend.to(getRiaintraLoginPath(SITE_MAP.staffStart), {disableScrollToTop:false});
    return;
  }
  if (!hasManualRiaintraSession()) return reply("START_LOCKED");
  try {
    const staff = await getStaffPortalSession();
    const identity = compiledIdentity(embed, staff || {});
    if (!identity.allowed || identity.key !== "staffStart" || staff?.loggedIn !== true ||
        staff.ok !== true || !hasManualRiaintraSession()) return reply("START_LOCKED");
    if (type === "START_LOGOUT") {
      await logoutRiaintraSession();
      alexandraGlobal?.clear?.();
      wixLocationFrontend.to(SITE_MAP.staffLogin, {disableScrollToTop:false});
      return;
    }
    if (type === "START_READY" || type === "START_OPEN_APP") {
      const { apps, launchpadUnavailable } = await staffStartApps(staff);
      if (!current() || !hasManualRiaintraSession()) return reply("START_LOCKED");
      if (type === "START_OPEN_APP") {
        const app = apps.find(item => item.id === payload.appId);
        if (!app) return reply("START_ERROR", {message:"This app is unavailable. Refresh the desktop to check your access."});
        navigate(app.path);
        return reply("START_OPENING", {});
      }
      pushMasterConfig(embed);
      reply("START_DATA", {
        displayName:staff.profile?.displayName || staff.profile?.firstName || "",
        apps:apps.map(({id,title,group}) => ({id,title,group})), launchpadUnavailable,
        preferenceScope: /^[a-f0-9-]{36}$/i.test(String(staff.profile?.agentUserId || staff.profile?.id || "")) ? String(staff.profile?.agentUserId || staff.profile?.id) : "",
        station: String(staff.profile?.baseCode || staff.profile?.station || "").slice(0,40)
      });
      currentPagePresentation().then(data => {
        if (current() && hasManualRiaintraSession()) postToEmbed(embed, "SKANDI_PRESENTATION_DATA", {mediaSlots:data?.mediaSlots || []});
      }).catch(() => {}); // The original desktop artwork remains available offline.
      return;
    }
    // Independent read-only widgets use the same authenticated services as Staff Home.
    if (type === "START_WIDGETS") {
      const {apps} = await staffStartApps(staff);
      const has = id => apps.some(app => app.id === id);
      const safe = (load) => Promise.resolve().then(load).catch(() => null);
      const [portal,roster,docs] = await Promise.all([
        safe(() => getSuccessFactorsPortalBootstrap()),
        has("myroster") ? safe(() => getMyRosterBootstrap({})) : null,
        has("docunet-viewer") ? safe(() => getDocuNetViewerBootstrap()) : null
      ]);
      const str = (value,n=240) => String(value ?? "").slice(0,n);
      const rows = (value) => Array.isArray(value) ? value : [];
      const activeTasks = rows(portal?.tasks).filter(t =>
        !["COMPLETED","DONE","CLOSED","CANCELLED","CANCELED"].includes(String(t.status).toUpperCase()) &&
        !rows(portal?.completedTaskIds).includes(t.id) && !rows(portal?.dismissedTaskIds).includes(t.id));
      reply("START_WIDGET_DATA", {
        portalStatus:portal?.ok === true ? "ready" : "unavailable",
        rosterStatus:!has("myroster") ? "restricted" : roster?.ok === true ? "ready" : "unavailable",
        documentsStatus:!has("docunet-viewer") ? "restricted" : Array.isArray(docs?.documents) ? "ready" : "unavailable",
        roster:roster?.ok === true ? rows(roster.assignments).filter(a => Date.parse(a.endAt || a.startAt) >= Date.now())
          .sort((a,b) => Date.parse(a.startAt)-Date.parse(b.startAt)).slice(0,6)
          .map(a => ({label:str(a.label),startAt:str(a.startAt,80),endAt:str(a.endAt,80),status:str(a.status,80)})) : [],
        tasks:portal?.ok === true ? activeTasks.slice(0,30).map(t=>({title:str(t.title),dueDate:str(t.dueDate,80),description:str(t.description,500)})) : [],
        news:portal?.ok === true ? rows(portal.news).slice(0,15).map(n=>({title:str(n.title),summary:str(n.summary || n.body,400),publishDate:str(n.publishDate,80)})) : [],
        notifications:portal?.ok === true ? rows(portal.notifications).slice(0,100).map(n=>({
          id:str(n.id,120),title:str(n.title),body:str(n.body,800),createdAt:str(n.createdAt,80),
          read:rows(portal.readNotificationIds).includes(n.id)})) : [],
        documents:Array.isArray(docs?.documents) ? docs.documents.filter(d=>d.requiresAcknowledgement===true&&!d.acknowledgedAt).slice(0,30)
          .map(d=>({title:str(d.title),code:str(d.code,80)})) : [],
        favoriteApps:portal?.ok === true ? rows(portal.favoriteApps).filter(id=>has(id)) : []
      });
      return;
    }
    if (type === "START_MARK_READ") {
      if (!Array.isArray(payload.ids) || payload.ids.length < 1 || payload.ids.length > 100 ||
          payload.ids.some(id => typeof id !== "string" || !id.trim() || id.length > 120)) throw new Error();
      const result = await saveSuccessFactorsPortalState({action:"INTRANET_NOTIFICATIONS_READ",ids:[...new Set(payload.ids)]});
      if (result?.ok !== true) throw new Error();
      return reply("START_READ_RESULT",{ids:result.readNotificationIds || []});
    }
    // All asset operations retain the existing service's authorization, scope,
    // version checks and storage identity. No caller-controlled action dispatch.
    const uuid = id => typeof id === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
    const bounded = (v,max) => typeof v === "string" && v.length <= max && !/[\x00-\x1f]/.test(v);
    const list = type === "START_LIST";
    let request;
    if (list) {
      if (!Number.isSafeInteger(payload.offset) || payload.offset < 0 || payload.offset > 1000000) throw new Error();
      const filters = {};
      for (const [key,limit] of [["search",150],["libraryRoot",180],["libraryFolder",240]]) {
        if (payload[key] !== undefined) {
          if (!bounded(payload[key],limit)) throw new Error();
          if (payload[key].trim()) filters[key] = payload[key].trim();
        }
      }
      request = {action:"LIST_ASSETS",payload:{offset:payload.offset,limit:200,...filters,...(filters.search?{workspace:true}:{})}};
    } else if (type === "START_ORGANIZE") {
      if (!Array.isArray(payload.assets) || !payload.assets.length || payload.assets.length > 24) throw new Error();
      const assets = payload.assets.map(a => {
        if (!uuid(a?.assetId) || !bounded(a.expectedUpdatedAt,100) || !a.expectedUpdatedAt) throw new Error();
        if (a.displayName !== undefined && (!bounded(a.displayName,300) || !a.displayName.trim())) throw new Error();
        return {assetId:a.assetId,expectedUpdatedAt:a.expectedUpdatedAt,...(a.displayName!==undefined?{displayName:a.displayName.trim()}:{})};
      });
      const location = payload.location;
      if (location && (!bounded(location.libraryRoot,180)||!bounded(location.libraryFolder,240)||!bounded(location.librarySubfolder||"",500))) throw new Error();
      request = {action:"ORGANIZE_ASSETS",payload:{assets,...(location?{location:{libraryRoot:location.libraryRoot,libraryFolder:location.libraryFolder,librarySubfolder:location.librarySubfolder||""}}:{})}};
    } else {
      if (!uuid(payload.assetId)) throw new Error();
      request = type === "START_DETAILS" ? {action:"GET_ASSET_DETAILS",payload:{assetId:payload.assetId}} :
        {action:"GET_ACCESS_URL",payload:{assetId:payload.assetId,expiresIn:300}};
    }
    const result = await handleMediaControlAssetAction(request);
    if (result?.error?.code === "ASSET_AUTH_REQUIRED") return reply("START_LOCKED");
    if (result?.ok !== true) return reply("START_ERROR",{message:result?.error?.message || "The asset library could not complete this request."});
    if (type === "START_ORGANIZE") {
      if (!Array.isArray(result.assets) || !Array.isArray(result.failures) ||
          result.assets.length + result.failures.length !== request.payload.assets.length) throw new Error();
      return reply("START_ORGANIZED",{updated:result.assets.length,failures:result.failures.map(f=>({assetId:f.assetId,code:f.code}))});
    }
    if (type === "START_DETAILS") {
      const a=result.asset || {};
      if (a.id !== payload.assetId) throw new Error();
      return reply("START_DETAIL",{canWrite:result.usageVisible===true,updated:a.updatedAt,
        width:a.widthPx,height:a.heightPx,usage:Array.isArray(result.usages)?result.usages.map(u=>({system:u.system,role:u.usage_role,field:u.field_name})):[],
        usageTruncated:result.usageTruncated===true});
    }
    if (!list) {
      if (!/^https:\/\//i.test(result.url)) throw new Error();
      return reply("START_FILE", {url:result.url});
    }
    if (!Array.isArray(result.assets) || typeof result.hasMore !== "boolean") throw new Error();
    const assets = result.assets.map(a => ({
      id:a.id, name:a.displayName || a.originalName || a.assetCode || "Untitled file", mime:a.mimeType, size:a.sizeBytes,
      kind:a.assetType, private:a.visibility === "PRIVATE", updated:a.updatedAt,
      folders:[a.libraryRoot, a.libraryFolder, ...(a.librarySubfolder || "").split("/")].filter(Boolean),
      thumbnail:a.visibility === "PUBLIC" && a.mimeType?.startsWith("image/") ? a.previewUrl : ""
    }));
    reply("START_FILES", {assets,nextOffset:result.hasMore ? result.nextOffset : null});
  } catch (_) {
    reply("START_ERROR", {message: type === "START_LIST" ? "The asset library could not be loaded." :
      type === "START_PREVIEW" ? "This file could not be opened. Check your access or refresh the library." :
      "The desktop could not complete this request. Try again."});
  }
}

async function handleMasterMessage(embed, message = {}) {
  const type = String(message?.type || "");
  const source = String(message?.source || "");
  const payload = message?.payload && typeof message.payload === "object" ? message.payload : {};

  if (source === "SKANDI_CRUISES") {
    if ("#" + String(embed.id || "").replace(/^#/, "") !== "#cruisesEmbed") return true;
    const identity = compiledIdentity(embed);
    if (!identity.allowed || identity.key !== "cruises") return true;
    if (type === "CRUISES_READY" || type === "CRUISES_REFRESH") {
      postToEmbed(embed, "CRUISES_LOADING", {});
      try {
        const method = type === "CRUISES_REFRESH" ? refreshCruises : getCruisesBootstrap;
        const response = await method({settings:customerSettings});
        if (!response?.ok || !response.data) throw new Error("Cruise information could not be loaded.");
        postToEmbed(embed, "CRUISES_BOOTSTRAP", response.data);
      } catch (_) { postToEmbed(embed, "CRUISES_ERROR", {message:"Cruise information could not be loaded. Please try again."}); }
    } else if (type === "CRUISES_RESIZE") {
      const height=Number(payload.height);
      if (Number.isFinite(height) && height > 0 && "height" in embed) embed.height=Math.min(20000,Math.max(680,Math.round(height)));
    } else if (type === "CRUISES_PLAN") {
      navigate(SITE_MAP.help);
    }
    return true;
  }

  if (source === "SKANDI_UNIVERSAL_RECEIVER" && type === "SKANDI_RECEIVER_ERROR") {
    const requestId = String(payload.receiverRequestId || "");
    const referenceId = String(payload.referenceId || "");
    const categories = {STAFF_ACCESS:"01", CONNECTION:"02", PUBLISH:"03", LOADING:"04"};
    const category = categories[String(payload.code || "")];
    if (category && requestId === receiverRequests.get(embed) &&
        new RegExp(`^SK-${category}-[0-9]{8}-[A-F0-9]{12}$`).test(referenceId)) {
      receiverRequests.delete(embed);
      console.error("[SKANDI receiver error]", { referenceId, category:payload.code, page:resolveBuildRoute(currentPathString())?.key || "unknown" });
    }
    return true;
  }

  if (source === FLIGHTS_SOURCE && ["FLIGHTS_READY", "FLIGHTS_REFRESH", "FLIGHTS_SEARCH", "FLIGHTS_PLACES_QUERY"].includes(type)) {
    if ("#" + String(embed.id || "").replace(/^#/, "") !== FLIGHTS_EMBED_ID) return true;
    const identity = compiledIdentity(embed);
    if (!identity.allowed || identity.key !== "flights") return true;
    let host = flightsHosts.get(embed);
    if (!host) {
      host = createFlightsPageHost({
        post:(eventType, data, requestId) => embed.postMessage({source:PARENT_SOURCE,type:eventType,payload:data,requestId,timestamp:new Date().toISOString()}),
        navigate,
        settings:() => customerSettings
      });
      flightsHosts.set(embed, host);
    }
    await host(message);
    return true;
  }

  if (source === "SKANDI_STAFF_START") {
    await handleStaffStart(embed, type, payload);
    return true;
  }

  if (source === "SKANDI_STAFF_HOME") {
    if ("#" + String(embed.id || "").replace(/^#/, "") !== "#staffHomeEmbed") return true;
    if (!["STAFF_HOME_READY","STAFF_HOME_REFRESH","STAFF_HOME_NAVIGATE","STAFF_HOME_LOGOUT"].includes(type)) return true;
    const staff = await getStaffState();
    const identity = compiledIdentity(embed, staff);
    if (!identity.allowed || identity.key !== "staffHome" || !hasManualRiaintraSession()) {
      postToEmbed(embed,"STAFF_HOME_ERROR",{message:"An authorized RIAINTRA session is required."}); return true;
    }
    const allowedApps = (staff.apps || []).filter(app=>app.path && isSafeRoute(app.path));
    if(type==="STAFF_HOME_NAVIGATE"){
      const path=String(payload.path||"");
      if(path===SITE_MAP.staffStart || path===SITE_MAP.successFactors || allowedApps.some(app=>app.path===path)) navigate(path);
      return true;
    }
    if(type==="STAFF_HOME_LOGOUT"){
      await logoutRiaintraSession(); alexandraGlobal?.clear?.();
      wixLocationFrontend.to(SITE_MAP.staffLogin,{disableScrollToTop:false}); return true;
    }
    try {
      const [portal,roster,docs,presentation] = await Promise.all([getSuccessFactorsPortalBootstrap(),
        allowedApps.some(app=>app.id==="myroster")?getMyRosterBootstrap({}).catch(()=>null):Promise.resolve(null),
        allowedApps.some(app=>app.id==="docunet-viewer")?getDocuNetViewerBootstrap().catch(()=>null):Promise.resolve(null),
        currentPagePresentation({force:type==="STAFF_HOME_REFRESH"}).catch(()=>null)]);
      if (portal?.ok !== true) throw new Error("Staff portal unavailable");
      if (resolveBuildRoute(currentPathString())?.key !== "staffHome" || !hasManualRiaintraSession()) return true;
      pushMasterConfig(embed);
      postToEmbed(embed,"SKANDI_PRESENTATION_DATA",{mediaSlots:presentation?.mediaSlots||[]});
      const p = staff.profile || {};
      postToEmbed(embed,"STAFF_HOME_DATA",{
        profile:{displayName:p.displayName||p.name||p.firstName,firstName:p.firstName,skId:p.skId,baseCode:p.baseCode||p.station,jobTitle:p.jobTitle},
        apps:allowedApps,news:portal.news||[],tasks:portal.tasks||[],notifications:portal.notifications||[],
        rosterStatus:roster?.ok===true?"ready":"unavailable",roster:roster?.ok===true?(roster.assignments||[]).map(a=>({startAt:a.startAt,endAt:a.endAt,label:a.label,status:a.status})):[],
        documentsStatus:Array.isArray(docs?.documents)?"ready":"unavailable",documents:(docs?.documents||[]).filter(d=>d.requiresAcknowledgement===true&&!d.acknowledgedAt).map(d=>({code:d.code,title:d.title})),
        readNotificationIds:portal.readNotificationIds||[],completedTaskIds:portal.completedTaskIds||[],
        dismissedTaskIds:portal.dismissedTaskIds||[],favoriteApps:portal.favoriteApps||[]
      });
    } catch (_) { postToEmbed(embed,"STAFF_HOME_ERROR",{message:"The staff homepage could not load. Refresh to try again."}); }
    return true;
  }

  if (source === EOS_SOURCE) {
    if (wixWindowFrontend.formFactor !== "Mobile") { navigate(SITE_MAP.alteaLaunchpad); return true; }
    if ("#" + String(embed.id || "").replace(/^#/, "") !== EOS_EMBED_ID) return true;
    const identity=compiledIdentity(embed,await getStaffState());
    if (!identity.allowed || identity.key !== "eos") return true;
    compiledEmbeds.set(embed.id,identity);
    const requestId=String(message.requestId||payload.requestId||"").slice(0,160);
    const reply=(responseType,result)=>postToEmbed(embed,responseType,{...(result&&typeof result==="object"?result:{}),requestId});
    try {
      if (type === "SKANDI_MASTER_CONFIG_REQUEST" || type === "MASTER_CONFIG_REQUEST") { pushMasterConfig(embed); return true; }
      if (type === "EOS_BOOTSTRAP_REQUEST") { reply("EOS_BOOTSTRAP_RESPONSE",await getEosBootstrap(payload)); return true; }
      if (type === "EOS_FLIGHT_SEARCH") { reply("EOS_FLIGHT_SEARCH_RESULT",await searchEosFlights(payload)); return true; }
      if (type === "EOS_STATION_SEARCH") { reply("EOS_STATION_SEARCH_RESULT",await searchEosStations(payload)); return true; }
      if (type === "EOS_CLOCK_EVENT") { reply("EOS_CLOCK_EVENT_RESULT",await createEosClockEvent(payload)); return true; }
      if (type === "EOS_OPS_ACTION") { reply("EOS_OPS_ACTION_RESULT",await submitEosOpsAction(payload)); return true; }
      if (type === "EOS_NAVIGATE") {
        const path=String(payload.path||"");
        if (path !== APP_ROUTES.groupTalk) { reply("EOS_ERROR",{code:"EOS_NAVIGATION_BLOCKED",message:"That ALTEA destination is unavailable."}); return true; }
        navigate(path); return true;
      }
      if (type === "EOS_LOGOUT") {
        await logoutRiaintraSession();
        alexandraGlobal?.clear?.();
        try { await alexandraGlobal?.refreshIdentity?.(); } catch (_) {}
        wixLocationFrontend.to(MASTER_CONFIG.routes.home,{disableScrollToTop:false});
        return true;
      }
    } catch (error) {
      reply("EOS_ERROR",{code:String(error?.code||error?.message||"EOS_FAILED").slice(0,100),message:String(error?.publicMessage||error?.message||"EOS could not complete the request.").slice(0,500)});
      return true;
    }
    return true;
  }

  if (embed?.id === GLOBAL_MOBILE_NAV_ID.slice(1) && source === 'SKANDI_SUPPORT_CHAT') {
    if (!isPublicMobileChromePath()) return true;
    if (type === 'SUPPORT_CHAT_START_ALEXANDRA') {
      await resetGlobalMobileDrawer();
      await alexandraGlobal?.openFromMobile(String(message.requestId || ''));
    }
    return true;
  }
  if (embed?.id === "htmlMyProfile" && source === "SKANDI_MY_PROFILE" && type === "MY_PROFILE_OPEN_ALEXANDRA") {
    if (currentPathString() === APP_ROUTES.myProfile) {
      await alexandraGlobal?.openFromMobile(String(message.requestId || ""));
    }
    return true;
  }
  if (source === 'SKANDI_SUPPORT_CHAT' && await alexandraGlobal?.handlePageChatMessage(embed, message)) return true;

  if (isGlobalMobileNavMessage(embed, message)) {
    if (type === 'SKANDI_SUPPORT_CHAT' && !isInternalPath()) {
      if (payload.type === 'SUPPORT_CHAT_START_ALEXANDRA') {
        await resetGlobalMobileDrawer();
        await alexandraGlobal?.openFromMobile(String(message.requestId || ''));
      }
      return true;
    }
    if (type === "HOME_APP_READY") {
      pushMasterConfig(embed);
      postGlobalMobileNav("HOME_APP_READY_ACK", { route:currentPathString(), mobile:isPublicMobileChromePath() }, String(message.requestId || ""));
      return true;
    }
    if (type === "HOME_APP_DRAWER_RESIZE") {
      await handleGlobalMobileDrawerResize(embed, message);
      return true;
    }
    if (type === "HOME_APP_FOCUS_SEARCH") {
      if (["/", "/home"].includes(normalizePath(currentPathString()))) {
        const home = firstHtml(PAGE_BUILD_INTEGRATIONS.home.embedIds);
        if (home) postToEmbed(home, "HOME_FOCUS_SEARCH", {});
      } else navigate(SITE_MAP.home);
      return true;
    }
    // Other navigation intents retain the canonical MASTER_NAVIGATE contract below.
  }

  if (source === "SKANDI_SHELL" && type === "SKANDI_STAFF_ACTIVITY") {
    const identity = compiledEmbeds.get(embed.id);
    const current = resolveBuildRoute(currentPathString());
    if (identity?.allowed && identity.staffAuthorized && identity.key === current?.key &&
        identity.key === payload.key && isRiaintraChildPath()) {
      if (!staffActivitySession.touch()) await requireManualRiaintraLogin();
    }
    return true;
  }

  if (source === "SKANDI_SHELL" && type === "SKANDI_COMPILED_READY") {
    if (payload.key === "eos" && wixWindowFrontend.formFactor !== "Mobile") {
      navigate(SITE_MAP.alteaLaunchpad);
      return true;
    }
    const identity = compiledIdentity(embed, isInternalPath() ? await getStaffState() : {});
    if (identity.allowed && identity.key === payload.key) {
      compiledEmbeds.set(embed.id, identity);
      if (PAGE_BUILD_INTEGRATIONS[identity.key]?.layout === "viewport") {
        try {
          const section = embed.parent;
          if (section?.type === "$w.Section") section.customClassList?.add("skandi-compiled-viewport-host");
        }
        catch (error) { console.warn("[MasterPage] Could not size the full-viewport host.", error); }
      }
      if (hasPageMobileNavigation(identity.route)) {
        try {
          embed.customClassList?.add("skandi-compiled-mobile-host");
          if (identity.key === "home") embed.customClassList?.add("skandi-home-mobile-host");
        }
        catch (error) { console.warn("[MasterPage] Could not size the compiled mobile host.", error); }
      }
      stopMobileFooterGate();
      await applyChromeVisibility();
      pushMasterConfig(embed);
      if (identity.chrome === "altea") await pushAlteaChromeState();
      if (identity.chrome === "riaintra") await pushStaffHeaderState(embed);
    }
    return true;
  }
  // Internal global components report their standalone height; never apply
  // those component heights to a complete compiled application iframe.
  if (compiledEmbeds.has(embed.id) && type === "SKANDI_EMBED_RESIZE" && CHROME_BY_SOURCE[source]) return true;

  if (compiledEmbeds.has(embed.id) && source === MOBILE_APP_SOURCE) {
    if (type === "HOME_APP_FOCUS_SEARCH") {
      if (normalizePath(currentPathString()) === "/") postToEmbed(embed,"HOME_FOCUS_SEARCH",{});
      else navigate(SITE_MAP.home);
      return true;
    }
    if (type === "SKANDI_SUPPORT_CHAT" && !isInternalPath()) {
      if (payload.type === 'SUPPORT_CHAT_START_ALEXANDRA') {
        postToEmbed(embed, 'HOME_APP_DRAWER_FORCE_CLOSE', {});
        await alexandraGlobal?.openFromMobile(String(message.requestId || ''));
      }
      return true;
    }
  }

  if (SCROLL_TOP_MESSAGE_TYPES.has(type)) {
    scrollViewportToTop(type.toLowerCase());
    return true;
  }
  if (type === "MASTER_CONFIG_REQUEST" || type === "SKANDI_MASTER_CONFIG_REQUEST") {
    const extra = isInternalPath() ? { staff:await getStaffState() } : { customerSession:await getCustomerState() };
    if (source === MOBILE_APP_SOURCE && payload.context === "mobile-navigation" && extra.staff) {
      extra.mobileNavigation = await staffMobileNavigation(extra.staff);
    }
    if (source === "SKANDI_UNIVERSAL_RECEIVER" && payload.receiverProtocol === 1) {
      extra.receiverRequestId = String(payload.receiverRequestId || "").slice(0,160);
      if (/^[0-9a-f-]{4,80}$/.test(extra.receiverRequestId)) receiverRequests.set(embed, extra.receiverRequestId);
      extra.compiledPage = compiledIdentity(embed, extra.staff);
    }
    pushMasterConfig(embed, extra);
    if ((source === ALTEA_HEADER_SOURCE || source === ALTEA_FOOTER_SOURCE) && isAlteaPath() && !isChromeFreePath()) {
      const state = alteaChromeState(extra.staff || {});
      if (source === ALTEA_HEADER_SOURCE) postToEmbed(embed, "ALTEA_HEADER_CONTEXT", state);
      if (source === ALTEA_FOOTER_SOURCE) postToEmbed(embed, "ALTEA_FOOTER_STATE", state);
    }
    return true;
  }
  if (COOKIE_CONSENT_SOURCES.has(source)) {
    if (type === "SKANDI_CONSENT_REQUEST") {
      pushConsentState(embed);
      return true;
    }
    if (type === "SKANDI_CONSENT_ACCEPT_ALL") {
      await saveConsentPolicy(embed, { essential:true, functional:true, analytics:true, advertising:true, dataToThirdParty:true }, { gpc:payload.gpc === true });
      return true;
    }
    if (type === "SKANDI_CONSENT_REJECT_OPTIONAL") {
      await saveConsentPolicy(embed, { essential:true, functional:false, analytics:false, advertising:false, dataToThirdParty:false }, { gpc:payload.gpc === true });
      return true;
    }
    if (type === "SKANDI_CONSENT_SAVE") {
      await saveConsentPolicy(embed, payload.policy || {}, { gpc:payload.gpc === true });
      return true;
    }
    if (type === "SKANDI_CONSENT_NAVIGATE") {
      navigate(message.path || payload.path || SITE_MAP.cookiePreferences);
      return true;
    }
  }
  if (type === "SKANDI_PRESENTATION_READY") {
    try {
      const result = await currentPagePresentation();
      postToEmbed(embed, "SKANDI_PRESENTATION_DATA", result || { ok:true, contentBlocks:[], mediaSlots:[] });
    } catch (error) {
      console.warn("[MasterPage] Presentation projection unavailable.", error);
    }
    return true;
  }
  if (type === "MASTER_ASSETS_REQUEST") {
    postToEmbed(embed, "SKANDI_MASTER_ASSETS", MASTER_CONFIG.brand.assets);
    return true;
  }
  if (type === "MASTER_NAVIGATION_REQUEST") {
    pushNavigation(embed);
    return true;
  }
  if (type === "MASTER_NAVIGATE") {
    navigate(message.path || payload.path || "");
    return true;
  }

  if (source === SPECIAL_ASSISTANCE_SOURCE) {
    if (type === "SPECIAL_ASSISTANCE_READY" || type === "SPECIAL_ASSISTANCE_REFRESH") {
      const requestedLanguage = String(payload.language || customerSettings.language || "EN").trim().toUpperCase();
      try {
        const result = await getPublicTravelInfoPayload({ language:requestedLanguage });
        postToEmbed(embed, "SPECIAL_ASSISTANCE_DATA", result || { ok:true });
      } catch (error) {
        console.error("[MasterPage] Special Assistance data load failed.", error);
        postToEmbed(embed, "SPECIAL_ASSISTANCE_ERROR", { message:"Special assistance information is temporarily unavailable. Please try again." });
      }
      return true;
    }
    if (type === "SPECIAL_ASSISTANCE_NAVIGATE") {
      navigate(message.path || payload.path || "");
      return true;
    }
  }

  if (type === "ALTEA_SYSTEM_CONTEXT" && isInternalPath()) {
    const next = {
      systemName:String(payload.systemName || "").trim().slice(0,80),
      systemContext:String(payload.systemContext || "").trim().slice(0,120),
      station:String(payload.station || "").trim().toUpperCase().slice(0,12),
      timeZone:String(payload.timeZone || "").trim().slice(0,80),
      context:String(payload.context || "").trim().slice(0,120),
      officeId:String(payload.officeId || "").trim().toUpperCase().slice(0,20),
      workArea:String(payload.workArea || "").trim().toUpperCase().slice(0,1),
      connected:typeof payload.connected === "boolean" ? payload.connected : undefined,
      lmcMode:typeof payload.lmcMode === "boolean" ? payload.lmcMode : undefined,
      systemMessage:payload.systemMessage && typeof payload.systemMessage === "object" ? payload.systemMessage : undefined
    };
    alteaRuntimeContext = {
      ...alteaRuntimeContext,
      ...Object.fromEntries(Object.entries(next).filter(([, value]) => value !== undefined && value !== ""))
    };
    await pushAlteaChromeState();
    return true;
  }

  if (type === "SKANDI_CONTENT_RESIZE" && CONTENT_RESIZE_SOURCES.has(source)) {
    const requested = Number(payload.height);
    if (!Number.isFinite(requested)) return true;
    const height = Math.max(CONTENT_RESIZE_MIN, Math.min(CONTENT_RESIZE_MAX, Math.round(requested)));
    try { if ("height" in embed) embed.height = height; } catch (_) {}
    return true;
  }
  if (type === "SKANDI_EMBED_RESIZE" && CHROME_BY_SOURCE[source]) {
    const definition = CHROME_BY_SOURCE[source];
    const requested = Number(payload.height);
    const minimum = Math.max(0, Number(definition.collapsedHeight || 0));
    const maximum = Math.max(minimum || 1, Number(definition.maxHeight || 1200));
    const fallback = minimum || 30;
    const height = Number.isFinite(requested) ? Math.max(minimum, Math.min(maximum, Math.round(requested))) : fallback;
    try { if ("height" in embed) embed.height = height; } catch (_) {}
    return true;
  }

  if (type === "UPDATE_SETTINGS" && (source === CUSTOMER_HEADER_SOURCE || source === CUSTOMER_FOOTER_SOURCE)) {
    if (isInternalPath()) return true;
    const state = persistCustomerSettings(payload.settings || payload);
    postToEmbed(embed, "CUSTOMER_SETTINGS_SAVED", { ok:true, state });
    pushCustomerSettingsState(embed);
    pushConfigToAll(embed);
    return true;
  }

  if (source === CUSTOMER_HEADER_SOURCE) {
    switch (type) {
      case "HEADER_READY":
        pushMasterConfig(embed, { customerSession:await getCustomerState() });
        await pushCustomerHeaderState(embed);
        return true;
      case "HEADER_NAVIGATE": navigate(message.path || payload.path); return true;
      case "HEADER_SEARCH": navigate(MASTER_CONFIG.routes.search); return true;
      case "HEADER_LOGIN":
        closeCustomerHeaderPanels();
        try { await authentication.promptLogin(); } catch (_) {}
        await pushCustomerHeaderState(embed);
        return true;
      case "HEADER_LOGIN_SUBMIT":
        try {
          await authentication.login(message.email || payload.email, message.password || payload.password);
          await pushCustomerHeaderState(embed);
        } catch (_) {
          postToEmbed(embed, "HOME_ERROR", { message:"Invalid email or password. Please try again." });
        }
        return true;
      case "HEADER_FORGOT_PASSWORD":
        closeCustomerHeaderPanels();
        try { await authentication.promptForgotPassword(); } catch (_) {}
        return true;
      case "HEADER_LOGOUT":
        closeCustomerHeaderPanels();
        try { await authentication.logout(); } catch (_) {}
        alexandraGlobal?.clear?.();
        scrollViewportToTop("logout-navigation");
        wixLocationFrontend.to(MASTER_CONFIG.routes.home, { disableScrollToTop:false });
        return true;
      case "CUSTOMER_SETTINGS_REQUEST":
      case "SKANDI_SETTINGS_REQUEST":
        pushCustomerSettingsState(embed);
        return true;
      default: break;
    }
  }

  if (source === CUSTOMER_FOOTER_SOURCE) {
    switch (type) {
      case "FOOTER_READY":
        pushMasterConfig(embed);
        postToEmbed(embed, "CUSTOMER_FOOTER_STATE", {
          ready:true,
          navigation:MASTER_CONFIG.customer.footer,
          assets:MASTER_CONFIG.brand.assets
        });
        return true;
      case "FOOTER_NAVIGATE": navigate(message.path || payload.path); return true;
      case "FOOTER_STAFF_LOGIN": navigate(MASTER_CONFIG.routes.riaintra); return true;
      case "FOOTER_NEWSLETTER_SIGNUP": {
        const email = String(message.email || payload.email || "").trim();
        if (!email) {
          postToEmbed(embed, "FOOTER_NEWSLETTER_RESULT", { ok:false, code:"EMAIL_REQUIRED", message:"Please enter your email address." });
          return true;
        }
        try {
          const result = await subscribeCustomerNewsletter({ email, source:payload.source || "Footer" });
          postToEmbed(embed, "FOOTER_NEWSLETTER_RESULT", {
            ok:true,
            code:result?.status === "updated" ? "ALREADY_ACTIVE" : "SUBSCRIBED",
            message:result?.status === "updated" ? "Your subscription is already active." : "Thank you for subscribing.",
            ...(result || {})
          });
        } catch (error) {
          postToEmbed(embed, "FOOTER_NEWSLETTER_RESULT", { ok:false, code:"SIGNUP_FAILED", message:error?.message || "Newsletter signup failed." });
        }
        return true;
      }
      default: break;
    }
  }

  if (source === ALTEA_HEADER_SOURCE || source === ALTEA_FOOTER_SOURCE) {
    if (type === "ALTEA_HEADER_READY" || type === "ALTEA_FOOTER_READY") {
      await pushAlteaChromeState();
      return true;
    }
    if (type === "ALTEA_WORK_AREA_CHANGE") {
      const area = String(payload.area || "").trim().toUpperCase();
      if (["A","B","C","D","E","F"].includes(area)) alteaRuntimeContext.workArea = area;
      await pushAlteaChromeState();
      return true;
    }
    if (type === "ALTEA_TOGGLE_CRYPTIC") {
      alteaRuntimeContext.crypticActive = Boolean(payload.active);
      await pushAlteaChromeState();
      return true;
    }
    if (type === "ALTEA_OFFICE_CHANGE") {
      const officeId = String(payload.officeId || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0,20);
      if (officeId) alteaRuntimeContext.officeId = officeId;
      await pushAlteaChromeState();
      return true;
    }
  }

  if (type === "RIAINTRA_HEADER_READY" || type === "INTERNAL_HEADER_READY") {
    if (!isAlteaPath() && !isChromeFreePath()) await pushStaffHeaderState(embed);
    return true;
  }
  if (type === "RIAINTRA_NAVIGATE" || type === "INTERNAL_MASTER_NAVIGATE") {
    navigate(message.path || payload.path);
    return true;
  }
  if (type === "RIAINTRA_LOGOUT" || type === "INTERNAL_MASTER_LOGOUT") {
    await logoutRiaintraSession();
    alexandraGlobal?.clear?.();
    try { await alexandraGlobal?.refreshIdentity?.(); } catch (_) {}
    scrollViewportToTop("logout-navigation");
    wixLocationFrontend.to(MASTER_CONFIG.routes.home, { disableScrollToTop:false });
    return true;
  }
  return false;
}

function wireHtmlComponent(embed) {
  if (!isHtmlEmbed(embed) || wiredEmbeds.has(embed) || embed.id === ALEXANDRA_GLOBAL_PANEL_ID.slice(1)) return;
  wiredEmbeds.add(embed);
  const key = embed.id || "unknown embed";
  embed.onMessage(async event => {
    try { await handleMasterMessage(embed, event?.data || {}); }
    catch (error) { console.error(`[MasterPage] Message handling failed for ${embed.id || key}.`, error); }
  });
  pushMasterConfig(embed);
  if (!isInternalPath()) {
    currentPagePresentation()
      .then(result => postToEmbed(embed, "SKANDI_PRESENTATION_DATA", result || { ok:true, contentBlocks:[], mediaSlots:[] }))
      .catch(() => {});
  }
}
function wireAllHtmlComponents() {
  const found = new Map();
  const idGroups = [
    ...IDS.customerHeaders,
    ...IDS.customerFooters,
    ...IDS.cookieBanners,
    ...IDS.cookiePreferenceEmbeds,
    ...IDS.internalHeaders,
    ...IDS.internalFooters,
    ...IDS.alteaHeaders,
    ...IDS.alteaFooters,
    GLOBAL_MOBILE_NAV_ID,
    GLOBAL_MOBILE_TOP_COVER_ID
  ];
  for (const id of idGroups) {
    const el = safeEl(id);
    if (isHtmlEmbed(el)) found.set(el.id || id, el);
  }
  for (const el of allHtmlComponents()) found.set(el.id || String(el), el);
  for (const el of found.values()) wireHtmlComponent(el);
}
async function setElementVisible(element, visible) {
  if (!element) return;
  try {
    if (visible) {
      if (typeof element.show === "function") await element.show();
      if (typeof element.expand === "function") await element.expand();
    } else {
      if (typeof element.hide === "function") await element.hide();
      if (typeof element.collapse === "function") await element.collapse();
    }
  } catch (_) {}
}
async function setElementDisplayPreserveLayout(element, visible) {
  if (!element) return;
  try {
    if (typeof element.expand === "function") await element.expand();
    if (visible) {
      if (typeof element.show === "function") await element.show();
    } else if (typeof element.hide === "function") {
      await element.hide();
    }
  } catch (_) {}
}
async function syncMobileFooterGate({ force = false } = {}) {
  const path = currentPathString();
  if (!isMobileFooterGatePath(path)) {
    stopMobileFooterGate();
    return;
  }
  if (mobileFooterGateBusy && !force) return;
  mobileFooterGateBusy = true;
  try {
    const info = await wixWindowFrontend.getBoundingRect();
    if (!info) return;
    const scrollY = Math.max(0, Number(info?.scroll?.y || 0));
    const reveal = scrollY > MOBILE_FOOTER_GATE_SCROLL_THRESHOLD;
    if (!force && reveal === mobileFooterGateRevealed && mobileFooterGatePath === normalizePath(path)) return;
    mobileFooterGatePath = normalizePath(path);
    mobileFooterGateRevealed = reveal;
    await setElementDisplayPreserveLayout(footerElementForPath(path), reveal);
  } catch (_) {
    // If the viewport API is temporarily unavailable, keep the footer hidden but expanded.
  } finally {
    mobileFooterGateBusy = false;
  }
}
function stopMobileFooterGate() {
  if (mobileFooterGateTimer) clearInterval(mobileFooterGateTimer);
  mobileFooterGateTimer = null;
  mobileFooterGatePath = "";
  mobileFooterGateRevealed = false;
  mobileFooterGateBusy = false;
}
function startMobileFooterGate() {
  stopMobileFooterGate();
  if (!isMobileFooterGatePath()) return;
  syncMobileFooterGate({ force:true });
  mobileFooterGateTimer = setInterval(() => syncMobileFooterGate(), MOBILE_FOOTER_GATE_POLL_MS);
}

async function applyChromeVisibility() {
  if (activeCompiledPage()) {
    const chromeIds = [...IDS.customerHeaders, ...IDS.customerFooters, ...IDS.internalHeaders, ...IDS.internalFooters, ...IDS.alteaHeaders, ...IDS.alteaFooters, GLOBAL_MOBILE_NAV_ID, GLOBAL_MOBILE_TOP_COVER_ID, LEGACY_HOME_MOBILE_NAV_ID];
    await Promise.all(chromeIds.map(id => setElementVisible(safeEl(id), false)));
    await setElementVisible(cookieBannerEl(), !isInternalPath());
    return;
  }
  const path = currentPathString();
  const chromeFree = isChromeFreePath(path);
  const internal = isInternalPath(path);
  const altea = internal && isAlteaPath(path);
  const showCustomerChrome = !chromeFree && !internal;
  const showRiaintraChrome = !chromeFree && internal && !altea;
  const showAlteaChrome = !chromeFree && internal && altea;

  const mobileGate = isMobileFooterGatePath(path);
  const globalNav = globalMobileNavEl();
  const globalTopCover = globalMobileTopCoverEl();
  const showGlobalMobile = isPublicMobileChromePath(path);
  // The sitewide mobile nav may be hosted by the existing global footer section.
  // Do not hide/collapse its parent on mobile gated routes or chrome-free checkout.
  const keepMobileFooterHost = showGlobalMobile && Boolean(globalNav);
  const legacyHomeNav = globalNav ? firstExisting([LEGACY_HOME_MOBILE_NAV_ID]) : null;
  const customerFooter = firstExisting(IDS.customerFooters);
  const internalFooter = firstExisting(IDS.internalFooters);
  const alteaFooter = firstExisting(IDS.alteaFooters);

  await Promise.all([
    setElementVisible(globalNav, showGlobalMobile),
    setElementVisible(globalTopCover, showGlobalMobile),
    setElementVisible(legacyHomeNav, false),
    setElementVisible(cookieBannerEl(), !internal),
    setElementVisible(firstExisting(IDS.customerHeaders), showCustomerChrome && !showGlobalMobile),
    mobileGate && showCustomerChrome && !keepMobileFooterHost
      ? setElementDisplayPreserveLayout(customerFooter, false)
      : setElementVisible(customerFooter, showCustomerChrome || keepMobileFooterHost),
    setElementVisible(firstExisting(IDS.internalHeaders), showRiaintraChrome),
    mobileGate && showRiaintraChrome
      ? setElementDisplayPreserveLayout(internalFooter, false)
      : setElementVisible(internalFooter, showRiaintraChrome),
    setElementVisible(firstExisting(IDS.alteaHeaders), showAlteaChrome),
    mobileGate && showAlteaChrome
      ? setElementDisplayPreserveLayout(alteaFooter, false)
      : setElementVisible(alteaFooter, showAlteaChrome)
  ]);
}
function pushConfigToAll(origin) {
  const embeds = new Set(allHtmlComponents());
  if (origin) embeds.add(origin);
  for (const embed of embeds) pushMasterConfig(embed);
}
$w.onReady(async function () {
  if (wixWindowFrontend.rendering?.env !== 'backend') {
    customerSettings = readCustomerSettings(customerSettings);
    alexandraGlobal = bindAlexandraGlobal({
      wixSelector: safeEl,
      navigate,
      enabled: () => !isInternalPath(currentPathString()),
      verifyHandshake: (embed, key) => {
        const identity = compiledIdentity(embed);
        return identity.allowed && identity.family === "public" && identity.key === key;
      },
      settings: () => customerSettings,
      initialPath: currentPathString()
    });
  }
  // Non-sensitive presentation assets for the Club login lightbox.
  try { session.setItem("SKANDI_CLUB_BRAND", JSON.stringify({ white:MASTER_CONFIG.brand.assets.logos.clubWhite, navy:MASTER_CONFIG.brand.assets.logos.clubNavy, hero:MASTER_CONFIG.brand.assets.images.clubLoginHero })); } catch (_) {}
  let closeLogoutPending = false;
  try {
    closeLogoutPending = local.getItem(RIAINTRA_EXIT_LOGOUT_PENDING_KEY) === "yes";
    local.removeItem(RIAINTRA_EXIT_LOGOUT_PENDING_KEY);
  } catch (_) {}
  if (closeLogoutPending && !staffActivitySession.active()) {
    try { await authentication.logout(); }
    catch (error) { console.warn("[MasterPage] Pending RIAINTRA logout could not be confirmed.", error); }
  }
  const initialPath = currentPathString();
  if (normalizePath(initialPath) === normalizePath(SITE_MAP.eos) && wixWindowFrontend.formFactor !== "Mobile") {
    navigate(SITE_MAP.alteaLaunchpad);
    return;
  }
  if (normalizePath(initialPath) === normalizePath(APP_ROUTES.myRoster) && wixWindowFrontend.formFactor !== "Desktop") {
    navigate(wixWindowFrontend.formFactor === "Mobile" ? SITE_MAP.eos : SITE_MAP.alteaLaunchpad);
    return;
  }
  wireRiaintraLifecycle();
  manualRiaintraSessionActive = hasManualRiaintraSession();
  if (isRiaintraChildPath(initialPath) && !manualRiaintraSessionActive) {
    await requireManualRiaintraLogin();
    return;
  }
  await applyChromeVisibility();
  startMobileFooterGate();
  wireLocationChangeScroll();
  wireAllHtmlComponents();
  await resetGlobalMobileDrawer();

  const path = currentPathString();
  const chromeFree = isChromeFreePath(path);
  const internal = isInternalPath(path);
  const altea = internal && isAlteaPath(path);

  if (!internal) pushConsentState(cookieBannerEl());

  if (!chromeFree && !internal) {
    const header = customerHeaderEl();
    const footer = customerFooterEl();
    if (header) await pushCustomerHeaderState(header);
    if (footer) pushMasterConfig(footer);
  } else if (!chromeFree && altea) {
    if (alteaHeaderEl() || alteaFooterEl()) await pushAlteaChromeState();
  } else if (!chromeFree && internal) {
    const header = internalHeaderEl();
    const footer = internalFooterEl();
    if (header) await pushStaffHeaderState(header);
    if (footer) pushMasterConfig(footer, { staff:await getStaffState() });
  }

  try {
    authentication.onLogin(() => {
      alexandraGlobal?.refreshIdentity?.().catch(error => console.warn("[MasterPage] Alexandra identity refresh failed.", error));
      if (!isChromeFreePath() && !isInternalPath()) {
        const currentHeader = customerHeaderEl();
        if (currentHeader) pushCustomerHeaderState(currentHeader);
      }
    });
  } catch (_) {}

  try {
    consentPolicy.onConsentPolicyChanged(() => pushConsentStateToAll());
  } catch (_) {}

  setTimeout(async () => { wireAllHtmlComponents(); await applyChromeVisibility(); await syncMobileFooterGate({ force:true }); pushConfigToAll(); if (!isInternalPath()) pushConsentStateToAll(); }, 250);
  setTimeout(async () => { wireAllHtmlComponents(); await applyChromeVisibility(); await syncMobileFooterGate({ force:true }); pushConfigToAll(); if (!isInternalPath()) pushConsentStateToAll(); }, 1200);
});

