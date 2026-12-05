-- P0-08C.8.17 — disposable PostgreSQL contract harness.
-- This file models the verified production keys and the intended launch-scoped
-- grading contract. It is deliberately self-contained: no Supabase credentials,
-- network calls, or production schema are used. The next implementation step
-- will replace the test-only resolver with the real migration/RPCs.

BEGIN;

CREATE TABLE public.quizzes (
  id text PRIMARY KEY,
  questions jsonb NOT NULL,
  total_points numeric NOT NULL
);

CREATE TABLE public.quiz_launches (
  id uuid PRIMARY KEY,
  quiz_id text NOT NULL REFERENCES public.quizzes(id),
  status text NOT NULL CHECK (status IN ('launched', 'closed')),
  questions_snapshot jsonb,
  total_points_snapshot numeric,
  launched_at timestamptz NOT NULL DEFAULT now(),
  closed_at timestamptz
);

-- Matches the production primary key and additional unique launch constraint.
CREATE TABLE public.quiz_participants (
  quiz_id text NOT NULL,
  student_id text NOT NULL,
  launch_id uuid NOT NULL REFERENCES public.quiz_launches(id),
  presence_status text NOT NULL,
  PRIMARY KEY (quiz_id, student_id),
  UNIQUE (launch_id, student_id)
);

CREATE TABLE public.quiz_attempts (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  quiz_id text NOT NULL,
  student_id text NOT NULL,
  launch_id uuid,
  attempt_number integer NOT NULL,
  UNIQUE (quiz_id, student_id, attempt_number)
);

CREATE TABLE public.quiz_submissions (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  quiz_id text NOT NULL,
  student_id text NOT NULL,
  attempt_number integer NOT NULL,
  questions_snapshot jsonb,
  UNIQUE (quiz_id, student_id, attempt_number)
);

CREATE TABLE public.quiz_question_evaluations (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  quiz_id text NOT NULL,
  student_id text NOT NULL,
  attempt_number integer NOT NULL,
  question_id text NOT NULL,
  UNIQUE (quiz_id, student_id, attempt_number, question_id)
);

-- Test-only invariant: once populated, grading snapshots cannot be rewritten.
CREATE FUNCTION public.test_reject_snapshot_rewrite()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.questions_snapshot IS NOT NULL
     AND NEW.questions_snapshot IS DISTINCT FROM OLD.questions_snapshot THEN
    RAISE EXCEPTION 'grading snapshot is immutable';
  END IF;
  IF OLD.total_points_snapshot IS NOT NULL
     AND NEW.total_points_snapshot IS DISTINCT FROM OLD.total_points_snapshot THEN
    RAISE EXCEPTION 'grading total is immutable';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER test_immutable_launch_snapshot
BEFORE UPDATE ON public.quiz_launches
FOR EACH ROW EXECUTE FUNCTION public.test_reject_snapshot_rewrite();

-- Test-only resolver stands in for the future launch_id-aware RPC.
-- It must never substitute the latest launch when the supplied ID is stale.
CREATE FUNCTION public.test_resolve_launch(p_launch_id uuid, p_student_id text)
RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE
  v_launch public.quiz_launches%ROWTYPE;
  v_participant public.quiz_participants%ROWTYPE;
BEGIN
  SELECT * INTO v_launch
  FROM public.quiz_launches
  WHERE id = p_launch_id
  FOR SHARE;

  IF NOT FOUND OR v_launch.status <> 'launched' THEN
    RAISE EXCEPTION 'launch is not active';
  END IF;

  SELECT * INTO v_participant
  FROM public.quiz_participants
  WHERE quiz_id = v_launch.quiz_id
    AND student_id = p_student_id
    AND launch_id = p_launch_id
  FOR SHARE;

  IF NOT FOUND OR v_participant.presence_status NOT IN ('present', 'retry_authorized') THEN
    RAISE EXCEPTION 'participant is not attached to supplied launch';
  END IF;

  IF v_launch.questions_snapshot IS NULL OR v_launch.total_points_snapshot IS NULL THEN
    RAISE EXCEPTION 'grading snapshot is incomplete';
  END IF;

  RETURN jsonb_build_object(
    'launch_id', v_launch.id,
    'questions', v_launch.questions_snapshot,
    'total_points', v_launch.total_points_snapshot
  );
END;
$$;

-- Preserve representative legacy NULL rows exactly as they are.
INSERT INTO public.quizzes VALUES
  ('quiz-1', '[{"id":"q1","answer":"A"}]'::jsonb, 20);
INSERT INTO public.quiz_launches (id, quiz_id, status)
VALUES ('00000000-0000-0000-0000-000000000090', 'quiz-1', 'closed');
INSERT INTO public.quiz_submissions (quiz_id, student_id, attempt_number)
VALUES ('quiz-1', 'legacy-student', 1);
INSERT INTO public.quiz_question_evaluations (quiz_id, student_id, attempt_number, question_id)
VALUES ('quiz-1', 'legacy-student', 1, 'legacy-q');

DO $contract$
DECLARE
  v_l1 uuid := '00000000-0000-0000-0000-000000000001';
  v_l2 uuid := '00000000-0000-0000-0000-000000000002';
  v_result jsonb;
  v_rejected boolean := false;
BEGIN
  -- L1 captures version A and its denominator.
  INSERT INTO public.quiz_launches
    (id, quiz_id, status, questions_snapshot, total_points_snapshot)
  VALUES
    (v_l1, 'quiz-1', 'launched',
     '[{"id":"q1","answer":"A","points":2}]'::jsonb, 20);
  INSERT INTO public.quiz_participants
    (quiz_id, student_id, launch_id, presence_status)
  VALUES ('quiz-1', 'student-1', v_l1, 'present');

  -- Teacher edits the source quiz to version B after L1.
  UPDATE public.quizzes
  SET questions = '[{"id":"q1","answer":"B","points":5}]'::jsonb,
      total_points = 50
  WHERE id = 'quiz-1';

  v_result := public.test_resolve_launch(v_l1, 'student-1');
  IF v_result->'questions' <> '[{"id":"q1","answer":"A","points":2}]'::jsonb
     OR (v_result->>'total_points')::numeric <> 20 THEN
    RAISE EXCEPTION 'L1 did not retain its original questions and denominator: %', v_result;
  END IF;

  -- Close L1, create L2 with B, and move the participant row using the real PK.
  UPDATE public.quiz_launches SET status = 'closed', closed_at = now()
  WHERE id = v_l1;
  INSERT INTO public.quiz_launches
    (id, quiz_id, status, questions_snapshot, total_points_snapshot)
  VALUES
    (v_l2, 'quiz-1', 'launched',
     '[{"id":"q1","answer":"B","points":5}]'::jsonb, 50);
  INSERT INTO public.quiz_participants
    (quiz_id, student_id, launch_id, presence_status)
  VALUES ('quiz-1', 'student-1', v_l2, 'present')
  ON CONFLICT (quiz_id, student_id)
  DO UPDATE SET launch_id = EXCLUDED.launch_id,
                presence_status = EXCLUDED.presence_status;

  v_result := public.test_resolve_launch(v_l2, 'student-1');
  IF v_result->'questions' <> '[{"id":"q1","answer":"B","points":5}]'::jsonb
     OR (v_result->>'total_points')::numeric <> 50 THEN
    RAISE EXCEPTION 'L2 did not use version B: %', v_result;
  END IF;

  -- A late L1 submission must fail, not silently resolve to L2.
  BEGIN
    PERFORM public.test_resolve_launch(v_l1, 'student-1');
  EXCEPTION WHEN OTHERS THEN
    v_rejected := true;
  END;
  IF NOT v_rejected THEN
    RAISE EXCEPTION 'Stale L1 submission was not rejected';
  END IF;

  -- Attempt numbering remains global across successive launches.
  INSERT INTO public.quiz_attempts (quiz_id, student_id, launch_id, attempt_number)
  VALUES ('quiz-1', 'student-1', v_l1, 1),
         ('quiz-1', 'student-1', v_l2, 2);

  -- Historical NULL snapshots and evaluations remain untouched.
  IF (SELECT questions_snapshot FROM public.quiz_launches
      WHERE id = '00000000-0000-0000-0000-000000000090') IS NOT NULL
     OR (SELECT questions_snapshot FROM public.quiz_submissions
         WHERE student_id = 'legacy-student') IS NOT NULL
     OR NOT EXISTS (SELECT 1 FROM public.quiz_question_evaluations
                    WHERE student_id = 'legacy-student' AND question_id = 'legacy-q') THEN
    RAISE EXCEPTION 'Historical NULL snapshot/evaluation data changed';
  END IF;

  -- Snapshot rewrite is rejected for an already populated launch.
  v_rejected := false;
  BEGIN
    UPDATE public.quiz_launches
    SET questions_snapshot = '[{"id":"q1","answer":"tampered"}]'::jsonb
    WHERE id = v_l2;
  EXCEPTION WHEN OTHERS THEN
    v_rejected := true;
  END;
  IF NOT v_rejected THEN
    RAISE EXCEPTION 'A populated launch snapshot was mutable';
  END IF;

  -- Verify the production key shapes are represented by this harness.
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.quiz_participants'::regclass
      AND contype = 'p'
      AND pg_get_constraintdef(oid) = 'PRIMARY KEY (quiz_id, student_id)'
  ) THEN
    RAISE EXCEPTION 'quiz_participants production primary key is not represented';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.quiz_attempts'::regclass
      AND contype = 'u'
      AND pg_get_constraintdef(oid) = 'UNIQUE (quiz_id, student_id, attempt_number)'
  ) THEN
    RAISE EXCEPTION 'quiz_attempts production unique key is not represented';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.quiz_question_evaluations'::regclass
      AND contype = 'u'
      AND pg_get_constraintdef(oid) =
        'UNIQUE (quiz_id, student_id, attempt_number, question_id)'
  ) THEN
    RAISE EXCEPTION 'quiz_question_evaluations production unique key is not represented';
  END IF;
END;
$contract$;

ROLLBACK;

SELECT 'quiz launch snapshot contract harness: OK' AS result;
