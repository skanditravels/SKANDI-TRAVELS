import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { SITE_MAP, APP_ROUTES } from '../src/public/siteMap.js';
import { EMAIL_WORKFLOWS, EMAIL_PLATFORM } from '../src/backend/SKANDI_CORE/automationEmailConfig.js';
import { compileAutomationEmailContent } from '../src/backend/SKANDI_CORE/automationEmailTemplates.js';
import { prepare } from '../installer/prepare-email-action.mjs';

import * as validation from '../src/backend/SKANDI_CORE/platformValidation.js';
import { TtlCache } from '../src/backend/SKANDI_CORE/platformCache.js';
const authSource=readFileSync(new URL('../src/backend/SKANDI_CORE/staffAuth.js',import.meta.url),'utf8')
  .replace(/^import\b[\s\S]*?;/gm,'').replace(/^export /gm,'');
const script=readFileSync(new URL('../src/backend/SKANDI_CORE/automationEmailEvents.js',import.meta.url),'utf8')
  .replace(/^import .*;\s*$/gm,'').replace(/^export /gm,'');
const uuid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const hash=v=>createHash('sha256').update(v).digest('hex');
const email='sample@example.invalid',caseId='case_'+'b'.repeat(32),messageId='msg_'+'c'.repeat(32);
const applicationId='CAND-1797119220000-BBBB0000',positionId='role';
const creation={caseId,messageId,kind:'created',status:'open'};
const changedAt='2026-12-12T10:00:00Z';
function setup(key='SUPPORT_CASE_CREATED',locale='en-US',market='SE') {
  const data=prepare(key,key==='HIRING_APPLICATION'?'EMPLOYEE':'CUSTOMER',locale);
  const {action,overrideSchema}=data;
  const content=action.content;
  assert.equal(data.deliveryDefaults.ready,false);
  const profile={...data.deliveryDefaults,ready:true,market,singleMarketApproved:true,...data.marketOptions[market],
    automationId:uuid(1),actionId:uuid(2),revision:'6',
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
    customer_profiles:{wix_member_id:uuid(6),preferred_language_id:uuid(12)},
    languages:{id:uuid(12),active:true,language_code:locale.slice(0,2)},
    agent_users:{id:uuid(7),wix_member_id:uuid(11),contact_id:uuid(13),company_code:'SK01',
      corporate_email_address:'synthetic'+EMAIL_PLATFORM.employeeEmailDomain,active:true,
      authorized:true,portal_access:true,employment_status:'ACTIVE',access_role:'TEST_MANAGER'},
    org_employee_assignments:[],
    org_access_roles:{access_role_code:'TEST_MANAGER',active:true,preset_id:'TEST'},
    org_permission_presets:{preset_id:'TEST',active:true,can_manage:true},
    skandi_points_ledger:{transaction_id:'TRAVEL-1',member_id:'1',wix_member_id:uuid(6),booking_id:'b',type:'TRAVEL_EARN',amount:70,status:'POSTED'}
  };
  const claims=new Map(),dispatch=[],logs=[];
  const state={enabled:true,timeout:false};
  const context={URL,createHash,EMAIL_PLATFORM,compileAutomationEmailContent,SITE_MAP,APP_ROUTES,
    auth:{elevate:f=>f},console:{warn:(...args)=>logs.push(args)},
    secrets:{getSecretValue:async k=>state.enabled && k==='SKANDI_EMAIL_'+key?{value:JSON.stringify(state.config??profile)}:null},
    automationsV2:{getAutomation:async()=>live,getAutomationRevision:async()=>({automation:live})},
    automationEmailAction:{getAutomationEmailAction:async()=>({automationEmailAction:settings}),getEmailContent:async()=>({content})},
    members:{getMember:async id=>{
      const staff=[].concat(tables.agent_users).find(row=>row.wix_member_id===id);
      if (state.onMember) state.onMember(id);
      return {_id:id,loginEmail:staff?.corporate_email_address||email,status:'APPROVED',contactId:staff?.contact_id||uuid(8)};
    }},
    customTrigger:{runTrigger:async e=>{dispatch.push(e);if(state.timeout)throw Error('uncertain')}},
    restRequest:async ({table,method,query,body,prefer})=>{
      if(method==='GET'){
        let rows=[].concat(tables[table]||[]);
        for(const [field,value] of Object.entries(query)){
          if(String(value).startsWith('eq.'))rows=rows.filter(r=>String(r[field])===value.slice(3));
          if(String(value).startsWith('gt.'))rows=rows.filter(r=>r[field]>value.slice(3));
        }
        return rows.slice(0,query.limit);
      }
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
  const staff={...validation,SITE_MAP,APP_ROUTES,TtlCache,SkandiError:Error,restRequest:context.restRequest};
  vm.runInNewContext(authSource+'\nthis.checkAccess=isCurrentManagerForEmail;',staff);
  context.isCurrentManagerForEmail=staff.checkAccess;
  vm.runInNewContext(script+'\nthis.api={checkRecruitingEmail,notifySupportEvent,notifyApplicationRecorded,notifyApplicantChallenge,notifyTravelPoints}',context);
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

test('candidate receipts and private manager notices are independent and omit application files',async()=>{
  for(const key of ['RECRUITING_APPLICATION_RECEIVED','HIRING_APPLICATION']){
    const s=setup(key);
    assert.ok((await s.api.notifyApplicationRecorded({applicationId,positionId,email})).includes('TRIGGER_ACCEPTED'));
    assert.equal(s.dispatch.length,1);
    const p=s.dispatch[0].payload;
    assert.doesNotMatch(JSON.stringify(p),/private\.pdf/);
    if(key==='HIRING_APPLICATION'){
      assert.equal(p.contactId,uuid(13));assert.ok(!p.recipientEmail);
      assert.doesNotMatch(JSON.stringify(p),/CAND-|@|reference/i);
      assert.doesNotMatch(s.content.composer.composerDataJson,/reference|assigned application in SuccessFactors\./i);
    }
    else {assert.equal(p.recipientEmail,email);assert.equal(p.actionUrl,EMAIL_PLATFORM.siteUrl+'/about/careers')}
  }
  for(const change of [s=>s.tables.org_permission_presets.can_manage=false,s=>s.tables.org_permission_presets.active=false,
    s=>s.tables.org_access_roles.active=false,s=>s.tables.agent_users.authorized=false,
    s=>s.tables.agent_users.employment_status='TERMINATED',s=>s.tables.agent_users.portal_access=false,
    s=>s.profile.recipientMode='OWNER',s=>s.profile.companyCode='UNRELATED',s=>s.tables.agent_users.company_code='OTHER',
    s=>s.tables.agent_users.member_id=uuid(25),s=>s.tables.agent_users.corporate_email_address=email,
    s=>s.tables.org_employee_assignments=[{active:true,agent_user_id:uuid(7),company_code:'OTHER'}]]){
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

test('Swedish language and approved US or Swedish footer are independent, even for a shared route',async()=>{
  for(const market of ['US','SE']){
    const s=setup('SUPPORT_CASE_UPDATED','sv-SE',market);
    s.tables.customer_support_cases.status='pending';
    s.state.config={ready:true,market,singleMarketApproved:true,locales:{
      'sv-SE':s.profile,'en-US':setup('SUPPORT_CASE_UPDATED','en-US',market).profile
    }};
    const result=await s.api.notifySupportEvent({kind:'status',previous:'open',status:'pending',changedAt,caseId});
    assert.equal(result,'TRIGGER_ACCEPTED');
    const {legalName,postalAddress,greeting,caseStatus}=s.dispatch[0].payload;
    assert.equal(legalName,market==='US'?'SKANDI GROUP Inc.':'SKANDI GROUP Aktiebolag');
    assert.equal(postalAddress,market==='US'?'450 Lexington Avenue, New York, NY 10017, United States':'Biblioteksgatan 11, 111 46 Stockholm, Sweden');
    assert.equal(greeting,'Hej');
    assert.equal(caseStatus,'Väntar');
    assert.equal(s.dispatch.length,1);
  }
});

test('wrong market, stale sender, unknown preference and missing language never select an alternate action',async()=>{
  for(const change of [
    s=>s.profile.postalAddress=EMAIL_PLATFORM.emailFooters.US.postalAddress,
    s=>s.profile.legalName=EMAIL_PLATFORM.emailFooters.US.legalName,
    s=>s.profile.market='FI',s=>s.profile.singleMarketApproved=false,
    s=>s.profile.senderEmail='other@example.invalid',s=>s.settings.senderDetailsId=s.profile.senderDetailsId=uuid(30),
    s=>s.tables.languages.language_code='sv',s=>s.tables.languages.language_code='de',s=>s.tables.languages.active=false,
    s=>s.tables.customer_profiles=[s.tables.customer_profiles,s.tables.customer_profiles],
    s=>s.state.config={ready:true,market:'US',singleMarketApproved:true,locales:{'en-US':s.profile}}
  ]){
    const s=setup();change(s);
    assert.ok(['BLOCKED','NOT_CONFIGURED'].includes(await s.api.notifySupportEvent(creation)));
    assert.equal(s.dispatch.length+s.claims.size,0);
  }
  const noPreference=setup();noPreference.tables.customer_profiles.preferred_language_id=null;
  assert.equal(await noPreference.api.notifySupportEvent(creation),'TRIGGER_ACCEPTED');
});

test('two managers receive one separate, generic notification each even on concurrent replay',async()=>{
  const s=setup('HIRING_APPLICATION');
  const a=s.tables.agent_users;
  s.tables.agent_users=[a,{...a,id:uuid(16)}, {...a,id:uuid(17),wix_member_id:uuid(18),contact_id:uuid(19)},
    {...a,id:uuid(20),company_code:'OTHER',contact_id:uuid(21)}, {...a,id:uuid(22),authorized:false}];
  const event={applicationId,email,positionId,language:'SV'};
  await Promise.all([s.api.notifyApplicationRecorded(event),s.api.notifyApplicationRecorded(event)]);
  assert.deepEqual(s.dispatch.map(e=>e.payload.contactId).sort(),[uuid(13),uuid(19)]);
  assert.equal(s.claims.size,2);
  assert.doesNotMatch(JSON.stringify([s.dispatch,Array.from(s.claims.values()),s.logs]),/CAND-|synthetic@|private\.pdf|example\.invalid/);
  assert.ok(s.dispatch.every(e=>e.payload.actionUrl===EMAIL_PLATFORM.siteUrl+SITE_MAP.successFactors));
  assert.equal((await s.api.notifyApplicationRecorded(event))[1],'ALREADY_CLAIMED');
});

test('revocation between manager selection and dispatch overrides a cached permission',async()=>{
  const s=setup('HIRING_APPLICATION');
  s.state.onMember=()=>{s.tables.org_permission_presets={preset_id:'TEST',active:true,can_manage:false}};
  await s.api.notifyApplicationRecorded({applicationId,email,positionId});
  assert.equal(s.dispatch.length,0);
});

test('Swedish Careers and Club routes select exactly one localized action',async()=>{
  const receipt=setup('RECRUITING_APPLICATION_RECEIVED','sv-SE');
  assert.equal((await receipt.api.notifyApplicationRecorded({applicationId,email,positionId,language:'SE'}))[0],'TRIGGER_ACCEPTED');
  assert.equal(receipt.dispatch.length,1);
  const club=setup('CLUB_POINTS_UPDATE','sv-SE');
  const event={transactionId:'TRAVEL-1',memberId:'1',wixMemberId:uuid(6),accountId:uuid(10),bookingId:'b'};
  assert.equal(await club.api.notifyTravelPoints(event,async()=>({_id:uuid(10),points:{balance:450}})),'TRIGGER_ACCEPTED');
  assert.equal(club.dispatch[0].payload.greeting,'Hej');
  const challenge=setup('RECRUITING_ACCESS','sv-SE');
  const code='045678',codeHash=hash('salt:'+code);
  challenge.tables.career_applicant_access_codes={active:true,status:'PENDING',entity_id:codeHash,member_id:email,
    payload:{salt:'salt',applicantIds:[applicationId],attempts:0,maxAttempts:5,expiresAt:new Date(Date.now()+60000).toISOString()}};
  assert.equal(await challenge.api.notifyApplicantChallenge({applicantId:applicationId,email,code,codeHash,language:'SV'}),'TRIGGER_ACCEPTED');
  assert.equal(challenge.dispatch.length,1);
  assert.ok(!JSON.stringify([challenge.logs,Array.from(challenge.claims.values())]).includes(code));
});


test('first-time verified mailbox registration uses the localized private challenge without an application',async()=>{
  const code='073924',codeHash=hash('salt:'+code);
  for(const registration of [true,false]){
    const s=setup('RECRUITING_ACCESS','sv-SE');
    s.tables.career_applicant_accounts=[];
    s.tables.career_applicant_access_codes={active:true,status:'PENDING',entity_id:codeHash,member_id:email,payload:{salt:'salt',applicantIds:[],registration,attempts:0,maxAttempts:5,expiresAt:new Date(Date.now()+60000).toISOString()}};
    const result=await s.api.notifyApplicantChallenge({applicantId:'',email,code,codeHash,language:'SV',registration:true});
    assert.equal(result,registration?'TRIGGER_ACCEPTED':'BLOCKED');
    assert.equal(s.dispatch.length,registration?1:0);
    assert.ok(!JSON.stringify([s.logs,Array.from(s.claims.values())]).includes(code));
  }
});

test("readiness verifies published recruiting routes without claiming an event or resolving a recipient",async()=>{
  for(const [key,locale] of [["RECRUITING_ACCESS","en-US"],["RECRUITING_ACCESS","sv-SE"],
    ["RECRUITING_APPLICATION_RECEIVED","sv-SE"],["HIRING_APPLICATION","en-US"]]){
    const s=setup(key,locale);
    let reads=0;
    s.state.onMember=()=>reads++;
    assert.equal(await s.api.checkRecruitingEmail(key,locale),"VERIFIED");
    if(key!=="HIRING_APPLICATION")assert.equal(await s.api.checkRecruitingEmail(key,"da"),"NOT_CONFIGURED");
    s.live.revision="changed";
    assert.equal(await s.api.checkRecruitingEmail(key,locale),"CHECK");
    s.state.enabled=false;
    assert.equal(await s.api.checkRecruitingEmail(key,locale),"NOT_CONFIGURED");
    assert.equal(reads,0);assert.equal(s.claims.size,0);assert.equal(s.dispatch.length,0);
  }
});
