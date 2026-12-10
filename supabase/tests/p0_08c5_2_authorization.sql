-- P0-08C.5.2 regression tests. Run only against disposable PostgreSQL 16.
-- Retry-grant consumption is owner-scoped and may only set used_at once.

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
SELECT set_config('request.jwt.claim.role','authenticated',false);
SELECT set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-000000000001","email":"ainapercky@gmail.com","role":"authenticated"}',false);
SELECT public.admin_set_staff_role('00000000-0000-0000-0000-000000000002','teacher');
SELECT public.admin_set_staff_role('00000000-0000-0000-0000-000000000003','teacher');
SELECT public.admin_set_teacher_class_assignment(
  '00000000-0000-0000-0000-000000000002',
  '10000000-0000-0000-0000-000000000001',true
);
SELECT public.admin_set_teacher_class_assignment(
  '00000000-0000-0000-0000-000000000003',
  '10000000-0000-0000-0000-000000000002',true
);
RESET ROLE;

-- Test-only SECURITY DEFINER entry points simulate the write paths used by
-- privileged RPCs. The production triggers must still enforce class scope.
CREATE OR REPLACE FUNCTION public.test_insert_quiz_launch(p_quiz_id text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.quiz_launches(quiz_id,status)
  VALUES (p_quiz_id,'launched');
END;
$$;
CREATE OR REPLACE FUNCTION public.test_insert_quiz_submission(p_quiz_id text,p_student_id text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
BEGIN
  INSERT INTO public.quiz_submissions(id,quiz_id,student_id)
  VALUES ('test_' || gen_random_uuid()::text,p_quiz_id,p_student_id);
END;
$function$;
CREATE OR REPLACE FUNCTION public.test_consume_quiz_retry_grant(p_quiz_id text,p_student_id text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
BEGIN
  UPDATE public.quiz_retry_grants SET used_at = clock_timestamp()
  WHERE quiz_id = p_quiz_id AND student_id = p_student_id AND used_at IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'Retry grant fixture not found for student %', p_student_id; END IF;
END;
$function$;
REVOKE ALL ON FUNCTION public.test_insert_quiz_launch(text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.test_insert_quiz_submission(text,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.test_consume_quiz_retry_grant(text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.test_insert_quiz_launch(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.test_insert_quiz_submission(text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.test_consume_quiz_retry_grant(text,text) TO authenticated;

-- Teacher A is assigned only to class A. user_metadata cannot promote them.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
SELECT set_config('request.jwt.claim.role','authenticated',false);
SELECT set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-000000000002","email":"teacher-a@example.test","role":"authenticated","user_metadata":{"role":"admin"}}',false);
DO $$
DECLARE v_count integer;
BEGIN
  IF NOT public.quiz_is_teacher() OR NOT private.is_staff() THEN
    RAISE EXCEPTION 'Teacher identity helper must recognize the assigned teacher.';
  END IF;
  IF private.is_admin() THEN
    RAISE EXCEPTION 'Forged user_metadata must not grant administrator rights.';
  END IF;
  IF NOT private.can_manage_quiz('quiz-a') THEN
    RAISE EXCEPTION 'Teacher A should manage quiz A.';
  END IF;
  IF private.can_manage_quiz('quiz-ab')
     OR private.can_manage_quiz('quiz-b')
     OR private.can_manage_quiz('quiz-malformed') THEN
    RAISE EXCEPTION 'Teacher A must not manage multi-class, B-only or malformed-class quizzes.';
  END IF;
  IF private.can_manage_quiz_class('quiz-ab','10000000-0000-0000-0000-000000000001') THEN
    RAISE EXCEPTION 'Class-specific retry must still require the complete quiz scope.';
  END IF;
END;
$$;

DO $$
DECLARE v_count integer;
BEGIN
  SELECT count(*) INTO v_count FROM public.quizzes;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Teacher A should read exactly quiz A; saw %',v_count;
  END IF;
  SELECT count(*) INTO v_count FROM public.quiz_submissions;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Teacher A should read only quiz A submissions; saw %',v_count;
  END IF;
  SELECT count(*) INTO v_count FROM public.quiz_attempts;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Teacher A should read only quiz A attempts; saw %',v_count;
  END IF;
  SELECT count(*) INTO v_count FROM public.quiz_participants;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Teacher A should read only quiz A participants; saw %',v_count;
  END IF;
  SELECT count(*) INTO v_count FROM public.quiz_launches;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Teacher A should read only quiz A launches; saw %',v_count;
  END IF;
  SELECT count(*) INTO v_count FROM public.quiz_retry_grants;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Teacher A should read only quiz A retry grants; saw %',v_count;
  END IF;

  UPDATE public.quizzes SET title='Illicit edit'
  WHERE id='quiz-ab';
  GET DIAGNOSTICS v_count = ROW_COUNT;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'Teacher A must not update quiz A+B.';
  END IF;
END;
$$;

-- A teacher may create a quiz for assigned classes, but cannot add an
-- unassigned class or expand an existing quiz beyond their complete scope.
INSERT INTO public.quizzes(id,class_id,class_ids,title,status)
VALUES (
  'quiz-a-created',
  '10000000-0000-0000-0000-000000000001',
  ARRAY['10000000-0000-0000-0000-000000000001'],
  'Quiz created by teacher A',
  'draft'
);

DO $$
BEGIN
  BEGIN
    INSERT INTO public.quizzes(id,class_id,class_ids,title,status)
    VALUES (
      'quiz-ab-denied',
      '10000000-0000-0000-0000-000000000001',
      ARRAY['10000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000002'],
      'Quiz A+B denied',
      'draft'
    );
    RAISE EXCEPTION 'Teacher A unexpectedly created a multi-class quiz.';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;

  BEGIN
    UPDATE public.quizzes
    SET class_ids=ARRAY['10000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000002']
    WHERE id='quiz-a';
    RAISE EXCEPTION 'Teacher A unexpectedly expanded quiz A to class B.';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;

  BEGIN
    PERFORM public.test_insert_quiz_launch('quiz-b');
    RAISE EXCEPTION 'Teacher A unexpectedly launched quiz B through a SECURITY DEFINER write path.';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;

  BEGIN
    PERFORM public.grant_quiz_retry(
      'quiz-ab'::text,'20000000-0000-0000-0000-000000000002'::text,'Unauthorized retry'::text,
      '30000000-0000-0000-0000-000000000002'::uuid
    );
    RAISE EXCEPTION 'Teacher A unexpectedly read/reused an existing retry grant for quiz A+B.';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;

  BEGIN
    PERFORM public.grant_quiz_retry_for_class(
      'quiz-ab','10000000-0000-0000-0000-000000000001','Unauthorized class retry',1
    );
    RAISE EXCEPTION 'Teacher A unexpectedly granted retry for one class of a multi-class quiz.';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;

  BEGIN
    PERFORM public.grant_quiz_retry(
      'quiz-ab'::text,'[]'::jsonb,'Unauthorized empty retry batch'::text,1
    );
    RAISE EXCEPTION 'Teacher A unexpectedly called empty retry batch for quiz A+B.';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;
END;
$$;

-- Valid class-scoped retry is still available and keeps the existing lifecycle.
SELECT public.grant_quiz_retry(
  'quiz-a'::text,'20000000-0000-0000-0000-000000000003'::text,'Second chance for A2'::text,
  '30000000-0000-0000-0000-000000000001'::uuid
);

-- Trigger guards still run inside SECURITY DEFINER; the staff identity alone is
-- never enough to write across class boundaries.
DO $$
BEGIN
  PERFORM public.test_insert_quiz_launch('quiz-a');
  BEGIN
    PERFORM public.test_insert_quiz_submission(
      'quiz-b','20000000-0000-0000-0000-000000000002'
    );
    RAISE EXCEPTION 'Teacher A unexpectedly wrote a submission for quiz B.';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;
END;
$$;
RESET ROLE;

-- Prepare a retry grant owned by student A for the guarded consumption test.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
SELECT set_config('request.jwt.claim.role','authenticated',false);
SELECT set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-000000000001","email":"ainapercky@gmail.com","role":"authenticated"}',false);
SELECT public.grant_quiz_retry(
  'quiz-a'::text,'20000000-0000-0000-0000-000000000001'::text,'Regression: consume own retry'::text,
  '30000000-0000-0000-0000-000000000001'::uuid
);
RESET ROLE;

-- Students can read their own rows, but cannot impersonate another student in
-- a SECURITY DEFINER submission path.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000004',false);
SELECT set_config('request.jwt.claim.role','authenticated',false);
SELECT set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-000000000004","email":"student-a@example.test","role":"authenticated"}',false);
DO $$
DECLARE v_count integer;
BEGIN
  IF public.quiz_is_teacher() OR private.is_staff() THEN
    RAISE EXCEPTION 'Student must not be classified as staff.';
  END IF;
  IF public.quiz_current_student_id() <> '20000000-0000-0000-0000-000000000001' THEN
    RAISE EXCEPTION 'Student identity resolution failed.';
  END IF;

  SELECT count(*) INTO v_count FROM public.quiz_submissions;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Student A should see only their own quiz submission; saw %',v_count;
  END IF;
  SELECT count(*) INTO v_count FROM public.quiz_attempts;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Student A should see only their own quiz attempt; saw %',v_count;
  END IF;
  SELECT count(*) INTO v_count FROM public.quiz_participants;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Student A should see only their own participant row; saw %',v_count;
  END IF;
  SELECT count(*) INTO v_count FROM public.quiz_launches;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Student A should see only their own launch; saw %',v_count;
  END IF;
  SELECT count(*) INTO v_count FROM public.quiz_retry_grants;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Student A should see only their own retry grant; saw %',v_count;
  END IF;

  PERFORM public.test_insert_quiz_submission(
    'quiz-a','20000000-0000-0000-0000-000000000001'
  );
  BEGIN
    PERFORM public.test_insert_quiz_submission(
      'quiz-a','20000000-0000-0000-0000-000000000002'
    );
    RAISE EXCEPTION 'Student A unexpectedly submitted as student B.';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;
  IF jsonb_array_length(public.get_student_quiz_catalog()) = 0 THEN
    RAISE EXCEPTION 'Student A should still receive the student quiz catalogue.';
  END IF;

  -- The strict-presence submission RPC consumes this student's retry grant.
  PERFORM public.test_consume_quiz_retry_grant('quiz-a',
    '20000000-0000-0000-0000-000000000001');
  BEGIN
    PERFORM public.test_consume_quiz_retry_grant('quiz-a',
      '20000000-0000-0000-0000-000000000003');
    RAISE EXCEPTION 'Student A unexpectedly consumed another student retry grant.';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;
END;
$$;
RESET ROLE;

-- Revoking class A removes all teacher quiz/result access immediately.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
SELECT set_config('request.jwt.claim.role','authenticated',false);
SELECT set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-000000000001","email":"ainapercky@gmail.com","role":"authenticated"}',false);
SELECT public.admin_set_teacher_class_assignment(
  '00000000-0000-0000-0000-000000000002',
  '10000000-0000-0000-0000-000000000001',false
);
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
SELECT set_config('request.jwt.claim.role','authenticated',false);
SELECT set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-000000000002","email":"teacher-a@example.test","role":"authenticated"}',false);
DO $$
DECLARE v_count integer;
BEGIN
  IF private.can_manage_quiz('quiz-a') THEN
    RAISE EXCEPTION 'Revoked assignment must immediately remove quiz management.';
  END IF;
  SELECT count(*) INTO v_count FROM public.quizzes;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'Revoked teacher must not read quiz rows; saw %',v_count;
  END IF;
  SELECT count(*) INTO v_count FROM public.quiz_submissions;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'Revoked teacher must not read quiz submissions; saw %',v_count;
  END IF;
  BEGIN
    PERFORM public.test_insert_quiz_launch('quiz-a');
    RAISE EXCEPTION 'Revoked teacher unexpectedly wrote a quiz launch.';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;
END;
$$;
RESET ROLE;

-- Administrator remains global, including malformed legacy class references.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
SELECT set_config('request.jwt.claim.role','authenticated',false);
SELECT set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-000000000001","email":"ainapercky@gmail.com","role":"authenticated"}',false);
DO $$
DECLARE v_count integer;
BEGIN
  IF NOT private.can_manage_quiz('quiz-ab')
     OR NOT private.can_manage_quiz('quiz-malformed') THEN
    RAISE EXCEPTION 'Administrator must retain global access to every quiz.';
  END IF;
  SELECT count(*) INTO v_count FROM public.quizzes;
  IF v_count <> 5 THEN
    RAISE EXCEPTION 'Administrator should see every quiz; saw %',v_count;
  END IF;
END;
$$;
RESET ROLE;

-- P0-08C.5.2 addendum: save_quiz_definition RPC authorization & privilege checks.
DO $$
BEGIN
  IF has_function_privilege('anon', 'public.save_quiz_definition(jsonb)', 'EXECUTE') THEN
    RAISE EXCEPTION 'Anonymous role must not execute public.save_quiz_definition(jsonb).';
  END IF;
  IF NOT has_function_privilege('authenticated', 'public.save_quiz_definition(jsonb)', 'EXECUTE') THEN
    RAISE EXCEPTION 'Authenticated role must execute public.save_quiz_definition(jsonb).';
  END IF;
END;
$$;

-- Primary admin creates & updates a multi-class quiz via save_quiz_definition,
-- then promotes another user to admin without the legacy email.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
SELECT set_config('request.jwt.claim.role','authenticated',false);
SELECT set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-000000000001","email":"ainapercky@gmail.com","role":"authenticated"}',false);
DO $$
DECLARE v_saved jsonb;
BEGIN
  v_saved := public.save_quiz_definition(jsonb_build_object(
    'id', 'quiz-admin-rpc',
    'class_id', '10000000-0000-0000-0000-000000000001',
    'class_ids', jsonb_build_array('10000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002'),
    'title', 'Verbi riflessivi – Vocabolario medio',
    'category', 'Vocabolario',
    'level', 'B1',
    'status', 'draft',
    'questions', '[]'::jsonb,
    'total_points', 20
  ));
  IF v_saved ->> 'id' <> 'quiz-admin-rpc' THEN
    RAISE EXCEPTION 'save_quiz_definition did not return saved admin quiz.';
  END IF;
END;
$$;
SELECT public.admin_set_staff_role('00000000-0000-0000-0000-000000000003', 'admin');
SELECT public.admin_set_teacher_class_assignment(
  '00000000-0000-0000-0000-000000000002',
  '10000000-0000-0000-0000-000000000001', true
);
RESET ROLE;

-- Promoted non-legacy admin succeeds on save_quiz_definition across all classes.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
SELECT set_config('request.jwt.claim.role','authenticated',false);
SELECT set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-000000000003","email":"teacher-b@example.test","role":"authenticated"}',false);
DO $$
DECLARE v_saved jsonb;
BEGIN
  v_saved := public.save_quiz_definition(jsonb_build_object(
    'id', 'quiz-promoted-admin-rpc',
    'class_id', '10000000-0000-0000-0000-000000000001',
    'class_ids', jsonb_build_array('10000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002'),
    'title', 'Promoted admin quiz',
    'status', 'draft',
    'questions', '[]'::jsonb,
    'total_points', 20
  ));
  IF v_saved ->> 'id' <> 'quiz-promoted-admin-rpc' THEN
    RAISE EXCEPTION 'Promoted admin failed to save quiz via save_quiz_definition.';
  END IF;
END;
$$;
RESET ROLE;

-- Teacher A may use save_quiz_definition for class A, but not for class B.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
SELECT set_config('request.jwt.claim.role','authenticated',false);
SELECT set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-000000000002","email":"teacher-a@example.test","role":"authenticated"}',false);
DO $$
DECLARE v_saved jsonb;
BEGIN
  v_saved := public.save_quiz_definition(jsonb_build_object(
    'id', 'quiz-teacher-rpc',
    'class_id', '10000000-0000-0000-0000-000000000001',
    'class_ids', jsonb_build_array('10000000-0000-0000-0000-000000000001'),
    'title', 'Teacher A RPC quiz',
    'status', 'draft',
    'questions', '[]'::jsonb,
    'total_points', 20
  ));
  IF v_saved ->> 'id' <> 'quiz-teacher-rpc' THEN
    RAISE EXCEPTION 'Assigned teacher failed to save class A quiz via save_quiz_definition.';
  END IF;

  BEGIN
    PERFORM public.save_quiz_definition(jsonb_build_object(
      'id', 'quiz-teacher-rpc-denied',
      'class_id', '10000000-0000-0000-0000-000000000002',
      'class_ids', jsonb_build_array('10000000-0000-0000-0000-000000000002'),
      'title', 'Unauthorized class B quiz',
      'status', 'draft',
      'questions', '[]'::jsonb,
      'total_points', 20
    ));
    RAISE EXCEPTION 'Teacher A unexpectedly saved a class B quiz via save_quiz_definition.';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;

  BEGIN
    PERFORM public.save_quiz_definition(jsonb_build_object(
      'id', 'quiz-b',
      'class_id', '10000000-0000-0000-0000-000000000001',
      'class_ids', jsonb_build_array('10000000-0000-0000-0000-000000000001'),
      'title', 'Attempted hijack of quiz-b',
      'status', 'draft',
      'questions', '[]'::jsonb,
      'total_points', 20
    ));
    RAISE EXCEPTION 'Teacher A unexpectedly overwrote quiz-b via save_quiz_definition.';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;
END;
$$;
RESET ROLE;

-- Student is always rejected by save_quiz_definition.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000004',false);
SELECT set_config('request.jwt.claim.role','authenticated',false);
SELECT set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-000000000004","email":"student-a@example.test","role":"authenticated"}',false);
DO $$
BEGIN
  BEGIN
    PERFORM public.save_quiz_definition(jsonb_build_object(
      'id', 'quiz-student-denied',
      'class_id', '10000000-0000-0000-0000-000000000001',
      'class_ids', jsonb_build_array('10000000-0000-0000-0000-000000000001'),
      'title', 'Student quiz denied',
      'status', 'draft',
      'questions', '[]'::jsonb,
      'total_points', 20
    ));
    RAISE EXCEPTION 'Student unexpectedly created a quiz via save_quiz_definition.';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;
END;
$$;
RESET ROLE;

