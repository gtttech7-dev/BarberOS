begin;
create table public.tenant_categories(
 id uuid primary key default gen_random_uuid(),unit_id uuid not null references public.barbershops(id),kind text not null check(kind in ('service','stock')),name text not null check(length(trim(name)) between 1 and 120),unique(unit_id,kind,name)
);
alter table public.tenant_categories enable row level security;
revoke all on public.tenant_categories from public,anon,authenticated;
insert into public.tenant_categories(unit_id,kind,name) select distinct unit_id,'service',category from public.services where length(trim(category)) between 1 and 120 on conflict do nothing;
insert into public.tenant_categories(unit_id,kind,name) select distinct unit_id,'stock',category from public.tenant_products where length(trim(category)) between 1 and 120 on conflict do nothing;
create function private.rc10_category(action text,p jsonb,k text) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=(p->>'unit_id')::uuid; o uuid; ident uuid:=nullif(p->>'id','')::uuid; nm text:=trim(p->>'name'); old_name text; begin
 if auth.uid() is null or not private.ready_actor() or private.is_admin() or k not in ('service','stock') then raise exception 'forbidden' using errcode='42501';end if;
 select organization_id into o from public.barbershops where id=u and status='active';
 if o is null or not private.has_unit(o,u) or not private.has_permission(o,u,case when k='service' then 'services.manage' else 'inventory.manage' end) then raise exception 'forbidden' using errcode='42501';end if;
 if action='categories_list' then return coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'name',c.name) order by c.name) from public.tenant_categories c where c.unit_id=u and c.kind=k),'[]');end if;
 perform 1 from public.barbershops where id=u for update;
 if ident is not null then select c.name into old_name from public.tenant_categories c where c.id=ident and c.unit_id=u and c.kind=k for update;if not found then raise exception 'not_found' using errcode='PT404';end if;end if;
 if action='category_save' then
  if coalesce(length(nm),0) not between 1 and 120 then raise exception 'invalid_category' using errcode='22023';end if;
  if exists(select 1 from public.tenant_categories c where c.unit_id=u and c.kind=k and lower(c.name)=lower(nm) and c.id is distinct from ident) then raise exception 'category_exists' using errcode='23505';end if;
  if ident is null then insert into public.tenant_categories(unit_id,kind,name) values(u,k,nm) returning id into ident;else update public.tenant_categories set name=nm where id=ident;end if;
 elsif action='category_delete' and ident is not null then delete from public.tenant_categories where id=ident;nm:='';
 else raise exception 'invalid_action' using errcode='22023';end if;
 if old_name is not null and old_name is distinct from nm then
  if k='service' then update public.services set category=nm where unit_id=u and category=old_name;else update public.tenant_products set category=nm where unit_id=u and category=old_name;end if;
 end if;
 perform private.audit(o,u,k||'.'||action);return jsonb_build_object('id',ident);
end $$;
create function private.rc10_hours_many(p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=(p->>'unit_id')::uuid; m uuid:=(p->>'professional_id')::uuid; o uuid; days integer[]; st time:=(p->>'starts')::time; en time:=(p->>'ends')::time; begin
 if auth.uid() is null or not private.ready_actor() or private.is_admin() then raise exception 'forbidden' using errcode='42501';end if;
 select organization_id into o from public.barbershops where id=u and status='active';
 if o is null or not private.has_unit(o,u) or not private.professional_ok(u,m) or not (private.has_permission(o,u,'services.manage') or (m=private.member_id(o) and private.has_permission(o,u,'availability.own'))) then raise exception 'forbidden' using errcode='42501';end if;
 if jsonb_typeof(p->'weekdays') is distinct from 'array' or jsonb_array_length(p->'weekdays') not between 1 and 7 or st is null or en is null or en<=st then raise exception 'invalid_hours' using errcode='22023';end if;
 select array_agg(distinct value::int) into days from jsonb_array_elements_text(p->'weekdays');
 if days is null or array_position(days,null) is not null or not days<@array[0,1,2,3,4,5,6] then raise exception 'invalid_days' using errcode='22023';end if;
 perform private.lock_professional(m);
 insert into public.working_hours(unit_id,professional_id,weekday,starts,ends) select u,m,d,st,en from unnest(days) d on conflict(unit_id,professional_id,weekday,starts) do update set ends=excluded.ends;
 if exists(select 1 from public.appointments a1 where a1.unit_id=u and a1.professional_id=m and a1.starts_at>now() and a1.status in ('scheduled','arrived','waiting','in_service') and private.slot_state(u,m,a1.starts_at,a1.ends_at,a1.id)<>'free') then raise exception 'existing_booking' using errcode='23514';end if;
 perform private.audit(o,u,'hours_save_many');return jsonb_build_object('saved',cardinality(days));end $$;
create function private.rc10_history(p jsonb) returns jsonb language plpgsql stable security definer set search_path='' as $$ declare u uuid:=(p->>'unit_id')::uuid;o uuid;begin
 if auth.uid() is null or not private.ready_actor() or private.is_admin() then raise exception 'forbidden' using errcode='42501';end if;
 select organization_id into o from public.barbershops where id=u and status='active';
 if o is null or not private.has_unit(o,u) or not private.has_permission(o,u,'audit.view') then raise exception 'forbidden' using errcode='42501';end if;
 return coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc,x.id) from (
 select * from (select 'audit:'||e.id::text id,'audit' kind,e.action,e.created_at,coalesce(pr.display_name,'Sistema / site público') actor,null::text old_status,null::text new_status,null::timestamptz starts_at from public.audit_events e left join public.profiles pr on pr.id=e.actor_id where e.organization_id=o and e.unit_id=u order by e.created_at desc limit 200) ae
 union all select * from (select 'status:'||h.id::text,'status','appointment_status',h.created_at,coalesce(pr.display_name,'Sistema / site público'),h.old_status,h.new_status,a.starts_at from public.appointment_status_history h join public.appointments a on a.id=h.appointment_id left join public.profiles pr on pr.id=h.actor_id where a.organization_id=o and a.unit_id=u order by h.created_at desc limit 200) sh
 order by created_at desc,id limit 200) x),'[]');end $$;
revoke all on function private.rc10_category(text,jsonb,text),private.rc10_hours_many(jsonb),private.rc10_history(jsonb) from public,anon,authenticated;
grant execute on function private.rc10_category(text,jsonb,text),private.rc10_hours_many(jsonb),private.rc10_history(jsonb) to authenticated;
-- Add routing branches without replacing the previous RC6 wrappers with older code.
do $migration$ declare ddl text; anchor text;begin
 ddl:=pg_get_functiondef('private.oper_command(text,jsonb)'::regprocedure);anchor:=$old$for v in select distinct value from jsonb_array_elements(p->'weekdays') loop
    perform private.oper_command('hours_save',jsonb_build_object('unit_id',u,'professional_id',m,'weekday',v#>>'{}','starts',p->>'starts','ends',p->>'ends'));
   end loop;$old$;
 ddl:=replace(ddl,chr(13),'');if strpos(ddl,anchor)=0 then raise exception 'unexpected_setup_professional';end if;
 execute replace(ddl,anchor,'perform private.rc10_hours_many(p);');
 ddl:=pg_get_functiondef('public.barberos_oper(text,jsonb)'::regprocedure);anchor:='case when action in (''queue_schedule'',''queue_finish'')';if strpos(ddl,anchor)=0 then raise exception 'unexpected_oper_wrapper';end if;
 execute replace(ddl,anchor,'case when action in (''categories_list'',''category_save'',''category_delete'') then private.rc10_category(action,p,''service'') when action=''hours_save_many'' then private.rc10_hours_many(p) when action in (''queue_schedule'',''queue_finish'')');
 ddl:=pg_get_functiondef('public.barberos_finance(text,jsonb)'::regprocedure);anchor:='case when action in (''team_pay_list'',''team_pay_save'')';if strpos(ddl,anchor)=0 then raise exception 'unexpected_finance_wrapper';end if;
 execute replace(ddl,anchor,'case when action in (''categories_list'',''category_save'',''category_delete'') then private.rc10_category(action,p,''stock'') when action in (''team_pay_list'',''team_pay_save'')');
 ddl:=pg_get_functiondef('public.barberos_reports(text,jsonb)'::regprocedure);anchor:='select private.report_command(action,p)';if strpos(ddl,anchor)=0 then raise exception 'unexpected_report_wrapper';end if;
 execute replace(ddl,anchor,'select case when action=''history'' then private.rc10_history(p) else private.report_command(action,p) end');
end $migration$;
commit;
