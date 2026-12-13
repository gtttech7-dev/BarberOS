begin;
-- Drafts and publication separated by immutable records. No acceptance is invented.
create table public.legal_identity(singleton boolean primary key default true check(singleton),legal_name text not null default '',document_number text not null default '',address text not null default '',privacy_contact text not null default '',support_contact text not null default '');
insert into public.legal_identity(singleton) values(true);
create table public.legal_documents(id uuid primary key default gen_random_uuid(),kind text not null check(kind in ('terms','privacy','cookies')),version text not null check(length(version) between 1 and 40),content text not null check(length(content) between 1 and 30000),effective_on date not null,published_at timestamptz,requires_ack boolean not null default true,created_by uuid not null references public.profiles(id),created_at timestamptz not null default now(),unique(kind,version));
create table public.legal_acceptances(user_id uuid not null references public.profiles(id),document_id uuid not null references public.legal_documents(id),organization_id uuid references public.organizations(id),acknowledged_at timestamptz not null default now(),primary key(user_id,document_id));
create table public.privacy_requests(id uuid primary key default gen_random_uuid(),user_id uuid not null references public.profiles(id),organization_id uuid references public.organizations(id),kind text not null check(kind in ('access','correction','deletion','portability','other')),description text not null check(length(description) between 1 and 2000),status text not null default 'received' check(status in ('received','reviewing','resolved','declined')),response text,created_at timestamptz not null default now(),updated_at timestamptz not null default now());
do $$ declare t text;begin foreach t in array array['legal_identity','legal_documents','legal_acceptances','privacy_requests'] loop execute format('alter table public.%I enable row level security',t);execute format('revoke all on public.%I from public,anon,authenticated',t);end loop;end $$;
create function private.legal_current() returns setof public.legal_documents language sql stable security definer set search_path='' as $$select distinct on (kind) * from public.legal_documents where published_at is not null and effective_on<=(now() at time zone 'America/Sao_Paulo')::date order by kind,effective_on desc,published_at desc,id desc$$;
create function private.legal_missing() returns boolean language sql stable security definer set search_path='' as $$select exists(select 1 from private.legal_current() d where d.requires_ack and not exists(select 1 from public.legal_acceptances a where a.document_id=d.id and a.user_id=auth.uid()))$$;
-- The current active published version of each kind is visible. Never expose drafts or identities of users.
create function private.legal_public() returns jsonb language sql stable security definer set search_path='' as $$select jsonb_build_object('identity',(select to_jsonb(i)-'singleton' from public.legal_identity i where singleton),'documents',coalesce((select jsonb_agg(jsonb_build_object('id',d.id,'kind',d.kind,'version',d.version,'content',d.content,'effective_on',d.effective_on,'requires_ack',d.requires_ack) order by d.kind) from private.legal_current() d),'[]'))$$;
-- Deliberately public read-only projection; avoids granting anon USAGE on private schema.
create function public.barberos_legal_public() returns jsonb language sql security definer set search_path='' as $$select private.legal_public()$$;
create function private.legal_command(action text,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid();org uuid;doc public.legal_documents;ident uuid;dids uuid[];isadmin boolean;begin
 if uid is null or not private.live_session() then raise exception 'forbidden' using errcode='42501';end if;
 select m.organization_id into org from public.memberships m where m.user_id=uid limit 1;
 isadmin:=private.is_admin();
 if action='gate' then return jsonb_build_object('required',private.legal_missing());
 elsif action='status' then return private.legal_public()||jsonb_build_object('required',private.legal_missing(),'accepted',coalesce((select jsonb_agg(a.document_id) from public.legal_acceptances a where a.user_id=uid),'[]'));
 elsif action='accept' then
  if p->'terms' is distinct from 'true'::jsonb or p->'privacy' is distinct from 'true'::jsonb or p->'cookies' is distinct from 'true'::jsonb or jsonb_typeof(p->'document_ids') is distinct from 'array' then raise exception 'invalid_acknowledgement' using errcode='22023';end if;
  -- Serialize publication and acceptance. Only the versions actually shown can be accepted.
  perform pg_catalog.pg_advisory_xact_lock(81120301);
  select array_agg(value::uuid order by value::uuid) into dids from jsonb_array_elements_text(p->'document_ids');
  if dids is distinct from (select array_agg(id order by id) from private.legal_current()) then raise exception 'legal_version_changed' using errcode='23514';end if;
  insert into public.legal_acceptances(user_id,document_id,organization_id) select uid,d.id,org from private.legal_current() d on conflict do nothing;
  return jsonb_build_object('required',private.legal_missing());
 elsif action='request_list' then return coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (select id,kind,description,status,response,created_at,updated_at from public.privacy_requests where user_id=uid order by created_at desc limit 100) x),'[]');
 elsif action='request_create' then
  if (select count(*) from public.privacy_requests where user_id=uid and created_at>now()-interval '1 day')>=5 then raise exception 'rate_limit' using errcode='PT429';end if;
  insert into public.privacy_requests(user_id,organization_id,kind,description) values(uid,org,p->>'kind',trim(p->>'description')) returning id into ident;return jsonb_build_object('id',ident);
 end if;
 if not isadmin or not private.active_profile() or private.legal_missing() then raise exception 'forbidden' using errcode='42501';end if;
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
  if doc.kind='terms' and not doc.requires_ack then raise exception 'terms_ack_required' using errcode='23514';end if;
  update public.legal_documents set published_at=now() where id=ident;
 elsif action='request_update' then
  ident:=(p->>'id')::uuid;update public.privacy_requests set status=p->>'status',response=left(p->>'response',2000),updated_at=now() where id=ident;if not found then raise exception 'not_found' using errcode='PT404';end if;
 else raise exception 'invalid_action' using errcode='22023';end if;
 perform private.audit(null,null,'legal.'||action);return jsonb_build_object('id',ident);
end $$;
create function public.barberos_legal(action text,p jsonb) returns jsonb language sql security invoker set search_path='' as $$select private.legal_command(action,p)$$;
revoke all on function private.legal_current(),private.legal_missing(),private.legal_public(),private.legal_command(text,jsonb),public.barberos_legal_public(),public.barberos_legal(text,jsonb) from public,anon,authenticated;
grant execute on function private.legal_public(),public.barberos_legal_public() to anon,authenticated;
grant execute on function private.legal_command(text,jsonb),public.barberos_legal(text,jsonb) to authenticated;
-- Enforce at database-level for private operational/admin commands using this guard.
create or replace function private.ready_actor() returns boolean language sql stable security definer set search_path='' as $$select private.active_profile() and exists(select 1 from public.profiles where id=auth.uid() and not must_change_password) and not private.legal_missing()$$;
commit;
