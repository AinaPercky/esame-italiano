# P0-08C.8.44 — Conception de la migration additive des compétences

## Décision de sécurité après revue

La première proposition de RPC v2 en `SECURITY DEFINER` dans `public` n'est pas retenue comme architecture par défaut.

La documentation Supabase actuelle recommande `SECURITY INVOKER` et rappelle qu'une fonction `SECURITY DEFINER` dans un schéma exposé peut devenir une API privilégiée si EXECUTE est hérité de PUBLIC. L'architecture candidate est donc :

1. `public.save_pedagogical_resource_v2(...)` en `SECURITY INVOKER`, qui délègue les champs existants à `public.save_pedagogical_resource(...)` (RPC v1 déjà autorisée et contrôlée).
2. `private.replace_pedagogical_resource_competencies(uuid, uuid[])` en `SECURITY DEFINER`, strictement limitée à la table de liaison, non exposée par PostgREST, avec vérification explicite de `auth.uid()`, du rôle admin/professeur et du périmètre de la famille.
3. Tables du référentiel et de liaison avec RLS activée, sans privilèges directs `anon` ou `authenticated`. `service_role` conserve ses privilèges d'exploitation serveur habituels.

Cette séparation évite de donner à la RPC publique v2 un privilège général de contournement RLS. Le helper privé ne peut modifier que les associations de compétences et vérifie lui-même l'autorisation.

## 1. Schéma cible

### `public.pedagogical_competencies`

| Colonne | Type | Règle |
|---|---|---|
| id | uuid | PK, gen_random_uuid() |
| code | text | NOT NULL, UNIQUE, code stable |
| label | text | NOT NULL, non vide |
| description | text | NULL autorisé |
| is_active | boolean | NOT NULL, DEFAULT true |
| created_at | timestamptz | NOT NULL, DEFAULT now() |
| updated_at | timestamptz | NOT NULL, DEFAULT now() |

Aucune compétence n'est insérée dans cette migration. La taxonomie métier reste à valider séparément.

### `public.pedagogical_resource_competencies`

| Colonne | Type | Règle |
|---|---|---|
| resource_id | uuid | FK ressources, ON DELETE RESTRICT |
| competency_id | uuid | FK compétences, ON DELETE RESTRICT |
| position | integer | NOT NULL, CHECK position >= 1 |
| created_at | timestamptz | NOT NULL, DEFAULT now() |

- PK composée `(resource_id, competency_id)`.
- UNIQUE `(resource_id, position)`.
- Index secondaire commençant par `competency_id`.
- La PK fournit déjà l'index commençant par `resource_id`.
- Pas de cascade et pas de modification de lignes historiques.
- Aucun champ de compétence principale : le thème principal reste `pedagogical_resources.topic_id`.

## 2. SQL candidat — tables et privilèges

Ce SQL est un brouillon de conception, pas une migration exécutable tant que le CLI Supabase n'a pas généré le fichier de migration et que le test PostgreSQL jetable n'a pas été disponible.

```sql
CREATE TABLE public.pedagogical_competencies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE
    CHECK (code ~ '^[A-Z][A-Z0-9_]{1,47}$'),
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
```

Pas de policy RLS navigateur dans cette phase : les tables ne sont pas directement accessibles. Les accès applicatifs passeront par RPC validées et par la couche catalogue contrôlée.

## 3. Helper privé de remplacement atomique

La fonction privée reçoit une liste explicite seulement. La sémantique NULL/omission est gérée par la RPC v2 et ne doit jamais appeler le helper. Une liste vide efface les associations de cette famille uniquement.

```sql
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
  v_count integer;
  v_distinct_count integer;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentification requise.' USING ERRCODE='42501';
  END IF;

  IF p_resource_id IS NULL OR p_competency_ids IS NULL THEN
    RAISE EXCEPTION 'Paramètres obligatoires invalides.' USING ERRCODE='22023';
  END IF;

  IF NOT (private.is_admin() OR EXISTS (
    SELECT 1 FROM private.user_roles ur
    WHERE ur.user_id=auth.uid() AND ur.role='teacher'
  )) THEN
    RAISE EXCEPTION 'Rôle non autorisé.' USING ERRCODE='42501';
  END IF;

  IF NOT private.can_manage_pedagogical_resource(p_resource_id) THEN
    RAISE EXCEPTION 'Famille hors du périmètre autorisé.' USING ERRCODE='42501';
  END IF;

  IF array_position(p_competency_ids, NULL) IS NOT NULL THEN
    RAISE EXCEPTION 'Identifiant de compétence NULL interdit.' USING ERRCODE='22023';
  END IF;

  SELECT count(DISTINCT x) INTO v_distinct_count
  FROM unnest(p_competency_ids) AS x;
  IF cardinality(p_competency_ids) <> v_distinct_count THEN
    RAISE EXCEPTION 'Identifiant de compétence dupliqué.' USING ERRCODE='22023';
  END IF;

  -- Lock in deterministic order to avoid inconsistent concurrent edits.
  PERFORM c.id
  FROM public.pedagogical_competencies c
  WHERE c.id = ANY(p_competency_ids) AND c.is_active
  ORDER BY c.id
  FOR SHARE;

  SELECT count(*) INTO v_count
  FROM public.pedagogical_competencies c
  WHERE c.id = ANY(p_competency_ids) AND c.is_active;

  IF v_count <> cardinality(p_competency_ids) THEN
    RAISE EXCEPTION 'Compétence inconnue ou inactive.' USING ERRCODE='22023';
  END IF;

  DELETE FROM public.pedagogical_resource_competencies
  WHERE resource_id=p_resource_id;

  INSERT INTO public.pedagogical_resource_competencies
    (resource_id, competency_id, position)
  SELECT p_resource_id, x.competency_id, x.ordinality::integer
  FROM unnest(p_competency_ids) WITH ORDINALITY AS x(competency_id, ordinality);
END;
$function$;

REVOKE ALL ON FUNCTION
  private.replace_pedagogical_resource_competencies(uuid,uuid[])
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION
  private.replace_pedagogical_resource_competencies(uuid,uuid[])
  TO authenticated;
```

Le helper doit appartenir à un rôle serveur approprié, ne pas être exposé dans les schémas API, et conserver une liste d'objets entièrement qualifiés. Le contrôle `private.can_manage_pedagogical_resource` est réutilisé ; il ne faut pas réinventer les règles de classes.

## 4. RPC publique v2

La signature reprend exactement les 11 paramètres de la RPC v1 et ajoute `p_competency_ids uuid[] DEFAULT NULL` en dernier.

Corps normatif :

```sql
-- SECURITY INVOKER, SET search_path = ''
-- (les paramètres p_resource_id ... p_tag_slugs sont ceux de la v1)
v_id := public.save_pedagogical_resource(
  p_resource_id, p_title, p_language_code, p_domain_code, p_topic_id,
  p_cefr_level, p_difficulty_code, p_objective_code, p_status,
  p_links, p_tag_slugs
);

IF p_competency_ids IS NOT NULL THEN
  PERFORM private.replace_pedagogical_resource_competencies(
    v_id, p_competency_ids
  );
END IF;

RETURN v_id;
```

L'implémentation réelle devra être une fonction PL/pgSQL complète avec `RETURNS uuid`, `SECURITY INVOKER`, `SET search_path = ''`, les déclarations, le bloc BEGIN/END et les ACL explicites.

ACL attendues :
- `REVOKE ALL ... FROM PUBLIC, anon`
- `GRANT EXECUTE ... TO authenticated`
- aucun droit direct sur les tables pour les rôles navigateur.

La fonction v1 reste inchangée. Les exceptions du helper annulent l'ensemble de la transaction PostgreSQL, y compris la mise à jour faite par v1.

## 5. Points de compatibilité à vérifier avant migration

1. Vérifier que `authenticated` possède déjà `USAGE` sur le schéma `private`. Sinon accorder uniquement USAGE, sans grant table.
2. Vérifier que `private.can_manage_pedagogical_resource(uuid)` est exécutable par le propriétaire du helper et conserve le comportement classe/périmètre existant.
3. Vérifier les ACL de la v1 : EXECUTE pour authenticated et aucun EXECUTE anon/PUBLIC.
4. Vérifier le propriétaire des fonctions et tables après migration.
5. Vérifier que la migration ne modifie aucune table source, aucun tag, thème, niveau, historique, quiz, exercice ou leçon.
6. La fonction catalogue et options ne sera pas modifiée dans cette migration. L'exposition/filtrage des compétences sera une évolution distincte après le schéma et la RPC d'écriture.

## 6. Tests à faire dans PostgreSQL 16 jetable

Ordre de test :
1. bootstrap existant `p0_08c7_2_registry_access_bootstrap.sql` ;
2. migrations registre, lecture et écriture v1 ;
3. migration candidate compétences ;
4. test de contrat schéma `p0_08c8_41_competency_schema_contract.sql` ;
5. migration RPC v2 ;
6. test d'intégration `p0_08c8_43_competency_rpc_v2_integration.sql`.

Les tests existants #304 et #306 devront être récupérés depuis leurs branches et corrigés si les noms définitifs diffèrent. Ils ne sont pas encore exécutés.

## 7. Blocage environnemental — génération et exécution

Le CLI Supabase et PostgreSQL ne sont pas installés dans l'environnement de travail actuel ; Docker/Podman ne sont pas disponibles. Le clone GitHub local a également échoué car l'environnement ne résout pas `github.com`. Il n'est donc pas possible, dans cette session, d'exécuter la commande `supabase migration new`, de lancer PostgreSQL 16, ou de vérifier le SQL en conditions réelles.

Conformément au workflow Supabase, le fichier de migration ne doit pas être inventé avec un nom timestampé à la main. Il sera généré par `supabase migration new p0_08c8_44_competency_schema` dans un environnement disposant du CLI, puis le SQL validé y sera placé.

Aucun accès Supabase hébergé n'a été tenté. Aucun secret n'a été demandé, copié ou ajouté.

## 8. État

- Modèle relationnel : conçu.
- Architecture de sécurité : corrigée vers RPC publique INVOKER + helper privé DEFINER limité.
- SQL candidat : documenté, non appliqué.
- Fichier de migration Supabase : non créé (CLI indisponible).
- Tests PostgreSQL : non exécutés (serveur PostgreSQL/Docker indisponible).
- Production : aucune modification.
