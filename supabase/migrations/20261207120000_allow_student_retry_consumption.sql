-- PerckyLingua — autoriser uniquement la consommation de sa propre seconde chance.
-- Correctif additif : ne modifie ni les données existantes ni les droits de gestion des quiz.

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
    -- L'élève ne peut modifier que used_at, une seule fois, sans déplacer
    -- l'autorisation vers un autre quiz, élève ou lancement.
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

NOTIFY pgrst, 'reload schema';
