# P0-08C.8.5 — Analyse détaillée des ressources COD/COI

**Périmètre :** groupe candidat G-01 du document P0-08C.8.4.  
**Source :** lecture SQL en lecture seule de la base de production le 5 décembre 2026.  
**Statut :** analyse préparatoire — aucune décision pédagogique définitive.  
**Effet sur la production :** aucun. Aucune ressource, tentative, réponse, note, version ou métadonnée n'a été modifiée.

## 1. Inventaire et état technique observé

| Module | Identifiant source | Contenu constaté | État |
|---|---|---|---|
| Exercice 01 | `a7a7628a-cc61-48c6-960f-ae9ed1eb68a0` | 15 QCM ; formes lo, la, gli, le ; exemples avec vedere, chiamare, telefonare, scrivere, ascoltare, etc. | published ; version courante présente |
| Exercice 02 | `2ba04396-9cb7-4349-b8a8-943c44c43282` | Description annonce 15 QCM sur COD/COI singulier et pluriel. | published ; **current_version_id NULL**, aucun contenu de version accessible par le lien courant |
| Exercice 03 | `264afb17-6bc0-4edd-bd4a-ec70ea0e028a` | 30 questions ; QCM, texte libre et remise en ordre. | published ; version présente |
| Exercice 04 | `8991850a-33f4-44f3-9e96-b612f30cc4bf` | 30 questions ; QCM, texte libre et remise en ordre. | published ; version présente |
| Leçon | `d39cccd4-e3e6-45a1-bd00-ce49ef899f40` | 9 blocs : dialogue, découverte, tableaux de règles, cartes de règles, conseil, exemples, module, récapitulatif. | published ; niveau source A2 |
| Quiz 01 | `526cc79c-8214-486c-a798-3e964afa8549` | 25 questions textuelles ; substitution de pronoms dans des phrases contextualisées. | launched |
| Quiz 02 | `f27c0cb7-f0a5-4672-835d-08aaf93fbf7a` | 30 questions ; QCM, remise en ordre et texte libre. | launched |
| Quiz 03-A | `a877b31f-a386-4a84-a135-118a904773fd` | 30 questions ; QCM, remise en ordre et texte libre. | draft |
| Quiz 03-B | `ebae7928-6fad-459d-bd66-be163e113c9a` | 30 questions ; QCM, remise en ordre et texte libre. | draft |
| Quiz 04 | `0f5a8c44-87dd-4173-aa64-30f5fc68e5eb` | 30 questions ; QCM, remise en ordre et texte libre. | draft |
| Quiz « terza persona » | `5151e85b-7b88-4076-a6e1-a4183b105694` | 25 questions textuelles sur lo, la, li, le, gli, avec COD et COI de troisième personne. | closed |

Les niveaux absents restent absents. Le niveau A2 de la leçon est une valeur historique du module et n'est pas revalidé par cette analyse.

## 2. Comparaison des contenus et recouvrements

Une comparaison des libellés de questions (normalisés uniquement par comparaison exacte du texte, sans modifier les données) donne les résultats suivants :

| Comparaison | Énoncés distincts communs |
|---|---:|
| Exercice 03 ↔ Quiz 03-A | 27 |
| Exercice 03 ↔ Quiz 03-B | 27 |
| Quiz 03-A ↔ Quiz 03-B | 27 |
| Exercice 04 ↔ Quiz 04 | 27 |
| Exercice 03 ↔ Exercice 04 | 1 |
| Exercice 03 ↔ Quiz 04 | 1 |
| Exercice 04 ↔ Quiz 03-A / 03-B | 1 |
| Quiz 03-A / 03-B ↔ Quiz 04 | 1 |

**Interprétation prudente :**
- Les Quiz 03-A et 03-B présentent un très fort recouvrement de formulation avec l'Exercice 03 et entre eux. Ils peuvent être des copies, variantes ou versions de diffusion d'un même ensemble, mais la comparaison des seuls énoncés ne permet pas de conclure à l'identité des réponses, options, barèmes ou règles de correction.
- Le Quiz 04 présente un recouvrement analogue avec l'Exercice 04.
- Les exercices 03 et 04 semblent être deux ensembles distincts, avec un seul énoncé identique retrouvé entre eux.
- Avant tout regroupement, une comparaison champ par champ (options, réponses acceptées, explications, points, limites de temps, types et règles de correction) est nécessaire pour déterminer si ces ressources sont des variantes réellement équivalentes ou des évaluations distinctes.

## 3. Progression pédagogique observable

### A. Noyau d'entrée — identification et choix des pronoms

L'Exercice 01 est une base d'entrée claire : 15 QCM courts, phrases simples et opposition entre COD et COI. Les questions alternent les formes directes (lo/la/le) et indirectes (gli/le), mais l'ensemble mélange déjà les deux notions au lieu de les introduire séparément.

**Point à examiner :** vérifier si l'apprenant a reçu une explication préalable des verbes construits avec `a` (par exemple telefonare a, scrivere a), car le choix du pronom indirect dépend de cette construction.

### B. Exercice 02 — anomalie de publication à résoudre séparément

Le titre et la description annoncent une suite A1 axée sur la distinction singulier/pluriel. Or, la ressource est publiée alors que `current_version_id` est NULL et qu'aucun contenu n'est récupérable via la version courante.

**Décision technique proposée :** ne pas rattacher cette ressource à une famille de contenu tant que l'enseignant ou l'administrateur n'a pas vérifié si le contenu existe dans un historique, s'il doit être restauré ou si la publication doit être corrigée. Ne pas créer de version ni changer son statut dans le cadre de cet audit.

### C. Ensemble des exercices / quiz 03 — extension des usages

L'Exercice 03 comporte 30 questions et plusieurs formats. Les énoncés observés couvrent notamment :
- distinction entre COD et COI à partir de la construction verbale ;
- pronoms directs et indirects au singulier et au pluriel ;
- pronoms de première et deuxième personne ;
- négation et position du pronom ;
- verbes modaux et position du pronom ;
- verbes comme `piacere` et `mancare` ;
- réponses textuelles et remise en ordre.

Le Quiz 03-A et le Quiz 03-B reprennent 27 formulations distinctes de l'Exercice 03. Il est donc préférable de les traiter provisoirement comme des **supports fortement apparentés à vérifier**, et non comme trois étapes successives distinctes.

### D. Ensemble des exercices / quiz 04 — second ensemble à comparer

L'Exercice 04 aborde entre autres les constructions avec COI pluriel, la négation, les COD pluriels et les verbes qui régissent un complément indirect. Le Quiz 04 partage 27 formulations distinctes avec cet exercice.

Le contenu suggère un second ensemble d'évaluation apparenté à l'Exercice 04. Il ne faut toutefois pas conclure que le niveau ou la difficulté est supérieur sans examiner l'ensemble des items et leur barème.

### E. Quiz « terza persona »

Ce quiz se concentre explicitement sur les pronoms de troisième personne. Il contient des COD (lo, la, li, le) et des COI (gli, le), notamment avec scrivere a, parlare a, piacere a, telefonare a, regalare a. Il semble avoir un périmètre plus ciblé que les exercices 03/04.

**Hypothèse à valider :** le conserver comme sous-ensemble distinct centré sur la troisième personne, plutôt que l'intégrer automatiquement à un parcours général COD/COI.

### F. Leçon

L'objectif déclaré est de faire découvrir la différence entre COD et COI, reconnaître les pronoms correspondants et les employer dans des phrases simples. Sa structure en neuf blocs est cohérente avec une démarche inductive.

**Question pédagogique :** la leçon publiée au niveau source A2 sert-elle d'introduction à tous les exercices, ou plutôt de support à une révision structurée ? L'enseignant doit confirmer le niveau cible et l'ordre d'utilisation.

## 4. Proposition de découpage à soumettre à l'enseignant

Ce découpage est une proposition de travail, non une création de familles dans le registre.

| Sous-ensemble candidat | Ressources candidates | Motif | Décision requise |
|---|---|---|---|
| A — bases COD/COI | Exercice 01 ; éventuellement Quiz 01 | Phrases simples, choix ou substitution des pronoms | Confirmer leur équivalence et l'ordre |
| B — distinction et formes élargies | Exercice 03 + Quiz 03-A / 03-B | Recouvrement de 27 formulations distinctes | Confirmer si quiz 03-A/B sont variantes ou doublons |
| C — second ensemble d'application | Exercice 04 + Quiz 04 | Recouvrement de 27 formulations distinctes | Confirmer si quiz 04 est la version quiz de l'exercice 04 |
| D — troisième personne | Quiz « terza persona » | Périmètre explicitement limité aux formes de troisième personne | Garder séparé ou rattacher à B/C |
| E — support théorique | Leçon COD/COI | Objectif explicite et neuf blocs pédagogiques | Confirmer sa place dans la progression |
| À suspendre | Exercice 02 | Version courante absente malgré le statut published | Vérifier restauration / publication avant rattachement |

Le Quiz 02 n'est pas positionné dans une progression définitive : son contenu doit être comparé intégralement aux autres ensembles avant de déterminer sa place.

## 5. Contrôles complémentaires avant décision finale

1. Comparer intégralement les 27 items communs entre chaque paire apparentée : options, bonnes réponses, explications, points, délais et règles de correction.
2. Vérifier les versions historiques de l'Exercice 02 et déterminer pourquoi `current_version_id` est vide.
3. Vérifier si les deux Quiz 03 ont des différences de classe, de publication, de questions ou de paramètres malgré le fort recouvrement des énoncés.
4. Confirmer le niveau cible et la progression avec l'enseignant.
5. Définir un objectif pédagogique commun distinct pour chaque sous-ensemble validé.

## 6. Décision de l'enseignant

À compléter explicitement :

- Sous-ensemble A : `VALIDER / SCINDER / FUSIONNER / EXCLURE / À APPROFONDIR`
- Sous-ensemble B : `VALIDER / SCINDER / FUSIONNER / EXCLURE / À APPROFONDIR`
- Sous-ensemble C : `VALIDER / SCINDER / FUSIONNER / EXCLURE / À APPROFONDIR`
- Sous-ensemble D : `VALIDER / SCINDER / FUSIONNER / EXCLURE / À APPROFONDIR`
- Sous-ensemble E : `VALIDER / SCINDER / FUSIONNER / EXCLURE / À APPROFONDIR`
- Exercice 02 : décision de vérification/restauration à part.

Pour chaque validation, préciser les identifiants inclus, l'objectif commun, le niveau CECRL s'il est validé, le domaine/thème, la date et le rôle du validateur.

**Règle stricte :** aucune famille, aucun thème, aucun rattachement ni aucune métadonnée ne sera écrit dans Supabase sur la seule base de cette analyse.
