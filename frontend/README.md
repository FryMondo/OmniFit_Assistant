# OmniFit Assistant — Frontend SPA

React 19 + TypeScript + Vite 8 single-page application providing role-based dashboards for **Athletes**, **Coaches**, and **Gym Managers**, zero-UI voice input via the browser **Web Speech API**, and production static hosting via **Nginx** with reverse proxying to `/api`.

---

## Tech Stack & Architecture

- **Framework**: React 19, TypeScript 6, Vite 8, React Router 7
- **Auth & Session**: `@supabase/supabase-js` v2 (`src/config/supabaseClient.ts` + `src/context/AuthContext.tsx`)
- **Voice Input**: Native browser `SpeechRecognition` / `webkitSpeechRecognition` (`uk-UA`) integrated into the Nutrition Tracker and AI Program Generator
- **Styling**: Custom dark-mode CSS per module (no heavy UI runtime overhead)
- **Production Serving**: Multi-stage Docker build served by `nginx:1.27-alpine` (`nginx.conf`)

```text
frontend/
├── public/
│   └── favicon.svg
├── src/
│   ├── App.tsx                  # Route definitions with RBAC <ProtectedRoute>
│   ├── config/
│   │   ├── api.ts               # Centralized API_BASE_URL (import.meta.env.VITE_API_URL || '/api')
│   │   └── supabaseClient.ts    # Browser Supabase client (anon key, fail-fast env check)
│   ├── context/
│   │   ├── AuthContext.tsx      # Session listener, profile loader, logout handler
│   │   └── useAuth.ts           # Context object & useAuth hook
│   ├── components/
│   │   └── ProtectedRoute.tsx   # Role-based access control guard
│   ├── types/                   # Shared TypeScript interfaces for API payloads
│   └── pages/                   # 14 feature views (Auth, Dashboard, Nutrition, Workouts, Manager, etc.)
├── nginx.conf                   # SPA fallback, /api reverse proxy (120s timeout), gzip, security headers
├── vite.config.ts               # Vite build config + local dev /api proxy
├── Dockerfile                   # Multi-stage Node 22 -> Nginx 1.27 Alpine build with VITE_* build args
└── .env.example                 # Frontend environment template
```

---

## Routes & Role-Based Access Control (RBAC)

`ProtectedRoute` reads the signed-in user's role from `AuthContext` (`athlete`, `coach`, `manager`) and redirects unauthorized access attempts to `/auth` or the user's role home route (`/dashboard` or `/manager/dashboard`):

| Route | Page Component | Allowed Roles | Key Capabilities |
| :--- | :--- | :--- | :--- |
| `/auth` | `Auth` | Public | Email/password login and role-aware registration |
| `/dashboard` | `Dashboard` | `athlete`, `coach` | Split-screen overview (calories & today's workout) with keyboard arrow navigation |
| `/nutrition/:userId?` | `Nutrition` | `athlete`, `coach` | Daily calorie ring, P/F/C progress bars, AI voice/text meal logging |
| `/calculator/:userId?` | `MacroCalculator` | `athlete`, `coach` | Mifflin-St Jeor BMR/TDEE and daily macronutrient calculator |
| `/meals/:userId?` | `MyMeals` | `athlete`, `coach` | Private custom meal & recipe builder with auto macro calculation |
| `/workouts/:userId?` | `Workouts` | `athlete`, `coach` | Interactive daily workout tracker with set checkboxes and floating rest timer |
| `/generator/:userId?` | `ProgramGenerator` | `athlete`, `coach` | AI workout generator (voice/text or structured form) pre-filled with available gym equipment (`is_available`) and injuries |
| `/my-plan/:userId?` | `MyPlan` | `athlete`, `coach` | Carousel split editor for reordering days, editing sets/reps/rest, and adding rest days |
| `/records/:userId?` | `PersonalRecords` | `athlete`, `coach` | Exercise weight/reps personal record log |
| `/gyms` | `Gyms` | `athlete`, `coach` | Searchable fitness center catalog with real-time open/closed status |
| `/gyms/:id` | `GymDetails` | `athlete`, `coach` | Facility schedule, available equipment, coaching staff, membership join, 1–5 star rating |
| `/profile/:userId?` | `Profile` | All authenticated | Biometrics (`Metrics`), gym/coach connections (`Network`), profile settings |
| `/clients` | `CoachClients` | `coach` | Incoming athlete requests, active roster, remote nutrition/plan management |
| `/manager/dashboard` | `ManagerDashboard` | `manager` | Multi-gym CRM: general info, weekly schedules, equipment inventory & repair toggles, staff & client approvals |

---

## API Configuration & Proxy Behavior

All pages import `API_BASE_URL` from `src/config/api.ts`:

```ts
export const API_BASE_URL = (import.meta.env.VITE_API_URL || '/api').replace(/\/+$/, '');
```

- **Local Development (`npm run dev`)**: You can set `VITE_API_URL=http://localhost:5000/api` or `VITE_API_URL=/api`. `vite.config.ts` proxies `/api` requests to `http://localhost:5000`.
- **Docker / Production (`nginx.conf`)**: The bundle is compiled with `VITE_API_URL=/api`. Nginx serves the SPA with `try_files $uri $uri/ /index.html;`, exposes `/nginx-health`, and proxies `/api/*` (as well as `/api/health/live` and `/api/health/ready`) to `http://backend:5000` with `proxy_read_timeout 120s` to accommodate Gemini LLM responses.

---

## Environment Variables & Docker Build Args

Vite embeds `VITE_*` variables into the static JavaScript bundle at **build time** (not container runtime). Never place secret server keys in `frontend/.env`.

| Variable | Required | Default | Description |
| :--- | :---: | :--- | :--- |
| `VITE_SUPABASE_URL` | **Yes** | — | Supabase project URL. |
| `VITE_SUPABASE_ANON_KEY` | **Yes** | — | Supabase public anonymous key (safe for browser use with RLS enabled). |
| `VITE_API_URL` | No | `/api` | Backend API base URL (`http://localhost:5000/api` locally, `/api` behind Nginx). |

When building the frontend Docker image directly, pass these via `--build-arg`:

```bash
docker build \
  --build-arg VITE_SUPABASE_URL=https://your-project.supabase.co \
  --build-arg VITE_SUPABASE_ANON_KEY=your-anon-key \
  --build-arg VITE_API_URL=/api \
  -t omnifit-frontend ./frontend
```

---

## Scripts & Local Development

```bash
cd frontend
npm install
cp .env.example .env   # then fill in VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY
```

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start the Vite dev server on `http://localhost:5173`. |
| `npm run lint` | Run ESLint across the entire frontend codebase. |
| `npm run build` | Type-check (`tsc -b`) and build the production bundle into `dist/`. |
| `npm run preview` | Locally preview the compiled production build. |
