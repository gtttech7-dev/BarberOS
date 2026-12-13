begin;
create index if not exists saas_payments_paid_idx on public.saas_payments(paid_at);
create index if not exists platform_expenses_paid_idx on public.platform_expenses(paid_on);
create index if not exists saas_invoices_due_idx on public.saas_invoices(due_on);
create index if not exists organizations_created_idx on public.organizations(created_at);
create function private.admin_insights(action text,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare d1 date; d2 date; o uuid; q text; pg integer; n integer; result jsonb; begin
 if not private.ready_actor() or not private.is_admin() then raise exception 'forbidden' using errcode='42501';end if;
 if action='admin_directory' then
  q:=left(trim(coalesce(p->>'search','')),120);pg:=greatest(0,least(100000,coalesce((p->>'page')::int,0)));n:=greatest(1,least(100,coalesce((p->>'size')::int,20)));
  with base as (select org.id,org.name,org.status,org.created_at,pr.display_name owner_name,pr.phone,au.email,s.plan_id,pl.name plan_name,s.due_on,s.status subscription_status,s.trial_until,s.unit_limit,s.staff_limit,
   (select count(*) from public.barbershops b where b.organization_id=org.id and b.status<>'archived') unit_count,(select count(*) from public.memberships mm where mm.organization_id=org.id and mm.role<>'owner' and mm.status<>'archived') staff_count
   from public.organizations org left join public.memberships m on m.organization_id=org.id and m.role='owner' left join public.profiles pr on pr.id=m.user_id left join auth.users au on au.id=m.user_id left join public.saas_subscriptions s on s.organization_id=org.id left join public.plans pl on pl.id=s.plan_id
   where (q='' or strpos(lower(concat_ws(' ',org.name,pr.display_name,pr.phone,au.email)),lower(q))>0) and (coalesce(p->>'status','')='' or org.status::text=p->>'status')),
  page as (select * from base order by case when p->>'sort'='recent' then created_at end desc,lower(name),id limit n offset pg*n)
  select jsonb_build_object('total',(select count(*) from base),'items',coalesce((select jsonb_agg(to_jsonb(page)) from page),'[]')) into result;return result;
 elsif action='admin_detail' then
  o:=(p->>'organization_id')::uuid;
  if not exists(select 1 from public.organizations where id=o) then raise exception 'invalid_organization' using errcode='22023';end if;
  return jsonb_build_object('organization',(select to_jsonb(org)||jsonb_build_object('owner_name',pr.display_name,'phone',pr.phone,'email',au.email) from public.organizations org left join public.memberships m on m.organization_id=org.id and m.role='owner' left join public.profiles pr on pr.id=m.user_id left join auth.users au on au.id=m.user_id where org.id=o),
   'units',coalesce((select jsonb_agg(to_jsonb(b) order by b.name) from public.barbershops b where b.organization_id=o),'[]'),
   'team',coalesce((select jsonb_agg(jsonb_build_object('id',m.id,'name',pr.display_name,'role',m.role,'status',m.status)) from public.memberships m join public.profiles pr on pr.id=m.user_id where m.organization_id=o and m.role<>'owner'),'[]'),
   'subscription',(select to_jsonb(s)||jsonb_build_object('plan_name',pl.name) from public.saas_subscriptions s join public.plans pl on pl.id=s.plan_id where s.organization_id=o),
   'invoices',coalesce((select jsonb_agg(to_jsonb(x)) from (select i.*,coalesce((select sum(pa.amount_cents) from public.saas_payments pa where pa.invoice_id=i.id),0) received_cents from public.saas_invoices i join public.saas_subscriptions s on s.id=i.subscription_id where s.organization_id=o order by i.due_on desc limit 200) x),'[]'),
   'history',coalesce((select jsonb_agg(to_jsonb(x)) from (select action,created_at from public.audit_events where organization_id=o order by created_at desc limit 100) x),'[]'));
 elsif action='dashboard_summary' then
  d1:=(p->>'from')::date;d2:=(p->>'to')::date;if d1 is null or d2 is null or d2<d1 or d2-d1>730 then raise exception 'invalid_dates' using errcode='22023';end if;
  with rec as (select (paid_at at time zone 'America/Sao_Paulo')::date as dt,sum(amount_cents) cents from public.saas_payments where paid_at >= (d1::timestamp at time zone 'America/Sao_Paulo') and paid_at < ((d2+1)::timestamp at time zone 'America/Sao_Paulo') group by 1),
  exp as (select paid_on dt,sum(amount_cents) cents from public.platform_expenses where paid_on between d1 and d2 group by 1),
  growth as (select (created_at at time zone 'America/Sao_Paulo')::date dt,count(*) n from public.organizations where created_at >= (d1::timestamp at time zone 'America/Sao_Paulo') and created_at < ((d2+1)::timestamp at time zone 'America/Sao_Paulo') group by 1),
  daily as (select g::date dt,coalesce(rec.cents,0) revenue,coalesce(exp.cents,0) expenses,coalesce(growth.n,0) new_orgs from generate_series(d1::timestamp,d2::timestamp,interval '1 day') g left join rec on rec.dt=g::date left join exp on exp.dt=g::date left join growth on growth.dt=g::date),
  debts as (select i.id,i.due_on,i.amount_cents-coalesce(sum(pa.amount_cents),0) remaining from public.saas_invoices i left join public.saas_payments pa on pa.invoice_id=i.id group by i.id),
  status as (select case when s.status='cancelled' then 'Cancelada' when s.trial_until>=current_date then 'Em teste' when s.due_on<current_date then 'Vencida' else 'Ativa' end label,count(*) n from public.saas_subscriptions s group by 1),
  plans as (select pl.name label,count(*) n from public.saas_subscriptions s join public.plans pl on pl.id=s.plan_id where s.status='active' group by pl.name)
  select jsonb_build_object('metrics',jsonb_build_object('owners',(select count(*) from public.memberships where role='owner'),'organizations',(select count(*) from public.organizations),'active',(select count(*) from public.organizations where status='active'),'suspended',(select count(*) from public.organizations where status='suspended'),'units',(select count(*) from public.barbershops where status<>'archived'),'staff',(select count(*) from public.memberships where role<>'owner' and status<>'archived'),'new_orgs',(select coalesce(sum(new_orgs),0) from daily),'received',(select coalesce(sum(revenue),0) from daily),'expenses',(select coalesce(sum(expenses),0) from daily),'mrr',(select coalesce(sum((price_cents-discount_cents)::numeric/months),0) from public.saas_subscriptions where status='active' and (trial_until is null or trial_until<current_date)),'pending',(select coalesce(sum(remaining),0) from debts where remaining>0),'overdue',(select coalesce(sum(remaining),0) from debts where remaining>0 and due_on<current_date)),
  'series',coalesce((select jsonb_agg(to_jsonb(daily) order by dt) from daily),'[]'),'status',coalesce((select jsonb_agg(to_jsonb(status)) from status),'[]'),'plans',coalesce((select jsonb_agg(to_jsonb(plans)) from plans),'[]'),
  'alerts',coalesce((select jsonb_agg(to_jsonb(x)) from (select org.name,pr.phone,i.due_on,d.remaining from debts d join public.saas_invoices i on i.id=d.id join public.saas_subscriptions s on s.id=i.subscription_id join public.organizations org on org.id=s.organization_id left join public.memberships m on m.organization_id=org.id and m.role='owner' left join public.profiles pr on pr.id=m.user_id where d.remaining>0 and i.due_on<=current_date+7 order by i.due_on limit 50) x),'[]'),
  'history',coalesce((select jsonb_agg(to_jsonb(x)) from (select action,created_at from public.audit_events where actor_id in (select user_id from public.platform_admins) order by created_at desc limit 20) x),'[]')) into result;return result;
 else raise exception 'invalid_action' using errcode='22023';end if;
end $$;
create function public.barberos_admin_insights(action text,p jsonb) returns jsonb language sql security invoker set search_path='' as $$ select private.admin_insights(action,p) $$;
revoke all on function private.admin_insights(text,jsonb),public.barberos_admin_insights(text,jsonb) from public,anon,authenticated;
grant execute on function private.admin_insights(text,jsonb),public.barberos_admin_insights(text,jsonb) to authenticated;
commit;
