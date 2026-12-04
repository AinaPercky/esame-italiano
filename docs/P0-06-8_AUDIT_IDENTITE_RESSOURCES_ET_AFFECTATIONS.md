# P0-06.8 — État réel du modèle de ressources et affectations aux classes

Audit en lecture seule du schéma Supabase et des usages du front, le 4 décembre 2026.

## 1. Inventaire du modèle actuel

| Ressource | Table | Total observé | Clé technique | Affectation aux classes |
|---|---|---:|---|---|
| Quiz | `quizzes` | 83 | `id` de type text, PK | `class_id` text + `class_ids` text[] |
| Exercice | `exercises` | 11 | `id` UUID, PK | `exercise_class_assignments` |
| Leçon | `lessons` | 7 | `id` UUID, PK | `lesson_class_assignments` |

Points complémentaires :
- `quizzes.public_id` est présent dans le schéma, mais les 83 enregistrements ont actuellement cette valeur à NULL. Le front utilise ce champ pour construire des liens de quiz publics ; il ne peut donc pas servir aujourd'hui d'identifiant fiable.
- Les tentatives, soumissions, lancements et évaluations de quiz référencent `quizzes.id` en texte. Il faut absolument conserver cet ID.
- Les exercices disposent déjà de `exercise_versions` et les tentatives d'exercice conservent `version_id`. Le versionnement existe donc déjà partiellement dans le domaine.
- Les leçons utilisent `lesson_blocks` et leurs affectations sont relationnelles.
- Il n'existe pas actuellement de table commune d'affectation des quiz aux classes dans le périmètre vérifié.

## 2. État des affectations aux classes

| Indicateur | Résultat |
|---|---:|
| Quiz avec `class_id` | 83 |
| Quiz avec `class_ids` non vide | 71 |
| Quiz avec seulement l'affectation historique `class_id` | 12 |
| Quiz dont `class_id` figure aussi dans `class_ids` | 71 |
| Quiz avec plusieurs classes dans `class_ids` | 31 |
| Nombre maximal de classes dans un quiz | 5 |
| Affectations exercice-classe | 15 |
| Affectations leçon-classe | 2 |

Le front de gestion des quiz lit `class_ids` lorsqu'il est renseigné et utilise `class_id` comme repli historique. Lors de l'édition, il enregistre le premier élément dans `class_id` et la sélection complète dans `class_ids`.

### Références de classe orphelines détectées

Les références quiz ont été comparées à `classes.id` (UUID converti en texte pour comparaison). Résultat :
- `class_id` : 83 références, 79 correspondances, 4 sans classe correspondante.
- `class_ids` : 115 références, 111 correspondances, 4 sans classe correspondante.
- Les 4 identifiants orphelins sont retrouvés dans 8 occurrences, car certains sont présents à la fois dans le champ historique et le tableau.
- Les 4 classes correspondantes sont absentes de `classes`, y compris parmi les classes archivées disponibles dans cette table.

Quiz concernés :
| Quiz | ID du quiz | Référence de classe orpheline |
|---|---|---|
| Gli aggettivi possessivi: livello principiante | `3c41b726-3d35-4691-9182-039dae063706` | `92392daf-9f17-4652-a984-a264ae761e98` |
| La cucina e il cibo | `91dd6907-b64e-4208-bcc6-8c3cf2412861` | `92392daf-9f17-4652-a984-a264ae761e98` |
| Che ore sono? La lettura dell'ora | `c9ba77ab-2d17-43fe-bc58-0f3ec04a185a` | `92392daf-9f17-4652-a984-a264ae761e98` |
| Completa con il presente – Esercizio 8 | `e647b1b5-f8cb-4883-94e3-6f97ef4ddf31` | `92392daf-9f17-4652-a984-a264ae761e98` |
| La cucina e le ricette | `707740ef-c7cc-40a1-ae4d-66a059c94b5c` | `3045429f-2910-4cb0-be3b-8da27b446661` |
| La cucina e le ricette | `quiz_1791818650435_hz6g` | `da9e261a-4158-4de4-946a-1a913ae7474a` |
| Vocabolario & Descrizione: Gli Animali (Quiz Rapido) | `quiz_animaux_01` | `1e7c96f5-d3e4-4dcd-9948-dad3dc88acae` |
| Grammatica: I Verbi Regolari & Ausiliari al Presente | `quiz_grammaire_02` | `1e7c96f5-d3e4-4dcd-9948-dad3dc88acae` |

Les deux enregistrements « La cucina e le ricette » sont des quiz distincts et doivent rester distincts.

Les tables `exercise_class_assignments` et `lesson_class_assignments` ont été contrôlées : aucune référence orpheline vers une classe, un exercice ou une leçon n'a été détectée dans ces relations.

**Aucune réparation automatique n'est recommandée.** Il faut d'abord retrouver l'origine des quatre classes supprimées ou déterminer si ces associations doivent être archivées. Ne pas supprimer les références, réaffecter à une autre classe ou recréer de fausses classes sans décision explicite.

## 3. Conséquences pour la nomenclature

### 3.1 Garder les clés techniques existantes

Ne pas homogénéiser de force les PK :
- quiz : conserver l'ID texte actuel ;
- exercice et leçon : conserver les UUID ;
- tentatives, soumissions, évaluations, versions et historiques gardent leurs références actuelles.

Ajouter un champ `resource_code` lisible et immuable à chaque table est l'option additive la moins risquée :
- quiz : `QZ-000001`
- exercice : `EX-000001`
- leçon : `LE-000001`

Le préfixe indique le type ; le compteur est séquentiel par type. Le code ne contient ni titre, ni niveau, ni catégorie, ni classe, ni statut. Il est généré atomiquement côté base, avec unicité garantie et jamais réutilisé.

### 3.2 Affectations aux classes

La cible recommandée est une table relationnelle `quiz_class_assignments`, sur le modèle des affectations d'exercices et de leçons :
- clé quiz conservée dans son type actuel (text) ;
- `class_id` en UUID avec FK vers `classes.id` ;
- clé primaire composite quiz/classe ;
- métadonnées d'affectation possibles (auteur, date, ordre, visibilité) selon besoin confirmé.

Migration progressive proposée :
1. inventorier et sauvegarder les valeurs de `class_id` et `class_ids` ;
2. réconcilier les 4 références orphelines, sans les jeter ;
3. créer la table de relation et backfiller les références valides dédupliquées ;
4. comparer les affectations avant/après et contrôler le nombre de relations ;
5. adapter les services et l'interface pour lire/écrire via la relation ;
6. conserver temporairement les deux anciennes colonnes en compatibilité ;
7. supprimer/déprécier les anciens champs seulement après vérification de tous les consommateurs et période de stabilité.

Ne pas créer de table polymorphique avec un `resource_id` texte sans FK : cela affaiblirait l'intégrité référentielle. Des relations typées restent plus sûres.

### 3.3 Catalogue transversal et recherche

Un catalogue transversal peut présenter les trois types via une vue ou une couche de service qui normalise les champs communs (`resource_code`, type, titre, langue, niveau, catégorie, statut, dates). Il ne doit pas déplacer les contenus ni fusionner les tables métiers.

Pour de gros volumes :
- pagination serveur obligatoire ;
- recherche exacte par code ;
- recherche textuelle sur titres/descriptions ;
- filtres indexés et combinables (type, niveau, catégorie, compétence, statut, classe) ;
- tri déterministe et curseur pour pagination profonde ;
- index adaptés aux champs de filtre et recherche partielle ;
- ne jamais charger le catalogue entier dans le navigateur.

## 4. Plan de réalisation sans risque

| Lot | Contenu | Risque / garde-fou |
|---|---|---|
| P0-08A | Contrat `resource_code` et tests de génération concurrente | Pas de modification des IDs existants |
| P0-08B | Audit et résolution validée des 4 références de classes orphelines | Aucune suppression/réaffectation automatique |
| P0-08C | Migration additive des codes sur quiz, exercices et leçons | Backfill déterministe, unicité, contrôle avant/après |
| P0-08D | Table `quiz_class_assignments` et migration double lecture/écriture | Préserver les champs historiques pendant transition |
| P0-08E | Services, filtres, recherche et navigation directe depuis une classe | Tests des permissions et des classes multiples |
| P0-08F | Indexation, pagination et tests de charge | Tester création concurrente et gros volumes |

## 5. Sécurité et limites

- Audit exclusivement en lecture seule.
- Aucun DDL, migration, insert, update ou delete Supabase.
- Aucun code de ressource attribué.
- Aucune classe recréée ou référence orpheline corrigée.
- Aucune affectation, tentative, soumission, réponse, note ou historique modifié.

La nomenclature est une proposition technique ; les migrations ne doivent commencer qu'après revue des services consommateurs, des politiques RLS et des quatre références orphelines.
