-- P0-08C.8.41 competency schema contract.
-- Run ONLY after the candidate competency schema in disposable PostgreSQL 16.
-- This file contains assertions only; it does not mutate application data.

DO $tests$
DECLARE
  v_comp regclass := to_regclass('public.pedagogical_competencies');
  v_link regclass := to_regclass('public.pedagogical_resource_competencies');
  v_rls boolean;
  v_count integer;
BEGIN
  IF v_comp IS NULL OR v_link IS NULL THEN
    RAISE EXCEPTION 'Competency schema is missing one or both expected tables';
  END IF;

  SELECT count(*) INTO v_count
  FROM information_schema.columns
  WHERE table_schema='public' AND table_name='pedagogical_competencies'
    AND ((column_name='id' AND udt_name='uuid')
      OR (column_name='code' AND data_type='text')
      OR (column_name='label' AND data_type='text')
      OR (column_name='is_active' AND data_type='boolean'));
  IF v_count <> 4 THEN
    RAISE EXCEPTION 'pedagogical_competencies is missing required typed columns (found %/4)',v_count;
  END IF;

  SELECT count(*) INTO v_count
  FROM information_schema.columns
  WHERE table_schema='public' AND table_name='pedagogical_resource_competencies'
    AND ((column_name='resource_id' AND udt_name='uuid')
      OR (column_name='competency_id' AND udt_name='uuid')
      OR (column_name='position' AND data_type='integer'));
  IF v_count <> 3 THEN
    RAISE EXCEPTION 'pedagogical_resource_competencies is missing required typed columns (found %/3)',v_count;
  END IF;

  SELECT relrowsecurity INTO v_rls FROM pg_class WHERE oid=v_comp;
  IF NOT coalesce(v_rls,false) THEN
    RAISE EXCEPTION 'RLS must be enabled on pedagogical_competencies';
  END IF;
  SELECT relrowsecurity INTO v_rls FROM pg_class WHERE oid=v_link;
  IF NOT coalesce(v_rls,false) THEN
    RAISE EXCEPTION 'RLS must be enabled on pedagogical_resource_competencies';
  END IF;

  IF has_table_privilege('anon',v_comp,'SELECT')
     OR has_table_privilege('authenticated',v_comp,'SELECT')
     OR has_table_privilege('anon',v_link,'SELECT')
     OR has_table_privilege('authenticated',v_link,'SELECT') THEN
    RAISE EXCEPTION 'Browser roles must not have direct SELECT on competency tables';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
    WHERE c.conrelid=v_link AND c.contype='p'
      AND (SELECT array_agg(a.attname ORDER BY u.ord)
           FROM unnest(c.conkey) WITH ORDINALITY u(attnum,ord)
           JOIN pg_attribute a ON a.attrelid=c.conrelid AND a.attnum=u.attnum)
          = ARRAY['resource_id','competency_id']::name[]
  ) THEN
    RAISE EXCEPTION 'Expected primary key (resource_id, competency_id) is missing';
  END IF;

  IF (SELECT count(*) FROM pg_constraint c
      WHERE c.conrelid=v_link AND c.contype='f' AND c.confdeltype='r') < 2 THEN
    RAISE EXCEPTION 'Both association foreign keys must use ON DELETE RESTRICT';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_indexes
    WHERE schemaname='public' AND tablename='pedagogical_resource_competencies'
      AND indexdef ILIKE '%(competency_id%') THEN
    RAISE EXCEPTION 'An index beginning with competency_id is required';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_indexes
    WHERE schemaname='public' AND tablename='pedagogical_resource_competencies'
      AND indexdef ILIKE '%(resource_id%') THEN
    RAISE EXCEPTION 'An index beginning with resource_id is required';
  END IF;
END
$tests$;


-- P0-08C.8.50: exhaustive browser-role table ACL and RPC execution contract.
DO $acl_contract$
DECLARE
  v_table regclass;
  v_role text;
  v_privilege text;
  v_tables regclass[] := ARRAY[
    'public.pedagogical_competencies'::regclass,
    'public.pedagogical_resource_competencies'::regclass
  ];
  v_browser_roles text[] := ARRAY['anon','authenticated'];
  v_privileges text[] := ARRAY[
    'SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER'
  ];
  v_function regprocedure;
  v_functions regprocedure[] := ARRAY[
    'public.save_pedagogical_resource_v2(uuid,text,text,text,uuid,text,text,text,text,jsonb,text[],uuid[])'::regprocedure,
    'public.get_pedagogical_competency_options()'::regprocedure,
    'public.get_pedagogical_resource_competency_map(uuid[])'::regprocedure,
    'private.replace_pedagogical_resource_competencies(uuid,uuid[])'::regprocedure
  ];
BEGIN
  FOREACH v_table IN ARRAY v_tables LOOP
    FOREACH v_role IN ARRAY v_browser_roles LOOP
      FOREACH v_privilege IN ARRAY v_privileges LOOP
        IF has_table_privilege(v_role,v_table,v_privilege) THEN
          RAISE EXCEPTION 'Unexpected % privilege for % on %',
            v_privilege,v_role,v_table;
        END IF;
      END LOOP;
    END LOOP;

    -- The backend service role is the only role expected to access the
    -- reference tables directly; this does not grant browser access.
    FOREACH v_privilege IN ARRAY v_privileges LOOP
      IF NOT has_table_privilege('service_role',v_table,v_privilege) THEN
        RAISE EXCEPTION 'service_role is missing % on %',v_privilege,v_table;
      END IF;
    END LOOP;
  END LOOP;

  FOREACH v_function IN ARRAY v_functions LOOP
    IF has_function_privilege('anon',v_function,'EXECUTE') THEN
      RAISE EXCEPTION 'anon unexpectedly has EXECUTE on %',v_function;
    END IF;
    IF NOT has_function_privilege('authenticated',v_function,'EXECUTE') THEN
      RAISE EXCEPTION 'authenticated is missing EXECUTE on %',v_function;
    END IF;
    IF EXISTS (
      SELECT 1
      FROM pg_proc p,
           LATERAL aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a
      WHERE p.oid=v_function
        AND a.grantee=0
        AND a.privilege_type='EXECUTE'
    ) THEN
      RAISE EXCEPTION 'PUBLIC unexpectedly has EXECUTE on %',v_function;
    END IF;
  END LOOP;
END
$acl_contract$;

-- P0-08C.8.50: assert the unique ordering constraint and exact FK targets.
DO $constraint_contract$
DECLARE
  v_link regclass := 'public.pedagogical_resource_competencies'::regclass;
  v_unique_position boolean;
  v_resource_fk boolean;
  v_competency_fk boolean;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM pg_constraint c
    WHERE c.conrelid=v_link AND c.contype='u'
      AND (SELECT array_agg(a.attname ORDER BY u.ord)
           FROM unnest(c.conkey) WITH ORDINALITY u(attnum,ord)
           JOIN pg_attribute a ON a.attrelid=c.conrelid AND a.attnum=u.attnum)
          = ARRAY['resource_id','position']::name[]
  ) INTO v_unique_position;

  IF NOT v_unique_position THEN
    RAISE EXCEPTION 'Expected unique constraint (resource_id, position) is missing';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM pg_constraint c
    WHERE c.conrelid=v_link AND c.contype='f'
      AND c.confrelid='public.pedagogical_resources'::regclass
      AND c.confdeltype='r'
      AND (SELECT array_agg(a.attname ORDER BY u.ord)
           FROM unnest(c.conkey) WITH ORDINALITY u(attnum,ord)
           JOIN pg_attribute a ON a.attrelid=c.conrelid AND a.attnum=u.attnum)
          = ARRAY['resource_id']::name[]
  ) INTO v_resource_fk;

  SELECT EXISTS (
    SELECT 1 FROM pg_constraint c
    WHERE c.conrelid=v_link AND c.contype='f'
      AND c.confrelid='public.pedagogical_competencies'::regclass
      AND c.confdeltype='r'
      AND (SELECT array_agg(a.attname ORDER BY u.ord)
           FROM unnest(c.conkey) WITH ORDINALITY u(attnum,ord)
           JOIN pg_attribute a ON a.attrelid=c.conrelid AND a.attnum=u.attnum)
          = ARRAY['competency_id']::name[]
  ) INTO v_competency_fk;

  IF NOT v_resource_fk OR NOT v_competency_fk THEN
    RAISE EXCEPTION 'Expected RESTRICT foreign keys to resources and competencies are missing';
  END IF;
END
$constraint_contract$;
