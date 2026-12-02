-- Multi-class lesson assignment. Additive only: no existing lesson, class,
-- block, progress, or student records are updated or deleted.
CREATE TABLE IF NOT EXISTS public.lesson_class_assignments (
  lesson_id uuid NOT NULL REFERENCES public.lessons(id) ON DELETE CASCADE,
  class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  assigned_by uuid NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT lesson_class_assignments_pkey PRIMARY KEY (lesson_id, class_id)
);
CREATE INDEX IF NOT EXISTS idx_lesson_class_assignments_class_id ON public.lesson_class_assignments(class_id);
CREATE INDEX IF NOT EXISTS idx_lesson_class_assignments_lesson_id ON public.lesson_class_assignments(lesson_id);
ALTER TABLE public.lesson_class_assignments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.lesson_class_assignments FROM PUBLIC, anon;
REVOKE TRUNCATE, REFERENCES, TRIGGER ON TABLE public.lesson_class_assignments FROM authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.lesson_class_assignments TO authenticated;

DROP POLICY IF EXISTS lesson_class_assignments_teacher_manage ON public.lesson_class_assignments;
CREATE POLICY lesson_class_assignments_teacher_manage ON public.lesson_class_assignments
FOR ALL TO authenticated USING (public.class_enrollment_is_teacher())
WITH CHECK (public.class_enrollment_is_teacher());
DROP POLICY IF EXISTS lesson_class_assignments_student_read_own ON public.lesson_class_assignments;
CREATE POLICY lesson_class_assignments_student_read_own ON public.lesson_class_assignments
FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM public.class_enrollments ce
    WHERE ce.class_id = lesson_class_assignments.class_id
      AND ce.student_id = public.class_enrollment_current_student_id()
      AND ce.status = 'active')
  OR EXISTS (SELECT 1 FROM public.students s
    WHERE s.id = public.class_enrollment_current_student_id()
      AND s.class_id = lesson_class_assignments.class_id)
);

CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC;
GRANT USAGE ON SCHEMA private TO anon, authenticated;
CREATE OR REPLACE FUNCTION private.lesson_is_available_to_current_user(p_lesson_id uuid)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE v_student_id uuid;
BEGIN
  IF p_lesson_id IS NULL THEN RETURN false; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.lesson_class_assignments a WHERE a.lesson_id=p_lesson_id) THEN
    RETURN true;
  END IF;
  IF auth.uid() IS NULL THEN RETURN false; END IF;
  IF public.class_enrollment_is_teacher() THEN RETURN true; END IF;
  v_student_id := public.class_enrollment_current_student_id();
  IF v_student_id IS NULL THEN RETURN false; END IF;
  RETURN EXISTS (
    SELECT 1 FROM public.lesson_class_assignments a
    WHERE a.lesson_id=p_lesson_id AND (
      EXISTS (SELECT 1 FROM public.class_enrollments ce
        WHERE ce.student_id=v_student_id AND ce.class_id=a.class_id AND ce.status='active')
      OR EXISTS (SELECT 1 FROM public.students s
        WHERE s.id=v_student_id AND s.class_id=a.class_id)
    )
  );
END;
$function$;
REVOKE ALL ON FUNCTION private.lesson_is_available_to_current_user(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.lesson_is_available_to_current_user(uuid) TO anon, authenticated;

DROP POLICY IF EXISTS "Published lessons are readable" ON public.lessons;
CREATE POLICY "Published lessons are readable" ON public.lessons
FOR SELECT TO anon, authenticated
USING (status='published' AND private.lesson_is_available_to_current_user(id));
DROP POLICY IF EXISTS "Published lesson blocks are readable" ON public.lesson_blocks;
CREATE POLICY "Published lesson blocks are readable" ON public.lesson_blocks
FOR SELECT TO anon, authenticated USING (
  EXISTS (SELECT 1 FROM public.lessons l
    WHERE l.id=lesson_blocks.lesson_id AND l.status='published'
      AND private.lesson_is_available_to_current_user(l.id))
);
COMMENT ON TABLE public.lesson_class_assignments IS
'Many-to-many association between reusable lessons and classes. A lesson with no assignment remains globally available when published.';
COMMENT ON COLUMN public.lesson_class_assignments.assigned_by IS
'Authenticated teacher who assigned the lesson; null when unavailable or deleted.';
NOTIFY pgrst, 'reload schema';
