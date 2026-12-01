import type { NextFunction, Request, Response } from 'express';
import { supabase } from '../config/supabase';

export type UserRole = 'athlete' | 'coach' | 'manager';

export interface AuthenticatedUser {
    id: string;
    role: UserRole;
    email?: string;
}

declare global {
    namespace Express {
        interface Request {
            user?: AuthenticatedUser;
        }
    }
}

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
    try {
        const authHeader = req.headers.authorization;
        const match = typeof authHeader === 'string' ? /^Bearer\s+(.+)$/i.exec(authHeader) : null;
        const token = match?.[1]?.trim();

        if (!token) {
            return res.status(401).json({ error: 'Необхідна авторизація' });
        }

        const { data, error } = await supabase.auth.getUser(token);

        if (error || !data?.user) {
            return res.status(401).json({ error: 'Недійсний або прострочений токен авторизації' });
        }

        const { data: profile, error: profileError } = await supabase
            .from('profiles')
            .select('id, role')
            .eq('id', data.user.id)
            .single();

        if (profileError || !profile) {
            return res.status(401).json({ error: 'Профіль користувача не знайдено' });
        }

        req.user = {
            id: profile.id,
            role: profile.role as UserRole,
            ...(data.user.email ? { email: data.user.email } : {}),
        };

        next();
    } catch (error) {
        next(error);
    }
}

export async function assertSelfOrActiveCoach(
    reqUser: AuthenticatedUser,
    targetAthleteId: string
): Promise<boolean> {
    if (reqUser.id === targetAthleteId) {
        return true;
    }

    if (reqUser.role !== 'coach') {
        return false;
    }

    const { data, error } = await supabase
        .from('coach_athlete_relations')
        .select('id')
        .eq('coach_id', reqUser.id)
        .eq('athlete_id', targetAthleteId)
        .eq('status', 'active')
        .maybeSingle();

    if (error) {
        console.error('Помилка перевірки зв\'язку тренер-атлет:', error.message);
        return false;
    }

    return Boolean(data);
}
