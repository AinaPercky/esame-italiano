-- P0-08C.8.41 competency schema contract.
-- Run ONLY after the candidate competency migration in disposable PostgreSQL 16.
-- This file deliberately contains assertions, not production migration statements.

DO $tests$
DECLARE
  v_comp regclass := to_regclass('public.pedagogical_competencies');
  v_link regclass := to_regclass('public.pedagogical_resource_competencies');
  v_rls boolean;
  v_count integer;
BEGIN
  IF v_comp IS NULL OR v_link IS NULL THEN
    RAISE EXCEPTION 'Competency migration is missing one or both expected tables';
  END IF;

  -- Required columns and PostgreSQL types.
  SELECT count(*) INTO v_count
  FROM information_schema.columns
  WHERE table_schema='public'
    AND table_name='pedagogical_competencies'
    AND (
      (column_name='id' AND udt_name='uuid')
      OR (column_name='code' AND data_type='text')
      OR (column_name='label' AND data_type='text')
      OR (column_name='is_active' AND data_type='boolean')
    );
  IF v_count <> 4 THEN
    RAISE EXCEPTION 'pedagogical_competencies is missing required typed columns (found %/4)',v_count;
  END IF;

  SELECT count(*) INTO v_count
  FROM information_schema.columns
  WHERE table_schema='public'
    AND table_name='pedagogical_resource_competencies'
    AND (
      (column_name='resource_id' AND udt_name='uuid')
      OR (column_name='competency_id' AND udt_name='uuid')
      OR (column_name='position' AND data_type='integer')
    );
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

  -- The association must be protected by a composite uniqueness constraint.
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

  -- Both foreign keys must exist and must not cascade deletes.
  IF (
    SELECT count(*) FROM pg_constraint c
    WHERE c.conrelid=v_link AND c.contype='f'
      AND c.confdeltype='r'
  ) < 2 THEN
    RAISE EXCEPTION 'Both association foreign keys must use ON DELETE RESTRICT';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes
    WHERE schemaname='public' AND tablename='pedagogical_resource_competencies'
      AND indexdef ILIKE '%(competency_id%'
  ) THEN
    RAISE EXCEPTION 'An index beginning with competency_id is required';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes
    WHERE schemaname='public' AND tablename='pedagogical_resource_competencies'
      AND indexdef ILIKE '%(resource_id%'
  ) THEN
    RAISE EXCEPTION 'An index beginning with resource_id is required';
  END IF;

  -- Do not permit accidental browser execution of the future staff write RPC.
  IF to_regprocedure('public.save_pedagogical_resource_v2(uuid,text,text,text,uuid,text,text,text,text,jsonb,text[],uuid[])') IS NOT NULL
     AND has_function_privilege('anon',
       'public.save_pedagogical_resource_v2(uuid,text,text,text,uuid,text,text,text,text,jsonb,text[],uuid[])',
       'EXECUTE') THEN
    RAISE EXCEPTION 'anon must not execute the competency write RPC';
  END IF;
END
$tests$;

-- Keep this test file read-only with respect to application data.
-- All fixture creation belongs in the disposable test bootstrap.
