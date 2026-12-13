begin;
-- Preserve publication, tenant and reservation rules; only adjust the read projection.
do $migration$
declare ddl text; old_filter constant text:=' and exists(select 1 from public.professional_services ps where ps.service_id=s.id and private.professional_ok(u,ps.professional_id))'; old_hours constant text:='select distinct weekday,starts,ends from public.working_hours wh where unit_id=u and private.professional_ok(u,professional_id)'; new_hours constant text:='select d as weekday,b.opening_time as starts,b.closing_time as ends from unnest(b.open_weekdays) d'; begin
 if (select md5(replace(prosrc,chr(13),'')) from pg_proc where oid='private.public_catalog(uuid,boolean)'::regprocedure)<>'c41de1ddde23efb1e8962835441eaae9' then raise exception 'unexpected_public_catalog_version';end if;
 ddl:=pg_get_functiondef('private.public_catalog(uuid,boolean)'::regprocedure);
 if strpos(ddl,old_filter)=0 or strpos(ddl,old_hours)=0 then raise exception 'catalog_projection_missing';end if;
 execute replace(replace(ddl,old_filter,''),old_hours,new_hours);
end $migration$;
commit;
