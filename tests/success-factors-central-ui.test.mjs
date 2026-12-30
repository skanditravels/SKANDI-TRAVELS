import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {compilePage} from '../scripts/lib/compile.mjs';

const {JSDOM}=createRequire(new URL('../scripts/package.json',import.meta.url))('jsdom');
const manifest=JSON.parse(await readFile(new URL('../dist/manifest.json',import.meta.url),'utf8'));
const page=await compilePage(fileURLToPath(new URL('..',import.meta.url)),manifest.pages.find(p=>p.key==='successFactors'));
const person={skId:'AA0001',job:'Host',name:'Alex Test',base:'ARN'};
const peer={skId:'BB0002',job:'Guide',name:'Test Colleague',base:'CPH',manager:person.skId};
const work={id:'w1',revision:3,kind:'BENEFIT',title:'Annual travel benefit',employee:peer.name,skId:peer.skId,
  state:'PENDING',attention:true,details:{description:'A <test> & review'},actions:['APPROVE','SEND_BACK','COMMENT'],history:[]};
const workspace={ok:true,timeAccess:true,today:'2026-12-30',enabled:true,directory:[person,peer],items:[work],team:[peer.skId],read:true,manage:true};

function setup(t,manager=true){
  const dom=new JSDOM(page,{url:'https://example.test/riaintra/home/success-factors',runScripts:'outside-only',pretendToBeVisual:true});
  const w=dom.window, d=w.document, sent=[], errors=[];
  t.after(()=>{w.close();assert.deepEqual(errors,[]);});
  w.addEventListener('error',e=>errors.push(e.message));
  w.scrollTo=()=>{};
  w.matchMedia=()=>({matches:false,addEventListener(){},removeEventListener(){}});
  w.postMessage=m=>sent.push(m);
  w.eval(d.querySelector('script[data-skandi-part="success-factors"]').textContent);
  const receive=(type,payload)=>w.dispatchEvent(new w.MessageEvent('message',{
    source:w,origin:'https://example.test',data:{source:'SKANDI_WIX_PARENT',type,payload}}));
  const req=op=>sent.findLast(m=>m.type==='EC_REQUEST'&&m.payload.op===op)?.payload;
  const answer=(op,result,error)=>receive('EC_RESULT',{requestId:req(op).requestId,result,error});
  const boot=(id='viewer')=>receive('INTRANET_BOOTSTRAP',{profile:{id,skId:person.skId,firstName:'Alex',allowedApps:['myroster'],
      role:manager?'HR Admin':'Employee',successFactorsAccess:{fullHr:manager,manage:manager,recruiting:manager,employee:manager}},
    currentUserRole:manager?'HR Admin':'Employee',apps:[{id:'docunet-viewer',title:'DocuNet',path:'/riaintra/home/docunet'}],
    tasks:[{id:'gate',title:'Mandatory gate',requiresReview:true,candidateId:'expected'}]});
  const click=sel=>{const node=d.querySelector(sel);assert(node,sel);node.click();};
  const choose=id=>click('[data-action="ec"][data-id="'+id+'"]');
  const fill=(name,value)=>{const field=d.querySelector('#ecForm [name="'+name+'"]');assert(field,name);field.value=value;};
  const submit=()=>click('#ecForm button[type=submit]');
  boot();
  answer('WORKSPACE',manager?workspace:{...workspace,team:[],items:[],manage:false,read:false});
  return {w,d,sent,click,choose,fill,submit,answer,req,receive,boot};
}

test('compiled Employee Central opens actionable work, binds revision and shows failed decisions inline',t=>{
  const {d,choose,fill,submit,answer,req}=setup(t);
  assert.match(d.querySelector('main').textContent,/Needs Attention/);
  choose('work:w1');
  assert.match(d.querySelector('main').textContent,/A <test> & review/);
  assert(!d.querySelector('main test'));
  assert(!d.querySelector('[data-id="decision:DELEGATE"]'));
  choose('decision:SEND_BACK');
  fill('note','Missing date');
  submit();
  assert.equal(req('CHANGE').revision,3);
  assert.equal(req('CHANGE').action,'SEND_BACK');
  assert.equal(req('CHANGE').note,'Missing date');
  assert(d.querySelector('#ecForm button[type=submit]').disabled);
  answer('CHANGE',null,'The record changed.');
  assert.match(d.querySelector('#ecForm [role=alert]').textContent,/record changed/);
  assert.equal(d.querySelector('#ecForm textarea').value,'Missing date');
  assert(!d.querySelector('#ecForm button[type=submit]').disabled);
});

test('search, goal submission and sign-out protect employee data from late responses',t=>{
  const {d,w,choose,click,fill,submit,answer,req,receive,boot}=setup(t,false);
  assert(!d.querySelector('[data-id="SUCCESSION"]'));
  const search=d.querySelector('#globalSearch');
  search.value='add goal';
  search.dispatchEvent(new w.Event('input',{bubbles:true}));
  click('#searchResults [data-id="create:GOAL"]');
  assert.equal(d.querySelector('#ecForm select[name=skId]').options.length,2);
  answer('DOCUMENTS',{ok:true,documents:[{revisionId:'abc',title:'Test policy',revision:'2'}]});
  fill('title','Qualification');fill('description','Complete training');fill('due','2027-01-01');fill('revisionId','abc');
  submit();
  assert.equal(req('CREATE').revisionId,'abc');
  assert.equal(req('CREATE').kind,'GOAL');
  answer('CREATE',{ok:true,id:'new',state:'ACTIVE'});
  assert(!d.querySelector('#ecForm'));
  const old=req('WORKSPACE').requestId;
  boot('next');
  receive('EC_RESULT',{requestId:old,result:workspace});
  choose('profile');
  assert(!d.body.textContent.includes(work.title));
  assert(!d.querySelector('[data-id="SUCCESSION"]'));
});

test('mobile controls, MyRoster, org chart, analytics, admin and onboarding use the intended module',t=>{
  const {w,d,choose,click,fill,submit,answer,req,sent}=setup(t);
  w.matchMedia=()=>({matches:true});
  for(const id of ['team','org','analytics','admin','GOAL','LEARNING','DEVELOPMENT','SUCCESSION','REVIEW','COMPENSATION','OFFBOARDING','BENEFIT','FEEDBACK','documents','time']){
    choose(id);
    assert.equal(w.location.hash,'#/'+id);
    assert(d.querySelector('main h1'));
  }
  answer('TIME',{ok:true,hoursLast30Days:45,requests:[],timeOffBalances:[]});
  choose('leave');fill('startDate','2027-01-03');fill('endDate','2027-01-04');submit();
  assert.equal(req('TIME_OFF').endDate,'2027-01-04');
  answer('TIME_OFF',{ok:true,recordId:'r1'});
  click('[data-route="tasks"]');
  assert(!d.querySelector('[data-action="quick-complete-task"][data-id="gate"]'));
  click('[data-action="open-task"][data-id="gate"]');
  assert(sent.some(m=>m.type==='CAREERS_REFRESH'));
  assert(!sent.some(m=>m.type==='INTRANET_TASK_COMPLETE'));
  assert.match(d.body.textContent,/Candidate unavailable|Recruiting/);
});

test('unavailable storage is never presented as a successful empty queue',t=>{
  const {d,choose,answer}=setup(t);
  choose('refresh');
  answer('WORKSPACE',{...workspace,enabled:false,items:[],issues:['Workflows could not be loaded.']});
  assert.match(d.body.textContent,/could not be loaded/);
  assert(!d.querySelector('main').textContent.includes('no outstanding actions'));
  choose('create:GOAL');
  assert(!d.querySelector('#ecForm'));
});
