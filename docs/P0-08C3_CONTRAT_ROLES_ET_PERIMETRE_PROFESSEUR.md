# P0-08C.3 — Contrat de rôles et périmètre professeur par classe

## Statut

Conception validée à partir des décisions produit. Cette PR ne modifie ni le code applicatif, ni le schéma SQL, ni Supabase. Elle prépare une implémentation additive et testable. Les tables du registre pédagogique restent verrouillées tant que la couche d'autorisation n'est pas déployée et vérifiée.

## 1. Décisions fonctionnelles

- **Administrateur** : accès global à toutes les classes et ressources.
- **Professeur** : accès de gestion uniquement aux classes qui lui sont explicitement affectées.
- **Étudiant** : accès selon ses inscriptions actives et les règles natives de chaque module.
- Un professeur ne peut ni s'affecter lui-même à une classe, ni affecter un autre professeur.
- La création, l'archivage et la suppression logique des classes restent réservés à l'administrateur.
- Une ressource multi-classes ne peut être créée, modifiée, publiée ou affectée par un professeur que si **toutes** les classes ciblées lui sont affectées.
- Le retrait d'une affectation professeur-classe révoque immédiatement les droits de gestion sur cette classe. Il ne supprime aucune ressource, tentative, note ni historique.
- Être créateur/auteur d'une ressource ne donne pas de droit de contournement sur une classe.
- La visibilité étudiant reste indépendante des droits professeur et continue de dépendre des politiques natives quiz, exercices et leçons.

## 2. Source d'autorité recommandée

Utiliser une autorité persistée côté serveur dans PostgreSQL, plutôt qu'un rôle transmis par le navigateur ou un champ user_metadata modifiable par l'utilisateur.

### Tables cibles

1. private.user_roles
   - user_id UUID PRIMARY KEY REFERENCES auth.users(id)
   - role TEXT CHECK (role IN ('admin','teacher'))
   - granted_by UUID REFERENCES auth.users(id)
   - created_at TIMESTAMPTZ
   - écriture réservée à l'administrateur via une opération serveur contrôlée.

2. private.teacher_class_assignments
   - teacher_user_id UUID REFERENCES auth.users(id) ON DELETE RESTRICT
   - class_id UUID REFERENCES public.classes(id) ON DELETE RESTRICT
   - assigned_by UUID REFERENCES auth.users(id)
   - assigned_at TIMESTAMPTZ
   - revoked_at TIMESTAMPTZ NULL
   - clé/contrainte empêchant plusieurs affectations actives identiques.
   - aucun droit d'écriture direct pour un professeur.

Les tables et fonctions privées ne doivent pas être exposées via le schéma API public. Les politiques et fonctions publiques ne renvoient que le résultat minimal nécessaire.

### Vérification

- L'identité est toujours auth.uid(), jamais un identifiant fourni librement par le client.
- Les rôles et affectations sont lus depuis les tables privées à chaque opération autorisée.
- Fonctions d'autorisation étroites, SECURITY DEFINER uniquement si nécessaire, SET search_path = '', noms de tables entièrement qualifiés, contrôle explicite de auth.uid(), privilèges EXECUTE minimaux.
- Aucun secret service_role dans le frontend.
- Le frontend reçoit un contexte d'affichage via une RPC dédiée, mais ce contexte ne remplace jamais les contrôles RLS/RPC.

## 3. Compatibilité du compte administrateur historique

Le compte actuellement identifié par ainapercky@gmail.com doit rester administrateur pendant la transition.

- Conserver l'accès existant pendant la migration progressive.
- Introduire une attribution explicite du rôle admin au compte Supabase Auth historique.
- Le fallback par e-mail ne doit être conservé que temporairement, côté serveur, avec une date/condition de retrait documentée.
- Ne jamais accorder le rôle à partir de user_metadata, du localStorage ou d'un état React.
- Les anciens JWT restent compatibles pendant la transition contrôlée ; le rôle effectif demeure vérifié par la base. Une fois l'attribution explicite vérifiée, le fallback historique pourra être retiré dans une PR dédiée.

## 4. Règles de périmètre par module

| Opération | Administrateur | Professeur affecté à la classe | Professeur non affecté |
|---|---|---|---|
| Lire/administrer une classe | Toutes | Classes affectées | Refus |
| Créer/modifier une ressource sans classe | Oui | Brouillon personnel, sans accès à une classe | Brouillon personnel uniquement |
| Affecter une ressource à une classe | Toutes | Seulement ses classes | Refus |
| Ressource ciblant plusieurs classes | Toutes | Seulement si toutes sont affectées | Refus |
| Publier dans une classe | Toutes | Seulement ses classes | Refus |
| Voir résultats/tentatives de la classe | Toutes | Seulement ses classes | Refus |
| Gérer les inscriptions d'étudiants | Toutes | Seulement ses classes | Refus |
| Affecter/révoquer un professeur | Oui | Non | Non |
| Créer/archiver une classe | Oui | Non | Non |

Un professeur peut préparer un brouillon sans classe. Dès qu'une opération rattache ce brouillon à une ou plusieurs classes, le contrôle d'affectation est obligatoire. Le droit d'accès aux tentatives et résultats est calculé depuis la classe de la ressource et/ou de la session concernée, pas depuis le seul rôle teacher.

## 5. Points techniques à corriger

L'audit actuel montre que les helpers quiz_is_teacher(), exercise_is_teacher() et class_enrollment_is_teacher() autorisent globalement le compte identifié par e-mail fixe. Les politiques de gestion associées sont donc globales pour ce compte et ne permettent pas encore de limiter plusieurs professeurs par classe.

La mise en œuvre devra remplacer ces vérifications globales par deux niveaux distincts :

- is_admin() : rôle administrateur global.
- is_teacher_of_class(class_id) : professeur affecté à la classe ciblée.

Les politiques sur quiz, exercices, leçons, affectations, résultats et sessions devront vérifier le bon niveau. Les opérations portant sur plusieurs classes doivent vérifier chaque classe, sans accepter une simple correspondance partielle.

Les fonctions RPC de sauvegarde/publication doivent refaire le contrôle dans la transaction, même si le frontend a déjà filtré les classes disponibles.

## 6. Contrat frontend

Étendre AuthUser.role à 'admin' | 'teacher' | 'student', mais ne jamais traiter cette propriété comme une autorisation serveur.

Après restauration de session :
- obtenir le rôle effectif via une RPC sécurisée ;
- pour un professeur, obtenir uniquement la liste de ses classes affectées ;
- pour un étudiant, conserver le profil étudiant et ses inscriptions ;
- déconnecter ou rafraîchir le contexte si le rôle/les affectations sont révoqués.

Les composants et menus peuvent masquer les actions hors périmètre pour l'UX, mais les RPC et RLS doivent refuser les mêmes actions côté serveur.

## 7. Tests PostgreSQL obligatoires avant ouverture

1. Administrateur : lecture/écriture dans deux classes et une classe sans affectation.
2. Professeur A affecté à la classe A : accès autorisé à A.
3. Professeur A non affecté à B : lecture, création, modification, publication et résultats refusés pour B.
4. Professeur A affecté à A et B : opération multi-classes A+B autorisée.
5. Professeur A affecté à A seulement : opération multi-classes A+B entièrement refusée (pas de mise à jour partielle).
6. Professeur ne peut pas créer ou modifier sa propre affectation.
7. Professeur ne peut pas attribuer un rôle admin ni teacher à un autre compte.
8. Révocation d'une affectation : les requêtes suivantes vers la classe sont refusées, sans supprimer l'historique.
9. Étudiant A ne voit pas les ressources ni résultats de B.
10. Les tentatives, notes, réponses, historiques et inscriptions existants sont inchangés.
11. Un faux user_metadata.role='admin' ou 'teacher' ne confère aucun droit.
12. Un ancien JWT sans claim de rôle continue d'être traité selon la source d'autorité serveur et la compatibilité transitoire.
13. Tests anonymes et privilèges : aucun accès aux tables privées, aucun accès direct au registre.

Les tests doivent s'exécuter gratuitement dans GitHub Actions avec PostgreSQL éphémère, sans branche Supabase payante.

## 8. Découpage d'implémentation proposé

- **P0-08C.4** : migration additive des rôles et affectations + fonctions d'autorisation, tests isolés PostgreSQL.
- **P0-08C.5** : adaptation des politiques et RPC quiz/exercices/leçons/classes/résultats, tests anti-fuite interclasse.
- **P0-08C.6** : résolution du rôle et des classes dans authService.ts, adaptation des interfaces et filtres.
- **P0-08C.7** : ouverture minimale du registre pédagogique aux rôles authentifiés, après vérification des politiques natives des ressources.

Chaque étape est une PR séparée. Aucune migration ne sera appliquée à Supabase production sans autorisation explicite distincte.

## 9. Hors périmètre

- Pas de suppression ou fusion de comptes.
- Pas de modification des inscriptions étudiants.
- Pas de réattribution automatique des classes existantes.
- Pas de changement de données pédagogiques ou de niveaux CECRL.
- Pas de migration de production dans cette PR.
