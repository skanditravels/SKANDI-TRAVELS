/* Shared presentation for all SKANDI flight information screens. */
const airportFids = (() => {
  const airports = Object.freeze({
    ARN: "ESSA", BMA: "ESSB", GOT: "ESGG", MMX: "ESMS", LLA: "ESPA",
    UME: "ESNU", OSD: "ESNZ", VBY: "ESSV", RNB: "ESDF", KRN: "ESNQ"
  });
  const columns = Object.freeze(["time", "place", "airline", "flight", "codeshare", "terminal", "remarks", "facility"]);
  const copy = {
    en: { dep: "Departures", arr: "Arrivals", time: "Time", to: "To", from: "From", airline: "Airline", flight: "Flight", remarks: "Remarks", belt: "Belt", unknown: "Status unavailable" },
    sv: { dep: "Avgångar", arr: "Ankomster", time: "Tid", to: "Till", from: "Från", airline: "Bolag", flight: "Flyg", remarks: "Info", belt: "Band", unknown: "Status saknas" },
    no: { dep: "Avganger", arr: "Ankomster", time: "Tid", to: "Til", from: "Fra", airline: "Selskap", flight: "Flyg", remarks: "Info", belt: "Bånd", unknown: "Status utilgjengelig" },
    da: { dep: "Afgange", arr: "Ankomster", time: "Tid", to: "Til", from: "Fra", airline: "Selskab", flight: "Fly", remarks: "Info", belt: "Bånd", unknown: "Status utilgængelig" },
    fi: { dep: "Lähtevät", arr: "Saapuvat", time: "Aika", to: "Kohde", from: "Lähtöpaikka", airline: "Lentoyhtiö", flight: "Lento", remarks: "Tiedot", belt: "Hihna", unknown: "Tilatieto puuttuu" }
  };
  const statusCopy = {
    en: { departed: "Departed", landed: "Landed", cancelled: "Cancelled", diverted: "Diverted" },
    sv: { departed: "Avgått", landed: "Landat", cancelled: "Inställt", diverted: "Omdirigerat" }
  };
  const lightFallbacks = new Set(["AS", "DL", "F9", "B6", "DY", "D8", "SK", "LX", "UA"]);
  const fallbackColors = { DY: "#d81939", D8: "#d81939", SK: "#1d4ed8" };
  const logoMattes = new Map();
  const serviceDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Stockholm", year: "numeric", month: "2-digit", day: "2-digit" });
  const escape = value => String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);

  // Prefer a known city from the canonical airport directory or feed. Never invent a city.
  function placeLabel(side={}, directory=[]) {
    const normalize=value=>String(value??"").trim().toUpperCase();
    const iataCode=normalize(side.iata||side.iataCode);
    const icaoCode=normalize(side.icao||side.icaoCode);
    const match=directory.find(row=>(iataCode&&normalize(row.iata||row.iataCode)===iataCode)||(icaoCode&&normalize(row.icao||row.icaoCode)===icaoCode));
    const code=normalize(match?.iata||match?.iataCode||iataCode);
    const valid=/^[A-Z0-9]{3}$/.test(code)?code:"";
    const clean=value=>String(value??"").trim().replace(/\s+/g," ").replace(/\s*\([A-Z0-9]{3,4}\)\s*$/i,"").replace(/\s*\/\s*[A-Z0-9]{3,4}$/i,"").trim();
    const registered=clean(match?.fidsDisplayName||match?.metroCity||match?.city||match?.locationCity||match?.title||match?.name);
    const city=clean(side.fidsPlaceLabel||side.city||side.locationCity);
    const fallback=clean(side.airport||side.airportSv);
    const place=registered||normalize(city||fallback);
    if(!place||normalize(place)===valid||normalize(place)===icaoCode)return valid||icaoCode||"—";
    return valid?place+" / "+valid:place;
  }

  // Only canonical, published directory records are offered; no synthetic airports.
  function airportOptions(directory=[], selected="", placeholder="Select airport") {
    const items=new Map();
    for(const row of directory){
      const code=String(row.iata||row.iataCode||row.code||"").trim().toUpperCase();
      if(/^[A-Z0-9]{3,4}$/.test(code)&&!items.has(code))items.set(code,{...row,iata:code});
    }
    const sorted=[...items.values()].sort((a,b)=>placeLabel(a,directory).localeCompare(placeLabel(b,directory))||a.iata.localeCompare(b.iata));
    return '<option value="" disabled'+(!items.has(selected)?' selected':'')+'>'+escape(placeholder)+'</option>'+
      sorted.map(row=>'<option value="'+escape(row.iata)+'"'+(row.iata===selected?' selected':'')+'>'+escape(placeLabel(row,directory)+' — '+(row.title||row.name||row.iata))+'</option>').join("");
  }

  function screenTheme(){
    return typeof matchMedia==="function"&&matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";
  }
  function airportBrand(airport={}) {
    const code=String(airport.iata||airport.iataCode||airport.code||"").toUpperCase();
    if(!/^[A-Z0-9]{3,4}$/.test(code))return "";
    const safe=value=>{try{const url=new URL(String(value||""));return url.protocol==="https:"&&!url.username&&!url.password?url.href:""}catch(_){return ""}};
    const theme=screenTheme(), preferred=safe(theme==="dark"?airport.logoDarkUrl:airport.logoLightUrl);
    const logo=[preferred,airport.logo,airport.logoUrl,airport.logoIcon,airport.logoIconUrl,airport.logoLightUrl,airport.logoDarkUrl].map(safe).find(Boolean);
    return (logo?'<img src="'+escape(logo)+'" alt="'+escape(airport.title||airport.name||code)+'" decoding="async"'+(preferred?' data-logo-theme="'+theme+'"':'')+'>':'')+
      '<span class="fids-airport-brand-code"'+(logo?' hidden':'')+'>'+escape(code)+'</span>';
  }
  function bindAirportBrand(root){
    const image=root?.querySelector("img");
    if(!image)return;
    const fail=()=>{image.remove();const fallback=root.querySelector(".fids-airport-brand-code");if(fallback)fallback.hidden=false};
    image.addEventListener("error",fail,{once:true});
    if(image.complete&&!image.naturalWidth)fail();
  }

  function carrier({ code, name, fidsLogo, apiLogo, logo, logoLight, logoDark, fallbackLogo, color, banner = false }) {
    const iataCode = String(code || "").toUpperCase();
    const safe = value => /^https:\/\/[^\s]+$/i.test(String(value||"")) ? String(value) : "";
    const theme=banner?"dark":screenTheme(), themeLogo=safe(theme==="dark"?logoDark:logoLight);
    const urls = [...new Set([fidsLogo,themeLogo,apiLogo,logo,fallbackLogo,logoLight,logoDark].map(safe).filter(Boolean))];
    const src=urls[0]||"";
    const api=src&&src===apiLogo;
    const variant=src&&src===themeLogo&&src!==fidsLogo;
    const light=Boolean(!api&&src&&src===fallbackLogo&&lightFallbacks.has(iataCode));
    const background = /^#[0-9a-f]{6}$/i.test(color || "") ? color : fallbackColors[iataCode] || "";
    return `<div class="fids-carrier" title="${escape(name)}"><span class="fids-tail fids-carrier-mark${banner?" fids-airline-slot":""}${src ? "" : " fallback"}${light ? " is-light-mark" : ""}${variant ? " fids-theme-"+theme : ""}"${background ? ` style="--fids-brand-color:${background}"` : ""}>
      ${src ? `<img src="${escape(src)}" alt="${escape(name)}" decoding="async" referrerpolicy="origin" data-fids-logo-queue="${escape(JSON.stringify(urls.slice(1)))}" data-fids-themed-src="${escape(themeLogo)}" data-fids-theme="${theme}" data-fids-light-fallback="${escape(fallbackLogo||"")}" data-fids-backup-light="${lightFallbacks.has(iataCode)}">` : ""}
      <span class="fids-logo-fallback"${src ? " hidden" : ""}>${escape(iataCode || "—")}</span>
    </span><span class="fids-carrier-name">${escape(name)}</span></div>`;
  }

  function nativeMatte(src) {
    if (!logoMattes.has(src)) {
      const probe = new Image();
      probe.crossOrigin = "anonymous";
      probe.src = src;
      logoMattes.set(src, probe.decode().then(() => {
        const canvas = document.createElement("canvas");
        canvas.width = 48;
        canvas.height = 32;
        const context = canvas.getContext("2d");
        context.drawImage(probe, 0, 0, canvas.width, canvas.height);
        const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
        // Ignore subpixel borders on the supplied solid-background SVGs.
        for (let y = 1; y < canvas.height - 1; y++) {
          for (let x = 1; x < canvas.width - 1; x++) {
            if (pixels[(y * canvas.width + x) * 4 + 3] < 250) return "";
          }
        }
        const topLeft = canvas.width + 1;
        const bottomLeft = canvas.width * (canvas.height - 2) + 1;
        const corners = [topLeft, topLeft + canvas.width - 3, bottomLeft, bottomLeft + canvas.width - 3];
        const rgb = pixels.slice(topLeft * 4, topLeft * 4 + 3);
        if (corners.some(index => rgb.some((value, offset) => Math.abs(pixels[index * 4 + offset] - value) > 16))) return "";
        return `rgb(${rgb.join(", ")})`;
      }).catch(() => ""));
    }
    return logoMattes.get(src);
  }

  function bindCarrierImages(root) {
    root.querySelectorAll(".fids-carrier-mark img").forEach(image => {
      if(image.dataset.fidsImageBound==="true")return;
      image.dataset.fidsImageBound="true";
      const tile = image.parentElement;
      const loaded = () => {
        tile.style.removeProperty("--fids-native-matte");
        if(tile.classList.contains("fids-airline-slot"))return;
        if (tile.classList.contains("is-light-mark")||tile.classList.contains("fids-theme-dark")||tile.classList.contains("fids-theme-light")) return;
        const src = image.currentSrc || image.src;
        // Brandfetch Logo API is browser-display-only. Do not fetch or sample its artwork.
        if(/^https:\/\/cdn\.brandfetch\.io\//i.test(src))return;
        nativeMatte(src).then(matte => {
          if (matte && image.isConnected && image.src === src) tile.style.setProperty("--fids-native-matte", matte);
        });
      };
      const failed = () => {
        let queue=[];
        try{queue=JSON.parse(image.dataset.fidsLogoQueue||"[]");}catch(_){}
        const backup=queue.shift();
        image.dataset.fidsLogoQueue=JSON.stringify(queue);
        tile.style.removeProperty("--fids-native-matte");
        if(backup){
          tile.classList.remove("fids-theme-dark","fids-theme-light");
          if(backup===image.dataset.fidsThemedSrc)tile.classList.add("fids-theme-"+image.dataset.fidsTheme);
          tile.classList.toggle("is-light-mark",backup===image.dataset.fidsLightFallback&&image.dataset.fidsBackupLight==="true");
          image.src=backup;
          return;
        }
        image.remove();
        tile.classList.add("fallback");
        tile.querySelector(".fids-logo-fallback").hidden = false;
      };
      image.addEventListener("load", loaded);
      image.addEventListener("error", failed);
      if (image.complete) {
        if (image.naturalWidth) loaded();
        else failed();
      }
    });
  }


  // Compare real instants; interpret provider wall-clock timestamps in the selected
  // airport's IANA zone, never in the browser's zone.
  function localParts(epoch, zone) {
    try {
      const parts = new Intl.DateTimeFormat("en-GB", { timeZone: zone, year:"numeric", month:"2-digit", day:"2-digit", hour:"2-digit", minute:"2-digit", second:"2-digit", hourCycle:"h23" }).formatToParts(new Date(epoch));
      return Object.fromEntries(parts.map(p=>[p.type,p.value]));
    } catch (_) { return null; }
  }
  function localDate(zone, now=Date.now()) {
    const p=localParts(now,zone);
    return p ? p.year+"-"+p.month+"-"+p.day : new Date(now).toISOString().slice(0,10);
  }
  function sideEpoch(side={}, field="scheduled", zone="UTC") {
    const raw=String(side?.[field]||"").trim().replace(" ","T");
    if (/(?:Z|[+-]\d{2}:?\d{2})$/i.test(raw)) return Date.parse(raw);
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(raw)) return NaN;
    const wall=Date.parse(raw+"Z");
    if (!Number.isFinite(wall)) return NaN;
    const tz=side.timezone||zone;
    let instant=wall;
    for(let i=0;i<4;i++){
      const p=localParts(instant,tz);
      if(!p)return NaN;
      const projected=Date.UTC(+p.year,+p.month-1,+p.day,+p.hour,+p.minute,+p.second);
      const adjustment=wall-projected;
      if(Math.abs(adjustment)<1000)return instant;
      instant+=adjustment;
    }
    return NaN; // nonexistent wall time during a DST transition
  }
  function boardClock(side={}, field="scheduled", zone="UTC") {
    const local=String(side?.[field+"Local"]||"");
    if(/^\d{2}:\d{2}/.test(local))return local.slice(0,5);
    const epoch=sideEpoch(side,field,zone),p=localParts(epoch,side?.timezone||zone);
    return p ? p.hour+":"+p.minute : "—:—";
  }
  const flightToken=value=>String(value||"").toUpperCase().replace(/[^A-Z0-9]/g,"");
  const flightIdentity=value=>flightToken(value).replace(/^([A-Z0-9]{2,3})0+(?=\d)/,"$1");
  const flightSide=(item,arrivals)=> (arrivals?item?.arrival:item?.departure)||{};
  const flightAirport=side=>flightToken(side?.iata||side?.icao||side?.airport);
  function boardGroups(items=[], arrivals=false, zone="UTC") {
    const buckets=new Map(), groups=[];
    for(const item of items){
      const side=flightSide(item,arrivals);
      const scheduled=sideEpoch(side,"scheduled",zone);
      const route=[flightAirport(item.departure),flightAirport(item.arrival)];
      const flight=flightIdentity(item.flightIata||item.flightIcao);
      const operating=flightIdentity(item.operatingFlightIata);
      const aliases=new Set([flight,operating,...(Array.isArray(item.codeshareFlightIatas)?item.codeshareFlightIatas.map(flightIdentity):[])].filter(Boolean));
      // No merge across distinct legs, operating numbers, or scheduled occurrences.
      // An explicit provider identity is required when schedule/route is missing.
      const bucket=Number.isFinite(scheduled)&&route.every(Boolean)?"leg|"+route.join("|")+"|"+Math.floor(scheduled/60000):item.id?"id|"+item.id:"";
      const candidates=bucket?(buckets.get(bucket)||[]):[];
      const matches=candidates.filter(g=>!(g.operating&&operating&&g.operating!==operating)&&[...aliases].some(code=>g.aliases.has(code)));
      const physicalCodes=new Set([operating,...matches.map(g=>g.operating)].filter(Boolean));
      const group=matches.length&&physicalCodes.size<=1?matches[0]:null;
      if(group){
        group.rows.push(item);
        for(const code of aliases)group.aliases.add(code);
        group.operating=group.operating||operating;
        // A native flight can arrive after separate marketed aliases. Join the
        // connected groups only when their known operating identities agree.
        for(const other of matches.slice(1)){
          group.rows.push(...other.rows);
          for(const code of other.aliases)group.aliases.add(code);
          group.operating=group.operating||other.operating;
          groups.splice(groups.indexOf(other),1);
          candidates.splice(candidates.indexOf(other),1);
        }
      }else{
        const next={rows:[item],aliases,operating};
        groups.push(next);
        if(bucket){candidates.push(next);buckets.set(bucket,candidates);}
      }
    }
    return groups.map(g=>g.rows);
  }
  function groupFlights(items=[], arrivals=false, zone="UTC") {
    return boardGroups(items,arrivals,zone).map(rows=>{
      const physical=rows.map(r=>flightIdentity(r.operatingFlightIata)).find(Boolean)
        || flightIdentity(rows.find(r=>Array.isArray(r.codeshareFlightIatas)&&r.codeshareFlightIatas.length)?.flightIata)
        || flightIdentity(rows[0].flightIata||rows[0].flightIcao);
      const score=r=>{const s=flightSide(r,arrivals);return [s.actual,s.estimated,s.gate,s.terminal,s.baggage,r.fidsRemarks?.en,r.live].filter(Boolean).length;};
      const sorted=[...rows].sort((a,b)=>score(b)-score(a));
      const native=sorted.find(r=>flightIdentity(r.flightIata||r.flightIcao)===physical);
      const representative=native||sorted[0];
      const merged={...representative,departure:{...representative.departure},arrival:{...representative.arrival}};
      // Preserve native carrier branding and supplement missing operational fields.
      for(const row of sorted){
        for(const side of ["departure","arrival"]){
          for(const [key,value] of Object.entries(row[side]||{})){
            if((merged[side][key]==null||merged[side][key]==="")&&value!=null&&value!=="")merged[side][key]=value;
          }
        }
        if((!merged.status||merged.status==="unknown"||merged.status==="scheduled")&&row.status&&row.status!=="unknown"&&row.status!=="scheduled")merged.status=row.status;
      }
      merged.codeshareFlightIatas=[...new Set(rows.flatMap(r=>[r.flightIata,...(Array.isArray(r.codeshareFlightIatas)?r.codeshareFlightIatas:[])]).map(flightToken).filter(code=>code&&flightIdentity(code)!==physical))];
      return merged;
    });
  }
  function boardTime(item, arrivals, zone) {
    const side=flightSide(item,arrivals);
    const status=String(item?.status||"").toLowerCase();
    if(/cancel|divert/.test(status))return sideEpoch(side,"scheduled",zone);
    for(const field of ["actual","estimated","scheduled"]){
      const epoch=sideEpoch(side,field,zone);
      if(Number.isFinite(epoch))return epoch;
    }
    return NaN;
  }
  function isEarlier(item, arrivals, zone, now=Date.now()) {
    const time=boardTime(item,arrivals,zone);
    return Number.isFinite(time)&&Math.floor(time/60000)<Math.floor(now/60000);
  }
  function compareBoard(a,b,arrivals,zone){
    const at=boardTime(a,arrivals,zone),bt=boardTime(b,arrivals,zone);
    return (Number.isFinite(at)?at:Infinity)-(Number.isFinite(bt)?bt:Infinity)||0;
  }

  function dateInSweden() {
    return serviceDate.format(new Date());
  }

  function daysFrom(date, days) {
    return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
  }

  function locale(value) {
    const code = String(value || "").trim().toLowerCase().split(/[-_]/)[0];
    if (code === "nb" || code === "nn") return "no";
    return Object.hasOwn(copy, code) ? code : "en";
  }

  function iata(value) {
    const code = String(value || "").trim().toUpperCase();
    return Object.hasOwn(airports, code) ? code : Object.keys(airports).find(key => airports[key] === code) || "";
  }

  function labels(language, arrivals) {
    const lang = locale(language);
    const chosen = copy[lang];
    const bilingual = key => lang === "en" ? chosen[key] : `${chosen[key]} / ${copy.en[key]}`;
    return {
      title: bilingual(arrivals ? "arr" : "dep"),
      time: bilingual("time"),
      place: bilingual(arrivals ? "from" : "to"),
      airline: chosen.airline,
      flight: chosen.flight,
      codeshare: "Codeshare",
      terminal: "Terminal",
      remarks: bilingual("remarks"),
      facility: arrivals ? bilingual("belt") : "Gate"
    };
  }

  function officialStatus(item, arrivals, language) {
    const lang = locale(language);
    const primary = lang === "sv" ? "sv" : "en";
    const alt = primary === "sv" ? "en" : "sv";
    const status = String(item.status || "").toLowerCase();
    const side = arrivals ? item.arrival : item.departure;
    const remarks = item.fidsRemarks || {};
    const labels = item.statusLabels || {};
    const abnormal = ["cancelled", "diverted", "suspended"].includes(status);
    const completed = !abnormal && (["landed", "departed"].includes(status) || side?.actual);
    let message = String(remarks[primary] || remarks[alt] || labels[primary] || labels[alt] ||
      statusCopy[primary][status] || copy[lang].unknown).trim();
    if (completed && side?.actualLocal && !message.includes(side.actualLocal)) message += ` · ${side.actualLocal}`;
    const tone = abnormal ? "flap-bad" : /delay|försen|final call|sista utrop/i.test(message) ? "flap-warn" : "flap-ok";
    return { message, tone };
  }

  return { columns, iata, labels, locale, officialStatus, placeLabel, airportOptions, airportBrand, bindAirportBrand, screenTheme, carrier, bindCarrierImages, dateInSweden, daysFrom, localDate, sideEpoch, boardClock, groupFlights, isEarlier, compareBoard };
})();

// The inventory editor is a separate ES module; expose the shared presentation API across the compiler's classic-script scope.
if (typeof window !== "undefined" && document.getElementById("root")) window.SKANDI_AIRPORT_FIDS = airportFids;
