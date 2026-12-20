import { env } from './config/env';
import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { rateLimit, ipKeyGenerator } from 'express-rate-limit';

import { supabase } from './config/supabase';
import { requireAuth } from './middleware/auth.middleware';

import profileRoutes from './routes/profile.routes';
import nutritionRoutes from './routes/nutrition.routes';
import workoutRoutes from './routes/workout.routes';
import metricRoutes from './routes/athlete_metrics.routes';
import gymRoutes from './routes/gyms.routes';
import equipmentRoutes from './routes/gym_equipment.routes';
import relationRoutes from './routes/coach_athlete.routes';
import membershipRoutes from './routes/gym_membership.routes';
import customMealRoutes from './routes/custom_meals.routes';
import exerciseLogRoutes from './routes/exercise_logs.routes';
import authRoutes from './routes/auth.routes';
import gymReviewsRoutes from './routes/gym_reviews.routes';

export const app = express();

app.set('trust proxy', env.TRUST_PROXY);
app.use(helmet());

const allowedOrigins = env.CORS_ORIGIN.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

app.use(
    cors({
        origin: (origin, callback) => {
            if (!origin || allowedOrigins.includes('*') || allowedOrigins.includes(origin)) {
                callback(null, true);
                return;
            }
            callback(null, false);
        },
        methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
        allowedHeaders: ['Content-Type', 'Authorization'],
    })
);

app.use(express.json({ limit: '100kb' }));

function sendLiveness(_req: Request, res: Response) {
    res.status(200).json({
        status: 'ok',
        uptime: process.uptime(),
    });
}

app.get('/health', sendLiveness);
app.get('/health/live', sendLiveness);

app.get('/health/ready', async (_req: Request, res: Response) => {
    let timeoutId: ReturnType<typeof setTimeout> | undefined;

    try {
        const timeoutPromise = new Promise<{ error: Error }>((resolve) => {
            timeoutId = setTimeout(() => {
                resolve({ error: new Error('Supabase readiness check timed out') });
            }, 3000);
        });

        const dbPromise = supabase
            .from('profiles')
            .select('id')
            .limit(1)
            .then(({ error }) => ({ error: error ? new Error(error.message) : null }));

        const result = await Promise.race([dbPromise, timeoutPromise]);

        if (result.error) {
            return res.status(503).json({
                status: 'error',
                dependency: 'supabase',
            });
        }

        return res.status(200).json({
            status: 'ok',
            uptime: process.uptime(),
        });
    } catch {
        return res.status(503).json({
            status: 'error',
            dependency: 'supabase',
        });
    } finally {
        if (timeoutId !== undefined) {
            clearTimeout(timeoutId);
        }
    }
});

const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 120,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Забагато запитів. Спробуйте пізніше.' },
});

const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Забагато спроб авторизації. Спробуйте пізніше.' },
});

const aiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    keyGenerator: (req: Request) => {
        if (req.user?.id) {
            return `user:${req.user.id}`;
        }
        return `ip:${ipKeyGenerator(req.ip ?? '127.0.0.1')}`;
    },
    message: { error: 'Перевищено ліміт AI-запитів. Спробуйте пізніше.' },
});

app.use('/api', apiLimiter);

app.get('/api/meta', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({ demoMode: env.DEMO_MODE });
});

app.use('/api/auth', authLimiter, authRoutes);
app.use('/api/gyms', gymRoutes);

app.use('/api/profiles', requireAuth, profileRoutes);
app.use('/api/nutrition', requireAuth);
app.post('/api/nutrition/calculate', aiLimiter);
app.use('/api/nutrition', nutritionRoutes);
app.use('/api/gym-reviews', requireAuth, gymReviewsRoutes);
app.use('/api/workouts', requireAuth);
app.post('/api/workouts/generate', aiLimiter);
app.use('/api/workouts', workoutRoutes);
app.use('/api/metrics', requireAuth, metricRoutes);
app.use('/api/equipment', requireAuth, equipmentRoutes);
app.use('/api/relations', requireAuth, relationRoutes);
app.use('/api/memberships', requireAuth, membershipRoutes);
app.use('/api/custom-meals', requireAuth, customMealRoutes);
app.use('/api/exercise-logs', requireAuth, exerciseLogRoutes);

app.use((_req: Request, res: Response) => {
    res.status(404).json({ error: 'Маршрут не знайдено' });
});

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const httpErr = err as { type?: string; status?: number; statusCode?: number };
    const status = httpErr?.status ?? httpErr?.statusCode;

    if (httpErr?.type === 'entity.too.large' || status === 413) {
        return res.status(413).json({ error: 'Розмір тіла запиту перевищує дозволений ліміт' });
    }

    if (
        httpErr?.type === 'entity.parse.failed' ||
        (err instanceof SyntaxError && status === 400)
    ) {
        return res.status(400).json({ error: 'Некоректний JSON у тілі запиту' });
    }

    console.error('Unhandled Express Error:', err);
    return res.status(500).json({ error: 'Internal server error' });
});
