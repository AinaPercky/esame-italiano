# P0-08C.8.47 — Implémentation candidate de la RPC v2

## Objectif

Ajouter la sauvegarde des compétences secondaires d'une famille pédagogique sans modifier le contrat existant de `save_pedagogical_resource`, et sans toucher aux tables sources quiz/exercices/leçons ni aux historiques.

## Fichiers candidats

- `supabase/tests/candidates/p0_08c8_47_competency_rpc_v2.sql`
- `supabase/tests/candidates/p0_08c8_46_competency_rpc_v2_integration.sql`
- Workflow `.github/workflows/p0-08c8-45-competency-postgres16.yml`, étendu pour appliquer la candidate RPC puis exécuter le test d'intégration.

Ces fichiers ne constituent pas une migration timestampée et ne sont pas à appliquer sur un environnement hébergé.

## Contrat de la RPC

Signature candidate :

`public.save_pedagogical_resource_v2(uuid,text,text,text,uuid,text,text,text,text,jsonb,text[],uuid[])`

Les onze paramètres de la RPC v1 sont conservés dans le même ordre ; `p_competency_ids uuid[] DEFAULT NULL` est ajouté en dernier.

- `NULL` : ne touche pas aux associations de compétences existantes.
- `ARRAY[]::uuid[]` : supprime toutes les associations de compétences de la famille.
- Liste explicite : remplace les associations et conserve l'ordre fourni dans `position` (1..N).

La RPC v2 appelle d'abord `public.save_pedagogical_resource` pour conserver ses validations et son contrôle de périmètre existants, puis le helper privé uniquement si la liste de compétences n'est pas NULL. Les deux opérations appartiennent à la même transaction PostgreSQL : une erreur du helper annule également la sauvegarde v1.

## Sécurité

- Endpoint public en `SECURITY INVOKER`.
- Helper `private.replace_pedagogical_resource_competencies` en `SECURITY DEFINER`, isolé dans le schéma privé et doté d'un `search_path = ''`.
- Le helper vérifie `auth.uid()`, le rôle administrateur/professeur et réutilise `private.can_manage_pedagogical_resource`, donc le contrôle existant de toutes les ressources liées.
- Le helper verrouille la ligne de la famille (`FOR UPDATE`) pour sérialiser les remplacements concurrents.
- Les IDs nuls, dupliqués, inconnus, inactifs et les tableaux multidimensionnels sont refusés.
- Aucun privilège direct de lecture/écriture n'est accordé aux rôles navigateur sur les tables de compétences.
- EXECUTE est retiré à PUBLIC et anon ; il est accordé à authenticated pour l'endpoint et le helper contrôlé.
- Le helper vérifie lui-même les permissions : son appel direct éventuel ne permet pas de contourner la règle de périmètre.

## Tests d'intégration attendus

Le test P0-08C.8.46 vérifie :
- création initiale par administrateur ;
- sémantique NULL / tableau vide / remplacement explicite ;
- conservation des liens quiz, exercice, leçon et tags ;
- refus d'une ressource hors périmètre de classe ;
- refus des compétences dupliquées, inconnues et inactives ;
- refus d'écriture par un étudiant ;
- ACL de la RPC ;
- intégrité des enregistrements sources et des affectations ;
- rollback complet après échec injecté pendant l'insertion d'une compétence, y compris restauration du titre modifié par la RPC v1.

## État de validation

Le workflow PostgreSQL 16 est configuré pour appliquer le bootstrap, les migrations existantes du registre, le schéma candidat, les contrats structurels, la RPC candidate et enfin le test d'intégration.

Run GitHub Actions : [47664940644](https://github.com/AinaPercky/esame-italiano/actions/runs/47664940644).

État au moment de la rédaction : exécution en cours ; aucun succès d'intégration RPC v2 ne doit être annoncé avant que les étapes « Apply candidate competency RPC v2 » et « Run strengthened competency RPC v2 integration contract » terminent avec succès.

## Limites

- Pas de migration horodatée : le CLI Supabase n'est pas disponible dans l'environnement local de travail. Le nom du fichier de migration doit être généré par `supabase migration new` dans un environnement disposant du CLI, puis le diff final doit être revu.
- Aucun accès à Supabase hébergé, aucun changement en production.
- Aucun seed de compétences pédagogiques ni attribution automatique CECR.
- PR #306 et #307 restent ouvertes en brouillon et non fusionnées.
