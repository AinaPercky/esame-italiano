# P0-08C.8.31 — Audit du moteur de correction `verbes_trous`

Date : 2026-12-06  
Périmètre : lecture du code de `main`, documentation et migrations SQL existantes.  
Données de production : aucune écriture, aucune migration exécutée.

## 1. Résultat exécutif

Le barème fonctionnel attendu est bien identifiable : 1 point pour le verbe sélectionné et 2 points pour la conjugaison acceptée, par phrase (3 points). Les réponses alternatives sont gérées par les correcteurs TypeScript. En revanche, les chemins de correction SQL n'appliquent pas tous les mêmes règles de normalisation et de traitement des variantes. Il existe donc un risque de divergence entre quiz/exercices côté client et corrections côté serveur.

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

## 3. Écarts importants entre correction client et SQL

### 3.1 Correction serveur des exercices

Migration existante : `supabase/migrations/20261120220000_fix_exercise_verbes_trous_grading.sql`

La branche SQL :
- attribue 1 + 2 points ;
- empêche la réutilisation du même verbe ;
- vérifie que le verbe choisi appartient à la banque ;
- compare les conjugaisons après passage en minuscules et réduction des espaces.

En revanche, elle compare chaque valeur de `reponses` directement à la saisie. Elle ne découpe pas les variantes contenues dans une même chaîne avec `/`, `;` ou `|`. Elle ne reproduit pas non plus la normalisation Unicode NFC, l'unification des apostrophes et la tolérance à la ponctuation terminale du client.

### 3.2 Correction serveur des examens écrits

Migration existante : `supabase/migrations/20261109000000_verbes_trous_written_exams.sql`

La fonction de soumission :
- applique le barème 1 + 2 ;
- vérifie la présence du verbe choisi dans la banque ;
- empêche sa réutilisation ;
- compare la conjugaison avec les valeurs de `reponses`.

La comparaison SQL est également plus stricte que le correcteur TypeScript : pas de découpage des variantes, pas de normalisation NFC ni de suppression de ponctuation terminale. Les règles de comparaison ne sont donc pas homogènes entre les chemins.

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

Priorité P1 — harmoniser les comparateurs serveur et client en réutilisant une règle de normalisation équivalente, sans supprimer les accents ni accepter des conjugaisons approximatives.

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
- Aucune modification du moteur de correction dans cette étape.
- Ce document est une proposition d'audit, pas une validation de déploiement.

## 7. Étape suivante proposée

P0-08C.8.32 : préparer une suite de tests de conformité partagée et un correctif minimal pour aligner les comparaisons SQL sur le comportement accepté côté client, puis valider dans un environnement isolé avant toute migration de production.
