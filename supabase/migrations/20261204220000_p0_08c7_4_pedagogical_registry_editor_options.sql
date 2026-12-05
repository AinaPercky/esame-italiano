-- P0-08C.7.4: reference-data RPC for the staff registry editor.
-- Reference tables remain unavailable for direct browser reads.

CREATE OR REPLACE FUNCTION public.get_pedagogical_registry_options()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_result jsonb;
BEGIN
  IF auth.uid() IS NULL OR auth.role() <> 'authenticated' THEN
    RAISE EXCEPTION 'Authentification requise.' USING ERRCODE='42501';
  END IF;
  IF NOT private.is_admin()
     AND NOT EXISTS (
       SELECT 1 FROM private.user_roles ur
       WHERE ur.user_id=auth.uid() AND ur.role='teacher'
     ) THEN
    RAISE EXCEPTION 'Accès réservé aux administrateurs et professeurs.' USING ERRCODE='42501';
  END IF;

  SELECT jsonb_build_object(
    'languages', coalesce((
      SELECT jsonb_agg(jsonb_build_object('code',l.code,'label',l.label) ORDER BY l.label)
      FROM public.pedagogical_languages l WHERE l.is_active
    ),'[]'::jsonb),
    'domains', coalesce((
      SELECT jsonb_agg(jsonb_build_object('code',d.code,'label',d.label) ORDER BY d.label)
      FROM public.pedagogical_domains d WHERE d.is_active
    ),'[]'::jsonb),
    'topics', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'id',t.id,'code',t.topic_code,'label',t.label,
        'language_code',t.language_code,'domain_code',t.domain_code
      ) ORDER BY t.label)
      FROM public.pedagogical_topics t
      JOIN public.pedagogical_languages l ON l.code=t.language_code AND l.is_active
      JOIN public.pedagogical_domains d ON d.code=t.domain_code AND d.is_active
      WHERE t.is_active
    ),'[]'::jsonb),
    'difficulties', coalesce((
      SELECT jsonb_agg(jsonb_build_object('code',d.code,'label',d.label,'description',d.description,'position',d.position) ORDER BY d.position)
      FROM public.pedagogical_difficulties d
    ),'[]'::jsonb),
    'objectives', coalesce((
      SELECT jsonb_agg(jsonb_build_object('code',o.code,'label',o.label) ORDER BY o.label)
      FROM public.pedagogical_objectives o WHERE o.is_active
    ),'[]'::jsonb),
    'tags', coalesce((
      SELECT jsonb_agg(jsonb_build_object('slug',t.slug,'label',t.label) ORDER BY t.label)
      FROM public.pedagogical_tags t WHERE t.is_active
    ),'[]'::jsonb)
  ) INTO v_result;

  RETURN coalesce(v_result,'{}'::jsonb);
END;
$function$;

COMMENT ON FUNCTION public.get_pedagogical_registry_options() IS
'Returns active registry reference data to authenticated administrators and teachers only; reference tables remain inaccessible directly to browser roles.';

REVOKE ALL ON FUNCTION public.get_pedagogical_registry_options() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_pedagogical_registry_options() TO authenticated;

NOTIFY pgrst, 'reload schema';
