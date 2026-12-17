-- HOMOLOGAÇÃO ONLY. After creating a distinct, confirmed test user in Authentication > Users,
-- replace UID and slug. This is not the stage 02 provisioning feature.
begin;
do $$
declare uid uuid := '00000000-0000-0000-0000-000000000000'; org uuid; unit uuid;
begin
 if uid='00000000-0000-0000-0000-000000000000' then raise exception 'Informe o UUID de homologação'; end if;
 if not exists(select 1 from auth.users where id=uid and email_confirmed_at is not null) then raise exception 'Usuário Auth não confirmado'; end if;
 if exists(select 1 from public.profiles where id=uid) then raise exception 'Use conta de teste nova'; end if;
 insert into public.profiles(id,display_name) values(uid,'Proprietário de homologação');
 insert into public.organizations(name) values('Barbearia de homologação') returning id into org;
 insert into public.barbershops(organization_id,name,slug) values(org,'Unidade de homologação','homologacao-barberos') returning id into unit;
 insert into public.memberships(organization_id,user_id,role) values(org,uid,'owner');
 insert into public.audit_events(organization_id,unit_id,actor_id,action) values(org,unit,uid,'test.fixture');
end $$;
commit;
