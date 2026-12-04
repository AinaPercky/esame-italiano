-- P0-08C.5.3.1: scope lessons, assignments, progress and mind-map writes.
-- Existing global published lessons remain visible to students and anonymous visitors.
-- No lesson, block, progress row or student history is rewritten.


CREATE OR REPLACE FUNCTION private.is_lesson_staff()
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
         SELECT 1 FROM private.user_roles AS r
         WHERE r.user_id = auth.uid() AND r.role = 'teacher'
       )
     );
$function$;

CREATE OR REPLACE FUNCTION private.can_manage_lesson_classes(p_class_ids uuid[])
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT private.is_admin()
    OR (
      coalesce(cardinality(p_class_ids),0) > 0
      AND NOT EXISTS (
        SELECT 1
        FROM unnest(p_class_ids) AS requested(class_id)
        WHERE requested.class_id IS NULL
           OR NOT private.is_teacher_of_class(requested.class_id)
      )
    );
$function$;

CREATE OR REPLACE FUNCTION private.lesson_id_from_storage_path(p_path text)
RETURNS uuid
LANGUAGE plpgsql
IMMUTABLE
STRICT
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  RETURN split_part(p_path, '/', 1)::uuid;
EXCEPTION WHEN invalid_text_representation THEN
  RETURN NULL;
END;
$function$;

CREATE OR REPLACE FUNCTION private.can_manage_lesson(p_lesson_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.lessons AS l WHERE l.id = p_lesson_id
  )
  AND (
    private.is_admin()
    OR (
      p_lesson_id IS NOT NULL
      AND EXISTS (
        SELECT 1
        FROM public.lesson_class_assignments AS a
        WHERE a.lesson_id = p_lesson_id
      )
      AND NOT EXISTS (
        SELECT 1
        FROM public.lesson_class_assignments AS a
        WHERE a.lesson_id = p_lesson_id
          AND NOT private.is_teacher_of_class(a.class_id)
      )
    )
  );
$function$;

CREATE OR REPLACE FUNCTION private.student_has_lesson_class(p_class_id uuid)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_student_id uuid;
BEGIN
  IF auth.uid() IS NULL OR private.is_lesson_staff() OR p_class_id IS NULL THEN
    RETURN false;
  END IF;
  v_student_id := public.class_enrollment_current_student_id();
  IF v_student_id IS NULL THEN
    RETURN false;
  END IF;
  RETURN EXISTS (
    SELECT 1
    FROM public.class_enrollments AS ce
    WHERE ce.student_id = v_student_id
      AND ce.class_id = p_class_id
      AND ce.status = 'active'
  ) OR EXISTS (
    SELECT 1
    FROM public.students AS s
    WHERE s.id = v_student_id
      AND s.class_id = p_class_id
  );
END;
$function$;

CREATE OR REPLACE FUNCTION private.lesson_is_available_to_current_user(p_lesson_id uuid)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF p_lesson_id IS NULL
     OR NOT EXISTS (SELECT 1 FROM public.lessons AS l WHERE l.id = p_lesson_id) THEN
    RETURN false;
  END IF;

  IF auth.uid() IS NOT NULL AND private.is_lesson_staff() THEN
    RETURN private.can_manage_lesson(p_lesson_id);
  END IF;

  -- Unassigned published lessons intentionally remain global for learners.
  IF NOT EXISTS (
    SELECT 1 FROM public.lesson_class_assignments AS a
    WHERE a.lesson_id = p_lesson_id
  ) THEN
    RETURN true;
  END IF;

  IF auth.uid() IS NULL THEN
    RETURN false;
  END IF;

  RETURN EXISTS (
    SELECT 1
    FROM public.lesson_class_assignments AS a
    WHERE a.lesson_id = p_lesson_id
      AND private.student_has_lesson_class(a.class_id)
  );
END;
$function$;

REVOKE ALL ON FUNCTION private.is_lesson_staff() FROM PUBLIC, anon;\nREVOKE ALL ON FUNCTION private.can_manage_lesson_classes(uuid[]) FROM PUBLIC, anon;\nREVOKE ALL ON FUNCTION private.lesson_id_from_storage_path(text) FROM PUBLIC, anon;\nREVOKE ALL ON FUNCTION private.can_manage_lesson(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION private.student_has_lesson_class(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.lesson_is_available_to_current_user(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.is_lesson_staff() TO authenticated;\nGRANT EXECUTE ON FUNCTION private.can_manage_lesson_classes(uuid[]) TO authenticated;\nGRANT EXECUTE ON FUNCTION private.lesson_id_from_storage_path(text) TO authenticated;\nGRANT EXECUTE ON FUNCTION private.can_manage_lesson(uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION private.student_has_lesson_class(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION private.lesson_is_available_to_current_user(uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION private.try_uuid(text) TO authenticated;

ALTER TABLE public.lessons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lesson_blocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lesson_class_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lesson_progress ENABLE ROW LEVEL SECURITY;

-- Drop all old permissive/global policies so PostgreSQL's OR-combination cannot
-- retain a legacy teacher-wide path.
DO $function$
DECLARE
  v_table text;
  v_policy record;
BEGIN
  FOREACH v_table IN ARRAY ARRAY[
    'lessons', 'lesson_blocks', 'lesson_class_assignments', 'lesson_progress'
  ] LOOP
    FOR v_policy IN
      SELECT policyname
      FROM pg_policies
      WHERE schemaname = 'public' AND tablename = v_table
    LOOP
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', v_policy.policyname, v_table);
    END LOOP;
  END LOOP;
END;
$function$;

-- A teacher sees published lessons only when they manage every assigned class.
-- Admins can also manage global/unassigned lessons.
CREATE POLICY lessons_read_published_or_managed ON public.lessons
FOR SELECT TO anon, authenticated
USING (
  (status = 'published' AND private.lesson_is_available_to_current_user(id))
  OR (auth.uid() IS NOT NULL AND private.can_manage_lesson(id))
);

CREATE POLICY lessons_admin_insert ON public.lessons
FOR INSERT TO authenticated
WITH CHECK (private.is_admin());

CREATE POLICY lessons_staff_update ON public.lessons
FOR UPDATE TO authenticated
USING (private.can_manage_lesson(id))
WITH CHECK (private.can_manage_lesson(id));

CREATE POLICY lessons_staff_delete ON public.lessons
FOR DELETE TO authenticated
USING (private.can_manage_lesson(id));

CREATE POLICY lesson_blocks_read_published_or_managed ON public.lesson_blocks
FOR SELECT TO anon, authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.lessons AS l
    WHERE l.id = lesson_blocks.lesson_id
      AND (
        (l.status = 'published' AND private.lesson_is_available_to_current_user(l.id))
        OR (auth.uid() IS NOT NULL AND private.can_manage_lesson(l.id))
      )
  )
);

CREATE POLICY lesson_blocks_staff_insert ON public.lesson_blocks
FOR INSERT TO authenticated
WITH CHECK (private.can_manage_lesson(lesson_id));

CREATE POLICY lesson_blocks_staff_update ON public.lesson_blocks
FOR UPDATE TO authenticated
USING (private.can_manage_lesson(lesson_id))
WITH CHECK (private.can_manage_lesson(lesson_id));

CREATE POLICY lesson_blocks_staff_delete ON public.lesson_blocks
FOR DELETE TO authenticated
USING (private.can_manage_lesson(lesson_id));

CREATE POLICY lesson_class_assignments_staff_read ON public.lesson_class_assignments
FOR SELECT TO authenticated
USING (
  private.can_manage_lesson(lesson_id)
  AND private.can_manage_class(class_id)
);

CREATE POLICY lesson_class_assignments_staff_manage ON public.lesson_class_assignments
FOR ALL TO authenticated
USING (
  private.can_manage_lesson(lesson_id)
  AND private.can_manage_class(class_id)
)
WITH CHECK (
  private.can_manage_lesson(lesson_id)
  AND private.can_manage_class(class_id)
);

CREATE POLICY lesson_class_assignments_student_read_own ON public.lesson_class_assignments
FOR SELECT TO authenticated
USING (private.student_has_lesson_class(class_id));

-- Students retain their own progress; teachers can read progress only for
-- lessons assigned entirely within their class scope.
CREATE POLICY lesson_progress_read_owner_or_scoped_teacher ON public.lesson_progress
FOR SELECT TO authenticated
USING (
  user_id = auth.uid()
  OR private.can_manage_lesson(lesson_id)
);

CREATE POLICY lesson_progress_insert_owner ON public.lesson_progress
FOR INSERT TO authenticated
WITH CHECK (
  user_id = auth.uid()
  AND private.lesson_is_available_to_current_user(lesson_id)
);

CREATE POLICY lesson_progress_update_owner ON public.lesson_progress
FOR UPDATE TO authenticated
USING (user_id = auth.uid())
WITH CHECK (
  user_id = auth.uid()
  AND private.lesson_is_available_to_current_user(lesson_id)
);

-- The lesson assignment set is replaced atomically. An unassigned lesson is
-- admin-only; authorship never grants a teacher a way to claim it.
CREATE OR REPLACE FUNCTION public.set_lesson_class_assignments(
  p_lesson_id uuid,
  p_class_ids uuid[] DEFAULT ARRAY[]::uuid[]
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_class_ids uuid[] := coalesce(p_class_ids, ARRAY[]::uuid[]);
  v_count integer;
BEGIN
  IF auth.uid() IS NULL OR NOT private.is_lesson_staff() THEN
    RAISE EXCEPTION 'Action réservée au personnel autorisé.' USING ERRCODE = '42501';
  END IF;
  IF NOT private.can_manage_lesson(p_lesson_id) THEN
    RAISE EXCEPTION 'Vous ne gérez pas toutes les classes de cette leçon.' USING ERRCODE = '42501';
  END IF;
  IF NOT private.can_manage_lesson_classes(v_class_ids) THEN
    RAISE EXCEPTION 'Vous devez être affecté à toutes les classes ciblées.' USING ERRCODE = '42501';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM unnest(v_class_ids) AS requested(class_id)
    WHERE requested.class_id IS NULL
       OR NOT EXISTS (
         SELECT 1 FROM public.classes AS c
         WHERE c.id = requested.class_id
           AND c.archived_at IS NULL
       )
  ) THEN
    RAISE EXCEPTION 'Une ou plusieurs classes sont introuvables ou archivées.';
  END IF;

  DELETE FROM public.lesson_class_assignments
  WHERE lesson_id = p_lesson_id;

  INSERT INTO public.lesson_class_assignments(lesson_id, class_id, assigned_by)
  SELECT p_lesson_id, requested.class_id, auth.uid()
  FROM (SELECT DISTINCT unnest(v_class_ids) AS class_id) AS requested;

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$function$;

-- Atomic create/update for the existing visual editor. Teachers must choose at
-- least one class they manage when creating a new lesson; admin may create global lessons.
CREATE OR REPLACE FUNCTION public.save_lesson_with_class_assignments(
  p_lesson_id uuid,
  p_lesson jsonb,
  p_blocks jsonb,
  p_class_ids uuid[]
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_lesson_id uuid := p_lesson_id;
  v_class_ids uuid[] := coalesce(p_class_ids, ARRAY[]::uuid[]);
  v_exists boolean;
BEGIN
  IF auth.uid() IS NULL OR NOT private.is_lesson_staff() THEN
    RAISE EXCEPTION 'Action réservée au personnel autorisé.' USING ERRCODE = '42501';
  END IF;
  IF nullif(btrim(coalesce(p_lesson ->> 'slug', '')), '') IS NULL
     OR nullif(btrim(coalesce(p_lesson ->> 'title_it', '')), '') IS NULL
     OR nullif(btrim(coalesce(p_lesson ->> 'title_fr', '')), '') IS NULL
     OR nullif(btrim(coalesce(p_lesson ->> 'objective', '')), '') IS NULL
     OR coalesce(p_lesson ->> 'status', '') NOT IN ('draft', 'published')
     OR jsonb_typeof(coalesce(p_blocks, '[]'::jsonb)) <> 'array' THEN
    RAISE EXCEPTION 'La définition de la leçon est invalide.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM unnest(v_class_ids) AS requested(class_id)
    WHERE requested.class_id IS NULL
       OR NOT EXISTS (
         SELECT 1 FROM public.classes AS c
         WHERE c.id = requested.class_id
           AND c.archived_at IS NULL
       )
  ) THEN
    RAISE EXCEPTION 'Une ou plusieurs classes sont introuvables ou archivées.';
  END IF;
  IF NOT private.can_manage_lesson_classes(v_class_ids) THEN
    RAISE EXCEPTION 'Vous devez être affecté à toutes les classes ciblées.' USING ERRCODE = '42501';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.lessons AS l WHERE l.id = v_lesson_id
  ) INTO v_exists;

  IF v_exists THEN
    IF NOT private.can_manage_lesson(v_lesson_id) THEN
      RAISE EXCEPTION 'Vous ne gérez pas toutes les classes de cette leçon.' USING ERRCODE = '42501';
    END IF;

    UPDATE public.lessons
    SET slug = btrim(p_lesson ->> 'slug'),
        type = p_lesson ->> 'type',
        level = p_lesson ->> 'level',
        duration_min = coalesce(nullif(p_lesson ->> 'duration_min', '')::integer, 10),
        title_it = btrim(p_lesson ->> 'title_it'),
        title_fr = btrim(p_lesson ->> 'title_fr'),
        objective = btrim(p_lesson ->> 'objective'),
        status = p_lesson ->> 'status',
        method = coalesce(nullif(p_lesson ->> 'method', ''), 'inductive'),
        sort_order = coalesce(nullif(p_lesson ->> 'sort_order', '')::integer, 0),
        access = coalesce(nullif(p_lesson ->> 'access', ''), 'free'),
        quiz_ref = nullif(p_lesson ->> 'quiz_ref', ''),
        mind_map_url = nullif(p_lesson ->> 'mind_map_url', ''),
        updated_at = now()
    WHERE id = v_lesson_id;
  ELSE
    IF v_lesson_id IS NULL THEN
      v_lesson_id := gen_random_uuid();
    END IF;
    INSERT INTO public.lessons(
      id, slug, type, level, duration_min, title_it, title_fr, objective,
      status, method, sort_order, access, quiz_ref, mind_map_url,
      created_by, created_at, updated_at
    )
    VALUES (
      v_lesson_id,
      btrim(p_lesson ->> 'slug'),
      p_lesson ->> 'type',
      p_lesson ->> 'level',
      coalesce(nullif(p_lesson ->> 'duration_min', '')::integer, 10),
      btrim(p_lesson ->> 'title_it'),
      btrim(p_lesson ->> 'title_fr'),
      btrim(p_lesson ->> 'objective'),
      p_lesson ->> 'status',
      coalesce(nullif(p_lesson ->> 'method', ''), 'inductive'),
      coalesce(nullif(p_lesson ->> 'sort_order', '')::integer, 0),
      coalesce(nullif(p_lesson ->> 'access', ''), 'free'),
      nullif(p_lesson ->> 'quiz_ref', ''),
      nullif(p_lesson ->> 'mind_map_url', ''),
      auth.uid(), now(), now()
    );
  END IF;

  DELETE FROM public.lesson_blocks WHERE lesson_id = v_lesson_id;
  INSERT INTO public.lesson_blocks(id, lesson_id, position, type, content, parent_block_id)
  SELECT
    coalesce(block.id, gen_random_uuid()),
    v_lesson_id,
    coalesce(block.position, 0),
    block.type,
    coalesce(block.content, '{}'::jsonb),
    block.parent_block_id
  FROM jsonb_to_recordset(coalesce(p_blocks, '[]'::jsonb))
    AS block(id uuid, position integer, type text, content jsonb, parent_block_id uuid);

  DELETE FROM public.lesson_class_assignments
  WHERE lesson_id = v_lesson_id;
  INSERT INTO public.lesson_class_assignments(lesson_id, class_id, assigned_by)
  SELECT v_lesson_id, requested.class_id, auth.uid()
  FROM (SELECT DISTINCT unnest(v_class_ids) AS class_id) AS requested;

  RETURN v_lesson_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.set_lesson_class_assignments(uuid, uuid[]) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.save_lesson_with_class_assignments(uuid, jsonb, jsonb, uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_lesson_class_assignments(uuid, uuid[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_lesson_with_class_assignments(uuid, jsonb, jsonb, uuid[]) TO authenticated;

-- Mind-map uploads are private writes scoped to the lesson's assigned classes.
DROP POLICY IF EXISTS "Teachers manage lesson mind maps" ON storage.objects;
CREATE POLICY "Teachers manage lesson mind maps"
ON storage.objects FOR ALL TO authenticated
USING (
  bucket_id = 'lesson-mindmaps'
  AND private.can_manage_lesson(private.lesson_id_from_storage_path(name))
)
WITH CHECK (
  bucket_id = 'lesson-mindmaps'
  AND private.can_manage_lesson(private.lesson_id_from_storage_path(name))
);

NOTIFY pgrst, 'reload schema';
