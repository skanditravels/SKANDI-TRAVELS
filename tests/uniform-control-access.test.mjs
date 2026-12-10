import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as validation from '../src/backend/SKANDI_CORE/platformValidation.js';
import {TtlCache} from '../src/backend/SKANDI_CORE/platformCache.js';
import {SITE_MAP,APP_ROUTES} from '../src/public/siteMap.js';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const plain=source=>source.replace(/^import\b[\s\S]*?;/gm,'').replace(/^export /gm,'');
const staffSource=read('src/backend/SKANDI_CORE/staffAuth.js');
const coreSource=read('src/backend/SKANDI_CORE/uniform.js');
const pageSource=read('src/pages/Uniform Control.yx92b.js');
const html=read('riaintra-embeds/uniform-control/skandi-uniform-control.html');

function authFixture(){
  const ctx=vm.createContext({...validation,TtlCache,SITE_MAP,APP_ROUTES});
  vm.runInContext(plain(staffSource)+'\nthis.api={alteaApps,staffApplicationAccess,hasUniformControlAccessCore};',ctx);
  return ctx.api;
}
test('Uniform Control uses identical route and backend grants; ordinary Uniform Center access is not admin access',()=>{
  const api=authFixture(),base={authorized:true,accessRole:'STAFF',allowedApps:['uniform'],permissionKeys:['uniform'],permissionGroups:['employees'],apps:[]};
  for(const [extra,expected] of [
    [{},false],
    [{permissionGroups:['employees','uniform-admin']},true],
    [{permissionGroups:['uniform_admin']},true],
    [{permissionKeys:['uniform_manage']},true],
    [{permissionKeys:['uniform-admin']},true],
    [{accessRole:'UNIFORM_MANAGER'},true],
    [{accessRole:'OWNER'},true],
    [{allowedApps:['*']},true],
    [{permissionGroups:['system-admin']},true],
    [{accessRole:'READ_ONLY',allowedApps:[],permissionKeys:[],permissionGroups:[]},false]
  ]){
    const session={...base,...extra};
    assert.equal(api.hasUniformControlAccessCore(session),expected,JSON.stringify(extra));
    assert.equal(api.alteaApps(session).some(a=>a.id==='uniform-control'),expected,JSON.stringify(extra));
    assert.equal(api.staffApplicationAccess(session).allowed.includes(SITE_MAP.uniformControl),expected,JSON.stringify(extra));
    assert.ok(api.staffApplicationAccess(session).managed.includes(SITE_MAP.uniformControl));
  }
  assert.equal(api.hasUniformControlAccessCore({...base,authorized:false,isSystemAdmin:true}),false);
});

test('Uniform admin bootstrap access check is authorized but performs no catalog, wallet or order reads',async()=>{
  const api=authFixture();
  let session={authorized:true,accessRole:'STAFF',permissionGroups:['uniform-admin'],profile:{id:'staff'},apps:[]},reads=[];
  const ctx=vm.createContext({...validation,hasUniformControlAccessCore:api.hasUniformControlAccessCore,
    requireStaffPortalSessionCore:async()=>session,restRequest:async x=>{reads.push(x);return [];},
    listAssetsCore:async()=>({assets:[]}),SkandiError:class extends Error{constructor(code,message){super(message||code);this.code=code;}}
  });
  vm.runInContext(plain(coreSource),ctx);
  const access=await ctx.getUniformAdminBootstrapCore({accessCheckOnly:true});
  assert.equal(access.authorized,true);assert.equal(reads.length,0);
  const data=await ctx.getUniformAdminBootstrapCore();
  assert.ok(Array.isArray(data.catalog));assert.ok(Array.isArray(data.categories));
  assert.ok(reads.some(x=>x.table==='uniform_catalog_items'));
  assert.ok(reads.some(x=>x.table==='uniform_wallets'));
  session={...session,permissionGroups:['employees']};
  const before=reads.length;
  await assert.rejects(ctx.getUniformAdminBootstrapCore({accessCheckOnly:true}),/Uniform Control admin permission required/);
  assert.equal(reads.length,before);
});

test('Wix Uniform Control waits for ready, coalesces equal queries, replies to each request ID and preserves search',async()=>{
  let listener;const replies=[],calls=[],resolvers=[];
  const component={onMessage:fn=>{listener=fn;},postMessage:m=>replies.push(m)};
  const $w=id=>{assert.equal(id,'#uniformControlEmbed');return component;};$w.onReady=fn=>fn();
  const ctx=vm.createContext({$w,SITE_MAP,handleUniformAction:input=>{calls.push(input);return new Promise(resolve=>resolvers.push(resolve));}});
  vm.runInContext(plain(pageSource),ctx);
  assert.equal(calls.length,0);assert.equal(replies[0].type,'UNIFORM_ADMIN_HOST_READY');
  const send=(type,requestId,query='')=>listener({data:{source:'SKANDI_UNIFORM_ADMIN',type,requestId,payload:{query}}});
  const a=send('UNIFORM_ADMIN_READY','a','shirt'),b=send('UNIFORM_ADMIN_BOOTSTRAP','b','shirt'),c=send('UNIFORM_ADMIN_BOOTSTRAP','c','coat');
  await Promise.resolve();assert.equal(calls.length,2);assert.equal(calls[0].payload.query,'shirt');assert.equal(calls[1].payload.query,'coat');
  resolvers[0]({ok:true,responseType:'UNIFORM_ADMIN_BOOTSTRAP_RESULT',payload:{catalog:[{itemCode:'SHIRT'}],categories:[]}});
  resolvers[1]({ok:false,payload:{code:'UNIFORM_ADMIN_ACCESS_REQUIRED',message:'Access denied'}});
  await Promise.all([a,b,c]);
  assert.equal(replies.find(m=>m.requestId==='a').payload.catalog[0].itemCode,'SHIRT');
  assert.equal(replies.find(m=>m.requestId==='b').type,'UNIFORM_ADMIN_BOOTSTRAP_RESULT');
  assert.equal(replies.find(m=>m.requestId==='c').type,'UNIFORM_ADMIN_ERROR');
});

test('Uniform Control startup and refresh use bounded read-only retries and keep the complete catalog',()=>{
  assert.match(html,/const bootstrapRequest = useRef\(null\)/);
  assert.match(html,/const id=reqId\(\),active=\{id,timers:\[\]\}/);
  assert.match(html,/post\(type,\{\},id\)/);
  assert.match(html,/m\.requestId!==active\.id/);
  assert.match(html,/Uniform Control could not synchronize\. Select Refresh to retry/);
  assert.match(html,/stopRefresh\(\); pending\.current\.forEach/);
  assert.doesNotMatch(coreSource,/allowedFits\.map\(lower\)|sizes\.map\(lower\)/);
});

test('Uniform icons are mounted in an unmanaged wrapper rather than replacing React-owned placeholders',()=>{
  assert.match(html,/const host=useRef\(null\)/);
  assert.match(html,/el\.replaceChildren\(placeholder\)/);
  assert.match(html,/return <span ref=\{host\}/);
  assert.doesNotMatch(html,/<i data-lucide=\{name\}/);
});
