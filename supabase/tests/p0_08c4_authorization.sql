-- P0-08C.4 authorization contract tests on disposable PostgreSQL.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM private.user_roles
    WHERE user_id = '00000000-0000-0000-0000-000000000001'
      AND role = 'admin'
  ) THEN
    RAISE EXCEPTION 'Legacy administrator was not bootstrapped';
  END IF;
  IF has_table_privilege('authenticated', 'private.user_roles', 'SELECT')
     OR has_table_privilege('authenticated', 'private.teacher_class_assignments', 'SELECT') THEN
    RAISE EXCEPTION 'Authenticated users must not read private authorization tables';
  END IF;
  IF NOT has_function_privilege('authenticated', 'private.can_manage_class(uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'Authenticated role must be able to evaluate class scope helper';
  END IF;
END;
$$;

-- Administrator provisions a teacher and assigns only class A.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', false);
SELECT set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-000000000001","email":"ainapercky@gmail.com","user_metadata":{"role":"student"}}', false);
SELECT public.admin_set_staff_role(
  '00000000-0000-0000-0000-000000000002', 'teacher'
);
SELECT public.admin_set_teacher_class_assignment(
  '00000000-0000-0000-0000-000000000002',
  '10000000-0000-0000-0000-000000000001',
  true
);
RESET ROLE;

-- Teacher can manage A but not B, regardless of forged user_metadata.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', false);
SELECT set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-000000000002","email":"teacher-a@example.test","user_metadata":{"role":"admin"}}', false);
DO $$
BEGIN
  IF NOT private.is_teacher_of_class('10000000-0000-0000-0000-000000000001') THEN
    RAISE EXCEPTION 'Assigned teacher should manage class A';
  END IF;
  IF private.is_teacher_of_class('10000000-0000-0000-0000-000000000002') THEN
    RAISE EXCEPTION 'Teacher must not manage unassigned class B';
  END IF;
  IF NOT private.can_manage_class('10000000-0000-0000-0000-000000000001') THEN
    RAISE EXCEPTION 'Class A should be manageable';
  END IF;
  IF private.can_manage_class('10000000-0000-0000-0000-000000000002') THEN
    RAISE EXCEPTION 'Forged user_metadata must not grant access to class B';
  END IF;
  IF private.is_admin() THEN
    RAISE EXCEPTION 'Forged user_metadata must not grant admin role';
  END IF;
END;
$$;
RESET ROLE;

-- A teacher cannot assign another teacher or modify staff roles.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', false);
SELECT set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-000000000002","email":"teacher-a@example.test"}', false);
DO $$
BEGIN
  BEGIN
    PERFORM public.admin_set_staff_role(
      '00000000-0000-0000-0000-000000000003', 'admin'
    );
    RAISE EXCEPTION 'Teacher unexpectedly changed a staff role';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;
  BEGIN
    PERFORM public.admin_set_teacher_class_assignment(
      '00000000-0000-0000-0000-000000000003',
      '10000000-0000-0000-0000-000000000002',
      true
    );
    RAISE EXCEPTION 'Teacher unexpectedly assigned another teacher';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;
END;
$$;
RESET ROLE;

-- Admin revokes class A; subsequent teacher authorization must fail.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', false);
SELECT set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-000000000001","email":"ainapercky@gmail.com"}', false);
SELECT public.admin_set_teacher_class_assignment(
  '00000000-0000-0000-0000-000000000002',
  '10000000-0000-0000-0000-000000000001',
  false
);
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', false);
SELECT set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-000000000002","email":"teacher-a@example.test"}', false);
DO $$
BEGIN
  IF private.can_manage_class('10000000-0000-0000-0000-000000000001') THEN
    RAISE EXCEPTION 'Revoked assignment must stop granting access';
  END IF;
END;
$$;
RESET ROLE;
