# Décisions à prendre (ChimeraFlow)

Fichier des questions ouvertes du projet. Le journal des décisions reste `DECISIONS_LOG.md`. Une question tranchée y est recopiée (entrée datée), puis marquée « Tranché » ici sans être effacée.

## Questions à trancher à la reprise du dev (2026-12-15)

Contexte : le développement applicatif est en pause pendant la migration Hetzner vers AWS et dev vers la devbox Oracle. La branche `main` est gelée jusqu'en janvier 2027 (concours) : aucun commit ni fusion sur `main`. Le dépôt est public : jamais de secret, de donnée réelle ni d'IP publique dans un commit. Ces questions ne bloquent pas la migration. Les questions de migration (branche qui suit le déploiement pendant le gel NQ-8, noms de test `aws`, CORS et proxys de confiance, jeton Supabase, runners, domaines) sont suivies dans le plan de migration et le journal infra, pas ici.

Déjà tranché, ne pas rouvrir : QCM14-Q9 (ChimeraFlow exclu du pilote des runners, D-071), D-028 (rôle de base supprimé).

Les recommandations ci-dessous sont celles de l'agent qui a rédigé ce fichier. Elles ne sont pas des décisions.

### RD-CF-01 — Logos, icônes et script de génération (M0.14, 7 fichiers)

- **Faits :** quatre éléments de `frontend/public/` sont modifiés (`apple-touch-icon.png`, `favicon-32.png`, `favicon.ico`, plus les nouveaux `logo-full-dark.png` et `logo-full-light.png`). Le script `scripts/generate_logo_variants.py` génère ces variantes à partir de `frontend/public/logo-full.png` (copie claire, recoloration blanche et bleu ciel pour le thème sombre, icônes bleu de marque). Les trois images modifiées sont plus petites que les versions suivies (par exemple `apple-touch-icon.png` : 18 292 octets vers 8 742). Rien de tout cela n'est commité. Le dépôt est public.
- **Options :**
  - A. Commiter les 6 images et le script sur `dev` en un commit, après relecture visuelle des variantes claire et sombre. Avantage : identité visuelle versionnée, régénérable. Inconvénient : les icônes allégées sont publiques dès le push de `dev`.
  - B. Commiter le script seul et régénérer les images au build. Avantage : pas de binaires dupliqués. Inconvénient : dépendance Python et Pillow au build.
  - C. Écarter (sauvegarde hors dépôt, puis `git restore`). Avantage : `dev` propre. Inconvénient : travail graphique perdu du dépôt.
- **Recommandation :** A, après vérification que `logo-full-light.png` et `logo-full-dark.png` sont bien utilisés par le frontend (NON VÉRIFIÉ).
- **Source :** `docs/LIRE-EN-PREMIER.md` §2.5 et §4 (M0.14) ; `docs/contexte/ChimeraFlow.md` §9.

### RD-CF-02 — Règles `.gitignore` pour les fichiers du concours (1 fichier)

- **Faits :** le `.gitignore` modifié ajoute deux règles : `docs/devpost-submission.md` (« submission-specific, never tracked ») et `docs/video-script.md` (notes de production vidéo, locales). Git signale aussi un avertissement de fin de ligne (LF vers CRLF) sur ce fichier.
- **Options :**
  - A. Commiter la modification sur `dev` telle quelle. Avantage : ces notes ne partiront jamais dans un dépôt public par erreur. Inconvénient : le `.gitignore` public révèle l'existence de ces fichiers.
  - B. Ne pas commiter et garder la règle dans `.git/info/exclude` (locale). Avantage : rien de public. Inconvénient : règle absente des autres clones (devbox).
- **Recommandation :** B, car les noms de fichiers du concours n'ont pas à figurer dans un dépôt public. Si A est choisi, normaliser les fins de ligne dans le même commit.
- **Source :** diff de `.gitignore` au 2026-12-15.

### RD-CF-03 — Trois QCM HTML dans `docs/decisions/` (3 fichiers)

- **Faits :** `chimeraflow-decisions-qcm.html` (59 Ko), `p1-completion-qcm.html` (35 Ko), `p2-decisions-qcm.html` (28 Ko) sont non suivis. L'inventaire les cite déjà comme QCM du projet. Leurs réponses éventuelles ne sont pas relevées dans `DECISIONS_LOG.md` (NON VÉRIFIÉ).
- **Options :**
  - A. Commiter sur `dev` comme archives de décision, après vérification qu'ils ne contiennent ni secret ni donnée réelle. Avantage : traçabilité des décisions. Inconvénient : fichiers volumineux, publics.
  - B. Garder hors dépôt (dossier de sauvegarde). Avantage : dépôt public plus léger. Inconvénient : traçabilité réduite aux entrées de `DECISIONS_LOG.md`.
- **Recommandation :** A si les décisions correspondantes sont déjà dans `DECISIONS_LOG.md`, sinon commencer par les y consigner.
- **Source :** `docs/inventaire-depots-2026-12-14.md` §3.1.

### RD-CF-04 — `backend/spike_access.py` (1 fichier)

- **Faits :** script d'étude (5 Ko) pour lire des bases Access `.mdb` avec `mdbtools` et `access_parser`, étiqueté « P0 Risk #1 ». `ACCESS_READER` accepte déjà `mdbtools` en Docker et `access-parser` en local Windows. Le script n'est pas commité.
- **Options :**
  - A. Commiter dans `backend/` ou `docs/spikes/` comme preuve de faisabilité. Avantage : trace de l'étude. Inconvénient : code mort dans un dépôt public.
  - B. Le supprimer, la décision étant déjà consignée par `ACCESS_READER`. Avantage : pas de code mort. Inconvénient : perd la preuve.
  - C. Le sauvegarder hors dépôt. Avantage : preuve conservée sans publier. Inconvénient : une copie de plus à tenir.
- **Recommandation :** C.
- **Source :** `docs/contexte/ChimeraFlow.md` §11 (`ACCESS_READER`) ; `docs/LIRE-EN-PREMIER.md` §2.5.

### RD-CF-05 — Visibilité du dépôt en janvier 2027 (M9.18)

- **Faits :** le dépôt est public, ce qui l'exclut des runners auto-hébergés (D-019). Le gel de `main` dure jusqu'en janvier 2027 (concours). La configuration Kiro du hackathon (`.kiro/`) est dans le dépôt. Aucune décision n'est consignée.
- **Options :**
  - A. Rester public après le concours. Avantage : visibilité, retour de la communauté. Inconvénient : pas de runners auto-hébergés, secrets à surveiller en permanence.
  - B. Passer privé. Avantage : runners auto-hébergés possibles, risque de fuite réduit. Inconvénient : perte de visibilité du dépôt.
  - C. Rester public avec une branche `main` nettoyée (sans `.kiro/` ni notes de concours). Avantage : visibilité et dépôt propre. Inconvénient : travail de nettoyage.
- **Recommandation :** décision de l'utilisateur après le concours. À défaut, C.
- **Source :** `docs/LIRE-EN-PREMIER.md` §4 (M9.18) ; `docs/contexte/ChimeraFlow.md` §9 et §11.

### RD-CF-06 — Dette technique et plan P2 après le gel

- **Faits :** la dette est dans `docs/decisions/TECH_DEBT.md` (section « Current Debt ») et le plan dans `docs/decisions/P2_ACTION_PLAN.md`. Aucun commit n'est permis sur `main` avant janvier 2027, et `dev` a 3 commits d'avance sur `main`.
- **Options :**
  - A. Reprendre P2 sur `dev` pendant le gel, sans toucher à `main`. Avantage : avance sans risque pour le concours. Inconvénient : `dev` s'éloigne de `main` jusqu'à la fusion.
  - B. Attendre janvier 2027. Avantage : aucun risque d'interférence. Inconvénient : délai.
- **Recommandation :** B tant que la migration est en cours, puis A.
- **Source :** `docs/contexte/ChimeraFlow.md` §9.

## Actions de projet en attente (sans choix à faire)

- Aucun commit sur `main` avant janvier 2027. `dev` seulement.
- Après la décision RD-CF-01 à RD-CF-04, le `git status` doit revenir propre sur `dev`.
