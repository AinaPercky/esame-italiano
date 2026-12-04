# P0-02 — Référentiel pédagogique canonique PerckyLingua

**Statut :** proposition issue de l'audit réel de production et du code source.  
**Portée :** documentation et nomenclature uniquement.  
**Sécurité :** aucune migration, aucune écriture Supabase, aucun renommage ni fusion de contenu dans cette étape.

## 1. Principes non négociables

1. L'identité pédagogique d'un contenu est indépendante de son format (quiz, exercice, leçon, évaluation).
2. Un code de compétence est stable, unique et indépendant du titre affiché.
3. Les titres, catégories, compétences, niveaux, difficultés et formats sont des dimensions distinctes.
4. Les valeurs historiques sont conservées. Le référentiel ajoute une couche de correspondance ; il ne réécrit pas les données historiques.
5. Aucune classification ambiguë n'est automatisée.
6. Les tentatives, soumissions, notes, snapshots, identifiants et affectations de classes restent rattachés à leurs objets d'origine.
7. Une absence de métadonnée signifie « non renseigné », jamais une valeur déduite.

## 2. Modèle de classement recommandé

Chaque contenu pédagogique pourra porter les dimensions suivantes :

| Dimension | Rôle | Exemple |
|---|---|---|
| Identité | Identifiant stable du contenu | UUID ou identifiant canonique ajouté ultérieurement |
| Titre pédagogique | Nom de référence, sans format ni niveau | « Utiliser les pronoms COD et COI » |
| Domaine | Grande famille pédagogique | Grammaire |
| Catégorie | Classement éditorial | Pronoms |
| Compétence | Objectif d'apprentissage lisible | Utiliser les pronoms COD et COI au présent |
| `skill_code` | Clé stable de regroupement | `PRONOMI_COD_COI` |
| Niveau CECRL | Niveau linguistique constaté/validé | A1 |
| Difficulté | Intensité de l'activité | D1 à D5 |
| Objectif | Résultat attendu formulé par l'enseignant | Remplacer un complément par le pronom adapté |
| Format | Forme d'exploitation | quiz, exercice, leçon, évaluation |
| Statut | État éditorial/publication | brouillon, à réviser, publié, archivé |
| Langue | Langue cible | it |
| Tags | Précisions transversales | présent, phrases courtes |

Les classes, les affectations et les droits d'accès restent des relations distinctes : ils ne doivent pas être encodés dans le titre ou dans le code de compétence.

## 3. Domaines canoniques proposés

Les domaines sont des regroupements pédagogiques, pas des formats :

- **Grammaire** : articles, pronoms, prépositions, adjectifs, structures.
- **Conjugaison** : temps, modes, auxiliaires, accords et formes verbales.
- **Vocabulaire** : lexique thématique et champs sémantiques.
- **Compréhension écrite**.
- **Compréhension orale**.
- **Expression écrite**.
- **Expression orale**.
- **Prononciation et orthographe**.
- **Culture et civilisation**.
- **Traduction et médiation** : à employer seulement lorsque la tâche évalue réellement le passage d'une langue à l'autre.

Une ressource peut avoir un domaine principal et, ultérieurement, des compétences secondaires. Ne pas multiplier les domaines pour chaque thème lexical.

## 4. Catégories éditoriales canoniques

Les catégories déjà présentes dans `src/types.ts` sont conservées comme base de compatibilité :

- Vocabulaire
- Grammaire
- Conjugaison
- Fonctions du langage
- Compréhension écrite
- Compréhension orale
- Expression écrite
- Expression orale
- Culture et civilisation italiennes
- Orthographe et prononciation
- Thème
- Autre (valeur de repli uniquement, à éviter pour les nouveaux contenus)

La catégorie « Thème » est historique et trop large pour devenir un domaine. Elle doit être précisée au cas par cas : traduction, expression écrite ou autre tâche réellement évaluée.

## 5. Niveaux et difficulté

### Niveau CECRL

Valeurs autorisées, déjà définies dans le code : `A1`, `A2`, `B1`, `B2`, `C1`, `C2`.

Règles :
- le niveau décrit le niveau linguistique requis, pas la difficulté ponctuelle ;
- un niveau absent reste NULL / non renseigné ;
- ne pas déduire le niveau uniquement à partir du titre ;
- les niveaux multiples ne sont pas introduits dans cette première version : retenir le niveau cible principal et utiliser les tags pour les prérequis éventuels.

### Difficulté pédagogique

Proposition de grille D1–D5, distincte du CECRL :

| Code | Définition |
|---|---|
| D1 | Reconnaissance / reproduction très guidée |
| D2 | Application directe avec indices explicites |
| D3 | Application autonome dans un contexte familier |
| D4 | Transfert, combinaison de notions ou contexte moins familier |
| D5 | Maîtrise avancée, nuance ou résolution complexe |

Cette échelle est une proposition à valider. Elle n'existe pas encore comme contrainte canonique dans la base. Ne pas attribuer rétroactivement une difficulté sans revue pédagogique.

## 6. Référentiel des compétences et codes existants

L'audit des questions JSONB de production a identifié des codes déjà utilisés. Ils constituent la base du registre, pas une liste exhaustive et définitive des compétences.

### Grammaire et pronoms

- `ARTICOLI`
- `AGGETTIVI_DIMOSTRATIVI`
- `AGGETTIVI_POSSESSIVI`
- `PREPOSIZIONI`
- `PAROLE_INTERROGATIVE`
- `PRONOMI_DIRETTI_INDIRETTI` (quiz historiques)
- `PRONOMI_COD_COI` (exercices)
- `GRAMMATICA`

**Point de vigilance :** `PRONOMI_DIRETTI_INDIRETTI` et `PRONOMI_COD_COI` sont proches, mais leur équivalence doit être validée avant toute consolidation. Le registre doit conserver les deux codes historiques comme alias si un code canonique commun est adopté.

### Conjugaison

- `PRESENTE_INDICATIVO`
- `PRESENTE_INDICATIVO_AUSILIARI`
- `PRESENTE_PROGRESSIVO`
- `IMPERATIVO`
- `CONIUGAZIONE_TEMPI_MISTI`
- `VERBO_PIACERE`
- `PASSATO_PROSSIMO_AUX`
- `PASSATO_PROSSIMO_PARTICIPLE`
- `PASSATO_PROSSIMO_USAGE`
- `PASSATO_PROSSIMO_REFLEXIVE`
- `PASSATO_PROSSIMO_COD_AGREEMENT` (quiz)
- `PASSATO_PROSSIMO_AGREEMENT` (exercices)

**Point de vigilance :** les deux codes d'accord du participe passé sont distincts dans les données. Leur regroupement éventuel doit être décidé avec les enseignants ; ne pas les fusionner automatiquement.

### Nombres et calcul

- `NUMERI_CONFRONTO`
- `NUMERI_OPERAZIONI`
- `NUMERI_OPERAZIONI_CALCOLO`
- `NUMERI_OPERAZIONI_VOCABOLARIO`
- `NUMERI_ORTHOGRAPHIE`
- `NUMERI_PROBLEMI`

Ces codes recouvrent plusieurs formulations de compétences. Il faut distinguer lecture/orthographe, comparaison, opérations, vocabulaire mathématique et résolution de problèmes, sans transformer chaque formulation de question en compétence différente.

### Lexique, culture et autres compétences

- `LESSICO_ANIMALI`
- `LESSICO_CRIMINALITA`
- `LESSICO_CUCINA`
- `LESSICO_DESCRIZIONE_PERSONE`
- `LESSICO_ECONOMIA`
- `LESSICO_ECONOMIA_TRADUZIONE`
- `LESSICO_POLITICA_GEOPOLITICA`
- `LESSICO_SCOLASTICO_FANTASTICO`
- `CULTURA_ITALIANA`
- `ORARIO`
- `ECONOMIA_CALCOLO`

Les codes sont écrits en majuscules, sans accents, avec des underscores. Une fois publiés dans le registre, ils ne doivent pas être renommés pour des raisons purement stylistiques.

## 7. Écarts et correspondances historiques observés

| Valeur historique | Proposition canonique | Traitement |
|---|---|---|
| `Grammatica` | `Grammaire` | Alias certain au niveau de la catégorie ; conserver la valeur source jusqu'à migration approuvée |
| `Grammaire` | `Grammaire` | Déjà canonique |
| `Autre` | À déterminer | Revue manuelle des 6 quiz ; ne pas reclasser automatiquement |
| `Thème` | Traduction / médiation ou autre catégorie précise | Revue manuelle |
| Niveau NULL | Non renseigné | Conserver NULL ; aucune inférence |
| Compétence NULL | À renseigner | Conserver l'absence jusqu'à validation |
| Libellés multiples pour un même `skill_code` | Libellé canonique + alias | Choisir un libellé de référence sans effacer les libellés historiques |
| Codes proches entre quiz et exercices | Alias éventuels | Validation pédagogique obligatoire |

## 8. Formats et statuts : ne pas confondre les cycles de vie

### Formats

Valeurs conceptuelles :
- `quiz`
- `exercise`
- `lesson`
- `assessment`

Le format décrit la manière dont le contenu est utilisé. Une identité pédagogique pourra être exploitée dans plusieurs formats, mais les objets et leurs historiques actuels restent indépendants pendant la transition.

### Statuts

Les statuts actuels ne sont pas homogènes :
- Quiz : `draft`, `launched`, `closed`.
- Exercices : `draft`, `published`, `archived`.
- Leçons : `draft`, `published` (à confirmer pour les autres valeurs éventuelles).

Ne pas remplacer ces statuts par un enum unique sans spécifier les transitions métier. À terme, une couche éditoriale commune peut proposer `draft`, `review`, `published`, `archived`, tandis que les états d'exécution d'un quiz (lancé, fermé) restent propres au format.

## 9. Titres et codes de contenus

### Titre pédagogique

Structure recommandée :

`[Compétence] – [Objectif pédagogique] – [Précision éventuelle]`

Exemples :
- « Pronoms COD et COI – Identifier le complément »
- « Présent de l'indicatif – Conjuguer les verbes réguliers »
- « Nombres italiens – Lire et écrire les grands nombres »

Ne pas inclure dans le titre de référence :
- le format (quiz/exercice/leçon) ;
- le numéro de séquence ;
- le niveau CECRL ;
- la difficulté ;
- le nom d'une classe.

Ces informations peuvent figurer dans un titre de publication ou des métadonnées d'affichage.

### Code d'identité pédagogique

Un futur identifiant stable du contenu peut suivre un format de type `IT-GRAM-PRONOMI-0001`. Ce format est une proposition et ne doit pas remplacer les UUID ni les IDs actuels. Les codes `skill_code` identifient une compétence, pas un contenu individuel.

## 10. État des données observé pendant P0-02

Audit SQL en lecture seule de la base de production :

- 83 quiz ; 1 647 questions.
- 11 exercices ; 40 versions ; 664 questions dans les versions.
- 7 leçons ; 82 blocs.
- 48 quiz sans niveau CECRL.
- 4 exercices sans niveau CECRL.
- 396 questions de quiz sans `competency` et `skill_code`.
- Les questions versionnées d'exercices observées possèdent ces deux propriétés.
- Les codes de compétences sont déjà utilisés et plusieurs codes regroupent des libellés différents.
- Les catégories d'exercices contiennent `Grammatica`, non reconnu par la normalisation des catégories de quiz.

Les volumes et constats décrivent l'état au moment de l'audit et devront être recalculés avant une éventuelle migration.

## 11. Décisions à valider avant P0-03

1. Valider les domaines et les catégories canoniques proposés.
2. Décider si les codes COD/COI historiques doivent être regroupés sous un seul code canonique avec alias.
3. Décider si les deux codes d'accord du participe passé doivent rester distincts.
4. Valider l'échelle de difficulté D1–D5.
5. Valider la séparation entre titre pédagogique et titre de publication.
6. Définir le traitement éditorial des quiz classés `Autre` et `Thème`.
7. Valider le cycle de vie commun des contenus, tout en gardant les états d'exécution propres à chaque format.

## 12. Hors périmètre de P0-02

- Aucune mise à jour de lignes en production.
- Aucune création de table ou colonne.
- Aucune migration Supabase.
- Aucun renommage de catégorie ou de compétence.
- Aucune fusion de quiz, exercices ou leçons.
- Aucun changement d'UUID, d'ID ou de relation.
- Aucun enrichissement rétroactif des tentatives, réponses ou notes.

P0-02 fournit le vocabulaire et les règles de référence. P0-03 devra établir une cartographie source → cible, avec les cas ambigus explicitement isolés, avant toute proposition d'implémentation.
