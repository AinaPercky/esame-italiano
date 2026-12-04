-- Disposable fixtures for P0-08C.4. Never run against hosted databases.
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

CREATE TABLE public.classes (
  id uuid PRIMARY KEY,
  name text NOT NULL
);

INSERT INTO auth.users(id, email) VALUES
  ('00000000-0000-0000-0000-000000000001', 'ainapercky@gmail.com'),
  ('00000000-0000-0000-0000-000000000002', 'teacher-a@example.test'),
  ('00000000-0000-0000-0000-000000000003', 'teacher-b@example.test'),
  ('00000000-0000-0000-0000-000000000004', 'student@example.test');

INSERT INTO public.classes(id, name) VALUES
  ('10000000-0000-0000-0000-000000000001', 'Classe A'),
  ('10000000-0000-0000-0000-000000000002', 'Classe B');
