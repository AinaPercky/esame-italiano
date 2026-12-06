# P0-08C.8.22 — Préparation de l’intégrité du registre pédagogique

## Objectif

Préparer les règles de rattachement entre les ressources pédagogiques centrales et les objets existants (leçons, quiz, exercices), sans importer automatiquement les données et sans modifier la base de production.

Cette étape est une analyse et une spécification. Elle ne crée aucune ressource, aucune relation et aucune migration.

## Périmètre et méthode

- Projet Supabase consulté en lecture seule : `italian_exam`.
- Projet : `lkgrthomtxbupquodgwc`.
- Requêtes exécutées : introspection `information_schema`, contraintes et comptages agrégés.
- Aucune requête d’écriture, aucun `INSERT`, `UPDATE`, `DELETE`, DDL ou migration n’a été exécuté.

## État observé en production

| Famille | Nombre | Champs de classement observés |
|---|---:|---|
| Leçons | 7 | `type`, `level`, `status` |
| Quiz | 86 | `category`, `level`, `status`, `class_id`, `class_ids` |
| Exercices | 13 | `category`, `level`, `status` |
| **Total** | **106** | |

### Registre central

Les tables suivantes existent mais sont actuellement vides :

- `pedagogical_resources` : 0 ligne
- `pedagogical_resource_lessons` : 0 ligne
- `pedagogical_resource_quizzes` : 0 ligne
- `pedagogical_resource_exercises` : 0 ligne

Les référentiels associés présentent l’état suivant :

| Référentiel | Nombre de lignes |
|---|---:|
| `pedagogical_languages` | 1 |
| `pedagogical_domains` | 8 |
| `pedagogical_topics` | 0 |
| `pedagogical_difficulties` | 5 |
| `pedagogical_objectives` | 7 |

**Point bloquant :** `pedagogical_resources.topic_id` est obligatoire et participe à une clé étrangère composite vers `pedagogical_topics`. Comme le référentiel des thèmes ne contient actuellement aucune ligne, aucune ressource ne peut être correctement classée dans ce modèle tant que les thèmes de référence ne sont pas définis et validés. Il ne faut pas contourner cette contrainte avec un thème fictif ou une valeur arbitraire.

### Formes des identifiants

- Leçon : `lessons.id` est un UUID.
- Exercice : `exercises.id` est un UUID ; `current_version_id` référence une version d’exercice.
- Quiz : `quizzes.id` est un texte, et non un UUID. Le rattachement d’un quiz doit donc conserver exactement cet identifiant.
- `lessons.quiz_ref` est un champ texte nullable, sans clé étrangère observée vers `quizzes.id`. Il est vide pour les 7 leçons actuelles. Il ne constitue donc pas, à lui seul, une relation fiable ou vérifiée.

### Contraintes des tables de liaison

Les tables de liaison ont des clés étrangères vers les entités correspondantes et empêchent les références orphelines. Toutefois, leurs contraintes uniques actuelles limitent chaque leçon, quiz ou exercice à **un seul** rattachement à une ressource centrale :

- `pedagogical_resource_lessons.lesson_id` est unique ;
- `pedagogical_resource_quizzes.quiz_id` est unique ;
- `pedagogical_resource_exercises.exercise_id` est unique.

Une ressource peut ainsi regrouper plusieurs éléments d’une même famille, mais un élément existant ne peut pas être partagé entre plusieurs ressources via ces tables. Cette cardinalité doit être confirmée par le besoin métier avant toute évolution de schéma ; ne pas supprimer ces contraintes sans décision explicite.

## Classification initiale — à valider pédagogiquement

Les catégories réellement présentes ne sont pas uniformisées en casse ni en vocabulaire. Elles doivent être conservées comme valeurs sources pendant la phase d’inventaire, puis rapprochées d’un référentiel canonique sans réécrire les enregistrements d’origine.

| Famille | Valeurs observées | Remarques |
|---|---|---|
| Leçons | `grammaire`, `fonction`, `vocabulaire` | Types en minuscules |
| Exercices | `Grammaire`, `Conjugaison`, `Vocabulaire` | Catégories avec majuscule |
| Quiz | `Grammaire`, `Conjugaison`, `Vocabulaire`, `Fonctions du langage`, `Thème` | Catégories plus larges |

Les niveaux CECRL sont présents pour les 7 leçons. Certains exercices et quiz ont un niveau `NULL` : ne pas déduire automatiquement A1/A2 depuis leur titre ou leur catégorie. Ils doivent être marqués « niveau à valider ».

## Règles proposées pour les futurs rattachements

1. **Identité immuable :** conserver les identifiants d’origine des leçons, quiz et exercices. Aucun nouvel identifiant ne doit remplacer un identifiant existant.
2. **Typage explicite :** un rattachement doit désigner une famille et une cible existante ; ne jamais comparer ou convertir implicitement UUID et identifiants texte.
3. **Validation de la cible :** vérifier l’existence de la cible avant rattachement ; les suppressions ou changements de statut ne doivent pas laisser de relation orpheline.
4. **Classification obligatoire :** langue, domaine et thème doivent être des références existantes et cohérentes entre elles. Difficulté, objectif et niveau CECRL ne sont renseignés que lorsqu’ils sont justifiés.
5. **Pas d’inférence silencieuse :** un niveau manquant, une catégorie ambiguë ou une relation pédagogique supposée reste « à valider ».
6. **Liens leçon–quiz :** ne pas convertir automatiquement `lessons.quiz_ref` en relation centrale. Vérifier d’abord que le quiz cible existe, qu’il couvre le même objectif et le même contenu, et que la relation est pédagogiquement intentionnelle.
7. **Accès indépendant du catalogue :** le registre ne doit pas élargir les droits d’accès. Pour les leçons publiées, l’affectation à au moins une classe reste obligatoire pour l’accès étudiant ; la publication seule ne rend pas une leçon globalement accessible.
8. **Traçabilité :** chaque rattachement validé devra pouvoir être justifié par une décision pédagogique et être auditable.
9. **Pas de migration de masse :** aucun rattachement ne sera créé à partir d’une simple similarité de titre, de catégorie ou de niveau.

## Contrôles d’intégrité à automatiser lors d’une future implémentation

- Cible inexistante ou famille incorrecte.
- Référence orpheline dans une table de liaison.
- Doublon exact d’un rattachement.
- Plusieurs ressources pour un même élément, selon la cardinalité métier finalement retenue.
- Code de ressource ou identifiant métier dupliqué.
- Référentiel langue/domaine/thème incohérent.
- Niveau CECRL absent ou invalide, sans le compléter automatiquement.
- Relation leçon–quiz invalide, inexistante ou pédagogiquement non confirmée.
- Incompatibilité de statut ou d’accès entre ressource centrale et cible.
- Tentative de rendre accessible une leçon publiée sans affectation à une classe.

## Décisions requises avant toute écriture de données

1. Définir et valider les thèmes pédagogiques nécessaires (le référentiel `pedagogical_topics` est vide).
2. Confirmer si une leçon, un quiz ou un exercice peut appartenir à plusieurs ressources centrales. Le schéma actuel impose un seul rattachement par élément.
3. Valider la taxonomie canonique des catégories et le traitement des niveaux manquants.
4. Confirmer les liens leçon–quiz un par un, sans se fier uniquement à `lessons.quiz_ref`.

## Conclusion

Le schéma de registre est présent, mais il n’est pas encore opérationnel : les quatre tables centrales sont vides et le référentiel de thèmes est vide. Les 106 objets existants ne sont donc pas encore catalogués dans ce registre. La prochaine étape sûre est une matrice de validation pédagogique des ressources et des thèmes, puis seulement une proposition de rattachements. Aucune donnée de production ne doit être créée ou modifiée avant cette validation.
