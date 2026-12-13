begin;
-- New defaults only; retain all existing migration history. Tenant passwords are optional to change.
alter table public.profiles alter column must_change_password set default false;
update public.profiles p set must_change_password=false where exists(select 1 from public.memberships m where m.user_id=p.id) and not exists(select 1 from public.platform_admins a where a.user_id=p.id);
alter table public.barbershops add column is_primary boolean not null default false;
with first_unit as (select distinct on (organization_id) id from public.barbershops where status='active' order by organization_id,created_at,id) update public.barbershops b set is_primary=true from first_unit f where b.id=f.id;
create unique index barbershops_primary on public.barbershops(organization_id) where is_primary;
create function private.set_first_unit() returns trigger language plpgsql set search_path='' as $$ begin perform 1 from public.organizations where id=new.organization_id for update; if not exists(select 1 from public.barbershops where organization_id=new.organization_id and is_primary) and new.status='active' then new.is_primary=true; end if;return new;end $$;
create trigger first_unit before insert on public.barbershops for each row execute function private.set_first_unit();
create function private.owner_unit_command(action text,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare o uuid:=(p->>'organization_id')::uuid; u uuid:=nullif(p->>'unit_id','')::uuid; b public.barbershops; begin
 if not private.owner_of(o) then raise exception 'forbidden' using errcode='42501';end if;
 perform 1 from public.organizations where id=o for update;
 if action='list' then return coalesce((select jsonb_agg(to_jsonb(x) order by x.name) from public.barbershops x where x.organization_id=o),'[]');end if;
 if u is not null then select * into b from public.barbershops where id=u and organization_id=o for update;if not found then raise exception 'forbidden' using errcode='42501';end if;end if;
 if action='save' then
 if u is null then if not exists(select 1 from public.barbershops where organization_id=o) then raise exception 'first_unit_admin' using errcode='42501';end if;
 insert into public.barbershops(organization_id,name,slug,timezone,address,whatsapp) values(o,p->>'name',p->>'slug',coalesce(p->>'timezone','America/Sao_Paulo'),coalesce(p->>'address',''),coalesce(p->>'whatsapp','')) returning id into u;
 else update public.barbershops set name=p->>'name',timezone=p->>'timezone',address=coalesce(p->>'address',''),whatsapp=coalesce(p->>'whatsapp','') where id=u;end if;
 elsif action='primary' then if b.status<>'active' or u is null then raise exception 'invalid_unit' using errcode='22023';end if;update public.barbershops set is_primary=false where organization_id=o and is_primary;update public.barbershops set is_primary=true where id=u;
 elsif action='archive' then if u is null or b.status<>'active' or b.is_primary then raise exception 'change_primary_first' using errcode='22023';end if;if exists(select 1 from public.appointments where unit_id=u and status in ('scheduled','arrived','waiting','in_service')) then raise exception 'pending_appointments' using errcode='23514';end if;update public.barbershops set status='archived' where id=u;
 else raise exception 'invalid_action' using errcode='22023';end if;
 perform private.audit(o,u,'unit.'||action);return jsonb_build_object('id',u);end $$;
create function public.barberos_owner_units(action text,p jsonb) returns jsonb language sql security invoker set search_path='' as $$ select private.owner_unit_command(action,p) $$;
revoke all on function private.set_first_unit(),private.owner_unit_command(text,jsonb),public.barberos_owner_units(text,jsonb) from public,anon,authenticated;
grant execute on function private.owner_unit_command(text,jsonb),public.barberos_owner_units(text,jsonb) to authenticated;
commit;
