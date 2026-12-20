import { Router } from 'express';
import { assertSelfOrActiveCoach } from '../middleware/auth.middleware';
import {
    createCustomMeal,
    getCustomMealsByAthleteId,
    getCustomMealById,
    updateCustomMeal,
    deleteCustomMeal,
    type CustomMeal,
} from '../services/db/custom_meals.service';

const router = Router();

function isFiniteNumber(value: unknown): value is number {
    return typeof value === 'number' && Number.isFinite(value);
}

router.post('/', async (req, res) => {
    try {
        const body = req.body ?? {};
        const athleteId = typeof body.athlete_id === 'string' ? body.athlete_id.trim() : '';
        const name = typeof body.name === 'string' ? body.name.trim() : '';

        if (
            !athleteId ||
            !name ||
            body.ingredients === undefined ||
            body.ingredients === null ||
            typeof body.ingredients !== 'object' ||
            !isFiniteNumber(body.total_calories)
        ) {
            return res.status(400).json({ error: 'athlete_id, name, ingredients та макронутрієнти є обов\'язковими' });
        }

        if (!req.user || !(await assertSelfOrActiveCoach(req.user, athleteId))) {
            return res.status(403).json({ error: 'Доступ до створення страви для цього атлета заборонено' });
        }

        const mealPayload: Omit<CustomMeal, 'id' | 'created_at' | 'updated_at'> = {
            athlete_id: athleteId,
            name,
            ingredients: body.ingredients,
            total_calories: body.total_calories,
            total_protein: isFiniteNumber(body.total_protein) ? body.total_protein : 0,
            total_fat: isFiniteNumber(body.total_fat) ? body.total_fat : 0,
            total_carbs: isFiniteNumber(body.total_carbs) ? body.total_carbs : 0,
        };

        const newMeal = await createCustomMeal(mealPayload);

        if (!newMeal) {
            return res.status(400).json({ error: 'Не вдалося зберегти власну страву' });
        }

        res.status(201).json(newMeal);
    } catch (error) {
        console.error('Route Error (Create Custom Meal):', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

router.get('/athlete/:athleteId', async (req, res) => {
    try {
        const { athleteId } = req.params;

        if (!req.user || !(await assertSelfOrActiveCoach(req.user, athleteId))) {
            return res.status(403).json({ error: 'Доступ до страв цього атлета заборонено' });
        }

        const meals = await getCustomMealsByAthleteId(athleteId);

        res.json(meals);
    } catch (error) {
        console.error('Route Error (Get Custom Meals):', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

router.get('/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const meal = await getCustomMealById(id);

        if (!meal) {
            return res.status(404).json({ error: 'Страву не знайдено' });
        }

        if (!req.user || !(await assertSelfOrActiveCoach(req.user, meal.athlete_id))) {
            return res.status(403).json({ error: 'Доступ до цієї страви заборонено' });
        }

        res.json(meal);
    } catch (error) {
        console.error('Route Error (Get Specific Custom Meal):', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

router.put('/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const existingMeal = await getCustomMealById(id);

        if (!existingMeal) {
            return res.status(404).json({ error: 'Страву не знайдено' });
        }

        if (!req.user || !(await assertSelfOrActiveCoach(req.user, existingMeal.athlete_id))) {
            return res.status(403).json({ error: 'Доступ до редагування цієї страви заборонено' });
        }

        const body = req.body ?? {};
        const updates: Partial<Pick<CustomMeal, 'name' | 'ingredients' | 'total_calories' | 'total_protein' | 'total_fat' | 'total_carbs'>> = {};

        if (typeof body.name === 'string' && body.name.trim()) {
            updates.name = body.name.trim();
        }
        if (body.ingredients !== undefined && body.ingredients !== null && typeof body.ingredients === 'object') {
            updates.ingredients = body.ingredients;
        }
        if (isFiniteNumber(body.total_calories)) {
            updates.total_calories = body.total_calories;
        }
        if (isFiniteNumber(body.total_protein)) {
            updates.total_protein = body.total_protein;
        }
        if (isFiniteNumber(body.total_fat)) {
            updates.total_fat = body.total_fat;
        }
        if (isFiniteNumber(body.total_carbs)) {
            updates.total_carbs = body.total_carbs;
        }

        if (Object.keys(updates).length === 0) {
            return res.status(400).json({ error: 'Не передано дозволених полів для оновлення' });
        }

        const updatedMeal = await updateCustomMeal(id, updates);

        if (!updatedMeal) {
            return res.status(400).json({ error: 'Не вдалося оновити страву' });
        }

        res.json(updatedMeal);
    } catch (error) {
        console.error('Route Error (Update Custom Meal):', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

router.delete('/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const existingMeal = await getCustomMealById(id);

        if (!existingMeal) {
            return res.status(404).json({ error: 'Страву не знайдено' });
        }

        if (!req.user || !(await assertSelfOrActiveCoach(req.user, existingMeal.athlete_id))) {
            return res.status(403).json({ error: 'Доступ до видалення цієї страви заборонено' });
        }

        const success = await deleteCustomMeal(id);

        if (!success) {
            return res.status(400).json({ error: 'Не вдалося видалити страву' });
        }

        res.json({ message: 'Страву успішно видалено' });
    } catch (error) {
        console.error('Route Error (Delete Custom Meal):', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

export default router;
