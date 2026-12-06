# P0-08C.8.49 — Revue finale de la migration des compétences

Date : 2026-12-06

## Périmètre examiné

- Migration officielle candidate : `supabase/migrations/20261206151318_p0_08c8_48_competencies.sql`
- SQL du helper et des RPC : `supabase/tests/candidates/p0_08c8_47_competency_rpc_v2.sql`
- Test d'intégration : `supabase/tests/candidates/p0_08c8_46_competency_rpc_v2_integration.sql`
- Contrat de schéma : `supabase/tests/p0_08c8_41_competency_schema_contract.sql`
- Workflow PostgreSQL 16 : `.github/workflows/p0-08c8-45-competency-postgres16.yml`

## Résultats de la revue

### Schéma

- Migration additive : deux nouvelles tables, aucune modification de table source.
- Clés étrangères en `ON DELETE RESTRICT`, clé primaire composée, unicité de position et index sur `competency_id`.
- RLS activée sur les deux tables.
- `REVOKE ALL` pour `PUBLIC`, `anon` et `authenticated`, puis privilèges serveur pour `service_role`.
- Aucun seed de compétence ni affectation CECR automatique.
- Aucun changement des IDs, thèmes, tags, quiz, exercices, leçons ou historiques.

### Écriture et autorisations

- `save_pedagogical_resource_v2` est `SECURITY INVOKER`, avec `search_path = ''`, et délègue les champs historiques à la RPC v1.
- Le helper d'écriture est dans `private`, `SECURITY DEFINER`, avec `search_path = ''`. Il vérifie `auth.uid()`, le rôle administrateur/professeur et le périmètre complet via `private.can_manage_pedagogical_resource`.
- Le helper ne modifie que les associations de compétences. La RPC v2 et le helper révoquent l'exécution de `PUBLIC` et `anon`, et accordent l'exécution à `authenticated`.
- Les deux RPC de lecture sont également protégées par des contrôles administrateur/professeur et des ACL explicites ; elles ne donnent aucun accès direct aux tables.
- La politique d'accès des leçons reste déléguée aux contrôles existants et n'est pas modifiée.

### Vérification read-only de la configuration hébergée existante

Deux requêtes SELECT ont été exécutées sur le projet Supabase `lkgrthomtxbupquodgwc`, sans écriture :
- `authenticated` possède déjà `USAGE` sur le schéma `private` ; `anon` ne le possède pas.
- `private.can_manage_pedagogical_resource(uuid)` existe, est `SECURITY DEFINER`, utilise `search_path = ''`, est exécutable par `authenticated` et non par `anon`.

La fonction de compétences candidate n'existe pas encore dans le projet hébergé. Aucun changement n'a été appliqué.

### Atomicité et tests

Le test d'intégration renforcé :
- vérifie `NULL` (conservation), `[]` (effacement des seules associations de compétences) et une liste explicite (remplacement) ;
- vérifie la conservation des liaisons quiz, exercice, leçon et tags ;
- vérifie que les lignes sources et affectations de classe restent présentes et inchangées ;
- injecte une erreur pendant l'insertion d'une association après la sauvegarde v1, puis vérifie le rollback du titre et des associations ;
- teste les refus hors périmètre, étudiant, doublon, identifiant inconnu et nouvelle affectation inactive ;
- vérifie les ACL de la RPC v2.

La migration commise a été appliquée et testée sur PostgreSQL 16 jetable :
- Backend : [run 47665608765](https://github.com/AinaPercky/esame-italiano/actions/runs/47665608765) — SUCCESS.
- Frontend dépendant : [run 47665753757](https://github.com/AinaPercky/esame-italiano/actions/runs/47665753757) — SUCCESS (tests, TypeScript et régressions).

## Réserves et portes avant fusion

1. **Politique des compétences inactives à valider humainement** : le comportement actuel permet de conserver une association historique inactive lors d'une édition, mais interdit toute nouvelle affectation inactive. Cette règle n'a pas encore été explicitement approuvée.
2. **Staging Supabase absent** : l'inventaire des branches de développement du projet ne retourne aucune branche. Aucun environnement staging dédié n'a donc été testé. La création d'une branche Supabase peut entraîner des frais ; elle est différée jusqu'à validation du coût et accord explicite.
3. Le contrat de schéma vérifie actuellement l'absence de privilège direct `SELECT` pour les rôles navigateur ; la migration révoque bien `ALL`, mais le test pourrait être renforcé pour vérifier individuellement tous les privilèges de table.
4. Les RPC de lecture utilisent encore `auth.role()`, déjà présent dans les RPC historiques. Ce n'est pas un défaut d'accès constaté ici, car les contrôles `auth.uid()` et le rôle métier suivent, mais une modernisation vers une validation explicite est à prévoir avant une évolution ultérieure.

## Décision de l'étape

**Revue statique et tests CI : satisfaisants. Validation staging : non réalisée. Fusion/déploiement : non autorisés à cette étape.**

Les PR #307 et #308 restent ouvertes en brouillon. La PR #308 reste dépendante du backend #307. Aucune migration, écriture ou modification de schéma n'a été appliquée au Supabase hébergé ; les seules opérations sur ce projet ont été des SELECT de vérification des permissions existantes.


## Addendum — solution gratuite retenue

Décision utilisateur du 2026-12-06 : toutes les étapes doivent privilégier une solution gratuite. Aucune branche Supabase payante ne sera créée. Le devis de branche à 0,01344 USD/heure n'a pas été accepté et aucune création n'a été confirmée.

Le seul environnement d'exécution autorisé pour cette étape est le PostgreSQL 16 jetable du workflow GitHub Actions, sans connexion à la base hébergée. Les workflows réussis restent :
- Migration officielle et tests d'intégration : [run 47665608765](https://github.com/AinaPercky/esame-italiano/actions/runs/47665608765).
- Vérification plus récente du workflow PostgreSQL 16 : [run 47665878773](https://github.com/AinaPercky/esame-italiano/actions/runs/47665878773).
- Frontend : [run 47665753757](https://github.com/AinaPercky/esame-italiano/actions/runs/47665753757).

### Précision sur les assertions de non-régression

Le test final vérifie que les enregistrements sources quiz, exercices, leçons et affectations de classes attendus existent toujours après les opérations du registre. Il ne compare pas systématiquement toutes les colonnes avant/après ; il convient donc de parler de contrôle de présence/intégrité ciblé, et non d'une preuve exhaustive d'immutabilité de chaque colonne source.

### Décision opérationnelle

- Pas de staging hébergé payant.
- Pas de migration appliquée à Supabase hébergé.
- Pas de fusion des PR #307 et #308.
- La validation humaine de la politique des compétences inactives reste requise avant fusion.


## Addendum — P0-08C.8.50 : renforcement des contrôles ACL

Le contrat SQL `supabase/tests/p0_08c8_41_competency_schema_contract.sql` a été renforcé sur la branche de la PR #307.

Contrôles désormais ajoutés :
- absence de chacun des privilèges `SELECT`, `INSERT`, `UPDATE`, `DELETE`, `TRUNCATE`, `REFERENCES` et `TRIGGER` pour `anon` et `authenticated`, sur les deux tables du référentiel ;
- présence de ces privilèges pour `service_role`, conformément au `GRANT ALL` de la migration ;
- absence d'exécution des quatre fonctions de registre pour `anon` et `PUBLIC`, et présence de l'exécution pour `authenticated` ;
- présence de la contrainte unique `(resource_id, position)` ;
- vérification des deux clés étrangères exactes vers `pedagogical_resources(id)` et `pedagogical_competencies(id)`, avec `ON DELETE RESTRICT`.

### Exécution CI

Le workflow PostgreSQL 16 a exécuté la migration officielle et les contrats de schéma et d'intégration sur une base jetable :
- [Run 47668276449 — P0-08C.8.45](https://github.com/AinaPercky/esame-italiano/actions/runs/47668276449) : toutes les étapes de migration, contrats de schéma et test d'intégration sont rapportées `completed/success` dans le job `competency-schema`.
- [Run 47668276476 — P0-08C pedagogical registry schema](https://github.com/AinaPercky/esame-italiano/actions/runs/47668276476) : job `postgres-schema-contract` terminé avec succès.

Cette validation est limitée à PostgreSQL 16 jetable dans GitHub Actions. Elle ne constitue pas une validation sur Supabase hébergé et n'autorise aucun déploiement.

### État

- Contrat ACL élargi : ajouté et testé en CI PostgreSQL 16.
- Aucun secret Supabase utilisé par ce test.
- Aucune connexion ni écriture sur la base Supabase hébergée.
- Aucune branche staging payante créée.
- PR #307 toujours ouverte en brouillon ; PR #308 reste dépendante et non fusionnée.


## Addendum — P0-08C.8.51 : refus des RPC de lecture aux étudiants

Le test d'intégration candidat `supabase/tests/candidates/p0_08c8_46_competency_rpc_v2_integration.sql` vérifie maintenant aussi qu'un compte étudiant authentifié ne peut appeler ni `get_pedagogical_competency_options()`, ni `get_pedagogical_resource_competency_map(uuid[])`. Les appels doivent échouer avec `insufficient_privilege`, au même titre que l'écriture du registre.

Commit de test : `b308f2ca25d01c1342f47c2d4af598defefd36fa`.

À la dernière vérification, les workflows déclenchés pour ce commit incluaient Phase B RLS CI et Student performance RPC CI, encore en cours ; le workflow PostgreSQL 16 ciblé n'était pas encore remonté pour ce commit. Le nouveau contrôle étudiant est donc **ajouté, mais pas encore déclaré validé**. Le précédent état du contrat ACL étendu, avant ce complément, a bien passé le workflow PostgreSQL 16 au run 47668276449.

Aucune fusion ni modification de Supabase hébergé n'a été effectuée.
