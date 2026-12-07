# P0-08C.8.14 — Contrat cible des snapshots de quiz

Date : 5 décembre 2026  
Branche : `design/p0-08c8-14-quiz-snapshot-contract`  
Type : conception technique et stratégie de tests uniquement

## 1. Objectif et limites

Garantir qu'une tentative officielle est corrigée à partir de la définition pédagogique qui lui a été présentée au lancement, et non à partir du contenu courant de `quizzes`.

Le contrat doit couvrir :
- la correction immédiate question par question ;
- la correction et la note finales ;
- les quiz privés en mode `strict_presence` et `legacy` ;
- la reprise après rechargement ;
- les secondes chances ;
- plusieurs lancements distincts d'un même quiz, si le produit les autorise.

Hors périmètre de cette conception : modification de contenu pédagogique, clonage/correction des quiz Passato prossimo, publication, recalcul d'anciennes notes et migration de données de production. Le parcours de quiz public sans identité reste à traiter comme un flux séparé, car il ne repose pas nécessairement sur un lancement nominatif.

Aucune migration ni écriture Supabase n'est incluse dans cette étape.

## 2. État actuel confirmé dans le dépôt

### 2.1 Mécanisme déjà présent

La migration `20261120150000_add_quiz_submission_questions_snapshot.sql` :
- ajoute `quiz_launches.questions_snapshot` ;
- capture les questions côté serveur au moment de l'insertion d'un lancement ;
- interdit aux rôles clients de lire directement le snapshot brut contenant les corrigés ;
- expose une projection assainie via `get_student_active_launch` ;
- fait utiliser le snapshot du lancement à `submit_quiz_presence_submission` ;
- associe le snapshot à la soumission via `launch_id`.

La migration contient également un test d'intégration isolé pour le trigger, les privilèges et la conservation des lignes historiques NULL.

### 2.2 Lacunes observées

- `evaluate_quiz_question(p_quiz_id, p_question_id, p_answer)` ne reçoit pas de `launch_id` et sélectionne la question depuis `quizzes.questions`.
- Le parcours standard `submit_quiz_submission` recalcule à partir du quiz courant dans la définition SQL de correction serveur du dépôt. L'audit de production P0-08C.8.13 a confirmé la même dépendance au contenu courant via `quiz_grade_all`.
- Le service frontend `evaluateQuizQuestion` transmet uniquement `quizId`, `questionId` et `answer`.
- Le service `launchQuizAtomically` utilise `launch_quiz_and_clear_missed`, alors que `launchQuizWithPresence` crée une ligne dans `quiz_launches`. Le parcours standard ne possède donc pas encore le même contrat de lancement explicite.
- Les chemins de présence sélectionnent parfois le dernier lancement actif à partir de `quiz_id`, plutôt que de recevoir l'identifiant précis du lancement auquel appartient la tentative.
- Le snapshot de soumission est utile pour l'archive, mais ne suffit pas si la note a déjà été calculée à partir d'une autre définition.

Ces écarts expliquent pourquoi le mécanisme actuel ne garantit pas encore un résultat cohérent pour tous les modes.

## 3. Contrat cible

### 3.1 Source de vérité

Pour chaque lancement officiel privé, créer une identité de lancement immuable. Cette identité porte le snapshot serveur complet nécessaire à la notation :
- questions et identifiants ;
- réponses attendues et variantes acceptées ;
- explications et mappings privés nécessaires au feedback ;
- maximum de points et paramètres de notation qui influencent le score ;
- version de schéma du snapshot.

Le snapshot brut ne doit jamais être lisible par les étudiants. Le client reçoit uniquement une projection assainie des questions.

Le champ actuel `questions_snapshot` peut être conservé pour compatibilité. Avant implémentation, vérifier s'il faut lui adjoindre un `total_points_snapshot` ou introduire un objet versionné `grading_snapshot` afin que la normalisation du score ne dépende pas non plus de métadonnées modifiables du quiz.

### 3.2 Identité obligatoire du lancement

Les opérations d'un quiz lancé doivent transporter le `launch_id` exact :
- lecture/reprise de la session ;
- correction question par question ;
- soumission finale ;
- récupération du résultat et des feedbacks.

Une RPC de notation ne doit pas rechercher implicitement « le dernier lancement actif » lorsque le client connaît déjà le lancement de sa session. Elle doit vérifier que l'élève est participant de ce lancement, que le lancement est autorisé et que la question existe dans son snapshot.

Les RPC historiques peuvent rester disponibles pour compatibilité contrôlée, mais elles ne doivent pas être utilisées par les nouveaux parcours officiels.

### 3.3 Même snapshot pour tous les calculs

La correction immédiate et la soumission finale doivent appeler le même helper SQL de notation, en lui passant le snapshot du lancement. Le helper ne doit pas relire `quizzes.questions`.

La soumission finale doit recalculer côté serveur toutes les réponses depuis le même snapshot, sans faire confiance au score, au feedback ou au snapshot envoyés par le navigateur.

La soumission persistée conserve :
- `launch_id` ;
- le snapshot exact utilisé ;
- les réponses ;
- la note brute, le maximum et la note normalisée ;
- le feedback recalculé par le serveur.

### 3.4 Reprise et secondes chances

Une reprise de session reprend le même `launch_id` et le même snapshot, sans nouveau gel du contenu courant.

Une seconde chance rattachée au même lancement réutilise ce snapshot. Si le produit crée explicitement un nouveau lancement, ce nouveau lancement reçoit un nouveau snapshot ; aucune tentative ne doit être déplacée silencieusement d'un lancement à l'autre.

Les règles actuelles de présence, d'autorisation et de comptabilisation de la meilleure note restent inchangées, sauf adaptation strictement nécessaire à l'identification du lancement.

### 3.5 Lancements multiples

Le code actuel contient des lectures du dernier lancement actif par `quiz_id`. Elles sont ambiguës si deux lancements du même quiz coexistent.

Deux options doivent être arbitrées pendant l'implémentation :
1. prendre en charge plusieurs lancements actifs indépendants et exiger partout le `launch_id` ;
2. interdire explicitement un deuxième lancement actif pour le même quiz avec une contrainte/validation transactionnelle.

Ne pas choisir l'une de ces politiques sans vérifier le comportement attendu de la relance et des secondes chances. Dans les deux cas, une session existante ne doit jamais être rattachée à un snapshot différent.

## 4. Compatibilité historique

- Les snapshots historiques NULL restent NULL.
- Ne jamais reconstruire un snapshot historique depuis le contenu actuel de `quizzes`.
- Ne jamais recalculer les notes, feedbacks ou réponses des tentatives déjà soumises.
- Les anciennes soumissions sans `launch_id` restent consultables comme archives historiques.
- Un fallback vers `quizzes.questions` ne peut exister que dans un chemin legacy explicitement identifié, non ambigu, documenté et non utilisé pour prétendre reconstituer un ancien lancement.
- Le changement doit être additif : nouvelles colonnes/RPC ou paramètres versionnés, sans suppression ni réécriture des identifiants et historiques.

## 5. Stratégie d'implémentation proposée

### Phase A — inventaire exhaustif avant code

1. Cartographier les migrations effectivement appliquées et les dernières définitions SQL de chaque RPC.
2. Documenter les chemins privés standard, strict-presence, retry, tutoriel et public.
3. Vérifier la structure et les contraintes de `quiz_question_evaluations`, `quiz_attempts`, `quiz_submissions` et `quiz_launches`.
4. Vérifier précisément comment le frontend restaure une session et identifie le lancement.
5. Décider la politique de coexistence de plusieurs lancements actifs.

### Phase B — contrat SQL et frontend

1. Ajouter le snapshot complet aux lancements officiels des deux modes privés.
2. Créer une RPC de correction qui reçoit `launch_id` et lit uniquement le snapshot de ce lancement.
3. Faire passer le même `launch_id` à la soumission finale et à la reprise.
4. Unifier correction immédiate et finale sur un helper SQL de notation.
5. Enregistrer le snapshot et le `launch_id` exacts dans chaque tentative/soumission.
6. Garder les RPC historiques et les données NULL sans backfill automatique.
7. Vérifier les privilèges : aucun accès direct au corrigé ou au snapshot brut depuis les rôles étudiants.

### Phase C — tests et déploiement progressif

1. Exécuter toute la matrice ci-dessous dans PostgreSQL éphémère via GitHub Actions.
2. Ajouter des tests frontend sur le transport et la reprise du `launch_id`.
3. Vérifier les tests RLS et les permissions de chaque RPC.
4. Revoir le diff SQL, les signatures RPC et les scénarios de rollback.
5. Préparer une migration additive ; ne l'appliquer en production qu'après validation explicite distincte.

## 6. Matrice de tests obligatoire

| Scénario | Résultat attendu |
|---|---|
| Modifier `quizzes.questions` après lancement | La correction immédiate et la note finale restent fondées sur le snapshot |
| Modifier `total_points` après lancement | Le maximum et la normalisation restent ceux du lancement |
| Deux lancements du même quiz avec contenus différents | Chaque `launch_id` conserve et utilise son propre snapshot, ou le second lancement est refusé explicitement selon la politique retenue |
| Deux élèves sur le même lancement | Ils lisent la même projection de questions, sans pouvoir lire le corrigé |
| Rechargement navigateur | La reprise conserve le même `launch_id` et le même snapshot |
| Seconde chance sur le même lancement | Le snapshot ne change pas |
| Nouvelle session après clôture | Nouveau lancement, nouveau snapshot, historique précédent inchangé |
| Ancien lancement avec snapshot NULL | Le NULL reste NULL ; aucun snapshot historique n'est inventé |
| Ancienne soumission sans `launch_id` | Lecture historique inchangée, aucune note recalculée |
| Réponse ou score falsifié côté navigateur | Le serveur ignore le score/feedback client et recalcule depuis le snapshot |
| Question inconnue du snapshot | RPC refuse la correction |
| Élève non participant au lancement | RPC refuse l'accès |
| Rôle étudiant lit directement le snapshot | Accès refusé |
| Envoi final répété | Idempotence conforme au contrat existant, sans double tentative ni double note |
| Quiz public / tutoriel | Aucun changement involontaire de leur parcours |

Les tests doivent également contrôler qu'aucune ligne historique de `quiz_submissions`, `quiz_attempts` ou `quiz_question_evaluations` n'est modifiée.

## 7. Décisions encore nécessaires

- Politique officielle pour plusieurs lancements actifs du même quiz.
- Confirmation que les deux modes privés (`legacy` et `strict_presence`) doivent désormais partager un lancement immuable.
- Format final du snapshot : conservation de `questions_snapshot` avec métadonnées complémentaires, ou objet `grading_snapshot` versionné.
- Traitement précis des quiz publics, qui ne doivent pas hériter automatiquement du contrat des quiz officiels privés.

Ces décisions seront vérifiées avec le code et les tests avant toute migration.

## 8. Sécurité et impact

Cette PR de conception ne contient aucun SQL exécutable, aucune migration, aucune écriture Supabase et aucun changement de contenu pédagogique.

Aucune tentative, note, réponse, historique, lancement, classe ou version n'a été modifié.
