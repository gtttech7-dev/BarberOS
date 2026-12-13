begin;
-- Additional services on an active attendance; retain existing price/duration snapshots.
create function private.attendance_items_command(action text,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=(p->>'unit_id')::uuid; aid uuid:=(p->>'appointment_id')::uuid; o uuid; ap public.appointments; ids uuid[]; fresh uuid[]; n int; mins int; extra bigint; new_end timestamptz; begin
 if not private.ready_actor() or private.is_admin() then raise exception 'forbidden' using errcode='42501';end if;
 select organization_id into o from public.barbershops where id=u and status='active';
 if o is null or not private.has_unit(o,u) then raise exception 'forbidden' using errcode='42501';end if;
 if action<>'add_services' then raise exception 'invalid_action' using errcode='22023';end if;
 select * into ap from public.appointments where id=aid and unit_id=u;if not found then raise exception 'invalid_appointment' using errcode='22023';end if;
 perform private.lock_professional(ap.professional_id);
 select * into ap from public.appointments where id=aid and unit_id=u for update;
 if not private.has_permission(o,u,'attendance.manage') and not(ap.professional_id=private.member_id(o) and private.has_permission(o,u,'attendance.own')) then raise exception 'forbidden' using errcode='42501';end if;
 if ap.status<>'in_service' then raise exception 'invalid_appointment' using errcode='23514';end if;
 if jsonb_typeof(p->'service_ids') is distinct from 'array' then raise exception 'invalid_items' using errcode='22023';end if;
 select array_agg(distinct value::uuid) into ids from jsonb_array_elements_text(p->'service_ids');
 if ids is null or cardinality(ids)>10 then raise exception 'invalid_items' using errcode='22023';end if;
 select array_agg(x) into fresh from unnest(ids) x where not exists(select 1 from public.appointment_services s where s.appointment_id=aid and s.service_id=x);
 -- Replaying the same selection is harmless; services already booked retain their snapshot.
 if fresh is null then return jsonb_build_object('id',aid,'price_cents',ap.price_cents,'ends_at',ap.ends_at);end if;
 if (select count(*) from public.appointment_services where appointment_id=aid)+cardinality(fresh)>10 then raise exception 'invalid_items' using errcode='22023';end if;
 select count(*),sum(q.duration_minutes),sum(q.price_cents) into n,mins,extra from private.service_quote(u,ap.professional_id,fresh,false) q;
 if n<>cardinality(fresh) or mins is null or mins<=0 then raise exception 'invalid_items' using errcode='23514';end if;
 new_end:=ap.ends_at+make_interval(mins=>mins);
 if new_end-ap.starts_at>interval '12 hours' or private.slot_state(u,ap.professional_id,ap.starts_at,new_end,aid)<>'free' then raise exception 'slot_unavailable' using errcode='23P01';end if;
 insert into public.appointment_services(appointment_id,service_id,name,price_cents,duration_minutes) select aid,q.* from private.service_quote(u,ap.professional_id,fresh,false) q;
 update public.appointments set ends_at=new_end,price_cents=price_cents+extra where id=aid;
 perform private.audit(o,u,'attendance.add_services');return jsonb_build_object('id',aid,'price_cents',ap.price_cents+extra,'ends_at',new_end);
end $$;
create function public.barberos_attendance_items(action text,p jsonb) returns jsonb language sql security invoker set search_path='' as $$ select private.attendance_items_command(action,p) $$;
revoke all on function private.attendance_items_command(text,jsonb),public.barberos_attendance_items(text,jsonb) from public,anon,authenticated;
grant execute on function private.attendance_items_command(text,jsonb),public.barberos_attendance_items(text,jsonb) to authenticated;
commit;
