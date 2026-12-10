-- PerckyLingua — correctif RLS et RPC sécurisée pour la création/modification de quiz par l'administrateur et le personnel autorisé.
-- Additif et idempotent : réconcilie private.user_roles, public.quiz_is_teacher(), les politiques RLS sur public.quizzes,
-- le trigger private.guard_quiz_resource_write() (y compris la consommation de seconde chance élève), et ajoute public.save_quiz_definition(jsonb).

CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA private TO authenticated;

-- S'assure que les colonnes attendues par l'éditeur de quiz existent sur public.quizzes.
ALTER TABLE public.quizzes
  ADD COLUMN IF NOT EXISTS category text NOT NULL DEFAULT 'Autre',
  ADD COLUMN IF NOT EXISTS level text,
  ADD COLUMN IF NOT EXISTS attendance_mode text NOT NULL DEFAULT 'legacy',
  ADD COLUMN IF NOT EXISTS class_ids text[];

-- Synchronise le rôle administrateur historique dans private.user_roles s'il existe dans auth.users.
INSERT INTO private.user_roles(user_id, role, granted_by)
SELECT u.id, 'admin', u.id
FROM auth.users AS u
WHERE lower(u.email) = 'ainapercky@gmail.com'
ON CONFLICT (user_id) DO UPDATE
SET role = 'admin',
    updated_at = now();

CREATE OR REPLACE FUNCTION private.try_uuid(p_value text)
RETURNS uuid
LANGUAGE plpgsql
IMMUTABLE
STRICT
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF btrim(p_value) = '' THEN
    RETURN NULL;
  END IF;
  RETURN btrim(p_value)::uuid;
EXCEPTION WHEN invalid_text_representation THEN
  RETURN NULL;
END;
$function$;

CREATE OR REPLACE FUNCTION private.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT auth.uid() IS NOT NULL
    AND (
      EXISTS (
        SELECT 1
        FROM private.user_roles AS ur
        WHERE ur.user_id = auth.uid()
          AND ur.role = 'admin'
      )
      OR lower(coalesce(auth.jwt() ->> 'email', '')) = 'ainapercky@gmail.com'
    );
$function$;

CREATE OR REPLACE FUNCTION private.is_staff()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT auth.uid() IS NOT NULL
     AND (
       private.is_admin()
       OR EXISTS (
         SELECT 1
         FROM private.user_roles AS r
         WHERE r.user_id = auth.uid()
           AND r.role = 'teacher'
       )
     );
$function$;

CREATE OR REPLACE FUNCTION private.can_manage_quiz_classes(
  p_class_id text,
  p_class_ids text[]
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  WITH targets AS (
    SELECT unnest(
      coalesce(nullif(p_class_ids, ARRAY[]::text[]), ARRAY[p_class_id])
    ) AS class_text
  )
  SELECT private.is_admin()
    OR (
      EXISTS (SELECT 1 FROM targets)
      AND NOT EXISTS (
        SELECT 1
        FROM targets AS t
        WHERE private.try_uuid(t.class_text) IS NULL
           OR NOT EXISTS (
             SELECT 1 FROM public.classes AS c
             WHERE c.id = private.try_uuid(t.class_text)
           )
           OR NOT private.is_teacher_of_class(private.try_uuid(t.class_text))
      )
    );
$function$;

CREATE OR REPLACE FUNCTION private.can_manage_quiz(p_quiz_id text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.quizzes AS q
    WHERE q.id = p_quiz_id
      AND private.can_manage_quiz_classes(q.class_id, q.class_ids)
  );
$function$;

CREATE OR REPLACE FUNCTION public.quiz_is_teacher()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT private.is_staff();
$function$;

CREATE OR REPLACE FUNCTION public.is_quiz_teacher()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT private.is_staff();
$function$;

REVOKE ALL ON FUNCTION private.try_uuid(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION private.is_admin() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.is_staff() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.can_manage_quiz_classes(text, text[]) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.can_manage_quiz(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.quiz_is_teacher() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_quiz_teacher() FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION private.is_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION private.is_staff() TO authenticated;
GRANT EXECUTE ON FUNCTION private.can_manage_quiz_classes(text, text[]) TO authenticated;
GRANT EXECUTE ON FUNCTION private.can_manage_quiz(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.quiz_is_teacher() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_quiz_teacher() TO authenticated;

-- Réconcilie le trigger de garde sur les quiz tout en préservant l'autorisation
-- de consommation de seconde chance par l'élève (20261207120000).
CREATE OR REPLACE FUNCTION private.guard_quiz_resource_write()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_quiz_id text;
  v_student_id text;
  v_row_student_id text;
  v_old_student_id text;
  v_old_quiz_id text;
  v_new_row jsonb;
  v_old_row jsonb;
BEGIN
  IF coalesce(auth.role(), '') = 'service_role' THEN
    IF TG_OP = 'DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
  END IF;

  IF TG_TABLE_NAME = 'quizzes' THEN
    IF TG_OP = 'INSERT' THEN
      IF NOT private.can_manage_quiz_classes(NEW.class_id, NEW.class_ids) THEN
        RAISE EXCEPTION 'Vous devez être affecté à toutes les classes du quiz.'
          USING ERRCODE = '42501';
      END IF;
      RETURN NEW;
    ELSIF TG_OP = 'UPDATE' THEN
      IF NOT private.can_manage_quiz(OLD.id) THEN
        RAISE EXCEPTION 'Vous ne gérez pas toutes les classes de ce quiz.'
          USING ERRCODE = '42501';
      END IF;
      IF NOT private.can_manage_quiz_classes(NEW.class_id, NEW.class_ids) THEN
        RAISE EXCEPTION 'Vous devez être affecté à toutes les classes ciblées.'
          USING ERRCODE = '42501';
      END IF;
      RETURN NEW;
    ELSE
      IF NOT private.can_manage_quiz(OLD.id) THEN
        RAISE EXCEPTION 'Vous ne gérez pas toutes les classes de ce quiz.'
          USING ERRCODE = '42501';
      END IF;
      RETURN OLD;
    END IF;
  END IF;

  IF TG_OP = 'DELETE' THEN
    v_old_row := to_jsonb(OLD);
    v_quiz_id := v_old_row ->> 'quiz_id';
    v_old_student_id := v_old_row ->> 'student_id';
  ELSE
    v_new_row := to_jsonb(NEW);
    v_quiz_id := v_new_row ->> 'quiz_id';
    v_row_student_id := v_new_row ->> 'student_id';
  END IF;

  IF private.is_staff() THEN
    IF NOT private.can_manage_quiz(v_quiz_id) THEN
      RAISE EXCEPTION 'Vous ne gérez pas toutes les classes de ce quiz.'
        USING ERRCODE = '42501';
    END IF;
    IF TG_OP = 'DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
  END IF;

  IF auth.uid() IS NULL OR TG_TABLE_NAME NOT IN (
    'quiz_submissions', 'quiz_attempts', 'quiz_participants', 'quiz_retry_grants'
  ) THEN
    RAISE EXCEPTION 'Écriture quiz réservée au personnel autorisé ou à l''élève propriétaire.'
      USING ERRCODE = '42501';
  END IF;

  IF TG_TABLE_NAME = 'quiz_participants' AND TG_OP <> 'UPDATE' THEN
    RAISE EXCEPTION 'Un élève ne peut pas créer ou supprimer une participation.'
      USING ERRCODE = '42501';
  END IF;
  IF TG_TABLE_NAME IN ('quiz_submissions', 'quiz_attempts')
     AND TG_OP NOT IN ('INSERT', 'UPDATE') THEN
    RAISE EXCEPTION 'Opération interdite sur l''historique de tentative.'
      USING ERRCODE = '42501';
  END IF;
  IF TG_TABLE_NAME = 'quiz_retry_grants' THEN
    IF TG_OP <> 'UPDATE' THEN
      RAISE EXCEPTION 'Un élève ne peut que consommer sa propre seconde chance.'
        USING ERRCODE = '42501';
    END IF;
    IF (to_jsonb(NEW) - 'used_at') IS DISTINCT FROM (to_jsonb(OLD) - 'used_at')
       OR OLD.used_at IS NOT NULL OR NEW.used_at IS NULL THEN
      RAISE EXCEPTION 'Modification non autorisée de la seconde chance.'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  v_student_id := public.quiz_current_student_id();
  IF v_row_student_id IS DISTINCT FROM v_student_id THEN
    RAISE EXCEPTION 'Une tentative ne peut être écrite que par son propriétaire.'
      USING ERRCODE = '42501';
  END IF;
  IF TG_OP = 'UPDATE' THEN
    v_old_row := to_jsonb(OLD);
    v_old_student_id := v_old_row ->> 'student_id';
    v_old_quiz_id := v_old_row ->> 'quiz_id';
    IF v_old_student_id IS DISTINCT FROM v_student_id
       OR v_old_quiz_id IS DISTINCT FROM v_quiz_id THEN
      RAISE EXCEPTION 'Le propriétaire et le quiz d''une tentative sont immuables.'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.quizzes AS q
    JOIN public.class_enrollments AS ce
      ON ce.student_id::text = v_student_id
     AND ce.status = 'active'
     AND ce.class_id::text = ANY(
       coalesce(nullif(q.class_ids, ARRAY[]::text[]), ARRAY[q.class_id])
     )
    WHERE q.id = v_quiz_id
  ) THEN
    RAISE EXCEPTION 'Inscription active requise pour ce quiz.'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION private.guard_quiz_resource_write() FROM PUBLIC, anon, authenticated;

-- Réconcilie uniquement les politiques et droits de public.quizzes afin d'éliminer
-- toute ancienne politique email-only (quizzes_teacher_manage).
DO $policy_reconcile$
DECLARE
  v_policy record;
BEGIN
  FOR v_policy IN
    SELECT policyname
    FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'quizzes'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.quizzes', v_policy.policyname);
  END LOOP;
END;
$policy_reconcile$;

ALTER TABLE public.quizzes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.quizzes FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.quizzes TO authenticated;

CREATE POLICY quiz_teacher_manage_scoped ON public.quizzes
FOR ALL TO authenticated
USING (private.can_manage_quiz(id))
WITH CHECK (private.can_manage_quiz_classes(class_id, class_ids));

DROP TRIGGER IF EXISTS quiz_scope_write_guard ON public.quizzes;
CREATE TRIGGER quiz_scope_write_guard
BEFORE INSERT OR UPDATE OR DELETE ON public.quizzes
FOR EACH ROW EXECUTE FUNCTION private.guard_quiz_resource_write();

-- RPC dédiée de création / mise à jour de quiz avec contrôle serveur strict
-- du rôle personnel et du périmètre de classes.
CREATE OR REPLACE FUNCTION public.save_quiz_definition(p_quiz jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_id text;
  v_title text;
  v_raw_class_id text;
  v_class_ids text[];
  v_is_public boolean;
  v_raw_public_id text;
  v_public_id uuid;
  v_attendance_mode text;
  v_category text;
  v_level text;
  v_description text;
  v_created_at timestamptz;
  v_duration_minutes integer;
  v_status text;
  v_launched_at timestamptz;
  v_expires_at timestamptz;
  v_questions jsonb;
  v_total_points numeric;
  v_existing public.quizzes%ROWTYPE;
  v_saved public.quizzes%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL OR NOT private.is_staff() THEN
    RAISE EXCEPTION 'Session administrateur ou professeur requise pour enregistrer un quiz.'
      USING ERRCODE = '42501';
  END IF;

  IF p_quiz IS NULL OR jsonb_typeof(p_quiz) <> 'object' THEN
    RAISE EXCEPTION 'Définition du quiz invalide.' USING ERRCODE = '22023';
  END IF;

  v_id := nullif(btrim(coalesce(p_quiz ->> 'id', '')), '');
  IF v_id IS NULL THEN
    RAISE EXCEPTION 'Identifiant du quiz obligatoire.' USING ERRCODE = '22023';
  END IF;

  v_title := nullif(btrim(coalesce(p_quiz ->> 'title', '')), '');
  IF v_title IS NULL THEN
    RAISE EXCEPTION 'Titre du quiz obligatoire.' USING ERRCODE = '22023';
  END IF;

  v_raw_class_id := nullif(btrim(coalesce(p_quiz ->> 'class_id', '')), '');
  IF jsonb_typeof(p_quiz -> 'class_ids') = 'array' THEN
    SELECT coalesce(array_agg(elem ORDER BY first_ord), ARRAY[]::text[])
    INTO v_class_ids
    FROM (
      SELECT btrim(value) AS elem, min(ord) AS first_ord
      FROM jsonb_array_elements_text(p_quiz -> 'class_ids') WITH ORDINALITY AS t(value, ord)
      WHERE btrim(value) <> ''
      GROUP BY btrim(value)
    ) AS normalized;
  ELSE
    v_class_ids := ARRAY[]::text[];
  END IF;

  IF coalesce(cardinality(v_class_ids), 0) = 0 AND v_raw_class_id IS NOT NULL THEN
    v_class_ids := ARRAY[v_raw_class_id];
  ELSIF v_raw_class_id IS NULL AND coalesce(cardinality(v_class_ids), 0) > 0 THEN
    v_raw_class_id := v_class_ids[1];
  ELSIF v_raw_class_id IS NOT NULL AND NOT (v_raw_class_id = ANY(v_class_ids)) THEN
    v_class_ids := ARRAY[v_raw_class_id] || v_class_ids;
  END IF;

  IF v_raw_class_id IS NULL OR coalesce(cardinality(v_class_ids), 0) = 0 THEN
    RAISE EXCEPTION 'Au moins une classe est requise pour enregistrer un quiz.'
      USING ERRCODE = '22023';
  END IF;

  v_is_public := coalesce((p_quiz ->> 'is_public')::boolean, false);
  v_raw_public_id := nullif(btrim(coalesce(p_quiz ->> 'public_id', '')), '');
  IF v_raw_public_id IS NOT NULL THEN
    v_public_id := private.try_uuid(v_raw_public_id);
    IF v_public_id IS NULL THEN
      RAISE EXCEPTION 'Identifiant public de quiz invalide.' USING ERRCODE = '22023';
    END IF;
  ELSIF v_is_public THEN
    v_public_id := gen_random_uuid();
  ELSE
    v_public_id := NULL;
  END IF;

  v_attendance_mode := coalesce(
    nullif(btrim(coalesce(p_quiz ->> 'attendance_mode', '')), ''),
    CASE WHEN v_is_public THEN 'legacy' ELSE 'strict_presence' END
  );
  IF v_attendance_mode NOT IN ('legacy', 'strict_presence') THEN
    RAISE EXCEPTION 'Mode de présence invalide.' USING ERRCODE = '22023';
  END IF;

  v_category := coalesce(nullif(btrim(coalesce(p_quiz ->> 'category', '')), ''), 'Autre');
  v_level := nullif(btrim(coalesce(p_quiz ->> 'level', '')), '');
  v_description := nullif(p_quiz ->> 'description', '');
  v_created_at := coalesce(nullif(btrim(coalesce(p_quiz ->> 'created_at', '')), '')::timestamptz, now());
  v_duration_minutes := greatest(1, coalesce((p_quiz ->> 'duration_minutes')::integer, 10));
  v_status := coalesce(nullif(btrim(coalesce(p_quiz ->> 'status', '')), ''), 'draft');
  IF v_status NOT IN ('draft', 'launched', 'closed') THEN
    RAISE EXCEPTION 'Statut de quiz invalide.' USING ERRCODE = '22023';
  END IF;
  v_launched_at := nullif(btrim(coalesce(p_quiz ->> 'launched_at', '')), '')::timestamptz;
  v_expires_at := nullif(btrim(coalesce(p_quiz ->> 'expires_at', '')), '')::timestamptz;

  v_questions := coalesce(p_quiz -> 'questions', '[]'::jsonb);
  IF jsonb_typeof(v_questions) <> 'array' THEN
    RAISE EXCEPTION 'La liste des questions doit être un tableau JSON.' USING ERRCODE = '22023';
  END IF;
  v_total_points := greatest(0, coalesce((p_quiz ->> 'total_points')::numeric, 20));

  SELECT * INTO v_existing
  FROM public.quizzes AS q
  WHERE q.id = v_id
  FOR UPDATE;

  IF FOUND AND NOT private.can_manage_quiz(v_id) THEN
    RAISE EXCEPTION 'Vous ne gérez pas toutes les classes de ce quiz.'
      USING ERRCODE = '42501';
  END IF;

  IF NOT private.can_manage_quiz_classes(v_raw_class_id, v_class_ids) THEN
    RAISE EXCEPTION 'Vous devez être affecté à toutes les classes du quiz.'
      USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.quizzes (
    id,
    public_id,
    is_public,
    attendance_mode,
    class_id,
    class_ids,
    category,
    level,
    title,
    description,
    created_at,
    duration_minutes,
    status,
    launched_at,
    expires_at,
    questions,
    total_points
  )
  VALUES (
    v_id,
    v_public_id,
    v_is_public,
    v_attendance_mode,
    v_raw_class_id,
    v_class_ids,
    v_category,
    v_level,
    v_title,
    v_description,
    v_created_at,
    v_duration_minutes,
    v_status,
    v_launched_at,
    v_expires_at,
    v_questions,
    v_total_points
  )
  ON CONFLICT (id) DO UPDATE SET
    public_id = EXCLUDED.public_id,
    is_public = EXCLUDED.is_public,
    attendance_mode = EXCLUDED.attendance_mode,
    class_id = EXCLUDED.class_id,
    class_ids = EXCLUDED.class_ids,
    category = EXCLUDED.category,
    level = EXCLUDED.level,
    title = EXCLUDED.title,
    description = EXCLUDED.description,
    duration_minutes = EXCLUDED.duration_minutes,
    status = EXCLUDED.status,
    launched_at = EXCLUDED.launched_at,
    expires_at = EXCLUDED.expires_at,
    questions = EXCLUDED.questions,
    total_points = EXCLUDED.total_points
  RETURNING * INTO v_saved;

  RETURN to_jsonb(v_saved);
END;
$function$;

REVOKE ALL ON FUNCTION public.save_quiz_definition(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_quiz_definition(jsonb) TO authenticated;

NOTIFY pgrst, 'reload schema';
