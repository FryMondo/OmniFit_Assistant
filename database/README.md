# OmniFit Assistant — Database Schema & Migrations

Relational PostgreSQL schema hosted on **Supabase**, combining 3NF relational integrity (ENUMs, foreign keys with `ON DELETE CASCADE`, unique constraints, B-Tree indexes) with `JSONB` columns for flexible AI-generated workout plans, nutrition logs, custom meal recipes, and gym schedules.

For the formal academic ER diagram (GOST/DSTU sheet), see [Graphic Materials PDF](../docs/%D0%93%D0%9C%D0%91%D0%9F_%D0%86%D0%A1%D0%A2_%D0%9A%D0%9F%D0%86_2026_%D0%9F%D1%82%D0%B0%D1%87%D0%B8%D0%BA%20%D0%A0.%D0%A1.pdf) (Sheet Д3) and [Draw.io source](../docs/%D0%94%D1%96%D0%B0%D0%B3%D1%80%D0%B0%D0%BC%D0%B8.drawio).

---

## Entity-Relationship Diagram

```mermaid
erDiagram
    AUTH_USERS {
        uuid id PK
        string email
        jsonb raw_user_meta_data
    }

    PROFILES {
        uuid id PK, FK
        varchar username UK
        user_role role
        varchar first_name
        varchar last_name
        timestamptz created_at
    }

    ATHLETE_METRICS {
        uuid id PK
        uuid athlete_id FK, UK
        user_gender gender
        date date_of_birth
        float weight_kg
        float height_cm
        varchar experience_level
        varchar[] injuries
        varchar goal
        float target_calories
        float target_protein
        float target_fat
        float target_carbs
        timestamptz updated_at
    }

    GYMS {
        uuid id PK
        uuid manager_id FK
        varchar name
        varchar address
        text description
        int total_score
        int total_votes
        jsonb schedule
        timestamptz created_at
    }

    GYM_EQUIPMENT {
        uuid id PK
        uuid gym_id FK
        varchar equipment_name
        int quantity
        boolean is_available
        timestamptz updated_at
    }

    COACH_ATHLETE_RELATIONS {
        uuid id PK
        uuid coach_id FK
        uuid athlete_id FK
        relation_status status
        timestamptz created_at
    }

    GYM_MEMBERSHIPS {
        uuid id PK
        uuid gym_id FK
        uuid user_id FK
        gym_user_type user_type
        varchar status
        timestamptz joined_at
    }

    WORKOUTS {
        uuid id PK
        uuid athlete_id FK
        varchar plan_name
        jsonb workout_data
        timestamptz created_at
    }

    NUTRITION_LOGS {
        uuid id PK
        uuid athlete_id FK
        user_meal_type meal_category
        jsonb meal_data
        float total_calories
        timestamptz logged_at
    }

    CUSTOM_MEALS {
        uuid id PK
        uuid athlete_id FK
        varchar name
        jsonb ingredients
        float total_calories
        float total_protein
        float total_fat
        float total_carbs
        timestamptz created_at
        timestamptz updated_at
    }

    EXERCISE_LOGS {
        uuid id PK
        uuid athlete_id FK
        varchar exercise_name
        float weight_kg
        int reps
        timestamptz performed_at
    }

    GYM_REVIEWS {
        uuid id PK
        uuid gym_id FK
        uuid user_id FK
        smallint score
    }

    AUTH_USERS ||--|| PROFILES : "trigger handle_new_user"
    PROFILES ||--o| ATHLETE_METRICS : "has biometrics"
    PROFILES ||--o{ WORKOUTS : "owns plans"
    PROFILES ||--o{ NUTRITION_LOGS : "logs meals"
    PROFILES ||--o{ CUSTOM_MEALS : "creates recipes"
    PROFILES ||--o{ EXERCISE_LOGS : "tracks PRs"
    PROFILES ||--o{ COACH_ATHLETE_RELATIONS : "as coach"
    PROFILES ||--o{ COACH_ATHLETE_RELATIONS : "as athlete"
    PROFILES ||--o{ GYMS : "manages"
    PROFILES ||--o{ GYM_MEMBERSHIPS : "joins"
    PROFILES ||--o{ GYM_REVIEWS : "rates"
    GYMS ||--o{ GYM_EQUIPMENT : "contains"
    GYMS ||--o{ GYM_MEMBERSHIPS : "has members"
    GYMS ||--o{ GYM_REVIEWS : "receives"
```

---

## Supabase Auth Integration & Trigger

`01_create_profiles.sql` links `public.profiles.id` directly to Supabase's internal `auth.users(id)` (`ON DELETE CASCADE`) and registers an `AFTER INSERT` trigger (`on_auth_user_created` -> `public.handle_new_user()`). Whenever a user registers via `POST /api/auth/register` (Supabase Auth `signUp`), PostgreSQL automatically reads `username`, `first_name`, `last_name`, and `role` from `NEW.raw_user_meta_data` and creates the corresponding `public.profiles` row.

Because both the database trigger and the frontend/backend clients rely on **Supabase Auth (GoTrue)** and **PostgREST**, the application expects a Supabase instance (Cloud Supabase or the local Supabase CLI stack) rather than a standalone vanilla PostgreSQL container.

---

## Migration Order (`migrations/`)

Apply the SQL scripts in strict numeric order (`01` through `12`):

| # | File | Purpose |
| :---: | :--- | :--- |
| 01 | `migrations/01_create_profiles.sql` | Creates `user_role` ENUM, `profiles` table linked to `auth.users`, and `handle_new_user()` trigger. |
| 02 | `migrations/02_create_athlete_metrics.sql` | Creates `user_gender` ENUM and `athlete_metrics` table (biometrics, injuries array, macro targets). |
| 03 | `migrations/03_create_gyms.sql` | Creates `gyms` table with `JSONB` weekly schedule and rating aggregates. |
| 04 | `migrations/04_create_gym_euipment.sql` | Creates `gym_equipment` table with `quantity` and `is_available` status for AI filtering. *(Filename kept as-is to preserve migration history.)* |
| 05 | `migrations/05_create_coach_athlete_relations.sql` | Creates `relation_status` ENUM and `coach_athlete_relations` M:M table (`UNIQUE (coach_id, athlete_id)`). |
| 06 | `migrations/06_create_gym_memberships.sql` | Creates `gym_user_type` ENUM and `gym_memberships` M:M table (`UNIQUE (gym_id, user_id)`). |
| 07 | `migrations/07_create_workouts.sql` | Creates `workouts` table storing AI-generated and edited workout splits in `JSONB`. |
| 08 | `migrations/08_create_nutrition_logs.sql` | Creates `user_meal_type` ENUM and `nutrition_logs` table with `JSONB` food payload. |
| 09 | `migrations/09_create_custom_meals.sql` | Creates `custom_meals` table for athlete-private reusable recipes. |
| 10 | `migrations/10_create_exercise_logs.sql` | Creates `exercise_logs` table for strength progression & personal records. |
| 11 | `migrations/11_create_gym_reviews.sql` | Creates `gym_reviews` table (`score` 1–5, `UNIQUE (gym_id, user_id)`). |
| 12 | `migrations/12_add_rls_and_indexes.sql` | Enables Row Level Security on all 11 tables, defines scoped `authenticated` read policies, creates `UNIQUE` index on `athlete_metrics(athlete_id)`, and adds 12 B-Tree foreign key indexes. |

---

## Row Level Security (RLS) & Indexes

`12_add_rls_and_indexes.sql` hardens the schema for production Supabase deployments:

- **Zero anonymous (`anon`) access**: RLS is enabled on all 11 tables with no `anon` policies, so the public `VITE_SUPABASE_ANON_KEY` exposed in the browser cannot query tables without an authenticated session.
- **Scoped `authenticated` read access**:
  - `profiles`: Users can read their own profile (`auth.uid() = id`) — required by `frontend/src/context/AuthContext.tsx`.
  - `athlete_metrics`, `workouts`, `nutrition_logs`, `custom_meals`, `exercise_logs`: Readable by the owning athlete (`auth.uid() = athlete_id`).
  - `coach_athlete_relations` and `gym_memberships`: Visible only to participants (or the owning gym manager).
  - `gyms`, `gym_equipment`, `gym_reviews`: Readable by authenticated users.
- **Backend writes**: All mutations and cross-role reads (such as an active coach reviewing an athlete's plan) flow through the Express backend, which verifies JWTs/permissions in middleware and writes via `SUPABASE_SERVICE_ROLE_KEY`.
- **Indexes**: Adds a `UNIQUE` index on `athlete_metrics(athlete_id)` (enforcing 1:1 biometrics per athlete) plus 12 B-Tree indexes across foreign keys (`manager_id`, `athlete_id`, `gym_id`, `coach_id`, `user_id`).

---

## Applying Migrations

### Option A: Supabase Cloud SQL Editor (Recommended)

1. Create a new project at [supabase.com](https://supabase.com/).
2. Open **SQL Editor** in your Supabase Dashboard.
3. Run each file in `database/migrations/` sequentially from `01_create_profiles.sql` to `12_add_rls_and_indexes.sql`.
4. Copy your project's **Project URL**, **anon public key**, and **service_role secret key** from **Settings -> API** into `frontend/.env` (or root `.env` for Docker) and `backend/.env`.

### Option B: Local Development with Supabase CLI

If you want a fully offline local Supabase stack (PostgreSQL + GoTrue Auth + PostgREST + Studio), install the [Supabase CLI](https://supabase.com/docs/guides/cli) and run:

```bash
supabase init
supabase start
```

Then execute the SQL files `01..12` against the local PostgreSQL connection string printed by `supabase start` and point `SUPABASE_URL` / `VITE_SUPABASE_URL` to the local Supabase API URL.
