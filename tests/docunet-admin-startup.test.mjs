import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const script=read('riaintra-embeds/docunet-admin/skandi-docunet-admin.js');
const html=read('riaintra-embeds/docunet-admin/skandi-docunet-admin.html');
const controller=read('src/pages/DocuNet Administration.u5a64.js');
const core=read('src/backend/SKANDI_CORE/docuNet.js');
function makeBrowser(){
  const ids=new Map([...html.matchAll(/id="([^"]+)"/g)].map(m=>[m[1],{
    value:'',innerHTML:'',textContent:'',className:'',options:[],selectedOptions:[],
    addEventListener(){},classList:{toggle(){},add(){},remove(){}},style:{},children:[],replaceChildren(...children){this.children=children;}
  }]));
  const posts=[],timers=new Map(),listeners={};let next=0;
  const parent={postMessage:m=>posts.push(m)};
  const ctx=vm.createContext({
    document:{getElementById:id=>ids.get(id)||null,querySelectorAll:()=>[],createElement:tagName=>({tagName})},
    window:{parent,addEventListener:(name,fn)=>{listeners[name]=fn;},scrollTo(){},open(){}},URL,
    setTimeout:(fn,ms)=>{const id=++next;timers.set(id,{fn,ms});return id;},
    clearTimeout:id=>timers.delete(id),
    console
  });
  vm.runInContext(script,ctx);
  return {ids,posts,timers,ctx,deliver:(m,source=parent)=>listeners.message({source,data:{source:'SKANDI_WIX_PARENT',...m}}),
    tick(ms){const entry=[...timers].find(([,v])=>v.ms===ms);assert.ok(entry,'timer exists: '+ms);timers.delete(entry[0]);entry[1].fn();}};
}
test('admin starts, retries lost readiness, accepts only parent reply and loads register once',()=>{
  const b=makeBrowser();
  assert.equal(b.posts[0].type,'ADMIN_READY');
  const requestId=b.posts[0].requestId;
  b.tick(3000);assert.equal(b.posts[1].type,'ADMIN_BOOTSTRAP');assert.equal(b.posts[1].requestId,requestId);
  b.deliver({type:'ADMIN_BOOTSTRAP_RESULT',requestId,categories:[]},{});
  b.deliver({type:'ADMIN_BOOTSTRAP_RESULT',requestId:'old',payload:{categories:[]}});
  assert.equal(b.posts.length,2);
  b.deliver({type:'ADMIN_BOOTSTRAP_RESULT',requestId,payload:{session:{name:'Staff'},categories:[]}});
  assert.equal(b.posts.filter(m=>m.type==='ADMIN_SEARCH_DOCS').length,1);
  assert.equal(b.posts.filter(m=>m.type==='ADMIN_AUDIT_SEARCH').length,1);
  assert.equal(b.timers.size,0);
  b.deliver({type:'ADMIN_BOOTSTRAP_RESULT',requestId,payload:{categories:[]}});
  assert.equal(b.posts.length,4);
  b.deliver({type:'ADMIN_DOC_SEARCH_RESULT',payload:{documents:[]}});
  assert.match(b.ids.get('docTable').innerHTML,/No registered documents yet/);
  assert.match(b.ids.get('docTable').innerHTML,/Open storage files/);
});
test('admin stops with a retryable diagnostic instead of waiting forever; backend failures are surfaced',()=>{
  const b=makeBrowser();
  b.tick(3000);b.tick(3000);b.tick(3000);
  assert.equal(b.posts.filter(x=>x.type==='ADMIN_READY'||x.type==='ADMIN_BOOTSTRAP').length,4);
  b.tick(20000);assert.match(b.ids.get('status').textContent,/could not connect/);assert.equal(b.timers.size,0);
  b.ids.get('refreshBtn').onclick();
  const requestId=b.posts.at(-1).requestId;
  b.deliver({type:'ADMIN_ERROR',action:'ADMIN_READY',requestId,message:'DOCUNET_ADMIN_ACCESS_REQUIRED'});
  assert.equal(b.timers.size,0);assert.match(b.ids.get('status').textContent,/need DocuNet Administration access/);
  b.deliver({type:'ADMIN_ERROR',action:'ADMIN_STORAGE_LIST',message:'storage offline'});
  assert.match(b.ids.get('storageSummary').textContent,/Could not load/);
});
test('Wix controller coalesces concurrent startup reads and correlates success or rejection',async()=>{
  let listener,calls=0,resolve,reject;
  const sent=[];
  const component={onMessage:fn=>{listener=fn;},postMessage:m=>sent.push(m)};
  const $w=id=>{assert.equal(id,'#docuNetAdminEmbed');return component;};$w.onReady=fn=>fn();
  const ctx=vm.createContext({$w,getDocuNetAdminBootstrap:()=>{calls++;return new Promise((yes,no)=>{resolve=yes;reject=no;});}});
  vm.runInContext(controller.replace(/^import\b[\s\S]*?;/gm,''),ctx);
  const send=(type,requestId)=>listener({data:{source:'SKANDI_DOCUNET_ADMIN',type,requestId}});
  const a=send('ADMIN_READY','boot1'),b=send('ADMIN_BOOTSTRAP','boot1');
  await Promise.resolve();assert.equal(calls,1);
  resolve({categories:[]});await Promise.all([a,b]);
  assert.equal(sent.length,2);assert.ok(sent.every(m=>m.type==='ADMIN_BOOTSTRAP_RESULT'&&m.requestId==='boot1'));
  const c=send('ADMIN_READY','boot2');await Promise.resolve();reject(new Error('denied'));await c;
  assert.equal(sent.at(-1).action,'ADMIN_READY');assert.equal(sent.at(-1).requestId,'boot2');assert.equal(sent.at(-1).message,'denied');
});
test('DocuNet admin uses the server-computed app grant, not raw roles or viewer access',async()=>{
  let session={apps:[{id:'docunet-viewer'}],permissionKeys:['docunet'],isSystemAdmin:true};
  const ctx=vm.createContext({requireStaffPortalSessionCore:async()=>session});
  vm.runInContext(core.replace(/^import\b[\s\S]*?;/gm,'').replace(/^export /gm,'')+'\nthis.check=access;',ctx);
  await assert.rejects(ctx.check(true),/DOCUNET_ADMIN_ACCESS_REQUIRED/);
  assert.equal(await ctx.check(false),session);
  session={apps:[{id:'docunet-admin'}]};assert.equal(await ctx.check(true),session);
});

test('DocuNet admin initial HTML is compatible with the installed receiver nested-frame guard',()=>{
  assert.doesNotMatch(html,/<iframe\b/i);
  assert.match(html,/<div id="pdfPreviewHost" class="pdf"/);
});
test('DocuNet admin creates PDF frame only for signed private bucket access and discards it on close',()=>{
  const b=makeBrowser(),host=b.ids.get('pdfPreviewHost');
  assert.equal(host.children.length,0);
  for(const signedUrl of ['javascript:alert(1)','https://example.com/not-a-pdf','https://example.com/storage/v1/object/sign/other-bucket/a.pdf?token=abc','https://example.com/storage/v1/object/sign/docunet-controlled/a.pdf']){
    b.deliver({type:'ADMIN_STORAGE_PREVIEW_RESULT',payload:{signedUrl}});
    assert.equal(host.children.length,0);
    assert.match(b.ids.get('status').textContent,/valid private DocuNet PDF link/);
  }
  const signedUrl='https://example.supabase.co/storage/v1/object/sign/docunet-controlled/manuals/a.pdf?token=test-token';
  b.deliver({type:'ADMIN_STORAGE_PREVIEW_RESULT',payload:{signedUrl,title:'Manual'}});
  assert.equal(host.children.length,1);
  assert.equal(host.children[0].tagName,'iframe');
  assert.equal(host.children[0].src,signedUrl+'#toolbar=1&navpanes=1&view=FitH');
  assert.equal(host.children[0].referrerPolicy,'no-referrer');
  assert.doesNotMatch(b.ids.get('viewerMeta').textContent,/test-token/);
  b.ids.get('closeViewerBtn').onclick();
  assert.equal(host.children.length,0);
  assert.equal(vm.runInContext('state.previewUrl',b.ctx),'');
});
