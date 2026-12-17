begin;
-- Delegation is opt-in, unit-scoped, and never grants owner-only access.
insert into public.permissions(key,owner_only) values('team.delegate',false) on conflict do nothing;
create function private.rc121_manager_team(action text,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=(p->>'unit_id')::uuid;o uuid;actor uuid;target public.memberships;uid uuid;mid uuid;role_value public.member_role;nm text:=trim(p->>'name');ph text:=coalesce(p->>'phone','');begin
 if auth.uid() is null or not private.ready_actor() or private.is_admin() then raise exception 'forbidden' using errcode='42501';end if;
 select b.organization_id into o from public.barbershops b where b.id=u and b.status='active';actor:=private.member_id(o);
 if o is null or not private.has_permission(o,u,'team.delegate') or not exists(select 1 from public.memberships m where m.id=actor and m.role='manager') then raise exception 'forbidden' using errcode='42501';end if;
 if action='list' then
  return coalesce((select jsonb_agg(jsonb_build_object('id',m.id,'display_name',pr.display_name,'phone',pr.phone,'role',m.role,'status',m.status) order by pr.display_name) from public.memberships m join public.profiles pr on pr.id=m.user_id join public.unit_memberships um on um.membership_id=m.id and um.unit_id=u and um.status='active' where m.organization_id=o and m.role in ('barber','receptionist') and not exists(select 1 from public.unit_memberships x where x.membership_id=m.id and x.unit_id<>u and x.status='active')),'[]');
 end if;
 if coalesce(length(nm),0) not between 1 and 120 or length(ph)>30 then raise exception 'invalid_field' using errcode='22023';end if;
 if action in ('preflight','create') then
  role_value:=(p->>'role')::public.member_role;
  if role_value is null or role_value not in ('barber','receptionist') then raise exception 'forbidden' using errcode='42501';end if;
  perform 1 from public.organizations where id=o for update;perform private.assert_limit(o,'staff');
  if action='preflight' then return '{}'::jsonb;end if;
  uid:=(p->>'user_id')::uuid;
  if not exists(select 1 from auth.users au where au.id=uid and au.email_confirmed_at is not null and au.raw_app_meta_data->>'barberos_provision_actor'=auth.uid()::text and au.raw_app_meta_data->>'barberos_provision_nonce'=p->>'nonce' and au.raw_app_meta_data->>'barberos_provision_kind'='manager_staff_create' and au.raw_app_meta_data->>'barberos_provision_org'=o::text and au.raw_app_meta_data->>'barberos_provision_unit'=u::text) then raise exception 'invalid_provision' using errcode='42501';end if;
  insert into public.profiles(id,display_name,phone,must_change_password) values(uid,nm,nullif(ph,''),false);
  insert into public.memberships(organization_id,user_id,role) values(o,uid,role_value) returning id into mid;
  insert into public.unit_memberships(organization_id,membership_id,unit_id) values(o,mid,u);
  -- Restrict even implicit role defaults to capabilities the manager currently possesses.
  insert into public.permission_overrides(organization_id,membership_id,unit_id,permission,allowed)
   select o,mid,u,rp.permission,false from public.role_permissions rp join public.permissions perm on perm.key=rp.permission where rp.role=role_value and rp.permission<>'unit.view' and not perm.owner_only and not private.has_permission(o,u,rp.permission);
 elsif action='edit' then
  select * into target from public.memberships m where m.id=(p->>'membership_id')::uuid and m.organization_id=o and m.role in ('barber','receptionist') and exists(select 1 from public.unit_memberships x where x.membership_id=m.id and x.unit_id=u and x.status='active') and not exists(select 1 from public.unit_memberships x where x.membership_id=m.id and x.unit_id<>u and x.status='active') for update;
  if not found then raise exception 'forbidden' using errcode='42501';end if;
  mid:=target.id;update public.profiles set display_name=nm,phone=nullif(ph,'') where id=target.user_id;
 else raise exception 'invalid_action' using errcode='22023';end if;
 perform private.audit(o,u,'manager.team.'||action);return jsonb_build_object('id',mid);
end $$;
create function public.barberos_manager_team(action text,p jsonb) returns jsonb language sql security invoker set search_path='' as $$ select private.rc121_manager_team(action,p) $$;
revoke all on function private.rc121_manager_team(text,jsonb),public.barberos_manager_team(text,jsonb) from public,anon,authenticated;
grant execute on function private.rc121_manager_team(text,jsonb),public.barberos_manager_team(text,jsonb) to authenticated;
-- Replace selected weekdays only; materialize default hours for all unedited days first.
create function private.rc121_weekly_hours(action text,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=(p->>'unit_id')::uuid;m uuid:=(p->>'professional_id')::uuid;o uuid;days integer[];seg jsonb;st time;en time;previous_end time;begin
 if auth.uid() is null or not private.ready_actor() or private.is_admin() then raise exception 'forbidden' using errcode='42501';end if;
 select b.organization_id into o from public.barbershops b where b.id=u and b.status='active';
 if o is null or not private.has_unit(o,u) or not private.professional_ok(u,m) or not (private.has_permission(o,u,'services.manage') or (m=private.member_id(o) and private.has_permission(o,u,'availability.own'))) then raise exception 'forbidden' using errcode='42501';end if;
 if action='get' then return coalesce((select jsonb_agg(to_jsonb(h) order by h.weekday,h.starts) from private.effective_hours(u,m) h),'[]');end if;
 if action<>'replace' or jsonb_typeof(p->'days') is distinct from 'array' or jsonb_array_length(p->'days') not between 1 and 7 or jsonb_typeof(p->'segments') is distinct from 'array' or jsonb_array_length(p->'segments')>12 then raise exception 'invalid_hours' using errcode='22023';end if;
 select array_agg(distinct x::int) into days from jsonb_array_elements_text(p->'days') x;
 if days is null or array_position(days,null) is not null or not days<@array[0,1,2,3,4,5,6] then raise exception 'invalid_days' using errcode='22023';end if;
 for seg in select value from jsonb_array_elements(p->'segments') order by value->>'starts' loop
  if coalesce(seg->>'starts','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' or coalesce(seg->>'ends','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then raise exception 'invalid_hours' using errcode='22023';end if;
  st:=(seg->>'starts')::time;en:=(seg->>'ends')::time;if st>=en or (previous_end is not null and st<previous_end) then raise exception 'invalid_hours' using errcode='22023';end if;previous_end:=en;
 end loop;
 perform private.lock_professional(m);
 if not exists(select 1 from public.working_hours h where h.unit_id=u and h.professional_id=m) then
  insert into public.working_hours(unit_id,professional_id,weekday,starts,ends) select u,m,h.weekday,h.starts,h.ends from private.effective_hours(u,m) h;
 end if;
 delete from public.working_hours h where h.unit_id=u and h.professional_id=m and h.weekday=any(days);
 insert into public.working_hours(unit_id,professional_id,weekday,starts,ends) select u,m,d,(s->>'starts')::time,(s->>'ends')::time from unnest(days) d cross join jsonb_array_elements(p->'segments') s;
 -- Empty weekly schedules would reactivate the global fallback. Reject instead.
 if not exists(select 1 from public.working_hours h where h.unit_id=u and h.professional_id=m) then raise exception 'empty_week' using errcode='22023';end if;
 if exists(select 1 from public.appointments a where a.unit_id=u and a.professional_id=m and a.starts_at>now() and a.status in ('scheduled','arrived','waiting','in_service') and private.slot_state(u,m,a.starts_at,a.ends_at,a.id)<>'free') then raise exception 'existing_booking' using errcode='23514';end if;
 perform private.audit(o,u,'hours.replace_days');return '{}'::jsonb;
end $$;
create function public.barberos_weekly_hours(action text,p jsonb) returns jsonb language sql security invoker set search_path='' as $$select private.rc121_weekly_hours(action,p)$$;
revoke all on function private.rc121_weekly_hours(text,jsonb),public.barberos_weekly_hours(text,jsonb) from public,anon,authenticated;
grant execute on function private.rc121_weekly_hours(text,jsonb),public.barberos_weekly_hours(text,jsonb) to authenticated;
commit;
