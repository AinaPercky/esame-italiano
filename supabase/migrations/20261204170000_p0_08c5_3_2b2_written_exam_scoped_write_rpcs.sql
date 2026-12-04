-- P0-08C.5.3.2B2: scope written-exam definition and publication RPCs.
-- Existing question validation, content serialization, timer constraints and
-- published-version safeguards are preserved from the latest migrations.

create or replace function public.save_written_exam_definition(p_exam_id uuid,p_definition jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $written$
declare
 v_exam_id uuid := coalesce(p_exam_id,gen_random_uuid());
 v_version_id uuid; v_version_no integer; v_section jsonb; v_question jsonb;
 v_section_id uuid; v_question_id uuid; v_key jsonb; v_public jsonb; v_raw numeric:=0;
 v_class_id uuid; v_status text; v_section_position integer:=0; v_question_position integer:=0; v_class_ids uuid[];
begin
 IF auth.uid() IS NULL THEN
  RAISE EXCEPTION 'Authentification requise.' USING ERRCODE = '42501';
 END IF;
 IF jsonb_typeof(coalesce(p_definition->'class_ids','[]'::jsonb)) <> 'array' THEN
  RAISE EXCEPTION 'La liste des classes ciblées est invalide.';
 END IF;
 v_class_ids := ARRAY(
  SELECT DISTINCT item.class_id
  FROM (
   SELECT value::uuid AS class_id
   FROM jsonb_array_elements_text(coalesce(p_definition->'class_ids','[]'::jsonb))
  ) item
  ORDER BY item.class_id
 );
 IF p_exam_id IS NOT NULL AND NOT private.can_manage_written_exam(v_exam_id) THEN
  RAISE EXCEPTION 'Vous ne gérez pas toutes les classes de cet examen.' USING ERRCODE = '42501';
 END IF;
 IF NOT private.can_manage_written_exam_classes(v_class_ids) THEN
  RAISE EXCEPTION 'Vous devez être affecté à toutes les classes ciblées.' USING ERRCODE = '42501';
 END IF;
 IF EXISTS (
  SELECT 1 FROM unnest(v_class_ids) requested(class_id)
  WHERE NOT EXISTS (
   SELECT 1 FROM public.classes c
   WHERE c.id = requested.class_id AND c.archived_at IS NULL
  )
 ) THEN
  RAISE EXCEPTION 'Une ou plusieurs classes sont introuvables ou archivées.';
 END IF;
 if nullif(btrim(p_definition->>'title'),'') is null then raise exception 'Le titre est obligatoire.'; end if;
 if coalesce((p_definition->>'duration_minutes')::integer,0) < 1 then raise exception 'Durée invalide.'; end if;
 if jsonb_typeof(p_definition->'sections') <> 'array' or jsonb_array_length(p_definition->'sections')=0 then raise exception 'Ajoutez au moins une section.'; end if;
 if p_exam_id is not null and exists(select 1 from public.written_exam_attempts where exam_id=v_exam_id) then
   raise exception 'Cet examen possède déjà des tentatives. Son contenu est verrouillé pour préserver les copies et les corrections. Créez un nouvel examen pour un autre sujet.';
 end if;
 insert into public.written_exams(id,title,description,level,target_language,instruction_language,duration_minutes,opens_at,closes_at,status,display_scale,max_attempts,shuffle_sections,shuffle_questions,shuffle_options,navigation_mode,show_score_after_publish,show_corrections_after_publish,integrity_settings,updated_at)
 values(v_exam_id,btrim(p_definition->>'title'),coalesce(p_definition->>'description',''),nullif(p_definition->>'level',''),coalesce(p_definition->>'target_language','it'),coalesce(p_definition->>'instruction_language','fr'),(p_definition->>'duration_minutes')::integer,nullif(p_definition->>'opens_at','')::timestamptz,nullif(p_definition->>'closes_at','')::timestamptz,'draft',nullif(p_definition->>'display_scale','')::numeric,coalesce((p_definition->>'max_attempts')::integer,1),coalesce((p_definition->>'shuffle_sections')::boolean,true),coalesce((p_definition->>'shuffle_questions')::boolean,true),coalesce((p_definition->>'shuffle_options')::boolean,true),coalesce(p_definition->>'navigation_mode','free'),coalesce((p_definition->>'show_score_after_publish')::boolean,true),coalesce((p_definition->>'show_corrections_after_publish')::boolean,false),coalesce(p_definition->'integrity_settings','{}'::jsonb),now())
 on conflict(id) do update set title=excluded.title,description=excluded.description,level=excluded.level,target_language=excluded.target_language,instruction_language=excluded.instruction_language,duration_minutes=excluded.duration_minutes,opens_at=excluded.opens_at,closes_at=excluded.closes_at,status='draft',display_scale=excluded.display_scale,max_attempts=excluded.max_attempts,shuffle_sections=excluded.shuffle_sections,shuffle_questions=excluded.shuffle_questions,shuffle_options=excluded.shuffle_options,navigation_mode=excluded.navigation_mode,show_score_after_publish=excluded.show_score_after_publish,show_corrections_after_publish=excluded.show_corrections_after_publish,integrity_settings=excluded.integrity_settings,updated_at=now()
 where private.can_manage_written_exam_classes(v_class_ids);
 delete from public.written_exam_classes where exam_id=v_exam_id;
 for v_class_id in select unnest(v_class_ids) loop
   insert into public.written_exam_classes(exam_id,class_id) values(v_exam_id,v_class_id);
 end loop;

 select id,version_number into v_version_id,v_version_no
 from public.written_exam_versions
 where exam_id=v_exam_id
 order by case when status='draft' then 0 when status='published' then 1 else 2 end,
          version_number desc
 limit 1 for update;
 if v_version_id is null then
   v_version_no:=1;
   insert into public.written_exam_versions(exam_id,version_number,status)
   values(v_exam_id,v_version_no,'draft') returning id into v_version_id;
 else
   update public.written_exam_versions
   set status='draft',published_at=null,locked_at=null
   where id=v_version_id;
   delete from public.written_exam_sections where version_id=v_version_id;
 end if;

 for v_section in select value from jsonb_array_elements(p_definition->'sections') loop
   insert into public.written_exam_sections(version_id,section_key,title,instructions,category,max_points,position,shuffle,fixed_position,support_text,support_url,group_name)
   values(v_version_id,coalesce(v_section->>'id',gen_random_uuid()::text),btrim(v_section->>'title'),coalesce(v_section->>'instructions',''),nullif(v_section->>'category',''),coalesce((v_section->>'points')::numeric,0),v_section_position,coalesce((v_section->>'shuffle')::boolean,true),coalesce((v_section->>'fixed_position')::boolean,false),nullif(v_section->>'support_text',''),nullif(v_section->>'support_url',''),nullif(v_section->>'group_name',''))
   returning id into v_section_id;
   v_question_position:=0;
   for v_question in select value from jsonb_array_elements(coalesce(v_section->'questions','[]'::jsonb)) loop
     if nullif(btrim(v_question->>'prompt'),'') is null then raise exception 'Une question ne possède pas d’énoncé.'; end if;
     if coalesce((v_question->>'points')::numeric,0) <= 0 then raise exception 'Barème de question invalide.'; end if;
     if v_question ? 'blank_count' and (case when jsonb_typeof(v_question->'blank_count')='number' then (v_question->>'blank_count')::numeric<1 or (v_question->>'blank_count')::numeric<>trunc((v_question->>'blank_count')::numeric) else true end) then
       raise exception 'Le nombre de trous doit être un entier positif.';
     end if;
     v_key := coalesce(v_question->'answer_key',jsonb_strip_nulls(jsonb_build_object('correctOptionId',v_question->'correctOptionId','acceptedAnswers',v_question->'acceptedAnswers','correctOrder',v_question->'correctOrder','answers',v_question->'answers','correct_answer',v_question->'correct_answer')));
     if jsonb_typeof(v_key)<>'object' then raise exception 'La clé de correction doit être un objet JSON.'; end if;
     v_public := jsonb_strip_nulls(jsonb_build_object(
       'type',v_question->>'type',
       'blank_count',case when jsonb_typeof(v_question->'blank_count')='number' then (v_question->>'blank_count')::integer else null end,
       'shuffle_options',coalesce((v_question->>'shuffle_options')::boolean,true),
       'verbes_trous',case when v_question->>'type'='verbes_trous' then jsonb_build_object(
         'titre',coalesce(v_question->'verbes_trous'->>'titre',''),
         'consigne',coalesce(v_question->'verbes_trous'->>'consigne',''),
         'points_par_phrase',coalesce((v_question->'verbes_trous'->>'points_par_phrase')::integer,3),
         'banque',case when jsonb_typeof(v_question->'verbes_trous'->'banque')='array' then v_question->'verbes_trous'->'banque' else '[]'::jsonb end,
         'phrases',(select coalesce(jsonb_agg(jsonb_build_object('id',p.value->'id','debut',p.value->>'debut','fin',p.value->>'fin') order by p.ordinality),'[]'::jsonb)
           from jsonb_array_elements(case when jsonb_typeof(v_question->'verbes_trous'->'phrases')='array' then v_question->'verbes_trous'->'phrases' else '[]'::jsonb end) with ordinality p(value,ordinality))
       ) else null end,
       'mots_trous',case when v_question->>'type'='mots_trous' then jsonb_build_object(
         'titre',coalesce(v_question->'mots_trous'->>'titre',''),
         'consigne',coalesce(v_question->'mots_trous'->>'consigne',''),
         'points_par_phrase',greatest(1,coalesce((v_question->'mots_trous'->>'points_par_phrase')::integer,1)),
         'banque',case when jsonb_typeof(v_question->'mots_trous'->'banque')='array' then v_question->'mots_trous'->'banque' else '[]'::jsonb end,
         'phrases',(select coalesce(jsonb_agg(jsonb_build_object('id',p.value->'id','debut',p.value->>'debut','fin',p.value->>'fin') order by p.ordinality),'[]'::jsonb)
           from jsonb_array_elements(case when jsonb_typeof(v_question->'mots_trous'->'phrases')='array' then v_question->'mots_trous'->'phrases' else '[]'::jsonb end) with ordinality p(value,ordinality))
       ) else null end,
       'options',case when v_question->>'type'='qcm' then (
         select coalesce(jsonb_agg(jsonb_build_object('id',o.value->>'id','label',o.value->>'label') order by o.ordinality),'[]'::jsonb)
         from jsonb_array_elements(case when jsonb_typeof(v_question->'options')='array' then v_question->'options' else '[]'::jsonb end) with ordinality as o(value,ordinality)
       ) else null end,
       'items',case when v_question->>'type'='reorder' then (
         select coalesce(jsonb_agg(jsonb_build_object('id',o.value->>'id','text',o.value->>'text') order by o.ordinality),'[]'::jsonb)
         from jsonb_array_elements(case when jsonb_typeof(v_question->'items')='array' then v_question->'items' else '[]'::jsonb end) with ordinality as o(value,ordinality)
       ) else null end
     ));
     insert into public.written_exam_questions(section_id,question_key,position,question_type,prompt,points,public_data,manual_review,shuffle_options,source_quiz_id,source_question_id)
     values(v_section_id,coalesce(v_question->>'id',gen_random_uuid()::text),v_question_position,v_question->>'type',btrim(v_question->>'prompt'),(v_question->>'points')::numeric,v_public,coalesce((v_question->>'manual_review')::boolean,false),coalesce((v_question->>'shuffle_options')::boolean,true),nullif(v_question->>'source_quiz_id',''),nullif(v_question->>'source_question_id',''))
     returning id into v_question_id;
     if v_key='{}'::jsonb and coalesce((v_question->>'manual_review')::boolean,false)=false then raise exception 'Clé de correction manquante pour la question %.',v_question->>'prompt'; end if;
     insert into public.written_exam_answer_keys(question_id,answer_key,explanation) values(v_question_id,v_key,nullif(v_question->>'explanation',''));
     v_raw := v_raw + (v_question->>'points')::numeric;
     v_question_position:=v_question_position+1;
   end loop;
   v_section_position:=v_section_position+1;
 end loop;
 update public.written_exam_versions set raw_max=v_raw,
 title=btrim(p_definition->>'title'),description=coalesce(p_definition->>'description',''),level=nullif(p_definition->>'level',''),target_language=coalesce(p_definition->>'target_language','it'),instruction_language=coalesce(p_definition->>'instruction_language','fr'),
 duration_minutes=(p_definition->>'duration_minutes')::integer,
 display_scale=nullif(p_definition->>'display_scale','')::numeric,
 opens_at=nullif(p_definition->>'opens_at','')::timestamptz,
 closes_at=nullif(p_definition->>'closes_at','')::timestamptz,
 shuffle_sections=coalesce((p_definition->>'shuffle_sections')::boolean,true),
 shuffle_questions=coalesce((p_definition->>'shuffle_questions')::boolean,true),
 shuffle_options=coalesce((p_definition->>'shuffle_options')::boolean,true),
 navigation_mode=coalesce(p_definition->>'navigation_mode','free'),
 integrity_settings=coalesce(p_definition->'integrity_settings','{}'::jsonb),
 max_attempts=coalesce((p_definition->>'max_attempts')::integer,1),
 show_score_after_publish=coalesce((p_definition->>'show_score_after_publish')::boolean,true),
 show_corrections_after_publish=coalesce((p_definition->>'show_corrections_after_publish')::boolean,false)
 where id=v_version_id;
 delete from public.written_exam_version_classes where version_id=v_version_id;
 for v_class_id in select unnest(v_class_ids) loop
   insert into public.written_exam_version_classes(version_id,class_id) values(v_version_id,v_class_id);
 end loop;
 update public.written_exams set status=case when exists(select 1 from public.written_exam_versions where exam_id=v_exam_id and status='published') then status else 'draft' end where id=v_exam_id and status <> 'closed';
 return jsonb_build_object('exam_id',v_exam_id,'version_id',v_version_id,'version_number',v_version_no,'raw_max',v_raw);
end $written$;

create or replace function public.get_written_exam_definition(p_exam_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $written$
declare v_result jsonb;
begin
 if not private.can_manage_written_exam(p_exam_id) then raise exception 'Vous ne gérez pas toutes les classes de cet examen.' using errcode = '42501'; end if;
 select to_jsonb(e) || jsonb_build_object('class_ids',coalesce((select jsonb_agg(class_id) from public.written_exam_classes where exam_id=e.id),'[]'::jsonb),
 'versions',coalesce((select jsonb_agg(to_jsonb(v) order by v.version_number desc) from public.written_exam_versions v where v.exam_id=e.id),'[]'::jsonb))
 into v_result from public.written_exams e where e.id=p_exam_id;
 return v_result;
end $written$;

create or replace function public.publish_written_exam(p_exam_id uuid,p_version_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $written$
declare v_raw numeric; v_count integer; v_bad integer; v_exam public.written_exams%rowtype; v_version public.written_exam_versions%rowtype;
begin
 if not private.can_manage_written_exam(p_exam_id) or not private.can_manage_written_version(p_version_id) then raise exception 'Vous ne gérez pas toutes les classes de cet examen ou de cette version.' using errcode = '42501'; end if;
 select * into v_exam from public.written_exams where id=p_exam_id for update;
 if not found then raise exception 'Examen introuvable.'; end if;
 select * into v_version from public.written_exam_versions where id=p_version_id and exam_id=p_exam_id and status='draft' for update;
 if not found then raise exception 'Cette version brouillon ne correspond pas à cet examen.'; end if;
 if not exists(select 1 from public.written_exam_version_classes where version_id=p_version_id) then raise exception 'Associez au moins une classe à cette version.'; end if;
 select coalesce(sum(q.points),0),count(*),count(*) filter(where q.prompt='' or q.public_data->>'type' not in ('qcm','text','reorder','verbes_trous','mots_trous'))
 into v_raw,v_count,v_bad from public.written_exam_questions q join public.written_exam_sections s on s.id=q.section_id where s.version_id=p_version_id;
 if v_count=0 or v_bad>0 then raise exception 'L’examen contient des questions invalides ou est vide.'; end if;
 if exists(select 1 from public.written_exam_sections s where s.version_id=p_version_id and s.max_points>0 and (select coalesce(sum(q.points),0) from public.written_exam_questions q where q.section_id=s.id)>s.max_points) then raise exception 'Le total des questions dépasse le plafond d’une section.'; end if;
 if exists(select 1 from public.written_exam_questions q join public.written_exam_sections s on s.id=q.section_id join public.written_exam_answer_keys k on k.question_id=q.id where s.version_id=p_version_id and q.question_type='qcm' and not q.manual_review and not exists(select 1 from jsonb_array_elements(case when jsonb_typeof(q.public_data->'options')='array' then q.public_data->'options' else '[]'::jsonb end) o where o->>'id'=k.answer_key->>'correctOptionId')) then raise exception 'Un QCM possède une clé qui ne correspond à aucune option.'; end if;

 if exists(select 1 from public.written_exam_questions q join public.written_exam_sections s on s.id=q.section_id where s.version_id=p_version_id and q.question_type='qcm' and (
   (case when jsonb_typeof(q.public_data->'options')='array' then jsonb_array_length(q.public_data->'options') else 0 end)<2
   or exists(select 1 from jsonb_array_elements(case when jsonb_typeof(q.public_data->'options')='array' then q.public_data->'options' else '[]'::jsonb end) o where nullif(btrim(o->>'id'),'') is null or nullif(btrim(o->>'label'),'') is null)
   or (select count(distinct o->>'id') from jsonb_array_elements(case when jsonb_typeof(q.public_data->'options')='array' then q.public_data->'options' else '[]'::jsonb end) o)<>(case when jsonb_typeof(q.public_data->'options')='array' then jsonb_array_length(q.public_data->'options') else 0 end)
 )) then raise exception 'Chaque option QCM doit avoir un identifiant et un libellé uniques.'; end if;
 if exists(select 1 from public.written_exam_questions q join public.written_exam_sections s on s.id=q.section_id where s.version_id=p_version_id and q.question_type='reorder' and (
   (case when jsonb_typeof(q.public_data->'items')='array' then jsonb_array_length(q.public_data->'items') else 0 end)<2
   or exists(select 1 from jsonb_array_elements(case when jsonb_typeof(q.public_data->'items')='array' then q.public_data->'items' else '[]'::jsonb end) o where nullif(btrim(o->>'id'),'') is null or nullif(btrim(o->>'text'),'') is null)
   or (select count(distinct o->>'id') from jsonb_array_elements(case when jsonb_typeof(q.public_data->'items')='array' then q.public_data->'items' else '[]'::jsonb end) o)<>(case when jsonb_typeof(q.public_data->'items')='array' then jsonb_array_length(q.public_data->'items') else 0 end)
 )) then raise exception 'Chaque élément à réordonner doit avoir un identifiant et un texte uniques.'; end if;
 if exists(select 1 from public.written_exam_questions q join public.written_exam_sections s on s.id=q.section_id join public.written_exam_answer_keys k on k.question_id=q.id where s.version_id=p_version_id and q.question_type='reorder' and not q.manual_review and (case when jsonb_typeof(k.answer_key->'correctOrder')='array' then jsonb_array_length(k.answer_key->'correctOrder') else -1 end)<>(case when jsonb_typeof(q.public_data->'items')='array' then jsonb_array_length(q.public_data->'items') else 0 end)) then raise exception 'Une question de réordonnement possède un ordre incomplet.'; end if;
 if exists(select 1 from public.written_exam_questions q join public.written_exam_sections s on s.id=q.section_id join public.written_exam_answer_keys k on k.question_id=q.id where s.version_id=p_version_id and q.question_type='text' and not q.manual_review and not (
   (case when jsonb_typeof(k.answer_key->'acceptedAnswers')='array' then jsonb_array_length(k.answer_key->'acceptedAnswers')>0 else false end) or
   (case when jsonb_typeof(k.answer_key->'answers')='array' then jsonb_array_length(k.answer_key->'answers')>0 else false end)
 )) then raise exception 'Une question texte ne possède aucune réponse acceptée.'; end if;
 if exists(select 1 from public.written_exam_questions q join public.written_exam_sections s on s.id=q.section_id join public.written_exam_answer_keys k on k.question_id=q.id where s.version_id=p_version_id and q.question_type='text' and not q.manual_review and (
   (k.answer_key ? 'acceptedAnswers' and (
     jsonb_typeof(k.answer_key->'acceptedAnswers')<>'array'
     or exists(select 1 from jsonb_array_elements(case when jsonb_typeof(k.answer_key->'acceptedAnswers')='array' then k.answer_key->'acceptedAnswers' else '[]'::jsonb end) a where jsonb_typeof(a)<>'string' or nullif(btrim(a#>>'{}'),'') is null)
   ))
   or (k.answer_key ? 'answers' and (
     jsonb_typeof(k.answer_key->'answers')<>'array'
     or (case when jsonb_typeof(k.answer_key->'answers')='array' then jsonb_array_length(k.answer_key->'answers') else 0 end)=0
     or (case when jsonb_typeof(q.public_data->'blank_count')='number' then (q.public_data->>'blank_count')::integer else 1 end)<>(case when jsonb_typeof(k.answer_key->'answers')='array' then jsonb_array_length(k.answer_key->'answers') else 0 end)
     or exists(select 1 from jsonb_array_elements(case when jsonb_typeof(k.answer_key->'answers')='array' then k.answer_key->'answers' else '[]'::jsonb end) blank where jsonb_typeof(blank)<>'array' or (case when jsonb_typeof(blank)='array' then jsonb_array_length(blank)=0 else true end) or exists(select 1 from jsonb_array_elements(case when jsonb_typeof(blank)='array' then blank else '[]'::jsonb end) variant where jsonb_typeof(variant)<>'string' or nullif(btrim(variant#>>'{}'),'') is null))
   ))
 )) then raise exception 'Les réponses acceptées ou variantes de trous sont invalides.'; end if;
 if exists(select 1 from public.written_exam_questions q join public.written_exam_sections s on s.id=q.section_id join public.written_exam_answer_keys k on k.question_id=q.id where s.version_id=p_version_id and q.question_type='reorder' and not q.manual_review and (
   (case when jsonb_typeof(k.answer_key->'correctOrder')='array' then jsonb_array_length(k.answer_key->'correctOrder') else -1 end)<>(case when jsonb_typeof(q.public_data->'items')='array' then jsonb_array_length(q.public_data->'items') else 0 end) or
   exists(select 1 from jsonb_array_elements_text(case when jsonb_typeof(k.answer_key->'correctOrder')='array' then k.answer_key->'correctOrder' else '[]'::jsonb end) as correct_id(value) where not exists(select 1 from jsonb_array_elements(case when jsonb_typeof(q.public_data->'items')='array' then q.public_data->'items' else '[]'::jsonb end) as item(value) where item.value->>'id'=correct_id.value)) or
   exists(select 1 from jsonb_array_elements(case when jsonb_typeof(q.public_data->'items')='array' then q.public_data->'items' else '[]'::jsonb end) as item(value) where not exists(select 1 from jsonb_array_elements_text(case when jsonb_typeof(k.answer_key->'correctOrder')='array' then k.answer_key->'correctOrder' else '[]'::jsonb end) as correct_id(value) where correct_id.value=item.value->>'id'))
 )) then raise exception 'Une question de réordonnement possède un ordre invalide.'; end if;
 if exists(select 1 from public.written_exam_sections where version_id=p_version_id and support_url is not null and support_url !~* '^https?://') then raise exception 'Les documents supports doivent utiliser une URL HTTP ou HTTPS.'; end if;
 if v_raw<=0 then raise exception 'Le barème doit être supérieur à zéro.'; end if;
 if v_exam.opens_at is not null and v_exam.closes_at is not null and v_exam.closes_at<=v_exam.opens_at then raise exception 'La date de fermeture doit suivre la date d’ouverture.'; end if;
 if exists(select 1 from public.written_exam_questions q join public.written_exam_sections s on s.id=q.section_id join public.written_exam_answer_keys k on k.question_id=q.id where s.version_id=p_version_id and q.question_type='qcm' and (case when jsonb_typeof(q.public_data->'options')='array' then jsonb_array_length(q.public_data->'options') else 0 end)<2) then raise exception 'Un QCM doit proposer au moins deux options.'; end if;
 if exists(select 1 from public.written_exam_questions q join public.written_exam_sections s on s.id=q.section_id join public.written_exam_answer_keys k on k.question_id=q.id where s.version_id=p_version_id and q.question_type='text' and not q.manual_review and not (k.answer_key ? 'acceptedAnswers' or k.answer_key ? 'answers')) then raise exception 'Une question texte doit posséder une réponse attendue ou être corrigée manuellement.'; end if;
 if exists(select 1 from public.written_exam_questions q join public.written_exam_sections s on s.id=q.section_id join public.written_exam_answer_keys k on k.question_id=q.id where s.version_id=p_version_id and q.question_type='reorder' and (case when jsonb_typeof(q.public_data->'items')='array' then jsonb_array_length(q.public_data->'items') else 0 end)<2) then raise exception 'Une question de réordonnement doit contenir au moins deux éléments.'; end if;
 if exists(select 1 from public.written_exam_questions q join public.written_exam_sections s on s.id=q.section_id left join public.written_exam_answer_keys k on k.question_id=q.id where s.version_id=p_version_id and k.question_id is null) then raise exception 'Clé de correction manquante.'; end if;
 update public.written_exam_versions set status='published',published_at=now(),raw_max=v_raw where id=p_version_id and exam_id=p_exam_id and status='draft';
 if not found then raise exception 'Version non modifiable ou introuvable.'; end if;
 update public.written_exams set title=v_version.title,description=v_version.description,level=v_version.level,target_language=v_version.target_language,instruction_language=v_version.instruction_language,duration_minutes=v_version.duration_minutes,opens_at=v_version.opens_at,closes_at=v_version.closes_at,display_scale=v_version.display_scale,max_attempts=v_version.max_attempts,shuffle_sections=v_version.shuffle_sections,shuffle_questions=v_version.shuffle_questions,shuffle_options=v_version.shuffle_options,navigation_mode=v_version.navigation_mode,show_score_after_publish=v_version.show_score_after_publish,show_corrections_after_publish=v_version.show_corrections_after_publish,integrity_settings=v_version.integrity_settings,status=case when v_version.opens_at is not null and v_version.opens_at>now() then 'scheduled' else 'published' end,updated_at=now() where id=p_exam_id;
 return jsonb_build_object('published',true,'raw_max',v_raw,'version_id',p_version_id);
end $written$;

create or replace function public.save_written_exam_question_time_limits(
  p_version_id uuid,
  p_time_limits jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $written$
declare
  v_entry record;
  v_seconds integer;
  v_updated integer;
  v_question_count integer;
begin
  if not private.can_manage_written_version(p_version_id) then
    raise exception 'Vous ne gérez pas toutes les classes de cette version.' using errcode = '42501';
  end if;
  if jsonb_typeof(coalesce(p_time_limits, '{}'::jsonb)) <> 'object' then
    raise exception 'Format des limites de temps invalide.';
  end if;
  if not exists (
    select 1 from public.written_exam_versions
    where id = p_version_id and status = 'draft'
  ) then
    raise exception 'Les limites de temps ne peuvent être modifiées que sur un brouillon.';
  end if;

  for v_entry in select key, value from jsonb_each(coalesce(p_time_limits, '{}'::jsonb))
  loop
    v_seconds := (v_entry.value #>> '{}')::integer;
    if v_seconds < 1 or v_seconds > 3600 then
      raise exception 'Chaque question doit avoir une limite entre 1 et 3600 secondes.';
    end if;

    update public.written_exam_questions q
    set public_data = coalesce(q.public_data, '{}'::jsonb)
      || jsonb_build_object('time_limit_seconds', v_seconds)
    from public.written_exam_sections s
    where q.section_id = s.id
      and s.version_id = p_version_id
      and q.question_key = v_entry.key;
    get diagnostics v_updated = row_count;
    if v_updated <> 1 then
      raise exception 'Question introuvable pour la limite de temps : %.', v_entry.key;
    end if;
  end loop;

  select count(*)::integer
  into v_question_count
  from jsonb_object_keys(coalesce(p_time_limits, '{}'::jsonb));

  return jsonb_build_object(
    'saved', true,
    'questions_updated', v_question_count
  );
end
$written$;

revoke all on function public.save_written_exam_question_time_limits(uuid,jsonb) from public;
grant execute on function public.save_written_exam_question_time_limits(uuid,jsonb) to authenticated;

notify pgrst, 'reload schema';

create or replace function public.set_written_exam_expression_writing_max_points(
  p_version_id uuid,
  p_max_points numeric
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $written$
declare
  v_version public.written_exam_versions%rowtype;
begin
  if not private.can_manage_written_version(p_version_id) then
    raise exception 'Vous ne gérez pas toutes les classes de cette version.' using errcode = '42501';
  end if;
  if p_max_points not in (0,10,20) then
    raise exception 'La note d’expression écrite doit être désactivée, sur 10 ou sur 20.';
  end if;

  select * into v_version
  from public.written_exam_versions
  where id=p_version_id
  for update;

  if not found or v_version.status<>'draft' then
    raise exception 'Seule une version brouillon peut être configurée.';
  end if;
  if p_max_points>0 and (v_version.raw_max+p_max_points<>100 or v_version.display_scale is distinct from 100) then
    raise exception 'Pour obtenir une note sur 100, les questions ( % points) et l’expression écrite ( / % ) doivent totaliser 100 points et l’échelle normalisée doit être 100.',
      v_version.raw_max,p_max_points;
  end if;

  update public.written_exam_versions
  set expression_writing_max_points=p_max_points
  where id=p_version_id;

  return jsonb_build_object(
    'version_id',p_version_id,
    'expression_writing_max_points',p_max_points,
    'exam_total',v_version.raw_max+p_max_points
  );
end
$written$;

revoke all on function public.set_written_exam_expression_writing_max_points(uuid,numeric) from public;
grant execute on function public.set_written_exam_expression_writing_max_points(uuid,numeric) to authenticated;

-- Snapshot the expression-writing component in each attempt and include it in the
-- denominator used for the final score. This keeps published attempts immutable.

REVOKE ALL ON FUNCTION public.save_written_exam_definition(uuid,jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_written_exam_definition(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.publish_written_exam(uuid,uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.save_written_exam_question_time_limits(uuid,jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.set_written_exam_expression_writing_max_points(uuid,numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_written_exam_definition(uuid,jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_written_exam_definition(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.publish_written_exam(uuid,uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_written_exam_question_time_limits(uuid,jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_written_exam_expression_writing_max_points(uuid,numeric) TO authenticated;

NOTIFY pgrst, 'reload schema';
