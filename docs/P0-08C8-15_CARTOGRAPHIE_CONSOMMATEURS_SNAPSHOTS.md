# P0-08C.8.15 — Cartographie des consommateurs du snapshot de quiz

Date : 5 décembre 2026  
Statut : audit statique du dépôt et conception — aucune migration, aucun changement frontend, aucune écriture Supabase.

## 1. Résumé exécutif

L'audit confirme que le snapshot existe déjà pour le parcours strict, mais qu'il n'est pas propagé comme identifiant de contexte de bout en bout.

Trois chemins sont distincts :

1. **Privé strict_presence** : le lancement crée une ligne `quiz_launches` et le trigger capture les questions. L'élève reçoit une projection assainie du snapshot et l'utilise pour afficher les questions. En revanche, la correction immédiate continue d'appeler `evaluate_quiz_question(quiz_id, question_id, answer)`, qui lit le quiz courant. La soumission finale sélectionne elle-même le lancement actif le plus récent et note depuis son snapshot. Le feedback immédiat et la note finale peuvent donc diverger.
2. **Legacy privé / quiz historique** : le lancement passe par `launch_quiz_and_clear_missed`, sans création systématique de ligne `quiz_launches`. La correction immédiate et la soumission finale lisent le contenu courant. Le trigger de soumission capture éventuellement ce contenu au moment de l'insertion, trop tard pour représenter fidèlement le contenu affiché au lancement.
3. **Quiz public** : il utilise ses RPC dédiées (`evaluate_public_quiz_answers`, `submit_public_quiz_submission` et variantes batch selon le flux). Il n'a pas de snapshot de lancement authentifié. Ce parcours doit rester isolé dans la première implémentation.

## 2. Cartographie frontend

### 2.1 Professeur — lancement et clôture

Fichiers :
- `src/views/QuizzesAdminView.tsx`
- `src/services/dataService.ts`
- `src/services/supabaseService.ts`

Le bouton professeur appelle `dataService.launchQuiz(quizId)`.

`dataService.launchQuiz` :
- tente d'abord `supabaseService.saveQuiz(quizBeforeLaunch)` ;
- pour un quiz privé `strict_presence`, appelle `launchQuizWithPresence` ;
- sinon, appelle `launchQuizAtomically` ;
- met ensuite à jour l'état local.

La clôture suit la même séparation :
- strict privé : `closeQuizWithPresence` ;
- legacy/public : `closeQuizAtomically`.

**Point d'attention :** l'auto-sauvegarde avant lancement et clôture appelle `saveQuiz`, qui fait un `upsert` du quiz et de son tableau `questions`. Il faut donc empêcher qu'une édition concurrente ou un ancien client réécrive le contenu source pendant qu'un lancement actif est en cours, ou définir explicitement que cette écriture n'affecte que les prochains lancements. La protection ne doit pas reposer uniquement sur l'interface.

### 2.2 Élève — démarrage strict

Fichier : `src/views/StudentSpaceView.tsx`.

Le parcours strict :
1. appelle `getStudentActiveLaunch(quizId)` ;
2. obtient `launch.id` et le participant ;
3. appelle `confirmQuizPresence(launch.id)` ;
4. après le délai d'initialisation, recharge `getStudentActiveLaunch(quizId)` ;
5. vérifie que l'ID relu correspond au lancement initial ;
6. remplace `quiz.questions` par `launch.questions_snapshot` assaini ;
7. appelle `startQuizSession(launchQuiz, ...)`.

C'est une bonne protection d'affichage : le contenu présenté à l'élève est celui du snapshot strict.

**Lacune :** après `startQuizSession`, l'identifiant du lancement n'est pas conservé dans l'état de la session active. Le flux conserve essentiellement le quiz et le booléen de seconde chance. L'identifiant est donc perdu pour les appels ultérieurs de correction et de soumission.

### 2.3 Élève — correction immédiate

Dans `StudentSpaceView.tsx`, `processQuestionProgression` appelle :
- quiz public : `evaluatePublicQuizAnswers(public_id, ...)` ;
- quiz authentifié : `evaluateQuizQuestion(activeQuiz.id, questionId, answer)`.

La méthode `supabaseService.evaluateQuizQuestion` appelle la RPC `evaluate_quiz_question` avec `p_quiz_id`, `p_question_id`, `p_answer`. Aucun `launch_id` n'est transmis.

La définition auditée de cette RPC charge `quizzes.questions`, et non `quiz_launches.questions_snapshot`.

**Défaut confirmé pour strict_presence :** l'écran présente le snapshot L1, mais la correction immédiate peut noter la question de la version courante du quiz.

### 2.4 Élève — soumission finale

`StudentSpaceView.tsx` appelle `dataService.submitQuiz(...)` avec quiz ID, élève, réponses et état de seconde chance ; aucun launch ID n'est transmis explicitement.

`dataService.submitQuiz` choisit :
- `submitQuizPresenceSubmission` pour strict privé ou seconde chance autorisée ;
- `submitQuizSubmissionAtomically` pour le flux legacy habituel.

La RPC strict `submit_quiz_presence_submission` retrouve le lancement par `quiz_id`, statut actif, tri décroissant sur `launched_at`, puis note avec `questions_snapshot`. Elle ne reçoit pas l'identifiant exact utilisé à l'affichage. Cela fonctionne dans le cas simple, mais ne constitue pas un contrat stable en présence de lancements concurrents, de relances ou d'appels tardifs.

### 2.5 Persistance locale

La session quiz utilise des brouillons et une file de sauvegarde locale. L'appel final attend `quizDraftQueueRef`, puis soumet les réponses. Le contrat doit vérifier la propagation du `launch_id` à travers :
- le state React de la session ;
- le brouillon local / IndexedDB ;
- un rafraîchissement de page ou une reprise ;
- les erreurs réseau et la répétition d'une soumission.

L'ID de lancement doit être conservé avec la tentative, pas déduit du quiz ID au retour.

## 3. Cartographie SQL et contraintes observées

### 3.1 Tables concernées

| Table | Rôle | Colonnes de liaison observées |
|---|---|---|
| `quiz_launches` | Sessions de lancement | `id`, `quiz_id`, `status`, `launched_at`, `questions_snapshot` |
| `quiz_participants` | Présence et autorisation par lancement | `id`, `launch_id`, `quiz_id`, `student_id`, statut |
| `quiz_attempts` | Tentatives détaillées | `id`, `quiz_id`, `launch_id`, `participant_id`, `student_id`, `attempt_number`, réponses, feedback |
| `quiz_submissions` | Historique / résultats | `id`, `quiz_id`, `student_id`, `launch_id`, `attempt_number`, `questions_snapshot` |
| `quiz_retry_grants` | Autorisations de seconde chance | `quiz_id`, `student_id`, `launch_id`, consommation et expiration |
| `quiz_question_evaluations` | Corrections par question | relation actuelle à vérifier en détail avant ajout de `launch_id` |

Les migrations historiques ajoutent `launch_id` de façon additive et conservent NULL sur les lignes anciennes dont le rattachement n'est pas certain.

### 3.2 Snapshots

Migration de référence : `20261120150000_add_quiz_submission_questions_snapshot.sql`.

Elle :
- ajoute `quiz_launches.questions_snapshot` ;
- capture les questions par trigger `BEFORE INSERT` sur `quiz_launches` ;
- interdit l'accès direct des rôles clients à la colonne snapshot brute ;
- renvoie une projection assainie via `get_student_active_launch` ;
- donne priorité au snapshot du lancement lors de la création d'une soumission strict ;
- conserve le fallback historique vers `quizzes.questions` lorsque le lancement n'est pas trouvé.

La capture sur INSERT n'établit pas, à elle seule, une immutabilité sur UPDATE. Une protection SQL explicite doit interdire la modification d'un snapshot non NULL, sauf chemin de maintenance très restreint si nécessaire.

### 3.3 RPC du parcours authentifié

| RPC | Fonction observée | Contrat cible |
|---|---|---|
| `launch_quiz_with_presence(text)` | Crée le lancement strict et ses participants | Retourner un launch ID stable et capturer le snapshot dans la même transaction |
| `get_student_active_launch(text)` | Sélectionne le lancement actif le plus récent pour l'élève | Ajouter une lecture par ID exact pour la reprise |
| `confirm_quiz_presence(uuid)` | Confirme par launch ID | Conserver ce modèle |
| `evaluate_quiz_question(text,text,text)` | Corrige depuis le quiz courant | Nouvelle RPC par launch ID |
| `submit_quiz_presence_submission(jsonb)` | Retrouve le lancement actif le plus récent, note le snapshot | Exiger et vérifier le launch ID explicite |
| `launch_quiz_and_clear_missed(text)` | Lancement legacy | Introduire un lancement versionné pour les nouveaux lancements legacy |
| `submit_quiz_submission(jsonb)` | Soumission legacy, notation par quiz courant | Exiger le launch ID pour les nouvelles tentatives versionnées |
| `close_quiz_with_presence(text)` | Clôture stricte et absences | Fermer le lancement identifié et traiter ses participants |
| `close_quiz_and_mark_missed(text)` | Clôture legacy | Associer les absences au lancement versionné concerné |

### 3.4 Public

Les fonctions publiques identifiées comprennent :
- `get_public_quiz`, `get_public_quiz_catalog` ;
- `evaluate_public_quiz_question` / `evaluate_public_quiz_answers` ;
- `submit_public_quiz_submission` et la soumission groupée.

Elles utilisent l'identifiant public et des règles anonymes spécifiques. Elles ne doivent pas recevoir un faux launch ID authentifié. Une conception de snapshot public séparée sera nécessaire si l'on souhaite également garantir l'immuabilité pour ces quiz.

## 4. Risques prioritaires confirmés

### P0 — Correction immédiate sans launch ID
La question affichée depuis le snapshot strict est corrigée depuis `quizzes.questions`. Les deux versions peuvent diverger.

### P0 — Soumission strict sans launch ID explicite
La RPC sélectionne le lancement actif le plus récent. Un appel tardif ou concurrent peut être rattaché à une session autre que celle qui a fourni les questions.

### P0 — Legacy sans snapshot au démarrage
Le lancement legacy n'associe pas systématiquement une ligne `quiz_launches`. La capture de soumission est donc tardive et ne garantit pas la version vue par l'élève.

### P1 — Snapshot non protégé contre UPDATE
Le trigger capture à l'insertion, mais une politique d'immutabilité dédiée doit être vérifiée/ajoutée. Les permissions de table et de colonne doivent être testées avec les rôles réels.

### P1 — Modification du quiz pendant un lancement
`saveQuiz` utilise `upsert` et inclut `questions`. Les RPC de lancement et de clôture déclenchent un autosave préalable. Il faut définir une politique explicite : contenu du lancement immuable ; modification du quiz courant réservée aux prochains lancements ou à une nouvelle version.

### P1 — Identité de tentative
Les évaluations par question et les tentatives sont à examiner pour assurer l'idempotence par couple `(launch_id, participant_id, question_id)` et éviter les collisions d'IDs de question réutilisés entre quiz.

## 5. Contrat d'implémentation révisé

1. Chaque nouveau lancement authentifié, strict ou legacy, crée une ligne `quiz_launches` et capture un snapshot serveur.
2. Le frontend conserve `launch_id` dans l'objet de session et dans son brouillon local.
3. La reprise reçoit un `launch_id` explicite et vérifie l'appartenance au compte élève.
4. La correction question par question charge exclusivement le snapshot associé au lancement.
5. La soumission finale charge le même snapshot et enregistre le même `launch_id` dans `quiz_attempts` et `quiz_submissions`.
6. Une tentative réseau répétée est idempotente pour la même participation et le même lancement.
7. Le snapshot non NULL est immuable ; les snapshots historiques NULL ne sont jamais reconstruits.
8. Les parcours publics restent séparés dans cette étape.

## 6. Plan d'implémentation en lots

### Lot A — tests PostgreSQL éphémères
Créer un jeu de tables et fonctions minimales reprenant les contraintes réelles, puis tester :
- capture snapshot au lancement ;
- refus UPDATE du snapshot ;
- notation immédiate et finale depuis snapshot A après modification du quiz en B ;
- deux lancements du même quiz avec A et B ;
- soumission tardive vers le lancement explicite, jamais le plus récent ;
- isolation entre élèves et classes ;
- absence de snapshot historique préservée ;
- permissions SELECT et EXECUTE par rôle.

Les tests doivent être exécutés dans GitHub Actions sur PostgreSQL éphémère. Aucun branchement Supabase payant n'est nécessaire.

### Lot B — migration SQL additive
Après validation du Lot A :
- ajouter le chemin de lancement versionné legacy ;
- ajouter les nouvelles signatures RPC basées sur launch ID ;
- relier les évaluations par question au lancement/participant ;
- appliquer les contrôles d'immuabilité et les permissions ;
- garder une compatibilité transitoire limitée et explicite.

### Lot C — frontend
- propager l'ID au démarrage, dans le state de session et les brouillons ;
- utiliser l'ID pour correction, reprise et soumission ;
- supprimer les déductions « lancement actif le plus récent » des chemins de notation ;
- tester refresh, hors-ligne, timeout, retry et double clic.

### Lot D — déploiement
- déployer le schéma additif ;
- publier les RPC compatibles ;
- publier le frontend ;
- observer les erreurs et la cohérence des scores ;
- retirer les anciennes signatures seulement après vérification de l'usage.

## 7. Tests de non-régression requis

- Les anciennes notes et soumissions restent strictement identiques.
- Les tentatives sans launch ID restent lisibles et non modifiées.
- Les quiz publics restent fonctionnels.
- Les quiz tutoriels ne déclenchent aucune RPC serveur.
- Les règles de seconde chance restent inchangées.
- Les états `missed`, `timeout`, `completed` et le calcul de meilleure note sont conservés.
- Le correcteur Unicode, les variantes acceptées et les types QCM/texte/reorder/verbes à trous/mots à trous gardent leurs contrats.
- Les enseignants conservent l'accès aux snapshots nécessaires au diagnostic ; les élèves ne voient jamais les corrigés bruts.

## 8. Périmètre et protection des données

Cette étape est strictement documentaire. Aucun fichier de migration SQL n'est ajouté ou exécuté. Aucune donnée de production n'est modifiée. Aucun snapshot, résultat, tentative, réponse, autorisation ou contenu pédagogique n'est réécrit.

## 9. Conclusion

Le snapshot strict est déjà utilisé pour afficher les questions et pour la note finale, mais pas encore comme identifiant de contexte partagé par toute la session. Le point central de l'implémentation est donc moins la création d'une nouvelle colonne que la propagation fiable du `launch_id` du démarrage jusqu'à la correction, la reprise et la soumission.

**Règle cible : une session élève est rattachée à un lancement explicite ; toutes les opérations de notation de cette session utilisent exclusivement son snapshot.**
