-- P0-08C.7.3 write RPC tests; disposable PostgreSQL only.
DO $$
DECLARE v_topic uuid;
BEGIN
  INSERT INTO public.pedagogical_topics(language_code,domain_code,topic_code,label)
  VALUES ('it','GRAM','WRITE','Write test')
  RETURNING id INTO v_topic;
  PERFORM set_config('p0_08c7_3.topic_id',v_topic::text,false);
  INSERT INTO public.pedagogical_tags(slug,label) VALUES
    ('test-write','Test write'),('test-second','Second tag');
  INSERT INTO public.quizzes(id,is_public,public_id,status,class_id,class_ids) VALUES
    ('quiz-class-a-second',false,NULL,'launched','10000000-0000-0000-0000-000000000001',
      ARRAY['10000000-0000-0000-0000-000000000001']);
END;
$$;

-- Teacher may create a family only with resources fully inside assigned classes.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
SELECT set_config('request.jwt.claim.role','authenticated',false);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated"}',false);
DO $$
DECLARE v_topic uuid; v_id uuid; v_result jsonb; v_item jsonb;
BEGIN
  v_topic := current_setting('p0_08c7_3.topic_id')::uuid;
  v_id := public.save_pedagogical_resource(
    NULL,'Famille professeur','it','GRAM',v_topic,'A1','D1','RECOGNIZE','draft',
    '{"quiz_ids":["quiz-class-a-second"]}'::jsonb,ARRAY['test-write']
  );
  v_result := public.get_pedagogical_resource_catalog(1,100,'{"search":"Famille professeur"}'::jsonb);
  SELECT item INTO v_item FROM jsonb_array_elements(v_result->'items') item;
  IF v_item IS NULL OR NOT EXISTS (
    SELECT 1 FROM jsonb_array_elements(v_item->'resource_links') link
    WHERE link->>'id'='quiz-class-a-second'
  ) THEN
    RAISE EXCEPTION 'Teacher-created family did not retain its quiz link.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM jsonb_array_elements(v_item->'tags') tag
    WHERE tag->>'slug'='test-write'
  ) THEN
    RAISE EXCEPTION 'Teacher-created family did not retain its tag.';
  END IF;

  -- Metadata-only update (NULL links/tags) must preserve existing associations.
  PERFORM public.save_pedagogical_resource(
    v_id,'Famille professeur modifiée','it','GRAM',v_topic,'A1','D2','APPLY','active',NULL,NULL
  );
  v_result := public.get_pedagogical_resource_catalog(1,100,'{"search":"Famille professeur modifiée"}'::jsonb);
  SELECT item INTO v_item FROM jsonb_array_elements(v_result->'items') item;
  IF v_item IS NULL OR NOT EXISTS (
    SELECT 1 FROM jsonb_array_elements(v_item->'resource_links') link
    WHERE link->>'id'='quiz-class-a-second'
  ) OR NOT EXISTS (
    SELECT 1 FROM jsonb_array_elements(v_item->'tags') tag
    WHERE tag->>'slug'='test-write'
  ) THEN
    RAISE EXCEPTION 'Metadata-only update unexpectedly replaced links or tags.';
  END IF;

  -- An out-of-scope class is rejected atomically.
  BEGIN
    PERFORM public.save_pedagogical_resource(
      NULL,'Famille interdite','it','GRAM',v_topic,'A1','D1','RECOGNIZE','draft',
      '{"quiz_ids":["quiz-class-b"]}'::jsonb,ARRAY[]::text[]
    );
    RAISE EXCEPTION 'Teacher unexpectedly created a family linked to class B.';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END;
$$;
RESET ROLE;

-- Student cannot use the staff write RPC even though it is executable by
-- authenticated users as a group.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
SELECT set_config('request.jwt.claim.role','authenticated',false);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000003","role":"authenticated","email":"student-a@example.test"}',false);
DO $$
DECLARE v_topic uuid;
BEGIN
  v_topic := current_setting('p0_08c7_3.topic_id')::uuid;
  BEGIN
    PERFORM public.save_pedagogical_resource(
      NULL,'Tentative étudiant','it','GRAM',v_topic,'A1','D1','RECOGNIZE','draft',
      '{"quiz_ids":["quiz-class-a-second"]}'::jsonb,ARRAY[]::text[]
    );
    RAISE EXCEPTION 'Student unexpectedly wrote to the registry.';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END;
$$;
RESET ROLE;

-- Administrator retains global rights, including creation of an unlinked family.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
SELECT set_config('request.jwt.claim.role','authenticated',false);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated"}',false);
DO $$
DECLARE v_topic uuid; v_id uuid; v_result jsonb; v_item jsonb;
BEGIN
  v_topic := current_setting('p0_08c7_3.topic_id')::uuid;
  v_id := public.save_pedagogical_resource(
    NULL,'Famille administrateur','it','GRAM',v_topic,NULL,NULL,NULL,'draft',
    '{}'::jsonb,ARRAY[]::text[]
  );
  v_result := public.get_pedagogical_resource_catalog(1,100,'{"search":"Famille administrateur"}'::jsonb);
  SELECT item INTO v_item FROM jsonb_array_elements(v_result->'items') item;
  IF v_item IS NULL OR v_item->>'resource_code' IS DISTINCT FROM 'IT-GRAM-WRITE-NC-001' THEN
    RAISE EXCEPTION 'Administrator family creation or NC code generation failed.';
  END IF;
END;
$$;
RESET ROLE;

-- The RPC never edits underlying module rows.
DO $$
BEGIN
  IF (SELECT count(*) FROM public.quizzes) <> 4 THEN
    RAISE EXCEPTION 'Registry writes unexpectedly changed quiz rows.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.quizzes
    WHERE id='quiz-class-a-second' AND class_id='10000000-0000-0000-0000-000000000001'
  ) THEN
    RAISE EXCEPTION 'Registry write unexpectedly changed the source quiz.';
  END IF;
END;
$$;
