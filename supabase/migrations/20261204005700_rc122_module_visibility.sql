begin;
-- Administrative visibility is independent of the owner's navigation preferences.
create table if not exists public.platform_module_visibility(unit_id uuid primary key references public.barbershops(id),hidden text[] not null default '{}',hide_help boolean not null default false,check(hidden<@array['loyalty','club','recovery','inventory','pos','goals','reports','commission','team','customers','finance','catalog','agenda','site_editor']::text[]));
alter table public.platform_module_visibility enable row level security;
revoke all on public.platform_module_visibility from public,anon,authenticated;
create or replace function private.rc122_module_visibility(action text,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=(p->>'unit_id')::uuid;o uuid;v text[];
begin
 if auth.uid() is null or not private.ready_actor() or not private.is_admin() then raise exception 'forbidden' using errcode='42501';end if;
 select organization_id into o from public.barbershops where id=u;if o is null then raise exception 'not_found' using errcode='PT404';end if;
 if action='get' then return coalesce((select to_jsonb(s) from public.platform_module_visibility s where s.unit_id=u),jsonb_build_object('hidden','[]'::jsonb,'hide_help',false));end if;
 if action<>'set' or jsonb_typeof(p->'hidden') is distinct from 'array' or jsonb_typeof(p->'hide_help') is distinct from 'boolean' then raise exception 'invalid_field' using errcode='22023';end if;
 select coalesce(array_agg(distinct value),'{}') into v from jsonb_array_elements_text(p->'hidden');
 if array_position(v,null) is not null or not v<@array['loyalty','club','recovery','inventory','pos','goals','reports','commission','team','customers','finance','catalog','agenda','site_editor']::text[] then raise exception 'invalid_field' using errcode='22023';end if;
 insert into public.platform_module_visibility values(u,v,(p->>'hide_help')::boolean) on conflict(unit_id) do update set hidden=excluded.hidden,hide_help=excluded.hide_help;
 perform private.audit(o,u,'platform.module_visibility');return '{}'::jsonb;
end $$;
create or replace function public.barberos_module_visibility(action text,p jsonb) returns jsonb language sql security invoker set search_path='' as $$select private.rc122_module_visibility(action,p)$$;
revoke all on function private.rc122_module_visibility(text,jsonb),public.barberos_module_visibility(text,jsonb) from public,anon,authenticated;
grant execute on function private.rc122_module_visibility(text,jsonb),public.barberos_module_visibility(text,jsonb) to authenticated;
create or replace function private.rc122_business(action text,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;u uuid;v public.platform_module_visibility;begin
 result:=private.rc12_business(action,p);
 if action<>'module_list' then return result;end if;
 u:=(p->>'unit_id')::uuid;select * into v from public.platform_module_visibility where unit_id=u;
 return result||jsonb_build_object('own_hidden',coalesce(result->'hidden','[]'::jsonb),'hidden',coalesce(result->'hidden','[]'::jsonb)||to_jsonb(coalesce(v.hidden,'{}')),'forced_hidden',to_jsonb(coalesce(v.hidden,'{}')),'hide_help',coalesce(v.hide_help,false));
end $$;
revoke all on function private.rc122_business(text,jsonb) from public,anon,authenticated;
grant execute on function private.rc122_business(text,jsonb) to authenticated;
create or replace function public.barberos_business(action text,p jsonb) returns jsonb language sql security invoker set search_path='' as $$select private.rc122_business(action,p)$$;
commit;
