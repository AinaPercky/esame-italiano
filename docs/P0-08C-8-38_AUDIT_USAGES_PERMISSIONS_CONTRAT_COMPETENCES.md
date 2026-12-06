# P0-08C.8.38 — Audit des usages applicatifs et contrat de permissions

**Date :** 2026-12-06  
**Projet :** PerckyLingua — `AinaPercky/esame-italiano`  
**Supabase :** `italian_exam`  
**Décision confirmée :** un thème principal par ressource, plusieurs compétences secondaires ; référentiel de compétences réutilisable.  
**Portée :** audit statique GitHub + inspection Supabase en lecture seule. Aucun changement de données ou de schéma.

## 1. Synthèse

Le registre pédagogique est déjà intégré à l'application par une vue React, un service TypeScript et quatre RPC de lecture/écriture métier. Le modèle multi-compétences n'est pas encore représenté dans le contrat frontend ni dans les RPC.

L'intégration future devra être additive :
- garder `topic_id` comme thème principal ;
- garder `objective_code` pour l'objectif pédagogique générique (Reconnaître, Appliquer, Produire, etc.) ;
- ajouter une relation dédiée compétences ↔ ressources ;
- exposer les compétences par RPC contrôlées, jamais par lecture directe des tables ;
- étendre le service TypeScript, le formulaire professeur, les cartes et les filtres de catalogue sans modifier le sens des champs existants.

## 2. Parcours applicatif observé

### Frontend

Fichiers identifiés :
- `src/views/PedagogicalRegistryView.tsx` : vue de gestion du registre.
- `src/services/pedagogicalRegistryService.ts` : types, parsing des réponses et appels RPC.
- `src/App.tsx` : importe et monte `PedagogicalRegistryView`.

Le formulaire actuel permet :
- titre, langue, domaine, un thème obligatoire ;
- un niveau CECR, une difficulté et un objectif générique ;
- statut de registre ;
- plusieurs quiz, exercices et leçons liés ;
- plusieurs tags éditoriaux.

Il ne comporte pas de sélecteur de compétences, n'affiche pas de compétences sur les cartes et ne filtre pas le catalogue par compétence.

Le service TypeScript ne définit aucun type `RegistryCompetency`, aucun champ `competencies` dans `RegistryFamily` / `RegistryEditorOptions`, et aucun paramètre de compétences dans `SaveRegistryFamilyInput`. Le parser rejette de fait toute intégration qui ne serait pas ajoutée explicitement au contrat.

### Service RPC actuel

Le service appelle :
- `get_pedagogical_resource_catalog` pour la liste paginée et filtrée ;
- `get_pedagogical_registry_options` pour les options du formulaire ;
- `admin_save_pedagogical_topic` pour la gestion des thèmes ;
- `save_pedagogical_resource` pour créer ou modifier une famille.

Les options actuellement retournées comprennent langues, domaines, thèmes, difficultés, objectifs et tags. Le catalogue expose le thème et les tags, mais pas une collection typée de compétences.

## 3. Autorisations et permissions constatées

### Tables

Les requêtes directes sur `information_schema.role_table_grants` ne retournent aucun privilège de table pour `anon` ou `authenticated` sur les tables `pedagogical_%`. Les droits de table sont accordés à `service_role`. Les tables du registre ont RLS activé.

C'est cohérent avec le modèle retenu : le navigateur ne lit ni n'écrit directement les tables de registre. Les données passent par les RPC contrôlées.

### RPC de registre

Vérification effective des droits et attributs :
- `get_pedagogical_resource_catalog` : EXECUTE par authenticated, pas par anon ; SECURITY DEFINER ; search_path vide.
- `get_pedagogical_registry_options` : EXECUTE par authenticated, pas par anon ; SECURITY DEFINER ; search_path vide.
- `save_pedagogical_resource` : EXECUTE par authenticated, pas par anon ; SECURITY DEFINER ; search_path vide.
- `admin_save_pedagogical_topic` : EXECUTE par authenticated, pas par anon ; SECURITY DEFINER ; search_path vide.
- `next_pedagogical_resource_code` : EXECUTE non accordé à anon/authenticated ; SECURITY INVOKER.

Les RPC de sauvegarde vérifient l'identité, le rôle admin/professeur et le périmètre de classes des ressources liées. La fonction de catalogue distingue personnels et étudiants et applique les fonctions d'accès natives des quiz, exercices et leçons.

### Fonctions de visibilité

`private.can_manage_pedagogical_resource` exige un administrateur ou un professeur autorisé à gérer toutes les ressources liées. Un professeur ne peut pas gérer une famille vide.  
`private.can_view_pedagogical_resource` n'expose aux étudiants que les familles actives ayant au moins une ressource source accessible selon les règles natives du module.

La visibilité d'une leçon passe par `private.lesson_is_available_to_current_user`. Elle ne doit jamais être remplacée par une règle générique « publiée = visible » : une leçon sans affectation ne doit pas devenir globale.

### RLS et avertissements advisor

- Les tables de référence et tags ont RLS activé et aucune politique SELECT directe ; elles ne sont pas accordées aux rôles navigateur. C'est cohérent avec les RPC comme seuls points d'accès.
- Les tables de ressources et liaisons ont des politiques SELECT ciblées utilisant `private.can_view_pedagogical_resource`.
- Les RPC publiques SECURITY DEFINER sont signalées par les advisors parce qu'elles sont exécutables par authenticated. Pour les quatre RPC de registre, anon n'a pas EXECUTE, search_path est fixé à vide et les fonctions de sauvegarde contrôlent explicitement auth.uid()/rôle/périmètre. Cet avertissement générique ne prouve donc pas à lui seul une faille ; il faut maintenir ces gardes et vérifier chaque nouvelle fonction.
- Les advisors remontent aussi d'autres alertes globales du projet (notamment fonctions SECURITY DEFINER et protection contre mots de passe compromis désactivée). Elles sont hors du périmètre de cette PR et ne sont pas corrigées ici.

### Trigger

Un seul trigger métier est recensé sur les tables `pedagogical_%` : `pedagogical_resources_code_immutable`, qui empêche la modification du code de ressource. Aucune dépendance trigger spécifique à une compétence n'existe encore.

## 4. Points de vigilance sur la sauvegarde actuelle

`save_pedagogical_resource` est une RPC SECURITY DEFINER qui :
- valide les rôles et le périmètre de toutes les ressources liées ;
- vérifie les doublons dans les tableaux de liaisons ;
- lorsqu'un tableau `p_links` est fourni, remplace atomiquement les associations quiz/exercices/leçons de cette famille ;
- lorsqu'un tableau `p_tag_slugs` est fourni, remplace les tags associés ;
- préserve les associations si les paramètres de liens/tags sont NULL lors d'une mise à jour.

Cette sémantique de remplacement complet doit être conservée et clairement documentée dans l'interface de service. La future sauvegarde des compétences devra être atomique avec la famille, et ne devra jamais effacer les liaisons de ressources ou les tags par omission d'un champ.

Les tables sources (quiz, exercices, leçons, tentatives, corrections, historiques) ne sont pas mises à jour par cette RPC.

## 5. Contrat technique recommandé pour les compétences

### Tables conceptuelles

`pedagogical_competencies` :
- `id` UUID PK ;
- `code` stable et unique ;
- `label` ;
- `description` ;
- `domain_code` nullable ou contrôlé selon la taxonomie ;
- `is_active` ;
- horodatages.

`pedagogical_resource_competencies` :
- `resource_id` FK → registre ;
- `competency_id` FK → référentiel ;
- `position` entier pour l'ordre d'affichage ;
- `created_at` ;
- PK composée (`resource_id`, `competency_id`) ;
- FK `ON DELETE RESTRICT`.

Le thème principal reste dans `pedagogical_resources.topic_id`. Les compétences sont secondaires et plusieurs-à-plusieurs. Aucun rôle « compétence principale » n'est requis pour respecter la décision validée.

### Contrat TypeScript à ajouter

- `RegistryCompetencyOption { id, code, label, description?, domain_code? }`
- `RegistryCompetency { id, code, label, position }`
- `RegistryFamily.competencies: RegistryCompetency[]`
- `RegistryEditorOptions.competencies: RegistryCompetencyOption[]`
- `SaveRegistryFamilyInput.competencyIds: string[]`

Le parser doit valider les identifiants et libellés, accepter une liste vide et refuser les entrées mal formées. Le tri d'affichage doit être stable par `position`, puis libellé/code.

### RPC à étendre ou ajouter

1. `get_pedagogical_registry_options` : inclure uniquement les compétences actives, pour les personnels autorisés.
2. `get_pedagogical_resource_catalog` : retourner les compétences liées pour chaque famille et ajouter un filtre `competency` (code ou ID stable).
3. `save_pedagogical_resource` : ajouter un paramètre explicite `p_competency_ids` avec sémantique documentée. Pour éviter de casser les clients existants, préférer une nouvelle signature versionnée ou une RPC v2 plutôt que de modifier silencieusement la signature surchargée.
4. La sauvegarde des compétences doit être transactionnelle avec les métadonnées de famille, vérifier l'accès à la ressource, vérifier que chaque compétence est active, refuser les IDs dupliqués et remplacer uniquement les associations de compétences lorsque le paramètre est explicitement fourni.
5. Toute RPC SECURITY DEFINER doit avoir `SET search_path = ''`, vérifier `auth.uid()`, le rôle autorisé et le périmètre de classes. EXECUTE doit être révoqué de PUBLIC et anon et accordé uniquement aux rôles nécessaires.
6. Aucune table de compétences ne doit recevoir de privilège direct de lecture/écriture pour anon/authenticated ; accès par RPC seulement, avec RLS activé.

## 6. Séquence d'intégration sans rupture

1. Créer les tables de compétences et la relation dans une migration additive uniquement après revue et autorisation.
2. Ajouter tests SQL : RLS, GRANTs, exécution RPC, compétence inactive, doublons, rôle étudiant, professeur hors classe, administrateur.
3. Ajouter les nouveaux champs TypeScript avec compatibilité temporaire des réponses anciennes.
4. Ajouter le sélecteur multiple dans l'éditeur professeur, avec recherche et ordre stable.
5. Ajouter l'affichage sur les cartes et un filtre compétence dans le catalogue.
6. Vérifier que les filtres existants thème, domaine, CECR, difficulté, objectif, format, classe et statut continuent de fonctionner.
7. Tester la visibilité étudiant, les leçons sans affectation, les ressources liées à plusieurs classes et l'éditeur sur mobile/tablette.
8. Ne peupler les compétences des ressources qu'après validation pédagogique humaine des associations.
9. Déployer seulement après CI, tests d'intégration et revue sécurité concluants.

## 7. Tests et contrôles déjà présents à préserver

Les migrations et tests existants couvrent :
- schéma du registre et immutabilité du code ;
- restrictions d'accès direct aux tables ;
- lecture du catalogue selon le périmètre ;
- options des référentiels réservées aux personnels ;
- sauvegarde atomique et conservation des associations lors des mises à jour avec paramètres NULL ;
- règles d'accès par classe pour quiz, exercices et leçons.

La migration des affectations de classe des leçons impose une affectation pour l'accès étudiant. Les nouvelles relations de compétences ne doivent pas modifier cette règle.

## 8. Décisions de sécurité / non-objectifs

- Aucun changement de schéma n'a été appliqué.
- Aucun droit ou aucune politique RLS n'a été modifié.
- Aucune donnée pédagogique source n'a été modifiée.
- Aucune migration de production n'a été exécutée.
- Aucun niveau CECR ou thème n'a été attribué.
- Aucun quiz ou exercice n'a été fusionné ou supprimé.

Les alertes générales Supabase Security Advisor doivent être suivies dans un chantier séparé, après analyse individuelle. Cette étape ne modifie pas les RPC existantes qui servent les examens ou les tentatives.

## 9. Prochaine étape

P0-08C.8.39 — Concevoir le contrat détaillé de la migration additive et les tests SQL/TypeScript pour les compétences, puis les soumettre en PR documentaire. Ne pas appliquer la migration en production sans autorisation explicite distincte.
