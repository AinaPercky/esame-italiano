-- P0-08C.7.2: server-authoritative visibility and paginated registry catalogue.
-- Additive only. Existing module data and access policies remain the source of truth.

CREATE OR REPLACE FUNCTION private.can_manage_pedagogical_resource(p_resource_id uuid)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE v_link_count integer := 0;
BEGIN
  IF auth.uid() IS NULL OR p_resource_id IS NULL THEN RETURN false; END IF;
  IF private.is_admin() THEN
    RETURN EXISTS (SELECT 1 FROM public.pedagogical_resources r WHERE r.id = p_resource_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM private.user_roles ur WHERE ur.user_id = auth.uid() AND ur.role = 'teacher') THEN
    RETURN false;
  END IF;
  SELECT
    (SELECT count(*) FROM public.pedagogical_resource_quizzes x WHERE x.resource_id = p_resource_id)
    + (SELECT count(*) FROM public.pedagogical_resource_exercises x WHERE x.resource_id = p_resource_id)
    + (SELECT count(*) FROM public.pedagogical_resource_lessons x WHERE x.resource_id = p_resource_id)
  INTO v_link_count;
  IF v_link_count = 0 THEN RETURN false; END IF;
  RETURN
    NOT EXISTS (SELECT 1 FROM public.pedagogical_resource_quizzes x WHERE x.resource_id=p_resource_id AND NOT private.can_manage_quiz(x.quiz_id))
    AND NOT EXISTS (SELECT 1 FROM public.pedagogical_resource_exercises x WHERE x.resource_id=p_resource_id AND NOT private.can_manage_exercise(x.exercise_id))
    AND NOT EXISTS (SELECT 1 FROM public.pedagogical_resource_lessons x WHERE x.resource_id=p_resource_id AND NOT private.can_manage_lesson(x.lesson_id));
END;
$function$;

CREATE OR REPLACE FUNCTION private.can_student_view_pedagogical_quiz(p_quiz_id text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT auth.uid() IS NOT NULL
    AND NOT private.is_admin()
    AND NOT EXISTS (SELECT 1 FROM private.user_roles ur WHERE ur.user_id=auth.uid() AND ur.role='teacher')
    AND EXISTS (
      SELECT 1
      FROM public.quizzes q
      WHERE q.id=p_quiz_id
        AND (
          (q.is_public=true AND q.public_id IS NOT NULL)
          OR (
            public.quiz_current_student_id() IS NOT NULL
            AND q.status IN ('launched','closed')
            AND (
              EXISTS (
                SELECT 1 FROM public.students s
                JOIN public.class_enrollments ce ON ce.student_id::text=s.id::text AND ce.status='active'
                WHERE s.id::text=public.quiz_current_student_id()
                  AND ce.class_id::text=ANY(coalesce(nullif(q.class_ids,ARRAY[]::text[]),ARRAY[q.class_id]))
              )
              OR EXISTS (
                SELECT 1 FROM public.quiz_submissions sub
                WHERE sub.quiz_id=q.id AND sub.student_id=public.quiz_current_student_id()
              )
            )
          )
        )
    );
$function$;

CREATE OR REPLACE FUNCTION private.can_student_view_pedagogical_exercise(p_exercise_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT auth.uid() IS NOT NULL
    AND NOT private.is_admin()
    AND NOT EXISTS (SELECT 1 FROM private.user_roles ur WHERE ur.user_id=auth.uid() AND ur.role='teacher')
    AND EXISTS (
      SELECT 1
      FROM public.exercises e
      JOIN public.exercise_class_assignments a ON a.exercise_id=e.id
      JOIN public.class_enrollments ce ON ce.class_id=a.class_id AND ce.status='active'
      WHERE e.id=p_exercise_id AND e.status='published'
        AND ce.student_id::text=public.exercise_current_student_id()::text
    );
$function$;

CREATE OR REPLACE FUNCTION private.can_student_view_pedagogical_lesson(p_lesson_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT auth.uid() IS NOT NULL
    AND NOT private.is_admin()
    AND NOT EXISTS (SELECT 1 FROM private.user_roles ur WHERE ur.user_id=auth.uid() AND ur.role='teacher')
    AND EXISTS (
      SELECT 1 FROM public.lessons l
      WHERE l.id=p_lesson_id AND l.status='published'
        AND private.lesson_is_available_to_current_user(l.id)
    );
$function$;

CREATE OR REPLACE FUNCTION private.can_view_pedagogical_resource(p_resource_id uuid)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF auth.uid() IS NULL OR p_resource_id IS NULL THEN RETURN false; END IF;
  IF private.is_admin()
     OR EXISTS (SELECT 1 FROM private.user_roles ur WHERE ur.user_id=auth.uid() AND ur.role='teacher') THEN
    RETURN private.can_manage_pedagogical_resource(p_resource_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.pedagogical_resources r WHERE r.id=p_resource_id AND r.status='active') THEN
    RETURN false;
  END IF;
  RETURN
    EXISTS (
      SELECT 1 FROM public.pedagogical_resource_quizzes x
      WHERE x.resource_id=p_resource_id AND private.can_student_view_pedagogical_quiz(x.quiz_id)
    )
    OR EXISTS (
      SELECT 1 FROM public.pedagogical_resource_exercises x
      WHERE x.resource_id=p_resource_id AND private.can_student_view_pedagogical_exercise(x.exercise_id)
    )
    OR EXISTS (
      SELECT 1 FROM public.pedagogical_resource_lessons x
      WHERE x.resource_id=p_resource_id AND private.can_student_view_pedagogical_lesson(x.lesson_id)
    );
END;
$function$;

COMMENT ON FUNCTION private.can_manage_pedagogical_resource(uuid) IS
'Admin globally; teacher only when every linked quiz, exercise and lesson is manageable under its native class-scoped authorization. Unlinked families are admin-only.';
COMMENT ON FUNCTION private.can_view_pedagogical_resource(uuid) IS
'Staff visibility follows complete resource-management scope. Students see active families only when at least one linked resource is accessible under its native module rules.';

REVOKE ALL ON FUNCTION private.can_manage_pedagogical_resource(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.can_view_pedagogical_resource(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.can_student_view_pedagogical_quiz(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.can_student_view_pedagogical_exercise(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.can_student_view_pedagogical_lesson(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.can_manage_pedagogical_resource(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION private.can_view_pedagogical_resource(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION private.can_student_view_pedagogical_quiz(text) TO authenticated;
GRANT EXECUTE ON FUNCTION private.can_student_view_pedagogical_exercise(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION private.can_student_view_pedagogical_lesson(uuid) TO authenticated;

-- Defense in depth. Browser roles have no direct table grants; reads are exposed
-- only by the filtered SECURITY DEFINER RPC below.
DROP POLICY IF EXISTS pedagogical_resources_registry_read ON public.pedagogical_resources;
CREATE POLICY pedagogical_resources_registry_read ON public.pedagogical_resources
FOR SELECT TO authenticated USING (private.can_view_pedagogical_resource(id));
DROP POLICY IF EXISTS pedagogical_resource_quizzes_registry_read ON public.pedagogical_resource_quizzes;
CREATE POLICY pedagogical_resource_quizzes_registry_read ON public.pedagogical_resource_quizzes
FOR SELECT TO authenticated USING (private.can_view_pedagogical_resource(resource_id));
DROP POLICY IF EXISTS pedagogical_resource_exercises_registry_read ON public.pedagogical_resource_exercises;
CREATE POLICY pedagogical_resource_exercises_registry_read ON public.pedagogical_resource_exercises
FOR SELECT TO authenticated USING (private.can_view_pedagogical_resource(resource_id));
DROP POLICY IF EXISTS pedagogical_resource_lessons_registry_read ON public.pedagogical_resource_lessons;
CREATE POLICY pedagogical_resource_lessons_registry_read ON public.pedagogical_resource_lessons
FOR SELECT TO authenticated USING (private.can_view_pedagogical_resource(resource_id));

CREATE OR REPLACE FUNCTION public.get_pedagogical_resource_catalog(
  p_page integer DEFAULT 1,
  p_page_size integer DEFAULT 20,
  p_filters jsonb DEFAULT '{}'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_page integer := greatest(coalesce(p_page,1),1);
  v_page_size integer := least(greatest(coalesce(p_page_size,20),1),100);
  v_filters jsonb := coalesce(p_filters,'{}'::jsonb);
  v_is_staff boolean;
  v_total bigint;
  v_items jsonb;
  v_sort text := lower(coalesce(v_filters->>'sort','updated_desc'));
BEGIN
  IF auth.uid() IS NULL OR auth.role()<>'authenticated' THEN
    RAISE EXCEPTION 'Authentification requise.' USING ERRCODE='42501';
  END IF;
  v_is_staff := private.is_admin() OR EXISTS (
    SELECT 1 FROM private.user_roles ur WHERE ur.user_id=auth.uid() AND ur.role='teacher'
  );
  IF v_sort NOT IN ('updated_desc','created_desc','title_asc','code_asc') THEN
    RAISE EXCEPTION 'Tri du catalogue invalide.' USING ERRCODE='22023';
  END IF;
  IF nullif(v_filters->>'format','') IS NOT NULL
     AND v_filters->>'format' NOT IN ('quiz','exercise','lesson') THEN
    RAISE EXCEPTION 'Format de ressource invalide.' USING ERRCODE='22023';
  END IF;

  WITH eligible AS (
    SELECT r.*
    FROM public.pedagogical_resources r
    JOIN public.pedagogical_topics topic ON topic.id=r.topic_id
    WHERE (CASE WHEN v_is_staff THEN private.can_manage_pedagogical_resource(r.id)
                ELSE private.can_view_pedagogical_resource(r.id) END)
      AND (nullif(btrim(v_filters->>'search'),'') IS NULL
        OR r.title ILIKE '%'||btrim(v_filters->>'search')||'%'
        OR r.resource_code ILIKE '%'||btrim(v_filters->>'search')||'%'
        OR topic.label ILIKE '%'||btrim(v_filters->>'search')||'%'
        OR EXISTS (
          SELECT 1 FROM public.pedagogical_resource_tags rt
          JOIN public.pedagogical_tags tag ON tag.id=rt.tag_id
          WHERE rt.resource_id=r.id AND tag.is_active
            AND (tag.label ILIKE '%'||btrim(v_filters->>'search')||'%' OR tag.slug ILIKE '%'||btrim(v_filters->>'search')||'%')
        ))
      AND (nullif(v_filters->>'language','') IS NULL OR r.language_code=v_filters->>'language')
      AND (nullif(v_filters->>'domain','') IS NULL OR r.domain_code=v_filters->>'domain')
      AND (nullif(v_filters->>'level','') IS NULL OR r.cefr_level=v_filters->>'level')
      AND (nullif(v_filters->>'difficulty','') IS NULL OR r.difficulty_code=v_filters->>'difficulty')
      AND (nullif(v_filters->>'objective','') IS NULL OR r.objective_code=v_filters->>'objective')
      AND (nullif(v_filters->>'topic','') IS NULL OR topic.topic_code=v_filters->>'topic')
      AND ((v_is_staff AND (nullif(v_filters->>'status','') IS NULL OR r.status=v_filters->>'status'))
        OR (NOT v_is_staff AND r.status='active'))
      AND (
        nullif(v_filters->>'class_id','') IS NULL
        OR (v_is_staff AND (
          EXISTS (
            SELECT 1 FROM public.pedagogical_resource_quizzes x
            JOIN public.quizzes q ON q.id=x.quiz_id
            WHERE x.resource_id=r.id
              AND v_filters->>'class_id'=ANY(coalesce(nullif(q.class_ids,ARRAY[]::text[]),ARRAY[q.class_id]))
          )
          OR EXISTS (
            SELECT 1 FROM public.pedagogical_resource_exercises x
            JOIN public.exercise_class_assignments a ON a.exercise_id=x.exercise_id
            WHERE x.resource_id=r.id AND a.class_id::text=v_filters->>'class_id'
          )
          OR EXISTS (
            SELECT 1 FROM public.pedagogical_resource_lessons x
            JOIN public.lesson_class_assignments a ON a.lesson_id=x.lesson_id
            WHERE x.resource_id=r.id AND a.class_id::text=v_filters->>'class_id'
          )
        ))
      )
      AND (nullif(v_filters->>'tag','') IS NULL OR EXISTS (
        SELECT 1 FROM public.pedagogical_resource_tags rt
        JOIN public.pedagogical_tags tag ON tag.id=rt.tag_id
        WHERE rt.resource_id=r.id AND tag.slug=v_filters->>'tag' AND tag.is_active
      ))
      AND (
        nullif(v_filters->>'format','') IS NULL
        OR (v_filters->>'format'='quiz' AND EXISTS (
          SELECT 1 FROM public.pedagogical_resource_quizzes x
          WHERE x.resource_id=r.id AND (v_is_staff OR private.can_student_view_pedagogical_quiz(x.quiz_id))
        ))
        OR (v_filters->>'format'='exercise' AND EXISTS (
          SELECT 1 FROM public.pedagogical_resource_exercises x
          WHERE x.resource_id=r.id AND (v_is_staff OR private.can_student_view_pedagogical_exercise(x.exercise_id))
        ))
        OR (v_filters->>'format'='lesson' AND EXISTS (
          SELECT 1 FROM public.pedagogical_resource_lessons x
          WHERE x.resource_id=r.id AND (v_is_staff OR private.can_student_view_pedagogical_lesson(x.lesson_id))
        ))
      )
  )
  SELECT count(*) INTO v_total FROM eligible;

  WITH eligible AS (
    SELECT r.*, topic.label AS topic_label, topic.topic_code
    FROM public.pedagogical_resources r
    JOIN public.pedagogical_topics topic ON topic.id=r.topic_id
    WHERE (CASE WHEN v_is_staff THEN private.can_manage_pedagogical_resource(r.id)
                ELSE private.can_view_pedagogical_resource(r.id) END)
      AND (nullif(btrim(v_filters->>'search'),'') IS NULL
        OR r.title ILIKE '%'||btrim(v_filters->>'search')||'%'
        OR r.resource_code ILIKE '%'||btrim(v_filters->>'search')||'%'
        OR topic.label ILIKE '%'||btrim(v_filters->>'search')||'%'
        OR EXISTS (
          SELECT 1 FROM public.pedagogical_resource_tags rt
          JOIN public.pedagogical_tags tag ON tag.id=rt.tag_id
          WHERE rt.resource_id=r.id AND tag.is_active
            AND (tag.label ILIKE '%'||btrim(v_filters->>'search')||'%' OR tag.slug ILIKE '%'||btrim(v_filters->>'search')||'%')
        ))
      AND (nullif(v_filters->>'language','') IS NULL OR r.language_code=v_filters->>'language')
      AND (nullif(v_filters->>'domain','') IS NULL OR r.domain_code=v_filters->>'domain')
      AND (nullif(v_filters->>'level','') IS NULL OR r.cefr_level=v_filters->>'level')
      AND (nullif(v_filters->>'difficulty','') IS NULL OR r.difficulty_code=v_filters->>'difficulty')
      AND (nullif(v_filters->>'objective','') IS NULL OR r.objective_code=v_filters->>'objective')
      AND (nullif(v_filters->>'topic','') IS NULL OR topic.topic_code=v_filters->>'topic')
      AND ((v_is_staff AND (nullif(v_filters->>'status','') IS NULL OR r.status=v_filters->>'status'))
        OR (NOT v_is_staff AND r.status='active'))
      AND (
        nullif(v_filters->>'class_id','') IS NULL
        OR (v_is_staff AND (
          EXISTS (
            SELECT 1 FROM public.pedagogical_resource_quizzes x
            JOIN public.quizzes q ON q.id=x.quiz_id
            WHERE x.resource_id=r.id
              AND v_filters->>'class_id'=ANY(coalesce(nullif(q.class_ids,ARRAY[]::text[]),ARRAY[q.class_id]))
          )
          OR EXISTS (
            SELECT 1 FROM public.pedagogical_resource_exercises x
            JOIN public.exercise_class_assignments a ON a.exercise_id=x.exercise_id
            WHERE x.resource_id=r.id AND a.class_id::text=v_filters->>'class_id'
          )
          OR EXISTS (
            SELECT 1 FROM public.pedagogical_resource_lessons x
            JOIN public.lesson_class_assignments a ON a.lesson_id=x.lesson_id
            WHERE x.resource_id=r.id AND a.class_id::text=v_filters->>'class_id'
          )
        ))
      )
      AND (nullif(v_filters->>'tag','') IS NULL OR EXISTS (
        SELECT 1 FROM public.pedagogical_resource_tags rt
        JOIN public.pedagogical_tags tag ON tag.id=rt.tag_id
        WHERE rt.resource_id=r.id AND tag.slug=v_filters->>'tag' AND tag.is_active
      ))
      AND (
        nullif(v_filters->>'format','') IS NULL
        OR (v_filters->>'format'='quiz' AND EXISTS (
          SELECT 1 FROM public.pedagogical_resource_quizzes x
          WHERE x.resource_id=r.id AND (v_is_staff OR private.can_student_view_pedagogical_quiz(x.quiz_id))
        ))
        OR (v_filters->>'format'='exercise' AND EXISTS (
          SELECT 1 FROM public.pedagogical_resource_exercises x
          WHERE x.resource_id=r.id AND (v_is_staff OR private.can_student_view_pedagogical_exercise(x.exercise_id))
        ))
        OR (v_filters->>'format'='lesson' AND EXISTS (
          SELECT 1 FROM public.pedagogical_resource_lessons x
          WHERE x.resource_id=r.id AND (v_is_staff OR private.can_student_view_pedagogical_lesson(x.lesson_id))
        ))
      )
  )
  SELECT coalesce(jsonb_agg(
    jsonb_build_object(
      'id', p.id, 'resource_code', p.resource_code, 'title', p.title,
      'language_code', p.language_code, 'domain_code', p.domain_code,
      'topic_code', p.topic_code, 'topic_label', p.topic_label,
      'cefr_level', p.cefr_level, 'difficulty_code', p.difficulty_code,
      'objective_code', p.objective_code, 'status', p.status,
      'created_at', p.created_at, 'updated_at', p.updated_at,
      'tags', p.tags, 'formats', p.formats,
      'resource_links', CASE WHEN v_is_staff THEN p.resource_links ELSE '[]'::jsonb END
    )
    ORDER BY
      CASE WHEN v_sort='title_asc' THEN p.title END ASC,
      CASE WHEN v_sort='code_asc' THEN p.resource_code END ASC,
      CASE WHEN v_sort='created_desc' THEN p.created_at END DESC,
      CASE WHEN v_sort='updated_desc' THEN p.updated_at END DESC,
      p.resource_code ASC
  ),'[]'::jsonb)
  INTO v_items
  FROM (
    SELECT e.*,
      coalesce((
        SELECT jsonb_agg(jsonb_build_object('slug',tag.slug,'label',tag.label) ORDER BY tag.label)
        FROM public.pedagogical_resource_tags rt
        JOIN public.pedagogical_tags tag ON tag.id=rt.tag_id
        WHERE rt.resource_id=e.id AND tag.is_active
      ),'[]'::jsonb) AS tags,
      jsonb_strip_nulls(jsonb_build_object(
        'quiz', CASE WHEN v_is_staff OR EXISTS (
          SELECT 1 FROM public.pedagogical_resource_quizzes x
          WHERE x.resource_id=e.id AND private.can_student_view_pedagogical_quiz(x.quiz_id)
        ) THEN (SELECT count(*) FROM public.pedagogical_resource_quizzes x WHERE x.resource_id=e.id
          AND (v_is_staff OR private.can_student_view_pedagogical_quiz(x.quiz_id))) END,
        'exercise', CASE WHEN v_is_staff OR EXISTS (
          SELECT 1 FROM public.pedagogical_resource_exercises x
          WHERE x.resource_id=e.id AND private.can_student_view_pedagogical_exercise(x.exercise_id)
        ) THEN (SELECT count(*) FROM public.pedagogical_resource_exercises x WHERE x.resource_id=e.id
          AND (v_is_staff OR private.can_student_view_pedagogical_exercise(x.exercise_id))) END,
        'lesson', CASE WHEN v_is_staff OR EXISTS (
          SELECT 1 FROM public.pedagogical_resource_lessons x
          WHERE x.resource_id=e.id AND private.can_student_view_pedagogical_lesson(x.lesson_id)
        ) THEN (SELECT count(*) FROM public.pedagogical_resource_lessons x WHERE x.resource_id=e.id
          AND (v_is_staff OR private.can_student_view_pedagogical_lesson(x.lesson_id))) END
      )) AS formats,
      CASE WHEN v_is_staff THEN (
        SELECT coalesce(jsonb_agg(link),'[]'::jsonb) FROM (
          SELECT jsonb_build_object('format','quiz','id',x.quiz_id) link FROM public.pedagogical_resource_quizzes x WHERE x.resource_id=e.id
          UNION ALL
          SELECT jsonb_build_object('format','exercise','id',x.exercise_id) FROM public.pedagogical_resource_exercises x WHERE x.resource_id=e.id
          UNION ALL
          SELECT jsonb_build_object('format','lesson','id',x.lesson_id) FROM public.pedagogical_resource_lessons x WHERE x.resource_id=e.id
        ) links
      ) ELSE '[]'::jsonb END AS resource_links
    FROM eligible e
    ORDER BY
      CASE WHEN v_sort='title_asc' THEN e.title END ASC,
      CASE WHEN v_sort='code_asc' THEN e.resource_code END ASC,
      CASE WHEN v_sort='created_desc' THEN e.created_at END DESC,
      CASE WHEN v_sort='updated_desc' THEN e.updated_at END DESC,
      e.resource_code ASC
    LIMIT v_page_size OFFSET ((v_page-1)*v_page_size)
  ) p;

  RETURN jsonb_build_object('items',coalesce(v_items,'[]'::jsonb),'total',v_total,
    'page',v_page,'page_size',v_page_size,'has_more',(v_page*v_page_size)<v_total);
END;
$function$;

COMMENT ON FUNCTION public.get_pedagogical_resource_catalog(integer,integer,jsonb) IS
'Paginated server-filtered catalogue. Staff see only families whose linked resources are all manageable. Students see active families with at least one accessible resource; inaccessible resource IDs and format counts are omitted.';

REVOKE ALL ON FUNCTION public.get_pedagogical_resource_catalog(integer,integer,jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_pedagogical_resource_catalog(integer,integer,jsonb) TO authenticated;

NOTIFY pgrst, 'reload schema';
