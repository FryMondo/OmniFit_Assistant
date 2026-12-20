import { fitnessModel, fitnessVoiceModel } from '../config/gemini.config';
import { AiServiceError } from './ai.errors';

export interface FitnessInput {
    goal: 'weight_loss' | 'muscle_gain' | 'strength' | 'endurance';
    experience_level: 'beginner' | 'intermediate' | 'advanced';
    days_per_week: number;
    location: 'gym' | 'home' | 'street';
    optional_equipment?: string[];
    injuries?: string[];
    additional_notes?: string;
    is_valid_fitness_query: boolean;
}

export interface Exercise {
    exercise_name: string;
    sets: number;
    reps: string;
    rest_seconds: number;
}

export interface TrainingDay {
    day_number: number;
    focus: string;
    exercises: Exercise[];
}

export interface FitnessPlanResponse {
    plan_name: string;
    days: TrainingDay[];
}

const VALID_GOALS = ['weight_loss', 'muscle_gain', 'strength', 'endurance'] as const;
const VALID_EXPERIENCE = ['beginner', 'intermediate', 'advanced'] as const;
const VALID_LOCATIONS = ['gym', 'home', 'street'] as const;

function isPlainObject(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function validateFitnessInput(parsed: unknown): FitnessInput {
    if (!isPlainObject(parsed)) {
        throw new AiServiceError('FAILED_TO_PARSE_SPEECH', 502);
    }

    if (typeof parsed.is_valid_fitness_query !== 'boolean') {
        throw new AiServiceError('FAILED_TO_PARSE_SPEECH', 502);
    }

    if (!parsed.is_valid_fitness_query) {
        return {
            goal: 'muscle_gain',
            experience_level: 'beginner',
            days_per_week: 3,
            location: 'gym',
            injuries: [],
            is_valid_fitness_query: false,
        };
    }

    if (
        typeof parsed.goal !== 'string' ||
        !(VALID_GOALS as readonly string[]).includes(parsed.goal) ||
        typeof parsed.experience_level !== 'string' ||
        !(VALID_EXPERIENCE as readonly string[]).includes(parsed.experience_level) ||
        typeof parsed.location !== 'string' ||
        !(VALID_LOCATIONS as readonly string[]).includes(parsed.location) ||
        typeof parsed.days_per_week !== 'number' ||
        !Number.isFinite(parsed.days_per_week) ||
        !Array.isArray(parsed.injuries) ||
        !parsed.injuries.every((item: unknown) => typeof item === 'string')
    ) {
        throw new AiServiceError('FAILED_TO_PARSE_SPEECH', 502);
    }

    const validated: FitnessInput = {
        goal: parsed.goal as FitnessInput['goal'],
        experience_level: parsed.experience_level as FitnessInput['experience_level'],
        days_per_week: parsed.days_per_week,
        location: parsed.location as FitnessInput['location'],
        injuries: parsed.injuries as string[],
        is_valid_fitness_query: true,
    };

    if (Array.isArray(parsed.optional_equipment) && parsed.optional_equipment.every((item: unknown) => typeof item === 'string')) {
        validated.optional_equipment = parsed.optional_equipment as string[];
    }
    if (typeof parsed.additional_notes === 'string') {
        validated.additional_notes = parsed.additional_notes;
    }

    return validated;
}

function validateFitnessPlan(parsed: unknown): FitnessPlanResponse {
    if (!isPlainObject(parsed)) {
        throw new AiServiceError('FAILED_TO_GENERATE_WORKOUT_PLAN', 502);
    }

    if (typeof parsed.plan_name !== 'string' || !parsed.plan_name.trim() || !Array.isArray(parsed.days)) {
        throw new AiServiceError('FAILED_TO_GENERATE_WORKOUT_PLAN', 502);
    }

    const days: TrainingDay[] = [];
    for (const rawDay of parsed.days) {
        if (
            !isPlainObject(rawDay) ||
            typeof rawDay.day_number !== 'number' ||
            !Number.isFinite(rawDay.day_number) ||
            typeof rawDay.focus !== 'string' ||
            !Array.isArray(rawDay.exercises)
        ) {
            throw new AiServiceError('FAILED_TO_GENERATE_WORKOUT_PLAN', 502);
        }

        const exercises: Exercise[] = [];
        for (const rawExercise of rawDay.exercises) {
            if (
                !isPlainObject(rawExercise) ||
                typeof rawExercise.exercise_name !== 'string' ||
                typeof rawExercise.sets !== 'number' ||
                !Number.isFinite(rawExercise.sets) ||
                (typeof rawExercise.reps !== 'string' && typeof rawExercise.reps !== 'number') ||
                typeof rawExercise.rest_seconds !== 'number' ||
                !Number.isFinite(rawExercise.rest_seconds)
            ) {
                throw new AiServiceError('FAILED_TO_GENERATE_WORKOUT_PLAN', 502);
            }

            exercises.push({
                exercise_name: rawExercise.exercise_name,
                sets: rawExercise.sets,
                reps: String(rawExercise.reps),
                rest_seconds: rawExercise.rest_seconds,
            });
        }

        days.push({
            day_number: rawDay.day_number,
            focus: rawDay.focus,
            exercises,
        });
    }

    return {
        plan_name: parsed.plan_name,
        days,
    };
}

export async function parseFitnessVoiceInput(rawText: string): Promise<FitnessInput> {
    let parsedInput: FitnessInput;

    try {
        const wrappedPrompt = `<<<USER_INPUT>>>\n${rawText}\n<<<END_USER_INPUT>>>`;
        const result = await fitnessVoiceModel.generateContent(wrappedPrompt);
        const responseText = result.response.text();
        const rawParsed: unknown = JSON.parse(responseText);
        parsedInput = validateFitnessInput(rawParsed);
    } catch (error: unknown) {
        if (error instanceof AiServiceError) {
            throw error;
        }
        const message = error instanceof Error ? error.message : String(error);
        console.error('Gemini API or JSON Parse Error:', message);
        throw new AiServiceError('FAILED_TO_PARSE_SPEECH', 502, { cause: error });
    }

    if (!parsedInput.is_valid_fitness_query) {
        throw new Error('INVALID_FITNESS_QUERY');
    }

    if (parsedInput.injuries && parsedInput.injuries[0] === 'UNSPECIFIED_INJURIES') {
        throw new Error('MISSING_INJURY_INFO');
    }

    return parsedInput;
}

export async function generateWorkoutPlan(input: FitnessInput): Promise<FitnessPlanResponse> {
    try {
        const prompt = JSON.stringify(input);
        const result = await fitnessModel.generateContent(prompt);
        const responseText = result.response.text();
        const rawParsed: unknown = JSON.parse(responseText);

        return validateFitnessPlan(rawParsed);
    } catch (error: unknown) {
        if (error instanceof AiServiceError) {
            throw error;
        }
        const message = error instanceof Error ? error.message : String(error);
        console.error('Gemini Fitness Generation Error:', message);
        throw new AiServiceError('FAILED_TO_GENERATE_WORKOUT_PLAN', 502, { cause: error });
    }
}
