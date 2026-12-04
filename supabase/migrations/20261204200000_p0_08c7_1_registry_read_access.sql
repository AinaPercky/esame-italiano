-- P0-08C.7.1: minimal read-only registry access with module-native visibility.
-- No browser write path is opened in this phase. Resource modules remain the
-- owners of their content and authorization rules.

CREATE OR REPLACE FUNCTION private.can_access_pedagogical_quiz(p_quiz_id text)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_student_id text;
BEGIN
  IF p_quiz_id IS NULL OR auth.uid() IS NULL THEN
    RETURN false;
  END IF;

  IF private.is_staff() THEN
    RETURN private.can_manage_quiz(p_quiz_id);
  END IF;

  -- Public quizzes are already included by the native student catalog.
  IF EXISTS (
    SELECT 1
    FROM public.quizzes AS q
    WHERE q.id = p_quiz_id
      AND q.is_public IS TRUE
      AND q.public_id IS NOT NULL
  ) THEN
    RETURN true;
  END IF;

  BEGIN
    v_student_id := public.quiz_current_student_id();
  EXCEPTION WHEN insufficient_privilege THEN
    RETURN false;
  END;

  IF v_student_id IS NULL THEN
    RETURN false;
  END IF;

  RETURN EXISTS (
    SELECT 1
    FROM public.quizzes AS q
    WHERE q.id = p_quiz_id
      AND q.status IN ('launched','closed')
      AND (
        EXISTS (
          SELECT 1
          FROM public.class_enrollments AS ce
          WHERE ce.student_id::text = v_student_id
            AND ce.status = 'active'
            AND ce.class_id::text = ANY(
              coalesce(nullif(q.class_ids, ARRAY[]::text[]), ARRAY[q.class_id])
            )
        )
        OR EXISTS (
          SELECT 1
          FROM public.quiz_submissions AS sub
          WHERE sub.quiz_id = q.id
            AND sub.student_id = v_student_id
        )
      )
  );
END;
$function$;

CREATE OR REPLACE FUNCTION private.can_access_pedagogical_exercise(p_exercise_id uuid)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_student_id uuid;
BEGIN
  IF p_exercise_id IS NULL OR auth.uid() IS NULL THEN
    RETURN false;
  END IF;

  IF private.is_staff() THEN
    RETURN private.can_manage_exercise(p_exercise_id);
  END IF;

  v_student_id := public.exercise_current_student_id();
  IF v_student_id IS NULL THEN
    RETURN false;
  END IF;

  RETURN EXISTS (
    SELECT 1
    FROM public.exercises AS e
    JOIN public.exercise_class_assignments AS a
      ON a.exercise_id = e.id
    JOIN public.class_enrollments AS ce
      ON ce.class_id = a.class_id
     AND ce.student_id = v_student_id
     AND ce.status = 'active'
    WHERE e.id = p_exercise_id
      AND e.status = 'published'
  );
END;
$function$;

CREATE OR REPLACE FUNCTION private.can_access_pedagogical_lesson(p_lesson_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT auth.uid() IS NOT NULL
     AND private.lesson_is_available_to_current_user(p_lesson_id);
$function$;

CREATE OR REPLACE FUNCTION private.can_read_pedagogical_resource(p_resource_id uuid)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_status text;
BEGIN
  IF p_resource_id IS NULL THEN
    RETURN false;
  END IF;

  SELECT r.status
  INTO v_status
  FROM public.pedagogical_resources AS r
  WHERE r.id = p_resource_id;

  IF v_status IS NULL THEN
    RETURN false;
  END IF;

  IF private.is_admin() THEN
    RETURN true;
  END IF;

  IF auth.uid() IS NULL THEN
    RETURN false;
  END IF;

  IF private.is_staff() THEN
    IF v_status = 'archived' THEN
      RETURN false;
    END IF;
    RETURN EXISTS (
      SELECT 1
      FROM public.pedagogical_resource_quizzes AS link
      WHERE link.resource_id = p_resource_id
        AND private.can_access_pedagogical_quiz(link.quiz_id)
    )
    OR EXISTS (
      SELECT 1
      FROM public.pedagogical_resource_exercises AS link
      WHERE link.resource_id = p_resource_id
        AND private.can_access_pedagogical_exercise(link.exercise_id)
    )
    OR EXISTS (
      SELECT 1
      FROM public.pedagogical_resource_lessons AS link
      WHERE link.resource_id = p_resource_id
        AND private.can_access_pedagogical_lesson(link.lesson_id)
    );
  END IF;

  IF v_status <> 'active' THEN
    RETURN false;
  END IF;

  RETURN EXISTS (
    SELECT 1
    FROM public.pedagogical_resource_quizzes AS link
    WHERE link.resource_id = p_resource_id
      AND private.can_access_pedagogical_quiz(link.quiz_id)
  )
  OR EXISTS (
    SELECT 1
    FROM public.pedagogical_resource_exercises AS link
    WHERE link.resource_id = p_resource_id
      AND private.can_access_pedagogical_exercise(link.exercise_id)
  )
  OR EXISTS (
    SELECT 1
    FROM public.pedagogical_resource_lessons AS link
    WHERE link.resource_id = p_resource_id
      AND private.can_access_pedagogical_lesson(link.lesson_id)
  );
END;
$function$;

REVOKE ALL ON FUNCTION private.can_access_pedagogical_quiz(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.can_access_pedagogical_exercise(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.can_access_pedagogical_lesson(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.can_read_pedagogical_resource(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.can_access_pedagogical_quiz(text) TO authenticated;
GRANT EXECUTE ON FUNCTION private.can_access_pedagogical_exercise(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION private.can_access_pedagogical_lesson(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION private.can_read_pedagogical_resource(uuid) TO authenticated;

-- Browser clients receive SELECT only. The service_role remains the only
-- direct write path until dedicated atomic registry RPCs are introduced.
GRANT SELECT ON TABLE
  public.pedagogical_languages,
  public.pedagogical_domains,
  public.pedagogical_difficulties,
  public.pedagogical_objectives,
  public.pedagogical_topics,
  public.pedagogical_tags,
  public.pedagogical_resources,
  public.pedagogical_resource_quizzes,
  public.pedagogical_resource_exercises,
  public.pedagogical_resource_lessons,
  public.pedagogical_resource_tags
TO authenticated;

REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER
ON TABLE
  public.pedagogical_languages,
  public.pedagogical_domains,
  public.pedagogical_difficulties,
  public.pedagogical_objectives,
  public.pedagogical_topics,
  public.pedagogical_tags,
  public.pedagogical_resources,
  public.pedagogical_resource_quizzes,
  public.pedagogical_resource_exercises,
  public.pedagogical_resource_lessons,
  public.pedagogical_resource_tags,
  public.pedagogical_resource_code_counters
FROM PUBLIC, anon, authenticated;

-- Active reference values are safe to read; inactive values remain admin-only.
CREATE POLICY pedagogical_languages_read_active ON public.pedagogical_languages
FOR SELECT TO authenticated
USING (is_active OR private.is_admin());

CREATE POLICY pedagogical_domains_read_active ON public.pedagogical_domains
FOR SELECT TO authenticated
USING (is_active OR private.is_admin());

CREATE POLICY pedagogical_difficulties_read ON public.pedagogical_difficulties
FOR SELECT TO authenticated
USING (true);

CREATE POLICY pedagogical_objectives_read_active ON public.pedagogical_objectives
FOR SELECT TO authenticated
USING (is_active OR private.is_admin());

CREATE POLICY pedagogical_topics_read_active ON public.pedagogical_topics
FOR SELECT TO authenticated
USING (is_active OR private.is_admin());

CREATE POLICY pedagogical_tags_read_active ON public.pedagogical_tags
FOR SELECT TO authenticated
USING (is_active OR private.is_admin());

CREATE POLICY pedagogical_resources_read_scoped ON public.pedagogical_resources
FOR SELECT TO authenticated
USING (private.can_read_pedagogical_resource(id));

CREATE POLICY pedagogical_resource_quizzes_read_scoped ON public.pedagogical_resource_quizzes
FOR SELECT TO authenticated
USING (
  private.can_read_pedagogical_resource(resource_id)
  AND private.can_access_pedagogical_quiz(quiz_id)
);

CREATE POLICY pedagogical_resource_exercises_read_scoped ON public.pedagogical_resource_exercises
FOR SELECT TO authenticated
USING (
  private.can_read_pedagogical_resource(resource_id)
  AND private.can_access_pedagogical_exercise(exercise_id)
);

CREATE POLICY pedagogical_resource_lessons_read_scoped ON public.pedagogical_resource_lessons
FOR SELECT TO authenticated
USING (
  private.can_read_pedagogical_resource(resource_id)
  AND private.can_access_pedagogical_lesson(lesson_id)
);

CREATE POLICY pedagogical_resource_tags_read_scoped ON public.pedagogical_resource_tags
FOR SELECT TO authenticated
USING (private.can_read_pedagogical_resource(resource_id));

COMMENT ON FUNCTION private.can_read_pedagogical_resource(uuid) IS
'Registry family is visible to staff when at least one linked resource is manageable, and to students only when the family is active and at least one linked resource is natively accessible.';

NOTIFY pgrst, 'reload schema';
