import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {SITE_MAP,isSafeInternalRoute} from '../src/public/siteMap.js';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const facade=read('src/backend/SKANDI_CORE/uniform.web.js');
const employee=read('src/pages/Uniform Center.lukfc.js');
const admin=read('src/pages/Uniform Control.yx92b.js');
const plain=source=>source.replace(/^import\b[\s\S]*?;/gm,'').replace(/^export /gm,'');
const methodNames=['handleUniformAction','getUniformEmployeeBootstrap','checkUniformAdminAccess','submitUniformEmployeeOrder','acknowledgeUniformPolicy','getUniformPolicyPdf'];
function fixture(){
  const calls=[],permissions=[],session={authorized:true,admin:true};
  const context={UNIFORM_CORE_VERSION:'test',Permissions:{SiteMember:'SiteMember'},webMethod:(permission,fn)=>{permissions.push(permission);return fn;}};
  const imported=facade.match(/import\s*\{([^}]+)\}\s*from "backend\/SKANDI_CORE\/uniform";/)[1].split(',').map(x=>x.trim());
  // The core import list is the authoritative function set. The first import
  // can also be included by the regex; only stub identifiers ending in Core.
  for(const name of imported.filter(x=>/^\w+Core$/.test(x))){
    context[name]=async payload=>{
      calls.push({name,payload});
      if(!session.authorized || (name==='getUniformAdminBootstrapCore'&&!session.admin)){
        const err=new Error('denied');err.code='UNIFORM_ADMIN_ACCESS_REQUIRED';throw err;
      }
      if(name==='getUniformAdminBootstrapCore')return payload?.accessCheckOnly===true?{authorized:true}:{catalog:[],categories:[]};
      if(name==='getUniformEmployeeBootstrapCore')return {catalog:[],wallet:{availablePoints:10}};
      return {ok:true};
    };
  }
  const ctx=vm.createContext(context);
  vm.runInContext(plain(facade)+'\nthis.methods={'+methodNames.join(',')+'};',ctx);
  return {methods:ctx.methods,calls,permissions,session};
}
test('Wix proxy exports are direct explicit SiteMember webMethods for both Uniform pages',()=>{
  for(const name of methodNames){
    assert.match(facade,new RegExp('export const '+name+'\\s*=\\s*webMethod\\(Permissions\\.SiteMember,\\s*async\\b'));
  }
  assert.doesNotMatch(facade,/webMethod\(MEMBER,/);
  assert.doesNotMatch(employee,/\bhandleUniformAction\b/);
  assert.match(admin,/import \{ handleUniformAction \} from "backend\/SKANDI_CORE\/uniform\.web"/);
});
test('explicit web methods preserve existing action response contracts and restrict employee calls to fixed actions',async()=>{
  const f=fixture();
  assert.equal(f.permissions.length,6);assert.ok(f.permissions.every(p=>p==='SiteMember'));
  const bootstrap=await f.methods.getUniformEmployeeBootstrap({type:'UNIFORM_ADMIN_BOOTSTRAP'});
  assert.equal(bootstrap.responseType,'UNIFORM_EMPLOYEE_BOOTSTRAP_RESULT');assert.equal(bootstrap.ok,true);
  assert.equal(f.calls[0].name,'getUniformEmployeeBootstrapCore');
  const access=await f.methods.checkUniformAdminAccess({accessCheckOnly:false});
  assert.equal(access.payload.authorized,true);assert.equal(f.calls[1].payload.accessCheckOnly,true);
  const order=await f.methods.submitUniformEmployeeOrder({items:[],type:'UNIFORM_ADMIN_SAVE_ITEM'});
  assert.equal(order.responseType,'UNIFORM_EMPLOYEE_ORDER_SUBMITTED');assert.equal(f.calls[2].name,'submitUniformEmployeeOrderCore');
  const ack=await f.methods.acknowledgeUniformPolicy({policyId:'p',policyVersion:'v1'});
  assert.equal(ack.responseType,'UNIFORM_EMPLOYEE_ACK_OK');assert.equal(f.calls[3].payload.policyId,'p');
  assert.equal((await f.methods.handleUniformAction({type:'UNIFORM_ADMIN_BOOTSTRAP'})).responseType,'UNIFORM_ADMIN_BOOTSTRAP_RESULT');
  f.session.admin=false;
  const denied=await f.methods.checkUniformAdminAccess();
  assert.equal(denied.ok,false);assert.equal(denied.payload.code,'UNIFORM_ADMIN_ACCESS_REQUIRED');
});
function browser(methods,session={authorized:true}){
  let listener;const replies=[],routes=[];
  const component={onMessage:fn=>{listener=fn;},postMessage:m=>replies.push(m)};
  const $w=id=>{assert.equal(id,'#uniformCenterEmbed');return component;};$w.onReady=fn=>fn();
  const ctx=vm.createContext({preferredDocumentLanguage:()=>"SV",$w,SITE_MAP,isSafeInternalRoute,wixLocation:{to:path=>routes.push(path)},getStaffPortalSession:async()=>session,...methods});
  vm.runInContext(plain(employee),ctx);
  const send=(type,payload={})=>listener({data:{source:'SKANDI_UNIFORM_EMPLOYEE',type,payload}});
  return {replies,routes,send};
}
test('employee controller bootstrap and Admin Login invoke the actual explicit facade and do not navigate on denied access',async()=>{
  const f=fixture(),b=browser(f.methods);
  await b.send('UNIFORM_EMPLOYEE_READY');
  assert.equal(b.replies.at(-1).type,'UNIFORM_EMPLOYEE_BOOTSTRAP_RESULT');
  await b.send('UNIFORM_EMPLOYEE_ADMIN_LOGIN');
  assert.equal(b.replies.at(-1).type,'UNIFORM_EMPLOYEE_ADMIN_GRANTED');assert.equal(b.routes.at(-1),SITE_MAP.uniformControl);
  f.session.admin=false;const before=b.routes.length;
  await b.send('UNIFORM_EMPLOYEE_ADMIN_LOGIN');
  assert.equal(b.replies.at(-1).type,'UNIFORM_EMPLOYEE_ADMIN_DENIED');assert.equal(b.routes.length,before);
  await b.send('UNIFORM_EMPLOYEE_SUBMIT_ORDER',{items:[{itemId:'x'}]});
  assert.equal(b.replies.at(-1).type,'UNIFORM_EMPLOYEE_ORDER_SUBMITTED');
  await b.send('UNIFORM_EMPLOYEE_ACK_POLICY',{policyId:'p',policyVersion:'v1'});
  assert.equal(b.replies.at(-1).type,'UNIFORM_EMPLOYEE_ACK_OK');
});
test('missing published web methods return deployment diagnostics, never an undefined-function exception or an access grant',async()=>{
  const f=fixture(),b=browser({...f.methods,getUniformEmployeeBootstrap:undefined,checkUniformAdminAccess:undefined});
  await b.send('UNIFORM_EMPLOYEE_READY');
  assert.equal(b.replies.at(-1).type,'UNIFORM_EMPLOYEE_ERROR');
  assert.equal(b.replies.at(-1).code,'UNIFORM_WEB_FACADE_MISMATCH');
  await b.send('UNIFORM_EMPLOYEE_ADMIN_LOGIN');
  assert.equal(b.replies.at(-1).type,'UNIFORM_EMPLOYEE_ADMIN_DENIED');
  assert.equal(b.replies.at(-1).payload.code,'UNIFORM_WEB_FACADE_MISMATCH');
  assert.equal(b.routes.length,0);
  const anon=browser(f.methods,{authorized:false});
  await anon.send('UNIFORM_EMPLOYEE_READY');assert.equal(anon.routes[0],SITE_MAP.riaintra);
});
