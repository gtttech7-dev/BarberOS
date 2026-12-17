begin;
-- Initial staff profile and all working-hour rows must commit or roll back together.
-- Requires 052 (weekly-hours RPC). Reuses the existing provision nonce, limits and role checks.
create or replace function private.rc122_staff_initial_hours(action text,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare o uuid:=(p->>'organization_id')::uuid; m uuid; u uuid; result jsonb; schedule jsonb:=p->'initial_schedule'; days integer[]; off_days integer[]; item jsonb; st time; en time; previous_end time;
begin
 if auth.uid() is null or not private.ready_actor() or not private.owner_of(o) or action not in ('staff_preflight','staff_create') or p->>'role' is distinct from 'barber' then raise exception 'forbidden' using errcode='42501';end if;
 if jsonb_typeof(schedule->'days') is distinct from 'array' or jsonb_array_length(schedule->'days') not between 1 and 7 or jsonb_typeof(schedule->'segments') is distinct from 'array' or jsonb_array_length(schedule->'segments') not between 1 and 12 or jsonb_typeof(p->'units') is distinct from 'array' or jsonb_array_length(p->'units')<1 then raise exception 'invalid_hours' using errcode='22023';end if;
 select array_agg(distinct v::int) into days from jsonb_array_elements_text(schedule->'days') v;
 if array_position(days,null) is not null or not days<@array[0,1,2,3,4,5,6] then raise exception 'invalid_days' using errcode='22023';end if;
 select array_agg(d) into off_days from generate_series(0,6) d where not d=any(days);
 for item in select value from jsonb_array_elements(schedule->'segments') order by value->>'starts' loop
  if coalesce(item->>'starts','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' or coalesce(item->>'ends','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then raise exception 'invalid_hours' using errcode='22023';end if;
  st:=(item->>'starts')::time;en:=(item->>'ends')::time;
  if st>=en or (previous_end is not null and st<previous_end) then raise exception 'invalid_hours' using errcode='22023';end if;previous_end:=en;
 end loop;
 for u in select distinct value::uuid from jsonb_array_elements_text(p->'units') loop
  if not exists(select 1 from public.barbershops b where b.id=u and b.organization_id=o and b.status='active') then raise exception 'invalid_unit' using errcode='42501';end if;
 end loop;
 result:=private.admin_command(action,p-'initial_schedule');if action='staff_preflight' then return result;end if;
 m:=(result->>'id')::uuid;
 for u in select distinct value::uuid from jsonb_array_elements_text(p->'units') loop
  perform private.rc121_weekly_hours('replace',jsonb_build_object('unit_id',u,'professional_id',m,'days',days,'segments',schedule->'segments'));
  if cardinality(off_days)>0 then perform private.rc121_weekly_hours('replace',jsonb_build_object('unit_id',u,'professional_id',m,'days',off_days,'segments','[]'::jsonb));end if;
 end loop;
 return result;
end $$;
create or replace function public.barberos_staff_rc122(action text,p jsonb) returns jsonb language sql security invoker set search_path='' as $$select private.rc122_staff_initial_hours(action,p)$$;
revoke all on function private.rc122_staff_initial_hours(text,jsonb),public.barberos_staff_rc122(text,jsonb) from public,anon,authenticated;
grant execute on function private.rc122_staff_initial_hours(text,jsonb),public.barberos_staff_rc122(text,jsonb) to authenticated;
commit;
