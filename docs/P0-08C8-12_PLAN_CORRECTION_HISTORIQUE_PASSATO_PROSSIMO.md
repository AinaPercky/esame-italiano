# P0-08C.8.12 — Impact historique et plan de correction contrôlé

Date : 5 décembre 2026  
Projet Supabase : production `italian_exam`  
Périmètre : vérification en lecture seule des tentatives, soumissions, évaluations par question, snapshots et versions liées aux anomalies du passato prossimo.

## 1. Résumé exécutif

L'anomalie la plus sensible est celle de **Quiz 2, question `q_imported_1794248159530_12`** (`finire`) : le quiz stocke `abbiamo finito`, tandis que l'exercice compagnon et son explication indiquent `avevamo finito`.

Cette anomalie a un historique d'utilisation :
- Quiz 2 : 41 soumissions, dont 12 `completed`, 28 `missed`, 1 `timeout`.
- Évaluations par question : 13 enregistrements pour la question `finire`, tous avec feedback ; 12 pour la question `mettersi d'accord`, tous avec feedback.
- Les 41 soumissions ont des réponses et du feedback, mais aucune n'a de `questions_snapshot`.
- L'unique lancement recensé pour ce quiz n'a pas de `questions_snapshot` non plus.

**Conséquence :** il est impossible de garantir une reconstitution de la clé de correction historique à partir d'un snapshot immuable du lancement. Ne pas recalculer les notes passées ni réécrire les feedbacks.

## 2. Détail Quiz 2 — historique non réversible sans risque

Ressource : `946a7470-5039-468f-8c3b-2e6a46e3ffdf`.

| Indicateur | Résultat |
|---|---:|
| Tentatives dans `quiz_attempts` | 41 |
| Soumissions dans `quiz_submissions` | 41 |
| Complétées | 12 |
| Absence (`missed`) | 28 |
| Expirée (`timeout`) | 1 |
| Lancements | 1 |
| Snapshots sur les soumissions | 0 |
| Snapshot sur le lancement | 0 |
| Évaluations Q `finire` | 13 |
| Évaluations Q `mettersi d'accord` | 12 |

Les enregistrements d'évaluation possèdent un feedback. Les réponses et feedbacks historiques peuvent refléter la règle ou la clé appliquée au moment de l'évaluation ; ils ne doivent pas être remplacés par le contenu courant.

### Question `finire`

- Énoncé : `Non ______ ancora (finire, noi) il progetto quando è arrivato il professore.`
- Clé actuelle du quiz : `abbiamo finito`.
- Clé de l'exercice compagnon : `avevamo finito`.
- Explication : indique le trapassato prossimo, car l'action de finir est antérieure à l'arrivée du professeur.

La clé `avevamo finito` est cohérente avec l'explication et le contexte temporel. Une correction future doit créer une nouvelle version ou une révision contrôlée du quiz, sans réécrire les soumissions passées.

### Question `mettersi d'accord`

12 évaluations existent. La divergence concerne les variantes acceptées : la copie quiz contient aussi la forme courte `si sono messi`, contrairement à l'exercice. Il faut tester le correcteur et décider explicitement quelles variantes sont acceptées. Ne pas modifier les anciennes évaluations.

## 3. Exercice compagnon 2 — versions et tentatives

Ressource : `b75f0609-666d-4b3f-afd8-fe7d77766206`.

| Indicateur | Résultat |
|---|---:|
| Tentatives | 112 |
| Terminées | 33 |
| En cours | 79 |
| Réponses enregistrées | 893 |
| Réponses pour la question `finire` | 46 |

Sept versions historiques ont été inspectées. La question `q_imported_1794248159530_12` est présente dans les sept et la clé enregistrée est `avevamo finito` dans chacune.

Les tentatives sont réparties entre trois versions :
- version 2 : 44 tentatives (14 terminées, 30 en cours) ;
- version 4 : 18 tentatives (2 terminées, 16 en cours) ;
- version 7, version courante : 50 tentatives (17 terminées, 33 en cours).

Cela confirme que les tentatives se réfèrent à plusieurs versions. **Toute correction doit préserver les versions historiques et ne jamais modifier les réponses ou notes des tentatives existantes.** Les 79 tentatives en cours rendent particulièrement risqué tout changement en place.

## 4. Anomalies des quiz 8, 12 et 13 — absence de tentatives

Les quiz concernés ont été contrôlés :
- Quiz 8 : 0 tentative, 0 soumission, 0 évaluation.
- Quiz 12 : 0 tentative, 0 soumission, 0 évaluation.
- Quiz 13 : 0 tentative, 0 soumission, 0 évaluation.

Les anomalies déjà repérées sont donc, à ce jour, des anomalies de contenu sans impact historique constaté :
- Quiz 8, Q10 : la réponse stockée ajoute `non` et `mai`, absents de l'énoncé.
- Quiz 12, Q10 : l'explication ne correspond pas à la question `consegnare/aprire`.
- Quiz 13, Q3 : la réponse stockée ajoute `non` et `mai`, absents de l'énoncé.

Cette absence de tentatives ne vaut pas autorisation de correction. Les réponses et explications proposées doivent d'abord être validées par un enseignant.

## 5. Stratégie de correction sûre

### A. Quiz 2 — version corrective, pas de mutation historique
1. Faire valider la clé `avevamo finito` et les variantes acceptées pour `mettersi d'accord`.
2. Préparer une nouvelle version du quiz avec un identifiant de question stable ou une stratégie de versionnement compatible avec les tentatives.
3. Vérifier que le lancement d'un quiz utilise un snapshot complet et immuable de ses questions et clés de correction.
4. Conserver le quiz historique, ses 41 soumissions, les 25 évaluations par question et leurs feedbacks sans modification.
5. Ne pas recalculer les 12 notes complétées ni modifier les 28 absences et le timeout.

### B. Exercice 2 — préserver les versions et tentatives
1. Ne modifier aucune version existante (versions 1 à 7).
2. Si une correction pédagogique est décidée, créer une nouvelle version à partir de la version courante.
3. Vérifier que les 79 tentatives en cours continuent d'utiliser leur `version_id` d'origine et que les 33 terminées conservent leur historique.
4. Ne modifier aucun des 46 enregistrements de réponse associés à la question `finire`.

### C. Quiz 8, 12 et 13 — correction avant publication
1. Faire valider les trois contenus par un enseignant.
2. Corriger les drafts avant leur lancement, en conservant l'historique des modifications.
3. Tester le correcteur sur les formes attendues et les variantes acceptées.
4. Confirmer l'absence de tentative juste avant toute opération, car l'état peut évoluer.

## 6. Tests obligatoires avant publication

- Question `finire` : vérifier `avevamo finito` et le feedback expliquant l'antériorité.
- Question `mettersi d'accord` : tester chaque variante acceptée, y compris la forme courte, et vérifier qu'aucune réponse correcte n'est rejetée.
- Quiz 8 Q10 et Quiz 13 Q3 : le correcteur ne doit pas exiger `non` ou `mai` si ces mots ne figurent pas dans l'énoncé.
- Quiz 12 Q10 : l'explication doit parler de `consegnare`, `aprire` et de l'accord concerné, et non d'une autre question.
- Vérifier que les snapshots de lancement contiennent les questions, réponses attendues, explications, points et identifiants.
- Vérifier que les tentatives historiques restent rattachées à leur version et ne sont ni recalculées ni écrasées.

## 7. Décisions à obtenir avant toute écriture en production

1. Valider la correction de la réponse Quiz 2 `finire` vers `avevamo finito` pour les prochains lancements uniquement.
2. Valider la liste de variantes acceptées pour `mettersi d'accord`.
3. Valider les corrections de Quiz 8 Q10, Quiz 12 Q10 et Quiz 13 Q3.
4. Confirmer que les quiz concernés restent en draft jusqu'à validation finale.

Aucune de ces validations n'est présumée par ce rapport.

## 8. Sécurité et impact

Audit exclusivement en lecture seule. Aucune donnée n'a été insérée, mise à jour ou supprimée. Aucune note, réponse, tentative, version, snapshot, statut ou feedback n'a été modifié. Aucune migration n'a été appliquée.
