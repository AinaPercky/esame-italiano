# P0-08C.7.2 — Accès de lecture au registre pédagogique

## Objectif

Ouverture d'une lecture contrôlée du registre sans donner aux rôles navigateur un accès direct aux tables. Le catalogue est servi par une RPC paginée, avec les contrôles d'accès du module propriétaire comme source d'autorité.

## Règles d'autorisation

- **Administrateur** : accès global aux familles et à leurs liaisons.
- **Professeur** : une famille est visible et administrable seulement si elle contient au moins une ressource et si toutes ses ressources liées sont administrables selon les contrôles natifs de chaque module. Un lien vers une classe non affectée bloque donc l'accès à toute la famille.
- **Étudiant** : une famille doit être active et au moins une ressource liée doit être accessible dans son module d'origine. Une famille ne rend jamais ses ressources liées automatiquement accessibles.
- **Famille sans ressource liée** : visible uniquement par l'administrateur.
- **Brouillons/archives** : réservés aux personnels autorisés.

## Minimisation des données

La RPC `public.get_pedagogical_resource_catalog(page, page_size, filters)` retourne les métadonnées de la famille, les tags et les formats accessibles. Les étudiants ne reçoivent jamais les identifiants des ressources liées. Les compteurs de formats étudiants ne comptent que les ressources réellement accessibles ; une ressource privée d'une autre classe ne peut donc pas être déduite via les formats ou les filtres.

Les tables restent sans privilège direct `SELECT` pour `anon` et `authenticated`. Les politiques RLS de lecture constituent une défense supplémentaire, tandis que la RPC SECURITY DEFINER effectue le filtrage serveur.

## Filtres et pagination

- recherche dans code, titre, thème et tags ;
- langue, domaine, niveau CECRL, difficulté, objectif et thème ;
- format (quiz, exercice, leçon), tag et statut ;
- classe pour les personnels uniquement ;
- pagination serveur (1 à 100 éléments) ;
- tri par mise à jour, création, titre ou code.

Les filtres CECRL et difficulté ne modifient jamais les données d'origine.

## Tests

Le workflow `.github/workflows/p0-08c7-2-registry-access.yml` utilise PostgreSQL 16 éphémère et des comptes/classes fictifs. Il teste les frontières entre classes, le cas d'une famille mixte, les brouillons, la visibilité d'une leçon, les données minimisées, le filtrage classe et les privilèges SQL.

Aucune migration n'est appliquée à Supabase hébergé. Aucun compte, contenu, tentative, réponse, note ou historique de production n'est modifié.

## Limites explicites

Cette étape expose uniquement le catalogue de lecture. La création/modification des familles, l'association/dissociation des ressources et l'interface frontend restent hors périmètre et feront l'objet de PR séparées.