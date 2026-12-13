begin;
do $$ declare ddl text; begin
 ddl:=pg_get_functiondef('private.admin_insights(text,jsonb)'::regprocedure);
 ddl:=replace(ddl,'select action,created_at from public.audit_events','select ae.action,ae.created_at from public.audit_events ae');
 execute ddl;
end $$;
commit;
