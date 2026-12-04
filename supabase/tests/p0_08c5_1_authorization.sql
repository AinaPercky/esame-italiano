-- P0-08C.5.1 authorization regression tests. Disposable PostgreSQL only.

-- Provision two teachers, but assign each to only one class.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', false);
SELECT set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-000000000001","email":"ainapercky@gmail.com"}', false);
SELECT public.admin_set_staff_role('00000000-0000-0000-0000-000000000002', 'teacher');
SELECT public.admin_set_staff_role('00000000-0000-0000-0000-000000000003', 'teacher');
SELECT public.admin_set_teacher_class_assignment(
  '00000000-0000-0000-0000-000000000002',
  '10000000-0000-0000-0000-000000000001', true
);
SELECT public.admin_set_teacher_class_assignment(
  '00000000-0000-0000-0000-000000000003',
  '10000000-0000-0000-0000-000000000002', true
);
RESET ROLE;

-- Add a second active enrollment for student A. students.class_id remains A.
INSERT INTO public.class_enrollments(student_id, class_id, status, source)
VALUES (
  '20000000-0000-0000-0000-000000000001',
  '10000000-0000-0000-0000-000000000002',
  'active',
  'admin'
);

-- Fixture exercises: A-only, A+B, and B-only.
INSERT INTO public.exercises(id, title, description, category, level, status, created_by)
VALUES
  ('30000000-0000-0000-0000-000000000001', 'Exercise A', NULL, 'Grammaire', 'A1', 'published',
   '00000000-0000-0000-0000-000000000001'),
  ('30000000-0000-0000-0000-000000000002', 'Exercise A+B', NULL, 'Grammaire', 'A1', 'published',
   '00000000-0000-0000-0000-000000000001'),
  ('30000000-0000-0000-0000-000000000003', 'Exercise B', NULL, 'Grammaire', 'A1', 'published',
   '00000000-0000-0000-0000-000000000001');

INSERT INTO public.exercise_versions(id, exercise_id, version_number, content, created_by)
VALUES
  ('40000000-0000-0000-0000-000000000001',
   '30000000-0000-0000-0000-000000000001', 1,
   '{"questions":[{"id":"q1","type":"qcm","question":"Uno?","options":["uno","due"],"correct_answer":"uno","points":1,"time_limit_seconds":60}]}',
   '00000000-0000-0000-0000-000000000001'),
  ('40000000-0000-0000-0000-000000000002',
   '30000000-0000-0000-0000-000000000002', 1,
   '{"questions":[{"id":"q1","type":"qcm","question":"Due?","options":["uno","due"],"correct_answer":"due","points":1,"time_limit_seconds":60}]}',
   '00000000-0000-0000-0000-000000000001'),
  ('40000000-0000-0000-0000-000000000003',
   '30000000-0000-0000-0000-000000000003', 1,
   '{"questions":[{"id":"q1","type":"qcm","question":"Tre?","options":["tre","quattro"],"correct_answer":"tre","points":1,"time_limit_seconds":60}]}',
   '00000000-0000-0000-0000-000000000001');

UPDATE public.exercises SET current_version_id = CASE id
  WHEN '30000000-0000-0000-0000-000000000001' THEN '40000000-0000-0000-0000-000000000001'::uuid
  WHEN '30000000-0000-0000-0000-000000000002' THEN '40000000-0000-0000-0000-000000000002'::uuid
  ELSE '40000000-0000-0000-0000-000000000003'::uuid
END;

INSERT INTO public.exercise_class_assignments(exercise_id, class_id) VALUES
  ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001'),
  ('30000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001'),
  ('30000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000002'),
  ('30000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000002');

INSERT INTO public.exercise_attempts(
  id, exercise_id, version_id, student_id, question_order, option_orders,
  current_question_index, current_question_started_at, current_question_deadline_at,
  max_score, score, status
) VALUES
  ('50000000-0000-0000-0000-000000000001',
   '30000000-0000-0000-0000-000000000001',
   '40000000-0000-0000-0000-000000000001',
   '20000000-0000-0000-0000-000000000001',
   '["q1"]', '{"q1":["uno","due"]}', 0, now(), now() + interval '60 seconds', 1, 1, 'completed'),
  ('50000000-0000-0000-0000-000000000002',
   '30000000-0000-0000-0000-000000000002',
   '40000000-0000-0000-0000-000000000002',
   '20000000-0000-0000-0000-000000000002',
   '["q1"]', '{"q1":["uno","due"]}', 0, now(), now() + interval '60 seconds', 1, 0, 'completed');

-- Correct the deliberately explicit fixture id in one place to avoid relying on inferred identifiers.
UPDATE public.exercise_attempts
SET exercise_id = '30000000-0000-0000-0000-000000000002'
WHERE id = '50000000-0000-0000-0000-000000000002';

INSERT INTO public.exercise_answers(
  id, attempt_id, question_id, answer, is_correct, points_awarded, max_points
) VALUES
  ('60000000-0000-0000-0000-000000000001',
   '50000000-0000-0000-0000-000000000001', 'q1', '"uno"', true, 1, 1),
  ('60000000-0000-0000-0000-000000000002',
   '50000000-0000-0000-0000-000000000002', 'q1', '"due"', true, 1, 1);

-- Teacher A can access A-only resources, but not B-only or A+B resources.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', false);
SELECT set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-000000000002","email":"teacher-a@example.test","user_metadata":{"role":"admin"}}', false);
DO $$
BEGIN
  IF NOT private.can_manage_exercise('30000000-0000-0000-0000-000000000001') THEN
    RAISE EXCEPTION 'Teacher A should manage exercise A';
  END IF;
  IF private.can_manage_exercise('30000000-0000-0000-0000-000000000002')
     OR private.can_manage_exercise('30000000-0000-0000-0000-000000000003') THEN
    RAISE EXCEPTION 'Teacher A must not manage multi-class or B-only exercises';
  END IF;
  IF private.can_manage_all_classes(ARRAY[
    '10000000-0000-0000-0000-000000000001'::uuid,
    '10000000-0000-0000-0000-000000000002'::uuid
  ]) THEN
    RAISE EXCEPTION 'Teacher A must not manage a set containing class B';
  END IF;
  IF private.is_admin() THEN
    RAISE EXCEPTION 'Forged user_metadata must not grant administrator access';
  END IF;
END;
$$;

DO $$
DECLARE v_count integer;
BEGIN
  SELECT count(*) INTO v_count FROM public.exercises;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Teacher A should see only one managed exercise; saw %', v_count;
  END IF;
  SELECT count(*) INTO v_count FROM public.exercise_attempts;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Teacher A should see only one scoped attempt; saw %', v_count;
  END IF;
  SELECT count(*) INTO v_count FROM public.exercise_answers;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Teacher A should see only one scoped answer; saw %', v_count;
  END IF;
  SELECT count(*) INTO v_count FROM public.class_enrollments;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Teacher A should see only the enrollment in class A; saw %', v_count;
  END IF;
  UPDATE public.classes
  SET name = 'Unauthorized rename'
  WHERE id = '10000000-0000-0000-0000-000000000002';
  GET DIAGNOSTICS v_count = ROW_COUNT;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'Teacher A must not update class B';
  END IF;
END;
$$;

DO $$
BEGIN
  PERFORM public.get_teacher_exercise_attempts('30000000-0000-0000-0000-000000000001');
  BEGIN
    PERFORM public.get_teacher_exercise_attempts('30000000-0000-0000-0000-000000000002');
    RAISE EXCEPTION 'Teacher A unexpectedly read multi-class exercise results';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;
  BEGIN
    PERFORM public.save_exercise_definition(
      '30000000-0000-0000-0000-000000000002',
      '{"title":"Illicit edit","status":"published"}',
      '{"questions":[{"id":"q2","type":"qcm","time_limit_seconds":60,"points":1}]}',
      ARRAY['10000000-0000-0000-0000-000000000001'::uuid]
    );
    RAISE EXCEPTION 'Teacher A unexpectedly edited an exercise assigned to class B too';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;
  BEGIN
    PERFORM public.exercise_question_for_student('50000000-0000-0000-0000-000000000002');
    RAISE EXCEPTION 'Teacher A unexpectedly inspected an unassigned attempt';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;
  BEGIN
    PERFORM public.submit_exercise_answer(
      '50000000-0000-0000-0000-000000000001',
      '"unauthorized"'
    );
    RAISE EXCEPTION 'Teacher A unexpectedly submitted an answer as a student';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;
END;
$$;
RESET ROLE;

-- Student A has two active class enrollments, although students.class_id still points to A.
-- Their catalogue and attempt creation must include B-only content they are enrolled in.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000004', false);
SELECT set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-000000000004","email":"student-a@example.test"}', false);
DO $$
DECLARE v_catalogue jsonb;
BEGIN
  v_catalogue := public.list_student_exercises();
  IF NOT (v_catalogue @> '[{"id":"30000000-0000-0000-0000-000000000003"}]'::jsonb) THEN
    RAISE EXCEPTION 'Student A catalogue must include B-only exercise via active multi-class enrollment';
  END IF;
  IF NOT (v_catalogue @> '[{"id":"30000000-0000-0000-0000-000000000002"}]'::jsonb) THEN
    RAISE EXCEPTION 'Student A catalogue must include multi-class exercise';
  END IF;
END;
$$;
SELECT public.start_exercise_attempt('30000000-0000-0000-0000-000000000003');
DO $$
DECLARE v_count integer;
BEGIN
  SELECT count(*) INTO v_count FROM public.exercise_attempts;
  IF v_count <> 2 THEN
    RAISE EXCEPTION 'Student A must see only their own two attempts; saw %', v_count;
  END IF;
  SELECT count(*) INTO v_count FROM public.exercise_answers;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Student A must read only their own answer; saw %', v_count;
  END IF;
END;
$$;
RESET ROLE;

-- Revocation immediately removes teacher access; student attempt history remains.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', false);
SELECT set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-000000000001","email":"ainapercky@gmail.com"}', false);
SELECT public.admin_set_teacher_class_assignment(
  '00000000-0000-0000-0000-000000000002',
  '10000000-0000-0000-0000-000000000001',
  false
);
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', false);
SELECT set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-000000000002","email":"teacher-a@example.test"}', false);
DO $$
DECLARE v_count integer;
BEGIN
  IF private.can_manage_exercise('30000000-0000-0000-0000-000000000001') THEN
    RAISE EXCEPTION 'Revoked assignment must immediately remove exercise access';
  END IF;
  SELECT count(*) INTO v_count FROM public.exercise_attempts;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'Revoked teacher must not see exercise attempt history';
  END IF;
END;
$$;
RESET ROLE;

-- Administrator retains global management, including multi-class and unassigned exercises.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', false);
SELECT set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-000000000001","email":"ainapercky@gmail.com"}', false);
DO $$
BEGIN
  IF NOT private.can_manage_exercise('30000000-0000-0000-0000-000000000002') THEN
    RAISE EXCEPTION 'Administrator must retain global exercise access';
  END IF;
END;
$$;
RESET ROLE;
