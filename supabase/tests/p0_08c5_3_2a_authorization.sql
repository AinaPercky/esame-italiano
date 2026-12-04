-- P0-08C.5.3.2A oral-exam authorization regression tests.

INSERT INTO public.classes(id,name) VALUES
 ('10000000-0000-0000-0000-000000000001','Classe A'),
 ('10000000-0000-0000-0000-000000000002','Classe B');

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
SELECT set_config('request.jwt.claim.role','authenticated',false);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000001","email":"ainapercky@gmail.com","role":"authenticated"}',false);
SELECT public.admin_set_staff_role('00000000-0000-0000-0000-000000000002','teacher');
SELECT public.admin_set_staff_role('00000000-0000-0000-0000-000000000003','teacher');
SELECT public.admin_set_teacher_class_assignment('00000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000001',true);
SELECT public.admin_set_teacher_class_assignment('00000000-0000-0000-0000-000000000003','10000000-0000-0000-0000-000000000002',true);
RESET ROLE;

INSERT INTO public.students(id,class_id,first_name,last_name,email,student_number) VALUES
 ('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','Student','A','student-a@example.test','A-001'),
 ('20000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000002','Student','B','student-b@example.test','B-001');
INSERT INTO public.class_enrollments(student_id,class_id,status) VALUES
 ('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','active'),
 ('20000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000002','active');

INSERT INTO public.exams(id,class_id,is_global,title,description,level,exam_date,duration_seconds,status) VALUES
 ('30000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001',false,'Exam A','A','A1',current_date,180,'completed'),
 ('30000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000002',false,'Exam A+B','AB','A1',current_date,180,'completed'),
 ('30000000-0000-0000-0000-000000000003','10000000-0000-0000-0000-000000000002',false,'Exam B','B','A1',current_date,180,'completed'),
 ('30000000-0000-0000-0000-000000000004','10000000-0000-0000-0000-000000000001',true,'Global exam','Global','A1',current_date,180,'completed');

INSERT INTO public.oral_exam_classes(exam_id,class_id) VALUES
 ('30000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001'),
 ('30000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000001'),
 ('30000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000002'),
 ('30000000-0000-0000-0000-000000000003','10000000-0000-0000-0000-000000000002');

INSERT INTO public.exam_rubrics(id,exam_id,title,question,example_sentence,points,position) VALUES
 ('40000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001','Prononciation','Prononciation','Esempio',1,1),
 ('40000000-0000-0000-0000-000000000002','30000000-0000-0000-0000-000000000002','Vocabulaire','Vocabulaire','Esempio',1,1),
 ('40000000-0000-0000-0000-000000000003','30000000-0000-0000-0000-000000000003','Grammaire','Grammaire','Esempio',1,1),
 ('40000000-0000-0000-0000-000000000004','30000000-0000-0000-0000-000000000004','Global','Global','Esempio',1,1);

INSERT INTO public.evaluations(id,exam_id,student_id,total_score,status) VALUES
 ('50000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001',1,'completed'),
 ('50000000-0000-0000-0000-000000000002','30000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000001',1,'completed'),
 ('50000000-0000-0000-0000-000000000003','30000000-0000-0000-0000-000000000003','20000000-0000-0000-0000-000000000002',1,'completed'),
 ('50000000-0000-0000-0000-000000000004','30000000-0000-0000-0000-000000000004','20000000-0000-0000-0000-000000000001',1,'completed');

INSERT INTO public.evaluation_details(evaluation_id,rubric_id,is_validated,awarded_points) VALUES
 ('50000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000001',true,1),
 ('50000000-0000-0000-0000-000000000002','40000000-0000-0000-0000-000000000002',true,1),
 ('50000000-0000-0000-0000-000000000003','40000000-0000-0000-0000-000000000003',true,1),
 ('50000000-0000-0000-0000-000000000004','40000000-0000-0000-0000-000000000004',true,1);

INSERT INTO public.exam_pass_order(exam_id,student_id,position,status) VALUES
 ('30000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001',1,'completed'),
 ('30000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000001',1,'completed'),
 ('30000000-0000-0000-0000-000000000003','20000000-0000-0000-0000-000000000002',1,'completed');

-- Teacher A manages only exam A, not the multi-class exam A+B, B or global exam.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
SELECT set_config('request.jwt.claim.role','authenticated',false);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000002","email":"teacher-a@example.test","role":"authenticated"}',false);
DO $$
DECLARE v_count integer;
BEGIN
 IF NOT private.can_manage_oral_exam('30000000-0000-0000-0000-000000000001') THEN
   RAISE EXCEPTION 'Teacher A should manage exam A.';
 END IF;
 IF private.can_manage_oral_exam('30000000-0000-0000-0000-000000000002')
    OR private.can_manage_oral_exam('30000000-0000-0000-0000-000000000003')
    OR private.can_manage_oral_exam('30000000-0000-0000-0000-000000000004') THEN
   RAISE EXCEPTION 'Teacher A must not manage A+B, B or global exams.';
 END IF;
 SELECT count(*) INTO v_count FROM public.exams;
 IF v_count <> 1 THEN RAISE EXCEPTION 'Teacher A should see one exam; saw %',v_count; END IF;
 SELECT count(*) INTO v_count FROM public.oral_exam_classes;
 IF v_count <> 1 THEN RAISE EXCEPTION 'Teacher A should see one class assignment; saw %',v_count; END IF;
 SELECT count(*) INTO v_count FROM public.exam_rubrics;
 IF v_count <> 1 THEN RAISE EXCEPTION 'Teacher A should see one rubric; saw %',v_count; END IF;
 SELECT count(*) INTO v_count FROM public.evaluations;
 IF v_count <> 1 THEN RAISE EXCEPTION 'Teacher A should see one evaluation; saw %',v_count; END IF;
 SELECT count(*) INTO v_count FROM public.evaluation_details;
 IF v_count <> 1 THEN RAISE EXCEPTION 'Teacher A should see one evaluation detail; saw %',v_count; END IF;
 SELECT count(*) INTO v_count FROM public.exam_pass_order;
 IF v_count <> 1 THEN RAISE EXCEPTION 'Teacher A should see one pass-order row; saw %',v_count; END IF;
 SELECT count(*) INTO v_count FROM public.students;
 IF v_count <> 1 THEN RAISE EXCEPTION 'Teacher A should manage one student; saw %',v_count; END IF;
END;
$$;

-- Atomic creation works for assigned classes; multi-class and global creation do not.
SELECT public.save_oral_exam_with_classes(
 '{"id":"30000000-0000-0000-0000-000000000005","class_id":"10000000-0000-0000-0000-000000000001","is_global":false,"title":"New A exam","description":"New","level":"A1","exam_date":"2026-12-04","duration_seconds":180,"status":"draft"}'::jsonb,
 ARRAY['10000000-0000-0000-0000-000000000001'::uuid],
 '[{"id":"40000000-0000-0000-0000-000000000005","title":"New rubric","question":"Question","example_sentence":"Example","points":1,"position":1}]'::jsonb
);
DO $$
BEGIN
 BEGIN
  PERFORM public.save_oral_exam_with_classes(
   '{"id":"30000000-0000-0000-0000-000000000006","class_id":"10000000-0000-0000-0000-000000000001","is_global":false,"title":"Denied AB","duration_seconds":180,"status":"draft"}'::jsonb,
   ARRAY['10000000-0000-0000-0000-000000000001'::uuid,'10000000-0000-0000-0000-000000000002'::uuid],
   '[]'::jsonb
  );
  RAISE EXCEPTION 'Teacher A unexpectedly created an A+B exam.';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
 BEGIN
  PERFORM public.save_oral_exam_with_classes(
   '{"id":"30000000-0000-0000-0000-000000000007","class_id":"10000000-0000-0000-0000-000000000001","is_global":true,"title":"Denied global","duration_seconds":180,"status":"draft"}'::jsonb,
   ARRAY[]::uuid[],
   '[]'::jsonb
  );
  RAISE EXCEPTION 'Teacher A unexpectedly created a global exam.';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
END;
$$;

-- Direct class assignment and student/evaluation management cannot cross scope.
DO $$
BEGIN
 BEGIN
  INSERT INTO public.oral_exam_classes(exam_id,class_id)
  VALUES ('30000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000002');
  RAISE EXCEPTION 'Teacher A unexpectedly assigned class B to exam A.';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
 BEGIN
  INSERT INTO public.evaluations(id,exam_id,student_id,total_score,status)
  VALUES ('50000000-0000-0000-0000-000000000005','30000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000002',1,'completed');
  RAISE EXCEPTION 'Teacher A unexpectedly evaluated a student outside class A.';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
 BEGIN
  INSERT INTO public.exam_pass_order(exam_id,student_id,position)
  VALUES ('30000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000002',2);
  RAISE EXCEPTION 'Teacher A unexpectedly changed pass order for a student outside class A.';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
 BEGIN
  INSERT INTO public.evaluation_details(evaluation_id,rubric_id,is_validated,awarded_points)
  VALUES ('50000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000003',true,1);
  RAISE EXCEPTION 'Teacher A unexpectedly linked a rubric from another exam.';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
END;
$$;

-- A rubric set cannot be changed after scores exist; exact re-save remains valid.
SELECT public.save_oral_exam_rubrics(
 '30000000-0000-0000-0000-000000000001',
 '[{"id":"40000000-0000-0000-0000-000000000001","title":"Prononciation","question":"Prononciation","example_sentence":"Esempio","points":1,"position":1}]'::jsonb
);
DO $$
BEGIN
 BEGIN
  PERFORM public.save_oral_exam_rubrics(
   '30000000-0000-0000-0000-000000000001',
   '[{"id":"40000000-0000-0000-0000-000000000001","title":"Changed","question":"Changed","example_sentence":"Changed","points":2,"position":1}]'::jsonb
  );
  RAISE EXCEPTION 'Rubric change unexpectedly modified historical evaluation meaning.';
 EXCEPTION WHEN raise_exception THEN
  IF SQLERRM = 'Rubric change unexpectedly modified historical evaluation meaning.' THEN RAISE; END IF;
 END;
END;
$$;
RESET ROLE;

-- Teacher B manages only class B and cannot manage the multi-class A+B exam.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
SELECT set_config('request.jwt.claim.role','authenticated',false);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000003","email":"teacher-b@example.test","role":"authenticated"}',false);
DO $$
DECLARE v_count integer;
BEGIN
 IF private.can_manage_oral_exam('30000000-0000-0000-0000-000000000003') IS NOT TRUE
    OR private.can_manage_oral_exam('30000000-0000-0000-0000-000000000002') THEN
  RAISE EXCEPTION 'Teacher B scope must be limited to class B only.';
 END IF;
 SELECT count(*) INTO v_count FROM public.exams;
 IF v_count <> 1 THEN RAISE EXCEPTION 'Teacher B should see only exam B; saw %',v_count; END IF;
END;
$$;
RESET ROLE;

-- Student A sees exams A, A+B and global, but only their own evaluations.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000004',false);
SELECT set_config('request.jwt.claim.role','authenticated',false);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000004","email":"student-a@example.test","role":"authenticated"}',false);
DO $$
DECLARE v_count integer; v_sessions jsonb;
BEGIN
 SELECT count(*) INTO v_count FROM public.exams;
 IF v_count <> 4 THEN RAISE EXCEPTION 'Student A should see A, A+B, global and the new class A exam; saw %',v_count; END IF;
 SELECT count(*) INTO v_count FROM public.evaluations;
 IF v_count <> 3 THEN RAISE EXCEPTION 'Student A should see only their three evaluations; saw %',v_count; END IF;
 SELECT count(*) INTO v_count FROM public.evaluation_details;
 IF v_count <> 3 THEN RAISE EXCEPTION 'Student A should see only their evaluation details; saw %',v_count; END IF;
 SELECT public.get_student_oral_exam_sessions() INTO v_sessions;
 IF jsonb_array_length(v_sessions) <> 3 THEN
  RAISE EXCEPTION 'Student A oral session history should include all three accessible exams; got %',jsonb_array_length(v_sessions);
 END IF;
 IF NOT EXISTS (
  SELECT 1 FROM jsonb_array_elements(v_sessions) session
  WHERE session->'exam'->>'id'='30000000-0000-0000-0000-000000000002'
    AND session->'class'->>'id'='10000000-0000-0000-0000-000000000001'
 ) THEN
  RAISE EXCEPTION 'Multi-class session history must resolve class A even when exam.class_id is class B.';
 END IF;
END;
$$;
RESET ROLE;

-- Anonymous clients cannot read oral exam tables directly.
SET ROLE anon;
SELECT set_config('request.jwt.claim.sub','',false);
SELECT set_config('request.jwt.claim.role','anon',false);
SELECT set_config('request.jwt.claims','{"role":"anon"}',false);
DO $$
BEGIN
 BEGIN
  PERFORM count(*) FROM public.exams;
  RAISE EXCEPTION 'Anonymous users unexpectedly read exams directly.';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
END;
$$;
RESET ROLE;

-- Administrator retains global access.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
SELECT set_config('request.jwt.claim.role','authenticated',false);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000001","email":"ainapercky@gmail.com","role":"authenticated"}',false);
DO $$
DECLARE v_count integer;
BEGIN
 SELECT count(*) INTO v_count FROM public.exams;
 IF v_count <> 5 THEN RAISE EXCEPTION 'Administrator should see all five exams; saw %',v_count; END IF;
END;
$$;
SELECT public.admin_set_teacher_class_assignment('00000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000001',false);
RESET ROLE;

-- Revocation immediately removes teacher access without deleting oral records.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
SELECT set_config('request.jwt.claim.role','authenticated',false);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000002","email":"teacher-a@example.test","role":"authenticated"}',false);
DO $$
DECLARE v_count integer;
BEGIN
 IF private.can_manage_oral_exam('30000000-0000-0000-0000-000000000001') THEN
  RAISE EXCEPTION 'Revoked teacher must lose oral exam access.';
 END IF;
 SELECT count(*) INTO v_count FROM public.exams;
 IF v_count <> 0 THEN RAISE EXCEPTION 'Revoked teacher should see no exams; saw %',v_count; END IF;
END;
$$;
RESET ROLE;

DO $$
DECLARE v_count integer;
BEGIN
 SELECT count(*) INTO v_count FROM public.evaluations;
 IF v_count <> 4 THEN RAISE EXCEPTION 'All four historical evaluations must remain; saw %',v_count; END IF;
 SELECT count(*) INTO v_count FROM public.evaluation_details;
 IF v_count <> 4 THEN RAISE EXCEPTION 'All four historical evaluation details must remain; saw %',v_count; END IF;
END;
$$;
