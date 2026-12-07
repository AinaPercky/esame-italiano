# P0-08C.8.51 — Procédure gratuite de sauvegarde et déploiement des compétences

## État vérifié le 7 décembre 2026

- Projet Supabase : `italian_exam` (`lkgrthomtxbupquodgwc`), plan Free, PostgreSQL 17.6.
- Dernière migration enregistrée sur le projet au moment du contrôle : `20261207115409 allow_student_retry_consumption`.
- Le dépôt contient `20261207120000_allow_student_retry_consumption.sql`, qui correspond à cette migration déjà appliquée, mais avec un timestamp différent.
- La fonction distante `private.guard_quiz_resource_write()` a été inspectée en lecture seule et son corps correspond à la migration versionnée dans Git.
- La migration compétences `20261207130000_p0_08c8_48_competencies.sql` n'est pas appliquée.
- Les tables et RPC des compétences n'existent pas encore en production.
- La répétition PostgreSQL 16/17 et les contrôles CI sont réussis.

## Pourquoi une étape supplémentaire est nécessaire

Le plan Free ne fournit pas de sauvegardes automatiques quotidiennes ni de branches Supabase. Il faut donc produire une sauvegarde logique manuelle avant toute modification hébergée. Les dumps CLI standards excluent les schémas gérés Supabase (`auth`, `storage`) et les fichiers Storage ; ils constituent une copie des schémas/données applicatifs, pas une sauvegarde complète du projet.

Ne jamais placer le mot de passe PostgreSQL, un jeton Supabase ou des fichiers de sauvegarde dans Git. Garder les sauvegardes hors du dépôt, sur un disque protégé.

## A. Sauvegarde logique locale (Windows PowerShell)

Prérequis : Supabase CLI v3.x et PostgreSQL client/psql installés. Exécuter depuis le dépôt, après authentification CLI. Saisir la chaîne PostgreSQL depuis le panneau Connect du projet, sans la committer.

```powershell
supabase --version
supabase login
supabase link --project-ref lkgrthomtxbupquodgwc

$backupDir = "D:\perckylingua-backups\before-competencies-$(Get-Date -Format yyyyMMdd-HHmmss)"
New-Item -ItemType Directory -Force -Path $backupDir | Out-Null
$env:SUPABASE_DB_URL = Read-Host "Connection string PostgreSQL du projet italian_exam"

supabase db dump --remote "$env:SUPABASE_DB_URL" -f "$backupDir\roles.sql" --role-only
supabase db dump --remote "$env:SUPABASE_DB_URL" -f "$backupDir\schema.sql"
supabase db dump --remote "$env:SUPABASE_DB_URL" -f "$backupDir\data.sql" --use-copy --data-only -x "storage.buckets_vectors" -x "storage.vector_indexes"

Get-ChildItem $backupDir | Select-Object Name,Length
Get-FileHash "$backupDir\roles.sql","$backupDir\schema.sql","$backupDir\data.sql" -Algorithm SHA256
Remove-Item Env:\SUPABASE_DB_URL
```

Ne pas poursuivre si une commande échoue, si un fichier est vide ou si les sommes SHA-256 ne peuvent pas être enregistrées. La sauvegarde doit rester conservée hors du dépôt. Les dumps standards ne sauvegardent pas les comptes Auth ni le contenu des fichiers Storage.

## B. Réconcilier l'historique de migration

Le dépôt contient `20261207120000_allow_student_retry_consumption.sql`, alors que l'historique distant contient `20261207115409 allow_student_retry_consumption`. L'inspection de la fonction distante a confirmé que le changement SQL correspondant est déjà présent.

Après sauvegarde et seulement après avoir vérifié à nouveau que la fonction distante correspond au fichier versionné :

```powershell
supabase migration list
supabase migration repair 20261207120000 --status applied
supabase migration list
```

Cette commande répare uniquement la table d'historique des migrations ; elle ne rejoue pas le SQL. Ne pas la lancer si le contenu local et la définition distante divergent. Ne jamais marquer la migration compétences comme appliquée avant de l'avoir réellement exécutée.

## C. Prévisualiser l'unique migration restante

```powershell
supabase db push --dry-run
```

Résultat attendu : une seule migration en attente, `20261207130000_p0_08c8_48_competencies.sql`. Si d'autres migrations apparaissent, arrêter et examiner l'écart avant tout déploiement.

## D. Appliquer et vérifier

Une fois la sauvegarde contrôlée, l'historique réconcilié et le dry-run limité à la seule migration compétences :

```powershell
supabase db push
supabase migration list
```

Vérification SQL en lecture seule :

```sql
select
  to_regclass('public.pedagogical_competencies') as competencies_table,
  to_regclass('public.pedagogical_resource_competencies') as associations_table;

select n.nspname, p.proname, pg_get_function_identity_arguments(p.oid) as arguments
from pg_proc p
join pg_namespace n on n.oid=p.pronamespace
where (n.nspname='public' and p.proname in (
  'save_pedagogical_resource_v2',
  'get_pedagogical_competency_options',
  'get_pedagogical_resource_competency_map'
))
or (n.nspname='private' and p.proname='replace_pedagogical_resource_competencies')
order by n.nspname,p.proname;

select c.relname, c.relrowsecurity
from pg_class c
join pg_namespace n on n.oid=c.relnamespace
where n.nspname='public'
  and c.relname in ('pedagogical_competencies','pedagogical_resource_competencies');
```

Résultat attendu : les deux tables existent avec RLS activée ; les trois RPC publiques et le helper privé sont présents ; la migration `20261207130000` est enregistrée comme appliquée.

## E. Déploiement frontend et retour arrière

- Ne fusionner/déployer la PR frontend #311 qu'après les vérifications de la section D.
- Faire un test authentifié avec un compte professeur et un compte administrateur : lecture du référentiel, conservation d'une compétence inactive déjà associée, refus d'une nouvelle affectation inactive, sauvegarde d'une famille.
- Vérifier qu'un compte étudiant ne peut ni lire le catalogue privé ni appeler les RPC d'écriture.
- La migration est additive : elle crée deux tables et des fonctions, sans supprimer ni réécrire les ressources pédagogiques existantes. En cas de problème après application, ne pas supprimer les tables ou associations ; désactiver/retirer le frontend et préparer une migration corrective additive.

## Garde-fous

- Aucun accès de déploiement automatique depuis GitHub Actions.
- Aucun secret de production stocké dans GitHub.
- Aucune donnée de production n'est utilisée par les tests PostgreSQL 16/17.
- Aucune migration hébergée n'a été appliquée au moment de la rédaction.
