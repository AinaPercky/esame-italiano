# P0-08C.8.25 — Matrice d'affectation provisoire des ressources aux thèmes

**Statut :** matrice de travail à valider — aucune donnée de production modifiée  
**Source :** inventaire Supabase en lecture seule, réalisé le 6 décembre 2026  
**Langue :** italien (`it`)  
**Total contrôlé :** 106 ressources distinctes (7 leçons, 86 quiz, 13 exercices)

## 1. Résultat global

| Affectation provisoire | Ressources |
|---|---:|
| Rattachées à un thème candidat (21 thèmes) | 102 |
| À examiner manuellement | 1 |
| Diagnostic transversal, hors thème disciplinaire | 1 |
| Tests techniques exclus du catalogue pédagogique | 2 |
| **Total** | **106** |

Les 102 affectations sont fondées sur les titres, les catégories et les métadonnées disponibles. Elles ne constituent pas encore une validation du contenu interne des questions ou des blocs de leçon. Avant toute insertion en base, les cas à confiance moyenne doivent être relus par un professeur.

**Niveaux CECRL manquants : 57 ressources** (51 quiz et 6 exercices, selon l'inventaire vérifié). La matrice ne déduit aucun niveau manquant depuis le titre, le statut ou la difficulté.

## 2. Convention de lecture

- `LECON:<uuid>` : identifiant exact dans `lessons`.
- `EXERCICE:<uuid>` : identifiant exact dans `exercises`.
- `QUIZ:<id>` : identifiant exact dans `quizzes` ; certains IDs sont des chaînes métier et ne doivent pas être convertis en UUID.
- « Niveau manquant » signifie que le champ `level` est NULL ou vide.
- Les statuts draft, closed, launched et published sont conservés à titre informatif ; le classement thématique ne change jamais le statut d'une ressource.

## 3. Matrice par thème candidat

Les IDs ci-dessous sont les identifiants source à préserver. Le préfixe de chaque ID indique la table d'origine.

### Conjugaison — domaine candidat `CONJ`

#### `CONJ_PASSATO_PROSSIMO` — Passato prossimo
**19 ressources ; confiance élevée sur le thème, niveau à contrôler pour 7.**

- EXERCICE: a5540f36-75cc-49ca-9db9-653253d2cbef (niveau manquant)
- EXERCICE: b75f0609-666d-4b3f-afd8-fe7d77766206 (niveau manquant)
- EXERCICE: b8e9b408-1ac7-4a37-9b7a-142972ea4541 (A2)
- EXERCICE: cf6767f8-ce71-42d9-8105-82c991139bbe (niveau manquant)
- LECON: b7a2c4d1-6f30-4c5e-9a21-7d8e4f2b6103 (A2)
- LECON: d2f6b185-1219-47e9-acd7-81b2a6ccf326 (A2)
- QUIZ: 0faac96c-6158-41a4-9d80-3a8270e57b06 (niveau manquant)
- QUIZ: 8d5e3c71-2a9f-4b6d-8c10-5f7a9e2b4c61 (A2)
- QUIZ: 927ff2cc-731c-48b3-916a-ed6e4cc55a1c (niveau manquant)
- QUIZ: 946a7470-5039-468f-8c3b-2e6a46e3ffdf (niveau manquant)
- QUIZ: a2600006-1111-4a26-8a06-000000000006 (A2)
- QUIZ: a2600007-1111-4a26-8a06-000000000007 (A2)
- QUIZ: a2600008-1111-4a26-8a06-000000000008 (A2)
- QUIZ: a2600009-1111-4a26-8a06-000000000009 (A2)
- QUIZ: a2600009-2222-4a26-8a06-000000000009 (A2)
- QUIZ: a2600010-1111-4a26-8a06-000000000010 (A2)
- QUIZ: a2600010-2222-4a26-8a06-000000000010 (A2)
- QUIZ: a2600011-2222-4a26-8a06-000000000011 (A2)
- QUIZ: dc6e1a93-2b01-4094-a018-df7f28d998c4 (niveau manquant)

#### `CONJ_PRESENTE_INDICATIVO` — Présent de l’indicatif et auxiliaires
**29 ressources ; confiance élevée sur la notion générale, niveau manquant pour 10.**

- EXERCICE: 12aa231e-33ba-42ed-babd-3f0bd4bcc574 (A1)
- EXERCICE: 6b154195-2690-44de-a636-05b57bce4e3f (A1)
- EXERCICE: 89cb786e-690a-416e-bdc7-1372e8c17efd (A1)
- LECON: 21d2a332-41d3-4873-9597-ca4d139f1e0d (A1)
- QUIZ: 138255bf-e555-4510-ac8e-06870d66329a (A1)
- QUIZ: 2c28aabe-fcf4-44ef-a3f4-9ca72e7cefd2 (A1)
- QUIZ: 565bd585-d85d-4088-a08e-2d88a43dac13 (niveau manquant)
- QUIZ: 56842f43-13ae-45ef-9375-bfabbe4b231c (niveau manquant)
- QUIZ: 65754a55-8322-4b2b-9610-d715393f3f90 (A1)
- QUIZ: 684d613b-9124-4987-a23d-9b2a684a9ef3 (A1)
- QUIZ: 6c9c08af-84bf-49b7-b914-af8ab491e813 (niveau manquant)
- QUIZ: 8c88621f-6827-4005-af88-c1743d012c2d (niveau manquant)
- QUIZ: 8e4078e0-1e22-41f1-aaa9-0e220a9d53f8 (niveau manquant)
- QUIZ: b8814827-7f41-4a07-b37a-e21eb4b1f7d1 (niveau manquant)
- QUIZ: be42a96e-0e3f-4012-9c67-5e64207b7cec (niveau manquant)
- QUIZ: e17c37ee-c909-4158-b60f-6dd904283dfa (A1)
- QUIZ: e647b1b5-f8cb-4883-94e3-6f97ef4ddf31 (niveau manquant)
- QUIZ: eb0bee44-53fe-405c-856e-e63c53521be3 (niveau manquant)
- QUIZ: quiz_grammaire_02 (niveau manquant)
- QUIZ: quiz-presente-indicativo-correggi-errori-a1 (A1)
- QUIZ: quiz-presente-indicativo-esercizio-02-a1 (A1)
- QUIZ: quiz-presente-indicativo-esercizio-03-a1 (A1)
- QUIZ: quiz-presente-indicativo-esercizio-04-a1 (A1)
- QUIZ: quiz-presente-indicativo-esercizio-05-a1 (A1)
- QUIZ: quiz-presente-indicativo-esercizio-06-a1 (A1)
- QUIZ: quiz-presente-indicativo-esercizio-07-a1 (A1)
- QUIZ: quiz-presente-indicativo-esercizio-08-a1 (A1)
- QUIZ: quiz-presente-indicativo-terminazioni-a1 (A1)
- QUIZ: quiz-presente-indicativo-verifica-finale-a1 (A1)

#### `CONJ_PROGRESSIVO_IMPERATIVO` — Présent progressif et impératif
**3 ressources ; confiance élevée, niveau manquant pour 2.**

- LECON: 4c89b962-b631-4d83-9686-7ac0fd913a04 (A2)
- QUIZ: 2489a38d-19ff-484d-b058-70d9fc2b30ad (niveau manquant)
- QUIZ: d9799a13-8530-4736-9605-ee0668241949 (niveau manquant)

#### `CONJ_TEMPI_MISTI` — Combinaison de temps verbaux
**2 ressources ; confiance élevée, niveaux A2.**

- QUIZ: 23eed9b9-e041-4e1d-94d2-0a798837a1ad (A2)
- QUIZ: c3d38b3f-ae28-4951-9638-de2838f60cf7 (A2)

### Grammaire — domaine candidat `GRAM`

#### `GRAM_PRONOMI_COD_COI` — Pronoms directs et indirects (COD/COI)
**11 ressources ; confiance élevée sur le thème, niveau manquant pour 8.**

- EXERCICE: 264afb17-6bc0-4edd-bd4a-ec70ea0e028a (niveau manquant)
- EXERCICE: 2ba04396-9cb7-4349-b8a8-943c44c43282 (A1)
- EXERCICE: 8991850a-33f4-44f3-9e96-b612f30cc4bf (niveau manquant)
- EXERCICE: a7a7628a-cc61-48c6-960f-ae9ed1eb68a0 (A1)
- LECON: d39cccd4-e3e6-45a1-bd00-ce49ef899f40 (A2)
- QUIZ: 0f5a8c44-87dd-4173-aa64-30f5fc68e5eb (niveau manquant)
- QUIZ: 5151e85b-7b88-4076-a6e1-a4183b105694 (niveau manquant)
- QUIZ: 526cc79c-8214-486c-a798-3e964afa8549 (niveau manquant)
- QUIZ: a877b31f-a386-4a84-a135-118a904773fd (niveau manquant)
- QUIZ: ebae7928-6fad-459d-bd66-be163e113c9a (niveau manquant)
- QUIZ: f27c0cb7-f0a5-4672-835d-08aaf93fbf7a (niveau manquant)

#### `GRAM_ARTICOLI` — Articles italiens
**2 ressources ; confiance élevée, niveaux manquants.**

- QUIZ: 48706635-c683-4f52-ad76-b0dd05a1807c (niveau manquant)
- QUIZ: a1bbc3a4-b90f-4366-9ec4-303baa2c32c4 (niveau manquant)

#### `GRAM_INTERROGATIVI` — Mots interrogatifs
**1 ressource ; confiance élevée, niveau manquant.**

- QUIZ: 77fb87b8-7fab-48c3-a360-7ea42625061c (niveau manquant)

#### `GRAM_PIACERE` — Construction grammaticale de « piacere »
**3 ressources ; rattachement à GRAM à confirmer par lecture du contenu, niveaux manquants.**

- QUIZ: 7bd48db0-229c-4309-9657-8c42fee2b481 (niveau manquant)
- QUIZ: 818534fa-3777-4520-9410-a770c068a8e1 (niveau manquant)
- QUIZ: a88d8ba4-fc57-44b5-af42-e655ca02ed14 (niveau manquant)

#### `GRAM_POSSESSIVI_DIMOSTRATIVI` — Adjectifs possessifs et démonstratifs
**5 ressources ; confiance élevée, niveaux manquants.**

- QUIZ: 3c41b726-3d35-4691-9182-039dae063706 (niveau manquant)
- QUIZ: 6e987346-cb94-4432-b574-7500d9023511 (niveau manquant)
- QUIZ: 8eab705b-7186-490b-b7a8-916bd71f5d06 (niveau manquant)
- QUIZ: b1ab6151-be50-4579-b1a1-0208357d19c1 (niveau manquant)
- QUIZ: c0a4b4a8-843f-498c-9739-1e2525cd20ec (niveau manquant)

#### `GRAM_PREPOSIZIONI` — Prépositions italiennes
**4 ressources ; confiance élevée, niveaux manquants.**

- QUIZ: 0d72ad67-1a9b-4e5e-8945-889cc0389fa4 (niveau manquant)
- QUIZ: a39001b1-4fa3-42b4-a9c6-32a084691827 (niveau manquant)
- QUIZ: cda068c1-b434-473d-87d9-8ab9d482aabf (niveau manquant)
- QUIZ: ef1605a3-a81a-4456-9434-65bf59fd12ec (niveau manquant)

### Vocabulaire — domaine candidat `VOC`

#### `VOC_ANIMALI` — Animaux et caractéristiques
**1 ressource ; confiance élevée, niveau manquant.**

- QUIZ: quiz_animaux_01 (niveau manquant)

#### `VOC_CUCINA_ALIMENTI` — Cuisine, aliments et recettes
**4 ressources ; confiance élevée sur le thème, niveaux manquants.**

- QUIZ: 707740ef-c7cc-40a1-ae4d-66a059c94b5c (niveau manquant)
- QUIZ: 91dd6907-b64e-4208-bcc6-8c3cf2412861 (niveau manquant)
- QUIZ: ddd039a0-3000-4fac-a113-0b391dada084 (niveau manquant)
- QUIZ: quiz_1791818650435_hz6g (niveau manquant)

#### `VOC_DESCRIZIONE_PERSONA` — Description des personnes
**2 ressources ; confiance moyenne : la leçon porte une catégorie historique « fonction », à confirmer avec son contenu.**

- LECON: ca10fddd-8e69-4125-bd32-ba7b282d7fbf (A1)
- QUIZ: 7e89553d-0c46-44ac-9f4d-f39131b4d3fc (niveau manquant)

#### `VOC_ECONOMIA` — Économie
**2 ressources ; confiance élevée sur le thème, niveaux manquants.**

- EXERCICE: fbb2b48e-18ee-4189-bac5-33de2d8fe625 (niveau manquant)
- QUIZ: c4e26161-6091-43b7-8ff0-a7da36240d71 (niveau manquant)

#### `VOC_FURTO_SICUREZZA` — Vol et sécurité
**1 ressource ; confiance élevée sur le lexique, niveau manquant.**

- QUIZ: caf47199-fc0d-4f20-908d-b2539a39e018 (niveau manquant)

#### `VOC_LESSICO_COMUNE` — Vocabulaire courant
**1 ressource ; confiance moyenne, niveau manquant.**

- QUIZ: 4dc12453-616a-4742-88a9-80574e4f9cec (niveau manquant)

#### `VOC_NUMERI_OPERAZIONI` — Nombres et opérations
**8 ressources ; confiance élevée, niveaux A1 déjà renseignés.**

- EXERCICE: de443d44-4aad-426a-b767-27d172a27077 (A1)
- QUIZ: b1a7f4d2-8c63-4e91-a5d0-2f6c8b9e3107 (A1)
- QUIZ: quiz-numeri-cifre-operazioni-a1-2-20261123 (A1)
- QUIZ: quiz-numeri-cifre-operazioni-a1-20261123 (A1)
- QUIZ: quiz-numeri-cifre-operazioni-a1-3-20261123 (A1)
- QUIZ: quiz-numeri-cifre-operazioni-a1-4-20261123 (A1)
- QUIZ: quiz-numeri-cifre-operazioni-a1-4-moderato-20261123 (A1)
- QUIZ: quiz-numeri-cifre-operazioni-a1-5-20261123 (A1)

#### `VOC_POLITICA_GEOPOLITICA` — Politique et géopolitique
**1 ressource ; confiance élevée sur le lexique, niveau manquant.**

- QUIZ: f04551bb-2181-4ada-bace-a9267c9e1655 (niveau manquant)

#### `VOC_PROFESSIONI` — Métiers et professions
**1 ressource ; confiance élevée, niveau A2.**

- LECON: ad88097b-772a-47bf-a887-09a8de3d0c4f (A2)

### Culture — domaine candidat `CULT`

#### `CULT_ITALIA` — Culture et société italiennes
**1 ressource ; confiance moyenne, niveau manquant.**

- QUIZ: 72c4d42c-89f1-4aad-8e97-4e5b8681e263 (niveau manquant)

### Expression — domaine candidat `EXPR`

#### `EXPR_ORA` — Demander et donner l’heure
**1 ressource ; confiance moyenne : vérifier que les questions évaluent bien la fonction communicative et non uniquement la lecture des nombres.**

- QUIZ: c9ba77ab-2d17-43fe-bc58-0f3ec04a185a (niveau manquant)

## 4. Ressources à ne pas intégrer automatiquement

| Ressource | Identifiant | Traitement proposé |
|---|---|---|
| Una scuola per maghi | QUIZ:d56e3211-9d87-4585-a993-d7433458bf7e | Examiner les questions avant de choisir un thème ; titre insuffisant |
| Test di livello A2 per principianti | QUIZ:c3e08473-7fe2-473b-a507-6de4b14ae1f6 | Ressource de diagnostic transversal ; ne pas la ranger sous un thème de grammaire unique |
| TEST TECHNIQUE – Validation complète du moteur de notation | QUIZ:test-global-grading-20261123 | Exclure du catalogue pédagogique |
| TEST TECHNIQUE 02 – Verbes à trous, QCM et réponses textuelles | QUIZ:test-grading-focus-20261123-02 | Exclure du catalogue pédagogique |

## 5. Anomalies et précautions

1. **Niveaux CECRL :** 57 ressources n'ont pas de niveau. Leur thème peut être proposé sans inventer leur niveau.
2. **Titres identiques :** les deux quiz « La cucina e le ricette » restent deux ressources distinctes :
   - `QUIZ:707740ef-c7cc-40a1-ae4d-66a059c94b5c`
   - `QUIZ:quiz_1791818650435_hz6g`
   Les deux quiz « Pronomi COD/COI (presente) – Esercizio 3 » restent également distincts :
   - `QUIZ:a877b31f-a386-4a84-a135-118a904773fd`
   - `QUIZ:ebae7928-6fad-459d-bd66-be163e113c9a`
   Aucun doublon de contenu n'est démontré par les titres.
3. **Catégories historiques :** elles ne sont pas équivalentes aux domaines du registre. Le classement proposé utilise le contenu apparent du titre et doit être confirmé.
4. **Ressources composites :** conserver un thème principal seulement si le modèle actuel l'impose ; ne pas créer de doublons de ressources pour simuler plusieurs thèmes.
5. **Statuts :** la taxonomie n'a aucun effet sur la publication, l'accès étudiant, les classes assignées ou les résultats.

## 6. Contrôles de cohérence et résultat

- Inventaire source : 106 IDs distincts.
- Matrice : 102 ressources affectées à 21 thèmes candidats, 1 en revue manuelle, 1 diagnostic transversal et 2 tests techniques exclus.
- Identifiants d'origine conservés, y compris les identifiants de quiz non UUID.
- 57 niveaux CECRL manquants explicitement signalés.
- Aucun niveau, statut, contenu, résultat ou lien de classe modifié.

## 7. Étape suivante recommandée

Après validation professorale des thèmes et des cas à confiance moyenne, préparer un plan d'intégration sans exécution :
- vérifier les contraintes de `pedagogical_topics` et `pedagogical_resources` ;
- établir les associations langue + domaine + thème ;
- contrôler les contraintes de clés étrangères et d'unicité des tables de liaison ;
- prévoir un dry-run avec comptage avant/après ;
- rédiger une migration transactionnelle et un plan de rollback ;
- exiger une approbation explicite avant toute écriture en production.

**Sécurité :** cette étape a utilisé uniquement des requêtes de lecture. Aucun INSERT, UPDATE, DELETE, DDL ou migration n'a été exécuté sur la base de production.
