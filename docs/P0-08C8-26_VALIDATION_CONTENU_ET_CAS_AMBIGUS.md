# P0-08C.8.26 — Validation du contenu pédagogique et des cas ambigus

**Statut :** audit documentaire terminé — propositions à valider, aucune écriture en production  
**Date :** 6 décembre 2026  
**Base contrôlée :** Supabase production, lecture seule  
**Périmètre :** cas ambigus de la matrice P0-08C.8.25, doublons apparents et ressources composites

## 1. Résumé

La vérification de la matrice P0-08C.8.25 a confirmé :
- 106 ressources distinctes dans Supabase : 7 leçons, 86 quiz et 13 exercices ;
- les 106 identifiants sont présents dans la matrice ou dans sa section des cas séparés ;
- 102 ressources sont affectées provisoirement à 21 thèmes ;
- 1 ressource reste à examiner manuellement, 1 est un diagnostic transversal et 2 sont des tests techniques exclus ;
- les niveaux CECRL des 102 ressources affectées correspondent à la base ; 57 ressources au total n'ont pas de niveau.

Les vérifications de contenu ci-dessous résolvent plusieurs cas ambigus et mettent en évidence deux anomalies de données à traiter séparément.

## 2. Validation des cas ambigus

| Ressource | Constat sur le contenu | Conclusion proposée |
|---|---|---|
| `QUIZ:d56e3211-9d87-4585-a993-d7433458bf7e` — Una scuola per maghi | 10 questions, toutes associées au code `LESSICO_SCOLASTICO_FANTASTICO` ; vocabulaire de l'école et de la magie | Le classement manuel est résolu : proposer un thème candidat `VOC_SCOLASTICO_FANTASTICO` (vocabulaire scolaire et fantastique), à ajouter à la taxonomie candidate |
| `QUIZ:c3e08473-7fe2-473b-a507-6de4b14ae1f6` — Test di livello A2 per principianti | 40 questions ; les 40 ont un `skill_code` NULL ; l'objet est un test de niveau et non un entraînement sur une notion unique | Conserver comme diagnostic transversal, hors des thèmes disciplinaires ; compléter ultérieurement les compétences/skill codes si nécessaire |
| `QUIZ:c9ba77ab-2d17-43fe-bc58-0f3ec04a185a` — Che ore sono? | 10 questions ; les premières évaluent la formulation et la lecture de l'heure (`ORARIO`) | `EXPR_ORA` confirmé |
| `QUIZ:72c4d42c-89f1-4aad-8e97-4e5b8681e263` — Cultura generale: L'Italia | 5 questions portant notamment sur la capitale, les mers et les monuments italiens ; code `CULTURA_ITALIANA` | `CULT_ITALIA` confirmé |
| `QUIZ:7e89553d-0c46-44ac-9f4d-f39131b4d3fc` — Come descrivere una persona | 20 questions ; compétence et code `LESSICO_DESCRIZIONE_PERSONE` | `VOC_DESCRIZIONE_PERSONA` confirmé |
| `LECON:ca10fddd-8e69-4125-bd32-ba7b282d7fbf` — Come descrivere una persona | Objectif : décrire taille, corpulence, cheveux, yeux, lunettes et caractère ; catégorie historique `fonction` | Le thème VOC est plus représentatif que la catégorie historique ; conserver l'identifiant et le type source |
| Trois quiz sur `piacere` | Les questions portent sur `piace/piacciono`, l'accord avec la chose appréciée et les constructions avec infinitif ; le quiz de base utilise `VERBO_PIACERE` | `GRAM_PIACERE` confirmé |

## 3. Doublons de contenu vérifiés

Deux paires qui partageaient déjà leur titre ont été comparées sur l'intégralité du tableau JSON des questions, en ignorant uniquement l'identifiant interne de chaque question.

### 3.1 Cuisine

- `QUIZ:707740ef-c7cc-40a1-ae4d-66a059c94b5c`
- `QUIZ:quiz_1791818650435_hz6g`

Résultat : les tableaux de questions sont identiques après retrait du champ `id` de chaque question.

### 3.2 COD/COI — exercice 3

- `QUIZ:a877b31f-a386-4a84-a135-118a904773fd`
- `QUIZ:ebae7928-6fad-459d-bd66-be163e113c9a`

Résultat : les tableaux de questions sont identiques après retrait du champ `id` de chaque question.

### Traitement recommandé

- Ne supprimer et ne fusionner aucun enregistrement à cette étape.
- Préserver les deux identifiants de chaque paire.
- Avant toute décision de déduplication, vérifier les références (classes, tentatives, résultats, historiques, liens éventuels) et définir une stratégie de conservation.
- Ne pas confondre doublon de contenu et doublon d'identifiant : les IDs des deux enregistrements restent distincts.

## 4. Anomalie de contenu — quiz A2 sur les temps mixtes

Ressource : `QUIZ:23eed9b9-e041-4e1d-94d2-0a798837a1ad` — **Verbi A2 – Tempi misti Esercizio 1**.

- 3 questions de type `verbes_trous`, soit 15 phrases.
- Contrôle automatisé : 10 verbes attendus dans les phrases ne sont pas présents dans la banque de verbes de leur série.
- Le rattachement thématique à `CONJ_TEMPI_MISTI` reste cohérent.
- La cohérence interne de l'exercice n'est pas validée : les banques et les verbes attendus doivent être réconciliés avant de considérer ce quiz comme prêt à l'usage.

Cette anomalie est un sujet de correction de contenu distinct de la taxonomie. Aucun correctif n'a été appliqué à la base.

## 5. Structure des leçons

Les 7 leçons possèdent des blocs dans `lesson_blocks`. Le nombre de blocs varie de 6 à 20 selon la leçon ; les types observés comprennent notamment dialogue, discovery, example_list, formula, recap, rule_cards, rules_table, vocab_cards et warning.

Cette vérification confirme la présence d'une structure pédagogique exploitable, mais ne constitue pas une validation ligne par ligne de tous les textes et exercices contenus dans les blocs.

## 6. Conséquences pour la taxonomie candidate

1. Conserver les 21 thèmes proposés dans P0-08C.8.24 et les 102 affectations provisoires de P0-08C.8.25.
2. Ajouter à la liste des thèmes candidats `VOC_SCOLASTICO_FANTASTICO`, sous réserve de validation professorale.
3. Maintenir le test A2 comme diagnostic transversal et non comme ressource de grammaire mono-thème.
4. Confirmer les thèmes `EXPR_ORA`, `CULT_ITALIA`, `VOC_DESCRIZIONE_PERSONA` et `GRAM_PIACERE`.
5. Conserver les deux paires de doublons avec leurs IDs tant que l'audit des références et des historiques n'est pas achevé.

Le nombre de thèmes candidats passerait donc de 21 à 22 si le thème scolaire/fantastique est validé. Il ne faut pas modifier rétroactivement les 102 affectations sans intégrer formellement cette décision.

## 7. Vérifications CI et PR précédent

- PR #283 : ouvert, brouillon, non fusionné.
- Les workflows observés sur son commit sont terminés avec succès : Phase B RLS CI, Written exams CI et Student performance RPC CI.
- Ces succès ne valent pas validation pédagogique ni autorisation de fusion.

## 8. Sécurité et limites

- Toutes les requêtes Supabase utilisées dans cette étape sont des SELECT.
- Aucun INSERT, UPDATE, DELETE, DDL ou migration n'a été exécuté.
- Aucun ID, niveau, statut, contenu, résultat étudiant ou lien de classe n'a été modifié.
- Les identifiants d'origine sont préservés, y compris les IDs de quiz qui ne sont pas des UUID.

## 9. Étapes suivantes recommandées

1. Faire valider le thème candidat `VOC_SCOLASTICO_FANTASTICO`.
2. Auditer les références et les historiques des deux paires de quiz identiques avant de proposer une stratégie de déduplication.
3. Préparer un correctif isolé pour les banques de verbes du quiz A2, avec comparaison avant/après et tests, sans toucher aux tentatives ou résultats.
4. Reprendre ensuite la conception du registre pédagogique et du plan d'intégration ; toute écriture en production nécessitera une approbation explicite distincte.
