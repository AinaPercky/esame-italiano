# P0-08C.5.3.2 — Audit et plan de sécurisation des examens écrits et oraux

## 1. Objet et périmètre

Cette étape prépare le branchement du contrat serveur administrateur/professeur sur les examens, sans changer les données ni les droits en production.

Contrat déjà validé :
- administrateur : accès global ;
- professeur : gestion uniquement des classes qui lui sont explicitement affectées ;
- ressource multi-classes : gestion autorisée seulement si le professeur gère **toutes** les classes ciblées ;
- auteur d'une ressource : aucun droit supplémentaire ;
- étudiant : accès fondé sur ses inscriptions actives et les règles propres au module ;
- révocation : effet immédiat, sans suppression des examens, notes, copies, tentatives ou historiques.

Aucune migration de production n'est exécutée dans cette étape d'audit.

## 2. Examens oraux — état constaté

### Modèle et relations

Le module repose sur :
- `public.exams`, avec une classe principale historique `class_id` et le booléen `is_global` ;
- `public.oral_exam_classes(exam_id, class_id)`, table d'affectation multi-classes, alimentée par reprise des anciens `exams.class_id` ;
- `public.exam_rubrics`, grille liée à l'examen ;
- `public.evaluations`, résultat lié à un examen et à un étudiant ;
- `public.evaluation_details`, détails par critère liés à une évaluation ;
- `public.exam_pass_order`, ordre de passage lié à l'examen et à l'étudiant.

### Faiblesses d'autorisation confirmées

Les migrations historiques `20261119010000`, `20261119030000` et `20261121000000` donnent encore le droit enseignant au résultat global de `public.class_enrollment_is_teacher()` sur :
- examens ;
- affectations de classes ;
- grilles ;
- évaluations ;
- détails d'évaluation ;
- ordre de passage ;
- fiches étudiants.

Cette fonction représente l'ancien compte enseignant global fondé sur une adresse e-mail fixe. Elle ne vérifie pas les nouvelles affectations `private.teacher_class_assignments`.

La table `oral_exam_classes` ne vérifie donc pas qu'un professeur gère chaque classe liée à l'examen. Les politiques des tables enfants ne vérifient pas non plus le périmètre de leur examen parent.

### Risque d'intégrité fonctionnelle

Le frontend `src/services/supabaseService.ts` enregistre un examen en plusieurs requêtes :
1. upsert de `exams` ;
2. suppression puis insertion des lignes `oral_exam_classes` ;
3. enregistrement éventuel des rubriques.

Le durcissement des politiques sans RPC atomique bloquerait la création d'un examen par un professeur, car aucune affectation de classe n'existe encore au moment de l'insertion de l'examen. Des échecs intermédiaires pourraient également laisser un examen partiellement enregistré.

### Historique étudiant multi-classes

La migration `20261119010000_oral_exams_multiple_classes.sql` adapte `get_student_oral_exam_sessions()` à `oral_exam_classes`. La migration plus récente `20261122000000_student_oral_exam_sessions.sql` remplace ensuite cette fonction et filtre à nouveau sur `exams.class_id` uniquement. Cela ne couvre pas correctement les examens affectés à une autre classe active de l'étudiant.

### Rapport QR public

`get_public_oral_report(uuid, uuid, text)` est une RPC publique de rapport QR. Elle possède un contrat distinct de l'accès de gestion enseignant. La prochaine implémentation doit préserver son modèle de recherche et de confidentialité, tout en testant explicitement :
- un étudiant lié à une classe cible ;
- un étudiant non lié ;
- un examen global ;
- une requête sans identifiant étudiant fiable ;
- un accès étudiant au portail sans possibilité de choisir un autre étudiant.

Aucune ouverture directe des tables à `anon` ne doit être ajoutée.

## 3. Examens écrits — état constaté

### Modèle et relations

Le module utilise notamment :
- `written_exams` et `written_exam_classes` pour l'examen et ses classes ;
- `written_exam_versions` et `written_exam_version_classes` pour les versions et leurs classes ;
- `written_exam_sections`, `written_exam_questions`, `written_exam_answer_keys` pour le contenu ;
- `written_exam_attempts`, `written_exam_section_results`, `written_exam_integrity_events` pour les copies, résultats et événements.

Les versions publiées et leurs affectations sont protégées par des triggers d'immutabilité. Ces garanties doivent rester intactes.

### Faiblesses d'autorisation confirmées

La fonction `public.written_exam_is_teacher()` vérifie encore uniquement l'adresse e-mail historique `ainapercky@gmail.com`.

La migration fondatrice applique une politique `written_teacher_all` à toutes les tables du module, sans vérifier les classes de l'examen parent.

Plusieurs RPC de gestion, publication, correction manuelle et administration des tentatives s'appuient sur ce contrôle global. Remplacer uniquement le helper par un test de rôle ne suffirait pas : chaque RPC doit vérifier le périmètre de l'examen, de la version ou de la tentative visée.

### Règle de périmètre à appliquer

Le contrôle doit prendre en compte les classes de l'examen et les classes de chaque version. Une opération portant sur une version, une copie ou un résultat n'est permise au professeur que si toutes les classes cibles de la ressource concernée sont dans son périmètre.

L'accès aux copies doit être dérivé de la version réellement passée, et non de l'auteur de l'examen ni d'une classe principale historique. Les tentatives, réponses, notes, événements d'intégrité, corrections manuelles et snapshots ne doivent pas être déplacés ou réécrits.

## 4. Plan d'implémentation découpé

### P0-08C.5.3.2A — Examens oraux

1. Ajouter des helpers privés de lecture/gestion d'un examen oral :
   - administrateur global ;
   - professeur uniquement si toutes les classes de `oral_exam_classes` sont affectées ;
   - examen global ou sans classe : administrateur seulement pour la gestion.
2. Remplacer les politiques enseignant globales des examens, affectations, grilles, évaluations, détails et ordre de passage par des politiques limitées à l'examen parent.
3. Limiter la lecture/gestion des fiches étudiants aux classes effectivement gérées, sans toucher aux droits étudiants sur leur propre fiche.
4. Introduire une RPC transactionnelle de sauvegarde de l'examen, des classes et de la grille ; migrer le frontend vers cette RPC.
5. Vérifier les sauvegardes et suppressions d'évaluations/critères côté serveur. L'auteur ne contourne jamais le périmètre.
6. Restaurer la compatibilité multi-classes de `get_student_oral_exam_sessions()`.
7. Préserver et tester le rapport QR public sans exposer les tables aux anonymes.
8. Ajouter des tests PostgreSQL isolés : deux professeurs, deux classes, examen multi-classes, global, brouillon/publié, rubriques, évaluations, détails, ordre de passage, révocation, historique étudiant et QR.

### P0-08C.5.3.2B — Examens écrits

1. Définir les helpers de gestion d'examen et de version à partir de `written_exam_classes` et `written_exam_version_classes`.
2. Appliquer les politiques parente/enfant aux dix tables du module.
3. Vérifier chaque RPC de création, lecture, publication, ouverture, correction, correction manuelle, intégrité, clôture et réinitialisation.
4. Dériver les droits sur les copies de la version effectivement passée.
5. Préserver les versions publiées immuables et toutes les tentatives historiques.
6. Tester les examens multi-classes, versions différentes, classes révoquées, tentatives historiques, brouillons, correction manuelle, résultats et événements d'intégrité.

### P0-08C.5.3.2C — Validation de non-régression

- Tests PostgreSQL 16 éphémères dans GitHub Actions, sans branche Supabase payante.
- Tests frontend/typecheck et tests de parcours étudiant/professeur.
- Aucun changement de données de production.
- Migration appliquée en production seulement après une autorisation distincte et explicite.

## 5. Décisions de sécurité non négociables

- Ne jamais se fier à `user_metadata`, à un rôle envoyé par le navigateur ou à `created_by`.
- Ne jamais autoriser une opération multi-classes si une seule classe cible échappe au professeur.
- Ne jamais exposer les clés de correction des examens écrits aux étudiants.
- Ne jamais supprimer ou réaffecter les copies, notes, réponses, événements d'intégrité, évaluations ou historiques lors d'une révocation.
- Ne pas supprimer le compte administrateur historique ni casser les anciens JWT pendant la transition.
- Ne pas appliquer les migrations en production pendant le travail GitHub/CI.

## 6. Conclusion

Le contrôle d'accès aux leçons est maintenant relié au contrat serveur. Les examens oraux et écrits restent, à ce stade, sur des politiques historiques trop globales. Il faut traiter d'abord les examens oraux avec une sauvegarde atomique, puis les examens écrits, dont les versions et tentatives exigent un périmètre plus fin.
