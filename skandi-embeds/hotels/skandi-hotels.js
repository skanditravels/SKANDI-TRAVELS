(()=>{
"use strict";
const root=document.getElementById("staysApp");if(!root)return;
const el=id=>document.getElementById(id),form=el("staysSearch"),field=name=>form.elements.namedItem(name),status=el("staysStatus");
const list=v=>Array.isArray(v)?v:[],text=v=>String(v??"").trim(),esc=v=>text(v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]),safeImage=v=>/^https:\/\/[^\s]+$/i.test(text(v))?text(v):"";
const copy={
 EN:["Find your perfect stay.","Discover accommodation, from city escapes to exceptional resorts.","Destination or hotel","Check-in","Check-out","Adults","Children & infants","Rooms","Search availability","Browse hotels without dates","Try again","Explore hotel destinations","All hotels","The SKANDI Collections","Discover our hotels","Find your type of stay","Recently viewed hotels","Make more of every journey","Discover SKANDI Club","Select destination or hotel","View hotel","Browse hotels","Choose dates and guests","No matching places","Loading hotels…","Choose a location that supports online search or browse hotels.","Opening availability search…","Accommodation information is temporarily unavailable.","Child age"],
 SV:["Hitta ditt perfekta boende.","Upptäck boenden, från storstadsresor till exklusiva resorter.","Destination eller hotell","Incheckning","Utcheckning","Vuxna","Barn och spädbarn","Rum","Sök tillgänglighet","Bläddra bland hotell utan datum","Försök igen","Upptäck hotelldestinationer","Alla hotell","SKANDI Collections","Upptäck våra hotell","Hitta din typ av boende","Nyligen visade hotell","Få mer av varje resa","Upptäck SKANDI Club","Välj destination eller hotell","Visa hotell","Visa hotell","Välj datum och resenärer","Inga matchande platser","Laddar hotell…","Välj en plats med bokningssökning eller bläddra bland hotell.","Öppnar tillgänglighetssökning…","Boendeinformationen är tillfälligt otillgänglig.","Barnets ålder"],
 NO:["Finn ditt perfekte opphold.","Oppdag overnatting, fra storbyferier til eksklusive resorter.","Reisemål eller hotell","Innsjekking","Utsjekking","Voksne","Barn og spedbarn","Rom","Søk tilgjengelighet","Se hoteller uten datoer","Prøv igjen","Oppdag hotelldestinasjoner","Alle hoteller","SKANDI Collections","Oppdag våre hoteller","Finn din type opphold","Nylig viste hoteller","Få mer ut av hver reise","Oppdag SKANDI Club","Velg reisemål eller hotell","Se hotell","Se hoteller","Velg datoer og reisende","Ingen treff","Laster hoteller…","Velg et sted med tilgjengelighetssøk eller se hoteller.","Åpner tilgjengelighetssøk…","Overnattingsinformasjonen er midlertidig utilgjengelig.","Barnets alder"],
 DA:["Find dit perfekte ophold.","Find overnatning fra storbyferier til eksklusive resorts.","Destination eller hotel","Indtjekning","Udtjekning","Voksne","Børn og spædbørn","Værelser","Søg tilgængelighed","Se hoteller uden datoer","Prøv igen","Oplev hoteldestinationer","Alle hoteller","SKANDI Collections","Oplev vores hoteller","Find din type ophold","Senest viste hoteller","Få mere ud af hver rejse","Oplev SKANDI Club","Vælg destination eller hotel","Se hotel","Se hoteller","Vælg datoer og rejsende","Ingen match","Indlæser hoteller…","Vælg et sted med tilgængelighedssøgning eller se hoteller.","Åbner tilgængelighedssøgning…","Overnatningsoplysninger er midlertidigt utilgængelige.","Barnets alder"],
 FI:["Löydä täydellinen majoitus.","Tutustu majoituksiin kaupunkilomista ylellisiin lomakeskuksiin.","Kohde tai hotelli","Sisäänkirjautuminen","Uloskirjautuminen","Aikuiset","Lapset ja vauvat","Huoneet","Hae saatavuutta","Selaa hotelleja ilman päivämääriä","Yritä uudelleen","Tutustu hotellikohteisiin","Kaikki hotellit","SKANDI Collections","Tutustu hotelleihimme","Löydä sopiva majoitus","Viimeksi katsotut hotellit","Saat enemmän jokaisesta matkasta","Tutustu SKANDI Clubiin","Valitse kohde tai hotelli","Näytä hotelli","Selaa hotelleja","Valitse päivät ja matkustajat","Ei tuloksia","Ladataan hotelleja…","Valitse saatavuushakua tukeva kohde tai selaa hotelleja.","Avataan saatavuushaku…","Majoitustiedot eivät ole tilapäisesti saatavilla.","Lapsen ikä"]
};
const keys=["title","intro","where","in","out","adults","children","rooms","search","browse","retry","destinations","all","collections","selected","types","recent","club","clubAction","choose","view","browseAction","dates","none","loading","unavailable","opening","error","age"];
let settings={language:"EN",currency:"USD"},routes={},page={},badges={},choices=[],pending="",timer,ready=false;
const t=key=>(copy[settings.language]||copy.EN)[keys.indexOf(key)]||key;
const post=(type,payload={},requestId="")=>window.parent.postMessage({source:"SKANDI_AREA_HOTEL_SEARCH",type,payload,requestId},"*");
function request(type,payload,label){clearTimeout(timer);pending=Date.now().toString(36)+Math.random().toString(36).slice(2);status.textContent=label;el("staysRetry").hidden=true;post(type,payload,pending);updateButtons();timer=setTimeout(()=>{pending="";status.textContent=t("error");el("staysRetry").hidden=false;root.setAttribute("aria-busy","false");updateButtons()},26000);}
function load(force=false){request("HOTEL_SEARCH_READY",{settings,force},t("loading"))}
function nav(path){if(typeof path==="string"&&path.startsWith("/")&&!path.startsWith("//"))post("HOTEL_SEARCH_NAVIGATE",{path});}
function listPath(){return routes.hotelList||"/destinations/explore/hotel-list";}
function choice(){return choices.find(item=>item.key===el("staysPlace").value);}
function updateButtons(){const item=choice();el("staysSubmit").disabled=!!pending||!item?.available;el("staysBrowse").disabled=!!pending||!ready;el("staysSubmit").title=item&&!item.available?t("unavailable"):"";}
function labels(){root.querySelectorAll("[data-stays-copy]").forEach(n=>n.textContent=t(n.dataset.staysCopy));el("staysQuery").placeholder=t("where");document.documentElement.lang=settings.language.toLowerCase();}
function renderChoices(){
 const old=el("staysPlace").value,q=text(el("staysQuery").value).toLowerCase();
 const matched=choices.filter(x=>x.label.toLowerCase().includes(q));
 const select=el("staysPlace");select.replaceChildren(new Option(matched.length?t("choose"):t("none"),""));
 for(const item of matched.slice(0,350))select.add(new Option(item.label,item.key));
 if(matched.some(x=>x.key===old))select.value=old;
 updateButtons();
}
function renderCards(id,items,used,action){
 const host=el(id);
 host.innerHTML=items.map(item=>{
  const photo=safeImage(item.image),image=photo&&!used.has(photo)?photo:"";if(image)used.add(image);
  return '<article class="sj-card sh-card">'+(image?'<img class="sj-card-img" src="'+esc(image)+'" alt="" loading="lazy">':'')+'<div class="sh-card-copy"><p class="sh-card-context">'+esc(item.context||item.location||"")+'</p><h3>'+esc(item.name)+'</h3>'+(item.hotelCount?'<p>'+esc(item.hotelCount)+' · '+esc(t("browseAction"))+'</p>':'')+'<button type="button" class="sj-button" data-stays-path="'+esc(item.path)+'">'+esc(action)+'</button></div></article>';
 }).join("");
 return !!host.children.length;
}
function render(){
 const hotels=list(page.previewHotels),places=list(page.stayDestinations);
 choices=[...places.map(p=>({key:"place:"+p.id,label:[p.name,p.context].filter(Boolean).join(" — "),path:p.path,available:p.searchAvailable===true})),...hotels.map(h=>({key:"hotel:"+h.id,label:[h.name,h.location].filter(Boolean).join(" — "),path:h.path,available:h.bookable===true,hotelId:h.id}))].filter(x=>x.path).sort((a,b)=>a.label.localeCompare(b.label));
 renderChoices();
 const used=new Set(),hero=safeImage(places.find(p=>p.featured&&safeImage(p.image))?.image||hotels.find(h=>safeImage(h.heroImage||h.image))?.heroImage||hotels.find(h=>safeImage(h.image))?.image);
 el("staysHero").hidden=!hero;if(hero){el("staysHero").src=hero;used.add(hero)}else el("staysHero").removeAttribute("src");
 const destinations=places.filter(p=>["CITY","DESTINATION","AREA"].includes(p.type)).sort((a,b)=>Number(b.featured)-Number(a.featured)||b.hotelCount-a.hotelCount).slice(0,8);
 el("staysDestinations").hidden=!renderCards("staysDestinationCards",destinations.length?destinations:places.slice(0,8),used,t("browseAction"));
 const groups=["SELECT","SIGNATURE","EXCELSIOR"].map(tier=>({tier,hotels:hotels.filter(h=>h.collectionTier===tier)})).filter(x=>x.hotels.length);
 el("staysCollectionCards").innerHTML=groups.map(({tier,hotels:items})=>{
  const key={SELECT:"collectionSelectBadge",SIGNATURE:"collectionSignatureBadge",EXCELSIOR:"collectionExcelsiorBadgeGold"}[tier],badge=safeImage(badges[key]);
  return '<article class="sj-card sh-collection">'+(badge?'<img src="'+esc(badge)+'" alt="SKANDI '+esc(tier)+' Collection">':'<h3>SKANDI '+esc(tier)+'</h3>')+'<button class="sj-button" type="button" data-stays-tier="'+esc(tier)+'">'+esc(t("browseAction"))+'</button></article>';
 }).join("");el("staysCollections").hidden=!groups.length;
 const selected=hotels.slice().sort((a,b)=>Number(b.featured||b.homepageFeatured)-Number(a.featured||a.homepageFeatured)).slice(0,8);
 el("staysSelected").hidden=!renderCards("staysHotelCards",selected,used,t("view"));
 const types=[...new Set(hotels.flatMap(h=>[h.propertyType,...list(h.tags)].map(text).filter(Boolean)))].sort((a,b)=>a.localeCompare(b)).slice(0,20);
 el("staysTypeCards").innerHTML=types.map(value=>'<button type="button" class="sj-button" data-stays-type="'+esc(value)+'">'+esc(value.replace(/_/g," "))+'</button>').join("");
 el("staysTypes").hidden=!types.length;
 const recent=list(page.recentHotelIds).map(id=>hotels.find(h=>h.id===id)).filter(Boolean).slice(0,4);
 el("staysRecently").hidden=!renderCards("staysRecentCards",recent,used,t("view"));
 el("staysContent").hidden=false;root.setAttribute("aria-busy","false");ready=true;labels();updateButtons();
}
function filteredPath(key,value){const url=new URL(listPath(),"https://www.skanditravels.com");url.searchParams.set(key,value);return url.pathname+url.search;}
root.addEventListener("click",e=>{const path=e.target.closest("[data-stays-path]"),tier=e.target.closest("[data-stays-tier]"),type=e.target.closest("[data-stays-type]");if(path)nav(path.dataset.staysPath);else if(tier)nav(filteredPath("collection",tier.dataset.staysTier));else if(type)nav(filteredPath("stayType",type.dataset.staysType));});
el("staysAll").addEventListener("click",()=>nav(listPath()));
el("staysClub").addEventListener("click",()=>nav(routes.club||"/skandi-club"));
el("staysBrowse").addEventListener("click",()=>nav(choice()?.path||listPath()));
el("staysQuery").addEventListener("input",renderChoices);
el("staysPlace").addEventListener("change",()=>{updateButtons();status.textContent=choice()&&!choice().available?t("unavailable"):"";});
el("staysRetry").addEventListener("click",()=>load(true));
field("children").addEventListener("change",()=>{const ages=[...el("staysChildAges").querySelectorAll("input")].map(x=>x.value);el("staysChildAges").innerHTML=Array.from({length:Math.max(0,Math.min(8,Number(field("children").value)||0))},(_,i)=>'<label>'+esc(t("age"))+' '+(i+1)+'<input type="number" min="0" max="17" value="'+esc(ages[i]||"")+'" required></label>').join("");});
field("checkInDate").min=new Date().toISOString().slice(0,10);
field("checkInDate").addEventListener("change",()=>{field("checkOutDate").min=field("checkInDate").value;});
form.addEventListener("submit",e=>{
 e.preventDefault();const item=choice();if(!item?.available||pending)return;
 const search=Object.fromEntries(new FormData(form)),ages=[...el("staysChildAges").querySelectorAll("input")].map(i=>Number(i.value));
 if(search.checkOutDate<=search.checkInDate||Number(search.rooms)>Number(search.adults)||Number(search.adults)+ages.length>9){status.textContent=t("dates");return;}
 const query=Object.fromEntries(new URL(item.path,"https://www.skanditravels.com").searchParams);
 request("HOTEL_SEARCH_RUN",{settings,query,...(item.hotelId?{hotelId:item.hotelId}:{}),search:{...search,childAges:ages,addFlights:false}},t("opening"));
});
window.addEventListener("message",e=>{
 if(e.source!==window.parent||e.data?.source!=="SKANDI_WIX_PARENT")return;
 const m=e.data,p=m.payload||{};
 if(m.type==="DESTINATION_BRIDGE_READY"&&!pending&&!ready){load();return;}
 if(["SKANDI_MASTER_CONFIG","CUSTOMER_SETTINGS_STATE","CUSTOMER_SETTINGS_SAVED"].includes(m.type)){
  const next=p.settings||p.state||p,changed=(next.language&&next.language!==settings.language)||(next.currency&&next.currency!==settings.currency);
  settings={language:next.language||settings.language,currency:next.currency||settings.currency};badges=p.brand?.assets?.badges||badges;labels();if(changed&&!pending&&ready)load();else if(ready)render();return;
 }
 if(m.requestId!==pending||!pending)return;
 if(m.type==="BOOKING_SEARCH_NAVIGATING"){clearTimeout(timer);return;}
 if(m.type==="HOTEL_SEARCH_PAGE_RESULT"){clearTimeout(timer);pending="";page=p.page||{};settings=p.settings||settings;routes=p.routes||routes;status.textContent="";render();}
 else if(m.type==="HOTEL_SEARCH_ERROR"||m.type==="HOTEL_DETAIL_ERROR"){clearTimeout(timer);pending="";status.textContent=p.message||t("error");el("staysRetry").hidden=false;root.setAttribute("aria-busy","false");updateButtons();}
});
labels();load();const bootstrap=setInterval(()=>{if(ready||!pending){clearInterval(bootstrap);return;}post("HOTEL_SEARCH_READY",{settings},pending)},1500);
})();