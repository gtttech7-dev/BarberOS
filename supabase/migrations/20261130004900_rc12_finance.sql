begin;
alter table public.barbershops add column financial_categories_seeded boolean not null default false;
alter table public.barbershops add column expense_notice_days integer not null default 7 check(expense_notice_days between 0 and 365);
alter table public.tenant_expenses add column payment_method text check(payment_method in ('pix','dinheiro','credito','debito','transferencia','boleto','outros'));
alter table public.tenant_categories drop constraint tenant_categories_kind_check;
alter table public.tenant_categories add constraint tenant_categories_kind_check check(kind in ('service','stock','revenue','expense'));
alter table public.tenant_categories add column archived boolean not null default false;
-- Keep original financial labels, including those in already paid records.
insert into public.tenant_categories(unit_id,kind,name)
select distinct unit_id,'expense',category from public.tenant_expenses where length(trim(category)) between 1 and 120
union select distinct unit_id,'expense',category from public.tenant_recurring_expenses where length(trim(category)) between 1 and 120
union select distinct unit_id,classification,category from public.tenant_manual_movements where classification in ('expense','revenue') and length(trim(category)) between 1 and 120
on conflict do nothing;
-- Only the owner can materialize expenses; other authorized readers see the existing ledger.
create function private.rc12_finance(action text,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=(p->>'unit_id')::uuid; o uuid; tz text; today date; horizon date; lead_days integer; k text:=p->>'kind'; ident uuid:=nullif(p->>'id','')::uuid; nm text:=trim(p->>'name'); previous public.tenant_categories; method_value text:=nullif(p->>'payment_method',''); output jsonb; start_date date; end_date date; is_owner boolean; begin
 if auth.uid() is null or not private.ready_actor() or private.is_admin() then raise exception 'forbidden' using errcode='42501';end if;
 select organization_id,timezone,expense_notice_days into o,tz,lead_days from public.barbershops where id=u and status='active';
 if o is null or not private.has_unit(o,u) or not private.has_permission(o,u,'finance.view') then raise exception 'forbidden' using errcode='42501';end if;
 is_owner:=private.owner_of(o);today:=(now() at time zone tz)::date;
 if action='financial_categories' then
  if not private.has_permission(o,u,'finance.cost') and not is_owner then raise exception 'forbidden' using errcode='42501';end if;
  if is_owner then
   perform 1 from public.barbershops where id=u for update;
   if not (select financial_categories_seeded from public.barbershops where id=u) then
   insert into public.tenant_categories(unit_id,kind,name)
   select u,kind,name from (values ('revenue','Serviços'),('revenue','Venda de produtos'),('revenue','Assinaturas'),('revenue','Vendas avulsas'),('revenue','Outras receitas'),('expense','Aluguel'),('expense','Energia elétrica'),('expense','Água'),('expense','Internet'),('expense','Salários'),('expense','Comissões'),('expense','Fornecedores'),('expense','Manutenção'),('expense','Marketing'),('expense','Material de limpeza'),('expense','Outros')) defaults(kind,name)
   where not exists(select 1 from public.tenant_categories c where c.unit_id=u and c.kind=defaults.kind and lower(c.name)=lower(defaults.name)) on conflict do nothing;
   update public.barbershops set financial_categories_seeded=true where id=u;
   end if;
  end if;
  return coalesce((select jsonb_agg(to_jsonb(c) order by c.kind,c.archived,c.name) from public.tenant_categories c where c.unit_id=u and c.kind in ('expense','revenue')),'[]');
 elsif action in ('financial_category_save','financial_category_archive','financial_category_delete') then
  if not is_owner or coalesce(k,'') not in ('expense','revenue') then raise exception 'forbidden' using errcode='42501';end if;
  perform 1 from public.barbershops where id=u for update;
  if ident is not null then select * into previous from public.tenant_categories c where c.id=ident and c.unit_id=u and c.kind=k for update;if not found then raise exception 'not_found' using errcode='PT404';end if;end if;
  if action='financial_category_save' then
   if coalesce(length(nm),0) not between 1 and 120 then raise exception 'invalid_category' using errcode='22023';end if;
   if exists(select 1 from public.tenant_categories c where c.unit_id=u and c.kind=k and lower(c.name)=lower(nm) and c.id is distinct from ident) then raise exception 'category_exists' using errcode='23505';end if;
   if ident is null then insert into public.tenant_categories(unit_id,kind,name) values(u,k,nm) returning id into ident;
   elsif previous.name<>nm then
    -- Category names are snapshots in legacy financial records. Archive the old name rather than rewriting history.
    update public.tenant_categories set archived=true where id=ident;
    insert into public.tenant_categories(unit_id,kind,name) values(u,k,nm) returning id into ident;
    if k='expense' then update public.tenant_recurring_expenses set category=nm where unit_id=u and category=previous.name;end if;
   end if;
  elsif ident is null then raise exception 'not_found' using errcode='PT404';
  elsif action='financial_category_archive' then
   if jsonb_typeof(p->'archived') is distinct from 'boolean' then raise exception 'invalid_category' using errcode='22023';end if;
   update public.tenant_categories set archived=(p->>'archived')::boolean where id=ident;
  else
   if (k='expense' and (exists(select 1 from public.tenant_expenses e where e.unit_id=u and e.category=previous.name) or exists(select 1 from public.tenant_recurring_expenses e where e.unit_id=u and e.category=previous.name))) or exists(select 1 from public.tenant_manual_movements mm where mm.unit_id=u and mm.classification=k and mm.category=previous.name) then raise exception 'category_in_use' using errcode='23514';end if;
   delete from public.tenant_categories where id=ident;
  end if;
  perform private.audit(o,u,'finance.'||action);return jsonb_build_object('id',ident);
 elsif action='expense_notice_save' then
  if not is_owner then raise exception 'forbidden' using errcode='42501';end if;
  lead_days:=(p->>'days')::integer;if lead_days is null or lead_days not between 0 and 365 then raise exception 'invalid_days' using errcode='22023';end if;
  update public.barbershops set expense_notice_days=lead_days where id=u;perform private.audit(o,u,'finance.expense_notice_save');return jsonb_build_object('days',lead_days);
 elsif action in ('payables','expense_alerts','expense_alert_read') then
  if not private.has_permission(o,u,'finance.cost') then raise exception 'forbidden' using errcode='42501';end if;
  horizon:=today+lead_days;
  if is_owner then
   perform 1 from public.barbershops where id=u for update;
   -- Same occurrence identity as RC2, no backdating paid entries or generating from inactive rules.
   -- ponytail: materialize on finance/notifications access; no background infrastructure required. A scheduler is needed for alerts with all sessions closed.
   insert into public.tenant_expenses(unit_id,request_id,description,category,amount_cents,due_on,actor_id,recurring_id)
   select u,gen_random_uuid(),r.description,r.category,r.amount_cents,g.dt,auth.uid(),r.id
   from public.tenant_recurring_expenses r
   cross join lateral (select x::date dt from generate_series(r.starts_on::timestamp,least(horizon,coalesce(r.ends_on,horizon))::timestamp,interval '1 day') x) g
   where r.unit_id=u and r.active and r.starts_on<=horizon and
    ((r.frequency='weekly' and (g.dt-r.starts_on)%7=0) or
     (r.frequency in ('monthly','yearly') and (r.frequency='monthly' or extract(month from g.dt)=extract(month from r.starts_on)) and extract(day from g.dt)=least(extract(day from r.starts_on),extract(day from date_trunc('month',g.dt)+interval '1 month -1 day'))))
   on conflict(recurring_id,due_on) where recurring_id is not null do nothing;
  end if;
  if action='expense_alert_read' then
   if not exists(select 1 from public.tenant_expenses e where e.unit_id=u and e.paid_on is null and e.due_on<=horizon and ('expense:'||e.id::text)=(p->>'event_key')) then raise exception 'not_found' using errcode='PT404';end if;
   insert into public.tenant_notification_reads(user_id,unit_id,event_key) values(auth.uid(),u,p->>'event_key') on conflict do nothing;return '{}'::jsonb;
  elsif action='expense_alerts' then
   return coalesce((select jsonb_agg(to_jsonb(x) order by x.happened,x.key) from (select 'expense:'||e.id::text key,'expenses' category,case when e.due_on<today then 'Despesa atrasada: ' when e.due_on=today then 'Despesa vence hoje: ' else 'Despesa próxima: ' end||e.description title,e.due_on::timestamp at time zone tz happened,exists(select 1 from public.tenant_notification_reads n where n.user_id=auth.uid() and n.unit_id=u and n.event_key='expense:'||e.id::text) seen from public.tenant_expenses e where e.unit_id=u and e.paid_on is null and e.due_on<=horizon order by e.due_on,e.id limit 100) x),'[]');
  end if;
  start_date:=coalesce(nullif(p->>'from','')::date,today-30);end_date:=coalesce(nullif(p->>'to','')::date,today);
  if end_date<start_date or end_date-start_date>366 then raise exception 'invalid_dates' using errcode='22023';end if;
  return jsonb_build_object('days',lead_days,'today',today,'horizon',horizon,'items',coalesce((select jsonb_agg(to_jsonb(e) order by e.due_on,e.id) from public.tenant_expenses e where e.unit_id=u and ((e.paid_on is null and e.due_on<=horizon) or e.paid_on between start_date and end_date)),'[]'));
 elsif action in ('expense','expense_pay') then
  if not is_owner or not private.has_permission(o,u,'finance.cost') then raise exception 'forbidden' using errcode='42501';end if;
  if method_value is not null and method_value not in ('pix','dinheiro','credito','debito','transferencia','boleto','outros') then raise exception 'invalid_method' using errcode='22023';end if;
  if action='expense' and nullif(p->>'paid_on','') is null and method_value is not null then raise exception 'payment_not_recorded' using errcode='22023';end if;
  if action='expense_pay' and nullif(p->>'paid_on','') is null then raise exception 'invalid_dates' using errcode='22023';end if;
  output:=private.finance_command(action,p);
  ident:=(output->>'id')::uuid;
  update public.tenant_expenses set payment_method=method_value where unit_id=u and id=ident;
  return output;
 end if;
 raise exception 'invalid_action' using errcode='22023';
end $$;
create function public.barberos_finance_rc12(action text,p jsonb) returns jsonb language sql security invoker set search_path='' as $$select private.rc12_finance(action,p)$$;
revoke all on function private.rc12_finance(text,jsonb),public.barberos_finance_rc12(text,jsonb) from public,anon,authenticated;
grant execute on function private.rc12_finance(text,jsonb),public.barberos_finance_rc12(text,jsonb) to authenticated;
-- Preserve the existing internal notification command, add financial alerts only for authorized users.
create function private.rc12_business(action text,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=(p->>'unit_id')::uuid;o uuid; base jsonb; begin
 if action not in ('notifications','notification_read') then return private.business_command(action,p);end if;
 select organization_id into o from public.barbershops where id=u and status='active';
 if auth.uid() is null or not private.ready_actor() or private.is_admin() or o is null or not private.has_unit(o,u) then raise exception 'forbidden' using errcode='42501';end if;
 if not (private.has_permission(o,u,'finance.view') and private.has_permission(o,u,'finance.cost')) then return private.business_command(action,p);end if;
 if action='notification_read' and (p->>'event_key') like 'expense:%' then return private.rc12_finance('expense_alert_read',p);end if;
 base:=private.business_command(action,p);
 if action='notifications' then return base||private.rc12_finance('expense_alerts',p);end if;
 return base;
end $$;
revoke all on function private.rc12_business(text,jsonb) from public,anon,authenticated;
grant execute on function private.rc12_business(text,jsonb) to authenticated;
create or replace function public.barberos_business(action text,p jsonb) returns jsonb language sql security invoker set search_path='' as $$select private.rc12_business(action,p)$$;
commit;
