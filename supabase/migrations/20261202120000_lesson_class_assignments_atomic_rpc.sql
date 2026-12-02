-- Atomically replace the full class assignment set for one lesson.
CREATE OR REPLACE FUNCTION public.set_lesson_class_assignments(
  p_lesson_id uuid,
  p_class_ids uuid[] DEFAULT ARRAY[]::uuid[]
)
RETURNS integer LANGUAGE plpgsql SECURITY INVOKER SET search_path TO ''
AS $function$
DECLARE v_class_ids uuid[]; v_count integer;
BEGIN
  IF auth.uid() IS NULL OR NOT public.class_enrollment_is_teacher() THEN
    RAISE EXCEPTION 'Action réservée à l’administration.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.lessons l WHERE l.id=p_lesson_id) THEN
    RAISE EXCEPTION 'Leçon introuvable.';
  END IF;
  SELECT coalesce(array_agg(DISTINCT x), ARRAY[]::uuid[]) INTO v_class_ids
  FROM unnest(coalesce(p_class_ids, ARRAY[]::uuid[])) AS x WHERE x IS NOT NULL;
  IF EXISTS (
    SELECT 1 FROM unnest(v_class_ids) requested(class_id)
    WHERE NOT EXISTS (SELECT 1 FROM public.classes c
      WHERE c.id=requested.class_id AND c.archived_at IS NULL)
  ) THEN RAISE EXCEPTION 'Une ou plusieurs classes sont introuvables ou archivées.'; END IF;
  DELETE FROM public.lesson_class_assignments WHERE lesson_id=p_lesson_id;
  INSERT INTO public.lesson_class_assignments(lesson_id,class_id,assigned_by)
  SELECT p_lesson_id,requested.class_id,auth.uid()
  FROM unnest(v_class_ids) AS requested(class_id);
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$function$;
REVOKE ALL ON FUNCTION public.set_lesson_class_assignments(uuid,uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_lesson_class_assignments(uuid,uuid[]) TO authenticated;
NOTIFY pgrst, 'reload schema';
