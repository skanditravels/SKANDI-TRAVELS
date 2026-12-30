-- Run only on an isolated PostgreSQL fixture with the organization tables and staging change installed.
begin;
do $$
declare
  subject uuid := gen_random_uuid();
  author uuid := gen_random_uuid();
  reviewer uuid := gen_random_uuid();
  prior uuid := gen_random_uuid();
  work_id uuid;
  plan jsonb;
  result jsonb;
  today date := (now() at time zone 'UTC')::date;
begin
  if has_table_privilege('authenticated','public.employee_central_work','SELECT')
    or has_function_privilege('anon','public.apply_employee_central_assignment(uuid,int,jsonb)','EXECUTE')
    or has_function_privilege('authenticated','public.apply_employee_central_assignment(uuid,int,jsonb)','EXECUTE')
    then raise exception 'Unexpected client access'; end if;

  insert into public.agent_users(id,sk_id,company_code,active,base_code)
    values(subject,'AA1111','TEST',true,'OLD'),(author,'BB1111','TEST',true,'OLD'),(reviewer,'CC1111','TEST',true,'OLD');
  insert into public.org_job_roles(role_id,title,job_code,department_id,active,default_access_role,permission_preset_id)
    values('T_HOST','Test Host','T_HOST','TEST',true,'T_STAFF','T_BASIC');
  insert into public.org_bases(code,name,country_code,active) values('T_ARN','Test Airport','SE',true);
  insert into public.org_role_base_rules(role_id,base_code,active) values('T_HOST','T_ARN',true);
  insert into public.org_access_roles(access_role_code,preset_id,restricted,active) values('T_STAFF','T_BASIC',false,true);
  insert into public.org_permission_presets(preset_id,is_system_admin,active) values('T_BASIC',false,true);
  insert into public.hr_base_jurisdictions(base_code,country_code,active) values('T_ARN','SE',true);
  insert into public.hr_country_rules(country_code,employment_enabled,active) values('SE',true,true);
  insert into public.org_employee_assignments(id,agent_user_id,company_code,base_code,effective_from,active)
    values(prior,subject,'TEST','OLD',today-5,true);
  plan=jsonb_build_object('skId','AA1111','roleId','T_HOST','previousId',prior,'effectiveFrom',today,
    'jobCode','T_HOST','jobTitle','Test Host','departmentId','TEST','baseCode','T_ARN','baseName','Test Airport',
    'countryCode','SE','accessRole','T_STAFF','presetId','T_BASIC','managerId',null);
  insert into public.employee_central_work(company_code,kind,subject_id,author_id,reviewer_id,state,title,due_on,details,request_key)
    values('TEST','ASSIGNMENT',subject,author,reviewer,'SCHEDULED','Test transfer',today+1,
      jsonb_build_object('plan',plan||jsonb_build_object('effectiveFrom',today+1)),'test_assignment_1') returning id into work_id;
  begin
    perform public.apply_employee_central_assignment(work_id,1,plan||jsonb_build_object('effectiveFrom',today+1));
    raise exception 'Future transfer activated early';
  exception when raise_exception then if sqlerrm<>'EC_REQUEST_STALE' then raise; end if; end;
  update public.employee_central_work set due_on=today,details=jsonb_build_object('plan',plan) where id=work_id;
  begin
    perform public.apply_employee_central_assignment(work_id,2,plan);
    raise exception 'Stale transfer activated';
  exception when raise_exception then if sqlerrm<>'EC_REQUEST_STALE' then raise; end if; end;
  update public.org_role_base_rules set active=false where role_id='T_HOST';
  begin
    perform public.apply_employee_central_assignment(work_id,1,plan);
    raise exception 'Ineligible position activated';
  exception when raise_exception then if sqlerrm<>'EC_CATALOG_CHANGED' then raise; end if; end;
  if not exists(select 1 from public.org_employee_assignments where id=prior and active and effective_to is null)
     or exists(select 1 from public.agent_users where id=subject and base_code<>'OLD')
     then raise exception 'Rejected transfer changed the current record'; end if;
  update public.org_role_base_rules set active=true where role_id='T_HOST';
  result=public.apply_employee_central_assignment(work_id,1,plan);
  if result->>'state' is distinct from 'APPLIED'
     or (select count(*) from public.org_employee_assignments where agent_user_id=subject and active)<>1
     or not exists(select 1 from public.org_employee_assignments where id=prior and not active and effective_to=today-1)
     or not exists(select 1 from public.agent_users where id=subject and base_code='T_ARN' and permission_preset='T_BASIC')
     or not exists(select 1 from public.org_assignment_audit where agent_user_id=subject and actor_agent_user_id=reviewer)
     or not exists(select 1 from public.employee_central_work where id=work_id and revision=2 and state='APPLIED')
     then raise exception 'Transfer, access, timeline or audit incomplete'; end if;
  begin
    perform public.apply_employee_central_assignment(work_id,1,plan);
    raise exception 'Transfer ran twice';
  exception when raise_exception then if sqlerrm<>'EC_REQUEST_STALE' then raise; end if; end;
end;
$$;
rollback;
