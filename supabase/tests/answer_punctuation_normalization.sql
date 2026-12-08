-- Regression tests for punctuation-spacing equivalence across grading modules.
DO $test$
DECLARE
  v_result jsonb;
BEGIN
  IF public.quiz_norm_answer('No,non gli scrivo spesso')
     <> public.quiz_norm_answer('No, non gli scrivo spesso') THEN
    RAISE EXCEPTION 'Shared normalizer did not canonicalize missing space after comma.';
  END IF;
  IF NOT public.quiz_text_matches('No,non gli scrivo spesso', 'No, non gli scrivo spesso') THEN
    RAISE EXCEPTION 'Quiz matcher rejected a missing space after comma.';
  END IF;
  IF NOT public.quiz_text_matches('No ,non gli scrivo spesso', 'No, non gli scrivo spesso') THEN
    RAISE EXCEPTION 'Quiz matcher rejected whitespace before comma.';
  END IF;
  IF NOT public.quiz_text_matches('Davvero?Sì!', 'Davvero? Sì!') THEN
    RAISE EXCEPTION 'Quiz matcher rejected missing whitespace after question mark.';
  END IF;
  IF public.quiz_text_matches('No, non lo scrivo spesso', 'No, non gli scrivo spesso') THEN
    RAISE EXCEPTION 'Punctuation normalization changed lexical answer matching.';
  END IF;

  v_result := public.exercise_grade_question(
    '{"type":"text","points":1,"correct_answer":"No, non gli scrivo spesso"}'::jsonb,
    '"No,non gli scrivo spesso"'::jsonb
  );
  IF coalesce((v_result ->> 'correct')::boolean,false) IS NOT TRUE
     OR (v_result ->> 'points')::numeric <> 1 THEN
    RAISE EXCEPTION 'Exercise grading rejected punctuation-spacing equivalent answer.';
  END IF;
END
$test$;
