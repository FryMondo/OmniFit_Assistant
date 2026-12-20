import axios from 'axios';
import {env} from '../config/env';

const CALORIE_NINJAS_KEY = env.CALORIE_NINJAS_KEY;

export interface NutritionalInfo {
    name: string;
    calories: number;
    protein_g: number;
    fat_total_g: number;
    carbohydrates_total_g: number;
    serving_size_g: number;
}

export async function fetchNutritionData(query: string): Promise<NutritionalInfo | null> {
    try {
        const url = `https://api.calorieninjas.com/v1/nutrition?query=${encodeURIComponent(query)}`;
        const response = await axios.get(url, {
            headers: { 'X-Api-Key': CALORIE_NINJAS_KEY },
            timeout: 10_000,
        });

        if (response.data.items && response.data.items.length > 0) {
            return response.data.items[0] as NutritionalInfo;
        }
        return null;
    } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        console.error(`Помилка API для "${query}":`, message);
        return null;
    }
}