# P0-05 — Contrat d’implémentation du catalogue transversal

## Objectif

Préparer le premier incrément applicatif de la bibliothèque pédagogique : un catalogue transversal en lecture seule qui rassemble quiz, exercices et leçons sans remplacer leurs espaces d’édition ni leurs cycles de vie.

Ce lot ne crée pas encore de table centrale et ne change aucune donnée métier.

## État réel du code audité

- Navigation professeur : `src/components/Sidebar.tsx`. Les entrées `quizzes`, `exercises` et `lessons` sont actuellement regroupées sous « Quiz & QCM », mais restent trois destinations distinctes.
- Routage d’affichage : `src/App.tsx`, via l’état `currentTab`. Le nouveau catalogue devra être ajouté comme destination autonome, sans détourner les trois destinations existantes.
- Quiz : `QuizzesAdminView` reçoit `classes`, `students` et `onRefresh`; il possède son propre chargement et ses filtres.
- Exercices : `ExercisesAdminView` utilise `exerciseService.listTeacherExercises()` et `dataService.getQuizzes()`; son catalogue possède déjà une logique de filtrage et de tri.
- Leçons : `LessonsAdminView` utilise `lessonsService.list()` et `lessonsService.listClasses()`; ses filtres sont propres aux leçons.

## Découpage du lot

### P0-05.1 — Contrat de lecture normalisé

Introduire un type d’affichage uniquement (pas une identité persistée) :

- `sourceType`: `quiz | exercise | lesson`
- `sourceId`: identifiant original conservé en chaîne
- `title`: titre de la ressource
- `description`: description disponible, sinon vide
- `level`: niveau CECRL disponible, sinon `null`
- `category`: catégorie/type disponible, sinon `null`
- `status`: statut source original conservé, sans conversion destructive
- `updatedAt`: date source disponible, sinon `null`
- `searchText`: texte dérivé en mémoire pour la recherche

Le type doit garder le discriminant `sourceType` et ne doit jamais remplacer l’ID source. Aucun UUID artificiel ne sera généré pour simuler une identité canonique.

### P0-05.2 — Adaptateurs de lecture

Créer trois adaptateurs purs, testables, qui convertissent les objets chargés par les services existants en lignes de catalogue. Les adaptateurs ne font aucune requête et ne modifient jamais leurs entrées.

Ne pas appeler directement les tables Supabase depuis le composant de présentation. Réutiliser les services déjà utilisés par les vues existantes.

### P0-05.3 — Expérience du catalogue

- Une recherche globale insensible à la casse et aux accents.
- Filtres communs : format, niveau, statut.
- Filtres spécialisés affichés uniquement lorsque le format correspondant est sélectionné.
- Tri déterministe : titre, format, niveau, date si disponible.
- Pagination côté client avec taille de page bornée.
- États distincts : chargement, erreur, aucun résultat, résultat vide.
- Compteurs calculés sur les éléments chargés et libellés clairement comme tels.
- Affichage de l’origine et de l’identifiant source dans les détails techniques, pas dans le titre.

### P0-05.4 — Actions et navigation

Le catalogue est strictement en lecture seule. Une action « Ouvrir » renvoie vers le module existant et transmet l’identifiant source via un état de navigation explicite, seulement si le module cible sait déjà traiter cette sélection.

Aucune action de suppression, publication, archivage, affectation, conversion ou fusion ne doit être ajoutée au catalogue dans ce lot.

### P0-05.5 — Navigation professeur

Ajouter une entrée « Bibliothèque pédagogique » dans la navigation professeur et une destination dédiée dans `App.tsx`. Les entrées Quiz, Exercices et Leçons restent présentes et continuent d’ouvrir leurs vues actuelles.

Ne pas modifier l’espace étudiant ni la navigation mobile étudiant.

## Sécurité et intégrité

- Aucun DDL, aucune migration, aucune écriture Supabase.
- Aucun changement des IDs, versions, tentatives, réponses, notes, progressions ou affectations.
- Ne pas fusionner deux ressources sur la base de leur titre.
- Ne pas transformer les statuts sources en un statut commun stocké.
- Ne pas charger les historiques de tentatives dans le catalogue.
- Les règles RLS existantes restent la source d’autorisation ; le catalogue ne doit pas élargir les accès.
- Si une source échoue, afficher une erreur explicite et ne pas présenter silencieusement un catalogue partiel comme complet.

## Tests d’acceptation

1. Une ressource de chaque format apparaît avec son type et son ID source exacts.
2. Les doublons de titres restent deux lignes distinctes.
3. La recherche ignore les accents et la casse.
4. Les filtres communs et spécialisés se combinent correctement.
5. Pagination, tri et remise à zéro des filtres sont déterministes.
6. Un échec de chargement d’une source est visible et identifiable.
7. Les trois vues existantes restent accessibles et inchangées.
8. Aucun appel d’écriture Supabase n’est introduit.
9. Tests unitaires des adaptateurs et des fonctions de filtre.
10. `npm run lint`, `npm test` et `npm run build` passent.

## Séquence d’implémentation recommandée

1. Ajouter le modèle d’affichage et les adaptateurs purs.
2. Ajouter les tests unitaires de normalisation, recherche, filtres et tri.
3. Construire le composant de catalogue avec données chargées par les services existants.
4. Ajouter la destination App et l’entrée Sidebar.
5. Vérifier les permissions professeur, la navigation responsive et les trois commandes de validation.

## Hors périmètre

- Création de `pedagogical_assets` et backfill.
- Conversion quiz ↔ exercice.
- Identité commune entre ressources.
- Édition et publication depuis la bibliothèque.
- Examens écrits.
- Toute modification de données de production.

## Dépendances

Ce lot est empilé sur P0-04 (#211), qui dépend de P0-03 (#210), lui-même dépendant de P0-02 (#209). Les trois PR parentes doivent être intégrées dans cet ordre avant la fusion de ce lot.
