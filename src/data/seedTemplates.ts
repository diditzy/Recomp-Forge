import type { TemplateExercise, UserProfile, WeeklyScheduleMap, WorkoutTemplate } from '../types/domain';
import { EXERCISE_IDS } from './seedExercises';

export const LOCAL_DEFAULT_USER_ID = '00000000-0000-4000-8000-000000000001';

const NOW = '2026-12-20T00:00:00.000Z';

export const TEMPLATE_IDS = {
  upper: '20000000-0000-4000-8000-000000000001',
  lowerQuad: '20000000-0000-4000-8000-000000000002',
  push: '20000000-0000-4000-8000-000000000003',
  pull: '20000000-0000-4000-8000-000000000004',
  legsPosterior: '20000000-0000-4000-8000-000000000005',
  activeRecovery: '20000000-0000-4000-8000-000000000006',
} as const;

/** Default pola mingguan ULPPL 5 hari: Sen Upper, Sel Lower, Rab Rest, Kam Push, Jum Pull, Sab Legs, Min Rest */
export const DEFAULT_WEEKLY_SCHEDULE: WeeklyScheduleMap = {
  '1': TEMPLATE_IDS.upper,
  '2': TEMPLATE_IDS.lowerQuad,
  '3': null,
  '4': TEMPLATE_IDS.push,
  '5': TEMPLATE_IDS.pull,
  '6': TEMPLATE_IDS.legsPosterior,
  '7': null,
};

export function createDefaultProfile(userId = LOCAL_DEFAULT_USER_ID): UserProfile {
  return {
    id: userId,
    userId,
    weightKg: 70,
    heightCm: 165,
    age: 26,
    sex: 'male',
    activityMultiplier: 1.55,
    bodyFatPct: null,
    goal: 'recomp',
    calorieTarget: 2100,
    proteinTargetG: 145,
    barbellWeightKg: 20,
    availablePlates: [20, 15, 10, 5, 2.5, 1.25],
    deloadIntervalWeeks: 6,
    isDeloadActive: false,
    lastDeloadAt: null,
    soundEnabled: true,
    vibrationEnabled: true,
    scheduleMode: 'calendar',
    weeklySchedule: { ...DEFAULT_WEEKLY_SCHEDULE },
    dateOverrides: {},
    createdAt: NOW,
    updatedAt: NOW,
    deletedAt: null,
  };
}

export function createSeedTemplates(userId = LOCAL_DEFAULT_USER_ID): WorkoutTemplate[] {
  return [
    {
      id: TEMPLATE_IDS.upper,
      userId,
      name: 'Upper (Strength & Hypertrophy)',
      focusTag: 'Kekuatan & Hipertrofi Tubuh Atas',
      orderIndex: 1,
      isOptional: false,
      estimatedDurationMin: 80,
      createdAt: NOW,
      updatedAt: NOW,
      deletedAt: null,
    },
    {
      id: TEMPLATE_IDS.lowerQuad,
      userId,
      name: 'Lower (Quad Bias)',
      focusTag: 'Dominan Paha Depan + RDL + Core',
      orderIndex: 2,
      isOptional: false,
      estimatedDurationMin: 80,
      createdAt: NOW,
      updatedAt: NOW,
      deletedAt: null,
    },
    {
      id: TEMPLATE_IDS.push,
      userId,
      name: 'Push (Hypertrophy)',
      focusTag: 'Chest, Side Delt & Triceps',
      orderIndex: 3,
      isOptional: false,
      estimatedDurationMin: 75,
      createdAt: NOW,
      updatedAt: NOW,
      deletedAt: null,
    },
    {
      id: TEMPLATE_IDS.pull,
      userId,
      name: 'Pull (Hypertrophy)',
      focusTag: 'Lats, Mid-Back, Rear Delt & Biceps',
      orderIndex: 4,
      isOptional: false,
      estimatedDurationMin: 75,
      createdAt: NOW,
      updatedAt: NOW,
      deletedAt: null,
    },
    {
      id: TEMPLATE_IDS.legsPosterior,
      userId,
      name: 'Legs (Posterior Bias)',
      focusTag: 'Hamstrings, Glutes + Calves & Core',
      orderIndex: 5,
      isOptional: false,
      estimatedDurationMin: 80,
      createdAt: NOW,
      updatedAt: NOW,
      deletedAt: null,
    },
    {
      id: TEMPLATE_IDS.activeRecovery,
      userId,
      name: 'Active Recovery + Core & Weak Point',
      focusTag: 'Sesi Ke-6 Opsional (Zone 2 + Delts/Abs)',
      orderIndex: 6,
      isOptional: true,
      estimatedDurationMin: 55,
      createdAt: NOW,
      updatedAt: NOW,
      deletedAt: null,
    },
  ];
}

function te(
  idSuffix: string,
  userId: string,
  templateId: string,
  exerciseId: string,
  orderIndex: number,
  targetSets: number,
  repMin: number,
  repMax: number,
  targetRirMin: number,
  targetRirMax: number,
  restSeconds: number,
  supersetGroup: string | null = null,
): TemplateExercise {
  return {
    id: `30000000-0000-4000-8000-${idSuffix}`,
    userId,
    templateId,
    exerciseId,
    orderIndex,
    supersetGroup,
    targetSets,
    repMin,
    repMax,
    targetRirMin,
    targetRirMax,
    restSeconds,
    createdAt: NOW,
    updatedAt: NOW,
    deletedAt: null,
  };
}

export function createSeedTemplateExercises(userId = LOCAL_DEFAULT_USER_ID): TemplateExercise[] {
  return [
    // Hari 1 — Upper
    te('000000000101', userId, TEMPLATE_IDS.upper, EXERCISE_IDS.inclineDbPress, 1, 3, 6, 8, 1, 2, 165),
    te('000000000102', userId, TEMPLATE_IDS.upper, EXERCISE_IDS.weightedPullUp, 2, 3, 6, 10, 1, 2, 150),
    te('000000000103', userId, TEMPLATE_IDS.upper, EXERCISE_IDS.chestSupportedRow, 3, 3, 8, 10, 1, 2, 120),
    te('000000000104', userId, TEMPLATE_IDS.upper, EXERCISE_IDS.dbOhp, 4, 3, 8, 10, 1, 2, 120),
    te('000000000105', userId, TEMPLATE_IDS.upper, EXERCISE_IDS.cableLateralRaise, 5, 3, 12, 15, 0, 1, 75),
    te('000000000106', userId, TEMPLATE_IDS.upper, EXERCISE_IDS.inclineDbCurl, 6, 3, 10, 12, 0, 1, 0, 'A'),
    te('000000000107', userId, TEMPLATE_IDS.upper, EXERCISE_IDS.tricepsPushdown, 7, 3, 10, 12, 0, 1, 90, 'A'),

    // Hari 2 — Lower (Quad Bias)
    te('000000000201', userId, TEMPLATE_IDS.lowerQuad, EXERCISE_IDS.backSquat, 1, 3, 6, 8, 1, 2, 180),
    te('000000000202', userId, TEMPLATE_IDS.lowerQuad, EXERCISE_IDS.barbellRdl, 2, 3, 8, 10, 1, 2, 150),
    te('000000000203', userId, TEMPLATE_IDS.lowerQuad, EXERCISE_IDS.legPress, 3, 3, 10, 12, 1, 2, 120),
    te('000000000204', userId, TEMPLATE_IDS.lowerQuad, EXERCISE_IDS.seatedLegCurl, 4, 3, 10, 15, 0, 1, 90),
    te('000000000205', userId, TEMPLATE_IDS.lowerQuad, EXERCISE_IDS.standingCalfRaise, 5, 4, 10, 15, 0, 1, 75),
    te('000000000206', userId, TEMPLATE_IDS.lowerQuad, EXERCISE_IDS.hangingLegRaise, 6, 3, 12, 15, 1, 1, 75),

    // Hari 3 — Push (Hypertrophy)
    te('000000000301', userId, TEMPLATE_IDS.push, EXERCISE_IDS.flatDbPress, 1, 3, 8, 10, 1, 2, 150),
    te('000000000302', userId, TEMPLATE_IDS.push, EXERCISE_IDS.inclineSmithPress, 2, 3, 10, 12, 1, 1, 120),
    te('000000000303', userId, TEMPLATE_IDS.push, EXERCISE_IDS.pecDeckFly, 3, 3, 12, 15, 0, 1, 90),
    te('000000000304', userId, TEMPLATE_IDS.push, EXERCISE_IDS.dbLateralRaise, 4, 4, 12, 15, 0, 1, 75),
    te('000000000305', userId, TEMPLATE_IDS.push, EXERCISE_IDS.overheadCableTriceps, 5, 3, 10, 12, 0, 1, 90),
    te('000000000306', userId, TEMPLATE_IDS.push, EXERCISE_IDS.ropePushdown, 6, 3, 10, 12, 0, 1, 90),

    // Hari 4 — Pull (Hypertrophy)
    te('000000000401', userId, TEMPLATE_IDS.pull, EXERCISE_IDS.seatedCableRowWide, 1, 3, 8, 10, 1, 2, 120),
    te('000000000402', userId, TEMPLATE_IDS.pull, EXERCISE_IDS.neutralGripLatPulldown, 2, 3, 10, 12, 1, 1, 120),
    te('000000000403', userId, TEMPLATE_IDS.pull, EXERCISE_IDS.straightArmPulldown, 3, 3, 12, 15, 0, 1, 90),
    te('000000000404', userId, TEMPLATE_IDS.pull, EXERCISE_IDS.reversePecDeck, 4, 4, 12, 15, 0, 1, 75),
    te('000000000405', userId, TEMPLATE_IDS.pull, EXERCISE_IDS.preacherCurl, 5, 3, 10, 12, 0, 1, 90),
    te('000000000406', userId, TEMPLATE_IDS.pull, EXERCISE_IDS.hammerCurl, 6, 3, 10, 12, 0, 1, 90),

    // Hari 5 — Legs (Posterior Bias)
    te('000000000501', userId, TEMPLATE_IDS.legsPosterior, EXERCISE_IDS.barbellRdl, 1, 3, 6, 8, 1, 2, 180),
    te('000000000502', userId, TEMPLATE_IDS.legsPosterior, EXERCISE_IDS.legPressHighFoot, 2, 3, 10, 12, 1, 2, 120),
    te('000000000503', userId, TEMPLATE_IDS.legsPosterior, EXERCISE_IDS.lyingLegCurl, 3, 3, 10, 12, 0, 1, 90),
    te('000000000504', userId, TEMPLATE_IDS.legsPosterior, EXERCISE_IDS.legExtension, 4, 3, 12, 15, 0, 1, 90),
    te('000000000505', userId, TEMPLATE_IDS.legsPosterior, EXERCISE_IDS.seatedCalfRaise, 5, 4, 12, 15, 0, 1, 75),
    te('000000000506', userId, TEMPLATE_IDS.legsPosterior, EXERCISE_IDS.cableCrunch, 6, 3, 12, 15, 1, 1, 75),

    // Hari 6 Opsional — Active Recovery + Core & Weak Point
    te('000000000601', userId, TEMPLATE_IDS.activeRecovery, EXERCISE_IDS.cableLateralRaise, 1, 3, 15, 20, 1, 2, 60),
    te('000000000602', userId, TEMPLATE_IDS.activeRecovery, EXERCISE_IDS.cableFacePull, 2, 3, 15, 20, 1, 2, 60),
    te('000000000603', userId, TEMPLATE_IDS.activeRecovery, EXERCISE_IDS.abWheelRollout, 3, 3, 10, 15, 1, 2, 75),
  ];
}
