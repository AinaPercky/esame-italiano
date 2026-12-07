# P0-08C.8.40 — Revue croisée du contrat de migration des compétences

## Objet et périmètre

Cette revue confronte le contrat de compétences proposé à la structure PostgreSQL observée en lecture seule, aux migrations de référence du dépôt et aux tests automatisés déjà présents.

**Aucune migration n'est exécutée ici. Aucune donnée Supabase n'est écrite, modifiée ou supprimée.** Le présent document est une spécification de tests pour un PostgreSQL jetable, pas une autorisation de déploiement.

## 1. Faits vérifiés

### 1.1 Schéma observé sur le projet Supabase

Le schéma courant expose déjà :

- `pedagogical_resources.id` en UUID ; `topic_id` est obligatoire et rattaché au triplet thème/langue/domaine.
- `pedagogical_resources.cefr_level` est nullable et limité à A1–C2.
- `pedagogical_resource_quizzes(resource_id uuid, quiz_id text)`, clé primaire composée et unicité globale de `quiz_id`.
- `pedagogical_resource_exercises(resource_id uuid, exercise_id uuid)`, clé primaire composée et unicité globale de `exercise_id`.
- `pedagogical_resource_lessons(resource_id uuid, lesson_id uuid)`, clé primaire composée et unicité globale de `lesson_id`.
- `pedagogical_resource_tags(resource_id uuid, tag_id uuid)`, clé primaire composée.
- RLS est activée sur les tables du registre.

Les migrations enregistrées dans le projet Supabase comprennent la création du registre, les RPC de lecture/écriture et les évolutions de périmètre de classe. Les identifiants de migration présents dans le projet ne sont pas identiques aux noms de fichiers de l'historique GitHub consulté ; il faut donc se fier au schéma courant et à la table des migrations du projet, pas recopier aveuglément un nom de fichier de la branche principale.

### 1.2 Contrat actuel de sauvegarde

La signature observée est :

`save_pedagogical_resource(p_resource_id uuid, p_title text, p_language_code text, p_domain_code text, p_topic_id uuid, p_cefr_level text, p_difficulty_code text, p_objective_code text, p_status text, p_links jsonb, p_tag_slugs text[])`

Le comportement actuel confirmé dans la migration de référence :

- `p_links = NULL` conserve les liaisons actuelles en modification ;
- un objet `p_links` remplace les listes quiz/exercices/leçons ;
- `p_tag_slugs = NULL` conserve les tags ;
- un tableau de tags fourni les remplace ; `[]` les vide ;
- les droits de gestion sont contrôlés pour les ressources existantes et demandées ;
- la fonction n'édite pas les lignes sources quiz/exercices/leçons ni leurs historiques.

La future gestion des compétences doit être isolée et ne pas réutiliser le mécanisme de remplacement de `p_links` ou de `p_tag_slugs`.

### 1.3 Tests et CI déjà disponibles

Le dépôt possède déjà :
- `supabase/tests/p0_08c_registry_schema.sql` ;
- `supabase/tests/p0_08c7_3_registry_write.sql` ;
- `.github/workflows/p0-08c7-3-registry-write.yml`, qui démarre un PostgreSQL 16 jetable, prépare les fixtures, applique les migrations locales et exécute les tests SQL.

La nouvelle suite doit s'intégrer à ce modèle isolé, sans utiliser le projet Supabase de production comme cible de test.

## 2. Corrections et précisions à intégrer au contrat

1. **Types des clés** : `resource_id uuid` et `competency_id uuid` sont cohérents avec le schéma observé ; ne pas employer de texte pour les IDs de compétences.
2. **Relation dédiée** : ajouter une table N-N indépendante, sans modifier les quatre tables de liaison existantes.
3. **Suppression** : FK en `ON DELETE RESTRICT`, désactivation logique par `is_active=false`, pas de cascade.
4. **Ordre** : `position integer NOT NULL` avec contrainte `position >= 0` ou `>= 1` à fixer explicitement ; l'API doit retourner un ordre déterministe `position, competency_id`.
5. **Unicité** : PK `(resource_id, competency_id)`. Si les positions doivent être uniques par ressource, ajouter `UNIQUE(resource_id, position)` et définir comment les déplacements sont ordonnés pour éviter les collisions transactionnelles.
6. **Omission et tableau vide** : `p_competency_ids IS NULL` signifie « ne pas modifier les compétences » ; `ARRAY[]::uuid[]` signifie « supprimer toutes les associations de compétences de cette famille ». Ce comportement ne doit pas effacer les liens, tags, thème ou objectif.
7. **Ressource nouvelle** : une création avec `NULL` peut commencer sans compétences ; une liste fournie est validée et enregistrée dans la même transaction que la famille.
8. **Compatibilité** : ne pas remplacer la signature actuelle de `save_pedagogical_resource` ni casser ses consommateurs. Préférer une RPC v2 distincte jusqu'à migration contrôlée des clients.
9. **Sécurité** : la fonction doit valider `auth.uid()`, rôle admin/professeur et périmètre complet des ressources liées. Les étudiants et professeurs hors périmètre doivent être rejetés. Le recours à `SECURITY DEFINER` doit être justifié, limité, avec `SET search_path = ''`, contrôle d'identité dans le corps et privilèges EXECUTE strictement accordés. Ne pas considérer `TO authenticated` comme une autorisation métier suffisante.
10. **Accès navigateur** : pas de droits directs sur les nouvelles tables pour `anon` ou `authenticated` ; accès via RPC contrôlées, avec RLS activée en défense en profondeur.
11. **CECR** : aucune compétence ne doit provoquer d'attribution automatique de niveau CECR. Le niveau reste nullable et soumis à validation humaine.
12. **Leçons** : la visibilité d'une leçon reste déterminée par la règle dédiée d'affectation aux classes. Une famille publiée sans classe affectée ne devient jamais globalement visible du fait de ses compétences.

## 3. Plan de tests SQL sur PostgreSQL jetable

Créer un bootstrap autonome avec des fixtures explicites : un administrateur, deux professeurs affectés à des classes distinctes, un étudiant, une ressource dans le périmètre A, une ressource hors périmètre B, deux compétences actives et une compétence inactive. Les identifiants et adresses de test doivent être fictifs.

### 3.1 Schéma et intégrité

- Tables et colonnes présentes avec les types UUID attendus.
- RLS activée sur les deux nouvelles tables.
- PK composée empêchant une association répétée.
- FK vers `pedagogical_resources(id)` et le référentiel des compétences.
- FK en RESTRICT : suppression d'une compétence liée ou d'une ressource liée refusée.
- Index sur `competency_id` et `resource_id` pour les parcours inverse et catalogue.
- Aucune insertion automatique de compétences ou de liens au moment de la migration.

### 3.2 Contrat de sauvegarde et atomicité

- Mise à jour avec `p_competency_ids = NULL` : associations existantes conservées.
- Mise à jour avec `p_competency_ids = ARRAY[]::uuid[]` : seules les associations de compétences sont effacées.
- Mise à jour avec une liste valide : remplacement complet des seules compétences.
- Liste contenant deux fois le même UUID : rejet explicite.
- UUID inexistant : rejet explicite.
- Compétence inactive : rejet explicite pour une nouvelle association.
- Échec après validation mais pendant l'écriture : rollback de la famille et des associations de compétences.
- Les liens quiz/exercice/leçon et tags restent strictement identiques avant/après les scénarios de compétences.
- `topic_id`, `objective_code`, `cefr_level`, `resource_code` et `updated_at` suivent le contrat existant ; aucune mutation implicite non documentée.
- Les lignes sources quiz/exercices/leçons, tentatives, réponses, notes et historiques sont inchangées.

### 3.3 Autorisations et cloisonnement

- `anon` : aucun EXECUTE sur les RPC d'administration et aucun accès direct aux tables.
- Étudiant authentifié : RPC de modification refusée.
- Professeur : création/modification autorisée uniquement avec les ressources de ses classes.
- Professeur : mélange d'une ressource autorisée et d'une ressource hors périmètre rejeté intégralement.
- Administrateur : accès global conforme au contrat.
- Une compétence inactive reste consultable uniquement selon la règle métier décidée ; elle ne peut pas être nouvellement affectée.
- Contrôler les privilèges hérités de PUBLIC sur toute nouvelle fonction, pas seulement les ACL explicites de anon/authenticated.

### 3.4 Régression d'accès aux leçons

- Leçon publiée et affectée à une classe : accessible uniquement aux étudiants de cette classe selon la RPC/règle dédiée.
- Leçon publiée sans affectation : non accessible globalement.
- L'ajout ou le retrait d'une compétence ne change jamais ces résultats.

## 4. Plan de tests TypeScript

Ajouter des tests unitaires au service du registre et au parseur de réponses :

- anciennes réponses de RPC sans propriété `competencies` : traitées comme liste vide sans erreur ;
- nouvelles réponses : validation du type UUID et du libellé ;
- suppression des IDs dupliqués avant envoi, tout en gardant une validation serveur obligatoire ;
- ordre d'affichage stable selon `position` puis ID ;
- champ omis : propriété RPC absente ou `null` selon le contrat exact du client, jamais tableau vide par défaut ;
- champ fourni à `[]` : intention explicite de vider ;
- erreur RPC : état du formulaire conservé, message compréhensible, aucune mise à jour optimiste trompeuse ;
- filtres catalogue par compétence : pagination et total cohérents, aucune duplication de famille malgré plusieurs compétences ;
- compatibilité mobile/tablette et absence de régression sur les formulaires existants.

## 5. CI proposée

Créer un workflow dédié sur le modèle de `.github/workflows/p0-08c7-3-registry-write.yml` :

1. PostgreSQL 16 éphémère ;
2. bootstrap auth et tables sources ;
3. migrations du registre et RPC existantes ;
4. migration de compétences candidate ;
5. tests SQL de schéma, contrat, atomicité et rôles ;
6. tests TypeScript ciblés ;
7. contrôle statique que le workflow n'utilise aucun secret Supabase de production.

Les tests SQL doivent être exécutés uniquement contre le service PostgreSQL du job. Aucun `SUPABASE_DB_URL`, `service_role` ou identifiant de projet de production ne doit être nécessaire.

## 6. Points bloquants avant toute migration exécutable

- Lire et relire le fichier exact de migration candidate depuis la branche qui la porte.
- Vérifier le type réel et les ACL de chaque fonction appelée pour déterminer si une RPC `SECURITY INVOKER` suffit ; ne pas imposer `SECURITY DEFINER` par défaut.
- Fixer la sémantique de `position` (base 0 ou 1) et la stratégie de réordonnancement.
- Définir si une compétence désactivée déjà liée reste visible dans le catalogue historique.
- Valider le comportement de création d'une famille sans compétence.
- Vérifier la compatibilité des réponses RPC et du client TypeScript avant d'exposer le filtre.
- Exécuter les tests dans PostgreSQL jetable et obtenir des résultats CI réels.

## 7. État de sécurité

| Action | État |
|---|---|
| Lecture du schéma Supabase | SELECT uniquement |
| Lecture des migrations | Oui |
| Modification du schéma Supabase | Aucune |
| Écriture de données Supabase | Aucune |
| Exécution de tests sur production | Aucune |
| Migration candidate | Non appliquée |
| Fusion de PR | Non effectuée |

**Conclusion :** la direction de la PR #302 est compatible avec le schéma existant sous réserve des précisions ci-dessus. Le risque principal à éviter est qu'une nouvelle RPC de compétences remplace indirectement les associations de ressources/tags ou contourne les contrôles de périmètre. La validation doit donc se faire par tests isolés et non par essai en production.
