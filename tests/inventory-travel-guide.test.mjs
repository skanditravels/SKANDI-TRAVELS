import test from 'node:test';
import assert from 'node:assert/strict';
import {airportGuideDetails,airportGuidePatch,terminalChoices,formatBaggageLimit,reconcileAirlineGuide,validateTerminalAirlineAssignments,publicTerminalAirlines} from '../src/backend/SKANDI_CORE/inventoryTravelGuide.js';

test('airport service owners preserve legacy narrative and write typed amenities to the public compatibility column',()=>{
 const previous={
   terminalsJson:['{"terminal":"T5"}'],
   inventory_details:{wifiInfo:'Public Wi-Fi',accessibilityInfo:'Assistance available',lounges:'Existing lounge advice'},
   lounges:'Existing lounge advice'
 };
 const current=airportGuideDetails(previous);
 assert.equal(current.wifi,'Public Wi-Fi');
 assert.equal(current.accessibility,'Assistance available');
 assert.equal(airportGuideDetails({inventory_details:{...current,wifi:""}}).wifi,"");
 const lounges=[{name:'Lounge',terminal:'T5',securityArea:'AFTER_SECURITY',description:current.lounges}];
 assert.deepEqual(airportGuidePatch({...current,lounges},previous),{lounges:JSON.stringify(lounges)});
 assert.deepEqual(airportGuidePatch(current,previous),{});
 assert.throws(()=>airportGuidePatch({...current,lounges:[{name:'Lounge',terminal:'T3'}]},previous),/existing airport terminal/);
 assert.throws(()=>airportGuidePatch({...current,lounges,terminalsJson:[]},previous),/existing airport terminal/);
 const legacy={...previous,inventory_details:{...current,lounges:[{name:'Saved lounge',terminal:'Old wing'}]}};
 assert.deepEqual(airportGuidePatch(airportGuideDetails(legacy),legacy),{});
});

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

test('airport terminal assignments use unique terminal codes and existing carrier IDs',()=>{
 const old={terminalsJson:['{"terminal":"A","notes":"Legacy guidance"}','{"terminal":"B"}']};
 const d={...airportGuideDetails(old),terminalAirlineAssignments:[{terminalCode:'A',airlineIds:['carrier-1','carrier-2']},{terminalCode:'B',airlineIds:['carrier-1']}]};
 const airlines=[{ID:'carrier-1',active:true},{ID:'carrier-2',active:true},{ID:'carrier-3',active:false}];
 assert.doesNotThrow(()=>validateTerminalAirlineAssignments(d,old,airlines));
 assert.deepEqual(airportGuidePatch(d,old),{});
 assert.throws(()=>validateTerminalAirlineAssignments({...d,terminalAirlineAssignments:[{terminalCode:'C',airlineIds:['carrier-1']}]},old,airlines),/unique existing airport terminal/);
 assert.throws(()=>validateTerminalAirlineAssignments({...d,terminalAirlineAssignments:[{terminalCode:'A',airlineIds:['carrier-1','carrier-1']}]},old,airlines),/distinct airlines/);
 assert.throws(()=>validateTerminalAirlineAssignments({...d,terminalAirlineAssignments:[{terminalCode:'A',airlineIds:['missing']}]},old,airlines),/existing active airline/);
 assert.throws(()=>validateTerminalAirlineAssignments({...d,terminalAirlineAssignments:[{terminalCode:'A',airlineIds:['carrier-3']}]},old,airlines),/existing active airline/);
 assert.throws(()=>validateTerminalAirlineAssignments({...d,terminalsJson:[{terminal:'B'}]},old,airlines),/unique existing airport terminal/);
 assert.throws(()=>validateTerminalAirlineAssignments({...d,terminalsJson:[{terminal:'A'},{terminal:'A'},{terminal:'B'}]},old,airlines),/unique existing airport terminal/);
 assert.doesNotThrow(()=>validateTerminalAirlineAssignments(d,{inventory_details:d},[{ID:'carrier-1',active:false}]));
 assert.doesNotThrow(()=>validateTerminalAirlineAssignments({...d,terminalAirlineAssignments:[]},{inventory_details:d},[]));
});
test('public terminal projection resolves current names, codes and logos without exposing internal references',()=>{
 const row={inventory_details:{terminalAirlineAssignments:[{terminalCode:'A',airlineIds:['one','two','three','four','missing']},{terminalCode:'B',airlineIds:['one']}]},terminalsJson:['{"terminal":"A","name":"North"}','{"terminal":"B"}']};
 const airlines=[{id:'one',name:'Zebra Air',iataCode:'ZA',logo:'https://example.test/za.svg'},{id:'two',name:'Alpha Airways',iataCode:'AA',logo:'https://example.test/aa.svg'},{id:'three',name:'Draft airline',iataCode:'DA',status:'DRAFT'},{id:'four',name:'Hidden airline',iataCode:'HA',customerVisible:false}];
 const result=publicTerminalAirlines(row,airlines);
 assert.deepEqual(result,[{terminal:'A',name:'North',airlines:[{name:'Alpha Airways',code:'AA',logo:'https://example.test/aa.svg'},{name:'Zebra Air',code:'ZA',logo:'https://example.test/za.svg'}]},{terminal:'B',name:'',airlines:[{name:'Zebra Air',code:'ZA',logo:'https://example.test/za.svg'}]}]);
 assert.equal(publicTerminalAirlines(row,[]).length,0);
 assert.equal(publicTerminalAirlines({...row,terminalsJson:['{"terminal":"B"}']},airlines).length,1);
 assert.equal(publicTerminalAirlines(row,[{...airlines[0],name:'Renamed Air'}])[0].airlines[0].name,'Renamed Air');
});
