# P0-08C.8.30 — Audit du quiz « Verbi A2 – Tempi misti Esercizio 1 »

Date : 2026-12-06  
Source : lecture seule de `public.quizzes` dans Supabase.  
Quiz : `23eed9b9-e041-4e1d-94d2-0a798837a1ad`.

## 1. Constat

- Niveau : A2
- Statut : `closed`
- Durée : 15 minutes
- 3 questions de type `verbes_trous`
- 5 phrases par question, 15 phrases au total
- 15 points par série, 45 points au total
- 10 verbes attendus ne figurent pas dans la banque de leur série.

Le contrôle compare le champ `verbe` de chaque phrase avec les entrées de `verbes_trous.banque` de la même série.

## 2. Détail des écarts

### Série 1 — 4 verbes manquants

Banque actuelle :
`decidere, tradurre, essere, restare, bere`

Verbes attendus par les phrases :
`essere, uscire, mettere, ridere, sapere`

Absents :
- `uscire` — phrase a2v2
- `mettere` — phrase a2v3
- `ridere` — phrase a2v4
- `sapere` — phrase a2v5

Correspondance : 1/5.

Banque candidate corrigée :
`essere, uscire, mettere, ridere, sapere`

### Série 2 — 4 verbes manquants

Banque actuelle :
`sapere, vedere, finire, uscire, ridere`

Verbes attendus :
`restare, svegliarsi, tradurre, bere, vedere`

Absents :
- `restare` — phrase a2v6
- `svegliarsi` — phrase a2v7
- `tradurre` — phrase a2v8
- `bere` — phrase a2v9

Correspondance : 1/5.

Banque candidate corrigée :
`restare, svegliarsi, tradurre, bere, vedere`

### Série 3 — 2 verbes manquants

Banque actuelle :
`mettere, capire, spiegare, svegliarsi, rimanere`

Verbes attendus :
`spiegare, finire, rimanere, capire, decidere`

Absents :
- `finire` — phrase a2v12
- `decidere` — phrase a2v15

Correspondance : 3/5.

Banque candidate corrigée :
`spiegare, finire, rimanere, capire, decidere`

## 3. Contrôle des réponses et remarques pédagogiques

Les réponses stockées correspondent globalement aux verbes déclarés dans chaque phrase :
- a2v1 : `sei`
- a2v2 : `esce`
- a2v3 : `hanno messo`
- a2v4 : `state ridendo`
- a2v5 : `sa`
- a2v6 : `restiamo`
- a2v7 : `si è svegliata`
- a2v8 : `stai traducendo`
- a2v9 : `bevono`
- a2v10 : `abbiamo visto`
- a2v11 : `sta spiegando`
- a2v12 : `finite`
- a2v13 : `sono rimasti`
- a2v14 : `capisco`
- a2v15 : `hanno deciso`

Point à revoir avant publication : la phrase a2v12, « A che ora finite le lezioni di solito? », utilise `finite` avec un sujet implicite « voi » et « le lezioni » comme complément. La formulation est possible dans ce sens, mais elle peut être ambiguë pour un apprenant. Variante plus explicite : « Voi, a che ora finite le lezioni di solito? ». Autre variante si le sujet visé est « le lezioni » : « A che ora finiscono le lezioni di solito? », avec réponse `finiscono`. Le choix doit être validé pédagogiquement.

## 4. Proposition de correction

Remplacer uniquement les trois banques par les listes candidates ci-dessus, sous réserve de validation de la phrase a2v12 et d'un test du moteur de correction.

Ne pas changer :
- les IDs des trois questions et des quinze phrases ;
- les verbes cibles et les réponses sans revue distincte ;
- les points, la durée, le niveau et le statut ;
- l'ID du quiz.

## 5. Tests à réaliser hors production

1. Vérifier que chaque phrase référence exactement un verbe présent dans sa banque.
2. Vérifier l'absence de doublons dans chaque banque.
3. Vérifier que chaque verbe de la banque est utilisé une seule fois dans sa série.
4. Tester la validation des formes conjuguées, y compris les auxiliaires et les formes pronominales.
5. Tester les 15 réponses attendues et les variantes acceptées par le moteur.
6. Vérifier le total de 45 points et les 300 secondes par série.
7. Vérifier le rendu étudiant sur mobile et desktop.
8. Conserver le quiz original en production tant que la correction n'est pas validée et publiée par une procédure contrôlée.

## 6. Décision

Anomalie confirmée : 10/15 verbes attendus absents des banques de leurs séries.

Correction candidate proposée, non appliquée. Aucune écriture Supabase, migration ou modification de quiz n'a été effectuée.
