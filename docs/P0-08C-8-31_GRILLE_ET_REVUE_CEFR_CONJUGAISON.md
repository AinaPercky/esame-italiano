# P0-08C.8.31 — Grille CEFR et première revue du lot Conjugaison

Date : 2026-12-06  
Source : lecture de Supabase production `italian_exam`, tables `quizzes`, `exercises`, `exercise_versions`.  
Mode : SELECT uniquement ; aucun contenu ou niveau modifié.

## 1. Grille commune de décision

Chaque ressource doit être examinée sur les critères suivants :

| Critère | Questions de contrôle |
|---|---|
| Objectif communicatif | Que doit savoir faire l'apprenant avec cette structure ? |
| Prérequis | Quelles notions doivent déjà être maîtrisées ? |
| Morphosyntaxe | Régularité, irrégularité, accords, ordre des mots, pronoms |
| Lexique | Fréquence, abstraction, spécialisation |
| Charge cognitive | Nombre d'opérations et de blancs à compléter |
| Contexte | Phrase isolée, dialogue, situation authentique |
| Autonomie | Application guidée ou choix autonome en contexte |
| Progression | Introduction, consolidation, réemploi ou approfondissement |
| Preuves | Exemples réels et analyse de l'ensemble des questions |
| Décision | Niveau provisoire, confiance, validation pédagogique |

Le niveau CEFR ne doit pas être attribué par simple correspondance entre une règle grammaticale et un niveau. Il dépend de la tâche, du contexte, des prérequis et de la difficulté globale.

## 2. Lot examiné

Le lot Conjugaison contient 15 quiz et 3 exercices parmi les 57 ressources sans niveau.

### 2.1 Quiz — 15 ressources

| ID | Titre | Questions | Observation pédagogique | Hypothèse de travail |
|---|---|---:|---|---|
| `be42a96e-0e3f-4012-9c67-5e64207b7cec` | Completa con il presente - Esercizio 1 | 25 | Présent, verbes irréguliers, alternances -isc-, verbes pronominaux | A1–A2 à valider |
| `e647b1b5-f8cb-4883-94e3-6f97ef4ddf31` | Completa con il presente – Esercizio 8 | 8 | Présent, plusieurs verbes et formes dans une même phrase | A1–A2 ; revoir une réponse ambiguë |
| `eb0bee44-53fe-405c-856e-e63c53521be3` | Essere o avere ? Esercizio 1 | 30 | Choix de l'auxiliaire/copule dans des phrases très courtes | A1 probable, à valider |
| `8c88621f-6827-4005-af88-c1743d012c2d` | Essere o avere ? Esercizio 2 | 30 | Être/avoir, pluriel et identification du sujet | A1 probable, à valider |
| `8e4078e0-1e22-41f1-aaa9-0e220a9d53f8` | Essere o avere ? Esercizio 3 | 30 | Expressions avec avere : fretta, voglia, bisogno | A1–A2 à valider |
| `6c9c08af-84bf-49b7-b914-af8ab491e813` | Essere o avere ? Esercizio 4 | 30 | Présent et questions simples | A1 probable, à valider |
| `565bd585-d85d-4088-a08e-2d88a43dac13` | Essere o avere ? Esercizio 5 - Leggendario | 30 | Expressions de l'heure avec essere | A1 probable, à valider |
| `quiz_grammaire_02` | Grammatica: I Verbi Regolari & Ausiliari al Presente | 4 | Présent régulier, essere et auxiliaire de mouvement | A1–A2 à valider |
| `b8814827-7f41-4a07-b37a-e21eb4b1f7d1` | Il presente indicativo – verbi regolari | 20 | Présent, verbes en -are/-ere/-ire et -isc- | A1–A2 à valider |
| `0faac96c-6158-41a4-9d80-3a8270e57b06` | Passato prossimo Esercizio 1 | 20 | Formation et emploi du passato prossimo | A2 probable, à valider |
| `946a7470-5039-468f-8c3b-2e6a46e3ffdf` | Passato prossimo Esercizio 2 | 20 | Auxiliaires, participes et accord COD signalé | A2–B1 à valider |
| `dc6e1a93-2b01-4094-a018-df7f28d998c4` | Passato prossimo Esercizio 4 | 9 | Phrases longues, plusieurs verbes et participes | A2–B1 à valider |
| `927ff2cc-731c-48b3-916a-ed6e4cc55a1c` | Passato prossimo Esercizio 5 | 9 | Auxiliaires et accord du participe dans des phrases | A2–B1 à valider |
| `2489a38d-19ff-484d-b058-70d9fc2b30ad` | Presente progressivo e Imperativo | 32 | Deux compétences, 16 questions chacune | A2 indicatif, à valider |
| `d9799a13-8530-4736-9605-ee0668241949` | Presente progressivo e Imperativo Esercizio 2 | 32 | Gérondifs irréguliers, réfléchis, impératif et pronoms | A2–B1 à valider |

Les hypothèses sont des fourchettes de travail, pas des niveaux attribués. Elles ne doivent pas être enregistrées dans `level` sans validation.

### 2.2 Exercices publiés — 3 ressources

| ID | Titre | Version | Questions | Hypothèse de travail |
|---|---|---:|---:|---|
| `b75f0609-666d-4b3f-afd8-fe7d77766206` | Passato prossimo Esercizio 2 — Exercice | 7 | 20 | A2–B1 à valider |
| `cf6767f8-ce71-42d9-8105-82c991139bbe` | Passato prossimo Esercizio 4 — Exercice | 2 | 9 | A2–B1 à valider |
| `a5540f36-75cc-49ca-9db9-653253d2cbef` | Passato prossimo Esercizio 5 — Exercice | 3 | 9 | A2–B1 à valider |

Les versions courantes ont été examinées sur des extraits de questions. Une revue intégrale de chaque question reste nécessaire avant décision définitive.

## 3. Points à vérifier avant validation

1. `Completa con il presente – Esercizio 8` : la troisième réponse attendue est enregistrée sous la forme `sta / stai`. Revoir le découpage syntaxique de la phrase et les réponses acceptées afin d'éviter une ambiguïté de correction.
2. Les quiz `Essere o avere` ne possèdent pas de `skill_code` pour leurs questions. Il faut confirmer leurs objectifs et harmoniser les compétences pédagogiques dans une étape séparée.
3. Les contenus sur le passato prossimo comportent des niveaux de complexité différents : auxiliaires, participes, emploi et accord du COD. Ne pas attribuer le même niveau à toute la série sans examiner les items.
4. Les deux quiz « Presente progressivo e Imperativo » mélangent deux objectifs. Pour le catalogue, envisager deux compétences associées plutôt qu'un classement trop large.
5. Les exemples d'impératif contiennent des formes avec pronoms attachés ou combinés (`dimmi`, `dammelo`, `fallo`, `andiamocene`, `vattene`). Vérifier leur conformité au périmètre pédagogique souhaité avant de conserver ces items dans un parcours de niveau.
6. Le titre « verbi regolari » ne suffit pas à décrire le quiz si des formes en `-isc-` et des alternances sont aussi évaluées.

## 4. Décisions provisoires de ce lot

- Aucun niveau CEFR n'est validé définitivement.
- Les fourchettes indiquées servent uniquement à prioriser la revue humaine.
- Les ressources restent inchangées et conservent leurs identifiants.
- Les anomalies de formulation, de correction et de compétence sont à traiter dans un lot distinct, sans écraser les versions publiées.

## 5. Suite

Poursuivre avec les ressources de grammaire sans niveau, en appliquant la même grille, puis examiner le vocabulaire et les fonctions du langage. Une grille finale de validation devra contenir la décision du professeur, sa justification et la date de validation.

## 6. Sécurité

- Requêtes SELECT uniquement.
- Aucun UPDATE, INSERT, DELETE ou migration.
- Aucun changement de statut, de contenu ou de niveau.
- Les exercices publiés et leurs versions restent intacts.
