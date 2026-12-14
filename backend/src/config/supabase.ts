import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { env } from './env';

const statelessClientOptions = {
    auth: {
        autoRefreshToken: false,
        persistSession: false,
    },
};

export const supabase = createClient(
    env.SUPABASE_URL,
    env.SUPABASE_SERVICE_ROLE_KEY,
    statelessClientOptions
);

export function createEphemeralSupabaseClient(): SupabaseClient {
    return createClient(
        env.SUPABASE_URL,
        env.SUPABASE_SERVICE_ROLE_KEY,
        statelessClientOptions
    );
}
