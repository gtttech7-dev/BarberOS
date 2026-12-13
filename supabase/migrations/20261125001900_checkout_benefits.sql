begin;
-- One checkout may settle an existing completed attendance and a product sale atomically.
create table public.tenant_checkouts(id uuid primary key default gen_random_uuid(),unit_id uuid not null references public.barbershops(id),request_id uuid not null unique,appointment_id uuid unique,sale_id uuid unique,actor_id uuid not null references public.profiles(id),request_payload jsonb not null,result jsonb not null,created_at timestamptz not null default now(),foreign key(unit_id,appointment_id) references public.appointments(unit_id,id),foreign key(unit_id,sale_id) references public.tenant_sales(unit_id,id),check(num_nonnulls(appointment_id,sale_id)>=1));
create table public.tenant_commission_item_settings(id uuid primary key default gen_random_uuid(),unit_id uuid not null references public.barbershops(id),professional_id uuid not null references public.memberships(id),service_id uuid,product_id uuid,club boolean not null default false,percentage numeric(5,2) not null default 0 check(percentage between 0 and 100),fixed_cents bigint not null default 0 check(fixed_cents between 0 and 1000000000),check(num_nonnulls(service_id,product_id)+(case when club then 1 else 0 end)=1),check(percentage=0 or fixed_cents=0),foreign key(unit_id,service_id) references public.services(unit_id,id),foreign key(unit_id,product_id) references public.tenant_products(unit_id,id));
create unique index tenant_commission_service_rule on public.tenant_commission_item_settings(unit_id,professional_id,service_id) where service_id is not null;
create unique index tenant_commission_product_rule on public.tenant_commission_item_settings(unit_id,professional_id,product_id) where product_id is not null;
create unique index tenant_commission_club_rule on public.tenant_commission_item_settings(unit_id,professional_id) where club;
create table public.tenant_sale_commission_rules(sale_id uuid primary key references public.tenant_sales(id),professional_id uuid not null references public.memberships(id),full_cents bigint not null check(full_cents>=0));
alter table public.tenant_commission_events alter column appointment_id drop not null;
alter table public.tenant_commission_events alter column receipt_id drop not null;
alter table public.tenant_commission_events add column sale_id uuid;
alter table public.tenant_commission_events add foreign key(unit_id,sale_id) references public.tenant_sales(unit_id,id);
alter table public.tenant_commission_events drop constraint tenant_commission_events_kind_check;
alter table public.tenant_commission_events add check(kind in ('receive','refund','club'));
alter table public.tenant_commission_events add check(num_nonnulls(appointment_id,sale_id)=1 and ((kind='club' and receipt_id is null and appointment_id is not null) or (kind<>'club' and receipt_id is not null)));
alter table public.tenant_commission_rules add column club_percentage numeric(5,2) check(club_percentage between 0 and 100);
alter table public.tenant_commission_rules add column club_fixed_cents bigint check(club_fixed_cents>=0);
create unique index tenant_club_commission_once on public.tenant_commission_events(appointment_id) where kind='club';
alter table public.tenant_loyalty_programs add column reward_kind text not null default 'description' check(reward_kind in ('description','fixed','free_service'));
alter table public.tenant_loyalty_programs add column reward_cents bigint not null default 0 check(reward_cents between 0 and 1000000000);
alter table public.tenant_loyalty_programs add column reward_service_id uuid;
alter table public.tenant_loyalty_programs add column validity_days integer check(validity_days between 1 and 3650);
alter table public.tenant_loyalty_programs add column eligible_services uuid[] not null default '{}';
alter table public.tenant_loyalty_programs add foreign key(unit_id,reward_service_id) references public.services(unit_id,id);
create table public.tenant_loyalty_redemptions(id uuid primary key default gen_random_uuid(),unit_id uuid not null,customer_id uuid not null,appointment_id uuid not null unique,visits_used integer not null check(visits_used>0),covered_cents bigint not null check(covered_cents>0),actor_id uuid not null references public.profiles(id),created_at timestamptz not null default now(),foreign key(unit_id,customer_id) references public.customers(unit_id,id),foreign key(unit_id,appointment_id) references public.appointments(unit_id,id));
do $$ declare t text;begin foreach t in array array['tenant_checkouts','tenant_commission_item_settings','tenant_sale_commission_rules','tenant_loyalty_redemptions'] loop execute format('alter table public.%I enable row level security',t);execute format('revoke all on public.%I from public,anon,authenticated',t);end loop;end $$;
-- Snapshot new completed appointments before any receipt; do not overwrite existing snapshots.
create function private.snapshot_commission_on_complete() returns trigger language plpgsql set search_path='' as $$
declare pct numeric; fixed bigint; full_value bigint; club_pct numeric; club_fixed bigint; begin
 if new.status<>'completed' or old.status='completed' then return new;end if;
 select coalesce(s.percentage,0),coalesce(s.fixed_cents,0) into pct,fixed from (select 1) z left join public.staff_commission_settings s on s.membership_id=new.professional_id;
 select r.percentage,r.fixed_cents into club_pct,club_fixed from public.tenant_commission_item_settings r where r.unit_id=new.unit_id and r.professional_id=new.professional_id and r.club;
 if exists(select 1 from public.appointment_services aps join public.tenant_commission_item_settings r on r.service_id=aps.service_id and r.unit_id=new.unit_id and r.professional_id=new.professional_id where aps.appointment_id=new.id) then
  select coalesce(round(sum(case when r.id is not null then case when r.percentage>0 then aps.price_cents*r.percentage/100 else r.fixed_cents end when pct>0 then aps.price_cents*pct/100 when new.price_cents>0 then fixed::numeric*aps.price_cents/new.price_cents else 0 end)),0)::bigint into full_value from public.appointment_services aps left join public.tenant_commission_item_settings r on r.service_id=aps.service_id and r.unit_id=new.unit_id and r.professional_id=new.professional_id where aps.appointment_id=new.id;
  insert into public.tenant_commission_rules(appointment_id,percentage,fixed_cents,club_percentage,club_fixed_cents) values(new.id,0,full_value,club_pct,club_fixed) on conflict do nothing;
 else insert into public.tenant_commission_rules(appointment_id,percentage,fixed_cents,club_percentage,club_fixed_cents) values(new.id,pct,fixed,club_pct,club_fixed) on conflict do nothing;end if;return new;
end $$;
create trigger rc2_snapshot_commission after update of status on public.appointments for each row execute function private.snapshot_commission_on_complete();
-- Club-covered commissions are independent of the ordinary cash-receipt commission.
do $$ declare ddl text; updated text;begin ddl:=pg_get_functiondef('private.commission_from_receipt()'::regprocedure);updated:=replace(ddl,'from public.tenant_commission_events where appointment_id=a.id;','from public.tenant_commission_events where appointment_id=a.id and kind in (''receive'',''refund'');');if updated=ddl then raise exception 'unexpected_commission_function';end if;execute updated;end $$;
create function private.sale_commission_receipt() returns trigger language plpgsql set search_path='' as $$
declare s public.tenant_sales;r public.tenant_sale_commission_rules;paid bigint;target bigint;prior bigint;k text;begin
 if new.sale_id is null then return new;end if;
 if tg_op='INSERT' then k:='receive';elsif old.reversed_at is null and new.reversed_at is not null then k:='refund';else return new;end if;
 select * into r from public.tenant_sale_commission_rules where sale_id=new.sale_id;if not found then return new;end if;
 select * into s from public.tenant_sales where id=new.sale_id and unit_id=new.unit_id for update;
 select coalesce(sum(amount_cents),0) into paid from public.tenant_receipts where sale_id=s.id and reversed_at is null;
 target:=case when s.total_cents>0 then round(paid::numeric*r.full_cents/s.total_cents)::bigint else 0 end;
 select coalesce(sum(amount_cents),0) into prior from public.tenant_commission_events where sale_id=s.id;
 insert into public.tenant_commission_events(unit_id,sale_id,professional_id,receipt_id,kind,amount_cents) values(s.unit_id,s.id,r.professional_id,new.id,k,target-prior);return new;
end $$;
create trigger rc2_sale_commission after insert or update of reversed_at on public.tenant_receipts for each row execute function private.sale_commission_receipt();
create or replace function private.loyalty_on_complete() returns trigger language plpgsql set search_path='' as $$ begin
 if new.status='completed' and old.status is distinct from new.status and new.customer_id is not null and exists(select 1 from public.tenant_loyalty_programs p where p.unit_id=new.unit_id and p.enabled and (cardinality(p.eligible_services)=0 or exists(select 1 from public.appointment_services s where s.appointment_id=new.id and s.service_id=any(p.eligible_services)))) then insert into public.tenant_loyalty_visits(unit_id,customer_id,appointment_id,status) values(new.unit_id,new.customer_id,new.id,'pending') on conflict(appointment_id) do nothing;end if;return new;end $$;
create function private.checkout_command(action text,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=(p->>'unit_id')::uuid;o uuid;rid uuid;aid uuid;sid uuid;cid uuid;prof uuid;ap public.appointments;sa public.tenant_sales;old public.tenant_checkouts;due_a bigint:=0;due_s bigint:=0;initial_due bigint;received bigint:=0;amount bigint;part bigint;item jsonb;answer jsonb;full_value bigint;disc bigint;begin
 if not private.ready_actor() or private.is_admin() then raise exception 'forbidden' using errcode='42501';end if;
 select organization_id into o from public.barbershops where id=u and status='active';if o is null or not private.has_permission(o,u,'sales.manage') then raise exception 'forbidden' using errcode='42501';end if;
 if action='catalog' then
  return jsonb_build_object('products',private.pos_command('catalog',p),'appointments',case when private.has_permission(o,u,'payments.receive') then coalesce((select jsonb_agg(to_jsonb(x)) from (select a.id,a.customer_id,a.professional_id,a.starts_at,a.price_cents,a.price_cents-a.covered_cents-coalesce((select sum(r.amount_cents) from public.tenant_receipts r where r.appointment_id=a.id and r.reversed_at is null),0) pending_cents,coalesce((select jsonb_agg(jsonb_build_object('name',aps.name,'price_cents',aps.price_cents)) from public.appointment_services aps where aps.appointment_id=a.id),'[]') services from public.appointments a where a.unit_id=u and a.status='completed' and not exists(select 1 from public.tenant_checkouts c where c.appointment_id=a.id) and a.price_cents-a.covered_cents>coalesce((select sum(r.amount_cents) from public.tenant_receipts r where r.appointment_id=a.id and r.reversed_at is null),0) order by a.starts_at desc limit 100) x),'[]') else '[]'::jsonb end,'professionals',coalesce((select jsonb_agg(jsonb_build_object('id',m.id,'name',pr.display_name)) from public.memberships m join public.profiles pr on pr.id=m.user_id where m.organization_id=o and private.professional_ok(u,m.id)),'[]'));
 elsif action<>'create' then raise exception 'invalid_action' using errcode='22023';end if;
 rid:=(p->>'request_id')::uuid;aid:=nullif(p->>'appointment_id','')::uuid;cid:=nullif(p->>'customer_id','')::uuid;prof:=nullif(p->>'professional_id','')::uuid;
 if rid is null or jsonb_typeof(p->'items') is distinct from 'array' or jsonb_typeof(p->'payments') is distinct from 'array' or jsonb_array_length(p->'payments')>5 then raise exception 'invalid_items' using errcode='22023';end if;
 perform 1 from public.barbershops where id=u for update;
 select * into old from public.tenant_checkouts where request_id=rid;if found then if old.unit_id<>u or old.request_payload is distinct from p then raise exception 'idempotency_conflict' using errcode='23505';end if;return old.result;end if;
 if aid is not null then
  if not private.has_permission(o,u,'payments.receive') then raise exception 'forbidden' using errcode='42501';end if;
  select * into ap from public.appointments where id=aid and unit_id=u and status='completed' for update;
  if not found or exists(select 1 from public.tenant_checkouts where appointment_id=aid) then raise exception 'invalid_appointment' using errcode='23514';end if;
  if cid is not null and cid is distinct from ap.customer_id then raise exception 'invalid_customer' using errcode='22023';end if;cid:=ap.customer_id;
  select ap.price_cents-ap.covered_cents-coalesce(sum(r.amount_cents),0) into due_a from public.tenant_receipts r where r.appointment_id=aid and r.reversed_at is null;if due_a<=0 then raise exception 'invalid_amount' using errcode='23514';end if;
  if prof is null then prof:=ap.professional_id;end if;
 end if;
 if prof is not null and not private.professional_ok(u,prof) then raise exception 'invalid_professional' using errcode='22023';end if;
 if jsonb_array_length(p->'items')>0 then
  if exists(select 1 from public.tenant_sales where request_id=rid) then raise exception 'idempotency_conflict' using errcode='23505';end if;
  answer:=private.pos_command('create',jsonb_build_object('unit_id',u,'request_id',rid,'customer_id',cid,'items',p->'items','discount_cents',coalesce((p->>'discount_cents')::bigint,0),'payments','[]'::jsonb));sid:=(answer->>'id')::uuid;select * into sa from public.tenant_sales where id=sid;due_s:=sa.total_cents;
  if prof is not null then
   select coalesce(round(sum(case when r.percentage>0 then it.total_cents*r.percentage/100 else r.fixed_cents*it.quantity end)),0)::bigint into full_value from public.tenant_sale_items it join public.tenant_commission_item_settings r on r.product_id=it.product_id and r.unit_id=u and r.professional_id=prof where it.sale_id=sid;
   select sum(total_cents)-sa.total_cents into disc from public.tenant_sale_items where sale_id=sid;
   if due_s+disc>0 then full_value:=round(full_value::numeric*due_s/(due_s+disc))::bigint;end if;
   insert into public.tenant_sale_commission_rules(sale_id,professional_id,full_cents) values(sid,prof,full_value) on conflict do nothing;
  end if;
 elsif aid is null or coalesce((p->>'discount_cents')::bigint,0)<>0 then raise exception 'invalid_items' using errcode='22023';end if;
 initial_due:=due_a+due_s;
 for item in select value from jsonb_array_elements(p->'payments') loop
  amount:=(item->>'amount_cents')::bigint;if amount is null or amount<=0 or amount>due_a+due_s then raise exception 'invalid_amount' using errcode='23514';end if;
  part:=least(amount,due_a);if part>0 then perform private.finance_command('receive',jsonb_build_object('unit_id',u,'appointment_id',aid,'amount_cents',part,'method',item->>'method','request_id',gen_random_uuid()));due_a:=due_a-part;end if;
  if amount-part>0 then perform private.finance_command('receive',jsonb_build_object('unit_id',u,'sale_id',sid,'amount_cents',amount-part,'method',item->>'method','request_id',gen_random_uuid()));due_s:=due_s-amount+part;end if;received:=received+amount;
 end loop;
 answer:=jsonb_build_object('appointment_id',aid,'sale_id',sid,'total_cents',initial_due,'received_cents',received,'pending_cents',due_a+due_s);
 insert into public.tenant_checkouts(unit_id,request_id,appointment_id,sale_id,actor_id,request_payload,result) values(u,rid,aid,sid,auth.uid(),p,answer);perform private.audit(o,u,'pos.checkout');return answer;
end $$;
create function public.barberos_checkout(action text,p jsonb) returns jsonb language sql security invoker set search_path='' as $$ select private.checkout_command(action,p) $$;
create function private.benefits_command(action text,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=(p->>'unit_id')::uuid;o uuid;tz text; aid uuid;cid uuid;prof uuid;service uuid;product uuid;is_club boolean;ident uuid;pr public.tenant_loyalty_programs;ap public.appointments;period public.tenant_club_periods;amount bigint;visits integer;covered bigint;used integer;used_services integer;service_count integer;rule public.tenant_commission_rules;kind text;eligible uuid[];local_start timestamp;local_end timestamp;begin
 if not private.ready_actor() or private.is_admin() then raise exception 'forbidden' using errcode='42501';end if;
 select organization_id,timezone into o,tz from public.barbershops where id=u and status='active';if o is null or not private.has_unit(o,u) then raise exception 'forbidden' using errcode='42501';end if;
 if action in ('commission_rules','commission_rule_save','commission_rule_remove') then
  if not private.has_permission(o,u,'commission.other') or not private.has_permission(o,u,'team.manage') then raise exception 'forbidden' using errcode='42501';end if;
  if action='commission_rules' then return coalesce((select jsonb_agg(to_jsonb(x)) from (select r.*,p1.display_name professional_name,coalesce(s.name,p2.name,'Clube de assinaturas') item_name from public.tenant_commission_item_settings r join public.memberships m on m.id=r.professional_id join public.profiles p1 on p1.id=m.user_id left join public.services s on s.id=r.service_id left join public.tenant_products p2 on p2.id=r.product_id where r.unit_id=u order by p1.display_name) x),'[]');end if;
  perform 1 from public.barbershops where id=u for update;
  if action='commission_rule_remove' then delete from public.tenant_commission_item_settings where id=(p->>'id')::uuid and unit_id=u;else
   prof:=(p->>'professional_id')::uuid;service:=nullif(p->>'service_id','')::uuid;product:=nullif(p->>'product_id','')::uuid;is_club:=coalesce((p->>'club')::boolean,false);
   if not private.professional_ok(u,prof) or num_nonnulls(service,product)+(case when is_club then 1 else 0 end)<>1 then raise exception 'invalid_rule' using errcode='22023';end if;
   delete from public.tenant_commission_item_settings r where r.unit_id=u and r.professional_id=prof and r.service_id is not distinct from service and r.product_id is not distinct from product and r.club=is_club;
   insert into public.tenant_commission_item_settings(unit_id,professional_id,service_id,product_id,club,percentage,fixed_cents) values(u,prof,service,product,is_club,coalesce((p->>'percentage')::numeric,0),coalesce((p->>'fixed_cents')::bigint,0));end if;
 elsif action in ('loyalty_eligible','loyalty_config','loyalty_redeem') then
  if not private.has_permission(o,u,'loyalty.manage') then raise exception 'forbidden' using errcode='42501';end if;
  if action='loyalty_eligible' then return jsonb_build_object('program',coalesce((select to_jsonb(x) from public.tenant_loyalty_programs x where x.unit_id=u),'{}'),'appointments',coalesce((select jsonb_agg(to_jsonb(x)) from (select a.id,a.customer_id,a.starts_at,a.price_cents,c.first_name||' '||c.last_name customer_name from public.appointments a join public.customers c on c.id=a.customer_id where a.unit_id=u and a.status='completed' and a.covered_cents=0 and not exists(select 1 from public.tenant_receipts r where r.appointment_id=a.id) order by a.starts_at desc limit 100) x),'[]'),'redemptions',coalesce((select jsonb_agg(to_jsonb(x)) from (select r.*,c.first_name||' '||c.last_name customer_name from public.tenant_loyalty_redemptions r join public.customers c on c.id=r.customer_id where r.unit_id=u order by r.created_at desc limit 100) x),'[]'));
  elsif action='loyalty_config' then
   perform 1 from public.barbershops where id=u for update;
   kind:=p->>'reward_kind';service:=nullif(p->>'reward_service_id','')::uuid;amount:=coalesce((p->>'reward_cents')::bigint,0);select coalesce(array_agg(distinct value::uuid),'{}') into eligible from jsonb_array_elements_text(coalesce(p->'eligible_services','[]'));
   if kind not in ('description','fixed','free_service') or (kind='fixed' and amount<=0) or (kind='free_service' and service is null) or exists(select 1 from unnest(eligible) x(id) where not exists(select 1 from public.services s where s.id=x.id and s.unit_id=u)) then raise exception 'invalid_reward' using errcode='22023';end if;
   update public.tenant_loyalty_programs set reward_kind=kind,reward_cents=case when kind='fixed' then amount else 0 end,reward_service_id=case when kind='free_service' then service end,validity_days=nullif(p->>'validity_days','')::int,eligible_services=eligible where unit_id=u;if not found then raise exception 'invalid_reward' using errcode='22023';end if;
  else
   if not private.has_permission(o,u,'discount.apply') then raise exception 'forbidden' using errcode='42501';end if;
   perform 1 from public.barbershops where id=u for update;aid:=(p->>'appointment_id')::uuid;
   if exists(select 1 from public.tenant_loyalty_redemptions where unit_id=u and appointment_id=aid) then return jsonb_build_object('ok',true);end if;
   select * into pr from public.tenant_loyalty_programs where unit_id=u and enabled;select * into ap from public.appointments where id=aid and unit_id=u and status='completed' and customer_id is not null and covered_cents=0 for update;
   if pr.unit_id is null or ap.id is null or exists(select 1 from public.tenant_receipts where appointment_id=aid) then raise exception 'invalid_reward' using errcode='23514';end if;
   select coalesce(sum(v.delta),0) into visits from public.tenant_loyalty_visits v where v.unit_id=u and v.customer_id=ap.customer_id and v.status='confirmed' and (pr.validity_days is null or coalesce(v.confirmed_at,v.created_at)>=now()-make_interval(days=>pr.validity_days));
   if visits<pr.target_visits then raise exception 'insufficient_visits' using errcode='23514';end if;
   if pr.reward_kind='fixed' then covered:=least(pr.reward_cents,ap.price_cents);elsif pr.reward_kind='free_service' then select coalesce(sum(price_cents),0) into covered from public.appointment_services where appointment_id=aid and service_id=pr.reward_service_id;else raise exception 'invalid_reward' using errcode='22023';end if;
   if covered<=0 then raise exception 'invalid_reward' using errcode='23514';end if;
   insert into public.tenant_loyalty_redemptions(unit_id,customer_id,appointment_id,visits_used,covered_cents,actor_id) values(u,ap.customer_id,aid,pr.target_visits,covered,auth.uid());
   insert into public.tenant_loyalty_visits(unit_id,customer_id,delta,status,reason,actor_id,confirmed_at) values(u,ap.customer_id,-pr.target_visits,'confirmed','Resgate '||aid,auth.uid(),now());
   update public.appointments set covered_cents=covered where id=aid;update public.attendances set financial_status=case when covered=ap.price_cents then 'paid' else 'partial' end where appointment_id=aid;
  end if;
 elsif action='club_use' then
  if not private.has_permission(o,u,'club.manage') or not exists(select 1 from public.tenant_club_settings where unit_id=u and enabled) then raise exception 'forbidden' using errcode='42501';end if;
  perform 1 from public.barbershops where id=u for update;aid:=(p->>'appointment_id')::uuid;ident:=(p->>'period_id')::uuid;
  if exists(select 1 from public.tenant_club_usage where unit_id=u and appointment_id=aid and period_id=ident) then return jsonb_build_object('ok',true);end if;
  select * into period from public.tenant_club_periods where id=ident and unit_id=u and cancelled_at is null for update;
  select * into ap from public.appointments where id=aid and unit_id=u and status='completed' and customer_id=period.customer_id and covered_cents=0 for update;
  if period.id is null or ap.id is null or exists(select 1 from public.tenant_receipts where appointment_id=aid) or exists(select 1 from public.tenant_club_usage where appointment_id=aid) then raise exception 'invalid_appointment' using errcode='23514';end if;
  if (select coalesce(sum(amount_cents),0) from public.tenant_receipts where sale_id=period.sale_id and reversed_at is null)<(select total_cents from public.tenant_sales where id=period.sale_id) then raise exception 'unpaid_period' using errcode='23514';end if;
  local_start:=ap.starts_at at time zone tz;local_end:=ap.ends_at at time zone tz;
  if local_start::date<period.starts_on or local_start::date>=period.ends_on or local_start::date<>local_end::date or not exists(select 1 from jsonb_array_elements_text(period.snapshot->'weekdays') w(value) where value::int=extract(dow from local_start)::int) or local_start::time<(period.snapshot->>'starts')::time or local_end::time>(period.snapshot->>'ends')::time then raise exception 'invalid_use_time' using errcode='23514';end if;
  select count(*),coalesce(sum(s.price_cents),0) into service_count,covered from public.appointment_services s where s.appointment_id=aid and exists(select 1 from jsonb_array_elements_text(period.snapshot->'service_ids') x(value) where value::uuid=s.service_id);
  if service_count=0 or covered<=0 then raise exception 'service_not_included' using errcode='23514';end if;
  select count(*),coalesce(sum(cu.service_count),0) into used,used_services from public.tenant_club_usage cu where cu.period_id=period.id;
  if ((period.snapshot->>'max_visits') is not null and used+1>(period.snapshot->>'max_visits')::int) or ((period.snapshot->>'max_services') is not null and used_services+service_count>(period.snapshot->>'max_services')::int) then raise exception 'usage_limit' using errcode='23514';end if;
  insert into public.tenant_club_usage(unit_id,period_id,appointment_id,service_count,covered_cents,actor_id) values(u,period.id,aid,service_count,covered,auth.uid());update public.appointments set covered_cents=covered where id=aid;update public.attendances set financial_status=case when covered=ap.price_cents then 'paid' else 'partial' end where appointment_id=aid;
  select * into rule from public.tenant_commission_rules r where r.appointment_id=aid;
  if found and rule.club_percentage is not null then amount:=case when rule.club_percentage>0 then round(covered*rule.club_percentage/100)::bigint else coalesce(rule.club_fixed_cents,0)*service_count end;insert into public.tenant_commission_events(unit_id,appointment_id,professional_id,kind,amount_cents) values(u,aid,ap.professional_id,'club',amount);end if;
 else raise exception 'invalid_action' using errcode='22023';end if;
 perform private.audit(o,u,'benefits.'||action);return jsonb_build_object('ok',true);
end $$;
create function public.barberos_benefits(action text,p jsonb) returns jsonb language sql security invoker set search_path='' as $$ select private.benefits_command(action,p) $$;
revoke all on function private.checkout_command(text,jsonb),public.barberos_checkout(text,jsonb),private.benefits_command(text,jsonb),public.barberos_benefits(text,jsonb),private.snapshot_commission_on_complete(),private.sale_commission_receipt() from public,anon,authenticated;
grant execute on function private.checkout_command(text,jsonb),public.barberos_checkout(text,jsonb),private.benefits_command(text,jsonb),public.barberos_benefits(text,jsonb) to authenticated;
create or replace function public.barberos_club(action text,p jsonb) returns jsonb language sql security invoker set search_path='' as $$ select case when action='use' then private.benefits_command('club_use',p) else private.club_command(action,p) end $$;
commit;
