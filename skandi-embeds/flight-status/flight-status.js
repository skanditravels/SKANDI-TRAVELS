const SOURCE = "SKANDI_FLIGHT_STATUS";
            const PARENT_SOURCE = "SKANDI_WIX_PARENT";
            let currentMode = "airport";
            let clockTimer = 0;
            let searchTimer = 0;
            let searchSerial = 0,
                pendingSearch = "";
            let pendingQuery = null;
            let hostReady = false;
            let requestedAirport = "";
            let directoryReady = false;
            const airportSnapshots = new Map();
            let contextTimer = 0;
            const SEARCH_TIMEOUT_MS = 25000;
            const CONTEXT_TIMEOUT_MS = 15000;
            const STANDARD_FLIGHT_COLUMNS = ["airline","flight","time","place","terminal","facility","remarks"];
            let airportTimezone = "UTC";
            let activeAirportContext = null;
            let contextRequestSerial = 0;
            let pendingContext = null;
            let airportDirectory = [];
            let selectedAirportIata = "";
            let selectedFromIata = "";
            let selectedToIata = "";
            const suggestionIndex = {
                airport: -1,
                from: -1,
                to: -1
            };
            let activeSuggestionIndex = -1;
            let lastFlightItems = [];
            let lastFlightMeta = {};
            let displayedAirport = "";
            let renderedBoardDay = "";
            let boardLanguage = airportFids.locale(window.navigator.language);
            let codeshareIndex = 0;
            let fidsOpenKey = "";
            let fidsOpenScope = "";
            let fidsFilterActive = false;
            const fidsSearchKey = value => String(value??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim();
            let codeshareTick = false;
            window.setInterval(() => {
                if (document.hidden || window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) return;
                codeshareTick = !codeshareTick;
                codeshareIndex++;
                if (el("hardwareCasing")?.classList.contains("airport-fids-screen")) {
                    for (const node of el("rows").querySelectorAll("[data-fids-codeshares]")) {
                        const list = node.dataset.fidsCodeshares.split("|");
                        node.textContent = list[codeshareIndex % list.length];
                    }
                    return;
                }
                if (lastFlightItems && lastFlightItems.length) {
                    refreshVisibleFidsRows();
                }
            }, 3500);

            const airportContextCache = new Map();
            const fidsValueCache = new Map();

            const el = (id) => document.getElementById(id);
            const escapeHtml = (value) => String(value ?? "")
                .replace(/&/g, "&amp;")
                .replace(/</g, "&lt;")
                .replace(/>/g, "&gt;")
                .replace(/"/g, "&quot;")
                .replace(/'/g, "&#39;");
            const fields = {
                airport: document.querySelector("#airport"),
                from: document.querySelector("#from"),
                to: document.querySelector("#to"),
                flightNumber: document.querySelector("#flightNumber")
            };

            function safeUrl(value) {
                try {
                    const url = new URL(String(value || "").trim());
                    return url.protocol === "https:" ? url.href : "";
                } catch (_) {
                    return ""
                }
            }

            function calculateCustomStatus(item, rulesMeta, isArrivals) {
  const statusStr = String(item.status || "").toLowerCase();
  
  // Hard rule overrides take priority
  if (statusStr === "cancelled") return { text: "CANCELLED", cls: "flap-bad" };
  if (statusStr === "diverted") return { text: "DIVERTED", cls: "flap-bad" };
  if (statusStr === "landed") return { text: "ARRIVED", cls: "flap-ok" };
  
  const side = isArrivals ? item.arrival : item.departure;
  if (!side) return { text: "ON TIME", cls: "flap-ok" };

  // If a delay integer exists and is greater than zero
  if (side.delay && Number(side.delay) > 0) {
    return { text: "DELAYED " + side.delay + "M", cls: "flap-warn" };
  }

  // If the telemetry stream reports active airborne tracking status
  if (statusStr === "en-route" || statusStr === "active") {
    return { text: isArrivals ? "EN ROUTE" : "DEPARTED", cls: "flap-ok" };
  }

  // Calculate live clock windows for scheduled upcoming operations
  if (!side.scheduled) return { text: "ON TIME", cls: "flap-ok" };
  
  const scheduledTime = new Date(side.scheduled);
  const currentTime = new Date(); // Browser system time tracking clock

  if (Number.isNaN(scheduledTime.getTime())) return { text: "ON TIME", cls: "flap-ok" };

  // Calculate absolute left window time duration metric in minutes
  const deltaMinutes = (scheduledTime - currentTime) / (1000 * 60);

  const activeCarrier = (item.cs_airline_iata && codeshareTick) ? item.cs_airline_iata : item.airlineIata;
  const rules = rulesMeta || {};
  const rule = rules[activeCarrier] || rules["DEFAULT"] || { boarding_window: 40, final_call_window: 15 };

  // If the flight is past takeoff but has no airborne signal yet, keep it as dynamic wayfinding status
  if (deltaMinutes <= 0) {
    return { text: isArrivals ? "EXPECTING" : "GATE CLOSED", cls: "flap-ok" };
  }
  if (deltaMinutes <= rule.final_call_window) {
    return { text: "FINAL CALL", cls: "flap-warn" };
  }
  if (deltaMinutes <= rule.boarding_window) {
    return { text: "BOARDING", cls: "flap-warn" };
  }

  return { text: "ON TIME", cls: "flap-ok" };
}


            function parseMaybeJson(value) {
                if (value == null || value === "") return null;
                if (typeof value === "object") return value;
                try {
                    return JSON.parse(String(value))
                } catch (_) {
                    return value
                }
            }

            function normalizeList(value) {
                if (value == null || value === "") return [];
                const parsed = parseMaybeJson(value);
                const list = Array.isArray(parsed) ? parsed : [parsed];
                return list.flatMap(entry => {
                    const next = parseMaybeJson(entry);
                    return Array.isArray(next) ? next : [next];
                }).filter(Boolean);
            }

            function objectFrom(value) {
                const parsed = parseMaybeJson(value);
                return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
            }

            function textValue(value, fallback = "") {
                if (value == null) return fallback;
                if (typeof value === "string" || typeof value === "number") return String(value);
                return fallback;
            }

            function validHex(value) {
                const v = String(value || "").trim();
                return /^#[0-9a-fA-F]{6}$/.test(v) ? v : "";
            }

            function contextPathAction(kind, item) {
                const source = item && typeof item === "object" ? item : {};
                post("FLIGHT_STATUS_AIRPORT_ACTION", {
                    kind,
                    airportIata: activeAirportContext?.airport?.iata || resolveAirportIata(),
                    item: {
                        publicId: textValue(source.publicId),
                        entityType: textValue(source.entityType),
                        slug: textValue(source.slug),
                        destinationSlug: textValue(source.destinationSlug)
                    }
                });
            }

            function post(type, payload) {
                window.parent.postMessage({
                    source: SOURCE,
                    type,
                    payload: payload || {},
                    timestamp: new Date().toISOString()
                }, "*");
            }

            function isoDate(d) {
                const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
                return local.toISOString().slice(0, 10);
            }

            // Provider contract still carries a service date, calculated automatically.
            function currentBoardDate(code = resolveAirportField("airport")) {
                return airportFids.localDate(airportFids.iata(code) ? "Europe/Stockholm" : airportDirectory.find(item=>item.iata===code||item.icao===code)?.timezone || "UTC");
            }

            function setDateLimits() {
                if (el("screenDate")) el("screenDate").textContent = currentBoardDate();
            }

            function setMode(mode = "airport") {
                currentMode = "airport";
                document.querySelectorAll("[data-lookup-mode]").forEach(button => {
                    const active = button.dataset.lookupMode === currentMode;
                    button.classList.toggle("active", active);
                    button.setAttribute("aria-selected", String(active));
                });
                document.querySelectorAll("[data-mode-field]").forEach(node => node.classList.toggle("hidden", node.dataset.modeField !== currentMode));
                const controls = el("searchBtn")?.closest(".airport-controls");
                if (controls) {
                    controls.classList.remove("mode-airport", "mode-flight", "mode-route");
                    controls.classList.add(`mode-${currentMode}`);
                }
                if (currentMode !== "airport") {
                    el("boardType").value = "departures";
                    closeAllAirportSuggestions();
                }
                const labels = {
                    airport: "Airport Board",
                    flight: "Flight Number",
                    route: "Route"
                };
                if (el("boardMode")) el("boardMode").textContent = labels[currentMode];
                if (el("queryLabel")) el("queryLabel").textContent = currentMode === "airport" ? "Airport board" : currentMode === "flight" ? "Flight lookup" : "Route lookup";
                if (el("screenPrimaryLabel")) el("screenPrimaryLabel").textContent = currentMode === "airport" ? "AIRPORT" : currentMode === "flight" ? "FLIGHT" : "ROUTE";
                if (el("resultScopeLabel")) el("resultScopeLabel").textContent = currentMode === "airport" ? "Airport view" : currentMode === "flight" ? "Flight view" : "Route view";
                const meta = currentMode === "airport" ?
                    "Select an airport to view current departures or arrivals." :
                    currentMode === "flight" ?
                    "Enter an airline flight number to check the latest returned status for the selected date." :
                    "Enter at least an origin or destination airport to review flights on that route.";
                el("boardMeta").textContent = meta;
                if (el("querySummary")) el("querySummary").textContent = currentMode === "airport" ? "Select an airport to load the board" : currentMode === "flight" ? "Enter a flight number" : "Enter a route";
                setDateLimits();
                updateBoardType();
                setNotice("");
            }

            function cleanIata(value) {
                return String(value || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4);
            }

            function airportSearchText(value) {
                return String(value || "").trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
            }

            function selectedIataFor(fieldId) {
                if (fieldId === "airport") return selectedAirportIata;
                if (fieldId === "from") return selectedFromIata;
                if (fieldId === "to") return selectedToIata;
                return "";
            }

            function setSelectedIata(fieldId, value) {
                const code = cleanIata(value);
                if (fieldId === "airport") selectedAirportIata = code;
                if (fieldId === "from") selectedFromIata = code;
                if (fieldId === "to") selectedToIata = code;
                const input = el(fieldId);
                if (input) input.dataset.selectedIata = code;
            }

            function resolveAirportField(fieldId) {
                if(fieldId!=="airport") return "";
                const code=cleanIata(el("airport")?.value);
                return airportDirectory.some(item=>item.iata===code)?code:"";
            }

            function populateAirportDropdown(){
                const select=el("airport");
                const previous=select.value;
                const match=airportDirectory.find(item=>item.iata===requestedAirport||item.icao===requestedAirport);
                const code=previous||match?.iata||"";
                select.innerHTML=airportFids.airportOptions(airportDirectory,code,airportDirectory.length?"Select airport":"No airports available");
                select.disabled=!airportDirectory.length;
                if(match&&!previous){
                    requestedAirport="";
                    select.value=match.iata;
                    search();
                }else if(requestedAirport&&!match){
                    requestedAirport="";
                    setNotice("This airport is not available in the published airport directory.",true);
                }
            }

            function airportLabel(item) {
                return [item?.city, item?.country].filter(Boolean).join(" · ");
            }

            function suggestionHost(fieldId) {
                return el(`${fieldId}Suggestions`)
            }

            function closeAirportSuggestions(fieldId = "airport") {
                const host = suggestionHost(fieldId);
                if (host) {
                    host.classList.remove("open");
                    host.innerHTML = "";
                }
                const input = el(fieldId);
                if (input) input.setAttribute("aria-expanded", "false");
                suggestionIndex[fieldId] = -1;
                if (fieldId === "airport") activeSuggestionIndex = -1;
            }

            function closeAllAirportSuggestions() {
                ["airport", "from", "to"].forEach(closeAirportSuggestions)
            }

            function selectAirport(item, {
                searchNow = false,
                fieldId = "airport"
            } = {}) {
                if (!item?.iata) return;
                const code = cleanIata(item.iata);
                setSelectedIata(fieldId, code);
                const input = el(fieldId);
                if (input) input.value = code;
                closeAirportSuggestions(fieldId);
                if (fieldId === "airport") setDateLimits();
                if (searchNow) search();
            }

            function airportMatches(query) {
                const needle = airportSearchText(query);
                if (!needle) return airportDirectory.slice(0, 8);
                return airportDirectory.filter(item => {
                    const hay = [item.iata, item.icao, item.title, item.city, item.country].map(airportSearchText).join(" ");
                    return hay.includes(needle);
                }).slice(0, 8);
            }

            function renderAirportSuggestions(query, fieldId = "airport") {
                const host = suggestionHost(fieldId);
                const input = el(fieldId);
                if (!host || !input || !airportDirectory.length) {
                    closeAirportSuggestions(fieldId);
                    return;
                }
                const matches = airportMatches(query);
                if (!matches.length) {
                    closeAirportSuggestions(fieldId);
                    return;
                }
                let index = suggestionIndex[fieldId];
                index = Math.min(Math.max(index, 0), matches.length - 1);
                suggestionIndex[fieldId] = index;
                if (fieldId === "airport") activeSuggestionIndex = index;
                host.innerHTML = matches.map((item, i) => `<button type="button" class="airport-suggestion ${i===index?"active":""}" role="option" aria-selected="${i===index}" data-airport-index="${i}"><span class="airport-suggestion-code">${escapeHtml(item.iata)}</span><span class="airport-suggestion-copy"><strong>${escapeHtml(item.title||item.iata)}</strong><small>${escapeHtml(airportLabel(item))}</small></span></button>`).join("");
                host.classList.add("open");
                input.setAttribute("aria-expanded", "true");
                host.querySelectorAll("[data-airport-index]").forEach(button => button.addEventListener("click", () => {
                    const item = matches[Number(button.dataset.airportIndex)];
                    selectAirport(item, {
                        searchNow: fieldId === "airport",
                        fieldId
                    });
                }));
            }

            function values() {
                const airport = resolveAirportField("airport");
                return {mode:"airport",airport,date:currentBoardDate(airport),clientToday:isoDate(new Date()),boardType:el("boardType").value};
            }

            function validate(v) {
                return v.airport ? "" : "Select an airport from the list or enter a valid IATA code.";
            }

            function setNotice(message, isError) {
                const notice = el("notice");
                if (!message) {
                    notice.style.display = "none";
                    notice.textContent = "";
                    return;
                }
                notice.className = isError ? "notice error" : "notice ok";
                notice.textContent = message;
                notice.style.display = "block";
            }

            function setStatusLabels(syncText, resultText) {
                if (syncText != null) {
                    if (el("updatedAt")) el("updatedAt").textContent = syncText;
                    if (el("updatedAtHero")) el("updatedAtHero").textContent = syncText;
                }
                if (resultText != null) {
                    if (el("resultCount")) el("resultCount").textContent = resultText;
                    if (el("resultCountHero")) el("resultCountHero").textContent = resultText;
                }
            }

            function setBoardBusy(isBusy) {
                el("flightBoardActions")?.setAttribute("aria-busy",String(Boolean(isBusy)));
            }

            function clearSearchTimeout() {
                if (searchTimer) {
                    window.clearTimeout(searchTimer);
                    searchTimer = 0;
                }
            }

            function clearContextTimeout() {
                if (contextTimer) {
                    window.clearTimeout(contextTimer);
                    contextTimer = 0;
                }
            }

            function clearRequestTimeouts() {
                pendingSearch = "";
                pendingQuery = null;
                displayedAirport = "";
                lastFlightItems = [];
                lastFlightMeta = {};
                showHistoricalFlights = false;
                searchSerial++;
                clearSearchTimeout();
                clearContextTimeout();
            }

            function armSearchTimeout() {
                clearSearchTimeout();
                searchTimer = window.setTimeout(() => {
                    searchTimer = 0;
                    pendingSearch = "";
                    pendingQuery = null;
                    setBoardBusy(false);
                    el("hardwareCasing")?.classList.remove("is-searching");
                    el("rows")?.closest(".board-screen")?.setAttribute("aria-busy", "false");
                    setBoardMessage("UPDATE TIMED OUT", "The flight feed did not answer in time. Select an airport again or switch direction to retry.", "flap-warn");
                    setStatusLabels("Update Timed Out", "Retry");
                    if (el("boardStatusEcho")) el("boardStatusEcho").textContent = "";
                    setNotice("The flight feed took too long to respond. Please try again.", true);
                }, SEARCH_TIMEOUT_MS);
            }

            function armContextTimeout(code, serial, key) {
                clearContextTimeout();
                contextTimer = window.setTimeout(() => {
                    contextTimer = 0;
                    if (!pendingContext || pendingContext.serial !== serial || pendingContext.key !== key) return;
                    pendingContext = null;
                    if (!activeAirportContext) setContextState("welcome");
                    document.body.classList.remove("has-airport-selection");
                    setNotice(`Airport guide for ${code} is taking longer than expected. The flight board can still be used.`, false);
                }, CONTEXT_TIMEOUT_MS);
            }

            function airportSnapshotKey(query, direction = query.boardType) {
                return [airportFids.iata(query.airport) || query.airport, query.date, direction].join("|");
            }

            function renderAirportSnapshot(board) {
                render(board.items || [], board.meta || {});
                if (!board.error) return;
                setBoardMessage("BOARD UNAVAILABLE", board.error, "flap-bad");
                el("boardMeta").textContent = board.error;
                setStatusLabels("Update failed", "");
            }

            function search({force = false} = {}) {
                setDateLimits();
                const v = values();
                const error = validate(v);
                if (error) {
                    setNotice(error, true);
                    return;
                }
                const includeBoth = v.mode === "airport" && Boolean(airportFids.iata(v.airport));
                if (includeBoth && pendingQuery?.mode === "airport" &&
                    airportSnapshotKey(v, "") === airportSnapshotKey(pendingQuery, "")) return;
                clearSearchTimeout();
                setNotice("");
                closeAllAirportSuggestions();
                if (v.mode === "airport") {
                    setSelectedIata("airport", v.airport);
                    /* Airport guide moved to Travel Info / Airport Information. */
                } else {
                    activeAirportContext = null;
                    pendingContext = null;
                    airportTimezone = "UTC";
                    document.body.classList.remove("has-airport-selection", "has-airport-context");
                    setContextState("welcome");
                }
                if (v.mode === "route") {
                    if (v.from) setSelectedIata("from", v.from);
                    if (v.to) setSelectedIata("to", v.to);
                }
                if (v.mode === "airport" && v.airport !== displayedAirport) showHistoricalFlights = false;
                displayedAirport = v.mode === "airport" ? v.airport : "";
                if (v.mode === "airport") {
                    airportTimezone = airportFids.iata(v.airport) ? "Europe/Stockholm"
                        : airportDirectory.find(airport => airport.iata === v.airport || airport.icao === v.airport)?.timezone || "UTC";
                }
                updateBoardType();
                updateClock();
                el("querySummary").textContent = describeQuery(v);
                el("screenAirport").textContent = v.mode === "airport" ? v.airport : v.mode === "flight" ? v.flightNumber : `${v.from || "ANY"}→${v.to || "ANY"}`;
                el("screenDate").textContent = v.date;
                const snapshot = !force && v.mode === "airport" && airportSnapshots.get(airportSnapshotKey(v));
                if (snapshot && !snapshot.error) {
                    pendingQuery = null;
                    pendingSearch = "";
                    renderAirportSnapshot(snapshot);
                    return;
                }
                if(force){airportSnapshots.delete(airportSnapshotKey(v,"departures"));airportSnapshots.delete(airportSnapshotKey(v,"arrivals"));}
                setBoardBusy(true);
                el("hardwareCasing")?.classList.add("is-searching");
                el("rows")?.closest(".board-screen")?.setAttribute("aria-busy", "true");
                setStatusLabels("Updating", "");
                if (el("boardStatusEcho")) el("boardStatusEcho").textContent = "";
                setBoardMessage("UPDATING FIDS", "Loading the latest available flight information", "flap-warn", true);
                armSearchTimeout();
                pendingSearch = String(++searchSerial);
                pendingQuery = v;
                post("FLIGHT_STATUS_SEARCH", {
                    ...v,
                    includeBoth,
                    requestId: pendingSearch
                });
            }

            function fmtDate(value) {
                if (!value) return "";
                const d = new Date(value);
                if (Number.isNaN(d.getTime())) return String(value).slice(0, 9);
                const months = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
                return `${months[d.getMonth()]} ${String(d.getDate()).padStart(2,'0')}`;
            }

            function fmtTime(value) {
                if (!value) return "";
                const raw = String(value).trim();
                if (/^\d{2}:\d{2}(?::\d{2})?$/.test(raw)) return raw.slice(0, 5);
                const localIso = raw.match(/T(\d{2}:\d{2})(?::\d{2}(?:\.\d+)?)?[+-]\d{2}:?\d{2}$/);
                if (localIso) return localIso[1];
                const d = new Date(raw);
                if (Number.isNaN(d.getTime())) return raw.slice(0, 5);
                try {
                    return new Intl.DateTimeFormat("en-GB", {
                        timeZone: "UTC",
                        hour: "2-digit",
                        minute: "2-digit",
                        hour12: false
                    }).format(d)
                } catch (_) {
                    return new Intl.DateTimeFormat("en-GB", {
                        timeZone: "UTC",
                        hour: "2-digit",
                        minute: "2-digit",
                        hour12: false
                    }).format(d)
                }
            }

            function statusColorClass(status) {
                const s = String(status || "").toLowerCase();
                if (s.includes("delay") || s.includes("incident") || s.includes("divert") || s.includes("estimated") || s.includes("board")) return "flap-warn";
                if (s.includes("cancel")) return "flap-bad";
                return "flap-ok";
            }

            const KNOWN_AIRLINE_LOGOS = Object.freeze({
                AS: "https://static.wixstatic.com/shapes/394052_6535b791dd404055903a12f5350d61c3.svg",
                AA: "https://static.wixstatic.com/shapes/394052_47809f4547c04f6eb7e098c5602ff57c.svg",
                PG: "https://static.wixstatic.com/shapes/394052_3627db92f99544d8bc42c98e684ce5d4.svg",
                BA: "https://static.wixstatic.com/shapes/394052_85c56f21c63c42d2b5fba0273ee3b0a6.svg",
                DL: "https://static.wixstatic.com/shapes/394052_4f692ba92b43482292d87d1c6b7df036.svg",
                AY: "https://static.wixstatic.com/shapes/394052_97cf9b3a9a884781b3186ededecd7b45.svg",
                F9: "https://static.wixstatic.com/shapes/394052_cca48f82a42043d79743561a784e92c8.svg",
                IB: "https://static.wixstatic.com/shapes/394052_3726a2f12dcd44ab8dea7085713902b9.svg",
                FI: "https://static.wixstatic.com/shapes/394052_e09b3c2f6dfd4ca3a87497e34f538c53.svg",
                B6: "https://static.wixstatic.com/shapes/394052_d0e052d862be40cba0231eae50b4b5dd.svg",
                KL: "https://static.wixstatic.com/shapes/394052_0c2eaf7331a147648b444fdb12329073.svg",
                LH: "https://static.wixstatic.com/shapes/394052_76a1dce4673a429d86b4d816faf88b6d.svg",
                N0: "https://static.wixstatic.com/shapes/394052_2c0b19b3399a4938a36e4dd7d8820c91.svg",
                Z0: "https://static.wixstatic.com/shapes/394052_2c0b19b3399a4938a36e4dd7d8820c91.svg",
                DY: "https://static.wixstatic.com/shapes/394052_05f76b5094374d11951f14a93fa1ea88.svg",
                D8: "https://static.wixstatic.com/shapes/394052_05f76b5094374d11951f14a93fa1ea88.svg",
                SK: "https://static.wixstatic.com/shapes/394052_bfbc7fc4f8b74360bf5398ac8d12a280.svg",
                LX: "https://static.wixstatic.com/shapes/394052_69b2702a5c434d03a9aa0182c430979e.svg",
                TG: "https://static.wixstatic.com/shapes/394052_c370132e76c64a29befdfd67496234fe.svg",
                UA: "https://static.wixstatic.com/shapes/394052_6002f849a3574cd4827d4ba1c3d339ef.svg"
            });

            function airlineCode(item) {
                const explicit = String(item?.airlineIata || "").trim().toUpperCase();
                if (explicit) return explicit;
                const flight = String(item?.flightIata || "").trim().toUpperCase();
                const match = flight.match(/^([A-Z0-9]{2})/);
                return match ? match[1] : "";
            }

            function airlineLogo(item) {
                const direct = safeUrl(item?.airlineLogoUrl);
                if (direct) return direct;
                return KNOWN_AIRLINE_LOGOS[airlineCode(item)] || "";
            }

            function createFlaps(str, exactLength = 0, statusClass = "") {
                const raw = String(str || "").trim().toUpperCase();
                const visible = exactLength ? raw.substring(0, exactLength) : raw;
                const safe = escapeHtml(visible || "—");
                return `<span class="message-flip ${statusClass}">${safe}</span>`;
            }

            function cacheChanged(key, value) {
                if (!key) return false;
                const next = String(value || "");
                const previous = fidsValueCache.get(key);
                fidsValueCache.set(key, next);
                return previous !== undefined && previous !== next;
            }

            function flightKey(item) {
                return String(item?.id || item?.flightIata || "FLIGHT") + "|" + String(item?.departure?.scheduled || item?.arrival?.scheduled || "");
            }

            function createTimeDisplay(item, arrivals, key) {
                const side = arrivals ? item?.arrival : item?.departure;
                const scheduled = side?.scheduledLocal || fmtTime(side?.scheduled) || "—";
                const latest = side?.actualLocal || side?.estimatedLocal || fmtTime(side?.actual || side?.estimated) || scheduled;
                const changed = cacheChanged(`${key}:time`, latest);
                const moved = scheduled && latest && scheduled !== latest;
                const arrival = item?.arrival;
                const arrivalTime = arrival?.actualLocal || arrival?.estimatedLocal || arrival?.scheduledLocal || fmtTime(arrival?.actual || arrival?.estimated || arrival?.scheduled) || "—";
                return `<div class="fids-time"><strong class="fids-time-main ${changed?"is-changing":""}">${escapeHtml(latest)}</strong>${moved?`<small>Sched ${escapeHtml(scheduled)}</small>`:""}${currentMode!=="airport"?`<small>Arr ${escapeHtml(arrivalTime)}</small>`:""}</div>`;
            }

            function createFlightDisplay(item, key) {
                const value = String(item?.flightIata || item?.flightIcao || "—").replace(/\s+/g, "").toUpperCase();
                const changed = cacheChanged(`${key}:flight`, value);
                return `<div class="fids-flight"><strong class="${changed?"is-changing":""}">${escapeHtml(value)}</strong></div>`;
            }

            function destinationLabel(side) {
                const code = String(side?.iata || side?.icao || "").trim().toUpperCase();
                const directory = airportDirectory.find(a => (code && a.iata === code) || (side?.icao && a.icao === side.icao));
                const city = String(side?.city || directory?.city || "").trim();
                const supplied = String(side?.airport || "").trim();
                const fullName = (supplied && supplied.toUpperCase() !== code ? supplied : String(directory?.title || "")).trim();
                let name = fullName.replace(/\s*\([A-Z0-9]{3,4}\)\s*$/i, "").replace(/\bInternational\b|\bAirport\b/gi, "").replace(/\s+/g, " ").trim();
                if (city && name.toLowerCase().startsWith(city.toLowerCase())) name = name.slice(city.length).replace(/^[\s/–—-]+/, "");
                const place = [city, name].filter(Boolean).join(" / ").toUpperCase();
                return {
                    place: place || code || "—",
                    code: place ? code : "",
                    title: [city, fullName, code].filter(Boolean).join(" · ")
                };
            }

            function createDestinationDisplay(side) {
                const label = destinationLabel(side);
                return `<div class="fids-destination" title="${escapeHtml(label.title)}"><strong>${escapeHtml(label.place)}${label.code?` <span>(${escapeHtml(label.code)})</span>`:""}</strong></div>`;
            }

            function createStatusDisplay(status, key) {
                const value = String(status || "Unknown").trim().replace(/[_-]+/g, " ").toUpperCase();
                const cls = statusColorClass(value);
                const changed = cacheChanged(`${key}:status`, value);
                return `<span class="fids-status ${cls} ${changed?"is-changing":""}">${escapeHtml(value)}</span>`;
            }

            function createGateDisplay(gate, key) {
                const value = String(gate || "—").trim().toUpperCase();
                const changed = cacheChanged(`${key}:gate`, value);
                return `<span class="fids-gate ${changed?"is-changing":""}">${escapeHtml(value)}</span>`;
            }

            function createTerminalDisplay(terminal, key) {
                const raw = String(terminal ?? "").trim().toUpperCase();
                const short = raw.replace(/^TERMINAL\s*/i, "");
                const value = /^[0-9]+[A-Z]?$/.test(short) || /^[A-SU-Z]$/.test(short) ? `T${short}` : (short || "—");
                const changed = cacheChanged(`${key}:terminal`, value);
                return `<span class="fids-terminal ${changed?"is-changing":""}">${escapeHtml(value)}</span>`;
            }

            function createLogoFlaps(item) {
                const airlineName = String(item?.airlineName || airlineCode(item) || "Airline");
                const src = airlineLogo(item);
                // These existing Wix assets contain white marks and need a dark display tile.
                const darkLogo = src === KNOWN_AIRLINE_LOGOS[airlineCode(item)] && ["AS", "DL", "F9", "B6", "LH", "DY", "D8", "SK", "LX", "UA"].includes(airlineCode(item));
                const fallback = (airlineCode(item) || airlineName.replace(/[^A-Za-z0-9]/g, "").slice(0, 2).toUpperCase() || "--");
                return `<div class="fids-carrier" title="${escapeHtml(airlineName)}"><span class="fids-tail ${src?"":"fallback"} ${darkLogo?"logo-dark":""}"><span class="fids-logo-fallback" ${src?"hidden":""}>${escapeHtml(fallback)}</span>${src?`<img src="${escapeHtml(src)}" alt="${escapeHtml(airlineName)}" decoding="async">`:""}</span><span class="fids-carrier-name">${escapeHtml(airlineName)}</span></div>`;
            }

            function describeQuery(v) {
                if (v.mode === "flight") return `${v.flightNumber||"FLIGHT"} · ${v.date||""}`;
                if (v.mode === "route") return `${v.from||"ANY"} → ${v.to||"ANY"} · ${v.date||""}`;
                return `${v.airport||"AIRPORT"} · ${(v.boardType||"departures").toUpperCase()}`;
            }

            function setBoardMessage(title, note = "", statusClass = "", radar = false) {
                 if(el("fidsFilterFeedback"))el("fidsFilterFeedback").hidden=true;
                const rows = el("rows");
                if (!rows) return;
                rows.innerHTML = `<div class="board-message ${statusClass==="flap-bad"?"error":""}">
      ${radar?`<div class="search-radar" aria-hidden="true"></div>`:""}
      <strong class="board-message-title ${statusClass}">${escapeHtml(title)}</strong>
      ${note?`<div class="board-message-note">${escapeHtml(note)}</div>`:""}
    </div>`;
            }

            function renderIdleBoard() {
                setBoardMessage("FLIGHT INFORMATION", "Select an airport to load the current board.", "flap-ok");
                if (el("boardStatusEcho")) el("boardStatusEcho").textContent = "";
            }

            // Global toggle flag for historical records visibility
let showHistoricalFlights = false;

function fidsRowState(item, statusText, arrivals) {
  const status = [item.status,statusText].filter(Boolean).join(" ").toUpperCase().replace(/[_-]/g," ");
  if (/CANCEL|DIVERT|INSTÄLL|OMDIRIGER/.test(status)) return "disrupted";
  if (/\b(?:DEPARTED|LANDED|ARRIVED)\b|AVGÅTT|LANDAT/.test(status)||(!arrivals&&/\b(?:ACTIVE|EN ROUTE)\b/.test(status))) return "completed";
  if (/FINAL CALL|GATE CLOS(?:ING|ED)|SISTA UTROP|GATE STÄNG/.test(status)) return "critical";
  if (/BOARDING|GO TO GATE|GÅ TILL GATE|OMBORDSTIGNING/.test(status)) return "urgent";
  if (/DELAY|FÖRSEN/.test(status)) return "delayed";
  return "";
}
function fidsTimeMarkup(side, zone, statusText) {
  const scheduled=airportFids.boardClock(side,"scheduled",zone), estimated=airportFids.boardClock(side,"estimated",zone);
  const s=airportFids.sideEpoch(side,"scheduled",zone), e=airportFids.sideEpoch(side,"estimated",zone);
  const timeKnown=/^\d{2}:\d{2}$/.test(scheduled)&&/^\d{2}:\d{2}$/.test(estimated);
  const delayed=timeKnown&&scheduled!==estimated&&((Number.isFinite(s)&&Number.isFinite(e)&&e>s)||(/DELAY|FÖRSEN/i.test(statusText)&&(!Number.isFinite(s)||!Number.isFinite(e))))&&!/CANCEL|DIVERT|INSTÄLL|OMDIRIGER/i.test(statusText);
  return delayed?'<del class="fids-scheduled">'+escapeHtml(scheduled)+'</del><strong class="fids-time-main fids-estimated">'+escapeHtml(estimated)+'</strong>':'<strong class="fids-time-main">'+escapeHtml(scheduled)+'</strong>';
}
function fidsGateCard(item, details) {
  const {arrivals,destination,side,zone,activeAirline,activeFlightNo,carrierName,logoOptions,activeFacilityText,codeshares,statusText,state}=details;
  const direction=arrivals?"ARRIVAL":"DEPARTURE", facility=arrivals?"Baggage belt":"Gate";
  const place=airportFids.placeLabel(destination,airportDirectory);
  const code=String(destination?.iata||destination?.iataCode||"").toUpperCase();
  const city=place.replace(/\s+\/\s+[A-Z0-9]{3}$/i,"");
  const titleCity=city===code?city:city.toLocaleLowerCase(boardLanguage).replace(/(^|[\s\-/])(\p{L})/gu,(_,prefix,letter)=>prefix+letter.toLocaleUpperCase(boardLanguage));
  const knownFacility=activeFacilityText&&activeFacilityText!=="—"&&activeFacilityText!=="-";
  const facilityCopy=knownFacility?facility+" "+activeFacilityText:"";
  const scheduled=airportFids.boardClock(side,"scheduled",zone);
  const providerRemark=textValue(item.fidsRemarks?.[boardLanguage]||item.fidsRemarks?.en||item.fidsRemarks?.sv).trim();
  let info=providerRemark||"";
  if(!info){
    if(state==="urgent"&&/boarding/i.test(statusText)) info="Flight is currently boarding"+(knownFacility&&!arrivals?" at "+facilityCopy:"")+".";
    else if(state==="completed")info=arrivals?"The flight has arrived.":"The flight has departed.";
    else if(state==="critical"||state==="disrupted"||state==="delayed"||state==="urgent") info=statusText+(knownFacility?" · "+facilityCopy:"")+".";
    else info=(/^\d{2}:\d{2}$/.test(scheduled)?"Scheduled "+direction.toLowerCase()+" at "+scheduled:"Flight information")+(knownFacility?" · "+facilityCopy:"")+".";
  }
  const brand=validHex(logoOptions.color)||({SK:"#2B328C",DY:"#D81939",D8:"#D81939"})[activeAirline]||"#0F1E36";
  const alliance=String(item.operatingAirlineAlliance||item.airlineAlliance||"").trim();
  const statusTone=state==="critical"||state==="disrupted"?"red":state==="delayed"||/GO TO GATE|GÅ TILL GATE/i.test(statusText)?"amber":/BOARDING|ON TIME/i.test(statusText)?"green":"neutral";
  return '<article class="fids-gids" style="--gids-brand:'+escapeHtml(brand)+'"><header class="fids-gids-brand">'+airportFids.carrier(logoOptions)+(alliance?'<span class="fids-gids-alliance">'+escapeHtml(alliance)+'</span>':'')+'</header><div class="fids-gids-body"><div><span class="fids-gids-label">'+(arrivals?"ORIGIN":"DESTINATION")+'</span><div class="fids-gids-title">'+escapeHtml(titleCity)+'</div><div class="fids-gids-sub">'+escapeHtml(code)+'</div></div><div class="fids-gids-right"><span class="fids-gids-label">'+direction+'</span><div class="fids-gids-title fids-gids-time">'+fidsTimeMarkup(side,zone,statusText)+'</div><div class="fids-gids-sub">'+escapeHtml(activeFlightNo||"—")+'</div></div><div class="fids-gids-carrier">'+escapeHtml(carrierName)+(knownFacility?'<div>'+escapeHtml(facilityCopy)+'</div>':'')+(codeshares.length?'<p class="fids-gids-codeshares">Codeshare: '+escapeHtml(codeshares.join(" · "))+'</p>':'')+'</div><div class="fids-gids-status fids-gids-right '+statusTone+'">'+escapeHtml(statusText)+'</div><footer class="fids-gids-info"><span class="fids-gids-label">INFORMATION</span><div>'+escapeHtml(info)+'</div></footer></div></article>';
}
function fidsFilterRows() {
  const term=fidsSearchKey(el("fidsInstantFilter")?.value);
  const rows=el("rows");
  let visible=0, total=0;
  for(const row of rows.querySelectorAll("[data-fids-filter]")){
    total++;
    const match=!term||term.split(" ").every(word=>row.dataset.fidsFilter.includes(word));
    row.hidden=!match;
    if(match)visible++;
    const drawer=row.nextElementSibling;
    if(drawer?.classList.contains("fids-drawer"))drawer.hidden=!match||row.getAttribute("aria-expanded")!=="true";
  }
  const note=el("fidsFilterFeedback");
  if(note){note.hidden=!term||!total;note.textContent=visible?visible+" matching flights":"No flights match the filter.";}
}
function fidsToggleRow(row) {
  const key=row.dataset.flightKey;
  const wasOpen=row.getAttribute("aria-expanded")==="true";
  fidsOpenKey=wasOpen?"":key;
  if(!wasOpen&&!row.nextElementSibling?.firstElementChild?.firstElementChild){refreshVisibleFidsRows();return;}
  for(const item of el("rows").querySelectorAll("[data-fids-filter]")){
    const expanded=!wasOpen&&item===row;
    item.setAttribute("aria-expanded",String(expanded));
    const drawer=item.nextElementSibling;
    if(drawer?.classList.contains("fids-drawer")) drawer.hidden=!expanded||item.hidden;
  }
}
function render(items, meta) {
  lastFlightItems = Array.isArray(items) ? items : [];
  lastFlightMeta = meta && typeof meta === "object" ? meta : {};
  const swedavia = meta?.provider === "swedavia";
  if (currentMode === "airport" && meta?.airport) displayedAirport = meta.airport;
  const screen = true;
  updateBoardType();
  const zone = meta?.timezone || airportTimezone || "UTC";
  renderedBoardDay = airportFids.localDate(zone);
  items=airportFids.groupFlights(lastFlightItems, currentMode === "airport" && el("boardType").value === "arrivals", zone);
  if (swedavia) {
    airportTimezone = zone;
    if (el("screenDate") && meta.date) el("screenDate").textContent = meta.date;
  }
  const updatedAt = Date.parse(swedavia ? meta.providerUpdatedAt : meta?.searchedAt);
  const updated = Number.isFinite(updatedAt)
    ? new Intl.DateTimeFormat(globalThis.skandiMarket?.locale||"en-GB", { timeZone: zone, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(updatedAt)
    : "";
  const boardMeta = [meta?.message, swedavia && updated ? `Feed updated ${updated}` : ""].filter(Boolean).join(" · ");
  const rows = el("rows");
  const scope=String(displayedAirport)+"|"+el("boardType").value+"|"+renderedBoardDay;
  if(fidsOpenScope!==scope){fidsOpenKey="";fidsOpenScope=scope;}
  const focused=rows.querySelector(":focus")?.closest("[data-fids-filter]")?.dataset.flightKey;
  setBoardBusy(false);
  el("hardwareCasing")?.classList.remove("is-searching");
  el("rows")?.closest(".board-screen")?.setAttribute("aria-busy", "false");

  

  if (!items || !items.length) {
    setBoardMessage("NO FLIGHTS FOUND", currentMode === "airport" ? "No flights were returned for this airport board." : currentMode === "flight" ? "No matching flight was returned for this date." : "No flights were returned for this route and date.", "flap-warn");
    el("boardMeta").textContent = boardMeta || "No flights matched the selected airport board.";
    setStatusLabels(meta?.partial ? "Partial update" : "Updated", "0 Flights");
    setNotice(meta?.note || "", false);
    return;
  }

  const arrivals = currentMode === "airport" && el("boardType").value === "arrivals";
  const labels = currentMode==="airport" ? airportFids.labels(boardLanguage, arrivals) : {...airportFids.labels(boardLanguage,false),time:"Departure / Arrival",place:"Route"};
  const nowTime = new Date();

  const sorted = [...items].sort((a,b)=>airportFids.compareBoard(a,b,arrivals,zone));
  const previousFlights = sorted.filter(item=>airportFids.isEarlier(item,arrivals,zone,nowTime.getTime()));
  const upcomingFlights = sorted.filter(item=>!airportFids.isEarlier(item,arrivals,zone,nowTime.getTime()));

  // 3. Row template compilation mapping closure
  const mapRowHtml = (item, rowIndex) => {
    const key = flightKey(item);
    const side = arrivals ? item.arrival : item.departure;
    const destination = arrivals ? item.departure : item.arrival;
    
    const hasCodeshare = Boolean(item.operatingFlightIata || item.operatingAirlineIata);
    const displayOperating = hasCodeshare && (screen || codeshareTick);
    
    const activeAirline = (displayOperating && item.operatingAirlineIata) || item.airlineIata;
    const activeFlightNo = (displayOperating && item.operatingFlightIata) || item.flightIata || item.flightIcao;
    
    const rules = lastFlightMeta.boardingRules || {};
    const separateOperatingCarrier = displayOperating && activeAirline !== item.airlineIata;
    const carrierName = rules[activeAirline]?.name || (separateOperatingCarrier ? item.operatingAirlineName : item.airlineName) || activeAirline || "Airline";
    const canonicalLogo = safeUrl(separateOperatingCarrier ? item.operatingAirlineLogoUrl : item.airlineLogoUrl);
    const apiLogo = safeUrl(separateOperatingCarrier ? item.operatingAirlineBrandfetchLogoUrl : item.airlineBrandfetchLogoUrl);

    const cleanDestinationLabel = escapeHtml(airportFids.placeLabel(destination, airportDirectory));

    // Fallback parser logic path to prevent —:— display errors on live telemetry streams
    // The scheduled and estimated values are rendered together by fidsTimeMarkup.

    // 4. Custom Reference Boarding Status evaluation
    let statusText = "ON TIME";
    let statusClass = "flap-ok";
    const statusStr = String(item.status || "").toLowerCase();

    const flightTime = new Date(side?.scheduled || side?.estimated);
    const isPastFlight = flightTime && (nowTime - flightTime) > (15 * 60 * 1000);

    if (swedavia) {
      const official = airportFids.officialStatus(item, arrivals, boardLanguage);
      statusText = official.message;
      statusClass = official.tone;
    } else {
      // A passed scheduled time is not evidence of departure or arrival.
      const actual=side?.actual ? airportFids.boardClock(side,"actual",zone) : (side?.actualLocal || "");
      const completed=arrivals?["landed","arrived"].includes(statusStr):["departed","active","en-route","landed","arrived"].includes(statusStr);
      if(["cancelled","canceled","diverted"].includes(statusStr)){
        statusText=statusStr==="diverted"?"DIVERTED":"CANCELLED";statusClass="flap-bad";
      }else if(completed||actual){
        statusText=(arrivals?"ARRIVED":"DEPARTED")+(actual?" "+actual:"");statusClass="flap-ok";
      }else if(Number(side?.delay)>0 || (side?.estimated && side?.scheduled && airportFids.sideEpoch(side,"estimated",zone)>airportFids.sideEpoch(side,"scheduled",zone))){
        statusText="DELAYED"+(side?.estimated||side?.estimatedLocal?" "+airportFids.boardClock(side,"estimated",zone):"");statusClass="flap-warn";
      }else if(["boarding","final call","final_call","gate closed","gate_closed"].includes(statusStr)){
        statusText=statusStr.replace(/_/g," ").toUpperCase();statusClass="flap-warn";
      }else{
        statusText=statusStr&&statusStr!=="unknown"?statusStr.replace(/[_-]/g," ").toUpperCase():"STATUS UNAVAILABLE";
        statusClass="flap-ok";
      }
    }

    const gateValue = side?.gate || "—";
    const baggageBelt = item.arrival?.baggage || "—";
    const activeFacilityText = arrivals ? baggageBelt : gateValue;
    const compactMobileLabel = arrivals ? "Belt" : "Gate";
    const reportedShares = Array.isArray(item.codeshareFlightIatas) ? item.codeshareFlightIatas : [];
    const codeshares = [...new Set([...reportedShares, item.flightIata].filter(code => code && code !== activeFlightNo))];
    const codeshareLabel = codeshares.length ? codeshares.join(", ") : "No codeshare";
    const displayCodeshare = codeshares.length ? codeshares[codeshareIndex % codeshares.length] : "—";
    const logoOptions = {banner:true,
        code: activeAirline, name: carrierName, fidsLogo: safeUrl(separateOperatingCarrier ? item.operatingAirlineFidsLogoUrl : item.airlineFidsLogoUrl), apiLogo, logo: canonicalLogo, logoLight:safeUrl(separateOperatingCarrier?item.operatingAirlineLogoLightUrl:item.airlineLogoLightUrl), logoDark:safeUrl(separateOperatingCarrier?item.operatingAirlineLogoDarkUrl:item.airlineLogoDarkUrl), fallbackLogo: KNOWN_AIRLINE_LOGOS[activeAirline],
        color: separateOperatingCarrier ? item.operatingAirlineColor : item.airlineColor
      };
    const state=fidsRowState(item,statusText,arrivals);
    const cells = {
      airline: airportFids.carrier(logoOptions),
      flight: `<div class="fids-flight"><strong class="is-changing">${escapeHtml(activeFlightNo)}</strong></div>`,
      time: currentMode==="airport"?`<div class="fids-time">${fidsTimeMarkup(side,zone,statusText)}</div>`:createTimeDisplay(item,arrivals,key),
      place: `<div class="fids-destination"><strong>${currentMode==="airport"?cleanDestinationLabel:escapeHtml(airportFids.placeLabel(item.departure,airportDirectory)+" → ")+(cleanDestinationLabel||"—")}</strong></div>`,
      terminal: `<span class="fids-terminal">${escapeHtml(side?.terminal || "—")}</span>`,
      facility: `<span class="fids-gate is-changing">${escapeHtml(activeFacilityText)}</span>`,
      remarks: `<span class="fids-status ${statusClass} is-changing">${escapeHtml(statusText)}</span>`,
      codeshare: `<span class="fids-codeshare" aria-label="${escapeHtml(codeshareLabel)}"${codeshares.length > 1 ? ` data-fids-codeshares="${escapeHtml(codeshares.join("|"))}"` : ""}>${escapeHtml(displayCodeshare)}</span>`
    };
    const columnLabels = labels || { airline:"Airline", flight:"Flight", time:"Time", place:arrivals?"From":"To", terminal:"Terminal", facility:compactMobileLabel, remarks:"Remarks" };
    const columns = screen ? airportFids.columns : STANDARD_FLIGHT_COLUMNS;
    const content = columns.map(column =>
      `<div class="fids-cell cell-${column === "facility" ? "gate" : column}" data-fids-column="${column}" data-label="${escapeHtml(columnLabels[column])}" role="cell">${cells[column]}</div>`
    ).join("");
    const drawerId="fids-gids-"+rowIndex;
    const expanded=fidsOpenKey===key;
    const searchText=fidsSearchKey([activeFlightNo,item.flightIata,activeAirline,carrierName,item.airlineName,item.operatingAirlineName,airportFids.placeLabel(destination,airportDirectory),destination?.city,destination?.airport,destination?.iata,...codeshares].filter(Boolean).join(" "));
    const gateCard=expanded?fidsGateCard(item,{arrivals,destination,side,zone,activeAirline,activeFlightNo,carrierName,logoOptions,activeFacilityText,codeshares,statusText,state}):"";
    return '<div class="fids-row fids-layout fids-state-'+(state||"normal")+'" role="row" tabindex="0" aria-expanded="'+expanded+'" aria-controls="'+drawerId+'" style="--row:'+rowIndex+'" data-flight-key="'+escapeHtml(key)+'" data-fids-filter="'+escapeHtml(searchText)+'">'+content+'</div><div class="fids-drawer" role="row" id="'+drawerId+'" '+(expanded?"":"hidden")+'><div role="cell" aria-colspan="'+columns.length+'">'+gateCard+'</div></div>';
  };

  // 5. Assemble layout arrays with interactive history toggle row button
  let finalHtmlOutput = "";
  
  if (previousFlights.length > 0) {
    finalHtmlOutput += `
      <div class="fids-history-toggle-row">
        <button type="button" class="fids-history-btn" id="toggleHistoryBtn">
          ${showHistoricalFlights ? "↑ Hide previous flights" : "↓ See previous flights"}
        </button>
      </div>
    `;
    
    if (showHistoricalFlights || fidsFilterActive) {
      finalHtmlOutput += previousFlights.map((item, idx) => mapRowHtml(item, idx)).join("");
    }
  }

  finalHtmlOutput += upcomingFlights.map((item, idx) => mapRowHtml(item, previousFlights.length + idx)).join("");
  if(!upcomingFlights.length&&!showHistoricalFlights&&!fidsFilterActive) finalHtmlOutput += `<div class="board-message"><span class="board-message-title">NO UPCOMING FLIGHTS</span><span class="board-message-note">Earlier flights are available above.</span></div>`;
  rows.innerHTML = finalHtmlOutput;
  fidsFilterRows();
  if(focused){const row=[...rows.querySelectorAll("[data-fids-filter]")].find(node=>node.dataset.flightKey===focused&&!node.hidden);row?.focus({preventScroll:true});}

  // 6. Bind event listener for the historical disclosure row toggle element
  const toggleBtn = el("toggleHistoryBtn");
  if (toggleBtn) {
    toggleBtn.hidden=fidsFilterActive;
    toggleBtn.addEventListener("click", () => {
      showHistoricalFlights = !showHistoricalFlights;
      const scrollBox = rows.closest(".board-scroll");
      const currentScroll = scrollBox ? scrollBox.scrollTop : 0;
      
      render(lastFlightItems, lastFlightMeta);
      
      if (scrollBox && showHistoricalFlights) {
        scrollBox.scrollTop = currentScroll;
      }
    });
  }

  airportFids.bindCarrierImages(rows);
  
  el("boardMeta").textContent = boardMeta || "Times shown in airport local time.";
  setStatusLabels(updated ? `Updated ${updated}` : "Updated", `${sorted.length} ${sorted.length === 1 ? "Flight" : "Flights"}`);
  if (el("boardStatusEcho")) el("boardStatusEcho").textContent = meta?.partial ? "PARTIAL" : "UPDATED";
  setNotice(meta?.note || "", false);
}


            function setContextState(state, iata = "") {
                el("contextWelcome")?.classList.toggle("hidden", state !== "welcome");
                el("contextLoading")?.classList.toggle("hidden", state !== "loading");
                el("contextContent")?.classList.toggle("hidden", state !== "content");
                if (el("loadingAirportCode")) el("loadingAirportCode").textContent = iata || "---";
            }

            function contextKey(iata, searchValues = {}) {
                const code = cleanIata(iata);
                const date = searchValues.date || currentBoardDate();
                const boardType = searchValues.boardType || el("boardType")?.value || "departures";
                return `${code}|${date}|${boardType}`;
            }

            function requestAirportContext(iata, searchValues = {}) {
                const code = cleanIata(iata);
                if (!code) return;
                const key = contextKey(code, searchValues);
                const cached = airportContextCache.get(key);
                if (cached && Date.now() - cached._cachedAt < 120000) {
                    clearContextTimeout();
                    contextRequestSerial++;
                    pendingContext = null;
                    renderAirportContext(cached);
                    return;
                }
                const serial = ++contextRequestSerial;
                pendingContext = {
                    serial,
                    key,
                    iata: code
                };
                setContextState("loading", code);
                armContextTimeout(code, serial, key);
                document.body.classList.add("has-airport-selection");
                post("FLIGHT_STATUS_AIRPORT_CONTEXT_REQUEST", {
                    iata: code,
                    date: searchValues.date || currentBoardDate(),
                    boardType: searchValues.boardType || el("boardType")?.value || "departures",
                    language: "EN",
                    requestSerial: serial,
                    contextKey: key
                });
            }

            function mediaUrlFromAirport(airport) {
                const direct = safeUrl(airport?.heroImageUrl || airport?.image_url || airport?.imageUrl);
                if (direct) return direct;
                const media = normalizeList(airport?.media_assets || airport?.mediaAssets);
                const primary = media.find(x => x && typeof x === "object" && (x.isHero || x.isPrimary || x.role === "PRIMARY")) || media[0];
                return safeUrl(primary?.url);
            }

            function normalizeAirportContext(payload) {
                const source = payload && typeof payload === "object" ? payload : {};
                const airport = source.airport && typeof source.airport === "object" ? source.airport : source;
                const commerce = source.commerce && typeof source.commerce === "object" ? source.commerce : {};
                const quickFacts = normalizeList(airport.quickFacts || airport.quickFactsJson);
                const terminals = normalizeList(airport.terminals || airport.terminalsJson);
                const transport = normalizeList(airport.transport || airport.transportJson);
                const foodDrinks = normalizeList(airport.foodDrinks || airport.foodDrinksJson);
                const destinationAds = normalizeList(airport.destinationAds || airport.destinationAdsJson);
                const lostFound = normalizeList(airport.lostFound || airport.lostFoundJson);
                const loungesObj = objectFrom(airport.lounges);
                const lounges = Array.isArray(loungesObj.lounges) ? loungesObj.lounges : normalizeList(airport.lounges);
                const airportHotel = objectFrom(airport.airportHotel || airport.airportHotels);
                return {
                    airport: {
                        ...airport,
                        iata: cleanIata(airport.iata || airport.iata_code || airport.code),
                        title: textValue(airport.title || airport.airport_name || airport.name),
                        city: textValue(airport.city || airport.locationCity),
                        country: textValue(airport.country || airport.countryName),
                        summary: textValue(airport.summary || airport.information || airport.body),
                        timezone: textValue(airport.timezone, "UTC"),
                        website: safeUrl(airport.website),
                        contactUrl: safeUrl(airport.contactUrl),
                        heroImageUrl: mediaUrlFromAirport(airport),
                        logoUrl: safeUrl(airport.logoUrl || airport.logoIconUrl || airport.airport_logo),
                        primaryColor: validHex(airport.primaryColor),
                        accentColor: validHex(airport.accentColor),
                        distanceToCityCenterKm: airport.distanceToCityCenterKm,
                        lastReviewed: airport.lastReviewed,
                        quickFacts,
                        terminals,
                        transport,
                        lounges,
                        foodDrinks,
                        airportHotel,
                        destinationAds,
                        lostFound
                    },
                    commerce: {
                        transferOffers: normalizeList(commerce.transferOffers || commerce.transfers),
                        hotels: normalizeList(commerce.hotels),
                        destinations: normalizeList(commerce.destinations),
                        tours: normalizeList(commerce.tours || commerce.activities)
                    }
                };
            }

            function listItem(title, detail = "") {
                return `<div class="context-list-item"><strong>${escapeHtml(title||"")}</strong>${detail?`<span>${escapeHtml(detail)}</span>`:""}</div>`;
            }

            function renderSimpleList(hostId, items, titleKeys, detailKeys, emptyText) {
                const host = el(hostId);
                if (!host) return 0;
                const rows = (items || []).slice(0, 5).map(item => {
                    if (typeof item === "string") return listItem(item);
                    const title = titleKeys.map(k => item?.[k]).find(Boolean) || "";
                    const detail = detailKeys.map(k => item?.[k]).find(Boolean) || "";
                    return title ? listItem(title, detail) : "";
                }).filter(Boolean);
                host.innerHTML = rows.length ? rows.join("") : `<p class="context-empty">${escapeHtml(emptyText)}</p>`;
                return rows.length;
            }

            function renderTransfer(offers, airport) {
                const module = el("moduleTransfer"),
                    host = el("transferContent");
                if (!module || !host) return;
                const offer = (offers || [])[0];
                if (!offer) {
                    module.classList.add("hidden");
                    host.innerHTML = "";
                    return;
                }
                module.classList.remove("hidden");
                const title = textValue(offer.title || offer.name, "SKANDI Transfer");
                const detail = textValue(offer.summary || offer.description || offer.destination || offer.meetingPoint || "Continue from arrivals with a SKANDI transfer option linked to this airport.");
                const amount = Number(offer.price ?? offer.publicPrice);
                const currency = textValue(offer.currency);
                const price = Number.isFinite(amount) && amount > 0 ? `<div class="transfer-price">${escapeHtml(currency)} ${escapeHtml(amount.toFixed(0))}<small> from</small></div>` : "";
                el("transferTitle").textContent = title;
                host.innerHTML = `${price}<p>${escapeHtml(detail)}</p><button class="transfer-cta" type="button" id="transferCta">View SKANDI Transfer →</button>`;
                el("transferCta")?.addEventListener("click", () => contextPathAction("TRANSFER", offer));
            }

            function contextCard(item, kind) {
                const image = safeUrl(item?.imageUrl || item?.heroImageUrl || item?.image || item?.media?.[0]?.url);
                const title = textValue(item?.title || item?.name, kind);
                const summary = textValue(item?.summary || item?.description || item?.subtitle || "");
                return `<article class="commerce-card ${image?"has-media":"no-media"}">
      ${image?`<div class="commerce-card-media" style="background-image:url('${escapeHtml(image)}')"></div>`:""}
      <div class="commerce-card-copy"><small>${escapeHtml(kind)}</small><h3>${escapeHtml(title)}</h3>${summary?`<p>${escapeHtml(summary)}</p>`:""}<button type="button" data-commerce-kind="${escapeHtml(kind)}" data-commerce-id="${escapeHtml(item?.id||item?.publicId||item?.slug||title)}">Explore →</button></div>
    </article>`;
            }

            function destinationCard(item, kind) {
                const title = textValue(item?.title || item?.name, kind);
                const summary = textValue(item?.summary || item?.description || item?.subtitle || "");
                return `<article class="destination-card"><small>${escapeHtml(kind)}</small><h3>${escapeHtml(title)}</h3>${summary?`<p>${escapeHtml(summary)}</p>`:""}<button type="button" data-destination-kind="${escapeHtml(kind)}" data-destination-id="${escapeHtml(item?.id||item?.publicId||item?.slug||title)}">Discover →</button></article>`;
            }

            function renderAirportContext(payload) {
                const context = normalizeAirportContext(payload);
                const airport = context.airport;
                if (!airport.iata) return;
                activeAirportContext = context;
                const key = payload?.contextKey || contextKey(airport.iata, payload?.meta || {});
                airportContextCache.set(key, {
                    ...payload,
                    _cachedAt: Date.now()
                });
                if (airportContextCache.size > 30) airportContextCache.delete(airportContextCache.keys().next().value);
                airportTimezone = airport.timezone || "UTC";
                selectedAirportIata = airport.iata;
                el("airport").dataset.selectedIata = airport.iata;
                setContextState("content", airport.iata);
                document.body.classList.add("has-airport-context");

                if (el("airport") && el("airport").value !== airport.iata) el("airport").value = airport.iata;
                if (el("screenAirport")) el("screenAirport").textContent = airport.iata;
                if (el("contextAirportCode")) el("contextAirportCode").textContent = airport.iata;
                if (el("destinationAirportCode")) el("destinationAirportCode").textContent = airport.iata;
                if (el("contextAirportEyebrow")) el("contextAirportEyebrow").textContent = [airport.city, airport.country].filter(Boolean).join(" · ") || "Airport guide";
                if (el("contextAirportTitle")) el("contextAirportTitle").textContent = airport.title || airport.iata;
                if (el("contextAirportSummary")) el("contextAirportSummary").textContent = airport.summary || `Passenger guide for ${airport.iata}.`;
                if (el("destinationEditTitle")) el("destinationEditTitle").textContent = airport.city ? `Continue into ${airport.city}.` : `Continue beyond ${airport.iata}.`;
                if (el("practicalHeading")) el("practicalHeading").textContent = `Useful at ${airport.iata}.`;

                const profile = el("airportProfile");
                if (profile) {
                    if (airport.primaryColor) profile.style.setProperty("--airport-primary", airport.primaryColor);
                    if (airport.accentColor) profile.style.setProperty("--airport-accent", airport.accentColor);
                }
                const media = el("airportProfileMedia");
                if (media) media.style.backgroundImage = airport.heroImageUrl ? `url('${airport.heroImageUrl}')` : "";

                const actions = [];
                if (airport.website) actions.push(`<a class="context-action primary" href="${escapeHtml(airport.website)}" target="_blank" rel="noopener noreferrer">Official airport site ↗</a>`);
                if (airport.contactUrl) actions.push(`<a class="context-action" href="${escapeHtml(airport.contactUrl)}" target="_blank" rel="noopener noreferrer">Airport contact ↗</a>`);
                el("contextAirportActions").innerHTML = actions.join("");

                const facts = [];
                facts.push(["IATA", airport.iata]);
                if (airport.city) facts.push(["City", airport.city]);
                if (airport.country) facts.push(["Country", airport.country]);
                if (airport.distanceToCityCenterKm != null && airport.distanceToCityCenterKm !== "") facts.push(["City center", `${airport.distanceToCityCenterKm} km`]);
                airport.quickFacts.forEach(item => {
                    const obj = typeof item === "object" ? item : {
                        label: "",
                        value: item
                    };
                    if (obj.label && obj.value) facts.push([obj.label, obj.value]);
                });
                el("contextQuickFacts").innerHTML = facts.slice(0, 6).map(([label, value]) => `<div class="profile-fact"><small>${escapeHtml(label)}</small><strong>${escapeHtml(value)}</strong></div>`).join("");

                const terminalCount = renderSimpleList("terminalContent", airport.terminals, ["terminal", "name", "title"], ["notes", "description"], "");
                const transportCount = renderSimpleList("transportContent", airport.transport, ["mode", "name", "title"], ["notes", "description"], "");
                const diningCount = renderSimpleList("diningContent", airport.foodDrinks, ["name", "title", "venue"], ["location", "notes", "description"], "");
                const loungeCount = renderSimpleList("loungeContent", airport.lounges, ["name", "title"], ["location", "access", "description"], "");
                el("moduleTerminals")?.classList.toggle("hidden", !terminalCount);
                el("moduleTransport")?.classList.toggle("hidden", !transportCount);
                el("moduleDining")?.classList.toggle("hidden", !diningCount);
                el("moduleLounges")?.classList.toggle("hidden", !loungeCount);

                const hotel = airport.airportHotel;
                const hotelHost = el("airportHotelContent");
                if (hotelHost) {
                    if (Object.keys(hotel).length) {
                        const amenities = normalizeList(hotel.amenities).slice(0, 3).map(String).join(" · ");
                        hotelHost.innerHTML = listItem(hotel.hotel || hotel.name || "Airport hotel", [hotel.location, amenities].filter(Boolean).join(" · "));
                    } else hotelHost.innerHTML = "";
                    el("moduleAirportHotel")?.classList.toggle("hidden", !Object.keys(hotel).length);
                }

                renderTransfer(context.commerce.transferOffers, airport);

                const commerceItems = [
                    ...context.commerce.hotels.map(x => ({
                        item: x,
                        kind: "Hotel"
                    })),
                    ...context.commerce.tours.map(x => ({
                        item: x,
                        kind: "Experience"
                    }))
                ].slice(0, 6);
                const commerce = el("airportCommerce"),
                    grid = el("commerceGrid");
                if (commerce && grid) {
                    commerce.classList.toggle("hidden", !commerceItems.length);
                    grid.innerHTML = commerceItems.map(x => contextCard(x.item, x.kind)).join("");
                    grid.querySelectorAll("[data-commerce-kind]").forEach(button => button.addEventListener("click", () => {
                        const all = commerceItems.map(x => x.item);
                        const item = all.find(x => String(x?.id || x?.publicId || x?.slug || x?.title || x?.name) === button.dataset.commerceId) || null;
                        contextPathAction(button.dataset.commerceKind.toUpperCase(), item);
                    }));
                }

                const destinationItems = [
                    ...airport.destinationAds.map(x => ({
                        item: x,
                        kind: "Destination"
                    })),
                    ...context.commerce.destinations.map(x => ({
                        item: x,
                        kind: "Destination"
                    }))
                ].slice(0, 6);
                const destSection = el("airportDestinationEdit"),
                    destGrid = el("destinationEditGrid");
                if (destSection && destGrid) {
                    destSection.classList.toggle("hidden", !destinationItems.length);
                    destGrid.innerHTML = destinationItems.map(x => destinationCard(x.item, x.kind)).join("");
                    destGrid.querySelectorAll("[data-destination-kind]").forEach(button => button.addEventListener("click", () => {
                        const all = destinationItems.map(x => x.item);
                        const item = all.find(x => String(x?.id || x?.publicId || x?.slug || x?.title || x?.name) === button.dataset.destinationId) || null;
                        contextPathAction("DESTINATION", item);
                    }));
                }

                const practical = [];
                if (airport.distanceToCityCenterKm != null && airport.distanceToCityCenterKm !== "") practical.push(["City center", `${airport.distanceToCityCenterKm} km from the airport.`]);
                if (terminalCount) practical.push(["Terminal planning", `${terminalCount} terminal ${terminalCount===1?"section":"sections"} in this airport guide.`]);
                if (transportCount) practical.push(["Ground transport", `${transportCount} documented way${transportCount===1?"":"s"} to continue from the airport.`]);
                if (loungeCount) practical.push(["Lounges", `${loungeCount} lounge ${loungeCount===1?"option":"options"} in this airport guide.`]);
                if (diningCount) practical.push(["Food & drink", `${diningCount} dining ${diningCount===1?"recommendation":"recommendations"} in this airport guide.`]);
                if (airport.website) practical.push(["Official airport site", "Use the airport’s official site for final operational instructions and local notices."]);
                el("practicalGrid").innerHTML = practical.map(([title, copy]) => `<article class="practical-card"><span>${escapeHtml(airport.iata)}</span><h3>${escapeHtml(title)}</h3><p>${escapeHtml(copy)}</p></article>`).join("");
                el("airportPractical")?.classList.toggle("hidden", !practical.length);

                updateClock();
            }

            window.addEventListener("message", function(event) {
                if (event.source !== window.parent) return;
                const data = event.data || {};
                if (data.source !== PARENT_SOURCE) return;

                if (["SKANDI_MASTER_CONFIG", "CUSTOMER_SETTINGS_STATE", "SKANDI_SETTINGS_STATE"].includes(data.type)) {
                    const language = data.payload?.settings?.language || data.payload?.language;
                    if (language) {
                        boardLanguage = airportFids.locale(language);
                        if (el("hardwareCasing").classList.contains("airport-fids-screen") && !pendingSearch && lastFlightItems.length) {
                            refreshVisibleFidsRows();
                        } else updateBoardType();
                    }
                    return;
                }

                if (data.type === "FLIGHT_STATUS_RESULTS") {
                    const payload = data.payload || {};
                    if (!pendingSearch || String(payload.requestId) !== pendingSearch) return;
                    pendingSearch = "";
                    clearSearchTimeout();
                    const query = pendingQuery;
                    pendingQuery = null;
                    if (payload.airportContext) renderAirportContext(payload.airportContext);
                    if (query?.mode === "airport") {
                        airportSnapshots.set(airportSnapshotKey(query), payload);
                        if (payload.alternate) {
                            const alternate = query.boardType === "arrivals" ? "departures" : "arrivals";
                            airportSnapshots.set(airportSnapshotKey(query, alternate), payload.alternate);
                        }
                        const selected = airportSnapshots.get(airportSnapshotKey(query, el("boardType").value));
                        if (selected) {
                            renderAirportSnapshot(selected);
                            return;
                        }
                        search();
                        return;
                    }
                    renderAirportSnapshot(payload);
                    return;
                }

                if (data.type === "FLIGHT_STATUS_AIRPORTS_RESULTS") {
                    const payload = data.payload || {};
                    airportDirectory = normalizeList(payload.items).map(item => ({
                        iata: cleanIata(item?.iata),
                        icao: textValue(item?.icao),
                        title: textValue(item?.title),
                        city: textValue(item?.city),
                        fidsDisplayName: textValue(item?.fidsDisplayName),
                        metroCity: textValue(item?.metroCity),
                        country: textValue(item?.country),
                        timezone: textValue(item?.timezone),
                        timezoneKnown: item?.timezoneKnown!==false,
                        logoUrl: safeUrl(item?.logoUrl),
                        logoLightUrl: safeUrl(item?.logoLightUrl),
                        logoDarkUrl: safeUrl(item?.logoDarkUrl)
                    })).filter(item => /^[A-Z0-9]{3,4}$/.test(item.iata));
                    directoryReady=true;
                    populateAirportDropdown();
                    if(!pendingSearch && lastFlightItems.length && el("rows").querySelector(".fids-row")) refreshVisibleFidsRows();
                    else updateBoardType();
                    return;
                }

                if (data.type === "FLIGHT_STATUS_AIRPORTS_ERROR") {
                    if(!directoryReady){el("airport").innerHTML='<option value="">Airports unavailable</option>';el("airport").disabled=true;}
                    setNotice("The airport directory is temporarily unavailable. Reload the page to try again.", true);
                    return;
                }

                if (data.type === "FLIGHT_STATUS_AIRPORT_CONTEXT_RESULTS") {
                    const payload = data.payload || {};
                    const serial = Number(payload.requestSerial || 0);
                    const key = textValue(payload.contextKey);
                    if (!pendingContext || serial !== pendingContext.serial) return;
                    if (key !== pendingContext.key || currentMode !== "airport") return;
                    clearContextTimeout();
                    pendingContext = null;
                    renderAirportContext(payload);
                    return;
                }

                if (data.type === "FLIGHT_STATUS_AIRPORT_CONTEXT_ERROR") {
                    const payload = data.payload || {};
                    const serial = Number(payload.requestSerial || 0);
                    if (!pendingContext || serial !== pendingContext.serial) return;
                    clearContextTimeout();
                    pendingContext = null;
                    if (!activeAirportContext) setContextState("welcome");
                    if (payload.message) setNotice(payload.message, false);
                    return;
                }

                if (data.type === "FLIGHT_STATUS_HOST_READY") {
                    if (hostReady) return;
                    hostReady = true;
                    const query = data.payload || {};
                    const airport = airportFids.iata(query.airport) || cleanIata(query.airport);
                    if (!airport) return;
                    if(el("airport").value)return;
                    requestedAirport=airport;
                    el("boardType").value = query.boardType === "arrivals" ? "arrivals" : "departures";
                    updateBoardType();
                    if(directoryReady)populateAirportDropdown();
                    return;
                }

                if (data.type === "FLIGHT_STATUS_ERROR") {
                    const payload = data.payload || {};
                    if (!pendingSearch || String(payload.requestId) !== pendingSearch) return;
                    pendingSearch = "";
                    pendingQuery = null;
                    clearSearchTimeout();
                    setBoardBusy(false);
                    el("hardwareCasing")?.classList.remove("is-searching");
                    el("rows")?.closest(".board-screen")?.setAttribute("aria-busy", "false");
                    setNotice(payload.message || "Flight information is temporarily unavailable.", true);
                    setBoardMessage("BOARD UNAVAILABLE", "Select another airport or switch direction to try again.", "flap-bad");
                    setStatusLabels("Update failed", "");
                    if (el("boardStatusEcho")) el("boardStatusEcho").textContent = "";
                }
            });

            function updateBoardType() {
                const type = el("boardType").value;
                const arrivals = currentMode === "airport" && type === "arrivals";
                const airport = currentMode === "airport" ? (airportFids.iata(displayedAirport) || cleanIata(displayedAirport)) : "";
                const screen = true;
                const localLabels = airportFids.labels(boardLanguage, arrivals);
                const direction = arrivals ? "Arrivals" : "Departures";
                const label = currentMode === "airport" ? direction : currentMode === "flight" ? "Flight status" : "Route status";
                const casing = el("hardwareCasing");
                casing.classList.toggle("airport-fids-screen", screen);
                casing.dataset.fidsDirection = type;
                el("boardSubMode").textContent = label;
                el("railTitle").textContent = (currentMode==="airport" ? localLabels.title : label).toUpperCase();
                const directoryAirport = airportDirectory.find(item => item.iata === airport || item.icao === airport);
                const brand=el("fidsAirportBrand");
                const brandKey=JSON.stringify([airport,directoryAirport?.logoUrl,directoryAirport?.logoLightUrl,directoryAirport?.logoDarkUrl,airportFids.screenTheme()]);
                if(brand&&brand.dataset.brandKey!==brandKey){
                    brand.dataset.brandKey=brandKey;
                    brand.innerHTML=airport?airportFids.airportBrand(directoryAirport||{iata:airport}):"";
                    brand.hidden=!airport;
                    airportFids.bindAirportBrand(brand);
                }
                updateClock();
                el("boardAirportTitle").textContent = airport
                    ? airportFids.placeLabel(directoryAirport || {iata:airport}, airportDirectory)
                    : "Passenger Flight Information Display";
                el("boardDirectionIcon").textContent = arrivals ? "↘" : "↗";
                el("querySummary").parentElement.hidden = true;
                const actions = el("flightBoardActions");
                const toggles = el("airportBoardToggle");
                actions.hidden = !screen;
                // Direction controls remain beside the airport selector inside the FIDS module.
                if (!screen && toggles.parentElement === actions) el("boardType").before(toggles);
                toggles.hidden = currentMode !== "airport";
                const labels = currentMode==="airport" ? localLabels : {
                    airline:"Airline", flight:"Flight No.", terminal:"Terminal", remarks:"Remarks", codeshare:"Codeshare",
                    time:currentMode !== "airport" ? "Departure / Arrival" : arrivals ? "Arrival time" : "Departure time",
                    place:currentMode==="airport"?(arrivals?"From":"To"):"Route", facility:arrivals ? "Belt" : "Gate"
                };
                const header = el("flightBoardColumns");
                const order = screen ? airportFids.columns : [...STANDARD_FLIGHT_COLUMNS, "codeshare"];
                const cells = new Map([...header.children].map(cell => [cell.dataset.fidsColumn, cell]));
                const headers = order.map(key => {
                    const cell = cells.get(key);
                    cell.textContent = labels[key];
                    cell.hidden = key === "codeshare" && !screen;
                    return cell;
                });
                if (headers.some((cell, index) => header.children[index] !== cell)) header.append(...headers);
                document.querySelectorAll("[data-board-view]").forEach(btn => {
                    const active = currentMode === "airport" && btn.dataset.boardView === type;
                    btn.classList.toggle("active", active);
                    btn.setAttribute("aria-pressed", String(active));
                });
                if (el("commerceHeading")) el("commerceHeading").textContent = type === "arrivals" ? "From arrivals into the next part of the trip." : "Make the time before departure work harder.";
                document.body.classList.toggle("context-arrivals", currentMode === "airport" && arrivals);
                document.body.classList.toggle("context-departures", currentMode !== "airport" || !arrivals);
            }

  



            function updateClock() {
                const now = new Date();
                let value = "";
                try {
                    value = new Intl.DateTimeFormat("en-GB", {
                        timeZone: airportTimezone || "UTC",
                        hour: "2-digit",
                        minute: "2-digit",
                        second: "2-digit",
                        hour12: false
                    }).format(now);
                } catch (_) {
                    airportTimezone = "UTC";
                    value = new Intl.DateTimeFormat("en-GB", {
                        timeZone: "UTC",
                        hour: "2-digit",
                        minute: "2-digit",
                        second: "2-digit",
                        hour12: false
                    }).format(now);
                }
                if (el("utcClock")) el("utcClock").textContent = `${value} ${airportTimezone==="UTC"?"UTC":"LOCAL"}`;
                el("boardClockEcho").textContent = value;
                el("boardClockLabel").textContent = airportTimezone === "UTC" ? "UTC" : "Local time";
                if (el("boardClockEcho")) el("boardClockEcho").textContent = value;
                if (el("boardClockLabel")) el("boardClockLabel").textContent = airportTimezone === "UTC" ? "UTC" : "LOCAL";
                const selected=airportDirectory.find(item=>item.iata===displayedAirport||item.icao===displayedAirport);
                const knownZone=airportFids.iata(displayedAirport)?"Europe/Stockholm":selected?.timezoneKnown!==false?selected?.timezone:"";
                const clock = zone => {try{return new Intl.DateTimeFormat("en-GB",{timeZone:zone,hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(now)}catch(_){return "—"}};
                if(el("fidsLocalClock"))el("fidsLocalClock").textContent=knownZone?clock(knownZone):"—";
                if(el("fidsLocalClockLabel"))el("fidsLocalClockLabel").textContent=displayedAirport?displayedAirport+" local":"Local time";
                if(el("fidsUtcClock"))el("fidsUtcClock").textContent=clock("UTC");
            }

            function installPointerLight() {
                if (!window.matchMedia?.("(pointer:fine)")?.matches) return;
                document.addEventListener("pointermove", event => {
                    document.documentElement.style.setProperty("--mx", `${(event.clientX/window.innerWidth*100).toFixed(1)}%`);
                    document.documentElement.style.setProperty("--my", `${(event.clientY/window.innerHeight*100).toFixed(1)}%`);
                }, {
                    passive: true
                });
            }

            function installReveal() {
                const nodes = [...document.querySelectorAll(".reveal")];
                if (window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches || !("IntersectionObserver" in window)) {
                    nodes.forEach(node => node.classList.add("is-visible"));
                    return;
                }
                const observer = new IntersectionObserver(entries => {
                    entries.forEach(entry => {
                        if (!entry.isIntersecting) return;
                        entry.target.classList.add("is-visible");
                        observer.unobserve(entry.target);
                    });
                }, {
                    threshold: .10,
                    rootMargin: "0px 0px -6% 0px"
                });
                nodes.forEach(node => observer.observe(node));
                window.addEventListener("pagehide", () => observer.disconnect(), {
                    once: true
                });
            }
            function refreshVisibleFidsRows() {
  const rowsContainer = el("rows");
  if (!rowsContainer || !lastFlightItems || !lastFlightItems.length) return;
  
  // Re-run the layout generator engine using the current flight state data sets
  // This smoothly reapplies the .is-changing animations as the frames toggle
  const targetScrollTop = el("rows").closest(".board-scroll")?.scrollTop || 0;
  
  render(lastFlightItems, lastFlightMeta);
  
  // Preserve user position inside the scroll box container during background flip ticks
  const scrollBox = el("rows").closest(".board-scroll");
  if (scrollBox) scrollBox.scrollTop = targetScrollTop;
}


            document.querySelectorAll("[data-lookup-mode]").forEach(button => {
                button.addEventListener("click", () => {
                    if (button.dataset.lookupMode === currentMode) return;
                    clearRequestTimeouts();
                    contextRequestSerial++;
                    setMode(button.dataset.lookupMode);
                    setBoardBusy(false);
                    el("hardwareCasing")?.classList.remove("is-searching");
                    el("rows")?.closest(".board-screen")?.setAttribute("aria-busy", "false");
                    setBoardMessage("FLIGHT INFORMATION", currentMode === "airport" ? "Select an airport to load the current board." : currentMode === "flight" ? "Enter a flight number and date." : "Enter a route and date.", "flap-ok");
                    setStatusLabels("", "");
                    el("screenAirport").textContent = "---";
                    activeAirportContext = null;
                    pendingContext = null;
                    airportTimezone = "UTC";
                    document.body.classList.remove("has-airport-selection", "has-airport-context");
                    setContextState("welcome");
                    if (el("boardStatusEcho")) el("boardStatusEcho").textContent = "";
                });
            });

            document.querySelectorAll("[data-board-view]").forEach((button) => {
                button.addEventListener("click", () => {
                    if (button.dataset.boardView === el("boardType").value) return;
                    showHistoricalFlights = false;
                    el("boardType").value = button.dataset.boardView;
                    updateBoardType();
                    const v = values();
                    const cached = v.mode === "airport" && airportSnapshots.get(airportSnapshotKey(v));
                    if (cached) {
                        renderAirportSnapshot(cached);
                        return;
                    }
                    if ((currentMode === "airport" && v.airport) || (currentMode === "flight" && v.flightNumber) || (currentMode === "route" && (v.from || v.to))) search();
                });
            });

            el("fidsInstantFilter")?.addEventListener("input",()=>{
              const active=Boolean(fidsSearchKey(el("fidsInstantFilter").value));
              if(active!==fidsFilterActive){
                fidsFilterActive=active;
                if(!pendingSearch&&lastFlightItems.length&&el("rows").querySelector(".fids-row,#toggleHistoryBtn")){refreshVisibleFidsRows();return;}
              }
              fidsFilterRows();
            });
            el("rows").addEventListener("click",event=>{
              const row=event.target.closest("[data-fids-filter]");
              if(row&&!event.target.closest("button,a,input,select"))fidsToggleRow(row);
            });
            el("rows").addEventListener("keydown",event=>{
              const row=event.target.closest("[data-fids-filter]");
              if(row&&(event.key==="Enter"||event.key===" ")){event.preventDefault();fidsToggleRow(row);}
            });
            el("fidsKioskToggle")?.addEventListener("click",()=>{
              const enabled=document.body.classList.toggle("fids-kiosk-mode");
              el("fidsKioskToggle").setAttribute("aria-pressed",String(enabled));
              el("fidsKioskToggle").textContent=enabled?"Exit kiosk mode":"Kiosk mode";
            });
            el("boardType").addEventListener("change", updateBoardType);
            el("airport").addEventListener("change",()=>{
                requestedAirport="";
                if(!resolveAirportField("airport"))return;
                clearRequestTimeouts();
                search({force:true});
            });

            const logoThemeQuery=window.matchMedia?.("(prefers-color-scheme: dark)");
            const updateLogoTheme=()=>{updateBoardType();if(!pendingSearch&&lastFlightItems.length)refreshVisibleFidsRows()};
            logoThemeQuery?.addEventListener?.("change",updateLogoTheme);
            window.addEventListener("pagehide",()=>logoThemeQuery?.removeEventListener?.("change",updateLogoTheme),{once:true});
            setDateLimits();
            setMode("airport");
            setContextState("welcome");
            updateBoardType();
            updateClock();
            if (el("screenDate")) el("screenDate").textContent = currentBoardDate();
            // A hidden clock is not needed to keep the board current. Re-evaluate
            // once per minute even with reduced motion, and reload on local midnight.
            let boardMinute = Math.floor(Date.now()/60000);
            clockTimer = window.setInterval(() => {
                if (document.hidden) return;
                updateClock();
                if (pendingSearch || !displayedAirport) return;
                const minute = Math.floor(Date.now()/60000);
                if (minute === boardMinute) return;
                boardMinute = minute;
                const day = currentBoardDate(displayedAirport);
                if (renderedBoardDay && day !== renderedBoardDay) {
                    renderedBoardDay = day;
                    search({force:true});
                } else if (lastFlightItems.length && !el("rows")?.querySelector(".board-message-title")?.textContent.includes("UNAVAILABLE")) refreshVisibleFidsRows();
            }, 15000);
            installPointerLight();
            installReveal();
            setBoardMessage("FLIGHT INFORMATION", "Select an airport to load the current board.", "flap-ok");
            window.addEventListener("pagehide", () => {
                window.clearInterval(clockTimer);
                clearRequestTimeouts();
            }, {
                once: true
            });
            post("FLIGHT_STATUS_READY", {
                version: "V12"
            });
            post("FLIGHT_STATUS_AIRPORTS_REQUEST", {});
