-- P0-08C.5.2: scope quiz, attendance, retries and result visibility to all target classes.
-- Class IDs are TEXT in quizzes for legacy compatibility; malformed UUIDs fail closed.

CREATE OR REPLACE FUNCTION private.try_uuid(p_value text)
RETURNS uuid
LANGUAGE plpgsql
IMMUTABLE
STRICT
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF btrim(p_value) = '' THEN
    RETURN NULL;
  END IF;
  RETURN btrim(p_value)::uuid;
EXCEPTION WHEN invalid_text_representation THEN
  RETURN NULL;
END;
$function$;

CREATE OR REPLACE FUNCTION private.is_staff()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT auth.uid() IS NOT NULL
     AND (
       private.is_admin()
       OR EXISTS (
         SELECT 1
         FROM private.user_roles AS r
         WHERE r.user_id = auth.uid()
           AND r.role = 'teacher'
       )
     );
$function$;

CREATE OR REPLACE FUNCTION private.can_manage_quiz_classes(
  p_class_id text,
  p_class_ids text[]
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  WITH targets AS (
    SELECT unnest(
      coalesce(nullif(p_class_ids, ARRAY[]::text[]), ARRAY[p_class_id])
    ) AS class_text
  )
  SELECT private.is_admin()
    OR (
      EXISTS (SELECT 1 FROM targets)
      AND NOT EXISTS (
        SELECT 1
        FROM targets AS t
        WHERE private.try_uuid(t.class_text) IS NULL
           OR NOT EXISTS (
             SELECT 1 FROM public.classes AS c
             WHERE c.id = private.try_uuid(t.class_text)
           )
           OR NOT private.is_teacher_of_class(private.try_uuid(t.class_text))
      )
    );
$function$;

CREATE OR REPLACE FUNCTION private.can_manage_quiz(p_quiz_id text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.quizzes AS q
    WHERE q.id = p_quiz_id
      AND private.can_manage_quiz_classes(q.class_id, q.class_ids)
  );
$function$;

CREATE OR REPLACE FUNCTION private.can_manage_quiz_class(
  p_quiz_id text,
  p_class_id text
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT private.can_manage_quiz(p_quiz_id)
     AND private.try_uuid(p_class_id) IS NOT NULL
     AND (private.is_admin() OR private.is_teacher_of_class(private.try_uuid(p_class_id)))
     AND EXISTS (
       SELECT 1
       FROM public.quizzes AS q
       WHERE q.id = p_quiz_id
         AND p_class_id = ANY(
           coalesce(nullif(q.class_ids, ARRAY[]::text[]), ARRAY[q.class_id])
         )
     );
$function$;

REVOKE ALL ON FUNCTION private.try_uuid(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION private.is_staff() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.can_manage_quiz_classes(text, text[]) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.can_manage_quiz(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.can_manage_quiz_class(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.is_staff() TO authenticated;
GRANT EXECUTE ON FUNCTION private.can_manage_quiz_classes(text, text[]) TO authenticated;
GRANT EXECUTE ON FUNCTION private.can_manage_quiz(text) TO authenticated;
GRANT EXECUTE ON FUNCTION private.can_manage_quiz_class(text, text) TO authenticated;

COMMENT ON FUNCTION private.can_manage_quiz(text) IS
  'Admin globally; teacher only when every class targeted by the quiz is valid and explicitly assigned.';
COMMENT ON FUNCTION private.can_manage_quiz_class(text, text) IS
  'Requires complete quiz scope plus an explicit teacher assignment to the requested target class.';

-- Preserve the legacy helper contract as a staff identity check only.
-- It is no longer an authorization decision for a specific quiz.
CREATE OR REPLACE FUNCTION public.quiz_is_teacher()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT private.is_staff();
$function$;

CREATE OR REPLACE FUNCTION public.is_quiz_teacher()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT private.is_staff();
$function$;

-- A staff account cannot also use the student RPC surface by supplying an
-- e-mail that happens to match a student record.
CREATE OR REPLACE FUNCTION public.quiz_current_student_id()
RETURNS text
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  v_id text;
BEGIN
  IF auth.role() <> 'authenticated'
     OR auth.uid() IS NULL
     OR private.is_staff()
     OR v_email = '' THEN
    RAISE EXCEPTION 'Session étudiant authentifiée requise.' USING ERRCODE = '42501';
  END IF;

  SELECT s.id::text
  INTO v_id
  FROM public.students AS s
  WHERE lower(s.email) = v_email
    AND coalesce(s.validation_status, 'approved') = 'approved'
  ORDER BY s.created_at DESC
  LIMIT 1;

  IF v_id IS NULL THEN
    RAISE EXCEPTION 'Aucune fiche étudiant associée à cette session.' USING ERRCODE = '42501';
  END IF;
  RETURN v_id;
END;
$function$;


-- RLS-safe student ownership predicates. They short-circuit staff sessions
-- before calling quiz_current_student_id(), even when PostgreSQL reorders
-- policy subqueries during planning.
CREATE OR REPLACE FUNCTION private.student_owns_quiz_row(p_student_id text)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF auth.uid() IS NULL OR private.is_staff() THEN
    RETURN false;
  END IF;
  RETURN p_student_id IS NOT DISTINCT FROM public.quiz_current_student_id();
END;
$function$;

CREATE OR REPLACE FUNCTION private.student_owns_quiz_launch(p_launch_id uuid)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_student_id text;
BEGIN
  IF auth.uid() IS NULL OR private.is_staff() THEN
    RETURN false;
  END IF;
  v_student_id := public.quiz_current_student_id();
  RETURN EXISTS (
    SELECT 1
    FROM public.quiz_participants AS p
    WHERE p.launch_id = p_launch_id
      AND p.student_id = v_student_id
  );
END;
$function$;

REVOKE ALL ON FUNCTION private.student_owns_quiz_row(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.student_owns_quiz_launch(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.student_owns_quiz_row(text) TO authenticated;
GRANT EXECUTE ON FUNCTION private.student_owns_quiz_launch(uuid) TO authenticated;

-- The student catalogue contains sanitized questions, but is never a staff bypass.
CREATE OR REPLACE FUNCTION public.get_student_quiz_catalog()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  v_student_id uuid;
  v_result jsonb;
BEGIN
  IF auth.role() <> 'authenticated' OR auth.uid() IS NULL OR private.is_staff() OR v_email = '' THEN
    RETURN '[]'::jsonb;
  END IF;

  SELECT s.id INTO v_student_id
  FROM public.students AS s
  WHERE lower(s.email) = v_email
    AND coalesce(s.validation_status, 'approved') = 'approved'
  ORDER BY s.created_at DESC
  LIMIT 1;

  SELECT coalesce(jsonb_agg(
    jsonb_build_object(
      'id', q.id,
      'public_id', q.public_id,
      'is_public', q.is_public,
      'attendance_mode', q.attendance_mode,
      'class_id', q.class_id,
      'class_ids', q.class_ids,
      'category', q.category,
      'level', q.level,
      'title', q.title,
      'description', q.description,
      'created_at', q.created_at,
      'duration_minutes', q.duration_minutes,
      'status', q.status,
      'launched_at', q.launched_at,
      'expires_at', q.expires_at,
      'questions', public.quiz_sanitize_questions(q.questions),
      'total_points', q.total_points
    ) ORDER BY q.created_at DESC
  ), '[]'::jsonb)
  INTO v_result
  FROM public.quizzes AS q
  WHERE (
    (q.is_public = TRUE AND q.public_id IS NOT NULL)
    OR (
      v_student_id IS NOT NULL
      AND q.status IN ('launched', 'closed')
      AND (
        EXISTS (
          SELECT 1
          FROM public.class_enrollments AS ce
          WHERE ce.student_id = v_student_id
            AND ce.status = 'active'
            AND ce.class_id::text = ANY(
              coalesce(nullif(q.class_ids, ARRAY[]::text[]), ARRAY[q.class_id])
            )
        )
        OR EXISTS (
          SELECT 1
          FROM public.quiz_submissions AS sub
          WHERE sub.quiz_id = q.id
            AND sub.student_id = v_student_id::text
        )
      )
    )
  );

  RETURN coalesce(v_result, '[]'::jsonb);
END;
$function$;

-- Trigger guard protects privileged SECURITY DEFINER RPCs as well as direct DML.
CREATE OR REPLACE FUNCTION private.guard_quiz_resource_write()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_quiz_id text;
  v_student_id text;
  v_row_student_id text;
  v_old_student_id text;
  v_old_quiz_id text;
  v_new_row jsonb;
  v_old_row jsonb;
BEGIN
  IF coalesce(auth.role(), '') = 'service_role' THEN
    IF TG_OP = 'DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
  END IF;

  IF TG_TABLE_NAME = 'quizzes' THEN
    IF TG_OP = 'INSERT' THEN
      v_new_row := to_jsonb(NEW);
      IF NOT private.can_manage_quiz_classes(NEW.class_id, NEW.class_ids) THEN
        RAISE EXCEPTION 'Vous devez être affecté à toutes les classes du quiz.'
          USING ERRCODE = '42501';
      END IF;
      RETURN NEW;
    ELSIF TG_OP = 'UPDATE' THEN
      v_old_row := to_jsonb(OLD);
      v_new_row := to_jsonb(NEW);
      IF NOT private.can_manage_quiz(OLD.id) THEN
        RAISE EXCEPTION 'Vous ne gérez pas toutes les classes de ce quiz.'
          USING ERRCODE = '42501';
      END IF;
      IF NOT private.can_manage_quiz_classes(NEW.class_id, NEW.class_ids) THEN
        RAISE EXCEPTION 'Vous devez être affecté à toutes les classes ciblées.'
          USING ERRCODE = '42501';
      END IF;
      RETURN NEW;
    ELSE
      IF NOT private.can_manage_quiz(OLD.id) THEN
        RAISE EXCEPTION 'Vous ne gérez pas toutes les classes de ce quiz.'
          USING ERRCODE = '42501';
      END IF;
      RETURN OLD;
    END IF;
  END IF;

  IF TG_OP = 'DELETE' THEN
    v_old_row := to_jsonb(OLD);
    v_quiz_id := v_old_row ->> 'quiz_id';
    v_old_student_id := v_old_row ->> 'student_id';
  ELSE
    v_new_row := to_jsonb(NEW);
    v_quiz_id := v_new_row ->> 'quiz_id';
    v_row_student_id := v_new_row ->> 'student_id';
  END IF;

  IF private.is_staff() THEN
    IF NOT private.can_manage_quiz(v_quiz_id) THEN
      RAISE EXCEPTION 'Vous ne gérez pas toutes les classes de ce quiz.'
        USING ERRCODE = '42501';
    END IF;
    IF TG_OP = 'DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
  END IF;

  IF auth.uid() IS NULL OR TG_TABLE_NAME NOT IN (
    'quiz_submissions', 'quiz_attempts', 'quiz_participants'
  ) THEN
    RAISE EXCEPTION 'Écriture quiz réservée au personnel autorisé ou à l''élève propriétaire.'
      USING ERRCODE = '42501';
  END IF;

  IF TG_TABLE_NAME = 'quiz_participants' AND TG_OP <> 'UPDATE' THEN
    RAISE EXCEPTION 'Un élève ne peut pas créer ou supprimer une participation.'
      USING ERRCODE = '42501';
  END IF;
  IF TG_TABLE_NAME IN ('quiz_submissions', 'quiz_attempts')
     AND TG_OP NOT IN ('INSERT', 'UPDATE') THEN
    RAISE EXCEPTION 'Opération interdite sur l''historique de tentative.'
      USING ERRCODE = '42501';
  END IF;

  v_student_id := public.quiz_current_student_id();
  IF v_row_student_id IS DISTINCT FROM v_student_id THEN
    RAISE EXCEPTION 'Une tentative ne peut être écrite que par son propriétaire.'
      USING ERRCODE = '42501';
  END IF;
  IF TG_OP = 'UPDATE' THEN
    v_old_row := to_jsonb(OLD);
    v_old_student_id := v_old_row ->> 'student_id';
    v_old_quiz_id := v_old_row ->> 'quiz_id';
    IF v_old_student_id IS DISTINCT FROM v_student_id
       OR v_old_quiz_id IS DISTINCT FROM v_quiz_id THEN
      RAISE EXCEPTION 'Le propriétaire et le quiz d''une tentative sont immuables.'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.quizzes AS q
    JOIN public.class_enrollments AS ce
      ON ce.student_id::text = v_student_id
     AND ce.status = 'active'
     AND ce.class_id::text = ANY(
       coalesce(nullif(q.class_ids, ARRAY[]::text[]), ARRAY[q.class_id])
     )
    WHERE q.id = v_quiz_id
  ) THEN
    RAISE EXCEPTION 'Inscription active requise pour ce quiz.'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION private.guard_quiz_resource_write() FROM PUBLIC, anon, authenticated;

-- Replace every historical policy on the quiz/result tables. No global teacher
-- policy is left behind; permissive RLS policies are OR-combined by PostgreSQL.
DO $function$
DECLARE
  v_table text;
  v_policy record;
BEGIN
  FOREACH v_table IN ARRAY ARRAY[
    'quizzes', 'quiz_submissions', 'quiz_attempts',
    'quiz_participants', 'quiz_launches', 'quiz_retry_grants'
  ] LOOP
    FOR v_policy IN
      SELECT policyname
      FROM pg_policies
      WHERE schemaname = 'public' AND tablename = v_table
    LOOP
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', v_policy.policyname, v_table);
    END LOOP;
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', v_table);
  END LOOP;
END;
$function$;

CREATE POLICY quiz_teacher_manage_scoped ON public.quizzes
FOR ALL TO authenticated
USING (private.can_manage_quiz(id))
WITH CHECK (private.can_manage_quiz_classes(class_id, class_ids));

CREATE POLICY quiz_submission_read_scoped ON public.quiz_submissions
FOR SELECT TO authenticated
USING (
  private.can_manage_quiz(quiz_id)
  OR private.student_owns_quiz_row(student_id)
);
CREATE POLICY quiz_submission_teacher_insert ON public.quiz_submissions
FOR INSERT TO authenticated
WITH CHECK (private.can_manage_quiz(quiz_id));
CREATE POLICY quiz_submission_teacher_update ON public.quiz_submissions
FOR UPDATE TO authenticated
USING (private.can_manage_quiz(quiz_id))
WITH CHECK (private.can_manage_quiz(quiz_id));
CREATE POLICY quiz_submission_teacher_delete ON public.quiz_submissions
FOR DELETE TO authenticated
USING (private.can_manage_quiz(quiz_id));

CREATE POLICY quiz_attempts_read_scoped ON public.quiz_attempts
FOR SELECT TO authenticated
USING (
  CASE WHEN private.is_staff()
    THEN private.can_manage_quiz(quiz_id)
    ELSE student_id = public.quiz_current_student_id()
  END
);
CREATE POLICY quiz_participants_read_scoped ON public.quiz_participants
FOR SELECT TO authenticated
USING (
  CASE WHEN private.is_staff()
    THEN private.can_manage_quiz(quiz_id)
    ELSE student_id = public.quiz_current_student_id()
  END
);
CREATE POLICY quiz_launches_read_scoped ON public.quiz_launches
FOR SELECT TO authenticated
USING (
  private.can_manage_quiz(quiz_id)
  OR private.student_owns_quiz_launch(id)
);
CREATE POLICY quiz_retry_grants_read_scoped ON public.quiz_retry_grants
FOR SELECT TO authenticated
USING (
  CASE WHEN private.is_staff()
    THEN private.can_manage_quiz(quiz_id)
    ELSE student_id = public.quiz_current_student_id()
  END
);

-- Row-level write guards run even inside SECURITY DEFINER RPCs.
DROP TRIGGER IF EXISTS quiz_scope_write_guard ON public.quizzes;
CREATE TRIGGER quiz_scope_write_guard
BEFORE INSERT OR UPDATE OR DELETE ON public.quizzes
FOR EACH ROW EXECUTE FUNCTION private.guard_quiz_resource_write();

DROP TRIGGER IF EXISTS quiz_submissions_scope_write_guard ON public.quiz_submissions;
CREATE TRIGGER quiz_submissions_scope_write_guard
BEFORE INSERT OR UPDATE OR DELETE ON public.quiz_submissions
FOR EACH ROW EXECUTE FUNCTION private.guard_quiz_resource_write();

DROP TRIGGER IF EXISTS quiz_attempts_scope_write_guard ON public.quiz_attempts;
CREATE TRIGGER quiz_attempts_scope_write_guard
BEFORE INSERT OR UPDATE OR DELETE ON public.quiz_attempts
FOR EACH ROW EXECUTE FUNCTION private.guard_quiz_resource_write();

DROP TRIGGER IF EXISTS quiz_participants_scope_write_guard ON public.quiz_participants;
CREATE TRIGGER quiz_participants_scope_write_guard
BEFORE INSERT OR UPDATE OR DELETE ON public.quiz_participants
FOR EACH ROW EXECUTE FUNCTION private.guard_quiz_resource_write();

DROP TRIGGER IF EXISTS quiz_launches_scope_write_guard ON public.quiz_launches;
CREATE TRIGGER quiz_launches_scope_write_guard
BEFORE INSERT OR UPDATE OR DELETE ON public.quiz_launches
FOR EACH ROW EXECUTE FUNCTION private.guard_quiz_resource_write();

DROP TRIGGER IF EXISTS quiz_retry_grants_scope_write_guard ON public.quiz_retry_grants;
CREATE TRIGGER quiz_retry_grants_scope_write_guard
BEFORE INSERT OR UPDATE OR DELETE ON public.quiz_retry_grants
FOR EACH ROW EXECUTE FUNCTION private.guard_quiz_resource_write();

-- The retry RPCs can return an existing grant without writing. They therefore
-- need an explicit resource check before any lookup, not only a trigger guard.
CREATE OR REPLACE FUNCTION public.grant_quiz_retry(
  p_quiz_id TEXT,
  p_student_id TEXT,
  p_reason TEXT,
  p_launch_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  v_quiz public.quizzes%ROWTYPE;
  v_grant public.quiz_retry_grants%ROWTYPE;
  v_launch public.quiz_launches%ROWTYPE;
  v_class_id TEXT;
BEGIN
  IF NOT private.can_manage_quiz(p_quiz_id) THEN
    RAISE EXCEPTION 'Autorisation professeur requise.';
  END IF;
  IF btrim(coalesce(p_reason, '')) = '' THEN
    RAISE EXCEPTION 'Le motif est obligatoire.';
  END IF;

  -- Serialize all grant operations for this quiz to make the duplicate check
  -- safe even when two teacher requests arrive at nearly the same time.
  SELECT * INTO v_quiz
  FROM public.quizzes
  WHERE id = p_quiz_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Quiz introuvable.';
  END IF;

  SELECT ce.class_id::text INTO v_class_id
  FROM public.class_enrollments ce
  JOIN public.students s
    ON s.id = ce.student_id
   AND s.validation_status = 'approved'
  WHERE ce.student_id::text = p_student_id
    AND ce.status = 'active'
    AND ce.class_id::text = ANY(
      coalesce(nullif(v_quiz.class_ids, ARRAY[]::text[]), ARRAY[v_quiz.class_id])
    )
  ORDER BY ce.started_at DESC NULLS LAST, ce.created_at DESC
  LIMIT 1;

  IF v_class_id IS NULL THEN
    RAISE EXCEPTION 'Cet élève n’appartient pas aux classes autorisées de ce quiz.';
  END IF;

  IF p_launch_id IS NOT NULL THEN
    SELECT * INTO v_launch
    FROM public.quiz_launches
    WHERE id = p_launch_id
      AND quiz_id = p_quiz_id
    FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Le lancement ciblé ne correspond pas à ce quiz.';
    END IF;
    IF v_launch.status <> 'launched' OR v_launch.closed_at IS NOT NULL THEN
      v_launch.id := NULL;
    END IF;
  ELSE
    SELECT * INTO v_launch
    FROM public.quiz_launches
    WHERE quiz_id = p_quiz_id
      AND status = 'launched'
      AND closed_at IS NULL
    ORDER BY launched_at DESC
    LIMIT 1
    FOR UPDATE;
  END IF;

  -- If the quiz is currently closed, open a fresh launch first. A new launch
  -- is the only way to issue a new second chance after the previous one.
  IF v_launch.id IS NULL THEN
    PERFORM public.launch_quiz_with_presence(p_quiz_id);
    SELECT * INTO v_launch
    FROM public.quiz_launches
    WHERE quiz_id = p_quiz_id
      AND status = 'launched'
      AND closed_at IS NULL
    ORDER BY launched_at DESC
    LIMIT 1
    FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Impossible de créer un nouveau lancement pour cette seconde chance.';
    END IF;
  END IF;

  -- Idempotency: an existing grant (used, unused or revoked) means the
  -- authorization has already been issued for this launch. Never duplicate it.
  SELECT * INTO v_grant
  FROM public.quiz_retry_grants
  WHERE quiz_id = p_quiz_id
    AND student_id = p_student_id
    AND launch_id = v_launch.id
  ORDER BY created_at, id
  LIMIT 1
  FOR UPDATE;

  IF FOUND THEN
    RETURN jsonb_build_object(
      'id', v_grant.id,
      'quiz_id', v_grant.quiz_id,
      'student_id', v_grant.student_id,
      'launch_id', v_launch.id,
      'granted', 0,
      'already_granted', TRUE
    );
  END IF;

  INSERT INTO public.quiz_retry_grants (
    quiz_id, student_id, granted_by, reason, launch_id
  )
  VALUES (
    p_quiz_id, p_student_id, auth.uid(), btrim(p_reason), v_launch.id
  )
  RETURNING * INTO v_grant;

  INSERT INTO public.quiz_participants (
    launch_id, quiz_id, student_id, class_id, presence_status,
    presence_confirmed_at, attendance_locked_at, presence_deadline_at,
    final_status, final_score, updated_at
  )
  VALUES (
    v_launch.id, p_quiz_id, p_student_id, v_class_id, 'retry_authorized',
    NULL, NULL, NULL, NULL, NULL, clock_timestamp()
  )
  ON CONFLICT (quiz_id, student_id)
  DO UPDATE SET
    launch_id = EXCLUDED.launch_id,
    class_id = EXCLUDED.class_id,
    presence_status = 'retry_authorized',
    presence_confirmed_at = NULL,
    attendance_locked_at = NULL,
    presence_deadline_at = NULL,
    final_status = NULL,
    final_score = NULL,
    updated_at = clock_timestamp();

  UPDATE public.quizzes
  SET status = 'launched',
      launched_at = v_launch.launched_at,
      expires_at = NULL
  WHERE id = p_quiz_id;

  RETURN jsonb_build_object(
    'id', v_grant.id,
    'quiz_id', v_grant.quiz_id,
    'student_id', v_grant.student_id,
    'launch_id', v_launch.id,
    'granted', 1,
    'already_granted', FALSE
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.grant_quiz_retry_for_class(
  p_quiz_id TEXT,
  p_class_id TEXT,
  p_reason TEXT DEFAULT NULL,
  p_max_attempts INTEGER DEFAULT 1
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_student TEXT;
  v_grant JSONB;
  v_granted INTEGER := 0;
  v_skipped INTEGER := 0;
BEGIN
  IF NOT private.can_manage_quiz_class(p_quiz_id, p_class_id) THEN
    RAISE EXCEPTION 'Seul le professeur peut accorder une seconde chance.';
  END IF;
  IF btrim(coalesce(p_reason, '')) = '' THEN
    RAISE EXCEPTION 'Le motif est obligatoire.';
  END IF;
  IF NOT EXISTS (
    SELECT 1
    FROM public.quizzes q
    WHERE q.id = p_quiz_id
      AND p_class_id = ANY(coalesce(nullif(q.class_ids, ARRAY[]::text[]), ARRAY[q.class_id]))
  ) THEN
    RAISE EXCEPTION 'Cette classe ne fait pas partie du quiz sélectionné.';
  END IF;

  FOR v_student IN
    SELECT DISTINCT ce.student_id::text
    FROM public.class_enrollments ce
    JOIN public.students s
      ON s.id = ce.student_id
     AND s.validation_status = 'approved'
    WHERE ce.class_id::text = p_class_id
      AND ce.status = 'active'
  LOOP
    v_grant := public.grant_quiz_retry(p_quiz_id, v_student, p_reason, NULL);
    IF coalesce((v_grant ->> 'granted')::integer, 0) = 1 THEN
      UPDATE public.quiz_retry_grants
      SET max_attempts = greatest(1, p_max_attempts)
      WHERE id = (v_grant ->> 'id')::uuid;
      v_granted := v_granted + 1;
    ELSE
      v_skipped := v_skipped + 1;
    END IF;
  END LOOP;

  RETURN jsonb_build_object('granted', v_granted, 'already_granted', v_skipped);
END;
$function$;

CREATE OR REPLACE FUNCTION public.grant_quiz_retry(
  p_quiz_id TEXT,
  p_student_ids JSONB,
  p_reason TEXT DEFAULT NULL,
  p_max_attempts INTEGER DEFAULT 1
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_student TEXT;
  v_grant JSONB;
  v_granted INTEGER := 0;
  v_skipped INTEGER := 0;
BEGIN
  IF NOT private.can_manage_quiz(p_quiz_id) THEN
    RAISE EXCEPTION 'Seul le professeur peut accorder une seconde chance.';
  END IF;
  IF btrim(coalesce(p_reason, '')) = '' THEN
    RAISE EXCEPTION 'Le motif est obligatoire.';
  END IF;

  FOR v_student IN
    SELECT DISTINCT jsonb_array_elements_text(coalesce(p_student_ids, '[]'::jsonb))
  LOOP
    v_grant := public.grant_quiz_retry(p_quiz_id, v_student, p_reason, NULL);
    IF coalesce((v_grant ->> 'granted')::integer, 0) = 1 THEN
      UPDATE public.quiz_retry_grants
      SET max_attempts = greatest(1, p_max_attempts)
      WHERE id = (v_grant ->> 'id')::uuid;
      v_granted := v_granted + 1;
    ELSE
      v_skipped := v_skipped + 1;
    END IF;
  END LOOP;

  RETURN jsonb_build_object('granted', v_granted, 'already_granted', v_skipped);
END;
$function$;

REVOKE ALL ON FUNCTION public.quiz_is_teacher() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_quiz_teacher() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.quiz_current_student_id() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_student_quiz_catalog() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.quiz_is_teacher() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_quiz_teacher() TO authenticated;
GRANT EXECUTE ON FUNCTION public.quiz_current_student_id() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_student_quiz_catalog() TO authenticated;

NOTIFY pgrst, 'reload schema';
