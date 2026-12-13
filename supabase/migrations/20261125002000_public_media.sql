begin;
-- Public branding assets only. The existing private media bucket remains untouched.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('barberos-public-media','barberos-public-media',true,1048576,array['image/jpeg','image/png','image/webp']) on conflict(id) do nothing;
-- Public URL reads use the Storage service; no public list, insert, update or delete policy.
commit;
