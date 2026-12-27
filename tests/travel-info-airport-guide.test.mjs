import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import test from 'node:test';
import {createRequire} from 'node:module';

const require=createRequire(new URL('../scripts/package.json',import.meta.url));
const {JSDOM,VirtualConsole}=require('jsdom');
const base=new URL('../skandi-embeds/travel-info/skandi-travel-info',import.meta.url);
const [markup,script,airportFids]=await Promise.all([
  fs.readFile(new URL(base.href+'.html'),'utf8'),
  fs.readFile(new URL(base.href+'.js'),'utf8'),
  fs.readFile(new URL('../skandi-embeds/flight-status/airport-fids.js',import.meta.url),'utf8')
]);

function setup(t,data) {
  const errors=[],messages=[];
  const console=new VirtualConsole();
  console.on('jsdomError',error=>errors.push(error));
  const dom=new JSDOM(markup,{runScripts:'outside-only',url:'https://example.test/travel-info',virtualConsole:console});
  const w=dom.window;
  t.after(()=>w.close());
  w.matchMedia=()=>({matches:true});
  w.CSS??={};
  w.CSS.escape=value=>value;
  w.HTMLElement.prototype.scrollIntoView=function(){};
  w.scrollTo=()=>{};
  w.requestAnimationFrame=()=>0;
  w.postMessage=message=>messages.push(message);
  w.eval(airportFids+'\n'+script);
  const receive=(type,payload)=>w.dispatchEvent(new w.MessageEvent('message',{source:w,data:{source:'SKANDI_WIX_PARENT',type,payload}}));
  receive('TRAVEL_INFO_DATA',data);
  const get=selector=>w.document.querySelector(selector);
  function open(category,title) {
    get('[data-filter="'+category+'"]').click();
    const button=[...w.document.querySelectorAll('#tiDirectoryList button')].find(element=>element.getAttribute('aria-label')==='Open '+title);
    assert.ok(button,'guide available in '+category);
    button.click();
    assert.equal(get('#tiDetailMount h1')?.textContent,title);
    return button;
  }
  return {w,get,open,receive,messages,errors};
}

const airport={
  id:'test',iata:'JFK',title:'Example Airport',timezone:'America/New_York',
  airportMapUrl:'https://example.org/map',
  terminals:[{terminal:'2',description:'North hall'},{terminal:'T5',description:'South hall'}],
  terminalAirlines:['2','Terminal 5'].map(terminal=>({terminal,airlines:[{name:'Example Air',code:'XA'}]})),
  sections:{checkin:'Go to the counters',arrival:'Baggage belts',transfer:'Follow connection signs',wifi:'Guest wireless'},
  lounges:[{name:'Café Nord',terminal:'5'},{name:'Quiet room',terminal:'2'},{name:'General information'}],
  transport:[{name:'Rail',description:'Train to town'}]
};
function guide(t,overrides={},lookup=true){
  const context=setup(t,{airports:[{...airport,...overrides}],airportFlightLookup:lookup});
  const {open,w,get}=context;
  open('airports',airport.title);
  const all=selector=>Array.from(w.document.querySelectorAll(selector));
  function edit(selector,value){
    const el=get(selector);
    el.value=value;
    el.dispatchEvent(new w.Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}));
  }
  const key=value=>w.document.activeElement.dispatchEvent(new w.KeyboardEvent('keydown',{key:value,bubbles:true,cancelable:true}));
  return {...context,edit,all,key};
}

test('the directory links straight to the selected board, keeps map URLs safe and preserves a return target',t=>{
  const {get,messages,errors,w}=setup(t,{airports:[airport,{...airport,id:'second',iata:'XXX',title:'Other',airportMapUrl:'javascript:alert(1)'}]});
  get('[data-filter="airports"]').click();
  assert.equal(w.document.querySelectorAll('.ta-station a').length,1);
  assert.equal(get('.ta-station a').href,airport.airportMapUrl);
  get('[data-ta-side="arrivals"]').click();
  assert.equal(get('[data-airport-panel="flight-info"]').hidden,false);
  assert.equal(get('[data-ti-airport-journey="arrivals"]').getAttribute('aria-pressed'),'true');
  assert.equal(messages.find(m=>m.type==='TRAVEL_INFO_AIRPORT_FLIGHTS_REQUEST').payload.boardType,'arrivals');
  get('#tiBack').click();
  assert.equal(w.document.activeElement.dataset.taSide,'arrivals');
  assert.deepEqual(errors,[]);
});

test('airline matches show every listed terminal, search survives context refresh and arrow keys reveal the exact row',t=>{
  const {get,all,edit,key,messages,w,errors,receive}=guide(t);
  get('#tiAirportFind').focus();
  edit('#tiAirportFind','xa');
  const request=messages.find(m=>m.type==='TRAVEL_INFO_AIRPORT_CONTEXT_REQUEST');
  receive('TRAVEL_INFO_AIRPORT_CONTEXT_RESULT',{requestId:request.payload.requestId,airport:{iata:'JFK'},commerce:{}});
  assert.equal(w.document.activeElement,get('#tiAirportFind'));
  assert.deepEqual(all('[data-ta-match] small').map(n=>n.textContent),['Terminal 2','Terminal 5']);
  key('ArrowDown');key('ArrowDown');
  assert.equal(w.document.activeElement.dataset.taMatch,'1');
  w.document.activeElement.click();
  assert.equal(w.document.activeElement.closest('[data-ta-terminal]').dataset.taTerminal,'5');
  assert.equal(get('#tiAirportMatches').hidden,true);
  assert.equal(get('#tiAirportTerminal').value,'');
  assert.equal(messages.filter(m=>m.type==='TRAVEL_INFO_AIRPORT_LOOKUP_REQUEST').length,0);
  assert.deepEqual(errors,[]);
});

test('terminal filters leave common content accessible and search opens a service across tabs without sending the search text',t=>{
  const {get,all,edit,key,messages,w,errors}=guide(t);
  assert.deepEqual(all('#tiAirportTerminal option').map(n=>n.value),['','2','5']);
  edit('#tiAirportTerminal','5');
  assert.equal(get('[data-guide-section="terminals"] [data-ta-terminal="2"]').hidden,true);
  assert.equal(get('[data-guide-section="lounges"] [data-ta-terminal="2"]').hidden,true);
  assert.equal(get('[data-guide-section="lounges"] .ti-guide-entry:not([data-ta-terminal])').hidden,false);
  const before=messages.length;
  get('#tiAirportFind').focus();
  edit('#tiAirportFind','Quiet room');
  assert.ok(get('#tiAirportMatches [role="status"]'));
  key('Escape');
  assert.equal(get('#tiAirportFind').value,'');
  edit('#tiAirportFind','cafe');
  key('Enter');
  assert.match(w.document.activeElement.textContent,/Café Nord/);
  assert.equal(get('[data-airport-panel="services"]').hidden,false);
  assert.match(get('.ti-guide-share input').value,/tab=services/);
  assert.doesNotMatch(JSON.stringify(messages.slice(before)),/cafe|Quiet room/);
  get('[data-ti-airport-journey="arrivals"]').click();
  assert.match(get('[data-airport-panel="overview"] h2').textContent,/Arrivals/);
  assert.equal(get('#tiAirportTerminal').value,'5');
  get('[data-ta-go="transport"]').click();
  assert.equal(get('[data-airport-panel="transport"]').hidden,false);
  assert.deepEqual(errors,[]);
});

test('local travel-day choices and carrier hints remain independent on connecting flights',t=>{
  const {get,all,edit,messages,errors}=guide(t,{timezone:'Pacific/Kiritimati'});
  get('[data-ti-airport-journey="connecting"]').click();
  assert.equal(all('[data-guide-section="connections"]').length,1);
  const [inbound,onward]=all('[data-ti-airport-lookup]');
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Pacific/Kiritimati'}).format(new Date());
  assert.equal(inbound.elements.flightDate.value,today);
  const [day,next]=inbound.querySelectorAll('[data-ta-day]');
  assert.equal(Date.parse(next.dataset.taDay)-Date.parse(day.dataset.taDay),86400000);
  edit('[data-ti-airport-lookup="arrivals"] [name="flightNumber"]','xa 001');
  assert.equal(inbound.elements.flightNumber.value,'XA 001');
  assert.match(get('[data-ti-airport-lookup-result="arrivals"]').textContent,/Terminal 2.*Terminal 5.*Confirm/);
  next.click();
  assert.equal(next.getAttribute('aria-pressed'),'true');
  assert.equal(inbound.elements.flightDate.value,next.dataset.taDay);
  assert.equal(onward.elements.flightDate.value,today);
  assert.equal(onward.elements.flightNumber.value,'');
  assert.equal(messages.some(m=>m.type==='TRAVEL_INFO_AIRPORT_LOOKUP_REQUEST'),false);
  assert.deepEqual(errors,[]);
});

test('sparse guides omit unknown time and terminal shortcuts, support localized search and keep a manual date',t=>{
  const {get,edit,receive,errors}=guide(t,{timezone:'Unknown/Zone',terminals:[],terminalAirlines:[],lounges:[]});
  assert.equal(get('#tiAirportTerminal').hidden,true);
  assert.equal(get('[data-ta-zone]'),null);
  assert.equal(get('[data-ta-day]'),null);
  assert.equal(get('[name="flightDate"]').value,'');
  for(const [language,label] of [['SV','Hitta'],['NO','Finn'],['DA','Find i'],['FI','Hae']]){
    receive('CUSTOMER_SETTINGS_STATE',{language});
    assert.ok(get('#tiAirportFind').getAttribute('aria-label').startsWith(label));
  }
  edit('#tiAirportFind','wifi');
  assert.match(get('#tiAirportMatches').textContent,/Wi-Fi/);
  assert.deepEqual(errors,[]);
});

test('service search reuses loaded provider data and terminal choice including across categories',t=>{
  const {get,edit,receive,messages,errors}=guide(t,{iata:'ARN'},false);
  const queries=()=>messages.filter(m=>m.type==='TRAVEL_INFO_SWEDAVIA_REQUEST');
  assert.equal(queries().length,0);
  assert.equal(get('[data-ti-airport-lookup]'),null);
  edit('#tiAirportTerminal','2');
  get('[data-airport-tab="services"]').click();
  receive('TRAVEL_INFO_SWEDAVIA_RESULT',{...queries().at(-1).payload,status:'ready',groups:{
    restaurants:{status:'ready',items:[{terminal:'Terminal 5',name:'Sample café'}]},
    services:{status:'ready',items:[{terminal:'Terminal 2',name:'Help desk'}]},
    shops:{status:'ready',items:[]}
  }});
  assert.doesNotMatch(get('[data-ti-swedavia="services"]').textContent,/Sample café/);
  edit('#tiAirportFind','desk');
  get('[data-ta-match]').click();
  assert.match(get('[data-ti-swedavia="services"] li').textContent,/Help desk/);
  assert.equal(queries().length,1);
  edit('[data-ti-swedavia-filter="terminal"]','');
  assert.equal(get('#tiAirportTerminal').value,'');
  assert.deepEqual(errors,[]);
});

test('an empty filtered section offers a way back and a service shortcut loads only its provider panel',t=>{
  const {edit,get}=guide(t,{lounges:[{name:'First lounge',terminal:'2'}],sections:{}});
  edit('#tiAirportTerminal','5');
  get('[data-airport-tab="services"]').click();
  assert.equal(get('[data-guide-section="lounges"]').hidden,true);
  get('[data-airport-panel="services"] [data-ta-reset]').click();
  assert.equal(get('[data-guide-section="lounges"]').hidden,false);
  assert.equal(get('#tiAirportTerminal').value,'');
  const other=guide(t,{iata:'ARN'});
  other.edit('#tiAirportFind','restaurants');
  other.get('[data-ta-match]').click();
  assert.deepEqual(other.messages.filter(m=>m.type==='TRAVEL_INFO_SWEDAVIA_REQUEST').map(m=>m.payload.scope),['services']);
  assert.deepEqual(other.errors,[]);
});
