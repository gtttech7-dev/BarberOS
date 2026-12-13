begin;
alter table public.profiles add column must_change_password boolean not null default false;
alter table public.barbershops add column address text not null default '', add column whatsapp text not null default '', add column grid_minutes integer not null default 15 check(grid_minutes in (15,30)), add column min_notice integer not null default 30 check(min_notice between 0 and 10080), add column cancel_notice integer not null default 60 check(cancel_notice between 0 and 10080), add column horizon_days integer not null default 30 check(horizon_days between 1 and 365);
create table public.plans(id uuid primary key default gen_random_uuid(),name text not null check(length(name) between 1 and 120),description text not null default '',months integer not null check(months in (1,3,12)),price_cents bigint not null check(price_cents between 0 and 100000000),unit_limit integer check(unit_limit>0),staff_limit integer check(staff_limit>=0),active boolean not null default true);
create table public.saas_subscriptions(id uuid primary key default gen_random_uuid(),organization_id uuid not null unique references public.organizations(id),plan_id uuid not null references public.plans(id),months integer not null check(months in (1,3,12)),price_cents bigint not null check(price_cents>=0),discount_cents bigint not null default 0 check(discount_cents>=0 and discount_cents<=price_cents),unit_limit integer check(unit_limit>0),staff_limit integer check(staff_limit>=0),starts_on date not null,trial_until date,due_on date not null,status text not null default 'active' check(status in ('active','cancelled')),check(due_on>=starts_on));
create table public.saas_invoices(id uuid primary key default gen_random_uuid(),subscription_id uuid not null references public.saas_subscriptions(id),due_on date not null,amount_cents bigint not null check(amount_cents>=0),unique(subscription_id,due_on));
create table public.saas_payments(id uuid primary key default gen_random_uuid(),invoice_id uuid not null references public.saas_invoices(id),amount_cents bigint not null check(amount_cents>0),paid_at timestamptz not null default now(),method text not null check(method in ('pix','dinheiro','cartao','transferencia','outro')),request_id uuid unique not null);
create table public.platform_expenses(id uuid primary key default gen_random_uuid(),description text not null check(length(description) between 1 and 300),amount_cents bigint not null check(amount_cents>0),paid_on date not null,category text not null default 'Outros');
create table public.platform_settings(singleton boolean primary key default true check(singleton),support_whatsapp text not null default '',alert_days integer not null default 7 check(alert_days between 0 and 90));
insert into public.platform_settings default values;
create table public.public_pages(unit_id uuid primary key references public.barbershops(id),draft jsonb not null default '{}',published jsonb,published_at timestamptz,check(jsonb_typeof(draft)='object'),check(published is null or jsonb_typeof(published)='object'));
create table public.staff_commission_settings(membership_id uuid primary key references public.memberships(id),percentage numeric(5,2) not null default 0 check(percentage between 0 and 100),fixed_cents bigint not null default 0 check(fixed_cents>=0),salary_cents bigint not null default 0 check(salary_cents>=0));
create table public.subscription_history(id uuid primary key default gen_random_uuid(),organization_id uuid not null references public.organizations(id),snapshot jsonb not null,created_at timestamptz not null default now());
-- No direct Data API privileges for these tables. All access through scoped RPC.
do $$ declare t text; begin foreach t in array array['plans','saas_subscriptions','saas_invoices','saas_payments','platform_expenses','platform_settings','public_pages','staff_commission_settings','subscription_history'] loop execute format('alter table public.%I enable row level security',t); execute format('revoke all on public.%I from public,anon,authenticated',t); end loop; end $$;
create function private.ready_actor() returns boolean language sql stable security definer set search_path='' as $$ select private.active_profile() and exists(select 1 from public.profiles where id=auth.uid() and not must_change_password) $$;
create function private.owner_of(o uuid) returns boolean language sql stable security definer set search_path='' as $$ select private.ready_actor() and exists(select 1 from public.memberships where id=private.member_id(o) and role='owner') $$;
create function private.assert_limit(o uuid,kind text) returns void language plpgsql set search_path='' as $$
declare lim integer; n bigint; begin
 perform 1 from public.organizations where id=o for update;
 if kind='unit' then select unit_limit into lim from public.saas_subscriptions where organization_id=o; select count(*) into n from public.barbershops where organization_id=o and status<>'archived';
 else select staff_limit into lim from public.saas_subscriptions where organization_id=o; select count(*) into n from public.memberships where organization_id=o and role<>'owner' and status<>'archived'; end if;
 if not exists(select 1 from public.saas_subscriptions where organization_id=o) then raise exception 'plan_required' using errcode='23514'; end if;
 if lim is not null and n>=lim then raise exception 'plan_limit' using errcode='23514'; end if;
end $$;
create function private.limit_trigger() returns trigger language plpgsql set search_path='' as $$ begin
 if new.status<>'archived' and (tg_op='INSERT' or old.status='archived') then
 if tg_table_name='barbershops' then perform private.assert_limit(new.organization_id,'unit');
 elsif new.role<>'owner' then perform private.assert_limit(new.organization_id,'staff'); end if;
 end if; return new; end $$;
create trigger unit_limit before insert or update of status on public.barbershops for each row execute function private.limit_trigger();
create trigger staff_limit before insert or update of status on public.memberships for each row execute function private.limit_trigger();
-- Existing Stage01 fixture requires a plan before adding additional units/staff.
create function private.audit(o uuid,u uuid,a text) returns void language sql set search_path='' as $$ insert into public.audit_events(organization_id,unit_id,actor_id,action) values(o,u,auth.uid(),a) $$;
create function private.admin_command(action text,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare a boolean:=private.is_admin(); o uuid:=nullif(p->>'organization_id','')::uuid; u uuid:=nullif(p->>'unit_id','')::uuid; m uuid:=nullif(p->>'membership_id','')::uuid; uid uuid; pl public.plans; sub public.saas_subscriptions; inv public.saas_invoices; target public.memberships; result jsonb; item jsonb; id_out uuid; pwflag boolean; r public.member_role; begin
 if not private.ready_actor() then raise exception 'forbidden' using errcode='42501'; end if;
 if action in ('support') then return (select to_jsonb(s) from public.platform_settings s); end if;
 if action='team_list' then
  if not private.owner_of(o) then raise exception 'forbidden' using errcode='42501'; end if;
  return coalesce((select jsonb_agg(to_jsonb(x)) from (select m1.id,m1.user_id,m1.role,m1.status,pr.display_name,pr.phone,au.email,coalesce((select jsonb_agg(um.unit_id) from public.unit_memberships um where um.membership_id=m1.id and um.status='active'),'[]') units,coalesce((select jsonb_agg(jsonb_build_object('permission',ov.permission,'allowed',ov.allowed,'unit_id',ov.unit_id)) from public.permission_overrides ov where ov.membership_id=m1.id),'[]') overrides,(select to_jsonb(cs) from public.staff_commission_settings cs where cs.membership_id=m1.id) commission from public.memberships m1 join public.profiles pr on pr.id=m1.user_id join auth.users au on au.id=m1.user_id where m1.organization_id=o order by pr.display_name limit 200) x),'[]');
 end if;
 if action in ('staff_preflight','staff_create','staff_edit','staff_reset') then
  if not private.owner_of(o) then raise exception 'forbidden' using errcode='42501'; end if;
  if action='staff_preflight' then perform private.assert_limit(o,'staff'); return '{}'::jsonb; end if;
  if action in ('staff_edit','staff_reset') then select * into target from public.memberships where id=m and organization_id=o and role<>'owner'; if not found then raise exception 'forbidden' using errcode='42501'; end if; if action='staff_reset' then perform private.audit(o,null,'staff.reset_requested'); return jsonb_build_object('user_id',target.user_id); end if; end if;
  r:=(p->>'role')::public.member_role; if r='owner' or r is null then raise exception 'invalid_role' using errcode='42501'; end if;
  if action='staff_create' then
   uid:=(p->>'user_id')::uuid;
   if not exists(select 1 from auth.users au where au.id=uid and au.email_confirmed_at is not null and au.raw_app_meta_data->>'barberos_provision_actor'=auth.uid()::text and au.raw_app_meta_data->>'barberos_provision_nonce'=p->>'nonce' and au.raw_app_meta_data->>'barberos_provision_kind'='staff_create' and au.raw_app_meta_data->>'barberos_provision_org'=o::text) then raise exception 'invalid_provision' using errcode='42501'; end if;
   insert into public.profiles(id,display_name,phone,must_change_password) values(uid,p->>'name',p->>'phone',coalesce((p->>'must_change_password')::boolean,true));
   insert into public.memberships(organization_id,user_id,role) values(o,uid,r) returning id into m;
  else
   update public.profiles set display_name=p->>'name',phone=p->>'phone' where id=target.user_id;
   update public.memberships set role=r,status=(p->>'status')::public.account_status where id=m;
  end if;
  update public.unit_memberships set status='archived' where membership_id=m;
  delete from public.permission_overrides where membership_id=m;
  for item in select value from jsonb_array_elements(coalesce(p->'units','[]')) loop
   u:=(item#>>'{}')::uuid;
   if not exists(select 1 from public.barbershops where id=u and organization_id=o and status='active') then raise exception 'invalid_unit' using errcode='42501'; end if;
   insert into public.unit_memberships(organization_id,membership_id,unit_id) values(o,m,u) on conflict(membership_id,unit_id) do update set status='active';
  end loop;
  for item in select value from jsonb_array_elements(coalesce(p->'overrides','[]')) loop insert into public.permission_overrides(organization_id,membership_id,unit_id,permission,allowed) values(o,m,nullif(item->>'unit_id','')::uuid,item->>'permission',(item->>'allowed')::boolean); end loop;
  insert into public.staff_commission_settings values(m,coalesce((p->>'percentage')::numeric,0),coalesce((p->>'fixed_cents')::bigint,0),coalesce((p->>'salary_cents')::bigint,0)) on conflict(membership_id) do update set percentage=excluded.percentage,fixed_cents=excluded.fixed_cents,salary_cents=excluded.salary_cents;
  perform private.audit(o,null,action); return jsonb_build_object('id',m);
 end if;
 if action='unit_settings' then
  if not private.owner_of(o) or not private.has_unit(o,u) then raise exception 'forbidden' using errcode='42501'; end if;
  update public.barbershops set grid_minutes=(p->>'grid_minutes')::int,min_notice=(p->>'min_notice')::int,cancel_notice=(p->>'cancel_notice')::int,horizon_days=(p->>'horizon_days')::int where id=u and organization_id=o;
  perform private.audit(o,u,action);return '{}'::jsonb;
 end if;
 if not a then raise exception 'forbidden' using errcode='42501'; end if;
 case action
 when 'admin_list' then
  return jsonb_build_object('organizations',coalesce((select jsonb_agg(to_jsonb(x)) from (select org.*,pr.display_name owner_name,pr.phone,au.email,m1.id membership_id,m1.user_id from public.organizations org left join public.memberships m1 on m1.organization_id=org.id and m1.role='owner' left join public.profiles pr on pr.id=m1.user_id left join auth.users au on au.id=pr.id order by org.name limit 200) x),'[]'),'units',coalesce((select jsonb_agg(to_jsonb(b) order by b.name) from (select * from public.barbershops limit 500) b),'[]'),'plans',coalesce((select jsonb_agg(to_jsonb(pl1) order by pl1.name) from public.plans pl1),'[]'),'subscriptions',coalesce((select jsonb_agg(to_jsonb(s)) from public.saas_subscriptions s),'[]'),'invoices',coalesce((select jsonb_agg(to_jsonb(x)) from (select i.*,coalesce((select sum(pa.amount_cents) from public.saas_payments pa where pa.invoice_id=i.id),0) received_cents from public.saas_invoices i order by due_on desc limit 500) x),'[]'),'expenses',coalesce((select jsonb_agg(to_jsonb(e)) from (select * from public.platform_expenses order by paid_on desc limit 200) e),'[]'),'settings',(select to_jsonb(s) from public.platform_settings s),'metrics',jsonb_build_object('owners',(select count(*) from public.memberships where role='owner'),'active_units',(select count(*) from public.barbershops where status='active'),'suspended_units',(select count(*) from public.barbershops where status='suspended'),'mrr_cents',(select coalesce(sum((price_cents-discount_cents)::numeric/months),0) from public.saas_subscriptions where status='active' and (trial_until is null or trial_until<current_date)),'received_cents',(select coalesce(sum(amount_cents),0) from public.saas_payments),'expenses_cents',(select coalesce(sum(amount_cents),0) from public.platform_expenses),'trials',(select count(*) from public.saas_subscriptions where trial_until>=current_date and status='active')));
 when 'owner_preflight' then return '{}'::jsonb;
 when 'owner_create' then
  uid:=(p->>'user_id')::uuid;
  if not exists(select 1 from auth.users au where au.id=uid and au.email_confirmed_at is not null and au.raw_app_meta_data->>'barberos_provision_actor'=auth.uid()::text and au.raw_app_meta_data->>'barberos_provision_nonce'=p->>'nonce' and au.raw_app_meta_data->>'barberos_provision_kind'='owner_create') then raise exception 'invalid_provision' using errcode='42501'; end if;
  insert into public.organizations(name) values(p->>'organization_name') returning id into o;
  insert into public.profiles(id,display_name,phone,must_change_password) values(uid,p->>'name',p->>'phone',coalesce((p->>'must_change_password')::boolean,true));
  insert into public.memberships(organization_id,user_id,role) values(o,uid,'owner');
  perform private.audit(o,null,action);return jsonb_build_object('id',o);
 when 'owner_edit' then
  update public.organizations set name=p->>'organization_name',status=(p->>'status')::public.account_status where id=o;
  update public.profiles set display_name=p->>'name',phone=p->>'phone' where id=(select user_id from public.memberships where organization_id=o and role='owner');
 when 'owner_reset' then
  select user_id into uid from public.memberships where organization_id=o and role='owner'; if uid is null then raise exception 'not_found' using errcode='22023'; end if; perform private.audit(o,null,'owner.reset_requested');return jsonb_build_object('user_id',uid);
 when 'unit_save' then
  if u is null then insert into public.barbershops(organization_id,name,slug,timezone,address,whatsapp) values(o,p->>'name',p->>'slug',p->>'timezone',coalesce(p->>'address',''),coalesce(p->>'whatsapp','')) returning id into u;
  else update public.barbershops set name=p->>'name',slug=p->>'slug',timezone=p->>'timezone',address=coalesce(p->>'address',''),whatsapp=coalesce(p->>'whatsapp',''),status=(p->>'status')::public.account_status where id=u and organization_id=o; if not found then raise exception 'not_found' using errcode='22023'; end if; end if;
 when 'plan_save' then
  id_out:=nullif(p->>'id','')::uuid;
  if id_out is null then insert into public.plans(name,description,months,price_cents,unit_limit,staff_limit,active) values(p->>'name',coalesce(p->>'description',''),(p->>'months')::int,(p->>'price_cents')::bigint,nullif(p->>'unit_limit','')::int,nullif(p->>'staff_limit','')::int,coalesce((p->>'active')::boolean,true));
  else update public.plans set name=p->>'name',description=coalesce(p->>'description',''),months=(p->>'months')::int,price_cents=(p->>'price_cents')::bigint,unit_limit=nullif(p->>'unit_limit','')::int,staff_limit=nullif(p->>'staff_limit','')::int,active=(p->>'active')::boolean where id=id_out; end if;
 when 'subscription_save' then
  perform 1 from public.organizations where id=o for update; if not found then raise exception 'not_found' using errcode='22023'; end if;
  select * into pl from public.plans where id=(p->>'plan_id')::uuid and active; if not found then raise exception 'invalid_plan' using errcode='22023'; end if;
  select * into sub from public.saas_subscriptions where organization_id=o; if found then insert into public.subscription_history(organization_id,snapshot) values(o,to_jsonb(sub)); end if;
  insert into public.saas_subscriptions(organization_id,plan_id,months,price_cents,discount_cents,unit_limit,staff_limit,starts_on,trial_until,due_on,status) values(o,pl.id,pl.months,pl.price_cents,coalesce((p->>'discount_cents')::bigint,0),pl.unit_limit,pl.staff_limit,(p->>'starts_on')::date,nullif(p->>'trial_until','')::date,(p->>'due_on')::date,coalesce(p->>'status','active')) on conflict(organization_id) do update set plan_id=excluded.plan_id,months=excluded.months,price_cents=excluded.price_cents,discount_cents=excluded.discount_cents,unit_limit=excluded.unit_limit,staff_limit=excluded.staff_limit,starts_on=excluded.starts_on,trial_until=excluded.trial_until,due_on=excluded.due_on,status=excluded.status;
 when 'invoice_create' then select * into sub from public.saas_subscriptions where organization_id=o and status='active' for update; if not found then raise exception 'invalid_subscription' using errcode='22023'; end if; insert into public.saas_invoices(subscription_id,due_on,amount_cents) values(sub.id,(p->>'due_on')::date,sub.price_cents-sub.discount_cents);
 when 'payment_create' then
  select * into inv from public.saas_invoices where id=(p->>'invoice_id')::uuid for update; if not found then raise exception 'not_found' using errcode='22023'; end if;
  if exists(select 1 from public.saas_payments where request_id=(p->>'request_id')::uuid and invoice_id=inv.id) then return '{}'::jsonb; end if;
  if (p->>'amount_cents')::bigint>inv.amount_cents-(select coalesce(sum(amount_cents),0) from public.saas_payments where invoice_id=inv.id) then raise exception 'amount_exceeds_balance' using errcode='23514'; end if;
  insert into public.saas_payments(invoice_id,amount_cents,method,request_id) values(inv.id,(p->>'amount_cents')::bigint,p->>'method',(p->>'request_id')::uuid);
 when 'expense_create' then insert into public.platform_expenses(description,amount_cents,paid_on,category) values(p->>'description',(p->>'amount_cents')::bigint,(p->>'paid_on')::date,p->>'category');
 when 'settings_save' then update public.platform_settings set support_whatsapp=coalesce(p->>'support_whatsapp',''),alert_days=(p->>'alert_days')::int;
 when 'page_get' then return coalesce((select to_jsonb(pp) from public.public_pages pp where unit_id=u),'{}');
 when 'page_save' then
  if not exists(select 1 from public.barbershops where id=u) then raise exception 'not_found' using errcode='22023'; end if;
  insert into public.public_pages(unit_id,draft) values(u,p->'draft') on conflict(unit_id) do update set draft=excluded.draft;
 else raise exception 'unknown_action' using errcode='22023'; end case;
 -- Only use unit scope in audit when organization is known and matches.
 perform private.audit(o,case when o is not null and exists(select 1 from public.barbershops where id=u and organization_id=o) then u else null end,action);return jsonb_build_object('id',u);
end $$;
-- Clear mandatory password flag only on actual password change, not merely login.
create or replace function private.invalidate_credential_sessions() returns trigger language plpgsql security definer set search_path='' as $$ begin if old.email is distinct from new.email or old.encrypted_password is distinct from new.encrypted_password then update public.profiles set sessions_valid_after=clock_timestamp(),must_change_password=case when old.encrypted_password is distinct from new.encrypted_password then false else must_change_password end where id=new.id; end if; return new; end $$;
create function public.barberos_admin(action text,p jsonb) returns jsonb language sql security invoker set search_path='' as $$ select private.admin_command(action,p) $$;
revoke all on function private.ready_actor(),private.owner_of(uuid),private.assert_limit(uuid,text),private.limit_trigger(),private.audit(uuid,uuid,text),private.admin_command(text,jsonb),public.barberos_admin(text,jsonb) from public,anon,authenticated;
grant execute on function private.admin_command(text,jsonb),public.barberos_admin(text,jsonb) to authenticated;
commit;
