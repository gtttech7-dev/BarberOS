-- RC15 customer directory: bounded pages, minimal persistent projection and
-- separate online details. Existing customer_save/contact_link remain intact.
begin;
set local lock_timeout='2s';
set local statement_timeout='30s';
create index rc15_customers_directory on public.customers(unit_id,active,lower(first_name),lower(last_name),id);
create index rc15_contacts_pending_directory on public.booking_contacts(unit_id,created_at desc,id desc) where customer_id is null;
create index rc15_customers_completed_visits on public.appointments(unit_id,customer_id,starts_at desc) where status='completed' and customer_id is not null;

create function private.rc15_customer_command(action text,p jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 u uuid:=nullif(p->>'unit_id','')::uuid;
 organization uuid;
 customer_id uuid:=nullif(p->>'customer_id','')::uuid;
 section text:=coalesce(p->>'status','active');
 search text:=left(lower(trim(coalesce(p->>'search',''))),120);
 requested_page integer:=greatest(0,least(100000,coalesce((p->>'page')::integer,0)));
 page_size integer:=greatest(1,least(50,coalesce((p->>'size')::integer,30)));
 total bigint:=0;
 page_number integer:=0;
 result jsonb;
 target_active boolean;
 changed integer:=0;
begin
 if auth.uid() is null or not coalesce(private.ready_actor(),false) or private.is_admin() then raise exception 'forbidden' using errcode='42501';end if;
 select b.organization_id into organization from public.barbershops b where b.id=u and b.status='active';
 if organization is null or not private.has_unit(organization,u) then raise exception 'forbidden' using errcode='42501';end if;
 if action='customer_status' then
  if not private.has_permission(organization,u,'customers.manage') then raise exception 'forbidden' using errcode='42501';end if;
  if customer_id is null or jsonb_typeof(p->'active') is distinct from 'boolean' then raise exception 'invalid_field' using errcode='22023';end if;
  target_active:=(p->>'active')::boolean;
  perform 1 from public.customers c where c.unit_id=u and c.organization_id=organization and c.id=customer_id for update;
  if not found then raise exception 'not_found' using errcode='PT404';end if;
  -- Explicit desired state makes retries idempotent; no notes/name/phone rewrite.
  update public.customers c set active=target_active where c.unit_id=u and c.id=customer_id and c.active is distinct from target_active;
  get diagnostics changed=row_count;
  if changed>0 then perform private.audit(organization,u,'customer.status');end if;
  return jsonb_build_object('id',customer_id,'active',target_active,'changed',changed>0);
 elsif action='customer_detail' then
  if not private.has_permission(organization,u,'customers.view') and not private.has_permission(organization,u,'customers.manage') then raise exception 'forbidden' using errcode='42501';end if;
  select jsonb_build_object('id',c.id,'first_name',c.first_name,'last_name',c.last_name,'phone',c.phone,'notes',c.notes,'origin',c.origin,'active',c.active,'created_at',c.created_at) into result from public.customers c where c.unit_id=u and c.organization_id=organization and c.id=customer_id;
  if result is null then raise exception 'not_found' using errcode='PT404';end if;
  return result;
 elsif action<>'customers_page' then raise exception 'invalid_action' using errcode='22023';end if;
 if not private.has_permission(organization,u,'customers.view') then raise exception 'forbidden' using errcode='42501';end if;
 if section not in ('active','inactive','public') then raise exception 'invalid_field' using errcode='22023';end if;
 if search~'^[+0-9(). -]+$' then search:=regexp_replace(search,'[^0-9]','','g');end if;
 if section='public' then
  select count(*) into total from public.booking_contacts bc where bc.unit_id=u and bc.customer_id is null and (search='' or strpos(lower(concat_ws(' ',bc.first_name,bc.last_name,bc.phone)),search)>0);
  page_number:=least(requested_page,greatest(0,ceil(total::numeric/page_size)::integer-1));
  with page as materialized(
   select bc.id,bc.first_name,bc.last_name,bc.phone,bc.created_at from public.booking_contacts bc where bc.unit_id=u and bc.customer_id is null and (search='' or strpos(lower(concat_ws(' ',bc.first_name,bc.last_name,bc.phone)),search)>0) order by bc.created_at desc,bc.id desc limit page_size offset page_number*page_size
  ), suggestions as(
   select page.id,coalesce(jsonb_agg(jsonb_build_object('id',c.id,'name',concat_ws(' ',c.first_name,c.last_name)) order by c.first_name,c.last_name,c.id) filter(where c.id is not null),'[]'::jsonb) items
   from page left join public.customers c on c.unit_id=u and c.organization_id=organization and c.phone=page.phone and c.active group by page.id
  )
  select coalesce(jsonb_agg(to_jsonb(page)||jsonb_build_object('origin','public','suggestions',suggestions.items) order by page.created_at desc,page.id desc),'[]'::jsonb) into result from page join suggestions on suggestions.id=page.id;
 else
  target_active:=section='active';
  select count(*) into total from public.customers c where c.unit_id=u and c.organization_id=organization and c.active=target_active and (search='' or strpos(lower(concat_ws(' ',c.first_name,c.last_name,c.phone)),search)>0);
  page_number:=least(requested_page,greatest(0,ceil(total::numeric/page_size)::integer-1));
  with page as materialized(
   select c.id,c.first_name,c.last_name,c.phone,c.origin,c.active from public.customers c where c.unit_id=u and c.organization_id=organization and c.active=target_active and (search='' or strpos(lower(concat_ws(' ',c.first_name,c.last_name,c.phone)),search)>0) order by lower(c.first_name),lower(c.last_name),c.id limit page_size offset page_number*page_size
  ), visits as(
   select a.customer_id,count(*) completed,max(a.starts_at) last_visit from public.appointments a join page on page.id=a.customer_id where a.unit_id=u and a.organization_id=organization and a.status='completed' group by a.customer_id
  )
  select coalesce(jsonb_agg(to_jsonb(page)||jsonb_build_object('visits',coalesce(visits.completed,0),'last_visit',visits.last_visit) order by lower(page.first_name),lower(page.last_name),page.id),'[]'::jsonb) into result from page left join visits on visits.customer_id=page.id;
 end if;
 return jsonb_build_object('items',result,'total',total,'page',page_number,'size',page_size,'pages',greatest(1,ceil(total::numeric/page_size)::integer));
end $$;
create function public.barberos_rc15_customers(action text,p jsonb) returns jsonb language sql security invoker set search_path='' as $$select private.rc15_customer_command(action,p)$$;
revoke all on function private.rc15_customer_command(text,jsonb),public.barberos_rc15_customers(text,jsonb) from public,anon,authenticated;
grant execute on function private.rc15_customer_command(text,jsonb),public.barberos_rc15_customers(text,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
