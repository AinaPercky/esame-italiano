# P0-06.9 — Revue des exercices publiés sans niveau CECRL

Date de l'audit : 4 décembre 2026. Analyse en lecture seule des quatre exercices publiés dont le champ `level` est vide.

## 1. Périmètre et sécurité

L'analyse s'appuie sur le contenu de la version courante de chaque exercice (`exercise_versions`), et non sur le titre seul.

**Aucune donnée Supabase n'a été modifiée.** Les propositions sont documentaires et doivent être confirmées par un enseignant. Aucun contenu, réponse, point, statut, version, tentative, score ou affectation n'a été modifié.

## 2. Synthèse

| Exercice | ID | Version | Questions | Niveau proposé | Confiance |
|---|---|---:|---:|---|---|
| Passato prossimo Esercizio 2 — Exercice | `b75f0609-666d-4b3f-afd8-fe7d77766206` | 7 | 20 | A2 | Moyenne à élevée |
| Passato prossimo Esercizio 4 — Exercice | `cf6767f8-ce71-42d9-8105-82c991139bbe` | 2 | 9 | A2 | Élevée |
| Passato prossimo Esercizio 5 — Exercice | `a5540f36-75cc-49ca-9db9-653253d2cbef` | 3 | 9 | A2 | Élevée |
| Vocabolario: L'economia italiana — Exercice | `fbb2b48e-18ee-4189-bac5-33de2d8fe625` | 4 | B1 | Moyenne |

## 3. Analyse par exercice

### 3.1 Passato prossimo Esercizio 2 — proposition A2

**Éléments observés :**
- 20 questions centrées sur le passato prossimo.
- Participes réguliers et irréguliers : `rimasto`, `risposto`, `deciso`, `proposto`, `letto`, `scelto`, `rotto`, `perso`.
- Choix entre `essere` et `avere`, verbes de mouvement et verbes pronominaux.
- Accord du participe avec le sujet et phrases contextualisées.

**Réserve de cohérence :** une question demande `avevamo finito` (trapassato prossimo) alors que l'item est étiqueté `[Passato prossimo]`. Cette question isolée dépasse la cible grammaticale annoncée et doit être revue par un enseignant. Ne pas modifier la question automatiquement dans le cadre de la qualification du niveau.

**Décision proposée :** A2 pour l'objectif dominant de l'exercice, avec signalement de l'item au trapassato prossimo. Si le trapassato est conservé comme objectif évalué, reconsidérer le niveau global ou séparer cet item dans une activité adaptée.

### 3.2 Passato prossimo Esercizio 4 — proposition A2

**Éléments observés :**
- 9 questions à réponses multiples ou à plusieurs blancs.
- Participes irréguliers (`detto`, `creduto`, `tradotto`, `trascritto`, `scoperto`, `sofferto`, `scelto`).
- Choix entre `essere` et `avere`, accord du participe et auxiliaires dans des phrases contextualisées.
- Phrases à plusieurs verbes demandant une coordination plus exigeante.

**Décision proposée :** A2, confiance élevée. Les tâches restent guidées par les infinitifs fournis, mais la maîtrise du passato prossimo est suffisamment étendue pour justifier A2.

### 3.3 Passato prossimo Esercizio 5 — proposition A2

**Éléments observés :**
- 9 questions sur des verbes fréquents au passato prossimo.
- Participes irréguliers (`scritto`, `fatto`, `rimasto`) et verbes de mouvement (`partire`, `salire`, `andare`, `arrivare`).
- Choix de l'auxiliaire et accord au masculin/féminin/pluriel.

**Décision proposée :** A2, confiance élevée. L'exercice est plus direct que l'exercice 4 mais cible les mêmes acquis.

### 3.4 Vocabolario: L'economia italiana — proposition B1

**Éléments observés :**
- 10 questions sur le pouvoir d'achat, l'inflation, les importations/exportations, le profit, la récession, les impôts, la demande et l'offre, le PIB et le chômage.
- Compréhension de définitions économiques et de notions abstraites.
- Une question de calcul simple et une production de deux phrases complètes sur les conséquences de la hausse du coût de la vie.

**Décision proposée :** B1, confiance moyenne. Le lexique et la production contextualisée dépassent le vocabulaire quotidien A1/A2. Dix questions restent toutefois insuffisantes pour certifier une couverture complète du niveau B1.

## 4. Points techniques

- Les quatre exercices possèdent une version courante dans `exercise_versions`.
- Les questions incluent déjà des champs `competency` et `skill_code` dans les contenus examinés.
- Les catégories sont cohérentes avec les objectifs dominants : Conjugaison pour les trois exercices de passato prossimo, Vocabulaire pour l'exercice d'économie.
- Les champs `error_categories` et `error_category_map` ne sont pas validés dans cette revue et ne doivent pas être généralisés automatiquement.

## 5. Validation et sécurité

1. Un enseignant confirme ou refuse les quatre niveaux proposés.
2. La question au trapassato prossimo de l'exercice 2 doit faire l'objet d'une décision pédagogique distincte.
3. Après validation seulement, les niveaux seront mis à jour sur les quatre IDs précis, après nouvel état des lieux et contrôle des lignes avec `RETURNING`.
4. Ne pas créer de nouvelles versions, modifier les questions ou toucher aux tentatives dans le cadre de la seule qualification CECRL.

## 6. État de l'audit des ressources

- Quiz sans niveau : 48 examinés (4 lancés, 14 brouillons, 30 fermés), documentés dans P0-06.5 à P0-06.7.
- Exercices publiés sans niveau : 4 examinés dans ce document.
- Les niveaux des exercices restent inchangés en base.
- Les leçons ont été inventoriées séparément ; aucune écriture ni normalisation de leurs champs n'a été réalisée.
