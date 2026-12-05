# P0-08C.8.18 — Contrat d'implémentation des snapshots de lancement

Date : 5 décembre 2026  
Statut : conception détaillée issue de la cartographie frontend/backend et du banc PostgreSQL P0-08C.8.17. Aucune migration ni écriture en production.

## 1. Objectif

Faire du lancement explicitement identifié la source de vérité de la correction pour les quiz privés suivis par présence stricte. Une session commencée sur L1 ne doit jamais être corrigée ou soumise sur L2, même si le professeur a entre-temps modifié le quiz ou relancé une nouvelle session.

Le périmètre initial ne modifie pas le parcours public et ne refond pas la clé primaire des participants.

## 2. Contrat de données

### 2.1 Snapshot de notation

Conserver le format existant de `quiz_launches.questions_snapshot` et ajouter une colonne additive :

- `total_points_snapshot NUMERIC`, nullable pour compatibilité historique.

Pour tout nouveau lancement strict privé :
- le snapshot questions est capturé depuis `quizzes.questions` au moment de l'insertion du lancement ;
- le total est capturé depuis `quizzes.total_points` dans la même transaction ;
- les deux valeurs sont immuables pour les rôles applicatifs ;
- aucune tentative de remplir les snapshots historiques NULL.

Pour les lancements historiques où l'un des deux champs reste NULL, conserver un chemin de compatibilité explicitement limité à cet ancien lancement. Ne jamais emprunter le snapshot d'un autre lancement.

### 2.2 Participants et tentatives

Conserver les contraintes vérifiées en production :
- `quiz_participants PRIMARY KEY (quiz_id, student_id)` ;
- index unique `(launch_id, student_id)` ;
- `quiz_attempts UNIQUE (quiz_id, student_id, attempt_number)` ;
- `quiz_submissions UNIQUE (quiz_id, student_id, attempt_number)` ;
- `quiz_question_evaluations UNIQUE (quiz_id, student_id, attempt_number, question_id)`.

La relance déplace la ligne de participation du même élève vers L2. Elle ne doit pas déplacer les tentatives ou soumissions historiques. Les numéros de tentative restent globaux par quiz/élève.

Ne pas ajouter ni rétro-remplir `launch_id` dans les 4 211 évaluations historiques de questions.

## 3. Contrat RPC

### 3.1 Correction immédiate

Créer une RPC privée authentifiée, par exemple :

`evaluate_quiz_launch_question(p_launch_id UUID, p_question_id TEXT, p_answer TEXT)`

Règles :
1. retrouver le lancement exact par `p_launch_id` ;
2. vérifier le quiz et la participation de l'élève au même `launch_id` ;
3. refuser un lancement clôturé, remplacé ou une participation déplacée ;
4. récupérer la question dans `questions_snapshot` quand elle existe ;
5. utiliser le `total_points_snapshot` pour les métadonnées de notation quand nécessaire ;
6. pour un lancement historique sans snapshot, appliquer uniquement la compatibilité historique de ce lancement ;
7. retourner le même contrat de feedback que l'actuelle `evaluate_quiz_question`, sans exposer le snapshot complet.

La RPC actuelle `evaluate_quiz_question` reste disponible pour les parcours legacy qui ne portent pas de lancement. Le parcours public reste séparé.

### 3.2 Soumission finale

Faire évoluer `submit_quiz_presence_submission(jsonb)` pour exiger un `launch_id` explicite pour tout parcours présence.

La fonction doit :
- charger le lancement exact, jamais « le dernier lancement actif par quiz » ;
- vérifier que le participant courant est toujours attaché à ce lancement ;
- refuser une soumission L1 après clôture ou déplacement de participation vers L2 ;
- calculer la note à partir du snapshot L1 et de son total de points figé ;
- conserver les règles actuelles de retry, meilleure note, numérotation globale et idempotence ;
- enregistrer le `launch_id` exact dans tentative et soumission ;
- ne jamais accepter un `questions_snapshot` ou un score calculé fourni par le navigateur comme source de vérité.

Les anciennes soumissions dont le snapshot est NULL restent inchangées.

## 4. Contrat frontend

### 4.1 Cycle de lancement strict

Dans `StudentSpaceView.tsx`, le flux actuel :
1. récupère `getStudentActiveLaunch(quizId)` ;
2. confirme `activeLaunch.launch.id` ;
3. attend le délai d'initialisation ;
4. relit le lancement et vérifie que son ID n'a pas changé ;
5. appelle actuellement `startQuizSession(launchQuiz, ...)` sans conserver l'ID.

Évolution :
- transmettre `launch.id` à `startQuizSession` ;
- le conserver dans l'état de session active ;
- le transmettre à chaque correction immédiate ;
- le transmettre à `dataService.submitQuiz`, puis à `submitQuizPresenceSubmission`.

### 4.2 Brouillons et reprise

Le brouillon actuel est indexé principalement par élève + quiz. Cela permet de restaurer les réponses d'un lancement précédent dans une relance.

Pour les quiz stricts, isoler le brouillon par `student_id + quiz_id + launch_id`. À la reprise :
- restaurer les réponses uniquement si le launch ID correspond ;
- ne jamais réutiliser les réponses de L1 pour L2 ;
- conserver la compatibilité des clés legacy pour les quiz sans présence stricte ;
- supprimer le brouillon du lancement après soumission réussie, selon le comportement actuel.

### 4.3 Parcours inchangés

- quiz publics : RPC publiques existantes, aucun launch ID ;
- tutoriels : correction locale existante ;
- quiz legacy sans lancement : correction et soumission legacy existantes ;
- seconde chance autorisée : transmettre le launch ID associé à l'autorisation.

## 5. Sécurité

- Les snapshots bruts contiennent les corrigés : aucun droit SELECT direct pour `anon` ou `authenticated`.
- `get_student_active_launch` continue de retourner uniquement une projection élève assainie.
- Les nouvelles RPC sont `SECURITY DEFINER`, `search_path` fixé et EXECUTE limité aux rôles nécessaires.
- Le navigateur ne décide ni du launch ID actif, ni du barème, ni de la note finale.
- Les contrôles de propriétaire/élève et d'appartenance restent côté serveur.

## 6. Plan de réalisation

1. Migration SQL additive : colonne du total, capture transactionnelle, immuabilité, RPC de correction launch-aware et évolution de soumission.
2. Tests SQL : remplacer progressivement le résolveur de test P0-08C.8.17 par les vraies fonctions et appliquer la migration dans PostgreSQL jetable.
3. Frontend : propagation du launch ID et isolation des brouillons.
4. Tests de non-régression : quiz public, legacy, retry, meilleure note, timeout, clôture concurrente et reprise après rafraîchissement.
5. Revue de sécurité des privilèges, des snapshots et des erreurs.
6. PR de code puis CI complète.
7. Déploiement production uniquement après revue et autorisation explicite ciblée.

## 7. Scénarios bloquants

| Scénario | Résultat attendu |
|---|---|
| L1 lancé sur A / 20 points, puis quiz modifié en B / 50 | Correction et barème L1 restent A / 20 |
| L1 clôturé, L2 lancé sur B / 50 | L2 corrige B / 50 |
| Soumission tardive portant L1 après L2 | Refus explicite ; aucune soumission sur L2 |
| Rafraîchissement pendant L1 | Brouillon restauré seulement pour L1 |
| Relance L2 après brouillon L1 | Brouillon L1 non réutilisé |
| Snapshot historique NULL | Aucun backfill ni emprunt d'un snapshot courant |
| Retry autorisé | Launch ID explicitement associé au retry |
| Quiz public | Aucun changement de comportement |
| Modification de `total_points` après lancement | Dénominateur inchangé pour ce lancement |

## 8. Limites de cette étape

Ce document ne modifie aucun schéma, aucune donnée et aucune autorisation de production. Le helper SQL du banc P0-08C.8.17 reste exclusivement un helper de test ; il ne constitue pas une implémentation de production.
