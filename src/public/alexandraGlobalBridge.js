// Wix owns the public chat host and the browser-tab conversation.
import { session } from 'wix-storage-frontend';
import { currentMember } from 'wix-members-frontend';
import { getDestinationFlowCatalog } from 'backend/SKANDI_CORE/destinationFlow.web';
import { getPublicTravelInfoPayload } from 'backend/SKANDI_CORE/publicContent.web';
import { alexandraHotels } from 'public/alexandraHotels';
import { matchTravelInfo, travelLanguage, travelText } from 'public/alexandraTravelSearch';
import {
  startAlexandraLiveKitSession,
  startAlexandraChatSession,
  sendAlexandraAgentMessage,
  getCustomerSupportBootstrap,
  createCustomerSupportCase,
  getCustomerSupportCase,
  requestCustomerHumanHandoff,
  addCustomerLiveSupportMessage
} from 'backend/SKANDI_CORE/customerSupport.web';
import { PAGE_BUILD_INTEGRATIONS, SITE_MAP, getSiteRoute, isSafeInternalRoute, normalizeSitePath, resolveBuildRoute } from 'public/siteMap';

export const ALEXANDRA_GLOBAL_PANEL_ID = '#skandiAlexandraGlobalEmbed';
export const LEGACY_LAUNCHER_ID = '#skandiAlexandraLauncherEmbed';
const CHAT_SOURCE = 'SKANDI_SUPPORT_CHAT';
const STORAGE_KEY = 'skandi_alexandra_livekit_chat_v12';
const LEGACY_KEY = 'skandi_alexandra_wix_ai_chat_v127';
const GREETING_KEY = 'skandi_alexandra_greeting_seen';
const GREETING_DELAY_MS = 2600;
const LOCALES = { EN: 'en-US', SV: 'sv-SE', NO: 'nb-NO', DA: 'da-DK', FI: 'fi-FI' };
const AVATAR = {
  avatarAssetKey: 'alexandra-support-avatar',
  avatarVideoUrl: 'https://video.wixstatic.com/video/394052_b44198f20fc44baa90b3fc03d87602ea/1080p/mp4/file.mp4',
  playbackRate: 0.75,
  displayName: 'Alexandra',
  role: 'SKANDI Digital Customer Service Assistant',
  provider: 'LiveKit'
};
const clean = (value, max) => String(value ?? '').trim().slice(0, max);
const object = value => value && typeof value === 'object' && !Array.isArray(value) ? value : {};
let bridge;

function conversation(value = {}) {
  const messages = Array.isArray(value.messages) ? value.messages : [];
  const human = object(value.human);
  return {
    open: value.open === true,
    messages: messages.slice(-18).filter(item => ['user', 'assistant', 'agent'].includes(item?.role))
      .map(item => ({ role: item.role, content: clean(item.content, 1700) })).filter(item => item.content),
    draft: String(value.draft ?? '').slice(0, 2000),
    caseId: clean(value.caseId, 160),
    resumeTicket: clean(value.resumeTicket, 1550),
    expired: value.expired === true,
    human: ['live', 'queued', 'closed'].includes(human.status) ? { status: human.status, message: clean(human.message, 500) } : null
  };
}

function readSaved() {
  try {
    const saved = JSON.parse(session.getItem(STORAGE_KEY) || 'null');
    if (saved?.memberId) return saved;
    const legacy = saved || JSON.parse(session.getItem(LEGACY_KEY) || '{}');
    return { memberId: session.getItem(STORAGE_KEY + '_identity'), ...conversation(legacy), open: false };
  } catch (_) { return {}; }
}

function save(memberId, state) {
  try {
    // Store only the bounded transcript and the scoped resume ticket in this tab.
    // LiveKit join JWTs and customer/agent connection credentials stay in memory.
    const snapshot = { memberId, ...conversation(state) };
    let json = JSON.stringify(snapshot);
    // Leave room in Wix's 50 KB session store for the site's other state.
    while (json.length > 9000 && snapshot.messages.length) {
      snapshot.messages.shift();
      json = JSON.stringify(snapshot);
    }
    session.setItem(STORAGE_KEY, json);
    session.removeItem(STORAGE_KEY + '_identity');
    session.removeItem(LEGACY_KEY);
  } catch (_) { console.warn('[Alexandra] Browser-tab state could not be saved.'); }
}

function post(host, type, payload = {}, requestId = '') {
  try {
    host?.element.postMessage({ source: 'SKANDI_WIX_PARENT', type, requestId, payload: { ...payload, instance: host.instance, requestId } });
  } catch (_) { /* Wix may be replacing the component during navigation. */ }
}

function widgetVisibility(element, visible, expanded = false, greeting = false) {
  try {
    // Wix supports custom CSS classes on Sections. The iframe itself has a fixed editor size.
    const section = element.parent;
    if (section?.type === '$w.Section' && section.customClassList) {
      section.customClassList.add('skandi-alexandra-host');
      if (visible) section.customClassList.remove('skandi-alexandra-host-inactive');
      else section.customClassList.add('skandi-alexandra-host-inactive');
      if (expanded) section.customClassList.add('skandi-alexandra-host-open');
      else section.customClassList.remove('skandi-alexandra-host-open');
      if (greeting && !expanded) section.customClassList.add('skandi-alexandra-host-greeting');
      else section.customClassList.remove('skandi-alexandra-host-greeting');
    }
  } catch (_) {}
  try {
    const update = visible ? element.show() : element.hide();
    Promise.resolve(update).catch(() => {});
  } catch (_) {}
}

export function bindAlexandraGlobal({ wixSelector, navigate, enabled, settings, verifyHandshake, initialPath = '' }) {
  if (bridge) {
    bridge.onRouteChange(initialPath);
    return bridge;
  }

  const hosts = new Map();
  const bound = new WeakSet();
  let path = initialPath, currentHost, panelElement, state = conversation(), memberId, bootstrap, profilePromise;
  let pageKey, inlineBinding, homeCheckout = false;
  let generation = 0, launch, alexandraRoom, humanRoom, pendingOpen;
  function finishPendingOpen(result = true) {
    if (!pendingOpen) return;
    const waiting = pendingOpen;
    pendingOpen = null;
    clearTimeout(waiting.timer);
    waiting.complete(result);
  }
  // The signed direct-agent continuation is never posted to an iframe or saved in tab storage.
  let agentSession;
  const inFlight = new Map();
  const hotelLinks = new Map();
  // Keep only opaque operation IDs in memory, never messages or case details.
  const acknowledged = new Set();
  // Only the master resolves shortcut names to public routes. Checkout never
  // offers a shortcut away from the in-progress booking.
  function travelTools() {
    const here = key => path === getSiteRoute(key).split('?')[0];
    const checkout = homeCheckout || ['bookingFlow', 'storeCheckout'].some(here);
    const area = checkout ? 'checkout'
      : ['country','destinations','hotelList','hotels','tours','packages','carRental'].some(here) ? 'explore'
      : ['flights','travelInfo','flightStatus','baggageAllowance'].some(here) ? 'flight'
      : ['myProfile','storeConfirmation','club'].some(here) ? 'account' : 'general';
    const shortcuts = checkout ? [] : ['myTrips','travelInfo','destinations','flightStatus'].filter(key => !here(key));
    return { area, shortcuts };
  }
  let travelGuidePath = "";
  let greetingTimer, greetingOwner, greetingSeen;
  try { greetingSeen = session.getItem(GREETING_KEY) === '1'; }
  catch (_) { greetingSeen = true; }
  const allowed = () => enabled() && isSafeInternalRoute(path) && !/^\/(?:riaintra|altea|intra|staff|admin|_functions)(?:\/|$)/i.test(path);
  const commit = updates => {
    state = conversation({ ...state, ...updates });
    if (memberId && allowed()) save(memberId, state);
  };

  function widgetContext(host, restore = false) {
    const active = host === currentHost && allowed();
    const ui = {
      active,
      global: host.global || pageKey !== 'support',
      pagePath: path,
      greeting: active && host === greetingOwner && !state.open,
      language: settings()?.language || settings()?.locale,
      ...travelTools()
    };
    if (restore && ui.active) {
      const { open, messages, draft, caseId, human, expired } = state;
      post(host, 'SUPPORT_CHAT_RESTORE', { ...ui, open, messages, draft, caseId, human, expired });
    } else post(host, 'SUPPORT_CHAT_HOST_STATE', ui);
  }

  function updateSize() {
    if (!panelElement) return;
    const visible = allowed() && (!currentHost || currentHost.global);
    widgetVisibility(panelElement, visible, visible && state.open, visible && Boolean(greetingOwner && currentHost === greetingOwner));
  }

  function rememberGreeting() {
    if (greetingSeen) return false;
    greetingSeen = true;
    try {
      // Claim the tab session before opening the bubble, even across Wix document reloads.
      if (session.getItem(GREETING_KEY) === '1') return false;
      session.setItem(GREETING_KEY, '1');
      return session.getItem(GREETING_KEY) === '1';
    } catch (_) { return false; }
  }

  function clearGreeting() {
    if (greetingTimer !== undefined) {
      clearTimeout(greetingTimer);
      greetingTimer = undefined;
    }
    if (!greetingOwner) return;
    const owner = greetingOwner;
    greetingOwner = undefined;
    updateSize();
    widgetContext(owner);
  }

  function scheduleGreeting(host) {
    if (host !== currentHost || !host.greetingSupported || greetingSeen || greetingTimer !== undefined) return;
    if (state.open || state.draft || state.resumeTicket || state.messages.length || state.caseId) {
      rememberGreeting();
      return;
    }
    greetingTimer = setTimeout(() => {
      greetingTimer = undefined;
      if (!allowed() || currentHost !== host || state.open || !rememberGreeting()) return;
      greetingOwner = host;
      updateSize();
      widgetContext(host);
    }, GREETING_DELAY_MS);
  }

  function selectHost() {
    const global = hosts.get('global'), inline = inlineBinding && hosts.get('inline');
    // An older Wix section cannot handle direct-agent turns. Keep a current
    // sitewide widget across navigation, otherwise use the built-in receiver.
    const newerHotels = inline?.hotelCards && !global?.hotelCards && !(currentHost === global && state.open);
    const keepInline = inline?.agent && (!global?.agent || newerHotels || (currentHost === inline && state.open));
    const preferred = keepInline ? inline : global || inline;
    const next = allowed() ? preferred || null : null;
    if (next === currentHost) return false;
    clearGreeting();
    const previous = currentHost;
    currentHost = next;
    if (previous) post(previous, 'SUPPORT_CHAT_FORCE_CLOSE');
    if (next && memberId) {
      updateSize();
      widgetContext(next, true);
    }
    return Boolean(next);
  }

  function clear() {
    clearGreeting();
    hotelLinks.clear();
    ++generation;
    inFlight.clear();
    acknowledged.clear();
    launch = null;
    alexandraRoom = null;
    agentSession = null;
    humanRoom = null;
    finishPendingOpen();
    bootstrap = null;
    state = conversation();
    try { session.removeItem(STORAGE_KEY);session.removeItem(LEGACY_KEY);session.removeItem(STORAGE_KEY + '_identity'); } catch (_) {}
    for (const host of hosts.values()) post(host, 'SUPPORT_CHAT_FORCE_CLOSE');
    updateSize();
  }

  async function refreshIdentity() {
    if (profilePromise) return profilePromise;
    const pending = (async () => {
      let id = 'guest';
      try { id = clean((await currentMember.getMember())?._id, 120) || 'guest'; } catch (_) {}
      if (memberId === id) return;
      const previous = memberId;
      const saved = previous ? {} : readSaved();
      if (previous || (saved.memberId && saved.memberId !== id)) clear();
      memberId = id;
      if (saved.memberId === id) state = conversation(saved);
      const selected = selectHost();
      if (currentHost && !selected) {
        updateSize();
        widgetContext(currentHost, true);
      }
    })();
    profilePromise = pending;
    try { await pending; } finally { if (profilePromise === pending) profilePromise = null; }
  }

  async function pushBootstrap(host, requestId) {
    const requestGeneration = generation;
    const pending = bootstrap ||= Promise.resolve().then(() => getCustomerSupportBootstrap());
    let data;
    try { data = await pending; }
    catch (_) { if (bootstrap === pending) bootstrap = null; data = {}; }
    if (requestGeneration === generation && host === currentHost && allowed()) {
      post(host, 'SUPPORT_CHAT_BOOTSTRAP', { ...object(data), loggedIn: memberId !== 'guest', alexandra: { ...AVATAR, ...object(data?.alexandra) }, pagePath: path }, requestId);
    }
  }

  function chatError(requestId, message, action = '') {
    if (allowed()) post(currentHost, 'SUPPORT_CHAT_ERROR', { message, action }, requestId);
  }

  function publishRoom(host, session, type, requestId) {
    if (host !== currentHost || !allowed()) return;
    if (type === 'HUMAN') {
      post(host, 'SUPPORT_CHAT_HUMAN_HANDOFF', { ...state.human, caseId: state.caseId, livekitSession: session, resume: true }, requestId);
      return;
    }
    const { resumeTicket, ...room } = session;
    post(host, 'SUPPORT_CHAT_OPEN', { mode: 'ALEXANDRA_LIVEKIT', alexandraSession: room, open: state.open, loggedIn: memberId !== 'guest' }, requestId);
  }

  async function connect(host, requestId = '', retry = false) {
    if (!host || launch || !allowed()) return;
    if (state.human && state.human.status !== 'live') return;
    if (state.expired && !retry) return;
    const selectedGeneration = generation;
    const pending = (async () => {
      try {
        if (state.human?.status === 'live') {
          const room = humanRoom?.expires > Date.now() && !retry ? humanRoom.session :
            (await getCustomerSupportCase({ caseId: state.caseId, resumeLiveChat: true }))?.livekitSession;
          if (selectedGeneration !== generation || !allowed()) return;
          if (!room) {
            commit({ human: { status: 'closed', message: 'This live chat has ended. You can follow up in your support case.' } });
            publishRoom(currentHost, null, 'HUMAN', requestId);
            return;
          }
          humanRoom = { session: room, expires: Date.now() + 14 * 60 * 1000 };
          publishRoom(currentHost, room, 'HUMAN', requestId);
          return;
        }

        if (host.agent && agentSession && !retry) {
          post(host, 'SUPPORT_CHAT_OPEN', { mode:'ALEXANDRA_AGENT', open:state.open }, requestId);
          return;
        }
        if (alexandraRoom?.expires > Date.now() && alexandraRoom.instance === host.instance && !retry) {
          publishRoom(currentHost, alexandraRoom.session, 'ALEXANDRA', requestId);
          return;
        }
        const siteSettings = settings();
        const resumeTicket = state.resumeTicket;
        const start = host.agent && !resumeTicket ? startAlexandraChatSession : startAlexandraLiveKitSession;
        const result = await start({
          locale: siteSettings.locale || LOCALES[siteSettings.language],
          currency: siteSettings.currency,
          pagePath: travelGuidePath || path,
          ...(resumeTicket ? { resumeTicket } : {})
        });
        if (selectedGeneration !== generation || !allowed()) return;
        if (result?.code === 'ALEXANDRA_SESSION_ENDED') {
          alexandraRoom = null;
          commit({ resumeTicket: '', expired: true });
          chatError(requestId, 'The live session ended. Your messages are here. Try sending again to start a new connection.', 'connect');
          return;
        }
        const room = object(result?.session);
        if (result?.ok && room.transport === 'OPENAI_TEXT' && room.ticket && host.agent) {
          agentSession = room;
          alexandraRoom = null;
          commit({ resumeTicket:'', expired:false });
          if (currentHost?.agent) post(currentHost,'SUPPORT_CHAT_OPEN',{ mode:'ALEXANDRA_AGENT', open:state.open },requestId);
          return;
        }
        if (!result?.ok || !room.sessionId || !room.url || !room.token || !room.roomName) throw new Error('Unconfirmed LiveKit session');
        agentSession = null;
        alexandraRoom = { session: room, expires: Date.now() + 14 * 60 * 1000, instance: currentHost?.instance };
        commit({ resumeTicket: room.resumeTicket, expired: false });
        publishRoom(currentHost, room, 'ALEXANDRA', requestId);
      } catch (_) {
        if (selectedGeneration === generation) chatError(requestId, 'Chat could not connect. Your messages are still here. Please try again.', 'connect');
      }
    })();
    launch = pending;
    try { await pending; } finally { if (launch === pending) launch = null; }
  }

  async function open({ mode = 'ALEXANDRA', payload = {}, requestId = '', retry = false } = {}) {
    if (!allowed()) return false;
    const contextPath=clean(payload.contextPath,300);
    if(path===SITE_MAP.travelInfo&&contextPath.startsWith(SITE_MAP.travelInfo+"?")&&isSafeInternalRoute(contextPath))travelGuidePath=contextPath;
    rememberGreeting();
    clearGreeting();
    await refreshIdentity();
    if (!allowed()) return false;
    if (!currentHost) {
      // An uninstalled receiver must still fall back to the Help Center.
      if (!panelElement && !inlineBinding?.embedIds.some(id => wixSelector(id)?.onMessage)) return false;
      // An older page may have the correct HTML ID but no chat script. Allow
      // the widget's ready retries, then return to the caller's help fallback.
      finishPendingOpen();
      return new Promise(complete => {
        pendingOpen = { request: { mode, payload, requestId, retry }, complete,
          timer: setTimeout(() => finishPendingOpen(false), 4000) };
      });
    }
    const host = currentHost, openGeneration = generation;
    const suggestion = clean(payload.suggestion, 400);
    if (suggestion && !state.draft && !state.human) {
      commit({ draft: suggestion });
      widgetContext(host, true);
    }
    commit({ open: true });
    updateSize();
    post(host, 'SUPPORT_CHAT_HOST_STATE', { active: true, open: true, global: host.global || pageKey !== 'support', pagePath: path, ...travelTools() }, requestId);
    if (mode === 'FORM') {
      await pushBootstrap(host, requestId);
      if (openGeneration === generation && host === currentHost) post(host, 'SUPPORT_CHAT_OPEN', { mode, formPrefill: payload }, requestId);
    } else if (mode === 'HUMAN') {
      await pushBootstrap(host, requestId);
      if (openGeneration !== generation || host !== currentHost) return true;
      if (state.human) await connect(host, requestId);
      else {
        post(host, 'SUPPORT_CHAT_OPEN', { mode: 'HANDOFF_PENDING' }, requestId);
        await runAction('SUPPORT_CHAT_START_HUMAN', payload, requestId);
      }
    } else {
      void pushBootstrap(host, requestId);
      await connect(host, requestId, retry);
    }
    return true;
  }

  function restoreConnection(host) {
    // Navigation can briefly expose an older section before the next page is
    // ready. It must not turn an active direct session into a new room.
    if (agentSession && !host.agent) return;
    if (state.open) return open();
    if (state.resumeTicket || state.human?.status === 'live') return connect(host);
  }

  async function askAgent(host, payload, requestId) {
    const type = 'SUPPORT_CHAT_AGENT_MESSAGE', operation = type + '/' + requestId;
    const message = typeof payload.content === 'string' ? payload.content.trim() : '';
    if (!requestId || !host.agent || !agentSession || state.human || !state.open ||
        !message || message.length > 2000 || acknowledged.has(operation) || inFlight.has(type)) return;
    const started = generation, selected = agentSession;
    inFlight.set(type,requestId);
    let timer, reference = '';
    try {
      const site = settings() || {};
      const result = await Promise.race([
        sendAlexandraAgentMessage({ session:selected, message, area:travelTools().area,
          locale:LOCALES[site.language] || site.locale || 'en-US' }),
        new Promise((_,reject) => { timer = setTimeout(() => reject(new Error('Timeout')), 15500); })
      ]);
      if (started !== generation || selected !== agentSession || !allowed() || state.human) return;
      if (!result?.ok || (!result.reply && !['private','noMatch','lookupUnavailable'].includes(result.notice))) {
        if (['AGENT_DISABLED','AGENT_EXPIRED','AGENT_LIMIT'].includes(result?.code)) agentSession = null;
        if (result?.code === 'AGENT_UNAVAILABLE' && typeof result.reference === 'string' &&
            /^AX-\d{2}$/.test(result.reference)) reference = result.reference;
        throw new Error('Agent could not answer');
      }
      if (result.session?.ticket) agentSession = result.session;
      else if (result.notice !== 'private') throw new Error('No continuation');
      acknowledged.add(operation);
      if (acknowledged.size > 64) acknowledged.delete(acknowledged.values().next().value);
      if (host !== currentHost) return; // A replaced frame keeps its draft. Do not post to a different instance.
      const tools = travelTools();
      const nextStep = result.nextStep === 'supportForm' || tools.shortcuts.includes(result.nextStep) ? result.nextStep : '';
      post(host,'SUPPORT_CHAT_AGENT_REPLY',{ reply:clean(result.reply,1700), notice:result.notice,
        sources:result.sources, nextStep },requestId);
    } catch (_) {
      if (started === generation && host === currentHost && allowed() && !state.human) {
        post(host,'SUPPORT_CHAT_ERROR',{action:type,reconnect:!agentSession,reference},requestId);
      }
    } finally {
      clearTimeout(timer);
      if (started === generation && inFlight.get(type) === requestId) inFlight.delete(type);
    }
  }

  async function runAction(type, payload, requestId) {
    const operation = type + '/' + requestId;
    if (requestId && acknowledged.has(operation)) return;
    if (inFlight.has(type)) {
      if (inFlight.get(type) !== requestId) chatError(requestId, 'A request is already in progress.', type);
      return;
    }
    const started = generation;
    inFlight.set(type, requestId);
    let response, result;
    try {
      if (type === 'SUPPORT_CHAT_START_HUMAN') {
        if (payload.resume === true) {
          const caseId = clean(payload.caseId, 160);
          if (!caseId || memberId === 'guest') throw new Error('Member case required');
          // A queued case must stay queued even if the case API can issue a room.
          const queued = payload.status === 'queued';
          const detail = await getCustomerSupportCase({ caseId, resumeLiveChat: !queued });
          if (detail?.case?.caseId !== caseId) throw new Error('Unconfirmed case');
          const closed = ['closed','resolved','cancelled','canceled'].includes(detail.case.status);
          if (!closed && !queued && !detail.livekitSession) throw new Error('No live session');
          result = { caseId, status: closed ? 'closed' : queued ? 'queued' : 'live',
            livekitSession: closed || queued ? undefined : detail.livekitSession };
        } else {
          result = await requestCustomerHumanHandoff({
            caseId: state.caseId || clean(payload.caseId, 160),
            input: { ...object(payload.input), source: 'alexandra-live-chat', sourcePage: path },
            reason: clean(payload.reason || 'Customer requested a human agent.', 2000),
            summary: clean(payload.summary, 6000),
            collectedFields: object(payload.collectedFields),
            transcript: Array.isArray(payload.transcript) ? payload.transcript.slice(-60) : clean(payload.transcript, 12000)
          });
        }
        response = 'SUPPORT_CHAT_HUMAN_HANDOFF';
      } else if (type === 'SUPPORT_CHAT_HUMAN_MESSAGE') {
        if (!state.caseId || state.human?.status !== 'live' ||
            (payload.caseId && payload.caseId !== state.caseId)) throw new Error('No matching active handoff');
        result = await addCustomerLiveSupportMessage({ caseId: state.caseId, content: clean(payload.content, 12000) });
        response = 'SUPPORT_CHAT_HUMAN_MESSAGE_SAVED';
      } else {
        result = await createCustomerSupportCase({ input: { ...object(payload.input), source: 'alexandra-widget', sourceChannel: agentSession ? 'ALEXANDRA' : 'ALEXANDRA_LIVEKIT', sourcePage: path } });
        response = 'SUPPORT_CHAT_CASE_CREATED';
      }
      if (started !== generation || !allowed()) return;
      if (result?.ok === false) throw new Error('Unconfirmed support action');
      if (type === 'SUPPORT_CHAT_HUMAN_MESSAGE' &&
          (!state.caseId || result?.caseId !== state.caseId || !result.sentMessage)) throw new Error('Unconfirmed message');
      if (type === 'SUPPORT_CHAT_START_HUMAN') {
        if (!clean(result?.caseId, 160) || !['live', 'queued', 'closed'].includes(result.status) ||
            (result.status === 'live' && !result.livekitSession)) throw new Error('Unconfirmed human handoff');
        commit({ caseId: result.caseId, human: result, resumeTicket: '' });
        agentSession = null;
        alexandraRoom = null;
        humanRoom = null;
      } else if (type === 'SUPPORT_CHAT_SUBMIT_FORM') {
        if (!clean(result?.caseId, 160)) throw new Error('Unconfirmed support request');
        if (!state.human) commit({ caseId: result.caseId });
      }
      if (result?.livekitSession && response !== 'SUPPORT_CHAT_CASE_CREATED') humanRoom = { session: result.livekitSession, expires: Date.now() + 14 * 60 * 1000 };
      if (requestId) {
        acknowledged.add(operation);
        if (acknowledged.size > 64) acknowledged.delete(acknowledged.values().next().value);
      }
      post(currentHost, response, object(result), requestId);
      if (response === 'SUPPORT_CHAT_CASE_CREATED' && path === SITE_MAP.support) {
        post(hosts.get('inline'), 'PUBLIC_SUPPORT_CASE_CREATED', object(result), requestId);
      }
    } catch (_) {
      if (started === generation) {
        const message = type === 'SUPPORT_CHAT_START_HUMAN' && memberId === 'guest'
          ? 'Sign in to your SKANDI account to contact a live agent.'
          : 'Customer Service could not complete that action. Please try again.';
        chatError(requestId, message, type);
      }
    } finally {
      if (started === generation) inFlight.delete(type);
    }
  }

  // Read exactly the public Explore and Travel Info projections used by the
  // website. Never forward the transcript, session, route or raw catalog to AI.
  function liveHost(host) {
    return host === currentHost && host.agent && allowed() && !agentSession && !state.human &&
      alexandraRoom?.instance === host.instance;
  }

  async function websiteLookup(host, payload, requestId) {
    const kind = payload.kind;
    if (!requestId || !liveHost(host) || !['hotels','info'].includes(kind)) return;
    const selected = alexandraRoom, started = generation, operation = 'lookup/' + kind;
    const current = () => started === generation && selected === alexandraRoom && liveHost(host) &&
      inFlight.get(operation) === requestId;
    const reply = data => post(host, 'SUPPORT_CHAT_LOOKUP_RESULT', data, requestId);
    const unavailable = { ok:false, shown:0, reason:'unavailable' };
    if (inFlight.has(operation)) return reply(unavailable);
    inFlight.set(operation, requestId);
    const timer = setTimeout(() => {
      if (current()) reply(unavailable);
      if (inFlight.get(operation) === requestId) inFlight.delete(operation);
    }, 8000);
    try {
      const site = settings() || {};
      const language = travelLanguage(site.language || site.locale);
      if (kind === 'info') {
        const query = travelText(payload.query, 240);
        if (!query) return reply(unavailable);
        const page = await getPublicTravelInfoPayload({ language });
        if (!current()) return;
        const info = matchTravelInfo(page, query, language);
        const results = info.results.filter(row => row.category !== 'hotel').slice(0, 3)
          .map(({ category, title, code, summary }) => ({ category, title, code, summary }));
        reply({ ok:true, source:info.source, results });
        return;
      }
      const catalog = await getDestinationFlowCatalog({ force:false });
      if (!current()) return;
      const hotels = alexandraHotels(catalog, payload, language);
      const cards = hotels.map(({ facts, path, image, backup }, index) => {
        let key = '';
        if (travelTools().area !== 'checkout' && isSafeInternalRoute(path) &&
            path.startsWith(getSiteRoute('hotelList') + '?')) {
          key = requestId + '/' + index;
          hotelLinks.set(key, { host, path });
          if (hotelLinks.size > 60) hotelLinks.delete(hotelLinks.keys().next().value);
        }
        return { key, image, backup, name:facts.name, location:facts.location, stars:facts.officialStars, centerKm:facts.centerKm };
      });
      reply({ ok:true, source:'SKANDI_EXPLORE', results:hotels.map(item => item.facts), cards });
    } catch (_) {
      if (current()) reply(unavailable);
    } finally {
      clearTimeout(timer);
      if (inFlight.get(operation) === requestId) inFlight.delete(operation);
    }
  }

  async function handle(element, message, global) {
    if (!allowed() || message.source !== CHAT_SOURCE) return;
    const payload = object(message.payload);
    const key = global ? 'global' : 'inline';
    const instance = clean(payload.instance, 90);
    let host = hosts.get(key);
    if (message.type === 'SUPPORT_CHAT_READY') {
      if (!global && !inlineBinding) return;
      if (global && element !== panelElement) return;
      let newWidget = false;
      if (!host || host.instance !== instance || host.element !== element) {
        host = { element, instance, global, greetingSupported: payload.greetingSupported === true,
          agent: Boolean(instance) && payload.agentText === true, hotelCards: payload.hotelCards === true };
        hosts.set(key, host);
        newWidget = true;
      }
      await refreshIdentity();
      if (!allowed() || hosts.get(key) !== host) return;
      const changed = selectHost();
      if (host !== currentHost) {
        widgetContext(host);
        return;
      }
      if (pendingOpen) {
        const opening = open(pendingOpen.request);
        finishPendingOpen(opening);
        await opening;
      } else if (changed || newWidget) {
        await restoreConnection(host);
        if (!instance) await pushBootstrap(host, message.requestId);
      }
      else {
        widgetContext(host);
        if (!instance) await pushBootstrap(host, message.requestId);
      }
      scheduleGreeting(host);
      return;
    }
    if (!host || host !== currentHost || host.element !== element || host.instance !== instance) return;
    const requestId = clean(payload.requestId || message.requestId, 120);
    switch (message.type) {
      case 'SUPPORT_CHAT_START_ALEXANDRA':
        await open({ requestId, retry: payload.reconnect === true || state.expired });
        break;
      case 'SUPPORT_CHAT_AGENT_MESSAGE':
        await askAgent(host, payload, requestId);
        break;
      case 'SUPPORT_CHAT_LOOKUP':
        await websiteLookup(host, payload, requestId);
        break;
      case 'SUPPORT_CHAT_OPEN_HOTEL': {
        const link = hotelLinks.get(payload.key);
        if (link?.host === host && liveHost(host) && state.open && travelTools().area !== 'checkout') {
          commit({ open:false });
          post(host, 'SUPPORT_CHAT_HOST_STATE', { active:true, open:false, global:host.global || pageKey !== 'support', pagePath:path, ...travelTools() });
          updateSize();
          navigate(link.path);
        }
        break;
      }
      case 'SUPPORT_CHAT_SNAPSHOT':
        commit({ messages: payload.messages, draft: payload.draft });
        break;
      case 'SUPPORT_CHAT_PANEL_CLOSE':
        commit({ open: false });
        updateSize();
        break;
      case 'SUPPORT_CHAT_PANEL_OPEN':
        rememberGreeting();
        clearGreeting();
        commit({ open: true });
        updateSize();
        if (state.human || state.resumeTicket) void pushBootstrap(host, requestId);
        break;
      case 'SUPPORT_CHAT_GREETING_DISMISS':
        rememberGreeting();
        clearGreeting();
        break;
      case 'SUPPORT_CHAT_START_HUMAN':
      case 'SUPPORT_CHAT_HUMAN_MESSAGE':
      case 'SUPPORT_CHAT_SUBMIT_FORM':
        await runAction(message.type, payload, requestId);
        break;
      case 'SUPPORT_CHAT_NAVIGATE':
        if (travelTools().area === 'checkout') break;
        if (payload.shortcut) {
          if (travelTools().shortcuts.includes(payload.shortcut)) navigate(getSiteRoute(payload.shortcut));
        } else if (isSafeInternalRoute(payload.path)) navigate(payload.path);
        break;
    }
  }

  function onRouteChange(nextPath) {
    travelGuidePath="";
    const previousPath = path;
    const route = nextPath || '/';
    path = isSafeInternalRoute(route) ? normalizeSitePath(route) : '';
    pageKey = resolveBuildRoute(path)?.key;
    const binding = PAGE_BUILD_INTEGRATIONS[pageKey];
    inlineBinding = binding?.components?.some(component => component.key === 'support-chat') ? binding : null;
    if (path !== previousPath) { homeCheckout = false; clearGreeting(); }
    let panel;
    try {
      const old = wixSelector(LEGACY_LAUNCHER_ID);
      if (old) Promise.resolve(old.hide()).catch(() => {});
    } catch (_) {}
    try { panel = wixSelector(ALEXANDRA_GLOBAL_PANEL_ID); } catch (_) {}
    panelElement = panel && typeof panel.onMessage === 'function' ? panel : null;
    if (hosts.get('global')?.element !== panelElement) hosts.delete('global');
    if (panelElement && !bound.has(panel)) {
      bound.add(panel);
      panel.onMessage(event => handle(panel, object(event?.data), true));
    }
    if (!allowed()) {
      clearGreeting();
      hotelLinks.clear();
      for (const host of hosts.values()) post(host, 'SUPPORT_CHAT_FORCE_CLOSE');
      hosts.clear();
      currentHost = null;
      finishPendingOpen();
      launch = null;
      alexandraRoom = null;
      agentSession = null;
      humanRoom = null;
      ++generation;
      inFlight.clear();
      acknowledged.clear();
      if (panel) widgetVisibility(panel, false);
      return;
    }
    if (path !== previousPath) {
      hosts.delete('inline');
      finishPendingOpen();
    }
    const changed = selectHost();
    if (changed) void restoreConnection(currentHost);
    else if (currentHost) widgetContext(currentHost);
    // An existing frame may survive Wix navigation. Request its current instance,
    // without disconnecting it or triggering a new provider dispatch.
    if (panel) {
      updateSize();
      post({ element: panel }, 'SUPPORT_CHAT_PING');
    }
  }

  bridge = {
    onRouteChange, open, clear, refreshIdentity,
    handleSupportMessage: (embed, message) => {
      if (pageKey === 'support') return handle(embed, message, false);
    },
    async handlePageChatMessage(embed, message) {
      if (message?.type === 'DESTINATION_OPEN_ALEXANDRA') {
        const registered = ['country', 'hotelList'].some(key => path === getSiteRoute(key) &&
          PAGE_BUILD_INTEGRATIONS[key]?.embedIds?.includes(`#${embed?.id}`));
        if (!allowed() || !registered || message.source !== CHAT_SOURCE) return false;
        const suggestion = clean(message.payload?.suggestion, 400).replace(/[\x00-\x1f]/g, ' ');
        if (!(await open({ payload: { suggestion } }))) {
          if (!allowed()) return true;
          commit({ open: true, draft: state.draft || (state.human ? '' : suggestion) });
          navigate(SITE_MAP.support);
        }
        return true;
      }
      // The Help Center controller forwards its own component exactly once.
      if (!allowed() || !inlineBinding || pageKey === 'support' || message?.source !== CHAT_SOURCE) return false;
      const owner = inlineBinding.binding === 'handshake'
        ? verifyHandshake?.(embed, pageKey) === true
        : inlineBinding.embedIds.includes('#' + String(embed?.id || '').replace(/^#/, ''));
      if (!owner) return false;
      if (message.type === 'SUPPORT_CHAT_CHECKOUT_CONTEXT') {
        if (pageKey !== 'home' || typeof message.payload?.active !== 'boolean') return false;
        homeCheckout = message.payload.active;
        hotelLinks.clear();
        if (currentHost) widgetContext(currentHost);
        return true;
      }
      await handle(embed, message, false);
      return true;
    },
    reportSupportCase(result, requestId) {
      if (!allowed() || pageKey !== 'support' || !result?.caseId || state.human) return;
      commit({ caseId: result.caseId });
      post(currentHost, 'SUPPORT_CHAT_CASE_CREATED', result, requestId);
    },
    async openFromMobile(requestId) {
      if (!allowed()) return;
      if (!(await open({ requestId }))) {
        commit({ open: true });
        navigate(SITE_MAP.support);
      }
    }
  };
  onRouteChange(initialPath);
  return bridge;
}

export function getAlexandraGlobal() { return bridge; }
