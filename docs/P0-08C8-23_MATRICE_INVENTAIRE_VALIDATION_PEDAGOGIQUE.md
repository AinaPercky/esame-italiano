# P0-08C.8.23 — Matrice d’inventaire et de validation pédagogique

## 1. Cadre de l’audit

- Base inspectée : Supabase `italian_exam` (`lkgrthomtxbupquodgwc`).
- Date de l’observation : 6 décembre 2026.
- Méthode : requêtes SQL SELECT uniquement, comptages et vérifications de références.
- Aucune donnée, table, contrainte, politique RLS ou migration n’a été modifiée.
- Les niveaux/catégories proposés par le titre ou la description sont des indices de revue, jamais des valeurs à écrire automatiquement.

## 2. Inventaire global

| Famille | Total | Niveau renseigné | Niveau manquant | État observé |
|---|---:|---:|---:|---|
| Leçons | 7 | 7 | 0 | 6 brouillons, 1 publiée |
| Quiz | 86 | 35 | 51 | 46 brouillons, 33 clôturés, 7 lancés |
| Exercices | 13 | 7 | 6 | 13 publiés |
| **Total** | **106** | **49** | **57** | |

Attention : `closed` et `launched` sont des états propres au cycle de vie des quiz ; ils ne doivent pas être convertis en `published` ou `draft` sans règle métier validée.

## 3. Matrice par catégorie

### Leçons

| Catégorie source | Nombre | Niveaux absents | Revue à effectuer |
|---|---:|---:|---|
| grammaire | 5 | 0 | Distinguer grammaire, morphosyntaxe et fonctions grammaticales |
| fonction | 1 | 0 | Déterminer si la taxonomie canonique est « communication/fonctions » |
| vocabulaire | 1 | 0 | Confirmer le domaine lexical et le thème précis |

### Exercices

| Catégorie source | Nombre | Niveaux absents | Revue à effectuer |
|---|---:|---:|---|
| Conjugaison | 7 | 3 | Identifier le temps/mode et la compétence ciblée |
| Grammaire | 4 | 2 | Distinguer les notions et vérifier la progression |
| Vocabulaire | 2 | 1 | Définir le champ lexical et le thème |

### Quiz

| Catégorie source | Nombre | Niveaux absents | Revue à effectuer |
|---|---:|---:|---|
| Conjugaison | 41 | 15 | Identifier temps, mode, régularité et complexité |
| Grammaire | 25 | 23 | Préciser la notion grammaticale et le prérequis |
| Vocabulaire | 17 | 10 | Définir le champ lexical et le niveau |
| Fonctions du langage | 1 | 1 | Déterminer la fonction communicative |
| Thème | 2 | 2 | Distinguer un thème culturel d’une compétence linguistique |

## 4. Matrice de décision par famille

| Famille | Identifiant source | Champs déjà disponibles | Décision avant rattachement |
|---|---|---|---|
| Leçon | `lessons.id` (UUID) | titre FR/IT, type, niveau, objectif, statut, `quiz_ref` | Confirmer domaine, thème et objectif ; ne pas utiliser `quiz_ref` comme relation vérifiée |
| Quiz | `quizzes.id` (TEXT) | titre, catégorie, niveau nullable, statut, questions JSON, classe(s) | Préserver l’identifiant texte ; examiner les questions et le niveau ; confirmer l’objectif |
| Exercice | `exercises.id` (UUID) | titre, description, catégorie, niveau nullable, statut, version courante | Préserver l’identifiant UUID ; vérifier la version courante et le contenu avant classification |

Les identifiants des trois familles ne sont pas interchangeables. En particulier, les identifiants de quiz peuvent être des UUID ou des chaînes métier non-UUID ; la future relation doit stocker le texte source sans conversion.

## 5. Alertes détectées

### 5.1 Niveaux CECRL absents

57 ressources n’ont pas de niveau explicite :

- 51 quiz (dont 15 Conjugaison, 23 Grammaire, 10 Vocabulaire, 1 Fonction du langage et 2 Thème) ;
- 6 exercices (3 Conjugaison, 2 Grammaire, 1 Vocabulaire).

Action : revue pédagogique individuelle. Ne pas inférer le niveau à partir du seul titre, de la classe cible ou du niveau d’une ressource similaire.

### 5.2 Titres de quiz dupliqués

Deux paires de titres identiques après suppression des espaces de bord et normalisation de la casse :

| Titre normalisé | Identifiants |
|---|---|
| `la cucina e le ricette` | `707740ef-c7cc-40a1-ae4d-66a059c94b5c`, `quiz_1791818650435_hz6g` |
| `pronomi cod/coi (presente) – esercizio 3` | `a877b31f-a386-4a84-a135-118a904773fd`, `ebae7928-6fad-459d-bd66-be163e113c9a` |

Ces cas sont des doublons de titre potentiels, pas des doublons de contenu démontrés. Il faut comparer les questions, les réponses, le statut, l’historique et les classes avant toute décision. Aucun enregistrement ne doit être supprimé ou fusionné automatiquement.

### 5.3 Versions des exercices

Les 13 exercices ont une `current_version_id` non nulle et chaque référence pointe vers une ligne existante de `exercise_versions`. Aucun exercice sans version courante ni référence de version cassée n’a été détecté dans cet inventaire.

### 5.4 Relations leçon–quiz

Les 7 leçons ont un champ `quiz_ref` nul. Il n’existe donc pas de lien leçon–quiz déclaré dans ce champ. Cela n’exclut pas des associations pédagogiques implicites ou externes ; elles doivent être validées explicitement avant rattachement au registre.

### 5.5 Statuts

- Les 13 exercices sont publiés.
- Les 7 quiz lancés ne sont pas équivalents à des quiz publiés de manière permanente : ils peuvent être soumis à des fenêtres de lancement/expiration.
- Les 33 quiz clôturés doivent conserver leur statut historique.
- Le registre pédagogique ne doit pas modifier le statut opérationnel ni les droits d’accès des ressources.

## 6. Matrice de validation à appliquer aux 106 éléments

Chaque élément doit recevoir un état de revue, sans mutation de la base :

| Champ de validation | Valeurs possibles | Critère |
|---|---|---|
| Identité source | confirmé / anomalie | ID et famille vérifiés |
| Titre | confirmé / à clarifier | Titre descriptif, non ambigu |
| Domaine | proposé / validé / à revoir | Domaine du référentiel existant |
| Thème | à créer / proposé / validé | Thème précis, rattaché à la langue et au domaine |
| Niveau CECRL | confirmé / à évaluer / non applicable | Justifié par les tâches et prérequis |
| Objectif pédagogique | proposé / validé / à préciser | Compétence observable et cohérente |
| Difficulté | à évaluer / validée | Charge cognitive et complexité réelle |
| Relations | aucune / candidate / validée | Lien vers une cible existante, justifié |
| Statut de revue | non examiné / en revue / validé / rejeté | Validation par professeur habilité |
| Décision de catalogue | attente / prêt / exclu | Aucune création avant validation |

Les champs « proposé » et « candidate » sont des suggestions de travail et ne doivent pas être synchronisés avec les tables de production.

## 7. Ordre de traitement recommandé

1. **Préparer les thèmes** : le référentiel `pedagogical_topics` est vide ; établir la liste des thèmes par domaine et langue, puis la faire valider.
2. **Traiter les niveaux manquants** : commencer par les exercices et quiz actifs/utilisés, sans supposer que le statut suffit à déterminer le niveau.
3. **Examiner les doublons potentiels** : comparer le contenu et l’historique des deux paires identifiées.
4. **Valider les objectifs** : aligner chaque élément sur un objectif observable et un domaine.
5. **Confirmer les liens pédagogiques** : notamment les liens entre les leçons et quiz qui ont un contenu voisin.
6. **Établir une proposition de catalogue** : seulement après validation, générer un plan d’insertion contrôlable et réversible.

## 8. Garde-fous

- Aucun changement d’identifiant source.
- Aucune suppression ou fusion de quiz sur la seule base du titre.
- Aucun niveau, thème, domaine ou objectif inventé automatiquement.
- Aucune relation leçon–quiz déduite du seul rapprochement lexical.
- Aucune insertion dans `pedagogical_resources` ou ses tables de liaison à cette étape.
- Le catalogue ne doit jamais étendre l’accès aux ressources. Une leçon publiée reste accessible aux étudiants uniquement si elle est affectée à au moins une de leurs classes.
- Les ressources historiques (quiz clôturés, sessions terminées, résultats) doivent rester intactes.

## 9. Conclusion et étape suivante

L’inventaire met en évidence 57 niveaux absents et 2 paires de quiz ayant un titre potentiellement dupliqué. Les versions courantes des exercices sont cohérentes. Aucune relation leçon–quiz n’est déclarée via `lessons.quiz_ref`.

La prochaine étape recommandée est **P0-08C.8.24 — construire la taxonomie des thèmes pédagogiques à partir des ressources existantes**, en préparant une proposition de thèmes par domaine/langue et en la soumettant à validation avant toute écriture dans `pedagogical_topics`.

Aucun changement n’a été effectué dans la base de production.
