-- RC15.1 incremental correction. Apply only once, after comparing the live RC15 schema.
-- No destructive reset, no old migration replay. Current cash sessions are used for refunds.
begin;
set local lock_timeout='3s';
set local statement_timeout='45s';

-- F04: preserve planned times; existing attendance timestamps record actual execution.
alter table public.barbershops add column no_show_grace_minutes integer not null default 0 check(no_show_grace_minutes between 0 and 120);
do $patch$ declare ddl text; a text; b text; begin
 ddl:=pg_get_functiondef('private.oper_command(text,jsonb)'::regprocedure);
 a:=$a$'open_weekdays',b.open_weekdays)$a$;b:=$b$'open_weekdays',b.open_weekdays,'no_show_grace_minutes',b.no_show_grace_minutes)$b$;
 if strpos(ddl,a)=0 then raise exception 'rc151_catalog_anchor';end if;ddl:=replace(ddl,a,b);
 a:=$a$closing_time=(p->>'closing_time')::time,open_weekdays=$a$;b:=$b$closing_time=(p->>'closing_time')::time,no_show_grace_minutes=coalesce(nullif(p->>'no_show_grace_minutes','')::int,no_show_grace_minutes),open_weekdays=$b$;
 if strpos(ddl,a)=0 then raise exception 'rc151_hours_anchor';end if;ddl:=replace(ddl,a,b);
 a:=$a$else target:=p->>'status';if not (($a$;b:=$b$else target:=p->>'status';
 if target='no_show' and clock_timestamp()<a.starts_at+make_interval(mins=>b.no_show_grace_minutes) then raise exception 'no_show_too_early' using errcode='23514';end if;
 if target in ('in_service','completed') and clock_timestamp()<a.starts_at-interval '15 minutes' and coalesce((p->>'early_confirmed')::boolean,false) is not true then raise exception 'early_confirmation_required' using errcode='23514';end if;
 if not (($b$;
 if strpos(ddl,a)=0 then raise exception 'rc151_status_anchor';end if;execute replace(ddl,a,b);
end $patch$;

-- F08: regular calendar is the intersection of unit and professional hours.
create or replace function private.effective_hours(u uuid,m uuid) returns table(weekday integer,starts time,ends time) language sql stable set search_path='' as $$
 select h.weekday,greatest(h.starts,b.opening_time),least(h.ends,b.closing_time)
 from public.working_hours h join public.barbershops b on b.id=h.unit_id
 where h.unit_id=u and h.professional_id=m and h.weekday=any(b.open_weekdays) and greatest(h.starts,b.opening_time)<least(h.ends,b.closing_time)
 union all
 select d,b.opening_time,b.closing_time from public.barbershops b cross join lateral unnest(b.open_weekdays) d
 where b.id=u and not exists(select 1 from public.working_hours h where h.unit_id=u and h.professional_id=m)
$$;
create or replace function private.slot_state(u uuid,m uuid,st timestamptz,en timestamptz,ignore_id uuid default null) returns text language plpgsql stable set search_path='' as $$
declare b public.barbershops;l1 timestamp;l2 timestamp;special boolean;begin
 select * into b from public.barbershops where id=u;
 if b.id is null or not private.professional_ok(u,m) then return 'unavailable';end if;
 if en<=st or private.exception_blocked(u,m,st,en) then return 'blocked';end if;
 l1:=st at time zone b.timezone;l2:=en at time zone b.timezone;
 if l1::date<>l2::date then return 'outside';end if;
 special:=exists(select 1 from private.operating_exceptions e where e.unit_id=u and e.cancelled_at is null and e.kind='special' and private.exception_day(e,l1::date) and l1::time>=e.start_time and l2::time<=e.end_time);
 if not special and (not (extract(dow from l1)::int=any(b.open_weekdays)) or l1::time<b.opening_time or l2::time>b.closing_time) then return 'outside';end if;
 if exists(select 1 from public.working_hours h where h.unit_id=u and h.professional_id=m) and not exists(select 1 from public.working_hours h where h.unit_id=u and h.professional_id=m and h.weekday=extract(dow from l1)::int and h.starts<=l1::time and h.ends>=l2::time) then return 'outside';end if;
 if exists(select 1 from public.professional_occupancies occ where occ.professional_id=m and occ.period&&tstzrange(st,en,'[)') and occ.appointment_id is distinct from ignore_id and occ.block_id is null) then return 'occupied';end if;
 if exists(select 1 from public.professional_occupancies occ where occ.professional_id=m and occ.block_id is not null and occ.period&&tstzrange(st,en,'[)')) then return 'blocked';end if;
 return 'free';end $$;

-- F06: count every scheduled-day record, with a separate breakdown. One aggregate scan.
do $patch$ declare ddl text; a text:=$a$jsonb_build_object('agendamentos_hoje',(select count(*) from public.appointments a where a.unit_id=u and (not own_only or a.professional_id=m) and (a.starts_at at time zone tz)::date=d and a.status not in ('cancelled','no_show')),'cortes_hoje',(select count(*) from public.appointments a where a.unit_id=u and (not own_only or a.professional_id=m) and a.status='completed' and (a.starts_at at time zone tz)::date=d),'cortes_mes',$a$; b text:=$b$(select jsonb_build_object('agendamentos_hoje',count(*),'agendamentos_pendentes',count(*) filter(where a.status in ('scheduled','arrived','waiting','in_service')),'agendamentos_cancelados',count(*) filter(where a.status='cancelled'),'agendamentos_faltas',count(*) filter(where a.status='no_show'),'cortes_hoje',count(*) filter(where a.status='completed')) from public.appointments a where a.unit_id=u and (not own_only or a.professional_id=m) and a.starts_at>=d::timestamp at time zone tz and a.starts_at<(d+1)::timestamp at time zone tz)||jsonb_build_object('cortes_mes',$b$;begin
 ddl:=pg_get_functiondef('private.home_dashboard(text,jsonb)'::regprocedure);if strpos(ddl,a)=0 then raise exception 'rc151_dashboard_anchor';end if;execute replace(ddl,a,b);
end $patch$;

-- F05: restore the original integrated club path, not the disabled automatic loyalty path.
-- Unit lock, payment validation, service limits, coverage and usage/commission links already exist.
do $patch$ declare ddl text; a text; begin
 ddl:=replace(pg_get_functiondef('private.benefits_command(text,jsonb)'::regprocedure),chr(13),'');
 a:=$a$elsif action='club_use' then
  raise exception 'manual_benefit_only' using errcode='23514';$a$;
 if strpos(ddl,a)=0 then raise exception 'rc151_club_anchor';end if;ddl:=replace(ddl,a,$b$elsif action='club_use' then$b$);
 a:=$a$cp.id,cp.customer_id,cp.snapshot,cp.ends_on$a$;if strpos(ddl,a)=0 then raise exception 'rc151_club_options_anchor';end if;
 execute replace(ddl,a,$b$cp.id,cp.customer_id,cp.snapshot,cp.starts_on,cp.ends_on$b$);
 ddl:=pg_get_functiondef('private.checkout_command(text,jsonb)'::regprocedure);a:=$a$a.professional_id,a.starts_at,a.price_cents,$a$;
 if strpos(ddl,a)=0 then raise exception 'rc151_checkout_catalog_anchor';end if;execute replace(ddl,a,$b$a.professional_id,a.starts_at,a.ends_at,a.price_cents,$b$);
 -- Allow explicitly reversing a club benefit after all receipt reversals; keep the old loyalty rule.
 ddl:=pg_get_functiondef('private.rc6_reverse_benefit(text,jsonb)'::regprocedure);
 a:=$a$ap.covered_cents<>cu.covered_cents or exists(select 1 from public.tenant_receipts where appointment_id=ap.id)$a$;
 if strpos(ddl,a)=0 then raise exception 'rc151_reverse_anchor';end if;
 execute replace(ddl,a,$b$ap.covered_cents<>cu.covered_cents or exists(select 1 from public.tenant_receipts where appointment_id=ap.id and reversed_at is null)$b$);
end $patch$;

-- F07: recover only the caller's own committed checkout by the original request identifier.
create function private.rc151_checkout_status(p jsonb) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare u uuid:=(p->>'unit_id')::uuid;rid uuid:=(p->>'request_id')::uuid;o uuid;r public.tenant_checkout_v3_requests;begin
 if auth.uid() is null or not private.ready_actor() or private.is_admin() or rid is null then raise exception 'forbidden' using errcode='42501';end if;
 select organization_id into o from public.barbershops where id=u and status='active';
 if o is null or not private.has_unit(o,u) or not private.has_permission(o,u,'sales.manage') then raise exception 'forbidden' using errcode='42501';end if;
 select * into r from public.tenant_checkout_v3_requests where unit_id=u and request_id=rid and actor_id=auth.uid();
 return case when found then jsonb_build_object('found',true,'result',r.result) else jsonb_build_object('found',false) end;
end $$;
revoke all on function private.rc151_checkout_status(jsonb) from public,anon,authenticated;
grant execute on function private.rc151_checkout_status(jsonb) to authenticated;
create or replace function public.barberos_checkout(action text,p jsonb) returns jsonb language sql security invoker set search_path='' as $$select case when action='status' then private.rc151_checkout_status(p) else private.checkout_v3(action,p) end$$;

-- F02: explicit cancellation of product sales. Retain receipt and item history;
-- close the receivable without rewriting past cash sessions. If cash cannot be
-- returned in the active session, fail atomically. A linked service is separate.
alter table public.tenant_sales add column cancelled_at timestamptz,add column cancelled_by uuid references public.profiles(id),add column cancellation_reason text,add column original_total_cents bigint;
alter table public.tenant_sales add constraint rc151_sale_cancel_consistency check((cancelled_at is null and cancelled_by is null and cancellation_reason is null and original_total_cents is null) or (cancelled_at is not null and cancelled_by is not null and cancellation_reason is not null and original_total_cents is not null and length(trim(cancellation_reason)) between 1 and 300 and original_total_cents>=0 and total_cents=0));
create function private.rc151_sale_cancel(p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=(p->>'unit_id')::uuid;sid uuid:=(p->>'sale_id')::uuid;o uuid;s public.tenant_sales;rr record;it record;reason text:=trim(p->>'reason');begin
 if auth.uid() is null or not private.ready_actor() or private.is_admin() or sid is null or coalesce(length(reason),0) not between 1 and 300 then raise exception 'invalid_cancel' using errcode='22023';end if;
 select organization_id into o from public.barbershops where id=u and status='active' for update;
 if o is null or not private.has_unit(o,u) or not private.owner_of(o) or not private.has_permission(o,u,'sales.manage') or not private.has_permission(o,u,'payments.refund') then raise exception 'forbidden' using errcode='42501';end if;
 select * into s from public.tenant_sales where id=sid and unit_id=u and origin='pos' for update;
 if not found or not exists(select 1 from public.tenant_sale_items where sale_id=sid) then raise exception 'not_found' using errcode='PT404';end if;
 if s.cancelled_at is not null then return jsonb_build_object('id',sid,'cancelled',true,'already_cancelled',true);end if;
 for rr in select id from public.tenant_receipts where sale_id=sid and unit_id=u and reversed_at is null order by id for update loop
  perform private.finance_command('refund',jsonb_build_object('unit_id',u,'id',rr.id,'reason',reason));
 end loop;
 if exists(select 1 from public.tenant_receipts where sale_id=sid and unit_id=u and reversed_at is null) then raise exception 'receipt_reversal_incomplete';end if;
 if coalesce((select sum(amount_cents) from public.tenant_commission_events where sale_id=sid and unit_id=u),0)<>0 then raise exception 'commission_reversal_incomplete';end if;
 for it in select product_id,quantity from public.tenant_sale_items where sale_id=sid order by product_id loop
  update public.tenant_products set quantity=quantity+it.quantity where id=it.product_id and unit_id=u;
  if not found then raise exception 'missing_product';end if;
  insert into public.tenant_stock_moves(unit_id,product_id,request_id,delta,reason,actor_id) values(u,it.product_id,gen_random_uuid(),it.quantity,'Cancelamento de venda — devolução ao estoque',auth.uid());
 end loop;
 update public.tenant_sales set original_total_cents=s.total_cents,total_cents=0,cancelled_at=clock_timestamp(),cancelled_by=auth.uid(),cancellation_reason=reason where id=sid and unit_id=u;
 perform private.audit(o,u,'pos.sale_cancel');return jsonb_build_object('id',sid,'cancelled',true,'already_cancelled',false);
end $$;
revoke all on function private.rc151_sale_cancel(jsonb) from public,anon,authenticated;
grant execute on function private.rc151_sale_cancel(jsonb) to authenticated;
create or replace function public.barberos_pos(action text,p jsonb) returns jsonb language sql security invoker set search_path='' as $$select case when action='sale_cancel' then private.rc151_sale_cancel(p) when action='checkout_history' then private.rc7_checkout_history(p) else private.pos_command(action,p) end$$;
-- Extend existing history projections without expanding their permission scopes.
do $patch$ declare ddl text;a text; begin
 ddl:=pg_get_functiondef('private.pos_command(text,jsonb)'::regprocedure);a:=$a$select sa.id,sa.created_at,sa.total_cents,sa.discount_cents,$a$;
 if strpos(ddl,a)=0 then raise exception 'rc151_pos_history_anchor';end if;
 execute replace(ddl,a,$b$select sa.id,sa.created_at,sa.total_cents,sa.discount_cents,sa.original_total_cents,sa.cancelled_at,$b$);
 ddl:=pg_get_functiondef('private.rc7_checkout_history(jsonb)'::regprocedure);a:=$a$select c.id,c.created_at,coalesce($a$;
 if strpos(ddl,a)=0 then raise exception 'rc151_checkout_history_anchor';end if;
 ddl:=replace(ddl,a,$b$select c.id,c.created_at,c.sale_id,s.cancelled_at sale_cancelled_at,coalesce($b$);
 a:=$a$least(coalesce(s.total_cents,0),coalesce((c.result->>'total_cents')::bigint,0))$a$;
 if strpos(ddl,a)=0 then raise exception 'rc151_checkout_total_anchor';end if;
 execute replace(ddl,a,$b$least(coalesce(s.original_total_cents,s.total_cents,0),coalesce((c.result->>'total_cents')::bigint,0))$b$);
 ddl:=pg_get_functiondef('private.rc123_receipt_details(jsonb)'::regprocedure);
 a:=$a$if k='sale' then created:=s.created_at;total:=s.total_cents;end if;$a$;
 if strpos(ddl,a)=0 then raise exception 'rc151_receipt_anchor';end if;
 ddl:=replace(ddl,a,$b$if k='sale' then created:=s.created_at;total:=coalesce(s.original_total_cents,s.total_cents);end if;
   if s.cancelled_at is not null and aid is null then cancelled:=true;end if;$b$);
 a:=$a$'prior_credit_cents',credit,'total_cents'$a$;if strpos(ddl,a)=0 then raise exception 'rc151_receipt_coverage_anchor';end if;
 execute replace(ddl,a,$b$'prior_credit_cents',credit,'covered_cents',coalesce(a.covered_cents,0),'products_cancelled',s.cancelled_at is not null,'total_cents'$b$);
end $patch$;
notify pgrst,'reload schema';
commit;
