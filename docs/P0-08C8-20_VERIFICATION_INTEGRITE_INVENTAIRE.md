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
