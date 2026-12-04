# P0-03 — Cartographie de migration vers la bibliothèque pédagogique

**Statut :** cartographie technique et fonctionnelle issue du schéma réel de production.  
**Base inspectée :** projet Supabase `lkgrthomtxbupquodgwc`, schéma `public`.  
**Portée :** conception uniquement, aucune écriture ni migration.  
**Dépendance documentaire :** référentiel P0-02.

## 1. Objectif et règle de migration

P0-03 décrit comment rattacher les ressources actuelles à une future identité pédagogique commune, sans remplacer les systèmes existants.

La règle d'architecture est une **migration additive avec coexistence des sources** :

- créer ultérieurement une identité pédagogique centrale ;
- rattacher chaque ressource source à cette identité par une relation explicite ;
- conserver les tables, identifiants, versions, contenus, historiques, affectations et droits actuels ;
- ne pas copier les tentatives ou résultats vers une nouvelle table « unifiée » ;
- ne pas fusionner deux ressources sur la seule base de leur titre ou de leur ressemblance ;
- ne jamais supprimer une ressource source au cours de la migration.

P0-03 n'autorise ni création de table ni changement de données. Il fournit le plan qui devra être validé avant P0-04 et avant toute implémentation.

## 2. Inventaire réel des objets et historiques

Les volumes ci-dessous ont été relus en production au cours de P0-03. Ils peuvent évoluer avec l'activité de l'application.

| Objet | Table(s) source | Volume constaté |
|---|---|---:|
| Quiz | `quizzes` | 83 |
| Questions de quiz | `quizzes.questions` (JSONB) | 1 647 |
| Soumissions de quiz | `quiz_submissions` | 1 193 |
| Tentatives de quiz | `quiz_attempts` | 440 |
| Lancements | `quiz_launches` | 24 |
| Participants | `quiz_participants` | 334 |
| Évaluations par question | `quiz_question_evaluations` | 3 961 |
| Autorisations de reprise | `quiz_retry_grants` | 169 |
| Exercices | `exercises` | 11 |
| Versions d'exercices | `exercise_versions` | 40 |
| Questions d'exercices versionnées | `exercise_versions.content.questions` (JSONB) | 664 |
| Tentatives d'exercices | `exercise_attempts` | 297 |
| Réponses d'exercices | `exercise_answers` | 2 756 |
| Affectations d'exercices | `exercise_class_assignments` | 15 |
| Leçons | `lessons` | 7 |
| Blocs de leçons | `lesson_blocks` | 82 |
| Affectations de leçons | `lesson_class_assignments` | 2 |
| Progression des leçons | `lesson_progress` | 115 |

Les soumissions et tentatives de quiz sont deux historiques distincts. Ils ne doivent pas être additionnés ou dédupliqués sans règle métier explicite.

## 3. Cartographie source → identité pédagogique

### 3.1 Quiz

**Source :** `quizzes`

Champs utiles pour le rattachement :
- `id` (TEXT, identifiant source à conserver) ;
- `title`, `description` ;
- `category`, `level` ;
- `questions` (JSONB) ;
- `status`, `class_id`, `class_ids` ;
- `created_at`, paramètres de lancement.

**Cible conceptuelle :** une identité pédagogique centrale + une ressource exploitable au format `quiz`.

La relation de rattachement doit être externe à `quizzes` dans la première phase. Aucun remplacement de `quizzes.id`, aucun déplacement du JSONB des questions, aucune modification des références des tables d'historique.

### 3.2 Exercices

**Sources :** `exercises` et `exercise_versions`.

- `exercises.id` est un UUID source à conserver.
- `exercise_versions.id` est un UUID de version à conserver.
- `exercise_versions.exercise_id` rattache une version à son exercice.
- `exercises.current_version_id` désigne la version courante.
- Les questions et leurs métadonnées sont conservées dans `exercise_versions.content`.

**Cible conceptuelle :** une identité pédagogique centrale + une ressource au format `exercise`. Les versions restent la propriété du système d'exercices ; elles ne deviennent pas des identités pédagogiques séparées.

Les tentatives sont attachées à `exercise_id` ET `version_id`. Cette double référence doit rester intacte : elle permet de savoir quel exercice et quelle version l'étudiant a réellement passés.

### 3.3 Leçons

**Sources :** `lessons` et `lesson_blocks`.

- `lessons.id` est un UUID source à conserver.
- `lessons.slug` est unique.
- `title_it`, `title_fr`, `objective`, `level`, `type`, `method`, `access`, `status` décrivent la leçon.
- `lesson_blocks.id`, `lesson_id`, `position`, `type`, `content` et `parent_block_id` structurent le contenu.

**Cible conceptuelle :** une identité pédagogique centrale + une ressource au format `lesson`. Les blocs restent dans la structure actuelle de la leçon. Les blocs ne doivent pas être transformés individuellement en ressources autonomes par défaut.

L'analyse des 82 blocs a identifié 14 types structurels. 36 contenus de blocs contiennent des champs ou chaînes pouvant évoquer des références, mais cela ne prouve pas une relation à un quiz ou à un exercice : une inspection sémantique manuelle est nécessaire avant de créer des liens.

Les 7 leçons ont actuellement `quiz_ref = NULL`. Il ne faut donc pas inventer de relation quiz-leçon à partir du titre ou du thème.

## 4. Matrice de correspondance cible

| Source actuelle | Identité centrale | Format | Données conservées dans la source |
|---|---|---|---|
| `quizzes` | Une identité par quiz, sauf preuve documentée d'une identité déjà partagée | `quiz` | Questions JSONB, statut, classes, lancement, ID |
| `exercises` | Une identité par exercice, sauf preuve documentée d'une identité déjà partagée | `exercise` | ID, métadonnées, statut, current_version_id |
| `exercise_versions` | Pas d'identité centrale indépendante | Version de `exercise` | UUID, numéro, contenu, auteur, date |
| `lessons` | Une identité par leçon | `lesson` | ID, slug, titres, objectif, niveau, statut |
| `lesson_blocks` | Pas d'identité centrale indépendante par défaut | Bloc de `lesson` | ID, parent, position, type, JSONB |
| Évaluation écrite | Ressource d'évaluation distincte, à cartographier dans son propre périmètre | `assessment` | Examens, versions, questions et tentatives |

Une même identité pourra être liée à plusieurs formats seulement après validation que les ressources représentent réellement le même objectif pédagogique et le même contenu de référence. Une conversion actuelle qui copie les questions et crée un nouvel objet ne constitue pas, à elle seule, une preuve d'identité commune.

## 5. Schéma relationnel cible recommandé (conceptuel, non exécuté)

Proposition de structure logique :

```text
pedagogical_assets
  id (nouvel UUID)
  canonical_code (optionnel, unique si attribué)
  pedagogical_title
  domain
  category
  competency_id / skill_code
  cefr_level
  difficulty
  objective
  editorial_status
  created_at / updated_at

pedagogical_asset_sources
  id
  pedagogical_asset_id -> pedagogical_assets.id
  source_type: quiz | exercise | lesson
  source_id: ID original, conservé comme texte
  linked_at
  mapping_status: proposed | validated | rejected
  mapping_note
  UNIQUE(source_type, source_id)

pedagogical_asset_relations
  source_asset_id -> pedagogical_assets.id
  target_asset_id -> pedagogical_assets.id
  relation_type: related | prerequisite | alternative | derived_from
  validation_status
```

Ce schéma est un modèle de discussion, pas une prescription DDL finale. Les noms, types, contraintes, index et politiques RLS devront être spécifiés pendant l'implémentation.

**Décision technique importante :** les références aux sources ne doivent pas entraîner de suppression en cascade. La future table de liaison doit être protégée contre la suppression accidentelle d'une identité ou d'une source ; préférer `ON DELETE RESTRICT` et une désactivation logique. Le couple `source_type + source_id` est nécessaire parce que les identifiants quiz sont TEXT tandis que les IDs exercices et leçons sont UUID.

## 6. Historique, notes et relations à préserver

### Quiz

Les tables suivantes restent rattachées au `quiz_id` d'origine :
- `quiz_submissions` (incluant `questions_snapshot`, `manual_review`, notes et réponses) ;
- `quiz_attempts` ;
- `quiz_launches` et `quiz_participants` ;
- `quiz_question_evaluations` ;
- `quiz_retry_grants`.

La migration ne doit ni réécrire les `quiz_id`, ni réattribuer une soumission à un autre quiz, ni recalculer les notes historiques.

### Exercices

Conserver :
- `exercise_attempts.exercise_id` ;
- `exercise_attempts.version_id` ;
- `exercise_answers.attempt_id` et `question_id` ;
- le snapshot de questions / ordre et les résultats associés à chaque tentative.

Les contraintes actuelles utilisent notamment `ON DELETE RESTRICT` sur les références exercice et version depuis les tentatives. La conception cible doit respecter cette protection.

### Leçons

Conserver :
- `lesson_progress.lesson_id` et `user_id` ;
- `lesson_class_assignments.lesson_id` et `class_id` ;
- `lesson_blocks.lesson_id` et les relations parent-enfant des blocs.

La bibliothèque centrale ne doit pas devenir propriétaire des progressions ou des affectations de classes. Elle référence les ressources ; les systèmes existants continuent de gérer leur exécution.

### Classes et accès

Les affectations actuelles restent attachées aux objets source. Une future bibliothèque peut proposer des vues de recherche par classe, mais elle ne doit pas déplacer les relations ni remplacer les règles d'accès. Les règles RLS doivent être auditées séparément avant toute exposition d'une nouvelle table.

## 7. Évaluations écrites : périmètre connexe, mais séparé

Les examens écrits ont leur propre cycle de versions, sections, questions, classes et tentatives. Les tables observées incluent notamment `written_exam_versions`, `written_exam_sections`, `written_exam_questions` et `written_exam_attempts`.

`written_exam_questions` possède `source_quiz_id` et `source_question_id`, mais l'audit de production a trouvé zéro question avec `source_quiz_id` non NULL. Il ne faut donc pas supposer qu'il existe déjà un lien effectif entre les examens et les quiz.

Recommandation : conserver le système d'examens écrit séparé dans cette migration initiale. Il pourra être rattaché au format `assessment` dans une phase dédiée, sans fusionner ses versions et tentatives avec celles des quiz ou exercices.

## 8. Cas particuliers et risques identifiés

### 8.1 Exercice sans version courante

Un exercice possède une version existante mais `current_version_id` NULL :
- exercice : `2ba04396-9cb7-4349-b8a8-943c44c43282` ;
- version 1 : `a0cf6f2d-5f84-4831-85b3-a4a913fb81d1`.

La cartographie doit le marquer `needs_review`. Ne pas réparer automatiquement `current_version_id` dans le cadre de P0-03.

### 8.2 Doublons de titre

Les titres dupliqués repérés dans P0-01 ne sont pas des doublons techniques démontrés : les empreintes des questions diffèrent. Ils doivent recevoir des identités distinctes tant qu'une revue humaine n'a pas établi une identité commune.

### 8.3 Conversion quiz ↔ exercice

Le convertisseur actuel crée une nouvelle ressource et un nouvel ID. La conversion est une copie, pas un changement de format de l'identité source. À terme, l'action « créer une variante dans un autre format » pourra proposer un lien entre identités, mais ne doit pas réécrire les références historiques.

### 8.4 Champs de catégories et compétences

Les écarts du référentiel P0-02 (catégorie `Grammatica`, codes proches COD/COI, libellés multiples, niveaux absents) doivent être traités dans une table d'alias et un workflow de validation. Pas de mise à jour massive des JSONB pendant le rattachement initial.

## 9. Stratégie de migration en phases

### Phase A — Préparation (sans écriture)
- Geler le présent inventaire de référence avec date et volumes.
- Valider le référentiel P0-02.
- Construire une liste source complète avec IDs, titres, format et statut.
- Ajouter un statut de décision pour chaque rattachement : proposé, validé, rejeté, à examiner.
- Vérifier les sauvegardes et la restauration du projet avant toute écriture future.

### Phase B — Structure additive sur environnement de test
- Créer les nouvelles tables uniquement sur staging.
- Ajouter les relations de source sans changer les tables historiques.
- Définir les index, contraintes uniques et RLS.
- Vérifier que les sources non liées restent consultables et que les liens ne changent pas les accès existants.

### Phase C — Backfill contrôlé
- Insérer une identité centrale par ressource source validée.
- Ajouter une ligne de liaison par ressource, sans modifier la ressource source.
- Ne pas importer les tentatives, réponses, notes, affectations ou snapshots.
- Garder les contenus ambigus dans l'état `needs_review`.

### Phase D — Vérification
- Comparer les nombres de sources avant/après.
- Vérifier l'unicité de `(source_type, source_id)`.
- Vérifier qu'aucune source n'est sans liaison sans justification.
- Vérifier l'intégrité des versions et historiques.
- Exécuter les tests de non-régression sur quiz, exercice, leçon, classe, résultats et droits.
- Faire valider les résultats sur staging avant toute production.

### Phase E — Coexistence et adoption progressive
- Faire lire la bibliothèque par l'interface d'administration.
- Laisser les flux d'exécution et de correction dans les services existants.
- Éviter toute bascule simultanée des écritures.
- Maintenir un retour arrière simple : désactiver la lecture de la bibliothèque sans toucher aux ressources sources.

## 10. Contrôles d'acceptation obligatoires

Avant toute migration réelle :

1. Nombre de quiz, exercices, versions et leçons inchangé.
2. Aucune suppression ou modification des identifiants sources.
3. Nombre et IDs de tentatives, soumissions, réponses et évaluations inchangés.
4. Notes, snapshots, ordre de questions et résultats manuels inchangés.
5. Affectations de classes et progressions inchangées.
6. Aucune relation ambiguë validée automatiquement.
7. Aucun lien source multiple pour une même ressource.
8. Aucune suppression en cascade depuis la bibliothèque vers les données historiques.
9. RLS et droits d'accès testés par rôle.
10. Procédure de restauration staging validée.

## 11. Décisions à prendre avant P0-04 / implémentation

- Valider le modèle « identité pédagogique + ressources de format + liaison source ».
- Décider si une identité peut réunir plusieurs ressources sources de formats différents, et avec quelle validation.
- Confirmer que les examens écrits restent hors du premier lot de migration.
- Définir qui peut valider les rattachements ambigus (professeur, administrateur pédagogique).
- Définir si le statut `needs_review` est un état de cartographie seulement ou un statut durable de workflow.
- Valider les règles de suppression logique et d'archivage.

## 12. Hors périmètre explicite

Aucune opération n'a été exécutée sur la base :
- aucune table ou colonne créée ;
- aucune ligne insérée ou mise à jour ;
- aucune migration Supabase appliquée ;
- aucun contenu renommé ou fusionné ;
- aucun identifiant modifié ;
- aucun historique ou résultat déplacé ;
- aucune affectation de classe changée.

P0-03 livre une architecture cible et une stratégie de migration réversible. P0-04 pourra s'appuyer dessus pour spécifier la bibliothèque Lean 5S et ses vues, filtres, recherche et actions de gestion.
