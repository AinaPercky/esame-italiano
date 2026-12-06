# P0-08C.8.33 — Revue CECR des ressources de vocabulaire

**Date :** 2026-12-06  
**Source :** Supabase production `italian_exam`, consultation SELECT uniquement.  
**Portée :** ressources de catégorie Vocabulaire dont le niveau CECR est NULL.

## 1. Inventaire

Le lot comporte **10 quiz** (254 questions) et **1 exercice publié** (10 questions, version courante 4), soit **11 ressources et 264 questions**.

| Ressource | ID | Questions | Thème constaté |
|---|---|---:|---|
| Come descrivere una persona | `7e89553d-0c46-44ac-9f4d-f39131b4d3fc` | 20 | Description physique, cheveux, apparence |
| I 100 nomi italiani più comuni – A1 avanzato | `4dc12453-616a-4742-88a9-80574e4f9cec` | 111 | Noms usuels et vocabulaire de base |
| I vocaboli della cucina | `ddd039a0-3000-4fac-a113-0b391dada084` | 20 | Ustensiles, ingrédients et cuisine |
| La cucina e le ricette | `707740ef-c7cc-40a1-ae4d-66a059c94b5c` | 10 | Ustensiles, actions, vocabulaire de recette et impératif |
| La cucina e le ricette | `quiz_1791818650435_hz6g` | 10 | Même contenu que le quiz précédent |
| Il ladro / il furto | `caf47199-fc0d-4f20-908d-b2539a39e018` | 40 | Vol, criminalité, acteurs et procédures |
| Una scuola per maghi | `d56e3211-9d87-4585-a993-d7433458bf7e` | 10 | Univers scolaire fantastique |
| Gli Animali | `quiz_animaux_01` | 4 | Animaux, régime alimentaire, habitat |
| L'economia italiana | `c4e26161-6091-43b7-8ff0-a7da36240d71` | 10 | Économie, inflation, commerce et calcul simple |
| Politica e Geopolitica | `f04551bb-2181-4ada-bace-a9267c9e1655` | 19 | Institutions, politique et géopolitique |
| L'economia italiana — Exercice | `fbb2b48e-18ee-4189-bac5-33de2d8fe625` | 10 | Même domaine lexical que le quiz économie |

Les 10 quiz totalisent 254 questions. L'exercice publié est en version 4 et contient 10 questions. Les 11 ressources ont un niveau absent dans la base.

## 2. Grille CECR provisoire fondée sur le contenu

| Domaine | Niveau à examiner | Motifs / réserves |
|---|---|---|
| Noms italiens les plus courants | A1, éventuellement A2 pour certains items | Traductions de noms de la vie quotidienne. Le code `CULTURA_ITALIANA` ne correspond pas au contenu lexical observé ; proposer une taxonomie vocabulaire général, sans modifier le code en base. Le titre « A1 avanzato » n'est pas une preuve suffisante à lui seul. |
| Description d'une personne | A1–A2 | Adjectifs physiques, cheveux, taille et verbes `essere/avere/portare`. |
| Cuisine et recettes (les deux quiz) | A2 provisoire | Ustensiles, ingrédients, verbes d'action, expressions de recette. Le quiz mélange également 2 domaines de compétence, dont l'impératif : thème principal cuisine, compétence secondaire conjugaison. |
| Vocabulaire de la cuisine | A1–A2 | Noms d'ustensiles, ingrédients et quantités en contexte. |
| Animaux | A1–A2 | Noms d'animaux et descriptions élémentaires ; seulement 4 questions, échantillon trop réduit pour une attribution ferme. |
| Criminalité / vol | B1 provisoire | Lexique spécialisé contextualisé dans des phrases et situations ; confirmer la complexité globale du lot, pas seulement le thème. |
| École fantastique | A2–B1 provisoire | Lexique moins fréquent, expressions et compréhension de définitions contextualisées. La difficulté est liée à l'univers fictif autant qu'au niveau linguistique. |
| Économie | B1–B2 à confirmer | Termes abstraits (pouvoir d'achat, inflation, exportations/importations) et compréhension de notions. La question de calcul ne suffit pas à établir le niveau linguistique. |
| Politique et géopolitique | B2 provisoire | Lexique abstrait et institutionnel, définitions et oppositions sémantiques. À confirmer par une revue complète des 19 questions. |

Ces niveaux sont des **hypothèses de travail**, pas des niveaux CECR validés. La difficulté thématique ne doit pas être confondue avec la complexité linguistique : un thème spécialisé peut être traité avec des phrases simples, et un thème quotidien avec une syntaxe plus complexe.

## 3. Observations taxonomiques

### 3.1 Vocabulaire général vs culture italienne

Le quiz `4dc12453-616a-4742-88a9-80574e4f9cec` porte sur des traductions de mots courants (« casa », « famiglia », « persona », « uomo »). Son `skill_code` actuel `CULTURA_ITALIANA` est un signal de taxonomie incohérente. Proposition : thème de vocabulaire général / noms fréquents, sous réserve de validation de la taxonomie cible.

### 3.2 Cuisine et impératif

Les deux quiz « La cucina e le ricette » contiennent les codes `LESSICO_CUCINA` et `IMPERATIVO`. Conserver cuisine comme thème principal et impératif comme compétence secondaire ; ne pas réduire la ressource à une seule dimension si le modèle permet les relations multiples.

### 3.3 Ressources économiques parallèles

Le quiz `c4e26161-6091-43b7-8ff0-a7da36240d71` et l'exercice `fbb2b48e-18ee-4189-bac5-33de2d8fe625` traitent du même domaine et partagent le code `LESSICO_ECONOMIA`. Leur relation pédagogique est plausible, mais l'identité ou la duplication de contenu n'a pas été établie dans cette étape.

### 3.4 Doublon de cuisine déjà confirmé

Les quiz `707740ef-c7cc-40a1-ae4d-66a059c94b5c` et `quiz_1791818650435_hz6g` ont déjà été comparés dans l'étape P0-08C.8.26 : les questions sont identiques après neutralisation des identifiants internes. L'audit de dépendances P0-08C.8.27 n'a trouvé aucune référence directe dans les tables examinées, mais cela ne constitue pas une autorisation de suppression. **Conserver les deux IDs et leurs historiques.**

## 4. Qualité et points à revoir

- Le quiz Animaux ne contient que 4 questions : niveau peu robuste à déterminer.
- Le quiz des 100 noms contient 111 questions : il faut vérifier la cohérence des distracteurs et des catégories lexicales, ainsi que le rattachement du code culturel.
- Les questions économiques mélangent compréhension lexicale et notions disciplinaires ; vérifier que les réponses évaluent bien l'italien et non des connaissances économiques préalables.
- La politique/géopolitique et la criminalité nécessitent une validation du registre, des collocations et du contexte.
- Les deux quiz cuisine identiques doivent rester séparés tant qu'une décision de gouvernance et une analyse complète des historiques ne sont pas établies.

## 5. Décisions proposées

1. Maintenir les 11 ressources et tous leurs IDs.
2. Ne pas écrire les niveaux provisoires dans Supabase.
3. Soumettre à validation humaine les hypothèses A1 à B2 du tableau.
4. Corriger la taxonomie du quiz des 100 noms dans un futur manifeste de remédiation, sans réécriture immédiate du code en base.
5. Modéliser cuisine comme thème et impératif comme compétence secondaire lorsque le modèle le permet.
6. Conserver la relation thématique entre le quiz et l'exercice d'économie sans les considérer comme doublons.
7. Garder les deux quiz cuisine identiques séparément, sans suppression ni fusion.

## 6. Sécurité et portée

Toutes les opérations Supabase de cette étape sont des requêtes `SELECT`. Aucune modification, suppression, fusion, migration ou affectation n'a été exécutée. Les statuts de publication n'ont pas été modifiés. Le présent document est une revue préparatoire et ne constitue pas une validation CECR définitive.
