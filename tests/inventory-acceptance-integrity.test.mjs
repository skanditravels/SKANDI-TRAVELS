import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import {createRequire} from 'node:module';
import {validateHotelDistributionLinks} from '../src/backend/SKANDI_CORE/hotelRatePlans.js';
const require=createRequire(new URL('../scripts/package.json',import.meta.url));
const {parse}=require('acorn');
async function extract(file,name){
 const code=await fs.readFile(new URL('../src/backend/SKANDI_CORE/'+file,import.meta.url),'utf8');
 const n=parse(code,{ecmaVersion:'latest',sourceType:'module'}).body.map(x=>x.type==='ExportNamedDeclaration'?x.declaration:x).find(x=>x?.type==='FunctionDeclaration'&&x.id.name===name);
 assert.ok(n,name);return code.slice(n.start,n.end);
}
test('IC-08 supplier refresh requires current explicit review before any save',async()=>{
 let writes=0,audits=0;
 const ctx=vm.createContext({requireInventoryAccess:async()=>({}),readInventoryProviderRefresh:async()=>({record:{sourceReference:'supplier'},type:'HOTEL',id:'hotel',merged:{},resource:{}}),providerRefreshReview:()=>({revision:'current'}),saveInventoryBundleCore:async()=>{writes++;return {bundle:{record:{}}}},audit:async()=>{audits++},providerSuggestedFields:()=>({})});
 vm.runInContext(await extract('inventory.js','refreshInventoryProviderResourceCore'),ctx);
 for(const value of [undefined,null,'','stale',123])await assert.rejects(()=>ctx.refreshInventoryProviderResourceCore({expectedReview:value}),/INVENTORY_PROVIDER_REVIEW_CHANGED/);
 assert.equal(writes,0);assert.equal(audits,0);
 await ctx.refreshInventoryProviderResourceCore({expectedReview:'current'});
 assert.equal(writes,1);assert.equal(audits,1);
});
test('IC-06 a removed selected supplier rate never silently changes the room or terms',async()=>{
 let quotes=[];
 const ctx=vm.createContext({arr:v=>Array.isArray(v)?v:[],numberValue:Number,text:(v,max)=>String(v??'').trim().slice(0,max),bookingError:(code,message)=>Object.assign(new Error(message),{code}),fetchDuffelStayRatesCore:async()=>({rates:[{id:'cheap',totalAmount:50},{id:'selected',totalAmount:100}]}),quoteDuffelStayCore:async({rateId})=>{quotes.push(rateId);return {quote:{id:'q'}}}});
 vm.runInContext(await extract('customerBooking.js','quoteStaySearchResult'),ctx);
 await assert.rejects(()=>ctx.quoteStaySearchResult('search','removed'),e=>e.code==='STAY_RATE_REQUIRED');
 assert.deepEqual(quotes,[]);
 await ctx.quoteStaySearchResult('search','selected');await ctx.quoteStaySearchResult('search');
 assert.deepEqual(quotes,['selected','cheap']);
});
const details={rooms:[{id:'room',code:'STD'}],sellingRooms:[{id:'sell',physId:'room'}],channels:[{id:'channel'}],mappings:[{roomId:'sell',channelId:'channel',roomCode:'R1',rateCode:'A'}]};
test('IC-03 duplicate physical, selling, channel and mapping identifiers cannot be introduced',()=>{
 assert.throws(()=>validateHotelDistributionLinks({...details,rooms:[...details.rooms,{id:'other',code:'STD'}]},details),/Physical room identifiers/);
 assert.throws(()=>validateHotelDistributionLinks({...details,sellingRooms:[...details.sellingRooms,{id:'sell',physId:'room'}]},details),/Selling configuration identifiers/);
 assert.throws(()=>validateHotelDistributionLinks({...details,channels:[...details.channels,{id:'channel'}]},details),/Property channel identifiers/);
 assert.throws(()=>validateHotelDistributionLinks({...details,mappings:[...details.mappings,{...details.mappings[0],rateCode:'B'}]},details),/Only one distribution mapping/);
 const legacy={...details,mappings:[...details.mappings,{...details.mappings[0],rateCode:'B'}]};
 assert.doesNotThrow(()=>validateHotelDistributionLinks({...legacy,channels:[...legacy.channels,{id:'other'}]},legacy));
 assert.doesNotThrow(()=>validateHotelDistributionLinks(details,legacy));
});
