begin;
insert into public.permissions(key,owner_only) values('ranking.finance',false) on conflict do nothing;
create function private.rc12_ranking(p jsonb) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare u uuid:=(p->>'unit_id')::uuid; o uuid; tz text; d1 date:=(p->>'from')::date; d2 date:=(p->>'to')::date; indicator text:=p->>'indicator'; reveal boolean; result jsonb; begin
 if auth.uid() is null or not private.ready_actor() or private.is_admin() then raise exception 'forbidden' using errcode='42501';end if;
 select organization_id,timezone into o,tz from public.barbershops where id=u and status='active';
 if o is null or not private.has_unit(o,u) then raise exception 'forbidden' using errcode='42501';end if;
 if d1 is null or d2 is null or d2<d1 or d2-d1>366 or coalesce(indicator,'') not in ('revenue','appointments','services','products') then raise exception 'invalid_filter' using errcode='22023';end if;
 reveal:=indicator<>'revenue' or private.owner_of(o) or private.has_permission(o,u,'ranking.finance');
 with ap as (select a.id,a.professional_id,a.price_cents-a.covered_cents revenue from public.appointments a where a.unit_id=u and a.status='completed' and a.starts_at>=d1::timestamp at time zone tz and a.starts_at<(d2+1)::timestamp at time zone tz),
 ap_totals as (select a.professional_id,count(*) appointments,sum(a.revenue) revenue,sum((select count(*) from public.appointment_services aps where aps.appointment_id=a.id)) services from ap a group by a.professional_id),
 sales as (select s.id,s.total_cents,coalesce(cr.professional_id,ms.responsible_id) professional_id from public.tenant_sales s left join public.tenant_sale_commission_rules cr on cr.sale_id=s.id left join public.tenant_manual_sales ms on ms.sale_id=s.id where s.unit_id=u and s.origin='pos' and ms.cancelled_at is null and s.created_at>=d1::timestamp at time zone tz and s.created_at<(d2+1)::timestamp at time zone tz),
 sales_totals as (select s.professional_id,sum(s.total_cents) revenue,sum((select coalesce(sum(i.quantity),0) from public.tenant_sale_items i where i.sale_id=s.id)) products from sales s where s.professional_id is not null group by s.professional_id),
 scores as (select m.id,pr.display_name name,case indicator when 'appointments' then coalesce(a.appointments,0) when 'services' then coalesce(a.services,0) when 'products' then coalesce(s.products,0) else coalesce(a.revenue,0)+coalesce(s.revenue,0) end value from public.memberships m join public.profiles pr on pr.id=m.user_id left join ap_totals a on a.professional_id=m.id left join sales_totals s on s.professional_id=m.id where m.organization_id=o and (private.professional_ok(u,m.id) or a.professional_id is not null or s.professional_id is not null)),
 ranked as (select id,name,value,rank() over(order by value desc) position,row_number() over(order by value desc,lower(name),id) ordinal from scores)
 select jsonb_build_object('show_values',reveal,'items',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'position',position,'value',case when reveal then value else null end) order by ordinal) from ranked),'[]')) into result;
 return result;
end $$;
create function public.barberos_ranking(p jsonb) returns jsonb language sql security invoker set search_path='' as $$select private.rc12_ranking(p)$$;
revoke all on function private.rc12_ranking(jsonb),public.barberos_ranking(jsonb) from public,anon,authenticated;
grant execute on function private.rc12_ranking(jsonb),public.barberos_ranking(jsonb) to authenticated;
commit;
