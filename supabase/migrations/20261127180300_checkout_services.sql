begin;
create table public.tenant_checkout_v3_requests(unit_id uuid not null references public.barbershops(id),request_id uuid primary key,actor_id uuid not null references public.profiles(id),payload jsonb not null,result jsonb not null,created_at timestamptz not null default now());
alter table public.tenant_checkout_v3_requests enable row level security;
revoke all on public.tenant_checkout_v3_requests from public,anon,authenticated;
create function private.checkout_v3(action text,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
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
  -- Quick sale uses the same scheduling, permission and attendance lifecycle as manual work.
  aid:=(private.oper_command('quick_create',jsonb_build_object('unit_id',u,'professional_id',prof,'service_ids',to_jsonb(ids),'customer_id',cid,'request_id',gen_random_uuid(),'notes','Venda direta')) ->>'id')::uuid;
  if aid is null then raise exception 'invalid_appointment' using errcode='23514';end if;
  perform private.oper_command('appointment_status',jsonb_build_object('unit_id',u,'id',aid,'status','completed'));
 end if;
 if aid is not null then select customer_id into cid from public.appointments where id=aid and unit_id=u;end if;
 answer:=private.checkout_command('create',(p-'service_ids')||jsonb_build_object('appointment_id',aid,'customer_id',cid));
 if (answer->>'pending_cents')::bigint>0 and cid is null then raise exception 'customer_required_for_debt' using errcode='23514';end if;
 insert into public.tenant_checkout_v3_requests(unit_id,request_id,actor_id,payload,result) values(u,rid,auth.uid(),p,answer);
 return answer;
end $$;
create or replace function public.barberos_checkout(action text,p jsonb) returns jsonb language sql security invoker set search_path='' as $$select private.checkout_v3(action,p)$$;
revoke all on function private.checkout_v3(text,jsonb),public.barberos_checkout(text,jsonb) from public,anon,authenticated;
grant execute on function private.checkout_v3(text,jsonb),public.barberos_checkout(text,jsonb) to authenticated;
commit;
