# P0-08C.2 — Conception des accès du registre pédagogique

## Statut

Conception et audit statique uniquement. Cette étape ne crée aucune politique RLS, ne change aucun rôle, ne touche aucune base hébergée et ne donne aucun accès au navigateur. La PR P0-08C.1 a été fusionnée après validation de ses tests PostgreSQL isolés.

## 1. État actuel vérifié dans les migrations

### Identité enseignant

Les helpers existants ne constituent pas encore un modèle générique de rôles professeur/administrateur :

- `public.quiz_is_teacher()` (migration `20261110000000_fix_quiz_presence_teacher_authorization.sql`) vérifie `auth.uid() IS NOT NULL` et compare l'e-mail JWT à `ainapercky@gmail.com`.
- `public.exercise_is_teacher()` (migration `20261113000000_exercises_module.sql`) utilise le même e-mail fixe dans une fonction `SECURITY DEFINER`, avec `search_path = public, auth`.
- `public.class_enrollment_is_teacher()` (migration `20261113130000_multi_class_enrollments.sql`) utilise le même e-mail fixe, en `SECURITY INVOKER`.
- Les politiques de leçons réutilisent `class_enrollment_is_teacher()`.

**Conséquence :** réutiliser ces helpers protège aujourd'hui l'accès du compte enseignant historique, mais ne prouve pas qu'un futur professeur ou administrateur est autorisé. P0-08C.2 ne doit donc ni créer un nouveau helper qui élargit les droits, ni considérer le seul rôle d'interface comme une preuve d'autorisation.

### Contrat de rôles du frontend

Le fichier `src/services/authService.ts` confirme également que le type `AuthUser` ne déclare que `admin` et `student`. La connexion Supabase classe le compte propriétaire en `admin` à partir de son adresse e-mail ; les autres comptes sont résolus comme étudiants via le profil étudiant. La fonction `canManageLessons()` mentionne une valeur `teacher` comme extension future, mais le flux d'authentification consulté ne crée pas de session de rôle `teacher`.

**Conséquence :** le frontend actuel ne fournit pas encore de preuve d'un rôle professeur distinct. La règle « administrateur et professeur » validée pour le backend central ne peut pas être supposée déjà implémentée dans PerckyLingua. Le contrat cible doit être aligné entre le backend central, les claims/permissions serveur et le frontend avant d'accorder des droits de publication au registre.

### Identité étudiant et affectations

- Les modules quiz/exercice s'appuient sur un identifiant étudiant résolu à partir de l'e-mail JWT et du profil `students`.
- Les leçons utilisent `class_enrollments` (statut actif) et gardent une compatibilité avec `students.class_id`.
- Les exercices sont visibles à l'étudiant si publiés et affectés à une de ses classes selon la politique actuelle.
- Les leçons publiées sans affectation restent accessibles globalement ; lorsqu'elles sont affectées, le helper `private.lesson_is_available_to_current_user(uuid)` vérifie l'inscription de l'étudiant ou son ancien `students.class_id`.
- Les quiz ont leurs propres règles d'accès et de classe (`class_id` et `class_ids`). Elles ne doivent pas être remplacées par une simple règle de publication.

### Protection des fonctions

Les migrations existantes présentent des fonctions `SECURITY DEFINER` avec des réglages de `search_path) hétérogènes. Le registre ne doit pas ajouter de fonctions privilégiées sans :
- `SET search_path = ''` et qualification complète des objets ;
- vérification explicite de `auth.uid()` et de l'identité/du périmètre ;
- révocation des droits `PUBLIC` par défaut ;
- octroi minimal à `authenticated` ou `service_role` selon le besoin ;
- tests négatifs anonymes, étudiant non affecté, professeur non autorisé et administrateur.

## 2. État de la nouvelle couche (P0-08C.1)

- Les tables du registre ont RLS activée.
- Les droits `PUBLIC`, `anon` et `authenticated` sont révoqués sur les tables du registre.
- Les opérations de service sont réservées à `service_role`.
- Les anciennes tables `quizzes`, `exercises`, `lessons`, leurs affectations et leurs politiques n'ont pas été modifiées.
- Les tables de liaison utilisent des FK vers les vrais identifiants des ressources et `ON DELETE RESTRICT).
- Une ressource concrète ne peut être rattachée qu'à une seule famille via les contraintes `UNIQUE` des tables de liaison.

Ce verrouillage est volontaire : aucun client web ne doit pouvoir découvrir des brouillons ou des ressources d'autres classes avant que les règles de visibilité transversales soient démontrées.

## 3. Matrice d'accès cible — à implémenter séparément

| Acteur | Familles | Métadonnées | Liaison vers ressource |
|---|---|---|---|
| Anonyme | Uniquement famille dont au moins une ressource est réellement publique | Métadonnées strictement publiques | Jamais d'accès indirect à un brouillon |
| Étudiant authentifié | Famille visible si au moins une ressource liée est accessible par les politiques natives du module | Seulement champs autorisés de cette famille | Pas d'accès aux ressources non affectées |
| Professeur autorisé | Familles et ressources relevant de son périmètre d'enseignement | Lecture/gestion selon droits validés | Affectations contrôlées |
| Administrateur autorisé | Gestion globale selon rôle vérifié côté serveur | Gestion globale | Gestion globale auditée |
| `service_role` | Accès technique serveur uniquement | Accès technique serveur uniquement | Accès technique serveur uniquement |

Le statut de la famille (`draft`, `active`, `archived`) ne remplace jamais le statut ni les règles de visibilité d'une ressource concrète. Une famille `active` ne doit pas rendre publique une ressource brouillon, privée ou affectée à une autre classe.

## 4. Conception RLS recommandée

1. Créer une fonction privée de lecture qui calcule la visibilité d'une famille en évaluant chaque lien avec les règles d'accès du module concerné, sans renvoyer les données pédagogiques privées.
2. Pour un quiz, vérifier la politique d'accès quiz existante, y compris `class_id` et `class_ids`; ne pas se limiter à `status`.
3. Pour un exercice, vérifier publication et affectation réelle à la classe active de l'étudiant.
4. Pour une leçon, respecter la politique publiée existante, les affectations multiples et la compatibilité historique.
5. Éviter la récursion RLS : si une fonction `SECURITY DEFINER` est nécessaire pour l'agrégation, la limiter à une fonction privée, `search_path = ''`, qualification complète, contrôle explicite du rôle et de l'utilisateur, privilèges minimaux, tests dédiés.
6. Ne jamais retourner les objets JSON des questions ou les contenus d'exercices via le registre. Le registre expose des métadonnées ; les modules existants restent propriétaires de leur contenu et de leurs RPC.
7. Ajouter des politiques de gestion séparées pour création, mise à jour, publication et archivage. La publication doit respecter la règle validée : administrateur et professeur, après vérification du contrat réel de rôles. Ne pas assimiler automatiquement tout compte authentifié à un professeur.
8. Ajouter une pagination et des filtres côté serveur dans une étape ultérieure ; ne pas exposer les compteurs de brouillons ni les statistiques privées.

## 5. Cas de tests obligatoires avant toute ouverture

- Anonyme : famille contenant seulement un quiz non publié → invisible.
- Anonyme : famille contenant une leçon publiée sans affectation → visibilité conforme à la politique actuelle de leçon.
- Étudiant A : ressource liée à sa classe → visible.
- Étudiant A : ressource affectée uniquement à la classe B → invisible, même si la famille contient une autre ressource accessible.
- Étudiant A : famille mixte avec une ressource accessible et une ressource privée → seules les métadonnées autorisées de la famille sont visibles ; aucune donnée de la ressource privée ne fuit.
- Étudiant sans profil approuvé ou sans inscription active → aucune visibilité étudiant supplémentaire.
- Professeur non autorisé → aucune écriture ni publication.
- Professeur autorisé et administrateur autorisé → opérations conformes aux permissions validées.
- Client `anon` et `authenticated` → impossible d'écrire directement dans les tables de liaison ou les compteurs.
- Suppression d'une ressource liée → bloquée par FK restrictive, sans cascade sur les historiques.

## 6. Points qui restent à établir avant la migration RLS

Les migrations historiques consultées ne démontrent pas encore un contrat partagé et fiable pour les rôles génériques `professeur` et `administrateur`. Avant d'écrire les politiques, il faut confirmer :
- la source d'autorité des rôles (claim JWT signé, table de profils/permissions ou autre mécanisme serveur) ;
- la règle de périmètre d'un professeur (toutes les classes ou uniquement classes attribuées) ;
- si les familles peuvent être créées/éditées par tous les professeurs ou seulement leurs auteurs ;
- si les familles archivées restent visibles en lecture aux professeurs.

**Décision conservatrice proposée :** garder les tables du registre inaccessibles aux rôles navigateur tant que ces quatre points ne sont pas prouvés par le code et les tests. Ne pas contourner le verrouillage avec une clé `service_role` dans le frontend.

## 7. Hors périmètre

- Aucune migration appliquée à Supabase.
- Aucune modification de production.
- Aucun élargissement des helpers d'authentification historiques.
- Aucune attribution automatique de niveau CECRL, compétence ou catégories d'erreurs.
- Aucun changement aux quiz, exercices, leçons, tentatives, réponses, notes, classes ou historiques.
