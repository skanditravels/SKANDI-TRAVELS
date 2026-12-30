// Isolated PostgreSQL test. No connection string, production queries or operational records.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const {PGlite}=createRequire(import.meta.url)('@electric-sql/pglite');
const db=new PGlite();
const ddl=await readFile(new URL('../supabase/staging/ops_publish_plan.sql',import.meta.url),'utf8');
const id=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0');
const date='2098-06-17', time=h=>date+'T'+String(h).padStart(2,'0')+':00:00Z';
const plan=(mode,changes,actor='AA0001')=>db.query('select public.ops_publish_plan_v1($1) result',[{mode,actor,changes}]).then(x=>x.rows[0].result);
const row=sql=>db.query(sql).then(x=>x.rows[0]);
try {
await db.exec(`
create role anon; create role authenticated; create role service_role bypassrls;
create table agent_users(id uuid primary key,sk_id text unique,agent_id text,active bool,base_code text,station text,base text,country_code text,position text,job_title text,role text,job_code text);
create table roster_shifts(id uuid primary key,employee_ref text,start_at timestamptz,end_at timestamptz,start_time timestamptz,end_time timestamptz,
  employee_id text, status text, payload jsonb,location text,assignment_type text,updated_at timestamptz,booking_reference text,route_id text);
create table crew_assignments(like roster_shifts);
create table driver_assignments(id uuid primary key,employee_id text, start_time timestamptz,end_time timestamptz,status text,payload jsonb,updated_at timestamptz);
create table tour_assignments(like driver_assignments);
create table airport_duty_assignments(like driver_assignments);
create table vehicle_assignments(like driver_assignments including all);
create table vacation_sick_leave_ledger(employee_id text,start_date date,end_date date);
create table ops_transport_staff(service_id uuid, employee_id text, role text,status text);
create table ops_transport_vehicles(id uuid primary key,registration text,display_name text,service_class text,seat_capacity int,base_code text,
  inspection_due date,insurance_due date,status text,updated_at timestamptz);
create table ops_transport_no_host_approvals(service_id uuid,service_revision timestamptz);
create table ops_transport_events(vehicle_id uuid,assignment_id uuid,action text,actor_staff_id text,before_state jsonb,after_state jsonb);
grant all on all tables in schema public to service_role;
insert into agent_users(id,sk_id,agent_id,active,base_code,job_title) values
  ('${id(1)}','AA0001','A1',true,'ARN','Destination Host'),('${id(2)}','BB0002','B2',true,'ARN','Driver'),('${id(3)}','CC0003','C3',false,'ARN','Host');
insert into vacation_sick_leave_ledger values ('B2','${date}','${date}');
insert into airport_duty_assignments values ('${id(6)}','${id(1)}','${time(8)}','${time(10)}','SCHEDULED','{}',now());
insert into ops_transport_vehicles select ('10000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,'BUS'||n,'Coach','STANDARD',
  case when n=13 then 8 else 40 end,'ARN','2099-01-01','2099-01-01',case when n=14 then 'MAINTENANCE' else 'AVAILABLE' end,'${time(1)}'::timestamptz
  from generate_series(11,15) as n;
insert into vehicle_assignments(id,start_time,end_time,status,updated_at,payload)
  select ('10000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,'${time(14)}','${time(17)}','SCHEDULED','${time(2)}',
    jsonb_build_object('vehicleId','10000000-0000-4000-8000-'||lpad((n-10)::text,12,'0'),'kind','BUS','opsTransportVersion',2,'operatorType','OWN',
      'timeZone','Europe/Stockholm','baseCode','ARN','passengerCount',22,'stops',jsonb_build_array('A','B')) from generate_series(21,22) as n;
insert into ops_transport_staff values ('${id(21)}','AA0001','HOST','CONFIRMED');
`);
await db.exec(ddl);
await db.exec(ddl);
for(const role of ['anon','authenticated']){
 await db.exec('set role '+role);
 await assert.rejects(plan('ROSTER',[]),/permission denied/);
 await db.exec('reset role');
}
await db.exec('set role service_role');
const duty={id:id(31),startAt:time(10),endAt:time(12),type:'duty',label:'Meet guests',employeeId:'AA0001',role:'Host',base:'ARN',revision:''};
const add=changes=>plan('ROSTER',changes);
await assert.rejects(plan('ROSTER',[duty],'CC0003'),/OPS_PLAN_STAFF/);
await assert.rejects(add([{...duty,employeeId:'CC0003'}]),/OPS_PLAN_STAFF/);
await assert.rejects(add([{...duty,base:'OSL'}]),/OPS_PLAN_STAFF/);
await assert.rejects(add([{...duty,role:'Driver'}]),/OPS_PLAN_STAFF/);
await assert.rejects(add([{...duty,employeeId:'BB0002',role:''}]),/OPS_PLAN_LEAVE/);
await assert.rejects(add([{...duty,startAt:time(9)}]),/OPS_PLAN_OVERLAP/);
await assert.rejects(add([{...duty,endAt:time(15)}]),/OPS_PLAN_OVERLAP/);
await assert.rejects(add([duty,{...duty,id:id(33)}]),/OPS_PLAN_OVERLAP/);
assert.equal((await row('select count(*) n from roster_shifts')).n,0);
const open={...duty,id:id(32),employeeId:''};
assert.equal((await add([duty,open])).count,2);
assert.equal((await row(`select employee_ref from roster_shifts where id='${duty.id}'`)).employee_ref,id(1));
await assert.rejects(add([duty]),/OPS_PLAN_CHANGED/);
const revision=(await row(`select updated_at::text revision from roster_shifts where id='${open.id}'`)).revision;
const fill={...open,revision,startAt:time(12),endAt:time(14),employeeId:'AA0001'};
assert.equal((await add([fill])).count,1);
await assert.rejects(add([fill]),/OPS_PLAN_CHANGED/);
await assert.rejects(add([{...duty,id:id(34),startAt:time(13),endAt:time(14)}]),/OPS_PLAN_OVERLAP/);
const swap=(s,v)=>({id:id(s),vehicleId:id(v),revision:time(2),vehicleRevision:time(1)});
const move=(...pairs)=>plan('TAIL',pairs);
await assert.rejects(move(swap(21,13)),/OPS_PLAN_VEHICLE/);
await assert.rejects(move(swap(21,14)),/OPS_PLAN_VEHICLE/);
await assert.rejects(move(swap(21,12)),/OPS_PLAN_OVERLAP/);
await assert.rejects(move(swap(21,15),swap(22,15)),/OPS_PLAN_OVERLAP/);
await assert.rejects(move({...swap(21,15),vehicleRevision:time(4)}),/OPS_PLAN_CHANGED/);
await db.exec(`update ops_transport_vehicles set inspection_due='${date}' where id='${id(15)}'`);
await assert.rejects(move(swap(21,15)),/OPS_PLAN_VEHICLE/);
await db.exec(`insert into ops_transport_no_host_approvals values('${id(21)}','${time(2)}')`);
await assert.rejects(move(swap(21,12),swap(22,11)),/OPS_PLAN_LOCKED/);
await db.exec('delete from ops_transport_no_host_approvals');
assert.equal((await row('select count(*) n from ops_transport_events')).n,0);
assert.equal((await move(swap(21,12),swap(22,11))).count,2);
const swapped=await row(`select payload,status from vehicle_assignments where id='${id(21)}'`);
assert.equal(swapped.payload.vehicleId,id(12));assert.equal(swapped.payload.passengerCount,22);
assert.deepEqual(swapped.payload.stops,['A','B']);assert.equal(swapped.status,'SCHEDULED');
assert.equal((await row('select status from ops_transport_staff')).status,'CONFIRMED');
assert.equal((await row('select count(*) n from ops_transport_events')).n,2);
await assert.rejects(move(swap(21,11)),/OPS_PLAN_CHANGED/);
console.log('OPS planning PostgreSQL checks passed');
} finally { await db.close(); }
