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
