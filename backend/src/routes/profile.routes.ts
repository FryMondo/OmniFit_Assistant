import { Router } from 'express';
import { getProfileById, getProfileByUsername, updateProfile, type Profile } from '../services/db/profile.service';

const router = Router();

router.get('/search/:username', async (req, res) => {
    try {
        const username = req.params.username;
        const profile = await getProfileByUsername(username);

        if (!profile) {
            return res.status(404).json({ error: 'Користувача з таким username не знайдено' });
        }

        res.json(profile);
    } catch (error) {
        console.error('Route Error (Search Profile):', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

router.get('/:id', async (req, res) => {
    try {
        const userId = req.params.id;
        const profile = await getProfileById(userId);

        if (!profile) {
            return res.status(404).json({ error: 'Профіль не знайдено' });
        }

        res.json(profile);
    } catch (error) {
        console.error('Route Error (Get Profile):', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

router.put('/:id', async (req, res) => {
    try {
        const userId = req.params.id;

        if (!req.user || req.user.id !== userId) {
            return res.status(403).json({ error: 'Ви можете редагувати лише власний профіль' });
        }

        const body = req.body ?? {};
        const updates: Partial<Pick<Profile, 'username' | 'first_name' | 'last_name'>> = {};

        if (typeof body.username === 'string') {
            updates.username = body.username;
        }
        if (typeof body.first_name === 'string') {
            updates.first_name = body.first_name;
        }
        if (typeof body.last_name === 'string') {
            updates.last_name = body.last_name;
        }

        if (Object.keys(updates).length === 0) {
            return res.status(400).json({ error: 'Не передано дозволених полів для оновлення' });
        }

        const updatedProfile = await updateProfile(userId, updates);

        if (!updatedProfile) {
            return res.status(400).json({ error: 'Не вдалося оновити профіль' });
        }

        res.json(updatedProfile);
    } catch (error) {
        console.error('Route Error (Update Profile):', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

export default router;
