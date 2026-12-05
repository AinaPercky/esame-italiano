-- P0-08C.7.3: atomic, class-scoped registry writes through SECURITY DEFINER RPCs.
-- Existing quiz/exercise/lesson rows are referenced only; their content and histories are never updated.

CREATE OR REPLACE FUNCTION public.save_pedagogical_resource(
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
  p_tag_slugs text[] DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_id uuid := p_resource_id;
  v_topic_code text;
  v_resource_code text;
  v_is_admin boolean;
  v_is_teacher boolean;
  v_quiz_ids text[] := ARRAY[]::text[];
  v_exercise_ids uuid[] := ARRAY[]::uuid[];
  v_lesson_ids uuid[] := ARRAY[]::uuid[];
  v_tag_slugs text[] := coalesce(p_tag_slugs, ARRAY[]::text[]);
  v_links_count integer := 0;
BEGIN
  IF auth.uid() IS NULL OR auth.role() <> 'authenticated' THEN
    RAISE EXCEPTION 'Authentification requise.' USING ERRCODE='42501';
  END IF;
  v_is_admin := private.is_admin();
  v_is_teacher := NOT v_is_admin AND EXISTS (
    SELECT 1 FROM private.user_roles ur
    WHERE ur.user_id=auth.uid() AND ur.role='teacher'
  );
  IF NOT v_is_admin AND NOT v_is_teacher THEN
    RAISE EXCEPTION 'Gestion du registre réservée aux personnels autorisés.' USING ERRCODE='42501';
  END IF;

  IF nullif(btrim(coalesce(p_title,'')),'') IS NULL THEN
    RAISE EXCEPTION 'Le titre est obligatoire.' USING ERRCODE='22023';
  END IF;
  IF p_status IS NULL OR p_status NOT IN ('draft','active','archived') THEN
    RAISE EXCEPTION 'Statut de famille invalide.' USING ERRCODE='22023';
  END IF;
  IF p_cefr_level IS NOT NULL AND p_cefr_level NOT IN ('A1','A2','B1','B2','C1','C2') THEN
    RAISE EXCEPTION 'Niveau CECRL invalide.' USING ERRCODE='22023';
  END IF;

  SELECT t.topic_code INTO v_topic_code
  FROM public.pedagogical_topics t
  WHERE t.id=p_topic_id
    AND t.language_code=p_language_code
    AND t.domain_code=p_domain_code
    AND t.is_active;
  IF v_topic_code IS NULL THEN
    RAISE EXCEPTION 'Thème pédagogique introuvable ou incompatible avec la langue et le domaine.' USING ERRCODE='22023';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.pedagogical_languages l WHERE l.code=p_language_code AND l.is_active)
     OR NOT EXISTS (SELECT 1 FROM public.pedagogical_domains d WHERE d.code=p_domain_code AND d.is_active) THEN
    RAISE EXCEPTION 'Langue ou domaine inactif.' USING ERRCODE='22023';
  END IF;
  IF p_objective_code IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.pedagogical_objectives o
    WHERE o.code=p_objective_code AND o.is_active
  ) THEN
    RAISE EXCEPTION 'Objectif pédagogique inconnu ou inactif.' USING ERRCODE='22023';
  END IF;

  IF p_links IS NOT NULL THEN
    IF jsonb_typeof(p_links) <> 'object' THEN
      RAISE EXCEPTION 'Les liaisons doivent être un objet JSON.' USING ERRCODE='22023';
    END IF;
    IF p_links ? 'quiz_ids' AND jsonb_typeof(p_links->'quiz_ids') <> 'array' THEN
      RAISE EXCEPTION 'quiz_ids doit être un tableau.' USING ERRCODE='22023';
    END IF;
    IF p_links ? 'exercise_ids' AND jsonb_typeof(p_links->'exercise_ids') <> 'array' THEN
      RAISE EXCEPTION 'exercise_ids doit être un tableau.' USING ERRCODE='22023';
    END IF;
    IF p_links ? 'lesson_ids' AND jsonb_typeof(p_links->'lesson_ids') <> 'array' THEN
      RAISE EXCEPTION 'lesson_ids doit être un tableau.' USING ERRCODE='22023';
    END IF;

    SELECT coalesce(array_agg(value),'{}'::text[]) INTO v_quiz_ids
    FROM jsonb_array_elements_text(coalesce(p_links->'quiz_ids','[]'::jsonb));
    SELECT coalesce(array_agg(value::uuid),'{}'::uuid[]) INTO v_exercise_ids
    FROM jsonb_array_elements_text(coalesce(p_links->'exercise_ids','[]'::jsonb));
    SELECT coalesce(array_agg(value::uuid),'{}'::uuid[]) INTO v_lesson_ids
    FROM jsonb_array_elements_text(coalesce(p_links->'lesson_ids','[]'::jsonb));

    IF cardinality(v_quiz_ids) <> (SELECT count(DISTINCT x) FROM unnest(v_quiz_ids) x)
       OR cardinality(v_exercise_ids) <> (SELECT count(DISTINCT x) FROM unnest(v_exercise_ids) x)
       OR cardinality(v_lesson_ids) <> (SELECT count(DISTINCT x) FROM unnest(v_lesson_ids) x) THEN
      RAISE EXCEPTION 'Une même ressource ne peut être liée plusieurs fois.' USING ERRCODE='22023';
    END IF;
    IF array_position(v_quiz_ids,NULL) IS NOT NULL
       OR array_position(v_exercise_ids,NULL) IS NOT NULL
       OR array_position(v_lesson_ids,NULL) IS NOT NULL THEN
      RAISE EXCEPTION 'Identifiant de ressource invalide.' USING ERRCODE='22023';
    END IF;
  ELSIF v_id IS NULL THEN
    -- A newly created family has no previous links to preserve.
    v_quiz_ids := ARRAY[]::text[];
    v_exercise_ids := ARRAY[]::uuid[];
    v_lesson_ids := ARRAY[]::uuid[];
  END IF;

  IF v_id IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM public.pedagogical_resources r WHERE r.id=v_id) THEN
      RAISE EXCEPTION 'Famille pédagogique introuvable.' USING ERRCODE='P0002';
    END IF;
    IF NOT private.can_manage_pedagogical_resource(v_id) THEN
      RAISE EXCEPTION 'Cette famille contient une ressource hors de votre périmètre.' USING ERRCODE='42501';
    END IF;
    IF p_links IS NULL THEN
      SELECT coalesce(array_agg(x.quiz_id),'{}'::text[]) INTO v_quiz_ids
      FROM public.pedagogical_resource_quizzes x WHERE x.resource_id=v_id;
      SELECT coalesce(array_agg(x.exercise_id),'{}'::uuid[]) INTO v_exercise_ids
      FROM public.pedagogical_resource_exercises x WHERE x.resource_id=v_id;
      SELECT coalesce(array_agg(x.lesson_id),'{}'::uuid[]) INTO v_lesson_ids
      FROM public.pedagogical_resource_lessons x WHERE x.resource_id=v_id;
    END IF;
  END IF;

  v_links_count := cardinality(v_quiz_ids)+cardinality(v_exercise_ids)+cardinality(v_lesson_ids);
  IF v_is_teacher AND v_links_count=0 THEN
    RAISE EXCEPTION 'Un professeur doit rattacher au moins une ressource relevant de ses classes.' USING ERRCODE='42501';
  END IF;

  IF EXISTS (SELECT 1 FROM unnest(v_quiz_ids) x WHERE NOT private.can_manage_quiz(x)) THEN
    RAISE EXCEPTION 'Au moins un quiz est hors de votre périmètre de classes.' USING ERRCODE='42501';
  END IF;
  IF EXISTS (SELECT 1 FROM unnest(v_exercise_ids) x WHERE NOT private.can_manage_exercise(x)) THEN
    RAISE EXCEPTION 'Au moins un exercice est hors de votre périmètre de classes.' USING ERRCODE='42501';
  END IF;
  IF EXISTS (SELECT 1 FROM unnest(v_lesson_ids) x WHERE NOT private.can_manage_lesson(x)) THEN
    RAISE EXCEPTION 'Au moins une leçon est hors de votre périmètre de classes.' USING ERRCODE='42501';
  END IF;

  IF p_tag_slugs IS NOT NULL THEN
    IF cardinality(v_tag_slugs) <> (SELECT count(DISTINCT x) FROM unnest(v_tag_slugs) x) THEN
      RAISE EXCEPTION 'Un tag ne peut être fourni plusieurs fois.' USING ERRCODE='22023';
    END IF;
    IF EXISTS (
      SELECT 1 FROM unnest(v_tag_slugs) s
      WHERE NOT EXISTS (SELECT 1 FROM public.pedagogical_tags t WHERE t.slug=s AND t.is_active)
    ) THEN
      RAISE EXCEPTION 'Un ou plusieurs tags sont inconnus ou inactifs.' USING ERRCODE='22023';
    END IF;
  END IF;

  IF v_id IS NULL THEN
    v_resource_code := public.next_pedagogical_resource_code(
      p_language_code,p_domain_code,v_topic_code,p_cefr_level
    );
    INSERT INTO public.pedagogical_resources(
      resource_code,title,language_code,domain_code,topic_id,cefr_level,
      difficulty_code,objective_code,status,created_by
    ) VALUES (
      v_resource_code,btrim(p_title),p_language_code,p_domain_code,p_topic_id,p_cefr_level,
      p_difficulty_code,p_objective_code,p_status,auth.uid()
    ) RETURNING id INTO v_id;
  ELSE
    UPDATE public.pedagogical_resources
    SET title=btrim(p_title),
        language_code=p_language_code,
        domain_code=p_domain_code,
        topic_id=p_topic_id,
        cefr_level=p_cefr_level,
        difficulty_code=p_difficulty_code,
        objective_code=p_objective_code,
        status=p_status,
        updated_at=now()
    WHERE id=v_id;
  END IF;

  IF p_links IS NOT NULL OR p_resource_id IS NULL THEN
    DELETE FROM public.pedagogical_resource_quizzes WHERE resource_id=v_id;
    DELETE FROM public.pedagogical_resource_exercises WHERE resource_id=v_id;
    DELETE FROM public.pedagogical_resource_lessons WHERE resource_id=v_id;

    INSERT INTO public.pedagogical_resource_quizzes(resource_id,quiz_id)
    SELECT v_id,x FROM unnest(v_quiz_ids) x;
    INSERT INTO public.pedagogical_resource_exercises(resource_id,exercise_id)
    SELECT v_id,x FROM unnest(v_exercise_ids) x;
    INSERT INTO public.pedagogical_resource_lessons(resource_id,lesson_id)
    SELECT v_id,x FROM unnest(v_lesson_ids) x;
  END IF;

  IF p_tag_slugs IS NOT NULL OR p_resource_id IS NULL THEN
    DELETE FROM public.pedagogical_resource_tags WHERE resource_id=v_id;
    INSERT INTO public.pedagogical_resource_tags(resource_id,tag_id)
    SELECT v_id,t.id
    FROM public.pedagogical_tags t
    WHERE t.slug=ANY(v_tag_slugs) AND t.is_active;
  END IF;

  RETURN v_id;
END;
$function$;

COMMENT ON FUNCTION public.save_pedagogical_resource(uuid,text,text,text,uuid,text,text,text,text,jsonb,text[]) IS
'Atomic create/update of a pedagogical family and optional full replacement of its links/tags. Admin is global; teachers must manage every current and requested linked resource. Underlying quiz/exercise/lesson rows and learner history are never modified.';

REVOKE ALL ON FUNCTION public.save_pedagogical_resource(uuid,text,text,text,uuid,text,text,text,text,jsonb,text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_pedagogical_resource(uuid,text,text,text,uuid,text,text,text,text,jsonb,text[]) TO authenticated;

NOTIFY pgrst, 'reload schema';
