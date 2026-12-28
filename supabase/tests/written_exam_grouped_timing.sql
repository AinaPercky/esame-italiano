-- Contract checks for grouped written-exam timing.
DO $test$
DECLARE
  v_definition text;
BEGIN
  v_definition := pg_get_functiondef('public.written_exam_question_windows(uuid)'::regprocedure);

  IF position($needle$coalesce(s.support_url, '') ~* '([.]mp3($|[?#])|/storage/v1/object/public/learning-audio/)'$needle$ IN v_definition) = 0 THEN
    RAISE EXCEPTION 'Legacy MP3 support URLs are not included in the server-side grouped timer.';
  END IF;

  IF position($needle$nullif(btrim(coalesce(s.support_text, '')), '') IS NOT NULL$needle$ IN v_definition) = 0 THEN
    RAISE EXCEPTION 'Shared reading sections are not included in the server-side grouped timer.';
  END IF;

  IF position($needle$WHEN q.question_type IN ('text', 'verbes_trous', 'mots_trous') THEN 32$needle$ IN v_definition) = 0 THEN
    RAISE EXCEPTION 'The server-side mots_trous default duration is inconsistent with the frontend.';
  END IF;

  IF position($needle$section_target_seconds - t.section_question_count$needle$ IN v_definition) = 0 THEN
    RAISE EXCEPTION 'The grouped audio timer does not allocate the configured exact section duration.';
  END IF;
END;
$test$;
