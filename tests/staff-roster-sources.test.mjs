import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';
import * as definitions from '../src/backend/SKANDI_CORE/rosterAssignments.js';
import * as transportRoster from '../src/backend/SKANDI_CORE/opsTransportRoster.js';
import * as transportReadiness from '../src/backend/SKANDI_CORE/opsTransportReadiness.js';

const source = new URL('../src/backend/SKANDI_CORE/', import.meta.url);
const from = '2026-11-06';
const to = '2026-11-08';
const startAt = '2026-11-07T09:00:00Z';
const endAt = '2026-11-07T17:00:00Z';
const session = {
  permissionGroups: ['destination'],
  profile: { agentUserUuid: 'staff-uuid', agentId: 'SK-OWNER', jobTitle: 'Destination Guide', baseCode: 'BASE' }
};

const fixture = {
  crew_assignments: {
    id: 'crew-1', employee_ref: 'staff-uuid', assignment: 'Old label',
    start_at: startAt, end_at: endAt, payload: { label: 'Crew briefing' }
  },
  vehicle_assignments: {
    id: 'vehicle-1', employee_id: 'SK-OWNER',
    start_time: startAt, end_time: endAt, payload: { label: 'Vehicle handover' }
  }
};

async function rosterContext(file, caller = session) {
  const code = await fs.readFile(new URL(file, source), 'utf8');
  const requestedTables = new Set();
  const context = vm.createContext({
    ...definitions,
    ...transportRoster,
    requireStaffPortalSessionCore: async () => caller,
    restRequest: async ({ table, query }) => {
      if (!Object.hasOwn(definitions.ROSTER_ASSIGNMENT_SOURCES, table)) return [];
      requestedTables.add(table);
      assert.equal(query.select, definitions.ROSTER_ASSIGNMENT_SOURCES[table].select);
      assert.ok([query.employee_id, query.employee_ref].some(value => ['eq.staff-uuid', 'eq.SK-OWNER'].includes(value)));
      const row = fixture[table];
      if (!row || !['employee_id', 'employee_ref'].some(key => query[key] && query[key] === 'eq.' + row[key])) return [];
      return [row, { ...row, id: 'other-staff', employee_id: 'SK-OTHER', employee_ref: null }];
    }
  });
  vm.runInContext(code.replace(/^import .+;$/gm, '').replace(/^export /gm, ''), context);
  return { context, requestedTables };
}

async function runBootstrap(file, method, caller) {
  const { context, requestedTables } = await rosterContext(file, caller);
  const result = await context[method]({ from, to });
  assert.deepEqual([...requestedTables].sort(), Object.keys(definitions.ROSTER_ASSIGNMENT_SOURCES).sort());
  return result;
}

test('desktop and mobile return the same owned crew and vehicle assignments with the OPS label', async () => {
  const results = await Promise.all([
    runBootstrap('myRoster.js', 'getMyRosterBootstrapCore'),
    runBootstrap('eos.js', 'getEosBootstrapCore')
  ]);
  for (const result of results) {
    assert.deepEqual(Array.from(result.assignments, row => [row.id, row.label, row.startAt, row.endAt]), [
      ['crew-1', 'Crew briefing', startAt, endAt],
      ['vehicle-1', 'Vehicle handover', startAt, endAt]
    ]);
  }
});

test('Super Admin can open MyRoster without a base and can only see their own records', async () => {
  const caller = {
    accessRole: 'SUPER_ADMIN', isSystemAdmin: true,
    profile: { agentUserUuid: 'staff-uuid', agentId: 'SK-OWNER' }
  };
  const result = await runBootstrap('myRoster.js', 'getMyRosterBootstrapCore', caller);
  assert.equal(result.readOnly, true);
  assert.equal(result.base.code, '');
  assert.deepEqual(Array.from(result.assignments, row => row.id), ['crew-1', 'vehicle-1']);
  const { context } = await rosterContext('myRoster.js', caller);
  assert.equal((await context.searchOperationalFlightsCore({ query:'SK', from, to })).ok, true);
  for (const operation of ['createTimeClockEventCore', 'requestTimeOffCore', 'requestShiftChangeCore']) {
    await assert.rejects(context[operation]({}), /MYROSTER_DESTINATION_ACCESS_REQUIRED/);
  }
  const ordinary = await rosterContext('myRoster.js', { ...caller, accessRole:'STAFF', isSystemAdmin:false });
  await assert.rejects(ordinary.context.getMyRosterBootstrapCore({ from, to }), /MYROSTER_DESTINATION_ACCESS_REQUIRED/);
});

test('OPS Control resolves legacy UUID and SK-ID roster owners to the same employee', async () => {
  const code = await fs.readFile(new URL('opsControl.js', source), 'utf8');
  const context = vm.createContext({
    ...definitions,
    requireStaffPortalSessionCore: async () => ({ permissionGroups: ['occ'], profile: {} }),
    ...transportReadiness,
    restRequest: async ({ table }) => {
      if (table === 'agent_users') return [{ id: 'staff-uuid', sk_id: 'SK-OWNER' }];
      return fixture[table] ? [fixture[table]] : [];
    }
  });
  vm.runInContext(code.replace(/^import .+;$/gm, '').replace(/^export /gm, ''), context);
  const result = await context.getOpsControlBootstrapCore({ windowStart: from });
  assert.equal(result.crewData.length, 1);
  assert.equal(result.crewData[0].agentId, 'SK-OWNER');
  assert.deepEqual(Array.from(result.crewData[0].acts, row => row.id), ['crew-1', 'vehicle-1']);
});
