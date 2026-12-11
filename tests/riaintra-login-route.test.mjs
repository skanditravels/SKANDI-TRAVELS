import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import * as registry from '../src/public/siteMap.js';
import { getRiaintraLoginPath, getSuccessFactorsLocation, getSuccessFactorsReturnPath } from '../src/public/riaintraSession.js';
const { SITE_MAP } = registry;
const source=await fs.readFile(new URL('../src/pages/RIAINTRA.rc14z.js',import.meta.url),'utf8');
const runnable=source.replace(/^import\s+[\s\S]*?\s+from\s+["'][^"']+["'];\s*/gm,'');
async function ready({active,authorized}) {
  const posts=[],navigations=[];let handler,logout=0,cleared=0;
  const session={active:()=>active,clear(){cleared++},start(){},touch:()=>true};
  const context={console,setTimeout,Date,Math,SITE_MAP,getSuccessFactorsReturnPath,navigator:{userAgent:''},
    $w:Object.assign(()=>({onMessage(cb){handler=cb},postMessage(msg){posts.push(msg)}}),{onReady(cb){cb()}}),
    wixLocationFrontend:{to:path=>navigations.push(path)},authentication:{logout:async()=>{logout++}},local:{},
    createStaffActivitySession:()=>session,getStaffPortalSession:async()=>({loggedIn:authorized,authorized}),
    authenticateStaffWithDeviceTrust:async()=>{},verifyStaffOtpAndTrustDevice:async()=>{}};
  vm.runInNewContext(runnable,context);await handler({data:{source:'SKANDI_STAFF_LOGIN',type:'STAFF_LOGIN_READY',requestId:'r1'}});
  return {posts,navigations,logout,cleared};
}
test('visiting the login page does not redirect an authorized active session',async()=>{
 const r=await ready({active:true,authorized:true});assert.deepEqual(r.navigations,[]);assert.equal(r.logout,0);assert.equal(r.posts.at(-1).type,'STAFF_LOGIN_NOTICE');
});
test('an unverified session is cleared before the login form is offered',async()=>{
 const r=await ready({active:true,authorized:false});assert.deepEqual(r.navigations,[]);assert.equal(r.logout,1);assert.equal(r.cleared,1);assert.equal(r.posts.at(-1).type,'STAFF_LOGIN_NOTICE');
});

test('the Wix controller carries one strong device token through code verification and login',async()=>{
 const posts=[],navigations=[],stored=new Map([['skandi_device_token_v1','legacy-weak-token']]);
 const token=`v2_${'ab'.repeat(32)}`;let handler,issued=0,applied='',started=0,submitted='';
 const session={active:()=>false,clear(){},start(){started++},touch:()=>true};
 const requested='/riaintra/success-factors/altea/reservations?tab=queue#results';
 const context={console,setTimeout,Date,Math,SITE_MAP,getSuccessFactorsReturnPath,navigator:{userAgent:'test browser'},
  $w:Object.assign(()=>({onMessage(cb){handler=cb},postMessage(msg){posts.push(msg)}}),{onReady(cb){cb()}}),
  wixLocationFrontend:{query:{returnTo:requested},to:path=>navigations.push(path)},
  authentication:{logout:async()=>{},applySessionToken:async value=>{applied=value}},
  local:{getItem:key=>stored.get(key),setItem:(key,value)=>stored.set(key,value)},
  createStaffActivitySession:()=>session,
  getStaffPortalSession:async()=>({loggedIn:true,authorized:true}),
  issueStaffDeviceToken:async()=>{issued++;return {ok:true,deviceToken:token}},
  authenticateStaffWithDeviceTrust:async input=>{submitted=input.deviceToken;return {ok:true,mfaRequired:true,challengeId:'challenge-1',maskedEmail:'st***@example.test'}},
  verifyStaffOtpAndTrustDevice:async input=>{assert.equal(input.deviceToken,token);assert.equal(input.code,'123456');assert.equal(input.challengeId,'challenge-1');return {ok:true,sessionToken:'verified-token'}}};
 vm.runInNewContext(runnable,context);
 await handler({data:{source:'SKANDI_STAFF_LOGIN',type:'STAFF_LOGIN_REQUEST',requestId:'login-1',payload:{skId:'AB1234',password:'test-pass',trustDevice:true}}});
 assert.equal(submitted,token);assert.equal(issued,1);assert.equal(posts.at(-1).type,'STAFF_OTP_REQUIRED');assert.equal(stored.get('skandi_device_token_v1'),'legacy-weak-token');
 assert.deepEqual(navigations,[]);
 await handler({data:{source:'SKANDI_STAFF_LOGIN',type:'STAFF_OTP_VERIFY',requestId:'otp-2',payload:{skId:'AB1234',code:'123456'}}});
 assert.equal(issued,1);assert.equal(stored.get('skandi_device_token_v1'),token);assert.equal(applied,'verified-token');assert.equal(started,1);
 assert.deepEqual(navigations,[requested]);assert.equal(posts.at(-1).type,'STAFF_LOGIN_OK');
});

test('staff return targets preserve the path, query, and fragment within Success Factors', () => {
  const target = '/riaintra/success-factors/docunet?tab=personal#folders';
  assert.equal(getSuccessFactorsLocation('https://www.skanditravels.com' + target), target);
  assert.equal(new URL(getRiaintraLoginPath(target), 'https://www.skanditravels.com').searchParams.get('returnTo'), target);
  assert.equal(getSuccessFactorsReturnPath(SITE_MAP.successFactors), SITE_MAP.successFactors);
  for (const invalid of [
    'https://other.example/riaintra/success-factors',
    '//other.example/riaintra/success-factors',
    '/riaintra/success-factors-preview',
    '/riaintra/success-factors/admin/../../outside',
    '/riaintra/success-factors/%2e%2e/elsewhere',
    '/riaintra/success-factors/a%2fb',
    '/riaintra/success-factors/%255cnot-a-path',
    '/my-profile',
    '/riaintra'
  ]) {
    assert.equal(getSuccessFactorsReturnPath(invalid), '', invalid);
    assert.equal(getRiaintraLoginPath(invalid), SITE_MAP.staffLogin);
  }
});

test('the Wix Club popup hands staff URLs to RIAINTRA while initializing normal customer sign-in', async () => {
  const source = await fs.readFile(new URL('../src/pages/SKANDI Club Log In.bytg4.js', import.meta.url), 'utf8');
  const runnable = source.replace(/^import\s+[\s\S]*?\s+from\s+["'][^"']+["'];\s*/gm, '');
  const launch = (path, env = 'browser') => {
    const navigations = [];
    const selected = [];
    const embed = { onMessage() {} };
    const select = id => {
      selected.push(id);
      return id === '#html1' ? embed : null;
    };
    vm.runInNewContext(runnable, {
      SITE_MAP, getRiaintraLoginPath, getSuccessFactorsLocation,
      wixLocationFrontend:{ url:'https://www.skanditravels.com' + path, to:target => navigations.push(target) },
      wixWindowFrontend:{ rendering:{ env }, getBoundingRect:async () => ({}) },
      $w:Object.assign(select, { onReady:callback => callback() })
    });
    return { navigations, selected };
  };
  const target = '/riaintra/success-factors/altea?tab=ops#apps';
  assert.deepEqual(launch(target), { navigations:[getRiaintraLoginPath(target)], selected:[] });
  assert.deepEqual(launch(target, 'backend'), { navigations:[], selected:[] });
  const customer = launch('/my-profile?returnTo=' + encodeURIComponent(target));
  assert.deepEqual(customer.navigations, []);
  assert.ok(customer.selected.includes('#html1'));
});

test('the master gate retains the requested route during expiry and sends signed-out site links to staff login', async () => {
  const source = await fs.readFile(new URL('../src/pages/masterPage.js', import.meta.url), 'utf8');
  const runnable = source.replace(/^import\s+[\s\S]*?\s+from\s+["'][^"']+["'];\s*/gm, '');
  const path = '/riaintra/success-factors/docunet';
  const target = path + '?tab=shared#folders';
  const navigations = [], scrollOptions = [];
  let active = false, logouts = 0;
  const context = {
    ...registry, getRiaintraLoginPath, getSuccessFactorsLocation, getSuccessFactorsReturnPath,
    console, URL, URLSearchParams, setTimeout() {},
    wixLocationFrontend:{ url:'https://www.skanditravels.com' + target, to(value,options) { navigations.push(value); scrollOptions.push(options); } },
    wixSiteFrontend:{ currentPage:{ url:path } },
    wixWindowFrontend:{},
    local:{ getItem:() => null },
    authentication:{ async logout() { logouts++; } },
    createStaffActivitySession:() => ({ active:() => active, clear() { active = false; } }),
    $w:Object.assign(() => [], { onReady() {} })
  };
  vm.runInNewContext(runnable + '\nglobalThis.open = navigate; globalThis.requireStaff = requireManualRiaintraLogin;', context);
  context.open(target);
  active = true;
  context.open(target);
  await context.requireStaff();
  assert.deepEqual(navigations, [getRiaintraLoginPath(target), target, getRiaintraLoginPath(target)]);
  assert.equal(scrollOptions[0].disableScrollToTop,false,'a login redirect starts at the top');
  assert.equal(scrollOptions[1].disableScrollToTop,true,'a same-page query update preserves scroll');
  assert.equal(logouts, 1);
});

test('shared-device verification never reuses or persists a local trust token',async()=>{
 const posts=[],stored=new Map([['skandi_device_token_v1',`v2_${'cc'.repeat(32)}`]]);
 const token=`v2_${'ab'.repeat(32)}`;let handler,issued=0,applied='';
 const context={console,setTimeout,Date,Math,SITE_MAP,getSuccessFactorsReturnPath,navigator:{userAgent:''},
  $w:Object.assign(()=>({onMessage(cb){handler=cb},postMessage(msg){posts.push(msg)}}),{onReady(cb){cb()}}),
  wixLocationFrontend:{to(){}},authentication:{logout:async()=>{},applySessionToken:async v=>{applied=v}},
  local:{getItem:key=>stored.get(key),setItem:(key,value)=>stored.set(key,value),removeItem:key=>stored.delete(key)},
  createStaffActivitySession:()=>({active:()=>false,clear(){},start(){},touch:()=>true}),
  getStaffPortalSession:async()=>({loggedIn:true,authorized:true}),
  issueStaffDeviceToken:async()=>{issued++;return {ok:true,deviceToken:token}},
  authenticateStaffWithDeviceTrust:async input=>{assert.equal(input.deviceToken,token);assert.equal(input.trustDevice,false);return {ok:true,mfaRequired:true,challengeId:'challenge-1'}},
  verifyStaffOtpAndTrustDevice:async input=>{assert.equal(input.deviceToken,token);assert.equal(input.challengeId,'challenge-1');return {ok:true,sessionToken:'verified-token'}}};
 vm.runInNewContext(runnable,context);
 await handler({data:{source:'SKANDI_STAFF_LOGIN',type:'STAFF_LOGIN_REQUEST',requestId:'login-1',payload:{skId:'AB1234',password:'test-pass'}}});
 assert.equal(issued,1);assert.equal(stored.has('skandi_device_token_v1'),false);
 await handler({data:{source:'SKANDI_STAFF_LOGIN',type:'STAFF_OTP_VERIFY',requestId:'otp-2',payload:{skId:'AB1234',code:'123456',trustDevice:true}}});
 assert.equal(issued,1);assert.equal(stored.has('skandi_device_token_v1'),false);assert.equal(applied,'verified-token');
});
