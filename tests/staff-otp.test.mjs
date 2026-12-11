import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import { Buffer } from 'node:buffer';
import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';

const source = await fs.readFile(new URL('../src/backend/SKANDI_CORE/staffOtp.js', import.meta.url), 'utf8');
const runnable = source.replace(/^import\s+[\s\S]*?\s+from\s+["'][^"']+["'];\s*/gm, '').replace(/^export\s+/gm, '');
const memberId = '1a111111-1111-4111-8111-111111111111';
const contactId = '2b222222-2222-4222-8222-222222222222';
const userId = '3c333333-3333-4333-8333-333333333333';
const skId = 'AB1234';

function createBackend() {
  const db = { staff_login_otps: [], staff_trusted_devices: [] }, deliveries = [], audit = [];
  let sequence = 0, failDelivery = false, identityActive = true, offset=0;
  class Clock extends Date {constructor(...args){super(...(args.length?args:[Date.now()+offset]));}static now(){return Date.now()+offset;}}
  const identity = { skId, agentId: skId, agentUserId: userId, memberId, contactId, loginEmail: 'login@example.test', deliveryEmail: 'staff@example.test', phone: '' };
  function matches(row, query = {}) {
    for (const [key, condition] of Object.entries(query)) {
      if (['select', 'order', 'limit', 'on_conflict'].includes(key)) continue;
      const match = String(condition).match(/^(eq|gt)\.(.*)$/);
      if (!match) throw new Error(`Unexpected query ${key}`);
      const value = row[key];
      if (match[1] === 'eq' && String(value) !== match[2]) return false;
      if (match[1] === 'gt' && String(value) <= match[2]) return false;
    }
    return true;
  }
  const clone = row => JSON.parse(JSON.stringify(row));
  async function restRequest({ table, method = 'GET', query = {}, body, prefer }) {
    assert(db[table], `unexpected table ${table}`);
    const rows = db[table];
    if (method === 'GET') {
      const selected = rows.filter(row => matches(row, query));
      if (query.order === 'created_at.desc') selected.sort((a,b) => b.created_at.localeCompare(a.created_at));
      return selected.slice(0, Number(query.limit) || selected.length).map(clone);
    }
    if (method === 'PATCH') {
      const changed = rows.filter(row => matches(row, query));
      for (const row of changed) Object.assign(row, body);
      return changed.map(clone);
    }
    if (method === 'POST') {
      if (query.on_conflict) {
        assert.equal(prefer, 'resolution=merge-duplicates,return=representation');
        const old = rows.find(r => r.sk_id === body.sk_id && r.device_token_hash === body.device_token_hash);
        if (old) { Object.assign(old, body); return [clone(old)]; }
      }
      const row = { id: `00000000-0000-4000-8000-${String(++sequence).padStart(12,'0')}`, created_at: new Clock().toISOString(), ...body };
      rows.push(row); return [clone(row)];
    }
    throw new Error('unexpected method');
  }
  const context = {
    Buffer, createHash, randomBytes, randomInt, timingSafeEqual, Date:Clock, console: { error() {} },
    email: value => String(value || '').trim().toLowerCase(), firstRow: value => Array.isArray(value) ? value[0] : null,
    isValidSkId: value => /^[A-Z]{2}\d{4}$/.test(value), normalizeSkId: value => String(value || '').trim().toUpperCase(),
    text: (value, max) => String(value || '').trim().slice(0, max), restRequest,
    loginStaffWithSkIdCore: async ({ password }) => { if (password !== 'correct-password') throw new Error('invalid'); return {sessionToken:'password-session'}; },
    resolveStaffVerificationIdentityCore: async () => { if (!identityActive) throw new Error('INACTIVE'); return {...identity}; },
    authentication: { generateSessionToken: async email => { assert.equal(email, identity.loginEmail); return 'verified-session'; } },
    wixData: { query: () => ({ eq: () => ({ limit: () => ({ find: async () => ({items:[{_id:memberId}]}) }) }) }) },
    members: { getMember: async () => ({_id:memberId,contactId,loginEmail:identity.loginEmail,status:'APPROVED'}) },
    customTrigger: { runTrigger: async p => { if (failDelivery) throw new Error('failed'); deliveries.push(p); } },
    auth: { elevate: fn => fn }, tryWriteStaffLoginAudit: async p => audit.push(p)
  };
  vm.createContext(context);
  vm.runInContext(runnable + '\nthis.api={issueStaffDeviceTokenCore,authenticateStaffWithDeviceTrustCore,verifyStaffOtpAndTrustDeviceCore,resendStaffOtpCore};', context);
  return { api: context.api, db, deliveries, audit, advance:ms=>{offset+=ms}, setFailDelivery: value => {failDelivery=value}, setIdentityActive: value => {identityActive=value} };
}

test('new device requires a challenge, stores a digest, then stays trusted only by original consent',async()=>{
 const b=createBackend(),deviceToken=(await b.api.issueStaffDeviceTokenCore()).deviceToken;
 const login=await b.api.authenticateStaffWithDeviceTrustCore({skId,password:'correct-password',deviceToken,trustDevice:true});
 assert.equal(login.mfaRequired,true);assert.equal(login.sessionToken,undefined);assert.equal(b.deliveries.length,1);
 const code=b.deliveries[0].payload.code,challengeId=login.challengeId;
 assert.equal(b.deliveries[0].payload.email,'staff@example.test');
 assert.equal(b.db.staff_login_otps[0].code.split(':').length,7);
 const verified=await b.api.verifyStaffOtpAndTrustDeviceCore({skId,code,deviceToken,challengeId,trustDevice:false});
 assert.equal(verified.sessionToken,'verified-session');assert.equal(b.db.staff_trusted_devices.length,1);
 assert.equal((await b.api.authenticateStaffWithDeviceTrustCore({skId,password:'correct-password',deviceToken,trustDevice:true})).mfaRequired,false);
 assert.equal((await b.api.verifyStaffOtpAndTrustDeviceCore({skId,code,deviceToken,challengeId})).ok,false);
});
test('other devices cannot consume attempts or replace independent challenges',async()=>{
 const b=createBackend(),deviceToken=(await b.api.issueStaffDeviceTokenCore()).deviceToken,other=(await b.api.issueStaffDeviceTokenCore()).deviceToken;
 const a=await b.api.authenticateStaffWithDeviceTrustCore({skId,password:'correct-password',deviceToken});
 const code=b.deliveries[0].payload.code;
 const second=await b.api.authenticateStaffWithDeviceTrustCore({skId,password:'correct-password',deviceToken:other});
 assert.notEqual(a.challengeId,second.challengeId);
 for(let i=0;i<7;i++)assert.equal((await b.api.verifyStaffOtpAndTrustDeviceCore({skId,code,deviceToken:other,challengeId:a.challengeId})).ok,false);
 assert.equal(b.db.staff_login_otps[0].attempts,0);assert.equal(b.db.staff_login_otps[0].used,false);
 assert.equal((await b.api.verifyStaffOtpAndTrustDeviceCore({skId,code,deviceToken,challengeId:a.challengeId})).ok,true);
});
test('five wrong attempts exhaust only the chosen challenge',async()=>{
 const b=createBackend(),deviceToken=(await b.api.issueStaffDeviceTokenCore()).deviceToken;
 const a=await b.api.authenticateStaffWithDeviceTrustCore({skId,password:'correct-password',deviceToken});
 const code=b.deliveries[0].payload.code,wrong=code==='000000'?'000001':'000000';
 const results=await Promise.all(Array.from({length:7},()=>b.api.verifyStaffOtpAndTrustDeviceCore({skId,code:wrong,deviceToken,challengeId:a.challengeId})));
 assert(results.every(x=>!x.ok));assert.equal(b.db.staff_login_otps[0].attempts,5);assert.equal(b.db.staff_login_otps[0].used,true);
});
test('resend is device-bound, atomically claimed, capped and preserves attempts',async()=>{
 const b=createBackend(),deviceToken=(await b.api.issueStaffDeviceTokenCore()).deviceToken,other=(await b.api.issueStaffDeviceTokenCore()).deviceToken;
 const a=await b.api.authenticateStaffWithDeviceTrustCore({skId,password:'correct-password',deviceToken});
 const args={skId,challengeId:a.challengeId,deviceToken};
 assert.equal((await b.api.resendStaffOtpCore(args)).code,'RESEND_COOLDOWN');
 assert.equal((await b.api.resendStaffOtpCore({...args,deviceToken:other})).ok,false);
 const initial=b.deliveries[0].payload.code;
 await b.api.verifyStaffOtpAndTrustDeviceCore({...args,code:initial==='000000'?'000001':'000000'});
 b.advance(61000);
 const requests=await Promise.all(Array.from({length:5},()=>b.api.resendStaffOtpCore(args)));
 assert.equal(requests.filter(x=>x.ok).length,1);assert.equal(b.deliveries.length,2);assert.equal(b.db.staff_login_otps[0].attempts,1);
 b.advance(61000);assert.equal((await b.api.resendStaffOtpCore(args)).resendsRemaining,0);
 b.advance(61000);assert.equal((await b.api.resendStaffOtpCore(args)).code,'RESEND_LIMIT');
 const code=b.deliveries.at(-1).payload.code;
 const verified=await Promise.all([b.api.verifyStaffOtpAndTrustDeviceCore({...args,code,trustDevice:true}),b.api.verifyStaffOtpAndTrustDeviceCore({...args,code})]);
 assert.equal(verified.filter(x=>x.ok).length,1);assert.equal(b.db.staff_trusted_devices.length,0);
});
test('expiry and failed delivery or inactive staff cannot issue sessions',async()=>{
 const b=createBackend(),deviceToken=(await b.api.issueStaffDeviceTokenCore()).deviceToken;
 b.setFailDelivery(true);assert.equal((await b.api.authenticateStaffWithDeviceTrustCore({skId,password:'correct-password',deviceToken})).ok,false);
 assert.equal(b.db.staff_login_otps[0].used,true);b.setFailDelivery(false);
 const a=await b.api.authenticateStaffWithDeviceTrustCore({skId,password:'correct-password',deviceToken});
 const code=b.deliveries.at(-1).payload.code;
 b.advance(301000);assert.equal((await b.api.verifyStaffOtpAndTrustDeviceCore({skId,code,deviceToken,challengeId:a.challengeId})).ok,false);
 const replacement=await b.api.resendStaffOtpCore({skId,deviceToken,challengeId:a.challengeId});
 assert.equal(replacement.ok,true);b.setIdentityActive(false);
 assert.equal((await b.api.verifyStaffOtpAndTrustDeviceCore({skId,code:b.deliveries.at(-1).payload.code,deviceToken,challengeId:a.challengeId})).ok,false);
 assert.equal(b.db.staff_trusted_devices.length,0);
});
test('account issuance ceiling applies to sequential initial requests',async()=>{
 const b=createBackend(),deviceToken=(await b.api.issueStaffDeviceTokenCore()).deviceToken;
 for(let i=0;i<5;i++)assert.equal((await b.api.authenticateStaffWithDeviceTrustCore({skId,password:'correct-password',deviceToken})).ok,true);
 assert.equal((await b.api.authenticateStaffWithDeviceTrustCore({skId,password:'correct-password',deviceToken})).code,'ISSUANCE_LIMIT');
});
test('public legacy staff login cannot return a password-only session',async()=>{
 const facade=await fs.readFile(new URL('../src/backend/SKANDI_CORE/staffAuth.web.js',import.meta.url),'utf8');
 assert.match(facade,/loginStaffWithSkId\s*=\s*webMethod\([\s\S]*?DEVICE_VERIFICATION_REQUIRED/);
 assert.doesNotMatch(facade,/loginStaffWithSkIdCore/);
});
