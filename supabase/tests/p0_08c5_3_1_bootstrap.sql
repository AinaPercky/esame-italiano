-- Disposable PostgreSQL 16 fixtures for lesson authorization tests.
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE SCHEMA auth;
CREATE SCHEMA storage;
CREATE TABLE auth.users(id uuid PRIMARY KEY,email text UNIQUE);
GRANT USAGE ON SCHEMA auth TO anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION auth.uid()
RETURNS uuid LANGUAGE sql STABLE
AS $$
  SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid;
$$;
CREATE OR REPLACE FUNCTION auth.jwt()
RETURNS jsonb LANGUAGE sql STABLE
AS $$
  SELECT coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb,'{}'::jsonb);
$$;
CREATE OR REPLACE FUNCTION auth.role()
RETURNS text LANGUAGE sql STABLE
AS $$
  SELECT nullif(current_setting('request.jwt.claim.role',true),'');
$$;
GRANT EXECUTE ON FUNCTION auth.uid(),auth.jwt(),auth.role() TO anon,authenticated,service_role;

CREATE TABLE public.classes(
 id uuid PRIMARY KEY,
 name text NOT NULL,
 enrollment_mode text NOT NULL DEFAULT 'approval',
 archived_at timestamptz
);
CREATE TABLE public.students(
 id uuid PRIMARY KEY,
 class_id uuid REFERENCES public.classes(id),
 email text NOT NULL,
 first_name text NOT NULL,
 last_name text NOT NULL,
 student_number text,
 validation_status text DEFAULT 'approved',
 created_at timestamptz DEFAULT now()
);
CREATE TABLE public.class_enrollments(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 student_id uuid NOT NULL REFERENCES public.students(id),
 class_id uuid NOT NULL REFERENCES public.classes(id),
 status text NOT NULL DEFAULT 'active',
 created_at timestamptz DEFAULT now()
);
CREATE TABLE public.lessons(
 id uuid PRIMARY KEY,
 slug text UNIQUE NOT NULL,
 type text NOT NULL,
 level text NOT NULL,
 duration_min integer DEFAULT 10,
 title_it text NOT NULL,
 title_fr text NOT NULL,
 objective text NOT NULL,
 status text NOT NULL DEFAULT 'draft',
 method text DEFAULT 'inductive',
 sort_order integer DEFAULT 0,
 access text DEFAULT 'free',
 quiz_ref text,
 mind_map_url text,
 created_by uuid REFERENCES auth.users(id),
 created_at timestamptz DEFAULT now(),
 updated_at timestamptz DEFAULT now()
);
CREATE TABLE public.lesson_blocks(
 id uuid PRIMARY KEY,
 lesson_id uuid NOT NULL REFERENCES public.lessons(id) ON DELETE CASCADE,
 position integer NOT NULL DEFAULT 0,
 type text NOT NULL,
 content jsonb NOT NULL DEFAULT '{}'::jsonb,
 parent_block_id uuid REFERENCES public.lesson_blocks(id)
);
CREATE TABLE public.lesson_progress(
 user_id uuid NOT NULL REFERENCES auth.users(id),
 lesson_id uuid NOT NULL REFERENCES public.lessons(id) ON DELETE CASCADE,
 status text NOT NULL DEFAULT 'started',
 discovery_state jsonb NOT NULL DEFAULT '{}'::jsonb,
 updated_at timestamptz DEFAULT now(),
 PRIMARY KEY(user_id,lesson_id)
);
CREATE TABLE storage.objects(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 bucket_id text NOT NULL,
 name text NOT NULL
);

GRANT SELECT,INSERT,UPDATE,DELETE ON public.classes,public.students,public.class_enrollments,
 public.lessons,public.lesson_blocks,public.lesson_progress TO authenticated;
GRANT SELECT ON public.classes,public.lessons,public.lesson_blocks TO anon;
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
GRANT USAGE ON SCHEMA storage TO authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON storage.objects TO authenticated;

CREATE OR REPLACE FUNCTION public.class_enrollment_current_student_id()
RETURNS uuid LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''
AS $$
DECLARE v_id uuid;
BEGIN
 SELECT s.id INTO v_id FROM public.students s
 WHERE lower(s.email)=lower(coalesce(auth.jwt()->>'email',''))
   AND coalesce(s.validation_status,'approved')='approved'
 ORDER BY s.created_at DESC LIMIT 1;
 RETURN v_id;
END;
$$;
CREATE OR REPLACE FUNCTION public.class_enrollment_is_teacher()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $$
 SELECT lower(coalesce(auth.jwt()->>'email',''))='ainapercky@gmail.com';
$$;

INSERT INTO auth.users(id,email) VALUES
 ('00000000-0000-0000-0000-000000000001','ainapercky@gmail.com'),
 ('00000000-0000-0000-0000-000000000002','teacher-a@example.test'),
 ('00000000-0000-0000-0000-000000000003','teacher-b@example.test'),
 ('00000000-0000-0000-0000-000000000004','student-a@example.test'),
 ('00000000-0000-0000-0000-000000000005','student-b@example.test');

INSERT INTO public.classes(id,name) VALUES
 ('10000000-0000-0000-0000-000000000001','Classe A'),
 ('10000000-0000-0000-0000-000000000002','Classe B');
INSERT INTO public.students(id,class_id,email,first_name,last_name,student_number) VALUES
 ('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','student-a@example.test','Student','A','A-001'),
 ('20000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000002','student-b@example.test','Student','B','B-001');
INSERT INTO public.class_enrollments(student_id,class_id,status) VALUES
 ('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','active'),
 ('20000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000002','active');
