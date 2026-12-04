-- Disposable PostgreSQL fixtures for P0-08C.5.1. Never run against hosted databases.
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN BYPASSRLS;

CREATE SCHEMA auth;
CREATE TABLE auth.users (
  id uuid PRIMARY KEY,
  email text UNIQUE
);

CREATE OR REPLACE FUNCTION auth.uid()
RETURNS uuid
LANGUAGE sql STABLE
AS $$
  SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
$$;

CREATE OR REPLACE FUNCTION auth.jwt()
RETURNS jsonb
LANGUAGE sql STABLE
AS $$
  SELECT coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb);
$$;

GRANT USAGE ON SCHEMA auth TO authenticated, anon;
GRANT EXECUTE ON FUNCTION auth.uid() TO authenticated, anon;
GRANT EXECUTE ON FUNCTION auth.jwt() TO authenticated, anon;

CREATE TABLE public.classes (
  id uuid PRIMARY KEY,
  name text NOT NULL
);

CREATE TABLE public.students (
  id uuid PRIMARY KEY,
  email text NOT NULL,
  first_name text NOT NULL,
  last_name text NOT NULL,
  student_number text,
  class_id uuid REFERENCES public.classes(id),
  validation_status text DEFAULT 'approved',
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.classes TO authenticated;
GRANT SELECT ON public.students TO authenticated;

INSERT INTO auth.users(id, email) VALUES
  ('00000000-0000-0000-0000-000000000001', 'ainapercky@gmail.com'),
  ('00000000-0000-0000-0000-000000000002', 'teacher-a@example.test'),
  ('00000000-0000-0000-0000-000000000003', 'teacher-b@example.test'),
  ('00000000-0000-0000-0000-000000000004', 'student-a@example.test'),
  ('00000000-0000-0000-0000-000000000005', 'student-b@example.test');

INSERT INTO public.classes(id, name) VALUES
  ('10000000-0000-0000-0000-000000000001', 'Classe A'),
  ('10000000-0000-0000-0000-000000000002', 'Classe B');

INSERT INTO public.students(id, email, first_name, last_name, student_number, class_id) VALUES
  ('20000000-0000-0000-0000-000000000001', 'student-a@example.test', 'Student', 'A', 'A-001',
   '10000000-0000-0000-0000-000000000001'),
  ('20000000-0000-0000-0000-000000000002', 'student-b@example.test', 'Student', 'B', 'B-001',
   '10000000-0000-0000-0000-000000000002');
