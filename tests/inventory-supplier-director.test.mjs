import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { supplierIntegrationProfile, validateSupplierRecordChanges, supplierContractTimeline, supplierReviewIssues, validateInventoryActivation } from '../src/public/inventoryRecordCapabilities.js';
const {parse}=createRequire(new URL('../scripts/package.json',import.meta.url))('acorn');
const ui=await fs.readFile(new URL('../altea-embeds/inventory-control/skandi-inventory-control.js',import.meta.url),'utf8');
const core=await fs.readFile(new URL('../src/backend/SKANDI_CORE/inventory.js',import.meta.url),'utf8');
const tree=parse(ui,{ecmaVersion:'latest',sourceType:'module'});
function decl(name){const node=tree.body.find(n=>n.type==='FunctionDeclaration'&&n.id.name===name);assert.ok(node,name);return ui.slice(node.start,node.end)}
const supplier=(details={},extra={})=>({entityType:'SUPPLIER',code:'SUP',status:'DRAFT',active:false,details,...extra});
const contract={supplierType:'TRANSFER',contractStatus:'ACTIVE',contractStart:'2026-01-01',contractEnd:'2026-12-31',noticePeriodDays:30};
const tiqets=supplier({supplierType:'TICKET',integrationMethod:'API'},{code:'TIQETS',id:'t'});
const tiqetsConfig={environment:'production',access:'ESSENTIAL',distributionMode:'AFFILIATE_REDIRECT',nativeBooking:false};
const row={documentType:'INSURANCE',reference:'DOC-1',required:true,status:'VERIFIED',validFrom:'2026-01-01',validTo:'2026-12-31'};
test('registered provider projection reports code capabilities, not live entitlement or connection',()=>{
 const profile=supplierIntegrationProfile(tiqets,tiqetsConfig);
 assert.equal(profile.nativeBooking,false);
 assert.equal(profile.distributionMode,'AFFILIATE_REDIRECT');
 assert.equal(profile.configuredAccess,'ESSENTIAL');
 assert.equal(profile.entitlementStatus,'NOT_VERIFIED');
 assert.equal(profile.connectionStatus,'NOT_TESTED');
 assert.deepEqual(profile.productCategories,['PARTNER_TICKET']);
 assert.equal(supplierIntegrationProfile(supplier({}, {code:'DUFFEL'})).nativeBooking,null);
 assert.equal(supplierIntegrationProfile(supplier()),null);
 assert.equal(supplierIntegrationProfile({...tiqets,entityType:'PARTNER_TICKET'}),null);
 assert.ok(!Object.keys(profile).some(k=>/key|secret|token|password/i.test(k)));
});
test('ordinary supplier edits cannot rename registered providers or grant native booking',()=>{
 const previous={id:'t',code:'TIQETS',details:tiqets.details};
 assert.doesNotThrow(()=>validateSupplierRecordChanges({...tiqets,details:{...tiqets.details,summary:'Updated'}},previous));
 assert.throws(()=>validateSupplierRecordChanges({...tiqets,code:'RENAMED'},previous),/cannot be renamed/);
 assert.throws(()=>validateSupplierRecordChanges({...tiqets,details:{...tiqets.details,distributionMode:'NATIVE_BOOKING'}},previous),/managed by the integration/);
 assert.throws(()=>validateSupplierRecordChanges({...tiqets,details:{...tiqets.details,pricingOwner:'SKANDI'}},previous),/managed by the integration/);
 assert.doesNotThrow(()=>validateSupplierRecordChanges(supplier({supplierType:'HOTEL',integrationMethod:'DIRECT_CONTRACT'}),{}));
});
test('contract timeline uses calendar days and never writes status',()=>{
 assert.deepEqual(supplierContractTimeline(contract,'2026-12-11'),{effectiveStatus:'EXPIRING',noticeDate:'2026-12-01',daysRemaining:20});
 assert.equal(supplierContractTimeline(contract,'2027-01-01').effectiveStatus,'EXPIRED');
 assert.equal(supplierContractTimeline(contract,'2025-12-31').effectiveStatus,'NOT_STARTED');
 assert.equal(supplierContractTimeline({contractStatus:'PROSPECT'},'2026-12-11').effectiveStatus,'PROSPECT');
 assert.equal(supplierContractTimeline({contractStatus:'ACTIVE'},'2026-12-11').noticeDate,null);
 assert.equal(contract.contractStatus,'ACTIVE');
 assert.throws(()=>validateSupplierRecordChanges(supplier({...contract,contractEnd:'2026-02-30'})),/actual calendar date/);
 assert.throws(()=>validateSupplierRecordChanges(supplier({...contract,noticePeriodDays:1.5})),/whole number/);
});
test('activation accepts documented suppliers without verification and respects contract validity',()=>{
 const active=supplier({...contract,legalName:'Example',supplierCompliance:[row]},{name:'Test',status:'PUBLISHED',active:true});
 const withDoc=changes=>({...active,details:{...active.details,supplierCompliance:[{...row,...changes}]}});
 assert.throws(()=>validateSupplierRecordChanges({...active,details:{...active.details,supplierType:''}}, {}, '2026-12-11'),/supplier type/);
 for(const status of ['PENDING','ON_FILE','VERIFIED',undefined]){
  const record=withDoc({status});
  assert.doesNotThrow(()=>validateSupplierRecordChanges(record,{},'2026-12-11'));
  assert.doesNotThrow(()=>validateInventoryActivation(record,{},'2026-12-11'));
  assert.ok(!supplierReviewIssues(record,'2026-12-11').some(i=>i.fieldPath==='details.supplierCompliance'));
 }
 for(const changes of [{reference:' '},{status:'REJECTED'},{validTo:'2026-09-01'}]){
  assert.throws(()=>validateSupplierRecordChanges(withDoc(changes),{},'2026-12-11'),/compliance/);
 }
 assert.throws(()=>validateInventoryActivation(active,{},'2027-01-01'),/expired/);
 assert.ok(supplierReviewIssues(active,'2027-01-01').some(i=>i.fieldPath==='details.contractStatus'));
 assert.throws(()=>validateSupplierRecordChanges(supplier({supplierCompliance:[{...row,validTo:'2025-01-01'}]})),/expiration cannot precede/);
});
test('editor builds conditional supplier agreement fields and keeps populated legacy fields',()=>{
 const from=ui.indexOf('const SUPPLIER_COMMON_FIELDS='),to=ui.indexOf('function SupplierAgreementSummary',from);
 const code=ui.slice(from,to);
 const SF=(label,path,type='text',options=[],help='')=>({label,path,type,options,help});
 const SR=(label,path,fields,help='')=>({label,path,type:'repeat',fields,help});
 const ctx=vm.createContext({SF,SR,getPath:(r,p)=>p.split('.').reduce((a,k)=>a?.[k],r),DISTRIBUTION_PROVIDER_FIELDS:[SF('Mode','details.distributionMode')],isDistributionProvider:r=>['DUFFEL','TIQETS'].includes(r.code)||r.details.supplierType==='DISTRIBUTION_PROVIDER'});
 vm.runInContext(code+'\nthis.fields=supplierFieldSet;this.timeline=supplierTimeline;',ctx);
 const paths=record=>Array.from(ctx.fields(record,[]),f=>f.path);
 assert.ok(paths(supplier({supplierType:'HOTEL'})).includes('details.releasePeriodDays'));
 assert.ok(!paths(supplier({supplierType:'HOTEL'})).includes('details.driverRequirements'));
 assert.ok(paths(supplier({supplierType:'HOTEL',driverRequirements:'existing'})).includes('details.driverRequirements'));
 assert.ok(paths(supplier({supplierType:'GROUND_TRANSPORT'})).includes('details.driverRequirements'));
 assert.equal(ctx.fields(tiqets,[]).find(f=>f.path==='details.distributionMode').readOnly,true);
 assert.deepEqual(JSON.parse(JSON.stringify(ctx.timeline(contract,'2026-12-11'))),supplierContractTimeline(contract,'2026-12-11'));
 assert.match(core,/validateSupplierRecordChanges\(bundle.record,previous\|\|\{\}\)/);
 assert.match(core,/supplierIntegrationProfile\(record,TIQETS_CONFIG\)/);
 assert.match(core,/supplierContractReview/);
});
