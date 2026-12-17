begin;
set local lock_timeout='5s';
create table private.operating_exceptions (
 id uuid primary key default gen_random_uuid(), unit_id uuid not null references public.barbershops(id),
 reason text not null check(length(trim(reason)) between 1 and 120),
 kind text not null check(kind in ('closed','special','professionals')),
 start_date date not null, end_date date not null check(end_date>=start_date and end_date-start_date<=365),
 start_time time, end_time time, professional_ids uuid[] not null default '{}',
 annual boolean not null default false, published boolean not null default false,
 public_message text not null default '' check(length(public_message)<=500),
 cancelled_at timestamptz, created_at timestamptz not null default now(),
 check((start_time is null and end_time is null and kind<>'special') or (start_time is not null and end_time is not null and start_time<end_time)),
 check((kind='professionals' and cardinality(professional_ids)>0) or (kind<>'professionals' and cardinality(professional_ids)=0)),
 check(array_position(professional_ids,null) is null)
);
alter table private.operating_exceptions enable row level security;
revoke all on private.operating_exceptions from public,anon,authenticated;
create index operating_exceptions_unit on private.operating_exceptions(unit_id) where cancelled_at is null;
create function private.exception_day(e private.operating_exceptions,d date) returns boolean language sql immutable set search_path='' as $$
 select d>=e.start_date and (case when not e.annual then d<=e.end_date else
 case when to_char(e.start_date,'MMDD')<=to_char(e.end_date,'MMDD') then to_char(d,'MMDD') between to_char(e.start_date,'MMDD') and to_char(e.end_date,'MMDD')
 else to_char(d,'MMDD')>=to_char(e.start_date,'MMDD') or to_char(d,'MMDD')<=to_char(e.end_date,'MMDD') end end)
$$;
create function private.exception_hits(e private.operating_exceptions,m uuid,st timestamptz,en timestamptz,tz text) returns boolean language sql stable set search_path='' as $$
 select e.cancelled_at is null and (e.kind<>'professionals' or m=any(e.professional_ids)) and exists(
 select 1 from generate_series(0,((en-interval '1 microsecond') at time zone tz)::date-(st at time zone tz)::date) n
 cross join lateral (select (st at time zone tz)::date+n as d) x
 where private.exception_day(e,x.d) and case when e.kind='special' then
 not (st >= ((x.d+e.start_time) at time zone tz) and en <= ((x.d+e.end_time) at time zone tz))
 else tstzrange(st,en,'[)') && tstzrange((x.d+coalesce(e.start_time,'00:00'::time)) at time zone tz,
 case when e.end_time is null then (x.d+1)::timestamp at time zone tz else (x.d+e.end_time) at time zone tz end,'[)') end)
$$;
create function private.exception_blocked(u uuid,m uuid,st timestamptz,en timestamptz) returns boolean language sql stable set search_path='' as $$
 select exists(select 1 from private.operating_exceptions e join public.barbershops b on b.id=e.unit_id where e.unit_id=u and e.cancelled_at is null and private.exception_hits(e,m,st,en,b.timezone))
$$;
create function private.exception_default_open(u uuid,m uuid,st timestamptz,en timestamptz,tz text) returns boolean language sql stable set search_path='' as $$
 select (st at time zone tz)::date=(en at time zone tz)::date and not exists(select 1 from public.working_hours h where h.unit_id=u and h.professional_id=m) and exists(select 1 from private.operating_exceptions e where e.unit_id=u and e.cancelled_at is null and e.kind='special' and private.exception_day(e,(st at time zone tz)::date) and (st at time zone tz)::time>=e.start_time and (en at time zone tz)::time<=e.end_time)
$$;
do $patch$ declare ddl text; needle text:='l1:=st at time zone tz;'; hours_end text:='h.ends>=l2::time) then return ''outside'';'; begin
 ddl:=pg_get_functiondef('private.slot_state(uuid,uuid,timestamptz,timestamptz,uuid)'::regprocedure);
 if strpos(ddl,needle)=0 or strpos(ddl,hours_end)=0 or strpos(ddl,'private.exception_blocked')>0 then raise exception 'unexpected_slot_state_version';end if;
 ddl:=replace(ddl,needle,'if private.exception_blocked(u,m,st,en) then return ''blocked''; end if; '||needle);
 execute replace(ddl,hours_end,'h.ends>=l2::time) and not private.exception_default_open(u,m,st,en,tz) then return ''outside'';');
end $patch$;
create function private.guard_operating_exception() returns trigger language plpgsql security definer set search_path='' as $$ begin
 if TG_OP='UPDATE' then
  if (new.unit_id,new.professional_id,new.starts_at,new.ends_at) is not distinct from (old.unit_id,old.professional_id,old.starts_at,old.ends_at) then return new;end if;
 end if;
 if new.status in ('cancelled','no_show') then return new;end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.unit_id::text,81324));
 if private.exception_blocked(new.unit_id,new.professional_id,new.starts_at,new.ends_at) then raise exception 'slot_unavailable' using errcode='23P01';end if;
 return new;
end $$;
create trigger guard_operating_exception before insert or update of unit_id,professional_id,starts_at,ends_at on public.appointments for each row execute function private.guard_operating_exception();
create function private.exception_conflicts(e private.operating_exceptions,active_only boolean) returns jsonb language sql stable set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',a.id,'starts_at',a.starts_at,'ends_at',a.ends_at,'professional_id',a.professional_id,'status',a.status) order by a.starts_at),'[]'::jsonb)
 from public.appointments a join public.barbershops b on b.id=a.unit_id where a.unit_id=e.unit_id
 and (not active_only or (a.ends_at>now() and a.status in ('scheduled','arrived','waiting','in_service')))
 and private.exception_hits(e,a.professional_id,a.starts_at,a.ends_at,b.timezone)
$$;
create function private.operating_exception_command(action text,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
 declare u uuid:=(p->>'unit_id')::uuid; o uuid; tz text; e private.operating_exceptions; eid uuid:=nullif(p->>'id','')::uuid; conflicts jsonb; begin
 select b.organization_id,b.timezone into o,tz from public.barbershops b where b.id=u and b.status='active';
 if o is null or auth.uid() is null or not private.ready_actor() or private.is_admin() or not private.has_unit(o,u) or not exists(select 1 from public.memberships m where m.id=private.member_id(o) and m.role='owner') then raise exception 'forbidden' using errcode='42501';end if;
 if action='list' then return jsonb_build_object('exceptions',coalesce((select jsonb_agg(to_jsonb(x) order by x.start_date desc,x.created_at desc) from private.operating_exceptions x where x.unit_id=u),'[]'::jsonb));end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(u::text,81324));
 if eid is not null then select * into e from private.operating_exceptions where id=eid and unit_id=u for update;if not found then raise exception 'not_found' using errcode='PT404';end if;end if;
 if action='cancel' and eid is not null then update private.operating_exceptions set cancelled_at=coalesce(cancelled_at,now()) where id=eid;perform private.audit(o,u,'operating_exception.cancel');return '{}'::jsonb;end if;
 if action='delete' and eid is not null then
  if e.annual or e.start_date<=(now() at time zone tz)::date or e.cancelled_at is not null or jsonb_array_length(private.exception_conflicts(e,false))>0 then raise exception 'exception_history' using errcode='22023';end if;
  delete from private.operating_exceptions where id=eid;perform private.audit(o,u,'operating_exception.delete');return '{}'::jsonb;
 end if;
 if action not in ('preview','save') or e.cancelled_at is not null then raise exception 'invalid_exception' using errcode='22023';end if;
 e.unit_id:=u;e.reason:=trim(p->>'reason');e.kind:=p->>'kind';e.start_date:=(p->>'start_date')::date;e.end_date:=(p->>'end_date')::date;
 e.start_time:=nullif(p->>'start_time','')::time;e.end_time:=nullif(p->>'end_time','')::time;
 e.annual:=coalesce((p->>'annual')::boolean,false);e.published:=coalesce((p->>'published')::boolean,false);e.public_message:=coalesce(p->>'public_message','');
 e.professional_ids:=array(select distinct x::uuid from jsonb_array_elements_text(coalesce(p->'professional_ids','[]')) x);
 if e.reason is null or length(e.reason) not between 1 and 120 or e.kind is null or e.kind not in ('closed','special','professionals') or e.start_date is null or e.end_date is null or e.end_date<e.start_date or e.end_date-e.start_date>365 or (e.annual and (e.end_date-e.start_date>=365 or (e.start_date<>e.end_date and to_char(e.start_date,'MMDD')=to_char(e.end_date,'MMDD')))) or length(e.public_message)>500 or (e.start_time is null)<>(e.end_time is null) or (e.start_time is not null and e.start_time>=e.end_time) or (e.kind='special' and e.start_time is null) or (e.kind='professionals' and cardinality(e.professional_ids)=0) or (e.kind<>'professionals' and cardinality(e.professional_ids)>0) or exists(select 1 from unnest(e.professional_ids) m where m is null or not private.professional_ok(u,m)) then raise exception 'invalid_exception' using errcode='22023';end if;
 conflicts:=private.exception_conflicts(e,true);
 if action='preview' then return jsonb_build_object('conflicts',conflicts);end if;
 if jsonb_array_length(conflicts)>0 and (p->'confirmed_conflicts') is distinct from (select jsonb_agg(x->'id' order by x->>'id') from jsonb_array_elements(conflicts) x) then return jsonb_build_object('confirmation_required',true,'conflicts',conflicts);end if;
 if eid is null then insert into private.operating_exceptions(unit_id,reason,kind,start_date,end_date,start_time,end_time,professional_ids,annual,published,public_message) values(u,e.reason,e.kind,e.start_date,e.end_date,e.start_time,e.end_time,e.professional_ids,e.annual,e.published,e.public_message) returning id into eid;
 else update private.operating_exceptions set reason=e.reason,kind=e.kind,start_date=e.start_date,end_date=e.end_date,start_time=e.start_time,end_time=e.end_time,professional_ids=e.professional_ids,annual=e.annual,published=e.published,public_message=e.public_message where id=eid;end if;
 perform private.audit(o,u,'operating_exception.save');return jsonb_build_object('id',eid,'conflicts',conflicts);
end $$;
create function public.barberos_operating_exception(action text,p jsonb) returns jsonb language sql security invoker set search_path='' as $$ select private.operating_exception_command(action,p) $$;
create function private.exception_notices(p jsonb) returns jsonb language plpgsql stable security definer set search_path='' as $$ declare b public.barbershops; d date; today date;begin
 select b1.* into b from public.barbershops b1 join public.public_pages pp on pp.unit_id=b1.id and pp.published is not null join public.organizations o on o.id=b1.organization_id and o.status='active' where b1.slug=p->>'slug' and b1.status='active';if not found then raise exception 'not_found' using errcode='PT404';end if;
 today:=(now() at time zone b.timezone)::date;d:=coalesce(nullif(p->>'day','')::date,today);
 if d<today or d>today+b.horizon_days then return '[]';end if;
 return coalesce((select jsonb_agg(jsonb_build_object('id',e.id,'kind',e.kind,'start_time',e.start_time,'end_time',e.end_time,'message',coalesce(nullif(trim(e.public_message),''),case e.kind when 'closed' then 'A unidade terá um período de fechamento nesta data.' when 'special' then 'Funcionaremos em horário especial nesta data.' else 'Alguns profissionais estarão indisponíveis nesta data.' end))) from private.operating_exceptions e where e.unit_id=b.id and e.cancelled_at is null and e.published and private.exception_day(e,d) and (d>today or e.end_time is null or e.end_time>(now() at time zone b.timezone)::time)),'[]');end $$;
create function public.barberos_exception_notices(p jsonb) returns jsonb language sql security invoker set search_path='' as $$ select private.exception_notices(p) $$;
revoke all on function private.exception_day(private.operating_exceptions,date),private.exception_hits(private.operating_exceptions,uuid,timestamptz,timestamptz,text),private.exception_blocked(uuid,uuid,timestamptz,timestamptz),private.exception_default_open(uuid,uuid,timestamptz,timestamptz,text),private.guard_operating_exception(),private.exception_conflicts(private.operating_exceptions,boolean),private.operating_exception_command(text,jsonb),public.barberos_operating_exception(text,jsonb),private.exception_notices(jsonb),public.barberos_exception_notices(jsonb) from public,anon,authenticated;
grant execute on function private.operating_exception_command(text,jsonb),public.barberos_operating_exception(text,jsonb) to authenticated;
grant execute on function private.exception_notices(jsonb),public.barberos_exception_notices(jsonb) to service_role;
do $$ declare e private.operating_exceptions; m uuid:=gen_random_uuid(); other uuid:=gen_random_uuid(); tz text:='America/Sao_Paulo'; st timestamptz; en timestamptz;begin
 e.kind:='closed';e.start_date:='2027-01-01';e.end_date:='2027-01-02';e.annual:=false;e.professional_ids:='{}';e.published:=false;
 st:='2027-01-01 10:00-03';en:='2027-01-01 10:30-03';
 if private.exception_hits(e,m,st,en,tz) is distinct from true then raise exception 'full closure';end if;
 if private.exception_hits(e,m,st+interval '1 day',en+interval '1 day',tz) is distinct from true then raise exception 'multi-day';end if;
 if private.exception_hits(e,m,st+interval '2 days',en+interval '2 days',tz) is distinct from false then raise exception 'unrelated date';end if;
 e.start_time:='12:00';e.end_time:='16:00';
 if private.exception_hits(e,m,st,en,tz) is distinct from false or private.exception_hits(e,m,st+interval '2 hours',en+interval '2 hours',tz) is distinct from true then raise exception 'partial closure';end if;
 e.kind:='special';
 if private.exception_hits(e,m,st,en,tz) is distinct from true or private.exception_hits(e,m,st+interval '2 hours',en+interval '2 hours',tz) is distinct from false then raise exception 'special window';end if;
 if private.exception_hits(e,m,'2027-01-01 15:45-03','2027-01-01 16:15-03',tz) is distinct from true then raise exception 'duration crosses end';end if;
 e.kind:='professionals';e.start_time:=null;e.end_time:=null;e.professional_ids:=array[m];
 if private.exception_hits(e,m,st,en,tz) is distinct from true or private.exception_hits(e,other,st,en,tz) is distinct from false then raise exception 'individual isolation';end if;
 e.professional_ids:=array[m,other];if private.exception_hits(e,other,st,en,tz) is distinct from true then raise exception 'multiple professionals';end if;
 e.annual:=true;if private.exception_hits(e,m,st+interval '1 year',en+interval '1 year',tz) is distinct from true then raise exception 'annual';end if;
 e.cancelled_at:=now();if private.exception_hits(e,m,st,en,tz) is distinct from false then raise exception 'cancelled';end if;
end $$;
notify pgrst, 'reload schema';
commit;
