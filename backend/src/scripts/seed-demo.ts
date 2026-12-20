import dotenv from 'dotenv';
import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';

dotenv.config({ quiet: true });

type UserRole = 'athlete' | 'coach' | 'manager';

interface DemoAccountSpec {
    email: string;
    username: string;
    first_name: string;
    last_name: string;
    role: UserRole;
}

const DEMO_ACCOUNTS: Record<UserRole, DemoAccountSpec> = {
    athlete: {
        email: 'demo.athlete@omnifit.demo',
        username: 'demo_athlete',
        first_name: 'Олександр',
        last_name: 'Коваленко',
        role: 'athlete',
    },
    coach: {
        email: 'demo.coach@omnifit.demo',
        username: 'demo_coach',
        first_name: 'Марія',
        last_name: 'Бондаренко',
        role: 'coach',
    },
    manager: {
        email: 'demo.manager@omnifit.demo',
        username: 'demo_manager',
        first_name: 'Дмитро',
        last_name: 'Мельник',
        role: 'manager',
    },
};

const DEMO_GYM_NAME = 'OmniFit Arena Київ';
const DEMO_GYM_ADDRESS = 'Київ, вул. Спортивна площа, 1А';
const DEMO_GYM_DESCRIPTION =
    'Сучасний тренажерний зал у центрі Києва з зоною вільних ваг, функціональною рамою та кардіо-зоною.';

const DEMO_GYM_SCHEDULE = {
    monday: { isOpen: true, openTime: '07:00', closeTime: '22:00' },
    tuesday: { isOpen: true, openTime: '07:00', closeTime: '22:00' },
    wednesday: { isOpen: true, openTime: '07:00', closeTime: '22:00' },
    thursday: { isOpen: true, openTime: '07:00', closeTime: '22:00' },
    friday: { isOpen: true, openTime: '07:00', closeTime: '22:00' },
    saturday: { isOpen: true, openTime: '09:00', closeTime: '20:00' },
    sunday: { isOpen: true, openTime: '10:00', closeTime: '18:00' },
};

const DEMO_EQUIPMENT = [
    { equipment_name: 'Лава для жиму лежачи', quantity: 3, is_available: true },
    { equipment_name: 'Силова рама для присідань', quantity: 2, is_available: true },
    { equipment_name: 'Гантельний ряд (2–40 кг)', quantity: 1, is_available: true },
    { equipment_name: 'Кросовер подвійний', quantity: 2, is_available: true },
    { equipment_name: 'Тяга верхнього/нижнього блоку', quantity: 2, is_available: true },
    { equipment_name: 'Гіперекстензія', quantity: 2, is_available: true },
    { equipment_name: 'Бігова доріжка Technogym', quantity: 4, is_available: false },
];

async function findAuthUserByEmail(client: SupabaseClient, email: string): Promise<User | null> {
    const normalizedEmail = email.toLowerCase();
    let page = 1;
    const perPage = 200;

    while (true) {
        const { data, error } = await client.auth.admin.listUsers({ page, perPage });
        if (error) {
            throw new Error(`Failed to list Supabase users: ${error.message}`);
        }

        const matched = data.users.find((u) => u.email?.toLowerCase() === normalizedEmail);
        if (matched) {
            return matched;
        }

        if (data.users.length < perPage) {
            return null;
        }
        page += 1;
    }
}

async function ensureDemoUser(
    client: SupabaseClient,
    spec: DemoAccountSpec,
    password: string
): Promise<string> {
    const existing = await findAuthUserByEmail(client, spec.email);
    let userId: string;

    if (existing) {
        userId = existing.id;
    } else {
        const { data, error } = await client.auth.admin.createUser({
            email: spec.email,
            password,
            email_confirm: true,
            user_metadata: {
                username: spec.username,
                first_name: spec.first_name,
                last_name: spec.last_name,
                role: spec.role,
            },
        });

        if (error || !data.user) {
            throw new Error(`Failed to create demo user ${spec.email}: ${error?.message ?? 'unknown error'}`);
        }
        userId = data.user.id;
    }

    const { error: profileError } = await client
        .from('profiles')
        .upsert(
            {
                id: userId,
                username: spec.username,
                first_name: spec.first_name,
                last_name: spec.last_name,
                role: spec.role,
            },
            { onConflict: 'id' }
        );

    if (profileError) {
        throw new Error(`Failed to upsert profile for ${spec.email}: ${profileError.message}`);
    }

    return userId;
}

async function ensureDemoGym(client: SupabaseClient, managerId: string): Promise<string> {
    const { data: existingGyms, error: queryError } = await client
        .from('gyms')
        .select('id')
        .eq('manager_id', managerId)
        .eq('name', DEMO_GYM_NAME)
        .limit(1);

    if (queryError) {
        throw new Error(`Failed to query demo gym: ${queryError.message}`);
    }

    if (existingGyms && existingGyms.length > 0) {
        const gymId = existingGyms[0].id as string;
        await client
            .from('gyms')
            .update({
                address: DEMO_GYM_ADDRESS,
                description: DEMO_GYM_DESCRIPTION,
                schedule: DEMO_GYM_SCHEDULE,
            })
            .eq('id', gymId);
        return gymId;
    }

    const { data: created, error: insertError } = await client
        .from('gyms')
        .insert([
            {
                manager_id: managerId,
                name: DEMO_GYM_NAME,
                address: DEMO_GYM_ADDRESS,
                description: DEMO_GYM_DESCRIPTION,
                schedule: DEMO_GYM_SCHEDULE,
            },
        ])
        .select('id')
        .single();

    if (insertError || !created) {
        throw new Error(`Failed to create demo gym: ${insertError?.message ?? 'unknown error'}`);
    }

    return created.id as string;
}

async function ensureDemoEquipment(client: SupabaseClient, gymId: string): Promise<void> {
    const { data: existing, error } = await client
        .from('gym_equipment')
        .select('equipment_name')
        .eq('gym_id', gymId);

    if (error) {
        throw new Error(`Failed to query gym equipment: ${error.message}`);
    }

    const existingNames = new Set((existing ?? []).map((row) => String(row.equipment_name)));
    const toInsert = DEMO_EQUIPMENT
        .filter((item) => !existingNames.has(item.equipment_name))
        .map((item) => ({ gym_id: gymId, ...item }));

    if (toInsert.length > 0) {
        const { error: insertError } = await client.from('gym_equipment').insert(toInsert);
        if (insertError) {
            throw new Error(`Failed to insert gym equipment: ${insertError.message}`);
        }
    }
}

async function ensureRelation(
    client: SupabaseClient,
    coachId: string,
    athleteId: string
): Promise<void> {
    const { error } = await client
        .from('coach_athlete_relations')
        .upsert(
            {
                coach_id: coachId,
                athlete_id: athleteId,
                status: 'active',
                initiated_by: athleteId,
            },
            { onConflict: 'coach_id,athlete_id' }
        );

    if (error) {
        throw new Error(`Failed to upsert coach-athlete relation: ${error.message}`);
    }
}

async function ensureMembership(
    client: SupabaseClient,
    gymId: string,
    userId: string,
    userType: 'staff' | 'client'
): Promise<void> {
    const { error } = await client
        .from('gym_memberships')
        .upsert(
            {
                gym_id: gymId,
                user_id: userId,
                user_type: userType,
                status: 'active',
            },
            { onConflict: 'gym_id,user_id' }
        );

    if (error) {
        throw new Error(`Failed to upsert gym membership (${userType}): ${error.message}`);
    }
}

async function ensureAthleteMetrics(client: SupabaseClient, athleteId: string): Promise<void> {
    const metricsPayload = {
        athlete_id: athleteId,
        gender: 'male',
        date_of_birth: '1999-05-14',
        weight_kg: 80,
        height_cm: 181,
        experience_level: 'intermediate',
        injuries: [] as string[],
        goal: 'muscle_gain',
        target_calories: 3050,
        target_protein: 165,
        target_fat: 85,
        target_carbs: 405,
        updated_at: new Date().toISOString(),
    };

    const { data: existing, error: queryError } = await client
        .from('athlete_metrics')
        .select('id')
        .eq('athlete_id', athleteId)
        .limit(1);

    if (queryError) {
        throw new Error(`Failed to query athlete metrics: ${queryError.message}`);
    }

    if (existing && existing.length > 0) {
        const { error: updateError } = await client
            .from('athlete_metrics')
            .update(metricsPayload)
            .eq('athlete_id', athleteId);
        if (updateError) {
            throw new Error(`Failed to update athlete metrics: ${updateError.message}`);
        }
        return;
    }

    const { error: insertError } = await client.from('athlete_metrics').insert([metricsPayload]);
    if (insertError) {
        throw new Error(`Failed to insert athlete metrics: ${insertError.message}`);
    }
}

async function ensureDemoWorkout(client: SupabaseClient, athleteId: string): Promise<void> {
    const planName = 'Push/Pull/Legs — Демо програма';
    const { data: existing, error } = await client
        .from('workouts')
        .select('id')
        .eq('athlete_id', athleteId)
        .eq('plan_name', planName)
        .limit(1);

    if (error) {
        throw new Error(`Failed to query demo workout: ${error.message}`);
    }
    if (existing && existing.length > 0) {
        return;
    }

    const workoutData = {
        plan_name: planName,
        last_progress_reset: new Date().toISOString(),
        days: [
            {
                day_number: 1,
                focus: 'Жим (Груди, Плечі, Трицепс)',
                exercises: [
                    {
                        exercise_name: 'Жим штанги лежачи',
                        sets: 4,
                        reps: '6-8',
                        rest_seconds: 180,
                        completed_sets: [true, true, false, false],
                    },
                    {
                        exercise_name: 'Жим гантелей на похилій лаві',
                        sets: 3,
                        reps: '8-12',
                        rest_seconds: 120,
                        completed_sets: [],
                    },
                    {
                        exercise_name: 'Розгинання рук на блоці',
                        sets: 3,
                        reps: '12-15',
                        rest_seconds: 90,
                        completed_sets: [],
                    },
                ],
            },
            {
                day_number: 2,
                focus: 'Тяга (Спина, Біцепс)',
                exercises: [
                    {
                        exercise_name: 'Підтягування широким хватом',
                        sets: 4,
                        reps: '8-10',
                        rest_seconds: 150,
                        completed_sets: [],
                    },
                    {
                        exercise_name: 'Тяга нижнього блоку до пояса',
                        sets: 3,
                        reps: '10-12',
                        rest_seconds: 120,
                        completed_sets: [],
                    },
                    {
                        exercise_name: 'Згинання рук з гантелями',
                        sets: 3,
                        reps: '10-12',
                        rest_seconds: 90,
                        completed_sets: [],
                    },
                ],
            },
            {
                day_number: 3,
                focus: 'Ноги та Кор',
                exercises: [
                    {
                        exercise_name: 'Присідання зі штангою',
                        sets: 4,
                        reps: '6-8',
                        rest_seconds: 180,
                        completed_sets: [],
                    },
                    {
                        exercise_name: 'Румунська тяга з гантелями',
                        sets: 3,
                        reps: '10-12',
                        rest_seconds: 150,
                        completed_sets: [],
                    },
                    {
                        exercise_name: 'Планка',
                        sets: 3,
                        reps: '60 с',
                        rest_seconds: 60,
                        completed_sets: [],
                    },
                ],
            },
        ],
    };

    const { error: insertError } = await client
        .from('workouts')
        .insert([{ athlete_id: athleteId, plan_name: planName, workout_data: workoutData }]);

    if (insertError) {
        throw new Error(`Failed to insert demo workout: ${insertError.message}`);
    }
}

async function ensureDemoCustomMeals(client: SupabaseClient, athleteId: string): Promise<void> {
    const meals = [
        {
            athlete_id: athleteId,
            name: 'Протеїнова вівсянка',
            ingredients: [
                { original_name: 'вівсяні пластівці', amount: 80, unit: 'g', calories: 296, protein_g: 10.4, fat_g: 5.2, carbs_g: 51.2 },
                { original_name: 'протеїн сироватковий', amount: 30, unit: 'g', calories: 120, protein_g: 24, fat_g: 1.5, carbs_g: 2 },
                { original_name: 'банан', amount: 100, unit: 'g', calories: 89, protein_g: 1.1, fat_g: 0.3, carbs_g: 22.8 },
            ],
            total_calories: 505,
            total_protein: 35.5,
            total_fat: 7,
            total_carbs: 76,
        },
        {
            athlete_id: athleteId,
            name: 'Домашні сирники',
            ingredients: [
                { original_name: 'сир кисломолочний 5%', amount: 200, unit: 'g', calories: 242, protein_g: 34, fat_g: 10, carbs_g: 4 },
                { original_name: 'яйце куряче', amount: 55, unit: 'g', calories: 85, protein_g: 7, fat_g: 6, carbs_g: 0.5 },
                { original_name: 'борошно рисове', amount: 30, unit: 'g', calories: 110, protein_g: 2, fat_g: 0.4, carbs_g: 24 },
            ],
            total_calories: 437,
            total_protein: 43,
            total_fat: 16.4,
            total_carbs: 28.5,
        },
    ];

    const { data: existing, error } = await client
        .from('custom_meals')
        .select('name')
        .eq('athlete_id', athleteId);

    if (error) {
        throw new Error(`Failed to query custom meals: ${error.message}`);
    }

    const existingNames = new Set((existing ?? []).map((m) => String(m.name)));
    const toInsert = meals.filter((m) => !existingNames.has(m.name));

    if (toInsert.length > 0) {
        const { error: insertError } = await client.from('custom_meals').insert(toInsert);
        if (insertError) {
            throw new Error(`Failed to insert custom meals: ${insertError.message}`);
        }
    }
}

async function ensureDemoNutritionLogs(client: SupabaseClient, athleteId: string): Promise<void> {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const { data: existing, error } = await client
        .from('nutrition_logs')
        .select('id')
        .eq('athlete_id', athleteId)
        .gte('logged_at', startOfToday.toISOString())
        .limit(1);

    if (error) {
        throw new Error(`Failed to query nutrition logs: ${error.message}`);
    }
    if (existing && existing.length > 0) {
        return;
    }

    const nowIso = new Date().toISOString();
    const logs = [
        {
            athlete_id: athleteId,
            meal_category: 'breakfast',
            total_calories: 505,
            logged_at: nowIso,
            meal_data: {
                original_name: 'Протеїнова вівсянка',
                amount: 210,
                unit: 'g',
                protein_g: 35.5,
                fat_g: 7,
                carbs_g: 76,
            },
        },
        {
            athlete_id: athleteId,
            meal_category: 'lunch',
            total_calories: 620,
            logged_at: nowIso,
            meal_data: {
                original_name: 'Куряче філе з гречкою та овочами',
                amount: 380,
                unit: 'g',
                protein_g: 52,
                fat_g: 12,
                carbs_g: 71,
            },
        },
        {
            athlete_id: athleteId,
            meal_category: 'dinner',
            total_calories: 437,
            logged_at: nowIso,
            meal_data: {
                original_name: 'Домашні сирники',
                amount: 285,
                unit: 'g',
                protein_g: 43,
                fat_g: 16.4,
                carbs_g: 28.5,
            },
        },
    ];

    const { error: insertError } = await client.from('nutrition_logs').insert(logs);
    if (insertError) {
        throw new Error(`Failed to insert nutrition logs: ${insertError.message}`);
    }
}

async function ensureDemoExerciseLogs(client: SupabaseClient, athleteId: string): Promise<void> {
    const records = [
        { athlete_id: athleteId, exercise_name: 'Жим штанги лежачи', weight_kg: 95, reps: 5 },
        { athlete_id: athleteId, exercise_name: 'Присідання зі штангою', weight_kg: 120, reps: 5 },
        { athlete_id: athleteId, exercise_name: 'Підтягування з додатковою вагою', weight_kg: 15, reps: 8 },
    ];

    const { data: existing, error } = await client
        .from('exercise_logs')
        .select('exercise_name')
        .eq('athlete_id', athleteId);

    if (error) {
        throw new Error(`Failed to query exercise logs: ${error.message}`);
    }

    const existingNames = new Set((existing ?? []).map((r) => String(r.exercise_name)));
    const toInsert = records.filter((r) => !existingNames.has(r.exercise_name));

    if (toInsert.length > 0) {
        const { error: insertError } = await client.from('exercise_logs').insert(toInsert);
        if (insertError) {
            throw new Error(`Failed to insert exercise logs: ${insertError.message}`);
        }
    }
}

async function ensureDemoReview(
    client: SupabaseClient,
    gymId: string,
    athleteId: string
): Promise<void> {
    const { error } = await client
        .from('gym_reviews')
        .upsert(
            {
                gym_id: gymId,
                user_id: athleteId,
                score: 5,
            },
            { onConflict: 'gym_id,user_id' }
        );

    if (error) {
        throw new Error(`Failed to upsert demo gym review: ${error.message}`);
    }

    const rpcResult = await client.rpc('recalculate_gym_totals', { p_gym_id: gymId });
    if (rpcResult.error) {
        const { data: rows, error: aggError } = await client
            .from('gym_reviews')
            .select('score')
            .eq('gym_id', gymId);

        if (!aggError && Array.isArray(rows)) {
            const totalVotes = rows.length;
            const totalScore = rows.reduce(
                (sum: number, row: { score?: unknown }) => sum + Number(row.score ?? 0),
                0
            );
            await client
                .from('gyms')
                .update({ total_score: totalScore, total_votes: totalVotes })
                .eq('id', gymId);
        }
    }
}

async function main(): Promise<void> {
    if (process.env.ALLOW_DEMO_SEED?.trim().toLowerCase() !== 'true') {
        console.error('Refusing to run demo seed: set ALLOW_DEMO_SEED=true explicitly.');
        process.exit(1);
    }

    const supabaseUrl = process.env.SUPABASE_URL?.trim();
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

    if (!supabaseUrl || !serviceRoleKey) {
        console.error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY environment variables.');
        process.exit(1);
    }

    const demoPassword = process.env.DEMO_ACCOUNT_PASSWORD?.trim() || 'OmniFitDemo2026!';
    const client = createClient(supabaseUrl, serviceRoleKey, {
        auth: { autoRefreshToken: false, persistSession: false },
    });

    const athleteId = await ensureDemoUser(client, DEMO_ACCOUNTS.athlete, demoPassword);
    const coachId = await ensureDemoUser(client, DEMO_ACCOUNTS.coach, demoPassword);
    const managerId = await ensureDemoUser(client, DEMO_ACCOUNTS.manager, demoPassword);

    const gymId = await ensureDemoGym(client, managerId);
    await ensureDemoEquipment(client, gymId);
    await ensureRelation(client, coachId, athleteId);
    await ensureMembership(client, gymId, coachId, 'staff');
    await ensureMembership(client, gymId, athleteId, 'client');
    await ensureAthleteMetrics(client, athleteId);
    await ensureDemoWorkout(client, athleteId);
    await ensureDemoCustomMeals(client, athleteId);
    await ensureDemoNutritionLogs(client, athleteId);
    await ensureDemoExerciseLogs(client, athleteId);
    await ensureDemoReview(client, gymId, athleteId);

    console.log('Demo seed completed successfully:');
    console.log(`- Athlete: ${DEMO_ACCOUNTS.athlete.email} (${athleteId})`);
    console.log(`- Coach:   ${DEMO_ACCOUNTS.coach.email} (${coachId})`);
    console.log(`- Manager: ${DEMO_ACCOUNTS.manager.email} (${managerId})`);
    console.log(`- Gym:     ${DEMO_GYM_NAME} (${gymId})`);
}

main().catch((error: unknown) => {
    console.error('Demo seed failed:', error instanceof Error ? error.message : String(error));
    process.exit(1);
});
