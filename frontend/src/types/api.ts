export type UserRole = 'athlete' | 'coach' | 'manager';

export type MembershipStatus = 'pending' | 'active' | 'rejected';

export type MembershipUserType = 'staff' | 'client';

export interface ProfileSummary {
    id?: string;
    username?: string;
    first_name?: string;
    last_name?: string;
    role?: UserRole;
    specialization?: string;
}

export interface AthleteMetricsDto {
    gender?: string;
    date_of_birth?: string;
    weight_kg?: number;
    height_cm?: number;
    experience_level?: string;
    goal?: string;
    injuries?: string[];
    target_calories?: number;
    target_protein?: number;
    target_fat?: number;
    target_carbs?: number;
}

export interface NutritionMealDataDto {
    original_name?: string;
    name?: string;
    protein_g?: number;
    protein?: number;
    fat_g?: number;
    fat?: number;
    carbs_g?: number;
    carbs?: number;
}

export interface NutritionLogDto {
    id: string;
    logged_at?: string;
    meal_category?: string;
    total_calories?: number;
    meal_data?: NutritionMealDataDto;
}

export interface CustomMealIngredientDto {
    original_name: string;
    amount: number;
    unit: string;
    calories: number;
    protein_g: number;
    fat_g: number;
    carbs_g: number;
}

export interface CustomMealDto {
    id: string;
    name: string;
    total_calories?: number;
    total_protein?: number;
    total_fat?: number;
    total_carbs?: number;
    ingredients?: CustomMealIngredientDto[];
}

export interface GymDaySchedule {
    isOpen: boolean;
    openTime: string | null;
    closeTime: string | null;
}

export interface GymSchedule {
    [key: string]: GymDaySchedule | undefined;
}

export interface GymDto {
    id: string;
    manager_id?: string;
    name: string;
    address?: string | null;
    description?: string | null;
    total_score?: number;
    total_votes?: number;
    schedule?: GymSchedule;
}

export interface GymEquipmentDto {
    id: string;
    gym_id?: string;
    equipment_name: string;
    quantity: number;
    is_available?: boolean;
}

export interface GymMembershipDto {
    id: string;
    gym_id: string;
    user_id: string;
    user_type: MembershipUserType;
    status: MembershipStatus;
    profiles?: ProfileSummary | null;
    gyms?: {
        id?: string;
        name: string;
    } | null;
}

export interface CoachRelationParticipantDto extends ProfileSummary {
    profiles?: ProfileSummary | null;
}

export interface CoachRelationDto {
    id: string;
    status: MembershipStatus;
    coach_id?: string;
    athlete_id?: string;
    initiated_by?: string | null;
    coach?: CoachRelationParticipantDto | null;
    athlete?: CoachRelationParticipantDto | null;
}

export interface WorkoutExerciseDto {
    exercise_name?: string;
    name?: string;
    exercise?: string;
    sets?: number | string;
    reps?: number | string;
    rest_seconds?: number | string;
    completed_sets?: boolean[];
}

export interface WorkoutDayDto {
    day_number?: number;
    focus?: string;
    day?: string;
    is_rest_day?: boolean;
    exercises?: WorkoutExerciseDto[];
}

export interface WorkoutPlanDataDto {
    plan_name?: string;
    last_progress_reset?: string;
    days?: WorkoutDayDto[];
}

export interface WorkoutRecordDto {
    id: string;
    plan_name?: string;
    workout_data: WorkoutPlanDataDto | WorkoutDayDto[] | WorkoutDayDto;
}

export interface ExerciseLogDto {
    id: string;
    exercise_name: string;
    weight_kg?: number;
    reps: number;
    performed_at?: string;
}

export type CanonicalGoal = 'weight_loss' | 'muscle_gain' | 'strength' | 'endurance';

export const getHomeRouteForRole = (role: UserRole): string =>
    role === 'manager' ? '/manager/dashboard' : '/dashboard';

export const normalizeGoal = (
    goal?: string | null,
    fallback: CanonicalGoal = 'muscle_gain'
): CanonicalGoal => {
    switch (goal) {
        case 'lose':
        case 'weight_loss':
            return 'weight_loss';
        case 'gain':
        case 'muscle_gain':
            return 'muscle_gain';
        case 'maintain':
            return 'endurance';
        case 'strength':
        case 'endurance':
            return goal;
        default:
            return fallback;
    }
};

export const normalizeWorkoutData = (
    rawData: WorkoutRecordDto['workout_data']
): WorkoutPlanDataDto => {
    if (Array.isArray(rawData)) {
        return {days: rawData};
    }
    if (rawData && 'days' in rawData && Array.isArray(rawData.days)) {
        return rawData;
    }
    return {days: rawData ? [rawData as WorkoutDayDto] : []};
};
