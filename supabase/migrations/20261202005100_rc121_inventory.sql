begin;
-- No historical quantity is changed. Reject new fractional movements of countable items.
create function private.rc121_fractional_measure(measure text) returns boolean language sql immutable set search_path='' as $$
 select lower(trim(coalesce(measure,'un'))) in ('mg','g','gr','grama','gramas','kg','quilo','quilos','quilograma','quilogramas','ml','mililitro','mililitros','l','litro','litros')
$$;
create function private.rc121_inventory_guard() returns trigger language plpgsql set search_path='' as $$
declare measure_value text; begin
 if tg_table_name='tenant_products' then
  if private.rc121_fractional_measure(new.measure) then return new;end if;
  if tg_op='INSERT' then
   if new.quantity<>trunc(new.quantity) or new.minimum<>trunc(new.minimum) then raise exception 'integer_quantity_required' using errcode='23514';end if;
  else
   if new.measure is distinct from old.measure and (new.quantity<>trunc(new.quantity) or new.minimum<>trunc(new.minimum)) then raise exception 'integer_quantity_required' using errcode='23514';end if;
   if new.quantity-old.quantity<>trunc(new.quantity-old.quantity) or (new.minimum is distinct from old.minimum and new.minimum<>trunc(new.minimum)) then raise exception 'integer_quantity_required' using errcode='23514';end if;
  end if;
 elsif tg_table_name='tenant_stock_moves' then
  select p.measure into measure_value from public.tenant_products p where p.id=new.product_id and p.unit_id=new.unit_id;
  if not private.rc121_fractional_measure(measure_value) and new.delta<>trunc(new.delta) then raise exception 'integer_quantity_required' using errcode='23514';end if;
 else
  select p.measure into measure_value from public.tenant_products p where p.id=new.product_id;
  if not private.rc121_fractional_measure(measure_value) and new.quantity<>trunc(new.quantity) then raise exception 'integer_quantity_required' using errcode='23514';end if;
 end if;
 return new;
end $$;
revoke all on function private.rc121_fractional_measure(text),private.rc121_inventory_guard() from public,anon,authenticated;
create trigger rc121_product_quantity before insert or update of quantity,minimum,measure on public.tenant_products for each row execute function private.rc121_inventory_guard();
create trigger rc121_stock_delta before insert or update of delta,product_id on public.tenant_stock_moves for each row execute function private.rc121_inventory_guard();
create trigger rc121_sale_quantity before insert or update of quantity,product_id on public.tenant_sale_items for each row execute function private.rc121_inventory_guard();
commit;
