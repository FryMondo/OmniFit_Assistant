import { Router } from 'express';
import { getGymById } from '../services/db/gyms.service';
import {
    joinGym,
    getMembershipById,
    getMembersByGymId,
    getActiveStaffByGymId,
    getPendingStaffRequests,
    getGymsByUserId,
    updateMembershipType,
    updateMembershipStatus,
    leaveGym,
    type MembershipStatus,
} from '../services/db/gym_membership.service';

const router = Router();
const VALID_USER_TYPES = ['staff', 'client'] as const;
const VALID_STATUSES = ['pending', 'active', 'rejected'] as const;

router.post('/', async (req, res) => {
    try {
        if (!req.user) {
            return res.status(401).json({ error: 'Необхідна авторизація' });
        }

        const { gym_id, user_id, user_type, status } = req.body ?? {};
        const gymId = typeof gym_id === 'string' ? gym_id.trim() : '';

        if (!gymId || typeof user_type !== 'string' || !(VALID_USER_TYPES as readonly string[]).includes(user_type)) {
            return res.status(400).json({ error: 'gym_id та коректний user_type (staff або client) є обов\'язковими' });
        }

        const gym = await getGymById(gymId);
        if (!gym) {
            return res.status(404).json({ error: 'Зал не знайдено' });
        }

        const isGymOwner = req.user.role === 'manager' && gym.manager_id === req.user.id;
        let targetUserId: string;
        let targetStatus: MembershipStatus;

        if (!isGymOwner) {
            if (user_id !== undefined && user_id !== req.user.id) {
                return res.status(403).json({ error: 'Ви можете подавати заявку лише від власного імені' });
            }

            if (user_type === 'staff' && req.user.role !== 'coach') {
                return res.status(403).json({ error: 'Лише тренер може подавати заявку на роль персоналу залу' });
            }

            targetUserId = req.user.id;
            targetStatus = 'pending';
        } else {
            const ownerTargetUserId = typeof user_id === 'string' ? user_id.trim() : '';
            if (!ownerTargetUserId) {
                return res.status(400).json({ error: 'user_id є обов\'язковим' });
            }

            if (status !== undefined && (typeof status !== 'string' || !(VALID_STATUSES as readonly string[]).includes(status))) {
                return res.status(400).json({ error: 'Недійсний статус заявки' });
            }

            targetUserId = ownerTargetUserId;
            targetStatus = (status as MembershipStatus | undefined) ?? 'pending';
        }

        const newMembership = await joinGym(
            gymId,
            targetUserId,
            user_type as 'staff' | 'client',
            targetStatus
        );

        if (!newMembership) {
            return res.status(400).json({ error: 'Не вдалося додати користувача до залу (можливо, він вже там є)' });
        }

        res.status(201).json(newMembership);
    } catch (error) {
        console.error('Route Error (Join Gym):', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

router.get('/gym/:gymId', async (req, res) => {
    try {
        const { gymId } = req.params;
        const gym = await getGymById(gymId);

        if (!gym) {
            return res.status(404).json({ error: 'Зал не знайдено' });
        }

        const isGymOwner = Boolean(req.user && req.user.role === 'manager' && gym.manager_id === req.user.id);
        const members = isGymOwner
            ? await getMembersByGymId(gymId)
            : await getActiveStaffByGymId(gymId);

        res.json(members);
    } catch (error) {
        console.error('Route Error (Get Gym Members):', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

router.get('/gym/:gymId/requests', async (req, res) => {
    try {
        const { gymId } = req.params;
        const gym = await getGymById(gymId);

        if (!gym) {
            return res.status(404).json({ error: 'Зал не знайдено' });
        }

        if (!req.user || req.user.role !== 'manager' || gym.manager_id !== req.user.id) {
            return res.status(403).json({ error: 'Лише власник залу може переглядати заявки' });
        }

        const requests = await getPendingStaffRequests(gymId);
        res.json(requests);
    } catch (error) {
        console.error('Route Error (Get Pending Staff Requests):', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

router.get('/user/:userId', async (req, res) => {
    try {
        const { userId } = req.params;

        if (!req.user || req.user.id !== userId) {
            return res.status(403).json({ error: 'Доступ до членств іншого користувача заборонено' });
        }

        const gyms = await getGymsByUserId(userId);
        res.json(gyms);
    } catch (error) {
        console.error('Route Error (Get User Gyms):', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

router.patch('/:id/type', async (req, res) => {
    try {
        const { id } = req.params;
        const { user_type } = req.body ?? {};

        if (typeof user_type !== 'string' || !(VALID_USER_TYPES as readonly string[]).includes(user_type)) {
            return res.status(400).json({ error: 'user_type має бути staff або client' });
        }

        const membership = await getMembershipById(id);
        if (!membership) {
            return res.status(404).json({ error: 'Членство не знайдено' });
        }

        const gym = await getGymById(membership.gym_id);
        if (!req.user || req.user.role !== 'manager' || !gym || gym.manager_id !== req.user.id) {
            return res.status(403).json({ error: 'Лише власник залу може змінювати роль учасника' });
        }

        const updatedMembership = await updateMembershipType(id, user_type as 'staff' | 'client');

        if (!updatedMembership) {
            return res.status(400).json({ error: 'Не вдалося оновити роль у залі' });
        }

        res.json(updatedMembership);
    } catch (error) {
        console.error('Route Error (Update Membership Type):', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

router.patch('/:id/status', async (req, res) => {
    try {
        const { id } = req.params;
        const { status } = req.body ?? {};

        if (typeof status !== 'string' || !(VALID_STATUSES as readonly string[]).includes(status)) {
            return res.status(400).json({ error: 'Недійсний статус' });
        }

        const membership = await getMembershipById(id);
        if (!membership) {
            return res.status(404).json({ error: 'Членство не знайдено' });
        }

        const gym = await getGymById(membership.gym_id);
        if (!req.user || req.user.role !== 'manager' || !gym || gym.manager_id !== req.user.id) {
            return res.status(403).json({ error: 'Лише власник залу може змінювати статус заявки' });
        }

        const updatedMembership = await updateMembershipStatus(id, status as MembershipStatus);

        if (!updatedMembership) {
            return res.status(400).json({ error: 'Не вдалося оновити статус заявки' });
        }

        res.json(updatedMembership);
    } catch (error) {
        console.error('Route Error (Update Membership Status):', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

router.delete('/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const membership = await getMembershipById(id);

        if (!membership) {
            return res.status(404).json({ error: 'Членство не знайдено' });
        }

        const isSelf = Boolean(req.user && membership.user_id === req.user.id);
        const isGymOwner = Boolean(
            req.user &&
            req.user.role === 'manager' &&
            (await getGymById(membership.gym_id))?.manager_id === req.user.id
        );

        if (!isSelf && !isGymOwner) {
            return res.status(403).json({ error: 'Недостатньо прав для видалення цього членства' });
        }

        const success = await leaveGym(id);

        if (!success) {
            return res.status(400).json({ error: 'Не вдалося видалити користувача із залу' });
        }

        res.json({ message: 'Користувача успішно видалено із залу' });
    } catch (error) {
        console.error('Route Error (Leave Gym):', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

export default router;
