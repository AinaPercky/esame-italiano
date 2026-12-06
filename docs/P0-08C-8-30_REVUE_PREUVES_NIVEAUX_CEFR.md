# P0-08C.8.30 — Revue des preuves disponibles pour les niveaux CEFR manquants

Date : 2026-12-06  
Source : inventaire en lecture seule de Supabase production `italian_exam`.  
Aucune donnée n'a été modifiée.

## 1. Périmètre confirmé

57 ressources ont un champ `level` NULL ou vide :
- 51 quiz ;
- 6 exercices publiés.

Les 51 quiz ont des questions non vides. Les 6 exercices pointent vers une version courante dont le contenu est un objet contenant `questions`.

## 2. Répartition des 51 quiz sans niveau

| Catégorie | Statut | Nombre |
|---|---:|---:|
| Conjugaison | closed | 6 |
| Conjugaison | draft | 8 |
| Conjugaison | launched | 1 |
| Fonctions du langage | closed | 1 |
| Grammaire | closed | 14 |
| Grammaire | draft | 6 |
| Grammaire | launched | 3 |
| Thème | closed | 2 |
| Vocabulaire | closed | 6 |
| Vocabulaire | draft | 2 |
| Vocabulaire | launched | 2 |
| **Total** | | **51** |

Aucun des 51 quiz ne présente un tableau de questions vide.

## 3. Signaux pédagogiques observés

Les métadonnées internes donnent des compétences disciplinaires, par exemple :
- `PRESENTE_INDICATIVO` ;
- `PASSATO_PROSSIMO_AUX`, `PASSATO_PROSSIMO_USAGE` ;
- `IMPERATIVO`, `PRESENTE_PROGRESSIVO` ;
- `ARTICOLI`, `PREPOSIZIONI` ;
- `PRONOMI_DIRETTI_INDIRETTI` ;
- `LESSICO_CUCINA`, `LESSICO_ECONOMIA`.

Ces codes permettent de comprendre le sujet, mais ne constituent pas une échelle CEFR. Plusieurs quiz ont aussi des codes de compétence absents ou génériques.

Certains titres contiennent un indice de niveau explicite (par exemple « A1 », « B1 », « A2 »). Cet indice doit être vérifié sur le contenu complet et les objectifs avant de devenir une métadonnée validée. Il n'est pas suffisant à lui seul pour renseigner le champ.

## 4. Six exercices publiés sans niveau

| ID | Titre | Catégorie | Version courante |
|---|---|---|---:|
| `b75f0609-666d-4b3f-afd8-fe7d77766206` | Passato prossimo Esercizio 2 — Exercice | Conjugaison | 7 |
| `cf6767f8-ce71-42d9-8105-82c991139bbe` | Passato prossimo Esercizio 4 — Exercice | Conjugaison | 2 |
| `a5540f36-75cc-49ca-9db9-653253d2cbef` | Passato prossimo Esercizio 5 — Exercice | Conjugaison | 3 |
| `264afb17-6bc0-4edd-bd4a-ec70ea0e028a` | Pronomi COD/COI (presente) – Esercizio 3 — Exercice | Grammaire | 2 |
| `8991850a-33f4-44f3-9e96-b612f30cc4bf` | Pronomi COD/COI (presente) – Esercizio 4 — Exercice | Grammaire | 2 |
| `fbb2b48e-18ee-4189-bac5-33de2d8fe625` | Vocabolario: L'economia italiana — Exercice | Vocabulaire | 4 |

## 5. Conclusion : pas d'affectation CEFR automatique

Les données actuellement vérifiées permettent de repérer les thèmes, les compétences et les contenus à examiner, mais ne démontrent pas de manière fiable le niveau CEFR de chacune des 57 ressources.

Décision de l'audit :
- ne renseigner aucun niveau automatiquement ;
- conserver le niveau vide tant qu'une validation pédagogique n'a pas été faite ;
- examiner les ressources à partir de la difficulté linguistique réelle, des prérequis, de la longueur et de la complexité des consignes, du lexique, des structures grammaticales et de l'autonomie attendue ;
- consigner pour chaque décision une justification et un validateur.

## 6. Prochaine action recommandée

Créer une grille de revue pédagogique avec les colonnes : ID, titre, contenu examiné, compétences, prérequis, complexité lexicale, complexité grammaticale, niveau CEFR proposé, justification, confiance, validateur, statut.

Les niveaux proposés devront être validés par un enseignant avant toute écriture dans la base.

## 7. Sécurité et limites

- Requêtes SELECT uniquement.
- Aucun UPDATE/INSERT/DELETE, aucune migration.
- Aucun niveau CEFR n'a été ajouté ou modifié.
- L'analyse des métadonnées et des structures ne remplace pas encore une évaluation intégrale des 57 contenus.
