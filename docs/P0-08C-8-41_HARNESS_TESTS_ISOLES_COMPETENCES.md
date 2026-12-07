# P0-08C.8.41 — Harness de tests isolés des compétences

## État

Ce lot ajoute un premier contrat SQL structurel pour PostgreSQL 16 jetable. Il ne constitue pas encore une suite d'intégration complète : la migration candidate des compétences et la signature finale de la RPC v2 ne sont pas présentes dans la branche de référence examinée.

Fichier :
- `supabase/tests/p0_08c8_41_competency_schema_contract.sql`

## Exécution prévue

À exécuter après le bootstrap et après application de la migration candidate, uniquement sur le service PostgreSQL éphémère du workflow GitHub Actions :

```sh
psql -v ON_ERROR_STOP=1 -f supabase/tests/p0_08c8_41_competency_schema_contract.sql
```

Le test vérifie :
- présence des deux tables attendues ;
- types des colonnes principales ;
- RLS activée sur les deux tables ;
- absence de SELECT direct pour `anon` et `authenticated` ;
- clé primaire composée de la relation ;
- deux clés étrangères en `ON DELETE RESTRICT` ;
- index de parcours par ressource et par compétence.

Le test ne crée ni ne modifie de données métier. Les fixtures doivent être préparées exclusivement dans la base jetable.

## Pourquoi le workflow n'est pas encore activé

Il manque encore des décisions et artefacts nécessaires pour un test d'intégration fiable :
1. migration candidate réelle avec les noms/colonnes finaux ;
2. signature RPC v2 arrêtée et documentée ;
3. fixture minimale reproductible pour les rôles admin/professeur/étudiant et les périmètres de classes ;
4. règle précise sur l'ordre et le réordonnancement des compétences.

Activer maintenant un workflow complet obligerait à deviner le nom de migration ou la signature RPC, et risquerait de tester un contrat fictif. Le harness est donc volontairement limité à un contrôle structurel en attente de la migration candidate.

## Sécurité

- Aucun secret Supabase n'est requis.
- Aucun accès réseau à Supabase n'est requis.
- Aucun test ne vise le projet de production.
- Aucun changement de schéma ou de données n'a été appliqué.
- Aucune migration n'est ajoutée dans ce lot.
