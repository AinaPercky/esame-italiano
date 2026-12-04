-- P0-08C.5.3.2B2: scoped written-exam definition and publication RPC tests.
BEGIN;

DO $written$
DECLARE
  v_admin uuid;
  v_teacher_a uuid := gen_random_uuid();
  v_teacher_b uuid := gen_random_uuid();
  v_class_a uuid := gen_random_uuid();
  v_class_b uuid := gen_random_uuid();
  v_student_a uuid := gen_random_uuid();
  v_student_b uuid := gen_random_uuid();
  v_saved_a jsonb;
  v_saved_b jsonb;
  v_exam_a uuid;
  v_exam_b uuid;
  v_version_a uuid;
  v_version_b uuid;
  v_definition_a jsonb;
  v_definition_b jsonb;
  v_count integer;
BEGIN
  SELECT id INTO v_admin FROM auth.users WHERE email='ainapercky@gmail.com' LIMIT 1;
  IF v_admin IS NULL THEN
    v_admin := gen_random_uuid();
    INSERT INTO auth.users(id,email) VALUES (v_admin,'ainapercky@gmail.com');
  END IF;
  INSERT INTO auth.users(id,email) VALUES
    (v_teacher_a,'written-teacher-a@example.test'),
    (v_teacher_b,'written-teacher-b@example.test');

  INSERT INTO public.classes(id,name) VALUES
    (v_class_a,'Written class A'),
    (v_class_b,'Written class B');
  INSERT INTO public.students(id,class_id,first_name,last_name,email,student_number)
  VALUES
    (v_student_a,v_class_a,'Written','A','written-student-a@example.test','WA-001'),
    (v_student_b,v_class_b,'Written','B','written-student-b@example.test','WB-001');
  INSERT INTO public.class_enrollments(student_id,class_id,status) VALUES
    (v_student_a,v_class_a,'active'),
    (v_student_b,v_class_b,'active');

  PERFORM set_config('request.jwt.claims',jsonb_build_object('email','ainapercky@gmail.com','sub',v_admin::text)::text,true);
  PERFORM set_config('request.jwt.claim.sub',v_admin::text,true);
  PERFORM public.admin_set_staff_role(v_teacher_a,'teacher');
  PERFORM public.admin_set_staff_role(v_teacher_b,'teacher');
  PERFORM public.admin_set_teacher_class_assignment(v_teacher_a,v_class_a,true);
  PERFORM public.admin_set_teacher_class_assignment(v_teacher_b,v_class_b,true);

  v_definition_a := jsonb_build_object(
    'title','Written exam class A',
    'description','Scope test A',
    'level','A1',
    'target_language','it',
    'instruction_language','fr',
    'duration_minutes',30,
    'class_ids',jsonb_build_array(v_class_a::text),
    'display_scale',100,
    'max_attempts',1,
    'shuffle_sections',false,
    'shuffle_questions',false,
    'shuffle_options',false,
    'navigation_mode','sequential',
    'show_score_after_publish',true,
    'show_corrections_after_publish',true,
    'integrity_settings',jsonb_build_object('fullscreen',false),
    'sections',jsonb_build_array(jsonb_build_object(
      'id','section-a',
      'title','Section A',
      'instructions','',
      'points',90,
      'shuffle',false,
      'fixed_position',false,
      'questions',jsonb_build_array(jsonb_build_object(
        'id','qcm-a',
        'type','qcm',
        'prompt','Question A',
        'points',90,
        'shuffle_options',false,
        'options',jsonb_build_array(
          jsonb_build_object('id','correct','label','Correct answer'),
          jsonb_build_object('id','wrong','label','Wrong answer')
        ),
        'answer_key',jsonb_build_object('correctOptionId','correct')
      ))
    ))
  );

  v_definition_b := jsonb_build_object(
    'title','Written exam class B',
    'description','Scope test B',
    'level','A1',
    'target_language','it',
    'instruction_language','fr',
    'duration_minutes',30,
    'class_ids',jsonb_build_array(v_class_b::text),
    'display_scale',100,
    'max_attempts',1,
    'shuffle_sections',false,
    'shuffle_questions',false,
    'shuffle_options',false,
    'navigation_mode','sequential',
    'show_score_after_publish',true,
    'show_corrections_after_publish',true,
    'integrity_settings',jsonb_build_object('fullscreen',false),
    'sections',jsonb_build_array(jsonb_build_object(
      'id','section-b',
      'title','Section B',
      'instructions','',
      'points',90,
      'shuffle',false,
      'fixed_position',false,
      'questions',jsonb_build_array(jsonb_build_object(
        'id','qcm-b',
        'type','qcm',
        'prompt','Question B',
        'points',90,
        'shuffle_options',false,
        'options',jsonb_build_array(
          jsonb_build_object('id','correct','label','Correct answer'),
          jsonb_build_object('id','wrong','label','Wrong answer')
        ),
        'answer_key',jsonb_build_object('correctOptionId','correct')
      ))
    ))
  );

  -- Admin creates B's draft. The teacher cannot access it afterwards.
  v_saved_b := public.save_written_exam_definition(NULL,v_definition_b);
  v_exam_b := (v_saved_b->>'exam_id')::uuid;
  v_version_b := (v_saved_b->>'version_id')::uuid;

  -- Teacher A can create, configure and publish an exam for class A.
  PERFORM set_config('request.jwt.claims',jsonb_build_object('email','written-teacher-a@example.test','sub',v_teacher_a::text)::text,true);
  PERFORM set_config('request.jwt.claim.sub',v_teacher_a::text,true);
  IF public.written_exam_is_teacher() THEN
    RAISE EXCEPTION 'Teacher A must not inherit the administrator-only legacy helper.';
  END IF;

  v_saved_a := public.save_written_exam_definition(NULL,v_definition_a);
  v_exam_a := (v_saved_a->>'exam_id')::uuid;
  v_version_a := (v_saved_a->>'version_id')::uuid;
  IF v_exam_a IS NULL OR v_version_a IS NULL THEN
    RAISE EXCEPTION 'Teacher A could not create a written exam in class A.';
  END IF;

  IF public.get_written_exam_definition(v_exam_a) IS NULL THEN
    RAISE EXCEPTION 'Teacher A could not read their own written exam definition.';
  END IF;
  PERFORM public.save_written_exam_question_time_limits(v_version_a,'{"qcm-a":60}'::jsonb);
  PERFORM public.set_written_exam_expression_writing_max_points(v_version_a,10);
  PERFORM public.publish_written_exam(v_exam_a,v_version_a);

  IF NOT private.can_manage_written_exam(v_exam_a)
     OR NOT private.can_manage_written_version(v_version_a) THEN
    RAISE EXCEPTION 'Teacher A should retain scope on the A exam and version.';
  END IF;
  IF private.can_manage_written_exam(v_exam_b)
     OR private.can_manage_written_version(v_version_b) THEN
    RAISE EXCEPTION 'Teacher A must not manage class B exam or version.';
  END IF;

  -- Every class-targeted RPC must reject B and A+B for teacher A.
  BEGIN
    PERFORM public.get_written_exam_definition(v_exam_b);
    RAISE EXCEPTION 'Teacher A unexpectedly read class B definition.';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  BEGIN
    PERFORM public.save_written_exam_definition(v_exam_b,v_definition_b);
    RAISE EXCEPTION 'Teacher A unexpectedly edited class B definition.';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  BEGIN
    PERFORM public.publish_written_exam(v_exam_b,v_version_b);
    RAISE EXCEPTION 'Teacher A unexpectedly published class B version.';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  BEGIN
    PERFORM public.save_written_exam_question_time_limits(v_version_b,'{"qcm-b":60}'::jsonb);
    RAISE EXCEPTION 'Teacher A unexpectedly changed class B question timers.';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  BEGIN
    PERFORM public.set_written_exam_expression_writing_max_points(v_version_b,10);
    RAISE EXCEPTION 'Teacher A unexpectedly changed class B expression-writing points.';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  BEGIN
    PERFORM public.save_written_exam_definition(NULL,
      jsonb_set(v_definition_a,'{class_ids}',jsonb_build_array(v_class_a::text,v_class_b::text))
    );
    RAISE EXCEPTION 'Teacher A unexpectedly created an A+B exam.';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  -- Revocation removes access immediately, without deleting the published exam.
  PERFORM set_config('request.jwt.claims',jsonb_build_object('email','ainapercky@gmail.com','sub',v_admin::text)::text,true);
  PERFORM set_config('request.jwt.claim.sub',v_admin::text,true);
  PERFORM public.admin_set_teacher_class_assignment(v_teacher_a,v_class_a,false);

  PERFORM set_config('request.jwt.claims',jsonb_build_object('email','written-teacher-a@example.test','sub',v_teacher_a::text)::text,true);
  PERFORM set_config('request.jwt.claim.sub',v_teacher_a::text,true);
  IF private.can_manage_written_exam(v_exam_a) THEN
    RAISE EXCEPTION 'Revoked teacher must immediately lose access to class A exam.';
  END IF;
  BEGIN
    PERFORM public.get_written_exam_definition(v_exam_a);
    RAISE EXCEPTION 'Revoked teacher unexpectedly read the A exam.';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  PERFORM set_config('request.jwt.claims',jsonb_build_object('email','ainapercky@gmail.com','sub',v_admin::text)::text,true);
  PERFORM set_config('request.jwt.claim.sub',v_admin::text,true);
  SELECT count(*) INTO v_count FROM public.written_exams WHERE id IN (v_exam_a,v_exam_b);
  IF v_count <> 2 THEN RAISE EXCEPTION 'Exam definitions must survive teacher revocation.'; END IF;
  SELECT count(*) INTO v_count FROM public.written_exam_versions WHERE id IN (v_version_a,v_version_b);
  IF v_count <> 2 THEN RAISE EXCEPTION 'Exam versions must survive teacher revocation.'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.written_exam_versions
    WHERE id=v_version_a AND status='published' AND expression_writing_max_points=10
  ) THEN
    RAISE EXCEPTION 'Published version and its expression-writing setting must remain intact.';
  END IF;
END;
$written$;

ROLLBACK;
