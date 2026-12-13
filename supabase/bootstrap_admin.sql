-- Run in Supabase SQL Editor as project owner AFTER creating the Auth user
-- under Authentication > Users > Add user (Auto Confirm User).
-- Replace both literals with the UUID shown in Auth and the display name.
-- No password or key belongs in SQL. Run once, in the intended new project.
begin;
do $$
declare uid uuid := '00000000-0000-0000-0000-000000000000';
        admin_name text := 'Administrador BarberOS';
begin
 if uid='00000000-0000-0000-0000-000000000000' then raise exception 'Substitua o UUID pelo usuário Auth criado administrativamente'; end if;
 if not exists(select 1 from auth.users where id=uid and email_confirmed_at is not null and email is not null) then raise exception 'Usuário Auth não encontrado ou não confirmado'; end if;
 -- Advisory lock serializes first-admin setup. Never promote an existing tenant.
 perform pg_advisory_xact_lock(83100401);
 if exists(select 1 from public.platform_admins) then raise exception 'Bootstrap já executado; não promove outro usuário'; end if;
 if exists(select 1 from public.profiles where id=uid) or exists(select 1 from public.memberships where user_id=uid) then raise exception 'Use uma identidade nova, separada de clientes'; end if;
 insert into public.profiles(id,display_name) values(uid,admin_name);
 insert into public.platform_admins(user_id) values(uid);
 insert into public.audit_events(actor_id,action) values(uid,'platform.bootstrap');
end $$;
commit;
