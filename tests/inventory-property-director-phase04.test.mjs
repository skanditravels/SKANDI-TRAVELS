import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {hotelAllotmentRoom,validateHotelAllotmentDraft,hotelRatePriceProposal,validateHotelRatePlans,hotelDistributionFindings} from '../src/backend/SKANDI_CORE/hotelRatePlans.js';
const physical={id:'physical-1',code:'STD',name:'Standard',maxGuests:2};
const details={hotelInventoryMode:'CONTRACTED_ALLOTMENT',rooms:[physical],sellingRooms:[{id:'sell-1',physId:physical.id,name:'Standard',active:true}],boardOptions:['RO','BB']};
const property={entity_type:'HOTEL',details,commercial:{hotelAllotmentContractReference:'AGREEMENT-1'}};
const supplier={active:true,status:'PUBLISHED',details:{contractStatus:'ACTIVE',contractStart:'2027-01-01',contractEnd:'2027-12-31'}};
const row={serviceDate:'2027-01-05',capacityTotal:10,stopSale:true,payload:{hotelPhysicalRoomId:physical.id}};
test('physical room pool is canonical and planning always remains stopped',()=>{
 const result=validateHotelAllotmentDraft(property,row,supplier);
 assert.equal(result.variantCode,'STD');assert.equal(result.variantName,'Standard');
 assert.equal(result.inventoryType,'HOTEL');assert.equal(result.priceBasis,'PER_NIGHT');
 assert.equal(result.stopSale,true);assert.equal(result.payload.hotelAllotmentPlanning,true);
 assert.equal(result.capacityTotal,10);assert.equal(result.publicPrice,0);
 assert.equal('contractReference' in result.payload,false);
 assert.equal(validateHotelAllotmentDraft(property,{...row,publicPrice:999,overbookingLimit:7},supplier).overbookingLimit,0);
 assert.throws(()=>validateHotelAllotmentDraft(property,{...row,stopSale:false},supplier),/stop-sale/);
 assert.throws(()=>validateHotelAllotmentDraft(property,{...row,capacityTotal:1.5},supplier),/whole number/);
 assert.throws(()=>validateHotelAllotmentDraft(property,{...row,capacityTotal:''},supplier),/whole number/);
});
test('allotment requires confirmed room, approved contract and applicable night',()=>{
 assert.equal(hotelAllotmentRoom(details,'STD').id,physical.id);
 assert.equal(hotelAllotmentRoom({...details,rooms:[physical,physical]},'STD'),null);
 assert.equal(hotelAllotmentRoom({...details,rooms:[{...physical,maxGuests:null}]},'STD'),null);
 assert.throws(()=>validateHotelAllotmentDraft({...property,details:{...details,hotelInventoryMode:'PROVIDER'}},row,supplier),/contracted allotment/);
 assert.throws(()=>validateHotelAllotmentDraft({...property,commercial:{}},row,supplier),/contract reference/);
 assert.throws(()=>validateHotelAllotmentDraft(property,row,{...supplier,status:'REVIEW'}),/approved contracted supplier/);
 assert.throws(()=>validateHotelAllotmentDraft(property,{...row,serviceDate:'2028-01-01'},supplier),/does not cover/);
 assert.throws(()=>validateHotelAllotmentDraft(property,{...row,serviceDate:'2027-02-30'},supplier),/valid rate plan date/);
 assert.throws(()=>validateHotelAllotmentDraft(property,row,supplier,[{id:'existing',payload:{hotelPhysicalRoomId:physical.id}}]),/already exists/);
 assert.throws(()=>validateHotelAllotmentDraft(property,row,supplier,[{id:'existing',variant_code:'STD'}]),/already exists/);
 assert.doesNotThrow(()=>validateHotelAllotmentDraft(property,{...row,id:'existing'},supplier,[{id:'existing',payload:{hotelPhysicalRoomId:physical.id}}]));
});
const price={code:'PRICE',market:'ALL',passenger:'ALL',basis:'PER_NIGHT',currency:'USD',supplierCost:150,sellingPrice:195,validFrom:'2027-01-01',validTo:'2027-12-31'};
const plan={code:'RATE-1',name:'Standard room',sellingRoomId:'sell-1',channelId:'',rateAuthority:'LOCAL_CONTRACT',board:'RO',flexibility:'REFUNDABLE',active:true,validFrom:'2027-01-01',validTo:'2027-12-31',priceRuleCode:'PRICE'};
const commercial={hotelRatePlans:[plan],ruleDraft:{prices:[price]}};
test('local active rates share one existing applicable price proposal',()=>{
 assert.doesNotThrow(()=>validateHotelRatePlans(details,commercial));
 assert.throws(()=>validateHotelRatePlans(details,{...commercial,ruleDraft:{prices:[{...price,basis:'PER_PERSON'}]}}),/room\/night price proposal/);
 assert.throws(()=>validateHotelRatePlans(details,{...commercial,hotelRatePlans:[{...plan,board:'AI'}]}),/offered by this property/);
 assert.throws(()=>validateHotelRatePlans(details,{...commercial,hotelRatePlans:[{...plan,validFrom:'2026-12-01'}]}),/cover the rate plan/);
 assert.throws(()=>validateHotelRatePlans(details,{...commercial,hotelRatePlans:[{...plan,rateAuthority:'PROVIDER'}]}),/mapped channel/);
 const result=hotelRatePriceProposal(plan,price);
 assert.equal(result.profit,45);assert.equal(result.markup,30);assert.ok(Math.abs(result.margin-23.0769)<0.001);
 assert.equal(hotelRatePriceProposal(plan,{...price,supplierCost:null}).profit,null);
 assert.equal(hotelRatePriceProposal(plan,{...price,basis:'PER_PERSON'}),null);
});
test('property workflow uses current room and rate registries and authenticated dated save',async()=>{
 const ui=await fs.readFile(new URL('../altea-embeds/inventory-control/skandi-inventory-control.js',import.meta.url),'utf8');
 const core=await fs.readFile(new URL('../src/backend/SKANDI_CORE/inventory.js',import.meta.url),'utf8');
 assert.match(ui,/function HotelRatePriceEditor/);
 assert.match(ui,/update\("commercial\.ruleDraft\.prices"/);
 assert.match(ui,/function HotelAllotmentWeek/);
 assert.match(ui,/hotelPhysicalRoomId/);
 assert.match(ui,/Open dated room allotments/);
 assert.match(core,/r=validateHotelAllotmentDraft\(authority,r,supplier,existing\)/);
 assert.match(core,/A physical room is referenced by dated allotment/);
 assert.match(core,/commercial\?\.hotelAllotmentContractReference/);
});

test('local allotment readiness does not require a provider mapping',()=>{
 assert.deepEqual(hotelDistributionFindings(details,{...commercial,hotelAllotmentContractReference:'AGREEMENT-1'},'2027-01-05'),[]);
 assert.ok(hotelDistributionFindings(details,commercial,'2027-01-05').some(i=>i.fieldPath==='commercial.hotelAllotmentContractReference'));
 assert.ok(hotelDistributionFindings(details,{...commercial,hotelRatePlans:[]},'2027-01-05').some(i=>i.fieldPath==='commercial.hotelRatePlans'));
});
