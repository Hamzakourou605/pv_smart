# DiplomaFlow

Application de gestion des diplômes annulés, classification automatique des motifs par Machine Learning et génération automatique des **PV d'annulation et de réimpression** au format Word (`.docx`).

## Stack technique

- **Frontend** : React 18 + TypeScript (Create React App / Webpack, sans Vite), Tailwind CSS, Lucide React, Recharts, Axios.
- **Backend** : Python + **Flask** (`backend/server.py`, sans `uvicorn` ni `.venv`).
- **Machine Learning** : **Scikit-learn** (`TfidfVectorizer` + `LogisticRegression` + `cosine_similarity`) avec correspondance exacte prioritaire sur les 39 motifs officiels.
- **Traitement Excel & Word** : `openpyxl`, `python-docx` (modèle institutionnel `backend/templates/word/base.docx`).
- **Base de données** : **MongoDB Atlas** (`diplomaflow`) ou mode test local en mémoire (actif par défaut dans `server.py`).

## Structure du projet

```text
df/
├─ backend/
│  ├─ server.py                      Serveur Flask (API import, ML, PV, Word, stats)
│  ├─ app/
│  │  ├─ database/connection.py      Connexion MongoDB Atlas (MONGODB_URI, MONGODB_DB)
│  │  └─ services/
│  │     ├─ importer.py              Lecture Excel, détection des colonnes et dates
│  │     ├─ motif_classifier.py      Classification hybride (Exact + TF-IDF + LogReg + Cosinus)
│  │     ├─ motif_library.py         Chargement des 39 motifs et structures de PV
│  │     ├─ pv_builder.py            Regroupement, singulier/pluriel, genre, rédaction
│  │     ├─ docx_builder.py          Génération des fichiers Word (.docx)
│  │     └─ quality.py               Contrôle qualité des lignes importées
│  ├─ data/
│  │  ├─ motifs.json                 39 motifs officiels (annulation + réimpression)
│  │  └─ templates/                  Structures PV (pv_annulation.json, pv_reimpression.json)
│  ├─ templates/word/base.docx       Modèle Word institutionnel (logo UIR)
│  └─ .env                           Variables d'environnement locales
├─ frontend/
│  ├─ package.json                   Proxy vers http://localhost:8000, script start --no-deprecation
│  └─ src/App.tsx                    Interface mono-page (import, groupes, aperçu, Word, 4 graphiques)
├─ tests/                            Tests automatisés
└─ README.md
```

## Lancer l'application en local (Windows PowerShell, sans `.venv`)

Prérequis : Python 3.12+ et Node.js 20+.

### 1. Backend Flask

```powershell
cd c:\Users\ADMIN\Downloads\diplomaflow\df\backend
pip install flask flask-cors scikit-learn pandas pymongo[srv] python-docx openpyxl python-dotenv
python server.py
```

Le serveur démarre sur `http://localhost:8000`.

### 2. Frontend React

Dans un second terminal PowerShell :

```powershell
cd c:\Users\ADMIN\Downloads\diplomaflow\df\frontend
npm install
npm start
```

Ouvrez ensuite `http://localhost:3000` dans votre navigateur.

## Fonctionnalités principales

1. **Importation Excel (`.xlsx`)** : détection automatique des colonnes (`Ancien N° de Série`, `Ancien N° diplôme`, `Nouveau N° de Série`, `Nouveau N° diplôme`, `Filière`, `Filière Agresse/Agresso`, `Année de diplomation`, `Motif`, `Date d'édition diplôme erroné`), filtrage des lignes `test`.
2. **Classification des motifs** :
   - **Niveau 1** : correspondance exacte normalisée dans les 39 motifs de référence.
   - **Niveau 2 (ML)** : proposition par `TF-IDF + LogisticRegression + Similarité Cosinus` avec score de confiance.
3. **Regroupement intelligent** : fusion automatique des diplômes ayant la **même filière** et le **même motif** dans un seul PV d'annulation et un seul PV de réimpression.
4. **Rédaction & accords automatiques** : gestion du singulier/pluriel et du genre (`le lauréat` / `la lauréate` / `les lauréats`, `du diplôme` / `des diplômes`), injection de la date d'édition détectée dans l'Excel.
5. **Téléchargement Word** : export `.docx` individuel (Annulation ou Réimpression) ou archive `.zip` contenant les deux PV.
6. **Visualisations** : 4 graphiques temps réel sur la page principale (PV par filière, Types de PV, Motifs fréquents, Qualité des données).

## MongoDB Atlas (optionnel pour la persistance)

Pour activer MongoDB Atlas en production, renseignez `MONGODB_URI` dans `backend/.env` et autorisez votre IP (ou `0.0.0.0/0`) dans **Atlas → Network Access**.
