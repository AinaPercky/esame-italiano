# P0-08C.8.29 — Plan de remédiation non destructif du catalogue pédagogique

Date : 2026-12-06  
Périmètre : audit documentaire et planification uniquement.  
Environnement de référence : Supabase production `italian_exam`.

## 1. Règles de sécurité

- Aucune écriture SQL en production pendant cette étape.
- Aucune suppression, fusion ou réaffectation de quiz, exercice, leçon, tentative ou progression.
- Conserver les identifiants source exacts, y compris les identifiants texte et UUID.
- Ne jamais déduire un niveau CEFR à partir du seul titre, statut ou niveau de difficulté.
- Toute correction future devra être traçable, réversible et précédée d'une sauvegarde/export vérifié.
- Les propositions de taxonomie ne deviennent pas des données de référence avant validation pédagogique.

## 2. État de référence

Inventaire : 106 ressources (7 leçons, 86 quiz, 13 exercices).

- 102 ressources ont une affectation thématique provisoire.
- 1 ressource nécessite une revue manuelle.
- 1 test de niveau est transversal et diagnostique.
- 2 tests techniques sont exclus du catalogue pédagogique.
- 57 ressources n'ont pas de niveau CEFR renseigné (51 quiz, 6 exercices).
- Deux paires de quiz ont un contenu dupliqué confirmé après comparaison des questions hors identifiants internes :
  - Cuisine : `707740ef-c7cc-40a1-ae4d-66a059c94b5c` et `quiz_1791818650435_hz6g`.
  - COD/COI : `a877b31f-a386-4a84-a135-118a904773fd` et `ebae7928-6fad-459d-bd66-be163e113c9a`.
- Le quiz `23eed9b9-e041-4e1d-94d2-0a798837a1ad` présente une incohérence entre les verbes attendus et les banques de verbes (10 verbes attendus non retrouvés).
- Les deux quiz de cuisine ont des références de classes orphelines. Aucune activité élève ni référence dans les tables examinées n'a été trouvée ; l'origine des classes n'a pas pu être établie.
- `VOC_SCOLASTICO_FANTASTICO` est une proposition issue de l'analyse de « Una scuola per maghi », pas encore un thème validé.

## 3. Plan priorisé

### P0 — Valider avant toute modification

1. Faire valider la taxonomie candidate par un responsable pédagogique : domaines, thèmes, frontières et thème spécialisé `VOC_SCOLASTICO_FANTASTICO`.
2. Examiner les 57 niveaux CEFR manquants à partir du contenu intégral et des objectifs pédagogiques ; conserver « à déterminer » tant que la preuve est insuffisante.
3. Corriger pédagogiquement le quiz des tempi misti : comparer chaque réponse attendue à la banque réellement présentée, puis valider un jeu de questions corrigé.
4. Confirmer que les deux paires de doublons sont interchangeables pour les enseignants, notamment leurs affectations, statuts et historiques. La similitude de contenu ne justifie pas une fusion automatique.
5. Pour les références de classes orphelines, rechercher une preuve dans les exports historiques ou sauvegardes disponibles avant toute décision.

### P1 — Préparer une remédiation contrôlée

1. Produire un manifeste avec une ligne par ressource : ID source, champ concerné, valeur actuelle, valeur proposée, justification, preuve, validateur et statut.
2. Séparer les actions : métadonnées CEFR, classification thématique, correction de contenu, doublons et références de classes orphelines.
3. Pour les doublons, privilégier la conservation des deux enregistrements. Si un remplacement est validé, documenter la ressource canonique et préserver les liens/historiques.
4. Pour les références orphelines, ne pas remplacer `class_id` par une classe actuelle sur simple ressemblance de nom.

### P2 — Implémenter ultérieurement, après approbation distincte

1. Définir une migration versionnée et testée sur un environnement isolé.
2. Vérifier contraintes FK, cardinalités, unicité, politiques RLS, accès professeur/étudiant et effets sur les applications clientes.
3. Prévoir un plan de rollback et une vérification avant/après par comptages et échantillons d'IDs.
4. N'appliquer en production qu'après revue du diff, validation CI, sauvegarde vérifiée et autorisation explicite.
5. Garantir qu'une ressource publiée sans classe assignée ne soit jamais accessible globalement ; seuls les étudiants des classes assignées doivent la voir.

## 4. Critères d'acceptation

- Les 106 IDs sources restent présents et inchangés.
- Aucune progression, tentative, soumission ou évaluation n'est perdue.
- Chaque niveau CEFR renseigné possède une justification pédagogique vérifiable.
- Chaque ressource cataloguée possède un domaine et un thème validés, ou un statut explicite de revue/exclusion.
- Aucun doublon n'est supprimé ou fusionné automatiquement.
- Les accès étudiants restent limités aux classes assignées.
- Les contrôles CI et les tests d'accès passent avant tout déploiement.

## 5. Ordre recommandé

1. Revue pédagogique des 57 niveaux CEFR manquants.
2. Correction du quiz « Verbi A2 – Tempi misti Esercizio 1 » dans une copie de travail.
3. Validation de la taxonomie candidate, y compris le thème de vocabulaire scolaire fantastique.
4. Manifeste des doublons et références orphelines, sans suppression.
5. Conception du schéma cible et tests isolés après validation des données.

## 6. Limites

Les conclusions s'appuient sur les inventaires et vérifications documentés dans P0-08C.8.22 à P0-08C.8.28. Elles ne constituent pas une autorisation de modifier les données. L'origine des anciennes références de classes reste inconnue faute de trace historique retrouvée.
