-- Keep written-exam validation consistent between the editor and the database.
-- This migration patches the existing RPC definition in place instead of
-- replacing its security/permission logic with a stale copy.
DO $migration$
DECLARE
  v_definition text;
  v_original text;
  v_patched text;
  v_section_guard text := $guard$
   if coalesce((v_section->>'points')::numeric,0)>0
      and coalesce((select sum(coalesce((q.value->>'points')::numeric,0))
                    from jsonb_array_elements(coalesce(v_section->'questions','[]'::jsonb)) q(value)),0)
          > (v_section->>'points')::numeric then
     raise exception 'La section « % » dépasse son plafond de points.',v_section->>'title';
   end if;
$guard$;
  v_gap_guard text := $guard$
     if v_question->>'type'='verbes_trous' then
       if jsonb_typeof(v_question->'verbes_trous'->'phrases')<>'array'
          or jsonb_array_length(coalesce(v_question->'verbes_trous'->'phrases','[]'::jsonb))<1 then
         raise exception 'La question de verbes à trous doit contenir au moins une phrase.';
       end if;
       if jsonb_typeof(v_question->'verbes_trous'->'points_par_phrase') not in ('number','string')
          or coalesce((v_question->'verbes_trous'->>'points_par_phrase')::numeric,0)<=0 then
         raise exception 'Le barème par phrase des verbes à trous doit être positif.';
       end if;
       if jsonb_array_length(coalesce(v_key->'phrases','[]'::jsonb))
          <> jsonb_array_length(v_question->'verbes_trous'->'phrases') then
         raise exception 'Chaque phrase de verbes à trous doit définir sa réponse attendue.';
       end if;
       if exists(select 1 from jsonb_array_elements(coalesce(v_key->'phrases','[]'::jsonb)) a(value)
                 where nullif(btrim(a.value->>'verbe'),'') is null
                    or jsonb_typeof(a.value->'reponses')<>'array'
                    or jsonb_array_length(coalesce(a.value->'reponses','[]'::jsonb))=0) then
         raise exception 'Chaque phrase doit définir le verbe attendu et au moins une conjugaison acceptée.';
       end if;
     elsif v_question->>'type'='mots_trous' then
       if jsonb_typeof(v_question->'mots_trous'->'phrases')<>'array'
          or jsonb_array_length(coalesce(v_question->'mots_trous'->'phrases','[]'::jsonb))<1 then
         raise exception 'La question de mots à trous doit contenir au moins une phrase.';
       end if;
       if coalesce((v_question->'mots_trous'->>'points_par_phrase')::numeric,1)<=0 then
         raise exception 'Le barème par phrase des mots à trous doit être positif.';
       end if;
       if jsonb_array_length(coalesce(v_key->'phrases','[]'::jsonb))
          <> jsonb_array_length(v_question->'mots_trous'->'phrases') then
         raise exception 'Chaque phrase doit définir le mot manquant attendu.';
       end if;
       if exists(select 1 from jsonb_array_elements(coalesce(v_key->'phrases','[]'::jsonb)) a(value)
                 where nullif(btrim(coalesce(a.value->>'mot',a.value->>'parola')),'') is null) then
         raise exception 'Chaque phrase doit définir le mot manquant attendu.';
       end if;
     end if;
$guard$;
BEGIN
  SELECT pg_get_functiondef('public.save_written_exam_definition(uuid,jsonb)'::regprocedure)
  INTO v_definition;

  -- Numeric score fields must never be cast to integer.
  v_original := $old$coalesce((v_question->'verbes_trous'->>'points_par_phrase')::integer,3)$old$;
  v_patched := replace(v_definition,v_original,$new$coalesce((v_question->'verbes_trous'->>'points_par_phrase')::numeric,3)$new$);
  v_definition := v_patched;

  v_original := $old$greatest(1,coalesce((v_question->'mots_trous'->>'points_par_phrase')::integer,1))$old$;
  v_patched := replace(v_definition,v_original,$new$greatest(0.01,coalesce((v_question->'mots_trous'->>'points_par_phrase')::numeric,1))$new$);
  v_definition := v_patched;

  v_original := $old$coalesce((v_question->'mots_trous'->>'points_par_phrase')::integer,1)$old$;
  v_patched := replace(v_definition,v_original,$new$coalesce((v_question->'mots_trous'->>'points_par_phrase')::numeric,1)$new$);
  v_definition := v_patched;

  IF position($needle$for v_section in select value from jsonb_array_elements(p_definition->'sections') loop$needle$ IN v_definition)=0 THEN
    RAISE EXCEPTION 'Cannot locate section validation point in save RPC; no changes applied.';
  END IF;
  IF position($needle$La section « % » dépasse son plafond de points.$needle$ IN v_definition)=0 THEN
    v_definition:=replace(v_definition,
      $needle$for v_section in select value from jsonb_array_elements(p_definition->'sections') loop$needle$,
      $replacement$for v_section in select value from jsonb_array_elements(p_definition->'sections') loop
$replacement$||v_section_guard);
  END IF;

  v_original := $needle$if jsonb_typeof(v_key)<>'object' then raise exception 'La clé de correction doit être un objet JSON.'; end if;$needle$;
  IF position(v_original IN v_definition)=0 THEN
    RAISE EXCEPTION 'Cannot locate answer-key validation point in save RPC; no changes applied.';
  END IF;
  IF position($needle$Chaque phrase doit définir le mot manquant attendu.$needle$ IN v_definition)=0 THEN
    v_definition:=replace(v_definition,v_original,v_original||v_gap_guard);
  END IF;

  EXECUTE v_definition;
END
$migration$;

DO $verify$
DECLARE
  v_definition text;
BEGIN
  SELECT pg_get_functiondef('public.save_written_exam_definition(uuid,jsonb)'::regprocedure)
  INTO v_definition;
  IF position($expected$'points_par_phrase')::numeric$expected$ IN v_definition)=0 THEN
    RAISE EXCEPTION 'Fractional verb-gap points are not stored as numeric.';
  END IF;
  IF position($expected$'mots_trous'->>'points_par_phrase')::numeric$expected$ IN v_definition)=0 THEN
    RAISE EXCEPTION 'Fractional word-gap points are not stored as numeric.';
  END IF;
  IF position($expected$Chaque phrase doit définir le mot manquant attendu.$expected$ IN v_definition)=0 THEN
    RAISE EXCEPTION 'Server-side expected-word validation is missing.';
  END IF;
END
$verify$;

NOTIFY pgrst,'reload schema';
