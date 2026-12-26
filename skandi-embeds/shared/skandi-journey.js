/* Only catalog IDs are kept for pins and recent places. Rejoin with the current publication. */
(() => {
  "use strict";
  const memory = new Map();
  const key = type => "SKANDI_JOURNEY_V1_" + type;
  function ids(type) {
    if (memory.has(type)) return memory.get(type);
    try {
      const list = JSON.parse(sessionStorage.getItem(key(type)) || "[]");
      if (Array.isArray(list)) return list.filter(id => typeof id === "string").slice(0, 48);
    } catch (_) { /* Private browsing or an opaque preview origin. */ }
    return [];
  }
  function remember(type, id, remove = false) {
    if (!id || typeof id !== "string") return;
    const next = ids(type).filter(item => item !== id);
    if (!remove) next.unshift(id);
    const list = next.slice(0, type === "recent" ? 8 : 48);
    memory.set(type, list);
    try { sessionStorage.setItem(key(type), JSON.stringify(list)); } catch (_) {}
  }
  const words = {
    EN:["Save","Saved","Share","Link copied","Ask Alexandra","Places","Hotels","Experiences","Discover","Map","Map layers","Recently explored","All","Choose month","Compare rooms","List","Grid","Clear filters","Show on map"],
    SV:["Spara","Sparad","Dela","Länken har kopierats","Fråga Alexandra","Platser","Hotell","Upplevelser","Upptäck","Karta","Kartlager","Senast visade","Alla","Välj månad","Jämför rum","Lista","Rutnät","Rensa filter","Visa på kartan"],
    NO:["Lagre","Lagret","Del","Lenken er kopiert","Spør Alexandra","Steder","Hoteller","Opplevelser","Oppdag","Kart","Kartlag","Nylig sett","Alle","Velg måned","Sammenlign rom","Liste","Rutenett","Fjern filtre","Vis på kartet"],
    DA:["Gem","Gemt","Del","Link kopieret","Spørg Alexandra","Steder","Hoteller","Oplevelser","Gå på opdagelse","Kort","Kortlag","Senest set","Alle","Vælg måned","Sammenlign værelser","Liste","Gitter","Ryd filtre","Vis på kort"],
    FI:["Tallenna","Tallennettu","Jaa","Linkki kopioitu","Kysy Alexandralta","Kohteet","Hotellit","Elämykset","Tutustu","Kartta","Karttatasot","Viimeksi katsotut","Kaikki","Valitse kuukausi","Vertaile huoneita","Luettelo","Ruudukko","Poista suodattimet","Näytä kartalla"]
  };
  const label = (name, lang) => (words[lang] || words.EN)[words.EN.indexOf(name)] || name;
  function pin(button, item, lang, change) {
    button.hidden = !item?.id;
    if (!item?.id) return;
    const paint = () => {
      const active = ids("pins").includes(item.id);
      button.setAttribute("aria-pressed",String(active));
      button.textContent = label(active ? "Saved" : "Save", lang);
      button.setAttribute("aria-label",button.textContent + " · " + item.name);
    };
    paint();
    button.onclick = () => {
      remember("pins",item.id,ids("pins").includes(item.id));
      paint();
      change?.();
    };
  }
  async function share(path, title, status, lang) {
    if (!/^\/destinations(?:[/?]|$)/.test(path)) return;
    const url = new URL(path,"https://www.skanditravels.com").href;
    try {
      if (navigator.share) await navigator.share({title,url});
      else {
        await navigator.clipboard.writeText(url);
        status.textContent = label("Link copied",lang);
      }
    } catch (error) { if (error.name !== "AbortError") status.textContent = url; }
  }
  document.getElementById("skandi-app-root")?.addEventListener("error", event => {
    const image=event.target;
    if (image.tagName !== "IMG") return;
    if (image.id === "hero1") image.parentElement.hidden=true;
    else if (image.id === "hotelHeroImage") {
      const button=document.querySelector("#hotelHeroGallery button");
      if (!button) image.parentElement.hidden=true;
      else { image.src=button.dataset.heroPhoto; button.remove(); }
    } else if (image.id === "stayLarge") {
      document.getElementById("stayCaption").textContent="Photo unavailable";
    } else if (image.matches(".sj-card-img,.hs-room-thumbnail,.hs-room-page-image")) {
      const parent=image.parentElement;
      image.remove();
      if (parent.matches(".hs-card-thumbnail") && !parent.querySelector(".sj-card-img")) parent.remove();
    } else if (image.closest("#hotelHeroGallery")) image.parentElement.remove();
    else return;
    const gallery=document.getElementById("hotelHeroGallery");
    if(gallery){
      gallery.hidden=!gallery.children.length;
      gallery.parentElement.dataset.extra=gallery.children.length;
    }
  },true);
  function scroller() {
    const app = document.getElementById("skandi-app-root");
    return app && /auto|scroll/.test(getComputedStyle(app).overflowY) ? app : document.scrollingElement;
  }
  function position(top = 0, title) {
    const apply = () => {
      const target = scroller();
      if (target) target.scrollTop = top;
      if (title && !top) {
        title.tabIndex = -1;
        title.focus({preventScroll:true});
      }
    };
    if (window.requestAnimationFrame) window.requestAnimationFrame(apply);
    else apply();
  }
  function ask(button, lang, subject) {
    button.textContent = label("Ask Alexandra",lang);
    button.hidden = !subject || !!document.querySelector('meta[name="skandi-inventory-hotel-preview"]');
    button.onclick = () => {
      const prompt = ({SV:"Kan du hjälpa mig att välja boende?",NO:"Kan du hjelpe meg å velge overnatting?",DA:"Kan du hjælpe mig med at vælge overnatning?",FI:"Voitko auttaa minua valitsemaan majoituksen?"})[lang] || "Can you help me choose a stay?";
      window.parent.postMessage({source:"SKANDI_SUPPORT_CHAT", type:"DESTINATION_OPEN_ALEXANDRA",payload:{suggestion:(subject+" — "+prompt).slice(0,400)}},"*");
    };
  }
  // Recolor the loaded vector style in place, retaining credits, data and camera.
  const charts = {
    night:{sea:"#082448",land:"#224568",park:"#204b60",coast:"#5689a2",grid:"#69b3c9",ink:"#ebfcff",halo:"#082448",accent:"#68e0df",road:"#43627d"},
    day:{sea:"#cce6ef",land:"#f6f7f2",park:"#dfede4",coast:"#83aabb",grid:"#477b94",ink:"#122b51",halo:"#ffffff",accent:"#027c8a",road:"#d4dae0"}
  };
  function styleMap(map,theme,local=false){
    const c=charts[theme]||charts.day;
    for(const layer of map.getStyle?.()?.layers||[]){
      if(layer.id.startsWith("sk-"))continue;
      const key=(layer["source-layer"]||layer.id).toLowerCase();
      const paint=(name,value)=>map.setPaintProperty(layer.id,name,value);
      if(layer.type==="background")paint("background-color",c.land);
      if(layer.type==="fill"){
        paint("fill-color",/water|ocean/.test(key)?c.sea:/landcover|park|forest/.test(key)?c.park:/building/.test(key)?c.road:c.land);
      }
      if(layer.type==="line"){
        paint("line-color",/water/.test(key)?c.sea:/boundary|border/.test(key)?c.coast:c.road);
      }
      if(layer.type==="symbol"){
        if(!local&&/poi|transportation|road|housenumber/.test(key)){
          map.setLayoutProperty(layer.id,"visibility","none");
        }else if(layer.layout?.["text-field"]){
          paint("text-color",c.ink);
          paint("text-halo-color",c.halo);
        }
      }
    }
  }
  function mapTheme(){
    try{return sessionStorage.getItem("SKANDI_MAP_PALETTE")==="day"?"day":"night";}catch(_){return "night";}
  }
  window.SKANDI_JOURNEY = {ids,remember,pin,share,label,scroller,position,ask,charts,styleMap,mapTheme};
})();
