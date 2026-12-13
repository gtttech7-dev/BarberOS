begin;
create function private.rc121_catalog_status(p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=(p->>'unit_id')::uuid; ident uuid:=(p->>'id')::uuid; o uuid; k text:=p->>'kind'; active_value boolean;begin
 if auth.uid() is null or not private.ready_actor() or private.is_admin() then raise exception 'forbidden' using errcode='42501';end if;
 select organization_id into o from public.barbershops where id=u and status='active';
 if o is null or not private.has_unit(o,u) or not private.owner_of(o) then raise exception 'forbidden' using errcode='42501';end if;
 if jsonb_typeof(p->'active') is distinct from 'boolean' or coalesce(k,'') not in ('service','product') then raise exception 'invalid_field' using errcode='22023';end if;
 active_value:=(p->>'active')::boolean;
 if k='service' then update public.services set active=active_value where unit_id=u and id=ident;
 else update public.tenant_products set active=active_value where unit_id=u and id=ident;end if;
 if not found then raise exception 'not_found' using errcode='PT404';end if;
 perform private.audit(o,u,'catalog.'||k||case when active_value then '.restore' else '.archive' end);return '{}'::jsonb;
end $$;
create function public.barberos_catalog_status(p jsonb) returns jsonb language sql security invoker set search_path='' as $$select private.rc121_catalog_status(p)$$;
revoke all on function private.rc121_catalog_status(jsonb),public.barberos_catalog_status(jsonb) from public,anon,authenticated;
grant execute on function private.rc121_catalog_status(jsonb),public.barberos_catalog_status(jsonb) to authenticated;
commit;
