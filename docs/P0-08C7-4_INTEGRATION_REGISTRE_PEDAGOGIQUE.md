# P0-08C.7.4 — Intégration du registre dans PerckyLingua

## Interface

Ajout d'un espace « Registre pédagogique » distinct de la bibliothèque actuelle. La bibliothèque existante continue d'afficher les ressources dans leurs modules d'origine ; le registre regroupe les familles pédagogiques sans remplacer ni déplacer ces ressources.

L'espace est réservé au personnel. L'administrateur dispose d'une portée globale ; le professeur ne voit que les familles dont toutes les ressources liées sont dans ses classes autorisées. L'étudiant conserve l'accès filtré au catalogue par RPC, sans accès à l'éditeur.

## Fonctionnalités

- catalogue paginé depuis la RPC sécurisée ;
- recherche par code, titre, thème et tags ;
- filtres serveur : format, statut, langue, domaine, niveau CECRL, difficulté, objectif, thème, tag et classe ;
- création et modification de familles ;
- sélection de quiz, exercices et leçons existants ;
- gestion des tags ;
- génération du code permanent côté serveur ;
- mise à jour des métadonnées sans remplacer les liaisons si les listes de liens/tags ne sont pas fournies.

## Référentiels

La RPC `get_pedagogical_registry_options` retourne les langues, domaines, thèmes, difficultés, objectifs et tags actifs aux administrateurs et professeurs. Les tables de référence restent interdites en lecture directe au navigateur.

## Navigation

Le nouvel espace est ajouté à la navigation professeur et à la navigation mobile. La bibliothèque existante reste accessible séparément.

## Sécurité et limites

Les autorisations réelles sont appliquées par les RPC et les contrôles serveur déjà établis. Les listes locales de ressources servent uniquement à proposer des choix ; elles ne constituent jamais une preuve d'autorisation.

Le registre n'altère pas les lignes quiz/exercice/leçon, les tentatives, réponses, notes, soumissions, versions ou historiques. Les familles sont archivées par statut, sans suppression physique.

Le workflow PostgreSQL 16 éphémère valide les RPC de lecture, écriture et référentiels. Aucune migration Supabase hébergée n'est appliquée dans cette PR.