-- P0-08C.7.2 authorization and data-minimization contract tests.
-- Run only in the disposable PostgreSQL workflow.

DO $$
DECLARE
  v_topic uuid;
  v_family_mixed uuid;
  v_family_quiz_b uuid;
  v_family_draft uuid;
  v_family_lesson uuid;
  v_result jsonb;
  v_item jsonb;
BEGIN
  INSERT INTO public.pedagogical_topics(language_code,domain_code,topic_code,label)
  VALUES ('it','GRAM','SCOPE','Scope test')
  RETURNING id INTO v_topic;

  INSERT INTO public.pedagogical_resources
    (resource_code,title,language_code,domain_code,topic_id,cefr_level,difficulty_code,status)
  VALUES
    ('IT-GRAM-SCOPE-A1-001','Famille mixte','it','GRAM',v_topic,'A1','D1','active'),
    ('IT-GRAM-SCOPE-A1-002','Famille classe B','it','GRAM',v_topic,'A1','D1','active'),
    ('IT-GRAM-SCOPE-A1-003','Famille brouillon','it','GRAM',v_topic,'A1','D1','draft'),
    ('IT-GRAM-SCOPE-A1-004','Famille leçon','it','GRAM',v_topic,'A1','D1','active');

  SELECT id INTO v_family_mixed FROM public.pedagogical_resources WHERE resource_code='IT-GRAM-SCOPE-A1-001';
  SELECT id INTO v_family_quiz_b FROM public.pedagogical_resources WHERE resource_code='IT-GRAM-SCOPE-A1-002';
  SELECT id INTO v_family_draft FROM public.pedagogical_resources WHERE resource_code='IT-GRAM-SCOPE-A1-003';
  SELECT id INTO v_family_lesson FROM public.pedagogical_resources WHERE resource_code='IT-GRAM-SCOPE-A1-004';

  INSERT INTO public.pedagogical_resource_quizzes VALUES
    (v_family_mixed,'quiz-class-a'),
    (v_family_quiz_b,'quiz-class-b'),
    (v_family_draft,'quiz-class-a-draft');
  INSERT INTO public.pedagogical_resource_exercises VALUES
    (v_family_mixed,'20000000-0000-0000-0000-000000000001');
  INSERT INTO public.pedagogical_resource_lessons VALUES
    (v_family_lesson,'30000000-0000-0000-0000-000000000001');

  IF has_table_privilege('anon','public.pedagogical_resources','SELECT')
     OR has_table_privilege('authenticated','public.pedagogical_resources','SELECT')
     OR has_table_privilege('authenticated','public.pedagogical_resource_quizzes','SELECT') THEN
    RAISE EXCEPTION 'Browser roles must not read registry tables directly.';
  END IF;
  IF has_function_privilege('anon','public.get_pedagogical_resource_catalog(integer,integer,jsonb)','EXECUTE') THEN
    RAISE EXCEPTION 'Anonymous users must not execute registry catalogue RPC.';
  END IF;
  IF NOT has_function_privilege('authenticated','public.get_pedagogical_resource_catalog(integer,integer,jsonb)','EXECUTE') THEN
    RAISE EXCEPTION 'Authenticated users must execute registry catalogue RPC.';
  END IF;
END;
$$;

-- Teacher assigned only to class A: mixed family is excluded because it also
-- contains an exercise in class B; class-B and unassigned draft rules stay strict.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
SELECT set_config('request.jwt.claim.role','authenticated',false);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated"}',false);
DO $$
DECLARE v_result jsonb;
BEGIN
  v_result := public.get_pedagogical_resource_catalog(1,100,'{}'::jsonb);
  IF (v_result->>'total')::integer <> 2 THEN
    RAISE EXCEPTION 'Teacher should see only the two families fully within assigned scope; got %',v_result;
  END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(v_result->'items') i
    WHERE i->>'resource_code' IN ('IT-GRAM-SCOPE-A1-001','IT-GRAM-SCOPE-A1-002')
  ) THEN
    RAISE EXCEPTION 'Teacher received a family with an inaccessible class-linked resource.';
  END IF;
  v_result := public.get_pedagogical_resource_catalog(1,100,'{"status":"draft"}'::jsonb);
  IF (v_result->>'total')::integer <> 1 THEN
    RAISE EXCEPTION 'Teacher status filter must return the draft family.';
  END IF;
END;
$$;
RESET ROLE;

-- Student is enrolled in class A. A mixed family is visible because its quiz is
-- accessible, but the inaccessible exercise link and its format must not leak.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
SELECT set_config('request.jwt.claim.role','authenticated',false);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000003","role":"authenticated","email":"student-a@example.test"}',false);
DO $$
DECLARE v_result jsonb; v_mixed jsonb; v_lesson jsonb;
BEGIN
  v_result := public.get_pedagogical_resource_catalog(1,100,'{}'::jsonb);
  IF (v_result->>'total')::integer <> 2 THEN
    RAISE EXCEPTION 'Student should see only the active families with an accessible resource; got %',v_result;
  END IF;
  SELECT item INTO v_mixed FROM jsonb_array_elements(v_result->'items') item
  WHERE item->>'resource_code'='IT-GRAM-SCOPE-A1-001';
  IF v_mixed IS NULL THEN
    RAISE EXCEPTION 'Student should see the family containing the accessible class-A quiz.';
  END IF;
  IF v_mixed->'formats' <> '{"quiz":1}'::jsonb THEN
    RAISE EXCEPTION 'Student format summary leaked an inaccessible exercise: %',v_mixed->'formats';
  END IF;
  IF jsonb_array_length(v_mixed->'resource_links') <> 0 THEN
    RAISE EXCEPTION 'Student response must not expose underlying resource IDs.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(v_result->'items') i
    WHERE i->>'resource_code' IN ('IT-GRAM-SCOPE-A1-002','IT-GRAM-SCOPE-A1-003')
  ) THEN
    RAISE EXCEPTION 'Student received a class-B family or draft family.';
  END IF;
  SELECT item INTO v_lesson FROM jsonb_array_elements(v_result->'items') item
  WHERE item->>'resource_code'='IT-GRAM-SCOPE-A1-004';
  IF v_lesson->'formats' <> '{"lesson":1}'::jsonb THEN
    RAISE EXCEPTION 'Accessible lesson format was not reported.';
  END IF;
END;
$$;
RESET ROLE;

-- Administrator retains global catalogue visibility and staff resource links.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
SELECT set_config('request.jwt.claim.role','authenticated',false);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated"}',false);
DO $$
DECLARE v_result jsonb; v_mixed jsonb;
BEGIN
  v_result := public.get_pedagogical_resource_catalog(1,100,'{}'::jsonb);
  IF (v_result->>'total')::integer <> 4 THEN
    RAISE EXCEPTION 'Administrator should see all four families; got %',v_result;
  END IF;
  SELECT item INTO v_mixed FROM jsonb_array_elements(v_result->'items') item
  WHERE item->>'resource_code'='IT-GRAM-SCOPE-A1-001';
  IF jsonb_array_length(v_mixed->'resource_links') <> 2 THEN
    RAISE EXCEPTION 'Administrator should receive both linked resource references.';
  END IF;
  v_result := public.get_pedagogical_resource_catalog(1,100,'{"class_id":"10000000-0000-0000-0000-000000000002"}'::jsonb);
  IF (v_result->>'total')::integer <> 2 THEN
    RAISE EXCEPTION 'Admin class filter should match both class-B resources.';
  END IF;
END;
$$;
RESET ROLE;
