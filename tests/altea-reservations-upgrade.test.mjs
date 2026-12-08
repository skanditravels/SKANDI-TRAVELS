import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const core=read('src/backend/SKANDI_CORE/reservations.js');
const source=core.slice(core.indexOf('function matchTransferGeography('),core.indexOf('export async function getPackageTransferMatchesCore('));
const match=new Function(source+';return matchTransferGeography;')();
const transfer={entity_type:'TRANSFER',status:'PUBLISHED',active:true,altea_visible:true,operations:{bookingAvailable:true,requestOnly:false},details:{airportIata:'ARN',destinationId:'city'}};
test('transfer requires airport AND hotel geography and published availability',()=>{
  assert.equal(match(transfer,'ARN',['city']),true);
  assert.equal(match(transfer,'JFK',['city']),false);
  assert.equal(match(transfer,'ARN',['other']),false);
  assert.equal(match({...transfer,status:'REVIEW'},'ARN',['city']),false);
  assert.equal(match({...transfer,operations:{bookingAvailable:true,requestOnly:true}},'ARN',['city']),false);
  assert.equal(match({...transfer,details:{...transfer.details,areaId:'area'}},'ARN',['city']),false);
  assert.equal(match({...transfer,details:{...transfer.details,areaId:'area'}},'ARN',['area','city']),true);
});
test('staff inventory mutation validates transfer and experience before RPC',()=>{
  const body=core.slice(core.indexOf('export async function addReservationInventoryComponentCore'),core.indexOf('export async function releaseReservationInventoryComponentCore'));
  assert.ok(body.indexOf('TRANSFER_PACKAGE_MATCH_REQUIRED')>=0&&body.indexOf('TRANSFER_PACKAGE_MATCH_REQUIRED')<body.indexOf('inventory_altea_add_component_v9'));
  assert.ok(body.indexOf('EXPERIENCE_DEPARTURE_UNAVAILABLE')>=0&&body.indexOf('EXPERIENCE_DEPARTURE_UNAVAILABLE')<body.indexOf('inventory_altea_add_component_v9'));
  assert.match(core,/TRANSFER_PACKAGE_REQUIRED/);
});
