-- Disposable PostgreSQL 16 fixtures for P0-08C.5.3.2B1.
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE SCHEMA auth;
CREATE OR REPLACE FUNCTION auth.uid()
RETURNS uuid LANGUAGE sql STABLE
AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
CREATE OR REPLACE FUNCTION auth.jwt()
RETURNS jsonb LANGUAGE sql STABLE
AS $$ SELECT coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb,'{}'::jsonb) $$;
CREATE OR REPLACE FUNCTION auth.role()
RETURNS text LANGUAGE sql STABLE
AS $$ SELECT nullif(current_setting('request.jwt.claim.role',true),'') $$;
CREATE TABLE auth.users(id uuid PRIMARY KEY,email text UNIQUE);
INSERT INTO auth.users(id,email) VALUES
 ('00000000-0000-0000-0000-000000000001','ainapercky@gmail.com'),
 ('00000000-0000-0000-0000-000000000002','teacher-a@example.test'),
 ('00000000-0000-0000-0000-000000000003','teacher-b@example.test'),
 ('00000000-0000-0000-0000-000000000004','student-a@example.test'),
 ('00000000-0000-0000-0000-000000000005','student-b@example.test');
GRANT USAGE ON SCHEMA auth TO anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION auth.uid(),auth.jwt(),auth.role() TO anon,authenticated,service_role;

CREATE TABLE public.classes(id uuid PRIMARY KEY,name text NOT NULL,archived_at timestamptz);
INSERT INTO public.classes(id,name) VALUES
 ('10000000-0000-0000-0000-000000000001','Classe A'),
 ('10000000-0000-0000-0000-000000000002','Classe B');
CREATE TABLE public.students(
 id uuid PRIMARY KEY,
 class_id uuid REFERENCES public.classes(id),
 first_name text NOT NULL,
 last_name text NOT NULL,
 email text NOT NULL,
 student_number text,
 validation_status text DEFAULT 'approved'
);
INSERT INTO public.students(id,class_id,first_name,last_name,email,student_number) VALUES
 ('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','Student','A','student-a@example.test','A-001'),
 ('20000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000002','Student','B','student-b@example.test','B-001');
CREATE TABLE public.class_enrollments(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 student_id uuid NOT NULL REFERENCES public.students(id),
 class_id uuid NOT NULL REFERENCES public.classes(id),
 status text NOT NULL DEFAULT 'active'
);
INSERT INTO public.class_enrollments(student_id,class_id,status) VALUES
 ('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','active'),
 ('20000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000002','active');

CREATE TABLE public.written_exams(
 id uuid PRIMARY KEY,
 title text NOT NULL,
 description text DEFAULT '',
 level text,
 status text NOT NULL DEFAULT 'draft',
 created_by uuid,
 created_at timestamptz DEFAULT now()
);
CREATE TABLE public.written_exam_classes(
 exam_id uuid NOT NULL REFERENCES public.written_exams(id) ON DELETE CASCADE,
 class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE RESTRICT,
 PRIMARY KEY(exam_id,class_id)
);
CREATE TABLE public.written_exam_versions(
 id uuid PRIMARY KEY,
 exam_id uuid NOT NULL REFERENCES public.written_exams(id) ON DELETE CASCADE,
 version_number integer NOT NULL,
 status text NOT NULL DEFAULT 'draft',
 UNIQUE(exam_id,version_number),
 UNIQUE(exam_id,id)
);
CREATE TABLE public.written_exam_version_classes(
 version_id uuid NOT NULL REFERENCES public.written_exam_versions(id) ON DELETE CASCADE,
 class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE RESTRICT,
 PRIMARY KEY(version_id,class_id)
);
CREATE TABLE public.written_exam_sections(
 id uuid PRIMARY KEY,
 version_id uuid NOT NULL REFERENCES public.written_exam_versions(id) ON DELETE CASCADE,
 title text NOT NULL
);
CREATE TABLE public.written_exam_questions(
 id uuid PRIMARY KEY,
 section_id uuid NOT NULL REFERENCES public.written_exam_sections(id) ON DELETE CASCADE,
 prompt text NOT NULL
);
CREATE TABLE public.written_exam_answer_keys(
 question_id uuid PRIMARY KEY REFERENCES public.written_exam_questions(id) ON DELETE CASCADE,
 answer_key jsonb NOT NULL
);
CREATE TABLE public.written_exam_attempts(
 id uuid PRIMARY KEY,
 exam_id uuid NOT NULL REFERENCES public.written_exams(id) ON DELETE RESTRICT,
 version_id uuid NOT NULL REFERENCES public.written_exam_versions(id) ON DELETE RESTRICT,
 student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
 status text NOT NULL DEFAULT 'submitted',
 raw_max numeric NOT NULL DEFAULT 10,
 deadline_at timestamptz NOT NULL DEFAULT now(),
 CONSTRAINT written_attempt_version_matches_exam
  FOREIGN KEY(exam_id,version_id) REFERENCES public.written_exam_versions(exam_id,id) ON DELETE RESTRICT
);
CREATE TABLE public.written_exam_section_results(
 id uuid PRIMARY KEY,
 attempt_id uuid NOT NULL REFERENCES public.written_exam_attempts(id) ON DELETE CASCADE,
 section_id uuid NOT NULL REFERENCES public.written_exam_sections(id) ON DELETE RESTRICT,
 raw_score numeric NOT NULL DEFAULT 0
);
CREATE TABLE public.written_exam_integrity_events(
 id uuid PRIMARY KEY,
 attempt_id uuid NOT NULL REFERENCES public.written_exam_attempts(id) ON DELETE CASCADE,
 event_type text NOT NULL,
 occurred_at timestamptz DEFAULT now(),
 details jsonb DEFAULT '{}'::jsonb
);

CREATE OR REPLACE FUNCTION public.written_exam_is_teacher()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $$ SELECT lower(coalesce(auth.jwt()->>'email',''))='ainapercky@gmail.com' $$;

DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY[
  'written_exams','written_exam_classes','written_exam_versions','written_exam_version_classes',
  'written_exam_sections','written_exam_questions','written_exam_answer_keys',
  'written_exam_attempts','written_exam_section_results','written_exam_integrity_events'
 ] LOOP
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('CREATE POLICY written_teacher_all ON public.%I FOR ALL TO authenticated USING (public.written_exam_is_teacher()) WITH CHECK (public.written_exam_is_teacher())',t);
 END LOOP;
END;
$$;

GRANT SELECT,INSERT,UPDATE,DELETE ON public.classes,public.students,public.class_enrollments,
 public.written_exams,public.written_exam_classes,public.written_exam_versions,
 public.written_exam_version_classes,public.written_exam_sections,public.written_exam_questions,
 public.written_exam_answer_keys,public.written_exam_attempts,public.written_exam_section_results,
 public.written_exam_integrity_events TO authenticated;
