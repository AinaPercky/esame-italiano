-- P0-08C.7.4 reference-data RPC authorization tests; disposable PostgreSQL only.
DO $$
BEGIN
  IF has_function_privilege('anon','public.get_pedagogical_registry_options()','EXECUTE') THEN
    RAISE EXCEPTION 'Anonymous users must not execute the registry options RPC.';
  END IF;
  IF NOT has_function_privilege('authenticated','public.get_pedagogical_registry_options()','EXECUTE') THEN
    RAISE EXCEPTION 'Authenticated users must execute the registry options RPC.';
  END IF;
  IF has_table_privilege('authenticated','public.pedagogical_topics','SELECT')
     OR has_table_privilege('authenticated','public.pedagogical_tags','SELECT') THEN
    RAISE EXCEPTION 'Reference tables must remain unavailable for direct browser reads.';
  END IF;
END;
$$;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
SELECT set_config('request.jwt.claim.role','authenticated',false);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated"}',false);
DO $$
DECLARE v_options jsonb;
BEGIN
  v_options := public.get_pedagogical_registry_options();
  IF jsonb_array_length(v_options->'languages') < 1
     OR NOT EXISTS (
       SELECT 1 FROM jsonb_array_elements(v_options->'languages') x
       WHERE x->>'code'='it'
     ) THEN
    RAISE EXCEPTION 'Active language reference data is missing.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM jsonb_array_elements(v_options->'topics') x
    WHERE x->>'code'='WRITE' AND x->>'language_code'='it' AND x->>'domain_code'='GRAM'
  ) THEN
    RAISE EXCEPTION 'Active topic reference data is missing.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM jsonb_array_elements(v_options->'difficulties') x
    WHERE x->>'code'='D1'
  ) THEN
    RAISE EXCEPTION 'Difficulty reference data is missing.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM jsonb_array_elements(v_options->'objectives') x
    WHERE x->>'code'='RECOGNIZE'
  ) THEN
    RAISE EXCEPTION 'Objective reference data is missing.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM jsonb_array_elements(v_options->'tags') x
    WHERE x->>'slug'='test-write'
  ) THEN
    RAISE EXCEPTION 'Tag reference data is missing.';
  END IF;
END;
$$;
RESET ROLE;

-- Students cannot use the staff editor reference endpoint.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
SELECT set_config('request.jwt.claim.role','authenticated',false);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000003","role":"authenticated","email":"student-a@example.test"}',false);
DO $$
BEGIN
  BEGIN
    PERFORM public.get_pedagogical_registry_options();
    RAISE EXCEPTION 'Student unexpectedly accessed registry editor options.';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END;
$$;
RESET ROLE;
