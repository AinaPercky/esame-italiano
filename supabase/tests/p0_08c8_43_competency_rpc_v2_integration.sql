-- P0-08C.8.43 integration contract for save_pedagogical_resource_v2.
-- Disposable PostgreSQL 16 ONLY. Requires the candidate competency schema
-- migration and the final RPC v2 migration to have been applied first.
-- Never execute against hosted Supabase or a production database.

DO $setup$
DECLARE
  v_topic uuid;
  v_comp_a uuid := '41000000-0000-0000-0000-000000000001';
  v_comp_b uuid := '41000000-0000-0000-0000-000000000002';
  v_resource uuid;
BEGIN
  INSERT INTO public.pedagogical_topics(language_code,domain_code,topic_code,label)
  VALUES ('it','GRAM','V2TEST','V2 integration test')
  RETURNING id INTO v_topic;
  PERFORM set_config('p0_08c8_43.topic_id',v_topic::text,false);

  INSERT INTO public.pedagogical_tags(slug,label)
  VALUES ('v2-integration','V2 integration')
  ON CONFLICT (slug) DO NOTHING;

  INSERT INTO public.pedagogical_competencies(id,code,label,is_active)
  VALUES
    (v_comp_a,'V2-RECOGNIZE','Riconoscere',true),
    (v_comp_b,'V2-APPLY','Applicare',true)
  ON CONFLICT (id) DO UPDATE SET is_active=EXCLUDED.is_active;

  -- Admin creates a family with a quiz and tag, providing a stable fixture
  -- for testing that competency-only updates preserve all other relations.
  PERFORM set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
  PERFORM set_config('request.jwt.claim.role','authenticated',false);
  PERFORM set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated"}',false);

  v_resource := public.save_pedagogical_resource_v2(
    NULL,'Famille V2 intégration','it','GRAM',v_topic,'A1','D1','RECOGNIZE','draft',
    '{"quiz_ids":["quiz-class-a"]}'::jsonb,ARRAY['v2-integration'],ARRAY[v_comp_a]::uuid[]
  );
  PERFORM set_config('p0_08c8_43.resource_id',v_resource::text,false);

  IF NOT EXISTS (
    SELECT 1 FROM public.pedagogical_resource_competencies
    WHERE resource_id=v_resource AND competency_id=v_comp_a
  ) THEN
    RAISE EXCEPTION 'Initial competency association was not saved';
  END IF;
END
$setup$;

-- Teacher can manage the fixture because its only quiz belongs to class A.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
SELECT set_config('request.jwt.claim.role','authenticated',false);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated"}',false);

DO $teacher$
DECLARE
  v_resource uuid := current_setting('p0_08c8_43.resource_id')::uuid;
  v_comp_a uuid := '41000000-0000-0000-0000-000000000001';
  v_comp_b uuid := '41000000-0000-0000-0000-000000000002';
  v_topic uuid := current_setting('p0_08c8_43.topic_id')::uuid;
  v_count integer;
BEGIN
  -- NULL means preserve the current competency list.
  PERFORM public.save_pedagogical_resource_v2(
    v_resource,'Famille V2 NULL','it','GRAM',v_topic,'A1','D1','RECOGNIZE','draft',
    NULL,NULL,NULL
  );
  SELECT count(*) INTO v_count FROM public.pedagogical_resource_competencies
  WHERE resource_id=v_resource;
  IF v_count<>1 OR NOT EXISTS (
    SELECT 1 FROM public.pedagogical_resource_competencies
    WHERE resource_id=v_resource AND competency_id=v_comp_a
  ) THEN RAISE EXCEPTION 'NULL competency_ids did not preserve associations'; END IF;

  -- [] clears competencies only.
  PERFORM public.save_pedagogical_resource_v2(
    v_resource,'Famille V2 vide','it','GRAM',v_topic,'A1','D1','RECOGNIZE','draft',
    NULL,NULL,ARRAY[]::uuid[]
  );
  IF EXISTS (SELECT 1 FROM public.pedagogical_resource_competencies WHERE resource_id=v_resource)
  THEN RAISE EXCEPTION 'Empty competency_ids did not clear competency associations'; END IF;

  -- Explicit list replaces competencies only.
  PERFORM public.save_pedagogical_resource_v2(
    v_resource,'Famille V2 remplacée','it','GRAM',v_topic,'A1','D1','RECOGNIZE','draft',
    NULL,NULL,ARRAY[v_comp_a,v_comp_b]::uuid[]
  );
  SELECT count(*) INTO v_count FROM public.pedagogical_resource_competencies
  WHERE resource_id=v_resource;
  IF v_count<>2 THEN RAISE EXCEPTION 'Explicit competency list was not fully applied'; END IF;

  -- All non-competency relations must survive each competency operation.
  IF NOT EXISTS (SELECT 1 FROM public.pedagogical_resource_quizzes
    WHERE resource_id=v_resource AND quiz_id='quiz-class-a')
  THEN RAISE EXCEPTION 'Quiz link was changed by competency update'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.pedagogical_resource_tags rt
    JOIN public.pedagogical_tags t ON t.id=rt.tag_id
    WHERE rt.resource_id=v_resource AND t.slug='v2-integration')
  THEN RAISE EXCEPTION 'Tag link was changed by competency update'; END IF;

  -- Out-of-scope link replacement must fail and rollback the whole call.
  BEGIN
    PERFORM public.save_pedagogical_resource_v2(
      v_resource,'Tentative hors périmètre','it','GRAM',v_topic,'A1','D1','RECOGNIZE','draft',
      '{"quiz_ids":["quiz-class-b"]}'::jsonb,NULL,ARRAY[v_comp_a]::uuid[]
    );
    RAISE EXCEPTION 'Teacher unexpectedly modified a family with a class-B quiz';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  SELECT count(*) INTO v_count FROM public.pedagogical_resource_competencies
  WHERE resource_id=v_resource;
  IF v_count<>2 THEN RAISE EXCEPTION 'Failed out-of-scope update changed competencies'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.pedagogical_resource_quizzes
    WHERE resource_id=v_resource AND quiz_id='quiz-class-a')
     OR EXISTS (SELECT 1 FROM public.pedagogical_resource_quizzes
       WHERE resource_id=v_resource AND quiz_id='quiz-class-b')
  THEN RAISE EXCEPTION 'Failed out-of-scope update changed quiz links'; END IF;

  -- Duplicate, unknown and inactive IDs are rejected.
  BEGIN
    PERFORM public.save_pedagogical_resource_v2(
      v_resource,'Duplicate competencies','it','GRAM',v_topic,'A1','D1','RECOGNIZE','draft',
      NULL,NULL,ARRAY[v_comp_a,v_comp_a]::uuid[]
    );
    RAISE EXCEPTION 'Duplicate competency IDs unexpectedly accepted';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;

  BEGIN
    PERFORM public.save_pedagogical_resource_v2(
      v_resource,'Unknown competency','it','GRAM',v_topic,'A1','D1','RECOGNIZE','draft',
      NULL,NULL,ARRAY['41000000-0000-0000-0000-000000000099']::uuid[]
    );
    RAISE EXCEPTION 'Unknown competency ID unexpectedly accepted';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;

  UPDATE public.pedagogical_competencies SET is_active=false WHERE id=v_comp_b;
  BEGIN
    PERFORM public.save_pedagogical_resource_v2(
      v_resource,'Inactive competency','it','GRAM',v_topic,'A1','D1','RECOGNIZE','draft',
      NULL,NULL,ARRAY[v_comp_b]::uuid[]
    );
    RAISE EXCEPTION 'Inactive competency unexpectedly accepted';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;
END
$teacher$;
RESET ROLE;

-- Student is authenticated but has no staff write permission.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
SELECT set_config('request.jwt.claim.role','authenticated',false);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000003","role":"authenticated","email":"student-a@example.test"}',false);
DO $student$
DECLARE
  v_resource uuid := current_setting('p0_08c8_43.resource_id')::uuid;
  v_topic uuid := current_setting('p0_08c8_43.topic_id')::uuid;
BEGIN
  BEGIN
    PERFORM public.save_pedagogical_resource_v2(
      v_resource,'Student write attempt','it','GRAM',v_topic,'A1','D1','RECOGNIZE','draft',
      NULL,NULL,ARRAY[]::uuid[]
    );
    RAISE EXCEPTION 'Student unexpectedly executed registry write';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END
$student$;
RESET ROLE;

-- Function ACL contract: anon and PUBLIC cannot invoke the v2 endpoint.
DO $acl$
DECLARE
  v_oid oid := 'public.save_pedagogical_resource_v2(uuid,text,text,text,uuid,text,text,text,text,jsonb,text[],uuid[])'::regprocedure;
BEGIN
  IF has_function_privilege('anon',v_oid,'EXECUTE') THEN
    RAISE EXCEPTION 'anon unexpectedly has EXECUTE on v2 RPC';
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_proc p, LATERAL aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a
    WHERE p.oid=v_oid AND a.grantee=0 AND a.privilege_type='EXECUTE'
  ) THEN
    RAISE EXCEPTION 'PUBLIC unexpectedly has EXECUTE on v2 RPC';
  END IF;
  IF NOT has_function_privilege('authenticated',v_oid,'EXECUTE') THEN
    RAISE EXCEPTION 'authenticated lacks EXECUTE on v2 RPC';
  END IF;
END
$acl$;

-- Verify source quiz rows were not modified.
DO $source$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.quizzes
    WHERE id='quiz-class-a' AND class_id='10000000-0000-0000-0000-000000000001')
  THEN RAISE EXCEPTION 'Source quiz fixture was modified'; END IF;
END
$source$;
