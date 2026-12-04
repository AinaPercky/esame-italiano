-- P0-08C schema contract tests; run only in disposable PostgreSQL.
DO $tests$
DECLARE
  v_topic uuid;
  v_resource uuid;
  v_code_1 text;
  v_code_2 text;
  v_code_1000 text;
  v_failed boolean := false;
BEGIN
  IF (SELECT count(*) FROM public.pedagogical_difficulties) <> 5 THEN
    RAISE EXCEPTION 'Expected exactly five validated difficulty levels';
  END IF;

  INSERT INTO public.pedagogical_topics(language_code,domain_code,topic_code,label)
  VALUES ('it','GRAM','CODCOI','Pronomi COD e COI')
  RETURNING id INTO v_topic;

  v_code_1 := public.next_pedagogical_resource_code('it','GRAM','CODCOI','A1');
  v_code_2 := public.next_pedagogical_resource_code('it','GRAM','CODCOI','A1');
  IF v_code_1 <> 'IT-GRAM-CODCOI-A1-001' OR v_code_2 <> 'IT-GRAM-CODCOI-A1-002' THEN
    RAISE EXCEPTION 'Atomic code sequence mismatch: %, %', v_code_1, v_code_2;
  END IF;

  UPDATE public.pedagogical_resource_code_counters SET last_value = 999
  WHERE language_code='it' AND domain_code='GRAM' AND topic_code='CODCOI' AND cefr_segment='A1';
  v_code_1000 := public.next_pedagogical_resource_code('it','GRAM','CODCOI','A1');
  IF v_code_1000 <> 'IT-GRAM-CODCOI-A1-1000' THEN
    RAISE EXCEPTION 'Code sequence must not truncate values above 999: %', v_code_1000;
  END IF;

  INSERT INTO public.pedagogical_resources
    (resource_code,title,language_code,domain_code,topic_id,cefr_level,difficulty_code,objective_code)
  VALUES
    (v_code_1,'Pronomi COD e COI – Riconoscimento','it','GRAM',v_topic,'A1','D1','RECOGNIZE')
  RETURNING id INTO v_resource;

  INSERT INTO public.quizzes(id) VALUES ('quiz-fixture-1');
  INSERT INTO public.pedagogical_resource_quizzes(resource_id,quiz_id)
  VALUES (v_resource,'quiz-fixture-1');

  BEGIN
    UPDATE public.pedagogical_resources SET resource_code = 'IT-GRAM-CODCOI-A1-999'
    WHERE id = v_resource;
  EXCEPTION WHEN SQLSTATE '23000' THEN
    v_failed := true;
  WHEN check_violation THEN
    v_failed := true;
  WHEN raise_exception THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'resource_code update unexpectedly succeeded';
  END IF;

  v_failed := false;
  BEGIN
    DELETE FROM public.pedagogical_resources WHERE id = v_resource;
  EXCEPTION WHEN foreign_key_violation THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'Linked family deletion unexpectedly succeeded';
  END IF;

  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid='public.pedagogical_resources'::regclass) THEN
    RAISE EXCEPTION 'RLS is not enabled on registry tables';
  END IF;
  IF has_table_privilege('anon','public.pedagogical_resources','SELECT')
     OR has_table_privilege('authenticated','public.pedagogical_resources','SELECT') THEN
    RAISE EXCEPTION 'Registry unexpectedly exposed to browser roles before RLS policies are designed';
  END IF;
  IF NOT has_table_privilege('service_role','public.pedagogical_resources','SELECT')
     OR NOT has_table_privilege('service_role','public.pedagogical_resources','INSERT') THEN
    RAISE EXCEPTION 'service_role lacks registry access';
  END IF;
END
$tests$;
