import { Router } from 'express';
import { getGymById } from '../services/db/gyms.service';
import {
    addEquipment,
    getEquipmentById,
    getEquipmentByGymId,
    updateEquipment,
    deleteEquipment,
    type GymEquipment,
} from '../services/db/gym_equipment.service';

const router = Router();

router.post('/', async (req, res) => {
    try {
        if (!req.user || req.user.role !== 'manager') {
            return res.status(403).json({ error: 'Лише менеджер залу може керувати інвентарем' });
        }

        const body = req.body ?? {};
        const gymId = typeof body.gym_id === 'string' ? body.gym_id.trim() : '';
        const equipmentName = typeof body.equipment_name === 'string' ? body.equipment_name.trim() : '';

        if (!gymId || !equipmentName) {
            return res.status(400).json({ error: 'gym_id та equipment_name є обов\'язковими' });
        }

        const gym = await getGymById(gymId);
        if (!gym) {
            return res.status(404).json({ error: 'Зал не знайдено' });
        }

        if (gym.manager_id !== req.user.id) {
            return res.status(403).json({ error: 'Ви не є власником цього залу' });
        }

        const newEquipment = await addEquipment({
            gym_id: gymId,
            equipment_name: equipmentName,
            quantity: typeof body.quantity === 'number' ? body.quantity : 1,
            is_available: typeof body.is_available === 'boolean' ? body.is_available : true,
        });

        if (!newEquipment) {
            return res.status(400).json({ error: 'Не вдалося додати інвентар' });
        }

        res.status(201).json(newEquipment);
    } catch (error) {
        console.error('Route Error (Add Equipment):', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

router.get('/gym/:gymId', async (req, res) => {
    try {
        const { gymId } = req.params;
        const equipmentList = await getEquipmentByGymId(gymId);

        res.json(equipmentList);
    } catch (error) {
        console.error('Route Error (Get Equipment by Gym):', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

router.put('/:id', async (req, res) => {
    try {
        if (!req.user || req.user.role !== 'manager') {
            return res.status(403).json({ error: 'Лише менеджер залу може керувати інвентарем' });
        }

        const { id } = req.params;
        const existing = await getEquipmentById(id);

        if (!existing) {
            return res.status(404).json({ error: 'Інвентар не знайдено' });
        }

        const gym = await getGymById(existing.gym_id);
        if (!gym || gym.manager_id !== req.user.id) {
            return res.status(403).json({ error: 'Ви не є власником цього залу' });
        }

        const body = req.body ?? {};
        const updates: Partial<Omit<GymEquipment, 'id' | 'gym_id'>> = {};

        if (typeof body.equipment_name === 'string') {
            updates.equipment_name = body.equipment_name;
        }
        if (typeof body.quantity === 'number') {
            updates.quantity = body.quantity;
        }
        if (typeof body.is_available === 'boolean') {
            updates.is_available = body.is_available;
        }

        const updatedEquipment = await updateEquipment(id, updates);

        if (!updatedEquipment) {
            return res.status(400).json({ error: 'Не вдалося оновити інвентар' });
        }

        res.json(updatedEquipment);
    } catch (error) {
        console.error('Route Error (Update Equipment):', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

router.delete('/:id', async (req, res) => {
    try {
        if (!req.user || req.user.role !== 'manager') {
            return res.status(403).json({ error: 'Лише менеджер залу може керувати інвентарем' });
        }

        const { id } = req.params;
        const existing = await getEquipmentById(id);

        if (!existing) {
            return res.status(404).json({ error: 'Інвентар не знайдено' });
        }

        const gym = await getGymById(existing.gym_id);
        if (!gym || gym.manager_id !== req.user.id) {
            return res.status(403).json({ error: 'Ви не є власником цього залу' });
        }

        const success = await deleteEquipment(id);

        if (!success) {
            return res.status(400).json({ error: 'Не вдалося видалити інвентар' });
        }

        res.json({ message: 'Інвентар успішно видалено' });
    } catch (error) {
        console.error('Route Error (Delete Equipment):', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

export default router;
