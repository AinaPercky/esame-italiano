# P0-08C.8.32 — Grille et revue CECR des ressources de grammaire

**Périmètre :** Supabase production `italian_exam`, consultation strictement en lecture seule.  
**Date :** 2026-12-06  
**Décision :** aucune écriture en base, aucun changement de niveau, aucun retrait ou regroupement de ressource.

## 1. Résultat de l'inventaire

La requête sur les ressources de catégorie `Grammaire` dont le champ `level` est NULL retourne :

- **23 quiz**, contenant au total 541 questions.
- **2 exercices publiés**, version courante 2, contenant chacun 30 questions.
- **25 ressources** à examiner dans ce lot.

Répartition des questions de quiz par `skill_code` :

| Skill code | Quiz | Questions |
|---|---:|---:|
| ARTICOLI | 2 | 95 |
| PREPOSIZIONI | 4 | 125 |
| AGGETTIVI_POSSESSIVI | 4 | 53 |
| AGGETTIVI_DIMOSTRATIVI | 1 | 10 |
| PAROLE_INTERROGATIVE | 1 | 10 |
| VERBO_PIACERE | 2 | 30 |
| PRONOMI_DIRETTI_INDIRETTI | 2 | 50 |
| GRAMMATICA | 1 | 8 |
| NULL | 6 | 180 |

Les 6 quiz sans `skill_code` ne sont pas automatiquement classés : leur contenu a été examiné séparément. La catégorie seule ne suffit pas à établir le thème ou le niveau.

## 2. Grille CECR provisoire

Les niveaux ci-dessous sont des **hypothèses pédagogiques**, fondées sur les structures effectivement observées et non sur le titre, le statut ou le code seul.

| Domaine / ressources observées | Hypothèse | Justification et réserves |
|---|---|---|
| Articles déterminatifs, exercices 1 et 2 | A1 | Choix de l'article selon genre, nombre et initiale du nom. |
| Prépositions simples et emploi dans des phrases courtes | A1 | `a`, `in`, `di`, lieux et destinations courantes. |
| Prépositions dans des constructions lexicalisées ou articulées | A2 à confirmer | Présence de formes articulées et de régimes verbaux ; distinguer les items simples des items plus complexes. |
| Possessifs | A1–A2 | Accord avec le nom, présence de l'article, formes de politesse et cas familiaux à vérifier dans l'ensemble du lot. |
| Démonstratifs questo/quello | A1–A2 | Accord en genre/nombre et choix déictique ; contexte parfois insuffisant pour une réponse unique. |
| Mots interrogatifs | A1 | Questions personnelles et informations usuelles : come, dove, quando, chi, quanto. |
| Verbo piacere : bases, intermédiaire, piace/piacciono | A1–A2 | Construction indirecte, accord singulier/pluriel ; le lot « intermédiaire » doit être confirmé item par item. |
| Pronoms COD/COI au présent | A2 provisoire | Identification COD/COI et pronoms simples ; vérifier les ambiguïtés de valence et les réponses acceptées. |
| Dire, fare et verbes en -isc- | A1–A2 provisoire | Présent de l'indicatif, alternances et verbes irréguliers ; le contenu relève aussi de la conjugaison et pourrait être taxonomiquement mieux classé dans ce domaine. |

### Ressource transversale à ne pas classer comme simple grammaire

- Quiz `c3e08473-7fe2-473b-a507-6de4b14ae1f6`, « Test di livello A2 per principianti » : 40 questions, `skill_code` NULL. Il s'agit d'un diagnostic transversal, pas d'un exercice homogène de grammaire. Le titre ne constitue pas une preuve suffisante pour valider son niveau réel. Il doit rester hors de l'affectation thématique grammaticale définitive jusqu'à une revue complète du test.

## 3. Ressources COD/COI concernées

Quiz examinés :

- `526cc79c-8214-486c-a798-3e964afa8549` — Esercizio 1, 25 questions.
- `f27c0cb7-f0a5-4672-835d-08aaf93fbf7a` — Esercizio 2, 30 questions.
- `ebae7928-6fad-459d-bd66-be163e113c9a` — Esercizio 3, 30 questions.
- `a877b31f-a386-4a84-a135-118a904773fd` — Esercizio 3, 30 questions.
- `0f5a8c44-87dd-4173-aa64-30f5fc68e5eb` — Esercizio 4, 30 questions.
- `5151e85b-7b88-4076-a6e1-a4183b105694` — Pronomi diretti e indiretti di terza persona, 25 questions.

Exercices publiés, version courante 2 :

- `264afb17-6bc0-4edd-bd4a-ec70ea0e028a` — Esercizio 3, 30 questions.
- `8991850a-33f4-44f3-9e96-b612f30cc4bf` — Esercizio 4, 30 questions.

Les questions d'échantillon confirment le travail sur les pronoms simples `lo/la/li/le`, `mi/ti/ci/vi`, `gli/le` et sur la distinction COD/COI. Les niveaux A2 restent provisoires : la difficulté varie entre reconnaissance grammaticale et production du pronom dans une phrase.

Deux quiz portant le même titre « Esercizio 3 » ont déjà été identifiés dans l'audit précédent comme ayant un contenu de questions identique après neutralisation des identifiants internes. **Les deux IDs doivent être conservés** ; cette revue ne recommande aucune fusion ni suppression.

## 4. Contrôles ciblés et limites

- Aucun marqueur textuel correspondant aux formes combinées recherchées (`glielo`, `gliela`, `glieli`, `gliele`, `gliene`, ainsi que quelques formes impératives composées déjà signalées dans le projet) n'a été trouvé dans les questions de quiz de ce lot.
- Ce contrôle est lexical et ne remplace pas une validation linguistique complète de toutes les variantes de réponse.
- Plusieurs questions utilisent des réponses alternatives ou des contextes qui peuvent admettre plusieurs formulations. Les réponses stockées doivent être contrôlées avant toute normalisation du niveau ou de la correction.
- Les 6 quiz dont le `skill_code` est NULL demandent une revue de contenu ; un code manquant n'autorise pas à leur attribuer automatiquement un thème.

## 5. Décisions proposées

1. Conserver les 25 ressources et tous leurs identifiants.
2. Enregistrer les niveaux du tableau uniquement dans une future grille de validation humaine ; ne rien écrire dans Supabase à ce stade.
3. Séparer les prépositions simples A1 des constructions plus complexes à confirmer A2.
4. Maintenir le test de niveau comme ressource diagnostique transversale.
5. Réexaminer les items COD/COI à réponse potentiellement ambiguë et les deux quiz Esercizio 3 identiques sans fusion.
6. Vérifier la taxonomie de « Verbi DIRE, FARE e verbi in -ISC » : son contenu relève probablement davantage de la conjugaison que de la grammaire générale.

## 6. Sécurité et portée

Cette étape n'a exécuté que des requêtes `SELECT`. Aucune table, ressource, version, affectation de classe, tentative, résultat ou donnée de production n'a été modifiée. Ce document est une analyse de travail et ne constitue pas une validation CECR définitive.
