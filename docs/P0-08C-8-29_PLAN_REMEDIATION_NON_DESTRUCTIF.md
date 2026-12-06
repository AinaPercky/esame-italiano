# P0-08C.8.29 — Plan de remédiation non destructif du catalogue pédagogique

Date : 2026-12-06  
Périmètre : audit documentaire et proposition de plan. Aucune écriture sur Supabase.

## 1. Garde-fous

- Ne supprimer, fusionner, renommer ou réaffecter aucune ressource pendant cette phase.
- Ne pas modifier les identifiants sources (UUID ou IDs métier).
- Ne pas déduire un niveau CECRL depuis le seul titre, la catégorie, le statut ou une difficulté supposée.
- Ne pas modifier les statuts draft/closed/launched/published dans le cadre de la taxonomie.
- Ne pas appliquer de migration ni insérer de données dans les tables du registre pédagogique avant validation du modèle, des affectations et des règles d'accès.
- Toute correction ultérieure doit être préparée, revue, sauvegardée et vérifiée sur un environnement isolé avant toute opération de production explicitement autorisée.

## 2. État de référence

Inventaire précédemment établi : 7 leçons, 86 quiz et 13 exercices, soit 106 ressources.

- 102 ressources ont une affectation thématique provisoire.
- 1 quiz nécessite une revue manuelle de thème.
- 1 test de niveau est transversal et ne doit pas être forcé dans un thème disciplinaire.
- 2 tests techniques sont exclus du catalogue pédagogique.
- 57 ressources n'ont pas de niveau CECRL renseigné : 51 quiz et 6 exercices.
- Les tables de registre `pedagogical_topics`, `pedagogical_resources` et les tables de liaison étaient vides lors des audits précédents.

Le champ `classes.archived_at` existe. La recherche des deux identifiants de classes orphelins et des lignes archivées n'a retourné aucun résultat.

## 3. Lots de remédiation proposés

### Lot A — Qualité pédagogique du contenu (priorité haute)

1. Revoir le quiz `23eed9b9-e041-4e1d-94d2-0a798837a1ad`, « Verbi A2 – Tempi misti Esercizio 1 » : 3 questions de type verb-fill, 15 phrases, avec 10 verbes attendus absents des banques correspondantes selon l'audit précédent.
2. Préparer une correction de contenu et des tests de validation des banques de verbes. Ne pas modifier le quiz publié ou ses versions sans validation.
3. Revoir les cas ambigus déjà identifiés :
   - `d56e3211-9d87-4585-a993-d7433458bf7e`, « Una scuola per maghi » : thème candidat spécifique `VOC_SCOLASTICO_FANTASTICO`.
   - `ca10fddd-8e69-4125-bd32-ba7b282d7fbf`, « Come descrivere una persona » : le thème vocabulaire semble plus fidèle à l'objectif que l'ancienne catégorie fonction.

### Lot B — Niveaux CECRL manquants (priorité haute)

1. Construire une grille de revue pour les 57 ressources sans niveau.
2. Examiner les consignes, les formes grammaticales, le lexique, la longueur et la complexité des tâches.
3. Faire valider chaque niveau par un responsable pédagogique.
4. Conserver `NULL` tant qu'aucune preuve suffisante ne justifie un niveau.

L'inventaire nominatif des 57 ressources a été extrait en lecture seule pendant l'étape. Il comprend notamment des séries de quiz sur le présent, essere/avere, passato prossimo, COD/COI, les prépositions, le vocabulaire et la culture.

### Lot C — Doublons de contenu (priorité moyenne)

Deux paires ont été confirmées comme ayant des tableaux de questions identiques après neutralisation des identifiants internes des questions :

- Cuisine : `707740ef-c7cc-40a1-ae4d-66a059c94b5c` et `quiz_1791818650435_hz6g`.
- COD/COI : `a877b31f-a386-4a84-a135-118a904773fd` et `ebae7928-6fad-459d-bd66-be163e113c9a`.

Aucune référence d'activité étudiante n'a été trouvée dans les tables auditées. Cela ne prouve pas qu'une suppression ou fusion est sans risque. Les quatre IDs doivent être conservés. Une éventuelle déduplication devra d'abord comparer les paramètres complets, les classes, les permissions, les historiques externes et les usages applicatifs.

### Lot D — Références de classes orphelines (priorité moyenne)

Deux quiz de cuisine contiennent les anciens `class_id` suivants :

- `3045429f-2910-4cb0-be3b-8da27b446661`
- `da9e261a-4158-4de4-946a-1a913ae7474a`

Aucune classe correspondante ni classe archivée n'a été retrouvée. Les noms des anciennes classes et la raison de l'orphelinat restent inconnus. Ne pas remplacer ces valeurs par une classe actuelle et ne pas les effacer sans source historique vérifiable.

### Lot E — Taxonomie et registre pédagogique (après validation)

1. Valider les 21 thèmes candidats et examiner l'ajout éventuel de `VOC_SCOLASTICO_FANTASTICO` (22e thème candidat).
2. Valider les domaines, codes, libellés, langues et règles d'évolution des thèmes.
3. Valider les 102 affectations provisoires et les cas spéciaux.
4. Définir une procédure de publication et de synchronisation du registre.
5. Seulement après validation, préparer une migration additive, testée hors production, qui ne modifie pas les ressources sources et ne supprime aucune donnée.

## 4. Ordre d'exécution recommandé

| Ordre | Lot | Livrable attendu | Condition de passage |
|---|---|---|---|
| 1 | A — contenu | Rapport de correction et tests | Revue pédagogique |
| 2 | B — CECRL | Grille des 57 ressources | Niveau justifié pour chaque ressource |
| 3 | C — doublons | Matrice de décision par paire | Dépendances et risques vérifiés |
| 4 | D — classes | Décision documentée sur les références orphelines | Source historique ou maintien explicite |
| 5 | E — taxonomie | Référentiel final validé | Validation des thèmes et affectations |
| 6 | E — intégration | Plan de migration additive et tests isolés | Autorisation explicite avant toute écriture en production |

## 5. Limites et précautions

- Les affectations thématiques actuelles sont provisoires et reposent en partie sur les titres et métadonnées, pas sur une lecture exhaustive de chaque contenu.
- L'absence de références dans les tables d'activité inspectées ne garantit pas l'absence de dépendances dans des exports, journaux, intégrations ou systèmes externes.
- Les ressources sources restent la référence ; le registre pédagogique doit être une couche de catalogage, pas une raison de réécrire les contenus existants.
- Les règles d'accès aux leçons publiées doivent rester compatibles avec l'affectation explicite aux classes : aucune leçon publiée sans affectation ne doit devenir globalement accessible.

## 6. Décision pour cette étape

Plan proposé uniquement. Aucune donnée Supabase n'a été modifiée. Aucun niveau CECRL n'a été inventé. Aucun doublon ni identifiant orphelin n'a été supprimé ou réaffecté.
