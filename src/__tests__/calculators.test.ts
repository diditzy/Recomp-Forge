import { describe, expect, it } from 'vitest';
import { SEED_EXERCISES } from '../data/seedExercises';
import { createSeedTemplateExercises, createSeedTemplates } from '../data/seedTemplates';
import {
  calculatePlatesPerSide,
  calculateRecompNutrition,
  calculateTemplateRotationVolume,
} from '../lib/calculators';

describe('calculators', () => {
  it('menghitung kalori & makro recomp profil 70kg / 165cm', () => {
    const res = calculateRecompNutrition({
      weightKg: 70,
      heightCm: 165,
      age: 26,
      sex: 'male',
      activityMultiplier: 1.55,
      bodyFatPct: null,
      goal: 'recomp',
    });
    expect(res.formulaUsed).toBe('Mifflin-St Jeor');
    expect(res.tdee).toBeGreaterThan(2300);
    expect(res.targetCalories).toBeLessThan(res.tdee);
    expect(res.proteinMinG).toBe(133);
    expect(res.proteinMaxG).toBe(154);
  });

  it('memakai Katch-McArdle ketika body fat % diisi', () => {
    const res = calculateRecompNutrition({
      weightKg: 70,
      heightCm: 165,
      age: 26,
      sex: 'male',
      activityMultiplier: 1.55,
      bodyFatPct: 18,
      goal: 'recomp',
    });
    expect(res.formulaUsed).toBe('Katch-McArdle');
  });

  it('menghitung susunan piringan barbel per sisi dengan benar', () => {
    const res = calculatePlatesPerSide(87.5, 20, [20, 15, 10, 5, 2.5, 1.25]);
    expect(res.achievedTotalKg).toBe(87.5);
    expect(res.remainderKg).toBe(0);
    expect(res.perSide).toEqual([
      { weight: 20, count: 1 },
      { weight: 10, count: 1 },
      { weight: 2.5, count: 1 },
      { weight: 1.25, count: 1 },
    ]);
  });

  it('menjaga achievedTotalKg minimal sama dengan barWeightKg jika target di bawah berat bar', () => {
    const res = calculatePlatesPerSide(15, 20, [20, 15, 10, 5, 2.5, 1.25]);
    expect(res.perSide).toEqual([]);
    expect(res.achievedTotalKg).toBe(20);
    expect(res.remainderKg).toBe(0);
  });

  it('menjaga total kalori makro tidak melampaui 1200 kcal floor', () => {
    const res = calculateRecompNutrition({
      weightKg: 95,
      heightCm: 155,
      age: 45,
      sex: 'female',
      activityMultiplier: 1.1,
      bodyFatPct: 45,
      goal: 'cut',
    });
    expect(res.targetCalories).toBe(1200);
    expect(res.proteinTargetG * 4 + res.fatTargetG * 9 + res.carbsTargetG * 4).toBeLessThanOrEqual(
      1210,
    );
  });

  it('menghitung volume rotasi ULPPL 5 sesi pada zona optimal 10-20 set untuk otot utama', () => {
    const templates = createSeedTemplates();
    const tExercises = createSeedTemplateExercises();
    const vol = calculateTemplateRotationVolume(templates, tExercises, SEED_EXERCISES, false);
    const lats = vol.find((v) => v.muscle === 'lats');
    const quads = vol.find((v) => v.muscle === 'quads');
    expect(lats?.sets).toBeGreaterThanOrEqual(10);
    expect(quads?.sets).toBeGreaterThanOrEqual(10);
  });
});
