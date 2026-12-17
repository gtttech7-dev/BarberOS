-- Read-only catalog assertions. Run after 014–021 in the isolated staging project.
-- No credentials, synthetic Auth sessions, real record mutations or deletes.
begin read only;
do $$ declare t text; p text; oid_value oid;begin
 foreach t in array array['barberos_onboarding_requests','tenant_suppliers','tenant_stock_transfers','tenant_recurring_expenses','tenant_module_settings','tenant_notification_reads','tenant_checkouts','tenant_commission_item_settings','tenant_sale_commission_rules','tenant_loyalty_redemptions'] loop
  oid_value:=to_regclass('public.'||t);if oid_value is null then raise exception 'Missing table %',t;end if;
  if not (select relrowsecurity from pg_class where oid=oid_value) or has_table_privilege('anon',oid_value,'SELECT') or has_table_privilege('authenticated',oid_value,'INSERT') or has_table_privilege('authenticated',oid_value,'UPDATE') or has_table_privilege('authenticated',oid_value,'DELETE') then raise exception 'Direct access or RLS mismatch: %',t;end if;
 end loop;
 foreach p in array array['barberos_onboarding','barberos_admin_insights','barberos_workspace','barberos_business','barberos_checkout','barberos_benefits','barberos_attendance_items'] loop
  oid_value:=to_regprocedure('public.'||p||'(text,jsonb)');if oid_value is null then raise exception 'Missing RPC %',p;end if;
  if (select prosecdef from pg_proc where oid=oid_value) or has_function_privilege('anon',oid_value,'EXECUTE') or not has_function_privilege('authenticated',oid_value,'EXECUTE') then raise exception 'RPC privilege mismatch: %',p;end if;
 end loop;
 if not exists(select 1 from pg_constraint where conrelid='public.professional_occupancies'::regclass and contype='x') then raise exception 'Missing professional exclusion constraint';end if;
 if not exists(select 1 from storage.buckets where id='barberos-public-media' and public and file_size_limit=1048576) then raise exception 'Missing public image bucket';end if;
end $$;
rollback;
