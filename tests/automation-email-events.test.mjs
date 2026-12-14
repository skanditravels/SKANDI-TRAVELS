import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { SITE_MAP, APP_ROUTES } from '../src/public/siteMap.js';
import { EMAIL_WORKFLOWS, EMAIL_PLATFORM } from '../src/backend/SKANDI_CORE/automationEmailConfig.js';
import { compileAutomationEmailContent } from '../src/backend/SKANDI_CORE/automationEmailTemplates.js';
import { prepare } from '../installer/prepare-email-action.mjs';

const script=readFileSync(new URL('../src/backend/SKANDI_CORE/automationEmailEvents.js',import.meta.url),'utf8')
  .replace(/^import .*;\s*$/gm,'').replace(/^export /gm,'');
const uuid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const hash=v=>createHash('sha256').update(v).digest('hex');
const email='sample@example.invalid',caseId='case_'+'b'.repeat(32),messageId='msg_'+'c'.repeat(32);
const applicationId='CAND-1797119220000-BBBB0000',positionId='role';
const creation={caseId,messageId,kind:'created',status:'open'};
const changedAt='2026-12-12T10:00:00Z';
function setup(key='SUPPORT_CASE_CREATED') {
  const data=prepare(key,key==='HIRING_APPLICATION'?'EMPLOYEE':'CUSTOMER','en-US');
  const {action,overrideSchema}=data;
  const content=action.content;
  const profile={ready:true,siteId:EMAIL_PLATFORM.siteId,workflow:key,market:'SE',locale:'en-US',singleMarketApproved:true,
    automationId:uuid(1),actionId:uuid(2),revision:'6',senderDetailsId:uuid(3),legalName:'Example',postalAddress:'Example',
    greeting:'Hello',reviewerId:uuid(7),positionIds:[positionId],
    contentHash:hash(JSON.parse(content.composer.composerDataJson).mjml)};
  if(action.emailType==='BUSINESS_TRANSACTIONAL') profile.topicId=uuid(4);
  const settings={emailType:action.emailType,recipients:action.recipients,senderDetailsId:profile.senderDetailsId,notificationTopicId:profile.topicId};
  const live={_id:profile.automationId,origin:'USER',revision:profile.revision,configuration:{status:'ACTIVE',trigger:{
    triggerKey:'wix_automations-custom_trigger',automationConfigMapping:{hookId:uuid(5)},overrideSchema
  },rootActionIds:[uuid(2)],actions:{[uuid(2)]:{type:'APP_DEFINED',appDefinedInfo:{actionKey:'triggered-emails'}}}}};
  const tables={
    customer_support_cases:{case_id:caseId,member_id:uuid(6),wix_member_id:uuid(6),email,status:'open',source:'support',
      payload:{caseRef:'SKS-2026-1234567-ABC',requesterType:'CUSTOMER'},updated_at:changedAt},
    customer_support_messages:{message_id:messageId,case_id:caseId,sender_type:'customer',channel:'support',
      payload:{private:false,kind:'public'},message:'never copy this'},
    career_applicant_accounts:{applicant_id:applicationId,position_id:positionId,status:'APPLIED',email,resume_url:'private.pdf'},
    agent_users:{id:uuid(7),wix_member_id:uuid(6),contact_id:uuid(8),corporate_email_address:email,active:true,
      authorized:true,portal_access:true,permission_keys:['recruiting.read']},
    skandi_points_ledger:{transaction_id:'TRAVEL-1',member_id:'1',wix_member_id:uuid(6),booking_id:'b',type:'TRAVEL_EARN',amount:70,status:'POSTED'}
  };
  const claims=new Map(),dispatch=[],logs=[];
  const state={enabled:true,timeout:false};
  const context={URL,createHash,EMAIL_PLATFORM,compileAutomationEmailContent,SITE_MAP,APP_ROUTES,
    auth:{elevate:f=>f},console:{warn:(...args)=>logs.push(args)},
    secrets:{getSecretValue:async k=>state.enabled && k==='SKANDI_EMAIL_'+key?{value:JSON.stringify(profile)}:null},
    automationsV2:{getAutomation:async()=>live,getAutomationRevision:async()=>({automation:live})},
    automationEmailAction:{getAutomationEmailAction:async()=>({automationEmailAction:settings}),getEmailContent:async()=>({content})},
    members:{getMember:async id=>({_id:id,loginEmail:email,status:'APPROVED',contactId:uuid(8)})},
    customTrigger:{runTrigger:async e=>{dispatch.push(e);if(state.timeout)throw Error('uncertain')}},
    restRequest:async ({table,method,query,body,prefer})=>{
      if(method==='GET')return [tables[table]];
      if(method==='POST'){
        assert.equal(prefer,'resolution=ignore-duplicates,return=representation');
        const k=body[query.on_conflict];
        assert.match(k,/^[a-f0-9]{64}$/);
        if(claims.has(k))return [];
        const row={id:uuid(9),...body};claims.set(k,row);return [row];
      }
      const k=(query.notification_id||query.message_key).slice(3);
      const row=claims.get(k);Object.assign(row,body);return [row];
    }};
  vm.runInNewContext(script+'\nthis.api={notifySupportEvent,notifyApplicationRecorded,notifyApplicantChallenge,notifyTravelPoints}',context);
  return {api:context.api,profile,tables,claims,live,settings,state,content,dispatch,logs};
}
test('the complete 140-workflow package compiles with exact placeholders for every audience and locale',()=>{
  let count=0;
  assert.equal(Object.keys(EMAIL_WORKFLOWS).length,140);
  for(const [key,v] of Object.entries(EMAIL_WORKFLOWS)){
    for(const id of Object.keys(v.localized)){
      const [audience,locale]=id.split('/');
      const {requiredFields,action}=prepare(key,audience,locale);
      const mjml=JSON.parse(action.content.composer.composerDataJson).mjml;
      assert.doesNotMatch(mjml,/\{\{|preview\.invalid/);
      assert.deepEqual([...new Set([...mjml.matchAll(/\$\{([^}]+)\}/g)].map(r=>r[1]))].sort(),[...requiredFields].sort());
      assert.ok(action.content.emailSubject && action.content.emailPreheader);
      count++;
    }
  }
  assert.equal(count,532);
  assert.throws(()=>prepare('SUPPORT_CASE_CREATED','CUSTOMER','invalid'));
  assert.throws(()=>prepare('HIRING_APPLICATION','CUSTOMER','en-US'));
  assert.equal(prepare('BOOKING_CREATED','CUSTOMER','sv-SE').overrideSchema,undefined);
});

test('configuration, Wix revisions, audience, topic, sender, schema and content must match before writes',async()=>{
  for(const change of [s=>s.state.enabled=false,s=>s.profile.siteId=uuid(0),s=>s.live.revision='7',
    s=>s.settings.recipients.recipientType='SITE_OWNER',s=>s.settings.notificationTopicId=null,
    s=>s.settings.senderDetailsId=uuid(10),s=>s.content.emailSubject='Edited',s=>s.profile.contentHash='a'.repeat(64),
    s=>delete s.live.configuration.trigger.overrideSchema.properties.eventId,s=>s.live.configuration.actions.other={}]){
    const s=setup();change(s);
    assert.equal(await s.api.notifySupportEvent(creation),s.state.enabled?'BLOCKED':'NOT_CONFIGURED');
    assert.equal(s.claims.size+s.dispatch.length,0);
  }
});

test('verified support event is claimed once, with a canonical case link and no message or email',async()=>{
  const s=setup();
  const statuses=await Promise.all([s.api.notifySupportEvent(creation),s.api.notifySupportEvent(creation)]);
  assert.deepEqual(statuses.sort(),['ALREADY_CLAIMED','TRIGGER_ACCEPTED']);
  assert.equal(s.dispatch.length,1);
  assert.equal(s.dispatch[0].payload.actionUrl,EMAIL_PLATFORM.siteUrl+'/my-profile?section=support&view=cases');
  assert.doesNotMatch(JSON.stringify(s.dispatch),/never copy|@example/);
  for(const change of [s=>s.tables.customer_support_messages.payload.private=true,s=>s.tables.customer_support_cases.email='other@example.invalid',
    s=>s.tables.customer_support_cases.member_id=uuid(0),s=>s.tables.customer_support_cases.payload.requesterType='STAFF',
    s=>s.tables.customer_support_cases.payload.sourceChannel='WHATSAPP']){
    const t=setup();change(t);
    assert.equal(await t.api.notifySupportEvent(creation),'BLOCKED');
    assert.equal(t.dispatch.length,0);
  }
});

test('a public reply with an ambiguous provider result is held against replay',async()=>{
  const s=setup('SUPPORT_AGENT_REPLY');
  s.state.timeout=true;s.tables.customer_support_messages.sender_type='agent';
  const event={...creation,kind:'reply'};
  assert.equal(await s.api.notifySupportEvent(event),'REQUIRES_REVIEW');
  assert.equal(await s.api.notifySupportEvent(event),'ALREADY_CLAIMED');
  assert.equal(s.dispatch.length,1);
  assert.equal([...s.claims.values()][0].payload.deliveryState,'REQUIRES_REVIEW');
});

test('case transitions use the persisted status and suppress a second closure',async()=>{
  for(const [previous,status,key] of [['open','closed','SUPPORT_CASE_CLOSED'],['closed','open','SUPPORT_REOPENED'],['open','pending','SUPPORT_CASE_UPDATED']]){
    const s=setup(key);s.tables.customer_support_cases.status=status;
    assert.equal(await s.api.notifySupportEvent({kind:'status',previous,status,changedAt,caseId}),'TRIGGER_ACCEPTED');
    assert.equal(await s.api.notifySupportEvent({kind:'status',previous:'solved',status:'closed',changedAt,caseId}),'SUPPRESSED');
    assert.equal(await s.api.notifySupportEvent({kind:'status',previous,status,changedAt:'2026-12-11',caseId}),'BLOCKED');
    assert.equal(s.dispatch.length,1);
  }
});

test('candidate and authorized reviewer are independent and do not receive application files',async()=>{
  for(const key of ['RECRUITING_APPLICATION_RECEIVED','HIRING_APPLICATION']){
    const s=setup(key);
    assert.ok((await s.api.notifyApplicationRecorded({applicationId,positionId,email})).includes('TRIGGER_ACCEPTED'));
    assert.equal(s.dispatch.length,1);
    const p=s.dispatch[0].payload;
    assert.doesNotMatch(JSON.stringify(p),/private\.pdf/);
    if(key==='HIRING_APPLICATION'){assert.equal(p.contactId,uuid(8));assert.ok(!p.recipientEmail)}
    else {assert.equal(p.recipientEmail,email);assert.equal(p.actionUrl,EMAIL_PLATFORM.siteUrl+'/about/careers')}
  }
  for(const change of [s=>s.tables.agent_users.permission_keys=[],s=>s.profile.positionIds=[],s=>s.tables.agent_users.authorized=false]){
    const s=setup('HIRING_APPLICATION');change(s);
    await s.api.notifyApplicationRecorded({applicationId,positionId,email});
    assert.equal(s.dispatch.length,0);
  }
});

test('only the current unexpired applicant challenge reaches the private action, never the delivery record',async()=>{
  const code='018259',codeHash=hash('salt:'+code);
  for(const expires of [60000,-60000]){
    const s=setup('RECRUITING_ACCESS');
    s.tables.career_applicant_access_codes={active:true,status:'PENDING',entity_id:codeHash,member_id:email,
      payload:{salt:'salt',applicantIds:[applicationId],attempts:0,maxAttempts:5,expiresAt:new Date(Date.now()+expires).toISOString()}};
    const result=await s.api.notifyApplicantChallenge({applicantId:applicationId,email,code,codeHash});
    assert.equal(result,expires>0?'TRIGGER_ACCEPTED':'BLOCKED');
    assert.equal(s.dispatch[0]?.payload.applicantCode,expires>0?code:undefined);
    assert.ok(!JSON.stringify([[...s.claims.values()],s.logs]).includes(code));
  }
});

test('travel credit requires the posted ledger, its member and the current Wix account',async()=>{
  const event={transactionId:'TRAVEL-1',memberId:'1',wixMemberId:uuid(6),accountId:uuid(10),bookingId:'b'};
  for(const status of ['POSTED','PENDING']){
    const s=setup('CLUB_POINTS_UPDATE');s.tables.skandi_points_ledger.status=status;
    const result=await s.api.notifyTravelPoints(event,async()=>({_id:uuid(10),points:{balance:450}}));
    assert.equal(result,status==='POSTED'?'TRIGGER_ACCEPTED':'BLOCKED');
    if(status==='POSTED'){
      assert.equal(s.dispatch[0].payload.clubPointsChange,'+70');
      assert.equal(s.dispatch[0].payload.clubPoints,'450');
      assert.equal(s.dispatch[0].payload.actionUrl,EMAIL_PLATFORM.siteUrl+'/my-profile?section=club&view=activity');
    }else assert.equal(s.dispatch.length,0);
  }
});

test('all nine exports declare typed Wix recipient fields and complete builder metadata',()=>{
  let contracts=0;
  for(const [key,d] of Object.entries(EMAIL_WORKFLOWS)){
    for(const audience of d.audiences){
      const {overrideSchema:s,action}=prepare(key,audience,'en-US');
      if(!s)continue;
      contracts++;
      assert.equal(s.$schema,'http://json-schema.org/draft-07/schema');
      assert.deepEqual(s.required,Object.keys(s.properties));
      for(const field of Object.values(s.properties)){
        assert.ok(field.title);
        assert.equal(field.examples.length,1);
        assert.equal(typeof field.examples[0],field.type);
      }
      if(action.recipients.recipientType==='TRIGGER_CONTACT'){
        assert.equal(s.properties.contactId.format,'uuid',key);
        assert.equal(s.properties.contactId.identityType,'contact');
        assert.equal(s.properties.recipientEmail,undefined);
      }else{
        assert.equal(s.properties.recipientEmail.format,'email');
        assert.equal(s.properties.contactId,undefined);
      }
    }
  }
  assert.equal(contracts,9);
});
