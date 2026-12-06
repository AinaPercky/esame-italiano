# P0-08C.8.35 — Manifeste global de validation humaine des niveaux CECR

## 1. Objet et règles

Ce manifeste consolide l'inventaire et les revues documentaires P0-08C.8.23 à P0-08C.8.34. Il sert à préparer une validation humaine des niveaux CECR des ressources sans niveau.

**Règles impératives**
- Les propositions de niveau ci-dessous sont des hypothèses, jamais des valeurs à appliquer automatiquement.
- Un titre, un statut, une difficulté perçue ou un `skill_code` isolé ne prouve pas un niveau CECR.
- Le niveau linguistique doit être distingué du thème, de la fonction communicative, des connaissances culturelles et des compétences secondaires.
- Les ressources diagnostiques transversales ne doivent pas recevoir un niveau unique sur la seule base de leur catégorie.
- Préserver les 106 identifiants de ressources existants. Aucun doublon présumé ne justifie une suppression ou une fusion.
- Les données Supabase de production ont été consultées uniquement en SELECT. Aucun INSERT, UPDATE, DELETE, DDL ou migration n'a été exécuté.

## 2. Contrôle d'inventaire en lecture seule

Lecture effectuée sur le projet Supabase de production le 6 décembre 2026.

| Type | Total recensé | Sans niveau | Éléments/questions dans les ressources sans niveau |
|---|---:|---:|---:|
| Quiz | 86 | 51 | 1 179 questions |
| Exercices | 13 | 6 | 108 questions dans les versions courantes |
| Leçons | 7 | 0 | hors périmètre de cette revue |
| **Total** | **106** | **57** | **1 287** |

Répartition des 51 quiz sans niveau :
| Catégorie | Quiz | Questions |
|---|---:|---:|
| Conjugaison | 15 | 329 |
| Fonctions du langage | 1 | 10 |
| Grammaire | 23 | 561 |
| Thème | 2 | 25 |
| Vocabulaire | 10 | 254 |
| **Total** | **51** | **1 179** |

Répartition des 6 exercices sans niveau : Conjugaison 3, Grammaire 2, Vocabulaire 1.

**Correction de cohérence :** la revue grammaticale P0-08C.8.32 indiquait 541 questions. Le comptage direct actuel de `jsonb_array_length(questions)` donne 561 pour les 23 quiz de grammaire, soit un écart de 20 questions. Le présent manifeste retient le résultat direct de la base comme photographie actuelle. Il faudra corriger le document précédent dans une PR séparée ou lors d'une consolidation documentaire, sans modifier les données métier.

Les 6 exercices sont publiés et leurs versions courantes sont présentes :
- `b75f0609-666d-4b3f-afd8-fe7d77766206` — Passato prossimo Esercizio 2, v7, 20 questions.
- `cf6767f8-ce71-42d9-8105-82c991139bbe` — Passato prossimo Esercizio 4, v2, 9 questions.
- `a5540f36-75cc-49ca-9db9-653253d2cbef` — Passato prossimo Esercizio 5, v3, 9 questions.
- `264afb17-6bc0-4edd-bd4a-ec70ea0e028a` — Pronomi COD/COI Esercizio 3, v2, 30 questions.
- `8991850a-33f4-44f3-9e96-b612f30cc4bf` — Pronomi COD/COI Esercizio 4, v2, 30 questions.
- `fbb2b48e-18ee-4189-bac5-33de2d8fe625` — Vocabolario: L'economia italiana, v4, 10 questions.

## 3. Manifeste des 57 ressources à valider

Les niveaux sont exprimés comme fourchettes de travail. « À déterminer » signifie qu'aucune attribution CECR fiable ne peut être tirée des preuves actuellement disponibles.

### 3.1 Conjugaison — 15 quiz + 3 exercices

| ID | Ressource | Proposition | État / réserve |
|---|---|---|---|
| `be42a96e-0e3f-4012-9c67-5e64207b7cec` | Completa con il presente - Esercizio 1 | A1–A2 | Présent, irréguliers, -isc-, réfléchi ; vérifier mélange de difficultés |
| `e647b1b5-f8cb-4883-94e3-6f97ef4ddf31` | Completa con il presente – Esercizio 8 | A1–A2 | Ambiguïté signalée sur une réponse « sta/stai » |
| `eb0bee44-53fe-405c-856e-e63c53521be3` | Essere o avere ? Esercizio 1 | A1 | Auxiliaires au présent/passé composé selon les items |
| `8c88621f-6827-4005-af88-c1743d012c2d` | Essere o avere ? Esercizio 2 | A1 | Série auxiliaires ; confirmer homogénéité |
| `8e4078e0-1e22-41f1-aaa9-0e220a9d53f8` | Essere o avere ? Esercizio 3 | A1–A2 | Expressions avere fretta/voglia/bisogno |
| `6c9c08af-84bf-49b7-b914-af8ab491e813` | Essere o avere ? Esercizio 4 | A1 | Hypothèse de travail |
| `565bd585-d85d-4088-a08e-2d88a43dac13` | Essere o avere ? Esercizio 5 - Leggendario | A1 | Étiquette « Leggendario » non probante |
| `quiz_grammaire_02` | I Verbi Regolari & Ausiliari al Presente | A1–A2 | Petit échantillon (4 questions) |
| `b8814827-7f41-4a07-b37a-e21eb4b1f7d1` | Il presente indicativo – verbi regolari | A1–A2 | Présent régulier |
| `0faac96c-6158-41a4-9d80-3a8270e57b06` | Passato prossimo Esercizio 1 | A2 | Vérifier les auxiliaires et participes demandés |
| `946a7470-5039-468f-8c3b-2e6a46e3ffdf` | Passato prossimo Esercizio 2 | A2–B1 | Mélange/complexité à confirmer |
| `dc6e1a93-2b01-4094-a018-df7f28d998c4` | Passato prossimo Esercizio 4 | A2–B1 | Échantillon de 9 questions |
| `927ff2cc-731c-48b3-916a-ed6e4cc55a1c` | Passato prossimo Esercizio 5 | A2–B1 | Échantillon de 9 questions |
| `2489a38d-19ff-484d-b058-70d9fc2b30ad` | Presente progressivo e Imperativo | A2 | Deux objectifs distincts ; scinder la compétence dans la taxonomie |
| `d9799a13-8530-4736-9605-ee0668241949` | Presente progressivo e Imperativo Esercizio 2 | A2–B1 | Deux objectifs distincts ; revoir les formes impératives avancées |
| `b75f0609-666d-4b3f-afd8-fe7d77766206` | Passato prossimo Esercizio 2 — Exercice | A2 | Exercice publié, version courante 7 |
| `cf6767f8-ce71-42d9-8105-82c991139bbe` | Passato prossimo Esercizio 4 — Exercice | A2–B1 | Exercice publié, version courante 2 |
| `a5540f36-75cc-49ca-9db9-653253d2cbef` | Passato prossimo Esercizio 5 — Exercice | A2–B1 | Exercice publié, version courante 3 |

**Réserves transversales :** les niveaux sont des propositions par contenu, pas des équivalences automatiques. Contrôler l'ensemble des formes verbales et les prérequis. Les impératifs enclitiques complexes déjà signalés dans les revues doivent faire l'objet d'une revue pédagogique distincte ; ne pas introduire de formes combinées telles que *glielo* dans les ressources de base.

### 3.2 Fonctions du langage — 1 quiz

| ID | Ressource | Proposition | État / réserve |
|---|---|---|---|
| `c9ba77ab-2d17-43fe-bc58-0f3ec04a185a` | Che ore sono? La lettura dell'ora | A1 | Fonction demander/comprendre/donner l'heure ; vérifier l'acceptation des variantes de réponse |

### 3.3 Grammaire — 23 quiz + 2 exercices

| ID | Ressource | Proposition | État / réserve |
|---|---|---|---|
| `a88d8ba4-fc57-44b5-af42-e655ca02ed14` | Il verbo piacere - Le basi | A1–A2 | Structure de piacere ; vérifier le lexique des phrases |
| `8eab705b-7186-490b-b7a8-916bd71f5d06` | Aggettivi dimostrativi | A1–A2 | Démonstratifs |
| `6e987346-cb94-4432-b574-7500d9023511` | Aggettivi possessivi Esercizio 3 | A1–A2 | Possessifs ; vérifier les cas avec articles |
| `c0a4b4a8-843f-498c-9739-1e2525cd20ec` | Aggettivi possessivi Esercizio 1 | A1 | Possessifs de base |
| `b1ab6151-be50-4579-b1a1-0208357d19c1` | Aggettivi possessivi Esercizio 2 | A1–A2 | Possessifs ; complexité à vérifier |
| `3c41b726-3d35-4691-9182-039dae063706` | Aggettivi possessivi: livello principiante | A1 | Petit ensemble de niveau débutant |
| `a1bbc3a4-b90f-4366-9ec4-303baa2c32c4` | Gli articoli esercizio 1 | A1 | Articles |
| `48706635-c683-4f52-ad76-b0dd05a1807c` | Gli articoli esercizio 2 | A1 | Articles ; vérifier progression |
| `77fb87b8-7fab-48c3-a360-7ea42625061c` | Parole interrogative italiane | A1 | Interrogatifs |
| `7bd48db0-229c-4309-9657-8c42fee2b481` | Il verbo piacere intermedio | A1–A2 | Niveau à confirmer par complexité réelle |
| `a39001b1-4fa3-42b4-a9c6-32a084691827` | Le preposizioni - Daniel e Sandra | A1–A2 | Prépositions en contexte |
| `0d72ad67-1a9b-4e5e-8945-889cc0389fa4` | Le preposizioni esercizio 1 | A1–A2 | Prépositions ; distinguer formes simples et articulées |
| `ef1605a3-a81a-4456-9434-65bf59fd12ec` | Le preposizioni italiane – A1 | A1 | Titre indicatif, à confirmer par les items |
| `cda068c1-b434-473d-87d9-8ab9d482aabf` | Le preposizioni italiane – A1 principianti | A1 | Titre indicatif, à confirmer par les items |
| `818534fa-3777-4520-9410-a770c068a8e1` | Piace o piacciono? | A1–A2 | Accord singulier/pluriel avec piacere |
| `526cc79c-8214-486c-a798-3e964afa8549` | Pronomi COD/COI Esercizio 1 | A2 | Pronoms simples ; vérifier les consignes |
| `f27c0cb7-f0a5-4672-835d-08aaf93fbf7a` | Pronomi COD/COI Esercizio 2 | A2 | Pronoms simples |
| `a877b31f-a386-4a84-a135-118a904773fd` | Pronomi COD/COI Esercizio 3 | A2 | Même contenu que l'autre Esercizio 3 ; garder les deux IDs |
| `ebae7928-6fad-459d-bd66-be163e113c9a` | Pronomi COD/COI Esercizio 3 | A2 | Même contenu que l'autre Esercizio 3 ; garder les deux IDs |
| `0f5a8c44-87dd-4173-aa64-30f5fc68e5eb` | Pronomi COD/COI Esercizio 4 | A2 | Pronoms simples |
| `5151e85b-7b88-4076-a6e1-a4183b105694` | Pronomi diretti e indiretti di terza persona | A2 | Pronoms simples ; aucune attribution au-delà sans preuve |
| `c3e08473-7fe2-473b-a507-6de4b14ae1f6` | Test di livello A2 per principianti | À déterminer | Diagnostic transversal de 40 questions, sans compétence unique |
| `56842f43-13ae-45ef-9375-bfabbe4b231c` | Verbi DIRE, FARE e verbi in -ISC | A1–A2 | Contenu de conjugaison malgré la catégorie Grammaire ; proposition de reclassification taxonomique, pas de déplacement automatique |
| `264afb17-6bc0-4edd-bd4a-ec70ea0e028a` | Pronomi COD/COI Esercizio 3 — Exercice | A2 | Exercice publié, version 2 |
| `8991850a-33f4-44f3-9e96-b612f30cc4bf` | Pronomi COD/COI Esercizio 4 — Exercice | A2 | Exercice publié, version 2 |

### 3.4 Thème — 2 quiz

| ID | Ressource | Proposition | État / réserve |
|---|---|---|---|
| `72c4d42c-89f1-4aad-8e97-4e5b8681e263` | Cultura generale: L'Italia | À déterminer | Culture/civilisation italienne ; les connaissances culturelles ne permettent pas d'établir un niveau CECR |
| `91dd6907-b64e-4208-bcc6-8c3cf2412861` | La cucina e il cibo | A2 provisoire | Thème cuisine ; objectifs secondaires multiples, vérifier le texte source de la recette |

### 3.5 Vocabulaire — 10 quiz + 1 exercice

| ID | Ressource | Proposition | État / réserve |
|---|---|---|---|
| `7e89553d-0c46-44ac-9f4d-f39131b4d3fc` | Come descrivere una persona | A1–A2 | Description physique et apparence |
| `4dc12453-616a-4742-88a9-80574e4f9cec` | I 100 nomi italiani più comuni – A1 avanzato | A1 (avec items A2 possibles) | Liste hétérogène ; titre non probant à lui seul |
| `ddd039a0-3000-4fac-a113-0b391dada084` | I vocaboli della cucina | A2 provisoire | Lexique culinaire |
| `707740ef-c7cc-40a1-ae4d-66a059c94b5c` | La cucina e le ricette | A2 provisoire | Doublon de contenu confirmé ; conserver l'ID |
| `quiz_1791818650435_hz6g` | La cucina e le ricette | A2 provisoire | Doublon de contenu confirmé ; conserver l'ID |
| `caf47199-fc0d-4f20-908d-b2539a39e018` | Il ladro / il furto | B1 provisoire | Lexique de vol/criminalité ; confirmer contextualisation |
| `d56e3211-9d87-4585-a993-d7433458bf7e` | Una scuola per maghi | A2–B1 provisoire | Univers lexical spécifique ; thème fantastique |
| `quiz_animaux_01` | Gli Animali | À déterminer (A1–A2 possible) | 4 questions seulement, preuve insuffisante |
| `c4e26161-6091-43b7-8ff0-a7da36240d71` | L'economia italiana | B1–B2 provisoire | Distinguer langue et connaissances économiques |
| `f04551bb-2181-4ada-bace-a9267c9e1655` | Politica e Geopolitica | B2 provisoire | Lexique spécialisé ; vérifier densité et complexité |
| `fbb2b48e-18ee-4189-bac5-33de2d8fe625` | Vocabolario: L'economia italiana — Exercice | B1–B2 provisoire | Exercice publié, version courante 4 |

## 4. Cas à ne pas résoudre automatiquement

1. **Test de niveau** : `c3e08473-7fe2-473b-a507-6de4b14ae1f6` reste transversal. Il ne faut pas le classer comme un quiz grammatical ordinaire.
2. **Doublons de contenu** :
   - Cuisine : `707740ef-c7cc-40a1-ae4d-66a059c94b5c` et `quiz_1791818650435_hz6g`.
   - COD/COI : `a877b31f-a386-4a84-a135-118a904773fd` et `ebae7928-6fad-459d-bd66-be163e113c9a`.
   Aucun élément de ce manifeste n'autorise une fusion ou une suppression.
3. **Ressources de conjugaison dans la catégorie Grammaire** : documenter une taxonomie secondaire ou une proposition de correction de catégorie, sans modifier automatiquement les enregistrements.
4. **Compétences multiples** : présent progressif/impératif et cuisine/recette nécessitent plusieurs compétences liées à une ressource, plutôt qu'une étiquette unique qui masquerait les objectifs.
5. **Culture générale** : ne pas assimiler connaissances culturelles et maîtrise linguistique.

## 5. Matrice de décision humaine

| Décision | Nombre / périmètre | Validation requise |
|---|---:|---|
| Hypothèse de niveau proposée | 54 ressources environ | Confirmer chaque niveau sur le contenu et les prérequis |
| Niveau non déterminable actuellement | 3 cas explicitement signalés (test de niveau, culture italienne, animaux) | Choisir « transversal / non applicable / à revoir » selon le modèle métier |
| Revue de compétences secondaires | Cuisine, progressif/impératif, DIRE/FARE/-ISC, prépositions, COD/COI | Valider la structure de taxonomie multi-compétences |
| Doublons de contenu | 2 paires | Décision éditoriale distincte ; aucune suppression autorisée par cette revue |
| Anomalie de comptage documentaire | 20 questions | Corriger le document de revue grammaticale après vérification indépendante |

Le nombre « environ 54 » ne constitue pas un décompte d'approbation : les ressources avec une fourchette CECR restent non validées tant que l'enseignant n'a pas accepté le niveau proposé.

## 6. Conditions préalables à toute écriture future

Avant de remplir un champ `level` ou d'inscrire des thèmes/compétences dans les tables de registre :
1. recueillir une validation humaine explicite par ressource ou par lot homogène ;
2. fixer les règles de traitement des ressources transversales et des ressources à plusieurs compétences ;
3. préparer une correspondance immuable entre IDs historiques et entrées du registre ;
4. vérifier les références, contraintes, RLS et chemins d'accès sans exposer les ressources non affectées ;
5. proposer un plan de migration réversible, avec sauvegarde et vérification avant/après ;
6. obtenir une autorisation distincte avant toute écriture sur Supabase de production.

## 7. Étape suivante proposée

P0-08C.8.36 — Revue finale des décisions humaines et préparation du plan d'enregistrement de la taxonomie (sans exécution en production). Inclure la correction documentaire du décompte grammatical (541 → 561 questions après vérification), les ressources transversales et les deux paires de doublons conservées.
