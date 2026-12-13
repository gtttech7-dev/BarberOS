begin;
create extension if not exists pgcrypto with schema extensions;
create table public.booking_tokens(id uuid primary key default gen_random_uuid(),appointment_id uuid not null unique references public.appointments(id),token_hash text not null unique check(token_hash ~ '^[0-9a-f]{64}$'),expires_at timestamptz not null,revoked_at timestamptz,created_at timestamptz not null default now());
create table public.public_page_revisions(id uuid primary key default gen_random_uuid(),unit_id uuid not null references public.barbershops(id),snapshot jsonb not null,actor_id uuid not null references public.profiles(id),created_at timestamptz not null default now());
create table public.rate_limit_buckets(bucket text not null,window_at timestamptz not null,hits integer not null,primary key(bucket,window_at));
create index rate_limit_expiry on public.rate_limit_buckets(window_at);
do $$ declare t text; begin foreach t in array array['booking_tokens','public_page_revisions','rate_limit_buckets'] loop execute format('alter table public.%I enable row level security',t);execute format('revoke all on public.%I from public,anon,authenticated',t);end loop;end $$;
create function private.rate_check(k text,max_hits int) returns void language plpgsql set search_path='' as $$ declare n int; w timestamptz:=date_trunc('minute',now());begin
 insert into public.rate_limit_buckets(bucket,window_at,hits) values(k,w,1) on conflict(bucket,window_at) do update set hits=public.rate_limit_buckets.hits+1 returning hits into n;
 if n>max_hits then raise exception 'rate_limited' using errcode='PT429';end if;
 -- Bounded opportunistic cleanup; monitoring/retention job recommended at scale.
 delete from public.rate_limit_buckets where (bucket,window_at) in (select bucket,window_at from public.rate_limit_buckets where window_at<now()-interval '1 day' limit 100);
end $$;
create function private.public_rate(k text,write_action boolean) returns void language plpgsql security definer set search_path='' as $$ begin
 if k is null or k !~ '^[0-9a-f]{64}$' or write_action is null then raise exception 'bad_rate_key' using errcode='22023';end if;
 perform private.rate_check('ip:'||k||':'||case when write_action then 'write' else 'read' end,case when write_action then 12 else 120 end);end $$;
create function public.barberos_public_rate(k text,write_action boolean) returns void language sql security invoker set search_path='' as $$ select private.public_rate(k,write_action) $$;
revoke all on function private.public_rate(text,boolean),public.barberos_public_rate(text,boolean) from public,anon,authenticated;
grant execute on function private.public_rate(text,boolean),public.barberos_public_rate(text,boolean) to service_role;
create function private.clean_page(p jsonb) returns jsonb language plpgsql immutable set search_path='' as $$ declare k text; val text; out jsonb:='{}';begin
 if jsonb_typeof(p)<>'object' or octet_length(p::text)>6000 then raise exception 'invalid_page' using errcode='22023';end if;
 foreach k in array array['name','description','address','whatsapp','instagram','location_url','logo_url','photo_url'] loop
  val:=coalesce(p->>k,'');if length(val)>500 then raise exception 'field_too_long' using errcode='22023';end if;
  if k in ('logo_url','photo_url','location_url') and val<>'' and val !~ '^https://[^[:space:]]+$' then raise exception 'invalid_https_url' using errcode='22023';end if;
  if k='whatsapp' and val<>'' and val !~ '^[0-9]{8,15}$' then raise exception 'invalid_phone' using errcode='22023';end if;
  if k='instagram' and val<>'' and val !~ '^[A-Za-z0-9_.]{1,30}$' then raise exception 'invalid_instagram' using errcode='22023';end if;
  out:=out||jsonb_build_object(k,val);
 end loop;
 return out||jsonb_build_object('show_reviews',coalesce((p->>'show_reviews')::boolean,true),'show_address',coalesce((p->>'show_address')::boolean,true),'show_whatsapp',coalesce((p->>'show_whatsapp')::boolean,true));end $$;
create function private.public_catalog(u uuid,preview boolean default false) returns jsonb language plpgsql stable set search_path='' as $$ declare b public.barbershops;pp public.public_pages;pg jsonb;begin
 select * into b from public.barbershops where id=u; if not found then raise exception 'not_found' using errcode='PT404';end if;
 select * into pp from public.public_pages where unit_id=u;
 pg:=case when preview then coalesce(pp.draft,'{}') else pp.published end;
 if not preview and (pg is null or b.status<>'active' or not exists(select 1 from public.organizations where id=b.organization_id and status='active')) then raise exception 'not_found' using errcode='PT404';end if;
 return jsonb_build_object('unit',jsonb_build_object('name',coalesce(nullif(pg->>'name',''),b.name),'slug',b.slug,'timezone',b.timezone,'address',case when coalesce((pg->>'show_address')::boolean,true) then coalesce(nullif(pg->>'address',''),b.address) else '' end,'whatsapp',case when coalesce((pg->>'show_whatsapp')::boolean,true) then coalesce(nullif(pg->>'whatsapp',''),b.whatsapp) else '' end,'horizon_days',b.horizon_days,'today',(now() at time zone b.timezone)::date),'page',pg,'services',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'name',s.name,'description',s.description,'category',s.category,'price_cents',s.price_cents,'duration_minutes',s.duration_minutes,'icon',s.icon) order by s.name) from public.services s where s.unit_id=u and active and public_visible and exists(select 1 from public.professional_services ps where ps.service_id=s.id and private.professional_ok(u,ps.professional_id))),'[]'),'professionals',coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'name',p.display_name) order by p.display_name) from public.memberships x join public.profiles p on p.id=x.user_id where private.professional_ok(u,x.id) and exists(select 1 from public.professional_services ps join public.services s on s.id=ps.service_id where ps.professional_id=x.id and ps.unit_id=u and s.active and s.public_visible)),'[]'),'assignments',coalesce((select jsonb_agg(jsonb_build_object('service_id',ps.service_id,'professional_id',ps.professional_id,'duration_minutes',coalesce(ps.duration_minutes,s.duration_minutes))) from public.professional_services ps join public.services s on s.id=ps.service_id where ps.unit_id=u and s.active and s.public_visible and private.professional_ok(u,ps.professional_id)),'[]'),'hours',coalesce((select jsonb_agg(jsonb_build_object('weekday',h.weekday,'starts',h.starts,'ends',h.ends) order by h.weekday,h.starts) from (select distinct weekday,starts,ends from public.working_hours wh where unit_id=u and private.professional_ok(u,professional_id)) h),'[]'),'reviews',null);
end $$;
create function private.page_command(action text,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$ declare u uuid:=(p->>'unit_id')::uuid;b public.barbershops;pg jsonb;begin
 if not private.is_admin() or not private.ready_actor() then raise exception 'forbidden' using errcode='42501';end if;
 select * into b from public.barbershops where id=u for update;if not found then raise exception 'not_found' using errcode='PT404';end if;
 if action='preview' then return private.public_catalog(u,true);end if;
 if action='unpublish' then update public.public_pages set published=null,published_at=null where unit_id=u;perform private.audit(b.organization_id,u,'page.unpublish');return '{}'::jsonb;end if;
 if action not in ('save','publish') then raise exception 'unknown_action' using errcode='22023';end if;
 pg:=private.clean_page(p->'draft');
 if nullif(p->>'slug','') is not null then update public.barbershops set slug=p->>'slug' where id=u;end if;
 insert into public.public_pages(unit_id,draft) values(u,pg) on conflict(unit_id) do update set draft=excluded.draft;
 if action='publish' then update public.public_pages set published=pg,published_at=now() where unit_id=u;insert into public.public_page_revisions(unit_id,snapshot,actor_id) values(u,pg,auth.uid());end if;
 perform private.audit(b.organization_id,u,'page.'||action);return '{}'::jsonb;end $$;
create function public.barberos_page(action text,p jsonb) returns jsonb language sql security invoker set search_path='' as $$ select private.page_command(action,p) $$;
create function private.booking_summary(aid uuid) returns jsonb language sql stable set search_path='' as $$ select jsonb_build_object('id',a.id,'status',a.status,'starts_at',a.starts_at,'ends_at',a.ends_at,'price_cents',a.price_cents,'professional_id',a.professional_id,'professional_name',pr.display_name,'unit',jsonb_build_object('name',coalesce(nullif(pp.published->>'name',''),b.name),'slug',b.slug,'timezone',b.timezone,'whatsapp',case when coalesce((pp.published->>'show_whatsapp')::boolean,true) then coalesce(nullif(pp.published->>'whatsapp',''),b.whatsapp) else '' end,'today',(now() at time zone b.timezone)::date,'horizon_days',b.horizon_days,'cancel_notice',b.cancel_notice),'services',coalesce((select jsonb_agg(jsonb_build_object('id',s.service_id,'name',s.name,'duration_minutes',s.duration_minutes,'price_cents',s.price_cents)) from public.appointment_services s where s.appointment_id=a.id),'[]'),'can_change',a.status='scheduled' and a.starts_at>=now()+make_interval(mins=>b.cancel_notice)) from public.appointments a join public.barbershops b on b.id=a.unit_id join public.memberships m on m.id=a.professional_id join public.profiles pr on pr.id=m.user_id left join public.public_pages pp on pp.unit_id=b.id where a.id=aid $$;
-- This RPC is executable exclusively by server credential; public HTTP routes validate inputs and never return PII or raw tokens from the DB.
create function private.public_command(action text,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid;m uuid:=nullif(p->>'professional_id','')::uuid;ids uuid[];aid uuid;cid uuid;a public.appointments;b public.barbershops;tk public.booking_tokens;st timestamptz;h text:=p->>'token_hash';rid uuid;res jsonb;begin
 if coalesce(p->>'rate_key','') !~ '^[0-9a-f]{64}$' then raise exception 'bad_rate_key' using errcode='22023';end if;

 if action in ('manage','manage_slots','cancel','reschedule') then
  if h is null or h !~ '^[0-9a-f]{64}$' then raise exception 'not_found' using errcode='PT404';end if;
  select * into tk from public.booking_tokens where token_hash=h and revoked_at is null and expires_at>now();if not found then raise exception 'not_found' using errcode='PT404';end if;
  select * into a from public.appointments where id=tk.appointment_id;select * into b from public.barbershops where id=a.unit_id;
  if not exists(select 1 from public.organizations where id=b.organization_id and status='active') or b.status<>'active' then raise exception 'not_found' using errcode='PT404';end if;
  if action='manage' then return private.booking_summary(a.id);end if;
  if action='manage_slots' then select array_agg(service_id) into ids from public.appointment_services where appointment_id=a.id;return private.slots(a.unit_id,a.professional_id,ids,(p->>'day')::date,true,a.id);end if;
  perform private.lock_professional(a.professional_id);select * into a from public.appointments where id=a.id for update;
  if a.status<>'scheduled' or a.starts_at<now()+make_interval(mins=>b.cancel_notice) then raise exception 'change_not_allowed' using errcode='23514';end if;
  if action='cancel' then update public.appointments set status='cancelled' where id=a.id;perform private.audit(a.organization_id,a.unit_id,'public.cancel');
  else perform private.reschedule(a.id,(p->>'starts_at')::timestamptz,true);update public.booking_tokens set expires_at=greatest(expires_at,(p->>'starts_at')::timestamptz+interval '7 days') where id=tk.id;end if;
  return private.booking_summary(a.id);
 end if;
 select b1.* into b from public.barbershops b1 join public.public_pages pp on pp.unit_id=b1.id and pp.published is not null join public.organizations o on o.id=b1.organization_id and o.status='active' where b1.slug=p->>'slug' and b1.status='active';if not found then raise exception 'not_found' using errcode='PT404';end if;u:=b.id;
 if action='catalog' then return private.public_catalog(u,false);end if;
 if p ? 'service_ids' then select array_agg(value::uuid) into ids from jsonb_array_elements_text(p->'service_ids');end if;
 if action='slots' then return private.slots(u,m,ids,(p->>'day')::date,true);end if;
 if action<>'book' then raise exception 'unknown_action' using errcode='22023';end if;
 if h is null or h !~ '^[0-9a-f]{64}$' or coalesce(p->>'phone','') !~ '^[0-9]{8,15}$' or length(coalesce(p->>'notes',''))>500 then raise exception 'invalid_contact' using errcode='22023';end if;
 rid:=(p->>'request_id')::uuid;
 -- serialize retry key; only return an existing booking if same token hash proves possession.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(rid::text,44));
 select a1.id into aid from public.appointments a1 join public.booking_tokens t on t.appointment_id=a1.id and t.token_hash=h where a1.request_id=rid and a1.unit_id=u;
 if aid is not null then return private.booking_summary(aid);end if;
 perform private.rate_check('phone:'||encode(extensions.digest(u::text||(p->>'phone'),'sha256'),'hex'),3);
 insert into public.booking_contacts(unit_id,first_name,last_name,phone) values(u,p->>'first_name',p->>'last_name',p->>'phone') returning id into cid;
 st:=(p->>'starts_at')::timestamptz;
 aid:=private.create_booking(u,m,ids,st,jsonb_build_object('request_id',rid,'notes',coalesce(p->>'notes','')),'public',cid);
 insert into public.booking_tokens(appointment_id,token_hash,expires_at) values(aid,h,st+interval '7 days');
 return private.booking_summary(aid);end $$;
create function public.barberos_public(action text,p jsonb) returns jsonb language sql security invoker set search_path='' as $$ select private.public_command(action,p) $$;
revoke all on function private.rate_check(text,int),private.clean_page(jsonb),private.public_catalog(uuid,boolean),private.page_command(text,jsonb),public.barberos_page(text,jsonb),private.booking_summary(uuid),private.public_command(text,jsonb),public.barberos_public(text,jsonb) from public,anon,authenticated;
grant execute on function private.page_command(text,jsonb),public.barberos_page(text,jsonb) to authenticated;
grant usage on schema private to service_role;
grant execute on function private.public_command(text,jsonb),public.barberos_public(text,jsonb) to service_role;
commit;
