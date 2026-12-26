/* SKANDI local maps — published catalog locations only. */
(() => {
  "use strict";
  const mounts=new WeakMap();
  const labels={EN:["Location & surroundings","Location not yet mapped","Open map","Map unavailable. Use the locations below.","Hotel","Area","City","Airport","Experience","Transfer"],SV:["Läge och omgivningar","Platsen är ännu inte kartlagd","Öppna karta","Kartan är inte tillgänglig. Använd platserna nedan.","Hotell","Område","Stad","Flygplats","Upplevelse","Transfer"],NO:["Beliggenhet og omgivelser","Stedet er ikke kartlagt ennå","Åpne kart","Kartet er utilgjengelig. Bruk stedene nedenfor.","Hotell","Område","By","Flyplass","Opplevelse","Transfer"],DA:["Beliggenhed og omgivelser","Stedet er endnu ikke kortlagt","Åbn kort","Kortet er ikke tilgængeligt. Brug stederne nedenfor.","Hotel","Område","By","Lufthavn","Oplevelse","Transfer"],FI:["Sijainti ja ympäristö","Sijaintia ei ole vielä kartoitettu","Avaa kartta","Kartta ei ole käytettävissä. Katso alla olevat sijainnit.","Hotelli","Alue","Kaupunki","Lentoasema","Elämys","Kuljetus"]};
  const point=p=>p&&typeof p.latitude==="number"&&typeof p.longitude==="number"&&Number.isFinite(p.latitude)&&Number.isFinite(p.longitude)&&Math.abs(p.latitude)<=85.05&&Math.abs(p.longitude)<=180&&(p.latitude!==0||p.longitude!==0);
  const internal=p=>typeof p==="string"&&/^\/(?!\/|_functions|_api)/.test(p)&&!/[\\\x00-\x1f]/.test(p);
  const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n};
  function dispose(host){const old=mounts.get(host);if(!old)return;old.observer?.disconnect();old.resize?.disconnect();clearTimeout(old.timer);try{old.map?.remove()}catch(_){}mounts.delete(host);}
  function highlight(host,path,focus=false){
    const job=mounts.get(host);
    if(!job)return;
    if(!job.markers.size){job.pending={path,focus};return;}
    for(const [marker,place] of job.markers){
      const active=Boolean(path && path===place.path);
      marker.classList.toggle("is-highlighted",active);
      if(active&&focus)job.map?.easeTo({center:[place.longitude,place.latitude],duration:0});
    }
  }
  function mount(host,data,options={}){
    if(!host)return;dispose(host);host.replaceChildren();
    const copy=labels[String(options.language||"EN").toUpperCase()]||labels.EN;
    const rows=(Array.isArray(data?.places)?data.places:[]).filter(p=>point(p)&&typeof p.name==="string").slice(0,80);
    const center=point(data?.center)?data.center:null;
    host.hidden=!data;if(!data)return;
    const title=el("h2","sj-heading",copy[0]);host.append(title);
    if(!center){const note=el("p","sj-location-note",copy[1]);host.append(note);}
    if(!rows.length&&!center)return;
    const canvas=el("div","sj-location-map");canvas.setAttribute("aria-label",copy[0]);host.append(canvas);
    const status=el("p","sj-location-note");status.setAttribute("role","status");host.append(status);
    const list=el("div","sj-location-list");host.append(list);
    const typeLabel=type=>({HOTEL:copy[4],AREA:copy[5],CITY:copy[6],DESTINATION:copy[6],AIRPORT:copy[7],GUIDED_TOUR:copy[8],ACTIVITY:copy[8],TRANSFER:copy[9]})[type]||"";
    const markerColor=type=>({HOTEL:"#9c8057",AIRPORT:"#435a70",GUIDED_TOUR:"#238b93",ACTIVITY:"#238b93",TRANSFER:"#238b93"})[type]||"#1d2244";
    const job={markers:new Map(),map:null,observer:null,resize:null,timer:null,started:false};mounts.set(host,job);
    function fail(){if(mounts.get(host)!==job)return;clearTimeout(job.timer);job.resize?.disconnect();try{job.map?.remove()}catch(_){}job.map=null;canvas.hidden=true;list.hidden=false;status.textContent=copy[3]}
    rows.forEach(p=>{
      const item=el("div","sj-location-item");
      const name=el("strong","",p.name),kind=el("small","",typeLabel(p.type));item.append(name,kind);
      const locate=el("a","sj-button",copy[2]);locate.href="https://www.openstreetmap.org/?mlat="+encodeURIComponent(p.latitude)+"&mlon="+encodeURIComponent(p.longitude)+"#map=15/"+encodeURIComponent(p.latitude)+"/"+encodeURIComponent(p.longitude);locate.target="_blank";locate.rel="noopener noreferrer";
      locate.addEventListener("click",event=>{if(job.map){event.preventDefault();job.map.easeTo({center:[p.longitude,p.latitude],zoom:Math.max(job.map.getZoom(),13),duration:window.matchMedia("(prefers-reduced-motion: reduce)").matches?0:450});}});
      item.append(locate);
      if(internal(p.path)&&options.navigate){const button=el("button","sj-button",p.name+" →");button.type="button";button.addEventListener("click",()=>options.navigate(p.path));item.append(button)}
      list.append(item);
    });
    function start(){
      if(job.started||mounts.get(host)!==job||!host.isConnected)return;
      job.started=true;job.observer?.disconnect();
      if(!window.maplibregl){fail();return}
      try{
        const focus=center||rows[0];
        const map=new maplibregl.Map({container:canvas,style:"https://tiles.openfreemap.org/styles/liberty",center:[focus.longitude,focus.latitude],zoom:options.hotel?14:11,scrollZoom:false,dragRotate:false,pitchWithRotate:false,maxPitch:0,renderWorldCopies:false,attributionControl:true});
        job.map=map;map.addControl(new maplibregl.NavigationControl({showCompass:false}),"top-right");
        job.timer=setTimeout(fail,12000);
        map.on("load",()=>{
          if(mounts.get(host)!==job||job.map!==map)return;clearTimeout(job.timer);
          const journey=window.SKANDI_JOURNEY;
          if(journey?.styleMap){
            const palette=journey.mapTheme();
            journey.styleMap(map,palette,true);
            canvas.dataset.palette=palette;
          }
          if(options.compact)list.hidden=true;
          rows.forEach(p=>{
            const marker=el("button","sj-location-marker");marker.type="button";marker.style.backgroundColor=p.id===data.primaryId?"#1d2244":markerColor(p.type);marker.setAttribute("aria-label",p.name);marker.title=p.name;
            job.markers.set(marker,p);
            if(options.highlight && p.path){
              marker.addEventListener("pointerenter",()=>options.highlight(p.path));
              marker.addEventListener("focus",()=>options.highlight(p.path));
              marker.addEventListener("click",()=>options.highlight(p.path,true));
            }
            if(p.id===data.primaryId)marker.classList.add("primary");
            const popup=el("div","sj-location-popup"),heading=el("strong","",p.name);popup.append(heading);
            if(typeLabel(p.type))popup.append(el("div","",typeLabel(p.type)));
            if(internal(p.path)&&options.navigate){const b=el("button","sj-button",p.name+" →");b.type="button";b.addEventListener("click",()=>options.navigate(p.path));popup.append(b);}
            new maplibregl.Marker({element:marker}).setLngLat([p.longitude,p.latitude]).setPopup(new maplibregl.Popup({offset:12}).setDOMContent(popup)).addTo(map);
          });
          if(!options.hotel&&rows.length>1){const bounds=new maplibregl.LngLatBounds();rows.forEach(p=>bounds.extend([p.longitude,p.latitude]));if(center)bounds.extend([center.longitude,center.latitude]);map.fitBounds(bounds,{padding:42,maxZoom:13,duration:0});}
          if(job.pending)highlight(host,job.pending.path,job.pending.focus);
          map.resize();
        });
        map.getCanvas().addEventListener("webglcontextlost",fail,{once:true});
        if("ResizeObserver" in window){job.resize=new ResizeObserver(()=>job.map?.resize());job.resize.observe(canvas);}
      }catch(_){fail()}
    }
    if("IntersectionObserver" in window){job.observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting))start()},{rootMargin:"180px"});job.observer.observe(canvas)}
    else if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start,{once:true});
    else start();
  }
  window.SKANDI_LOCATION_MAP={mount,dispose,highlight,point};
})();
