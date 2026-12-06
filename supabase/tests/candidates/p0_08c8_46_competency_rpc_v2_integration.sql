-- P0-08C.8.46 strengthened integration contract for save_pedagogical_resource_v2.
-- Disposable PostgreSQL 16 ONLY. Requires the candidate competency schema and
-- the final RPC v2 migration. Never run against hosted Supabase or production.
--
-- This script is intentionally separate from the historical P0-08C.8.43 test:
-- it corrects fixture ownership, tests all three resource-link types, and
-- forces a failure during competency insertion to prove transaction rollback.

DO $setup$
DECLARE
  v_topic uuid;
  v_comp_a uuid := '41000000-0000-0000-0000-000000000001';
  v_comp_b uuid := '41000000-0000-0000-0000-000000000002';
  v_resource uuid;
  v_exercise_a uuid := '20000000-0000-0000-0000-000000000002';
BEGIN
  INSERT INTO public.pedagogical_topics(language_code,domain_code,topic_code,label)
  VALUES ('it','GRAM','V246TEST','V2 integration test')
  RETURNING id INTO v_topic;
  PERFORM set_config('p0_08c8_46.topic_id',v_topic::text,false);

  INSERT INTO public.pedagogical_tags(slug,label)
  VALUES ('v2-integration-46','V2 integration 46')
  ON CONFLICT (slug) DO NOTHING;

  -- All fixture writes to reference data are performed as the database owner,
  -- before any SET ROLE authenticated statement.
  INSERT INTO public.pedagogical_competencies(id,code,label,is_active)
  VALUES
    (v_comp_a,'V246_RECOGNIZE','Riconoscere',true),
    (v_comp_b,'V246_APPLY','Applicare',true)
  ON CONFLICT (id) DO UPDATE
    SET code=EXCLUDED.code,label=EXCLUDED.label,is_active=true;

  INSERT INTO public.exercises(id,status)
  VALUES (v_exercise_a,'published')
  ON CONFLICT (id) DO UPDATE SET status=EXCLUDED.status;
  INSERT INTO public.exercise_class_assignments(exercise_id,class_id)
  VALUES (v_exercise_a,'10000000-0000-0000-0000-000000000001')
  ON CONFLICT DO NOTHING;

  -- Admin creates one family referencing a class-A quiz, exercise and lesson.
  PERFORM set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
  PERFORM set_config('request.jwt.claim.role','authenticated',false);
  PERFORM set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated"}',false);

  v_resource := public.save_pedagogical_resource_v2(
    NULL,'Famille V2 intégration 46','it','GRAM',v_topic,'A1','D1','RECOGNIZE','draft',
    jsonb_build_object(
      'quiz_ids',jsonb_build_array('quiz-class-a'),
      'exercise_ids',jsonb_build_array(v_exercise_a::text),
      'lesson_ids',jsonb_build_array('30000000-0000-0000-0000-000000000001')
    ),
    ARRAY['v2-integration-46'],ARRAY[v_comp_a]::uuid[]
  );
  PERFORM set_config('p0_08c8_46.resource_id',v_resource::text,false);

  IF NOT EXISTS (SELECT 1 FROM public.pedagogical_resource_competencies
    WHERE resource_id=v_resource AND competency_id=v_comp_a) THEN
    RAISE EXCEPTION 'Initial competency association was not saved';
  END IF;
END
$setup$;

-- The teacher manages only class A. All linked source resources belong to A.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
SELECT set_config('request.jwt.claim.role','authenticated',false);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated"}',false);

DO $teacher$
DECLARE
  v_resource uuid := current_setting('p0_08c8_46.resource_id')::uuid;
  v_comp_a uuid := '41000000-0000-0000-0000-000000000001';
  v_comp_b uuid := '41000000-0000-0000-0000-000000000002';
  v_topic uuid := current_setting('p0_08c8_46.topic_id')::uuid;
  v_count integer;
BEGIN
  -- NULL preserves the current competency list.
  PERFORM public.save_pedagogical_resource_v2(
    v_resource,'Famille V2 NULL','it','GRAM',v_topic,'A1','D1','RECOGNIZE','draft',
    NULL,NULL,NULL
  );
  SELECT count(*) INTO v_count FROM public.pedagogical_resource_competencies
  WHERE resource_id=v_resource;
  IF v_count<>1 OR NOT EXISTS (SELECT 1 FROM public.pedagogical_resource_competencies
    WHERE resource_id=v_resource AND competency_id=v_comp_a) THEN
    RAISE EXCEPTION 'NULL competency_ids did not preserve associations';
  END IF;

  -- [] clears competency links only.
  PERFORM public.save_pedagogical_resource_v2(
    v_resource,'Famille V2 empty','it','GRAM',v_topic,'A1','D1','RECOGNIZE','draft',
    NULL,NULL,ARRAY[]::uuid[]
  );
  IF EXISTS (SELECT 1 FROM public.pedagogical_resource_competencies WHERE resource_id=v_resource) THEN
    RAISE EXCEPTION 'Empty competency_ids did not clear competency associations';
  END IF;

  -- Explicit list replaces competency links only.
  PERFORM public.save_pedagogical_resource_v2(
    v_resource,'Famille V2 replaced','it','GRAM',v_topic,'A1','D1','RECOGNIZE','draft',
    NULL,NULL,ARRAY[v_comp_a,v_comp_b]::uuid[]
  );
  SELECT count(*) INTO v_count FROM public.pedagogical_resource_competencies
  WHERE resource_id=v_resource;
  IF v_count<>2 THEN RAISE EXCEPTION 'Explicit competency list was not fully applied'; END IF;

  -- Quiz, exercise, lesson and tag links survive competency-only updates.
  IF NOT EXISTS (SELECT 1 FROM public.pedagogical_resource_quizzes
    WHERE resource_id=v_resource AND quiz_id='quiz-class-a') THEN
    RAISE EXCEPTION 'Quiz association was changed';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.pedagogical_resource_exercises
    WHERE resource_id=v_resource AND exercise_id='20000000-0000-0000-0000-000000000002') THEN
    RAISE EXCEPTION 'Exercise association was changed';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.pedagogical_resource_lessons
    WHERE resource_id=v_resource AND lesson_id='30000000-0000-0000-0000-000000000001') THEN
    RAISE EXCEPTION 'Lesson association was changed';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.pedagogical_resource_tags rt
    JOIN public.pedagogical_tags t ON t.id=rt.tag_id
    WHERE rt.resource_id=v_resource AND t.slug='v2-integration-46') THEN
    RAISE EXCEPTION 'Tag association was changed';
  END IF;

  -- A class-B quiz cannot be attached by a class-A-only teacher.
  BEGIN
    PERFORM public.save_pedagogical_resource_v2(
      v_resource,'Out of scope attempt','it','GRAM',v_topic,'A1','D1','RECOGNIZE','draft',
      jsonb_build_object('quiz_ids',jsonb_build_array('quiz-class-b'),
        'exercise_ids',jsonb_build_array('20000000-0000-0000-0000-000000000002'),
        'lesson_ids',jsonb_build_array('30000000-0000-0000-0000-000000000001')),
      NULL,ARRAY[v_comp_a]::uuid[]
    );
    RAISE EXCEPTION 'Out-of-scope family update unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;

  SELECT count(*) INTO v_count FROM public.pedagogical_resource_competencies
  WHERE resource_id=v_resource;
  IF v_count<>2 THEN RAISE EXCEPTION 'Out-of-scope failure changed competency links'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.pedagogical_resource_quizzes
    WHERE resource_id=v_resource AND quiz_id='quiz-class-a')
    OR EXISTS (SELECT 1 FROM public.pedagogical_resource_quizzes
    WHERE resource_id=v_resource AND quiz_id='quiz-class-b') THEN
    RAISE EXCEPTION 'Out-of-scope failure changed quiz links';
  END IF;

  -- Duplicate and unknown identifiers must be rejected.
  BEGIN
    PERFORM public.save_pedagogical_resource_v2(
      v_resource,'Duplicate ids','it','GRAM',v_topic,'A1','D1','RECOGNIZE','draft',
      NULL,NULL,ARRAY[v_comp_a,v_comp_a]::uuid[]
    );
    RAISE EXCEPTION 'Duplicate competency IDs unexpectedly accepted';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;

  BEGIN
    PERFORM public.save_pedagogical_resource_v2(
      v_resource,'Unknown id','it','GRAM',v_topic,'A1','D1','RECOGNIZE','draft',
      NULL,NULL,ARRAY['41000000-0000-0000-0000-000000000099']::uuid[]
    );
    RAISE EXCEPTION 'Unknown competency ID unexpectedly accepted';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;
END
$teacher$;
RESET ROLE;

-- Simulate an insertion-time constraint failure after the v1 family update.
-- The trigger is installed by the database owner, not by the teacher.
CREATE OR REPLACE FUNCTION private.p0_08c8_46_reject_competency_b()
RETURNS trigger
LANGUAGE plpgsql
SET search_path=''
AS $function$
BEGIN
  IF NEW.competency_id='41000000-0000-0000-0000-000000000002'::uuid THEN
    RAISE EXCEPTION 'Injected competency insert failure' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END
$function$;
CREATE TRIGGER p0_08c8_46_reject_competency_b
BEFORE INSERT ON public.pedagogical_resource_competencies
FOR EACH ROW EXECUTE FUNCTION private.p0_08c8_46_reject_competency_b();

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
SELECT set_config('request.jwt.claim.role','authenticated',false);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated"}',false);
DO $rollback$
DECLARE
  v_resource uuid := current_setting('p0_08c8_46.resource_id')::uuid;
  v_topic uuid := current_setting('p0_08c8_46.topic_id')::uuid;
  v_title_before text;
  v_title_after text;
  v_count integer;
BEGIN
  SELECT title INTO v_title_before FROM public.pedagogical_resources WHERE id=v_resource;

  BEGIN
    PERFORM public.save_pedagogical_resource_v2(
      v_resource,'Must rollback completely','it','GRAM',v_topic,'A1','D1','RECOGNIZE','draft',
      NULL,NULL,ARRAY[
        '41000000-0000-0000-0000-000000000001',
        '41000000-0000-0000-0000-000000000002'
      ]::uuid[]
    );
    RAISE EXCEPTION 'Injected association failure did not abort RPC';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;

  SELECT title INTO v_title_after FROM public.pedagogical_resources WHERE id=v_resource;
  IF v_title_after IS DISTINCT FROM v_title_before THEN
    RAISE EXCEPTION 'RPC v1 resource update was not rolled back after competency insert failure';
  END IF;

  SELECT count(*) INTO v_count FROM public.pedagogical_resource_competencies
  WHERE resource_id=v_resource;
  IF v_count<>2 THEN
    RAISE EXCEPTION 'Previous competency associations were not restored by rollback';
  END IF;
END
$rollback$;
RESET ROLE;

DROP TRIGGER p0_08c8_46_reject_competency_b ON public.pedagogical_resource_competencies;
DROP FUNCTION private.p0_08c8_46_reject_competency_b();

-- Mark competency B inactive as the database owner, then verify teacher cannot
-- assign it. Reference-data writes never run under the authenticated role.
UPDATE public.pedagogical_competencies SET is_active=false
WHERE id='41000000-0000-0000-0000-000000000002';

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
SELECT set_config('request.jwt.claim.role','authenticated',false);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated"}',false);
DO $inactive$
DECLARE
  v_resource uuid := current_setting('p0_08c8_46.resource_id')::uuid;
  v_topic uuid := current_setting('p0_08c8_46.topic_id')::uuid;
BEGIN
  BEGIN
    PERFORM public.save_pedagogical_resource_v2(
      v_resource,'Inactive competency attempt','it','GRAM',v_topic,'A1','D1','RECOGNIZE','draft',
      NULL,NULL,ARRAY['41000000-0000-0000-0000-000000000002']::uuid[]
    );
    RAISE EXCEPTION 'Inactive competency unexpectedly accepted';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;
END
$inactive$;
RESET ROLE;

-- Student cannot use the write RPC.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
SELECT set_config('request.jwt.claim.role','authenticated',false);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000003","role":"authenticated","email":"student-a@example.test"}',false);
DO $student$
DECLARE
  v_resource uuid := current_setting('p0_08c8_46.resource_id')::uuid;
  v_topic uuid := current_setting('p0_08c8_46.topic_id')::uuid;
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

-- ACL contract for the public v2 endpoint.
DO $acl$
DECLARE
  v_oid oid := 'public.save_pedagogical_resource_v2(uuid,text,text,text,uuid,text,text,text,text,jsonb,text[],uuid[])'::regprocedure;
BEGIN
  IF has_function_privilege('anon',v_oid,'EXECUTE') THEN
    RAISE EXCEPTION 'anon unexpectedly has EXECUTE on v2 RPC';
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_proc p,
      LATERAL aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a
    WHERE p.oid=v_oid AND a.grantee=0 AND a.privilege_type='EXECUTE'
  ) THEN
    RAISE EXCEPTION 'PUBLIC unexpectedly has EXECUTE on v2 RPC';
  END IF;
  IF NOT has_function_privilege('authenticated',v_oid,'EXECUTE') THEN
    RAISE EXCEPTION 'authenticated lacks EXECUTE on v2 RPC';
  END IF;
END
$acl$;

-- Source records and assignments must remain unchanged by family operations.
DO $sources$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.quizzes
    WHERE id='quiz-class-a' AND class_id='10000000-0000-0000-0000-000000000001') THEN
    RAISE EXCEPTION 'Source quiz row was modified';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.exercises
    WHERE id='20000000-0000-0000-0000-000000000002' AND status='published') THEN
    RAISE EXCEPTION 'Source exercise row was modified';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.exercise_class_assignments
    WHERE exercise_id='20000000-0000-0000-0000-000000000002'
      AND class_id='10000000-0000-0000-0000-000000000001') THEN
    RAISE EXCEPTION 'Exercise class assignment was modified';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.lessons
    WHERE id='30000000-0000-0000-0000-000000000001' AND status='published') THEN
    RAISE EXCEPTION 'Source lesson row was modified';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.lesson_class_assignments
    WHERE lesson_id='30000000-0000-0000-0000-000000000001'
      AND class_id='10000000-0000-0000-0000-000000000001') THEN
    RAISE EXCEPTION 'Lesson class assignment was modified';
  END IF;
END
$sources$;
