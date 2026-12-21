import type {
  DoubleProgressionNudge,
  Exercise,
  RepZoneRow,
  TemplateExercise,
  WorkoutSession,
  WorkoutSet,
} from '../types/domain';

export function calculateEpley1RM(weightKg: number, reps: number): number {
  if (weightKg <= 0 || reps <= 0) return 0;
  if (reps === 1) return Number(weightKg.toFixed(1));
  const clampedReps = Math.min(reps, 15);
  return Number((weightKg * (1 + clampedReps / 30)).toFixed(1));
}

export function buildRepZoneTable(est1RM: number): RepZoneRow[] {
  const targets = [5, 8, 10, 12, 15];
  if (est1RM <= 0) {
    return targets.map((reps) => ({ reps, estimatedWeightKg: 0, percentage: 0 }));
  }
  return targets.map((reps) => {
    const raw = est1RM / (1 + reps / 30);
    const rounded = Math.round(raw * 2) / 2;
    const pct = Math.round((raw / est1RM) * 100);
    return {
      reps,
      estimatedWeightKg: rounded,
      percentage: pct,
    };
  });
}

function getSuggestedIncrementKg(equipment: string): number {
  const eq = equipment.toLowerCase();
  if (eq.includes('dumbbell')) return 2;
  if (eq.includes('bodyweight')) return 2.5;
  return 2.5;
}

export function getLastSessionWorkingSetsForExercise(
  exerciseId: string,
  completedSessions: WorkoutSession[],
  allSets: WorkoutSet[],
): WorkoutSet[] {
  const sortedSessions = [...completedSessions]
    .filter((s) => s.status === 'completed' && !s.isDeload && s.deletedAt === null)
    .sort((a, b) => (b.completedAt ?? b.startedAt).localeCompare(a.completedAt ?? a.startedAt));

  for (const sess of sortedSessions) {
    const matching = allSets
      .filter(
        (st) =>
          st.sessionId === sess.id &&
          st.exerciseId === exerciseId &&
          st.deletedAt === null &&
          st.isCompleted &&
          st.setType === 'working',
      )
      .sort((a, b) => a.setOrder - b.setOrder);
    if (matching.length > 0) {
      return matching;
    }
  }
  return [];
}

export function computeDoubleProgressionNudge(
  exercise: Exercise,
  target: Pick<TemplateExercise, 'repMin' | 'repMax' | 'targetRirMin' | 'targetSets'>,
  lastWorkingSets: WorkoutSet[],
): DoubleProgressionNudge {
  if (lastWorkingSets.length === 0) {
    return {
      status: 'first_session',
      headline: 'Sesi Pertama',
      detail: `Pilih beban yang menyisakan ${target.targetRirMin}–${target.targetRirMin + 1} rep (RIR) di akhir set (${target.repMin}–${target.repMax} rep).`,
      suggestedWeightKg: null,
      lastWeightKg: null,
      lastSessionSummary: null,
    };
  }

  const weights = lastWorkingSets.map((s) => s.weightKg);
  const topWeight = Math.max(...weights);
  const uniformWeight = weights.every((w) => w === weights[0]);
  const rirs = lastWorkingSets.map((s) => s.rir).filter((r): r is number => r !== null);
  const minRir = rirs.length > 0 ? Math.min(...rirs) : null;

  const lastSummary = uniformWeight
    ? `${lastWorkingSets.length}×[${lastWorkingSets.map((s) => s.reps).join('/')}] @ ${topWeight} kg${minRir !== null ? ` (min RIR ${minRir})` : ''}`
    : `${lastWorkingSets.map((s) => `${s.weightKg}×${s.reps}`).join(', ')}${minRir !== null ? ` (min RIR ${minRir})` : ''}`;

  const allHitMax = lastWorkingSets.every((s) => s.reps >= target.repMax);
  const allHitMin = lastWorkingSets.every((s) => s.reps >= target.repMin);
  const hasFullSets = lastWorkingSets.length >= Math.max(1, target.targetSets);
  const rirSafe =
    minRir === null ||
    (exercise.category === 'compound' ? minRir >= target.targetRirMin : minRir >= 0);

  if (allHitMax && hasFullSets && rirSafe) {
    const inc = getSuggestedIncrementKg(exercise.equipment);
    const nextWeight = Number((topWeight + inc).toFixed(1));
    const unitNote =
      exercise.equipment.toLowerCase().includes('dumbbell')
        ? '+1–2 kg per dumbbell'
        : `+${inc} kg`;
    return {
      status: 'increase_weight',
      headline: `Siap Naik ke ${nextWeight} kg`,
      detail: `Semua ${lastWorkingSets.length} set sesi lalu tembus ${target.repMax} rep dengan form rapi. Naikkan beban (${unitNote}) dan bangun lagi dari ${target.repMin} rep.`,
      suggestedWeightKg: nextWeight,
      lastWeightKg: topWeight,
      lastSessionSummary: lastSummary,
    };
  }

  if (!allHitMin || (allHitMax && !rirSafe) || (exercise.category === 'compound' && !rirSafe)) {
    return {
      status: 'hold_or_evaluate',
      headline: `Evaluasi / Tahan di ${topWeight} kg`,
      detail: !rirSafe
        ? `RIR sesi lalu lebih rendah dari target (${target.targetRirMin}+). Tahan di ${topWeight} kg hingga kecepatan & kontrol set lebih rapi.`
        : `Ada set yang jatuh di bawah ${target.repMin} rep. Pertahankan ${topWeight} kg (atau turunkan 5–10% jika kelelahan menumpuk) hingga stabil minimal ${target.repMin} rep.`,
      suggestedWeightKg: topWeight,
      lastWeightKg: topWeight,
      lastSessionSummary: lastSummary,
    };
  }

  return {
    status: 'add_reps',
    headline: `Pertahankan ${topWeight} kg — Tambah Rep`,
    detail: hasFullSets
      ? `Semua set sudah masuk rentang ${target.repMin}–${target.repMax}. Pertahankan ${topWeight} kg dan kejar hingga seluruh set menyentuh ${target.repMax} rep.`
      : `Selesaikan seluruh ${target.targetSets} set di beban ${topWeight} kg sebelum menaikkan beban.`,
    suggestedWeightKg: topWeight,
    lastWeightKg: topWeight,
    lastSessionSummary: lastSummary,
  };
}

export interface ExercisePRStats {
  maxWeightKg: number;
  bestEst1RM: number;
  bestSetVolumeKg: number;
  history: { date: string; est1RM: number; maxWeight: number }[];
}

export function computeExercisePRs(
  exerciseId: string,
  sessions: WorkoutSession[],
  sets: WorkoutSet[],
): ExercisePRStats {
  const sessionMap = new Map<string, WorkoutSession>();
  for (const s of sessions) {
    if (s.status === 'completed' && s.deletedAt === null) {
      sessionMap.set(s.id, s);
    }
  }

  const relevantSets = sets.filter(
    (st) =>
      st.exerciseId === exerciseId &&
      st.deletedAt === null &&
      st.isCompleted &&
      st.setType === 'working' &&
      sessionMap.has(st.sessionId),
  );

  let maxWeightKg = 0;
  let bestEst1RM = 0;
  let bestSetVolumeKg = 0;
  const bySession = new Map<string, { sortTs: string; date: string; est1RM: number; maxWeight: number }>();

  for (const st of relevantSets) {
    const sess = sessionMap.get(st.sessionId)!;
    const est = calculateEpley1RM(st.weightKg, st.reps);
    const vol = Number((st.weightKg * st.reps).toFixed(1));

    if (st.weightKg > maxWeightKg) maxWeightKg = st.weightKg;
    if (est > bestEst1RM) bestEst1RM = est;
    if (vol > bestSetVolumeKg) bestSetVolumeKg = vol;

    const sortTs = sess.completedAt ?? sess.startedAt;
    const d = new Date(sortTs);
    const dateKey = Number.isFinite(d.getTime())
      ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
      : sortTs.slice(0, 10);
    const current = bySession.get(sess.id);
    if (!current) {
      bySession.set(sess.id, { sortTs, date: dateKey, est1RM: est, maxWeight: st.weightKg });
    } else {
      current.est1RM = Math.max(current.est1RM, est);
      current.maxWeight = Math.max(current.maxWeight, st.weightKg);
    }
  }

  const history = Array.from(bySession.values())
    .sort((a, b) => a.sortTs.localeCompare(b.sortTs))
    .map(({ date, est1RM, maxWeight }) => ({ date, est1RM, maxWeight }));
  return { maxWeightKg, bestEst1RM, bestSetVolumeKg, history };
}
