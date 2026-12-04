# P0-06.5 — Proposition de qualification CECRL des quiz lancés

## Objectif et périmètre

Cette revue porte uniquement sur les quatre quiz au statut `launched` dont le champ `level` est absent au moment de l'audit du 4 décembre 2026.

Les propositions ci-dessous reposent sur les consignes, les formes de questions et les compétences réellement évaluées. Le titre d'un quiz n'est pas considéré comme une preuve suffisante.

**Ce document ne modifie aucune donnée.** Les niveaux proposés doivent être confirmés par un enseignant avant toute mise à jour dans Supabase. Aucun changement n'est apporté aux questions, réponses, points, statuts, tentatives, scores ou affectations.

## Synthèse des propositions

| Quiz | ID | Questions | Niveau proposé | Confiance | Décision |
|---|---|---:|---|---|---|
| Passato prossimo Esercizio 1 | `0faac96c-6158-41a4-9d80-3a8270e57b06` | 20 | A2 | Élevée | Proposition à valider |
| La cucina e le ricette | `quiz_1791818650435_hz6g` | 10 | A2 | Moyenne | Proposition à valider |
| Test di livello A2 per principianti | `c3e08473-7fe2-473b-a507-6de4b14ae1f6` | 40 | A2 | Moyenne | Proposition à valider ; préciser qu'il s'agit d'un test de consolidation A1→A2 |
| Vocabolario & Descrizione: Gli Animali (Quiz Rapido) | `quiz_animaux_01` | 4 | Indéterminé (A1/A2) | Faible | Ne pas renseigner le niveau sans revue humaine |

## Analyse par ressource

### 1. Passato prossimo Esercizio 1 — proposition A2

**Éléments observés :**
- 20 questions de production guidée au passé composé italien.
- Formation du passato prossimo avec des verbes réguliers et irréguliers.
- Choix entre les auxiliaires `essere` et `avere`.
- Verbes de mouvement et verbes pronominaux (`andare`, `arrivare`, `partire`, `uscire`, `venire`, `alzarsi`).
- Repères temporels simples : `ieri`, `stamattina`, `sabato scorso`.

**Justification :** la production guidée au passato prossimo et le choix de l'auxiliaire dépassent les premiers automatismes du présent et correspondent à un objectif grammatical typique du niveau A2.

**Réserve :** les phrases sont isolées et très guidées ; elles ne démontrent pas à elles seules une capacité narrative A2 complète. La proposition concerne le niveau de l'exercice, pas une certification du niveau de l'apprenant.

### 2. La cucina e le ricette — proposition A2

**Éléments observés :**
- Lexique des ustensiles et des ingrédients, vocabulaire de recette et abréviation `q.b.`.
- Compréhension de détails d'une recette et d'un dialogue au marché.
- Compréhension et organisation de consignes.
- Formation de l'impératif à la deuxième personne du singulier (`aggiungi`, `cuoci`).
- Connecteurs d'ordre (`prima`, puis `poi`).

**Justification :** l'association du vocabulaire thématique à la compréhension de consignes et à l'impératif justifie une proposition A2.

**Réserve :** le niveau de difficulté du texte source de la recette et du dialogue doit être vérifié dans leur contexte complet. La catégorie « Vocabulaire » reste cohérente avec le contenu dominant.

### 3. Test di livello A2 per principianti — proposition A2, avec réserve de périmètre

**Éléments observés dans les 40 questions :**
- Présent de l'indicatif et verbes usuels (`essere`, `avere`, `fare`, verbes réguliers).
- Prépositions simples et articulées, ainsi que la possession.
- Pronoms COD et COI de troisième personne.
- Construction avec `piacere`.
- Adjectifs possessifs et démonstratifs.
- Articles définis/indéfinis, genre et pluriel.
- Lexique courant, jours, nombres et expression de l'heure.

**Justification :** la couverture grammaticale est plus large qu'un contrôle A1 initial et comprend des points qui peuvent être travaillés au niveau A2. Le niveau A2 est donc proposé pour l'intention du test.

**Réserve importante :** plusieurs items sont des rappels élémentaires A1. Le questionnaire ressemble davantage à un test de consolidation ou de transition A1→A2 qu'à une évaluation exhaustive du niveau A2. Le titre ne suffit pas à garantir l'alignement CECRL. Si le test doit certifier A2, il faudra compléter son contenu avec des tâches de compréhension et de production contextualisées adaptées.

### 4. Vocabolario & Descrizione: Gli Animali — niveau indéterminé (A1/A2)

**Éléments observés :**
- Quatre questions uniquement.
- Traduction de noms d'animaux courants et moins courants (`lupo`, `aquila`, `delfino`).
- Identification du terme `erbivoro`.
- Complétion d'une phrase simple sur l'habitat du dauphin.

**Justification :** les structures sont simples, mais le lexique est trop limité et hétérogène pour départager A1 et A2 de manière fiable.

**Décision :** conserver le niveau vide jusqu'à validation de l'enseignant ou ajout d'items permettant une meilleure couverture. Ne pas attribuer A1 ou A2 par simple intuition.

## Règles de validation recommandées

1. Un enseignant confirme ou refuse chaque niveau proposé.
2. Une ressource peut rester sans niveau si les éléments sont insuffisants.
3. Un niveau proposé décrit le contenu de la ressource ; il ne constitue pas une mesure automatique du niveau réel d'un étudiant.
4. Pour un test de niveau, contrôler la couverture des activités et des compétences CECRL, pas seulement les points de grammaire.
5. Appliquer ultérieurement les niveaux validés par mises à jour ciblées sur les seuls IDs confirmés, après un nouvel état des lieux et une vérification `RETURNING`.

## État restant après cette revue

- Quatre quiz lancés sans niveau ont été analysés.
- Trois propositions A2 sont documentées avec des réserves explicites.
- Un quiz reste volontairement non qualifié faute de preuves suffisantes.
- Les 14 brouillons et 30 quiz fermés sans niveau restent à examiner dans une étape distincte.
- Aucune écriture Supabase n'a été effectuée pour cette revue.
