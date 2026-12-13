begin;
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;
create type public.account_status as enum ('active','suspended','archived');
create type public.member_role as enum ('owner','manager','barber','receptionist');
create table public.profiles (
 id uuid primary key references auth.users(id) on delete restrict,
 display_name text not null check (char_length(trim(display_name)) between 1 and 120), phone text check (phone is null or char_length(phone)<=40),
 status public.account_status not null default 'active', created_at timestamptz not null default now()
);
create table public.platform_admins (user_id uuid primary key references public.profiles(id) on delete restrict, active boolean not null default true, created_at timestamptz not null default now());
create table public.organizations (id uuid primary key default gen_random_uuid(), name text not null check(char_length(trim(name)) between 1 and 120), status public.account_status not null default 'active', created_at timestamptz not null default now());
create table public.barbershops (id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete restrict, name text not null check(char_length(trim(name)) between 1 and 120), slug text not null unique check(slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug)<=80), timezone text not null default 'America/Sao_Paulo', status public.account_status not null default 'active', created_at timestamptz not null default now(), unique(organization_id,id));
create table public.memberships (id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete restrict, user_id uuid not null unique references public.profiles(id) on delete restrict, role public.member_role not null, status public.account_status not null default 'active', created_at timestamptz not null default now(), unique(organization_id,id));
create unique index memberships_one_owner on public.memberships(organization_id) where role='owner';
create table public.unit_memberships (organization_id uuid not null, membership_id uuid not null, unit_id uuid not null, status public.account_status not null default 'active', primary key(membership_id,unit_id), foreign key(organization_id,membership_id) references public.memberships(organization_id,id) on delete restrict, foreign key(organization_id,unit_id) references public.barbershops(organization_id,id) on delete restrict);
create index unit_memberships_unit_idx on public.unit_memberships(unit_id);
create table public.permissions (key text primary key, owner_only boolean not null default false);
create table public.role_permissions (role public.member_role not null, permission text not null references public.permissions(key), primary key(role,permission));
create table public.permission_overrides (id uuid primary key default gen_random_uuid(), organization_id uuid not null, membership_id uuid not null, unit_id uuid, permission text not null references public.permissions(key), allowed boolean not null, foreign key(organization_id,membership_id) references public.memberships(organization_id,id) on delete restrict, foreign key(organization_id,unit_id) references public.barbershops(organization_id,id) on delete restrict, unique nulls not distinct(membership_id,unit_id,permission));
create table public.audit_events (id uuid primary key default gen_random_uuid(), organization_id uuid references public.organizations(id), unit_id uuid, actor_id uuid references public.profiles(id), action text not null, created_at timestamptz not null default now(), foreign key(organization_id,unit_id) references public.barbershops(organization_id,id), check(unit_id is null or organization_id is not null));
create index audit_scope_idx on public.audit_events(organization_id,created_at desc);
create index barbershops_org_idx on public.barbershops(organization_id,status);
create index memberships_org_idx on public.memberships(organization_id,status);
-- Privileged helpers only read current identity and scope; not exposed through PostgREST.
create function private.live_session() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from auth.sessions s where s.id::text=auth.jwt()->>'session_id' and s.user_id=auth.uid())
$$;
create function private.active_profile() returns boolean language sql stable security definer set search_path='' as $$
 select private.live_session() and exists(select 1 from public.profiles p where p.id=auth.uid() and p.status='active')
$$;
create function private.is_admin() returns boolean language sql stable security definer set search_path='' as $$
 select private.active_profile() and exists(select 1 from public.platform_admins a where a.user_id=auth.uid() and a.active)
$$;
create function private.member_id(org uuid) returns uuid language sql stable security definer set search_path='' as $$
 select m.id from public.memberships m join public.organizations o on o.id=m.organization_id where m.organization_id=org and m.user_id=auth.uid() and m.status='active' and o.status='active' and private.active_profile() and not exists(select 1 from public.platform_admins a where a.user_id=auth.uid())
$$;
create function private.has_unit(org uuid, unit uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.memberships m join public.barbershops b on b.organization_id=m.organization_id where m.id=private.member_id(org) and b.id=unit and b.status='active' and (m.role='owner' or exists(select 1 from public.unit_memberships um where um.membership_id=m.id and um.unit_id=unit and um.status='active')))
$$;
create function private.has_permission(org uuid, unit uuid, capability text) returns boolean language sql stable security definer set search_path='' as $$
 select coalesce((select case when m.role='owner' then true when unit is null then false when p.owner_only then false when p.key='unit.view' then true else coalesce((select x.allowed from public.permission_overrides x where x.membership_id=m.id and x.permission=p.key and x.unit_id=unit),(select x.allowed from public.permission_overrides x where x.membership_id=m.id and x.permission=p.key and x.unit_id is null),exists(select 1 from public.role_permissions rp where rp.role=m.role and rp.permission=p.key)) end from public.memberships m cross join public.permissions p where m.id=private.member_id(org) and p.key=capability and (unit is null or private.has_unit(org,unit))),false)
$$;
-- Prevent identities crossing platform/tenant even via concurrent privileged provisioning.
create function private.separate_identity() returns trigger language plpgsql set search_path='' as $$
begin
 perform 1 from public.profiles where id=new.user_id for update;
 if tg_table_name='platform_admins' then
  if exists(select 1 from public.memberships where user_id=new.user_id) then raise exception 'identity_already_member'; end if;
 else
  if exists(select 1 from public.platform_admins where user_id=new.user_id) then raise exception 'identity_already_admin'; end if;
 end if;
 return new;
end $$;
create trigger platform_identity before insert or update of user_id on public.platform_admins for each row execute function private.separate_identity();
create trigger tenant_identity before insert or update of user_id on public.memberships for each row execute function private.separate_identity();
-- Owner-only permissions cannot be assigned; unit overrides require explicit unit membership.
create function private.validate_override() returns trigger language plpgsql set search_path='' as $$
begin
 if new.permission='unit.view' or exists(select 1 from public.permissions where key=new.permission and owner_only) then raise exception 'permission_not_overridable'; end if;
 if new.unit_id is not null and not exists(select 1 from public.unit_memberships where membership_id=new.membership_id and unit_id=new.unit_id and status='active') then raise exception 'unit_not_assigned'; end if;
 return new;
end $$;
create trigger validate_override before insert or update on public.permission_overrides for each row execute function private.validate_override();
create function private.validate_timezone() returns trigger language plpgsql set search_path='' as $$
begin
 if not exists(select 1 from pg_catalog.pg_timezone_names where name=new.timezone) then raise exception 'invalid_timezone'; end if;
 return new;
end $$;
create trigger validate_timezone before insert or update of timezone on public.barbershops for each row execute function private.validate_timezone();
-- No user write grants at this stage. Provisioning UI and mutations belong to stage 02.
do $$ declare t text; begin foreach t in array array['profiles','platform_admins','organizations','barbershops','memberships','unit_memberships','permissions','role_permissions','permission_overrides','audit_events'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from public, anon, authenticated',t);
 execute format('grant select on public.%I to authenticated',t);
 end loop; end $$;
create policy profile_self on public.profiles for select to authenticated using(id=auth.uid() and private.active_profile());
create policy admin_self on public.platform_admins for select to authenticated using(user_id=auth.uid() and private.is_admin());
create policy org_member on public.organizations for select to authenticated using(private.member_id(id) is not null);
create policy unit_member on public.barbershops for select to authenticated using(private.has_unit(organization_id,id));
create policy membership_self on public.memberships for select to authenticated using(id=private.member_id(organization_id));
create policy unit_membership_self on public.unit_memberships for select to authenticated using(membership_id=private.member_id(organization_id) and private.has_unit(organization_id,unit_id));
create policy override_self on public.permission_overrides for select to authenticated using(membership_id=private.member_id(organization_id) and (unit_id is null or private.has_unit(organization_id,unit_id)));
create policy permission_read on public.permissions for select to authenticated using(private.active_profile());
create policy role_permission_read on public.role_permissions for select to authenticated using(private.active_profile());
-- Audit explicitly deny read until stage 07, and no write via browser.
revoke all on all functions in schema private from public,anon,authenticated;
grant execute on function private.live_session(),private.active_profile(),private.is_admin(),private.member_id(uuid),private.has_unit(uuid,uuid),private.has_permission(uuid,uuid,text) to authenticated;
insert into public.permissions(key,owner_only) values ('unit.view',false),('agenda.view',false),('agenda.manage',false),('customers.view',false),('customers.manage',false),('queue.manage',false),('attendance.manage',false),('services.view',false),('services.manage',false),('inventory.view',false),('inventory.manage',false),('sales.view',false),('sales.manage',false),('payments.receive',false),('commission.own',false),('attendance.own',false),('loyalty.use',false),('availability.own',false),('cash.open',false),('cash.close',false),('cash.adjust',false),('payments.refund',false),('discount.apply',false),('finance.view',false),('finance.cost',false),('finance.profit',false),('commission.other',false),('commission.pay',false),('inventory.cost',false),('loyalty.manage',false),('club.manage',false),('reviews.manage',false),('recovery.manage',false),('reports.view',false),('reports.export',false),('goals.manage',false),('audit.view',false),('team.manage',true),('permissions.manage',true),('organization.manage',true),('modules.manage',true);
insert into public.role_permissions(role,permission) values ('manager','unit.view'),('manager','agenda.view'),('manager','agenda.manage'),('manager','customers.view'),('manager','customers.manage'),('manager','queue.manage'),('manager','attendance.manage'),('manager','services.view'),('manager','services.manage'),('manager','inventory.view'),('manager','inventory.manage'),('manager','sales.view'),('manager','sales.manage'),('manager','payments.receive'),('manager','commission.own'),('barber','unit.view'),('barber','agenda.view'),('barber','agenda.manage'),('barber','customers.view'),('barber','customers.manage'),('barber','attendance.own'),('barber','services.view'),('barber','commission.own'),('barber','loyalty.use'),('receptionist','unit.view'),('receptionist','agenda.view'),('receptionist','agenda.manage'),('receptionist','customers.view'),('receptionist','customers.manage'),('receptionist','queue.manage'),('receptionist','services.view');
commit;
