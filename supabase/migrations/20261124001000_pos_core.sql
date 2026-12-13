begin;
create table public.tenant_sale_items(id uuid primary key default gen_random_uuid(),sale_id uuid not null references public.tenant_sales(id),product_id uuid not null references public.tenant_products(id),name text not null,quantity numeric(14,3) not null check(quantity>0),price_cents bigint not null check(price_cents>=0),cost_cents bigint not null check(cost_cents>=0),total_cents bigint not null check(total_cents>=0),unique(sale_id,product_id));
alter table public.tenant_sale_items enable row level security;revoke all on public.tenant_sale_items from public,anon,authenticated;
create index tenant_sales_unit_date on public.tenant_sales(unit_id,created_at);create index tenant_receipts_sale on public.tenant_receipts(sale_id);
create function private.pos_command(action text,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=(p->>'unit_id')::uuid; o uuid; a public.tenant_products; sale public.tenant_sales; sid uuid; rid uuid; cid uuid; total bigint:=0; discount bigint:=0; q numeric; line_total bigint; item jsonb; line jsonb; n int; payload jsonb; begin
 if not private.ready_actor() or private.is_admin() then raise exception 'forbidden' using errcode='42501';end if;
 select organization_id into o from public.barbershops where id=u and status='active';if o is null or not private.has_unit(o,u) then raise exception 'forbidden' using errcode='42501';end if;
 if action='list' then
 if not private.has_permission(o,u,'sales.view') then raise exception 'forbidden' using errcode='42501';end if;
 return coalesce((select jsonb_agg(to_jsonb(x)) from (select sa.id,sa.created_at,sa.total_cents,sa.discount_cents,coalesce((select sum(tr.amount_cents) from public.tenant_receipts tr where tr.sale_id=sa.id and tr.reversed_at is null),0) received_cents,(select coalesce(jsonb_agg(jsonb_build_object('name',it.name,'quantity',it.quantity,'price_cents',it.price_cents,'total_cents',it.total_cents)),'[]') from public.tenant_sale_items it where it.sale_id=sa.id) items from public.tenant_sales sa where sa.unit_id=u and sa.origin='pos' order by sa.created_at desc limit 100) x),'[]');
 elsif action='catalog' then
 if not private.has_permission(o,u,'sales.manage') then raise exception 'forbidden' using errcode='42501';end if;
 return coalesce((select jsonb_agg(to_jsonb(x)) from (select id,name,price_cents,quantity from public.tenant_products where unit_id=u and active order by name limit 300) x),'[]');
 elsif action='create' then
 if not private.has_permission(o,u,'sales.manage') then raise exception 'forbidden' using errcode='42501';end if;
 perform 1 from public.barbershops where id=u for update;rid:=(p->>'request_id')::uuid;cid:=nullif(p->>'customer_id','')::uuid;discount:=coalesce((p->>'discount_cents')::bigint,0);
 select * into sale from public.tenant_sales where request_id=rid;if found then if sale.unit_id<>u or sale.origin<>'pos' or sale.customer_id is distinct from cid or sale.discount_cents<>discount or (select coalesce(jsonb_agg(jsonb_build_object('product_id',it.product_id,'quantity',it.quantity) order by it.product_id),'[]') from public.tenant_sale_items it where sale_id=sale.id) is distinct from (select coalesce(jsonb_agg(jsonb_build_object('product_id',(value->>'product_id')::uuid,'quantity',(value->>'quantity')::numeric) order by (value->>'product_id')::uuid),'[]') from jsonb_array_elements(p->'items')) then raise exception 'idempotency_conflict' using errcode='23505';end if;return jsonb_build_object('id',sale.id,'total_cents',sale.total_cents);end if;
 if cid is not null and not exists(select 1 from public.customers where id=cid and unit_id=u and active) then raise exception 'invalid_customer' using errcode='22023';end if;
 if discount<0 or (discount>0 and not private.has_permission(o,u,'discount.apply')) then raise exception 'forbidden' using errcode='42501';end if;
 if jsonb_typeof(p->'items') is distinct from 'array' then raise exception 'invalid_items' using errcode='22023';end if;n:=jsonb_array_length(p->'items');if n<1 or n>30 then raise exception 'invalid_items' using errcode='22023';end if;
 if n<>(select count(distinct value->>'product_id') from jsonb_array_elements(p->'items')) then raise exception 'duplicate_product' using errcode='22023';end if;
 -- Price and quantity are validated from locked stock; never accept client totals.
 payload:='[]';for item in select value from jsonb_array_elements(p->'items') order by value->>'product_id' loop
 select * into a from public.tenant_products where id=(item->>'product_id')::uuid and unit_id=u and active for update;if not found then raise exception 'invalid_product' using errcode='22023';end if;q:=(item->>'quantity')::numeric;if q is null or q<=0 or scale(q)>3 or q>a.quantity then raise exception 'insufficient_stock' using errcode='23514';end if;line_total:=round(q*a.price_cents)::bigint;total:=total+line_total;
 payload:=payload||jsonb_build_array(jsonb_build_object('product_id',a.id,'name',a.name,'quantity',q,'price_cents',a.price_cents,'cost_cents',a.cost_cents,'total_cents',line_total));end loop;
 if discount>total or total>1000000000 then raise exception 'invalid_amount' using errcode='23514';end if;
 insert into public.tenant_sales(unit_id,customer_id,request_id,total_cents,discount_cents,actor_id) values(u,cid,rid,total-discount,discount,auth.uid()) returning id into sid;
 for line in select value from jsonb_array_elements(payload) loop
 insert into public.tenant_sale_items(sale_id,product_id,name,quantity,price_cents,cost_cents,total_cents) values(sid,(line->>'product_id')::uuid,line->>'name',(line->>'quantity')::numeric,(line->>'price_cents')::bigint,(line->>'cost_cents')::bigint,(line->>'total_cents')::bigint);
 insert into public.tenant_stock_moves(unit_id,product_id,request_id,delta,reason,actor_id) values(u,(line->>'product_id')::uuid,gen_random_uuid(),-(line->>'quantity')::numeric,'Venda '||sid::text,auth.uid());update public.tenant_products set quantity=quantity-(line->>'quantity')::numeric where id=(line->>'product_id')::uuid;end loop;
 if jsonb_typeof(p->'payments')='array' then if jsonb_array_length(p->'payments')>5 then raise exception 'invalid_payments' using errcode='22023';end if;for item in select value from jsonb_array_elements(p->'payments') loop perform private.finance_command('receive',item||jsonb_build_object('unit_id',u,'sale_id',sid,'appointment_id',null));end loop;end if;
 perform private.audit(o,u,'pos.create');return jsonb_build_object('id',sid,'total_cents',total-discount);
 else raise exception 'invalid_action' using errcode='22023';end if;end $$;
create function public.barberos_pos(action text,p jsonb) returns jsonb language sql security invoker set search_path='' as $$ select private.pos_command(action,p) $$;
revoke all on function private.pos_command(text,jsonb),public.barberos_pos(text,jsonb) from public,anon,authenticated;
grant execute on function private.pos_command(text,jsonb),public.barberos_pos(text,jsonb) to authenticated;
-- Mixed payment batch is atomic. A failed line rolls back all of them.
create function private.mixed_payment(p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$ declare item jsonb; result jsonb:='[]'; begin
 if jsonb_typeof(p->'payments') is distinct from 'array' or jsonb_array_length(p->'payments') not between 1 and 5 then raise exception 'invalid_payments' using errcode='22023';end if;
 if (select count(distinct value->>'request_id') from jsonb_array_elements(p->'payments'))<>jsonb_array_length(p->'payments') then raise exception 'duplicate_request' using errcode='22023';end if;
 for item in select value from jsonb_array_elements(p->'payments') loop result:=result||jsonb_build_array(private.finance_command('receive',item||jsonb_build_object('unit_id',p->'unit_id','appointment_id',p->'appointment_id','sale_id',p->'sale_id')));end loop;return result;end $$;
create function public.barberos_mixed_payment(action text,p jsonb) returns jsonb language sql security invoker set search_path='' as $$ select private.mixed_payment(p) $$;
revoke all on function private.mixed_payment(jsonb),public.barberos_mixed_payment(text,jsonb) from public,anon,authenticated;
grant execute on function private.mixed_payment(jsonb),public.barberos_mixed_payment(text,jsonb) to authenticated;
commit;
