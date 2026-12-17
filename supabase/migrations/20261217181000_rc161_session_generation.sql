-- RC16.1. One-time, atomic cutover. Legacy sessions deliberately have no binding.
begin;
set local lock_timeout = '5s';
do $pre$
begin
 if to_regprocedure('private.live_session()') is null
    or not exists(select from pg_trigger where tgrelid='auth.users'::regclass
        and tgname='barberos_credential_changed' and tgenabled in ('O','A'))
    or not has_table_privilege(current_user,'auth.sessions','TRIGGER')
    or not has_table_privilege(current_user,'auth.sessions','REFERENCES') then
   raise exception 'RC16.1: verify Auth permissions and credential trigger before upgrading';
 end if;
 perform s.id,s.user_id,s.not_after,p.sessions_valid_after from auth.sessions s
   join public.profiles p on p.id=s.user_id limit 0;
end $pre$;

create table private.rc161_epoch(
 user_id uuid primary key references auth.users(id) on delete cascade,
 generation bigint not null default 1
);
create table private.rc161_binding(
 session_id uuid primary key references auth.sessions(id) on delete cascade,
 user_id uuid not null,
 generation bigint not null
);
alter table private.rc161_epoch enable row level security;
alter table private.rc161_binding enable row level security;
revoke all on private.rc161_epoch, private.rc161_binding from public, anon, authenticated;

-- Serialize creation and revocation on the same per-account row. Refreshes
-- update the existing Auth session and never renew its original binding.
create function private.rc161_bind() returns trigger language plpgsql security definer set search_path='' as $$
declare g bigint;
begin
 insert into private.rc161_epoch as e(user_id) values(new.user_id)
 on conflict(user_id) do update set generation=e.generation returning generation into g;
 insert into private.rc161_binding values(new.id,new.user_id,g);
 return new;
end $$;
create trigger barberos_rc161_bind after insert on auth.sessions
 for each row execute function private.rc161_bind();

create function private.rc161_revoke(uid uuid) returns void language sql security definer set search_path='' as $$
 insert into private.rc161_epoch as e(user_id,generation) values(uid,2)
 on conflict(user_id) do update set generation=e.generation+1
$$;
create function private.rc161_changed() returns trigger language plpgsql security definer set search_path='' as $$
declare uid uuid; before_id uuid; after_id uuid;
begin
 case tg_table_name
 when 'profiles' then perform private.rc161_revoke(old.id);
 when 'users' then perform private.rc161_revoke(old.id);
 when 'organizations' then
   for uid in select user_id from public.memberships where organization_id=old.id order by user_id
    loop perform private.rc161_revoke(uid); end loop;
 when 'barbershops' then
   for uid in select m.user_id from public.memberships m where m.organization_id=old.organization_id
    and (m.role='owner' or exists(select from public.unit_memberships um where um.membership_id=m.id and um.unit_id=old.id))
    order by m.user_id loop perform private.rc161_revoke(uid); end loop;
 when 'role_permissions' then
   for uid in select user_id from public.memberships where role in (old.role,new.role) order by user_id
    loop perform private.rc161_revoke(uid); end loop;
 when 'memberships','platform_admins' then
   perform private.rc161_revoke(old.user_id);
   if tg_op='UPDATE' and old.user_id<>new.user_id then perform private.rc161_revoke(new.user_id); end if;
 else
   if tg_op<>'INSERT' then before_id:=old.membership_id; end if;
   if tg_op<>'DELETE' then after_id:=new.membership_id; end if;
   for uid in select user_id from public.memberships where id in(before_id,after_id) order by user_id
    loop perform private.rc161_revoke(uid); end loop;
 end case;
 return null;
end $$;
revoke all on function private.rc161_bind(),private.rc161_revoke(uuid),private.rc161_changed() from public,anon,authenticated;

-- The existing credential trigger writes this column even at equal timestamps.
create trigger rc161_credentials after update of sessions_valid_after on public.profiles
 for each row execute function private.rc161_changed();
create trigger rc161_ban after update of banned_until on auth.users
 for each row when (old.banned_until is distinct from new.banned_until) execute function private.rc161_changed();
create trigger rc161_profile after update of status on public.profiles
 for each row when (old.status<>new.status) execute function private.rc161_changed();
create trigger rc161_org after update of status on public.organizations
 for each row when (old.status<>new.status) execute function private.rc161_changed();
create trigger rc161_shop after update of status on public.barbershops
 for each row when (old.status<>new.status) execute function private.rc161_changed();
create trigger rc161_access after update of role,status,user_id,organization_id on public.memberships
 for each row when ((old.role,old.status,old.user_id,old.organization_id) is distinct from
 (new.role,new.status,new.user_id,new.organization_id)) execute function private.rc161_changed();
create trigger rc161_removed after delete on public.memberships for each row execute function private.rc161_changed();
create trigger rc161_admin after update or delete on public.platform_admins for each row execute function private.rc161_changed();
create trigger rc161_units after insert or update or delete on public.unit_memberships for each row execute function private.rc161_changed();
create trigger rc161_permissions after insert or update or delete on public.permission_overrides for each row execute function private.rc161_changed();
create trigger rc161_roles after insert or update or delete on public.role_permissions for each row execute function private.rc161_changed();

create or replace function private.live_session() returns boolean language sql stable security definer set search_path='' as $$
 select exists(
  select from auth.sessions s
  join private.rc161_binding b on b.session_id=s.id and b.user_id=s.user_id
  join private.rc161_epoch e on e.user_id=b.user_id and e.generation=b.generation
  join auth.users u on u.id=s.user_id
  join public.profiles p on p.id=s.user_id
  where s.id::text=auth.jwt()->>'session_id' and s.user_id=auth.uid()
    and p.status='active' and u.email_confirmed_at is not null
    and (u.banned_until is null or u.banned_until<=now())
    and (s.not_after is null or s.not_after>now())
 )
$$;
revoke all on function private.live_session() from public,anon,authenticated;
grant execute on function private.live_session() to authenticated;
commit;
