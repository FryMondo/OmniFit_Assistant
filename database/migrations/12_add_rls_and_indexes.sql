-- Enable Row Level Security (RLS) on all application tables.
-- Backend uses service_role (bypasses RLS); anon gets no access to any table.
-- Authenticated users only have scoped read access where required by the client.

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.athlete_metrics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gyms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gym_equipment ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coach_athlete_relations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gym_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workouts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.nutrition_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.custom_meals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exercise_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gym_reviews ENABLE ROW LEVEL SECURITY;

-- Profiles: required by frontend AuthContext.tsx to read the signed-in user's profile
DROP POLICY IF EXISTS "Authenticated users can view their own profile" ON public.profiles;
CREATE POLICY "Authenticated users can view their own profile"
    ON public.profiles
    FOR SELECT
    TO authenticated
    USING ((select auth.uid()) = id);

-- Athlete-owned private records (read-only for owner)
DROP POLICY IF EXISTS "Athletes can view their own metrics" ON public.athlete_metrics;
CREATE POLICY "Athletes can view their own metrics"
    ON public.athlete_metrics
    FOR SELECT
    TO authenticated
    USING ((select auth.uid()) = athlete_id);

DROP POLICY IF EXISTS "Athletes can view their own workouts" ON public.workouts;
CREATE POLICY "Athletes can view their own workouts"
    ON public.workouts
    FOR SELECT
    TO authenticated
    USING ((select auth.uid()) = athlete_id);

DROP POLICY IF EXISTS "Athletes can view their own nutrition logs" ON public.nutrition_logs;
CREATE POLICY "Athletes can view their own nutrition logs"
    ON public.nutrition_logs
    FOR SELECT
    TO authenticated
    USING ((select auth.uid()) = athlete_id);

DROP POLICY IF EXISTS "Athletes can view their own custom meals" ON public.custom_meals;
CREATE POLICY "Athletes can view their own custom meals"
    ON public.custom_meals
    FOR SELECT
    TO authenticated
    USING ((select auth.uid()) = athlete_id);

DROP POLICY IF EXISTS "Athletes can view their own exercise logs" ON public.exercise_logs;
CREATE POLICY "Athletes can view their own exercise logs"
    ON public.exercise_logs
    FOR SELECT
    TO authenticated
    USING ((select auth.uid()) = athlete_id);

-- Relations & memberships (visible only to participants or gym manager)
DROP POLICY IF EXISTS "Participants can view their coach-athlete relations" ON public.coach_athlete_relations;
CREATE POLICY "Participants can view their coach-athlete relations"
    ON public.coach_athlete_relations
    FOR SELECT
    TO authenticated
    USING ((select auth.uid()) = coach_id OR (select auth.uid()) = athlete_id);

DROP POLICY IF EXISTS "Users and gym managers can view gym memberships" ON public.gym_memberships;
CREATE POLICY "Users and gym managers can view gym memberships"
    ON public.gym_memberships
    FOR SELECT
    TO authenticated
    USING (
        (select auth.uid()) = user_id
        OR EXISTS (
            SELECT 1
            FROM public.gyms g
            WHERE g.id = gym_id
              AND g.manager_id = (select auth.uid())
        )
    );

-- Gym catalog, equipment, and reviews (readable by authenticated users only; anon denied)
DROP POLICY IF EXISTS "Authenticated users can view gyms" ON public.gyms;
CREATE POLICY "Authenticated users can view gyms"
    ON public.gyms
    FOR SELECT
    TO authenticated
    USING (true);

DROP POLICY IF EXISTS "Authenticated users can view gym equipment" ON public.gym_equipment;
CREATE POLICY "Authenticated users can view gym equipment"
    ON public.gym_equipment
    FOR SELECT
    TO authenticated
    USING (true);

DROP POLICY IF EXISTS "Authenticated users can view gym reviews" ON public.gym_reviews;
CREATE POLICY "Authenticated users can view gym reviews"
    ON public.gym_reviews
    FOR SELECT
    TO authenticated
    USING (true);

-- Unique constraint / index for 1-to-1 athlete metrics and foreign key indexes
CREATE UNIQUE INDEX IF NOT EXISTS idx_athlete_metrics_athlete_id
    ON public.athlete_metrics (athlete_id);

CREATE INDEX IF NOT EXISTS idx_gyms_manager_id
    ON public.gyms (manager_id);

CREATE INDEX IF NOT EXISTS idx_workouts_athlete_id
    ON public.workouts (athlete_id);

CREATE INDEX IF NOT EXISTS idx_nutrition_logs_athlete_id
    ON public.nutrition_logs (athlete_id);

CREATE INDEX IF NOT EXISTS idx_custom_meals_athlete_id
    ON public.custom_meals (athlete_id);

CREATE INDEX IF NOT EXISTS idx_exercise_logs_athlete_id
    ON public.exercise_logs (athlete_id);

CREATE INDEX IF NOT EXISTS idx_gym_equipment_gym_id
    ON public.gym_equipment (gym_id);

CREATE INDEX IF NOT EXISTS idx_gym_memberships_gym_id
    ON public.gym_memberships (gym_id);

CREATE INDEX IF NOT EXISTS idx_gym_memberships_user_id
    ON public.gym_memberships (user_id);

CREATE INDEX IF NOT EXISTS idx_coach_athlete_relations_coach_id
    ON public.coach_athlete_relations (coach_id);

CREATE INDEX IF NOT EXISTS idx_coach_athlete_relations_athlete_id
    ON public.coach_athlete_relations (athlete_id);

CREATE INDEX IF NOT EXISTS idx_gym_reviews_gym_id
    ON public.gym_reviews (gym_id);

CREATE INDEX IF NOT EXISTS idx_gym_reviews_user_id
    ON public.gym_reviews (user_id);
