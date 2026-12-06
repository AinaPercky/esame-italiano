# P0-08C.8.34 — Revue CECR des ressources « Thème » et « Fonctions du langage »

## Périmètre et méthode

Revue documentaire fondée sur des lectures SQL en lecture seule de la base Supabase de production. Aucune donnée n'a été modifiée. Les niveaux proposés sont des hypothèses pédagogiques et ne doivent pas être écrits dans les champs `level` sans validation humaine.

Le relevé de toutes les catégories de quiz sans niveau confirme :
- Conjugaison : 15 quiz, 329 questions
- Fonctions du langage : 1 quiz, 10 questions
- Grammaire : 23 quiz, 561 questions
- Thème : 2 quiz, 25 questions
- Vocabulaire : 10 quiz, 254 questions

Le périmètre de cette étape comprend les 3 quiz (35 questions) des catégories « Thème » et « Fonctions du langage ». Aucun exercice sans niveau ne relève de ces catégories dans l'inventaire précédent.

## 1. Fonctions du langage

### `c9ba77ab-2d17-43fe-bc58-0f3ec04a185a` — Che ore sono? La lettura dell'ora

- Catégorie actuelle : Fonctions du langage
- Statut : closed
- 10 questions
- Compétence déclarée : lire et exprimer l'heure
- Code dominant : `ORARIO`
- Types : QCM et réponses textuelles

**Contenu observé**
- Demander l'heure (« Che ore sono? ») et demander à quelle heure (« A che ora? »).
- Employer « È l'una » et « Sono le… ».
- Exprimer les quarts, la demie et les minutes avant l'heure suivante.
- Comprendre une heure exprimée en italien et produire des réponses écrites.

**Proposition**
- Fonction principale : demander, comprendre et donner l'heure.
- Niveau CECR : A1 comme hypothèse de travail, à confirmer par validation pédagogique.
- Taxonomie secondaire possible : nombres/heures et structures être au singulier/pluriel.

**Points de vigilance**
- Le quiz est cohérent avec la catégorie « Fonctions du langage ».
- Les questions couvrent à la fois la compréhension et la production écrite.
- Vérifier que le barème de réponse textuelle accepte les variantes équivalentes (« e un quarto », « e quindici », etc.) sans pénaliser une formulation correcte.

## 2. Thème

### `72c4d42c-89f1-4aad-8e97-4e5b8681e263` — Cultura generale: L'Italia

- Catégorie actuelle : Thème
- Statut : closed
- 5 questions
- Code dominant : `CULTURA_ITALIANA`
- Domaine : géographie, monuments, monnaie et culture italienne

**Contenu observé**
Questions de connaissances générales : capitale de l'Italie, mer bordant le pays, monument de Pise, monnaie utilisée et auteur de la Joconde.

**Proposition**
- Thème principal : culture et civilisation italiennes (`CULT_ITALIA`).
- Niveau linguistique : A1–A2 à titre indicatif seulement.
- Ne pas déduire un niveau CECR de la difficulté des connaissances culturelles : la réussite dépend aussi des connaissances préalables de l'apprenant.
- Conserver le code de compétence existant comme donnée source ; documenter séparément toute proposition de normalisation de code.

**Points de vigilance**
- Le contenu évalue principalement des connaissances culturelles et la compréhension de questions simples.
- Le niveau de langue des consignes est élémentaire, mais cela ne suffit pas à attribuer un niveau global au quiz.
- Distinguer explicitement compétence linguistique et savoir culturel dans la taxonomie.

### `91dd6907-b64e-4208-bcc6-8c3cf2412861` — La cucina e il cibo

- Catégorie actuelle : Thème
- Statut : closed
- 20 questions
- Code dominant : `LESSICO_CUCINA`
- Domaine : vocabulaire et compréhension d'une recette

**Contenu observé**
- Lexique des ustensiles, ingrédients et actions culinaires.
- Compréhension d'informations explicites d'une recette de ragù.
- Organisation chronologique des étapes.
- Présent indicatif de verbes tels que « cuocere », « condire », « togliere » et « sbucciare ».
- Accent tonique et connecteurs d'organisation.

**Proposition**
- Thème principal : cuisine et alimentation.
- Niveau CECR : A2 provisoire, à confirmer après validation de la longueur et de la complexité du texte source ainsi que du niveau lexical attendu.
- Compétences secondaires : compréhension écrite, lexique culinaire, présent indicatif, accent tonique et connecteurs chronologiques.

**Points de vigilance**
- La compétence déclarée est parfois très large et ne décrit pas précisément les items de conjugaison ou de phonologie.
- Le quiz mélange plusieurs objectifs. Conserver le thème cuisine comme classification principale, mais ne pas considérer toutes les questions comme une mesure homogène d'une seule compétence.
- Vérifier le texte intégral de la recette et son accessibilité linguistique avant de confirmer A2.
- Les questions de conjugaison doivent être interprétées comme des compétences secondaires et non comme preuve que le quiz est un quiz de conjugaison.

## 3. Synthèse de classification proposée

| Ressource | Thème / fonction principale | Compétences secondaires | Niveau proposé |
|---|---|---|---|
| Che ore sono? | Fonction : demander et donner l'heure | Nombres, structures « è/sono » | A1 |
| Cultura generale: L'Italia | Culture italienne | Compréhension de questions simples | A1–A2 linguistique indicatif ; niveau non déterminable par la culture seule |
| La cucina e il cibo | Cuisine et alimentation | Compréhension écrite, lexique, présent, accent tonique, connecteurs | A2 provisoire |

## 4. Décisions à faire valider

1. Valider ou ajuster l'hypothèse A1 pour « Che ore sono? ».
2. Confirmer que « Cultura generale: L'Italia » doit être classé dans un thème de culture/civilisation, avec niveau CECR non déterminé par les seules connaissances culturelles.
3. Examiner la recette complète de « La cucina e il cibo » avant de confirmer A2.
4. Décider si les compétences secondaires doivent être stockées comme relations multiples plutôt que surcharger le thème principal.

## 5. Garanties d'intégrité

- Aucun INSERT, UPDATE, DELETE, DDL ou migration exécuté.
- Aucun niveau CECR de production modifié.
- Aucun identifiant de quiz supprimé, fusionné ou remplacé.
- Les trois identifiants d'origine sont conservés dans cette revue.
- Cette PR est documentaire et ne modifie pas le comportement applicatif.

## 6. Étape suivante

P0-08C.8.35 : consolider les revues CECR par catégorie dans un manifeste global de validation humaine, contrôler les 57 ressources sans niveau et préparer une matrice de décisions sans écrire en base.
