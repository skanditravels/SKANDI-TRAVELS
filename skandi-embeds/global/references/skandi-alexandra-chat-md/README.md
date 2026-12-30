# SKANDI ALEXANDRA — V12.7 SITEWIDE ALEXANDRA GLOBAL CHAT

> Current document: `skandi-embeds/global/references/skandi-alexandra-chat-md/README.md`. Original reference: `HTML_REF/skandi/Alexandra Chat.md`.


## INFO / LOG

- 2026-12-29 — The active public shell and Alexandra now use an 18 px mobile field minimum and preserve focus when chat opens. See `skandi-embeds/global/alexandra/README.md` for the current behaviour.

- 2026-12-28 — The active public widget now introduces Alexandra and displays Explore hotel cards through LiveKit client tools. See `skandi-embeds/global/alexandra/README.md` for the current Wix bridge and Travel Info lookup. This reference remains historical.

- 2026-12-28 — The [active shared widget](../../alexandra/README.md) waits for the agent, silently subscribes to its output and displays streamed text. The archived implementation below remains unchanged.
- 2026-12-28 — The [current public page build](../../alexandra/README.md) includes Alexandra automatically. Existing GitHub receivers need no additional Wix HTML. The separate section instructions below apply only to historical installations.
- 2026-12-28 — The [current shared widget and provider configuration](../../alexandra/README.md) support an optional direct OpenAI agent. LiveKit remains the default. Keep the HTML and provider instructions below as historical records.
- Wix site: SKANDI TRAVELS, Wix Studio.
- System: customer-facing SKANDI only. Exclude staff/ALTEA/RIA INTRA pages.
- Wix site-master HTML Component: `#skandiAlexandraGlobalEmbed` (NEW, add in Wix Studio site elements; pin to page bottom left).
- Runtime source: `WIX_HTML/Alexandra Global Chat.html` (complete, identical to HTML source below).
- Required site Velo host: current `src/pages/masterPage.js` invoking `src/public/alexandraGlobalBridge.js` (masterPage.js binding now provided from the user-supplied 2026-10-21 Wix source, preserving newer custom logo assets).
- Purpose: Site-wide persistent conversation panel, hidden until launched, Wix AI SDK through canonical support web facade. [SUPERSEDED by 2026-10-22 LiveKit restoration below.]
- Message source: `SKANDI_SUPPORT_CHAT` for panel; `SKANDI_ALEXANDRA_LAUNCHER` for launcher; parent replies source `SKANDI_WIX_PARENT`.
- Canonical backend: `backend/SKANDI_CORE/customerSupport.web.js` → `alexandraWixAi.js` + `alexandraKnowledge.js` for AI answers; customerSupport.js for authorized case creation; no duplicate database or model. [SUPERSEDED for Alexandra chat by canonical LiveKit Agents.]
- Canonical support cases: existing customer_support_cases / customer_support_messages.
- Persistence: Wix frontend `session` browser-tab scope via public bridge; signed session TTL 30 min, messages scoped to same visitor identity. Reset on member change or token expiry. No persistence across devices or expired sessions. [SUPERSEDED: tokens no longer stored; history remains browser-tab-scoped.]
- Security: never pass customer bookings/private notes into AI context; members' support cases remain under auth/ownership checks.
- Staff routes, payment credentials and internal content must never be sent to AI.
- Verification: source-level full host/bridge contracts and JavaScript syntax verified; Wix Studio sitewide placement and live provider integration REQUIRES LIVE TEST.
- Current Alexandra provider: `backend/SKANDI_CORE/customerSupport.web.js` → `customerSupport.js` → `livekitServer.js` (`alexandra-prod` agent dispatch); customer chat frontend receives signed room JWT through `src/public/alexandraGlobalBridge.js`; clients publish `lk.chat` and subscribe `lk.transcription`. No LiveKit credentials or tokens stored in browser session.
- Desktop presentation preserves the more recent user-provided 2026-10-21 animated avatar/typography; GitHub's previous HTML mirror used a static avatar. User-provided source had escaped `\vert{}` tokens in pasted text, normalized to JS logical OR for functional syntax.

## CHANGE LOG
- 2026-10-21 V12.7: new public sitewide global component prepared; dark-navy SKANDI branding, fixed bottom-left pin location by Wix Studio setup, minimization, browser-tab conversation state, canonical Customer Service case creation, WhatsApp +1 711-216-0382 and call +1 951-620-7875. WhatsApp supplied number is an invalid +1 N11 area code; link held pending a valid Meta-registered number.
- 2026-10-21 V12.7 master-source convergence: compared the complete user-provided 1059-line Wix masterPage.js, installed bridge bootstrapping and live route/identity handling without reverting branded Supabase logos, preserved canonical Customer Service case creation. WhatsApp contact remains disabled until valid Meta Business number; voice phone +1 951-620-7875 retained. STATICALLY VERIFIED; REQUIRES LIVE TEST.
- 2026-10-22 V12 LiveKit Alexandra restoration: Added a separate frontend-callable LiveKit session method for sitewide Alexandra (retaining the existing Wix AI method for `/about/support`), and changed only desktop/mobile chat transport: Wix AI reply method is no longer called from the sitewide Alexandra bridge; existing `alexandra-prod` LiveKit worker receives `lk.chat`, produces `lk.transcription`; signed tokens are ephemeral, and a new room is dispatched on reopening. Existing case, profile, contact and navigation contracts remain. STATICALLY VERIFIED, REQUIRES LIVE TEST on published Wix and active LiveKit Cloud worker.

## COMPLETE HTML SOURCE

```html
<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>Alexandra · SKANDI Customer Service</title><link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Montserrat:wght@500;600;700&display=swap" rel="stylesheet"><style>
:root{--navy:#022e64;--deep:#03111f;--aqua:#5fc7cf;--ivory:#fbfaf6;--line:#dce3e8;--slate:#48596b}*{box-sizing:border-box}html,body{width:100%;height:100%;margin:0;background:transparent}body{font-family:"Montserrat",Inter,Arial,sans-serif;color:#16283c}button,textarea,input{font:inherit}button{cursor:pointer}button:disabled{opacity:.5;cursor:not-allowed}#chat{width:100%;height:100%;display:flex;flex-direction:column;min-height:0;overflow:hidden;border:1px solid rgba(95,199,207,.5);border-radius:18px;background:var(--ivory);box-shadow:0 16px 44px rgba(3,17,31,.22)}.head{display:flex;align-items:center;gap:12px;flex:none;padding:15px;background:linear-gradient(135deg,#062749,#022e64);color:white}.avatar{display:grid;place-items:center;width:60px;height:60px;flex:none;border:1px solid #78d4dc;border-radius:12px;background:rgba(95,199,207,.12);overflow:hidden}.avatar video{width:60px;height:60px;object-fit:cover}.head h1{margin:0;font:600 18px Montserrat,sans-serif}.head p{margin:4px 0 0;color:#cee1ec;font-size:12px}.spacer{flex:1}.head button{padding:7px 12px;border:1px solid rgba(255,255,255,.25);border-radius:30px;background:transparent;color:white;font-size:11px;font-weight:700}.disclaimer{flex:none;padding:8px 14px;border-bottom:1px solid var(--line);background:#f0f7f7;color:#526777;font-size:11px;line-height:1.5}.messages{flex:1;min-height:0;overflow:auto;display:flex;flex-direction:column;gap:12px;padding:16px 13px;overscroll-behavior:contain}.bubble{align-self:flex-start;max-width:94%;padding:12px 13px;border:1px solid #dbe4e7;border-radius:14px 14px 14px 3px;background:white;color:#273a4b;font-size:12px;line-height:1.58;white-space:pre-wrap;overflow-wrap:anywhere}.bubble.user{align-self:flex-end;border-color:#022e64;border-radius:14px 14px 3px 14px;background:#022e64;color:white}.meta{margin-bottom:5px;color:#76889b;font-size:9px;font-weight:700}.bubble.user .meta{color:#cbdce9}.status{flex:none;min-height:20px;padding:0 14px;color:#527584;font-size:10px}.status.error{color:#983c37}.footer{flex:none;padding:11px 12px 13px;border-top:1px solid var(--line);background:#fff}.compose{display:flex;gap:7px}.compose textarea{flex:1;min-width:0;max-height:90px;min-height:46px;padding:10px;border:1px solid #cbd7de;border-radius:11px;resize:vertical;background:var(--ivory);font-size:12px}.compose button,.actions button,.case-form button{min-height:40px;padding:0 12px;border:0;border-radius:10px;background:var(--navy);color:white;font-size:11px;font-weight:700}.actions{display:flex;flex-wrap:wrap;gap:5px;margin-top:9px}.actions button,.actions a{display:inline-flex;align-items:center;justify-content:center;min-height:32px;padding:6px 9px;border:1px solid #d2e0e4;border-radius:10px;background:#eaf3f4;color:var(--navy);font-size:10px;font-weight:700;text-decoration:none}.actions .primary{background:var(--navy);color:#fff}.case-form{display:none;flex:none;max-height:60%;overflow:auto;padding:13px;border-top:1px solid var(--line);background:#f4f6f7}.case-form.open{display:block}.case-form h2{margin:0 0 8px;font:600 14px Montserrat,sans-serif}.case-form p{margin:0 0 10px;color:#637386;font-size:11px;line-height:1.5}.case-form label{display:block;margin-bottom:8px;color:#45586b;font-size:12px;font-weight:700}.case-form input,.case-form textarea{display:block;width:100%;margin-top:4px;padding:8px 10px;border:1px solid #cad8e2;border-radius:8px;background:white;color:#17283a;font-size:12px}.case-form button{width:100%}@media(max-width:620px){#chat{border-radius:0;border:0}.head{padding-top:max(15px,env(safe-area-inset-top))}.footer{padding-bottom:max(13px,env(safe-area-inset-bottom))}}
</style></head><body><section id="chat" aria-label="Alexandra SKANDI Customer Service"><header class="head"><div class="avatar"><video autoplay muted loop playsinline><source src="https://muvpffdnugzxjbnbpgac.supabase.co/storage/v1/object/public/skandi-public-assets/MP4/SKANDI_ALEXANDRA_AVATAR_LOOP_WHITE-BACKGROUND_01.mp4" type="video/mp4"></video></div><div><h1>Alexandra</h1><p>SKANDI Digital Customer Service · AI</p></div><div class="spacer"></div><button id="close" type="button" aria-label="Minimise Alexandra">Minimise</button></header><div class="disclaimer">General travel assistance. Do not share passwords, payment card details, passport information or other sensitive data in AI chat. Your requests to SKANDI Customer Service use a separate case workflow.</div><main id="messages" class="messages" role="log" aria-live="polite"></main><div id="status" class="status" role="status" aria-live="polite"></div><footer class="footer"><form id="composeForm" class="compose"><textarea id="question" rows="2" maxlength="1700" required placeholder="Ask Alexandra about travel..." aria-label="Your message"></textarea><button type="submit" id="send">Send</button></form><div class="actions"><button type="button" class="primary" id="support">My Support</button><button type="button" id="newCase">Request follow-up</button><a href="https://wa.me/17112160382" target="_blank" rel="noopener noreferrer">WhatsApp</a><a href="tel:+19516207875">Call SKANDI</a></div></footer><form id="caseForm" class="case-form"><h2>Customer Service follow-up</h2><p>A SKANDI case is only created after our system confirms it. Do not provide private payment or identity documents.</p><label>Name<input id="caseName" autocomplete="name" maxlength="120" required></label><label>Email<input type="email" id="caseEmail" autocomplete="email" maxlength="254" required></label><label>Subject<input id="caseSubject" maxlength="160" required value="Travel assistance request"></label><label>Details<textarea id="caseDetails" maxlength="2400" rows="3" required></textarea></label><button id="submitCase" type="submit">Submit support request</button></form></section><script src="https://cdn.jsdelivr.net/npm/livekit-client@2.23.0/dist/livekit-client.umd.min.js"></script>
<script>
(()=>{'use strict';const SOURCE='SKANDI_SUPPORT_CHAT',PARENT='SKANDI_WIX_PARENT',$=id=>document.getElementById(id);let sessionId='',pending=false,casePending=false,currentRequest='',loggedIn=false,counter=0,history=[],messages=[],responseTimer=null,caseTimer=null,opened=false,connected=false,liveRoom=null,liveEpoch=0,replyArrived=false;
const makeId=()=>`ax_${Date.now().toString(36)}_${(++counter).toString(36)}`;
const post=(type,payload={})=>window.parent.postMessage({source:SOURCE,type,requestId:payload.requestId||'',payload},'*');
const status=(message,bad=false)=>{$('status').textContent=message||'';$('status').classList.toggle('error',bad)};
const video=document.querySelector('video');if(video){video.playbackRate=0.75;video.addEventListener('ratechange',()=>{if(video.playbackRate!==0.75)video.playbackRate=0.75})}
function say(role,text,save=true){const content=String(text||'').slice(0,1900);if(!content)return;const node=document.createElement('div');node.className='bubble'+(role==='user'?' user':'');const meta=document.createElement('div');meta.className='meta';meta.textContent=role==='user'?'You':'Alexandra';const body=document.createElement('div');body.textContent=content;node.append(meta,body);$('messages').append(node);$('messages').scrollTop=$('messages').scrollHeight;if(save){messages.push({role,content});messages=messages.slice(-18);snapshot()}}
function snapshot(){post('SUPPORT_CHAT_SNAPSHOT',{messages:messages.slice(-18),history:history.slice(-8)})}
function busy(flag){pending=flag;$('send').disabled=flag||!connected;$('question').disabled=flag||!connected}
function disconnectLive(){liveEpoch++;const old=liveRoom;liveRoom=null;connected=false;clearTimeout(responseTimer);busy(false);try{old?.disconnect()}catch(_){}}
async function connectLive(session){
  disconnectLive();const epoch=liveEpoch,sdk=window.LivekitClient;
  if(!sdk?.Room||!session?.url||!session?.token){status('LiveKit could not initialize. Reload the page and retry.',true);return}
  const room=new sdk.Room({adaptiveStream:true,dynacast:true});liveRoom=room;
  const onText=async(reader,participant)=>{
    if(epoch!==liveEpoch||participant?.identity===room.localParticipant?.identity)return;
    try{const text=String(await reader.readAll()||'').trim().slice(0,1900);if(!text||epoch!==liveEpoch||room!==liveRoom)return;
      replyArrived=true;clearTimeout(responseTimer);busy(false);say('assistant',text);history.push({role:'assistant',content:text});history=history.slice(-8);snapshot();status('');
    }catch(_){if(epoch===liveEpoch)status('Alexandra response could not be read.',true)}
  };
  room.registerTextStreamHandler('lk.transcription',onText);
  room.registerTextStreamHandler('lk.chat',onText);
  room.on(sdk.RoomEvent.Disconnected,()=>{if(epoch!==liveEpoch)return;connected=false;busy(false);status('Alexandra disconnected. Minimise and reopen to reconnect.',true)});
  try{await room.connect(session.url,session.token);if(epoch!==liveEpoch){room.disconnect();return}connected=true;busy(false);status('')}
  catch(_){if(epoch===liveEpoch){connected=false;busy(false);status('LiveKit connection failed. Minimise and reopen Alexandra.',true)}}
}
function open(info){
  opened=true;const next=info?.alexandraSession;
  if(!next?.sessionId||!next?.url||!next?.token){status('Alexandra did not confirm the LiveKit session.',true);return}
  const isNew=next.sessionId!==sessionId;sessionId=String(next.sessionId);loggedIn=info.loggedIn===true;
  if(isNew){messages=[];history=[];$('messages').replaceChildren();if(Array.isArray(info?.messages)&&info.messages.length){
      for(const item of info.messages.slice(-18))if(item&&['user','assistant'].includes(item.role))say(item.role,item.content,false);
      messages=info.messages.slice(-18).filter(item=>item&&['user','assistant'].includes(item.role));history=Array.isArray(info.history)?info.history.slice(-8):[];
    }else say('assistant','Welcome to SKANDI Travels. I’m Alexandra, your AI travel assistant. How can I help?')}
  snapshot();status('Connecting to Alexandra...');void connectLive(next);
}
$('close').addEventListener('click',()=>{$('caseForm').classList.remove('open');disconnectLive();post('SUPPORT_CHAT_PANEL_CLOSE')});
$('composeForm').addEventListener('submit',async event=>{
  event.preventDefault();const message=$('question').value.trim();
  if(!message||pending)return;
  if(!connected||!liveRoom){status('Alexandra is disconnected. Reopen chat to try again.',true);return}
  const id=makeId();currentRequest=id;replyArrived=false;busy(true);status('Sending to Alexandra...');
  try{await liveRoom.localParticipant.sendText(message,{topic:'lk.chat'});if(currentRequest!==id)return;
    say('user',message);$('question').value='';history.push({role:'user',content:message});history=history.slice(-8);snapshot();
    if(!replyArrived){status('Alexandra is preparing a response...');clearTimeout(responseTimer);
      responseTimer=setTimeout(()=>{if(currentRequest===id&&pending){busy(false);status('Alexandra did not respond. You can try again.',true)}},35000);}
  }catch(_){if(currentRequest===id){busy(false);status('Message not sent through LiveKit. Please retry.',true)}}
});
$('newCase').addEventListener('click',()=>{$('caseForm').classList.toggle('open');$('caseDetails').value=$('caseDetails').value||'I would like assistance from SKANDI Customer Service.'});$('support').addEventListener('click',()=>post('SUPPORT_CHAT_NAVIGATE',{path:loggedIn?'/my-profile?section=support&view=cases':'/about/support'}));
$('caseForm').addEventListener('submit',event=>{event.preventDefault();if(casePending)return;casePending=true;$('submitCase').disabled=true;status('Submitting your request...');clearTimeout(caseTimer);caseTimer=setTimeout(()=>{if(casePending){casePending=false;$('submitCase').disabled=false;status('SKANDI did not confirm the request. Check My Support before retrying.',true)}},35000);const fullName=$('caseName').value.trim(),names=fullName.split(/\s+/);post('SUPPORT_CHAT_SUBMIT_FORM',{requestId:makeId(),input:{firstName:names[0]||'',lastName:names.slice(1).join(' '),fullName,email:$('caseEmail').value.trim(),subject:$('caseSubject').value.trim(),message:$('caseDetails').value.trim(),category:'general'}})});
window.addEventListener('message',event=>{if(event.source!==window.parent)return;let m=event.data;if(typeof m==='string'){try{m=JSON.parse(m)}catch(_){return}}if(!m||m.source!==PARENT)return;const p=m.payload||{};switch(m.type){case 'SUPPORT_CHAT_OPEN':open(p);return;case 'SUPPORT_CHAT_CASE_CREATED':clearTimeout(caseTimer);casePending=false;$('submitCase').disabled=false;if(p.caseId||p.caseRef){$('caseForm').classList.remove('open');status('Case submitted: '+(p.caseRef||p.caseId))}else status('The server did not confirm the case.',true);return;case 'SUPPORT_CHAT_ERROR':clearTimeout(caseTimer);casePending=false;$('submitCase').disabled=false;status(p.message||'Request failed.',true);return;default:return}});
busy(false);post('SUPPORT_CHAT_READY');setTimeout(()=>{if(!opened)post('SUPPORT_CHAT_READY')},900);setTimeout(()=>{if(!opened)post('SUPPORT_CHAT_READY')},2600);
})();
</script></body></html>

```
