# Revue UI/UX — Expression écrite, examen étudiant

Périmètre : écran d'examen écrit côté étudiant, question d'expression écrite, intégration dans `StudentWrittenExamsView`, clavier italien et shell d'examen. Aucun contenu pédagogique, barème, minuterie, sauvegarde ou schéma de données ne doit être modifié.

## Contexte et parcours

L'étudiant lit la consigne et les éventuels documents, rédige une réponse longue dans un textarea, utilise si besoin les caractères italiens, suit le temps et le compteur, puis valide ou remet sa copie. Le parcours existe à la fois en question autonome et dans un groupe de questions.

## Constats issus de l'inspection du code

| ID | Sévérité | Zone | Preuve / emplacement | Comportement actuel et impact | Correction retenue |
|---|---|---|---|---|---|
| EE-01 | Moyenne | Saisie mobile | `ExpressionEcriteInput.tsx`, textarea en `text-[15px]` | Texte inférieur à 16 px sur mobile iOS, susceptible de déclencher le zoom automatique au focus et de perturber la rédaction. | Passer à 16 px minimum sur toutes les largeurs et renforcer le focus visible. |
| EE-02 | Moyenne | Clavier italien | `ItalianCharacterKeyboard.tsx` | Le conteneur porte un `aria-label` sans rôle de groupe explicite ; l'aide parle de « toucher » même sur ordinateur. | Utiliser un fieldset/legend, libellés neutres, cibles de 44 px et focus clavier visible. |
| EE-03 | Moyenne | Saisie longue | `ExpressionEcriteInput.tsx` | La zone a une hauteur minimale fixe et dépend du redimensionnement manuel ; l'espace utile varie fortement selon le viewport. | Utiliser une hauteur minimale proportionnelle au viewport, conserver le redimensionnement et permettre le scroll interne. |
| EE-04 | Faible | Cohérence du parcours | `StudentWrittenExamsView.tsx`, variante groupée | La variante groupée ne transmet pas le callback de journalisation des tentatives de copier/coller à l'input, contrairement à la variante autonome. | Transmettre le même callback d'intégrité dans les deux variantes, sans changer les règles de blocage. |
| EE-05 | Faible | Clavier partagé | `QuizClozeInput.tsx` | Le clavier mutualisé remplace l'ancien jeu de caractères pour tous les contextes du composant, pas uniquement les examens. | Conserver le jeu historique hors examen et activer le jeu italien ciblé dans l'examen. |

## Points préservés

- Compteur de mots et de caractères.
- Correcteur automatique, autocapitalisation et vérification orthographique désactivés.
- Blocage du copier/coller et du glisser-déposer.
- Sauvegarde locale, autosauvegarde à expiration, validation et règles de temps.
- Présentation existante et palette PerckyLingua.

## Vérification

Inspection statique du code et des points d'intégration. Aucun navigateur interactif, émulateur Android/iOS, lecteur d'écran ni capture avant/après n'est disponible dans cette session. Les tests TypeScript, build et tests de composants restent à exécuter après les modifications.

## Verdict

**Needs changes** — les améliorations de saisie et d'accessibilité ci-dessus sont appliquées dans cette branche, mais le verdict final dépend des tests runtime mobile/desktop et de la compilation.
