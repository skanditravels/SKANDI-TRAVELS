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
