import { getMuscleLabel } from '../data/seedExercises';
import type {
  Exercise,
  GoalType,
  MuscleGroup,
  MuscleVolumeSummary,
  PlateBreakdown,
  SexType,
  TemplateExercise,
  WorkoutSession,
  WorkoutSet,
  WorkoutTemplate,
} from '../types/domain';

export interface NutritionCalcInput {
  weightKg: number;
  heightCm: number;
  age: number;
  sex: SexType;
  activityMultiplier: number;
  bodyFatPct: number | null;
  goal: GoalType;
}

export interface NutritionCalcResult {
  formulaUsed: 'Mifflin-St Jeor' | 'Katch-McArdle';
  bmr: number;
  tdee: number;
  targetCalories: number;
  proteinMinG: number;
  proteinMaxG: number;
  proteinTargetG: number;
  fatTargetG: number;
  carbsTargetG: number;
}

export function calculateRecompNutrition(input: NutritionCalcInput): NutritionCalcResult {
  const weightKg = Math.max(30, Math.min(300, Number(input.weightKg) || 70));
  const heightCm = Math.max(100, Math.min(250, Number(input.heightCm) || 165));
  const age = Math.max(14, Math.min(100, Number(input.age) || 26));
  const activity = Math.max(1.1, Math.min(2.4, Number(input.activityMultiplier) || 1.55));

  let bmr = 0;
  let formulaUsed: 'Mifflin-St Jeor' | 'Katch-McArdle' = 'Mifflin-St Jeor';

  if (input.bodyFatPct !== null && input.bodyFatPct > 3 && input.bodyFatPct < 60) {
    const leanMassKg = weightKg * (1 - input.bodyFatPct / 100);
    bmr = 370 + 21.6 * leanMassKg;
    formulaUsed = 'Katch-McArdle';
  } else {
    const sexOffset = input.sex === 'male' ? 5 : -161;
    bmr = 10 * weightKg + 6.25 * heightCm - 5 * age + sexOffset;
  }

  const tdee = Math.round(bmr * activity);
  const deltaByGoal: Record<GoalType, number> = {
    recomp: -225,
    cut: -450,
    lean_bulk: 225,
  };

  const targetCalories = Math.max(1200, Math.round((tdee + deltaByGoal[input.goal]) / 10) * 10);
  const proteinMinG = Math.round(weightKg * 1.9);
  const proteinMaxG = Math.round(weightKg * 2.2);
  let proteinTargetG = Math.round(weightKg * 2.05);
  let fatTargetG = Math.round(weightKg * 0.8);

  // Jaga agar makro tidak melebihi targetCalories pada kalori lantai 1200 kkal
  if (proteinTargetG * 4 + fatTargetG * 9 > targetCalories) {
    const maxProteinCals = Math.floor(targetCalories * 0.55);
    proteinTargetG = Math.min(proteinTargetG, Math.floor(maxProteinCals / 4));
    const remainingForFat = Math.max(0, targetCalories - proteinTargetG * 4);
    fatTargetG = Math.min(fatTargetG, Math.floor((remainingForFat * 0.45) / 9));
  }

  const remainingCals = Math.max(0, targetCalories - proteinTargetG * 4 - fatTargetG * 9);
  const carbsTargetG = Math.round(remainingCals / 4);

  return {
    formulaUsed,
    bmr: Math.round(bmr),
    tdee,
    targetCalories,
    proteinMinG,
    proteinMaxG,
    proteinTargetG,
    fatTargetG,
    carbsTargetG,
  };
}

export function calculatePlatesPerSide(
  targetWeightKg: number,
  barWeightKg: number,
  availablePlates: number[],
): PlateBreakdown {
  if (targetWeightKg <= barWeightKg || availablePlates.length === 0) {
    return {
      perSide: [],
      achievedTotalKg: barWeightKg,
      remainderKg: 0,
    };
  }

  const sortedPlates = [...availablePlates].filter((p) => p > 0).sort((a, b) => b - a);
  let remainingPerSide = (targetWeightKg - barWeightKg) / 2;
  const perSide: { weight: number; count: number }[] = [];

  for (const plate of sortedPlates) {
    if (remainingPerSide + 1e-6 >= plate) {
      const count = Math.floor((remainingPerSide + 1e-6) / plate);
      if (count > 0) {
        perSide.push({ weight: plate, count });
        remainingPerSide = Number((remainingPerSide - count * plate).toFixed(4));
      }
    }
  }

  const loadedPerSide = perSide.reduce((acc, item) => acc + item.weight * item.count, 0);
  const achievedTotalKg = Number((barWeightKg + loadedPerSide * 2).toFixed(2));
  const remainderKg = Number(Math.max(0, targetWeightKg - achievedTotalKg).toFixed(2));

  return { perSide, achievedTotalKg, remainderKg };
}

function classifyVolumeZone(sets: number): 'under' | 'optimal' | 'high' {
  if (sets < 10) return 'under';
  if (sets <= 20) return 'optimal';
  return 'high';
}

function aggregateMuscleSets(
  items: { exerciseId: string; sets: number }[],
  exerciseMap: Map<string, Exercise>,
): MuscleVolumeSummary[] {
  const totals = new Map<MuscleGroup, number>();

  for (const { exerciseId, sets } of items) {
    const ex = exerciseMap.get(exerciseId);
    if (!ex || sets <= 0) continue;

    for (const m of ex.primaryMuscles) {
      totals.set(m, (totals.get(m) ?? 0) + sets);
    }
    for (const m of ex.secondaryMuscles) {
      totals.set(m, (totals.get(m) ?? 0) + sets * 0.5);
    }
  }

  return Array.from(totals.entries())
    .map(([muscle, rawSets]) => {
      const sets = Number(rawSets.toFixed(1));
      return {
        muscle,
        label: getMuscleLabel(muscle),
        sets,
        zone: classifyVolumeZone(sets),
      };
    })
    .sort((a, b) => b.sets - a.sets);
}

export function calculateWeeklyMuscleVolume(
  sessions: WorkoutSession[],
  sets: WorkoutSet[],
  exercises: Exercise[],
  days = 7,
  nowDate = new Date(),
): MuscleVolumeSummary[] {
  const cutoffMs = nowDate.getTime() - days * 24 * 60 * 60 * 1000;
  const recentSessionIds = new Set(
    sessions
      .filter((s) => {
        if (s.status !== 'completed' || s.deletedAt !== null) return false;
        const ts = new Date(s.completedAt ?? s.startedAt).getTime();
        return ts >= cutoffMs && ts <= nowDate.getTime() + 60_000;
      })
      .map((s) => s.id),
  );

  const countByExercise = new Map<string, number>();
  for (const st of sets) {
    if (
      st.deletedAt === null &&
      st.isCompleted &&
      st.setType === 'working' &&
      recentSessionIds.has(st.sessionId)
    ) {
      countByExercise.set(st.exerciseId, (countByExercise.get(st.exerciseId) ?? 0) + 1);
    }
  }

  const exerciseMap = new Map(exercises.map((e) => [e.id, e]));
  return aggregateMuscleSets(
    Array.from(countByExercise.entries()).map(([exerciseId, setCount]) => ({
      exerciseId,
      sets: setCount,
    })),
    exerciseMap,
  );
}

export function calculateTemplateRotationVolume(
  templates: WorkoutTemplate[],
  templateExercises: TemplateExercise[],
  exercises: Exercise[],
  includeOptional = false,
): MuscleVolumeSummary[] {
  const activeTplIds = new Set(
    templates
      .filter((t) => t.deletedAt === null && (includeOptional || !t.isOptional))
      .map((t) => t.id),
  );
  const exerciseMap = new Map(exercises.map((e) => [e.id, e]));
  const items = templateExercises
    .filter((te) => te.deletedAt === null && activeTplIds.has(te.templateId))
    .map((te) => ({ exerciseId: te.exerciseId, sets: te.targetSets }));

  return aggregateMuscleSets(items, exerciseMap);
}
