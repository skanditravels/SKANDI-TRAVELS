import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
const {JSDOM}=createRequire(new URL('../scripts/package.json',import.meta.url))('jsdom');
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const dir='altea-embeds/altea-reservations/';
const file='skandi-altea-reservations';
function desk(t){
  const outer=new JSDOM('<iframe></iframe>',{url:'https://example.com',runScripts:'outside-only',pretendToBeVisual:true});
  t.after(()=>outer.window.close());
  const w=outer.window.frames[0],d=w.document,sent=[],errors=[];
  w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};
  outer.window.postMessage=m=>sent.push(m);
  w.addEventListener('error',e=>errors.push(e.error));
  d.open();d.write(read(dir+file+'.html'));d.close();
  const source=[...d.querySelectorAll('script[src]')].map(s=>s.getAttribute('src')).filter(s=>s.startsWith(file)).map(s=>read(dir+s)).join('\n');
  w.eval('(()=>{\n'+source+'\nwindow.api={state,post,loadSession,createNewSession,closeSession,render,navigate,recordedTotals};})();');
  t.after(()=>assert.deepEqual(errors,[]));
  const reply=(requestId,type,payload)=>w.dispatchEvent(new w.MessageEvent('message',{source:outer.window,data:{source:'SKANDI_WIX_PARENT',requestId,type,payload}}));
  const command=value=>{
    const form=d.querySelector('[data-res-form="cmd"]');form.elements.cmd.value=value;
    form.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
  };
  return {...w.api,sent,reply,d,w,command};
}
test('Reservations ignores obsolete hotel results and keeps background and closed tabs isolated',t=>{
  const {state,post,reply,createNewSession,loadSession,closeSession}=desk(t);
  const first=createNewSession('hotels');
  const old=post('DUFFEL_SEARCH_STAYS'),current=post('DUFFEL_SEARCH_STAYS');
  const hotels=(id,name)=>reply(id,'DUFFEL_STAYS_RESULT',{items:[{name}]});
  hotels(old,'stale');
  assert.equal(state.stayResults.length,0);
  const second=createNewSession('hotels');
  hotels(current,'Stockholm');
  assert.equal(state.activeSessionId,second);
  assert.equal(state.stayResults?.length||0,0);
  loadSession(first);
  assert.equal(state.stayResults[0].name,'Stockholm');
  const late=post('DUFFEL_SEARCH_STAYS');
  closeSession(first);
  assert.equal(state.sessions[first],undefined);
  hotels(late,'closed');
  assert.equal(state.stayResults?.length||0,0);
});
test('Workspace counts the recorded price once and drafts locally with schedule evidence',t=>{
  const {state,createNewSession,render,sent,d,w,recordedTotals}=desk(t);
  createNewSession('booking');
  state.alteaWorkspace={booking:{id:'one',bookingReference:'ABC123',currency:'SEK',totalAmount:2000,payload:{scheduleChanged:true}},components:[{totalAmount:2000,currency:'SEK'}],passengers:[],segments:[],history:[],documents:[]};
  render();
  assert.match(recordedTotals(state.alteaWorkspace).replace(/\D/g,''),/^2000/);
  assert.equal(recordedTotals({booking:{totalAmount:5}}),'Unpriced');
  d.querySelector('[data-key="plan"]').click();
  assert.ok(d.querySelector('#res-body').textContent.trim());
  d.querySelector('[data-key="assistant"]').click();
  const ask=d.querySelector('[data-res-form="ask"]'),before=sent.length;
  ask.elements.question.value='Draft in Swedish';
  ask.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
  assert.match(d.querySelector('.res-reply').textContent,/Flygbolaget/);
  assert.equal(sent.length,before);
});
test('Queue navigation, explicit errors and RT retrieval use the existing staff bridge',t=>{
  const {sent,d,command,reply}=desk(t);
  command('QT');
  const q=sent.find(m=>m.payload?.command==='QUEUE');
  assert.equal(q.source,'SKANDI_DUFFEL_RESERVATIONS');
  reply(q.requestId,'ALTEA_ERROR',{message:'Shared workspace unavailable'});
  assert.match(d.querySelector('#res-body').textContent,/Shared workspace unavailable/);
  command('rt abc123');
  assert.equal(sent.find(m=>m.type==='ALTEA_GET_BOOKING').payload.bookingReference,'ABC123');
});
test('Manual seat and quick assignment use the same explicit exit-row consent',()=>{
  const controls=read(dir+file+'.part-05.js');
  const run=new Function('window',controls.slice(controls.indexOf('function disclosureText'),controls.indexOf('function selectSeat('))+';return confirmExitSeats')({confirm:()=>false});
  assert.equal(run([{el:{name:'exit row'}}]),false);
  assert.equal(run([{el:{name:'standard'}}]),true);
  assert.match(controls,/if\(!confirmExitSeats\(\[\{el,passengerId\}\]\)\)return false/);
  assert.match(controls,/if\(!confirmExitSeats\(proposed\)\)return/);
});
test('Work requests derive identity and permissions server side and protect Finance Control',async()=>{
  const src=read('src/backend/SKANDI_CORE/reservationWork.js').replace(/^import .*$/gm,'').replace('export async','async');
  const id='00000000-0000-4000-a000-000000000001';
  let rpc,write;
  const run=new Function('requireReservationsAccessCore','restRequest','rpcRequest',src+';return reservationWorkCore')(
    async opt=>{write=opt.write;return {profile:{id},apps:[]}},()=>assert.fail('no finance reads'),async input=>{rpc=input.body;return {ok:true}});
  await assert.rejects(run({command:'FINANCE',bookingId:id,apps:[{id:'finance-control'}]}),/FINANCE_ACCESS_DENIED/);
  await assert.rejects(run({command:'SPLIT',bookingId:id,passengers:['foreign']}),/INVALID_PARTY/);
  await run({command:'TASK',taskId:id,bookingId:id,actor:'forged',supervisor:true});
  assert.equal(write,true);
  assert.equal(rpc.p_actor,id);assert.equal(rpc.p_data.supervisor,false);
});

test('Agent desk loads without the supplier facade and rejects unauthenticated and read-only writes', async()=>{
  const id='00000000-0000-4000-a000-000000000001';
  let staff={},calls=0;
  const build=(path,env,name)=>{
    const code=read('src/backend/SKANDI_CORE/'+path+'.js').replace(/^import .*$/gm,'').replace(/^export /gm,'');
    return new Function(...Object.keys(env),code+'\nreturn '+name)(...Object.values(env));
  };
  const guard=build('reservationAccess',{getStaffPortalSessionCore:async()=>staff},'requireReservationsAccessCore');
  const reservationWorkCore=build('reservationWork',{requireReservationsAccessCore:guard,
    restRequest:()=>assert.fail('unexpected read'),rpcRequest:async({body})=>{
      calls++;assert.equal(body.p_actor,id);return {items:[]};
    }},'reservationWorkCore');
  const run=build('reservationDesk.web',{reservationWorkCore,Permissions:{SiteMember:'member'},
    webMethod:(permission,fn)=>{assert.equal(permission,'member');return fn}},'handleReservationWork');
  assert.equal((await run({command:'QUEUE'})).payload.code,'AUTH_REQUIRED');
  staff={loggedIn:true,authorized:true,profile:{id}};
  assert.equal((await run({command:'QUEUE'})).payload.code,'ALTEA_ACCESS_DENIED');
  Object.assign(staff,{permissionPreset:'read-only',permissionKeys:['altea']});
  assert.equal((await run({command:'SWEEP'})).payload.code,'ALTEA_WRITE_ACCESS_DENIED');
  assert.equal(calls,0);
  assert.equal((await run({command:'QUEUE'})).responseType,'ALTEA_AGENT_RESULT');
  assert.equal(calls,1);
  const page=read('src/pages/Reservations.ly2n8.js');
  const routes=new Function('handleReservationWork','handleReservationsAction',page.slice(page.indexOf('async function dispatchAction'),page.indexOf('$w.onReady'))+';return dispatchAction');
  const route=routes(run,async()=>{throw new Error('MODULE_LOAD_ERROR')});
  assert.equal((await route('ALTEA_AGENT_WORK',{command:'QUEUE'})).responseType,'ALTEA_AGENT_RESULT');
  assert.equal(calls,2);
  await assert.rejects(route('ALTEA_GENERATE_DOCUMENT',{}),/MODULE_LOAD_ERROR/);
  for(const file of ['reservationDesk.web','reservationAccess','reservationWork']){
    assert.doesNotMatch(read('src/backend/SKANDI_CORE/'+file+'.js'),/from ["'][^"']*\/(?:reservations|duffelAir|bookingDocuments|atbTicket)["']/);
  }
});

test('Only a matching ledger response connects the desk, including a verified empty ledger',t=>{
  const {reply,sent,state,d,navigate}=desk(t);
  const ledger=sent.find(m=>m.type==='ALTEA_SEARCH_BOOKINGS');
  assert.ok(ledger);
  for(const type of ['SKANDI_MASTER_CONFIG','ALTEA_HEADER_STATE','ALTEA_FOOTER_STATE','DUFFEL_PROGRESS'])
    reply('other',type,{connected:true});
  assert.equal(state.bridgeConnected,false);
  reply('','DUFFEL_PARENT_READY',{independentLedger:true});
  reply(ledger.requestId,'ALTEA_LEDGER_PROGRESS',{});
  reply('other','ALTEA_BOOKINGS_RESULT',{ok:true,bookings:[{id:'wrong'}]});
  reply('other','DUFFEL_BOOTSTRAP_RESULT',{orders:[]});
  assert.equal(state.bridgeConnected,true);
  assert.equal(state.connected,false);
  assert.equal(sent.filter(m=>m.type==='ALTEA_SEARCH_BOOKINGS').length,1);
  assert.equal(sent.some(m=>m.type==='DUFFEL_APP_READY'),false);
  navigate('orders');
  assert.doesNotMatch(d.querySelector('#alteaBookingsTable').textContent,/No reservations/);
  reply(ledger.requestId,'ALTEA_BOOKINGS_RESULT',{ok:true,bookings:[],session:{profile:{id:'a'},permissionPreset:'read-only'}});
  assert.equal(state.connected,true);
  assert.equal(state.agentKey,'a');
  assert.equal(state.canWriteWork,false);
  assert.match(d.querySelector('#alteaBookingsTable').textContent,/No reservations found/);
  const chrome=sent.filter(m=>m.type==='ALTEA_SYSTEM_CONTEXT').at(-1);
  assert.equal(chrome.payload.connected,true);
  assert.deepEqual(Object.keys(chrome.payload).sort(),['connected','systemMessage']);
  assert.equal(sent.filter(m=>m.type==='DUFFEL_APP_READY').length,1);
  assert.equal(sent.find(m=>m.type==='ALTEA_UNIFIED_BOOTSTRAP').payload.servicesOnly,true);
});
test('Inventory and supplier failures leave real bookings accessible and retry services only',t=>{
  const {sent,d,state,reply,navigate}=desk(t);
  const message=type=>sent.filter(m=>m.type===type).at(-1);
  reply(message('ALTEA_SEARCH_BOOKINGS').requestId,'ALTEA_BOOKINGS_RESULT',{
    ok:true,bookings:[{id:'file',bookingReference:'SAMPLE1',currency:'USD'}]});
  reply(message('ALTEA_UNIFIED_BOOTSTRAP').requestId,'ALTEA_ERROR',{code:'MODULE_LOAD_ERROR'});
  reply(message('DUFFEL_APP_READY').requestId,'DUFFEL_ERROR',{code:'SUPPLIER_FAILED'});
  navigate('orders');
  const status=()=>d.querySelector('#reservationHealth').textContent;
  assert.match(status(),/connected.*Unavailable.*inventory.*supplier orders/);
  assert.match(d.querySelector('#alteaBookingsTable').textContent,/SAMPLE1/);
  d.querySelector('#reservationHealth button').click();
  assert.equal(sent.filter(m=>m.type==='ALTEA_SEARCH_BOOKINGS').length,1);
  reply(message('DUFFEL_APP_READY').requestId,'DUFFEL_BOOTSTRAP_RESULT',{orders:[]});
  reply(message('ALTEA_UNIFIED_BOOTSTRAP').requestId,'ALTEA_UNIFIED_BOOTSTRAP_RESULT',{
    bookings:[],requirements:[],inventory:[],transferDepartures:[],session:{profile:{id:'a'}}});
  assert.equal(state.connected,true);
  assert.equal(state.alteaBookings[0].id,'file');
  assert.doesNotMatch(status(),/Unavailable/);
  assert.equal(state.busyCount,0);
});
test('Desk rejects incomplete replies and stale searches and clears results on access denial',t=>{
  const {sent,reply,state,navigate,d}=desk(t);
  const latest=()=>sent.filter(m=>m.type==='ALTEA_SEARCH_BOOKINGS').at(-1).requestId;
  const health=()=>d.querySelector('#reservationHealth');
  reply(latest(),'ALTEA_BOOKINGS_RESULT',{ok:true});
  assert.match(health().textContent,/incomplete/);
  health().querySelector('button').click();
  reply(latest(),'ALTEA_ERROR',{code:'MODULE_LOAD_ERROR'});
  assert.match(health().textContent,/MODULE_LOAD_ERROR/);
  health().querySelector('button').click();
  reply(latest(),'ALTEA_BOOKINGS_RESULT',{ok:true,bookings:[]});
  navigate('orders');
  const search=value=>{
    d.querySelector('#alteaBookingSearch').value=value;
    d.querySelector('[data-action="search-altea-bookings"]').click();
    return latest();
  };
  const a=search('OLD'),b=search('NEW');
  const success=id=>({ok:true,bookings:[{id,bookingReference:id,currency:'SEK'}]});
  reply(b,'ALTEA_BOOKINGS_RESULT',success('NEW'));
  reply(a,'ALTEA_BOOKINGS_RESULT',success('OLD'));
  reply(sent.find(m=>m.type==='ALTEA_UNIFIED_BOOTSTRAP').requestId,'ALTEA_UNIFIED_BOOTSTRAP_RESULT',
    {inventory:[],bookings:[{id:'old'}],requirements:[],transferDepartures:[]});
  assert.equal(state.alteaBookings[0].id,'NEW');
  assert.equal(d.querySelector('#alteaBookingSearch').value,'NEW');
  reply(search('NEXT'),'ALTEA_ERROR',{code:'LEDGER_READ_FAILED'});
  assert.equal(state.connected,false);
  assert.match(health().textContent,/last successful result/);
  assert.equal(state.alteaBookings[0].id,'NEW');
  reply(search('NEW'),'ALTEA_ERROR',{code:'ALTEA_ACCESS_DENIED'});
  assert.equal(state.alteaBookings.length,0);
  assert.doesNotMatch(d.querySelector('#alteaBookingsTable').textContent,/NEW/);
  assert.match(health().textContent,/access/);
});
test('A silent page or a lost response gets one automatic read retry, never a write',t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const {sent,reply,d,state}=desk(t);
  const reads=()=>sent.filter(m=>m.type==='ALTEA_SEARCH_BOOKINGS');
  reply('','SKANDI_MASTER_CONFIG',{staff:{authorized:true}});
  t.mock.timers.tick(12001);
  assert.equal(reads().length,2);
  reply(reads()[0].requestId,'ALTEA_BOOKINGS_RESULT',{ok:true,bookings:[]});
  assert.equal(state.connected,false);
  reply(reads()[1].requestId,'ALTEA_LEDGER_PROGRESS',{});
  t.mock.timers.tick(30000);
  assert.match(d.querySelector('#reservationHealth').textContent,/timed out.*Retry connection/);
  assert.equal(reads().length,2);
  assert.equal(sent.some(m=>m.type==='ALTEA_AGENT_WORK'),false);
  d.querySelector('#reservationHealth button').click();
  reply(reads()[2].requestId,'ALTEA_BOOKINGS_RESULT',{ok:true,bookings:[]});
  assert.equal(state.connected,true);
  t.mock.timers.tick(21000);
  assert.match(d.querySelector('#reservationHealth').textContent,/connected.*Unavailable/);
  assert.equal(state.busyCount,0);
});

test('The reported module error identifies an older Wix controller and retry leaves healthy orders alone',t=>{
  const {sent,d,reply,state}=desk(t);
  const get=type=>sent.filter(m=>m.type===type);
  const answer=(type,response,data)=>reply(get(type).at(-1).requestId,response,data);
  answer('ALTEA_SEARCH_BOOKINGS','ALTEA_LEDGER_PROGRESS',{});
  answer('ALTEA_SEARCH_BOOKINGS','ALTEA_BOOKINGS_RESULT',{ok:true,bookings:[]});
  answer('DUFFEL_APP_READY','DUFFEL_BOOTSTRAP_RESULT',{orders:[]});
  answer('ALTEA_UNIFIED_BOOTSTRAP','ALTEA_ERROR',{code:'MODULE_LOAD_ERROR'});
  const health=()=>d.querySelector('#reservationHealth');
  assert.match(health().textContent,/Reservations connected.*MODULE_LOAD_ERROR.*previous Wix Reservations controller/);
  health().querySelector('button').click();
  assert.equal(get('DUFFEL_APP_READY').length,1);
  assert.equal(get('ALTEA_SEARCH_BOOKINGS').length,1);
  assert.equal(get('ALTEA_UNIFIED_BOOTSTRAP').length,2);
  answer('ALTEA_UNIFIED_BOOTSTRAP','ALTEA_UNIFIED_BOOTSTRAP_RESULT',{inventory:[],transferDepartures:[],requirements:[]});
  assert.equal(state.connected,true);
  assert.doesNotMatch(health().textContent,/previous|Unavailable/);
});

test('An updated Wix controller reports the affected service and retries only that service',t=>{
  const {sent,d,reply}=desk(t);
  const get=type=>sent.filter(m=>m.type===type);
  const answer=(type,response,data)=>reply(get(type).at(-1).requestId,response,data);
  answer('ALTEA_SEARCH_BOOKINGS','ALTEA_LEDGER_PROGRESS',{independentServiceReads:true});
  answer('ALTEA_SEARCH_BOOKINGS','ALTEA_BOOKINGS_RESULT',{ok:true,bookings:[]});
  answer('ALTEA_UNIFIED_BOOTSTRAP','ALTEA_UNIFIED_BOOTSTRAP_RESULT',{inventory:[],transferDepartures:[],requirements:[]});
  answer('DUFFEL_APP_READY','DUFFEL_ERROR',{code:'MODULE_LOAD_ERROR'});
  const health=d.querySelector('#reservationHealth');
  assert.match(health.textContent,/supplier orders.*MODULE_LOAD_ERROR/);
  assert.doesNotMatch(health.textContent,/previous|inventory|transfers/);
  health.querySelector('button').click();
  assert.equal(get('DUFFEL_APP_READY').length,2);
  assert.equal(get('ALTEA_UNIFIED_BOOTSTRAP').length,1);
});
