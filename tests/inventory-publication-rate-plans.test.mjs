import test from 'node:test';
import assert from 'node:assert/strict';
import {applyFieldVerification,fieldVerificationState,enforcePublicationEvidence,requiredPublicationFields} from '../src/backend/SKANDI_CORE/inventoryFieldVerification.js';
import {validateHotelRatePlans,validateHotelDistributionLinks} from '../src/backend/SKANDI_CORE/hotelRatePlans.js';
import {composeOwnedTourDeparture,composeOwnedTransferDeparture} from '../src/backend/SKANDI_CORE/inventoryRuleDraft.js';

const attestation={verifiedBy:'agent-1',verifiedAt:'2026-12-07T12:00:00Z',sourceType:'OFFICIAL_WEBSITE',sourceUrl:'https://example.test',scope:'Identity and meeting point'};
const tour={entityType:'GUIDED_TOUR',name:' Walking tour ',code:'tour-1',parentEntityId:'city-id',active:true,status:'PUBLISHED',customerVisible:true,details:{meetingPoint:'Station',durationMinutes:120,languages:['EN']},publication:{verification:attestation}};
const fields=requiredPublicationFields(tour.entityType).flatMap(group=>group.slice(0,1));
test('new publication requires server-attested current field values',()=>{
 assert.throws(()=>enforcePublicationEvidence(tour,null),/Before public publication/);
 const checked=applyFieldVerification(tour,null,{fields});
 assert.equal(fieldVerificationState(checked,checked.publication.fieldVerification).name,'VERIFIED');
 assert.doesNotThrow(()=>enforcePublicationEvidence(checked,null));
 const normalized={...checked,name:'Walking tour',code:'TOUR-1'};
 assert.equal(fieldVerificationState(normalized,checked.publication.fieldVerification).code,'VERIFIED');
 const changed=applyFieldVerification({...checked,details:{...checked.details,meetingPoint:'New station'}},checked,null);
 assert.equal(fieldVerificationState(changed,changed.publication.fieldVerification)['details.meetingPoint'],'STALE');
 assert.throws(()=>enforcePublicationEvidence(changed,null),/meetingPoint/);
 assert.doesNotThrow(()=>enforcePublicationEvidence(changed,{status:'PUBLISHED',customer_visible:true,active:true}));
});
test('client-provided evidence cannot replace the saved ledger; blank or arbitrary fields are rejected',()=>{
 const checked=applyFieldVerification(tour,null,{fields});
 const spoofed={...tour,publication:{...tour.publication,fieldVerification:checked.publication.fieldVerification}};
 assert.deepEqual(applyFieldVerification(spoofed,null,null).publication.fieldVerification,{});
 assert.throws(()=>applyFieldVerification(tour,null,{fields:['commercial.supplierCost']}),/valid distinct/);
 assert.throws(()=>applyFieldVerification(tour,null,{fields:['details.website']}),/Enter a value/);
 assert.throws(()=>applyFieldVerification(tour,null,{fields:['name','name']}),/valid distinct/);
 const stored=applyFieldVerification({...tour,publication:{verification:attestation}},checked,null);
 assert.equal(stored.publication.fieldVerification.name.verifiedBy,'agent-1');
});
const hotelDetails={rooms:[{id:'room',code:'STD'}],sellingRooms:[{id:'sell',physId:'room',name:'Standard',active:true}],channels:[{id:'channel',provider:'DUFFEL',active:true}],mappings:[{roomId:'sell',channelId:'channel',roomCode:'RM1',rateCode:'RT1'}]};
const plan={code:'RATE-1',name:'Standard breakfast',sellingRoomId:'sell',channelId:'channel',board:'BB',flexibility:'SUPPLIER_TERMS',validFrom:'2027-01-01',validTo:'2027-12-31',minStay:1,maxStay:7,priceRuleCode:'P1',active:true};
const commercial={hotelRatePlans:[plan],ruleDraft:{prices:[{code:'P1'}]}};
test('hotel rate plans use the canonical distribution and price proposal references',()=>{
 assert.doesNotThrow(()=>validateHotelRatePlans(hotelDetails,commercial));
 assert.throws(()=>validateHotelRatePlans({...hotelDetails,rooms:[]},commercial),/physical room/);
 assert.throws(()=>validateHotelRatePlans({...hotelDetails,mappings:[]},commercial),/Distribution Matrix/);
 assert.throws(()=>validateHotelRatePlans({...hotelDetails,channels:[{id:'channel',active:false}]},commercial),/active channel/);
 assert.throws(()=>validateHotelRatePlans(hotelDetails,{...commercial,ruleDraft:{prices:[]}}),/existing commercial price/);
 assert.throws(()=>validateHotelRatePlans(hotelDetails,{...commercial,hotelRatePlans:[{...plan,maxStay:0}]}),/positive whole nights/);
 assert.throws(()=>validateHotelRatePlans(hotelDetails,{...commercial,hotelRatePlans:[{...plan,validFrom:'2027-02-30'}]}),/valid rate plan date/);
 assert.throws(()=>validateHotelRatePlans(hotelDetails,{...commercial,hotelRatePlans:[plan,{...plan,code:'rate-1'}]}),/unique system codes/);
});
test('distribution references cannot become orphaned through room or channel deletion',()=>{
 assert.doesNotThrow(()=>validateHotelDistributionLinks(hotelDetails,{}));
 assert.throws(()=>validateHotelDistributionLinks({...hotelDetails,rooms:[]},hotelDetails),/existing physical room/);
 assert.throws(()=>validateHotelDistributionLinks({...hotelDetails,channels:[]},hotelDetails),/existing selling configuration and channel/);
 const legacy={rooms:[],sellingRooms:[{id:'legacy',physId:'unknown'}]};
 assert.doesNotThrow(()=>validateHotelDistributionLinks({...legacy,channels:[{id:'new'}]},legacy));
});
const owned={entity_type:'GUIDED_TOUR',source:'SKANDI',status:'PUBLISHED',active:true,details:{tourType:'SKANDI_GUIDED',timezone:'Europe/Stockholm'},commercial:{ruleDraft:{prices:[{code:'P1',market:'ALL',passenger:'ALL',currency:'SEK',basis:'PER_PERSON',sellingPrice:700,supplierCost:0,validFrom:'2027-01-01'}]}},operations:{ruleDraft:{schedules:[{code:'S1',weekdays:['MON'],localTime:'09:30',timezone:'Europe/Stockholm',maximumParticipants:16,minimumParticipants:2,bookingCutoffMinutes:120}]}}};
test('own-tour promotion uses saved pricing and capacity, starts on stop-sale, and rejects invalid applicability',()=>{
 const selection={priceCode:'P1',scheduleCode:'S1'};
 const row=composeOwnedTourDeparture(owned,'2027-01-04',selection);
 assert.equal(row.publicPrice,700);assert.equal(row.adultPrice,700);assert.equal(row.childPrice,700);assert.equal(row.capacityTotal,16);
 assert.equal(row.bookingCutoffHours,2);assert.equal(row.startTime,'09:30');assert.equal(row.stopSale,true);
 assert.throws(()=>composeOwnedTourDeparture(owned,'2027-01-05',selection),/operating weekday/);
 assert.throws(()=>composeOwnedTourDeparture({...owned,source:'DUFFEL'},'2027-01-04',selection),/explicitly SKANDI-guided/);
 assert.throws(()=>composeOwnedTourDeparture(owned,'2026-12-07',selection),/all-market/);
 assert.throws(()=>composeOwnedTourDeparture({...owned,commercial:{ruleDraft:{prices:[{...owned.commercial.ruleDraft.prices[0],market:'SE'}]}}},'2027-01-04',selection),/all-market/);
 assert.throws(()=>composeOwnedTourDeparture({...owned,commercial:{ruleDraft:{prices:[{...owned.commercial.ruleDraft.prices[0],supplierCost:null}]}}},'2027-01-04',selection),/actual supplier cost/);
});


const transfer={...owned,entity_type:'TRANSFER',details:{direction:'INBOUND',airportIata:'LLA',destinationId:'boden',meetingPoint:'Public arrivals hall',vehicleCapacity:40,timezone:'Europe/Stockholm'},commercial:{...owned.commercial,currency:'SEK',priceBasis:'PER_PERSON_ONE_WAY'},operations:{ruleDraft:{...owned.operations.ruleDraft,staffing:{operation:'SKANDI_OWN_BUS',driverRequirement:'REQUIRED',hostRequirement:'RECOMMENDED',missingDriverAlertMinutes:120,hostAbsenceAcknowledgement:true}}}};
test('owned inbound transfer staging preserves the ALTEA one-way contract and starts stopped',()=>{
 const selection={priceCode:'P1',scheduleCode:'S1'};
 const row=composeOwnedTransferDeparture(transfer,'2027-01-04',selection);
 assert.equal(row.inventoryType,'TRANSFER');assert.equal(row.priceBasis,'PER_PERSON_ONE_WAY');assert.equal(row.stopSale,true);assert.equal(row.status,'STOP_SALE');assert.equal(row.capacityTotal,16);assert.equal(row.publicPrice,700);
 assert.throws(()=>composeOwnedTransferDeparture({...transfer,details:{...transfer.details,vehicleCapacity:15}},'2027-01-04',selection),/vehicle capacity/);
 assert.throws(()=>composeOwnedTransferDeparture({...transfer,details:{...transfer.details,direction:'ROUNDTRIP'}},'2027-01-04',selection),/inbound transfer/);
 assert.throws(()=>composeOwnedTransferDeparture({...transfer,commercial:{...transfer.commercial,currency:'EUR'}},'2027-01-04',selection),/settlement currency/);
 assert.throws(()=>composeOwnedTransferDeparture({...transfer,source:'DUFFEL'},'2027-01-04',selection),/SKANDI-operated/);
 assert.equal(composeOwnedTransferDeparture({...transfer,source:'SKANDI_OWN_TRANSFER_SERVICE'},'2027-01-04',selection).status,'STOP_SALE');
 assert.throws(()=>composeOwnedTransferDeparture({...transfer,source:'SKANDI_OWN_TRANSFER_SERVICE',operations:{ruleDraft:{...transfer.operations.ruleDraft,staffing:{...transfer.operations.ruleDraft.staffing,operation:'CONTRACTED_OPERATOR'}}}},'2027-01-04',selection),/SKANDI-operated/);
});
