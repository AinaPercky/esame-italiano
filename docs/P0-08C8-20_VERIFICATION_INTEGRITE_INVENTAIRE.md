# P0-08C.8.20 — Vérification de l'intégrité de l'inventaire pédagogique

**Date de contrôle : 5 décembre 2026.** Contrôle en lecture seule du fichier `docs/p0-08C8-3_FILE_VALIDATION_PEDAGOGIQUE.csv` et des tables propriétaires Supabase de production.

## 1. Résultat du rapprochement des identifiants

Les 106 lignes de l'inventaire ont été rapprochées des identifiants actuellement présents dans les tables propriétaires `quizzes`, `exercises` et `lessons`.

| Module | Lignes inventoriées | Identifiants retrouvés | Identifiants absents |
|---|---:|---:|---:|
| Quiz | 86 | 86 | 0 |
| Exercices | 13 | 13 | 0 |
| Leçons | 7 | 7 | 0 |
| **Total** | **106** | **106** | **0** |

Aucun identifiant source n'est vide ou dupliqué à l'intérieur d'un même module dans le CSV contrôlé.

## 2. Titres identiques à examiner — sans regroupement automatique

Trois situations de titres identiques ont été détectées :

| Titre | Ressources concernées | Observation |
|---|---|---|
| Come descrivere una persona | Leçon (brouillon, A1 existant) ; quiz (clôturé, niveau absent) | Formats différents ; le lien leçon-quiz doit être confirmé par comparaison des objectifs et contenus. |
| La cucina e le ricette | Deux quiz (l'un clôturé, l'autre lancé) | Même titre dans le même module ; vérifier s'il s'agit de doublon, de variante ou de deux évaluations distinctes. |
| Pronomi COD/COI (presente) – Esercizio 3 | Deux quiz en brouillon | Même titre dans le même module ; comparer questions, barème, contenu et historique avant toute décision. |

Ces observations sont des **alertes de revue**, pas des décisions de fusion. Les identifiants, les contenus, les tentatives, les notes, les affectations et les historiques doivent rester indépendants tant qu'un responsable pédagogique n'a pas validé le contraire.

## 3. Règles de traitement conservées

- Ne pas déduire le domaine normalisé à partir de la seule catégorie historique.
- Ne pas attribuer automatiquement un niveau CECRL, une difficulté, un objectif ou une compétence.
- Ne pas créer de famille multi-ressource sur la seule base d'un titre identique.
- Conserver les statuts natifs de chaque module ; ils ne sont pas directement interchangeables.
- Commencer par une famille par ressource, sauf validation explicite d'un objectif commun.
- Toute création ou tout rattachement futur doit passer par les RPC protégées du registre et faire l'objet d'une vérification post-opération.

## 4. Périmètre et impact

- Lecture du CSV du dépôt et requête SQL SELECT de rapprochement uniquement.
- Aucune migration appliquée.
- Aucune ligne créée, modifiée ou supprimée dans Supabase.
- Aucun contenu propriétaire, tentative, note, historique ou affectation modifié.
- Aucun thème, niveau, objectif, domaine ou code de famille attribué.

**Conclusion :** l'inventaire de validation reste exploitable comme base de travail : ses 106 références correspondent aux ressources vivantes de production au moment du contrôle. La prochaine étape métier est la revue par un enseignant des trois cas de titres identiques, puis la validation des thèmes et objectifs avant tout rattachement.


## 5. Comparaison approfondie des deux paires de quiz au titre identique

Une comparaison SQL des tableaux de questions, dans leur ordre d'origine et après retrait du seul champ technique `id` de chaque question, donne les résultats suivants :

| Paire | Questions par quiz | Contenu identique hors IDs techniques ? | Positions différentes |
|---|---:|---|---:|
| La cucina e le ricette | 10 / 10 | Oui | 0 |
| Pronomi COD/COI (presente) – Esercizio 3 | 30 / 30 | Oui | 0 |

Il s'agit donc de deux paires de contenus de questions identiques au moment du contrôle, et non de simples titres similaires. Les identifiants de quiz et les identifiants internes des questions restent distincts.

### État opérationnel observé

| Ressource | Statut | Tentatives | Soumissions | Lancements enregistrés | Affectation |
|---|---|---:|---:|---:|---|
| Cuisine — quiz A | closed | 0 | 0 | 0 | Classe A |
| Cuisine — quiz B | launched | 0 | 0 | 0 | Classe B |
| COD/COI — quiz A | draft | 0 | 0 | 0 | Même classe |
| COD/COI — quiz B | draft | 0 | 0 | 0 | Même classe |

Les deux quiz de cuisine sont associés à des classes différentes et portent des statuts différents. Même si leurs questions sont identiques, il ne faut donc ni supprimer ni remplacer l'un par l'autre sans décision explicite de l'enseignant et vérification des autres dépendances (liens, historiques, publications et éventuelles références externes).

Les deux quiz COD/COI sont des brouillons associés à la même classe, sans tentative, soumission ou lancement enregistré au moment du contrôle. Ils constituent les meilleurs candidats à une revue humaine de doublon, mais leur fusion ou suppression n'est pas autorisée par cet audit. Le maintien de deux IDs indépendants reste la règle jusqu'à décision explicite.

**Précaution :** l'absence de lignes dans les tables de tentatives, soumissions et lancements vérifiées ne prouve pas à elle seule l'absence de toute référence applicative ou historique externe. Aucune opération destructive ne doit en découler.


## 6. Cas « Come descrivere una persona » — comparaison leçon / quiz

### Identifiants et métadonnées

| Élément | Leçon | Quiz |
|---|---|---|
| ID | `ca10fddd-8e69-4125-bd32-ba7b282d7fbf` | `7e89553d-0c46-44ac-9f4d-f39131b4d3fc` |
| Titre | Come descrivere una persona | Come descrivere una persona |
| Niveau | A1 | Champ `level` NULL ; description mentionne A1 |
| Statut | draft | closed |
| Objectif | Décrire taille, corpulence, cheveux, yeux, lunettes et caractère | Description : taille, corpulence, cheveux, yeux, peau, lunettes, vêtements et caractère |
| Durée | 20 min | 8 min |
| Référence croisée | `quiz_ref` NULL | — |

### Compatibilité pédagogique

La leçon comporte 20 blocs : dialogue, cartes de vocabulaire, exemples, 12 étapes de découverte, règles, modules thématiques, formules et récapitulatif.

Les 20 questions du quiz couvrent les éléments centraux travaillés dans la leçon : taille et corpulence, verbes essere/avere/portare, cheveux, yeux, peau, vêtements, lunettes, caractère et accords adjectivaux. Le quiz est donc **pédagogiquement cohérent comme évaluation associée** à cette leçon.

La couverture est toutefois partielle : la leçon contient aussi des contenus plus étendus (présentation/âge, relations familiales, loisirs, humeur, comportement, vêtements et descriptions détaillées) qui ne sont pas tous évalués par ce quiz. Cela ne remet pas en cause l'association ; le quiz fonctionne comme une évaluation courte des acquis essentiels, pas comme un contrôle exhaustif de chaque bloc.

### Dépendances et activité historique — vérification importante

| Dépendance | État observé |
|---|---:|
| Blocs de la leçon | 20 |
| Progressions de la leçon | 2, toutes au statut `started` |
| Affectations via `lesson_class_assignments` | 0 |
| Référence `lessons.quiz_ref` | NULL |
| Lien au registre pédagogique | 0 |
| Soumissions du quiz | 2, toutes `completed` et comptabilisées |
| Tentatives du quiz | 0 |
| Lancements dans `quiz_launches` | 0 |

Les deux soumissions du quiz sont datées du 3 novembre 2026 et associées à la classe **Vianova academy**. Les données étudiantes nominatives n'ont pas été extraites dans ce rapport.

### Conclusion de revue

- **Association pédagogique recommandée : oui**, le quiz évalue les acquis centraux de la leçon.
- **Fusion des ressources : non** : une leçon et un quiz sont deux objets pédagogiques distincts.
- **Rattachement au registre : candidat pertinent**, mais à effectuer uniquement après validation humaine de la classification.
- **Ne pas modifier** `quiz_ref`, les affectations, les statuts, les soumissions ou les progressions dans le cadre de cet audit. Les deux soumissions complétées sont des traces historiques à préserver.
- Le fait que la leçon ait deux progressions démarrées mais aucune affectation enregistrée mérite un audit technique séparé des règles d'accès et de progression ; ce constat n'autorise pas à corriger les lignes directement.

Le rapport reste strictement documentaire : toutes les vérifications de cette section ont été faites en lecture seule.


## 7. Vérification de la cohérence des progressions et des accès

Les deux lignes de `lesson_progress` de la leçon ont des dates `updated_at` du 3 novembre 2026. Elles sont antérieures à la migration de périmètre du 4 décembre 2026 ; elles constituent donc des traces historiques et ne prouvent pas un accès indu après cette migration.

La lecture du code et de la politique RLS a néanmoins révélé un défaut de garde : pour les étudiants, `private.lesson_is_available_to_current_user` renvoyait `true` pour toute leçon sans affectation, sans contrôler son statut. Les politiques INSERT/UPDATE de `lesson_progress` réutilisent cette fonction. Une leçon brouillon non affectée pouvait donc être considérée comme disponible par cette vérification, même si la politique de lecture de `lessons` ne permettait pas d'en lire le contenu.

Le correctif ciblé de la PR **#277** a été fusionné dans `main`. La fonction `private.lesson_is_available_to_current_user` vérifie désormais le statut avant d'autoriser l'accès étudiant ou anonyme :

- Les étudiants et visiteurs anonymes ne peuvent accéder qu'aux leçons au statut `published`.
- Une leçon publiée sans affectation de classe reste accessible globalement.
- Une leçon publiée avec affectations reste accessible uniquement dans le périmètre de classe autorisé.
- Les enseignants et administrateurs conservent la gestion des brouillons dans leur périmètre de droits.
- Une leçon au statut `draft` n'est jamais rendue globalement accessible aux étudiants du seul fait qu'elle n'a pas d'affectation.

Le test PostgreSQL isolé couvre explicitement le brouillon global, les leçons publiées globales, les affectations et les rôles.

- Aucune progression historique n'a été supprimée ou réécrite par ce correctif.
- La PR #277 est fusionnée ; sa migration corrective reste distincte de son intégration dans le dépôt.
- La migration corrective n'a pas été appliquée à Supabase production. Son application nécessite une autorisation distincte et une procédure de déploiement contrôlée.

**État du constat :** défaut corrigé dans le code fusionné ; migration non déployée en production. Le terme « accès global » désigne exclusivement les leçons publiées sans affectation, et jamais l'ensemble des leçons ni les brouillons.
