# P0-08C.8.9 — Audit détaillé des quiz « Passato prossimo » 6 à 13

Date : 5 décembre 2026  
Périmètre : huit quiz A2 de production, lecture seule. Aucune donnée de production n'a été modifiée.

## 1. Périmètre et état

Les huit ressources examinées sont :
- Passato prossimo Esercizio 6 — `a2600006-1111-4a26-8a06-000000000006`
- Passato prossimo Esercizio 7 — `a2600007-1111-4a26-8a06-000000000007`
- Passato prossimo Esercizio 8 — `a2600008-1111-4a26-8a06-000000000008`
- Passato prossimo Esercizio 9 — `a2600009-2222-4a26-8a06-000000000009`
- Passato prossimo Esercizio 10 — `a2600010-2222-4a26-8a06-000000000010`
- Passato prossimo Esercizio 11 — `a2600011-2222-4a26-8a06-000000000011`
- Passato prossimo Esercizio 12 — `a2600009-1111-4a26-8a06-000000000009`
- Passato prossimo Esercizio 13 — `a2600010-1111-4a26-8a06-000000000010`

Chaque quiz est en brouillon, niveau stocké A2, catégorie historique « Conjugaison », avec 10 questions à 2 points, soit 20 points par quiz. Les 80 questions ont un énoncé, une réponse attendue, une explication, une compétence, un code de compétence et au moins une catégorie d'erreur renseignés.

La présence de ces métadonnées ne constitue pas une validation pédagogique de leur justesse.

## 2. Répartition des compétences déclarées

| Quiz | AUX | Participe | Réfléchis | Accord COD | Usage |
|---|---:|---:|---:|---:|---:|
| 6 | 8 | 2 | 0 | 0 | 0 |
| 7 | 3 | 3 | 2 | 0 | 2 |
| 8 | 8 | 0 | 0 | 2 | 0 |
| 9 | 5 | 1 | 0 | 3 | 1 |
| 10 | 6 | 1 | 2 | 1 | 0 |
| 11 | 7 | 0 | 0 | 3 | 0 |
| 12 | 6 | 0 | 2 | 2 | 0 |
| 13 | 5 | 0 | 1 | 4 | 0 |

Codes historiques :
- AUX : `PASSATO_PROSSIMO_AUX`
- Participe : `PASSATO_PROSSIMO_PARTICIPLE`
- Réfléchis : `PASSATO_PROSSIMO_REFLEXIVE`
- Accord COD : `PASSATO_PROSSIMO_COD_AGREEMENT`
- Usage : `PASSATO_PROSSIMO_USAGE`

La répartition montre une dominante du choix de l'auxiliaire, mais les quiz ne forment pas une progression parfaitement régulière. Les exercices 11 et 13 sont particulièrement concentrés sur les auxiliaires et l'accord. Cela peut être intentionnel, mais les objectifs de chaque quiz doivent être documentés avant toute affectation au registre.

## 3. Erreurs de correction à priorité élevée

### 3.1 Quiz 8 — question 10 : réponse attendue incompatible avec l'énoncé

Question :
> Noi ______ un viaggio così lungo. (fare)

Réponse stockée :
`non abbiamo mai fatto`

L'énoncé ne contient ni négation (`non`) ni adverbe `mai`. La réponse attendue ajoute deux éléments lexicaux qui ne sont pas demandés. La réponse cohérente avec l'énoncé est `abbiamo fatto`.

**Diagnostic :** anomalie de correction certaine au regard de l'énoncé stocké. À corriger après validation par l'enseignant.

### 3.2 Quiz 13 — question 3 : réponse attendue incompatible avec l'énoncé

Question :
> Io ______ così tanto per preparare una cena. (impegnarsi)

Réponse stockée :
`non mi sono mai impegnato / non mi sono mai impegnata`

L'énoncé ne comporte ni `non` ni `mai`. La réponse attendue ajoute une négation et un adverbe absents de la consigne. Les formes attendues selon le genre du locuteur sont `mi sono impegnato` ou `mi sono impegnata`.

**Diagnostic :** anomalie de correction certaine au regard de l'énoncé stocké. À corriger après validation par l'enseignant.

### 3.3 Quiz 12 — question 10 : explication sans rapport avec la question

Question :
> I pacchi? Il corriere li ______ stamattina, ma noi non li ______ ancora. (consegnare / aprire)

Réponse stockée :
`ha consegnati | abbiamo ancora aperti`

L'explication stockée parle de `piacere`, du sujet `le mostre` et d'un accord féminin pluriel. Elle ne correspond ni aux verbes, ni au sujet, ni aux compléments de la question. La réponse stockée est en revanche cohérente avec les deux propositions : `Il corriere li ha consegnati...` et `...noi non li abbiamo ancora aperti`.

**Diagnostic :** explication manifestement copiée depuis une autre question. La réponse attendue ne doit pas être modifiée sur la seule base de cette anomalie d'explication.

## 4. Recouvrements et identifiants

### 4.1 Question répétée entre quiz

L'énoncé suivant apparaît à l'identique dans les quiz 7 et 12 :
> Domenica noi ______ molto alla festa. (divertirsi)

Il s'agit d'une répétition de question à examiner pour décider si elle est une révision volontaire ou une duplication non souhaitée.

### 4.2 Identifiants de questions réutilisés

Les identifiants `pp9_01` à `pp9_10` sont réutilisés entre les quiz 9 et 12. Les identifiants `pp10_01` à `pp10_10` sont réutilisés entre les quiz 10 et 13.

Les recherches dans le frontend montrent que les réponses et retours des quiz sont généralement indexés par `question.id` dans le contexte d'un quiz. L'audit ne démontre donc pas de collision fonctionnelle entre deux quiz distincts. Il s'agit néanmoins d'une faiblesse de traçabilité : des identifiants globalement uniques seraient préférables pour faciliter les exports, analyses transversales et outils d'édition. Ne pas renommer les identifiants sans vérifier les tentatives et les références historiques.

## 5. Autres points de vigilance

- Quiz 12 question 9 : `Ieri Luca ______ le scale di corsa. (salire)`, réponse `ha salito`. L'emploi transitif de `salire` avec `le scale` justifie l'auxiliaire `avere`. La phrase est correcte, même si l'exemple mérite d'être expliqué avec précision.
- Quiz 13 question 4 : `Ieri i ragazzi ______ le scale a piedi. (salire)`, réponse `hanno salito`. Même construction transitive, réponse cohérente.
- Quiz 10 question 4 : `correre` est employé avec une destination (`in ufficio`) et la réponse `sono corsi` est défendable dans cette lecture de mouvement. Il serait utile de préciser la règle dans l'explication.
- Les explications de certains items restent très brèves et les catégories d'erreur sont toutes ramenées à « Erreur de formation du passato prossimo ». Cette catégorie unique est trop large pour un diagnostic fin des erreurs d'auxiliaire, de participe et d'accord.
- Quiz 8 question 2 accepte `avete mai letto` alors que l'énoncé ne contient pas `mai`. La forme `avete letto` est cohérente ; l'alternative avec `mai` ajoute un adverbe non sollicité. À vérifier avec le correcteur, sans conclure à un faux positif sans test de scoring.

## 6. Recommandations

1. Garder les huit quiz en brouillon tant que les réponses et explications signalées ne sont pas corrigées et validées.
2. Faire valider les corrections des questions 8.10 et 13.3 par l'enseignant responsable.
3. Remplacer l'explication de la question 12.10 par une explication portant sur `avere`, le pronom direct `li` et l'accord des participes `consegnati/aperti`.
4. Vérifier l'acceptation des réponses contenant des mots supplémentaires (`mai`, `non`) dans le moteur de correction des réponses textuelles.
5. Traiter les identifiants réutilisés comme un point de traçabilité, pas comme un bug confirmé. Toute éventuelle normalisation doit préserver les tentatives, les réponses et les statistiques historiques.
6. Revoir la pertinence des catégories d'erreur et des compétences question par question avec un enseignant. Ne pas propager automatiquement les codes historiques vers le registre pédagogique.
7. Continuer par l'audit de recouvrement entre les quiz 6 à 13 et les quiz/exercices 1 à 5, puis examiner les deux leçons A2.

## 7. Impact et sécurité

Audit en lecture seule. Aucun quiz n'a été publié, corrigé ou modifié. Aucune tentative, réponse, note, classe ou relation pédagogique n'a été touchée. Ce rapport documente des anomalies candidates à validation ; il ne constitue pas une modification de la base.
