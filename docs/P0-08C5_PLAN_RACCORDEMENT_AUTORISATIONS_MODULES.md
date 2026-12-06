# P0-08C.5 — Plan de raccordement des autorisations par module

## Objectif

Brancher les politiques RLS et les RPC existantes sur les rôles serveur introduits par P0-08C.4, sans changer les droits métier des étudiants ni supprimer/modifier les contenus, tentatives, notes, réponses, soumissions, historiques, inscriptions ou versions.

Ce document est une étape d'audit et de découpage. Il n'applique aucune migration et ne change aucune donnée de production.

## Contrat d'autorisation à respecter

- Administrateur : accès de gestion global.
- Professeur : accès de gestion uniquement aux classes qui lui sont explicitement affectées dans `private.teacher_class_assignments`.
- Étudiant : accès à ses propres données et aux contenus selon ses inscriptions actives et les règles natives de chaque module.
- Un professeur ne peut ni s'affecter lui-même à une classe, ni affecter un autre professeur.
- Une ressource affectée à plusieurs classes n'est gérable par un professeur que si toutes ses classes cibles lui sont affectées.
- Une révocation d'affectation retire immédiatement l'accès. Elle ne supprime aucun historique.
- L'auteur d'une ressource ne bénéficie d'aucun contournement du périmètre classe.
- Les claims `user_metadata` ne sont jamais une source d'autorisation.

## Constat de l'audit du code existant

### Classes et inscriptions

Migration historique : `20261113130000_multi_class_enrollments.sql`.

- `public.class_enrollment_is_teacher()` retourne actuellement vrai uniquement pour l'adresse historique `ainapercky@gmail.com`.
- Les politiques de `class_enrollments` et `class_enrollment_requests` appellent ce helper sans transmettre de classe.
- `classes_teacher_manage` utilise également ce contrôle global.
- Les étudiants disposent de politiques distinctes pour lire leurs inscriptions et demander/revoir leur propre inscription. Elles doivent rester distinctes des droits du personnel.
- `public.classes.id` et les clés d'affectation sont des UUID.

### Exercices

Migration historique : `20261113000000_exercises_module.sql`.

- `public.exercise_is_teacher()` est un contrôle global fondé sur l'e-mail historique.
- `exercises_teacher_manage`, les politiques de versions et d'affectations reposent sur ce contrôle global.
- `exercise_attempts_participant_read` et `exercise_answers_participant_read` autorisent également la lecture professeur sans vérifier la classe de l'exercice.
- `get_teacher_exercise_attempts(uuid)` vérifie le rôle global puis retourne les tentatives de l'exercice.
- Les affectations sont dans `exercise_class_assignments(exercise_id uuid, class_id uuid)`.
- Les tentatives sont liées à `exercise_id`, `version_id` et `student_id`. Les réponses héritent de l'accès via la tentative.
- Le flux de création/modification utilise aussi des RPC SECURITY DEFINER : elles doivent vérifier le périmètre complet des classes reçues, pas seulement le rôle.

### Quiz

Les quiz utilisent un identifiant métier `quizzes.id TEXT`, tandis que les classes sont des UUID. Les colonnes `class_id TEXT` et `class_ids TEXT[]` doivent être validées avant conversion. Les migrations multi-classes existantes comparent déjà certains identifiants en texte.

- `quiz_is_teacher()` est encore basé sur l'e-mail historique.
- Les opérations de gestion, lancement/clôture, présence, relance et correction passent par plusieurs RPC SECURITY DEFINER.
- Les autorisations doivent vérifier toutes les classes du quiz, sans cast UUID non validé et sans se limiter à une classe lorsqu'un quiz en cible plusieurs.
- Les soumissions et tentatives doivent conserver les droits étudiants existants et limiter les résultats visibles au périmètre de classe du professeur.

### Leçons

Migrations : `20261202110000_lesson_class_assignments_multi_class.sql` et `20261202120000_lesson_class_assignments_atomic_rpc.sql`.

- `lesson_class_assignments_teacher_manage` utilise le contrôle global `class_enrollment_is_teacher()`.
- `private.lesson_is_available_to_current_user(uuid)` utilise aussi l'ancien helper pour le chemin professeur.
- `set_lesson_class_assignments(uuid, uuid[])` autorise le contrôle global et remplace atomiquement les affectations.
- La politique étudiant des leçons publiées est séparée et doit être basée sur les inscriptions actives et une affectation explicite à au moins une classe.
- Une leçon publiée sans affectation de classe n'est pas accessible aux étudiants ni aux visiteurs anonymes. La publication seule ne constitue jamais une autorisation d'accès.

### Examens oraux, examens écrits et résultats

La migration `20261121000000_secure_school_data_rls_and_public_report.sql` applique `class_enrollment_is_teacher()` à plusieurs tables de classes, d'examens oraux, de rubriques, d'évaluations et d'ordre de passage. Le remplacement doit être spécifique à chaque table, en remontant la classe par sa ressource ou son parent lorsqu'elle n'est pas stockée directement.

Les RPC de résultats publics/QR et les vues étudiants ont des contrats distincts. Il ne faut pas transformer un accès public limité à un rapport individuel en accès de gestion.

## Découpage d'implémentation

### P0-08C.5.1 — Classes, inscriptions et exercices

- Ajouter des helpers privés à portée explicite de classe/ressource.
- Remplacer les politiques globales sur classes et inscriptions par des contrôles d'administration ou de classe affectée.
- Pour les exercices, vérifier l'ensemble des `class_id` liés à l'exercice.
- Pour une opération multi-classes, refuser l'opération entière si une seule classe n'est pas autorisée.
- Pour les tentatives/réponses, autoriser l'étudiant propriétaire et le personnel autorisé pour toutes les classes de l'exercice.
- Durcir les RPC SECURITY DEFINER de création, affectation et consultation des résultats.
- Tester révocation immédiate, classes multiples, absence d'affectation, auteur non affecté et absence de fuite interclasse.

### P0-08C.5.2 — Quiz et présence

- Valider de façon sûre les identifiants texte des classes avant toute conversion UUID.
- Appliquer le contrôle « toutes les classes » aux RPC de création, modification, publication, lancement, clôture, présence, relance et correction.
- Conserver les droits étudiants sur leurs propres tentatives et résultats.
- Tester quiz mono-classe, multi-classes, identifiant malformé, élève inscrit dans une classe ciblée et professeur affecté à un sous-ensemble seulement.

### P0-08C.5.3 — Leçons et examens

- Adapter les politiques et RPC des affectations de leçons.
- Réserver l'accès étudiant aux leçons publiées explicitement affectées à une ou plusieurs classes auxquelles l'étudiant est inscrit ; refuser l'accès aux leçons sans affectation.
- Adapter les tables et RPC des examens oraux/écrits, rubriques, évaluations, copies et résultats en remontant la classe depuis les relations réelles.
- Garder les accès étudiants à leurs propres résultats et les rapports publics strictement individuels.
- Tester les révocations, examens multi-classes et fuites de résultats entre classes.

### P0-08C.5.4 — Validation transversale

- Exécuter les migrations sur PostgreSQL 16 éphémère dans GitHub Actions, sans branche Supabase payante.
- Utiliser des utilisateurs, classes, ressources et tentatives fictifs.
- Vérifier les rôles admin/professeur/étudiant, les accès positifs et négatifs, les droits SQL directs, les RPC et les politiques RLS.
- Vérifier que les migrations sont additives et ne modifient aucune ligne métier existante.
- N'appliquer aucune migration à Supabase de production dans cette phase.

## Règles de sécurité d'implémentation

1. Les helpers d'autorisation sont `SECURITY DEFINER`, avec `search_path = ''`, références entièrement qualifiées et exécution limitée aux rôles nécessaires.
2. Les décisions sont prises à partir de `auth.uid()`, `private.user_roles` et `private.teacher_class_assignments`, jamais depuis `user_metadata`.
3. Une ressource sans classe explicite est gérable par l'administrateur seulement et n'est jamais accessible à un étudiant ; sa publication ne remplace pas une affectation de classe.
4. Les opérations de remplacement d'affectations doivent valider l'ancien et le nouvel ensemble avant toute suppression/insertion, dans une transaction atomique.
5. Les contrôles sur les RPC SECURITY DEFINER doivent être répétés dans la fonction, même si une politique RLS existe.
6. Les règles étudiants restent séparées et ne doivent pas être élargies par les nouvelles fonctions professeur.
7. Les migrations de cette série ne sont pas appliquées à la base de production.

## État de départ

- P0-08C.1 à P0-08C.4 sont intégrées à `main`.
- Les tables et helpers de P0-08C.4 sont présents dans le dépôt, mais ne sont pas encore appliqués à Supabase de production.
- La PR #232 d'audit RLS est toujours ouverte et non fusionnable au dernier contrôle ; elle ne constitue pas une validation CI.
- Cette étape ne ferme ni ne fusionne automatiquement la PR #232.
