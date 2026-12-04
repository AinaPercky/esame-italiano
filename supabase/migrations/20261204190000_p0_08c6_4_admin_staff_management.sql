-- P0-08C.6.4: admin-only staff directory and teacher assignment management.
-- No browser access to auth.users or private authorization tables is granted.

CREATE OR REPLACE FUNCTION public.admin_lookup_auth_user_by_email(p_email text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_result jsonb;
BEGIN
  IF NOT private.is_admin() THEN
    RAISE EXCEPTION 'Accès réservé à l’administrateur.' USING ERRCODE = '42501';
  END IF;
  IF nullif(btrim(coalesce(p_email,'')),'') IS NULL THEN
    RAISE EXCEPTION 'Adresse e-mail obligatoire.' USING ERRCODE = '22023';
  END IF;

  SELECT jsonb_build_object('user_id',u.id,'email',u.email)
  INTO v_result
  FROM auth.users AS u
  WHERE lower(u.email) = lower(btrim(p_email))
  LIMIT 1;

  RETURN v_result;
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_list_staff_directory()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_result jsonb;
BEGIN
  IF NOT private.is_admin() THEN
    RAISE EXCEPTION 'Accès réservé à l’administrateur.' USING ERRCODE = '42501';
  END IF;

  SELECT coalesce(
    jsonb_agg(
      jsonb_build_object(
        'user_id',ur.user_id,
        'email',u.email,
        'role',ur.role,
        'classes',coalesce((
          SELECT jsonb_agg(
            jsonb_build_object('id',c.id,'name',c.name)
            ORDER BY c.name,c.id
          )
          FROM private.teacher_class_assignments AS tca
          JOIN public.classes AS c ON c.id=tca.class_id
          WHERE tca.teacher_user_id=ur.user_id
            AND tca.revoked_at IS NULL
        ),'[]'::jsonb)
      )
      ORDER BY u.email
    ),
    '[]'::jsonb
  )
  INTO v_result
  FROM private.user_roles AS ur
  JOIN auth.users AS u ON u.id=ur.user_id
  WHERE ur.role IN ('admin','teacher');

  RETURN v_result;
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_revoke_teacher_role(p_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_deleted integer;
BEGIN
  IF NOT private.is_admin() THEN
    RAISE EXCEPTION 'Accès réservé à l’administrateur.' USING ERRCODE = '42501';
  END IF;
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'Utilisateur obligatoire.' USING ERRCODE = '22023';
  END IF;

  UPDATE private.teacher_class_assignments
  SET revoked_at=now()
  WHERE teacher_user_id=p_user_id
    AND revoked_at IS NULL;

  DELETE FROM private.user_roles
  WHERE user_id=p_user_id AND role='teacher';
  GET DIAGNOSTICS v_deleted = ROW_COUNT;

  IF v_deleted=0 THEN
    RAISE EXCEPTION 'Aucun rôle professeur actif pour ce compte.' USING ERRCODE = 'P0002';
  END IF;
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_lookup_auth_user_by_email(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_list_staff_directory() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_revoke_teacher_role(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_lookup_auth_user_by_email(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_list_staff_directory() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_revoke_teacher_role(uuid) TO authenticated;

COMMENT ON FUNCTION public.admin_lookup_auth_user_by_email(text) IS
'Admin-only exact email lookup of an existing Supabase Auth account; does not create users or expose the auth directory.';
COMMENT ON FUNCTION public.admin_list_staff_directory() IS
'Admin-only list of staff roles and active teacher class assignments.';
COMMENT ON FUNCTION public.admin_revoke_teacher_role(uuid) IS
'Admin-only revocation of a teacher role and all active class assignments.';

NOTIFY pgrst, 'reload schema';
