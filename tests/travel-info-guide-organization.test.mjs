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
  function open(category,title,verb="Open") {
    get('[data-filter="'+category+'"]').click();
    const button=[...w.document.querySelectorAll('#tiDirectoryList button')].find(element=>element.getAttribute('aria-label')===verb+' '+title);
    assert.ok(button,'guide available in '+category);
    button.click();
    assert.equal(get('#tiDetailMount h1')?.textContent,title);
    return button;
  }
  return {w,get,open,receive,messages,errors};
}

test('the directory offers trip stages in help and searches by airport name and code',t=>{
  const {w,get,messages,open,errors}=setup(t,{
    airports:[{id:'JFK',title:'John F. Kennedy International Airport',iata:'JFK',city:'New York City'}],
    helpCenter:{groups:[{id:'before',title:'Before you travel'},{id:'day',title:'Day of travel'}],topics:[
      {id:'passport',title:'Passports',groupId:'before',body:'Check the entry requirements.'},
      {id:'checkin',title:'Airport check-in',groupId:'day',body:'See your operating airline.'}
    ]}
  });
  assert.equal(get('#tiDirectoryHeading').textContent,'Travel help');
  assert.equal(get('#tiLoadMoreWrap').hidden,true);
  const stage=get('#tiJourneyFilter');
  stage.value='day';
  stage.dispatchEvent(new w.Event('change',{bubbles:true}));
  assert.match(get('#tiDirectoryList').textContent,/Airport check-in/);
  assert.doesNotMatch(get('#tiDirectoryList').textContent,/Passports/);
  assert.equal(get('[data-journey-stage="day"]').getAttribute('aria-pressed'),'true');
  get('[data-journey-stage="before"]').click();
  assert.match(get('#tiDirectoryList').textContent,/Passports/);
  assert.equal(get('#tiJourneyFilter').value,'before');
  get('[data-action="flight-status"]').click();
  assert.equal(messages.at(-1).payload.path,'/travel-info/flight-status');

  const search=get('#tiHeroSearch');
  search.value='terminal JFK';
  search.dispatchEvent(new w.Event('input',{bubbles:true}));
  assert.match(get('#tiSearchResults').textContent,/John F. Kennedy/);
  get('[data-close-search]').click();

  const trigger=open('airports','John F. Kennedy International Airport');
  assert.equal(get('#tiJourneyFilterWrap').hidden,true);
  const guideLink=new URL(get('.ti-guide-share input').value);
  assert.equal(guideLink.searchParams.get('section'),'airports');
  assert.equal(guideLink.searchParams.get('item'),'JFK');
  get('[data-airport-board="arrivals"]').click();
  assert.equal(messages.at(-1).type,'TRAVEL_INFO_AIRPORT_SCHEDULE');
  assert.equal(messages.at(-1).payload.boardType,'arrivals');
  assert.equal(messages.some(m=>m.type==='TRAVEL_INFO_AIRPORT_CONTEXT_REQUEST'),true);
  get('#tiBack').click();
  assert.equal(w.document.activeElement,trigger);
  assert.deepEqual(errors,[]);
});

test('returning from a guide restores the compiled mobile list position',t=>{
  const {w,get,open,messages}=setup(t,{
    airports:[{id:'ARN',title:'Stockholm Arlanda Airport',iata:'ARN',city:'Stockholm'}]
  });
  const scroller={scrollTop:640};
  w.__SKANDI_SHELL__={scrollContainer:()=>scroller,setScrollPosition:top=>{scroller.scrollTop=top}};
  const frames=[];
  w.requestAnimationFrame=callback=>frames.push(callback);
  const trigger=open('airports','Stockholm Arlanda Airport');
  assert.equal(scroller.scrollTop,0);
  assert.equal(messages.some(message=>message.type==='MASTER_SCROLL_TOP'),false);
  get('#tiBack').click();
  while(frames.length)frames.shift()();
  assert.equal(scroller.scrollTop,640);
  assert.equal(w.document.activeElement,trigger);
});

test('only public guidance is searchable, even when the payload includes five product catalogues',t=>{
  const {get,open,w,errors}=setup(t,{
    hotels:[{id:'h',name:'Stockholm Hotel',address:'Central Street 1',body:'Beside the station',path:'/destinations/hotels/h',sections:{
      policies:{body:{'Check-in':'15:00','Check-out':'11:00','Pets allowed':false}},
      rooms:{body:[{name:'Standard room',bedType:'King'}]}
    }}],
    transfers:[{id:'transfer',name:'Airport coach',fromLocation:'Terminal 5',toLocation:'City center',sections:{
      transferDetails:{body:{'Meeting point':'Exit 2','Meeting instructions':'Find the SKANDI sign','Luggage capacity':2,'Minimum journey time (minutes)':30,'Maximum journey time (minutes)':45}}
    }}],
    tours:[{id:'tour',name:'Old Town walk',meetingPoint:'Main square',durationText:'90 minutes'}],
    activities:[{id:'activity',name:'Kayaking',body:'A guided paddle',sections:{practical:{body:{'Minimum age':12}}}}],
    tickets:[{id:'ticket',name:'Museum admission',meetingPoint:'East entrance',sections:{important:{body:'Show your voucher at the entrance.'}}}],
    helpCenter:{topics:[{id:'faq',title:'Where is my voucher?',body:'Open your booking to find your voucher.',actionTarget:'/my-profile'}]},
    articles:[{id:'article',title:'Preparing for departure',body:'Bring your travel documents.'}]
  });
  for(const category of ['hotels','transfers','tours','activities','tickets'])assert.equal(get('[data-filter="'+category+'"]'),null);
  for(const title of ['Stockholm Hotel','Airport coach','Old Town walk','Kayaking','Museum admission']){
    get('#tiHeroSearch').value=title;
    get('#tiHeroSearch').dispatchEvent(new w.Event('input'));
    assert.equal(get('[data-search-index]'),null);
  }
  const cases=[
    ['faq','Where is my voucher?',/Answer.*Open your booking/s],
    ['faq','Preparing for departure',/Answer.*Bring your travel documents/s]
  ];
  for(const [category,title,expected] of cases){
    open(category,title);
    assert.match(get('#tiDetailMount').textContent,expected);
    assert.doesNotMatch(get('#tiDetailMount').textContent,/\[object Object\]|At a glance|Continue your journey/);
    get('#tiBack').click();
  }
  assert.deepEqual(errors,[]);
});

test('airport guide groups terminals, transport and services with the existing arrivals and departures board',t=>{
  const airport={
    id:'JFK',name:'Kennedy Airport',iata:'JFK',city:'New York',timezone:'America/New_York',
    terminals:[{terminal:'4',description:'International terminal'}],
    transport:[{name:'AirTrain',description:'Connect to the subway'}],
    parkingInfo:'Book parking through the airport.',
    lounges:[{name:'Terminal 4 Lounge',location:'After security'}],
    destinationsServing:[{name:'London Heathrow'}]
  };
  const {get,open,receive,messages,errors}=setup(t,{airports:[airport]});
  open('airports','Kennedy Airport');
  assert.equal(get('[data-ti-swedavia]'),null);
  assert.equal(get('[data-airport-tab="overview"]').textContent,'Terminals & check-in');
  assert.equal(get('[data-airport-panel="overview"] h2').textContent,'Terminals');
  const request=messages.find(m=>m.type==='TRAVEL_INFO_AIRPORT_CONTEXT_REQUEST');
  receive('TRAVEL_INFO_AIRPORT_CONTEXT_RESULT',{requestId:request.payload.requestId,airport:{iata:'JFK',transport:[],terminals:[]},commerce:{}});
  get('[data-airport-tab="transport"]').click();
  assert.match(get('[data-airport-panel="transport"]').textContent,/AirTrain.*parking/s);
  get('[data-airport-tab="services"]').click();
  assert.match(get('[data-airport-panel="services"]').textContent,/Terminal 4 Lounge/);
  assert.match(get('[data-airport-panel="services"]').textContent,/Destinations served.*London Heathrow/s);
  assert.equal(get('[data-airport-tab="routes"]'),null);
  get('[data-airport-tab="flight-info"]').click();
  assert.equal(messages.at(-1).payload.boardType,'departures');
  get('[data-ti-board-type="arrivals"]').click();
  assert.equal(messages.at(-1).type,'TRAVEL_INFO_AIRPORT_FLIGHTS_REQUEST');
  assert.equal(messages.at(-1).payload.boardType,'arrivals');
  assert.equal(get('#tiAirportPlaceHeader').textContent,'From');
  assert.deepEqual(errors,[]);
});

test('Swedavia panels request only open sections, localize labels and protect wait times',async t=>{
  const airports=[
    {id:'ARN',title:'Stockholm Arlanda Airport',iata:'ARN',terminals:[{name:'Terminal 5'}],destinationsServing:[{name:'Old route guide'}]},
    {id:'LLA',title:'Luleå Airport',iata:'LLA'}
  ];
  const {w,get,open,receive,messages,errors}=setup(t,{airports});
  const queries=()=>messages.filter(m=>m.type==='TRAVEL_INFO_SWEDAVIA_REQUEST');
  const settle=()=>new Promise(resolve=>w.setTimeout(resolve,0));
  async function reveal(scope){
    const panel=get('[data-ti-swedavia="'+scope+'"]');
    panel.querySelector('summary').click();
    await settle();
    assert.equal(panel.open,true);
    assert.equal(queries().at(-1)?.payload.scope,scope);
    return panel;
  }
  function reply(payload){
    receive('TRAVEL_INFO_SWEDAVIA_RESULT',{...queries().at(-1).payload,status:'ready',...payload});
  }
  open('airports','Stockholm Arlanda Airport');
  assert.equal(queries().length,0);
  const security=await reveal('security');
  const measuredAt=new Date().toISOString();
  reply({requestId:'old-request',items:[{name:'Wrong airport or request'}]});
  assert.doesNotMatch(security.textContent,/Wrong airport/);
  reply({items:[
    {name:'Security T5',terminal:'T5',fastTrack:false,minutes:0,measuredAt,validUntil:Date.now()+300_000},
    {name:'Fast track',fastTrack:true,minutes:90,overflow:true,measuredAt,validUntil:Date.now()+300_000},
    {name:'Stale line',minutes:80,measuredAt,validUntil:Date.now()-1000}
  ]});
  assert.match(security.textContent,/0\s+min/);
  assert.match(security.textContent,/Queue exceeds the monitored area/);
  assert.match(security.textContent,/Reading out of date/);
  assert.doesNotMatch(security.textContent,/(90|80)\s+min/);
  assert.equal(security.querySelectorAll('time').length,1);

  receive('SKANDI_MASTER_CONFIG',{settings:{language:'SV'}});
  assert.match(security.textContent,/Väntetider i säkerhetskontrollen/);
  assert.equal(queries().length,1);
  get('[data-airport-tab="services"]').click();
  const dining=get('[data-ti-swedavia="services"]');
  assert.equal(queries().at(-1).payload.scope,'services');
  assert.equal(queries().at(-1).payload.language,'sv');
  const venues=[{name:'Terminal café',terminal:'Terminal 5',place:'After security',beforeSecurity:false,openingHours:'06:00–21:00',description:'<script>unsafe</script>',
    logoUrl:'https://images.example/cafe.svg',imageUrl:'https://images.example/cafe.jpg'},
    ...Array.from({length:13},(_,index)=>({name:'Bistro '+(index+1),terminal:'Terminal 2',beforeSecurity:index%2===0}))];
  reply({
    providerLanguage:'en',
    groups:{
      restaurants:{status:'ready',items:venues},
      shops:{status:'unavailable'},
      services:{status:'ready',items:[{name:'Information desk',terminal:'Terminal 5'}]}
    }
  });
  const directory=scope=>get('[data-ti-swedavia="'+scope+'"]');
  function filter(scope,key,value){
    const field=directory(scope).querySelector('[data-ti-swedavia-filter="'+key+'"]');
    field.value=value;
    field.dispatchEvent(new w.Event(key==='query'?'input':'change',{bubbles:true}));
  }
  assert.equal(dining.querySelectorAll('li').length,12);
  dining.querySelector('[data-ti-swedavia-more]').click();
  assert.equal(dining.querySelectorAll('li').length,14);
  const terminal=dining.querySelector('[data-ti-swedavia-filter="terminal"]');
  assert.deepEqual(Array.from(terminal.options,option=>option.value),['','Terminal 2','Terminal 5']);
  filter('services','terminal','Terminal 5');
  filter('services','query','cafe');
  assert.equal(dining.querySelectorAll('li').length,1);
  assert.match(dining.textContent,/Terminal café.*Efter säkerhetskontrollen.*Öppettider.*06:00–21:00/s);
  assert.doesNotMatch(dining.querySelector('li').textContent,/After security/);
  assert.equal(dining.querySelector('li h3').getAttribute('lang'),'en');
  assert.equal(dining.querySelector('script'),null);
  assert.equal(dining.querySelector('.ti-venue-logo').src,'https://images.example/cafe.svg');
  assert.equal(dining.querySelector('.ti-venue-photo').src,'https://images.example/cafe.jpg');
  dining.querySelector('.ti-venue-photo').dispatchEvent(new w.Event('error'));
  assert.equal(dining.querySelector('.ti-venue-photo').hidden,true);
  filter('services','area','before');
  assert.match(dining.textContent,/Inga resultat matchar dina filter/);
  filter('services','area','');
  filter('services','query','');
  dining.querySelector('[data-ti-swedavia-category="shops"]').click();
  assert.match(dining.textContent,/tillfälligt otillgänglig/);
  dining.querySelector('[data-ti-swedavia-category="services"]').click();
  assert.match(dining.textContent,/Information desk/);

  assert.equal(queries().filter(m=>m.payload.scope==='routes').length,0);
  get('[data-airport-tab="routes"]').click();
  const routes=directory('routes');
  assert.doesNotMatch(get('#tiDetailMount').textContent,/Destinations served|Old route guide/);
  reply({items:[
    {iata:'HEL',city:'Helsinki',countryCode:'FI',airlines:['Finnair']},
    {iata:'LIS',city:'Lissabon',countryCode:'PT',airlines:['TAP']},
    {iata:'CPH',city:'Köpenhamn',name:'Kastrup',countryCode:'DK',airlines:['SAS']},
    {iata:'BLL',city:'Billund',countryCode:'DK',airlines:['SAS']},
    {iata:'XXX',airlines:[]}
  ]});
  const countryHeadings=()=>Array.from(routes.querySelectorAll('.ti-route-country h3'),h=>h.textContent);
  assert.deepEqual(countryHeadings(),['Danmark','Finland','Portugal','Land saknas']);
  assert.deepEqual(Array.from(routes.querySelectorAll('.ti-route-country:first-child h4'),h=>h.textContent),['Billund','Köpenhamn']);
  assert.equal(routes.querySelector('[data-ti-route-initial="Z"]').disabled,true);
  routes.querySelector('[data-ti-route-initial="D"]').click();
  assert.deepEqual(countryHeadings(),['Danmark']);
  assert.equal(routes.querySelector('[data-ti-route-initial="D"]').getAttribute('aria-pressed'),'true');
  filter('routes','country','finland');
  assert.deepEqual(countryHeadings(),['Finland']);
  routes.querySelector('[data-ti-route-initial=""]').click();
  filter('routes','airline','SAS');
  assert.match(routes.textContent,/Köpenhamn.*CPH.*SAS/s);
  assert.doesNotMatch(routes.querySelector('[data-ti-swedavia-body]').textContent,/Helsinki/);
  filter('routes','query','kopenhamn cph');
  assert.equal(routes.querySelectorAll('li').length,1);
  get('[data-airport-tab="transport"]').click();
  const parking=await reveal('parking');
  reply({status:'unavailable'});
  assert.match(parking.textContent,/tillfälligt otillgänglig/);
  parking.querySelector('[data-ti-swedavia-refresh]').click();
  reply({bookingUrl:'https://www.swedavia.se/parkering/',items:[{name:'P1'}]});
  assert.equal(parking.querySelector('a').href,'https://www.swedavia.se/parkering/');
  assert.match(parking.textContent,/P1/);

  get('#tiBack').click();
  open('airports','Luleå Airport','Öppna');
  assert.equal(get('[data-ti-swedavia="security"]'),null);
  assert.ok(get('[data-ti-swedavia="services"]'));
  assert.deepEqual(errors,[]);
});

test('the Travel Info board shows official remarks, codeshares and local update time',t=>{
  const {get,open,receive,messages,errors}=setup(t,{airports:[{id:'ARN',iata:'ARN',title:'Arlanda',city:'Stockholm'}]});
  open('airports','Arlanda');
  get('[data-airport-tab="flight-info"]').click();
  const request=messages.at(-1);
  assert.equal(request.payload.includeBoth,true);
  const board={
    requestId:request.payload.requestId,
    meta:{provider:'swedavia',providerUpdatedAt:'2026-11-28T12:30:00Z'},
    items:[{
      id:'SK903|ARN|EWR',flightIata:'SK903',airlineIata:'SK',airlineName:'SAS',codeshareFlightIatas:['DL1234'],
      airlineLogoUrl:'https://inventory.example/sk.svg',airlineColor:'#00205b',
      status:'scheduled',fidsRemarks:{en:'Go to gate',sv:'Gå till gate'},checkInDesks:'14–20',
      departure:{scheduledLocal:'14:53',terminal:'T5',gate:'F62'},arrival:{airport:'Newark',airportSv:'New York Newark',iata:'EWR'}
    }],
    alternate:{
      meta:{provider:'swedavia',boardType:'arrivals'},
      items:[{id:'SK604',flightIata:'SK604',airlineIata:'SK',status:'scheduled',
        arrival:{scheduledLocal:'15:40',baggage:'9'},departure:{airport:'Oslo',iata:'OSL'}}]
    }
  };
  receive('TRAVEL_INFO_AIRPORT_FLIGHTS_RESULT',board);
  const casing=get('.flight-board-shell.airport-fids-screen');
  assert.equal(casing.dataset.fidsDirection,'departures');
  assert.match(casing.querySelector('.board-brand').textContent,/Departures.*Stockholm \/ ARN/s);
  assert.equal(casing.querySelector('.board-footer'),null);
  assert.equal(casing.querySelector('#tiAirportScreenCode').textContent,'Stockholm / ARN');
  assert.match(get('#tiAirportFlightRows .fids-destination').textContent,/NEWARK \/ EWR/);
  const headers=Array.from(casing.querySelectorAll('.board-columns [role="columnheader"]'),column=>column.textContent);
  assert.deepEqual(headers,['Time','To','Airline','Flight','Codeshare','Terminal','Remarks','Gate']);
  const labels=Array.from(get('#tiAirportFlightRows .fids-row').children,column=>column.dataset.label);
  assert.deepEqual(labels,headers);
  assert.match(get('#tiAirportFlightRows').textContent,/14:53.*SK 903.*DL 1234.*Go to gate.*14–20.*F62/s);
  assert.match(get('#tiAirportBoardMeta').textContent,/Source: Swedavia.*13:30/s);
  assert.doesNotMatch(get('#tiAirportFlightRows').textContent,/FINAL CALL|ON TIME/);
  const mark=get('.fids-carrier-mark');
  const logo=mark.querySelector('img');
  assert.equal(logo.src,'https://inventory.example/sk.svg');
  assert.match(mark.getAttribute('style'),/#00205b/i);
  logo.dispatchEvent(new casing.ownerDocument.defaultView.Event('error'));
  assert.match(logo.src,/static\.wixstatic\.com/);
  assert.equal(mark.classList.contains('is-light-mark'),true);
  logo.dispatchEvent(new casing.ownerDocument.defaultView.Event('error'));
  assert.equal(mark.classList.contains('fallback'),true);
  assert.equal(mark.querySelector('.fids-logo-fallback').hidden,false);
  receive('SKANDI_MASTER_CONFIG',{settings:{language:'SV'}});
  assert.match(get('#tiAirportFlightRows').textContent,/Gå till gate/);
  assert.equal(get('#tiAirportPlaceHeader').textContent,'Till / To');
  const boardRequests=()=>messages.filter(x=>x.type==='TRAVEL_INFO_AIRPORT_FLIGHTS_REQUEST').length;
  get('[data-ti-board-type="arrivals"]').click();
  assert.match(get('#tiAirportFlightRows').textContent,/15:40.*SK 604.*9/s);
  assert.equal(boardRequests(),1);
  assert.equal(get('[data-ti-future-flights]'),null);
  assert.equal(get('.airport-fids-screen #tiFidsAirport').value,'ARN');
  assert.equal(get('.airport-fids-screen input[type="date"]'),null);
  get('[data-airport-tab="overview"]').click();
  get('[data-airport-tab="flight-info"]').click();
  assert.equal(boardRequests(),1);
  assert.deepEqual(errors,[]);
});

test('airport lookup matches a codeshare to the same airport, direction and local travel date',t=>{
  const {w,get,open,receive,messages,errors}=setup(t,{airportFlightLookup:true,airports:[
    {id:'JFK',iata:'JFK',icao:'KJFK',title:'Kennedy Airport',city:'New York',metroCity:'New York',country:'US',
      timezone:'America/New_York',airportMapUrl:'https://www.jfkairport.com/explore-jfk/airport-map'},
    {id:'EWR',iata:'EWR',icao:'KEWR',title:'Newark Airport',city:'Newark',metroCity:'New York',country:'US'}
  ]});
  get('[data-filter="airports"]').click();
  assert.equal(get('.ti-airport-directory-city').textContent,'New York');
  assert.equal(get('.ti-airport-directory-code').textContent,'JFK');
  const search=get('#tiDirectorySearch');
  search.value='KJFK';
  search.dispatchEvent(new w.Event('input',{bubbles:true}));
  assert.doesNotMatch(get('#tiDirectoryList').textContent,/Newark/);
  open('airports','Kennedy Airport');
  assert.equal(get('.ti-guide-links a').hostname,'www.jfkairport.com');
  const form=get('[data-ti-airport-lookup="departures"]');
  form.elements.flightNumber.value='BA 0001';
  form.elements.flightDate.value='2026-12-09';
  form.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
  const lookup=messages.at(-1);
  assert.equal(lookup.type,'TRAVEL_INFO_AIRPORT_LOOKUP_REQUEST');
  assert.equal(lookup.payload.date,'2026-12-09');
  const base={
    flightIata:'AA1',airlineIata:'AA',airlineName:'American Airlines',codeshareFlightIatas:['BA1'],
    status:'unknown',arrival:{iata:'LHR',airport:'London Heathrow'},
    departure:{iata:'JFK',scheduled:'2026-12-10T02:00:00Z',scheduledDateLocal:'2026-12-09',scheduledLocal:'21:00',terminal:'8',gate:'B12'}
  };
  const data={...lookup.payload,status:'ready',meta:{provider:'airlabs',airport:'JFK',boardType:'departures',searchedAt:'2026-12-10T01:15:00Z'},items:[
    base,
    {...base,departure:{...base.departure,iata:'EWR',terminal:'Wrong airport'}},
    {...base,departure:{...base.departure,scheduledDateLocal:'2026-12-10',terminal:'Wrong date'}}
  ]};
  receive('TRAVEL_INFO_AIRPORT_LOOKUP_RESULT',{...data,requestId:'stale'});
  assert.match(get('.ti-airport-flight-result').textContent,/Checking/);
  receive('TRAVEL_INFO_AIRPORT_LOOKUP_RESULT',data);
  const result=get('.ti-airport-flight-result').textContent;
  assert.match(result,/AA 1.*LONDON HEATHROW.*Status unavailable.*Terminal.*8.*Gate.*B12.*21:00.*AirLabs/s);
  assert.doesNotMatch(result,/Wrong airport|Wrong date|ON TIME|BOARDING|FINAL CALL/);
  get('[data-ti-airport-journey="connecting"]').click();
  assert.ok(get('[data-ti-airport-lookup="departures"]'));
  assert.ok(get('[data-ti-airport-lookup="arrivals"]'));
  assert.deepEqual(errors,[]);
});

test('airport lookup keeps booked transfer instructions scoped to the selected trip, airport and day',t=>{
  const {get,receive,messages,errors}=setup(t,{airportFlightLookup:true,airports:[
    {id:'ARN',iata:'ARN',title:'Arlanda'},{id:'JFK',iata:'JFK',title:'Kennedy Airport',timezone:'America/New_York'}
  ]});
  get('#tiTripToggle').click();
  const tripId='00000000-0000-4000-8000-000000000001';
  receive('TRAVEL_INFO_TRIP_RESULT',{ok:true,requestId:messages.at(-1).payload.requestId,trips:[{id:tripId,title:'Trip'}]});
  const selector=get('#tiTripSelect');
  selector.value=tripId;
  selector.dispatchEvent(new selector.ownerDocument.defaultView.Event('change',{bubbles:true}));
  receive('TRAVEL_INFO_TRIP_RESULT',{
    ok:true,requestId:messages.at(-1).payload.requestId,trip:{id:tripId,title:'Trip'},
    air:{status:'confirmed',segments:[{origin:'ARN',destination:'JFK',arrivingAt:'2026-12-09T20:30:00',destinationTerminal:'4',marketingCarrier:'SK',flightNumber:'903'}]},
    components:[
      {arrivalAirportIata:'JFK',serviceDate:'2026-12-09',title:'Booked coach',meetingPoint:'Exit 2',pickupInstructions:'Meet the host.'},
      {arrivalAirportIata:'JFK',serviceDate:'2026-12-10',title:'Different day',meetingPoint:'Wrong'},
      {arrivalAirportIata:'ARN',serviceDate:'2026-12-09',title:'Different airport',meetingPoint:'Wrong'}
    ]
  });
  get('[data-trip-guide="airports"][data-trip-code="JFK"]').click();
  const lookup=messages.find(m=>m.type==='TRAVEL_INFO_AIRPORT_LOOKUP_REQUEST');
  assert.equal(lookup.payload.boardType,'arrivals');
  assert.equal(get('[name="flightNumber"]').value,'SK903');
  receive('TRAVEL_INFO_AIRPORT_LOOKUP_RESULT',{...lookup.payload,status:'unavailable'});
  assert.match(get('.ti-airport-flight-result').textContent,/Booked coach.*Exit 2.*Meet the host/s);
  assert.doesNotMatch(get('.ti-airport-flight-result').textContent,/Different day|Different airport/);
  receive('SKANDI_MASTER_CONFIG',{customerSession:{loggedIn:false}});
  assert.equal(get('.ti-airport-booked-transfer'),null);
  assert.equal(get('[name="flightNumber"]').value,'');
  assert.deepEqual(errors,[]);
});

test('compact landing keeps the directory ahead of journey stages and all travel actions accessible',t=>{
  const {w,get,messages,receive,errors}=setup(t,{
    airlines:[{id:'sas',name:'SAS',iataCode:'SK'}],
    airports:[{id:'arn',name:'Arlanda',iata:'ARN'}],
    helpCenter:{groups:[{id:'before',title:'Before you travel'}],topics:[{id:'passport',title:'Passports',groupId:'before',body:'Travel documents'}]}
  });
  assert.equal(get('#tiHome h1').textContent,'Travel Info');
  assert.equal(get('#tiWorkspace').hidden,true);
  assert.match(get('.ti-welcome').textContent,/Alexandra/);
  get('[data-launch="airlines"]').click();
  assert.equal(get('#tiWorkspace').hidden,false);
  assert.equal(get('#tiDirectorySearch').type,'search');
  get('#tiReturn').click();
  assert.equal(get('#tiWorkspace').hidden,true);
  get('[data-launch="faq"]').click();
  assert.equal(w.document.querySelectorAll('.ti-find-tools button').length,4);
  assert.ok(get('.ti-extra-tools [data-action="assistance"]'));
  assert.ok(get('.ti-extra-tools [data-action="insurance"]'));
  assert.ok(get('#tiFilterTabs').compareDocumentPosition(get('#tiJourney'))&w.Node.DOCUMENT_POSITION_FOLLOWING);
  assert.equal(get('#tiJourney').hidden,false);
  get('[data-filter="airlines"]').click();
  assert.equal(get('#tiJourney').hidden,true);
  assert.match(get('#tiDirectoryList').textContent,/SAS/);
  get('[data-filter="faq"]').click();
  assert.equal(get('#tiJourney').hidden,false);
  assert.match(get('#tiDirectoryList').textContent,/Passports/);
  assert.equal(w.document.querySelectorAll('.ti-my-trip button').length,1);
  get('#tiTripToggle').click();
  assert.equal(get('#tiTripToggle').getAttribute('aria-expanded'),'true');
  const request=messages.findLast(m=>m.type==='TRAVEL_INFO_TRIP_REQUEST');
  assert.ok(request);
  receive('TRAVEL_INFO_TRIP_RESULT',{requestId:request.payload.requestId,ok:false,status:'login-required'});
  assert.equal(get('.ti-trip-manage').hidden,true);
  assert.ok(get('#tiTripContent [data-action="my-trips"]'));
  get('#tiTripClose').click();
  assert.equal(get('#tiTripPanel').hidden,true);
  assert.equal(get('#tiTripToggle').getAttribute('aria-expanded'),'false');
  assert.deepEqual(errors,[]);
});

test('non-Swedavia airport board shares the SKANDI monitor layout, Brandfetch and fallback behavior',t=>{
  const {get,open,receive,messages,errors}=setup(t,{airports:[{id:'JFK',iata:'JFK',title:'John F Kennedy',city:'New York',timezone:'America/New_York'}]});
  open('airports','John F Kennedy');
  get('[data-airport-tab="flight-info"]').click();
  const request=messages.at(-1);
  assert.notEqual(request.payload.includeBoth,true);
  const scheduled=new Date(Date.now()+7200000).toISOString();
  receive('TRAVEL_INFO_AIRPORT_FLIGHTS_RESULT',{
    requestId:request.payload.requestId,meta:{provider:'airlabs'},
    items:[{id:'DL100',flightIata:'DL100',airlineIata:'DL',airlineName:'Delta Air Lines',status:'scheduled',
      airlineBrandfetchLogoUrl:'https://cdn.brandfetch.io/delta.com/w/240/h/80/theme/light/fallback/404/type/logo?c=test',
      airlineLogoUrl:'https://inventory.example/delta.svg',departure:{scheduled,scheduledLocal:'14:00',terminal:'4',gate:'B1'},arrival:{iata:'LHR',city:'London'}}]
  });
  const board=get('.flight-board-shell.airport-fids-screen');
  assert.ok(board);assert.equal(board.dataset.fidsDirection,'departures');
  assert.equal(board.querySelector('#tiAirportScreenCode').textContent,'New York / JFK');
  assert.equal(board.querySelector('.board-footer'),null);
  assert.equal(board.querySelector('.fids-destination').textContent,'LONDON / LHR');
  assert.deepEqual(Array.from(board.querySelectorAll('.board-columns [role="columnheader"]'),c=>c.textContent),['Time','To','Airline','Flight','Codeshare','Terminal','Remarks','Gate']);
  assert.equal(get('[data-ti-future-flights]'),null);
  const mark=get('.fids-carrier-mark'),img=mark.querySelector('img');
  assert.match(img.src,/cdn\.brandfetch\.io\/delta\.com/);
  assert.equal(img.getAttribute('referrerpolicy'),'origin');
  img.dispatchEvent(new board.ownerDocument.defaultView.Event('error'));
  assert.equal(img.src,'https://inventory.example/delta.svg');
  img.dispatchEvent(new board.ownerDocument.defaultView.Event('error'));
  assert.match(img.src,/static\.wixstatic\.com/);
  img.dispatchEvent(new board.ownerDocument.defaultView.Event('error'));
  assert.equal(mark.querySelector('.fids-logo-fallback').hidden,false);
  assert.deepEqual(errors,[]);
});

test('shared FIDS city/code formatter always includes known IATA and resolves ICAO through directory',t=>{
  const {w}=setup(t,{});
  const labels=w.eval(airportFids+'\nJSON.stringify([airportFids.placeLabel({iata:"ARN",airport:"Arlanda"},[{iata:"ARN",city:"Stockholm"}]),airportFids.placeLabel({iata:"LHR",city:"London"}),airportFids.placeLabel({icao:"KJFK"},[{iata:"JFK",icao:"KJFK",city:"New York"}]),airportFids.placeLabel({iata:"ZZZ",airport:"ZZZ"}),airportFids.placeLabel({iata:"CPH",city:"Copenhagen (CPH)"})])');
  assert.deepEqual(JSON.parse(labels),['Stockholm / ARN','LONDON / LHR','New York / JFK','ZZZ','COPENHAGEN / CPH']);
});

test('FIDS-specific artwork wins over Brandfetch and standard logo with full-bleed sizing',async t=>{
  const dom=new JSDOM('<main></main>',{runScripts:'outside-only',url:'https://example.test'});
  t.after(()=>dom.window.close());
  const w=dom.window;
  const markup=w.eval(airportFids+'\n'+`airportFids.carrier({code:"SK",name:"SAS",fidsLogo:"https://example.test/board.png",apiLogo:"https://cdn.brandfetch.io/example.com/logo",logo:"https://example.test/regular.svg"})`);
  const root=w.document.querySelector('main');root.innerHTML=markup;
  const img=root.querySelector('img');
  assert.equal(img.getAttribute('src'),'https://example.test/board.png');
  assert.deepEqual(JSON.parse(img.dataset.fidsLogoQueue),['https://cdn.brandfetch.io/example.com/logo','https://example.test/regular.svg']);
  const css=await fs.readFile(new URL('../skandi-embeds/flight-status/airport-fids.css',import.meta.url),'utf8');
  assert.match(css,/object-fit:cover!important/);
  assert.match(css,/padding:0!important/);
});

test('FIDS airport selector switches the selected airport without requiring a date',t=>{
 const {w,get,open,messages,errors}=setup(t,{airports:[
  {id:'ARN',title:'Stockholm Arlanda Airport',iata:'ARN',city:'Stockholm',logo:'https://assets.example/arn.svg'},
  {id:'JFK',title:'John F. Kennedy International Airport',iata:'JFK',city:'New York',logo:'https://assets.example/jfk.svg'}
 ]});
 open('airports','Stockholm Arlanda Airport');
 get('[data-airport-tab="flight-info"]').click();
 get('[data-ti-board-type="arrivals"]').click();
 const selector=get('.airport-fids-screen #tiFidsAirport');
 assert.ok(selector);
 assert.equal(selector.value,'ARN');
 assert.equal(get('#tiFidsAirportBrand img').getAttribute('src'),'https://assets.example/arn.svg');
 assert.ok(get('#tiFidsAirportBrand').previousElementSibling.classList.contains('airport-board-toggle'));
 assert.equal(get('.airport-fids-screen input[type="date"]'),null);
 selector.value='JFK';
 selector.dispatchEvent(new w.Event('change',{bubbles:true}));
 assert.equal(get('.airport-fids-screen #tiFidsAirport').value,'JFK');
 assert.equal(get('#tiFidsAirportBrand img').getAttribute('src'),'https://assets.example/jfk.svg');
 assert.equal(get('.airport-fids-screen').dataset.fidsDirection,'arrivals');
 const request=messages.filter(x=>x.type==='TRAVEL_INFO_AIRPORT_FLIGHTS_REQUEST').at(-1);
 assert.equal(request.payload.iata,'JFK');
 assert.equal(request.payload.boardType,'arrivals');
 assert.equal(request.payload.date,undefined);
 assert.deepEqual(errors,[]);
});

const journeyAirport={id:'arn',iataCode:'ARN',name:'Arlanda',timezone:'Europe/Stockholm'};
function findJourneyTask({w,get},query){
  const field=get('#tiHeroSearch');
  field.value=query;
  field.dispatchEvent(new w.Event('input',{bubbles:true}));
  const choice=get('[data-search-index]');
  assert.ok(choice,query);
  choice.click();
}

test('one Travel Info search separates station tasks, guide typos and flight numbers',t=>{
  const ui=setup(t,{airportFlightLookup:true,airports:[journeyAirport],articles:[{id:'h',title:'Seaview'}]});
  const {get,w,errors,messages}=ui;
  assert.equal(w.document.querySelectorAll('#tiHome input[type=search]').length,1);
  findJourneyTask(ui,'Seavieww');
  assert.equal(get('#tiDetailMount h1').textContent,'Seaview');
  get('#tiBack').click();
  findJourneyTask(ui,'ARN departures');
  assert.equal(get('#tiAirportPanel-flight-info').hidden,false);
  assert.equal(messages.findLast(m=>m.type==='TRAVEL_INFO_AIRPORT_FLIGHTS_REQUEST').payload.boardType,'departures');
  get('#tiBack').click();
  findJourneyTask(ui,'AS 123');
  assert.ok(get('#tiLookupPicker'));
  assert.equal(messages.filter(m=>m.type==='TRAVEL_INFO_AIRPORT_LOOKUP_REQUEST').length,0);
  get('#tiLookupStation').value='0';
  get('#tiLookupWhen').value='2035-04-01';
  get('#tiLookupPicker').dispatchEvent(new w.Event('submit',{cancelable:true}));
  const lookup=messages.findLast(m=>m.type==='TRAVEL_INFO_AIRPORT_LOOKUP_REQUEST').payload;
  assert.equal(lookup.iata,'ARN');
  assert.equal(lookup.date,'2035-04-01');
  assert.equal('bookingId' in lookup,false);
  assert.deepEqual(errors,[]);
});

function journeyFixture(t){
  const ui=setup(t,{airportFlightLookup:true,hotels:[{id:'fixture-hotel',title:'Test lodge',skandiTransfers:[{id:'transfer1',title:'Optional shuttle'}]}],airports:[journeyAirport,{id:'jfk',iataCode:'JFK',name:'JFK',timezone:'America/New_York'}]});
  const {get,w,receive,messages}=ui;
  Object.defineProperty(w.document,'hidden',{value:false,configurable:true});
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
  w.HTMLDialogElement.prototype.close=function(){this.open=false};
  const reply=data=>receive('TRAVEL_INFO_TRIP_RESULT',{ok:true,requestId:messages.findLast(m=>m.type==='TRAVEL_INFO_TRIP_REQUEST').payload.requestId,...data});
  const trip={id:'fixture-trip',title:'Example holiday'};
  get('#tiTripToggle').click();
  reply({trips:[trip]});
  get('#tiTripSelect').value=trip.id;
  get('#tiTripSelect').dispatchEvent(new w.Event('change'));
  const segment={marketingCarrier:'AS',operatingCarrier:'AS',origin:'ARN',destination:'JFK',originZone:'Europe/Stockholm',destinationZone:'America/New_York',flightNumber:'123',departingAt:'2035-04-01T09:00',arrivingAt:'2035-04-01T15:20'};
  reply({trip,air:{status:'confirmed',segments:[segment,{...segment,origin:'JFK',destination:'ARN',originZone:segment.destinationZone,destinationZone:segment.originZone,flightNumber:'124',departingAt:'2035-04-08T18:20',arrivingAt:'2035-04-09T09:00'}]},
    stay:{status:'confirmed',name:'Seaview'},components:[
      {type:'TRANSFER',title:'Booked shuttle',arrivalAirportIata:'JFK',meetingPoint:'Blue sign',serviceDate:'2035-04-01'},
      {type:'TRANSFER',title:'Other day',arrivalAirportIata:'JFK',meetingPoint:'Red sign',serviceDate:'2035-04-02'},
      {type:'GUIDED_TOUR',title:'City walk'}
    ]});
  return ui;
}
test('journey separates booked activities, matching transfers, return flights and private data',t=>{
  const ui=journeyFixture(t);
  const {get,w,errors,receive}=ui;
  assert.match(get('[data-step=arrival]').textContent,/Blue sign/);
  assert.doesNotMatch(get('[data-step=arrival]').textContent,/Red sign/);
  assert.match(get('[data-plan-service=activities]').textContent,/City walk/);
  assert.doesNotMatch(get('[data-plan-service=transfer]').textContent,/City walk/);
  findJourneyTask(ui,'hotel');
  assert.ok(get('[data-plan-service=hotel]').open);
  get('#tiPlanFlight').value='1';
  get('#tiPlanFlight').dispatchEvent(new w.Event('change'));
  assert.match(get('.ti-plan-heading').textContent,/Return flight/);
  assert.doesNotMatch(get('[data-step=arrival]').textContent,/Blue sign/);
  receive('SKANDI_MASTER_CONFIG',{customerSession:{loggedIn:false}});
  assert.doesNotMatch(w.document.body.textContent,/Example holiday|Seaview|Blue sign|City walk/);
  assert.deepEqual(errors,[]);
});

test('Travel Day rejects stale, mismatched and late provider data and closes on sign-out',t=>{
  const {w,get,messages,receive,errors}=journeyFixture(t);
  const request=()=>messages.findLast(m=>m.type==='TRAVEL_INFO_AIRPORT_LOOKUP_REQUEST').payload;
  const open=()=>{get('[data-plan-action=day]').click();return request()};
  const flight={flightIata:'AS123',status:'scheduled',fidsRemarks:{en:'Go to gate'},departure:{iata:'ARN',gate:'F4',terminal:'5'},arrival:{iata:'JFK'}};
  const respond=(req,age=0,row=flight)=>receive('TRAVEL_INFO_AIRPORT_LOOKUP_RESULT',{...req,status:'ready',items:[row],meta:{provider:'swedavia',date:req.date,providerUpdatedAt:new Date(Date.now()-age).toISOString()}});
  respond(open(),310000);
  assert.doesNotMatch(get('#tiDayStatus').textContent,/F4/);
  get('#tiDayClose').click();
  respond(open(),0,{...flight,arrival:{iata:'LHR'}});
  assert.doesNotMatch(get('#tiDayStatus').textContent,/F4/);
  get('#tiDayClose').click();
  const req=open();
  respond(req);
  assert.match(get('#tiDayStatus').textContent,/Go to gate.*F4/s);
  get('#tiNight').click();
  assert.ok(get('#tiDay').classList.contains('night'));
  get('#tiDaySide').value='arrivals';
  get('#tiDaySide').dispatchEvent(new w.Event('change'));
  const next=request();
  assert.equal(next.iata,'JFK');
  respond(req);
  assert.doesNotMatch(get('#tiDayStatus').textContent,/F4/);
  receive('SKANDI_MASTER_CONFIG',{customerSession:{loggedIn:false}});
  respond(next);
  assert.equal(get('#tiDay'),null);
  assert.equal(get('#tiTripContent').childElementCount,0);
  assert.deepEqual(errors,[]);
});

test('guide walkthroughs only project matching public images and bounded, explicit fields',async()=>{
  const {createContext,runInContext}=await import('node:vm');
  const source=await fs.readFile(new URL('../src/backend/SKANDI_CORE/publicContentInventoryProjection.js',import.meta.url),'utf8');
  const ctx=createContext({inventoryMediaUrl:m=>m.url});
  runInContext(source.replace(/^import .*;$/gm,'').replace(/^export /gm,''),ctx);
  const url='https://example.test/hotel.jpg';
  const asset={role:'ROOM',url,mediaType:'IMAGE'};
  const point={title:'Door',x:12,y:13,mode:'measure',bx:68,by:13,cm:85,private:'omit'};
  const scene={title:'Room',caption:'Entrance',url,private:'omit',points:[point,{...point,x:-4},{...point,cm:0},{...point,by:101},{title:'Desk',x:23,y:23,description:{notes:'omit'}}]};
  const project=(media,view=scene)=>ctx.publicGuideWalk({travelWalk:[view]},media);
  for(const invalid of [{url:url+'2'},{visibility:'PRIVATE'},{active:false},{role:'LOGO'},{customerVisible:false},{mediaType:'VIDEO'}])assert.equal(project([{...asset,...invalid}]).length,0);
  const signed=url+'?token=omit';
  assert.equal(project([{...asset,url:signed}],{...scene,url:signed}).length,0);
  assert.equal(project([asset],{...scene,active:false}).length,0);
  assert.equal(project([]).length,0);
  const [view]=project([asset]);
  assert.equal(view.image,url);
  assert.equal(view.points.length,2);
  assert.equal(view.points[0].walkaround_settings.value,85);
  assert.equal(view.points[1].action,'FOCUS');
  assert.doesNotMatch(JSON.stringify(view),/omit/);
});

test('the header respects the presentation slot and Alexandra receives no raw query',t=>{
  const {get,w,receive,messages,errors}=setup(t,{});
  const hero=get('.ti-hero-media');
  const deliver=(pageKey,ownership)=>receive('SKANDI_PRESENTATION_DATA',{pageKey,mediaSlots:[{slotId:'travel-info-hero',ownership,assetUrl:'https://example.test/holiday.jpg'}]});
  deliver('home','EDITORIAL');
  assert.equal(hero.style.backgroundImage,'');
  deliver('travelInfo','INVENTORY');
  assert.equal(hero.style.backgroundImage,'');
  deliver('travelInfo','EDITORIAL');
  assert.match(hero.style.backgroundImage,/holiday\.jpg/);
  receive('SKANDI_PRESENTATION_DATA',{pageKey:'travelInfo',mediaSlots:[]});
  assert.equal(hero.style.backgroundImage,'');
  get('#tiHeroSearch').value='example-unmatched-term';
  get('#tiHeroSearch').dispatchEvent(new w.Event('input'));
  get('.ti-search-empty button').click();
  assert.ok(messages.some(m=>m.type==='TRAVEL_INFO_OPEN_ALEXANDRA'));
  assert.doesNotMatch(JSON.stringify(messages),/example-unmatched-term/);
  assert.deepEqual(errors,[]);
});

test('legacy product data cannot open a public detail, advertise a transfer or appear in Walkaround',t=>{
  const {get,open,errors}=setup(t,{
    initialSection:'hotels',initialItem:'h',
    hotels:[{id:'h',title:'Test lodge',guideWalk:[{title:'Pool',image:'https://example.test/pool.jpg'}]}],
    airports:[{...journeyAirport,skandiTransfers:[{id:'offer',title:'Optional shuttle'}]}]
  });
  assert.equal(get('#tiDetail h1'),null);
  get('[data-launch="walk"]').click();
  assert.equal(get('[data-open-view]'),null);
  assert.doesNotMatch(get('#tiCollectionResults').textContent,/Test lodge/);
  open('airports','Arlanda');
  assert.doesNotMatch(get('#tiDetailMount').textContent,/Optional shuttle|View transfer guide/);
  assert.deepEqual(errors,[]);
});

test('Saved resolves public guides by category and ID, follows language refresh and drops removed content',t=>{
  const {get,open,receive,w,errors}=setup(t,{
    airports:[{id:'same',title:'Harbour airport'}],
    articles:[{id:'same',title:'Travel documents'}]
  });
  open('airports','Harbour airport');
  get('#tiKeep').click();
  assert.equal(get('#tiKeep').getAttribute('aria-pressed'),'true');
  get('#tiBack').click();
  open('faq','Travel documents');
  assert.equal(get('#tiKeep').getAttribute('aria-pressed'),'false');
  get('#tiKeep').click();
  get('#tiBack').click();
  get('[data-browse="saved"]').click();
  assert.equal(get('#tiSavedCount').textContent,'2');
  assert.equal(w.document.querySelectorAll('[data-open-view]').length,2);
  receive('CUSTOMER_SETTINGS_STATE',{language:'SV'});
  receive('TRAVEL_INFO_DATA',{language:'SV',articles:[],airports:[{id:'same',title:'Hamnflygplatsen'}]});
  assert.equal(get('[data-browse="saved"]').getAttribute('aria-pressed'),'true');
  assert.equal(get('#tiCollectionHeading').textContent,'Sparade guider');
  assert.equal(get('#tiSavedCount').textContent,'1');
  assert.doesNotMatch(get('#tiCollectionResults').textContent,/Travel documents|Harbour airport/);
  get('[data-open-view]').click();
  assert.equal(get('#tiDetail h1').textContent,'Hamnflygplatsen');
  get('#tiKeep').click();
  get('#tiBack').click();
  assert.equal(get('[data-open-view]'),null);
  assert.equal(get('#tiSavedCount').hidden,true);
  assert.equal(w.document.activeElement,get('[data-browse="saved"]'));
  assert.equal(w.localStorage.length+w.sessionStorage.length,0);
  assert.deepEqual(errors,[]);
});

test('Walkaround filters unsafe views, paginates both groups and requests aircraft only on launch',t=>{
  const airports=Array.from({length:26},(_,i)=>({
    id:'h'+i,title:'Coast '+i,city:'Malmö',guideWalk:[{title:'Lobby',image:'https://example.test/lobby.jpg'}]
  }));
  airports.push({id:'bad',title:'Missing',guideWalk:[{image:'javascript:alert(1)'}]});
  const {w,get,errors,messages}=setup(t,{airports,airlines:[{id:'example',name:'Example Air',iataCode:'XA'}]});
  const requests=()=>messages.filter(message=>message.type==='TRAVEL_INFO_REQUEST_AIRCRAFT');
  get('[data-browse="walk"]').click();
  assert.ok(get('[data-view-more]'));
  assert.ok(get('.ti-view-card[data-topic="aircraft"]'));
  assert.equal(requests().length,0);
  get('[data-view-more]').click();
  assert.equal(w.document.querySelectorAll('.ti-view-card').length,27);
  assert.doesNotMatch(get('#tiCollectionResults').textContent,/Missing/);
  const field=get('#tiDirectorySearch');
  const search=value=>{field.value=value;field.dispatchEvent(new w.Event('input'))};
  search('inland');
  assert.ok(get('#tiCollectionResults [role="status"]'));
  search('malmo coast');
  get('.ti-view-card').click();
  assert.ok(get('.ti-place-tour[open]'));
  assert.equal(requests().length,0);
  get('#tiBack').click();
  assert.equal(field.value,'malmo coast');
  search('XA');
  const launcher=get('.ti-view-card[data-topic="aircraft"]');
  launcher.click();
  assert.ok(get('#tiWalkaroundApp[open]'));
  assert.deepEqual(requests().map(m=>m.payload.airlineKey),['example']);
  get('.ti-app-exit').click();
  assert.equal(w.document.activeElement,launcher);
  assert.equal(get('[data-browse="walk"]').getAttribute('aria-pressed'),'true');
  assert.equal(field.value,'XA');
  assert.deepEqual(errors,[]);
});

test('guide shortcuts expand the correct section and search can link to another guide and back',t=>{
  const {w,get,open,errors}=setup(t,{
    helpCenter:{topics:[{id:'h',title:'Before departure',sections:{
      rooms:{body:'Room types here'},facilities:{body:'Courtyard'},policies:{body:'Arrival information'}
    }}]},
    articles:[{id:'t',name:'Boarding passes',meetingPoint:'Front desk'}]
  });
  open('faq','Before departure');
  get('[data-guide-jump="1"]').click();
  const section=get('.ti-reading details[data-guide-section][open]');
  assert.match(section.textContent,/Courtyard/);
  assert.equal(w.document.activeElement,section.querySelector('summary'));
  get('[data-guide-all]').click();
  assert.equal(w.document.querySelectorAll('.ti-reading details[data-guide-section][open]').length,3);
  assert.equal(get('[data-guide-all]').textContent,'Collapse all');
  get('[data-guide-all]').click();
  assert.equal(get('.ti-reading details[open]'),null);
  get('#tiDetailSearch').click();
  get('#tiSearchInput').value='Boarding passes';
  get('#tiSearchInput').dispatchEvent(new w.Event('input'));
  assert.equal(get('#tiWithin').hidden,true);
  get('[data-search-index]').click();
  assert.equal(get('#tiDetail h1').textContent,'Boarding passes');
  get('#tiBack').click();
  assert.equal(get('#tiDetail h1').textContent,'Before departure');
  assert.deepEqual(errors,[]);
});

test('Travel Info keeps cover ownership, empty states and retry behavior in the Walkaround directory',t=>{
  const {get,receive,messages,errors}=setup(t,{});
  const cover=ownership=>receive('SKANDI_PRESENTATION_DATA',{
    pageKey:'travelInfo',mediaSlots:[{slotId:'travel-info-hero',assetUrl:'https://example.test/image.jpg',ownership}]
  });
  cover('MEDIA');
  assert.ok(get('.ti-find.has-cover'));
  cover('INVENTORY');
  assert.equal(get('.ti-find.has-cover'),null);
  get('[data-browse="walk"]').click();
  assert.match(get('#tiCollectionResults').textContent,/No views available/);
  receive('TRAVEL_INFO_ERROR',{});
  assert.match(get('#tiCollectionResults').textContent,/Try again/);
  get('#tiStatus button').click();
  assert.equal(messages.at(-1).type,'TRAVEL_INFO_REFRESH');
  assert.match(get('#tiCollectionResults').textContent,/Loading guides/);
  receive('TRAVEL_INFO_DATA',{airlines:[{id:'air',name:'Example Air',iataCode:'XA'}]});
  assert.match(get('#tiCollectionResults').textContent,/Example Air/);
  assert.deepEqual(errors,[]);
});

test('country groups sort localized names, search across fields and keep the code independent of optional art',t=>{
  const {w,get,errors}=setup(t,{airports:[
    {id:'a',name:'Arlanda',city:'Stockholm',country:'SE',iata:'arn',logo:'https://example.test/station.svg'},
    {id:'b',name:'A station without country',icaoCode:'TEST'},
    {id:'c',name:'Zürich',country:'CH',iata:'ZRH'},
    {id:'d',name:'Helsinki',country:'Finland',iata:'HEL',logo:'javascript:alert(1)'}
  ]});
  get('[data-launch=airports]').click();
  const all=selector=>Array.from(w.document.querySelectorAll(selector),node=>node.textContent);
  assert.deepEqual(all('.ti-airport-country'),['Finland','Sweden','Switzerland','Other airports']);
  assert.deepEqual(all('.ti-airport-directory-code'),['HEL','ARN','ZRH','TEST']);
  assert.equal(get('.ti-airport-directory-code img'),null);
  assert.equal(w.document.querySelectorAll('.ta-watermark img').length,1);
  const field=get('#tiDirectorySearch');
  field.value='Sweden sto';
  field.dispatchEvent(new w.Event('input'));
  assert.deepEqual(all('.ti-airport-directory-code'),['ARN']);
  get('.ta-watermark img').dispatchEvent(new w.Event('error'));
  assert.equal(get('.ta-watermark').hidden,true);
  assert.deepEqual(errors,[]);
});

test('the landing field suggests local matches, handles keyboard selection and offers private chat separately',t=>{
  const {get,w,errors,messages}=setup(t,{airlines:[{id:'sk',name:'Scandinavian Airlines',iata:'SK'}],airports:[{...journeyAirport,country:'SE',city:'Stockholm'}]});
  const input=get('#tiHeroSearch');
  const ask=value=>{input.focus();input.value=value;input.dispatchEvent(new w.Event('input'))};
  const key=key=>input.dispatchEvent(new w.KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));
  ask('What is the baggage allowance for SK?');
  assert.match(get('#tiInlineSearch [data-search-index]').textContent,/Scandinavian Airlines.*Baggage/);
  assert.equal(get('#tiSearchLayer').dataset.open,'false');
  assert.equal(input.getAttribute('aria-expanded'),'true');
  key('Escape');
  assert.equal(input.getAttribute('aria-expanded'),'false');
  ask('Show me departures at ARN');
  assert.match(get('#tiInlineSearch [data-search-index]').textContent,/Arlanda.*Departures/);
  key('Enter');
  assert.equal(get('#tiAirportPanel-flight-info').hidden,false);
  get('#tiBack').click();
  ask('ARN');
  assert.equal(get('#tiInlineSearch .ti-search-copy span').textContent,'Stockholm · Sweden');
  get('#tiAsk').click();
  assert.equal(messages.at(-1).type,'TRAVEL_INFO_OPEN_ALEXANDRA');
  assert.doesNotMatch(JSON.stringify(messages.at(-1)),/ARN/);
  assert.deepEqual(errors,[]);
});

test('airlines use the full logo, retain accessible names and recover from missing artwork',t=>{
  const {get,w,errors}=setup(t,{airlines:[{id:'sk',name:'SAS',iata:'SK',logoIcon:'https://example.test/icon.svg',
    logo:'https://example.test/wordmark.svg',logoDarkUrl:'https://example.test/dark.svg'}]});
  get('[data-launch=airlines]').click();
  const button=get('.ti-carrier');
  assert.equal(button.getAttribute('aria-label'),'Open SAS');
  assert.equal(button.querySelector('img').src,'https://example.test/wordmark.svg');
  assert.equal(button.querySelector('source').media,'(prefers-color-scheme: dark)');
  const fallback=button.querySelector('.ti-carrier-fallback');
  assert.equal(fallback.hidden,true);
  button.querySelector('img').dispatchEvent(new w.Event('error'));
  assert.equal(fallback.hidden,false);
  assert.equal(fallback.textContent,'SAS');
  assert.deepEqual(errors,[]);
});
