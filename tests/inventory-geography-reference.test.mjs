import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { inventoryCategoryCapabilities, geographicFactSource, applyGeographicFactInheritance, INVENTORY_ISO_COUNTRY_CODES } from '../src/public/inventoryRecordCapabilities.js';
const {parse}=createRequire(new URL('../scripts/package.json',import.meta.url))('acorn');
const read=path=>fs.readFile(new URL('../'+path,import.meta.url),'utf8');
const ui=await read('altea-embeds/inventory-control/skandi-inventory-control.js');
const tree=parse(ui,{ecmaVersion:'latest',sourceType:'module'});
function declaration(name){
 const node=tree.body.find(n=>n.type==='FunctionDeclaration'&&n.id.name===name);
 assert.ok(node,name);return ui.slice(node.start,node.end);
}
const country={id:'us',entityType:'COUNTRY',name:'United States',active:true,details:{currency:'USD',timezone:'America/New_York'}};
const state={id:'fl',entityType:'STATE',name:'Florida',parentEntityId:'us',active:true,details:{currency:'USD',geographyInheritance:['currency'],timezone:'America/New_York'}};
const city={id:'orl',entityType:'CITY',name:'Orlando',parentEntityId:'fl',active:true,details:{currency:'OLD',geographyInheritance:['currency']}};
const area={id:'resort',entityType:'AREA',name:'Resort',parentEntityId:'orl',active:true};
const other={id:'ca',entityType:'COUNTRY',name:'Canada',active:true,details:{currency:'CAD'}};
const archived={id:'arch',entityType:'CITY',name:'Archived',parentEntityId:'us',active:false,status:'ARCHIVED'};
const records=[country,state,city,area,other,archived];
test('country codes and existing airline alliances are canonical reference identities',()=>{
 assert.equal(INVENTORY_ISO_COUNTRY_CODES.length,249);
 assert.equal(new Set(INVENTORY_ISO_COUNTRY_CODES).size,249);
 for(const code of ['US','SE','NO','DK','FI','GB','TH'])assert.ok(INVENTORY_ISO_COUNTRY_CODES.includes(code));
 assert.equal(inventoryCategoryCapabilities('AIRLINE_ALLIANCE').purpose,'REFERENCE');
 assert.equal(inventoryCategoryCapabilities('AIRLINE_ALLIANCE').content,false);
});
test('geographic inheritance resolves a real ancestor instead of a copied inherited value',()=>{
 assert.equal(geographicFactSource([state,country],'currency').sourceId,'us');
 assert.equal(applyGeographicFactInheritance(city,[state,country]).details.currency,'USD');
 const changed={...country,details:{...country.details,currency:'CAD'}};
 assert.equal(applyGeographicFactInheritance(city,[state,changed]).details.currency,'CAD');
 assert.equal(applyGeographicFactInheritance({...city,details:{currency:'EUR'}},[state,country]).details.currency,'EUR');
 assert.equal(applyGeographicFactInheritance(city,[{...state,active:false},country]).details.currency,'');
 assert.equal(applyGeographicFactInheritance(city,[state,country]).details.timezone,undefined);
});
test('geographic parent choices show full hierarchy, filter by country and avoid inactive choices or cycles',()=>{
 const ctx=vm.createContext({prettyKey:String});
 vm.runInContext(['geographyAncestors','geographicParentChoices'].map(declaration).join('\n')+'\nthis.choices=geographicParentChoices;',ctx);
 const opts=ctx.choices(city,records,['COUNTRY','STATE','CITY','AREA'],'us');
 assert.ok(opts.some(o=>o.value==='fl'&&o.label.includes('United States › Florida')));
 assert.ok(!opts.some(o=>['ca','arch','orl','resort'].includes(o.value)));
 const legacy=ctx.choices({...city,parentEntityId:'arch'},records,['COUNTRY','STATE'],'ca');
 assert.ok(legacy.some(o=>o.value==='arch'));
});
test('airline alliance selector uses active reference records and preserves legacy membership on open',()=>{
 const ctx=vm.createContext({});
 vm.runInContext(declaration('airlineAllianceOptions')+'\nthis.options=airlineAllianceOptions;',ctx);
 const alliances=[{id:'star',name:'Star Alliance',entityType:'AIRLINE_ALLIANCE',status:'PUBLISHED',active:true},{id:'draft',name:'Draft alliance',entityType:'AIRLINE_ALLIANCE',status:'DRAFT',active:false}];
 const opts=ctx.options(alliances,[],'oneworld');
 assert.ok(opts.some(o=>o.value==='__legacy'&&o.label.includes('oneworld')));
 assert.ok(opts.some(o=>o.value==='star'));
 assert.ok(!opts.some(o=>o.value==='draft'));
 assert.ok(ctx.options(alliances,[{relationType:'AIRLINE_ALLIANCE',targetEntityId:'draft',active:true}],'').some(o=>o.value==='draft'));
});
test('browser inheritance projection and server policy agree',()=>{
 const ctx=vm.createContext({});
 vm.runInContext(declaration('geographicFactSource')+'\nthis.source=geographicFactSource;',ctx);
 for(const key of ['currency','timezone'])assert.deepEqual(JSON.parse(JSON.stringify(ctx.source([state,country],key))),geographicFactSource([state,country],key));
});
