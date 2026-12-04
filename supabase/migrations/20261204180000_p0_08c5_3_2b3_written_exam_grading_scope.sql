-- P0-08C.5.3.2B3: class-scoped written-exam grading and attempt administration.
-- Preserve the original grading math, integrity behavior and reset semantics.

create or replace function public.reset_written_exam_attempts(p_exam_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $written$
declare
  v_status text;
  v_title text;
  v_deleted integer := 0;
begin
  if not private.can_manage_written_exam(p_exam_id) then
    raise exception 'Accès enseignant requis.' using errcode = '42501';
  end if;

  select status, title
    into v_status, v_title
    from public.written_exams
   where id = p_exam_id
   for update;

  if not found then
    raise exception 'Sujet d’examen introuvable.';
  end if;

  if v_status not in ('closed', 'grading') then
    raise exception 'Clôturez le sujet avant de réinitialiser ses tentatives.';
  end if;

  delete from public.written_exam_attempts
   where exam_id = p_exam_id;
  get diagnostics v_deleted = row_count;

  return jsonb_build_object(
    'exam_id', p_exam_id,
    'title', v_title,
    'deleted_attempts', v_deleted
  );
end
$written$;

revoke all on function public.reset_written_exam_attempts(uuid) from public, anon;
grant execute on function public.reset_written_exam_attempts(uuid) to authenticated;

notify pgrst, 'reload schema';

create or replace function public.submit_written_exam(p_attempt_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $written$
declare
  v_student_id uuid;
  v_is_teacher boolean:=private.can_manage_written_attempt(p_attempt_id);
  v_attempt public.written_exam_attempts%rowtype;
  v_version public.written_exam_versions%rowtype;
  v_q record;
  v_answer jsonb;
  v_total numeric;
  v_score numeric:=0;
  v_needs_review boolean:=false;
  v_expired boolean;
begin
  if not v_is_teacher then
    select id into v_student_id from public.students
    where lower(email)=lower(auth.jwt()->>'email')
      and coalesce(validation_status,'approved')='approved'
    limit 1;
    select * into v_attempt from public.written_exam_attempts
    where id=p_attempt_id and student_id=v_student_id for update;
  else
    select * into v_attempt from public.written_exam_attempts
    where id=p_attempt_id for update;
  end if;

  if not found or v_attempt.status<>'in_progress' then
    raise exception 'Tentative introuvable ou déjà soumise.';
  end if;
  v_expired:=v_attempt.deadline_at<=now();
  if v_is_teacher and not v_expired then
    raise exception 'Un enseignant ne peut finaliser que les tentatives arrivées à échéance ou clôturées.';
  end if;
  if not v_is_teacher and not exists(
    select 1 from public.written_exams
    where id=v_attempt.exam_id and status in ('published','open','scheduled')
  ) then
    raise exception 'Examen clôturé.';
  end if;

  select * into v_version from public.written_exam_versions where id=v_attempt.version_id;
  delete from public.written_exam_section_results where attempt_id=p_attempt_id;

  for v_q in
    select q.id,q.section_id,q.points,q.manual_review
    from public.written_exam_questions q
    join public.written_exam_sections s on s.id=q.section_id
    where s.version_id=v_attempt.version_id
    order by s.position,q.position
  loop
    if v_q.manual_review then v_needs_review:=true; end if;
    v_answer:=v_attempt.answers->v_q.id::text;
    v_total:=public.written_exam_auto_question_score(v_q.id,v_answer);
    v_score:=v_score+v_total;

    insert into public.written_exam_section_results(attempt_id,section_id,raw_score,raw_max)
    values(p_attempt_id,v_q.section_id,v_total,v_q.points)
    on conflict(attempt_id,section_id) do update
      set raw_score=public.written_exam_section_results.raw_score+excluded.raw_score,
          raw_max=public.written_exam_section_results.raw_max+excluded.raw_max;
  end loop;

  update public.written_exam_attempts
  set status=case when v_expired then 'timed_out' when v_needs_review then 'needs_review' else 'graded' end,
      submitted_at=now(),
      auto_score=v_score,
      raw_score=v_score,
      normalized_score=case
        when raw_max>0 and v_version.display_scale is not null
        then round(v_score/raw_max*v_version.display_scale,2)
        else null
      end,
      needs_manual_review=v_needs_review,
      manual_scores='{}'::jsonb,
      updated_at=now()
  where id=p_attempt_id;

  return jsonb_build_object(
    'submitted',true,
    'needs_review',v_needs_review,
    'timed_out',v_expired,
    'automatic_score',v_score
  );
end
$written$;

-- Manual points replace the automatic proposal question by question. The stored
-- manual_score on each section is the net adjustment, making repeated grading safe.

create or replace function public.grade_written_exam_attempt(
  p_attempt_id uuid,
  p_manual_scores jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $written$
declare
  v_attempt public.written_exam_attempts%rowtype;
  v_version public.written_exam_versions%rowtype;
  v_entry record;
  v_question record;
  v_auto numeric;
  v_awarded numeric;
  v_delta numeric:=0;
  v_section_delta numeric;
begin
  if not private.can_manage_written_attempt(p_attempt_id) then
    raise exception 'Accès enseignant requis.' using errcode = '42501';
  end if;
  select * into v_attempt from public.written_exam_attempts
  where id=p_attempt_id for update;
  if not found or v_attempt.status not in ('needs_review','submitted','graded','timed_out') then
    raise exception 'Tentative non corrigeable.';
  end if;
  if jsonb_typeof(coalesce(p_manual_scores,'{}'::jsonb))<>'object' then
    raise exception 'Les notes manuelles doivent être un objet JSON.';
  end if;

  -- A teacher may adjust the awarded score for any question, without editing the
  -- student's answer. Required manual_review questions must all be confirmed.
  for v_entry in select key,value from jsonb_each(coalesce(p_manual_scores,'{}'::jsonb))
  loop
    select q.id,q.section_id,q.points
    into v_question
    from public.written_exam_questions q
    join public.written_exam_sections s on s.id=q.section_id
    where q.id::text=v_entry.key
      and s.version_id=v_attempt.version_id;
    if not found then
      raise exception 'Question non modifiable ou inconnue pour cette tentative.';
    end if;
    if jsonb_typeof(v_entry.value) not in ('number','string')
      or (v_entry.value#>>'{}')::numeric<0
      or (v_entry.value#>>'{}')::numeric>v_question.points then
      raise exception 'Note manuelle hors barème.';
    end if;
    v_auto:=public.written_exam_auto_question_score(v_question.id,v_attempt.answers->v_question.id::text);
    v_awarded:=(v_entry.value#>>'{}')::numeric;
    v_delta:=v_delta+(v_awarded-v_auto);
  end loop;

  if exists(
    select 1
    from public.written_exam_questions q
    join public.written_exam_sections s on s.id=q.section_id
    where s.version_id=v_attempt.version_id
      and q.manual_review
      and not (coalesce(p_manual_scores,'{}'::jsonb) ? q.id::text)
  ) then
    raise exception 'Confirmez la note de chaque question nécessitant une vérification manuelle.';
  end if;

  for v_question in
    select distinct q.section_id
    from public.written_exam_questions q
    join public.written_exam_sections s on s.id=q.section_id
    where s.version_id=v_attempt.version_id
      and (q.manual_review or coalesce(p_manual_scores,'{}'::jsonb) ? q.id::text)
  loop
    select coalesce(sum(
      coalesce((p_manual_scores->>q.id::text)::numeric,
        public.written_exam_auto_question_score(q.id,v_attempt.answers->q.id::text))
      - public.written_exam_auto_question_score(q.id,v_attempt.answers->q.id::text)
    ),0)
    into v_section_delta
    from public.written_exam_questions q
    join public.written_exam_sections s on s.id=q.section_id
    where s.version_id=v_attempt.version_id
      and q.section_id=v_question.section_id
      and (q.manual_review or coalesce(p_manual_scores,'{}'::jsonb) ? q.id::text);

    update public.written_exam_section_results sr
    set raw_score=sr.raw_score-sr.manual_score+v_section_delta,
        manual_score=v_section_delta
    where sr.attempt_id=p_attempt_id and sr.section_id=v_question.section_id;
  end loop;

  select * into v_version from public.written_exam_versions where id=v_attempt.version_id;
  update public.written_exam_attempts
  set manual_scores=coalesce(p_manual_scores,'{}'::jsonb),
      raw_score=auto_score+v_delta+coalesce(expression_writing_score,0),
      normalized_score=case
        when raw_max>0 and v_version.display_scale is not null
        then round((auto_score+v_delta+coalesce(expression_writing_score,0))/raw_max*v_version.display_scale,2)
        else null
      end,
      status='graded',
      needs_manual_review=false,
      updated_at=now()
  where id=p_attempt_id;

  return jsonb_build_object(
    'graded',true,
    'automatic_score',v_attempt.auto_score,
    'manual_adjustment',v_delta,
    'raw_score',case when v_attempt.integrity_failed then 0 else v_attempt.auto_score+v_delta+coalesce(v_attempt.expression_writing_score,0) end,
    'raw_max',v_attempt.raw_max
  );
end
$written$;

-- Mobile visibility changes and screenshot signals are audit-only. Browser APIs
-- cannot reliably distinguish iOS screenshots, app switching, notification shade,
-- control center, or other operating-system interruptions.

create or replace function public.grade_written_exam_expression_writing(
  p_attempt_id uuid,
  p_score numeric
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $written$
declare
  v_attempt public.written_exam_attempts%rowtype;
  v_version public.written_exam_versions%rowtype;
  v_required integer;
  v_provided integer;
  v_final numeric;
begin
  if not private.can_manage_written_attempt(p_attempt_id) then
    raise exception 'Accès enseignant requis.' using errcode = '42501';
  end if;

  select * into v_attempt from public.written_exam_attempts
  where id=p_attempt_id for update;
  if not found or v_attempt.status not in ('needs_review','submitted','graded','timed_out') then
    raise exception 'Tentative non corrigeable.';
  end if;
  if v_attempt.expression_writing_max_points not in (10,20) then
    raise exception 'Cette tentative ne comporte pas de note d’expression écrite.';
  end if;
  if p_score is null or p_score<0 or p_score>v_attempt.expression_writing_max_points then
    raise exception 'La note d’expression écrite doit être comprise entre 0 et % points.',
      v_attempt.expression_writing_max_points;
  end if;

  if exists(
    select 1
    from public.written_exam_questions q
    join public.written_exam_sections s on s.id=q.section_id
    where s.version_id=v_attempt.version_id
      and q.manual_review
      and not (coalesce(v_attempt.manual_scores,'{}'::jsonb) ? q.id::text)
  ) then
    raise exception 'Corrigez d’abord toutes les questions nécessitant une vérification manuelle.';
  end if;

  select * into v_version from public.written_exam_versions where id=v_attempt.version_id;
  v_final:=case when v_attempt.integrity_failed then 0 else coalesce(v_attempt.raw_score,v_attempt.auto_score,0)-coalesce(v_attempt.expression_writing_score,0)+p_score end;

  update public.written_exam_attempts
  set expression_writing_score=p_score,
      raw_score=v_final,
      normalized_score=case
        when raw_max>0 and v_version.display_scale is not null
        then round(v_final/raw_max*v_version.display_scale,2)
        else null
      end,
      status='graded',
      needs_manual_review=false,
      updated_at=now()
  where id=p_attempt_id;

  return jsonb_build_object(
    'graded',true,
    'expression_writing_score',p_score,
    'expression_writing_max_points',v_attempt.expression_writing_max_points,
    'raw_score',v_final,
    'raw_max',v_attempt.raw_max,
    'integrity_failed',v_attempt.integrity_failed
  );
end
$written$;

-- A confirmed integrity violation still disqualifies the exam, but does not erase
-- the separately assessed expression-writing score.

create or replace function public.publish_written_exam_results(p_exam_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $written$
declare v_attempt_id uuid;
begin
 if not private.can_manage_written_exam(p_exam_id) then raise exception 'Accès enseignant requis.' using errcode = '42501'; end if;
 for v_attempt_id in select id from public.written_exam_attempts where exam_id=p_exam_id and status='in_progress' and deadline_at<=now() loop
   perform public.submit_written_exam(v_attempt_id);
 end loop;
 if exists(select 1 from public.written_exam_attempts where exam_id=p_exam_id and (needs_manual_review=true or status='in_progress')) then raise exception 'Certaines tentatives sont encore en cours ou attendent une correction.'; end if;
 update public.written_exam_attempts set results_published=true where exam_id=p_exam_id and status in ('graded','timed_out') and raw_score is not null;
 update public.written_exams set status='results_published',updated_at=now() where id=p_exam_id;
 return jsonb_build_object('published',true);
end $written$;

create or replace function public.close_written_exam(p_exam_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $written$
declare v_attempt_id uuid;
begin
 if not private.can_manage_written_exam(p_exam_id) then raise exception 'Accès enseignant requis.' using errcode = '42501'; end if;
 update public.written_exams set status='closed',updated_at=now() where id=p_exam_id;
 if not found then raise exception 'Examen introuvable.'; end if;
 update public.written_exam_attempts set deadline_at=least(deadline_at,now()) where exam_id=p_exam_id and status='in_progress';
 for v_attempt_id in select id from public.written_exam_attempts where exam_id=p_exam_id and status='in_progress' loop
   perform public.submit_written_exam(v_attempt_id);
 end loop;
 if exists(select 1 from public.written_exam_attempts where exam_id=p_exam_id and needs_manual_review=true) then
   update public.written_exams set status='grading',updated_at=now() where id=p_exam_id;
 end if;
 return jsonb_build_object('closed',true);
end $written$;

REVOKE ALL ON FUNCTION public.reset_written_exam_attempts(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.submit_written_exam(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.grade_written_exam_attempt(uuid,jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.grade_written_exam_expression_writing(uuid,numeric) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.publish_written_exam_results(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.close_written_exam(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reset_written_exam_attempts(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.submit_written_exam(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.grade_written_exam_attempt(uuid,jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.grade_written_exam_expression_writing(uuid,numeric) TO authenticated;
GRANT EXECUTE ON FUNCTION public.publish_written_exam_results(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.close_written_exam(uuid) TO authenticated;

NOTIFY pgrst, 'reload schema';
