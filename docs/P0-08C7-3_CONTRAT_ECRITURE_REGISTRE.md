# P0-08C.7.3 — Contrat d'écriture du registre pédagogique

## RPC

`public.save_pedagogical_resource(...)` est l'unique point d'entrée navigateur pour créer ou modifier une famille. Les tables du registre restent sans droits directs d'insertion, mise à jour ou suppression pour `anon` et `authenticated`.

## Autorisations

- Administrateur : portée globale, y compris la création d'une famille sans ressource liée.
- Professeur : rôle serveur `teacher` requis ; chaque ressource déjà liée et chaque ressource demandée doit être gérable selon les règles natives du module et les affectations de classe actives.
- Étudiant : refus systématique.
- Une famille sans ressource ne peut pas être créée ou laissée par un professeur.

## Contrat des paramètres

- Métadonnées : titre, langue, domaine, thème, niveau CECRL, difficulté, objectif et statut.
- `p_resource_id = NULL` crée une famille ; sinon la famille existante est modifiée.
- `p_links = NULL` conserve les liaisons actuelles lors d'une modification. Un objet JSON fourni remplace intégralement les listes `quiz_ids`, `exercise_ids` et `lesson_ids`.
- `p_tag_slugs = NULL` conserve les tags actuels lors d'une modification. Un tableau fourni remplace les tags ; un tableau vide les efface.
- Le code de famille est généré côté serveur de façon atomique et n'est jamais modifiable.

## Intégrité et conservation

Les liaisons sont remplacées dans la même transaction que les métadonnées. Une ressource ne peut appartenir qu'à une famille, selon les contraintes déjà en place. Les conflits annulent toute l'opération. Les lignes sources quiz/exercice/leçon ne sont jamais modifiées. Les tentatives, réponses, notes, soumissions, versions et historiques restent intacts.

Les familles sont archivées par statut ; aucune suppression physique n'est exposée par cette RPC. Les tags doivent exister et être actifs. Le thème doit correspondre à la langue et au domaine fournis.

## Tests

Le workflow PostgreSQL 16 éphémère vérifie la création professeur dans sa classe, le refus interclasse, la conservation des liaisons lors d'une mise à jour de métadonnées, le refus étudiant, la création admin sans ressource, la génération du segment `NC` et l'absence de modification des lignes sources.

Aucune migration n'est appliquée à Supabase hébergé et aucune donnée de production n'est touchée.