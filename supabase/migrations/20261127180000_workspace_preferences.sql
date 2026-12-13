begin;
-- Preserve existing multi-location installations. Only single-unit/new organizations default to disabled.
alter table public.organizations add column multiunit_enabled boolean not null default false;
update public.organizations o set multiunit_enabled=true where (select count(*) from public.barbershops b where b.organization_id=o.id and b.status<>'archived')>1;
create function private.multiunit_guard() returns trigger language plpgsql security definer set search_path='' as $$
declare enabled boolean;begin
 select multiunit_enabled into enabled from public.organizations where id=new.organization_id for update;
 if not coalesce(enabled,false) and exists(select 1 from public.barbershops where organization_id=new.organization_id) then raise exception 'multiunit_disabled' using errcode='23514';end if;
 return new;
end $$;
create trigger rc3_multiunit_guard before insert on public.barbershops for each row execute function private.multiunit_guard();
create function private.workspace_preferences(action text,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare o uuid; enabled boolean;begin
 if not private.ready_actor() or auth.uid() is null or not private.is_admin() then raise exception 'forbidden' using errcode='42501';end if;
 o:=(p->>'organization_id')::uuid;
 if action='multiunit_get' then select multiunit_enabled into enabled from public.organizations where id=o;
 elsif action='multiunit_set' then
  if jsonb_typeof(p->'enabled') is distinct from 'boolean' then raise exception 'invalid_value' using errcode='22023';end if;
  perform 1 from public.organizations where id=o for update;
  enabled:=(p->>'enabled')::boolean;
  -- Never hide active records or staff access on an existing multi-unit installation.
  if not enabled and (select count(*) from public.barbershops where organization_id=o and status<>'archived')>1 then raise exception 'multiple_units_active' using errcode='23514';end if;
  update public.organizations set multiunit_enabled=enabled where id=o;
  if found then perform private.audit(o,null,'organization.multiunit');else enabled:=null;end if;
 else raise exception 'invalid_action' using errcode='22023';end if;
 if enabled is null then raise exception 'not_found' using errcode='PT404';end if;
 return jsonb_build_object('enabled',enabled);
end $$;
create function public.barberos_workspace_preferences(action text,p jsonb) returns jsonb language sql security invoker set search_path='' as $$select private.workspace_preferences(action,p)$$;
revoke all on function private.multiunit_guard(),private.workspace_preferences(text,jsonb),public.barberos_workspace_preferences(text,jsonb) from public,anon,authenticated;
grant execute on function private.workspace_preferences(text,jsonb),public.barberos_workspace_preferences(text,jsonb) to authenticated;
commit;
