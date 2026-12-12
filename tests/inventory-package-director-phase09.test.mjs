import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
const read=path=>fs.readFile(new URL('../'+path,import.meta.url),'utf8');
const [source,ui]=await Promise.all([read('src/backend/SKANDI_CORE/inventory.js'),read('altea-embeds/inventory-control/skandi-inventory-control.js')]);
function extract(name){const i=source.indexOf('function '+name+'('),j=source.indexOf('\n}',i);assert.ok(i>=0&&j>i,name);return source.slice(i,j+2)}
const ctx={object:v=>v&&typeof v==='object'&&!Array.isArray(v)?v:{}};
const {validatePackageAncillaryChanges:validate,validatePackagePlanning:planning}=vm.runInNewContext(['fixedPackageDuration','multipleInventoryRelations','validatePackageAncillaryChanges','validatePackagePlanning'].map(extract).join('\n')+'\n({validatePackageAncillaryChanges,validatePackagePlanning})',ctx);
test('fixed and flexible package definition validation preserves existing legacy data',()=>{
 const record={entityType:'PACKAGE',details:{packageType:'CHARTER',startDate:'2027-02-01',endDate:'2027-02-08'}};
 assert.doesNotThrow(()=>validate(record));
 assert.throws(()=>validate({...record,details:{startDate:'2027-02-30'}}),/valid package dates/);
 assert.throws(()=>validate({...record,details:{startDate:'2027-02-08',endDate:'2027-02-01'}}),/cannot precede/);
 assert.throws(()=>validate({...record,details:{numberOfDays:6,numberOfNights:6}}),/nights plus one/);
 const legacy={entityType:'PACKAGE',details:{packageType:'LEGACY',numberOfDays:4,numberOfNights:4}};
 assert.doesNotThrow(()=>validate(legacy,legacy));
});
test('ancillary eligibility ages, quantity and reference prices are checked',()=>{
 const r={entityType:'ANCILLARY',details:{extraType:'MEAL',minimumAge:2,maximumAge:12,maxQuantity:3},commercial:{supplierCost:5,publicPrice:10}};
 assert.doesNotThrow(()=>validate(r));
 assert.throws(()=>validate({...r,details:{minimumAge:12,maximumAge:2}}),/cannot exceed/);
 assert.throws(()=>validate({...r,details:{maxQuantity:1.5}}),/maximum quantity/);
 assert.throws(()=>validate({...r,commercial:{publicPrice:-1}}),/nonnegative reference/);
});
test('canonical package links have explicit planning roles and bounded service days',()=>{
 const r={entityType:'PACKAGE',details:{startDate:'2027-02-01',endDate:'2027-02-08'}};
 assert.doesNotThrow(()=>planning(r,'HOTEL',{role:'INCLUDED',quantity:1,serviceDay:1}));
 assert.doesNotThrow(()=>planning(r,'GUIDED_TOUR',{role:'OPTIONAL',serviceDay:8}));
 assert.throws(()=>planning(r,'HOTEL',{role:'INCLUDED',serviceDay:9}),/exceeds the package duration/);
 assert.throws(()=>planning(r,'HOTEL',{role:'INCLUDED',quantity:0}),/positive whole/);
 assert.throws(()=>planning(r,'PACKAGE',{role:'INCLUDED'}),/supported package component/);
 assert.throws(()=>planning(r,'HOTEL',{role:'INCLUDED',confirmed:true}),/Unsupported package planning/);
});
test('ancillary applicability is a proposal, not package stock',()=>{
 const r={entityType:'ANCILLARY'};
 assert.doesNotThrow(()=>planning(r,'PACKAGE',{role:'ELIGIBLE'}));
 assert.doesNotThrow(()=>planning(r,'AIRLINE',{role:'EXCLUDED'}));
 assert.throws(()=>planning(r,'HOTEL',{role:'INCLUDED'}),/planning role/);
 assert.throws(()=>planning(r,'HOTEL',{role:'ELIGIBLE',quantity:2}),/cannot define component/);
 assert.throws(()=>planning({entityType:'HOTEL'},'PACKAGE',{role:'ELIGIBLE'}),/supported package component/);
});
test('editor and canonical save path use the existing relation payload',()=>{
 assert.match(ui,/function PackagePlanningFields/);
 assert.match(ui,/function PackageLegacyConflicts/);
 assert.match(ui,/staff proposals only/);
 assert.match(source,/validatePackageAncillaryChanges\(bundle\.record,previous\|\|\{\}\)/);
 assert.match(source,/validatePackagePlanning\(record,kind,row\.payload\.packagePlanning\)/);
 assert.match(source,/payload:object\(row\.payload\)/);
});
