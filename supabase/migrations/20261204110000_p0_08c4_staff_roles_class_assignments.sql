-- P0-08C.4: server-authoritative staff roles and teacher/class assignments.
-- Additive only: no existing student, class, content, attempt or grade rows are changed.

CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA private TO authenticated;

CREATE TABLE IF NOT EXISTS private.user_roles (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE RESTRICT,
  role text NOT NULL CHECK (role IN ('admin', 'teacher')),
  granted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS private.teacher_class_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE RESTRICT,
  assigned_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  assigned_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz
);

CREATE UNIQUE INDEX IF NOT EXISTS teacher_class_assignments_one_active
  ON private.teacher_class_assignments(teacher_user_id, class_id)
  WHERE revoked_at IS NULL;

CREATE INDEX IF NOT EXISTS teacher_class_assignments_active_by_class
  ON private.teacher_class_assignments(class_id, teacher_user_id)
  WHERE revoked_at IS NULL;

COMMENT ON TABLE private.user_roles IS
  'Server-authoritative staff roles. Student identity remains in the existing student model.';
COMMENT ON TABLE private.teacher_class_assignments IS
  'Explicit teacher-to-class grants. Only active rows grant class-scoped management access.';

ALTER TABLE private.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.teacher_class_assignments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE private.user_roles FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE private.teacher_class_assignments FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE private.user_roles TO service_role;
GRANT ALL ON TABLE private.teacher_class_assignments TO service_role;

-- Preserve the current administrator account during the progressive transition.
-- The signed-JWT email fallback below remains temporary for old sessions.
INSERT INTO private.user_roles(user_id, role, granted_by)
SELECT u.id, 'admin', u.id
FROM auth.users AS u
WHERE lower(u.email) = 'ainapercky@gmail.com'
ON CONFLICT (user_id) DO UPDATE
SET role = 'admin', updated_at = now();

CREATE OR REPLACE FUNCTION private.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT auth.uid() IS NOT NULL
    AND (
      EXISTS (
        SELECT 1
        FROM private.user_roles AS ur
        WHERE ur.user_id = auth.uid()
          AND ur.role = 'admin'
      )
      OR lower(coalesce(auth.jwt() ->> 'email', '')) = 'ainapercky@gmail.com'
    );
$function$;

CREATE OR REPLACE FUNCTION private.is_teacher_of_class(p_class_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT auth.uid() IS NOT NULL
    AND p_class_id IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM private.user_roles AS ur
      JOIN private.teacher_class_assignments AS tca
        ON tca.teacher_user_id = ur.user_id
      WHERE ur.user_id = auth.uid()
        AND ur.role = 'teacher'
        AND tca.class_id = p_class_id
        AND tca.revoked_at IS NULL
    );
$function$;

CREATE OR REPLACE FUNCTION private.can_manage_class(p_class_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT private.is_admin() OR private.is_teacher_of_class(p_class_id);
$function$;

REVOKE ALL ON FUNCTION private.is_admin() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.is_teacher_of_class(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.can_manage_class(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.is_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION private.is_teacher_of_class(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION private.can_manage_class(uuid) TO authenticated;

-- Administrative role assignment is server-checked. No browser-supplied role claim
-- or user_metadata value participates in authorization.
CREATE OR REPLACE FUNCTION public.admin_set_staff_role(
  p_user_id uuid,
  p_role text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_existing_role text;
  v_admin_count bigint;
BEGIN
  IF NOT private.is_admin() THEN
    RAISE EXCEPTION 'Accès réservé à l’administrateur.' USING ERRCODE = '42501';
  END IF;
  IF p_user_id IS NULL OR p_role NOT IN ('admin', 'teacher') THEN
    RAISE EXCEPTION 'Utilisateur ou rôle invalide.' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM auth.users AS u WHERE u.id = p_user_id) THEN
    RAISE EXCEPTION 'Utilisateur Auth introuvable.' USING ERRCODE = '23503';
  END IF;

  SELECT ur.role INTO v_existing_role
  FROM private.user_roles AS ur
  WHERE ur.user_id = p_user_id;

  IF v_existing_role = 'admin' AND p_role <> 'admin' THEN
    SELECT count(*) INTO v_admin_count
    FROM private.user_roles AS ur
    WHERE ur.role = 'admin';
    IF v_admin_count <= 1 THEN
      RAISE EXCEPTION 'Impossible de rétrograder le dernier administrateur.' USING ERRCODE = '23514';
    END IF;
  END IF;

  INSERT INTO private.user_roles(user_id, role, granted_by)
  VALUES (p_user_id, p_role, auth.uid())
  ON CONFLICT (user_id) DO UPDATE
    SET role = EXCLUDED.role,
        granted_by = EXCLUDED.granted_by,
        updated_at = now();
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_set_teacher_class_assignment(
  p_teacher_user_id uuid,
  p_class_id uuid,
  p_active boolean
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF NOT private.is_admin() THEN
    RAISE EXCEPTION 'Accès réservé à l’administrateur.' USING ERRCODE = '42501';
  END IF;
  IF p_teacher_user_id IS NULL OR p_class_id IS NULL OR p_active IS NULL THEN
    RAISE EXCEPTION 'Paramètres d’affectation invalides.' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM private.user_roles AS ur
    WHERE ur.user_id = p_teacher_user_id AND ur.role = 'teacher'
  ) THEN
    RAISE EXCEPTION 'Le compte ciblé ne possède pas le rôle professeur.' USING ERRCODE = '23514';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.classes AS c WHERE c.id = p_class_id) THEN
    RAISE EXCEPTION 'Classe introuvable.' USING ERRCODE = '23503';
  END IF;

  IF p_active THEN
    INSERT INTO private.teacher_class_assignments(
      teacher_user_id, class_id, assigned_by
    )
    SELECT p_teacher_user_id, p_class_id, auth.uid()
    WHERE NOT EXISTS (
      SELECT 1 FROM private.teacher_class_assignments AS tca
      WHERE tca.teacher_user_id = p_teacher_user_id
        AND tca.class_id = p_class_id
        AND tca.revoked_at IS NULL
    );
  ELSE
    UPDATE private.teacher_class_assignments AS tca
    SET revoked_at = now()
    WHERE tca.teacher_user_id = p_teacher_user_id
      AND tca.class_id = p_class_id
      AND tca.revoked_at IS NULL;
  END IF;
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_set_staff_role(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_set_teacher_class_assignment(uuid, uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_staff_role(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_teacher_class_assignment(uuid, uuid, boolean) TO authenticated;

NOTIFY pgrst, 'reload schema';
