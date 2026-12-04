-- P0-08C.6.4 admin staff directory and teacher assignment tests.
-- Disposable PostgreSQL only.

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
SELECT set_config('request.jwt.claim.role','authenticated',false);
SELECT set_config('request.jwt.claims',
 '{"sub":"00000000-0000-0000-0000-000000000001","email":"ainapercky@gmail.com"}',false);

DO $$
DECLARE v_user jsonb; v_directory jsonb;
BEGIN
  v_user := public.admin_lookup_auth_user_by_email('teacher-a@example.test');
  IF v_user IS NULL
     OR v_user->>'user_id' IS DISTINCT FROM '00000000-0000-0000-0000-000000000002'
     OR v_user->>'email' IS DISTINCT FROM 'teacher-a@example.test' THEN
    RAISE EXCEPTION 'Admin email lookup did not return the expected Auth account.';
  END IF;
  IF public.admin_lookup_auth_user_by_email('missing@example.test') IS NOT NULL THEN
    RAISE EXCEPTION 'Unknown Auth account must return null.';
  END IF;
  SELECT public.admin_list_staff_directory() INTO v_directory;
  IF jsonb_typeof(v_directory) <> 'array' OR jsonb_array_length(v_directory) <> 1 THEN
    RAISE EXCEPTION 'Staff directory should initially contain the legacy administrator only.';
  END IF;
END;
$$;

SELECT public.admin_set_staff_role('00000000-0000-0000-0000-000000000002','teacher');
SELECT public.admin_set_teacher_class_assignment(
 '00000000-0000-0000-0000-000000000002',
 '10000000-0000-0000-0000-000000000001',true
);
SELECT public.admin_set_teacher_class_assignment(
 '00000000-0000-0000-0000-000000000002',
 '10000000-0000-0000-0000-000000000002',true
);

DO $$
DECLARE v_directory jsonb; v_teacher jsonb;
BEGIN
  v_directory := public.admin_list_staff_directory();
  SELECT entries.item INTO v_teacher
  FROM jsonb_array_elements(v_directory) AS entries(item)
  WHERE entries.item->>'email'='teacher-a@example.test';
  IF v_teacher IS NULL OR v_teacher->>'role' IS DISTINCT FROM 'teacher' THEN
    RAISE EXCEPTION 'Teacher was not included in staff directory.';
  END IF;
  IF jsonb_array_length(v_teacher->'classes') <> 2 THEN
    RAISE EXCEPTION 'Directory must return both active teacher assignments.';
  END IF;
END;
$$;
RESET ROLE;

-- Teacher cannot look up accounts, enumerate staff, or revoke a role.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
SELECT set_config('request.jwt.claim.role','authenticated',false);
SELECT set_config('request.jwt.claims',
 '{"sub":"00000000-0000-0000-0000-000000000002","email":"teacher-a@example.test"}',false);
DO $$
BEGIN
  BEGIN
    PERFORM public.admin_lookup_auth_user_by_email('teacher-b@example.test');
    RAISE EXCEPTION 'Teacher unexpectedly looked up an Auth account.';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM public.admin_list_staff_directory();
    RAISE EXCEPTION 'Teacher unexpectedly enumerated the staff directory.';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM public.admin_revoke_teacher_role('00000000-0000-0000-0000-000000000003');
    RAISE EXCEPTION 'Teacher unexpectedly revoked a staff role.';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END;
$$;
RESET ROLE;

-- Admin revocation removes the role and all active assignments immediately.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
SELECT set_config('request.jwt.claim.role','authenticated',false);
SELECT set_config('request.jwt.claims',
 '{"sub":"00000000-0000-0000-0000-000000000001","email":"ainapercky@gmail.com"}',false);
SELECT public.admin_revoke_teacher_role('00000000-0000-0000-0000-000000000002');
RESET ROLE;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM private.user_roles
    WHERE user_id='00000000-0000-0000-0000-000000000002' AND role='teacher'
  ) THEN
    RAISE EXCEPTION 'Teacher role was not revoked.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM private.teacher_class_assignments
    WHERE teacher_user_id='00000000-0000-0000-0000-000000000002' AND revoked_at IS NULL
  ) THEN
    RAISE EXCEPTION 'Active class assignments were not revoked.';
  END IF;
END;
$$;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
SELECT set_config('request.jwt.claim.role','authenticated',false);
SELECT set_config('request.jwt.claims',
 '{"sub":"00000000-0000-0000-0000-000000000002","email":"teacher-a@example.test"}',false);
DO $$
BEGIN
  IF private.is_teacher_of_class('10000000-0000-0000-0000-000000000001') THEN
    RAISE EXCEPTION 'Revoked teacher still has class access.';
  END IF;
  IF public.get_current_staff_context() IS NOT NULL THEN
    RAISE EXCEPTION 'Revoked teacher role must disappear from staff context.';
  END IF;
END;
$$;
RESET ROLE;
