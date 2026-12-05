-- P0-08C.8.19 — launch-scoped private quiz grading.
-- Additive only: the historical quiz_question_evaluations rows and their unique
-- key are deliberately untouched. Strict launches use a separate evaluation
-- table keyed by launch_id so a relaunch cannot reuse L1 feedback in L2.

ALTER TABLE public.quiz_launches
  ADD COLUMN IF NOT EXISTS total_points_snapshot numeric;

COMMENT ON COLUMN public.quiz_launches.total_points_snapshot IS
  'Barème total capturé avec questions_snapshot au lancement. NULL pour les lancements historiques.';

-- Re-capture both values atomically for newly created launches. Existing rows
-- are not updated by this trigger and historical NULL snapshots stay NULL.
CREATE OR REPLACE FUNCTION public.capture_quiz_launch_questions_snapshot()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_questions jsonb;
  v_total_points numeric;
BEGIN
  SELECT q.questions, q.total_points
    INTO v_questions, v_total_points
    FROM public.quizzes AS q
   WHERE q.id = NEW.quiz_id;

  IF NOT FOUND OR v_questions IS NULL THEN
    RAISE EXCEPTION 'Impossible de capturer le quiz % au lancement.', NEW.quiz_id;
  END IF;

  NEW.questions_snapshot := v_questions;
  NEW.total_points_snapshot := v_total_points;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.capture_quiz_launch_questions_snapshot()
  FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_capture_quiz_launch_questions_snapshot ON public.quiz_launches;
CREATE TRIGGER trg_capture_quiz_launch_questions_snapshot
BEFORE INSERT ON public.quiz_launches
FOR EACH ROW
EXECUTE FUNCTION public.capture_quiz_launch_questions_snapshot();

-- A populated launch snapshot is immutable, while unrelated launch lifecycle
-- fields (status, closed_at, etc.) remain updateable.
CREATE OR REPLACE FUNCTION public.prevent_quiz_launch_snapshot_rewrite()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.questions_snapshot IS DISTINCT FROM OLD.questions_snapshot THEN
    RAISE EXCEPTION 'Le snapshot des questions du lancement est immuable.';
  END IF;
  IF NEW.total_points_snapshot IS DISTINCT FROM OLD.total_points_snapshot THEN
    RAISE EXCEPTION 'Le barème du lancement est immuable.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_quiz_launch_snapshot_rewrite ON public.quiz_launches;
CREATE TRIGGER trg_prevent_quiz_launch_snapshot_rewrite
BEFORE UPDATE OF questions_snapshot, total_points_snapshot ON public.quiz_launches
FOR EACH ROW
EXECUTE FUNCTION public.prevent_quiz_launch_snapshot_rewrite();

-- Isolated per-launch evaluations avoid colliding with the historical table's
-- UNIQUE (quiz_id, student_id, attempt_number, question_id) constraint.
CREATE TABLE IF NOT EXISTS public.quiz_launch_question_evaluations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  launch_id uuid NOT NULL REFERENCES public.quiz_launches(id),
  quiz_id text NOT NULL,
  student_id text NOT NULL,
  attempt_number integer NOT NULL,
  question_id text NOT NULL,
  answer text NOT NULL DEFAULT '',
  feedback jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (launch_id, student_id, attempt_number, question_id)
);

CREATE INDEX IF NOT EXISTS idx_quiz_launch_question_evaluations_student
  ON public.quiz_launch_question_evaluations (quiz_id, student_id, launch_id, attempt_number);

ALTER TABLE public.quiz_launch_question_evaluations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.quiz_launch_question_evaluations FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.evaluate_quiz_launch_question(
  p_launch_id uuid,
  p_question_id text,
  p_answer text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_student text := public.quiz_current_student_id();
  v_quiz public.quizzes%ROWTYPE;
  v_launch public.quiz_launches%ROWTYPE;
  v_participant public.quiz_participants%ROWTYPE;
  v_questions jsonb;
  v_question jsonb;
  v_feedback jsonb;
  v_class_ids text[];
  v_attempt_no integer;
BEGIN
  IF auth.uid() IS NULL OR coalesce(v_student, '') = '' THEN
    RAISE EXCEPTION 'Session étudiant authentifiée requise.';
  END IF;
  IF public.quiz_is_teacher() THEN
    RAISE EXCEPTION 'Cette fonction est réservée aux comptes étudiants.';
  END IF;

  SELECT * INTO v_launch
  FROM public.quiz_launches
  WHERE id = p_launch_id
  FOR SHARE;
  IF NOT FOUND OR v_launch.status <> 'launched' THEN
    RAISE EXCEPTION 'Ce lancement est clôturé ou indisponible.';
  END IF;

  SELECT * INTO v_quiz
  FROM public.quizzes
  WHERE id = v_launch.quiz_id;
  IF NOT FOUND OR v_quiz.status <> 'launched'
     OR v_quiz.is_public IS TRUE THEN
    RAISE EXCEPTION 'Quiz privé avec lancement et présence requis.';
  END IF;

  SELECT * INTO v_participant
  FROM public.quiz_participants
  WHERE quiz_id = v_quiz.id
    AND student_id = v_student
    AND launch_id = p_launch_id
  FOR SHARE;
  IF NOT FOUND OR v_participant.presence_status NOT IN ('present', 'retry_authorized') THEN
    RAISE EXCEPTION 'La participation ne correspond plus à ce lancement.';
  END IF;
  IF v_participant.presence_deadline_at IS NOT NULL
     AND clock_timestamp() < v_participant.presence_deadline_at THEN
    RAISE EXCEPTION 'La fenêtre d’initialisation de la présence est encore ouverte.';
  END IF;

  SELECT array_agg(DISTINCT ce.class_id::text)
    INTO v_class_ids
  FROM public.class_enrollments ce
  WHERE ce.student_id::text = v_student AND ce.status = 'active';
  IF coalesce(array_length(v_class_ids, 1), 0) = 0 THEN
    SELECT ARRAY[s.class_id::text]
      INTO v_class_ids
    FROM public.students s
    WHERE s.id::text = v_student;
  END IF;
  IF NOT (coalesce(v_class_ids, ARRAY[]::text[])
      && coalesce(nullif(v_quiz.class_ids, ARRAY[]::text[]), ARRAY[v_quiz.class_id])) THEN
    RAISE EXCEPTION 'Accès refusé à ce quiz.';
  END IF;

  -- For a historical launch only, a NULL snapshot falls back to the quiz's
  -- current questions. This fallback is scoped to the explicit launch ID;
  -- it never selects or borrows another launch's snapshot.
  v_questions := coalesce(v_launch.questions_snapshot, v_quiz.questions);
  SELECT q.value INTO v_question
  FROM jsonb_array_elements(coalesce(v_questions, '[]'::jsonb)) q(value)
  WHERE q.value ->> 'id' = p_question_id
  LIMIT 1;
  IF v_question IS NULL THEN
    RAISE EXCEPTION 'Question introuvable dans le snapshot de ce lancement.';
  END IF;

  SELECT greatest(
    coalesce((SELECT max(a.attempt_number) FROM public.quiz_attempts a
              WHERE a.quiz_id = v_quiz.id AND a.student_id = v_student), 0),
    coalesce((SELECT max(s.attempt_number) FROM public.quiz_submissions s
              WHERE s.quiz_id = v_quiz.id AND s.student_id = v_student), 0)
  ) + 1 INTO v_attempt_no;

  v_feedback := public.quiz_grade_question(v_question, p_answer);

  INSERT INTO public.quiz_launch_question_evaluations(
    launch_id, quiz_id, student_id, attempt_number, question_id, answer, feedback
  )
  VALUES (
    p_launch_id, v_quiz.id, v_student, v_attempt_no, p_question_id, coalesce(p_answer, ''), v_feedback
  )
  ON CONFLICT (launch_id, student_id, attempt_number, question_id) DO NOTHING;

  SELECT feedback INTO v_feedback
  FROM public.quiz_launch_question_evaluations
  WHERE launch_id = p_launch_id
    AND student_id = v_student
    AND attempt_number = v_attempt_no
    AND question_id = p_question_id;

  RETURN v_feedback;
END;
$$;

REVOKE ALL ON FUNCTION public.evaluate_quiz_launch_question(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.evaluate_quiz_launch_question(uuid, text, text) TO authenticated;

-- A launch-aware submission RPC replaces "latest active launch by quiz" with
-- the exact launch ID supplied by the session. It keeps the established retry,
-- best-score, attempt-number and persistence semantics.
CREATE OR REPLACE FUNCTION public.submit_quiz_presence_submission_for_launch(p_submission jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $function$
DECLARE
  v_student text := public.quiz_current_student_id();
  v_launch_id uuid := nullif(p_submission ->> 'launch_id', '')::uuid;
  v_quiz_id text;
  v_quiz public.quizzes%ROWTYPE;
  v_participant public.quiz_participants%ROWTYPE;
  v_launch public.quiz_launches%ROWTYPE;
  v_attempt_no integer;
  v_status text := coalesce(p_submission ->> 'status', 'completed');
  v_answers jsonb := '{}'::jsonb;
  v_feedback jsonb := '{}'::jsonb;
  v_raw_score numeric := 0;
  v_score numeric := 0;
  v_max numeric := 20;
  v_score20 numeric := 0;
  v_question jsonb;
  v_eval jsonb;
  v_is_counted boolean;
  v_existing public.quiz_attempts%ROWTYPE;
  v_attempt public.quiz_attempts%ROWTYPE;
  v_class_name text;
BEGIN
  IF auth.uid() IS NULL OR coalesce(v_student, '') = '' THEN
    RAISE EXCEPTION 'Session étudiant authentifiée requise.';
  END IF;
  IF v_launch_id IS NULL THEN
    RAISE EXCEPTION 'Identifiant de lancement obligatoire.';
  END IF;

  -- Lock order is quiz then launch, matching teacher close/relaunch RPCs.
  -- This avoids a launch->quiz / quiz->launch deadlock during concurrent closure.
  SELECT quiz_id INTO v_quiz_id
  FROM public.quiz_launches
  WHERE id = v_launch_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ce lancement est introuvable.';
  END IF;

  SELECT * INTO v_quiz
  FROM public.quizzes
  WHERE id = v_quiz_id
  FOR UPDATE;
  IF NOT FOUND OR v_quiz.status <> 'launched'
     OR v_quiz.is_public IS TRUE THEN
    RAISE EXCEPTION 'Quiz privé avec lancement et présence requis.';
  END IF;

  SELECT * INTO v_launch
  FROM public.quiz_launches
  WHERE id = v_launch_id
  FOR UPDATE;
  IF NOT FOUND OR v_launch.quiz_id <> v_quiz.id OR v_launch.status <> 'launched' THEN
    RAISE EXCEPTION 'Ce lancement est clôturé ou indisponible.';
  END IF;

  SELECT * INTO v_participant
  FROM public.quiz_participants
  WHERE quiz_id = v_quiz.id
    AND student_id = v_student
    AND launch_id = v_launch_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Cette participation a été déplacée vers un autre lancement.';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.class_enrollments ce
    WHERE ce.student_id::text = v_student
      AND ce.status = 'active'
      AND ce.class_id::text = ANY(
        coalesce(nullif(v_quiz.class_ids, ARRAY[]::text[]), ARRAY[v_quiz.class_id])
      )
  ) THEN
    RAISE EXCEPTION 'Vous n’êtes plus inscrit dans une classe autorisée pour ce quiz.';
  END IF;
  SELECT c.name INTO v_class_name
  FROM public.classes c
  WHERE c.id::text = v_participant.class_id;

  IF v_participant.presence_status IN ('completed', 'timeout') THEN
    SELECT * INTO v_existing
    FROM public.quiz_attempts
    WHERE participant_id = v_participant.id
      AND status IN ('completed', 'timeout')
    ORDER BY attempt_number DESC
    LIMIT 1;
    IF FOUND THEN RETURN to_jsonb(v_existing); END IF;
  END IF;

  IF v_participant.presence_status NOT IN ('present', 'retry_authorized') THEN
    RAISE EXCEPTION 'Présence non confirmée ou participation verrouillée.';
  END IF;
  IF v_participant.presence_confirmed_at IS NULL
     OR v_participant.presence_deadline_at IS NULL
     OR clock_timestamp() < v_participant.presence_deadline_at THEN
    RAISE EXCEPTION 'La fenêtre d’initialisation de la présence n’est pas terminée.';
  END IF;
  IF v_status NOT IN ('completed', 'timeout') THEN
    RAISE EXCEPTION 'Statut de soumission invalide.';
  END IF;
  IF v_participant.presence_status = 'present' AND EXISTS (
    SELECT 1 FROM public.quiz_attempts a
    WHERE a.quiz_id = v_quiz.id AND a.student_id = v_student
  ) THEN
    RAISE EXCEPTION 'Une tentative existe déjà; une autorisation est requise.';
  END IF;

  SELECT greatest(
    coalesce((SELECT max(a.attempt_number) FROM public.quiz_attempts a
              WHERE a.quiz_id = v_quiz.id AND a.student_id = v_student), 0),
    coalesce((SELECT max(s.attempt_number) FROM public.quiz_submissions s
              WHERE s.quiz_id = v_quiz.id AND s.student_id = v_student), 0)
  ) + 1 INTO v_attempt_no;

  -- The launch-scoped evaluation table is authoritative. Browser answers are
  -- intentionally ignored, as in the existing strict-presence submission RPC.
  SELECT coalesce(jsonb_object_agg(question_id, answer), '{}'::jsonb)
    INTO v_answers
  FROM public.quiz_launch_question_evaluations
  WHERE launch_id = v_launch_id
    AND quiz_id = v_quiz.id
    AND student_id = v_student
    AND attempt_number = v_attempt_no;

  FOR v_question IN
    SELECT value
    FROM jsonb_array_elements(coalesce(v_launch.questions_snapshot, v_quiz.questions, '[]'::jsonb))
  LOOP
    v_eval := public.quiz_grade_question(v_question, v_answers ->> (v_question ->> 'id'));
    v_raw_score := v_raw_score + coalesce((v_eval ->> 'points')::numeric, 0);
    v_feedback := v_feedback || jsonb_build_object(
      v_question ->> 'id',
      jsonb_build_object(
        'correct', coalesce((v_eval ->> 'correct')::boolean, false),
        'points', coalesce((v_eval ->> 'points')::numeric, 0),
        'expected', coalesce(v_eval ->> 'expected', ''),
        'studentAnswer', coalesce(v_eval ->> 'studentAnswer', '')
      )
    );
  END LOOP;

  v_max := coalesce(v_launch.total_points_snapshot, v_quiz.total_points, 20);
  v_score := CASE WHEN v_status = 'timeout' THEN 0 ELSE v_raw_score END;
  v_score20 := CASE
    WHEN v_status = 'timeout' THEN 0
    WHEN v_max > 0 THEN round(((v_raw_score / v_max) * 20)::numeric, 1)
    ELSE 0
  END;

  SELECT NOT EXISTS (
    SELECT 1 FROM public.quiz_submissions s
    WHERE s.quiz_id = v_quiz.id AND s.student_id = v_student
      AND s.is_counted = TRUE AND s.score_20 > v_score20
  ) INTO v_is_counted;

  INSERT INTO public.quiz_attempts (
    quiz_id, launch_id, participant_id, student_id, attempt_number, answers, score, max_score,
    score_20, status, feedback, started_at, submitted_at
  ) VALUES (
    v_quiz.id, v_launch_id, v_participant.id, v_student, v_attempt_no,
    v_answers, v_score, v_max, v_score20, v_status, v_feedback,
    coalesce(nullif(p_submission ->> 'started_at', '')::timestamptz, v_participant.presence_confirmed_at),
    clock_timestamp()
  ) RETURNING * INTO v_attempt;

  UPDATE public.quiz_participants
  SET presence_status = CASE WHEN v_status = 'timeout' THEN 'timeout' ELSE 'completed' END,
      final_status = v_status,
      final_score = v_score20
  WHERE id = v_participant.id;

  IF v_participant.presence_status = 'retry_authorized' THEN
    UPDATE public.quiz_retry_grants
    SET used_at = coalesce(used_at, clock_timestamp())
    WHERE id = (
      SELECT g.id FROM public.quiz_retry_grants g
      WHERE g.quiz_id = v_quiz.id AND g.student_id = v_student AND g.used_at IS NULL
        AND (g.launch_id IS NULL OR g.launch_id = v_launch_id)
      ORDER BY g.created_at
      LIMIT 1
    );
  END IF;

  IF v_is_counted THEN
    UPDATE public.quiz_submissions
    SET is_counted = FALSE
    WHERE quiz_id = v_quiz.id AND student_id = v_student AND is_counted = TRUE;
  END IF;

  INSERT INTO public.quiz_submissions (
    id, quiz_id, quiz_title, student_id, student_name, student_number, class_id, class_name,
    started_at, submitted_at, answers, score, max_score, score_20, status, feedback, date,
    attempt_number, is_counted, launch_id, questions_snapshot
  ) VALUES (
    coalesce(nullif(p_submission ->> 'id', ''), 'sub_' || v_attempt.id::text),
    v_quiz.id, v_quiz.title, v_student,
    coalesce(p_submission ->> 'student_name', ''), p_submission ->> 'student_number',
    coalesce(v_participant.class_id, p_submission ->> 'class_id'),
    coalesce(v_class_name, p_submission ->> 'class_name'),
    v_attempt.started_at, v_attempt.submitted_at,
    v_answers, v_score, v_max, v_score20, v_status,
    v_feedback, current_date, v_attempt_no, v_is_counted,
    v_launch_id, coalesce(v_launch.questions_snapshot, v_quiz.questions)
  )
  ON CONFLICT (quiz_id, student_id, attempt_number) DO UPDATE SET
    quiz_title = EXCLUDED.quiz_title,
    student_name = EXCLUDED.student_name,
    student_number = EXCLUDED.student_number,
    class_id = EXCLUDED.class_id,
    class_name = EXCLUDED.class_name,
    started_at = EXCLUDED.started_at,
    submitted_at = EXCLUDED.submitted_at,
    answers = EXCLUDED.answers,
    score = EXCLUDED.score,
    max_score = EXCLUDED.max_score,
    score_20 = EXCLUDED.score_20,
    status = EXCLUDED.status,
    feedback = EXCLUDED.feedback,
    date = EXCLUDED.date,
    is_counted = EXCLUDED.is_counted,
    launch_id = EXCLUDED.launch_id,
    questions_snapshot = EXCLUDED.questions_snapshot;

  RETURN to_jsonb(v_attempt);
END;
$function$;

REVOKE ALL ON FUNCTION public.submit_quiz_presence_submission_for_launch(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_quiz_presence_submission_for_launch(jsonb) TO authenticated;

NOTIFY pgrst, 'reload schema';
