# P0-08C.8.24 — Proposition de taxonomie des thèmes pédagogiques

**Statut :** proposition documentaire à valider — aucune donnée de production modifiée  
**Périmètre :** inventaire existant de PerckyLingua (leçons, quiz, exercices)  
**Langue actuellement enregistrée :** italien (`it`)

## 1. Objectif

Construire une taxonomie stable qui permette de classer les ressources pédagogiques sans créer un thème par ressource. Plusieurs leçons, quiz et exercices peuvent relever du même thème. Le thème décrit le savoir ou la compétence ciblée, tandis que le type de ressource reste une dimension séparée.

Hiérarchie cible :

1. Langue (`pedagogical_languages`)
2. Domaine pédagogique (`pedagogical_domains`)
3. Thème (`pedagogical_topics`, rattaché à une langue et à un domaine)
4. Ressource pédagogique (`pedagogical_resources`) puis liaison vers une leçon, un quiz ou un exercice
5. Métadonnées transversales : niveau CECRL, difficulté et objectif

Les niveaux CECRL et la difficulté ne doivent pas être confondus : A1/A2/B1/B2 décrivent le niveau linguistique ; D1 à D5 décrivent la difficulté de l'activité.

## 2. État observé en production (lecture seule)

| Élément | Nombre / état |
|---|---:|
| Langues | 1 — italien (`it`) |
| Domaines actifs | 8 |
| Objectifs actifs | 7 |
| Difficultés | 5 (D1 à D5) |
| Thèmes pédagogiques | 0 |
| Leçons | 7 |
| Quiz | 86 |
| Exercices | 13 |
| Total de ressources inventoriées | 106 |

Domaines déjà présents :
- `COMPR` — Compréhension
- `CONJ` — Coniugazione
- `CULT` — Cultura
- `EXPR` — Espressione
- `FONC` — Fonologia
- `GRAM` — Grammatica
- `ORTHO` — Ortografia
- `VOC` — Vocabolario

Aucun nouveau domaine n'est proposé à ce stade. La proposition réutilise le référentiel existant.

## 3. Proposition de thèmes

Les codes ci-dessous sont des **codes candidats**, pas des identifiants déjà créés. Les libellés sont volontairement explicites et réutilisables par plusieurs types de ressources.

### 3.1 Grammaire — `GRAM`

| Code candidat | Libellé proposé | Ressources observées / exemples |
|---|---|---|
| `GRAM_ARTICOLI` | Articles italiens | Quiz sur les articles déterminatifs ; à distinguer des adjectifs |
| `GRAM_POSSESSIVI_DIMOSTRATIVI` | Adjectifs possessifs et démonstratifs | Quiz sur `questo/quello` et les possessifs |
| `GRAM_PRONOMI_COD_COI` | Pronoms directs et indirects (COD/COI) | Leçon COD/COI, 4 exercices et plusieurs quiz |
| `GRAM_PREPOSIZIONI` | Prépositions italiennes | Quiz sur les prépositions simples et leur emploi |
| `GRAM_INTERROGATIVI` | Mots interrogatifs | Quiz sur les mots interrogatifs italiens |
| `GRAM_PIACERE` | Construction grammaticale du verbe `piacere` | Quiz de base et intermédiaire ; vérifier le périmètre exact des questions |

### 3.2 Conjugaison — `CONJ`

| Code candidat | Libellé proposé | Ressources observées / exemples |
|---|---|---|
| `CONJ_PRESENTE_INDICATIVO` | Présent de l’indicatif et auxiliaires | Leçon sur les trois conjugaisons, séries d’exercices et quiz |
| `CONJ_PASSATO_PROSSIMO` | Passato prossimo | 2 leçons, exercices et série de quiz ; auxiliaires, participes et accords |
| `CONJ_PROGRESSIVO_IMPERATIVO` | Présent progressif et impératif | Leçon et quiz sur `stare + gerundio` et l’impératif |
| `CONJ_TEMPI_MISTI` | Combinaison des temps verbaux | Quiz mêlant présent, passato prossimo et présent progressif |

### 3.3 Vocabulaire — `VOC`

| Code candidat | Libellé proposé | Ressources observées / exemples |
|---|---|---|
| `VOC_NUMERI_OPERAZIONI` | Nombres et opérations | Série A1 sur les nombres, leur écriture et les opérations |
| `VOC_CUCINA_ALIMENTI` | Cuisine, aliments et recettes | Quiz sur la cuisine, les aliments et les recettes |
| `VOC_DESCRIZIONE_PERSONA` | Description physique et caractère | Leçon et quiz « Come descrivere una persona » |
| `VOC_PROFESSIONI` | Métiers et professions | Leçon « I mestieri e le professioni » |
| `VOC_ANIMALI` | Animaux et caractéristiques | Quiz sur le lexique animalier |
| `VOC_ECONOMIA` | Économie | Quiz et exercice sur le vocabulaire économique |
| `VOC_POLITICA_GEOPOLITICA` | Politique et géopolitique | Quiz de vocabulaire avancé |
| `VOC_FURTO_SICUREZZA` | Vol, enquête et sécurité | Quiz B1 sur le lexique du vol et de la sécurité |
| `VOC_LESSICO_COMUNE` | Vocabulaire courant | Ressource sur les noms italiens courants ; à préciser après contrôle du contenu |

### 3.4 Culture — `CULT`

| Code candidat | Libellé proposé | Ressources observées / exemples |
|---|---|---|
| `CULT_ITALIA` | Culture et société italiennes | Quiz de culture générale sur l’Italie, sa géographie, son histoire et sa culture |

### 3.5 Expression — `EXPR`

| Code candidat | Libellé proposé | Ressources observées / exemples |
|---|---|---|
| `EXPR_ORA` | Demander et donner l’heure | Quiz « Che ore sono? » ; fonction communicative à rattacher à Expression |

## 4. Domaines sans thème proposé pour le moment

Les domaines `COMPR` (Compréhension), `FONC` (Fonologia) et `ORTHO` (Ortografia) sont conservés, mais aucun thème n'est créé sans ressource clairement identifiée dans l'inventaire actuel. Ils pourront être alimentés lorsque des ressources correspondantes existeront.

Le domaine `EXPR` est conservé et reçoit un premier thème fonctionnel. La description d'une personne est provisoirement classée en vocabulaire car les ressources observées portent principalement sur le lexique descriptif ; une éventuelle double catégorisation ne doit pas être simulée par deux thèmes identiques.

## 5. Règles de classement recommandées

1. Un thème représente un concept pédagogique cohérent, pas un titre de quiz ou un numéro d'exercice.
2. Plusieurs ressources de familles différentes peuvent partager un thème.
3. Le domaine représente la nature principale de l'apprentissage : grammaire, conjugaison, vocabulaire, culture, expression, etc.
4. Le niveau CECRL reste une métadonnée de la ressource. Il ne doit pas être intégré dans le code du thème.
5. La difficulté D1–D5 reste distincte du niveau CECRL.
6. Les tests techniques de validation du moteur de notation ne sont pas des ressources pédagogiques et doivent rester hors du catalogue pédagogique.
7. Les ressources dont le thème ne peut pas être établi à partir du titre et de la description doivent être marquées « à examiner », jamais classées automatiquement.
8. Ne pas fusionner des ressources uniquement parce que leurs titres sont proches : vérifier les contenus et préserver leurs identifiants.
9. Les catégories historiques des tables `lessons`, `quizzes` et `exercises` ne sont pas les codes de domaine du registre. Leur normalisation devra être une étape distincte et contrôlée.

## 6. Points de qualité à traiter avant l'intégration

- **Niveaux manquants :** l'inventaire précédent a identifié 57 ressources sans niveau CECRL (51 quiz et 6 exercices). Ne pas déduire automatiquement le niveau depuis la difficulté ou le titre.
- **Catégories hétérogènes :** les valeurs historiques mélangent français et italien, majuscules/minuscules et catégories différentes (`Grammaire`, `grammaire`, `Conjugaison`, `fonction`, `Vocabulaire`). Le rattachement au domaine doit être validé par le contenu.
- **Doublons de titres :** deux paires de quiz ont des titres normalisés identiques. Ce constat ne prouve pas un doublon de contenu ; aucune fusion ni suppression n'est proposée.
- **Ressources composites :** un quiz de test de niveau ou un quiz mêlant plusieurs notions ne doit pas être forcé dans un thème unique sans examiner ses questions.
- **Objectifs :** les objectifs existants (Identifier, Reconnaître, Appliquer, etc.) décrivent l'action attendue et sont complémentaires du thème, pas des sous-thèmes.
- **Cardinalité :** le modèle actuel relie une ressource à un `topic_id`. Si une ressource couvre plusieurs thèmes, il faudra décider explicitement si l'on conserve un thème principal ou si l'on fait évoluer le modèle dans une migration séparée. Ne pas contourner cette règle par des doublons de ressources.

## 7. Décisions à valider

Avant toute insertion dans `pedagogical_topics`, faire valider :
1. Les libellés et codes candidats proposés ci-dessus.
2. Le rattachement de « demander et donner l'heure » au domaine `EXPR`.
3. Le rattachement de « piacere » à `GRAM` plutôt qu'à `CONJ`.
4. Le traitement des ressources composites et des ressources sans niveau.
5. La règle de thème principal unique dans le modèle actuel.

## 8. Sécurité et périmètre d'exécution

Cette étape est documentaire. Les requêtes exécutées sur Supabase sont des `SELECT` et des lectures de métadonnées. Aucun `INSERT`, `UPDATE`, `DELETE`, DDL ou migration n'a été exécuté. Aucune ressource, aucun identifiant, aucune note, aucun résultat étudiant et aucune affectation de classe n'a été modifié.

**Étape suivante après validation :** préparer une matrice d'affectation ressource → thème candidat, avec identifiants d'origine et niveau de confiance, puis soumettre séparément le plan de migration. Aucune migration de données ne doit être lancée avant validation.
