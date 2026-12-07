# P0-08C.8.39 — Contrat de migration additive des compétences

## Statut et périmètre

Document de conception uniquement. Aucun SQL de ce document n'a été exécuté sur Supabase. Aucune donnée de production n'a été modifiée. La migration ne pourra être créée/appliquée qu'après revue et validation humaine du référentiel de compétences, des signatures RPC et des tests.

Références de conception : audits P0-08C.8.37 (schéma) et P0-08C.8.38 (usages applicatifs et permissions).

## 1. Invariants métier

1. `pedagogical_resources.topic_id` reste le thème principal unique.
2. Une ressource peut porter zéro, une ou plusieurs compétences secondaires.
3. Une compétence est réutilisable sur plusieurs ressources.
4. `objective_code` reste un objectif générique ; il n'est pas converti en compétence.
5. Les tags restent indépendants et ne sont pas copiés automatiquement en compétences.
6. Les niveaux CECR existants et les hypothèses non validées restent inchangés.
7. Les IDs, codes, contenus, liens quiz/exercices/leçons, historiques et affectations de classes sont conservés.
8. Une leçon publiée sans affectation ne devient jamais globalement visible. La disponibilité continue d'être décidée par `private.lesson_is_available_to_current_user` et les règles natives de classe.
9. Une absence de champ de compétences dans une requête ancienne ne doit jamais effacer les relations existantes.

## 2. Schéma cible proposé

### `public.pedagogical_competencies`

| Colonne | Type proposé | Règle |
|---|---|---|
| id | uuid | PK, génération côté DB |
| code | text | NOT NULL, UNIQUE, stable et non localisé |
| label | text | NOT NULL |
| description | text | nullable |
| domain_code | text | nullable, référence logique au domaine si le référentiel le confirme |
| is_active | boolean | NOT NULL DEFAULT true |
| created_at | timestamptz | NOT NULL DEFAULT now() |
| updated_at | timestamptz | NOT NULL DEFAULT now() |

Aucun enregistrement de compétence ne doit être inséré dans cette migration. Les codes, libellés, domaines et descriptions seront définis dans une étape de taxonomie validée.

### `public.pedagogical_resource_competencies`

| Colonne | Type proposé | Règle |
|---|---|---|
| resource_id | uuid | NOT NULL, FK vers `pedagogical_resources(id)`, ON DELETE RESTRICT |
| competency_id | uuid | NOT NULL, FK vers `pedagogical_competencies(id)`, ON DELETE RESTRICT |
| position | integer | NOT NULL, >= 0 |
| created_at | timestamptz | NOT NULL DEFAULT now() |

- PK composée : `(resource_id, competency_id)`.
- Index secondaire sur `(competency_id, resource_id)` pour le filtre catalogue.
- Index de tri sur `(resource_id, position)` (la PK couvre déjà le préfixe resource_id).
- Pas de cascade delete. La suppression physique d'une compétence liée est refusée ; désactivation via `is_active=false`.
- Une unicité de position par ressource peut être ajoutée si l'interface exige un ordre strict sans doublon ; sinon, ordre stable par `position, competency_id`.

## 3. SQL indicatif — non exécutable en production à ce stade

Les noms et types des clés doivent être comparés une dernière fois aux migrations de référence avant de transformer cet extrait en migration versionnée.

```sql
create table public.pedagogical_competencies (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  label text not null,
  description text,
  domain_code text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint pedagogical_competencies_code_nonblank
    check (length(btrim(code)) > 0),
  constraint pedagogical_competencies_label_nonblank
    check (length(btrim(label)) > 0)
);

create table public.pedagogical_resource_competencies (
  resource_id uuid not null
    references public.pedagogical_resources(id) on delete restrict,
  competency_id uuid not null
    references public.pedagogical_competencies(id) on delete restrict,
  position integer not null default 0 check (position >= 0),
  created_at timestamptz not null default now(),
  primary key (resource_id, competency_id)
);

create index pedagogical_resource_competencies_by_competency
  on public.pedagogical_resource_competencies (competency_id, resource_id);

alter table public.pedagogical_competencies enable row level security;
alter table public.pedagogical_resource_competencies enable row level security;

-- Pas de GRANT direct à anon/authenticated.
-- Aucun policy navigateur permissif : lecture/écriture via RPC contrôlées uniquement.
```

Attention : l'absence de GRANT direct ne remplace pas RLS ; RLS est activé en défense en profondeur. Les migrations réelles devront aussi vérifier les privilèges par défaut du projet et les ACL effectives.

## 4. Contrat RPC sans rupture

Ne pas remplacer les RPC existantes tant que les clients n'ont pas migré. Introduire une nouvelle version, par exemple :

- `get_pedagogical_registry_options_v2` : ajoute la liste des compétences actives (id, code, label, domain_code).
- `get_pedagogical_resource_catalog_v2` : ajoute les compétences liées et un filtre optionnel `p_competency_ids`; pagination et tri restent explicites.
- `save_pedagogical_resource_v2` : ajoute `p_competency_ids uuid[]`.

### Sémantique obligatoire de sauvegarde

- Paramètre omis / SQL NULL : conserver les associations de compétences actuelles.
- Tableau vide `{}` : retirer toutes les associations de compétences de cette ressource.
- Tableau non vide : remplacer uniquement les associations de compétences par la liste fournie.
- Doublons, UUID inconnus ou compétences inactives : rejeter toute l'opération.
- L'écriture de la ressource et de ses compétences doit être atomique.
- Ne jamais réutiliser `p_links` ou `p_tag_slugs` pour transporter les compétences.

Pour distinguer omission et tableau vide via PostgREST, la signature RPC doit définir un défaut NULL et le client doit omettre réellement la clé JSON quand il veut conserver. Une valeur `null` explicite peut aussi être traitée comme conservation, mais ce comportement doit être documenté et testé. Si l'API ou le générateur de types ne permet pas de garantir cette distinction, utiliser deux opérations explicites (save sans compétences / save avec remplacement des compétences) ou un indicateur dédié `p_replace_competencies boolean`.

### Sécurité des fonctions

- Préférer `SECURITY INVOKER` si les privilèges et RLS permettent d'appliquer le contrat sans élargir les droits.
- Si `SECURITY DEFINER` est indispensable, le justifier fonction par fonction ; préférer un schéma non exposé (`private`), `SET search_path = ''`, qualification de tous les objets, contrôle de `auth.uid()`, rôle réel depuis la source d'autorisation fiable et périmètre de classe.
- Révoquer explicitement `EXECUTE` à `PUBLIC` et `anon`; accorder seulement aux rôles nécessaires. Vérifier également les privilèges par défaut.
- Ne jamais prendre une valeur de `user_metadata` comme preuve d'un rôle.
- Le professeur ne peut modifier que les ressources de son périmètre. L'administrateur conserve le périmètre prévu.
- L'étudiant et l'utilisateur non authentifié ne peuvent pas appeler les RPC de gestion.

## 5. Matrice de tests SQL / sécurité

| Cas | Résultat attendu |
|---|---|
| anon appelle options/catalogue privé/save | refus |
| authenticated étudiant appelle save | refus |
| professeur autorisé sur la ressource | succès selon contrat |
| professeur hors périmètre de classe | refus sans fuite d'existence |
| administrateur autorisé | succès |
| compétence inexistante | transaction annulée |
| compétence inactive | transaction annulée |
| UUID répété dans le tableau | erreur de validation, aucune mutation |
| `p_competency_ids = NULL` / clé omise | associations conservées |
| `p_competency_ids = '{}'` | associations de compétences effacées uniquement |
| tableau valide | remplacement exact, ordre déterministe |
| erreur après suppression des anciennes liaisons | rollback complet |
| update sans `p_links` / `p_tag_slugs` | liens et tags conservés |
| update avec compétences | aucun changement des liens quiz/exercices/leçons ou tags |
| ressource source et historique | inchangés |
| leçon publiée sans classe | toujours inaccessible à l'étudiant |
| leçon publiée affectée à une classe | visible uniquement aux membres autorisés de cette classe |

Tests d'intégrité complémentaires : FK RESTRICT, unicité du code, PK composée, index présents, RLS activé, absence de privilèges directs navigateur, ACL exactes des fonctions et absence de droit EXECUTE hérité via PUBLIC.

Les tests de permissions doivent s'exécuter dans un environnement isolé avec rôles/JWT de test. Ne pas simuler ces rôles par des écritures sur les comptes ou données de production.

## 6. Tests TypeScript

### Types proposés

```ts
type RegistryCompetencyOption = {
  id: string;
  code: string;
  label: string;
  domain_code: string | null;
};

type RegistryCompetency = RegistryCompetencyOption & {
  position: number;
};

type SaveRegistryFamilyInput = {
  // undefined = conserver ; [] = vider ; valeurs = remplacer
  competencyIds?: string[];
};
```

### Cas à couvrir

1. Ancienne réponse RPC sans champ `competencies` : normaliser en tableau vide à l'affichage, sans déclencher de sauvegarde destructive.
2. Distinguer `undefined` (ne pas envoyer la clé) de `[]` (envoyer explicitement un tableau vide).
3. Refuser les UUID dupliqués côté UI, tout en conservant la validation serveur.
4. Ne permettre la sélection que des compétences actives retournées par les options.
5. Trier par `position`, puis `label` ou `id` comme départage stable.
6. Filtre catalogue mono/multi-compétences : documenter la sémantique AND ou OR et la tester ; proposition par défaut OR (au moins une compétence sélectionnée).
7. Réponse catalogue sans compétences : compatibilité avec les clients historiques.
8. Échec RPC : afficher l'erreur et conserver l'état local ; ne pas annoncer une sauvegarde réussie.
9. Vérifier qu'un update qui ne modifie pas les compétences ne transmet pas `competencyIds: []` par défaut.
10. Tests responsive du sélecteur sur mobile et tablette.

## 7. Déploiement progressif

Phase A — revue du contrat et validation humaine du référentiel, sans changement DB.

Phase B — migration additive dans une branche et une base locale/isolée ; tests SQL, RLS, ACL et génération de types.

Phase C — nouvelles RPC v2, tests d'autorisation, compatibilité des anciennes RPC inchangée.

Phase D — service TypeScript compatible v1/v2, puis interface professeur (sélection multiple, tri, affichage) et filtre catalogue.

Phase E — déploiement progressif ; observation des erreurs et comparaison des réponses v1/v2.

Phase F — retrait éventuel des anciennes RPC seulement après preuve d'absence d'appelant et validation séparée. Hors périmètre de cette PR.

## 8. Critères d'acceptation avant toute migration réelle

- Les migrations existantes confirment les types exacts des FK et les conventions de nommage.
- Le schéma cible est validé, sans insertion automatique de compétences.
- La stratégie SECURITY INVOKER/DEFINER est décidée sur preuves et ACL testées.
- Tous les cas SQL/TypeScript ci-dessus passent en environnement isolé.
- Les règles de visibilité des leçons restent inchangées.
- Aucune donnée de production n'est écrite pendant l'audit.
- PR documentaire revue ; migration d'implémentation séparée et explicitement autorisée.

## 9. Sources techniques

- Supabase — Database Functions : https://supabase.com/docs/guides/database/functions
- Supabase — Row Level Security : https://supabase.com/docs/guides/database/postgres/row-level-security
- Supabase — Advisor 0028 (SECURITY DEFINER exécutable par anon) : https://supabase.com/docs/guides/observability/advisors?queryGroups=lint&lint=0028_anon_security_definer_function_executable
- Supabase — Advisor 0029 (SECURITY DEFINER exécutable par authenticated) : https://supabase.com/docs/guides/observability/advisors?queryGroups=lint&lint=0029_authenticated_security_definer_function_executable

La recommandation Supabase actuelle est de privilégier SECURITY INVOKER et de traiter SECURITY DEFINER comme une exception contrôlée, avec search_path fixé et ACL explicites.
