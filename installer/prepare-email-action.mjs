// Offline authoring only. No Wix credentials, provider mutations or real recipients.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { EMAIL_PLATFORM } from '../src/backend/SKANDI_CORE/automationEmailConfig.js';
import { compileAutomationEmailContent } from '../src/backend/SKANDI_CORE/automationEmailTemplates.js';

// Only for the Wix builder's override schema. Never use examples as event data.
const examples = Object.freeze({
  eventId: createHash('sha256').update('synthetic-testing-event').digest('hex'),
  contactId:'00000000-0000-4000-8000-000000000001', recipientEmail:'applicant@example.invalid',
  actionUrl:'https://example.invalid/account', privacyUrl:'https://example.invalid/privacy',
  supportUrl:'https://example.invalid/help', legalName:'Example Company', postalAddress:'Example Address',
  greeting:'Hello', clubPoints:'125', clubPointsChange:'+25', applicantCode:'000000',
  caseReference:'SKS-2026-0000000-TST', caseStatus:'pending', time:'Dec 14, 2026, 12:00 UTC',
  applicationRef:'CAND-0000000000000-00000000'
});

export function prepare(workflowKey, audience, packageLocale) {
  assert.ok(workflowKey && audience && packageLocale, 'Provide WORKFLOW AUDIENCE LOCALE');
  const compiled = compileAutomationEmailContent({ workflowKey, audience, packageLocale });
  const action = { emailType: compiled.emailType, content: compiled.content };
  const result = { workflowKey, audience, packageLocale, action, requiredFields: compiled.requiredPlaceholders };
  const applicant = ['RECRUITING_APPLICATION_RECEIVED','RECRUITING_ACCESS'].includes(workflowKey);
  const customer = ['SUPPORT_CASE_CREATED','SUPPORT_AGENT_REPLY','SUPPORT_CASE_CLOSED',
    'SUPPORT_CASE_UPDATED','SUPPORT_REOPENED','CLUB_POINTS_UPDATE'].includes(workflowKey);
  if (!(audience === 'CUSTOMER' && (applicant || customer)) &&
      !(audience === 'EMPLOYEE' && workflowKey === 'HIRING_APPLICATION')) return result;
  // Separate from the Wix action. No release, topic or market is selected.
  if (['en-US','sv-SE'].includes(packageLocale)) {
    result.deliveryDefaults = {
      ready:false, workflow:workflowKey, siteId:EMAIL_PLATFORM.siteId, locale:packageLocale,
      senderEmail:EMAIL_PLATFORM.senderEmail, senderDetailsId:EMAIL_PLATFORM.senderDetailsId,
      greeting: packageLocale === 'sv-SE' ? 'Hej' : 'Hello',
      ...(audience === 'EMPLOYEE' ? { recipientMode:'ACTIVE_MANAGERS', companyCode:EMAIL_PLATFORM.hiringCompanyCode } : {})
    };
    result.marketOptions = EMAIL_PLATFORM.emailFooters;
  }
  const properties = Object.fromEntries(['eventId', ...compiled.requiredPlaceholders].map(k => [k,{type:'string'}]));
  if (applicant) {
    properties.recipientEmail = {type:'string',format:'email'};
    action.recipients = { recipientType:'CUSTOM', customOptions:{audiences:[
      {audienceProviderId:'explicitData_triggerMainContact', audienceProviderData:{
        participants:[{type:'EMAIL',value:'{{var("recipientEmail")}}'}]}}
    ]}};
  } else {
    properties.contactId = {type:'string',format:'uuid',identityType:'contact'};
    action.recipients = {recipientType:'TRIGGER_CONTACT',triggerContactOptions:{contactIdPath:'contactId'}};
  }
  for (const [key, field] of Object.entries(properties)) {
    assert.ok(Object.hasOwn(examples,key), 'Missing schema example for ' + key);
    field.title = key.replace(/([A-Z])/g,' $1').replace(/^./,s=>s.toUpperCase()).replace(/ Url$/,' URL').replace(/ Id$/,' ID');
    const swedish = {greeting:'Hej', caseStatus:'Väntar', time:'14 dec. 2026 12:00 UTC'};
    field.examples = [(packageLocale === 'sv-SE' && swedish[key]) || examples[key]];
  }
  result.overrideSchema = { $schema:'http://json-schema.org/draft-07/schema',
    type:'object', properties, required:Object.keys(properties) };
  return result;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [key,audience,locale,flag,path] = process.argv.slice(2);
  const prepared = prepare(key,audience,locale);
  if (!flag) console.log(JSON.stringify(prepared,null,2));
  else {
    assert.ok(flag === '--readback' && path, 'Expected --readback <Wix email content JSON>');
    const saved = JSON.parse(readFileSync(path,'utf8'));
    const content = saved.content || saved;
    const mjml = JSON.parse(content.composer.composerDataJson).mjml;
    assert.ok(content.editorType === 'MJML' && content.emailSubject === prepared.action.content.emailSubject &&
      content.emailPreheader === prepared.action.content.emailPreheader && typeof mjml === 'string' &&
      !mjml.includes('{{') && !mjml.includes('preview.invalid'), 'Inspect the stored content before binding');
    assert.deepEqual([...new Set([...mjml.matchAll(/\$\{([^}]+)\}/g)].map(m=>m[1]))].sort(),prepared.requiredFields.slice().sort());
    console.log(createHash('sha256').update(mjml).digest('hex'));
  }
}
