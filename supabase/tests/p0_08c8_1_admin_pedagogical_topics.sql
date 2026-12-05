-- P0-08C.8.1 topic management authorization and immutability tests.
DO $$
BEGIN
  IF has_function_privilege('anon','public.admin_save_pedagogical_topic(uuid,text,text,text,text)','EXECUTE') THEN
    RAISE EXCEPTION 'Anonymous users must not execute topic management.';
  END IF;
  IF NOT has_function_privilege('authenticated','public.admin_save_pedagogical_topic(uuid,text,text,text,text)','EXECUTE') THEN
    RAISE EXCEPTION 'Authenticated role must reach the guarded RPC.';
  END IF;
  IF has_table_privilege('authenticated','public.pedagogical_topics','SELECT')
     OR has_table_privilege('authenticated','public.pedagogical_topics','INSERT')
     OR has_table_privilege('authenticated','public.pedagogical_topics','UPDATE') THEN
    RAISE EXCEPTION 'Browser roles must not access topic table directly.';
  END IF;
END;
$$;

BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',true);
SELECT set_config('request.jwt.claim.role','authenticated',true);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated"}',true);
DO $$
DECLARE
  v_id uuid;
  v_label text;
BEGIN
  v_id := public.admin_save_pedagogical_topic(NULL,'it','GRAM','ZZTEST','Tema di prova');
  IF NOT EXISTS (
    SELECT 1 FROM public.pedagogical_topics
    WHERE id=v_id AND language_code='it' AND domain_code='GRAM'
      AND topic_code='ZZTEST' AND label='Tema di prova'
  ) THEN
    RAISE EXCEPTION 'Admin topic creation failed.';
  END IF;

  PERFORM public.admin_save_pedagogical_topic(v_id,'it','GRAM','ZZTEST','Tema rinominato');
  SELECT label INTO v_label FROM public.pedagogical_topics WHERE id=v_id;
  IF v_label <> 'Tema rinominato' THEN
    RAISE EXCEPTION 'Admin topic label update failed.';
  END IF;

  BEGIN
    PERFORM public.admin_save_pedagogical_topic(v_id,'it','GRAM','CHANGED','Tema rinominato');
    RAISE EXCEPTION 'Topic code was unexpectedly mutable.';
  EXCEPTION WHEN SQLSTATE 'P0002' THEN NULL;
  END;
END;
$$;
ROLLBACK;

BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',true);
SELECT set_config('request.jwt.claim.role','authenticated',true);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000003","role":"authenticated","email":"student-a@example.test"}',true);
DO $$
BEGIN
  BEGIN
    PERFORM public.admin_save_pedagogical_topic(NULL,'it','GRAM','ZZTEST','Tema non autorizzato');
    RAISE EXCEPTION 'Student unexpectedly managed topics.';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END;
$$;
ROLLBACK;
