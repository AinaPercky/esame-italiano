-- P0-08C.1: additive central pedagogical registry.
-- This migration creates an isolated catalogue layer; it does not alter existing
-- quiz, exercise, lesson, class, attempt, submission, grading or history rows.

CREATE TABLE public.pedagogical_languages (
  code text PRIMARY KEY CHECK (code ~ '^[a-z]{2}$'),
  label text NOT NULL,
  is_active boolean NOT NULL DEFAULT true
);

CREATE TABLE public.pedagogical_domains (
  code text PRIMARY KEY CHECK (code ~ '^[A-Z]{3,6}$'),
  label text NOT NULL,
  is_active boolean NOT NULL DEFAULT true
);

CREATE TABLE public.pedagogical_difficulties (
  code text PRIMARY KEY CHECK (code IN ('D1','D2','D3','D4','D5')),
  label text NOT NULL,
  description text NOT NULL,
  position smallint NOT NULL UNIQUE CHECK (position BETWEEN 1 AND 5)
);

CREATE TABLE public.pedagogical_objectives (
  code text PRIMARY KEY CHECK (code ~ '^[A-Z][A-Z0-9_]{1,31}$'),
  label text NOT NULL,
  is_active boolean NOT NULL DEFAULT true
);

CREATE TABLE public.pedagogical_topics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  language_code text NOT NULL REFERENCES public.pedagogical_languages(code) ON DELETE RESTRICT,
  domain_code text NOT NULL REFERENCES public.pedagogical_domains(code) ON DELETE RESTRICT,
  topic_code text NOT NULL CHECK (topic_code ~ '^[A-Z0-9]{2,16}$'),
  label text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (language_code, domain_code, topic_code),
  UNIQUE (id, language_code, domain_code)
);

CREATE TABLE public.pedagogical_tags (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+([_-][a-z0-9]+)*$'),
  label text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.pedagogical_resources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  resource_code text NOT NULL UNIQUE
    CHECK (resource_code ~ '^[A-Z]{2}-[A-Z]{3,6}-[A-Z0-9]{2,16}-(A1|A2|B1|B2|C1|C2|NC)-[0-9]{3,}$'),
  title text NOT NULL CHECK (length(btrim(title)) > 0),
  language_code text NOT NULL REFERENCES public.pedagogical_languages(code) ON DELETE RESTRICT,
  domain_code text NOT NULL REFERENCES public.pedagogical_domains(code) ON DELETE RESTRICT,
  topic_id uuid NOT NULL,
  cefr_level text CHECK (cefr_level IN ('A1','A2','B1','B2','C1','C2')),
  difficulty_code text REFERENCES public.pedagogical_difficulties(code) ON DELETE RESTRICT,
  objective_code text REFERENCES public.pedagogical_objectives(code) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','active','archived')),
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT pedagogical_resources_topic_scope_fk
    FOREIGN KEY (topic_id, language_code, domain_code)
    REFERENCES public.pedagogical_topics(id, language_code, domain_code)
    ON DELETE RESTRICT
);

CREATE TABLE public.pedagogical_resource_code_counters (
  language_code text NOT NULL REFERENCES public.pedagogical_languages(code) ON DELETE RESTRICT,
  domain_code text NOT NULL REFERENCES public.pedagogical_domains(code) ON DELETE RESTRICT,
  topic_code text NOT NULL,
  cefr_segment text NOT NULL CHECK (cefr_segment IN ('A1','A2','B1','B2','C1','C2','NC')),
  last_value bigint NOT NULL CHECK (last_value > 0),
  PRIMARY KEY (language_code, domain_code, topic_code, cefr_segment)
);

CREATE TABLE public.pedagogical_resource_quizzes (
  resource_id uuid NOT NULL REFERENCES public.pedagogical_resources(id) ON DELETE RESTRICT,
  quiz_id text NOT NULL REFERENCES public.quizzes(id) ON DELETE RESTRICT,
  PRIMARY KEY (resource_id, quiz_id),
  UNIQUE (quiz_id)
);

CREATE TABLE public.pedagogical_resource_exercises (
  resource_id uuid NOT NULL REFERENCES public.pedagogical_resources(id) ON DELETE RESTRICT,
  exercise_id uuid NOT NULL REFERENCES public.exercises(id) ON DELETE RESTRICT,
  PRIMARY KEY (resource_id, exercise_id),
  UNIQUE (exercise_id)
);

CREATE TABLE public.pedagogical_resource_lessons (
  resource_id uuid NOT NULL REFERENCES public.pedagogical_resources(id) ON DELETE RESTRICT,
  lesson_id uuid NOT NULL REFERENCES public.lessons(id) ON DELETE RESTRICT,
  PRIMARY KEY (resource_id, lesson_id),
  UNIQUE (lesson_id)
);

CREATE TABLE public.pedagogical_resource_tags (
  resource_id uuid NOT NULL REFERENCES public.pedagogical_resources(id) ON DELETE RESTRICT,
  tag_id uuid NOT NULL REFERENCES public.pedagogical_tags(id) ON DELETE RESTRICT,
  PRIMARY KEY (resource_id, tag_id)
);

CREATE INDEX idx_pedagogical_resources_filters
  ON public.pedagogical_resources(language_code, domain_code, cefr_level, difficulty_code, status);
CREATE INDEX idx_pedagogical_resources_topic
  ON public.pedagogical_resources(topic_id);
CREATE INDEX idx_pedagogical_resource_quizzes_resource
  ON public.pedagogical_resource_quizzes(resource_id);
CREATE INDEX idx_pedagogical_resource_exercises_resource
  ON public.pedagogical_resource_exercises(resource_id);
CREATE INDEX idx_pedagogical_resource_lessons_resource
  ON public.pedagogical_resource_lessons(resource_id);
CREATE INDEX idx_pedagogical_resource_tags_tag
  ON public.pedagogical_resource_tags(tag_id);

CREATE OR REPLACE FUNCTION public.next_pedagogical_resource_code(
  p_language_code text,
  p_domain_code text,
  p_topic_code text,
  p_cefr_level text
)
RETURNS text
LANGUAGE plpgsql
VOLATILE
SECURITY INVOKER
SET search_path = pg_catalog, public
AS $function$
DECLARE
  v_number bigint;
  v_segment text := coalesce(nullif(upper(p_cefr_level), ''), 'NC');
BEGIN
  IF upper(p_language_code) !~ '^[A-Z]{2}$'
     OR upper(p_domain_code) !~ '^[A-Z]{3,6}$'
     OR upper(p_topic_code) !~ '^[A-Z0-9]{2,16}$'
     OR v_segment NOT IN ('A1','A2','B1','B2','C1','C2','NC') THEN
    RAISE EXCEPTION 'Invalid pedagogical code segment' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.pedagogical_resource_code_counters AS counters
    (language_code, domain_code, topic_code, cefr_segment, last_value)
  VALUES
    (lower(p_language_code), upper(p_domain_code), upper(p_topic_code), v_segment, 1)
  ON CONFLICT (language_code, domain_code, topic_code, cefr_segment)
  DO UPDATE SET last_value = counters.last_value + 1
  RETURNING last_value INTO v_number;

  RETURN upper(p_language_code) || '-' || upper(p_domain_code) || '-' ||
         upper(p_topic_code) || '-' || v_segment || '-' ||
         CASE WHEN length(v_number::text) < 3 THEN lpad(v_number::text, 3, '0') ELSE v_number::text END;
END;
$function$;

CREATE OR REPLACE FUNCTION public.prevent_pedagogical_resource_code_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public
AS $function$
BEGIN
  IF NEW.resource_code IS DISTINCT FROM OLD.resource_code THEN
    RAISE EXCEPTION 'resource_code is immutable' USING ERRCODE = '23000';
  END IF;
  RETURN NEW;
END;
$function$;

CREATE TRIGGER pedagogical_resources_code_immutable
BEFORE UPDATE OF resource_code ON public.pedagogical_resources
FOR EACH ROW EXECUTE FUNCTION public.prevent_pedagogical_resource_code_change();

INSERT INTO public.pedagogical_languages(code, label) VALUES ('it', 'Italiano');
INSERT INTO public.pedagogical_domains(code, label) VALUES
  ('GRAM','Grammatica'), ('CONJ','Coniugazione'), ('VOC','Vocabolario'),
  ('COMPR','Comprensione'), ('EXPR','Espressione'), ('CULT','Cultura'),
  ('ORTHO','Ortografia'), ('FONC','Fonologia');
INSERT INTO public.pedagogical_difficulties(code, label, description, position) VALUES
  ('D1','Découverte','Reconnaissance élémentaire',1),
  ('D2','Facile','Application guidée',2),
  ('D3','Intermédiaire','Distinction et application',3),
  ('D4','Avancé','Combinaison de plusieurs règles',4),
  ('D5','Expert','Mobilisation en contexte complexe',5);
INSERT INTO public.pedagogical_objectives(code, label) VALUES
  ('RECOGNIZE','Reconnaître'), ('IDENTIFY','Identifier'),
  ('SELECT','Sélectionner'), ('APPLY','Appliquer'),
  ('PRODUCE','Produire'), ('ANALYZE','Analyser'), ('EVALUATE','Évaluer');

-- The registry is intentionally not exposed to browser roles in this schema-only
-- phase. Access policies and application integration are separate, audited work.
DO $privileges$
DECLARE
  v_table text;
BEGIN
  FOREACH v_table IN ARRAY ARRAY[
    'pedagogical_languages','pedagogical_domains','pedagogical_difficulties',
    'pedagogical_objectives','pedagogical_topics','pedagogical_tags',
    'pedagogical_resources','pedagogical_resource_code_counters',
    'pedagogical_resource_quizzes','pedagogical_resource_exercises',
    'pedagogical_resource_lessons','pedagogical_resource_tags'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', v_table);
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC, anon, authenticated', v_table);
    EXECUTE format('GRANT ALL ON TABLE public.%I TO service_role', v_table);
  END LOOP;
END;
$privileges$;

REVOKE ALL ON FUNCTION public.next_pedagogical_resource_code(text,text,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.next_pedagogical_resource_code(text,text,text,text) TO service_role;
REVOKE ALL ON FUNCTION public.prevent_pedagogical_resource_code_change() FROM PUBLIC, anon, authenticated, service_role;
