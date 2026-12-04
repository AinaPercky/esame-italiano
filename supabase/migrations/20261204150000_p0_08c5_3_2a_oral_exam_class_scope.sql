-- P0-08C.5.3.2A: class-scoped authorization for oral exams.
-- Additive: keeps all exams, rubric rows, evaluations and history.

CREATE OR REPLACE FUNCTION private.is_oral_exam_staff()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $function$
  SELECT auth.uid() IS NOT NULL
     AND (
       private.is_admin()
       OR EXISTS (
         SELECT 1 FROM private.user_roles r
         WHERE r.user_id = auth.uid() AND r.role = 'teacher'
       )
     );
$function$;

CREATE OR REPLACE FUNCTION private.can_manage_oral_exam_classes(p_class_ids uuid[])
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $function$
  SELECT private.is_admin()
    OR (
      coalesce(cardinality(p_class_ids),0) > 0
      AND NOT EXISTS (
        SELECT 1 FROM unnest(p_class_ids) requested(class_id)
        WHERE requested.class_id IS NULL
           OR NOT private.is_teacher_of_class(requested.class_id)
      )
    );
$function$;

CREATE OR REPLACE FUNCTION private.can_manage_oral_exam(p_exam_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.exams e WHERE e.id = p_exam_id
  )
  AND (
    private.is_admin()
    OR (
      p_exam_id IS NOT NULL
      AND EXISTS (
        SELECT 1 FROM public.exams e
        WHERE e.id = p_exam_id AND NOT coalesce(e.is_global,false)
      )
      AND (
        (
          EXISTS (SELECT 1 FROM public.oral_exam_classes oec WHERE oec.exam_id = p_exam_id)
          AND NOT EXISTS (
            SELECT 1 FROM public.oral_exam_classes oec
            WHERE oec.exam_id = p_exam_id
              AND NOT private.is_teacher_of_class(oec.class_id)
          )
        )
        OR (
          NOT EXISTS (SELECT 1 FROM public.oral_exam_classes oec WHERE oec.exam_id = p_exam_id)
          AND EXISTS (
            SELECT 1 FROM public.exams e
            WHERE e.id = p_exam_id AND e.class_id IS NOT NULL
              AND private.is_teacher_of_class(e.class_id)
          )
        )
      )
    )
  );
$function$;

CREATE OR REPLACE FUNCTION private.can_manage_oral_exam_student(
  p_exam_id uuid,
  p_student_id uuid
)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $function$
  SELECT private.is_admin()
    OR (
      private.can_manage_oral_exam(p_exam_id)
      AND (
        EXISTS (
        SELECT 1
        FROM public.exams e
        JOIN public.oral_exam_classes oec ON oec.exam_id = e.id
        JOIN public.students s ON s.id = p_student_id
        WHERE e.id = p_exam_id
          AND NOT coalesce(e.is_global,false)
          AND (
            s.class_id = oec.class_id
            OR EXISTS (
              SELECT 1 FROM public.class_enrollments ce
              WHERE ce.student_id = s.id
                AND ce.class_id = oec.class_id
                AND ce.status = 'active'
            )
          )
      )
      OR (
        NOT EXISTS (
          SELECT 1 FROM public.oral_exam_classes oec
          WHERE oec.exam_id = p_exam_id
        )
        AND EXISTS (
          SELECT 1
          FROM public.exams e
          JOIN public.students s ON s.id = p_student_id
          WHERE e.id = p_exam_id
            AND NOT coalesce(e.is_global,false)
            AND (
              s.class_id = e.class_id
              OR EXISTS (
                SELECT 1 FROM public.class_enrollments ce
                WHERE ce.student_id = s.id
                  AND ce.class_id = e.class_id
                  AND ce.status = 'active'
              )
            )
        )
      )
      )
    );
$function$;

CREATE OR REPLACE FUNCTION private.can_manage_student_record(
  p_student_id uuid,
  p_class_id uuid
)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $function$
  SELECT private.is_admin()
    OR (
      p_class_id IS NOT NULL
      AND (
        private.is_teacher_of_class(p_class_id)
        OR (
          EXISTS (
            SELECT 1 FROM public.students s
            WHERE s.id = p_student_id AND s.class_id = p_class_id
          )
          AND EXISTS (
            SELECT 1 FROM public.class_enrollments ce
            WHERE ce.student_id = p_student_id
              AND ce.status = 'active'
              AND private.is_teacher_of_class(ce.class_id)
          )
        )
      )
    );
$function$;

REVOKE ALL ON FUNCTION private.is_oral_exam_staff() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.can_manage_oral_exam_classes(uuid[]) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.can_manage_oral_exam(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.can_manage_oral_exam_student(uuid,uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.can_manage_student_record(uuid,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.is_oral_exam_staff() TO authenticated;
GRANT EXECUTE ON FUNCTION private.can_manage_oral_exam_classes(uuid[]) TO authenticated;
GRANT EXECUTE ON FUNCTION private.can_manage_oral_exam(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION private.can_manage_oral_exam_student(uuid,uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION private.can_manage_student_record(uuid,uuid) TO authenticated;

-- Replace only teacher-wide paths; retain student ownership/enrollment policies.
DROP POLICY IF EXISTS classes_read_available ON public.classes;
CREATE POLICY classes_read_available
ON public.classes FOR SELECT TO anon, authenticated
USING (
  archived_at IS NULL
  OR private.is_admin()
  OR (auth.uid() IS NOT NULL AND private.is_teacher_of_class(id))
);

DROP POLICY IF EXISTS students_teacher_manage ON public.students;
CREATE POLICY students_teacher_manage
ON public.students FOR ALL TO authenticated
USING (private.can_manage_student_record(id,class_id))
WITH CHECK (private.can_manage_student_record(id,class_id));

DROP POLICY IF EXISTS exams_teacher_manage ON public.exams;
CREATE POLICY exams_teacher_manage
ON public.exams FOR ALL TO authenticated
USING (private.can_manage_oral_exam(id))
WITH CHECK (private.can_manage_oral_exam(id));

DROP POLICY IF EXISTS oral_exam_classes_teacher_manage ON public.oral_exam_classes;
CREATE POLICY oral_exam_classes_teacher_manage
ON public.oral_exam_classes FOR ALL TO authenticated
USING (
  private.can_manage_oral_exam(exam_id)
  AND private.can_manage_class(class_id)
)
WITH CHECK (
  private.can_manage_oral_exam(exam_id)
  AND private.can_manage_class(class_id)
);

DROP POLICY IF EXISTS exam_rubrics_teacher_manage ON public.exam_rubrics;
CREATE POLICY exam_rubrics_teacher_manage
ON public.exam_rubrics FOR ALL TO authenticated
USING (private.can_manage_oral_exam(exam_id))
WITH CHECK (private.can_manage_oral_exam(exam_id));

DROP POLICY IF EXISTS evaluations_teacher_manage ON public.evaluations;
CREATE POLICY evaluations_teacher_manage
ON public.evaluations FOR ALL TO authenticated
USING (
  private.can_manage_oral_exam(exam_id)
  AND private.can_manage_oral_exam_student(exam_id,student_id)
)
WITH CHECK (
  private.can_manage_oral_exam(exam_id)
  AND private.can_manage_oral_exam_student(exam_id,student_id)
);

DROP POLICY IF EXISTS evaluation_details_teacher_manage ON public.evaluation_details;
CREATE POLICY evaluation_details_teacher_manage
ON public.evaluation_details FOR ALL TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.evaluations ev
    JOIN public.exam_rubrics r
      ON r.id = evaluation_details.rubric_id
     AND r.exam_id = ev.exam_id
    WHERE ev.id = evaluation_details.evaluation_id
      AND private.can_manage_oral_exam(ev.exam_id)
      AND private.can_manage_oral_exam_student(ev.exam_id,ev.student_id)
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM public.evaluations ev
    JOIN public.exam_rubrics r
      ON r.id = evaluation_details.rubric_id
     AND r.exam_id = ev.exam_id
    WHERE ev.id = evaluation_details.evaluation_id
      AND private.can_manage_oral_exam(ev.exam_id)
      AND private.can_manage_oral_exam_student(ev.exam_id,ev.student_id)
  )
);

DROP POLICY IF EXISTS exam_pass_order_teacher_manage ON public.exam_pass_order;
CREATE POLICY exam_pass_order_teacher_manage
ON public.exam_pass_order FOR ALL TO authenticated
USING (
  private.can_manage_oral_exam(exam_id)
  AND private.can_manage_oral_exam_student(exam_id,student_id)
)
WITH CHECK (
  private.can_manage_oral_exam(exam_id)
  AND private.can_manage_oral_exam_student(exam_id,student_id)
);

-- Once evaluations exist, their rubric identifiers and definitions are frozen.
-- This prevents editing a rubric from silently changing the meaning of old scores.
CREATE OR REPLACE FUNCTION private.replace_oral_exam_rubrics(
  p_exam_id uuid,
  p_rubrics jsonb
)
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE
  v_count integer := 0;
  v_changed boolean;
BEGIN
  IF NOT private.can_manage_oral_exam(p_exam_id) THEN
    RAISE EXCEPTION 'Vous ne gérez pas toutes les classes de cet examen.' USING ERRCODE = '42501';
  END IF;
  IF jsonb_typeof(coalesce(p_rubrics,'[]'::jsonb)) <> 'array' THEN
    RAISE EXCEPTION 'La grille d’évaluation doit être une liste.';
  END IF;

  IF EXISTS (SELECT 1 FROM public.evaluations ev WHERE ev.exam_id = p_exam_id) THEN
    WITH desired AS (
      SELECT * FROM jsonb_to_recordset(coalesce(p_rubrics,'[]'::jsonb))
        AS x(id uuid,title text,question text,example_sentence text,points numeric,position integer)
    ),
    current_rows AS (
      SELECT id,title,question,example_sentence,points,position
      FROM public.exam_rubrics WHERE exam_id = p_exam_id
    )
    SELECT
      (SELECT count(*) FROM desired) <> (SELECT count(*) FROM current_rows)
      OR EXISTS (
        SELECT 1
        FROM current_rows c
        FULL JOIN desired d USING(id)
        WHERE c.id IS NULL OR d.id IS NULL
           OR c.title IS DISTINCT FROM d.title
           OR c.question IS DISTINCT FROM d.question
           OR c.example_sentence IS DISTINCT FROM d.example_sentence
           OR c.points IS DISTINCT FROM d.points
           OR c.position IS DISTINCT FROM d.position
      )
    INTO v_changed;
    IF v_changed THEN
      RAISE EXCEPTION 'La grille est immuable après la première évaluation afin de préserver les notes historiques.';
    END IF;
    RETURN (SELECT count(*)::integer FROM public.exam_rubrics WHERE exam_id = p_exam_id);
  END IF;

  DELETE FROM public.exam_rubrics WHERE exam_id = p_exam_id;
  INSERT INTO public.exam_rubrics(id,exam_id,title,question,example_sentence,points,position)
  SELECT coalesce(x.id,gen_random_uuid()),p_exam_id,x.title,x.question,
         coalesce(x.example_sentence,''),coalesce(x.points,1),coalesce(x.position,0)
  FROM jsonb_to_recordset(coalesce(p_rubrics,'[]'::jsonb))
    AS x(id uuid,title text,question text,example_sentence text,points numeric,position integer);
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$function$;
REVOKE ALL ON FUNCTION private.replace_oral_exam_rubrics(uuid,jsonb) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.save_oral_exam_with_classes(
  p_exam jsonb,
  p_class_ids uuid[],
  p_rubrics jsonb DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE
  v_exam_id uuid := coalesce(nullif(p_exam->>'id','')::uuid,gen_random_uuid());
  v_class_ids uuid[] := ARRAY(SELECT DISTINCT x FROM unnest(coalesce(p_class_ids,ARRAY[]::uuid[])) x ORDER BY x);
  v_global boolean := coalesce((p_exam->>'is_global')::boolean,false);
  v_primary_class_id uuid;
  v_existing boolean;
BEGIN
  IF auth.uid() IS NULL OR NOT private.is_oral_exam_staff() THEN
    RAISE EXCEPTION 'Action réservée au personnel autorisé.' USING ERRCODE = '42501';
  END IF;
  IF nullif(btrim(coalesce(p_exam->>'title','')),'') IS NULL THEN
    RAISE EXCEPTION 'Le titre de l’examen est obligatoire.';
  END IF;
  IF coalesce((p_exam->>'duration_seconds')::integer,180) NOT BETWEEN 60 AND 7200 THEN
    RAISE EXCEPTION 'Durée de l’examen invalide.';
  END IF;
  IF coalesce(p_exam->>'status','draft') NOT IN ('draft','in_progress','completed') THEN
    RAISE EXCEPTION 'Statut de l’examen invalide.';
  END IF;

  SELECT EXISTS(SELECT 1 FROM public.exams e WHERE e.id=v_exam_id) INTO v_existing;
  IF v_existing AND NOT private.can_manage_oral_exam(v_exam_id) THEN
    RAISE EXCEPTION 'Vous ne gérez pas toutes les classes de cet examen.' USING ERRCODE = '42501';
  END IF;

  IF v_global THEN
    IF NOT private.is_admin() THEN
      RAISE EXCEPTION 'Seul l’administrateur peut publier un examen global.' USING ERRCODE = '42501';
    END IF;
  ELSE
    IF coalesce(cardinality(v_class_ids),0)=0 THEN
      RAISE EXCEPTION 'Sélectionnez au moins une classe.';
    END IF;
    IF NOT private.can_manage_oral_exam_classes(v_class_ids) THEN
      RAISE EXCEPTION 'Vous devez être affecté à toutes les classes ciblées.' USING ERRCODE = '42501';
    END IF;
  END IF;

  v_primary_class_id := coalesce(v_class_ids[1],nullif(p_exam->>'class_id','')::uuid);
  IF v_primary_class_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.classes c
    WHERE c.id=v_primary_class_id AND c.archived_at IS NULL
  ) THEN
    RAISE EXCEPTION 'La classe principale est invalide ou archivée.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM unnest(v_class_ids) requested(class_id)
    WHERE requested.class_id IS NULL OR NOT EXISTS (
      SELECT 1 FROM public.classes c
      WHERE c.id=requested.class_id AND c.archived_at IS NULL
    )
  ) THEN
    RAISE EXCEPTION 'Une classe ciblée est invalide ou archivée.';
  END IF;

  INSERT INTO public.exams(
    id,class_id,is_global,title,description,level,exam_date,duration_seconds,status,created_at
  )
  VALUES (
    v_exam_id,v_primary_class_id,v_global,btrim(p_exam->>'title'),
    nullif(p_exam->>'description',''),nullif(p_exam->>'level',''),
    coalesce(nullif(p_exam->>'exam_date','')::date,current_date),
    coalesce((p_exam->>'duration_seconds')::integer,180),
    coalesce(p_exam->>'status','draft'),
    coalesce(nullif(p_exam->>'created_at','')::timestamptz,now())
  )
  ON CONFLICT(id) DO UPDATE SET
    class_id=excluded.class_id,
    is_global=excluded.is_global,
    title=excluded.title,
    description=excluded.description,
    level=excluded.level,
    exam_date=excluded.exam_date,
    duration_seconds=excluded.duration_seconds,
    status=excluded.status;

  DELETE FROM public.oral_exam_classes WHERE exam_id=v_exam_id;
  IF NOT v_global THEN
    INSERT INTO public.oral_exam_classes(exam_id,class_id)
    SELECT v_exam_id,requested.class_id
    FROM unnest(v_class_ids) requested(class_id);
  END IF;

  IF p_rubrics IS NOT NULL THEN
    PERFORM private.replace_oral_exam_rubrics(v_exam_id,p_rubrics);
  END IF;

  RETURN v_exam_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.save_oral_exam_rubrics(
  p_exam_id uuid,
  p_rubrics jsonb
)
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
BEGIN
  IF auth.uid() IS NULL OR NOT private.is_oral_exam_staff() THEN
    RAISE EXCEPTION 'Action réservée au personnel autorisé.' USING ERRCODE = '42501';
  END IF;
  RETURN private.replace_oral_exam_rubrics(p_exam_id,p_rubrics);
END;
$function$;

REVOKE ALL ON FUNCTION public.save_oral_exam_with_classes(jsonb,uuid[],jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.save_oral_exam_rubrics(uuid,jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_oral_exam_with_classes(jsonb,uuid[],jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_oral_exam_rubrics(uuid,jsonb) TO authenticated;

-- The previous latest migration regressed the multi-class oral-session history
-- to exams.class_id. Resolve the actual enrolled target class from the junction.
CREATE OR REPLACE FUNCTION public.get_student_oral_exam_sessions()
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE
  v_student_id uuid;
  v_sessions jsonb;
BEGIN
  IF auth.uid() IS NULL THEN RETURN '[]'::jsonb; END IF;
  v_student_id := public.class_enrollment_current_student_id();
  IF v_student_id IS NULL THEN RETURN '[]'::jsonb; END IF;

  SELECT coalesce(jsonb_agg(
    jsonb_build_object(
      'class',jsonb_build_object('id',c.id,'name',c.name),
      'exam',jsonb_build_object(
        'id',e.id,'class_id',e.class_id,'title',e.title,'description',e.description,
        'level',e.level,'exam_date',e.exam_date,'status',e.status,
        'created_at',e.created_at,'class_name',c.name
      ),
      'rubrics',coalesce((
        SELECT jsonb_agg(jsonb_build_object(
          'id',r.id,'exam_id',r.exam_id,'title',r.title,'question',r.question,
          'example_sentence',r.example_sentence,'points',r.points,'position',r.position
        ) ORDER BY r.position)
        FROM public.exam_rubrics r WHERE r.exam_id=e.id
      ),'[]'::jsonb),
      'evaluation',jsonb_build_object(
        'id',ev.id,'exam_id',ev.exam_id,'student_id',ev.student_id,
        'total_score',ev.total_score,
        'max_score',coalesce((SELECT nullif(sum(r.points),0) FROM public.exam_rubrics r WHERE r.exam_id=e.id),10),
        'status',ev.status,'max_duration_seconds',ev.max_duration_seconds,
        'duration_used_seconds',ev.duration_used_seconds,'timer_status',ev.timer_status,
        'created_at',ev.created_at,'updated_at',ev.updated_at,
        'details',coalesce((
          SELECT jsonb_agg(jsonb_build_object(
            'rubric_id',d.rubric_id,'is_validated',d.is_validated,
            'awarded_points',d.awarded_points,'error_note',d.error_note
          ))
          FROM public.evaluation_details d WHERE d.evaluation_id=ev.id
        ),'[]'::jsonb)
      )
    ) ORDER BY c.name,e.exam_date DESC,e.created_at DESC,ev.updated_at DESC
  ),'[]'::jsonb)
  INTO v_sessions
  FROM public.evaluations ev
  JOIN public.students s ON s.id=ev.student_id
  JOIN public.exams e ON e.id=ev.exam_id
  JOIN LATERAL (
    SELECT coalesce(
      (
        SELECT oec.class_id
        FROM public.oral_exam_classes oec
        WHERE oec.exam_id=e.id
          AND (
            oec.class_id=s.class_id
            OR EXISTS (
              SELECT 1 FROM public.class_enrollments ce
              WHERE ce.student_id=s.id AND ce.class_id=oec.class_id AND ce.status='active'
            )
          )
        ORDER BY (oec.class_id=s.class_id) DESC,oec.class_id
        LIMIT 1
      ),
      CASE WHEN e.is_global THEN coalesce((SELECT ce.class_id FROM public.class_enrollments ce WHERE ce.student_id=s.id AND ce.status='active' ORDER BY (ce.class_id=s.class_id) DESC,ce.class_id LIMIT 1),s.class_id,e.class_id) ELSE NULL END
    ) AS class_id
  ) target ON target.class_id IS NOT NULL
  JOIN public.classes c ON c.id=target.class_id
  WHERE ev.student_id=v_student_id
    AND ev.status='completed'
    AND (e.is_global OR target.class_id IS NOT NULL);

  RETURN v_sessions;
END;
$function$;

REVOKE ALL ON FUNCTION public.get_student_oral_exam_sessions() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_student_oral_exam_sessions() TO authenticated;

NOTIFY pgrst, 'reload schema';
