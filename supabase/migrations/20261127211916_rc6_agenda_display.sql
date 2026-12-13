begin;
set local lock_timeout='3s';
alter table public.barbershops add column display_grid_minutes integer not null default 15 check(display_grid_minutes in (15,30,60));
do $patch$
declare ddl text;
 old_catalog text:='''grid_minutes'',b.grid_minutes,''min_notice''';
 new_catalog text:='''grid_minutes'',b.grid_minutes,''display_grid_minutes'',b.display_grid_minutes,''min_notice''';
 old_save text:='update public.barbershops set default_booking_minutes=(p->>''default_booking_minutes'')::int where id=u;';
 new_save text:='update public.barbershops set default_booking_minutes=(p->>''default_booking_minutes'')::int,display_grid_minutes=coalesce(nullif(p->>''display_grid_minutes'','''')::int,display_grid_minutes) where id=u;';
begin
 if (select md5(replace(prosrc,chr(13),'')) from pg_proc where oid='private.oper_command(text,jsonb)'::regprocedure)<>'7ab1d21b91050367c99feab1c507a998' then raise exception 'unexpected_oper_version';end if;
 ddl:=pg_get_functiondef('private.oper_command(text,jsonb)'::regprocedure);
 if strpos(ddl,old_catalog)=0 or strpos(ddl,old_save)=0 then raise exception 'agenda_display_patch_missing';end if;
 execute replace(replace(ddl,old_catalog,new_catalog),old_save,new_save);
end $patch$;
commit;
