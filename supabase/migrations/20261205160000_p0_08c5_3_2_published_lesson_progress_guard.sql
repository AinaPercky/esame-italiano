-- P0-08C.5.3.2: students may track progress only for published lessons.
-- Keep teacher/admin management of drafts unchanged. No historical progress is rewritten.
CREATE OR REPLACE FUNCTION private.lesson_is_available_to_current_user(p_lesson_id uuid)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_status text;
BEGIN
  IF p_lesson_id IS NULL THEN
    RETURN false;
  END IF;

  SELECT l.status INTO v_status
  FROM public.lessons AS l
  WHERE l.id = p_lesson_id;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  -- Staff may manage draft and published lessons within their authorized scope.
  IF auth.uid() IS NOT NULL AND private.is_lesson_staff() THEN
    RETURN private.can_manage_lesson(p_lesson_id);
  END IF;

  -- Student and anonymous access is restricted to published content.
  IF v_status <> 'published' THEN
    RETURN false;
  END IF;

  -- Published lessons without class assignments intentionally remain global.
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

REVOKE ALL ON FUNCTION private.lesson_is_available_to_current_user(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.lesson_is_available_to_current_user(uuid) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';
