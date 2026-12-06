# P0-08C.8.31 — Audit du moteur de correction `verbes_trous`

Date : 2026-12-06  
Périmètre : lecture du code de `main`, documentation et migrations SQL existantes.  
Données de production : aucune écriture, aucune migration exécutée.

## 1. Résultat exécutif

Le barème fonctionnel attendu est bien identifiable : 1 point pour le verbe sélectionné et 2 points pour la conjugaison acceptée, par phrase (3 points). Les réponses alternatives et la normalisation Unicode sont harmonisées dans les correcteurs SQL par la migration `20261129000000_unify_answer_matching_across_modules.sql`. Le risque résiduel constaté lors de l'étape P0-08C.8.32 concerne surtout l'utilitaire TypeScript historique `src/utils/quizVerbesTrous.ts`, qui ne bloquait pas la réutilisation d'un verbe dans une même question.

Le quiz audité « Verbi A2 – Tempi misti Esercizio 1 » contient 3 séries de 5 phrases (15 au total). Les banques candidates proposées à l'étape P0-08C.8.30 sont cohérentes avec les verbes attendus, mais leur validation doit être faite avec les règles de publication et les composants réellement utilisés.

## 2. Comportements confirmés dans le code

### 2.1 Quiz côté client — chemin récent

Fichier : `src/utils/verbesTrous.ts`

- `noterPhrase` attribue 1 point au verbe exact et 2 points à une conjugaison présente dans `reponses`.
- Les réponses acceptées sont découpées sur `/`, `;` et `|`.
- `normalizeVerbesTrousAnswer` normalise NFC/NFD, casse, espaces, apostrophes typographiques et ponctuation terminale (pour les réponses de conjugaison).
- Le même verbe ne peut pas être réutilisé dans deux phrases au sein de `noterQuiz`.
- La structure récente accepte les réponses indexées par identifiant de phrase et le format historique `choices/saisies`.

Fichier : `src/views/publicQuiz/publicQuizUtils.ts`

- Le parcours de correction des quiz appelle `noterQuiz` avec les phrases possédant un verbe attendu et un tableau `reponses`.

### 2.2 Autre utilitaire de notation

Fichier : `src/utils/quizVerbesTrous.ts`

- Il applique également le barème 1 + 2.
- Il accepte plusieurs entrées de réponses et les alternatives séparées par `/`, `;` ou `|`.
- Il normalise casse, espaces et apostrophes via `normalizeAnswerText`.
- Ses tests couvrent notamment les verbes pronominaux, la notation partielle et les variantes.

Ce module coexiste avec `src/utils/verbesTrous.ts`. Il faut donc éviter de supposer que toutes les interfaces utilisent le même format de réponse sans vérifier leur branche d'appel.

### 2.3 Interfaces

Fichiers : `src/components/verbesTrous/VerbesTrousQuestion.tsx` et `src/components/QuizVerbesTrous.tsx`

- Le composant récent utilise la banque déclarée dans la définition du type de question.
- Le composant historique `QuizVerbesTrous` construit sa banque initiale à partir des verbes attendus dans les phrases, au lieu de lire directement `vt.banque`. Cela peut faire disparaître les verbes pièges configurés dans la banque si ce composant est encore utilisé dans un parcours.
- La recherche du dépôt n'a pas montré de point d'import explicite de `QuizVerbesTrous` hors de son propre fichier et de ses tests. Son utilisation effective en production n'est donc pas établie par cette recherche.

## 3. État des correcteurs SQL — vérification de l'historique complet

La lecture isolée des migrations anciennes `20261120220000` et `20261109000000` ne suffit pas à décrire l'état final. La migration ultérieure `supabase/migrations/20261129000000_unify_answer_matching_across_modules.sql` remplace les fonctions de correction et harmonise les chemins SQL.

### 3.1 Exercices

La fonction finale `public.exercise_grade_question` :
- applique le barème 1 + 2 ;
- bloque la réutilisation d'un même verbe ;
- compare les réponses avec `public.quiz_norm_answer` ;
- découpe les variantes `reponses` sur `/`, `;` et `|` ;
- tolère la ponctuation terminale et la normalisation Unicode prise en charge par `quiz_norm_answer`.

### 3.2 Examens écrits

La fonction finale `public.written_exam_auto_question_score` applique les mêmes principes pour `verbes_trous` : normalisation commune, variantes séparées, ponctuation terminale et blocage des verbes réutilisés.

### 3.3 Publication d'examen

La fonction `validate_verbes_trous_published_version` contrôle notamment :
- banque et listes de phrases/corrigés ;
- banque au moins aussi grande que le nombre de phrases ;
- unicité des verbes de banque et des verbes attendus ;
- correspondance exacte des identifiants de phrases et de corrigés ;
- présence du verbe attendu dans la banque ;
- au moins une réponse acceptée par phrase ;
- barème de 3 points par phrase.

Conclusion : aucune nouvelle migration SQL de normalisation n'est justifiée par cet audit. La migration du 29 novembre contient déjà le comportement harmonisé.

### 3.3 Publication d'examen

La fonction `validate_verbes_trous_published_version` contrôle notamment :
- banque et listes de phrases/corrigés ;
- banque au moins aussi grande que le nombre de phrases ;
- unicité des verbes de banque et des verbes attendus ;
- correspondance exacte des identifiants de phrases et de corrigés ;
- présence du verbe attendu dans la banque ;
- au moins une réponse acceptée par phrase ;
- barème de 3 points par phrase.

Ces contrôles constituent une base utile, mais ne garantissent pas que les différentes fonctions de correction traitent les variantes de la même manière.

## 4. Conséquences pour le quiz A2 audité

Le quiz « Verbi A2 – Tempi misti Esercizio 1 » comporte 15 réponses attendues, notamment des formes composées et progressives :
- `hanno messo`, `state ridendo`, `si è svegliata`, `stai traducendo`, `abbiamo visto`, `sta spiegando`, `sono rimasti`, `hanno deciso`.

Ces formes sont compatibles avec le principe de correction : le moteur compare la forme conjuguée attendue, pas seulement l'infinitif. Les verbes pronominaux et les auxiliaires n'ont pas de traitement grammatical spécial : ils sont évalués comme des chaînes exactes après normalisation.

Le point pédagogique « A che ora finite le lezioni di solito? » reste à clarifier : la forme `finite` est possible si le sujet sous-entendu est `voi`, mais la phrase peut être interprétée autrement. Proposition : « Voi, a che ora finite le lezioni di solito? » si l'objectif est la 2e personne du pluriel.

Les banques candidates recommandées à l'étape précédente restent :
- série 1 : `essere, uscire, mettere, ridere, sapere`
- série 2 : `restare, svegliarsi, tradurre, bere, vedere`
- série 3 : `spiegare, finire, rimanere, capire, decidere`

## 5. Recommandations

Priorité P1 — conserver la migration SQL du 29 novembre comme référence commune et ajouter des tests de non-régression pour empêcher une régression de l'harmonisation déjà en place.

Priorité P1 — ajouter des tests de non-régression communs aux parcours quiz, exercice et examen écrit pour :
1. formes composées (`hanno messo`, `sono rimasti`) ;
2. formes progressives (`state ridendo`, `stai traducendo`) ;
3. formes pronominales (`si è svegliata`) ;
4. variantes séparées par `/`, `;`, `|` ;
5. apostrophes typographiques, NFC/NFD et ponctuation terminale ;
6. refus de la réutilisation d'un verbe et d'un verbe absent de la banque.

Priorité P2 — confirmer si `QuizVerbesTrous` est encore utilisé ; s'il l'est, le faire consommer la banque déclarée plutôt que reconstruire une banque à partir des seuls verbes attendus.

Priorité P2 — clarifier la phrase A2 mentionnée ci-dessus avant de modifier le contenu.

## 6. Limites et sécurité

- Audit statique du code source de `main`, sans exécution locale des tests ni des migrations.
- Aucun changement de données Supabase.
- Aucune migration exécutée.
- Le correcteur TypeScript historique a été corrigé dans la PR #290 pour bloquer la réutilisation d'un verbe et aligner la normalisation des caractères invisibles.
- La PR #290 ajoute les tests historiques à `npm test` et vérifie statiquement la présence des règles SQL unifiées.
- Ce document est une proposition d'audit, pas une validation de déploiement.

## 7. Étape suivante proposée

P0-08C.8.32 : exécuter la suite de tests sur le correcteur TypeScript historique, vérifier les règles SQL de la migration du 29 novembre et valider la PR #290 par CI. Aucune migration de production n'est nécessaire à ce stade.
