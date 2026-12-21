# OmniFit Assistant

[![CI](https://github.com/FryMondo/OmniFit_Assistant/actions/workflows/ci.yml/badge.svg)](https://github.com/FryMondo/OmniFit_Assistant/actions/workflows/ci.yml)
![TypeScript](https://img.shields.io/badge/TypeScript-6.0-3178C6?logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![Express](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL%20%2B%20Auth-3ECF8E?logo=supabase&logoColor=white)
![Google Gemini](https://img.shields.io/badge/Google%20Gemini-Structured%20NLP-4285F4?logo=googlegemini&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Compose%20%2B%20Nginx-2496ED?logo=docker&logoColor=white)

**OmniFit Assistant** is an AI-powered, voice-enabled **B2B2C** web platform for personal nutrition tracking, adaptive workout planning, coach CRM management, and gym equipment digitalization.

> **Live Demo:** _Coming soon (Oracle Cloud ARM64 + Caddy HTTPS deployment ready)_

Traditional fitness apps isolate calorie counting, workout logs, and gym infrastructure—forcing tedious manual data entry and generating plans that ignore broken machines or user injuries. OmniFit Assistant connects **Athletes (B2C)**, **Personal Coaches (B2B/B2C)**, and **Gym Managers (B2B)** in one ecosystem, combining **Web Speech API** voice input, **Google Gemini** structured JSON NLP pipelines, and **CalorieNinjas (USDA)** nutritional calculations.

<p align="center">
  <img src="docs/images/dashboard.jpg" alt="OmniFit Assistant Split-Screen Dashboard" width="900" />
</p>

---

## System Architecture

```mermaid
flowchart LR
    Browser["Browser SPA<br/>(React 19 + Web Speech API)"] -->|HTTP / SPA + /api| Nginx["Nginx 1.27<br/>(Static Assets + Reverse Proxy)"]
    Nginx -->|/api/* & /api/health/*| Backend["Express 5 API<br/>(Node 22 + TypeScript<br/>JWT · Helmet · Rate Limit)"]
    Browser -->|Auth Session & Own Profile Read| Supabase["Cloud Supabase<br/>(GoTrue Auth + PostgreSQL RLS)"]
    Backend -->|Service-Role CRUD & JWT Verify| Supabase
    Backend -->|Structured JSON NLP & Plans| Gemini["Google Gemini API"]
    Backend -->|USDA Macronutrients| CalorieNinjas["CalorieNinjas API"]
```

### Tech Stack

- **Frontend (`frontend/`)**: React 19, TypeScript, Vite 8, React Router 7, Web Speech API (`uk-UA`), Custom CSS, Nginx 1.27
- **Backend (`backend/`)**: Node.js 22, Express 5, TypeScript, Helmet, `express-rate-limit`, Jest 30, Supertest, ESLint 10
- **Database & Auth (`database/`)**: PostgreSQL via Supabase (3NF + `JSONB`, ENUMs, `auth.users` trigger, Row Level Security, B-Tree indexes)
- **External AI & Nutrition APIs**: Google Gemini API (structured `responseSchema` JSON generation & prompt engineering), CalorieNinjas API (USDA FoodData Central)
- **DevOps & Quality**: Multi-stage Dockerfiles, Docker Compose with healthchecks, GitHub Actions CI, OpenAPI 3.1 specification

---

## Key Features by Role (B2B2C Model)

### 1. Athlete Module (B2C)
- **AI Speech-to-Nutrition Parser**: Dictate or type natural phrases (e.g., *"200 грамів вареної курки та 150 грамів гречки"* or raw/cooked descriptions with phonetic tolerance). Gemini extracts English product entities & cooking coefficients, recognizes the user's private custom meals, and queries CalorieNinjas (USDA) for exact calories and P/F/C totals.
- **Mifflin-St Jeor Macro Calculator**: Computes personalized BMR, TDEE, and daily Protein/Fat/Carb targets from biometrics, activity multiplier, and goal (`lose`, `maintain`, `gain`).
- **Private Custom Meals Repository**: Save recurring homemade recipes with automatic macro aggregation for rapid reuse in voice/text logging.
- **Context-Aware AI Workout Generator**: Two-stage Gemini pipeline enforcing mandatory injury safety checks (`MISSING_INJURY_INFO` guard) and filtering out broken gym equipment (`is_available`) for the athlete's linked gym.
- **Interactive Plan Builder & Live Workout Tracker**: Reorder training days, edit exercises/sets/reps/rest intervals, add rest days, check off sets with a persistent countdown rest timer, and track strength Personal Records.
- **Gym Catalog & Reviews**: Browse fitness centers, verify live open/closed status from weekly schedules, apply for membership, and submit 1–5 star ratings.

### 2. Coach CRM Module (B2B / B2C)
- **Client Roster & Requests**: Accept or reject incoming athlete mentoring requests (`coach_athlete_relations`).
- **Remote Monitoring & Plan Editing**: Inspect linked athletes' daily nutrition logs, biometrics, and workout progress, and remotely edit their AI-generated training plans in real time.

### 3. Gym Manager Module (B2B)
- **Multi-Gym Administration**: Create and manage multiple gym locations, branding descriptions, addresses, and 7-day operating schedules.
- **Live Equipment Inventory Map**: Add/edit machines, set quantities, and toggle items between **Available** and **In Repair**—automatically excluding unavailable machines from members' AI workout generation.
- **Staff & Member Approvals**: Approve/reject coach staff applications and manage facility client memberships.

---

## UI Showcase

### Athlete Workspace

| AI Nutrition Tracker (Voice + USDA Macros) | AI Workout Program Generator |
| :---: | :---: |
| <img src="docs/images/nutrition-tracker.jpg" alt="Nutrition Tracker" width="420" /> | <img src="docs/images/program-generator.jpg" alt="AI Program Generator" width="420" /> |

| Interactive Workout Plan Builder | Live Workout Execution Tracker |
| :---: | :---: |
| <img src="docs/images/workout-plan-builder.jpg" alt="Workout Plan Builder" width="420" /> | <img src="docs/images/workout-tracker.jpg" alt="Live Workout Tracker" width="420" /> |

### Coach CRM, Gym Management & Profile

| Coach Client Roster | Gym Equipment Inventory (Repair Status) |
| :---: | :---: |
| <img src="docs/images/coach-clients.jpg" alt="Coach Clients CRM" width="420" /> | <img src="docs/images/manager-gym-equipment.jpg" alt="Gym Equipment Manager" width="420" /> |

| Fitness Center Catalog | Athlete Profile & Injury Map |
| :---: | :---: |
| <img src="docs/images/gyms-catalog.jpg" alt="Gyms Catalog" width="420" /> | <img src="docs/images/profile-metrics.jpg" alt="Athlete Profile Metrics" width="420" /> |

<details>
<summary><strong>View all 12 additional application screens (Auth, Macro Calculator, Custom Meals, Personal Records, Gym Details, Manager & Profile tabs)</strong></summary>

<br />

| Sign In | Registration (Role Selection) |
| :---: | :---: |
| <img src="docs/images/auth-login.jpg" alt="Login Screen" width="420" /> | <img src="docs/images/auth-register.jpg" alt="Registration Screen" width="420" /> |

| Mifflin-St Jeor Macro Calculator | Private Custom Meals Builder |
| :---: | :---: |
| <img src="docs/images/macro-calculator.jpg" alt="Macro Calculator" width="420" /> | <img src="docs/images/custom-meals.jpg" alt="Custom Meals" width="420" /> |

| Personal Records Tracker | Gym Details & Star Rating |
| :---: | :---: |
| <img src="docs/images/personal-records.jpg" alt="Personal Records" width="420" /> | <img src="docs/images/gym-details.jpg" alt="Gym Details" width="420" /> |

| Manager — My Gyms List | Manager — Gym General Settings |
| :---: | :---: |
| <img src="docs/images/manager-gyms.jpg" alt="Manager Gyms List" width="420" /> | <img src="docs/images/manager-gym-general.jpg" alt="Manager Gym General" width="420" /> |

| Manager — Weekly Operating Schedule | Profile — Gym & Coach Network |
| :---: | :---: |
| <img src="docs/images/manager-gym-schedule.jpg" alt="Manager Gym Schedule" width="420" /> | <img src="docs/images/profile-network.jpg" alt="Profile Network" width="420" /> |

| Profile — Settings & Biometrics Editor | Navigation Drawer Menu |
| :---: | :---: |
| <img src="docs/images/profile-settings.jpg" alt="Profile Settings" width="420" /> | <img src="docs/images/navigation-menu.jpg" alt="Navigation Menu" width="260" /> |

</details>

---

## Quick Start with Docker (Recommended)

Docker Compose builds and runs both the **Nginx frontend** (`:8080`) and **Express backend** (`:5000`) connected to your Cloud Supabase project, with automatic container healthchecks and `/api` reverse proxying.

### Prerequisites
- [Docker Desktop](https://www.docker.com/products/docker-desktop/) (or Docker Engine + Compose v2)
- A configured [Supabase](https://supabase.com/) project (see [Database Setup](#database-setup))
- API keys for [Google Gemini](https://ai.google.dev/) and [CalorieNinjas](https://calorieninjas.com/api)

### Steps

1. **Clone the repository:**
   ```bash
   git clone https://github.com/FryMondo/OmniFit_Assistant.git
   cd OmniFit_Assistant
   ```

2. **Configure environment files:**
   ```bash
   cp .env.example .env
   cp backend/.env.example backend/.env
   ```
   - Fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in the root `.env` (used as Vite build args for the frontend container).
   - Fill in `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, and `CALORIE_NINJAS_KEY` in `backend/.env` (injected into the backend container at runtime via `env_file`—never baked into images).

3. **Build and start the containers:**
   ```bash
   docker compose up --build -d
   ```

4. **Verify deployment:**
   - Open the web app: `http://localhost:8080`
   - Check backend liveness through Nginx proxy: `http://localhost:8080/api/health/live`
   - Check Supabase readiness through Nginx proxy: `http://localhost:8080/api/health/ready`

---

## Local Development Setup

### Prerequisites
- [Node.js](https://nodejs.org/) v22+ (LTS)
- npm v9+

### 1. Install dependencies
```bash
npm --prefix backend install
npm --prefix frontend install
```

### 2. Configure environment variables
```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```
Populate both `.env` files with your Supabase, Gemini, and CalorieNinjas credentials (never commit `.env` files).

### 3. Run backend and frontend concurrently (two terminals)

**Terminal 1 — Backend API (`http://localhost:5000`):**
```bash
npm run dev:backend
```

**Terminal 2 — Frontend Vite Dev Server (`http://localhost:5173`):**
```bash
npm run dev:frontend
```

---

## Environment Variables

| File | Variables | Purpose |
| :--- | :--- | :--- |
| [`.env.example`](./.env.example) | `FRONTEND_BIND`, `FRONTEND_PORT`, `BACKEND_BIND`, `BACKEND_PORT`, `CORS_ORIGIN`, `TRUST_PROXY`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | Docker Compose loopback binding, ports, proxy hops (`1` Nginx / `2` Caddy+Nginx), CORS, and frontend build-time public variables |
| [`backend/.env.example`](./backend/.env.example) | `PORT`, `NODE_ENV`, `CORS_ORIGIN`, `TRUST_PROXY`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, `CALORIE_NINJAS_KEY`, `GEMINI_MODEL`, `DEMO_MODE`, `ALLOW_DEMO_SEED` | Runtime backend configuration (fail-fast validated in `backend/src/config/env.ts`) |
| [`frontend/.env.example`](./frontend/.env.example) | `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_API_URL` | Frontend client configuration (`VITE_API_URL` defaults to `/api` in Docker) |

### Optional Demo Mode & Seed Data
- Set `DEMO_MODE=true` in `backend/.env` to expose `{ "demoMode": true }` on `GET /api/meta` and show the **1-click demo login** block (**Athlete / Coach / Gym Manager**) on `/auth`. Keep it `false` by default for non-demo environments.
- To idempotently seed the 3 confirmed demo accounts and realistic Ukrainian sample data (gym, equipment, relations, workout plan, nutrition logs, custom meals, PRs, and review), run explicitly with `ALLOW_DEMO_SEED=true`:
  ```bash
  cd backend
  ALLOW_DEMO_SEED=true npm run seed:demo
  ```
- Set `GEMINI_MODEL` in `backend/.env` (default: `gemini-3.5-flash-lite`) to switch Gemini models without rebuilding Docker images.

---

## Database Setup

OmniFit Assistant uses 11 PostgreSQL tables integrated with Supabase Auth (`auth.users`) via the `handle_new_user()` trigger and hardened with Row Level Security (RLS) and foreign key indexes.

1. Open the **SQL Editor** in your Supabase project.
2. Execute all SQL files in `database/migrations/` in numeric order from `01_create_profiles.sql` through `13_security_hardening.sql` (includes RLS + indexes in `12_add_rls_and_indexes.sql` and `initiated_by`, self-relation guard, `search_path` hardening, and atomic gym rating triggers in `13_security_hardening.sql`).

See **[database/README.md](./database/README.md)** for the full Mermaid ER diagram, RLS policy breakdown, and local Supabase CLI instructions.

---

## Testing & CI/CD

### Local Verification Commands

```bash
# Fast offline unit & API security tests (no API keys or .env required)
npm run test:backend

# Linters (zero errors / zero warnings)
npm run lint:backend
npm run lint:frontend

# Production builds
npm run build:backend
npm run build:frontend

# Live AI & external API evaluation tests (requires valid backend/.env)
npm --prefix backend run test:integration
```

### Continuous Integration ([`.github/workflows/ci.yml`](./.github/workflows/ci.yml))
Every push and pull request to `master` / `main` runs 3 parallel jobs on Ubuntu (Node.js 22):
1. **Frontend**: `npm ci` -> `npm run lint` -> `npm run build`
2. **Backend**: `npm ci` -> `npm run lint` -> `npm run build` -> `npm test` (unit & security suite)
3. **Docker**: Multi-stage Buildx verification of both `backend/Dockerfile` and `frontend/Dockerfile`

---

## Security Highlights

- **Bearer JWT Verification**: All protected routes validate Supabase JWTs via `requireAuth` (`supabase.auth.getUser(token)`) and resolve user roles server-side.
- **Role & Ownership Enforcement**: `assertSelfOrActiveCoach` isolates athlete records to the owner and their active coach; `PUT /api/profiles/:id`, `/api/custom-meals/:id`, `/api/exercise-logs/:id`, and `/api/metrics/:athleteId` whitelist editable fields (preventing role escalation and mass assignment); `coach_athlete_relations` enforces `initiated_by` so only the recipient can approve; `gym_memberships` and `gym_reviews` enforce owner/self access and server-derived `user_id`.
- **Row Level Security (RLS)**: Enabled on all 11 Supabase tables (`12_add_rls_and_indexes.sql`), blocking anonymous `anon` table access while allowing scoped client reads, hardened by `13_security_hardening.sql`.
- **Rate Limiting & HTTP Hardening**: `helmet`, strict `CORS_ORIGIN` allowlist, configurable `TRUST_PROXY`, `100kb` JSON payload cap, `2000`-char AI prompt cap with structured delimiters, and tiered `express-rate-limit` policies (per-user 20 req/15m on AI routes, 20 req/15m on Auth, 120 req/15m globally).
- **Container & Secret Hygiene**: Fail-fast env validation on startup, isolated Supabase auth client (`persistSession: false`), non-root `node` runtime user in Docker, and strict `.gitignore` / `.dockerignore` rules.

---

## API & Submodule Documentation

- **OpenAPI 3.1 Specification**: [`backend/openapi.yaml`](./backend/openapi.yaml)
- **Backend Guide**: [`backend/README.md`](./backend/README.md)
- **Frontend Guide**: [`frontend/README.md`](./frontend/README.md)
- **Database & Migrations Guide**: [`database/README.md`](./database/README.md)

---

## Academic Context (Bachelor's Thesis)

This project was developed as a Bachelor's Graduation Thesis at **National Technical University of Ukraine "Igor Sikorsky Kyiv Polytechnic Institute" (KPI)** — Faculty of Informatics and Computer Science (FICE / ФІОТ), Department of Information Systems and Technologies (IST / ІСТ), Group ІА-22 (2026).

- **Thesis Title**: *Support System for Caloric Balance and Training Effectiveness* (*«Система підтримки калорійного балансу та результативності тренувань»*)
- **Author**: Roman Ptachyk (*Птачик Роман Сергійович*)
- **Academic Artifacts (`docs/`)**:
  - [Explanatory Note / Пояснювальна записка (PDF)](./docs/%D0%9F%D0%97%D0%91%D0%9F_%D0%86%D0%A1%D0%A2_%D0%9A%D0%9F%D0%86_2026_%D0%9F%D1%82%D0%B0%D1%87%D0%B8%D0%BA%20%D0%A0.%D0%A1.pdf)
  - [UML & ER Graphic Materials / Графічний матеріал — Д1–Д5 (PDF)](./docs/%D0%93%D0%9C%D0%91%D0%9F_%D0%86%D0%A1%D0%A2_%D0%9A%D0%9F%D0%86_2026_%D0%9F%D1%82%D0%B0%D1%87%D0%B8%D0%BA%20%D0%A0.%D0%A1.pdf) *(Use Case, Component, ER, Sequence, and Activity diagrams)*
  - [Editable Diagrams Source (Draw.io)](./docs/%D0%94%D1%96%D0%B0%D0%B3%D1%80%D0%B0%D0%BC%D0%B8.drawio)
