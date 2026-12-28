-- Keep verb-gap partial scoring and its publication validator in sync with production.
-- Points are split proportionally between verb selection (1/3) and conjugation (2/3).
CREATE OR REPLACE FUNCTION public.written_exam_auto_question_score(p_question_id uuid, p_answer jsonb)
 RETURNS numeric
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_q record;
  v_key jsonb;
  v_expected jsonb;
  v_actual jsonb;
  v_count integer;
  v_hits integer:=0;
  v_idx integer;
  v_points numeric:=0;
  v_ppp numeric:=1;
  v_answer_text text;
  v_phrase jsonb;
  v_phrase_answer jsonb;
  v_chosen text;
  v_expected_verb text;
  v_typed text;
  v_used text[]:=array[]::text[];
  v_expected_label text;
begin
  select q.question_type,q.prompt,q.points,q.public_data,k.answer_key
  into v_q
  from public.written_exam_questions q
  join public.written_exam_answer_keys k on k.question_id=q.id
  where q.id=p_question_id;

  if not found then
    return 0;
  end if;
  v_key:=coalesce(v_q.answer_key,'{}'::jsonb);

  if v_q.question_type='expression_ecrite' then
    return 0;
  elsif v_q.question_type='qcm' then
    v_answer_text := coalesce(p_answer#>>'{}','');
    if v_answer_text = coalesce(v_key->>'correctOptionId','') then
      return v_q.points;
    end if;
    select o->>'label' into v_expected_label
    from jsonb_array_elements(coalesce(v_q.public_data->'options','[]'::jsonb)) o
    where o->>'id' = coalesce(v_key->>'correctOptionId','')
    limit 1;
    if v_expected_label is not null
       and public.quiz_norm_answer(v_expected_label) = public.quiz_norm_answer(v_answer_text) then
      return v_q.points;
    end if;
    return 0;

  elsif v_q.question_type='text' then
    v_expected := public.quiz_expected_answers_list(jsonb_build_object(
      'question', coalesce(v_q.prompt, ''),
      'answers', v_key->'answers',
      'acceptedAnswers', v_key->'acceptedAnswers',
      'accepted_answers', v_key->'accepted_answers',
      'correct_answer', v_key->'correct_answer',
      'blank_count', v_q.public_data->'blank_count'
    ));
    v_count := jsonb_array_length(v_expected);
    if v_count = 0 then return 0; end if;

    if jsonb_typeof(p_answer)='array' then
      v_actual:=p_answer;
    elsif jsonb_typeof(p_answer)='string' and left(btrim(coalesce(p_answer#>>'{}','')),1)='[' then
      begin
        v_actual:=(p_answer#>>'{}')::jsonb;
      exception when others then
        v_actual:=jsonb_build_array(p_answer#>>'{}');
      end;
    else
      v_actual:=jsonb_build_array(coalesce(p_answer#>>'{}',''));
    end if;
    if jsonb_typeof(v_actual) <> 'array' then
      v_actual := jsonb_build_array(coalesce(p_answer#>>'{}',''));
    end if;

    if v_count = 1 then
      v_answer_text := coalesce(v_actual->>0, p_answer#>>'{}', '');
      if public.quiz_text_matches(v_answer_text, coalesce(v_expected->>0, '')) then
        return v_q.points;
      end if;
      return 0;
    end if;

    if jsonb_array_length(v_actual) = 1 and position(' | ' in coalesce(v_actual->>0,'')) > 0 then
      select coalesce(jsonb_agg(to_jsonb(part)),'[]'::jsonb)
      into v_actual
      from regexp_split_to_table(v_actual->>0,'\s*\|\s*') as part;
    end if;

    for v_idx in 0..v_count-1 loop
      if public.quiz_text_matches(coalesce(v_actual->>v_idx,''), coalesce(v_expected->>v_idx,'')) then
        v_hits := v_hits + 1;
      end if;
    end loop;
    return case
      when v_hits = v_count then v_q.points
      else round(v_q.points*v_hits/nullif(v_count,0),2)
    end;

  elsif v_q.question_type='reorder' then
    v_expected:=coalesce(v_key->'correctOrder','[]'::jsonb);
    if jsonb_typeof(p_answer)='array' then
      v_actual:=p_answer;
    elsif jsonb_typeof(p_answer)='string' and left(coalesce(p_answer#>>'{}',''),1)='[' then
      begin
        v_actual:=(p_answer#>>'{}')::jsonb;
      exception when others then
        v_actual:='[]'::jsonb;
      end;
    else
      v_actual:='[]'::jsonb;
    end if;
    v_count:=jsonb_array_length(v_expected);
    if v_count=0 then return 0; end if;
    for v_idx in 0..v_count-1 loop
      if v_actual->>v_idx=v_expected->>v_idx then v_hits:=v_hits+1; end if;
    end loop;
    return round(v_q.points*v_hits/nullif(v_count,0),2);

  elsif v_q.question_type='verbes_trous' then
    v_ppp:=coalesce((v_q.public_data->'verbes_trous'->>'points_par_phrase')::numeric,3);
    if jsonb_typeof(p_answer)='string' and left(coalesce(p_answer#>>'{}',''),1)='{' then
      begin
        v_actual:=(p_answer#>>'{}')::jsonb;
      exception when others then
        v_actual:='{}'::jsonb;
      end;
    else
      v_actual:=coalesce(p_answer,'{}'::jsonb);
    end if;
    for v_phrase in select value from jsonb_array_elements(coalesce(v_key->'phrases','[]'::jsonb))
    loop
      v_phrase_answer:=v_actual->(v_phrase->>'id');
      v_chosen:=public.quiz_norm_answer(coalesce(v_phrase_answer->>'verbe_choisi',''));
      v_expected_verb:=public.quiz_norm_answer(coalesce(v_phrase->>'verbe',''));
      v_typed:=btrim(regexp_replace(public.quiz_norm_answer(coalesce(v_phrase_answer->>'texte_saisi','')),'[.?!;:]+$',''));
      if v_chosen<>'' and not (v_chosen=any(v_used))
        and (
          jsonb_typeof(v_q.public_data->'verbes_trous'->'banque')<>'array'
          or jsonb_array_length(v_q.public_data->'verbes_trous'->'banque')=0
          or exists(
            select 1 from jsonb_array_elements_text(coalesce(v_q.public_data->'verbes_trous'->'banque','[]'::jsonb)) b(value)
            where public.quiz_norm_answer(b.value)=v_chosen
          )
        ) then
        v_used:=array_append(v_used,v_chosen);
        if v_chosen=v_expected_verb then v_points:=v_points+round(v_ppp/3,2); end if;
        if v_typed<>'' and exists(
          select 1
          from jsonb_array_elements_text(coalesce(v_phrase->'reponses','[]'::jsonb)) a(value)
          cross join lateral regexp_split_to_table(coalesce(a.value,''),'\s*[/;|]\s*') as alt(part)
          where btrim(regexp_replace(public.quiz_norm_answer(alt.part),'[.?!;:]+$',''))=v_typed
        ) then v_points:=v_points+round(v_ppp*2/3,2); end if;
      end if;
    end loop;
    return least(v_q.points,v_points);

  elsif v_q.question_type='mots_trous' then
    if jsonb_typeof(p_answer)='string' and left(coalesce(p_answer#>>'{}',''),1)='{' then
      begin
        v_actual:=(p_answer#>>'{}')::jsonb;
      exception when others then
        v_actual:='{}'::jsonb;
      end;
    else
      v_actual:=coalesce(p_answer,'{}'::jsonb);
    end if;
    if jsonb_typeof(v_actual)<>'object' then
      v_actual:='{}'::jsonb;
    end if;
    v_ppp:=greatest(1,coalesce((v_q.public_data->'mots_trous'->>'points_par_phrase')::numeric,1));
    for v_phrase in select value from jsonb_array_elements(coalesce(v_key->'phrases','[]'::jsonb))
    loop
      v_phrase_answer:=v_actual->(v_phrase->>'id');
      if jsonb_typeof(v_phrase_answer)='object' then
        v_chosen:=coalesce(v_phrase_answer->>'mot_choisi',v_phrase_answer->>'mot',v_phrase_answer->>'word','');
      else
        v_chosen:=coalesce(v_actual->>(v_phrase->>'id'),'');
      end if;
      v_chosen:=public.quiz_norm_answer(v_chosen);
      v_expected_verb:=public.quiz_norm_answer(coalesce(v_phrase->>'mot',''));
      if v_chosen<>'' and not (v_chosen=any(v_used))
        and (
          jsonb_typeof(v_q.public_data->'mots_trous'->'banque')<>'array'
          or jsonb_array_length(v_q.public_data->'mots_trous'->'banque')=0
          or exists(
            select 1 from jsonb_array_elements_text(coalesce(v_q.public_data->'mots_trous'->'banque','[]'::jsonb)) b(value)
            where public.quiz_norm_answer(b.value)=v_chosen
          )
        ) then
        v_used:=array_append(v_used,v_chosen);
        if v_expected_verb<>'' and v_chosen=v_expected_verb then
          v_points:=v_points+v_ppp;
        end if;
      end if;
    end loop;
    return least(v_q.points,v_points);
  end if;
  return 0;
end
$function$
;

CREATE OR REPLACE FUNCTION public.validate_verbes_trous_published_version()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_q record;
  v_public jsonb;
  v_key jsonb;
  v_bank jsonb;
  v_phrases jsonb;
  v_keys jsonb;
  v_count integer;
  v_bank_count integer;
  v_unique_bank integer;
  v_unique_expected integer;
  v_expected record;
begin
  if new.status <> 'published' or old.status = 'published' then
    return new;
  end if;

  for v_q in
    select q.id, q.points, q.manual_review, q.public_data, k.answer_key
    from public.written_exam_questions q
    join public.written_exam_sections s on s.id=q.section_id
    left join public.written_exam_answer_keys k on k.question_id=q.id
    where s.version_id=new.id and q.question_type='verbes_trous'
  loop
    v_public := v_q.public_data->'verbes_trous';
    v_key := v_q.answer_key;
    if jsonb_typeof(v_public) is distinct from 'object' or jsonb_typeof(v_key->'phrases') is distinct from 'array' then
      raise exception 'Question « verbes à trous » : configuration ou corrigé manquant.';
    end if;
    if v_q.manual_review then
      raise exception 'Question « verbes à trous » : la correction est automatique; désactivez la correction manuelle.';
    end if;
    if coalesce((v_public->>'points_par_phrase')::numeric,3)<=0 then
      raise exception 'Question « verbes à trous » : points_par_phrase doit être égal à 3.';
    end if;
    v_bank := v_public->'banque';
    v_phrases := v_public->'phrases';
    v_keys := v_key->'phrases';
    if jsonb_typeof(v_bank) is distinct from 'array' or jsonb_typeof(v_phrases) is distinct from 'array' or jsonb_typeof(v_keys) is distinct from 'array' then
      raise exception 'Question « verbes à trous » : banque et phrases doivent être des listes.';
    end if;
    v_count := jsonb_array_length(v_phrases);
    v_bank_count := jsonb_array_length(v_bank);
    if v_count<1 or v_bank_count<v_count or jsonb_array_length(v_keys)<>v_count then
      raise exception 'Question « verbes à trous » : la banque doit contenir au moins autant de verbes que de phrases.';
    end if;
    if exists(select 1 from jsonb_array_elements(v_bank) b where jsonb_typeof(b.value)<>'string' or nullif(btrim(b.value#>>'{}'),'') is null) then
      raise exception 'Question « verbes à trous » : la banque doit contenir uniquement des verbes non vides.';
    end if;
    select count(distinct lower(btrim(value))) into v_unique_bank
    from jsonb_array_elements_text(v_bank);
    if v_unique_bank<>v_bank_count then
      raise exception 'Question « verbes à trous » : la banque contient des doublons.';
    end if;
    select count(distinct lower(btrim(coalesce(value->>'verbe','')))) into v_unique_expected
    from jsonb_array_elements(v_keys);
    if v_unique_expected<>v_count then
      raise exception 'Question « verbes à trous » : chaque phrase doit avoir un verbe attendu différent.';
    end if;
    if (select count(distinct value->>'id') from jsonb_array_elements(v_phrases))<>v_count
      or exists(select 1 from jsonb_array_elements(v_phrases) p where nullif(btrim(p.value->>'id'),'') is null)
      or (select count(distinct value->>'id') from jsonb_array_elements(v_keys))<>v_count
      or exists(select 1 from jsonb_array_elements(v_keys) k where nullif(btrim(k.value->>'id'),'') is null)
      or exists(select 1 from jsonb_array_elements(v_phrases) p where not exists(select 1 from jsonb_array_elements(v_keys) k where p.value->>'id'=k.value->>'id'))
      or exists(select 1 from jsonb_array_elements(v_keys) k where not exists(select 1 from jsonb_array_elements(v_phrases) p where p.value->>'id'=k.value->>'id')) then
      raise exception 'Question « verbes à trous » : les identifiants des phrases et des réponses doivent correspondre exactement et être uniques.';
    end if;
    if v_q.points<>v_count*coalesce((v_public->>'points_par_phrase')::numeric,3) then
      raise exception 'Question « verbes à trous » : le barème doit être de 3 points par phrase.';
    end if;
    for v_expected in select value from jsonb_array_elements(v_keys)
    loop
      if nullif(btrim(v_expected.value->>'verbe'),'') is null
        or not exists(select 1 from jsonb_array_elements_text(v_bank) b where lower(btrim(b))=lower(btrim(v_expected.value->>'verbe')))
      then
        raise exception 'Question « verbes à trous » : chaque phrase doit avoir un verbe présent dans la banque.';
      end if;
      if jsonb_typeof(v_expected.value->'reponses') is distinct from 'array' then
        raise exception 'Question « verbes à trous » : ajoutez une liste de conjugaisons acceptées pour chaque phrase.';
      end if;
      if jsonb_array_length(v_expected.value->'reponses')<1
        or not exists(select 1 from jsonb_array_elements_text(v_expected.value->'reponses') a where nullif(btrim(a),'') is not null)
      then
        raise exception 'Question « verbes à trous » : chaque phrase doit avoir au moins une conjugaison acceptée.';
      end if;
    end loop;
  end loop;
  return new;
end
$function$
;


-- Keep the save RPC compatible with fractional points_per_phrase (e.g. 1.5).
-- The public_data JSON stores a numeric score; casting it to integer rejects valid weighted exams.
DO $migration$
DECLARE
  v_definition text;
  v_updated text;
  v_old text := $$coalesce((v_question->'verbes_trous'->>'points_par_phrase')::integer,3)$$;
  v_new text := $$coalesce((v_question->'verbes_trous'->>'points_par_phrase')::numeric,3)$$;
BEGIN
  v_definition := pg_get_functiondef('public.save_written_exam_definition(uuid,jsonb)'::regprocedure);
  v_updated := replace(v_definition, v_old, v_new);
  IF v_updated = v_definition AND position(v_new IN v_definition) = 0 THEN
    RAISE EXCEPTION 'save_written_exam_definition weighted points cast anchor not found';
  END IF;
  IF v_updated <> v_definition THEN
    EXECUTE v_updated;
  END IF;
END
$migration$;
