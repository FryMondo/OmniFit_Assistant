import { Router } from 'express';
import { assertSelfOrActiveCoach } from '../middleware/auth.middleware';
import { AiServiceError } from '../services/ai.errors';
import { calculateCaloriesFromText } from '../services/nutrition.service';
import {
    saveNutritionLog,
    getNutritionLogsByAthleteId,
    getNutritionLogById,
    deleteNutritionLog,
} from '../services/db/nutrition_logs.service';

const router = Router();

const MAX_AI_TEXT_LENGTH = 2000;

router.post('/calculate', async (req, res) => {
    try {
        const { text, athlete_id } = req.body ?? {};

        if (typeof text !== 'string' || !text.trim() || typeof athlete_id !== 'string' || !athlete_id.trim()) {
            return res.status(400).json({ error: 'text та athlete_id є обов\'язковими' });
        }

        const trimmedText = text.trim();
        if (trimmedText.length > MAX_AI_TEXT_LENGTH) {
            return res.status(400).json({ error: 'Текст запиту занадто довгий (максимум 2000 символів)' });
        }

        const athleteId = athlete_id.trim();
        if (!req.user || !(await assertSelfOrActiveCoach(req.user, athleteId))) {
            return res.status(403).json({ error: 'Доступ до розрахунку харчування для цього атлета заборонено' });
        }

        const result = await calculateCaloriesFromText(trimmedText, athleteId);

        res.json(result);
    } catch (error: unknown) {
        if (error instanceof AiServiceError) {
            return res.status(error.statusCode).json({
                error: 'Сервіс AI повернув некоректний формат відповіді. Спробуйте пізніше.',
            });
        }
        console.error('Nutrition Route Error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

router.post('/', async (req, res) => {
    try {
        const { athlete_id, meal_category, items } = req.body ?? {};

        if (!athlete_id || !items || !Array.isArray(items)) {
            return res.status(400).json({ error: 'athlete_id та масив items є обов\'язковими' });
        }

        if (!req.user || !(await assertSelfOrActiveCoach(req.user, athlete_id))) {
            return res.status(403).json({ error: 'Доступ до збереження харчування для цього атлета заборонено' });
        }

        const savedLogs = [];

        for (const item of items) {
            const mealData = {
                original_name: item.original_name,
                amount: item.amount,
                unit: item.unit,
                protein_g: item.protein_g,
                fat_g: item.fat_g,
                carbs_g: item.carbs_g,
            };

            const newLog = await saveNutritionLog({
                athlete_id,
                meal_category: meal_category || null,
                meal_data: mealData,
                total_calories: item.calories,
            });

            if (newLog) {
                savedLogs.push(newLog);
            }
        }

        if (savedLogs.length === 0) {
            return res.status(400).json({ error: 'Не вдалося зберегти жодного продукту' });
        }

        res.status(201).json(savedLogs);
    } catch (error) {
        console.error('Route Error (Save Nutrition):', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

router.get('/athlete/:athleteId', async (req, res) => {
    try {
        const { athleteId } = req.params;

        if (!req.user || !(await assertSelfOrActiveCoach(req.user, athleteId))) {
            return res.status(403).json({ error: 'Доступ до харчування цього атлета заборонено' });
        }

        const logs = await getNutritionLogsByAthleteId(athleteId);
        res.json(logs);
    } catch (error) {
        console.error('Route Error (Get Nutrition Logs):', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

router.get('/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const log = await getNutritionLogById(id);

        if (!log) {
            return res.status(404).json({ error: 'Запис не знайдено' });
        }

        if (!req.user || !(await assertSelfOrActiveCoach(req.user, log.athlete_id))) {
            return res.status(403).json({ error: 'Доступ до цього запису харчування заборонено' });
        }

        res.json(log);
    } catch (error) {
        console.error('Route Error (Get Specific Nutrition Log):', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

router.delete('/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const existingLog = await getNutritionLogById(id);

        if (!existingLog) {
            return res.status(404).json({ error: 'Запис не знайдено' });
        }

        if (!req.user || !(await assertSelfOrActiveCoach(req.user, existingLog.athlete_id))) {
            return res.status(403).json({ error: 'Доступ до видалення цього запису харчування заборонено' });
        }

        const success = await deleteNutritionLog(id);
        if (!success) {
            return res.status(400).json({ error: 'Не вдалося видалити запис' });
        }

        res.json({ message: 'Запис успішно видалено' });
    } catch (error) {
        console.error('Route Error (Delete Nutrition Log):', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

export default router;
