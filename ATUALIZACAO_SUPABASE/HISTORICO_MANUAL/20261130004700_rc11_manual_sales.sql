begin;
-- One canonical sale + existing receipt ledger. No product rows or commission rule rows.
create table public.tenant_manual_sales(
 sale_id uuid primary key,unit_id uuid not null,request_id uuid not null unique,description text not null check(length(trim(description)) between 1 and 300),original_cents bigint not null check(original_cents between 1 and 1000000000),responsible_id uuid references public.memberships(id),debtor_name text not null default '',phone text not null default '',expected_on date,notes text not null default '',cancelled_at timestamptz,cancellation_reason text, payload jsonb not null,
 foreign key(unit_id,sale_id) references public.tenant_sales(unit_id,id),check(length(debtor_name)<=120 and length(notes)<=500 and (phone='' or phone ~ '^[0-9]{8,15}$')));
alter table public.tenant_manual_sales enable row level security;
revoke all on public.tenant_manual_sales from public,anon,authenticated;
create function private.rc11_manual_sale(action text,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=(p->>'unit_id')::uuid;o uuid;rid uuid;sid uuid;cid uuid;pro uuid;amount bigint;paid bigint;old public.tenant_manual_sales;line jsonb;desc_text text;reason text;payment_lines jsonb;begin
 if auth.uid() is null or not private.ready_actor() or private.is_admin() then raise exception 'forbidden' using errcode='42501';end if;
 select organization_id into o from public.barbershops where id=u and status='active';
 if o is null or not private.has_unit(o,u) then raise exception 'forbidden' using errcode='42501';end if;
 if action='manual_sale_list' then
  if not (private.has_permission(o,u,'sales.view') or private.has_permission(o,u,'finance.view')) then raise exception 'forbidden' using errcode='42501';end if;
  return coalesce((select jsonb_agg(to_jsonb(x)) from (select ms.sale_id id,ms.description,ms.original_cents,ms.debtor_name,ms.expected_on,ms.cancelled_at,s.created_at,s.total_cents,coalesce((select sum(r.amount_cents) from public.tenant_receipts r where r.sale_id=s.id and r.reversed_at is null),0) received_cents from public.tenant_manual_sales ms join public.tenant_sales s on s.id=ms.sale_id and s.unit_id=u where ms.unit_id=u order by s.created_at desc limit 200) x),'[]');
 end if;
 if action='manual_sale_cancel' then
  if not private.owner_of(o) then raise exception 'forbidden' using errcode='42501';end if;
  sid:=(p->>'sale_id')::uuid; reason:=trim(p->>'reason');if coalesce(length(reason),0) not between 1 and 500 then raise exception 'invalid_reason' using errcode='22023';end if;
  perform 1 from public.tenant_sales s where s.id=sid and s.unit_id=u for update;if not found then raise exception 'not_found' using errcode='PT404';end if;
  select * into old from public.tenant_manual_sales ms where ms.sale_id=sid and ms.unit_id=u for update;if not found then raise exception 'not_found' using errcode='PT404';end if;
  if old.cancelled_at is not null then return jsonb_build_object('id',sid);end if;
  if exists(select 1 from public.tenant_receipts r where r.sale_id=sid) then raise exception 'existing_receipts' using errcode='23514';end if;
  update public.tenant_manual_sales set cancelled_at=now(),cancellation_reason=reason where sale_id=sid;
  update public.tenant_sales set total_cents=0 where id=sid;perform private.audit(o,u,'manual_sale.cancel');return jsonb_build_object('id',sid);
 end if;
 if action not in ('manual_sale_create','manual_debt_create') then raise exception 'invalid_action' using errcode='22023';end if;
 if action='manual_sale_create' and not private.has_permission(o,u,'sales.manage') or action='manual_debt_create' and not private.owner_of(o) then raise exception 'forbidden' using errcode='42501';end if;
 rid:=(p->>'request_id')::uuid;cid:=nullif(p->>'customer_id','')::uuid;pro:=nullif(p->>'professional_id','')::uuid;amount:=(p->>'amount_cents')::bigint;desc_text:=trim(p->>'description');payment_lines:=coalesce(p->'payments','[]');
 if rid is null or amount is null or amount not between 1 and 1000000000 or coalesce(length(desc_text),0) not between 1 and 300 or jsonb_typeof(payment_lines)<>'array' or jsonb_array_length(payment_lines)>5 then raise exception 'invalid_sale' using errcode='22023';end if;
 if cid is not null and not exists(select 1 from public.customers c where c.unit_id=u and c.id=cid and c.active) then raise exception 'invalid_customer' using errcode='22023';end if;
 if pro is not null and not private.professional_ok(u,pro) then raise exception 'invalid_professional' using errcode='22023';end if;
 if exists(select 1 from jsonb_array_elements(payment_lines) x where coalesce(x->>'method','') not in ('pix','dinheiro','credito','debito','transferencia') or coalesce((x->>'amount_cents')::bigint,0)<=0) then raise exception 'invalid_payment' using errcode='22023';end if;
 select coalesce(sum((x->>'amount_cents')::bigint),0) into paid from jsonb_array_elements(payment_lines) x;
 if paid>amount or (action='manual_debt_create' and paid<>0) or (paid<amount and cid is null and coalesce(length(trim(p->>'debtor_name')),0)=0) then raise exception 'invalid_payment' using errcode='22023';end if;
 if paid>0 and not private.has_permission(o,u,'payments.receive') then raise exception 'forbidden' using errcode='42501';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(rid::text,0));
 select * into old from public.tenant_manual_sales ms where ms.request_id=rid;
 if found then
  if old.unit_id<>u or old.payload is distinct from p then raise exception 'idempotency_conflict' using errcode='23505';end if;
  return jsonb_build_object('id',old.sale_id,'received_cents',paid,'pending_cents',amount-paid);
 end if;
 insert into public.tenant_sales(unit_id,customer_id,origin,request_id,total_cents,actor_id) values(u,cid,'pos',rid,amount,auth.uid()) returning id into sid;
 insert into public.tenant_manual_sales(sale_id,unit_id,request_id,description,original_cents,responsible_id,debtor_name,phone,expected_on,notes,payload) values(sid,u,rid,desc_text,amount,pro,coalesce(trim(p->>'debtor_name'),''),coalesce(p->>'phone',''),nullif(p->>'expected_on','')::date,coalesce(p->>'notes',''),p);
 for line in select value from jsonb_array_elements(payment_lines) loop
  perform private.finance_command('receive',jsonb_build_object('unit_id',u,'sale_id',sid,'request_id',gen_random_uuid(),'method',line->>'method','amount_cents',line->'amount_cents'));
 end loop;
 perform private.audit(o,u,'manual_sale.create');return jsonb_build_object('id',sid,'received_cents',paid,'pending_cents',amount-paid);
end $$;
create function public.barberos_manual_sale(action text,p jsonb) returns jsonb language sql security invoker set search_path='' as $$ select private.rc11_manual_sale(action,p) $$;
revoke all on function private.rc11_manual_sale(text,jsonb),public.barberos_manual_sale(text,jsonb) from public,anon,authenticated;
grant execute on function private.rc11_manual_sale(text,jsonb),public.barberos_manual_sale(text,jsonb) to authenticated;
commit;
