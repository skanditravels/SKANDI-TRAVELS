import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
const source=await fs.readFile(new URL('../skandi-embeds/flight-status/airport-fids.js',import.meta.url),'utf8');
const f=vm.runInNewContext(source+'\n airportFids;');
const flight=(code,scheduled,extra={})=>({id:code+scheduled,flightIata:code,departure:{iata:'JFK',scheduled},arrival:{iata:'LHR'},...extra});
test('airport-local date and clock do not use viewer timezone',()=>{
  const now=Date.parse('2026-12-12T01:00:00Z');
  assert.equal(f.localDate('America/New_York',now),'2026-12-11');
  assert.equal(f.localDate('Europe/Stockholm',now),'2026-12-12');
  assert.equal(f.sideEpoch({scheduled:'2026-12-11T20:00:00'},'scheduled','America/New_York'),now);
  assert.equal(f.boardClock({scheduled:'2026-12-12T01:00:00Z'},'scheduled','America/New_York'),'20:00');
});
test('one physical flight, separate codeshares, separate occurrences',()=>{
  const stamp='2026-12-12T01:00:00Z';
  const native=flight('DL100',stamp);
  const alias=flight('AF200',stamp,{operatingFlightIata:'DL100',operatingAirlineIata:'DL'});
  const later=flight('DL100','2026-12-12T03:00:00Z');
  const unrelated=flight('BA123',stamp);
  const grouped=f.groupFlights([alias,native,native,later,unrelated],false,'America/New_York');
  assert.equal(grouped.length,3);
  assert.equal(grouped[0].flightIata,'DL100');
  assert.equal(JSON.stringify(grouped[0].codeshareFlightIatas),'["AF200"]');
});
test('current minute, delayed flights and unknown timestamps',()=>{
  const now=Date.parse('2026-12-12T01:00:30Z');
  assert.equal(f.isEarlier(flight('DL100','2026-12-12T00:59:00Z'),false,'America/New_York',now),true);
  assert.equal(f.isEarlier(flight('DL100','2026-12-12T01:00:00Z'),false,'America/New_York',now),false);
  const delayed=flight('DL100','2026-12-12T00:30:00Z');
  delayed.departure.estimated='2026-12-12T02:00:00Z';
  assert.equal(f.isEarlier(delayed,false,'America/New_York',now),false);
  assert.equal(f.isEarlier({departure:{}},false,'America/New_York',now),false);
});
test('arrivals use arrival timestamp and preserve distinct routes',()=>{
  const now=Date.parse('2026-12-12T01:00:00Z');
  const item=flight('DL100','2026-12-11T22:00:00Z',{arrival:{iata:'LHR',scheduled:'2026-12-12T04:00:00Z'}});
  assert.equal(f.isEarlier(item,true,'Europe/London',now),false);
  assert.equal(f.isEarlier(item,false,'America/New_York',now),true);
});

test('explicit codeshare bridge joins marketed aliases without merging other operating flights',()=>{
  const stamp='2026-12-12T01:00:00Z';
  const rows=[flight('AF200',stamp),flight('KL300',stamp),flight('DL0100',stamp,{codeshareFlightIatas:['AF200','KL300']})];
  assert.equal(f.groupFlights(rows,false,'America/New_York').length,1);
  const conflict=[flight('AF200',stamp,{operatingFlightIata:'DL100'}),flight('KL300',stamp,{operatingFlightIata:'BA123'}),flight('DL100',stamp,{codeshareFlightIatas:['AF200','KL300']})];
  assert.equal(f.groupFlights(conflict,false,'America/New_York').length,3);
});
