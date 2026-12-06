# P0-08C.8.43 — Tests d'intégration RPC v2

## Fichier de test

`supabase/tests/p0_08c8_43_competency_rpc_v2_integration.sql`

Ce script est destiné exclusivement au PostgreSQL 16 jetable. Il exige, dans cet ordre :
1. le bootstrap de fixtures `p0_08c7_2_registry_access_bootstrap.sql` ;
2. la migration du registre pédagogique ;
3. la migration des contrôles de lecture ;
4. la migration de la RPC d'écriture v1 ;
5. la migration candidate du référentiel et des associations de compétences ;
6. la migration candidate `save_pedagogical_resource_v2` avec sa signature stabilisée.

## Couverture

- Création admin avec une ressource et un tag, puis association initiale d'une compétence.
- Professeur dans le périmètre : NULL conserve, tableau vide efface, tableau non vide remplace.
- Préservation des liaisons quiz et tags pendant chaque opération de compétences.
- Refus d'une tentative d'association d'un quiz hors périmètre et vérification de l'absence d'effet partiel.
- Refus des identifiants dupliqués, inconnus et inactifs.
- Refus d'un étudiant authentifié.
- Contrôle ACL : EXECUTE absent pour anon et PUBLIC, présent pour authenticated.
- Vérification que la ligne source du quiz reste intacte.

## Garde-fous et limites actuelles

Le script appelle volontairement la signature finale attendue :

`save_pedagogical_resource_v2(uuid,text,text,text,uuid,text,text,text,text,jsonb,text[],uuid[])`

Il ne doit pas être exécuté avant que la migration candidate corresponde exactement à cette signature et au schéma de compétences confirmé. Les tables de compétences doivent notamment exposer les colonnes `id`, `code`, `label`, `is_active`, puis `resource_id`, `competency_id`, `position`.

Le test d'intégration n'est pas encore branché au workflow CI existant : le workflow P0-08C.7.3 applique uniquement les migrations v1 et n'a pas encore de migration candidate v2. Le brancher maintenant produirait un échec attendu (« fonction ou tables absentes »), sans fournir une validation utile.

## Vérification d'exécution

- Tests SQL : écrits, non exécutés.
- PostgreSQL jetable : non lancé depuis cette étape.
- CI : non déclenchée.
- Supabase hébergé : aucune connexion ni écriture.
- Aucun secret de production requis ou ajouté.

## Prochaine condition de passage

Créer la migration additive candidate, l'appliquer uniquement au service PostgreSQL 16 jetable, corriger le script sur les erreurs réelles, puis ajouter les deux étapes de migration et le test au workflow dédié. La CI ne devra jamais référencer une URL ou un secret de la base hébergée.
