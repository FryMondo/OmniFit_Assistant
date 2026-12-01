import { Router } from 'express';
import { AuthServiceError, loginUser, registerUser } from '../services/auth/auth.service';

const router = Router();
const ALLOWED_ROLES = ['athlete', 'coach', 'manager'] as const;

router.post('/register', async (req, res) => {
    try {
        const { email, password, username, first_name, last_name, role } = req.body ?? {};

        if (
            typeof email !== 'string' ||
            typeof password !== 'string' ||
            typeof username !== 'string' ||
            typeof first_name !== 'string' ||
            typeof last_name !== 'string' ||
            typeof role !== 'string' ||
            !email.trim() ||
            !password ||
            !username.trim() ||
            !first_name.trim() ||
            !last_name.trim()
        ) {
            return res.status(400).json({ error: 'Всі поля є обов\'язковими для заповнення' });
        }

        if (!(ALLOWED_ROLES as readonly string[]).includes(role)) {
            return res.status(400).json({ error: 'Некоректна роль користувача' });
        }

        if (password.length < 6) {
            return res.status(400).json({ error: 'Пароль має містити щонайменше 6 символів' });
        }

        const authData = await registerUser({
            email: email.trim(),
            password,
            username: username.trim(),
            first_name: first_name.trim(),
            last_name: last_name.trim(),
            role: role as 'athlete' | 'coach' | 'manager',
        });

        res.status(201).json({
            message: 'Користувача успішно зареєстровано',
            user: authData.user,
        });
    } catch (error: unknown) {
        if (error instanceof AuthServiceError) {
            return res.status(error.statusCode).json({ error: error.publicMessage });
        }
        console.error('Route Error (Register):', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

router.post('/login', async (req, res) => {
    try {
        const { email, password } = req.body ?? {};

        if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
            return res.status(400).json({ error: 'Email та пароль є обов\'язковими' });
        }

        const authData = await loginUser(email.trim(), password);

        res.json({
            message: 'Вхід успішний',
            session: authData.session,
            user: authData.user,
        });
    } catch (error: unknown) {
        if (error instanceof AuthServiceError) {
            return res.status(error.statusCode).json({ error: error.publicMessage });
        }
        console.error('Route Error (Login):', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

export default router;
