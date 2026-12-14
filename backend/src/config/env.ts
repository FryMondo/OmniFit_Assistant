import dotenv from 'dotenv';

dotenv.config({ quiet: true });

const VALID_NODE_ENVS = ['development', 'production', 'test'] as const;
export type NodeEnv = (typeof VALID_NODE_ENVS)[number];

const REQUIRED_ENV_KEYS = [
    'SUPABASE_URL',
    'SUPABASE_SERVICE_ROLE_KEY',
    'GEMINI_API_KEY',
    'CALORIE_NINJAS_KEY',
] as const;

type RequiredEnvKey = (typeof REQUIRED_ENV_KEYS)[number];

export interface EnvConfig {
    PORT: number;
    NODE_ENV: NodeEnv;
    CORS_ORIGIN: string;
    SUPABASE_URL: string;
    SUPABASE_SERVICE_ROLE_KEY: string;
    GEMINI_API_KEY: string;
    CALORIE_NINJAS_KEY: string;
}

function parsePort(rawPort: string | undefined, errors: string[]): number {
    if (rawPort === undefined || rawPort.trim() === '') {
        return 5000;
    }

    const trimmed = rawPort.trim();
    if (!/^\d+$/.test(trimmed)) {
        errors.push(`Invalid PORT="${rawPort}": expected an integer between 1 and 65535.`);
        return 5000;
    }

    const port = Number(trimmed);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
        errors.push(`Invalid PORT="${rawPort}": expected an integer between 1 and 65535.`);
        return 5000;
    }

    return port;
}

function parseNodeEnv(rawNodeEnv: string | undefined, errors: string[]): NodeEnv {
    if (rawNodeEnv === undefined || rawNodeEnv.trim() === '') {
        return 'development';
    }

    const trimmed = rawNodeEnv.trim();
    if ((VALID_NODE_ENVS as readonly string[]).includes(trimmed)) {
        return trimmed as NodeEnv;
    }

    errors.push(
        `Invalid NODE_ENV="${rawNodeEnv}": expected one of ${VALID_NODE_ENVS.join(', ')}.`
    );
    return 'development';
}

function parseCorsOrigin(rawOrigin: string | undefined): string {
    if (rawOrigin === undefined || rawOrigin.trim() === '') {
        return 'http://localhost:5173';
    }
    return rawOrigin.trim();
}

function loadEnv(): Readonly<EnvConfig> {
    const missingKeys: RequiredEnvKey[] = [];
    const validationErrors: string[] = [];
    const requiredValues = {} as Record<RequiredEnvKey, string>;

    for (const key of REQUIRED_ENV_KEYS) {
        const value = process.env[key]?.trim();
        if (!value) {
            missingKeys.push(key);
        } else {
            requiredValues[key] = value;
        }
    }

    const PORT = parsePort(process.env.PORT, validationErrors);
    const NODE_ENV = parseNodeEnv(process.env.NODE_ENV, validationErrors);
    const CORS_ORIGIN = parseCorsOrigin(process.env.CORS_ORIGIN);

    if (missingKeys.length > 0 || validationErrors.length > 0) {
        const messages: string[] = [];
        if (missingKeys.length > 0) {
            messages.push(
                `Missing required environment variables: ${missingKeys.join(', ')}. Check backend/.env (see backend/.env.example).`
            );
        }
        if (validationErrors.length > 0) {
            messages.push(...validationErrors);
        }
        throw new Error(messages.join('\n'));
    }

    return Object.freeze({
        PORT,
        NODE_ENV,
        CORS_ORIGIN,
        ...requiredValues,
    });
}

export const env: Readonly<EnvConfig> = loadEnv();
