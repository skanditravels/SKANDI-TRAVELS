import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import test from 'node:test';
import {createRequire} from 'node:module';
const require=createRequire(new URL('../scripts/package.json',import.meta.url));
const {JSDOM,VirtualConsole}=require('jsdom');
const base=new URL('../skandi-embeds/flight-status/',import.meta.url);
const [markup,renderer,script]=await Promise.all(['flight-status.html','airport-fids.js','flight-status.js'].map(p=>fs.readFile(new URL(p,base),'utf8')));
test('standalone FIDS includes airport controls inside the board, no date or other search modes',t=>{
 const errors=[],messages=[],console=new VirtualConsole();
 console.on('jsdomError',e=>errors.push(e));
 const dom=new JSDOM(markup,{runScripts:'outside-only',url:'https://example.test/travel-info/flight-status',virtualConsole:console});
 const w=dom.window;t.after(()=>w.close());w.matchMedia=()=>({matches:false});w.IntersectionObserver=class{observe(){} disconnect(){}};w.postMessage=m=>messages.push(m);
 const get=s=>w.document.querySelector(s);
 assert.ok(get('#hardwareCasing select#airport'));assert.equal(get('#searchBtn'),null);assert.equal(get('#clearBtn'),null);assert.ok(get('#hardwareCasing #airportBoardToggle'));
 assert.equal(get('input[type="date"]'),null);assert.equal(get('[data-lookup-mode]'),null);assert.equal(get('#flightNumber'),null);assert.equal(get('#from'),null);
 w.eval(renderer+'\n'+script);
 const receive=(type,payload)=>w.dispatchEvent(new w.MessageEvent('message',{source:w,data:{source:'SKANDI_WIX_PARENT',type,payload}}));
 receive('FLIGHT_STATUS_AIRPORTS_RESULTS',{items:[{iata:'ARN',icao:'ESSA',title:'Stockholm Arlanda',city:'Stockholm',timezone:'Europe/Stockholm',logoUrl:'https://assets.example/arn.svg'},{iata:'JFK',title:'Kennedy',city:'New York'}]});
 const input=get('#airport');assert.deepEqual(Array.from(input.options,o=>o.value),['','JFK','ARN']);input.value='ARN';input.dispatchEvent(new w.Event('change',{bubbles:true}));
 assert.equal(get('#fidsAirportBrand img').getAttribute('src'),'https://assets.example/arn.svg');
 assert.equal(get('#airportBoardToggle').nextElementSibling.id,'boardType');
 assert.equal(get('#fidsAirportBrand').previousElementSibling.id,'boardType');
 const request=messages.filter(m=>m.type==='FLIGHT_STATUS_SEARCH').at(-1);
 assert.equal(request.payload.mode,'airport');assert.equal(request.payload.airport,'ARN');assert.equal(request.payload.boardType,'departures');assert.equal(request.payload.date,new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Stockholm',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()));
 input.value='JFK';input.dispatchEvent(new w.Event('change',{bubbles:true}));
 assert.equal(messages.filter(m=>m.type==='FLIGHT_STATUS_SEARCH').at(-1).payload.airport,'JFK');
 assert.equal(get('#fidsAirportBrand').textContent,'JFK');
 assert.equal(get('#fidsAirportBrand img'),null);
 assert.deepEqual(errors,[]);
});


test('monitor filter, gate drawer, clocks and kiosk preserve the existing airport bridge and cycling',t=>{
 const errors=[],messages=[],ticks=new Map(),console=new VirtualConsole();
 console.on('jsdomError',e=>errors.push(e));
 const dom=new JSDOM(markup,{runScripts:'outside-only',pretendToBeVisual:true,url:'https://example.test/travel-info/flight-status',virtualConsole:console});
 const w=dom.window;t.after(()=>w.close());w.matchMedia=()=>({matches:false});w.IntersectionObserver=class{observe(){} disconnect(){}};
 w.postMessage=m=>messages.push(m);
 w.setInterval=(fn,delay)=>{ticks.set(delay,fn);return ticks.size};
 const get=s=>w.document.querySelector(s);
 w.eval(renderer+'\n'+script);
 const receive=(type,payload)=>w.dispatchEvent(new w.MessageEvent('message',{source:w,data:{source:'SKANDI_WIX_PARENT',type,payload}}));
 receive('FLIGHT_STATUS_AIRPORTS_RESULTS',{items:[{iata:'ARN',title:'Arlanda',city:'Stockholm',timezone:'Europe/Stockholm',fidsDisplayName:'STOCKHOLM-ARLANDA'}]});
 get('#airport').value='ARN';get('#airport').dispatchEvent(new w.Event('change',{bubbles:true}));
 const request=messages.filter(m=>m.type==='FLIGHT_STATUS_SEARCH').at(-1);
 const now=Date.now(),future=new Date(now+3600000).toISOString(),late=new Date(now+5400000).toISOString();
 const flight=(id,city,iata,status,scheduled,estimated)=>({
  id,flightIata:id,airlineIata:'SK',airlineName:'Scandinavian Airlines',airlineLogoUrl:'https://assets.example/sk.svg',airlineColor:'#2B328C',
  status, fidsRemarks:{en:status==='boarding'?'Boarding':'Delayed'},codeshareFlightIatas:['LH6120','UA9842'],
  departure:{iata:'ARN',city:'Stockholm',gate:'A18',scheduled,estimated,timezone:'Europe/Stockholm'},
  arrival:{iata,city,fidsPlaceLabel:city.toUpperCase()}
 });
 receive('FLIGHT_STATUS_RESULTS',{requestId:request.payload.requestId,items:[flight('SK330','Copenhagen','CPH','boarding',future),flight('SK903','New York','JFK','delayed',future,late)],meta:{provider:'swedavia',airport:'ARN',boardType:'departures',date:request.payload.date,timezone:'Europe/Stockholm'}});
 assert.ok(ticks.has(3500));assert.ok(ticks.has(15000));
 assert.match(get('#boardAirportTitle').textContent,/STOCKHOLM-ARLANDA \/ ARN/);
 assert.match(get('#fidsLocalClock').textContent,/^\d{2}:\d{2}$/);
 assert.match(get('#fidsUtcClock').textContent,/^\d{2}:\d{2}$/);
 const row=get('[data-flight-key^="SK330|"]');
 assert.ok(row.classList.contains('fids-state-urgent'));assert.ok(row.querySelector('.fids-airline-slot'));
 row.focus();row.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
 const open=get('[data-flight-key^="SK330|"]');
 assert.equal(open.getAttribute('aria-expanded'),'true');
 const drawer=get('#'+open.getAttribute('aria-controls'));
 assert.equal(drawer.hidden,false);assert.match(drawer.textContent,/Copenhagen/);assert.match(drawer.textContent,/Gate A18/);
 assert.match(drawer.textContent,/Codeshare: LH6120 · UA9842/);
 const cycle=open.querySelector('[data-fids-codeshares]'),before=cycle.textContent;ticks.get(3500)();assert.notEqual(cycle.textContent,before);assert.equal(drawer.hidden,false);
 const count=messages.filter(m=>m.type==='FLIGHT_STATUS_SEARCH').length;
 get('#fidsInstantFilter').value='SK903';get('#fidsInstantFilter').dispatchEvent(new w.Event('input',{bubbles:true}));
 assert.equal(get('[data-flight-key^="SK330|"]').hidden,true);assert.equal(get('[data-flight-key^="SK903|"]').hidden,false);
 assert.ok(get('[data-flight-key^="SK903|"] .fids-scheduled'));assert.ok(get('[data-flight-key^="SK903|"] .fids-estimated'));
 assert.equal(messages.filter(m=>m.type==='FLIGHT_STATUS_SEARCH').length,count);
 get('#fidsInstantFilter').value='';get('#fidsInstantFilter').dispatchEvent(new w.Event('input',{bubbles:true}));
 assert.equal(get('[data-flight-key^="SK330|"]').getAttribute('aria-expanded'),'true');
 get('#fidsKioskToggle').click();assert.equal(w.document.body.classList.contains('fids-kiosk-mode'),true);
 get('#fidsKioskToggle').click();assert.equal(w.document.body.classList.contains('fids-kiosk-mode'),false);
 assert.deepEqual(errors,[]);
});
