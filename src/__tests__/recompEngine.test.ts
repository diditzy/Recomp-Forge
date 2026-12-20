import { describe, expect, it } from 'vitest';
import { EXERCISE_IDS, SEED_EXERCISES } from '../data/seedExercises';
import { createDefaultProfile } from '../data/seedTemplates';
import {
  calculate7DayMovingAverage,
  evaluateRecompStatus,
  getEffectiveTargetSets,
} from '../lib/recompEngine';
import type { BodyMetric, WorkoutSession, WorkoutSet } from '../types/domain';

describe('recompEngine', () => {
  const profile = createDefaultProfile();
  const baseDate = new Date('2026-12-20T12:00:00.000Z');

  it('mengurangi set 40-50% (min 2 set) saat deload aktif', () => {
    expect(getEffectiveTargetSets(3, false)).toBe(3);
    expect(getEffectiveTargetSets(3, true)).toBe(2);
    expect(getEffectiveTargetSets(4, true)).toBe(2);
    expect(getEffectiveTargetSets(5, true)).toBe(2);
  });

  it('tidak salah menilai penurunan kekuatan saat mencampur Upper dan Lower', () => {
    const metrics: BodyMetric[] = [];
    for (let d = 15; d >= 0; d--) {
      const dt = new Date(baseDate);
      dt.setUTCDate(dt.getUTCDate() - d);
      metrics.push({
        id: `mix-${d}`,
        userId: profile.userId,
        recordedDate: dt.toISOString().slice(0, 10),
        weightKg: 69.7,
        waistCm: d === 15 ? 81 : d === 0 ? 80 : null,
        steps: 9000,
        sleepHours: 7.5,
        caloriesLogged: 2100,
        proteinLoggedG: 145,
        notes: null,
        createdAt: dt.toISOString(),
        updatedAt: dt.toISOString(),
        deletedAt: null,
      });
    }
    const lowerOld: WorkoutSession = {
      id: 'l1',
      userId: profile.userId,
      templateId: null,
      sessionName: 'Lower',
      startedAt: '2026-12-02T10:00:00.000Z',
      completedAt: '2026-12-02T11:00:00.000Z',
      isDeload: false,
      cardioType: null,
      cardioMinutes: null,
      cardioIncline: null,
      cardioSpeed: null,
      notes: null,
      status: 'completed',
      createdAt: '2026-12-02T10:00:00.000Z',
      updatedAt: '2026-12-02T11:00:00.000Z',
      deletedAt: null,
    };
    const upperNew: WorkoutSession = {
      ...lowerOld,
      id: 'u2',
      sessionName: 'Upper',
      startedAt: '2026-12-18T10:00:00.000Z',
      completedAt: '2026-12-18T11:00:00.000Z',
    };
    const sets: WorkoutSet[] = [
      {
        id: 'st-sq',
        userId: profile.userId,
        sessionId: 'l1',
        exerciseId: EXERCISE_IDS.backSquat,
        setOrder: 1,
        setType: 'working',
        weightKg: 100,
        reps: 8,
        rir: 1,
        isCompleted: true,
        completedAt: lowerOld.completedAt,
        createdAt: lowerOld.startedAt,
        updatedAt: lowerOld.startedAt,
        deletedAt: null,
      },
      {
        id: 'st-db',
        userId: profile.userId,
        sessionId: 'u2',
        exerciseId: EXERCISE_IDS.inclineDbPress,
        setOrder: 1,
        setType: 'working',
        weightKg: 24,
        reps: 8,
        rir: 1,
        isCompleted: true,
        completedAt: upperNew.completedAt,
        createdAt: upperNew.startedAt,
        updatedAt: upperNew.startedAt,
        deletedAt: null,
      },
    ];
    const ev = evaluateRecompStatus(
      metrics,
      [lowerOld, upperNew],
      sets,
      SEED_EXERCISES,
      profile,
      baseDate,
    );
    expect(ev.compound1RmDeltaPct).toBeNull();
    expect(ev.statusTone).toBe('ideal');
  });

  it('mendeteksi status Recomp Berjalan Ideal dari tren 14 hari', () => {
    const metrics: BodyMetric[] = [];
    for (let d = 15; d >= 0; d--) {
      const dt = new Date(baseDate);
      dt.setUTCDate(dt.getUTCDate() - d);
      const dateStr = dt.toISOString().slice(0, 10);
      metrics.push({
        id: `m-${d}`,
        userId: profile.userId,
        recordedDate: dateStr,
        weightKg: d > 7 ? 70.2 : 70.0,
        waistCm: d === 15 ? 81.0 : d === 0 ? 79.8 : null,
        steps: 9000,
        sleepHours: 7.5,
        caloriesLogged: 2100,
        proteinLoggedG: 145,
        notes: null,
        createdAt: dt.toISOString(),
        updatedAt: dt.toISOString(),
        deletedAt: null,
      });
    }

    const s1: WorkoutSession = {
      id: 's1',
      userId: profile.userId,
      templateId: null,
      sessionName: 'Upper',
      startedAt: '2026-12-03T10:00:00.000Z',
      completedAt: '2026-12-03T11:00:00.000Z',
      isDeload: false,
      cardioType: null,
      cardioMinutes: null,
      cardioIncline: null,
      cardioSpeed: null,
      notes: null,
      status: 'completed',
      createdAt: '2026-12-03T10:00:00.000Z',
      updatedAt: '2026-12-03T11:00:00.000Z',
      deletedAt: null,
    };
    const s2: WorkoutSession = {
      ...s1,
      id: 's2',
      startedAt: '2026-12-18T10:00:00.000Z',
      completedAt: '2026-12-18T11:00:00.000Z',
      createdAt: '2026-12-18T10:00:00.000Z',
      updatedAt: '2026-12-18T11:00:00.000Z',
    };

    const sets: WorkoutSet[] = [
      {
        id: 'st1',
        userId: profile.userId,
        sessionId: 's1',
        exerciseId: EXERCISE_IDS.backSquat,
        setOrder: 1,
        setType: 'working',
        weightKg: 80,
        reps: 6,
        rir: 2,
        isCompleted: true,
        completedAt: s1.completedAt,
        createdAt: s1.startedAt,
        updatedAt: s1.startedAt,
        deletedAt: null,
      },
      {
        id: 'st2',
        userId: profile.userId,
        sessionId: 's2',
        exerciseId: EXERCISE_IDS.backSquat,
        setOrder: 1,
        setType: 'working',
        weightKg: 85,
        reps: 7,
        rir: 1,
        isCompleted: true,
        completedAt: s2.completedAt,
        createdAt: s2.startedAt,
        updatedAt: s2.startedAt,
        deletedAt: null,
      },
    ];

    const avg = calculate7DayMovingAverage(metrics);
    expect(avg[avg.length - 1].avg7dKg).toBe(70);

    const ev = evaluateRecompStatus(metrics, [s1, s2], sets, SEED_EXERCISES, profile, baseDate);
    expect(ev.statusTone).toBe('ideal');
    expect(ev.waistDelta).toBe(-1.2);
  });
});
