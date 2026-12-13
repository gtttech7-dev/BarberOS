begin;
set local lock_timeout='2s';
set local statement_timeout='30s';

-- Preserve DATE columns and legacy finance semantics. This flag distinguishes a
-- paid expense whose payment date is also its financial reference (no due date).
alter table public.tenant_expenses add column due_is_reference boolean not null default false;

create function private.rc15_expense_date_guard() returns trigger language plpgsql security definer set search_path='' as $$
declare tz text; begin
 if tg_op='UPDATE' and new.paid_on is not distinct from old.paid_on and new.due_on is not distinct from old.due_on and new.due_is_reference is not distinct from old.due_is_reference then return new;end if;
 select b.timezone into tz from public.barbershops b where b.id=new.unit_id;
 if new.paid_on is not null and new.paid_on>(now() at time zone tz)::date then raise exception 'future_payment_date' using errcode='22023';end if;
 if new.due_is_reference and (new.paid_on is null or new.due_on<>new.paid_on) then raise exception 'invalid_expense_reference' using errcode='22023';end if;
 return new;
end $$;
revoke all on function private.rc15_expense_date_guard() from public,anon,authenticated;
create trigger rc15_expense_date_guard before insert or update of paid_on,due_on,due_is_reference on public.tenant_expenses for each row execute function private.rc15_expense_date_guard();

-- Keep the old public RPC and underlying ledger. A request replay may not create
-- a second expense, or silently change the first request's financial values.
create function private.rc15_expense(action text,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=(p->>'unit_id')::uuid;o uuid;tz text;today date;payment date;due date;state text;reference_only boolean;rid uuid;prior public.tenant_expenses;output jsonb;ident uuid;normalized jsonb;
begin
 if auth.uid() is null or not private.ready_actor() or private.is_admin() then raise exception 'forbidden' using errcode='42501';end if;
 select b.organization_id,b.timezone into o,tz from public.barbershops b where b.id=u and b.status='active';
 if o is null or not private.has_unit(o,u) or not private.owner_of(o) or not private.has_permission(o,u,'finance.view') or not private.has_permission(o,u,'finance.cost') then raise exception 'forbidden' using errcode='42501';end if;
 today:=(now() at time zone tz)::date;
 if action='expense' then
  state:=coalesce(nullif(p->>'payment_state',''),case when nullif(p->>'paid_on','') is null then 'pending' else 'paid' end);
  if state not in ('paid','pending') then raise exception 'invalid_expense_state' using errcode='22023';end if;
  if state='pending' and (nullif(p->>'paid_on','') is not null or nullif(p->>'payment_method','') is not null) then raise exception 'payment_not_recorded' using errcode='22023';end if;
  payment:=case when state='paid' then coalesce(nullif(p->>'paid_on','')::date,today) end;
  due:=nullif(p->>'due_on','')::date;
  reference_only:=coalesce((p->>'due_is_reference')::boolean,false) or due is null;
  if state='pending' and due is null then raise exception 'pending_expense_requires_due_date' using errcode='22023';end if;
  due:=coalesce(due,payment);
  if payment>today or (reference_only and (payment is null or due<>payment)) then raise exception 'invalid_expense_reference' using errcode='22023';end if;
  rid:=(p->>'request_id')::uuid;if rid is null then raise exception 'invalid_request' using errcode='22023';end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(rid::text,15));
  select * into prior from public.tenant_expenses e where e.request_id=rid for update;
  if found then
   if prior.unit_id<>u or prior.actor_id<>auth.uid() or prior.description is distinct from p->>'description' or prior.category is distinct from coalesce(p->>'category','Outros') or prior.amount_cents is distinct from (p->>'amount_cents')::bigint or prior.due_on is distinct from due or prior.paid_on is distinct from payment or prior.payment_method is distinct from nullif(p->>'payment_method','') or prior.due_is_reference is distinct from reference_only then raise exception 'idempotency_conflict' using errcode='23505';end if;
   return jsonb_build_object('id',prior.id);
  end if;
  normalized:=p||jsonb_build_object('due_on',due,'paid_on',payment);
  output:=private.rc12_finance(action,normalized);ident:=(output->>'id')::uuid;
  if reference_only then update public.tenant_expenses set due_is_reference=true where id=ident and unit_id=u;end if;
  return output;
 elsif action='expense_pay' then
  payment:=nullif(p->>'paid_on','')::date;if payment is null or payment>today then raise exception 'future_payment_date' using errcode='22023';end if;
  ident:=(p->>'id')::uuid;
  select * into prior from public.tenant_expenses e where e.id=ident and e.unit_id=u for update;
  if not found then raise exception 'not_found' using errcode='PT404';end if;
  if prior.paid_on is not null then
   if prior.paid_on=payment and prior.payment_method is not distinct from nullif(p->>'payment_method','') then return jsonb_build_object('id',prior.id);end if;
   raise exception 'invalid_expense' using errcode='22023';
  end if;
  return private.rc12_finance(action,p);
 end if;
 raise exception 'invalid_action' using errcode='22023';
end $$;
revoke all on function private.rc15_expense(text,jsonb) from public,anon,authenticated;
grant execute on function private.rc15_expense(text,jsonb) to authenticated;
create or replace function public.barberos_finance_rc12(action text,p jsonb) returns jsonb language sql security invoker set search_path='' as $$
 select case when action in ('expense','expense_pay') then private.rc15_expense(action,p) else private.rc12_finance(action,p) end
$$;

-- Aggregations are requested only when the corresponding screen is opened.
-- No background job, second financial ledger, or new business writes are added.
create function private.rc15_commercial(action text,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=(p->>'unit_id')::uuid;shop public.barbershops;o uuid;tz text;today date;d1 date;d2 date;t1 timestamptz;t2 timestamptz;m uuid:=nullif(p->>'professional_id','')::uuid;period_key text;result jsonb;base jsonb;people jsonb;can_cost boolean;can_commission boolean;can_sales boolean;can_customers boolean;pg integer;begin
 if auth.uid() is null or not private.ready_actor() or private.is_admin() then raise exception 'forbidden' using errcode='42501';end if;
 select * into shop from public.barbershops b where b.id=u and b.status='active';o:=shop.organization_id;tz:=shop.timezone;
 if o is null or not private.has_unit(o,u) then raise exception 'forbidden' using errcode='42501';end if;
 today:=(now() at time zone tz)::date;

 if action='inventory_history' then
  if not private.has_permission(o,u,'inventory.view') then raise exception 'forbidden' using errcode='42501';end if;
  pg:=coalesce((p->>'page')::integer,0);if pg<0 or pg>10000 then raise exception 'invalid_page' using errcode='22023';end if;
  can_sales:=private.has_permission(o,u,'sales.view');can_customers:=can_sales and private.has_permission(o,u,'customers.view');
  with page_rows as materialized (
   select sm.* from public.tenant_stock_moves sm where sm.unit_id=u order by sm.created_at desc,sm.id limit 31 offset pg*30
  ), visible_rows as (
   select sm.id,sm.created_at,sm.delta,sm.reason,pr.name,pr.measure,coalesce(actor.display_name,'Responsável não disponível') actor_name,
    case when sm.reason ~* '^Venda [0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then 'Venda de produto'
     when sm.reason ~* '^Transferência ' then 'Transferência entre unidades'
     when sm.reason ~* '^Estoque inicial' then 'Estoque inicial'
     when sm.reason ~* '^Entrada' then 'Entrada de estoque'
     when sm.reason ~* '^Consumo' then 'Consumo interno'
     when sm.reason ~* '^(Perda|Avaria)' then 'Perda ou avaria'
     when sm.reason ~* '^Devolução' then 'Devolução'
     when sm.reason ~* '^Cancelamento.*venda' then 'Cancelamento de venda'
     when sm.reason ~* '^Ajuste' then 'Ajuste manual'
     when sm.delta>0 then 'Entrada de estoque' else 'Saída de estoque' end movement_label,
    case when can_sales then sa.id end sale_id,
    case when can_sales and rn.number is not null then 'B-'||lpad(rn.number::text,greatest(6,length(rn.number::text)),'0') end sale_reference,
    case when can_customers then nullif(trim(concat_ws(' ',customer.first_name,customer.last_name)),'') end customer_name
   from (select * from page_rows order by created_at desc,id limit 30) sm
   join public.tenant_products pr on pr.id=sm.product_id and pr.unit_id=u
   left join public.profiles actor on actor.id=sm.actor_id
   left join public.tenant_sales sa on sa.unit_id=u and sa.id=case when sm.reason ~* '^Venda [0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then substring(sm.reason from 7)::uuid end
    and exists(select 1 from public.tenant_sale_items si where si.sale_id=sa.id and si.product_id=sm.product_id and si.quantity=-sm.delta)
   left join public.tenant_checkouts checkout on checkout.unit_id=u and checkout.sale_id=sa.id
   left join private.rc123_receipt_numbers rn on rn.unit_id=u and rn.kind=case when checkout.id is null then 'sale' else 'checkout' end and rn.record_id=coalesce(checkout.id,sa.id)
   left join public.customers customer on can_customers and customer.unit_id=u and customer.id=sa.customer_id
  )
  select jsonb_build_object('moves',coalesce((select jsonb_agg(to_jsonb(v) order by v.created_at desc,v.id) from visible_rows v),'[]'),
   'has_more',(select count(*)>30 from page_rows),'page',pg,
   'products',case when private.has_permission(o,u,'inventory.manage') then coalesce((select jsonb_agg(jsonb_build_object('id',pr.id,'name',pr.name,'supplier_id',pr.supplier_id,'quantity',pr.quantity) order by pr.name) from public.tenant_products pr where pr.unit_id=u and pr.active),'[]') else '[]'::jsonb end,
   'suppliers',case when coalesce(p->>'section','moves')='all' and private.has_permission(o,u,'inventory.manage') then coalesce((select jsonb_agg(to_jsonb(s) order by s.name) from public.tenant_suppliers s where s.unit_id=u),'[]') else '[]'::jsonb end) into result;
  return result;
 end if;

 if action='daily_close' then
  if not private.has_permission(o,u,'finance.view') then raise exception 'forbidden' using errcode='42501';end if;
  d1:=coalesce(nullif(p->>'date','')::date,today);d2:=d1;t1:=d1::timestamp at time zone tz;t2:=(d1+1)::timestamp at time zone tz;
  can_cost:=private.has_permission(o,u,'finance.cost');can_commission:=private.has_permission(o,u,'commission.other');
  base:=private.workspace_command('finance_summary',jsonb_build_object('unit_id',u,'from',d1,'to',d1));
  with completed as materialized (
   select a.id,a.price_cents,a.covered_cents from public.appointments a left join public.attendances att on att.appointment_id=a.id
   where a.unit_id=u and a.status='completed' and coalesce(att.finished_at,a.starts_at)>=t1 and coalesce(att.finished_at,a.starts_at)<t2
  ), sales as materialized (
   select s.id,s.total_cents,s.discount_cents,s.origin,ms.sale_id is not null manual from public.tenant_sales s
   left join public.tenant_manual_sales ms on ms.sale_id=s.id
   where s.unit_id=u and s.created_at>=t1 and s.created_at<t2 and ms.cancelled_at is null
  ), appointment_receipts as (
   select r.appointment_id,sum(r.amount_cents) amount from public.tenant_receipts r join completed a on a.id=r.appointment_id where r.reversed_at is null group by r.appointment_id
  ), sale_receipts as (
   select r.sale_id,sum(r.amount_cents) amount from public.tenant_receipts r join sales s on s.id=r.sale_id where r.reversed_at is null group by r.sale_id
  ), service_total as (
   select count(*) completed_count,coalesce(sum(a.price_cents-a.covered_cents),0) services_cents,coalesce(sum(a.covered_cents),0) covered_cents,coalesce(sum(greatest(0,a.price_cents-a.covered_cents-coalesce(r.amount,0))),0) pending_cents from completed a left join appointment_receipts r on r.appointment_id=a.id
  ), sale_total as (
   select count(*) sales_count,coalesce(sum(s.total_cents) filter(where s.origin='pos' and not s.manual),0) products_cents,coalesce(sum(s.total_cents) filter(where s.origin='club'),0) club_cents,coalesce(sum(s.total_cents) filter(where s.manual),0) manual_sales_cents,coalesce(sum(s.total_cents),0) all_cents,coalesce(sum(s.discount_cents),0) discount_cents,coalesce(sum(greatest(0,s.total_cents-coalesce(r.amount,0))),0) pending_cents from sales s left join sale_receipts r on r.sale_id=s.id
  ), manual_total as (
   select coalesce(sum(mm.amount_cents) filter(where mm.classification='revenue'),0) revenue_cents,coalesce(sum(mm.amount_cents) filter(where mm.classification='supply' and mm.method='dinheiro'),0) supply_cents,coalesce(sum(mm.amount_cents) filter(where mm.classification='withdrawal' and mm.method='dinheiro'),0) withdrawal_cents from public.tenant_manual_movements mm where mm.unit_id=u and mm.created_at>=t1 and mm.created_at<t2
  ), sessions as (
   select s.id,s.opened_at,s.closed_at,s.initial_cents,s.counted_cents,case when s.closed_at is not null then s.expected_cents else s.initial_cents+coalesce((select sum(cm.amount_cents) from public.tenant_cash_moves cm where cm.session_id=s.id),0) end expected_cents
   from public.tenant_cash_sessions s where s.unit_id=u and s.opened_at<t2 and (s.closed_at is null or s.closed_at>=t1)
  )
  select jsonb_build_object('date',d1,'timezone',tz,'generated_at',now(),'cash_mode',shop.cash_mode,'cash_flow',base->'metrics','methods',base->'methods',
   'operations',jsonb_build_object('completed_count',a.completed_count,'sales_count',s.sales_count,'services_cents',a.services_cents,'covered_cents',a.covered_cents,'products_cents',s.products_cents,'club_cents',s.club_cents,'manual_sales_cents',s.manual_sales_cents,'manual_revenue_cents',mm.revenue_cents,'revenue_cents',a.services_cents+s.all_cents+mm.revenue_cents,'pending_cents',a.pending_cents+s.pending_cents,'discount_cents',s.discount_cents,
    'refunded_cents',(select coalesce(sum(r.amount_cents),0) from public.tenant_receipts r where r.unit_id=u and r.reversed_at>=t1 and r.reversed_at<t2),
    'cancelled_appointments',(select count(distinct h.appointment_id) from public.appointment_status_history h join public.appointments ap on ap.id=h.appointment_id where ap.unit_id=u and h.new_status='cancelled' and h.created_at>=t1 and h.created_at<t2),
    'cancelled_sales',(select count(*) from public.tenant_manual_sales ms where ms.unit_id=u and ms.cancelled_at>=t1 and ms.cancelled_at<t2),
    'commissions_generated_cents',case when can_commission then (select coalesce(sum(e.amount_cents),0) from public.tenant_commission_events e where e.unit_id=u and e.created_at>=t1 and e.created_at<t2) end,
    'supply_cents',mm.supply_cents+(select coalesce(sum(cm.amount_cents),0) from public.tenant_cash_moves cm where cm.unit_id=u and cm.kind='supply' and cm.created_at>=t1 and cm.created_at<t2),
    'withdrawal_cents',mm.withdrawal_cents+(select coalesce(-sum(cm.amount_cents),0) from public.tenant_cash_moves cm where cm.unit_id=u and cm.kind='withdrawal' and cm.created_at>=t1 and cm.created_at<t2)),
   'cash_sessions',coalesce((select jsonb_agg(to_jsonb(cs) order by cs.opened_at) from sessions cs),'[]')) into result
  from service_total a cross join sale_total s cross join manual_total mm;
  return result;
 end if;

 if action not in ('forecast','demand') or not private.has_permission(o,u,'reports.view') then raise exception 'forbidden' using errcode='42501';end if;
 if action='forecast' and not private.has_permission(o,u,'finance.view') then raise exception 'forbidden' using errcode='42501';end if;
 if m is not null and not exists(select 1 from public.memberships me where me.id=m and me.organization_id=o and (private.professional_ok(u,me.id) or exists(select 1 from public.appointments ap where ap.unit_id=u and ap.professional_id=me.id))) then raise exception 'invalid_professional' using errcode='22023';end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',me.id,'name',pr.display_name) order by pr.display_name),'[]') into people from public.memberships me join public.profiles pr on pr.id=me.user_id where me.organization_id=o and (private.professional_ok(u,me.id) or exists(select 1 from public.appointments ap where ap.unit_id=u and ap.professional_id=me.id));

 if action='forecast' then
  period_key:=coalesce(p->>'period','7');d1:=today;
  if period_key='today' then d2:=today;elsif period_key in ('7','15','30') then d2:=today+period_key::integer-1;elsif period_key='month' then d2:=(date_trunc('month',today::timestamp)+interval '1 month -1 day')::date;else raise exception 'invalid_period' using errcode='22023';end if;
  t1:=d1::timestamp at time zone tz;t2:=(d2+1)::timestamp at time zone tz;
  with candidates as materialized (
   select a.id,a.customer_id,a.starts_at,a.price_cents,a.covered_cents,(a.starts_at at time zone tz)::date date,exists(select 1 from public.appointment_services aps where aps.appointment_id=a.id) has_services
   from public.appointments a where a.unit_id=u and a.starts_at>=t1 and a.starts_at<t2 and a.ends_at>now() and a.status in ('scheduled','arrived','waiting','in_service') and (m is null or a.professional_id=m)
  ), receipts as (
   select r.appointment_id,sum(r.amount_cents) amount from public.tenant_receipts r join candidates a on a.id=r.appointment_id where r.reversed_at is null group by r.appointment_id
  ), loyalty as (
   select v.customer_id,sum(v.delta) visits from public.tenant_loyalty_visits v where v.unit_id=u and v.status='confirmed' group by v.customer_id
  ), values_by_appointment as (
   select a.id,a.date,a.has_services,case when a.has_services then greatest(0,a.price_cents-a.covered_cents) else 0 end projected,
    coalesce(r.amount,0) prepaid,case when a.has_services then greatest(0,a.price_cents-a.covered_cents-coalesce(r.amount,0)) else 0 end remaining,
    a.covered_cents=0 and a.customer_id is not null and (
     exists(select 1 from public.tenant_club_periods cp where cp.unit_id=u and cp.customer_id=a.customer_id and cp.cancelled_at is null and a.date>=cp.starts_on and a.date<cp.ends_on and exists(select 1 from public.appointment_services aps where aps.appointment_id=a.id and cp.snapshot->'service_ids' ? aps.service_id::text))
     or exists(select 1 from public.tenant_loyalty_programs lp join loyalty l on l.customer_id=a.customer_id where lp.unit_id=u and lp.enabled and l.visits>=lp.target_visits)
    ) benefit_uncertain from candidates a left join receipts r on r.appointment_id=a.id
  ), by_day as (
   select date,count(*) appointments,sum(projected) projected_cents,sum(prepaid) prepaid_cents,sum(remaining) remaining_cents from values_by_appointment group by date
  )
  select jsonb_build_object('from',d1,'to',d2,'timezone',tz,'generated_at',now(),'professionals',people,
   'metrics',(select jsonb_build_object('appointments',count(*),'projected_cents',coalesce(sum(projected),0),'prepaid_cents',coalesce(sum(prepaid),0),'remaining_cents',coalesce(sum(remaining),0),'today_cents',coalesce(sum(projected) filter(where date=today),0),'benefit_uncertain',count(*) filter(where benefit_uncertain),'missing_services',count(*) filter(where not has_services)) from values_by_appointment),
   'days',coalesce((select jsonb_agg(to_jsonb(d) order by d.date) from by_day d),'[]')) into result;
  return result;
 end if;

 d1:=nullif(p->>'from','')::date;d2:=nullif(p->>'to','')::date;
 if d1 is null or d2 is null or d2<d1 or d2-d1>366 then raise exception 'invalid_dates' using errcode='22023';end if;
 t1:=d1::timestamp at time zone tz;t2:=(d2+1)::timestamp at time zone tz;
 with selected as materialized (
  select a.status,a.ends_at,extract(dow from a.starts_at at time zone tz)::integer weekday,extract(hour from a.starts_at at time zone tz)::integer hour_of_day from public.appointments a where a.unit_id=u and a.starts_at>=t1 and a.starts_at<t2 and (m is null or a.professional_id=m)
 ), cells as (
  select weekday,hour_of_day as "hour",count(*) appointments,count(*) filter(where status='completed') completed,count(*) filter(where status='no_show') no_show,count(*) filter(where status='cancelled') cancelled from selected group by weekday,hour_of_day
 ), by_weekday as (
  select weekday,count(*) appointments,count(*) filter(where status='completed') completed,count(*) filter(where status='no_show') no_show,count(*) filter(where status='cancelled') cancelled from selected group by weekday
 )
 select jsonb_build_object('from',d1,'to',d2,'timezone',tz,'generated_at',now(),'professionals',people,'occupancy_percent',null,'occupancy_reason','Historical working hours are not versioned.',
  'metrics',(select jsonb_build_object('appointments',count(*),'completed',count(*) filter(where status='completed'),'no_show',count(*) filter(where status='no_show' and ends_at<=now()),'cancelled',count(*) filter(where status='cancelled'),'due_count',count(*) filter(where ends_at<=now())) from selected),
  'cells',coalesce((select jsonb_agg(to_jsonb(c) order by c.weekday,c."hour") from cells c),'[]'),
  'weekdays',coalesce((select jsonb_agg(to_jsonb(w) order by (w.weekday+6)%7) from by_weekday w),'[]')) into result;
 return result;
end $$;

create function public.barberos_rc15_commercial(action text,p jsonb) returns jsonb language sql security invoker set search_path='' as $$select private.rc15_commercial(action,p)$$;
revoke all on function private.rc15_commercial(text,jsonb),public.barberos_rc15_commercial(text,jsonb) from public,anon,authenticated;
grant execute on function private.rc15_commercial(text,jsonb),public.barberos_rc15_commercial(text,jsonb) to authenticated;

-- A receipt may be opened from inventory by sales.view; customer identity still
-- requires the independent customers.view capability (team receipts keep staff).
create function private.rc15_receipt_details(p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;u uuid:=(p->>'unit_id')::uuid;o uuid;begin
 result:=private.rc123_receipt_details(p);
 select b.organization_id into o from public.barbershops b where b.id=u;
 if p->>'kind'<>'team' and not private.has_permission(o,u,'customers.view') then result:=result||jsonb_build_object('customer',null);end if;
 return result;
end $$;
revoke all on function private.rc15_receipt_details(jsonb) from public,anon,authenticated;
grant execute on function private.rc15_receipt_details(jsonb) to authenticated;
revoke all on function private.rc123_receipt_details(jsonb) from public,anon,authenticated;
create or replace function public.barberos_receipt_details(p jsonb) returns jsonb language sql security invoker set search_path='' as $$select private.rc15_receipt_details(p)$$;

-- Used by the paginated, deterministic history order. Existing product index is retained.
create index tenant_stock_moves_unit_created_id on public.tenant_stock_moves(unit_id,created_at desc,id);
notify pgrst,'reload schema';
commit;
