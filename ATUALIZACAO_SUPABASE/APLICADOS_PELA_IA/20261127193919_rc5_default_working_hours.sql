begin;
set local lock_timeout='3s';
alter table public.barbershops add column opening_time time not null default '08:00',add column closing_time time not null default '18:00',add column open_weekdays integer[] not null default array[0,1,2,3,4,5,6],add check(closing_time>opening_time),add check(open_weekdays<@array[0,1,2,3,4,5,6]);
create function private.effective_hours(u uuid,m uuid) returns table(weekday integer,starts time,ends time) language sql stable set search_path='' as $$
 select h.weekday,h.starts,h.ends from public.working_hours h where h.unit_id=u and h.professional_id=m
 union all select d,b.opening_time,b.closing_time from public.barbershops b cross join lateral unnest(b.open_weekdays) d where b.id=u and not exists(select 1 from public.working_hours h where h.unit_id=u and h.professional_id=m)
$$;
revoke all on function private.effective_hours(uuid,uuid) from public,anon,authenticated;
create or replace function private.slot_state(u uuid,m uuid,st timestamptz,en timestamptz,ignore_id uuid default null) returns text language plpgsql stable set search_path='' as $$ declare tz text; l1 timestamp; l2 timestamp; begin
 select timezone into tz from public.barbershops where id=u;
 if not private.professional_ok(u,m) then return 'unavailable'; end if;
 l1:=st at time zone tz;l2:=en at time zone tz;
 if l1::date<>l2::date or not exists(select 1 from private.effective_hours(u,m) h where h.weekday=extract(dow from l1)::int and h.starts<=l1::time and h.ends>=l2::time) then return 'outside'; end if;
 if exists(select 1 from public.professional_occupancies occ where occ.professional_id=m and occ.period && tstzrange(st,en,'[)') and occ.appointment_id is distinct from ignore_id and occ.block_id is null) then return 'occupied'; end if;
 if exists(select 1 from public.professional_occupancies occ where occ.professional_id=m and occ.block_id is not null and occ.period && tstzrange(st,en,'[)')) then return 'blocked'; end if;
 return 'free';end $$;
-- Replace just the calendar projection, without touching existing finance or authorization branches.
do $patch$ declare ddl text; old_expression text:='(select jsonb_agg(to_jsonb(h)) from public.working_hours h where h.unit_id=u)'; new_expression text:='(select jsonb_agg(jsonb_build_object(''id'',mm.id::text||'':''||h.weekday||'':''||h.starts,''professional_id'',mm.id,''weekday'',h.weekday,''starts'',h.starts,''ends'',h.ends)) from public.memberships mm cross join lateral private.effective_hours(u,mm.id) h where mm.organization_id=o and private.professional_ok(u,mm.id))'; begin
 if (select md5(replace(prosrc,chr(13),'')) from pg_proc where oid='private.workspace_command(text,jsonb)'::regprocedure)<>'876e53d4294cf5b78ddd3319dd76688b' then raise exception 'unexpected_workspace_version';end if;
 ddl:=pg_get_functiondef('private.workspace_command(text,jsonb)'::regprocedure);
 if strpos(ddl,old_expression)=0 then raise exception 'workspace_projection_missing';end if;
 execute replace(ddl,old_expression,new_expression);
end $patch$;
commit;
