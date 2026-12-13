begin;
alter table public.staff_commission_settings add column product_percentage numeric(5,2) not null default 0 check(product_percentage between 0 and 100),add column product_fixed_cents bigint not null default 0 check(product_fixed_cents>=0),add check(product_percentage=0 or product_fixed_cents=0);
alter table public.tenant_commission_payouts add column method text check(method in ('pix','dinheiro','credito','debito','transferencia')),add column notes text not null default '' check(length(notes)<=500);
create or replace function private.admin_command(action text,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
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
  if coalesce((p->>'percentage')::numeric,0)>0 and coalesce((p->>'fixed_cents')::bigint,0)>0 then raise exception 'invalid_commission_rule' using errcode='22023';end if;
  insert into public.staff_commission_settings(membership_id,percentage,fixed_cents,salary_cents,product_percentage,product_fixed_cents) values(m,coalesce((p->>'percentage')::numeric,0),coalesce((p->>'fixed_cents')::bigint,0),coalesce((p->>'salary_cents')::bigint,0),coalesce((p->>'product_percentage')::numeric,0),coalesce((p->>'product_fixed_cents')::bigint,0)) on conflict(membership_id) do update set percentage=excluded.percentage,fixed_cents=excluded.fixed_cents,salary_cents=excluded.salary_cents,product_percentage=case when p?'product_percentage' then excluded.product_percentage else public.staff_commission_settings.product_percentage end,product_fixed_cents=case when p?'product_fixed_cents' then excluded.product_fixed_cents else public.staff_commission_settings.product_fixed_cents end;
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
create or replace function private.snapshot_commission_on_complete() returns trigger language plpgsql set search_path='' as $$
declare pct numeric; fixed bigint; full_value bigint; club_pct numeric; club_fixed bigint; begin
 if new.status<>'completed' or old.status='completed' then return new;end if;
 select coalesce(s.percentage,0),coalesce(s.fixed_cents,0) into pct,fixed from (select 1) z left join public.staff_commission_settings s on s.membership_id=new.professional_id;
 select r.percentage,r.fixed_cents into club_pct,club_fixed from public.tenant_commission_item_settings r where r.unit_id=new.unit_id and r.professional_id=new.professional_id and r.club;
 if exists(select 1 from public.appointment_services aps where aps.appointment_id=new.id) then
  select coalesce(round(sum(case when r.id is not null then case when r.percentage>0 then aps.price_cents*r.percentage/100 else r.fixed_cents end when pct>0 then aps.price_cents*pct/100 else fixed end)),0)::bigint into full_value from public.appointment_services aps left join public.tenant_commission_item_settings r on r.service_id=aps.service_id and r.unit_id=new.unit_id and r.professional_id=new.professional_id where aps.appointment_id=new.id;
  insert into public.tenant_commission_rules(appointment_id,percentage,fixed_cents,club_percentage,club_fixed_cents) values(new.id,0,full_value,club_pct,club_fixed) on conflict do nothing;
 else insert into public.tenant_commission_rules(appointment_id,percentage,fixed_cents,club_percentage,club_fixed_cents) values(new.id,pct,fixed,club_pct,club_fixed) on conflict do nothing;end if;return new;
end $$;
create or replace function private.checkout_command(action text,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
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
   select coalesce(round(sum(case when r.id is not null then case when r.percentage>0 then it.total_cents*r.percentage/100 else r.fixed_cents*it.quantity end when coalesce(cs.product_percentage,0)>0 then it.total_cents*cs.product_percentage/100 else coalesce(cs.product_fixed_cents,0)*it.quantity end)),0)::bigint into full_value from public.tenant_sale_items it left join public.tenant_commission_item_settings r on r.product_id=it.product_id and r.unit_id=u and r.professional_id=prof left join public.staff_commission_settings cs on cs.membership_id=prof where it.sale_id=sid;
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
create or replace function private.commission_command(action text,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=(p->>'unit_id')::uuid; o uuid; m uuid; all_allowed boolean; target uuid; due bigint; amount bigint; rid uuid; existing public.tenant_commission_payouts; id_out uuid; pay_date date; method_value text; note_value text; tz text;begin
 if not private.ready_actor() or private.is_admin() then raise exception 'forbidden' using errcode='42501';end if;
 select organization_id,timezone into o,tz from public.barbershops where id=u and status='active';m:=private.member_id(o);all_allowed:=private.has_permission(o,u,'commission.other');
 if o is null or m is null or not private.has_unit(o,u) then raise exception 'forbidden' using errcode='42501';end if;
 if action='list' then
 if not all_allowed and not private.has_permission(o,u,'commission.own') then raise exception 'forbidden' using errcode='42501';end if;
 return jsonb_build_object('balances',coalesce((select jsonb_agg(to_jsonb(x)) from (select mem.id,pr.display_name name,coalesce(e.earned,0) earned_cents,coalesce(pay.paid,0) paid_cents,coalesce(e.earned,0)-coalesce(pay.paid,0) pending_cents from public.memberships mem join public.profiles pr on pr.id=mem.user_id left join (select professional_id,sum(amount_cents) earned from public.tenant_commission_events where unit_id=u group by professional_id) e on e.professional_id=mem.id left join (select professional_id,sum(amount_cents) paid from public.tenant_commission_payouts where unit_id=u group by professional_id) pay on pay.professional_id=mem.id where mem.organization_id=o and (all_allowed or mem.id=m) and (e.earned is not null or pay.paid is not null)) x),'[]'),'events',coalesce((select jsonb_agg(to_jsonb(x)) from (select ev.*,pr.display_name professional_name from public.tenant_commission_events ev join public.memberships mm on mm.id=ev.professional_id join public.profiles pr on pr.id=mm.user_id where ev.unit_id=u and (all_allowed or ev.professional_id=m) order by created_at desc limit 100) x),'[]'),'payouts',coalesce((select jsonb_agg(to_jsonb(x)) from (select po.*,pr.display_name professional_name,actor.display_name actor_name from public.tenant_commission_payouts po join public.memberships mm on mm.id=po.professional_id join public.profiles pr on pr.id=mm.user_id join public.profiles actor on actor.id=po.actor_id where po.unit_id=u and (all_allowed or po.professional_id=m) order by paid_at desc limit 100) x),'[]'));
 elsif action='pay' then
 if not all_allowed or not private.has_permission(o,u,'commission.pay') then raise exception 'forbidden' using errcode='42501';end if;
 perform 1 from public.barbershops where id=u for update;
 target:=(p->>'professional_id')::uuid;rid:=(p->>'request_id')::uuid;amount:=(p->>'amount_cents')::bigint;pay_date:=coalesce(nullif(p->>'paid_on','')::date,(now() at time zone tz)::date);method_value:=coalesce(nullif(p->>'method',''),'pix');note_value:=coalesce(p->>'notes','');if rid is null or pay_date>(now() at time zone tz)::date or method_value not in ('pix','dinheiro','credito','debito','transferencia') or length(note_value)>500 then raise exception 'invalid_payment_details' using errcode='22023';end if;
 if not exists(select 1 from public.memberships where id=target and organization_id=o) then raise exception 'forbidden' using errcode='42501';end if;
 select * into existing from public.tenant_commission_payouts where request_id=rid;if found then if existing.unit_id<>u or existing.professional_id<>target or existing.amount_cents<>amount or (existing.paid_at at time zone tz)::date<>pay_date or existing.method is distinct from method_value or existing.notes is distinct from note_value then raise exception 'idempotency_conflict' using errcode='23505';end if;return jsonb_build_object('id',existing.id);end if;
 select coalesce((select sum(amount_cents) from public.tenant_commission_events where unit_id=u and professional_id=target),0)-coalesce((select sum(amount_cents) from public.tenant_commission_payouts where unit_id=u and professional_id=target),0) into due;
 if amount is null or amount<=0 or amount>due then raise exception 'invalid_amount' using errcode='23514';end if;
 insert into public.tenant_commission_payouts(unit_id,professional_id,request_id,amount_cents,actor_id,paid_at,method,notes) values(u,target,rid,amount,auth.uid(),case when pay_date=(now() at time zone tz)::date then now() else (pay_date+time '12:00') at time zone tz end,method_value,note_value) returning id into id_out;perform private.audit(o,u,'commission.pay');return jsonb_build_object('id',id_out);
 else raise exception 'invalid_action' using errcode='22023';end if;end $$;
commit;
