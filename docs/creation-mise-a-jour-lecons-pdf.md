# Création et mise à jour des leçons PDF — PerckyLingua

## Objectif

Ce guide décrit la préparation d'une leçon, l'organisation de ses titres et sous-titres et le contrôle du PDF exporté. Le PDF commence directement par le contenu de la leçon : **aucune page de couverture distincte n'est ajoutée**.

## 1. Préparer le contenu pédagogique

1. Ouvrir l'administration des leçons et créer une nouvelle leçon ou modifier un brouillon existant.
2. Renseigner le titre italien, le titre français, le niveau, la durée et l'objectif.
3. Construire les blocs pédagogiques dans l'ordre de lecture souhaité.
4. Conserver les blocs interactifs `dialogue`, `listening` (écoute MP3 et questions groupées) et `discovery` pour l'expérience élève ; ils ne sont pas exportés comme sections de cours dans le PDF.
5. Vérifier les exemples, tableaux, règles, exceptions et exercices avant l'enregistrement.

## 2. Organiser les titres dans « Structure du PDF »

Le panneau **Structure du PDF** est disponible dans l'éditeur visuel de leçon.

- **Ajouter un titre** crée un conteneur de section. Utiliser « Ajouter une sous-section » pour créer un niveau inférieur.
- **Titre affiché dans le PDF** permet de définir le libellé éditorial du titre sans remplacer le contenu pédagogique du bloc.
- **Afficher ce titre dans le PDF** permet de masquer uniquement l'en-tête imprimé. Le contenu du bloc reste conservé.
- Les flèches haut/bas réorganisent les titres et sections sans glisser-déposer. Les flèches gauche/droite permettent de sortir une section de son parent ou de l'imbriquer sous une section précédente.
- La suppression d'un élément retire le bloc correspondant du contenu de la leçon. Une confirmation est demandée, en particulier si une section contient des sous-sections.

### Convention de numérotation des titres

| Réglage | Résultat | Utilisation |
|---|---|---|
| Automatique | `1.`, `1.1`, `1.1.1` | Réglage recommandé |
| Sans numéro | `Titre` | Rubrique éditoriale non numérotée |
| Personnalisé | `A.2 Titre` | Annexes ou nomenclature imposée |

La numérotation automatique suit la hiérarchie des modules et sous-modules. Les blocs de même niveau sont numérotés selon l'ordre défini dans le panneau. Les anciens blocs sans configuration PDF conservent le classement éditorial historique par type de contenu.

Les numéros saisis manuellement doivent être cohérents dans un même chapitre. Éviter de mélanger plusieurs systèmes (1., A), I.) sans raison éditoriale.

## 3. Organiser les listes à plusieurs niveaux

Pour un bloc **Étapes / liste**, le panneau propose des réglages par élément :

- **Niveau 1 à 4** : contrôle l'indentation et la profondeur de la liste.
- **Numérique** : `1.`, `2.`, `3.`.
- **Alphabétique** : `a)`, `b)`, `c)`.
- **Puce** : `•`.
- **Aucun** : élément sans marqueur.

Les éléments peuvent être ajoutés, supprimés et déplacés avec les boutons dédiés. Les niveaux servent à visualiser la relation parent/enfant ; ils n'altèrent pas le texte italien ou français. Les éléments d'un même bloc conservent leur ordre de saisie ; le marqueur alphabétique recommence à « a) » pour chaque bloc.

Exemple :

```text
1. Prima fase
   a) Osservare gli esempi
   b) Individuare il verbo
2. Seconda fase
   • Applicare la regola
```

## 4. Enregistrer et exporter

1. Enregistrer la leçon depuis l'administration. Les réglages PDF sont conservés dans le JSON de contenu des blocs existants ; aucune table ni migration Supabase n'est nécessaire.
2. Ouvrir l'aperçu de la leçon.
3. Télécharger le PDF.
4. Contrôler les titres, la hiérarchie, les numéros, les listes, les tableaux et les sauts de page.
5. En cas de correction, revenir dans l'éditeur visuel, modifier la structure puis enregistrer de nouveau.

## 5. Règles de compatibilité

- Les leçons historiques sans métadonnées PDF restent exportables avec le classement et la numérotation automatiques existants.
- Les réglages PDF sont des métadonnées de présentation stockées dans le JSON de contenu ; ils ne modifient pas les règles, exemples, consignes ou réponses pédagogiques.
- Le masquage d'un titre ne supprime jamais le contenu du bloc.
- Les blocs interactifs restent disponibles dans l'application et ne sont pas convertis en titres PDF.
- Ne pas supprimer ou réécrire en masse les données historiques pour adopter ce format.

## 6. Contrôle qualité avant publication

- [ ] Les titres sont explicites et non redondants.
- [ ] La numérotation suit une hiérarchie continue.
- [ ] Les titres masqués ne laissent pas de numéros orphelins dans le sommaire.
- [ ] Les sous-listes sont indentées et utilisent le marqueur attendu.
- [ ] Les tableaux ne sont pas coupés de manière illisible.
- [ ] Aucun titre n'est isolé en bas de page.
- [ ] Le PDF est relu sur écran et, si possible, imprimé en niveaux de gris.
- [ ] Le contenu pédagogique est identique à la version validée de la leçon.
