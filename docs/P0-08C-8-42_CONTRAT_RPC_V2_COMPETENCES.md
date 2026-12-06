# P0-08C.8.42 — Contrat stabilisé de la RPC v2 des compétences

## 1. Références vérifiées

La RPC actuelle est `public.save_pedagogical_resource(uuid,text,text,text,uuid,text,text,text,text,jsonb,text[])`.

Son contrat documenté et son implémentation confirment :
- `p_links = NULL` conserve les associations quiz/exercices/leçons lors d'une mise à jour ;
- `p_tag_slugs = NULL` conserve les tags ;
- les listes explicites remplacent les associations correspondantes ;
- la fonction contrôle l'identité, le rôle administrateur/professeur et le périmètre des ressources ;
- un professeur doit rattacher au moins une ressource qu'il peut gérer ;
- les lignes sources et historiques ne sont pas modifiées ;
- la fonction est `SECURITY DEFINER`, avec `SET search_path = ''`, et EXECUTE réservé à `authenticated`.

Le client TypeScript actuel appelle cette RPC et envoie les paramètres `p_links` et `p_tag_slugs`. La nouvelle fonctionnalité ne doit pas changer ce contrat existant.

## 2. Décision d'architecture

Créer une fonction distincte :

`public.save_pedagogical_resource_v2(..., p_links jsonb DEFAULT NULL, p_tag_slugs text[] DEFAULT NULL, p_competency_ids uuid[] DEFAULT NULL)`

La signature complète reprend, dans le même ordre, tous les paramètres de la RPC actuelle et ajoute uniquement `p_competency_ids uuid[] DEFAULT NULL` en dernier. Le nom v2 évite tout risque d'ambiguïté de surcharge PostgREST et ne remplace pas la fonction existante.

La v2 délègue la sauvegarde des métadonnées, liens et tags à la RPC actuelle, puis traite les compétences dans la même transaction PostgreSQL. Si une validation ou une insertion de compétence échoue, l'exception annule également l'appel imbriqué : aucune modification partielle ne persiste.

## 3. Sémantique du paramètre

| Valeur | Signification |
|---|---|
| Paramètre omis / `NULL` | Ne pas modifier les associations de compétences |
| `ARRAY[]::uuid[]` | Retirer toutes les compétences de la famille |
| Tableau UUID non vide | Remplacer toutes les compétences par cette liste |

Règles :
- les doublons sont rejetés explicitement ;
- les UUID NULL sont rejetés ;
- les compétences inexistantes sont rejetées ;
- les compétences inactives ne peuvent pas être nouvellement associées ;
- une compétence déjà associée mais ensuite désactivée reste conservée lors d'un appel où le paramètre est NULL ;
- un remplacement explicite doit contenir uniquement des compétences actives ;
- la liste est normalisée en ordre déterministe avant insertion ; la valeur `position` est attribuée de 1 à N dans l'ordre de la liste reçue ;
- le même identifiant ne peut apparaître qu'une fois par famille.

Aucune compétence n'est automatiquement attribuée lors de la création. Une création avec `NULL` ou `[]` est valide pour un administrateur. Les contraintes de création et de ressources minimales pour les professeurs restent celles de la RPC actuelle.

## 4. Séquence transactionnelle

La future implémentation doit respecter cet ordre :

1. Refuser immédiatement `auth.uid() IS NULL`.
2. Valider la forme de la liste fournie (absence de NULL et unicité).
3. Vérifier que l'appelant est administrateur ou professeur via les rôles serveur existants ; ne jamais utiliser `user_metadata` pour une décision d'autorisation.
4. Appeler `public.save_pedagogical_resource` avec les paramètres originaux inchangés.
5. Si `p_competency_ids IS NULL`, retourner l'ID obtenu sans toucher à la table de liaison.
6. Pour une liste explicite, vérifier les compétences existantes et actives, verrouiller les lignes du référentiel pendant la transaction (par exemple `FOR SHARE`) et rejeter si le nombre trouvé diffère du nombre fourni.
7. Vérifier de nouveau le droit de gérer la famille retournée avec `private.can_manage_pedagogical_resource(v_id)`. Cette fonction constitue le contrôle serveur du périmètre de toutes les ressources liées.
8. Supprimer uniquement les lignes de `pedagogical_resource_competencies` pour `v_id`.
9. Insérer les associations explicites avec une position stable.
10. Retourner l'ID de famille.

L'étape 7 est une défense supplémentaire : la RPC actuelle a déjà contrôlé les ressources, mais la nouvelle relation ne doit pas créer un chemin de contournement. L'administrateur conserve la portée globale. Le professeur ne peut pas gérer une famille hors de ses classes. L'étudiant est refusé par la RPC actuelle.

## 5. Pseudo-SQL normatif

Le SQL ci-dessous est une spécification de logique, pas une migration prête à appliquer. Les noms de colonnes définitifs de la table de compétences doivent être alignés sur la migration candidate.

```sql
-- Signature : reprendre les 11 paramètres de save_pedagogical_resource,
-- puis ajouter p_competency_ids uuid[] DEFAULT NULL.
-- SECURITY DEFINER, SET search_path = '' uniquement après revue de sécurité.

IF auth.uid() IS NULL THEN
  RAISE EXCEPTION 'Authentification requise.' USING ERRCODE = '42501';
END IF;

IF p_competency_ids IS NOT NULL THEN
  IF array_position(p_competency_ids, NULL) IS NOT NULL THEN
    RAISE EXCEPTION 'Identifiant de compétence invalide.' USING ERRCODE = '22023';
  END IF;

  IF cardinality(p_competency_ids) <>
     (SELECT count(DISTINCT x) FROM unnest(p_competency_ids) AS x) THEN
    RAISE EXCEPTION 'Une compétence ne peut être fournie plusieurs fois.'
      USING ERRCODE = '22023';
  END IF;
END IF;

v_id := public.save_pedagogical_resource(
  p_resource_id, p_title, p_language_code, p_domain_code, p_topic_id,
  p_cefr_level, p_difficulty_code, p_objective_code, p_status,
  p_links, p_tag_slugs
);

IF p_competency_ids IS NOT NULL THEN
  IF NOT private.can_manage_pedagogical_resource(v_id) THEN
    RAISE EXCEPTION 'Famille hors du périmètre autorisé.'
      USING ERRCODE = '42501';
  END IF;

  -- Verrouiller/valider les compétences actives avant de remplacer les liens.
  -- Comparer le nombre de lignes distinctes trouvées au cardinal de l'array.
  -- Puis DELETE uniquement WHERE resource_id = v_id dans la table de liaison.
  -- Enfin INSERT (resource_id, competency_id, position) avec position 1..N.
END IF;

RETURN v_id;
```

La version finale devra inclure les noms de tables/colonnes confirmés, les commentaires, les ACL et les tests de privilèges. Ne pas copier ce pseudo-SQL directement en migration.

## 6. Sécurité et privilèges

- RLS activée sur le référentiel et la relation.
- Aucun droit direct `SELECT/INSERT/UPDATE/DELETE` pour `anon` ou `authenticated` sur les tables ; accès via RPC filtrées.
- La fonction publique v2 doit révoquer EXECUTE de `PUBLIC` et `anon`, puis accorder uniquement à `authenticated` (qui est contrôlé dans le corps).
- Le contrôle métier ne repose pas sur `GRANT EXECUTE TO authenticated` seul.
- Si `SECURITY DEFINER` est retenu, la fonction doit avoir `SET search_path = ''`, qualifier les objets, vérifier `auth.uid()` et déléguer à des fonctions métier existantes avec leurs propres contrôles. Ne pas ajouter de privilèges superflus.
- Examiner si `SECURITY INVOKER` est techniquement possible sans donner des droits directs sur les tables ; ne pas choisir `SECURITY DEFINER` uniquement pour contourner une erreur de permissions.
- Aucun usage de `raw_user_meta_data` ou `user_metadata` pour déterminer les rôles.
- Les tables de sources, soumissions, tentatives, réponses, notes et historiques ne sont jamais modifiées.

## 7. Contrat de retour et compatibilité frontend

La v2 retourne le même UUID que la RPC actuelle. Le service TypeScript doit appeler explicitement `save_pedagogical_resource_v2` seulement après déploiement coordonné de la migration et du client.

Type d'entrée proposé :

```ts
interface SaveRegistryFamilyInput {
  // Champs actuels inchangés
  resourceId?: string | null;
  // ...
  competencyIds?: string[] | null;
}
```

Convention du service :
- propriété `competencyIds` absente ou `undefined` : envoyer `p_competency_ids: null` (préserver) ;
- propriété explicitement égale à `null` : envoyer NULL (préserver) ;
- propriété égale à `[]` : envoyer un tableau UUID vide (vider) ;
- tableau non vide : envoyer les UUID sélectionnés.

Pour éviter toute perte silencieuse, ne jamais initialiser automatiquement `competencyIds` à `[]` dans les formulaires de modification chargés depuis une ancienne réponse RPC. Le formulaire doit distinguer « non chargé/non modifié » et « liste explicitement vidée ».

Les anciennes RPC et anciens clients restent fonctionnels. Le basculement frontend doit être fait dans une PR distincte, après que la migration additive et les tests CI ont réussi.

## 8. Matrice de tests d'intégration obligatoire

| Cas | Résultat attendu |
|---|---|
| Admin, création, NULL | Création selon contrat actuel ; aucune association compétence |
| Admin, création, liste valide | Famille et associations créées atomiquement |
| Professeur, famille de ses classes, liste valide | Autorisé |
| Professeur, ressource hors périmètre | Refus total, aucun changement |
| Étudiant | Refus |
| Appel sans utilisateur | Refus |
| Liste NULL en update | Associations compétences conservées |
| Liste vide en update | Associations compétences seules effacées |
| Liste valide en update | Remplacement compétences uniquement |
| UUID répété ou NULL | Rejet |
| UUID inconnu ou inactif | Rejet |
| Échec d'insertion association | Rollback de toute la transaction |
| Liaisons quiz/exercice/leçon avant/après | Identiques |
| Tags avant/après | Identiques |
| Thème, objectif, CECR, code ressource | Aucun changement implicite |
| Sources et historiques | Identiques |
| Leçon publiée sans classe | Toujours non accessible aux étudiants |
| Leçon affectée à une classe | Accessible uniquement selon la règle native |

Ajouter également des tests d'ACL : `anon` n'exécute pas la RPC ; `authenticated` peut l'appeler mais les étudiants sont rejetés par le contrôle métier ; vérifier l'absence de privilège EXECUTE hérité de PUBLIC.

## 9. Conditions avant implémentation

1. Migration candidate de tables et contraintes validée.
2. Choix final de la table et des colonnes confirmé.
3. Revue de la stratégie SECURITY DEFINER/INVOKER et des fonctions privées appelées.
4. Tests SQL d'intégration exécutés dans PostgreSQL 16 jetable.
5. Tests TypeScript sur omission vs tableau vide.
6. CI verte et logs consultables.
7. Vérification qu'aucun secret ou URL de base de production n'est utilisé par le workflow.

## 10. État

- Contrat RPC v2 : spécifié.
- Migration Supabase : non créée/non appliquée.
- Fonction v2 : non créée.
- Client frontend : inchangé.
- Tests d'intégration : cas spécifiés, pas encore exécutés.
- Supabase production : aucune écriture.
- Fusion : aucune.
