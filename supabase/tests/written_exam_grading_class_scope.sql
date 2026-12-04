-- P0-08C.5.3.2B3: class-scoped written-exam grading and attempt administration.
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
  v_saved jsonb;
  v_definition jsonb;
  v_exam_a uuid;
  v_exam_b uuid;
  v_exam_ab uuid;
  v_version_a uuid;
  v_version_b uuid;
  v_version_ab uuid;
  v_attempt_a uuid;
  v_attempt_a2 uuid;
  v_attempt_b uuid;
  v_attempt_ab_a uuid;
  v_attempt_ab_b uuid;
  v_question_a uuid;
  v_question_a2 uuid;
  v_question_b uuid;
  v_question_ab uuid;
  v_started jsonb;
  v_answers jsonb;
  v_result jsonb;
  v_count integer;
  v_raw numeric;
  v_expression numeric;
  v_saved_answers jsonb;
BEGIN
  SELECT id INTO v_admin FROM auth.users WHERE email='ainapercky@gmail.com' LIMIT 1;
  IF v_admin IS NULL THEN
    v_admin := gen_random_uuid();
    INSERT INTO auth.users(id,email) VALUES(v_admin,'ainapercky@gmail.com');
  END IF;
  INSERT INTO auth.users(id,email) VALUES
    (v_teacher_a,'grading-teacher-a@example.test'),
    (v_teacher_b,'grading-teacher-b@example.test');

  INSERT INTO public.classes(id,name) VALUES
    (v_class_a,'Grading class A'),
    (v_class_b,'Grading class B');
  INSERT INTO public.students(id,class_id,first_name,last_name,email,student_number,validation_status) VALUES
    (v_student_a,v_class_a,'Grading','A','grading-student-a@example.test','GA-001','approved'),
    (v_student_b,v_class_b,'Grading','B','grading-student-b@example.test','GB-001','approved');
  INSERT INTO public.class_enrollments(student_id,class_id,status) VALUES
    (v_student_a,v_class_a,'active'),
    (v_student_b,v_class_b,'active');

  PERFORM set_config('request.jwt.claims',jsonb_build_object('email','ainapercky@gmail.com','sub',v_admin::text)::text,true);
  PERFORM set_config('request.jwt.claim.sub',v_admin::text,true);
  PERFORM public.admin_set_staff_role(v_teacher_a,'teacher');
  PERFORM public.admin_set_staff_role(v_teacher_b,'teacher');
  PERFORM public.admin_set_teacher_class_assignment(v_teacher_a,v_class_a,true);
  PERFORM public.admin_set_teacher_class_assignment(v_teacher_b,v_class_b,true);

  v_definition := jsonb_build_object(
    'title','Written grading A',
    'description','Teacher-scoped grading test',
    'level','A1',
    'target_language','it',
    'instruction_language','fr',
    'duration_minutes',30,
    'class_ids',jsonb_build_array(v_class_a::text),
    'display_scale',100,
    'max_attempts',2,
    'shuffle_sections',false,
    'shuffle_questions',false,
    'shuffle_options',false,
    'navigation_mode','sequential',
    'show_score_after_publish',true,
    'show_corrections_after_publish',true,
    'integrity_settings',jsonb_build_object('fullscreen',false),
    'sections',jsonb_build_array(jsonb_build_object(
      'id','grading-section',
      'title','Section',
      'instructions','',
      'points',90,
      'shuffle',false,
      'fixed_position',false,
      'questions',jsonb_build_array(jsonb_build_object(
        'id','grading-qcm',
        'type','qcm',
        'prompt','Question for grading',
        'points',90,
        'shuffle_options',false,
        'options',jsonb_build_array(
          jsonb_build_object('id','correct','label','Correct'),
          jsonb_build_object('id','wrong','label','Wrong')
        ),
        'answer_key',jsonb_build_object('correctOptionId','correct')
      ))
    ))
  );

  v_saved := public.save_written_exam_definition(NULL,v_definition);
  v_exam_a := (v_saved->>'exam_id')::uuid;
  v_version_a := (v_saved->>'version_id')::uuid;
  PERFORM public.set_written_exam_expression_writing_max_points(v_version_a,10);
  PERFORM public.publish_written_exam(v_exam_a,v_version_a);
  SELECT q.id INTO v_question_a FROM public.written_exam_questions q
    JOIN public.written_exam_sections s ON s.id=q.section_id
    WHERE s.version_id=v_version_a AND q.question_key='grading-qcm';

  -- Admin creates the B-only and A+B exams. Neither can be managed by A or B alone.
  v_saved := public.save_written_exam_definition(NULL,
    jsonb_set(jsonb_set(v_definition,'{title}',to_jsonb('Written grading B'::text)),
      '{class_ids}',jsonb_build_array(v_class_b::text)));
  v_exam_b := (v_saved->>'exam_id')::uuid;
  v_version_b := (v_saved->>'version_id')::uuid;
  PERFORM public.publish_written_exam(v_exam_b,v_version_b);
  SELECT q.id INTO v_question_b FROM public.written_exam_questions q
    JOIN public.written_exam_sections s ON s.id=q.section_id
    WHERE s.version_id=v_version_b AND q.question_key='grading-qcm';

  v_saved := public.save_written_exam_definition(NULL,
    jsonb_set(jsonb_set(v_definition,'{title}',to_jsonb('Written grading A+B'::text)),
      '{class_ids}',jsonb_build_array(v_class_a::text,v_class_b::text)));
  v_exam_ab := (v_saved->>'exam_id')::uuid;
  v_version_ab := (v_saved->>'version_id')::uuid;
  PERFORM public.publish_written_exam(v_exam_ab,v_version_ab);
  SELECT q.id INTO v_question_ab FROM public.written_exam_questions q
    JOIN public.written_exam_sections s ON s.id=q.section_id
    WHERE s.version_id=v_version_ab AND q.question_key='grading-qcm';

  -- Student A completes exam A and the A+B exam.
  PERFORM set_config('request.jwt.claims',jsonb_build_object('email','grading-student-a@example.test','sub',v_student_a::text)::text,true);
  PERFORM set_config('request.jwt.claim.sub',v_student_a::text,true);
  v_started := public.start_written_exam(v_exam_a);
  v_attempt_a := (v_started->>'attempt_id')::uuid;
  v_answers := jsonb_build_object(v_question_a::text,'correct');
  PERFORM public.save_written_exam_answers(v_attempt_a,v_answers);
  PERFORM public.submit_written_exam(v_attempt_a);

  v_started := public.start_written_exam(v_exam_ab);
  v_attempt_ab_a := (v_started->>'attempt_id')::uuid;
  PERFORM public.save_written_exam_answers(v_attempt_ab_a,jsonb_build_object(v_question_ab::text,'correct'));
  PERFORM public.submit_written_exam(v_attempt_ab_a);

  -- Student B completes exam B and the A+B exam.
  PERFORM set_config('request.jwt.claims',jsonb_build_object('email','grading-student-b@example.test','sub',v_student_b::text)::text,true);
  PERFORM set_config('request.jwt.claim.sub',v_student_b::text,true);
  v_started := public.start_written_exam(v_exam_b);
  v_attempt_b := (v_started->>'attempt_id')::uuid;
  PERFORM public.save_written_exam_answers(v_attempt_b,jsonb_build_object(v_question_b::text,'correct'));
  PERFORM public.submit_written_exam(v_attempt_b);

  v_started := public.start_written_exam(v_exam_ab);
  v_attempt_ab_b := (v_started->>'attempt_id')::uuid;
  PERFORM public.save_written_exam_answers(v_attempt_ab_b,jsonb_build_object(v_question_ab::text,'correct'));
  PERFORM public.submit_written_exam(v_attempt_ab_b);

  -- Teacher A may grade only the attempt from the single-class A exam.
  PERFORM set_config('request.jwt.claims',jsonb_build_object('email','grading-teacher-a@example.test','sub',v_teacher_a::text)::text,true);
  PERFORM set_config('request.jwt.claim.sub',v_teacher_a::text,true);
  IF public.written_exam_is_teacher() THEN
    RAISE EXCEPTION 'Teacher A must not inherit the old global administrator helper.';
  END IF;
  IF NOT private.can_manage_written_attempt(v_attempt_a)
     OR private.can_manage_written_attempt(v_attempt_b)
     OR private.can_manage_written_attempt(v_attempt_ab_a)
     OR private.can_manage_written_attempt(v_attempt_ab_b) THEN
    RAISE EXCEPTION 'Written attempt scope did not enforce full exam classes and student membership.';
  END IF;

  PERFORM public.grade_written_exam_attempt(v_attempt_a,jsonb_build_object(v_question_a::text,80));
  PERFORM public.grade_written_exam_expression_writing(v_attempt_a,8);
  SELECT raw_score,expression_writing_score,answers
    INTO v_raw,v_expression,v_saved_answers
    FROM public.written_exam_attempts WHERE id=v_attempt_a;
  IF v_raw<>88 OR v_expression<>8 OR v_saved_answers IS DISTINCT FROM v_answers THEN
    RAISE EXCEPTION 'Teacher grading changed answers or calculated the wrong score: raw %, expression %',v_raw,v_expression;
  END IF;

  BEGIN
    PERFORM public.grade_written_exam_attempt(v_attempt_b,jsonb_build_object(v_question_b::text,70));
    RAISE EXCEPTION 'Teacher A unexpectedly graded class B attempt.';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM public.grade_written_exam_attempt(v_attempt_ab_a,jsonb_build_object(v_question_ab::text,70));
    RAISE EXCEPTION 'Teacher A unexpectedly graded an A+B attempt despite only managing A.';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM public.grade_written_exam_expression_writing(v_attempt_ab_b,7);
    RAISE EXCEPTION 'Teacher A unexpectedly graded expression writing for an A+B attempt.';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM public.publish_written_exam_results(v_exam_ab);
    RAISE EXCEPTION 'Teacher A unexpectedly published A+B results.';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM public.close_written_exam(v_exam_b);
    RAISE EXCEPTION 'Teacher A unexpectedly closed class B exam.';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  -- Teacher A finalizes an expired attempt through the teacher branch of submit,
  -- then grades the separate expression-writing component before result publication.
  PERFORM set_config('request.jwt.claims',jsonb_build_object('email','grading-student-a@example.test','sub',v_student_a::text)::text,true);
  PERFORM set_config('request.jwt.claim.sub',v_student_a::text,true);
  v_started := public.start_written_exam(v_exam_a);
  v_attempt_a2 := (v_started->>'attempt_id')::uuid;
  UPDATE public.written_exam_attempts
    SET deadline_at=now()-interval '1 minute'
    WHERE id=v_attempt_a2;
  PERFORM set_config('request.jwt.claims',jsonb_build_object('email','grading-teacher-a@example.test','sub',v_teacher_a::text)::text,true);
  PERFORM set_config('request.jwt.claim.sub',v_teacher_a::text,true);
  v_result := public.submit_written_exam(v_attempt_a2);
  IF coalesce((v_result->>'timed_out')::boolean,false) IS NOT TRUE THEN
    RAISE EXCEPTION 'Teacher finalization must preserve the timed-out state.';
  END IF;
  PERFORM public.grade_written_exam_expression_writing(v_attempt_a2,7);
  PERFORM public.publish_written_exam_results(v_exam_a);
  PERFORM public.close_written_exam(v_exam_a);

  -- Teacher B retains access to class B, while the A+B exam remains unavailable.
  PERFORM set_config('request.jwt.claims',jsonb_build_object('email','grading-teacher-b@example.test','sub',v_teacher_b::text)::text,true);
  PERFORM set_config('request.jwt.claim.sub',v_teacher_b::text,true);
  IF NOT private.can_manage_written_attempt(v_attempt_b)
     OR private.can_manage_written_attempt(v_attempt_ab_b) THEN
    RAISE EXCEPTION 'Teacher B scope must be B only, not the A+B exam.';
  END IF;
  PERFORM public.close_written_exam(v_exam_b);

  -- Even a closed exam cannot be reset by a teacher outside its class scope.
  PERFORM set_config('request.jwt.claims',jsonb_build_object('email','grading-teacher-a@example.test','sub',v_teacher_a::text)::text,true);
  PERFORM set_config('request.jwt.claim.sub',v_teacher_a::text,true);
  BEGIN
    PERFORM public.reset_written_exam_attempts(v_exam_b);
    RAISE EXCEPTION 'Teacher A unexpectedly reset attempts for class B.';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  -- Revocation immediately removes grading rights but leaves every attempt and result.
  PERFORM set_config('request.jwt.claims',jsonb_build_object('email','ainapercky@gmail.com','sub',v_admin::text)::text,true);
  PERFORM set_config('request.jwt.claim.sub',v_admin::text,true);
  PERFORM public.admin_set_teacher_class_assignment(v_teacher_a,v_class_a,false);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('email','grading-teacher-a@example.test','sub',v_teacher_a::text)::text,true);
  PERFORM set_config('request.jwt.claim.sub',v_teacher_a::text,true);
  IF private.can_manage_written_attempt(v_attempt_a) THEN
    RAISE EXCEPTION 'Revoked teacher must lose grading rights immediately.';
  END IF;
  BEGIN
    PERFORM public.grade_written_exam_attempt(v_attempt_a,jsonb_build_object(v_question_a::text,75));
    RAISE EXCEPTION 'Revoked teacher unexpectedly modified a grade.';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  PERFORM set_config('request.jwt.claims',jsonb_build_object('email','ainapercky@gmail.com','sub',v_admin::text)::text,true);
  PERFORM set_config('request.jwt.claim.sub',v_admin::text,true);
  SELECT count(*) INTO v_count FROM public.written_exam_attempts
    WHERE id IN (v_attempt_a,v_attempt_a2,v_attempt_b,v_attempt_ab_a,v_attempt_ab_b);
  IF v_count<>5 THEN RAISE EXCEPTION 'Teacher revocation must preserve all five attempts; saw %',v_count; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.written_exam_attempts
    WHERE id=v_attempt_a AND results_published=true AND raw_score=88 AND expression_writing_score=8
  ) THEN
    RAISE EXCEPTION 'Published teacher grade must remain unchanged after revocation.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.written_exam_attempts
    WHERE id=v_attempt_a2 AND results_published=true AND status='graded' AND deadline_at<now() AND submitted_at IS NOT NULL AND expression_writing_score=7
  ) THEN
    RAISE EXCEPTION 'Teacher-submitted expired attempt and expression mark must remain intact.';
  END IF;
END;
$written$;

ROLLBACK;
