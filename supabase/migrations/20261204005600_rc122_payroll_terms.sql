begin;
-- Monthly payroll keeps the original monthly ledger. Weekly payroll uses separate obligations.
alter table public.staff_commission_settings add column if not exists pay_frequency text not null default 'monthly' check(pay_frequency in ('monthly','weekly'));
alter table public.staff_commission_settings add column if not exists pay_due_day integer not null default 5 check(pay_due_day between 0 and 31);
alter table public.staff_commission_settings add column if not exists weekly_salary_cents bigint not null default 0 check(weekly_salary_cents>=0);
create table if not exists public.tenant_salary_terms(
 membership_id uuid not null references public.memberships(id),starts_on date not null,ends_on date,frequency text not null check(frequency in ('monthly','weekly')),due_day integer not null,amount_cents bigint not null check(amount_cents>=0),cancelled boolean not null default false,
 primary key(membership_id,starts_on),check(ends_on is null or ends_on>starts_on),check((frequency='monthly' and due_day between 1 and 31) or (frequency='weekly' and due_day between 0 and 6)));
create table if not exists public.tenant_weekly_salary_due(
 membership_id uuid not null references public.memberships(id),due_on date not null,amount_cents bigint not null check(amount_cents>0),primary key(membership_id,due_on));
create table if not exists public.tenant_weekly_salary_payments(
 request_id uuid primary key,membership_id uuid not null,due_on date not null,unit_id uuid not null references public.barbershops(id),salary_cents bigint not null check(salary_cents>0),commission_cents bigint not null check(commission_cents>=0),expense_id uuid not null unique references public.tenant_expenses(id),commission_payment_id uuid unique references public.tenant_team_payments(request_id),paid_on date not null,method text not null,actor_id uuid not null references public.profiles(id),payload jsonb not null,
 foreign key(membership_id,due_on) references public.tenant_weekly_salary_due(membership_id,due_on));
alter table public.tenant_salary_terms enable row level security;
alter table public.tenant_weekly_salary_due enable row level security;
alter table public.tenant_weekly_salary_payments enable row level security;
revoke all on public.tenant_salary_terms,public.tenant_weekly_salary_due,public.tenant_weekly_salary_payments from public,anon,authenticated;
-- Wrapper ensures changes are effective in the next month for existing staff and never reprice old periods.
create or replace function private.rc122_staff_payroll(action text,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare o uuid:=(p->>'organization_id')::uuid;m uuid:=nullif(p->>'membership_id','')::uuid;f text:=p->>'pay_frequency';d int:=(p->>'pay_due_day')::int;amount bigint:=coalesce((p->>'salary_cents')::bigint,0);result jsonb;tz text;today date;effective date;old public.staff_commission_settings;changed boolean;was_active boolean;
begin
 if auth.uid() is null or not private.ready_actor() or not private.owner_of(o) or action not in ('staff_preflight','staff_create','staff_edit') then raise exception 'forbidden' using errcode='42501';end if;
 if f not in ('weekly','monthly') or f is null or d is null or (f='weekly' and d not between 0 and 6) or (f='monthly' and d not between 1 and 31) or amount not between 0 and 1000000000 then raise exception 'invalid_payroll_terms' using errcode='22023';end if;
 select coalesce((select timezone from public.barbershops where organization_id=o and is_primary),'America/Sao_Paulo') into tz;today:=(now() at time zone tz)::date;
 perform 1 from public.organizations where id=o for update;
 if action='staff_edit' then
  if not exists(select 1 from public.memberships where id=m and organization_id=o and role<>'owner') then raise exception 'forbidden' using errcode='42501';end if;
  select * into old from public.staff_commission_settings where membership_id=m;
  select status='active' into was_active from public.memberships where id=m;
  changed:=f is distinct from coalesce(old.pay_frequency,'monthly') or d is distinct from coalesce(old.pay_due_day,5) or amount is distinct from case when old.pay_frequency='weekly' then old.weekly_salary_cents else coalesce(old.salary_cents,0) end;
  effective:=(date_trunc('month',today)+interval '1 month')::date;
  if not was_active and p->>'status'='active' and f='weekly' then changed:=true;effective:=today+1;end if;
  if changed and p->>'status'='active' and (exists(select 1 from public.tenant_salary_terms t where t.membership_id=m and t.starts_on>today and not t.cancelled) or exists(select 1 from public.tenant_weekly_salary_due w where w.membership_id=m and w.due_on>=effective)) then raise exception 'payroll_future_reference' using errcode='23514';end if;
 else changed:=true;effective:=today;end if;
 if action='staff_edit' and p->>'status'<>'active' and changed then raise exception 'invalid_payroll_terms' using errcode='22023';end if;
 -- Existing monthly ledger must not accidentally treat the weekly amount as monthly salary.
 if f='weekly' then p:=p||jsonb_build_object('salary_cents',0);end if;
 if p?'initial_schedule' then result:=private.rc122_staff_initial_hours(action,p);else result:=private.admin_command(action,p);end if;
 if action='staff_preflight' then return result;end if;
 m:=(result->>'id')::uuid;
 if changed and (action='staff_create' or p->>'status'='active') then
  if action='staff_edit' and not exists(select 1 from public.tenant_salary_terms t where t.membership_id=m) then
   insert into public.tenant_salary_terms(membership_id,starts_on,ends_on,frequency,due_day,amount_cents) values(m,date_trunc('month',today)::date,effective,'monthly',case when old.pay_frequency='weekly' then 5 else coalesce(old.pay_due_day,5) end,coalesce(old.salary_cents,0)) on conflict do nothing;
  end if;
  update public.tenant_salary_terms set ends_on=effective where membership_id=m and ends_on is null and starts_on<effective and not cancelled;
  insert into public.tenant_salary_terms(membership_id,starts_on,frequency,due_day,amount_cents) values(m,effective,f,d,amount);
 end if;
 update public.staff_commission_settings set pay_frequency=f,pay_due_day=d,weekly_salary_cents=case when f='weekly' then amount else 0 end where membership_id=m;
 if action='staff_edit' and p->>'status'<>'active' then
  -- No deletion of earned or scheduled obligations; stop future generation after deactivation.
  update public.tenant_salary_terms set ends_on=greatest(starts_on+1,today+1) where membership_id=m and frequency='weekly' and starts_on<=today and (ends_on is null or ends_on>today+1);
  update public.tenant_salary_terms set cancelled=true where membership_id=m and frequency='weekly' and starts_on>today;
 end if;
 return result;
end $$;
create or replace function public.barberos_staff_payroll(action text,p jsonb) returns jsonb language sql security invoker set search_path='' as $$select private.rc122_staff_payroll(action,p)$$;
revoke all on function private.rc122_staff_payroll(text,jsonb),public.barberos_staff_payroll(text,jsonb) from public,anon,authenticated;
grant execute on function private.rc122_staff_payroll(text,jsonb),public.barberos_staff_payroll(text,jsonb) to authenticated;
-- Generate only due dates inside terms; unique key prevents repeated generation.
create or replace function private.rc122_payroll(action text,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=(p->>'unit_id')::uuid;o uuid;tz text;today date;horizon date;primary_unit boolean;target uuid;due_date date;paid date;salary bigint;comm bigint;rid uuid;ex uuid;cp uuid;method_value text;existing public.tenant_weekly_salary_payments;obligation public.tenant_weekly_salary_due;out jsonb;
begin
 if auth.uid() is null or not private.ready_actor() or private.is_admin() then raise exception 'forbidden' using errcode='42501';end if;
 select organization_id,timezone,is_primary,(now() at time zone timezone)::date+expense_notice_days into o,tz,primary_unit,horizon from public.barbershops where id=u and status='active';
 if o is null or not private.owner_of(o) or not private.has_unit(o,u) or not private.has_permission(o,u,'finance.cost') or not private.has_permission(o,u,'commission.other') then raise exception 'forbidden' using errcode='42501';end if;
 if not primary_unit then if action<>'list' then raise exception 'salary_primary_unit' using errcode='23514';end if;return jsonb_build_object('primary',false,'weekly','[]'::jsonb,'monthly','[]'::jsonb);end if;
 today:=(now() at time zone tz)::date;
 perform 1 from public.organizations where id=o for update;
 if action='list' then
  insert into public.tenant_weekly_salary_due(membership_id,due_on,amount_cents)
  select t.membership_id,g.dt,t.amount_cents from public.tenant_salary_terms t join public.memberships m on m.id=t.membership_id and m.organization_id=o
  cross join lateral (select x::date dt from generate_series(t.starts_on::timestamp,least(horizon,coalesce(t.ends_on-1,horizon))::timestamp,interval '1 day') x) g
  where t.frequency='weekly' and not t.cancelled and t.amount_cents>0 and (m.status='active' or (t.ends_on is not null and g.dt<=today and g.dt<t.ends_on)) and extract(dow from g.dt)=t.due_day
  on conflict(membership_id,due_on) do nothing;
  return jsonb_build_object('primary',true,'today',today,'horizon',horizon,
   'weekly',coalesce((select jsonb_agg(to_jsonb(x) order by x.due_on,x.name) from (select w.membership_id as professional_id,w.due_on,w.amount_cents salary_cents,pr.display_name name,coalesce((select sum(a.salary_cents) from public.tenant_weekly_salary_payments a where a.membership_id=w.membership_id and a.due_on=w.due_on),0) salary_paid_cents from public.tenant_weekly_salary_due w join public.memberships m on m.id=w.membership_id and m.organization_id=o join public.profiles pr on pr.id=m.user_id where w.due_on<=horizon order by w.due_on desc limit 500) x),'[]'),
   'monthly',coalesce((select jsonb_agg(to_jsonb(x) order by x.due_on,x.name) from (select m.id professional_id,pr.display_name name,ref.mo month_start,ref.amount salary_cents,(ref.mo+least(coalesce((select t.due_day from public.tenant_salary_terms t where t.membership_id=m.id and t.frequency='monthly' and not t.cancelled and t.starts_on<(ref.mo+interval '1 month')::date and (t.ends_on is null or t.ends_on>ref.mo) order by t.starts_on desc limit 1),5),extract(day from ref.mo+interval '1 month -1 day')::integer)-1)::date due_on,coalesce((select sum(a.salary_cents) from public.tenant_team_payments a where a.organization_id=o and a.professional_id=m.id and a.month_start=ref.mo),0) salary_paid_cents from public.memberships m join public.profiles pr on pr.id=m.user_id left join public.staff_commission_settings c on c.membership_id=m.id cross join lateral (select sm.month_start mo,sm.salary_cents amount from public.tenant_salary_months sm where sm.organization_id=o and sm.professional_id=m.id union all select date_trunc('month',today)::date,coalesce(c.salary_cents,0) where m.status='active' and not exists(select 1 from public.tenant_salary_months sm where sm.organization_id=o and sm.professional_id=m.id and sm.month_start=date_trunc('month',today)::date)) ref where m.organization_id=o and m.role<>'owner' and ref.amount>0) x where x.due_on<=horizon and x.salary_cents>x.salary_paid_cents),'[]'));
 end if;
 if action<>'weekly_pay' then raise exception 'invalid_action' using errcode='22023';end if;
 target:=(p->>'professional_id')::uuid;due_date:=(p->>'due_on')::date;paid:=(p->>'paid_on')::date;rid:=(p->>'request_id')::uuid;salary:=(p->>'salary_cents')::bigint;comm:=coalesce((p->>'commission_cents')::bigint,0);method_value:=p->>'method';
 if target is null or due_date is null or rid is null or paid is null or paid>today or salary is null or salary not between 1 and 1000000000 or comm not between 0 and 1000000000 or coalesce(method_value,'') not in ('pix','dinheiro','credito','debito','transferencia') then raise exception 'invalid_payment_details' using errcode='22023';end if;
 select * into existing from public.tenant_weekly_salary_payments where request_id=rid;
 if found then if existing.actor_id<>auth.uid() or existing.unit_id<>u or existing.payload is distinct from p then raise exception 'idempotency_conflict' using errcode='23505';end if;return jsonb_build_object('id',rid);end if;
 select w.* into obligation from public.tenant_weekly_salary_due w join public.memberships m on m.id=w.membership_id and m.organization_id=o where w.membership_id=target and w.due_on=due_date for update of w;
 if not found or salary>obligation.amount_cents-coalesce((select sum(a.salary_cents) from public.tenant_weekly_salary_payments a where a.membership_id=target and a.due_on=due_date),0) then raise exception 'invalid_amount' using errcode='23514';end if;
 insert into public.tenant_expenses(unit_id,request_id,description,category,amount_cents,due_on,paid_on,actor_id,payment_method) values(u,gen_random_uuid(),'Pagamento salarial semanal · '||to_char(due_date,'DD/MM/YYYY'),'Equipe — salário',salary,due_date,paid,auth.uid(),method_value) returning id into ex;
 if comm>0 then
  out:=private.team_payment('team_pay_save',jsonb_build_object('unit_id',u,'professional_id',target,'month_start',date_trunc('month',paid)::date,'request_id',gen_random_uuid(),'salary_cents',0,'commission_cents',comm,'paid_on',paid,'method',method_value,'notes','Pagamento semanal'));cp:=(out->>'id')::uuid;
 end if;
 insert into public.tenant_weekly_salary_payments values(rid,target,due_date,u,salary,comm,ex,cp,paid,method_value,auth.uid(),p);
 perform private.audit(o,u,'finance.weekly_salary');return jsonb_build_object('id',rid);
end $$;
create or replace function public.barberos_payroll_rc122(action text,p jsonb) returns jsonb language sql security invoker set search_path='' as $$select private.rc122_payroll(action,p)$$;
revoke all on function private.rc122_payroll(text,jsonb),public.barberos_payroll_rc122(text,jsonb) from public,anon,authenticated;
grant execute on function private.rc122_payroll(text,jsonb),public.barberos_payroll_rc122(text,jsonb) to authenticated;
commit;
