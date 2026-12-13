-- RC15 security/cache, based on original candidate; preserve 13/12 legal bootstrap correction.
begin;
set local lock_timeout='2s';
set local statement_timeout='30s';
alter table public.legal_acceptances add column manifestation text not null default 'policy_acknowledgement' check(manifestation in ('contract_acceptance','policy_acknowledgement'));
update public.legal_acceptances a set manifestation=case when d.kind='terms' then 'contract_acceptance' else 'policy_acknowledgement' end from public.legal_documents d where d.id=a.document_id;
create or replace function private.legal_missing() returns boolean language sql stable security definer set search_path='' as $$
 select (select count(distinct kind) from private.legal_current())<3 or exists(select 1 from private.legal_current() d where d.requires_ack and not exists(select 1 from public.legal_acceptances a where a.document_id=d.id and a.user_id=auth.uid()))
$$;
create function private.rc15_legal_status() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not private.active_profile() then raise exception 'forbidden' using errcode='42501';end if;
 return jsonb_build_object('configured',(select count(distinct kind)=3 from private.legal_current()),'required',private.legal_missing(),'revision',coalesce((select md5(string_agg(id::text||':'||requires_ack::text,',' order by kind)) from private.legal_current()),'unconfigured'));
end $$;
revoke all on function private.rc15_legal_status() from public,anon,authenticated;
grant execute on function private.rc15_legal_status() to authenticated;
create function public.barberos_rc15_context() returns jsonb language sql stable security invoker set search_path='' as $$
 select public.barberos_rc14_context()||jsonb_build_object('legal',private.rc15_legal_status())
$$;
revoke all on function public.barberos_rc15_context() from public,anon,authenticated;
grant execute on function public.barberos_rc15_context() to authenticated;
create or replace function private.legal_command(action text,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid();org uuid;doc public.legal_documents;ident uuid;dids uuid[];isadmin boolean;begin
 if uid is null or not private.active_profile() then raise exception 'forbidden' using errcode='42501';end if;
 select m.organization_id into org from public.memberships m where m.user_id=uid limit 1;
 isadmin:=private.is_admin();
 if action='gate' then return private.rc15_legal_status();
 elsif action='status' then return private.legal_public()||private.rc15_legal_status()||jsonb_build_object('accepted',coalesce((select jsonb_agg(a.document_id) from public.legal_acceptances a where a.user_id=uid),'[]'));
 elsif action='accept' then
  if not (private.rc15_legal_status()->>'configured')::boolean then raise exception 'legal_configuration_missing' using errcode='23514';end if;
  if p->'terms' is distinct from 'true'::jsonb or p->'privacy' is distinct from 'true'::jsonb or p->'cookies' is distinct from 'true'::jsonb or jsonb_typeof(p->'document_ids') is distinct from 'array' then raise exception 'invalid_acknowledgement' using errcode='22023';end if;
  perform pg_catalog.pg_advisory_xact_lock(81120301);
  select array_agg(value::uuid order by value::uuid) into dids from jsonb_array_elements_text(p->'document_ids');
  if dids is distinct from (select array_agg(id order by id) from private.legal_current()) then raise exception 'legal_version_changed' using errcode='23514';end if;
  insert into public.legal_acceptances(user_id,document_id,organization_id,manifestation) select uid,d.id,org,case when d.kind='terms' then 'contract_acceptance' else 'policy_acknowledgement' end from private.legal_current() d on conflict do nothing;
  return private.rc15_legal_status();
 elsif action='request_list' then return coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (select id,kind,description,status,response,created_at,updated_at from public.privacy_requests where user_id=uid order by created_at desc limit 100) x),'[]');
 elsif action='request_create' then
  if (select count(*) from public.privacy_requests where user_id=uid and created_at>now()-interval '1 day')>=5 then raise exception 'rate_limit' using errcode='PT429';end if;
  insert into public.privacy_requests(user_id,organization_id,kind,description) values(uid,org,p->>'kind',trim(p->>'description')) returning id into ident;return jsonb_build_object('id',ident);
 end if;
 -- Preserve the 13/12 restricted legal administration recovery path.
 if not isadmin or not private.active_profile() or exists(select 1 from public.profiles where id=uid and must_change_password) or (private.legal_missing() and action not in ('admin_list','identity_save','document_save','publish')) then raise exception 'forbidden' using errcode='42501';end if;
 if action='admin_list' then return jsonb_build_object('identity',(select to_jsonb(i)-'singleton' from public.legal_identity i where singleton),'documents',coalesce((select jsonb_agg(to_jsonb(d) order by d.created_at desc) from public.legal_documents d),'[]'),'requests',coalesce((select jsonb_agg(to_jsonb(x)) from (select id,kind,description,status,response,created_at,updated_at,user_id,organization_id from public.privacy_requests order by created_at desc limit 100) x),'[]'),'acceptance_counts',coalesce((select jsonb_agg(jsonb_build_object('id',d.id,'count',(select count(*) from public.legal_acceptances a where a.document_id=d.id))) from public.legal_documents d),'[]'));
 elsif action='identity_save' then
  update public.legal_identity set legal_name=left(trim(coalesce(p->>'legal_name','')),200),document_number=left(trim(coalesce(p->>'document_number','')),60),address=left(trim(coalesce(p->>'address','')),400),privacy_contact=left(trim(coalesce(p->>'privacy_contact','')),200),support_contact=left(trim(coalesce(p->>'support_contact','')),200) where singleton;
 elsif action='document_save' then
  ident:=nullif(p->>'id','')::uuid;
  if ident is null then insert into public.legal_documents(kind,version,content,effective_on,requires_ack,created_by) values(p->>'kind',p->>'version',p->>'content',(p->>'effective_on')::date,coalesce((p->>'requires_ack')::boolean,true),uid) returning id into ident;
  else update public.legal_documents set content=p->>'content',effective_on=(p->>'effective_on')::date,requires_ack=coalesce((p->>'requires_ack')::boolean,true) where id=ident and published_at is null;if not found then raise exception 'immutable_document' using errcode='23514';end if;end if;
 elsif action='publish' then
  perform pg_catalog.pg_advisory_xact_lock(81120301);
  if not exists(select 1 from public.legal_identity where singleton and length(trim(legal_name))>0 and length(trim(privacy_contact))>0) then raise exception 'legal_identity_missing' using errcode='23514';end if;
  ident:=(p->>'id')::uuid;select * into doc from public.legal_documents where id=ident and published_at is null for update;
  if not found or p->'reviewed' is distinct from 'true'::jsonb then raise exception 'legal_review_required' using errcode='23514';end if;
  if not doc.requires_ack then raise exception 'legal_ack_required' using errcode='23514';end if;
  update public.legal_documents set published_at=now() where id=ident;
 elsif action='request_update' then
  ident:=(p->>'id')::uuid;update public.privacy_requests set status=p->>'status',response=left(p->>'response',2000),updated_at=now() where id=ident;if not found then raise exception 'not_found' using errcode='PT404';end if;
 else raise exception 'invalid_action' using errcode='22023';end if;
 perform private.audit(null,null,'legal.'||action);return jsonb_build_object('id',ident);
end $$;
grant execute on function private.ready_actor() to authenticated;
do $$ declare item record; begin
 for item in select c.relname from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' and c.relrowsecurity and c.relname not in ('profiles','platform_admins','organizations','barbershops','memberships','unit_memberships','permissions','role_permissions','permission_overrides','legal_documents','legal_acceptances','legal_identity','privacy_requests') loop
 execute format('create policy rc15_legal_guard on public.%I as restrictive for all to authenticated using (private.ready_actor()) with check (private.ready_actor())',item.relname);
 end loop;
end $$;
create table private.rc15_login_attempts(identifier text primary key check(identifier~'^[a-f0-9]{64}$'),failures integer not null default 0 check(failures between 0 and 10),blocked_until timestamptz,lease_id uuid,lease_until timestamptz,expires_at timestamptz not null);
alter table private.rc15_login_attempts enable row level security;
revoke all on private.rc15_login_attempts from public,anon,authenticated;
create index rc15_login_attempts_expiry on private.rc15_login_attempts(expires_at);
create function public.barberos_rc15_login_limit(action text,identifier text,attempt uuid default null,outcome text default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare row private.rc15_login_attempts; moment timestamptz:=clock_timestamp();delay_seconds integer:=0;lease uuid;
begin
 if coalesce(auth.jwt()->>'role','')<>'service_role' then raise exception 'forbidden' using errcode='42501';end if;
 if identifier is null or identifier !~ '^[a-f0-9]{64}$' or action not in ('reserve','finish') then raise exception 'invalid_field' using errcode='22023';end if;
 if action='reserve' then
  delete from private.rc15_login_attempts where ctid in (select x.ctid from private.rc15_login_attempts x where x.expires_at<moment order by x.expires_at limit 100);
  insert into private.rc15_login_attempts(identifier,expires_at) values(identifier,moment+interval '24 hours') on conflict do nothing;
  select x.* into row from private.rc15_login_attempts x where x.identifier=barberos_rc15_login_limit.identifier for update;
  if row.blocked_until>moment then return jsonb_build_object('attempt_id',null,'retry_after',ceil(extract(epoch from row.blocked_until-moment))::integer);end if;
  if row.lease_until>moment then return jsonb_build_object('attempt_id',null,'retry_after',greatest(1,ceil(extract(epoch from row.lease_until-moment))::integer));end if;
  lease:=gen_random_uuid();
  update private.rc15_login_attempts x set failures=case when row.failures>=10 or row.expires_at<=moment then 0 else row.failures end,blocked_until=null,lease_id=lease,lease_until=moment+interval '20 seconds',expires_at=moment+interval '24 hours' where x.identifier=barberos_rc15_login_limit.identifier;
  return jsonb_build_object('attempt_id',lease,'retry_after',0);
 end if;
 if outcome is null or outcome not in ('success','failure','cancelled') then raise exception 'invalid_field' using errcode='22023';end if;
 select x.* into row from private.rc15_login_attempts x where x.identifier=barberos_rc15_login_limit.identifier for update;
 if row.lease_id is distinct from attempt or attempt is null then return jsonb_build_object('retry_after',0);end if;
 if outcome='success' then delete from private.rc15_login_attempts x where x.identifier=barberos_rc15_login_limit.identifier;return jsonb_build_object('retry_after',0);end if;
 if outcome='failure' then
  row.failures:=least(10,row.failures+1);
  delay_seconds:=case row.failures when 4 then 15 when 5 then 30 when 6 then 60 when 7 then 120 when 8 then 300 when 9 then 900 when 10 then 3600 else 0 end;
 end if;
 update private.rc15_login_attempts x set failures=row.failures,blocked_until=case when delay_seconds>0 then moment+make_interval(secs=>delay_seconds) else null end,lease_id=null,lease_until=null,expires_at=moment+interval '24 hours' where x.identifier=barberos_rc15_login_limit.identifier;
 return jsonb_build_object('retry_after',delay_seconds);
end $$;
revoke all on function public.barberos_rc15_login_limit(text,text,uuid,text) from public,anon,authenticated;
grant execute on function public.barberos_rc15_login_limit(text,text,uuid,text) to service_role;
notify pgrst,'reload schema';
commit;
