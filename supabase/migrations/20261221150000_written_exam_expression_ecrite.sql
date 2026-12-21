-- Additive migration: native 'expression_ecrite' (long-form manual essay) question type
-- inside composite written exams alongside grammar, vocabulary, comprehension, reorder,
-- verbes_trous, and mots_trous questions.
-- Preserves all P0-08C class-scoping rules, immutable version guards, Unicode matching,
-- QCM matching, and existing exam-level expression_writing_max_points (0/10/20).

alter table public.written_exam_questions
  drop constraint if exists written_exam_questions_question_type_check;
alter table public.written_exam_questions
  add constraint written_exam_questions_question_type_check
  check (question_type in ('qcm','text','reorder','verbes_trous','mots_trous','expression_ecrite'));

-- Patch existing RPCs in-place via pg_get_functiondef so every prior migration fix
-- (P0-08C class scoping, Unicode normalization, QCM matching, mots_trous checks) stays intact.
do $migration$
declare
  v_def text;
  v_next text;
begin
  -- 1. save_written_exam_definition: force manual_review=true for expression_ecrite
  -- Use a parenthesized boolean expression (never unparenthesized CASE...END, which breaks IF...THEN parsing in PL/pgSQL).
  v_def := pg_get_functiondef('public.save_written_exam_definition(uuid,jsonb)'::regprocedure);
  v_next := v_def;
  if position($$coalesce(v_question->>'type','')='expression_ecrite'$$ in v_next) = 0 then
    v_next := replace(
      v_next,
      $$case when v_question->>'type'='expression_ecrite' then true else coalesce((v_question->>'manual_review')::boolean,false) end$$,
      $$(coalesce(v_question->>'type','')='expression_ecrite' or coalesce((v_question->>'manual_review')::boolean,false))$$
    );
    if v_next = v_def then
      v_next := replace(
        v_next,
        $$coalesce((v_question->>'manual_review')::boolean,false)$$,
        $$(coalesce(v_question->>'type','')='expression_ecrite' or coalesce((v_question->>'manual_review')::boolean,false))$$
      );
    end if;
  end if;
  if v_next <> v_def then
    execute v_next;
  end if;

  -- 2. publish_written_exam: allow 'expression_ecrite' and require manual_review=true
  v_def := pg_get_functiondef('public.publish_written_exam(uuid,uuid)'::regprocedure);
  v_next := replace(
    v_def,
    $$('qcm','text','reorder','verbes_trous','mots_trous')$$,
    $$('qcm','text','reorder','verbes_trous','mots_trous','expression_ecrite')$$
  );
  if v_next = v_def and position('expression_ecrite' in v_def) = 0 then
    raise exception 'Patch publish_written_exam question_type allowlist introuvable : arrêt sans modification.';
  end if;
  if position($$q.question_type='expression_ecrite' and not q.manual_review$$ in v_next) = 0 then
    v_next := replace(
      v_next,
      $$if exists(select 1 from public.written_exam_questions q join public.written_exam_sections s on s.id=q.section_id left join public.written_exam_answer_keys k on k.question_id=q.id where s.version_id=p_version_id and k.question_id is null) then raise exception 'Clé de correction manquante.'; end if;$$,
      $$if exists(select 1 from public.written_exam_questions q join public.written_exam_sections s on s.id=q.section_id where s.version_id=p_version_id and q.question_type='expression_ecrite' and not q.manual_review) then raise exception 'Une question d’expression écrite doit être corrigée manuellement.'; end if;
 if exists(select 1 from public.written_exam_questions q join public.written_exam_sections s on s.id=q.section_id left join public.written_exam_answer_keys k on k.question_id=q.id where s.version_id=p_version_id and k.question_id is null) then raise exception 'Clé de correction manquante.'; end if;$$
    );
  end if;
  if v_next <> v_def then
    execute v_next;
  end if;

  -- 3. written_exam_auto_question_score: never auto-grade expression_ecrite (always 0)
  v_def := pg_get_functiondef('public.written_exam_auto_question_score(uuid,jsonb)'::regprocedure);
  if position($$question_type='expression_ecrite'$$ in v_def) = 0 then
    v_next := replace(
      v_def,
      $$if v_q.question_type='qcm' then$$,
      $$if v_q.question_type='expression_ecrite' then
    return 0;
  elsif v_q.question_type='qcm' then$$
    );
    if v_next = v_def then
      raise exception 'Patch written_exam_auto_question_score introuvable : arrêt sans modification.';
    end if;
    execute v_next;
  end if;

  -- 4. advance_written_exam_question: default timer 900s for expression_ecrite
  v_def := pg_get_functiondef('public.advance_written_exam_question(uuid,text)'::regprocedure);
  v_next := replace(
    v_def,
    $$case when q.question_type in ('text','verbes_trous','mots_trous') then 32 else 17 end$$,
    $$case when q.question_type='expression_ecrite' then 900 when q.question_type in ('text','verbes_trous','mots_trous') then 32 else 17 end$$
  );
  if v_next = v_def then
    v_next := replace(
      v_def,
      $$case when q.question_type in ('text','verbes_trous') then 32 else 17 end$$,
      $$case when q.question_type='expression_ecrite' then 900 when q.question_type in ('text','verbes_trous','mots_trous') then 32 else 17 end$$
    );
  end if;
  if v_next <> v_def then
    execute v_next;
  end if;

  -- 5. submit_written_exam_with_answers: default timer 900s for expression_ecrite
  v_def := pg_get_functiondef('public.submit_written_exam_with_answers(uuid,jsonb)'::regprocedure);
  v_next := replace(
    v_def,
    $$case when q.question_type in ('text','verbes_trous','mots_trous') then 32 else 17 end$$,
    $$case when q.question_type='expression_ecrite' then 900 when q.question_type in ('text','verbes_trous','mots_trous') then 32 else 17 end$$
  );
  if v_next = v_def then
    v_next := replace(
      v_def,
      $$case when q.question_type in ('text','verbes_trous') then 32 else 17 end$$,
      $$case when q.question_type='expression_ecrite' then 900 when q.question_type in ('text','verbes_trous','mots_trous') then 32 else 17 end$$
    );
  end if;
  if v_next <> v_def then
    execute v_next;
  end if;

  -- 6. save_written_exam_question_answer (4 args): default timer 900s + grace window on timeout for expression_ecrite
  v_def := pg_get_functiondef('public.save_written_exam_question_answer(uuid,text,jsonb,boolean)'::regprocedure);
  v_next := replace(
    v_def,
    $$case when q.question_type in ('text','verbes_trous','mots_trous') then 32 else 17 end$$,
    $$case when q.question_type='expression_ecrite' then 900 when q.question_type in ('text','verbes_trous','mots_trous') then 32 else 17 end$$
  );
  if v_next = v_def then
    v_next := replace(
      v_def,
      $$case when q.question_type in ('text','verbes_trous') then 32 else 17 end$$,
      $$case when q.question_type='expression_ecrite' then 900 when q.question_type in ('text','verbes_trous','mots_trous') then 32 else 17 end$$
    );
  end if;
  -- Allow a final auto-save right as an expression_ecrite question timer rolls over.
  if position($$expression_ecrite_timeout_grace$$ in v_next) = 0 then
    v_next := replace(
      v_next,
      $$(p_advance and v_active_question_index=(v_question_index+1))$$,
      $$/* expression_ecrite_timeout_grace */
       (p_advance and v_active_question_index=(v_question_index+1))
       or (
         exists (
           select 1 from public.written_exam_questions eq
           where eq.id::text=p_question_id and eq.question_type='expression_ecrite'
         )
         and now() <= v_attempt.question_timer_started_at + make_interval(secs=>(v_question_offset+v_question_seconds+15))
       )$$
    );
  end if;
  if v_next <> v_def then
    execute v_next;
  end if;
end;
$migration$;

notify pgrst, 'reload schema';
