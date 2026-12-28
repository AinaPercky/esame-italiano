-- Align grouped written-exam timing between the student UI and the authoritative server timer.
-- The function name is retained for compatibility; grouped reading and gap sections
-- use the same shared section window as grouped listening sections.
CREATE OR REPLACE FUNCTION public.written_exam_question_windows(p_attempt_id uuid)
RETURNS TABLE(
  question_id text,
  question_type text,
  question_index integer,
  section_id uuid,
  is_grouped_audio boolean,
  seconds integer,
  offset_seconds integer,
  section_start_offset integer,
  section_end_offset integer
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
  WITH base AS (
    SELECT
      q.id::text AS question_id,
      q.question_type,
      (row_number() OVER (ORDER BY sec.section_ord, oq.question_ord) - 1)::integer AS question_index,
      s.id AS section_id,
      (
        count(*) OVER (PARTITION BY s.id) >= 2
        AND (
          nullif(btrim(coalesce(s.support_audio_url, '')), '') IS NOT NULL
          OR coalesce(s.support_url, '') ~* '([.]mp3($|[?#])|/storage/v1/object/public/learning-audio/)'
          OR nullif(btrim(coalesce(s.support_text, '')), '') IS NOT NULL
          OR bool_and(q.question_type IN ('verbes_trous', 'mots_trous')) OVER (PARTITION BY s.id)
        )
      ) AS is_grouped_audio,
      coalesce(
        nullif(q.public_data ->> 'time_limit_seconds', '')::integer,
        CASE
          WHEN q.question_type = 'expression_ecrite' THEN 900
          WHEN q.question_type IN ('text', 'verbes_trous', 'mots_trous') THEN 32
          ELSE 17
        END
      )::integer AS base_seconds,
      coalesce(s.support_audio_time_limit_seconds, 0)::integer AS section_audio_limit,
      row_number() OVER (PARTITION BY s.id ORDER BY oq.question_ord DESC) AS rev_in_section
    FROM public.written_exam_attempts a
    CROSS JOIN LATERAL jsonb_array_elements_text(a.order_manifest -> 'sections')
      WITH ORDINALITY AS sec(section_id, section_ord)
    CROSS JOIN LATERAL jsonb_array_elements_text(a.order_manifest -> 'questions' -> (sec.section_id))
      WITH ORDINALITY AS oq(question_id, question_ord)
    JOIN public.written_exam_questions q ON q.id::text = oq.question_id
    JOIN public.written_exam_sections s ON s.id = q.section_id
    WHERE a.id = p_attempt_id
  ),
  with_section_sum AS (
    SELECT
      b.*,
      sum(b.base_seconds) OVER (PARTITION BY b.section_id)::integer AS section_base_sum,
      count(*) OVER (PARTITION BY b.section_id)::integer AS section_question_count
    FROM base b
  ),
  with_target AS (
    SELECT
      w.*,
      CASE
        WHEN w.is_grouped_audio AND w.section_audio_limit > 0
          THEN greatest(w.section_audio_limit, w.section_question_count)
        ELSE w.section_base_sum
      END::integer AS section_target_seconds
    FROM with_section_sum w
  ),
  with_scaled_floor AS (
    SELECT
      t.*,
      floor(
        (t.section_target_seconds - t.section_question_count)::numeric
        * t.base_seconds / nullif(t.section_base_sum, 0)
      )::integer AS scaled_floor_seconds
    FROM with_target t
  ),
  with_scaled_sum AS (
    SELECT
      f.*,
      sum(1 + f.scaled_floor_seconds) OVER (PARTITION BY f.section_id)::integer AS scaled_section_sum
    FROM with_scaled_floor f
  ),
  adjusted AS (
    SELECT
      w.question_id,
      w.question_type,
      w.question_index,
      w.section_id,
      w.is_grouped_audio,
      CASE
        WHEN NOT w.is_grouped_audio OR w.section_audio_limit <= 0
          OR w.section_target_seconds >= w.section_base_sum
        THEN (
          w.base_seconds
          + CASE
              WHEN w.is_grouped_audio AND w.rev_in_section = 1
                THEN w.section_target_seconds - w.section_base_sum
              ELSE 0
            END
        )::integer
        ELSE (
          1 + w.scaled_floor_seconds
          + CASE
              WHEN w.rev_in_section = 1
                THEN w.section_target_seconds - w.scaled_section_sum
              ELSE 0
            END
        )::integer
      END AS seconds
    FROM with_scaled_sum w
  ),
  with_offsets AS (
    SELECT
      a.question_id,
      a.question_type,
      a.question_index,
      a.section_id,
      a.is_grouped_audio,
      a.seconds,
      coalesce(
        sum(a.seconds) OVER (ORDER BY a.question_index ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING),
        0
      )::integer AS offset_seconds
    FROM adjusted a
  )
  SELECT
    o.question_id,
    o.question_type,
    o.question_index,
    o.section_id,
    o.is_grouped_audio,
    o.seconds,
    o.offset_seconds,
    min(o.offset_seconds) OVER (PARTITION BY o.section_id)::integer AS section_start_offset,
    max(o.offset_seconds + o.seconds) OVER (PARTITION BY o.section_id)::integer AS section_end_offset
  FROM with_offsets o
  ORDER BY o.question_index;
$function$;

-- CREATE OR REPLACE preserves the existing function owner and grants.
NOTIFY pgrst, 'reload schema';
