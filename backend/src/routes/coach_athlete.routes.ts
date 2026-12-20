import { Router } from 'express';
import {
    sendRelationRequest,
    getRelationById,
    getAthletesByCoachId,
    getCoachesByAthleteId,
    updateRelationStatus,
    deleteRelation,
} from '../services/db/coach_athlete.service';

const router = Router();
const VALID_STATUSES = ['pending', 'active', 'rejected'] as const;

router.post('/', async (req, res) => {
    try {
        const body = req.body ?? {};
        const coachId = typeof body.coach_id === 'string' ? body.coach_id.trim() : '';
        const athleteId = typeof body.athlete_id === 'string' ? body.athlete_id.trim() : '';

        if (!coachId || !athleteId) {
            return res.status(400).json({ error: 'coach_id та athlete_id є обов\'язковими' });
        }

        if (coachId === athleteId) {
            return res.status(400).json({ error: 'Неможливо створити зв\'язок із самим собою' });
        }

        if (!req.user || (req.user.id !== coachId && req.user.id !== athleteId)) {
            return res.status(403).json({ error: 'Ви можете створювати заявку лише за власною участю' });
        }

        const newRelation = await sendRelationRequest(coachId, athleteId, req.user.id);

        if (!newRelation) {
            return res.status(400).json({ error: 'Не вдалося створити заявку (можливо, вона вже існує)' });
        }

        res.status(201).json(newRelation);
    } catch (error) {
        console.error('Route Error (Send Relation Request):', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

router.get('/coach/:coachId', async (req, res) => {
    try {
        const { coachId } = req.params;

        if (!req.user || req.user.id !== coachId) {
            return res.status(403).json({ error: 'Доступ до заявок іншого тренера заборонено' });
        }

        const relations = await getAthletesByCoachId(coachId);

        res.json(relations);
    } catch (error) {
        console.error('Route Error (Get Athletes):', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

router.get('/athlete/:athleteId', async (req, res) => {
    try {
        const { athleteId } = req.params;

        if (!req.user || req.user.id !== athleteId) {
            return res.status(403).json({ error: 'Доступ до заявок іншого атлета заборонено' });
        }

        const relations = await getCoachesByAthleteId(athleteId);

        res.json(relations);
    } catch (error) {
        console.error('Route Error (Get Coaches):', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

router.patch('/:id/status', async (req, res) => {
    try {
        const { id } = req.params;
        const { status } = req.body ?? {};

        if (typeof status !== 'string' || !(VALID_STATUSES as readonly string[]).includes(status)) {
            return res.status(400).json({ error: 'Некоректний статус' });
        }

        const relation = await getRelationById(id);
        if (!relation) {
            return res.status(404).json({ error: 'Зв\'язок не знайдено' });
        }

        if (!req.user || (req.user.id !== relation.coach_id && req.user.id !== relation.athlete_id)) {
            return res.status(403).json({ error: 'Ви не є учасником цього зв\'язку' });
        }

        if (status === 'active' && (!relation.initiated_by || relation.initiated_by === req.user.id)) {
            return res.status(403).json({ error: 'Ініціатор заявки не може схвалити її самостійно' });
        }

        const updatedRelation = await updateRelationStatus(id, status as 'pending' | 'active' | 'rejected');

        if (!updatedRelation) {
            return res.status(400).json({ error: 'Не вдалося оновити статус' });
        }

        res.json(updatedRelation);
    } catch (error) {
        console.error('Route Error (Update Relation Status):', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

router.delete('/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const relation = await getRelationById(id);

        if (!relation) {
            return res.status(404).json({ error: 'Зв\'язок не знайдено' });
        }

        if (!req.user || (req.user.id !== relation.coach_id && req.user.id !== relation.athlete_id)) {
            return res.status(403).json({ error: 'Ви не є учасником цього зв\'язку' });
        }

        const success = await deleteRelation(id);

        if (!success) {
            return res.status(400).json({ error: 'Не вдалося видалити зв\'язок' });
        }

        res.json({ message: 'Зв\'язок успішно видалено' });
    } catch (error) {
        console.error('Route Error (Delete Relation):', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

export default router;
