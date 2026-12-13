begin;
create table public.barberos_onboarding_requests (
 actor_id uuid not null references public.profiles(id), request_id uuid not null,
 organization_id uuid not null references public.organizations(id), unit_id uuid not null references public.barbershops(id),
 created_at timestamptz not null default now(), primary key(actor_id,request_id)
);
alter table public.barberos_onboarding_requests enable row level security;
revoke all on public.barberos_onboarding_requests from public,anon,authenticated;
create function private.onboarding_command(action text,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare o uuid:=nullif(p->>'organization_id','')::uuid; u uuid; uid uuid; rid uuid:=(p->>'request_id')::uuid; old public.barberos_onboarding_requests; pl public.plans; start_date date; due_date date; trial_date date; slug_text text:=p->>'slug'; addr text:=lower(trim(p->>'email')); begin
 if not private.ready_actor() or not private.is_admin() then raise exception 'forbidden' using errcode='42501';end if;
 if rid is null then raise exception 'invalid_request' using errcode='22023';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(auth.uid()::text||rid::text,0));
 select * into old from public.barberos_onboarding_requests where actor_id=auth.uid() and request_id=rid;
 if found then return jsonb_build_object('completed',true,'organization_id',old.organization_id,'unit_id',old.unit_id);end if;
 if action not in ('preflight','commit') then raise exception 'invalid_action' using errcode='22023';end if;
 if coalesce(length(trim(p->>'unit_name')),0) not between 1 and 120 or coalesce(length(slug_text),0) not between 1 and 80 or slug_text !~ '^[a-z0-9]+(-[a-z0-9]+)*$' then raise exception 'invalid_slug_or_name' using errcode='22023';end if;
 if exists(select 1 from public.barbershops where slug=slug_text) then raise exception 'slug_taken' using errcode='23505';end if;
 if coalesce(p->>'whatsapp','')<>'' and p->>'whatsapp' !~ '^[0-9]{10,11}$' then raise exception 'invalid_phone' using errcode='22023';end if;
 select * into pl from public.plans where id=(p->>'plan_id')::uuid and active;
 if not found then raise exception 'invalid_plan' using errcode='22023';end if;
 start_date:=(p->>'starts_on')::date;due_date:=(p->>'due_on')::date;trial_date:=nullif(p->>'trial_until','')::date;
 if start_date is null or due_date is null or due_date<start_date or (trial_date is not null and (trial_date<start_date or trial_date>due_date)) then raise exception 'invalid_dates' using errcode='22023';end if;
 if o is not null then
  perform 1 from public.organizations where id=o and status='active' for update;if not found then raise exception 'invalid_organization' using errcode='22023';end if;
  if exists(select 1 from public.barbershops where organization_id=o) then raise exception 'already_has_unit' using errcode='23514';end if;
  if exists(select 1 from public.saas_subscriptions where organization_id=o) then raise exception 'already_has_subscription' using errcode='23514';end if;
  if not exists(select 1 from public.memberships where organization_id=o and role='owner' and status='active') then raise exception 'invalid_organization' using errcode='22023';end if;
 else
  if coalesce(length(trim(p->>'name')),0) not between 1 and 120 or coalesce(length(trim(p->>'organization_name')),0) not between 1 and 120 or coalesce(addr,'')='' then raise exception 'invalid_owner' using errcode='22023';end if;
  select id into uid from auth.users where lower(email)=addr and raw_app_meta_data->>'barberos_provision_actor'=auth.uid()::text and raw_app_meta_data->>'barberos_provision_nonce'=rid::text and raw_app_meta_data->>'barberos_provision_kind'='onboard' and email_confirmed_at is not null;
  if uid is null and exists(select 1 from auth.users where lower(email)=addr) then raise exception 'email_exists' using errcode='23505';end if;
  if uid is not null and exists(select 1 from public.profiles where id=uid) then raise exception 'invalid_provision' using errcode='42501';end if;
 end if;
 if action='preflight' then return jsonb_build_object('user_id',uid,'completed',false);end if;
 if o is null then
  if uid is null or uid::text is distinct from p->>'user_id' then raise exception 'invalid_provision' using errcode='42501';end if;
  insert into public.organizations(name) values(trim(p->>'organization_name')) returning id into o;
  insert into public.profiles(id,display_name,phone,must_change_password) values(uid,trim(p->>'name'),nullif(p->>'phone',''),false);
  insert into public.memberships(organization_id,user_id,role) values(o,uid,'owner');
 end if;
 -- Contract must exist before inserting unit; the original limit trigger is preserved.
 insert into public.saas_subscriptions(organization_id,plan_id,months,price_cents,unit_limit,staff_limit,starts_on,trial_until,due_on) values(o,pl.id,pl.months,pl.price_cents,pl.unit_limit,pl.staff_limit,start_date,trial_date,due_date);
 insert into public.barbershops(organization_id,name,slug,timezone,address,whatsapp) values(o,trim(p->>'unit_name'),slug_text,'America/Sao_Paulo',coalesce(p->>'address',''),coalesce(p->>'whatsapp','')) returning id into u;
 insert into public.public_pages(unit_id,draft) values(u,jsonb_build_object('name',trim(p->>'unit_name')));
 insert into public.barberos_onboarding_requests(actor_id,request_id,organization_id,unit_id) values(auth.uid(),rid,o,u);
 perform private.audit(o,u,'barbershop.onboard');return jsonb_build_object('completed',true,'organization_id',o,'unit_id',u);
end $$;
create function public.barberos_onboarding(action text,p jsonb) returns jsonb language sql security invoker set search_path='' as $$ select private.onboarding_command(action,p) $$;
revoke all on function private.onboarding_command(text,jsonb),public.barberos_onboarding(text,jsonb) from public,anon,authenticated;
grant execute on function private.onboarding_command(text,jsonb),public.barberos_onboarding(text,jsonb) to authenticated;
commit;
