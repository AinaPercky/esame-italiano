-- Hard delete a written exam and all dependent records (attempts, section results,
-- integrity events, class assignments, versions, sections, questions and answer keys).
-- Access is strictly restricted to authenticated admins or teachers assigned to all
-- classes linked to the exam, matching reset_written_exam_attempts and close_written_exam.

create or replace function public.delete_written_exam(p_exam_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $written$
declare
  v_status text;
  v_title text;
  v_deleted_attempts integer := 0;
begin
  if auth.uid() is null then
    raise exception 'Authentification requise.' using errcode = '42501';
  end if;

  if p_exam_id is null then
    raise exception 'Identifiant d’examen invalide.';
  end if;

  if not private.can_manage_written_exam(p_exam_id) then
    raise exception 'Accès enseignant requis pour supprimer cet examen.' using errcode = '42501';
  end if;

  select status, title
    into v_status, v_title
    from public.written_exams
   where id = p_exam_id
   for update;

  if not found then
    raise exception 'Sujet d’examen introuvable.';
  end if;

  -- Delete attempts first so ON DELETE RESTRICT foreign keys and attempt-lock
  -- triggers on versions/sections/questions/answer keys release cleanly.
  -- section_results and integrity_events cascade from written_exam_attempts.
  delete from public.written_exam_attempts
   where exam_id = p_exam_id;
  get diagnostics v_deleted_attempts = row_count;

  -- Cascades to written_exam_classes, written_exam_versions,
  -- written_exam_version_classes, written_exam_sections,
  -- written_exam_questions and written_exam_answer_keys.
  delete from public.written_exams
   where id = p_exam_id;

  return jsonb_build_object(
    'exam_id', p_exam_id,
    'title', v_title,
    'previous_status', v_status,
    'deleted', true,
    'deleted_attempts', v_deleted_attempts
  );
end
$written$;

revoke all on function public.delete_written_exam(uuid) from public, anon;
grant execute on function public.delete_written_exam(uuid) to authenticated;

notify pgrst, 'reload schema';
