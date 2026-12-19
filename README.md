# 🍆 Baklazhan Market

A full-stack online grocery store for Almaty with three shopping modes: **Healthy**, **Treats** and **21+**.
The shopper picks a mode first, and the site shows only the matching categories, filters and hints.
Alcohol and tobacco open only after an age check that the server verifies.

Group project, IT-2604: Ilya Radionov · Kirill Shevtsov · Ruslan Zakirov · Egor Bazhan

| | |
| --- | --- |
| **Live demo** | https://baklazhan-market.onrender.com (demo accounts: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)) |
| **Repository** | https://github.com/ShevtsovKirill/baklazhan_project |
| **Project report** | [docs/PROJECT_REPORT.md](docs/PROJECT_REPORT.md) |

## Features

**Shopper (role `customer`)**
- Catalog of 130 products in 22 categories, three modes, search, price/country filters, sorting
- Cart with a free-delivery progress bar (delivery 799 ₸, free from 8,000 ₸)
- Checkout form with client-side and server-side validation
- Registration, login, logout; profile; **My orders** with cancellation of a new order
- “Picked for you” recommendations based on purchase history
- Age check for 21+ (signed cookie, verified on the server)
- Responsive layout from 360 px phones to desktops

**Administrator (role `admin`)** — `/admin`
- Products: full CRUD with validation
- Orders: list, filter by status, details, status changes, deletion
- Customers: list with order totals, block and unblock
- Feedback: list, status, deletion; dashboard with sales and rating stats

## Architecture

```mermaid
flowchart LR
  B[Browser] -->|HTTPS| W["frontend/<br>Next.js 16 + TypeScript"]
  W -->|/api/*| A["backend/<br>Express 5 REST API"]
  W -->|/api/reco/*| R["recommendations/<br>FastAPI"]
  A --> P[(PostgreSQL)]
  R --> S[(SQLite<br>purchase history)]
```

The browser talks only to the site. Next.js forwards `/api/*` to the REST API and `/api/reco/*` to the
recommendation service, so session cookies stay first-party and no CORS is needed.

| Part | Stack | Folder |
| --- | --- | --- |
| Frontend | Next.js 16 (App Router), React 19, TypeScript, CSS Modules | [`frontend/`](frontend) |
| REST API | Node.js 22, Express 5, zod, bcrypt, helmet, express-rate-limit | [`backend/`](backend) |
| Database | PostgreSQL 14+ — 10 tables, foreign keys, CHECK constraints | [`backend/db/schema.sql`](backend/db/schema.sql) |
| Recommendations | Python 3, FastAPI, 21 rules | [`recommendations/`](recommendations) |
| Security tests | Node.js test runner, 51 tests | [`security/`](security) |
| Deployment | Docker, Render Blueprint, GitHub Actions CI | [`Dockerfile`](Dockerfile), [`render.yaml`](render.yaml) |

## Quick start (local)

You need **Node.js 20.9+**, **PostgreSQL 14+** (or Docker) and, for recommendations, **Python 3.10+**.

```bash
# 1. Database — either Docker…
cd backend && docker compose up -d && cd ..
#    …or an installed PostgreSQL:
#    CREATE USER baklazhan WITH PASSWORD 'baklazhan';
#    CREATE DATABASE baklazhan OWNER baklazhan;

# 2. REST API → http://localhost:4000/api/health
cd backend
cp .env.example .env
npm install
npm run db:migrate && npm run db:seed
npm start

# 3. Recommendations (optional) → http://localhost:8000/docs
pip install -r recommendations/requirements.txt
uvicorn app:app --app-dir recommendations --port 8000

# 4. Site → http://localhost:3000
cd frontend
npm install
npm run dev
```

On Windows, once PostgreSQL is running, double-click [`start.bat`](start.bat) (macOS/Linux: `start.sh`).

### Demo accounts (local defaults from `backend/.env.example`)

| Role | Where | Login | Password |
| --- | --- | --- | --- |
| Administrator | `/admin` | `admin` | `Baklazhan-Admin-2026` |
| Customer | `/account` | `demo@baklazhan.kz` | `Demo-Customer-2026` |

New customers can also register at `/account`.

## Tests

| Suite | Command | Tests |
| --- | --- | --- |
| REST API: CRUD, validation, auth, roles, errors (real PostgreSQL) | `cd backend && npm test` | 40 |
| Recommendations | `pytest recommendations -q` | 30 |
| Security: SQLi, XSS, CSRF, DoS, brute force, access control | `cd security && npm test` (app running) | 51 |
| Frontend | `cd frontend && npm run lint && npm run build` | lint + type check |

GitHub Actions runs the API, recommendation and frontend checks on every push ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)).
Details and the manual usability checklist: [docs/TESTING.md](docs/TESTING.md).

## Documentation

| Document | What's inside |
| --- | --- |
| [docs/PROJECT_REPORT.md](docs/PROJECT_REPORT.md) | Problem, goals, requirements, design decisions, results |
| [docs/API.md](docs/API.md) | Every REST endpoint: method, access, request and response |
| [docs/DATABASE.md](docs/DATABASE.md) | ER diagram, tables, keys and constraints |
| [docs/TESTING.md](docs/TESTING.md) | Automated tests and usability checklist |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | Deploying to Render, environment variables |
| [security/SECURITY_REPORT.md](security/SECURITY_REPORT.md) | Vulnerability analysis and protection (in Russian) |
| [docs/recommendations.md](docs/recommendations.md) | How the recommendation rules work (in Russian) |
| [docs/feedback-report.md](docs/feedback-report.md) | Customer survey and changes made after it (in Russian) |

## Repository layout

```
frontend/         Next.js site: catalog, cart, checkout, account, admin panel
backend/          Express REST API, PostgreSQL schema and seed data, API tests
recommendations/  FastAPI recommendation service and its tests
security/         Security test suite and report
docs/             Project documentation
deploy/           Container start script
Dockerfile        One image: site + API + recommendations
render.yaml       Render Blueprint: database + web service
```

## Git workflow

Each feature was developed in its own branch and merged into `main`: `Front` (first version),
`section_renaming`, `feature/nextjs-migration` (PR #1), `feature/recommendations`, `security` (PR #2).
