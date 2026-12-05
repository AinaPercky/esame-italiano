# P0-08C.8.2 — Audit du registre et stratégie de rattachement manuel

**Snapshot de production : 5 décembre 2026.** Audit strictement en lecture seule. Aucun contenu, rattachement, statut, niveau ou historique pédagogique n'a été modifié.

## 1. État du registre après P0-08C.8.1

La chaîne P0-08C.1 à P0-08C.8.1 est enregistrée dans Supabase de production.

| Élément du registre | Total |
|---|---:|
| Thèmes (`pedagogical_topics`) | 0 |
| Familles (`pedagogical_resources`) | 0 |
| Liens quiz/famille | 0 |
| Liens exercice/famille | 0 |
| Liens leçon/famille | 0 |

Les tables de référence des langues et domaines existent. Les huit domaines actifs observés sont : COMPR, CONJ, CULT, EXPR, FONC, GRAM, ORTHO et VOC.

**Constat :** le registre est techniquement déployé, mais il ne contient encore aucune classification métier. P0-08C.8.1 a rendu possible la gestion administrateur des thèmes ; aucun thème initial n'a été créé automatiquement.

## 2. Inventaire des modules propriétaires

Les comptages ont été relus directement dans les tables propriétaires, sans passer par les familles du registre.

| Module | Total | Brouillon | Lancé | Clôturé | Publié |
|---|---:|---:|---:|---:|---:|
| Quiz | 86 | 46 | 7 | 33 | — |
| Exercices | 13 | — | — | — | 13 |
| Leçons | 7 | 6 | — | — | 1 |

Les statuts ne sont pas harmonisés entre modules : ils doivent rester interprétés dans leur contexte natif.

### Niveaux CECRL déjà renseignés

| Module | A1 | A2 | Non renseigné |
|---|---:|---:|---:|
| Quiz | 24 | 11 | 51 |
| Exercices | 6 | 1 | 6 |
| Leçons | 2 | 5 | 0 |

Les niveaux absents ne sont pas imputés. Les valeurs présentes dans les modules propriétaires sont des données existantes, mais leur reprise dans une famille doit rester une opération validée explicitement.

## 3. Écarts et risques constatés

1. Aucun thème ni aucune famille n'existe actuellement dans le registre.
2. Une grande partie des quiz et presque la moitié des exercices n'ont pas de niveau CECRL renseigné.
3. Les catégories historiques (`Grammaire`, `Conjugaison`, `Vocabulaire`, etc.) ne constituent pas à elles seules une validation du domaine normalisé.
4. Un titre similaire ne prouve pas que deux ressources ont le même objectif pédagogique.
5. Une même série apparente peut contenir des brouillons, des ressources publiées ou des variantes dont le contenu doit être comparé avant tout regroupement.
6. Les modules restent propriétaires de leurs contenus, tentatives, notes et affectations de classes. Le registre ne doit pas devenir une source alternative de ces données.

## 4. Règles de rattachement manuel

Pour chaque ressource candidate, l'enseignant ou l'administrateur pédagogique doit confirmer :

- le domaine normalisé ;
- le thème précis, dans la langue concernée ;
- le code de famille permanent et unique ;
- le niveau CECRL, uniquement s'il est pédagogiquement confirmé ;
- la difficulté D1–D5, indépendamment du CECRL ;
- l'objectif pédagogique ;
- les associations éventuelles avec d'autres quiz, exercices ou leçons.

Aucune famille ne doit être créée sur la base du seul titre, de la catégorie historique, du nom de série ou du niveau supposé.

**Règle par défaut : une famille par ressource.** Un regroupement multi-format ou multi-ressource exige une validation explicite de l'objectif commun. Les codes ne sont jamais réutilisés et ne changent plus après création.

Les champs de compétence (`competency`, `skill_code`) et les catégories d'erreur restent facultatifs et ne sont pas inférés. Les catégories d'erreur ne sont enregistrées que si elles ont été validées par un enseignant.

## 5. Séquence proposée pour la suite

1. Valider et créer le premier référentiel de thèmes utiles (langue + domaine + code + libellé) depuis l'interface administrateur.
2. Constituer une file de ressources à examiner, avec leur ID source, leur titre, leur statut, leur niveau existant et leur module propriétaire.
3. Faire valider les thèmes et codes de famille par un enseignant avant toute création de famille.
4. Créer les familles et rattacher les ressources par les RPC protégées du registre.
5. Vérifier les compteurs de liaison et l'accès par rôle/classe après chaque lot.
6. Contrôler que les IDs, contenus, tentatives, notes, historiques et affectations des modules propriétaires sont inchangés.

## 6. Périmètre de cette étape

- Aucun backfill n'a été exécuté.
- Aucune famille ni aucun thème n'a été créé.
- Aucune migration supplémentaire n'est requise pour cet audit.
- Aucune donnée métier n'a été modifiée.
- Ce document constitue un état de référence et une procédure de validation, pas une autorisation de classifier automatiquement les ressources.

**Prochaine étape fonctionnelle :** préparer la première file de validation pédagogique, sans écrire en base, puis faire confirmer les thèmes et familles avant tout rattachement.
