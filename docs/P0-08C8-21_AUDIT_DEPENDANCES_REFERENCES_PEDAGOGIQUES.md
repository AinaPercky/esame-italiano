# P0-08C.8.21 — Audit des dépendances et références pédagogiques

**Date du contrôle : 6 décembre 2026.** Audit SQL en lecture seule du projet Supabase `italian_exam` et revue des règles d'accès des leçons.

## 1. Périmètre observé

| Ressource | Nombre en production |
|---|---:|
| Quiz | 86 |
| Exercices | 13 |
| Leçons | 7 |

Aucune écriture SQL n'a été exécutée pendant cet audit.

## 2. Références croisées leçon → quiz

- Leçons inspectées : 7.
- Leçons avec `quiz_ref` renseigné : 0.
- Références `quiz_ref` pointant vers un quiz inexistant : 0.

**Interprétation :** aucune référence croisée leçon-quiz n'est actuellement enregistrée dans `lessons.quiz_ref`. Cela ne signifie pas qu'un quiz n'est pas pédagogiquement associé à une leçon ; cela signifie que cette association n'est pas persistée dans ce champ. Le cas « Come descrivere una persona » reste donc une association pédagogique candidate à valider, sans lien technique explicite.

Ne pas remplir automatiquement `quiz_ref` : une validation pédagogique et une vérification des comportements applicatifs attendus sont nécessaires.

## 3. Registre pédagogique central

| Table | Lignes |
|---|---:|
| `pedagogical_resources` | 0 |
| `pedagogical_resource_lessons` | 0 |
| `pedagogical_resource_quizzes` | 0 |
| `pedagogical_resource_exercises` | 0 |

Aucune relation orpheline n'a été détectée dans les trois tables de liaison, mais le registre ne contient actuellement aucune ressource ni aucun rattachement. Il s'agit d'un état non alimenté, pas d'une preuve que les 106 ressources sont déjà classées dans le registre.

## 4. Intégrité des affectations aux classes

| Relation | Lignes | Référence ressource absente | Référence classe absente |
|---|---:|---:|---:|
| Affectations de leçons | 2 | 0 | 0 |
| Affectations d'exercices | 17 | 0 | 0 |

Les affectations existantes pointent vers des leçons/exercices et des classes présents. Aucun rattachement orphelin n'a été détecté dans ces relations.

## 5. Accès aux leçons — exigence de sécurité confirmée

La règle est : une leçon publiée sans affectation n'est pas accessible aux étudiants ni aux visiteurs anonymes. Une leçon publiée est visible uniquement par les étudiants ayant une inscription active dans au moins une classe affectée. Les brouillons restent exclus de l'accès étudiant.

Vérifications en production :
- Les migrations `20261205155524_p0_08c5_3_2_published_lesson_progress_guard` et `20261206032658_p0_08c5_3_3_lesson_class_assignment_required` sont présentes dans l'historique des migrations appliquées.
- La fonction `private.lesson_is_available_to_current_user(uuid)` refuse l'accès étudiant si aucune affectation n'existe, puis vérifie l'appartenance à une classe affectée.
- Les politiques RLS de `lessons`, `lesson_blocks` et `lesson_progress` utilisent cette fonction pour la lecture ou l'écriture concernée.
- État des ressources publiées au moment du contrôle : 1 leçon publiée, 0 sans affectation, 1 avec affectation à 2 classes.
- Les tests SQL d'autorisation du dépôt couvrent l'absence d'affectation, les leçons affectées, les classes non autorisées et l'accès anonyme.

Les enseignants et administrateurs conservent les droits de gestion dans leur périmètre autorisé.

## 6. Conclusion et suites recommandées

**Aucune référence orpheline n'a été détectée dans les relations d'affectation contrôlées.** Deux lacunes structurelles restent à traiter séparément :

1. Les références `lessons.quiz_ref` ne sont renseignées pour aucune des 7 leçons ; les liens pédagogiques doivent être confirmés et enregistrés explicitement seulement après validation.
2. Le registre pédagogique central est vide (0 ressource, 0 lien) ; son alimentation et la classification des 106 ressources nécessitent une étape dédiée, avec validation humaine des thèmes, niveaux, objectifs et compétences.

Les trois cas de contenus identiques identifiés dans l'audit précédent restent indépendants et en attente de décision pédagogique. Aucune fusion, suppression, affectation, publication ou modification de contenu n'est recommandée par ce rapport.

**Impact :** aucune donnée Supabase n'a été créée, modifiée ou supprimée. Aucun contenu, historique, tentative, note, progression ou rattachement existant n'a été altéré.