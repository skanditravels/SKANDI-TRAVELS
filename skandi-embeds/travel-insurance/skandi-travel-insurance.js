
(()=>{"use strict";
const SOURCE="SKANDI_INSURANCE_PAGE",PARENT="SKANDI_WIX_PARENT",VERSION="BACKEND-BASE-1.0-B011.3";
const $=id=>document.getElementById(id),esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
let DATA={configured:false,products:[],guidance:[],disclaimer:""};
function post(type,payload={}){window.parent.postMessage({source:SOURCE,type,payload,timestamp:new Date().toISOString()},"*")}
let pageLanguage=window.skandiMarket?.settings.language||"EN";
window.addEventListener("skandi:market-change",({detail})=>{
  if(pageLanguage===detail.language)return;
  pageLanguage=detail.language;
  post("INSURANCE_REFRESH",{language:pageLanguage,version:VERSION});
});
function combined(){return [...(DATA.products||[]).map(x=>({...x,_kind:"Product"})),...(DATA.guidance||[]).map(x=>({...x,_kind:"Guidance"}))]}
function renderSearch(){const q=String($("insuranceSearch").value||"").trim().toLowerCase();const all=combined(),rows=q?all.filter(x=>JSON.stringify(x).toLowerCase().includes(q)):all;$("liveResults").innerHTML=rows.length?rows.slice(0,40).map(x=>`<article class="live-product"><div class="live-meta">${esc(x._kind)}${x.market?` · ${esc(x.market)}`:""}</div><h4>${esc(x.title||"Travel insurance")}</h4><p>${esc(x.summary||x.excerpt||x.body||"")}</p>${x.provider?`<p class="neutral" style="margin-top:8px"><strong>Provider:</strong> ${esc(x.provider)}</p>`:""}${x.priceLabel?`<p class="neutral"><strong>Price:</strong> ${esc(x.priceLabel)}</p>`:""}<div class="live-links">${x.ipidUrl?`<a href="${esc(x.ipidUrl)}" target="_blank" rel="noopener">Product information</a>`:""}${x.termsUrl?`<a href="${esc(x.termsUrl)}" target="_blank" rel="noopener">Terms</a>`:""}</div></article>`).join(""):`<div class="live-status">No published insurance record matches this search.</div>`;const total=all.length;$("liveStatus").textContent=total?`${total} published insurance ${total===1?"record":"records"} available. Exact terms remain product specific.`:(DATA.disclaimer||"No canonical insurance product is currently published. Exact insurer, price and coverage are intentionally not invented.")}
$("insuranceSearch").addEventListener("input",renderSearch);$("insuranceSearch").addEventListener("keydown",e=>{if(e.key==="Enter")renderSearch()});$("insuranceSearchButton").onclick=renderSearch;document.querySelectorAll('[data-action="searchTrips"]').forEach(btn=>btn.onclick=()=>post("INSURANCE_SEARCH_TRIPS",{}));
window.addEventListener("message",e=>{let m=e.data;if(typeof m==="string"){try{m=JSON.parse(m)}catch(_){return}}if(!m||m.source!==PARENT)return;if(m.type==="INSURANCE_HOST_READY")post("INSURANCE_READY",{language:pageLanguage,version:VERSION});else if(m.type==="INSURANCE_LOADING")$("liveStatus").textContent="Loading published insurance information…";else if(m.type==="INSURANCE_DATA"){DATA=m.payload||DATA;renderSearch()}else if(m.type==="INSURANCE_ERROR")$("liveStatus").textContent=m.payload?.message||"Travel insurance information is unavailable."});
post("INSURANCE_READY",{language:pageLanguage,version:VERSION});
})();
