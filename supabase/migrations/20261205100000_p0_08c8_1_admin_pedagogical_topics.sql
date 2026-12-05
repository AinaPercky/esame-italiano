-- P0-08C.8.1: administrator-managed pedagogical topics.
-- Topic codes and scope are immutable after creation; labels can be corrected.
-- Existing resources and their topic references are never deleted or reassigned.

CREATE OR REPLACE FUNCTION public.admin_save_pedagogical_topic(
  p_topic_id uuid,
  p_language_code text,
  p_domain_code text,
  p_topic_code text,
  p_label text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_id uuid;
  v_language text := lower(btrim(coalesce(p_language_code, '')));
  v_domain text := upper(btrim(coalesce(p_domain_code, '')));
  v_code text := upper(btrim(coalesce(p_topic_code, '')));
  v_label text := btrim(coalesce(p_label, ''));
BEGIN
  IF auth.uid() IS NULL OR NOT private.is_admin() THEN
    RAISE EXCEPTION 'Gestion des thèmes réservée à l’administrateur.' USING ERRCODE = '42501';
  END IF;

  IF v_language !~ '^[a-z]{2}$'
     OR v_domain !~ '^[A-Z]{3,6}$'
     OR v_code !~ '^[A-Z0-9]{2,16}$'
     OR v_label = '' OR length(v_label) > 120 THEN
    RAISE EXCEPTION 'Langue, domaine, code ou libellé de thème invalide.' USING ERRCODE = '22023';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.pedagogical_languages l
    WHERE l.code = v_language AND l.is_active
  ) OR NOT EXISTS (
    SELECT 1 FROM public.pedagogical_domains d
    WHERE d.code = v_domain AND d.is_active
  ) THEN
    RAISE EXCEPTION 'La langue et le domaine doivent être actifs.' USING ERRCODE = '22023';
  END IF;

  IF p_topic_id IS NULL THEN
    INSERT INTO public.pedagogical_topics(language_code, domain_code, topic_code, label)
    VALUES (v_language, v_domain, v_code, v_label)
    RETURNING id INTO v_id;
  ELSE
    UPDATE public.pedagogical_topics t
    SET label = v_label
    WHERE t.id = p_topic_id
      AND t.language_code = v_language
      AND t.domain_code = v_domain
      AND t.topic_code = v_code
    RETURNING t.id INTO v_id;

    IF v_id IS NULL THEN
      RAISE EXCEPTION 'Thème introuvable ou code/périmètre modifié.' USING ERRCODE = 'P0002';
    END IF;
  END IF;

  RETURN v_id;
END;
$function$;

COMMENT ON FUNCTION public.admin_save_pedagogical_topic(uuid,text,text,text,text) IS
'Admin-only topic creation and label correction. Topic code, language and domain are immutable; no topic or resource is deleted.';

REVOKE ALL ON FUNCTION public.admin_save_pedagogical_topic(uuid,text,text,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_save_pedagogical_topic(uuid,text,text,text,text) TO authenticated;

NOTIFY pgrst, 'reload schema';
