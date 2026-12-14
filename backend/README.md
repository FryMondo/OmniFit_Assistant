# OmniFit Assistant — Backend API

Node.js / Express 5 / TypeScript REST API serving as the application gateway, authentication verifier, B2B2C business-logic layer, and AI orchestration engine for **OmniFit Assistant**.

Full API contract: **[openapi.yaml](./openapi.yaml)** (OpenAPI 3.1.0).

---

## Architecture & Directory Structure

The service separates HTTP wiring (`app.ts`) from process lifecycle (`server.ts`) so the Express app can be tested directly with Supertest without binding a network port.

```text
backend/
├── src/
│   ├── app.ts                       # Express 5 app, security middleware, healthchecks, routes, error handlers
│   ├── server.ts                    # HTTP listener on 0.0.0.0:PORT + graceful SIGTERM/SIGINT shutdown
│   ├── config/
│   │   ├── env.ts                   # Fail-fast environment loader & validator (single dotenv entry point)
│   │   ├── gemini.config.ts         # Google Gemini structured JSON models & system prompt loaders
│   │   └── supabase.ts              # Service-role admin client (persistSession: false) + ephemeral auth client
│   ├── middleware/
│   │   └── auth.middleware.ts       # requireAuth (Supabase JWT + profile role) & assertSelfOrActiveCoach
│   ├── prompts/                     # Externalized LLM system instructions (copied into dist/prompts on build)
│   │   ├── calories_voice_instructions.txt
│   │   ├── fitness_voice_instructions.txt
│   │   └── fitness_instructions.txt
│   ├── routes/                      # 12 REST route modules (auth, profiles, metrics, nutrition, workouts, gyms, etc.)
│   └── services/
│       ├── auth/                    # Supabase Auth register/login wrapper with normalized public errors
│       ├── db/                      # 11 PostgreSQL data-access services via @supabase/supabase-js
│       ├── calorie.ninjas.service.ts
│       ├── fitness.service.ts       # Two-stage Gemini NLP voice parsing & workout plan generation
│       ├── macro_calculator.service.ts  # Mifflin-St Jeor BMR/TDEE & P/F/C macro calculator
│       └── nutrition.service.ts     # Gemini NLP extraction + custom meal matching + CalorieNinjas USDA lookup
├── tests/
│   ├── unit/                        # Fast, offline deterministic unit & API security tests (CI default)
│   └── integration/                 # Live AI & external API evaluation tests (manual run)
├── Dockerfile                       # Multi-stage Node 22 Alpine build (non-root `node` user + HEALTHCHECK)
├── openapi.yaml                     # OpenAPI 3.1.0 API specification
└── .env.example                     # Environment variable template
```

---

## Environment Variables

Copy `.env.example` to `.env` and fill in your credentials (`backend/.env` is gitignored and never copied into Docker images):

| Variable | Required | Default | Description |
| :--- | :---: | :--- | :--- |
| `PORT` | No | `5000` | HTTP port the Express server listens on (`1–65535`). |
| `NODE_ENV` | No | `development` | Runtime mode: `development`, `production`, or `test`. |
| `CORS_ORIGIN` | No | `http://localhost:5173` | Comma-separated list of allowed browser origins (e.g., `http://localhost:8080`). |
| `SUPABASE_URL` | **Yes** | — | Supabase project URL. |
| `SUPABASE_SERVICE_ROLE_KEY` | **Yes** | — | Supabase service-role secret key (server-side only, never exposed to browser). |
| `GEMINI_API_KEY` | **Yes** | — | Google Gemini API key for NLP parsing and workout generation. |
| `CALORIE_NINJAS_KEY` | **Yes** | — | CalorieNinjas API key for USDA macronutrient lookup. |

Startup validation in `src/config/env.ts` fails fast with an explicit list of any missing or malformed variables before the server binds a port.

---

## Security & Reliability Highlights

- **JWT Authentication (`requireAuth`)**: Validates `Authorization: Bearer <token>` against `supabase.auth.getUser(token)` and attaches the user's `id` and `role` (`athlete`, `coach`, `manager`) from `profiles`.
- **RBAC & Ownership Guards**:
  - `assertSelfOrActiveCoach` scopes athlete metrics, nutrition logs, custom meals, workouts, and exercise logs to the athlete or a coach with an `active` row in `coach_athlete_relations`.
  - `PUT /api/profiles/:id` restricts updates to the authenticated owner and whitelists `username`, `first_name`, and `last_name` (preventing mass-assignment role escalation).
  - Gym and equipment mutations (`POST`/`PUT`/`DELETE`) verify that the caller has the `manager` role and owns the target gym (`manager_id === req.user.id`).
- **Isolated Supabase Clients**: The shared database client disables session persistence (`persistSession: false`, `autoRefreshToken: false`), while login/registration use a separate auth client so user sessions never mutate the service-role client.
- **HTTP Hardening & Rate Limiting**:
  - `helmet()` security headers, strict `CORS_ORIGIN` allowlist, `trust proxy` (for Nginx), and `100kb` JSON body limit.
  - `express-rate-limit`: **120 req / 15 min** globally on `/api`, **20 req / 15 min** on `/api/auth`, and **20 req / 15 min** on AI endpoints (`POST /api/workouts/generate`, `POST /api/nutrition/calculate`).
- **Safe Error Handling & Graceful Shutdown**: Normalized 400/404/413/500 JSON responses without stack-trace leakage; clean `SIGTERM`/`SIGINT` server drain with a 10-second fallback timeout.

---

## Health Endpoints

| Endpoint | Purpose | Success Response |
| :--- | :--- | :--- |
| `GET /health` | Liveness alias | `200 { "status": "ok", "uptime": ... }` |
| `GET /health/live` | Docker `HEALTHCHECK` liveness probe | `200 { "status": "ok", "uptime": ... }` |
| `GET /health/ready` | Readiness probe (verifies Supabase connectivity with a 3s timeout) | `200` or `503 { "status": "error", "dependency": "supabase" }` |

When deployed behind the frontend Nginx container, health routes are also exposed at `/api/health/live` and `/api/health/ready`.

---

## Scripts & Local Development

```bash
cd backend
npm install
cp .env.example .env   # then fill in your API keys
```

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start the API in development mode via `ts-node src/server.ts`. |
| `npm run build` | Compile TypeScript to `dist/` and copy `src/prompts/` to `dist/prompts/` (cross-platform). |
| `npm start` | Run the compiled production build (`node dist/server.js`). |
| `npm run lint` | Run ESLint across `src/` and `tests/`. |
| `npm test` | Run fast, offline unit & API security tests (`tests/unit/` — used in CI). |
| `npm run test:integration` | Run live Gemini / CalorieNinjas / Supabase NLP evaluation tests (`tests/integration/`). Requires a valid `.env`. |

---

## API Documentation

See **[openapi.yaml](./openapi.yaml)** for the complete OpenAPI 3.1.0 schema covering all 12 route groups, request/response payloads, error formats, and Bearer JWT requirements. You can preview it in [Swagger Editor](https://editor.swagger.io/) or any OpenAPI 3.1 compatible tool.
