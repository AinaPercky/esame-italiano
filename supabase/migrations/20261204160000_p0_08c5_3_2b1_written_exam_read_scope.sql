-- P0-08C.5.3.2B1: class-scoped read access for written exams.
-- Management writes stay admin-only until the scoped RPC phase (B2); no student
-- attempt, answer, score, integrity event or published version is rewritten.

CREATE OR REPLACE FUNCTION private.can_manage_written_exam_classes(p_class_ids uuid[])
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $function$
  SELECT private.is_admin()
    OR (
      coalesce(cardinality(p_class_ids),0) > 0
      AND NOT EXISTS (
        SELECT 1 FROM unnest(p_class_ids) requested(class_id)
        WHERE requested.class_id IS NULL
           OR NOT private.is_teacher_of_class(requested.class_id)
      )
    );
$function$;

CREATE OR REPLACE FUNCTION private.can_manage_written_exam(p_exam_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.written_exams e WHERE e.id = p_exam_id
  )
  AND (
    private.is_admin()
    OR (
      p_exam_id IS NOT NULL
      AND EXISTS (
        SELECT 1
        FROM (
          SELECT ec.class_id
          FROM public.written_exam_classes ec
          WHERE ec.exam_id = p_exam_id
          UNION
          SELECT vc.class_id
          FROM public.written_exam_versions v
          JOIN public.written_exam_version_classes vc ON vc.version_id = v.id
          WHERE v.exam_id = p_exam_id
        ) targets
      )
      AND NOT EXISTS (
        SELECT 1
        FROM (
          SELECT ec.class_id
          FROM public.written_exam_classes ec
          WHERE ec.exam_id = p_exam_id
          UNION
          SELECT vc.class_id
          FROM public.written_exam_versions v
          JOIN public.written_exam_version_classes vc ON vc.version_id = v.id
          WHERE v.exam_id = p_exam_id
        ) targets
        WHERE NOT private.is_teacher_of_class(targets.class_id)
      )
    )
  );
$function$;

CREATE OR REPLACE FUNCTION private.can_manage_written_version(p_version_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.written_exam_versions v WHERE v.id = p_version_id
  )
  AND (
    private.is_admin()
    OR (
      EXISTS (
        SELECT 1 FROM public.written_exam_versions v
        WHERE v.id = p_version_id
          AND private.can_manage_written_exam(v.exam_id)
      )
      AND (
        NOT EXISTS (
          SELECT 1 FROM public.written_exam_version_classes vc
          WHERE vc.version_id = p_version_id
        )
        OR NOT EXISTS (
          SELECT 1 FROM public.written_exam_version_classes vc
          WHERE vc.version_id = p_version_id
            AND NOT private.is_teacher_of_class(vc.class_id)
        )
      )
    )
  );
$function$;

CREATE OR REPLACE FUNCTION private.written_exam_student_in_version(
  p_version_id uuid,
  p_student_id uuid
)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.written_exam_versions v
    JOIN public.students s ON s.id = p_student_id
    WHERE v.id = p_version_id
      AND (
        EXISTS (
          SELECT 1 FROM public.written_exam_version_classes vc
          WHERE vc.version_id = v.id
            AND (
              s.class_id = vc.class_id
              OR EXISTS (
                SELECT 1 FROM public.class_enrollments ce
                WHERE ce.student_id = s.id
                  AND ce.class_id = vc.class_id
                  AND ce.status = 'active'
              )
            )
        )
        OR (
          NOT EXISTS (
            SELECT 1 FROM public.written_exam_version_classes vc
            WHERE vc.version_id = v.id
          )
          AND EXISTS (
            SELECT 1 FROM public.written_exam_classes ec
            WHERE ec.exam_id = v.exam_id
              AND (
                s.class_id = ec.class_id
                OR EXISTS (
                  SELECT 1 FROM public.class_enrollments ce
                  WHERE ce.student_id = s.id
                    AND ce.class_id = ec.class_id
                    AND ce.status = 'active'
                )
              )
          )
        )
      )
  );
$function$;

CREATE OR REPLACE FUNCTION private.can_manage_written_attempt(p_attempt_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $function$
  SELECT private.is_admin()
    OR EXISTS (
      SELECT 1
      FROM public.written_exam_attempts a
      WHERE a.id = p_attempt_id
        AND private.can_manage_written_version(a.version_id)
        AND private.written_exam_student_in_version(a.version_id,a.student_id)
    );
$function$;

REVOKE ALL ON FUNCTION private.can_manage_written_exam_classes(uuid[]) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.can_manage_written_exam(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.can_manage_written_version(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.written_exam_student_in_version(uuid,uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.can_manage_written_attempt(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.can_manage_written_exam_classes(uuid[]) TO authenticated;
GRANT EXECUTE ON FUNCTION private.can_manage_written_exam(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION private.can_manage_written_version(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION private.written_exam_student_in_version(uuid,uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION private.can_manage_written_attempt(uuid) TO authenticated;

-- The historical helper is used by SECURITY DEFINER write RPCs. Keep those
-- writes administrator-only until B2 replaces each RPC with a scoped guard.
CREATE OR REPLACE FUNCTION public.written_exam_is_teacher()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $function$
  SELECT private.is_admin();
$function$;
REVOKE ALL ON FUNCTION public.written_exam_is_teacher() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.written_exam_is_teacher() TO authenticated;

DO $function$
DECLARE
  v_table text;
  v_policy record;
BEGIN
  FOREACH v_table IN ARRAY ARRAY[
    'written_exams',
    'written_exam_classes',
    'written_exam_versions',
    'written_exam_version_classes',
    'written_exam_sections',
    'written_exam_questions',
    'written_exam_answer_keys',
    'written_exam_attempts',
    'written_exam_section_results',
    'written_exam_integrity_events'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',v_table);
    FOR v_policy IN
      SELECT policyname
      FROM pg_policies
      WHERE schemaname='public' AND tablename=v_table
    LOOP
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I',v_policy.policyname,v_table);
    END LOOP;
    EXECUTE format(
      'CREATE POLICY written_admin_all ON public.%I FOR ALL TO authenticated USING (private.is_admin()) WITH CHECK (private.is_admin())',
      v_table
    );
  END LOOP;
END;
$function$;

-- Teacher SELECT is scoped to the complete class set of the exam/version.
-- No teacher write policy is added in this phase.
CREATE POLICY written_teacher_read_exam
ON public.written_exams FOR SELECT TO authenticated
USING (private.can_manage_written_exam(id));

CREATE POLICY written_teacher_read_exam_classes
ON public.written_exam_classes FOR SELECT TO authenticated
USING (
  private.can_manage_written_exam(exam_id)
  AND private.is_teacher_of_class(class_id)
);

CREATE POLICY written_teacher_read_versions
ON public.written_exam_versions FOR SELECT TO authenticated
USING (private.can_manage_written_exam(exam_id));

CREATE POLICY written_teacher_read_version_classes
ON public.written_exam_version_classes FOR SELECT TO authenticated
USING (
  private.can_manage_written_version(version_id)
  AND private.is_teacher_of_class(class_id)
);

CREATE POLICY written_teacher_read_sections
ON public.written_exam_sections FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.written_exam_versions v
    WHERE v.id = written_exam_sections.version_id
      AND private.can_manage_written_version(v.id)
  )
);

CREATE POLICY written_teacher_read_questions
ON public.written_exam_questions FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.written_exam_sections s
    JOIN public.written_exam_versions v ON v.id = s.version_id
    WHERE s.id = written_exam_questions.section_id
      AND private.can_manage_written_version(v.id)
  )
);

CREATE POLICY written_teacher_read_answer_keys
ON public.written_exam_answer_keys FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.written_exam_questions q
    JOIN public.written_exam_sections s ON s.id = q.section_id
    JOIN public.written_exam_versions v ON v.id = s.version_id
    WHERE q.id = written_exam_answer_keys.question_id
      AND private.can_manage_written_version(v.id)
  )
);

CREATE POLICY written_teacher_read_attempts
ON public.written_exam_attempts FOR SELECT TO authenticated
USING (private.can_manage_written_attempt(id));

CREATE POLICY written_teacher_read_section_results
ON public.written_exam_section_results FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.written_exam_attempts a
    JOIN public.written_exam_sections s ON s.id = written_exam_section_results.section_id
    WHERE a.id = written_exam_section_results.attempt_id
      AND s.version_id = a.version_id
      AND private.can_manage_written_attempt(a.id)
  )
);

CREATE POLICY written_teacher_read_integrity_events
ON public.written_exam_integrity_events FOR SELECT TO authenticated
USING (
  private.can_manage_written_attempt(attempt_id)
);

NOTIFY pgrst, 'reload schema';
