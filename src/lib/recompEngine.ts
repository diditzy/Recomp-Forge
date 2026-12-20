import { getLocalDateString } from './date';
import { calculateEpley1RM } from './progression';
import type {
  BodyMetric,
  Exercise,
  RecompEvaluation,
  RecompTip,
  UserProfile,
  WorkoutSession,
  WorkoutSet,
} from '../types/domain';

export interface WeightPointWithAvg {
  date: string;
  weightKg: number | null;
  avg7dKg: number | null;
  waistCm: number | null;
}

function dateDiffDays(laterYmd: string, earlierYmd: string): number {
  const a = new Date(laterYmd + 'T00:00:00Z').getTime();
  const b = new Date(earlierYmd + 'T00:00:00Z').getTime();
  return Math.round((a - b) / 86_400_000);
}

export function calculate7DayMovingAverage(metrics: BodyMetric[]): WeightPointWithAvg[] {
  const sorted = [...metrics]
    .filter((m) => m.deletedAt === null)
    .sort((a, b) => a.recordedDate.localeCompare(b.recordedDate));

  return sorted.map((item, idx) => {
    const windowWeights: number[] = [];
    for (let j = idx; j >= 0; j--) {
      const candidate = sorted[j];
      const diffDays = dateDiffDays(item.recordedDate, candidate.recordedDate);
      if (diffDays > 6) break;
      if (candidate.weightKg !== null) {
        windowWeights.push(candidate.weightKg);
      }
    }
    const avg7dKg =
      windowWeights.length > 0
        ? Number((windowWeights.reduce((a, b) => a + b, 0) / windowWeights.length).toFixed(2))
        : null;

    return {
      date: item.recordedDate,
      weightKg: item.weightKg,
      avg7dKg,
      waistCm: item.waistCm,
    };
  });
}

/** Hitung rata-rata perubahan persen Est. 1RM per gerakan compound yang sama di periode baseline vs terbaru */
function computePairedCompoundDeltaPct(
  sessions: WorkoutSession[],
  sets: WorkoutSet[],
  exercises: Exercise[],
  nowMs: number,
): number | null {
  const compoundIds = new Set(
    exercises.filter((e) => e.category === 'compound' && e.deletedAt === null).map((e) => e.id),
  );

  const completedNonDeload = sessions
    .filter((s) => s.status === 'completed' && !s.isDeload && s.deletedAt === null)
    .sort((a, b) => (a.completedAt ?? a.startedAt).localeCompare(b.completedAt ?? b.startedAt));

  if (completedNonDeload.length < 2) return null;

  const ms14 = 14 * 86_400_000;
  const exSeries = new Map<string, { dateMs: number; best1RM: number }[]>();

  for (const sess of completedNonDeload) {
    const sessSets = sets.filter(
      (st) =>
        st.sessionId === sess.id &&
        st.deletedAt === null &&
        st.isCompleted &&
        st.setType === 'working' &&
        compoundIds.has(st.exerciseId) &&
        st.weightKg > 0,
    );
    const bestByEx = new Map<string, number>();
    for (const st of sessSets) {
      const est = calculateEpley1RM(st.weightKg, st.reps);
      bestByEx.set(st.exerciseId, Math.max(bestByEx.get(st.exerciseId) ?? 0, est));
    }
    const dateMs = new Date(sess.completedAt ?? sess.startedAt).getTime();
    for (const [exId, best1RM] of bestByEx.entries()) {
      const arr = exSeries.get(exId) ?? [];
      arr.push({ dateMs, best1RM });
      exSeries.set(exId, arr);
    }
  }

  const pctDeltas: number[] = [];
  for (const pts of exSeries.values()) {
    if (pts.length < 2) continue;
    const recent = pts.filter((p) => nowMs - p.dateMs <= ms14 && nowMs >= p.dateMs - 60_000);
    const older = pts.filter((p) => nowMs - p.dateMs > ms14 && nowMs - p.dateMs <= ms14 * 2);

    const baselinePts = older.length > 0 ? older : [pts[0]];
    const currentPts = recent.length > 0 ? recent : [pts[pts.length - 1]];
    if (baselinePts[0] === currentPts[0] && baselinePts.length === 1 && currentPts.length === 1) {
      continue;
    }

    const avgBase = baselinePts.reduce((a, b) => a + b.best1RM, 0) / baselinePts.length;
    const avgCurr = currentPts.reduce((a, b) => a + b.best1RM, 0) / currentPts.length;
    if (avgBase > 0) {
      pctDeltas.push(((avgCurr - avgBase) / avgBase) * 100);
    }
  }

  if (pctDeltas.length === 0) return null;
  const mean = pctDeltas.reduce((a, b) => a + b, 0) / pctDeltas.length;
  return Number(mean.toFixed(1));
}

export function getEffectiveTargetSets(baseSets: number, isDeload: boolean): number {
  if (!isDeload) return baseSets;
  return Math.max(2, Math.floor(baseSets * 0.55));
}

export function detectDeloadNeed(
  sessions: WorkoutSession[],
  sets: WorkoutSet[],
  exercises: Exercise[],
  profile: UserProfile,
  nowDate = new Date(),
): { needed: boolean; reason: string | null } {
  const completed = sessions
    .filter((s) => s.status === 'completed' && s.deletedAt === null)
    .sort((a, b) => (b.completedAt ?? b.startedAt).localeCompare(a.completedAt ?? a.startedAt));

  if (completed.length < 4) {
    return { needed: false, reason: null };
  }

  // 1. Cek konsistensi latihan aktif sejak deload terakhir (minimal 4 sesi dalam 14 hari terakhir)
  const ms14 = 14 * 86_400_000;
  const recentActiveCount = completed.filter(
    (s) => nowDate.getTime() - new Date(s.completedAt ?? s.startedAt).getTime() <= ms14,
  ).length;
  const lastDeloadSession = completed.find((s) => s.isDeload);
  const referenceIso = profile.lastDeloadAt ?? lastDeloadSession?.completedAt ?? completed[completed.length - 1].startedAt;
  const weeksSinceDeload =
    (nowDate.getTime() - new Date(referenceIso).getTime()) / (7 * 24 * 60 * 60 * 1000);

  if (
    !profile.isDeloadActive &&
    weeksSinceDeload >= profile.deloadIntervalWeeks &&
    completed.length >= profile.deloadIntervalWeeks * 3 &&
    recentActiveCount >= 4
  ) {
    return {
      needed: true,
      reason: `Anda sudah berlatih ~${Math.floor(weeksSinceDeload)} minggu berturut-turut sejak deload terakhir. Pertimbangkan 1 minggu deload (kurangi set ~40–50%).`,
    };
  }

  // 2. Cek penurunan performa > 5% pada gerakan compound di 2 sesi non-deload berturut-turut
  const compoundIds = new Set(
    exercises.filter((e) => e.category === 'compound' && e.deletedAt === null).map((e) => e.id),
  );
  const historyByEx = new Map<string, number[]>();

  for (const sess of [...completed].reverse()) {
    if (sess.isDeload) continue;
    const sessSets = sets.filter(
      (st) =>
        st.sessionId === sess.id &&
        st.deletedAt === null &&
        st.isCompleted &&
        st.setType === 'working' &&
        compoundIds.has(st.exerciseId) &&
        st.weightKg > 0,
    );
    const maxByEx = new Map<string, number>();
    for (const st of sessSets) {
      const est = calculateEpley1RM(st.weightKg, st.reps);
      maxByEx.set(st.exerciseId, Math.max(maxByEx.get(st.exerciseId) ?? 0, est));
    }
    for (const [exId, best] of maxByEx.entries()) {
      const arr = historyByEx.get(exId) ?? [];
      arr.push(best);
      historyByEx.set(exId, arr);
    }
  }

  let decliningCompounds = 0;
  for (const vals of historyByEx.values()) {
    if (vals.length >= 3) {
      const baseline = Math.max(...vals.slice(0, -2));
      const prev1 = vals[vals.length - 2];
      const latest = vals[vals.length - 1];
      if (baseline > 0 && prev1 < baseline * 0.95 && latest < baseline * 0.95) {
        decliningCompounds += 1;
      }
    }
  }

  if (!profile.isDeloadActive && decliningCompounds >= 2) {
    return {
      needed: true,
      reason: `Performa estimasi 1RM di ${decliningCompounds} gerakan compound turun >5% selama 2 sesi terakhir. Aktifkan Mode Deload untuk pemulihan.`,
    };
  }

  return { needed: false, reason: null };
}

export function evaluateRecompStatus(
  metrics: BodyMetric[],
  sessions: WorkoutSession[],
  sets: WorkoutSet[],
  exercises: Exercise[],
  profile: UserProfile,
  nowDate = new Date(),
): RecompEvaluation {
  const activeMetrics = metrics
    .filter((m) => m.deletedAt === null)
    .sort((a, b) => a.recordedDate.localeCompare(b.recordedDate));

  const todayYmd = getLocalDateString(nowDate);
  const nowMs = nowDate.getTime();

  const last7Weights = activeMetrics.filter((m) => {
    if (m.weightKg === null) return false;
    const diff = dateDiffDays(todayYmd, m.recordedDate);
    return diff >= 0 && diff <= 6;
  });
  const prev7Weights = activeMetrics.filter((m) => {
    if (m.weightKg === null) return false;
    const diff = dateDiffDays(todayYmd, m.recordedDate);
    return diff >= 7 && diff <= 13;
  });

  const weight7dCurrent =
    last7Weights.length > 0
      ? Number(
          (last7Weights.reduce((a, b) => a + (b.weightKg ?? 0), 0) / last7Weights.length).toFixed(2),
        )
      : null;

  const weight7dPrev =
    prev7Weights.length > 0
      ? Number(
          (prev7Weights.reduce((a, b) => a + (b.weightKg ?? 0), 0) / prev7Weights.length).toFixed(2),
        )
      : null;

  const weight7dDelta =
    weight7dCurrent !== null && weight7dPrev !== null
      ? Number((weight7dCurrent - weight7dPrev).toFixed(2))
      : null;

  // Lingkar perut terbaru vs baseline 10-28 hari sebelumnya (fallback ke entri terdekat)
  const waistEntries = activeMetrics.filter(
    (m) => m.waistCm !== null && dateDiffDays(todayYmd, m.recordedDate) >= 0,
  );
  let waistDelta: number | null = null;
  if (waistEntries.length >= 2) {
    const latestWaist = waistEntries[waistEntries.length - 1];
    const olderCandidates = waistEntries.filter((w) => {
      const gap = dateDiffDays(latestWaist.recordedDate, w.recordedDate);
      return gap >= 7 && gap <= 28;
    });
    const baselineWaist = olderCandidates[0] ?? waistEntries[waistEntries.length - 2];
    if (baselineWaist && baselineWaist.id !== latestWaist.id) {
      waistDelta = Number(((latestWaist.waistCm ?? 0) - (baselineWaist.waistCm ?? 0)).toFixed(1));
    }
  }

  const compound1RmDeltaPct = computePairedCompoundDeltaPct(sessions, sets, exercises, nowMs);

  // Kumpulkan tips sekunder (protein, tidur, deload) agar tetap tampil bahkan saat baseline
  const secondaryTips: RecompTip[] = [];
  const recentProtein = activeMetrics
    .filter((m) => {
      const diff = dateDiffDays(todayYmd, m.recordedDate);
      return m.proteinLoggedG !== null && diff >= 0 && diff <= 13;
    })
    .map((m) => m.proteinLoggedG!);

  if (recentProtein.length >= 5) {
    const avgProtein = recentProtein.reduce((a, b) => a + b, 0) / recentProtein.length;
    if (avgProtein < profile.weightKg * 1.7) {
      secondaryTips.push({
        id: 'low-protein',
        severity: 'warning',
        title: 'Protein Kurang Optimal',
        message: `Rata-rata protein ${Math.round(avgProtein)} g/hari masih di bawah zona aman recomp (target ${Math.round(profile.weightKg * 1.9)}–${Math.round(profile.weightKg * 2.2)} g/hari). Tambahkan 1 porsi dada ayam/whey/telur.`,
      });
    }
  }

  const recentSleep = activeMetrics
    .filter((m) => {
      const diff = dateDiffDays(todayYmd, m.recordedDate);
      return m.sleepHours !== null && diff >= 0 && diff <= 13;
    })
    .map((m) => m.sleepHours!);

  const deloadCheck = detectDeloadNeed(sessions, sets, exercises, profile, nowDate);
  if (
    deloadCheck.needed ||
    (recentSleep.length >= 5 && recentSleep.reduce((a, b) => a + b, 0) / recentSleep.length < 6.5)
  ) {
    secondaryTips.push({
      id: 'fatigue-sleep',
      severity: 'warning',
      title: 'Waspada Fatigue / Pemulihan',
      message:
        deloadCheck.reason ??
        'Rata-rata tidur di bawah 6,5 jam. Kurang tidur saat defisit tipis langsung menghambat retensi otot — usahakan tidur minimal 7 jam.',
    });
  }

  const spanDays =
    activeMetrics.length >= 2
      ? dateDiffDays(
          activeMetrics[activeMetrics.length - 1].recordedDate,
          activeMetrics[0].recordedDate,
        )
      : 0;

  if (spanDays < 10 || weight7dDelta === null) {
    return {
      statusLabel: 'Mengumpulkan Baseline Data',
      statusTone: 'baseline',
      summary:
        'Terus catat berat badan pagi (minimal 3–4x/minggu), lingkar perut tiap 1–2 minggu, dan selesaikan sesi gym agar analisis recomp 14 hari aktif.',
      weight7dCurrent,
      weight7dDelta,
      waistDelta,
      compound1RmDeltaPct,
      tips: [
        {
          id: 'baseline-1',
          severity: 'info',
          title: 'Fokus Konsistensi Awal',
          message: `Jaga asupan di sekitar ${profile.calorieTarget} kkal dengan protein ${profile.proteinTargetG} g/hari serta target 8.000–10.000 langkah harian.`,
        },
        ...secondaryTips,
      ],
    };
  }

  const strengthStableOrUp = compound1RmDeltaPct === null || compound1RmDeltaPct >= -1.5;
  const waistImproved = waistDelta !== null && waistDelta <= -0.3;

  if (weight7dDelta < -0.6 && compound1RmDeltaPct !== null && compound1RmDeltaPct < -2) {
    return {
      statusLabel: 'Defisit Terlalu Dalam',
      statusTone: 'warning',
      summary: 'Kecepatan turun BB berisiko menggerus massa otot.',
      weight7dCurrent,
      weight7dDelta,
      waistDelta,
      compound1RmDeltaPct,
      tips: [
        {
          id: 'deficit-too-deep',
          severity: 'danger',
          title: 'Defisit Terlalu Dalam',
          message:
            'Penurunan BB terlalu cepat (>0,6 kg/minggu) disertai penurunan kekuatan compound. Tambah +150–200 kkal/hari (prioritaskan karbo sekitar waktu latihan).',
        },
        ...secondaryTips,
      ],
    };
  }

  if (weight7dDelta > 0.3 && waistDelta !== null && waistDelta >= 0.3) {
    return {
      statusLabel: 'Surplus Berlebih',
      statusTone: 'caution',
      summary: 'Kelebihan kalori cenderung masuk ke lemak.',
      weight7dCurrent,
      weight7dDelta,
      waistDelta,
      compound1RmDeltaPct,
      tips: [
        {
          id: 'surplus-excess',
          severity: 'warning',
          title: 'Surplus Berlebih',
          message:
            'BB dan lingkar perut naik bersamaan. Kurangi -150–200 kkal/hari atau tambah 1 sesi incline walk + 1.500 langkah harian.',
        },
        ...secondaryTips,
      ],
    };
  }

  if (
    weight7dDelta >= -0.55 &&
    weight7dDelta <= 0.2 &&
    (waistImproved || (waistDelta === null && strengthStableOrUp)) &&
    strengthStableOrUp
  ) {
    return {
      statusLabel: 'Recomp Berjalan Ideal',
      statusTone: 'ideal',
      summary: 'Tren BB, lingkar perut, dan kekuatan berada di jalur recomp terbaik.',
      weight7dCurrent,
      weight7dDelta,
      waistDelta,
      compound1RmDeltaPct,
      tips: [
        {
          id: 'recomp-ideal',
          severity: 'positive',
          title: 'Recomp Berjalan Ideal',
          message:
            'Komposisi tubuh membaik (BB stabil/turun terkendali, lingkar perut menyusut, kekuatan terjaga atau naik). Pertahankan kalori & protein saat ini serta kejar double progression.',
        },
        ...secondaryTips,
      ],
    };
  }

  if (spanDays < 21) {
    return {
      statusLabel: 'Evaluasi Awal (14 Hari)',
      statusTone: 'baseline',
      summary: 'Data 14 hari sudah terkumpul; pantau hingga minggu ke-3 sebelum mengubah kalori.',
      weight7dCurrent,
      weight7dDelta,
      waistDelta,
      compound1RmDeltaPct,
      tips: [
        {
          id: 'early-eval',
          severity: 'info',
          title: 'Pertahankan Konsistensi 1 Minggu Lagi',
          message:
            'Fluktuasi air masih bisa memengaruhi rata-rata 2 minggu awal. Jaga target protein dan latihan sebelum memangkas/menambah kalori.',
        },
        ...secondaryTips,
      ],
    };
  }

  return {
    statusLabel: 'Plateau Ringan',
    statusTone: 'caution',
    summary: 'BB dan lingkar perut relatif datar selama ≥ 3 minggu.',
    weight7dCurrent,
    weight7dDelta,
    waistDelta,
    compound1RmDeltaPct,
    tips: [
      {
        id: 'plateau-mild',
        severity: 'info',
        title: 'Plateau Ringan / Adaptasi',
        message:
          'Tubuh mulai beradaptasi dengan asupan saat ini. Turunkan -100–150 kkal/hari atau naikkan target NEAT +1.500 langkah/hari.',
      },
      ...secondaryTips,
    ],
  };
}
