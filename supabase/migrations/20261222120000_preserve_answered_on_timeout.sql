-- PerckyLingua : préserver et noter les questions déjà répondues en cas d'expiration
-- du chronomètre (sans appui préalable sur « Valider »), en particulier dans les
-- questionnaires audio groupés des Quiz, Exercices et Examens écrits.
-- Migration additive et idempotente.

-- ============================================================================
-- 1. UTILITAIRES EXERCICES & CONSERVATION DES RÉPONSES À L'EXPIRATION
-- ============================================================================

CREATE OR REPLACE FUNCTION public.exercise_has_submitted_answer(p_answer JSONB)
RETURNS BOOLEAN
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $$
DECLARE
  v_text TEXT;
BEGIN
  IF p_answer IS NULL OR p_answer = 'null'::jsonb THEN
    RETURN FALSE;
  END IF;
  IF jsonb_typeof(p_answer) = 'string' THEN
    v_text := btrim(p_answer #>> '{}');
    IF v_text = '' OR v_text = '{}' OR v_text = '[]' THEN
      RETURN FALSE;
    END IF;
    RETURN TRUE;
  END IF;
  IF jsonb_typeof(p_answer) = 'array' THEN
    RETURN jsonb_array_length(p_answer) > 0;
  END IF;
  IF jsonb_typeof(p_answer) = 'object' THEN
    RETURN EXISTS (
      SELECT 1
      FROM jsonb_each(p_answer) AS kv(k, v)
      WHERE public.exercise_has_submitted_answer(kv.v)
    );
  END IF;
  RETURN TRUE;
END;
$$;

CREATE OR REPLACE FUNCTION public.evaluate_exercise_attempt_question(
  p_attempt_id UUID,
  p_question_id TEXT,
  p_answer JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_attempt public.exercise_attempts%ROWTYPE;
  v_content JSONB;
  v_question JSONB;
  v_grade JSONB;
  v_timed_out BOOLEAN;
  v_has_answer BOOLEAN;
  v_existing public.exercise_answers%ROWTYPE;
BEGIN
  SELECT * INTO v_attempt
  FROM public.exercise_attempts
  WHERE id = p_attempt_id
    AND student_id = public.exercise_current_student_id()
  FOR UPDATE;

  IF NOT FOUND OR v_attempt.status <> 'in_progress' OR NOT v_attempt.batch_mode THEN
    RAISE EXCEPTION 'Tentative introuvable, terminée ou non compatible.';
  END IF;

  IF v_attempt.question_order ->> v_attempt.current_question_index IS DISTINCT FROM p_question_id THEN
    RAISE EXCEPTION 'Cette question n’est pas actuellement ouverte.';
  END IF;

  SELECT content INTO v_content
  FROM public.exercise_versions
  WHERE id = v_attempt.version_id;

  SELECT q.value INTO v_question
  FROM jsonb_array_elements(v_content -> 'questions') q(value)
  WHERE q.value ->> 'id' = p_question_id;

  IF v_question IS NULL THEN
    RAISE EXCEPTION 'Question introuvable dans la version de l’exercice.';
  END IF;

  SELECT * INTO v_existing
  FROM public.exercise_answers
  WHERE attempt_id = v_attempt.id AND question_id = p_question_id;

  IF FOUND THEN
    IF coalesce(v_existing.timed_out, FALSE) THEN
      v_grade := jsonb_build_object(
        'correct', FALSE, 'points', 0,
        'max_points', coalesce((v_question ->> 'points')::numeric, 0),
        'expected', coalesce(v_question -> 'answers', v_question -> 'correct_answer', v_question #> '{verbes_trous,phrases}', v_question #> '{mots_trous,phrases}'),
        'explanation', v_question -> 'explanation'
      );
    ELSE
      v_grade := public.exercise_grade_question(v_question, coalesce(v_existing.answer, 'null'::jsonb));
    END IF;
    RETURN v_grade || jsonb_build_object(
      'timed_out', coalesce(v_existing.timed_out, FALSE),
      'question_id', p_question_id,
      'student_answer', v_existing.answer
    );
  END IF;

  v_has_answer := public.exercise_has_submitted_answer(p_answer);
  v_timed_out := NOT v_has_answer
    AND (v_attempt.current_question_deadline_at IS NULL OR clock_timestamp() >= v_attempt.current_question_deadline_at);

  IF v_timed_out THEN
    v_grade := jsonb_build_object(
      'correct', FALSE,
      'points', 0,
      'max_points', coalesce((v_question ->> 'points')::numeric, 0),
      'expected', coalesce(v_question -> 'answers', v_question -> 'correct_answer', v_question #> '{verbes_trous,phrases}', v_question #> '{mots_trous,phrases}'),
      'explanation', v_question -> 'explanation'
    );
  ELSE
    v_grade := public.exercise_grade_question(v_question, coalesce(p_answer, 'null'::jsonb));
  END IF;

  INSERT INTO public.exercise_answers(
    attempt_id, question_id, answer, is_correct, points_awarded, max_points, timed_out
  ) VALUES (
    v_attempt.id, p_question_id, p_answer,
    coalesce((v_grade ->> 'correct')::boolean, FALSE),
    coalesce((v_grade ->> 'points')::numeric, 0),
    coalesce((v_grade ->> 'max_points')::numeric, 0),
    v_timed_out
  )
  ON CONFLICT (attempt_id, question_id) DO UPDATE SET
    answer = EXCLUDED.answer,
    is_correct = EXCLUDED.is_correct,
    points_awarded = EXCLUDED.points_awarded,
    max_points = EXCLUDED.max_points,
    timed_out = EXCLUDED.timed_out,
    answered_at = clock_timestamp();

  UPDATE public.exercise_attempts
  SET answers = coalesce(answers, '{}'::jsonb) || jsonb_build_object(p_question_id, p_answer),
      updated_at = clock_timestamp()
  WHERE id = v_attempt.id;

  RETURN v_grade || jsonb_build_object(
    'timed_out', v_timed_out,
    'question_id', p_question_id,
    'student_answer', p_answer
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.advance_exercise_attempt_batch(
  p_attempt_id UUID,
  p_question_id TEXT,
  p_answer JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_attempt public.exercise_attempts%ROWTYPE;
  v_content JSONB;
  v_question JSONB;
  v_next_question JSONB;
  v_answer JSONB := coalesce(p_answer, 'null'::jsonb);
  v_grade JSONB;
  v_timed_out BOOLEAN;
  v_has_answer BOOLEAN;
  v_next_started_at TIMESTAMPTZ;
  v_next_deadline TIMESTAMPTZ;
  v_current_id TEXT;
  v_next_id TEXT;
  v_next_duration INTEGER;
BEGIN
  SELECT * INTO v_attempt
  FROM public.exercise_attempts
  WHERE id = p_attempt_id
    AND student_id = public.exercise_current_student_id()
  FOR UPDATE;

  IF NOT FOUND OR v_attempt.status <> 'in_progress' OR NOT v_attempt.batch_mode THEN
    RAISE EXCEPTION 'Tentative introuvable, terminée ou non compatible.';
  END IF;

  v_current_id := v_attempt.question_order ->> v_attempt.current_question_index;

  IF v_current_id IS DISTINCT FROM p_question_id THEN
    IF v_attempt.current_question_index > 0
       AND v_attempt.question_order ->> (v_attempt.current_question_index - 1) = p_question_id THEN
      RETURN jsonb_build_object(
        'advanced', TRUE,
        'idempotent', TRUE,
        'current_question_index', v_attempt.current_question_index,
        'deadline_at', v_attempt.current_question_deadline_at,
        'seconds_remaining', greatest(0, ceil(extract(epoch from (v_attempt.current_question_deadline_at - clock_timestamp())))::integer),
        'server_now', clock_timestamp()
      );
    END IF;
    RAISE EXCEPTION 'La question à valider n’est pas la question actuellement ouverte.';
  END IF;

  IF v_attempt.current_question_index + 1 >= jsonb_array_length(v_attempt.question_order) THEN
    RAISE EXCEPTION 'La dernière question doit être remise avec la tentative.';
  END IF;

  SELECT content INTO v_content
  FROM public.exercise_versions
  WHERE id = v_attempt.version_id;

  SELECT q.value INTO v_question
  FROM jsonb_array_elements(v_content -> 'questions') q(value)
  WHERE q.value ->> 'id' = p_question_id;

  IF v_question IS NULL THEN
    RAISE EXCEPTION 'Question introuvable dans la version de l’exercice.';
  END IF;

  SELECT answer, timed_out INTO v_answer, v_timed_out
  FROM public.exercise_answers
  WHERE attempt_id = v_attempt.id AND question_id = p_question_id;

  IF NOT FOUND THEN
    v_answer := coalesce(p_answer, 'null'::jsonb);
    v_has_answer := public.exercise_has_submitted_answer(v_answer);
    v_timed_out := NOT v_has_answer
      AND (v_attempt.current_question_deadline_at IS NULL OR clock_timestamp() >= v_attempt.current_question_deadline_at);
    IF v_timed_out THEN
      v_grade := jsonb_build_object(
        'correct', FALSE, 'points', 0,
        'max_points', coalesce((v_question ->> 'points')::numeric, 0),
        'expected', coalesce(v_question -> 'answers', v_question -> 'correct_answer', v_question #> '{verbes_trous,phrases}', v_question #> '{mots_trous,phrases}'),
        'explanation', v_question -> 'explanation'
      );
    ELSE
      v_grade := public.exercise_grade_question(v_question, v_answer);
    END IF;
    INSERT INTO public.exercise_answers(
      attempt_id, question_id, answer, is_correct, points_awarded, max_points, timed_out
    ) VALUES (
      v_attempt.id, p_question_id, v_answer,
      coalesce((v_grade ->> 'correct')::boolean, FALSE),
      coalesce((v_grade ->> 'points')::numeric, 0),
      coalesce((v_grade ->> 'max_points')::numeric, 0),
      v_timed_out
    );
  END IF;

  UPDATE public.exercise_attempts
  SET answers = coalesce(answers, '{}'::jsonb) || jsonb_build_object(p_question_id, v_answer),
      updated_at = clock_timestamp()
  WHERE id = v_attempt.id;

  v_next_id := v_attempt.question_order ->> (v_attempt.current_question_index + 1);

  SELECT q.value INTO v_next_question
  FROM jsonb_array_elements(v_content -> 'questions') q(value)
  WHERE q.value ->> 'id' = v_next_id;

  IF v_next_question IS NULL THEN
    RAISE EXCEPTION 'Question suivante introuvable dans la version de l’exercice.';
  END IF;

  v_next_duration := greatest(1, coalesce((v_next_question ->> 'time_limit_seconds')::integer, 1));
  v_next_started_at := clock_timestamp();
  v_next_deadline := v_next_started_at + make_interval(secs => v_next_duration);

  UPDATE public.exercise_attempts
  SET current_question_index = current_question_index + 1,
      current_question_started_at = v_next_started_at,
      current_question_deadline_at = v_next_deadline,
      updated_at = v_next_started_at
  WHERE id = v_attempt.id;

  RETURN jsonb_build_object(
    'advanced', TRUE,
    'current_question_index', v_attempt.current_question_index + 1,
    'deadline_at', v_next_deadline,
    'seconds_remaining', v_next_duration,
    'server_now', v_next_started_at
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.submit_exercise_attempt_batch(
  p_attempt_id UUID,
  p_answers JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_attempt public.exercise_attempts%ROWTYPE;
  v_content JSONB;
  v_question JSONB;
  v_question_id TEXT;
  v_answer JSONB;
  v_grade JSONB;
  v_feedback JSONB := '{}'::jsonb;
  v_answers JSONB := coalesce(p_answers, '{}'::jsonb);
  v_final_answers JSONB := '{}'::jsonb;
  v_timed_out BOOLEAN;
  v_has_answer BOOLEAN;
  v_score NUMERIC := 0;
  v_max_points NUMERIC;
  v_completed_at TIMESTAMPTZ;
  v_question_index INTEGER := 0;
  v_current_id TEXT;
BEGIN
  IF jsonb_typeof(v_answers) <> 'object' THEN
    RAISE EXCEPTION 'Format des réponses invalide.';
  END IF;

  SELECT * INTO v_attempt
  FROM public.exercise_attempts
  WHERE id = p_attempt_id
  FOR UPDATE;

  IF NOT FOUND OR v_attempt.student_id <> public.exercise_current_student_id() THEN
    RAISE EXCEPTION 'Tentative introuvable ou accès interdit.';
  END IF;

  IF NOT v_attempt.batch_mode THEN
    RAISE EXCEPTION 'Cette tentative utilise encore le parcours de validation historique.';
  END IF;

  SELECT content INTO v_content
  FROM public.exercise_versions
  WHERE id = v_attempt.version_id;

  IF v_attempt.status = 'completed' THEN
    FOR v_question_id IN
      SELECT value FROM jsonb_array_elements_text(v_attempt.question_order)
    LOOP
      SELECT q.value INTO v_question
      FROM jsonb_array_elements(v_content -> 'questions') q(value)
      WHERE q.value ->> 'id' = v_question_id;

      SELECT answer, timed_out INTO v_answer, v_timed_out
      FROM public.exercise_answers
      WHERE attempt_id = v_attempt.id AND question_id = v_question_id;

      IF coalesce(v_timed_out, FALSE) THEN
        v_grade := jsonb_build_object(
          'correct', FALSE, 'points', 0,
          'max_points', coalesce((v_question ->> 'points')::numeric, 0),
          'expected', coalesce(v_question -> 'answers', v_question -> 'correct_answer', v_question #> '{verbes_trous,phrases}', v_question #> '{mots_trous,phrases}'),
          'explanation', v_question -> 'explanation'
        );
      ELSE
        v_grade := public.exercise_grade_question(v_question, coalesce(v_answer, 'null'::jsonb));
      END IF;

      v_grade := v_grade || jsonb_build_object(
        'timed_out', coalesce(v_timed_out, FALSE),
        'question_id', v_question_id,
        'student_answer', v_answer
      );
      v_feedback := v_feedback || jsonb_build_object(v_question_id, v_grade);
    END LOOP;

    RETURN jsonb_build_object(
      'completed', TRUE, 'attempt_id', v_attempt.id,
      'score', v_attempt.score, 'max_score', v_attempt.max_score,
      'completed_at', v_attempt.completed_at, 'feedback', v_feedback
    );
  END IF;

  IF v_attempt.current_question_index <> jsonb_array_length(v_attempt.question_order) - 1 THEN
    RAISE EXCEPTION 'La dernière question n’a pas encore été atteinte.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM jsonb_object_keys(v_answers) AS supplied(question_id)
    WHERE NOT (v_attempt.question_order ? supplied.question_id)
  ) THEN
    RAISE EXCEPTION 'Une réponse est associée à une question inconnue.';
  END IF;

  v_current_id := v_attempt.question_order ->> v_attempt.current_question_index;
  v_max_points := v_attempt.max_score;

  FOR v_question_id IN
    SELECT value FROM jsonb_array_elements_text(v_attempt.question_order)
  LOOP
    SELECT q.value INTO v_question
    FROM jsonb_array_elements(v_content -> 'questions') q(value)
    WHERE q.value ->> 'id' = v_question_id;

    IF v_question IS NULL THEN
      RAISE EXCEPTION 'Question introuvable dans la version de l’exercice.';
    END IF;

    IF v_question_index < v_attempt.current_question_index THEN
      SELECT answer, timed_out INTO v_answer, v_timed_out
      FROM public.exercise_answers
      WHERE attempt_id = v_attempt.id AND question_id = v_question_id;

      IF NOT FOUND THEN
        RAISE EXCEPTION 'La réponse d’une question précédente n’a pas été enregistrée.';
      END IF;
    ELSIF v_question_id = v_current_id THEN
      SELECT answer, timed_out INTO v_answer, v_timed_out
      FROM public.exercise_answers
      WHERE attempt_id = v_attempt.id AND question_id = v_question_id;

      IF NOT FOUND THEN
        v_answer := v_answers -> v_question_id;
        v_has_answer := public.exercise_has_submitted_answer(v_answer);
        v_timed_out := NOT v_has_answer
          AND (v_attempt.current_question_deadline_at IS NULL OR clock_timestamp() >= v_attempt.current_question_deadline_at);
      END IF;
    ELSE
      RAISE EXCEPTION 'Une question non commencée ne peut pas être remise.';
    END IF;

    IF coalesce(v_timed_out, FALSE) THEN
      v_grade := jsonb_build_object(
        'correct', FALSE, 'points', 0,
        'max_points', coalesce((v_question ->> 'points')::numeric, 0),
        'expected', coalesce(v_question -> 'answers', v_question -> 'correct_answer', v_question #> '{verbes_trous,phrases}', v_question #> '{mots_trous,phrases}'),
        'explanation', v_question -> 'explanation'
      );
    ELSE
      v_grade := public.exercise_grade_question(v_question, coalesce(v_answer, 'null'::jsonb));
    END IF;

    v_grade := v_grade || jsonb_build_object(
      'timed_out', coalesce(v_timed_out, FALSE),
      'question_id', v_question_id,
      'student_answer', v_answer
    );

    INSERT INTO public.exercise_answers(
      attempt_id, question_id, answer, is_correct, points_awarded, max_points, timed_out
    ) VALUES (
      v_attempt.id, v_question_id, v_answer,
      coalesce((v_grade ->> 'correct')::boolean, FALSE),
      coalesce((v_grade ->> 'points')::numeric, 0),
      coalesce((v_grade ->> 'max_points')::numeric, 0),
      coalesce(v_timed_out, FALSE)
    )
    ON CONFLICT (attempt_id, question_id) DO UPDATE SET
      answer = EXCLUDED.answer,
      is_correct = EXCLUDED.is_correct,
      points_awarded = EXCLUDED.points_awarded,
      max_points = EXCLUDED.max_points,
      timed_out = EXCLUDED.timed_out,
      answered_at = clock_timestamp();

    v_final_answers := v_final_answers || jsonb_build_object(v_question_id, v_answer);
    v_score := v_score + coalesce((v_grade ->> 'points')::numeric, 0);
    v_feedback := v_feedback || jsonb_build_object(v_question_id, v_grade);
    v_question_index := v_question_index + 1;
  END LOOP;

  UPDATE public.exercise_attempts
  SET answers = v_final_answers,
      score = round(v_score, 2),
      status = 'completed',
      completed_at = clock_timestamp(),
      updated_at = clock_timestamp()
  WHERE id = v_attempt.id
  RETURNING completed_at INTO v_completed_at;

  RETURN jsonb_build_object(
    'completed', TRUE, 'attempt_id', v_attempt.id,
    'score', round(v_score, 2), 'max_score', v_max_points,
    'completed_at', v_completed_at, 'feedback', v_feedback
  );
END;
$$;

REVOKE ALL ON FUNCTION public.exercise_has_submitted_answer(JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.exercise_has_submitted_answer(JSONB) TO authenticated;
REVOKE ALL ON FUNCTION public.evaluate_exercise_attempt_question(UUID, TEXT, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.evaluate_exercise_attempt_question(UUID, TEXT, JSONB) TO authenticated;
REVOKE ALL ON FUNCTION public.advance_exercise_attempt_batch(UUID, TEXT, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.advance_exercise_attempt_batch(UUID, TEXT, JSONB) TO authenticated;
REVOKE ALL ON FUNCTION public.submit_exercise_attempt_batch(UUID, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_exercise_attempt_batch(UUID, JSONB) TO authenticated;

-- ============================================================================
-- 2. QUIZ (LANCEMENTS STRICT PRESENCE) : NOTER LES RÉPONSES DÉJÀ SAISIES
-- ============================================================================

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
  v_browser_answers jsonb := coalesce(p_submission -> 'answers', '{}'::jsonb);
  v_eval_answers jsonb := '{}'::jsonb;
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
  IF jsonb_typeof(v_browser_answers) <> 'object' THEN
    RAISE EXCEPTION 'Format des réponses invalide.';
  END IF;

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

  -- Les questions déjà corrigées par evaluate_quiz_launch_question restent immuables;
  -- les réponses saisies dans un groupe audio ou une question en cours avant expiration
  -- sont complétées depuis le payload soumis et notées côté serveur.
  SELECT coalesce(jsonb_object_agg(question_id, answer), '{}'::jsonb)
    INTO v_eval_answers
  FROM public.quiz_launch_question_evaluations
  WHERE launch_id = v_launch_id
    AND quiz_id = v_quiz.id
    AND student_id = v_student
    AND attempt_number = v_attempt_no;

  v_answers := v_browser_answers || coalesce(v_eval_answers, '{}'::jsonb);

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
  -- Une expiration ne doit pas effacer les points déjà gagnés sur les questions répondues.
  v_score := v_raw_score;
  v_score20 := CASE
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

-- ============================================================================
-- 3. EXAMENS ÉCRITS : SECTIONS AUDIO GROUPÉES & CONSERVATION DES RÉPONSES
-- ============================================================================

ALTER TABLE public.written_exam_sections
  ADD COLUMN IF NOT EXISTS support_audio_url TEXT,
  ADD COLUMN IF NOT EXISTS support_audio_time_limit_seconds INTEGER;

CREATE OR REPLACE FUNCTION public.written_exam_question_windows(p_attempt_id uuid)
RETURNS TABLE (
  question_id text,
  question_type text,
  question_index integer,
  section_id uuid,
  is_grouped_audio boolean,
  seconds integer,
  offset_seconds integer,
  section_start_offset integer,
  section_end_offset integer
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  WITH base AS (
    SELECT
      q.id::text AS question_id,
      q.question_type,
      (row_number() OVER (ORDER BY sec.section_ord, oq.question_ord) - 1)::integer AS question_index,
      s.id AS section_id,
      sec.section_ord,
      oq.question_ord,
      (
        nullif(btrim(coalesce(s.support_audio_url, '')), '') IS NOT NULL
        AND count(*) OVER (PARTITION BY s.id) >= 2
      ) AS is_grouped_audio,
      coalesce(
        nullif(q.public_data ->> 'time_limit_seconds', '')::integer,
        CASE
          WHEN q.question_type = 'expression_ecrite' THEN 900
          WHEN q.question_type IN ('text', 'verbes_trous', 'mots_trous') THEN 32
          ELSE 17
        END
      )::integer AS base_seconds,
      coalesce(s.support_audio_time_limit_seconds, 0)::integer AS section_audio_limit,
      row_number() OVER (PARTITION BY s.id ORDER BY oq.question_ord DESC) AS rev_in_section
    FROM public.written_exam_attempts a
    CROSS JOIN LATERAL jsonb_array_elements_text(a.order_manifest -> 'sections')
      WITH ORDINALITY AS sec(section_id, section_ord)
    CROSS JOIN LATERAL jsonb_array_elements_text(a.order_manifest -> 'questions' -> (sec.section_id))
      WITH ORDINALITY AS oq(question_id, question_ord)
    JOIN public.written_exam_questions q ON q.id::text = oq.question_id
    JOIN public.written_exam_sections s ON s.id = q.section_id
    WHERE a.id = p_attempt_id
  ),
  with_section_sum AS (
    SELECT
      b.*,
      sum(b.base_seconds) OVER (PARTITION BY b.section_id)::integer AS section_base_sum
    FROM base b
  ),
  adjusted AS (
    SELECT
      w.question_id,
      w.question_type,
      w.question_index,
      w.section_id,
      w.is_grouped_audio,
      (
        w.base_seconds + CASE
          WHEN w.is_grouped_audio AND w.rev_in_section = 1 AND w.section_audio_limit > w.section_base_sum
            THEN w.section_audio_limit - w.section_base_sum
          ELSE 0
        END
      )::integer AS seconds
    FROM with_section_sum w
  ),
  with_offsets AS (
    SELECT
      a.question_id,
      a.question_type,
      a.question_index,
      a.section_id,
      a.is_grouped_audio,
      a.seconds,
      coalesce(
        sum(a.seconds) OVER (ORDER BY a.question_index ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING),
        0
      )::integer AS offset_seconds
    FROM adjusted a
  )
  SELECT
    o.question_id,
    o.question_type,
    o.question_index,
    o.section_id,
    o.is_grouped_audio,
    o.seconds,
    o.offset_seconds,
    min(o.offset_seconds) OVER (PARTITION BY o.section_id)::integer AS section_start_offset,
    max(o.offset_seconds + o.seconds) OVER (PARTITION BY o.section_id)::integer AS section_end_offset
  FROM with_offsets o
  ORDER BY o.question_index;
$$;

REVOKE ALL ON FUNCTION public.written_exam_question_windows(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.save_written_exam_question_answer(
  p_attempt_id uuid,
  p_question_id text,
  p_answer jsonb,
  p_advance boolean
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $written$
DECLARE
  v_student_id uuid;
  v_attempt public.written_exam_attempts%ROWTYPE;
  v_target record;
  v_question_count integer;
  v_active_question_index integer;
  v_next_offset integer;
  v_now timestamptz := now();
BEGIN
  SELECT id INTO v_student_id
  FROM public.students
  WHERE lower(email) = lower(auth.jwt() ->> 'email')
    AND coalesce(validation_status, 'approved') = 'approved'
  LIMIT 1;

  IF v_student_id IS NULL THEN
    RAISE EXCEPTION 'Fiche élève active introuvable.';
  END IF;

  SELECT * INTO v_attempt
  FROM public.written_exam_attempts
  WHERE id = p_attempt_id AND student_id = v_student_id
  FOR UPDATE;

  IF NOT FOUND OR v_attempt.status <> 'in_progress' THEN
    RAISE EXCEPTION 'Tentative introuvable ou déjà terminée.';
  END IF;

  IF v_attempt.deadline_at <= v_now THEN
    RETURN jsonb_build_object('saved', false, 'expired', true);
  END IF;

  IF v_attempt.question_timer_started_at IS NULL THEN
    RAISE EXCEPTION 'Chronomètre individuel non initialisé.';
  END IF;

  SELECT * INTO v_target
  FROM public.written_exam_question_windows(p_attempt_id)
  WHERE question_id = p_question_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Question inconnue pour cette tentative.';
  END IF;

  SELECT count(*)::integer INTO v_question_count
  FROM public.written_exam_question_windows(p_attempt_id);

  SELECT w.question_index INTO v_active_question_index
  FROM public.written_exam_question_windows(p_attempt_id) w
  WHERE v_now >= v_attempt.question_timer_started_at + make_interval(secs => w.offset_seconds)
    AND v_now < v_attempt.question_timer_started_at + make_interval(secs => (w.offset_seconds + w.seconds))
  LIMIT 1;

  IF v_active_question_index IS DISTINCT FROM v_target.question_index
     AND NOT (
       (
         v_target.is_grouped_audio
         AND v_now >= v_attempt.question_timer_started_at + make_interval(secs => v_target.section_start_offset)
         AND v_now < v_attempt.question_timer_started_at + make_interval(secs => v_target.section_end_offset)
       )
       OR (p_advance AND v_active_question_index = (v_target.question_index + 1))
       OR (
         v_target.question_type = 'expression_ecrite'
         AND v_now <= v_attempt.question_timer_started_at + make_interval(secs => (
           CASE WHEN v_target.is_grouped_audio THEN v_target.section_end_offset ELSE v_target.offset_seconds + v_target.seconds END + 15
         ))
         AND v_now >= v_attempt.question_timer_started_at + make_interval(secs => (
           CASE WHEN v_target.is_grouped_audio THEN v_target.section_start_offset ELSE v_target.offset_seconds END
         ))
       )
       OR (
         v_target.question_index = v_question_count - 1
         AND v_active_question_index IS NULL
         AND v_attempt.answers ? p_question_id
         AND v_attempt.answers -> p_question_id = coalesce(p_answer, 'null'::jsonb)
       )
     ) THEN
    RETURN jsonb_build_object('saved', false, 'expired', true, 'reason', 'question_not_active');
  END IF;

  UPDATE public.written_exam_attempts
  SET answers = jsonb_set(
        coalesce(answers, '{}'::jsonb),
        array[p_question_id],
        coalesce(p_answer, 'null'::jsonb),
        true
      ),
      updated_at = v_now
  WHERE id = p_attempt_id;

  IF p_advance AND v_active_question_index = v_target.question_index THEN
    v_next_offset := v_target.offset_seconds + v_target.seconds;
    IF v_target.question_index + 1 < v_question_count THEN
      UPDATE public.written_exam_attempts
      SET question_timer_started_at = v_now - make_interval(secs => v_next_offset),
          updated_at = v_now
      WHERE id = p_attempt_id;
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'saved', true,
    'advanced', p_advance,
    'next_question_index', CASE WHEN p_advance THEN least(v_target.question_index + 1, v_question_count) ELSE v_target.question_index END
  );
END
$written$;

CREATE OR REPLACE FUNCTION public.advance_written_exam_question(
  p_attempt_id uuid,
  p_question_id text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $written$
DECLARE
  v_student_id uuid;
  v_attempt public.written_exam_attempts%ROWTYPE;
  v_target record;
  v_question_count integer;
  v_active_question_index integer;
  v_next_offset integer;
  v_now timestamptz := now();
BEGIN
  SELECT id INTO v_student_id
  FROM public.students
  WHERE lower(email) = lower(auth.jwt() ->> 'email')
    AND coalesce(validation_status, 'approved') = 'approved'
  LIMIT 1;
  IF v_student_id IS NULL THEN
    RAISE EXCEPTION 'Fiche élève active introuvable.';
  END IF;

  SELECT * INTO v_attempt
  FROM public.written_exam_attempts
  WHERE id = p_attempt_id AND student_id = v_student_id
  FOR UPDATE;
  IF NOT FOUND OR v_attempt.status <> 'in_progress' THEN
    RAISE EXCEPTION 'Tentative introuvable ou déjà terminée.';
  END IF;
  IF v_attempt.deadline_at <= v_now THEN
    RETURN jsonb_build_object('advanced', false, 'expired', true);
  END IF;
  IF v_attempt.question_timer_started_at IS NULL THEN
    RAISE EXCEPTION 'Chronomètre individuel non initialisé.';
  END IF;

  SELECT * INTO v_target
  FROM public.written_exam_question_windows(p_attempt_id)
  WHERE question_id = p_question_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Question inconnue pour cette tentative.';
  END IF;

  SELECT count(*)::integer INTO v_question_count
  FROM public.written_exam_question_windows(p_attempt_id);

  SELECT w.question_index INTO v_active_question_index
  FROM public.written_exam_question_windows(p_attempt_id) w
  WHERE v_now >= v_attempt.question_timer_started_at + make_interval(secs => w.offset_seconds)
    AND v_now < v_attempt.question_timer_started_at + make_interval(secs => (w.offset_seconds + w.seconds))
  LIMIT 1;

  IF v_active_question_index = v_target.question_index + 1 THEN
    RETURN jsonb_build_object(
      'advanced', true,
      'next_question_index', v_target.question_index + 1,
      'question_timer_started_at', v_attempt.question_timer_started_at,
      'idempotent', true
    );
  END IF;
  IF v_active_question_index IS DISTINCT FROM v_target.question_index THEN
    RETURN jsonb_build_object('advanced', false, 'active_question_index', v_active_question_index);
  END IF;

  IF v_target.question_index + 1 < v_question_count THEN
    v_next_offset := v_target.offset_seconds + v_target.seconds;
    UPDATE public.written_exam_attempts
    SET question_timer_started_at = v_now - make_interval(secs => v_next_offset),
        updated_at = v_now
    WHERE id = p_attempt_id
    RETURNING question_timer_started_at INTO v_attempt.question_timer_started_at;
  END IF;

  RETURN jsonb_build_object(
    'advanced', true,
    'next_question_index', least(v_target.question_index + 1, v_question_count),
    'question_timer_started_at', coalesce(v_attempt.question_timer_started_at, v_now)
  );
END
$written$;

CREATE OR REPLACE FUNCTION public.submit_written_exam_with_answers(
  p_attempt_id uuid,
  p_answers jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $written$
DECLARE
  v_student_id uuid;
  v_attempt public.written_exam_attempts%ROWTYPE;
  v_key text;
  v_win record;
  v_effective_now timestamptz;
  v_result jsonb;
BEGIN
  SELECT id INTO v_student_id
  FROM public.students
  WHERE lower(email) = lower(auth.jwt() ->> 'email')
    AND coalesce(validation_status, 'approved') = 'approved'
  LIMIT 1;
  IF v_student_id IS NULL THEN
    RAISE EXCEPTION 'Fiche élève active introuvable.';
  END IF;

  IF jsonb_typeof(coalesce(p_answers, '{}'::jsonb)) <> 'object' THEN
    RAISE EXCEPTION 'Les réponses de l’examen doivent être un objet JSON.';
  END IF;
  IF octet_length(coalesce(p_answers, '{}'::jsonb)::text) > 2000000 THEN
    RAISE EXCEPTION 'La copie dépasse la taille maximale autorisée.';
  END IF;

  SELECT * INTO v_attempt
  FROM public.written_exam_attempts
  WHERE id = p_attempt_id AND student_id = v_student_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Tentative introuvable.';
  END IF;

  IF v_attempt.status <> 'in_progress' THEN
    IF v_attempt.submitted_at IS NOT NULL THEN
      RETURN jsonb_build_object(
        'submitted', true,
        'already_submitted', true,
        'status', v_attempt.status,
        'raw_score', v_attempt.raw_score,
        'normalized_score', v_attempt.normalized_score
      );
    END IF;
    RAISE EXCEPTION 'Tentative déjà terminée.';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.written_exams
    WHERE id = v_attempt.exam_id AND status IN ('published', 'open', 'scheduled')
  ) THEN
    RAISE EXCEPTION 'Examen clôturé.';
  END IF;

  IF v_attempt.question_timer_started_at IS NULL THEN
    RAISE EXCEPTION 'Chronomètre individuel non initialisé.';
  END IF;

  v_effective_now := least(now(), v_attempt.deadline_at);

  -- Autoriser toutes les questions déjà atteintes : pour une section audio groupée,
  -- l'élève voit et répond librement à toutes les questions dès l'ouverture de la section.
  FOR v_key IN SELECT jsonb_object_keys(coalesce(p_answers, '{}'::jsonb)) LOOP
    SELECT * INTO v_win
    FROM public.written_exam_question_windows(p_attempt_id)
    WHERE question_id = v_key;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Réponse associée à une question inconnue.';
    END IF;

    IF v_effective_now < v_attempt.question_timer_started_at + make_interval(
      secs => CASE WHEN v_win.is_grouped_audio THEN v_win.section_start_offset ELSE v_win.offset_seconds END
    ) THEN
      RAISE EXCEPTION 'Une réponse concerne une question dont le délai n’a pas encore commencé.';
    END IF;
  END LOOP;

  UPDATE public.written_exam_attempts
  SET answers = coalesce(p_answers, '{}'::jsonb),
      updated_at = now()
  WHERE id = p_attempt_id;

  v_result := public.submit_written_exam(p_attempt_id);
  RETURN v_result;
END
$written$;

REVOKE ALL ON FUNCTION public.save_written_exam_question_answer(uuid, text, jsonb, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.save_written_exam_question_answer(uuid, text, jsonb, boolean) TO authenticated;
REVOKE ALL ON FUNCTION public.advance_written_exam_question(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.advance_written_exam_question(uuid, text) TO authenticated;
REVOKE ALL ON FUNCTION public.submit_written_exam_with_answers(uuid, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_written_exam_with_answers(uuid, jsonb) TO authenticated;

NOTIFY pgrst, 'reload schema';
