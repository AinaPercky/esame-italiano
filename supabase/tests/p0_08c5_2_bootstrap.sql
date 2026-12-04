-- Disposable PostgreSQL fixture for P0-08C.5.2. Never run on hosted/production DB.
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN BYPASSRLS;

CREATE SCHEMA auth;
CREATE TABLE auth.users (
  id uuid PRIMARY KEY,
  email text UNIQUE
);
GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION auth.uid()
RETURNS uuid LANGUAGE sql STABLE
AS $$
  SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
$$;
CREATE OR REPLACE FUNCTION auth.jwt()
RETURNS jsonb LANGUAGE sql STABLE
AS $$
  SELECT coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb);
$$;
CREATE OR REPLACE FUNCTION auth.role()
RETURNS text LANGUAGE sql STABLE
AS $$
  SELECT nullif(current_setting('request.jwt.claim.role', true), '');
$$;
GRANT EXECUTE ON FUNCTION auth.uid(), auth.jwt(), auth.role() TO anon, authenticated, service_role;

CREATE TABLE public.classes (
  id uuid PRIMARY KEY,
  name text NOT NULL,
  enrollment_mode text NOT NULL DEFAULT 'approval',
  archived_at timestamptz
);
CREATE TABLE public.students (
  id uuid PRIMARY KEY,
  class_id uuid REFERENCES public.classes(id),
  email text NOT NULL,
  first_name text NOT NULL,
  last_name text NOT NULL,
  student_number text,
  validation_status text DEFAULT 'approved',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.class_enrollments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.students(id),
  class_id uuid NOT NULL REFERENCES public.classes(id),
  status text NOT NULL DEFAULT 'active',
  started_at timestamptz DEFAULT now(),
  created_at timestamptz DEFAULT now()
);

CREATE TABLE public.quizzes (
  id text PRIMARY KEY,
  class_id text NOT NULL,
  class_ids text[],
  title text NOT NULL,
  is_public boolean NOT NULL DEFAULT false,
  public_id text,
  attendance_mode text DEFAULT 'legacy',
  category text DEFAULT 'Autre',
  level text,
  description text,
  created_at timestamptz DEFAULT now(),
  duration_minutes integer DEFAULT 10,
  status text NOT NULL DEFAULT 'draft',
  launched_at timestamptz,
  expires_at timestamptz,
  questions jsonb NOT NULL DEFAULT '[]'::jsonb,
  total_points numeric DEFAULT 20,
  presence_window_seconds integer DEFAULT 10
);
CREATE TABLE public.quiz_submissions (
  id text PRIMARY KEY,
  quiz_id text NOT NULL REFERENCES public.quizzes(id),
  student_id text NOT NULL,
  quiz_title text,
  student_name text,
  student_number text,
  class_id text,
  class_name text,
  started_at timestamptz DEFAULT now(),
  submitted_at timestamptz,
  answers jsonb DEFAULT '{}'::jsonb,
  score numeric DEFAULT 0,
  max_score numeric DEFAULT 20,
  score_20 numeric DEFAULT 0,
  status text DEFAULT 'completed',
  feedback jsonb DEFAULT '{}'::jsonb,
  date date DEFAULT current_date,
  attempt_number integer DEFAULT 1,
  is_counted boolean DEFAULT true,
  manual_review jsonb
);
CREATE TABLE public.quiz_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quiz_id text NOT NULL REFERENCES public.quizzes(id),
  student_id text NOT NULL,
  attempt_number integer DEFAULT 1
);
CREATE TABLE public.quiz_launches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quiz_id text NOT NULL REFERENCES public.quizzes(id),
  status text NOT NULL DEFAULT 'launched',
  launched_at timestamptz DEFAULT now(),
  closed_at timestamptz
);
CREATE TABLE public.quiz_participants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quiz_id text NOT NULL REFERENCES public.quizzes(id),
  launch_id uuid NOT NULL REFERENCES public.quiz_launches(id),
  student_id text NOT NULL,
  class_id text,
  presence_status text DEFAULT 'pending',
  presence_confirmed_at timestamptz,
  attendance_locked_at timestamptz,
  presence_deadline_at timestamptz,
  final_status text,
  final_score numeric,
  updated_at timestamptz DEFAULT now(),
  UNIQUE (launch_id, student_id),
  UNIQUE (quiz_id, student_id)
);
CREATE TABLE public.quiz_retry_grants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quiz_id text NOT NULL REFERENCES public.quizzes(id),
  student_id text NOT NULL,
  granted_by uuid REFERENCES auth.users(id),
  reason text NOT NULL,
  launch_id uuid REFERENCES public.quiz_launches(id),
  created_at timestamptz DEFAULT now(),
  max_attempts integer DEFAULT 1,
  used_at timestamptz,
  expires_at timestamptz,
  UNIQUE (quiz_id, student_id, launch_id)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.classes, public.students, public.class_enrollments,
  public.quizzes, public.quiz_submissions, public.quiz_attempts,
  public.quiz_launches, public.quiz_participants, public.quiz_retry_grants
TO authenticated;
GRANT SELECT ON public.classes TO anon;

INSERT INTO auth.users(id,email) VALUES
  ('00000000-0000-0000-0000-000000000001','ainapercky@gmail.com'),
  ('00000000-0000-0000-0000-000000000002','teacher-a@example.test'),
  ('00000000-0000-0000-0000-000000000003','teacher-b@example.test'),
  ('00000000-0000-0000-0000-000000000004','student-a@example.test'),
  ('00000000-0000-0000-0000-000000000005','student-b@example.test');

INSERT INTO public.classes(id,name) VALUES
  ('10000000-0000-0000-0000-000000000001','Classe A'),
  ('10000000-0000-0000-0000-000000000002','Classe B');

INSERT INTO public.students(id,class_id,email,first_name,last_name,student_number,validation_status) VALUES
  ('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','student-a@example.test','Student','A','A-001','approved'),
  ('20000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000002','student-b@example.test','Student','B','B-001','approved'),
  ('20000000-0000-0000-0000-000000000003','10000000-0000-0000-0000-000000000001','student-a2@example.test','Student','A2','A-002','approved');

INSERT INTO public.class_enrollments(student_id,class_id,status) VALUES
  ('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','active'),
  ('20000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000002','active'),
  ('20000000-0000-0000-0000-000000000003','10000000-0000-0000-0000-000000000001','active');

INSERT INTO public.quizzes(id,class_id,class_ids,title,status,is_public,questions,total_points) VALUES
  ('quiz-a','10000000-0000-0000-0000-000000000001',ARRAY['10000000-0000-0000-0000-000000000001'],'Quiz A','launched',false,'[]',20),
  ('quiz-ab','10000000-0000-0000-0000-000000000001',ARRAY['10000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000002'],'Quiz A+B','launched',false,'[]',20),
  ('quiz-b','10000000-0000-0000-0000-000000000002',ARRAY['10000000-0000-0000-0000-000000000002'],'Quiz B','launched',false,'[]',20),
  ('quiz-malformed','not-a-uuid',ARRAY[]::text[],'Quiz malformed','draft',false,'[]',20);

INSERT INTO public.quiz_launches(id,quiz_id,status) VALUES
  ('30000000-0000-0000-0000-000000000001','quiz-a','launched'),
  ('30000000-0000-0000-0000-000000000002','quiz-ab','launched'),
  ('30000000-0000-0000-0000-000000000003','quiz-b','launched');

INSERT INTO public.quiz_submissions(id,quiz_id,student_id,quiz_title,student_name,class_id,status) VALUES
  ('sub-a','quiz-a','20000000-0000-0000-0000-000000000001','Quiz A','Student A','10000000-0000-0000-0000-000000000001','completed'),
  ('sub-ab','quiz-ab','20000000-0000-0000-0000-000000000002','Quiz A+B','Student B','10000000-0000-0000-0000-000000000002','completed'),
  ('sub-b','quiz-b','20000000-0000-0000-0000-000000000002','Quiz B','Student B','10000000-0000-0000-0000-000000000002','completed');

INSERT INTO public.quiz_attempts(quiz_id,student_id) VALUES
  ('quiz-a','20000000-0000-0000-0000-000000000001'),
  ('quiz-ab','20000000-0000-0000-0000-000000000002'),
  ('quiz-b','20000000-0000-0000-0000-000000000002');

INSERT INTO public.quiz_participants(quiz_id,launch_id,student_id,class_id,presence_status) VALUES
  ('quiz-a','30000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','present'),
  ('quiz-ab','30000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000002','present'),
  ('quiz-b','30000000-0000-0000-0000-000000000003','20000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000002','present');

INSERT INTO public.quiz_retry_grants(quiz_id,student_id,granted_by,reason,launch_id) VALUES
  ('quiz-a','20000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001','Initial grant','30000000-0000-0000-0000-000000000001'),
  ('quiz-ab','20000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000001','Initial grant','30000000-0000-0000-0000-000000000002'),
  ('quiz-b','20000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000001','Initial grant','30000000-0000-0000-0000-000000000003');

-- Legacy helpers required to apply the pre-existing retry RPC migration.
CREATE OR REPLACE FUNCTION public.quiz_is_teacher()
RETURNS boolean LANGUAGE sql STABLE
AS $$ SELECT lower(coalesce(auth.jwt() ->> 'email','')) = 'ainapercky@gmail.com'; $$;
CREATE OR REPLACE FUNCTION public.quiz_current_student_id()
RETURNS text LANGUAGE sql STABLE
AS $$
  SELECT id::text FROM public.students
  WHERE lower(email) = lower(coalesce(auth.jwt() ->> 'email',''))
  ORDER BY created_at DESC LIMIT 1;
$$;
CREATE OR REPLACE FUNCTION public.quiz_sanitize_questions(p_questions jsonb)
RETURNS jsonb LANGUAGE sql IMMUTABLE
AS $$ SELECT coalesce(p_questions,'[]'::jsonb); $$;
CREATE OR REPLACE FUNCTION public.launch_quiz_with_presence(p_quiz_id text)
RETURNS jsonb LANGUAGE sql SECURITY DEFINER
AS $$ SELECT jsonb_build_object('quiz_id',p_quiz_id); $$;
