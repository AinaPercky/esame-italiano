# P0-08A — Nomenclature normalisée des ressources pédagogiques

**Statut :** contrat fonctionnel proposé, sans migration ni écriture Supabase.  
**Périmètre :** quiz, exercices, leçons et familles pédagogiques multi-formats.

## 1. Décision de nomenclature

Adopter un **code pédagogique commun** qui identifie une unité pédagogique (thème + niveau + objectif de travail), indépendamment du support utilisé.

Exemple de référence :

`IT-GRAM-CODCOI-A1-001`

- Titre : Pronomi COD e COI – Riconoscimento
- Langue : Italien (`IT`)
- Domaine : Grammaire (`GRAM`)
- Thème : Pronoms COD/COI (`CODCOI`)
- Niveau : A1
- Numéro : 001
- Difficulté : D1 – Découverte
- Objectif : Reconnaître
- Formats disponibles : Quiz et exercice
- Tags contrôlés : `pronomi diretti`, `pronomi indiretti`, `grammatica`, `base`

Le code est un identifiant lisible de la famille pédagogique. Il n'est ni le titre, ni une clé technique de quiz/exercice/leçon.

## 2. Grammaire du code

Format :

`{LANG}-{DOMAIN}-{TOPIC}-{CEFR}-{SEQUENCE}`

| Segment | Règle | Exemples |
|---|---|---|
| LANG | Code ISO 639-1 en majuscules | IT, FR, EN |
| DOMAIN | Code contrôlé du domaine | GRAM, CONJ, VOC, COMPR, EXPR, CULT, ORTHO |
| TOPIC | Code court du thème, lettres/chiffres A–Z/0–9, sans espace ni tiret | CODCOI, PASSATO, ARTICOLI |
| CEFR | A1, A2, B1, B2, C1, C2 ou NC (non classé) | A1 |
| SEQUENCE | Numéro décimal sur au moins 3 chiffres, complété à gauche par des zéros | 001, 027, 999, 1000 |

Expression de validation de base :

`^[A-Z]{2}-[A-Z]{3,6}-[A-Z0-9]{2,16}-(A1|A2|B1|B2|C1|C2|NC)-[0-9]{3,}$`

La séquence est attribuée automatiquement et atomiquement dans le périmètre LANG + DOMAIN + TOPIC + CEFR. Elle n'est jamais réutilisée. Le stockage doit permettre une croissance au-delà de 999 sans changer le format des codes déjà attribués.

### Codes de domaine initiaux

| Code | Domaine |
|---|---|
| GRAM | Grammaire |
| CONJ | Conjugaison |
| VOC | Vocabulaire |
| COMPR | Compréhension (préciser orale/écrite par tags ou métadonnées) |
| EXPR | Expression (préciser orale/écrite par tags ou métadonnées) |
| CULT | Culture et civilisation |
| ORTHO | Orthographe et prononciation |
| FONC | Fonctions du langage |

Ces valeurs sont un référentiel initial. L'ajout d'un domaine passe par une évolution contrôlée du référentiel, jamais par une abréviation libre saisie dans un formulaire.

## 3. Identité, formats et métadonnées

Il faut distinguer trois concepts :

1. **Famille pédagogique** : porte le code, le titre de référence, la langue, le domaine, le thème, le niveau, la difficulté, l'objectif et les tags contrôlés.
2. **Format / ressource concrète** : quiz, exercice ou leçon réellement utilisable. Une famille peut avoir plusieurs formats et plusieurs ressources d'un même format (par exemple plusieurs variantes d'exercices).
3. **Identifiant technique existant** : clé primaire actuelle de chaque table, conservée sans modification.

Une famille peut donc exposer « Quiz et exercice » tout en reliant un quiz et un exercice distincts. Leurs tentatives, notes, réponses, versions, affectations et historiques restent propres à chaque ressource concrète.

Le code pédagogique est unique au niveau de la famille. Les ressources concrètes sont identifiées par leur PK actuelle et une relation explicite à la famille. Ne pas dupliquer le même code comme s'il s'agissait de deux identifiants techniques distincts.

### Métadonnées de la famille

| Champ logique | Obligatoire | Règle |
|---|---:|---|
| `resource_code` | Oui | Unique, généré par la base, immuable |
| `title` | Oui | Titre de référence, modifiable |
| `language_code` | Oui | Référentiel de langues |
| `domain_code` | Oui | Référentiel de domaines |
| `topic_code` | Oui | Référentiel de thèmes, stable |
| `cefr_level` | Non | A1–C2 ou non renseigné ; NC dans le code si inconnu au moment de la création |
| `difficulty_code` | Non | D1–D5 |
| `objective_code` | Non | Référentiel contrôlé, ex. RECOGNIZE |
| `tags` | Non | Tags contrôlés, multivalués |
| `status` | Oui | Cycle de vie de la famille, distinct du statut du quiz/exercice |
| `created_at`, `updated_at` | Oui | Horodatage |

### Référentiel officiel des difficultés

| Code | Difficulté | Description |
|---|---|---|
| D1 | Découverte | Reconnaissance élémentaire |
| D2 | Facile | Application guidée |
| D3 | Intermédiaire | Distinction et application |
| D4 | Avancé | Combinaison de plusieurs règles |
| D5 | Expert | Mobilisation en contexte complexe |

Cette échelle est commune aux quiz, exercices et leçons. Le code de difficulté est une métadonnée indépendante du niveau CECRL : un niveau A1 peut comporter plusieurs difficultés, selon la tâche proposée.

Objectifs initiaux à contrôler : RECOGNIZE (reconnaître), IDENTIFY (identifier), SELECT (choisir), APPLY (appliquer), PRODUCE (produire), ANALYZE (analyser), EVALUATE (évaluer). Les enseignants peuvent proposer une nouvelle valeur ; l'administration la valide dans le référentiel.

### Tags contrôlés

Les tags sont normalisés en slug technique unique, avec libellé localisé et éventuellement langue. Exemple de libellés : « pronomi diretti », « pronomi indiretti », « grammatica », « base ». Les tags ne remplacent ni le domaine, ni le thème, ni la compétence. Pas de création automatique de tags à partir d'un titre ou du contenu d'une question.

## 4. Immutabilité et changement de classification

Le code est une identité permanente et non un résumé dynamique des métadonnées courantes.

- Un changement de titre, difficulté, objectif, tags ou statut ne change jamais le code.
- Si le niveau CECRL est corrigé après validation, conserver le code attribué initialement ; mettre à jour la métadonnée CECRL et tracer le changement.
- Si le thème ou le domaine est corrigé, conserver également le code et tracer l'ancienne/nouvelle classification.
- Un code annulé ou une famille archivée n'est jamais réattribué.
- Une fusion de familles exige une décision humaine et une redirection explicite ; aucune fusion sur titre identique seul.

Pour éviter qu'un code de famille ne soit confondu avec une classification toujours actuelle, l'interface affiche séparément les métadonnées courantes (niveau, domaine, thème, difficulté).

## 5. Modèle de données cible (additif)

Créer un registre central `pedagogical_resources` qui porte les familles et leurs codes, puis des relations typées vers les tables métiers existantes :

- `pedagogical_resources` : UUID interne, code, métadonnées communes, dates et statut.
- `pedagogical_resource_quizzes` : FK vers le registre + FK vers `quizzes.id` (TEXT).
- `pedagogical_resource_exercises` : FK vers le registre + FK vers `exercises.id` (UUID).
- `pedagogical_resource_lessons` : FK vers le registre + FK vers `lessons.id` (UUID).
- référentiels contrôlés pour domaines, thèmes, objectifs, langues et tags, avec tables de liaison pour les tags.

Les relations doivent avoir des FK réelles, des contraintes d'unicité et des règles de suppression restrictives ou de désassociation explicite. Éviter une table polymorphique avec un `resource_id` texte sans FK : elle ne garantit pas l'intégrité référentielle.

Une famille peut être reliée à plusieurs ressources du même format (variantes, versions pédagogiques ou déclinaisons) ; la relation doit donc être plusieurs-à-plusieurs ou autoriser plusieurs liens, avec une contrainte empêchant les doublons exacts. Le versionnement de contenu reste dans les tables métiers existantes.

## 6. Génération et capacité de montée en charge

- Génération exclusivement côté PostgreSQL via séquence/compteur transactionnel ou fonction atomique verrouillée sur la clé de partition LANG/DOMAIN/TOPIC/CEFR.
- Contrainte UNIQUE sur `resource_code` et sur la clé de compteur.
- Ne jamais calculer le prochain numéro par `MAX(...)+1` côté client.
- La génération doit être sûre en cas de créations simultanées, retries et transactions annulées.
- Prévoir une séquence numérique au-delà de trois chiffres ; le padding est un minimum, pas une limite.
- Index B-tree sur `resource_code`, domaine, langue, niveau, statut et clés de relation ; index GIN ou recherche plein texte pour les tags selon le moteur choisi.
- Recherche exacte par code, filtres combinables et pagination côté serveur ; ne jamais charger tout le catalogue dans le navigateur.
- Pour les listes volumineuses, pagination par curseur avec tri déterministe ; recherche textuelle indexée sur titre et description.

## 7. Compatibilité et migration

État du modèle observé lors de l'audit P0-06.8 :
- quiz : PK `id` de type TEXT ;
- exercices : PK `id` UUID ;
- leçons : PK `id` UUID ;
- les exercices et les leçons ont déjà des relations d'affectation aux classes ;
- les quiz utilisent encore `class_id` et `class_ids` ;
- les tentatives et historiques référencent les clés existantes.

En conséquence :
1. conserver toutes les PK et FK métier existantes ;
2. ajouter le registre et ses relations dans une migration additive ;
3. ne pas rendre le lien à une famille obligatoire lors du premier déploiement ;
4. rattacher les ressources existantes uniquement après revue de leur contenu et validation des métadonnées ;
5. garder les ressources historiques non classées dans un état « à rattacher », sans inventer niveau, domaine ou thème ;
6. mesurer les volumes et comparer avant/après ; vérifier que tentatives, soumissions, notes, réponses, versions et affectations sont inchangées ;
7. introduire ensuite la recherche catalogue avec pagination serveur.

Aucune migration ne doit réparer automatiquement les quatre références de classe orphelines identifiées dans P0-06.8. Cette investigation est indépendante de la nomenclature.

## 8. Exemple d'affichage de référence

**Pronomi COD e COI – Riconoscimento**

Publié

# IT-GRAM-CODCOI-A1-001

- Langue : Italien
- Domaine : Grammaire
- Niveau : A1
- Difficulté : D1 — Découverte
- Objectif : Reconnaître
- Formats disponibles : Quiz et exercice
- Tags contrôlés : pronomi diretti, pronomi indiretti, grammatica, base

Dans l'interface, afficher le code comme référence copiable/recherchable, avec les métadonnées sous forme de champs séparés. Le statut « Publié » doit refléter les règles de publication et d'accès de chaque format ; il ne doit pas être inféré du seul statut de la famille.

## 9. Tests requis avant migration

- validation syntaxique et rejet des codes mal formés ;
- unicité globale du code ;
- séquences indépendantes par combinaison de segments ;
- croissance 999 → 1000 ;
- créations concurrentes sur une même partition et sur des partitions différentes ;
- absence de réutilisation après archivage ou rollback ;
- rattachement d'un quiz TEXT, d'un exercice UUID et d'une leçon UUID ;
- plusieurs formats et plusieurs ressources du même format pour une famille ;
- conservation des IDs, tentatives, notes, versions, affectations et historiques ;
- RLS : les droits de publication/édition existants ne doivent pas être élargis par le registre ;
- recherche exacte par code et pagination serveur.

## 10. Hors périmètre de cette étape

- aucune migration Supabase ;
- aucune écriture de données ;
- aucun code attribué aux ressources existantes ;
- aucune modification des niveaux CECRL proposés dans les audits ;
- aucune correction des affectations de classes ;
- aucune fusion ou déduplication de quiz, exercices ou leçons.

Cette PR établit le contrat de nomenclature à implémenter dans les lots suivants après revue des services consommateurs et des politiques RLS.
