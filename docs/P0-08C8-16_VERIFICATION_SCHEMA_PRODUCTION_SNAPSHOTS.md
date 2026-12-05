# P0-08C.8.16 — Vérification du schéma réel et des invariants historiques

Date : 5 décembre 2026  
Statut : audit SQL en lecture seule de Supabase production et révision du plan — aucune écriture.

## 1. Objet

Vérifier les contraintes réellement installées en production avant d'écrire une migration de snapshots. Les migrations du dépôt ne suffisent pas à déduire le schéma actif, car plusieurs migrations historiques ont réconcilié des structures divergentes.

Projet interrogé en lecture seule : `lkgrthomtxbupquodgwc`.

## 2. Volumétrie observée

| Table | Lignes | Données sans lien/snapshot |
|---|---:|---:|
| `quiz_launches` | 25 | 15 snapshots NULL |
| `quiz_participants` | 341 | 0 launch_id NULL |
| `quiz_attempts` | 445 | 0 launch_id NULL |
| `quiz_submissions` | 1 184 | 976 snapshots NULL |
| `quiz_question_evaluations` | 4 211 | — |

Ces valeurs sont un instantané de l'audit du 5 décembre 2026 ; elles ne sont pas des objectifs ni des valeurs fixes.

**Règle de conservation :** les 15 lancements sans snapshot et les 976 soumissions sans snapshot restent inchangés. Il est impossible de déduire avec certitude leur contenu exact à partir du quiz courant.

## 3. Contraintes réelles vérifiées

### 3.1 `quiz_participants`

La clé primaire installée est :

`PRIMARY KEY (quiz_id, student_id)`

Un index unique supplémentaire existe sur `(launch_id, student_id)`.

Conséquence : le modèle courant ne conserve qu'une ligne de participant par couple quiz/élève. Lors d'une relance, l'upsert sur `(quiz_id, student_id)` déplace la ligne de participant vers le nouveau lancement. Le produit ne permet donc pas à un même élève de conserver deux participations indépendantes et simultanées au même quiz.

**Correction du plan :** ne pas exiger deux participations simultanées au même quiz pour un même élève sans refonte explicite de la clé primaire, des RPC de présence et du cycle de seconde chance. Le test adapté doit couvrir deux lancements successifs avec snapshots A puis B, et vérifier qu'une ancienne session ne peut jamais être soumise sur le nouveau lancement.

### 3.2 Tentatives et soumissions

- `quiz_attempts` possède une contrainte unique `(quiz_id, student_id, attempt_number)`.
- `quiz_submissions` possède un index unique `(quiz_id, student_id, attempt_number)`.

Le numéro de tentative est donc global au quiz/élève, pas limité à un lancement. La migration ne doit pas redéfinir cette numérotation sans analyser les historiques et les règles de meilleure note.

### 3.3 Évaluations question par question

`quiz_question_evaluations` possède une contrainte unique :

`(quiz_id, student_id, attempt_number, question_id)`

Aucune colonne `launch_id` n'est actuellement installée sur cette table.

L'ajout éventuel d'un lien de lancement doit être compatible avec les 4 211 évaluations existantes. Elles ne doivent pas être rattachées rétroactivement à un lancement par simple approximation.

### 3.4 Snapshots

- `quiz_launches.questions_snapshot` existe et reste nullable.
- `quiz_submissions.questions_snapshot` existe et reste nullable.
- Les snapshots complets sont interdits en lecture directe aux rôles clients.
- Le trigger actuel capture sur INSERT ; il ne constitue pas, à lui seul, une protection contre UPDATE.

Une future protection d'immuabilité devra préserver les snapshots NULL historiques et ne pas bloquer les opérations de maintenance privilégiées explicitement contrôlées.

## 4. Définitions SQL de production vérifiées

Les définitions actives confirment les écarts suivants :

1. `evaluate_quiz_question(text,text,text)` charge `quizzes.questions` et recherche le lancement actif le plus récent seulement pour vérifier la présence. La question corrigée vient du quiz courant, pas du snapshot.
2. `submit_quiz_presence_submission(jsonb)` sélectionne le lancement actif le plus récent par `quiz_id`, puis note à partir de `questions_snapshot` avec fallback vers `quizzes.questions` si le snapshot est NULL.
3. `get_student_active_launch(text)` retourne le lancement actif le plus récent et une projection assainie du snapshot.
4. `launch_quiz_with_presence(text)` crée une ligne `quiz_launches`, puis fait un upsert des participants sur la clé `(quiz_id, student_id)`.
5. `launch_quiz_and_clear_missed(text)` conserve un chemin legacy distinct ; il ne crée pas systématiquement de ligne de lancement pour les quiz legacy.
6. `submit_quiz_submission(jsonb)` authentifié utilise `quiz_grade_all(q.id, answers)`, qui lit le contenu courant du quiz.

## 5. Invariant de notation supplémentaire

Le snapshot courant ne contient que le tableau des questions. Or la soumission stricte utilise `v_quiz.total_points` pour calculer le maximum et normaliser la note.

Si le professeur modifie `total_points` après le lancement, les questions peuvent provenir du snapshot A alors que le dénominateur de notation provient du quiz B.

Le contrat cible doit donc figer les métadonnées qui influencent la notation, au minimum :
- les questions et leurs points ;
- le total de points utilisé pour la normalisation.

Deux options à évaluer avant migration :
- ajouter `total_points_snapshot NUMERIC` à `quiz_launches` ;
- ou ajouter un objet `grading_snapshot JSONB` versionné contenant questions et total de points.

Ne pas modifier le format historique `questions_snapshot` sans vérifier tous ses consommateurs.

## 6. Tests révisés

La matrice de tests de l'étape suivante doit inclure :

| Scénario | Résultat attendu |
|---|---|
| Lancement L1 avec questions A / total A | Snapshot A et total A persistés |
| Modification du quiz en B après L1 | La correction et la note L1 restent calculées avec A |
| Clôture L1 puis lancement L2 avec B | L2 utilise B ; L1 reste historiquement A |
| Soumission tardive avec L1 après création de L2 | Refus explicite, jamais de bascule silencieuse vers L2 |
| Tentative sur L2 | Lancement et snapshot B obligatoires |
| Évaluations historiques sans launch_id | Conservées sans rattachement artificiel |
| Snapshots NULL historiques | Restent NULL |
| Modification directe d'un snapshot non NULL | Refusée pour les rôles non privilégiés |
| Modification de total_points après lancement | Le dénominateur du lancement ne change pas |
| Meilleure note et retry | Numérotation globale et règles actuelles conservées |
| Accès aux snapshots bruts | Refus pour les rôles élèves et anonymes |

Les tests de concurrence doivent correspondre à l'invariant réel du modèle : relance séquentielle, soumission tardive et concurrence de soumission/clôture ; ne pas simuler un second participant simultané qui violerait la clé primaire actuelle.

## 7. Décisions d'architecture à conserver

- Pas de migration de clé primaire `quiz_participants` dans le premier lot.
- Pas de rattachement rétroactif des évaluations ou snapshots historiques.
- Pas de modification des notes, réponses, tentatives, soumissions ou autorisations.
- Pas de fusion des parcours public et authentifié.
- Pas de modification de production dans cette étape.

## 8. Prochaine étape technique

Créer un banc de tests PostgreSQL éphémère reproduisant les contraintes réelles ci-dessus. Ensuite, implémenter les RPC basées sur un `launch_id` explicite et un snapshot de notation complet, avec tests avant/après modification du quiz.

La migration de production ne sera envisagée qu'après réussite de tous les tests, revue du diff et autorisation ciblée.
