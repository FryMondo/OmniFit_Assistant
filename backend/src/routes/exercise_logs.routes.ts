import { Router } from 'express';
import { assertSelfOrActiveCoach } from '../middleware/auth.middleware';
import {
    logExercise,
    getExerciseLogById,
    getExerciseLogsByAthleteId,
    getProgressForExercise,
    updateExerciseLog,
    deleteExerciseLog,
    type ExerciseLog,
} from '../services/db/exercise_logs.service';

const router = Router();

function isFiniteNumber(value: unknown): value is number {
    return typeof value === 'number' && Number.isFinite(value);
}

router.post('/', async (req, res) => {
    try {
        const body = req.body ?? {};
        const athleteId = typeof body.athlete_id === 'string' ? body.athlete_id.trim() : '';
        const exerciseName = typeof body.exercise_name === 'string' ? body.exercise_name.trim() : '';

        if (!athleteId || !exerciseName || !isFiniteNumber(body.reps)) {
            return res.status(400).json({ error: 'athlete_id, exercise_name та reps є обов\'язковими' });
        }

        if (!req.user || !(await assertSelfOrActiveCoach(req.user, athleteId))) {
            return res.status(403).json({ error: 'Доступ до збереження вправи для цього атлета заборонено' });
        }

        const logPayload: Omit<ExerciseLog, 'id'> = {
            athlete_id: athleteId,
            exercise_name: exerciseName,
            reps: body.reps,
        };

        if (body.weight_kg === null || isFiniteNumber(body.weight_kg)) {
            logPayload.weight_kg = body.weight_kg;
        }
        if (typeof body.performed_at === 'string' && body.performed_at.trim()) {
            logPayload.performed_at = body.performed_at.trim();
        }

        const newLog = await logExercise(logPayload);

        if (!newLog) {
            return res.status(400).json({ error: 'Не вдалося зберегти запис вправи' });
        }

        res.status(201).json(newLog);
    } catch (error) {
        console.error('Route Error (Log Exercise):', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

router.get('/athlete/:athleteId', async (req, res) => {
    try {
        const { athleteId } = req.params;

        if (!req.user || !(await assertSelfOrActiveCoach(req.user, athleteId))) {
            return res.status(403).json({ error: 'Доступ до історії вправ цього атлета заборонено' });
        }

        const logs = await getExerciseLogsByAthleteId(athleteId);

        res.json(logs);
    } catch (error) {
        console.error('Route Error (Get Exercise Logs):', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

router.get('/athlete/:athleteId/progress/:exerciseName', async (req, res) => {
    try {
        const { athleteId, exerciseName } = req.params;

        if (!req.user || !(await assertSelfOrActiveCoach(req.user, athleteId))) {
            return res.status(403).json({ error: 'Доступ до прогресу цього атлета заборонено' });
        }

        const progress = await getProgressForExercise(athleteId, exerciseName);

        res.json(progress);
    } catch (error) {
        console.error('Route Error (Get Exercise Progress):', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

router.put('/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const existingLog = await getExerciseLogById(id);

        if (!existingLog) {
            return res.status(404).json({ error: 'Запис вправи не знайдено' });
        }

        if (!req.user || !(await assertSelfOrActiveCoach(req.user, existingLog.athlete_id))) {
            return res.status(403).json({ error: 'Доступ до редагування цього запису заборонено' });
        }

        const body = req.body ?? {};
        const updates: Partial<Pick<ExerciseLog, 'exercise_name' | 'weight_kg' | 'reps' | 'performed_at'>> = {};

        if (typeof body.exercise_name === 'string' && body.exercise_name.trim()) {
            updates.exercise_name = body.exercise_name.trim();
        }
        if (body.weight_kg === null || isFiniteNumber(body.weight_kg)) {
            updates.weight_kg = body.weight_kg;
        }
        if (isFiniteNumber(body.reps)) {
            updates.reps = body.reps;
        }
        if (typeof body.performed_at === 'string' && body.performed_at.trim()) {
            updates.performed_at = body.performed_at.trim();
        }

        if (Object.keys(updates).length === 0) {
            return res.status(400).json({ error: 'Не передано дозволених полів для оновлення' });
        }

        const updatedLog = await updateExerciseLog(id, updates);

        if (!updatedLog) {
            return res.status(400).json({ error: 'Не вдалося оновити запис' });
        }

        res.json(updatedLog);
    } catch (error) {
        console.error('Route Error (Update Exercise Log):', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

router.delete('/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const existingLog = await getExerciseLogById(id);

        if (!existingLog) {
            return res.status(404).json({ error: 'Запис вправи не знайдено' });
        }

        if (!req.user || !(await assertSelfOrActiveCoach(req.user, existingLog.athlete_id))) {
            return res.status(403).json({ error: 'Доступ до видалення цього запису заборонено' });
        }

        const success = await deleteExerciseLog(id);

        if (!success) {
            return res.status(400).json({ error: 'Не вдалося видалити запис' });
        }

        res.json({ message: 'Запис успішно видалено' });
    } catch (error) {
        console.error('Route Error (Delete Exercise Log):', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

export default router;
