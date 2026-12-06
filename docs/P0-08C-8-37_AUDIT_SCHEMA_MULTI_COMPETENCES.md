# P0-08C.8.37 — Vérification du schéma et conception multi-compétences

**Date :** 2026-12-06  
**Projet Supabase :** `italian_exam`  
**Décision validée par l'utilisateur :** une ressource possède un thème principal et peut être reliée à plusieurs compétences secondaires ; une compétence est réutilisable entre plusieurs ressources.  
**Périmètre :** inspection en lecture seule et recommandation de conception. Aucune écriture ou migration.

## 1. Résultat exécutif

Le schéma actuel permet déjà d'exprimer un thème principal par ressource via `pedagogical_resources.topic_id`. Il ne possède pas de relation typée dédiée permettant d'associer plusieurs compétences à une ressource.

La table `pedagogical_resource_tags` est une relation plusieurs-à-plusieurs, mais ses étiquettes génériques ne sont pas un modèle de compétences typées. La table `pedagogical_objectives` contient actuellement des verbes d'action (Analyser, Appliquer, Évaluer, Identifier, Produire, Reconnaître, Sélectionner) et `pedagogical_resources.objective_code` ne permet qu'un seul objectif. Il ne faut donc pas détourner ces deux éléments pour représenter les compétences linguistiques.

**Conclusion :** le modèle conceptuel validé est faisable, mais nécessite une extension de schéma dédiée aux compétences et à leur relation avec les ressources. Aucun changement n'a été appliqué.

## 2. Inventaire réel du schéma

### Tables et volumes exacts

| Table | Lignes actuelles | Rôle observé |
|---|---:|---|
| pedagogical_resources | 0 | Registre central des ressources |
| pedagogical_topics | 0 | Référentiel de thèmes |
| pedagogical_resource_quizzes | 0 | Liaison ressource ↔ quiz |
| pedagogical_resource_exercises | 0 | Liaison ressource ↔ exercice |
| pedagogical_resource_lessons | 0 | Liaison ressource ↔ leçon |
| pedagogical_tags | 0 | Référentiel d'étiquettes |
| pedagogical_resource_tags | 0 | Liaison ressource ↔ étiquette |
| pedagogical_domains | 8 | Domaines pédagogiques |
| pedagogical_objectives | 7 | Objectifs génériques |
| pedagogical_languages | 1 | Langues |
| pedagogical_difficulties | 5 | Niveaux de difficulté D1 à D5 |
| pedagogical_resource_code_counters | 0 | Compteurs de génération de codes |

Les volumes sont des COUNT(*) exécutés en lecture seule pour les tables de registre et de liaison listées ; les tables de référentiel ont également été relues.

### Structure pertinente de `pedagogical_resources`

- `id` UUID généré, clé primaire.
- `resource_code` texte obligatoire et unique.
- `title` texte obligatoire.
- `language_code` obligatoire.
- `domain_code` obligatoire.
- `topic_id` UUID obligatoire.
- `cefr_level` nullable, avec CHECK limité à A1, A2, B1, B2, C1, C2.
- `difficulty_code` nullable.
- `objective_code` nullable et unique par ressource comme champ scalaire, pas une liste.
- `status` obligatoire : draft, active ou archived.

La contrainte de code ressource autorise un segment CECR A1–C2 ou `NC`, alors que `cefr_level` accepte NULL mais pas `NC`. Le segment `NC` du code ne doit donc pas être interprété comme une attribution CECR : c'est un identifiant de codification, pas une preuve de niveau.

### Référentiels présents

Domaines existants : COMPR, CONJ, CULT, EXPR, FONC, GRAM, ORTHO, VOC.  
Langue : it.  
Difficultés : D1 à D5.  
Objectifs : ANALYZE, APPLY, EVALUATE, IDENTIFY, PRODUCE, RECOGNIZE, SELECT.

Ces référentiels sont déjà peuplés ; leur contenu ne doit pas être remplacé ni renommé dans le cadre de la taxonomie.

## 3. Contraintes et risques identifiés

1. `topic_id` est NOT NULL : toute ressource de registre doit avoir un thème. Le modèle ne peut pas actuellement exprimer un thème inconnu sans créer une valeur de substitution, ce qui serait trompeur.
2. `cefr_level` accepte NULL : c'est compatible avec les ressources « à déterminer » et transversales, sous réserve de ne pas fabriquer de niveau.
3. `pedagogical_resource_tags` est plusieurs-à-plusieurs, mais les tags ne portent aucun type ni rôle de compétence. Réutiliser les tags comme compétences brouillerait les concepts.
4. `objective_code` est scalaire et décrit une action pédagogique générique, pas une compétence linguistique comme COD/COI ou passato prossimo.
5. Les tables de liaison de ressources imposent des clés uniques sur `quiz_id`, `exercise_id` et `lesson_id` : un objet source ne peut être rattaché qu'à une seule ressource du registre par ces contraintes. Toute évolution doit préserver les IDs source et les doublons distincts, sans réutiliser un quiz dans plusieurs entrées.
6. Plusieurs clés étrangères sont en `ON DELETE RESTRICT`, ce qui protège les références ; cette propriété doit être maintenue.
7. Les tables de registre et liaisons ont RLS activé. Les politiques SELECT observées concernent les ressources et les liaisons de quiz/exercices/leçons ; aucune politique n'a été retournée pour les tables de référentiel de thèmes, tags, domaines, objectifs et langues. L'accès effectif aux référentiels devra être vérifié avec les GRANTs, les rôles de l'application et les chemins RPC avant toute évolution. Ne pas ajouter une politique permissive par défaut.
8. RLS est activé mais non forcé sur les tables inspectées. La migration future devra être examinée en tenant compte des propriétaires, rôles privilégiés et fonctions SECURITY DEFINER.

## 4. Modèle cible recommandé

### A. Thème principal

Conserver `pedagogical_resources.topic_id` comme référence au thème principal. Ne pas remplacer cette colonne par une relation multiple dans cette phase.

Pour les ressources dont le thème n'est pas déterminé, définir avant migration un mécanisme explicite de statut de classification ou de file de revue. Ne pas créer un faux thème « divers » ou « inconnu » qui deviendrait une catégorie pédagogique réelle.

### B. Compétences multiples

Créer un référentiel typé dédié, par exemple `pedagogical_competencies`, avec au minimum :
- identifiant stable ;
- code unique ;
- libellé ;
- description et périmètre pédagogique ;
- domaine éventuel ;
- état actif/inactif.

Créer une relation `pedagogical_resource_competencies` :
- `resource_id` → `pedagogical_resources.id` ;
- `competency_id` → `pedagogical_competencies.id` ;
- `role` contrôlé, par exemple `primary` / `secondary` si le produit décide de qualifier la compétence principale ;
- ordre d'affichage ;
- provenance et validation, ou lien vers une table d'historique de revue.

La règle utilisateur est : un thème principal, plusieurs compétences secondaires. Pour éviter toute ambiguïté, le thème principal reste porté par `topic_id` ; les compétences sont une dimension distincte. La relation doit autoriser plusieurs compétences secondaires et une compétence réutilisable par plusieurs ressources. Le besoin d'une compétence principale distincte est facultatif et ne doit pas être imposé.

### C. Validation CECR

Ne pas confondre :
- `cefr_level` : niveau unique validé (A1 à C2), ou NULL ;
- hypothèse CECR : proposition issue de l'audit ;
- statut de validation : à revoir, approuvé, rejeté, à déterminer, transversal ;
- preuve : contenu observé, critères, version de ressource et reviewer.

Le statut de publication `draft/active/archived` ne doit pas servir de statut de validation CECR. Prévoir une piste d'audit ou une table de revue historisée. Les ressources transversales peuvent rester sans niveau.

### D. Tags

Conserver `pedagogical_tags` et `pedagogical_resource_tags` pour les mots-clés éditoriaux et filtres libres. Ne pas les utiliser comme substitut au référentiel de compétences.

## 5. Compatibilité et sécurité

- Conserver `topic_id`, `domain_code`, `objective_code` et les autres colonnes historiques pour compatibilité avec l'application.
- Les compétences typées s'ajoutent sans écraser les champs existants.
- Les IDs d'origine des quiz, exercices et leçons restent inchangés.
- Les deux paires de quiz identiques conservent leurs quatre IDs.
- Ne pas modifier les politiques existantes de visibilité des ressources.
- Les règles d'accès par classe aux leçons doivent rester indépendantes du thème et des compétences : une leçon publiée sans affectation ne devient jamais globalement visible.
- Les référentiels doivent être lisibles par les seuls rôles requis, avec RLS et GRANTs explicitement définis.
- Toute future fonction privilégiée doit être revue pour SECURITY DEFINER, search_path, contrôle d'identité et autorisation.
- Les suppressions de thèmes/compétences utilisés doivent être bloquées ou passer par désactivation, pas par suppression en cascade.

## 6. Séquence recommandée avant migration

1. Valider le dictionnaire des compétences et leur définition.
2. Valider les 57 hypothèses CECR du manifeste #298, ressource par ressource ; maintenir sans niveau les cas non prouvés.
3. Définir le traitement du thème manquant, sans catégorie artificielle.
4. Établir le contrat de données et les contraintes uniques de la relation multi-compétences.
5. Auditer les GRANTs, RLS, fonctions, triggers et usages frontend des tables de registre.
6. Concevoir une migration additive, sans changement destructif des tables sources.
7. Préparer un jeu de test isolé et une stratégie de rollback limitée aux nouvelles tables/lignes.
8. Tester l'éditeur professeur, les filtres de bibliothèque et la vue étudiant, y compris les permissions par classe.
9. Soumettre la migration en PR et demander une autorisation explicite avant toute application en production.

## 7. Portée réellement exécutée

Requêtes SELECT uniquement : colonnes, contraintes, tables, volumes, RLS, politiques, fonction de contrôle d'accès et valeurs des référentiels. Aucune écriture SQL, DDL, migration, modification de données, changement de politique ou déploiement n'a été effectué.

## 8. Prochaine étape

P0-08C.8.38 — Auditer les usages applicatifs et les permissions effectives du registre (frontend, RPC, GRANTs, fonctions et migrations existantes), puis produire un contrat technique précis pour la relation multi-compétences. Aucun changement de schéma avant cette revue.
