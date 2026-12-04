-- P0-08C.6.1 server-authoritative frontend context RPC tests.
-- Run only against disposable PostgreSQL fixtures.

DO $$
BEGIN
  IF has_function_privilege('anon','public.get_current_staff_context()','EXECUTE') THEN
    RAISE EXCEPTION 'Anonymous users must not execute the staff-context RPC.';
  END IF;
  IF NOT has_function_privilege('authenticated','public.get_current_staff_context()','EXECUTE') THEN
    RAISE EXCEPTION 'Authenticated users must execute the staff-context RPC.';
  END IF;
END;
$$;

-- Provision teacher A with class A only.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
SELECT set_config('request.jwt.claim.role','authenticated',false);
SELECT set_config('request.jwt.claims',
 '{"sub":"00000000-0000-0000-0000-000000000001","email":"ainapercky@gmail.com","user_metadata":{"role":"student"}}',false);
SELECT public.admin_set_staff_role('00000000-0000-0000-0000-000000000002','teacher');
SELECT public.admin_set_teacher_class_assignment(
 '00000000-0000-0000-0000-000000000002',
 '10000000-0000-0000-0000-000000000001',true
);
RESET ROLE;

-- Admin receives the global role and all classes, irrespective of user_metadata.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
SELECT set_config('request.jwt.claim.role','authenticated',false);
SELECT set_config('request.jwt.claims',
 '{"sub":"00000000-0000-0000-0000-000000000001","email":"ainapercky@gmail.com","user_metadata":{"role":"student"}}',false);
DO $$
DECLARE v_context jsonb;
BEGIN
  v_context := public.get_current_staff_context();
  IF v_context IS NULL OR v_context->>'role' IS DISTINCT FROM 'admin' THEN
    RAISE EXCEPTION 'Legacy administrator must resolve as admin.';
  END IF;
  IF v_context IS NULL OR v_context->>'user_id' IS DISTINCT FROM '00000000-0000-0000-0000-000000000001' THEN
    RAISE EXCEPTION 'Context user id must come from auth.uid().';
  END IF;
  IF v_context IS NULL OR coalesce(jsonb_array_length(v_context->'classes'),-1) <> 2 THEN
    RAISE EXCEPTION 'Administrator must receive all classes.';
  END IF;
END;
$$;
RESET ROLE;

-- Teacher gets only their currently assigned class, even with forged metadata.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
SELECT set_config('request.jwt.claim.role','authenticated',false);
SELECT set_config('request.jwt.claims',
 '{"sub":"00000000-0000-0000-0000-000000000002","email":"teacher-a@example.test","user_metadata":{"role":"admin"}}',false);
DO $$
DECLARE v_context jsonb;
BEGIN
  v_context := public.get_current_staff_context();
  IF v_context IS NULL OR v_context->>'role' IS DISTINCT FROM 'teacher' THEN
    RAISE EXCEPTION 'Teacher role must come from private.user_roles, not user_metadata.';
  END IF;
  IF v_context IS NULL OR coalesce(jsonb_array_length(v_context->'classes'),-1) <> 1 THEN
    RAISE EXCEPTION 'Teacher must receive only their assigned class.';
  END IF;
  IF v_context IS NULL OR v_context->'classes'->0->>'id' IS DISTINCT FROM '10000000-0000-0000-0000-000000000001' THEN
    RAISE EXCEPTION 'Teacher context returned a class outside their assignment.';
  END IF;
END;
$$;
RESET ROLE;

-- A normal student is not misclassified as staff.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000004',false);
SELECT set_config('request.jwt.claim.role','authenticated',false);
SELECT set_config('request.jwt.claims',
 '{"sub":"00000000-0000-0000-0000-000000000004","email":"student@example.test","user_metadata":{"role":"admin"}}',false);
DO $$
BEGIN
  IF public.get_current_staff_context() IS NOT NULL THEN
    RAISE EXCEPTION 'Student must not receive a staff context.';
  END IF;
END;
$$;
RESET ROLE;

-- Revoking the assignment is reflected immediately by the next context read.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
SELECT set_config('request.jwt.claim.role','authenticated',false);
SELECT set_config('request.jwt.claims',
 '{"sub":"00000000-0000-0000-0000-000000000001","email":"ainapercky@gmail.com"}',false);
SELECT public.admin_set_teacher_class_assignment(
 '00000000-0000-0000-0000-000000000002',
 '10000000-0000-0000-0000-000000000001',false
);
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
SELECT set_config('request.jwt.claim.role','authenticated',false);
SELECT set_config('request.jwt.claims',
 '{"sub":"00000000-0000-0000-0000-000000000002","email":"teacher-a@example.test"}',false);
DO $$
DECLARE v_context jsonb;
BEGIN
  v_context := public.get_current_staff_context();
  IF v_context IS NULL OR v_context->>'role' IS DISTINCT FROM 'teacher' THEN
    RAISE EXCEPTION 'Teacher role should remain after class revocation.';
  END IF;
  IF v_context IS NULL OR coalesce(jsonb_array_length(v_context->'classes'),-1) <> 0 THEN
    RAISE EXCEPTION 'Revoked class must disappear from the next context read.';
  END IF;
END;
$$;
RESET ROLE;
