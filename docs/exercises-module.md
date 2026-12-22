# Module Exercices — PerckyLingua

## Architecture

The exercise feature is separate from graded quizzes and written exams. It reuses the existing question model and student controls where compatible, while keeping independent exercise versions, attempts, answers, scoring, and class assignments.

- React teacher workspace: src/views/ExercisesAdminView.tsx
- React student player: src/views/ExercisesStudentView.tsx
- Supabase access layer: src/services/exerciseService.ts
- Database migration: supabase/migrations/20261113000000_exercises_module.sql

## Rules

- Only the configured teacher account can create, edit, publish, archive, and inspect exercise attempts.
- A student can start an exercise only when it is published and assigned to one of the student's current classes.
- Every question must define a positive time_limit_seconds.
- The database sets each question deadline. Refreshing the page does not restart the timer.
- A validated answer is immutable for that attempt. The correction is returned only after submission or timeout.
- The correction screen is untimed. The student explicitly advances to start the next question's timer.
- Attempts are independent and unlimited. Exercise scores are not added to quiz grades or official exams.
- Exercise content is versioned. Existing attempts remain linked to the exact version used at their start.

## JSON format

~~~json
{
  "schema": "perckylingua.exercise",
  "schema_version": 1,
  "metadata": {
    "title": "Il presente indicativo",
    "description": "Esercizio di ripasso",
    "category": "Conjugaison",
    "level": "A1"
  },
  "questions": [
    {
      "id": "q1",
      "type": "qcm",
      "question": "Qual è la forma corretta?",
      "options": ["io sono", "io sei", "io è"],
      "correct_answer": "io sono",
      "points": 1,
      "competency": "Reconnaître et employer les formes du présent de l’indicatif",
      "skill_code": "PRESENT_INDICATIVE_FORMS",
      "time_limit_seconds": 20,
      "explanation": "La prima persona singolare è sono."
    }
  ]
}
~~~

Import validates the schema version, supported question types, and mandatory positive timers. Import creates a draft; class assignments and publication must be selected in the teacher workspace. Export contains exercise content only, never students, attempts, answers, grades, or class membership.

## Quiz interoperability

- Quiz → Exercise creates a new exercise draft. The original quiz and its history are not modified.
- Existing quiz question timers are preserved. If a quiz has no explicit timer, the current quiz default is used and shown in the editable JSON preview for teacher confirmation.
- Exercise → Quiz creates a separate quiz through the existing quiz persistence service. Exercise attempts and versions are not copied.
- Question content is copied; publication, classes, and access are configured independently.

## Deployment

1. Review the SQL migration in this branch.
2. Apply the migration to the intended Supabase project only after reviewing the teacher email check in exercise_is_teacher().
3. Build and run the app tests.
4. Verify teacher create/publish/archive, class access, each question type, timeout, refresh/resume, repeated attempts, JSON import/export, and both conversion directions.

The migration is intentionally committed as a file only; it is not automatically applied to the production database.


## Soumission groupée (migration 20261120200000)

Les nouvelles tentatives utilisent désormais le parcours groupé :

- `start_exercise_attempt_batch` crée la tentative et retourne en une seule réponse toutes les questions nettoyées, dans l’ordre aléatoire figé côté serveur ; les clés de réponse et explications restent dans la version privée.
- Les réponses et l’index courant sont conservés dans IndexedDB pendant le parcours. Le navigateur n’appelle plus PostgreSQL à chaque validation ou changement de question.
- `submit_exercise_attempt_batch` reçoit les réponses de la tentative, recalcule les notes avec `exercise_grade_question`, écrit les lignes de détail et clôt la tentative dans une transaction.
- Chaque question possède son propre chronomètre indépendant. Le serveur démarre son échéance au moment où la question est activée ; le temps inutilisé est perdu et n'est jamais transféré à la question suivante.
- `advance_exercise_attempt_batch` enregistre la réponse validée puis démarre le chronomètre complet de la question suivante côté PostgreSQL. L'index actif et l'échéance ne sont jamais déterminés par le brouillon du navigateur.
- `evaluate_exercise_attempt_question` n'accepte que la question actuellement ouverte. La réponse et son état (dans le délai / expirée) sont figés lors de la validation ; l'écran de correction reste sans limite de temps.
- La remise finale n'accepte que la dernière question active. Les réponses aux questions précédentes sont reprises depuis les enregistrements serveur, et une réponse tardive ne peut pas être notée comme correcte.
- Les tentatives historiques non groupées continuent d'utiliser les RPC individuelles. Les tentatives groupées déjà en cours au moment du déploiement doivent être terminées ou contrôlées avant l'application de cette migration.

Les RPC groupées sont réservées au rôle `authenticated`. La migration doit être appliquée avant de publier la nouvelle version du frontend.

## Type « Mots à trous avec banque » (`mots_trous`)

Le module Exercices prend également en charge le type `mots_trous` (glisser-déposer d’une banque de mots vers le trou de chaque phrase, avec pièges possibles).

~~~json
{
  "id": "q_mots_1",
  "type": "mots_trous",
  "question": "Completa le frasi con le parole della banca",
  "points": 3,
  "time_limit_seconds": 32,
  "mots_trous": {
    "titre": "Al bar in Italia",
    "consigne": "Glisse chaque mot dans le trou de la phrase correspondante.",
    "points_par_phrase": 1,
    "banque": ["caffè", "cornetto", "succo", "acqua"],
    "phrases": [
      { "id": 1, "debut": "La mattina bevo un ", "fin": " caldo.", "mot": "caffè" },
      { "id": 2, "debut": "Mangio un ", "fin": " alla crema.", "mot": "cornetto" },
      { "id": 3, "debut": "Vorrei un ", "fin": " d'arancia.", "mot": "succo" }
    ]
  },
  "explanation": "Vocabulaire courant du petit-déjeuner italien."
}
~~~

- `points` doit correspondre à `phrases.length × points_par_phrase` (`points_par_phrase` vaut `1` par défaut).
- `banque` contient au moins autant de mots que de phrases, sans doublon ; chaque `mot` attendu est unique et appartient à `banque`.
- Côté élève, `exercise_sanitize_question_for_batch` et `exercise_question_for_student` suppriment le champ `mot` de chaque phrase avant envoi. La correction et le score sont calculés côté PostgreSQL par `exercise_grade_question` (voir `docs/mots-trous.md`).



## Métadonnées de compétence (quiz et exercices)

Chaque question peut documenter sa cible pédagogique avec deux champs facultatifs, compatibles avec les anciens JSON :

- `competency` : formulation lisible par l’enseignant de la compétence précise travaillée (verbe d’action + notion/contexte). Exemple : `Remplacer un complément d’objet direct par le pronom COD adapté`.
- `skill_code` : identifiant stable, en majuscules `SNAKE_CASE`, sans accent ni espace, réutilisé pour regrouper les résultats dans les diagnostics. Exemple : `OBJECT_PRONOUNS_DIRECT`.

Exemple de question :

```json
{
  "id": "q_cod_01",
  "type": "qcm",
  "question": "Scegli il pronome corretto: Vedo Maria. ___ vedo.",
  "options": ["La", "Le", "Li"],
  "correct_answer": "La",
  "points": 1,
  "time_limit_seconds": 20,
  "competency": "Remplacer un complément d’objet direct féminin singulier par le pronom COD adapté",
  "skill_code": "OBJECT_PRONOUNS_DIRECT"
}
```

Règles :

1. Ces champs sont facultatifs : leur absence ne bloque ni l’import, ni la lecture, ni la correction des anciens quiz/exercices.
2. Renseigner les deux champs lorsque la compétence est connue. Ne pas inventer une compétence à partir du seul titre ou du niveau CECRL.
3. Garder le même `skill_code` pour une compétence identique dans les quiz et les exercices ; créer un nouveau code seulement si la compétence évaluée est réellement distincte.
4. `competency` décrit l’objectif mesurable de la question, pas la réponse attendue ni la catégorie générale (ex. « Grammaire »).
5. `error_categories` et `error_category_map` restent facultatifs et réservés à une définition validée par l’enseignant ; ne pas les générer automatiquement.
6. Lors d’une conversion quiz ↔ exercice, conserver ces métadonnées sans modifier les contenus, notes ou tentatives d’origine.

## Écoute MP3 et questionnaires groupés

Le module Exercices prend en charge l’import de fichiers audio MP3 (bucket `learning-audio`, `.mp3` jusqu’à 20 Mo ou URL HTTP/HTTPS) et le regroupement de plusieurs questions autour d’un même enregistrement.

Champs facultatifs portés sur chaque question de `questions[]` :

| Champ | Type | Rôle |
|---|---|---|
| `audio_track_id` | chaîne | Identifiant stable regroupant les questions qui partagent le même fichier audio (ex. `aud-1`). |
| `audio_url` | chaîne | URL HTTP/HTTPS du fichier MP3. |
| `audio_title` | chaîne | Titre affiché sur le lecteur audio. |
| `audio_filename` | chaîne | Nom de fichier facultatif. |
| `audio_max_plays` | entier (`1..20`) ou `null` | Nombre maximal d’écoutes autorisées (`null` = illimité). |
| `audio_time_limit_seconds` | entier (`10..7200`) ou `null` | Durée commune en secondes pour écouter/réécouter le MP3 et répondre à tout le groupe. |

```json
{
  "id": "q_audio_1",
  "type": "qcm",
  "question": "Dove si svolge il dialogo?",
  "options": ["Al bar", "In stazione", "In banca"],
  "correct_answer": "Al bar",
  "points": 1,
  "time_limit_seconds": 30,
  "audio_track_id": "aud-bar",
  "audio_url": "https://.../learning-audio/exercises/dialogue-bar.mp3",
  "audio_title": "Dialogue au bar",
  "audio_max_plays": 3,
  "audio_time_limit_seconds": 240
}
```

Comportement :
- **Interface enseignant** : le panneau **Pistes audio MP3** permet d’importer un ou plusieurs MP3, de remplacer un fichier sans détacher les questions liées, d’ajouter une question liée ou de rattacher en un clic les questions sans audio. La durée réelle du MP3 est détectée avec une suggestion de durée de groupe.
- **Interface élève** : lorsque 2 questions ou plus partagent le même `audio_track_id` (ou la même `audio_url`), elles restent contiguës lors du mélange, s’affichent ensemble sous le lecteur MP3 dans une grille à 2 colonnes (choix `a / b / c / d`) et partagent un chronomètre commun. Si `audio_time_limit_seconds` est omis (ou inférieur à la durée du MP3), le minuteur s’ajuste automatiquement côté élève à la durée réelle de l’audio plus une marge de réécoute et de réponse.
- **Base de données** : requiert l’application de `supabase/migrations/20261222090000_audio_listening_support.sql` (bucket `learning-audio`, politiques RLS et conservation de `audio_url` lors de l’assainissement élève).

