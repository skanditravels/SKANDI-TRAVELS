import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createRequire} from 'node:module';
const require=createRequire(new URL('../scripts/package.json',import.meta.url));
const {JSDOM,VirtualConsole}=require('jsdom');
const read=path=>fs.readFile(new URL('../'+path,import.meta.url),'utf8');
const mobile=()=>({matches:true,addEventListener(){},removeEventListener(){},addListener(){},removeListener(){}});
test('the mobile shell scrolls its content and restores the menu after keyboard resize',async t=>{
 const code=await read('skandi-embeds/global/skandi-shell.js');
 const dom=new JSDOM('<html data-skandi-mobile-navigation><body><div id="skandi-shell-root" data-skandi-key="home"><main id="skandi-app-root" style="overflow-y:auto"><input type="search"></main><div id="skandi-mobile-nav-container"></div></div></body></html>',{runScripts:'outside-only',url:'https://example.test'});
 const w=dom.window;
 t.after(()=>w.close());
 w.matchMedia=mobile;
 w.postMessage=()=>{};
 const pending=[];
 w.requestAnimationFrame=fn=>pending.push(fn);
 const viewport=new w.EventTarget();
 Object.assign(viewport,{height:768,offsetTop:0,scale:1});
 Object.defineProperty(w,'visualViewport',{value:viewport});
 w.eval(code);

 const app=w.document.querySelector('main'), button=w.document.querySelector('.skandi-back-to-top');
 app.scrollTop=600;
 app.dispatchEvent(new w.Event('scroll'));
 assert.equal(button.hidden,false);
 assert.equal(button.getAttribute('aria-label'),'Back to top');
 button.click();
 assert.equal(app.scrollTop,0);
 assert.equal(w.document.activeElement,app);

 const shell=w.document.getElementById('skandi-shell-root');
 const input=app.querySelector('input');
 app.getBoundingClientRect=()=>({top:0,bottom:460});
 input.getBoundingClientRect=()=>({top:445,bottom:480});
 input.focus();
 viewport.height=460;
 viewport.offsetTop=20;
 viewport.dispatchEvent(new w.Event('resize'));
 while(pending.length)pending.shift()();
 assert.ok(w.document.body.classList.contains('skandi-mobile-keyboard'));
 assert.equal(shell.style.getPropertyValue('--skandi-visible-height'),'460px');
 assert.equal(shell.style.getPropertyValue('--skandi-visible-top'),'20px');
 assert.equal(app.scrollTop,32);

 viewport.height=768;
 viewport.offsetTop=0;
 viewport.dispatchEvent(new w.Event('resize'));
 while(pending.length)pending.shift()();
 assert.equal(w.document.body.classList.contains('skandi-mobile-keyboard'),false);
 assert.equal(shell.style.getPropertyValue('--skandi-visible-height'),'768px');
 assert.equal(app.scrollTop,32);

 viewport.height=460;
 viewport.scale=2;
 viewport.dispatchEvent(new w.Event('resize'));
 while(pending.length)pending.shift()();
 assert.equal(w.document.body.classList.contains('skandi-mobile-keyboard'),false,'pinch zoom is not mistaken for a keyboard');
 assert.equal(shell.style.getPropertyValue('--skandi-visible-height'),'','pinch zoom falls back to CSS rather than snapping the shell');
});
test('address bar resizing preserves the open drawer, page scroll and keyboard geometry',async t=>{
 const [code,navCode,navMarkup]=await Promise.all([
  read('skandi-embeds/global/skandi-shell.js'),read('skandi-embeds/global/skandi-mobile-nav.js'),read('skandi-embeds/global/skandi-mobile-nav.html')
 ]);
 const dom=new JSDOM('<html data-skandi-mobile-navigation><body><div id="skandi-shell-root" data-skandi-family="public"><main id="skandi-app-root"></main><div id="skandi-mobile-nav-container">'+navMarkup+'</div></div></body></html>',{runScripts:'outside-only',url:'https://example.test'});
 const w=dom.window;t.after(()=>w.close());w.matchMedia=mobile;w.postMessage=()=>{};
 const pending=[];w.requestAnimationFrame=fn=>pending.push(fn);
 const viewport=new w.EventTarget();Object.assign(viewport,{height:780,offsetTop:0,scale:1});
 Object.defineProperty(w,'visualViewport',{value:viewport});
 w.eval(code);w.eval('(function(){'+navCode+'})()');
 const get=id=>w.document.getElementById(id);
 const shell=get('skandi-shell-root'), app=get('skandi-app-root'), drawer=get('drawer');
 const menu=w.document.querySelector('[data-skandi-mobile-route="menu"]');
 const flush=()=>{while(pending.length)pending.shift()()};
 const resize=(height,top=0,event='resize')=>{viewport.height=height;viewport.offsetTop=top;viewport.dispatchEvent(new w.Event(event));flush()};
 assert.equal(shell.style.getPropertyValue('--skandi-visible-height'),'780px');
 app.scrollTop=450;menu.focus();menu.click();flush();
 assert.equal(menu.getAttribute('aria-expanded'),'true');assert.equal(drawer.getAttribute('aria-hidden'),'false');
 assert.equal(app.inert,true);get('drawerLinks').scrollTop=120;
 resize(680,24); // Expanded browser toolbar (no focused text field).
 assert.equal(shell.style.getPropertyValue('--skandi-visible-height'),'680px');
 assert.equal(shell.style.getPropertyValue('--skandi-visible-top'),'24px');
 assert.equal(w.document.body.classList.contains('skandi-mobile-keyboard'),false);
 assert.equal(menu.getAttribute('aria-expanded'),'true');assert.equal(get('drawerLinks').scrollTop,120);assert.equal(app.scrollTop,450);
 resize(780,0,'scroll'); // Some browsers report toolbar motion via scroll.
 assert.equal(shell.style.getPropertyValue('--skandi-visible-height'),'780px');
 assert.equal(drawer.getAttribute('aria-hidden'),'false');
 get('alexandraLink').click();flush();
 assert.equal(w.document.activeElement,get('chatInput'));
 resize(420,10);
 assert.equal(w.document.body.classList.contains('skandi-mobile-keyboard'),true);
 assert.equal(w.document.body.classList.contains('drawer-open'),true);
 assert.equal(drawer.getAttribute('aria-hidden'),'false');
 assert.equal(shell.style.getPropertyValue('--skandi-visible-height'),'420px');
 assert.equal(app.scrollTop,450,'the inert page must not scroll under a drawer input');
 resize(780,0);assert.equal(w.document.body.classList.contains('skandi-mobile-keyboard'),false);
 get('closeBtn').click();get('closeBtn').click();flush();
 assert.equal(drawer.getAttribute('aria-hidden'),'true');assert.equal(app.inert,false);assert.equal(w.document.activeElement,menu);
});
test('compiled mobile shell uses the resized iframe instead of the iframe VisualViewport',async t=>{
 const code=await read('skandi-embeds/global/skandi-shell.js');
 const dom=new JSDOM('<iframe></iframe>',{runScripts:'outside-only',url:'https://example.test'});
 t.after(()=>dom.window.close());
 const w=dom.window.document.querySelector('iframe').contentWindow;
 w.document.open();w.document.write('<html data-skandi-mobile-navigation><body><div id="skandi-shell-root"><main id="skandi-app-root"></main><div id="skandi-mobile-nav-container"></div></div></body></html>');w.document.close();
 w.matchMedia=mobile;const pending=[];w.requestAnimationFrame=fn=>pending.push(fn);
 Object.defineProperty(w,'innerHeight',{value:760,writable:true});Object.defineProperty(w,'visualViewport',{value:{height:9999,scale:1}});
 w.eval(code);
 const shell=w.document.getElementById('skandi-shell-root');
 assert.equal(shell.style.getPropertyValue('--skandi-visible-height'),'760px');
 w.innerHeight=650;w.dispatchEvent(new w.Event('resize'));while(pending.length)pending.shift()();
 assert.equal(shell.style.getPropertyValue('--skandi-visible-height'),'650px');
 assert.equal(shell.style.getPropertyValue('--skandi-visible-top'),'0px');
 assert.equal(w.document.body.classList.contains('skandi-mobile-keyboard'),false);
});
test('baggage finder refreshes with the public airline payload and filters published details',async()=>{
 const markup=await read('skandi-embeds/travel-info/skandi-travel-info.html');
 const js=await read('skandi-embeds/travel-info/skandi-travel-info.js');
 const dom=new JSDOM(markup,{runScripts:'outside-only',url:'https://www.skanditravels.com/travel-info',virtualConsole:new VirtualConsole()});
 const w=dom.window;w.matchMedia=mobile;w.scrollTo=()=>{};w.requestAnimationFrame=fn=>w.setTimeout(fn,0);w.eval(js);
 w.document.querySelector('[data-action="baggage"]').click();
 assert.match(w.document.querySelector('#tiBagCount').textContent,/Loading/);
 const airlines=[{id:'one',name:'Test Airline',iataCode:'TA',baggage:{mode:'structured',cabins:[{cabinType:'Economy',fares:[{name:'Standard',underSeatBag:'1 small bag',checkedBag:'23 kg'}]}]}},{id:'two',name:'Other Air',iataCode:'OA',baggage:{mode:'narrative',text:'Check airline rules'}}];
 w.dispatchEvent(new w.MessageEvent('message',{source:w,data:{source:'SKANDI_WIX_PARENT',type:'TRAVEL_INFO_DATA',payload:{airlines}}}));
 assert.match(w.document.querySelector('#tiBagCount').textContent,/2 of 2/);
 const input=w.document.querySelector('#tiBagSearch');input.value='23 kg';input.dispatchEvent(new w.Event('input',{bubbles:true}));
 assert.match(w.document.querySelector('#tiBagResults').textContent,/Test Airline/);assert.doesNotMatch(w.document.querySelector('#tiBagResults').textContent,/Other Air/);
 input.value='';input.dispatchEvent(new w.Event('input',{bubbles:true}));const cabin=w.document.querySelector('#tiBagCabin');cabin.value='Economy';cabin.dispatchEvent(new w.Event('change',{bubbles:true}));assert.match(w.document.querySelector('#tiBagCount').textContent,/1 of 2/);
 w.document.querySelector('#tiBagClear').click();assert.match(w.document.querySelector('#tiBagCount').textContent,/2 of 2/);assert.equal(w.document.querySelector('#tiAlexandraLauncher'),null);w.close();
});
test('booking mobile presentation tracks the actual rendered journey step',async()=>{
 const source=await read('skandi-embeds/booking/skandi-booking-flow.js');const marker='/* Presentation enhancement for the existing, single-component booking journey. */';const start=source.lastIndexOf(marker);assert.ok(start>=0);
 const code="const mount=null,disposed=false,cleanups=[],listen=(target,...args)=>target.addEventListener(...args);\n"+source.slice(start,source.indexOf("return ()=>{\n  disposed=true;",start));
 const dom=new JSDOM('<!doctype html><div id="skandi-app-root"><div class="flow-view active-view" id="view-offer"><div class="flow-stepper"><span class="flow-step active"><span class="flow-label">Offer</span></span><span class="flow-step"><span class="flow-label">Travelers</span></span></div><div class="travel-planner"><div class="panel-head"><h2>Travel Planner</h2></div></div><div class="booking-filters"></div></div></div>',{runScripts:'outside-only',url:'https://example.test'});
 const w=dom.window;w.matchMedia=mobile;w.requestAnimationFrame=fn=>w.setTimeout(fn,0);w.eval(code);
 assert.equal(w.document.querySelector('.booking-app-stage').textContent,'Offer');assert.equal(w.document.querySelector('.booking-app-progress').getAttribute('aria-valuenow'),'1');assert.ok(w.document.querySelector('.booking-app-planner'));assert.ok(w.document.body.classList.contains('booking-app-enhanced'));
 const steps=w.document.querySelectorAll('.flow-step');steps[0].classList.remove('active');steps[1].classList.add('active');await new Promise(r=>setTimeout(r,20));assert.equal(w.document.querySelector('.booking-app-stage').textContent,'Travelers');assert.equal(w.document.querySelector('.booking-app-progress').getAttribute('aria-valuenow'),'2');w.close();
});
test('Home traveler summary follows the existing traveler counters',async()=>{
 const source=await read('skandi-embeds/home/skandi-home.js');const marker='/* Mobile-only interaction improvements; all search and navigation messages stay with Home. */';const start=source.lastIndexOf(marker);assert.ok(start>=0);
 const home=await read('skandi-embeds/home/skandi-home.html');
 const markup='<div id="skandi-app-root"><div id="skandi-home-content">'+home+'</div></div>';
 const dom=new JSDOM(markup,{runScripts:'outside-only',url:'https://example.test'});const w=dom.window;w.matchMedia=mobile;w.requestAnimationFrame=fn=>w.setTimeout(fn,0);w.eval(source.slice(start));
 assert.equal(w.document.querySelectorAll('.home-travelers-summary').length,4);
 const hotels=w.document.getElementById('panel-hotels');
 const summary=hotels.querySelector('.home-travelers-summary');
 assert.equal(summary.textContent,'2 Adults');
 hotels.querySelectorAll('.counter span')[1].textContent='2';
 await new Promise(r=>setTimeout(r,10));
 assert.match(summary.textContent,/2 Children/);
 w.close();
});

test('Home commits only applied date ranges and keeps the picker open after selecting a day',async t=>{
 const home=await read('skandi-embeds/home/skandi-home.html');
 const markup='<div id="skandi-app-root"><div id="skandi-home-content">'+home+'</div></div>';
 const js=await read('skandi-embeds/home/skandi-home.js');
 const dom=new JSDOM(markup,{runScripts:'outside-only',url:'https://example.test',virtualConsole:new VirtualConsole()});
 const w=dom.window;
 t.after(()=>w.close());
 w.matchMedia=mobile;
 w.requestAnimationFrame=()=>0;
 w.HTMLElement.prototype.scrollIntoView=function(){};
 const posted=[];
 w.postMessage=message=>posted.push(message);
 w.eval(js);
 const get=id=>w.document.getElementById(id);
 const picker=get('datePickerOverlay'),button=get('holDateRangeButton');
 const applied=()=>[get('hol-departure-date').value,get('hol-return-date').value];
 const original=applied();
 assert.deepEqual(original,["",""],"Home asks the traveler to choose dates");
 const readyRequest=posted.find(message=>message.type==='HOME_READY').requestId;
 const card={name:"Koh Ngai",href:"/destinations?area=koh-ngai",image:"https://example.test/koh-ngai.jpg",entityType:"AREA",code:"KOHNGAI",priceLookup:{iata:"KBV"}};
 w.dispatchEvent(new w.MessageEvent('message',{source:w,data:{source:"SKANDI_WIX_PARENT",type:"HOME_BOOTSTRAP_RESULT",requestId:readyRequest,payload:{content:{airports:[{iata:"JFK",name:"JFK"}],searchDestinations:[],destinations:[{...card,id:"area"}],offers:[{...card,id:"offer"}]}}}}));
 assert.equal(get('mixed-section').hidden,false);
 assert.equal(get('mixed-feed').querySelectorAll('h3').length,1);
 const travelers=get('panel-holidays').querySelector('.home-travelers');
 travelers.open=true;
 button.click();
 assert.equal(travelers.open,false,'Opening travel dates dismisses the traveler panel');
 const days=[...picker.querySelectorAll('.day-btn:not(:disabled)')].slice(0,2).map(day=>day.dataset.date);
 const choose=day=>picker.querySelector('[data-date="'+day+'"]').click();
 choose(days[0]);
 assert.equal(picker.hidden,false);
 assert.equal(get('applyDates').disabled,true);
 get('closeDatePicker').click();
 assert.deepEqual(applied(),original);
 button.click();
 get('clearDates').click();
 assert.deepEqual(applied(),original);
 choose(days[0]);
 choose(days[1]);
 get('applyDates').click();
 assert.deepEqual(applied(),days);
 assert.equal(button.getAttribute('aria-expanded'),'false');
 assert.equal(get('explore-form'),null);
});

test('Home commercial shelves use official collection assets and remain type-pure and photo-unique',async t=>{
 const home=await read('skandi-embeds/home/skandi-home.html');
 const js=await read('skandi-embeds/home/skandi-home.js');
 const dom=new JSDOM('<div id="skandi-app-root"><div id="skandi-home-content">'+home+'</div></div>',{runScripts:'outside-only',url:'https://example.test',virtualConsole:new VirtualConsole()});
 const w=dom.window;t.after(()=>w.close());w.matchMedia=mobile;w.requestAnimationFrame=()=>0;w.HTMLElement.prototype.scrollIntoView=function(){};
 const posted=[];w.postMessage=message=>posted.push(message);w.eval(js);
 const get=id=>w.document.getElementById(id);
 const receive=(type,payload,requestId)=>w.dispatchEvent(new w.MessageEvent('message',{source:w,data:{source:'SKANDI_WIX_PARENT',type,payload,requestId}}));
 const ready=posted.find(x=>x.type==='HOME_READY');
 const item=(id,entityType,extra={})=>({id,entityType,name:id,href:'/destinations?item='+id,image:'https://example.test/'+id+'.jpg',...extra});
 receive('HOME_BOOTSTRAP_RESULT',{content:{airports:[],searchDestinations:[],destinations:[item('beach','CITY',{interests:['Beach holidays']}),item('city','CITY',{interests:['Culture and history']}),item('duplicate-photo','CITY',{image:'https://example.test/select.jpg'})],hotels:[item('select','HOTEL',{collectionTier:'SELECT'}),item('signature','HOTEL',{collectionTier:'SIGNATURE'}),item('excelsior','HOTEL',{collectionTier:'EXCELSIOR'}),item('ordinary','HOTEL',{skandiTier:'SELECT'})],offers:[item('package','PACKAGE'),item('tour','GUIDED_TOUR'),item('activity','ACTIVITY')]}},ready.requestId);
 assert.equal(get('home-hotels-grid').querySelectorAll('.home-collection-badge').length,0);
 receive('SKANDI_MASTER_CONFIG',{brand:{assets:{badges:{collectionSelectBadge:'https://example.test/select.svg',collectionSignatureBadge:'https://example.test/signature.svg',collectionExcelsiorBadgeGold:'https://example.test/gold.svg'}}}});
 assert.deepEqual([...get('home-hotels-grid').querySelectorAll('.home-collection-badge img')].map(img=>img.getAttribute('src')),['https://example.test/select.svg','https://example.test/signature.svg','https://example.test/gold.svg']);
 assert.equal(get('home-offers-grid').dataset.category,'PACKAGE');
 assert.equal(get('home-hotels-grid').dataset.category,'HOTEL');
 assert.equal(get('home-experiences-grid').dataset.category,'GUIDED_TOUR');
 const images=[...w.document.querySelectorAll('.home-card-photo')].map(img=>img.src);assert.equal(new Set(images).size,images.length);
 get('home-interest-filters').querySelector('[data-home-filter="beach"]').click();
 assert.deepEqual([...get('mixed-feed').querySelectorAll('h3')].map(h=>h.textContent),['beach']);
 get('home-hotel-filters').querySelector('[data-home-filter="SIGNATURE"]').click();
 assert.deepEqual([...get('home-hotels-grid').querySelectorAll('h3')].map(h=>h.textContent),['signature']);
 get('home-budget-amount').value='3500';
 get('home-budget-form').dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
 assert.equal(get('package-budget-note').hidden,false);
 assert.match(get('package-budget-value').textContent,/3,500|3.500|3500|3\s500/);
 get('package-budget-clear').click();assert.equal(get('package-budget-note').hidden,true);
});

test('Home Store ad uses published campaign dates, Master logo and scoped Store links',async t=>{
 const home=await read('skandi-embeds/home/skandi-home.html');
 const dom=new JSDOM('<div id="skandi-app-root"><div id="skandi-home-content">'+home+'</div></div>',{runScripts:'outside-only',url:'https://example.test',virtualConsole:new VirtualConsole()});
 const w=dom.window;t.after(()=>w.close());w.matchMedia=mobile;w.requestAnimationFrame=()=>0;w.HTMLElement.prototype.scrollIntoView=function(){};
 const posted=[];w.postMessage=message=>posted.push(message);w.eval(await read('skandi-embeds/home/skandi-home.js'));
 const get=id=>w.document.getElementById(id);
 const receive=(type,payload)=>w.dispatchEvent(new w.MessageEvent('message',{source:w,data:{source:'SKANDI_WIX_PARENT',type,payload}}));
 receive('SKANDI_MASTER_CONFIG',{routes:{theStore:'/the-store'},brand:{assets:{logos:{storeNavy:'https://example.test/store.svg'}}}});
 assert.equal(get('home-store-ad-logo').src,'https://example.test/store.svg');
 assert.equal(get('home-store-ad-action').disabled,false);
 const publish=(promotion)=>receive('SKANDI_PRESENTATION_DATA',{path:'/',mediaSlots:[{slotId:'home-store-ad',assetUrl:'https://example.test/ad.webp',alt:'Travel essentials',promotion}]});
 publish({type:'SEASON',headline:'Winter travel',copy:'Pack for winter',cta:'Shop winter',start:'2000-01-01',end:'2099-12-31'});
 assert.equal(get('home-store-promotion-title').textContent,'Winter travel');
 assert.equal(get('home-store-ad-image').hidden,false);
 get('home-store-ad-action').click();assert.equal(posted.at(-1).payload.path,'/the-store');
 publish({type:'OFFER',headline:'Store offers'});
 get('home-store-ad-action').click();assert.equal(posted.at(-1).payload.path,'/the-store?sale=1');
 publish({type:'PRODUCT',headline:'Travel bag',productId:'bag-123'});
 get('home-store-ad-action').click();assert.equal(posted.at(-1).payload.path,'/the-store?product=bag-123');
 publish({type:'OFFER',headline:'Expired',end:'2000-01-01'});
 assert.doesNotMatch(get('home-store-promotion-title').textContent,/Expired/);
 assert.equal(get('home-store-ad-image').hidden,true);
 publish({type:'OFF'});assert.equal(get('home-store-promotion').hidden,true);
 receive('SKANDI_PRESENTATION_DATA',{path:'/',mediaSlots:[]});assert.equal(get('home-store-promotion').hidden,false);
});


test('legacy mobile drawer does not re-open or close when the pinned host resizes',async t=>{
 const [code,markup]=await Promise.all([read('skandi-embeds/global/skandi-mobile-nav.js'),read('skandi-embeds/global/skandi-mobile-nav.html')]);
 const dom=new JSDOM('<iframe></iframe>',{runScripts:'outside-only',url:'https://example.test'});
 t.after(()=>dom.window.close());
 const w=dom.window.document.querySelector('iframe').contentWindow;
 w.document.open();w.document.write(markup);w.document.close();
 const messages=[],pending=[];w.parent.postMessage=m=>messages.push(m);w.requestAnimationFrame=fn=>pending.push(fn);
 Object.defineProperty(w,'innerWidth',{value:390,writable:true});Object.defineProperty(w,'innerHeight',{value:88,writable:true});
 w.eval('(function(){'+code+'})()');
 const menu=w.document.querySelector('[data-skandi-mobile-route="menu"]');
 const requests=()=>messages.filter(m=>m.type==='HOME_APP_DRAWER_RESIZE');
 menu.click();const open=requests().at(-1);assert.equal(open.payload.open,true);
 const ack=()=>w.dispatchEvent(new w.MessageEvent('message',{source:w.parent,data:{source:'SKANDI_WIX_PARENT',type:'HOME_APP_DRAWER_RESIZE_ACK',requestId:open.requestId,payload:{open:true,height:600}}}));
 w.innerHeight=600;ack();while(pending.length)pending.shift()();
 assert.equal(menu.getAttribute('aria-expanded'),'true');
 const count=requests().length;
 w.innerHeight=530;w.dispatchEvent(new w.Event('resize'));
 ack();assert.equal(requests().length,count);
 assert.equal(menu.getAttribute('aria-expanded'),'true');
 w.document.getElementById('closeBtn').click();
 assert.equal(menu.getAttribute('aria-expanded'),'false');assert.equal(requests().at(-1).payload.open,false);
});

test('public mobile fields get the larger size before focus, including dynamic fields and bare editors',async t=>{
 const css=require('postcss').parse(await read('skandi-embeds/global/skandi-shell.css'));
 let size, apply;
 css.walkDecls('--skandi-entry-size', decl=>{size=decl;});
 css.walkDecls('font-size', decl=>{
   if(decl.parent.parent.name==='layer' && decl.parent.parent.params==='skandi-form-size') apply=decl;
 });
 assert.equal(size.parent.parent.params,'(max-width: 1020px)');
 assert.equal(size.value,'max(18px, 1em, 1rem)');
 assert.equal(apply.important,true);
 assert.equal(apply.value,'var(--skandi-entry-size, max(16px, 1em))');
 assert.doesNotMatch(size.parent.selector,/:focus|:active/);
 const dom=new JSDOM('<div id="skandi-shell-root" data-skandi-family="public"><input><textarea></textarea><select></select><div contenteditable></div><div contenteditable="plaintext-only"></div></div>');
 const {document}=dom.window,root=document.getElementById('skandi-shell-root');
 t.after(()=>dom.window.close());
 for(const type of ['text','search','email','password','tel','url','number','date','time','month','week','datetime-local']) {
   const field=document.createElement('input');field.type=type;root.append(field);
 }
 for(const field of root.children){
   assert.ok(field.matches(size.parent.selector),field.outerHTML);
   assert.ok(field.matches(apply.parent.selector),field.outerHTML);
 }
 const input=root.querySelector('input');
 for(const type of ['checkbox','radio','range','file','color','hidden','button','image','reset','submit']){
   input.type=type;
   assert.equal(input.matches(size.parent.selector),false,type);
 }
 root.dataset.skandiFamily='riaintra';
 assert.equal(root.querySelectorAll(size.parent.selector).length,0);
});
