-- Rev02: apply after 001/002, also safe as an upgrade for a deployed Stage 01.
begin;
alter table public.profiles add column sessions_valid_after timestamptz not null default '-infinity';
-- Credential changes (including verified email updates and administrative password resets)
-- invalidate existing application sessions, even if their JWT has not expired.
create function private.invalidate_credential_sessions() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if old.email is distinct from new.email or old.encrypted_password is distinct from new.encrypted_password then
  update public.profiles set sessions_valid_after=clock_timestamp() where id=new.id;
 end if;
 return new;
end $$;
revoke all on function private.invalidate_credential_sessions() from public,anon,authenticated;
create trigger barberos_credential_changed after update of email, encrypted_password on auth.users
for each row execute function private.invalidate_credential_sessions();
create or replace function private.live_session() returns boolean language sql stable security definer set search_path='' as $$
 select exists(
  select 1 from auth.sessions s join auth.users u on u.id=s.user_id
  join public.profiles p on p.id=s.user_id
  where s.id::text=auth.jwt()->>'session_id' and s.user_id=auth.uid()
  and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<=now())
  and (s.not_after is null or s.not_after>now())
  and s.created_at>=p.sessions_valid_after
 )
$$;
revoke all on function private.live_session() from public,anon,authenticated;
grant execute on function private.live_session() to authenticated;
-- Defense in depth: even another permissive storage policy cannot expose this bucket.
-- Stage 04 must explicitly replace this policy when implementing approved media access.
do $$ begin
 if not exists(select 1 from storage.buckets where id='barberos-media' and not public and file_size_limit=5242880 and allowed_mime_types @> array['image/jpeg','image/png','image/webp'] and cardinality(allowed_mime_types)=3) then
  raise exception 'barberos-media bucket configuration mismatch; investigate, do not overwrite existing bucket';
 end if;
end $$;
create policy barberos_media_stage01_deny on storage.objects as restrictive for all to anon,authenticated
using(bucket_id<>'barberos-media') with check(bucket_id<>'barberos-media');
commit;
