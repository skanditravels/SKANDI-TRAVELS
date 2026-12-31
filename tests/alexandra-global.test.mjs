import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { createRequire } from 'node:module';
import test from 'node:test';
import vm from 'node:vm';
import { getSiteRoute, isSafeInternalRoute, normalizeSitePath, resolveBuildRoute, PAGE_BUILD_INTEGRATIONS, SITE_MAP, APP_ROUTES } from '../src/public/siteMap.js';

const require = createRequire(new URL('../scripts/package.json', import.meta.url));
const { parse } = require('acorn');
const { JSDOM } = require('jsdom');
const source = await fs.readFile(new URL('../src/public/alexandraGlobalBridge.js', import.meta.url), 'utf8');
const browserSource = await fs.readFile(new URL('../skandi-embeds/global/alexandra/skandi-alexandra-chat.js', import.meta.url), 'utf8');
const browserMarkup = await fs.readFile(new URL('../skandi-embeds/global/alexandra/skandi-alexandra-chat.html', import.meta.url), 'utf8');
const imports = parse(source, { ecmaVersion: 'latest', sourceType: 'module' }).body.filter(node => node.type === 'ImportDeclaration');
let code = source;
for (const node of imports.reverse()) code = code.slice(0, node.start) + code.slice(node.end);
code = code.replace(/^export /gm, '') + '\n({ bindAlexandraGlobal });';

async function publicModule(name, deps, exports) {
  let source = await fs.readFile(new URL('../src/public/' + name + '.js', import.meta.url), 'utf8');
  const imports = parse(source, { ecmaVersion:'latest',sourceType:'module' }).body.filter(n=>n.type==='ImportDeclaration');
  for (const item of imports.reverse()) source = source.slice(0,item.start) + source.slice(item.end);
  return vm.runInNewContext(source.replace(/^export /gm, '') + '\n({' + exports + '})', { ...deps, URLSearchParams });
}
const media = await publicModule('inventoryMedia', {}, 'inventoryCardImage,inventoryMediaUrl');
const geography = await publicModule('destinationContent', { ...media,SITE_MAP,APP_ROUTES }, 'createDestinationContent');
const hotels = await publicModule('alexandraHotels', { ...media,...geography }, 'alexandraHotels');
const travel = await publicModule('alexandraTravelSearch', {}, 'matchTravelInfo,travelText,travelLanguage');

const storageKey = 'skandi_alexandra_livekit_chat_v12';
const greetingKey = 'skandi_alexandra_greeting_seen';
const fakeRoom = { sessionId:'session-1', roomName:'room-1', url:'wss://example.test', token:'only-in-memory', resumeTicket:'slot-proof' };
const tick = () => new Promise(resolve => setImmediate(resolve));

function fakeEmbed(parentType = '$w.Section') {
  const sent = [], classes = new Set();
  let receive, visible = false;
  return {
    sent, classes, get visible() { return visible; },
    show() { visible = true; },
    hide() { visible = false; },
    parent: { type: parentType, customClassList: { add: key => classes.add(key), remove: key => classes.delete(key) } },
    onMessage(handler) { assert.equal(receive, undefined, 'only one listener per widget'); receive = handler; },
    postMessage(data) { sent.push(data); },
    receive(type, payload = {}, instance = 'widget-1') { return receive({ data: { source:'SKANDI_SUPPORT_CHAT', type, payload:{ instance, ...payload } } }); }
  };
}

function controller({ store = new Map(), panel = fakeEmbed(), initialPath = '/flights', start, human, create, getCase, reply, startAgent, askAgent, verifyHandshake, catalog, info } = {}) {
  const requests = [], paths = [];
  const timers = new Map();
  let timerId = 0;
  let member = 'member-one';
  const api = vm.runInNewContext(code, {
    setTimeout: callback => { timers.set(++timerId, callback); return timerId; },
    clearTimeout: id => timers.delete(id),
    session: { getItem: key => store.get(key), setItem: (key, value) => store.set(key, value), removeItem: key => store.delete(key) },
    currentMember: { getMember: async () => member && { _id: member } },
    SITE_MAP, PAGE_BUILD_INTEGRATIONS, getSiteRoute, isSafeInternalRoute, normalizeSitePath, resolveBuildRoute, console,
    startAlexandraLiveKitSession: async input => { requests.push(input); return start ? start(input) : { ok:true, session:fakeRoom }; },
    ...hotels, ...travel, getDestinationFlowCatalog:catalog, getPublicTravelInfoPayload:info,
    startAlexandraChatSession: startAgent,
    sendAlexandraAgentMessage: askAgent,
    getCustomerSupportBootstrap: async () => ({ workflows: [] }),
    createCustomerSupportCase: create,
    addCustomerLiveSupportMessage: reply,
    getCustomerSupportCase: getCase || (async () => ({ livekitSession: { ...fakeRoom, roomName:'support-room' } })),
    requestCustomerHumanHandoff: async () => human || { caseId:'case-1', status:'queued' }
  });
  const options = { wixSelector: id => id === '#skandiAlexandraGlobalEmbed' && panel, enabled: () => true, navigate: path => paths.push(path), settings: () => ({ locale:'sv-SE', currency:'SEK' }), initialPath, verifyHandshake };
  const bridge = api.bindAlexandraGlobal(options);
  return {
    bridge, panel, requests, store, paths, options, timers,
    showScheduledGreeting() {
      for (const [id, callback] of [...timers]) {
        timers.delete(id);
        callback();
      }
    },
    bind:api.bindAlexandraGlobal, memberAs: value => { member = value; }
  };
}

test('every public page uses the existing chat host and one dispatch, including Booking and native commerce', async () => {
  const { panel, requests, bridge, store, bind, options } = controller();
  await panel.receive('SUPPORT_CHAT_READY');
  assert.equal(panel.visible, true);
  await panel.receive('SUPPORT_CHAT_START_ALEXANDRA');
  await panel.receive('SUPPORT_CHAT_SNAPSHOT', { messages:[{ role:'assistant', content:'Your itinerary' }], draft:'Work in progress' });
  assert.equal(requests.length, 1);
  assert.equal(requests[0].pagePath, '/flights');
  assert.equal(requests[0].currency, 'SEK');
  assert.ok(panel.classes.has('skandi-alexandra-host-open'));
  assert.equal(store.get(storageKey).includes(fakeRoom.token), false);
  assert.equal(store.get(storageKey).includes(fakeRoom.resumeTicket), true);
  for (const path of ['/travel-info', '/booking', '/the-store', '/help', '/the-store/store-checkout']) {
    assert.equal(bind({ ...options, initialPath:path }), bridge);
    await panel.receive('SUPPORT_CHAT_READY');
    assert.equal(panel.visible, true);
    assert.ok(panel.classes.has('skandi-alexandra-host-open'));
  }
  assert.equal(requests.length, 1);
  assert.equal(panel.sent.filter(message => message.type === 'SUPPORT_CHAT_OPEN').length, 1);
  assert.equal(panel.sent.some(message => message.type === 'SUPPORT_CHAT_FORCE_CLOSE'), false);
});

test('a fresh Wix document restores the draft and rejoins the original chat before another dispatch', async () => {
  const first = controller();
  await first.panel.receive('SUPPORT_CHAT_READY');
  await first.panel.receive('SUPPORT_CHAT_START_ALEXANDRA');
  await first.panel.receive('SUPPORT_CHAT_SNAPSHOT', { messages:[{role:'user',content:'Confirm my plans'}], draft:'And the hotel?' });
  const next = controller({ store:first.store, initialPath:'/the-store' });
  await next.panel.receive('SUPPORT_CHAT_READY', {}, 'widget-2');
  const hydrated = next.panel.sent.find(message => message.type === 'SUPPORT_CHAT_RESTORE');
  assert.equal(hydrated.payload.open, true);
  assert.equal(hydrated.payload.messages[0].content, 'Confirm my plans');
  assert.equal(hydrated.payload.draft, 'And the hotel?');
  assert.equal(next.requests.length, 1);
  assert.equal(next.requests[0].resumeTicket, fakeRoom.resumeTicket);
  const resumed = next.panel.sent.find(message => message.type === 'SUPPORT_CHAT_OPEN');
  assert.equal(resumed.payload.alexandraSession.roomName, fakeRoom.roomName);
  assert.equal(resumed.payload.alexandraSession.resumeTicket, undefined);
});

test('replacing the global frame reconnects a minimized conversation without expanding it', async () => {
  const { panel, requests } = controller();
  await panel.receive('SUPPORT_CHAT_READY');
  await panel.receive('SUPPORT_CHAT_START_ALEXANDRA');
  await panel.receive('SUPPORT_CHAT_PANEL_CLOSE');
  await panel.receive('SUPPORT_CHAT_READY', {}, 'widget-2');
  assert.equal(requests.length, 2);
  assert.equal(requests[1].resumeTicket, fakeRoom.resumeTicket);
  assert.equal(panel.sent.filter(m => m.type === 'SUPPORT_CHAT_OPEN').at(-1).payload.open, false);
  assert.equal(panel.classes.has('skandi-alexandra-host-open'), false);
});

test('the host layout is applied to a Wix Section without restyling the enclosing page', async () => {
  const panel = fakeEmbed('$w.Page');
  const { bridge } = controller({ panel });
  await panel.receive('SUPPORT_CHAT_READY');
  await bridge.open();
  assert.equal(panel.visible, true);
  assert.equal(panel.classes.size, 0);
});

test('the Help Center opens the global chat and ignores a second iframe announcing itself', async () => {
  const { bridge, panel, requests } = controller({initialPath:'/help'});
  await panel.receive('SUPPORT_CHAT_READY');
  const inline = fakeEmbed();
  await bridge.handleSupportMessage(inline, { source:'SKANDI_SUPPORT_CHAT', type:'SUPPORT_CHAT_READY', payload:{ instance:'inline' } });
  assert.ok(inline.sent.some(m => m.type === 'SUPPORT_CHAT_HOST_STATE' && !m.payload.active));
  await bridge.open();
  assert.equal(requests.length, 1);
  assert.ok(panel.sent.some(m => m.type === 'SUPPORT_CHAT_OPEN'));
  assert.equal(inline.sent.some(m => m.type === 'SUPPORT_CHAT_OPEN'), false);
});

test('the checkout, order confirmation and profile receivers restore the same chat when a Wix section is unavailable', async () => {
  const first = controller();
  await first.panel.receive('SUPPORT_CHAT_READY');
  await first.panel.receive('SUPPORT_CHAT_START_ALEXANDRA');
  await first.panel.receive('SUPPORT_CHAT_SNAPSHOT', { draft:'Checkout support question' });
  for (const key of ['storeCheckout', 'storeConfirmation', 'myProfile']) {
    const next = controller({ panel:null, initialPath:getSiteRoute(key), store:first.store });
    const candidate = { ...fakeEmbed(), id:PAGE_BUILD_INTEGRATIONS[key].embedIds[0].slice(1) };
    const message = { source:'SKANDI_SUPPORT_CHAT', type:'SUPPORT_CHAT_READY', payload:{ instance:key } };
    assert.equal(await next.bridge.handlePageChatMessage({ ...candidate, id:'someOtherEmbed' }, message), false);
    assert.equal(await next.bridge.handlePageChatMessage(candidate, { ...message, type:'SUPPORT_CHAT_SNAPSHOT' }), true);
    assert.equal(next.requests.length, 0);
    assert.equal(await next.bridge.handlePageChatMessage(candidate, message), true);
    const restored = candidate.sent.find(m => m.type === 'SUPPORT_CHAT_RESTORE');
    assert.equal(restored.payload.draft, 'Checkout support question');
    assert.equal(restored.payload.open, true);
    assert.equal(next.requests[0].resumeTicket, fakeRoom.resumeTicket);
  }
});

test('duplicate ready messages, navigation, and a reload can only show one greeting per tab session', async () => {
  const first = controller();
  const greet = { greetingSupported: true };
  await first.panel.receive('SUPPORT_CHAT_READY', greet);
  await first.panel.receive('SUPPORT_CHAT_READY', greet);
  assert.equal(first.timers.size, 1);
  first.bridge.onRouteChange('/travel-info');
  assert.equal(first.timers.size, 0);
  await first.panel.receive('SUPPORT_CHAT_READY', greet);
  first.showScheduledGreeting();
  assert.equal(first.store.get(greetingKey), '1');
  assert.equal(first.panel.sent.at(-1).payload.greeting, true);
  assert.ok(first.panel.classes.has('skandi-alexandra-host-greeting'));
  assert.equal(first.requests.length, 0);
  await first.panel.receive('SUPPORT_CHAT_GREETING_DISMISS');
  assert.equal(first.panel.sent.at(-1).payload.greeting, false);
  assert.equal(first.panel.classes.has('skandi-alexandra-host-greeting'), false);
  first.bridge.onRouteChange('/booking');
  await first.panel.receive('SUPPORT_CHAT_READY', greet, 'widget-2');
  assert.equal(first.timers.size, 0);
  const reloaded = controller({store:first.store});
  await reloaded.panel.receive('SUPPORT_CHAT_READY', greet);
  assert.equal(reloaded.timers.size, 0);

  const newTab = controller();
  await newTab.panel.receive('SUPPORT_CHAT_READY', greet);
  newTab.showScheduledGreeting();
  assert.equal(newTab.panel.sent.at(-1).payload.greeting, true);
  newTab.bridge.onRouteChange('/about');
  assert.equal(newTab.panel.classes.has('skandi-alexandra-host-greeting'), false);
  await newTab.panel.receive('SUPPORT_CHAT_READY', greet, 'widget-3');
  assert.equal(newTab.timers.size, 0);
});

test('opening Alexandra early consumes the greeting without showing it after minimizing', async () => {
  const first = controller();
  await first.panel.receive('SUPPORT_CHAT_READY', { greetingSupported: true });
  await first.panel.receive('SUPPORT_CHAT_PANEL_OPEN');
  await first.panel.receive('SUPPORT_CHAT_PANEL_CLOSE');
  first.showScheduledGreeting();
  assert.equal(first.store.get(greetingKey), '1');
  assert.equal(first.panel.sent.some(message => message.payload.greeting), false);
});

test('internal navigation blocks the widget and a new member cannot see the old transcript', async () => {
  const { bridge, panel, memberAs, requests, store } = controller();
  await panel.receive('SUPPORT_CHAT_READY');
  await panel.receive('SUPPORT_CHAT_START_ALEXANDRA');
  await panel.receive('SUPPORT_CHAT_SNAPSHOT', { messages:[{ role:'user', content:'Prior member transcript' }], draft:'Private draft' });
  bridge.onRouteChange('/riaintra/home/success-factors');
  assert.equal(panel.visible, false);
  assert.equal(await bridge.open(), false);
  assert.equal(requests.length, 1);
  assert.ok(panel.sent.some(message => message.type === 'SUPPORT_CHAT_FORCE_CLOSE'));
  memberAs('member-two');
  bridge.onRouteChange('/cars');
  await panel.receive('SUPPORT_CHAT_READY', {}, 'widget-2');
  await bridge.refreshIdentity();
  assert.equal(requests.length, 1);
  assert.equal(store.has(storageKey), false);
  const restored = panel.sent.filter(message => message.type === 'SUPPORT_CHAT_RESTORE').at(-1);
  assert.equal(restored.payload.messages.length, 0);
  assert.equal(restored.payload.draft, '');
});

test('mobile navigation can open the same host or load the Help Center only when the host is absent', async () => {
  const mounted = controller();
  await mounted.panel.receive('SUPPORT_CHAT_READY');
  await mounted.bridge.openFromMobile('mobile-click');
  assert.equal(mounted.requests.length, 1);
  assert.equal(mounted.paths.length, 0);
  const fallback = controller({ panel:null });
  await fallback.bridge.openFromMobile('mobile-click');
  assert.deepEqual(fallback.paths, ['/help']);
  const help = controller({ panel:null, initialPath:'/help', store:fallback.store });
  const inline = fakeEmbed();
  await help.bridge.handleSupportMessage(inline, { source:'SKANDI_SUPPORT_CHAT', type:'SUPPORT_CHAT_READY', payload:{ instance:'inline' } });
  assert.ok(inline.sent.some(m => m.type === 'SUPPORT_CHAT_OPEN'));
});

test('an expired room keeps the transcript and waits for a deliberate retry', async () => {
  const store = new Map([[storageKey, JSON.stringify({ memberId:'member-one', open:true, resumeTicket:'expired', messages:[{role:'user',content:'Earlier question'}] })]]);
  const { panel, requests } = controller({ store, start: input => input.resumeTicket ? { ok:false, code:'ALEXANDRA_SESSION_ENDED' } : { ok:true, session:fakeRoom } });
  await panel.receive('SUPPORT_CHAT_READY');
  assert.equal(requests.length, 1);
  assert.equal(requests[0].resumeTicket, 'expired');
  assert.ok(panel.sent.some(m => m.type === 'SUPPORT_CHAT_ERROR' && m.payload.message.includes('Your messages are here')));
  assert.equal(panel.sent.find(m => m.type === 'SUPPORT_CHAT_RESTORE').payload.messages[0].content, 'Earlier question');
  await panel.receive('SUPPORT_CHAT_START_ALEXANDRA');
  assert.equal(requests.length, 2);
  assert.equal(requests[1].resumeTicket, undefined);
});

async function liveWidget(t, { earlyAgent = false, context = {}, timers } = {}) {
  const ui = widget(t, context);
  const { w, send } = ui;
  if (timers) {
    w.setTimeout=(fn,ms)=>{timers.set(ms,fn);return ms;};
    w.clearTimeout=ms=>timers.delete(ms);
  }
  const rooms = [], outbound = [], subscriptions = [], media = [];
  const publication = {
    source:'microphone', kind:'audio', trackSid:'test-track', isSubscribed:false,
    setSubscribed(value) { subscriptions.push(value); }
  };
  const agent = {
    identity:'alexandra', isAgent:true, attributes:{'lk.agent.state':'listening'},
    getTrackPublication(source) { return source === 'microphone' ? this.output : undefined; }
  };
  const stranger = {
    identity:'visitor', isAgent:false,
    getTrackPublication() { return { ...publication, setSubscribed() { media.push('other participant'); } }; }
  };
  const events = ['ParticipantConnected','ParticipantDisconnected','ParticipantAttributesChanged','TrackPublished',
    'TrackSubscribed','TrackUnsubscribed','TrackUnpublished','TrackSubscriptionFailed','Reconnecting','SignalReconnecting','Reconnected','Disconnected'];
  class Room {
    constructor() {
      rooms.push(this);
      this.callbacks = new Map();
      this.remoteParticipants = new Map([['visitor',stranger]]);
      if (earlyAgent) {
        agent.output = publication;
        this.remoteParticipants.set(agent.identity,agent);
      }
      this.localParticipant = {
        identity:'me', sendText:async (text, options) => outbound.push([text,options.topic]),
        setMicrophoneEnabled() { media.push('mic'); }
      };
    }
    registerTextStreamHandler(topic, fn) { this.topic = topic; this.reply = fn; }
    rpc = new Map();
    registerRpcMethod(name, handler) { this.rpc.set(name, handler); }
    on(name, handler) { this.callbacks.set(name, handler); }
    emit(name, ...args) { this.callbacks.get(name)?.(...args); }
    async connect(_url, _token, options) { this.connectOptions = options; this.state = 'connected'; }
    async disconnect() { this.state = 'disconnected'; }
  }
  w.LivekitClient = { Room, RoomEvent:Object.fromEntries(events.map(name=>[name,name])) };
  send('SUPPORT_CHAT_OPEN', {alexandraSession:fakeRoom});
  await tick();
  const room = rooms[0];
  function subscribe() {
    publication.isSubscribed = true;
    publication.track = {attach() { media.push('playback'); }};
    room.emit('TrackSubscribed',publication.track,publication,agent);
  }
  return { ...ui, rooms, room, agent, publication, subscribe, outbound, subscriptions, media };
}

test('the actual widget keeps its LiveKit room on minimize and ignores messages from a different frame',async t => {
  const { w, rooms, send, sent, subscribe, subscriptions, media } = await liveWidget(t, {
    earlyAgent:true, context:{draft:'Still typing', messages:[{role:'assistant',content:'Earlier reply'}]}
  });
  assert.equal(rooms[0].connectOptions.autoSubscribe, false);
  assert.deepEqual(subscriptions,[true]);
  subscribe();
  assert.deepEqual(media,[]);
  assert.equal(w.document.querySelector('audio, #humanBtn'), null);
  w.dispatchEvent(new w.MessageEvent('message', {source:{},data:{source:'SKANDI_WIX_PARENT',type:'SUPPORT_CHAT_FORCE_CLOSE'}}));
  assert.equal(rooms[0].state, 'connected');
  w.document.querySelector('#closeBtn').click();
  await rooms[0].reply({readAll:async () => 'Reply while minimized'}, {identity:'alexandra'});
  assert.equal(w.document.querySelector('#alexUnread').textContent, '1');
  assert.equal(w.document.querySelector('#alexUnread').hidden, false);
  w.document.querySelector('#launcher').click();
  assert.equal(w.document.querySelector('#alexUnread').hidden, true);
  send('SUPPORT_CHAT_OPEN', {alexandraSession:fakeRoom});
  await tick();
  assert.equal(rooms.length, 1);
  assert.equal(w.document.querySelector('#input').value, 'Still typing');
  assert.match(w.document.querySelector('#messages').textContent, /Reply while minimized/);
  assert.ok(sent.some(m => m.type === 'SUPPORT_CHAT_PANEL_CLOSE'));
});

test('a late agent receives the queued greeting once, then text appears before the stream closes without sound',async t => {
  const {w, id, room, agent, publication, subscriptions, outbound, subscribe, media, sent, fill} = await liveWidget(t);
  assert.equal(room.topic,'lk.transcription');
  assert.equal(id('presenceText').textContent,'Connecting…');
  fill({input:'Hi'});
  id('sendBtn').click();
  id('input').dispatchEvent(new w.KeyboardEvent('keydown',{key:'Enter'}));
  assert.equal(id('sendBtn').disabled,true);
  assert.equal(id('input').value,'Hi');
  assert.equal(id('messages').children.length,0);
  agent.attributes['lk.agent.state']='initializing';
  room.remoteParticipants.set(agent.identity,agent);
  room.emit('ParticipantConnected',agent);
  room.emit('TrackPublished',{kind:'video'},agent);
  assert.deepEqual(subscriptions,[]);
  agent.output=publication;
  room.emit('TrackPublished',publication,agent);
  room.emit('TrackPublished',publication,agent);
  assert.deepEqual(subscriptions,[true]);
  assert.deepEqual(outbound,[]);
  subscribe();
  assert.deepEqual(outbound,[]);
  agent.attributes['lk.agent.state']='listening';
  room.emit('ParticipantAttributesChanged',agent.attributes,agent);
  room.emit('TrackSubscribed',publication.track,publication,agent);
  await tick();
  assert.deepEqual(outbound,[['Hi','lk.chat']]);
  assert.equal(id('input').value,'');
  assert.equal(id('presenceText').textContent,'Checking…');
  for(const identity of ['me','visitor','unknown']) await room.reply({readAll:async()=>'Wrong sender'},{identity});
  assert.equal(id('messages').querySelectorAll('.remote').length,0);
  let finish;
  const pause = new Promise(resolve => {finish=resolve;});
  const first = room.reply({async *[Symbol.asyncIterator]() {yield 'Hello '; await pause; yield '<traveler>!';}},agent);
  await tick();
  assert.match(id('messages').textContent,/Hello/);
  finish();
  await first;
  assert.equal(id('messages').querySelectorAll('.remote').length,1);
  assert.equal(id('messages').querySelector('traveler'),null);
  assert.match(id('messages').textContent,/Hello <traveler>!/);
  assert.equal(id('presenceText').textContent,'Connected');
  assert.equal(sent.at(-1).payload.messages.at(-1).content,'Hello <traveler>!');
  fill({input:'Where should i go?'});
  id('sendBtn').click();
  await tick();
  room.state='signalReconnecting';room.emit('SignalReconnecting');
  assert.equal(id('presenceText').textContent,'Connecting…');
  room.state='connected';room.emit('Reconnected');
  await room.reply({readAll:async()=> 'Beach or city?'},agent);
  assert.deepEqual(outbound,[['Hi','lk.chat'],['Where should i go?','lk.chat']]);
  assert.equal(id('messages').querySelectorAll('.remote').length,2);
  assert.deepEqual(media,[]);
  assert.equal(w.document.querySelector('audio,video'),null);
});

test('editing a queued message cancels it and a failed subscription preserves the current draft',async t => {
  const {id, fill, room, publication, agent, outbound, subscribe, send, rooms} = await liveWidget(t,{earlyAgent:true});
  fill({input:'Old'});
  id('sendBtn').click();
  fill({input:'New'});
  subscribe();
  await tick();
  assert.deepEqual(outbound,[]);
  assert.equal(id('input').value,'New');
  room.emit('TrackSubscriptionFailed',publication.trackSid,agent);
  assert.equal(id('alexRetry').hidden,false);
  assert.equal(id('input').value,'New');
  send('SUPPORT_CHAT_OPEN',{alexandraSession:{...fakeRoom,roomName:'room-2'}});
  await tick();
  assert.equal(rooms.length,2);
  await room.reply({readAll:async()=> 'Stale answer'},agent);
  assert.equal(id('messages').querySelectorAll('.remote').length,0);
  assert.deepEqual(outbound,[]);
});

test('a replaced agent track and a reconnected room release only the unsent draft',async t => {
  const { room, id, fill, agent, publication, subscriptions, subscribe, outbound } = await liveWidget(t,{earlyAgent:true});
  subscribe();
  room.state='reconnecting';
  room.emit('Reconnecting');
  fill({input:'Hi'});
  id('sendBtn').click();
  const replacement={...publication,trackSid:'replacement',isSubscribed:false,track:undefined};
  agent.output=replacement;
  room.state='connected';
  room.emit('Reconnected');
  room.emit('TrackPublished',replacement,agent);
  assert.deepEqual(subscriptions,[true,true]);
  assert.equal(outbound.length,0);
  replacement.isSubscribed=true;
  room.emit('TrackSubscribed',{},replacement,agent);
  room.emit('Reconnected');
  await tick();
  assert.deepEqual(outbound,[['Hi','lk.chat']]);
  room.emit('Disconnected');
  assert.equal(id('alexRetry').hidden,false);
  await room.reply({readAll:async()=> 'Retired stream'},agent);
  assert.doesNotMatch(id('messages').textContent,/Retired stream/);
});

test('missing agent and silent replies surface a bounded retry without automatic resends',async t => {
  for(const ready of [false,true]) {
    const timers=new Map();
    const { fill, id, subscribe, outbound, sent }=await liveWidget(t,{earlyAgent:ready,timers});
    if (ready) subscribe();
    fill({input:'Where should i go?'});
    id('sendBtn').click();
    await tick();
    if (!ready) {
      timers.get(40000)();
    } else {
      assert.equal(timers.has(40000),false);
      assert.equal(id('sendBtn').disabled,true);
      timers.get(30000)();
      assert.match(id('messages').textContent,/couldn’t finish/);
    }
    assert.equal(id('alexRetry').hidden,false);
    assert.equal(id('input').value,ready?'':'Where should i go?');
    id('alexRetry').click();
    assert.equal(sent.at(-1).payload.reconnect,true);
    assert.equal(outbound.length,ready?1:0);
  }
});

test('the portrait follows the launcher and the greeting can open the chat or be dismissed', t => {
  const sent = [], parent = { postMessage: message => sent.push(message) };
  const dom = new JSDOM(browserMarkup, { runScripts:'outside-only', url:'https://embed.example', pretendToBeVisual:true });
  t.after(() => dom.window.close());
  const w = dom.window;
  Object.defineProperty(w, 'parent', { value: parent });
  w.eval(browserSource);
  const widget = id => w.document.getElementById(id);
  const receive = payload => w.dispatchEvent(new w.MessageEvent('message', {
    source:parent, data:{source:'SKANDI_WIX_PARENT', type:'SUPPORT_CHAT_HOST_STATE', payload}
  }));
  const portrait = widget('alexandraPortrait');
  widget('alexandraPortraitImage').dispatchEvent(new w.Event('load'));
  receive({active:true, greeting:true, language:'SV'});
  assert.equal(widget('greetingOpen').textContent, 'Vart vill du resa härnäst?');
  w.dispatchEvent(new w.MessageEvent('message', {source:parent, data:{
    source:'SKANDI_WIX_PARENT', type:'SKANDI_MASTER_CONFIG', payload:{settings:{language:'FI'}}
  }}));
  assert.equal(widget('greetingOpen').textContent, 'Minne haluaisit matkustaa seuraavaksi?');
  assert.equal(portrait.parentElement.id, 'launcher');
  assert.equal(portrait.hidden, false);
  assert.equal(widget('alexandraGreeting').hidden, false);
  widget('greetingDismiss').click();
  assert.equal(widget('alexandraGreeting').hidden, true);
  assert.equal(widget('launcher').getAttribute('aria-expanded'), 'false');
  assert.ok(sent.some(message => message.type === 'SUPPORT_CHAT_GREETING_DISMISS'));

  receive({active:true, greeting:true, language:'EN'});
  widget('greetingOpen').click();
  assert.equal(widget('alexandraGreeting').hidden, true);
  assert.equal(widget('launcher').getAttribute('aria-expanded'), 'true');
  assert.equal(portrait.parentElement.id, 'avatarSlot');
  widget('closeBtn').click();
  assert.equal(portrait.parentElement.id, 'launcher');
  assert.equal(widget('alexandraGreeting').hidden, true);
});

function widget(t, context = {}) {
  const sent = [], parent = { postMessage: msg => sent.push(msg) };
  const dom = new JSDOM(browserMarkup, { runScripts:'outside-only', url:'https://embed.example', pretendToBeVisual:true });
  t.after(() => dom.window.close());
  const w = dom.window;
  Object.defineProperty(w, 'parent', { value: parent });
  w.eval(browserSource);
  const send = (type, payload) => w.dispatchEvent(new w.MessageEvent('message', {
    source:parent, data:{ source:'SKANDI_WIX_PARENT', type, payload }
  }));
  const id = key => w.document.getElementById(key);
  function fill(values) {
    for (const [key,value] of Object.entries(values)) {
      id(key).value = value;
      for (const type of ['input','change']) id(key).dispatchEvent(new w.Event(type, {bubbles:true}));
    }
  }
  send('SUPPORT_CHAT_RESTORE', { active:true, open:true, ...context });
  return { w, send, id, fill, sent };
}

test('route-specific questions suggest editable text, preserve restored drafts and never send on click', t => {
  for (const [area, match] of [['checkout',/paying/],['flight',/check in/],['explore',/hotels/],['account',/documents/]]) {
    const { send, id, sent } = widget(t, { area });
    const prompt = id('alexPrompts').firstChild;
    assert.match(prompt.textContent, match);
    prompt.click();
    assert.equal(id('input').value, prompt.textContent);
    assert.equal(sent.at(-1).type, 'SUPPORT_CHAT_SNAPSHOT');
    assert.equal(sent.at(-1).payload.messages.length, 0);
    assert.equal(id('alexPrompts').hidden, true);
    for (const language of ['SV','nb-NO','DA','FI','EN']) {
      send('SUPPORT_CHAT_HOST_STATE',{active:true,area:'general',language});
      assert.ok(id('alexFind').textContent.trim());
      assert.ok(id('alexPrompts').firstChild.textContent);
      id('alexPrompts').firstChild.click();
      assert.equal(id('input').value, prompt.textContent);
    }
  }
});

test('quick help filters public summaries locally, escapes markup and restores focus on Escape', t => {
  const { w, send, id, fill, sent } = widget(t, {area:'checkout',shortcuts:['myTrips'],draft:'Keep this'});
  id('alexFind').focus();
  id('alexFind').click();
  assert.match(id('alexResultStatus').textContent, /Loading/);
  assert.equal(id('alexTools').childElementCount, 0);
  send('SUPPORT_CHAT_BOOTSTRAP',{articles:[
    {title:'Transfers',summary:'Helsinki'},
    {title:'Málaga <img src=x>',summary:'<script>bad()</script>',keywords:'hotel'},
    {title:'Hotel',summary:'Málaga'}
  ]});
  fill({alexLookup:'hotel malaga'});
  assert.equal(id('alexResults').childElementCount,2);
  assert.equal(id('alexResults').querySelector('img,script'),null);
  assert.match(id('alexResults').textContent,/bad\(\)/);
  fill({alexLookup:'unknown'});
  assert.match(id('alexResultStatus').textContent,/No matches/);
  send('SUPPORT_CHAT_BOOTSTRAP',{articles:[]});
  assert.match(id('alexResultStatus').textContent,/No articles/);
  id('alexLookup').dispatchEvent(new w.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
  assert.equal(w.document.activeElement,id('alexFind'));
  assert.equal(id('input').value,'Keep this');
  assert.deepEqual(sent.map(msg=>msg.type),['SUPPORT_CHAT_READY']);
});

const workflows = [
  {key:'general',topics:[]},
  {key:'flight',requiredFields:['flightAirline','flightNumber','depAirport','arrAirport']},
  {key:'baggage',requiredFields:['bagType','bagColor','bagBrand'],guidance:{noPir:'Report guidance'},
    conditionalRequirements:[{when:{field:'hasPir',equals:'yes'},required:['pirNumber']}]}
];
const contact = {contactName:'Test User',contactEmail:'test@example.test',subject:'Question',description:'Example request'};
const submission = 'SUPPORT_CHAT_SUBMIT_FORM';

test('flight case requires a complete route and preserves input on a failed or unrelated acknowledgement', t => {
  const { w, id, send, fill, sent } = widget(t);
  send('SUPPORT_CHAT_BOOTSTRAP',{workflows});
  id('formBtn').click();
  fill({...contact,category:'flight',contactEmail:'invalid',subject:'?',description:'test'});
  id('submitForm').click();
  assert.equal(w.document.activeElement,id('contactEmail'));
  assert.equal(id('subject').getAttribute('aria-invalid'),'true');
  assert.equal(id('description').getAttribute('aria-invalid'),'true');
  fill(contact);
  id('submitForm').click();
  assert.equal(w.document.activeElement,id('alexAirline'));
  assert.equal(sent.some(item=>item.type===submission),false);
  fill({alexAirline:'Test airline',alexFlight:'XX100',alexOrigin:'AAA',alexDestination:'BBB'});
  id('submitForm').click();
  id('submitForm').click();
  const request = sent.at(-1);
  assert.equal(sent.filter(item=>item.type===submission).length,1);
  assert.equal(request.payload.input.flightNumber,'XX100');
  assert.equal(request.payload.input.depAirport,'AAA');
  assert.equal('bagColor' in request.payload.input,false);
  assert.equal(id('submitForm').disabled,true);
  send('SUPPORT_CHAT_CASE_CREATED',{requestId:'other',caseId:'unrelated'});
  send('SUPPORT_CHAT_ERROR',{action:'connect'});
  assert.equal(id('submitForm').disabled,true);
  send('SUPPORT_CHAT_CASE_CREATED',{requestId:request.requestId,ok:true});
  assert.equal(id('submitForm').disabled,false);
  assert.equal(id('description').value,contact.description);
  assert.match(id('formNotice').textContent,/unconfirmed/);
  id('submitForm').click();
  const success = {requestId:sent.at(-1).requestId,ok:true,caseId:'case-42',caseRef:'REF-42'};
  send('SUPPORT_CHAT_CASE_CREATED',success);
  send('SUPPORT_CHAT_CASE_CREATED',success);
  assert.equal(id('messages').textContent.split('REF-42').length,2);
  assert.equal(id('formSheet').classList.contains('open'),false);
  assert.equal(id('description').value,'');
  assert.equal(id('alexAirline').value,'');
});

test('PIR follows the selected workflow and hidden details never enter a case or chat snapshot', t => {
  const { id, send, fill, sent } = widget(t);
  send('SUPPORT_CHAT_BOOTSTRAP',{workflows});
  id('formBtn').click();
  fill({...contact,category:'flight',alexFlight:'XX123'});
  fill({category:'baggage',bagType:'case',bagBrand:'example',bagColor:'red',hasPir:'yes'});
  id('submitForm').click();
  assert.equal(id('pirNumber').getAttribute('aria-invalid'),'true');
  fill({pirNumber:'hidden-report',hasPir:'no'});
  assert.equal(id('alexPirAdvice').textContent,'Report guidance');
  id('submitForm').click();
  const request = sent.at(-1);
  assert.equal(request.type,submission);
  assert.equal(request.payload.input.bagColor,'red');
  assert.equal('pirNumber' in request.payload.input,false);
  assert.equal('flightNumber' in request.payload.input,false);
  send('SUPPORT_CHAT_ERROR',{action:submission,requestId:request.requestId});
  assert.equal(id('submitForm').disabled,false);
  assert.equal(id('bagBrand').value,'example');
  send('SUPPORT_CHAT_OPEN',{mode:'FORM',formPrefill:{category:'flight',subject:'overwrite'}});
  assert.equal(id('subject').value,contact.subject);
  id('formClose').click();
  id('closeBtn').click();
  assert.doesNotMatch(JSON.stringify(sent.find(item=>item.type==='SUPPORT_CHAT_SNAPSHOT')), /hidden-report|example\.test/);
  send('SUPPORT_CHAT_FORCE_CLOSE',{});
  for (const key of ['contactEmail','pirNumber','bagBrand','alexFlight','description']) assert.equal(id(key).value,'');
});

test('only the current host can invoke a registered shortcut and checkout keeps help in place', async () => {
  const { panel, bridge, paths } = controller();
  await panel.receive('SUPPORT_CHAT_READY');
  const context = panel.sent.find(item=>item.type==='SUPPORT_CHAT_RESTORE').payload;
  assert.equal(context.area,'flight');
  assert.ok(context.shortcuts.includes('travelInfo'));
  const go = shortcut=>panel.receive('SUPPORT_CHAT_NAVIGATE',{shortcut});
  await go('travelInfo');
  await go('staff');
  await go('https://example.test');
  for (const key of ['bookingFlow','storeCheckout']) {
    bridge.onRouteChange(getSiteRoute(key));
    assert.equal(panel.sent.filter(item=>item.type==='SUPPORT_CHAT_HOST_STATE').at(-1).payload.shortcuts.length,0);
    await go('myTrips');
  }
  assert.deepEqual(paths,[getSiteRoute('travelInfo')]);
});

test('the bridge coalesces pending writes, rejects incomplete confirmations and ignores late identity results', async () => {
  let count = 0, finish;
  const { panel, bridge } = controller({create:()=>new Promise(resolve=>{count++;finish=resolve;})});
  await panel.receive('SUPPORT_CHAT_READY');
  const submit = requestId=>panel.receive(submission,{requestId,input:{}});
  const first = submit('first');
  await submit('first');
  assert.equal(count,1);
  finish({ok:true});
  await first;
  assert.equal(panel.sent.at(-1).type,'SUPPORT_CHAT_ERROR');
  const second = submit('second');
  finish({ok:false,caseId:'invalid'});
  await second;
  assert.equal(panel.sent.at(-1).type,'SUPPORT_CHAT_ERROR');
  const last = submit('last');
  bridge.clear();
  finish({ok:true,caseId:'stale'});
  await last;
  assert.equal(panel.sent.some(item=>item.type==='SUPPORT_CHAT_CASE_CREATED'),false);
});

test('an existing handoff uses the member case and rejects messages for any other case', async () => {
  const saved=[];
  const {panel, store} = controller({
    getCase:async ({caseId})=>({case:{caseId,status:'open'},livekitSession:fakeRoom,messages:[{body:'private case history'}]}),
    reply:async input=>{saved.push(input); return {ok:true,caseId:input.caseId,sentMessage:{content:input.content}};}
  });
  await panel.receive('SUPPORT_CHAT_READY');
  await panel.receive('SUPPORT_CHAT_START_HUMAN',{caseId:'case-A',resume:true});
  assert.equal(panel.sent.at(-1).payload.status,'live');
  assert.doesNotMatch(JSON.stringify(panel.sent.at(-1)),/private case history/);
  await panel.receive('SUPPORT_CHAT_HUMAN_MESSAGE',{caseId:'case-B',content:'wrong case'});
  assert.equal(panel.sent.at(-1).type,'SUPPORT_CHAT_ERROR');
  await panel.receive('SUPPORT_CHAT_HUMAN_MESSAGE',{caseId:'case-A',content:'sample'});
  assert.equal(panel.sent.at(-1).type,'SUPPORT_CHAT_HUMAN_MESSAGE_SAVED');
  assert.equal(saved.length,1);
  assert.doesNotMatch(store.get(storageKey),/only-in-memory/);
});

test('a duplicate acknowledgement or command cannot create another case, and identity changes reset the guard', async () => {
  let writes = 0;
  const { panel, bridge, memberAs } = controller({create:async()=>({ok:true,caseId:'case-'+(++writes)})});
  await panel.receive('SUPPORT_CHAT_READY');
  const submit = ()=>panel.receive(submission,{requestId:'request-one'});
  await submit();
  await submit();
  assert.equal(writes,1);
  memberAs('member-two');
  await bridge.refreshIdentity();
  await submit();
  assert.equal(writes,2);
});

test('expired chat reconnects only on demand and never sends a draft automatically', t => {
  const { id, sent, send } = widget(t,{expired:true,draft:'Draft before reconnect'});
  assert.equal(id('alexRetry').hidden,false);
  assert.match(id('messages').textContent,/session ended/);
  id('alexRetry').click();
  id('alexRetry').click();
  assert.equal(sent.filter(m=>m.type==='SUPPORT_CHAT_START_ALEXANDRA').length,1);
  send('SUPPORT_CHAT_ERROR',{action:'connect'});
  assert.equal(id('alexRetry').hidden,false);
  assert.equal(id('input').value,'Draft before reconnect');
  assert.equal(id('messages').querySelector('.mine'),null);
});

test('existing page context supplies prompts without requiring a host update or exposing links', t => {
  const { id, send } = widget(t, {pagePath:getSiteRoute('storeCheckout')});
  assert.match(id('alexPrompts').textContent,/paying/);
  assert.equal(id('alexTools').childElementCount,0);
  send('SUPPORT_CHAT_HOST_STATE',{active:true,pagePath:getSiteRoute('travelInfo')});
  assert.match(id('alexPrompts').textContent,/check in/);
  send('SUPPORT_CHAT_HOST_STATE',{active:true,pagePath:getSiteRoute('destinations')});
  assert.match(id('alexPrompts').textContent,/hotels/);
  send('SUPPORT_CHAT_HOST_STATE',{active:true,pagePath:getSiteRoute('myProfile')});
  assert.match(id('alexPrompts').textContent,/documents/);
});

test('an already queued handoff verifies the member case without starting a room or another handoff', async () => {
  const lookups = [];
  const { panel } = controller({
    getCase: async input => {
      lookups.push(input);
      return { case: { caseId:input.caseId, status:'open' }, livekitSession:fakeRoom };
    }
  });
  await panel.receive('SUPPORT_CHAT_READY');
  await panel.receive('SUPPORT_CHAT_START_HUMAN',{caseId:'queue-A',resume:true,status:'queued'});
  assert.equal(lookups.length,1);
  assert.equal(lookups[0].caseId,'queue-A');
  assert.equal(lookups[0].resumeLiveChat,false);
  assert.equal(panel.sent.at(-1).payload.status,'queued');
  assert.equal(panel.sent.at(-1).payload.livekitSession,undefined);
  await panel.receive('SUPPORT_CHAT_HUMAN_MESSAGE',{caseId:'queue-A',content:'test'});
  assert.equal(panel.sent.at(-1).type,'SUPPORT_CHAT_ERROR');
});

test('a guest or a mismatched support case cannot resume an existing handoff', async () => {
  let lookups = 0;
  const { panel, bridge, memberAs } = controller({
    getCase: async () => {
      lookups++;
      return { case: {caseId:'different',status:'open'}, livekitSession:fakeRoom };
    }
  });
  await panel.receive('SUPPORT_CHAT_READY');
  const resume = () => panel.receive('SUPPORT_CHAT_START_HUMAN',{caseId:'target',resume:true});
  await resume();
  assert.equal(panel.sent.at(-1).type,'SUPPORT_CHAT_ERROR');
  memberAs(null);
  await bridge.refreshIdentity();
  await resume();
  assert.equal(lookups,1);
  assert.equal(panel.sent.at(-1).type,'SUPPORT_CHAT_ERROR');
  assert.equal(panel.sent.some(msg=>msg.type==='SUPPORT_CHAT_HUMAN_HANDOFF'),false);
});

test('the active widget sends a named shortcut after saving the draft and minimizes first', t => {
  const { id, sent } = widget(t, {area:'flight',shortcuts:['myTrips','unknown','travelInfo'],draft:'Draft'});
  id('alexFind').click();
  assert.equal(id('alexTools').childElementCount,2);
  id('alexTools').firstChild.click();
  assert.deepEqual(sent.slice(-3).map(msg=>msg.type),[
    'SUPPORT_CHAT_SNAPSHOT','SUPPORT_CHAT_PANEL_CLOSE','SUPPORT_CHAT_NAVIGATE'
  ]);
  assert.equal(sent.at(-3).payload.draft,'Draft');
  assert.equal(sent.at(-1).payload.shortcut,'myTrips');
  assert.equal(sent.at(-1).payload.path,undefined);
});

const directSession = {transport:'OPENAI_TEXT',ticket:'memory-only',history:[]};
test('Direct sessions keep credentials in the bridge, ignore supplied context, and discard replies after logout',async()=>{
  const calls=[];
  let resolve;
  const {panel,bridge,store,requests,memberAs}=controller({
    startAgent:async()=>({ok:true,session:directSession}),
    askAgent:async input=>{calls.push(input);return new Promise(r=>{resolve=r;});}
  });
  await panel.receive('SUPPORT_CHAT_READY',{agentText:true});
  await panel.receive('SUPPORT_CHAT_SNAPSHOT',{messages:[{role:'user',content:'Old content'}]});
  await panel.receive('SUPPORT_CHAT_START_ALEXANDRA');
  const opened=panel.sent.find(m=>m.type==='SUPPORT_CHAT_OPEN');
  assert.equal(opened.payload.mode,'ALEXANDRA_AGENT');
  assert.equal(requests.length,0);
  const send=id=>panel.receive('SUPPORT_CHAT_AGENT_MESSAGE',{requestId:id,content:'Hi',session:'injected',history:['never']});
  const response=send('first');
  await send('first');
  assert.equal(calls.length,1);
  assert.equal(calls[0].session.ticket,directSession.ticket);
  assert.equal(calls[0].locale,'sv-SE');
  assert.doesNotMatch(JSON.stringify(calls[0]),/Old content|injected|never/);
  resolve({ok:true,reply:'Hello!',session:{...directSession,ticket:'next-ticket'}});
  await response;
  await send('first');
  assert.equal(calls.length,1);
  assert.equal(panel.sent.filter(m=>m.type==='SUPPORT_CHAT_AGENT_REPLY').length,1);
  const pending=send('second');
  assert.equal(calls[1].session.ticket,'next-ticket');
  memberAs(null);
  await bridge.refreshIdentity();
  resolve({ok:true,reply:'stale response',session:directSession});
  await pending;
  assert.doesNotMatch(JSON.stringify([panel.sent,...store.values()]),/memory-only|next-ticket|stale response/);
});

test('Only a short error reference can reach the widget and a retry requires another send',async()=>{
  let calls=0;
  const {panel,store}=controller({
    startAgent:async()=>({ok:true,session:directSession}),
    askAgent:async()=>({ok:false,code:'AGENT_UNAVAILABLE',reason:'private-reason',
      reference:++calls===1?'AX-03':'AX-03 private-detail'})
  });
  await panel.receive('SUPPORT_CHAT_READY',{agentText:true});
  await panel.receive('SUPPORT_CHAT_START_ALEXANDRA');
  await panel.receive('SUPPORT_CHAT_AGENT_MESSAGE',{requestId:'attempt',content:'Hello'});
  assert.equal(calls,1);
  const error=panel.sent.find(m=>m.type==='SUPPORT_CHAT_ERROR');
  assert.equal(error.payload.reference,'AX-03');
  assert.equal(error.payload.reconnect,false);
  await panel.receive('SUPPORT_CHAT_AGENT_MESSAGE',{requestId:'deliberate-retry',content:'Hello'});
  assert.equal(calls,2);
  assert.equal(panel.sent.filter(m=>m.type==='SUPPORT_CHAT_ERROR').at(-1).payload.reference,'');
  assert.doesNotMatch(JSON.stringify([panel.sent,...store.values()]),/private-reason|private-detail|memory-only/);
});

test('A capable widget still uses LiveKit when disabled and never migrates an existing room to the agent',async()=>{
  let starts=0;
  const first=controller({startAgent:async()=>{starts++;return {ok:true,session:fakeRoom};}});
  await first.panel.receive('SUPPORT_CHAT_READY',{agentText:true});
  await first.panel.receive('SUPPORT_CHAT_START_ALEXANDRA');
  assert.equal(first.panel.sent.find(m=>m.type==='SUPPORT_CHAT_OPEN').payload.mode,'ALEXANDRA_LIVEKIT');
  const next=controller({store:first.store,startAgent:async()=>{starts++;return {ok:true,session:directSession};}});
  await next.panel.receive('SUPPORT_CHAT_READY',{agentText:true});
  assert.equal(next.requests[0].resumeTicket,fakeRoom.resumeTicket);
  assert.equal(starts,1);
});

test('The real widget and public bridge send a single text turn, label its source and wait for a user action',async t=>{
  const ui=widget(t);
  const {panel,requests,paths}=controller({
    startAgent:async()=>({ok:true,session:directSession}),
    askAgent:async input=>({ok:true,reply:'<b>Scheduled</b> '+input.message,
      sources:[{title:'ZZ81',page:'flightStatus',checkedAt:'2026-12-28T09:00:00Z'}],
      nextStep:'flightStatus',session:{...directSession,ticket:'not-for-display'}})
  });
  let upstream=0,downstream=0;
  async function sync(){
    for(let i=0;i<10;i++){
      while(upstream<ui.sent.length){
        const {type,payload,requestId}=ui.sent[upstream++];
        await panel.receive(type,{...payload,requestId},payload.instance);
      }
      while(downstream<panel.sent.length){
        const {type,payload}=panel.sent[downstream++];
        ui.send(type,payload);
      }
      if(upstream===ui.sent.length)return;
    }
    assert.fail('Message loop');
  }
  await sync();
  ui.id('launcher').click();
  await sync();
  assert.equal(ui.id('agentRole').textContent,'AI-reseassistent');
  ui.fill({input:'ZZ81'});
  ui.id('sendBtn').click();
  assert.equal(ui.id('sendBtn').disabled,true);
  ui.id('closeBtn').click();
  await sync();
  assert.equal(requests.length,0);
  assert.equal(ui.id('alexUnread').textContent,'1');
  ui.id('launcher').click();
  await sync();
  assert.equal(ui.id('messages').querySelectorAll('.mine').length,1);
  assert.equal(ui.id('messages').querySelector('b'),null);
  assert.match(ui.id('messages').textContent,/Scheduled/);
  assert.match(ui.id('messages').querySelector('small').textContent,/Flygstatus.*09:00 UTC/);
  assert.doesNotMatch(JSON.stringify(panel.sent),/not-for-display|memory-only/);
  assert.deepEqual(paths,[]);
  ui.id('messages').querySelector('button').click();
  await sync();
  assert.deepEqual(paths,[getSiteRoute('flightStatus')]);
});

test('Agent errors preserve drafts, stale answers do not render and a suggested request is never submitted',t=>{
  const {id,send,fill,sent}=widget(t,{area:'checkout',shortcuts:[]});
  send('SUPPORT_CHAT_OPEN',{mode:'ALEXANDRA_AGENT'});
  fill({input:'Help with my trip'});
  id('sendBtn').click();
  const pending=sent.at(-1).requestId;
  send('SUPPORT_CHAT_AGENT_REPLY',{requestId:'other',reply:'Unrelated'});
  assert.equal(id('messages').textContent,'');
  send('SUPPORT_CHAT_ERROR',{action:'SUPPORT_CHAT_AGENT_MESSAGE',requestId:pending,reference:'AX-07'});
  assert.equal(id('input').value,'Help with my trip');
  assert.equal(id('sendBtn').disabled,false);
  assert.match(id('messages').textContent,/\(AX-07\)/);
  assert.equal(id('presenceText').textContent,'Reply unavailable');
  id('sendBtn').click();
  send('SUPPORT_CHAT_ERROR',{action:'SUPPORT_CHAT_AGENT_MESSAGE',requestId:sent.at(-1).requestId,reference:'AX-01 secret'});
  assert.doesNotMatch(id('messages').textContent,/secret/);
  id('sendBtn').click();
  const requestId=sent.at(-1).requestId;
  fill({input:'Next question'});
  send('SUPPORT_CHAT_AGENT_REPLY',{reply:'Use the form.',nextStep:'supportForm',requestId});
  assert.equal(id('presenceText').textContent,'Ready');
  assert.equal(id('input').value,'Next question');
  assert.equal(id('formSheet').classList.contains('open'),false);
  id('messages').querySelector('button').click();
  assert.equal(id('formSheet').classList.contains('open'),true);
  assert.equal(sent.some(m=>m.type==='SUPPORT_CHAT_SUBMIT_FORM'),false);
});

test('Private details are left out of accepted chat history and checkout ignores model navigation',t=>{
  const {id,send,fill,sent}=widget(t,{area:'checkout',shortcuts:['myTrips']});
  send('SUPPORT_CHAT_OPEN',{mode:'ALEXANDRA_AGENT'});
  fill({input:'My PNR is ABC123'});
  id('sendBtn').click();
  const requestId=sent.at(-1).requestId;
  send('SUPPORT_CHAT_AGENT_REPLY',{notice:'private',nextStep:'myTrips',requestId});
  assert.doesNotMatch(id('messages').textContent,/ABC123/);
  assert.equal(id('messages').querySelector('button'),null);
  assert.doesNotMatch(JSON.stringify(sent.at(-1)),/ABC123/);
  send('SUPPORT_CHAT_FORCE_CLOSE',{});
  send('SUPPORT_CHAT_AGENT_REPLY',{requestId,reply:'Late'});
  assert.equal(id('messages').textContent,'');
});

const pageChat = (instance, type = 'SUPPORT_CHAT_READY', data = {}) => ({
  source:'SKANDI_SUPPORT_CHAT', type, payload:{instance, agentText:true, greetingSupported:true, ...data}
});

test('each registered receiver ID owns its chat only on the matching page, including URL aliases', async () => {
  const {bridge,requests} = controller({panel:null, initialPath:'/'});
  for (const [key, binding] of Object.entries(PAGE_BUILD_INTEGRATIONS)) {
    if (key === 'support' || !binding.components?.some(c => c.key === 'support-chat')) continue;
    bridge.onRouteChange(getSiteRoute(key) + '?view=test');
    const ready = pageChat(key);
    assert.equal(await bridge.handlePageChatMessage({id:'unregistered'}, ready),false,key);
    for (const id of binding.embedIds) {
      const receiver = Object.assign(fakeEmbed(),{id:id.slice(1)});
      assert.equal(await bridge.handlePageChatMessage(receiver,{...ready,source:'OTHER'}),false);
      assert.equal(await bridge.handlePageChatMessage(receiver,ready),true,key+id);
      assert.equal(receiver.sent.find(m=>m.type==='SUPPORT_CHAT_RESTORE')?.payload.active,true,key+id);
    }
  }
  bridge.onRouteChange('/forgot-password');
  const reset = Object.assign(fakeEmbed(),{id:'forgotPasswordHtml'});
  assert.equal(await bridge.handlePageChatMessage(reset,pageChat('reset')),true);
  bridge.onRouteChange('/about/support');
  const help = Object.assign(fakeEmbed(),{id:'skandiHelpCenterEmbed'});
  assert.equal(await bridge.handlePageChatMessage(help,pageChat('help')),false);
  await bridge.handleSupportMessage(help,pageChat('help'));
  assert.equal(help.sent.filter(m=>m.type==='SUPPORT_CHAT_RESTORE').length,1);
  for (const path of ['/riaintra','/riaintra/start','/altea','/_functions/public','/admin']) {
    bridge.onRouteChange(path);
    assert.equal(await bridge.handlePageChatMessage(reset,pageChat('reset')),false);
  }
  assert.equal(requests.length,0);
});

test('Special Assistance requires the Wix master to verify its single page component', async () => {
  const receiver = Object.assign(fakeEmbed(),{id:'unknownAtBuildTime'});
  const initialPath = getSiteRoute('specialAssistance');
  const unverified = controller({panel:null, initialPath});
  assert.equal(await unverified.bridge.handlePageChatMessage(receiver,pageChat('x')),false);
  const {bridge} = controller({panel:null, initialPath,
    verifyHandshake:(el,key)=>el===receiver && key==='specialAssistance'});
  assert.equal(await bridge.handlePageChatMessage({...receiver},pageChat('x')),false);
  assert.equal(await bridge.handlePageChatMessage(receiver,pageChat('x')),true);
  assert.equal(receiver.sent.filter(m=>m.type==='SUPPORT_CHAT_RESTORE').length,1);
  bridge.onRouteChange('/riaintra/altea');
  assert.equal(await bridge.handlePageChatMessage(receiver,pageChat('x')),false);
  assert.equal(receiver.sent.at(-1).type,'SUPPORT_CHAT_FORCE_CLOSE');
});

test('compiled widgets take over a legacy panel without a second greeting or provider dispatch', async () => {
  let starts = 0;
  const {panel,bridge,requests,showScheduledGreeting} = controller({initialPath:'/',
    startAgent:async()=>{ starts++; return {ok:true,session:directSession}; }});
  await panel.receive('SUPPORT_CHAT_READY',{greetingSupported:true});
  const home = Object.assign(fakeEmbed(),{id:'htmlhome'});
  await bridge.handlePageChatMessage(home,pageChat('home'));
  assert.equal(panel.visible,false);
  assert.ok(panel.classes.has('skandi-alexandra-host-inactive'));
  assert.equal(panel.sent.at(-1).type,'SUPPORT_CHAT_FORCE_CLOSE');
  await panel.receive('SUPPORT_CHAT_START_ALEXANDRA');
  assert.equal(requests.length,0);
  showScheduledGreeting();
  assert.equal(home.sent.filter(m=>m.payload.greeting).length,1);
  await bridge.openFromMobile('mobile');
  await bridge.handlePageChatMessage(home,pageChat('home','SUPPORT_CHAT_SNAPSHOT',{draft:'Saved draft'}));
  bridge.onRouteChange('/travel-info?tab=baggage');
  await panel.receive('SUPPORT_CHAT_READY');
  const travel = Object.assign(fakeEmbed(),{id:'travelInfoEmbed'});
  assert.equal(await bridge.handlePageChatMessage(home,pageChat('home')),false);
  await bridge.handlePageChatMessage(travel,pageChat('travel'));
  showScheduledGreeting();
  assert.equal(travel.sent.find(m=>m.type==='SUPPORT_CHAT_RESTORE').payload.draft,'Saved draft');
  assert.equal(travel.sent.find(m=>m.type==='SUPPORT_CHAT_OPEN').payload.mode,'ALEXANDRA_AGENT');
  assert.equal(travel.sent.some(m=>m.payload.greeting),false);
  assert.equal(JSON.stringify(travel.sent).includes(directSession.ticket),false);
  assert.equal(requests.length,0);
  assert.equal(starts,1);
  bridge.onRouteChange('/native-store');
  assert.equal(panel.visible,true);
  assert.equal(panel.classes.has('skandi-alexandra-host-inactive'),false);
  assert.equal(travel.sent.at(-1).type,'SUPPORT_CHAT_FORCE_CLOSE');
});

test('a current Wix section and a compiled receiver share one active conversation in either load order', async () => {
  for (const globalFirst of [true,false]) {
    let starts=0;
    const {bridge,panel} = controller({startAgent:async()=>{ starts++; return {ok:true,session:directSession}; }});
    const page = Object.assign(fakeEmbed(),{id:'flightsEmbed'});
    const globalReady=()=>panel.receive('SUPPORT_CHAT_READY',{agentText:true});
    const localReady=()=>bridge.handlePageChatMessage(page,pageChat('flights'));
    if (globalFirst) await globalReady(); else await localReady();
    await bridge.open();
    if (globalFirst) await localReady(); else await globalReady();
    const [active,inactive] = globalFirst ? [panel,page] : [page,panel];
    assert.equal(active.sent.filter(m=>m.type==='SUPPORT_CHAT_OPEN').length,1);
    assert.equal(inactive.sent.at(-1).payload.active,false);
    assert.equal(inactive.sent.some(m=>m.type==='SUPPORT_CHAT_OPEN'),false);
    assert.equal(starts,1);
  }
});

test('LiveKit loads only for a room and a late script cannot connect a retired widget', async t => {
  const {w,send}=widget(t);
  const sdk=()=>w.document.querySelectorAll('script[src*="livekit-client"]');
  send('SUPPORT_CHAT_OPEN',{mode:'ALEXANDRA_AGENT'});
  assert.equal(sdk().length,0);
  for(let i=0;i<2;i++)send('SUPPORT_CHAT_OPEN',{mode:'ALEXANDRA_LIVEKIT',alexandraSession:fakeRoom});
  assert.equal(sdk().length,1);
  send('SUPPORT_CHAT_FORCE_CLOSE',{});
  let rooms=0;
  w.LivekitClient={Room:class {constructor(){rooms++;}}};
  sdk()[0].dispatchEvent(new w.Event('load'));
  await tick();
  assert.equal(rooms,0);
  assert.equal(sdk().length,0);
});

test('a slow chat opens once, a missing script falls back, and navigation cancels a pending request',async()=>{
  const slow=controller();
  const opening=slow.bridge.openFromMobile('early');
  await tick();
  await slow.panel.receive('SUPPORT_CHAT_READY');
  await opening;
  slow.showScheduledGreeting();
  assert.equal(slow.requests.length,1);
  assert.deepEqual(slow.paths,[]);

  const missing=controller();
  const fallback=missing.bridge.openFromMobile('no-widget');
  await tick();
  missing.showScheduledGreeting();
  await fallback;
  assert.deepEqual(missing.paths,[SITE_MAP.support]);

  const leaving=controller();
  const cancelled=leaving.bridge.openFromMobile('leaving');
  await tick();
  leaving.bridge.onRouteChange('/riaintra');
  leaving.showScheduledGreeting();
  await cancelled;
  assert.deepEqual(leaving.paths,[]);
  assert.equal(leaving.requests.length,0);
});

function hotelCatalog() {
  return { ok:true, records:[
    { id:'s', entityType:'CITY', name:'Stockholm' },
    { id:'a', entityType:'AREA', name:'Norrmalm', parentEntityId:'s' },
    { id:'center one', entityType:'HOTEL', name:'Test <b>Inn</b>', parentEntityId:'a',
      details:{distanceToCenter:'0', officialStarRating:4, facilities:['Pool'], internal:'hidden-cost'},
      commercial:{ cost:'hidden-cost' }, localized:[{ language:'SV', shortDescription:'Lugnt läge nära stationen.' }],
      media:[{role:'HERO',url:'https://example.test/lobby.jpg'}, { role:'THUMBNAIL',url:'wix:image://v1/photo.jpg/test.jpg' }] },
    { id:'terminal', entityType:'HOTEL', name:'Test Airport', details:{city:'Stockholm',distanceToCenter:42},
      media:[{role:'CARD',url:'javascript:alert(1)'}] },
    { id:'wrong', entityType:'HOTEL', name:'Wrong City', details:{city:'Oslo',distanceToCenter:1} },
    { id:'draft', entityType:'HOTEL', name:'Draft', parentEntityId:'s', status:'DRAFT', details:{distanceToCenter:1} },
    { id:'hidden', entityType:'HOTEL', name:'Hidden', parentEntityId:'s', customerVisible:false },
  ]};
}

test('hotel search separates city, airport and named requests, respects missing data and deduplicates media', () => {
  const catalog=hotelCatalog();
  const search=input=>hotels.alexandraHotels(catalog, input, 'SV');
  const city=search({place:'STÓCKHOLM',preferences:'center quiet pool'});
  assert.equal(city.length,1);
  assert.equal(city[0].facts.centerKm,0);
  assert.equal(city[0].facts.location,'Norrmalm, Stockholm');
  assert.equal(city[0].facts.summary,'Lugnt läge nära stationen.');
  assert.equal(city[0].image,'https://static.wixstatic.com/media/photo.jpg');
  assert.equal(search({place:'Stockholm',preferences:'airport'})[0].image,'');
  assert.equal(search({place:'Stockholm',hotel:'Wrong City'}).length,0);
  assert.equal(search({hotel:'Test Airport'}).length,1);
  assert.equal(search({place:'Stockholm', preferences:'spa'}).length,0);
  assert.equal(search({place:'No Such City'}).length,0);
  assert.throws(()=>search({}),/MISSING_PLACE/);
  assert.throws(()=>hotels.alexandraHotels({ok:false}, {place:'Stockholm'},'EN'),/UNAVAILABLE/);
  catalog.records.push({...catalog.records[2],id:'another',name:'Annex'}, {...catalog.records[2],id:'same'});
  const list=search({place:'Stockholm'});
  assert.equal(list.length,3);
  assert.equal(list[2].image,'https://example.test/lobby.jpg');
  assert.doesNotMatch(JSON.stringify(list), /hidden-cost|javascript:|Draft|Hidden|Wrong City/);
});

test('hotel RPC connects the real widget to Wix and Explore, then opens only the selected canonical hotel',async t=>{
  const ui=await liveWidget(t, { earlyAgent:true, context:{language:'sv-SE'} });
  ui.subscribe();
  const calls=[];
  const {panel,paths,store}=controller({startAgent:async()=>({ok:true,session:fakeRoom}),
    catalog:async input=>{ calls.push(input); return hotelCatalog(); },
    info:async input=>({ok:true,airlines:[{name:'Air Test',baggageAllowance:input.language+' cabin bag',cost:'secret'}]})});
  const instance=ui.sent[0].payload.instance;
  await panel.receive('SUPPORT_CHAT_READY',{agentText:true},instance);
  await panel.receive('SUPPORT_CHAT_START_ALEXANDRA',{},instance);
  const deliver=async msg=>panel.receive(msg.type,{...msg.payload,requestId:msg.requestId},instance);
  const rpc=async(name,args)=>{
    const result=ui.room.rpc.get(name)({callerIdentity:ui.agent.identity,payload:JSON.stringify(args)});
    const lookup=ui.sent.at(-1);
    assert.equal(lookup.type,'SUPPORT_CHAT_LOOKUP');
    await deliver(lookup);
    const response=panel.sent.at(-1);
    assert.equal(response.type,'SUPPORT_CHAT_LOOKUP_RESULT');
    ui.send(response.type,response.payload);
    return JSON.parse(await result);
  };
  assert.match(ui.id('alexWelcome').textContent,/Hej, jag heter Alexandra/);
  ui.fill({input:'Stockholm'});
  ui.id('sendBtn').click();
  await tick();
  const reply=text=>ui.room.reply({readAll:async()=>text},ui.agent);
  await reply('Where in Stockholm?');
  ui.fill({input:'a city center'});
  ui.id('sendBtn').click();
  await tick();
  const answer=await rpc('find_skandi_hotels',{place:'Stockholm',preferences:'center',image:'https://untrusted.example',path:'/staff'});
  assert.equal(answer.shown,1);
  assert.equal(answer.results[0].name,'Test Inn');
  assert.doesNotMatch(JSON.stringify(answer),/photo.jpg|hotelId|hidden-cost|center one|Airport|untrusted/);
  assert.equal(calls.length,1);
  assert.deepEqual(Object.keys(calls[0]),['force']);
  await reply('- **Test Inn** <img src=x> in the centre.');
  const messages=ui.id('messages');
  assert.match(messages.textContent,/• Test Inn <img src=x>/);
  assert.doesNotMatch(messages.textContent,/\*\*|Airport|Checking|Söker/);
  assert.equal(messages.querySelectorAll('img').length,1);
  const photo=messages.querySelector('.alex-stay img');
  assert.equal(photo.src,'https://static.wixstatic.com/media/photo.jpg');
  photo.dispatchEvent(new ui.w.Event('error'));
  assert.equal(photo.src,'https://example.test/lobby.jpg');
  photo.dispatchEvent(new ui.w.Event('error'));
  assert.equal(messages.querySelectorAll('img').length,0);
  const info=await rpc('search_website_info',{query:'Air Test baggage'});
  assert.equal(info.results[0].summary,'SV cabin bag');
  assert.doesNotMatch(JSON.stringify(info),/secret/);
  assert.doesNotMatch(store.get(storageKey),/photo.jpg|center one|hidden-cost/);
  await panel.receive('SUPPORT_CHAT_OPEN_HOTEL',{key:'other',path:'/staff'},instance);
  assert.deepEqual(paths,[]);
  messages.querySelector('button.alex-stay').click();
  await deliver(ui.sent.at(-1));
  const url=new URL(paths[0],'https://example.test');
  assert.equal(url.pathname,getSiteRoute('hotelList'));
  assert.equal(url.searchParams.get('hotelId'),'center one');
  assert.equal(url.searchParams.get('view'),'hotel');
  assert.equal(url.searchParams.get('city'),'stockholm');
  assert.equal(paths.length,1);
});

test('hotel lookups reject unrelated participants, stale frames, timed out results and closed rooms',async t=>{
  const timers=new Map(), ui=await liveWidget(t,{earlyAgent:true,timers});
  const invoke=callerIdentity=>ui.room.rpc.get('find_skandi_hotels')({callerIdentity,payload:'{"place":"Stockholm"}'});
  assert.equal(JSON.parse(await invoke('visitor')).ok,false);
  assert.equal(ui.sent.some(m=>m.type==='SUPPORT_CHAT_LOOKUP'),false);
  const waiting=invoke('alexandra');
  const id=ui.sent.at(-1).requestId;
  const result={requestId:id,ok:true,source:'SKANDI_EXPLORE',results:[],cards:[{name:'Late'}]};
  ui.send('SUPPORT_CHAT_LOOKUP_RESULT',{...result,instance:'expired'});
  timers.get(8500)();
  assert.equal(JSON.parse(await waiting).ok,false);
  ui.send('SUPPORT_CHAT_LOOKUP_RESULT',result);
  assert.equal(ui.id('messages').querySelector('.alex-stay'),null);
  const pending=invoke('alexandra');
  ui.send('SUPPORT_CHAT_FORCE_CLOSE',{});
  assert.equal(JSON.parse(await pending).ok,false);
  assert.equal(JSON.parse(await invoke('alexandra')).ok,false);
});

test('hotel links stay off checkout and no result survives a change of visitor',async()=>{
  let calls=0, complete;
  const input={kind:'hotels',place:'Stockholm',requestId:'one'};
  const {panel,paths,bridge}=controller({initialPath:getSiteRoute('bookingFlow'),startAgent:async()=>({ok:true,session:fakeRoom}),
    catalog:async()=>++calls===1 ? hotelCatalog() : new Promise(resolve=>{complete=resolve;})});
  await panel.receive('SUPPORT_CHAT_READY',{agentText:true});
  await panel.receive('SUPPORT_CHAT_LOOKUP',input);
  assert.equal(calls,0);
  await panel.receive('SUPPORT_CHAT_START_ALEXANDRA');
  await panel.receive('SUPPORT_CHAT_LOOKUP',input,'different-widget');
  assert.equal(calls,0);
  await panel.receive('SUPPORT_CHAT_LOOKUP',input);
  assert.ok(panel.sent.at(-1).payload.cards.every(c=>!c.key));
  await panel.receive('SUPPORT_CHAT_OPEN_HOTEL',{key:'one/0'});
  assert.deepEqual(paths,[]);
  const pending=panel.receive('SUPPORT_CHAT_LOOKUP',{...input,requestId:'two'});
  bridge.clear();
  complete(hotelCatalog());
  await pending;
  assert.equal(panel.sent.filter(m=>m.type==='SUPPORT_CHAT_LOOKUP_RESULT').length,1);
});

test('the compiled hotel widget takes precedence over a text-only panel for new chats',async()=>{
  for (const globalFirst of [true,false]) {
    const {bridge,panel}=controller({startAgent:async()=>({ok:true,session:fakeRoom})});
    const page=Object.assign(fakeEmbed(),{id:'flightsEmbed'});
    const older=()=>panel.receive('SUPPORT_CHAT_READY',{agentText:true});
    const newer=()=>bridge.handlePageChatMessage(page,pageChat('flights','SUPPORT_CHAT_READY',{hotelCards:true}));
    if (globalFirst) { await older(); await newer(); } else { await newer(); await older(); }
    await bridge.open();
    assert.equal(page.sent.filter(m=>m.type==='SUPPORT_CHAT_OPEN' && m.payload.alexandraSession?.sessionId===fakeRoom.sessionId).length,1);
    assert.equal(panel.sent.some(msg=>msg.type==='SUPPORT_CHAT_OPEN'),false);
  }
});

test('mobile chat opens without summoning the keyboard and preserves an early tap and a draft',t=>{
  const {w,id}=widget(t,{open:false,draft:'Stockholm',messages:[{role:'assistant',content:'A question'}]});
  const timers=new Map();
  w.setTimeout=(fn,ms)=>{timers.set(ms,fn);return ms;};
  w.clearTimeout=ms=>timers.delete(ms);
  w.matchMedia=()=>({matches:true});
  id('launcher').click();
  timers.get(80)();
  assert.equal(w.document.activeElement,w.document.querySelector('.alex-thread'));
  id('alexFind').focus();
  id('alexFind').click();
  assert.equal(w.document.activeElement,id('alexAnswersClose'));
  id('alexLookup').focus();
  assert.equal(w.document.activeElement,id('alexLookup'));
  id('alexAnswersClose').click();
  assert.equal(w.document.activeElement,id('alexFind'));
  id('closeBtn').click();
  id('launcher').click();
  id('input').focus();
  timers.get(80)();
  assert.equal(w.document.activeElement,id('input'));
  assert.equal(id('input').value,'Stockholm');
});

test('Alexandra follows keyboard height and leaves deliberate zoom alone',t=>{
  const {w,id}=widget(t,{open:false,draft:'Keep typing'});
  const viewport=new w.EventTarget();
  Object.assign(viewport,{height:800,scale:1});
  Object.defineProperty(w,'visualViewport',{value:viewport});
  const height=()=>id('launcher').parentElement.style.getPropertyValue('--vvh');
  w.dispatchEvent(new w.Event('resize'));
  assert.equal(height(),'800px');
  id('launcher').click();
  id('input').focus();
  viewport.height=425;
  w.dispatchEvent(new w.Event('resize'));
  assert.equal(height(),'425px');
  viewport.scale=1.75;
  viewport.height=243;
  w.dispatchEvent(new w.Event('resize'));
  assert.equal(height(),'425px');
  viewport.scale=1;
  viewport.height=800;
  w.dispatchEvent(new w.Event('resize'));
  assert.equal(height(),'800px');
  assert.equal(id('input').value,'Keep typing');
});

test('Home checkout keeps help in place and restores normal navigation after closing',async()=>{
  const {bridge,paths}=controller({initialPath:'/'});
  const home=Object.assign(fakeEmbed(),{id:'htmlHome'});
  const send=(type,data)=>bridge.handlePageChatMessage(home,pageChat('home',type,data));
  await send('SUPPORT_CHAT_READY');
  await send('SUPPORT_CHAT_CHECKOUT_CONTEXT',{active:true});
  assert.equal(home.sent.at(-1).payload.area,'checkout');
  assert.equal(home.sent.at(-1).payload.shortcuts.length,0);
  await send('SUPPORT_CHAT_NAVIGATE',{shortcut:'myTrips'});
  await send('SUPPORT_CHAT_NAVIGATE',{path:'/travel-info'});
  assert.deepEqual(paths,[]);
  await send('SUPPORT_CHAT_CHECKOUT_CONTEXT',{active:false});
  await send('SUPPORT_CHAT_NAVIGATE',{shortcut:'myTrips'});
  assert.deepEqual(paths,[getSiteRoute('myTrips')]);
});

test('a market change follows Alexandra into an existing room without editing the transcript',async t=>{
  const {w,id,fill,room,rooms,agent,subscribe,sent,outbound}=await liveWidget(t,{earlyAgent:true});
  subscribe();
  await tick();
  for(const [language,name,message] of [['SV','Swedish','Hi'],['NO','Norwegian Bokmål','Tack'],['FI','Finnish','Where next?']]){
    w.skandiMarket={chosen:true,settings:{language}};
    w.dispatchEvent(new w.CustomEvent('skandi:market-change',{detail:{language}}));
    fill({input:message});
    id('sendBtn').click();
    await tick();
    assert.deepEqual(outbound.at(-1),['[SKANDI website · reply in '+name+']\n'+message,'lk.chat']);
    assert.doesNotMatch(id('messages').textContent,/SKANDI website/);
    assert.equal(sent.filter(m=>m.type==='SUPPORT_CHAT_SNAPSHOT').at(-1).payload.messages.at(-1).content,message);
    await room.reply({readAll:async()=> 'OK'},agent);
  }
  assert.equal(rooms.length,1);
});
