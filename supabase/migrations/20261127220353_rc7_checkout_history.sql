begin;
-- Read-only projection. The checkout is the operation envelope, receipts remain the cash source.
create function private.rc7_checkout_history(p jsonb) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare u uuid:=(p->>'unit_id')::uuid; o uuid; begin
 if auth.uid() is null or not private.ready_actor() or private.is_admin() then raise exception 'forbidden' using errcode='42501';end if;
 select organization_id into o from public.barbershops where id=u and status='active';
 if o is null or not private.has_permission(o,u,'sales.view') then raise exception 'forbidden' using errcode='42501';end if;
 return coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc,x.id) from (
  select c.id,c.created_at,coalesce((c.result->>'total_cents')::bigint,0) total_cents,coalesce((c.result->>'received_cents')::bigint,0) received_cents,
   least(coalesce(s.total_cents,0),coalesce((c.result->>'total_cents')::bigint,0)) product_cents,
   coalesce((c.result->>'total_cents')::bigint,0)-least(coalesce(s.total_cents,0),coalesce((c.result->>'total_cents')::bigint,0)) service_cents
  from public.tenant_checkouts c left join public.tenant_sales s on s.id=c.sale_id and s.unit_id=u where c.unit_id=u order by c.created_at desc,c.id limit 100
 ) x),'[]'::jsonb);
end $$;
revoke all on function private.rc7_checkout_history(jsonb) from public,anon,authenticated;
grant execute on function private.rc7_checkout_history(jsonb) to authenticated;
do $$ begin
 if (select md5(replace(prosrc,chr(13),'')) from pg_proc where oid='public.barberos_pos(text,jsonb)'::regprocedure)<>'1f29bb6d41b6d9a942f24f4602019cef' then raise exception 'unexpected_pos_wrapper';end if;
end $$;
create or replace function public.barberos_pos(action text,p jsonb) returns jsonb language sql security invoker set search_path='' as $$select case when action='checkout_history' then private.rc7_checkout_history(p) else private.pos_command(action,p) end$$;
commit;
