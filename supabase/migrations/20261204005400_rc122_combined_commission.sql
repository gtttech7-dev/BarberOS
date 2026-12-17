begin;
-- Only default staff rules change; existing snapshots and historical events are untouched.
alter table public.staff_commission_settings drop constraint if exists staff_commission_settings_check;
do $patch$
declare ddl text; updated text; item record;
begin
 for item in select * from (values
 ('private.admin_command(text,jsonb)', $old$if coalesce((p->>'percentage')::numeric,0)>0 and coalesce((p->>'fixed_cents')::bigint,0)>0 then raise exception 'invalid_commission_rule' using errcode='22023';end if;$old$, $new$-- RC122: default commissions can combine percentage and fixed amount.
$new$),
 ('private.snapshot_commission_on_complete()', 'when pct>0 then aps.price_cents*pct/100 else fixed end', 'else aps.price_cents*pct/100+fixed end'),
 ('private.record_direct_service_sale(uuid,uuid,uuid,uuid,uuid[])', 'when pct>0 then aps.price_cents*pct/100 else fixed end', 'else aps.price_cents*pct/100+fixed end'),
 ('private.checkout_command(text,jsonb)', 'when coalesce(cs.product_percentage,0)>0 then it.total_cents*cs.product_percentage/100 else coalesce(cs.product_fixed_cents,0)*it.quantity end', 'else it.total_cents*coalesce(cs.product_percentage,0)/100+coalesce(cs.product_fixed_cents,0)*it.quantity end'),
 ('private.snapshot_commission_on_complete()', 'values(new.id,pct,fixed,club_pct,club_fixed)', 'values(new.id,case when pct>0 and fixed>0 then 0 else pct end,case when pct>0 and fixed>0 then round(new.price_cents*pct/100)::bigint+fixed else fixed end,club_pct,club_fixed)'),
 ('private.commission_from_receipt()', 'select a.id,coalesce(s.percentage,0),coalesce(s.fixed_cents,0) from (select 1)', 'select a.id,case when coalesce(s.percentage,0)>0 and coalesce(s.fixed_cents,0)>0 then 0 else coalesce(s.percentage,0) end,case when coalesce(s.percentage,0)>0 and coalesce(s.fixed_cents,0)>0 then round(a.price_cents*s.percentage/100)::bigint+s.fixed_cents else coalesce(s.fixed_cents,0) end from (select 1)')
 ) as x(fn,old_text,new_text) loop
  ddl:=pg_get_functiondef(item.fn::regprocedure);
  if strpos(ddl,item.old_text)>0 then updated:=replace(ddl,item.old_text,item.new_text);execute updated;
  elsif strpos(ddl,item.new_text)=0 then raise exception 'rc122_unexpected_function: %',item.fn;
  end if;
 end loop;
end $patch$;
commit;
