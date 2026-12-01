import { createEphemeralSupabaseClient } from '../../config/supabase';

export interface RegisterData {
    email: string;
    password: string;
    username: string;
    first_name: string;
    last_name: string;
    role: 'athlete' | 'coach' | 'manager';
}

export class AuthServiceError extends Error {
    public readonly statusCode: number;
    public readonly publicMessage: string;

    constructor(statusCode: number, publicMessage: string) {
        super(publicMessage);
        this.name = 'AuthServiceError';
        this.statusCode = statusCode;
        this.publicMessage = publicMessage;
    }
}

export async function registerUser(data: RegisterData) {
    const { email, password, ...metaData } = data;
    const authClient = createEphemeralSupabaseClient();

    const { data: authData, error } = await authClient.auth.signUp({
        email,
        password,
        options: {
            data: metaData,
        },
    });

    if (error) {
        console.error('Помилка реєстрації Supabase:', error.code ?? 'unknown', error.message);

        const lowerMessage = error.message.toLowerCase();
        if (error.code === 'user_already_exists' || lowerMessage.includes('already registered')) {
            throw new AuthServiceError(409, 'Користувач з таким email вже зареєстрований');
        }
        if (lowerMessage.includes('database error saving new user')) {
            throw new AuthServiceError(409, 'Користувач з таким email або username вже існує');
        }
        if (error.code === 'weak_password') {
            throw new AuthServiceError(400, 'Пароль не відповідає вимогам безпеки');
        }

        throw new AuthServiceError(400, 'Не вдалося зареєструвати користувача. Перевірте введені дані');
    }

    return authData;
}

export async function loginUser(email: string, password: string) {
    const authClient = createEphemeralSupabaseClient();

    const { data, error } = await authClient.auth.signInWithPassword({
        email,
        password,
    });

    if (error) {
        console.error('Помилка входу Supabase:', error.code ?? 'unknown', error.message);
        throw new AuthServiceError(401, 'Неправильний email або пароль');
    }

    return data;
}
