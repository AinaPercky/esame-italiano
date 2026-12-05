-- Disposable fixture for P0-08C.7.2 only. Never run against hosted databases.
CREATE EXTENSION IF NOT EXISTS pgcrypto;
DO $$ BEGIN
  CREATE ROLE anon NOLOGIN;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE ROLE authenticated NOLOGIN;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE ROLE service_role NOLOGIN BYPASSRLS;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE SCHEMA IF NOT EXISTS auth;
CREATE SCHEMA IF NOT EXISTS private;
CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
$$;
CREATE OR REPLACE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$
  SELECT coalesce(nullif(current_setting('request.jwt.claim.role',true),''),'')
$$;
CREATE OR REPLACE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$
  SELECT coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb,'{}'::jsonb)
$$;
GRANT USAGE ON SCHEMA auth, private TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION auth.uid(),auth.role(),auth.jwt() TO anon,authenticated,service_role;

CREATE TABLE public.classes(id uuid PRIMARY KEY,name text NOT NULL);
CREATE TABLE public.students(
  id uuid PRIMARY KEY,email text,validation_status text DEFAULT 'approved',created_at timestamptz DEFAULT now()
);
CREATE TABLE public.class_enrollments(
  student_id uuid NOT NULL,class_id uuid NOT NULL,status text NOT NULL
);
CREATE TABLE public.quizzes(
  id text PRIMARY KEY,is_public boolean DEFAULT false,public_id text,status text,
  class_id text,class_ids text[] DEFAULT ARRAY[]::text[]
);
CREATE TABLE public.quiz_submissions(quiz_id text,student_id text);
CREATE TABLE public.exercises(id uuid PRIMARY KEY,status text NOT NULL);
CREATE TABLE public.exercise_class_assignments(exercise_id uuid,class_id uuid);
CREATE TABLE public.lessons(id uuid PRIMARY KEY,status text NOT NULL);
CREATE TABLE public.lesson_class_assignments(lesson_id uuid,class_id uuid);

CREATE TABLE private.user_roles(user_id uuid,role text,PRIMARY KEY(user_id,role));
CREATE TABLE private.teacher_class_assignments(teacher_user_id uuid,class_id uuid,revoked_at timestamptz);

CREATE OR REPLACE FUNCTION private.is_admin() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
  SELECT auth.uid()='00000000-0000-0000-0000-000000000001'::uuid
$$;
CREATE OR REPLACE FUNCTION private.is_teacher_of_class(p_class_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
  SELECT EXISTS(SELECT 1 FROM private.user_roles ur
    JOIN private.teacher_class_assignments a ON a.teacher_user_id=ur.user_id
    WHERE ur.user_id=auth.uid() AND ur.role='teacher'
      AND a.class_id=p_class_id AND a.revoked_at IS NULL)
$$;
CREATE OR REPLACE FUNCTION private.can_manage_quiz(p_id text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
  SELECT private.is_admin() OR EXISTS(
    SELECT 1 FROM public.quizzes q
    WHERE q.id=p_id
      AND coalesce(cardinality(q.class_ids),0)>0
      AND NOT EXISTS(
        SELECT 1 FROM unnest(q.class_ids) c
        WHERE NOT private.is_teacher_of_class(c::uuid)
      )
  )
$$;
CREATE OR REPLACE FUNCTION private.can_manage_exercise(p_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
  SELECT private.is_admin() OR (
    EXISTS(SELECT 1 FROM public.exercise_class_assignments a WHERE a.exercise_id=p_id)
    AND NOT EXISTS(SELECT 1 FROM public.exercise_class_assignments a
      WHERE a.exercise_id=p_id AND NOT private.is_teacher_of_class(a.class_id))
  )
$$;
CREATE OR REPLACE FUNCTION private.can_manage_lesson(p_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
  SELECT private.is_admin() OR (
    EXISTS(SELECT 1 FROM public.lesson_class_assignments a WHERE a.lesson_id=p_id)
    AND NOT EXISTS(SELECT 1 FROM public.lesson_class_assignments a
      WHERE a.lesson_id=p_id AND NOT private.is_teacher_of_class(a.class_id))
  )
$$;
CREATE OR REPLACE FUNCTION private.lesson_is_available_to_current_user(p_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
  SELECT EXISTS(
    SELECT 1 FROM public.lesson_class_assignments a
    JOIN public.class_enrollments ce ON ce.class_id=a.class_id AND ce.status='active'
    WHERE a.lesson_id=p_id AND ce.student_id=auth.uid()
  )
$$;
CREATE OR REPLACE FUNCTION public.quiz_current_student_id() RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
  SELECT s.id::text FROM public.students s WHERE s.id=auth.uid() LIMIT 1
$$;
CREATE OR REPLACE FUNCTION public.exercise_current_student_id() RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
  SELECT s.id FROM public.students s WHERE s.id=auth.uid() LIMIT 1
$$;

INSERT INTO public.classes VALUES
 ('10000000-0000-0000-0000-000000000001','Classe A'),
 ('10000000-0000-0000-0000-000000000002','Classe B');
INSERT INTO public.students(id,email) VALUES
 ('00000000-0000-0000-0000-000000000003','student-a@example.test');
INSERT INTO public.class_enrollments VALUES
 ('00000000-0000-0000-0000-000000000003','10000000-0000-0000-0000-000000000001','active');
INSERT INTO private.user_roles VALUES
 ('00000000-0000-0000-0000-000000000002','teacher');
INSERT INTO private.teacher_class_assignments VALUES
 ('00000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000001',NULL);

INSERT INTO public.quizzes(id,is_public,public_id,status,class_id,class_ids) VALUES
 ('quiz-class-a',false,NULL,'launched','10000000-0000-0000-0000-000000000001',ARRAY['10000000-0000-0000-0000-000000000001']),
 ('quiz-class-b',false,NULL,'launched','10000000-0000-0000-0000-000000000002',ARRAY['10000000-0000-0000-0000-000000000002']),
 ('quiz-class-a-draft',false,NULL,'launched','10000000-0000-0000-0000-000000000001',ARRAY['10000000-0000-0000-0000-000000000001']);
INSERT INTO public.exercises(id,status) VALUES
 ('20000000-0000-0000-0000-000000000001','published');
INSERT INTO public.exercise_class_assignments VALUES
 ('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000002');
INSERT INTO public.lessons(id,status) VALUES
 ('30000000-0000-0000-0000-000000000001','published');
INSERT INTO public.lesson_class_assignments VALUES
 ('30000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001');
