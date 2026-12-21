-- Optimise la lecture des résultats de quiz côté enseignant pour éviter
-- les timeouts (canceling statement due to statement timeout) lorsque
-- l'historique contient de nombreux snapshots JSONB volumineux.

CREATE INDEX IF NOT EXISTS idx_quiz_submissions_submitted_at
  ON public.quiz_submissions (submitted_at DESC NULLS LAST, id ASC);

CREATE OR REPLACE FUNCTION public.get_teacher_quiz_submissions_page(
  p_limit integer DEFAULT 75,
  p_offset integer DEFAULT 0
)
RETURNS SETOF public.quiz_submissions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_limit integer := GREATEST(1, LEAST(COALESCE(p_limit, 75), 250));
  v_offset integer := GREATEST(0, COALESCE(p_offset, 0));
BEGIN
  IF NOT public.quiz_is_teacher() THEN
    RAISE EXCEPTION 'Autorisation professeur requise.';
  END IF;

  RETURN QUERY
  SELECT s.*
  FROM public.quiz_submissions AS s
  ORDER BY s.submitted_at DESC NULLS LAST, s.id ASC
  LIMIT v_limit
  OFFSET v_offset;
END;
$$;

REVOKE ALL ON FUNCTION public.get_teacher_quiz_submissions_page(integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_teacher_quiz_submissions_page(integer, integer) TO authenticated;

NOTIFY pgrst, 'reload schema';
