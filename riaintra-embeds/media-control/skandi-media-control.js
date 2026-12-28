
(function(){
"use strict";
const SOURCE="SKANDI_MEDIA_CONTROL";
const PARENT="SKANDI_WIX_PARENT";
const LEGACY_STORAGE_KEY="SKANDI_MM_VOY_MAGAZINE_STUDIO_V2";
const STORAGE_KEY="SKANDI_MEDIA_CONTROL_UI_V1";
const $=id=>document.getElementById(id);
const esc=v=>String(v??"").replace(/[&<>"']/g,s=>({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[s]));
const logoAssetValue=value=>{const source=String(value||"").trim();return source==="[LEAVE_PLACEHOLDER]"?"":source};
const arr=v=>Array.isArray(v)?v:String(v||"").split(",").map(x=>x.trim()).filter(Boolean);
const uid=p=>`${p}-${Date.now()}-${Math.random().toString(36).slice(2,7)}`;
function today(){return new Date().toISOString().slice(0,10)}
function post(type,payload={}){
  if(/^(?:VOY_ADMIN_SAVE_|VOY_BRAND_KIT_SAVE|VOY_DISTRIBUTION_KIT_SAVE|NEWSROOM_SAVE_|NEWSROOM_PUBLISH_POST|NEWSROOM_ARCHIVE_POST)/.test(type)){
    const requestId=`mc-save-${Date.now()}-${++saveSequence}`,panel=state.activePanel,key=actionKey(lastActionOrigin);
    payload={...payload,requestId};pendingActions.set(requestId,{type,panel,key,version:editVersions.get(panel)||0,campaignId:type==="VOY_ADMIN_SAVE_CAMPAIGN"?payload.campaign?.campaignId||"":"",pageId:type==="VOY_ADMIN_SAVE_PAGE"?payload.page?.pageId||"":"",issueId:type==="VOY_ADMIN_SAVE_PAGE"?payload.page?.issueId||"":""});
    if(lastActionOrigin?.isConnected){let slot=lastActionOrigin.parentElement?.querySelector(":scope > .mc-action-state");if(!slot){slot=document.createElement("span");slot.className="mc-action-state";slot.setAttribute("role","status");lastActionOrigin.insertAdjacentElement("afterend",slot)}slot.textContent="Saving…"}
  }
  window.parent.postMessage({source:SOURCE,type,payload,timestamp:new Date().toISOString()},"*");
}
const LIVE_REFRESH_MS=300000;
const EXPECTED_COLLECTIONS=["VoyIssues","VoyPages","VoyArticles","VoyAssets","VoyCampaigns","VoyApprovals","VoyCategories","VoyBanners","VoyTravelCards","VoyBrandKits","VoyQualityReports","VoyDistributionKits","VoyPrintPackages","VoyApiAttributions"];
let lastLiveRefreshAt=0;
function requestLiveRefresh(reason="manual"){
  lastLiveRefreshAt=Date.now();
  post("VOY_ADMIN_BOOTSTRAP",{reason,requestedAt:new Date().toISOString(),activePanel:state?.activePanel||"",expectedCollections:EXPECTED_COLLECTIONS});
}
function refreshAfterSave(reason="save"){
  window.setTimeout(()=>requestLiveRefresh(reason),900);
  window.setTimeout(()=>requestLiveRefresh(reason+"-confirm"),2600);
}
let lastActionOrigin=null;
const pendingActions=new Map();
const dirtyPanels=new Set(),editVersions=new Map();
let saveSequence=0;
function actionKey(button){if(!button)return "";for(const attr of ["data-action","data-save-web-plan","data-save-web-content","data-save-web-media","data-release-status"]){if(button.hasAttribute(attr))return attr+"="+button.getAttribute(attr)}return ""}
function findAction(key){if(!key)return null;const [attr,...parts]=key.split("=");const value=parts.join("=");return [...document.querySelectorAll("button["+attr+"]")].find(node=>node.getAttribute(attr)===value&&node.closest(".panel-view.active, .toolbar"))||null}
function actionError(message,key=""){const origin=(key?findAction(key):null)||(lastActionOrigin?.isConnected?lastActionOrigin:null);if(!origin||(origin.closest(".panel-view")&&!origin.closest(".panel-view.active"))){status(message,"bad");return}origin.parentElement?.querySelectorAll(":scope > .mc-action-state").forEach(el=>el.remove());let slot=origin.parentElement?.querySelector(":scope > .mc-inline-error");if(!slot){slot=document.createElement("span");slot.className="mc-inline-error";slot.setAttribute("role","alert");origin.insertAdjacentElement("afterend",slot)}slot.textContent=message}
function toast(msg,mode=""){if(mode==="bad")actionError(msg)}
function status(msg,mode=""){const el=$("statusLine");if(!el)return;const show=Boolean(msg)&&(mode==="bad"||mode==="warn");el.textContent=show?msg:"";el.hidden=!show;el.style.display=show?"block":"none";el.dataset.severity=mode||""}
function loadLocal(){try{const raw=localStorage.getItem(STORAGE_KEY)||localStorage.getItem(LEGACY_STORAGE_KEY)||"{}";const saved=JSON.parse(raw);return {activeModule:String(saved.activeModule||""),activePanel:String(saved.activePanel||""),selectedIssueId:String(saved.selectedIssueId||""),selectedPageId:String(saved.selectedPageId||""),selectedArticleId:String(saved.selectedArticleId||"")}}catch(_){return {}}}
function saveLocal(){try{const {activeModule,activePanel,selectedIssueId,selectedPageId,selectedArticleId}=state;localStorage.setItem(STORAGE_KEY,JSON.stringify({activeModule,activePanel,selectedIssueId,selectedPageId,selectedArticleId}))}catch(_){/* Preferences are optional; server data remains authoritative. */}}
const baseState={
  session:{}, voyLoaded:false, voyIssuesLoaded:false, voyArticlesLoaded:false, libraryLoaded:false, activeModule:"overview", activePanel:"controlhome", selectedIssueId:"", selectedPageId:"", selectedArticleId:"",
  issues:[], pages:[], articles:[], categories:[], banners:[], travelCards:[], assets:[], libraryAssets:[], assetResults:[],
  campaigns:[], campaignView:"marketing", campaignSaveNotice:"", adReport:{issueId:"",requestId:"",status:"idle",result:null,message:""}, editingCampaignId:"", editingAdCampaignId:"", approvals:[], connectors:{}, destinationResearch:null, seoResult:null, apiStatus:[],
  newsroomPosts:[], newsroomCategories:[], newsroomMedia:[], pressContacts:[], newsroomLoaded:false, editingPostId:"", newsChannel:"INTERNAL", newsChannelsReady:false, editingContactId:"",
  brandKit:{name:"SKANDI VOY",tone:"Premium, warm, practical and commercially sharp",fonts:"Montserrat / Tahoma",colors:"#022e64, #0b3a7a, #5FC7CF, #ffffff",requiredWords:"SKANDI Travels, curated, destination, experience",blockedWords:"cheap, guaranteed, best in the world",defaultCta:"Explore destination"},
  qualityResult:null, brandGuardResult:null, printQa:null, distributionKit:null, distributionKits:[],
  catalog:[], editorialSelection:{planPageKey:"",copyPageKey:"",copySectionId:"",copyFieldId:"",mediaPageKey:"",mediaSectionId:"",mediaSlotId:"",releasePageKey:""},
  editingCategoryId:"", editingBannerId:"", editingCardId:"", editingIssueId:"", editingWebContentId:"", editingWebMediaId:"", editingWebPlanId:""
};
let state={...baseState,...loadLocal()};
// One transient builder draft. Keep it separate from the confirmed issue pages
// so refresh, print and publication never treat an unsaved copy as persisted.
let builderDraft=null,builderWorking=null,builderSaveNotice="";
let reviewPaper="a4",voyPrintCleanup=null,revisionSequence=0;
let publicationHistory={issueId:"",status:"idle",message:"",requestId:"",requestedRevision:null,list:null,snapshot:null,pageNo:1};
let recoveryJob=null,publishJob=null,publishSequence=0,publicationRefreshRequired="";
const modules=[
  {id:"overview",title:"Overview",icon:"⌂",panels:["controlhome"]},
  {id:"website",title:"Website",icon:"▣",panels:["websiteeditor","webcontent","webmedia","siteplan"]},
  {id:"assets",title:"Asset Library",icon:"▧",panels:["assets"]},
  {id:"voy",title:"VOY Magazine",icon:"▤",panels:["dashboard","issues","builder","articles","workflow","categories","publicationhistory"]},
  {id:"newsroom",title:"Newsroom",icon:"✎",panels:["pressreleases","presscontacts"]},
  {id:"marketing",title:"Marketing",icon:"◇",panels:["campaign","banners","travelcards","emailstudio","brandkit"]},
  {id:"review",title:"Review & tools",icon:"✓",panels:["presentationmatrix","contentaudit","releasecenter","quality","printqa","distribution","research","api"]}
];
const panels=[
  ["controlhome","Overview","HOME"],["websiteeditor","Visual Website Editor","EDIT"],["dashboard","Studio Desk","F1"],["issues","Issues","F2"],["builder","Magazine Builder","F3"],["articles","Articles","F4"],["assets","Assets / Media","F5"],
  ["research","Destination Research","F6"],["campaign","Campaigns","F7"],["quality","Quality Lab","QA"],["brandkit","Brand Kit","BK"],["printqa","Print QA","PQ"],["publicationhistory","Publication history","REV"],["distribution","Distribution","DS"],["workflow","Workflow","F8"],["categories","Categories","F9"],["banners","Banners","F10"],["travelcards","Travel Cards","F11"],["api","API Connectors","F12"],
  ["pressreleases","Company News & Public Newsroom","PR"],["presscontacts","Press Contacts","PC"],["siteplan","Website Planner","WEB"],["webcontent","Page Copy","TXT"],["webmedia","Hero / Card Media","IMG"],
  ["presentationmatrix","Presentation Matrix","PM"],["contentaudit","Content Audit","CA"],["releasecenter","Release Center","RC"],["emailstudio","Email Template Studio","EM"],["filecontrol","File Control","FC"]
];
const templates=[
  {id:"cover",title:"VOY Cover",sub:"Masthead, lead stories and cover image",cls:"cover"},
  {id:"contents",title:"Contents",sub:"Issue sections, editor note and page index",cls:"spread"},
  {id:"brand-feature",title:"SKANDI Brand Feature",sub:"Brand story and signature promise",cls:"feature"},
  {id:"offers",title:"Offers",sub:"Four editable offer cards and pricing",cls:"spread"},
  {id:"section-opener",title:"Section Opener",sub:"Full-bleed destination chapter opener",cls:"cover"},
  {id:"feature",title:"Feature Story",sub:"Hero image and editorial columns",cls:"feature"},
  {id:"destination-grid",title:"Destination Grid",sub:"Four-place visual discovery layout",cls:"spread"},
  {id:"nightlife",title:"After Dark",sub:"Dark editorial nightlife feature",cls:"cover"},
  {id:"experiences",title:"Curated Experiences",sub:"Experience cards and editorial notes",cls:"spread"},
  {id:"travel-well",title:"Travel Well",sub:"Practical checklist and travel advice",cls:"feature"},
  {id:"airline-guide",title:"Airline Directory",sub:"All partner airlines, logos and journey roles",cls:"spread"},
  {id:"airline-profile",title:"Airline Profiles",sub:"Two detailed airline profiles per page",cls:"spread"},
  {id:"onboard-guide",title:"Onboard Guide",sub:"Cabin, meals, baggage and service",cls:"feature"},
  {id:"airport-guide",title:"Airport Guide",sub:"Airport logos, codes, terminals and transfers",cls:"spread"},
  {id:"route-map",title:"Route Map",sub:"Route directory and connection map",cls:"spread"},
  {id:"transfer-promise",title:"Transfer Promise",sub:"SKANDI transfer safety and service standards",cls:"feature"},
  {id:"signature-collection",title:"Signature Collection",sub:"Curated hotel and partner collection",cls:"feature"},
  {id:"back-cover",title:"Back Cover",sub:"Closing campaign and call to action",cls:"ad"},
  {id:"advertisement",title:"Full-page Advertisement",sub:"Labeled advertising creative and advertiser link",cls:"ad"},
  {id:"photo-essay",title:"Photo Essay",sub:"Image-led story with captions and credits",cls:"feature"},
  {id:"interview",title:"Interview",sub:"Portrait and question-and-answer blocks",cls:"feature"},
  {id:"culinary",title:"Food & Lifestyle",sub:"Local food, design and lifestyle features",cls:"feature"},
  {id:"itinerary",title:"Itinerary",sub:"Ordered day-by-day or stop-by-stop guide",cls:"spread"},
  {id:"spread-left",title:"Spread — Left",sub:"Even page; use the same panoramic hero as the following right page",cls:"spread"},
  {id:"spread-right",title:"Spread — Right",sub:"Odd page; use the same panoramic hero as the preceding left page",cls:"spread"}
];
const templateCopy={
  cover:["The Blue Issue","Dream deeper. Travel further.","Aegean light, Nordic calm and the journeys worth taking now."],
  contents:["Inside VOY","Your guide to this issue","Destinations, useful travel information and SKANDI recommendations."],
  "brand-feature":["Travel, the SKANDI way","Signature travels. Unforgettable moments.","Thoughtful planning, trusted support and journeys shaped around how you want to travel."],
  offers:["Selected for this issue","Curated journeys and seasonal offers","Prices and availability can be updated directly in each offer card."],
  "section-opener":["Where to now?","The Greece chapter","Four islands, one capital and a different shade of blue."],
  feature:["A Different Kind of Blue","Greece beyond the postcard","Slow mornings, clear water and stories shaped by place."],
  "destination-grid":["Greece, Four Ways","Find your version of the Aegean","Athens, Santorini, Crete and Rhodes each bring a different rhythm."],
  nightlife:["Golden Hour, After Dark","When the islands change pace","Sunset tables, small bars and evenings that stretch naturally."],
  experiences:["Worth the Detour","Experiences selected by SKANDI","The places, people and moments that make a journey memorable."],
  "travel-well":["Travel Light. Arrive Ready.","Practical details, clearly explained","A calm journey starts with the right information before departure."],
  "airline-guide":["The Airline Guide","Choose how you fly","Compare SKANDI partner airlines, cabin products and the details worth knowing before you book."],
  "airline-profile":["Airline Profiles","Compare before you book","Seat, baggage, meals, Wi-Fi, airport benefits and loyalty — airline by airline."],
  "onboard-guide":["On Board, Your Way","Cabin information and service","Meals, baggage, comfort and what to expect during the journey."],
  "airport-guide":["Airport Guide","From check-in to arrival","Terminal, transfer and airport information for the featured routes."],
  "route-map":["Across the Atlantic, Into the Aegean","Routes featured in this issue","New York to Copenhagen and Athens, with onward island connections."],
  "transfer-promise":["Always With SKANDI","The SKANDI Transfer Promise","Safety, comfort and care continue after the flight, whether the journey is operated by SKANDI or a contracted transfer partner."],
  "signature-collection":["The SKANDI Signature Collection","Places we would choose ourselves","Hotels, airlines and partners selected for character, quality and care."],
  "back-cover":["Your next story starts here.","Explore the journey with SKANDI","Signature Travels, Unforgettable Moments."],
  advertisement:["Full-page Advertisement","",""],
  "photo-essay":["Photo Essay","",""],
  interview:["Interview","",""],
  culinary:["Food & Lifestyle","",""],
  itinerary:["Itinerary","",""],
  "spread-left":["Spread — Left","",""],
  "spread-right":["Spread — Right","",""]
};

const BLOCK_SCHEMAS={
  contents:[["meta","Page label","text"],["targetPage","Target page number","number"],["title","Title","text"],["subtitle","Description","textarea"]],
  offers:[["meta","Badge / duration","text"],["title","Offer title","text"],["subtitle","Description","textarea"],["imageUrl","Image asset","text"],["price","Price","text"],["cta","CTA label","text"],["href","Booking URL","text"]],
  "destination-grid":[["title","Destination","text"],["meta","Best for","text"],["imageUrl","Image asset","text"],["subtitle","Introduction","textarea"],["stay","Stay","textarea"],["do","Do","textarea"],["eat","Eat","textarea"],["gettingThere","Getting there","textarea"]],
  nightlife:[["meta","Time / label","text"],["title","Stop title","text"],["body","Copy","textarea"]],
  experiences:[["meta","Number / location","text"],["title","Experience","text"],["subtitle","Description","textarea"],["imageUrl","Image asset","text"]],
  "travel-well":[["title","Heading","text"],["body","Advice","textarea"]],
  "airline-guide":[["title","Airline","text"],["subtitle","Journey role","text"],["logoUrl","Logo asset","text"],["secondaryLogoUrl","Second logo asset","text"],["meta","Cabins / alliance","text"],["cta","Profile label","text"]],
  "airline-profile":[["title","Airline","text"],["subtitle","Profile focus","text"],["logoUrl","Logo asset","text"],["secondaryLogoUrl","Second logo asset","text"],["meta","Cabins","text"],["body","Summary","textarea"],["seat","Seat & comfort","textarea"],["baggage","Baggage","textarea"],["food","Food & drink","textarea"],["wifi","Wi-Fi & power","textarea"],["airport","Airport benefits","textarea"],["loyalty","Loyalty","textarea"],["tip","VOY tip","textarea"],["booking","Know before you book","textarea"]],
  "onboard-guide":[["title","Cabin / service","text"],["subtitle","Subheading","text"],["body","Description","textarea"]],
  "airport-guide":[["code","IATA code","text"],["title","Airport name","text"],["location","Location","text"],["logoUrl","Airport logo asset","text"],["meta","Role label","text"],["role","Role","textarea"],["plan","Plan for","textarea"],["note","VOY note","textarea"]],
  "route-map":[["title","Route","text"],["subtitle","Description","text"],["meta","Type","text"]],
  "transfer-promise":[["title","Promise / standard","text"],["subtitle","Short label","text"],["body","Description","textarea"]],
  "signature-collection":[["title","Partner / stay","text"],["subtitle","Location / category","text"],["imageUrl","Image asset","text"],["meta","Collection label","text"]],
  advertisement:[["title","Advertiser / creative heading","text"],["subtitle","Advertiser copy","textarea"],["body","Terms or additional copy","textarea"],["logoUrl","Approved logo asset","text"],["cta","Advertiser action label","text"],["href","Advertiser URL","text"]],
  "photo-essay":[["title","Image title","text"],["imageUrl","Photo asset","text"],["imageAlt","Alternative text","text"],["caption","Caption","textarea"],["imageCredit","Photographer / credit","text"],["body","Story text","textarea"]],
  interview:[["title","Question","text"],["meta","Speaker / role","text"],["body","Answer","textarea"],["imageUrl","Optional portrait asset","text"],["imageCredit","Portrait credit","text"]],
  culinary:[["title","Place / dish / subject","text"],["meta","Location / category","text"],["imageUrl","Image asset","text"],["subtitle","Introduction","textarea"],["body","Editorial copy","textarea"],["tip","VOY tip","textarea"],["imageCredit","Image credit","text"]],
  itinerary:[["meta","Day / time / stop label","text"],["title","Stop title","text"],["location","Location","text"],["body","Suggested activity","textarea"],["gettingThere","Getting there","textarea"],["tip","VOY tip","textarea"],["imageUrl","Image asset","text"]]
};
function defaultBlocksForTemplate(template){
  const d={
    contents:[{meta:"04",title:"Offers Worth Leaving For",subtitle:"Curated journeys and seasonal offers."},{meta:"06",title:"A Different Kind of Blue",subtitle:"The Greece Issue feature."},{meta:"11",title:"The Airline Guide",subtitle:"Compare partner airlines and cabins."},{meta:"20",title:"Airport Guide",subtitle:"Gateways used in this issue."}],
    offers:[{meta:"Featured · 7 nights",title:"Athens & the Aegean",subtitle:"A city stay followed by unhurried island days.",price:"From $2,195",imageUrl:""},{meta:"5 nights",title:"Santorini, Unhurried",subtitle:"Caldera views and an easier island escape.",price:"From $2,495",imageUrl:""},{meta:"City break",title:"Copenhagen Design Weekend",subtitle:"A central design hotel and a curated city guide.",price:"From $1,795",imageUrl:""},{meta:"8 nights",title:"Crete, Slowly",subtitle:"A longer island stay with selected seaside hotel.",price:"From $2,395",imageUrl:""}],
    "destination-grid":[{title:"Santorini",meta:"For the romantics",subtitle:"White villages, caldera views and evenings designed for two.",imageUrl:"",stay:"",do:"",eat:"",gettingThere:""},{title:"Crete",meta:"For the explorers",subtitle:"Beaches, food, mountains, cities and history.",imageUrl:"",stay:"",do:"",eat:"",gettingThere:""},{title:"Mykonos",meta:"For the free spirits",subtitle:"Beach days, sunset and a famously social night scene.",imageUrl:"",stay:"",do:"",eat:"",gettingThere:""},{title:"Skiathos",meta:"For the beach lovers",subtitle:"Pine-covered hills and clear-water beaches.",imageUrl:"",stay:"",do:"",eat:"",gettingThere:""}],
    nightlife:[{meta:"18:30",title:"Find the higher view",body:"Choose a terrace where the city or island remains the main event."},{meta:"20:15",title:"Let sunset move past you",body:"Stay after the last light for the softer blue hour."},{meta:"22:00",title:"Order for the table",body:"Share a few dishes at a time and leave room for the house suggestion."}],
    experiences:[{meta:"01 · Santorini",title:"Sail the Caldera",subtitle:"See the island as it was first approached: from the water.",imageUrl:""},{meta:"02 · Athens",title:"Market to Table",subtitle:"Begin among produce stalls and turn the morning’s finds into lunch.",imageUrl:""},{meta:"03 · Crete",title:"Take the Long Road South",subtitle:"Cross the island slowly, stopping for mountain air and a swim.",imageUrl:""}],
    "travel-well":[{title:"Before you leave",body:"Save documents offline. Keep first-night essentials in your cabin bag. Pre-book the arrival transfer."},{title:"At the airport",body:"Build in time, refill water after security and keep medication and chargers within reach."},{title:"In the air",body:"Set your watch to local time, hydrate and prioritize rest."},{title:"On arrival",body:"Keep the first afternoon open and let one local recommendation reshape the itinerary."}],
    "airline-guide":[],
    "airline-profile":[],
    "onboard-guide":[{title:"Economy",subtitle:"The considered essentials",body:"A practical seat and the airline’s standard onboard service; inclusions depend on fare."},{title:"Premium",subtitle:"More room for the journey",body:"Additional space and enhanced service on selected routes and aircraft."},{title:"Business",subtitle:"Rest, privacy and time",body:"Priority services and a more complete seating and dining experience where offered."}],
    "airport-guide":[],
    "route-map":[{title:"JFK → ATH",subtitle:"New York to Athens · Greece gateway",meta:"Transatlantic"},{title:"EWR → CPH",subtitle:"Newark to Copenhagen · Nordic gateway",meta:"Transatlantic"},{title:"ATH → JTR",subtitle:"Athens to Santorini · Island connection",meta:"Onward"},{title:"ATH → HER",subtitle:"Athens to Heraklion · Crete connection",meta:"Onward"},{title:"ATH → RHO",subtitle:"Athens to Rhodes · Island connection",meta:"Onward"}],
    "transfer-promise":[{title:"Seatbelts at Every Seat",subtitle:"Vehicle safety",body:"Every coach is equipped with operational passenger seatbelts."},{title:"DOT / Regulatory Compliance",subtitle:"Vehicle safety",body:"Vehicles follow applicable operating and inspection requirements."},{title:"Rest & Break Standards",subtitle:"Driver standards",body:"Driver schedules are planned around regulated rest and break requirements."},{title:"Screening & Testing",subtitle:"Driver standards",body:"Contracted operating standards include required screening and testing protocols."}],
    "signature-collection":[{title:"Sense of place",subtitle:"01",meta:"Signature principle"},{title:"Considered comfort",subtitle:"02",meta:"Signature principle"},{title:"Local character",subtitle:"03",meta:"Signature principle"},{title:"Care throughout",subtitle:"04",meta:"Signature principle"}]
  };
  return JSON.parse(JSON.stringify(d[template]||[]));
}
const VOY_AIRLINE_PARTNERS=[
  {title:"SAS Scandinavian Airlines",subtitle:"Scandinavian network",logoUrl:"[LEAVE_PLACEHOLDER]",meta:"Economy · Premium · Business",body:"Nordic gateways, European connections and transatlantic travel.",seat:"Add route and aircraft-specific seat information.",baggage:"Show the allowance attached to the fare being compared.",food:"Show what is included by cabin, fare and flight length.",wifi:"Show availability and whether access is free or paid.",airport:"Show Fast Track, priority boarding and lounge eligibility.",loyalty:"EuroBonus · SkyTeam",tip:"Compare the cabin with the fare family.",booking:"Confirm the operating carrier and aircraft."},
  {title:"Norwegian",subtitle:"Nordic short-haul / leisure network",logoUrl:"[LEAVE_PLACEHOLDER]",meta:"Fare-family cabin product",body:"A value-led Nordic network where the final fare depends heavily on selected extras.",seat:"Compare standard and extra-legroom seats.",baggage:"Compare cabin and checked-bag inclusions by fare.",food:"Show included versus pre-order or buy-on-board options.",wifi:"Show aircraft-specific connectivity.",airport:"Show priority services where included.",loyalty:"Add current loyalty earning and benefits.",tip:"Compare final price after bags and seat selection.",booking:"Fare inclusions matter more than headline price."},
  {title:"Norse Atlantic Airways",subtitle:"Transatlantic partner",logoUrl:"[LEAVE_PLACEHOLDER]",meta:"Economy · Premium",body:"Long-haul value across the Atlantic with a distinct Premium cabin.",seat:"Add pitch, width and recline for each cabin.",baggage:"Show exactly which bags are included in each fare.",food:"Show meal inclusion and optional purchase rules.",wifi:"Add current connectivity availability.",airport:"Show priority benefits attached to Premium or fare type.",loyalty:"Add current program details if applicable.",tip:"Compare Premium when Economy extras narrow the price gap.",booking:"Show add-on costs before comparing total fare value."},
  {title:"American Airlines",subtitle:"U.S. partner",logoUrl:"[LEAVE_PLACEHOLDER]",meta:"Economy · Premium Economy · Business",body:"A major U.S. network with several cabin and fare layers.",seat:"Add aircraft-specific seat and lie-flat information.",baggage:"Show allowance by cabin and fare.",food:"Show route-specific meal and beverage service.",wifi:"Show aircraft-specific Wi-Fi pricing or inclusion.",airport:"Show priority check-in, security, boarding and lounge eligibility.",loyalty:"AAdvantage · oneworld",tip:"Aircraft type can materially change the premium-seat experience.",booking:"Codeshare flight numbers do not guarantee an American-operated aircraft."},
  {title:"Delta Air Lines",subtitle:"U.S. partner",logoUrl:"[LEAVE_PLACEHOLDER]",meta:"Main · Comfort · Premium Select · Delta One",body:"Separate extra-legroom Economy, true Premium Economy and lie-flat products clearly.",seat:"Show the practical difference between each seat product.",baggage:"Show fare-level baggage inclusions.",food:"Show meal and beverage differences by cabin.",wifi:"Show current Wi-Fi eligibility by aircraft and membership requirements.",airport:"Show priority and lounge rules by cabin, status and fare.",loyalty:"SkyMiles · SkyTeam",tip:"Do not confuse extra-legroom Economy with Premium Economy.",booking:"Check both marketing and operating carrier."},
  {title:"United Airlines",subtitle:"U.S. partner",logoUrl:"[LEAVE_PLACEHOLDER]",meta:"Economy · Economy Plus · Premium Plus · Polaris",body:"A broad U.S. network with multiple comfort steps on long-haul routes.",seat:"Add aircraft-specific seat, recline and bed information.",baggage:"Show cabin and fare baggage differences.",food:"Show meal inclusions by route and cabin.",wifi:"Show current aircraft and route availability.",airport:"Show priority and lounge eligibility.",loyalty:"MileagePlus · Star Alliance",tip:"A protected one-ticket connection can matter as much as fare.",booking:"Check whether every sector is United-operated."},
  {title:"JetBlue",subtitle:"U.S. partner",logoUrl:"[LEAVE_PLACEHOLDER]",meta:"Core · EvenMore · Mint where offered",body:"Seat choice, connectivity and aircraft matter when comparing JetBlue products.",seat:"Add pitch and premium-seat configuration by aircraft.",baggage:"Show fare-specific carry-on and checked-bag rules.",food:"Show complimentary versus premium dining service.",wifi:"Show current onboard connectivity.",airport:"Show priority and lounge benefits where applicable.",loyalty:"TrueBlue",tip:"Compare the exact aircraft when choosing a premium transatlantic seat.",booking:"Premium products may not be available on every route."},
  {title:"Thai Airways International",subtitle:"Thailand & long-haul partner",logoUrl:"[LEAVE_PLACEHOLDER]",meta:"Economy · Business · First where offered",body:"Aircraft type is particularly important when comparing long-haul cabin layouts.",seat:"Add seat and bed information by aircraft.",baggage:"Show cabin and fare baggage allowances.",food:"Show long-haul dining and special-meal options.",wifi:"Show aircraft-specific connectivity.",airport:"Show lounge, priority and transfer benefits.",loyalty:"Royal Orchid Plus · Star Alliance",tip:"Check the scheduled aircraft before choosing a premium seat.",booking:"Aircraft swaps can change the cabin product."},
  {title:"AEGEAN Airlines",subtitle:"Greece & regional partner",logoUrl:"[LEAVE_PLACEHOLDER]",meta:"Economy · Business",body:"A key Athens and Greek-island connection partner.",seat:"Explain standard seating versus European Business personal-space treatment.",baggage:"Show baggage by fare family and cabin.",food:"Show route-specific meal and beverage service.",wifi:"Show connectivity on equipped aircraft.",airport:"Show lounge and priority benefits.",loyalty:"Miles+Bonus · Star Alliance",tip:"For Athens connections, compare the whole journey rather than only the short sector.",booking:"Separate tickets can change baggage and connection protection."},
  {title:"Icelandair",subtitle:"North Atlantic partner",logoUrl:"[LEAVE_PLACEHOLDER]",meta:"Economy · Saga Premium",body:"Explain the premium front-cabin experience without implying a lie-flat long-haul Business product.",seat:"Add seat pitch, width and recline.",baggage:"Show fare-specific baggage.",food:"Show included and optional dining.",wifi:"Show aircraft-specific connectivity.",airport:"Show priority and lounge eligibility.",loyalty:"Saga Club",tip:"Compare actual seat specification rather than cabin names alone.",booking:"Connection and stopover structure can matter as much as cabin."},
  {title:"Iberia",subtitle:"Spain & Europe partner",logoUrl:"[LEAVE_PLACEHOLDER]",meta:"Economy · Premium Economy · Business",body:"A useful Madrid gateway with a clear long-haul cabin progression.",seat:"Add aircraft-specific pitch, width and lie-flat information.",baggage:"Show fare and cabin allowances.",food:"Show onboard dining by cabin and route.",wifi:"Show aircraft-specific Wi-Fi.",airport:"Show priority and lounge eligibility.",loyalty:"Iberia Plus / Avios · oneworld",tip:"Protected Madrid connections can add value beyond the headline fare.",booking:"Check which airline operates codeshare sectors."},
  {title:"Bangkok Airways",subtitle:"Thailand regional partner",logoUrl:"[LEAVE_PLACEHOLDER]",meta:"Regional cabin products by aircraft",body:"A regional and island connection partner where convenience and included services matter.",seat:"Add aircraft-specific seating.",baggage:"Show fare and cabin baggage.",food:"Show included service by route.",wifi:"Show current availability where applicable.",airport:"Show lounge and priority benefits available to the booked fare.",loyalty:"FlyerBonus",tip:"On short sectors, baggage and connection convenience can outweigh a small fare difference.",booking:"Check through-ticket baggage and connection handling."},
  {title:"Alaska Airlines & Hawaiian Airlines",subtitle:"Combined SKANDI partner group",logoUrl:"[LEAVE_PLACEHOLDER]",secondaryLogoUrl:"[LEAVE_PLACEHOLDER]",meta:"Products depend on operating brand",body:"Keep both operating brands visible because the passenger experience differs by operator and aircraft.",seat:"Split seat information by operating airline and aircraft.",baggage:"Show rules attached to the operating airline and ticket.",food:"Separate Alaska and Hawaiian service where it differs.",wifi:"Show aircraft-specific connectivity for each brand.",airport:"Show benefits that apply to the operating brand and fare.",loyalty:"Add current group loyalty structure and benefits.",tip:"Never collapse the onboard product into one generic experience.",booking:"Display both marketing and operating carrier prominently."},
  {title:"Finnair",subtitle:"Finland & long-haul partner",logoUrl:"[LEAVE_PLACEHOLDER]",meta:"Economy · Premium Economy · Business",body:"A Nordic long-haul option with distinct Premium Economy and Business products.",seat:"Add pitch, width and premium-seat / bed information.",baggage:"Show cabin and fare allowance.",food:"Show dining by cabin and flight length.",wifi:"Show aircraft and route availability.",airport:"Show priority and lounge eligibility.",loyalty:"Finnair Plus · oneworld",tip:"Compare Premium Economy and Business against flight duration and departure time.",booking:"Check aircraft and operating carrier before describing the seat."}
];
function currentVoyBlueprint(issueId){
  const p=(template,pageNo,overrides={})=>({...makeTemplatePage(templates.find(t=>t.id===template)||templates[0],pageNo-1,issueId),pageNo,...overrides,blocks:overrides.blocks||defaultBlocksForTemplate(template)});
  const profilePairs=[];for(let i=0;i<VOY_AIRLINE_PARTNERS.length;i+=2)profilePairs.push(VOY_AIRLINE_PARTNERS.slice(i,i+2));
  return [
    p("cover",1,{kicker:"The Greece Issue",title:"A Different Kind of Blue",deck:"Crete, Santorini and the Greek islands through the SKANDI lens.",imageUrl:"https://static.wixstatic.com/media/394052_df1cdfcfeb434cd1aa47ee47949309f3~mv2.png",blocks:[{title:"The Mediterranean’s remarkable new hotels"},{title:"New York's Lower Manhattan — restaurants not to miss"},{title:"A calmer way across the Atlantic"}]}),
    p("contents",2,{kicker:"Issue 01 · Summer 2026",title:"In this issue.",deck:"The Greece Issue",blocks:defaultBlocksForTemplate("contents")}),
    p("brand-feature",3,{kicker:"Travel, the SKANDI way",title:"Signature Travels. Unforgettable Moments.",deck:"Carefully selected flights, stays, transfers and experiences.",imageUrl:"https://images.unsplash.com/photo-1533104816931-20fa691ff6ca?auto=format&fit=crop&w=1800&q=90"}),
    p("offers",4,{kicker:"Curated by SKANDI",title:"Offers worth leaving for.",deck:"Four journeys selected for VOY readers.",blocks:defaultBlocksForTemplate("offers")}),
    p("section-opener",5,{kicker:"Journeys begin with a question",title:"Where to now?",deck:"Follow the light from Athens to the islands, choosing fewer stops, longer stays and room for the unexpected.",destination:"Crete · Santorini · Athens · Mykonos",imageUrl:"https://images.unsplash.com/photo-1533104816931-20fa691ff6ca?auto=format&fit=crop&w=1800&q=90"}),
    p("feature",6,{kicker:"The Greece Issue",title:"A Different Kind of Blue",deck:"Fall in love in Santorini. Swim the waters of Crete. Dance until sunrise in Mykonos.",body:"Some places you visit. Greece gets under your skin.\n\nMaybe yours begins in Santorini, where whitewashed villages tumble towards the Aegean and evenings seem designed for two.\n\nHead south to Crete for beaches, mountain villages, ancient ruins, olive groves and tavernas where dinner runs long.\n\nThen there’s Mykonos: glamorous, free-spirited and famously social after dark.\n\nCome as a couple. Come with friends. Come to celebrate. Come to disappear for a while. You just have to find your shade of blue.",imageUrl:"https://images.unsplash.com/photo-1533105079780-92b9be482077?auto=format&fit=crop&w=1800&q=90"}),
    p("destination-grid",7,{kicker:"Four distinct moods",title:"Find your shade of Greece",deck:"Four islands. Four moods. Four very different reasons to pack your bags.",blocks:defaultBlocksForTemplate("destination-grid")}),
    p("nightlife",8,{kicker:"An evening in three acts",title:"Golden Hour, After Dark",deck:"The Greek evening rewards a slower clock: one view, one drink and a table chosen without hurry.",imageUrl:"https://images.unsplash.com/photo-1570077188670-e3a8d69ac5ff?auto=format&fit=crop&w=1400&q=90",blocks:defaultBlocksForTemplate("nightlife")}),
    p("experiences",9,{kicker:"Three stories to bring home",title:"Worth the Detour",deck:"The experiences we remember tend to be simple: a boat, a table, a road — and the right person showing the way.",blocks:defaultBlocksForTemplate("experiences")}),
    p("travel-well",10,{kicker:"A calmer way to go",title:"Travel Light. Arrive Ready.",deck:"A few considered choices can make the journey feel like part of the holiday.",blocks:defaultBlocksForTemplate("travel-well")}),
    p("airline-guide",11,{kicker:"Choose how you fly",title:"The Airline Guide",deck:"Meet the airline partners behind a SKANDI journey and compare what matters before choosing a fare.",body:"Look for ‘operated by’ when comparing the onboard product. Cabin does not always equal fare: baggage, flexibility, seat selection and lounge benefits may differ within the same cabin.",blocks:VOY_AIRLINE_PARTNERS.map((a,i)=>({title:a.title,subtitle:a.subtitle,logoUrl:a.logoUrl,secondaryLogoUrl:a.secondaryLogoUrl||"",meta:a.meta,cta:`Profile ${String(i+1).padStart(2,"0")}`}))}),
    ...profilePairs.map((pair,i)=>p("airline-profile",12+i,{kicker:"Compare before you book",title:"Airline Profiles",deck:"Look beyond the headline fare. Seat, bags, meals, Wi-Fi, lounge access and flexibility can change the real value of a ticket.",blocks:pair})),
    p("onboard-guide",19,{kicker:"Comfort at every altitude",title:"On Board, Your Way",deck:"Understand the broad cabin choices, then confirm the exact product on your booking.",imageUrl:"https://images.unsplash.com/photo-1540339832862-474599807836?auto=format&fit=crop&w=1300&q=90",blocks:defaultBlocksForTemplate("onboard-guide")}),
    p("airport-guide",20,{kicker:"From curb to coast",title:"Airport Guide",deck:"The main gateways used throughout this issue, with practical notes for each departure, connection and arrival.",blocks:[
      {code:"JFK",title:"John F. Kennedy International Airport",location:"New York · United States",logoUrl:"[LEAVE_PLACEHOLDER]",meta:"Departure",role:"Primary transatlantic departure gateway.",plan:"Security, terminal navigation and possible traffic delays.",note:"Confirm airline and terminal before leaving for the airport."},
      {code:"EWR",title:"Newark Liberty International Airport",location:"Newark · United States",logoUrl:"",meta:"Departure",role:"New York-area gateway for transatlantic and Nordic journeys.",plan:"Allow time for the correct terminal and check-in area.",note:"Use the airport code, not only ‘New York’, when arranging transport."},
      {code:"ATH",title:"Athens International Airport",location:"Athens · Greece",logoUrl:"",meta:"Gateway",role:"Main international gateway and island-connection point.",plan:"Connection time and the correct onward departure area.",note:"Keep the next boarding pass and baggage receipt easy to reach."},
      {code:"JTR",title:"Santorini Airport",location:"Santorini · Greece",logoUrl:"",meta:"Island",role:"Compact island arrival for Santorini stays.",plan:"Pre-arranged transfer during busy periods.",note:"Keep accommodation and transfer contact available offline."},
      {code:"HER",title:"Heraklion International Airport",location:"Crete · Greece",logoUrl:"",meta:"Island",role:"Gateway for central and eastern Crete itineraries.",plan:"Road transfer between airport and resort area.",note:"Match the arrival airport to the part of Crete where you are staying."},
      {code:"RHO",title:"Rhodes International Airport",location:"Rhodes · Greece",logoUrl:"",meta:"Island",role:"Arrival gateway for Rhodes town and coastal stays.",plan:"The onward journey to the old town or resort area.",note:"Confirm the transfer meeting point in your SKANDI documents."}
    ]}),
    p("route-map",21,{kicker:"Issue 01 route guide",title:"Across the Atlantic, Into the Aegean",deck:"An illustrated view of the gateways and connections featured in this Greece issue.",blocks:defaultBlocksForTemplate("route-map")}),
    p("transfer-promise",22,{kicker:"The SKANDI Transfer Promise",title:"Always With SKANDI.",deck:"When you step off the airplane, safety, comfort and peace of mind remain part of the journey.",body:"These standards apply to SKANDI-operated transfers and the contracted operators selected for our journeys.",blocks:defaultBlocksForTemplate("transfer-promise")}),
    p("signature-collection",23,{kicker:"Selected with purpose",title:"The SKANDI Signature Collection",deck:"Stays, routes and local partners chosen for character, comfort and a genuine sense of place.",imageUrl:"https://images.unsplash.com/photo-1571896349842-33c89424de2d?auto=format&fit=crop&w=1800&q=90",blocks:defaultBlocksForTemplate("signature-collection")}),
    p("back-cover",24,{kicker:"VOY · By SKANDI",title:"Your next story starts here.",deck:"Explore considered journeys, selected stays and experiences shaped around the way you want to travel.",ctaLabel:"Scan to explore",ctaPath:"/",backgroundColor:"#022e64",textColor:"#ffffff",accentColor:"#5fc7cf"})
  ];
}
function renderBlockEditor(p={}){
  const blocks=parseBlocks(p.blocks);const schema=BLOCK_SCHEMAS[p.template]||[["meta","Label / meta","text"],["title","Title","text"],["subtitle","Subtitle","textarea"],["body","Body","textarea"],["imageUrl","Image asset","text"],["logoUrl","Logo asset","text"],["price","Price","text"],["cta","CTA","text"]];
  const fields=(b,i)=>schema.map(([key,label,type])=>`<div class="field ${type==="textarea"?"full":""}"><label class="label">${esc(label)}</label>${type==="textarea"?`<textarea data-block-index="${i}" data-block-field="${esc(key)}">${esc(b[key]||"")}</textarea>`:`<input class="input" type="${type==="number"?"number":"text"}" ${type==="number"?'min="1" step="1"':""} data-block-index="${i}" data-block-field="${esc(key)}" value="${esc(b[key]??"")}">`}</div>`).join("");
  return `<div class="mm-block-editor"><div class="mm-block-toolbar"><strong>Structured ${esc(templates.find(t=>t.id===p.template)?.title||"page")} content</strong><button type="button" class="btn primary" data-action="add-block">Add item</button></div><div class="mm-block-list">${blocks.length?blocks.map((b,i)=>`<article class="mm-block-item"><div class="mm-block-head"><b>Item ${i+1}</b><div class="mm-block-actions"><button type="button" class="btn" data-block-move="up" data-block-index-action="${i}">↑</button><button type="button" class="btn" data-block-move="down" data-block-index-action="${i}">↓</button><button type="button" class="btn bad" data-block-remove="${i}">Remove</button></div></div><div class="mm-block-fields">${fields(b,i)}</div></article>`).join(""):`<div class="empty">No structured items on this page. Add an item or load the template defaults.</div>`}</div></div>`;
}
function collectVisualBlocks(){
  const source=$("pageBlocks");if(source?.dataset.sourceEdited==="true")return null;
  const nodes=[...document.querySelectorAll("[data-block-field]")];if(!nodes.length)return null;
  const original=parseBlocks(source?.value||currentPage()?.blocks),blocks=[];
  for(const node of nodes){const i=Number(node.dataset.blockIndex);if(!blocks[i])blocks[i]={...original[i]};const value=node.value.trim();blocks[i][node.dataset.blockField]=node.type==="number"&&value!==""?Number(value):value}
  return blocks.filter(Boolean);
}

function makeTemplatePage(template,index,issueId){
  const copy=templateCopy[template.id]||[template.title,template.sub,"Start writing here."];
  const dark=["cover","section-opener","nightlife","back-cover","advertisement","spread-left","spread-right"].includes(template.id);
  const newEditorial=["advertisement","photo-essay","interview","culinary","itinerary","spread-left","spread-right"].includes(template.id);
  return {pageId:uid("PAGE"),issueId,pageNo:index+1,template:template.id,status:"DRAFT",category:"VOY Magazine",kicker:newEditorial?"":"VOY by SKANDI",title:copy[0],deck:copy[1],body:copy[2],imageUrl:"",secondaryImageUrl:"",imageCredit:"",imageFit:"cover",imagePosition:"center center",destination:"",ctaLabel:newEditorial?"":template.id==="back-cover"?"Explore SKANDI":"Explore more",ctaPath:newEditorial?"":"/",backgroundColor:dark?"#07162c":"#ffffff",textColor:dark?"#ffffff":"#103154",accentColor:"#4dcad6",headingFont:"Montserrat",bodyFont:"Inter",footerText:"VOY by SKANDI · skanditravels.com",blocks:defaultBlocksForTemplate(template.id),seoNotes:"",updatedAt:new Date().toISOString()};
}
function init(){
  const legacy={management:"voy",production:"voy",contacts:"newsroom",reports:"review",tools:"review",nonadmin:"voy",chargebrite:"marketing",governance:"review",communications:"marketing",circulation:"review"};
  state.activeModule=legacy[state.activeModule]||state.activeModule;
  if(!modules.some(m=>m.id===state.activeModule))state.activeModule="overview";
  const activeModule=modules.find(m=>m.id===state.activeModule)||modules[0];
  if(!activeModule.panels.includes(state.activePanel))state.activePanel=activeModule.panels[0];
  renderModules(); renderNav(); renderShell(); setInterval(()=>{const c=$("clock");if(c)c.textContent=new Date().toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"})},1000);
  post("MEDIA_CONTROL_READY",{workspace:"media-control-full",version:"V12-2026.10.14-FULL-EDITORIAL-STUDIO"});
  post("MEDIA_CONTROL_CATALOG_REQUEST",{});
  post("NEWSROOM_ADMIN_READY",{workspace:"voy-magazine-manager"});
  window.parent.postMessage({source:"SKANDI_INTERNAL_CHROME",type:"INTERNAL_CHROME_READY",payload:{pagePath:location.pathname},timestamp:new Date().toISOString()},"*");
  requestLiveRefresh("page-load");
  setInterval(()=>requestLiveRefresh("auto-5-minute-field-refresh"),LIVE_REFRESH_MS);
  window.addEventListener("pageshow",()=>requestLiveRefresh("page-show"));
  document.addEventListener("visibilitychange",()=>{if(!document.hidden&&Date.now()-lastLiveRefreshAt>LIVE_REFRESH_MS)requestLiveRefresh("visible-after-idle")});
  status("");
}
function renderModules(){
  const host=$("mmModules");if(!host)return;
  host.hidden=Boolean($("mcMenuSearch")?.value.trim());
  host.innerHTML=modules.map(m=>`<button class="mm-module ${state.activeModule===m.id?"active":""}" type="button" data-module="${m.id}" ${state.activeModule===m.id?'aria-current="page"':""}><span class="mc-module-icon" aria-hidden="true">${esc(m.icon)}</span><span>${esc(m.title)}</span></button>`).join("");
  const module=modules.find(m=>m.id===state.activeModule)||modules[0];
  const panel=panels.find(p=>p[0]===state.activePanel);
  if($("mmBreadcrumb"))$("mmBreadcrumb").textContent=module.id==="overview"?"MEDIA CONTROL":`MEDIA CONTROL / ${module.title.toUpperCase()}`;
  if($("mmPageTitle"))$("mmPageTitle").textContent=panel?.[1]||"Overview";
  const search=$("globalQuery"),toolbar=document.querySelector(".mc-toolbar"),preview=toolbar?.querySelector('[data-action="public-preview"]');
  const searchable=["issues","articles"].includes(state.activePanel);if(toolbar)toolbar.hidden=!searchable&&module.id!=="voy";if(search){search.hidden=!searchable;search.placeholder=state.activePanel==="issues"?"Search issues":"Search articles";search.setAttribute("aria-label",search.placeholder)}const label=toolbar?.querySelector(".mc-search-label");if(label)label.hidden=!searchable;if(preview)preview.hidden=module.id!=="voy";
}
function renderNav(){
  const query=String($("mcMenuSearch")?.value||"").trim().toLocaleLowerCase();
  if(query){
    const results=modules.flatMap(module=>module.panels.map(id=>({module,panel:panels.find(p=>p[0]===id)}))).filter(({module,panel})=>panel&&`${module.title} ${panel[1]}`.toLocaleLowerCase().includes(query));
    $("nav").innerHTML=`<div class="mc-subnav-heading">SEARCH RESULTS</div>`+(results.length?results.map(({module,panel})=>`<button type="button" class="nav-btn" data-panel="${esc(panel[0])}"><span>${esc(panel[1])}<small>${esc(module.title)}</small></span></button>`).join(""):'<p class="mc-menu-empty">No workspaces match your search.</p>');
    renderModules();return;
  }
  const module=modules.find(m=>m.id===state.activeModule)||modules[0];
  $("nav").innerHTML=module.panels.length>1?`<div class="mc-subnav-heading">${esc(module.title)}</div>`+module.panels.map(id=>panels.find(p=>p[0]===id)).filter(Boolean).map(p=>`<button type="button" class="nav-btn ${state.activePanel===p[0]?"active":""}" data-panel="${p[0]}" ${state.activePanel===p[0]?'aria-current="page"':""}><span>${esc(p[1])}</span></button>`).join(""):"";
  renderModules();
}
function renderShell(){
  const content=$("content");
  content.innerHTML=panels.map(p=>`<section class="panel-view ${state.activePanel===p[0]?"active":""}" id="panel-${p[0]}"></section>`).join("");
  renderAll();
}
function renderAll(){
  renderNav();
  const views={controlhome:renderControlHome,dashboard:renderDashboard,issues:renderIssues,builder:renderBuilder,articles:renderArticles,assets:renderAssets,research:renderResearch,campaign:renderCampaign,quality:renderQualityLab,brandkit:renderBrandKit,printqa:renderPrintQa,publicationhistory:renderPublicationHistory,distribution:renderDistribution,workflow:renderWorkflow,categories:renderCategories,banners:renderBanners,travelcards:renderTravelCards,api:renderApi,pressreleases:renderPressReleases,presscontacts:renderPressContacts,siteplan:renderSitePlanner,webcontent:renderWebContent,webmedia:renderWebMedia,presentationmatrix:renderPresentationMatrix,contentaudit:renderContentAudit,releasecenter:renderReleaseCenter};
  Object.entries(views).forEach(([id,render])=>{if(!dirtyPanels.has(id))render()});
  saveLocal();window.SKANDIFileControl?.mount(state.activePanel==="filecontrol");window.SKANDIEmailStudioHostMount?.();window.SKANDIWebsiteStudioMount?.({pages:state.catalog,assets:state.libraryAssets});
}
function setPanel(panel){
  if(!panels.some(p=>p[0]===panel))return;
  const menuWasOpen=document.body.classList.contains("mobile-drawer-open");
  const current=modules.find(m=>m.id===state.activeModule);
  if(!current?.panels.includes(panel)){
    state.activeModule=modules.find(m=>m.panels.includes(panel))?.id||"overview";
  }
  state.activePanel=panel;
  closeMobileMenu();
  document.querySelectorAll(".panel-view").forEach(v=>v.classList.toggle("active",v.id===`panel-${panel}`));
  renderAll();
  if(menuWasOpen)$("mmPageTitle")?.focus();
  post("VOY_ADMIN_PANEL_CHANGED",{panel});
}
function setModule(moduleId){
  const module=modules.find(m=>m.id===moduleId);if(!module)return;
  const menuWasOpen=document.body.classList.contains("mobile-drawer-open");
  state.activeModule=module.id;
  if(!module.panels.includes(state.activePanel))state.activePanel=module.panels[0];
  if(module.panels.length===1)closeMobileMenu();
  document.querySelectorAll(".panel-view").forEach(v=>v.classList.toggle("active",v.id===`panel-${state.activePanel}`));
  renderAll();
  if(menuWasOpen){if(module.panels.length>1)$("nav")?.querySelector("button")?.focus();else $("mmPageTitle")?.focus()}
  post("VOY_ADMIN_PANEL_CHANGED",{module:module.id,panel:state.activePanel});
}
function currentIssue(){
  return state.issues.find(i=>i.issueId===state.selectedIssueId||i._id===state.selectedIssueId) || state.issues[0] || null;
}
function currentIssueId(){const i=currentIssue();return i?(i.issueId||i._id):""}
function issuePages(issueId=currentIssueId()){
  return state.pages.filter(p=>String(p.issueId||p.issueRef||"")===String(issueId)).sort((a,b)=>Number(a.pageNo||0)-Number(b.pageNo||0));
}
function currentPage(){
  if(builderDraft&&builderDraft.issueId===currentIssueId()&&builderDraft.pageId===state.selectedPageId)return builderDraft;
  if(builderWorking&&builderWorking.issueId===currentIssueId()&&builderWorking.pageId===state.selectedPageId)return builderWorking;
  const pages=issuePages();
  return pages.find(p=>p.pageId===state.selectedPageId||p._id===state.selectedPageId)||pages[0]||null;
}
function builderSavePending(){return [...pendingActions.values()].some(item=>item.type==="VOY_ADMIN_SAVE_PAGE")}
function markBuilderDirty(){dirtyPanels.add("builder");editVersions.set("builder",(editVersions.get("builder")||0)+1)}
function discardBuilderDraft(){if(builderDraft&&state.selectedPageId===builderDraft.pageId)state.selectedPageId="";builderDraft=null;builderWorking=null;builderSaveNotice=""}
function updateBuilderWorking(page){if(builderDraft?.pageId===page.pageId)builderDraft={...page,status:"DRAFT"};else builderWorking=page;state.selectedPageId=page.pageId;markBuilderDirty()}
function openBuilderDraft(page){
  builderWorking=null;builderDraft=page;state.selectedPageId=page.pageId;builderSaveNotice="Unsaved draft. Save before publication or issue printing.";
  markBuilderDirty();setPanel("builder");renderBuilder();
}
function prepareBuilderDraft(mode){
  if(!state.voyLoaded||!currentIssueId()||currentIssue()?.publishStatus==="ARCHIVED"){actionError("Select a loaded, non-archived issue first.");return}
  if(builderSavePending()){actionError("Wait for the current page save to finish.");return}
  const pageNo=nextPageNo();
  if(!Number.isInteger(pageNo)||pageNo>500){actionError("The issue has reached its page-number limit. Review the flatplan first.");return}
  let page;
  if(mode==="new"){
    if(dirtyPanels.has("builder")&&!confirm("Discard unsaved page changes and create a new draft?"))return;
    page=makeTemplatePage(templates[0],pageNo-1,currentIssueId());
    Object.assign(page,{title:"New VOY page",deck:"",body:"",imageUrl:"",secondaryImageUrl:"",imageCredit:"",ctaLabel:"",ctaPath:"",blocks:[],seoNotes:""});
  }else{
    if(!currentPage()){actionError("Select a page first.");return}
    let source;try{source=collectPage()}catch(error){actionError(error.message||"Check the page fields.");return}
    if(["spread-left","spread-right"].includes(source.template)){actionError("A facing-page spread must be recreated as a matched pair.");return}
    if(dirtyPanels.has("builder")&&!confirm(mode==="copy"?"Use the current editor content in the new copy and discard unsaved changes to the original?":"Create a style-only draft and discard unsaved changes to the original?"))return;
    if(mode==="copy")page={...source,title:(source.title||"Untitled page").slice(0,295)+" copy",blocks:JSON.parse(JSON.stringify(source.blocks))};
    else {
      // Reuse presentation only, never article text, commercial details,
      // assets, credits, structured content, approval or CTA destinations.
      page=makeTemplatePage(templates.find(item=>item.id===source.template)||templates[0],pageNo-1,currentIssueId());
      for(const field of ["template","imageFit","imagePosition","backgroundColor","textColor","accentColor","headingFont","bodyFont"])page[field]=source[field];
      Object.assign(page,{category:"",kicker:"",title:"New VOY page",deck:"",body:"",imageUrl:"",secondaryImageUrl:"",imageCredit:"",destination:"",ctaLabel:"",ctaPath:"",blocks:[],seoNotes:""});
    }
  }
  Object.assign(page,{pageId:uid("PAGE"),issueId:currentIssueId(),pageNo,status:"DRAFT",updatedAt:new Date().toISOString()});
  openBuilderDraft(page);
}
function currentArticle(){
  return state.articles.find(a=>a.articleId===state.selectedArticleId||a._id===state.selectedArticleId) || state.articles[0] || null;
}
function pill(status){
  const s=String(status||"DRAFT").toUpperCase();
  const c=s.includes("APPROVED")||s.includes("READY")||s.includes("PUBLISHED")?"ok":s.includes("REJECT")||s.includes("BLOCK")||s.includes("ARCHIVED")?"bad":s.includes("REVIEW")||s.includes("DRAFT")||s.includes("PROGRESS")?"warn":"info";
  return `<span class="pill ${c}">${esc(status||"DRAFT")}</span>`;
}

function websiteRecords(type,kind){
  const source=type==="article"?state.articles:type==="banner"?state.banners:state.campaigns;
  return source.filter(x=>String(x.scope||x.channel||"").toUpperCase()==="WEBSITE" && String(x.presentationKind||"").toUpperCase()===kind);
}
function catalogPages(){return Array.isArray(state.catalog)?state.catalog:[]}
function editorialPages(){return catalogPages().filter(p=>p?.editorial===true&&Array.isArray(p.sections)&&p.sections.length)}
function pageByKey(key){return catalogPages().find(p=>String(p.key)===String(key))||null}
function sectionById(page,id){return (page?.sections||[]).find(x=>String(x.id)===String(id))||null}
function firstSection(page,mode="copy"){return (page?.sections||[]).find(x=>mode==="media"?(x.mediaSlots||[]).length:(x.fields||[]).length)||null}
function recordId(r){return r.articleId||r.campaignId||r.bannerId||r.cardId||r.categoryId||r.entityId||r._id||r.id||""}
function option(value,label,selected=""){return `<option value="${esc(value)}" ${String(value)===String(selected)?"selected":""}>${esc(label)}</option>`}
function pageOptions(pages,selected="",includeLocked=false){const rows=(pages||[]).filter(p=>includeLocked||p.editorial);return rows.map(p=>option(p.key,`${p.label} · ${p.path}${p.editorial?"":" · locked"}`,selected)).join("")}
function sectionOptions(page,selected="",mode="copy"){return (page?.sections||[]).filter(x=>mode==="media"?(x.mediaSlots||[]).length:(x.fields||[]).length).map(x=>option(x.id,x.label,selected)).join("")}
function fieldOptions(section,selected=""){return (section?.fields||[]).map(x=>option(x.id,`${x.label} · ${x.id}`,selected)).join("")}
function mediaOptions(section,selected=""){return (section?.mediaSlots||[]).map(x=>option(x.id,`${x.label} · ${x.id}`,selected)).join("")}
function ownershipNote(){return `<div class="notice"><b>Authority boundary:</b> Media Control owns registered presentation copy and non-inventory presentation media. Inventory Control remains authoritative for destination, airline, airport, hotel, package and provider-owned facts/media. Policy bodies, Store commerce, customer data and bookings remain with their own systems.</div>`}
function pageRecordSet(path){return{plans:websiteRecords("campaign","PAGE_PLAN").filter(x=>x.pagePath===path),copy:websiteRecords("article","CONTENT_BLOCK").filter(x=>x.pagePath===path),media:websiteRecords("banner","MEDIA_SLOT").filter(x=>x.pagePath===path)}}
function statusUpper(x){return String(x?.status||"").toUpperCase()}
function isPublished(x){return x?.published===true||statusUpper(x)==="PUBLISHED"}
function isHttpUrl(v){return /^https:\/\//i.test(String(v||"").trim())}
function selectPlanRecord(page){return websiteRecords("campaign","PAGE_PLAN").find(x=>x.pagePath===page?.path)||null}
function selectCopyRecord(page,fieldId){return websiteRecords("article","CONTENT_BLOCK").find(x=>x.pagePath===page?.path&&String(x.contentId)===String(fieldId))||null}
function selectMediaRecord(page,slotId){return websiteRecords("banner","MEDIA_SLOT").find(x=>x.pagePath===page?.path&&String(x.slotId)===String(slotId))||null}
function presentationCounts(page){const records=pageRecordSet(page.path),fieldCount=(page.sections||[]).reduce((n,x)=>n+(x.fields||[]).length,0),mediaCount=(page.sections||[]).reduce((n,x)=>n+(x.mediaSlots||[]).length,0);return{...records,fieldCount,mediaCount,publishedCopy:records.copy.filter(isPublished).length,publishedMedia:records.media.filter(isPublished).length}}
function currentCatalogPage(kind){const key=kind==="plan"?state.editorialSelection.planPageKey:kind==="copy"?state.editorialSelection.copyPageKey:kind==="media"?state.editorialSelection.mediaPageKey:state.editorialSelection.releasePageKey;return pageByKey(key)||(kind==="plan"?catalogPages()[0]:editorialPages()[0])||null}
function ensureCatalogSelections(){
  const all=catalogPages(),editable=editorialPages();
  if(!pageByKey(state.editorialSelection.planPageKey))state.editorialSelection.planPageKey=all[0]?.key||"";
  if(!pageByKey(state.editorialSelection.copyPageKey)?.editorial)state.editorialSelection.copyPageKey=editable[0]?.key||"";
  if(!pageByKey(state.editorialSelection.mediaPageKey)?.editorial)state.editorialSelection.mediaPageKey=(editable.find(p=>(p.sections||[]).some(s=>(s.mediaSlots||[]).length))||editable[0])?.key||"";
  if(!pageByKey(state.editorialSelection.releasePageKey))state.editorialSelection.releasePageKey=editable[0]?.key||all[0]?.key||"";
  const cp=pageByKey(state.editorialSelection.copyPageKey),cs=sectionById(cp,state.editorialSelection.copySectionId)||firstSection(cp,"copy");state.editorialSelection.copySectionId=cs?.id||"";
  if(!(cs?.fields||[]).some(x=>x.id===state.editorialSelection.copyFieldId))state.editorialSelection.copyFieldId=cs?.fields?.[0]?.id||"";
  const mp=pageByKey(state.editorialSelection.mediaPageKey),ms=sectionById(mp,state.editorialSelection.mediaSectionId)||firstSection(mp,"media");state.editorialSelection.mediaSectionId=ms?.id||"";
  if(!(ms?.mediaSlots||[]).some(x=>x.id===state.editorialSelection.mediaSlotId))state.editorialSelection.mediaSlotId=ms?.mediaSlots?.[0]?.id||"";
}
function renderSitePlanner(){
  const el=$("panel-siteplan");if(!el)return;ensureCatalogSelections();const rows=websiteRecords("campaign","PAGE_PLAN"),page=currentCatalogPage("plan")||{};const rec=selectPlanRecord(page)||{};
  el.innerHTML=`<div class="hero"><div><div class="eyebrow">SKANDI website planning</div><h2>Website Planner</h2><p>Plan every registered public route without typing paths. Editorial and operational ownership remain separated by the V12 authority catalog.</p></div><div class="status-card"><div class="status-number">${catalogPages().length}</div><div class="status-sub">registered public routes</div></div></div>${ownershipNote()}<div class="split"><div class="panel scroll"><h3>Page register</h3><div class="admin-table">${catalogPages().map(p=>{const r=selectPlanRecord(p);return `<div class="admin-row"><div><div class="item-title">${esc(p.label)}</div><div class="item-sub mono">${esc(p.path)} · ${esc(p.authority||"")}</div><div class="item-sub">${r?`${esc(r.status||"DRAFT")} · ${esc(r.notes||r.summary||"")}`:"No page-plan record"}</div></div><div class="row"><button class="btn" data-web-plan-page="${esc(p.key)}">Open</button>${r?`<button class="btn bad" data-delete-web-plan="${esc(recordId(r))}">Delete plan</button>`:""}</div></div>`}).join("")}</div></div><div class="panel"><h3>Page plan</h3><div class="field"><span class="label">Page</span><select id="webPlanPage">${pageOptions(catalogPages(),page.key,true)}</select></div><div class="kv" style="margin:8px 0"><div class="k">Route</div><div class="v mono">${esc(page.path||"")}</div><div class="k">Authority</div><div class="v">${esc(page.authority||"")}</div><div class="k">Editorial</div><div class="v">${page.editorial?"Registered":"System-owned / planning only"}</div></div><div class="field"><span class="label">Status</span><select id="webPlanStatus">${["DRAFT","REVIEW","READY","PUBLISHED"].map(v=>option(v,v,rec.status||"DRAFT")).join("")}</select></div><div class="field full"><span class="label">Planning notes</span><textarea id="webPlanNotes">${esc(rec.notes||rec.summary||"")}</textarea></div><div class="row"><button class="btn primary" data-save-web-plan>Save page plan</button><button class="btn" data-open-public-page="${esc(page.key||"")}">Open public page</button></div></div></div>`;
}
function renderWebContent(){
  const el=$("panel-webcontent");if(!el)return;ensureCatalogSelections();const page=currentCatalogPage("copy")||{},section=sectionById(page,state.editorialSelection.copySectionId)||firstSection(page,"copy"),field=(section?.fields||[]).find(x=>x.id===state.editorialSelection.copyFieldId)||section?.fields?.[0]||null,rec=selectCopyRecord(page,field?.id)||{};const rows=websiteRecords("article","CONTENT_BLOCK");
  el.innerHTML=`<div class="panel"><h3>Page Copy Registry</h3>${ownershipNote()}<div class="help" style="margin:10px 0">Select the registered page, section and field. Technical content IDs are displayed for traceability but cannot be typed manually.</div><div class="admin-grid"><div class="field"><span class="label">Page</span><select id="webContentPage">${pageOptions(editorialPages(),page.key)}</select></div><div class="field"><span class="label">Section</span><select id="webContentSection">${sectionOptions(page,section?.id,"copy")}</select></div><div class="field full"><span class="label">Editable field</span><select id="webContentField">${fieldOptions(section,field?.id)}</select><div class="help mono">${esc(field?.id||"No editable field registered")}</div></div><div class="field full"><span class="label">Text</span>${field?.type==="LONG_TEXT"?`<textarea id="webContentValue">${esc(rec.value??rec.body??"")}</textarea>`:`<input class="input" id="webContentValue" value="${esc(rec.value??rec.body??"")}">`}</div><div class="field"><span class="label">Status</span><select id="webContentStatus">${["DRAFT","REVIEW","READY","PUBLISHED"].map(v=>option(v,v,rec.status||"DRAFT")).join("")}</select></div><div class="field"><span class="label">Characters</span><div class="input" id="webContentCount" aria-live="polite">${String(rec.value??rec.body??"").length}</div></div></div><div class="row" style="margin-top:8px"><button class="btn primary" data-save-web-content ${field?"":"disabled"}>Save page copy</button>${rec&&recordId(rec)?`<button class="btn bad" data-delete-web-content="${esc(recordId(rec))}">Delete record</button>`:""}<button class="btn" data-open-public-page="${esc(page.key||"")}">Open public page</button></div></div><div class="panel scroll"><h3>Registered copy</h3><div class="admin-table">${rows.map(x=>`<div class="admin-row"><div><div class="item-title">${esc(x.title||x.contentId||"Content block")}</div><div class="item-sub mono">${esc(x.pagePath||"")} · ${esc(x.contentId||"")}</div><div class="item-sub">${esc(String(x.value??x.body??"").slice(0,240))}</div></div><div class="row"><button class="btn" data-edit-web-content="${esc(recordId(x))}">Edit</button>${pill(x.status)}</div></div>`).join("")||`<div class="empty">No website copy records yet.</div>`}</div></div>`;
}

const homeSections = {
  "home-offers":"Packages","mixed-section":"Destination map","home-hotels":"Hotels","home-services":"Collection",
  "home-experiences":"Experiences","home-extras":"Travel extras","home-voy":"VOY","home-club":"Club",
  "home-store-promotion":"Store","home-travel-info":"Before travel"
};
const homeLocales=["EN","SV","NO","DA","FI","ES","FR-FR","FR-CA","DE","TH"];
function homeCampaignFields(rec,slot) {
  if (!/^home-season-[123]$/.test(slot?.id)) return "";
  const order=[...new Set([...(rec.order||[]),...Object.keys(homeSections)])].filter(id=>Object.hasOwn(homeSections,id));
  return `<div class="field full home-campaign">
    <b>Scheduled homepage</b>
    <p>Dates include both days in UTC. The selected market takes priority, then the lowest slot number. Leave market blank for all visitors.</p>
    <div class="admin-grid">
      <label>Start<input id="campaignStart" class="input" type="date" value="${esc(rec.start||"")}"></label>
      <label>End<input id="campaignEnd" class="input" type="date" value="${esc(rec.end||"")}"></label>
      <label>Market (two-letter country code)<input id="campaignMarket" class="input" maxlength="2" value="${esc(rec.market||"")}"></label>
      <label>Photo location (published destination slug or public ID)<input id="campaignPlace" class="input" value="${esc(rec.destination||"")}"></label>
      <label class="field full">Feature first · published destinations, hotels, packages or experiences, in order
      <textarea id="campaignFeatures" placeholder="Separate slugs or public IDs with commas">${esc((rec.featured||[]).join(", "))}</textarea></label>
      <label>Horizontal focus<input type="range" min="0" max="100" id="campaignX" value="${esc(rec.focusX??50)}"></label>
      <label>Vertical focus<input type="range" min="0" max="100" id="campaignY" value="${esc(rec.focusY??50)}"></label>
      <div class="field full"><label>Optional mobile image<input class="input" id="homeMobileAsset" readonly value="${esc(rec.mobile||"")}"></label>
      <button type="button" class="btn" data-sk-media-choose="website:mobile">Choose mobile asset</button>
      <button type="button" class="btn" id="campaignClearMobile">Use desktop asset</button></div>
    </div>
    <details><summary>Localized headlines and introductions</summary>
    ${homeLocales.map(lang=>`<div class="admin-grid"><label>${lang} headline<input class="input" maxlength="90" id="campaignTitle-${lang}" value="${esc(rec.copy?.[lang]?.title||"")}"></label>
      <label>${lang} introduction<input class="input" maxlength="180" id="campaignIntro-${lang}" value="${esc(rec.copy?.[lang]?.intro||"")}"></label></div>`).join("")}</details>
    <details><summary>Section order and visibility</summary>
    <p>Keep a section checked to display it when content is available.</p>
    <div id="campaignSections">${order.map(id=>`<div class="row"><label><input type="checkbox" value="${id}" ${rec.hidden?.includes(id)?"":"checked"}> ${homeSections[id]}</label>
      <button type="button" class="btn" data-shift="-1" aria-label="Move ${homeSections[id]} up">↑</button>
      <button type="button" class="btn" data-shift="1" aria-label="Move ${homeSections[id]} down">↓</button></div>`).join("")}</div></details>
    <div class="row"><b>Hero crop preview</b><select id="campaignLocale">${homeLocales.map(l=>`<option>${l}</option>`).join("")}</select>
    <label><input id="campaignPhone" type="checkbox"> Mobile</label><label><input id="campaignDark" type="checkbox"> Dark</label></div>
    <div id="campaignPreview"><img alt=""><strong></strong><span></span><div>Flight + Hotel　 ·　 Flights　 ·　 Hotels</div></div>
    <small id="campaignPreviewOrder"></small>
    <p>Choose the main image below. Check inventory references on Home before release. Saving a draft replaces this slot's published version.</p>
    </div>`;
}
function readHomeCampaign(){
  const text=id=>$(id).value.trim(), boxes=[...document.querySelectorAll("#campaignSections input")];
  return {start:text("campaignStart"),end:text("campaignEnd"),market:text("campaignMarket").toUpperCase(),
    mobile:text("homeMobileAsset"),focusX:+text("campaignX"),focusY:+text("campaignY"),
    destination:text("campaignPlace"),featured:text("campaignFeatures").split(/[\s,]+/).filter(Boolean),
    order:boxes.map(el=>el.value),hidden:boxes.filter(el=>!el.checked).map(el=>el.value),
    copy:Object.fromEntries(homeLocales.map(lang=>[lang,{title:text("campaignTitle-"+lang),intro:text("campaignIntro-"+lang)}]))};
}
function bindCampaignPreview(container){
  const box=$("campaignPreview");
  if (!box) return;
  function preview(){
    const cfg=readHomeCampaign(), copy=cfg.copy[$("campaignLocale").value];
    const phone=$("campaignPhone").checked, image=box.querySelector("img");
    const url=phone&&cfg.mobile||$("webMediaUrl").value;
    box.classList.toggle("is-phone",phone);
    box.classList.toggle("is-dark",$("campaignDark").checked);
    image.style.objectPosition=cfg.focusX+"% "+cfg.focusY+"%";
    if (/^https:\/\//i.test(url)) image.src=url; else image.removeAttribute("src");
    box.querySelector("strong").textContent=copy.title||"Default headline";
    box.querySelector("span").textContent=copy.intro||"";
    $("campaignPreviewOrder").textContent=cfg.order.filter(id=>!cfg.hidden.includes(id)).map(id=>homeSections[id]).join(" → ");
  }
  container.querySelector(".home-campaign").oninput=preview;
  $("webMediaUrl").oninput=preview;
  $("campaignClearMobile").onclick=()=>{$("homeMobileAsset").value="";preview();};
  $("campaignSections").onclick=event=>{
    const delta=event.target.dataset.shift;if(!delta)return;
    const row=event.target.parentElement;
    if (+delta<0) row.previousElementSibling?.before(row); else row.nextElementSibling?.after(row);
    event.target.focus();preview();
  };
  preview();
}


function storeAdFields(rec,slot){
  if(slot?.id!=="home-store-ad")return "";
  const modes=[["PRODUCT","Product / evergreen"],["SEASON","Seasonal campaign"],["OFFER","Special offer"],["OFF","Hide advertisement"]];
  return `<div class="field full"><div class="notice"><b>Homepage Store promotion</b> · Publish artwork and campaign details together. Dates are inclusive UTC dates. Outside the campaign dates the homepage shows the evergreen Store invitation. Publish Hide advertisement to turn it off.</div></div>
  <div class="field"><label class="label" for="storeAdMode">Campaign type</label><select id="storeAdMode">${modes.map(([v,label])=>option(v,label,rec.promotionType||"PRODUCT")).join("")}</select></div>
  <div class="field"><label class="label" for="storeAdHeadline">Headline</label><input class="input" id="storeAdHeadline" maxlength="120" value="${esc(rec.promotionHeadline||"")}"></div>
  <div class="field full"><label class="label" for="storeAdCopy">Description</label><textarea id="storeAdCopy" maxlength="500">${esc(rec.promotionCopy||"")}</textarea></div>
  <div class="field"><label class="label" for="storeAdCta">Button text</label><input class="input" id="storeAdCta" maxlength="60" value="${esc(rec.promotionCta||"")}"></div>
  <div class="field"><label class="label" for="storeAdProduct">Product ID (optional, exact Store catalog ID)</label><input class="input" id="storeAdProduct" maxlength="180" value="${esc(rec.promotionProductId||"")}"></div>
  <div class="field"><label class="label" for="storeAdStart">Display from (optional)</label><input class="input" id="storeAdStart" type="date" value="${esc(rec.promotionStart||"")}"></div>
  <div class="field"><label class="label" for="storeAdEnd">Display through (optional)</label><input class="input" id="storeAdEnd" type="date" value="${esc(rec.promotionEnd||"")}"></div>
  <div class="field full"><p class="help">Leave product ID empty to open The Store. A special offer without a product ID opens the sale selection. Prices and discounts are always controlled by Store commerce.</p></div>`;
}
function renderWebMedia(){
  const el=$("panel-webmedia");if(!el)return;ensureCatalogSelections();const page=currentCatalogPage("media")||{},section=sectionById(page,state.editorialSelection.mediaSectionId)||firstSection(page,"media"),slot=(section?.mediaSlots||[]).find(x=>x.id===state.editorialSelection.mediaSlotId)||section?.mediaSlots?.[0]||null,rec=selectMediaRecord(page,slot?.id)||{},rows=websiteRecords("banner","MEDIA_SLOT");
  el.innerHTML=`<div class="panel"><h3>Hero / Card / Ad Media Registry</h3>${ownershipNote()}<div class="help" style="margin:10px 0">Select a registered presentation slot, then choose a public image from the shared Asset Library. Raw media-slot IDs and raw URLs are not editor inputs.</div><div class="admin-grid"><div class="field"><span class="label">Page</span><select id="webMediaPage">${pageOptions(editorialPages().filter(p=>(p.sections||[]).some(s=>(s.mediaSlots||[]).length)),page.key)}</select></div><div class="field"><span class="label">Section</span><select id="webMediaSection">${sectionOptions(page,section?.id,"media")}</select></div><div class="field full"><span class="label">Media slot</span><select id="webMediaSlotSelect">${mediaOptions(section,slot?.id)}</select><div class="help mono">${esc(slot?.id||"No presentation media slot registered")}</div></div>${storeAdFields(rec,slot)}${homeCampaignFields(rec,slot)}<div class="field wide"><span class="label">Selected asset</span><input class="input" id="webMediaUrl" data-web-media-asset="1" value="${esc(rec.assetUrl||rec.imageUrl||"")}" placeholder="Choose from Asset Library" readonly></div><div class="field"><span class="label">Alt text</span><input class="input" id="webMediaAlt" value="${esc(rec.alt||"")}"></div><div class="field"><span class="label">Status</span><select id="webMediaStatus">${["DRAFT","REVIEW","READY","PUBLISHED"].map(v=>option(v,v,rec.status||"DRAFT")).join("")}</select></div></div><div class="row" style="margin-top:8px"><button class="btn" data-sk-media-choose="website:media">Choose asset</button><button class="btn" data-sk-media-upload="website:media">Upload asset</button><button class="btn primary" data-save-web-media ${slot?"":"disabled"}>Save media slot</button>${recordId(rec)?`<button class="btn bad" data-delete-web-media="${esc(recordId(rec))}">Delete record</button>`:""}</div>${rec.assetUrl||rec.imageUrl?`<div class="asset-card" style="margin-top:10px"><div class="asset-img" style="background-image:url('${esc(rec.assetUrl||rec.imageUrl)}')"></div><div class="asset-body"><div class="asset-title">Current presentation asset</div><div class="asset-meta">${esc(rec.alt||"No alt text")}</div></div></div>`:""}</div><div class="panel scroll"><h3>Registered presentation media</h3><div class="admin-table">${rows.map(x=>`<div class="admin-row"><div><div class="item-title">${esc(x.title||x.slotId||"Media slot")}</div><div class="item-sub mono">${esc(x.pagePath||"")} · ${esc(x.slotId||"")}</div><div class="item-sub">${esc(x.alt||"No alt text")}</div></div><div class="row"><button class="btn" data-edit-web-media="${esc(recordId(x))}">Edit</button>${pill(x.status)}</div></div>`).join("")||`<div class="empty">No website presentation-media records yet.</div>`}</div></div>`;
  bindCampaignPreview(el);
}
function editorialAudit(){
  const issues=[];const pages=editorialPages(),copy=websiteRecords("article","CONTENT_BLOCK"),media=websiteRecords("banner","MEDIA_SLOT"),plans=websiteRecords("campaign","PAGE_PLAN");
  const allIds=new Map();for(const p of pages)for(const sec of p.sections||[])for(const f of sec.fields||[]){const k=f.id;if(allIds.has(k))issues.push({severity:"bad",page:p.label,item:k,message:`Duplicate content ID also registered on ${allIds.get(k)}.`});else allIds.set(k,p.label)}
  for(const p of pages){const c=presentationCounts(p);if(!plans.some(x=>x.pagePath===p.path))issues.push({severity:"warn",page:p.label,item:p.path,message:"No page-plan record."});if(!p.presentationRuntime&&(c.publishedCopy||c.publishedMedia))issues.push({severity:"bad",page:p.label,item:p.path,message:"Published presentation records exist but the catalog does not verify an installed Presentation Runtime."});for(const x of c.media){if(isPublished(x)&&!String(x.alt||"").trim())issues.push({severity:"bad",page:p.label,item:x.slotId||"media",message:"Published presentation media is missing alt text."});if((x.assetUrl||x.imageUrl)&&!isHttpUrl(x.assetUrl||x.imageUrl))issues.push({severity:"bad",page:p.label,item:x.slotId||"media",message:"Presentation asset URL is not HTTPS."})}for(const x of c.copy){if(isPublished(x)&&!String(x.value??x.body??"").trim())issues.push({severity:"bad",page:p.label,item:x.contentId||"copy",message:"Published copy is empty."})}}
  return issues;
}
function renderPresentationMatrix(){
  const el=$("panel-presentationmatrix");if(!el)return;const pages=catalogPages();el.innerHTML=`<div class="hero"><div><div class="eyebrow">Enterprise presentation registry</div><h2>Presentation Matrix</h2><p>One view of every registered route, source authority, editable hook, runtime status and publishing coverage.</p></div><div class="status-card"><div class="status-number">${pages.filter(p=>p.editorial).length}</div><div class="status-sub">editorial-enabled pages</div></div></div><div class="panel scroll"><h3>Page / authority / runtime matrix</h3><div class="grid"><div class="grid-head" style="grid-template-columns:1.2fr 1.2fr .8fr .55fr .55fr .7fr"><div>Page</div><div>Route</div><div>Authority</div><div>Fields</div><div>Media</div><div>Runtime</div></div><div class="grid-body">${pages.map(p=>{const c=presentationCounts(p);return `<div class="grid-row" style="grid-template-columns:1.2fr 1.2fr .8fr .55fr .55fr .7fr"><div class="cell"><b>${esc(p.label)}</b></div><div class="cell mono">${esc(p.path)}</div><div class="cell">${esc(p.authority||"")}</div><div class="cell">${c.fieldCount} · ${c.publishedCopy} live</div><div class="cell">${c.mediaCount} · ${c.publishedMedia} live</div><div class="cell">${p.presentationRuntime?'<span class="pill ok">Verified</span>':p.editorial?'<span class="pill warn">Needs live test</span>':'<span class="pill info">System-owned</span>'}</div></div>`}).join("")}</div></div></div>`;
}
function renderContentAudit(){
  const el=$("panel-contentaudit");if(!el)return;const issues=editorialAudit(),bad=issues.filter(x=>x.severity==="bad").length,warn=issues.filter(x=>x.severity==="warn").length;el.innerHTML=`<div class="hero"><div><div class="eyebrow">Automated governance</div><h2>Content Audit</h2><p>Static publication checks for catalog integrity, empty live copy, missing alt text, invalid media URLs, missing page plans and runtime coverage.</p></div><div class="status-card"><div class="status-number">${bad}</div><div class="status-sub">blocking findings · ${warn} warnings</div></div></div><div class="panel"><h3>Audit actions</h3><div class="row"><button class="btn primary" data-run-content-audit>Run audit</button><button class="btn" data-export-editorial-snapshot>Export editorial snapshot</button><button class="btn" data-action="brand-guard">Run brand guard</button><button class="btn" data-action="quality-lab">Run VOY quality lab</button></div></div><div class="panel scroll"><h3>Findings</h3><div class="admin-table">${issues.length?issues.map(x=>`<div class="admin-row"><div><div class="item-title">${esc(x.page)}</div><div class="item-sub mono">${esc(x.item)}</div><div class="item-sub">${esc(x.message)}</div></div><div>${x.severity==="bad"?'<span class="pill bad">Block</span>':'<span class="pill warn">Warn</span>'}</div></div>`).join(""):`<div class="empty">No static editorial findings.</div>`}</div></div>`;
}
function renderReleaseCenter(){
  const el=$("panel-releasecenter");if(!el)return;ensureCatalogSelections();const page=currentCatalogPage("release")||{},c=presentationCounts(page),plan=c.plans[0],all=[...c.copy,...c.media],draft=all.filter(x=>!["READY","PUBLISHED"].includes(statusUpper(x))).length,missingAlt=c.media.filter(x=>isPublished(x)&&!String(x.alt||"").trim()).length;const ready=page.editorial&&!!plan&&draft===0&&missingAlt===0&&(page.presentationRuntime||all.length===0);el.innerHTML=`<div class="hero"><div><div class="eyebrow">Controlled publishing</div><h2>Release Center</h2><p>Move a complete page presentation through draft, review, ready and published states from one governed workspace.</p></div><div class="status-card"><div class="status-number">${ready?"READY":"HOLD"}</div><div class="status-sub">${esc(page.label||"No page selected")}</div></div></div><div class="panel"><h3>Page release</h3><div class="field"><span class="label">Page</span><select id="releasePage">${pageOptions(editorialPages(),page.key)}</select></div><div class="kpi-row" style="margin-top:8px"><div class="kpi"><small>Copy</small><b>${c.copy.length}</b><div class="help">${c.publishedCopy} published</div></div><div class="kpi"><small>Media</small><b>${c.media.length}</b><div class="help">${c.publishedMedia} published</div></div><div class="kpi"><small>Outstanding</small><b>${draft}</b><div class="help">Not READY/PUBLISHED</div></div><div class="kpi"><small>Alt gaps</small><b>${missingAlt}</b><div class="help">Published media</div></div><div class="kpi"><small>Runtime</small><b>${page.presentationRuntime?"YES":"TEST"}</b><div class="help">Catalog verification</div></div></div><div class="row"><button class="btn" data-release-status="DRAFT">Return to draft</button><button class="btn warn" data-release-status="REVIEW">Send to review</button><button class="btn ok" data-release-status="READY">Mark ready</button><button class="btn primary" data-release-status="PUBLISHED">Publish page presentation</button><button class="btn" data-open-public-page="${esc(page.key||"")}">Open public page</button></div></div><div class="panel"><h3>Release checklist</h3><div class="kv"><div class="k">Page plan</div><div class="v">${plan?esc(plan.status||"DRAFT"):"Missing"}</div><div class="k">Editorial hooks</div><div class="v">${c.fieldCount} copy · ${c.mediaCount} media</div><div class="k">Unresolved records</div><div class="v">${draft}</div><div class="k">Published alt gaps</div><div class="v">${missingAlt}</div><div class="k">Presentation runtime</div><div class="v">${page.presentationRuntime?"Verified in catalog":"Requires live verification"}</div></div></div>`;
}
function saveWebsiteRecordWithStatus(record,status){const published=status==="PUBLISHED";if(record.presentationKind==="CONTENT_BLOCK")post("VOY_ADMIN_SAVE_ARTICLE",{article:{...record,status,published}});else if(record.presentationKind==="MEDIA_SLOT")post("VOY_ADMIN_SAVE_BANNER",{banner:{...record,status,published}});else if(record.presentationKind==="PAGE_PLAN")post("VOY_ADMIN_SAVE_CAMPAIGN",{campaign:{...record,status,published}})}
function releasePageTo(status){const page=currentCatalogPage("release");if(!page)return;const records=pageRecordSet(page.path),all=[...records.plans,...records.copy,...records.media];if(status==="PUBLISHED"&&!confirm(`Publish ${all.length} presentation record(s) for ${page.label}?`))return;if(!all.length){toast("No presentation records exist for this page.","bad");return}all.forEach(r=>saveWebsiteRecordWithStatus(r,status));toast(`${all.length} records queued for ${status}.`,status==="PUBLISHED"?"ok":"");refreshAfterSave(`release-${status.toLowerCase()}`)}
function exportEditorialSnapshot(){const payload={exportedAt:new Date().toISOString(),catalog:catalogPages(),pagePlans:websiteRecords("campaign","PAGE_PLAN"),contentBlocks:websiteRecords("article","CONTENT_BLOCK"),mediaSlots:websiteRecords("banner","MEDIA_SLOT"),audit:editorialAudit()};const blob=new Blob([JSON.stringify(payload,null,2)],{type:"application/json"}),a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=`skandi-media-control-editorial-${today()}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1200)}

function renderControlHome(){
  const host=$("panel-controlhome");if(!host)return;
  const cards=[
    ["websiteeditor","01","Website","Page layouts, copy and presentation media.","Open editor"],
    ["assets","02","Asset Library","Find and manage the media used across your content.","Open library"],
    ["issues","03","VOY Magazine","Plan editions, pages and editorial assignments.","Manage VOY"],
    ["pressreleases","04","Newsroom","Publish employee-only announcements and external press releases.","Open newsroom"],
    ["campaign","05","Marketing","Manage campaigns, banners and travel cards.","View campaigns"],
    ["contentaudit","06","Review & release","Review content and presentation before publication.","Review content"]
  ];
  const issue=currentIssue();
  const metrics=[
    ["issues","VOY issues",state.voyIssuesLoaded?state.issues.length:"—"],
    ["articles","Article briefs",state.voyArticlesLoaded?state.articles.length:"—"],
    ["assets","Loaded assets",state.libraryLoaded?state.libraryAssets.length:"—"],
    ["pressreleases","Newsroom posts",state.newsroomLoaded?state.newsroomPosts.length:"—"]
  ];
  host.innerHTML=`<section class="mc-overview-head"><div><p class="mc-eyebrow">RIAINTRA · MEDIA CONTROL</p><h2>Your content, in one workspace.</h2><p>Manage website presentation, media, VOY, newsroom and marketing from one place.</p></div><button class="btn" type="button" data-panel="api">Connections <span aria-hidden="true">↗</span></button></section><div class="mc-overview-metrics" aria-label="Workspace overview">${metrics.map(([id,label,value])=>`<button type="button" class="mc-overview-metric" data-panel="${id}"><span>${esc(label)}</span><strong data-mc-count="${id}">${esc(value)}</strong><small>Open workspace <span aria-hidden="true">→</span></small></button>`).join("")}</div><div class="mc-overview-layout"><section class="mc-workspaces"><div class="mc-section-head"><div><p class="mc-section-kicker">WORKSPACES</p><h3>Manage content</h3></div><span>Choose where to work</span></div><div class="mc-card-grid">${cards.map(([id,number,title,description,cta])=>`<article class="mc-card"><span class="mc-card-number">${number}</span><h3>${esc(title)}</h3><p>${esc(description)}</p><button type="button" data-panel="${id}">${esc(cta)} <span aria-hidden="true">→</span></button></article>`).join("")}</div></section><aside class="mc-production-summary"><p class="mc-section-kicker">VOY PRODUCTION</p><h3>${esc(issue?.edition||issue?.title||"No issue selected")}</h3><p>${issue?esc(issue.title||"Continue working on this edition."):"Create or select an issue to start planning your magazine."}</p><div class="mc-production-links"><button type="button" data-panel="issues">Issues <span aria-hidden="true">→</span></button><button type="button" data-panel="builder">Magazine builder <span aria-hidden="true">→</span></button><button type="button" data-panel="articles">Article briefs <span aria-hidden="true">→</span></button></div><div class="mc-production-divider"></div><p class="mc-section-kicker">EDITORIAL TOOLS</p><div class="mc-production-links"><button type="button" data-panel="research">Destination research <span aria-hidden="true">→</span></button><button type="button" data-panel="emailstudio">Email studio <span aria-hidden="true">→</span></button><button type="button" data-panel="api">Connections <span aria-hidden="true">→</span></button></div></aside></div><p class="mc-ownership">Website presentation is managed here. Product, booking and other operational information remains with its existing owner.</p>`;
}
function renderDashboard(){
  const issue=currentIssue();
  const due=state.articles.filter(a=>["DRAFT","IN PROGRESS","REVIEW"].includes(String(a.status||"").toUpperCase())).length;
  const adSlots=state.banners.filter(b=>b.active!==false).length;
  const pages=issuePages();
  $("panel-dashboard").innerHTML=`
    <div class="hero">
      <div>
        <div class="eyebrow">VOY MAGAZINE</div>
        <h2>VOY production desk</h2>
        <p>Plan issues, arrange pages, review articles and prepare a magazine for publication.</p>
      </div>
      <div class="status-card">
        <span class="status-pill">Active issue</span>
        <div class="status-number">${esc(issue?.edition || (state.voyLoaded?"No issue":"Loading…"))}</div>
        <div class="status-sub">${esc(issue?.title || (state.voyLoaded?"Create or select an issue to start building the magazine.":"Loading your magazine workspace."))}</div>
      </div>
    </div>
    <div class="kpi-row">
      <div class="kpi"><small>Issues</small><b>${state.voyLoaded?state.issues.length:"—"}</b><div class="help">VOY publications</div></div>
      <div class="kpi"><small>Pages</small><b>${state.voyLoaded?state.pages.length:"—"}</b><div class="help">Magazine layouts</div></div>
      <div class="kpi"><small>Article tasks</small><b>${state.voyLoaded?state.articles.length:"—"}</b><div class="help">Editorial pipeline</div></div>
      <div class="kpi"><small>Open editorial</small><b>${state.voyLoaded?due:"—"}</b><div class="help">Draft/review work</div></div>
      <div class="kpi"><small>VOY assets</small><b>${state.voyLoaded?state.assets.length:"—"}</b><div class="help">Editorial asset records</div></div>
      <div class="kpi"><small>Ad slots</small><b>${state.voyLoaded?adSlots:"—"}</b><div class="help">Active banners/campaigns</div></div>
    </div>
    <div class="split">
      <div class="panel scroll"><h3>Current issue page plan</h3>${pages.length?pages.map(pageRow).join(""):`<div class="empty">No pages yet. Open Magazine Builder and add cover/feature/catalogue pages.</div>`}</div>
      <div class="stack">
        <div class="panel"><h3>Production actions</h3>
          <div class="row"><button class="btn primary" data-action="new-issue">New issue</button><button class="btn" data-action="new-page">New page</button><button class="btn" data-action="new-article">New article brief</button><button class="btn ok" data-action="publish-issue" ${publishJob?"disabled":""}>Publish to VOY Magazine</button><button class="btn" data-panel="printqa">Review PDF &amp; QA</button></div>
        </div>
        <div class="panel"><h3>PR / marketing readiness</h3>
          <div class="kv"><div class="k">SEO status</div><div class="v">${esc(state.seoResult?.score || "Not checked")}</div><div class="k">Campaigns</div><div class="v">${state.campaigns.length}</div><div class="k">Approvals</div><div class="v">${state.approvals.filter(a=>a.status!=="APPROVED").length} open</div></div>
        </div>
      </div>
    </div>`;
}
function pageRow(p){
  return `<article class="admin-row" data-page="${esc(p.pageId||p._id)}"><div><div class="news-meta">${pill(p.status)}<span class="pill">Page ${esc(p.pageNo||"—")}</span><span class="pill">${esc(p.template||"feature")}</span></div><div class="item-title">${esc(p.title||"Untitled page")}</div><div class="item-sub">${esc(p.kicker||"")} · ${esc((p.body||"").slice(0,160))}</div></div><div class="row"><button class="btn" data-edit-page="${esc(p.pageId||p._id)}">Edit</button><button class="btn bad" data-delete-page="${esc(p.pageId||p._id)}">Delete</button></div></article>`;
}
function renderIssues(){
  const q=String($("globalQuery")?.value||"").toLowerCase();
  const items=state.issues.filter(i=>!q||[i.title,i.edition,i.slug,i.summary,arr(i.categories).join(" ")].join(" ").toLowerCase().includes(q));
  $("panel-issues").innerHTML=`
  <div class="split">
    <div class="panel scroll">
      <h3>VOY issues</h3>
      <div class="row" style="margin-bottom:8px"><button class="btn primary" data-action="new-issue">New issue</button><button class="btn" data-action="new-standard-issue">New VOY issue from current edition</button></div>
      <div class="admin-table">${items.length?items.map(i=>`<article class="admin-row ${currentIssueId()===(i.issueId||i._id)?"selected":""}"><div><div class="news-meta">${pill(i.publishStatus)}${arr(i.categories).slice(0,4).map(c=>`<span class="pill">${esc(c)}</span>`).join("")}</div><div class="item-title">${esc(i.title||"Untitled issue")}</div><div class="item-sub">${esc(i.edition||"")} · ${esc(i.summary||"")}</div></div><div class="row"><button class="btn" data-select-issue="${esc(i.issueId||i._id)}">Select</button><button class="btn" data-edit-issue="${esc(i.issueId||i._id)}">Adjust</button><button class="btn ok" data-publish-issue="${esc(i.issueId||i._id)}" ${publishJob?"disabled":""}>Publish</button><button class="btn warn" data-archive-issue="${esc(i.issueId||i._id)}">Archive</button><button class="btn bad" data-delete-issue="${esc(i.issueId||i._id)}">Delete</button></div></article>`).join(""):`<div class="empty">No issues found.</div>`}</div>
    </div>
    <div class="panel scroll">
      <h3 id="issueEditorTitle">${state.editingIssueId?"Adjust issue":"Add VOY issue"}</h3>
      <div class="notice">PDF and media upload are handled through the secure upload connector. This editor sends metadata, page plan, campaign and export requests to the backend.</div>
      ${issueEditorForm(state.issues.find(i=>(i.issueId||i._id)===state.editingIssueId)||{})}
    </div>
  </div>`;
}
function issueEditorForm(i={}){
  return `<div class="admin-grid" style="margin-top:8px">
    <div class="field wide"><label class="label">Title</label><input class="input" id="issueTitle" value="${esc(i.title||"")}" placeholder="VOY Atelier — Summer Escapes"></div>
    <div class="field"><label class="label">Edition</label><input class="input" id="issueEdition" value="${esc(i.edition||"")}" placeholder="Issue 01 / Summer 2026"></div>
    <div class="field"><label class="label">Slug</label><input class="input" id="issueSlug" value="${esc(i.slug||"")}" placeholder="summer-escapes-2026"></div>
    <div class="field"><label class="label">Publish date</label><input class="input" id="issuePublishDate" type="date" value="${esc(String(i.publishDate||"").slice(0,10))}"></div>
    <div class="field"><label class="label">Publication status (use Publish / Archive)</label><select id="issuePublishStatus" disabled>${["DRAFT","REVIEW","PUBLISHED","ARCHIVED"].map(s=>`<option ${String(i.publishStatus||"DRAFT")===s?"selected":""}>${s}</option>`).join("")}</select></div>
    <div class="field"><label class="label">Featured</label><select id="issueFeatured"><option value="false">No</option><option value="true" ${i.featured?"selected":""}>Yes</option></select></div>
    <div class="field wide"><label class="label">Categories</label><input class="input" id="issueCategories" value="${esc(arr(i.categories).join(", "))}" placeholder="Destinations, Hotels, Culture"></div>
    <div class="field wide"><label class="label">Destinations</label><input class="input" id="issueDestinations" value="${esc(arr(i.destinations).join(", "))}" placeholder="Crete, Mallorca, New York"></div>
    <div class="field wide"><label class="label">Cover image asset</label><input class="input" id="issueCoverImage" value="${esc(i.coverImageUrl||i.coverImage||"")}" placeholder="Select or upload a Supabase asset" readonly></div>
    <div class="field full"><label class="label">Summary</label><textarea id="issueSummary" placeholder="Short public summary">${esc(i.summary||"")}</textarea></div>
    <div class="field full"><label class="label">Search text / article topics</label><textarea id="issueSearchText" placeholder="Add keywords, article titles, topics and OCR text.">${esc(i.searchText||"")}</textarea></div>
    <div class="field full"><label class="label">Print settings</label><input class="input" id="issuePrintSettings" value="${esc(i.printSettings||"A4, 3mm bleed, CMYK export by backend")}"></div>
  </div>
  <div class="row" style="margin-top:8px"><button class="btn primary" data-action="save-issue">Save issue metadata</button><button class="btn" data-action="save-issue-upload">Upload PDF and save</button><button class="btn ok" data-action="publish-issue" ${publishJob?"disabled":""}>Publish to VOY Magazine</button><button class="btn" data-action="clear-issue">Clear</button></div>`;
}
function collectIssue(){
  return {issueId:state.editingIssueId||state.selectedIssueId||uid("ISSUE"),title:$("issueTitle").value.trim(),edition:$("issueEdition").value.trim(),slug:$("issueSlug").value.trim(),publishDate:$("issuePublishDate").value,publishStatus:$("issuePublishStatus").value,featured:$("issueFeatured").value==="true",categories:arr($("issueCategories").value),destinations:arr($("issueDestinations").value),coverImageUrl:$("issueCoverImage").value.trim(),summary:$("issueSummary").value.trim(),searchText:$("issueSearchText").value.trim(),printSettings:$("issuePrintSettings").value.trim()};
}
function renderBuilder(){
  const issue=currentIssue();
  const pages=issuePages();
  const p=currentPage()||{};
  const activeTemplate=p.template||"cover";
  $("panel-builder").innerHTML=`
  <div class="split wide">
    <div class="stack">
      <div class="panel scroll"><h3>Issue pages</h3>
        <div class="row" style="margin-bottom:8px"><select id="builderIssueSelect">${state.issues.map(i=>`<option value="${esc(i.issueId||i._id)}" ${currentIssueId()===(i.issueId||i._id)?"selected":""}>${esc(i.edition||i.title||i.issueId)}</option>`).join("")}</select><button class="btn primary" data-action="new-page">Add page</button><button class="btn" data-action="add-standard-pages">Add single-page layouts</button><button class="btn ok" data-action="load-current-voy">Load Current VOY</button></div>
        <div class="admin-table">${pages.length?pages.map(pageRow).join(""):`<div class="empty">No pages in this issue yet.</div>`}</div>
      </div>
      <div class="panel scroll"><h3>Layout templates</h3><div class="template-grid">${templates.map(t=>templateCard(t,activeTemplate)).join("")}</div></div>
    </div>
    <div class="panel scroll">
      <h3>Page editor</h3>
      <p id="builderSaveNotice" class="help" role="status">${esc(builderSaveNotice)}</p>
      <div class="mm-page-actions"><button class="btn" data-action="move-page-up" ${builderDraft||builderSavePending()?"disabled":""}>Move up</button><button class="btn" data-action="move-page-down" ${builderDraft||builderSavePending()?"disabled":""}>Move down</button><button class="btn" data-action="copy-page" ${!p.pageId||builderSavePending()?"disabled":""}>Duplicate as draft</button><button class="btn" data-action="reuse-page-layout" ${!p.pageId||builderSavePending()?"disabled":""}>Reuse layout</button><button class="btn bad" data-action="delete-current-page" ${builderSavePending()?"disabled":""}>${builderDraft?"Discard draft":"Remove page"}</button></div>
      ${pageEditorForm(p)}
    </div>
    <div class="stack">
      <div class="panel" style="display:flex;flex-direction:column;min-height:0">
        <h3>Live page preview</h3>
        <div class="row" style="margin-bottom:8px"><button class="btn" data-action="toggle-bleed">Bleed / safety</button><button class="btn primary" data-action="print-page">Print page layout</button><button class="btn" data-action="print-page-text">Print full-text review</button></div>
        <p id="voyPreviewStatus" class="voy-preview-status" role="status" hidden></p>
        <div class="mag-preview-wrap" id="voyPagePreview">${magPreview(p)}</div>
        <details class="voy-preview-spread" id="voySpreadPreviewDetails" hidden><summary>Preview facing pages</summary><p id="voySpreadStatus" class="help" role="status"></p><div class="mag-preview-wrap voy-spread-preview-pair" id="voySpreadPreview"></div></details>
        <details class="voy-preview-article"><summary>Read full text</summary><div id="voyArticlePreviewContent">${window.SKANDI_VOY_RENDERER?.renderArticle(p,issue||{})||""}</div></details>
      </div>
    </div>
  </div>`;
  scheduleVoyPreview();
}
function templateCard(t,active){return `<div class="template-card ${t.cls} ${active===t.id?"active":""}" data-template="${esc(t.id)}"><div class="template-thumb"><span class="t-block dark"></span><span class="t-block light"></span><span class="t-block"></span></div><div class="template-title">${esc(t.title)}</div><div class="template-sub">${esc(t.sub)}</div></div>`}
function pageEditorForm(p={}){
  return `<div class="admin-grid">
    <div class="field"><label class="label">Page No.</label><input id="pageNo" class="input" type="number" min="1" max="500" step="1" value="${esc(p.pageNo||nextPageNo())}"></div>
    <div class="field"><label class="label">Template</label><select id="pageTemplate">${templates.map(t=>`<option value="${t.id}" ${String(p.template||"cover")===t.id?"selected":""}>${esc(t.title)}</option>`).join("")}</select></div>
    <div class="field"><label class="label">Status</label><select id="pageStatus" ${builderDraft?"disabled":""}>${(builderDraft?["DRAFT"]:["DRAFT","IN PROGRESS","REVIEW","APPROVED","PUBLISHED"]).map(s=>`<option ${String(p.status||"DRAFT")===s?"selected":""}>${s}</option>`).join("")}</select></div>
    <div class="field"><label class="label">Category</label><input id="pageCategory" class="input" value="${esc(p.category||"")}" placeholder="Destinations"></div>
    <div class="field wide"><label class="label">Kicker</label><input id="pageKicker" class="input" value="${esc(p.kicker||"")}" placeholder="Mediterranean Escape"></div>
    <div class="field wide"><label class="label">Title / headline</label><input id="pageTitle" class="input" value="${esc(p.title||"")}" placeholder="Island light, slow mornings and blue horizons"></div>
    <div class="field full"><label class="label">Deck / standfirst</label><textarea id="pageDeck" placeholder="Short lead paragraph for the page">${esc(p.deck||"")}</textarea></div>
    <div class="field full"><label class="label">Body copy</label><textarea id="pageBody" style="min-height:180px" placeholder="Magazine article copy, destination guide, offer text or advertorial">${esc(p.body||"")}</textarea></div>
    <div class="field wide"><label class="label">Hero image asset (public image library only)</label><input id="pageImageUrl" class="input" value="${esc(p.imageUrl||"")}" placeholder="Select or upload a Supabase asset" readonly></div>
    <div class="field"><label class="label">Hero image fit</label><select id="pageImageFit"><option ${String(p.imageFit||"cover")==="cover"?"selected":""}>cover</option><option ${String(p.imageFit||"")==="contain"?"selected":""}>contain</option></select></div>
    <div class="field"><label class="label">Hero image position</label><input id="pageImagePosition" class="input" value="${esc(p.imagePosition||"center center")}" placeholder="center 45%"></div>
    <div class="field wide"><label class="label">Secondary image asset</label><input id="pageSecondaryImageUrl" class="input" value="${esc(p.secondaryImageUrl||"")}" placeholder="Select or upload a Supabase asset" readonly></div>
    <div class="field wide"><label class="label">Image credit / license</label><input id="pageImageCredit" class="input" value="${esc(p.imageCredit||"")}" placeholder="Photographer / Provider / License"></div>
    <div class="field"><label class="label">Destination</label><input id="pageDestination" class="input" value="${esc(p.destination||"")}" placeholder="Mallorca"></div>
    <div class="field"><label class="label">CTA label</label><input id="pageCtaLabel" class="input" value="${esc(p.ctaLabel||"")}"></div>
    <div class="field wide"><label class="label" for="pageCtaPath">CTA public SKANDI path</label><input id="pageCtaPath" class="input" value="${esc(p.ctaPath||"")}" placeholder="/destinations" aria-describedby="pageCtaPathHelp"><small id="pageCtaPathHelp">Use a registered public SKANDI path, such as /destinations, /skandi-club or /. For an external booking link, use the item's Booking URL.</small></div>
    <div class="mm-page-style-grid">
      <div class="field"><label class="label">Background color</label><input id="pageBackgroundColor" class="input" type="color" value="${esc(normalizeHex(p.backgroundColor,"#ffffff"))}"></div>
      <div class="field"><label class="label">Text color</label><input id="pageTextColor" class="input" type="color" value="${esc(normalizeHex(p.textColor,"#103154"))}"></div>
      <div class="field"><label class="label">Accent color</label><input id="pageAccentColor" class="input" type="color" value="${esc(normalizeHex(p.accentColor,"#4dcad6"))}"></div>
      <div class="field"><label class="label">Heading font</label><select id="pageHeadingFont">${fontOptions(p.headingFont||"Montserrat")}</select></div>
      <div class="field"><label class="label">Body font</label><select id="pageBodyFont">${fontOptions(p.bodyFont||"Inter")}</select></div>
      <div class="field wide"><label class="label">Footer text</label><input id="pageFooterText" class="input" value="${esc(p.footerText||"VOY by SKANDI · skanditravels.com")}"></div>
      <div class="mm-template-note">This template has structured, repeatable content. Edit the items below visually, including Supabase image/logo assets. You can add, remove and reorder items without editing HTML.</div>
      ${renderBlockEditor(p)}
      <details class="mm-block-source"><summary>Advanced JSON source</summary><div class="field full" style="margin-top:6px"><label class="label">Template data (JSON array)</label><textarea id="pageBlocks" style="min-height:150px">${esc(formatBlocks(p.blocks))}</textarea></div></details>
    </div>
    <div class="field full"><label class="label">SEO / social notes</label><textarea id="pageSeoNotes">${esc(p.seoNotes||"")}</textarea></div>
  </div>
  <div class="row" style="margin-top:8px"><button class="btn primary" data-action="save-page" ${!state.voyLoaded||builderSavePending()?"disabled":""}>Save page</button><button class="btn" type="button" data-media-writing="pageBody">Writing assistant</button><button class="btn" data-panel="quality">Review SEO</button></div>`;
}
function normalizeHex(value,fallback){const v=String(value||"").trim();return /^#[0-9a-f]{6}$/i.test(v)?v:fallback}
function fontOptions(selected){return ["Montserrat","Inter","Playfair Display","Cormorant Garamond","Georgia","Arial"].map(f=>`<option ${selected===f?"selected":""}>${f}</option>`).join("")}
function parseBlocks(value){
  if(Array.isArray(value))return value;
  if(!value)return [];
  try{const parsed=JSON.parse(value);return Array.isArray(parsed)?parsed:[]}catch(e){return []}
}
function formatBlocks(value){const blocks=parseBlocks(value);return blocks.length?JSON.stringify(blocks,null,2):"[]"}
function collectPage(){
  const issueId=currentIssueId()||state.selectedIssueId||"";
  const p=currentPage()||{};
  let blocks=collectVisualBlocks();if(!blocks){try{blocks=JSON.parse($("pageBlocks").value||"[]");if(!Array.isArray(blocks))throw new Error("array")}catch(e){throw new Error("Template data must be a valid JSON array.")}}
  return {pageId:p.pageId||p._id||uid("PAGE"),issueId,pageNo:Number($("pageNo").value||0),template:$("pageTemplate").value,status:$("pageStatus").value,category:$("pageCategory").value.trim(),kicker:$("pageKicker").value.trim(),title:$("pageTitle").value.trim(),deck:$("pageDeck").value.trim(),body:$("pageBody").value.trim(),imageUrl:$("pageImageUrl").value.trim(),secondaryImageUrl:$("pageSecondaryImageUrl").value.trim(),imageCredit:$("pageImageCredit").value.trim(),imageFit:$("pageImageFit")?.value||"cover",imagePosition:$("pageImagePosition")?.value.trim()||"center center",destination:$("pageDestination").value.trim(),ctaLabel:$("pageCtaLabel").value.trim(),ctaPath:$("pageCtaPath").value.trim(),backgroundColor:$("pageBackgroundColor").value,textColor:$("pageTextColor").value,accentColor:$("pageAccentColor").value,headingFont:$("pageHeadingFont").value,bodyFont:$("pageBodyFont").value,footerText:$("pageFooterText").value.trim(),blocks,seoNotes:$("pageSeoNotes").value.trim(),updatedAt:new Date().toISOString()};
}
function nextPageNo(){return issuePages().reduce((m,p)=>Math.max(m,Number(p.pageNo||0)),0)+1}
function magPreview(p={},issue=currentIssue()||{}){
  const renderer=window.SKANDI_VOY_RENDERER;
  if(!renderer)return '<div class="empty">The magazine preview could not load. Refresh and try again.</div>';
  return `<div class="mag-page bleed">${renderer.renderPage(p,issue)}</div>`;
}
let voyPreviewFrame=0,voyPreviewObserver=null;
function measureVoyPreview(){
  const host=$("voyPagePreview"),statusEl=$("voyPreviewStatus");
  if(!host||!statusEl)return;
  const clipped=window.SKANDI_VOY_RENDERER?.measureOverflow(host);
  const messages=JSON.parse(statusEl.dataset.validation||"[]");
  if(clipped===true)messages.push("Content exceeds this page. Read the full text and adjust the layout before publishing.");
  statusEl.textContent=messages.join(" ");statusEl.hidden=!messages.length;
  statusEl.dataset.overflow=clipped===null?"unmeasured":String(clipped);
}
function refreshVoyPreview(){
  const host=$("voyPagePreview"),statusEl=$("voyPreviewStatus"),article=$("voyArticlePreviewContent"),renderer=window.SKANDI_VOY_RENDERER;
  if(!host||!statusEl||!renderer)return;
  let page;try{page=collectPage()}catch(error){statusEl.textContent=error.message||"Check the page fields.";statusEl.hidden=false;return}
  host.innerHTML=magPreview(page);
  if(article)article.innerHTML=renderer.renderArticle(page,currentIssue()||{});
  const validation=renderer.validatePage(page);
  const spread=renderer.validateSpread(page,issuePages());
  const details=$("voySpreadPreviewDetails"),pair=$("voySpreadPreview"),spreadStatus=$("voySpreadStatus");
  if(details&&pair&&spreadStatus){details.hidden=!spread;spreadStatus.textContent=spread?.message||"";pair.hidden=!spread?.valid;pair.innerHTML=spread?.valid?spread.pages.map(item=>magPreview(item)).join(""):"";}
  statusEl.dataset.validation=JSON.stringify([...validation.errors,...validation.warnings,...(spread&&!spread.valid?[spread.message]:[])]);
  for(const image of host.querySelectorAll("img"))image.addEventListener("load",measureVoyPreview,{once:true});
  if(voyPreviewObserver)voyPreviewObserver.disconnect();
  if(typeof ResizeObserver==="function"){voyPreviewObserver=new ResizeObserver(measureVoyPreview);voyPreviewObserver.observe(host)}
  measureVoyPreview();
  if(document.fonts?.ready)document.fonts.ready.then(measureVoyPreview);
}
function scheduleVoyPreview(){
  if(voyPreviewFrame)cancelAnimationFrame(voyPreviewFrame);
  voyPreviewFrame=requestAnimationFrame(()=>{voyPreviewFrame=0;refreshVoyPreview()});
}
function printVoyPages(pages,fullText=false,options={}){
  if(!Array.isArray(pages)||!pages.length){actionError("Add a page to this issue before printing.");return}
  if(pages.some(page=>!String(page.title||"").trim())){actionError("Add a title to every page before printing.");return}
  const renderer=window.SKANDI_VOY_RENDERER;
  if(!renderer||typeof window.print!=="function"){actionError("Review printing is not available in this browser.");return}
  if(voyPrintCleanup)voyPrintCleanup();
  const issue=options.issue||currentIssue()||{},paper=options.paper==="letter"?"letter":"a4",review=options.review===true;
  const root=document.createElement("div");root.id="voy-print-root";
  if(fullText)root.classList.add("voy-print-text");
  if(review){root.classList.add("voy-print-review");root.dataset.paper=paper;root.dataset.source=options.source==="snapshot"?"snapshot":"editorial";}
  const header=page=>`<header class="voy-proof-label"><strong>VOY · REVIEW COPY</strong><span>${esc(issue.title||"VOY Magazine")} · ${options.source==="snapshot"?"Publication revision "+esc(issue.revision):"Loaded editorial pages"} · Page ${esc(page.pageNo||"—")}${options.source==="snapshot"?"":" · "+esc(page.status||"DRAFT")}</span></header>`;
  if(review)root.innerHTML=pages.map(page=>`<section class="${fullText?"voy-print-article":"voy-review-sheet"}">${header(page)}${fullText?renderer.renderArticle(page,issue):magPreview(page,issue)}</section>`).join("");
  else if(fullText)root.innerHTML=pages.map(page=>`<section class="voy-print-article">${renderer.renderArticle(page,issue)}</section>`).join("");
  else root.innerHTML=pages.map(page=>magPreview(page,issue)).join("");
  document.body.appendChild(root);document.body.classList.add("voy-printing");
  const cleanup=()=>{document.body.classList.remove("voy-printing");root.remove();window.removeEventListener("afterprint",cleanup);if(voyPrintCleanup===cleanup)voyPrintCleanup=null};
  voyPrintCleanup=cleanup;window.addEventListener("afterprint",cleanup,{once:true});
  try{window.print()}catch(error){cleanup();actionError("Unable to open the browser print dialog.")}
}
function reviewPaperControl(){
  return `<div class="field voy-review-paper"><label class="label">Review paper</label><select data-review-paper aria-label="Review paper size"><option value="a4" ${reviewPaper==="a4"?"selected":""}>A4 (210 × 297 mm)</option><option value="letter" ${reviewPaper==="letter"?"selected":""}>US Letter (8.5 × 11 in)</option></select></div>`;
}
function renderArticles(){
  const q=String($("globalQuery")?.value||"").toLowerCase();
  const items=state.articles.filter(a=>!q||[a.title,a.destination,a.writer,a.status,a.tags].join(" ").toLowerCase().includes(q));
  const article=currentArticle()||{};
  $("panel-articles").innerHTML=`
  <div class="split">
    <div class="panel scroll"><h3>Editorial article board</h3><div class="row" style="margin-bottom:8px"><button class="btn primary" data-action="new-article">New article brief</button><button class="btn" data-action="request-pr-brief">Generate PR brief</button></div>
      <div class="admin-table">${items.length?items.map(a=>`<article class="admin-row"><div><div class="news-meta">${pill(a.status)}<span class="pill">${esc(a.destination||"General")}</span><span class="pill">${esc(a.contentType||"Feature")}</span></div><div class="item-title">${esc(a.title||"Untitled article")}</div><div class="item-sub">${esc(a.writer||"Unassigned")} · ${esc((a.brief||"").slice(0,150))}</div></div><div class="row"><button class="btn" data-edit-article="${esc(a.articleId||a._id)}">Edit</button><button class="btn bad" data-delete-article="${esc(a.articleId||a._id)}">Delete</button></div></article>`).join(""):`<div class="empty">No article briefs yet.</div>`}</div>
    </div>
    <div class="panel scroll"><h3>Article brief / assignment</h3>${articleForm(article)}</div>
  </div>`;
}
function articleForm(a={}){
  return `<div class="admin-grid">
    <div class="field wide"><label class="label">Title</label><input id="articleTitle" class="input" value="${esc(a.title||"")}" placeholder="36 Hours in Palma"></div>
    <div class="field"><label class="label">Type</label><select id="articleType">${["Feature","Destination Guide","Hotel Spotlight","Advertorial","Interview","Food & Culture","Shopping","Itinerary"].map(x=>`<option ${String(a.contentType||"Feature")===x?"selected":""}>${x}</option>`).join("")}</select></div>
    <div class="field"><label class="label">Status</label><select id="articleStatus">${["DRAFT","IN PROGRESS","REVIEW","APPROVED","READY","PUBLISHED"].map(x=>`<option ${String(a.status||"DRAFT")===x?"selected":""}>${x}</option>`).join("")}</select></div>
    <div class="field"><label class="label">Writer</label><input id="articleWriter" class="input" value="${esc(a.writer||"")}"></div>
    <div class="field"><label class="label">Deadline</label><input id="articleDeadline" type="date" class="input" value="${esc(String(a.deadline||"").slice(0,10))}"></div>
    <div class="field"><label class="label">Destination</label><input id="articleDestination" class="input" value="${esc(a.destination||"")}"></div>
    <div class="field"><label class="label">Target words</label><input id="articleTargetWords" type="number" class="input" value="${esc(a.targetWords||900)}"></div>
    <div class="field wide"><label class="label">Tags</label><input id="articleTags" class="input" value="${esc(arr(a.tags).join(", "))}" placeholder="Mallorca, luxury, families"></div>
    <div class="field full"><label class="label">Editorial brief</label><textarea id="articleBrief">${esc(a.brief||"")}</textarea></div>
    <div class="field full"><label class="label">SEO title / meta description</label><textarea id="articleSeo">${esc(a.seo||"")}</textarea></div>
    <div class="field full"><label class="label">Social copy / PR hook</label><textarea id="articleSocial">${esc(a.socialCopy||"")}</textarea></div>
  </div>
  <div class="row" style="margin-top:8px"><button class="btn primary" data-action="save-article">Save article</button><button class="btn" data-action="send-approval">Send approval</button><button class="btn" type="button" data-media-writing="articleBrief">Writing assistant</button></div>`;
}
function collectArticle(){
  const a=currentArticle()||{};
  return {articleId:a.articleId||a._id||state.selectedArticleId||uid("ARTICLE"),issueId:currentIssueId(),title:$("articleTitle").value.trim(),contentType:$("articleType").value,status:$("articleStatus").value,writer:$("articleWriter").value.trim(),deadline:$("articleDeadline").value,destination:$("articleDestination").value.trim(),targetWords:Number($("articleTargetWords").value||0),tags:arr($("articleTags").value),brief:$("articleBrief").value.trim(),seo:$("articleSeo").value.trim(),socialCopy:$("articleSocial").value.trim(),updatedAt:new Date().toISOString()};
}
function renderAssets(){
  const panel=$("panel-assets");
  const references=state.assets.length?state.assets.map(assetCard).join(""):`<div class="empty">No VOY editorial references.</div>`;
  const results=state.assetResults.length?state.assetResults.map(assetCard).join(""):`<div class="empty">No external references loaded.</div>`;
  if(panel.querySelector("[data-mc-library-host]")){
    const voy=panel.querySelector("[data-mc-voy-references]"),external=panel.querySelector("[data-mc-external-results]");
    if(voy&&voy.innerHTML!==references)voy.innerHTML=references;
    if(external&&external.innerHTML!==results)external.innerHTML=results;
    return;
  }
  panel.innerHTML=`<div class="mc-assets-layout">
    <section class="panel scroll mc-assets-primary" data-mc-library-host><h3>Asset Library</h3></section>
    <details class="mc-asset-detail"><summary>VOY editorial references</summary><div class="panel scroll"><div class="row"><button class="btn" data-action="audit-asset-licenses">Review asset information</button></div><div class="asset-grid" data-mc-voy-references>${references}</div></div></details>
    <details class="mc-asset-detail"><summary>External media references</summary><div class="panel scroll"><p class="help">Search Wikimedia Commons and Openverse in the Page Editor.</p><button class="btn" data-panel="websiteeditor">Open page editor</button><div class="asset-grid" data-mc-external-results>${results}</div></div></details>
  </div>`;
}
function assetCard(a){return `<div class="asset-card"><div class="asset-img" style="${a.thumbUrl||a.imageUrl?`background-image:url('${esc(a.thumbUrl||a.imageUrl)}')`:""}">${a.thumbUrl||a.imageUrl?"":"IMAGE"}</div><div class="asset-body"><div class="asset-title">${esc(a.title||a.provider||"Media reference")}</div><div class="asset-meta">${esc(a.creator||"")} · ${esc(a.license||"license")}<br>${esc(a.provider||"")}<br><b>Reference only · add an approved image to the library before use</b></div><div class="row" style="margin-top:7px"><button class="btn" data-import-asset="${esc(a.assetId||a.id||a.url||"")}">Save reference</button></div></div></div>`}
function renderResearch(){
  const panel=$("panel-research");
  if(!panel.querySelector("[data-media-research]"))panel.innerHTML=`<div data-media-research></div>`;
}

function isAdCampaign(c={}){return String(c.scope||"").toUpperCase()==="VOY_ADVERTISING"||String(c.presentationKind||"").toUpperCase()==="ADVERTISING_CAMPAIGN"}
function marketingCampaigns(){return state.campaigns.filter(c=>!isAdCampaign(c)&&String(c.scope||"").toUpperCase()!=="WEBSITE")}
function campaignOptions(values,selected){return [...new Set([...(selected?[selected]:[]),...values])].map(v=>`<option value="${esc(v)}" ${v===selected?"selected":""}>${esc(v)}</option>`).join("")}
function adCampaigns(){return state.campaigns.filter(isAdCampaign)}
function adCampaignPending(){return [...pendingActions.values()].some(item=>item.type==="VOY_ADMIN_SAVE_CAMPAIGN")}
function adPageOptions(issueId,selected=""){
  const pages=state.pages.filter(p=>p.issueId===issueId&&p.template==="advertisement"&&Number(p.pageNo)>=2).sort((a,b)=>Number(a.pageNo)-Number(b.pageNo));
  const missing=selected&&!pages.some(p=>(p.pageId||p._id)===selected);
  return '<option value="">Unassigned</option>'+ (missing?`<option value="${esc(selected)}" selected>Saved assignment unavailable — review</option>`:"")+pages.map(p=>`<option value="${esc(p.pageId||p._id)}" ${(p.pageId||p._id)===selected?"selected":""}>Page ${esc(p.pageNo)} · ${esc(p.title||"Advertisement")}</option>`).join("");
}
function adScheduleLabel(c){if(c.status==="ARCHIVED")return "Archived";if(c.status==="ON_HOLD")return "On hold";if(!c.startDate||!c.endDate)return "Unscheduled";if(c.endDate<today())return "Planned window ended";if(c.startDate>today())return "Future window";return "Within planned window"}
function adPlacementLabel(value){return ({FULL_PAGE:"Full page",INSIDE_FRONT:"Inside front",BACK_COVER:"Back cover"})[value]||value||"Unassigned"}
function adPageLabel(c){const p=state.pages.find(p=>p.issueId===c.issueId&&(p.pageId||p._id)===c.pageId);return p?`Page ${p.pageNo} · ${p.title||"Advertisement"} · Editorial: ${p.status||"DRAFT"}`:c.pageId?"Assigned page unavailable":"Unassigned"}
function adPlacementConflicts(c){return adCampaigns().filter(x=>recordId(x)!==recordId(c)&&x.issueId===c.issueId&&x.pageId&&x.pageId===c.pageId&&x.status!=="ARCHIVED"&&x.status!=="ON_HOLD"&&c.status!=="ARCHIVED"&&c.status!=="ON_HOLD")}
function renderAdvertisingCampaigns(){
  const current=adCampaigns().find(c=>recordId(c)===state.editingAdCampaignId)||{};
  const issueId=current.issueId??currentIssueId(),pageId=current.pageId||"";
  const missing=issueId&&!state.issues.some(i=>(i.issueId||i._id)===issueId&&i.publishStatus!=="ARCHIVED");
  const issueOptions='<option value="">Unassigned</option>'+ (missing?`<option value="${esc(issueId)}" selected>Saved issue unavailable — review</option>`:"")+state.issues.filter(i=>i.publishStatus!=="ARCHIVED").map(i=>`<option value="${esc(i.issueId||i._id)}" ${(i.issueId||i._id)===issueId?"selected":""}>${esc(i.title||i.issueId)}</option>`).join("");
  return `<section class="panel voy-ad-planning"><div class="row"><h3>VOY advertising planning</h3><button class="btn" data-action="new-ad-campaign">New advertising plan</button></div>
  <p class="help">Internal planning only. Dates and placements do not reserve inventory, authorize a sale, publish a page or expire an immutable magazine. Do not enter rates, contract documents or personal contact details. Financial approval and billing stay in their authorized systems.</p>
  <div class="split"><div><div class="admin-grid">
  <input type="hidden" id="adExpectedUpdatedAt" value="${esc(current.updatedAt||"")}">
  <div class="field wide"><label class="label" for="adCampaignName">Campaign name</label><input id="adCampaignName" class="input" maxlength="240" value="${esc(current.name||"")}"></div>
  <div class="field wide"><label class="label" for="adAdvertiserName">Public advertiser / brand name</label><input id="adAdvertiserName" class="input" maxlength="240" value="${esc(current.advertiserName||"")}"></div>
  <div class="field wide"><label class="label" for="adIssueId">Issue</label><select id="adIssueId">${issueOptions}</select></div>
  <div class="field wide"><label class="label" for="adPageId">Saved advertisement page</label><select id="adPageId">${adPageOptions(issueId,pageId)}</select></div>
  <div class="field"><label class="label" for="adPlacement">Placement</label><select id="adPlacement">${["FULL_PAGE","INSIDE_FRONT","BACK_COVER"].map(v=>`<option value="${v}" ${(current.placement||"FULL_PAGE")===v?"selected":""}>${adPlacementLabel(v)}</option>`).join("")}</select></div>
  <div class="field"><label class="label" for="adStatus">Planning status</label><select id="adStatus">${campaignOptions(current.campaignId||current.entityId?["DRAFT","REVIEW","ON_HOLD","ARCHIVED"]:["DRAFT","REVIEW","ON_HOLD"],current.status||"DRAFT")}</select></div>
  <div class="field"><label class="label" for="adStartDate">Planned start (UTC date)</label><input id="adStartDate" type="date" class="input" value="${esc(current.startDate||"")}"></div>
  <div class="field"><label class="label" for="adEndDate">Planned end (UTC date)</label><input id="adEndDate" type="date" class="input" value="${esc(current.endDate||"")}"></div>
  </div><p class="help" id="adPlacementHint" role="status">${esc(adPageLabel(current))}</p>
  <div class="row"><button class="btn primary" data-action="save-ad-campaign" ${!state.voyLoaded||adCampaignPending()?"disabled":""}>Save advertising plan</button><span id="adSaveStatus" role="status">${esc(state.campaignSaveNotice||"")}</span></div></div>
  <div><h4>Advertising plans</h4>${adCampaigns().map(c=>`<article class="admin-row"><div><div class="news-meta">${pill(c.status||"DRAFT")}<span class="pill">${esc(adScheduleLabel(c))}</span></div><div class="item-title">${esc(c.name||"Untitled plan")} · ${esc(c.advertiserName||"")}</div><div class="item-sub">${esc(state.issues.find(i=>(i.issueId||i._id)===c.issueId)?.title||"Unassigned issue")} · ${esc(adPlacementLabel(c.placement))} · ${esc(adPageLabel(c))}</div><div class="item-sub">${esc([c.startDate,c.endDate].filter(Boolean).join(" to "))}${adPlacementConflicts(c).length?" · Check duplicate page assignments":""}</div></div><button class="btn" data-edit-ad-campaign="${esc(recordId(c))}">Edit</button></article>`).join("")||'<div class="empty">No advertising plans yet.</div>'}</div></div></section>`;
}
function collectAdCampaign(){
  return {scope:"VOY_ADVERTISING",presentationKind:"ADVERTISING_CAMPAIGN",campaignId:state.editingAdCampaignId||uid("VOY-AD"),
    expectedUpdatedAt:$("adExpectedUpdatedAt").value,issueId:$("adIssueId").value,pageId:$("adPageId").value,
    name:$("adCampaignName").value.trim(),advertiserName:$("adAdvertiserName").value.trim(),placement:$("adPlacement").value,status:$("adStatus").value,startDate:$("adStartDate").value,endDate:$("adEndDate").value};
}
function updateAdPlacementHint(){
  if(!$("adPlacementHint"))return;
  const c=collectAdCampaign();
  $("adPlacementHint").textContent=adPageLabel(c)+(adPlacementConflicts(c).length?" · Another non-archived plan references this page. Review before any commercial commitment.":"");
}
function changeCampaignEditor(field,id){
  if(adCampaignPending()){actionError("Wait for the pending campaign save to be confirmed.");return}
  if(dirtyPanels.has("campaign")&&!confirm("Discard unsaved campaign changes?"))return;
  dirtyPanels.delete("campaign");state[field]=id;state.campaignSaveNotice="";renderCampaign();
}
const AD_EVIDENCE_LABELS={UNASSIGNED:"No page assigned",ISSUE_ARCHIVED:"Issue archived",ISSUE_NOT_PUBLISHED:"Issue not published",SNAPSHOT_UNAVAILABLE:"Snapshot unavailable",PAGE_NOT_PUBLISHED:"Page not in current publication",NOT_ADVERTISEMENT:"Published page is not an advertisement",PLACEMENT_MISMATCH:"Published page position differs",SNAPSHOT_MATCH:"Published placement matches"};
let adReportSequence=0;
function renderAdReport(){
  const report=state.adReport,issueId=report.issueId||currentIssueId(),result=report.result;
  const issues=state.issues.map(i=>({id:i.issueId||i._id,title:i.title||i.issueId})).filter(i=>i.id);
  const options='<option value="">Select issue</option>'+issues.map(i=>`<option value="${esc(i.id)}" ${i.id===issueId?"selected":""}>${esc(i.title)}</option>`).join("");
  const rows=Array.isArray(result?.placements)?result.placements:[];
  const summary=result?`<div class="voy-ad-report-summary"><div><span class="label">Issue status</span><strong>${esc(result.issueStatus||"Unknown")}</strong></div><div><span class="label">Current publication revision</span><strong>${result.revision==null?"Unavailable":esc(result.revision)}</strong></div><div><span class="label">Publication date (UTC)</span><strong>${esc(result.publishedAt?.slice(0,10)||"Unavailable")}</strong></div><div><span class="label">Matching page assignments</span><strong>${rows.filter(row=>row.evidence==="SNAPSHOT_MATCH").length} / ${rows.length}</strong></div></div>
  <p class="help">Snapshot: ${esc(result.snapshotStatus||"Unknown")} · Checked: ${esc(result.generatedAt||"")}</p>
  <div class="voy-ad-report-measurement"><strong>Engagement</strong><span>Impressions: Not measured</span><span>Clicks: Not measured</span><span>CTR: Not measured</span></div>
  ${rows.length?`<div class="voy-ad-report-table-wrap"><table class="voy-ad-report-table"><thead><tr><th>Advertiser / campaign</th><th>Plan</th><th>Published placement evidence</th></tr></thead><tbody>${rows.map(row=>`<tr><td><strong>${esc(row.advertiserName)}</strong><div>${esc(row.name)}</div></td><td>${esc(adPlacementLabel(row.placement))}<div>${esc(row.planningStatus)}</div><div>${esc([row.startDate,row.endDate].filter(Boolean).join(" to ")||"Unscheduled")}</div></td><td><strong>${esc(AD_EVIDENCE_LABELS[row.evidence]||"Evidence unavailable")}</strong><div>${row.publishedPageNo==null?"No published page verified":"Page "+esc(row.publishedPageNo)}</div>${row.duplicateAssignment?'<div>Review duplicate assignment</div>':""}</td></tr>`).join("")}</tbody></table></div>`:'<div class="empty">No saved advertising plans for this issue.</div>'}`:"";
  return `<section class="panel voy-ad-report"><h3>Published placement report</h3><p class="help">Internal snapshot evidence, not proof of live delivery or advertiser creative approval. Planning dates do not change published content.</p><div class="row"><div class="field"><label class="label" for="adReportIssueFilter">Issue</label><select id="adReportIssueFilter">${options}</select></div><button class="btn primary" data-action="load-ad-report" ${!state.voyLoaded||!issues.some(i=>i.id===issueId)||report.status==="loading"?"disabled":""}>Check published placements</button></div><p id="adReportStatus" role="status" class="help">${esc(report.message||"")}</p>${summary}</section>`;
}
function requestAdReport(){
  const issueId=$("adReportIssueFilter")?.value||"";
  if(!issueId||!state.voyLoaded)return;
  const requestId="voy-ad-report-"+Date.now()+"-"+(++adReportSequence);
  state.adReport={issueId,requestId,status:"loading",result:null,message:"Checking current publication…"};
  renderCampaign();post("VOY_ADVERTISING_REPORT_REQUEST",{issueId,requestId});
}
function renderCampaign(){
  const tabs=`<div class="row" role="group" aria-label="Campaign workspace" style="margin-bottom:12px"><button class="btn" data-action="open-marketing-campaigns" aria-pressed="${state.campaignView==="marketing"}">Marketing campaigns</button><button class="btn" data-action="open-ad-campaigns" aria-pressed="${state.campaignView==="advertising"}">VOY advertising</button><button class="btn" data-action="open-ad-report" aria-pressed="${state.campaignView==="report"}">Placement report</button></div>`;
  if(state.campaignView==="report"){$("panel-campaign").innerHTML=tabs+renderAdReport();return}
  if(state.campaignView==="advertising"){$("panel-campaign").innerHTML=tabs+renderAdvertisingCampaigns();return}
  const issue=currentIssue(),existing=state.campaigns.find(c=>recordId(c)===state.editingCampaignId&&!isAdCampaign(c))||{};
  $("panel-campaign").innerHTML=tabs+`
  <div class="split">
    <div class="panel scroll"><h3>PR / marketing campaign studio</h3>
      <div class="admin-grid">
        <div class="field wide"><label class="label">Campaign name</label><input id="campName" class="input" value="${esc(existing.name??issue?.title??"")}" placeholder="Summer Escapes 2026"></div>
        <div class="field"><label class="label">Audience</label><select id="campAudience">${campaignOptions(["Families","Couples","Luxury travellers","Students","Business travellers","Culture seekers"],existing.audience)}</select></div>
        <div class="field"><label class="label">Channel</label><select id="campChannel">${campaignOptions(["Magazine + web","Email","Social","Paid ads","PR release","Travel agency window"],existing.channel)}</select></div>
        <div class="field"><label class="label">Market</label><input id="campMarket" class="input" value="${esc(existing.market||"")}" placeholder="Sweden, Norway, Denmark"></div>
        <div class="field"><label class="label">CTA path</label><input id="campCtaPath" class="input" value="${esc(existing.ctaPath||"")}" placeholder="/destinations/greece"></div>
        <div class="field full"><label class="label">Campaign objective</label><textarea id="campObjective" placeholder="Increase bookings to Crete by positioning the destination as...">${esc(existing.objective||"")}</textarea></div>
        <div class="field full"><label class="label">Offer / product angle</label><textarea id="campOffer" placeholder="Family package, hotel collection, route launch, shoulder-season campaign...">${esc(existing.offer||"")}</textarea></div>
      </div>
      <div class="row" style="margin-top:8px"><button class="btn primary" data-action="generate-pr-brief">Generate PR brief</button><button class="btn" data-action="generate-social-pack">Social pack</button><button class="btn ok" data-action="save-campaign">Save campaign</button><button class="btn" data-action="new-campaign">New campaign</button><span role="status">${esc(state.campaignSaveNotice||"")}</span></div>
    </div>
    <div class="panel scroll"><h3>Campaign packages</h3>
      ${marketingCampaigns().length?marketingCampaigns().map(c=>`<article class="admin-row"><div><div class="news-meta">${pill(c.status||"DRAFT")}<span class="pill">${esc(c.channel||"Magazine")}</span></div><div class="item-title">${esc(c.name)}</div><div class="item-sub">${esc(c.objective||"")}</div></div><button class="btn" data-edit-campaign="${esc(recordId(c))}">Edit</button></article>`).join(""):`<div class="empty">No campaigns yet.</div>`}
    </div>
  </div>`;
}
function collectCampaign(){
  const existing=marketingCampaigns().find(c=>recordId(c)===state.editingCampaignId)||{};
  return {...existing,campaignId:state.editingCampaignId||uid("CAMPAIGN"),issueId:existing.issueId??currentIssueId(),name:$("campName")?.value.trim()??existing.name??currentIssue()?.title??"",audience:$("campAudience")?.value??existing.audience??"",channel:$("campChannel")?.value??existing.channel??"",market:$("campMarket")?.value.trim()??existing.market??"",ctaPath:$("campCtaPath")?.value.trim()??existing.ctaPath??"",objective:$("campObjective")?.value.trim()??existing.objective??"",offer:$("campOffer")?.value.trim()??existing.offer??"",status:existing.status||"DRAFT",createdAt:existing.createdAt||new Date().toISOString()};
}

function readinessStats(){
  const issue=currentIssue();
  const pages=issuePages();
  const selectedIssueId=currentIssueId();
  const articleDrafts=state.articles.filter(a=>String(a.issueId||a.issueRef||"")===String(selectedIssueId)&&["DRAFT","REVIEW"].some(status=>String(a.status||"").toUpperCase().includes(status))).length;
  const pageWarnings=pages.reduce((n,p)=>n+[
    !p.title,
    !p.deck,
    !p.imageUrl && !["ad","catalogue"].includes(String(p.template||"")),
    p.imageUrl && !p.imageCredit,
    String(p.body||"").length<180 && !["cover","ad"].includes(String(p.template||""))
  ].filter(Boolean).length,0);
  const assetWarnings=(state.assets||[]).filter(a=>!a.license||!a.creator||!a.sourceUrl).length;
  const score=Math.max(0,100-(articleDrafts*6)-(pageWarnings*5)-(assetWarnings*8));
  return {issue,pages,articleDrafts,pageWarnings,assetWarnings,score};
}
function printQaData(){
  const issue=currentIssue(),rows=issuePages(),renderer=window.SKANDI_VOY_RENDERER;
  const issueErrors=[],issueWarnings=[],numbers=new Map(),ids=new Map();
  if(!state.voyLoaded||!issue)issueErrors.push("Select a loaded issue.");
  else if(!rows.length)issueErrors.push("No saved pages in this issue.");
  if(issue?.publishStatus==="ARCHIVED")issueErrors.push("The issue is archived.");
  if(rows.length>500)issueErrors.push("Issue exceeds the 500-page limit.");
  if(builderDraft||dirtyPanels.has("builder")||builderSavePending())issueErrors.push("Unsaved or pending page changes exist. Save or discard them before issue publication or printing.");
  if([...pendingActions.values()].some(item=>["VOY_ADMIN_SAVE_PAGES","VOY_ADMIN_SAVE_ISSUE_PACKAGE"].includes(item.type)))issueErrors.push("A batch page save is pending confirmation.");
  if(!renderer)issueErrors.push("Shared page validator is unavailable.");
  for(const page of rows){const n=Number(page.pageNo),id=page.pageId||page._id||"";numbers.set(n,(numbers.get(n)||0)+1);ids.set(id,(ids.get(id)||0)+1)}
  if(rows.length&&Array.from({length:Math.min(rows.length,500)},(_,index)=>index+1).some(n=>!numbers.has(n)))issueErrors.push("Page numbering must be consecutive from 1.");
  const hasText=value=>typeof value==="string"&&Boolean(value.trim());
  const pages=rows.map(page=>{
    const errors=[],warnings=[],number=Number(page.pageNo),id=page.pageId||page._id||"";
    if(!Number.isInteger(number)||number<1||number>500)errors.push("Invalid page number.");
    if(numbers.get(number)>1)errors.push("Duplicate page number.");
    if(!id||ids.get(id)>1)errors.push("Missing or duplicate page ID.");
    if(!["APPROVED","PUBLISHED"].includes(page.status))errors.push("Page requires editorial approval.");
    if(renderer){
      const check=renderer.validatePage(page);errors.push(...check.errors);warnings.push(...check.warnings);
      const spread=renderer.validateSpread(page,rows);if(spread&&!spread.valid)errors.push(spread.message);
    }
    if(!hasText(page.title))errors.push("Missing title.");
    if(!renderer?.templateIds.includes(page.template))errors.push("Unsupported or missing template.");
    if(Boolean(hasText(page.ctaLabel))!==Boolean(hasText(page.ctaPath)))errors.push("Supply both the page CTA label and path or clear both.");
    if((page.imageUrl||page.secondaryImageUrl)&&!hasText(page.imageCredit))warnings.push("Page image credit not recorded.");
    let blocks=page.blocks;
    if(typeof blocks==="string"){try{blocks=JSON.parse(blocks)}catch(_){blocks=null}}
    if(!Array.isArray(blocks)||blocks.length>100||blocks.some(block=>!block||typeof block!=="object"||Array.isArray(block)))errors.push("Structured items must contain up to 100 objects.");
    else blocks.forEach((block,index)=>{
      for(const field of ["targetPage","target_page","pageTarget","page","pageNo"]){
        const value=block[field];
        if(value==null||typeof value==="string"&&!value.trim())continue;
        if(!["number","string"].includes(typeof value)||!Number.isInteger(Number(value))||Number(value)<1||Number(value)>rows.length||numbers.get(Number(value))!==1)errors.push("Item "+(index+1)+": target page is missing or invalid.");
      }
      if((block.imageUrl||block.secondaryImageUrl||block.logoUrl)&&!hasText(block.imageCredit)&&!hasText(block.credit))warnings.push("Item "+(index+1)+": image credit not recorded.");
    });
    return {pageId:id,pageNo:page.pageNo,title:page.title,template:page.template,status:page.status||"DRAFT",errors:[...new Set(errors)],warnings:[...new Set(warnings)]};
  });
  if(rows.length&&rows[0].template!=="cover")issueWarnings.push("First page is not a cover template. Review the editorial flatplan.");
  const blockers=issueErrors.length+pages.reduce((sum,page)=>sum+page.errors.length,0);
  const notes=issueWarnings.length+pages.reduce((sum,page)=>sum+page.warnings.length,0);
  return {issueId:currentIssueId(),issueTitle:issue?.title||"",generatedAt:new Date().toISOString(),blockers,notes,issueErrors,issueWarnings,pages};
}
function qualityChecklist(){
  const page=currentPage()||{},article=currentArticle()||{},title=String(page.title||article.title||"").trim(),body=String(page.body||article.body||"").trim();
  const image=page.imageUrl||article.imageUrl,alt=page.imageAlt||article.imageAlt;
  return [
    ["Title",title?"Title is present.":"Add a title before review.",title?"ok":"warn"],
    ["Destination",page.destination||article.destination?"Destination is recorded; verify factual claims with sources.":"No destination is recorded.",page.destination||article.destination?"ok":"warn"],
    ["Headline length",title?`${title.length} characters. Check the length in context.`:"No title to check.",title?"ok":"warn"],
    ["Image description",!image?"No image selected for this item.":alt?"Image description is present.":"Add an image description.",!image||alt?"ok":"warn"],
    ["Body",body?`${body.split(/\s+/).length} words available for review.`:"No body text to review.",body?"ok":"warn"]
  ];
}
function makeQualityReport(kind){
  const page=currentPage(),article=currentArticle(),item=page||article,assets=Array.isArray(state.assets)?state.assets:[];
  if(["copy","accessibility","facts"].includes(kind)&&!item){actionError("Select a magazine page or article first.");return}
  const title=String(item?.title||"").trim(),body=String(item?.body||item?.summary||"").trim(),findings=[];
  if(kind==="copy"){
    if(!title)findings.push("Add a title.");
    if(!body)findings.push("Add body text before a copy review.");
    if(/ {2,}/.test(title+" "+body))findings.push("Repeated spaces found; review the copy.");
    if(/\b(\w+)\s+\1\b/i.test(body))findings.push("A repeated adjacent word was found; review it in context.");
    if(body.split(/[.!?]+/).some(sentence=>sentence.trim().split(/\s+/).length>35))findings.push("A sentence contains more than 35 words; consider whether it can be clearer.");
    if(!findings.length)findings.push("No basic spacing, repetition or sentence-length flags were found.");
    state.qualityResult={summary:"Basic copy checks",note:"These checks do not assess grammar, brand voice or factual accuracy.",findings};
  }else if(kind==="accessibility"){
    const img=item.imageUrl||"",alt=item.imageAlt||"",description=String(item.seo||item.deck||item.summary||"").trim();
    findings.push(title?`Title: ${title.length} characters.`:"Title is missing.");
    findings.push(description?`Description: ${description.length} characters.`:"No description is recorded.");
    findings.push(!img?"No image is selected.":alt?"An image description is recorded.":"The selected image has no recorded description.");
    state.qualityResult={summary:"Accessibility and search checks",note:"Review the actual published page, links and assistive-technology behavior separately.",findings};
  }else if(kind==="facts"){
    findings.push("Check prices, dates, hours, locations and travel requirements against current primary sources.");
    findings.push("Record the source and the date reviewed before publication.");
    state.qualityResult={summary:"Fact review guide",note:"This guide does not verify claims automatically.",findings};
  }else if(kind==="licenses"){
    if(!assets.length)findings.push("No asset records are loaded.");
    else {const missing=assets.filter(asset=>!(asset.license||asset.licenseName)||!(asset.creator||asset.credit)||!(asset.sourceUrl||asset.source_url));findings.push(`${assets.length} loaded asset record(s) reviewed for recorded source, credit and license fields.`);findings.push(`${missing.length} record(s) have one or more fields missing or not supplied in this view.`);}
    state.qualityResult={summary:"Asset information review",note:"Missing metadata does not establish that an asset is unlicensed; confirm rights with the source.",findings};
  }else{
    state.qualityResult={summary:"Editorial checklist",note:"A local review of the loaded information; it does not verify factual claims or usage rights.",findings:qualityChecklist().map(row=>row[0]+": "+row[1])};
  }
  renderQualityLab();
}
// Translation preparation is a local source worksheet, not a second
// edition registry or a claim of automatic translation. The locale subset
// is the requested EN/SV/NO/DA/FI scope of the current site's language list.
const VOY_WORKSHEET_LANGUAGES=[["EN","English"],["SV","Swedish"],["NO","Norwegian"],["DA","Danish"],["FI","Finnish"]];
const VOY_WORKSHEET_PAGE_FIELDS=["category","kicker","title","deck","body","destination","ctaLabel","footerText"];
const VOY_WORKSHEET_BLOCK_FIELDS=["title","subtitle","body","meta","kicker","stay","do","eat","gettingThere","seat","baggage","food","wifi","airport","loyalty","tip","booking","location","role","plan","note","label","caption","alt","imageAlt","cta","ctaLabel"];
const VOY_LOCALIZATION_LIMIT=4000000;
function emptyVoyLocalization(source="",target="",message=""){
  return {source,target,worksheet:null,entries:[],index:0,importText:"",previewReview:false,stale:false,message};
}
let localizationDraft=emptyVoyLocalization();
function hasVoyLocalizationWork(){
  return Boolean(localizationDraft.importText||localizationDraft.entries.some(entry=>entry.translation!==""));
}
function voyLocalizationBytes(text){
  return new TextEncoder().encode(text).byteLength;
}
function validVoyLocalizationStamp(record){
  return Number.isInteger(record?.revision)&&record.revision>=1&&typeof record.updatedAt==="string"&&Number.isFinite(Date.parse(record.updatedAt));
}
function localizationBlocked(){
  return !state.voyLoaded||!currentIssueId()||!issuePages().length||currentIssue()?.publishStatus==="ARCHIVED"||
    builderDraft||dirtyPanels.has("builder")||dirtyPanels.has("issues")||Boolean(publishJob)||
    [...pendingActions.values()].some(item=>/VOY_ADMIN_SAVE_(PAGE|ISSUE)/.test(item.type));
}
function buildVoyLocalizationWorksheet(){
  if(localizationBlocked())throw new Error("Select a saved, non-archived issue and finish or discard pending edits first.");
  const {source,target}=localizationDraft,allowed=VOY_WORKSHEET_LANGUAGES.map(row=>row[0]);
  if(!allowed.includes(source)||!allowed.includes(target)||source===target)throw new Error("Select two different source and target languages.");
  const issue=currentIssue(),issueId=currentIssueId(),pages=issuePages();
  if(!validVoyLocalizationStamp(issue)||pages.some(page=>!validVoyLocalizationStamp(page)||typeof page.title!=="string"||!page.title.trim()))throw new Error("Reload the saved issue and all page version stamps before localization.");
  if(pages.length>500||new Set(pages.map(page=>page.pageId||page._id)).size!==pages.length||
    pages.some((page,index)=>Number(page.pageNo)!==index+1||!(page.pageId||page._id)))throw new Error("Fix missing, duplicate or nonconsecutive page records before export.");
  const units=[];
  function add(path,value,context){
    if(typeof value==="string"&&value.trim())units.push({path,...context,sourceText:value,translation:"",reviewStatus:"PENDING"});
  }
  for(const field of ["title","edition","summary"])add("issue."+field,issue[field],{field});
  for(const field of ["categories","destinations"]){
    if(Array.isArray(issue[field]))issue[field].forEach((value,index)=>add("issue."+field+"["+index+"]",value,{field,index}));
  }
  for(const page of pages){
    const pageId=page.pageId||page._id,context={pageId,pageNo:Number(page.pageNo),template:page.template,revision:page.revision??null,updatedAt:page.updatedAt??null};
    for(const field of VOY_WORKSHEET_PAGE_FIELDS)add("page."+pageId+"."+field,page[field],{...context,field});
    let blocks=page.blocks;
    if(typeof blocks==="string"){try{blocks=JSON.parse(blocks)}catch(_){throw new Error("Fix structured items on page "+page.pageNo+".")}}
    if(!Array.isArray(blocks)||blocks.length>100||blocks.some(block=>!block||typeof block!=="object"||Array.isArray(block)))throw new Error("Fix structured items on page "+page.pageNo+".");
    blocks.forEach((block,index)=>{for(const field of VOY_WORKSHEET_BLOCK_FIELDS)add("page."+pageId+".blocks["+index+"]."+field,block[field],{...context,blockIndex:index,field})});
  }
  if(!units.length)throw new Error("No authored text is available for localization.");
  const worksheet={format:"SKANDI_VOY_LOCALIZATION_SOURCE_V1",status:"TRANSLATION_PENDING",issueId,issueRevision:issue.revision??null,issueUpdatedAt:issue.updatedAt??null,sourceLanguage:source,targetLanguage:target,pageCount:pages.length,
    instructions:"Internal editorial worksheet. Translate authored customer-facing text only. Preserve SKANDI terminology, proper names, factual meaning, amounts, references and links. Verify market-specific claims, rights and layout. Empty target text is not a translation or approval. This file cannot publish or modify an issue.",
    units};
  if(voyLocalizationBytes(JSON.stringify(worksheet,null,2))>VOY_LOCALIZATION_LIMIT)throw new Error("Worksheet exceeds the 4 MB local review limit. No worksheet was created.");
  return worksheet;
}
function prepareVoyLocalization(){
  if(hasVoyLocalizationWork()&&!confirm("Replace this local translation workspace? Export or copy unfinished work first."))return;
  try{
    const worksheet=buildVoyLocalizationWorksheet();
    localizationDraft={...emptyVoyLocalization(worksheet.sourceLanguage,worksheet.targetLanguage),worksheet,entries:worksheet.units.map(()=>({translation:"",reviewStatus:"PENDING"})),message:worksheet.units.length+" source text units prepared. Import or enter translations for local review."};
  }catch(error){localizationDraft.message=error.message||"Unable to prepare the source worksheet."}
  renderQualityLab();
}
function currentLocalizationWorksheet(){
  if(!localizationDraft.worksheet||localizationDraft.stale)return null;
  try{
    const fresh=buildVoyLocalizationWorksheet();
    if(JSON.stringify(fresh)===JSON.stringify(localizationDraft.worksheet))return fresh;
  }catch(_){}
  const message="The selected source or saved content changed. Prepare a new worksheet.";
  if(hasVoyLocalizationWork()){
    localizationDraft.stale=true;localizationDraft.message=message+" Local work is retained below as stale recovery text only.";
  }else localizationDraft=emptyVoyLocalization(localizationDraft.source,localizationDraft.target,message);
  return null;
}
function voyLocalizationReviewPayload(source,entries=localizationDraft.entries,stale=false){
  const units=source.units.map((unit,index)=>({...unit,translation:entries[index]?.translation||"",reviewStatus:entries[index]?.reviewStatus||"PENDING"}));
  const complete=units.every(unit=>unit.translation.trim()&&unit.reviewStatus==="REVIEWED_LOCALLY");
  const any=units.some(unit=>unit.translation.trim());
  return {...source,status:stale?"STALE_SOURCE":complete?"LOCAL_REVIEW_COMPLETE":any?"LOCAL_REVIEW_IN_PROGRESS":"TRANSLATION_PENDING",units};
}
function voyLocalizationSameFields(actual,expected,editable=[]){
  if(!actual||typeof actual!=="object"||Array.isArray(actual))return false;
  const keys=Object.keys(expected);
  return Object.keys(actual).length===keys.length&&keys.every(key=>Object.prototype.hasOwnProperty.call(actual,key)&&(editable.includes(key)||actual[key]===expected[key]));
}
function validateVoyLocalizationImport(raw,source){
  if(!raw.trim())throw new Error("Paste a worksheet JSON file first.");
  if(voyLocalizationBytes(raw)>VOY_LOCALIZATION_LIMIT)throw new Error("Import exceeds the 4 MB local review limit.");
  let imported;try{imported=JSON.parse(raw)}catch(_){throw new Error("Invalid worksheet JSON. No translations were replaced.")}
  // Compare the serialized canonical shape (including immutable source text,
  // page/revision/time context and locale pair). Imported review is never authority.
  const canonical=JSON.parse(JSON.stringify(source));
  if(!voyLocalizationSameFields(imported,canonical,["status","units"])||
     !["TRANSLATION_PENDING","LOCAL_REVIEW_IN_PROGRESS","LOCAL_REVIEW_COMPLETE"].includes(imported.status)||
     !Array.isArray(imported.units)||imported.units.length!==canonical.units.length)throw new Error("Worksheet does not match the selected saved issue, languages or source versions. Prepare a fresh worksheet.");
  const byPath=new Map();
  for(const unit of imported.units){
    if(!unit||typeof unit.path!=="string"||byPath.has(unit.path))throw new Error("Worksheet contains missing or duplicate text identifiers.");
    byPath.set(unit.path,unit);
  }
  const entries=canonical.units.map(expected=>{
    const actual=byPath.get(expected.path);
    if(!voyLocalizationSameFields(actual,expected,["translation","reviewStatus"]))throw new Error("Worksheet source text or version context was modified. Import rejected.");
    if(typeof actual.translation!=="string"||actual.translation.length>100000||!["PENDING","REVIEWED_LOCALLY"].includes(actual.reviewStatus))throw new Error("Worksheet contains an invalid translation or local review status.");
    return {translation:actual.translation,reviewStatus:"PENDING"};
  });
  if(voyLocalizationBytes(JSON.stringify(voyLocalizationReviewPayload(source,entries),null,2))>VOY_LOCALIZATION_LIMIT)throw new Error("Translated worksheet exceeds the 4 MB local review limit.");
  return entries;
}
function importVoyLocalization(){
  const source=currentLocalizationWorksheet();
  if(!source){renderQualityLab();return}
  try{
    const entries=validateVoyLocalizationImport(localizationDraft.importText,source);
    if(localizationDraft.entries.some(entry=>entry.translation!=="")&&!confirm("Replace the current local translations with this import? All imported review markings will be reset."))return;
    localizationDraft={...localizationDraft,entries,index:0,importText:"",previewReview:false,message:"Imported "+entries.filter(entry=>entry.translation.trim()).length+" translated text units. All review markings are pending; no issue was modified."};
  }catch(error){localizationDraft.message=error.message||"Import rejected. Existing translations retained."}
  renderQualityLab();
}
function downloadVoyLocalization(review=false){
  const source=currentLocalizationWorksheet();
  if(!source){renderQualityLab();return}
  const worksheet=review?voyLocalizationReviewPayload(source):source;
  let url;
  try{
    const json=JSON.stringify(worksheet,null,2);
    if(voyLocalizationBytes(json)>VOY_LOCALIZATION_LIMIT)throw new Error("Worksheet exceeds the 4 MB local review limit.");
    url=URL.createObjectURL(new Blob([json],{type:"application/json"}));
    const anchor=document.createElement("a");anchor.href=url;anchor.download="voy-"+worksheet.issueId.replace(/[^A-Za-z0-9._-]/g,"-")+"-"+worksheet.sourceLanguage+"-"+worksheet.targetLanguage+(review?"-local-review.json":"-source.json");
    document.body.appendChild(anchor);anchor.click();anchor.remove();setTimeout(()=>URL.revokeObjectURL(url),1200);
    localizationDraft.message="Download requested. Confirm the file was saved by your browser.";
  }catch(_){if(url)URL.revokeObjectURL(url);localizationDraft.message="Download unavailable. Select and copy the worksheet text instead."}
  renderQualityLab();
}
function voyLocalizationProgress(){
  const translated=localizationDraft.entries.filter(entry=>entry.translation.trim()).length;
  const reviewed=localizationDraft.entries.filter(entry=>entry.translation.trim()&&entry.reviewStatus==="REVIEWED_LOCALLY").length;
  return translated+" / "+localizationDraft.entries.length+" translated · "+reviewed+" locally reviewed";
}
function updateVoyLocalizationUnit(action){
  const source=currentLocalizationWorksheet();
  if(!source){renderQualityLab();return}
  const index=localizationDraft.index,entry=localizationDraft.entries[index];
  if(action==="localization-review-unit"&&entry.translation.trim()){
    const updated={...entry,reviewStatus:entry.reviewStatus==="REVIEWED_LOCALLY"?"PENDING":"REVIEWED_LOCALLY"};
    const entries=localizationDraft.entries.map((item,i)=>i===index?updated:item);
    if(voyLocalizationBytes(JSON.stringify(voyLocalizationReviewPayload(source,entries),null,2))>VOY_LOCALIZATION_LIMIT)localizationDraft.message="Local review worksheet exceeds the size limit. Shorten target text before marking reviewed.";
    else localizationDraft.entries=entries;
  }
  if(action==="localization-prev")localizationDraft.index=Math.max(0,index-1);
  if(action==="localization-next")localizationDraft.index=Math.min(source.units.length-1,index+1);
  if(action==="localization-go"){
    const next=Number($("voyLocalizationUnitNo")?.value);
    if(!Number.isInteger(next)||next<1||next>source.units.length){localizationDraft.message="Enter a text unit number from 1 to "+source.units.length+".";renderQualityLab();return}
    localizationDraft.index=next-1;
  }
  if(action==="localization-next-pending"){
    const next=localizationDraft.entries.findIndex((item,i)=>i>index&&item.reviewStatus!=="REVIEWED_LOCALLY");
    const first=localizationDraft.entries.findIndex(item=>item.reviewStatus!=="REVIEWED_LOCALLY");
    if(next!==-1||first!==-1)localizationDraft.index=next!==-1?next:first;
    else localizationDraft.message="All text units are locally reviewed. Formal approval and publication are still separate.";
  }
  renderQualityLab();
}
function handleVoyLocalizationInput(event){
  const field=event.target;
  if(field.id==="voyLocalizationImport"){
    if(localizationDraft.worksheet&&!localizationDraft.stale)localizationDraft.importText=field.value;
    return;
  }
  if(field.id!=="voyLocalizationTranslation"||!localizationDraft.worksheet||localizationDraft.stale)return;
  const entry=localizationDraft.entries[localizationDraft.index];
  if(!entry||entry.translation===field.value)return;
  const next={translation:field.value,reviewStatus:"PENDING"};
  const entries=localizationDraft.entries.map((item,index)=>index===localizationDraft.index?next:item);
  if(next.translation.length>100000||voyLocalizationBytes(JSON.stringify(voyLocalizationReviewPayload(localizationDraft.worksheet,entries),null,2))>VOY_LOCALIZATION_LIMIT){
    field.value=entry.translation;localizationDraft.message="Translation exceeds the local review size limit. Previous text retained.";
  }else{
    localizationDraft.entries=entries;localizationDraft.message="Local changes only. Export your work before leaving.";
  }
  if($("voyLocalizationStatus"))$("voyLocalizationStatus").textContent=localizationDraft.message;
  if($("voyLocalizationProgress"))$("voyLocalizationProgress").textContent=voyLocalizationProgress();
  const reviewButton=document.querySelector('[data-action="localization-review-unit"]'),current=localizationDraft.entries[localizationDraft.index];
  if(reviewButton){reviewButton.disabled=!current.translation.trim();reviewButton.textContent=current.reviewStatus==="REVIEWED_LOCALLY"?"Return to pending":"Mark locally reviewed"}
  if($("voyLocalizationReviewJson"))$("voyLocalizationReviewJson").value=JSON.stringify(voyLocalizationReviewPayload(localizationDraft.worksheet),null,2);
}
function renderVoyLocalization(){
  const worksheet=currentLocalizationWorksheet(),options=selected=>'<option value="">Choose language</option>'+VOY_WORKSHEET_LANGUAGES.map(([code,label])=>option(code,label+" ("+code+")",selected)).join("");
  const unit=worksheet?.units[localizationDraft.index],entry=localizationDraft.entries[localizationDraft.index];
  const recovery=localizationDraft.stale&&localizationDraft.worksheet;
  return `<div class="voy-tool-card voy-localization"><b>Localization worksheet &amp; local review</b><p class="help">Prepare source text for ${esc(currentIssue()?.title||"a saved issue")}. Translation and review remain in this browser session. No automatic translation, formal approval, saved language edition or publication is created.</p><div class="admin-grid"><div class="field"><label class="label" for="voyLocaleSource">Source language</label><select id="voyLocaleSource">${options(localizationDraft.source)}</select></div><div class="field"><label class="label" for="voyLocaleTarget">Target language</label><select id="voyLocaleTarget">${options(localizationDraft.target)}</select></div></div><div class="row"><button class="btn primary" data-action="translate-package" ${localizationBlocked()||!localizationDraft.source||!localizationDraft.target||localizationDraft.source===localizationDraft.target?"disabled":""}>Prepare source worksheet</button><button class="btn" type="button" disabled>Automatic translation unavailable</button></div><p id="voyLocalizationStatus" class="help" role="status">${esc(localizationDraft.message)}</p>${worksheet?`<div class="row"><button class="btn" data-action="download-localization">Download source JSON</button><button class="btn" data-action="select-localization">Select source worksheet text</button></div><label class="label" for="voyLocalizationJson">Source worksheet (internal)</label><textarea id="voyLocalizationJson" rows="5" readonly spellcheck="false">${esc(JSON.stringify(worksheet,null,2))}</textarea>
  <div class="voy-local-review"><b>Import completed or partial translations</b><p class="help">Paste the contents of a worksheet for this exact source version. Only target text is imported; all review markings are reset. Work in progress stays here until you export or discard it.</p><label class="label" for="voyLocalizationImport">Worksheet JSON</label><textarea id="voyLocalizationImport" rows="4" maxlength="4000000" spellcheck="false" placeholder="Paste worksheet JSON">${esc(localizationDraft.importText)}</textarea><div class="row"><button class="btn primary" data-action="import-localization">Validate &amp; import</button></div>
  <b>Review text units</b><p id="voyLocalizationProgress" class="help" aria-live="polite">${esc(voyLocalizationProgress())}</p>${unit&&entry?`<p class="help">${esc(unit.pageNo?"Page "+unit.pageNo+(Number.isInteger(unit.blockIndex)?" · Item "+(unit.blockIndex+1):""):"Issue metadata")} · ${esc(unit.field)} · Unit ${localizationDraft.index+1} of ${worksheet.units.length}</p><div class="voy-local-review-columns"><div class="field"><label class="label" for="voyLocalizationSourceText">Source · ${esc(worksheet.sourceLanguage)}</label><textarea id="voyLocalizationSourceText" rows="5" readonly>${esc(unit.sourceText)}</textarea></div><div class="field"><label class="label" for="voyLocalizationTranslation">Translation · ${esc(worksheet.targetLanguage)}</label><textarea id="voyLocalizationTranslation" rows="5" maxlength="100000">${esc(entry.translation)}</textarea></div></div><div class="row"><button class="btn" data-action="localization-prev" ${localizationDraft.index===0?"disabled":""}>Previous</button><button class="btn" data-action="localization-next" ${localizationDraft.index===worksheet.units.length-1?"disabled":""}>Next</button><button class="btn" data-action="localization-next-pending">Next pending</button><button class="btn primary" data-action="localization-review-unit" ${entry.translation.trim()?"":"disabled"}>${entry.reviewStatus==="REVIEWED_LOCALLY"?"Return to pending":"Mark locally reviewed"}</button></div><div class="row"><label for="voyLocalizationUnitNo">Go to unit</label><input id="voyLocalizationUnitNo" type="number" min="1" max="${worksheet.units.length}" value="${localizationDraft.index+1}"><button class="btn" data-action="localization-go">Go</button></div>`:""}<div class="row"><button class="btn primary" data-action="download-localization-review">Download local review JSON</button><button class="btn" data-action="select-localization-review">Select local review JSON</button></div>${localizationDraft.previewReview?`<label class="label" for="voyLocalizationReviewJson">Local review worksheet (not approved)</label><textarea id="voyLocalizationReviewJson" rows="7" readonly spellcheck="false">${esc(JSON.stringify(voyLocalizationReviewPayload(worksheet),null,2))}</textarea>`:""}<p class="help">Local review is not formal approval. Reimporting any worksheet resets review markings.</p></div>`:recovery?`<div class="voy-local-review"><b>Stale source — recovery only</b><p class="help">Copy the retained translation text before preparing a fresh worksheet. This recovery JSON cannot be imported as current or published.</p><label class="label" for="voyLocalizationRecovery">Stale recovery JSON</label><textarea id="voyLocalizationRecovery" rows="7" readonly spellcheck="false">${esc(JSON.stringify(voyLocalizationReviewPayload(recovery,localizationDraft.entries,true),null,2))}</textarea>${localizationDraft.importText?`<label class="label" for="voyLocalizationUnvalidated">Unvalidated pasted text (copy before discard)</label><textarea id="voyLocalizationUnvalidated" rows="4" readonly>${esc(localizationDraft.importText)}</textarea>`:""}</div>`:""}</div>`;
}
function renderQualityLab(){
  const r=readinessStats(),qr=state.qualityResult||{},hasIssue=Boolean(r.issue&&r.pages.length);
  $("panel-quality").innerHTML=`
  <div class="mc-quality-intro"><h2>Review your content</h2><p>Run practical checks on the selected VOY page or article. Confirm facts and image rights with their original sources.</p></div>
  <div class="voy-score"><div class="qa-card"><small>Issue checklist</small><b>${hasIssue?esc(r.score)+"%":"—"}</b><span>${hasIssue?"Based on the loaded issue and current checks.":"Select an issue with pages to calculate."}</span></div><div class="qa-card"><small>Page notes</small><b>${hasIssue?esc(r.pageWarnings):"—"}</b><span>Items to review in the selected issue.</span></div><div class="qa-card"><small>Assets to review</small><b>${state.voyLoaded?esc(r.assetWarnings):"—"}</b><span>Source or credit fields not recorded here.</span></div><div class="qa-card"><small>Open editorial</small><b>${state.voyLoaded?esc(r.articleDrafts):"—"}</b><span>Articles in draft or review.</span></div></div>
  <div class="split"><div class="panel scroll"><h3>Checks</h3><div class="voy-tool-grid">
   <div class="voy-tool-card"><b>Copy checks</b><div class="help">Find repeated spaces, repeated words and unusually long sentences.</div><button class="btn primary" data-action="copy-chief-review">Review copy</button></div>
   <div class="voy-tool-card"><b>Fact review</b><div class="help">Use a source-review checklist for destination and travel claims.</div><button class="btn" data-action="fact-check-claims">Open checklist</button></div>
   <div class="voy-tool-card"><b>Accessibility &amp; search</b><div class="help">Check the recorded title, description and image description.</div><button class="btn" data-action="accessibility-seo-check">Run checks</button></div>
   <div class="voy-tool-card"><b>Asset information</b><div class="help">Review available source, credit and license fields.</div><button class="btn" data-action="audit-asset-licenses">Review asset information</button></div>
   <div class="voy-tool-card"><b>Issue production QA</b><div class="help">Check page order, approvals, structured content, links and facing-page pairs.</div><button class="btn primary" data-panel="printqa">Open issue QA</button></div>
   <div class="voy-tool-card"><b>Editorial checklist</b><div class="help">Review the loaded page and article information together.</div><button class="btn" data-action="run-quality-lab">Run checklist</button></div>
   ${renderVoyLocalization()}
  </div></div><div class="panel scroll"><h3>Results</h3>${qr.summary?`<div class="mc-quality-result"><b>${esc(qr.summary)}</b><p>${esc(qr.note||"")}</p><ul>${(qr.findings||[]).map(item=>`<li>${esc(item)}</li>`).join("")}</ul></div>`:'<div class="empty">Choose a check to see its results here.</div>'}</div></div>`;
}
function renderBrandKit(){
  const b=state.brandKit||{};
  const colors=arr(b.colors||"#022e64,#0b3a7a,#5FC7CF,#ffffff");
  $("panel-brandkit").innerHTML=`
  <div class="split">
    <div class="panel scroll"><h3>SKANDI VOY brand kit</h3>
      <div class="admin-grid">
        <div class="field wide"><label class="label">Brand / publication name</label><input id="brandName" class="input" value="${esc(b.name||"SKANDI VOY")}"></div>
        <div class="field wide"><label class="label">Font system</label><input id="brandFonts" class="input" value="${esc(b.fonts||"Montserrat / Tahoma")}"></div>
        <div class="field full"><label class="label">Tone of voice</label><textarea id="brandTone">${esc(b.tone||"Premium, warm, practical and commercially sharp")}</textarea></div>
        <div class="field full"><label class="label">Approved colors</label><input id="brandColors" class="input" value="${esc(colors.join(", "))}"></div>
        <div class="field full"><label class="label">Required phrases / product vocabulary</label><textarea id="brandRequired">${esc(b.requiredWords||"SKANDI Travels, curated, destination, experience")}</textarea></div>
        <div class="field full"><label class="label">Blocked words / legal risk phrases</label><textarea id="brandBlocked">${esc(b.blockedWords||"cheap, guaranteed, best in the world")}</textarea></div>
        <div class="field wide"><label class="label">Default CTA</label><input id="brandCta" class="input" value="${esc(b.defaultCta||"Explore destination")}"></div>
      </div>
      <div class="brand-swatch-row">${colors.map(c=>`<span class="brand-swatch" title="${esc(c)}" style="background:${esc(c)}"></span>`).join("")}</div>
      <div class="row" style="margin-top:10px"><button class="btn primary" data-action="save-brand-kit">Save brand kit</button><button class="btn ok" data-action="run-brand-guard">Run brand guard</button></div>
    </div>
    <div class="panel scroll"><h3>Brand guard result</h3>
      ${state.brandGuardResult?.summary?`<div class="notice">${esc(state.brandGuardResult.summary)}<br>${esc(state.brandGuardResult.scope||"")}</div>${(state.brandGuardResult.findings||[]).map(f=>`<div class="qa-card"><b>${f.type==="blocked"?"Blocked phrase":"Required phrase missing"}: ${esc(f.phrase)}</b><span>${esc(f.location)}</span></div>`).join("")}`:`<div class="empty">Run Brand Guard to check configured phrases in the selected issue.</div>`}
      <h3 style="margin-top:12px">Review guidance</h3>
      <div class="qa-list">
        <div class="qa-card"><b>Design token lock</b><span>Check colors, typography, logo clearspace and CTA style against the approved brand kit.</span></div>
        <div class="qa-card"><b>Legal phrase guard</b><span>Configured blocked phrases are flagged for review; factual and legal checks still need an editor.</span></div>
        <div class="qa-card"><b>Market localization</b><span>Review language, local terms and brand tone for each market.</span></div>
      </div>
    </div>
  </div>`;
}
function collectBrandKit(){
  return {
    name:$("brandName").value.trim(),
    fonts:$("brandFonts").value.trim(),
    tone:$("brandTone").value.trim(),
    colors:$("brandColors").value.trim(),
    requiredWords:$("brandRequired").value.trim(),
    blockedWords:$("brandBlocked").value.trim(),
    defaultCta:$("brandCta").value.trim(),
    updatedAt:new Date().toISOString()
  };
}

function invalidateRevisionHistory(message="Refresh publication history."){
  publicationHistory={...publicationHistory,status:"idle",message,requestId:"",requestedRevision:null,list:null,snapshot:null,pageNo:1};
}
function renderPublicationHistory(){
  const history=publicationHistory,issueId=history.issueId||currentIssueId(),issue=state.issues.find(item=>(item.issueId||item._id)===issueId);
  const host=$("panel-publicationhistory");if(!host)return;
  const options='<option value="">Select issue</option>'+state.issues.map(i=>`<option value="${esc(i.issueId||i._id)}" ${(i.issueId||i._id)===issueId?"selected":""}>${esc(i.title||i.issueId)}</option>`).join("");
  const list=history.issueId===issueId?history.list:null,snapshot=history.issueId===issueId?history.snapshot:null;
  const revisions=Array.isArray(list?.revisions)?list.revisions:[];
  const pages=Array.isArray(snapshot?.pages)?snapshot.pages:[],page=pages.find(item=>item.pageNo===history.pageNo)||pages[0];
  const busy=history.status==="loading";
  const sameRecovery=recoveryJob?.sourceIssueId===issueId&&recoveryJob?.sourceRevision===snapshot?.revision;
  const recoveryBlocked=recoveryJob?.status==="pending"||recoveryJob?.status==="error"||sameRecovery&&recoveryJob?.status==="ready";
  const listMarkup=list?`<p class="help">Issue status: ${esc(list.issueStatus||"Unknown")} · ${revisions.length} stored revision(s)${list.truncated?" · Latest 100 shown":""}</p><div class="admin-table">${revisions.map(row=>`<article class="admin-row"><div><div class="news-meta">${pill(row.isCurrent?"CURRENT SNAPSHOT FLAG":"HISTORICAL")}</div><strong>Revision ${esc(row.revision)}</strong><div class="item-sub">${esc(row.publishedAt)} (UTC)</div></div><button class="btn" data-inspect-revision="${esc(row.revision)}" ${busy?"disabled":""}>Inspect</button></article>`).join("")||'<div class="empty">No stored publication revisions found.</div>'}</div>`:"";
  const preview=snapshot?`<h3>Revision ${esc(snapshot.revision)} · ${esc(snapshot.issue.title)}</h3><p class="help">${esc(snapshot.publishedAt)} (UTC) · ${snapshot.isCurrent?"Current snapshot flag":"Historical snapshot"} · ${pages.length} structured pages. This is a read-only review, not live delivery or restored content.</p>
  ${pages.length?`<div class="row voy-review-export"><div class="field"><label for="revisionPageFilter" class="label">Page</label><select id="revisionPageFilter">${pages.map(item=>`<option value="${item.pageNo}" ${page?.pageNo===item.pageNo?"selected":""}>${esc(item.pageNo)} · ${esc(item.title)}</option>`).join("")}</select></div>${reviewPaperControl()}<button class="btn primary" data-action="print-revision-layout">Review PDF — layouts</button><button class="btn" data-action="print-revision-text">Review PDF — full text</button><button class="btn" data-action="recover-revision-draft" ${recoveryBlocked?"disabled":""}>Recover as new draft</button></div><p class="help">Recovery creates a separate draft issue with new page IDs and resets approvals. The original publication and advertising plans are unchanged. PDF files are not copied.</p>
  <div class="mag-preview-wrap voy-revision-preview">${magPreview(page,snapshot.issue)}</div><details class="voy-preview-article"><summary>Read selected page text</summary><div class="voy-revision-text">${window.SKANDI_VOY_RENDERER?.renderArticle(page,snapshot.issue)||""}</div></details>`:'<div class="empty">No structured pages are stored in this revision.'+(snapshot.hasPdf?' A PDF is recorded; historical PDF rendering is not provided here.':'')+'</div>'}`:'<div class="empty">Select a stored revision to inspect its published page content.</div>';
  host.innerHTML=`<div class="split"><section class="panel scroll"><h3>Publication history</h3><p class="help">Immutable publication records only. Draft edits, campaign records and staff identifiers are not shown. Revision inspection does not restore or publish an issue.</p><div class="row"><div class="field"><label class="label" for="revisionIssueFilter">Issue</label><select id="revisionIssueFilter">${options}</select></div><button class="btn primary" data-action="load-revision-history" ${!state.voyLoaded||!issue||busy?"disabled":""}>Load revisions</button></div><p class="help" id="revisionHistoryStatus" role="status">${esc(history.message)}</p>${renderRecoveryNotice()}${listMarkup}</section><section class="panel scroll voy-revision-detail">${preview}</section></div>`;
  // Preview uses the canonical renderer, but its customer actions are not
  // executable in this staff-only historical proof.
  host.querySelectorAll(".voy-revision-preview button,.voy-revision-text button").forEach(button=>{button.disabled=true});
  host.querySelectorAll(".voy-revision-preview a,.voy-revision-text a").forEach(link=>{link.removeAttribute("href");link.setAttribute("aria-disabled","true")});
}
function requestRevisionHistory(revision=null){
  const issueId=$("revisionIssueFilter")?.value||"";
  if(!state.voyLoaded||!state.issues.some(i=>(i.issueId||i._id)===issueId)||publicationHistory.status==="loading")return;
  if(revision!==null&&(!Number.isSafeInteger(revision)||!publicationHistory.list?.revisions?.some(row=>row.revision===revision)))return;
  const requestId="voy-revision-"+Date.now()+"-"+(++revisionSequence);
  publicationHistory={...publicationHistory,issueId,status:"loading",requestId,requestedRevision:revision,list:revision===null?null:publicationHistory.list,snapshot:null,pageNo:1,message:revision===null?"Loading stored revisions…":"Validating selected revision…"};
  renderPublicationHistory();post("VOY_REVISION_HISTORY_REQUEST",{issueId,revision,requestId});
}
function renderRecoveryNotice(){
  const job=recoveryJob;if(!job)return "";
  const loaded=state.issues.some(issue=>(issue.issueId||issue._id)===job.targetIssueId&&issue.publishStatus==="DRAFT");
  return `<div class="voy-recovery-notice" role="status"><strong>${esc(job.status==="ready"?"Recovered draft":job.status==="pending"?"Recovering revision":"Recovery not confirmed")}</strong><p>${esc(job.message)}</p><div class="help">Draft ID: ${esc(job.targetIssueId)}</div><div class="row">${job.status==="error"?'<button class="btn" data-action="retry-revision-recovery">Retry same recovery</button><button class="btn" data-action="dismiss-revision-recovery">Dismiss notice</button>':job.status==="ready"?(loaded?'<button class="btn primary" data-action="open-recovered-draft">Open recovered draft</button>':'<button class="btn" data-action="refresh">Refresh saved issues</button>'):""}</div></div>`;
}
function sendRevisionRecovery(retry=false){
  if(recoveryJob?.status==="pending")return;
  if(dirtyPanels.has("builder")||dirtyPanels.has("issues")||builderDraft||builderSavePending()||publishJob){actionError("Save or discard editor changes and finish any publication before recovery.");return}
  if(!retry){
    const snapshot=publicationHistory.snapshot;
    if(publicationHistory.status!=="ready"||!snapshot?.pages?.length||snapshot.issueId!==publicationHistory.issueId||recoveryJob?.status==="error")return;
    if(recoveryJob?.status==="ready"&&recoveryJob.sourceIssueId===snapshot.issueId&&recoveryJob.sourceRevision===snapshot.revision)return;
    if(!confirm("Create a separate DRAFT issue from revision "+snapshot.revision+"? All pages need fresh review and approval. The existing issue remains unchanged."))return;
    recoveryJob={sourceIssueId:snapshot.issueId,sourceRevision:snapshot.revision,pageCount:snapshot.pages.length,targetIssueId:"RECOVERY-"+Date.now()+"-"+Math.random().toString(36).slice(2,12).padEnd(10,"0")};
  }else if(recoveryJob?.status!=="error")return;
  const requestId="voy-recovery-"+Date.now()+"-"+(++revisionSequence);
  recoveryJob={...recoveryJob,status:"pending",requestId,message:"Creating a separate draft from the saved publication snapshot…"};
  renderPublicationHistory();
  post("VOY_RECOVER_REVISION_REQUEST",{issueId:recoveryJob.sourceIssueId,revision:recoveryJob.sourceRevision,targetIssueId:recoveryJob.targetIssueId,requestId});
}
function openRecoveredDraft(){
  if(recoveryJob?.status!=="ready"||!state.issues.some(issue=>(issue.issueId||issue._id)===recoveryJob.targetIssueId&&issue.publishStatus==="DRAFT")){actionError("Refresh saved issues before opening the recovered draft.");return}
  if(builderDraft||dirtyPanels.has("builder")||dirtyPanels.has("issues")||builderSavePending()){actionError("Save or discard editor changes before opening the recovered draft.");return}
  discardBuilderDraft();state.selectedIssueId=recoveryJob.targetIssueId;state.selectedPageId="";setPanel("builder");
}
function printRevision(fullText){
  const history=publicationHistory,snapshot=history.snapshot;
  if(history.status!=="ready"||!snapshot||snapshot.issueId!==history.issueId||!snapshot.pages?.length){actionError("Inspect a revision with structured pages first.");return}
  printVoyPages(snapshot.pages,fullText,{review:true,paper:reviewPaper,issue:snapshot.issue,source:"snapshot"});
}

function renderPrintQa(){
  const qa=printQaData();
  $("panel-printqa").innerHTML=`
  <div class="split">
    <div class="panel scroll"><h3>Issue production QA</h3><p class="help">${esc(qa.issueTitle||"No issue selected")} · Loaded issue flatplan · ${esc(qa.generatedAt)}</p>
      <div class="voy-score">
        <div class="qa-card"><small>Structural blockers</small><b>${state.voyLoaded?qa.blockers:"—"}</b><span>${qa.blockers?"Resolve before publication review.":"No blockers detected in these checks."}</span></div>
        <div class="qa-card"><small>Pages</small><b>${qa.pages.length}</b><span>Loaded issue pages.</span></div>
        <div class="qa-card"><small>Review notes</small><b>${qa.notes}</b><span>Editorial and asset checks.</span></div>
        <div class="qa-card"><small>Editorial approval</small><b>${qa.pages.filter(p=>["APPROVED","PUBLISHED"].includes(p.status)).length} / ${qa.pages.length}</b><span>Recorded page statuses.</span></div>
      </div>
      ${qa.issueErrors.length||qa.issueWarnings.length?`<div class="voy-production-findings" role="status"><strong>Issue findings</strong><ul>${qa.issueErrors.map(item=>`<li><b>Blocker:</b> ${esc(item)}</li>`).join("")}${qa.issueWarnings.map(item=>`<li><b>Review:</b> ${esc(item)}</li>`).join("")}</ul></div>`:""}
      <div class="row" style="margin-bottom:8px"><button class="btn primary" data-action="run-print-qa">Recheck issue</button><button class="btn" data-action="export-print">Print issue layouts</button><button class="btn" data-action="export-print-text">Print full-text review</button></div>
      <div class="voy-review-export row">${reviewPaperControl()}<button class="btn primary" data-action="export-review-layout">Review PDF — layouts</button><button class="btn" data-action="export-review-text">Review PDF — full text</button></div>
      <p class="help">These checks do not establish publish approval, live delivery, factual accuracy, rights, registered route validity or press readiness. Use browser Save as PDF for a review copy only. The review PDF controls add source labels and paper margins; review the actual printed proof, including images and text overflow.</p>
      <div class="print-flatplan">${qa.pages.map(p=>`<div class="print-page-tile"><b>Page ${esc(p.pageNo||"—")} · ${esc(p.template||"—")}</b><span>${esc(p.title||"Untitled")}</span><div class="news-meta">${pill(p.status)}${p.errors.length?pill("BLOCKED"):p.warnings.length?pill("REVIEW"):pill("CHECKED")}</div>${p.errors.map(item=>`<div><b>Blocker:</b> ${esc(item)}</div>`).join("")}${p.warnings.map(item=>`<div><b>Review:</b> ${esc(item)}</div>`).join("")}${!p.errors.length&&!p.warnings.length?"<span>No structural flags detected.</span>":""}${p.pageId?`<button type="button" class="btn" data-edit-page="${esc(p.pageId)}">Open page</button>`:""}</div>`).join("")||'<div class="empty">No pages in active issue.</div>'}</div>
    </div>
    <div class="panel scroll"><h3>Manual production acceptance</h3>
      <div class="qa-list">
        <div class="qa-card"><b>Layout and press proof</b><span>Review every rendered page for clipping, facing-page alignment, trim, bleed, safe area and color. Browser print is not a certified press file.</span></div>
        <div class="qa-card"><b>Image quality and usage rights</b><span>Verify actual resolution, crop, creator, license and source. Recorded credits do not prove usage rights.</span></div>
        <div class="qa-card"><b>Editorial and publication review</b><span>Verify facts, advertiser and commercial approvals, registered links and every page status. The backend performs final publication validation.</span></div>
      </div>
    </div>
  </div>`;
}
function renderDistribution(){
  const d=state.distributionKit||{};
  $("panel-distribution").innerHTML=`
  <div class="split">
    <div class="panel scroll"><h3>Distribution and PR launch kit</h3>
      <div class="admin-grid">
        <div class="field wide"><label class="label">Launch name</label><input id="distName" class="input" value="${esc(currentIssue()?.title||"VOY launch")}"></div>
        <div class="field"><label class="label">Primary market</label><input id="distMarket" class="input" placeholder="Sweden / Norway / US"></div>
        <div class="field"><label class="label">Campaign channel</label><select id="distChannel"><option>All channels</option><option>Press release</option><option>Email newsletter</option><option>Instagram / Facebook</option><option>Google Ads</option><option>Travel agency sales desk</option><option>Onboard magazine</option></select></div>
        <div class="field"><label class="label">Booking CTA URL</label><input id="distCta" class="input" placeholder="/destinations/greece"></div>
        <div class="field"><label class="label">UTM campaign</label><input id="distUtm" class="input" value="${esc(String(currentIssue()?.slug||"voy-launch").replace(/[^a-z0-9]+/gi,"-").toLowerCase())}"></div>
        <div class="field full"><label class="label">Commercial angle</label><textarea id="distAngle" placeholder="Why this issue should convert readers into destination interest and bookings."></textarea></div>
      </div>
      <div class="row" style="margin-top:8px"><button class="btn primary" data-action="generate-distribution-kit">Generate launch kit</button><button class="btn ok" data-action="save-distribution-kit">Save kit</button></div>
      <div class="channel-grid" style="margin-top:10px">
        ${["Newsletter","Social caption","Agency brief"].map(x=>`<div class="channel-card"><b>${x}</b><span>Editable starting draft for your review.</span></div>`).join("")}
      </div>
    </div>
    <div class="panel scroll"><h3>Generated kit</h3>
      ${d.summary?`<div class="notice">${esc(d.summary)}</div>${(d.drafts||[]).map(x=>`<div class="qa-card"><b>${esc(x.channel)}</b><textarea class="input" rows="7" data-kit-draft="${esc(x.channel)}" aria-label="${esc(x.channel)} draft">${esc(x.copy)}</textarea></div>`).join("")}`:`<div class="empty">No distribution kit yet.</div>`}
      <h3>Saved kits</h3>${(state.distributionKits||[]).map(x=>`<button class="btn" data-open-distribution-kit="${esc(x.kitId||x._id||"")}">${esc(x.name||"Untitled kit")}</button>`).join("")||`<div class="empty">No saved kits.</div>`}
    </div>
  </div>`;
}
function renderWorkflow(){
  const lanes=["BRIEF","DRAFT","REVIEW","APPROVED","PUBLISHED"];
  $("panel-workflow").innerHTML=`<div class="panel scroll"><h3>Editorial workflow / approvals</h3><div class="workflow-lane">${lanes.map(l=>`<div class="workflow-col"><h4>${esc(l)}</h4>${state.articles.filter(a=>String(a.status||"DRAFT").toUpperCase().replace("IN PROGRESS","DRAFT")===l).map(a=>`<div class="workflow-card"><b>${esc(a.title)}</b><div class="help">${esc(a.writer||"Unassigned")} · ${esc(a.deadline||"No deadline")}</div><button class="btn" data-edit-article="${esc(a.articleId||a._id)}">Open</button></div>`).join("")||`<div class="empty">Empty</div>`}</div>`).join("")}</div></div>`;
}
function renderCategories(){
  $("panel-categories").innerHTML=`<div class="split"><div class="panel scroll"><h3>Categories</h3>${categoryForm()}<div class="row" style="margin-top:8px"><button class="btn primary" data-action="save-category">Save category</button><button class="btn" data-action="clear-category">Clear</button></div></div><div class="panel scroll"><h3>Category list</h3><div class="admin-table">${state.categories.length?state.categories.map(c=>`<article class="admin-row"><div><div class="news-meta"><span class="pill ${c.active===false?"bad":"ok"}">${c.active===false?"Hidden":"Active"}</span><span class="pill">Order ${esc(c.sortOrder??"")}</span></div><div class="item-title">${esc(c.title)}</div><div class="item-sub">${esc(c.summary||"")}</div></div><div class="row"><button class="btn" data-edit-category="${esc(c.categoryId||c._id)}">Adjust</button><button class="btn bad" data-delete-category="${esc(c.categoryId||c._id)}">Delete</button></div></article>`).join(""):`<div class="empty">No categories yet.</div>`}</div></div></div>`;
}
function categoryForm(){const c=state.categories.find(x=>(x.categoryId||x._id)===state.editingCategoryId)||{};return `<div class="admin-grid"><div class="field wide"><label class="label">Category title</label><input class="input" id="catTitle" value="${esc(c.title||"")}" placeholder="Food & Culture"></div><div class="field"><label class="label">Sort order</label><input class="input" id="catSortOrder" type="number" value="${esc(c.sortOrder||10)}"></div><div class="field"><label class="label">Active</label><select id="catActive"><option value="true" ${c.active!==false?"selected":""}>Yes</option><option value="false" ${c.active===false?"selected":""}>No</option></select></div><div class="field full"><label class="label">Summary</label><textarea id="catSummary">${esc(c.summary||"")}</textarea></div></div>`}
function collectCategory(){return {categoryId:state.editingCategoryId||uid("CAT"),title:$("catTitle").value.trim(),summary:$("catSummary").value.trim(),sortOrder:Number($("catSortOrder").value||0),active:$("catActive").value==="true"}}
function renderBanners(){
  $("panel-banners").innerHTML=`<div class="split"><div class="panel scroll"><h3>Ad / campaign banners</h3>${bannerForm()}<div class="row" style="margin-top:8px"><button class="btn primary" data-action="save-banner">Save banner</button><button class="btn" data-action="clear-banner">Clear</button></div></div><div class="panel scroll"><h3>Banner list</h3><div class="admin-table">${state.banners.length?state.banners.map(b=>`<article class="admin-row"><div><div class="news-meta"><span class="pill">${esc(b.slot)}</span><span class="pill ${b.active===false?"bad":"ok"}">${b.active===false?"Hidden":"Active"}</span></div><div class="item-title">${esc(b.title)}</div><div class="item-sub">${esc(b.summary||"")}</div></div><div class="row"><button class="btn" data-edit-banner="${esc(b.bannerId||b._id)}">Adjust</button><button class="btn bad" data-delete-banner="${esc(b.bannerId||b._id)}">Delete</button></div></article>`).join(""):`<div class="empty">No banners yet.</div>`}</div></div></div>`;
}
function bannerForm(){const b=state.banners.find(x=>(x.bannerId||x._id)===state.editingBannerId)||{};return `<div class="admin-grid"><div class="field wide"><label class="label">Title</label><input class="input" id="bannerTitle" value="${esc(b.title||"")}" placeholder="SKANDI Signature Greece"></div><div class="field"><label class="label">Slot</label><select id="bannerSlot">${["top","side","bottom","article-inline","back-cover","sponsored-spread"].map(s=>`<option ${String(b.slot||"top")===s?"selected":""}>${s}</option>`).join("")}</select></div><div class="field"><label class="label">Path</label><input class="input" id="bannerPath" value="${esc(b.path||"")}" placeholder="/signature-collection"></div><div class="field"><label class="label">Active</label><select id="bannerActive"><option value="true" ${b.active!==false?"selected":""}>Yes</option><option value="false" ${b.active===false?"selected":""}>No</option></select></div><div class="field full"><label class="label">Summary</label><textarea id="bannerSummary">${esc(b.summary||"")}</textarea></div></div>`}
function collectBanner(){return {bannerId:state.editingBannerId||uid("BAN"),title:$("bannerTitle").value.trim(),slot:$("bannerSlot").value,path:$("bannerPath").value.trim(),active:$("bannerActive").value==="true",summary:$("bannerSummary").value.trim()}}
function renderTravelCards(){
  $("panel-travelcards").innerHTML=`<div class="split"><div class="panel scroll"><h3>Travel cards</h3>${travelCardForm()}<div class="row" style="margin-top:8px"><button class="btn primary" data-action="save-card">Save travel card</button><button class="btn" data-action="clear-card">Clear</button></div></div><div class="panel scroll"><h3>Travel card list</h3><div class="admin-table">${state.travelCards.length?state.travelCards.map(c=>`<article class="admin-row"><div><div class="news-meta">${arr(c.tags).slice(0,4).map(t=>`<span class="pill">${esc(t)}</span>`).join("")}<span class="pill ${c.active===false?"bad":"ok"}">${c.active===false?"Hidden":"Active"}</span></div><div class="item-title">${esc(c.title)}</div><div class="item-sub">${esc(c.summary||"")}</div></div><div class="row"><button class="btn" data-edit-card="${esc(c.cardId||c._id)}">Adjust</button><button class="btn bad" data-delete-card="${esc(c.cardId||c._id)}">Delete</button></div></article>`).join(""):`<div class="empty">No travel cards yet.</div>`}</div></div></div>`;
}
function travelCardForm(){const c=state.travelCards.find(x=>(x.cardId||x._id)===state.editingCardId)||{};return `<div class="admin-grid"><div class="field wide"><label class="label">Title</label><input class="input" id="cardTitle" value="${esc(c.title||"")}" placeholder="Explore Crete"></div><div class="field"><label class="label">Path</label><input class="input" id="cardPath" value="${esc(c.path||"")}" placeholder="/destinations/greece?area=crete"></div><div class="field"><label class="label">Image asset</label><input class="input" id="cardImageUrl" value="${esc(c.imageUrl||"")}" placeholder="Select or upload a Supabase asset" readonly></div><div class="field"><label class="label">Active</label><select id="cardActive"><option value="true" ${c.active!==false?"selected":""}>Yes</option><option value="false" ${c.active===false?"selected":""}>No</option></select></div><div class="field wide"><label class="label">Tags</label><input class="input" id="cardTags" value="${esc(arr(c.tags).join(", "))}" placeholder="Beach, Greece, Family"></div><div class="field full"><label class="label">Summary</label><textarea id="cardSummary">${esc(c.summary||"")}</textarea></div></div>`}
function collectCard(){return {cardId:state.editingCardId||uid("CARD"),title:$("cardTitle").value.trim(),path:$("cardPath").value.trim(),imageUrl:$("cardImageUrl").value.trim(),active:$("cardActive").value==="true",tags:arr($("cardTags").value),summary:$("cardSummary").value.trim()}}
function renderApi(){
  const panel=$("panel-api");
  if(!panel.querySelector("[data-media-connections]"))panel.innerHTML=`<div data-media-connections></div>`;
}
function newsroomPostId(item={}){return item.postId||item.post_id||item._id||item.id||""}
function contactId(item={}){return item.contactId||item.contact_id||item._id||item.id||""}
function renderPressReleases(){
  const item=state.newsroomPosts.find(p=>String(newsroomPostId(p))===String(state.editingPostId))||{};
  const categories=state.newsroomCategories.length?state.newsroomCategories:state.categories;
  const internal=state.editingPostId?item.publicationChannel==="INTERNAL":state.newsChannel==="INTERNAL";
  const legacy=item.legacyInternal===true;
  const available=state.newsChannelsReady===true;
  const rows=state.newsroomPosts;
  const list=posts=>posts.length?posts.map(p=>`<article class="admin-row"><div><div class="news-meta">${pill(p.status||p.publishStatus)}<span class="pill">${p.legacyInternal?"MISFILED · Archive required":p.publicationChannel==="INTERNAL"?"STAFF ONLY":"PUBLIC"}</span></div><div class="item-title">${esc(p.title||"Untitled")}</div><div class="item-sub">${esc(p.excerpt||p.summary||"")}</div></div><div class="row"><button class="btn" data-edit-news-post="${esc(newsroomPostId(p))}">Edit</button><button class="btn ok" data-publish-news-post="${esc(newsroomPostId(p))}" ${p.legacyInternal||!available?"disabled":""}>Publish</button><button class="btn bad" data-archive-news-post="${esc(newsroomPostId(p))}">Archive</button></div></article>`).join(""):`<div class="empty">No articles yet.</div>`;
  $("panel-pressreleases").innerHTML=`<div class="split">
    <div class="panel scroll"><h3>Publication channels</h3>
      <div class="row" style="margin-bottom:8px"><button class="btn primary" data-action="new-company-news" ${available?"":"disabled"}>New company news</button><button class="btn" data-action="new-news-post" ${available?"":"disabled"}>New public release</button><button class="btn" data-action="refresh-newsroom">Refresh</button></div>
      ${available?"":'<p role="alert">Publishing disabled until the channel-aware backend is available. Existing misplaced public articles may still be archived.</p>'}
      <h4>Company News · RIAINTRA Home · employees only</h4><div class="admin-table">${list(rows.filter(p=>p.publicationChannel==="INTERNAL"))}</div>
      <h4>Public Newsroom · website visitors</h4><div class="admin-table">${list(rows.filter(p=>p.publicationChannel!=="INTERNAL"))}</div>
    </div>
    <div class="panel scroll"><h3>${state.editingPostId?"Edit":"Create"} ${internal?"employee announcement":"public release"}</h3>
      <p class="item-sub" role="status">${legacy?"This legacy Company News article is stored in the public channel. Archive it, then create an employee-only article.":internal?"Published stories appear in Company news on RIAINTRA Home. Existing employee audience restrictions apply.":"Destination: public Newsroom. Content is intended for website visitors."}</p>
      <div class="admin-grid">
        <div class="field wide"><label class="label">Headline</label><input id="newsPostTitle" class="input" value="${esc(item.title||"")}" placeholder="SKANDI launches…"></div>
        <div class="field" ${internal?"hidden":""}><label class="label">Slug</label><input id="newsPostSlug" class="input" value="${esc(item.slug||"")}" placeholder="skandi-launches"></div>
        <div class="field"><label class="label">Type</label><select id="newsPostType" ${internal||legacy?"disabled":""}>${(internal||legacy?["Company news"]:["Press release","Media statement","VOY announcement"]).map(v=>`<option ${String(item.contentType||item.type||"Press release")===v?"selected":""}>${v}</option>`).join("")}</select></div>
        <div class="field" ${internal?"hidden":""}><label class="label">Category</label><select id="newsPostCategory"><option value="">Uncategorized</option>${categories.map(c=>`<option value="${esc(c.categoryId||c._id||c.id||c.title)}" ${String(item.categoryId||item.category_id||"")===String(c.categoryId||c._id||c.id||c.title)?"selected":""}>${esc(c.title||c.name||"Category")}</option>`).join("")}</select></div>
        <div class="field"><label class="label">Last publication (read-only)</label><input readonly id="newsPostPublishAt" class="input" type="datetime-local" value="${esc(String(item.publishDate||item.publishAt||item.publish_at||"").slice(0,16))}"></div>
        <div class="field wide"><label class="label">Hero image asset</label><input id="newsPostImage" class="input" value="${esc(item.heroImage||item.heroImageUrl||item.hero_image_url||item.imageUrl||"")}" placeholder="Select or upload a Supabase asset" readonly></div>
        <div class="field full"><label class="label">Excerpt</label><textarea id="newsPostExcerpt">${esc(item.excerpt||item.summary||"")}</textarea></div>
        <div class="field full"><label class="label">Article body</label><textarea id="newsPostBody" style="min-height:220px">${esc(item.bodyHtml||item.body||item.content||"")}</textarea></div>
      </div>
      <div class="row" style="margin-top:8px"><button class="btn primary" data-action="save-news-post" ${legacy||!available?"disabled":""}>${item.status==="PUBLISHED"?"Save changes":"Save draft"}</button><button class="btn ok" data-action="publish-current-news-post" ${legacy||!available?"disabled":""}>${internal?"Publish to employees":"Publish publicly"}</button><button class="btn" data-action="clear-news-post">Clear</button></div>
    </div>
  </div>`;
}
function collectNewsPost(){
  const existing=state.newsroomPosts.find(p=>String(newsroomPostId(p))===String(state.editingPostId))||{};
  const bodyHtml=$("newsPostBody").value.trim();
  const summary=$("newsPostExcerpt").value.trim();
  const heroImage=$("newsPostImage").value.trim();
  return {
    ...existing,
    publicationChannel:state.editingPostId?(existing.publicationChannel||"PUBLIC"):state.newsChannel,
    postId:state.editingPostId||((state.newsChannel==="INTERNAL")?"":uid("POST")),
    title:$("newsPostTitle").value.trim(),
    slug:$("newsPostSlug").value.trim(),
    contentType:$("newsPostType").value,
    categoryId:$("newsPostCategory").value,
    publishDate:$("newsPostPublishAt").value||null,
    heroImage,
    thumbnailImage:existing.thumbnailImage||heroImage,
    summary,
    bodyHtml,
    bodyPlainText:bodyHtml.replace(/<style[\s\S]*?<\/style>/gi," ").replace(/<script[\s\S]*?<\/script>/gi," ").replace(/<[^>]+>/g," ").replace(/\s+/g," ").trim(),
    status:existing.status||"Draft",
    active:existing.active===true,
    updatedAt:new Date().toISOString()
  };
}
function renderPressContacts(){
  const item=state.pressContacts.find(c=>String(contactId(c))===String(state.editingContactId))||{};
  $("panel-presscontacts").innerHTML=`<div class="split">
    <div class="panel scroll"><h3>Press contacts</h3><div class="admin-table">${state.pressContacts.length?state.pressContacts.map(c=>`<article class="admin-row"><div><div class="news-meta"><span class="pill ${c.active===false?"bad":"ok"}">${c.active===false?"Inactive":"Active"}</span><span class="pill">${esc(c.region||c.market||"Global")}</span></div><div class="item-title">${esc(c.name||c.fullName||"Press contact")}</div><div class="item-sub">${esc(c.roleTitle||c.title||c.position||"")} · ${esc(c.email||"")} · ${esc(c.phone||"")}</div></div><button class="btn" data-edit-press-contact="${esc(contactId(c))}">Edit</button></article>`).join(""):`<div class="empty">No press contacts yet.</div>`}</div></div>
    <div class="panel scroll"><h3>${state.editingContactId?"Edit":"Add"} press contact</h3><div class="admin-grid">
      <div class="field wide"><label class="label">Name</label><input id="pressContactName" class="input" value="${esc(item.name||item.fullName||"")}"></div>
      <div class="field wide"><label class="label">Title / position</label><input id="pressContactTitle" class="input" value="${esc(item.roleTitle||item.title||item.position||"")}"></div>
      <div class="field"><label class="label">Email</label><input id="pressContactEmail" class="input" type="email" value="${esc(item.email||"")}"></div>
      <div class="field"><label class="label">Phone</label><input id="pressContactPhone" class="input" value="${esc(item.phone||"")}"></div>
      <div class="field"><label class="label">Market</label><input id="pressContactMarket" class="input" value="${esc(item.region||item.market||"")}" placeholder="US / Nordics / Global"></div>
      <div class="field"><label class="label">Active</label><select id="pressContactActive"><option value="true" ${item.active!==false?"selected":""}>Yes</option><option value="false" ${item.active===false?"selected":""}>No</option></select></div>
      <div class="field full"><label class="label">Notes</label><textarea id="pressContactNotes">${esc(item.availabilityText||item.notes||item.summary||"")}</textarea></div>
    </div><div class="row" style="margin-top:8px"><button class="btn primary" data-action="save-press-contact">Save contact</button><button class="btn" data-action="clear-press-contact">Clear</button></div></div>
  </div>`;
}
function collectPressContact(){
  const existing=state.pressContacts.find(c=>String(contactId(c))===String(state.editingContactId))||{};
  return {
    ...existing,
    contactId:state.editingContactId||contactId(existing)||uid("CONTACT"),
    name:$("pressContactName").value.trim(),
    roleTitle:$("pressContactTitle").value.trim(),
    email:$("pressContactEmail").value.trim(),
    phone:$("pressContactPhone").value.trim(),
    region:$("pressContactMarket").value.trim(),
    active:$("pressContactActive").value==="true",
    availabilityText:$("pressContactNotes").value.trim(),
    updatedAt:new Date().toISOString()
  };
}
function upsert(listName,idField,item){
  const list=state[listName]||[];
  const id=item[idField]||item._id;
  const i=list.findIndex(x=>(x[idField]||x._id)===id);
  if(i>=0)list[i]={...list[i],...item};else list.unshift(item);
  state[listName]=list;
}
function handleAction(action){
  if(publishJob&&["save-page","save-current","save-issue","save-issue-upload","new-standard-issue","load-current-voy","add-standard-pages","move-page-up","move-page-down","delete-current-page","archive-issue"].includes(action)){actionError("Wait for the pending publication request before changing issue records.");return}
  if(action==="recover-revision-draft"||action==="retry-revision-recovery"){sendRevisionRecovery(action==="retry-revision-recovery");return}
  if(action==="dismiss-revision-recovery"){if(recoveryJob?.status==="error"&&confirm("Dismiss this recovery ID? A partial draft may still exist; check Issues before starting another recovery.")){recoveryJob=null;renderPublicationHistory()}return}
  if(action==="open-recovered-draft"){openRecoveredDraft();return}
  if(action==="load-revision-history"){requestRevisionHistory();return}
  if(action==="print-revision-layout"||action==="print-revision-text"){printRevision(action==="print-revision-text");return}
  if(["new-standard-issue","save-issue","save-issue-upload","archive-issue"].includes(action)&&(builderDraft||dirtyPanels.has("builder")||builderSavePending())){actionError("Save or discard unsaved page changes first.");return}
  if(action==="refresh"){status("Refreshing VOY data...");requestLiveRefresh("manual");return}
  if(action==="public-preview"){post("VOY_PUBLIC_PREVIEW_REQUEST",{issueId:currentIssueId()});toast("Public preview requested.");return}
  if(action==="close-modal"){$("modalOverlay").style.display="none";return}
  if(action==="new-issue"){state.editingIssueId="";setPanel("issues");return}
  if(action==="new-standard-issue"){
    const issueId=uid("ISSUE");
    const issue={issueId,title:"VOY by SKANDI · The Greece Issue",edition:"Issue 01 / Summer 2026",slug:`voy-greece-${new Date().getFullYear()}`,publishDate:today(),publishStatus:"DRAFT",featured:state.issues.length===0,categories:["Destinations","Travel Guide","Airline Guide"],destinations:["Greece","Santorini","Crete","Mykonos","Skiathos"],coverImageUrl:"https://static.wixstatic.com/media/394052_df1cdfcfeb434cd1aa47ee47949309f3~mv2.png",summary:"The current VOY Greece edition loaded as a fully editable template-based issue.",searchText:"VOY Greece airline guide airport guide",printSettings:"A4, 3mm bleed, structured digital issue"};
    const pages=currentVoyBlueprint(issueId);
    state.issues.unshift(issue);state.pages.push(...pages);state.selectedIssueId=issueId;state.editingIssueId=issueId;state.selectedPageId=pages[0].pageId;
    post("VOY_ADMIN_SAVE_ISSUE_PACKAGE",{issue,pages});toast(`Created the current ${pages.length}-page VOY edition as editable templates.`,"ok");setPanel("builder");return;
  }
  if(action==="clear-issue"){state.editingIssueId="";renderIssues();return}
  if(action==="save-issue"||action==="save-issue-upload"){
    const issue=collectIssue(); if(!issue.title){toast("Issue title is required.","bad");return}
    upsert("issues","issueId",issue);state.selectedIssueId=issue.issueId;state.editingIssueId=issue.issueId;
    post(action==="save-issue-upload"?"VOY_ADMIN_SAVE_ISSUE_WITH_UPLOAD":"VOY_ADMIN_SAVE_ISSUE_METADATA",{issue});toast("Issue saved to local draft and sent to backend.","ok");refreshAfterSave("save-issue");renderAll();return;
  }
  if(action==="publish-issue"){
    if(publishJob){actionError("A publication request is already awaiting confirmation.");return}
    if(builderDraft||dirtyPanels.has("builder")||dirtyPanels.has("issues")||builderSavePending()||[...pendingActions.values()].some(item=>/VOY_ADMIN_SAVE_(PAGE|ISSUE)/.test(item.type))){actionError("Save or discard unsaved issue and page changes before publication.");return}
    const issue=currentIssue(),issueId=currentIssueId(),pages=issuePages();
    if(!state.voyLoaded||!issue||issue.publishStatus==="ARCHIVED"){actionError("Select a saved, non-archived issue.");return}
    if(publicationRefreshRequired===issueId){actionError("Refresh saved issues and pages before another publication attempt.");return}
    if(!pages.length||pages.length>500||pages.some(page=>!String(page.title||"").trim()||!["APPROVED","PUBLISHED"].includes(page.status))){actionError("Every saved page requires a title and editorial approval.");return}
    const expected={issueRevision:issue.revision,issueUpdatedAt:issue.updatedAt,pages:pages.map(page=>({pageId:page.pageId||page._id,revision:page.revision,updatedAt:page.updatedAt}))};
    const validStamp=(revision,updatedAt)=>Number.isSafeInteger(revision)&&revision>=1&&typeof updatedAt==="string"&&Number.isFinite(Date.parse(updatedAt));
    if(!validStamp(expected.issueRevision,expected.issueUpdatedAt)||expected.pages.some(page=>!page.pageId||!validStamp(page.revision,page.updatedAt))){actionError("Refresh the issue and all page records before publishing.");return}
    if(!confirm("Publish the saved, approved pages of "+issue.title+"? No unsaved edits will be included."))return;
    const requestId="voy-publish-"+Date.now()+"-"+(++publishSequence);
    publishJob={issueId,requestId};renderAll();
    post("VOY_ADMIN_PUBLISH_ISSUE",{issueId,expected,requestId});toast("Publication requested; awaiting backend confirmation.");return;
  }
  if(action==="archive-issue"){
    if(!currentIssueId()){toast("Select an issue first.","bad");return}
    post("VOY_ADMIN_ARCHIVE_ISSUE",{issueId:currentIssueId()});status("Archiving issue…");return;
  }
  if(action==="load-current-voy"){
    if(builderDraft||dirtyPanels.has("builder")||builderSavePending()){actionError("Save or discard page changes before replacing the issue.");return}
    if(!currentIssueId()){toast("Create or select an issue first.","bad");return}
    if(issuePages().length&&!confirm("Replace the selected issue pages with the current VOY edition?"))return;
    const issueId=currentIssueId();const existingIds=new Set(issuePages().map(x=>x.pageId||x._id));state.pages=state.pages.filter(x=>!existingIds.has(x.pageId||x._id));const pages=currentVoyBlueprint(issueId);state.pages.push(...pages);state.selectedPageId=pages[0].pageId;
    post("VOY_ADMIN_SAVE_PAGES",{issueId,pages,replaceIssuePages:true});toast(`Loaded ${pages.length} editable VOY pages into this issue.`,"ok");renderAll();return;
  }
  if(action==="add-standard-pages"){
    if(builderDraft||dirtyPanels.has("builder")||builderSavePending()){actionError("Save or discard page changes before adding layouts.");return}
    if(!currentIssueId()){toast("Create or select an issue first.","bad");return}
    const existing=new Set(issuePages().map(p=>p.template));const additions=templates.filter(t=>!existing.has(t.id)&&!["spread-left","spread-right"].includes(t.id)).map((t,i)=>makeTemplatePage(t,issuePages().length+i,currentIssueId()));
    if(!additions.length){toast("All layout types are already in this issue.");return}
    state.pages.push(...additions);post("VOY_ADMIN_SAVE_PAGES",{issueId:currentIssueId(),pages:additions});state.selectedPageId=additions[0].pageId;toast(`Added ${additions.length} missing page layouts.`,"ok");renderAll();return;
  }
  if(action==="new-page"){prepareBuilderDraft("new");return}
  if(action==="copy-page"||action==="reuse-page-layout"){prepareBuilderDraft(action==="copy-page"?"copy":"layout");return}
  if(action==="add-block"){
    if(builderSavePending()||!currentPage())return;let page;try{page=collectPage()}catch(error){actionError(error.message);return}const schema=BLOCK_SCHEMAS[page.template]||[];const item={};schema.forEach(([key])=>item[key]="");page.blocks.push(item);updateBuilderWorking(page);renderBuilder();return;
  }
  if(action==="save-page"||action==="save-current"){
    if(state.activePanel==="builder"){
      if(!state.voyLoaded||builderSavePending())return;
      if(!currentPage()){actionError("Create a new page draft first.");return}
      let page;try{page=collectPage()}catch(error){actionError(error.message||"Check the page fields.");return}
      if(!page.title||!page.issueId||!Number.isInteger(page.pageNo)||page.pageNo<1||page.pageNo>500){actionError("Enter a page title and a page number from 1 to 500 in a saved issue.");return}
      if(issuePages().some(item=>(item.pageId||item._id)!==page.pageId&&Number(item.pageNo)===page.pageNo)){actionError("Another page already uses this page number.");return}
      if(builderDraft?.pageId===page.pageId){page.status="DRAFT";builderDraft={...page}}
      state.selectedPageId=page.pageId;markBuilderDirty();builderSaveNotice="Saving page…";if($("builderSaveNotice"))$("builderSaveNotice").textContent=builderSaveNotice;
      post("VOY_ADMIN_SAVE_PAGE",{page});
      const button=$("panel-builder")?.querySelector('[data-action="save-page"]');if(button)button.disabled=true;
      return
    }
    if(state.activePanel==="articles"){handleAction("save-article");return}
    if(state.activePanel==="issues"){handleAction("save-issue");return}
    if(state.activePanel==="brandkit"){handleAction("save-brand-kit");return}
    if(state.activePanel==="distribution"){handleAction("save-distribution-kit");return}
    if(state.activePanel==="pressreleases"){handleAction("save-news-post");return}
    if(state.activePanel==="presscontacts"){handleAction("save-press-contact");return}
    toast("Nothing active to save.");return;
  }
  if(action==="move-page-up"||action==="move-page-down"){
    if(builderDraft||builderSavePending()||dirtyPanels.has("builder")){actionError("Save or discard page changes before reordering.");return}
    const current=currentPage();if(!current)return;const ordered=issuePages();const index=ordered.findIndex(p=>(p.pageId||p._id)===(current.pageId||current._id));const target=action==="move-page-up"?index-1:index+1;if(index<0||target<0||target>=ordered.length)return;
    [ordered[index].pageNo,ordered[target].pageNo]=[ordered[target].pageNo,ordered[index].pageNo];post("VOY_ADMIN_REORDER_PAGES",{issueId:currentIssueId(),pages:ordered.map(p=>({pageId:p.pageId||p._id,pageNo:p.pageNo}))});renderAll();return;
  }
  if(action==="delete-current-page"){
    if(builderSavePending())return;
    if(builderDraft){if(confirm("Discard this unsaved draft?")){discardBuilderDraft();dirtyPanels.delete("builder");renderBuilder()}return}
    const p=currentPage();if(!p||!confirm("Remove this page from the issue?"))return;const id=p.pageId||p._id;state.pages=state.pages.filter(x=>(x.pageId||x._id)!==id);state.selectedPageId=issuePages()[0]?.pageId||"";post("VOY_ADMIN_DELETE_PAGE",{pageId:id,issueId:currentIssueId()});renderAll();return;
  }
  if(action==="toggle-bleed"){document.querySelectorAll(".mag-page").forEach(p=>p.classList.toggle("bleed"));return}
  if(action==="print-page"||action==="export-page-pdf"||action==="print-page-text"){let page;try{page=collectPage()}catch(error){toast(error.message||"Check the page fields.","bad");return}printVoyPages([page],action==="print-page-text");return}
  if(["export-print","export-print-text","export-review-layout","export-review-text"].includes(action)){
    if(builderDraft||dirtyPanels.has("builder")||builderSavePending()){actionError("Save or discard page changes before printing the issue. Use page preview to review unsaved work.");return}
    printVoyPages(issuePages(),action==="export-print-text"||action==="export-review-text",{review:action.startsWith("export-review-"),paper:reviewPaper,source:"editorial"});return
  }
  if(action==="new-article"){const a={articleId:uid("ARTICLE"),issueId:currentIssueId(),title:"New article brief",status:"DRAFT",contentType:"Feature",targetWords:900};state.articles.unshift(a);state.selectedArticleId=a.articleId;setPanel("articles");return}
  if(action==="save-article"){const a=collectArticle();if(!a.title){toast("Article title is required.","bad");return}upsert("articles","articleId",a);state.selectedArticleId=a.articleId;post("VOY_ADMIN_SAVE_ARTICLE",{article:a});toast("Article saved.","ok");refreshAfterSave("save-article");renderAll();return}
  if(action==="send-approval"){const a=collectArticle();post("VOY_APPROVAL_SEND_REQUEST",{article:a,issueId:currentIssueId()});toast("Approval request sent.");return}
  if(action==="request-copy-assist"||action==="request-copy-assist-article"){let payload;if(action.includes("article"))payload={article:collectArticle()};else{try{payload={page:collectPage()}}catch(error){toast(error.message||"Check the page fields.","bad");return}}post("VOY_COPY_ASSIST_REQUEST",payload);toast("Copy assist requested.");return}
  if(action==="seo-check"){let page;try{page=collectPage()}catch(error){toast(error.message||"Check the page fields.","bad");return}post("VOY_SEO_ANALYZE_REQUEST",{page,issue:currentIssue()});toast("SEO analysis requested.");return}
  if(action==="open-asset-upload"){post("VOY_ASSET_UPLOAD_OPEN_REQUEST",{issueId:currentIssueId()});toast("Upload hook requested.");return}
  if(action==="audit-asset-licenses"){makeQualityReport("licenses");setPanel("quality");return}
  if(action==="research-destination"){post("VOY_DESTINATION_RESEARCH_REQUEST",{destination:$("researchDestination").value,tone:$("researchTone").value,language:$("researchLang").value,providers:["mediawiki","wikidata","restcountries","opentripmap","openverse"]});toast("Destination research requested.");return}
  if(action==="insert-research-page"){
    if(!state.destinationResearch){actionError("Run research first.");return}
    if(builderSavePending()){actionError("Wait for the page save to finish.");return}
    if(!currentPage())prepareBuilderDraft("new");
    if(!currentPage())return;
    let page;try{page=collectPage()}catch(error){actionError(error.message);return}
    const research=state.destinationResearch;Object.assign(page,{destination:research.destination,kicker:"Destination guide",title:research.headline||page.title,deck:research.summary||page.deck,body:[research.summary,arr(research.pois).join("\n")].filter(Boolean).join("\n\n")});
    updateBuilderWorking(page);setPanel("builder");renderBuilder();return
  }
  if(action==="make-travel-card-from-research"){const r=state.destinationResearch;if(!r){toast("Run research first.","bad");return}const c={cardId:uid("CARD"),title:r.destination,path:`/destinations/${String(r.destination).toLowerCase().replace(/[^a-z0-9]+/g,"-")}`,imageUrl:"",active:true,tags:arr(r.bestFor),summary:r.summary};state.travelCards.unshift(c);post("VOY_ADMIN_SAVE_TRAVEL_CARD",{card:c});refreshAfterSave("save-travel-card");setPanel("travelcards");return}
  if(action==="generate-pr-brief"||action==="request-pr-brief"){post("VOY_PR_BRIEF_GENERATE_REQUEST",{campaign:collectCampaign(),issue:currentIssue(),pages:issuePages()});toast("PR brief generation requested.");return}
  if(action==="generate-social-pack"){post("VOY_SOCIAL_PACK_GENERATE_REQUEST",{campaign:collectCampaign(),issue:currentIssue()});toast("Social pack requested.");return}
  if(["open-marketing-campaigns","open-ad-campaigns","open-ad-report"].includes(action)){
    const view=action==="open-ad-report"?"report":action==="open-ad-campaigns"?"advertising":"marketing";
    if(view!==state.campaignView)changeCampaignEditor("campaignView",view);return
  }
  if(action==="load-ad-report"){requestAdReport();return}
  if(action==="new-campaign"){changeCampaignEditor("editingCampaignId","");return}
  if(action==="new-ad-campaign"){changeCampaignEditor("editingAdCampaignId","");return}
  if(action==="save-campaign"||action==="save-ad-campaign"){
    if(!state.voyLoaded||adCampaignPending())return;
    const advertising=action==="save-ad-campaign",c=advertising?collectAdCampaign():collectCampaign();
    if(!c.name||(advertising&&!c.advertiserName)){actionError(advertising?"Enter a campaign and public advertiser name.":"Enter a campaign name.");return}
    if(advertising&&((Boolean(c.startDate)!==Boolean(c.endDate))||(c.startDate&&c.startDate>c.endDate)||(c.status==="REVIEW"&&(!c.issueId||!c.pageId||!c.startDate)))){actionError("Check the planning dates and assign a saved advertisement page before review.");return}
    if(advertising)state.editingAdCampaignId=c.campaignId;else state.editingCampaignId=c.campaignId;
    state.campaignSaveNotice="";if($("adSaveStatus"))$("adSaveStatus").textContent="";
    dirtyPanels.add("campaign");post("VOY_ADMIN_SAVE_CAMPAIGN",{campaign:c});
    const button=findAction("data-action="+action);if(button)button.disabled=true;
    return;
  }
  if(action==="save-category"){const c=collectCategory();if(!c.title){toast("Category title is required.","bad");return}upsert("categories","categoryId",c);post("VOY_ADMIN_SAVE_CATEGORY",{category:c});refreshAfterSave("save-category");renderAll();return}
  if(action==="clear-category"){state.editingCategoryId="";renderCategories();return}
  if(action==="save-banner"){const b=collectBanner();if(!b.title){toast("Banner title is required.","bad");return}upsert("banners","bannerId",b);post("VOY_ADMIN_SAVE_BANNER",{banner:b});refreshAfterSave("save-banner");renderAll();return}
  if(action==="clear-banner"){state.editingBannerId="";renderBanners();return}
  if(action==="save-card"){const c=collectCard();if(!c.title){toast("Travel card title is required.","bad");return}upsert("travelCards","cardId",c);post("VOY_ADMIN_SAVE_TRAVEL_CARD",{card:c});refreshAfterSave("save-travel-card");renderAll();return}
  if(action==="clear-card"){state.editingCardId="";renderTravelCards();return}
  if(action==="run-quality-lab"){makeQualityReport("all");return}
  if(action==="copy-chief-review"){makeQualityReport("copy");return}
  if(action==="fact-check-claims"){makeQualityReport("facts");return}
  if(action==="accessibility-seo-check"){makeQualityReport("accessibility");return}
  if(action==="translate-package"){prepareVoyLocalization();return}
  if(action==="download-localization"){downloadVoyLocalization();return}
  if(action==="download-localization-review"){downloadVoyLocalization(true);return}
  if(action==="import-localization"){importVoyLocalization();return}
  if(["localization-review-unit","localization-prev","localization-next","localization-go","localization-next-pending"].includes(action)){updateVoyLocalizationUnit(action);return}
  if(action==="select-localization-review"){if(currentLocalizationWorksheet()){localizationDraft.previewReview=true;}renderQualityLab();$("voyLocalizationReviewJson")?.focus();$("voyLocalizationReviewJson")?.select();return}
  if(action==="select-localization"){$("voyLocalizationJson")?.focus();$("voyLocalizationJson")?.select();return}
  if(action==="save-brand-kit"){state.brandKit=collectBrandKit();post("VOY_BRAND_KIT_SAVE",{brandKit:state.brandKit});toast("Brand kit saved locally and sent to backend.","ok");refreshAfterSave("save-brand-kit");renderAll();return}
  if(action==="run-brand-guard"){const kit=document.getElementById("brandName")?collectBrandKit():state.brandKit;post("VOY_BRAND_GUARD_REQUEST",{brandKit:kit,issue:currentIssue(),pages:issuePages(),articles:state.articles.filter(a=>String(a.issueId||a.issueRef||"")===String(currentIssueId()))});toast("Brand guard requested.");return}
  if(action==="run-print-qa"){renderPrintQa();return}
  if(action==="prepare-print-export"){actionError("Press-ready PDF production is not configured. Use browser review printing.");return}
  if(action==="generate-distribution-kit"){
    const kit={kitId:uid("DIST"),issueId:currentIssueId(),name:$("distName").value.trim(),market:$("distMarket").value.trim(),channel:$("distChannel").value,ctaPath:$("distCta").value.trim(),utmCampaign:$("distUtm").value.trim(),angle:$("distAngle").value.trim(),createdAt:new Date().toISOString()};
    post("VOY_DISTRIBUTION_KIT_REQUEST",{kit,issue:currentIssue(),pages:issuePages(),campaigns:marketingCampaigns(),brandKit:state.brandKit});toast("Distribution kit requested.");return}
  if(action==="save-distribution-kit"){
    if(!state.distributionKit){toast("Prepare a launch kit before saving.","bad");return}
    const kit=state.distributionKit;
    post("VOY_DISTRIBUTION_KIT_SAVE",{kit});toast("Saving distribution kit…");refreshAfterSave("save-distribution-kit");renderAll();return}
  if(action==="image-enhance"){post("VOY_MEDIA_ENHANCE_REQUEST",{issueId:currentIssueId(),assets:state.assets,mode:"editorial-quality"});toast("Media enhancement request sent.");return}
  if(action==="save-api-config"){post("VOY_CONNECTOR_CONFIG_SAVE",{aliases:{asset:$("apiAssetAlias").value,research:$("apiResearchAlias").value,export:$("apiExportAlias").value},enabled:$("apiEnabled").value==="true"});toast("Connector aliases sent to backend.");refreshAfterSave("save-connector-config");return}
  if(action==="refresh-newsroom"){post("NEWSROOM_ADMIN_REFRESH",{});status("Refreshing newsroom data…");return}
  if(action==="new-news-post"||action==="new-company-news"){state.editingPostId="";state.newsChannel=action==="new-company-news"?"INTERNAL":"PUBLIC";renderPressReleases();return}
  if(action==="clear-news-post"){state.editingPostId="";renderPressReleases();return}
  if(action==="save-news-post"){
    if(!state.newsChannelsReady||[...pendingActions.values()].some(x=>x.type.startsWith("NEWSROOM_")))return;
    const item=collectNewsPost();if(!item.title){toast("Headline is required.","bad");return}if(item.legacyInternal){toast("Archive the misplaced article first.","bad");return}
    post("NEWSROOM_SAVE_POST",{item});return;
  }
  if(action==="publish-current-news-post"){
    if(!state.newsChannelsReady||[...pendingActions.values()].some(x=>x.type.startsWith("NEWSROOM_")))return;
    const item=collectNewsPost();if(!item.title){toast("Headline is required.","bad");return}if(item.legacyInternal){toast("Archive the misplaced article first.","bad");return}
    if(!confirm(item.publicationChannel==="INTERNAL"?"Publish to authorized employees in SuccessFactors?":"Publish to the PUBLIC Newsroom, visible to website visitors?"))return;
    post("NEWSROOM_PUBLISH_POST",{postId:item.postId,item});return;
  }
  if(action==="clear-press-contact"){state.editingContactId="";renderPressContacts();return}
  if(action==="save-press-contact"){
    const item=collectPressContact();if(!item.name||!item.email){toast("Contact name and email are required.","bad");return}upsert("pressContacts","contactId",item);state.editingContactId=item.contactId;post("NEWSROOM_SAVE_CONTACT",{item});toast("Press contact saved.","ok");return;
  }
}
// Preserve in-progress editor inputs when background data arrives or a different
// workspace is opened. Switching the record itself may discard those inputs.
document.addEventListener("click",event=>{
  const button=event.target.closest("button");if(button){lastActionOrigin=button;button.parentElement?.querySelectorAll(":scope > .mc-inline-error").forEach(el=>el.remove())}
  if(publishJob&&event.target.closest("[data-delete-page],[data-delete-issue],[data-archive-issue],[data-publish-issue]")){event.preventDefault();event.stopImmediatePropagation();actionError("Wait for the pending publication request.");return}
  const builderSwitch=event.target.closest("[data-edit-page],[data-select-issue],[data-edit-issue],[data-delete-page]");
  if(event.target.closest("[data-publish-issue],[data-archive-issue]")&&(builderDraft||dirtyPanels.has("builder")||builderSavePending())){event.preventDefault();event.stopImmediatePropagation();actionError("Save or discard unsaved page changes first.");return}
  if(builderSwitch&&(builderDraft||dirtyPanels.has("builder")||builderSavePending())){
    if(builderSavePending()||!confirm("Discard unsaved page changes before switching records?")){event.preventDefault();event.stopImmediatePropagation();return}
    discardBuilderDraft();dirtyPanels.delete("builder");
  }
  const changingRecord=event.target.closest("[data-edit-page],[data-select-issue],[data-edit-article],[data-edit-web-content],[data-edit-web-media],[data-web-plan-page],[data-edit-press-contact],[data-edit-news-post]");
  const fresh=button?.dataset.action&&["new-issue","new-article","clear-issue","new-news-post","new-company-news","clear-news-post","clear-press-contact"].includes(button.dataset.action);
  if((changingRecord||fresh)&&dirtyPanels.has(state.activePanel)){
    if(!confirm("Discard the unsaved changes in this editor and open another record?")){event.preventDefault();event.stopImmediatePropagation();return}
    if(state.activePanel==="builder")discardBuilderDraft();dirtyPanels.delete(state.activePanel);
  }
},true);
const editablePanels=new Set(["siteplan","webcontent","webmedia","issues","builder","articles","pressreleases","presscontacts","brandkit","categories","banners","travelcards","campaign"]);
const selectionIds=new Set(["builderIssueSelect","webPlanPage","webContentPage","webContentSection","webContentField","webMediaPage","webMediaSection","webMediaSlotSelect","releasePage"]);
const originalSelections=new WeakMap();
document.addEventListener("focusin",event=>{if(selectionIds.has(event.target.id))originalSelections.set(event.target,event.target.value)},true);
document.addEventListener("change",event=>{
  if(event.target.id==="builderIssueSelect"&&(builderDraft||dirtyPanels.has("builder")||builderSavePending())){
    if(builderSavePending()||!confirm("Discard unsaved page changes before changing issues?")){event.target.value=currentIssueId();event.stopImmediatePropagation();return}
    discardBuilderDraft();dirtyPanels.delete("builder");return
  }
  if(selectionIds.has(event.target.id)&&dirtyPanels.has(state.activePanel)){
    if(!confirm("Discard unsaved changes before changing this selection?")){event.target.value=originalSelections.get(event.target)??event.target.value;event.stopImmediatePropagation()}else dirtyPanels.delete(state.activePanel)
  }
},true);
function markEditorDirty(event){const field=event.target;if(!field?.matches?.("input,textarea,select,[contenteditable=true]")||selectionIds.has(field.id))return;const panel=field.closest(".panel-view");if(!panel||!editablePanels.has(panel.id.replace(/^panel-/,""))||field.type==="search"||/query|search|filter/i.test(field.id||""))return;const id=panel.id.replace(/^panel-/,"");dirtyPanels.add(id);editVersions.set(id,(editVersions.get(id)||0)+1)}
document.addEventListener("input",markEditorDirty,true);document.addEventListener("change",markEditorDirty,true);
document.addEventListener("change",event=>{
  if(["voyLocaleSource","voyLocaleTarget"].includes(event.target.id)){
    const key=event.target.id==="voyLocaleSource"?"source":"target",value=event.target.value;
    if(hasVoyLocalizationWork()&&!confirm("Change languages and discard this local translation workspace? Export or copy your work first.")){event.target.value=localizationDraft[key];return}
    localizationDraft=emptyVoyLocalization(key==="source"?value:localizationDraft.source,key==="target"?value:localizationDraft.target);renderQualityLab();return
  }
  if(event.target.matches("[data-review-paper]")){reviewPaper=event.target.value==="letter"?"letter":"a4";document.querySelectorAll("[data-review-paper]").forEach(select=>select.value=reviewPaper);return}
  if(event.target.id==="revisionIssueFilter"){invalidateRevisionHistory("");publicationHistory.issueId=event.target.value;renderPublicationHistory();return}
  if(event.target.id==="revisionPageFilter"){publicationHistory.pageNo=Number(event.target.value);renderPublicationHistory();return}
  if(event.target.id==="adReportIssueFilter"){state.adReport={issueId:event.target.value,requestId:"",status:"idle",result:null,message:""};renderCampaign();return}
  if(event.target.id==="adIssueId")$("adPageId").innerHTML=adPageOptions(event.target.value);
  if(["adIssueId","adPageId","adPlacement","adStatus","adStartDate","adEndDate"].includes(event.target.id))updateAdPlacementHint();
});
document.addEventListener("input",handleVoyLocalizationInput);
window.addEventListener("beforeunload",event=>{if(dirtyPanels.size||hasVoyLocalizationWork()){event.preventDefault();event.returnValue=""}});
function settleSave(prefix,payload={}){const matching=[...pendingActions.entries()].filter(([,item])=>item.type.startsWith(prefix));const entry=payload.requestId?matching.find(([id])=>id===payload.requestId):null;if(!entry)return;const [id,item]=entry;pendingActions.delete(id);const button=findAction(item.key);button?.parentElement?.querySelectorAll(":scope > .mc-action-state").forEach(el=>el.remove());if((editVersions.get(item.panel)||0)===item.version&&![...pendingActions.values()].some(other=>other.panel===item.panel))dirtyPanels.delete(item.panel)}
document.addEventListener("click",e=>{
  const inspectRevision=e.target.closest("[data-inspect-revision]");if(inspectRevision){requestRevisionHistory(Number(inspectRevision.dataset.inspectRevision));return}
  const openKit=e.target.closest("[data-open-distribution-kit]");if(openKit){const kit=state.distributionKits.find(x=>String(x.kitId||x._id||"")===openKit.dataset.openDistributionKit);if(kit){state.distributionKit=JSON.parse(JSON.stringify(kit));renderDistribution()}return}
  const module=e.target.closest("[data-module]");if(module){setModule(module.dataset.module);return}
  const nav=e.target.closest("[data-panel]");if(nav){setPanel(nav.dataset.panel);return}
  const act=e.target.closest("[data-action]");if(act){handleAction(act.dataset.action);return}
  const tmpl=e.target.closest("[data-template]");if(tmpl){
    if(builderSavePending())return;
    if(!currentPage()){handleAction("new-page");return}
    let page;try{page=collectPage()}catch(error){actionError(error.message);return}
    page.template=tmpl.dataset.template;updateBuilderWorking(page);renderBuilder();return
  }
  const blockRemove=e.target.closest("[data-block-remove]");if(blockRemove){if(builderSavePending())return;let p;try{p=collectPage()}catch(error){actionError(error.message);return}const b=parseBlocks(p.blocks);b.splice(Number(blockRemove.dataset.blockRemove),1);p.blocks=b;updateBuilderWorking(p);renderBuilder();return}
  const blockMove=e.target.closest("[data-block-move]");if(blockMove){if(builderSavePending())return;let p;try{p=collectPage()}catch(error){actionError(error.message);return}const b=parseBlocks(p.blocks),i=Number(blockMove.dataset.blockIndexAction),j=blockMove.dataset.blockMove==="up"?i-1:i+1;if(i>=0&&j>=0&&j<b.length){[b[i],b[j]]=[b[j],b[i]];p.blocks=b;updateBuilderWorking(p);renderBuilder()}return}
  const page=e.target.closest("[data-edit-page]");if(page){state.selectedPageId=page.dataset.editPage;setPanel("builder");return}
  const delPage=e.target.closest("[data-delete-page]");if(delPage&&confirm("Delete page?")){const pageId=delPage.dataset.deletePage;state.pages=state.pages.filter(p=>(p.pageId||p._id)!==pageId);post("VOY_ADMIN_DELETE_PAGE",{pageId,issueId:currentIssueId()});renderAll();return}
  const selIssue=e.target.closest("[data-select-issue]");if(selIssue){state.selectedIssueId=selIssue.dataset.selectIssue;renderAll();return}
  const editIssue=e.target.closest("[data-edit-issue]");if(editIssue){state.editingIssueId=editIssue.dataset.editIssue;setPanel("issues");return}
  const publishIssue=e.target.closest("[data-publish-issue]");if(publishIssue){state.selectedIssueId=publishIssue.dataset.publishIssue;handleAction("publish-issue");return}
  const archiveIssue=e.target.closest("[data-archive-issue]");if(archiveIssue){state.selectedIssueId=archiveIssue.dataset.archiveIssue;handleAction("archive-issue");return}
  const delIssue=e.target.closest("[data-delete-issue]");if(delIssue&&confirm("Delete issue?")){state.issues=state.issues.filter(i=>(i.issueId||i._id)!==delIssue.dataset.deleteIssue);post("VOY_ADMIN_DELETE_ISSUE",{issueId:delIssue.dataset.deleteIssue});refreshAfterSave("delete-issue");renderAll();return}
  const editPost=e.target.closest("[data-edit-news-post]");if(editPost){state.editingPostId=editPost.dataset.editNewsPost;setPanel("pressreleases");return}
  const publishPost=e.target.closest("[data-publish-news-post]");if(publishPost){const item=state.newsroomPosts.find(p=>String(newsroomPostId(p))===String(publishPost.dataset.publishNewsPost));if(item&&!item.legacyInternal&&state.newsChannelsReady&&![...pendingActions.values()].some(x=>x.type.startsWith("NEWSROOM_"))&&confirm(item.publicationChannel==="INTERNAL"?"Publish to employees?":"Publish publicly?")){post("NEWSROOM_PUBLISH_POST",{postId:newsroomPostId(item)})}return}
  const archivePost=e.target.closest("[data-archive-news-post]");if(archivePost){if(![...pendingActions.values()].some(x=>x.type.startsWith("NEWSROOM_"))&&confirm("Archive this article and remove it from its published channel?"))post("NEWSROOM_ARCHIVE_POST",{postId:archivePost.dataset.archiveNewsPost});return}
  const editContact=e.target.closest("[data-edit-press-contact]");if(editContact){state.editingContactId=editContact.dataset.editPressContact;setPanel("presscontacts");return}
  const editCampaign=e.target.closest("[data-edit-campaign]");if(editCampaign){changeCampaignEditor("editingCampaignId",editCampaign.dataset.editCampaign);return}
  const editAdCampaign=e.target.closest("[data-edit-ad-campaign]");if(editAdCampaign){changeCampaignEditor("editingAdCampaignId",editAdCampaign.dataset.editAdCampaign);return}
  const editArticle=e.target.closest("[data-edit-article]");if(editArticle){state.selectedArticleId=editArticle.dataset.editArticle;setPanel("articles");return}
  const delArticle=e.target.closest("[data-delete-article]");if(delArticle&&confirm("Delete article?")){state.articles=state.articles.filter(a=>(a.articleId||a._id)!==delArticle.dataset.deleteArticle);post("VOY_ADMIN_DELETE_ARTICLE",{articleId:delArticle.dataset.deleteArticle});refreshAfterSave("delete-article");renderAll();return}
  const importAsset=e.target.closest("[data-import-asset]");if(importAsset){const id=importAsset.dataset.importAsset;const a=state.assetResults.find(x=>String(x.assetId||x.id||x.url)===id);if(a){state.assets.unshift({...a,assetId:a.assetId||uid("ASSET"),importedAt:new Date().toISOString()});post("VOY_ASSET_IMPORT_REQUEST",{asset:a});toast("Asset imported.");refreshAfterSave("import-asset");renderAll()}return}
  const editCat=e.target.closest("[data-edit-category]");if(editCat){state.editingCategoryId=editCat.dataset.editCategory;renderCategories();return}
  const delCat=e.target.closest("[data-delete-category]");if(delCat&&confirm("Delete category?")){state.categories=state.categories.filter(c=>(c.categoryId||c._id)!==delCat.dataset.deleteCategory);post("VOY_ADMIN_DELETE_CATEGORY",{categoryId:delCat.dataset.deleteCategory});refreshAfterSave("delete-category");renderAll();return}
  const editBan=e.target.closest("[data-edit-banner]");if(editBan){state.editingBannerId=editBan.dataset.editBanner;renderBanners();return}
  const delBan=e.target.closest("[data-delete-banner]");if(delBan&&confirm("Delete banner?")){state.banners=state.banners.filter(b=>(b.bannerId||b._id)!==delBan.dataset.deleteBanner);post("VOY_ADMIN_DELETE_BANNER",{bannerId:delBan.dataset.deleteBanner});refreshAfterSave("delete-banner");renderAll();return}
  const editCard=e.target.closest("[data-edit-card]");if(editCard){state.editingCardId=editCard.dataset.editCard;renderTravelCards();return}
  const delCard=e.target.closest("[data-delete-card]");if(delCard&&confirm("Delete travel card?")){state.travelCards=state.travelCards.filter(c=>(c.cardId||c._id)!==delCard.dataset.deleteCard);post("VOY_ADMIN_DELETE_TRAVEL_CARD",{cardId:delCard.dataset.deleteCard});refreshAfterSave("delete-travel-card");renderAll();return}
  const test=e.target.closest("[data-test-api]");if(test){post("VOY_API_CONNECTOR_TEST",{index:Number(test.dataset.testApi)});toast("Connector test requested.");return}
});

document.addEventListener("click",e=>{
  const planSave=e.target.closest("[data-save-web-plan]");if(planSave){const page=currentCatalogPage("plan");if(!page){toast("Select a registered page.","bad");return}const statusValue=$("webPlanStatus")?.value||"DRAFT",existing=selectPlanRecord(page)||{};post("VOY_ADMIN_SAVE_CAMPAIGN",{campaign:{...existing,campaignId:recordId(existing)||`WEBPAGE-${page.key.toUpperCase()}`,scope:"WEBSITE",presentationKind:"PAGE_PLAN",pagePath:page.path,title:page.label,status:statusValue,notes:$("webPlanNotes")?.value||"",published:statusValue==="PUBLISHED"}});toast("Website page plan queued for save.");return}
  const copySave=e.target.closest("[data-save-web-content]");if(copySave){const page=currentCatalogPage("copy"),section=sectionById(page,state.editorialSelection.copySectionId),field=(section?.fields||[]).find(x=>x.id===state.editorialSelection.copyFieldId);if(!page||!field){toast("Select a registered page, section and field.","bad");return}const statusValue=$("webContentStatus")?.value||"DRAFT",value=$("webContentValue")?.value||"",existing=selectCopyRecord(page,field.id)||{};post("VOY_ADMIN_SAVE_ARTICLE",{article:{...existing,articleId:recordId(existing)||`WEBCOPY-${page.key}-${field.id}`.replace(/[^a-z0-9._:-]+/gi,"-").slice(0,170),scope:"WEBSITE",presentationKind:"CONTENT_BLOCK",pagePath:page.path,sectionId:section.id,contentId:field.id,title:field.label||field.id,value,body:value,status:statusValue,published:statusValue==="PUBLISHED"}});toast("Page copy queued for save.");return}
  const mediaSave=e.target.closest("[data-save-web-media]");if(mediaSave){
    const page=currentCatalogPage("media"),section=sectionById(page,state.editorialSelection.mediaSectionId),slot=(section?.mediaSlots||[]).find(x=>x.id===state.editorialSelection.mediaSlotId),assetUrl=$("webMediaUrl")?.value.trim(),statusValue=$("webMediaStatus")?.value||"DRAFT",alt=$("webMediaAlt")?.value.trim()||"";
    const promotion=page?.key==="home"&&slot?.id==="home-store-ad";
    const fields=promotion?{promotionType:$("storeAdMode")?.value||"PRODUCT",promotionHeadline:$("storeAdHeadline")?.value.trim()||"",promotionCopy:$("storeAdCopy")?.value.trim()||"",promotionCta:$("storeAdCta")?.value.trim()||"",promotionProductId:$("storeAdProduct")?.value.trim()||"",promotionStart:$("storeAdStart")?.value||"",promotionEnd:$("storeAdEnd")?.value||""}:{};
    if(page?.key==="home" && /^home-season-[123]$/.test(slot?.id)){
      const cfg=readHomeCampaign();
      if (cfg.start && cfg.end && cfg.end<cfg.start) return toast("Check campaign dates.","bad");
      if (cfg.market && !/^[A-Z]{2}$/.test(cfg.market)) return toast("Use a two-letter market code.","bad");
      if([cfg.destination,...cfg.featured].some(ref=>ref&&!/^[a-zA-Z0-9_.:-]{1,180}$/.test(ref)) || cfg.featured.length>30)
        return toast("Check inventory references. Enter up to 30 slugs or public IDs.","bad");
      if([cfg.mobile,assetUrl].some(url=>url&&!/^https:\/\/[^\s]+$/i.test(url))) return toast("Use public HTTPS images.","bad");
      Object.assign(fields,cfg);
    }
    const off=promotion&&fields.promotionType==="OFF";
    if(!page||!slot||(!off&&!isHttpUrl(assetUrl))){toast("Select a registered media slot and a public Asset Library image.","bad");return}
    if(statusValue==="PUBLISHED"&&!off&&!alt){toast("Alt text is required before publishing presentation media.","bad");return}
    if(promotion){
      if(!["PRODUCT","SEASON","OFFER","OFF"].includes(fields.promotionType)){toast("Select a valid campaign type.","bad");return}
      if(fields.promotionStart&&fields.promotionEnd&&fields.promotionStart>fields.promotionEnd){toast("The end date cannot precede the start date.","bad");return}
      if(fields.promotionProductId&&!/^[a-zA-Z0-9_.:-]{1,180}$/.test(fields.promotionProductId)){toast("Enter a valid Store product ID.","bad");return}
      if(statusValue==="PUBLISHED"&&!off&&!fields.promotionHeadline){toast("Enter a promotion headline before publishing.","bad");return}
    }
    const existing=selectMediaRecord(page,slot.id)||{};
    post("VOY_ADMIN_SAVE_BANNER",{banner:{...existing,bannerId:recordId(existing)||`WEBMEDIA-${page.key}-${slot.id}`.replace(/[^a-z0-9._:-]+/gi,"-").slice(0,170),scope:"WEBSITE",presentationKind:"MEDIA_SLOT",pagePath:page.path,sectionId:section.id,slotId:slot.id,title:slot.label||slot.id,assetUrl:assetUrl||"",imageUrl:assetUrl||"",alt,status:statusValue,published:statusValue==="PUBLISHED",ownership:"MEDIA_CONTROL",...fields}});
    toast("Presentation media queued for save.");return
  }
  const planPage=e.target.closest("[data-web-plan-page]");if(planPage){state.editorialSelection.planPageKey=planPage.dataset.webPlanPage;renderSitePlanner();return}
  const editCopy=e.target.closest("[data-edit-web-content]");if(editCopy){const r=websiteRecords("article","CONTENT_BLOCK").find(x=>String(recordId(x))===String(editCopy.dataset.editWebContent));if(r){const p=catalogPages().find(x=>x.path===r.pagePath);if(p){state.editorialSelection.copyPageKey=p.key;const sec=(p.sections||[]).find(x=>(x.fields||[]).some(f=>f.id===r.contentId));state.editorialSelection.copySectionId=sec?.id||"";state.editorialSelection.copyFieldId=r.contentId;setPanel("webcontent")}}return}
  const editMedia=e.target.closest("[data-edit-web-media]");if(editMedia){const r=websiteRecords("banner","MEDIA_SLOT").find(x=>String(recordId(x))===String(editMedia.dataset.editWebMedia));if(r){const p=catalogPages().find(x=>x.path===r.pagePath);if(p){state.editorialSelection.mediaPageKey=p.key;const sec=(p.sections||[]).find(x=>(x.mediaSlots||[]).some(f=>f.id===r.slotId));state.editorialSelection.mediaSectionId=sec?.id||"";state.editorialSelection.mediaSlotId=r.slotId;setPanel("webmedia")}}return}
  const delPlan=e.target.closest("[data-delete-web-plan]");if(delPlan&&confirm("Delete this page-plan record?")){post("VOY_ADMIN_DELETE_CAMPAIGN",{campaignId:delPlan.dataset.deleteWebPlan});toast("Page-plan deletion queued.");return}
  const delCopy=e.target.closest("[data-delete-web-content]");if(delCopy&&confirm("Delete this page-copy record?")){post("VOY_ADMIN_DELETE_ARTICLE",{articleId:delCopy.dataset.deleteWebContent});toast("Page-copy deletion queued.");return}
  const delMedia=e.target.closest("[data-delete-web-media]");if(delMedia&&confirm("Delete this presentation-media record?")){post("VOY_ADMIN_DELETE_BANNER",{bannerId:delMedia.dataset.deleteWebMedia});toast("Presentation-media deletion queued.");return}
  const release=e.target.closest("[data-release-status]");if(release){releasePageTo(release.dataset.releaseStatus);return}
  const open=e.target.closest("[data-open-public-page]");if(open){post("MEDIA_CONTROL_OPEN_PUBLIC_PAGE",{pageKey:open.dataset.openPublicPage});return}
  if(e.target.closest("[data-run-content-audit]")){renderContentAudit();toast("Editorial audit refreshed.","ok");return}
  if(e.target.closest("[data-export-editorial-snapshot]")){exportEditorialSnapshot();return}
});

document.addEventListener("change",e=>{
  if(e.target.id==="pageBlocks"){if(builderSavePending())return;try{const page=collectPage();updateBuilderWorking(page);renderBuilder()}catch(error){actionError(error.message||"Check template data.")}}
  if(e.target.closest("#panel-builder"))scheduleVoyPreview();
  if(e.target.id==="builderIssueSelect"){state.selectedIssueId=e.target.value;state.selectedPageId="";renderAll()}
  if(e.target.id==="pageTemplate"){
    if(builderSavePending())return;
    let page;try{page=collectPage()}catch(error){actionError(error.message);return}
    updateBuilderWorking(page);renderBuilder();
  }
  if(e.target.id==="webPlanPage"){state.editorialSelection.planPageKey=e.target.value;renderSitePlanner()}
  if(e.target.id==="webContentPage"){state.editorialSelection.copyPageKey=e.target.value;state.editorialSelection.copySectionId="";state.editorialSelection.copyFieldId="";renderWebContent()}
  if(e.target.id==="webContentSection"){state.editorialSelection.copySectionId=e.target.value;state.editorialSelection.copyFieldId="";renderWebContent()}
  if(e.target.id==="webContentField"){state.editorialSelection.copyFieldId=e.target.value;renderWebContent()}
  if(e.target.id==="webMediaPage"){state.editorialSelection.mediaPageKey=e.target.value;state.editorialSelection.mediaSectionId="";state.editorialSelection.mediaSlotId="";renderWebMedia()}
  if(e.target.id==="webMediaSection"){state.editorialSelection.mediaSectionId=e.target.value;state.editorialSelection.mediaSlotId="";renderWebMedia()}
  if(e.target.id==="webMediaSlotSelect"){state.editorialSelection.mediaSlotId=e.target.value;renderWebMedia()}
  if(e.target.id==="releasePage"){state.editorialSelection.releasePageKey=e.target.value;renderReleaseCenter()}
});
document.addEventListener("input",e=>{
  if(e.target.matches("[data-kit-draft]")){const draft=(state.distributionKit?.drafts||[]).find(x=>x.channel===e.target.dataset.kitDraft);if(draft)draft.copy=e.target.value}
  if(e.target.id==="pageBlocks")e.target.dataset.sourceEdited="true";
  if(e.target.matches("[data-block-field]")){const box=$("pageBlocks");if(box){box.dataset.sourceEdited="false";const blocks=collectVisualBlocks();if(blocks)box.value=JSON.stringify(blocks,null,2)}}
  if(e.target.closest("#panel-builder"))scheduleVoyPreview();
  if(e.target.id==="webContentValue"&&$("webContentCount"))$("webContentCount").textContent=String(e.target.value||"").length;
});
$("globalQuery").addEventListener("input",()=>renderAll());
let workspaceMenuTrigger=null;
function workspaceMenuToggles(){return [$("desktopMenuBtn"),$("mobileMenuBtn")].filter(Boolean)}
function mountRiaintraNavigation(){
  const shell=document.querySelector('#skandi-shell-root[data-skandi-key="mediaControl"]');
  if(!shell)return; // The standalone source keeps the controls beside the page title.
  const desktop=shell.querySelector('#riaintra-global-header-root .shell-left');
  const mobile=shell.querySelector('#skandi-mobile-nav-root');
  const globalMenu=mobile?.querySelector('[data-skandi-mobile-route="menu"]');
  const desktopToggle=$("desktopMenuBtn"),mobileToggle=$("mobileMenuBtn");
  if(desktop&&desktopToggle&&desktopToggle.parentElement!==desktop)desktop.appendChild(desktopToggle);
  if(mobile&&globalMenu&&mobileToggle&&mobileToggle.parentElement!==mobile)mobile.insertBefore(mobileToggle,globalMenu);
  if(globalMenu&&!globalMenu.hasAttribute('data-mc-drawer-aware')){
    globalMenu.setAttribute('data-mc-drawer-aware','');
    globalMenu.addEventListener('click',()=>{if(document.body.classList.contains('mobile-drawer-open'))closeMobileMenu()},true);
  }
}
function closeMobileMenu(restoreFocus=false){
  document.body.classList.remove("mobile-drawer-open");
  const sidebar=$("mcSidebar"),search=$("mcMenuSearch");
  sidebar?.setAttribute("aria-hidden","true");sidebar?.setAttribute("inert","");
  workspaceMenuToggles().forEach(toggle=>{toggle.setAttribute("aria-expanded","false");toggle.setAttribute("aria-label","Open Media Control menu")});
  if(search?.value){search.value="";renderNav()}
  if(restoreFocus)workspaceMenuTrigger?.focus();
}
function openWorkspaceMenu(trigger){
  const globalMenu=document.querySelector('#skandi-mobile-nav-root [data-skandi-mobile-route="menu"]');
  if(document.body.classList.contains("drawer-open"))globalMenu?.click();
  workspaceMenuTrigger=trigger;
  const sidebar=$("mcSidebar");
  document.body.classList.add("mobile-drawer-open");sidebar?.removeAttribute("inert");sidebar?.setAttribute("aria-hidden","false");
  workspaceMenuToggles().forEach(toggle=>{toggle.setAttribute("aria-expanded","true");toggle.setAttribute("aria-label","Close Media Control menu")});
  $("mcMenuSearch")?.focus();
  const focusSearch=()=>{if(document.body.classList.contains("mobile-drawer-open")&&!sidebar?.contains(document.activeElement))$("mcMenuSearch")?.focus()};
  window.requestAnimationFrame?.(focusSearch);window.setTimeout(focusSearch,220);
}
workspaceMenuToggles().forEach(toggle=>toggle.addEventListener("click",()=>{if(document.body.classList.contains("mobile-drawer-open"))closeMobileMenu(true);else openWorkspaceMenu(toggle)}));
mountRiaintraNavigation();
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",mountRiaintraNavigation,{once:true});
$("mcCloseMenu").addEventListener("click",()=>closeMobileMenu(true));
$("mcDrawerOverlay").addEventListener("click",()=>closeMobileMenu(true));
$("mcMenuSearch").addEventListener("input",renderNav);
document.addEventListener("SKANDI_MEDIA_SHOW_ASSETS",()=>setPanel("assets"));
function updateLibraryAssets(assets){
  if(!Array.isArray(assets))return;
  state.libraryAssets=assets;
  state.libraryLoaded=true;
  const count=$("panel-controlhome")?.querySelector('[data-mc-count="assets"]');
  if(count)count.textContent=String(assets.length);
  window.SKANDIWebsiteStudioMount?.({assets});
}
document.addEventListener("SKANDI_MEDIA_LIBRARY_UPDATED",event=>updateLibraryAssets(event.detail));
document.addEventListener("keydown",event=>{
  if(!document.body.classList.contains("mobile-drawer-open"))return;
  if(event.key==="Escape"){event.preventDefault();closeMobileMenu(true);return}
  if(event.key!=="Tab")return;
  const menu=$("mcSidebar"),focusable=[...menu.querySelectorAll('button:not([disabled]),input:not([disabled]),a[href]')].filter(el=>!el.closest('[hidden]'));
  if(!focusable.length)return;
  const first=focusable[0],last=focusable[focusable.length-1],active=document.activeElement;
  if(event.shiftKey&&(active===first||!menu.contains(active))){event.preventDefault();last.focus()}
  else if(!event.shiftKey&&(active===last||!menu.contains(active))){event.preventDefault();first.focus()}
});
window.addEventListener("message",e=>{
  const m=e.data||{};if(e.source!==window.parent||m.source!==PARENT)return;const p=m.payload||{};
  if(m.type==="FILE_CONTROL_ACCESS"){
    const enabled=window.SKANDIFileControl?.access(e.origin,p.enabled===true);
    const index=modules.findIndex(x=>x.id==="filecontrol");
    if(enabled&&index<0)modules.splice(3,0,{id:"filecontrol",title:"File Control",icon:"⇣",panels:["filecontrol"]});
    if(!enabled&&index>=0){
      modules.splice(index,1);
      if(state.activeModule==="filecontrol")setModule("overview");
    }
    renderNav();return;
  }
  if(m.type==="INTERNAL_CHROME_BOOTSTRAP"){
    const profile=p.profile||{};const name=profile.name||profile.fullName||[profile.firstName,profile.lastName].filter(Boolean).join(" ")||profile.email||"SKANDI Editor";
    if($("mmUserName"))$("mmUserName").textContent=name;if($("mmUserRole"))$("mmUserRole").textContent=profile.position||profile.jobTitle||profile.role||"Editorial access";if($("mmUserInitials"))$("mmUserInitials").textContent=name.split(/\s+/).slice(0,2).map(x=>x[0]).join("").toUpperCase()||"SK";return;
  }
  if(m.type==="MEDIA_CONTROL_EDITORIAL_CATALOG"){state.catalog=Array.isArray(p.pages)?p.pages:[];ensureCatalogSelections();if($("mmSyncState"))$("mmSyncState").textContent="Catalog";renderAll();return}
  if(m.type==="MEDIA_CONTROL_LIBRARY"){updateLibraryAssets(p.assets);return}
  if(m.type==="MEDIA_CONTROL_ERROR"){if(!p.requestId)actionError(p.message||"Media Control action failed.");return}
  if(m.type==="VOY_ADMIN_BOOTSTRAP_RESULT"){const old=state.issues.find(i=>(i.issueId||i._id)===publicationHistory.issueId),fresh=Array.isArray(p.issues)?p.issues.find(i=>(i.issueId||i._id)===publicationHistory.issueId):null;if(old&&Array.isArray(p.issues)&&(!fresh||old.publishStatus!==fresh.publishStatus||old.revision!==fresh.revision||old.publishedAt!==fresh.publishedAt))invalidateRevisionHistory("Issue publication changed. Reload history.");state={...state,...p,voyLoaded:true,voyIssuesLoaded:Array.isArray(p.issues),voyArticlesLoaded:Array.isArray(p.articles)};if(!publishJob&&Array.isArray(p.issues)&&Array.isArray(p.pages))publicationRefreshRequired="";status("Loaded VOY data.","ok");if($("mmSyncState"))$("mmSyncState").textContent="Live";renderAll();return}
  if(m.type==="NEWSROOM_ADMIN_BOOTSTRAP"||m.type==="NEWSROOM_ADMIN_DATA"){
    const d=p.data||p;
    if(Array.isArray(d.posts)||Array.isArray(d.newsroomPosts)){state.newsroomLoaded=true;state.newsChannelsReady=d.publicationChannels===true;}
    state.newsroomPosts=d.posts||d.newsroomPosts||state.newsroomPosts;
    state.newsroomCategories=d.categories||d.newsroomCategories||state.newsroomCategories;
    state.newsroomMedia=d.mediaAssets||d.media||d.assets||state.newsroomMedia;
    state.pressContacts=d.pressContacts||d.contacts||state.pressContacts;
    if($("mmSyncState"))$("mmSyncState").textContent="Live";renderAll();return;
  }
  if(m.type==="VOY_RECOVER_REVISION_RESULT"){
    const job=recoveryJob;if(job?.status!=="pending"||p.requestId!==job.requestId)return;
    if(p.ok!==true||p.issueId!==job.targetIssueId||p.sourceIssueId!==job.sourceIssueId||p.sourceRevision!==job.sourceRevision||p.pageCount!==job.pageCount||p.publishStatus!=="DRAFT"){
      recoveryJob={...job,status:"error",message:"Recovery response could not be verified. Retry using the same ID."};
    }else{
      recoveryJob={...job,status:"ready",message:"Draft created with "+p.pageCount+" pages. Review and approve each page independently."};
      requestLiveRefresh("backend-saved");
    }
    if(state.activePanel==="publicationhistory")renderPublicationHistory();return
  }
  if(m.type==="VOY_REVISION_HISTORY_RESULT"){
    const history=publicationHistory;
    if(history.status!=="loading"||p.requestId!==history.requestId||p.issueId!==history.issueId)return;
    const listResult=history.requestedRevision===null;
    const valid=listResult?Array.isArray(p.revisions)&&p.revisions.every(row=>Number.isSafeInteger(row.revision)&&row.revision>0&&typeof row.isCurrent==="boolean"):p.revision===history.requestedRevision&&p.issue?.issueId===history.issueId&&p.issue?.revision===p.revision&&Array.isArray(p.pages)&&p.pages.every(page=>page.issueId===history.issueId&&page.snapshotRevision===p.revision);
    if(p.ok!==true||!valid){publicationHistory={...history,status:"error",snapshot:null,message:"Revision evidence could not be verified."}}
    else publicationHistory={...history,status:"ready",list:listResult?p:history.list,snapshot:listResult?null:p,pageNo:1,message:listResult?"Revision metadata loaded.":"Selected revision validated."};
    if(state.activePanel==="publicationhistory")renderPublicationHistory();return
  }
  if(m.type==="VOY_ADVERTISING_REPORT_RESULT"){
    const report=state.adReport;
    if(report.status!=="loading"||p.requestId!==report.requestId||p.issueId!==report.issueId)return;
    if(p.ok!==true||!Array.isArray(p.placements)){
      state.adReport={...report,status:"error",result:null,message:"Placement report could not be verified."};
    }else state.adReport={...report,status:"ready",result:p,message:"Current snapshot check complete."};
    if(state.campaignView==="report")renderCampaign();return;
  }
  if(m.type==="VOY_ADMIN_SAVED"){
    const pending=p.requestId?pendingActions.get(p.requestId):null;
    if(pending?.type==="VOY_ADMIN_SAVE_PAGE"&&pending.panel==="builder"){
      if(p.ok!==true||p.page?.pageId!==pending.pageId||p.page?.issueId!==pending.issueId){
        pendingActions.delete(p.requestId);const button=$("panel-builder")?.querySelector('[data-action="save-page"]');if(button)button.disabled=false;
        builderSaveNotice="Save not confirmed. Review and retry.";if($("builderSaveNotice"))$("builderSaveNotice").textContent=builderSaveNotice;
        actionError(builderSaveNotice,pending.key);return
      }
      if(builderDraft?.pageId===pending.pageId)builderDraft=null;
      builderWorking=null;upsert("pages","pageId",p.page);state.selectedPageId=p.page.pageId;settleSave("VOY_",p);
      builderSaveNotice=dirtyPanels.has("builder")?"Page saved. More unsaved edits remain.":"Page saved.";
      if(!dirtyPanels.has("builder"))renderBuilder();else {const button=$("panel-builder")?.querySelector('[data-action="save-page"]');if(button)button.disabled=false;if($("builderSaveNotice"))$("builderSaveNotice").textContent=builderSaveNotice}
      requestLiveRefresh("backend-saved");return
    }
    if(pending?.type==="VOY_ADMIN_SAVE_CAMPAIGN"&&pending.panel==="campaign"){
      if(p.ok!==true||!p.entity||p.entity.entityType!=="campaign"||recordId(p.entity)!==pending.campaignId){pendingActions.delete(p.requestId);const button=findAction(pending.key);if(button)button.disabled=false;actionError("Save was not confirmed. Refresh the records before retrying.",pending.key);return}
      const saved=p.entity;upsert("campaigns","campaignId",saved);
      if(isAdCampaign(saved)){state.adReport={issueId:state.adReport.issueId,requestId:"",status:"idle",result:null,message:"Campaign changed. Check placements again."}}
      if(isAdCampaign(saved)&&state.editingAdCampaignId===recordId(saved)&&$("adExpectedUpdatedAt"))$("adExpectedUpdatedAt").value=saved.updatedAt||"";
      const button=findAction(pending.key);if(button)button.disabled=false;
      settleSave("VOY_",p);
      state.campaignSaveNotice=isAdCampaign(saved)?"Planning record saved. No publication or commercial approval.":"Campaign saved.";
      if(!dirtyPanels.has("campaign"))renderCampaign();
      else if(state.activePanel==="campaign"&&$("adSaveStatus"))$("adSaveStatus").textContent=state.campaignSaveNotice;
      requestLiveRefresh("backend-saved");return;
    }
    settleSave("VOY_",p);status("");requestLiveRefresh("backend-saved");return
  }
  if(m.type==="VOY_ADMIN_PUBLISHED"){
    const job=publishJob,result=p.result||p;
    if(!job||p.requestId!==job.requestId)return;
    publishJob=null;publicationRefreshRequired=job.issueId;
    if(result.ok!==true||result.issueId!==job.issueId||!Number.isSafeInteger(result.revision)||!Number.isFinite(Date.parse(result.publishedAt||""))){
      renderAll();actionError("Publication was not confirmed. Refresh before retrying.");requestLiveRefresh("backend-saved");return
    }
    invalidateRevisionHistory("Publication changed. Reload history.");
    const issue=state.issues.find(i=>(i.issueId||i._id)===job.issueId);
    if(issue){issue.publishStatus="PUBLISHED";issue.publicUrl=result.publicUrl||issue.publicUrl;issue.publishedAt=result.publishedAt;issue.revision=result.revision}
    toast("Publication snapshot revision "+result.revision+" recorded. Live reader delivery has not been checked.","ok");
    if($("mmSyncState"))$("mmSyncState").textContent="Published snapshot";requestLiveRefresh("backend-saved");renderAll();return
  }
  if(m.type==="VOY_ADMIN_ARCHIVED"){invalidateRevisionHistory("Issue archived. Reload history.");const issue=state.issues.find(i=>String(i.issueId||i._id)===String(p.issueId||p.issue_id||currentIssueId()));if(issue)issue.publishStatus="ARCHIVED";status("Issue archived and removed from the public reader.","ok");renderAll();return}
  if(m.type==="NEWSROOM_ADMIN_SAVED"){
    const pending=p.requestId?pendingActions.get(p.requestId):null;
    if(pending&&p.post&&["NEWSROOM_SAVE_POST","NEWSROOM_PUBLISH_POST"].includes(pending.type)&&pending.panel==="pressreleases"&&state.activePanel==="pressreleases"){
      // Select the authoritative new record; never invent a DB identifier.
      if(!state.editingPostId||state.editingPostId===newsroomPostId(p.post)){state.editingPostId=newsroomPostId(p.post);upsert("newsroomPosts","postId",p.post);}
    }
    settleSave("NEWSROOM_",p);status("");post("NEWSROOM_ADMIN_REFRESH",{});return
  }
  if(m.type==="VOY_ADMIN_ERROR"&&p.action==="VOY_RECOVER_REVISION_REQUEST"){
    const job=recoveryJob;if(job?.status!=="pending"||p.requestId!==job.requestId)return;
    recoveryJob={...job,status:"error",message:p.message||"Recovery not confirmed. Retry using the same ID."};
    if(state.activePanel==="publicationhistory")renderPublicationHistory();return
  }
  if(m.type==="VOY_ADMIN_ERROR"&&p.action==="VOY_ADMIN_PUBLISH_ISSUE"){
    if(!publishJob||p.requestId!==publishJob.requestId)return;
    publicationRefreshRequired=publishJob.issueId;publishJob=null;renderAll();
    actionError(p.message||"Publication failed. Refresh before retrying.");requestLiveRefresh("backend-saved");return
  }
  if(m.type==="VOY_ADMIN_ERROR"&&p.action==="VOY_REVISION_HISTORY_REQUEST"){
    const history=publicationHistory;
    if(history.status!=="loading"||p.requestId!==history.requestId)return;
    publicationHistory={...history,status:"error",snapshot:null,message:p.message||"Publication history unavailable. Try again."};
    if(state.activePanel==="publicationhistory")renderPublicationHistory();return
  }
  if(m.type==="VOY_ADMIN_ERROR"&&p.action==="VOY_ADVERTISING_REPORT_REQUEST"){
    const report=state.adReport;
    if(report.status!=="loading"||p.requestId!==report.requestId)return;
    state.adReport={...report,status:"error",result:null,message:p.message||"Placement report unavailable. Try again."};
    if(state.campaignView==="report")renderCampaign();return;
  }
  if(m.type==="VOY_ADMIN_ERROR"){const match=p.requestId?[p.requestId,pendingActions.get(p.requestId)]:[...pendingActions.entries()].find(([,item])=>item.type===p.action)||[];const pending=match[1];if(match[0])pendingActions.delete(match[0]);if(pending?.type==="VOY_ADMIN_SAVE_PAGE"&&pending.panel==="builder"){const button=$("panel-builder")?.querySelector('[data-action="save-page"]');if(button)button.disabled=false;builderSaveNotice="Page save failed. Your edits are retained.";if($("builderSaveNotice"))$("builderSaveNotice").textContent=builderSaveNotice}if(pending?.type==="VOY_ADMIN_SAVE_CAMPAIGN"&&pending.panel==="campaign"){const button=findAction(pending.key);if(button)button.disabled=false}actionError(m.message||p.message||"The action could not be completed.",pending?.key);return}
  if(m.type==="NEWSROOM_ADMIN_ERROR"){const match=p.requestId?[p.requestId,pendingActions.get(p.requestId)]:[...pendingActions.entries()].find(([,item])=>item.type===p.action)||[];const pending=match[1];if(match[0])pendingActions.delete(match[0]);actionError(m.message||p.message||"The newsroom action could not be completed.",pending?.key);return}
  if(m.type==="VOY_ASSET_SEARCH_RESULT"){state.assetResults=p.results||p.assets||[];status(`${state.assetResults.length} asset results loaded.`,"ok");setPanel("assets");return}
  if(m.type==="VOY_DESTINATION_RESEARCH_RESULT"){state.destinationResearch=p.result||p;status("Destination research loaded.","ok");setPanel("research");return}
  if(m.type==="VOY_COPY_ASSIST_RESULT"){
    const text=p.text||p.copy||"";
    if(currentPage()&&text&&!builderSavePending()){let page;try{page=collectPage()}catch(error){actionError(error.message);return}page.body=text;updateBuilderWorking(page);setPanel("builder");renderBuilder()}
    return
  }
  if(m.type==="VOY_SEO_ANALYZE_RESULT"){state.seoResult=p.result||p;toast("SEO analysis received.","ok");renderDashboard();return}
  if(m.type==="VOY_PR_BRIEF_RESULT"){const c=p.campaign||p.result;if(c){state.campaigns.unshift({...c,campaignId:c.campaignId||uid("CAMPAIGN")});setPanel("campaign")}return}
  if(m.type==="VOY_QUALITY_LAB_RESULT"){state.qualityResult=p.result||p;status("Quality lab result received.","ok");setPanel("quality");return}
  if(m.type==="VOY_BRAND_GUARD_RESULT"){state.brandGuardResult=p.result||p;status("Brand guard result received.","ok");setPanel("brandkit");return}
  if(m.type==="VOY_PRINT_QA_RESULT"){if(state.activePanel==="printqa")renderPrintQa();return}
  if(m.type==="VOY_DISTRIBUTION_KIT_RESULT"){state.distributionKit=p.result||p;status("Distribution kit received.","ok");setPanel("distribution");return}
  if(m.type==="VOY_TRANSLATION_PACKAGE_RESULT")return; // Legacy echo is not a translation or export.
  if(m.type==="VOY_MEDIA_ENHANCE_RESULT"){state.assets=p.assets||state.assets;status("Media enhancement result received.","ok");setPanel("assets");return}
});
init();
})();
