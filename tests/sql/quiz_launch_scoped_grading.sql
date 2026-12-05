-- Integration test for P0-08C.8.19. Runs only in a disposable PostgreSQL database.
\set ON_ERROR_STOP on
BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
END $$;
CREATE SCHEMA IF NOT EXISTS auth;
GRANT USAGE ON SCHEMA auth TO authenticated;

CREATE OR REPLACE FUNCTION auth.uid()
RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT '00000000-0000-0000-0000-000000000001'::uuid $$;
GRANT EXECUTE ON FUNCTION auth.uid() TO authenticated;

CREATE TABLE public.quizzes (
  id text PRIMARY KEY,
  class_id text NOT NULL,
  class_ids text[],
  title text NOT NULL,
  status text NOT NULL,
  is_public boolean DEFAULT false,
  attendance_mode text NOT NULL DEFAULT 'strict_presence',
  questions jsonb NOT NULL,
  total_points numeric NOT NULL
);
CREATE TABLE public.classes (id text PRIMARY KEY, name text NOT NULL);
CREATE TABLE public.students (id uuid PRIMARY KEY, class_id text);
CREATE TABLE public.class_enrollments (
  student_id uuid NOT NULL, class_id text NOT NULL, status text NOT NULL
);
CREATE TABLE public.quiz_launches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quiz_id text NOT NULL,
  launched_at timestamptz NOT NULL DEFAULT now(),
  closed_at timestamptz,
  status text NOT NULL DEFAULT 'launched',
  questions_snapshot jsonb
);
CREATE TABLE public.quiz_participants (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  quiz_id text NOT NULL,
  student_id text NOT NULL,
  launch_id uuid,
  class_id text,
  presence_status text NOT NULL,
  presence_confirmed_at timestamptz,
  presence_deadline_at timestamptz,
  attendance_locked_at timestamptz,
  final_status text,
  final_score numeric,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (quiz_id, student_id),
  UNIQUE (launch_id, student_id)
);
CREATE TABLE public.quiz_retry_grants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quiz_id text NOT NULL,
  student_id text NOT NULL,
  launch_id uuid,
  used_at timestamptz,
  revoked_at timestamptz,
  expires_at timestamptz,
  used_attempts integer NOT NULL DEFAULT 0,
  max_attempts integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.quiz_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quiz_id text NOT NULL,
  launch_id uuid,
  participant_id uuid,
  student_id text NOT NULL,
  attempt_number integer NOT NULL,
  answers jsonb NOT NULL DEFAULT '{}'::jsonb,
  score numeric NOT NULL DEFAULT 0,
  max_score numeric NOT NULL DEFAULT 20,
  score_20 numeric NOT NULL DEFAULT 0,
  status text NOT NULL,
  feedback jsonb NOT NULL DEFAULT '{}'::jsonb,
  started_at timestamptz NOT NULL DEFAULT now(),
  submitted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (quiz_id, student_id, attempt_number)
);
CREATE TABLE public.quiz_submissions (
  id text PRIMARY KEY,
  quiz_id text NOT NULL,
  quiz_title text NOT NULL,
  student_id text NOT NULL,
  student_name text NOT NULL,
  student_number text,
  class_id text NOT NULL,
  class_name text,
  started_at timestamptz NOT NULL DEFAULT now(),
  submitted_at timestamptz,
  answers jsonb NOT NULL DEFAULT '{}'::jsonb,
  score numeric NOT NULL DEFAULT 0,
  max_score numeric NOT NULL DEFAULT 20,
  score_20 numeric NOT NULL DEFAULT 0,
  status text NOT NULL,
  feedback jsonb NOT NULL DEFAULT '{}'::jsonb,
  date date NOT NULL DEFAULT current_date,
  attempt_number integer NOT NULL,
  launch_id uuid,
  attendance_status text NOT NULL DEFAULT 'unknown',
  retry_grant_id uuid,
  is_counted boolean NOT NULL DEFAULT true,
  questions_snapshot jsonb,
  UNIQUE (quiz_id, student_id, attempt_number)
);

CREATE OR REPLACE FUNCTION public.quiz_current_student_id()
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public
AS $$ SELECT '00000000-0000-0000-0000-000000000001'::text $$;
CREATE OR REPLACE FUNCTION public.quiz_is_teacher()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public
AS $$ SELECT false $$;
CREATE OR REPLACE FUNCTION public.quiz_grade_question(q jsonb, answer text)
RETURNS jsonb LANGUAGE sql IMMUTABLE
AS $$
  SELECT jsonb_build_object(
    'correct', coalesce(answer = q->>'correct_answer', false),
    'points', CASE WHEN answer = q->>'correct_answer' THEN coalesce((q->>'points')::numeric, 1) ELSE 0 END,
    'maxPoints', coalesce((q->>'points')::numeric, 1),
    'expected', q->>'correct_answer',
    'studentAnswer', coalesce(answer, '')
  )
$$;

-- Historical records exist before the migration and must remain NULL.
INSERT INTO public.quizzes(id,class_id,title,status,questions,total_points)
VALUES ('legacy-quiz','class-1','Legacy quiz','launched','[{"id":"old","correct_answer":"x","points":1}]',10);
INSERT INTO public.quiz_launches(id,quiz_id,status,questions_snapshot)
VALUES ('00000000-0000-0000-0000-000000000090','legacy-quiz','closed',NULL);
INSERT INTO public.quiz_submissions(
  id,quiz_id,quiz_title,student_id,student_name,class_id,answers,score,max_score,score_20,status,attempt_number,questions_snapshot
) VALUES ('legacy-sub','legacy-quiz','Legacy quiz','legacy-student','Legacy','class-1','{}',0,10,0,'missed',1,NULL);

\ir ../../supabase/migrations/20261205130000_p0_08c8_19_launch_scoped_quiz_grading.sql

-- Test data for a student whose L1 launch is graded on A, then re-launched on B.
INSERT INTO public.classes(id,name) VALUES ('class-1','Test class');
INSERT INTO public.students(id,class_id)
VALUES ('00000000-0000-0000-0000-000000000001','class-1');
INSERT INTO public.class_enrollments(student_id,class_id,status)
VALUES ('00000000-0000-0000-0000-000000000001','class-1','active');
INSERT INTO public.quizzes(id,class_id,class_ids,title,status,is_public,attendance_mode,questions,total_points)
VALUES (
  'quiz-snapshot','class-1',ARRAY['class-1'],'Snapshot test','launched',false,'strict_presence',
  '[{"id":"q1","type":"qcm","correct_answer":"A","points":2}]'::jsonb,20
);

DO $setup$
DECLARE
  l1 uuid;
BEGIN
  INSERT INTO public.quiz_launches(quiz_id,status)
  VALUES ('quiz-snapshot','launched') RETURNING id INTO l1;
  INSERT INTO public.quiz_participants(
    quiz_id,student_id,launch_id,class_id,presence_status,presence_confirmed_at,presence_deadline_at
  ) VALUES (
    'quiz-snapshot','00000000-0000-0000-0000-000000000001',l1,'class-1','present',now()-interval '1 minute',now()-interval '30 seconds'
  );
  PERFORM set_config('test.launch1', l1::text, true);
END;
$setup$;

-- Execute the new RPCs as the authenticated student role.
SET LOCAL ROLE authenticated;
DO $launch_one$
DECLARE
  l1 uuid := current_setting('test.launch1')::uuid;
  result jsonb;
BEGIN
  result := public.evaluate_quiz_launch_question(l1,'q1','A');
  IF result->>'correct' <> 'true' THEN RAISE EXCEPTION 'L1 immediate grading failed: %', result; END IF;

  result := public.submit_quiz_presence_submission_for_launch(jsonb_build_object(
    'quiz_id','quiz-snapshot','launch_id',l1,'student_name','Student','class_id','class-1',
    'started_at',now()-interval '1 minute','status','completed','answers',jsonb_build_object('q1','client-forged')
  ));
  IF (result->>'max_score')::numeric <> 20 OR (result->>'score')::numeric <> 2 THEN
    RAISE EXCEPTION 'L1 did not use frozen A / 20 snapshot: %', result;
  END IF;
END;
$launch_one$;
RESET ROLE;

-- Edit the source quiz, close L1, and create L2 with B / 50 points.
UPDATE public.quizzes
SET questions='[{"id":"q1","type":"qcm","correct_answer":"B","points":5}]'::jsonb,
    total_points=50
WHERE id='quiz-snapshot';
UPDATE public.quiz_launches
SET status='closed', closed_at=now()
WHERE id=current_setting('test.launch1')::uuid;

DO $setup_l2$
DECLARE l2 uuid;
BEGIN
  INSERT INTO public.quiz_launches(quiz_id,status)
  VALUES ('quiz-snapshot','launched') RETURNING id INTO l2;
  INSERT INTO public.quiz_retry_grants(quiz_id,student_id,launch_id,max_attempts,used_attempts)
  VALUES ('quiz-snapshot','00000000-0000-0000-0000-000000000001',l2,1,0);
  INSERT INTO public.quiz_participants(
    quiz_id,student_id,launch_id,class_id,presence_status,presence_confirmed_at,presence_deadline_at
  ) VALUES (
    'quiz-snapshot','00000000-0000-0000-0000-000000000001',l2,'class-1','retry_authorized',now()-interval '1 minute',now()-interval '30 seconds'
  )
  ON CONFLICT (quiz_id,student_id) DO UPDATE SET
    launch_id=EXCLUDED.launch_id,
    class_id=EXCLUDED.class_id,
    presence_status=EXCLUDED.presence_status,
    presence_confirmed_at=EXCLUDED.presence_confirmed_at,
    presence_deadline_at=EXCLUDED.presence_deadline_at;
  PERFORM set_config('test.launch2',l2::text,true);
END;
$setup_l2$;

SET LOCAL ROLE authenticated;
DO $launch_two$
DECLARE
  l1 uuid := current_setting('test.launch1')::uuid;
  l2 uuid := current_setting('test.launch2')::uuid;
  result jsonb;
  rejected boolean := false;
BEGIN
  result := public.evaluate_quiz_launch_question(l2,'q1','B');
  IF result->>'correct' <> 'true' THEN RAISE EXCEPTION 'L2 immediate grading failed: %', result; END IF;

  BEGIN
    PERFORM public.evaluate_quiz_launch_question(l1,'q1','A');
  EXCEPTION WHEN OTHERS THEN rejected := true;
  END;
  IF NOT rejected THEN RAISE EXCEPTION 'Stale L1 immediate grading was accepted'; END IF;

  rejected := false;
  BEGIN
    PERFORM public.submit_quiz_presence_submission_for_launch(jsonb_build_object(
      'quiz_id','quiz-snapshot','launch_id',l1,'student_name','Student','class_id','class-1',
      'status','completed'
    ));
  EXCEPTION WHEN OTHERS THEN rejected := true;
  END;
  IF NOT rejected THEN RAISE EXCEPTION 'Stale L1 final submission was accepted'; END IF;

  result := public.submit_quiz_presence_submission_for_launch(jsonb_build_object(
    'quiz_id','quiz-snapshot','launch_id',l2,'student_name','Student','class_id','class-1',
    'started_at',now()-interval '1 minute','status','completed'
  ));
  IF (result->>'max_score')::numeric <> 50 OR (result->>'score')::numeric <> 5 THEN
    RAISE EXCEPTION 'L2 did not use frozen B / 50 snapshot: %', result;
  END IF;
  IF (result->>'attempt_number')::integer <> 2 THEN
    RAISE EXCEPTION 'Attempt number was not global across launches: %', result;
  END IF;
END;
$launch_two$;
RESET ROLE;

-- A second chance may be issued within the same launch. Its answers must use
-- the next global attempt number and must not collide with that launch's first attempt.
INSERT INTO public.quiz_retry_grants(quiz_id,student_id,launch_id,max_attempts,used_attempts)
VALUES ('quiz-snapshot','00000000-0000-0000-0000-000000000001',current_setting('test.launch2')::uuid,1,0);
UPDATE public.quiz_participants
SET presence_status='retry_authorized',
    presence_confirmed_at=now()-interval '1 minute',
    presence_deadline_at=now()-interval '30 seconds'
WHERE quiz_id='quiz-snapshot'
  AND student_id='00000000-0000-0000-0000-000000000001';

SET LOCAL ROLE authenticated;
DO $same_launch_retry$
DECLARE
  l2 uuid := current_setting('test.launch2')::uuid;
  result jsonb;
BEGIN
  result := public.evaluate_quiz_launch_question(l2,'q1','B');
  IF result->>'correct' <> 'true' THEN RAISE EXCEPTION 'Same-launch retry evaluation failed: %', result; END IF;
  result := public.submit_quiz_presence_submission_for_launch(jsonb_build_object(
    'quiz_id','quiz-snapshot','launch_id',l2,'student_name','Student','class_id','class-1',
    'started_at',now()-interval '1 minute','status','completed'
  ));
  IF (result->>'attempt_number')::integer <> 3 THEN
    RAISE EXCEPTION 'Same-launch retry did not use global attempt 3: %', result;
  END IF;
END;
$same_launch_retry$;
RESET ROLE;

DO $immutability$
DECLARE rejected boolean := false;
BEGIN
  BEGIN
    UPDATE public.quiz_launches
    SET total_points_snapshot = 999
    WHERE id = current_setting('test.launch2')::uuid;
  EXCEPTION WHEN OTHERS THEN rejected := true;
  END;
  IF NOT rejected THEN RAISE EXCEPTION 'A populated launch denominator was mutable'; END IF;

  rejected := false;
  BEGIN
    UPDATE public.quiz_launches
    SET questions_snapshot = '[{"id":"q1","correct_answer":"tampered"}]'::jsonb
    WHERE id = current_setting('test.launch2')::uuid;
  EXCEPTION WHEN OTHERS THEN rejected := true;
  END;
  IF NOT rejected THEN RAISE EXCEPTION 'A populated launch question snapshot was mutable'; END IF;
END;
$immutability$;

DO $assertions$
BEGIN
  IF (SELECT questions_snapshot -> 0 ->> 'correct_answer'
      FROM public.quiz_launches WHERE id=current_setting('test.launch1')::uuid) <> 'A'
     OR (SELECT total_points_snapshot FROM public.quiz_launches
         WHERE id=current_setting('test.launch1')::uuid) <> 20 THEN
    RAISE EXCEPTION 'L1 did not preserve question A and denominator 20';
  END IF;
  IF (SELECT questions_snapshot -> 0 ->> 'correct_answer'
      FROM public.quiz_launches WHERE id=current_setting('test.launch2')::uuid) <> 'B'
     OR (SELECT total_points_snapshot FROM public.quiz_launches
         WHERE id=current_setting('test.launch2')::uuid) <> 50 THEN
    RAISE EXCEPTION 'L2 did not capture question B and denominator 50';
  END IF;
  IF (SELECT questions_snapshot -> 0 ->> 'correct_answer'
      FROM public.quiz_submissions WHERE quiz_id='quiz-snapshot' AND attempt_number=1) <> 'A'
     OR (SELECT questions_snapshot -> 0 ->> 'correct_answer'
         FROM public.quiz_submissions WHERE quiz_id='quiz-snapshot' AND attempt_number=2) <> 'B' THEN
    RAISE EXCEPTION 'Submission snapshots do not match their exact launch versions';
  END IF;
  IF (SELECT questions_snapshot FROM public.quiz_launches
      WHERE id='00000000-0000-0000-0000-000000000090') IS NOT NULL THEN
    RAISE EXCEPTION 'Historical launch NULL snapshot was modified';
  END IF;
  IF (SELECT total_points_snapshot FROM public.quiz_launches
      WHERE id='00000000-0000-0000-0000-000000000090') IS NOT NULL THEN
    RAISE EXCEPTION 'Historical launch NULL denominator was modified';
  END IF;
  IF (SELECT questions_snapshot FROM public.quiz_submissions WHERE id='legacy-sub') IS NOT NULL THEN
    RAISE EXCEPTION 'Historical submission NULL snapshot was modified';
  END IF;
  IF (SELECT count(*) FROM public.quiz_launch_question_evaluations
      WHERE quiz_id='quiz-snapshot' AND student_id='00000000-0000-0000-0000-000000000001') <> 3 THEN
    RAISE EXCEPTION 'Per-launch evaluations were not isolated';
  END IF;
  IF (SELECT count(*) FROM public.quiz_attempts
      WHERE quiz_id='quiz-snapshot' AND student_id='00000000-0000-0000-0000-000000000001') <> 3 THEN
    RAISE EXCEPTION 'Expected three attempts across L1, L2 and same-launch retry';
  END IF;
  IF has_table_privilege('authenticated','public.quiz_launch_question_evaluations','SELECT') THEN
    RAISE EXCEPTION 'Students can read the private launch evaluation table';
  END IF;
  IF has_table_privilege('anon','public.quiz_launch_question_evaluations','SELECT') THEN
    RAISE EXCEPTION 'Anonymous users can read the private launch evaluation table';
  END IF;
END;
$assertions$;

ROLLBACK;
SELECT 'P0-08C.8.19 launch-scoped grading: OK' AS result;
