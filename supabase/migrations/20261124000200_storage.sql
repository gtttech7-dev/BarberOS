begin;
-- Bucket private; access intentionally denied to normal clients until media domain stage 04.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('barberos-media','barberos-media',false,5242880,array['image/jpeg','image/png','image/webp']) on conflict(id) do nothing;
commit;
