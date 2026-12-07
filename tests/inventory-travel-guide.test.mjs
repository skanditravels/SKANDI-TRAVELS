import test from 'node:test';
import assert from 'node:assert/strict';
import {airportGuideDetails,airportGuidePatch,terminalChoices,formatBaggageLimit,reconcileAirlineGuide} from '../src/backend/SKANDI_CORE/inventoryTravelGuide.js';

test('airport legacy text arrays are decoded without rewriting untouched values',()=>{
 const old={terminalsJson:['{"terminal":"A","notes":"Original guidance"}','{"terminal":"B"}'],runwaysJson:['{"id":"03/21","length_m":3299}'],contactUrl:'https://example.test'};
 const details=airportGuideDetails(old);
 assert.equal(details.terminalsJson[0].notes,'Original guidance');
 assert.equal(details.runwaysJson[0].length_m,3299);
 assert.deepEqual(airportGuidePatch(details,old),{});
 const updated={...details,terminalsJson:[{...details.terminalsJson[0],meetingPoint:'Arrivals hall'},details.terminalsJson[1]]};
 const patch=airportGuidePatch(updated,old);
 assert.deepEqual(Object.keys(patch),['terminalsJson']);
 assert.equal(JSON.parse(patch.terminalsJson[0]).meetingPoint,'Arrivals hall');
 assert.equal(JSON.parse(patch.terminalsJson[0]).notes,'Original guidance');
 assert.equal(terminalChoices({inventory_details:updated})[0].code,'A');
 assert.deepEqual(terminalChoices({terminalsJson:['{"terminal":"A"}','{"terminal":"A"}']}),[]);
});
test('numeric baggage guidance supports weight and piece concepts without guessing missing values',()=>{
 assert.equal(formatBaggageLimit({mode:'PIECES',pieces:2,weightKg:23,lengthCm:75,widthCm:50,heightCm:33}),'2 pieces × 23 kg; 75 × 50 × 33 cm');
 assert.equal(formatBaggageLimit({mode:'TOTAL_WEIGHT',weightKg:20,maxPieceKg:32}),'20 kg total; maximum 32 kg per piece');
 assert.equal(formatBaggageLimit({mode:'UNKNOWN'}),'Not confirmed');
 assert.equal(formatBaggageLimit({mode:'NOT_INCLUDED'}),'Not included');
 assert.throws(()=>formatBaggageLimit({mode:'PIECES',pieces:1,lengthCm:40}),/all three/);
 assert.throws(()=>formatBaggageLimit({mode:'PIECES',pieces:1.5}),/piece count/);
 assert.throws(()=>formatBaggageLimit({mode:'TOTAL_WEIGHT'}),/total baggage weight/);
});
test('coded fare families drive linked names while original narrative remains untouched',()=>{
 const tickets=[{code:'E-LIGHT',name:'Economy Light',cabin:'ECONOMY'}];
 const baggage=[{cabin_type:'Economy',fares:[{name:'Light',fareFamilyCode:'E-LIGHT',baggage_allowance:{under_seat_bag:'Existing route exception',checked_bag:'Legacy text'},structuredAllowance:{checked_bag:{mode:'PIECES',pieces:1,weightKg:23,notes:'Selected routes only'}}}]}];
 const next=reconcileAirlineGuide({ticketTypesJson:tickets,baggageAllowance:baggage},{});
 const fare=next.baggageAllowance[0].fares[0];
 assert.equal(fare.name,'Economy Light');
 assert.equal(fare.baggage_allowance.checked_bag,'1 piece × 23 kg. Selected routes only');
 assert.equal(fare.baggage_allowance.under_seat_bag,'Existing route exception');
 const renamed=reconcileAirlineGuide({...next,ticketTypesJson:[{...tickets[0],name:'Economy Basic'}]},{inventory_details:next});
 assert.equal(renamed.baggageAllowance[0].fares[0].name,'Economy Basic');
 assert.throws(()=>reconcileAirlineGuide({...next,ticketTypesJson:[]},{inventory_details:next}),/missing fare family/);
 assert.throws(()=>reconcileAirlineGuide({...next,ticketTypesJson:[...tickets,{...tickets[0],code:'e-light'}]},{}),/unique system codes/);
 assert.deepEqual(reconcileAirlineGuide({baggageAllowance:'Original narrative'},{baggageAllowence:'Original narrative'}),{baggageAllowance:'Original narrative'});
});
