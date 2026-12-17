-- Run ONLY on a disposable Supabase database with migrations applied. All fixtures rolled back.
begin;
insert into auth.users(id,aud,role,email,email_confirmed_at,created_at,updated_at) values
 ('10000000-0000-0000-0000-000000000001','authenticated','authenticated','owner-a@example.invalid',now(),now(),now()),
 ('10000000-0000-0000-0000-000000000002','authenticated','authenticated','manager-a@example.invalid',now(),now(),now()),
 ('10000000-0000-0000-0000-000000000003','authenticated','authenticated','barber-a@example.invalid',now(),now(),now()),
 ('10000000-0000-0000-0000-000000000004','authenticated','authenticated','reception-b@example.invalid',now(),now(),now()),
 ('10000000-0000-0000-0000-000000000005','authenticated','authenticated','admin@example.invalid',now(),now(),now()),
 ('10000000-0000-0000-0000-000000000006','authenticated','authenticated','owner-b@example.invalid',now(),now(),now());
insert into public.profiles(id,display_name) select id,email from auth.users where id::text like '10000000-0000-0000-0000-00000000000%';
insert into public.platform_admins(user_id) values('10000000-0000-0000-0000-000000000005');
insert into public.organizations(id,name,multiunit_enabled) values('30000000-0000-0000-0000-000000000001','Org A',true),('30000000-0000-0000-0000-000000000002','Org B',false);
insert into public.plans(id,name,months,price_cents,unit_limit,staff_limit) values('90000000-0000-0000-0000-000000000001','Fixture isolation',1,0,10,10);
insert into public.saas_subscriptions(organization_id,plan_id,months,price_cents,unit_limit,staff_limit,starts_on,due_on) select id,'90000000-0000-0000-0000-000000000001',1,0,10,10,current_date,current_date+30 from public.organizations where id::text like '30000000-0000-0000-0000-00000000000%';
insert into public.barbershops(id,organization_id,name,slug) values ('40000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001','A1','test-a1'),('40000000-0000-0000-0000-000000000002','30000000-0000-0000-0000-000000000001','A2','test-a2'),('40000000-0000-0000-0000-000000000003','30000000-0000-0000-0000-000000000002','B1','test-b1');
insert into public.memberships(id,organization_id,user_id,role) values
 ('50000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','owner'),
 ('50000000-0000-0000-0000-000000000002','30000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000002','manager'),
 ('50000000-0000-0000-0000-000000000003','30000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000003','barber'),
 ('50000000-0000-0000-0000-000000000004','30000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000004','receptionist'),
 ('50000000-0000-0000-0000-000000000006','30000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000006','owner');
insert into public.unit_memberships(organization_id,membership_id,unit_id) values
 ('30000000-0000-0000-0000-000000000001','50000000-0000-0000-0000-000000000002','40000000-0000-0000-0000-000000000001'),
 ('30000000-0000-0000-0000-000000000001','50000000-0000-0000-0000-000000000003','40000000-0000-0000-0000-000000000001'),
 ('30000000-0000-0000-0000-000000000001','50000000-0000-0000-0000-000000000003','40000000-0000-0000-0000-000000000002'),
 ('30000000-0000-0000-0000-000000000002','50000000-0000-0000-0000-000000000004','40000000-0000-0000-0000-000000000003');
insert into public.permission_overrides(organization_id,membership_id,unit_id,permission,allowed) values('30000000-0000-0000-0000-000000000001','50000000-0000-0000-0000-000000000003',null,'payments.receive',true),('30000000-0000-0000-0000-000000000001','50000000-0000-0000-0000-000000000003','40000000-0000-0000-0000-000000000002','payments.receive',false);
insert into auth.sessions(id,user_id,created_at,updated_at) select ('20000000-0000-0000-0000-'||right(id::text,12))::uuid,id,now(),now() from auth.users where id::text like '10000000-0000-0000-0000-00000000000%';
-- Operational exclusion and commercial limits. Fixtures are rolled back.
do $$ declare a uuid; st timestamptz:=date_trunc('hour',now())+interval '1 day'; o uuid:='30000000-0000-0000-0000-000000000001'; u1 uuid:='40000000-0000-0000-0000-000000000001'; u2 uuid:='40000000-0000-0000-0000-000000000002'; m uuid:='50000000-0000-0000-0000-000000000003'; m2 uuid:='50000000-0000-0000-0000-000000000002'; begin
 update public.saas_subscriptions set unit_limit=2 where organization_id=o;
 begin insert into public.barbershops(organization_id,name,slug) values(o,'Excesso','test-excess');raise exception 'limit bypass';exception when check_violation then null;end;
 insert into public.appointments(organization_id,unit_id,professional_id,starts_at,ends_at,price_cents,origin,request_id) values(o,u1,m,st,st+interval '30 minutes',1000,'internal',gen_random_uuid()) returning id into a;
 begin insert into public.appointments(organization_id,unit_id,professional_id,starts_at,ends_at,price_cents,origin,request_id) values(o,u2,m,st,st+interval '30 minutes',1000,'internal',gen_random_uuid());raise exception 'cross-unit overlap accepted';exception when exclusion_violation then null;end;
 insert into public.appointments(organization_id,unit_id,professional_id,starts_at,ends_at,price_cents,origin,request_id) values(o,u1,m2,st,st+interval '30 minutes',1000,'internal',gen_random_uuid());
 begin insert into public.blocked_times(unit_id,professional_id,starts_at,ends_at,kind) values(u2,m,st,st+interval '30 minutes','bloqueio');raise exception 'block overlap accepted';exception when exclusion_violation then null;end;
 update public.appointments set status='cancelled' where id=a;
 insert into public.appointments(organization_id,unit_id,professional_id,starts_at,ends_at,price_cents,origin,request_id) values(o,u2,m,st,st+interval '30 minutes',1000,'internal',gen_random_uuid());
end $$;
-- Assert database constraints as privileged setup role.
do $$ begin
 begin insert into public.unit_memberships(organization_id,membership_id,unit_id) values('30000000-0000-0000-0000-000000000001','50000000-0000-0000-0000-000000000002','40000000-0000-0000-0000-000000000003');raise exception 'cross-org accepted'; exception when foreign_key_violation then null; end;
 begin insert into public.platform_admins(user_id) values('10000000-0000-0000-0000-000000000001');raise exception 'tenant promoted';exception when raise_exception then if sqlerrm<>'identity_already_member' then raise;end if;end;
end $$;
-- A movimentação aceita o cliente da própria unidade, inclusive ao repetir a requisição.
insert into public.customers(id,organization_id,unit_id,first_name,phone) values
 ('71000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000001','Cliente A1','62990000001'),
 ('71000000-0000-0000-0000-000000000002','30000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000002','Cliente A2','62990000002');
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"10000000-0000-0000-0000-000000000001","role":"authenticated","session_id":"20000000-0000-0000-0000-000000000001"}',true);
do $cash$
declare
  payload jsonb := jsonb_build_object('unit_id','40000000-0000-0000-0000-000000000001',
    'request_id',gen_random_uuid(),'direction','in','method','pix','amount_cents',1234);
  movement jsonb;
  legal_status jsonb := public.barberos_legal('status','{}'::jsonb);
begin
  if (legal_status->>'required')::boolean then
    perform public.barberos_legal('accept', jsonb_build_object('terms',true,'privacy',true,'cookies',true,'document_ids',
      (select jsonb_agg(v->'id') from jsonb_array_elements(legal_status->'documents') v)));
  end if;
  movement := public.barberos_finance('manual_add', payload);
  if movement->>'id' is null or movement is distinct from public.barberos_finance('manual_add',payload) then
    raise exception 'A repetição da entrada deve retornar a mesma movimentação';
  end if;
  payload := payload || jsonb_build_object('request_id',gen_random_uuid(),'customer_id','71000000-0000-0000-0000-000000000001');
  if (public.barberos_finance('manual_add',payload)->>'id') is null then
    raise exception 'Movimentação com cliente da unidade sem identificador';
  end if;
  begin
    perform public.barberos_finance('manual_add',payload || jsonb_build_object('request_id',gen_random_uuid(),'customer_id','71000000-0000-0000-0000-000000000002'));
    raise exception 'Cliente de outra unidade aceito no caixa';
  exception when check_violation then
    if sqlerrm <> 'invalid_customer' then raise; end if;
  end;
end
$cash$;
do $$ begin
 if (select count(*) from public.organizations)<>1 or (select count(*) from public.barbershops)<>2 then raise exception 'owner isolation'; end if;
 if not private.has_permission('30000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000002','finance.profit') then raise exception 'owner denied'; end if;
 if private.has_permission('30000000-0000-0000-0000-000000000002','40000000-0000-0000-0000-000000000003','finance.profit') then raise exception 'cross tenant access'; end if;
 begin update public.memberships set role='owner';raise exception 'write allowed';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claims','{"sub":"10000000-0000-0000-0000-000000000002","role":"authenticated","session_id":"20000000-0000-0000-0000-000000000002"}',true);
do $$ begin
 if (select count(*) from public.barbershops)<>1 or (select count(*) from public.memberships)<>1 then raise exception 'manager scope'; end if;
 if private.has_permission('30000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000001','finance.profit') then raise exception 'manager sensitive access';end if;
end $$;
select set_config('request.jwt.claims','{"sub":"10000000-0000-0000-0000-000000000003","role":"authenticated","session_id":"20000000-0000-0000-0000-000000000003"}',true);
do $$ begin
 if (select count(*) from public.barbershops)<>2 then raise exception 'barber multiunit';end if;
 if not private.has_permission('30000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000001','payments.receive') or private.has_permission('30000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000002','payments.receive') then raise exception 'override precedence';end if;
end $$;
select set_config('request.jwt.claims','{"sub":"10000000-0000-0000-0000-000000000004","role":"authenticated","session_id":"20000000-0000-0000-0000-000000000004"}',true);
do $$ begin if (select count(*) from public.barbershops)<>1 or exists(select 1 from public.barbershops where slug='test-a1') then raise exception 'reception scope';end if;end $$;
select set_config('request.jwt.claims','{"sub":"10000000-0000-0000-0000-000000000005","role":"authenticated","session_id":"20000000-0000-0000-0000-000000000005"}',true);
do $$ begin if (select count(*) from public.platform_admins)<>1 or exists(select 1 from public.organizations) or exists(select 1 from public.barbershops) then raise exception 'admin crossed into tenant';end if;end $$;
reset role;
-- Administrative password reset and confirmed email changes invalidate old sessions.
update auth.users set encrypted_password='test-only-invalid-hash' where id='10000000-0000-0000-0000-000000000003';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"10000000-0000-0000-0000-000000000003","role":"authenticated","session_id":"20000000-0000-0000-0000-000000000003"}',true);
do $$ begin if private.live_session() or exists(select 1 from public.barbershops) then raise exception 'old credential session accepted';end if;end $$;
reset role;
insert into auth.sessions(id,user_id,created_at,updated_at) values('20000000-0000-0000-0000-000000000013','10000000-0000-0000-0000-000000000003',clock_timestamp(),clock_timestamp());
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"10000000-0000-0000-0000-000000000003","role":"authenticated","session_id":"20000000-0000-0000-0000-000000000013"}',true);
do $$ begin if not private.live_session() or (select count(*) from public.barbershops)<>2 then raise exception 'new credential session denied';end if;end $$;
reset role;
update auth.users set email='barber-new@example.invalid' where id='10000000-0000-0000-0000-000000000003';
set local role authenticated;
do $$ begin if private.live_session() then raise exception 'old email session accepted';end if;end $$;
reset role;
update auth.users set banned_until=now()+interval '1 hour' where id='10000000-0000-0000-0000-000000000004';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"10000000-0000-0000-0000-000000000004","role":"authenticated","session_id":"20000000-0000-0000-0000-000000000004"}',true);
do $$ begin if private.live_session() or exists(select 1 from public.barbershops) then raise exception 'banned user accessible';end if;end $$;
reset role;
update auth.sessions set not_after=now()-interval '1 second' where id='20000000-0000-0000-0000-000000000006';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"10000000-0000-0000-0000-000000000006","role":"authenticated","session_id":"20000000-0000-0000-0000-000000000006"}',true);
do $$ begin if private.live_session() or exists(select 1 from public.organizations) then raise exception 'expired session accessible';end if;end $$;
reset role;
update public.unit_memberships set status='suspended' where membership_id='50000000-0000-0000-0000-000000000002';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"10000000-0000-0000-0000-000000000002","role":"authenticated","session_id":"20000000-0000-0000-0000-000000000002"}',true);
do $$ begin if exists(select 1 from public.barbershops) or private.has_permission('30000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000001','agenda.view') then raise exception 'suspended unit membership accessible';end if;end $$;
reset role;
-- Simulate an unrelated permissive storage policy; restrictive rule must still deny this bucket.
insert into storage.objects(bucket_id,name) values('barberos-media','isolation-test-only.txt');
create policy barberos_test_permissive on storage.objects for select to authenticated using(true);
grant select on storage.objects to authenticated;
set local role authenticated;
do $$ begin if exists(select 1 from storage.objects where bucket_id='barberos-media') then raise exception 'private media exposed';end if;end $$;
reset role;
delete from auth.sessions where id='20000000-0000-0000-0000-000000000002';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"10000000-0000-0000-0000-000000000002","role":"authenticated","session_id":"20000000-0000-0000-0000-000000000002"}',true);
do $$ begin if exists(select 1 from public.profiles) or exists(select 1 from public.barbershops) then raise exception 'revoked session accessible';end if;end $$;
reset role;
update public.organizations set status='suspended' where id='30000000-0000-0000-0000-000000000001';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"10000000-0000-0000-0000-000000000001","role":"authenticated","session_id":"20000000-0000-0000-0000-000000000001"}',true);
do $$ begin if exists(select 1 from public.organizations) or exists(select 1 from public.memberships) then raise exception 'suspended org accessible';end if;end $$;
reset role;
set local role anon;
do $$ begin begin perform 1 from public.organizations;raise exception 'anon select allowed';exception when insufficient_privilege then null;end;end $$;
reset role;
rollback;
select 'RLS assertions completed' as result;
