-- P0-08C.5.1: scope class, enrollment and exercise authorization to explicit server-side grants.
-- Additive policy/function replacement only. No student attempts, grades, answers or history are rewritten.

CREATE OR REPLACE FUNCTION private.can_manage_all_classes(p_class_ids uuid[])
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT private.is_admin()
    OR (
      coalesce(cardinality(p_class_ids), 0) > 0
      AND NOT EXISTS (
        SELECT 1
        FROM unnest(p_class_ids) AS requested(class_id)
        WHERE requested.class_id IS NULL
           OR NOT private.is_teacher_of_class(requested.class_id)
      )
    );
$function$;

CREATE OR REPLACE FUNCTION private.can_manage_exercise(p_exercise_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT private.is_admin()
    OR (
      p_exercise_id IS NOT NULL
      AND EXISTS (
        SELECT 1
        FROM public.exercise_class_assignments AS a
        WHERE a.exercise_id = p_exercise_id
      )
      AND NOT EXISTS (
        SELECT 1
        FROM public.exercise_class_assignments AS a
        WHERE a.exercise_id = p_exercise_id
          AND NOT private.is_teacher_of_class(a.class_id)
      )
    );
$function$;

REVOKE ALL ON FUNCTION private.can_manage_all_classes(uuid[]) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.can_manage_exercise(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.can_manage_all_classes(uuid[]) TO authenticated;
GRANT EXECUTE ON FUNCTION private.can_manage_exercise(uuid) TO authenticated;

COMMENT ON FUNCTION private.can_manage_all_classes(uuid[]) IS
  'Admin globally; teacher only when every requested class has an active explicit grant. Empty arrays are admin-only.';
COMMENT ON FUNCTION private.can_manage_exercise(uuid) IS
  'Admin globally; teacher only when the exercise has at least one class and every assigned class is explicitly granted.';

-- Keep the legacy no-argument helper fail-closed for non-admins. All teacher
-- exercise access below uses the resource-aware helper instead.
CREATE OR REPLACE FUNCTION public.exercise_is_teacher()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT private.is_admin();
$function$;

-- Exercise content is managed by the save RPC, which validates the complete
-- current and requested class sets atomically. Direct inserts/deletes are denied.
DROP POLICY IF EXISTS exercises_teacher_manage ON public.exercises;
DROP POLICY IF EXISTS exercises_student_assigned_read ON public.exercises;
DROP POLICY IF EXISTS exercises_staff_read ON public.exercises;
DROP POLICY IF EXISTS exercises_staff_update ON public.exercises;
DROP POLICY IF EXISTS exercises_staff_insert ON public.exercises;

CREATE POLICY exercises_staff_read ON public.exercises
FOR SELECT TO authenticated
USING (private.can_manage_exercise(id));

CREATE POLICY exercises_staff_update ON public.exercises
FOR UPDATE TO authenticated
USING (private.can_manage_exercise(id))
WITH CHECK (private.can_manage_exercise(id));

CREATE POLICY exercises_student_assigned_read ON public.exercises
FOR SELECT TO authenticated
USING (
  status = 'published'
  AND EXISTS (
    SELECT 1
    FROM public.exercise_class_assignments AS a
    JOIN public.class_enrollments AS ce
      ON ce.class_id = a.class_id
     AND ce.student_id = public.exercise_current_student_id()
     AND ce.status = 'active'
    WHERE a.exercise_id = exercises.id
  )
);

DROP POLICY IF EXISTS exercise_versions_teacher_manage ON public.exercise_versions;
DROP POLICY IF EXISTS exercise_versions_teacher_read ON public.exercise_versions;
DROP POLICY IF EXISTS exercise_versions_teacher_insert ON public.exercise_versions;

CREATE POLICY exercise_versions_teacher_read ON public.exercise_versions
FOR SELECT TO authenticated
USING (private.can_manage_exercise(exercise_id));

CREATE POLICY exercise_versions_teacher_insert ON public.exercise_versions
FOR INSERT TO authenticated
WITH CHECK (
  private.can_manage_exercise(exercise_id)
  AND created_by = auth.uid()
);

REVOKE UPDATE, DELETE ON public.exercise_versions FROM authenticated;
GRANT SELECT, INSERT ON public.exercise_versions TO authenticated;

DROP POLICY IF EXISTS exercise_assignments_teacher_manage ON public.exercise_class_assignments;
DROP POLICY IF EXISTS exercise_assignments_student_read ON public.exercise_class_assignments;
DROP POLICY IF EXISTS exercise_assignments_staff_read ON public.exercise_class_assignments;
DROP POLICY IF EXISTS exercise_assignments_staff_manage ON public.exercise_class_assignments;

CREATE POLICY exercise_assignments_staff_read ON public.exercise_class_assignments
FOR SELECT TO authenticated
USING (private.can_manage_exercise(exercise_id));

CREATE POLICY exercise_assignments_staff_manage ON public.exercise_class_assignments
FOR ALL TO authenticated
USING (
  private.can_manage_exercise(exercise_id)
  AND private.can_manage_class(class_id)
)
WITH CHECK (
  private.can_manage_exercise(exercise_id)
  AND private.can_manage_class(class_id)
);

CREATE POLICY exercise_assignments_student_read ON public.exercise_class_assignments
FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.class_enrollments AS ce
    WHERE ce.student_id = public.exercise_current_student_id()
      AND ce.class_id = exercise_class_assignments.class_id
      AND ce.status = 'active'
  )
);

DROP POLICY IF EXISTS exercise_attempts_participant_read ON public.exercise_attempts;
CREATE POLICY exercise_attempts_participant_read ON public.exercise_attempts
FOR SELECT TO authenticated
USING (
  student_id = public.exercise_current_student_id()
  OR private.can_manage_exercise(exercise_id)
);

DROP POLICY IF EXISTS exercise_answers_participant_read ON public.exercise_answers;
CREATE POLICY exercise_answers_participant_read ON public.exercise_answers
FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.exercise_attempts AS a
    WHERE a.id = exercise_answers.attempt_id
      AND (
        a.student_id = public.exercise_current_student_id()
        OR private.can_manage_exercise(a.exercise_id)
      )
  )
);

-- Class creation, archival and deletion remain administrator-only.
ALTER TABLE public.classes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS classes_teacher_manage ON public.classes;
DROP POLICY IF EXISTS classes_admin_manage ON public.classes;
CREATE POLICY classes_admin_manage ON public.classes
FOR ALL TO authenticated
USING (private.is_admin())
WITH CHECK (private.is_admin());

-- Staff may read/manage enrollment records only in explicitly assigned classes.
-- Students retain access to their own enrollment/request and direct self-enrollment.
DROP POLICY IF EXISTS class_enrollments_read_own_or_teacher ON public.class_enrollments;
CREATE POLICY class_enrollments_read_own_or_teacher ON public.class_enrollments
FOR SELECT TO authenticated
USING (
  student_id = public.class_enrollment_current_student_id()
  OR private.can_manage_class(class_id)
);

DROP POLICY IF EXISTS class_enrollments_insert_teacher_or_direct_self ON public.class_enrollments;
CREATE POLICY class_enrollments_insert_teacher_or_direct_self ON public.class_enrollments
FOR INSERT TO authenticated
WITH CHECK (
  private.can_manage_class(class_id)
  OR (
    student_id = public.class_enrollment_current_student_id()
    AND status = 'active'
    AND source = 'self_service'
    AND EXISTS (
      SELECT 1
      FROM public.classes AS c
      WHERE c.id = class_enrollments.class_id
        AND c.enrollment_mode = 'direct'
        AND c.archived_at IS NULL
    )
  )
);

DROP POLICY IF EXISTS class_enrollments_update_teacher ON public.class_enrollments;
CREATE POLICY class_enrollments_update_teacher ON public.class_enrollments
FOR UPDATE TO authenticated
USING (private.can_manage_class(class_id))
WITH CHECK (private.can_manage_class(class_id));

DROP POLICY IF EXISTS class_enrollment_requests_read_own_or_teacher ON public.class_enrollment_requests;
CREATE POLICY class_enrollment_requests_read_own_or_teacher ON public.class_enrollment_requests
FOR SELECT TO authenticated
USING (
  student_id = public.class_enrollment_current_student_id()
  OR private.can_manage_class(class_id)
);

DROP POLICY IF EXISTS class_enrollment_requests_update_teacher ON public.class_enrollment_requests;
CREATE POLICY class_enrollment_requests_update_teacher ON public.class_enrollment_requests
FOR UPDATE TO authenticated
USING (private.can_manage_class(class_id))
WITH CHECK (private.can_manage_class(class_id));

-- A teacher can review only requests belonging to a class currently assigned to them.
CREATE OR REPLACE FUNCTION public.review_class_enrollment_request(
  p_request_id uuid,
  p_decision text,
  p_note text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
  v_request public.class_enrollment_requests%rowtype;
  v_enrollment_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentification requise.' USING ERRCODE = '42501';
  END IF;
  IF p_decision NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION 'Décision invalide.' USING ERRCODE = '22023';
  END IF;

  SELECT *
  INTO v_request
  FROM public.class_enrollment_requests
  WHERE id = p_request_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Demande introuvable ou accès interdit.' USING ERRCODE = '42501';
  END IF;
  IF NOT private.can_manage_class(v_request.class_id) THEN
    RAISE EXCEPTION 'Vous ne gérez pas cette classe.' USING ERRCODE = '42501';
  END IF;
  IF v_request.status <> 'pending' THEN
    RAISE EXCEPTION 'Cette demande a déjà été traitée.';
  END IF;

  IF p_decision = 'approved' THEN
    IF EXISTS (
      SELECT 1
      FROM public.classes
      WHERE id = v_request.class_id
        AND archived_at IS NOT NULL
    ) THEN
      RAISE EXCEPTION 'Cette classe est archivée et ne peut plus recevoir d’inscription.';
    END IF;
    IF EXISTS (
      SELECT 1
      FROM public.class_enrollments
      WHERE student_id = v_request.student_id
        AND class_id = v_request.class_id
        AND status IN ('active', 'suspended')
    ) THEN
      RAISE EXCEPTION 'Cet élève possède déjà une inscription active dans cette classe.';
    END IF;
    INSERT INTO public.class_enrollments(student_id, class_id, status, source)
    VALUES (v_request.student_id, v_request.class_id, 'active', 'approved_request')
    RETURNING id INTO v_enrollment_id;
  END IF;

  UPDATE public.class_enrollment_requests
  SET status = p_decision,
      reviewed_at = now(),
      reviewed_by = auth.uid(),
      review_note = nullif(trim(coalesce(p_note, '')), ''),
      updated_at = now()
  WHERE id = p_request_id;

  RETURN jsonb_build_object(
    'status', p_decision,
    'request_id', p_request_id,
    'enrollment_id', v_enrollment_id
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.review_class_enrollment_request(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.review_class_enrollment_request(uuid, text, text) TO authenticated;

-- Replace the teacher result RPC with a resource-scoped check. The result payload
-- and historical attempt rows are unchanged.
CREATE OR REPLACE FUNCTION public.get_teacher_exercise_attempts(p_exercise_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_result jsonb;
BEGIN
  IF NOT private.can_manage_exercise(p_exercise_id) THEN
    RAISE EXCEPTION 'Accès professeur requis pour toutes les classes de cet exercice.'
      USING ERRCODE = '42501';
  END IF;

  SELECT coalesce(
    jsonb_agg(
      jsonb_build_object(
        'attempt_id', a.id,
        'student_id', s.id,
        'student_name', s.first_name || ' ' || s.last_name,
        'student_number', s.student_number,
        'class_name', c.name,
        'score', a.score,
        'max_score', a.max_score,
        'status', a.status,
        'started_at', a.started_at,
        'completed_at', a.completed_at,
        'answers', a.answers,
        'details', (
          SELECT coalesce(
            jsonb_agg(
              jsonb_build_object(
                'question_id', ans.question_id,
                'answer', ans.answer,
                'correct', ans.is_correct,
                'points', ans.points_awarded,
                'max_points', ans.max_points,
                'timed_out', ans.timed_out
              )
              ORDER BY ans.answered_at
            ),
            '[]'::jsonb
          )
          FROM public.exercise_answers AS ans
          WHERE ans.attempt_id = a.id
        )
      )
      ORDER BY a.started_at DESC
    ),
    '[]'::jsonb
  )
  INTO v_result
  FROM public.exercise_attempts AS a
  JOIN public.students AS s ON s.id = a.student_id
  LEFT JOIN public.classes AS c ON c.id = s.class_id
  WHERE a.exercise_id = p_exercise_id;

  RETURN v_result;
END;
$function$;

REVOKE ALL ON FUNCTION public.get_teacher_exercise_attempts(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_teacher_exercise_attempts(uuid) TO authenticated;

-- The attempt owner may resume their own question; assigned staff may inspect
-- the question/correction payload for exercises within their complete scope.
CREATE OR REPLACE FUNCTION public.exercise_question_for_student(p_attempt_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_attempt public.exercise_attempts%rowtype;
  v_content jsonb;
  v_question jsonb;
  v_question_id text;
  v_safe jsonb;
  v_answer public.exercise_answers%rowtype;
  v_payload jsonb;
BEGIN
  SELECT *
  INTO v_attempt
  FROM public.exercise_attempts
  WHERE id = p_attempt_id;

  IF NOT FOUND OR (
    v_attempt.student_id IS DISTINCT FROM public.exercise_current_student_id()
    AND NOT private.can_manage_exercise(v_attempt.exercise_id)
  ) THEN
    RAISE EXCEPTION 'Tentative introuvable ou accès interdit.' USING ERRCODE = '42501';
  END IF;
  IF v_attempt.status <> 'in_progress' THEN
    RAISE EXCEPTION 'Cette tentative est terminée.';
  END IF;

  SELECT content
  INTO v_content
  FROM public.exercise_versions
  WHERE id = v_attempt.version_id;

  v_question_id := v_attempt.question_order ->> v_attempt.current_question_index;
  SELECT q.value
  INTO v_question
  FROM jsonb_array_elements(v_content -> 'questions') AS q(value)
  WHERE q.value ->> 'id' = v_question_id;

  IF v_question IS NULL THEN
    RAISE EXCEPTION 'Question introuvable dans la version de l’exercice.';
  END IF;

  v_safe := v_question - 'correct_answer' - 'answers' - 'explanation';
  IF v_question ? 'options' THEN
    v_safe := jsonb_set(
      v_safe,
      '{options}',
      coalesce(v_attempt.option_orders -> v_question_id, v_question -> 'options')
    );
  END IF;
  IF v_question -> 'verbes_trous' IS NOT NULL THEN
    v_safe := jsonb_set(
      v_safe,
      '{verbes_trous}',
      jsonb_build_object(
        'titre', v_question #> '{verbes_trous,titre}',
        'consigne', v_question #> '{verbes_trous,consigne}',
        'points_par_phrase', v_question #> '{verbes_trous,points_par_phrase}',
        'banque', v_question #> '{verbes_trous,banque}',
        'phrases', coalesce((
          SELECT jsonb_agg(
            jsonb_build_object(
              'id', p.value -> 'id',
              'debut', p.value -> 'debut',
              'fin', p.value -> 'fin'
            )
            ORDER BY p.ordinality
          )
          FROM jsonb_array_elements(v_question #> '{verbes_trous,phrases}')
            WITH ORDINALITY AS p(value, ordinality)
        ), '[]'::jsonb)
      )
    );
  END IF;

  v_payload := jsonb_build_object(
    'attempt_id', v_attempt.id,
    'question', v_safe,
    'question_number', v_attempt.current_question_index + 1,
    'question_count', jsonb_array_length(v_attempt.question_order),
    'deadline_at', v_attempt.current_question_deadline_at,
    'seconds_remaining', greatest(
      0,
      floor(extract(epoch FROM (v_attempt.current_question_deadline_at - now())))::integer
    ),
    'server_now', now()
  );

  SELECT *
  INTO v_answer
  FROM public.exercise_answers
  WHERE attempt_id = p_attempt_id
    AND question_id = v_question_id;

  IF FOUND THEN
    v_payload := v_payload || jsonb_build_object(
      'correction',
      jsonb_build_object(
        'correct', v_answer.is_correct,
        'points', v_answer.points_awarded,
        'max_points', v_answer.max_points,
        'expected', coalesce(
          v_question -> 'answers',
          v_question -> 'correct_answer',
          v_question #> '{verbes_trous,phrases}'
        ),
        'explanation', v_question -> 'explanation',
        'timed_out', v_answer.timed_out,
        'question_id', v_question_id,
        'student_answer', v_answer.answer
      )
    );
  END IF;

  RETURN v_payload;
END;
$function$;

REVOKE ALL ON FUNCTION public.exercise_question_for_student(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.exercise_question_for_student(uuid) TO authenticated;

-- Saving is atomic and checks both the current exercise scope and every target
-- class. Authorship never bypasses class authorization.
CREATE OR REPLACE FUNCTION public.save_exercise_definition(
  p_exercise_id uuid,
  p_metadata jsonb,
  p_content jsonb,
  p_class_ids uuid[]
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_id uuid := p_exercise_id;
  v_version_id uuid;
  v_version_number integer;
  v_question_count integer;
  v_class_ids uuid[] := coalesce(p_class_ids, ARRAY[]::uuid[]);
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentification requise.' USING ERRCODE = '42501';
  END IF;
  IF nullif(trim(p_metadata ->> 'title'), '') IS NULL THEN
    RAISE EXCEPTION 'Le titre est obligatoire.';
  END IF;
  IF coalesce(jsonb_typeof(p_content -> 'questions'), '') <> 'array' THEN
    RAISE EXCEPTION 'Le contenu doit contenir un tableau questions.';
  END IF;

  v_question_count := jsonb_array_length(p_content -> 'questions');
  IF v_question_count < 1 THEN
    RAISE EXCEPTION 'Ajoutez au moins une question.';
  END IF;
  IF (
    SELECT count(DISTINCT q.value ->> 'id')
    FROM jsonb_array_elements(p_content -> 'questions') AS q(value)
  ) <> v_question_count THEN
    RAISE EXCEPTION 'Chaque question doit avoir un identifiant unique.';
  END IF;
  IF coalesce(nullif(p_metadata ->> 'status', ''), 'draft')
       NOT IN ('draft', 'published', 'archived') THEN
    RAISE EXCEPTION 'Statut d’exercice invalide.';
  END IF;
  IF p_metadata ->> 'status' = 'published' AND cardinality(v_class_ids) = 0 THEN
    RAISE EXCEPTION 'Attribuez au moins une classe avant de publier.';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM jsonb_array_elements(p_content -> 'questions') AS q(value)
    WHERE nullif(trim(q.value ->> 'id'), '') IS NULL
       OR coalesce((q.value ->> 'time_limit_seconds')::integer, 0) <= 0
       OR coalesce((q.value ->> 'points')::numeric, 0) <= 0
       OR coalesce(q.value ->> 'type', '') NOT IN ('qcm', 'text', 'reorder', 'verbes_trous')
  ) THEN
    RAISE EXCEPTION 'Chaque question doit avoir un identifiant, un type compatible et un temps strictement positif.';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM unnest(v_class_ids) AS requested(class_id)
    WHERE requested.class_id IS NULL
       OR NOT EXISTS (
         SELECT 1
         FROM public.classes AS c
         WHERE c.id = requested.class_id
       )
  ) THEN
    RAISE EXCEPTION 'Une classe sélectionnée est introuvable.';
  END IF;

  IF v_id IS NULL THEN
    IF NOT private.can_manage_all_classes(v_class_ids) THEN
      RAISE EXCEPTION 'Vous devez être affecté à toutes les classes ciblées.'
        USING ERRCODE = '42501';
    END IF;
    INSERT INTO public.exercises(title, description, category, level, status, created_by)
    VALUES (
      trim(p_metadata ->> 'title'),
      nullif(trim(p_metadata ->> 'description'), ''),
      coalesce(nullif(trim(p_metadata ->> 'category'), ''), 'Autre'),
      nullif(trim(p_metadata ->> 'level'), ''),
      'draft',
      auth.uid()
    )
    RETURNING id INTO v_id;
    v_version_number := 1;
  ELSE
    IF NOT private.can_manage_exercise(v_id) THEN
      RAISE EXCEPTION 'Vous ne gérez pas toutes les classes de cet exercice.'
        USING ERRCODE = '42501';
    END IF;
    IF NOT private.can_manage_all_classes(v_class_ids) THEN
      RAISE EXCEPTION 'Vous devez être affecté à toutes les classes ciblées.'
        USING ERRCODE = '42501';
    END IF;

    UPDATE public.exercises
    SET title = trim(p_metadata ->> 'title'),
        description = nullif(trim(p_metadata ->> 'description'), ''),
        category = coalesce(nullif(trim(p_metadata ->> 'category'), ''), 'Autre'),
        level = nullif(trim(p_metadata ->> 'level'), ''),
        updated_at = now()
    WHERE id = v_id;

    SELECT coalesce(max(version_number), 0) + 1
    INTO v_version_number
    FROM public.exercise_versions
    WHERE exercise_id = v_id;
  END IF;

  INSERT INTO public.exercise_versions(exercise_id, version_number, content, created_by)
  VALUES (v_id, v_version_number, p_content, auth.uid())
  RETURNING id INTO v_version_id;

  UPDATE public.exercises
  SET current_version_id = v_version_id,
      status = CASE
        WHEN cardinality(v_class_ids) > 0
          THEN coalesce(nullif(p_metadata ->> 'status', ''), 'draft')
        ELSE 'draft'
      END,
      published_at = CASE
        WHEN cardinality(v_class_ids) > 0 AND p_metadata ->> 'status' = 'published'
          THEN coalesce(published_at, now())
        ELSE published_at
      END,
      updated_at = now()
  WHERE id = v_id;

  DELETE FROM public.exercise_class_assignments
  WHERE exercise_id = v_id;

  INSERT INTO public.exercise_class_assignments(exercise_id, class_id)
  SELECT v_id, requested.class_id
  FROM (
    SELECT DISTINCT unnest(v_class_ids) AS class_id
  ) AS requested
  ON CONFLICT DO NOTHING;

  RETURN v_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.save_exercise_definition(uuid, jsonb, jsonb, uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_exercise_definition(uuid, jsonb, jsonb, uuid[]) TO authenticated;



-- Students can start an exercise from any active enrollment, not only the legacy
-- students.class_id pointer. This keeps multi-class enrollment functional.
CREATE OR REPLACE FUNCTION public.start_exercise_attempt(p_exercise_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_student_id uuid := public.exercise_current_student_id();
  v_exercise public.exercises%rowtype;
  v_version public.exercise_versions%rowtype;
  v_order jsonb;
  v_option_orders jsonb;
  v_attempt public.exercise_attempts%rowtype;
  v_total numeric := 0;
  v_question jsonb;
BEGIN
  IF auth.uid() IS NULL OR v_student_id IS NULL THEN
    RAISE EXCEPTION 'Profil étudiant validé introuvable.' USING ERRCODE = '42501';
  END IF;

  SELECT e.*
  INTO v_exercise
  FROM public.exercises AS e
  JOIN public.exercise_class_assignments AS a ON a.exercise_id = e.id
  JOIN public.class_enrollments AS ce
    ON ce.class_id = a.class_id
   AND ce.student_id = v_student_id
   AND ce.status = 'active'
  WHERE e.id = p_exercise_id
    AND e.status = 'published'
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Cet exercice n’est pas disponible pour votre classe.';
  END IF;

  SELECT *
  INTO v_version
  FROM public.exercise_versions
  WHERE id = v_exercise.current_version_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Version de l’exercice introuvable.';
  END IF;
  IF jsonb_array_length(v_version.content -> 'questions') = 0 THEN
    RAISE EXCEPTION 'Cet exercice ne contient aucune question.';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM jsonb_array_elements(v_version.content -> 'questions') AS q(value)
    WHERE coalesce((q.value ->> 'time_limit_seconds')::integer, 0) <= 0
  ) THEN
    RAISE EXCEPTION 'Chaque question doit avoir un temps imparti strictement positif.';
  END IF;

  SELECT
    jsonb_agg(q.value ->> 'id' ORDER BY random()),
    coalesce(sum((q.value ->> 'points')::numeric), 0)
  INTO v_order, v_total
  FROM jsonb_array_elements(v_version.content -> 'questions') AS q(value);

  SELECT coalesce(jsonb_object_agg(q.value ->> 'id', shuffled.options), '{}'::jsonb)
  INTO v_option_orders
  FROM jsonb_array_elements(v_version.content -> 'questions') AS q(value)
  CROSS JOIN LATERAL (
    SELECT jsonb_agg(o.value ORDER BY random()) AS options
    FROM jsonb_array_elements(coalesce(q.value -> 'options', '[]'::jsonb)) AS o(value)
  ) AS shuffled
  WHERE jsonb_typeof(q.value -> 'options') = 'array';

  SELECT q.value
  INTO v_question
  FROM jsonb_array_elements(v_version.content -> 'questions') AS q(value)
  WHERE q.value ->> 'id' = v_order ->> 0;

  INSERT INTO public.exercise_attempts(
    exercise_id, version_id, student_id, question_order, option_orders,
    current_question_index, current_question_started_at,
    current_question_deadline_at, max_score
  )
  VALUES (
    p_exercise_id, v_version.id, v_student_id, v_order, v_option_orders,
    0, now(),
    now() + make_interval(secs => (v_question ->> 'time_limit_seconds')::integer),
    v_total
  )
  RETURNING * INTO v_attempt;

  RETURN public.exercise_question_for_student(v_attempt.id);
END;
$function$;

-- An exercise attempt can only be answered by its owning student. Staff may
-- inspect a scoped attempt through the read-only result RPC, never impersonate it.
CREATE OR REPLACE FUNCTION public.submit_exercise_answer(
  p_attempt_id uuid,
  p_answer jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_attempt public.exercise_attempts%rowtype;
  v_content jsonb;
  v_question jsonb;
  v_question_id text;
  v_grade jsonb;
  v_existing public.exercise_answers%rowtype;
  v_timed_out boolean;
  v_points numeric;
BEGIN
  SELECT *
  INTO v_attempt
  FROM public.exercise_attempts
  WHERE id = p_attempt_id
  FOR UPDATE;

  IF NOT FOUND
     OR auth.uid() IS NULL
     OR v_attempt.student_id IS DISTINCT FROM public.exercise_current_student_id() THEN
    RAISE EXCEPTION 'Tentative introuvable ou accès interdit.' USING ERRCODE = '42501';
  END IF;
  IF v_attempt.status <> 'in_progress' THEN
    RAISE EXCEPTION 'Cette tentative est déjà terminée.';
  END IF;

  v_question_id := v_attempt.question_order ->> v_attempt.current_question_index;
  SELECT content INTO v_content
  FROM public.exercise_versions
  WHERE id = v_attempt.version_id;

  SELECT q.value INTO v_question
  FROM jsonb_array_elements(v_content -> 'questions') AS q(value)
  WHERE q.value ->> 'id' = v_question_id;

  SELECT * INTO v_existing
  FROM public.exercise_answers
  WHERE attempt_id = p_attempt_id
    AND question_id = v_question_id;

  IF FOUND THEN
    RETURN jsonb_build_object(
      'correct', v_existing.is_correct,
      'points', v_existing.points_awarded,
      'max_points', v_existing.max_points,
      'expected', coalesce(
        v_question -> 'answers',
        v_question -> 'correct_answer',
        v_question #> '{verbes_trous,phrases}'
      ),
      'explanation', v_question -> 'explanation',
      'timed_out', v_existing.timed_out,
      'question_id', v_question_id,
      'student_answer', v_existing.answer
    );
  END IF;

  v_timed_out := now() > v_attempt.current_question_deadline_at;
  v_grade := CASE
    WHEN v_timed_out THEN jsonb_build_object(
      'correct', false,
      'points', 0,
      'max_points', coalesce((v_question ->> 'points')::numeric, 0),
      'expected', coalesce(
        v_question -> 'answers',
        v_question -> 'correct_answer',
        v_question #> '{verbes_trous,phrases}'
      ),
      'explanation', v_question -> 'explanation'
    )
    ELSE public.exercise_grade_question(v_question, coalesce(p_answer, 'null'::jsonb))
  END;
  v_points := coalesce((v_grade ->> 'points')::numeric, 0);

  INSERT INTO public.exercise_answers(
    attempt_id, question_id, answer, is_correct,
    points_awarded, max_points, timed_out
  )
  VALUES (
    p_attempt_id,
    v_question_id,
    p_answer,
    coalesce((v_grade ->> 'correct')::boolean, false),
    v_points,
    coalesce((v_grade ->> 'max_points')::numeric, 0),
    v_timed_out
  );

  UPDATE public.exercise_attempts
  SET answers = answers || jsonb_build_object(v_question_id, p_answer),
      score = score + v_points,
      updated_at = now()
  WHERE id = p_attempt_id;

  RETURN v_grade || jsonb_build_object(
    'timed_out', v_timed_out,
    'question_id', v_question_id,
    'student_answer', p_answer
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.advance_exercise_attempt(p_attempt_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_attempt public.exercise_attempts%rowtype;
  v_content jsonb;
  v_next_id text;
  v_next_question jsonb;
BEGIN
  SELECT *
  INTO v_attempt
  FROM public.exercise_attempts
  WHERE id = p_attempt_id
  FOR UPDATE;

  IF NOT FOUND
     OR auth.uid() IS NULL
     OR v_attempt.student_id IS DISTINCT FROM public.exercise_current_student_id() THEN
    RAISE EXCEPTION 'Tentative introuvable ou accès interdit.' USING ERRCODE = '42501';
  END IF;
  IF v_attempt.status <> 'in_progress' THEN
    RAISE EXCEPTION 'Cette tentative est déjà terminée.';
  END IF;
  IF NOT EXISTS (
    SELECT 1
    FROM public.exercise_answers
    WHERE attempt_id = p_attempt_id
      AND question_id = v_attempt.question_order ->> v_attempt.current_question_index
  ) THEN
    RAISE EXCEPTION 'Validez votre réponse avant de passer à la question suivante.';
  END IF;

  IF v_attempt.current_question_index + 1 >= jsonb_array_length(v_attempt.question_order) THEN
    UPDATE public.exercise_attempts
    SET status = 'completed',
        completed_at = now(),
        updated_at = now()
    WHERE id = p_attempt_id;
    RETURN jsonb_build_object('completed', true, 'attempt_id', p_attempt_id);
  END IF;

  SELECT content INTO v_content
  FROM public.exercise_versions
  WHERE id = v_attempt.version_id;

  v_next_id := v_attempt.question_order ->> (v_attempt.current_question_index + 1);
  SELECT q.value INTO v_next_question
  FROM jsonb_array_elements(v_content -> 'questions') AS q(value)
  WHERE q.value ->> 'id' = v_next_id;

  UPDATE public.exercise_attempts
  SET current_question_index = current_question_index + 1,
      current_question_started_at = now(),
      current_question_deadline_at = now() + make_interval(
        secs => (v_next_question ->> 'time_limit_seconds')::integer
      ),
      updated_at = now()
  WHERE id = p_attempt_id;

  RETURN public.exercise_question_for_student(p_attempt_id);
END;
$function$;

-- The student exercise catalogue also follows all active class enrollments.
CREATE OR REPLACE FUNCTION public.list_student_exercises()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_student_id uuid := public.exercise_current_student_id();
  v_result jsonb;
BEGIN
  IF auth.uid() IS NULL OR v_student_id IS NULL THEN
    RAISE EXCEPTION 'Profil étudiant validé introuvable.' USING ERRCODE = '42501';
  END IF;

  SELECT coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', e.id,
        'title', e.title,
        'description', e.description,
        'category', e.category,
        'level', e.level,
        'assigned_at', assigned.assigned_at,
        'attempt_count', (
          SELECT count(*)
          FROM public.exercise_attempts AS at
          WHERE at.exercise_id = e.id
            AND at.student_id = v_student_id
        ),
        'active_attempt_id', (
          SELECT at.id
          FROM public.exercise_attempts AS at
          WHERE at.exercise_id = e.id
            AND at.student_id = v_student_id
            AND at.status = 'in_progress'
          ORDER BY at.started_at DESC
          LIMIT 1
        )
      )
      ORDER BY assigned.assigned_at DESC
    ),
    '[]'::jsonb
  )
  INTO v_result
  FROM public.exercises AS e
  JOIN (
    SELECT a.exercise_id, min(a.assigned_at) AS assigned_at
    FROM public.exercise_class_assignments AS a
    JOIN public.class_enrollments AS ce
      ON ce.class_id = a.class_id
     AND ce.student_id = v_student_id
     AND ce.status = 'active'
    GROUP BY a.exercise_id
  ) AS assigned ON assigned.exercise_id = e.id
  WHERE e.status = 'published';

  RETURN v_result;
END;
$function$;

REVOKE ALL ON FUNCTION public.start_exercise_attempt(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.submit_exercise_answer(uuid, jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.advance_exercise_attempt(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.list_student_exercises() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.start_exercise_attempt(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.submit_exercise_answer(uuid, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.advance_exercise_attempt(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.list_student_exercises() TO authenticated;

NOTIFY pgrst, 'reload schema';
