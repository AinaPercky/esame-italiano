# P0-08C.8.48 — Intégration frontend du référentiel de compétences

## Objectif

Ajouter la sélection de plusieurs compétences secondaires dans l'éditeur du registre pédagogique, tout en maintenant le thème principal séparé et sans changer les contenus sources.

## Changements frontend

- `pedagogicalRegistryService` utilise la RPC `save_pedagogical_resource_v2` pour sauvegarder famille, liens, tags et compétences dans la même transaction.
- Le service charge les options du registre et les options de compétences par RPC dédiées.
- Le catalogue charge les associations de compétences en un seul appel groupé par page (`get_pedagogical_resource_competency_map`), pas une requête par carte.
- Les familles et leurs cartes affichent les compétences secondaires.
- L'éditeur utilise des cases à cocher multi-sélection, adaptées au mobile.
- Les compétences inactives déjà associées restent visibles et sélectionnées ; elles ne peuvent pas être nouvellement attribuées.
- Le thème principal reste le champ `topic_id` et n'est pas remplacé par une compétence.

## RPC requises

La migration candidate ajoute :
- `get_pedagogical_competency_options()` — options pour administrateurs/professeurs ;
- `get_pedagogical_resource_competency_map(uuid[])` — associations groupées limitées aux familles gérables par l'utilisateur ;
- `save_pedagogical_resource_v2(..., uuid[])` — sauvegarde atomique.

Les tables restent sans grants directs de lecture/écriture aux rôles navigateur. Les fonctions de lecture sont SECURITY DEFINER, non accessibles à anon/PUBLIC, avec contrôle explicite de l'identité et du rôle.

## Ordre de déploiement obligatoire

1. Revue et fusion de la PR backend #307.
2. Application de la migration sur un environnement de staging dédié, puis vérification des advisors et des permissions.
3. Déploiement frontend de cette PR #308.
4. Tests de non-régression sur l'éditeur, les familles existantes, les liens quiz/exercice/leçon, les tags et les droits de classe.

Ne pas déployer le frontend avant que les RPC v2 et les deux RPC de lecture soient présentes : le code utilise explicitement ces fonctions et ne masque pas une erreur par un fallback silencieux vers v1.

## Validation / limites

- La PR est une branche fille de la PR backend #307 ; elle ne doit pas être fusionnée avant la migration backend.
- La migration officielle est générée par `supabase migration new` dans le workflow CI. Elle sera commise dans la PR backend après obtention du nom exact produit par le CLI.
- Aucun seed de compétences ni attribution CECR automatique.
- Aucune donnée de production ni ressource source modifiée.
