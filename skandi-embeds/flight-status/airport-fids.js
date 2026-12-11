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
    const city=clean(match?.metroCity||match?.city||match?.locationCity||side.city||side.locationCity);
    const fallback=clean(side.airport||side.airportSv||match?.title||match?.name);
    const place=normalize(city||fallback);
    if(!place||place===valid||place===icaoCode)return valid||icaoCode||"—";
    return valid?place+"/"+valid:place;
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

  function carrier({ code, name, fidsLogo, apiLogo, logo, logoLight, logoDark, fallbackLogo, color }) {
    const iataCode = String(code || "").toUpperCase();
    const safe = value => /^https:\/\/[^\s]+$/i.test(String(value||"")) ? String(value) : "";
    const theme=screenTheme(), themeLogo=safe(theme==="dark"?logoDark:logoLight);
    const urls = [...new Set([fidsLogo,themeLogo,apiLogo,logo,fallbackLogo,logoLight,logoDark].map(safe).filter(Boolean))];
    const src=urls[0]||"";
    const api=src&&src===apiLogo;
    const variant=src&&src===themeLogo&&src!==fidsLogo;
    const light=Boolean(!api&&src&&src===fallbackLogo&&lightFallbacks.has(iataCode));
    const background = /^#[0-9a-f]{6}$/i.test(color || "") ? color : fallbackColors[iataCode] || "";
    return `<div class="fids-carrier" title="${escape(name)}"><span class="fids-tail fids-carrier-mark${src ? "" : " fallback"}${light ? " is-light-mark" : ""}${variant ? " fids-theme-"+theme : ""}"${background ? ` style="--fids-brand-color:${background}"` : ""}>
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
      const tile = image.parentElement;
      const loaded = () => {
        tile.style.removeProperty("--fids-native-matte");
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

  return { columns, iata, labels, locale, officialStatus, placeLabel, airportOptions, airportBrand, bindAirportBrand, screenTheme, carrier, bindCarrierImages, dateInSweden, daysFrom };
})();

// The inventory editor is a separate ES module; expose the shared presentation API across the compiler's classic-script scope.
if (typeof window !== "undefined" && document.getElementById("root")) window.SKANDI_AIRPORT_FIDS = airportFids;
