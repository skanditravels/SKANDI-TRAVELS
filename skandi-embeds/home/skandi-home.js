const SOURCE = "SKANDI_HOME";
const HOME_PROTOCOL_VERSION = "V12-HOME";
const PARENT = "SKANDI_WIX_PARENT";

// Routes are supplied by the canonical Wix siteMap through the parent.
let MASTER_CONTEXT = { routes:{}, customer:{} };
function masterRoute(key, fallback="") {
  return safeRouteValue(MASTER_CONTEXT?.routes?.[key], fallback);
}
// Ensure the host window is listening before firing the ready signal
function initializeBridge() {
  if (window.parent && window.parent !== window) {
    requestBootstrap();
  } else {
    // Retry shortly if the iframe parent context isn't instantly attached
    setTimeout(initializeBridge, 200);
  }
}
function flattenMasterLinks() {
  const customer = MASTER_CONTEXT?.customer || {};
  const out = [];
  const add = rows => (Array.isArray(rows) ? rows : []).forEach(row => { if (row?.path) out.push(row); });
  add(customer?.header?.primaryNav); add(customer?.header?.secondaryNav); add(customer?.header?.accountNav);
  (customer?.footer?.columns || []).forEach(col => add(col?.links));
  return out;
}
function masterLinkByLabels(labels, fallback) {
  const wanted = (Array.isArray(labels) ? labels : [labels]).map(x => String(x||"").toLowerCase());
  const hit = flattenMasterLinks().find(row => wanted.some(label => String(row?.label||"").toLowerCase().includes(label)));
  return String(hit?.path || fallback || "/");
}
function bookingRoute() { return masterRoute("home", "/"); }
function travelInfoRoute() { return masterRoute("travelInfo"); }
function destinationsRoute() { return masterRoute("destinations"); }
function routeByKey(key) {
  if (key === "offers") return bookingRoute();
  if (key === "travelInfo") return travelInfoRoute();
  if (key === "destinations") return destinationsRoute();
  return masterRoute(key);
}
function safeRouteValue(path, fallback="") {
  const value = String(path || "").trim();
  if (!/^\/(?!\/)/.test(value) || /[\\\u0000-\u0020]/.test(value) || /%5c|%0[0-9a-f]|%1[0-9a-f]/i.test(value)) return fallback;
  if (/^\/offers(?:\/|[?#]|$)/i.test(value)) {
    const suffixAt = value.search(/[?#]/);
    return bookingRoute() + (suffixAt >= 0 ? value.slice(suffixAt) : "");
  }
  return value;
}
function postToParent(message) {
  // Wix HTML Components can be hosted on a different origin than the surrounding Wix page.
  // Use the standard cross-origin bridge and validate application messages by source/type.
  window.parent.postMessage(message, "*");
}

function showPageLoader(show = true) {
  const loader = document.getElementById("pageLoader");
  if (loader) {
    if (show) loader.classList.add("active");
    else loader.classList.remove("active");
  }
}

function navigateParent(path) {
  const target = safeRouteValue(path);
  if (!target) return showBridgeStatus("This link is not available yet.", true);
  const localKey = ["flights","hotels","packages","offers","transfers"].find(key => target === MASTER_CONTEXT.routes?.[key]);
  if (localKey) return navigateRoute(localKey);
  showPageLoader(true);
  postToParent({source:SOURCE,type:"HOME_NAVIGATE",payload:{path:target}});
  setTimeout(() => { if (!pending.search && !pending.selection) showPageLoader(false); }, 2500);
}
function focusSearchTab(tab) {
  document.body.classList.remove("search-mode");
  const button = document.querySelector('.tab-btn[data-tab="'+tab+'"]');
  if (button) { button.hidden = false; button.click(); }
  $("hero-wrap")?.scrollIntoView({behavior:"smooth",block:"start"});
}
function navigateRoute(key) {
  const tabs = {flights:"flights",packages:"holidays",hotels:"hotels",transfers:"holidays"};
  if (tabs[key]) {
    focusSearchTab(tabs[key]);
    if (key==="transfers") showInlineStatus("Choose a package first. Available transfers are selected during checkout.");
    return;
  }
  if (key==="offers") {
    const section=$("home-offers");
    if (section && !section.hidden) {
      section.scrollIntoView({behavior:"smooth",block:"start"});
    }
    else showBridgeStatus("There are no featured offers available right now.");
    return;
  }
  navigateParent(routeByKey(key));
}

/* ==========================================================================
   LOCKED CUSTOMER LANGUAGE / CURRENCY STANDARD
   ========================================================================== */

const I18N = {
  "EN": {
    "nav.packages": "Packages",
    "nav.destinations": "Destinations",
    "nav.club": "Signature Club",
    "nav.info": "Travel Info",
    "nav.search": "Search",
    "nav.clubBtn": "SKANDI Club",
    "nav.menu": "MENU",
    "nav.signIn": "Sign in",
    "settings.language": "Language",
    "settings.currency": "Currency",
    "settings.apply": "Apply Settings",
    "welcome.title": "Welcome to SKANDI",
    "welcome.copy": "Please confirm your preferred language and currency before continuing.",
    "welcome.btn": "Continue to Site",
    "home.hero.kicker": "SKANDI TRAVELS",
    "home.hero.title": "Discover Your Next Journey",
    "home.hero.copy": "Find Flight + Hotel packages, flights, hotels and the SKANDI Collection",
    "home.tabs.flights": "Flights",
    "home.tabs.holidays": "Flight + Hotel",
    "home.tabs.hotels": "Hotels",
    "home.tabs.signature": "SKANDI Collection",
    "home.fields.from": "From",
    "home.fields.to": "To",
    "home.fields.travelDates": "Travel Dates",
    "home.fields.adults": "Adults",
    "home.fields.children": "Children",
    "home.fields.infants": "Infants",
    "home.fields.class": "Class",
    "home.fields.stops": "Stops",
    "home.fields.currency": "Currency",
    "home.fields.departureAirport": "Departure Airport",
    "home.fields.destination": "Destination",
    "home.fields.departureDate": "Departure Date",
    "home.fields.lengthStay": "Length of Stay",
    "home.fields.rooms": "Rooms",
    "home.fields.checkIn": "Check-In",
    "home.fields.checkOut": "Check-Out",
    "home.fields.signatureDestination": "Signature Destination",
    "home.fields.length": "Length",
    "home.placeholders.airport": "City, airport, IATA or ICAO",
    "home.age.adults": "12+ years",
    "home.age.children": "2–11 years",
    "home.age.infants": "Under 2 years",
    "home.search.flights": "Search Flights",
    "home.search.holidays": "Search Flight + Hotel",
    "home.search.hotels": "Search Hotels",
    "home.search.signature": "Search Signature Collection",
    "home.helpers.hotels": "Curated hotels",
    "home.helpers.transfers": "Local transfers",
    "home.helpers.experiences": "SKANDI experiences",
    "home.results.kicker": "Search Results",
    "home.results.title": "Available Trips",
    "home.results.copy": "Results will appear here.",
    "home.results.edit": "Edit Search",
    "home.date.kicker": "Select Travel Dates",
    "home.date.close": "Close date picker",
    "home.date.previousMonth": "Previous month",
    "home.date.nextMonth": "Next month",
    "home.date.selectFrom": "Choose the first date.",
    "home.date.selectTo": "Choose the last date.",
    "home.date.clear": "Clear",
    "home.date.apply": "Apply Dates",
    "home.sections.discovery.title": "Explore SKANDI",
    "home.sections.discovery.copy": "A changing mix of destinations, hotels, current offers and travel stories selected for the homepage.",
    "home.sections.destinations.title": "Popular Destinations",
    "home.sections.destinations.copy": "Destination cards are loaded from SKANDI travel content and can show live starting prices when available.",
    "home.sections.offers.title": "Top Offers",
    "home.sections.offers.copy": "Campaign, Signature Collection and seasonal offer cards are controlled from SKANDI content records.",
    "home.sections.hotels.title": "Hotels worth checking out",
    "home.sections.hotels.copy": "Handpicked SKANDI hotels with recent price estimates.",
    "home.sections.inspiration.title": "Travel inspiration",
    "home.sections.inspiration.copy": "Stories, guides and ideas selected by SKANDI. Only published inspiration appears here.",
    "home.card.liveStay": "Estimated hotel price",
    "home.card.sevenNights": "7-night stay",
    "home.card.checkLive": "Check live price",
    "home.card.readMore": "Read more",
    "home.sections.tripTypes.title": "What kind of trip are you looking for?",
    "home.sections.tripTypes.copy": "Fast entry points for last minute, family, city, beach and Signature Collection trips.",
    "home.sections.why": "Why Travel With SKANDI",
    "home.clubCta.title": "Join SKANDI Club for offers and trip inspiration",
    "home.clubCta.copy": "Get member offers, destination cards and reminders connected to your trips.",
    "home.clubCta.button": "Join SKANDI Club",
    "footer.news.title": "Get SKANDI offers and travel inspiration",
    "footer.news.desc": "Receive destination guides, Signature Collection updates and member offers.",
    "footer.news.btn": "Sign up",
    "footer.col1.title": "Book & Travel",
    "footer.col1.l1": "Manage your booking",
    "footer.col1.l2": "Book a trip",
    "footer.col1.l3": "Signature Collection",
    "footer.col1.l4": "Destinations",
    "footer.col1.l5": "Hotels",
    "footer.col1.l6": "Flights",
    "footer.col1.l7": "Tours & Activities",
    "footer.col1.l8": "Car Rental",
    "footer.col1.l9": "Offers",
    "footer.col2.title": "Help & Travel Info",
    "footer.col2.l1": "Before you travel",
    "footer.col2.l2": "Passport & visa",
    "footer.col2.l3": "Baggage",
    "footer.col2.l4": "Insurance",
    "footer.col2.l5": "Help Center",
    "footer.col2.l6": "Contact us",
    "footer.col2.l7": "Special assistance",
    "footer.col3.title": "SKANDI Club",
    "footer.col3.l1": "Join SKANDI Club",
    "footer.col3.l2": "Member benefits",
    "footer.col3.l3": "My Club Status",
    "footer.col3.l4": "Travel Wallet & Vouchers",
    "footer.col4.title": "About",
    "footer.col4.l1": "About SKANDI Travels",
    "footer.col4.l2": "Newsroom",
    "footer.col4.l3": "Careers",
    "footer.col4.l4": "Our Network",
    "footer.bottom.terms": "Payment methods, supplier terms and package travel conditions may vary by product.",
    "footer.bottom.l1": "Legal",
    "footer.bottom.l8": "Terms of Use",
    "footer.bottom.l2": "Accessibility",
    "footer.bottom.l3": "Website disclaimer",
    "footer.bottom.l4": "Privacy Policy",
    "footer.bottom.l5": "Cookies Policy",
    "footer.bottom.l6": "Booking Terms",
    "footer.bottom.l7": "Staff login",
    "nav.myProfile": "My Profile",
    "nav.myTrips": "My Trips & Bookings",
    "nav.clubRewards": "Club Rewards & Status",
    "nav.travelWallet": "Travel Wallet & Vouchers",
    "nav.helpClub": "Help & Club Support",
    "nav.helpCenter": "Help Center",
    "header.explore": "Explore SKANDI Travels",
    "header.member": "Member",
    "header.points": "points",
    "header.yourClub": "Your SKANDI Club",
    "header.joinClub": "Join SKANDI Club",
    "header.hi": "Hi, {name}",
    "header.welcomeBack": "Welcome Back",
    "header.signInMeta": "Sign in to access your trips, points and travel documents.",
    "header.saveFavourites": "Save your favourites",
    "header.saveFavouritesCopy": "Sign in to save destinations, offers and pages to your profile.",
    "header.email": "Email address",
    "header.password": "Password",
    "header.logIn": "Log In",
    "header.logout": "Logout",
    "home.option.economy": "Economy",
    "home.option.premiumEconomy": "Premium Economy",
    "home.option.business": "Business",
    "home.option.first": "First",
    "home.option.anyStops": "Any stops",
    "home.option.nonstopOnly": "Nonstop only",
    "home.option.week1": "1 week",
    "home.option.nights10": "10 nights",
    "home.option.weeks2": "2 weeks",
    "home.option.weeks3": "3 weeks",
    "home.option.nights7": "7 nights",
    "home.option.nights14": "14 nights",
    "home.loading.departureAirports": "Loading departure airports...",
    "home.loading.destinations": "Loading destinations...",
    "home.loading.airports": "Loading airports...",
    "home.select.departureAirport": "Select departure airport",
    "home.select.destination": "Select destination",
    "home.placeholders.hotelDestination": "City, region, hotel name",
    "footer.news.placeholder": "Email address",
    "footer.bottom.rights": "All rights reserved.",
    "home.age.childLabel": "Child {n} Age",
    "home.age.infantLabel": "Infant {n} Age",
    "home.age.underOne": "Under 1",
    "home.date.oneWay": "One-way if selected now",
    "home.status.selectDepartureDate": "Select a From date.",
    "home.status.selectReturnDate": "Select a To date.",
    "home.status.invalidDateRange": "To date must be after From date.",
    "home.status.selectRoute": "Select both origin and destination from the suggestions.",
    "home.status.selectPackageRoute": "Select departure airport and destination.",
    "home.status.enterHotelDestination": "Enter a hotel destination.",
    "home.status.searching": "Searching live availability and SKANDI package cards...",
    "home.status.noResults": "No results found. Try a different date or destination.",
    "home.status.offerSaved": "Offer saved. Continuing...",
    "home.status.searchFailed": "Search failed.",
    "home.status.foundOne": "Found 1 result.",
    "home.status.foundMany": "Found {count} results.",
    "home.result.livePrice": "Live price",
    "home.result.travelOffer": "Travel offer",
    "home.result.summaryFallback": "Final price and availability are confirmed before payment.",
    "home.result.type": "Type",
    "home.result.source": "Source",
    "home.result.check": "Check",
    "home.result.revalidated": "Revalidated before payment",
    "home.result.select": "Select",
    "home.result.travel": "Travel",
    "home.summary.adult": "adult",
    "home.summary.adults": "adults",
    "home.summary.child": "child",
    "home.summary.children": "children",
    "home.title.hotelsIn": "Hotels in {destination}",
    "home.title.holidayPackages": "Holiday packages",
    "home.card.from": "From",
    "home.card.offer": "Offer",
    "home.card.destination": "Destination",
    "home.card.explore": "Explore curated SKANDI travel options.",
    "home.card.limited": "Limited availability. Final price confirmed before payment.",
    "home.card.lastMinute": "Last minute",
    "home.card.lastMinuteText": "Find trips leaving soon.",
    "home.card.flightHotel": "Flight + Hotel",
    "home.card.flightHotelText": "Bundle live flights with hotel content.",
    "home.card.onlyFlights": "Only flights",
    "home.card.onlyFlightsText": "Search live flight offers.",
    "home.card.onlyHotels": "Only hotels",
    "home.card.onlyHotelsText": "Browse hotel stays and details.",
    "home.card.signatureCollection": "Signature Collection",
    "home.card.signatureCollectionText": "Curated SKANDI packages.",
    "home.card.travelGuides": "Travel guides",
    "home.card.travelGuidesText": "Explore destinations before booking.",
    "home.why.curated": "Curated travel",
    "home.why.curatedText": "SKANDI combines live travel components with selected destinations, hotels and local services.",
    "home.why.secure": "Secure booking",
    "home.why.secureText": "Price and availability are revalidated before payment.",
    "home.why.documents": "Documents in one place",
    "home.why.documentsText": "Trips, orders and travel documents stay connected to My Profile.",
    "home.why.support": "Support throughout",
    "home.why.supportText": "Help before, during and after your journey.",
    "home.trust.noSurprise": "No surprise flow",
    "home.trust.noSurpriseText": "Final availability is confirmed before payment.",
    "home.trust.packageClarity": "Package clarity",
    "home.trust.packageClarityText": "Flight, hotel and local services are shown together.",
    "home.trust.myProfile": "My Profile",
    "home.trust.myProfileText": "Trips and documents remain accessible.",
    "home.trust.club": "SKANDI Club",
    "home.trust.clubText": "Points and member offers are connected.",
    "toast.newsletterThanks": "Thank you for subscribing.",
    "toast.newsletterFailed": "Newsletter signup failed."
  },
  "SV": {
    "nav.packages": "Paketresor",
    "nav.destinations": "Destinationer",
    "nav.club": "Signature Club",
    "nav.info": "Reseinfo",
    "nav.search": "Sök",
    "nav.clubBtn": "SKANDI Club",
    "nav.menu": "MENY",
    "nav.signIn": "Logga in",
    "settings.language": "Språk",
    "settings.currency": "Valuta",
    "settings.apply": "Spara inställningar",
    "welcome.title": "Välkommen till SKANDI",
    "welcome.copy": "Bekräfta önskat språk och valuta innan du fortsätter.",
    "welcome.btn": "Fortsätt till webbplatsen",
    "home.hero.kicker": "SKANDI TRAVELS",
    "home.hero.title": "Upptäck din nästa resa",
    "home.hero.copy": "Sök flyg, semesterresor, hotell och paket i SKANDI Collection",
    "home.tabs.flights": "Flyg",
    "home.tabs.holidays": "Flyg + hotell",
    "home.tabs.hotels": "Hotell",
    "home.tabs.signature": "SKANDI Collection",
    "home.fields.from": "Från",
    "home.fields.to": "Till",
    "home.fields.travelDates": "Resedatum",
    "home.fields.adults": "Vuxna",
    "home.fields.children": "Barn",
    "home.fields.infants": "Spädbarn",
    "home.fields.class": "Reseklass",
    "home.fields.stops": "Mellanlandningar",
    "home.fields.currency": "Valuta",
    "home.fields.departureAirport": "Avreseflygplats",
    "home.fields.destination": "Destination",
    "home.fields.departureDate": "Avresedatum",
    "home.fields.lengthStay": "Reslängd",
    "home.fields.rooms": "Rum",
    "home.fields.checkIn": "Incheckning",
    "home.fields.checkOut": "Utcheckning",
    "home.fields.signatureDestination": "Signature-destination",
    "home.fields.length": "Längd",
    "home.placeholders.airport": "Stad, flygplats, IATA eller ICAO",
    "home.age.adults": "12+ år",
    "home.age.children": "2–11 år",
    "home.age.infants": "Under 2 år",
    "home.search.flights": "Sök flyg",
    "home.search.holidays": "Sök flyg + hotell",
    "home.search.hotels": "Sök hotell",
    "home.search.signature": "Sök SKANDI Collection",
    "home.helpers.hotels": "Utvalda hotell",
    "home.helpers.transfers": "Lokala transfers",
    "home.helpers.experiences": "SKANDI-upplevelser",
    "home.results.kicker": "Sökresultat",
    "home.results.title": "Tillgängliga resor",
    "home.results.copy": "Resultaten visas här.",
    "home.results.edit": "Ändra sökning",
    "home.date.kicker": "Välj resedatum",
    "home.date.close": "Stäng datumväljaren",
    "home.date.previousMonth": "Föregående månad",
    "home.date.nextMonth": "Nästa månad",
    "home.date.selectFrom": "Välj det första datumet.",
    "home.date.selectTo": "Välj det sista datumet.",
    "home.date.clear": "Rensa",
    "home.date.apply": "Använd datum",
    "home.sections.destinations.title": "Populära destinationer",
    "home.sections.destinations.copy": "Destinationskort hämtas från SKANDI:s reseinnehåll och kan visa aktuella frånpriser.",
    "home.sections.offers.title": "Bästa erbjudanden",
    "home.sections.offers.copy": "Kampanjer, Signature Collection och säsongserbjudanden styrs från SKANDI:s innehållsposter.",
    "home.sections.hotels.title": "Hotell värda att upptäcka",
    "home.sections.hotels.copy": "Utvalda SKANDI-hotell med preliminära priser.",
    "home.sections.inspiration.title": "Reseinspiration",
    "home.sections.inspiration.copy": "Berättelser, guider och idéer utvalda av SKANDI. Endast publicerad inspiration visas här.",
    "home.card.liveStay": "Preliminärt hotellpris",
    "home.card.sevenNights": "7 nätters vistelse",
    "home.card.checkLive": "Kontrollera aktuellt pris",
    "home.card.readMore": "Läs mer",
    "home.sections.tripTypes.title": "Vilken typ av resa söker du?",
    "home.sections.tripTypes.copy": "Snabbval för sista minuten, familj, stad, strand och Signature Collection.",
    "home.sections.why": "Varför resa med SKANDI",
    "home.clubCta.title": "Gå med i SKANDI Club för erbjudanden och inspiration",
    "home.clubCta.copy": "Få medlemserbjudanden, destinationstips och påminnelser kopplade till dina resor.",
    "home.clubCta.button": "Gå med i SKANDI Club",
    "footer.news.title": "Få SKANDI-erbjudanden och reseinspiration",
    "footer.news.desc": "Få destinationsguider, uppdateringar om Signature Collection och medlemserbjudanden.",
    "footer.news.btn": "Prenumerera",
    "footer.col1.title": "Boka & Res",
    "footer.col1.l1": "Hantera din bokning",
    "footer.col1.l2": "Boka en resa",
    "footer.col1.l3": "Signature Collection",
    "footer.col1.l4": "Destinationer",
    "footer.col1.l5": "Hotell",
    "footer.col1.l6": "Flyg",
    "footer.col1.l7": "Utflykter & Aktiviteter",
    "footer.col1.l8": "Hyrbil",
    "footer.col1.l9": "Erbjudanden",
    "footer.col2.title": "Hjälp & Reseinfo",
    "footer.col2.l1": "Innan du reser",
    "footer.col2.l2": "Pass & visum",
    "footer.col2.l3": "Bagage",
    "footer.col2.l4": "Försäkring",
    "footer.col2.l5": "Hjälpcenter",
    "footer.col2.l6": "Kontakta oss",
    "footer.col2.l7": "Särskild assistans",
    "footer.col3.title": "SKANDI Club",
    "footer.col3.l1": "Gå med i SKANDI Club",
    "footer.col3.l2": "Medlemsförmåner",
    "footer.col3.l3": "Min klubbstatus",
    "footer.col3.l4": "Resekassa & värdebevis",
    "footer.col4.title": "Om oss",
    "footer.col4.l1": "Om SKANDI Travels",
    "footer.col4.l2": "Nyhetsrum",
    "footer.col4.l3": "Karriär",
    "footer.col4.l4": "Vårt nätverk",
    "footer.bottom.terms": "Betalningsmetoder, leverantörsvillkor och paketresevillkor kan variera per produkt.",
    "footer.bottom.l1": "Juridisk information",
    "footer.bottom.l8": "Användarvillkor",
    "footer.bottom.l2": "Tillgänglighet",
    "footer.bottom.l3": "Ansvarsfriskrivning",
    "footer.bottom.l4": "Integritetspolicy",
    "footer.bottom.l5": "Cookiepolicy",
    "footer.bottom.l6": "Bokningsvillkor",
    "footer.bottom.l7": "Personalinloggning",
    "nav.myProfile": "Min profil",
    "nav.myTrips": "Mina resor & bokningar",
    "nav.clubRewards": "Klubbförmåner & status",
    "nav.travelWallet": "Resekassa & värdebevis",
    "nav.helpClub": "Hjälp & klubbsupport",
    "nav.helpCenter": "Hjälpcenter",
    "header.explore": "Utforska SKANDI Travels",
    "header.member": "Medlem",
    "header.points": "poäng",
    "header.yourClub": "Din SKANDI Club",
    "header.joinClub": "Gå med i SKANDI Club",
    "header.hi": "Hej, {name}",
    "header.welcomeBack": "Välkommen tillbaka",
    "header.signInMeta": "Logga in för att se dina resor, poäng och resedokument.",
    "header.saveFavourites": "Spara dina favoriter",
    "header.saveFavouritesCopy": "Logga in för att spara destinationer, erbjudanden och sidor i din profil.",
    "header.email": "E-postadress",
    "header.password": "Lösenord",
    "header.logIn": "Logga in",
    "header.logout": "Logga ut",
    "home.option.economy": "Ekonomi",
    "home.option.premiumEconomy": "Premium Economy",
    "home.option.business": "Business",
    "home.option.first": "Första klass",
    "home.option.anyStops": "Alla mellanlandningar",
    "home.option.nonstopOnly": "Endast direktflyg",
    "home.option.week1": "1 vecka",
    "home.option.nights10": "10 nätter",
    "home.option.weeks2": "2 veckor",
    "home.option.weeks3": "3 veckor",
    "home.option.nights7": "7 nätter",
    "home.option.nights14": "14 nätter",
    "home.loading.departureAirports": "Laddar avreseflygplatser...",
    "home.loading.destinations": "Laddar destinationer...",
    "home.loading.airports": "Laddar flygplatser...",
    "home.select.departureAirport": "Välj avreseflygplats",
    "home.select.destination": "Välj destination",
    "home.placeholders.hotelDestination": "Stad, region eller hotellnamn",
    "footer.news.placeholder": "E-postadress",
    "footer.bottom.rights": "Alla rättigheter förbehållna.",
    "home.age.childLabel": "Barn {n}, ålder",
    "home.age.infantLabel": "Spädbarn {n}, ålder",
    "home.age.underOne": "Under 1 år",
    "home.date.oneWay": "Enkel resa om du väljer nu",
    "home.status.selectDepartureDate": "Välj ett avresedatum.",
    "home.status.selectRoute": "Välj både avreseort och destination från förslagen.",
    "home.status.selectPackageRoute": "Välj avreseflygplats och destination.",
    "home.status.enterHotelDestination": "Ange en hotelldestination.",
    "home.status.searching": "Söker aktuell tillgänglighet och SKANDI-paket...",
    "home.status.noResults": "Inga resultat hittades. Prova ett annat datum eller en annan destination.",
    "home.status.offerSaved": "Erbjudandet har sparats. Fortsätter...",
    "home.status.searchFailed": "Sökningen misslyckades.",
    "home.status.foundOne": "1 resultat hittades.",
    "home.status.foundMany": "{count} resultat hittades.",
    "home.result.livePrice": "Aktuellt pris",
    "home.result.travelOffer": "Reseerbjudande",
    "home.result.summaryFallback": "Slutpris och tillgänglighet bekräftas före betalning.",
    "home.result.type": "Typ",
    "home.result.source": "Källa",
    "home.result.check": "Kontroll",
    "home.result.revalidated": "Kontrolleras igen före betalning",
    "home.result.select": "Välj",
    "home.result.travel": "Resa",
    "home.summary.adult": "vuxen",
    "home.summary.adults": "vuxna",
    "home.summary.child": "barn",
    "home.summary.children": "barn",
    "home.title.hotelsIn": "Hotell i {destination}",
    "home.title.holidayPackages": "Semesterpaket",
    "home.card.from": "Från",
    "home.card.offer": "Erbjudande",
    "home.card.destination": "Destination",
    "home.card.explore": "Utforska utvalda SKANDI-resor.",
    "home.card.limited": "Begränsad tillgänglighet. Slutpris bekräftas före betalning.",
    "home.card.lastMinute": "Sista minuten",
    "home.card.lastMinuteText": "Hitta resor med nära avresa.",
    "home.card.flightHotel": "Flyg + hotell",
    "home.card.flightHotelText": "Kombinera aktuella flyg med hotell.",
    "home.card.onlyFlights": "Endast flyg",
    "home.card.onlyFlightsText": "Sök aktuella flygerbjudanden.",
    "home.card.onlyHotels": "Endast hotell",
    "home.card.onlyHotelsText": "Utforska hotell och boendedetaljer.",
    "home.card.signatureCollection": "Signature Collection",
    "home.card.signatureCollectionText": "Utvalda SKANDI-paket.",
    "home.card.travelGuides": "Reseguider",
    "home.card.travelGuidesText": "Utforska destinationer före bokning.",
    "home.why.curated": "Utvalda resor",
    "home.why.curatedText": "SKANDI kombinerar aktuella resekomponenter med utvalda destinationer, hotell och lokala tjänster.",
    "home.why.secure": "Säker bokning",
    "home.why.secureText": "Pris och tillgänglighet kontrolleras igen före betalning.",
    "home.why.documents": "Dokument på ett ställe",
    "home.why.documentsText": "Resor, beställningar och resedokument förblir kopplade till Min profil.",
    "home.why.support": "Support hela vägen",
    "home.why.supportText": "Hjälp före, under och efter resan.",
    "home.trust.noSurprise": "Inga överraskningar",
    "home.trust.noSurpriseText": "Slutlig tillgänglighet bekräftas före betalning.",
    "home.trust.packageClarity": "Tydliga paket",
    "home.trust.packageClarityText": "Flyg, hotell och lokala tjänster visas tillsammans.",
    "home.trust.myProfile": "Min profil",
    "home.trust.myProfileText": "Resor och dokument förblir tillgängliga.",
    "home.trust.club": "SKANDI Club",
    "home.trust.clubText": "Poäng och medlemserbjudanden är sammankopplade.",
    "toast.newsletterThanks": "Tack för din prenumeration.",
    "toast.newsletterFailed": "Registreringen för nyhetsbrevet misslyckades."
  },
  "NO": {
    "nav.packages": "Pakkereiser",
    "nav.destinations": "Reisemål",
    "nav.club": "Signature Club",
    "nav.info": "Reiseinfo",
    "nav.search": "Søk",
    "nav.clubBtn": "SKANDI Club",
    "nav.menu": "MENY",
    "nav.signIn": "Logg inn",
    "settings.language": "Språk",
    "settings.currency": "Valuta",
    "settings.apply": "Lagre innstillinger",
    "welcome.title": "Velkommen til SKANDI",
    "welcome.copy": "Bekreft ønsket språk og valuta før du fortsetter.",
    "welcome.btn": "Fortsett til nettstedet",
    "home.hero.kicker": "SKANDI TRAVELS",
    "home.hero.title": "Oppdag din neste reise",
    "home.hero.copy": "Finn fly, feriereiser, hotell og pakker i SKANDI Collection",
    "home.tabs.flights": "Fly",
    "home.tabs.holidays": "Fly + hotell",
    "home.tabs.hotels": "Hotell",
    "home.tabs.signature": "SKANDI Collection",
    "home.fields.from": "Fra",
    "home.fields.to": "Til",
    "home.fields.travelDates": "Reisedatoer",
    "home.fields.adults": "Voksne",
    "home.fields.children": "Barn",
    "home.fields.infants": "Spedbarn",
    "home.fields.class": "Reiseklasse",
    "home.fields.stops": "Mellomlandinger",
    "home.fields.currency": "Valuta",
    "home.fields.departureAirport": "Avreiseflyplass",
    "home.fields.destination": "Reisemål",
    "home.fields.departureDate": "Avreisedato",
    "home.fields.lengthStay": "Reiselengde",
    "home.fields.rooms": "Rom",
    "home.fields.checkIn": "Innsjekking",
    "home.fields.checkOut": "Utsjekking",
    "home.fields.signatureDestination": "Signature-reisemål",
    "home.fields.length": "Lengde",
    "home.placeholders.airport": "By, flyplass, IATA eller ICAO",
    "home.age.adults": "12+ år",
    "home.age.children": "2–11 år",
    "home.age.infants": "Under 2 år",
    "home.search.flights": "Søk fly",
    "home.search.holidays": "Søk fly + hotell",
    "home.search.hotels": "Søk hotell",
    "home.search.signature": "Søk SKANDI Collection",
    "home.helpers.hotels": "Utvalgte hotell",
    "home.helpers.transfers": "Lokale transporter",
    "home.helpers.experiences": "SKANDI-opplevelser",
    "home.results.kicker": "Søkeresultater",
    "home.results.title": "Tilgjengelige reiser",
    "home.results.copy": "Resultatene vises her.",
    "home.results.edit": "Endre søk",
    "home.date.kicker": "Velg reisedatoer",
    "home.date.close": "Lukk datovelgeren",
    "home.date.previousMonth": "Forrige måned",
    "home.date.nextMonth": "Neste måned",
    "home.date.selectFrom": "Velg den første datoen.",
    "home.date.selectTo": "Velg den siste datoen.",
    "home.date.clear": "Tøm",
    "home.date.apply": "Bruk datoer",
    "home.sections.destinations.title": "Populære reisemål",
    "home.sections.destinations.copy": "Reisemålskort hentes fra SKANDIs reiseinnhold og kan vise aktuelle fra-priser.",
    "home.sections.offers.title": "Beste tilbud",
    "home.sections.offers.copy": "Kampanjer, Signature Collection og sesongtilbud styres fra SKANDIs innholdsposter.",
    "home.sections.hotels.title": "Hotell verdt å oppdage",
    "home.sections.hotels.copy": "Utvalgte SKANDI-hotell med prisanslag.",
    "home.sections.inspiration.title": "Reiseinspirasjon",
    "home.sections.inspiration.copy": "Historier, guider og ideer valgt av SKANDI. Kun publisert inspirasjon vises her.",
    "home.card.liveStay": "Anslått hotellpris",
    "home.card.sevenNights": "7 netters opphold",
    "home.card.checkLive": "Sjekk aktuell pris",
    "home.card.readMore": "Les mer",
    "home.sections.tripTypes.title": "Hva slags reise leter du etter?",
    "home.sections.tripTypes.copy": "Hurtigvalg for siste liten, familie, by, strand og Signature Collection.",
    "home.sections.why": "Hvorfor reise med SKANDI",
    "home.clubCta.title": "Bli med i SKANDI Club for tilbud og reiseinspirasjon",
    "home.clubCta.copy": "Få medlemstilbud, reisemålskort og påminnelser knyttet til reisene dine.",
    "home.clubCta.button": "Bli med i SKANDI Club",
    "footer.news.title": "Få SKANDI-tilbud og reiseinspirasjon",
    "footer.news.desc": "Motta reisemålsguider, oppdateringer om Signature Collection og medlemstilbud.",
    "footer.news.btn": "Registrer deg",
    "footer.col1.title": "Bestill & Reis",
    "footer.col1.l1": "Administrer bestillingen",
    "footer.col1.l2": "Bestill en reise",
    "footer.col1.l3": "Signature Collection",
    "footer.col1.l4": "Reisemål",
    "footer.col1.l5": "Hotell",
    "footer.col1.l6": "Fly",
    "footer.col1.l7": "Utflukter & Aktiviteter",
    "footer.col1.l8": "Leiebil",
    "footer.col1.l9": "Tilbud",
    "footer.col2.title": "Hjelp & Reiseinfo",
    "footer.col2.l1": "Før du reiser",
    "footer.col2.l2": "Pass & visum",
    "footer.col2.l3": "Bagasje",
    "footer.col2.l4": "Forsikring",
    "footer.col2.l5": "Hjelpesenter",
    "footer.col2.l6": "Kontakt oss",
    "footer.col2.l7": "Tilrettelagt assistanse",
    "footer.col3.title": "SKANDI Club",
    "footer.col3.l1": "Bli med i SKANDI Club",
    "footer.col3.l2": "Medlemsfordeler",
    "footer.col3.l3": "Min klubbstatus",
    "footer.col3.l4": "Reiselommebok & kuponger",
    "footer.col4.title": "Om",
    "footer.col4.l1": "Om SKANDI Travels",
    "footer.col4.l2": "Nyhetsrom",
    "footer.col4.l3": "Karriere",
    "footer.col4.l4": "Vårt nettverk",
    "footer.bottom.terms": "Betalingsmetoder, leverandørvilkår og pakkereisevilkår kan variere etter produkt.",
    "footer.bottom.l1": "Juridisk",
    "footer.bottom.l8": "Brukervilkår",
    "footer.bottom.l2": "Tilgjengelighet",
    "footer.bottom.l3": "Ansvarsfraskrivelse",
    "footer.bottom.l4": "Personvern",
    "footer.bottom.l5": "Informasjonskapsler",
    "footer.bottom.l6": "Bestillingsvilkår",
    "footer.bottom.l7": "Ansattinnlogging",
    "nav.myProfile": "Min profil",
    "nav.myTrips": "Mine reiser og bestillinger",
    "nav.clubRewards": "Klubbfordeler og status",
    "nav.travelWallet": "Reiselommebok og kuponger",
    "nav.helpClub": "Hjelp og klubbstøtte",
    "nav.helpCenter": "Hjelpesenter",
    "header.explore": "Utforsk SKANDI Travels",
    "header.member": "Medlem",
    "header.points": "poeng",
    "header.yourClub": "Din SKANDI Club",
    "header.joinClub": "Bli med i SKANDI Club",
    "header.hi": "Hei, {name}",
    "header.welcomeBack": "Velkommen tilbake",
    "header.signInMeta": "Logg inn for å se reiser, poeng og reisedokumenter.",
    "header.saveFavourites": "Lagre favorittene dine",
    "header.saveFavouritesCopy": "Logg inn for å lagre reisemål, tilbud og sider i profilen din.",
    "header.email": "E-postadresse",
    "header.password": "Passord",
    "header.logIn": "Logg inn",
    "header.logout": "Logg ut",
    "home.option.economy": "Økonomi",
    "home.option.premiumEconomy": "Premium Economy",
    "home.option.business": "Business",
    "home.option.first": "Første klasse",
    "home.option.anyStops": "Alle mellomlandinger",
    "home.option.nonstopOnly": "Kun direkte",
    "home.option.week1": "1 uke",
    "home.option.nights10": "10 netter",
    "home.option.weeks2": "2 uker",
    "home.option.weeks3": "3 uker",
    "home.option.nights7": "7 netter",
    "home.option.nights14": "14 netter",
    "home.loading.departureAirports": "Laster avreiseflyplasser...",
    "home.loading.destinations": "Laster reisemål...",
    "home.loading.airports": "Laster flyplasser...",
    "home.select.departureAirport": "Velg avreiseflyplass",
    "home.select.destination": "Velg reisemål",
    "home.placeholders.hotelDestination": "By, region eller hotellnavn",
    "footer.news.placeholder": "E-postadresse",
    "footer.bottom.rights": "Alle rettigheter forbeholdt.",
    "home.age.childLabel": "Barn {n}, alder",
    "home.age.infantLabel": "Spedbarn {n}, alder",
    "home.age.underOne": "Under 1 år",
    "home.date.oneWay": "Enveis hvis du velger nå",
    "home.status.selectDepartureDate": "Velg en avreisedato.",
    "home.status.selectRoute": "Velg både avreisested og reisemål fra forslagene.",
    "home.status.selectPackageRoute": "Velg avreiseflyplass og reisemål.",
    "home.status.enterHotelDestination": "Skriv inn et hotellreisemål.",
    "home.status.searching": "Søker i tilgjengelighet og SKANDI-pakker...",
    "home.status.noResults": "Ingen resultater funnet. Prøv en annen dato eller et annet reisemål.",
    "home.status.offerSaved": "Tilbudet er lagret. Fortsetter...",
    "home.status.searchFailed": "Søket mislyktes.",
    "home.status.foundOne": "Fant 1 resultat.",
    "home.status.foundMany": "Fant {count} resultater.",
    "home.result.livePrice": "Aktuell pris",
    "home.result.travelOffer": "Reisetilbud",
    "home.result.summaryFallback": "Sluttpris og tilgjengelighet bekreftes før betaling.",
    "home.result.type": "Type",
    "home.result.source": "Kilde",
    "home.result.check": "Kontroll",
    "home.result.revalidated": "Kontrolleres på nytt før betaling",
    "home.result.select": "Velg",
    "home.result.travel": "Reise",
    "home.summary.adult": "voksen",
    "home.summary.adults": "voksne",
    "home.summary.child": "barn",
    "home.summary.children": "barn",
    "home.title.hotelsIn": "Hotell i {destination}",
    "home.title.holidayPackages": "Feriepakker",
    "home.card.from": "Fra",
    "home.card.offer": "Tilbud",
    "home.card.destination": "Reisemål",
    "home.card.explore": "Utforsk utvalgte SKANDI-reiser.",
    "home.card.limited": "Begrenset tilgjengelighet. Sluttpris bekreftes før betaling.",
    "home.card.lastMinute": "Siste liten",
    "home.card.lastMinuteText": "Finn reiser med avreise snart.",
    "home.card.flightHotel": "Fly + hotell",
    "home.card.flightHotelText": "Kombiner aktuelle fly med hotell.",
    "home.card.onlyFlights": "Kun fly",
    "home.card.onlyFlightsText": "Søk i aktuelle flytilbud.",
    "home.card.onlyHotels": "Kun hotell",
    "home.card.onlyHotelsText": "Utforsk hotellopphold og detaljer.",
    "home.card.signatureCollection": "Signature Collection",
    "home.card.signatureCollectionText": "Utvalgte SKANDI-pakker.",
    "home.card.travelGuides": "Reiseguider",
    "home.card.travelGuidesText": "Utforsk reisemål før bestilling.",
    "home.why.curated": "Utvalgte reiser",
    "home.why.curatedText": "SKANDI kombinerer aktuelle reisekomponenter med utvalgte reisemål, hotell og lokale tjenester.",
    "home.why.secure": "Sikker bestilling",
    "home.why.secureText": "Pris og tilgjengelighet kontrolleres på nytt før betaling.",
    "home.why.documents": "Dokumenter på ett sted",
    "home.why.documentsText": "Reiser, bestillinger og reisedokumenter forblir koblet til Min profil.",
    "home.why.support": "Støtte hele veien",
    "home.why.supportText": "Hjelp før, under og etter reisen.",
    "home.trust.noSurprise": "Ingen overraskelser",
    "home.trust.noSurpriseText": "Endelig tilgjengelighet bekreftes før betaling.",
    "home.trust.packageClarity": "Tydelige pakker",
    "home.trust.packageClarityText": "Fly, hotell og lokale tjenester vises samlet.",
    "home.trust.myProfile": "Min profil",
    "home.trust.myProfileText": "Reiser og dokumenter forblir tilgjengelige.",
    "home.trust.club": "SKANDI Club",
    "home.trust.clubText": "Poeng og medlemstilbud er koblet sammen.",
    "toast.newsletterThanks": "Takk for at du registrerte deg.",
    "toast.newsletterFailed": "Registrering for nyhetsbrevet mislyktes."
  },
  "DA": {
    "nav.packages": "Pakkerejser",
    "nav.destinations": "Destinationer",
    "nav.club": "Signature Club",
    "nav.info": "Rejseinfo",
    "nav.search": "Søg",
    "nav.clubBtn": "SKANDI Club",
    "nav.menu": "MENU",
    "nav.signIn": "Log ind",
    "settings.language": "Sprog",
    "settings.currency": "Valuta",
    "settings.apply": "Gem indstillinger",
    "welcome.title": "Velkommen til SKANDI",
    "welcome.copy": "Bekræft dit foretrukne sprog og din valuta, før du fortsætter.",
    "welcome.btn": "Fortsæt til hjemmesiden",
    "home.hero.kicker": "SKANDI TRAVELS",
    "home.hero.title": "Oplev din næste rejse",
    "home.hero.copy": "Find fly, ferierejser, hoteller og pakker i SKANDI Collection",
    "home.tabs.flights": "Fly",
    "home.tabs.holidays": "Fly + hotel",
    "home.tabs.hotels": "Hoteller",
    "home.tabs.signature": "SKANDI Collection",
    "home.fields.from": "Fra",
    "home.fields.to": "Til",
    "home.fields.travelDates": "Rejsedatoer",
    "home.fields.adults": "Voksne",
    "home.fields.children": "Børn",
    "home.fields.infants": "Spædbørn",
    "home.fields.class": "Rejseklasse",
    "home.fields.stops": "Mellemlandinger",
    "home.fields.currency": "Valuta",
    "home.fields.departureAirport": "Afrejselufthavn",
    "home.fields.destination": "Destination",
    "home.fields.departureDate": "Afrejsedato",
    "home.fields.lengthStay": "Rejsens varighed",
    "home.fields.rooms": "Værelser",
    "home.fields.checkIn": "Check-in",
    "home.fields.checkOut": "Check-out",
    "home.fields.signatureDestination": "Signature-destination",
    "home.fields.length": "Varighed",
    "home.placeholders.airport": "By, lufthavn, IATA eller ICAO",
    "home.age.adults": "12+ år",
    "home.age.children": "2–11 år",
    "home.age.infants": "Under 2 år",
    "home.search.flights": "Søg fly",
    "home.search.holidays": "Søg fly + hotel",
    "home.search.hotels": "Søg hoteller",
    "home.search.signature": "Søg SKANDI Collection",
    "home.helpers.hotels": "Udvalgte hoteller",
    "home.helpers.transfers": "Lokale transporter",
    "home.helpers.experiences": "SKANDI-oplevelser",
    "home.results.kicker": "Søgeresultater",
    "home.results.title": "Tilgængelige rejser",
    "home.results.copy": "Resultaterne vises her.",
    "home.results.edit": "Ændre søgning",
    "home.date.kicker": "Vælg rejsedatoer",
    "home.date.close": "Luk datovælgeren",
    "home.date.previousMonth": "Forrige måned",
    "home.date.nextMonth": "Næste måned",
    "home.date.selectFrom": "Vælg den første dato.",
    "home.date.selectTo": "Vælg den sidste dato.",
    "home.date.clear": "Ryd",
    "home.date.apply": "Anvend datoer",
    "home.sections.destinations.title": "Populære destinationer",
    "home.sections.destinations.copy": "Destinationer hentes fra SKANDIs rejseindhold og kan vise aktuelle fra-priser.",
    "home.sections.offers.title": "Bedste tilbud",
    "home.sections.offers.copy": "Kampagner, Signature Collection og sæsonbetingede tilbud styres fra SKANDIs indholdsposter.",
    "home.sections.hotels.title": "Hoteller værd at opdage",
    "home.sections.hotels.copy": "Udvalgte SKANDI-hoteller med vejledende priser.",
    "home.sections.inspiration.title": "Rejseinspiration",
    "home.sections.inspiration.copy": "Historier, guider og idéer udvalgt af SKANDI. Kun publiceret inspiration vises her.",
    "home.card.liveStay": "Vejledende hotelpris",
    "home.card.sevenNights": "7 nætters ophold",
    "home.card.checkLive": "Tjek aktuel pris",
    "home.card.readMore": "Læs mere",
    "home.sections.tripTypes.title": "Hvilken type rejse leder du efter?",
    "home.sections.tripTypes.copy": "Hurtigvalg til afbudsrejser, familie, storby, strand og Signature Collection.",
    "home.sections.why": "Hvorfor rejse med SKANDI",
    "home.clubCta.title": "Bliv medlem af SKANDI Club og få tilbud og inspiration",
    "home.clubCta.copy": "Få medlemstilbud, rejsemålskort og påmindelser i forbindelse med dine rejser.",
    "home.clubCta.button": "Bliv medlem af SKANDI Club",
    "footer.news.title": "Få SKANDI-tilbud og rejseinspiration",
    "footer.news.desc": "Modtag destinationsguider, Signature Collection-opdateringer og medlemstilbud.",
    "footer.news.btn": "Tilmeld dig",
    "footer.col1.title": "Book & Rejs",
    "footer.col1.l1": "Administrer din booking",
    "footer.col1.l2": "Book en rejse",
    "footer.col1.l3": "Signature Collection",
    "footer.col1.l4": "Destinationer",
    "footer.col1.l5": "Hoteller",
    "footer.col1.l6": "Fly",
    "footer.col1.l7": "Udflugter & aktiviteter",
    "footer.col1.l8": "Billeje",
    "footer.col1.l9": "Tilbud",
    "footer.col2.title": "Hjælp & Rejseinfo",
    "footer.col2.l1": "Før du rejser",
    "footer.col2.l2": "Pas & visum",
    "footer.col2.l3": "Bagage",
    "footer.col2.l4": "Forsikring",
    "footer.col2.l5": "Hjælpecenter",
    "footer.col2.l6": "Kontakt os",
    "footer.col2.l7": "Særlig assistance",
    "footer.col3.title": "SKANDI Club",
    "footer.col3.l1": "Bliv medlem af SKANDI Club",
    "footer.col3.l2": "Medlemsfordele",
    "footer.col3.l3": "Min klubstatus",
    "footer.col3.l4": "Rejsepung & værdibeviser",
    "footer.col4.title": "Om",
    "footer.col4.l1": "Om SKANDI Travels",
    "footer.col4.l2": "Nyhedsrum",
    "footer.col4.l3": "Karriere",
    "footer.col4.l4": "Vores netværk",
    "footer.bottom.terms": "Betalingsmetoder, leverandørvilkår og pakkerejsevilkår kan variere efter produkt.",
    "footer.bottom.l1": "Juridisk",
    "footer.bottom.l8": "Brugsvilkår",
    "footer.bottom.l2": "Tilgængelighed",
    "footer.bottom.l3": "Ansvarsfraskrivelse",
    "footer.bottom.l4": "Persondatapolitik",
    "footer.bottom.l5": "Cookiepolitik",
    "footer.bottom.l6": "Bookingvilkår",
    "footer.bottom.l7": "Medarbejderlogin",
    "nav.myProfile": "Min profil",
    "nav.myTrips": "Mine rejser og bookinger",
    "nav.clubRewards": "Klubfordele og status",
    "nav.travelWallet": "Rejsepung og værdibeviser",
    "nav.helpClub": "Hjælp og klubsupport",
    "nav.helpCenter": "Hjælpecenter",
    "header.explore": "Udforsk SKANDI Travels",
    "header.member": "Medlem",
    "header.points": "point",
    "header.yourClub": "Din SKANDI Club",
    "header.joinClub": "Bliv medlem af SKANDI Club",
    "header.hi": "Hej, {name}",
    "header.welcomeBack": "Velkommen tilbage",
    "header.signInMeta": "Log ind for at se dine rejser, point og rejsedokumenter.",
    "header.saveFavourites": "Gem dine favoritter",
    "header.saveFavouritesCopy": "Log ind for at gemme destinationer, tilbud og sider på din profil.",
    "header.email": "E-mailadresse",
    "header.password": "Adgangskode",
    "header.logIn": "Log ind",
    "header.logout": "Log ud",
    "home.option.economy": "Economy",
    "home.option.premiumEconomy": "Premium Economy",
    "home.option.business": "Business",
    "home.option.first": "Første klasse",
    "home.option.anyStops": "Alle mellemlandinger",
    "home.option.nonstopOnly": "Kun direkte",
    "home.option.week1": "1 uge",
    "home.option.nights10": "10 nætter",
    "home.option.weeks2": "2 uger",
    "home.option.weeks3": "3 uger",
    "home.option.nights7": "7 nætter",
    "home.option.nights14": "14 nætter",
    "home.loading.departureAirports": "Indlæser afrejselufthavne...",
    "home.loading.destinations": "Indlæser destinationer...",
    "home.loading.airports": "Indlæser lufthavne...",
    "home.select.departureAirport": "Vælg afrejselufthavn",
    "home.select.destination": "Vælg destination",
    "home.placeholders.hotelDestination": "By, region eller hotelnavn",
    "footer.news.placeholder": "E-mailadresse",
    "footer.bottom.rights": "Alle rettigheder forbeholdes.",
    "home.age.childLabel": "Barn {n}, alder",
    "home.age.infantLabel": "Spædbarn {n}, alder",
    "home.age.underOne": "Under 1 år",
    "home.date.oneWay": "Enkeltrejse, hvis du vælger nu",
    "home.status.selectDepartureDate": "Vælg en afrejsedato.",
    "home.status.selectRoute": "Vælg både afrejsested og destination fra forslagene.",
    "home.status.selectPackageRoute": "Vælg afrejselufthavn og destination.",
    "home.status.enterHotelDestination": "Indtast en hoteldestination.",
    "home.status.searching": "Søger i aktuel tilgængelighed og SKANDI-pakker...",
    "home.status.noResults": "Ingen resultater fundet. Prøv en anden dato eller destination.",
    "home.status.offerSaved": "Tilbuddet er gemt. Fortsætter...",
    "home.status.searchFailed": "Søgningen mislykkedes.",
    "home.status.foundOne": "Fandt 1 resultat.",
    "home.status.foundMany": "Fandt {count} resultater.",
    "home.result.livePrice": "Aktuel pris",
    "home.result.travelOffer": "Rejsetilbud",
    "home.result.summaryFallback": "Endelig pris og tilgængelighed bekræftes før betaling.",
    "home.result.type": "Type",
    "home.result.source": "Kilde",
    "home.result.check": "Kontrol",
    "home.result.revalidated": "Kontrolleres igen før betaling",
    "home.result.select": "Vælg",
    "home.result.travel": "Rejse",
    "home.summary.adult": "voksen",
    "home.summary.adults": "voksne",
    "home.summary.child": "barn",
    "home.summary.children": "børn",
    "home.title.hotelsIn": "Hoteller i {destination}",
    "home.title.holidayPackages": "Feriepakker",
    "home.card.from": "Fra",
    "home.card.offer": "Tilbud",
    "home.card.destination": "Destination",
    "home.card.explore": "Udforsk udvalgte SKANDI-rejser.",
    "home.card.limited": "Begrænset tilgængelighed. Endelig pris bekræftes før betaling.",
    "home.card.lastMinute": "Afbudsrejser",
    "home.card.lastMinuteText": "Find rejser med snarlig afrejse.",
    "home.card.flightHotel": "Fly + hotel",
    "home.card.flightHotelText": "Kombinér aktuelle fly med hotel.",
    "home.card.onlyFlights": "Kun fly",
    "home.card.onlyFlightsText": "Søg i aktuelle flytilbud.",
    "home.card.onlyHotels": "Kun hoteller",
    "home.card.onlyHotelsText": "Udforsk hotelophold og detaljer.",
    "home.card.signatureCollection": "Signature Collection",
    "home.card.signatureCollectionText": "Udvalgte SKANDI-pakker.",
    "home.card.travelGuides": "Rejseguider",
    "home.card.travelGuidesText": "Udforsk destinationer før booking.",
    "home.why.curated": "Udvalgte rejser",
    "home.why.curatedText": "SKANDI kombinerer aktuelle rejsekomponenter med udvalgte destinationer, hoteller og lokale tjenester.",
    "home.why.secure": "Sikker booking",
    "home.why.secureText": "Pris og tilgængelighed kontrolleres igen før betaling.",
    "home.why.documents": "Dokumenter samlet ét sted",
    "home.why.documentsText": "Rejser, bestillinger og rejsedokumenter forbliver forbundet med Min profil.",
    "home.why.support": "Support hele vejen",
    "home.why.supportText": "Hjælp før, under og efter rejsen.",
    "home.trust.noSurprise": "Ingen overraskelser",
    "home.trust.noSurpriseText": "Endelig tilgængelighed bekræftes før betaling.",
    "home.trust.packageClarity": "Tydelige pakker",
    "home.trust.packageClarityText": "Fly, hotel og lokale tjenester vises samlet.",
    "home.trust.myProfile": "Min profil",
    "home.trust.myProfileText": "Rejser og dokumenter forbliver tilgængelige.",
    "home.trust.club": "SKANDI Club",
    "home.trust.clubText": "Point og medlemstilbud er forbundet.",
    "toast.newsletterThanks": "Tak for din tilmelding.",
    "toast.newsletterFailed": "Tilmelding til nyhedsbrevet mislykkedes."
  },
  "ES": {
    "nav.packages": "Paquetes de viaje",
    "nav.destinations": "Destinos",
    "nav.club": "Signature Club",
    "nav.info": "Información de viaje",
    "nav.search": "Buscar",
    "nav.clubBtn": "SKANDI Club",
    "nav.menu": "MENÚ",
    "nav.signIn": "Iniciar sesión",
    "settings.language": "Idioma",
    "settings.currency": "Moneda",
    "settings.apply": "Guardar configuración",
    "welcome.title": "Bienvenido a SKANDI",
    "welcome.copy": "Confirma tu idioma y moneda preferidos antes de continuar.",
    "welcome.btn": "Continuar al sitio web",
    "home.hero.kicker": "SKANDI TRAVELS",
    "home.hero.title": "Descubre tu próximo viaje",
    "home.hero.copy": "Busca vuelos, vacaciones, hoteles y paquetes en SKANDI Collection",
    "home.tabs.flights": "Vuelos",
    "home.tabs.holidays": "Vuelo + hotel",
    "home.tabs.hotels": "Hoteles",
    "home.tabs.signature": "SKANDI Collection",
    "home.fields.from": "Origen",
    "home.fields.to": "Destino",
    "home.fields.travelDates": "Fechas de viaje",
    "home.fields.adults": "Adultos",
    "home.fields.children": "Niños",
    "home.fields.infants": "Bebés",
    "home.fields.class": "Clase de viaje",
    "home.fields.stops": "Escalas",
    "home.fields.currency": "Moneda",
    "home.fields.departureAirport": "Aeropuerto de salida",
    "home.fields.destination": "Destino",
    "home.fields.departureDate": "Fecha de salida",
    "home.fields.lengthStay": "Duración de la estancia",
    "home.fields.rooms": "Habitaciones",
    "home.fields.checkIn": "Check-in",
    "home.fields.checkOut": "Check-out",
    "home.fields.signatureDestination": "Destino Signature",
    "home.fields.length": "Duración",
    "home.placeholders.airport": "Ciudad, aeropuerto, IATA o ICAO",
    "home.age.adults": "12+ años",
    "home.age.children": "2–11 años",
    "home.age.infants": "Menores de 2 años",
    "home.search.flights": "Buscar vuelos",
    "home.search.holidays": "Buscar vuelo + hotel",
    "home.search.hotels": "Buscar hoteles",
    "home.search.signature": "Buscar SKANDI Collection",
    "home.helpers.hotels": "Hoteles seleccionados",
    "home.helpers.transfers": "Traslados locales",
    "home.helpers.experiences": "Experiencias SKANDI",
    "home.results.kicker": "Resultados de búsqueda",
    "home.results.title": "Viajes disponibles",
    "home.results.copy": "Los resultados aparecerán aquí.",
    "home.results.edit": "Modificar búsqueda",
    "home.date.kicker": "Selecciona las fechas de viaje",
    "home.date.close": "Cerrar el selector de fechas",
    "home.date.previousMonth": "Mes anterior",
    "home.date.nextMonth": "Mes siguiente",
    "home.date.selectFrom": "Elige la primera fecha.",
    "home.date.selectTo": "Elige la última fecha.",
    "home.date.clear": "Limpiar",
    "home.date.apply": "Aplicar fechas",
    "home.sections.destinations.title": "Destinos populares",
    "home.sections.destinations.copy": "Las tarjetas de destino se obtienen del contenido de SKANDI y pueden mostrar precios mínimos actuales.",
    "home.sections.offers.title": "Las mejores ofertas",
    "home.sections.offers.copy": "Las promociones, la Signature Collection y las ofertas de temporada se gestionan desde el panel de contenido de SKANDI.",
    "home.sections.hotels.title": "Hoteles que merece la pena descubrir",
    "home.sections.hotels.copy": "Hoteles SKANDI seleccionados con precios orientativos.",
    "home.sections.inspiration.title": "Inspiración para viajar",
    "home.sections.inspiration.copy": "Historias, guías e ideas seleccionadas por SKANDI. Aquí solo aparece inspiración publicada.",
    "home.card.liveStay": "Precio estimado del hotel",
    "home.card.sevenNights": "Estancia de 7 noches",
    "home.card.checkLive": "Consultar precio actual",
    "home.card.readMore": "Leer más",
    "home.sections.tripTypes.title": "¿Qué tipo de viaje buscas?",
    "home.sections.tripTypes.copy": "Accesos rápidos para ofertas de última hora, viajes familiares, urbanos, de playa y Signature Collection.",
    "home.sections.why": "Por qué viajar con SKANDI",
    "home.clubCta.title": "Únete a SKANDI Club para recibir ofertas e inspiración",
    "home.clubCta.copy": "Recibe ofertas para miembros, consejos de destinos y recordatorios vinculados a tus viajes.",
    "home.clubCta.button": "Únete a SKANDI Club",
    "footer.news.title": "Recibe ofertas de SKANDI e inspiración para viajar",
    "footer.news.desc": "Recibe guías de destinos, actualizaciones de Signature Collection y ofertas para miembros.",
    "footer.news.btn": "Registrarse",
    "footer.col1.title": "Reserva y viaja",
    "footer.col1.l1": "Gestionar mi reserva",
    "footer.col1.l2": "Reservar un viaje",
    "footer.col1.l3": "Signature Collection",
    "footer.col1.l4": "Destinos",
    "footer.col1.l5": "Hoteles",
    "footer.col1.l6": "Vuelos",
    "footer.col1.l7": "Excursiones y actividades",
    "footer.col1.l8": "Alquiler de coches",
    "footer.col1.l9": "Ofertas",
    "footer.col2.title": "Ayuda e información de viaje",
    "footer.col2.l1": "Antes de viajar",
    "footer.col2.l2": "Pasaporte y visados",
    "footer.col2.l3": "Equipaje",
    "footer.col2.l4": "Seguros",
    "footer.col2.l5": "Centro de ayuda",
    "footer.col2.l6": "Contacto",
    "footer.col2.l7": "Asistencia especial",
    "footer.col3.title": "SKANDI Club",
    "footer.col3.l1": "Únete a SKANDI Club",
    "footer.col3.l2": "Beneficios de membresía",
    "footer.col3.l3": "Mi estado del club",
    "footer.col3.l4": "Monedero de viaje y cupones",
    "footer.col4.title": "Acerca de",
    "footer.col4.l1": "Acerca de SKANDI Travels",
    "footer.col4.l2": "Sala de prensa",
    "footer.col4.l3": "Empleo",
    "footer.col4.l4": "Nuestra red",
    "footer.bottom.terms": "Los métodos de pago, las condiciones del proveedor y los términos de los paquetes de viaje pueden variar según el producto.",
    "footer.bottom.l1": "Información legal",
    "footer.bottom.l8": "Términos de uso",
    "footer.bottom.l2": "Accesibilidad",
    "footer.bottom.l3": "Aviso legal",
    "footer.bottom.l4": "Política de privacidad",
    "footer.bottom.l5": "Política de cookies",
    "footer.bottom.l6": "Condiciones de reserva",
    "footer.bottom.l7": "Acceso para empleados",
    "nav.myProfile": "Mi perfil",
    "nav.myTrips": "Mis viajes y reservas",
    "nav.clubRewards": "Ventajas y estado del club",
    "nav.travelWallet": "Monedero de viaje y cupones",
    "nav.helpClub": "Ayuda y soporte del club",
    "nav.helpCenter": "Centro de ayuda",
    "header.explore": "Explora SKANDI Travels",
    "header.member": "Miembro",
    "header.points": "puntos",
    "header.yourClub": "Tu SKANDI Club",
    "header.joinClub": "Únete a SKANDI Club",
    "header.hi": "Hola, {name}",
    "header.welcomeBack": "Bienvenido de nuevo",
    "header.signInMeta": "Inicia sesión para acceder a tus viajes, puntos y documentos de viaje.",
    "header.saveFavourites": "Guarda tus favoritos",
    "header.saveFavouritesCopy": "Inicia sesión para guardar destinos, ofertas y páginas en tu perfil.",
    "header.email": "Correo electrónico",
    "header.password": "Contraseña",
    "header.logIn": "Iniciar sesión",
    "header.logout": "Cerrar sesión",
    "home.option.economy": "Económica",
    "home.option.premiumEconomy": "Económica premium",
    "home.option.business": "Business",
    "home.option.first": "Primera clase",
    "home.option.anyStops": "Cualquier número de escalas",
    "home.option.nonstopOnly": "Solo vuelos directos",
    "home.option.week1": "1 semana",
    "home.option.nights10": "10 noches",
    "home.option.weeks2": "2 semanas",
    "home.option.weeks3": "3 semanas",
    "home.option.nights7": "7 noches",
    "home.option.nights14": "14 noches",
    "home.loading.departureAirports": "Cargando aeropuertos de salida...",
    "home.loading.destinations": "Cargando destinos...",
    "home.loading.airports": "Cargando aeropuertos...",
    "home.select.departureAirport": "Selecciona el aeropuerto de salida",
    "home.select.destination": "Selecciona el destino",
    "home.placeholders.hotelDestination": "Ciudad, región o nombre del hotel",
    "footer.news.placeholder": "Correo electrónico",
    "footer.bottom.rights": "Todos los derechos reservados.",
    "home.age.childLabel": "Edad del niño {n}",
    "home.age.infantLabel": "Edad del bebé {n}",
    "home.age.underOne": "Menor de 1 año",
    "home.date.oneWay": "Solo ida si seleccionas ahora",
    "home.status.selectDepartureDate": "Selecciona una fecha de salida.",
    "home.status.selectRoute": "Selecciona el origen y el destino de las sugerencias.",
    "home.status.selectPackageRoute": "Selecciona el aeropuerto de salida y el destino.",
    "home.status.enterHotelDestination": "Introduce un destino para el hotel.",
    "home.status.searching": "Buscando disponibilidad en vivo y paquetes SKANDI...",
    "home.status.noResults": "No se encontraron resultados. Prueba otra fecha o destino.",
    "home.status.offerSaved": "Oferta guardada. Continuando...",
    "home.status.searchFailed": "La búsqueda ha fallado.",
    "home.status.foundOne": "Se encontró 1 resultado.",
    "home.status.foundMany": "Se encontraron {count} resultados.",
    "home.result.livePrice": "Precio en vivo",
    "home.result.travelOffer": "Oferta de viaje",
    "home.result.summaryFallback": "El precio final y la disponibilidad se confirman antes del pago.",
    "home.result.type": "Tipo",
    "home.result.source": "Fuente",
    "home.result.check": "Comprobación",
    "home.result.revalidated": "Se vuelve a validar antes del pago",
    "home.result.select": "Seleccionar",
    "home.result.travel": "Viaje",
    "home.summary.adult": "adulto",
    "home.summary.adults": "adultos",
    "home.summary.child": "niño",
    "home.summary.children": "niños",
    "home.title.hotelsIn": "Hoteles en {destination}",
    "home.title.holidayPackages": "Paquetes vacacionales",
    "home.card.from": "Desde",
    "home.card.offer": "Oferta",
    "home.card.destination": "Destino",
    "home.card.explore": "Explora opciones de viaje seleccionadas por SKANDI.",
    "home.card.limited": "Disponibilidad limitada. El precio final se confirma antes del pago.",
    "home.card.lastMinute": "Última hora",
    "home.card.lastMinuteText": "Encuentra viajes con salida próxima.",
    "home.card.flightHotel": "Vuelo + hotel",
    "home.card.flightHotelText": "Combina vuelos en vivo con hoteles.",
    "home.card.onlyFlights": "Solo vuelos",
    "home.card.onlyFlightsText": "Busca ofertas de vuelos en vivo.",
    "home.card.onlyHotels": "Solo hoteles",
    "home.card.onlyHotelsText": "Explora estancias y detalles de hoteles.",
    "home.card.signatureCollection": "Signature Collection",
    "home.card.signatureCollectionText": "Paquetes SKANDI seleccionados.",
    "home.card.travelGuides": "Guías de viaje",
    "home.card.travelGuidesText": "Explora destinos antes de reservar.",
    "home.why.curated": "Viajes seleccionados",
    "home.why.curatedText": "SKANDI combina componentes de viaje en vivo con destinos, hoteles y servicios locales seleccionados.",
    "home.why.secure": "Reserva segura",
    "home.why.secureText": "El precio y la disponibilidad se vuelven a validar antes del pago.",
    "home.why.documents": "Documentos en un solo lugar",
    "home.why.documentsText": "Los viajes, pedidos y documentos permanecen conectados a Mi perfil.",
    "home.why.support": "Asistencia durante todo el viaje",
    "home.why.supportText": "Ayuda antes, durante y después del viaje.",
    "home.trust.noSurprise": "Sin sorpresas",
    "home.trust.noSurpriseText": "La disponibilidad final se confirma antes del pago.",
    "home.trust.packageClarity": "Paquetes claros",
    "home.trust.packageClarityText": "El vuelo, el hotel y los servicios locales se muestran juntos.",
    "home.trust.myProfile": "Mi perfil",
    "home.trust.myProfileText": "Los viajes y documentos siguen disponibles.",
    "home.trust.club": "SKANDI Club",
    "home.trust.clubText": "Los puntos y las ofertas para miembros están conectados.",
    "toast.newsletterThanks": "Gracias por suscribirte.",
    "toast.newsletterFailed": "No se pudo completar la suscripción al boletín."
  },
  "FI": {
    "nav.packages": "Pakettimatkat",
    "nav.destinations": "Kohteet",
    "nav.club": "Signature Club",
    "nav.info": "Matkatiedot",
    "nav.search": "Hae",
    "nav.clubBtn": "SKANDI Club",
    "nav.menu": "VALIKKO",
    "nav.signIn": "Kirjaudu sisään",
    "settings.language": "Kieli",
    "settings.currency": "Valuutta",
    "settings.apply": "Tallenna asetukset",
    "welcome.title": "Tervetuloa SKANDIin",
    "welcome.copy": "Vahvista haluamasi kieli ja valuutta ennen jatkamista.",
    "welcome.btn": "Jatka sivustolle",
    "home.hero.kicker": "SKANDI TRAVELS",
    "home.hero.title": "Löydä seuraava matkasi",
    "home.hero.copy": "Etsi lentoja, lomamatkoja, hotelleja ja SKANDI Collection -paketteja",
    "home.tabs.flights": "Lennot",
    "home.tabs.holidays": "Lento + hotelli",
    "home.tabs.hotels": "Hotellit",
    "home.tabs.signature": "SKANDI Collection",
    "home.fields.from": "Mistä",
    "home.fields.to": "Minne",
    "home.fields.travelDates": "Matkapäivät",
    "home.fields.adults": "Aikuiset",
    "home.fields.children": "Lapset",
    "home.fields.infants": "Vauvat",
    "home.fields.class": "Matkustusluokka",
    "home.fields.stops": "Välilaskut",
    "home.fields.currency": "Valuutta",
    "home.fields.departureAirport": "Lähtölentoasema",
    "home.fields.destination": "Kohde",
    "home.fields.departureDate": "Lähtöpäivä",
    "home.fields.lengthStay": "Matkan pituus",
    "home.fields.rooms": "Huoneet",
    "home.fields.checkIn": "Sisäänkirjautuminen",
    "home.fields.checkOut": "Uloskirjautuminen",
    "home.fields.signatureDestination": "Signature-kohde",
    "home.fields.length": "Kesto",
    "home.placeholders.airport": "Kaupunki, lentoasema, IATA tai ICAO",
    "home.age.adults": "12+ vuotta",
    "home.age.children": "2–11 vuotta",
    "home.age.infants": "Alle 2 vuotta",
    "home.search.flights": "Hae lentoja",
    "home.search.holidays": "Hae lento + hotelli",
    "home.search.hotels": "Hae hotelleja",
    "home.search.signature": "Hae SKANDI Collectionista",
    "home.helpers.hotels": "Valikoidut hotellit",
    "home.helpers.transfers": "Paikalliset kuljetukset",
    "home.helpers.experiences": "SKANDI-elämykset",
    "home.results.kicker": "Hakutulokset",
    "home.results.title": "Saatavilla olevat matkat",
    "home.results.copy": "Tulokset näkyvät tässä.",
    "home.results.edit": "Muokkaa hakua",
    "home.date.kicker": "Valitse matkapäivät",
    "home.date.close": "Sulje päivämäärävalitsin",
    "home.date.previousMonth": "Edellinen kuukausi",
    "home.date.nextMonth": "Seuraava kuukausi",
    "home.date.selectFrom": "Valitse ensimmäinen päivä.",
    "home.date.selectTo": "Valitse viimeinen päivä.",
    "home.date.clear": "Tyhjennä",
    "home.date.apply": "Käytä päivämääriä",
    "home.sections.destinations.title": "Suositut kohteet",
    "home.sections.destinations.copy": "Kohdekortit ladataan SKANDIn matkasisällöstä ja voivat näyttää ajantasaiset alkaen-hinnat.",
    "home.sections.offers.title": "Parhaat tarjoukset",
    "home.sections.offers.copy": "Kampanjat, Signature Collection ja kausitarjoukset hallitaan SKANDIn sisältötiedoista.",
    "home.sections.hotels.title": "Tutustumisen arvoisia hotelleja",
    "home.sections.hotels.copy": "SKANDIn valitsemat hotellit ja suuntaa antavat hinnat.",
    "home.sections.inspiration.title": "Matkainspiraatiota",
    "home.sections.inspiration.copy": "SKANDIn valitsemia tarinoita, oppaita ja ideoita. Vain julkaistu inspiraatio näkyy täällä.",
    "home.card.liveStay": "Arvioitu hotellihinta",
    "home.card.sevenNights": "7 yön majoitus",
    "home.card.checkLive": "Tarkista ajantasainen hinta",
    "home.card.readMore": "Lue lisää",
    "home.sections.tripTypes.title": "Millaista matkaa etsit?",
    "home.sections.tripTypes.copy": "Nopeat valinnat äkkilähdöille, perhematkoille, kaupunkilomille, rantalomille ja Signature Collectioniin.",
    "home.sections.why": "Miksi matkustaa SKANDIn kanssa",
    "home.clubCta.title": "Liity SKANDI Clubiin ja saat tarjouksia sekä matkainspiraatiota",
    "home.clubCta.copy": "Saat jäsentarjouksia, kohdevinkkejä ja matkoihisi liittyviä muistutuksia.",
    "home.clubCta.button": "Liity SKANDI Clubiin",
    "footer.news.title": "Saat SKANDI-tarjouksia ja matkainspiraatiota",
    "footer.news.desc": "Tilaa kohdeoppaita, Signature Collection -uutisia ja jäsentarjouksia.",
    "footer.news.btn": "Tilaa",
    "footer.col1.title": "Varaa & matkusta",
    "footer.col1.l1": "Hallitse varaustasi",
    "footer.col1.l2": "Varaa matka",
    "footer.col1.l3": "Signature Collection",
    "footer.col1.l4": "Kohteet",
    "footer.col1.l5": "Hotellit",
    "footer.col1.l6": "Lennot",
    "footer.col1.l7": "Retket & aktiviteetit",
    "footer.col1.l8": "Autonvuokraus",
    "footer.col1.l9": "Tarjoukset",
    "footer.col2.title": "Apua & matkatiedot",
    "footer.col2.l1": "Ennen matkaa",
    "footer.col2.l2": "Passi & viisumi",
    "footer.col2.l3": "Matkatavarat",
    "footer.col2.l4": "Vakuutus",
    "footer.col2.l5": "Ohjekeskus",
    "footer.col2.l6": "Ota yhteyttä",
    "footer.col2.l7": "Erityisapu",
    "footer.col3.title": "SKANDI Club",
    "footer.col3.l1": "Liity SKANDI Clubiin",
    "footer.col3.l2": "Jäsenedut",
    "footer.col3.l3": "Klubitilani",
    "footer.col3.l4": "Matkalompakko & lahjakortit",
    "footer.col4.title": "Tietoa",
    "footer.col4.l1": "Tietoa SKANDI Travelsista",
    "footer.col4.l2": "Uutishuone",
    "footer.col4.l3": "Urat",
    "footer.col4.l4": "Verkostomme",
    "footer.bottom.terms": "Maksutavat, toimittajien ehdot ja pakettimatkaehdot voivat vaihdella tuotteittain.",
    "footer.bottom.l1": "Oikeudelliset tiedot",
    "footer.bottom.l8": "Käyttöehdot",
    "footer.bottom.l2": "Saavutettavuus",
    "footer.bottom.l3": "Verkkosivuston vastuuvapauslauseke",
    "footer.bottom.l4": "Tietosuojakäytäntö",
    "footer.bottom.l5": "Evästekäytäntö",
    "footer.bottom.l6": "Varausehdot",
    "footer.bottom.l7": "Henkilökunnan kirjautuminen",
    "nav.myProfile": "Oma profiili",
    "nav.myTrips": "Matkani ja varaukseni",
    "nav.clubRewards": "Klubiedut ja taso",
    "nav.travelWallet": "Matkalompakko ja kupongit",
    "nav.helpClub": "Ohje ja klubituki",
    "nav.helpCenter": "Ohjekeskus",
    "header.explore": "Tutustu SKANDI Travelsiin",
    "header.member": "Jäsen",
    "header.points": "pistettä",
    "header.yourClub": "SKANDI Clubisi",
    "header.joinClub": "Liity SKANDI Clubiin",
    "header.hi": "Hei, {name}",
    "header.welcomeBack": "Tervetuloa takaisin",
    "header.signInMeta": "Kirjaudu sisään nähdäksesi matkasi, pisteesi ja matkustusasiakirjasi.",
    "header.saveFavourites": "Tallenna suosikkisi",
    "header.saveFavouritesCopy": "Kirjaudu sisään tallentaaksesi kohteet, tarjoukset ja sivut profiiliisi.",
    "header.email": "Sähköpostiosoite",
    "header.password": "Salasana",
    "header.logIn": "Kirjaudu sisään",
    "header.logout": "Kirjaudu ulos",
    "home.option.economy": "Economy",
    "home.option.premiumEconomy": "Premium Economy",
    "home.option.business": "Business",
    "home.option.first": "First",
    "home.option.anyStops": "Kaikki välilaskut",
    "home.option.nonstopOnly": "Vain suorat lennot",
    "home.option.week1": "1 viikko",
    "home.option.nights10": "10 yötä",
    "home.option.weeks2": "2 viikkoa",
    "home.option.weeks3": "3 viikkoa",
    "home.option.nights7": "7 yötä",
    "home.option.nights14": "14 yötä",
    "home.loading.departureAirports": "Ladataan lähtölentoasemia...",
    "home.loading.destinations": "Ladataan kohteita...",
    "home.loading.airports": "Ladataan lentoasemia...",
    "home.select.departureAirport": "Valitse lähtölentoasema",
    "home.select.destination": "Valitse kohde",
    "home.placeholders.hotelDestination": "Kaupunki, alue tai hotellin nimi",
    "footer.news.placeholder": "Sähköpostiosoite",
    "footer.bottom.rights": "Kaikki oikeudet pidätetään.",
    "home.age.childLabel": "Lapsen {n} ikä",
    "home.age.infantLabel": "Vauvan {n} ikä",
    "home.age.underOne": "Alle 1-vuotias",
    "home.date.oneWay": "Yhdensuuntainen, jos valitset nyt",
    "home.status.selectDepartureDate": "Valitse lähtöpäivä.",
    "home.status.selectRoute": "Valitse lähtöpaikka ja kohde ehdotuksista.",
    "home.status.selectPackageRoute": "Valitse lähtölentoasema ja kohde.",
    "home.status.enterHotelDestination": "Anna hotellin kohde.",
    "home.status.searching": "Haetaan ajantasaista saatavuutta ja SKANDI-paketteja...",
    "home.status.noResults": "Tuloksia ei löytynyt. Kokeile toista päivää tai kohdetta.",
    "home.status.offerSaved": "Tarjous tallennettu. Jatketaan...",
    "home.status.searchFailed": "Haku epäonnistui.",
    "home.status.foundOne": "Löytyi 1 tulos.",
    "home.status.foundMany": "Löytyi {count} tulosta.",
    "home.result.livePrice": "Ajantasainen hinta",
    "home.result.travelOffer": "Matkatarjous",
    "home.result.summaryFallback": "Lopullinen hinta ja saatavuus vahvistetaan ennen maksua.",
    "home.result.type": "Tyyppi",
    "home.result.source": "Lähde",
    "home.result.check": "Tarkistus",
    "home.result.revalidated": "Tarkistetaan uudelleen ennen maksua",
    "home.result.select": "Valitse",
    "home.result.travel": "Matka",
    "home.summary.adult": "aikuinen",
    "home.summary.adults": "aikuista",
    "home.summary.child": "lapsi",
    "home.summary.children": "lasta",
    "home.title.hotelsIn": "Hotellit kohteessa {destination}",
    "home.title.holidayPackages": "Lomapakettimatkat",
    "home.card.from": "Alkaen",
    "home.card.offer": "Tarjous",
    "home.card.destination": "Kohde",
    "home.card.explore": "Tutustu SKANDIn valikoituihin matkavaihtoehtoihin.",
    "home.card.limited": "Rajoitettu saatavuus. Lopullinen hinta vahvistetaan ennen maksua.",
    "home.card.lastMinute": "Äkkilähtö",
    "home.card.lastMinuteText": "Löydä pian lähteviä matkoja.",
    "home.card.flightHotel": "Lento + hotelli",
    "home.card.flightHotelText": "Yhdistä ajantasaiset lennot hotelliin.",
    "home.card.onlyFlights": "Vain lennot",
    "home.card.onlyFlightsText": "Hae ajantasaisia lentotarjouksia.",
    "home.card.onlyHotels": "Vain hotellit",
    "home.card.onlyHotelsText": "Tutustu hotellimajoituksiin ja tietoihin.",
    "home.card.signatureCollection": "Signature Collection",
    "home.card.signatureCollectionText": "Valikoidut SKANDI-paketit.",
    "home.card.travelGuides": "Matkaoppaat",
    "home.card.travelGuidesText": "Tutustu kohteisiin ennen varaamista.",
    "home.why.curated": "Valikoidut matkat",
    "home.why.curatedText": "SKANDI yhdistää ajantasaiset matkakomponentit valittuihin kohteisiin, hotelleihin ja paikallisiin palveluihin.",
    "home.why.secure": "Turvallinen varaus",
    "home.why.secureText": "Hinta ja saatavuus tarkistetaan uudelleen ennen maksua.",
    "home.why.documents": "Asiakirjat yhdessä paikassa",
    "home.why.documentsText": "Matkat, tilaukset ja matkustusasiakirjat pysyvät yhteydessä Oma profiili -sivuun.",
    "home.why.support": "Tukea koko matkan ajan",
    "home.why.supportText": "Apua ennen matkaa, matkan aikana ja sen jälkeen.",
    "home.trust.noSurprise": "Ei yllätyksiä",
    "home.trust.noSurpriseText": "Lopullinen saatavuus vahvistetaan ennen maksua.",
    "home.trust.packageClarity": "Selkeät paketit",
    "home.trust.packageClarityText": "Lento, hotelli ja paikalliset palvelut näytetään yhdessä.",
    "home.trust.myProfile": "Oma profiili",
    "home.trust.myProfileText": "Matkat ja asiakirjat pysyvät saatavilla.",
    "home.trust.club": "SKANDI Club",
    "home.trust.clubText": "Pisteet ja jäsentarjoukset ovat yhteydessä toisiinsa.",
    "toast.newsletterThanks": "Kiitos tilauksestasi.",
    "toast.newsletterFailed": "Uutiskirjeen tilaus epäonnistui."
  },
  "FR-FR": {
    "nav.packages": "Voyages organisés",
    "nav.destinations": "Destinations",
    "nav.club": "Signature Club",
    "nav.info": "Infos voyage",
    "nav.search": "Rechercher",
    "nav.clubBtn": "SKANDI Club",
    "nav.menu": "MENU",
    "nav.signIn": "Se connecter",
    "settings.language": "Langue",
    "settings.currency": "Devise",
    "settings.apply": "Enregistrer les paramètres",
    "welcome.title": "Bienvenue chez SKANDI",
    "welcome.copy": "Veuillez confirmer votre langue et votre devise préférées avant de continuer.",
    "welcome.btn": "Accéder au site web",
    "home.hero.kicker": "SKANDI TRAVELS",
    "home.hero.title": "Découvrez votre prochain voyage",
    "home.hero.copy": "Recherchez des vols, séjours, hôtels et formules de la SKANDI Collection",
    "home.tabs.flights": "Vols",
    "home.tabs.holidays": "Vol + hôtel",
    "home.tabs.hotels": "Hôtels",
    "home.tabs.signature": "SKANDI Collection",
    "home.fields.from": "De",
    "home.fields.to": "À",
    "home.fields.travelDates": "Dates de voyage",
    "home.fields.adults": "Adultes",
    "home.fields.children": "Enfants",
    "home.fields.infants": "Bébés",
    "home.fields.class": "Classe de voyage",
    "home.fields.stops": "Escales",
    "home.fields.currency": "Devise",
    "home.fields.departureAirport": "Aéroport de départ",
    "home.fields.destination": "Destination",
    "home.fields.departureDate": "Date de départ",
    "home.fields.lengthStay": "Durée du séjour",
    "home.fields.rooms": "Chambres",
    "home.fields.checkIn": "Arrivée",
    "home.fields.checkOut": "Départ",
    "home.fields.signatureDestination": "Destination Signature",
    "home.fields.length": "Durée",
    "home.placeholders.airport": "Ville, aéroport, code IATA ou ICAO",
    "home.age.adults": "12+ ans",
    "home.age.children": "2–11 ans",
    "home.age.infants": "Moins de 2 ans",
    "home.search.flights": "Rechercher des vols",
    "home.search.holidays": "Rechercher vol + hôtel",
    "home.search.hotels": "Rechercher des hôtels",
    "home.search.signature": "Rechercher dans SKANDI Collection",
    "home.helpers.hotels": "Hôtels sélectionnés",
    "home.helpers.transfers": "Transferts locaux",
    "home.helpers.experiences": "Expériences SKANDI",
    "home.results.kicker": "Résultats de recherche",
    "home.results.title": "Voyages disponibles",
    "home.results.copy": "Les résultats s'afficheront ici.",
    "home.results.edit": "Modifier la recherche",
    "home.date.kicker": "Sélectionnez les dates de voyage",
    "home.date.close": "Fermer le calendrier",
    "home.date.previousMonth": "Mois précédent",
    "home.date.nextMonth": "Mois suivant",
    "home.date.selectFrom": "Choisissez la première date.",
    "home.date.selectTo": "Choisissez la dernière date.",
    "home.date.clear": "Effacer",
    "home.date.apply": "Valider les dates",
    "home.sections.destinations.title": "Destinations populaires",
    "home.sections.destinations.copy": "Les fiches de destination proviennent du contenu éditorial SKANDI et peuvent indiquer des tarifs à partir de.",
    "home.sections.offers.title": "Meilleures offres",
    "home.sections.offers.copy": "Les promotions, la Signature Collection et les offres saisonnières sont gérées depuis le gestionnaire de contenu SKANDI.",
    "home.sections.hotels.title": "Des hôtels à découvrir",
    "home.sections.hotels.copy": "Une sélection d’hôtels SKANDI avec des prix indicatifs.",
    "home.sections.inspiration.title": "Inspiration voyage",
    "home.sections.inspiration.copy": "Histoires, guides et idées sélectionnés par SKANDI. Seuls les contenus publiés apparaissent ici.",
    "home.card.liveStay": "Prix indicatif de l’hôtel",
    "home.card.sevenNights": "Séjour de 7 nuits",
    "home.card.checkLive": "Voir le prix actuel",
    "home.card.readMore": "En savoir plus",
    "home.sections.hotels.title": "Des hôtels à découvrir",
    "home.sections.hotels.copy": "Une sélection d’hôtels SKANDI avec des prix indicatifs.",
    "home.sections.inspiration.title": "Inspiration voyage",
    "home.sections.inspiration.copy": "Histoires, guides et idées sélectionnés par SKANDI. Seuls les contenus publiés apparaissent ici.",
    "home.card.liveStay": "Prix indicatif de l’hôtel",
    "home.card.sevenNights": "Séjour de 7 nuits",
    "home.card.checkLive": "Voir le prix actuel",
    "home.card.readMore": "En savoir plus",
    "home.sections.tripTypes.title": "Quel type de voyage recherchez-vous ?",
    "home.sections.tripTypes.copy": "Accès rapides pour les offres de dernière minute, les vacances en famille, les séjours urbains, balnéaires et la Signature Collection.",
    "home.sections.why": "Pourquoi voyager avec SKANDI",
    "home.clubCta.title": "Rejoignez le SKANDI Club pour faire le plein d'offres et d'inspiration",
    "home.clubCta.copy": "Profitez d'offres privilèges, de conseils personnalisés et d'alertes concernant vos prochains voyages.",
    "home.clubCta.button": "Rejoindre le SKANDI Club",
    "footer.news.title": "Recevez les offres SKANDI et de l'inspiration pour voyager",
    "footer.news.desc": "Recevez des guides de voyage, les actualités de la Signature Collection et des offres membres.",
    "footer.news.btn": "S'inscrire",
    "footer.col1.title": "Réserver & Voyager",
    "footer.col1.l1": "Gérer ma réservation",
    "footer.col1.l2": "Réserver un voyage",
    "footer.col1.l3": "Signature Collection",
    "footer.col1.l4": "Destinations",
    "footer.col1.l5": "Hôtels",
    "footer.col1.l6": "Vols",
    "footer.col1.l7": "Excursions & Activités",
    "footer.col1.l8": "Location de voitures",
    "footer.col1.l9": "Offres",
    "footer.col2.title": "Aide & Infos voyage",
    "footer.col2.l1": "Avant de partir",
    "footer.col2.l2": "Passeport & visas",
    "footer.col2.l3": "Bagages",
    "footer.col2.l4": "Assurances",
    "footer.col2.l5": "Centre d'aide",
    "footer.col2.l6": "Nous contacter",
    "footer.col2.l7": "Assistance spéciale",
    "footer.col3.title": "SKANDI Club",
    "footer.col3.l1": "Rejoindre le SKANDI Club",
    "footer.col3.l2": "Avantages membres",
    "footer.col3.l3": "Mon statut club",
    "footer.col3.l4": "Portefeuille de voyage & bons",
    "footer.col4.title": "À propos",
    "footer.col4.l1": "À propos de SKANDI Travels",
    "footer.col4.l2": "Espace presse",
    "footer.col4.l3": "Carrières",
    "footer.col4.l4": "Notre réseau",
    "footer.bottom.terms": "Les modes de paiement, les conditions des fournisseurs et les conditions des forfaits de voyage peuvent varier selon le produit.",
    "footer.bottom.l1": "Mentions légales",
    "footer.bottom.l8": "Conditions d'utilisation",
    "footer.bottom.l2": "Accessibilité",
    "footer.bottom.l3": "Avis de non-responsabilité",
    "footer.bottom.l4": "Politique de confidentialité",
    "footer.bottom.l5": "Politique de cookies",
    "footer.bottom.l6": "Conditions de réservation",
    "footer.bottom.l7": "Espace employés",
    "nav.myProfile": "Mon profil",
    "nav.myTrips": "Mes voyages et réservations",
    "nav.clubRewards": "Avantages et statut du club",
    "nav.travelWallet": "Portefeuille de voyage et bons",
    "nav.helpClub": "Aide et support du club",
    "nav.helpCenter": "Centre d’aide",
    "header.explore": "Découvrez SKANDI Travels",
    "header.member": "Membre",
    "header.points": "points",
    "header.yourClub": "Votre SKANDI Club",
    "header.joinClub": "Rejoindre le SKANDI Club",
    "header.hi": "Bonjour, {name}",
    "header.welcomeBack": "Bon retour",
    "header.signInMeta": "Connectez-vous pour accéder à vos voyages, points et documents de voyage.",
    "header.saveFavourites": "Enregistrez vos favoris",
    "header.saveFavouritesCopy": "Connectez-vous pour enregistrer des destinations, offres et pages dans votre profil.",
    "header.email": "Adresse e-mail",
    "header.password": "Mot de passe",
    "header.logIn": "Se connecter",
    "header.logout": "Se déconnecter",
    "home.option.economy": "Économique",
    "home.option.premiumEconomy": "Économique Premium",
    "home.option.business": "Affaires",
    "home.option.first": "Première",
    "home.option.anyStops": "Toutes les escales",
    "home.option.nonstopOnly": "Vols directs uniquement",
    "home.option.week1": "1 semaine",
    "home.option.nights10": "10 nuits",
    "home.option.weeks2": "2 semaines",
    "home.option.weeks3": "3 semaines",
    "home.option.nights7": "7 nuits",
    "home.option.nights14": "14 nuits",
    "home.loading.departureAirports": "Chargement des aéroports de départ...",
    "home.loading.destinations": "Chargement des destinations...",
    "home.loading.airports": "Chargement des aéroports...",
    "home.select.departureAirport": "Sélectionnez l’aéroport de départ",
    "home.select.destination": "Sélectionnez la destination",
    "home.placeholders.hotelDestination": "Ville, région ou nom de l’hôtel",
    "footer.news.placeholder": "Adresse e-mail",
    "footer.bottom.rights": "Tous droits réservés.",
    "home.age.childLabel": "Âge de l’enfant {n}",
    "home.age.infantLabel": "Âge du bébé {n}",
    "home.age.underOne": "Moins de 1 an",
    "home.date.oneWay": "Aller simple si vous sélectionnez maintenant",
    "home.status.selectDepartureDate": "Sélectionnez une date de départ.",
    "home.status.selectRoute": "Sélectionnez l’origine et la destination dans les suggestions.",
    "home.status.selectPackageRoute": "Sélectionnez l’aéroport de départ et la destination.",
    "home.status.enterHotelDestination": "Saisissez une destination d’hôtel.",
    "home.status.searching": "Recherche des disponibilités en direct et des forfaits SKANDI...",
    "home.status.noResults": "Aucun résultat. Essayez une autre date ou destination.",
    "home.status.offerSaved": "Offre enregistrée. Poursuite...",
    "home.status.searchFailed": "La recherche a échoué.",
    "home.status.foundOne": "1 résultat trouvé.",
    "home.status.foundMany": "{count} résultats trouvés.",
    "home.result.livePrice": "Prix en direct",
    "home.result.travelOffer": "Offre de voyage",
    "home.result.summaryFallback": "Le prix final et la disponibilité sont confirmés avant le paiement.",
    "home.result.type": "Type",
    "home.result.source": "Source",
    "home.result.check": "Contrôle",
    "home.result.revalidated": "Revérifié avant le paiement",
    "home.result.select": "Sélectionner",
    "home.result.travel": "Voyage",
    "home.summary.adult": "adulte",
    "home.summary.adults": "adultes",
    "home.summary.child": "enfant",
    "home.summary.children": "enfants",
    "home.title.hotelsIn": "Hôtels à {destination}",
    "home.title.holidayPackages": "Forfaits vacances",
    "home.card.from": "À partir de",
    "home.card.offer": "Offre",
    "home.card.destination": "Destination",
    "home.card.explore": "Découvrez des voyages sélectionnés par SKANDI.",
    "home.card.limited": "Disponibilité limitée. Prix final confirmé avant le paiement.",
    "home.card.lastMinute": "Dernière minute",
    "home.card.lastMinuteText": "Trouvez des voyages avec un départ prochain.",
    "home.card.flightHotel": "Vol + hôtel",
    "home.card.flightHotelText": "Combinez des vols en direct avec un hôtel.",
    "home.card.onlyFlights": "Vols uniquement",
    "home.card.onlyFlightsText": "Recherchez des offres de vols en direct.",
    "home.card.onlyHotels": "Hôtels uniquement",
    "home.card.onlyHotelsText": "Découvrez des séjours et leurs détails.",
    "home.card.signatureCollection": "Signature Collection",
    "home.card.signatureCollectionText": "Forfaits SKANDI sélectionnés.",
    "home.card.travelGuides": "Guides de voyage",
    "home.card.travelGuidesText": "Découvrez les destinations avant de réserver.",
    "home.why.curated": "Voyages sélectionnés",
    "home.why.curatedText": "SKANDI associe des composants de voyage en direct à des destinations, hôtels et services locaux sélectionnés.",
    "home.why.secure": "Réservation sécurisée",
    "home.why.secureText": "Le prix et la disponibilité sont revérifiés avant le paiement.",
    "home.why.documents": "Documents au même endroit",
    "home.why.documentsText": "Les voyages, commandes et documents restent liés à Mon profil.",
    "home.why.support": "Assistance tout au long du voyage",
    "home.why.supportText": "De l’aide avant, pendant et après votre voyage.",
    "home.trust.noSurprise": "Aucune surprise",
    "home.trust.noSurpriseText": "La disponibilité finale est confirmée avant le paiement.",
    "home.trust.packageClarity": "Forfaits transparents",
    "home.trust.packageClarityText": "Le vol, l’hôtel et les services locaux sont présentés ensemble.",
    "home.trust.myProfile": "Mon profil",
    "home.trust.myProfileText": "Vos voyages et documents restent accessibles.",
    "home.trust.club": "SKANDI Club",
    "home.trust.clubText": "Les points et les offres membres sont connectés.",
    "toast.newsletterThanks": "Merci pour votre inscription.",
    "toast.newsletterFailed": "L’inscription à l’infolettre a échoué."
  },
  "FR-CA": {
    "nav.packages": "Forfaits Vacances",
    "nav.destinations": "Destinations",
    "nav.club": "Signature Club",
    "nav.info": "Infos voyage",
    "nav.search": "Rechercher",
    "nav.clubBtn": "SKANDI Club",
    "nav.menu": "MENU",
    "nav.signIn": "Se connecter",
    "settings.language": "Langue",
    "settings.currency": "Devise",
    "settings.apply": "Enregistrer les paramètres",
    "welcome.title": "Bienvenue chez SKANDI",
    "welcome.copy": "Veuillez confirmer votre langue et votre devise préférées avant de continuer.",
    "welcome.btn": "Accéder au site web",
    "home.hero.kicker": "SKANDI TRAVELS",
    "home.hero.title": "Découvrez votre prochain voyage",
    "home.hero.copy": "Recherchez des vols, des vacances, des hôtels et des forfaits de la SKANDI Collection",
    "home.tabs.flights": "Vols",
    "home.tabs.holidays": "Vol + hôtel",
    "home.tabs.hotels": "Hôtels",
    "home.tabs.signature": "SKANDI Collection",
    "home.fields.from": "De",
    "home.fields.to": "À",
    "home.fields.travelDates": "Dates de voyage",
    "home.fields.adults": "Adultes",
    "home.fields.children": "Enfants",
    "home.fields.infants": "Bébés",
    "home.fields.class": "Classe de voyage",
    "home.fields.stops": "Escales",
    "home.fields.currency": "Devise",
    "home.fields.departureAirport": "Aéroport de départ",
    "home.fields.destination": "Destination",
    "home.fields.departureDate": "Date de départ",
    "home.fields.lengthStay": "Durée du séjour",
    "home.fields.rooms": "Chambres",
    "home.fields.checkIn": "Arrivée",
    "home.fields.checkOut": "Départ",
    "home.fields.signatureDestination": "Destination Signature",
    "home.fields.length": "Durée",
    "home.placeholders.airport": "Ville, aéroport, code IATA ou ICAO",
    "home.age.adults": "12 ans et +",
    "home.age.children": "2–11 ans",
    "home.age.infants": "Moins de 2 ans",
    "home.search.flights": "Rechercher des vols",
    "home.search.holidays": "Rechercher vol + hôtel",
    "home.search.hotels": "Rechercher des hôtels",
    "home.search.signature": "Rechercher dans SKANDI Collection",
    "home.helpers.hotels": "Hôtels sélectionnés",
    "home.helpers.transfers": "Transferts locaux",
    "home.helpers.experiences": "Expériences SKANDI",
    "home.results.kicker": "Résultats de recherche",
    "home.results.title": "Voyages disponibles",
    "home.results.copy": "Les résultats s'afficheront ici.",
    "home.results.edit": "Modifier la recherche",
    "home.date.kicker": "Sélectionnez les dates de voyage",
    "home.date.close": "Fermer le calendrier",
    "home.date.previousMonth": "Mois précédent",
    "home.date.nextMonth": "Mois suivant",
    "home.date.selectFrom": "Choisissez la première date.",
    "home.date.selectTo": "Choisissez la dernière date.",
    "home.date.clear": "Effacer",
    "home.date.apply": "Valider les dates",
    "home.sections.destinations.title": "Destinations populaires",
    "home.sections.destinations.copy": "Les fiches de destination proviennent du contenu éditorial SKANDI et peuvent indiquer des tarifs « à partir de ».",
    "home.sections.offers.title": "Meilleures offres",
    "home.sections.offers.copy": "Les promotions, la Signature Collection et les offres saisonnières sont gérées depuis le gestionnaire de contenu SKANDI.",
    "home.sections.tripTypes.title": "Quel type de voyage recherchez-vous ?",
    "home.sections.tripTypes.copy": "Accès rapides pour les offres de dernière minute, les vacances en famille, les séjours urbains, balnéaires et la Signature Collection.",
    "home.sections.why": "Varquoi voyager avec SKANDI",
    "home.clubCta.title": "Rejoignez le SKANDI Club pour faire le plein d'offres et d'inspiration",
    "home.clubCta.copy": "Profitez d'offres privilèges, de conseils personnalisés et d'alertes concernant vos prochains voyages.",
    "home.clubCta.button": "Rejoindre le SKANDI Club",
    "footer.news.title": "Recevez les offres SKANDI et de l'inspiration pour voyager",
    "footer.news.desc": "Recevez des guides de voyage, les actualités de la Signature Collection et des offres membres.",
    "footer.news.btn": "S'inscrire",
    "footer.col1.title": "Réserver & Voyager",
    "footer.col1.l1": "Gérer ma réservation",
    "footer.col1.l2": "Réserver un voyage",
    "footer.col1.l3": "Signature Collection",
    "footer.col1.l4": "Destinations",
    "footer.col1.l5": "Hôtels",
    "footer.col1.l6": "Vols",
    "footer.col1.l7": "Excursions & Activités",
    "footer.col1.l8": "Location de voitures",
    "footer.col1.l9": "Offres",
    "footer.col2.title": "Aide & Infos voyage",
    "footer.col2.l1": "Avant de partir",
    "footer.col2.l2": "Passeport & visas",
    "footer.col2.l3": "Bagages",
    "footer.col2.l4": "Assurances",
    "footer.col2.l5": "Centre d'aide",
    "footer.col2.l6": "Nous contacter",
    "footer.col2.l7": "Assistance spéciale",
    "footer.col3.title": "SKANDI Club",
    "footer.col3.l1": "Rejoindre le SKANDI Club",
    "footer.col3.l2": "Avantages membres",
    "footer.col3.l3": "Mon statut club",
    "footer.col3.l4": "Portefeuille de voyage & coupons",
    "footer.col4.title": "À propos",
    "footer.col4.l1": "À propos de SKANDI Travels",
    "footer.col4.l2": "Salle de presse",
    "footer.col4.l3": "Carrières",
    "footer.col4.l4": "Notre réseau",
    "footer.bottom.terms": "Les modes de paiement, les conditions des fournisseurs et les conditions des forfaits de voyage peuvent varier selon le produit.",
    "footer.bottom.l1": "Avis juridiques",
    "footer.bottom.l8": "Conditions d'utilisation",
    "footer.bottom.l2": "Accessibilité",
    "footer.bottom.l3": "Exonération de responsabilité",
    "footer.bottom.l4": "Politique de confidentialité",
    "footer.bottom.l5": "Politique relative aux témoins",
    "footer.bottom.l6": "Conditions de réservation",
    "footer.bottom.l7": "Connexion employés",
    "nav.myProfile": "Mon profil",
    "nav.myTrips": "Mes voyages et réservations",
    "nav.clubRewards": "Avantages et statut du club",
    "nav.travelWallet": "Portefeuille de voyage et bons",
    "nav.helpClub": "Aide et support du club",
    "nav.helpCenter": "Centre d’aide",
    "header.explore": "Découvrez SKANDI Travels",
    "header.member": "Membre",
    "header.points": "points",
    "header.yourClub": "Votre SKANDI Club",
    "header.joinClub": "Rejoindre le SKANDI Club",
    "header.hi": "Bonjour, {name}",
    "header.welcomeBack": "Bon retour",
    "header.signInMeta": "Connectez-vous pour accéder à vos voyages, points et documents de voyage.",
    "header.saveFavourites": "Enregistrez vos favoris",
    "header.saveFavouritesCopy": "Connectez-vous pour enregistrer des destinations, offres et pages dans votre profil.",
    "header.email": "Adresse e-mail",
    "header.password": "Mot de passe",
    "header.logIn": "Se connecter",
    "header.logout": "Se déconnecter",
    "home.option.economy": "Économique",
    "home.option.premiumEconomy": "Économique Premium",
    "home.option.business": "Affaires",
    "home.option.first": "Première",
    "home.option.anyStops": "Toutes les escales",
    "home.option.nonstopOnly": "Vols directs uniquement",
    "home.option.week1": "1 semaine",
    "home.option.nights10": "10 nuits",
    "home.option.weeks2": "2 semaines",
    "home.option.weeks3": "3 semaines",
    "home.option.nights7": "7 nuits",
    "home.option.nights14": "14 nuits",
    "home.loading.departureAirports": "Chargement des aéroports de départ...",
    "home.loading.destinations": "Chargement des destinations...",
    "home.loading.airports": "Chargement des aéroports...",
    "home.select.departureAirport": "Sélectionnez l’aéroport de départ",
    "home.select.destination": "Sélectionnez la destination",
    "home.placeholders.hotelDestination": "Ville, région ou nom de l’hôtel",
    "footer.news.placeholder": "Adresse e-mail",
    "footer.bottom.rights": "Tous droits réservés.",
    "home.age.childLabel": "Âge de l’enfant {n}",
    "home.age.infantLabel": "Âge du bébé {n}",
    "home.age.underOne": "Moins de 1 an",
    "home.date.oneWay": "Aller simple si vous sélectionnez maintenant",
    "home.status.selectDepartureDate": "Sélectionnez une date de départ.",
    "home.status.selectRoute": "Sélectionnez l’origine et la destination dans les suggestions.",
    "home.status.selectPackageRoute": "Sélectionnez l’aéroport de départ et la destination.",
    "home.status.enterHotelDestination": "Saisissez une destination d’hôtel.",
    "home.status.searching": "Recherche des disponibilités en direct et des forfaits SKANDI...",
    "home.status.noResults": "Aucun résultat. Essayez une autre date ou destination.",
    "home.status.offerSaved": "Offre enregistrée. Poursuite...",
    "home.status.searchFailed": "La recherche a échoué.",
    "home.status.foundOne": "1 résultat trouvé.",
    "home.status.foundMany": "{count} résultats trouvés.",
    "home.result.livePrice": "Prix en direct",
    "home.result.travelOffer": "Offre de voyage",
    "home.result.summaryFallback": "Le prix final et la disponibilité sont confirmés avant le paiement.",
    "home.result.type": "Type",
    "home.result.source": "Source",
    "home.result.check": "Contrôle",
    "home.result.revalidated": "Revérifié avant le paiement",
    "home.result.select": "Sélectionner",
    "home.result.travel": "Voyage",
    "home.summary.adult": "adulte",
    "home.summary.adults": "adultes",
    "home.summary.child": "enfant",
    "home.summary.children": "enfants",
    "home.title.hotelsIn": "Hôtels à {destination}",
    "home.title.holidayPackages": "Forfaits vacances",
    "home.card.from": "À partir de",
    "home.card.offer": "Offre",
    "home.card.destination": "Destination",
    "home.card.explore": "Découvrez des voyages sélectionnés par SKANDI.",
    "home.card.limited": "Disponibilité limitée. Prix final confirmé avant le paiement.",
    "home.card.lastMinute": "Dernière minute",
    "home.card.lastMinuteText": "Trouvez des voyages avec un départ prochain.",
    "home.card.flightHotel": "Vol + hôtel",
    "home.card.flightHotelText": "Combinez des vols en direct avec un hôtel.",
    "home.card.onlyFlights": "Vols uniquement",
    "home.card.onlyFlightsText": "Recherchez des offres de vols en direct.",
    "home.card.onlyHotels": "Hôtels uniquement",
    "home.card.onlyHotelsText": "Découvrez des séjours et leurs détails.",
    "home.card.signatureCollection": "Signature Collection",
    "home.card.signatureCollectionText": "Forfaits SKANDI sélectionnés.",
    "home.card.travelGuides": "Guides de voyage",
    "home.card.travelGuidesText": "Découvrez les destinations avant de réserver.",
    "home.why.curated": "Voyages sélectionnés",
    "home.why.curatedText": "SKANDI associe des composants de voyage en direct à des destinations, hôtels et services locaux sélectionnés.",
    "home.why.secure": "Réservation sécurisée",
    "home.why.secureText": "Le prix et la disponibilité sont revérifiés avant le paiement.",
    "home.why.documents": "Documents au même endroit",
    "home.why.documentsText": "Les voyages, commandes et documents restent liés à Mon profil.",
    "home.why.support": "Assistance tout au long du voyage",
    "home.why.supportText": "De l’aide avant, pendant et après votre voyage.",
    "home.trust.noSurprise": "Aucune surprise",
    "home.trust.noSurpriseText": "La disponibilité finale est confirmée avant le paiement.",
    "home.trust.packageClarity": "Forfaits transparents",
    "home.trust.packageClarityText": "Le vol, l’hôtel et les services locaux sont présentés ensemble.",
    "home.trust.myProfile": "Mon profil",
    "home.trust.myProfileText": "Vos voyages et documents restent accessibles.",
    "home.trust.club": "SKANDI Club",
    "home.trust.clubText": "Les points et les offres membres sont connectés.",
    "toast.newsletterThanks": "Merci pour votre inscription.",
    "toast.newsletterFailed": "L’inscription à l’infolettre a échoué."
  },
  "DE": {
    "nav.packages": "Pauschalreisen",
    "nav.destinations": "Reiseziele",
    "nav.club": "Signature Club",
    "nav.info": "Reiseinfos",
    "nav.search": "Suchen",
    "nav.clubBtn": "SKANDI Club",
    "nav.menu": "MENÜ",
    "nav.signIn": "Anmelden",
    "settings.language": "Sprache",
    "settings.currency": "Währung",
    "settings.apply": "Einstellungen speichern",
    "welcome.title": "Willkommen bei SKANDI",
    "welcome.copy": "Bitte bestätigen Sie Ihre bevorzugte Sprache und Währung, bevor Sie fortfahren.",
    "welcome.btn": "Zur Website",
    "home.hero.kicker": "SKANDI TRAVELS",
    "home.hero.title": "Entdecken Sie Ihre nächste Reise",
    "home.hero.copy": "Finden Sie Flüge, Urlaubsreisen, Hotels und Pakete der SKANDI Collection",
    "home.tabs.flights": "Flüge",
    "home.tabs.holidays": "Flug + Hotel",
    "home.tabs.hotels": "Hotels",
    "home.tabs.signature": "SKANDI Collection",
    "home.fields.from": "Von",
    "home.fields.to": "Nach",
    "home.fields.travelDates": "Reisedaten",
    "home.fields.adults": "Erwachsene",
    "home.fields.children": "Kinder",
    "home.fields.infants": "Kleinkinder",
    "home.fields.class": "Reiseklasse",
    "home.fields.stops": "Zwischenstopps",
    "home.fields.currency": "Währung",
    "home.fields.departureAirport": "Abflughafen",
    "home.fields.destination": "Reiseziel",
    "home.fields.departureDate": "Abreisedatum",
    "home.fields.lengthStay": "Reisedauer",
    "home.fields.rooms": "Zimmer",
    "home.fields.checkIn": "Check-in",
    "home.fields.checkOut": "Check-out",
    "home.fields.signatureDestination": "Signature-Reiseziel",
    "home.fields.length": "Dauer",
    "home.placeholders.airport": "Stadt, Flughafen, IATA oder ICAO",
    "home.age.adults": "Ab 12 Jahren",
    "home.age.children": "2–11 Jahre",
    "home.age.infants": "Unter 2 Jahren",
    "home.search.flights": "Flüge suchen",
    "home.search.holidays": "Flug + Hotel suchen",
    "home.search.hotels": "Hotels suchen",
    "home.search.signature": "SKANDI Collection durchsuchen",
    "home.helpers.hotels": "Ausgewählte Hotels",
    "home.helpers.transfers": "Lokale Transfers",
    "home.helpers.experiences": "SKANDI-Erlebnisse",
    "home.results.kicker": "Suchergebnisse",
    "home.results.title": "Verfügbare Reisen",
    "home.results.copy": "Die Ergebnisse werden hier angezeigt.",
    "home.results.edit": "Suche bearbeiten",
    "home.date.kicker": "Reisedaten auswählen",
    "home.date.close": "Datumsauswahl schließen",
    "home.date.previousMonth": "Vorheriger Monat",
    "home.date.nextMonth": "Nächster Monat",
    "home.date.selectFrom": "Wählen Sie das erste Datum.",
    "home.date.selectTo": "Wählen Sie das letzte Datum.",
    "home.date.clear": "Löschen",
    "home.date.apply": "Daten übernehmen",
    "home.sections.destinations.title": "Beliebte Reiseziele",
    "home.sections.destinations.copy": "Zielkarten werden aus SKANDI-Reiseinhalten geladen und können aktuelle Ab-Preise anzeigen.",
    "home.sections.offers.title": "Top-Angebote",
    "home.sections.offers.copy": "Kampagnen, Signature Collection und Saisonangebote werden über SKANDI-Inhaltsdatensätze gesteuert.",
    "home.sections.hotels.title": "Hotels, die sich zu entdecken lohnen",
    "home.sections.hotels.copy": "Ausgewählte SKANDI-Hotels mit Richtpreisen.",
    "home.sections.inspiration.title": "Reiseinspiration",
    "home.sections.inspiration.copy": "Geschichten, Guides und Ideen von SKANDI. Hier erscheinen nur veröffentlichte Inhalte.",
    "home.card.liveStay": "Geschätzter Hotelpreis",
    "home.card.sevenNights": "7 Nächte",
    "home.card.checkLive": "Aktuellen Preis prüfen",
    "home.card.readMore": "Mehr erfahren",
    "home.sections.tripTypes.title": "Welche Art von Reise suchen Sie?",
    "home.sections.tripTypes.copy": "Schnelleinstiege für Last Minute, Familien-, Städte-, Strandreisen und Signature Collection.",
    "home.sections.why": "Warum mit SKANDI reisen",
    "home.clubCta.title": "Werden Sie Mitglied im SKANDI Club und erhalten Sie Angebote und Inspiration",
    "home.clubCta.copy": "Erhalten Sie Mitgliederangebote, Reisezieltipps und Erinnerungen zu Ihren Reisen.",
    "home.clubCta.button": "SKANDI Club beitreten",
    "footer.news.title": "SKANDI-Angebote und Reiseinspiration erhalten",
    "footer.news.desc": "Erhalten Sie Reiseführer, Neuigkeiten zur Signature Collection und Mitgliederangebote.",
    "footer.news.btn": "Anmelden",
    "footer.col1.title": "Buchen & Reisen",
    "footer.col1.l1": "Buchung verwalten",
    "footer.col1.l2": "Reise buchen",
    "footer.col1.l3": "Signature Collection",
    "footer.col1.l4": "Reiseziele",
    "footer.col1.l5": "Hotels",
    "footer.col1.l6": "Flüge",
    "footer.col1.l7": "Ausflüge & Aktivitäten",
    "footer.col1.l8": "Mietwagen",
    "footer.col1.l9": "Angebote",
    "footer.col2.title": "Hilfe & Reiseinfos",
    "footer.col2.l1": "Vor der Reise",
    "footer.col2.l2": "Reisepass & Visum",
    "footer.col2.l3": "Gepäck",
    "footer.col2.l4": "Versicherung",
    "footer.col2.l5": "Hilfezentrum",
    "footer.col2.l6": "Kontakt",
    "footer.col2.l7": "Besondere Unterstützung",
    "footer.col3.title": "SKANDI Club",
    "footer.col3.l1": "SKANDI Club beitreten",
    "footer.col3.l2": "Mitgliedsvorteile",
    "footer.col3.l3": "Mein Clubstatus",
    "footer.col3.l4": "Reise-Wallet & Gutscheine",
    "footer.col4.title": "Über uns",
    "footer.col4.l1": "Über SKANDI Travels",
    "footer.col4.l2": "Newsroom",
    "footer.col4.l3": "Karriere",
    "footer.col4.l4": "Unser Netzwerk",
    "footer.bottom.terms": "Zahlungsarten, Anbieterbedingungen und Pauschalreisebedingungen können je nach Produkt variieren.",
    "footer.bottom.l1": "Rechtliches",
    "footer.bottom.l8": "Nutzungsbedingungen",
    "footer.bottom.l2": "Barrierefreiheit",
    "footer.bottom.l3": "Haftungsausschluss",
    "footer.bottom.l4": "Datenschutzrichtlinie",
    "footer.bottom.l5": "Cookie-Richtlinie",
    "footer.bottom.l6": "Buchungsbedingungen",
    "footer.bottom.l7": "Mitarbeiter-Login",
    "nav.myProfile": "Mein Profil",
    "nav.myTrips": "Meine Reisen & Buchungen",
    "nav.clubRewards": "Clubvorteile & Status",
    "nav.travelWallet": "Reise-Wallet & Gutscheine",
    "nav.helpClub": "Hilfe & Club-Support",
    "nav.helpCenter": "Hilfezentrum",
    "header.explore": "SKANDI Travels entdecken",
    "header.member": "Mitglied",
    "header.points": "Punkte",
    "header.yourClub": "Ihr SKANDI Club",
    "header.joinClub": "SKANDI Club beitreten",
    "header.hi": "Hallo, {name}",
    "header.welcomeBack": "Willkommen zurück",
    "header.signInMeta": "Melden Sie sich an, um Ihre Reisen, Punkte und Reisedokumente aufzurufen.",
    "header.saveFavourites": "Favoriten speichern",
    "header.saveFavouritesCopy": "Melden Sie sich an, um Reiseziele, Angebote und Seiten in Ihrem Profil zu speichern.",
    "header.email": "E-Mail-Adresse",
    "header.password": "Passwort",
    "header.logIn": "Anmelden",
    "header.logout": "Abmelden",
    "home.option.economy": "Economy",
    "home.option.premiumEconomy": "Premium Economy",
    "home.option.business": "Business",
    "home.option.first": "First",
    "home.option.anyStops": "Beliebige Zwischenstopps",
    "home.option.nonstopOnly": "Nur Direktflüge",
    "home.option.week1": "1 Woche",
    "home.option.nights10": "10 Nächte",
    "home.option.weeks2": "2 Wochen",
    "home.option.weeks3": "3 Wochen",
    "home.option.nights7": "7 Nächte",
    "home.option.nights14": "14 Nächte",
    "home.loading.departureAirports": "Abflughäfen werden geladen...",
    "home.loading.destinations": "Reiseziele werden geladen...",
    "home.loading.airports": "Flughäfen werden geladen...",
    "home.select.departureAirport": "Abflughafen auswählen",
    "home.select.destination": "Reiseziel auswählen",
    "home.placeholders.hotelDestination": "Stadt, Region oder Hotelname",
    "footer.news.placeholder": "E-Mail-Adresse",
    "footer.bottom.rights": "Alle Rechte vorbehalten.",
    "home.age.childLabel": "Alter Kind {n}",
    "home.age.infantLabel": "Alter Kleinkind {n}",
    "home.age.underOne": "Unter 1 Jahr",
    "home.date.oneWay": "Nur Hinflug, wenn Sie jetzt auswählen",
    "home.status.selectDepartureDate": "Wählen Sie ein Abreisedatum.",
    "home.status.selectRoute": "Wählen Sie Abflugort und Reiseziel aus den Vorschlägen.",
    "home.status.selectPackageRoute": "Wählen Sie Abflughafen und Reiseziel.",
    "home.status.enterHotelDestination": "Geben Sie ein Hotelreiseziel ein.",
    "home.status.searching": "Live-Verfügbarkeit und SKANDI-Pakete werden durchsucht...",
    "home.status.noResults": "Keine Ergebnisse gefunden. Versuchen Sie ein anderes Datum oder Reiseziel.",
    "home.status.offerSaved": "Angebot gespeichert. Weiter...",
    "home.status.searchFailed": "Die Suche ist fehlgeschlagen.",
    "home.status.foundOne": "1 Ergebnis gefunden.",
    "home.status.foundMany": "{count} Ergebnisse gefunden.",
    "home.result.livePrice": "Live-Preis",
    "home.result.travelOffer": "Reiseangebot",
    "home.result.summaryFallback": "Endpreis und Verfügbarkeit werden vor der Zahlung bestätigt.",
    "home.result.type": "Typ",
    "home.result.source": "Quelle",
    "home.result.check": "Prüfung",
    "home.result.revalidated": "Vor der Zahlung erneut geprüft",
    "home.result.select": "Auswählen",
    "home.result.travel": "Reise",
    "home.summary.adult": "Erwachsener",
    "home.summary.adults": "Erwachsene",
    "home.summary.child": "Kind",
    "home.summary.children": "Kinder",
    "home.title.hotelsIn": "Hotels in {destination}",
    "home.title.holidayPackages": "Urlaubspakete",
    "home.card.from": "Ab",
    "home.card.offer": "Angebot",
    "home.card.destination": "Reiseziel",
    "home.card.explore": "Entdecken Sie ausgewählte SKANDI-Reiseoptionen.",
    "home.card.limited": "Begrenzte Verfügbarkeit. Endpreis wird vor der Zahlung bestätigt.",
    "home.card.lastMinute": "Last Minute",
    "home.card.lastMinuteText": "Finden Sie Reisen mit baldiger Abreise.",
    "home.card.flightHotel": "Flug + Hotel",
    "home.card.flightHotelText": "Kombinieren Sie Live-Flüge mit Hotelinhalten.",
    "home.card.onlyFlights": "Nur Flüge",
    "home.card.onlyFlightsText": "Suchen Sie nach Live-Flugangeboten.",
    "home.card.onlyHotels": "Nur Hotels",
    "home.card.onlyHotelsText": "Entdecken Sie Hotelaufenthalte und Details.",
    "home.card.signatureCollection": "Signature Collection",
    "home.card.signatureCollectionText": "Ausgewählte SKANDI-Pakete.",
    "home.card.travelGuides": "Reiseführer",
    "home.card.travelGuidesText": "Entdecken Sie Reiseziele vor der Buchung.",
    "home.why.curated": "Ausgewählte Reisen",
    "home.why.curatedText": "SKANDI kombiniert Live-Reisekomponenten mit ausgewählten Zielen, Hotels und lokalen Leistungen.",
    "home.why.secure": "Sichere Buchung",
    "home.why.secureText": "Preis und Verfügbarkeit werden vor der Zahlung erneut geprüft.",
    "home.why.documents": "Dokumente an einem Ort",
    "home.why.documentsText": "Reisen, Bestellungen und Reisedokumente bleiben mit Mein Profil verbunden.",
    "home.why.support": "Betreuung während der gesamten Reise",
    "home.why.supportText": "Hilfe vor, während und nach Ihrer Reise.",
    "home.trust.noSurprise": "Keine Überraschungen",
    "home.trust.noSurpriseText": "Die endgültige Verfügbarkeit wird vor der Zahlung bestätigt.",
    "home.trust.packageClarity": "Klare Pakete",
    "home.trust.packageClarityText": "Flug, Hotel und lokale Leistungen werden zusammen angezeigt.",
    "home.trust.myProfile": "Mein Profil",
    "home.trust.myProfileText": "Reisen und Dokumente bleiben zugänglich.",
    "home.trust.club": "SKANDI Club",
    "home.trust.clubText": "Punkte und Mitgliederangebote sind miteinander verbunden.",
    "toast.newsletterThanks": "Vielen Dank für Ihre Anmeldung.",
    "toast.newsletterFailed": "Die Newsletter-Anmeldung ist fehlgeschlagen."
  },
  "TH": {
    "nav.packages": "แพ็กเกจท่องเที่ยว",
    "nav.destinations": "จุดหมายปลายทาง",
    "nav.club": "Signature Club",
    "nav.info": "ข้อมูลการเดินทาง",
    "nav.search": "ค้นหา",
    "nav.clubBtn": "SKANDI Club",
    "nav.menu": "เมนู",
    "nav.signIn": "เข้าสู่ระบบ",
    "settings.language": "ภาษา",
    "settings.currency": "สกุลเงิน",
    "settings.apply": "บันทึกการตั้งค่า",
    "welcome.title": "ยินดีต้อนรับสู่ SKANDI",
    "welcome.copy": "กรุณายืนยันภาษาและสกุลเงินที่คุณต้องการก่อนดำเนินการต่อ",
    "welcome.btn": "เข้าสู่เว็บไซต์",
    "home.hero.kicker": "SKANDI TRAVELS",
    "home.hero.title": "ค้นพบการเดินทางครั้งต่อไปของคุณ",
    "home.hero.copy": "ค้นหาเที่ยวบิน วันหยุดพักผ่อน โรงแรม และแพ็กเกจใน SKANDI Collection",
    "home.tabs.flights": "เที่ยวบิน",
    "home.tabs.holidays": "เที่ยวบิน + โรงแรม",
    "home.tabs.hotels": "โรงแรม",
    "home.tabs.signature": "SKANDI Collection",
    "home.fields.from": "จาก",
    "home.fields.to": "ถึง",
    "home.fields.travelDates": "วันที่เดินทาง",
    "home.fields.adults": "ผู้ใหญ่",
    "home.fields.children": "เด็ก",
    "home.fields.infants": "ทารก",
    "home.fields.class": "ชั้นโดยสาร",
    "home.fields.stops": "การแวะพักเครื่อง",
    "home.fields.currency": "สกุลเงิน",
    "home.fields.departureAirport": "สนามบินต้นทาง",
    "home.fields.destination": "จุดหมายปลายทาง",
    "home.fields.departureDate": "วันที่ออกเดินทาง",
    "home.fields.lengthStay": "ระยะเวลาเข้าพัก",
    "home.fields.rooms": "ห้องพัก",
    "home.fields.checkIn": "เช็กอิน",
    "home.fields.checkOut": "เช็กเอาต์",
    "home.fields.signatureDestination": "จุดหมายปลายทาง Signature",
    "home.fields.length": "ระยะเวลา",
    "home.placeholders.airport": "เมือง, สนามบิน, รหัส IATA หรือ ICAO",
    "home.age.adults": "อายุ 12 ปีขึ้นไป",
    "home.age.children": "อายุ 2–11 ปี",
    "home.age.infants": "อายุต่ำกว่า 2 ปี",
    "home.search.flights": "ค้นหาเที่ยวบิน",
    "home.search.holidays": "ค้นหาเที่ยวบิน + โรงแรม",
    "home.search.hotels": "ค้นหาโรงแรม",
    "home.search.signature": "ค้นหา SKANDI Collection",
    "home.helpers.hotels": "โรงแรมแนะนำ",
    "home.helpers.transfers": "บริการรับส่งท้องถิ่น",
    "home.helpers.experiences": "ประสบการณ์พิเศษกับ SKANDI",
    "home.results.kicker": "ผลการค้นหา",
    "home.results.title": "การเดินทางที่พร้อมให้บริการ",
    "home.results.copy": "ผลลัพธ์จะแสดงที่นี่",
    "home.results.edit": "แก้ไขการค้นหา",
    "home.date.kicker": "เลือกวันที่เดินทาง",
    "home.date.close": "ปิดตัวเลือกวันที่",
    "home.date.previousMonth": "เดือนก่อนหน้า",
    "home.date.nextMonth": "เดือนถัดไป",
    "home.date.selectFrom": "เลือกวันแรก",
    "home.date.selectTo": "เลือกวันสุดท้าย",
    "home.date.clear": "ล้างข้อมูล",
    "home.date.apply": "ใช้ตัวเลือกวันที่",
    "home.sections.destinations.title": "จุดหมายปลายทางยอดนิยม",
    "home.sections.destinations.copy": "การ์ดจุดหมายปลายทางดึงข้อมูลมาจากคอนเทนต์ของ SKANDI และอาจแสดงราคาเริ่มต้นปัจจุบัน",
    "home.sections.offers.title": "ข้อเสนอที่ดีที่สุด",
    "home.sections.offers.copy": "โปรโมชัน Signature Collection และข้อเสนอตามฤดูกาลจะได้รับการจัดการผ่านระบบจัดการเนื้อหาของ SKANDI",
    "home.sections.hotels.title": "โรงแรมที่น่าสนใจ",
    "home.sections.hotels.copy": "โรงแรมที่ SKANDI คัดสรรพร้อมราคาโดยประมาณ",
    "home.sections.inspiration.title": "แรงบันดาลใจในการเดินทาง",
    "home.sections.inspiration.copy": "เรื่องราว คู่มือ และไอเดียที่ SKANDI คัดสรร โดยจะแสดงเฉพาะเนื้อหาที่เผยแพร่แล้ว",
    "home.card.liveStay": "ราคาโรงแรมโดยประมาณ",
    "home.card.sevenNights": "พัก 7 คืน",
    "home.card.checkLive": "ตรวจสอบราคาปัจจุบัน",
    "home.card.readMore": "อ่านเพิ่มเติม",
    "home.sections.tripTypes.title": "คุณกำลังมองหาการเดินทางแบบไหน?",
    "home.sections.tripTypes.copy": "ทางลัดด่วนสำหรับข้อเสนอนาทีสุดท้าย ทริปครอบครัว เที่ยวชมเมือง ทริปชายหาด และ Signature Collection",
    "home.sections.why": "ทำไมต้องเดินทางกับ SKANDI",
    "home.clubCta.title": "เข้าร่วม SKANDI Club เพื่อรับข้อเสนอพิเศษและแรงบันดาลใจ",
    "home.clubCta.copy": "รับข้อเสนอพิเศษสำหรับสมาชิก คำแนะนำจุดหมายปลายทาง และการแจ้งเตือนที่เกี่ยวข้องกับการเดินทางของคุณ",
    "home.clubCta.button": "เข้าร่วม SKANDI Club",
    "footer.news.title": "รับข้อเสนอพิเศษและแรงบันดาลใจในการท่องเที่ยวจาก SKANDI",
    "footer.news.desc": "รับคู่มือท่องเที่ยว อัปเดตล่าสุดจาก Signature Collection และข้อเสนอพิเศษสำหรับสมาชิก",
    "footer.news.btn": "ลงทะเบียน",
    "footer.col1.title": "จองและเดินทาง",
    "footer.col1.l1": "จัดการการจองของฉัน",
    "footer.col1.l2": "จองการเดินทาง",
    "footer.col1.l3": "Signature Collection",
    "footer.col1.l4": "จุดหมายปลายทาง",
    "footer.col1.l5": "โรงแรม",
    "footer.col1.l6": "เที่ยวบิน",
    "footer.col1.l7": "ทัวร์และกิจกรรม",
    "footer.col1.l8": "บริการเช่ารถ",
    "footer.col1.l9": "ข้อเสนอพิเศษ",
    "footer.col2.title": "ความช่วยเหลือและข้อมูลการเดินทาง",
    "footer.col2.l1": "ก่อนการเดินทาง",
    "footer.col2.l2": "พาสปอร์ตและวีซ่า",
    "footer.col2.l3": "สัมภาระ",
    "footer.col2.l4": "ประกันภัย",
    "footer.col2.l5": "ศูนย์ช่วยเหลือ",
    "footer.col2.l6": "ติดต่อเรา",
    "footer.col2.l7": "ความช่วยเหลือพิเศษ",
    "footer.col3.title": "SKANDI Club",
    "footer.col3.l1": "เข้าร่วม SKANDI Club",
    "footer.col3.l2": "สิทธิประโยชน์สำหรับสมาชิก",
    "footer.col3.l3": "สถานะสมาชิกของฉัน",
    "footer.col3.l4": "กระเป๋าเงินเดินทางและคูปอง",
    "footer.col4.title": "เกี่ยวกับเรา",
    "footer.col4.l1": "เกี่ยวกับ SKANDI Travels",
    "footer.col4.l2": "ห้องข่าวประชาสัมพันธ์",
    "footer.col4.l3": "ร่วมงานกับเรา",
    "footer.col4.l4": "เครือข่ายของเรา",
    "footer.bottom.terms": "วิธีการชำระเงิน ข้อกำหนดของผู้ให้บริการ และเงื่อนไขแพ็กเกจท่องเที่ยวอาจแตกต่างกันไปตามแต่ละผลิตภัณฑ์",
    "footer.bottom.l1": "ข้อมูลทางกฎหมาย",
    "footer.bottom.l8": "ข้อกำหนดการใช้งาน",
    "footer.bottom.l2": "การเข้าถึงที่เท่าเทียม",
    "footer.bottom.l3": "ข้อจำกัดความรับผิดชอบ",
    "footer.bottom.l4": "นโยบายความเป็นส่วนตัว",
    "footer.bottom.l5": "นโยบายคุกกี้",
    "footer.bottom.l6": "เงื่อนไขการจอง",
    "footer.bottom.l7": "เข้าสู่ระบบสำหรับพนักงาน",
    "nav.myProfile": "โปรไฟล์ของฉัน",
    "nav.myTrips": "การเดินทางและการจองของฉัน",
    "nav.clubRewards": "สิทธิประโยชน์และสถานะคลับ",
    "nav.travelWallet": "กระเป๋าเงินเดินทางและคูปอง",
    "nav.helpClub": "ความช่วยเหลือและฝ่ายสนับสนุนคลับ",
    "nav.helpCenter": "ศูนย์ช่วยเหลือ",
    "header.explore": "สำรวจ SKANDI Travels",
    "header.member": "สมาชิก",
    "header.points": "คะแนน",
    "header.yourClub": "SKANDI Club ของคุณ",
    "header.joinClub": "เข้าร่วม SKANDI Club",
    "header.hi": "สวัสดี {name}",
    "header.welcomeBack": "ยินดีต้อนรับกลับ",
    "header.signInMeta": "เข้าสู่ระบบเพื่อดูการเดินทาง คะแนน และเอกสารการเดินทางของคุณ",
    "header.saveFavourites": "บันทึกรายการโปรด",
    "header.saveFavouritesCopy": "เข้าสู่ระบบเพื่อบันทึกจุดหมายปลายทาง ข้อเสนอ และหน้าไว้ในโปรไฟล์ของคุณ",
    "header.email": "อีเมล",
    "header.password": "รหัสผ่าน",
    "header.logIn": "เข้าสู่ระบบ",
    "header.logout": "ออกจากระบบ",
    "home.option.economy": "ชั้นประหยัด",
    "home.option.premiumEconomy": "ชั้นประหยัดพรีเมียม",
    "home.option.business": "ชั้นธุรกิจ",
    "home.option.first": "ชั้นหนึ่ง",
    "home.option.anyStops": "ทุกจำนวนจุดแวะพัก",
    "home.option.nonstopOnly": "เที่ยวบินตรงเท่านั้น",
    "home.option.week1": "1 สัปดาห์",
    "home.option.nights10": "10 คืน",
    "home.option.weeks2": "2 สัปดาห์",
    "home.option.weeks3": "3 สัปดาห์",
    "home.option.nights7": "7 คืน",
    "home.option.nights14": "14 คืน",
    "home.loading.departureAirports": "กำลังโหลดสนามบินต้นทาง...",
    "home.loading.destinations": "กำลังโหลดจุดหมายปลายทาง...",
    "home.loading.airports": "กำลังโหลดสนามบิน...",
    "home.select.departureAirport": "เลือกสนามบินต้นทาง",
    "home.select.destination": "เลือกจุดหมายปลายทาง",
    "home.placeholders.hotelDestination": "เมือง ภูมิภาค หรือชื่อโรงแรม",
    "footer.news.placeholder": "อีเมล",
    "footer.bottom.rights": "สงวนลิขสิทธิ์",
    "home.age.childLabel": "อายุเด็กคนที่ {n}",
    "home.age.infantLabel": "อายุทารกคนที่ {n}",
    "home.age.underOne": "ต่ำกว่า 1 ปี",
    "home.date.oneWay": "เที่ยวเดียวหากเลือกตอนนี้",
    "home.status.selectDepartureDate": "เลือกวันที่ออกเดินทาง",
    "home.status.selectRoute": "เลือกทั้งต้นทางและจุดหมายปลายทางจากคำแนะนำ",
    "home.status.selectPackageRoute": "เลือกสนามบินต้นทางและจุดหมายปลายทาง",
    "home.status.enterHotelDestination": "กรอกจุดหมายปลายทางของโรงแรม",
    "home.status.searching": "กำลังค้นหาที่นั่งว่างแบบสดและแพ็กเกจ SKANDI...",
    "home.status.noResults": "ไม่พบผลลัพธ์ ลองเปลี่ยนวันที่หรือจุดหมายปลายทาง",
    "home.status.offerSaved": "บันทึกข้อเสนอแล้ว กำลังดำเนินการต่อ...",
    "home.status.searchFailed": "การค้นหาล้มเหลว",
    "home.status.foundOne": "พบ 1 ผลลัพธ์",
    "home.status.foundMany": "พบ {count} ผลลัพธ์",
    "home.result.livePrice": "ราคาปัจจุบัน",
    "home.result.travelOffer": "ข้อเสนอการเดินทาง",
    "home.result.summaryFallback": "ราคาสุดท้ายและที่ว่างจะได้รับการยืนยันก่อนชำระเงิน",
    "home.result.type": "ประเภท",
    "home.result.source": "แหล่งข้อมูล",
    "home.result.check": "การตรวจสอบ",
    "home.result.revalidated": "ตรวจสอบอีกครั้งก่อนชำระเงิน",
    "home.result.select": "เลือก",
    "home.result.travel": "การเดินทาง",
    "home.summary.adult": "ผู้ใหญ่",
    "home.summary.adults": "ผู้ใหญ่",
    "home.summary.child": "เด็ก",
    "home.summary.children": "เด็ก",
    "home.title.hotelsIn": "โรงแรมใน {destination}",
    "home.title.holidayPackages": "แพ็กเกจวันหยุด",
    "home.card.from": "เริ่มต้น",
    "home.card.offer": "ข้อเสนอ",
    "home.card.destination": "จุดหมายปลายทาง",
    "home.card.explore": "สำรวจตัวเลือกการเดินทางที่ SKANDI คัดสรร",
    "home.card.limited": "มีจำนวนจำกัด ราคาสุดท้ายจะยืนยันก่อนชำระเงิน",
    "home.card.lastMinute": "นาทีสุดท้าย",
    "home.card.lastMinuteText": "ค้นหาการเดินทางที่ออกเดินทางเร็ว ๆ นี้",
    "home.card.flightHotel": "เที่ยวบิน + โรงแรม",
    "home.card.flightHotelText": "รวมเที่ยวบินแบบสดกับโรงแรม",
    "home.card.onlyFlights": "เฉพาะเที่ยวบิน",
    "home.card.onlyFlightsText": "ค้นหาข้อเสนอเที่ยวบินแบบสด",
    "home.card.onlyHotels": "เฉพาะโรงแรม",
    "home.card.onlyHotelsText": "ดูที่พักโรงแรมและรายละเอียด",
    "home.card.signatureCollection": "Signature Collection",
    "home.card.signatureCollectionText": "แพ็กเกจ SKANDI ที่คัดสรร",
    "home.card.travelGuides": "คู่มือท่องเที่ยว",
    "home.card.travelGuidesText": "สำรวจจุดหมายปลายทางก่อนจอง",
    "home.why.curated": "การเดินทางที่คัดสรร",
    "home.why.curatedText": "SKANDI ผสานองค์ประกอบการเดินทางแบบสดกับจุดหมายปลายทาง โรงแรม และบริการท้องถิ่นที่คัดสรร",
    "home.why.secure": "การจองที่ปลอดภัย",
    "home.why.secureText": "ราคาและที่ว่างจะได้รับการตรวจสอบอีกครั้งก่อนชำระเงิน",
    "home.why.documents": "เอกสารในที่เดียว",
    "home.why.documentsText": "การเดินทาง คำสั่งซื้อ และเอกสารการเดินทางเชื่อมต่อกับโปรไฟล์ของฉัน",
    "home.why.support": "ดูแลตลอดการเดินทาง",
    "home.why.supportText": "ความช่วยเหลือก่อน ระหว่าง และหลังการเดินทาง",
    "home.trust.noSurprise": "ไม่มีค่าใช้จ่ายที่ไม่คาดคิด",
    "home.trust.noSurpriseText": "ยืนยันที่ว่างสุดท้ายก่อนชำระเงิน",
    "home.trust.packageClarity": "แพ็กเกจที่ชัดเจน",
    "home.trust.packageClarityText": "แสดงเที่ยวบิน โรงแรม และบริการท้องถิ่นไว้ด้วยกัน",
    "home.trust.myProfile": "โปรไฟล์ของฉัน",
    "home.trust.myProfileText": "การเดินทางและเอกสารยังคงเข้าถึงได้",
    "home.trust.club": "SKANDI Club",
    "home.trust.clubText": "คะแนนและข้อเสนอสำหรับสมาชิกเชื่อมต่อกัน",
    "toast.newsletterThanks": "ขอบคุณที่สมัครรับข่าวสาร",
    "toast.newsletterFailed": "การสมัครรับข่าวสารล้มเหลว"
  }
};


let SKANDI_USER_SETTINGS = { language:"EN", currency:"USD" };
const SKANDI_LANGUAGES = ["EN","SV","NO","DA","ES","FI","FR-FR","FR-CA","DE","TH"];
const SKANDI_CURRENCIES = ["USD","SEK","NOK","DKK","EUR"];
const SKANDI_LOCALES = {
  EN:"en-US", SV:"sv-SE", NO:"nb-NO", DA:"da-DK", ES:"es-ES",
  FI:"fi-FI", "FR-FR":"fr-FR", "FR-CA":"fr-CA", DE:"de-DE", TH:"th-TH"
};

const HOME_PLANNING_COPY = {
  "arrivalAirport": ["Arrival Airport", "Ankomstflygplats", "Ankomstflyplass", "Ankomstlufthavn", "Saapumislentoasema"],
  "searchType": ["Search by trip type", "Sök efter restyp", "Søk etter reisetype", "Søg efter rejsetype", "Hae matkatyypin mukaan"],
  "signaturePackages": ["Signature packages", "Signature-paket", "Signature-pakker", "Signature-pakker", "Signature-paketit"],
  "searchSignature": ["Search Signature packages", "Sök Signature-paket", "Søk Signature-pakker", "Søg Signature-pakker", "Hae Signature-paketteja"],
  "airportPlaceholder": ["City or airport", "Stad eller flygplats", "By eller flyplass", "By eller lufthavn", "Kaupunki tai lentoasema"],
  "datePlaceholder": ["Select dates", "Välj datum", "Velg datoer", "Vælg datoer", "Valitse päivät"],
  "collectionShort": ["Collection", "Kollektionen", "Kolleksjonen", "Kollektion", "Kokoelma"],
  "swap": ["Swap origin and destination", "Byt plats på avreseort och resmål", "Bytt om avreise og reisemål", "Byt afrejse og rejsemål", "Vaihda lähtöpaikka ja kohde"],
  "destinationPlaceholder": ["City or resort", "Stad eller resmål", "By eller reisemål", "By eller rejsemål", "Kaupunki tai matkakohde"],
  "travelers": ["Travelers", "Resenärer", "Reisende", "Rejsende", "Matkustajat"],
  "done": ["Done", "Klar", "Ferdig", "Færdig", "Valmis"],
  "direct": ["Nonstop only", "Endast direktflyg", "Kun direktefly", "Kun direkte fly", "Vain suorat lennot"],
  "continue": ["Continue planning", "Fortsätt planera", "Fortsett planleggingen", "Fortsæt planlægningen", "Jatka suunnittelua"],
  "draftCopy": ["Your booking is ready to continue in this browser.", "Fortsätt din påbörjade bokning i den här webbläsaren.", "Fortsett bestillingen du startet i denne nettleseren.", "Fortsæt din påbegyndte booking i denne browser.", "Jatka varausta tässä selaimessa."],
  "resume": ["Resume booking", "Fortsätt boka", "Fortsett bestillingen", "Fortsæt booking", "Jatka varausta"],
  "repeat": ["Repeat last search", "Sök igen", "Søk på nytt", "Søg igen", "Hae uudelleen"],
  "updateDates": ["Choose new dates", "Välj nya datum", "Velg nye datoer", "Vælg nye datoer", "Valitse uudet päivät"],
  "pickNewDates": ["Your previous dates have passed. Choose new dates to search again.", "Dina tidigare datum har passerat. Välj nya datum för att söka igen.", "De tidligere datoene har passert. Velg nye datoer for å søke på nytt.", "Dine tidligere datoer er passeret. Vælg nye datoer for at søge igen.", "Aiemmat päivämäärät ovat menneet. Hae uudelleen uusilla päivillä."],
  "trips": ["My Trips", "Mina resor", "Mine reiser", "Mine rejser", "Omat matkat"],
  "tripsCopy": ["Find your bookings and travel documents in My SKANDI.", "Hitta bokningar och resehandlingar i My SKANDI.", "Finn bestillinger og reisedokumenter i My SKANDI.", "Find bookinger og rejsedokumenter i My SKANDI.", "Löydä varaukset ja matkustusasiakirjat My SKANDIsta."],
  "upcomingTrip": ["View your upcoming trip and travel documents in My SKANDI.", "Se din kommande resa och dina resehandlingar i My SKANDI.", "Se din kommende reise og reisedokumentene i My SKANDI.", "Se din kommende rejse og dine rejsedokumenter i My SKANDI.", "Katso tuleva matkasi ja sen asiakirjat My SKANDIsta."],
  "map": ["Explore the map", "Utforska kartan", "Utforsk kartet", "Udforsk kortet", "Tutustu karttaan"],
  "filters": ["Filter trip ideas", "Filtrera reseidéer", "Filtrer reiseideer", "Filtrér rejseidéer", "Suodata matkaideoita"],
  "destinations": ["Destinations", "Resmål", "Reisemål", "Rejsemål", "Matkakohteet"],
  "resorts": ["Resorts", "Semesterorter", "Feriesteder", "Feriesteder", "Lomakohteet"],
  "countries": ["Countries", "Länder", "Land", "Lande", "Maat"],
  "packages": ["Packages", "Paketresor", "Pakkereiser", "Pakkerejser", "Pakettimatkat"],
  "guidedTours": ["Guided tours", "Guidade turer", "Guidede turer", "Guidede ture", "Opastetut retket"],
  "activities": ["Activities", "Aktiviteter", "Aktiviteter", "Aktiviteter", "Aktiviteetit"],
  "transfers": ["Transfers", "Transfer", "Transport", "Transfer", "Kuljetukset"],
  "swapUnavailable": ["Choose a destination for the new route.", "Välj ett resmål för den nya rutten.", "Velg et reisemål for den nye ruten.", "Vælg et rejsemål til den nye rute.", "Valitse kohde uudelle reitille."],
  "stayTotal": ["Stay total", "Totalt för boendet", "Totalt for oppholdet", "I alt for opholdet", "Majoitus yhteensä"],
  "recentEstimate": ["Recent estimate", "Senaste prisuppskattning", "Nylig prisanslag", "Seneste prisoverslag", "Tuore hinta-arvio"],
  "roomCount": ["Rooms {n}", "Rum {n}", "Rom {n}", "Værelser {n}", "Huoneita {n}"],
  "guestCount": ["Travelers {n}", "Resenärer {n}", "Reisende {n}", "Rejsende {n}", "Matkustajia {n}"],
  "ideaCount": ["Trip ideas shown {n}", "Visade reseidéer {n}", "Reiseideer vist {n}", "Viste rejseidéer {n}", "Näytettyjä matkaideoita {n}"],
  "checkAvailability": ["Check availability", "Kontrollera tillgänglighet", "Sjekk tilgjengelighet", "Se tilgængelighed", "Tarkista saatavuus"],
  "viewDetails": ["View details", "Visa detaljer", "Se detaljer", "Se detaljer", "Katso tiedot"],
  "budget": ["Max trip total", "Maxpris för resan", "Makspris for reisen", "Makspris for rejsen", "Matkan enimmäishinta"],
  "otherAirports": ["Other departure airports", "Andra avreseflygplatser", "Andre avreiseflyplasser", "Andre afrejselufthavne", "Muut lähtölentoasemat"],
  "services": ["The SKANDI way to travel", "Res med SKANDI", "Reis med SKANDI", "Rejs med SKANDI", "Matkusta SKANDIn kanssa"],
  "selectCopy": ["Independent travel with access to additional SKANDI services online.", "Res på egen hand och boka SKANDIs tilläggstjänster online.", "Reis på egen hånd med tilgang til SKANDIs ekstratjenester på nett.", "Rejs på egen hånd med adgang til SKANDIs tilvalg online.", "Omatoimimatka ja SKANDIn lisäpalvelut verkossa."],
  "signatureCopy": ["On eligible packages, we meet you at the airport, take you to your hotel and provide a destination guide.", "I utvalda paket möter vi dig på flygplatsen, kör dig till hotellet och erbjuder en guide på resmålet.", "På utvalgte pakkereiser møter vi deg på flyplassen, kjører deg til hotellet og tilbyr en guide på reisemålet.", "På udvalgte pakkerejser møder vi dig i lufthavnen, kører dig til hotellet og tilbyder en guide på rejsemålet.", "Valituilla pakettimatkoilla tapaamme lentoasemalla, kuljetamme hotellille ja tarjoamme kohdeoppaan."],
  "excelsiorCopy": ["Selected five-star stays with a personal coordinator and private arrival transfers. Airport benefits vary by destination.", "Utvalda femstjärniga hotell med personlig samordnare och privat transfer vid ankomst. Flygplatsförmåner varierar.", "Utvalgte femstjerners opphold med personlig koordinator og privat transport ved ankomst. Flyplassfordeler varierer.", "Udvalgte femstjernede ophold med personlig koordinator og privat transfer ved ankomst. Lufthavnsfordele varierer.", "Valikoituja viiden tähden hotelleja, henkilökohtainen yhteyshenkilö ja yksityinen tulokuljetus. Lentoasemaedut vaihtelevat."],
  "collectionCopy": ["Handpicked hotels for travelers who choose the stay first.", "Handplockade hotell för dig som väljer boendet först.", "Håndplukkede hoteller for deg som velger oppholdet først.", "Håndplukkede hoteller til dig, der vælger opholdet først.", "Huolella valittuja hotelleja, kun majoitus ratkaisee."],
  "collectionAction": ["Explore the Collection", "Utforska kollektionen", "Utforsk kolleksjonen", "Udforsk kollektionen", "Tutustu kokoelmaan"],
  "voyCopy": ["Destination stories from the SKANDI travel magazine.", "Resereportage från SKANDIs resemagasin.", "Reisereportasjer fra SKANDIs reisemagasin.", "Rejsefortællinger fra SKANDIs rejsemagasin.", "Matkajuttuja SKANDIn matkalehdestä."],
  "voyAction": ["Read VOY", "Läs VOY", "Les VOY", "Læs VOY", "Lue VOY"],
  "readStory": ["Read the story", "Läs reportaget", "Les reportasjen", "Læs artiklen", "Lue juttu"],
  "tours": ["Tours & activities", "Utflykter och aktiviteter", "Turer og aktiviteter", "Udflugter og aktiviteter", "Retket ja aktiviteetit"],
  "cars": ["Car rental", "Hyrbil", "Leiebil", "Biludlejning", "Autonvuokraus"]
};
["EN","SV","NO","DA","FI"].forEach((language,index)=>{
  for (const [key, values] of Object.entries(HOME_PLANNING_COPY)) I18N[language]["home.plan."+key]=values[index];
});

const HOME_COMMERCIAL_COPY={
  budgetTitle:["Plan around your budget","Planera utifrån din budget","Planlegg etter budsjettet ditt","Planlæg efter dit budget","Suunnittele budjettisi mukaan"],
  budgetCopy:["Set a maximum total for your flight and hotel search. Compare available trips using the same travelers and dates.","Ange ett maxbelopp för flyg och hotell. Jämför resor med samma resenärer och datum.","Sett en makspris for fly og hotell. Sammenlign reiser med samme reisende og datoer.","Angiv en makspris for fly og hotel. Sammenlign rejser med samme rejsende og datoer.","Aseta lennon ja hotellin enimmäishinta. Vertaa matkoja samoilla matkustajilla ja päivillä."],
  useBudget:["Search within budget","Sök inom budget","Søk innenfor budsjett","Søg inden for budget","Hae budjetin rajoissa"],
  flightStatus:["Flight status","Flygstatus","Flystatus","Flystatus","Lennon tila"],
  support:["Travel support","Resesupport","Reisehjelp","Rejsehjælp","Matkatuki"],
  offers:["Featured packages","Utvalda paketresor","Utvalgte pakkereiser","Udvalgte pakkerejser","Valikoidut pakettimatkat"],
  searchPackages:["Search packages","Sök paketresor","Søk pakkereiser","Søg pakkerejser","Hae pakettimatkoja"],
  offersCopy:["Explore selected packages and check current availability.","Utforska utvalda paket och kontrollera tillgänglighet.","Utforsk utvalgte pakker og sjekk tilgjengelighet.","Se udvalgte pakker og tjek tilgængelighed.","Tutustu valikoituihin paketteihin ja tarkista saatavuus."],
  destinations:["Explore our destinations","Utforska våra resmål","Utforsk reisemålene våre","Udforsk vores rejsemål","Tutustu matkakohteisiimme"],
  destinationsCopy:["Browse by season or interest, then pick a place to plan your trip.","Utforska resmål efter säsong eller intresse och välj sedan vart du vill resa.","Utforsk reisemål etter sesong eller interesse, og velg hvor du vil reise.","Gå på opdagelse efter sæson eller interesse, og vælg dit rejsemål.","Tutustu kohteisiin vuodenajan tai kiinnostuksen mukaan ja valitse matkakohteesi."],
  interests:["Travel interests","Reseintressen","Reiseinteresser","Rejseinteresser","Matkailukiinnostukset"],
  all:["All","Alla","Alle","Alle","Kaikki"],
  family:["Family","Familj","Familie","Familie","Perhe"],
  beach:["Sun & beach","Sol & bad","Sol & strand","Sol & strand","Aurinko ja ranta"],
  city:["City breaks","Storstadsresor","Storbyferie","Storbyferie","Kaupunkilomat"],
  couples:["Travel for two","Resor för två","Reiser for to","Rejser for to","Matkat kahdelle"],
  nature:["Adventure & nature","Äventyr & natur","Eventyr & natur","Eventyr & natur","Seikkailu ja luonto"],
  culture:["Culture & discovery","Kultur & upptäckter","Kultur & oppdagelser","Kultur & oplevelser","Kulttuuri ja elämykset"],
  hotels:["Handpicked hotels","Handplockade hotell","Håndplukkede hoteller","Håndplukkede hoteller","Huolella valitut hotellit"],
  hotelsCopy:["Discover selected stays, including hotels in the SKANDI Collection.","Upptäck utvalda boenden, inklusive hotell i SKANDI Collection.","Oppdag utvalgte opphold, inkludert hoteller i SKANDI Collection.","Oplev udvalgte ophold, herunder hoteller i SKANDI Collection.","Tutustu valittuihin majoituksiin, myös SKANDI Collection -hotelleihin."],
  hotelFilters:["Hotel collections","Hotellkollektioner","Hotellkolleksjoner","Hotelkollektioner","Hotellikokoelmat"],
  experiences:["Make more of your journey","Få ut mer av din resa","Få mer ut av reisen","Få mere ud af rejsen","Saa enemmän irti matkastasi"],
  experiencesCopy:["Discover featured tours, experiences and local services.","Upptäck utvalda utflykter, upplevelser och lokala tjänster.","Oppdag utvalgte turer, opplevelser og lokale tjenester.","Oplev udvalgte ture, oplevelser og lokale tjenester.","Tutustu valittuihin retkiin, elämyksiin ja paikallisiin palveluihin."],
  serviceType:["Service type","Typ av tjänst","Tjenestetype","Servicetype","Palvelutyyppi"],
  extras:["Complete your journey","Komplettera din resa","Fullfør reisen","Gør rejsen komplet","Täydennä matkaasi"],
  airportTransfers:["Airport transfers","Flygplatstransfer","Flyplasstransport","Lufthavnstransfer","Lentokenttäkuljetukset"],
  insurance:["Travel insurance","Reseförsäkring","Reiseforsikring","Rejseforsikring","Matkavakuutus"],
  manageExtras:["Manage travel extras","Hantera tillval","Administrer tillegg","Administrer tilvalg","Hallitse lisäpalveluja"],
  store:["The Store","The Store","The Store","The Store","The Store"],
  club:["A more rewarding way to travel","Ett mer givande sätt att resa","En mer givende måte å reise på","En mere givende måde at rejse på","Palkitsevampi tapa matkustaa"],
  clubCopy:["Discover membership, points and benefits through SKANDI Club.","Upptäck medlemskap, poäng och förmåner i SKANDI Club.","Oppdag medlemskap, poeng og fordeler i SKANDI Club.","Oplev medlemskab, point og fordele i SKANDI Club.","Tutustu SKANDI Clubin jäsenyyteen, pisteisiin ja etuihin."],
  clubAction:["Explore SKANDI Club","Utforska SKANDI Club","Utforsk SKANDI Club","Udforsk SKANDI Club","Tutustu SKANDI Clubiin"],
  before:["Before you travel","Innan du reser","Før du reiser","Før du rejser","Ennen matkaa"],
  baggage:["Baggage information","Bagageinformation","Bagasjeinformasjon","Bagageinformation","Matkatavaratiedot"],
  passport:["Passport & visa","Pass & visum","Pass & visum","Pas & visum","Passi ja viisumi"],
  airports:["Airports & airlines","Flygplatser & flygbolag","Flyplasser & flyselskaper","Lufthavne & flyselskaber","Lentoasemat ja lentoyhtiöt"],
  assistance:["Special assistance","Särskild assistans","Spesiell assistanse","Særlig assistance","Erityisavustus"],
  season:["Popular season","Populär säsong","Populær sesong","Populær sæson","Suosittu matkakausi"],
  noMatches:["No matching items in this selection.","Inga matchande alternativ i urvalet.","Ingen treff i utvalget.","Ingen matchende resultater i udvalget.","Valinnassa ei ole vastaavia kohteita."]
};
["EN","SV","NO","DA","FI"].forEach((language,index)=>{
  for(const [key,values] of Object.entries(HOME_COMMERCIAL_COPY))I18N[language]["home.commercial."+key]=values[index];
});

function skandiTranslate(key, fallback="") {
  const language = SKANDI_USER_SETTINGS?.language || "EN";
  return I18N[language]?.[key] || I18N.EN?.[key] || fallback || key;
}

function skandiInterpolate(key, values = {}, fallback = "") {
  let output = skandiTranslate(key, fallback);
  Object.entries(values).forEach(([name, value]) => {
    output = output.replaceAll(`{${name}}`, String(value ?? ""));
  });
  return output;
}

function skandiLocale() {
  return SKANDI_LOCALES[SKANDI_USER_SETTINGS.language] || "en-US";
}

function setOptionText(selectId, value, key) {
  const select = document.getElementById(selectId);
  if (!select) return;
  const option = Array.from(select.options).find((entry) => String(entry.value) === String(value));
  if (option) option.textContent = skandiTranslate(key, option.textContent);
}

function applyControlTranslations() {
  setOptionText("travelClass", "ECONOMY", "home.option.economy");
  setOptionText("travelClass", "PREMIUM_ECONOMY", "home.option.premiumEconomy");
  setOptionText("travelClass", "BUSINESS", "home.option.business");
  setOptionText("travelClass", "FIRST", "home.option.first");
  setOptionText("stops", "false", "home.option.anyStops");
  setOptionText("stops", "true", "home.option.nonstopOnly");

  setOptionText("hol-nights", "7", "home.option.week1");
  setOptionText("hol-nights", "10", "home.option.nights10");
  setOptionText("hol-nights", "14", "home.option.weeks2");
  setOptionText("hol-nights", "21", "home.option.weeks3");
  setOptionText("sig-nights", "7", "home.option.nights7");
  setOptionText("sig-nights", "10", "home.option.nights10");
  setOptionText("sig-nights", "14", "home.option.nights14");

}

function applyTranslations() {
  const language = SKANDI_USER_SETTINGS?.language || "EN";
  document.documentElement.lang = {
    EN:"en",SV:"sv",NO:"no",DA:"da",ES:"es",FI:"fi",
    "FR-FR":"fr-FR","FR-CA":"fr-CA",DE:"de",TH:"th"
  }[language] || "en";

  document.querySelectorAll("[data-i18n]").forEach((element) => {
    const key = element.getAttribute("data-i18n");
    const value = skandiTranslate(key, element.textContent || "");
    if (value) element.innerHTML = value;
  });

  document.querySelectorAll("[data-i18n-placeholder]").forEach((element) => {
    const key = element.getAttribute("data-i18n-placeholder");
    const value = skandiTranslate(key, element.getAttribute("placeholder") || "");
    if (value) element.setAttribute("placeholder", value);
  });

  document.querySelectorAll("[data-i18n-aria-label]").forEach((element) => {
    const key = element.getAttribute("data-i18n-aria-label");
    const value = skandiTranslate(key, element.getAttribute("aria-label") || "");
    if (value) element.setAttribute("aria-label", value);
  });

  applyControlTranslations();
  [...$("package-cabin").options].forEach((option,i)=>option.textContent=$("travelClass").options[i].textContent);
  monthOptions();
  updateMiniSearch();

  if (window.__SKANDI_HOME_BOOTED__) {
    applyDateLabelsOnly();
    if (dateDraft) renderCalendar();
    renderPax();
    renderDiscovery();
    renderPlanning();
    renderVoyCard();
    renderStoreAd();
    renderAlternativeAirports();
    applyHomePresentation(state.presentation);
    renderScene();

    if (state.lastResults?.length) {
      renderResults(state.lastResults);
    } else if (state.lastSearch) {
      $("selectorTitle").textContent = titleForSearch(state.lastSearch);
      $("selectorSummary").textContent = summaryForSearch(state.lastSearch);
    }
  }
}

function applyCurrencyPreference(currency) {
  const selected = SKANDI_CURRENCIES.includes(String(currency || "").toUpperCase())
    ? String(currency).toUpperCase()
    : "USD";

  ["currencyFlights","currencyHolidays","currencyHotels","currencySignature"].forEach((id) => {
    const select = document.getElementById(id);
    if (select && Array.from(select.options).some((option) => option.value === selected || option.text === selected)) {
      select.value = selected;
    }
  });
}

function updateSettingsControls() {
  const { language, currency } = SKANDI_USER_SETTINGS;

  ["langSelect","mobileLangSelect","welcomeLang"].forEach((id) => {
    const element = document.getElementById(id);
    if (element) element.value = language;
  });

  ["currSelect","mobileCurrSelect","welcomeCurr"].forEach((id) => {
    const element = document.getElementById(id);
    if (element) element.value = currency;
  });

  applyCurrencyPreference(currency);
}

function saveSkandiSettings(language, currency, notifyParent = true) {
  const previous = JSON.stringify(SKANDI_USER_SETTINGS);
  SKANDI_USER_SETTINGS = {
    language: SKANDI_LANGUAGES.includes(language) ? language : "EN",
    currency: SKANDI_CURRENCIES.includes(currency) ? currency : "USD"
  };

  try {
    localStorage.setItem("skandi_user_settings", JSON.stringify(SKANDI_USER_SETTINGS));
  } catch (_) {}

  updateSettingsControls();
  applyTranslations();

  if(previous!==JSON.stringify(SKANDI_USER_SETTINGS))window.dispatchEvent(new CustomEvent("skandi:settings-changed", {
    detail: { ...SKANDI_USER_SETTINGS }
  }));

  if (notifyParent) {
    postToParent({
      source:"SKANDI_CUSTOMER_HEADER_EXPANDBAR",
      type:"UPDATE_SETTINGS",
      payload:{ ...SKANDI_USER_SETTINGS }
    });
  }
}

let SKANDI_SETTINGS_INITIALIZED = false;

function initializeSkandiSettings() {
  if (SKANDI_SETTINGS_INITIALIZED) {
    updateSettingsControls();
    applyTranslations();
    return;
  }

  SKANDI_SETTINGS_INITIALIZED = true;
  let stored = null;

  try {
    stored = JSON.parse(localStorage.getItem("skandi_user_settings") || "null");
  } catch (_) {
    stored = null;
  }

  if (stored && SKANDI_LANGUAGES.includes(stored.language)) {
    SKANDI_USER_SETTINGS = {
      language: stored.language,
      currency: SKANDI_CURRENCIES.includes(stored.currency) ? stored.currency : "USD"
    };
  } else {
    SKANDI_USER_SETTINGS = { language:"EN", currency:"USD" };
    const welcomeModal = document.getElementById("welcomeSettingsModal");
    if (welcomeModal && !window.skandiMarket) welcomeModal.classList.add("active");
  }

  updateSettingsControls();
  applyTranslations();
}


const state = {
  airports: [],
  destinations: [],
  searchDestinations: [],
  hotels: [],
  offers: [],
  comparedHotels: [],
  expandedGrids: new Set(),
  mapOpen: false,
  leavingSoon: false,
  facet: "",
  hotelFacet:"", experienceFacet:"", interestFacet:"",
  planning: {},
  editingSearch: false,
  packageBudget: null,
  voyStory: null,
  presentation: null,
  sync: null,
  lastBootstrapAt: 0,
  activeTab: "holidays",
  adults: 2,
  children: 0,
  infants: 0,
  childAges: [],
  infantAges: [],
  dateRanges: {
    flights:{from:"",to:""},
    holidays:{from:"",to:""},
    hotels:{from:"",to:""},
    signature:{from:"",to:""}
  },
  activeDateRange:"holidays",
  calendarMonth: new Date(new Date().getFullYear(), new Date().getMonth(), 1),
  lastSearch: null,
  lastResults: [],
  locationsLoaded: false,
  bootstrapId: "",
  hasBootstrapped: false
};

function $(id){ return document.getElementById(id); }
const pending = {bootstrap:null,locations:null,search:null,selection:null};
let requestSerial=0, readyTimer=null, locationRetryAt=0;
function showBridgeStatus(message, error=false, retry=false) {
  const box=$("homeConnectionStatus");
  box.hidden=!message;box.className="status-card"+(error?" error":"");
  box.innerHTML=message?esc(message):"";
  if(retry){
    $("home-loading").hidden=true;
    if(state.retryPlan)$("plan-answer").textContent=message;
    const button=document.createElement("button");
    button.type="button";button.textContent="Retry";button.style.marginLeft="12px";
    button.onclick=()=>{$("home-loading").hidden=false;requestBootstrap(true);};box.appendChild(button);
  }
}
function releaseRequest(key, requestId) {
  const item=pending[key];
  if(!item||item.requestId!==requestId)return false;
  clearTimeout(item.timer);pending[key]=null;return true;
}
function send(type,payload={}) {
  if(type==="HOME_NAVIGATE")return navigateParent(payload.path);
  const key={HOME_READY:"bootstrap",HOME_REFRESH:"bootstrap",HOME_LOCATIONS_REQUEST:"locations",HOME_SEARCH:"search",HOME_SELECT_OFFER:"selection"}[type];
  if(!key)return postToParent({source:SOURCE,type,payload,timestamp:new Date().toISOString()});
  if(pending[key]&&type!=="HOME_REFRESH"){
    if(type==="HOME_READY")postToParent(pending[key].message);
    return pending[key].requestId;
  }
  if(key==="locations"&&Date.now()<locationRetryAt)return "";
  if(pending[key])clearTimeout(pending[key].timer);
  const requestId="HOME-"+Date.now()+"-"+(++requestSerial);
  const message={source:SOURCE,type,payload,requestId,timestamp:new Date().toISOString()};
  if(key==="bootstrap")state.bootstrapId=requestId;
  const ms=key==="search"?90000:key==="selection"?90000:35000;
  const timer=setTimeout(()=>{
    if(pending[key]?.requestId!==requestId)return;
    if(key==="selection"){
      pending[key].timer=null;showPageLoader(false);
      showStatus("Your offer is still being processed. Please wait for confirmation before selecting another offer.");
      return; // Never replay a cart mutation after a timeout.
    }
    pending[key]=null;
    if(key==="bootstrap"){
      clearInterval(readyTimer);readyTimer=null;
      showBridgeStatus("Home could not finish loading. Please retry.",true,true);
    } else if(key==="locations"){
      locationRetryAt=Date.now()+3000;
      showBridgeStatus("Locations could not be loaded. Please retry.",true,true);
    } else handleError("Search took too long. Please try again.");
  },ms);
  pending[key]={requestId,message,timer};
  postToParent(message);return requestId;
}
function requestBootstrap(refresh=false) {
  send(refresh?"HOME_REFRESH":"HOME_READY",{
    settings:{...SKANDI_USER_SETTINGS},
    priceSearch:{currency:SKANDI_USER_SETTINGS.currency,language:SKANDI_USER_SETTINGS.language,checkInDate:state.dateRanges.holidays.from,checkOutDate:state.dateRanges.holidays.to,
      adults:state.adults,children:state.children,infants:state.infants,
      childAges:[...state.childAges],infantAges:[...state.infantAges],rooms:1}
  });
}
function stayGuestsForHome() {
  return [...Array.from({length:state.adults},()=>({type:"adult"})),
    ...[...state.childAges,...state.infantAges].map(age=>({type:"child",age}))];
}
function selectHomeOffer(index) {
  if(pending.search||pending.selection)return;
  const offer=state.lastResults[index];if(!offer)return;
  document.querySelectorAll("#flight-results-list .select-flight-btn").forEach(button=>button.disabled=true);
  send("HOME_SELECT_OFFER",{offer,search:state.lastSearch});
}
function esc(v=""){ return String(v ?? "").replace(/[&<>"']/g, s => ({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#039;"}[s])); }
function escAttr(v=""){ return esc(v).replaceAll("`","&#096;"); }
function normalize(v=""){ return String(v || "").trim().toLowerCase(); }
function isoDate(date){ const y=date.getFullYear(); const m=String(date.getMonth()+1).padStart(2,"0"); const d=String(date.getDate()).padStart(2,"0"); return `${y}-${m}-${d}`; }
function todayPlus(days){ const d=new Date(); d.setDate(d.getDate()+days); return isoDate(d); }
function addMonths(date,amount){ return new Date(date.getFullYear(), date.getMonth()+amount, 1); }
function formatDate(dateString){
  if(!dateString)return "";
  const d=new Date(dateString+"T00:00:00");
  if(Number.isNaN(d.getTime()))return "";
  return d.toLocaleDateString(skandiLocale(),{month:"short",day:"numeric",year:"numeric"});
}
function formatCurrencyAmount(amount, currency = SKANDI_USER_SETTINGS.currency) {
  if (amount === "" || amount === null || amount === undefined) return "";
  const numeric = Number(String(amount).replace(/[^\d.-]/g, ""));
  if (!Number.isFinite(numeric)) return `${currency} ${amount}`;
  try {
    return new Intl.NumberFormat(skandiLocale(), {
      style:"currency",
      currency,
      maximumFractionDigits:0
    }).format(numeric);
  } catch (_) {
    return `${currency} ${numeric}`;
  }
}
function money(price={}) {
  if(price===null||price===undefined)return "";
  if(typeof price==="number")return formatCurrencyAmount(price);
  if(typeof price==="string")return price;
  const amount=price.amount??price.total??price.grandTotal??price.fromPrice??"";
  return amount===""?"":formatCurrencyAmount(amount,price.currency||price.currencyCode||SKANDI_USER_SETTINGS.currency);
}
function localizedRecordValue(record, field, fallback = "") {
  const language = SKANDI_USER_SETTINGS.language;
  const translations = record?.translations || record?.i18n || {};
  const normalized = language.toLowerCase().replace("-", "_");
  return translations?.[language]?.[field] ||
    translations?.[normalized]?.[field] ||
    record?.[`${field}_${normalized}`] ||
    record?.[field] ||
    fallback;
}
function localizedRecordList(record, field) {
  const value = localizedRecordValue(record, field, []);
  return Array.isArray(value) ? value : [];
}
const DATE_RANGE_CONFIG = {
  flights:{button:"dateRangeButton",fromInput:"depart",toInput:"return",fromLabel:"dateFromLabel",toLabel:"dateToLabel"},
  holidays:{button:"holDateRangeButton",fromInput:"hol-departure-date",toInput:"hol-return-date",fromLabel:"holDateFromLabel",toLabel:"holDateToLabel"},
  hotels:{button:"hotelDateRangeButton",fromInput:"hotel-in",toInput:"hotel-out",fromLabel:"hotelDateFromLabel",toLabel:"hotelDateToLabel"},
  signature:{button:"sigDateRangeButton",fromInput:"sig-departure-date",toInput:"sig-return-date",fromLabel:"sigDateFromLabel",toLabel:"sigDateToLabel"}
};
function nightsBetween(from,to){
  if(!from||!to)return 0;
  const a=new Date(from+"T00:00:00"), b=new Date(to+"T00:00:00");
  return Math.max(0,Math.round((b-a)/86400000));
}
let dateDraft = null;
let dateTrigger = null;
function applyDateLabelsOnly(){
  Object.entries(DATE_RANGE_CONFIG).forEach(([key,cfg])=>{
    const range=state.dateRanges[key]||{from:"",to:""};
    const fromInput=$(cfg.fromInput), toInput=$(cfg.toInput), fromLabel=$(cfg.fromLabel), toLabel=$(cfg.toLabel);
    if(fromInput)fromInput.value=range.from||"";
    if(toInput)toInput.value=range.to||"";
    const fromText=range.from?formatDate(range.from):skandiTranslate("home.fields.from");
    const toText=range.to?formatDate(range.to):skandiTranslate("home.fields.to");
    if(fromLabel)fromLabel.textContent=fromText;
    if(toLabel)toLabel.textContent=toText;
    const button = $(cfg.button);
    const empty = !range.from || !range.to;
    button.classList.toggle("is-empty", empty);
    button.setAttribute("aria-label", skandiTranslate("home.fields.travelDates")+", "+
      (empty ? skandiTranslate("home.plan.datePlaceholder") : fromText+" – "+toText));
  });
}

function normalizeSearchText(v=""){
  return String(v||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g," ").trim();
}
function locationCountry(value) {
  const country = String(value || "").trim();
  if (!/^[A-Za-z]{2}$/.test(country)) return country;
  try { return new Intl.DisplayNames([skandiLocale()], {type:"region"}).of(country.toUpperCase()) || country; }
  catch (_) { return country; }
}
function locationTitle(value) {
  return String(value || "").trim().toLocaleUpperCase(skandiLocale());
}
function airportOptions(remote = []) {
  const airports = new Map();
  for (const item of remote) {
    if (item.type === "AIRPORT" && !airports.has(item.iata)) airports.set(item.iata,item);
  }
  for (const item of state.airports) {
    const existing = airports.get(item.iata) || {};
    airports.set(item.iata, {
      ...existing, iata:item.iata, airportName:item.name || item.title || existing.airportName,
      city:item.city || existing.city, region:item.region || existing.region,
      countryCode:item.country || existing.countryCode, icao:item.icao || existing.icao,
      cityCode:item.cityCode || existing.cityCode
    });
  }
  return [...airports.values()].filter(item=>/^[A-Z]{3}$/.test(item.iata)).map(item=>{
    const {iata,icao,cityCode} = item;
    const title = String(item.airportName || iata).trim().replace(/\s*\([A-Z]{3}\)$/i,"");
    const city = item.city || "";
    const region = item.region || "";
    const country = locationCountry(item.countryCode || item.country);
    const geography = [region,country].filter(Boolean).join(", ");
    return {
      type:"AIRPORT", value:iata, iata, icao, cityCode, title, city, airportName:title, country,
      label:locationTitle(title)+" ("+iata+")",
      subtitle:[city,geography].filter(Boolean).join(" • "),
      terms:[region,cityCode,...(item.terms || [])]
    };
  });
}
function destinationOptions(requireAirport = false) {
  return state.searchDestinations.flatMap(item=>{
    const type = String(item.type || item.entityType || "").toUpperCase();
    const value = String(item.destinationCode || item.code || item.slug || "");
    const iata = String(item.iata || "").toUpperCase();
    const title = item.title || item.name || "";
    if (!["CITY","DESTINATION","AREA"].includes(type) || !value || !title || (requireAirport && !/^[A-Z]{3}$/.test(iata))) return [];
    const country = locationCountry(item.country);
    return [{
      id:item.id, image:item.image, type, value, iata, title, country,
      label:[locationTitle(title),item.region].filter(Boolean).join(" • "),
      subtitle:country,
      terms:[item.name,item.region,item.slug,iata, ...(Array.isArray(item.searchTerms) ? item.searchTerms : [])]
    }];
  });
}
function scoreLocationOption(item,query){
  const q=normalizeSearchText(query);
  if(!q)return ["CITY","DESTINATION","AREA"].includes(item.type)?600:400;
  const bracketed=String(query||"").match(/\(([A-Za-z]{3})\)/);
  if(bracketed && [item.iata,item.value].some(value=>String(value||"").toUpperCase()===bracketed[1].toUpperCase()))return 1300;
  const compact=q.replace(/\s+/g,"");
  if([item.value,item.iata,item.icao].map(v=>normalizeSearchText(v).replace(/\s+/g,"")).includes(compact))return 1200;
  let best=-1;
  for(const value of [item.value,item.iata,item.icao,item.title,item.city,item.airportName,item.country,...(item.terms||[])].filter(Boolean).map(normalizeSearchText)){
    if(value===q)best=Math.max(best,1100);
    else if(value.startsWith(q))best=Math.max(best,900);
    else if(value.split(" ").some(word=>word.startsWith(q)))best=Math.max(best,780);
    else if(value.includes(q))best=Math.max(best,620);
    else if(q.split(" ").filter(Boolean).length>1&&q.split(" ").filter(Boolean).every(term=>value.includes(term)))best=Math.max(best,560);
  }
  if(best>=0&&(["CITY","DESTINATION","AREA"].includes(item.type)))best+=25;
  return best;
}
function setupLocationSearch({inputId,valueId,boxId,kind,iataId="",typeId=""}){
  const input=$(inputId),hidden=$(valueId),box=$(boxId),iata=iataId?$(iataId):null,type=typeId?$(typeId):null;
  if(!input||!hidden||!box)return;
  input.setAttribute("role","combobox");
  input.setAttribute("aria-autocomplete","list");
  input.setAttribute("aria-controls",boxId);
  input.setAttribute("aria-expanded","false");
  box.setAttribute("role","listbox");
  let matches=[],activeIndex=-1,remote=[],requestId="",placeTimer=null,remoteUnavailable=false;
  let dismissed=false;
  const useProvider=kind==="airport";
  const placeKey=item=>item ? item.type+":"+item.value : "";
  function catalogLinks(query){
    const q=normalizeSearchText(query);
    if(useProvider||q.length<3)return [];
    const choices=kind==="destination"?state.hotels:[...state.hotels,...state.offers];
    return choices.filter(item=>["HOTEL","GUIDED_TOUR","ACTIVITY"].includes(item.entityType)&&
      safeRouteValue(item.href)&&normalizeSearchText(item.title||item.name).includes(q)).slice(0,3)
      .map(item=>({type:"LINK",value:item.href,label:(item.title||item.name)+" ↗",image:item.image,
        subtitle:skandiTranslate(DISCOVERY_CATEGORIES[item.entityType])+" · "+skandiTranslate("home.plan.viewDetails")}));
  }
  const available=()=>useProvider ? airportOptions(remote) : destinationOptions(kind==="package");
  const close=()=>{
    box.classList.remove("active");
    input.setAttribute("aria-expanded","false");
    input.removeAttribute("aria-activedescendant");
    activeIndex=-1;
  };
  const updateActive=(reveal=false)=>{
    const options=[...box.querySelectorAll(".airport-option")], active=options[activeIndex];
    options.forEach((el,index)=>el.setAttribute("aria-selected",String(index===activeIndex)));
    if(active){
      input.setAttribute("aria-activedescendant",active.id);
      if(reveal)active.scrollIntoView({block:"nearest"});
    } else input.removeAttribute("aria-activedescendant");
  };
  const render=()=>{
    if(dismissed)return;
    const highlighted=placeKey(matches[activeIndex]);
    matches=available().map(item=>({...item,_score:scoreLocationOption(item,input.value)})).filter(item=>item._score>=0).sort((a,b)=>b._score-a._score||String(a.title||"").localeCompare(String(b.title||""))).slice(0,10);
    matches.push(...catalogLinks(input.value));
    activeIndex=matches.findIndex(item=>placeKey(item)===highlighted);
    const catalogueReady=state.locationsLoaded;
    box.innerHTML=matches.length?matches.map((item,index)=>`<button type="button" class="airport-option" id="${boxId}-${index}" role="option" tabindex="-1" data-index="${index}">
      ${homeImage(item.image)?'<img class="suggestion-photo" alt="" src="'+escAttr(homeImage(item.image).href)+'">':item.iata?'<span class="suggestion-code">'+esc(item.iata)+'</span>':""}
      <span class="airport-option-copy"><strong>${esc(item.label)}</strong>${item.subtitle?"<small>"+esc(item.subtitle)+"</small>":""}</span>
    </button>`).join(""):`<div style="padding:13px 14px;color:#667482;font-size:12px">${remoteUnavailable?"Airport search is unavailable. Try another search.":catalogueReady?"No matching locations":"Loading destinations and airports…"}</div>`;
    if(remoteUnavailable&&matches.length)box.insertAdjacentHTML("beforeend",'<div style="padding:10px 14px;color:#667482;font-size:12px">Some locations could not be loaded. Saved locations are shown.</div>');
    box.classList.add("active");input.setAttribute("aria-expanded","true");
    updateActive();
  };
  const choose=item=>{
    if(!item)return;
    clearTimeout(placeTimer);requestId="";
    if(item.type==="LINK"){dismissed=true;close();input.blur();navigateParent(item.value);return;}
    if(useProvider)input.dataset.placeType="AIRPORT";
    input.value=item.label;
    hidden.value=item.value;
    if(iata)iata.value=item.iata||"";if(type)type.value=item.type||"";close();
    renderAlternativeAirports();
    if(window.innerWidth<=760)input.blur();
  };
  const resolveExact=()=>{
    if(hidden.value)return true;
    const q=normalizeSearchText(input.value);if(!q)return false;
    const locations=available();
    const exact = locations.filter(item=>[item.value,item.title,item.label,item.icao].map(normalizeSearchText).includes(q));
    const matchesCode = exact.length ? exact : locations.filter(item=>normalizeSearchText(item.iata)===q);
    if (matchesCode.length !== 1) return false;
    choose(matchesCode[0]);
    return true;
  };
  input.addEventListener("focus",()=>{
    dismissed=false;
    if(!state.locationsLoaded)send("HOME_LOCATIONS_REQUEST",{});
    render();
  });
  input.addEventListener("input",()=>{
    dismissed=false;
    activeIndex=-1;
    hidden.value="";if(iata)iata.value="";if(type)type.value="";
    if(useProvider)delete input.dataset.placeType;
    if(!state.locationsLoaded)send("HOME_LOCATIONS_REQUEST",{});
    if(useProvider){
      clearTimeout(placeTimer);remote=[];remoteUnavailable=false;requestId="";
      const query=input.value.trim();
      if(query.length>=2){
        requestId=`HOME-PLACES-${Date.now()}-${++requestSerial}`;const id=requestId;
        placeTimer=setTimeout(()=>postToParent({source:SOURCE,type:"HOME_FLIGHT_PLACES_QUERY",payload:{inputId,query},requestId:id,timestamp:new Date().toISOString()}),350);
      }
    }
    render();
  });
  input.addEventListener("keydown",e=>{
    if(e.key==="Escape"&&box.classList.contains("active")){
      dismissed=true;close();e.preventDefault();e.stopPropagation();return;
    }
    if(!box.classList.contains("active")&&["ArrowDown","ArrowUp"].includes(e.key)){
      dismissed=false;render();e.preventDefault();
    }
    if(!matches.length)return;
    if(e.key==="ArrowDown"){activeIndex=Math.min(matches.length-1,activeIndex+1);e.preventDefault();}
    else if(e.key==="ArrowUp"){activeIndex=activeIndex<0?matches.length-1:Math.max(0,activeIndex-1);e.preventDefault();}
    else if(e.key==="Enter"&&activeIndex>=0&&box.classList.contains("active")){choose(matches[activeIndex]);e.preventDefault();return;}
    else return;
    updateActive(true);
  });
  box.addEventListener("mousedown",e=>e.preventDefault());
  box.addEventListener("click",e=>{const opt=e.target.closest(".airport-option");if(opt)choose(matches[Number(opt.dataset.index||0)]);});
  input.addEventListener("blur",()=>setTimeout(()=>{
    if(document.activeElement!==input){resolveExact();close();}
  },120));
  input.__resolveLocationSelection=resolveExact;
  input.__refreshLocationSuggestions=render;
  if(useProvider)input.__acceptFlightPlaces=message=>{
    if(!requestId||message.requestId!==requestId||message.payload?.query!==input.value.trim())return;
    remote=Array.isArray(message.payload?.items)?message.payload.items:[];remoteUnavailable=message.payload?.unavailable===true;
    if(document.activeElement===input)render();
  };
}
function ensureLocationSelection(inputId){
  const input=$(inputId);
  return input&&typeof input.__resolveLocationSelection==="function"?input.__resolveLocationSelection():false;
}
function setupTabs(){
  document.querySelectorAll(".tab-btn").forEach(btn=>{
    btn.addEventListener("click",()=>{
      closeDatePicker();
      document.querySelectorAll(".tab-btn").forEach(b=>b.classList.remove("active"));
      document.querySelectorAll(".tab-panel").forEach(p=>p.classList.remove("active"));
      btn.classList.add("active");
      const signature = document.querySelector('.tab-btn[data-tab="signature"]');
      signature.hidden = btn !== signature;
      state.activeTab=btn.dataset.tab;
      expandSearch(true);
      $("home-length").value="";
      $("panel-"+state.activeTab).classList.add("active");
      renderAlternativeAirports();
    });
  });
}

function clampPax(type,value){
  let next=Number(value);
  if(type==="adults")next=Math.max(1,Math.min(9,next));
  if(type==="children")next=Math.max(0,Math.min(9,next));
  if(type==="infants")next=Math.max(0,Math.min(9,next));
  const draft={adults:state.adults,children:state.children,infants:state.infants,[type]:next};
  if(draft.infants>draft.adults)draft.infants=draft.adults;
  while(draft.adults+draft.children+draft.infants>9){
    if(type==="children"&&draft.children>0)draft.children--;
    else if(type==="infants"&&draft.infants>0)draft.infants--;
    else if(draft.children>0)draft.children--;
    else if(draft.infants>0)draft.infants--;
    else break;
  }
  state.adults=draft.adults; state.children=draft.children; state.infants=draft.infants;
  renderPax();
}
function renderPax(){
  document.querySelectorAll(".pax-row .counter").forEach(counter=>{
    const count=counter.querySelector("span"), type=counter.querySelector("[data-counter]").dataset.counter;
    count.textContent=state[type];
  });
  const rooms = $("hotel-rooms");
  for (const option of rooms.options) option.disabled = Number(option.value) > state.adults;
  if (Number(rooms.value) > state.adults) rooms.value = String(state.adults);
  state.childAges=state.childAges.slice(0,state.children);
  state.infantAges=state.infantAges.slice(0,state.infants);
  while(state.childAges.length<state.children)state.childAges.push(2);
  while(state.infantAges.length<state.infants)state.infantAges.push(0);
  document.querySelectorAll("[data-home-ages]").forEach(renderAgeFields);
}
function renderAgeFields(box){
  let html="";
  if(state.children>0){
    html+=`<div class="field-row">`;
    for(let i=0;i<state.children;i++){
      html+=`<div class="field"><label>${esc(skandiInterpolate("home.age.childLabel",{n:i+1}))}</label><select data-child-age="${i}">${Array.from({length:10},(_,x)=>x+2).map(age=>`<option value="${age}" ${state.childAges[i]===age?"selected":""}>${age}</option>`).join("")}</select></div>`;
    }
    html+=`</div>`;
  }
  if(state.infants>0){
    html+=`<div class="field-row">`;
    for(let i=0;i<state.infants;i++){
      html+=`<div class="field"><label>${esc(skandiInterpolate("home.age.infantLabel",{n:i+1}))}</label><select data-infant-age="${i}"><option value="0" ${state.infantAges[i]===0?"selected":""}>${esc(skandiTranslate("home.age.underOne"))}</option><option value="1" ${state.infantAges[i]===1?"selected":""}>1</option></select></div>`;
    }
    html+=`</div>`;
  }
  box.innerHTML=html;
  box.querySelectorAll("[data-child-age], [data-infant-age]").forEach(select=>{
    const isChild = select.hasAttribute("data-child-age");
    const ages = isChild ? state.childAges : state.infantAges;
    const index = Number(isChild ? select.dataset.childAge : select.dataset.infantAge);
    select.setAttribute("aria-label", skandiInterpolate(isChild?"home.age.childLabel":"home.age.infantLabel",{n:index+1}));
    select.onchange=()=>{ ages[index]=Number(select.value); };
  });
}

function renderCalendar(){
  const grid=$("calendarGrid"), locale=skandiLocale(), today=todayPlus(0);
  const firstMonth=state.calendarMonth;
  const months=window.innerWidth<=760?[firstMonth]:[firstMonth,addMonths(firstMonth,1)];
  const monthName=new Intl.DateTimeFormat(locale,{month:"long",year:"numeric"});
  const dayName=new Intl.DateTimeFormat(locale,{weekday:"long",month:"long",day:"numeric",year:"numeric"});
  const calendarLocale=typeof Intl.Locale==="function"?new Intl.Locale(locale):null;
  const weekInfo=calendarLocale?.getWeekInfo?.()||calendarLocale?.weekInfo;
  const firstWeekday=(weekInfo?.firstDay??7)%7;
  const activeDay=grid.contains(document.activeElement)?document.activeElement.dataset.date:"";

  $("home-month").value=isoDate(firstMonth).slice(0,7);
  $("calendarTitle").textContent=months.map(month=>monthName.format(month)).join(" – ");
  $("pickedFrom").textContent=formatDate(dateDraft.from)||"—";
  $("pickedTo").textContent=formatDate(dateDraft.to)||"—";
  $("prevMonth").disabled=isoDate(firstMonth).slice(0,7)<=today.slice(0,7);
  const choices=$("home-month").options;
  $("nextMonth").disabled=choices.length>0 && isoDate(firstMonth).slice(0,7)>=choices[choices.length-1].value;
  $("clearDates").disabled=!dateDraft.from&&!dateDraft.to;
  $("applyDates").disabled=!isCompleteDateDraft();
  $("dateSelectionHint").textContent=dateDraft.to?"":skandiTranslate(
    dateDraft.from?"home.date.selectTo":"home.date.selectFrom",
    dateDraft.from?"Choose the last date.":"Choose the first date."
  );
  grid.innerHTML=months.map(month=>renderMonth(month,{today,firstWeekday,monthName,dayName,locale})).join("");
  if(activeDay)grid.querySelector(`[data-date="${activeDay}"]:not(:disabled)`)?.focus({preventScroll:true});
}
function renderMonth(monthDate,{today,firstWeekday,monthName,dayName,locale}){
  const year=monthDate.getFullYear(), month=monthDate.getMonth();
  const leading=(monthDate.getDay()-firstWeekday+7)%7;
  const weekdays=Array.from({length:7},(_,index)=>new Date(2026,0,4+firstWeekday+index)
    .toLocaleDateString(locale,{weekday:"short"}));
  let days="<div aria-hidden=\"true\"></div>".repeat(leading);
  const dayCount=new Date(year,month+1,0).getDate();
  for(let day=1;day<=dayCount;day++){
    const date=new Date(year,month,day), value=isoDate(date);
    const selected=value===dateDraft.from||value===dateDraft.to;
    const inRange=dateDraft.from&&dateDraft.to&&value>dateDraft.from&&value<dateDraft.to;
    days+=`<button type="button" class="day-btn${selected?" selected":""}${inRange?" in-range":""}" data-date="${value}" aria-label="${escAttr(dayName.format(date))}" aria-pressed="${selected}" ${value<today?"disabled":""}>${day}</button>`;
  }
  return `<div class="month-box"><h4>${esc(monthName.format(monthDate))}</h4><div class="month-weekdays" aria-hidden="true">${weekdays.map(day=>`<div>${esc(day)}</div>`).join("")}</div><div class="month-days">${days}</div></div>`;
}
function isCompleteDateDraft(){
  return dateDraft?.from>=todayPlus(0)&&dateDraft.to>dateDraft.from;
}
function closeDatePicker(restoreFocus=false){
  if(!dateTrigger)return;
  $("datePickerOverlay").hidden=true;
  dateTrigger.setAttribute("aria-expanded","false");
  if(restoreFocus)dateTrigger.focus();
  dateTrigger=null;
  dateDraft=null;
}
function applyDates(restoreFocus=true){
  if(!isCompleteDateDraft())return false;
  state.dateRanges[state.activeDateRange]=dateDraft;
  applyDateLabelsOnly();
  closeDatePicker(restoreFocus);
  updateMiniSearch();
  return true;
}
function openDatePicker(button, month=""){
  if(button===dateTrigger){ closeDatePicker(true); return; }
  closeDatePicker();
  $("package-options").open=false;
  const travelers = button.closest(".tab-panel")?.querySelector(".home-travelers[open]");
  if (travelers) travelers.open = false;
  const mode=button.dataset.dateRange;
  state.activeDateRange=mode;
  dateDraft={...state.dateRanges[mode]};
  dateTrigger=button;
  const start = month ? month+"-01" : dateDraft.from;
  const firstDate=new Date((start>=todayPlus(0)?start:todayPlus(0))+"T00:00:00");
  state.calendarMonth=addMonths(firstDate,0);
  const picker=$("datePickerOverlay");
  button.closest(".date-field").appendChild(picker);
  button.setAttribute("aria-expanded","true");
  picker.hidden=false;
  renderCalendar();
  picker.querySelector(".calendar-scroll").scrollTop=0;
  requestAnimationFrame(()=>{
    if(dateTrigger!==button)return;
    picker.scrollIntoView({block:"nearest",inline:"nearest"});
    $("dateRangeHeading").focus({preventScroll:true});
  });
}
function setupDatePicker(){
  const picker=$("datePickerOverlay");
  document.querySelectorAll("[data-date-range]").forEach(button=>button.onclick=()=>openDatePicker(button));
  $("closeDatePicker").onclick=()=>closeDatePicker(true);
  $("prevMonth").onclick=()=>{state.calendarMonth=addMonths(state.calendarMonth,-1);renderCalendar();};
  $("nextMonth").onclick=()=>{state.calendarMonth=addMonths(state.calendarMonth,1);renderCalendar();};
  $("clearDates").onclick=()=>{dateDraft={from:"",to:""};renderCalendar();};
  $("applyDates").onclick=()=>applyDates();
  $("calendarGrid").addEventListener("click",event=>{
    const button=event.target.closest("[data-date]");
    if(!button||button.disabled||!dateDraft)return;
    const day=button.dataset.date;
    if($("home-length").value)dateDraft={from:day,to:stayEnd(day,$("home-length").value)};
    else if(!dateDraft.from||dateDraft.to||day<=dateDraft.from)dateDraft={from:day,to:""};
    else dateDraft.to=day;
    renderCalendar();
    picker.querySelector('[data-date="'+day+'"]')?.focus({preventScroll:true});
  });
  document.addEventListener("click",event=>{
    // Selecting a day redraws its button before this event reaches the document.
    if(dateDraft&&!event.composedPath().includes(picker)&&!event.target.closest("[data-date-range], [data-search], #plan-ideas"))closeDatePicker();
  });
  document.addEventListener("keydown",event=>{
    if(event.key==="Escape"&&dateDraft){event.preventDefault();closeDatePicker(true);}
  });
  const narrow=window.matchMedia?.("(max-width: 760px)");
  const syncWidth=()=>{if(dateDraft)renderCalendar();};
  if(narrow?.addEventListener)narrow.addEventListener("change",syncWidth);
  else narrow?.addListener?.(syncWidth);
}

function renderLocationData(payload={}){
  const airports=Array.isArray(payload.airports)?payload.airports:[];
  const destinations=Array.isArray(payload.searchDestinations) && payload.searchDestinations.length
    ? payload.searchDestinations
    : (Array.isArray(payload.destinations)?payload.destinations:[]);
  state.airports=airports;
  state.searchDestinations=destinations;
  state.locationsLoaded=true;
  state.locationSync=payload.sync||null;
  if(state.locationSync?.errors?.length) console.warn("[SKANDI Home] Location sync diagnostics:",state.locationSync.errors);
  // Re-render an open suggestion list immediately after async data arrives.
  ["from","to","hol-destination-search","hotel-destination-search","sig-destination-search","hol-from-search","sig-from-search"].forEach(id=>{
    const input=$(id); if(input===document.activeElement) input.__refreshLocationSuggestions?.();
  });
  renderAlternativeAirports();
  if(state.retryPlan && state.locationsLoaded)suggestPlan();
}

function renderBootstrap(payload={}){
  const content = payload.content || {};
  for (const key of ["destinations","hotels","offers"]) {
    if (Array.isArray(content[key])) state[key] = content[key];
  }
  if (Array.isArray(content.airports) && Array.isArray(content.searchDestinations)) {
    renderLocationData({airports:content.airports,searchDestinations:content.searchDestinations,sync:content.sync});
  }
  if(Array.isArray(content.destinations)||Array.isArray(content.hotels))$("home-loading").hidden=true;
  state.sync = content.sync || payload.sync || null;
  state.lastBootstrapAt = Date.now();
  if (state.sync?.errors?.length) console.warn("[SKANDI Home] Content sync diagnostics:", state.sync.errors);
  renderDiscovery();
}

const DISCOVERY_CATEGORIES = Object.freeze({
  DESTINATION:"home.plan.destinations",
  CITY:"home.plan.destinations",
  AREA:"home.plan.resorts",
  COUNTRY:"home.plan.countries",
  HOTEL:"home.tabs.hotels",
  PACKAGE:"home.plan.packages",
  GUIDED_TOUR:"home.plan.guidedTours",
  ACTIVITY:"home.plan.activities",
  TRANSFER:"home.plan.transfers",
  CAR_RENTAL:"home.plan.cars"
});

function imageIdentity(photo) {
  return photo?.pathname.replace(/\/v1\/(?:fill|fit|crop)\/.*$/, "").replace("/render/image/public/","/object/public/") || "";
}

function tripRelevance(item, recent) {
  if (!recent) return 0;
  const hotel = recent.accommodationId;
  if (hotel && [item.id,item.nuiteeHotelId,item.duffelAccommodationId].includes(hotel)) return 4;
  const key = normalize(recent.destinationCode || recent.destinationSlug);
  if (key && [item.code,item.slug,item.priceLookup?.destination].some(value=>normalize(value)===key)) return 3;
  const airport = recent.destinationIata || recent.destination;
  return airport && airport === (item.priceLookup?.iata || item.iata) ? 1 : 0;
}

function homeImage(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url : null;
  } catch (_) { return null; }
}

function priceExpiry(item){
  return item.priceExpiresAt?Date.parse(item.priceExpiresAt):Date.parse(item.priceCheckedAt)+900000;
}
function bookingCutoff(item){
  const raw=item.bookingDeadline;
  if(!raw)return Infinity;
  return /^\d{4}-\d{2}-\d{2}$/.test(raw)?Date.parse(raw+"T00:00:00Z")+86400000:Date.parse(raw);
}
function discoveryPrice(item, kind) {
  if (item.livePriceFound !== true || item.currency !== SKANDI_USER_SETTINGS.currency) return "";
  const period = item.pricePeriod || {};
  if (!(priceExpiry(item) > Date.now())) return "";
  const isStay = ["NUITEE_EXACT_HOTEL","NUITEE_DESTINATION_STAY","DUFFEL_EXACT_HOTEL", "DUFFEL_DESTINATION_STAY"].includes(item.livePriceType);
  if (kind==="PACKAGE" && (isStay || item.homePriceProductType!=="charter_package"))return "";
  const from = isStay ? period.checkInDate : period.departureDate;
  const to = isStay ? period.checkOutDate : period.returnDate;
  if (![from,to].every(day=>day && isoDate(new Date(day+"T00:00:00"))===day))return "";
  const price = Number(item.fromPrice);
  if (!(Number.isFinite(price) && price > 0 && from >= todayPlus(0) && to > from && Number(period.adults) > 0)) return "";
  const guests = Number(period.adults) + Number(period.children || period.childAges?.length || 0) + Number(period.infants || 0);
  const quoteBasis = isStay
    ? [...(item.livePriceType.startsWith("NUITEE_")?[skandiTranslate("home.plan.recentEstimate")]:[]),
      skandiTranslate("home.plan.stayTotal"), skandiInterpolate("home.plan.roomCount",{n:period.rooms || 1})]
    : [item.homePriceProductType==="flight_only"?planText("flightEstimate"):
      item.homePriceProductType==="charter_package"?planText("packageEstimate"):skandiTranslate("home.plan.recentEstimate")];
  quoteBasis.push(skandiInterpolate("home.plan.guestCount",{n:guests}));
  const basis = [formatDate(from)+" – "+formatDate(to), quoteBasis.join(" · ")];
  if (["CITY","DESTINATION","AREA","COUNTRY"].includes(kind) && isStay && item.liveAccommodationName) basis.push(item.liveAccommodationName);
  if (!isStay && period.origin && period.destination) basis.push(period.origin+" → "+period.destination);
  return `<p class="home-price"><strong>${esc(skandiTranslate("home.card.from"))} ${esc(formatCurrencyAmount(price,item.currency))}</strong><span>${esc(basis.join(" · "))}</span></p>`;
}

// Collection logos come exclusively from Master Page. No guessed legacy tiers or hardcoded asset URLs.
const COLLECTION_BADGES=Object.freeze({SELECT:"collectionSelectBadge",SIGNATURE:"collectionSignatureBadge",EXCELSIOR:"collectionExcelsiorBadgeGold"});
function collectionBadgeMarkup(item,photo) {
  if(!photo||String(item.entityType||"").toUpperCase()!=="HOTEL")return "";
  const tier=String(item.collectionTier||"").toUpperCase(),key=COLLECTION_BADGES[tier];
  const badge=key?homeImage(MASTER_CONTEXT.brand?.assets?.badges?.[key]):null;
  return badge?`<span class="home-collection-badge"><img src="${escAttr(badge.href)}" alt="${escAttr("SKANDI "+tier.charAt(0)+tier.slice(1).toLowerCase()+" Collection")}" decoding="async"></span>`:"";
}
const INTEREST_RULES=Object.freeze({
  luxury:/luxury|lyx|luksus|ylellisyys/i,
  family:/familj|familie|perhe|\bfamil(?:y|ies)\b|theme parks?/i,
  beach:/strand|ranta|warm|sunny|\bbeach\b|snorkel|\bsun and beach\b/i,
  city:/\bcity (?:breaks?|destination|travel)\b/i,
  couples:/romanti|honeymoon|pareille|\bcouples?\b|honeymoon/i,
  nature:/\bnature\b|adventure|outdoors|hiking|skiing|northern lights/i,
  culture:/\bculture\b|history|heritage|\barts\b/i
});
function itemHasInterest(item,key) {
  const rule=INTEREST_RULES[key];
  return !rule||[...(Array.isArray(item.interests)?item.interests:[]),...(Array.isArray(item.badges)?item.badges:[])].some(v=>typeof v==="string"&&rule.test(v));
}
// Recognize only explicit months. "June–August and late November through
// December" is two ranges. A holiday name alone is never a date.
const seasonLabels=new Map();
function seasonMonths(item){
  if(Array.isArray(item.travelMonths)&&item.travelMonths.length)return item.travelMonths.map(Number).filter(n=>Number.isInteger(n)&&n>=1&&n<=12);
  if(!item.season)return [];
  const locale=skandiLocale();
  if(!seasonLabels.has(locale)){
    const names=new Map();
    for(const lang of new Set([locale,"en"]))for(const month of ["long","short"]){
      const format=new Intl.DateTimeFormat(lang,{month});
      for(let i=0;i<12;i++){
        const label=normalizeSearchText(format.format(new Date(2026,i,1)));
        if(label)names.set(label,i+1);
      }
    }
    seasonLabels.set(locale,names);
  }
  const names=seasonLabels.get(locale),months=new Set();
  for(const part of String(item.season).split(/[,;&]|\b(?:and|och|og|ja)\b/i)){
    const tokens=normalizeSearchText(part.replace(/[–—-]/g," to ")).split(" ");
    let first=0,range=false;
    for(const token of tokens){
      if(["to","through","till","til"].includes(token)){range=Boolean(first);continue;}
      const last=names.get(token);
      if(!last)continue;
      if(range)for(let n=first;n!==last;n=n%12+1)months.add(n);
      months.add(last);
      first=last;range=false;
    }
  }
  return [...months];
}
function homeSectionCard(item, recent) {
  const title=localizedRecordValue(item,"title",item.name),path=safeRouteValue(item.href||item.path);
  const canSearch=Boolean(item.search?.destination&&(item.search?.departureDate||item.search?.checkInDate));
  if(!title||(!path&&!canSearch))return null;
  return {id:String(item.id||path||title),item,title,path,canSearch,photo:homeImage(item.imageUrl||item.image),relevance:tripRelevance(item,recent)};
}
function homeFilterButtons(container,options,selected,onChange) {
  container.hidden=options.length<2;
  container.replaceChildren(...options.map(([key,label])=>{
    const button=document.createElement("button");button.type="button";button.dataset.homeFilter=key;
    button.textContent=label;button.setAttribute("aria-pressed",String(key===selected));
    button.onclick=()=>{onChange(key);renderDiscovery();};
    return button;
  }));
}
function jumpToSection(section) {
  const title=section.querySelector("h2,h3");
  if(title){title.tabIndex=-1;title.focus({preventScroll:true});}
  section.scrollIntoView({block:"start",behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
}

function choosePlaceDates(place){
  const packageTrip=state.activeTab!=="hotels"&&/^[A-Z]{3}$/.test(place.iata);
  const prefix=packageTrip?"hol":"hotel";
  focusSearchTab(packageTrip?"holidays":"hotels");
  $(prefix+"-destination").value=place.value;
  $(prefix+"-destination-search").value=place.label;
  $(prefix+"-destination-type").value=place.type;
  $(prefix+"-destination-iata").value=place.iata;
  state.assistedPlace=place.id;
  const month=Number($("discovery-month").value);
  const target=[...$("home-month").options].find(o=>Number(o.value.slice(-2))===month)?.value;
  openDatePicker($(prefix+"DateRangeButton"),target);
  if(target && !dateDraft.from?.startsWith(target)){
    dateDraft={from:"",to:""};
    renderCalendar();
  }
}

function hotelSummary(item){
  return [item.location,item.starRating?item.starRating+" ★":""].filter(Boolean).join(" · ");
}
function renderComparison(hotels){
  const box=$("home-comparison");
  const selected=state.comparedHotels.map(id=>hotels.find(c=>c.id===id)).filter(Boolean);
  state.comparedHotels=selected.map(c=>c.id);
  box.hidden=!selected.length;
  box.replaceChildren();
  if(!selected.length)return;
  // Compare like-for-like stays only, never a flight baseline or an expired estimate.
  const [first,second]=selected.map(c=>c.item.pricePeriod||{});
  const comparable=second && first.checkInDate && first.checkOutDate && first.rooms>0 &&
    ["checkInDate","checkOutDate","rooms","adults","children","infants","childAges","infantAges"].every(k=>JSON.stringify(first[k])===JSON.stringify(second[k])) &&
    selected.every(c=>["DUFFEL_EXACT_HOTEL","NUITEE_EXACT_HOTEL"].includes(c.item.livePriceType)&&discoveryPrice(c.item,"HOTEL"));
  box.innerHTML=`<div class="home-section-head"><h3>${esc(planText("compareTitle"))} · ${selected.length}/2</h3>
    <button type="button" class="home-text-button" data-clear-pair>${esc(skandiTranslate("home.date.clear"))}</button></div>
    <div class="home-pair">${selected.map(({item,title,id})=>{
      const description=localizedRecordValue(item,"description");
      return `<div>
      <button type="button" class="home-text-button" data-view-hotel>${esc(title)} ↗</button>
      <small>${esc([hotelSummary(item),collectionName(item.collectionTier)].filter(Boolean).join(" · "))}</small>
      ${description?`<p>${esc(description)}</p>`:""}${comparable?discoveryPrice(item,"HOTEL"):""}
      <button type="button" class="home-text-button" data-remove-hotel="${escAttr(id)}" aria-label="${escAttr(planText("remove")+" · "+title)}">− ${esc(planText("remove"))}</button>
    </div>`}).join("")}</div>
    ${!comparable?`<p role="status">${esc(planText(second?"ratesHint":"pickAnother"))}</p>`:""}`;
  box.querySelectorAll("[data-view-hotel]").forEach((button,i)=>button.onclick=()=>navigateParent(selected[i].path));
  box.querySelectorAll("[data-remove-hotel],[data-clear-pair]").forEach(button=>button.onclick=()=>{
    const id=button.dataset.removeHotel;
    state.comparedHotels=id?state.comparedHotels.filter(value=>value!==id):[];
    renderDiscovery();
    jumpToSection(box.hidden?$("home-hotels"):box);
  });
}
function collectionName(tier){
  return Object.hasOwn(COLLECTION_BADGES,tier)?"SKANDI "+tier.charAt(0)+tier.slice(1).toLowerCase():"";
}
function compareButton(el,card){
  const button=document.createElement("button");
  const selected=state.comparedHotels.includes(card.id);
  button.type="button";
  button.className="home-compare";
  button.dataset.compareHotel=card.id;
  button.setAttribute("aria-pressed",String(selected));
  button.setAttribute("aria-label",planText("compare")+" · "+card.title);
  button.disabled=!selected&&state.comparedHotels.length>=2;
  button.textContent=(selected?"✓ ":"＋ ")+planText("compare");
  button.onclick=()=>{
    if(selected)state.comparedHotels=state.comparedHotels.filter(id=>id!==card.id);
    else if(state.comparedHotels.length<2)state.comparedHotels.push(card.id);
    renderDiscovery();
    if(state.comparedHotels.length===2)jumpToSection($("home-comparison"));
  };
  el.append(button);
}

function gridExpansion(grid,available,limit){
  let button=$(grid.id+"-more");
  if(!button){
    button=document.createElement("button");
    button.type="button";button.id=grid.id+"-more";
    button.className="home-expand";button.setAttribute("aria-controls",grid.id);
    button.onclick=()=>{
      const open=state.expandedGrids.has(grid.id);
      if(open)state.expandedGrids.delete(grid.id);
      else state.expandedGrids.add(grid.id);
      renderDiscovery();
      if(open)jumpToSection(grid.parentElement);
      else grid.querySelectorAll(".home-trip-action")[limit]?.focus();
    };
    grid.after(button);
  }
  const expanded=state.expandedGrids.has(grid.id);
  button.hidden=available<=limit;
  button.setAttribute("aria-expanded",String(expanded));
  button.textContent=planText(expanded?"fewer":"more")+(expanded?"":" ("+available+")");
}

function renderCommercialCards(grid,cards,category,used,max=3) {
  const candidates=[];
  const local={ids:new Set(used.ids),names:new Set(used.names),images:new Set(used.images)};
  const active=!grid.closest(".campaign-hidden");
  for(const c of active?cards:[]){
    const identity=normalizeSearchText(c.item.name||c.title)||normalize(c.item.name||c.title),imageKey=imageIdentity(c.photo);
    if(local.ids.has(c.id)||local.names.has(identity)||(imageKey&&local.images.has(imageKey)))continue;
    local.ids.add(c.id);local.names.add(identity);if(imageKey)local.images.add(imageKey);
    candidates.push(c);
    if(candidates.length<=max||state.expandedGrids.has(grid.id)){
      used.ids.add(c.id);used.names.add(identity);if(imageKey)used.images.add(imageKey);
    }
  }
  gridExpansion(grid,candidates.length,max);
  const chosen=state.expandedGrids.has(grid.id)?candidates:candidates.slice(0,max);
  grid.dataset.category=category;
  grid.innerHTML=chosen.map(({id,item,title,photo,canSearch})=>{
    const cta=skandiTranslate(canSearch?"home.plan.checkAvailability":"home.plan.viewDetails");
    const location=category==="HOTEL"?hotelSummary(item):item.location||item.eyebrow;
    const season=item.season&&["CITY","DESTINATION","AREA","COUNTRY"].includes(category);
    const description=localizedRecordValue(item,"description");
    return `<article class="home-trip-card${photo?"":" home-trip-card--text"}">${photo?`<img class="home-card-photo" src="${escAttr(photo.href)}" loading="lazy" decoding="async" alt="${escAttr(item.imageAlt||"")}">`:""}${collectionBadgeMarkup(item,photo)}
      <div class="home-trip-card-body">${location&&location!==title?`<small>${esc(location)}</small>`:""}<h3>${esc(title)}</h3>
      ${season?`<small class="home-card-season">${esc(skandiTranslate("home.commercial.season")+" · "+item.season)}</small>`:""}
      ${description&&description!==title?`<p class="home-card-description">${esc(description)}</p>`:""}${discoveryPrice(item,category)}</div>
      <button type="button" class="home-trip-action" data-home-card="${escAttr(id)}" aria-label="${escAttr(cta+" · "+title)}"><span aria-hidden="true"></span></button></article>`;
  }).join("");
  const places=grid.id==="mixed-feed"?destinationOptions():[];
  grid.querySelectorAll("article").forEach((el,i)=>{
    const card=chosen[i];
    enhanceCard(el,card);
    if(category==="HOTEL"){
      const tools=document.createElement("div");
      tools.className="home-hotel-tools";
      if(card.path&&state.canCompare)compareButton(tools,card);
      const locate=el.querySelector(".card-locate");
      if(locate)tools.append(locate);
      if(tools.childElementCount)el.append(tools);
    }
    const place=places.find(p=>p.id&&p.id===card.item.id&&p.type===category);
    if(!place)return;
    const button=document.createElement("button");
    button.type="button";button.className="home-pick-dates";
    button.textContent=planText("dates");
    button.setAttribute("aria-label",button.textContent+" · "+card.title);
    button.onclick=event=>{
      // Keep this opening click out of the calendar's outside-click handler.
      event.stopPropagation();
      choosePlaceDates(place);
    };
    el.append(button);
  });
  grid.querySelectorAll(".home-card-photo").forEach(img=>img.addEventListener("error",()=>{
    const card=img.closest(".home-trip-card");card.classList.add("home-trip-card--text");card.querySelector(".home-collection-badge")?.remove();img.remove();
  },{once:true}));
  grid.querySelectorAll(".home-collection-badge img").forEach(img=>img.addEventListener("error",()=>img.parentElement?.remove(),{once:true}));
  grid.querySelectorAll("[data-home-card]").forEach((button,index)=>button.onclick=()=>{
    const c=chosen[index];
    if(!(bookingCutoff(c.item)>Date.now()))return renderDiscovery();
    if(c.item.entityType==="TRANSFER")return navigateRoute("transfers");
    if(!c.canSearch)return navigateParent(c.path);
    const search={...c.item.search,currency:SKANDI_USER_SETTINGS.currency};
    if(!validateSearch(search))return runSearch("offer",search);
    if(!restoreSearch(search)&&c.path)navigateParent(c.path);
  });
  return chosen.length;
}
function renderDiscovery() {
  renderScene();
  renderMember();
  const active=document.activeElement,focusId=active?.dataset?.homeCard,focusFilter=active?.dataset?.homeFilter,focusParent=active?.parentElement?.id;
  const groups=new Map(Object.keys(DISCOVERY_CATEGORIES).map(category=>[category,[]]));
  const recent=state.planning.recent;
  const used={ids:new Set(),names:new Set(),images:new Set()};
  const voyKey=imageIdentity(homeImage(state.voyStory?.image));if(voyKey)used.images.add(voyKey);
  const heroSlot=state.presentation?.mediaSlots?.find(slot=>scene?slot.campaign===scene:slot.slotId==="home-hero");
  const heroKey=imageIdentity(homeImage(heroSlot?.assetUrl));if(heroKey)used.images.add(heroKey);
  const adImage=$("home-store-ad-image");if(!$("home-store-promotion").hidden&&!adImage.hidden){const adKey=imageIdentity(homeImage(adImage.src));if(adKey)used.images.add(adKey);}
  const now=Date.now(),expires=[];
  const currentMonth=new Date().getMonth()+1;
  for(const item of [...state.destinations,...state.hotels,...state.offers]){
    const category=String(item.entityType||item.type||"").toUpperCase();
    if(!groups.has(category))continue;
    const cutoff=bookingCutoff(item);
    if(!(cutoff>now))continue;
    if(Number.isFinite(cutoff))expires.push(cutoff);
    if(item.livePriceFound&&priceExpiry(item)>now)expires.push(priceExpiry(item));
    const c=homeSectionCard(item,recent);
    if(!c)continue;
    c.months=seasonMonths(item);
    c.relevance+=campaignRank(item);
    if(state.assistedPlace&&[item.id,item.cityId].includes(state.assistedPlace))c.relevance+=100;
    if(state.planning.member&&state.planning.trip?.destination&&[item.name,item.priceLookup?.iata].some(v=>normalize(v)===normalize(state.planning.trip.destination)))c.relevance+=20;
    groups.get(category).push(c);
  }
  for(const [key,cards] of groups){
    const bySeason=["CITY","DESTINATION","COUNTRY","AREA"].includes(key);
    cards.sort((a,b)=>b.relevance-a.relevance||(bySeason?Number(b.months.includes(currentMonth))-Number(a.months.includes(currentMonth)):0));
  }
  clearTimeout(expiryTimer);
  if(expires.length)expiryTimer=setTimeout(renderDiscovery,Math.min(2147483647,Math.min(...expires)-now+50));
  const copy=key=>key==="luxury"?planText(key):skandiTranslate("home.commercial."+key);
  const packages=groups.get("PACKAGE");
  const soon=packages.filter(c=>c.item.pricePeriod?.departureDate<=todayPlus(30)&&discoveryPrice(c.item,"PACKAGE"));
  if(!soon.length)state.leavingSoon=false;
  homeFilterButtons($("home-departures"),soon.length?[["",copy("all")],["soon",planText("soon")]]:[],state.leavingSoon?"soon":"",key=>state.leavingSoon=Boolean(key));
  $("home-offers").hidden=!renderCommercialCards($("home-offers-grid"),state.leavingSoon?soon:packages,"PACKAGE",used);

  // Stay limits never apply to a package, a flight-only estimate or another currency.
  const budget=$("discovery-budget"),currency=$("stay-currency");
  if(currency.textContent!==SKANDI_USER_SETTINGS.currency)budget.value="";
  currency.textContent=SKANDI_USER_SETTINGS.currency;
  const max=budget.validity.valid?budget.valueAsNumber:0;
  const eligible=c=>(!onlySaved||savedIds().includes(c.id))&&(!Number.isFinite(max)||(
    ["NUITEE_EXACT_HOTEL","NUITEE_DESTINATION_STAY","DUFFEL_EXACT_HOTEL","DUFFEL_DESTINATION_STAY"].includes(c.item.livePriceType) &&
    c.item.fromPrice<=max && Boolean(discoveryPrice(c.item,c.item.entityType))));
  const empty=`<p class="home-empty-selection" role="status">${esc(Number.isFinite(max)?planText("stayEmpty"):copy("noMatches"))}</p>`;

  // Allocate hotel photos first so a geography card cannot displace an official badge.
  const hotelCards=groups.get("HOTEL");
  const tiers=Object.keys(COLLECTION_BADGES).filter(tier=>hotelCards.some(c=>c.item.collectionTier===tier));
  if(!tiers.includes(state.hotelFacet))state.hotelFacet="";
  homeFilterButtons($("home-hotel-filters"),[["",copy("all")],...tiers.map(tier=>[tier,collectionName(tier)])],state.hotelFacet,key=>state.hotelFacet=key);
  const comparable=hotelCards.filter(c=>c.path);
  state.canCompare=comparable.length>=2;
  renderComparison(state.canCompare?comparable:[]);
  const hotels=hotelCards.filter(c=>eligible(c)&&(!state.hotelFacet||c.item.collectionTier===state.hotelFacet));
  const hotelCount=renderCommercialCards($("home-hotels-grid"),hotels,"HOTEL",used);
  $("home-hotels").hidden=!hotelCards.length;
  if(hotelCards.length&&!hotelCount)$("home-hotels-grid").innerHTML=empty;

  const section=$("mixed-section"),grid=$("mixed-feed"),group=$("home-geography-filters");
  const geo=["CITY","DESTINATION","AREA","COUNTRY"].filter(key=>groups.get(key).length);
  const places=section.classList.contains("campaign-hidden")?[]:geo.flatMap(key=>groups.get(key));
  const interests=Object.keys(INTEREST_RULES).filter(key=>places.some(c=>itemHasInterest(c.item,key)));
  if(!interests.includes(state.interestFacet))state.interestFacet="";
  const month=+$("discovery-month").value;
  const styles=interests.map(key=>[key,copy(key)]);
  const current=places.some(c=>c.months.includes(currentMonth));
  if(current)styles.unshift(["current",planText("inSeason")]);
  const selected=state.interestFacet||(current&&month===currentMonth?"current":"");
  homeFilterButtons($("home-interest-filters"),[["",copy("all")],...styles],selected,key=>{
    if(key==="current")$("discovery-month").value=String(currentMonth);
    else if(selected==="current"||!key)$("discovery-month").value="";
    state.interestFacet=key==="current"?"":key;
    state.facet="";
  });
  group.hidden=!places.length||geo.length<2;
  $("discovery-month").hidden=!places.length||(!month&&!places.some(c=>c.months.length));
  // Match an interest across places, then show just one entity type in the grid.
  const matches=c=>eligible(c)&&itemHasInterest(c.item,state.interestFacet)&&(!month||c.months.includes(month));
  const best=geo.map(key=>({key,first:groups.get(key).find(matches)})).filter(g=>g.first)
    .sort((a,b)=>b.first.relevance-a.first.relevance)[0];
  const category=geo.includes(state.facet)?state.facet:best?.key||geo[0]||"";
  group.replaceChildren(...geo.map(key=>new Option(key==="CITY"?planText("cities"):skandiTranslate(DISCOVERY_CATEGORIES[key]),key)));
  group.value=category;
  const filtered=(groups.get(category)||[]).filter(matches);
  const geoCount=renderCommercialCards(grid,filtered,category,used);
  section.hidden=!geo.length;
  const browse=$("home-browse-tools");
  const host=!section.hidden&&!section.classList.contains("campaign-hidden")?section:$("home-hotels");
  if(browse.parentElement!==host)host.insertBefore(browse,host===section?section.querySelector("#home-atlas")||grid:$("home-hotel-filters"));
  $("home-reset").hidden=!((places.length&&(month||state.interestFacet))||onlySaved||Number.isFinite(max));
  $("home-filter-toggle").classList.toggle("is-filtered",onlySaved||Number.isFinite(max));
  state.shownPlaces=filtered;
  const hotel=hotels.find(c=>c.id===chosenPin);
  const mapToggle=$("home-map-toggle");
  mapToggle.hidden=host!==section||typeof createNetworkOverview!=="function"||!filtered.some(c=>c.path&&pinFor(c));
  if(hotel&&$("home-atlas").parentElement===$("home-hotels"))showMap([hotel],true,false);
  else showPlaceMap();
  if(!state.presentation?.contentBlocks?.some(block=>block.contentId==="home-discovery-title"&&block.value?.trim()))
    $("discovery-title").textContent=(recent||state.assistedPlace)&&filtered.some(c=>c.relevance>0)?planText("recommendations"):copy("destinations");
  if(!geoCount&&geo.length)grid.innerHTML=empty;
  grid.classList.toggle("is-editorial",geoCount>=3&&Boolean(grid.querySelector(".home-card-photo")));
  $("home-discovery-status").textContent=skandiInterpolate("home.plan.ideaCount",{n:geoCount});

  const experiences=["GUIDED_TOUR","ACTIVITY","TRANSFER","CAR_RENTAL"].filter(key=>groups.get(key).length);
  if(!experiences.includes(state.experienceFacet))state.experienceFacet=experiences[0]||"";
  homeFilterButtons($("home-experience-filters"),experiences.map(key=>[key,skandiTranslate(DISCOVERY_CATEGORIES[key])]),state.experienceFacet,key=>state.experienceFacet=key);
  const experienceCount=renderCommercialCards($("home-experiences-grid"),groups.get(state.experienceFacet)||[],state.experienceFacet,used);
  $("home-experiences").hidden=!experiences.length;
  $("extras-tours").hidden=Boolean(experiences.some(key=>["GUIDED_TOUR","ACTIVITY"].includes(key))||scene?.hidden?.includes("home-experiences"));
  if(experiences.length&&!experienceCount)$("home-experiences-grid").innerHTML=`<p class="home-empty-selection">${esc(copy("noMatches"))}</p>`;
  for(const button of document.querySelectorAll("[data-jump]")){
    const target=$(button.dataset.jump);
    button.hidden=target.hidden||target.classList.contains("campaign-hidden");
    button.onclick=()=>jumpToSection(target);
  }
  if(focusId)[...document.querySelectorAll("[data-home-card]")].find(button=>button.dataset.homeCard===focusId)?.focus({preventScroll:true});
  else if(active?.dataset?.compareHotel)[...document.querySelectorAll("[data-compare-hotel]")].find(button=>button.dataset.compareHotel===active.dataset.compareHotel)?.focus({preventScroll:true});
  else if(focusParent&&focusFilter!==undefined)[...($(focusParent)?.children||[])].find(button=>button.dataset.homeFilter===focusFilter)?.focus({preventScroll:true});
}

function supportedHomeMode(search) {
  if (search?.oneWay || ["OW","ONE_WAY"].includes(String(search?.flightType||"").toUpperCase())) return "";
  return {flightOnly:"flights",package:"holidays",hotelOnly:"hotels",signaturePackage:"signature"}[search?.tripType] || "";
}

function restoreSearch(search, reveal = true) {
  const mode = supportedHomeMode(search);
  if (!mode) return false;
  const number = (value, min, max, fallback) => Number.isInteger(value) ? Math.max(min,Math.min(max,value)) : fallback;
  state.adults = number(search.adults,1,9,2);
  state.children = number(search.children,0,9-state.adults,0);
  state.infants = number(search.infants,0,Math.min(state.adults,9-state.adults-state.children),0);
  state.childAges = (search.childAges || []).slice(0,state.children).map(age=>number(age,2,11,2));
  state.infantAges = (search.infantAges || []).slice(0,state.infants).map(age=>number(age,0,1,0));
  const set = (id,value) => { const field=$(id); if(field) field.value=value??""; };
  if (mode === "flights") {
    set("fromIata", search.origin); set("from", search.originLabel || search.departureLabel || search.origin);
    set("toIata", search.destination); set("to", search.destinationLabel || search.destination);
    $("from").dataset.placeType = search.originType || "AIRPORT";
    $("to").dataset.placeType = search.destinationType || "AIRPORT";
    set("travelClass", mapCabin(search.travelClass || search.cabinClass));
    $("flight-direct").checked = Boolean(search.nonStop || search.directOnly || search.maxStops === 0);
  } else {
    const prefix = {holidays:"hol",hotels:"hotel",signature:"sig"}[mode];
    set(prefix+"-from-iata", search.originIata || search.origin);
    set(prefix+"-from-search", search.departureLabel || search.originLabel || search.origin);
    set(prefix+"-destination", search.destinationCode || search.destination);
    set(prefix+"-destination-search", search.destinationLabel || search.destination);
    set(prefix+"-destination-iata", search.destinationIata || (/^[A-Z]{3}$/.test(search.destination||"") ? search.destination : ""));
    set(prefix+"-destination-type", search.destinationType);
    if (mode === "hotels") set("hotel-rooms",number(search.rooms,1,Math.min(4,state.adults),1));
  }
  const from = search.departureDate || search.checkInDate || "";
  const to = search.returnDate || search.checkOutDate || "";
  state.dateRanges[mode] = from>=todayPlus(0) && to>from ? {from,to} : {from:"",to:""};
  if (mode === "holidays") {
    setPackageBudget(search.maxTripTotal,search.budgetCurrency);
    $("package-cabin").value=mapCabin(search.travelClass||search.cabinClass);
    $("package-direct").checked=search.nonStop===true;
  }
  applyDateLabelsOnly();
  renderPax();
  if (reveal) {
    state.editingSearch = true;
    focusSearchTab(mode);
    $(DATE_RANGE_CONFIG[mode].button)?.focus({preventScroll:true});
    if (from && !state.dateRanges[mode].from) showInlineStatus(skandiTranslate("home.plan.pickNewDates"));
  }
  return true;
}

function renderAlternativeAirports() {
  document.querySelectorAll(".home-alternate-airports").forEach(element=>element.remove());
  // Offer co-terminal alternatives as soon as a city airport is chosen.
  const ids = {flights:["from","fromIata"],holidays:["hol-from-search","hol-from-iata"],signature:["sig-from-search","sig-from-iata"]}[state.activeTab];
  if (!ids) return;
  const [field,code] = ids.map($);
  const airport = state.airports.find(place=>place.iata===code.value);
  if (!airport?.cityCode) return;
  const alternatives = state.airports.filter(place=>place.cityCode===airport.cityCode && place.iata!==airport.iata).slice(0,3);
  if (!alternatives.length) return;
  const group = document.createElement("div");
  group.className = "home-alternate-airports";
  const label = document.createElement("span");
  label.textContent = skandiTranslate("home.plan.otherAirports");
  group.append(label);
  for (const place of alternatives) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "home-text-button";
    button.textContent = place.name+" ("+place.iata+")";
    button.onclick = ()=>{
      field.value = button.textContent;
      field.dataset.placeType = "AIRPORT";
      code.value = place.iata;
      field.focus({preventScroll:true});
      renderAlternativeAirports();
    };
    group.append(button);
  }
  field.closest(".field-row").insertAdjacentElement("afterend",group);
}

function renderPlanning() {
  const {recent,draft,hasTrip,member} = state.planning;
  const search = supportedHomeMode(recent) ? recent : null;
  const action = $("planning-action");
  $("home-planning").hidden = !(draft || search || member);
  $("planning-edit").hidden = !search || Boolean(draft);
  $("planning-trips").hidden = !member || (!search && !draft);
  if (draft) {
    $("planning-summary").textContent = skandiTranslate("home.plan.draftCopy");
    action.textContent = skandiTranslate("home.plan.resume");
    action.onclick = ()=>navigateParent(draft.path);
  } else if (search) {
    const from = search.departureDate || search.checkInDate;
    const to = search.returnDate || search.checkOutDate;
    const canRepeat = from>=todayPlus(0) && to>from &&
      !validateSearch({...search,departureDate:from,returnDate:to});
    const places = [search.departureLabel||search.originLabel||search.origin,search.destinationLabel||search.destination].filter(Boolean);
    $("planning-summary").textContent = [places.join(" → "), canRepeat?formatDate(from)+" – "+formatDate(to):"", skandiInterpolate("home.plan.guestCount",{n:Number(search.adults||0)+Number(search.children||0)+Number(search.infants||0)})].filter(Boolean).join(" · ");
    action.textContent = skandiTranslate(canRepeat ? "home.plan.repeat" : "home.plan.updateDates");
    action.onclick = ()=>{
      if (!restoreSearch(search, !canRepeat) || !canRepeat) return;
      runSearch(supportedHomeMode(search), {...search,...getSearchForMode(supportedHomeMode(search))});
    };
    $("planning-edit").hidden = !canRepeat;
    $("planning-edit").onclick = ()=>restoreSearch(search);
  } else if (member) {
    $("planning-summary").textContent = skandiTranslate(hasTrip ? "home.plan.upcomingTrip" : "home.plan.tripsCopy");
    action.textContent = skandiTranslate("home.plan.trips");
    action.onclick = ()=>navigateRoute("myTrips");
  }
}

function setPackageBudget(amount, currency) {
  state.packageBudget = Number.isFinite(Number(amount)) && Number(amount) > 0 && Number(amount)<=10000000 && currency === SKANDI_USER_SETTINGS.currency
    ? {maxTripTotal:Number(amount), budgetCurrency:currency} : null;
  if ($("home-budget-currency")) $("home-budget-currency").textContent = SKANDI_USER_SETTINGS.currency;
  if ($("home-budget-amount")) $("home-budget-amount").value = state.packageBudget?.maxTripTotal || "";
  $("package-budget-note").hidden = !state.packageBudget;
  $("package-budget-value").textContent = state.packageBudget ?
    skandiTranslate("home.plan.budget")+" · "+formatCurrencyAmount(amount,currency) : "";
}

function applyHomePresentation(payload) {
  if (!payload || (payload.path && payload.path!=="/")) return;
  const blocks = Array.isArray(payload.contentBlocks) ? payload.contentBlocks : [];
  document.querySelectorAll("[data-content-id]").forEach(element=>{
    const block = blocks.find(item=>item.contentId===element.dataset.contentId);
    if (typeof block?.value === "string" && block.value.trim()) element.textContent=block.value;
  });

}
// The Store advert uses the published presentation slot; commerce remains with the Store.
const STORE_AD_COPY={
  EN:["Travel essentials, selected for your journey.","Discover products and gifts for wherever you are headed.","Explore The Store","Seasonal selection","Special offer","Featured product","SKANDI SHOP"],
  SV:["Reseprodukter, utvalda för din resa.","Upptäck produkter och presenter för din nästa resa.","Utforska The Store","Säsongens urval","Specialerbjudande","Utvald produkt","SKANDI SHOP"],
  NO:["Reiseprodukter, valgt for reisen din.","Oppdag produkter og gaver til din neste reise.","Utforsk The Store","Sesongens utvalg","Spesialtilbud","Utvalgt produkt","SKANDI SHOP"],
  DA:["Rejseprodukter, udvalgt til din rejse.","Oplev produkter og gaver til din næste rejse.","Udforsk The Store","Sæsonens udvalg","Særtilbud","Udvalgt produkt","SKANDI SHOP"],
  FI:["Matkatarvikkeita, valittu matkaasi varten.","Tutustu tuotteisiin ja lahjoihin seuraavaa matkaasi varten.","Tutustu The Storeen","Kauden valikoima","Erikoistarjous","Valittu tuote","SKANDI SHOP"]
};
function renderStoreAd(){
  const section=$("home-store-promotion");if(!section)return;
  const slot=(Array.isArray(state.presentation?.mediaSlots)?state.presentation.mediaSlots:[]).find(item=>item.slotId==="home-store-ad");
  const p=slot?.promotion;
  const today=new Date().toISOString().slice(0,10);
  const active=p&&(!p.start||p.start<=today)&&(!p.end||p.end>=today);
  section.hidden=Boolean(active&&p.type==="OFF");
  if(section.hidden)return;
  const campaign=active&&["PRODUCT","SEASON","OFFER"].includes(p.type)?p:null;
  const copy=STORE_AD_COPY[SKANDI_USER_SETTINGS.language]||STORE_AD_COPY.EN;
  const logo=$("home-store-ad-logo"),wordmark=$("home-store-ad-wordmark");
  const brand=homeImage(MASTER_CONTEXT.brand?.assets?.logos?.storeNavy);
  if(brand){logo.src=brand.href;logo.hidden=false;wordmark.hidden=true;logo.onerror=()=>{logo.hidden=true;wordmark.hidden=false;};}
  else{logo.removeAttribute("src");logo.hidden=true;wordmark.hidden=false;}
  const image=$("home-store-ad-image"),photo=campaign?homeImage(slot.assetUrl):null;
  if(photo){image.src=photo.href;image.alt=String(slot.alt||"");image.hidden=false;image.onerror=()=>{image.hidden=true;};}
  else{image.removeAttribute("src");image.alt="";image.hidden=true;}
  $("home-store-ad-kicker").textContent=campaign?copy[{SEASON:3,OFFER:4,PRODUCT:5}[campaign.type]]:"";
  $("home-store-promotion-title").textContent=campaign?.headline||copy[0];
  $("home-store-ad-copy").textContent=campaign?.copy||copy[1];
  const button=$("home-store-ad-action");button.textContent=campaign?.cta||copy[2];
  const route=masterRoute("theStore");
  button.disabled=!route;
  button.onclick=()=>{
    if(!route)return;
    const query=new URLSearchParams();
    if(/^[a-zA-Z0-9_.:-]{1,180}$/.test(campaign?.productId||""))query.set("product",campaign.productId);
    else if(campaign?.type==="OFFER")query.set("sale","1");
    navigateParent(route+(query.size?"?"+query.toString():""));
  };
}
function renderVoyCard() {
  const story = state.voyStory;
  const copy = $("home-voy-copy"), action = $("home-voy-action"), image = $("home-voy-image");
  const path = safeRouteValue(story?.path);
  const photo = homeImage(story?.image);
  copy.textContent = story?.title || skandiTranslate("home.plan.voyCopy");
  action.textContent = skandiTranslate(path ? "home.plan.readStory" : "home.plan.voyAction");
  action.onclick = ()=>path ? navigateParent(path) : navigateRoute("voy");
  if (photo && image.src !== photo.href) {
    image.hidden = false;
    image.src = photo.href;
  }
  if (!photo) image.hidden = true;
}

function mapCabin(value){
  const normalized=String(value||"").toUpperCase();
  if(["ECONOMY","PREMIUM_ECONOMY","BUSINESS","FIRST"].includes(normalized)) return normalized;
  if(normalized.includes("PREMIUM"))return "PREMIUM_ECONOMY";
  if(normalized.includes("BUSINESS"))return "BUSINESS";
  if(normalized.includes("FIRST"))return "FIRST";
  return "ECONOMY";
}
function getFlightSearch(){
  ensureLocationSelection("from");ensureLocationSelection("to");
  return {
    tripType:"flightOnly",
    origin:$("fromIata").value,
    destination:$("toIata").value,
    originType:$("from").dataset.placeType||"AIRPORT",
    destinationType:$("to").dataset.placeType||"AIRPORT",
    originLabel:$("from").value,
    destinationLabel:$("to").value,
    departureDate:$("depart").value,
    returnDate:$("return").value,
    adults:state.adults,
    children:state.children,
    infants:state.infants,
    childAges:[...state.childAges],
    infantAges:[...state.infantAges],
    travelClass:mapCabin($("travelClass").value),
    cabinClass:mapCabin($("travelClass").value).toLowerCase(),
    nonStop:$("flight-direct").checked,
    currency: SKANDI_USER_SETTINGS.currency || "USD"
  };
}

function stayLocation(destination, iata) {
  const place = state.searchDestinations.find(item=>(item.destinationCode || item.code || item.slug)===destination);
  return {
    destination, iata, locationText:place?.name || destination,
    ...(Number.isFinite(place?.latitude) && Number.isFinite(place?.longitude)
      ? {latitude:place.latitude,longitude:place.longitude,label:place.title || place.name} : {})
  };
}

function getHolidaySearch(){
  ensureLocationSelection("hol-from-search");
  ensureLocationSelection("hol-destination-search");
  const dep=$("hol-departure-date").value, ret=$("hol-return-date").value;
  const nights=nightsBetween(dep,ret);
  const destinationCode=$("hol-destination").value;
  const destinationIata=$("hol-destination-iata").value;
  return {
    tripType:"package",
    origin:$("hol-from-iata").value,
    destination:destinationIata,
    destinationCode,
    destinationRegion:destinationCode,
    destinationIata,
    destinationType:$("hol-destination-type").value,
    location:stayLocation(destinationCode,destinationIata),
    destinationLabel:$("hol-destination-search").value.trim(),departureLabel:$("hol-from-search").value.trim(),
    departureDate:dep,returnDate:ret,nights,
    adults:state.adults,children:state.children,infants:state.infants,
    childAges:[...state.childAges],infantAges:[...state.infantAges],
    guests:stayGuestsForHome(),
    cabinClass:mapCabin($("package-cabin").value).toLowerCase(),
    nonStop:$("package-direct").checked,
    ...(state.packageBudget || {maxTripTotal:undefined,budgetCurrency:undefined}),
    currency: SKANDI_USER_SETTINGS.currency || "USD"
  };
}

function getHotelSearch(){
  ensureLocationSelection("hotel-destination-search");
  const destinationCode=$("hotel-destination").value;
  const destinationIata=$("hotel-destination-iata").value;
  return {
    tripType:"hotelOnly",
    destination:destinationIata||destinationCode,
    destinationCode,
    destinationRegion:destinationCode,
    destinationIata,
    destinationType:$("hotel-destination-type").value,
    location:stayLocation(destinationCode,destinationIata),
    destinationLabel:$("hotel-destination-search").value.trim(),
    departureDate:$("hotel-in").value,
    returnDate:$("hotel-out").value,
    rooms:Number($("hotel-rooms").value||1),
    adults:state.adults,
    children:state.children,
    infants:state.infants,
    childAges:[...state.childAges],
    infantAges:[...state.infantAges],
    guests:stayGuestsForHome(),
    currency: SKANDI_USER_SETTINGS.currency || "USD"
  };
}

function getSignatureSearch(){
  ensureLocationSelection("sig-from-search");
  ensureLocationSelection("sig-destination-search");
  const dep=$("sig-departure-date").value, ret=$("sig-return-date").value;
  const nights=nightsBetween(dep,ret);
  const destinationCode=$("sig-destination").value;
  const destinationIata=$("sig-destination-iata").value;
  return {
    tripType:"signaturePackage",
    origin:$("sig-from-iata").value,
    destination:destinationIata,
    destinationCode,
    destinationRegion:destinationCode,
    destinationIata,
    destinationType:$("sig-destination-type").value,
    location:stayLocation(destinationCode,destinationIata),
    destinationLabel:$("sig-destination-search").value.trim(),departureLabel:$("sig-from-search").value.trim(),
    departureDate:dep,returnDate:ret,nights,
    adults:state.adults,children:state.children,infants:state.infants,
    childAges:[...state.childAges],infantAges:[...state.infantAges],
    guests:stayGuestsForHome(),
    currency: SKANDI_USER_SETTINGS.currency || "USD"
  };
}
function validateSearch(search){
  if(search.tripType==="flightOnly" && (!search.origin || !search.destination)) return skandiTranslate("home.status.selectRoute");
  if((search.tripType==="package"||search.tripType==="signaturePackage") && (!search.origin || !/^[A-Z]{3}$/.test(search.destination || ""))) return skandiTranslate("home.status.selectPackageRoute");
  if(search.tripType==="hotelOnly" && !search.destination) return skandiTranslate("home.status.enterHotelDestination");
  if(!search.departureDate) return skandiTranslate("home.status.selectDepartureDate");
  if(!search.returnDate) return skandiTranslate("home.status.selectReturnDate","Select a To date.");
  if(search.returnDate<=search.departureDate) return skandiTranslate("home.status.invalidDateRange","To date must be after From date.");
  if(search.departureDate<todayPlus(0))return "Choose a departure date today or later.";
  if(search.tripType!=="hotelOnly"&&search.origin===search.destination)return "Choose different departure and destination airports.";
  if(search.tripType==="hotelOnly"&&Number(search.rooms)>Number(search.adults))return "Each room needs at least one adult.";
  return "";
}
function getSearchForMode(mode) {
  const getters = {flights:getFlightSearch,holidays:getHolidaySearch,hotels:getHotelSearch,signature:getSignatureSearch};
  return (getters[mode] || getHolidaySearch)();
}
function resetSearchLoading() {
  showPageLoader(false);
  document.querySelectorAll(".search-submit").forEach(button=>button.classList.remove("loading"));
  setLoading(false);
  document.body.classList.remove("search-mode");
}

function runSearch(mode, overrideSearch=null){
  if(pending.search||pending.selection)return;
  if (dateDraft && mode===state.activeDateRange && !overrideSearch) {
    $("datePickerOverlay").scrollIntoView({block:"nearest"});
    (isCompleteDateDraft() ? $("applyDates") : $("dateRangeHeading")).focus({preventScroll:true});
    return;
  }
  if(!overrideSearch&&mode==="holidays"){
    if(!$("home-budget-amount").validity.valid){
      $("package-options").open=true;
      $("home-budget-amount").reportValidity();
      return;
    }
    setPackageBudget($("home-budget-amount").value,SKANDI_USER_SETTINGS.currency);
  }
  const search = overrideSearch || getSearchForMode(mode);
  const warning=validateSearch(search);
  if(warning){
    showInlineStatus(warning,true);
    if (!search.departureDate && (search.origin || mode==="hotels") && search.destination && DATE_RANGE_CONFIG[mode]) {
      openDatePicker($(DATE_RANGE_CONFIG[mode].button));
    }
    return;
  }
  showInlineStatus("");
  
  state.lastSearch=search;
  state.lastResults=[];
  
  // Activate button loading state
  const btn = document.querySelector(`[data-search="${mode}"]`);
  if(btn) btn.classList.add("loading");
  
  showPageLoader(true);
  
  document.body.classList.add("search-mode");
  $("selectorTitle").textContent = titleForSearch(search);
  $("selectorSummary").textContent = summaryForSearch(search);
  $("flight-results-list").innerHTML = "";
  showStatus(skandiTranslate("home.status.searching"));
  setLoading(true);
  send("HOME_SEARCH",{search});
}
function titleForSearch(s){
  if(s.tripType==="flightOnly") return `${s.origin} → ${s.destination}`;
  if(s.tripType==="hotelOnly") return skandiInterpolate("home.title.hotelsIn",{destination:s.destination});
  if(s.tripType==="signaturePackage") return skandiTranslate("home.card.signatureCollection");
  return skandiTranslate("home.title.holidayPackages");
}
function summaryForSearch(s){
  const adultCount=Number(s.adults||1);
  const childCount=Number(s.children||0);
  const adultLabel=adultCount===1?skandiTranslate("home.summary.adult"):skandiTranslate("home.summary.adults");
  const childLabel=childCount===1?skandiTranslate("home.summary.child"):skandiTranslate("home.summary.children");
  return `${formatDate(s.departureDate)}${s.returnDate?" – "+formatDate(s.returnDate):""} • ${adultCount} ${adultLabel}${childCount?` • ${childCount} ${childLabel}`:""}`;
}
function setLoading(v){
  document.querySelectorAll("[data-search]").forEach(btn=>{
    if(!btn.dataset.originalText)btn.dataset.originalText=btn.textContent.trim();
    const key=btn.getAttribute("data-i18n")||"";
    btn.disabled=Boolean(v);
    btn.textContent=v
      ? skandiTranslate("home.status.searchingShort")
      : skandiTranslate(key,btn.dataset.originalText);
  });
}
function showStatus(msg,isError=false,ok=false){
  const status=$("flight-status");
  if(!msg){status.replaceChildren();return;}
  status.innerHTML=`<div class="status-card ${isError?"error":ok?"ok":""}">${esc(msg)}</div>`;
}
function showInlineStatus(msg,isError=false){
  const panel=document.querySelector(".tab-panel.active");
  if(!panel)return;
  let inline=panel.querySelector(".inline-status-card");
  if(!msg){ inline?.remove();return; }
  if(!inline){ inline=document.createElement("div"); inline.className="inline-status-card"; inline.style.marginTop="14px"; panel.appendChild(inline); }
  inline.setAttribute("role",isError?"alert":"status");
  inline.innerHTML=`<div class="status-card ${isError?"error":""}">${esc(msg)}</div>`;
  inline.scrollIntoView({block:"nearest"});
}
function renderResults(items=[]){
  if(!pending.search&&!pending.selection)showPageLoader(false);
  document.querySelectorAll(".search-submit").forEach(b => b.classList.remove("loading"));
  state.lastResults=items;
  setLoading(Boolean(pending.search));
  if(!items.length){
    $("flight-results-list").innerHTML="";
    showStatus(skandiTranslate("home.status.noResults"),true);
    return;
  }
  showStatus(
    items.length===1
      ? skandiTranslate("home.status.foundOne")
      : skandiInterpolate("home.status.foundMany",{count:items.length}),
    false,
    true
  );
  $("flight-results-list").innerHTML=items.map((item,idx)=>`
    <article class="flight-card">
      <div class="flight-card-head">
        <div>
          <div class="flight-airline">${esc(item.sourceLabel||item.source||"SKANDI")}</div>
          <div class="flight-route">${esc(localizedRecordValue(item,"title",item.routeSummary||skandiTranslate("home.result.travelOffer")))}</div>
        </div>
        <div class="flight-price">${esc(money(item.price)||skandiTranslate("home.result.livePrice"))}</div>
      </div>
      <p style="color:#555;line-height:1.55">${esc(localizedRecordValue(item,"summary",localizedRecordValue(item,"description",item.termsSummary||skandiTranslate("home.result.summaryFallback"))))}</p>
      <div class="badge-row">${localizedRecordList(item,"badges").map(b=>`<span class="badge">${esc(b)}</span>`).join("")}</div>
      <div class="flight-meta">
        <div class="meta-box"><small>${esc(skandiTranslate("home.result.type"))}</small><strong>${esc(item.tripType||item.itemType||state.lastSearch?.tripType||skandiTranslate("home.result.travel"))}</strong></div>
        <div class="meta-box"><small>${esc(skandiTranslate("home.result.source"))}</small><strong>${esc(item.sourceLabel||item.source||"SKANDI")}</strong></div>
        <div class="meta-box"><small>${esc(skandiTranslate("home.result.check"))}</small><strong>${esc(skandiTranslate("home.result.revalidated"))}</strong></div>
      </div>
      <button type="button" class="select-flight-btn" data-index="${idx}">${esc(skandiTranslate("home.result.select"))}</button>
    </article>
  `).join("");
  document.querySelectorAll("#flight-results-list .select-flight-btn[data-index]").forEach(btn=>{
    btn.disabled=Boolean(pending.selection);
    btn.onclick=()=>selectHomeOffer(Number(btn.dataset.index));
  });
}
function handleError(message){
  resetSearchLoading();
  showInlineStatus(message||skandiTranslate("home.status.searchFailed"),true);
}

// Planning runs on published Home data. Only confirmed controls cross the booking bridge.
const plannerText = {
  flightEstimate:["Flight estimate","Uppskattat flygpris","Anslått flypris","Anslået flypris","Lennon hinta-arvio"],
  packageEstimate:["Flight + hotel estimate","Uppskattat pris för flyg och hotell","Anslag for fly og hotell","Anslået pris for fly og hotel","Lennon ja hotellin hinta-arvio"],
  inSeason:["In season now","I säsong nu","I sesong nå","I sæson nu","Sesongissa nyt"],
  shortcuts:["Trip shortcuts","Genvägar för resan","Snarveier for reisen","Genveje til rejsen","Matkan pikalinkit"],
  explore:["Experiences","Upplevelser","Opplevelser","Oplevelser","Elämykset"],
  allPlaces:["All destinations","Alla resmål","Alle reisemål","Alle rejsemål","Kaikki matkakohteet"],
  cities:["Cities","Städer","Byer","Byer","Kaupungit"],
  filters:["Filters","Filter","Filtre","Filtre","Suodattimet"],
  map:["Map","Karta","Kart","Kort","Kartta"],
  reset:["Clear filters","Rensa filter","Fjern filtre","Ryd filtre","Tyhjennä suodattimet"],
  stayHint:["The limit applies to quoted stays in destinations and hotels. Flights are separate.","Gränsen gäller boendepriser för resmål och hotell. Flyg ingår inte.","Grensen gjelder oppgitte priser for opphold på reisemål og hoteller. Fly er ikke inkludert.","Grænsen gælder viste priser for ophold på rejsemål og hoteller. Fly er ikke inkluderet.","Raja koskee kohteiden ja hotellien ilmoitettuja majoitushintoja. Lennot eivät sisälly hintaan."],
  stayEmpty:["No current stay prices within your budget.","Inga aktuella boendepriser inom din budget.","Ingen aktuelle priser for opphold innenfor budsjettet.","Ingen aktuelle priser for ophold inden for budgettet.","Budjettiin sopivia ajantasaisia majoitushintoja ei ole."],
  dates:["Choose dates","Välj datum","Velg datoer","Vælg datoer","Valitse päivät"],
  soon:["Departing within 30 days","Avresa inom 30 dagar","Avreise innen 30 dager","Afrejse inden for 30 dage","Lähtö 30 päivän sisällä"],
  more:["Show all","Visa alla","Vis alle","Vis alle","Näytä kaikki"],
  fewer:["Show fewer","Visa färre","Vis færre","Vis færre","Näytä vähemmän"],
  compare:["Compare","Jämför","Sammenlign","Sammenlign","Vertaa"],
  compareTitle:["Compare hotels","Jämför hotell","Sammenlign hoteller","Sammenlign hoteller","Vertaa hotelleja"],
  pickAnother:["Choose one more hotel to compare.","Välj ett hotell till för att jämföra.","Velg ett hotell til for å sammenligne.","Vælg et hotel mere for at sammenligne.","Valitse vielä yksi hotelli vertailuun."],
  remove:["Remove","Ta bort","Fjern","Fjern","Poista"],
  ratesHint:["Prices appear together when dates, rooms and travelers match.","Priser visas tillsammans när datum, rum och resenärer stämmer överens.","Priser vises sammen når datoer, rom og reisende er like.","Priser vises sammen, når datoer, værelser og rejsende er ens.","Hinnat näytetään rinnakkain, kun päivät, huoneet ja matkustajat ovat samat."],
  title:["Where will you go next?","Vart går nästa resa?","Hvor går neste reise?","Hvor går næste rejse hen?","Minne matkustat seuraavaksi?"],
  intro:["Discover extraordinary places with SKANDI.","Upptäck unika platser med SKANDI.","Oppdag unike steder med SKANDI.","Oplev unikke steder med SKANDI.","Löydä ainutlaatuisia kohteita SKANDIn kanssa."],
  options:["Budget & flight options","Budget och flygval","Budsjett og flyvalg","Budget og flyvalg","Budjetti ja lentovalinnat"],
  plan:["Plan with Alexandra","Planera med Alexandra","Planlegg med Alexandra","Planlæg med Alexandra","Suunnittele Alexandran kanssa"],
  prompt:["What kind of trip would you like?","Vilken typ av resa önskar du?","Hva slags reise ønsker du?","Hvilken rejse drømmer du om?","Millaisesta matkasta haaveilet?"],
  example:["A week by the beach in February for two adults","En vecka vid stranden i februari för två vuxna","En uke på stranden i februar for to voksne","En uge ved stranden i februar for to voksne","Viikko rannalla helmikuussa kahdelle aikuiselle"],
  suggest:["Find ideas","Hitta förslag","Finn forslag","Find forslag","Etsi ideoita"],
  choose:["Choose a destination, then confirm dates and travelers.","Välj resmål och bekräfta datum och resenärer.","Velg reisemål og bekreft datoer og reisende.","Vælg rejsemål, og bekræft datoer og rejsende.","Valitse kohde ja vahvista päivät ja matkustajat."],
  month:["Travel month","Resmånad","Reisemåned","Rejsemåned","Matkustuskuukausi"],
  stay:["Nights","Nätter","Netter","Nætter","Yötä"],
  any:["Any month","Alla månader","Alle måneder","Alle måneder","Kaikki kuukaudet"],
  saved:["Favorites","Favoriter","Favoritter","Favoritter","Suosikit"],
  save:["Save to favorites","Spara som favorit","Lagre som favoritt","Gem som favorit","Tallenna suosikkeihin"],
  unavailable:["Couldn’t update favorites. Try again.","Kunde inte spara. Försök igen.","Kunne ikke lagre. Prøv igjen.","Kunne ikke gemme. Prøv igen.","Tallennus epäonnistui. Yritä uudelleen."],
  photos:["More photos","Fler bilder","Flere bilder","Flere billeder","Lisää kuvia"],
  current:["Traveling now","På resa","På reise","På rejse","Matkalla"],
  market:["All markets","Alla marknader","Alle markeder","Alle markeder","Kaikki markkinat"],
  idea:["Review these preferences before searching. Availability is checked in Booking.","Kontrollera dina val. Tillgänglighet kontrolleras vid bokning.","Sjekk valgene dine. Tilgjengelighet sjekkes ved bestilling.","Gennemgå dine valg. Tilgængelighed tjekkes ved booking.","Tarkista valinnat. Saatavuus tarkistetaan varausvaiheessa."],
  zoomIn:["Zoom in","Zooma in","Zoom inn","Zoom ind","Lähennä"],
  zoomOut:["Zoom out","Zooma ut","Zoom ut","Zoom ud","Loitonna"],
  hide:["Hide search fields","Dölj sökfält","Skjul søkefelt","Skjul søgefelter","Piilota hakukentät"],
  stayLimit:["Max stay total","Maxpris för boende","Makspris for opphold","Makspris for ophold","Majoituksen enimmäishinta"],
  edit:["Edit trip","Ändra resa","Endre reise","Rediger rejse","Muokkaa matkaa"],
  noMatch:["Try a city, a country or a different interest.","Prova en stad, ett land eller ett annat intresse.","Prøv en by, et land eller en annen interesse.","Prøv en by, et land eller en anden interesse.","Kokeile kaupunkia, maata tai muuta kiinnostuksen kohdetta."],
  families:["Family","Familj","Familie","Familie","Perhe"],
  luxury:["Luxury","Lyx","Luksus","Luksus","Ylellisyys"],
  romantic:["Romantic","Romantiskt","Romantisk","Romantisk","Romanttinen"],
  recommendations:["Chosen for your trip","Utvalt för din resa","Valgt for reisen din","Udvalgt til din rejse","Matkallesi valitut"],
  loading:["Finding destinations…","Hämtar resmål…","Henter reisemål…","Henter rejsemål…","Haetaan kohteita…"]
};
["EN","SV","NO","DA","FI"].forEach((lang,index)=>{
  for (const [key,values] of Object.entries(plannerText)) I18N[lang]["home.new."+key]=values[index];
  I18N[lang]["home.hero.title"]=plannerText.title[index];
  I18N[lang]["home.hero.copy"]=plannerText.intro[index];
});
const planText=key=>skandiTranslate("home.new."+key);
const editorialOrder=["home-offers","mixed-section","home-hotels","home-experiences","home-services","home-voy","home-club","home-extras","home-store-promotion","home-travel-info"];
let scene=null, sceneTimer=0, expiryTimer=0, overview=null, atlasCards=[], chosenPin="", onlySaved=false;
const pendingSaves=new Map();
const refMatch=(item,ref)=>Boolean(ref)&&[item.publicId,item.slug,item.id].includes(ref);
const savedIds=()=>state.planning.member && Array.isArray(state.planning.favorites)?state.planning.favorites:[];
function campaignRank(item) {
  const position=scene?.featured?.findIndex(ref=>refMatch(item,ref))??-1;
  return (position>=0?35-position:0)+(savedIds().includes(item.id)?50:0);
}
function renderScene(){
  const day=new Date().toISOString().slice(0,10);
  const slots=Array.isArray(state.presentation?.mediaSlots)?state.presentation.mediaSlots:[];
  const campaigns=slots.filter(slot=>slot.campaign && homeImage(slot.assetUrl) &&
    (!slot.campaign.start || slot.campaign.start<=day) && (!slot.campaign.end || slot.campaign.end>=day))
    .sort((a,b)=>a.slotId.localeCompare(b.slotId));
  const market=$("scene-market"),selected=market.value;
  const markets=[...new Set(campaigns.map(s=>s.campaign.market).filter(Boolean))];
  market.replaceChildren(new Option(planText("market"),""),...markets.map(code=>new Option(code,code)));
  market.hidden=!markets.length;
  market.setAttribute("aria-label",planText("market"));
  if(markets.includes(selected))market.value=selected;
  const slot=campaigns.find(s=>s.campaign.market===market.value)||campaigns.find(s=>!s.campaign.market)||
    slots.find(s=>s.slotId==="home-hero"&&s.ownership!=="INVENTORY");
  scene=slot?.campaign||null;
  const hero=$("hero-wrap"),picture=homeImage(slot?.assetUrl),mobile=homeImage(scene?.mobile);
  for (const [key,url] of [["--home-hero-photo",picture],["--home-mobile-photo",mobile]]) {
    if(url) hero.style.setProperty(key,'url("'+url.href.replace(/"/g,"%22")+'")');
    else hero.style.removeProperty(key);
  }
  hero.style.setProperty("--scene-focus",(scene?.focusX??50)+"% "+(scene?.focusY??50)+"%");
  const copy=scene?.copy?.[SKANDI_USER_SETTINGS.language];
  for(const [id,key] of [["hero-title","title"],["hero-sub","intro"]]){
    const el=$(id);
    const block=state.presentation?.contentBlocks?.find(b=>b.contentId===el.dataset.contentId);
    el.textContent=copy?.[key]||block?.value||skandiTranslate(el.dataset.i18n);
  }
  const place=state.destinations.find(item=>refMatch(item,scene?.destination)&&safeRouteValue(item.href));
  const caption=$("scene-place");
  caption.hidden=!place;
  if(place){caption.textContent=(place.name||place.title)+" ↗";caption.onclick=()=>navigateParent(place.href);}
  const order=[...new Set([...(scene?.order||[]),...editorialOrder])].filter(id=>editorialOrder.includes(id));
  const editorial=$("home-editorial");
  if(!scene?.order?.length && state.planning.member && state.planning.trip?.inProgress)order.unshift(...order.splice(order.indexOf("home-experiences"),1));
  if(!scene?.order?.length && MASTER_CONTEXT.customerSession?.loyaltyAvailable && state.planning.member) order.unshift(...order.splice(order.indexOf("home-club"),1));
  order.forEach((id,i)=>{
    const el=$(id);
    el.classList.toggle("campaign-hidden",Boolean(scene?.hidden?.includes(id)));
    if(editorial.children[i]!==el)editorial.insertBefore(el,editorial.children[i]||null);
  });
  clearTimeout(sceneTimer);
  const midnight=new Date();midnight.setUTCHours(24,0,1,0);
  sceneTimer=setTimeout(()=>{
    renderStoreAd();renderPlanning();renderDiscovery();
    send("SKANDI_PRESENTATION_READY");
  },midnight-Date.now());
}
function renderMember(){
  const trip=state.planning.member&&state.planning.trip;
  $("journey-card").hidden=!trip;
  if(!trip)$("journey-date").textContent="";
  if(trip){
    const departure=new Date(trip.departureDate+"T00:00:00Z");
    const days=(departure-new Date(new Date().toISOString().slice(0,10)))/86400000;
    $("journey-label").textContent=trip.inProgress?planText("current"):skandiTranslate("home.plan.upcomingTrip");
    $("journey-date").textContent=[trip.destination,Number.isFinite(days)&&days>=0&&!trip.inProgress?
      new Intl.RelativeTimeFormat(skandiLocale(),{numeric:"auto"}).format(days,"day"):""].filter(Boolean).join(" · ");
  }
  const club=MASTER_CONTEXT.customerSession;
  const enrolled=state.planning.member&&club?.loggedIn&&club.loyaltyAvailable;
  $("home-rewards").hidden=!enrolled;
  $("home-rewards").textContent=enrolled?[club.tierName,Number.isFinite(club.points)?club.points.toLocaleString(skandiLocale())+" "+club.pointsName:""].filter(Boolean).join(" · "):"";
  if(trip&&!state.planning.draft&&!state.planning.recent)$("home-planning").hidden=true;
  if(!state.planning.member)onlySaved=false;
  $("discovery-saved").hidden=!state.planning.member || !Array.isArray(state.planning.favorites);
  $("discovery-saved").setAttribute("aria-pressed",String(onlySaved));
}
function updateFavorite(id,button){
  if(!state.planning.member||!Array.isArray(state.planning.favorites))return;
  if(pendingSaves.has(id))return;
  const requestId="HOME-SAVE-"+(++requestSerial);
  const timer=setTimeout(()=>favoriteResult({id,ok:false},requestId),13000);
  pendingSaves.set(id,{requestId,timer});
  button.disabled=true;
  postToParent({type:"HOME_FAVORITE",source:SOURCE,requestId,payload:{id,saved:!savedIds().includes(id)}});
}
function favoriteResult({id,ok,saved},requestId){
  const request=pendingSaves.get(id);
  if(!request||request.requestId!==requestId)return;
  clearTimeout(request.timer);pendingSaves.delete(id);
  if(ok&&state.planning.member){
    const ids=new Set(savedIds());
    if(saved)ids.add(id);else ids.delete(id);
    state.planning.favorites=[...ids];
  }
  $("home-feedback").textContent=ok?"":planText("unavailable");
  renderDiscovery();
  const button=[...document.querySelectorAll("[data-save-card]")].find(el=>el.dataset.saveCard===id);
  if(button){button.focus({preventScroll:true});if(!ok)button.closest("article").querySelector(".card-notice").textContent=planText("unavailable");}
}
function enhanceCard(el,card){
  const {item,id,photo}=card;
  const photoEl=el.querySelector(".home-card-photo");
  const gallery=[...new Set([photo?.href,...(item.gallery||[]).map(v=>homeImage(v)?.href)].filter(Boolean))];
  const action=el.querySelector(".home-trip-action");
  if(photoEl&&gallery.length>1){
    const next=document.createElement("button");
    next.className="photo-next";next.type="button";
    let i=0,x=0,y=0,swipe=false;
    const change=dir=>{
      i=(i+dir+gallery.length)%gallery.length;
      photoEl.src=gallery[i];next.textContent=(i+1)+" / "+gallery.length+"  ›";
      next.setAttribute("aria-label",planText("photos")+" · "+card.title+" · "+next.textContent);
    };
    change(0);next.onclick=()=>change(1);el.append(next);
    action.addEventListener("touchstart",e=>{x=e.touches[0].clientX;y=e.touches[0].clientY;swipe=false;},{passive:true});
    action.addEventListener("touchend",e=>{
      const dx=e.changedTouches[0].clientX-x;
      if(Math.abs(dx)>36&&Math.abs(dx)>Math.abs(e.changedTouches[0].clientY-y)){swipe=true;change(dx<0?1:-1);setTimeout(()=>swipe=false,400);}
    },{passive:true});
    action.addEventListener("click",e=>{if(swipe){e.preventDefault();e.stopImmediatePropagation();}},true);
    photoEl.onerror=()=>{next.remove();};
  }
  // A confirmed list indicates that the host supports member saves.
  if(state.planning.member && Array.isArray(state.planning.favorites) &&
      ["CITY","DESTINATION","COUNTRY","AREA","HOTEL"].includes(item.entityType)){
    const save=document.createElement("button");
    save.dataset.saveCard=id;save.className="card-save";save.type="button";
    save.setAttribute("aria-pressed",String(savedIds().includes(id)));
    save.setAttribute("aria-label",planText("save")+" · "+card.title);
    save.textContent=savedIds().includes(id)?"♥":"♡";
    save.disabled=pendingSaves.has(id);
    save.onclick=()=>updateFavorite(id,save);
    const notice=document.createElement("span");notice.className="card-notice";notice.setAttribute("role","status");
    el.append(save,notice);
  }
  if(item.entityType==="HOTEL"){
    const features=[...(item.amenities||[]),...(item.badges||[])].filter(Boolean).slice(0,2);
    if(features.length){
      const description=document.createElement("small");description.textContent=features.join(" · ");
      el.querySelector("h3").after(description);
    }
    if(pinFor(card)&&typeof createNetworkOverview==="function"){
      const locate=document.createElement("button");locate.type="button";locate.className="card-locate";
      locate.textContent=planText("map");
      locate.setAttribute("aria-label",skandiTranslate("home.plan.map")+" · "+card.title);
      locate.onclick=()=>{chosenPin=id;showMap([card],true);};
      el.append(locate);
    }
  }
}
function pinFor(card) {
  const {latitude:lat,longitude:lng}=card.item.priceLookup||{};
  return Number.isFinite(lat)&&Math.abs(lat)<=90&&Number.isFinite(lng)&&Math.abs(lng)<=180?
    {id:card.id,name:card.title,lat,lng,mappable:true}:null;
}
function selectMarker(id) {
  chosenPin=id;
  const card=atlasCards.find(c=>c.id===id);
  if(!card)return;
  const panel=$("map-detail");panel.hidden=false;
  panel.innerHTML=`<button type="button">${esc(card.title)} · ${esc(skandiTranslate("home.plan.viewDetails"))} ↗</button><button type="button" aria-label="${escAttr(skandiTranslate("home.date.close"))}">×</button>`;
  panel.firstChild.onclick=()=>navigateParent(card.path);
  panel.lastChild.onclick=()=>{panel.hidden=true;chosenPin="";showPlaceMap();};
  overview?.highlight(id);
}
function showPlaceMap(){
  const toggle=$("home-map-toggle");
  if(!state.mapOpen||toggle.hidden){
    $("home-atlas").hidden=true;chosenPin="";
  }else showMap(state.shownPlaces||[]);
  toggle.setAttribute("aria-expanded",String(!$("home-atlas").hidden));
}
function showMap(cards,hotel,scroll=true){
  const panel=$("home-atlas"),map=$("home-map");
  atlasCards=cards.filter(c=>c.path&&pinFor(c));
  const points=atlasCards.map(pinFor);
  const parent=hotel?$("home-hotels"):$("mixed-section");
  if(hotel)$("home-map-toggle").setAttribute("aria-expanded","false");
  if(panel.parentElement!==parent)parent.insertBefore(panel,hotel?$("home-hotels-grid"):$("mixed-feed"));
  panel.hidden=!points.length||typeof createNetworkOverview!=="function";
  $("map-detail").hidden=true;
  if(panel.hidden)return;
  if(!overview){
    overview=createNetworkOverview(map,$("home-pins"),(_,id)=>selectMarker(id),{palette:()=>({
      land:"#236081",sea:"#082e51",coast:"#5092a7",grid:"#75c5d1",accent:"#7df3dd"
    })});
    if(!overview){panel.hidden=true;$("home-map-toggle").hidden=true;return;}
    $("zoom-in").onclick=()=>overview.zoom(1.5);$("zoom-out").onclick=()=>overview.zoom(1/1.5);
  }
  overview.setFeatures(points.map(item=>({type:"destination",item,selected:item.id===chosenPin})),[]);
  overview.fit(points,{left:50,right:50,top:38,bottom:60},6);
  if(chosenPin&&atlasCards.some(c=>c.id===chosenPin))selectMarker(chosenPin);
  else chosenPin="";
  if(hotel&&scroll)panel.scrollIntoView({block:"center"});
}


function monthOptions() {
  const base=new Date();base.setDate(1);
  const long=new Intl.DateTimeFormat(skandiLocale(),{month:"long",year:"numeric"});
  const choices=Array.from({length:13},(_,i)=>addMonths(base,i));
  const field=$("home-month"),browse=$("discovery-month"),selected=browse.value;
  field.replaceChildren(...choices.map(d=>new Option(long.format(d),isoDate(d).slice(0,7))));
  const month=new Intl.DateTimeFormat(skandiLocale(),{month:"long"});
  browse.replaceChildren(new Option(planText("any"),""),...choices.slice(0,12).map(d=>new Option(month.format(d),d.getMonth()+1)));
  browse.value=selected;
  const duration=$("home-length"),previous=duration.value;
  duration.replaceChildren(new Option("—",""),...Array.from({length:30},(_,i)=>new Option(String(i+1),i+1)));
  duration.value=previous;
}
function stayEnd(from,length){
  const end=new Date(from+"T12:00:00");end.setDate(end.getDate()+Number(length));
  return isoDate(end);
}
function namedMonth(text){
  const normalized=normalizeSearchText(text);
  for(let i=0;i<12;i++){
    for(const locale of new Set([skandiLocale(),"en"])){
      const name=normalizeSearchText(new Intl.DateTimeFormat(locale,{month:"long"}).format(new Date(2026,i,15)));
      if(name&&(" "+normalized+" ").includes(" "+name+" "))return i+1;
    }
  }
  return 0;
}
function inSeason(item,month){
  if(!month)return true;
  if(item.travelMonths?.length)return item.travelMonths.includes(+month);
  const [first,last,...extra]=String(item.season||"").split(/\s*(?:[–—-]|\b(?:to|through|till|til)\b)\s*/i);
  const a=namedMonth(first),b=namedMonth(last);
  if(!a||extra.length||/[,;&]|\b(?:and|och|og)\b/i.test(item.season))return false;
  if(!b)return a===+month;
  return a<=b?month>=a&&month<=b:month>=a||month<=b;
}
function suggestPlan(){
  const ideas=$("plan-ideas"),reply=$("plan-answer");
  ideas.replaceChildren();
  if(!state.locationsLoaded){
    reply.textContent=planText("loading");state.retryPlan=true;
    if(!pending.bootstrap&&!pending.locations)send("HOME_LOCATIONS_REQUEST",{});
    return;
  }
  state.retryPlan=false;
  const raw=$("plan-request").value.trim(), phrase=" "+normalizeSearchText(raw)+" ";
  const says=v=>normalizeSearchText(v).length>1&&phrase.includes(" "+normalizeSearchText(v)+" ");
  const originPhrase=phrase.split(/\b(?:from|fran|fra|lahto)\s+/)[1];
  const origins=originPhrase?airportOptions().filter(row=>[row.iata,row.title,row.city].some(s=>s&&originPhrase.startsWith(normalizeSearchText(s)+" "))):[];
  const origin=origins.length===1?origins[0]:null;
  const month=namedMonth(phrase);
  const interests=Object.keys(INTEREST_RULES).filter(key=>INTEREST_RULES[key].test(phrase));
  const adults=Number(phrase.match(/\b([1-9]) (?:adults?|vuxna|voksne|aikuis)/)?.[1])||
    (/\b(two adults|tva vuxna|to voksne|kahdelle aikuiselle|for two)\b/.test(phrase)?2:0);
  const nights=Number(phrase.match(/\b([1-9]|[12]\d|30) (?:nights?|natter|netter|naetter|yota)\b/)?.[1])||
    (/\b(a week|one week|en vecka|en uke|en uge|viikko)\b/.test(phrase)?7:0);
  const nonstop=/\b(nonstop|non stop|direct flights?|direktflyg|direktefly|suora lento)\b/.test(phrase);
  const budget=raw.match(/\b(?:under|budget|up to|maximum|max|högst|maks|alle)\s+(?:(USD|EUR|SEK|NOK|DKK)\s*)?(\d{1,3}(?:[ ,]\d{3})+|\d{1,8})\b(?![.,]\d)(?:\s+([A-Z]{3})\b)?/i);
  const currency=(budget?.[1]||budget?.[3]||"").toUpperCase();
  const total=budget&&(!currency||currency==="FOR"||currency===SKANDI_USER_SETTINGS.currency)?Number(budget[2].replace(/[ ,]/g,"")):0;
  const options=destinationOptions(true).filter(place=>!origins.some(o=>place.iata===o.iata));
  const named=options.filter(place=>says(place.title)||says(place.country)||says(place.iata));
  const matches=(named.length?named:options).map(place=>{
    const link=item=>(place.id && (item.id===place.id||item.cityId===place.id))||item.slug===place.value;
    const related=[...state.destinations,...state.hotels,...state.offers].filter(link);
    const reasons=interests.filter(key=>related.some(item=>itemHasInterest(item,key))).map(key=>key==="luxury"?planText(key):skandiTranslate("home.commercial."+key));
    if(month&&related.some(item=>inSeason(item,month)))reasons.push(new Intl.DateTimeFormat(skandiLocale(),{month:"long"}).format(new Date(2026,month-1,1)));
    if(named.length)reasons.push(place.country||place.title);
    return {place,related,reasons};
  }).filter(m=>m.reasons.length).sort((a,b)=>b.reasons.length-a.reasons.length).slice(0,3);
  reply.textContent=matches.length?planText("choose"):planText("noMatch");
  for(const {place,related,reasons} of matches){
    const group=document.createElement("section");
    const select=document.createElement("button");
    select.type="button";
    select.innerHTML=`<strong>${esc(place.title)} ↗</strong><small>${esc(reasons.join(" · "))}</small>`;
    select.onclick=()=>{
      focusSearchTab("holidays");
      if(origin){$("hol-from-search").value=origin.label;$("hol-from-iata").value=origin.iata;}
      else if(originPhrase){$("hol-from-search").value="";$("hol-from-iata").value="";}
      renderAlternativeAirports();
      $("hol-destination").value=place.value;$("hol-destination-search").value=place.label;
      $("hol-destination-type").value=place.type;$("hol-destination-iata").value=place.iata;
      if(adults && adults+state.children+state.infants<=9 && state.infants<=adults){state.adults=adults;renderPax();}
      if(budget)setPackageBudget(total,SKANDI_USER_SETTINGS.currency);
      if(nonstop){$("package-direct").checked=true;$("package-options").open=true;}
      state.assistedPlace=place.id;
      state.facet=place.type;
      state.interestFacet="";
      $("discovery-month").value="";
      renderDiscovery();
      reply.textContent=planText("idea");
      const target=month?[...$("home-month").options].find(o=>Number(o.value.slice(-2))===month)?.value:"";
      $("home-length").value=nights?String(nights):"";
      if(target||nights||!state.dateRanges.holidays.from){
        openDatePicker($("holDateRangeButton"),target);
        if(target||nights){dateDraft={from:"",to:""};renderCalendar();}
      }else if(!$("hol-from-iata").value)$("hol-from-search").focus();
    };
    group.append(select);
    for(const kind of ["HOTEL","GUIDED_TOUR","ACTIVITY"]){
      const item=related.find(row=>row.entityType===kind&&safeRouteValue(row.href));
      if(!item)continue;
      const link=document.createElement("button");link.type="button";link.textContent=item.name+" ↗";link.onclick=()=>navigateParent(item.href);group.append(link);
    }
    ideas.append(group);
  }
}
function updateMiniSearch(){
  if($("home-edit-search").getAttribute("aria-expanded")==="true"){
    $("home-edit-search").textContent=planText("hide");
    return;
  }
  const panel=$("panel-"+state.activeTab);
  const places=[...panel.querySelectorAll(".airport-field input[type=text]")].map(input=>input.value.trim()).filter(Boolean);
  const dates=state.dateRanges[state.activeTab];
  $("home-edit-search").textContent=[places.join(" → "),dates.from?formatDate(dates.from):"",planText("edit")].filter(Boolean).join(" · ");
}
function expandSearch(open){
  $("home-edit-search").setAttribute("aria-expanded",String(open));
  updateMiniSearch();
  $("search-tabs").classList.toggle("is-compact",!open);
}
function setupPlanner(){
  monthOptions();
  $("home-month").onchange=()=>{state.calendarMonth=new Date($("home-month").value+"-01T12:00:00");renderCalendar();};
  $("home-length").onchange=()=>{
    if(dateDraft?.from){dateDraft.to=$("home-length").value?stayEnd(dateDraft.from,$("home-length").value):"";renderCalendar();}
  };
  $("discovery-month").onchange=()=>{state.facet="";renderDiscovery();};
  $("home-geography-filters").onchange=event=>{state.facet=event.target.value;renderDiscovery();};
  $("home-filter-toggle").onclick=event=>{
    const panel=$("home-stay-filters");
    panel.hidden=!panel.hidden;
    event.currentTarget.setAttribute("aria-expanded",String(!panel.hidden));
  };
  $("home-reset").onclick=()=>{
    state.interestFacet="";state.facet="";onlySaved=false;
    $("discovery-month").value="";$("discovery-budget").value="";
    renderDiscovery();$("home-filter-toggle").focus({preventScroll:true});
  };
  $("home-map-toggle").onclick=event=>{
    state.mapOpen=event.currentTarget.getAttribute("aria-expanded")!=="true";
    chosenPin="";showPlaceMap();
  };
  $("scene-market").onchange=()=>renderDiscovery();
  $("discovery-saved").onclick=()=>{onlySaved=!onlySaved;renderDiscovery();};
  $("discovery-budget").oninput=()=>renderDiscovery();
  $("home-edit-search").onclick=()=>expandSearch($("search-tabs").classList.contains("is-compact"));
  const jump=$("home-return-search");
  if(typeof IntersectionObserver==="function"){
    const observer=new IntersectionObserver(([entry])=>{
      jump.hidden=entry.isIntersecting||entry.boundingClientRect.bottom>0;
      if(!jump.hidden){
        const panel=$("panel-"+state.activeTab);
        const route=[...panel.querySelectorAll(".airport-field input[type=text]")].map(el=>el.value.trim()).filter(Boolean);
        jump.textContent=[route.join(" → ")||document.querySelector(".tab-btn.active").textContent,planText("edit")+" ↑"].join(" · ");
      }
    });
    observer.observe($("hero-wrap"));
    jump.onclick=()=>{
      expandSearch(true);
      $("search-tabs").scrollIntoView({block:"start"});
      document.querySelector(".tab-btn.active").focus({preventScroll:true});
    };
  }
  $("plan-toggle").onclick=()=>{
    const form=$("plan-form");form.hidden=!form.hidden;
    $("plan-toggle").setAttribute("aria-expanded",String(!form.hidden));
    if(!form.hidden)$("plan-request").focus();
  };
  $("plan-form").onsubmit=event=>{event.preventDefault();suggestPlan();};
  $("plan-request").oninput=()=>{$("plan-ideas").replaceChildren();$("plan-answer").textContent="";state.retryPlan=false;};
  $("hol-destination-search").addEventListener("input",()=>{state.assistedPlace="";});
  $("home-budget-amount").addEventListener("change",event=>{
    if(event.target.validity.valid)setPackageBudget(event.target.value,SKANDI_USER_SETTINGS.currency);
  });
  document.querySelectorAll(".airport-field").forEach(field=>{
    const done=document.createElement("button");done.type="button";done.className="location-close";
    done.textContent="×";done.dataset.i18nAriaLabel="home.date.close";done.setAttribute("aria-label",skandiTranslate("home.date.close"));
    done.onclick=()=>field.querySelector("input").blur();
    field.append(done);
  });
}


function boot(){
  window.__SKANDI_HOME_BOOTED__ = true;
  initializeSkandiSettings();
  window.addEventListener('skandi:market-change', ({detail})=>{
    saveSkandiSettings(detail.language,detail.currency,false);
  });
  setupTabs();
  setupPlanner();
  setupLocationSearch({inputId:"from",valueId:"fromIata",boxId:"fromSuggestions",kind:"airport"});
  setupLocationSearch({inputId:"to",valueId:"toIata",boxId:"toSuggestions",kind:"airport"});
  setupLocationSearch({inputId:"hol-from-search",valueId:"hol-from-iata",boxId:"hol-from-suggestions",kind:"airport"});
  setupLocationSearch({inputId:"hol-destination-search",valueId:"hol-destination",boxId:"hol-destination-suggestions",kind:"package",iataId:"hol-destination-iata",typeId:"hol-destination-type"});
  setupLocationSearch({inputId:"hotel-destination-search",valueId:"hotel-destination",boxId:"hotel-destination-suggestions",kind:"destination",iataId:"hotel-destination-iata",typeId:"hotel-destination-type"});
  setupLocationSearch({inputId:"sig-from-search",valueId:"sig-from-iata",boxId:"sig-from-suggestions",kind:"airport"});
  setupLocationSearch({inputId:"sig-destination-search",valueId:"sig-destination",boxId:"sig-destination-suggestions",kind:"package",iataId:"sig-destination-iata",typeId:"sig-destination-type"});
  setupDatePicker();
  applyDateLabelsOnly();
  renderPax();
  for (const id of ["from","hol-from-search","sig-from-search"]) $(id).addEventListener("input",renderAlternativeAirports);
  $("tab-content").addEventListener("keydown",event=>{
    if (event.key==="Enter" && !event.defaultPrevented && event.target.matches(".airport-field input[type=text]")) {
      event.preventDefault();
      runSearch(state.activeTab);
    }
  });
  $("package-budget-clear").onclick=()=>setPackageBudget();
  $("home-budget-currency").textContent=SKANDI_USER_SETTINGS.currency;
  $("home-budget-form").addEventListener("submit",event=>{
    event.preventDefault();
    if(!event.currentTarget.reportValidity())return;
    setPackageBudget($("home-budget-amount").value,SKANDI_USER_SETTINGS.currency);
    $("package-options").open=false;
    $("package-options").querySelector("summary").focus({preventScroll:true});
  });
  $("home-collection-action").onclick=()=>navigateRoute("skandiCollection");
  $("home-voy-image").addEventListener("error",event=>{event.currentTarget.hidden=true;});
  window.addEventListener("pageshow",event=>{
    if (!event.persisted) return;
    resetSearchLoading();
    send("HOME_PLANNING_REQUEST");
  });
  // The swap control belongs to Flight + Hotel.
  $("swapAirports")?.addEventListener("click",()=>{
    ensureLocationSelection("hol-from-search");ensureLocationSelection("hol-destination-search");
    const origin=$("hol-from-iata").value,destination=$("hol-destination-iata").value;
    if(!origin||!destination)return showInlineStatus(skandiTranslate("home.status.selectPackageRoute"),true);
    const places = destinationOptions(true).filter(place=>place.iata===origin && ["CITY","DESTINATION"].includes(place.type));
    if (places.length !== 1) {
      $("hol-destination-search").focus();
      return showInlineStatus(skandiTranslate("home.plan.swapUnavailable"), true);
    }
    const airport = airportOptions().find(place=>place.iata===destination);
    $("hol-from-iata").value=destination;
    $("hol-from-search").value=airport?.label || destination;
    $("hol-destination").value=places[0].value;
    $("hol-destination-iata").value=origin;
    $("hol-destination-type").value=places[0].type;
    $("hol-destination-search").value=places[0].label;
  });
  document.querySelectorAll("[data-counter]").forEach(btn=>btn.onclick=()=>clampPax(btn.dataset.counter, state[btn.dataset.counter]+Number(btn.dataset.step||0)));
  document.querySelectorAll("[data-search]").forEach(btn=>btn.onclick=()=>runSearch(btn.dataset.search));
  document.querySelectorAll("[data-nav]").forEach(btn=>btn.onclick=()=>navigateParent(btn.dataset.nav));
  document.querySelectorAll("[data-home-link]").forEach(btn=>btn.onclick=()=>{
    const path=masterRoute(btn.dataset.homeLink);if(path) {postToParent({source:SOURCE,type:"HOME_NAVIGATE",payload:{path}});}else showBridgeStatus("This link is not available yet.",true);
  });
  document.querySelectorAll("button[data-route-key]").forEach(btn=>btn.onclick=()=>{
    const key=btn.dataset.routeKey;
    navigateRoute(key);
  });
  $("editSearchButton").onclick=()=>{ document.body.classList.remove("search-mode"); window.scrollTo({top:0,behavior:"smooth"}); };
  $("flight-results-list").addEventListener("click",()=>{});
  renderBootstrap({});
  applyTranslations();
  send("MASTER_CONFIG_REQUEST",{context:"home"});
  send("MASTER_NAVIGATION_REQUEST",{context:"home"});
  renderStoreAd();
  send("SKANDI_PRESENTATION_READY");
  window.addEventListener("skandi:settings-changed",()=>{
    $("plan-ideas").replaceChildren();
    $("plan-answer").textContent="";
    if (state.packageBudget?.budgetCurrency !== SKANDI_USER_SETTINGS.currency) setPackageBudget();
    requestBootstrap(true);
  });
  requestBootstrap();
  readyTimer=setInterval(()=>{if(pending.bootstrap?.message.type==="HOME_READY")postToParent(pending.bootstrap.message);},1500);
  document.addEventListener("visibilitychange",()=>{
    if(!document.hidden&&state.lastBootstrapAt&&Date.now()-state.lastBootstrapAt>300000&&!pending.bootstrap)requestBootstrap(true);
  });
}
let homeBookingChannel="";
window.addEventListener("message",event=>{
  if(event.source!==window.parent)return;
  let msg=event.data||{};
  if(typeof msg==="string"){try{msg=JSON.parse(msg);}catch(_){return;}}
  if(!msg||msg.source!==PARENT)return;
  if(msg.type==="HOME_BOOKING_OPEN" && msg.payload?.bookingChannel){
    homeBookingChannel=msg.payload.bookingChannel;
    resetSearchLoading();
    state.didRestoreSearch=false;
    const home=document.getElementById("skandi-home-content");
    if(home)home.hidden=true;
    postToParent({source:"SKANDI_SUPPORT_CHAT",type:"SUPPORT_CHAT_CHECKOUT_CONTEXT",payload:{active:true}});
    return;
  }
  if(msg.type==="HOME_BOOKING_CLOSE" && msg.payload?.bookingChannel===homeBookingChannel){
    homeBookingChannel="";
    const home=document.getElementById("skandi-home-content");
    if(home)home.hidden=false;
    postToParent({source:"SKANDI_SUPPORT_CHAT",type:"SUPPORT_CHAT_CHECKOUT_CONTEXT",payload:{active:false}});
    resetSearchLoading();
    if(msg.payload.error)handleError(msg.payload.error);
    else showStatus("");
    return;
  }
  if(msg.type==="SKANDI_MASTER_CONFIG" || msg.type==="SKANDI_MASTER_NAVIGATION"){
    const payload=msg.payload||{};
    MASTER_CONTEXT={
      ...MASTER_CONTEXT,
      ...payload,
      routes:{...(MASTER_CONTEXT.routes||{}),...(payload.routes||{})},
      customer:payload.customer||MASTER_CONTEXT.customer||{}
    };
    if(payload.customerSession?.loggedIn===false && state.planning.member){
      state.planning={member:false};
      renderPlanning();
    }
    if(payload.settings)saveSkandiSettings(payload.settings.language,payload.settings.currency,false);
    renderVoyCard();
    renderStoreAd();
    renderDiscovery();
  }
  if(msg.type==="CUSTOMER_SETTINGS_STATE")saveSkandiSettings(msg.payload?.language,msg.payload?.currency,false);
  if(msg.type==="HOME_HOST_READY"){
    state.hostReady=msg.payload||{};
    MASTER_CONTEXT.routes={...MASTER_CONTEXT.routes,...(msg.payload?.routes||{})};
    if(!state.hasBootstrapped)requestBootstrap();
  }
  if (msg.type==="SKANDI_PRESENTATION_DATA") {
    if(msg.payload?.path && msg.payload.path!=="/")return;
    state.presentation = msg.payload || null;
    applyHomePresentation(state.presentation);
    renderStoreAd();
    renderDiscovery();
  }
  if (msg.type==="HOME_FAVORITE_RESULT")favoriteResult(msg.payload||{},msg.requestId);
  if (msg.type==="HOME_PLANNING_STATE") {
    const next=msg.payload||{};
    if(next.partial && !state.planning.member)return;
    if(!next.partial){
      for(const {timer} of pendingSaves.values())clearTimeout(timer);
      pendingSaves.clear();
      onlySaved=false;
    }
    state.planning = next.partial?{...state.planning,...next}:next;
    renderPlanning();
    renderDiscovery();
    if (state.planning.edit && !state.didRestoreSearch) {
      state.didRestoreSearch = restoreSearch(state.planning.edit);
    }
  }
  if (msg.type==="HOME_VOY_STORY") {
    state.voyStory = msg.payload || null;
    renderVoyCard();
    renderDiscovery();
  }
  if(msg.type==="HOME_LOCATION_DATA"&&releaseRequest("locations",msg.requestId))renderLocationData(msg.payload||{});
  if(msg.type==="HOME_FLIGHT_PLACES_RESULT")$(msg.payload?.inputId)?.__acceptFlightPlaces?.(msg);
  if(msg.type==="HOME_BOOTSTRAP_RESULT"&&msg.requestId===state.bootstrapId){
    releaseRequest("bootstrap",msg.requestId);
    clearInterval(readyTimer);readyTimer=null;state.hasBootstrapped=true;
    MASTER_CONTEXT.routes={...MASTER_CONTEXT.routes,...(msg.payload?.routes||{})};
    showBridgeStatus("");renderBootstrap(msg.payload||{});
  }
  if(msg.type==="HOME_SEARCH_RESULT"&&releaseRequest("search",msg.requestId)){
    renderResults(Array.isArray(msg.payload?.items)?msg.payload.items:[]);
    if(msg.payload?.errors?.length)showStatus(state.lastResults.length
      ? "Some travel results are unavailable. The available results are shown below."
      : "The travel provider could not complete this search. Please try again.",true);
  }
  if (msg.type==="HOME_NAVIGATE_TO_OFFER" && (releaseRequest("selection",msg.requestId) || releaseRequest("search",msg.requestId))) {
    resetSearchLoading();
    showStatus("");
  }
  if(msg.type==="HOME_FOCUS_SEARCH"){
    expandSearch(true);
    document.body.classList.remove("search-mode");
    document.getElementById("hero-wrap")?.scrollIntoView({behavior:"smooth",block:"start"});
    window.setTimeout(()=>$("panel-"+state.activeTab)?.querySelector(".airport-field input[type='text']")?.focus(),350);
  }
  if(msg.type==="FOOTER_NEWSLETTER_RESULT"){
    const toast=document.getElementById("skandiToast");
    if(toast){
      const newsletterCode=String(msg.payload?.code||"");
      const newsletterMessage =
        newsletterCode==="EMAIL_REQUIRED"
          ? skandiTranslate("toast.newsletterEmailRequired")
          : newsletterCode==="ALREADY_ACTIVE"
            ? skandiTranslate("toast.newsletterAlreadyActive")
            : newsletterCode==="SUBSCRIBED"
              ? skandiTranslate("toast.newsletterThanks")
              : newsletterCode==="SIGNUP_FAILED"
                ? skandiTranslate("toast.newsletterFailed")
                : (msg.payload?.message || (msg.payload?.ok ? skandiTranslate("toast.newsletterThanks") : skandiTranslate("toast.newsletterFailed")));
      toast.textContent=newsletterMessage;
      toast.classList.toggle("error",!msg.payload?.ok);
      toast.classList.add("show");
      window.setTimeout(()=>toast.classList.remove("show"),3200);
    }
  }
  if(msg.type==="HOME_ERROR"){
    const key=Object.keys(pending).find(key=>pending[key]?.requestId===msg.requestId);
    if(!key)return;
    releaseRequest(key,msg.requestId);
    if(key==="bootstrap"||key==="locations"){
      clearInterval(readyTimer);readyTimer=null;
      showBridgeStatus(msg.payload?.message||"Home is temporarily unavailable.",true,true);
    } else handleError(msg.payload?.message||"This request could not be completed.");
  }
});
// Report meaningful height changes; avoid a resize feedback loop.
let lastReportedHeight=0;
if(typeof ResizeObserver==="function"){
  const resizeObserver=new ResizeObserver(()=>{
    const height=Math.ceil(document.body.getBoundingClientRect().height)+40;
    if(Math.abs(height-lastReportedHeight)>4){lastReportedHeight=height;send("RESIZE_IFRAME",{height});}
  });
  resizeObserver.observe(document.body);
}
boot();
initializeBridge();



/* Mobile-only interaction improvements; all search and navigation messages stay with Home. */
(function () {
  'use strict';
  const root = document.getElementById('skandi-home-content');
  const app = document.getElementById('skandi-app-root');
  if (!root || !app || !window.matchMedia) return;
  const mobile = window.matchMedia('(max-width: 760px)');

  // Keep the original counters and age controls; the summary is derived from them.
  function setupTravelers(panel) {
    const row = panel.querySelector('.pax-row');
    const ages = panel.querySelector('[data-home-ages]');
    if (!row || !ages || row.parentNode !== ages.parentNode) return;
    const details = document.createElement('details');
    details.className = 'home-travelers';
    const summary = document.createElement('summary');
    const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    icon.setAttribute('viewBox', '0 0 24 24');
    icon.setAttribute('aria-hidden', 'true');
    icon.classList.add('home-travelers-icon');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', 'M16 20v-1a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v1M10 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM17 8a3 3 0 0 1 0 6M18 15a4 4 0 0 1 3 4v1');
    icon.appendChild(path);
    const text = document.createElement('span');
    text.className = 'home-travelers-summary';
    const label = document.createElement('span');
    label.className = 'home-travelers-label';
    label.dataset.i18n = 'home.plan.travelers';
    label.textContent = typeof skandiTranslate === 'function' ? skandiTranslate(label.dataset.i18n) : 'Travelers';
    summary.append(label, icon, text);
    row.parentNode.insertBefore(details, row);
    const fields = document.createElement('div');
    fields.className = 'home-traveler-fields';
    fields.append(row, ages);
    details.append(summary, fields);
    const extra = panel.querySelector('[data-home-traveler-options]');
    if (extra) fields.append(extra);
    const done = document.createElement('button');
    done.type = 'button';
    done.className = 'home-text-button';
    done.dataset.i18n = 'home.plan.done';
    done.textContent = typeof skandiTranslate === 'function' ? skandiTranslate(done.dataset.i18n) : 'Done';
    done.onclick = () => { details.open = false; summary.focus(); };
    fields.append(done);
    function update() {
      const parts = [];
      row.querySelectorAll('.field').forEach(field => {
        const label = field.querySelector('label');
        const count = field.querySelector('.counter span');
        if (!label || !count) return;
        const labelText = label.textContent.trim();
        const value = Number(count.textContent.trim()) || 0;
        if (value || !parts.length) parts.push(value + ' ' + labelText);
        field.querySelectorAll('.counter button').forEach(button => {
          button.setAttribute('aria-label', (Number(button.dataset.step) > 0 ? '+ ' : '− ') + labelText);
        });
      });
      text.textContent = parts.join(' · ');
    }
    const observer = new MutationObserver(update);
    observer.observe(row, {subtree:true, childList:true, characterData:true});
    update();
    return details;
  }
  root.querySelectorAll('.tab-panel').forEach(setupTravelers);
  if (mobile.addEventListener) mobile.addEventListener('change', updateKeyboard);
  else if (mobile.addListener) mobile.addListener(updateKeyboard);

  // Preserve the existing tab click handlers and provide standard tab semantics.
  const tabList = document.getElementById('tab-header');
  if (tabList) {
    const tabs = Array.from(tabList.querySelectorAll('.tab-btn'));
    function syncTabs() {
      tabs.forEach(tab => {
        const selected = tab.classList.contains('active');
        const panel = document.getElementById('panel-' + tab.dataset.tab);
        tab.setAttribute('role', 'tab');
        tab.setAttribute('aria-selected', String(selected));
        tab.tabIndex = selected ? 0 : -1;
        if (panel) {
          tab.setAttribute('aria-controls', panel.id);
          panel.setAttribute('role', 'tabpanel');
        }
      });
    }
    tabList.addEventListener('click', event => {
      if (event.target.closest('.tab-btn')) syncTabs();
    });
    tabList.addEventListener('keydown', event => {
      const visible = tabs.filter(tab => !tab.hidden);
      const index = visible.indexOf(event.target);
      if (index < 0 || !['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
      event.preventDefault();
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? visible.length - 1 :
        (index + (event.key === 'ArrowRight' ? 1 : -1) + visible.length) % visible.length;
      visible[next].click();
      visible[next].focus({preventScroll:true});
      visible[next].scrollIntoView({block:'nearest', inline:'nearest'});
    });
    syncTabs();
  }

  if (window.__SKANDI_SHELL__) return; // Compiled pages share the shell's keyboard handling.
  // Only a top-level page can observe its own keyboard viewport reliably.
  // Cross-origin Wix iframes continue to use the host's dimensions.
  function updateKeyboard() {
    const viewport = window.visualViewport;
    const active = document.activeElement;
    const editable = active && app.contains(active) &&
      (active.matches('input:not([type="hidden"]), textarea, [contenteditable="true"]'));
    const canMeasure = window.top === window && mobile.matches && viewport && Math.abs(viewport.scale - 1) < .02;
    const keyboard = Boolean(canMeasure && editable && window.innerHeight - viewport.height > 120);
    document.body.classList.toggle('skandi-home-keyboard', keyboard);
    if (keyboard) {
      document.documentElement.style.setProperty('--skandi-visible-height', Math.round(viewport.height) + 'px');
      document.documentElement.style.setProperty('--skandi-visible-top', Math.round(viewport.offsetTop) + 'px');
      requestAnimationFrame(() => {
        if (document.activeElement !== active) return;
        const field = active.getBoundingClientRect();
        const bounds = app.getBoundingClientRect();
        if (field.bottom > bounds.bottom - 12) app.scrollBy({top:field.bottom - bounds.bottom + 24, behavior:'auto'});
        else if (field.top < bounds.top + 12) app.scrollBy({top:field.top - bounds.top - 24, behavior:'auto'});
      });
    }
  }
  document.addEventListener('focusin', updateKeyboard);
  document.addEventListener('focusout', () => requestAnimationFrame(updateKeyboard));
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', updateKeyboard, {passive:true});
    window.visualViewport.addEventListener('scroll', updateKeyboard, {passive:true});
  }
  window.addEventListener('resize', updateKeyboard, {passive:true});
  updateKeyboard();
})();
