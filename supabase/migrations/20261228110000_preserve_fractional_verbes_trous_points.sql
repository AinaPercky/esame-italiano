-- Preserve fractional scoring for verb-gap questions (e.g. 1.5 points per phrase).
-- The editor and validator already support fractional points; the save RPC must
-- store that value in JSON without coercing it to PostgreSQL integer.
DO $migration$
DECLARE
  v_definition text;
  v_old text := $old$coalesce((v_question->'verbes_trous'->>'points_par_phrase')::integer,3)$old$;
  v_new text := $new$coalesce((v_question->'verbes_trous'->>'points_par_phrase')::numeric,3)$new$;
BEGIN
  SELECT pg_get_functiondef('public.save_written_exam_definition(uuid,jsonb)'::regprocedure)
  INTO v_definition;

  IF position(v_old IN v_definition) = 0 THEN
    RAISE EXCEPTION 'Expected integer cast for verb-gap points was not found; refusing to modify the save function.';
  END IF;

  IF position(v_old IN v_definition) > 0 AND
     length(v_definition) - length(replace(v_definition, v_old, '')) <> length(v_old) THEN
    RAISE EXCEPTION 'Multiple verb-gap point casts found; refusing an ambiguous migration.';
  END IF;

  EXECUTE replace(v_definition, v_old, v_new);
END
$migration$;

DO $verification$
DECLARE
  v_definition text;
BEGIN
  SELECT pg_get_functiondef('public.save_written_exam_definition(uuid,jsonb)'::regprocedure)
  INTO v_definition;

  IF position($expected$coalesce((v_question->'verbes_trous'->>'points_par_phrase')::numeric,3)$expected$ IN v_definition) = 0 THEN
    RAISE EXCEPTION 'Verification failed: verb-gap points are not stored as numeric.';
  END IF;
END
$verification$;
