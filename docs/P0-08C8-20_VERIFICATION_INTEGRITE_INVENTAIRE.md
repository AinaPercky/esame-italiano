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
