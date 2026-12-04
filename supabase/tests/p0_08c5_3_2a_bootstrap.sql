-- Disposable PostgreSQL 16 fixtures for P0-08C.5.3.2A oral-exam tests.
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

CREATE TABLE public.classes(
 id uuid PRIMARY KEY,
 name text NOT NULL,
 archived_at timestamptz
);
CREATE TABLE public.students(
 id uuid PRIMARY KEY,
 class_id uuid REFERENCES public.classes(id),
 first_name text NOT NULL,
 last_name text NOT NULL,
 gender text NOT NULL DEFAULT 'homme',
 email text NOT NULL,
 student_number text,
 avatar_url text,
 validation_status text DEFAULT 'approved',
 created_at timestamptz DEFAULT now(),
 updated_at timestamptz DEFAULT now()
);
CREATE TABLE public.class_enrollments(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 student_id uuid NOT NULL REFERENCES public.students(id),
 class_id uuid NOT NULL REFERENCES public.classes(id),
 status text NOT NULL DEFAULT 'active'
);
CREATE TABLE public.exams(
 id uuid PRIMARY KEY,
 class_id uuid NOT NULL REFERENCES public.classes(id),
 is_global boolean NOT NULL DEFAULT false,
 title text NOT NULL,
 description text,
 level text,
 exam_date date NOT NULL DEFAULT current_date,
 duration_seconds integer NOT NULL DEFAULT 180,
 status text NOT NULL DEFAULT 'draft',
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.oral_exam_classes(
 exam_id uuid NOT NULL REFERENCES public.exams(id) ON DELETE CASCADE,
 class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
 created_at timestamptz DEFAULT now(),
 PRIMARY KEY(exam_id,class_id)
);
CREATE TABLE public.exam_rubrics(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 exam_id uuid NOT NULL REFERENCES public.exams(id) ON DELETE CASCADE,
 title text NOT NULL,
 question text NOT NULL,
 example_sentence text NOT NULL,
 points numeric(5,2) NOT NULL DEFAULT 1,
 position integer NOT NULL,
 UNIQUE(exam_id,position)
);
CREATE TABLE public.evaluations(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 exam_id uuid NOT NULL REFERENCES public.exams(id) ON DELETE CASCADE,
 student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
 total_score numeric(5,2) NOT NULL DEFAULT 0,
 status text NOT NULL DEFAULT 'completed',
 max_duration_seconds integer NOT NULL DEFAULT 180,
 duration_used_seconds integer DEFAULT 0,
 timer_status text DEFAULT 'not_timed',
 created_at timestamptz DEFAULT now(),
 updated_at timestamptz DEFAULT now(),
 UNIQUE(exam_id,student_id)
);
CREATE TABLE public.evaluation_details(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 evaluation_id uuid NOT NULL REFERENCES public.evaluations(id) ON DELETE CASCADE,
 rubric_id uuid NOT NULL REFERENCES public.exam_rubrics(id) ON DELETE CASCADE,
 is_validated boolean NOT NULL DEFAULT false,
 awarded_points numeric(5,2) NOT NULL DEFAULT 0,
 error_note text,
 UNIQUE(evaluation_id,rubric_id)
);
CREATE TABLE public.exam_pass_order(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 exam_id uuid NOT NULL REFERENCES public.exams(id) ON DELETE CASCADE,
 student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
 position integer NOT NULL,
 status text NOT NULL DEFAULT 'waiting',
 created_at timestamptz DEFAULT now(),
 UNIQUE(exam_id,student_id),
 UNIQUE(exam_id,position)
);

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
AS $$ SELECT lower(coalesce(auth.jwt()->>'email',''))='ainapercky@gmail.com' $$;

ALTER TABLE public.classes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.class_enrollments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.oral_exam_classes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_rubrics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.evaluations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.evaluation_details ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_pass_order ENABLE ROW LEVEL SECURITY;

CREATE POLICY classes_read_available ON public.classes FOR SELECT TO anon,authenticated USING(archived_at IS NULL OR public.class_enrollment_is_teacher());
CREATE POLICY students_teacher_manage ON public.students FOR ALL TO authenticated USING(public.class_enrollment_is_teacher()) WITH CHECK(public.class_enrollment_is_teacher());
CREATE POLICY students_self_read ON public.students FOR SELECT TO authenticated USING(lower(email)=lower(coalesce(auth.jwt()->>'email','')));
CREATE POLICY exams_teacher_manage ON public.exams FOR ALL TO authenticated USING(public.class_enrollment_is_teacher()) WITH CHECK(public.class_enrollment_is_teacher());
CREATE POLICY exams_student_read_enrolled ON public.exams FOR SELECT TO authenticated USING(
 public.class_enrollment_current_student_id() IS NOT NULL AND (is_global OR EXISTS(
  SELECT 1 FROM public.oral_exam_classes oec
  WHERE oec.exam_id=exams.id AND (
   EXISTS(SELECT 1 FROM public.class_enrollments ce WHERE ce.student_id=public.class_enrollment_current_student_id() AND ce.class_id=oec.class_id AND ce.status='active')
   OR EXISTS(SELECT 1 FROM public.students s WHERE s.id=public.class_enrollment_current_student_id() AND s.class_id=oec.class_id)
  )
 )
));
CREATE POLICY oral_exam_classes_teacher_manage ON public.oral_exam_classes FOR ALL TO authenticated USING(public.class_enrollment_is_teacher()) WITH CHECK(public.class_enrollment_is_teacher());
CREATE POLICY oral_exam_classes_student_read ON public.oral_exam_classes FOR SELECT TO authenticated USING(
 EXISTS(SELECT 1 FROM public.class_enrollments ce WHERE ce.student_id=public.class_enrollment_current_student_id() AND ce.class_id=oral_exam_classes.class_id AND ce.status='active')
 OR EXISTS(SELECT 1 FROM public.students s WHERE s.id=public.class_enrollment_current_student_id() AND s.class_id=oral_exam_classes.class_id)
);
CREATE POLICY exam_rubrics_teacher_manage ON public.exam_rubrics FOR ALL TO authenticated USING(public.class_enrollment_is_teacher()) WITH CHECK(public.class_enrollment_is_teacher());
CREATE POLICY exam_rubrics_student_read_enrolled ON public.exam_rubrics FOR SELECT TO authenticated USING(EXISTS(SELECT 1 FROM public.exams e WHERE e.id=exam_rubrics.exam_id));
CREATE POLICY evaluations_teacher_manage ON public.evaluations FOR ALL TO authenticated USING(public.class_enrollment_is_teacher()) WITH CHECK(public.class_enrollment_is_teacher());
CREATE POLICY evaluations_student_read_own ON public.evaluations FOR SELECT TO authenticated USING(student_id=public.class_enrollment_current_student_id());
CREATE POLICY evaluation_details_teacher_manage ON public.evaluation_details FOR ALL TO authenticated USING(public.class_enrollment_is_teacher()) WITH CHECK(public.class_enrollment_is_teacher());
CREATE POLICY evaluation_details_student_read_own ON public.evaluation_details FOR SELECT TO authenticated USING(
 EXISTS(SELECT 1 FROM public.evaluations ev WHERE ev.id=evaluation_details.evaluation_id AND ev.student_id=public.class_enrollment_current_student_id())
);
CREATE POLICY exam_pass_order_teacher_manage ON public.exam_pass_order FOR ALL TO authenticated USING(public.class_enrollment_is_teacher()) WITH CHECK(public.class_enrollment_is_teacher());
CREATE POLICY exam_pass_order_student_read_own ON public.exam_pass_order FOR SELECT TO authenticated USING(student_id=public.class_enrollment_current_student_id());

GRANT SELECT,INSERT,UPDATE,DELETE ON public.classes,public.students,public.class_enrollments,
 public.exams,public.oral_exam_classes,public.exam_rubrics,public.evaluations,
 public.evaluation_details,public.exam_pass_order TO authenticated;
GRANT SELECT ON public.classes TO anon;
