import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createRequire} from 'node:module';

const {JSDOM,VirtualConsole}=createRequire(new URL('../scripts/package.json',import.meta.url))('jsdom');
const read=path=>fs.readFile(new URL('../'+path,import.meta.url),'utf8');
const home='skandi-embeds/home/skandi-home';
const city={id:'lisbon',slug:'lisbon',entityType:'CITY',iata:'LIS',name:'Lisbon',country:'PT',
  href:'/destinations?city=lisbon',interests:['Beach'],season:'November – April',priceLookup:{latitude:38.7,longitude:-9.1},
  image:'https://example.test/lisbon.jpg',gallery:['http://invalid.test/x','https://example.test/city.jpg']};
const hotel={id:'hotel',entityType:'HOTEL',name:'Sample Resort',cityId:'lisbon',href:'/destinations?hotel=sample',image:'https://example.test/hotel.jpg'};
const fixtures=()=>({airports:[{name:'Arlanda',iata:'ARN',city:'Stockholm',country:'SE'}],
  searchDestinations:[city],destinations:[city],hotels:[hotel],offers:[]});

async function planner(t,content=fixtures()){
  const html=await read(home+'.html'),code=await read(home+'.js');
  const virtualConsole=new VirtualConsole(),errors=[];
  virtualConsole.on('jsdomError',err=>errors.push(err.message));
  const dom=new JSDOM('<div id="skandi-app-root"><div id="skandi-home-content">'+html+'</div></div>',{
    runScripts:'outside-only',url:'https://example.test',virtualConsole});
  const w=dom.window,posted=[];
  t.after(()=>{w.close();assert.deepEqual(errors,[]);});
  w.matchMedia=()=>({matches:false,addEventListener(){},removeEventListener(){}});
  w.requestAnimationFrame=()=>0;
  w.HTMLElement.prototype.scrollIntoView=function(){};
  w.postMessage=msg=>posted.push(msg);
  w.eval(code);
  const get=id=>w.document.getElementById(id);
  const receive=(type,payload,requestId)=>w.dispatchEvent(new w.MessageEvent('message',{
    source:w,data:{source:'SKANDI_WIX_PARENT',type,payload,requestId}}));
  const bootstrap=posted.find(m=>m.type==='HOME_READY').requestId;
  if(content)receive('HOME_BOOTSTRAP_RESULT',{content},bootstrap);
  return {w,get,posted,receive,bootstrap};
}

test('Alexandra prepares an editable draft, keeps the month open and sends only a confirmed search',async t=>{
  const {get,w,posted}=await planner(t);
  get('plan-toggle').click();
  get('plan-request').value='A week in Lisbon from ARN in March, nonstop for 3 adults under 8,000 USD';
  get('plan-form').requestSubmit();
  assert.match(get('plan-ideas').textContent,/Lisbon/);
  assert.match(get('plan-ideas').textContent,/Sample Resort/);
  get('plan-ideas').querySelector('button').click();
  assert.equal(get('datePickerOverlay').hidden,false);
  assert.equal(get('home-month').value.slice(-2),'03');
  assert.equal(get('home-length').value,'7');
  assert.equal(get('hol-from-iata').value,'ARN');
  assert.equal(get('hol-destination-iata').value,'LIS');
  assert.equal(get('package-direct').checked,true);
  assert.equal(get('home-budget-amount').value,'8000');
  assert.equal(posted.some(m=>m.type==='HOME_SEARCH'),false);
  const button=get('calendarGrid').querySelector('button[data-date]:not(:disabled)');
  button.click();get('applyDates').click();
  get('package-cabin').value='BUSINESS';
  get('home-edit-search').click();
  assert.match(get('home-edit-search').textContent,/Lisbon/i);
  get('home-edit-search').click();
  const submit=w.document.querySelector('[data-search="holidays"]');
  submit.click();submit.click();
  const searches=posted.filter(m=>m.type==='HOME_SEARCH');
  assert.equal(searches.length,1);
  const search=searches[0].payload.search;
  assert.equal(search.nights,7);
  assert.equal(search.adults,3);
  assert.equal(search.maxTripTotal,8000);
  assert.equal(search.nonStop,true);
  assert.equal(search.cabinClass,'business');
  assert.equal(JSON.stringify(posted).includes('A week in Lisbon'),false);
});

test('Planner recovers from late data, rejects a mismatched currency and does not guess an origin',async t=>{
  const {get,receive,bootstrap,posted}=await planner(t,null);
  get('plan-toggle').click();
  get('plan-request').value='beach from Stockholm under 1500 EUR';
  get('plan-form').requestSubmit();
  assert.equal(get('plan-ideas').children.length,0);
  const content=fixtures();
  content.airports.push({name:'Bromma',iata:'BMA',city:'Stockholm'});
  receive('HOME_BOOTSTRAP_RESULT',{content},bootstrap);
  assert.equal(get('home-loading').hidden,true);
  get('plan-ideas').querySelector('button').click();
  assert.equal(get('hol-from-iata').value,'');
  assert.equal(get('home-budget-amount').value,'');
  assert.ok(!posted.some(m=>m.type==='HOME_SEARCH'));
});

test('Published campaigns respect the selected market, UTC window, section visibility and fallback',async t=>{
  const {receive,get,w}=await planner(t);
  const campaign=(n,code,extra={})=>({slotId:'home-season-'+n,assetUrl:'https://example.test/'+n,
    campaign:{market:code,copy:{EN:{title:'Hero '+n}},...extra}});
  receive('SKANDI_PRESENTATION_DATA',{path:'/',mediaSlots:[
    campaign(1,'',{end:'2001-01-01'}),campaign(2,'SE',{hidden:['home-voy'],order:['home-hotels'],destination:'lisbon',focusX:12}),
    campaign(3,'',{start:new Date().toISOString().slice(0,10)})]});
  assert.equal(get('hero-title').textContent,'Hero 3');
  get('scene-market').value='SE';
  get('scene-market').dispatchEvent(new w.Event('change'));
  assert.equal(get('hero-title').textContent,'Hero 2');
  assert.equal(get('hero-wrap').style.getPropertyValue('--scene-focus'),'12% 50%');
  assert.equal(get('scene-place').hidden,false);
  assert.equal(get('home-editorial').firstElementChild.id,'home-hotels');
  assert.ok(get('home-voy').classList.contains('campaign-hidden'));
  receive('SKANDI_PRESENTATION_DATA',{path:'/',mediaSlots:[]});
  assert.equal(get('hero-title').textContent,'Where will you go next?');
  assert.equal(get('scene-place').hidden,true);
  assert.equal(get('home-voy').classList.contains('campaign-hidden'),false);
});

test('Filters handle winter seasons and include only unexpired stay totals in the selected currency',async t=>{
  const quote={livePriceFound:true,livePriceType:'DUFFEL_DESTINATION_STAY',currency:'USD',fromPrice:750,
    priceExpiresAt:new Date(Date.now()+30000).toISOString(),pricePeriod:{checkInDate:'2099-06-01',checkOutDate:'2099-06-05',adults:2}};
  const content=fixtures();
  content.destinations=[{...city,...quote}];
  content.hotels=[{...hotel,...quote,livePriceType:'DUFFEL_FLIGHT_BASELINE'}];
  const {get,w,receive,bootstrap}=await planner(t,content);
  const count=()=>get('mixed-feed').querySelectorAll('article').length;
  const set=(el,value,ev)=>{el.value=value;el.dispatchEvent(new w.Event(ev));};
  get('mixed-feed').querySelector('.photo-next').click();
  assert.equal(get('mixed-feed').querySelector('img').src,'https://example.test/city.jpg');
  set(get('discovery-month'),'7','change');assert.equal(count(),0);
  set(get('discovery-month'),'1','change');assert.equal(count(),1);
  set(get('discovery-budget'),'600','input');assert.equal(count(),0);
  set(get('discovery-budget'),'750','input');assert.equal(count(),1);
  assert.equal(get('home-hotels-grid').querySelectorAll('article').length,0);
  content.destinations[0].currency='EUR';
  receive('HOME_BOOTSTRAP_RESULT',{content},bootstrap);assert.equal(count(),0);
  content.destinations[0].currency='USD';
  content.destinations[0].priceExpiresAt='2001-01-01';
  receive('HOME_BOOTSTRAP_RESULT',{content},bootstrap);assert.equal(count(),0);
});

test('Trip and Club data are member-only and late trip updates preserve a confirmed favorite',async t=>{
  const {get,receive,posted}=await planner(t);
  receive('SKANDI_MASTER_CONFIG',{customerSession:{loggedIn:true,loyaltyAvailable:true,points:23,pointsName:'points'}});
  assert.ok(get('home-rewards').hidden);
  assert.equal(get('mixed-feed').querySelector('[data-save-card]'),null);
  receive('HOME_PLANNING_STATE',{member:true});
  assert.equal(get('mixed-feed').querySelector('[data-save-card]'),null);
  assert.ok(get('discovery-saved').hidden);
  receive('HOME_PLANNING_STATE',{member:true,favorites:[]});
  const save=()=>get('mixed-feed').querySelector('[data-save-card]');
  save().click();save().click();
  const requests=posted.filter(m=>m.type==='HOME_FAVORITE');
  assert.equal(requests.length,1);
  const result={id:'lisbon',ok:true,saved:true};
  receive('HOME_FAVORITE_RESULT',result,'stale');
  assert.equal(save().getAttribute('aria-pressed'),'false');
  receive('HOME_FAVORITE_RESULT',result,requests[0].requestId);
  const trip={destination:'Lisbon',departureDate:'2099-01-01'};
  receive('HOME_PLANNING_STATE',{member:true,partial:true,trip});
  assert.equal(save().getAttribute('aria-pressed'),'true');
  assert.match(get('journey-date').textContent,/Lisbon/);
  assert.match(get('home-rewards').textContent,/23 points/);
  receive('HOME_PLANNING_STATE',{member:false});
  receive('HOME_PLANNING_STATE',{partial:true,member:true,trip});
  assert.equal(get('journey-date').textContent,'');
  assert.equal(get('home-rewards').textContent,'');
  assert.ok(get('discovery-saved').hidden);
});

test('Destination autocomplete can open a named hotel without booking it or changing airport choices',async t=>{
  const {get,w,posted}=await planner(t);
  for(const id of ['hol-from-search','hol-destination-search']){
    const input=get(id);input.value='Sample Resort';input.dispatchEvent(new w.Event('input'));
  }
  assert.equal(get('hol-from-suggestions').querySelectorAll('[role=option]').length,0);
  get('hol-destination-suggestions').querySelector('button').click();
  assert.equal(posted.find(m=>m.type==='HOME_NAVIGATE').payload.path,hotel.href);
  assert.equal(get('hol-destination').value,'');
});

test('Media Control previews both assets and changes display order without publishing',async t=>{
  const prefix='riaintra-embeds/media-control/skandi-media-control';
  const editor=await read(prefix+'.js'),picker=await read(prefix+'.part-03.js');
  const dom=new JSDOM('<input id="webMediaUrl"><main></main>',{runScripts:'outside-only',url:'https://example.test'});
  const w=dom.window;t.after(()=>w.close());
  w.$=id=>w.document.getElementById(id);
  w.esc=value=>String(value).replaceAll('"','&quot;');
  w.usable=asset=>asset.url.startsWith('https:');w.closePicker=()=>{};
  w.eval(editor.slice(editor.indexOf('const homeSections'),editor.indexOf('function storeAdFields')));
  w.eval(picker.slice(picker.indexOf('function targetInput'),picker.indexOf('async function uploadFile')));
  const container=w.document.querySelector('main');
  assert.equal(w.homeCampaignFields({}, {id:'home-hero'}),'');
  container.innerHTML=w.homeCampaignFields({copy:{EN:{title:'Test title'}}},{id:'home-season-1'});
  w.bindCampaignPreview(container);
  for(const [target,url] of [['website:media','https://example.test/big'],['website:mobile','https://example.test/small']]){
    w.applyAsset({url},w.targetInput(target));
  }
  const box=w.$('campaignPreview'),preview=box.querySelector('img');
  assert.equal(preview.src,'https://example.test/big');
  assert.equal(box.querySelector('strong').textContent,'Test title');
  w.$('campaignPhone').click();w.$('campaignDark').click();
  assert.ok(box.classList.contains('is-dark'));
  assert.equal(preview.src,'https://example.test/small');
  w.$('campaignClearMobile').click();
  assert.equal(preview.src,'https://example.test/big');
  w.$('campaignSections').querySelector('[data-shift="1"]').click();
  w.$('campaignSections').querySelector('input').click();
  assert.equal(w.readHomeCampaign().order[0],'mixed-section');
  assert.equal(w.readHomeCampaign().hidden[0],'mixed-section');
  assert.doesNotMatch(w.$('campaignPreviewOrder').textContent,/Destination map/);
});

test('Home shortcuts and filters follow campaign visibility, available records and the current tier',async t=>{
  const content=fixtures();
  content.hotels.push({...hotel,id:'another',name:'Second',collectionTier:'SELECT',image:'https://example.test/2.jpg'});
  const {get,w,receive}=await planner(t,content);
  const shortcut=id=>w.document.querySelector('[data-jump="'+id+'"]');
  assert.ok(shortcut('home-offers').hidden);
  assert.ok(!shortcut('mixed-section').hidden);
  assert.ok(shortcut('home-experiences').hidden);
  let jumped=false;
  get('home-hotels').scrollIntoView=()=>{jumped=true;};
  shortcut('home-hotels').click();
  assert.ok(jumped);
  assert.equal(w.document.activeElement,get('home-hotels-title'));
  receive('SKANDI_PRESENTATION_DATA',{path:'/',mediaSlots:[
    {slotId:'home-season-1',assetUrl:'https://example.test/cover.jpg',campaign:{hidden:['mixed-section']}}]});
  assert.ok(shortcut('mixed-section').hidden);
  assert.equal(get('home-browse-tools').parentElement,get('home-hotels'));
  assert.ok(get('home-interest-filters').hidden);
  assert.ok(get('discovery-month').hidden);
  get('home-filter-toggle').click();
  assert.ok(!get('home-stay-filters').hidden);
  receive('SKANDI_PRESENTATION_DATA',{path:'/',mediaSlots:[],contentBlocks:[{contentId:'home-discovery-title',value:'Our islands'}]});
  assert.equal(get('home-browse-tools').parentElement,get('mixed-section'));
  assert.equal(get('discovery-title').textContent,'Our islands');
});

test('A seasonal idea crosses place types and opens the matching calendar without submitting',async t=>{
  const content=fixtures();
  const island={...city,id:'island',slug:'island',name:'Island',entityType:'AREA',iata:'KBV',season:'Dec–Feb',
    href:'/destinations?area=island',interests:['Beach'],image:'https://example.test/island.jpg'};
  const capital={...city,interests:['City break'],season:'June–August and late November through December'};
  content.destinations=[capital,island];
  content.searchDestinations=[capital,island];
  const {get,w,posted}=await planner(t,content);
  const setMonth=n=>{get('discovery-month').value=String(n);get('discovery-month').dispatchEvent(new w.Event('change'));};
  const grid=get('mixed-feed');
  setMonth(11);
  assert.equal(grid.dataset.category,'CITY');
  assert.equal(grid.querySelector('h3').textContent,city.name);
  setMonth(9);
  assert.equal(grid.querySelectorAll('article').length,0);
  get('home-reset').click();
  get('home-interest-filters').querySelector('[data-home-filter="beach"]').click();
  assert.equal(grid.dataset.category,'AREA');
  setMonth(1);
  get('hol-from-iata').value='ARN';
  grid.querySelector('.home-pick-dates').click();
  assert.equal(get('hol-from-iata').value,'ARN');
  assert.equal(get('hol-destination').value,'island');
  assert.equal(get('hol-destination-iata').value,'KBV');
  assert.equal(get('hol-destination-type').value,'AREA');
  assert.equal(get('home-month').value.slice(-2),'01');
  assert.equal(get('datePickerOverlay').hidden,false);
  assert.equal(get('hol-departure-date').value,'');
  assert.ok(!posted.some(m=>m.type==='HOME_SEARCH'||m.type==='HOME_NAVIGATE'));
});

test('Calendar shortcuts require a matching catalog identity and use Hotels when no airport is configured',async t=>{
  const content=fixtures();
  content.searchDestinations=[{...city,id:'not-the-same'}];
  const {get,receive,bootstrap,posted}=await planner(t,content);
  assert.equal(get('mixed-feed').querySelector('.home-pick-dates'),null);
  content.searchDestinations=[{...city,iata:''}];
  receive('HOME_BOOTSTRAP_RESULT',{content},bootstrap);
  get('mixed-feed').querySelector('.home-pick-dates').click();
  assert.equal(get('hotel-destination').value,'lisbon');
  assert.equal(get('hol-destination').value,'');
  assert.equal(get('hotelDateRangeButton').getAttribute('aria-expanded'),'true');
  assert.ok(!posted.some(m=>m.type==='HOME_SEARCH'));
});

test('Hotel comparison survives filters and refreshes, and compares only identical current stay terms',async t=>{
  const content=fixtures();
  const room={...hotel,starRating:4,location:'Lisbon',livePriceFound:true,livePriceType:'DUFFEL_EXACT_HOTEL',
    fromPrice:600,currency:'USD',priceExpiresAt:new Date(Date.now()+60000).toISOString(),
    pricePeriod:{checkInDate:'2099-04-01',checkOutDate:'2099-04-05',rooms:1,adults:2}};
  content.hotels=['SELECT','SIGNATURE','EXCELSIOR',''].map((tier,i)=>({...room,
    id:'stay'+i,name:'Hotel '+i,collectionTier:tier,image:'https://example.test/'+i+'.jpg',
    description:'<span>Quiet courtyard</span>',fromPrice:600+i*50,href:'/hotel/'+i}));
  const {get,receive,bootstrap,posted}=await planner(t,content);
  const grid=get('home-hotels-grid'),pair=get('home-comparison');
  assert.equal(grid.querySelectorAll('article').length,3);
  get('home-hotels-grid-more').click();
  assert.equal(grid.querySelectorAll('article').length,4);
  grid.querySelector('[data-compare-hotel="stay0"]').click();
  get('home-hotel-filters').querySelector('[data-home-filter="SIGNATURE"]').click();
  grid.querySelector('[data-compare-hotel="stay1"]').click();
  assert.equal(pair.querySelectorAll('.home-price').length,2);
  assert.match(pair.textContent,/SKANDI Select/);
  assert.match(pair.textContent,/SKANDI Signature/);
  assert.equal(pair.querySelector('p span')?.textContent==='Quiet courtyard',false);
  for(const override of [{pricePeriod:{...room.pricePeriod,rooms:2}},{livePriceType:'DUFFEL_FLIGHT_BASELINE'},
    {currency:'EUR'},{priceExpiresAt:'2000-01-01'}]){
    content.hotels[1]={...content.hotels[1],...room,...override,id:'stay1',name:'Hotel 1',href:'/hotel/1'};
    receive('HOME_BOOTSTRAP_RESULT',{content},bootstrap);
    assert.equal(pair.querySelectorAll('.home-price').length,0);
  }
  pair.querySelector('[data-view-hotel]').click();
  assert.equal(posted.at(-1).payload.path,'/hotel/0');
  content.hotels.shift();
  receive('HOME_BOOTSTRAP_RESULT',{content},bootstrap);
  assert.equal(pair.querySelectorAll('[data-view-hotel]').length,1);
  pair.querySelector('[data-clear-pair]').click();
  assert.ok(pair.hidden);
});

test('Only current dated charter prices qualify for upcoming departures and expired offers disappear',async t=>{
  const content=fixtures();
  const plus=n=>{const d=new Date();d.setDate(d.getDate()+n);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');};
  const trip={id:'soon',entityType:'PACKAGE',name:'Within 30 days',href:'/package/1',homePriceProductType:'charter_package',
    livePriceFound:true,livePriceType:'DUFFEL_FLIGHT_BASELINE',currency:'USD',fromPrice:1200,
    priceExpiresAt:new Date(Date.now()+60000).toISOString(),pricePeriod:{departureDate:plus(29),returnDate:plus(36),adults:2}};
  content.offers=[trip,{...trip,id:'flight',name:'Flight',homePriceProductType:'flight_only'},
    {...trip,id:'later',name:'Later',pricePeriod:{...trip.pricePeriod,departureDate:plus(31)}},
    {...trip,id:'expired',name:'Expired',bookingDeadline:'2001-01-01'}];
  const {get,receive,bootstrap}=await planner(t,content);
  const grid=get('home-offers-grid');
  assert.equal(grid.querySelectorAll('article').length,3);
  assert.equal(grid.querySelectorAll('.home-price').length,2);
  get('home-departures').querySelector('[data-home-filter="soon"]').click();
  assert.deepEqual([...grid.querySelectorAll('h3')].map(h=>h.textContent),['Within 30 days']);
  content.offers=[{...trip,pricePeriod:{...trip.pricePeriod,departureDate:plus(-1),checkInDate:plus(2)}},
    {...trip,id:'invalid',name:'Invalid return',pricePeriod:{...trip.pricePeriod,returnDate:'2099-02-31'}}];
  receive('HOME_BOOTSTRAP_RESULT',{content},bootstrap);
  assert.ok(get('home-departures').hidden);
  assert.equal(grid.querySelectorAll('.home-price').length,0);
  content.offers=[{...trip,bookingDeadline:'2000-01-01T00:00:01Z'}];
  receive('HOME_BOOTSTRAP_RESULT',{content},bootstrap);
  assert.ok(get('home-offers').hidden);
});

test('The optional map follows the current places and returns from a hotel to the previous view',async t=>{
  const content=fixtures();
  content.hotels[0]={...hotel,priceLookup:{latitude:38.5,longitude:-9.2}};
  const {get,w,receive,bootstrap}=await planner(t,content);
  let features=[],instances=0;
  w.createNetworkOverview=()=>{
    instances++;
    return {setFeatures(rows){features=rows.map(row=>row.item.id);},fit(){},highlight(){},zoom(){}};
  };
  receive('HOME_BOOTSTRAP_RESULT',{content},bootstrap);
  assert.equal(instances,0);
  get('home-map-toggle').click();
  assert.deepEqual([...features],[city.id]);
  assert.equal(get('home-atlas').hidden,false);
  get('home-hotels-grid').querySelector('.card-locate').click();
  assert.equal(get('home-atlas').parentElement,get('home-hotels'));
  assert.deepEqual([...features],[hotel.id]);
  get('map-detail').lastElementChild.click();
  assert.equal(get('home-atlas').parentElement,get('mixed-section'));
  assert.equal(get('home-map-toggle').getAttribute('aria-expanded'),'true');
  assert.deepEqual([...features],[city.id]);
  get('home-map-toggle').click();
  assert.ok(get('home-atlas').hidden);
  assert.equal(instances,1);
});

test('In-season ideas and changing market language use the active month and preserve the selected destination',async t=>{
  const content=fixtures();
  const now=new Date().getMonth()+1;
  content.destinations=[{...city,travelMonths:[now]}, {...city,id:'other',name:'Other',image:'https://example.test/other.jpg',travelMonths:[now%12+1]}];
  const {get,receive}=await planner(t,content);
  const current=()=>get('home-interest-filters').querySelector('[data-home-filter="current"]');
  current().click();
  assert.equal(get('discovery-month').value,String(now));
  assert.equal(get('mixed-feed').querySelectorAll('article').length,1);
  receive('CUSTOMER_SETTINGS_STATE',{language:'SV',currency:'SEK'});
  assert.equal(current().textContent,'I säsong nu');
  assert.equal(get('mixed-feed').querySelector('.home-pick-dates').textContent,'Välj datum');
  assert.equal(get('stay-currency').textContent,'SEK');
  get('home-reset').click();
  assert.equal(get('mixed-feed').querySelectorAll('article').length,2);
});
