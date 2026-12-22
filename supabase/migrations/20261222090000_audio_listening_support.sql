-- Additive & idempotent migration: MP3 listening comprehension support
-- across Lessons, Quizzes, Exercises, and Written Exams.
-- 1. Public-read / staff-write Supabase Storage bucket 'learning-audio' (MP3 only, 20 Mo max).
-- 2. Optional support_audio_url, support_audio_title, support_audio_max_plays columns
--    on public.written_exam_sections.
-- 3. In-place patches to written exam RPCs via pg_get_functiondef so all prior P0-08C
--    security checks, timers, expression_ecrite, and mots_trous rules stay intact.
-- Note: Quizzes and Exercises store audio metadata inside existing JSONB questions arrays,
-- which quiz_sanitize_questions(), exercise_sanitize_question_for_batch(), and
-- exercise_question_for_student() already preserve automatically.

-- 1. Storage bucket for MP3 listening tracks
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'learning-audio',
  'learning-audio',
  true,
  20971520,
  ARRAY['audio/mpeg', 'audio/mp3']
)
ON CONFLICT (id) DO UPDATE SET
  public = true,
  file_size_limit = 20971520,
  allowed_mime_types = ARRAY['audio/mpeg', 'audio/mp3'];

DROP POLICY IF EXISTS "Public read learning audio" ON storage.objects;
CREATE POLICY "Public read learning audio"
  ON storage.objects
  FOR SELECT
  TO anon, authenticated
  USING (bucket_id = 'learning-audio');

DROP POLICY IF EXISTS "Teacher manage learning audio" ON storage.objects;
CREATE POLICY "Teacher manage learning audio"
  ON storage.objects
  FOR ALL
  TO authenticated
  USING (
    bucket_id = 'learning-audio'
    AND (
      lower(coalesce(auth.jwt() ->> 'email', '')) = 'ainapercky@gmail.com'
      OR (
        to_regprocedure('private.is_staff()') IS NOT NULL
        AND private.is_staff()
      )
    )
  )
  WITH CHECK (
    bucket_id = 'learning-audio'
    AND (
      lower(coalesce(auth.jwt() ->> 'email', '')) = 'ainapercky@gmail.com'
      OR (
        to_regprocedure('private.is_staff()') IS NOT NULL
        AND private.is_staff()
      )
    )
  );

-- 2. Optional section-level listening audio columns on written_exam_sections
ALTER TABLE public.written_exam_sections
  ADD COLUMN IF NOT EXISTS support_audio_url TEXT,
  ADD COLUMN IF NOT EXISTS support_audio_title TEXT,
  ADD COLUMN IF NOT EXISTS support_audio_max_plays INTEGER,
  ADD COLUMN IF NOT EXISTS support_audio_time_limit_seconds INTEGER;

ALTER TABLE public.written_exam_sections
  DROP CONSTRAINT IF EXISTS written_exam_sections_support_audio_url_check;
ALTER TABLE public.written_exam_sections
  ADD CONSTRAINT written_exam_sections_support_audio_url_check
  CHECK (support_audio_url IS NULL OR support_audio_url ~* '^https?://');

ALTER TABLE public.written_exam_sections
  DROP CONSTRAINT IF EXISTS written_exam_sections_support_audio_max_plays_check;
ALTER TABLE public.written_exam_sections
  ADD CONSTRAINT written_exam_sections_support_audio_max_plays_check
  CHECK (support_audio_max_plays IS NULL OR (support_audio_max_plays >= 1 AND support_audio_max_plays <= 20));

ALTER TABLE public.written_exam_sections
  DROP CONSTRAINT IF EXISTS written_exam_sections_support_audio_time_limit_check;
ALTER TABLE public.written_exam_sections
  ADD CONSTRAINT written_exam_sections_support_audio_time_limit_check
  CHECK (support_audio_time_limit_seconds IS NULL OR (support_audio_time_limit_seconds >= 10 AND support_audio_time_limit_seconds <= 7200));

-- 3. Patch written exam RPCs in-place (idempotent, preserves all previous logic)
DO $migration$
DECLARE
  v_def text;
  v_next text;
BEGIN
  -- 3a. save_written_exam_definition: persist section audio columns and optional per-question audio fields
  v_def := pg_get_functiondef('public.save_written_exam_definition(uuid,jsonb)'::regprocedure);
  v_next := v_def;

  IF position('support_audio_url' in v_next) = 0 THEN
    v_next := replace(
      v_next,
      'insert into public.written_exam_sections(version_id,section_key,title,instructions,category,max_points,position,shuffle,fixed_position,support_text,support_url,group_name)',
      'insert into public.written_exam_sections(version_id,section_key,title,instructions,category,max_points,position,shuffle,fixed_position,support_text,support_url,support_audio_url,support_audio_title,support_audio_max_plays,support_audio_time_limit_seconds,group_name)'
    );
    v_next := replace(
      v_next,
      $$nullif(v_section->>'support_url',''),nullif(v_section->>'group_name','')$$,
      $$nullif(v_section->>'support_url',''),nullif(v_section->>'support_audio_url',''),nullif(v_section->>'support_audio_title',''),case when (v_section->>'support_audio_max_plays') ~ '^[0-9]+$' then greatest(1, least(20, (v_section->>'support_audio_max_plays')::integer)) else null end,case when (v_section->>'support_audio_time_limit_seconds') ~ '^[0-9]+$' then greatest(10, least(7200, (v_section->>'support_audio_time_limit_seconds')::integer)) else null end,nullif(v_section->>'group_name','')$$
    );
  ELSIF position('support_audio_time_limit_seconds' in v_next) = 0 THEN
    v_next := replace(
      v_next,
      'support_audio_url,support_audio_title,support_audio_max_plays,group_name',
      'support_audio_url,support_audio_title,support_audio_max_plays,support_audio_time_limit_seconds,group_name'
    );
    v_next := replace(
      v_next,
      $$case when (v_section->>'support_audio_max_plays') ~ '^[0-9]+$' then greatest(1, least(20, (v_section->>'support_audio_max_plays')::integer)) else null end,nullif(v_section->>'group_name','')$$,
      $$case when (v_section->>'support_audio_max_plays') ~ '^[0-9]+$' then greatest(1, least(20, (v_section->>'support_audio_max_plays')::integer)) else null end,case when (v_section->>'support_audio_time_limit_seconds') ~ '^[0-9]+$' then greatest(10, least(7200, (v_section->>'support_audio_time_limit_seconds')::integer)) else null end,nullif(v_section->>'group_name','')$$
    );
  END IF;

  IF position($$'audio_url',$$ in v_next) = 0 THEN
    v_next := replace(
      v_next,
      $$'shuffle_options',coalesce((v_question->>'shuffle_options')::boolean,true),$$,
      $$'shuffle_options',coalesce((v_question->>'shuffle_options')::boolean,true),
        'audio_url',nullif(v_question->>'audio_url',''),
        'audio_title',nullif(v_question->>'audio_title',''),
        'audio_max_plays',case when (v_question->>'audio_max_plays') ~ '^[0-9]+$' then greatest(1, least(20, (v_question->>'audio_max_plays')::integer)) else null end,$$
    );
  END IF;

  IF v_next <> v_def THEN
    EXECUTE v_next;
  END IF;

  -- 3b. start_written_exam: expose section audio columns to students
  v_def := pg_get_functiondef('public.start_written_exam(uuid)'::regprocedure);
  v_next := v_def;
  IF position('support_audio_url' in v_next) = 0 THEN
    v_next := replace(
      v_next,
      $$'support_url',s.support_url,'group_name',s.group_name$$,
      $$'support_url',s.support_url,'support_audio_url',s.support_audio_url,'support_audio_title',s.support_audio_title,'support_audio_max_plays',s.support_audio_max_plays,'support_audio_time_limit_seconds',s.support_audio_time_limit_seconds,'group_name',s.group_name$$
    );
  ELSIF position('support_audio_time_limit_seconds' in v_next) = 0 THEN
    v_next := replace(
      v_next,
      $$'support_audio_max_plays',s.support_audio_max_plays,'group_name',s.group_name$$,
      $$'support_audio_max_plays',s.support_audio_max_plays,'support_audio_time_limit_seconds',s.support_audio_time_limit_seconds,'group_name',s.group_name$$
    );
  END IF;
  IF v_next <> v_def THEN
    EXECUTE v_next;
  END IF;

  -- 3c. list_available_written_exams: expose section audio columns in exam metadata
  IF to_regprocedure('public.list_available_written_exams()') IS NOT NULL THEN
    v_def := pg_get_functiondef('public.list_available_written_exams()'::regprocedure);
    v_next := v_def;
    IF position('support_audio_url' in v_next) = 0 THEN
      v_next := replace(
        v_next,
        $$'support_url',s.support_url$$,
        $$'support_url',s.support_url,'support_audio_url',s.support_audio_url,'support_audio_title',s.support_audio_title,'support_audio_max_plays',s.support_audio_max_plays,'support_audio_time_limit_seconds',s.support_audio_time_limit_seconds$$
      );
    ELSIF position('support_audio_time_limit_seconds' in v_next) = 0 THEN
      v_next := replace(
        v_next,
        $$'support_audio_max_plays',s.support_audio_max_plays$$,
        $$'support_audio_max_plays',s.support_audio_max_plays,'support_audio_time_limit_seconds',s.support_audio_time_limit_seconds$$
      );
    END IF;
    IF v_next <> v_def THEN
      EXECUTE v_next;
    END IF;
  END IF;

  -- 3d. get_student_written_exam_copy: expose section audio columns in published copy
  IF to_regprocedure('public.get_student_written_exam_copy(uuid)') IS NOT NULL THEN
    v_def := pg_get_functiondef('public.get_student_written_exam_copy(uuid)'::regprocedure);
    v_next := v_def;
    IF position('support_audio_url' in v_next) = 0 THEN
      v_next := replace(
        v_next,
        $$'support_url',s.support_url$$,
        $$'support_url',s.support_url,'support_audio_url',s.support_audio_url,'support_audio_title',s.support_audio_title,'support_audio_max_plays',s.support_audio_max_plays,'support_audio_time_limit_seconds',s.support_audio_time_limit_seconds$$
      );
    ELSIF position('support_audio_time_limit_seconds' in v_next) = 0 THEN
      v_next := replace(
        v_next,
        $$'support_audio_max_plays',s.support_audio_max_plays$$,
        $$'support_audio_max_plays',s.support_audio_max_plays,'support_audio_time_limit_seconds',s.support_audio_time_limit_seconds$$
      );
    END IF;
    IF v_next <> v_def THEN
      EXECUTE v_next;
    END IF;
  END IF;

  -- 3e. publish_written_exam: verify support_audio_url uses HTTP/HTTPS
  v_def := pg_get_functiondef('public.publish_written_exam(uuid,uuid)'::regprocedure);
  v_next := v_def;
  IF position('support_audio_url' in v_next) = 0 THEN
    v_next := replace(
      v_next,
      $$if exists(select 1 from public.written_exam_sections where version_id=p_version_id and support_url is not null and support_url !~* '^https?://') then raise exception 'Les documents supports doivent utiliser une URL HTTP ou HTTPS.'; end if;$$,
      $$if exists(select 1 from public.written_exam_sections where version_id=p_version_id and support_url is not null and support_url !~* '^https?://') then raise exception 'Les documents supports doivent utiliser une URL HTTP ou HTTPS.'; end if;
  if exists(select 1 from public.written_exam_sections where version_id=p_version_id and support_audio_url is not null and support_audio_url !~* '^https?://') then raise exception 'Les fichiers audio supports doivent utiliser une URL HTTP ou HTTPS.'; end if;$$
    );
  END IF;
  IF v_next <> v_def THEN
    EXECUTE v_next;
  END IF;
END;
$migration$;

NOTIFY pgrst, 'reload schema';
