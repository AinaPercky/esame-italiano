-- P0-08C.5.3.1 lesson authorization regression tests.

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
SELECT set_config('request.jwt.claim.role','authenticated',false);
SELECT set_config('request.jwt.claims',
 '{"sub":"00000000-0000-0000-0000-000000000001","email":"ainapercky@gmail.com","role":"authenticated"}',false);
SELECT public.admin_set_staff_role('00000000-0000-0000-0000-000000000002','teacher');
SELECT public.admin_set_staff_role('00000000-0000-0000-0000-000000000003','teacher');
SELECT public.admin_set_teacher_class_assignment(
 '00000000-0000-0000-0000-000000000002',
 '10000000-0000-0000-0000-000000000001',true
);
SELECT public.admin_set_teacher_class_assignment(
 '00000000-0000-0000-0000-000000000003',
 '10000000-0000-0000-0000-000000000002',true
);
RESET ROLE;

-- Fixtures are inserted by the disposable database owner before access checks.
INSERT INTO public.lessons(
 id,slug,type,level,duration_min,title_it,title_fr,objective,status,method,created_by
) VALUES
 ('30000000-0000-0000-0000-000000000001','lesson-a','grammar','A1',10,'Lezione A','Leçon A','Objectif A','published','inductive','00000000-0000-0000-0000-000000000002'),
 ('30000000-0000-0000-0000-000000000002','lesson-ab','grammar','A1',10,'Lezione A+B','Leçon A+B','Objectif AB','published','inductive','00000000-0000-0000-0000-000000000002'),
 ('30000000-0000-0000-0000-000000000003','lesson-b','grammar','A1',10,'Lezione B','Leçon B','Objectif B','published','inductive','00000000-0000-0000-0000-000000000003'),
 ('30000000-0000-0000-0000-000000000004','lesson-global','grammar','A1',10,'Lezione globale','Leçon globale','Objectif global','published','inductive','00000000-0000-0000-0000-000000000002'),
 ('30000000-0000-0000-0000-000000000005','lesson-draft-b','grammar','A1',10,'Lezione draft B','Brouillon B','Objectif draft','draft','inductive','00000000-0000-0000-0000-000000000003'),
 ('30000000-0000-0000-0000-000000000008','lesson-global-draft','grammar','A1',10,'Lezione draft globale','Brouillon global','Objectif draft global','draft','inductive','00000000-0000-0000-0000-000000000002');

INSERT INTO public.lesson_class_assignments(lesson_id,class_id,assigned_by) VALUES
 ('30000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001'),
 ('30000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001'),
 ('30000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000001'),
 ('30000000-0000-0000-0000-000000000003','10000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000001'),
 ('30000000-0000-0000-0000-000000000005','10000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000001');

INSERT INTO public.lesson_blocks(id,lesson_id,position,type,content) VALUES
 ('40000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001',1,'text','{"text":"A"}'),
 ('40000000-0000-0000-0000-000000000002','30000000-0000-0000-0000-000000000002',1,'text','{"text":"AB"}'),
 ('40000000-0000-0000-0000-000000000003','30000000-0000-0000-0000-000000000003',1,'text','{"text":"B"}'),
 ('40000000-0000-0000-0000-000000000004','30000000-0000-0000-0000-000000000004',1,'text','{"text":"Global"}'),
 ('40000000-0000-0000-0000-000000000005','30000000-0000-0000-0000-000000000005',1,'text','{"text":"Draft"}');

INSERT INTO public.lesson_progress(user_id,lesson_id,status,discovery_state) VALUES
 ('00000000-0000-0000-0000-000000000004','30000000-0000-0000-0000-000000000001','completed','{"done":true}'),
 ('00000000-0000-0000-0000-000000000005','30000000-0000-0000-0000-000000000003','completed','{"done":true}');

-- Teacher A manages A-only lessons, not A+B, B-only, global unassigned lessons,
-- or lessons authored by them but not assigned to their classes.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
SELECT set_config('request.jwt.claim.role','authenticated',false);
SELECT set_config('request.jwt.claims',
 '{"sub":"00000000-0000-0000-0000-000000000002","email":"teacher-a@example.test","role":"authenticated"}',false);
DO $$
DECLARE v_count integer;
BEGIN
 IF NOT private.can_manage_lesson('30000000-0000-0000-0000-000000000001') THEN
   RAISE EXCEPTION 'Teacher A should manage lesson A.';
 END IF;
 IF private.can_manage_lesson('30000000-0000-0000-0000-000000000002')
    OR private.can_manage_lesson('30000000-0000-0000-0000-000000000003')
    OR private.can_manage_lesson('30000000-0000-0000-0000-000000000004') THEN
   RAISE EXCEPTION 'Teacher A must not manage lessons outside their full class scope.';
 END IF;
 SELECT count(*) INTO v_count FROM public.lessons;
 IF v_count <> 1 THEN
   RAISE EXCEPTION 'Teacher A should see only lesson A; saw %',v_count;
 END IF;
 SELECT count(*) INTO v_count FROM public.lesson_blocks;
 IF v_count <> 1 THEN
   RAISE EXCEPTION 'Teacher A should see only lesson A blocks; saw %',v_count;
 END IF;
 SELECT count(*) INTO v_count FROM public.lesson_class_assignments;
 IF v_count <> 1 THEN
   RAISE EXCEPTION 'Teacher A should see only their lesson assignment; saw %',v_count;
 END IF;
 SELECT count(*) INTO v_count FROM public.lesson_progress;
 IF v_count <> 1 THEN
   RAISE EXCEPTION 'Teacher A should read progress only for lesson A; saw %',v_count;
 END IF;
 UPDATE public.lessons SET title_fr='A modifiée' WHERE id='30000000-0000-0000-0000-000000000002';
 GET DIAGNOSTICS v_count = ROW_COUNT;
 IF v_count <> 0 THEN
   RAISE EXCEPTION 'Teacher A unexpectedly modified lesson A+B.';
 END IF;
END;
$$;

-- An author cannot claim an unassigned lesson. A teacher can create a new
-- lesson only with a complete, authorized initial class assignment.
DO $$
BEGIN
 BEGIN
   PERFORM public.set_lesson_class_assignments(
     '30000000-0000-0000-0000-000000000004',
     ARRAY['10000000-0000-0000-0000-000000000001'::uuid]
   );
   RAISE EXCEPTION 'Teacher A unexpectedly assigned an unassigned lesson they authored.';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
 BEGIN
   PERFORM public.set_lesson_class_assignments(
     '30000000-0000-0000-0000-000000000002',
     ARRAY['10000000-0000-0000-0000-000000000001'::uuid,'10000000-0000-0000-0000-000000000002'::uuid]
   );
   RAISE EXCEPTION 'Teacher A unexpectedly replaced assignments on a multi-class lesson.';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
 BEGIN
   PERFORM public.set_lesson_class_assignments(
     '30000000-0000-0000-0000-000000000001',
     ARRAY['10000000-0000-0000-0000-000000000002'::uuid]
   );
   RAISE EXCEPTION 'Teacher A unexpectedly moved lesson A to class B.';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
END;
$$;

SELECT public.save_lesson_with_class_assignments(
 '30000000-0000-0000-0000-000000000006',
 '{"slug":"lesson-a-created","type":"grammar","level":"A1","duration_min":10,"title_it":"Nuova lezione","title_fr":"Nouvelle leçon","objective":"Objectif","status":"draft","method":"inductive","sort_order":0,"access":"free"}'::jsonb,
 '[{"id":"50000000-0000-0000-0000-000000000001","position":1,"type":"text","content":{"text":"Bloc"}}]'::jsonb,
 ARRAY['10000000-0000-0000-0000-000000000001'::uuid]
);

DO $$
BEGIN
 BEGIN
   PERFORM public.save_lesson_with_class_assignments(
     '30000000-0000-0000-0000-000000000007',
     '{"slug":"lesson-ab-denied","type":"grammar","level":"A1","duration_min":10,"title_it":"Denied","title_fr":"Refusée","objective":"Objectif","status":"draft"}'::jsonb,
     '[]'::jsonb,
     ARRAY['10000000-0000-0000-0000-000000000001'::uuid,'10000000-0000-0000-0000-000000000002'::uuid]
   );
   RAISE EXCEPTION 'Teacher A unexpectedly created a lesson for A+B.';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
END;
$$;

-- Mind-map storage writes are scoped to the same lesson assignment.
INSERT INTO storage.objects(bucket_id,name)
VALUES ('lesson-mindmaps','30000000-0000-0000-0000-000000000001/mind-map.svg');
DO $$
BEGIN
 BEGIN
   INSERT INTO storage.objects(bucket_id,name)
   VALUES ('lesson-mindmaps','30000000-0000-0000-0000-000000000003/mind-map.svg');
   RAISE EXCEPTION 'Teacher A unexpectedly uploaded a mind map for lesson B.';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
END;
$$;
RESET ROLE;

-- Students can access published lessons only through an active class enrollment
-- matching at least one explicit lesson_class_assignments row.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000004',false);
SELECT set_config('request.jwt.claim.role','authenticated',false);
SELECT set_config('request.jwt.claims',
 '{"sub":"00000000-0000-0000-0000-000000000004","email":"student-a@example.test","role":"authenticated"}',false);
DO $$
DECLARE v_count integer;
BEGIN
 SELECT count(*) INTO v_count FROM public.lessons;
 IF v_count <> 2 THEN
   RAISE EXCEPTION 'Student A should see only lessons A and A+B; saw %',v_count;
 END IF;
 SELECT count(*) INTO v_count FROM public.lesson_blocks;
 IF v_count <> 2 THEN
   RAISE EXCEPTION 'Student A should see blocks only for lessons A and A+B; saw %',v_count;
 END IF;
 SELECT count(*) INTO v_count FROM public.lesson_class_assignments;
 IF v_count <> 3 THEN
   RAISE EXCEPTION 'Student A should see only assignments for class A; saw %',v_count;
 END IF;
 SELECT count(*) INTO v_count FROM public.lesson_progress;
 IF v_count <> 1 THEN
   RAISE EXCEPTION 'Student A should read only their own progress; saw %',v_count;
 END IF;
 IF private.lesson_is_available_to_current_user('30000000-0000-0000-0000-000000000004') THEN
   RAISE EXCEPTION 'Published lesson without a class assignment must not be available to students.';
 END IF;
 IF private.lesson_is_available_to_current_user('30000000-0000-0000-0000-000000000008') THEN
   RAISE EXCEPTION 'Unassigned draft lesson must not be available to students.';
 END IF;
 BEGIN
   INSERT INTO public.lesson_progress(user_id,lesson_id,status)
   VALUES (auth.uid(),'30000000-0000-0000-0000-000000000004','started');
   RAISE EXCEPTION 'Student unexpectedly wrote progress for a published lesson without a class assignment.';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
 BEGIN
   INSERT INTO public.lesson_progress(user_id,lesson_id,status)
   VALUES (auth.uid(),'30000000-0000-0000-0000-000000000008','started');
   RAISE EXCEPTION 'Student unexpectedly wrote progress for an unassigned draft lesson.';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
 IF private.lesson_is_available_to_current_user('30000000-0000-0000-0000-000000000003') THEN
   RAISE EXCEPTION 'Student A must not access B-only lesson.';
 END IF;
 INSERT INTO public.lesson_progress(user_id,lesson_id,status)
 VALUES (auth.uid(),'30000000-0000-0000-0000-000000000002','started');
 BEGIN
   INSERT INTO public.lesson_progress(user_id,lesson_id,status)
   VALUES (auth.uid(),'30000000-0000-0000-0000-000000000003','started');
   RAISE EXCEPTION 'Student A unexpectedly wrote progress for lesson B.';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
END;
$$;
RESET ROLE;

-- Anonymous users cannot access lessons: publication alone is not sufficient.
SET ROLE anon;
SELECT set_config('request.jwt.claim.sub','',false);
SELECT set_config('request.jwt.claim.role','anon',false);
SELECT set_config('request.jwt.claims','{"role":"anon"}',false);
DO $$
DECLARE v_count integer;
BEGIN
 SELECT count(*) INTO v_count FROM public.lessons;
 IF v_count <> 0 THEN
   RAISE EXCEPTION 'Anonymous users must not see class-scoped lessons; saw %',v_count;
 END IF;
END;
$$;
RESET ROLE;

-- Administrator retains global access and can assign a previously global lesson.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
SELECT set_config('request.jwt.claim.role','authenticated',false);
SELECT set_config('request.jwt.claims',
 '{"sub":"00000000-0000-0000-0000-000000000001","email":"ainapercky@gmail.com","role":"authenticated"}',false);
DO $$
DECLARE v_count integer;
BEGIN
 IF NOT private.can_manage_lesson('30000000-0000-0000-0000-000000000004')
    OR NOT private.can_manage_lesson('30000000-0000-0000-0000-000000000003') THEN
   RAISE EXCEPTION 'Administrator must retain global lesson access.';
 END IF;
 SELECT count(*) INTO v_count FROM public.lessons;
 IF v_count <> 7 THEN
   RAISE EXCEPTION 'Administrator should see all lessons; saw %',v_count;
 END IF;
 PERFORM public.set_lesson_class_assignments(
   '30000000-0000-0000-0000-000000000004',
   ARRAY['10000000-0000-0000-0000-000000000002'::uuid]
 );
END;
$$;
RESET ROLE;

-- Revocation immediately removes teacher access without deleting student progress.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
SELECT set_config('request.jwt.claim.role','authenticated',false);
SELECT set_config('request.jwt.claims',
 '{"sub":"00000000-0000-0000-0000-000000000001","email":"ainapercky@gmail.com","role":"authenticated"}',false);
SELECT public.admin_set_teacher_class_assignment(
 '00000000-0000-0000-0000-000000000002',
 '10000000-0000-0000-0000-000000000001',false
);
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
SELECT set_config('request.jwt.claim.role','authenticated',false);
SELECT set_config('request.jwt.claims',
 '{"sub":"00000000-0000-0000-0000-000000000002","email":"teacher-a@example.test","role":"authenticated"}',false);
DO $$
DECLARE v_count integer;
BEGIN
 IF private.can_manage_lesson('30000000-0000-0000-0000-000000000001') THEN
   RAISE EXCEPTION 'Revoked teacher must lose lesson management immediately.';
 END IF;
 SELECT count(*) INTO v_count FROM public.lessons;
 IF v_count <> 0 THEN
   RAISE EXCEPTION 'Revoked teacher must not read assigned lessons; saw %',v_count;
 END IF;
END;
$$;
RESET ROLE;

-- Confirm student progress and lesson rows were not removed by any access change.
DO $$
DECLARE v_count integer;
BEGIN
 SELECT count(*) INTO v_count FROM public.lesson_progress;
 IF v_count <> 3 THEN
   RAISE EXCEPTION 'Student progress history must remain intact; saw % rows',v_count;
 END IF;
END;
$$;
