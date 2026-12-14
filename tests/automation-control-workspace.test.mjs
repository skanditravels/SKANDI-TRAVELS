import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import { createRequire } from 'node:module';
const require=createRequire(import.meta.url);
const {JSDOM}=require('../scripts/node_modules/jsdom');
const {parse}=require('../scripts/node_modules/acorn');
const root=new URL('../',import.meta.url);
const read=async path=>fs.readFile(new URL(path,root),'utf8');
const id='13b7f361-f47e-4a28-93bf-1cbcc8ce6624';
const draftId='2fd786f7-9ae9-4383-9ce6-675569a22657';

test('Automation Control backend imports resolve to existing exported symbols',async()=>{
 const queue=['src/pages/Automation Control.ometk.js'],seen=new Set();
 const namedExports=source=>{
  const names=new Set();
  for(const node of parse(source,{ecmaVersion:'latest',sourceType:'module'}).body){
   if(node.type!=='ExportNamedDeclaration')continue;
   if(node.declaration?.id?.name)names.add(node.declaration.id.name);
   for(const declaration of node.declaration?.declarations||[])if(declaration.id?.type==='Identifier')names.add(declaration.id.name);
   for(const specifier of node.specifiers||[])names.add(specifier.exported.name);
  }
  return names;
 };
 while(queue.length){
  const file=queue.pop();if(seen.has(file))continue;seen.add(file);
  const ast=parse(await read(file),{ecmaVersion:'latest',sourceType:'module'});
  for(const node of ast.body.filter(n=>n.type==='ImportDeclaration'&&n.source.value.startsWith('backend/SKANDI_CORE/'))){
   const target='src/'+node.source.value+'.js';
   let source;try{source=await read(target)}catch(error){assert.fail(`${file} imports missing ${target}: ${error.code}`)}
   const exports=namedExports(source);
   for(const specifier of node.specifiers.filter(x=>x.type==='ImportSpecifier'))assert.ok(exports.has(specifier.imported.name),`${target} does not export ${specifier.imported.name} (imported by ${file})`);
   queue.push(target);
  }
 }
});

test('Automation Control registry points to the current page controller',async()=>{
 const {inventory}=await import('../scripts/lib/inventory.mjs'),{fileURLToPath}=await import('node:url');
 const {rows}=await inventory(fileURLToPath(root)),row=rows.find(item=>item.key==='automationControl');
 assert.equal(row.controller,'src/pages/Automation Control.ometk.js');
 assert.deepEqual(row.issues,[]);
});

async function workspaceHarness({role='OWNER',record,revisionRecord}={}){
 const source=(await read('src/backend/SKANDI_CORE/automationsWorkspace.js')).replace(/^import .*;\s*$/gm,'').replace(/^export /gm,'');
 const calls=[];
 const current=record||{_id:id,revision:'4',origin:'USER',configuration:{status:'INACTIVE',trigger:{appId:id,triggerKey:'hello'},actions:{},rootActionIds:[]}};
 const mock={
  getAutomation:async()=>structuredClone(current),
  getAutomationRevision:async(...args)=>{calls.push(['revision',...args]);return {automation:structuredClone(revisionRecord||current)}},
  updateAutomation:async(...args)=>{calls.push(['update',...args]);current.configuration=args[1].configuration;if(typeof args[1].archived==='boolean')current.archived=args[1].archived;return structuredClone(current)},
  validateAutomation:async()=>({status:'VALID'}),
  updateDraftAutomation:async(...args)=>{calls.push(['update',...args]);return structuredClone({...current,...args[1]})},
  getOrCreateDraftAutomation:async()=>structuredClone(current),
  queryAutomationsWithDrafts:async()=>({automations:[structuredClone(current)],pagingMetadata:{hasNext:false}})
 };
 const provider=new Proxy(mock,{get:(o,k)=>o[k]||async function(){throw new Error('Unexpected provider call: '+String(k))}});
 const ctx={auth:{elevate:x=>x},automationsV2:provider,triggerCatalog:provider,actionCatalog:provider,automationEmailAction:provider,randomUUID:()=>id,
 requireStaffPortalSessionCore:async()=>({accessRole:role,profile:{}}),getVoyAdminBootstrapCore:async()=>({campaigns:[]}),saveVoyEntityCore:async()=>({ok:true,entity:{}}),deleteVoyEntityCore:async()=>({ok:true}),getAutomationAdminSnapshotCore:async()=>({automations:[]}),EMAIL_PLATFORM:{},EMAIL_WORKFLOWS:{},COMMON_DYNAMIC_VARIABLE_KEYS:[],console};
 vm.createContext(ctx);vm.runInContext(source+'\nthis.exposed={redactDefinition,restoreDefinition,connectionFields,content,setAutomationStatusCore,setAutomationArchivedCore,saveAutomationDraftCore,completeDraftRevision,preserveSchemas,checkPublishedSchema,publishAutomationDraftCore};',ctx);
 return {api:ctx.exposed,calls,current};
}

test('protected values remain server side and cannot be replaced',async()=>{
 const {api}=await workspaceHarness();const source={api_key:'original',nested:{authorizationHeader:'Bearer abc',ordinary:'ok'}};
 const visible=api.redactDefinition(source);
 assert.equal(visible.api_key,'[protected]');assert.equal(visible.nested.authorizationHeader,'[protected]');
 assert.equal(api.restoreDefinition(visible,source).api_key,'original');
 assert.throws(()=>api.restoreDefinition({...visible,api_key:'replacement'},source),/Protected values/);
});

test('status updates preserve optional override schemas and require a verified revision',async()=>{
 const full={_id:id,revision:'4',origin:'USER',configuration:{status:'INACTIVE',trigger:{appId:id,triggerKey:'hello',overrideOutputSchema:{type:'object'}},actions:{},rootActionIds:[]}};
 const {api,calls}=await workspaceHarness({revisionRecord:full});const result=await api.setAutomationStatusCore({automationId:id,revision:'4',active:true,confirm:true});
 assert.equal(result.status,'ACTIVE');assert.deepEqual(Array.from(calls[0][2].fields),['OVERRIDE_SCHEMA']);assert.equal(calls[1][2].configuration.trigger.overrideOutputSchema.type,'object');
 const mismatch=await workspaceHarness({revisionRecord:{...full,revision:'5'}});
 await assert.rejects(mismatch.api.setAutomationStatusCore({automationId:id,revision:'4',active:true,confirm:true}),/could not be confirmed/);
 assert.equal(mismatch.calls.some(x=>x[0]==='update'),false);
});

test('non-administrators cannot change workflow status',async()=>{
 const {api,calls}=await workspaceHarness({role:'STAFF'});
 await assert.rejects(api.setAutomationStatusCore({automationId:id,revision:'4',active:true,confirm:true}),/administrator access/);assert.equal(calls.length,0);
});

test('provider-owned workflow connections cannot be changed by a draft save',async()=>{
 const old={_id:draftId,revision:'2',origin:'PREINSTALLED',draftInfo:{originalAutomationId:id},configuration:{status:'INACTIVE',trigger:{appId:id,triggerKey:'hello'},rootActionIds:['a'],actions:{a:{type:'APP_DEFINED',appDefinedInfo:{postActionIds:['b']}},b:{type:'DELAY',delayInfo:{postActionIds:[]}}}}};
 const {api}=await workspaceHarness({record:old});const definition={name:'Test',configuration:structuredClone(old.configuration)};definition.configuration.actions.a.appDefinedInfo.postActionIds=[];
 await assert.rejects(api.saveAutomationDraftCore({draftId,originalId:id,revision:'2',definition}),/Reconnecting steps/);
});

test('HTML and visual message content use the service composer JSON envelope',async()=>{
 const {api}=await workspaceHarness();const html='<!doctype html><html><body>Hello</body></html>';
 const result=api.content({sourceMode:'HTML',subject:'Subject',preheader:'',htmlSource:html});assert.deepEqual(JSON.parse(result.composer.composerDataJson),{html});
});

test('interface displays system terminology while preserving provider identifiers',async()=>{
 const html=await read('riaintra-embeds/automation-control/skandi-automation-control.html');
 const js=await read('riaintra-embeds/automation-control/skandi-automation-control.js');
 const dom=new JSDOM(html,{runScripts:'outside-only',url:'https://example.test/'});const {window:w}=dom;const messages=[];
 w.postMessage=(m)=>messages.push(m);w.eval(js);w.document.dispatchEvent(new w.Event('DOMContentLoaded'));
 const request=messages.find(m=>m.type==='AUTOMATION_CONSOLE_REFRESH');assert.ok(request);
 w.dispatchEvent(new w.MessageEvent('message',{source:w,data:{source:'SKANDI_WIX_PARENT',type:'AUTOMATION_CONSOLE_BOOTSTRAP',requestId:request.requestId,payload:{live:{automations:[]},workspace:{templates:[],triggers:[],actions:[]},platform:{workflows:[{workflowKey:'WIX_CUSTOM',category:'Wix example',audiences:['CUSTOMER']}]}}}}));
 await new Promise(resolve=>setTimeout(resolve,0));const opt=w.document.querySelector('#catalogWorkflow option[value="WIX_CUSTOM"]');assert.ok(opt);assert.doesNotMatch(opt.textContent,/wix/i);
 assert.doesNotMatch(w.document.body.textContent,/\bwix\b/i);dom.window.close();
});

test('message previews are created on demand in a fully sandboxed frame',async()=>{
 const {inventory}=await import('../scripts/lib/inventory.mjs');const {compilePage}=await import('../scripts/lib/compile.mjs');
 const {fileURLToPath}=await import('node:url');const dir=fileURLToPath(root),{rows}=await inventory(dir);
 const html=await compilePage(dir,rows.find(row=>row.key==='automationControl'));
 const dom=new JSDOM(html,{runScripts:'outside-only',url:'https://example.test/'}),w=dom.window,messages=[];
 const tick=()=>new Promise(resolve=>setImmediate(resolve));
 const respond=(request,type,payload)=>w.dispatchEvent(new w.MessageEvent('message',{source:w,data:{source:'SKANDI_WIX_PARENT',type,requestId:request.requestId,payload}}));
 try{
  w.postMessage=m=>messages.push(m);w.eval(w.document.querySelector('script[data-skandi-part="automation-control"]').textContent);w.document.dispatchEvent(new w.Event('DOMContentLoaded'));
  assert.equal(w.document.querySelectorAll('iframe').length,0);
  const refresh=messages.find(m=>m.type==='AUTOMATION_CONSOLE_REFRESH');assert.ok(refresh);
  respond(refresh,'AUTOMATION_CONSOLE_BOOTSTRAP',{live:{automations:[{id,name:'Test workflow',status:'ACTIVE'}]},workspace:{templates:[],triggers:[],actions:[]},platform:{workflows:[]}});await tick();
  const workflow=w.document.getElementById('emailAutomation');workflow.value=id;workflow.dispatchEvent(new w.Event('change'));
  const graph=messages.find(m=>m.type==='AUTOMATION_CONSOLE_GRAPH');assert.ok(graph);
  respond(graph,'AUTOMATION_CONSOLE_RESULT',{data:{graph:{nodes:[{id:'mail',type:'APP_DEFINED',label:'triggered-emails'}]}}});await tick();
  w.document.getElementById('emailAction').value='mail';w.document.getElementById('previewEmail').click();
  const request=messages.find(m=>m.type==='AUTOMATION_CONSOLE_PREVIEW');assert.ok(request);
  const message='<!doctype html><html><body>Preview</body></html>';
  respond(request,'AUTOMATION_CONSOLE_RESULT',{data:{ok:true,html:message}});await tick();
  const preview=w.document.getElementById('emailPreview');
  assert.equal(preview.tagName,'IFRAME');assert.equal(preview.getAttribute('sandbox'),'');
  assert.equal(preview.getAttribute('srcdoc'),message);assert.equal(preview.hasAttribute('src'),false);
 }finally{w.close()}
});

test('automation snapshot paginates and separates standalone drafts from live counts',async()=>{
 const source=(await read('src/backend/SKANDI_CORE/automationControl.js')).replace(/import[\s\S]*?from\s+["'][^"']+["'];\s*/g,'').replace(/^export /gm,'');
 let calls=0;const rows=Array.from({length:101},(_,i)=>({_id:'entry-'+i,name:'Workflow '+i,origin:'USER',configuration:{status:'ACTIVE',trigger:{triggerKey:'event'},actions:{}}}));
 const archiveBuilder={eq(field,value){assert.equal(field,'archived');assert.equal(value,true);return this},limit(){return this},async find(){return{items:[{_id:'old',name:'Old',archived:true,configuration:{status:'INACTIVE'}}],hasNext(){return false}}}};
 const context={automationsV2:{queryAutomations:()=>archiveBuilder,queryAutomationsWithDrafts:async ({query})=>{calls++;return query.cursorPaging.cursor?{automations:[...rows.slice(100),{_id:'draft',name:'Draft',draftInfo:{},configuration:{}}],pagingMetadata:{hasNext:false}}:{automations:rows.slice(0,100),pagingMetadata:{hasNext:true,cursors:{next:'page-two'}}}}},auth:{elevate:x=>x},requireStaffPortalSessionCore:async()=>({accessRole:'OWNER'}),
 lower:v=>String(v||'').toLowerCase(),upper:v=>String(v||'').toUpperCase(),text:(v,n)=>String(v||'').slice(0,n),stringArray:v=>Array.isArray(v)?v:[],SkandiError:class extends Error{},
 generateAutomationEmailActionMapping:()=>{},getAutomationEmailPlatformSnapshot:()=>{},inspectAutomationEmailAction:()=>{},previewAutomationEmailAction:()=>{},syncAutomationEmailAction:()=>{},console};
 vm.createContext(context);vm.runInContext(source+'\nthis.snapshot=getAutomationAdminSnapshotCore;',context);const result=await context.snapshot();
 assert.equal(calls,2);assert.equal(result.automations.length,103);assert.equal(result.counts.active,101);assert.equal(result.counts.drafts,1);assert.equal(result.counts.archived,1);assert.equal(result.archiveError,'');
});

test('only the audited empty sandbox preview passes the compiler frame policy',async()=>{
 const {normalizeHTML}=await import('../scripts/lib/compile.mjs');const path=await import('node:path');const {fileURLToPath}=await import('node:url');
 const dir=fileURLToPath(root),file=path.join(dir,'riaintra-embeds/automation-control/skandi-automation-control.html');
 const opts={root:dir,file,mount:'skandi-app-root'};
 const allowed='<html><body><iframe id="emailPreview" class="preview" title="Message preview" sandbox hidden></iframe></body></html>';
 await normalizeHTML(allowed,'','',opts);
 await assert.rejects(normalizeHTML(allowed.replace('sandbox hidden','sandbox="allow-scripts" hidden'),'','',opts),/nested iframe/);
 await assert.rejects(normalizeHTML(allowed.replace('sandbox hidden','sandbox src="https://example.com" hidden'),'','',opts),/nested iframe/);
});


test('archiving preserves the full revision and requires an inactive workflow',async()=>{
 const {api,calls}=await workspaceHarness();
 const result=await api.setAutomationArchivedCore({automationId:id,revision:'4',archived:true,confirm:true});
 assert.equal(result.archived,true);assert.equal(calls[1][2].archived,true);assert.deepEqual(Array.from(calls[0][2].fields),['OVERRIDE_SCHEMA']);
 const active={_id:id,revision:'4',origin:'USER',configuration:{status:'ACTIVE',trigger:{appId:id},actions:{},rootActionIds:[]}};
 const other=await workspaceHarness({record:active});await assert.rejects(other.api.setAutomationArchivedCore({automationId:id,revision:'4',archived:true,confirm:true}),/Pause/);assert.equal(other.calls.length,0);
});

test('visual workflow editor displays branches and preserves unrelated protected values',async()=>{
 const html=await read('riaintra-embeds/automation-control/skandi-automation-control.html'),js=await read('riaintra-embeds/automation-control/skandi-automation-control.js');
 const dom=new JSDOM(html,{runScripts:'outside-only',url:'https://example.test/'}),w=dom.window,messages=[];
 const tick=()=>new Promise(resolve=>setImmediate(resolve));
 const reply=(req,type,payload)=>w.dispatchEvent(new w.MessageEvent('message',{source:w,data:{source:'SKANDI_WIX_PARENT',type,requestId:req.requestId,payload}}));
 try{
  w.postMessage=m=>messages.push(m);w.prompt=()=> 'Test';w.confirm=()=>true;
  Object.defineProperty(w.crypto,'randomUUID',{value:()=> 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'});
  w.eval(js);w.document.dispatchEvent(new w.Event('DOMContentLoaded'));
  let req=messages.find(m=>m.type==='AUTOMATION_CONSOLE_REFRESH');reply(req,'AUTOMATION_CONSOLE_BOOTSTRAP',{live:{automations:[]},workspace:{triggers:[],actions:[],templates:[]},platform:{workflows:[]}});await tick();
  w.document.querySelector('#newDraft').click();await tick();req=messages.find(m=>m.type==='AUTOMATION_CONSOLE_CREATE_BLANK_DRAFT');assert.ok(req);
  const definition={name:'Test',configuration:{status:'INACTIVE',trigger:{triggerKey:'created',filters:[]},rootActionIds:['a'],actions:{a:{id:'a',type:'CONDITION',namespace:'CONDITION-1',conditionInfo:{orExpressionGroups:[{operator:'OR',booleanExpressions:['{{true}}']}],truePostActionIds:['b'],falsePostActionIds:[]}},b:{id:'b',type:'APP_DEFINED',namespace:'action-2',appDefinedInfo:{actionKey:'send',appId:'provider',inputMapping:{apiKey:'[protected]'},postActionIds:[]}}}}};
  reply(req,'AUTOMATION_CONSOLE_RESULT',{data:{ok:true,draft:{id:draftId,revision:'1',canEditGraph:true,definition}}});await tick();
  assert.match(w.document.querySelector('#flowGraph').textContent,/If true/);assert.match(w.document.querySelector('#flowGraph').textContent,/Otherwise/);
  w.document.querySelector('[data-flow-step="a"]').click();assert.equal(w.document.querySelector('#conditionExpressions').value,'{{true}}');
  const input=w.document.querySelector('#conditionExpressions');input.value='{{false}}';input.dispatchEvent(new w.Event('input',{bubbles:true}));
  const slot=w.document.querySelector('[data-flow-slot="a"][data-flow-key="falsePostActionIds"]');assert.ok(slot);slot.click();w.document.querySelector('#addStep').click();await tick();
  const actual=JSON.parse(w.document.querySelector('#draftDefinition').value);assert.equal(actual.configuration.actions.a.conditionInfo.orExpressionGroups[0].booleanExpressions[0],'{{false}}');assert.equal(actual.configuration.actions.b.appDefinedInfo.inputMapping.apiKey,'[protected]');assert.deepEqual(actual.configuration.actions.a.conditionInfo.falsePostActionIds,['cccccccc-cccc-4ccc-8ccc-cccccccccccc']);assert.equal(actual.configuration.actions['cccccccc-cccc-4ccc-8ccc-cccccccccccc'].id,'cccccccc-cccc-4ccc-8ccc-cccccccccccc');
 }finally{dom.window.close()}
});

test('draft saves retain trigger and action schemas omitted by the builder',async()=>{
 const record={_id:draftId,revision:'4',origin:'USER',draftInfo:{originalAutomationId:id},
   configuration:{status:'INACTIVE',trigger:{appId:id,triggerKey:'wix_automations-custom_trigger',automationConfigMapping:{hookId:id}},
     rootActionIds:['a'],actions:{a:{type:'APP_DEFINED',appDefinedInfo:{appId:id,actionKey:'triggered-emails'}}}}};
 const full=structuredClone(record);
 const schema={type:'object',properties:{message:{type:'string'}}};
 full.configuration.trigger.overrideSchema=schema;
 full.configuration.actions.a.appDefinedInfo.overrideOutputSchema=schema;
 const {api,calls}=await workspaceHarness({record,revisionRecord:full});
 const definition={name:'Mail',configuration:api.redactDefinition(record.configuration)};
 assert.equal(definition.configuration.trigger.automationConfigMapping.hookId,'[protected]');
 await api.saveAutomationDraftCore({draftId,originalId:id,revision:'4',definition});
 const updated=calls.find(c=>c[0]==='update')[2].configuration;
 assert.equal(updated.trigger.automationConfigMapping.hookId,id);
 assert.equal(updated.trigger.overrideSchema.properties.message.type,'string');
 assert.equal(updated.actions.a.appDefinedInfo.overrideOutputSchema.properties.message.type,'string');
 assert.deepEqual(Array.from(calls[0][2].fields),['OVERRIDE_SCHEMA']);
 const stale=await workspaceHarness({record,revisionRecord:{...full,revision:'5'}});
 await assert.rejects(stale.api.completeDraftRevision(record),/could not be confirmed/);
 assert.throws(()=>api.preserveSchemas(full.configuration,{trigger:{...full.configuration.trigger,overrideSchema:{}}}),/schema changes/);
});

test('a partial live schema cannot be published even if warnings are accepted',async()=>{
 const trigger={appId:id,triggerKey:'wix_automations-custom_trigger',overrideSchema:{properties:{a:{type:'string'},b:{type:'string'}}}};
 const original={_id:id,revision:'7',configuration:{trigger}};
 const {api}=await workspaceHarness({record:original});
 const draft=structuredClone(original);
 await api.checkPublishedSchema(original,draft);
 delete draft.configuration.trigger.overrideSchema.properties.b;
 await assert.rejects(api.checkPublishedSchema(original,draft),/field is missing/);
 delete draft.configuration.trigger.overrideSchema;
 const standalone=await workspaceHarness({record:{...draft,_id:draftId,draftInfo:{}}});
 await assert.rejects(standalone.api.publishAutomationDraftCore({confirm:true,revision:'7',draftId,acceptWarnings:true}),/trigger fields are missing/);
});
