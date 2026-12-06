# P0-08C.8.27 — Audit des dépendances des quiz au contenu identique

**Statut :** audit en lecture seule terminé  
**Date :** 6 décembre 2026  
**Projet Supabase :** italian_exam  
**Périmètre :** deux paires de quiz dont les questions sont identiques hors identifiants internes

## 1. Objectif

Vérifier si les deux enregistrements de chaque paire sont référencés par des classes, des lancements, des tentatives, des résultats, des évaluations, des droits de reprise ou le registre pédagogique. Aucun enregistrement n'a été modifié.

## 2. Tables et colonnes examinées

Les clés étrangères et colonnes métier identifiées dans le schéma incluent :
- `quizzes.class_id` et `quizzes.class_ids`
- `quiz_launches.quiz_id`
- `quiz_participants.quiz_id`
- `quiz_attempts.quiz_id`
- `quiz_submissions.quiz_id`
- `quiz_question_evaluations.quiz_id`
- `quiz_launch_question_evaluations.quiz_id`
- `quiz_retry_grants.quiz_id`
- `pedagogical_resource_quizzes.quiz_id`
- `written_exam_questions.source_quiz_id`

Les tables de lancement, participation, tentatives, soumissions, évaluations, droits de reprise et registre pédagogique ne contiennent aucune référence directe aux quatre IDs contrôlés.

## 3. Résultats par paire

### 3.1 La cucina e le ricette

| Champ | Quiz A | Quiz B |
|---|---|---|
| ID | `707740ef-c7cc-40a1-ae4d-66a059c94b5c` | `quiz_1791818650435_hz6g` |
| Statut | `closed` | `launched` |
| `class_id` | `3045429f-2910-4cb0-be3b-8da27b446661` | `da9e261a-4158-4de4-946a-1a913ae7474a` |
| Classe résolue dans `classes` | aucune | aucune |
| Lancements / participants / tentatives / soumissions | 0 | 0 |
| Évaluations / droits de reprise / liens pédagogiques | 0 | 0 |
| Références depuis les questions d'examens écrits | 0 | 0 |

**Constat :** les deux quiz pointent vers deux identifiants de classe distincts qui ne correspondent à aucune ligne de la table actuelle `classes`. Aucune activité étudiante ou référence de lancement n'a été trouvée dans les tables auditées. Le statut `launched` du second quiz ne correspond à aucun lancement enregistré dans `quiz_launches` ; il faut le traiter comme un état historique de la ligne, pas comme preuve d'une session existante.

### 3.2 Pronomi COD/COI (presente) — Esercizio 3

| Champ | Quiz A | Quiz B |
|---|---|---|
| ID | `a877b31f-a386-4a84-a135-118a904773fd` | `ebae7928-6fad-459d-bd66-be163e113c9a` |
| Statut | `draft` | `draft` |
| `class_id` | `324e053d-1e85-43c3-a384-74a7fe902f3a` | `324e053d-1e85-43c3-a384-74a7fe902f3a` |
| Classe résolue | Vianova A2 online | Vianova A2 online |
| `class_ids` | même classe | même classe |
| Lancements / participants / tentatives / soumissions | 0 | 0 |
| Évaluations / droits de reprise / liens pédagogiques | 0 | 0 |
| Références depuis les questions d'examens écrits | 0 | 0 |

**Constat :** les deux quiz sont affectés à la même classe existante « Vianova A2 online ». Aucun lancement, participant, essai, résultat, évaluation ou droit de reprise n'est actuellement référencé par ces IDs dans les tables contrôlées.

## 4. Conclusion sur la déduplication

L'audit ne montre aucune activité étudiante ou référence pédagogique directe dans les tables contrôlées. Cela réduit le risque technique visible, mais ne suffit pas à autoriser une suppression ou une fusion :

1. Les deux quiz de cuisine portent des références de classe différentes et orphelines ; il faut comprendre leur provenance et leur historique avant toute décision.
2. Les deux quiz COD/COI sont associés à la même classe, même si leur contenu est identique ; leur duplication peut être récente ou volontaire.
3. Les états de quiz et les références indirectes éventuelles dans les exports, journaux ou systèmes externes doivent être vérifiés avant tout changement.
4. Aucun ID ne doit être supprimé ou réécrit à ce stade.

**Recommandation :** conserver les quatre enregistrements. Pour le catalogue pédagogique, les traiter comme contenus équivalents/dupliqués avec identifiants distincts, sans déduplication destructive. Une éventuelle consolidation doit être un chantier séparé, avec décision explicite et plan de compatibilité.

## 5. Actions de suivi proposées

- Examiner l'origine des deux anciens `class_id` de la paire cuisine et les journaux/exports historiques disponibles.
- Décider si la paire COD/COI doit être conservée comme doublon ou si un seul quiz doit être présenté dans la bibliothèque, sans supprimer l'autre ID.
- Si une consolidation est décidée, préparer d'abord une stratégie de redirection/alias et de préservation des références historiques ; ne pas modifier les tentatives ou résultats.
- Reprendre ensuite le registre pédagogique avec les IDs existants.

## 6. Sécurité

- Toutes les requêtes étaient des `SELECT`.
- Aucun `INSERT`, `UPDATE`, `DELETE`, DDL ou migration.
- Aucun quiz, classe, historique, résultat ou identifiant n'a été modifié.
- Audit documentaire uniquement ; PR en brouillon et non fusionnée.
