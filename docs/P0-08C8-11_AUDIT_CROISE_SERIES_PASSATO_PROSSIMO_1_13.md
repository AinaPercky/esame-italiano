# P0-08C.8.11 — Audit croisé des séries « Passato prossimo » 1–13

Date : 5 décembre 2026  
Périmètre : inventaire et comparaison en lecture seule des 13 quiz numérotés, des exercices présents en base et des métadonnées de questions.  
Aucune donnée de production n'a été modifiée.

## 1. Périmètre réellement disponible

### Quiz

| Série | Questions | Points totaux | Niveau stocké | Statut |
|---|---:|---:|---|---|
| Quiz 1 | 20 | 20 | absent | launched |
| Quiz 2 | 20 | 20 | absent | closed |
| Quiz 3 | 19 | 19 | A2 | draft |
| Quiz 4 | 9 | 24 | absent | draft |
| Quiz 5 | 9 | 10 | absent | draft |
| Quiz 6 à 13 | 10 chacun | 20 chacun | A2 | draft |

Les quiz 1 à 5 représentent 77 questions. Les quiz 6 à 13 représentent 80 questions. Les niveaux absents ne sont pas inférés à partir du titre ou du contenu.

### Exercices

Quatre exercices portant explicitement le nom « Passato prossimo » sont présents :
- Exercice 2 : 20 questions, 20 points, sans niveau, publié.
- Exercice 3 : 19 questions, 19 points, A2, publié.
- Exercice 4 : 9 questions, 24 points, sans niveau, publié.
- Exercice 5 : 9 questions, 10 points, sans niveau, publié.

Aucun « Passato prossimo Esercizio 1 » n'a été trouvé dans l'inventaire des 13 exercices de la base. Le quiz 1 (20 questions) n'a donc pas de copie d'exercice numérotée correspondante dans les ressources recensées. Il ne faut pas en déduire qu'un exercice doit être créé sans décision pédagogique.

## 2. Correspondance quiz ↔ exercice 2 à 5

Les exercices 2 à 5 ont été comparés à leurs quiz correspondants, position par position, sur les versions courantes publiées.

| Paire | Positions | Énoncés identiques | Réponses identiques | Explications identiques | Type / points / ID identiques |
|---|---:|---:|---:|---:|---:|
| Quiz 2 ↔ Exercice 2 | 20 | 20 | 18 | 20 | 20/20 |
| Quiz 3 ↔ Exercice 3 | 19 | 19 | 19 | 19 | 19/19 |
| Quiz 4 ↔ Exercice 4 | 9 | 9 | 9 | 9 | 9/9 |
| Quiz 5 ↔ Exercice 5 | 9 | 9 | 9 | 9 | 9/9 |
| **Total** | **57** | **57** | **55** | **57** | **57/57** |

Les paires sont donc des copies de contenu très proches, et non quatre ensembles de questions indépendants. Toute modification pédagogique devrait préciser si elle concerne la copie quiz, la copie exercice ou les deux, afin d'éviter leur divergence.

### Deux divergences de réponses — Quiz 2 / Exercice 2

1. **Question q_imported_1794248159530_8 — mettersi d'accord**
   - Quiz : « si sono messi d'accordo / i due amici si sono messi d'accordo / si sono messi »
   - Exercice : « si sono messi d'accordo / i due amici si sono messi d'accordo »
   - La forme courte est grammaticalement cohérente dans le contexte, mais son acceptation par les deux correcteurs doit être vérifiée. Il s'agit d'une différence de variantes acceptées, pas d'une erreur grammaticale démontrée.

2. **Question q_imported_1794248159530_12 — finire**
   - Énoncé : « Non ______ ancora (finire, noi) il progetto quando è arrivato il professore. »
   - Quiz : « abbiamo finito »
   - Exercice : « avevamo finito »
   - Explication : elle indique explicitement le trapassato prossimo, car l'action de terminer est antérieure à l'arrivée du professeur.
   - **Constat :** la réponse du quiz est incohérente avec l'explication et la relation temporelle exprimée. La forme attendue dans ce contexte est « avevamo finito ». Faire valider cette correction avant toute mise à jour.

## 3. Recouvrements entre les séries 1–5 et 6–13

### Doublons exacts
Aucun énoncé identique n'a été détecté entre les quiz 1–5 et les quiz 6–13 après normalisation de la ponctuation et des espaces.

### Réemploi des mêmes verbes
Dix-sept indications de verbes sont présentes dans les deux séries :
- arrivare
- chiudere
- fare
- finire
- leggere
- mettersi
- nascere
- perdere
- potere
- preparare
- rispondere
- salire
- scegliere
- scrivere
- svegliarsi
- uscire
- venire

Les contextes et les consignes sont différents. Ce réemploi peut constituer une réactivation utile et une progression vers des structures plus complexes (COD antéposé, adverbes, propositions, plusieurs verbes dans un même item). Il ne doit donc pas être qualifié automatiquement de duplication indésirable.

**Limite de l'analyse :** le rapprochement par verbe ne remplace pas une comparaison sémantique exhaustive des phrases. Il identifie des zones de récurrence à examiner, pas des doublons pédagogiques avérés.

## 4. Répétition interne dans la série 6–13

Une répétition exacte est confirmée entre :
- Quiz 7, question pp7_04
- Quiz 12, question pp9_06

Énoncé : « Domenica noi ______ molto alla festa. (divertirsi) »  
Réponse dans les deux cas : « ci siamo divertiti / ci siamo divertite ».

La répétition peut être volontaire pour la révision, mais elle doit être documentée comme telle. Elle est la seule répétition d'énoncé exact trouvée dans les 13 quiz numérotés par cette comparaison.

## 5. Identifiants de questions réutilisés

Deux séries de dix identifiants sont réutilisées :
- pp9_01 à pp9_10 : Quiz 9 et Quiz 12.
- pp10_01 à pp10_10 : Quiz 10 et Quiz 13.

Les contenus ne sont pas identiques pour tous ces identifiants : un même identifiant peut désigner des questions différentes dans les deux quiz. Cela constitue une anomalie de traçabilité et un risque pour les exports ou analyses transversales qui supposeraient un identifiant globalement unique.

L'audit ne démontre pas de collision fonctionnelle entre tentatives de deux quiz distincts. Ne pas renommer les IDs sans analyser les tentatives, réponses, snapshots et références historiques.

## 6. Cohérence des métadonnées pédagogiques

### Niveaux et statuts
- Quiz 1, 2, 4 et 5 : niveau absent.
- Quiz 3 : A2.
- Quiz 6 à 13 : A2.
- Exercices 2, 4 et 5 : niveau absent.
- Exercice 3 : A2.
- Les quatre exercices 2 à 5 sont publiés ; les statuts des quiz correspondants sont différents (quiz 2 closed, quiz 3 à 5 draft).

Cette asymétrie ne justifie aucune attribution automatique de niveau ou changement de statut.

### Codes de compétences
Les codes enregistrés divergent fortement entre copies quiz et exercice, même lorsque les énoncés, réponses et explications sont identiques :

| Paire | Questions | Codes skill_code différents | Competency différentes |
|---|---:|---:|---:|
| Quiz 2 / Exercice 2 | 20 | 13 | 20 |
| Quiz 3 / Exercice 3 | 19 | 14 | 19 |
| Quiz 4 / Exercice 4 | 9 | 7 | 9 |
| Quiz 5 / Exercice 5 | 9 | 8 | 9 |

Les catégories d'erreur sont identiques dans les 57 positions, mais elles utilisent toutes une formulation générique du type « Erreur de formation du passato prossimo ». Elles ne distinguent pas suffisamment une erreur d'auxiliaire, de participe, d'accord ou de construction.

Répartition des codes actuellement stockés :
- Quiz 1–5 : 58 AUX, 13 USAGE, 4 PARTICIPLE, 2 COD_AGREEMENT.
- Quiz 6–13 : 48 AUX, 15 COD_AGREEMENT, 7 PARTICIPLE, 7 REFLEXIVE, 3 USAGE.
- Exercices 2–5 : 24 USAGE, 11 AUX, 11 AGREEMENT, 9 PARTICIPLE, 2 REFLEXIVE.

Ces chiffres décrivent les métadonnées existantes, pas une évaluation indépendante des compétences réellement mesurées. La divergence entre copies indique que le registre ne doit pas être alimenté par simple propagation de codes d'une version à l'autre.

## 7. Cohérence de la progression et de la notation

- La série 1 est une introduction plutôt simple : phrases à un blanc, auxiliaires fréquents, participes réguliers et quelques irréguliers.
- Les séries 2 à 5 ajoutent des participes irréguliers, des réfléchis, des phrases à plusieurs verbes et des constructions temporelles plus riches.
- Les séries 6 à 13 renforcent notamment l'accord du participe avec le COD antéposé, les réfléchis, les adverbes et certains choix d'auxiliaire.
- La progression grammaticale est plausible, mais la série 1–5 n'a pas une difficulté ou une notation uniforme : 9 questions peuvent valoir 24 points dans le quiz 4, mais seulement 10 points dans le quiz 5. Les séries 6–13 sont uniformes à 10 questions et 20 points.
- Les niveaux manquants empêchent de confirmer une progression CEFRL continue. Ne pas transformer automatiquement les niveaux en A1 ou A2.

## 8. Anomalies déjà documentées dans les audits précédents

Les constats suivants restent à traiter séparément et ne sont pas des modifications réalisées par cet audit :
- Quiz 8, Q10 : la réponse stockée ajoute « non » et « mai » absents de l'énoncé.
- Quiz 13, Q3 : la réponse stockée ajoute également « non » et « mai » absents de l'énoncé.
- Quiz 12, Q10 : l'explication stockée ne correspond pas à la question sur « consegnare/aprire ».
- Quiz 2, Q12 : réponse « abbiamo finito » divergente de la forme « avevamo finito » de l'exercice correspondant et de l'explication.

Ces points doivent être validés par un enseignant avant toute correction en production.

## 9. Registre pédagogique et associations

Aucune association vers le registre pédagogique n'a été trouvée dans les tables de liaison consultées pour les quiz 1–13 et les exercices 2–5.

Aucune association nouvelle n'a été créée. Les rapprochements présentés ici sont des résultats d'audit, pas des liens pédagogiques validés.

## 10. Recommandations ordonnées

1. Faire valider et corriger la réponse du Quiz 2 sur « finire » dans un processus contrôlé, en préservant les tentatives et snapshots historiques.
2. Vérifier le comportement des correcteurs pour les variantes de « mettersi d'accord ».
3. Décider si la répétition entre Quiz 7 et Quiz 12 est une révision volontaire.
4. Prévoir une stratégie d'identifiants uniques pour les nouvelles questions ; ne pas renommer les anciennes sans audit des références historiques.
5. Faire harmoniser competency, skill_code et les catégories d'erreur par un enseignant, question par question.
6. Décider si le quiz 1 doit avoir un exercice compagnon ; ne pas créer celui-ci automatiquement.
7. Valider les niveaux CEFRL et la cohérence de notation sans inférence automatique.
8. Après validation, définir les associations dans le registre pédagogique en distinguant quiz et exercice.

## 11. Sécurité et impact

Audit en lecture seule. Aucun quiz, exercice, version, question, identifiant, réponse, explication, tentative, note, statut, classe ou association n'a été modifié. Aucune migration SQL n'a été exécutée.
