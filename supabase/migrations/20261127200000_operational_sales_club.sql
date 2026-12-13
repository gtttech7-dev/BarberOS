begin;
create or replace function private.service_quote(u uuid,m uuid,ids uuid[],pub boolean) returns table(service_id uuid,name text,price_cents integer,duration_minutes integer) language sql stable set search_path='' as $$ select s.id,s.name,s.price_cents,coalesce(ps.duration_minutes,s.duration_minutes) from public.services s left join public.professional_services ps on ps.service_id=s.id and ps.unit_id=s.unit_id and ps.professional_id=m where s.unit_id=u and s.id=any(ids) and s.active and (not pub or s.public_visible) and (ps.professional_id=m or (not pub and not exists(select 1 from public.professional_services links where links.unit_id=u and links.professional_id=m))) and private.professional_ok(u,m) $$;
create function private.slots_duration(u uuid,m uuid,ids uuid[],day date,pub boolean,ignore_id uuid,requested_minutes integer) returns jsonb language plpgsql stable set search_path='' as $$ declare b public.barbershops; mins integer; n integer; start_day timestamptz; end_day timestamptz; begin
 select * into b from public.barbershops where id=u; if not found then return '[]';end if;
 if not pub and coalesce(cardinality(ids),0)=0 then n:=0;mins:=coalesce(requested_minutes,b.default_booking_minutes);else select count(*),sum(duration_minutes) into n,mins from private.service_quote(u,m,ids,pub);end if;
 if not private.professional_ok(u,m) or n<>coalesce(cardinality(ids),0) or (pub and n=0) or mins is null or mins<5 or mins>720 or day<(now() at time zone b.timezone)::date or day>(now() at time zone b.timezone)::date+b.horizon_days then return '[]';end if;
 start_day:=day::timestamp at time zone b.timezone;end_day:=(day+1)::timestamp at time zone b.timezone;
 return coalesce((select jsonb_agg(jsonb_build_object('starts_at',g,'label',to_char(g at time zone b.timezone,'HH24:MI'),'status',case when g<now()+make_interval(mins=>case when pub then b.min_notice else 0 end) then 'past' else private.slot_state(u,m,g,g+make_interval(mins=>mins),ignore_id) end) order by g) from generate_series(start_day,end_day-interval '1 minute',make_interval(mins=>b.grid_minutes)) g),'[]');end $$;
revoke all on function private.slots_duration(uuid,uuid,uuid[],date,boolean,uuid,integer) from public,anon,authenticated;
create or replace function private.create_booking(u uuid,m uuid,ids uuid[],st timestamptz,p jsonb,origin_value text,contact uuid default null) returns uuid language plpgsql set search_path='' as $$ declare b public.barbershops; mins integer; cents bigint;n integer; aid uuid;rid uuid:=(p->>'request_id')::uuid; c uuid:=nullif(p->>'customer_id','')::uuid;en timestamptz;begin
 select * into b from public.barbershops where id=u and status='active'; if not found or not private.professional_ok(u,m) then raise exception 'invalid_unit_or_professional' using errcode='23514';end if;
 perform private.lock_professional(m);
 if rid is null then raise exception 'invalid_request' using errcode='22023';end if;
 if origin_value<>'public' then select id into aid from public.appointments where request_id=rid and unit_id=u and professional_id=m and created_by=auth.uid() and origin=origin_value and internal_request_hash=encode(sha256(convert_to(p::text,'UTF8')),'hex'); if found then return aid;end if;if exists(select 1 from public.appointments where request_id=rid) then raise exception 'idempotency_conflict' using errcode='23505';end if;end if;
 if origin_value in ('quick','queue') and exists(select 1 from public.appointments a where a.professional_id=m and a.status='in_service') then raise exception 'ongoing_attendance' using errcode='23514';end if;
 if coalesce(cardinality(ids),0)>10 or (origin_value='public' and coalesce(cardinality(ids),0)=0) then raise exception 'invalid_services' using errcode='22023';end if;
 if coalesce(cardinality(ids),0)=0 then n:=0;mins:=coalesce(nullif(p->>'duration_minutes','')::int,b.default_booking_minutes);cents:=0;else select count(*),sum(duration_minutes),sum(price_cents) into n,mins,cents from private.service_quote(u,m,ids,origin_value='public');end if;
 if n<>coalesce(cardinality(ids),0) or mins is null or mins<5 or mins>720 then raise exception 'invalid_services' using errcode='23514';end if;
 en:=st+make_interval(mins=>mins);
 if st<now()+make_interval(mins=>case when origin_value='public' then b.min_notice when origin_value in ('quick','queue') then -2 else -1 end) or st>now()+make_interval(days=>b.horizon_days+1) or (origin_value not in ('quick','queue') and (extract(minute from st at time zone b.timezone)::int%b.grid_minutes<>0 or extract(second from st)<>0)) or (case when origin_value in ('quick','queue') then exists(select 1 from public.professional_occupancies oc where oc.professional_id=m and oc.period&&tstzrange(st,en,'[)')) else private.slot_state(u,m,st,en)<>'free' end) then raise exception 'slot_unavailable' using errcode='23P01';end if;
 if c is not null and not exists(select 1 from public.customers where id=c and unit_id=u and active) then raise exception 'invalid_customer' using errcode='23514';end if;
 insert into public.appointments(organization_id,unit_id,professional_id,customer_id,contact_id,walkin_name,walkin_phone,starts_at,ends_at,price_cents,origin,notes,request_id,status,created_by,internal_request_hash) values(b.organization_id,u,m,c,contact,case when origin_value<>'public' and c is null then nullif(trim(coalesce(p->>'first_name','')||' '||coalesce(p->>'last_name','')),'') end,case when origin_value<>'public' and c is null then nullif(regexp_replace(coalesce(p->>'phone',''),'[^0-9]','','g'),'') end,st,en,cents,origin_value,coalesce(p->>'notes',''),rid,case when origin_value in ('quick','queue') then 'in_service' else 'scheduled' end,auth.uid(),case when origin_value<>'public' then encode(sha256(convert_to(p::text,'UTF8')),'hex') end) returning id into aid;
 insert into public.appointment_services(appointment_id,service_id,name,price_cents,duration_minutes) select aid,q.* from private.service_quote(u,m,ids,origin_value='public') q;
 if origin_value in ('quick','queue') then insert into public.attendances(appointment_id,unit_id,operational_status,started_at) values(aid,u,'in_service',now());end if;
 perform private.audit(b.organization_id,u,'appointment.'||origin_value);return aid;end $$;
create or replace function private.oper_command(action text,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=nullif(p->>'unit_id','')::uuid;o uuid;m uuid:=nullif(p->>'professional_id','')::uuid;id_in uuid:=nullif(p->>'id','')::uuid;ids uuid[]; b public.barbershops;a public.appointments;q public.waiting_queue;st timestamptz;en timestamptz;target text; perm text; v jsonb; res jsonb;cid uuid;from_day date;to_day date;begin
 if not private.ready_actor() or private.is_admin() then raise exception 'forbidden' using errcode='42501';end if;
 select * into b from public.barbershops where id=u; o:=b.organization_id;
 if action='dashboard' then
  return jsonb_build_object('appointments_today',(select count(*) from public.appointments a1 join public.barbershops b1 on b1.id=a1.unit_id where (u is null or b1.id=u) and private.has_permission(a1.organization_id,a1.unit_id,'agenda.view') and (a1.starts_at at time zone b1.timezone)::date=(now() at time zone b1.timezone)::date),'completed_today',(select count(*) from public.appointments a1 join public.barbershops b1 on b1.id=a1.unit_id where (u is null or b1.id=u) and private.has_permission(a1.organization_id,a1.unit_id,'agenda.view') and a1.status='completed' and (a1.starts_at at time zone b1.timezone)::date=(now() at time zone b1.timezone)::date),'waiting',(select count(*) from public.waiting_queue q1 join public.barbershops b1 on b1.id=q1.unit_id where (u is null or b1.id=u) and private.has_permission(b1.organization_id,b1.id,'agenda.view') and q1.status='waiting'),'customers',(select count(*) from public.customers c where (u is null or c.unit_id=u) and private.has_permission(c.organization_id,c.unit_id,'customers.view') and c.active));end if;
 if not private.has_unit(o,u) then raise exception 'forbidden' using errcode='42501';end if;
 if p ? 'service_ids' then select array_agg(value::uuid) into ids from jsonb_array_elements_text(p->'service_ids');end if;
 case action
 when 'catalog' then
  if not (private.has_permission(o,u,'services.view') or private.has_permission(o,u,'agenda.view')) then raise exception 'forbidden' using errcode='42501';end if;
  return jsonb_build_object('services',coalesce((select jsonb_agg(to_jsonb(s) order by name) from public.services s where unit_id=u),'[]'),'professionals',coalesce((select jsonb_agg(jsonb_build_object('id',m1.id,'name',pr.display_name,'role',m1.role) order by pr.display_name) from public.memberships m1 join public.profiles pr on pr.id=m1.user_id where m1.organization_id=o and private.professional_ok(u,m1.id)),'[]'),'assignments',coalesce((select jsonb_agg(to_jsonb(ps)) from public.professional_services ps where unit_id=u),'[]'),'settings',jsonb_build_object('grid_minutes',b.grid_minutes,'min_notice',b.min_notice,'cancel_notice',b.cancel_notice,'horizon_days',b.horizon_days,'timezone',b.timezone,'default_booking_minutes',b.default_booking_minutes,'opening_time',b.opening_time,'closing_time',b.closing_time,'open_weekdays',b.open_weekdays));
 when 'setup_professional' then
  if not private.has_permission(o,u,'services.manage') or not private.professional_ok(u,m) then raise exception 'forbidden' using errcode='42501';end if;
  if coalesce(cardinality(ids),0)>100 or (select count(*) from public.services ss where ss.unit_id=u and ss.id=any(ids) and ss.active)<>coalesce(cardinality(ids),0) then raise exception 'invalid_services' using errcode='23514';end if;
  perform private.lock_professional(m);
  insert into public.professional_services(unit_id,service_id,professional_id) select u,ss.id,m from public.services ss where ss.unit_id=u and ss.id=any(ids) and ss.active on conflict do nothing;
  if coalesce((p->>'set_hours')::boolean,false) then
   if exists(select 1 from public.working_hours wh where wh.unit_id=u and wh.professional_id=m) then raise exception 'hours_already_configured' using errcode='23514';end if;
   if jsonb_typeof(p->'weekdays') is distinct from 'array' or jsonb_array_length(p->'weekdays') not between 1 and 7 or (p->>'ends')::time<=(p->>'starts')::time then raise exception 'invalid_hours' using errcode='22023';end if;
   for v in select distinct value from jsonb_array_elements(p->'weekdays') loop
    perform private.oper_command('hours_save',jsonb_build_object('unit_id',u,'professional_id',m,'weekday',v#>>'{}','starts',p->>'starts','ends',p->>'ends'));
   end loop;
  end if;
 when 'unit_hours_save' then
  if not private.has_permission(o,u,'services.manage') then raise exception 'forbidden' using errcode='42501';end if;
  if jsonb_typeof(p->'open_weekdays') is distinct from 'array' or (p->>'closing_time')::time<=(p->>'opening_time')::time then raise exception 'invalid_hours' using errcode='22023';end if;
  perform 1 from public.barbershops where id=u for update;
  perform private.lock_professional(mm.id) from public.memberships mm where mm.organization_id=o order by mm.id;
  update public.barbershops set opening_time=(p->>'opening_time')::time,closing_time=(p->>'closing_time')::time,open_weekdays=array(select distinct value::int from jsonb_array_elements_text(p->'open_weekdays')) where id=u;
  if exists(select 1 from public.appointments ap where ap.unit_id=u and ap.starts_at>now() and ap.status in ('scheduled','arrived','waiting','in_service') and private.slot_state(u,ap.professional_id,ap.starts_at,ap.ends_at,ap.id)<>'free') then raise exception 'existing_booking' using errcode='23514';end if;
 when 'booking_defaults' then
  if not private.has_permission(o,u,'services.manage') then raise exception 'forbidden' using errcode='42501';end if;
  update public.barbershops set default_booking_minutes=(p->>'default_booking_minutes')::int where id=u;
 when 'service_save' then
  if not private.has_permission(o,u,'services.manage') then raise exception 'forbidden' using errcode='42501';end if;
  if id_in is null then insert into public.services(organization_id,unit_id,name,description,category,price_cents,duration_minutes,public_visible,active,icon) values(o,u,p->>'name',coalesce(p->>'description',''),coalesce(p->>'category',''),(p->>'price_cents')::int,(p->>'duration_minutes')::int,coalesce((p->>'public_visible')::boolean,true),true,coalesce(p->>'icon','')) returning id into id_in;
  else update public.services set name=p->>'name',description=coalesce(p->>'description',''),category=coalesce(p->>'category',''),price_cents=(p->>'price_cents')::int,duration_minutes=(p->>'duration_minutes')::int,public_visible=(p->>'public_visible')::boolean,active=(p->>'active')::boolean,icon=coalesce(p->>'icon','') where id=id_in and unit_id=u;if not found then raise exception 'not_found' using errcode='22023';end if;end if;
 when 'assignment_save','assignment_delete' then
  if not private.professional_ok(u,m) or not (private.has_permission(o,u,'services.manage') or (m=private.member_id(o) and private.has_permission(o,u,'availability.own'))) then raise exception 'forbidden' using errcode='42501';end if;
  perform private.lock_professional(m);
  if action='assignment_delete' then delete from public.professional_services where unit_id=u and professional_id=m and service_id=(p->>'service_id')::uuid;
  else insert into public.professional_services values(u,(p->>'service_id')::uuid,m,nullif(p->>'duration_minutes','')::int) on conflict(unit_id,service_id,professional_id) do update set duration_minutes=excluded.duration_minutes;end if;
 when 'schedule_list','hours_save','hours_delete','block_save','block_delete' then
  if not private.professional_ok(u,m) or not (private.has_permission(o,u,'services.manage') or (m=private.member_id(o) and private.has_permission(o,u,'availability.own')) or (action='schedule_list' and private.has_permission(o,u,'agenda.view'))) then raise exception 'forbidden' using errcode='42501';end if;
  if action='schedule_list' then return jsonb_build_object('hours',coalesce((select jsonb_agg(to_jsonb(h) order by weekday,starts) from public.working_hours h where unit_id=u and professional_id=m),'[]'),'effective_hours',coalesce((select jsonb_agg(to_jsonb(h) order by weekday,starts) from private.effective_hours(u,m) h),'[]'),'blocks',coalesce((select jsonb_agg(to_jsonb(x)) from (select * from public.blocked_times where unit_id=u and professional_id=m and ends_at>now()-interval '1 month' order by starts_at limit 200) x),'[]'));end if;
  perform private.lock_professional(m);
  if action='hours_save' then insert into public.working_hours(unit_id,professional_id,weekday,starts,ends) values(u,m,(p->>'weekday')::int,(p->>'starts')::time,(p->>'ends')::time) on conflict(unit_id,professional_id,weekday,starts) do update set ends=excluded.ends;
  elsif action='hours_delete' then delete from public.working_hours where id=id_in and unit_id=u and professional_id=m;
  elsif action='block_save' then insert into public.blocked_times(unit_id,professional_id,starts_at,ends_at,kind,reason) values(u,m,(p->>'starts_at')::timestamptz,(p->>'ends_at')::timestamptz,p->>'kind',coalesce(p->>'reason',''));
  else delete from public.blocked_times where id=id_in and unit_id=u and professional_id=m;end if;
  if action in ('hours_save','hours_delete') and exists(select 1 from public.appointments a1 where a1.unit_id=u and a1.professional_id=m and a1.starts_at>now() and a1.status in ('scheduled','arrived','waiting','in_service') and private.slot_state(u,m,a1.starts_at,a1.ends_at,a1.id)<>'free') then raise exception 'existing_booking' using errcode='23514';end if;
 when 'slots' then if not private.has_permission(o,u,'agenda.view') then raise exception 'forbidden' using errcode='42501';end if;return private.slots_duration(u,m,ids,(p->>'day')::date,false,null,nullif(p->>'duration_minutes','')::int);
 when 'agenda' then
  if not private.has_permission(o,u,'agenda.view') then raise exception 'forbidden' using errcode='42501';end if;
  from_day:=(p->>'from')::date;to_day:=(p->>'to')::date;if to_day<from_day or to_day-from_day>35 then raise exception 'invalid_period' using errcode='22023';end if;
  return coalesce((select jsonb_agg(to_jsonb(x) order by starts_at) from (select a1.id,a1.organization_id,a1.unit_id,a1.professional_id,a1.customer_id,a1.contact_id,a1.starts_at,a1.ends_at,a1.price_cents,a1.covered_cents,a1.status,a1.origin,a1.notes,a1.late,a1.created_at,pr.display_name professional_name,coalesce(c.first_name||' '||c.last_name,bc.first_name||' '||bc.last_name,a1.walkin_name,'Cliente sem identificação') customer_name,coalesce(c.phone,bc.phone,a1.walkin_phone) customer_phone,coalesce((select jsonb_agg(to_jsonb(s)) from public.appointment_services s where s.appointment_id=a1.id),'[]') services,att.financial_status,att.started_at,att.finished_at from public.appointments a1 join public.memberships me on me.id=a1.professional_id join public.profiles pr on pr.id=me.user_id left join public.customers c on c.id=a1.customer_id left join public.booking_contacts bc on bc.id=a1.contact_id left join public.attendances att on att.appointment_id=a1.id where a1.unit_id=u and a1.starts_at>=from_day::timestamp at time zone b.timezone and a1.starts_at<(to_day+1)::timestamp at time zone b.timezone and (m is null or a1.professional_id=m) and (coalesce(p->>'status','')='' or a1.status=p->>'status') and (coalesce(p->>'origin','')='' or a1.origin=p->>'origin') and (coalesce(p->>'service_id','')='' or exists(select 1 from public.appointment_services aps where aps.appointment_id=a1.id and aps.service_id=nullif(p->>'service_id','')::uuid)) order by a1.starts_at limit 1000) x),'[]');
 when 'appointment_create','quick_create' then
  perm:=case when action='appointment_create' then 'agenda.manage' else 'attendance.manage' end;
  if not private.has_permission(o,u,perm) and not(action='quick_create' and m=private.member_id(o) and private.has_permission(o,u,'attendance.own')) then raise exception 'forbidden' using errcode='42501';end if;
  -- Optional identification belongs to this appointment, never creates a fake customer.
  id_in:=private.create_booking(u,m,ids,case when action='quick_create' then now() else (p->>'starts_at')::timestamptz end,p,case when action='quick_create' then 'quick' else 'internal' end);
 when 'appointment_reschedule','appointment_note','appointment_status' then
  select * into a from public.appointments where id=id_in and unit_id=u;if not found then raise exception 'not_found' using errcode='22023';end if;
  perform private.lock_professional(a.professional_id);select * into a from public.appointments where id=id_in and unit_id=u for update;
  if action='appointment_status' and p->>'status' in ('in_service','completed') then
   if not private.has_permission(o,u,'attendance.manage') and not(a.professional_id=private.member_id(o) and private.has_permission(o,u,'attendance.own')) then raise exception 'forbidden' using errcode='42501';end if;
  elsif not private.has_permission(o,u,'agenda.manage') then raise exception 'forbidden' using errcode='42501';end if;
  if action='appointment_reschedule' then perform private.reschedule(id_in,(p->>'starts_at')::timestamptz,false);
  elsif action='appointment_note' then update public.appointments set notes=coalesce(p->>'notes',''),late=coalesce((p->>'late')::boolean,false) where id=id_in;
  else target:=p->>'status';if not ((a.status='scheduled' and target in ('arrived','waiting','cancelled','no_show','in_service')) or (a.status='arrived' and target in ('waiting','in_service','cancelled','no_show')) or (a.status='waiting' and target in ('in_service','cancelled','no_show')) or (a.status='in_service' and target in ('completed','cancelled'))) then raise exception 'invalid_transition' using errcode='23514';end if;
   if target='in_service' and exists(select 1 from public.appointments a2 where a2.professional_id=a.professional_id and a2.id<>a.id and a2.status='in_service') then raise exception 'ongoing_attendance' using errcode='23514';end if;
   update public.appointments set status=target where id=id_in;
   insert into public.attendances(appointment_id,unit_id,operational_status,started_at,finished_at) values(id_in,u,target,case when target='in_service' then now() end,case when target='completed' then now() end) on conflict(appointment_id) do update set operational_status=excluded.operational_status,started_at=coalesce(public.attendances.started_at,excluded.started_at),finished_at=coalesce(public.attendances.finished_at,excluded.finished_at);
  end if;
 when 'customers' then
  if not private.has_permission(o,u,'customers.view') then raise exception 'forbidden' using errcode='42501';end if;
  return jsonb_build_object('customers',coalesce((select jsonb_agg(to_jsonb(x)) from (select c.*,(select count(*) from public.appointments a1 where a1.customer_id=c.id and a1.status='completed') visits,(select max(starts_at) from public.appointments a1 where a1.customer_id=c.id and a1.status='completed') last_visit from public.customers c where unit_id=u and (c.first_name||' '||c.last_name||' '||c.phone) ilike '%'||coalesce(p->>'search','')||'%' order by first_name limit 300) x),'[]'),'contacts',coalesce((select jsonb_agg(to_jsonb(x)) from (select bc.*,(select jsonb_agg(jsonb_build_object('id',c.id,'name',c.first_name||' '||c.last_name)) from public.customers c where c.unit_id=u and c.phone=bc.phone and c.active) suggestions from public.booking_contacts bc where unit_id=u and customer_id is null and (bc.first_name||' '||bc.last_name||' '||bc.phone) ilike '%'||coalesce(p->>'search','')||'%' order by created_at desc limit 300) x),'[]'));
 when 'customer_save','contact_link' then
  if not private.has_permission(o,u,'customers.manage') then raise exception 'forbidden' using errcode='42501';end if;
  if action='contact_link' then
   select to_jsonb(bc) into v from public.booking_contacts bc where id=id_in and unit_id=u and customer_id is null for update;if not found then raise exception 'not_found' using errcode='22023';end if;
   cid:=nullif(p->>'customer_id','')::uuid;if cid is null then insert into public.customers(organization_id,unit_id,first_name,last_name,phone,origin) values(o,u,v->>'first_name',v->>'last_name',v->>'phone','public') returning id into cid;end if;
   if not exists(select 1 from public.customers where id=cid and unit_id=u and active) then raise exception 'invalid_customer' using errcode='23514';end if;
   update public.booking_contacts set customer_id=cid where id=id_in;update public.appointments set customer_id=cid where contact_id=id_in and unit_id=u;
  elsif id_in is null then insert into public.customers(organization_id,unit_id,first_name,last_name,phone,notes) values(o,u,p->>'first_name',coalesce(p->>'last_name',''),regexp_replace(p->>'phone','[^0-9]','','g'),coalesce(p->>'notes','')) returning id into id_in;
  else update public.customers set first_name=p->>'first_name',last_name=coalesce(p->>'last_name',''),phone=regexp_replace(p->>'phone','[^0-9]','','g'),notes=coalesce(p->>'notes',''),active=(p->>'active')::boolean where id=id_in and unit_id=u;end if;
 when 'queue_list','queue_add','queue_update','queue_convert' then
  if not private.has_permission(o,u,'queue.manage') and not(action='queue_list' and private.has_permission(o,u,'agenda.view')) then raise exception 'forbidden' using errcode='42501';end if;
  if action='queue_list' then return coalesce((select jsonb_agg(to_jsonb(x)) from (select w.*,ap.status appointment_status,case when private.has_permission(o,u,'payments.receive') or private.has_permission(o,u,'finance.view') then ap.price_cents end price_cents,case when private.has_permission(o,u,'payments.receive') or private.has_permission(o,u,'finance.view') then ap.covered_cents end covered_cents,case when ap.id is not null and (private.has_permission(o,u,'payments.receive') or private.has_permission(o,u,'finance.view')) then greatest(0,ap.price_cents-ap.covered_cents-coalesce((select sum(rr.amount_cents) from public.tenant_receipts rr where rr.appointment_id=ap.id and rr.reversed_at is null),0)) end pending_cents from public.waiting_queue w left join public.appointments ap on ap.id=w.appointment_id and ap.unit_id=w.unit_id where w.unit_id=u and (w.status='waiting' or (w.status='converted' and (ap.status='in_service' or (ap.status='completed' and (ap.starts_at at time zone b.timezone)::date=(now() at time zone b.timezone)::date)))) order by w.position,w.arrived_at limit 200) x),'[]');end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(u::text,43));
  if action='queue_add' then if m is not null and not private.professional_ok(u,m) then raise exception 'invalid_professional' using errcode='23514';end if;if (select count(*) from public.services where unit_id=u and active and id=any(ids))<>cardinality(ids) then raise exception 'invalid_services' using errcode='23514';end if;insert into public.waiting_queue(unit_id,name,professional_id,service_ids,position) values(u,p->>'name',m,ids,coalesce((select max(position)+1 from public.waiting_queue where unit_id=u and status='waiting'),0));
  elsif action='queue_update' then update public.waiting_queue set position=coalesce((p->>'position')::int,position),status=coalesce(p->>'status',status) where id=id_in and unit_id=u and status='waiting' and coalesce(p->>'status','waiting') in ('waiting','withdrawn','removed');
  else select * into q from public.waiting_queue where id=id_in and unit_id=u for update;if not found then raise exception 'not_found' using errcode='22023';end if;
   if not private.has_permission(o,u,'attendance.manage') and not(m=private.member_id(o) and private.has_permission(o,u,'attendance.own')) then raise exception 'forbidden' using errcode='42501';end if;
   if q.status='converted' and exists(select 1 from public.appointments ap where ap.id=q.appointment_id and ap.created_by=auth.uid() and ap.request_id=(p->>'request_id')::uuid and ap.professional_id=m) then return jsonb_build_object('id',q.appointment_id);end if;
   if q.status<>'waiting' then raise exception 'not_found' using errcode='22023';end if;
   cid:=private.create_booking(u,m,q.service_ids,now(),p||jsonb_build_object('first_name',q.name),'queue');update public.waiting_queue set status='converted',professional_id=m,appointment_id=cid where id=id_in;return jsonb_build_object('id',cid);
  end if;
 else raise exception 'unknown_action' using errcode='22023';end case;
 perform private.audit(o,u,action);return jsonb_build_object('id',id_in);end $$;

create or replace function private.checkout_command(action text,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=(p->>'unit_id')::uuid;o uuid;rid uuid;aid uuid;sid uuid;cid uuid;prof uuid;ap public.appointments;sa public.tenant_sales;old public.tenant_checkouts;due_a bigint:=0;due_s bigint:=0;initial_due bigint;received bigint:=0;amount bigint;part bigint;item jsonb;answer jsonb;full_value bigint;disc bigint;begin
 if not private.ready_actor() or private.is_admin() then raise exception 'forbidden' using errcode='42501';end if;
 select organization_id into o from public.barbershops where id=u and status='active';if o is null or not private.has_permission(o,u,'sales.manage') then raise exception 'forbidden' using errcode='42501';end if;
 if action='catalog' then
  return jsonb_build_object('products',private.pos_command('catalog',p),'appointments',case when private.has_permission(o,u,'payments.receive') then coalesce((select jsonb_agg(to_jsonb(x)) from (select a.id,a.customer_id,a.professional_id,a.starts_at,a.price_cents,a.price_cents-a.covered_cents-coalesce((select sum(r.amount_cents) from public.tenant_receipts r where r.appointment_id=a.id and r.reversed_at is null),0) pending_cents,coalesce((select jsonb_agg(jsonb_build_object('name',aps.name,'price_cents',aps.price_cents)) from public.appointment_services aps where aps.appointment_id=a.id),'[]') services from public.appointments a where a.unit_id=u and a.status='completed' and not exists(select 1 from public.tenant_checkouts c where c.appointment_id=a.id) and a.price_cents-a.covered_cents>coalesce((select sum(r.amount_cents) from public.tenant_receipts r where r.appointment_id=a.id and r.reversed_at is null),0) order by a.starts_at desc limit 100) x),'[]') else '[]'::jsonb end,'professionals',coalesce((select jsonb_agg(jsonb_build_object('id',m.id,'name',pr.display_name)) from public.memberships m join public.profiles pr on pr.id=m.user_id where m.organization_id=o and private.professional_ok(u,m.id)),'[]'));
 elsif action<>'create' then raise exception 'invalid_action' using errcode='22023';end if;
 rid:=(p->>'request_id')::uuid;aid:=nullif(p->>'appointment_id','')::uuid;cid:=nullif(p->>'customer_id','')::uuid;prof:=nullif(p->>'professional_id','')::uuid;
 if rid is null or jsonb_typeof(p->'items') is distinct from 'array' or jsonb_typeof(p->'payments') is distinct from 'array' or jsonb_array_length(p->'payments')>5 then raise exception 'invalid_items' using errcode='22023';end if;
 perform 1 from public.barbershops where id=u for update;
 select * into old from public.tenant_checkouts where request_id=rid;if found then if old.unit_id<>u or old.request_payload is distinct from p then raise exception 'idempotency_conflict' using errcode='23505';end if;return old.result;end if;
 if aid is not null then
  if not private.has_permission(o,u,'payments.receive') then raise exception 'forbidden' using errcode='42501';end if;
  select * into ap from public.appointments where id=aid and unit_id=u and status='completed' for update;
  if not found or exists(select 1 from public.tenant_checkouts where appointment_id=aid) then raise exception 'invalid_appointment' using errcode='23514';end if;
  if cid is not null and cid is distinct from ap.customer_id then raise exception 'invalid_customer' using errcode='22023';end if;cid:=ap.customer_id;
  select ap.price_cents-ap.covered_cents-coalesce(sum(r.amount_cents),0) into due_a from public.tenant_receipts r where r.appointment_id=aid and r.reversed_at is null;if due_a<0 or (due_a=0 and not (ap.covered_cents>0 and ap.covered_cents=ap.price_cents and nullif(p->>'club_period_id','') is not null and exists(select 1 from public.tenant_club_usage cu where cu.appointment_id=aid and cu.period_id=(p->>'club_period_id')::uuid))) then raise exception 'invalid_amount' using errcode='23514';end if;
  if prof is null then prof:=ap.professional_id;end if;
 end if;
 if prof is not null and not private.professional_ok(u,prof) then raise exception 'invalid_professional' using errcode='22023';end if;
 if jsonb_array_length(p->'items')>0 then
  if exists(select 1 from public.tenant_sales where request_id=rid) then raise exception 'idempotency_conflict' using errcode='23505';end if;
  answer:=private.pos_command('create',jsonb_build_object('unit_id',u,'request_id',rid,'customer_id',cid,'items',p->'items','discount_cents',coalesce((p->>'discount_cents')::bigint,0),'payments','[]'::jsonb));sid:=(answer->>'id')::uuid;select * into sa from public.tenant_sales where id=sid;due_s:=sa.total_cents;
  if prof is not null then
   select coalesce(round(sum(case when r.id is not null then case when r.percentage>0 then it.total_cents*r.percentage/100 else r.fixed_cents*it.quantity end when coalesce(cs.product_percentage,0)>0 then it.total_cents*cs.product_percentage/100 else coalesce(cs.product_fixed_cents,0)*it.quantity end)),0)::bigint into full_value from public.tenant_sale_items it left join public.tenant_commission_item_settings r on r.product_id=it.product_id and r.unit_id=u and r.professional_id=prof left join public.staff_commission_settings cs on cs.membership_id=prof where it.sale_id=sid;
   select sum(total_cents)-sa.total_cents into disc from public.tenant_sale_items where sale_id=sid;
   if due_s+disc>0 then full_value:=round(full_value::numeric*due_s/(due_s+disc))::bigint;end if;
   insert into public.tenant_sale_commission_rules(sale_id,professional_id,full_cents) values(sid,prof,full_value) on conflict do nothing;
  end if;
 elsif aid is null or coalesce((p->>'discount_cents')::bigint,0)<>0 then raise exception 'invalid_items' using errcode='22023';end if;
 initial_due:=due_a+due_s;
 for item in select value from jsonb_array_elements(p->'payments') loop
  amount:=(item->>'amount_cents')::bigint;if amount is null or amount<=0 or amount>due_a+due_s then raise exception 'invalid_amount' using errcode='23514';end if;
  part:=least(amount,due_a);if part>0 then perform private.finance_command('receive',jsonb_build_object('unit_id',u,'appointment_id',aid,'amount_cents',part,'method',item->>'method','request_id',gen_random_uuid()));due_a:=due_a-part;end if;
  if amount-part>0 then perform private.finance_command('receive',jsonb_build_object('unit_id',u,'sale_id',sid,'amount_cents',amount-part,'method',item->>'method','request_id',gen_random_uuid()));due_s:=due_s-amount+part;end if;received:=received+amount;
 end loop;
 answer:=jsonb_build_object('appointment_id',aid,'sale_id',sid,'total_cents',initial_due,'received_cents',received,'pending_cents',due_a+due_s);
 insert into public.tenant_checkouts(unit_id,request_id,appointment_id,sale_id,actor_id,request_payload,result) values(u,rid,aid,sid,auth.uid(),p,answer);perform private.audit(o,u,'pos.checkout');return answer;
end $$;
create or replace function private.checkout_v3(action text,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=(p->>'unit_id')::uuid;o uuid;prof uuid;cid uuid;aid uuid;rid uuid;ids uuid[];old public.tenant_checkout_v3_requests;answer jsonb; catalog jsonb;begin
 if not private.ready_actor() or auth.uid() is null or private.is_admin() then raise exception 'forbidden' using errcode='42501';end if;
 select organization_id into o from public.barbershops where id=u and status='active';
 if o is null or not private.has_permission(o,u,'sales.manage') then raise exception 'forbidden' using errcode='42501';end if;
 if action='catalog' then
  catalog:=private.checkout_command(action,p);
  return catalog||jsonb_build_object('services',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'name',s.name,'category',s.category,'price_cents',s.price_cents,'duration_minutes',s.duration_minutes) order by s.name) from public.services s where s.unit_id=u and s.active),'[]'),'assignments',coalesce((select jsonb_agg(jsonb_build_object('professional_id',a.professional_id,'service_id',a.service_id,'duration_minutes',a.duration_minutes)) from public.professional_services a where a.unit_id=u),'[]'));
 elsif action<>'create' then raise exception 'invalid_action' using errcode='22023';end if;
 rid:=(p->>'request_id')::uuid;aid:=nullif(p->>'appointment_id','')::uuid;prof:=nullif(p->>'professional_id','')::uuid;cid:=nullif(p->>'customer_id','')::uuid;
 if rid is null then raise exception 'invalid_request' using errcode='22023';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('checkout-v3:'||rid::text,0));
 select * into old from public.tenant_checkout_v3_requests where request_id=rid;
 if found then if old.unit_id<>u or old.actor_id<>auth.uid() or old.payload is distinct from p then raise exception 'idempotency_conflict' using errcode='23505';end if;return old.result;end if;
 if exists(select 1 from public.tenant_checkouts where request_id=rid) then raise exception 'idempotency_conflict' using errcode='23505';end if;
 if p?'service_ids' then
  if jsonb_typeof(p->'service_ids') is distinct from 'array' then raise exception 'invalid_services' using errcode='22023';end if;
  select array_agg(value::uuid) into ids from jsonb_array_elements_text(p->'service_ids');
 end if;
 if cardinality(ids)>0 then
  if aid is not null or prof is null or not private.has_permission(o,u,'payments.receive') then raise exception 'invalid_items' using errcode='22023';end if;
  -- A sale records work already performed; do not reserve a future slot. Preserve the service, unit and professional checks.
  -- sales.manage + payments.receive already checked above; this is a completed sale, not control of another staff member's agenda.
  if not private.professional_ok(u,prof) or cardinality(ids)>10 or (select count(*) from private.service_quote(u,prof,ids,false))<>cardinality(ids) then raise exception 'invalid_services' using errcode='23514';end if;
  if cid is not null and not exists(select 1 from public.customers c where c.id=cid and c.unit_id=u and c.active) then raise exception 'invalid_customer' using errcode='23514';end if;
  -- Serialize the same professional as booking and reject an ongoing appointment, which must be charged via import.
  perform 1 from public.barbershops where id=u for update;
  perform private.lock_professional(prof);
  if exists(select 1 from public.appointments a where a.professional_id=prof and a.status='in_service') then raise exception 'ongoing_attendance' using errcode='23514';end if;
  -- Insert as completed so no occupancy is created. Then explicitly run completion snapshots using a guarded status transition via triggers below.
  aid:=private.record_direct_service_sale(o,u,prof,cid,ids);

 end if;
 if aid is not null then select customer_id into cid from public.appointments where id=aid and unit_id=u;end if;
 if nullif(p->>'club_period_id','') is not null then
  if aid is null or cid is null then raise exception 'invalid_appointment' using errcode='23514';end if;
  perform private.benefits_command('club_use',jsonb_build_object('unit_id',u,'appointment_id',aid,'period_id',p->>'club_period_id'));
 end if;
 answer:=private.checkout_command('create',(p-'service_ids')||jsonb_build_object('appointment_id',aid,'customer_id',cid));
 if (answer->>'pending_cents')::bigint>0 and cid is null then raise exception 'customer_required_for_debt' using errcode='23514';end if;
 insert into public.tenant_checkout_v3_requests(unit_id,request_id,actor_id,payload,result) values(u,rid,auth.uid(),p,answer);
 return answer;
end $$;
create or replace function private.benefits_command(action text,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=(p->>'unit_id')::uuid;o uuid;tz text; aid uuid;cid uuid;prof uuid;service uuid;product uuid;is_club boolean;ident uuid;pr public.tenant_loyalty_programs;ap public.appointments;period public.tenant_club_periods;amount bigint;visits integer;covered bigint;used integer;used_services integer;service_count integer;rule public.tenant_commission_rules;kind text;eligible uuid[];local_start timestamp;local_end timestamp;begin
 if not private.ready_actor() or private.is_admin() then raise exception 'forbidden' using errcode='42501';end if;
 select organization_id,timezone into o,tz from public.barbershops where id=u and status='active';if o is null or not private.has_unit(o,u) then raise exception 'forbidden' using errcode='42501';end if;
 if action='club_options' then
  if not private.has_permission(o,u,'club.manage') then raise exception 'forbidden' using errcode='42501';end if;
  if not exists(select 1 from public.tenant_club_settings where unit_id=u and enabled) then return '[]'::jsonb;end if;
  cid:=(p->>'customer_id')::uuid;
  if not exists(select 1 from public.customers where id=cid and unit_id=u and active) then raise exception 'invalid_customer' using errcode='23514';end if;
  return coalesce((select jsonb_agg(to_jsonb(x)) from (select cp.id,cp.customer_id,cp.snapshot,cp.ends_on,(select count(*) from public.tenant_club_usage cu where cu.period_id=cp.id) visits_used,(select coalesce(sum(cu.service_count),0) from public.tenant_club_usage cu where cu.period_id=cp.id) services_used from public.tenant_club_periods cp join public.tenant_sales sa on sa.id=cp.sale_id and sa.unit_id=u where cp.unit_id=u and cp.customer_id=cid and cp.cancelled_at is null and (now() at time zone tz)::date>=cp.starts_on and (now() at time zone tz)::date<cp.ends_on and coalesce((select sum(r.amount_cents) from public.tenant_receipts r where r.sale_id=cp.sale_id and r.reversed_at is null),0)>=sa.total_cents order by cp.ends_on limit 20) x),'[]');
 elsif action in ('commission_rules','commission_rule_save','commission_rule_remove') then
  if not private.has_permission(o,u,'commission.other') or not private.has_permission(o,u,'team.manage') then raise exception 'forbidden' using errcode='42501';end if;
  if action='commission_rules' then return coalesce((select jsonb_agg(to_jsonb(x)) from (select r.*,p1.display_name professional_name,coalesce(s.name,p2.name,'Clube de assinaturas') item_name from public.tenant_commission_item_settings r join public.memberships m on m.id=r.professional_id join public.profiles p1 on p1.id=m.user_id left join public.services s on s.id=r.service_id left join public.tenant_products p2 on p2.id=r.product_id where r.unit_id=u order by p1.display_name) x),'[]');end if;
  perform 1 from public.barbershops where id=u for update;
  if action='commission_rule_remove' then delete from public.tenant_commission_item_settings where id=(p->>'id')::uuid and unit_id=u;else
   prof:=(p->>'professional_id')::uuid;service:=nullif(p->>'service_id','')::uuid;product:=nullif(p->>'product_id','')::uuid;is_club:=coalesce((p->>'club')::boolean,false);
   if not private.professional_ok(u,prof) or num_nonnulls(service,product)+(case when is_club then 1 else 0 end)<>1 then raise exception 'invalid_rule' using errcode='22023';end if;
   delete from public.tenant_commission_item_settings r where r.unit_id=u and r.professional_id=prof and r.service_id is not distinct from service and r.product_id is not distinct from product and r.club=is_club;
   insert into public.tenant_commission_item_settings(unit_id,professional_id,service_id,product_id,club,percentage,fixed_cents) values(u,prof,service,product,is_club,coalesce((p->>'percentage')::numeric,0),coalesce((p->>'fixed_cents')::bigint,0));end if;
 elsif action in ('loyalty_eligible','loyalty_config','loyalty_redeem') then
  if not private.has_permission(o,u,'loyalty.manage') then raise exception 'forbidden' using errcode='42501';end if;
  if action='loyalty_eligible' then return jsonb_build_object('program',coalesce((select to_jsonb(x) from public.tenant_loyalty_programs x where x.unit_id=u),'{}'),'appointments',coalesce((select jsonb_agg(to_jsonb(x)) from (select a.id,a.customer_id,a.starts_at,a.price_cents,c.first_name||' '||c.last_name customer_name from public.appointments a join public.customers c on c.id=a.customer_id where a.unit_id=u and a.status='completed' and a.covered_cents=0 and not exists(select 1 from public.tenant_receipts r where r.appointment_id=a.id) order by a.starts_at desc limit 100) x),'[]'),'redemptions',coalesce((select jsonb_agg(to_jsonb(x)) from (select r.*,c.first_name||' '||c.last_name customer_name from public.tenant_loyalty_redemptions r join public.customers c on c.id=r.customer_id where r.unit_id=u order by r.created_at desc limit 100) x),'[]'));
  elsif action='loyalty_config' then
   perform 1 from public.barbershops where id=u for update;
   kind:=p->>'reward_kind';service:=nullif(p->>'reward_service_id','')::uuid;amount:=coalesce((p->>'reward_cents')::bigint,0);select coalesce(array_agg(distinct value::uuid),'{}') into eligible from jsonb_array_elements_text(coalesce(p->'eligible_services','[]'));
   if kind not in ('description','fixed','free_service') or (kind='fixed' and amount<=0) or (kind='free_service' and service is null) or exists(select 1 from unnest(eligible) x(id) where not exists(select 1 from public.services s where s.id=x.id and s.unit_id=u)) then raise exception 'invalid_reward' using errcode='22023';end if;
   update public.tenant_loyalty_programs set reward_kind=kind,reward_cents=case when kind='fixed' then amount else 0 end,reward_service_id=case when kind='free_service' then service end,validity_days=nullif(p->>'validity_days','')::int,eligible_services=eligible where unit_id=u;if not found then raise exception 'invalid_reward' using errcode='22023';end if;
  else
   if not private.has_permission(o,u,'discount.apply') then raise exception 'forbidden' using errcode='42501';end if;
   perform 1 from public.barbershops where id=u for update;aid:=(p->>'appointment_id')::uuid;
   if exists(select 1 from public.tenant_loyalty_redemptions where unit_id=u and appointment_id=aid) then return jsonb_build_object('ok',true);end if;
   select * into pr from public.tenant_loyalty_programs where unit_id=u and enabled;select * into ap from public.appointments where id=aid and unit_id=u and status='completed' and customer_id is not null and covered_cents=0 for update;
   if pr.unit_id is null or ap.id is null or exists(select 1 from public.tenant_receipts where appointment_id=aid) then raise exception 'invalid_reward' using errcode='23514';end if;
   select coalesce(sum(v.delta),0) into visits from public.tenant_loyalty_visits v where v.unit_id=u and v.customer_id=ap.customer_id and v.status='confirmed' and (pr.validity_days is null or coalesce(v.confirmed_at,v.created_at)>=now()-make_interval(days=>pr.validity_days));
   if visits<pr.target_visits then raise exception 'insufficient_visits' using errcode='23514';end if;
   if pr.reward_kind='fixed' then covered:=least(pr.reward_cents,ap.price_cents);elsif pr.reward_kind='free_service' then select coalesce(sum(price_cents),0) into covered from public.appointment_services where appointment_id=aid and service_id=pr.reward_service_id;else raise exception 'invalid_reward' using errcode='22023';end if;
   if covered<=0 then raise exception 'invalid_reward' using errcode='23514';end if;
   insert into public.tenant_loyalty_redemptions(unit_id,customer_id,appointment_id,visits_used,covered_cents,actor_id) values(u,ap.customer_id,aid,pr.target_visits,covered,auth.uid());
   insert into public.tenant_loyalty_visits(unit_id,customer_id,delta,status,reason,actor_id,confirmed_at) values(u,ap.customer_id,-pr.target_visits,'confirmed','Resgate '||aid,auth.uid(),now());
   update public.appointments set covered_cents=covered where id=aid;update public.attendances set financial_status=case when covered=ap.price_cents then 'paid' else 'partial' end where appointment_id=aid;
  end if;
 elsif action='club_use' then
  if not private.has_permission(o,u,'club.manage') or not exists(select 1 from public.tenant_club_settings where unit_id=u and enabled) then raise exception 'forbidden' using errcode='42501';end if;
  perform 1 from public.barbershops where id=u for update;aid:=(p->>'appointment_id')::uuid;ident:=(p->>'period_id')::uuid;
  if exists(select 1 from public.tenant_club_usage where unit_id=u and appointment_id=aid and period_id=ident) then return jsonb_build_object('ok',true);end if;
  select * into period from public.tenant_club_periods where id=ident and unit_id=u and cancelled_at is null for update;
  select * into ap from public.appointments where id=aid and unit_id=u and status='completed' and customer_id=period.customer_id and covered_cents=0 for update;
  if period.id is null or ap.id is null or exists(select 1 from public.tenant_receipts where appointment_id=aid) or exists(select 1 from public.tenant_club_usage where appointment_id=aid) then raise exception 'invalid_appointment' using errcode='23514';end if;
  if (select coalesce(sum(amount_cents),0) from public.tenant_receipts where sale_id=period.sale_id and reversed_at is null)<(select total_cents from public.tenant_sales where id=period.sale_id) then raise exception 'unpaid_period' using errcode='23514';end if;
  local_start:=ap.starts_at at time zone tz;local_end:=ap.ends_at at time zone tz;
  if local_start::date<period.starts_on or local_start::date>=period.ends_on or local_start::date<>local_end::date or not exists(select 1 from jsonb_array_elements_text(period.snapshot->'weekdays') w(value) where value::int=extract(dow from local_start)::int) or local_start::time<(period.snapshot->>'starts')::time or local_end::time>(period.snapshot->>'ends')::time then raise exception 'invalid_use_time' using errcode='23514';end if;
  select count(*),coalesce(sum(s.price_cents),0) into service_count,covered from public.appointment_services s where s.appointment_id=aid and exists(select 1 from jsonb_array_elements_text(period.snapshot->'service_ids') x(value) where value::uuid=s.service_id);
  if service_count=0 or covered<=0 then raise exception 'service_not_included' using errcode='23514';end if;
  select count(*),coalesce(sum(cu.service_count),0) into used,used_services from public.tenant_club_usage cu where cu.period_id=period.id;
  if ((period.snapshot->>'max_visits') is not null and used+1>(period.snapshot->>'max_visits')::int) or ((period.snapshot->>'max_services') is not null and used_services+service_count>(period.snapshot->>'max_services')::int) then raise exception 'usage_limit' using errcode='23514';end if;
  insert into public.tenant_club_usage(unit_id,period_id,appointment_id,service_count,covered_cents,actor_id) values(u,period.id,aid,service_count,covered,auth.uid());update public.appointments set covered_cents=covered where id=aid;update public.attendances set financial_status=case when covered=ap.price_cents then 'paid' else 'partial' end where appointment_id=aid;
  select * into rule from public.tenant_commission_rules r where r.appointment_id=aid;
  if found and rule.club_percentage is not null then amount:=case when rule.club_percentage>0 then round(covered*rule.club_percentage/100)::bigint else coalesce(rule.club_fixed_cents,0)*service_count end;insert into public.tenant_commission_events(unit_id,appointment_id,professional_id,kind,amount_cents) values(u,aid,ap.professional_id,'club',amount);end if;
 else raise exception 'invalid_action' using errcode='22023';end if;
 perform private.audit(o,u,'benefits.'||action);return jsonb_build_object('ok',true);
end $$;
commit;
