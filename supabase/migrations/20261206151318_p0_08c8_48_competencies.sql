-- P0-08C.8.48: additive competency registry and atomic v2 RPC.
-- Generated using `supabase migration new p0_08c8_48_competencies` in GitHub Actions.
-- Validated on disposable PostgreSQL 16 only. Do not apply to production without staging review.

-- P0-08C.8.44 candidate schema only.
-- Applied by the disposable PostgreSQL 16 workflow; NOT a production migration.
CREATE TABLE public.pedagogical_competencies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE
    CHECK (code ~ '^[A-Z][A-Z0-9_-]{1,47}$'),
  label text NOT NULL CHECK (length(btrim(label)) > 0),
  description text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.pedagogical_resource_competencies (
  resource_id uuid NOT NULL
    REFERENCES public.pedagogical_resources(id) ON DELETE RESTRICT,
  competency_id uuid NOT NULL
    REFERENCES public.pedagogical_competencies(id) ON DELETE RESTRICT,
  position integer NOT NULL CHECK (position >= 1),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (resource_id, competency_id),
  UNIQUE (resource_id, position)
);

CREATE INDEX idx_pedagogical_resource_competencies_competency
  ON public.pedagogical_resource_competencies(competency_id);

ALTER TABLE public.pedagogical_competencies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pedagogical_resource_competencies ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.pedagogical_competencies
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.pedagogical_resource_competencies
  FROM PUBLIC, anon, authenticated;

GRANT ALL ON TABLE public.pedagogical_competencies TO service_role;
GRANT ALL ON TABLE public.pedagogical_resource_competencies TO service_role;


-- P0-08C.8.47 candidate RPC implementation for isolated PostgreSQL 16 tests.
-- NOT a timestamped Supabase migration. Never apply to hosted/production DB.
--
-- Public endpoint remains SECURITY INVOKER. The only SECURITY DEFINER function
-- is private, is not part of the exposed Data API schema, and performs the
-- complete authorization check before writing competency associations.

CREATE OR REPLACE FUNCTION private.replace_pedagogical_resource_competencies(
  p_resource_id uuid,
  p_competency_ids uuid[]
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_resource_id uuid;
  v_requested_count integer := coalesce(cardinality(p_competency_ids),0);
  v_active_count integer := 0;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentification requise.' USING ERRCODE='42501';
  END IF;

  IF p_resource_id IS NULL OR p_competency_ids IS NULL THEN
    RAISE EXCEPTION 'Identifiants de famille et compétences obligatoires pour le helper.' USING ERRCODE='22023';
  END IF;

  -- Serialize edits of a family so concurrent replacements cannot interleave.
  SELECT r.id INTO v_resource_id
  FROM public.pedagogical_resources r
  WHERE r.id=p_resource_id
  FOR UPDATE;

  IF v_resource_id IS NULL THEN
    RAISE EXCEPTION 'Famille pédagogique introuvable.' USING ERRCODE='P0002';
  END IF;

  IF NOT private.is_admin()
     AND NOT EXISTS (
       SELECT 1 FROM private.user_roles ur
       WHERE ur.user_id=auth.uid() AND ur.role='teacher'
     ) THEN
    RAISE EXCEPTION 'Gestion des compétences réservée aux administrateurs et professeurs.' USING ERRCODE='42501';
  END IF;

  -- Reuse the authoritative complete class-scope rule from the registry.
  IF NOT private.can_manage_pedagogical_resource(p_resource_id) THEN
    RAISE EXCEPTION 'Cette famille est hors de votre périmètre de classes.' USING ERRCODE='42501';
  END IF;

  IF array_ndims(p_competency_ids) IS NOT NULL AND array_ndims(p_competency_ids) <> 1 THEN
    RAISE EXCEPTION 'La liste des compétences doit être un tableau à une dimension.' USING ERRCODE='22023';
  END IF;

  IF array_position(p_competency_ids,NULL) IS NOT NULL
     OR v_requested_count <> (
       SELECT count(DISTINCT requested.id)
       FROM unnest(p_competency_ids) AS requested(id)
     ) THEN
    RAISE EXCEPTION 'La liste contient un identifiant nul ou dupliqué.' USING ERRCODE='22023';
  END IF;

  -- Active competencies may be assigned. An inactive competency already
  -- attached to this family may be retained, but cannot be newly attached.
  SELECT count(*) INTO v_active_count
  FROM public.pedagogical_competencies c
  WHERE c.id = ANY(p_competency_ids)
    AND (
      c.is_active
      OR EXISTS (
        SELECT 1 FROM public.pedagogical_resource_competencies existing
        WHERE existing.resource_id=p_resource_id
          AND existing.competency_id=c.id
      )
    );

  IF v_active_count <> v_requested_count THEN
    RAISE EXCEPTION 'Une ou plusieurs compétences sont inconnues, inactives ou non déjà affectées.' USING ERRCODE='22023';
  END IF;

  DELETE FROM public.pedagogical_resource_competencies
  WHERE resource_id=p_resource_id;

  INSERT INTO public.pedagogical_resource_competencies(resource_id,competency_id,position)
  SELECT p_resource_id, requested.id, requested.ordinality::integer
  FROM unnest(p_competency_ids) WITH ORDINALITY AS requested(id,ordinality);
END;
$function$;

COMMENT ON FUNCTION private.replace_pedagogical_resource_competencies(uuid,uuid[]) IS
'Privileged internal writer for competency associations. Requires an authenticated admin or teacher with full family class scope; accepts active unique competencies only; replacement is atomic with the calling transaction.';

REVOKE ALL ON FUNCTION private.replace_pedagogical_resource_competencies(uuid,uuid[])
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.replace_pedagogical_resource_competencies(uuid,uuid[])
  TO authenticated;

CREATE OR REPLACE FUNCTION public.save_pedagogical_resource_v2(
  p_resource_id uuid,
  p_title text,
  p_language_code text,
  p_domain_code text,
  p_topic_id uuid,
  p_cefr_level text,
  p_difficulty_code text,
  p_objective_code text,
  p_status text,
  p_links jsonb DEFAULT NULL,
  p_tag_slugs text[] DEFAULT NULL,
  p_competency_ids uuid[] DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
  v_resource_id uuid;
BEGIN
  -- Preserve all existing v1 validation and class-scoped link/tag behavior.
  -- Any exception from the private helper aborts this entire SQL statement,
  -- including the v1 write performed immediately above.
  v_resource_id := public.save_pedagogical_resource(
    p_resource_id,
    p_title,
    p_language_code,
    p_domain_code,
    p_topic_id,
    p_cefr_level,
    p_difficulty_code,
    p_objective_code,
    p_status,
    p_links,
    p_tag_slugs
  );

  -- NULL means preserve the existing list; [] means clear it.
  IF p_competency_ids IS NOT NULL THEN
    PERFORM private.replace_pedagogical_resource_competencies(
      v_resource_id,
      p_competency_ids
    );
  END IF;

  RETURN v_resource_id;
END;
$function$;

COMMENT ON FUNCTION public.save_pedagogical_resource_v2(uuid,text,text,text,uuid,text,text,text,text,jsonb,text[],uuid[]) IS
'Atomic v2 registry writer. Delegates existing resource/link/tag handling to v1 and optionally replaces competency associations in the same transaction. NULL preserves competencies; an empty array clears them.';

REVOKE ALL ON FUNCTION public.save_pedagogical_resource_v2(uuid,text,text,text,uuid,text,text,text,text,jsonb,text[],uuid[])
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_pedagogical_resource_v2(uuid,text,text,text,uuid,text,text,text,text,jsonb,text[],uuid[])
  TO authenticated;

NOTIFY pgrst, 'reload schema';


-- Staff-only read APIs. Reference tables remain unavailable to browser roles.
CREATE OR REPLACE FUNCTION public.get_pedagogical_competency_options()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_result jsonb;
BEGIN
  IF auth.uid() IS NULL OR auth.role()<>'authenticated' THEN
    RAISE EXCEPTION 'Authentification requise.' USING ERRCODE='42501';
  END IF;
  IF NOT private.is_admin()
     AND NOT EXISTS (
       SELECT 1 FROM private.user_roles ur
       WHERE ur.user_id=auth.uid() AND ur.role='teacher'
     ) THEN
    RAISE EXCEPTION 'Accès réservé aux administrateurs et professeurs.' USING ERRCODE='42501';
  END IF;

  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'id',c.id,'code',c.code,'label',c.label,
    'description',c.description,'is_active',c.is_active
  ) ORDER BY c.label,c.code),'[]'::jsonb)
  INTO v_result
  FROM public.pedagogical_competencies c;

  RETURN v_result;
END;
$function$;

COMMENT ON FUNCTION public.get_pedagogical_competency_options() IS
'Returns competency reference data to authenticated administrators and teachers; no direct table grants are exposed.';

REVOKE ALL ON FUNCTION public.get_pedagogical_competency_options() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.get_pedagogical_competency_options() TO authenticated;

CREATE OR REPLACE FUNCTION public.get_pedagogical_resource_competency_map(
  p_resource_ids uuid[]
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_result jsonb;
BEGIN
  IF auth.uid() IS NULL OR auth.role()<>'authenticated' THEN
    RAISE EXCEPTION 'Authentification requise.' USING ERRCODE='42501';
  END IF;
  IF NOT private.is_admin()
     AND NOT EXISTS (
       SELECT 1 FROM private.user_roles ur
       WHERE ur.user_id=auth.uid() AND ur.role='teacher'
     ) THEN
    RAISE EXCEPTION 'Accès réservé aux administrateurs et professeurs.' USING ERRCODE='42501';
  END IF;
  IF p_resource_ids IS NULL OR cardinality(p_resource_ids)>100
     OR array_position(p_resource_ids,NULL) IS NOT NULL
     OR cardinality(p_resource_ids)<>(SELECT count(DISTINCT x) FROM unnest(p_resource_ids) x) THEN
    RAISE EXCEPTION 'Liste de familles invalide.' USING ERRCODE='22023';
  END IF;

  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'resource_id',r.id,
    'competencies',coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'id',c.id,'code',c.code,'label',c.label,
        'description',c.description,'is_active',c.is_active,'position',rc.position
      ) ORDER BY rc.position)
      FROM public.pedagogical_resource_competencies rc
      JOIN public.pedagogical_competencies c ON c.id=rc.competency_id
      WHERE rc.resource_id=r.id
    ),'[]'::jsonb)
  ) ORDER BY r.id),'[]'::jsonb)
  INTO v_result
  FROM public.pedagogical_resources r
  WHERE r.id=ANY(p_resource_ids)
    AND private.can_manage_pedagogical_resource(r.id);

  RETURN v_result;
END;
$function$;

COMMENT ON FUNCTION public.get_pedagogical_resource_competency_map(uuid[]) IS
'Returns competency associations only for families the authenticated administrator or teacher can manage; batch size capped at 100.';

REVOKE ALL ON FUNCTION public.get_pedagogical_resource_competency_map(uuid[]) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.get_pedagogical_resource_competency_map(uuid[]) TO authenticated;

NOTIFY pgrst, 'reload schema';
