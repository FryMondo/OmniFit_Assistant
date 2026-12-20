import { calculateAge, calculateTargetMacros } from '../../src/services/macro_calculator.service';

describe('macro_calculator.service', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-06-15T12:00:00.000Z'));
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  describe('calculateAge', () => {
    it('returns full age when birthday has already passed this year', () => {
      expect(calculateAge('1996-03-10')).toBe(30);
    });

    it('returns full age when birthday is today', () => {
      expect(calculateAge('1996-06-15')).toBe(30);
    });

    it('subtracts one year when birthday is later in the current month', () => {
      expect(calculateAge('1996-06-20')).toBe(29);
    });

    it('subtracts one year when birthday is in a later month', () => {
      expect(calculateAge('1996-11-01')).toBe(29);
    });
  });

  describe('calculateTargetMacros', () => {
    it.each([
      {
        goal: 'maintain' as const,
        expected: {
          target_calories: 2759,
          target_protein: 172,
          target_fat: 92,
          target_carbs: 310,
        },
      },
      {
        goal: 'lose' as const,
        expected: {
          target_calories: 2207,
          target_protein: 166,
          target_fat: 74,
          target_carbs: 221,
        },
      },
      {
        goal: 'gain' as const,
        expected: {
          target_calories: 3173,
          target_protein: 159,
          target_fat: 88,
          target_carbs: 436,
        },
      },
    ])('calculates rounded macros for male with goal "$goal"', ({ goal, expected }) => {
      const result = calculateTargetMacros('male', '1996-03-10', 80, 180, 1.55, goal);

      expect(result).toEqual(expected);
      expect(Number.isInteger(result.target_calories)).toBe(true);
      expect(Number.isInteger(result.target_protein)).toBe(true);
      expect(Number.isInteger(result.target_fat)).toBe(true);
      expect(Number.isInteger(result.target_carbs)).toBe(true);
    });

    it.each([
      {
        goal: 'maintain' as const,
        expected: {
          target_calories: 1829,
          target_protein: 114,
          target_fat: 61,
          target_carbs: 206,
        },
      },
      {
        goal: 'lose' as const,
        expected: {
          target_calories: 1463,
          target_protein: 110,
          target_fat: 49,
          target_carbs: 146,
        },
      },
      {
        goal: 'gain' as const,
        expected: {
          target_calories: 2103,
          target_protein: 105,
          target_fat: 58,
          target_carbs: 289,
        },
      },
    ])('calculates rounded macros for female with goal "$goal"', ({ goal, expected }) => {
      const result = calculateTargetMacros('female', '1998-05-01', 60, 165, 1.375, goal);

      expect(result).toEqual(expected);
      expect(Number.isInteger(result.target_calories)).toBe(true);
      expect(Number.isInteger(result.target_protein)).toBe(true);
      expect(Number.isInteger(result.target_fat)).toBe(true);
      expect(Number.isInteger(result.target_carbs)).toBe(true);
    });

    it('produces higher target calories for male than female given identical parameters', () => {
      const maleResult = calculateTargetMacros('male', '1996-03-10', 70, 175, 1.5, 'maintain');
      const femaleResult = calculateTargetMacros('female', '1996-03-10', 70, 175, 1.5, 'maintain');

      expect(maleResult.target_calories).toBeGreaterThan(femaleResult.target_calories);
    });

    it('maps canonical goals (weight_loss, muscle_gain, strength, endurance) identically to legacy aliases', () => {
      expect(calculateTargetMacros('male', '1996-03-10', 80, 180, 1.55, 'weight_loss')).toEqual(
        calculateTargetMacros('male', '1996-03-10', 80, 180, 1.55, 'lose')
      );
      expect(calculateTargetMacros('male', '1996-03-10', 80, 180, 1.55, 'muscle_gain')).toEqual(
        calculateTargetMacros('male', '1996-03-10', 80, 180, 1.55, 'gain')
      );
      expect(calculateTargetMacros('male', '1996-03-10', 80, 180, 1.55, 'strength')).toEqual(
        calculateTargetMacros('male', '1996-03-10', 80, 180, 1.55, 'maintain')
      );
      expect(calculateTargetMacros('male', '1996-03-10', 80, 180, 1.55, 'endurance')).toEqual(
        calculateTargetMacros('male', '1996-03-10', 80, 180, 1.55, 'maintain')
      );
    });
  });
});
