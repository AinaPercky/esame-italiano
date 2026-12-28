# Créer un sujet d’examen écrit au format JSON / JSONC

Ce guide décrit le format accepté par l’importateur **Importer JSONC** de l’espace enseignant (Examens écrits). Il concerne les examens écrits composites, indépendants des quiz et des examens oraux.

- **JSON** : format standard, sans commentaires ni virgule finale.
- **JSONC** : même structure, avec commentaires `//` ou `/* ... */` et virgules finales autorisés par l’importateur.
- Le fichier doit être encodé en UTF-8 et porter l’extension `.json` ou `.jsonc`.
- L’import crée un **nouveau brouillon**. Il ne publie pas le sujet et ne remplace pas un examen déjà enregistré.

Les PDF peuvent servir de référence pédagogique, mais l’import PDF automatique n’est pas pris en charge. Il faut recopier le contenu dans le JSON ou le saisir dans l’éditeur. Un document support peut être fourni sous forme de texte ou de lien HTTP/HTTPS.

## 1. Structure générale

Un sujet contient des paramètres généraux, puis un tableau `sections`. Chaque section contient ses consignes et ses questions.

```json
{
  "title": "Verifica A1",
  "description": "Examen écrit de compréhension et de langue.",
  "level": "A1",
  "target_language": "it",
  "instruction_language": "fr",
  "duration_minutes": 120,
  "class_ids": ["UUID_REEL_DE_CLASSE"],
  "opens_at": null,
  "closes_at": null,
  "display_scale": 100,
  "max_attempts": 1,
  "shuffle_sections": true,
  "shuffle_questions": true,
  "shuffle_options": true,
  "navigation_mode": "sequential",
  "show_score_after_publish": true,
  "show_corrections_after_publish": false,
  "integrity_settings": {
    "fullscreen": true,
    "warn_on_tab_switch": true,
    "watermark": false
  },
  "sections": [
    {
      "id": "comprehension",
      "title": "Compréhension écrite",
      "instructions": "Leggi il testo e rispondi alle domande.",
      "category": "Compréhension",
      "group_name": "Partie 1 – Lecture",
      "points": 15,
      "shuffle": true,
      "fixed_position": false,
      "support_text": "Marco vive a Roma. Ha vent'anni.",
      "support_url": "",
      "questions": []
    }
  ]
}
```

## 2. Paramètres du sujet

| Champ | Type | Règle / rôle |
|---|---|---|
| `title` | chaîne | Obligatoire : titre du sujet. |
| `description` | chaîne | Description facultative. |
| `level` | chaîne | Niveau, par exemple `A1`, `A2`, `B1`. |
| `target_language` | chaîne | Langue évaluée ; `it` pour l’italien. |
| `instruction_language` | chaîne | Langue des consignes ; par exemple `fr`. |
| `duration_minutes` | entier | Obligatoire, strictement supérieur à zéro. |
| `class_ids` | tableau de chaînes | Identifiants réels des classes ciblées. Au moins une classe doit être sélectionnée avant l’enregistrement. |
| `opens_at` | chaîne ISO 8601 ou `null` | Date/heure d’ouverture, facultative. |
| `closes_at` | chaîne ISO 8601 ou `null` | Date/heure de fermeture, facultative et postérieure à l’ouverture. |
| `display_scale` | nombre ou `null` | Échelle de présentation facultative, par exemple `100`. `null` conserve la note brute. |
| `max_attempts` | entier | Nombre de tentatives, de 1 à 10. |
| `shuffle_sections` | booléen | Autorise le mélange des sections. |
| `shuffle_questions` | booléen | Conservé pour compatibilité JSON ; le mélange des questions est désormais obligatoire et propre à chaque tentative. |
| `shuffle_options` | booléen | Autorise le mélange des options et des éléments à réordonner. |
| `navigation_mode` | chaîne | Conservé pour compatibilité ; l’examen utilise désormais une progression séquentielle sans retour. |
| `show_score_after_publish` | booléen | Autorise l’affichage du score après publication des résultats. |
| `show_corrections_after_publish` | booléen | Autorise l’affichage des corrections après publication. |
| `integrity_settings` | objet | Paramètres de suivi décrits ci-dessous. |
| `sections` | tableau | Obligatoire : au moins une section contenant des questions. |

### Paramètres d’intégrité

- `fullscreen` : conservé pour compatibilité ; le plein écran est désormais demandé systématiquement pendant l’épreuve.
- `warn_on_tab_switch` : journalise les changements d’onglet ou de focus.
- `watermark` : active le filigrane dissuasif.

Ces options ne remplacent pas une surveillance physique et ne garantissent pas à elles seules l’absence de fraude.

## 3. Structure d’une section

| Champ | Type | Règle / rôle |
|---|---|---|
| `id` | chaîne | Identifiant stable et unique dans le sujet. |
| `title` | chaîne | Obligatoire : titre de la section. |
| `instructions` | chaîne | Consignes facultatives. |
| `category` | chaîne | Catégorie libre, par exemple « Conjugaison ». |
| `group_name` | chaîne | Groupe facultatif pour regrouper visuellement plusieurs sections et les mélanger ensemble. |
| `points` | nombre | Plafond indicatif de la section ; `0` signifie sans plafond. |
| `shuffle` | booléen | Conservé pour compatibilité ; les questions sont mélangées automatiquement dans chaque section. |
| `fixed_position` | booléen | Si `true`, conserve la position de la section. |
| `support_text` | chaîne | Texte partagé par les questions de la section. |
| `support_url` | chaîne | Lien HTTP ou HTTPS vers un document externe. |
| `support_audio_url` | chaîne | URL HTTP/HTTPS d’un fichier MP3 partagé par toutes les questions de la section. |
| `support_audio_title` | chaîne | Titre affiché sur le lecteur MP3 de la section. |
| `support_audio_max_plays` | entier (`1..20`) ou `null` | Limite d’écoutes autorisées (`null` = illimité). |
| `support_audio_time_limit_seconds` | entier (`10..7200`) ou `null` | Temps conseillé/limite en secondes pour écouter/réécouter le MP3 et répondre à l’ensemble des questions de la section. |
| `questions` | tableau | Obligatoire : au moins une question. |

Un même texte de compréhension peut être placé dans `support_text` plutôt que répété dans chaque énoncé. Le lien `support_url` est facultatif ; les fichiers locaux et les téléversements directs de PDF ne sont pas pris en charge par ce champ.

### Compréhension orale par section (MP3 et questions groupées)

Lorsque `support_audio_url` est défini sur une section contenant **2 questions ou plus**, toutes les questions de cette section s’affichent ensemble sous le lecteur MP3 dans une grille à 2 colonnes (options `a / b / c / d`) avec un chronomètre commun pour la section, tout en conservant le mélange aléatoire des questions et l’isolation des corrigés côté serveur. La durée disponible pour la section respecte au minimum la somme des `time_limit_seconds` des questions (et le plafond `support_audio_time_limit_seconds` côté affichage). Requires `supabase/migrations/20261222090000_audio_listening_support.sql`.

### Compréhension écrite : plusieurs questions liées au même texte

Quand plusieurs questions portent sur **un seul texte**, créer une seule section de compréhension écrite et placer le texte commun dans `support_text`. Ajouter ensuite toutes les questions qui évaluent ce texte dans le tableau `questions` de cette même section. Ne pas recopier le texte dans chaque énoncé et ne pas créer une section par question.

Exemple : un texte suivi de trois questions de compréhension (QCM ou réponse texte) :

```json
{
  "id": "comprensione_testo",
  "title": "Compréhension écrite – Un texte, plusieurs questions",
  "instructions": "Leggi attentamente il testo e rispondi alle domande.",
  "category": "Compréhension écrite",
  "points": 12,
  "support_text": "Giulia abita a Bologna da tre anni. Ogni mattina prende l'autobus per andare al lavoro. Il sabato visita spesso i suoi genitori che vivono in un piccolo paese vicino alla città.",
  "questions": [
    {
      "id": "lecture_01",
      "type": "qcm",
      "prompt": "Da quanto tempo Giulia abita a Bologna?",
      "points": 4,
      "options": [
        { "id": "a", "label": "Da tre anni" },
        { "id": "b", "label": "Da tre mesi" },
        { "id": "c", "label": "Da un anno" }
      ],
      "answer_key": { "correctOptionId": "a" }
    },
    {
      "id": "lecture_02",
      "type": "qcm",
      "prompt": "Come va al lavoro?",
      "points": 4,
      "options": [
        { "id": "a", "label": "In macchina" },
        { "id": "b", "label": "In autobus" },
        { "id": "c", "label": "A piedi" }
      ],
      "answer_key": { "correctOptionId": "b" }
    },
    {
      "id": "lecture_03",
      "type": "text",
      "prompt": "Dove vivono i genitori di Giulia?",
      "points": 4,
      "answer_key": { "acceptedAnswers": ["In un piccolo paese vicino alla città"] }
    }
  ]
}
```

Le questions restent liées au même document-support grâce à leur section commune. Le parcours d'examen reste séquentiel : l'élève traite les questions l'une après l'autre, et le texte commun est présenté avec la section correspondante.

### Séparer les sections « verbes à trous » et « mots à trous »

Les deux formats doivent rester **distincts sur le plan pédagogique** :
- une section **Grammaire / Conjugaison** contient les questions `verbes_trous` ;
- une section **Vocabulaire** contient les questions `mots_trous`.

On peut regrouper plusieurs questions du même format dans sa section. En revanche, ne pas placer les questions `verbes_trous` et `mots_trous` dans une même section : le choix d'un infinitif suivi de sa conjugaison est une activité de grammaire, tandis que le placement d'un mot déjà fourni est une activité de vocabulaire.

#### Verbe à trous — `verbes_trous`

Le fonctionnement comporte deux actions obligatoires :
1. L'élève fait glisser un verbe à l'infinitif depuis la banque vers la phrase correspondante.
2. Une fois le verbe placé, un champ apparaît : l'élève écrit la forme conjuguée demandée par le sujet, le temps et le mode de la phrase.

Exemple de structure :

```json
{
  "id": "verbes_banque",
  "type": "verbes_trous",
  "prompt": "Scegli il verbo dalla banca e coniugalo nella frase.",
  "points": 4.5,
  "time_limit_seconds": 900,
  "verbes_trous": {
    "titre": "Quale verbo? Quale tempo?",
    "consigne": "Trascina il verbo all’infinito nella frase corretta, poi scrivi la forma coniugata.",
    "points_par_phrase": 1.5,
    "banque": ["essere", "andare", "svegliarsi"],
    "phrases": [
      { "id": "v1", "debut": "Domani noi ", "fin": " a Roma." },
      { "id": "v2", "debut": "Ieri Maria ", "fin": " presto." },
      { "id": "v3", "debut": "Di solito io ", "fin": " alle sette." }
    ]
  },
  "answer_key": {
    "phrases": [
      { "id": "v1", "verbe": "andare", "reponses": ["andremo"] },
      { "id": "v2", "verbe": "svegliarsi", "reponses": ["si è svegliata"] },
      { "id": "v3", "verbe": "essere", "reponses": ["sono"] }
    ]
  }
}
```

Règles :
- `banque` contient les infinitifs, sans doublons ; chaque verbe est utilisé une seule fois.
- Chaque phrase possède un identifiant unique, un `debut` et un `fin`.
- Chaque entrée du corrigé reprend exactement l'identifiant de sa phrase, le verbe attendu et une liste `reponses` des conjugaisons acceptées.
- Le barème de la question doit être égal à `phrases.length × points_par_phrase`. Le barème par phrase est réparti entre le choix du bon infinitif et la conjugaison correcte.
- Prévoir des contextes permettant d'identifier sans ambiguïté le sujet, le temps et le mode attendus.

#### Mot à trous — `mots_trous`

L'élève fait glisser chaque élément de la banque vers le trou correspondant. **Il ne conjugue pas les verbes** : les verbes de la banque restent sous la forme fournie. Le composant accepte également le déplacement tactile sur mobile.

Exemple de structure :

```json
{
  "id": "mots_banque",
  "type": "mots_trous",
  "prompt": "Completa le frasi con le parole della banca.",
  "points": 3,
  "time_limit_seconds": 180,
  "mots_trous": {
    "titre": "Completa le frasi",
    "consigne": "Trascina ogni parola nel buco corretto. Non coniugare i verbi. Usa ogni elemento una sola volta.",
    "points_par_phrase": 1,
    "banque": ["medico", "affitto", "riposarsi"],
    "phrases": [
      { "id": "m1", "debut": "Devo andare dal ", "fin": "." },
      { "id": "m2", "debut": "Pago l’", "fin": " ogni mese." },
      { "id": "m3", "debut": "Dopo il lavoro voglio ", "fin": "." }
    ]
  },
  "answer_key": {
    "phrases": [
      { "id": "m1", "mot": "medico" },
      { "id": "m2", "mot": "affitto" },
      { "id": "m3", "mot": "riposarsi" }
    ]
  }
}
```

#### Organiser les sections sans mélanger grammaire et vocabulaire

Créer une section « Grammaire / Conjugaison » contenant les questions `verbes_trous`, puis une autre section « Vocabulaire » contenant les questions `mots_trous`. Chaque section peut regrouper plusieurs questions de son propre type. Le moteur ne rassemble dans un même panneau que les questions d'un même format ; un mélange de `verbes_trous` et `mots_trous` dans une seule section n'est pas un regroupement valide.

### Export PDF du sujet côté professeur

Dans l'éditeur d'un examen écrit, le bouton **Télécharger le sujet PDF** génère une version imprimable A4 destinée aux élèves, inspirée de la mise en page du sujet Vianova Academy : titre et identité en première page, tableau récapitulatif des parties, durées, points et note, bandeaux bleu marine par partie, puis pagination en pied de page. Chaque exercice affiche sa durée, son nombre de points et le détail du barème lorsqu'il est défini : points par bonne réponse QCM, points par phrase pour les verbes à trous (répartition verbe/conjugaison), points par mot placé, notation partielle du réordonnement ou correction manuelle de l'expression écrite. Le PDF contient aussi les consignes, les textes-supports, les questions, les options et les banques de mots ou de verbes. Les éléments des exercices de réordonnement et les banques sont mélangés pour ne pas révéler leur ordre attendu. Les corrigés, clés de réponse et explications pédagogiques ne sont jamais imprimés. Le PDF est un export du sujet en cours dans l'éditeur ; il ne publie pas et n'enregistre pas l'examen.

## Note d’expression écrite corrigée par le professeur

Deux modes exclusifs sont possibles : (1) une question `expression_ecrite` dans une section, avec ses points inclus dans le total des questions et une correction manuelle par question ; dans ce cas, `expression_writing_max_points` doit rester à `0` ; (2) une note globale d’expression écrite séparée, configurée à `10` ou `20` (ou `0` pour la désactiver), sans question `expression_ecrite` dans les sections. Dans le second mode, les points des questions et la note globale séparée doivent totaliser exactement 100. Les modèles fournis utilisent ce second mode : A1 = 80 points de questions + expression écrite /20 ; L135 = 90 points de questions + expression écrite /10. La note globale séparée est saisie par le professeur ; la publication des résultats reste bloquée tant que cette note n’a pas été saisie pour chaque tentative concernée.

## Règles de rédaction des consignes pédagogiques

Un titre de rubrique ou un nom de notion ne constitue pas une consigne suffisante. Éviter les énoncés vagues comme « Grammaire », « Prépositions », « Conjugaison » ou « Vocabulaire » lorsqu'ils sont présentés seuls à l'élève.

Chaque section doit préciser l'opération attendue et chaque question doit, autant que possible, préciser :

1. **L'action** : compléter, conjuguer, remplacer, traduire, choisir, justifier, comparer, réordonner, etc.
2. **L'objet** : mot, verbe, pronom, préposition, phrase ou information du texte concerné.
3. **La règle ou le contexte** : présent de l'indicatif, COD/COI, préposition de lieu, accord en genre/nombre, sens du texte, etc.
4. **Le format de réponse** : un mot, une forme verbale, une option unique, une phrase complète ou une justification.
5. **Les contraintes utiles** : utiliser tous les éléments une seule fois, conserver le pronom réfléchi, ajouter l'article si nécessaire, répondre en italien, etc.

Exemples :

| Consigne trop vague | Consigne attendue |
|---|---|
| Prépositions | « Complète avec la préposition simple ou articulée qui indique la destination. » |
| Conjugaison | « Conjugue le verbe entre parenthèses au présent de l'indicatif et accorde-le avec le sujet. » |
| COD/COI | « Remplace le complément indiqué par le pronom direct (COD) ou indirect (COI) approprié. » |
| Vocabulaire | « Traduis en italien l'expression française complète. » |
| Réordonnement | « Réorganise tous les éléments, sans en oublier ni en répéter, pour former une phrase correcte. » |

Les consignes doivent rester adaptées au niveau CECRL : vocabulaire simple et direct en A1, formulation plus précise et nuancée à partir de B1. Ne pas donner la réponse dans l'énoncé, ni modifier le barème, le nombre de questions ou la difficulté uniquement pour reformuler une consigne.

## 4. Les six types de questions

Chaque question possède au minimum :

- `id` : identifiant stable et unique ;
- `type` : `qcm`, `text`, `reorder`, `verbes_trous`, `mots_trous` ou `expression_ecrite` ;
- `prompt` : énoncé non vide ;
- `points` : nombre strictement supérieur à zéro ;
- `time_limit_seconds` : temps individuel en secondes (1 à 3600 ; 17 s par défaut pour `qcm`/`reorder`, 32 s pour `text`/`verbes_trous`/`mots_trous`, et 900 s soit 15 min pour `expression_ecrite`) ;
- `answer_key` : clé de correction (`{}` pour une question corrigée manuellement ou une `expression_ecrite`).

Pour les détails propres aux deux exercices à banque, consulter aussi les guides [Verbes à trous](verbes-trous.md) et [Mots à trous](mots-trous.md). Ces deux types sont à placer dans des sections pédagogiques distinctes dans un examen composite.

Un modèle complet **prêt à copier et importer** contenant les 6 types de questions est disponible dans `src/data/written-exam-import-template.jsonc` ainsi que directement dans le panneau **Importer / coller JSON** de l’éditeur **Examens écrits** (boutons **Copier le modèle** et **Utiliser ce modèle**).

### Temps individuel et ordre anti-triche

Chaque question dispose de son propre compte à rebours via `time_limit_seconds`. À la fin du délai, la réponse déjà saisie est conservée et l’application passe automatiquement à la question suivante. Le chronomètre reprend au bon endroit si l’élève recharge la page ou reprend une tentative. La durée globale de l’examen reste une limite supérieure : si elle expire avant les chronomètres individuels, l’épreuve est remise.

L’ordre des questions est mélangé côté serveur à chaque tentative, indépendamment pour chaque élève. La progression est séquentielle : une seule question à la fois, sans retour en arrière ni accès direct à une autre question. Le corrigé n’est jamais envoyé pendant l’épreuve.

Exemple de question avec 12 secondes :

```json
{
  "id": "qcm_rapide",
  "type": "qcm",
  "prompt": "Scegli la risposta corretta.",
  "points": 1,
  "time_limit_seconds": 12,
  "options": [
    { "id": "a", "label": "Opzione A" },
    { "id": "b", "label": "Opzione B" }
  ],
  "answer_key": { "correctOptionId": "a" }
}
```

Lorsqu’un quiz est copié dans un examen, sa valeur `time_limit_seconds` est conservée. Si le quiz n’en définit pas, les valeurs par défaut du moteur de quiz sont reprises : 17 secondes pour les QCM/réordonnancements et 32 secondes pour les réponses texte/verbes à trous. Le professeur peut ensuite ajuster le temps de chaque question dans l’éditeur.

### 4.1. QCM et vrai/faux — `qcm`

Il faut au moins deux options. Chaque option possède un identifiant unique et un libellé. La bonne réponse est indiquée par l’identifiant de l’option, pas par son texte.

```json
{
  "id": "qcm_01",
  "type": "qcm",
  "prompt": "Marco vive a Roma. Vero o falso?",
  "points": 2,
  "time_limit_seconds": 30,
  "options": [
    { "id": "vero", "label": "Vero" },
    { "id": "falso", "label": "Falso" }
  ],
  "answer_key": {
    "correctOptionId": "vero"
  },
  "explanation": "Il testo indica che Marco vive a Roma."
}
```

Champs supplémentaires :
- `options` : tableau d’objets `{ "id": "...", "label": "..." }`.
- `answer_key.correctOptionId` : identifiant d’une option existante.
- `explanation` : explication facultative, affichable avec la correction selon les paramètres de publication.

### 4.2. Réponse texte — `text`

À utiliser pour les réponses courtes, traductions, conjugaisons, articles, prépositions, possessifs, antonymes et phrases à compléter.

**Réponse courte avec variantes acceptées :**

```json
{
  "id": "text_01",
  "type": "text",
  "prompt": "Quanti anni ha Marco?",
  "points": 1,
  "answer_key": {
    "acceptedAnswers": ["venti", "20"]
  }
}
```

`acceptedAnswers` est une liste de réponses acceptées. Plusieurs variantes peuvent être proposées. La comparaison normalise notamment la casse et les espaces.

**Question à plusieurs trous :**

```json
{
  "id": "text_02",
  "type": "text",
  "prompt": "Completa: Io ___ italiano e ___ un libro.",
  "points": 2,
  "blank_count": 2,
  "answer_key": {
    "answers": [
      ["sono"],
      ["ho"]
    ]
  }
}
```

Règles des questions à trous :
- `blank_count` indique le nombre de trous et doit être un entier positif.
- `answer_key.answers` contient exactement une liste de réponses pour chaque trou.
- Chaque liste peut contenir plusieurs variantes acceptées : par exemple `["un'amica", "un’amica"]`.
- Respecter l’ordre des trous dans l’énoncé.

### 4.3. Remise en ordre — `reorder`

Chaque élément possède un identifiant. La correction donne la séquence des identifiants dans l’ordre attendu.

```json
{
  "id": "reorder_01",
  "type": "reorder",
  "prompt": "Rimetti le parole nella frase corretta.",
  "points": 2,
  "items": [
    { "id": "mot_1", "text": "Io" },
    { "id": "mot_2", "text": "studio" },
    { "id": "mot_3", "text": "italiano" }
  ],
  "answer_key": {
    "correctOrder": ["mot_1", "mot_2", "mot_3"]
  }
}
```

Règles :
- Il faut au moins deux éléments.
- Les identifiants des éléments doivent être uniques.
- `correctOrder` doit contenir tous les identifiants, une seule fois chacun.
- La notation est partielle selon les positions correctement placées.

## 5. Correction manuelle

Pour une réponse qui nécessite l’appréciation de l’enseignant (par exemple une réponse de compréhension rédigée en quelques mots), ajouter :

```json
{
  "id": "comprehension_01",
  "type": "text",
  "prompt": "Perché Marco prende l'autobus?",
  "points": 2,
  "manual_review": true,
  "answer_key": {}
}
```

Avec `manual_review: true`, la question est envoyée à la correction de l’enseignant. Il n’est pas nécessaire de fournir une réponse automatique dans `answer_key`. Prévoir un barème clair dans l’énoncé ou les consignes pour faciliter une correction cohérente.

**Sécurité :** les clés `answer_key` et les explications ne sont pas envoyées au navigateur de l’élève pendant l’épreuve. Elles sont conservées séparément côté base de données.

## 6. Réutiliser une question d’un quiz

L’interface enseignant permet de copier les questions d’un quiz existant dans une section. Le sujet conserve une copie du contenu, des options/éléments, du barème et des réponses attendues. Les champs facultatifs `source_quiz_id` et `source_question_id` peuvent servir de références ; ils ne sont pas nécessaires pour créer un sujet JSON. Une modification ultérieure du quiz source ne modifie pas les questions déjà copiées dans l’examen.

## 7. Exemple complet minimal

Cet exemple peut être enregistré sous `examen-a1.json`. Remplacer `UUID_REEL_DE_CLASSE` par l’identifiant d’une classe existante avant l’enregistrement.

```json
{
  "title": "Mini-verifica A1",
  "description": "Exemple de sujet court.",
  "level": "A1",
  "target_language": "it",
  "instruction_language": "fr",
  "duration_minutes": 20,
  "class_ids": ["UUID_REEL_DE_CLASSE"],
  "opens_at": null,
  "closes_at": null,
  "display_scale": null,
  "max_attempts": 1,
  "shuffle_sections": false,
  "shuffle_questions": true,
  "shuffle_options": false,
  "navigation_mode": "free",
  "show_score_after_publish": true,
  "show_corrections_after_publish": false,
  "integrity_settings": {
    "fullscreen": false,
    "warn_on_tab_switch": true,
    "watermark": false
  },
  "sections": [
    {
      "id": "grammaire",
      "title": "Grammaire",
      "instructions": "Scegli la risposta corretta e completa la frase.",
      "category": "Grammaire",
      "group_name": "",
      "points": 3,
      "shuffle": true,
      "fixed_position": false,
      "support_text": "",
      "support_url": "",
      "questions": [
        {
          "id": "qcm_articolo",
          "type": "qcm",
          "prompt": "___ libro è interessante.",
          "points": 1,
          "options": [
            { "id": "il", "label": "il" },
            { "id": "la", "label": "la" },
            { "id": "lo", "label": "lo" }
          ],
          "answer_key": {
            "correctOptionId": "il"
          }
        },
        {
          "id": "text_verbo",
          "type": "text",
          "prompt": "Noi ___ (parlare) italiano.",
          "points": 1,
          "answer_key": {
            "acceptedAnswers": ["parliamo"]
          }
        },
        {
          "id": "reorder_frase",
          "type": "reorder",
          "prompt": "Rimetti la frase in ordine.",
          "points": 1,
          "items": [
            { "id": "a", "text": "italiano" },
            { "id": "b", "text": "Studio" },
            { "id": "c", "text": "io" }
          ],
          "answer_key": {
            "correctOrder": ["b", "c", "a"]
          }
        }
      ]
    }
  ]
}
```

## 8. Barème et calcul des points

- Le total brut du sujet est la somme des points des questions réellement présentes.
- Le champ `sections[].points` est un plafond indicatif. La valeur `0` signifie qu’aucun plafond n’est appliqué.
- Si le nombre de points des questions dépasse un plafond de section supérieur à zéro, la validation refuse le sujet.
- La note normalisée est facultative. Exemple : pour un total brut de 65 points et `display_scale: 100`, le résultat est ramené sur 100.
- Les questions corrigées manuellement sont évaluées par l’enseignant ; prévoir le temps nécessaire à cette correction.

## 9. Canevas JSON fournis dans l’application

- **L135** : 90 points et 90 minutes. Le canevas comporte 20 points de compréhension écrite, 50 points de grammaire, 10 points de vocabulaire et 10 points de réordonnement. Le texte source et les questions de compréhension sont à compléter avant publication. La production écrite et la production orale ne font pas partie de ce module.
- **A1** : 65 points et 120 minutes, avec une échelle /100 facultative. Le canevas contient compréhension, grammaire, vocabulaire et phrases à compléter. Il n’inclut pas de production écrite longue ni d’expression orale.

Le total réel reste calculé à partir des questions présentes. Si vous supprimez ou ajoutez des questions, vérifiez à nouveau le barème et la durée.

## 10. Importer le fichier dans l’application

1. Ouvrir l’espace enseignant, puis **Examens écrits**.
2. Cliquer sur **Nouvel examen**.
3. Dans l’éditeur, cliquer sur **Importer / coller JSON** pour ouvrir la zone d’importation.
4. Pour importer un fichier, utiliser **Fichier JSON/JSONC** et sélectionner le fichier `.json` ou `.jsonc` ; pour coller le contenu, copier le texte JSON/JSONC depuis votre éditeur, le coller dans la grande zone de texte, puis cliquer sur **Charger le sujet**.
5. Consulter le **Guide rapide** affiché dans cette zone ou ouvrir le guide complet si nécessaire.
6. Vérifier le titre, le niveau, la durée, les classes et les dates.
7. Vérifier chaque section, chaque énoncé, les points et les clés de correction.
8. Enregistrer le brouillon, puis utiliser l’action de publication lorsque le sujet est prêt.

L’importateur analyse le contenu JSON/JSONC, mais ne remplace pas la validation pédagogique : relisez systématiquement les réponses attendues, les variantes, le nombre de trous, les identifiants et le barème avant de publier.


## 11. Question « Verbes à trous avec banque » — `verbes_trous`

Ce type de question peut être utilisé dans `sections[].questions[]`. Il présente une banque de verbes : l’élève place un verbe dans chaque phrase, puis saisit sa conjugaison. La banque contient au moins autant de verbes que de phrases; les verbes supplémentaires sont des pièges.

### Structure JSON

Dans un examen composite, les données de présentation et la clé de correction sont séparées. La propriété `verbes_trous` contient les informations nécessaires à l’affichage. La propriété `answer_key.phrases` contient les réponses attendues, repérées par le même `id`.

```json
{
  "id": "verbes_01",
  "type": "verbes_trous",
  "prompt": "Presente indicativo – completa le frasi",
  "points": 6,
  "verbes_trous": {
    "titre": "Presente indicativo",
    "consigne": "Scegli un verbo dalla banca, poi scrivi la forma corretta.",
    "points_par_phrase": 3,
    "banque": ["parlare", "leggere", "dormire", "scrivere"],
    "phrases": [
      { "id": 1, "debut": "Io ", "fin": " italiano." },
      { "id": 2, "debut": "Noi ", "fin": " un libro." }
    ]
  },
  "answer_key": {
    "phrases": [
      { "id": 1, "verbe": "parlare", "reponses": ["parlo", "io parlo"] },
      { "id": 2, "verbe": "leggere", "reponses": ["leggiamo"] }
    ]
  }
}
```

### Règles et validation

- `verbes_trous.titre` et `verbes_trous.consigne` sont des chaînes de caractères.
- `points_par_phrase` vaut **3**. Le champ global `points` vaut donc le nombre de phrases multiplié par 3.
- `banque` est une liste de verbes sans doublon.
- `phrases` contient au moins une phrase et la banque contient au moins autant de verbes que de phrases.
- Chaque phrase possède un `id` unique, un `debut` et une `fin`.
- Chaque identifiant de phrase possède une entrée correspondante dans `answer_key.phrases` avec un `verbe` attendu et au moins une `reponses` acceptée.
- Chaque verbe attendu apparaît une seule fois et doit être présent dans la banque.
- Les réponses sont comparées sans tenir compte de la casse ni des espaces superflus; les accents restent significatifs.

### Barème

Chaque phrase rapporte 3 points : **1 point** si le verbe attendu est correctement placé et **2 points** si la conjugaison correspond à l’une des réponses acceptées. Une phrase sans verbe placé rapporte zéro. Les verbes pièges non utilisés ne rapportent aucun point.

Pour le format détaillé, le comportement de l’exercice et le diagramme de séquence, consultez [le guide Verbes à trous avec banque](verbes-trous.md).


## Réaffecter une classe, actualiser un sujet ou réinitialiser ses tentatives

Un sujet peut cibler une ou plusieurs classes. Dans l’éditeur, cochez les classes souhaitées puis enregistrez et publiez l’examen. Tant qu’aucune tentative n’a commencé, vous pouvez modifier le même examen et réutiliser l’un des deux canevas JSON. Pour appliquer un canevas à un examen existant, ouvrez **Modifier l’examen**, choisissez **Canevas → Utiliser le canevas L135** ou **Utiliser le canevas A1**, vérifiez les classes puis enregistrez et publiez. Le titre, les dates et les classes de l’examen sont conservés. Dès qu’une tentative existe, le sujet est verrouillé pour protéger les copies : créez alors un nouvel examen pour proposer un autre sujet.

La remise à zéro est séparée de la modification du sujet. Pour actualiser un sujet existant après le début des tentatives, clôturez-le, ouvrez **Résultats**, choisissez **Réinitialiser les tentatives** et confirmez. Cette opération supprime définitivement toutes les tentatives du sujet — y compris celles en cours — ainsi que leurs réponses, notes, résultats par rubrique et journaux d’intégrité. Une fois les tentatives supprimées, vous pouvez modifier le même examen, réappliquer un canevas et le publier à nouveau. La RPC n’autorise le reset que pour un sujet clôturé (`closed`) ou clôturé en attente de correction manuelle (`grading`); un examen encore ouvert ou planifié ne peut pas être effacé. Le sujet et ses affectations de classes sont conservés. La RPC `reset_written_exam_attempts` est ajoutée par `supabase/migrations/20261112000000_reset_written_exam_attempts.sql`.

### Erreur `save_written_exam_question_time_limits` / `PGRST202`

Cette erreur indique que PostgREST ne trouve pas le RPC dans le schéma Supabase courant. Appliquez toutes les migrations en attente, notamment `supabase/migrations/20261110000000_written_exam_question_timers.sql`. Si la migration est déjà présente mais que le cache est obsolète, exécutez `NOTIFY pgrst, 'reload schema';` dans le SQL Editor. La sauvegarde du sujet peut déjà avoir créé un brouillon avant cette erreur, mais ses durées individuelles n’ont pas été écrites; après réparation du schéma, rouvrez et réenregistrez ce même sujet.

## 12. Question « Mots à trous avec banque » — `mots_trous`

Ce type de question peut être utilisé dans `sections[].questions[]`. Il présente une banque de mots : l’élève place par **glisser-déposer** (ou par sélection tactile / clavier) le mot de la banque qui complète le trou de chaque phrase. La banque contient au moins autant de mots que de phrases ; les mots supplémentaires servent de pièges.

### Structure JSON

Dans un examen composite, les données affichées à l’élève (`mots_trous`) et le corrigé (`answer_key.phrases`) sont séparés et reliés par le même identifiant `id`.

```json
{
  "id": "mots_01",
  "type": "mots_trous",
  "prompt": "Al bar – completa le frasi con la parola giusta",
  "points": 3,
  "time_limit_seconds": 32,
  "mots_trous": {
    "titre": "Al bar in Italia",
    "consigne": "Glisse chaque mot dans le trou de la phrase correspondante.",
    "points_par_phrase": 1,
    "banque": ["caffè", "cornetto", "succo", "acqua"],
    "phrases": [
      { "id": 1, "debut": "La mattina bevo un ", "fin": " caldo." },
      { "id": 2, "debut": "Mangio un ", "fin": " alla crema." },
      { "id": 3, "debut": "Vorrei un ", "fin": " d'arancia." }
    ]
  },
  "answer_key": {
    "phrases": [
      { "id": 1, "mot": "caffè" },
      { "id": 2, "mot": "cornetto" },
      { "id": 3, "mot": "succo" }
    ]
  }
}
```

### Règles et validation

- `mots_trous.titre` et `mots_trous.consigne` sont des chaînes de caractères facultatives.
- `points_par_phrase` est un entier supérieur ou égal à **1** (`1` par défaut). Le champ global `points` doit être égal à `phrases.length × points_par_phrase`.
- `banque` est une liste de mots non vides, sans doublon.
- `phrases` contient au moins une phrase et `banque` contient au moins autant de mots que de phrases.
- Chaque phrase possède un `id` unique, un `debut` et une `fin`.
- Chaque identifiant de phrase possède une entrée correspondante dans `answer_key.phrases` avec un `mot` attendu unique et présent dans `banque`.
- `manual_review` doit être `false` (correction automatique).
- `time_limit_seconds` vaut **32 secondes** par défaut si le champ est omis.
- Les réponses sont normalisées sans tenir compte de la casse, des espaces superflus ni des variantes d’apostrophes ; les accents restent significatifs.

### Barème

Chaque phrase juste rapporte `points_par_phrase` point(s) (1 point par défaut). Une phrase vide ou contenant un mot déjà utilisé ailleurs dans la même question rapporte 0. Les mots pièges inutilisés ne rapportent aucun point.

Pour le format complet (Quiz, Exercices et Examens écrits), consultez [le guide Mots à trous avec banque](mots-trous.md).

## 13. Question « Expression écrite (texte long) » — `expression_ecrite`

Un même examen écrit peut contenir **une ou plusieurs** questions de type `expression_ecrite` aux côtés des questions de grammaire, compréhension, vocabulaire, QCM, réordonnement, `verbes_trous` et `mots_trous`.

### Structure JSON

```json
{
  "id": "ee_01",
  "type": "expression_ecrite",
  "prompt": "Racconta la tua giornata ideale in una città italiana (mattina, pomeriggio e sera).",
  "points": 15,
  "time_limit_seconds": 900,
  "manual_review": true,
  "answer_key": {},
  "explanation": "Barème indicatif : contenu (5 pts), structure (4 pts), grammaire (4 pts), lexique (2 pts)."
}
```

### Règles et comportement

- `manual_review` : **doit être `true`** (forcé automatiquement à l’import et à la sauvegarde).
- `answer_key` : objet vide `{}` (aucune correction automatique ; score automatique toujours égal à `0`).
- `time_limit_seconds` : durée dédiée en secondes (`1` à `3600`, **900 s / 15 min** par défaut).
- **Côté élève** : zone de texte longue multi-lignes sans limite de mots (compteur mots/caractères en direct), **copier/couper/coller/glisser-déposer et menu contextuel bloqués**, **correcteur automatique/orthographique/autocomplétion désactivés**, bouton **Valider**, et **enregistrement automatique de l’intégralité du texte saisi** si le temps s’écoule avant le clic sur « Valider ».
- **Côté professeur** : lecture du texte complet avec retours à la ligne conservés, compteur mots/caractères et saisie d’une note manuelle entre `0` et `points`.
- **Modèle copiable complet** : voir `src/data/written-exam-import-template.jsonc` (accessible aussi via le bouton **Copier le modèle** dans **Examens écrits → Importer / coller JSON**).
- **Base de données** : requiert l’application de la migration `supabase/migrations/20261221150000_written_exam_expression_ecrite.sql`.
