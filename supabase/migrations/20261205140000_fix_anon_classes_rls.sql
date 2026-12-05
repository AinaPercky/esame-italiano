-- Fix anonymous SELECT on public.classes failing with:
--   "permission denied for function is_admin"
-- Introduced in 20261204150000_p0_08c5_3_2a_oral_exam_class_scope.sql where
-- classes_read_available applied TO anon, authenticated while referencing
-- private.is_admin() and private.is_teacher_of_class(id), whose EXECUTE
-- privileges are restricted to authenticated.

DROP POLICY IF EXISTS classes_read_available ON public.classes;
DROP POLICY IF EXISTS classes_read_available_anon ON public.classes;

CREATE POLICY classes_read_available_anon
ON public.classes FOR SELECT TO anon
USING (archived_at IS NULL);

CREATE POLICY classes_read_available
ON public.classes FOR SELECT TO authenticated
USING (
  archived_at IS NULL
  OR private.is_admin()
  OR private.is_teacher_of_class(id)
);

NOTIFY pgrst, 'reload schema';
