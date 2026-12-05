# P0-08C.7.5 — État production et plan de déploiement

**Snapshot read-only : 5 décembre 2026.** Ce document décrit l'état observé dans le projet Supabase de production. Aucune écriture ni migration n'a été exécutée pendant cet audit.

## 1. État des migrations

La dernière migration enregistrée dans Supabase est `20261202101624` (`lesson_class_assignments_assigned_by_index`). Les migrations P0-08C fusionnées dans GitHub ne sont pas encore appliquées dans la base hébergée.

Vérifications de présence :

- `pedagogical_resources` et les trois tables de liaison : absentes ;
- `private.user_roles` et `private.teacher_class_assignments` : absentes ;
- `private.is_admin()`, `private.is_teacher_of_class(uuid)`, `private.can_manage_quiz(text)`, `private.can_manage_exercise(uuid)`, `private.can_manage_lesson(uuid)` : absentes ;
- `public.get_current_staff_context()` : absente.

**Conséquence :** le nouvel espace Registre pédagogique est présent dans le code de `main`, mais il ne peut pas fonctionner en production avant le déploiement de ses migrations et de toutes ses dépendances d'autorisation. La bibliothèque historique reste indépendante.

## 2. Inventaire des ressources existantes

| Module | Total | Statuts observés | Niveau CECRL absent |
|---|---:|---|---:|
| Quiz | 86 | 46 brouillons, 7 lancés, 33 clôturés | 51 |
| Exercices | 13 | 13 publiés | 6 |
| Leçons | 7 | 6 brouillons, 1 publiée | 0 |

Les 86 quiz contiennent 1 747 questions au total. Répartition par catégorie :

- Quiz : Conjugaison 41, Grammaire 25, Vocabulaire 17, Thème 2, Fonctions du langage 1.
- Exercices : Conjugaison 7, Grammaire 4, Vocabulaire 2.
- Leçons : fonction 1, grammaire 5, vocabulaire 1.

Répartition des niveaux déjà enregistrés :

- Quiz : A1 = 24, A2 = 11, non renseigné = 51.
- Exercices : A1 = 6, A2 = 1, non renseigné = 6.
- Leçons : A1 = 2, A2 = 5.

## 3. Périmètres de classes et associations

- 31 quiz ciblent plusieurs classes.
- 12 exercices sur 13 ont une affectation de classe ; 3 exercices ciblent plusieurs classes.
- 1 leçon sur 7 a une affectation de classe ; 6 leçons n'en ont pas ; la leçon affectée cible plusieurs classes.
- Aucun `lessons.quiz_ref` n'est renseigné dans les données observées.

Ces constats interdisent de déduire automatiquement des familles multi-formats à partir d'un simple titre. Les associations entre un quiz, un exercice et une leçon devront être validées explicitement.

## 4. Règles de préparation du registre

1. Conserver chaque ID source et toutes les données métier existantes.
2. Ne pas regrouper des ressources sur le seul titre ou la catégorie.
3. Réutiliser un niveau CECRL uniquement lorsqu'il est déjà renseigné et valide ; les valeurs absentes restent `NC` dans le code de famille et ne sont pas imputées.
4. Ne pas déduire la difficulté, l'objectif, les compétences ou les catégories d'erreur sans validation pédagogique.
5. Faire valider les correspondances domaine/thème, notamment pour les catégories `Thème` et `Fonctions du langage`.
6. Ne créer des liaisons inter-formats qu'après confirmation explicite de leur objectif pédagogique commun.
7. Préserver les ressources non affectées à une classe ; leur visibilité étudiante continuera d'obéir aux règles natives de chaque module.

Le choix sûr par défaut est une famille par ressource tant qu'un regroupement pédagogique n'a pas été validé. Il ne s'agit pas d'un ordre de backfill automatique.

## 5. Ordre de déploiement à préparer

Les migrations doivent être appliquées dans cet ordre fonctionnel, après sauvegarde et validation du préflight :

1. `20261204100000_p0_08c_pedagogical_registry.sql` — schéma du registre.
2. `20261204110000_p0_08c4_staff_roles_class_assignments.sql` — rôles et affectations professeur-classe.
3. `20261204120000_p0_08c5_1_class_exercise_scope.sql` — sécurité exercices/classes.
4. `20261204130000_p0_08c5_2_quiz_class_scope.sql` — sécurité quiz/classes.
5. `20261204140000_p0_08c5_3_1_lesson_class_scope.sql` — sécurité leçons/classes.
6. `20261204150000_p0_08c5_3_2a_oral_exam_class_scope.sql` — sécurité examens oraux.
7. `20261204160000_p0_08c5_3_2b1_written_exam_read_scope.sql`.
8. `20261204170000_p0_08c5_3_2b2_written_exam_scoped_write_rpcs.sql`.
9. `20261204180000_p0_08c5_3_2b3_written_exam_grading_scope.sql`.
10. `20261204185000_p0_08c6_1_current_staff_context.sql` — contexte du personnel.
11. `20261204190000_p0_08c6_4_admin_staff_management.sql` — gestion des rôles et affectations.
12. `20261204200000_p0_08c7_2_pedagogical_registry_read_access.sql`.
13. `20261204210000_p0_08c7_3_pedagogical_registry_write_rpcs.sql`.
14. `20261204220000_p0_08c7_4_pedagogical_registry_editor_options.sql`.

Le fichier P0-08C.6.1 a été renommé de `20261204180000` à `20261204185000` pour éviter une collision de version avec la migration P0-08C.5.3.2B3.

## 6. Garde-fous avant production

- Vérifier le compte administrateur Auth existant avant l'attribution du rôle admin.
- Vérifier que les IDs de classes référencés sont valides et que les affectations professeur-classe sont explicites.
- Exécuter les tests PostgreSQL éphémères déjà présents dans GitHub Actions.
- Appliquer les migrations dans l'ordre, puis vérifier les RPC, les politiques RLS et les accès par rôle.
- Effectuer le backfill uniquement après validation des familles et de leurs liaisons.

**Aucune migration Supabase de cette séquence n'a été appliquée en production.** Le déploiement et le backfill nécessiteront une autorisation explicite distincte.