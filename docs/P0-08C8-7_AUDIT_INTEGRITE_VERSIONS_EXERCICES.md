# P0-08C.8.7 — Audit du chemin de résolution des versions d'exercices

**Date :** 5 décembre 2026  
**Sources :** code de `src/services/exerciseService.ts`, migrations de création/publication des exercices et requêtes de lecture seule sur Supabase production.  
**Impact :** aucun changement de code applicatif ou de données dans cette étape.

## 1. Inventaire global de cohérence

Lecture de la table `public.exercises` :

| Statut | Nombre de ressources | `current_version_id` NULL |
|---|---:|---:|
| published | 13 | 1 |

La seule ressource publiée dont la version courante est absente est :

- ID : `2ba04396-9cb7-4349-b8a8-943c44c43282`
- Titre : `Pronomi COD e COI – Esercizio 02: riconoscere e scegliere (A1)`
- Version historique v1 disponible : `a0cf6f2d-5f84-4831-85b3-a4a913fb81d1`
- 15 questions dans cette version.

L'anomalie est donc isolée dans l'inventaire actuel des exercices publiés, mais elle concerne une ressource annoncée comme publiée.

## 2. Comportement du code existant

### 2.1 Chargement professeur

Dans `src/services/exerciseService.ts`, `listTeacherExercises()` charge :

- `exercises.current_version_id`
- la relation `exercise_versions!exercises_current_version_fk`
- les questions depuis `version?.content?.questions || []`.

Si la version courante est absente, le service affiche une liste de questions vide pour cette ressource, même si une version historique existe.

### 2.2 Démarrage étudiant

La migration `20261113000000_exercises_module.sql` définit le démarrage étudiant en sélectionnant la version avec :

`select * into v_version from public.exercise_versions where id = v_exercise.current_version_id;`

Si le pointeur est NULL, aucune version n'est trouvée et la fonction lève « Version de l’exercice introuvable. ».

Le démarrage d'une tentative étudiante sur cet exercice publié échoue donc avec le chemin RPC actuel, même si la v1 historique existe.

### 2.3 Publication

La fonction `publish_exercise` vérifie explicitement que `current_version_id` n'est pas NULL et que la version correspondante existe. Le flux normal de publication ne devrait donc pas produire un exercice publié sans version courante.

### 2.4 Enregistrement d'une définition

La fonction `save_exercise_definition` crée une nouvelle ligne dans `exercise_versions`, puis met à jour `exercises.current_version_id` vers la nouvelle version. Le chemin normal de sauvegarde rétablit donc le pointeur.

## 3. Hypothèse de cause — non confirmée

La base présente une version historique v1, un statut `published` et un pointeur courant NULL. Le code normal de sauvegarde/publication exige ou définit un pointeur.

L'anomalie peut provenir d'une création/importation hors du flux normal, d'une opération partielle ou d'un changement historique. Les éléments disponibles ne permettent pas de choisir entre ces causes.

Il ne faut pas déduire qu'une migration a supprimé le pointeur sans preuve dans l'historique des migrations ou les journaux d'opérations.

## 4. Correction recommandée, non exécutée

La réparation la moins intrusive serait de vérifier puis, après autorisation, de remettre `current_version_id` sur l'ID de la v1 existante, à condition de confirmer :

1. que la v1 est bien la version qui devait être publiée ;
2. que son contenu est celui attendu par l'enseignant ;
3. que le rattachement de classes existant est cohérent ;
4. qu'aucune autre version plus récente ou décision de retrait n'existe.

Cette correction ne doit ni créer de nouvelle version, ni modifier la v1, ni toucher aux tentatives et notes. Elle ne doit pas être exécutée automatiquement.

## 5. Décision de sécurité

- 13 exercices publiés inventoriés.
- 1 exercice publié sans pointeur de version courante.
- La version historique v1 de cet exercice existe et contient 15 questions.
- Le flux étudiant actuel dépend du pointeur et ne récupère pas automatiquement une version historique.
- Aucun autre exercice publié avec pointeur NULL n'a été observé lors de cet audit.
- Aucune modification de production n'a été réalisée.

**Étape suivante proposée :** faire valider explicitement la remise en référence de la v1 de l'exercice 02. Après validation, appliquer uniquement cette correction ciblée, puis vérifier le démarrage étudiant et le chargement professeur. Les autres ressources COD/COI restent en attente de validation pédagogique.
