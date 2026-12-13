begin;
-- Extend the existing allowlist, keeping validation and draft/publish behavior.
do $$ begin if (select md5(replace(prosrc,chr(13),'')) from pg_proc where oid='private.clean_page(jsonb)'::regprocedure)<>'c1052a4fdba24e2fb0627c3958f851e6' then raise exception 'unexpected_clean_page_version';end if;end $$;
create or replace function private.clean_page(p jsonb) returns jsonb language plpgsql immutable set search_path='' as $$
declare k text; val text; ln text; parts text[]; out jsonb:='{}'; n integer; begin
 if jsonb_typeof(p)<>'object' or octet_length(p::text)>32000 then raise exception 'invalid_page' using errcode='22023';end if;
 foreach k in array array['name','description','address','whatsapp','instagram','location_url','logo_url','photo_url','gallery','opening_hours','amenities','team','manual_reviews'] loop
  val:=coalesce(p->>k,'');
  if length(val)>(case when k in ('gallery','team','manual_reviews') then 6000 when k in ('opening_hours','amenities') then 1000 else 500 end) then raise exception 'field_too_long' using errcode='22023';end if;
  if k in ('logo_url','photo_url','location_url') and val<>'' and val !~ '^https://[^[:space:]]+$' then raise exception 'invalid_https_url' using errcode='22023';end if;
  if k='whatsapp' and val<>'' and val !~ '^[0-9]{8,15}$' then raise exception 'invalid_phone' using errcode='22023';end if;
  if k='instagram' and val<>'' and val !~ '^[A-Za-z0-9_.]{1,30}$' then raise exception 'invalid_instagram' using errcode='22023';end if;
  if k in ('gallery','team','manual_reviews','opening_hours','amenities') then
   n:=0;
   for ln in select trim(x) from regexp_split_to_table(val,E'\\r?\\n') x where trim(x)<>'' loop
    n:=n+1;if n>(case when k='gallery' then 12 else 20 end) then raise exception 'field_too_long' using errcode='22023';end if;
    if k='gallery' and ln !~ '^https://[^[:space:]]+$' then raise exception 'invalid_https_url' using errcode='22023';end if;
    if k in ('team','manual_reviews') then
     parts:=string_to_array(ln,'|');
     if trim(coalesce(parts[1],''))='' or cardinality(parts)>4 then raise exception 'invalid_page' using errcode='22023';end if;
     if k='team' and trim(coalesce(parts[4],''))<>'' and trim(parts[4]) !~ '^https://[^[:space:]]+$' then raise exception 'invalid_https_url' using errcode='22023';end if;
     if k='manual_reviews' and (trim(coalesce(parts[2],'')) !~ '^[1-5]$' or trim(coalesce(parts[3],''))='') then raise exception 'invalid_page' using errcode='22023';end if;
    end if;
   end loop;
  end if;
  out:=out||jsonb_build_object(k,val);
 end loop;
 return out||jsonb_build_object('show_team',coalesce((p->>'show_team')::boolean,false),'show_reviews',coalesce((p->>'show_reviews')::boolean,true),'show_address',coalesce((p->>'show_address')::boolean,true),'show_whatsapp',coalesce((p->>'show_whatsapp')::boolean,true));end $$;
commit;
