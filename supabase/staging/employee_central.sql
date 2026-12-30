-- Staging only. Apply as one transaction before enabling the new Wix methods.
-- Business actions are authorized in SKANDI_CORE. No client-side table access.
begin;
create table if not exists public.employee_central_work (
  id uuid primary key default gen_random_uuid(),
  company_code text not null,
  kind text not null check (kind in ('ASSIGNMENT','BENEFIT','COMPENSATION','GOAL','DEVELOPMENT','FEEDBACK','REVIEW','LEARNING','SUCCESSION','OFFBOARDING')),
  subject_id uuid not null references public.agent_users(id),
  author_id uuid not null references public.agent_users(id),
  reviewer_id uuid references public.agent_users(id),
  state text not null check (state in ('PENDING','RETURNED','DECLINED','WITHDRAWN','SCHEDULED','APPLIED','APPROVED','ACTIVE','SUBMITTED','COMPLETED','BLOCKED')),
  title text not null check (char_length(title) between 1 and 160),
  due_on date,
  details jsonb not null default '{}'::jsonb check (jsonb_typeof(details)='object'),
  history jsonb not null default '[]'::jsonb check (jsonb_typeof(history)='array'),
  revision int not null default 1 check (revision>0),
  request_key text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(author_id, request_key),
  check (kind <> 'ASSIGNMENT' or due_on is not null)
);
alter table public.employee_central_work enable row level security;
revoke all on public.employee_central_work from public,anon,authenticated;
grant select,insert,update on public.employee_central_work to service_role;
create index if not exists ec_work_subject on public.employee_central_work(subject_id,updated_at desc);
create index if not exists ec_work_queue on public.employee_central_work(company_code,state,due_on);
create index if not exists ec_work_reviewer on public.employee_central_work(reviewer_id,state);
create unique index if not exists ec_open_assignment on public.employee_central_work(subject_id)
  where kind='ASSIGNMENT' and state in ('PENDING','RETURNED','SCHEDULED','BLOCKED');

-- The Wix scheduler recomputes the proposal with fresh HR and catalog checks.
-- Lock the request and employee together and compare the approved original.
create or replace function public.apply_employee_central_assignment(p_id uuid,p_revision int,p_plan jsonb)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  w public.employee_central_work%rowtype;
  employee public.agent_users%rowtype;
  manager public.agent_users%rowtype;
  previous public.org_employee_assignments%rowtype;
  created public.org_employee_assignments%rowtype;
  job public.org_job_roles%rowtype;
  base public.org_bases%rowtype;
  preset public.org_permission_presets%rowtype;
  today date := (now() at time zone 'UTC')::date;
begin
  select * into w from public.employee_central_work where id=p_id for update;
  if not found or w.kind<>'ASSIGNMENT' or w.state<>'SCHEDULED' or w.revision is distinct from p_revision
    or w.due_on>today or w.author_id=w.subject_id or w.reviewer_id is null or w.reviewer_id in (w.author_id,w.subject_id)
    or w.details->'plan' is distinct from p_plan or p_plan is null or w.due_on::text<>p_plan->>'effectiveFrom'
    then raise exception 'EC_REQUEST_STALE'; end if;
  select * into employee from public.agent_users where id=w.subject_id and active and coalesce(company_code,'SK01')=w.company_code for update;
  if not found or employee.sk_id is distinct from p_plan->>'skId' or
    upper(coalesce(employee.employment_status,employee.status,'')) in ('SUSPENDED','INACTIVE','TERMINATED','FURLOUGHED')
    then raise exception 'EC_EMPLOYEE_CHANGED'; end if;
  select * into previous from public.org_employee_assignments where agent_user_id=employee.id
    and active and effective_from<=today and (effective_to is null or effective_to>=today)
    order by effective_from desc limit 1 for update;
  if previous.id is distinct from (p_plan->>'previousId')::uuid or previous.effective_from>w.due_on or
    exists(select 1 from public.org_employee_assignments where agent_user_id=employee.id and active
      and id is distinct from previous.id and (effective_to is null or effective_to>=w.due_on))
    then raise exception 'EC_ASSIGNMENT_CHANGED'; end if;
  select * into job from public.org_job_roles where role_id=p_plan->>'roleId' and active for share;
  select * into base from public.org_bases where code=p_plan->>'baseCode' and active for share;
  select * into preset from public.org_permission_presets where preset_id=p_plan->>'presetId' and active for share;
  if job.role_id is null or base.code is null or preset.preset_id is null
    or preset.is_system_admin is true or base.name is distinct from p_plan->>'baseName'
    or job.job_code is distinct from p_plan->>'jobCode' or job.title is distinct from p_plan->>'jobTitle'
    or job.department_id is distinct from p_plan->>'departmentId' or base.country_code is distinct from p_plan->>'countryCode'
    or not exists(select 1 from public.org_role_base_rules where role_id=job.role_id and base_code=base.code and active)
    or not exists(select 1 from public.hr_base_jurisdictions j join public.hr_country_rules c on j.country_code=c.country_code
        where j.active and c.active and c.employment_enabled and j.base_code=base.code and j.country_code=base.country_code)
    or not exists(select 1 from public.org_access_roles a where a.access_role_code=p_plan->>'accessRole' and a.active
        and not a.restricted and a.access_role_code not in ('SUPER_ADMIN','OWNER','COMPANY_OWNER')
        and a.access_role_code=job.default_access_role and preset.preset_id=coalesce(nullif(a.preset_id,''),job.permission_preset_id))
    then raise exception 'EC_CATALOG_CHANGED'; end if;
  if nullif(p_plan->>'managerId','') is not null then
    select * into manager from public.agent_users where id=(p_plan->>'managerId')::uuid
      and id<>employee.id and active and coalesce(company_code,'SK01')=w.company_code for share;
    if not found or upper(coalesce(manager.employment_status,manager.status,'')) in ('INACTIVE','TERMINATED','FURLOUGHED','SUSPENDED','ONBOARDING')
       or not exists(select 1 from public.org_employee_assignments a where a.agent_user_id=manager.id and a.active
       and (nullif(job.reports_to_role_id,'') is null or a.role_id=job.reports_to_role_id)
       and a.effective_from<=today and (a.effective_to is null or a.effective_to>=today))
       then raise exception 'EC_MANAGER_CHANGED'; end if;
    if exists (with recursive reporting(id,parent_id) as (
       select manager.id,manager.manager_agent_user_id union
       select u.id,u.manager_agent_user_id from public.agent_users u join reporting r on u.id=r.parent_id
     ) select 1 from reporting where id=employee.id) then raise exception 'EC_REPORTING_CYCLE'; end if;
  elsif nullif(job.reports_to_role_id,'') is not null then raise exception 'EC_MANAGER_REQUIRED';
  end if;
  if previous.id is not null then
    update public.org_employee_assignments set active=false,
      effective_to=greatest(effective_from,w.due_on-1),updated_at=now() where id=previous.id;
  end if;
  insert into public.org_employee_assignments
    (agent_id,agent_user_id,company_code,role_id,job_code,department_id,base_code,manager_agent_id,manager_agent_user_id,
     manager_role_id,access_role,permission_preset_id,effective_from,active,source,assigned_by_agent_user_id)
  values(employee.sk_id,employee.id,w.company_code,job.role_id,job.job_code,job.department_id,base.code,manager.sk_id,manager.id,
    job.reports_to_role_id,p_plan->>'accessRole',preset.preset_id,w.due_on,true,'SUCCESSFACTORS',w.reviewer_id) returning * into created;
  update public.agent_users set company_code=w.company_code,role_id=job.role_id,job_code=job.job_code,job_title=job.title,
    position=job.title,job_level=job.level,department_id=job.department_id,department_code=job.department_code,department=job.department_code,
    base_code=base.code,base=base.name,station=base.name,country_code=base.country_code,destination_code=base.destination_code,
    manager_agent_user_id=manager.id,manager_role_id=job.reports_to_role_id,manager_sk_id=manager.sk_id,
    manager_email=coalesce(manager.corporate_email_address,manager.email),manager_name=coalesce(nullif(manager.preferred_name,''),manager.display_name,manager.sk_id),
    access_role=created.access_role,permission_preset=preset.preset_id,permission_keys=preset.permission_keys,allowed_apps=preset.allowed_apps,
    permission_groups=preset.permission_groups,can_manage=preset.can_manage,can_access_payroll=preset.can_access_payroll,
    can_access_grouptalk=preset.can_access_grouptalk,org_assignment_version=coalesce(org_assignment_version,0)+1,
    org_assignment_source='SUCCESSFACTORS',updated_at=now() where id=employee.id;
  insert into public.org_assignment_audit(agent_user_id,agent_id,actor_agent_user_id,action,old_assignment,new_assignment,reason)
    values(employee.id,employee.sk_id,w.reviewer_id,'ASSIGNMENT_APPLIED',coalesce(to_jsonb(previous),'{}'),to_jsonb(created),w.details->>'description');
  update public.employee_central_work set state='APPLIED',revision=revision+1,updated_at=now(),
    history=history||jsonb_build_array(jsonb_build_object('action','APPLIED','at',now(),'by','Employee Central'))
    where id=w.id;
  return jsonb_build_object('ok',true,'id',w.id,'state','APPLIED');
end;
$$;
revoke all on function public.apply_employee_central_assignment(uuid,int,jsonb) from public,anon,authenticated;
grant execute on function public.apply_employee_central_assignment(uuid,int,jsonb) to service_role;
commit;
