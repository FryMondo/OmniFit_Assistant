const mockFitnessVoiceGenerateContent = jest.fn();
const mockFitnessGenerateContent = jest.fn();
const mockNutritionGenerateContent = jest.fn();
const mockFetchNutritionData = jest.fn();
const mockGetCustomMealsByAthleteId = jest.fn();

jest.mock('../../src/config/gemini.config', () => ({
  fitnessVoiceModel: {
    generateContent: (...args: unknown[]) => mockFitnessVoiceGenerateContent(...args),
  },
  fitnessModel: {
    generateContent: (...args: unknown[]) => mockFitnessGenerateContent(...args),
  },
  nutritionModel: {
    generateContent: (...args: unknown[]) => mockNutritionGenerateContent(...args),
  },
}));

jest.mock('../../src/services/calorie.ninjas.service', () => ({
  fetchNutritionData: (...args: unknown[]) => mockFetchNutritionData(...args),
}));

jest.mock('../../src/services/db/custom_meals.service', () => ({
  getCustomMealsByAthleteId: (...args: unknown[]) => mockGetCustomMealsByAthleteId(...args),
}));

import {
  parseFitnessVoiceInput,
  generateWorkoutPlan,
  type FitnessInput,
  type FitnessPlanResponse,
} from '../../src/services/fitness.service';
import { calculateCaloriesFromText } from '../../src/services/nutrition.service';

describe('fitness.service & nutrition.service (mocked)', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('fitness.service', () => {
    it('throws INVALID_FITNESS_QUERY when is_valid_fitness_query is false', async () => {
      mockFitnessVoiceGenerateContent.mockResolvedValue({
        response: {
          text: () =>
            JSON.stringify({
              goal: 'muscle_gain',
              experience_level: 'beginner',
              days_per_week: 3,
              location: 'gym',
              injuries: [],
              is_valid_fitness_query: false,
            }),
        },
      });

      await expect(parseFitnessVoiceInput('random nonsense')).rejects.toThrow(
        'INVALID_FITNESS_QUERY'
      );
    });

    it('throws MISSING_INJURY_INFO when injuries starts with UNSPECIFIED_INJURIES', async () => {
      mockFitnessVoiceGenerateContent.mockResolvedValue({
        response: {
          text: () =>
            JSON.stringify({
              goal: 'weight_loss',
              experience_level: 'beginner',
              days_per_week: 3,
              location: 'home',
              injuries: ['UNSPECIFIED_INJURIES'],
              is_valid_fitness_query: true,
            }),
        },
      });

      await expect(
        parseFitnessVoiceInput('I want to lose weight at home 3 times a week')
      ).rejects.toThrow('MISSING_INJURY_INFO');
    });

    it('parses valid fitness voice input and generates a workout plan', async () => {
      const parsedInput: FitnessInput = {
        goal: 'strength',
        experience_level: 'intermediate',
        days_per_week: 3,
        location: 'gym',
        injuries: [],
        is_valid_fitness_query: true,
      };

      const expectedPlan: FitnessPlanResponse = {
        plan_name: 'Strength 3-Day Split',
        days: [
          {
            day_number: 1,
            focus: 'Push & Squat',
            exercises: [
              {
                exercise_name: 'Barbell Squat',
                sets: 4,
                reps: '5',
                rest_seconds: 240,
              },
            ],
          },
        ],
      };

      mockFitnessVoiceGenerateContent.mockResolvedValue({
        response: { text: () => JSON.stringify(parsedInput) },
      });
      mockFitnessGenerateContent.mockResolvedValue({
        response: { text: () => JSON.stringify(expectedPlan) },
      });

      const voiceResult = await parseFitnessVoiceInput(
        'Intermediate lifter, strength 3 days in gym, no injuries'
      );
      expect(voiceResult).toEqual(parsedInput);
      expect(mockFitnessVoiceGenerateContent).toHaveBeenCalledWith(
        expect.stringContaining('<<<USER_INPUT>>>')
      );

      const planResult = await generateWorkoutPlan(voiceResult);
      expect(planResult).toEqual(expectedPlan);
      expect(mockFitnessGenerateContent).toHaveBeenCalledWith(JSON.stringify(parsedInput));
    });

    it('throws AiServiceError(502) when fitnessVoiceModel returns malformed JSON structure', async () => {
      mockFitnessVoiceGenerateContent.mockResolvedValue({
        response: { text: () => '{"unexpected": true}' },
      });

      await expect(parseFitnessVoiceInput('plan for 3 days')).rejects.toMatchObject({
        name: 'AiServiceError',
        statusCode: 502,
      });
    });

    it('throws AiServiceError(502) when fitnessModel returns invalid workout plan JSON', async () => {
      const validInput: FitnessInput = {
        goal: 'strength',
        experience_level: 'intermediate',
        days_per_week: 3,
        location: 'gym',
        injuries: [],
        is_valid_fitness_query: true,
      };
      mockFitnessGenerateContent.mockResolvedValue({
        response: { text: () => '{"plan_name": "", "days": "bad"}' },
      });

      await expect(generateWorkoutPlan(validInput)).rejects.toMatchObject({
        name: 'AiServiceError',
        statusCode: 502,
      });
    });
  });

  describe('nutrition.service - calculateCaloriesFromText', () => {
    const savedCustomMeal = {
      id: 'meal-1',
      athlete_id: 'athlete-1',
      name: 'Protein Oatmeal',
      ingredients: [
        { name: 'oats', amount: 100 },
        { name: 'banana', amount: 100 },
      ],
      total_calories: 400,
      total_protein: 14,
      total_fat: 8,
      total_carbs: 70,
    };

    it('scales custom meal macros proportionally when unit is grams', async () => {
      mockGetCustomMealsByAthleteId.mockResolvedValue([savedCustomMeal]);
      mockNutritionGenerateContent.mockResolvedValue({
        response: {
          text: () =>
            JSON.stringify({
              intent: 'log_meal',
              meal_name: null,
              items: [
                {
                  status: 'success',
                  product: 'Protein Oatmeal',
                  amount: 100,
                  unit: 'g',
                  note: null,
                },
              ],
            }),
        },
      });

      const summary = await calculateCaloriesFromText('100g Protein Oatmeal', 'athlete-1');

      expect(mockFetchNutritionData).not.toHaveBeenCalled();
      expect(summary.errors).toEqual([]);
      expect(summary.items).toEqual([
        {
          original_name: 'Protein Oatmeal',
          amount: 100,
          unit: 'g',
          calories: 200,
          protein_g: 7,
          fat_g: 4,
          carbs_g: 35,
        },
      ]);
      expect(summary.totals).toEqual({
        calories: 200,
        protein_g: 7,
        fat_g: 4,
        carbs_g: 35,
      });
    });

    it('multiplies custom meal macros by serving count when unit is serving', async () => {
      mockGetCustomMealsByAthleteId.mockResolvedValue([savedCustomMeal]);
      mockNutritionGenerateContent.mockResolvedValue({
        response: {
          text: () =>
            JSON.stringify({
              intent: 'log_meal',
              meal_name: null,
              items: [
                {
                  status: 'success',
                  product: 'Protein Oatmeal',
                  amount: 2,
                  unit: 'serving',
                  note: null,
                },
              ],
            }),
        },
      });

      const summary = await calculateCaloriesFromText('2 servings of Protein Oatmeal', 'athlete-1');

      expect(mockFetchNutritionData).not.toHaveBeenCalled();
      expect(summary.errors).toEqual([]);
      expect(summary.items).toEqual([
        {
          original_name: 'Protein Oatmeal',
          amount: 2,
          unit: 'serving',
          calories: 800,
          protein_g: 28,
          fat_g: 16,
          carbs_g: 140,
        },
      ]);
      expect(summary.totals).toEqual({
        calories: 800,
        protein_g: 28,
        fat_g: 16,
        carbs_g: 140,
      });
    });

    it('uses mocked fetchNutritionData for regular food and records NLP errors without network calls', async () => {
      mockGetCustomMealsByAthleteId.mockResolvedValue([]);
      mockNutritionGenerateContent.mockResolvedValue({
        response: {
          text: () =>
            JSON.stringify({
              intent: 'log_meal',
              meal_name: null,
              items: [
                {
                  status: 'success',
                  product: 'chicken breast',
                  amount: 150,
                  unit: 'g',
                  note: null,
                },
                {
                  status: 'error',
                  product: null,
                  amount: null,
                  unit: null,
                  note: 'Unrecognized item',
                },
              ],
            }),
        },
      });
      mockFetchNutritionData.mockResolvedValue({
        name: 'chicken breast',
        calories: 247.5,
        protein_g: 46.5,
        fat_total_g: 5.4,
        carbohydrates_total_g: 0,
        serving_size_g: 150,
      });

      const summary = await calculateCaloriesFromText('150g chicken breast and xyz', 'athlete-1');

      expect(mockFetchNutritionData).toHaveBeenCalledWith('150g chicken breast');
      expect(summary.items).toHaveLength(1);
      expect(summary.totals).toEqual({
        calories: 247.5,
        protein_g: 46.5,
        fat_g: 5.4,
        carbs_g: 0,
      });
      expect(summary.errors).toEqual(['Unrecognized item']);
      expect(mockNutritionGenerateContent).toHaveBeenCalledWith(
        expect.stringContaining('<<<USER_INPUT>>>')
      );
    });

    it('does not rewrite "zero fat yogurt" to "diet cola" and preserves ml/pcs units', async () => {
      mockGetCustomMealsByAthleteId.mockResolvedValue([]);
      mockNutritionGenerateContent.mockResolvedValue({
        response: {
          text: () =>
            JSON.stringify({
              intent: 'log_meal',
              meal_name: null,
              items: [
                { status: 'success', product: 'zero fat yogurt', amount: 200, unit: 'g', note: null },
                { status: 'success', product: 'cola zero', amount: 330, unit: 'ml', note: null },
                { status: 'success', product: 'milk', amount: 250, unit: 'ml', note: null },
                { status: 'success', product: 'boiled egg', amount: 2, unit: 'pcs', note: null },
              ],
            }),
        },
      });
      mockFetchNutritionData.mockResolvedValue({
        name: 'item',
        calories: 100,
        protein_g: 5,
        fat_total_g: 2,
        carbohydrates_total_g: 10,
        serving_size_g: 100,
      });

      await calculateCaloriesFromText('yogurt, cola zero, milk, 2 eggs', 'athlete-1');

      expect(mockFetchNutritionData).toHaveBeenNthCalledWith(1, '200g zero fat yogurt');
      expect(mockFetchNutritionData).toHaveBeenNthCalledWith(2, '330ml diet cola');
      expect(mockFetchNutritionData).toHaveBeenNthCalledWith(3, '250ml milk');
      expect(mockFetchNutritionData).toHaveBeenNthCalledWith(4, '2 boiled egg');
    });

    it('throws AiServiceError(502) when nutritionModel returns malformed payload', async () => {
      mockGetCustomMealsByAthleteId.mockResolvedValue([]);
      mockNutritionGenerateContent.mockResolvedValue({
        response: { text: () => 'not valid json' },
      });

      await expect(calculateCaloriesFromText('100g rice', 'athlete-1')).rejects.toMatchObject({
        name: 'AiServiceError',
        statusCode: 502,
      });
    });
  });
});
