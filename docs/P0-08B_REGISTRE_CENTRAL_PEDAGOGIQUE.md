# P0-08B — Conception du registre central pédagogique

**Statut :** conception technique fondée sur l'audit en lecture seule du schéma et des politiques RLS de production.  
**Dépendance fonctionnelle :** P0-08A (contrat de nomenclature).  
**Périmètre :** modèle cible, référentiels, relations, autorisations et stratégie de migration.  
**Aucune migration ni écriture Supabase n'est incluse dans cette étape.**

## 1. Résultat de l'audit existant

L'audit de production a été effectué en lecture seule sur le schéma `public`.

### 1.1 Ressources principales

| Module | Table | Clé primaire | Métadonnées observées | Relations existantes |
|---|---|---|---|---|
| Quiz | `quizzes` | `id TEXT` | title, description, category, level, status, questions JSONB | `class_id TEXT`, `class_ids TEXT[]`; soumissions, tentatives et lancements référencent le quiz |
| Exercice | `exercises` | `id UUID` | title, description, category, level, status, created_by, current_version_id | `exercise_class_assignments`; tentatives liées aux exercices |
| Leçon | `lessons` | `id UUID` | slug, type, level, title_it, title_fr, objective, status, method, access, quiz_ref | `lesson_class_assignments`; relation historique `quiz_ref` |

Les trois modules ne partagent ni le même type de PK, ni le même modèle d'affectation, ni les mêmes métadonnées. Les PK et les tables métier doivent donc rester intactes.

### 1.2 RLS constatée

| Table | Politique constatée | Conséquence pour le registre |
|---|---|---|
| `quizzes` | `quiz_teacher_manage` autorise la gestion via `quiz_is_teacher()` | Ne pas créer de politique générique qui contourne cette fonction |
| `exercises` | `exercises_teacher_manage` via `exercise_is_teacher()`; lecture étudiant si publié et affecté à une classe active | Réutiliser les mêmes critères d'accès |
| `lessons` | gestion par politique manager actuellement fondée sur l'email ; lecture publiée via `lesson_is_available_to_current_user(id)` | Ne pas remplacer ni élargir cette logique dans P0-08B |
| Affectations exercices/leçons | lecture étudiant limitée aux classes auxquelles il est inscrit ; gestion enseignant via helpers existants | Les liens de famille ne doivent pas exposer les affectations d'autres classes |

**Point de vigilance :** les règles d'accès sont hétérogènes, notamment la gestion des leçons. P0-08B ne les harmonise pas. Une harmonisation des rôles ou helpers d'autorisation doit faire l'objet d'un lot de sécurité séparé et explicite.

## 2. Modèle conceptuel retenu

Distinguer les trois couches suivantes :

1. **Famille pédagogique** : unité de classement et de recherche, porte le code immuable `IT-GRAM-CODCOI-A1-001`.
2. **Ressource concrète** : quiz, exercice ou leçon existant(e), conservant sa PK, son contenu, ses versions, ses tentatives et son statut opérationnel.
3. **Référentiels contrôlés** : domaines, thèmes, langues, difficultés, objectifs et tags.

Une famille peut regrouper plusieurs ressources de formats différents, y compris plusieurs quiz ou exercices. Le registre ne remplace donc pas les tables métier.

## 3. Schéma logique cible

### 3.1 Registre des familles

Table `pedagogical_resources` :

| Colonne logique | Type cible | Règle |
|---|---|---|
| `id` | UUID | PK interne générée par la base |
| `resource_code` | TEXT | NOT NULL, UNIQUE, généré côté PostgreSQL, immuable |
| `title` | TEXT | NOT NULL, titre de référence |
| `language_code` | TEXT | FK vers le référentiel de langues |
| `domain_code` | TEXT | FK vers le référentiel de domaines |
| `topic_id` | UUID | FK vers le référentiel des thèmes |
| `cefr_level` | TEXT nullable | A1 à C2 ou non renseigné |
| `difficulty_code` | TEXT nullable | FK vers D1 à D5 |
| `objective_code` | TEXT nullable | FK vers les objectifs |
| `status` | TEXT | cycle de vie de la famille : draft, active, archived |
| `created_by` | UUID nullable | auteur Auth lorsque disponible |
| `created_at`, `updated_at` | TIMESTAMPTZ | dates d'audit |

Le statut de famille ne remplace jamais le statut de publication d'un quiz, exercice ou leçon. L'interface calcule les formats réellement disponibles à partir des ressources liées et de leurs droits d'accès.

### 3.2 Référentiels contrôlés

| Table logique | Identifiant | Contenu |
|---|---|---|
| `pedagogical_languages` | `code` | ISO 639-1, libellé localisé, actif |
| `pedagogical_domains` | `code` | GRAM, CONJ, VOC, COMPR, EXPR, CULT, ORTHO, FONC |
| `pedagogical_topics` | UUID + code | thème rattaché à un domaine et à une langue, code stable |
| `pedagogical_difficulties` | `code` | D1 Découverte, D2 Facile, D3 Intermédiaire, D4 Avancé, D5 Expert et leurs descriptions officielles |
| `pedagogical_objectives` | `code` | RECOGNIZE, IDENTIFY, SELECT, APPLY, PRODUCE, ANALYZE, EVALUATE |
| `pedagogical_tags` | UUID + slug | slug unique, libellés localisés, actif |
| `pedagogical_resource_tags` | FK famille + FK tag | association sans doublon |

Le référentiel de difficultés doit reprendre exactement l'échelle validée :
- D1 — Découverte — Reconnaissance élémentaire
- D2 — Facile — Application guidée
- D3 — Intermédiaire — Distinction et application
- D4 — Avancé — Combinaison de plusieurs règles
- D5 — Expert — Mobilisation en contexte complexe

Les référentiels ne doivent pas permettre à un utilisateur de créer librement des valeurs de domaine ou de difficulté. Les enseignants peuvent suggérer un nouveau thème, objectif ou tag ; son activation suit un contrôle éditorial par un rôle habilité.

### 3.3 Liens typés vers les ressources concrètes

Créer trois tables de liaison, avec de vraies FK :

- `pedagogical_resource_quizzes(resource_id UUID, quiz_id TEXT)`
- `pedagogical_resource_exercises(resource_id UUID, exercise_id UUID)`
- `pedagogical_resource_lessons(resource_id UUID, lesson_id UUID)`

Contraintes :
- FK vers `pedagogical_resources.id` ;
- FK vers la PK réelle de chaque table métier ;
- PK composite ou UNIQUE sur la paire famille/ressource ;
- index sur les deux colonnes de chaque table de liaison ;
- suppression restrictive par défaut ; désassociation explicite et auditée ;
- aucune suppression en cascade vers les ressources, tentatives, réponses, notes ou historiques.

Une ressource concrète peut être liée à plusieurs familles uniquement si un cas pédagogique explicite le justifie. Par défaut, le rattachement est unique par ressource et format ; toute exception multi-famille doit être documentée et validée pour éviter les résultats de recherche ambigus.

La relation historique `lessons.quiz_ref` est conservée en P0-08B. Elle n'est ni remplacée ni interprétée automatiquement comme un lien de famille.

## 4. Génération atomique des codes

La génération doit être réalisée par PostgreSQL, jamais par le navigateur.

Proposition :
- table de compteurs avec clé composite `language_code + domain_code + topic_id + cefr_level` ;
- incrément atomique via `INSERT ... ON CONFLICT ... DO UPDATE ... RETURNING` ;
- formatage du numéro avec padding minimum à trois chiffres ;
- contrainte UNIQUE sur `resource_code` ;
- fonction dédiée, appelée dans la même transaction que la création de famille ;
- droits EXECUTE strictement limités aux rôles autorisés ;
- code immuable protégé par trigger ou par une fonction d'écriture unique.

Les numéros consommés ne sont pas réutilisés après archivage. La politique en cas de rollback doit être définie et testée : un trou dans la séquence est acceptable, une collision ne l'est pas. Ne jamais utiliser `MAX()+1`.

**Décision à confirmer avant P0-08C :** le segment CECRL du code est une photographie du classement à la création. Une correction ultérieure du niveau ne régénère pas le code ; la métadonnée courante est corrigée et l'événement est tracé. Cette règle respecte l'immuabilité prévue en P0-08A.

## 5. Autorisations et RLS cibles

### 5.1 Principe de moindre privilège

- Administrateur : gestion des référentiels et des familles, selon les rôles administratifs déjà présents.
- Professeur autorisé : création et modification des familles et rattachement de ressources dans le périmètre pédagogique qui lui est permis.
- Étudiant : lecture des seules familles qui possèdent au moins une ressource concrète actuellement accessible à cet étudiant.
- Anonyme : aucune lecture du registre par défaut ; les éventuelles ressources publiques restent servies par leurs règles actuelles.

### 5.2 Ne pas déduire l'accès de la famille

La lecture d'une famille par un étudiant doit être conditionnée par une ressource liée et par la politique d'accès existante de cette ressource. Le simple fait qu'une famille soit `active` ou qu'un lien existe ne suffit pas.

La politique ne doit pas exposer :
- les ressources en brouillon ou non publiées ;
- les ressources affectées à une autre classe ;
- les métadonnées privées d'une ressource non accessible ;
- les tentatives, notes, réponses ou historiques d'autres étudiants.

### 5.3 Implémentation RLS à préparer

Avant activation :
1. inventorier les helpers réels et leurs propriétaires (`quiz_is_teacher()`, `exercise_is_teacher()`, `lesson_is_available_to_current_user()`, helpers de classe et d'administration) ;
2. vérifier leur mode SECURITY DEFINER/INVOKER, leur `search_path`, les droits EXECUTE et les risques de récursion RLS ;
3. écrire des politiques séparées SELECT / INSERT / UPDATE / DELETE ;
4. ne pas accorder de droits directs aux rôles `anon` ou `authenticated` sans politique correspondante ;
5. tester les accès comme administrateur, professeur de la classe A, professeur sans affectation, étudiant de A, étudiant de B et utilisateur anonyme ;
6. vérifier qu'aucune politique permissive existante ne rend les nouvelles restrictions inopérantes.

Aucune politique RLS n'est créée ou modifiée dans P0-08B.

## 6. Recherche, filtres et index prévus

La future recherche transversale doit être exécutée côté serveur et paginée.

Filtres combinables :
- code exact ou préfixe ;
- titre et mots-clés ;
- langue, domaine, thème, niveau CECRL ;
- difficulté D1 à D5 et objectif ;
- format disponible (quiz, exercice, leçon) ;
- statut de famille et statut propre à la ressource ;
- classe, selon les autorisations de l'utilisateur ;
- tags.

Index envisagés :
- UNIQUE B-tree sur `resource_code` ;
- B-tree sur langue, domaine, thème, niveau, difficulté et statut ;
- index sur les FK et tables de liaison ;
- GIN sur tags ou index de recherche textuelle, après validation du moteur et des requêtes réelles.

Tri déterministe : code, titre, niveau, difficulté, date de création, date de mise à jour. Toute pagination doit utiliser un ordre stable avec une clé de départage, et appliquer les politiques RLS avant de retourner les résultats.

## 7. Migration additive en lots ultérieurs

Ordre recommandé :
1. créer les référentiels et le registre sans rattacher de ressource ;
2. créer les trois tables de liaison et leurs contraintes ;
3. ajouter génération atomique et tests de concurrence ;
4. installer les politiques RLS et tester les profils ;
5. rattacher progressivement les ressources après validation humaine des métadonnées ;
6. activer la recherche et les filtres dans l'interface ;
7. mesurer les performances et les usages.

La migration initiale doit être réversible autant que possible et ne doit pas supprimer de données métier. Ne pas ajouter de colonne obligatoire aux tables existantes dans cette première phase.

## 8. Contrôles et tests obligatoires avant toute mise en production

- FK correctes vers PK TEXT de quiz et UUID des exercices/leçons ;
- unicité des codes et des liens ;
- génération concurrente sur une même famille de segments ;
- test 999 vers 1000 ;
- impossibilité de modifier un code déjà attribué ;
- séquences non réutilisées après archivage ;
- absence de suppression en cascade des ressources ;
- RLS testée pour tous les profils et classes ;
- aucun accès étudiant indirect par les tables de liaison ;
- ressources non classées toujours visibles selon les règles actuelles ;
- conservation exacte des PK, tentatives, soumissions, réponses, notes, versions et affectations ;
- recherche paginée et tri stable ;
- comparaison du nombre de lignes et des empreintes des tables métier avant/après.

## 9. Décisions différées

Les éléments suivants ne doivent pas être devinés :
- autoriser ou non une ressource concrète dans plusieurs familles ;
- traitement des ressources multilingues dans une même famille ;
- politique exacte de correction du CECRL après attribution du code ;
- liste des rôles administratifs/professeurs à partir des helpers et claims réels ;
- stratégie de recherche plein texte selon les volumes et les langues.

Ces points seront résolus par audit des consommateurs, fonctions et rôles existants avant la migration.

## 10. Hors périmètre

- aucune migration Supabase ;
- aucune écriture ou correction des données de production ;
- aucune attribution automatique de code aux quiz, exercices ou leçons ;
- aucune modification de PK ou FK métier ;
- aucune modification des politiques RLS existantes ;
- aucune fusion de ressources ou de familles ;
- aucune modification de publication, d'affectation de classes, de notes ou d'historiques.

P0-08B documente une architecture cible et ses garde-fous. P0-08C devra traduire ce contrat en migration additive seulement après validation des décisions différées et tests isolés.
