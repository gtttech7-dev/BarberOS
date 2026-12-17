begin;
-- Salaries are organization-wide and paid only through the primary unit. Commissions remain unit-scoped.
create table public.tenant_salary_months(
 organization_id uuid not null references public.organizations(id),professional_id uuid not null references public.memberships(id),month_start date not null check(extract(day from month_start)=1),salary_cents bigint check(salary_cents>=0),created_at timestamptz not null default now(),primary key(organization_id,professional_id,month_start));
create table public.tenant_team_payments(
 request_id uuid primary key,organization_id uuid not null,unit_id uuid not null references public.barbershops(id),professional_id uuid not null references public.memberships(id),month_start date not null,salary_cents bigint not null check(salary_cents>=0),commission_cents bigint not null check(commission_cents>=0),expense_id uuid unique references public.tenant_expenses(id),payout_id uuid unique references public.tenant_commission_payouts(id),paid_on date not null,method text not null check(method in ('pix','dinheiro','credito','debito','transferencia')),notes text not null default '',actor_id uuid not null references public.profiles(id),payload jsonb not null,created_at timestamptz not null default now(),foreign key(organization_id,professional_id,month_start) references public.tenant_salary_months(organization_id,professional_id,month_start),check(salary_cents+commission_cents>0));
alter table public.tenant_salary_months enable row level security;
alter table public.tenant_team_payments enable row level security;
revoke all on public.tenant_salary_months,public.tenant_team_payments from public,anon,authenticated;
create function private.team_payment(action text,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=(p->>'unit_id')::uuid; o uuid; tz text; current_month date; mo date; target uuid; s bigint; c bigint; due bigint; rid uuid; paid date; method_value text; note_value text; ex uuid; po uuid; old public.tenant_team_payments; snap public.tenant_salary_months; primary_unit boolean; result jsonb; expense_row public.tenant_expenses; existing_expense uuid;
begin
 if not private.ready_actor() or private.is_admin() or auth.uid() is null then raise exception 'forbidden' using errcode='42501';end if;
 select organization_id,timezone,is_primary into o,tz,primary_unit from public.barbershops where id=u and status='active';
 if o is null or not private.owner_of(o) or not private.has_permission(o,u,'finance.cost') or not private.has_permission(o,u,'commission.other') then raise exception 'forbidden' using errcode='42501';end if;
 current_month:=date_trunc('month',now() at time zone tz)::date;mo:=(p->>'month_start')::date;
 if mo is null or extract(day from mo)<>1 or mo>current_month then raise exception 'invalid_dates' using errcode='22023';end if;
 if action='team_pay_list' then
  return jsonb_build_object('primary',primary_unit,'staff',coalesce((select jsonb_agg(to_jsonb(x)) from (select m.id,pr.display_name name,m.status,case when sm.professional_id is not null then sm.salary_cents when mo=current_month and m.status='active' then coalesce(cs.salary_cents,0) end salary_cents,coalesce((select sum(t.salary_cents) from public.tenant_team_payments t where t.organization_id=o and t.professional_id=m.id and t.month_start=mo),0) salary_paid_cents,coalesce((select sum(e.amount_cents) from public.tenant_commission_events e where e.unit_id=u and e.professional_id=m.id),0)-coalesce((select sum(c1.amount_cents) from public.tenant_commission_payouts c1 where c1.unit_id=u and c1.professional_id=m.id),0) commission_pending_cents,coalesce((select sum(c1.amount_cents) from public.tenant_commission_payouts c1 where c1.unit_id=u and c1.professional_id=m.id and (c1.paid_at at time zone tz)::date>=mo and (c1.paid_at at time zone tz)::date<(mo+interval '1 month')::date),0) commission_paid_cents from public.memberships m join public.profiles pr on pr.id=m.user_id left join public.staff_commission_settings cs on cs.membership_id=m.id left join public.tenant_salary_months sm on sm.organization_id=o and sm.professional_id=m.id and sm.month_start=mo where m.organization_id=o and m.role<>'owner' and (m.status='active' or sm.professional_id is not null or exists(select 1 from public.tenant_commission_events e where e.unit_id=u and e.professional_id=m.id)) order by pr.display_name limit 200) x),'[]'),'history',coalesce((select jsonb_agg(to_jsonb(x)) from (select t.paid_on,t.salary_cents,t.commission_cents,t.method,t.notes,pr.display_name name from public.tenant_team_payments t join public.memberships m on m.id=t.professional_id join public.profiles pr on pr.id=m.user_id where t.unit_id=u and t.month_start=mo order by t.created_at desc limit 200) x),'[]'));
 end if;
 if action<>'team_pay_save' then raise exception 'invalid_action' using errcode='22023';end if;
 rid:=(p->>'request_id')::uuid;target:=(p->>'professional_id')::uuid;s:=coalesce((p->>'salary_cents')::bigint,0);c:=coalesce((p->>'commission_cents')::bigint,0);paid:=(p->>'paid_on')::date;method_value:=p->>'method';note_value:=coalesce(p->>'notes','');
 if rid is null or target is null or s<0 or c<0 or s+c<=0 or s>1000000000 or c>1000000000 or paid is null or paid>(now() at time zone tz)::date or method_value is null or method_value not in ('pix','dinheiro','credito','debito','transferencia') or length(note_value)>500 then raise exception 'invalid_payment_details' using errcode='22023';end if;
 if s>0 and not primary_unit then raise exception 'salary_primary_unit' using errcode='23514';end if;
 perform 1 from public.organizations where id=o for update;
 perform 1 from public.barbershops where id=u for update;
 select * into old from public.tenant_team_payments where request_id=rid;
 if found then if old.organization_id<>o or old.unit_id<>u or old.actor_id<>auth.uid() or old.payload is distinct from p then raise exception 'idempotency_conflict' using errcode='23505';end if;return jsonb_build_object('id',rid);end if;
 if not exists(select 1 from public.memberships m where m.id=target and m.organization_id=o and m.role<>'owner') then raise exception 'forbidden' using errcode='42501';end if;
 select * into snap from public.tenant_salary_months where organization_id=o and professional_id=target and month_start=mo;
 if not found then
  if s>0 and (mo<>current_month or not exists(select 1 from public.memberships m where m.id=target and m.status='active')) then raise exception 'salary_reference_missing' using errcode='23514';end if;
  -- Historical months without recorded salaries are never inferred from current remuneration.
  insert into public.tenant_salary_months(organization_id,professional_id,month_start,salary_cents) values(o,target,mo,case when mo=current_month then coalesce((select salary_cents from public.staff_commission_settings where membership_id=target),0) else null end) returning * into snap;
 end if;
 select snap.salary_cents-coalesce(sum(t.salary_cents),0) into due from public.tenant_team_payments t where t.organization_id=o and t.professional_id=target and t.month_start=mo;
 if s>0 and (due is null or s>due) then raise exception 'invalid_amount' using errcode='23514';end if;
 existing_expense:=nullif(p->>'existing_expense_id','')::uuid;
 if existing_expense is not null and s=0 then raise exception 'invalid_amount' using errcode='23514';end if;
 if s>0 then
  -- The salary expense is the only expense created. The commission payout already participates in the financial summary.
  if existing_expense is not null then
   select * into expense_row from public.tenant_expenses where id=existing_expense and unit_id=u for update;
   if not found or expense_row.amount_cents<>s or date_trunc('month',expense_row.due_on)::date<>mo or (expense_row.paid_on is not null and expense_row.paid_on<>paid) or exists(select 1 from public.tenant_team_payments t where t.expense_id=existing_expense) then raise exception 'invalid_salary_expense' using errcode='23514';end if;
   update public.tenant_expenses set paid_on=paid where id=existing_expense;ex:=existing_expense;
  else
   insert into public.tenant_expenses(unit_id,request_id,description,category,amount_cents,due_on,paid_on,actor_id) values(u,gen_random_uuid(),'Pagamento salarial · '||to_char(mo,'MM/YYYY'),'Equipe — salário',s,mo,paid,auth.uid()) returning id into ex;
  end if;
 end if;
 if c>0 then
  result:=private.commission_command('pay',jsonb_build_object('unit_id',u,'professional_id',target,'request_id',gen_random_uuid(),'amount_cents',c,'paid_on',paid,'method',method_value,'notes',note_value));po:=(result->>'id')::uuid;
 end if;
 insert into public.tenant_team_payments(request_id,organization_id,unit_id,professional_id,month_start,salary_cents,commission_cents,expense_id,payout_id,paid_on,method,notes,actor_id,payload) values(rid,o,u,target,mo,s,c,ex,po,paid,method_value,note_value,auth.uid(),p);
 perform private.audit(o,u,'finance.team_payment');return jsonb_build_object('id',rid,'expense_id',ex,'payout_id',po);
end $$;
revoke all on function private.team_payment(text,jsonb) from public,anon,authenticated;
grant execute on function private.team_payment(text,jsonb) to authenticated;
create or replace function public.barberos_finance(action text,p jsonb) returns jsonb language sql security invoker set search_path='' as $$select case when action in ('team_pay_list','team_pay_save') then private.team_payment(action,p) else private.finance_command(action,p) end$$;
do $patch$ declare ddl text; old_text text:=$old$if action in ('staff_edit','staff_reset') then select * into target$old$; new_text text:=$new$if action='staff_edit' then
   perform 1 from public.organizations where id=o for update;
   insert into public.tenant_salary_months(organization_id,professional_id,month_start,salary_cents)
    select o,sm.membership_id,date_trunc('month',now() at time zone coalesce((select timezone from public.barbershops where organization_id=o and is_primary),'America/Sao_Paulo'))::date,sm.salary_cents from public.staff_commission_settings sm join public.memberships mx on mx.id=sm.membership_id where sm.membership_id=m and mx.organization_id=o and mx.role<>'owner' on conflict do nothing;
  end if;
  if action in ('staff_edit','staff_reset') then select * into target$new$;begin
 ddl:=pg_get_functiondef('private.admin_command(text,jsonb)'::regprocedure);if strpos(ddl,old_text)=0 then raise exception 'salary_snapshot_patch_missing';end if;execute replace(ddl,old_text,new_text);end $patch$;
commit;
