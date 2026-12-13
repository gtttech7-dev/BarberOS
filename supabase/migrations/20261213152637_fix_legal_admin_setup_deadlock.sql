DO $fix$
DECLARE
  original text;
  old_guard text := 'if not isadmin or not private.active_profile() or private.legal_missing() then';
  new_guard text := 'if not isadmin or not private.active_profile() or (private.legal_missing() and action not in (''admin_list'',''identity_save'',''document_save'',''publish'')) then';
BEGIN
  SELECT pg_get_functiondef('private.legal_command(text,jsonb)'::regprocedure) INTO original;
  IF strpos(original, old_guard) = 0 THEN
    RAISE EXCEPTION 'Expected legal guard not found; no change applied';
  END IF;
  EXECUTE replace(original, old_guard, new_guard);
END
$fix$;
