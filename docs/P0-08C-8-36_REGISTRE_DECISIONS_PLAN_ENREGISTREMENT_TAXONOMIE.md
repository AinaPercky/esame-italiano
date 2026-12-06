# P0-08C.8.36 — Registre des décisions et plan d'enregistrement de la taxonomie

**Date :** 2026-12-06  
**Dépendance documentaire :** manifeste P0-08C.8.35, PR #298  
**Portée :** conception et préparation uniquement ; aucune écriture Supabase.

## 1. Décision de sécurité

Cette étape ne réalise pas l'enregistrement des niveaux, thèmes ou compétences en production. Elle formalise les choix qui devront être validés avant une éventuelle migration.

- Les champs `level` des quiz et exercices restent inchangés.
- Les tables `pedagogical_resources`, `pedagogical_topics` et leurs relations restent inchangées.
- Aucun INSERT, UPDATE, DELETE, DDL, migration ou RPC d'écriture n'a été exécuté.
- Les 106 ressources et leurs identifiants d'origine sont conservés.
- Les deux paires de quiz au contenu identique restent séparées.
- Les ressources diagnostiques et non classables ne reçoivent pas de niveau artificiel.
- La visibilité des leçons publiées reste soumise à l'affectation de classe ; ce chantier taxonomique ne doit pas élargir leur accès.

## 2. Erratum de comptage — revue grammaticale P0-08C.8.32

La revue grammaticale précédente indiquait 541 questions pour 23 quiz. La requête directe de contrôle sur Supabase, limitée aux quiz de catégorie « Grammaire » dont `level IS NULL`, renvoie **23 quiz et 561 questions**.

Le détail par `skill_code` consigné dans la revue précédente donne lui-même :
- ARTICOLI : 95
- PREPOSIZIONI : 125
- AGGETTIVI_POSSESSIVI : 53
- AGGETTIVI_DIMOSTRATIVI : 10
- PAROLE_INTERROGATIVE : 10
- VERBO_PIACERE : 30
- PRONOMI_DIRETTI_INDIRETTI : 50
- GRAMMATICA : 8
- NULL : 180

La somme est **561**, ce qui confirme l'erreur arithmétique/éditoriale de 20 questions dans le total narratif. Le présent erratum corrige la référence de travail ; il ne modifie aucune donnée métier. La revue d'origine devra être corrigée dans une PR documentaire distincte si son auteur souhaite garder le document source cohérent.

## 3. Registre des décisions à valider

Les décisions ci-dessous sont les points bloquants avant tout enregistrement de taxonomie. Les propositions ne sont pas des valeurs approuvées.

| ID décision | Sujet | Proposition de conception | Validation attendue |
|---|---|---|---|
| D-01 | Niveau CECR des 57 ressources | Utiliser le manifeste #298 comme grille de propositions, ressource par ressource | Valider, ajuster ou refuser chaque niveau |
| D-02 | Ressource diagnostique | Le test `c3e08473-7fe2-473b-a507-6de4b14ae1f6` reste transversal et sans niveau fixe tant que sa fonction de diagnostic n'est pas définie | Confirmer un statut « diagnostic/transversal » distinct d'un niveau CECR |
| D-03 | Culture générale | `72c4d42c-89f1-4aad-8e97-4e5b8681e263` relève de culture/civilisation ; ne pas déduire son niveau des connaissances factuelles | Confirmer le thème et décider si le niveau doit rester NULL / non applicable |
| D-04 | Quiz animaux | `quiz_animaux_01` reste « à déterminer » en raison de son petit échantillon | Demander une revue supplémentaire ou laisser sans niveau |
| D-05 | Ressources multi-compétences | Autoriser un thème principal et plusieurs compétences secondaires reliées à une ressource | Confirmer le modèle plusieurs-à-plusieurs et les règles d'affichage |
| D-06 | Quiz cuisine | Garder cuisine/alimentation comme thème principal ; rattacher compréhension, lexique, impératif et connecteurs comme compétences distinctes selon les items | Confirmer la classification multi-compétences |
| D-07 | Présent progressif et impératif | Ne pas forcer les deux objectifs dans une compétence unique | Confirmer deux compétences liées à la même ressource |
| D-08 | DIRE/FARE/-ISC | Proposer la taxonomie conjugaison plutôt que grammaire générale, sans déplacer automatiquement la catégorie source | Confirmer la reclassification sémantique |
| D-09 | Doublons cuisine | Conserver les deux quiz `707740ef-c7cc-40a1-ae4d-66a059c94b5c` et `quiz_1791818650435_hz6g` | Confirmer que l'équivalence de contenu ne déclenche aucune fusion |
| D-10 | Doublons COD/COI | Conserver les deux quiz `a877b31f-a386-4a84-a135-118a904773fd` et `ebae7928-6fad-459d-bd66-be163e113c9a` | Confirmer que les IDs restent distincts |
| D-11 | Références de classe orphelines | Ne pas réaffecter les anciens quiz cuisine à une classe actuelle sans preuve | Décision séparée après provenance historique |
| D-12 | Codes de compétence | Conserver les codes sources ; les normalisations sont des alias documentés, jamais des remplacements silencieux | Confirmer le dictionnaire de correspondance |
| D-13 | Niveau des leçons | Ne pas réviser les niveaux existants des 7 leçons dans cette phase de revue des 57 ressources | Confirmer que le périmètre reste limité aux quiz/exercices sans niveau |

## 4. Modèle conceptuel cible proposé

Le modèle logique recommandé sépare quatre notions qui ne doivent pas être confondues :

1. **Ressource pédagogique** : identité historique de la leçon, du quiz ou de l'exercice.
2. **Thème** : sujet principal (ex. cuisine, économie, culture italienne, pronoms COD/COI).
3. **Compétence / objectif** : capacité effectivement travaillée (ex. demander l'heure, comprendre une recette, employer le passato prossimo).
4. **Niveau CECR** : niveau linguistique validé, avec possibilité de statut « non déterminé » ou « transversal » sans fabriquer une valeur A1–C2.

### Relations recommandées

- Une ressource possède zéro ou un thème principal, avec possibilité de plusieurs thèmes secondaires si un besoin éditorial le justifie.
- Une ressource peut être liée à plusieurs compétences/objectifs.
- Une compétence peut être associée à plusieurs thèmes.
- Une ressource peut rester sans niveau CECR si les preuves sont insuffisantes ou si elle est diagnostique/transversale.
- Un niveau validé doit être distingué d'une fourchette d'hypothèse issue de la revue.
- L'historique de validation (qui, quand, décision, justification) doit être conservé si le schéma applicatif le permet.

**Point d'architecture :** ne pas supposer que les tables de registre vides peuvent être remplies directement. Avant conception de migration, vérifier leurs colonnes, contraintes, clés, politiques RLS, triggers, vues et usages applicatifs. Le modèle ci-dessus est conceptuel et ne constitue pas un schéma SQL approuvé.

## 5. Plan d'enregistrement proposé — aucune exécution

### Phase A — Validation éditoriale
1. Faire approuver les 57 propositions du manifeste #298.
2. Marquer explicitement les ressources « à déterminer », diagnostiques et culturelles.
3. Valider les thèmes candidats et les compétences secondaires.
4. Résoudre les questions de classification, sans toucher aux ressources d'origine.

### Phase B — Contrat de données
1. Inspecter en lecture seule le schéma réel des tables de registre et relations.
2. Définir les clés stables reliant chaque entrée taxonomique aux IDs sources.
3. Définir les valeurs contrôlées pour CECR (A1 à C2) et les statuts de validation séparés.
4. Définir le modèle multi-compétences, l'ordre principal/secondaire et l'historique.
5. Vérifier RLS, grants, triggers, contraintes uniques et dépendances de l'application.

### Phase C — Plan de migration réversible
1. Écrire une migration versionnée dans le dépôt, sans l'appliquer.
2. Préparer un manifeste d'import avec les 106 IDs source et les décisions humaines approuvées.
3. Ajouter des contrôles anti-duplication et de non-perte des IDs.
4. Définir un rollback qui retire uniquement les lignes de registre créées par cette migration, sans toucher aux tables sources.
5. Faire une revue SQL et sécurité indépendante avant toute application.

### Phase D — Exécution contrôlée (autorisation distincte obligatoire)
1. Sauvegarde vérifiée et restauration testée dans un environnement isolé.
2. Import transactionnel des seuls enregistrements approuvés.
3. Vérification du nombre de ressources, des relations, des IDs, des niveaux et des politiques d'accès.
4. Vérification applicative des filtres professeur/étudiant et des restrictions d'accès par classe.
5. Aucun déploiement en production tant que les tests d'intégration et la revue de sécurité ne sont pas concluants.

## 6. Contrôles d'acceptation à exiger

| Contrôle | Résultat attendu |
|---|---|
| Conservation des IDs sources | 106/106 présents et inchangés |
| Couverture du manifeste | 57 ressources sans niveau recensées |
| Écriture de niveaux | Seulement les ressources explicitement validées |
| Ressources non déterminées | Restent sans niveau ; aucune valeur inventée |
| Doublons | Les quatre IDs des deux paires restent distincts |
| Relations multi-compétences | Pas de perte de compétence principale ni secondaire |
| Accès aux leçons | Une leçon publiée sans affectation n'est pas visible globalement |
| Accès par classe | Seules les classes affectées peuvent accéder à la leçon |
| RLS et API | Pas d'élargissement d'accès anonyme ou étudiant |
| Réversibilité | Rollback limité aux nouvelles données taxonomiques |
| Compatibilité | L'éditeur professeur, la bibliothèque et les vues étudiant restent compatibles |

## 7. Éléments encore non approuvés

- Aucun niveau CECR du manifeste #298 n'est approuvé par ce document.
- Aucun thème candidat n'est définitivement adopté par ce document.
- Aucun statut « non applicable » n'est encore défini dans le modèle existant.
- Aucune structure de table ou migration n'est approuvée.
- Aucun changement de comportement de l'application n'est autorisé par cette étape.

## 8. Prochaine étape

P0-08C.8.37 — Recueillir les décisions pédagogiques sur les points D-01 à D-13, puis effectuer une inspection de schéma strictement en lecture seule pour comparer le modèle conceptuel aux tables existantes. La migration ne sera préparée qu'après validation des décisions et du contrat de données.
