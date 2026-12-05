# P0-08C.8.8 — Audit des ressources « presente indicativo » et « passato prossimo »

Date de l'audit : 5 décembre 2026  
Périmètre : lecture seule de la base Supabase de production, complétée par une comparaison structurelle des questions entre les modules Quiz et Exercices.  
Aucune ressource, réponse, note, tentative, publication ou relation de classe n'a été modifiée pendant cet audit.

## 1. Méthode et limites

- Recherche des ressources à partir des titres, descriptions et catégories historiques contenant les termes « presente », « indicativo », « passato prossimo » et « participio passato ».
- Lecture des versions courantes des exercices et des tableaux de questions des quiz.
- Comparaison positionnelle des paires dont les titres et contenus indiquent une correspondance.
- Comparaison des énoncés, réponses attendues, explications, types, points et structures de questions.
- Les résultats signalent des candidats de regroupement et des anomalies à valider. Ils ne constituent pas une autorisation de fusion, de suppression, de reclassement ou de publication.
- Les champs historiques `competency`, `skill_code`, `error_categories`, `error_category_map` ne sont pas considérés comme validés par le seul fait qu'ils existent.

## 2. Présent de l'indicatif — inventaire

### 2.1 Série « Le tre coniugazioni » — A1

| Module | Ressource | Statut | Questions |
|---|---|---:|---:|
| Exercice 01 | `89cb786e-690a-416e-bdc7-1372e8c17efd` | publié | 3 |
| Quiz 01 | `quiz-presente-indicativo-terminazioni-a1` | brouillon | 3 |
| Exercice 02 | `12aa231e-33ba-42ed-babd-3f0bd4bcc574` | publié | 12 |
| Quiz 02 | `quiz-presente-indicativo-esercizio-02-a1` | brouillon | 12 |
| Exercice 03 | `6b154195-2690-44de-a636-05b57bce4e3f` | publié | 12 |
| Quiz 03 | `quiz-presente-indicativo-esercizio-03-a1` | brouillon | 12 |
| Quiz 04 | `quiz-presente-indicativo-esercizio-04-a1` | brouillon | 12 |
| Quiz 05 | `quiz-presente-indicativo-esercizio-05-a1` | brouillon | 18 |
| Quiz 06 | `quiz-presente-indicativo-esercizio-06-a1` | brouillon | 12 |
| Quiz 07 | `quiz-presente-indicativo-esercizio-07-a1` | brouillon | 20 |
| Quiz 08 | `quiz-presente-indicativo-esercizio-08-a1` | brouillon | 1 |
| Quiz 09 | `quiz-presente-indicativo-correggi-errori-a1` | brouillon | 20 |
| Quiz 10 | `quiz-presente-indicativo-verifica-finale-a1` | brouillon | 20 |

Les exercices 01, 02 et 03 ont des quiz correspondants. La comparaison positionnelle donne respectivement 3/3, 12/12 et 12/12 énoncés et réponses identiques. Les structures de base des questions (hors métadonnées `competency` et `skill_code`) sont identiques sur toutes les positions comparées. Les identifiants de questions sont également identiques. Il s'agit donc de copies de contenu entre deux modules, et non de variantes démontrées.

Les quiz 04 à 10 forment une progression supplémentaire candidate, avec des formats et compétences apparents différents : verbes en -ire, sons durs (-care/-gare), -isc, banque de verbes à trous, correction d'erreurs et vérification finale. Leur ordre et leur progression doivent être confirmés pédagogiquement avant tout rattachement.

### 2.2 Série historique « verbi regolari al presente »

| Ressource | Statut | Niveau stocké | Questions |
|---|---|---:|---:|
| Quiz 1 `e17c37ee-c909-4158-b60f-6dd904283dfa` | lancé | A1 | 30 |
| Quiz 2 `65754a55-8322-4b2b-9610-d715393f3f90` | brouillon | A1 | 30 |
| Quiz 3 `138255bf-e555-4510-ac8e-06870d66329a` | brouillon | A1 | 30 |
| Quiz 4 `2c28aabe-fcf4-44ef-a3f4-9ca72e7cefd2` | brouillon | A1 | 30 |
| Quiz 5 `684d613b-9124-4987-a23d-9b2a684a9ef3` | brouillon | A1 | 30 |

Les titres précisent que les verbes en -isc et les verbes à son dur sont exclus. Cette série est à garder distincte de la série « Le tre coniugazioni » tant que les recouvrements et objectifs exacts n'ont pas été comparés intégralement.

### 2.3 Autres ressources repérées

- Quiz « Completa con il presente - Esercizio 1 » : 25 questions, fermé, niveau non renseigné.
- Quiz « Completa con il presente – Esercizio 8 » : 8 questions, fermé, niveau non renseigné.
- Quiz « Il presente indicativo – verbi regolari » : 20 questions, fermé, niveau non renseigné.
- Quiz « Grammatica: I Verbi Regolari & Ausiliari al Presente » : 4 questions, brouillon, niveau non renseigné.
- Quiz « Verbi DIRE, FARE e verbi in -ISC » : 20 questions, brouillon, niveau non renseigné.
- Quiz « Presente progressivo e Imperativo » et son exercice 2 : concept distinct du présent de l'indicatif simple, à ne pas fusionner dans cette famille sans décision pédagogique.
- Leçon « Il presente indicativo: le tre coniugazioni e gli ausiliari » (`21d2a332-41d3-4873-9597-ca4d139f1e0d`) : A1, brouillon, 9 blocs. Objectif déclaré : découverte des verbes réguliers en -are/-ere/-ire et de essere/avere.

## 3. Passato prossimo — inventaire

### 3.1 Série repérée

| Ressource | Statut | Niveau stocké | Questions |
|---|---|---:|---:|
| Quiz 1 `0faac96c-6158-41a4-9d80-3a8270e57b06` | lancé | non renseigné | 20 |
| Quiz 2 `946a7470-5039-468f-8c3b-2e6a46e3ffdf` | fermé | non renseigné | 20 |
| Exercice 2 `b75f0609-666d-4b3f-afd8-fe7d77766206` | publié | non renseigné | 20 |
| Quiz 3 `8d5e3c71-2a9f-4b6d-8c10-5f7a9e2b4c61` | brouillon | A2 | 19 |
| Exercice 3 `b8e9b408-1ac7-4a37-9b7a-142972ea4541` | publié | A2 | 19 |
| Quiz 4 `dc6e1a93-2b01-4094-a018-df7f28d998c4` | brouillon | non renseigné | 9 |
| Exercice 4 `cf6767f8-ce71-42d9-8105-82c991139bbe` | publié | non renseigné | 9 |
| Quiz 5 `927ff2cc-731c-48b3-916a-ed6e4cc55a1c` | brouillon | non renseigné | 9 |
| Exercice 5 `a5540f36-75cc-49ca-9db9-653253d2cbef` | publié | non renseigné | 9 |
| Quiz 6 à 13 | brouillon | A2 | 10 chacun |

Les identifiants des quiz 6 à 13 sont :
- `a2600006-1111-4a26-8a06-000000000006`
- `a2600007-1111-4a26-8a06-000000000007`
- `a2600008-1111-4a26-8a06-000000000008`
- `a2600009-2222-4a26-8a06-000000000009`
- `a2600010-2222-4a26-8a06-000000000010`
- `a2600011-2222-4a26-8a06-000000000011`
- `a2600009-1111-4a26-8a06-000000000009`
- `a2600010-1111-4a26-8a06-000000000010`

### 3.2 Comparaisons Exercice / Quiz

| Paire | Positions comparées | Énoncés identiques | Réponses identiques | Explications identiques | Type / points identiques |
|---|---:|---:|---:|---:|---:|
| Exercice 2 / Quiz 2 | 20 | 20 | 18 | 20 | 20 / 20 |
| Exercice 3 / Quiz 3 | 19 | 19 | 19 | 19 | 19 / 19 |
| Exercice 4 / Quiz 4 | 9 | 9 | 9 | 9 | 9 / 9 |
| Exercice 5 / Quiz 5 | 9 | 9 | 9 | 9 | 9 / 9 |

Les quatre paires sont des copies de contenu très fortes entre modules. Pour les paires 3, 4 et 5, les objets de question sont identiques hors métadonnées `competency` et `skill_code`. Pour la paire 2, 18/20 objets de question sont identiques hors ces deux champs.

### 3.3 Anomalies de contenu à faire valider

Dans la paire Exercice 2 / Quiz 2, deux réponses divergent :

1. Énoncé : « Dopo una lunga discussione, i due amici ______ (mettersi) d'accordo. »
   - Exercice : `si sono messi d'accordo / i due amici si sono messi d'accordo`
   - Quiz : mêmes réponses, avec une variante supplémentaire `si sono messi`
   - Cette différence peut être une variante d'acceptation, mais doit être vérifiée par rapport au moteur de correction et à la phrase complète.

2. Énoncé : « Non ______ ancora (finire, noi) il progetto quando è arrivato il professore. »
   - Exercice : `avevamo finito`
   - Quiz : `abbiamo finito`
   - Divergence sémantique réelle : l'énoncé contient un repère de simultanéité/antériorité (« quando è arrivato ») et la réponse attendue diffère. Ne pas choisir automatiquement l'une des réponses. Faire valider le temps verbal attendu et la cohérence de l'objectif.

Les métadonnées divergent aussi entre les modules pour les questions dupliquées : les `competency` et `skill_code` des quiz ne correspondent pas systématiquement à ceux des exercices. Par exemple, le Quiz 2 classe plusieurs items sous « choix de l'auxiliaire » / `PASSATO_PROSSIMO_AUX`, alors que l'exercice correspondant les classe sous formation, usage ou verbes réfléchis. Ces valeurs historiques ne doivent pas être reprises automatiquement dans le registre pédagogique.

### 3.4 Leçons repérées

- « Il passato prossimo: raccontare il passato » (`d2f6b185-1219-47e9-acd7-81b2a6ccf326`) : A2, brouillon, 15 blocs. Objectif déclaré : auxiliaires avere/essere, participe passé et accords.
- « Il passato prossimo: casi particolari e costruzioni avanzate » (`b7a2c4d1-6f30-4c5e-9a21-7d8e4f2b6103`) : A2, brouillon, 6 blocs. Objectif déclaré : verbes réfléchis, COD antéposé, piacere, verbes modaux, adverbes et double auxiliaire.

La seconde leçon est un approfondissement distinct, pas une simple copie de la première.

## 4. État des versions d'exercices

La correction ciblée effectuée juste avant cet audit a restauré le pointeur courant de l'Exercice 2 « Passato prossimo Esercizio 2 » :
- exercice : `b75f0609-666d-4b3f-afd8-fe7d77766206`
- version : `a0cf6f2d-5f84-4831-85b3-a4a913fb81d1`
- 20 questions, version existante et rattachée à l'exercice.

Cette réparation de pointeur ne modifie pas le contenu de la version. La vérification précédente du groupe COD/COI a aussi montré qu'un pointeur courant NULL pouvait empêcher l'affichage des questions côté enseignant et le démarrage d'une tentative côté étudiant.

Aucune nouvelle correction de données n'a été effectuée dans le présent audit.

## 5. Décisions recommandées — sans exécution automatique

1. Créer deux familles candidates distinctes : « presente indicativo » (A1) et « passato prossimo » (A2).
2. Garder les ressources Quiz et Exercice séparées : elles appartiennent à des modules différents et leurs règles d'accès, tentatives et historiques doivent rester indépendants.
3. Documenter les paires de copies entre modules, sans suppression ni fusion.
4. Faire valider les deux réponses divergentes de la paire Passato 2 et vérifier le comportement du correcteur sur la réponse courte du verbe réfléchi.
5. Faire valider les niveaux absents et les compétences par un enseignant ; ne pas déduire A1/A2 du titre ou de la série.
6. Examiner les 8 quiz A2 « Passato prossimo Esercizio 6 à 13 » pour établir leur progression et leurs éventuels recouvrements avec les exercices 1 à 5.
7. Vérifier la qualité didactique et la couverture de la leçon A1 du présent et des deux leçons A2 du passato prossimo avant de créer des liens de registre.
8. Avant tout lien dans le registre pédagogique, demander la validation explicite des thèmes, domaines, objectifs, difficultés et codes de compétences. Ne pas modifier les ressources sources.

## 6. Conclusion

Les données montrent deux ensembles cohérents mais non encore validés :
- Présent A1 : une leçon brouillon, une série de 10 quiz, trois exercices publiés correspondants et une série historique supplémentaire de cinq quiz.
- Passato prossimo A2 : deux leçons brouillon, une série de quiz 1 à 13 et des exercices 2 à 5, avec quatre paires Quiz/Exercice à très fort recouvrement.

Le risque pédagogique prioritaire est la divergence de réponse dans la question 13 de la paire Passato 2. Le risque de gouvernance est la duplication des questions entre modules accompagnée de métadonnées de compétence divergentes. La suite doit être une validation humaine documentée, puis seulement la création de liens de registre.
