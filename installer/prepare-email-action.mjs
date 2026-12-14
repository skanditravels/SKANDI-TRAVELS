// Offline authoring only. No Wix credentials, provider mutations or real recipients.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { compileAutomationEmailContent } from '../src/backend/SKANDI_CORE/automationEmailTemplates.js';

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
  const properties = Object.fromEntries(['eventId', ...compiled.requiredPlaceholders].map(k => [k,{type:'string'}]));
  if (applicant) {
    properties.recipientEmail = {type:'string',format:'email'};
    action.recipients = { recipientType:'CUSTOM', customOptions:{audiences:[
      {audienceProviderId:'explicitData_triggerMainContact', audienceProviderData:{
        participants:[{type:'EMAIL',value:'{{var("recipientEmail")}}'}]}}
    ]}};
  } else {
    properties.contactId = {type:'string',identityType:'contact'};
    action.recipients = {recipientType:'TRIGGER_CONTACT',triggerContactOptions:{contactIdPath:'contactId'}};
  }
  result.overrideSchema = { type:'object', properties, required:Object.keys(properties) };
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
