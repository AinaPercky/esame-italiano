# P0-06.6 — Revue des quiz brouillons et nomenclature des ressources

Date de l'audit : 4 décembre 2026. Analyse en lecture seule de Supabase.

## 1. Périmètre et sécurité

Les 14 quiz au statut `draft` dont le champ `level` est vide ont été examinés à partir des questions disponibles. Le titre seul n'a jamais servi de preuve.

**Aucune donnée Supabase n'a été modifiée.** Les propositions ci-dessous nécessitent une validation pédagogique. Aucun changement n'a été apporté aux questions, réponses, points, statuts, tentatives, scores ou affectations.

## 2. Synthèse des 14 brouillons

| Quiz | ID | Questions | Niveau proposé | Confiance | Motif principal |
|---|---|---:|---|---|---|
| Essere o avere ? Esercizio 2 | `8c88621f-6827-4005-af88-c1743d012c2d` | 30 | A1 | Élevée | Présent de essere/avere, personnes, états, possession et expressions usuelles |
| Essere o avere ? Esercizio 3 | `8e4078e0-1e22-41f1-aaa9-0e220a9d53f8` | 30 | A1 | Élevée | Présent et expressions fréquentes : avere fretta, voglia, bisogno, mal di testa |
| Essere o avere ? Esercizio 4 | `6c9c08af-84bf-49b7-b914-af8ab491e813` | 30 | A1 | Moyenne | Réemploi progressif des deux auxiliaires dans des phrases et dialogues à plusieurs blancs |
| Essere o avere ? Esercizio 5 - Leggendario | `565bd585-d85d-4088-a08e-2d88a43dac13` | 30 | A1 | Moyenne | Heure, date, âge, états, possession et accords ; complexité accrue mais cible grammaticale élémentaire |
| Gli aggettivi dimostrativi (questo / quello) | `8eab705b-7186-490b-b7a8-916bd71f5d06` | 10 | A1 | Élevée | Choix et accord de questo/quello selon genre, nombre et distance |
| Gli aggettivi possessivi - Esercizio 3 | `6e987346-cb94-4432-b574-7500d9023511` | 20 | A1 | Élevée | Accord des possessifs avec nom et article, formes singulier/pluriel |
| Grammatica: I Verbi Regolari & Ausiliari al Presente | `quiz_grammaire_02` | 4 | A1 | Élevée | Présent de parlare/essere, auxiliaire de andare et vocabulaire temporel élémentaire |
| Passato prossimo Esercizio 4 | `dc6e1a93-2b01-4094-a018-df7f28d998c4` | 9 | A2 | Élevée | Passato prossimo, participes irréguliers, auxiliaires, accords et phrases contextualisées |
| Passato prossimo Esercizio 5 | `927ff2cc-731c-48b3-916a-ed6e4cc55a1c` | 9 | A2 | Élevée | Production guidée au passato prossimo avec verbes fréquents et choix de l'auxiliaire |
| Presente progressivo e Imperativo Esercizio 2 | `d9799a13-8530-4736-9605-ee0668241949` | 32 | B1 | Moyenne | Progressif, impératif irrégulier, verbes pronominaux et pronoms combinés à l'impératif |
| Test di livello A2 per principianti | `aa8dd7e9-c0b9-4030-9fbe-6d997a7b1694` | 20 | A2 | Moyenne | Test de consolidation A1→A2 : prépositions, COD/COI, piacere, possessifs, démonstratifs, heure et nombres |
| Una scuola per maghi | `d56e3211-9d87-4585-a993-d7433458bf7e` | 10 | B1 | Moyenne | Lexique narratif et expressions moins élémentaires : téléportation, amulette, désobéir, être sous emprise, lire dans les pensées, passage secret |
| Verbi DIRE, FARE e verbi in -ISC | `56842f43-13ae-45ef-9375-bfabbe4b231c` | 20 | A1 | Élevée | Présent de dire/ fare et verbes en -isc dans des phrases usuelles |
| Vocabolario: Politica e Geopolitica - Quiz avancé | `f04551bb-2181-4ada-bace-a9267c9e1655` | 19 | B2 | Moyenne | Lexique abstrait politique et géopolitique, argumentation et questions adossées à un texte identifié B2 |

## 3. Réserves pédagogiques

- **Essere/avere 2 à 5 :** les exercices 4 et 5 ont davantage de blancs et d'enchaînements, mais la difficulté formelle augmente sans changer la cible grammaticale. La proposition reste A1 ; elle ne doit pas être interprétée comme une certification de niveau.
- **Passato prossimo 4 et 5 :** A2 est cohérent avec la maîtrise demandée des participes, auxiliaires et repères temporels. Le format reste fortement guidé.
- **Progressivo et impératif :** B1 est une proposition prudente en raison des formes impératives irrégulières et des pronoms combinés (par exemple les constructions de type « dimmelo »). Un enseignant peut retenir A2 si le parcours de cours les introduit à ce niveau.
- **Test A2 (20 questions) :** le contenu couvre plusieurs rappels A1. Il ressemble à un test de transition/consolidation A1→A2 et ne suffit pas, à lui seul, à certifier le niveau A2.
- **Una scuola per maghi :** la proposition B1 concerne le lexique ciblé et les expressions, pas la compréhension autonome d'un texte B1 complet. Le nombre de questions est limité.
- **Politique et géopolitique :** B2 est proposé en raison du lexique abstrait, des fonctions d'argumentation et de la référence explicite au texte B2. Le texte source complet n'étant pas joint à ce quiz, le niveau doit être confirmé.
- Les niveaux indiquent la difficulté visée par la ressource, pas le niveau réel de l'étudiant.

## 4. Nomenclature normalisée proposée

### 4.1 Codes lisibles, stables et indépendants du contenu

| Type de ressource | Préfixe | Format | Exemple |
|---|---|---|---|
| Quiz | `QZ` | `QZ-NNNNNN` | `QZ-000284` |
| Exercice | `EX` | `EX-NNNNNN` | `EX-001532` |
| Leçon | `LE` | `LE-NNNNNN` | `LE-000097` |

Le compteur est séquentiel par type, sur six chiffres au minimum et extensible sans changer les anciens codes. Les préfixes rendent les codes distincts entre types. Il ne faut pas inclure dans le code le niveau CECRL, la catégorie, la classe, la langue, le statut ou le titre : ces informations peuvent évoluer.

### 4.2 Deux identifiants complémentaires

- **Identifiant technique existant (UUID/ID)** : clé primaire immuable utilisée par les relations, tentatives, résultats, réponses et API. Elle est conservée.
- **Code pédagogique lisible (`resource_code`)** : identifiant humain unique, affichable dans les listes, exports, recherches, fiches de classe et support enseignant.

Le code lisible ne remplace jamais l'ID technique. Les anciens enregistrements reçoivent un code sans recréer les ressources ni changer leurs IDs.

### 4.3 Attribution fiable à grande échelle

- Attribution côté base de données avec un compteur atomique par type, dans une transaction.
- Contrainte d'unicité sur le code ; attribution concurrente sûre.
- Ne jamais calculer le prochain code par `MAX(code) + 1` ou à partir du nombre de ressources : deux créations simultanées pourraient recevoir le même numéro.
- Un code attribué n'est jamais recyclé, même après archivage ou suppression logique.
- Les imports conservent un identifiant source externe séparé, avec contrôle des doublons ; ils ne doivent pas fabriquer un code à partir du titre.

### 4.4 Métadonnées séparées et contrôlées

Les informations suivantes restent des champs indépendants, filtrables et indexables : type, langue, niveau CECRL, catégorie, compétence, code de compétence, thème, statut, auteur, dates, visibilité et mots-clés.

Les taxonomies (catégories, niveaux, compétences) doivent utiliser des valeurs contrôlées et des libellés traduisibles. Les champs de compétence ou d'erreur restent facultatifs tant qu'ils ne sont pas validés par un enseignant.

### 4.5 Affectation aux classes et recherche

- Une classe référence la ressource par son ID technique, jamais par le titre ou par une copie du contenu.
- Une même ressource peut être affectée à plusieurs classes ; chaque affectation conserve ses propres métadonnées (date, auteur de l'affectation, ordre, disponibilité et éventuelles dates d'accès).
- Deux ressources de même titre restent distinctes ; aucun regroupement automatique par titre.
- La recherche doit couvrir code exact, titre, description, type, niveau, catégorie, compétence, thème et classe, avec filtres combinables, pagination et tri.
- Pour de gros volumes : index sur les champs filtrés, index de recherche textuelle sur titres/descriptions et index adapté aux recherches partielles. Éviter de charger tout le catalogue dans le navigateur.
- Prévoir les archives et la visibilité sans réutiliser les codes.

### 4.6 Versionnement

Le code identifie la ressource logique, pas chaque modification de contenu. Une révision pédagogique doit avoir une version et un historique séparés (auteur, date, motif, état de publication). Les tentatives et résultats existants doivent rester liés à la version réellement présentée à l'étudiant, lorsque le versionnement sera implémenté.

### 4.7 Mise en œuvre par étapes

1. **Audit du modèle réel** : vérifier les tables, clés et relations actuelles pour quiz, exercices, leçons et affectations aux classes.
2. **Contrat de données** : valider le format des codes, les règles d'attribution, les métadonnées et les règles de versionnement.
3. **Migration additive** : ajouter les codes sans remplacer les UUID ni toucher aux questions, tentatives, scores ou affectations ; backfill déterministe et contrôles d'unicité.
4. **Services/API** : générer les codes côté serveur, valider les imports et exposer les champs de recherche.
5. **Interface** : afficher le code, ajouter recherche multicritère et filtres, puis permettre la navigation directe vers la ressource depuis une classe.
6. **Mesure de charge** : tester pagination, recherche et création concurrente avec un volume de catalogue élevé.

**Cette proposition est documentaire uniquement.** Aucune table, colonne, séquence, migration, index ou donnée Supabase n'a été créé ou modifié dans cette étape.

## 5. Décisions à valider avant implémentation

1. Confirmer le format `QZ-000001`, `EX-000001`, `LE-000001`.
2. Confirmer que le code est immuable et que les UUID restent les clés techniques.
3. Valider les niveaux proposés pour chaque brouillon ; les ressources peuvent rester sans niveau.
4. Après validation, réaliser un audit des relations de classe et des flux de création/import avant toute migration.

## 6. État de l'audit

- Les 14 quiz brouillons sans niveau ont été examinés.
- Les 14 propositions sont documentées avec un niveau de confiance et des réserves.
- Les 30 quiz fermés sans niveau restent à examiner.
- Les 4 quiz lancés ont déjà fait l'objet d'une revue distincte (P0-06.5).
- Aucune écriture Supabase n'a été effectuée pour cet audit.
