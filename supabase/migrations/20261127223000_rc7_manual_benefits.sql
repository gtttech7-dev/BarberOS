begin;
-- Manual events use the existing history ledgers, but are never attached to a sale or appointment.
alter table public.tenant_club_usage alter column appointment_id drop not null,add column request_id uuid;
alter table public.tenant_loyalty_redemptions alter column appointment_id drop not null,add column request_id uuid;
alter table public.tenant_loyalty_visits add column request_id uuid;
-- The original positive coverage constraint applies only to historical integrated redemptions.
do $$ declare n text; begin
 select conname into n from pg_constraint where conrelid='public.tenant_loyalty_redemptions'::regclass and contype='c' and pg_get_constraintdef(oid) like '%covered_cents > 0%';
 if n is null then raise exception 'legacy_coverage_constraint_missing';end if;
 execute format('alter table public.tenant_loyalty_redemptions drop constraint %I',n);
end $$;
alter table public.tenant_loyalty_redemptions add constraint rc7_loyalty_coverage check((appointment_id is not null and covered_cents>0) or (appointment_id is null and covered_cents=0 and request_id is not null));
alter table public.tenant_club_usage add constraint rc7_club_manual_event check(appointment_id is not null or (covered_cents=0 and request_id is not null));
create unique index rc7_club_request on public.tenant_club_usage(unit_id,request_id) where request_id is not null;
create unique index rc7_loyalty_request on public.tenant_loyalty_redemptions(unit_id,request_id) where request_id is not null;
create unique index rc7_visit_request on public.tenant_loyalty_visits(unit_id,request_id) where request_id is not null;
-- Disable automatic generation while preserving every previously recorded event and trigger.
create or replace function private.loyalty_on_complete() returns trigger language plpgsql set search_path='' as $$begin return new;end$$;
-- Direct-sale completion inserts a pending visit independently of the status trigger. Remove only that statement.
do $$ declare ddl text; anchor text:=$a$ if cid is not null and exists(select 1 from public.tenant_loyalty_programs p where p.unit_id=u and p.enabled and (cardinality(p.eligible_services)=0 or exists(select 1 from public.appointment_services s where s.appointment_id=aid and s.service_id=any(p.eligible_services)))) then insert into public.tenant_loyalty_visits(unit_id,customer_id,appointment_id,status) values(u,cid,aid,'pending') on conflict(appointment_id) do nothing;end if;$a$;begin
 ddl:=pg_get_functiondef('private.record_direct_service_sale(uuid,uuid,uuid,uuid,uuid[])'::regprocedure);
 if strpos(ddl,anchor)=0 then raise exception 'direct_sale_loyalty_patch_missing';end if;
 execute replace(ddl,anchor,' -- RC7: no automatic loyalty visits');
end $$;
-- Prevent outdated clients or direct RPC calls from invoking automatic coverage.
do $$ declare ddl text; anchor text:=$a$ elsif action='club_use' then$a$; anchor2 text:=$a$ elsif action in ('loyalty_eligible','loyalty_config','loyalty_redeem') then$a$;begin
 ddl:=pg_get_functiondef('private.benefits_command(text,jsonb)'::regprocedure);
 if strpos(ddl,anchor)=0 or strpos(ddl,anchor2)=0 then raise exception 'manual_benefits_patch_missing';end if;
 execute replace(replace(ddl,anchor,$b$ elsif action='club_use' then
  raise exception 'manual_benefit_only' using errcode='23514';$b$),anchor2,$b$ elsif action='loyalty_redeem' then raise exception 'manual_benefit_only' using errcode='23514';
 elsif action in ('loyalty_eligible','loyalty_config') then$b$);
end $$;
-- Also block the superseded club implementation, even if called from a trusted SQL context.
do $$ declare ddl text; begin
 ddl:=pg_get_functiondef('private.club_command(text,jsonb)'::regprocedure);
 if strpos(ddl,$old$ elsif action='use' then$old$)=0 then raise exception 'legacy_club_patch_missing';end if;
 execute replace(ddl,$old$ elsif action='use' then$old$,$new$ elsif action='use' then raise exception 'manual_benefit_only' using errcode='23514';$new$);
end $$;
create function private.rc7_manual_benefits(action text,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=(p->>'unit_id')::uuid; o uuid; tz text; rid uuid:=nullif(p->>'request_id','')::uuid; ident uuid:=nullif(p->>'id','')::uuid; cid uuid:=nullif(p->>'customer_id','')::uuid; pid uuid:=nullif(p->>'period_id','')::uuid; cp public.tenant_club_periods; cu public.tenant_club_usage; lr public.tenant_loyalty_redemptions; lv public.tenant_loyalty_visits; pr public.tenant_loyalty_programs; used bigint; services_used bigint; bal bigint; valid_bal bigint; delta_value integer; now_day date; reason_value text:=left(coalesce(nullif(trim(p->>'reason'),''),'Registro manual'),500); begin
 if auth.uid() is null or not private.ready_actor() or private.is_admin() then raise exception 'forbidden' using errcode='42501';end if;
 select organization_id,timezone into o,tz from public.barbershops where id=u and status='active';
 if o is null or not private.has_permission(o,u,case when action like 'club_%' then 'club.manage' else 'loyalty.manage' end) then raise exception 'forbidden' using errcode='42501';end if;
 if action='loyalty_manual_list' then
  select * into pr from public.tenant_loyalty_programs where unit_id=u;
  return jsonb_build_object('program',coalesce(to_jsonb(pr),'{}'),'customers',coalesce((select jsonb_agg(to_jsonb(x) order by x.name) from (
    select c.id,concat_ws(' ',c.first_name,c.last_name) name,case when private.has_permission(o,u,'customers.view') then c.phone end phone,
     greatest(0,least(b.total,b.valid)) visits,(pr.enabled and least(b.total,b.valid)>=pr.target_visits) eligible
    from public.customers c cross join lateral (select coalesce(sum(v.delta),0) total,coalesce(sum(v.delta) filter(where pr.validity_days is null or coalesce(v.confirmed_at,v.created_at)>=now()-make_interval(days=>pr.validity_days)),0) valid from public.tenant_loyalty_visits v where v.unit_id=u and v.customer_id=c.id and v.status='confirmed') b where c.unit_id=u and c.active order by c.first_name,c.id limit 300) x),'[]'),
   'redemptions',coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (select r.*,concat_ws(' ',c.first_name,c.last_name) customer_name from public.tenant_loyalty_redemptions r join public.customers c on c.id=r.customer_id and c.unit_id=u where r.unit_id=u order by r.created_at desc limit 200) x),'[]'));
 end if;
 -- Existing benefit, refund, receipt, and loyalty routines use this same unit lock.
 perform 1 from public.barbershops where id=u for update;
 if action in ('club_reverse','loyalty_reverse') then
  if not private.owner_of(o) then raise exception 'forbidden' using errcode='42501';end if;
  if action='club_reverse' then
   select * into cu from public.tenant_club_usage where id=ident and unit_id=u for update;
   if not found then raise exception 'not_found' using errcode='PT404';end if;
   if cu.appointment_id is not null then return private.rc6_reverse_benefit(action,p);end if;
   if cu.reversed_at is not null then return jsonb_build_object('ok',true);end if;
   update public.tenant_club_usage set reversed_at=now(),reversed_by=auth.uid(),reversal_reason=reason_value where id=ident;
  else
   select * into lr from public.tenant_loyalty_redemptions where id=ident and unit_id=u for update;
   if not found then raise exception 'not_found' using errcode='PT404';end if;
   if lr.appointment_id is not null then return private.rc6_reverse_benefit(action,p);end if;
   if lr.reversed_at is not null then return jsonb_build_object('ok',true);end if;
   select coalesce(sum(delta),0) into bal from public.tenant_loyalty_visits where unit_id=u and customer_id=lr.customer_id and status='confirmed';
   update public.tenant_loyalty_redemptions set reversed_at=now(),reversed_by=auth.uid(),reversal_reason=reason_value where id=ident;
   insert into public.tenant_loyalty_visits(unit_id,customer_id,delta,status,reason,actor_id,confirmed_at,balance_before,balance_after) values(u,lr.customer_id,lr.visits_used,'confirmed','Reversão de resgate manual',auth.uid(),lr.created_at,bal,bal+lr.visits_used);
  end if;
 elsif action='club_manual_use' then
  if rid is null or pid is null then raise exception 'invalid_request' using errcode='22023';end if;
  select * into cu from public.tenant_club_usage where unit_id=u and request_id=rid;
  if found then if cu.period_id<>pid then raise exception 'idempotency_conflict' using errcode='23505';end if;return jsonb_build_object('id',cu.id,'ok',true);end if;
  if not exists(select 1 from public.tenant_club_settings where unit_id=u and enabled) then raise exception 'disabled_module' using errcode='23514';end if;
  select * into cp from public.tenant_club_periods where id=pid and unit_id=u and cancelled_at is null for update;
  now_day:=(now() at time zone tz)::date;
  if cp.id is null or now_day<cp.starts_on or now_day>=cp.ends_on then raise exception 'invalid_use_time' using errcode='23514';end if;
  if (select coalesce(sum(amount_cents),0) from public.tenant_receipts where sale_id=cp.sale_id and unit_id=u and reversed_at is null)<(select total_cents from public.tenant_sales where id=cp.sale_id and unit_id=u) then raise exception 'unpaid_period' using errcode='23514';end if;
  select count(*),coalesce(sum(service_count),0) into used,services_used from public.tenant_club_usage where unit_id=u and period_id=pid and reversed_at is null;
  if (cp.snapshot->>'max_visits' is not null and used+1>(cp.snapshot->>'max_visits')::int) or (cp.snapshot->>'max_services' is not null and services_used+1>(cp.snapshot->>'max_services')::int) then raise exception 'usage_limit' using errcode='23514';end if;
  insert into public.tenant_club_usage(unit_id,period_id,service_count,covered_cents,actor_id,request_id) values(u,pid,1,0,auth.uid(),rid) returning id into ident;
 elsif action in ('loyalty_manual_visit','loyalty_manual_redeem') then
  if rid is null or cid is null or not exists(select 1 from public.customers where id=cid and unit_id=u and active) then raise exception 'invalid_customer' using errcode='22023';end if;
  if action='loyalty_manual_visit' then
   delta_value:=(p->>'delta')::integer;if delta_value is null or delta_value=0 or delta_value not between -100 and 100 then raise exception 'invalid_amount' using errcode='22023';end if;
   select * into lv from public.tenant_loyalty_visits where unit_id=u and request_id=rid;
   if found then if lv.customer_id<>cid or lv.delta<>delta_value then raise exception 'idempotency_conflict' using errcode='23505';end if;return jsonb_build_object('id',lv.id,'ok',true);end if;
  else
   select * into lr from public.tenant_loyalty_redemptions where unit_id=u and request_id=rid;
   if found then if lr.customer_id<>cid then raise exception 'idempotency_conflict' using errcode='23505';end if;return jsonb_build_object('id',lr.id,'ok',true);end if;
  end if;
  select * into pr from public.tenant_loyalty_programs where unit_id=u and enabled;if not found then raise exception 'disabled_module' using errcode='23514';end if;
  select coalesce(sum(delta),0),coalesce(sum(delta) filter(where pr.validity_days is null or coalesce(confirmed_at,created_at)>=now()-make_interval(days=>pr.validity_days)),0) into bal,valid_bal from public.tenant_loyalty_visits where unit_id=u and customer_id=cid and status='confirmed';
  if action='loyalty_manual_redeem' then
   if least(bal,valid_bal)<pr.target_visits then raise exception 'insufficient_visits' using errcode='23514';end if;
   delta_value:=-pr.target_visits;
   insert into public.tenant_loyalty_redemptions(unit_id,customer_id,visits_used,covered_cents,actor_id,request_id) values(u,cid,pr.target_visits,0,auth.uid(),rid) returning id into ident;
   insert into public.tenant_loyalty_visits(unit_id,customer_id,delta,status,reason,actor_id,confirmed_at,balance_before,balance_after) values(u,cid,delta_value,'confirmed','Resgate manual: '||pr.reward_description,auth.uid(),now(),bal,bal+delta_value);
  else
   if bal+delta_value<0 then raise exception 'negative_visits' using errcode='23514';end if;
   insert into public.tenant_loyalty_visits(unit_id,customer_id,delta,status,reason,actor_id,confirmed_at,balance_before,balance_after,request_id) values(u,cid,delta_value,'confirmed',reason_value,auth.uid(),now(),bal,bal+delta_value,rid) returning id into ident;
  end if;
 else raise exception 'invalid_action' using errcode='22023';end if;
 perform private.audit(o,u,'benefits.'||action);return jsonb_build_object('id',ident,'ok',true);
end $$;
revoke all on function private.rc7_manual_benefits(text,jsonb) from public,anon,authenticated;
grant execute on function private.rc7_manual_benefits(text,jsonb) to authenticated;
create or replace function public.barberos_benefits(action text,p jsonb) returns jsonb language sql security invoker set search_path='' as $$select case when action in ('club_manual_use','loyalty_manual_list','loyalty_manual_visit','loyalty_manual_redeem','club_reverse','loyalty_reverse') then private.rc7_manual_benefits(action,p) else private.benefits_command(action,p) end$$;
commit;
