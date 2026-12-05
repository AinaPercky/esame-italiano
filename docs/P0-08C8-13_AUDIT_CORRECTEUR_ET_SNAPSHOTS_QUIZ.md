# P0-08C.8.13 — Audit du correcteur réel et du contrat de versionnement des quiz

Date : 5 décembre 2026  
Périmètre : code actuellement déployé en production et tests fonctionnels SQL en lecture seule sur le projet `italian_exam`.

## 1. Conclusion exécutive

L'audit du code et des fonctions PostgreSQL de production révèle un point de sécurité pédagogique important :

- Le parcours strict-presence utilise le snapshot du lancement pour noter la soumission finale.
- La correction immédiate question par question (`evaluate_quiz_question`) lit toutefois `quizzes.questions`, c'est-à-dire le contenu courant, et non le snapshot du lancement.
- Le parcours de soumission standard (`submit_quiz_submission`) utilise `quiz_grade_all`, qui relit également `quizzes.questions`.
- Le trigger de snapshot de soumission capture le contenu au moment de l'insertion, mais ne change pas le fait que la note standard a déjà été calculée depuis le contenu courant.

En conséquence, **modifier les questions d'un quiz existant peut créer un écart entre le feedback immédiat, la note finale et le contenu réellement présenté au lancement**. Pour les corrections du passato prossimo, la stratégie la plus sûre est de conserver les quiz historiques inchangés et de créer de nouveaux quiz (nouveaux identifiants) pour les versions corrigées, après validation enseignante.

Aucune écriture de données ni migration n'a été effectuée.

## 2. Comportement confirmé dans le code de production

### 2.1 Correction question par question

La définition PostgreSQL de production de `public.evaluate_quiz_question(text,text,text)` :
1. charge la ligne `public.quizzes` ;
2. extrait la question depuis `q.questions` ;
3. appelle `public.quiz_grade_question(question, p_answer)` ;
4. enregistre le feedback dans `quiz_question_evaluations`.

Elle ne lit pas `quiz_launches.questions_snapshot`.

### 2.2 Soumission standard

La définition PostgreSQL de production de `public.submit_quiz_submission(jsonb)` appelle `public.quiz_grade_all(q.id, answers)`. La fonction `quiz_grade_all` recharge le quiz et parcourt `q.questions`. La note standard est donc recalculée depuis la définition courante du quiz.

Le trigger `capture_quiz_submission_questions_snapshot` peut capturer les questions au moment de l'insertion, mais ce snapshot ne constitue pas la source de la note déjà calculée dans ce parcours standard.

### 2.3 Soumission strict-presence

La fonction de production `submit_quiz_presence_submission` calcule la note à partir de `v_launch.questions_snapshot`, avec fallback sur `v_quiz.questions` si le snapshot est NULL. Lorsqu'un snapshot de lancement existe, il constitue donc la source de vérité de la note finale.

### 2.4 Conséquence pour les corrections

Le système possède un mécanisme de snapshot utile, mais son utilisation n'est pas uniforme entre les parcours. Il ne faut pas supposer qu'un snapshot de lancement protège tous les quiz, notamment les quiz en mode legacy/standard.

Pour éviter tout risque sur les historiques et les feedbacks, ne pas corriger en place les quiz déjà utilisés. Préférer un nouveau quiz cloné sous un nouvel identifiant, avec son propre cycle draft → validation → lancement. L'ancien quiz reste conservé et fermé.

## 3. État de production vérifié

| Quiz | Statut | Mode | Soumissions | Snapshot lancement |
|---|---|---|---:|---|
| Passato prossimo Esercizio 2 | closed | strict_presence | 41 | absent |
| Passato prossimo Esercizio 8 | draft | legacy | 0 | aucun lancement |
| Passato prossimo Esercizio 11 | draft | legacy | 0 | aucun lancement |
| Passato prossimo Esercizio 12 | draft | legacy | 0 | aucun lancement |
| Passato prossimo Esercizio 13 | draft | legacy | 0 | aucun lancement |

Pour Quiz 2, le lancement historique et les 41 soumissions ne possèdent pas de snapshot. Il est donc impossible de reconstituer de manière certaine le corrigé figé du lancement à partir de ces champs. Le quiz est fermé ; il doit rester une archive historique et ne pas être réouvert après correction en place.

## 4. Tests de notation exécutés en lecture seule

Les tests ci-dessous appellent la fonction immuable `public.quiz_grade_question` avec les questions réellement stockées. Ils ne créent aucune évaluation ni tentative.

### 4.1 Quiz 2 — question `finire`

Énoncé : `Non ______ ancora (finire, noi) il progetto quando è arrivato il professore.`

| Réponse testée | Résultat actuel |
|---|---|
| `avevamo finito` | refusée, 0/1 |
| `abbiamo finito` | acceptée, 1/1 |

La clé actuelle contredit l'explication qui demande explicitement le trapassato prossimo. La correction doit être portée par un nouveau quiz, pas par une mutation de l'ancien.

### 4.2 Quiz 2 — question `mettersi d'accordo`

| Réponse testée | Résultat actuel |
|---|---|
| `si sono messi d'accordo` | acceptée, 1/1 |
| `i due amici si sono messi d'accordo` | acceptée, 1/1 |
| `si sono messi` | acceptée, 1/1 |
| `si sono messi d’accordo` (apostrophe typographique) | refusée, 0/1 |

La forme courte est donc bien acceptée par le correcteur actuel. En revanche, la variante avec apostrophe typographique est rejetée malgré la normalisation attendue dans le système. Ce point doit faire l'objet d'un test de non-régression distinct avant toute généralisation.

### 4.3 Quiz 8 — question `fare`

Énoncé : `Noi ______ un viaggio così lungo. (fare)`

| Réponse testée | Résultat actuel |
|---|---|
| `abbiamo fatto` | refusée, 0/2 |
| `non abbiamo mai fatto` | acceptée, 2/2 |

L'énoncé ne contient ni `non` ni `mai`. Le correcteur impose donc des mots qui ne figurent pas dans la consigne. Il faut faire valider la correction de la clé et de l'explication avant de modifier le draft.

### 4.4 Quiz 13 — question `impegnarsi`

Énoncé : `Io ______ così tanto per preparare una cena. (impegnarsi)`

| Réponse testée | Résultat actuel |
|---|---|
| `mi sono impegnato` | refusée, 0/2 |
| `non mi sono mai impegnato` | acceptée, 2/2 |

Même anomalie : la clé exige `non` et `mai`, absents de l'énoncé.

### 4.5 Quiz 12 — question `consegnare / aprire`

Énoncé : `I pacchi? Il corriere li ______ stamattina, ma noi non li ______ ancora. (consegnare / aprire)`

- Clé : `ha consegnati | abbiamo ancora aperti`.
- La clé reçoit 2/2 avec le correcteur actuel.
- L'explication enregistrée parle de `piacere`, `le mostre` et d'un accord féminin pluriel, sans rapport avec l'énoncé.

L'erreur est donc ici dans le feedback pédagogique, pas dans la clé testée. Le texte correctif doit expliquer les deux verbes et l'accord avec le COD placé avant le verbe pour `consegnare`, puis le fonctionnement de `aprire` avec `avere`.

## 5. Plan d'implémentation proposé

### Phase A — préparer des quiz corrigés sans altérer l'historique
1. Conserver le Quiz 2 historique fermé, ses 41 soumissions et ses 25 évaluations question par question.
2. Créer un nouveau quiz à partir du contenu validé du Quiz 2, avec un nouvel identifiant.
3. Corriger dans cette nouvelle ressource la question `finire` et documenter explicitement les variantes acceptées de `mettersi d'accord`.
4. Créer des versions corrigées des quiz 8, 12 et 13, avec de nouveaux identifiants ou, si l'éditeur existant gère un historique de versions immuable, une nouvelle version vérifiée. Ne pas supposer que ce versionnement existe côté quiz.
5. Garder les anciens drafts comme archives et ne pas les publier automatiquement.

### Phase B — renforcer le contrat de snapshot
1. Décider si tous les quiz, y compris `legacy`, doivent être figés au lancement.
2. Faire utiliser à la correction question par question le snapshot du lancement correspondant, plutôt que `quizzes.questions`.
3. Faire utiliser le même snapshot pour la note finale.
4. S'assurer que les snapshots historiques NULL restent NULL et ne sont jamais reconstruits artificiellement à partir du contenu actuel.
5. Ajouter des tests SQL couvrant les parcours `legacy`, `strict_presence`, public et reprise autorisée.
6. N'envisager une migration qu'après tests en CI sur base éphémère et revue de sécurité.

Cette phase technique est distincte des corrections de contenu et ne doit pas être déployée en production sans validation dédiée.

## 6. Tests automatisés à ajouter

- Modifier la définition du quiz après lancement dans une base de test : la correction immédiate et la note finale doivent rester fondées sur le snapshot du lancement.
- Vérifier que deux lancements distincts d'un même quiz ne partagent pas leur snapshot.
- Vérifier qu'une soumission historique sans snapshot conserve sa valeur NULL.
- Tester les variantes apostrophe droite / apostrophe typographique pour `mettersi d'accord`.
- Tester les réponses sans `non` ni `mai` sur les drafts corrigés.
- Vérifier que les feedbacks sont liés à la question du snapshot et que les identifiants de questions dupliqués dans des quiz différents ne se croisent pas.
- Vérifier qu'aucune note, soumission, tentative ou évaluation existante n'est recalculée.

## 7. Autorisations nécessaires avant les opérations d'écriture

Ce rapport ne vaut pas autorisation de :
- créer ou cloner des quiz dans Supabase ;
- modifier les clés de réponse ou explications des quiz existants ;
- publier ou lancer un quiz ;
- appliquer une migration en production.

Les décisions pédagogiques restent à valider par l'enseignant. La correction du contrat de snapshot nécessite une validation technique distincte.

## 8. Sécurité

Audit en lecture seule. Les tests de notation utilisent une fonction PostgreSQL immuable sans insertion dans les tables d'évaluations. Aucune donnée de production, note, réponse, tentative, version, lancement, statut ou feedback n'a été modifié.
