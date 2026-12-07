-- Isolated PostgreSQL regression test for the student retry-grant write guard.
-- No production data or Supabase credentials are used.
\set ON_ERROR_STOP on

BEGIN;

CREATE SCHEMA auth;
CREATE SCHEMA private;

CREATE TABLE public.quizzes (
  id text PRIMARY KEY,
  class_id text NOT NULL,
  class_ids text[] NOT NULL DEFAULT '{}'
);

CREATE TABLE public.class_enrollments (
  student_id text NOT NULL,
  class_id text NOT NULL,
  status text NOT NULL
);

CREATE TABLE public.quiz_retry_grants (
  id uuid PRIMARY KEY,
  quiz_id text NOT NULL,
  student_id text NOT NULL,
  launch_id uuid NOT NULL,
  used_at timestamptz,
  granted_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  max_attempts integer NOT NULL DEFAULT 2,
  used_attempts integer NOT NULL DEFAULT 0
);

CREATE OR REPLACE FUNCTION auth.role()
RETURNS text LANGUAGE sql STABLE
AS $$ SELECT current_setting('percky_test.role', true) $$;

CREATE OR REPLACE FUNCTION auth.uid()
RETURNS uuid LANGUAGE sql STABLE
AS $$ SELECT nullif(current_setting('percky_test.uid', true), '')::uuid $$;

CREATE OR REPLACE FUNCTION private.is_staff()
RETURNS boolean LANGUAGE sql STABLE
AS $$ SELECT false $$;

CREATE OR REPLACE FUNCTION private.can_manage_quiz(p_quiz_id text)
RETURNS boolean LANGUAGE sql STABLE
AS $$ SELECT false $$;

CREATE OR REPLACE FUNCTION public.quiz_current_student_id()
RETURNS text LANGUAGE sql STABLE
AS $$ SELECT current_setting('percky_test.student_id', true) $$;

INSERT INTO public.quizzes (id, class_id, class_ids) VALUES
  ('quiz-1', 'class-1', ARRAY['class-1']),
  ('quiz-2', 'class-2', ARRAY['class-2']);

INSERT INTO public.class_enrollments (student_id, class_id, status) VALUES
  ('student-a', 'class-1', 'active'),
  ('student-b', 'class-1', 'active');

\ir ../../supabase/migrations/20261207120000_allow_student_retry_consumption.sql

CREATE TRIGGER quiz_retry_grants_write_guard
BEFORE INSERT OR UPDATE OR DELETE ON public.quiz_retry_grants
FOR EACH ROW EXECUTE FUNCTION private.guard_quiz_resource_write();

-- Seed fixtures through the trusted service role, as the application does.
SELECT set_config('percky_test.role', 'service_role', true);
SELECT set_config('percky_test.uid', '', true);
SELECT set_config('percky_test.student_id', '', true);

INSERT INTO public.quiz_retry_grants
  (id, quiz_id, student_id, launch_id, granted_by)
VALUES
  ('00000000-0000-0000-0000-000000000001', 'quiz-1', 'student-a',
   '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001'),
  ('00000000-0000-0000-0000-000000000002', 'quiz-1', 'student-b',
   '10000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001'),
  ('00000000-0000-0000-0000-000000000003', 'quiz-2', 'student-a',
   '10000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000001');

-- The owner can consume their own grant once.
SELECT set_config('percky_test.role', 'authenticated', true);
SELECT set_config('percky_test.uid', '30000000-0000-0000-0000-000000000001', true);
SELECT set_config('percky_test.student_id', 'student-a', true);

UPDATE public.quiz_retry_grants
SET used_at = now()
WHERE id = '00000000-0000-0000-0000-000000000001';

DO $$
BEGIN
  IF (SELECT used_at IS NULL FROM public.quiz_retry_grants
      WHERE id = '00000000-0000-0000-0000-000000000001') THEN
    RAISE EXCEPTION 'Regression: the student-owned retry grant was not consumed';
  END IF;
END;
$$;

-- A second consumption must be rejected.
DO $$
BEGIN
  BEGIN
    UPDATE public.quiz_retry_grants
    SET used_at = now() + interval '1 second'
    WHERE id = '00000000-0000-0000-0000-000000000001';
    RAISE EXCEPTION 'Regression: a retry grant was consumed more than once';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;
END;
$$;

-- The student may not edit grant metadata while consuming it.
DO $$
BEGIN
  BEGIN
    UPDATE public.quiz_retry_grants
    SET max_attempts = 99
    WHERE id = '00000000-0000-0000-0000-000000000002';
    RAISE EXCEPTION 'Regression: student changed retry-grant metadata';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;
END;
$$;

-- A student may not consume another student's grant.
DO $$
BEGIN
  BEGIN
    UPDATE public.quiz_retry_grants
    SET used_at = now()
    WHERE id = '00000000-0000-0000-0000-000000000002';
    RAISE EXCEPTION 'Regression: student consumed another student grant';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;
END;
$$;

-- Even their own grant is unusable when they are not enrolled in the quiz class.
DO $$
BEGIN
  BEGIN
    UPDATE public.quiz_retry_grants
    SET used_at = now()
    WHERE id = '00000000-0000-0000-0000-000000000003';
    RAISE EXCEPTION 'Regression: student consumed a grant outside their class';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;
END;
$$;

ROLLBACK;
