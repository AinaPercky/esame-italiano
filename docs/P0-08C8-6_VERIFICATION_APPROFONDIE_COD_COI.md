# P0-08C.8.6 — Vérification approfondie COD/COI

**Date de lecture :** 5 décembre 2026  
**Environnement :** Supabase production, requêtes strictement en lecture seule.  
**Statut :** constat technique documenté, recommandations soumises à validation.  
**Impact :** aucun changement de données, de statut, de version, de tentative, de réponse, de note ou de rattachement.

## 1. Résultat prioritaire — Exercice 02 : version historique présente

Ressource : `2ba04396-9cb7-4349-b8a8-943c44c43282`  
Titre : « Pronomi COD e COI – Esercizio 02: riconoscere e scegliere (A1) »

| Élément | Constat |
|---|---|
| Statut | `published` |
| `current_version_id` | `NULL` |
| Nombre de versions historiques | 1 |
| Version disponible | v1 |
| ID version v1 | `a0cf6f2d-5f84-4831-85b3-a4a913fb81d1` |
| Création de v1 | 2 décembre 2026 |
| Questions | 15 QCM |
| `skill_code` présent dans le contenu | `PRONOMI_COD_COI` |

Le contenu de la version 1 est récupérable et contient 15 questions avec options, réponses attendues, explications et limites de temps de 35 secondes. Il couvre les formes lo, la, li, le et gli, et oppose les compléments directs aux constructions indirectes avec notamment `telefonare a` et `scrivere a`.

**Conclusion technique :** le contenu n'est pas absent de la base. C'est la référence de version courante qui manque. Il faut investiguer la cause et vérifier les règles de lecture/publication avant toute correction.

**Action proposée, non exécutée :** examiner le code qui lit `current_version_id`, l'historique de création de l'exercice et les contraintes de cohérence de publication. Puis faire valider explicitement la remise en référence de la v1. Ne pas modifier le pointeur à ce stade.

## 2. Comparaison approfondie des ressources 03 et 04

Les comparaisons ont été effectuées par position de question dans les ensembles, en contrôlant séparément l'énoncé, la réponse, les options, l'explication, les points et le type.

### 2.1 Exercice 03 ↔ Quiz 03-B

| Champ comparé | Résultat |
|---|---:|
| Questions comparées | 30 |
| Énoncés identiques à la même position | 30 |
| Réponses attendues identiques | 30 |
| Options identiques | 10 |
| Explications identiques | 30 |
| Points identiques | 30 |
| Types identiques | 30 |

### 2.2 Quiz 03-A ↔ Quiz 03-B

| Champ comparé | Résultat |
|---|---:|
| Questions comparées | 30 |
| Énoncés identiques à la même position | 30 |
| Réponses attendues identiques | 30 |
| Options identiques | 10 |
| Explications identiques | 30 |
| Points identiques | 30 |
| Types identiques | 30 |

### 2.3 Exercice 04 ↔ Quiz 04

| Champ comparé | Résultat |
|---|---:|
| Questions comparées | 30 |
| Énoncés identiques à la même position | 30 |
| Réponses attendues identiques | 30 |
| Options identiques | 10 |
| Explications identiques | 30 |
| Points identiques | 30 |
| Types identiques | 30 |

**Précaution d'interprétation :** les résultats montrent un recouvrement très fort des structures et des contenus. Les options diffèrent sur une partie des comparaisons. Il ne faut donc pas conclure à une identité intégrale des questionnaires ni fusionner leurs enregistrements. Les différences d'options doivent être inspectées individuellement pour comprendre s'il s'agit de distracteurs réordonnés, de variantes ou de modifications pédagogiques.

Les comparaisons de texte effectuées dans l'étape précédente avaient également montré un recouvrement important entre les énoncés. Ces nouveaux résultats confirment le besoin de comparer les objets complets plutôt que de se fier aux seuls titres.

## 3. Recommandations provisoires sur les groupes

| Ensemble | Conclusion de l'audit | Recommandation |
|---|---|---|
| Exercice 03 + Quiz 03-B | 30 positions avec mêmes énoncés, réponses, explications, points et types ; options identiques sur 10 positions | Variante fortement apparentée ; comparer les 20 options restantes avant rattachement |
| Quiz 03-A + Quiz 03-B | 30 positions avec mêmes énoncés, réponses, explications, points et types ; options identiques sur 10 positions | Deux quiz fortement apparentés ; vérifier les différences d'options et les paramètres de lancement |
| Exercice 04 + Quiz 04 | Même constat de correspondance forte sur 30 positions ; options identiques sur 10 positions | Variante fortement apparentée ; comparer les options restantes |
| Exercice 02 | Version v1 disponible mais pointeur courant NULL | Suspendre tout rattachement jusqu'à diagnostic technique et validation |
| Quiz « terza persona » | Périmètre ciblé troisième personne | Garder candidat séparé jusqu'à validation pédagogique |
| Leçon COD/COI | Objectif explicite et structure en neuf blocs | Support théorique candidat, progression et niveau à confirmer |

Aucun groupe n'est déclaré fusionné. Les ressources doivent garder leurs identifiants et leurs historiques propres même si elles sont ultérieurement rattachées à une même famille pédagogique.

## 4. Vérifications encore nécessaires

1. Comparer individuellement les options des 20 positions non identiques pour chaque paire concernée.
2. Examiner les paramètres des quiz 03-A et 03-B : classes, durée, statut, date de lancement, expiration, paramètres de présence et éventuelles tentatives.
3. Vérifier le chemin applicatif de lecture des exercices publiés lorsque `current_version_id` est NULL.
4. Identifier si l'absence du pointeur de l'exercice 02 vient d'une opération incomplète, d'une ancienne migration ou d'un défaut applicatif.
5. Effectuer un test de cohérence sur les autres exercices publiés ayant un pointeur courant nul, sans écrire en base.

## 5. Garde-fous

- Aucune modification de `exercises`, `exercise_versions` ou `quizzes`.
- Aucune modification des tentatives, réponses, notes ou historiques.
- Aucun statut de publication modifié.
- Aucune version créée, restaurée ou définie comme courante.
- Aucune famille, aucun thème, aucune difficulté, aucun niveau CECRL ou objectif créé.
- Aucun lien du registre pédagogique écrit.

## 6. Décision attendue avant toute action de données

Avant de corriger l'exercice 02, confirmer que la version v1 doit devenir sa version courante.  
Avant de rattacher les ressources 03 et 04, confirmer que les variantes de quiz et d'exercices peuvent appartenir à la même famille pédagogique tout en restant des ressources distinctes.

La prochaine étape technique recommandée est un audit du code de résolution de la version courante et un inventaire global des exercices publiés dont `current_version_id` est NULL.
