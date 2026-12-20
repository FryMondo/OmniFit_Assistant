import { Router } from 'express';
import { assertSelfOrActiveCoach } from '../middleware/auth.middleware';
import { AiServiceError } from '../services/ai.errors';
import { parseFitnessVoiceInput, generateWorkoutPlan } from '../services/fitness.service';
import {
    saveWorkoutPlan,
    getWorkoutsByAthleteId,
    getWorkoutById,
    updateWorkoutPlan,
    deleteWorkoutPlan,
} from '../services/db/workout.service';

const router = Router();

const MAX_AI_TEXT_LENGTH = 2000;

router.post('/generate', async (req, res) => {
    try {
        const { text } = req.body ?? {};

        if (typeof text !== 'string' || !text.trim()) {
            return res.status(400).json({ error: 'Text is required' });
        }

        const trimmedText = text.trim();
        if (trimmedText.length > MAX_AI_TEXT_LENGTH) {
            return res.status(400).json({ error: 'Текст запиту занадто довгий (максимум 2000 символів)' });
        }

        const extractedInput = await parseFitnessVoiceInput(trimmedText);

        if (!extractedInput) {
            return res.status(500).json({ error: 'Failed to parse voice input' });
        }

        const finalPlan = await generateWorkoutPlan(extractedInput);
        res.json(finalPlan);
    } catch (error: unknown) {
        if (error instanceof AiServiceError) {
            return res.status(error.statusCode).json({
                error: 'Сервіс AI повернув некоректний формат відповіді. Спробуйте пізніше.',
            });
        }
        console.error('Workout Route Error:', error);
        const message = error instanceof Error ? error.message : '';

        if (message === 'INVALID_FITNESS_QUERY') {
            return res.status(400).json({
                error: 'INVALID_FITNESS_QUERY',
                message: 'Запит не зрозумілий. Будь ласка, скажіть, що ви хочете отримати програму тренувань, вкажіть вашу ціль, досвід та наявність травм.',
            });
        }

        if (message === 'MISSING_INJURY_INFO') {
            return res.status(400).json({
                error: 'MISSING_INJURY_INFO',
                message: 'Безпека понад усе! Будь ласка, вкажіть, чи є у вас травми (наприклад, скажіть: \'в мене болить коліно\' або \'травм немає\').',
            });
        }

        res.status(500).json({ error: 'Internal server error' });
    }
});

router.post('/', async (req, res) => {
    try {
        const { athlete_id, plan_name, workout_data } = req.body ?? {};

        if (!athlete_id || !plan_name || !workout_data) {
            return res.status(400).json({ error: 'athlete_id, plan_name та workout_data є обов\'язковими' });
        }

        if (!req.user || !(await assertSelfOrActiveCoach(req.user, athlete_id))) {
            return res.status(403).json({ error: 'Доступ до створення плану для цього атлета заборонено' });
        }

        const newWorkout = await saveWorkoutPlan({ athlete_id, plan_name, workout_data });

        if (!newWorkout) {
            return res.status(400).json({ error: 'Не вдалося зберегти план тренувань' });
        }

        res.status(201).json(newWorkout);
    } catch (error) {
        console.error('Route Error (Save Workout):', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

router.get('/athlete/:athleteId', async (req, res) => {
    try {
        const { athleteId } = req.params;

        if (!req.user || !(await assertSelfOrActiveCoach(req.user, athleteId))) {
            return res.status(403).json({ error: 'Доступ до планів цього атлета заборонено' });
        }

        const workouts = await getWorkoutsByAthleteId(athleteId);

        res.json(workouts);
    } catch (error) {
        console.error('Route Error (Get Workouts):', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

router.get('/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const workout = await getWorkoutById(id);

        if (!workout) {
            return res.status(404).json({ error: 'План тренувань не знайдено' });
        }

        if (!req.user || !(await assertSelfOrActiveCoach(req.user, workout.athlete_id))) {
            return res.status(403).json({ error: 'Доступ до цього плану тренувань заборонено' });
        }

        res.json(workout);
    } catch (error) {
        console.error('Route Error (Get Specific Workout):', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

router.put('/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const existingWorkout = await getWorkoutById(id);

        if (!existingWorkout) {
            return res.status(404).json({ error: 'План тренувань не знайдено' });
        }

        if (!req.user || !(await assertSelfOrActiveCoach(req.user, existingWorkout.athlete_id))) {
            return res.status(403).json({ error: 'Доступ до редагування цього плану тренувань заборонено' });
        }

        const { plan_name, workout_data } = req.body ?? {};
        const updates: { plan_name?: string; workout_data?: unknown } = {};
        if (plan_name !== undefined) {
            updates.plan_name = plan_name;
        }
        if (workout_data !== undefined) {
            updates.workout_data = workout_data;
        }

        const updatedWorkout = await updateWorkoutPlan(id, updates);

        if (!updatedWorkout) {
            return res.status(400).json({ error: 'Не вдалося оновити план тренувань' });
        }

        res.json(updatedWorkout);
    } catch (error) {
        console.error('Route Error (Update Workout):', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

router.delete('/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const existingWorkout = await getWorkoutById(id);

        if (!existingWorkout) {
            return res.status(404).json({ error: 'План тренувань не знайдено' });
        }

        if (!req.user || !(await assertSelfOrActiveCoach(req.user, existingWorkout.athlete_id))) {
            return res.status(403).json({ error: 'Доступ до видалення цього плану тренувань заборонено' });
        }

        const success = await deleteWorkoutPlan(id);

        if (!success) {
            return res.status(400).json({ error: 'Не вдалося видалити план тренувань' });
        }

        res.json({ message: 'План тренувань успішно видалено' });
    } catch (error) {
        console.error('Route Error (Delete Workout):', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

export default router;
