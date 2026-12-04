# P0-06.3 — Proposition de normalisation pédagogique

> **Nature du document :** audit et propositions uniquement. Ce document ne constitue pas une autorisation de modifier les données de production.

## 1. Périmètre et état observé

Inventaire en lecture seule de la base Supabase de production (projet `lkgrthomtxbupquodgwc`) :

| Ressource | Total | Métadonnées incomplètes relevées |
|---|---:|---|
| Quiz | 83 | 48 sans niveau ; 6 avec catégorie `Autre` |
| Exercices | 11 | 4 sans niveau ; 2 catégories stockées sous `Grammatica` |
| Leçons | 7 | Aucun niveau ni type manquant |

Les quiz contiennent 1 647 questions. 396 questions ne possèdent pas à la fois `competency` et `skill_code`.

Répartition des 396 questions :

| Statut du quiz | Nombre de questions à enrichir |
|---|---:|
| `launched` | 70 |
| `draft` | 280 |
| `closed` | 46 |
| **Total** | **396** |

Les 70 questions des quiz lancés se trouvent dans deux ressources :
- `Verbi regolari al presente (-are, -ere, -ire): senza verbi in -isc e senza verbi a suono duro (-care, -gare) - Esercizio 1` : 30 questions, niveau A1 et catégorie Conjugaison déjà renseignés.
- `Test di livello A2 per principianti` : 40 questions, niveau absent et catégorie enregistrée comme Grammaire.

Les autres quiz lancés examinés ne présentent pas de lacune de diagnostic sur leurs questions, même si certaines métadonnées de quiz restent incomplètes.

## 2. Référentiel applicatif confirmé

Le code source `src/types.ts` définit :
- niveaux CECRL : `A1`, `A2`, `B1`, `B2`, `C1`, `C2` ;
- catégories quiz : `Vocabulaire`, `Grammaire`, `Thème`, `Conjugaison`, `Fonctions du langage`, `Compréhension écrite`, `Compréhension orale`, `Expression écrite`, `Expression orale`, `Culture et civilisation italiennes`, `Orthographe et prononciation`, `Autre`.

La normalisation applicative `normalizeQuizCategory` ne reconnaît pas `Grammatica` comme catégorie canonique et retombe sur `Autre`. Les deux exercices concernés doivent donc faire l'objet d'une harmonisation contrôlée vers `Grammaire`, après vérification des consommateurs du champ `category` propres au module exercices.

## 3. Propositions de correction — métadonnées des ressources

| Ressource / groupe | Valeur actuelle | Proposition | Décision |
|---|---|---|---|
| Verbi regolari al presente — Esercizio 1 (quiz lancé) | A1 / Conjugaison | Conserver A1 / Conjugaison | Forte confiance |
| Test di livello A2 per principianti (quiz lancé, 40 questions) | Niveau absent / Grammaire | Garder Grammaire ; ne pas attribuer A2 automatiquement | Revue pédagogique requise |
| La cucina e le ricette (quiz lancé) | Niveau absent / Autre | Catégorie candidate : Vocabulaire ; niveau à examiner | Validation requise |
| Vocabolario & Descrizione: Gli Animali (quiz lancé) | Niveau absent / Autre | Catégorie candidate : Vocabulaire ; niveau à examiner | Validation requise |
| Exercices avec catégorie `Grammatica` (2) | Grammatica | Candidat : Grammaire | Vérifier les usages UI/API avant harmonisation |
| 4 exercices publiés sans niveau | Niveau absent | Évaluer les consignes et toutes les questions avant attribution | Revue requise |

**Pourquoi ne pas affecter A2 au test de niveau ?** Les premières questions visibles évaluent plusieurs notions (présent, prépositions, pronoms COD/COI, possessifs et constructions avec *piacere*). Le titre du test n'établit pas que toutes les questions sont au niveau A2. Il faut examiner les 40 questions et distinguer le niveau cible du test de son niveau de difficulté réel.

Les titres ne sont jamais une preuve suffisante pour attribuer un niveau. Les doublons de titre, notamment `La cucina e le ricette`, restent des ressources distinctes tant que leurs contenus et leurs identifiants n'ont pas été comparés.

## 4. Enrichissement des questions : règles proposées

Chaque question doit recevoir :
- `competency` : libellé lisible et précis de la compétence réellement évaluée ;
- `skill_code` : identifiant stable, en majuscules, sans dépendre du libellé traduit ;
- `error_categories` et `error_category_map` uniquement lorsque les erreurs possibles sont explicites et validées par l'enseignant.

Exemples de codes candidats (à valider avant usage) :
- `PRESENT_REGULAR_VERBS` — conjugaison des verbes réguliers au présent ;
- `OBJECT_PRONOUNS_DIRECT` — emploi des pronoms COD ;
- `OBJECT_PRONOUNS_INDIRECT` — emploi des pronoms COI ;
- `ITALIAN_PREPOSITIONS` — choix des prépositions ;
- `POSSESSIVE_ADJECTIVES` — adjectifs possessifs ;
- `PIACERE_CONSTRUCTION` — construction du verbe *piacere*.

Ces exemples ne sont pas une attribution automatique aux questions. Pour les questions à trous multiples, la compétence doit refléter la notion effectivement travaillée dans les phrases et non seulement le type technique de question (`verbes_trous`, `mots_trous`, QCM, texte).

Ne jamais générer automatiquement des causes d'erreur. Les champs `error_categories` et `error_category_map` exigent une validation explicite du professeur ; une réponse incorrecte ne permet pas à elle seule de déduire la cause de l'erreur.

## 5. Ordre de traitement recommandé

1. **Lot A — ressources lancées :** les 70 questions concernées. Priorité aux contenus accessibles aux apprenants. Enrichir d'abord les 30 questions A1 de conjugaison, puis faire valider les 40 questions du test de niveau.
2. **Lot B — brouillons :** les 280 questions. Enrichir au moment de la revue pédagogique avant publication ; compléter les niveaux manquants à partir des contenus.
3. **Lot C — ressources fermées :** les 46 questions. Traiter lors d'une réactivation ou d'une demande d'analyse historique, sans modifier le statut.
4. **Métadonnées de ressources :** examiner les quiz sans niveau et les catégories `Autre`, puis les exercices sans niveau et les catégories non canoniques.
5. **Leçons :** aucune correction de niveau/type à prévoir sur la base de l'inventaire actuel. Un `quiz_ref` nul n'est pas une anomalie en soi : une leçon peut être autonome.

## 6. Garde-fous avant toute écriture future

Toute opération de correction devra être préparée comme un lot contrôlable, avec :
- export préalable des lignes et JSON concernés ;
- conservation stricte des identifiants, statuts, dates, versions et relations ;
- mise à jour ciblée des seules colonnes ou propriétés explicitement validées ;
- aucune fusion de ressources sur la base du titre ;
- aucun changement des tentatives, soumissions, scores, historiques, affectations de classe ou lancements ;
- vérification du nombre de lignes et des valeurs avant/après ;
- requêtes de contrôle post-opération et possibilité de restauration à partir de l'export.

Les quiz et les exercices restent deux types de ressources distincts. Les règles de catégorie du module exercices doivent être vérifiées séparément du référentiel quiz avant toute normalisation.

## 7. Hors périmètre de cette étape

- Aucune requête `INSERT`, `UPDATE`, `DELETE` ou DDL.
- Aucune migration Supabase.
- Aucun changement de données en production.
- Aucun changement de statut, de contenu pédagogique ou de barème.

## 8. Sources de référence

- `src/types.ts` — `CEFR_LEVELS`, `QUIZ_CATEGORIES`, `normalizeQuizCategory`, `QuizQuestion`.
- `src/views/QuizzesAdminView.tsx` — utilisation des types et métadonnées de quiz.
- `src/views/ExercisesAdminView.tsx` — module exercices et diagnostic pédagogique.
- `docs/rapport-enrichissement-quiz-existants.md` — précédent enrichissement des questions, à ne pas confondre avec l'inventaire actuel.
- Inventaire SQL en lecture seule réalisé pour P0-06.2 et compléments P0-06.3.

---
**Statut :** proposition documentaire à relire. Les valeurs suggérées ne sont pas encore approuvées pour écriture en base.
