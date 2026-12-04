-- P0-08C.5.3.2B1 written-exam read-scope regression tests.

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
SELECT set_config('request.jwt.claim.role','authenticated',false);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000001","email":"ainapercky@gmail.com","role":"authenticated"}',false);
SELECT public.admin_set_staff_role('00000000-0000-0000-0000-000000000002','teacher');
SELECT public.admin_set_staff_role('00000000-0000-0000-0000-000000000003','teacher');
SELECT public.admin_set_teacher_class_assignment('00000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000001',true);
SELECT public.admin_set_teacher_class_assignment('00000000-0000-0000-0000-000000000003','10000000-0000-0000-0000-000000000002',true);
RESET ROLE;

INSERT INTO public.written_exams(id,title,description,level,status) VALUES
 ('30000000-0000-0000-0000-000000000001','Written A','Exam A','A1','published'),
 ('30000000-0000-0000-0000-000000000002','Written A+B','Exam AB','A1','published'),
 ('30000000-0000-0000-0000-000000000003','Written B','Exam B','A1','published');
INSERT INTO public.written_exam_classes(exam_id,class_id) VALUES
 ('30000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001'),
 ('30000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000001'),
 ('30000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000002'),
 ('30000000-0000-0000-0000-000000000003','10000000-0000-0000-0000-000000000002');
INSERT INTO public.written_exam_versions(id,exam_id,version_number,status) VALUES
 ('40000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001',1,'published'),
 ('40000000-0000-0000-0000-000000000002','30000000-0000-0000-0000-000000000002',1,'published'),
 ('40000000-0000-0000-0000-000000000003','30000000-0000-0000-0000-000000000003',1,'published');
INSERT INTO public.written_exam_version_classes(version_id,class_id) VALUES
 ('40000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001'),
 ('40000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000001'),
 ('40000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000002'),
 ('40000000-0000-0000-0000-000000000003','10000000-0000-0000-0000-000000000002');
INSERT INTO public.written_exam_sections(id,version_id,title) VALUES
 ('50000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000001','Section A'),
 ('50000000-0000-0000-0000-000000000002','40000000-0000-0000-0000-000000000002','Section AB'),
 ('50000000-0000-0000-0000-000000000003','40000000-0000-0000-0000-000000000003','Section B');
INSERT INTO public.written_exam_questions(id,section_id,prompt) VALUES
 ('60000000-0000-0000-0000-000000000001','50000000-0000-0000-0000-000000000001','Question A'),
 ('60000000-0000-0000-0000-000000000002','50000000-0000-0000-0000-000000000002','Question AB'),
 ('60000000-0000-0000-0000-000000000003','50000000-0000-0000-0000-000000000003','Question B');
INSERT INTO public.written_exam_answer_keys(question_id,answer_key) VALUES
 ('60000000-0000-0000-0000-000000000001','{"acceptedAnswers":["A"]}'),
 ('60000000-0000-0000-0000-000000000002','{"acceptedAnswers":["AB"]}'),
 ('60000000-0000-0000-0000-000000000003','{"acceptedAnswers":["B"]}');
INSERT INTO public.written_exam_attempts(id,exam_id,version_id,student_id,status,raw_max) VALUES
 ('70000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','graded',10),
 ('70000000-0000-0000-0000-000000000002','30000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000002','graded',10),
 ('70000000-0000-0000-0000-000000000003','30000000-0000-0000-0000-000000000002','40000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000001','graded',10),
 ('70000000-0000-0000-0000-000000000004','30000000-0000-0000-0000-000000000003','40000000-0000-0000-0000-000000000003','20000000-0000-0000-0000-000000000002','graded',10);
INSERT INTO public.written_exam_section_results(id,attempt_id,section_id,raw_score) VALUES
 ('80000000-0000-0000-0000-000000000001','70000000-0000-0000-0000-000000000001','50000000-0000-0000-0000-000000000001',8),
 ('80000000-0000-0000-0000-000000000002','70000000-0000-0000-0000-000000000002','50000000-0000-0000-0000-000000000001',7),
 ('80000000-0000-0000-0000-000000000003','70000000-0000-0000-0000-000000000003','50000000-0000-0000-0000-000000000002',6),
 ('80000000-0000-0000-0000-000000000004','70000000-0000-0000-0000-000000000004','50000000-0000-0000-0000-000000000003',5);
INSERT INTO public.written_exam_integrity_events(id,attempt_id,event_type) VALUES
 ('90000000-0000-0000-0000-000000000001','70000000-0000-0000-0000-000000000001','window_blur'),
 ('90000000-0000-0000-0000-000000000002','70000000-0000-0000-0000-000000000002','window_blur'),
 ('90000000-0000-0000-0000-000000000003','70000000-0000-0000-0000-000000000003','window_blur'),
 ('90000000-0000-0000-0000-000000000004','70000000-0000-0000-0000-000000000004','window_blur');

-- Teacher A can read only the single-class A exam and the A student's attempt.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
SELECT set_config('request.jwt.claim.role','authenticated',false);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000002","email":"teacher-a@example.test","role":"authenticated"}',false);
DO $$
DECLARE v_count integer;
BEGIN
 IF public.written_exam_is_teacher() THEN
  RAISE EXCEPTION 'Teacher role must not inherit administrator-only write RPC authorization.';
 END IF;
 IF NOT private.can_manage_written_exam('30000000-0000-0000-0000-000000000001')
    OR private.can_manage_written_exam('30000000-0000-0000-0000-000000000002')
    OR private.can_manage_written_exam('30000000-0000-0000-0000-000000000003') THEN
  RAISE EXCEPTION 'Teacher A scope must include only exam A.';
 END IF;
 SELECT count(*) INTO v_count FROM public.written_exams;
 IF v_count <> 1 THEN RAISE EXCEPTION 'Teacher A should see one written exam; saw %',v_count; END IF;
 SELECT count(*) INTO v_count FROM public.written_exam_classes;
 IF v_count <> 1 THEN RAISE EXCEPTION 'Teacher A should see one exam-class row; saw %',v_count; END IF;
 SELECT count(*) INTO v_count FROM public.written_exam_versions;
 IF v_count <> 1 THEN RAISE EXCEPTION 'Teacher A should see one version; saw %',v_count; END IF;
 SELECT count(*) INTO v_count FROM public.written_exam_version_classes;
 IF v_count <> 1 THEN RAISE EXCEPTION 'Teacher A should see one version-class row; saw %',v_count; END IF;
 SELECT count(*) INTO v_count FROM public.written_exam_sections;
 IF v_count <> 1 THEN RAISE EXCEPTION 'Teacher A should see one section; saw %',v_count; END IF;
 SELECT count(*) INTO v_count FROM public.written_exam_questions;
 IF v_count <> 1 THEN RAISE EXCEPTION 'Teacher A should see one question; saw %',v_count; END IF;
 SELECT count(*) INTO v_count FROM public.written_exam_answer_keys;
 IF v_count <> 1 THEN RAISE EXCEPTION 'Teacher A should see one answer key; saw %',v_count; END IF;
 SELECT count(*) INTO v_count FROM public.written_exam_attempts;
 IF v_count <> 1 THEN RAISE EXCEPTION 'Teacher A should see only the A attempt of student A; saw %',v_count; END IF;
 SELECT count(*) INTO v_count FROM public.written_exam_section_results;
 IF v_count <> 1 THEN RAISE EXCEPTION 'Teacher A should see one section result; saw %',v_count; END IF;
 SELECT count(*) INTO v_count FROM public.written_exam_integrity_events;
 IF v_count <> 1 THEN RAISE EXCEPTION 'Teacher A should see one integrity event; saw %',v_count; END IF;

 -- Teachers cannot bypass the existing SECURITY DEFINER RPC guard or direct table writes.
 BEGIN
  INSERT INTO public.written_exams(id,title) VALUES('30000000-0000-0000-0000-000000000009','Denied');
  RAISE EXCEPTION 'Teacher A unexpectedly inserted a written exam directly.';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
 UPDATE public.written_exam_questions
 SET prompt='Tampered'
 WHERE id='60000000-0000-0000-0000-000000000001';
 GET DIAGNOSTICS v_count = ROW_COUNT;
 IF v_count <> 0 THEN RAISE EXCEPTION 'Teacher A unexpectedly modified written exam content directly.'; END IF;
END;
$$;
RESET ROLE;

-- Teacher B can read B only; neither teacher can manage the A+B resource.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
SELECT set_config('request.jwt.claim.role','authenticated',false);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000003","email":"teacher-b@example.test","role":"authenticated"}',false);
DO $$
DECLARE v_count integer;
BEGIN
 IF private.can_manage_written_exam('30000000-0000-0000-0000-000000000002') THEN
  RAISE EXCEPTION 'Teacher B unexpectedly manages the A+B exam.';
 END IF;
 SELECT count(*) INTO v_count FROM public.written_exams;
 IF v_count <> 1 THEN RAISE EXCEPTION 'Teacher B should see one written exam; saw %',v_count; END IF;
END;
$$;
RESET ROLE;

-- Students do not get direct access to answer keys or teacher result tables.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000004',false);
SELECT set_config('request.jwt.claim.role','authenticated',false);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000004","email":"student-a@example.test","role":"authenticated"}',false);
DO $$
DECLARE v_count integer;
BEGIN
 SELECT count(*) INTO v_count FROM public.written_exams;
 IF v_count <> 0 THEN RAISE EXCEPTION 'Student A must not directly read teacher written-exam definitions.'; END IF;
 SELECT count(*) INTO v_count FROM public.written_exam_attempts;
 IF v_count <> 0 THEN RAISE EXCEPTION 'Student A must use the student RPC contract for attempts.'; END IF;
 SELECT count(*) INTO v_count FROM public.written_exam_answer_keys;
 IF v_count <> 0 THEN RAISE EXCEPTION 'Student A must never read answer keys directly.'; END IF;
END;
$$;
RESET ROLE;

-- Administrator retains global visibility and write access.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
SELECT set_config('request.jwt.claim.role','authenticated',false);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000001","email":"ainapercky@gmail.com","role":"authenticated"}',false);
DO $$
DECLARE v_count integer;
BEGIN
 IF NOT public.written_exam_is_teacher() THEN
  RAISE EXCEPTION 'Administrator must retain the historical written-exam RPC permission.';
 END IF;
 SELECT count(*) INTO v_count FROM public.written_exams;
 IF v_count <> 3 THEN RAISE EXCEPTION 'Administrator should see all three written exams; saw %',v_count; END IF;
 SELECT count(*) INTO v_count FROM public.written_exam_attempts;
 IF v_count <> 4 THEN RAISE EXCEPTION 'Administrator should see all four attempts; saw %',v_count; END IF;
END;
$$;
SELECT public.admin_set_teacher_class_assignment('00000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000001',false);
RESET ROLE;

-- Revocation immediately removes teacher read access and preserves every attempt.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
SELECT set_config('request.jwt.claim.role','authenticated',false);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000002","email":"teacher-a@example.test","role":"authenticated"}',false);
DO $$
DECLARE v_count integer;
BEGIN
 IF private.can_manage_written_exam('30000000-0000-0000-0000-000000000001') THEN
  RAISE EXCEPTION 'Revoked teacher must lose written exam access.';
 END IF;
 SELECT count(*) INTO v_count FROM public.written_exams;
 IF v_count <> 0 THEN RAISE EXCEPTION 'Revoked teacher should see no written exams; saw %',v_count; END IF;
END;
$$;
RESET ROLE;

DO $$
DECLARE v_count integer;
BEGIN
 SELECT count(*) INTO v_count FROM public.written_exam_attempts;
 IF v_count <> 4 THEN RAISE EXCEPTION 'Revocation must preserve all four attempts; saw %',v_count; END IF;
 SELECT count(*) INTO v_count FROM public.written_exam_section_results;
 IF v_count <> 4 THEN RAISE EXCEPTION 'Revocation must preserve all section results; saw %',v_count; END IF;
 SELECT count(*) INTO v_count FROM public.written_exam_integrity_events;
 IF v_count <> 4 THEN RAISE EXCEPTION 'Revocation must preserve all integrity events; saw %',v_count; END IF;
END;
$$;
