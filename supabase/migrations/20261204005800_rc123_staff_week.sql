begin;
-- Validation runs before Auth provisioning. Saving the membership and all weekly hours is atomic.
create or replace function private.rc123_validate_week(o uuid,units jsonb,schedule jsonb) returns void language plpgsql stable set search_path='' as $$
declare w jsonb; d jsonb; s jsonb; u uuid; seen uuid[]:='{}'; allowed uuid[]; day_seen int[]; weekday int; prev time; st time; en time; has_work boolean;
begin
 if jsonb_typeof(units) is distinct from 'array' or jsonb_array_length(units)<1 or jsonb_typeof(schedule->'weeks') is distinct from 'array' then raise exception 'invalid_hours' using errcode='22023';end if;
 select array_agg(distinct x::uuid) into allowed from jsonb_array_elements_text(units) x;
 if array_position(allowed,null) is not null then raise exception 'invalid_unit' using errcode='22023';end if;
 for w in select value from jsonb_array_elements(schedule->'weeks') loop
  u:=(w->>'unit_id')::uuid;
  if u is null or not u=any(allowed) or u=any(seen) or not exists(select 1 from public.barbershops b where b.id=u and b.organization_id=o and b.status='active') then raise exception 'invalid_unit' using errcode='42501';end if;
  seen:=array_append(seen,u);day_seen:='{}';has_work:=false;
  if jsonb_typeof(w->'days') is distinct from 'array' or jsonb_array_length(w->'days')<>7 then raise exception 'invalid_hours' using errcode='22023';end if;
  for d in select value from jsonb_array_elements(w->'days') loop
   weekday:=(d->>'weekday')::int;
   if weekday is null or weekday not between 0 and 6 or weekday=any(day_seen) or jsonb_typeof(d->'segments') is distinct from 'array' or jsonb_array_length(d->'segments')>11 then raise exception 'invalid_hours' using errcode='22023';end if;
   day_seen:=array_append(day_seen,weekday);prev:=null;
   for s in select value from jsonb_array_elements(d->'segments') order by value->>'starts' loop
    if coalesce(s->>'starts','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' or coalesce(s->>'ends','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then raise exception 'invalid_hours' using errcode='22023';end if;
    st:=(s->>'starts')::time;en:=(s->>'ends')::time;
    if st>=en or (prev is not null and st<prev) then raise exception 'invalid_hours' using errcode='22023';end if;
    prev:=en;has_work:=true;
   end loop;
  end loop;
  if not has_work then raise exception 'empty_week' using errcode='22023';end if;
 end loop;
 if not (allowed<@seen and seen<@allowed) then raise exception 'invalid_unit' using errcode='22023';end if;
end $$;
create or replace function private.rc123_write_week(m uuid,schedule jsonb) returns void language plpgsql set search_path='' as $$
declare w jsonb;u uuid;begin
 perform private.lock_professional(m);
 for w in select value from jsonb_array_elements(schedule->'weeks') loop
  u:=(w->>'unit_id')::uuid;
  if not private.professional_ok(u,m) then raise exception 'invalid_unit' using errcode='42501';end if;
  -- All seven days are explicit. An empty day has no working_hours rows.
  delete from public.working_hours h where h.unit_id=u and h.professional_id=m;
  insert into public.working_hours(unit_id,professional_id,weekday,starts,ends)
   select u,m,(d->>'weekday')::int,(s->>'starts')::time,(s->>'ends')::time from jsonb_array_elements(w->'days') d cross join lateral jsonb_array_elements(d->'segments') s;
 end loop;
end $$;
create or replace function private.rc122_staff_initial_hours(action text,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare o uuid:=(p->>'organization_id')::uuid; m uuid; result jsonb; schedule jsonb:=p->'initial_schedule';begin
 if auth.uid() is null or not private.ready_actor() or not private.owner_of(o) or action not in ('staff_preflight','staff_create') then raise exception 'forbidden' using errcode='42501';end if;
 -- Accept the old client payload during rolling upgrades.
 if not (schedule ? 'weeks') then
  if jsonb_typeof(schedule->'days') is distinct from 'array' or jsonb_typeof(schedule->'segments') is distinct from 'array' then raise exception 'invalid_hours' using errcode='22023';end if;
  select jsonb_build_object('weeks',jsonb_agg(jsonb_build_object('unit_id',u,'days',(select jsonb_agg(jsonb_build_object('weekday',d,'segments',case when schedule->'days' @> jsonb_build_array(d) then schedule->'segments' else '[]'::jsonb end)) from generate_series(0,6) d)))) into schedule from jsonb_array_elements_text(p->'units') u;
 end if;
 perform private.rc123_validate_week(o,p->'units',schedule);
 result:=private.admin_command(action,p-'initial_schedule');if action='staff_preflight' then return result;end if;
 m:=(result->>'id')::uuid;perform private.rc123_write_week(m,schedule);return result;
end $$;
-- Manager delegation retains the old role restrictions and requires permission to manage schedules.
create or replace function private.rc123_manager_team(action text,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=(p->>'unit_id')::uuid; o uuid; result jsonb; schedule jsonb:=p->'initial_schedule';begin
 if not (p ? 'initial_schedule') then return private.rc121_manager_team(action,p);end if;
 select organization_id into o from public.barbershops where id=u and status='active';
 if auth.uid() is null or not private.ready_actor() or o is null or not private.has_permission(o,u,'team.delegate') or not private.has_permission(o,u,'services.manage') or action not in ('preflight','create') then raise exception 'forbidden' using errcode='42501';end if;
 perform private.rc123_validate_week(o,jsonb_build_array(u),schedule);
 result:=private.rc121_manager_team(action,p-'initial_schedule');if action='create' then perform private.rc123_write_week((result->>'id')::uuid,schedule);end if;return result;
end $$;
revoke all on function private.rc123_validate_week(uuid,jsonb,jsonb),private.rc123_write_week(uuid,jsonb),private.rc123_manager_team(text,jsonb) from public,anon,authenticated;
grant execute on function private.rc123_manager_team(text,jsonb) to authenticated;
create or replace function public.barberos_manager_team(action text,p jsonb) returns jsonb language sql security invoker set search_path='' as $$select private.rc123_manager_team(action,p)$$;
commit;
