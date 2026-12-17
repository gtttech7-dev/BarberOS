begin;
-- Preserve the old history RPC. New paginated action does not fetch private history until requested.
create function private.rc11_history(p jsonb) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare u uuid:=(p->>'unit_id')::uuid;o uuid;pg integer:=greatest(0,least(10000,coalesce((p->>'page')::int,0)));filter_kind text:=coalesce(p->>'kind','all');term text:=left(trim(coalesce(p->>'search','')),120);d1 date:=nullif(p->>'from','')::date;d2 date:=nullif(p->>'to','')::date;tz text;result jsonb;begin
 if auth.uid() is null or not private.ready_actor() or private.is_admin() then raise exception 'forbidden' using errcode='42501';end if;
 select organization_id,timezone into o,tz from public.barbershops where id=u and status='active';
 if o is null or not private.has_unit(o,u) or not private.has_permission(o,u,'audit.view') then raise exception 'forbidden' using errcode='42501';end if;
 if filter_kind not in ('all','audit','status') or (d1 is not null and d2 is not null and d2<d1) then raise exception 'invalid_filter' using errcode='22023';end if;
 with events as (
 select 'audit:'||e.id::text id,'audit' kind,e.action,e.created_at,coalesce(pr.display_name,'Sistema / site público') actor,null::text old_status,null::text new_status,null::timestamptz starts_at from public.audit_events e left join public.profiles pr on pr.id=e.actor_id where e.organization_id=o and e.unit_id=u and filter_kind in ('all','audit')
 union all select 'status:'||h.id::text,'status','appointment_status',h.created_at,coalesce(pr.display_name,'Sistema / site público'),h.old_status,h.new_status,a.starts_at from public.appointment_status_history h join public.appointments a on a.id=h.appointment_id left join public.profiles pr on pr.id=h.actor_id where a.organization_id=o and a.unit_id=u and filter_kind in ('all','status')
 ), filtered as (select * from events e where (d1 is null or e.created_at>=d1::timestamp at time zone tz) and (d2 is null or e.created_at<(d2+1)::timestamp at time zone tz) and (term='' or strpos(lower(concat_ws(' ',e.actor,e.action,e.old_status,e.new_status)),lower(term))>0)), page_rows as (select * from filtered order by created_at desc,id limit 26 offset pg*25)
 select jsonb_build_object('items',coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc,x.id) from (select * from page_rows limit 25) x),'[]'),'has_more',(select count(*)>25 from page_rows)) into result;return result;
end $$;
create function public.barberos_history_page(p jsonb) returns jsonb language sql security invoker set search_path='' as $$ select private.rc11_history(p) $$;
revoke all on function private.rc11_history(jsonb),public.barberos_history_page(jsonb) from public,anon,authenticated;
grant execute on function private.rc11_history(jsonb),public.barberos_history_page(jsonb) to authenticated;
-- Fix a wrong unpaid current-month reference only on explicit owner request. Do not touch past periods or recorded payments.
create function private.rc11_salary_reference(p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=(p->>'unit_id')::uuid;o uuid;tz text;m uuid:=(p->>'professional_id')::uuid;mo date:=(p->>'month_start')::date;configured bigint;prior bigint;begin
 if auth.uid() is null or not private.ready_actor() or private.is_admin() then raise exception 'forbidden' using errcode='42501';end if;
 select organization_id,timezone into o,tz from public.barbershops where id=u and status='active' and is_primary;
 if o is null or not private.owner_of(o) or not private.has_unit(o,u) then raise exception 'forbidden' using errcode='42501';end if;
 if mo is distinct from date_trunc('month',now() at time zone tz)::date then raise exception 'invalid_dates' using errcode='22023';end if;
 -- Serialize with team_payment in the same lock order.
 perform 1 from public.organizations where id=o for update;
 perform 1 from public.barbershops where id=u for update;
 perform 1 from public.memberships mm where mm.id=m and mm.organization_id=o and mm.role<>'owner' and mm.status='active' for update;if not found then raise exception 'not_found' using errcode='PT404';end if;
 select salary_cents into configured from public.staff_commission_settings where membership_id=m;
 if configured is null or configured<=0 then raise exception 'invalid_salary' using errcode='22023';end if;
 select salary_cents into prior from public.tenant_salary_months where organization_id=o and professional_id=m and month_start=mo for update;
 if exists(select 1 from public.tenant_team_payments t where t.organization_id=o and t.professional_id=m and t.month_start=mo and t.salary_cents>0) then raise exception 'salary_already_paid' using errcode='23514';end if;
 if prior is distinct from 0 then raise exception 'salary_reference_not_zero' using errcode='23514';end if;
 update public.tenant_salary_months set salary_cents=configured where organization_id=o and professional_id=m and month_start=mo;
 perform private.audit(o,u,'salary.reference_corrected');return jsonb_build_object('salary_cents',configured);
end $$;
create function public.barberos_salary_reference(p jsonb) returns jsonb language sql security invoker set search_path='' as $$ select private.rc11_salary_reference(p) $$;
revoke all on function private.rc11_salary_reference(jsonb),public.barberos_salary_reference(jsonb) from public,anon,authenticated;
grant execute on function private.rc11_salary_reference(jsonb),public.barberos_salary_reference(jsonb) to authenticated;
create index if not exists rc11_audit_unit_date_idx on public.audit_events(unit_id,created_at desc);
commit;
