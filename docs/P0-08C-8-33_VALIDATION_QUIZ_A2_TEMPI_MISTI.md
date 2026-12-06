# P0-08C.8.33 — Validation du quiz A2 « Verbi A2 – Tempi misti Esercizio 1 »

Date : 2026-12-06  
Source : lecture seule de la ligne Supabase `quizzes`  
Quiz ID : `23eed9b9-e041-4e1d-94d2-0a798837a1ad`  
Aucune donnée modifiée.

## 1. Synthèse de contrôle

| Contrôle | Résultat |
|---|---:|
| Statut enregistré | `closed` |
| Niveau | A2 |
| Séries | 3 |
| Phrases | 15 |
| Points par phrase | 3 |
| Points par série | 15 |
| Total calculé | 45 |
| Total enregistré | 45 |
| Verbes attendus distincts | 15 |
| Verbes attendus absents des banques | 10 |
| Réponses alternatives déclarées | aucune dans les 15 phrases |

Le total des points est cohérent : 3 séries × 5 phrases × 3 points = 45 points. Chaque série déclare 15 points.

## 2. Contrôle phrase par phrase

### Série 1

Banque actuelle : `decidere, tradurre, essere, restare, bere`

| ID | Début + fin | Verbe attendu | Réponse attendue | Dans la banque ? |
|---|---|---|---|---|
| a2v1 | Oggi … molto gentile con tutti. | essere | sei | Oui |
| a2v2 | Di solito, Carla … dall'ufficio alle cinque. | uscire | esce | Non |
| a2v3 | Ieri i bambini … i libri nello zaino. | mettere | hanno messo | Non |
| a2v4 | Perché … così tanto? Raccontatemi! | ridere | state ridendo | Non |
| a2v5 | Mio fratello non … nuotare molto bene. | sapere | sa | Non |

Bilan : 1 verbe présent, 4 absents.

Banque candidate : `essere, uscire, mettere, ridere, sapere`.

### Série 2

Banque actuelle : `sapere, vedere, finire, uscire, ridere`

| ID | Début + fin | Verbe attendu | Réponse attendue | Dans la banque ? |
|---|---|---|---|---|
| a2v6 | La domenica noi … a casa a riposare. | restare | restiamo | Non |
| a2v7 | Ieri mattina Elena … alle sette. | svegliarsi | si è svegliata | Non |
| a2v8 | In questo momento tu … il testo? | tradurre | stai traducendo | Non |
| a2v9 | I miei cugini … sempre acqua durante il pranzo. | bere | bevono | Non |
| a2v10 | Sabato scorso noi … un film italiano. | vedere | abbiamo visto | Oui |

Bilan : 1 verbe présent, 4 absents.

Banque candidate : `restare, svegliarsi, tradurre, bere, vedere`.

### Série 3

Banque actuelle : `mettere, capire, spiegare, svegliarsi, rimanere`

| ID | Début + fin | Verbe attendu | Réponse attendue | Dans la banque ? |
|---|---|---|---|---|
| a2v11 | Attenzione, il professore … la regola. | spiegare | sta spiegando | Oui |
| a2v12 | A che ora … le lezioni di solito? | finire | finite | Non |
| a2v13 | Ieri notte Marco e Luca … in stazione fino a mezzanotte. | rimanere | sono rimasti | Oui |
| a2v14 | Io non … questa frase: puoi ripeterla? | capire | capisco | Oui |
| a2v15 | Le ragazze … di partire domani. | decidere | hanno deciso | Non |

Bilan : 3 verbes présents, 2 absents.

Banque candidate : `spiegare, finire, rimanere, capire, decidere`.

## 3. Contrôle linguistique

Les 15 formes attendues sont cohérentes avec les phrases fournies :
- présent : `sei`, `esce`, `sa`, `restiamo`, `bevono`, `finite`, `capisco` ;
- passato prossimo : `hanno messo`, `si è svegliata`, `abbiamo visto`, `sono rimasti`, `hanno deciso` ;
- progressif : `state ridendo`, `stai traducendo`, `sta spiegando`.

Les formes composées et progressives doivent rester saisies comme groupes verbaux complets. Pour le verbe pronominal, la réponse attendue inclut le pronom réfléchi et l'auxiliaire : `si è svegliata`.

### Point à clarifier — a2v12

Phrase actuelle : « A che ora finite le lezioni di solito? »

La forme `finite` est correcte si le sujet implicite est `voi`. Toutefois, le sujet n'est pas explicitement exprimé et la phrase peut gêner un apprenant qui interprète `le lezioni` comme sujet.

Si l'objectif est la deuxième personne du pluriel, formulation recommandée : « Voi, a che ora finite le lezioni di solito? »

Si l'objectif est que `le lezioni` soit le sujet, il faut reformuler en « A che ora finiscono le lezioni di solito? » et changer le verbe attendu en `finiscono`. Ne pas appliquer les deux options simultanément.

## 4. Vérification du moteur et des règles de notation

La configuration indique 3 points par phrase et une consigne demandant d'utiliser chaque verbe une seule fois. La PR #290 traite la cohérence du correcteur TypeScript historique avec cette règle.

Pour ce quiz précis, les tests de conformité doivent vérifier :
1. chaque verbe attendu figure exactement une fois dans la banque de sa série ;
2. aucun verbe n'est sélectionné deux fois ;
3. le choix du verbe rapporte 1 point et la conjugaison 2 points ;
4. les formes composées, progressives et pronominales sont comparées comme réponses complètes ;
5. le total par série reste 15 et le total du quiz 45.

Aucune réponse alternative n'est enregistrée dans les données lues. Les variantes ne doivent donc pas être ajoutées sans décision pédagogique explicite.

## 5. Décision proposée

Corrections de contenu recommandées, non appliquées :
- Série 1 : remplacer la banque actuelle par `essere, uscire, mettere, ridere, sapere`.
- Série 2 : remplacer la banque actuelle par `restare, svegliarsi, tradurre, bere, vedere`.
- Série 3 : remplacer la banque actuelle par `spiegare, finire, rimanere, capire, decidere`.
- Série 3, phrase a2v12 : expliciter `voi` pour lever l'ambiguïté.

Ces changements rétabliraient une correspondance exacte entre les 5 verbes de chaque banque et les 5 verbes attendus, sans modifier les 15 réponses ni le barème.

## 6. Sécurité et limites

- Lecture de la ligne de quiz uniquement.
- Aucune requête INSERT, UPDATE ou DELETE.
- Aucune migration exécutée.
- Aucun changement du statut `closed`, des affectations de classes ou des droits d'accès.
- Les banques candidates et la reformulation de a2v12 sont des propositions ; elles ne sont pas enregistrées en production.

## 7. Étape suivante proposée

P0-08C.8.34 : ajouter un test de non-régression ciblé pour la structure de ce quiz et préparer une proposition de correction du contenu dans un environnement isolé. La mise à jour du quiz de production devra attendre une validation explicite.
