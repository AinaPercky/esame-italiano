# P0-08C.8.14 — Contrat cible unifié des snapshots de quiz

Date : 5 décembre 2026  
Statut : conception technique et plan de tests — aucune migration ni écriture de production.

## 1. Décision d'architecture proposée

**Un lancement identifié par un UUID est l'unique contexte de version d'une tentative.** Toute correction immédiate, reprise, soumission finale et seconde chance doit être rattachée à ce même `launch_id`. Le serveur charge exclusivement `quiz_launches.questions_snapshot` pour noter une tentative liée à un lancement.

Le `quiz_id` seul ne suffit pas : deux lancements successifs du même quiz peuvent légitimement contenir deux versions différentes. Le client ne transmet jamais de corrigé ni de snapshot faisant autorité.

Le snapshot contient le JSON complet nécessaire à la correction (corrigés, explications et métadonnées privées). Il reste inaccessible directement aux rôles clients. Les RPC renvoient uniquement des projections assainies aux élèves.

## 2. État observé dans le code

### 2.1 Parcours strict_presence

- `launch_quiz_with_presence` crée une ligne dans `quiz_launches`; le trigger `capture_quiz_launch_questions_snapshot` copie `quizzes.questions`.
- `get_student_active_launch` renvoie le lancement et une projection assainie du snapshot.
- `submit_quiz_presence_submission` sélectionne le lancement actif et calcule le score depuis son snapshot, avec fallback historique si celui-ci est NULL.
- La RPC actuelle identifie toutefois le lancement actif par `quiz_id` et choisit le plus récent. Le contrat cible doit transporter et vérifier explicitement `launch_id`, notamment pour éviter les ambiguïtés en cas de relance.

### 2.2 Correction immédiate

La RPC actuelle `evaluate_quiz_question(text,text,text)` reçoit seulement `quiz_id`, `question_id` et `answer`. Elle lit `quizzes.questions`, même dans le mode strict_presence, alors que la note finale du mode strict utilise le snapshot du lancement.

**Écart confirmé :** le feedback question par question et la note finale peuvent noter des versions différentes.

### 2.3 Parcours legacy / standard

- Le lancement legacy passe par `launch_quiz_and_clear_missed` et modifie l'état du quiz sans créer systématiquement de ligne `quiz_launches`.
- `submit_quiz_submission` utilise le chemin historique de notation via `quiz_grade_all`, qui relit le quiz courant.
- Le trigger de snapshot des soumissions peut capturer le quiz au moment de l'insertion, mais cette capture tardive ne rend pas rétroactivement le calcul du score cohérent avec le contenu initialement affiché.

**Conséquence :** pour obtenir un contrat uniforme, les nouveaux lancements legacy doivent eux aussi posséder une ligne de lancement avec snapshot. Le lancement public anonyme, qui suit des RPC spécifiques, doit rester un parcours distinct jusqu'à ce que son identité et son cycle de vie soient documentés et testés ; il ne faut pas le faire passer artificiellement par les RPC authentifiées.

## 3. Contrat cible des données et RPC

### 3.1 Lancement

1. Une RPC serveur autorisée crée un nouveau `quiz_launches.id` pour chaque lancement, quel que soit le mode authentifié (legacy ou strict_presence).
2. Le trigger capture `quizzes.questions` dans la même transaction que la création du lancement.
3. Le snapshot est immuable après insertion. Aucun endpoint client ne peut le mettre à jour.
4. Un lancement conserve son propre snapshot, même si le quiz est ensuite modifié ou relancé.
5. Les champs de mode, classe, délai, auteur et statut restent cohérents avec les règles existantes ; les changements de schéma sont additifs et compatibles.

### 3.2 Démarrage et reprise élève

- La RPC de démarrage/reprise retourne un `launch_id` précis et la projection élève des questions de ce lancement.
- La reprise retrouve le lancement associé à la tentative/participation existante ; elle ne sélectionne pas simplement « le plus récent » si plusieurs lancements peuvent coexister.
- Le client conserve ce `launch_id` avec l'état local de la tentative (y compris IndexedDB) et le renvoie aux RPC. Il ne choisit pas librement un lancement appartenant à un autre élève.
- Une seconde chance explicitement autorisée doit être liée à un lancement déterminé ; si le produit exige une nouvelle version de questions, elle doit créer un nouveau lancement avec son propre snapshot.

### 3.3 Correction immédiate

Signature cible indicative : `evaluate_quiz_question(p_launch_id uuid, p_question_id text, p_answer text)`.

La RPC doit :
- authentifier l'élève ;
- charger le lancement par `p_launch_id` ;
- vérifier le quiz, le statut, l'inscription/classe et la participation de l'élève ;
- appliquer les règles de fenêtre de présence selon le mode ;
- trouver la question dans `launch.questions_snapshot`, jamais dans `quizzes.questions` ;
- enregistrer l'évaluation en conservant l'association à `launch_id` (ajout de colonne/clé si nécessaire, après inspection des contraintes existantes) ;
- rendre un feedback conforme au contrat actuel, sans révéler d'autres réponses.

Une réponse répétée pour une même question d'une même tentative doit rester idempotente. L'identité de la tentative ne doit pas être calculée uniquement à partir du maximum global des tentatives par quiz/élève si plusieurs lancements peuvent être actifs.

### 3.4 Soumission finale

- Les deux RPC de soumission authentifiées reçoivent `launch_id` et valident son appartenance au quiz et à l'élève.
- Le score, le feedback, le maximum de points et la copie historique de questions proviennent du même snapshot.
- `quiz_attempts` et `quiz_submissions` conservent le `launch_id` exact.
- Les réponses, notes, statuts et feedback fournis par le navigateur ne sont pas des données de notation autoritaires.
- Les répétitions réseau renvoient la tentative déjà enregistrée ; elles ne créent pas une nouvelle tentative ni ne basculent vers un autre lancement.
- Les soumissions `missed` générées à la clôture peuvent être associées au lancement concerné sans prétendre qu'un élève a effectivement reçu ou commencé les questions.

### 3.5 Historique sans snapshot

- Les lancements historiques dont `questions_snapshot IS NULL` restent NULL.
- Les soumissions historiques sans snapshot restent NULL.
- Aucun snapshot historique ne sera reconstruit depuis `quizzes.questions` : ce contenu peut avoir changé depuis le lancement.
- Un parcours historique sans snapshot ne peut pas être corrigé à partir d'une version supposée. Il conserve les notes/feedback déjà enregistrés.
- Le fallback vers le quiz courant ne doit être permis que dans une branche de compatibilité explicitement documentée pour les anciens enregistrements, jamais pour une nouvelle tentative.

## 4. Séquence d'implémentation recommandée

### Étape 1 — cartographie complémentaire avant migration
- Recenser toutes les fonctions PostgreSQL actuellement installées pour lancement, récupération/reprise, correction immédiate, soumission, clôture, relance, retry et quiz public.
- Inspecter les contraintes, index, RLS, permissions de colonnes, politiques et consommateurs frontend de `quiz_launches`, `quiz_attempts`, `quiz_question_evaluations` et `quiz_submissions`.
- Vérifier les usages hors ligne/IndexedDB et les anciennes signatures RPC.
- Définir la compatibilité des anciens clients et le seuil à partir duquel l'ancienne signature est refusée.

### Étape 2 — migration additive, testée en CI uniquement
- Introduire le lancement versionné pour le parcours legacy authentifié.
- Ajouter les références `launch_id` manquantes aux évaluations question par question, si l'audit de schéma confirme qu'elles sont nécessaires.
- Créer de nouvelles signatures RPC ; garder des wrappers transitoires seulement si leur contexte peut être déterminé sans ambiguïté.
- Interdire les mises à jour de snapshots après création et maintenir l'accès SELECT restreint aux colonnes non sensibles.
- Ne pas faire de backfill des snapshots NULL.

### Étape 3 — frontend et compatibilité
- Propager le `launch_id` retourné par la RPC de démarrage dans les vues quiz, correction immédiate, IndexedDB, reprise, timeout et soumission.
- Retirer les chemins qui notent à partir du quiz courant pour les tentatives lancées.
- Traiter explicitement les erreurs de lancement manquant/fermé/étranger ; ne pas basculer silencieusement sur une autre version.
- Maintenir le parcours public dans ses RPC dédiées jusqu'à une conception séparée validée.

### Étape 4 — déploiement contrôlé
- Vérifier les migrations et scénarios sur PostgreSQL éphémère CI.
- Déployer d'abord le schéma additif, puis le frontend/RPC compatibles, puis durcir les anciennes signatures.
- Contrôler les métriques et erreurs de correction avant toute suppression d'un wrapper historique.
- Aucune migration Supabase de production n'est incluse ou autorisée par ce document.

## 5. Matrice de tests obligatoire

| Scénario | Préparation | Résultat attendu |
|---|---|---|
| Modification après lancement | Lancer avec snapshot A, modifier `quizzes.questions` en B | Correction immédiate et finale restent A |
| Deux lancements successifs | Lancement L1=A puis L2=B | Chaque tentative utilise son propre snapshot |
| Lancements concurrents | Deux lignes de lancement distinctes pour le même quiz | Aucun croisement de snapshots |
| Reprise | Reprendre une tentative L1 après modification du quiz | Toujours L1/A |
| Retry autorisé | Retry rattaché explicitement à L1 | Snapshot L1/A, ou nouveau lancement explicite si le produit le décide |
| Soumission répétée | Réenvoyer la même soumission après succès | Même résultat, aucune tentative supplémentaire |
| Snapshot NULL historique | Ancien lancement sans snapshot | NULL préservé, pas de reconstruction |
| Legacy nouvellement lancé | Créer un lancement legacy après migration | Snapshot capturé au lancement |
| Strict presence | Lancement strict et présence confirmée | Snapshot du lancement utilisé à chaque étape |
| Question ID dupliqué | Même question_id dans deux quiz/lancements | Isolation par launch_id et quiz_id |
| Tentative d'accès direct | Élève lit la colonne snapshot complète | Refus ; seules les projections assainies sont accessibles |
| Modification snapshot | Client ou fonction non autorisée tente UPDATE | Refus |
| Élève non inscrit | Appel avec launch_id d'une autre classe/élève | Refus sans fuite de corrigé |
| Clôture / absent / timeout | Clôturer sans soumission ou avec timeout | Statut et score cohérents, aucune note client acceptée |
| Compatibilité historique | Anciennes soumissions sans launch_id | Résultats historiques inchangés |

Les tests doivent inclure les assertions sur le nombre de lignes et les valeurs avant/après : aucune note, réponse, tentative, évaluation, statut, historique ou snapshot historique ne doit être modifié par la migration.

## 6. Découpage des tests techniques

- Tests SQL : triggers de capture, immutabilité, permissions de colonnes, RPC de lancement, évaluation, soumission, retry, clôture et isolation entre lancements.
- Tests d'intégration frontend : démarrage, IndexedDB, refresh, reprise, navigation entre questions, soumission, timeout, perte réseau et retry.
- Tests de sécurité : rôle étudiant/professeur, élève d'une autre classe, appel anonyme, launch_id falsifié, question_id absent et accès direct au snapshot.
- Tests de non-régression : contrats JSON existants, normalisation des réponses, notation, meilleure note, soumissions missed, public quiz et export enseignant.

## 7. Risques et garde-fous

1. **Lancement legacy sans ligne de lancement :** risque majeur ; ne pas déployer une correction partielle limitée à strict_presence.
2. **Sélection du lancement « le plus récent » :** insuffisante pour les reprises et les appels tardifs ; toujours passer l'identifiant explicite.
3. **Évaluations indexées uniquement par quiz/élève/tentative :** risque de collision entre lancements ; l'isolation par lancement doit être vérifiée avant migration.
4. **Clés privées :** le snapshot complet ne doit jamais être renvoyé au navigateur étudiant.
5. **Historique incomplet :** ne pas reconstituer les snapshots NULL.
6. **Double écriture et idempotence :** conserver les garanties transactionnelles existantes et vérifier les contraintes uniques avant de les modifier.
7. **Compatibilité des anciens clients :** pas de fallback silencieux vers le contenu courant pour une nouvelle tentative.

## 8. Hors périmètre

- Corriger les réponses ou explications des quiz Passato prossimo.
- Cloner, publier ou lancer des quiz.
- Modifier les notes, tentatives, évaluations ou soumissions existantes.
- Reconstituer les snapshots historiques manquants.
- Appliquer une migration sur Supabase de production.
- Reconcevoir le parcours des quiz publics.

## 9. Conclusion

Le principe directeur est simple : **une tentative = un lancement identifié = un snapshot immuable = une seule source de notation**.

Ce document prépare l'implémentation, mais ne l'exécute pas. La prochaine tâche technique doit être la cartographie complète des consommateurs et des contraintes de base, puis les tests PostgreSQL éphémères avant toute modification de schéma ou de production.
