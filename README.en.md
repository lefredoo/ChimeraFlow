# ChimeraFlow

> Connect Excel sheets, Access databases, WhatsApp groups and Mobile Money into a single correlated view, using rules written in plain French or English.

**Kiroween 2026 Hackathon project** | Category: Frankenstein | Solo project | MIT License

**Live demo: https://chimeraflow.linguasolution.com**

---

## Table of contents

- [What is ChimeraFlow?](#what-is-chimeraflow)
- [Try the demo](#try-the-demo)
- [Features](#features)
- [Architecture](#architecture)
- [Kiro usage](#kiro-usage)
- [Local quick start](#local-quick-start)
- [Tests and CI](#tests-and-ci)
- [Security](#security)
- [Progress](#progress)
- [Repository structure](#repository-structure)
- [Documentation](#documentation)
- [Contributing, licence, contact](#contributing)

---

## What is ChimeraFlow?

Small businesses don't work with APIs. They work with **Excel spreadsheets**, **Access databases** and **WhatsApp groups**. ChimeraFlow reads these sources, normalises every row into a common schema, and applies correlation rules ("when a customer asks for a product on WhatsApp, show its stock level and price").

**Demo scenario:** a fictional hardware store, ZOBO (Douala, Cameroon). All data is synthetic.

| Source | File | Contents |
|--------|------|----------|
| Access | `data/STOCK_ZOBO.mdb` | Legacy stock, table `Articles` |
| Excel | `data/tarifs_fournisseurs.xlsx` | Supplier price list, sheet `Tarifs`, imperfect formatting, missing accents |
| WhatsApp | `data/commandes_clients.txt` | Orders group, mixed French and English, abbreviations |
| Mobile Money | `data/momo_transactions.csv` | Payment confirmations |

**The hard part:** the same product is spelled in many ways (`ciment 50 kg`, `Ciment50kg`, `cimént 50kg`, `ciment (50kg)`). Normalisation maps them to the same key (`ciment 50 kg`) without ever correcting numbers: `ciment 50 kg` does not match `ciment 40 kg`.

---

## Try the demo

| | URL |
|---|-----|
| Application | https://chimeraflow.linguasolution.com |
| API | https://chimeraflow-api.linguasolution.com (`/health` is public; `/docs` is not served in production) |

1. Open the app — it redirects to the login page.
2. Click **"Enter demo"** (one-click login). The **"Show credentials"** button reveals the demo account, which is public and gives access to synthetic data only.
3. On the dashboard, click **"Run rules"**: correlations appear as cards with their source trail and a "Why it matched" view.
4. Try the normalisation sandbox (`/sandbox`) and the rule composer (`/rules/new`).

The dashboard reset button restores the demo data to its initial state.

---

## Features

**Sources and unified records**
- Four connectors: Excel (pandas, openpyxl), Access (`mdbtools` in Docker, `access-parser` pure Python on Windows), WhatsApp (Android and iOS exports, FR and EN dates, multi-line messages), Mobile Money (CSV).
- Every row becomes a unified record (`source`, `source_ref`, `timestamp`, `lang`, `entities`, `payload`). An unreadable row is skipped and counted, never invented.

**Normalisation**
- Case, accents, punctuation and whitespace; numbers preserved; FR/EN synonyms.
- Levenshtein distance matching (threshold 0.85) and token containment for partial names ("tuyau PVC" in "Tuyau PVC Ø 32mm (barre 6m)"). A numeric guard prevents matching different quantities.

**Declarative rules**
- Rules are JSON validated by Pydantic. No code is executed, written by the model, or stored.
- Whitelisted operators: `eq`, `ne`, `lt`, `lte`, `gt`, `gte`, `contains`, `in`.
- Trigger conditions (`trigger.where`) and computed comparisons (`ref` with `tolerance_pct`, e.g. "supplier price more than 10% above purchase price").
- Five pre-defined rules (`data/rules/`), all active. Each produces at least one correlation on the delivered data (tested in `test_scenario_data.py`).

| Rule | Trigger | Purpose |
|------|---------|---------|
| `r_low_stock` | WhatsApp | Show Access stock and Excel price for a requested product; alert if stock < 10 |
| `r_high_value_order` | WhatsApp | Alert when an order concerns a product priced above 10,000 FCFA |
| `r_payment_received` | Mobile Money | Match a `SUCCESS` payment to a recent WhatsApp order |
| `r_price_comparison` | Access | Detect a gap above 10% between purchase price and supplier price |
| `r_stock_replenish` | Access | Recommend replenishment when stock < 15 and there are recent orders |

**Explanation and provenance**
- Every correlation lists the source records that produced it.
- The "Why it matched" view details the compared name, score, method and condition values.
- Source text is displayed as plain text, never as HTML.

**Natural language rule creation**
- `POST /api/v1/rules/from-text` converts a sentence into a rule **draft** via a LiteLLM proxy: prompt separating instructions from user text, strict validation, at most 2 retries, budget capped and tracked in Redis, fallback to pre-defined rules if conversion fails. The draft is not stored before the user validates it.
- **Actual state:** measured in production with the real LiteLLM proxy and model `glm-4.7-flash-bedrock`: 9 out of 10 sentences converted to a valid rule (2026-11-17). Transient provider errors are retried (at most twice, 45 s for the whole request) and an optional fallback model is available.

**Interface**
- Dashboard, rule list, composer, correlation cards, normalisation sandbox.
- Real-time correlations (SSE stream, with periodic polling as fallback).
- E-mail alerts (Cloudflare Email Service): a digest of new `warning` and `error` correlations per run, with a minimum delay between two e-mails. Active only when fully configured. Actual sending from `mail.linguasolution.com` works (confirmed by owner); a permanent bounce reported by Cloudflare is treated as a definitive failure.
- UI in French and English, dark theme, keyboard-accessible elements, layout designed for 360 px.

---

## Architecture

```
Browser ──► Next.js 15 Frontend (Vercel)
                │  HTTPS, Bearer token
                ▼
  Cloudflare Tunnel ──► Traefik ──► FastAPI API (VPS Hetzner, Dokploy)
                                         │        │
                                         │        └──► Redis (rate limiting, LLM budget, alert cooldown)
                                         ├──► PostgreSQL (Neon): rules, correlations, runs
                                         ├──► Synthetic data files (read-only)
                                         ├──► LiteLLM proxy: natural language → rule
                                         └──► Cloudflare Email Service: alerts

Kiro ──► MCP service (same VPS): chimeraflow-mcp.linguasolution.com/mcp/<source>, Bearer token
```

| Component | Technology | Hosting |
|-----------|------------|---------|
| Frontend | Next.js 15 (App Router), strict TypeScript | Vercel |
| API | FastAPI, SQLAlchemy, Alembic, Python 3.13 | VPS Hetzner, Dokploy (`docker-compose.prod.yml`: API, Redis and MCP service) |
| Database | PostgreSQL | Neon |
| Cache and counters | Redis | Same compose as API, private network |
| Secrets | Doppler | Containers receive only `DOPPLER_TOKEN` |
| API access | Cloudflare Tunnel then Traefik | VPS ports 80 and 443 remain closed |

Operations detail (deployment, rollback, monitoring): [docs/deployment/PRODUCTION.md](./docs/deployment/PRODUCTION.md). Backend architecture: [.kiro/specs/chimeraflow-backend/design.md](./.kiro/specs/chimeraflow-backend/design.md).

---

## Kiro usage

What the repository contains from Kiro configuration:

- **Specs** (`.kiro/specs/`, Kiro folder format: `requirements.md`, `design.md`, `tasks.md` per spec): `chimeraflow-backend/` (EARS requirements, actual architecture and correctness properties P1–P6, phase progress, detail files `connectors-spec.md`, `rule-engine-spec.md`, `api-spec.md`) and `chimeraflow-ui/` (requirements, UI design, tasks).
- **Steering** (`.kiro/steering/`): `connectors.md` (connector conventions) and `security.md` (security rules).
- **Hooks** (`.kiro/hooks/`): `parser-test` (contract tests and PBT on connector save), `rule-validate` (validation of `data/rules/` files), `spec-update-reminder` (reminder to update `tasks.md`).
- **Hosted MCP servers**: a service (`backend/mcp_http_main.py`, compose service `mcp` in `docker-compose.prod.yml`) exposes each source as Streamable HTTP at `https://chimeraflow-mcp.linguasolution.com/mcp/<source>` (`excel`, `access`, `whatsapp`, `momo`). Every request requires `Authorization: Bearer <MCP_HTTP_TOKEN>` and is rate-limited per IP. `.kiro/settings/mcp.json`, versioned, declares the four servers (`chimeraflow-excel`, `chimeraflow-access`, `chimeraflow-whatsapp`, `chimeraflow-momo`) with `Bearer ${CHIMERAFLOW_MCP_TOKEN}`: each workstation sets the user environment variable `CHIMERAFLOW_MCP_TOKEN` (value of Doppler secret `MCP_HTTP_TOKEN`), approves it in the Kiro setting `kiroAgent.mcpApprovedEnvVars`, then restarts Kiro. Read-only tools: `fetch_records(limit)` and `health_check()`. All four servers are live in Kiro. In Kiro, ask for example "call `health_check` from server chimeraflow-excel". A local stdio variant without network is also available (`backend/mcp_servers/kiro-mcp.json`).
- **Property-based tests** (Hypothesis), status per `.kiro/specs/chimeraflow-backend/design.md` §12:

| Property | Statement | Status |
|----------|-----------|--------|
| P1 Provenance | A correlation only cites input records | covered (interpreter) |
| P2 Idempotence | `norm(norm(x)) == norm(x)` | covered |
| P3 Round-trip | `parse(export(m)) == m` | covered |
| P4 Determinism | Same inputs → same output | covered |
| P5 Monotonicity | Widening the window never removes correlations | covered |
| P6 No fabrication | No emitted value absent from sources | covered (interpreter) |

P6 is verified on generated rules and records, with an oracle independent of message rendering. This property found a real defect: an integer outside the float range caused the whole rule to fail, and extreme floats produced an infinite price gap, which cannot be stored as JSON. Detail: `design.md` §12.

- **Kiro tools used**: Kiro IDE and Kiro CLI. Kiro Crew is not used.

---

## Local quick start

### Prerequisites
- Python 3.13 and [uv](https://docs.astral.sh/uv/)
- Node.js 18.18 or later (CI uses Node 22)
- Docker (full test suite with mdbtools, Redis)
- Doppler CLI (optional)

### 1. Clone

```powershell
git clone https://github.com/lefredoo/ChimeraFlow.git
cd ChimeraFlow
```

The four data files are already in `data/`. To regenerate them:

```powershell
python scripts/generate_excel.py          # requires pandas and openpyxl
python scripts/generate_whatsapp.py
python scripts/generate_momo.py           # deterministic: same output on every run
cscript //Nologo scripts/generate_access_windows.vbs   # Windows with Access only
```

### 2. Install the backend

```powershell
cd backend
uv venv --python 3.13 .venv
uv pip install --python .venv\Scripts\python.exe -r requirements-dev.txt
```

### 3. Configure the environment

There is **no `.env.example`**. The backend reads environment variables only. The full list, required and optional, is in [AGENTS.md §22](./AGENTS.md) and [backend/README.md](./backend/README.md). A missing required variable stops the application at startup — by design.

Export variables in your shell, for example:

```powershell
$env:DATABASE_URL = "postgresql://user:pass@host/dbname"
$env:CORS_ORIGINS = "http://localhost:3000"
$env:DATA_DIR = "../data"
$env:ACCESS_READER = "access-parser"              # Windows: no mdbtools
$env:REDIS_URL = "redis://localhost:6379/0"
$env:RATE_LIMIT_PER_IP = "10"
$env:RATE_LIMIT_WINDOW_SECONDS = "60"
$env:AUTH_TOKEN_SECRET = "<at least 32 random characters>"
$env:DEMO_LOGIN_EMAIL = "demo@example.com"
$env:DEMO_LOGIN_PASSWORD_HASH = "<output of: python -m auth.hash_password>"
```

Natural language conversion and e-mail alerts remain disabled until all their variables are set.

### 4. Create the schema and start the API

```powershell
cd backend
.venv\Scripts\python.exe -m alembic upgrade head
$env:BACKEND_NODE_ENV = "development"      # required to serve /docs
.venv\Scripts\python.exe -m uvicorn main:app --reload --port 8000
```

- Interactive docs: http://localhost:8000/docs (non-production only)
- Health: http://localhost:8000/health

All `/api/v1` endpoints require a Bearer token obtained from `POST /api/v1/auth/login`.

### 5. Start the frontend

```powershell
cd frontend
npm install
npm run dev     # http://localhost:3000
```

The frontend requires `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_DEMO_LOGIN_EMAIL` and `NEXT_PUBLIC_DEMO_LOGIN_PASSWORD` at build time. The demo account is public by design: the `/login` page displays it.

### Docker Compose (local)

```powershell
docker compose up -d
```

`docker-compose.yml` starts the API (port 8000) and Redis (no published port). It requires `DATABASE_URL`, `REDIS_PASSWORD`, `AUTH_TOKEN_SECRET`, `DEMO_LOGIN_EMAIL` and `DEMO_LOGIN_PASSWORD_HASH` among others (full list in `backend/README.md`). The API applies migrations before serving requests.

### Using the MCP servers in Kiro

`.kiro/settings/mcp.json` (versioned) points to the hosted service: set the user variable `CHIMERAFLOW_MCP_TOKEN`, add it to `kiroAgent.mcpApprovedEnvVars` in Kiro settings, then fully restart Kiro. Without a network, the stdio variant runs `backend/mcp_main.py --source <name>` with the venv Python, from a user configuration generated from `backend/mcp_servers/kiro-mcp.json`. Detail: "MCP servers" section of [backend/README.md](./backend/README.md).

---

## Tests and CI

From `backend/`:

```powershell
.venv\Scripts\python.exe -m pytest tests -q
.venv\Scripts\python.exe -m ruff check .
```

From `frontend/`: `npx tsc --noEmit`, `npm run lint`, `npm test`, `npm run build`.

Full suite with mdbtools, from the repo root:

```powershell
docker build --target test -t chimeraflow-backend-test backend; docker run --rm -v "${PWD}/data:/data:ro" chimeraflow-backend-test
```

**Last verified results:**

| Suite | Result |
|-------|--------|
| Backend, local Windows, real Redis, Hypothesis `ci` profile | 758 passed, 3 skipped (no mdbtools) |
| Backend, CI (real mdbtools and Redis) | 0 skipped, including 9 Redis integration tests |
| Frontend (Vitest) | 185 tests |

The 9 Redis integration tests (`backend/tests/test_redis_integration.py`) run only when `REDIS_TEST_URL` points to a dedicated Redis (non-zero database index, flushed before and after each test); without that variable they are skipped.

**GitHub Actions CI** (`.github/workflows/ci.yml`), five jobs: backend lint and tests (with a `redis:7-alpine` service); Docker test stage; Alembic migrations on PostgreSQL (up, drift check, down); frontend lint, tests and build; secret scan (gitleaks) across the full history.

**Operations:**
- `uptime.yml`: checks `/health` and `/login` every 30 minutes once enabled (repo variable `UPTIME_SCHEDULE_ENABLED`), opens a GitHub issue on failure.
- `smoke-prod.yml`: production smoke test, triggered on demand (scripts in `scripts/ops/`).

Test detail: [backend/tests/README.md](./backend/tests/README.md).

---

## Security

- Bearer token authentication on all `/api/v1` endpoints, except login. Token expires after 1 hour.
- Per-IP rate limiting on mutations, login and natural language conversion (Redis).
- No generated code is executed: rules are JSON validated against a strict schema, with whitelisted operators and columns.
- Source text treated as untrusted: instructions and data separated in the prompt, model output validated, displayed as plain text.
- 100% synthetic data, mounted read-only.
- Secrets in Doppler only, never in code. Secret scan (gitleaks) on every CI run.
- `/docs` not served in production. CORS whitelist only.

Known limitations with their impact: [docs/decisions/TECH_DEBT.md](./docs/decisions/TECH_DEBT.md). Among them: a single shared public demo account, deferred e-mail bounces that the send response cannot detect, and LLM retries never tested against the real proxy.

---

## Progress

Status as of 2026-11-17. Per-task detail: [.kiro/specs/chimeraflow-backend/tasks.md](./.kiro/specs/chimeraflow-backend/tasks.md).

| Phase | Status | Contents |
|-------|--------|----------|
| P0 Foundations | done | Structure, specs, steering, synthetic data, Vercel and VPS deployment |
| P1 Connectors | done | Four connectors, unified records, contract tests, MCP servers hosted over HTTP and visible in Kiro |
| P2 Rule engine | done | Normaliser, interpreter with provenance, five active rules, API, migrations, rate limiting, LLM budget, natural language conversion measured in production (9/10), e-mail alert confirmed |
| P3 Interface | UI delivered | Dashboard, composer, correlations, sandbox, real-time, FR/EN, dark theme, accessibility audit in browser |
| P4 Hardening | largely done | Authentication, smoke tests, monitoring, secret scan, documentation, real Redis in CI. Remaining: `.kiro` and `.gitignore` review, code freeze |
| P5 Submission | to do | Video, write-up, blog, Devpost form |

**Demo video:** to be published in P5.

---

## Repository structure

```
.
├── backend/                  # FastAPI API (Python 3.13)
│   ├── main.py               # FastAPI application
│   ├── config.py             # environment variables (fails at startup if missing)
│   ├── api/                  # routers: auth, sources, rules, correlations, SSE stream, normalize, demo
│   ├── auth/                 # scrypt hashing and signed tokens
│   ├── engine/               # normaliser, interpreter, pre-defined rules, NL→rule, budget, alerts
│   ├── mcp_servers/          # connectors and MCP servers (Excel, Access, WhatsApp, Mobile Money)
│   ├── models/               # SQLAlchemy models and rule seed
│   ├── schemas/              # Pydantic schemas
│   ├── migrations/           # Alembic migrations
│   ├── tests/                # test suite
│   └── Dockerfile            # base, test and runtime targets
├── frontend/                 # Next.js 15 (App Router)
│   ├── app/                  # pages: login, dashboard, rules, correlations, sandbox
│   ├── components/, hooks/, lib/
│   └── messages/             # FR and EN strings
├── data/                     # synthetic data and pre-defined rules (rules/)
├── scripts/                  # data generators; ops/: production smoke tests
├── ops/vps/                  # Traefik configuration guard on the VPS
├── docs/                     # decisions, tech debt, deployment, build log
├── .kiro/                    # specs, steering, hooks, settings/mcp.json
├── .github/workflows/        # ci.yml, uptime.yml, smoke-prod.yml
├── docker-compose.yml        # local: API and Redis
├── docker-compose.prod.yml   # production (Dokploy): API, Redis and MCP service
├── AGENTS.md                 # development rules for AI agents
├── DESIGN.md                 # design system
├── Roadmap.md                # product plan
└── LICENSE                   # MIT, LinguaSolution LLC
```

---

## Documentation

- [AGENTS.md](./AGENTS.md): development rules and environment variables
- [backend/README.md](./backend/README.md): endpoints, configuration, authentication, MCP servers
- [.kiro/specs/](./.kiro/specs/): specs, design (P1–P6), phase plan
- [docs/deployment/PRODUCTION.md](./docs/deployment/PRODUCTION.md): production, deployment, operations
- [ops/vps/README.md](./ops/vps/README.md): Traefik guard
- [docs/decisions/DECISIONS_LOG.md](./docs/decisions/DECISIONS_LOG.md): architecture decisions
- [docs/decisions/TECH_DEBT.md](./docs/decisions/TECH_DEBT.md): tech debt
- [DESIGN.md](./DESIGN.md): design system (glassmorphism, `#2563eb` blue, IBM Plex)
- [Roadmap.md](./Roadmap.md): product plan

---

## About LinguaSolution LLC

ChimeraFlow is developed by LinguaSolution LLC, drawing on its expertise in linguistic normalisation and natural language processing for multilingual and unstructured data. The same techniques are applied here to correlate messy business data.

---

## Contributing

This project was built for the Kiroween 2026 Hackathon. Contributions during the judging period (until January 29, 2027) may affect eligibility.

1. Work on the `dev` branch, never directly on `main`.
2. Follow [Conventional Commits](https://www.conventionalcommits.org/) (messages in English).
3. Read `AGENTS.md` for coding conventions.
4. Record decisions in `docs/decisions/DECISIONS_LOG.md`.

---

## Licence

MIT License, see the [LICENSE](./LICENSE) file.

Copyright (c) 2026 LinguaSolution LLC

---

## Contact

**Founder:** Fredy Zobo
**Organisation:** LinguaSolution LLC
**GitHub:** [@lefredoo](https://github.com/lefredoo)
**Hackathon:** Kiroween 2026

---

**Built in Yaoundé, Cameroon | Powered by Kiro**
