begin;
alter table public.waiting_queue drop constraint waiting_queue_service_ids_check;
alter table public.waiting_queue add constraint waiting_queue_service_ids_check check(cardinality(service_ids) between 0 and 10);
-- Queue operations are atomic. No financial changes are made until the explicit confirmation.
create table public.tenant_queue_requests(
 request_id uuid primary key,unit_id uuid not null references public.barbershops(id),actor_id uuid not null references public.profiles(id),
 action text not null,payload jsonb not null,result jsonb not null,created_at timestamptz not null default now()
);
alter table public.tenant_queue_requests enable row level security;
revoke all on public.tenant_queue_requests from public,anon,authenticated;
create function private.rc6_queue(action text,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=(p->>'unit_id')::uuid; qid uuid:=(p->>'id')::uuid; rid uuid:=(p->>'request_id')::uuid; o uuid; m uuid; cid uuid; aid uuid;
 w public.waiting_queue; a public.appointments; old public.tenant_queue_requests; ids uuid[]; result jsonb; quoted bigint; n int; due bigint; paid bigint:=0; amount bigint; line jsonb; stamp timestamptz; mode text:=p->>'payment_mode';
begin
 if not private.ready_actor() or private.is_admin() or auth.uid() is null then raise exception 'forbidden' using errcode='42501';end if;
 select organization_id into o from public.barbershops where id=u and status='active' for update;
 if o is null or not private.has_permission(o,u,'queue.manage') then raise exception 'forbidden' using errcode='42501';end if;
 if action not in ('queue_schedule','queue_finish') or rid is null or qid is null then raise exception 'invalid_request' using errcode='22023';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(u::text,43));
 select * into old from public.tenant_queue_requests where request_id=rid;
 if found then
  if old.unit_id<>u or old.actor_id<>auth.uid() or old.action<>action or old.payload is distinct from p then raise exception 'idempotency_conflict' using errcode='23505';end if;
  return old.result;
 end if;
 select * into w from public.waiting_queue where id=qid and unit_id=u for update;
 if not found or w.status not in ('waiting','converted') then raise exception 'invalid_queue' using errcode='23514';end if;
 cid:=nullif(p->>'customer_id','')::uuid;
 if cid is not null and not exists(select 1 from public.customers c where c.id=cid and c.unit_id=u and c.active) then raise exception 'invalid_customer' using errcode='23514';end if;
 if p?'service_ids' then
  if jsonb_typeof(p->'service_ids') is distinct from 'array' then raise exception 'invalid_services' using errcode='22023';end if;
  select coalesce(array_agg(value::uuid),'{}'::uuid[]) into ids from jsonb_array_elements_text(p->'service_ids');
 else ids:=w.service_ids;end if;
 m:=coalesce(nullif(p->>'professional_id','')::uuid,w.professional_id,private.member_id(o));
 if action='queue_schedule' then
  if w.status<>'waiting' or not private.has_permission(o,u,'agenda.manage') then raise exception 'forbidden' using errcode='42501';end if;
  if not private.professional_ok(u,m) then raise exception 'invalid_professional' using errcode='23514';end if;
  aid:=private.create_booking(u,m,ids,(p->>'starts_at')::timestamptz,p||jsonb_build_object('first_name',coalesce(nullif(trim(p->>'first_name'),''),w.name),'customer_id',cid),'internal');
  update public.waiting_queue set status='converted',professional_id=m,appointment_id=aid where id=qid;
  result:=jsonb_build_object('id',aid);
 else
  if jsonb_typeof(p->'payments') is distinct from 'array' or jsonb_array_length(p->'payments')>5 or mode is null or mode not in ('full','partial','pending','none') then raise exception 'invalid_payment_details' using errcode='22023';end if;
  if w.appointment_id is not null then
   select * into a from public.appointments where id=w.appointment_id and unit_id=u;
   if a.id is not null then perform private.lock_professional(a.professional_id);select * into a from public.appointments where id=w.appointment_id and unit_id=u for update;end if;
   if a.id is null or a.status not in ('in_service','completed') then raise exception 'invalid_appointment' using errcode='23514';end if;
   m:=a.professional_id;aid:=a.id;
   if cid is not null and a.customer_id is not null and cid<>a.customer_id then raise exception 'invalid_customer' using errcode='23514';end if;
   cid:=coalesce(a.customer_id,cid);
  end if;
  if not private.professional_ok(u,m) or not (private.has_permission(o,u,'attendance.manage') or (m=private.member_id(o) and private.has_permission(o,u,'attendance.own'))) then raise exception 'forbidden' using errcode='42501';end if;
  perform private.lock_professional(m);
  if aid is null then
   if w.status<>'waiting' then raise exception 'invalid_queue' using errcode='23514';end if;
   if cardinality(ids)>10 then raise exception 'invalid_services' using errcode='22023';end if;
   if cardinality(ids)>0 then
    select count(*),sum(price_cents) into n,quoted from private.service_quote(u,m,ids,false);
    if n<>cardinality(ids) then raise exception 'invalid_services' using errcode='23514';end if;
    if exists(select 1 from public.appointments ap where ap.professional_id=m and ap.status='in_service') then raise exception 'ongoing_attendance' using errcode='23514';end if;
    aid:=private.record_direct_service_sale(o,u,m,cid,ids);
    if cid is null then update public.appointments set walkin_name=w.name where id=aid;end if;
   else
    quoted:=coalesce((p->>'price_cents')::bigint,0);
    if quoted<0 or quoted>1000000000 then raise exception 'invalid_amount' using errcode='23514';end if;
    if exists(select 1 from public.appointments ap where ap.professional_id=m and ap.status='in_service') then raise exception 'ongoing_attendance' using errcode='23514';end if;
    stamp:=clock_timestamp();
    insert into public.appointments(organization_id,unit_id,professional_id,customer_id,walkin_name,starts_at,ends_at,price_cents,status,origin,notes,request_id,created_by) values(o,u,m,cid,case when cid is null then w.name end,stamp-interval '1 millisecond',stamp,quoted,'completed','queue','Conclusão da fila sem serviço cadastrado',gen_random_uuid(),auth.uid()) returning id into aid;
    insert into public.attendances(appointment_id,unit_id,operational_status,finished_at) values(aid,u,'completed',stamp);
    insert into public.tenant_commission_rules(appointment_id,percentage,fixed_cents) values(aid,0,0);
   end if;
   update public.waiting_queue set status='converted',professional_id=m,appointment_id=aid where id=qid;
  else
   if a.status='in_service' then
    if a.customer_id is null and cid is not null then update public.appointments set customer_id=cid where id=aid;end if;
    perform private.oper_command('appointment_status',jsonb_build_object('unit_id',u,'id',aid,'status','completed'));
   elsif a.customer_id is distinct from cid then raise exception 'invalid_customer' using errcode='23514';end if;
  end if;
  if nullif(p->>'club_period_id','') is not null then
   perform private.benefits_command('club_use',jsonb_build_object('unit_id',u,'appointment_id',aid,'period_id',p->>'club_period_id'));
  end if;
  select ap.price_cents-ap.covered_cents-coalesce((select sum(r.amount_cents) from public.tenant_receipts r where r.appointment_id=aid and r.reversed_at is null),0) into due from public.appointments ap where ap.id=aid and ap.unit_id=u;
  if due<0 then raise exception 'invalid_amount' using errcode='23514';end if;
  for line in select value from jsonb_array_elements(p->'payments') loop
   amount:=(line->>'amount_cents')::bigint;
   if amount is null or amount<=0 or line->>'method' is null or line->>'method' not in ('pix','dinheiro','credito','debito','transferencia') then raise exception 'invalid_payment_details' using errcode='22023';end if;
   paid:=paid+amount;
  end loop;
  if paid>due or (mode='full' and paid<>due) or (mode='partial' and (paid<=0 or paid>=due)) or (mode in ('none','pending') and paid<>0) or (mode='none' and due<>0) then raise exception 'invalid_amount' using errcode='23514';end if;
  if due-paid>0 and cid is null then raise exception 'customer_required_for_debt' using errcode='23514';end if;
  if paid>0 and not private.has_permission(o,u,'payments.receive') then raise exception 'forbidden' using errcode='42501';end if;
  for line in select value from jsonb_array_elements(p->'payments') loop
   perform private.finance_command('receive',jsonb_build_object('unit_id',u,'appointment_id',aid,'amount_cents',(line->>'amount_cents')::bigint,'method',line->>'method','request_id',gen_random_uuid()));
  end loop;
  if due=0 then update public.attendances set financial_status='paid' where appointment_id=aid;end if;
  result:=jsonb_build_object('id',aid,'received_cents',paid,'pending_cents',due-paid);
 end if;
 insert into public.tenant_queue_requests(request_id,unit_id,actor_id,action,payload,result) values(rid,u,auth.uid(),action,p,result);
 perform private.audit(o,u,action);return result;
end $$;
revoke all on function private.rc6_queue(text,jsonb) from public,anon,authenticated;
grant execute on function private.rc6_queue(text,jsonb) to authenticated;
create or replace function public.barberos_oper(action text,p jsonb) returns jsonb language sql security invoker set search_path='' as $$select case when action in ('queue_schedule','queue_finish') then private.rc6_queue(action,p) else private.oper_command(action,p) end$$;
-- Expose only the linked customer identifier inside the already authorized queue listing.
do $patch$ declare ddl text;old_text text:='select w.*,ap.status appointment_status';new_text text:='select w.*,ap.status appointment_status,ap.customer_id,case when ap.id is not null and ap.covered_cents=0 and not exists(select 1 from public.tenant_receipts rc where rc.appointment_id=ap.id) then true else false end club_eligible';begin
 ddl:=pg_get_functiondef('private.oper_command(text,jsonb)'::regprocedure);if strpos(ddl,old_text)=0 then raise exception 'queue_projection_missing';end if;execute replace(ddl,old_text,new_text);
end $patch$;
do $patch$ declare ddl text;old_text text:='values(u,p->>''name'',m,ids,coalesce';new_text text:='values(u,p->>''name'',m,coalesce(ids,''{}''::uuid[]),coalesce';begin
 ddl:=pg_get_functiondef('private.oper_command(text,jsonb)'::regprocedure);if strpos(ddl,old_text)=0 then raise exception 'queue_empty_services_patch_missing';end if;execute replace(ddl,old_text,new_text);end $patch$;
commit;
