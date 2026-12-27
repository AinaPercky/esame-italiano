# PerckyLingua (Gestionnaire d'examens d'italien)

Application web pour enseignants d'italien permettant de créer, organiser, évaluer et analyser des examens oraux et écrits. Chaque examen oral est défini librement par son titre, ses consignes et sa propre grille de rubriques personnalisées.

---

## 1. Présentation du Projet

Pour chaque examen oral, l'enseignant définit le sujet (par exemple « Presentarsi », « Ricette e cucina » ou tout autre thème), les consignes et les rubriques attendues. L'enseignant valide les critères maîtrisés, ajoute des remarques et suit le temps de parole. L'application calcule la note selon le barème réellement configuré, enregistre le résultat dans Supabase, met à jour les statistiques et organise l'ordre de passage.

### Fonctionnalités Clés :

- **Gestion des classes & élèves** : l’adresse e-mail est obligatoire et constitue l’unique identifiant élève ; elle est unique sans distinction de casse dans toutes les classes. Les doublons de nom, prénom, téléphone ou matricule sont autorisés.
- **Suppression d'une classe** : supprime de Supabase ses élèves, photos de profil, évaluations, quiz et résultats, ainsi que les examens et données associés. Les comptes étudiants conservés localement sont supprimés du navigateur qui effectue l'opération.
- **Grilles de rubriques en italien** : rubriques entièrement personnalisables pour chaque examen, sans sujet ni modèle animal imposé.
- **Évaluation en direct en 1 clic** : calcul instantané de la note, des points, du % de réussite.
- **Tirage au sort de l'ordre de passage** : algorithme Fisher-Yates avec suivi des statuts (_En attente, Évalué, Absent_).
- **Quiz en ligne** : création et lancement des quiz, enregistrement des réponses et des notes, suivi des résultats et classement journalier.
- **Examens écrits composites** : création de sujets par sections, import/export JSON/JSONC, impression du sujet en PDF côté professeur, QCM, réponses texte, verbes à trous, mots à trous, compréhension écrite sur texte partagé, réordonnement et correction manuelle. Voir le [guide de création des sujets JSON/JSONC](docs/written-exams-json.md).
- **Dashboard statistique** : indicateurs clés, histogramme des notes, taux de réussite par rubrique linguistique.
- **Fiches individuelles & Exports** : consultation détaillée, exports CSV, JSON et impression PDF.

---

## 2. Architecture Technique

| Composant               | Technologie                  | Description                                                     |
| ----------------------- | ---------------------------- | --------------------------------------------------------------- |
| **Frontend Live & Web** | React 19 + TypeScript + Vite | Interface réactive, Tailwind CSS, accessible tablette & desktop |
| **Frontend Python**     | Python 3.10+ & Streamlit     | Interface analytique alternative (`frontend/app.py`)            |
| **Backend REST API**    | Node.js + Express.js         | Architecture MVC (`backend/src/`)                               |
| **Base de Données**     | Supabase (PostgreSQL 15+)    | Schéma normalisé avec triggers & RLS (`database/schema.sql`)    |
| **Authentification**    | Supabase Auth (JWT)          | Sécurité par rôles enseignants                                  |

---

## 3. Structure des Dossiers

```text
italian-oral-exam/
├── database/
│   └── schema.sql                 # Schéma PostgreSQL complet, déclencheurs & RLS
├── backend/
│   ├── src/
│   │   ├── config/supabase.js     # Connexion Supabase
│   │   ├── controllers/           # Logique métier (classes, élèves, notes, tirage)
│   │   ├── middlewares/auth.js    # Vérification JWT Bearer
│   │   ├── routes/index.js        # Routes de l'API REST
│   │   └── app.js                 # Serveur Express
│   ├── tests/evaluation.test.js   # Tests automatisés (notes, unicité, moyenne)
│   ├── package.json
│   └── .env.example
├── frontend/
│   ├── app.py                     # Point d'entrée Streamlit
│   ├── pages/                     # Pages Streamlit (Dashboard, Évaluation, etc.)
│   ├── services/api_client.py     # Client HTTP pour l'API REST
│   └── requirements.txt
├── src/                           # Application Web React & TypeScript complète
├── index.html
└── metadata.json
```

---

## 4. Installation & Démarrage

### Prérequis

- Node.js 18+ et npm
- Python 3.10+ (pour le frontend Streamlit optionnel)
- Compte Supabase (ou exécution locale)

### 4.1. Base de données Supabase

1. Créez un projet sur [Supabase](https://supabase.com).
2. Ouvrez l'éditeur SQL de votre tableau de bord Supabase.
3. Pour un projet neuf, copiez et exécutez le script contenu dans `database/schema.sql`. Il crée notamment `quizzes` et `quiz_submissions`.

Pour un projet Supabase déjà utilisé, ne relancez pas `database/schema.sql` : il contient des instructions `DROP TABLE`. Dans l'application, ouvrez **Paramètres & Sécurité > Copier la migration Quiz**, collez le SQL dans **Supabase > SQL Editor > New query**, puis cliquez sur **Run**. Cette migration non destructive crée `public.quizzes` et `public.quiz_submissions`, leurs index et les politiques RLS nécessaires. Configurez l'URL du projet et sa clé publique `anon` dans les variables d'environnement de l'hébergeur (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`), puis cliquez sur **Tester la connexion**. Les variables d'environnement du déploiement sont la seule configuration durable de Supabase. L'application ne lit plus l'URL ni la clé depuis `localStorage`; une configuration temporaire saisie dans le panneau de test ne vaut que pour la session courante. La clé `service_role` ne doit jamais être utilisée dans l'application web.

L'application exige désormais un chargement réussi depuis Supabase avant d'afficher les écrans et ne remplace jamais une indisponibilité du cloud par des données de démonstration. Supabase est la source de vérité pour les données métier. `localStorage` peut encore servir à certains brouillons temporaires de navigation/réponse, mais jamais comme base de données ni comme solution de repli au chargement principal. La connexion élève nécessite un compte **Supabase Auth** en plus de sa fiche dans `public.students`; cette fiche ne crée pas le compte Auth. Les comptes étudiants utilisent Supabase Auth lorsque Supabase est configuré. Dans **Authentication > Providers**, activez **Email** et, dans **URL Configuration**, ajoutez l'URL publique de l'application aux URL autorisées. Si la confirmation d'e-mail est activée, confirmez l'adresse avant la connexion.

**Sécurité RLS avant mise en production :** le script SQL actuel crée des politiques `FOR ALL USING (true)` sur les tables applicatives. Cela autorise les opérations anon et authentifiées sans filtrage par utilisateur; ne considérez pas ces politiques comme une protection des données. L'administration actuelle est aussi vérifiée dans le frontend, ce qui n'est pas une autorisation serveur. La restriction correcte nécessite de basculer l'administration vers une identité Supabase Auth avec rôle serveur (ou une API backend vérifiant le JWT), puis de remplacer ces politiques par des règles minimales par rôle et par élève. Ne publiez pas de données sensibles avec le schéma actuel.

Pour enregistrer les photos de profil des élèves sur Supabase, ouvrez **Paramètres & Sécurité > Guide de configuration Supabase**, copiez **Migration Photo**, puis exécutez-la dans **Supabase > SQL Editor**. Elle ajoute la colonne `students.avatar_url`, le bucket `student-avatars` (photos JPEG publiques, limitées à 2 Mo) et ses politiques de stockage, sans supprimer les données existantes. Ensuite, l'élève peut ajouter ou remplacer sa photo dans **Mes Identifiants** ; l'image est téléversée dans Supabase Storage et son URL est enregistrée sur la fiche de l'élève. Les politiques suivent l'accès anonyme déjà utilisé par l'application : les photos sont publiques et toute personne munie de la clé publique peut écrire dans le dossier d'avatars. N'y stockez pas d'images sensibles ; une authentification Supabase est nécessaire pour restreindre les téléversements à leur propriétaire.

Pour un projet Supabase existant, copiez **Migration e-mail** depuis **Paramètres & Sécurité > Guide de configuration Supabase** avant d’ajouter de nouveaux élèves. Cette migration supprime les anciens élèves, leurs évaluations orales, ordres de passage et soumissions de quiz, puis impose un e-mail unique (insensible à la casse). Les classes, examens et quiz restent en place. Elle ne supprime pas les fichiers déjà téléversés dans Supabase Storage : si vous devez aussi effacer les anciennes photos, supprimez-les séparément dans le bucket `student-avatars`. N’exécutez pas le script complet `database/schema.sql` sur une base existante : il supprime et recrée plusieurs tables.

Les mots de passe des anciennes versions qui étaient enregistrés uniquement dans le navigateur ne sont pas présents dans Supabase Auth. Chaque élève doit donc disposer d’un compte Auth lié à la même adresse que sa fiche élève dans `public.students`.

### 4.2. Lancement du Backend Node.js

```bash
cd backend
npm install
cp .env.example .env
# Renseignez SUPABASE_URL et SUPABASE_ANON_KEY dans .env
npm start
```

Le serveur REST démarre sur `http://localhost:5000`.

### 4.3. Lancement de l'application Web React

```bash
Copy-Item .env.example .env.local
# Renseignez VITE_SUPABASE_URL et VITE_SUPABASE_ANON_KEY dans .env.local.
# Configurez ces mêmes variables dans l'environnement de votre hébergeur en production.
npm install
npm run dev
```

Sous Windows PowerShell, ces commandes sont à exécuter depuis la racine du dépôt. L'application démarre sur `http://localhost:3000`. Le fichier `.env.local` est ignoré par Git; ne publiez pas vos clés.

### 4.4. Vérifier l'enregistrement des quiz et des notes

1. Dans **Paramètres & Sécurité**, testez la connexion Supabase et synchronisez les données locales si elles doivent être conservées.
2. Créez un quiz depuis l'espace enseignant, puis lancez-le.
3. Faites-le passer à un élève et soumettez ses réponses.
4. Dans Supabase **Table Editor**, vérifiez le quiz dans `public.quizzes` et sa soumission/note dans `public.quiz_submissions`. La colonne `score_20` contient la note sur 20.

Les créations, mises à jour, lancements et fermetures de quiz sont synchronisés vers Supabase. Les soumissions sont enregistrées par couple quiz/élève afin d'éviter les doublons. Si le test de connexion signale des tables Quiz absentes, exécutez la migration de l'étape 4.1 avant de créer ou synchroniser des quiz.

### 4.5. Lancement du Frontend Python Streamlit (optionnel)

```bash
cd frontend
pip install -r requirements.txt
streamlit run app.py
```

---

## 5. Exécution des Tests Automatisés

Pour valider l'intégrité du calcul des notes, la gestion des moyennes sans fausser par les absents, et l'unicité des évaluations :

```bash
node backend/tests/evaluation.test.js
```

Tous les 5 tests s'exécutent avec succès :

- Calcul des points par rubrique cochée (0 si décochée).
- Calcul exact du barème pour le modèle _Lo zébu_ (7/10).
- Moyenne calculée exclusivement sur les élèves évalués.
- Mise à jour cohérente sans doublon pour le même examen.
- Mélange aléatoire Fisher-Yates sans perte d'élève.

---

## 6. Variables d'Environnement (`.env.example`)

```env
PORT=5000
NODE_ENV=production
SUPABASE_URL=https://votre-projet.supabase.co
SUPABASE_ANON_KEY=votre-cle-anonyme
SUPABASE_SERVICE_ROLE_KEY=votre-cle-service-role
```

---

## 7. Licence

Apache-2.0


## 8. Exercices « Verbes à trous avec banque »

Le nouveau type de question est disponible dans les quiz et les examens écrits. Le guide de création, le format JSON, les règles de notation et le diagramme de séquence sont documentés dans [docs/verbes-trous.md](docs/verbes-trous.md).
