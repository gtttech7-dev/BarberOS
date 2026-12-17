-- RC16.1: prices and subtotal still come from locked products in pos_command.
-- Reject an explicit null, strings, fractional cents and negative amounts
-- before any conversion or writes. Omitted discount still means zero.
begin;
set local lock_timeout='5s';
do $pre$
declare checkout text; pos text;
begin
 select regexp_replace(prosrc,'[[:space:]]','','g') into checkout from pg_proc
 where oid='public.barberos_checkout(text,jsonb)'::regprocedure and not prosecdef;
 select regexp_replace(prosrc,'[[:space:]]','','g') into pos from pg_proc
 where oid='public.barberos_pos(text,jsonb)'::regprocedure and not prosecdef;
 if checkout is distinct from $c$selectcasewhenaction='status'thenprivate.rc151_checkout_status(p)elseprivate.checkout_v3(action,p)end$c$
 or pos is distinct from $p$selectcasewhenaction='sale_cancel'thenprivate.rc151_sale_cancel(p)whenaction='checkout_history'thenprivate.rc7_checkout_history(p)elseprivate.pos_command(action,p)end$p$
 or to_regprocedure('private.rc161_bind()') is null then
  raise exception 'RC16.1: reconcile checkout, POS and session prerequisites before applying';
 end if;
end $pre$;
create function private.rc161_sale_input(action text,p jsonb) returns jsonb
 language plpgsql immutable security invoker set search_path='' as $$
begin
 if action='create' and p ? 'discount_cents' and (
    jsonb_typeof(p->'discount_cents') is distinct from 'number'
    or p->>'discount_cents' !~ '^[0-9]{1,10}$') then
   raise exception 'invalid_amount' using errcode='23514';
 end if;
 return p;
end $$;
revoke all on function private.rc161_sale_input(text,jsonb) from public,anon,authenticated;
grant execute on function private.rc161_sale_input(text,jsonb) to authenticated;
create or replace function public.barberos_checkout(action text,p jsonb) returns jsonb
 language sql security invoker set search_path='' as $$
 select case when action='status' then private.rc151_checkout_status(p)
 else private.checkout_v3(action,private.rc161_sale_input(action,p)) end
$$;
create or replace function public.barberos_pos(action text,p jsonb) returns jsonb
 language sql security invoker set search_path='' as $$
 select case when action='sale_cancel' then private.rc151_sale_cancel(p)
 when action='checkout_history' then private.rc7_checkout_history(p)
 else private.pos_command(action,private.rc161_sale_input(action,p)) end
$$;
commit;
