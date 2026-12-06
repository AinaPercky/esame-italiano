# P0-08C.8.28 — Recherche de l’origine des références de classes orphelines

## Objectif et périmètre

Audit strictement en lecture seule de deux références class_id conservées dans les quiz en double « La cucina e le ricette ». Aucun enregistrement n’a été modifié.

| Quiz ID | Statut | class_id |
|---|---|---|
| 707740ef-c7cc-40a1-ae4d-66a059c94b5c | closed | 3045429f-2910-4cb0-be3b-8da27b446661 |
| quiz_1791818650435_hz6g | launched | da9e261a-4158-4de4-946a-1a913ae7474a |

Dates de création : 13 octobre 2026 à 14:14:47 UTC et 12 octobre 2026 à 15:24:10 UTC.

## Résultats

### 1. Table des classes et archivage

- Aucun des deux UUID n’existe dans public.classes.
- La table classes contient un champ archived_at, mais aucune ligne correspondante n’est présente : l’hypothèse d’une classe simplement archivée dans cette table n’est pas confirmée.
- L’inspection du schéma public n’a pas révélé de table dédiée évidente nommée comme un historique, une archive ou un journal d’audit des classes.

### 2. Recherche de références croisées

Les deux UUID ont été recherchés dans les tables qui portent une référence de classe ou une activité liée aux classes. Résultat : zéro ligne dans chacune des tables suivantes :

- class_enrollments
- class_enrollment_requests
- students
- exams
- exercise_class_assignments
- lesson_class_assignments
- oral_exam_classes
- written_exam_classes
- written_exam_version_classes
- quiz_participants
- quiz_submissions

Les seules lignes retrouvées sont les deux quiz eux-mêmes dans quizzes.

### 3. Limites de l’enquête

Aucune source historique consultable dans le schéma public inspecté ne permet de retrouver le nom des anciennes classes, leurs membres ou la raison de leur disparition. L’absence de références dans les tables actuelles ne prouve pas qu’il n’y a jamais eu d’inscriptions ou d’activité : des données peuvent avoir été supprimées ou se trouver dans des systèmes/logs non exposés par ce schéma.

Le statut launched du deuxième quiz ne prouve pas qu’une session soit active : les audits précédents n’ont trouvé aucune ligne correspondante dans les tables de lancement.

## Conclusion et décision conservatoire

L’origine des deux UUID reste inconnue. Il n’est pas possible d’attribuer un ancien nom de classe ni de relier ces UUID à une classe actuelle sur la seule base des données consultées.

Aucune suppression, réaffectation, fusion ou correction de class_id n’est recommandée à ce stade. Les deux quiz et leurs identifiants doivent être conservés. Une éventuelle remédiation nécessiterait une preuve historique fiable ou une validation humaine explicite.

## Sécurité

- Requêtes SQL SELECT uniquement.
- Aucune migration, écriture, suppression ou modification de données.
- Aucune modification de la structure Supabase.
