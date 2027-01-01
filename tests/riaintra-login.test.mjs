import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createRequire} from 'node:module';
import {compilePage} from '../scripts/lib/compile.mjs';

const require = createRequire(new URL('../scripts/package.json', import.meta.url));
const {JSDOM} = require('jsdom');
const root = new URL('..', import.meta.url).pathname;
const page = {key:'riaintra', slug:'riaintra', title:'RIAINTRA', route:'/riaintra', family:'riaintra', chrome:'none', mobileNavigation:false, sourceDirectory:'riaintra-embeds/riaintra', stem:'riaintra'};

async function loginPage(t) {
  const html = await compilePage(root, page);
  const outer = new JSDOM('<!doctype html><iframe></iframe>', {url:'https://www.skanditravels.com/riaintra',runScripts:'outside-only',pretendToBeVisual:true});
  t.after(() => outer.window.close());
  const w = outer.window.document.querySelector('iframe').contentWindow;
  const messages = [];
  outer.window.postMessage = (message, targetOrigin) => messages.push({...message, targetOrigin});
  w.matchMedia = () => ({matches:false,addEventListener(){}});
  w.requestAnimationFrame = fn => fn();
  w.document.open(); w.document.write(html); w.document.close();
  w.eval(w.document.querySelector('script[data-skandi-part="riaintra"]').textContent);
  // Synthetic MessageEvents default to an empty origin, unlike the Wix parent's postMessage.
  const receive = (type, payload = {}, requestId = '', origin = outer.window.location.origin, source = outer.window) =>
    w.dispatchEvent(new w.MessageEvent('message', {source,origin,data:{source:'SKANDI_WIX_PARENT',type,payload,requestId}}));
  return {w,doc:w.document,messages,receive,html};
}

test('only the trusted parent can enable login and receive credentials', async t => {
  const {w,doc,messages,receive} = await loginPage(t);
  const submit = doc.getElementById('login-submit');
  const notice = {deviceTrustChoice:true, message:'Secure staff login ready.'};
  for (const origin of ['', 'https://www.skanditravels.com.example.org']) {
    receive('STAFF_LOGIN_NOTICE', notice, '', origin);
    assert.equal(submit.disabled, true);
  }
  receive('STAFF_LOGIN_NOTICE', notice, '', 'https://www.skanditravels.com', w);
  assert.equal(submit.disabled, true);

  receive('STAFF_LOGIN_NOTICE', notice);
  assert.equal(submit.disabled, false);
  doc.getElementById('login-username').value = 'AB1234';
  doc.getElementById('login-password').value = 'example-password';
  submit.click();
  const request = messages.find(message => message.type === 'STAFF_LOGIN_REQUEST');
  assert.equal(request.targetOrigin, 'https://www.skanditravels.com');
});

test('compiled login loads both master logos and recovers after a failed image', async t => {
  const {w,doc,messages,receive,html} = await loginPage(t);
  assert.equal(doc.querySelector('#login-drop-btn'), null);
  assert.doesNotMatch(html, /Go to staff sign in|\[LEAVE_PLACEHOLDER\]/i);
  assert.deepEqual(messages.slice(-2).map(x => x.type), ['MASTER_CONFIG_REQUEST','STAFF_LOGIN_READY']);
  const first = doc.querySelector('[data-master-logo="riaHeader"]');
  const second = doc.querySelector('[data-master-logo="groupMemberWhite"]');
  const firstFallback = doc.querySelector('[data-logo-fallback="riaHeader"]');
  const secondFallback = doc.querySelector('[data-logo-fallback="groupMemberWhite"]');
  assert.equal(first.hidden,true); assert.equal(second.hidden,true);
  assert.equal(firstFallback.hidden,false); assert.equal(secondFallback.hidden,false);
  const logos = {riaHeader:'https://assets.example/ria.svg',groupMemberWhite:'https://assets.example/group.svg'};
  receive('SKANDI_MASTER_CONFIG',{brand:{assets:{logos}}});
  assert.equal(first.src,logos.riaHeader); assert.equal(second.src,logos.groupMemberWhite);
  first.dispatchEvent(new w.Event('load')); second.dispatchEvent(new w.Event('load'));
  assert.equal(first.hidden,false); assert.equal(second.hidden,false);
  assert.equal(firstFallback.hidden,true); assert.equal(secondFallback.hidden,true);
  first.dispatchEvent(new w.Event('error'));
  assert.equal(first.hidden,true); assert.equal(firstFallback.hidden,false);
  receive('SKANDI_MASTER_CONFIG',{brand:{assets:{logos}}});
  first.dispatchEvent(new w.Event('load'));
  assert.equal(first.hidden,false); assert.equal(firstFallback.hidden,true);
  receive('SKANDI_MASTER_CONFIG',{brand:{assets:{logos:{}}}});
  assert.equal(first.hidden,true); assert.equal(second.hidden,true);
});

test('login validation, request correlation, password visibility and reset remain functional', async t => {
  const {w,doc,messages,receive} = await loginPage(t);
  const user = doc.getElementById('login-username'), password = doc.getElementById('login-password');
  const form = doc.getElementById('login-form'), submit = doc.getElementById('login-submit');
  const visibility = doc.getElementById('password-visibility');
  const send = () => form.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
  receive('STAFF_LOGIN_NOTICE',{deviceTrustChoice:true,message:'Enter your SK-ID and password to sign in. Your session ends after 30 minutes of inactivity.'});
  assert.equal(doc.getElementById('login-notice').textContent,'');
  assert.match(doc.querySelector('.login-security').textContent,/30 minutes/);
  send(); assert.match(doc.getElementById('login-error').textContent,/valid SK-ID/);
  user.value='ab-1234'; user.dispatchEvent(new w.Event('input',{bubbles:true}));
  assert.equal(user.value,'AB1234');
  password.value='example-password';
  assert.equal(password.type,'password'); assert.equal(visibility.getAttribute('aria-label'),'Show password');
  visibility.click();
  assert.equal(password.type,'text'); assert.equal(visibility.getAttribute('aria-label'),'Hide password');
  visibility.click();
  assert.equal(password.type,'password'); assert.equal(visibility.getAttribute('aria-label'),'Show password');
  send();
  const login = messages.find(x=>x.type==='STAFF_LOGIN_REQUEST');
  assert.equal(login.payload.skId,'AB1234'); assert.equal(login.payload.password,'example-password'); assert.equal(login.payload.trustDevice,false); assert.equal(password.value,'');
  assert(login.requestId); assert.equal(submit.disabled,true);
  receive('STAFF_LOGIN_ERROR',{message:'Ignore stale response.'},'different-id');
  assert.equal(submit.disabled,true);
  receive('STAFF_LOGIN_ERROR',{message:'The SK-ID or password is incorrect.'},login.requestId);
  assert.equal(submit.disabled,false); assert.match(doc.getElementById('login-error').textContent,/incorrect/);
  doc.getElementById('forgot-password').click();
  const reset = messages.find(x=>x.type==='STAFF_FORGOT_PASSWORD');
  assert(reset.requestId); assert.equal(submit.disabled,true);
  receive('STAFF_LOGIN_NOTICE',{message:'Password reset was closed.'},reset.requestId);
  assert.equal(submit.disabled,false); assert.match(doc.getElementById('login-notice').textContent,/closed/);
});

test('dedicated verification screen, trust choice, reauthentication and correlation', async t => {
  const {w,doc,messages,receive} = await loginPage(t);
  const user=doc.getElementById('login-username'), password=doc.getElementById('login-password'), input=doc.getElementById('login-otp');
  const form=doc.getElementById('login-form'), submit=()=>form.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
  assert.equal(doc.getElementById('login-submit').disabled,true);
  receive('STAFF_LOGIN_NOTICE',{deviceTrustChoice:true,message:'Secure staff login ready.'});
  assert.equal(doc.getElementById('device-choice').hidden,false);
  doc.getElementById('trust-device').checked=true;
  user.value='AB1234';password.value='example-password';submit();
  const request=messages.find(x=>x.type==='STAFF_LOGIN_REQUEST');assert.equal(request.payload.trustDevice,true);
  receive('STAFF_OTP_REQUIRED',{skId:'AB1234',maskedEmail:'ab***@example.test'},'stale-id');
  assert.equal(doc.getElementById('verification-fields').hidden,true);
  receive('STAFF_OTP_REQUIRED',{skId:'AB1234',maskedEmail:'ab***@example.test'},request.requestId);
  assert.equal(password.type,'password');assert.equal(password.value,'');
  assert.equal(input.autocomplete,'one-time-code');assert.equal(user.disabled,true);
  assert.equal(doc.getElementById('credentials-fields').hidden,true);
  assert.equal(doc.getElementById('verification-fields').hidden,false);
  assert.match(doc.getElementById('trust-summary').textContent,/30 days/);
  input.value='12a3456';input.dispatchEvent(new w.Event('input',{bubbles:true}));assert.equal(input.value,'123456');submit();
  const verify=messages.find(x=>x.type==='STAFF_OTP_VERIFY');assert.equal(verify.payload.skId,'AB1234');assert.equal(verify.payload.code,'123456');
  receive('STAFF_LOGIN_ERROR',{message:'Incorrect code'},verify.requestId);assert.equal(doc.getElementById('login-submit').disabled,false);
  doc.getElementById('request-new-code').click();assert.equal(user.disabled,false);assert.equal(input.disabled,true);
  assert.match(doc.getElementById('login-notice').textContent,/Re-enter your password/);
  receive('STAFF_OTP_REQUIRED',{skId:'AB1234'},request.requestId);assert.equal(doc.getElementById('verification-fields').hidden,true);
  doc.getElementById('account-help').click();assert.equal(doc.getElementById('recovery-panel').hidden,false);
  doc.getElementById('recovery-back').click();assert.equal(form.hidden,false);
});

test('an older controller never offers an unsupported trust choice', async t => {
  const {doc,receive}=await loginPage(t);
  receive('STAFF_LOGIN_NOTICE',{message:'Secure staff login ready.'});
  assert.equal(doc.getElementById('device-choice').hidden,true);
  assert.equal(doc.getElementById('legacy-trust-note').hidden,false);
});

test('supported resend remains on the OTP screen and correlates the result',async t=>{
 const {w,doc,messages,receive}=await loginPage(t);
 receive('STAFF_LOGIN_NOTICE',{deviceTrustChoice:true,otpResend:true,message:'Secure staff login ready.'});
 doc.getElementById('login-username').value='AB1234';doc.getElementById('login-password').value='example-password';
 doc.getElementById('login-form').dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
 const login=messages.find(x=>x.type==='STAFF_LOGIN_REQUEST');
 const timing={expiresAt:new Date(Date.now()+300000).toISOString(),resendAt:new Date(Date.now()-1000).toISOString(),resendsRemaining:2};
 receive('STAFF_OTP_REQUIRED',{skId:'AB1234',maskedEmail:'ab***@example.test',...timing},login.requestId);
 const resend=doc.getElementById('request-new-code');assert.equal(resend.disabled,false);resend.click();
 const req=messages.find(x=>x.type==='STAFF_OTP_RESEND');assert(req);
 receive('STAFF_OTP_RESENT',{...timing,resendsRemaining:1},'unrelated');assert.equal(resend.disabled,true);
 receive('STAFF_OTP_RESENT',{...timing,resendAt:new Date(Date.now()+60000).toISOString(),resendsRemaining:1},req.requestId);
 assert.equal(doc.getElementById('verification-fields').hidden,false);assert.equal(resend.disabled,true);assert.match(doc.getElementById('login-notice').textContent,/latest code/);
});
