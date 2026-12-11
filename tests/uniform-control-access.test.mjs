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

test('employee catalog preview uses existing administrative authorization but never widens order eligibility',()=>{
  const ctx=vm.createContext({...validation,hasUniformControlAccessCore:authFixture().hasUniformControlAccessCore,SkandiError:class extends Error{}});
  vm.runInContext(plain(coreSource)+'\nthis.preview=employeeCatalogForSession;this.eligible=eligibleForProfile;',ctx);
  const catalog=[
    {itemId:'1',title:'Jacket',active:true,stockStatus:'IN_STOCK',availableRoles:['F1','CEO']},
    {itemId:'2',title:'Shirt',active:true,stockStatus:'IN_STOCK',availableRoles:['ROLE-TEC-044']},
    {itemId:'3',title:'Archived',active:true,stockStatus:'ARCHIVED',availableRoles:['ALL']},
    {itemId:'4',title:'Deleted',active:false,stockStatus:'DELETED',availableRoles:['ALL']},
    {itemId:'5',title:'Hidden',active:true,stockStatus:'HIDDEN',availableRoles:['ALL']},
    {itemId:'6',title:'Base restricted',active:true,stockStatus:'IN_STOCK',availableRoles:['ALL'],availableBases:['ARN']},
  ];
  const profile={accessRole:'SUPER_ADMIN',roleId:'ROLE-TEC-044',jobCode:'ROLE-TEC-044',baseCode:'JFK'};
  const admin={authorized:true,accessRole:'SUPER_ADMIN',isSystemAdmin:true};
  const preview=ctx.preview(catalog,profile,[],admin);
  assert.equal(preview.catalog.length,3);
  assert.equal(preview.catalogAccess.adminPreview,true);
  assert.equal(preview.catalogAccess.eligibleCount,1);
  assert.equal(preview.catalog.find(x=>x.itemId==='1').orderEligible,false);
  assert.equal(preview.catalog.find(x=>x.itemId==='6').orderEligible,false);
  assert.equal(ctx.eligible(catalog[0],profile),false);
  const ordinary={authorized:true,accessRole:'STAFF',allowedApps:['uniform']};
  const employee=ctx.preview(catalog,profile,[],ordinary);
  assert.equal(employee.catalog.length,1);
  assert.equal(employee.catalog[0].itemId,'2');
  assert.equal(employee.catalogAccess.adminPreview,false);
  const legacy=ctx.preview(catalog,{roleId:'F1'},[],ordinary);
  assert.equal(legacy.catalog.some(x=>x.itemId==='1'),true);
  assert.equal(ctx.preview(catalog,{roleId:'UNASSIGNED'},[],ordinary).catalog.length,0);
});
test('Uniform admin eligibility editor includes canonical active job roles even before hiring',async()=>{
  const ctx=vm.createContext({...validation,restRequest:async ({table,query})=>{
    if(table==='org_job_roles'){assert.equal(query.active,'eq.true');return [{role_id:'ROLE-EXE-003',job_code:'ROLE-EXE-003',department_code:'EXE'}];}
    return [];
  }});
  vm.runInContext(plain(coreSource)+'\nthis.options=uniformEligibilityOptions;',ctx);
  const options=await ctx.options();
  assert.ok(options.roles.includes('ROLE_EXE_003'));
  assert.ok(options.departments.includes('EXE'));
  assert.ok(options.roles.includes('ALL'));
});
test('employee ordering rechecks the server-owned eligibility and catalog lifecycle',()=>{
  const start=coreSource.indexOf('export async function submitUniformEmployeeOrderCore');
  const body=coreSource.slice(start);
  assert.match(body,/!isEmployeeCatalogVisible\(product\)/);
  assert.match(body,/!eligibleForProfile\(product, profile\)/);
  assert.match(body,/!isUuid\(profile.agentUserId\)/);
  assert.doesNotMatch(body.slice(0,body.indexOf('const replacement =')),/hasUniformControlAccessCore\(session\)/);
});
