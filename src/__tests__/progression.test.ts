import { describe, expect, it } from 'vitest';
import { SEED_EXERCISES, EXERCISE_IDS } from '../data/seedExercises';
import {
  buildRepZoneTable,
  calculateEpley1RM,
  computeDoubleProgressionNudge,
  getLastSessionWorkingSetsForExercise,
} from '../lib/progression';
import type { WorkoutSession, WorkoutSet } from '../types/domain';

function makeSet(
  weightKg: number,
  reps: number,
  rir: number | null = 1,
  order = 1,
  sessionId = 's1',
): WorkoutSet {
  return {
    id: `set-${sessionId}-${order}`,
    userId: 'u1',
    sessionId,
    exerciseId: EXERCISE_IDS.inclineDbPress,
    setOrder: order,
    setType: 'working',
    weightKg,
    reps,
    rir,
    isCompleted: true,
    completedAt: '2026-12-18T12:00:00.000Z',
    createdAt: '2026-12-18T12:00:00.000Z',
    updatedAt: '2026-12-18T12:00:00.000Z',
    deletedAt: null,
  };
}

describe('progression engine', () => {
  const inclineDb = SEED_EXERCISES.find((e) => e.id === EXERCISE_IDS.inclineDbPress)!;
  const barbellSquat = SEED_EXERCISES.find((e) => e.id === EXERCISE_IDS.backSquat)!;

  it('menghitung Epley 1RM dan tabel zona rep dengan akurat', () => {
    expect(calculateEpley1RM(100, 1)).toBe(100);
    expect(calculateEpley1RM(80, 10)).toBe(106.7);
    const table = buildRepZoneTable(100);
    expect(table).toHaveLength(5);
    expect(table[0].reps).toBe(5);
    expect(table[0].estimatedWeightKg).toBe(85.5);
  });

  it('menyarankan naik beban saat semua set tembus repMax, jumlah set lengkap, dan RIR aman', () => {
    const sets = [makeSet(22, 8, 2, 1), makeSet(22, 8, 1, 2), makeSet(22, 8, 1, 3)];
    const nudge = computeDoubleProgressionNudge(
      inclineDb,
      { repMin: 6, repMax: 8, targetRirMin: 1, targetSets: 3 },
      sets,
    );
    expect(nudge.status).toBe('increase_weight');
    expect(nudge.suggestedWeightKg).toBe(24);
  });

  it('menyarankan evaluasi/tahan (bukan tambah rep) bila compound tembus repMax tapi RIR 0', () => {
    const sets = [makeSet(80, 8, 1, 1), makeSet(80, 8, 0, 2), makeSet(80, 8, 0, 3)];
    const nudge = computeDoubleProgressionNudge(
      barbellSquat,
      { repMin: 6, repMax: 8, targetRirMin: 1, targetSets: 3 },
      sets,
    );
    expect(nudge.status).toBe('hold_or_evaluate');
  });

  it('menyarankan tambah rep saat seluruh set masih di antara repMin..repMax', () => {
    const sets = [makeSet(80, 8, 2, 1), makeSet(80, 7, 1, 2), makeSet(80, 6, 1, 3)];
    const nudge = computeDoubleProgressionNudge(
      barbellSquat,
      { repMin: 6, repMax: 8, targetRirMin: 1, targetSets: 3 },
      sets,
    );
    expect(nudge.status).toBe('add_reps');
    expect(nudge.suggestedWeightKg).toBe(80);
  });

  it('tidak langsung menyarankan naik beban bila sesi sebelumnya kurang dari targetSets', () => {
    const sets = [makeSet(22, 8, 2, 1)];
    const nudge = computeDoubleProgressionNudge(
      inclineDb,
      { repMin: 6, repMax: 8, targetRirMin: 1, targetSets: 3 },
      sets,
    );
    expect(nudge.status).toBe('add_reps');
  });

  it('mengabaikan sesi deload saat mencari baseline set terakhir', () => {
    const normalSess: WorkoutSession = {
      id: 's-normal',
      userId: 'u1',
      templateId: null,
      sessionName: 'Upper',
      startedAt: '2026-12-10T10:00:00.000Z',
      completedAt: '2026-12-10T11:00:00.000Z',
      isDeload: false,
      cardioType: null,
      cardioMinutes: null,
      cardioIncline: null,
      cardioSpeed: null,
      notes: null,
      status: 'completed',
      createdAt: '2026-12-10T10:00:00.000Z',
      updatedAt: '2026-12-10T11:00:00.000Z',
      deletedAt: null,
    };
    const deloadSess: WorkoutSession = {
      ...normalSess,
      id: 's-deload',
      startedAt: '2026-12-17T10:00:00.000Z',
      completedAt: '2026-12-17T11:00:00.000Z',
      isDeload: true,
    };
    const sets = [makeSet(24, 7, 1, 1, 's-normal'), makeSet(20, 7, 3, 1, 's-deload')];
    const last = getLastSessionWorkingSetsForExercise(
      EXERCISE_IDS.inclineDbPress,
      [normalSess, deloadSess],
      sets,
    );
    expect(last[0].weightKg).toBe(24);
  });

  it('menangani sesi pertama tanpa riwayat', () => {
    const nudge = computeDoubleProgressionNudge(
      inclineDb,
      { repMin: 6, repMax: 8, targetRirMin: 1, targetSets: 3 },
      [],
    );
    expect(nudge.status).toBe('first_session');
  });
});
