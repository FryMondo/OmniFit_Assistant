import { Router } from 'express';
import { requireAuth } from '../middleware/auth.middleware';
import {
    createGym,
    getAllGyms,
    getGymById,
    updateGym,
    deleteGym,
    type Gym,
} from '../services/db/gyms.service';

const router = Router();

router.post('/', requireAuth, async (req, res) => {
    try {
        if (!req.user || req.user.role !== 'manager') {
            return res.status(403).json({ error: 'Лише менеджер залу може виконувати цю дію' });
        }

        const body = req.body ?? {};
        if (body.manager_id && body.manager_id !== req.user.id) {
            return res.status(403).json({ error: 'Ви не можете створювати зал від імені іншого менеджера' });
        }

        if (typeof body.name !== 'string' || !body.name.trim()) {
            return res.status(400).json({ error: 'name є обов\'язковим' });
        }

        const gymData: Omit<Gym, 'id' | 'created_at' | 'total_score' | 'total_votes'> = {
            manager_id: req.user.id,
            name: body.name.trim(),
            address: typeof body.address === 'string' ? body.address : null,
            description: typeof body.description === 'string' ? body.description : null,
            schedule: body.schedule && typeof body.schedule === 'object' ? body.schedule : {},
        };

        const newGym = await createGym(gymData);

        if (!newGym) {
            return res.status(400).json({ error: 'Не вдалося створити зал' });
        }

        res.status(201).json(newGym);
    } catch (error) {
        console.error('Route Error (Create Gym):', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

router.get('/', async (_req, res) => {
    try {
        const gyms = await getAllGyms();
        res.json(gyms);
    } catch (error) {
        console.error('Route Error (Get Gyms):', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

router.get('/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const gym = await getGymById(id);

        if (!gym) {
            return res.status(404).json({ error: 'Зал не знайдено' });
        }

        res.json(gym);
    } catch (error) {
        console.error('Route Error (Get Gym By Id):', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

router.put('/:id', requireAuth, async (req, res) => {
    try {
        if (!req.user || req.user.role !== 'manager') {
            return res.status(403).json({ error: 'Лише менеджер залу може виконувати цю дію' });
        }

        const id = String(req.params.id);
        const existingGym = await getGymById(id);

        if (!existingGym) {
            return res.status(404).json({ error: 'Зал не знайдено' });
        }

        if (existingGym.manager_id !== req.user.id) {
            return res.status(403).json({ error: 'Ви не є власником цього залу' });
        }

        const body = req.body ?? {};
        const updates: Partial<Omit<Gym, 'id' | 'manager_id' | 'created_at'>> = {};

        if (typeof body.name === 'string') {
            updates.name = body.name;
        }
        if (typeof body.address === 'string' || body.address === null) {
            updates.address = body.address;
        }
        if (typeof body.description === 'string' || body.description === null) {
            updates.description = body.description;
        }
        if (body.schedule && typeof body.schedule === 'object') {
            updates.schedule = body.schedule;
        }

        const updatedGym = await updateGym(id, updates);

        if (!updatedGym) {
            return res.status(400).json({ error: 'Не вдалося оновити зал' });
        }

        res.json(updatedGym);
    } catch (error) {
        console.error('Route Error (Update Gym):', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

router.delete('/:id', requireAuth, async (req, res) => {
    try {
        if (!req.user || req.user.role !== 'manager') {
            return res.status(403).json({ error: 'Лише менеджер залу може виконувати цю дію' });
        }

        const id = String(req.params.id);
        const existingGym = await getGymById(id);

        if (!existingGym) {
            return res.status(404).json({ error: 'Зал не знайдено' });
        }

        if (existingGym.manager_id !== req.user.id) {
            return res.status(403).json({ error: 'Ви не є власником цього залу' });
        }

        const success = await deleteGym(id);

        if (!success) {
            return res.status(400).json({ error: 'Не вдалося видалити зал' });
        }

        res.json({ message: 'Зал успішно видалено' });
    } catch (error) {
        console.error('Route Error (Delete Gym):', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

export default router;
