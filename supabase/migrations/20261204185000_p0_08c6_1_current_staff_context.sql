-- P0-08C.6.1: expose a minimal server-authoritative staff context to the frontend.
-- This is display context only; every protected operation remains enforced by RLS/RPC.

CREATE OR REPLACE FUNCTION public.get_current_staff_context()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_role text;
  v_classes jsonb;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN NULL;
  END IF;

  IF private.is_admin() THEN
    v_role := 'admin';
    SELECT coalesce(
      jsonb_agg(
        jsonb_build_object('id', c.id, 'name', c.name)
        ORDER BY c.name, c.id
      ),
      '[]'::jsonb
    )
    INTO v_classes
    FROM public.classes AS c;
  ELSIF EXISTS (
    SELECT 1
    FROM private.user_roles AS ur
    WHERE ur.user_id = auth.uid()
      AND ur.role = 'teacher'
  ) THEN
    v_role := 'teacher';
    SELECT coalesce(
      jsonb_agg(
        jsonb_build_object('id', c.id, 'name', c.name)
        ORDER BY c.name, c.id
      ),
      '[]'::jsonb
    )
    INTO v_classes
    FROM private.teacher_class_assignments AS tca
    JOIN public.classes AS c ON c.id = tca.class_id
    WHERE tca.teacher_user_id = auth.uid()
      AND tca.revoked_at IS NULL;
  ELSE
    -- Student profile and enrollment resolution remain in the existing student flow.
    RETURN NULL;
  END IF;

  RETURN jsonb_build_object(
    'user_id', auth.uid(),
    'role', v_role,
    'classes', coalesce(v_classes, '[]'::jsonb)
  );
END;
$function$;

COMMENT ON FUNCTION public.get_current_staff_context() IS
'Returns the authenticated user''s server-authoritative staff role and permitted class list for UI context only. RLS and protected RPCs remain authoritative.';

REVOKE ALL ON FUNCTION public.get_current_staff_context() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_current_staff_context() TO authenticated;

NOTIFY pgrst, 'reload schema';
