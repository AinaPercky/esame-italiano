# P0-08C.8.48 — Migration officielle candidate et contrat frontend

## Migration créée avec Supabase CLI

Le workflow utilise `supabase/setup-cli@v3` avec Supabase CLI 3.5.0 et exécute la commande :

`supabase migration new p0_08c8_48_competencies`

Nom exact produit par le CLI et commis dans cette branche :

`supabase/migrations/20261207130000_p0_08c8_48_competencies.sql`

La migration regroupe le schéma additif du référentiel de compétences, la relation N-N, la RPC de sauvegarde v2 et les RPC de lecture sécurisées. Elle ne contient aucun seed de compétence et aucune attribution CECR.

## RPC incluses

- `save_pedagogical_resource_v2(..., p_competency_ids uuid[])`
- `private.replace_pedagogical_resource_competencies(uuid,uuid[])`
- `get_pedagogical_competency_options()`
- `get_pedagogical_resource_competency_map(uuid[])`

Le thème principal reste `pedagogical_resources.topic_id`. Les compétences sont des associations secondaires réutilisables.

### Inactivation d'une compétence

Règle appliquée et testée :
- une compétence active peut être nouvellement affectée ;
- une compétence inactive ne peut pas être nouvellement affectée ;
- une association déjà existante avec une compétence devenue inactive peut être conservée lors d'une édition ;
- la fonction d'options expose `is_active` pour que le frontend distingue les compétences inactives.

Cela évite qu'une modification sans rapport avec les compétences oblige à supprimer un lien historique.

## Validation du fichier de migration commis

Workflow PostgreSQL 16 :
- Run 47665517136 : le CLI a créé la migration et le SQL combiné a passé les contrats structurels et d'intégration.
- Run 47665608765 : la migration commise sous le nom exact ci-dessus a été retrouvée par le workflow et appliquée à la base PostgreSQL 16 jetable ; les tests structurels et d'intégration ont réussi.
- Aucun accès à Supabase hébergé.

[Run 47665517136](https://github.com/AinaPercky/esame-italiano/actions/runs/47665517136) · [Run 47665608765](https://github.com/AinaPercky/esame-italiano/actions/runs/47665608765)

## Frontend

La PR #308 ajoute :
- chargement groupé des associations compétences pour les familles visibles ;
- options de compétences via RPC ;
- sélection multiple dans l'éditeur ;
- affichage des compétences sur les cartes ;
- sauvegarde via RPC v2.

Validation frontend : [Run 47665753757](https://github.com/AinaPercky/esame-italiano/actions/runs/47665753757) — SUCCESS, avec tests unitaires/intégration, TypeScript et suites de régression existantes.

La PR #308 cible cette branche comme base et dépend de cette migration. Elle ne doit pas être fusionnée ni déployée avant la validation et le déploiement du backend.

## Ordre de mise en production (non exécuté)

1. Revue humaine de la migration et du diff.
2. Application sur un environnement de staging dédié, avec sauvegarde et contrôle des advisors.
3. Tests manuels administrateur/professeur/étudiant et vérification des limites de classes.
4. Déploiement du frontend #308 après disponibilité des RPC.
5. Déploiement production seulement après validation de staging et autorisation spécifique.

## Limites et sécurité

- Migration commise dans une PR brouillon ; pas fusionnée.
- Aucun SQL exécuté sur Supabase hébergé ou production.
- Aucune modification de données existantes, aucun seed, aucune suppression ou fusion de ressource.
- La visibilité des leçons reste gouvernée par `private.lesson_is_available_to_current_user` et les affectations natives ; les compétences ne modifient pas les droits d'accès.
