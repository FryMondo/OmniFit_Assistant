import { Router } from 'express';
import { assertSelfOrActiveCoach } from '../middleware/auth.middleware';
import {
    getMetricsByAthleteId,
    upsertAthleteMetrics,
    type AthleteMetrics,
} from '../services/db/athlete_metrics.service';
import { calculateTargetMacros, type MacroGoal } from '../services/macro_calculator.service';

const router = Router();

const ALLOWED_GOALS = [
    'lose',
    'maintain',
    'gain',
    'weight_loss',
    'muscle_gain',
    'strength',
    'endurance',
] as const;

type CanonicalGoal = 'weight_loss' | 'muscle_gain' | 'strength' | 'endurance';
type MetricsUpdatePayload = Partial<Omit<AthleteMetrics, 'id' | 'athlete_id' | 'updated_at'>>;

function isFiniteNumber(value: unknown): value is number {
    return typeof value === 'number' && Number.isFinite(value);
}

function normalizeGoal(goal: MacroGoal): CanonicalGoal {
    switch (goal) {
        case 'lose':
        case 'weight_loss':
            return 'weight_loss';
        case 'gain':
        case 'muscle_gain':
            return 'muscle_gain';
        case 'maintain':
            return 'endurance';
        case 'strength':
        case 'endurance':
            return goal;
    }
}

router.get('/:athleteId', async (req, res) => {
    try {
        const { athleteId } = req.params;

        if (!req.user || !(await assertSelfOrActiveCoach(req.user, athleteId))) {
            return res.status(403).json({ error: 'Доступ до показників цього атлета заборонено' });
        }

        const metrics = await getMetricsByAthleteId(athleteId);

        if (!metrics) {
            return res.status(404).json({ message: 'Фізичні показники не знайдено' });
        }

        res.json(metrics);
    } catch (error) {
        console.error('Route Error (Get Metrics):', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

router.put('/:athleteId', async (req, res) => {
    try {
        const { athleteId } = req.params;

        if (!req.user || !(await assertSelfOrActiveCoach(req.user, athleteId))) {
            return res.status(403).json({ error: 'Доступ до редагування показників цього атлета заборонено' });
        }

        const body = req.body ?? {};
        const metricsData: MetricsUpdatePayload = {};

        if (body.gender === 'male' || body.gender === 'female' || body.gender === null) {
            metricsData.gender = body.gender;
        }
        if (typeof body.date_of_birth === 'string' || body.date_of_birth === null) {
            metricsData.date_of_birth = body.date_of_birth;
        }
        if (body.weight_kg === null || isFiniteNumber(body.weight_kg)) {
            metricsData.weight_kg = body.weight_kg;
        }
        if (body.height_cm === null || isFiniteNumber(body.height_cm)) {
            metricsData.height_cm = body.height_cm;
        }
        if (typeof body.experience_level === 'string' || body.experience_level === null) {
            metricsData.experience_level = body.experience_level;
        }
        if (
            body.injuries === null ||
            (Array.isArray(body.injuries) && body.injuries.every((item: unknown) => typeof item === 'string'))
        ) {
            metricsData.injuries = body.injuries;
        }

        let rawGoalForCalc: MacroGoal | undefined;
        if (body.goal === null) {
            metricsData.goal = null;
        } else if (typeof body.goal === 'string' && (ALLOWED_GOALS as readonly string[]).includes(body.goal)) {
            rawGoalForCalc = body.goal as MacroGoal;
            metricsData.goal = normalizeGoal(rawGoalForCalc);
        }

        if (body.target_calories === null || isFiniteNumber(body.target_calories)) {
            metricsData.target_calories = body.target_calories;
        }
        if (body.target_protein === null || isFiniteNumber(body.target_protein)) {
            metricsData.target_protein = body.target_protein;
        }
        if (body.target_fat === null || isFiniteNumber(body.target_fat)) {
            metricsData.target_fat = body.target_fat;
        }
        if (body.target_carbs === null || isFiniteNumber(body.target_carbs)) {
            metricsData.target_carbs = body.target_carbs;
        }

        if (Object.keys(metricsData).length === 0) {
            return res.status(400).json({ error: 'Не передано дозволених полів для оновлення' });
        }

        const parsedActivity =
            typeof body.activity === 'number'
                ? body.activity
                : typeof body.activity === 'string' && body.activity.trim() !== ''
                    ? Number(body.activity)
                    : NaN;

        if (
            Number.isFinite(parsedActivity) &&
            parsedActivity > 0 &&
            rawGoalForCalc &&
            (metricsData.gender === 'male' || metricsData.gender === 'female') &&
            typeof metricsData.date_of_birth === 'string' &&
            metricsData.date_of_birth.trim() !== '' &&
            isFiniteNumber(metricsData.weight_kg) &&
            isFiniteNumber(metricsData.height_cm)
        ) {
            const calculatedMacros = calculateTargetMacros(
                metricsData.gender,
                metricsData.date_of_birth,
                metricsData.weight_kg,
                metricsData.height_cm,
                parsedActivity,
                rawGoalForCalc
            );

            metricsData.target_calories = calculatedMacros.target_calories;
            metricsData.target_protein = calculatedMacros.target_protein;
            metricsData.target_fat = calculatedMacros.target_fat;
            metricsData.target_carbs = calculatedMacros.target_carbs;
        }

        const updatedMetrics = await upsertAthleteMetrics(athleteId, metricsData);

        if (!updatedMetrics) {
            return res.status(400).json({ error: 'Не вдалося зберегти фізичні показники' });
        }

        res.json(updatedMetrics);
    } catch (error) {
        console.error('Route Error (Upsert Metrics):', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

export default router;
