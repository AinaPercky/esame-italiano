# P0-04 — Conception de la bibliothèque pédagogique Lean 5S

**Statut :** conception fonctionnelle et technique proposée, fondée sur l'audit du code existant.  
**Portée :** documentation uniquement ; aucune modification applicative ou base de données.  
**Dépendances :** P0-02 (référentiel canonique) et P0-03 (cartographie des sources).

## 1. Objectif

Créer un point d'entrée unique pour retrouver, classer, contrôler et réutiliser les ressources pédagogiques de PerckyLingua : quiz, exercices et leçons dans le premier périmètre. Les examens écrits/oraux, leurs sessions et leurs historiques restent des modules spécialisés hors du premier lot.

La bibliothèque ne remplace pas les espaces de travail existants. Elle fournit une vue transversale sur les ressources et redirige vers l'éditeur adapté au format.

## 2. Constat de l'existant (audit du code sur main)

### Quiz — `src/views/QuizzesAdminView.tsx`
- Recherche textuelle dédiée.
- Filtres statut, visibilité, catégorie.
- Filtres avancés sur dates de création, nombre de questions et soumissions.
- Gestion des questions, publication/lancement, correction, analytics et partage.
- Les états d'exécution (draft/launched/closed) sont propres au quiz.

### Exercices — `src/views/ExercisesAdminView.tsx` et `src/utils/exerciseAdminFilters.ts`
- Catalogue avec recherche, statut, classe, niveau CECRL, catégorie, plage de nombre de questions et tri.
- Recherche dans titre, description, catégorie, niveau, classes, statut, texte et type des questions.
- Statistiques de catalogue et espaces séparés : éditeur, convertisseur, tentatives.
- Les exercices possèdent des versions et leur propre cycle de publication.

### Leçons — `src/views/LessonsAdminView.tsx`
- Catalogue et éditeur JSON/visuel, prévisualisation, import/export, modèles, PDF.
- Affectations multi-classes, duplication et publication.
- Recherche et filtres disponibles à examiner/compléter dans une évolution dédiée ; ne pas supposer leur parité avec quiz/exercices.
- Les blocs, progressions et affectations restent propres au système de leçons.

### Diagnostic
Les fonctionnalités sont déjà riches mais réparties dans trois espaces, avec des filtres et des vocabulaires différents. Les recherches ne forment pas un index global et les métadonnées ne sont pas toutes homogènes. Une fusion immédiate des tables ou des éditeurs augmenterait fortement le risque.

## 3. Principes Lean 5S appliqués

| Principe | Traduction dans PerckyLingua |
|---|---|
| Seiri — Trier | Identifier les ressources, distinguer actives, brouillons, archivées et doublons potentiels ; aucune suppression automatique |
| Seiton — Ranger | Classement commun par domaine, compétence, niveau, statut, format et tags |
| Seiso — Nettoyer | Repérer métadonnées manquantes, catégories historiques et incohérences ; proposer une revue, sans réécriture automatique |
| Seiketsu — Standardiser | Référentiel canonique P0-02, règles de titres, filtres et états éditoriaux cohérents |
| Shitsuke — Pérenniser | Contrôles de publication, indicateurs de qualité, audit trail et règles de contribution |

La méthode 5S ne doit pas être interprétée comme une autorisation de supprimer ou fusionner des contenus.

## 4. Architecture UX proposée

### 4.1 Point d'entrée « Bibliothèque »
Une nouvelle entrée dans la navigation professeur ouvre une page centrale avec :
- recherche globale ;
- filtres transversaux ;
- onglets/vues : Tout, Quiz, Exercices, Leçons ;
- indicateurs : total, brouillons, publiés, à compléter, archivés ;
- liste ou grille de cartes homogènes ;
- actions contextuelles selon le format.

Chaque carte affiche au minimum : titre, format, domaine/catégorie, compétence si renseignée, niveau CECRL ou « Non renseigné », statut, nombre de questions/blocs lorsque disponible, date de mise à jour. Les informations absentes sont explicitement signalées, jamais déduites.

### 4.2 Recherche globale
La recherche doit :
- ignorer les différences de casse et d'accents ;
- accepter plusieurs termes (ET logique par défaut) ;
- chercher dans le titre, description, tags, compétence et code, ainsi que dans le contenu indexable des questions/blocs lorsque disponible ;
- proposer une recherche exacte par identifiant source pour le support ;
- afficher le format et la provenance de chaque résultat.

La recherche globale ne doit pas charger tous les historiques de tentatives ni les réponses des apprenants. Elle interroge uniquement les métadonnées et contenus pédagogiques nécessaires.

### 4.3 Filtres transversaux
Filtres de premier niveau :
- format : quiz / exercice / leçon ;
- statut éditorial : brouillon / à réviser / publié / archivé (projection d'affichage, sans écraser les statuts sources) ;
- domaine et catégorie ;
- compétence / `skill_code` ;
- niveau CECRL : A1 à C2 / non renseigné ;
- classe : toutes / affectée à une classe / non affectée ;
- tags ;
- propriétaire/auteur si la donnée est fiable et disponible.

Filtres spécifiques conservés dans chaque format :
- quiz : visibilité, état d'exécution, dates, nombre de questions, soumissions ;
- exercice : nombre de questions, version, état de publication ;
- leçon : blocs, présence d'un support média/carte mentale, affectations.

Les filtres spécifiques ne doivent apparaître que lorsque le format correspondant est sélectionné. Les filtres actifs sont visibles sous forme de chips, avec une action « Tout effacer ».

### 4.4 Tri
Tri commun : récemment modifié, titre A–Z, titre Z–A, niveau, statut.  
Tri spécifique : nombre de questions, nombre de blocs, nombre de classes affectées ou activité, uniquement si la donnée est disponible sans requête coûteuse.

## 5. Actions et droits

| Action | Bibliothèque | Espace spécialisé |
|---|---|---|
| Ouvrir / prévisualiser | Oui | Oui |
| Modifier | Raccourci | Éditeur du format |
| Dupliquer | Selon format | Logique native du format |
| Affecter à une classe | Raccourci si supporté | Gestion native des affectations |
| Publier / archiver | Action contrôlée | Transition native du format |
| Convertir quiz ↔ exercice | Raccourci explicite | Convertisseur existant |
| Supprimer | Pas d'action globale au premier lot | Confirmation et règles existantes |

La bibliothèque ne contourne jamais les droits professeur, les contrôles RLS ou les règles de publication. Les actions destructrices restent dans les modules existants. La conversion demeure une copie/ dérivation tant que l'identité commune et les conséquences sur l'historique ne sont pas spécifiées.

## 6. Modèle de données cible (sans DDL)

La bibliothèque s'appuie sur le modèle conceptuel P0-03 :
- `pedagogical_assets` : identité pédagogique centrale et métadonnées canoniques ;
- `pedagogical_asset_sources` : correspondance contrôlée vers les objets existants (source_type + source_id) ;
- `pedagogical_asset_relations` : liens explicites prerequisite / related / alternative / derived_from.

Règles :
1. Un objet quiz, exercice ou leçon reçoit d'abord sa propre identité de bibliothèque.
2. Plusieurs sources ne partagent une identité qu'après validation humaine de l'équivalence pédagogique.
3. Les IDs source restent inchangés (quiz TEXT, exercice/leçon UUID).
4. Aucun FK en cascade ne doit supprimer une source.
5. Les versions d'exercice restent des versions de la ressource source.
6. Les tentatives, réponses, notes, soumissions, progressions et affectations restent dans leurs tables et systèmes actuels.
7. Les examens écrits/oraux restent hors du premier backfill.
8. Les métadonnées historiques manquantes restent NULL jusqu'à validation.

La bibliothèque peut commencer avec une projection applicative en lecture seule avant d'introduire les tables cibles. Cela permet de tester l'UX et les règles de recherche sans migration.

## 7. Performance et sécurité

- Chargement paginé côté serveur ; limite et tri stables.
- Recherche et filtres appliqués côté serveur dès que le volume augmente.
- Sélection minimale de colonnes ; aucune jointure avec les tables d'historique pour afficher le catalogue.
- Debounce de la saisie et annulation des requêtes obsolètes.
- Cache court et invalidation ciblée après modification/publication.
- Comptages calculés séparément ou approximés si nécessaire ; éviter un COUNT lourd à chaque frappe.
- RLS vérifiée pour chaque source : un professeur ne voit que les ressources auxquelles il a droit.
- Ne jamais exposer les réponses attendues, corrections privées ou données apprenants via l'index global.
- Journaliser les changements de métadonnées canoniques et les validations de correspondance.

## 8. Stratégie de livraison incrémentale

### P0-04A — UX et contrat de recherche
Maquette fonctionnelle, composants communs, filtres et règles de recherche documentés. Pas de migration.

### P0-04B — Catalogue transversal en lecture seule
Construire une projection à partir des services existants. Afficher les trois formats, recherche simple et pagination. Les actions ouvrent les espaces actuels. Mesurer les performances.

### P0-04C — Filtres canoniques et qualité
Ajouter domaine, compétence, niveau, statut éditorial projeté, tags et indicateurs de métadonnées manquantes. Commencer par les ressources explicitement validées.

### P0-04D — Identité et relations
Après validation du modèle P0-03, migration additive et backfill idempotent. Créer une identité distincte par source, puis traiter les relations validées. Déployer d'abord en staging.

### P0-04E — Actions transversales contrôlées
Duplication, affectations, publication et conversion avec confirmations, droits et tests de non-régression.

## 9. Critères d'acceptation

- Les quiz, exercices et leçons sont consultables depuis une seule entrée.
- Chaque résultat affiche clairement son format et son statut source.
- Recherche insensible aux accents/casse et filtres combinables.
- Les filtres spécifiques restent disponibles dans leur espace.
- Les ressources non renseignées sont trouvables avec « Non renseigné ».
- Aucun contenu n'est fusionné, supprimé ou reclassé automatiquement.
- Aucun ID, UUID, version, historique, note, tentative, progression ou affectation n'est modifié par le catalogue en lecture seule.
- Les tests RLS confirment l'isolation des ressources.
- La pagination et la recherche n'entraînent pas de chargement des historiques apprenants.
- Les actions redirigent vers les services natifs et conservent leurs validations existantes.

## 10. Décisions proposées pour avancer

À défaut d'objection, retenir ces choix de conception :
1. Une bibliothèque unique côté professeur, avec trois vues par format.
2. Un premier lot strictement en lecture seule.
3. Recherche globale et filtres communs, avec filtres spécialisés conservés.
4. Une identité distincte par source au démarrage ; aucune fusion automatique.
5. Les examens restent hors périmètre initial.
6. Les actions d'édition et de publication restent déléguées aux modules actuels.
7. Aucune migration ni écriture de production dans P0-04.

## 11. Hors périmètre

- Refonte des éditeurs quiz/exercice/leçon.
- Conversion non destructive des ressources existantes.
- Fusion automatique des doublons de titre ou de contenu.
- Modification des notes, tentatives, réponses, progressions ou affectations.
- Migration de production et changement de politique RLS.
- Indexation du contenu privé des apprenants.
