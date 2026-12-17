-- CANDIDATA RC14. Aplicar somente no banco isolado primeiro, após backup e reconciliação.
-- A versão da migration deve ser gerada pela CLI no projeto de homologação, que não está disponível aqui.
-- Contexto usa SECURITY INVOKER e RLS existente. Helpers privados privilegiados leem ou alteram somente o perfil global, com controle de identidade e escopo.
begin;
set local lock_timeout='2s';
set local statement_timeout='15s';
-- A única informação compartilhada é o perfil de economia. A tabela nunca é exposta pela Data API.
create table private.rc14_performance_settings(singleton boolean primary key default true check(singleton),mode text not null default 'balanced' check(mode in ('economy','balanced','performance')));
insert into private.rc14_performance_settings default values;
alter table private.rc14_performance_settings enable row level security;
revoke all on private.rc14_performance_settings from public,anon,authenticated;
create function private.rc14_read_performance() returns text
language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not coalesce(private.active_profile(),false) then raise exception 'forbidden' using errcode='42501';end if;
 return (select mode from private.rc14_performance_settings where singleton);
end $$;
create function private.rc14_set_performance(p_mode text) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not coalesce(private.is_admin(),false) or not coalesce(private.ready_actor(),false) then raise exception 'forbidden' using errcode='42501';end if;
 if p_mode is null or p_mode not in ('economy','balanced','performance') then raise exception 'invalid_field' using errcode='22023';end if;
 update private.rc14_performance_settings set mode=p_mode where singleton;
 return jsonb_build_object('mode',p_mode);
end $$;
create function public.barberos_rc14_set_performance(p_mode text) returns jsonb
language sql security invoker set search_path='' as $$ select private.rc14_set_performance(p_mode) $$;
revoke all on function private.rc14_read_performance(),private.rc14_set_performance(text),public.barberos_rc14_set_performance(text) from public,anon,authenticated;
grant execute on function private.rc14_read_performance(),private.rc14_set_performance(text),public.barberos_rc14_set_performance(text) to authenticated;
create function public.barberos_rc14_context() returns jsonb
language plpgsql stable security invoker set search_path='' as $$
declare actor uuid:=auth.uid(); result jsonb;
begin
 if actor is null or not coalesce(private.live_session(),false) then
  raise exception 'forbidden' using errcode='42501';
 end if;
 with m as materialized (select id,organization_id,role,status from public.memberships where user_id=actor),
 p as (select id,display_name,status,must_change_password from public.profiles where id=actor),
 a as (select user_id from public.platform_admins where user_id=actor),
 o as (select id,name,status,multiunit_enabled from public.organizations where id in (select organization_id from m)),
 u as (select id,organization_id,name,slug,timezone,status,is_primary from public.barbershops where organization_id in (select organization_id from m)),
 v as (select permission,allowed,unit_id from public.permission_overrides where membership_id in (select id from m))
 select jsonb_build_object('user_id',actor,'performance_mode',private.rc14_read_performance(),
 'profiles',coalesce((select jsonb_agg(to_jsonb(p)) from p),'[]'::jsonb),
 'admins',coalesce((select jsonb_agg(to_jsonb(a)) from a),'[]'::jsonb),
 'members',coalesce((select jsonb_agg(to_jsonb(m)) from m),'[]'::jsonb),
 'orgs',coalesce((select jsonb_agg(to_jsonb(o)) from o),'[]'::jsonb),
 'units',coalesce((select jsonb_agg(to_jsonb(u) order by u.name,u.id) from u),'[]'::jsonb),
 'overrides',coalesce((select jsonb_agg(to_jsonb(v) order by v.permission,v.unit_id nulls first,v.allowed) from v),'[]'::jsonb)) into result;
 return result;
end $$;
revoke all on function public.barberos_rc14_context() from public,anon,authenticated;
grant execute on function public.barberos_rc14_context() to authenticated;
notify pgrst,'reload schema';
commit;
