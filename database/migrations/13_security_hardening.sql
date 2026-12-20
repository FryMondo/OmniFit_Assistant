-- Security hardening migration (idempotent):
-- 1. Add initiated_by and self-relation guard to coach_athlete_relations
-- 2. Lock search_path on handle_new_user() SECURITY DEFINER trigger function
-- 3. Atomically recalculate gyms.total_score / gyms.total_votes from gym_reviews

-- 1. coach_athlete_relations: initiated_by + CHECK (coach_id <> athlete_id)
ALTER TABLE public.coach_athlete_relations
    ADD COLUMN IF NOT EXISTS initiated_by UUID REFERENCES public.profiles (id) ON DELETE SET NULL;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'coach_athlete_relations_no_self_relation'
          AND conrelid = 'public.coach_athlete_relations'::regclass
    ) THEN
        ALTER TABLE public.coach_athlete_relations
            ADD CONSTRAINT coach_athlete_relations_no_self_relation
            CHECK (coach_id <> athlete_id);
    END IF;
END
$$;

-- 2. Harden handle_new_user() SECURITY DEFINER function with explicit search_path
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    INSERT INTO public.profiles (id, username, first_name, last_name, role)
    VALUES (
        NEW.id,
        NEW.raw_user_meta_data ->> 'username',
        NEW.raw_user_meta_data ->> 'first_name',
        NEW.raw_user_meta_data ->> 'last_name',
        COALESCE((NEW.raw_user_meta_data ->> 'role')::public.user_role, 'athlete'::public.user_role)
    );
    RETURN NEW;
END;
$$;

-- 3. Atomic recalculation of gym rating totals from gym_reviews
CREATE OR REPLACE FUNCTION public.recalculate_gym_totals(p_gym_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    PERFORM 1
    FROM public.gyms
    WHERE id = p_gym_id
    FOR UPDATE;

    UPDATE public.gyms
    SET
        total_score = COALESCE((
            SELECT SUM(score)::INT
            FROM public.gym_reviews
            WHERE gym_id = p_gym_id
        ), 0),
        total_votes = COALESCE((
            SELECT COUNT(*)::INT
            FROM public.gym_reviews
            WHERE gym_id = p_gym_id
        ), 0)
    WHERE id = p_gym_id;
END;
$$;

REVOKE ALL ON FUNCTION public.recalculate_gym_totals(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.recalculate_gym_totals(UUID) TO service_role;

CREATE OR REPLACE FUNCTION public.sync_gym_review_totals()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        PERFORM public.recalculate_gym_totals(OLD.gym_id);
        RETURN OLD;
    ELSIF TG_OP = 'UPDATE' THEN
        IF OLD.gym_id IS DISTINCT FROM NEW.gym_id THEN
            PERFORM public.recalculate_gym_totals(OLD.gym_id);
        END IF;
        PERFORM public.recalculate_gym_totals(NEW.gym_id);
        RETURN NEW;
    ELSE
        PERFORM public.recalculate_gym_totals(NEW.gym_id);
        RETURN NEW;
    END IF;
END;
$$;

DROP TRIGGER IF EXISTS on_gym_review_changed ON public.gym_reviews;
CREATE TRIGGER on_gym_review_changed
    AFTER INSERT OR UPDATE OR DELETE
    ON public.gym_reviews
    FOR EACH ROW
    EXECUTE FUNCTION public.sync_gym_review_totals();

-- Idempotent backfill so existing gyms match actual gym_reviews aggregates
UPDATE public.gyms g
SET
    total_score = COALESCE(agg.total_score, 0),
    total_votes = COALESCE(agg.total_votes, 0)
FROM (
    SELECT
        g2.id AS gym_id,
        SUM(r.score)::INT AS total_score,
        COUNT(r.id)::INT AS total_votes
    FROM public.gyms g2
    LEFT JOIN public.gym_reviews r ON r.gym_id = g2.id
    GROUP BY g2.id
) agg
WHERE g.id = agg.gym_id;
