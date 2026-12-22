import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  Database,
  Flame,
  Footprints,
  History,
  Info,
  LineChart as LineChartIcon,
  Moon,
  Ruler,
  Scale,
  Trash2,
  TrendingUp,
  Trophy,
  Utensils,
} from 'lucide-react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { EXERCISE_IDS } from '../../data/seedExercises';
import {
  loadDemoData3Weeks,
  saveBodyMetric,
  softDeleteSession,
} from '../../db/repository';
import { calculateWeeklyMuscleVolume } from '../../lib/calculators';
import { getLocalDateOffset, toLocalDateStringFromIso } from '../../lib/date';
import { useTodayDate } from '../../hooks/useTodayDate';
import { computeExercisePRs } from '../../lib/progression';
import {
  calculate7DayMovingAverage,
  evaluateRecompStatus,
} from '../../lib/recompEngine';
import type {
  BodyMetric,
  Exercise,
  MuscleGroup,
  SessionPhoto,
  UserProfile,
  WorkoutSession,
  WorkoutSet,
} from '../../types/domain';
import { softDeleteSessionPhoto } from '../../db/repository';
import { MuscleMapSvg } from '../muscle/MuscleMapSvg';
import { PhotoLightbox } from '../photos/PhotoLightbox';

interface ProgressPageProps {
  profile: UserProfile;
  exercises: Exercise[];
  sessions: WorkoutSession[];
  sets: WorkoutSet[];
  bodyMetrics: BodyMetric[];
  sessionPhotos: SessionPhoto[];
}

export function ProgressPage({
  profile,
  exercises,
  sessions,
  sets,
  bodyMetrics,
  sessionPhotos,
}: ProgressPageProps) {
  const [rangeDays, setRangeDays] = useState<14 | 30 | 90>(30);
  const [selected1RMExerciseId, setSelected1RMExerciseId] = useState<string>(
    EXERCISE_IDS.inclineDbPress,
  );
  const [loadingDemo, setLoadingDemo] = useState(false);
  const [confirmDemo, setConfirmDemo] = useState(false);
  const [confirmDeleteSessId, setConfirmDeleteSessId] = useState<string | null>(null);
  const [lightboxPhoto, setLightboxPhoto] = useState<SessionPhoto | null>(null);

  const todayStr = useTodayDate();
  const [logDate, setLogDate] = useState(todayStr);
  const existingForDate = useMemo(
    () => bodyMetrics.find((m) => m.recordedDate === logDate) ?? null,
    [bodyMetrics, logDate],
  );

  const [weightKg, setWeightKg] = useState(String(profile.weightKg));
  const [waistCm, setWaistCm] = useState('');
  const [steps, setSteps] = useState('');
  const [sleepHours, setSleepHours] = useState('');
  const [calories, setCalories] = useState(String(profile.calorieTarget));
  const [protein, setProtein] = useState(String(profile.proteinTargetG));
  const [metricSaved, setMetricSaved] = useState(false);
  const [metricError, setMetricError] = useState<string | null>(null);

  useEffect(() => {
    setWeightKg(
      existingForDate?.weightKg != null
        ? String(existingForDate.weightKg)
        : logDate === todayStr
          ? String(profile.weightKg)
          : '',
    );
    setWaistCm(existingForDate?.waistCm != null ? String(existingForDate.waistCm) : '');
    setSteps(existingForDate?.steps != null ? String(existingForDate.steps) : '');
    setSleepHours(existingForDate?.sleepHours != null ? String(existingForDate.sleepHours) : '');
    setCalories(
      existingForDate?.caloriesLogged != null ? String(existingForDate.caloriesLogged) : '',
    );
    setProtein(
      existingForDate?.proteinLoggedG != null ? String(existingForDate.proteinLoggedG) : '',
    );
  }, [logDate, todayStr, existingForDate?.updatedAt, profile.weightKg]);

  const recompEval = useMemo(
    () => evaluateRecompStatus(bodyMetrics, sessions, sets, exercises, profile),
    [bodyMetrics, sessions, sets, exercises, profile],
  );

  const weightSeries = useMemo(() => {
    const all = calculate7DayMovingAverage(bodyMetrics);
    const cutoffStr = getLocalDateOffset(-rangeDays);
    return all.filter((pt) => pt.date >= cutoffStr);
  }, [bodyMetrics, rangeDays]);

  const compoundExercises = useMemo(
    () => exercises.filter((e) => e.category === 'compound'),
    [exercises],
  );

  const oneRmStats = useMemo(
    () => computeExercisePRs(selected1RMExerciseId, sessions, sets),
    [selected1RMExerciseId, sessions, sets],
  );

  const weeklyVolume = useMemo(
    () => calculateWeeklyMuscleVolume(sessions, sets, exercises, 7),
    [sessions, sets, exercises],
  );

  const weeklyVolumeMap = useMemo(() => {
    const out: Partial<Record<MuscleGroup, number>> = {};
    for (const r of weeklyVolume) {
      out[r.muscle] = r.sets;
    }
    return out;
  }, [weeklyVolume]);

  const [inspectedVolumeMuscle, setInspectedVolumeMuscle] = useState<MuscleGroup | null>(null);

  const completedSessions = useMemo(
    () =>
      sessions
        .filter((s) => s.status === 'completed')
        .sort((a, b) => (b.completedAt ?? b.startedAt).localeCompare(a.completedAt ?? a.startedAt)),
    [sessions],
  );

  const handleSaveMetric = async (e: React.FormEvent) => {
    e.preventDefault();
    setMetricError(null);
    if (
      !weightKg.trim() &&
      !waistCm.trim() &&
      !steps.trim() &&
      !sleepHours.trim() &&
      !calories.trim() &&
      !protein.trim()
    ) {
      setMetricError('Isi minimal satu metrik sebelum menyimpan.');
      return;
    }

    await saveBodyMetric({
      recordedDate: logDate,
      weightKg: weightKg.trim() ? Number(weightKg) : null,
      waistCm: waistCm.trim() ? Number(waistCm) : null,
      steps: steps.trim() ? Math.round(Number(steps)) : null,
      sleepHours: sleepHours.trim() ? Number(sleepHours) : null,
      caloriesLogged: calories.trim() ? Math.round(Number(calories)) : null,
      proteinLoggedG: protein.trim() ? Math.round(Number(protein)) : null,
      notes: existingForDate?.notes ?? null,
    });
    setMetricSaved(true);
    setTimeout(() => setMetricSaved(false), 2500);
  };

  const handleLoadDemo = async () => {
    const hasRealLogs = completedSessions.length > 0 || bodyMetrics.length > 0;
    if (hasRealLogs && !confirmDemo) {
      setConfirmDemo(true);
      return;
    }
    setLoadingDemo(true);
    setConfirmDemo(false);
    try {
      await loadDemoData3Weeks();
    } finally {
      setLoadingDemo(false);
    }
  };

  const toneBadge = {
    ideal: 'border-[#10B981]/45 bg-[#10B981]/12 text-[var(--ink-emerald)]',
    baseline: 'border-[#3B82F6]/45 bg-[#3B82F6]/12 text-[var(--ink-blue)]',
    caution: 'border-[#F59E0B]/45 bg-[#F59E0B]/12 text-[var(--ink-amber)]',
    warning: 'border-[#F43F5E]/45 bg-[#F43F5E]/12 text-[var(--ink-rose)]',
  }[recompEval.statusTone];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#10B981]/15 border border-[#10B981]/35 flex items-center justify-center text-[var(--ink-emerald)] shrink-0 mt-0.5">
            <TrendingUp className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight">Progres &amp; Recomp Tracker</h1>
            <p className="text-sm text-secondary mt-0.5">
              Pantau rata-rata BB 7 hari, lingkar perut, kekuatan Est. 1RM, dan Smart Tips otomatis.
            </p>
          </div>
        </div>

        {bodyMetrics.length === 0 && completedSessions.length === 0 && (
          <button
            type="button"
            onClick={handleLoadDemo}
            disabled={loadingDemo}
            className="min-h-[44px] px-4 rounded-xl elevated-card hover:border-[#3B82F6]/60 text-xs font-bold flex items-center gap-2"
          >
            <Database className="w-4 h-4 text-[var(--ink-blue)]" />
            <span>
              {loadingDemo
                ? 'Memuat...'
                : confirmDemo
                  ? 'Ketuk lagi: Timpa data dgn Demo?'
                  : 'Muat Contoh 3 Minggu'}
            </span>
          </button>
        )}
      </div>

      {/* Recomp Status Card & Smart Tips */}
      <section className="surface-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <h2 className="sr-only">Status Body Recomposition</h2>
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-bold ${toneBadge}`}
            >
              <Flame className="w-3.5 h-3.5" />
              <span>{recompEval.statusLabel}</span>
            </span>
            <p className="text-sm text-secondary pt-1">{recompEval.summary}</p>
          </div>

          <div className="grid grid-cols-3 gap-2 w-full sm:w-auto">
            <div className="elevated-card rounded-xl p-2.5">
              <div className="flex items-center gap-1 text-[11px] text-secondary">
                <Scale className="w-3.5 h-3.5 text-[var(--ink-blue)] shrink-0" />
                <span>BB Avg 7 Hari</span>
              </div>
              <div className="font-mono-num text-sm font-bold mt-0.5">
                {recompEval.weight7dCurrent !== null ? `${recompEval.weight7dCurrent} kg` : '-'}
              </div>
              {recompEval.weight7dDelta !== null && (
                <div className="font-mono-num text-[11px] text-secondary">
                  {recompEval.weight7dDelta >= 0 ? '+' : ''}
                  {recompEval.weight7dDelta} kg
                </div>
              )}
            </div>
            <div className="elevated-card rounded-xl p-2.5">
              <div className="flex items-center gap-1 text-[11px] text-secondary">
                <Ruler className="w-3.5 h-3.5 text-[var(--ink-emerald)] shrink-0" />
                <span>Lingkar Perut</span>
              </div>
              <div className="font-mono-num text-sm font-bold mt-0.5">
                {recompEval.waistDelta !== null
                  ? `${recompEval.waistDelta >= 0 ? '+' : ''}${recompEval.waistDelta} cm`
                  : '-'}
              </div>
              <div className="text-[11px] text-secondary">Delta tren</div>
            </div>
            <div className="elevated-card rounded-xl p-2.5">
              <div className="flex items-center gap-1 text-[11px] text-secondary">
                <Trophy className="w-3.5 h-3.5 text-[var(--ink-amber)] shrink-0" />
                <span>Est. 1RM</span>
              </div>
              <div className="font-mono-num text-sm font-bold mt-0.5">
                {recompEval.compound1RmDeltaPct !== null
                  ? `${recompEval.compound1RmDeltaPct >= 0 ? '+' : ''}${recompEval.compound1RmDeltaPct}%`
                  : '-'}
              </div>
              <div className="text-[11px] text-secondary">Compound</div>
            </div>
          </div>
        </div>

        {/* Tips List */}
        <div className="space-y-2">
          {recompEval.tips.map((tip) => {
            const Icon =
              tip.severity === 'positive'
                ? CheckCircle2
                : tip.severity === 'info'
                  ? Info
                  : AlertCircle;
            const iconColor =
              tip.severity === 'positive'
                ? 'text-[var(--ink-emerald)]'
                : tip.severity === 'info'
                  ? 'text-[var(--ink-blue)]'
                  : tip.severity === 'warning'
                    ? 'text-[var(--ink-amber)]'
                    : 'text-[var(--ink-rose)]';
            return (
              <div key={tip.id} className="elevated-card rounded-xl p-3.5 flex items-start gap-3">
                <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${iconColor}`} />
                <div className="text-xs space-y-0.5">
                  <div className="font-bold text-[var(--ink-primary)]">{tip.title}</div>
                  <p className="text-secondary leading-relaxed">{tip.message}</p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Form Input Metrik Tubuh */}
      <form onSubmit={handleSaveMetric} className="surface-card rounded-2xl p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Scale className="w-4 h-4 text-[var(--ink-blue)]" />
            <h2 className="text-base font-bold">Catat Metrik Tubuh &amp; Nutrisi</h2>
          </div>
          {metricSaved && (
            <span className="text-xs font-semibold text-[var(--ink-emerald)]">
              Tersimpan ke lokal
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
          <div>
            <label htmlFor="metric-date" className="flex items-center gap-1 text-[11px] text-secondary mb-1">
              <Calendar className="w-3 h-3 text-[var(--ink-blue)] shrink-0" />
              <span>Tanggal</span>
            </label>
            <input
              id="metric-date"
              type="date"
              value={logDate}
              onChange={(e) => setLogDate(e.target.value)}
              className="w-full min-h-[44px] px-2.5 rounded-xl elevated-card text-xs font-mono-num"
            />
          </div>
          <div>
            <label htmlFor="metric-weight" className="flex items-center gap-1 text-[11px] text-secondary mb-1">
              <Scale className="w-3 h-3 text-[var(--ink-blue)] shrink-0" />
              <span>BB (kg)</span>
            </label>
            <input
              id="metric-weight"
              type="number"
              step="0.1"
              value={weightKg}
              onChange={(e) => setWeightKg(e.target.value)}
              placeholder="70.0"
              className="w-full min-h-[44px] px-2.5 rounded-xl elevated-card text-sm font-mono-num font-bold"
            />
          </div>
          <div>
            <label htmlFor="metric-waist" className="flex items-center gap-1 text-[11px] text-secondary mb-1">
              <Ruler className="w-3 h-3 text-[var(--ink-emerald)] shrink-0" />
              <span>Pinggang (cm)</span>
            </label>
            <input
              id="metric-waist"
              type="number"
              step="0.1"
              value={waistCm}
              onChange={(e) => setWaistCm(e.target.value)}
              placeholder="80.0"
              className="w-full min-h-[44px] px-2.5 rounded-xl elevated-card text-sm font-mono-num font-bold"
            />
          </div>
          <div>
            <label htmlFor="metric-steps" className="flex items-center gap-1 text-[11px] text-secondary mb-1">
              <Footprints className="w-3 h-3 text-[var(--ink-amber)] shrink-0" />
              <span>Langkah</span>
            </label>
            <input
              id="metric-steps"
              type="number"
              value={steps}
              onChange={(e) => setSteps(e.target.value)}
              placeholder="9000"
              className="w-full min-h-[44px] px-2.5 rounded-xl elevated-card text-sm font-mono-num font-bold"
            />
          </div>
          <div>
            <label htmlFor="metric-sleep" className="flex items-center gap-1 text-[11px] text-secondary mb-1">
              <Moon className="w-3 h-3 text-[var(--ink-blue)] shrink-0" />
              <span>Tidur (jam)</span>
            </label>
            <input
              id="metric-sleep"
              type="number"
              step="0.5"
              value={sleepHours}
              onChange={(e) => setSleepHours(e.target.value)}
              placeholder="7.5"
              className="w-full min-h-[44px] px-2.5 rounded-xl elevated-card text-sm font-mono-num font-bold"
            />
          </div>
          <div>
            <label htmlFor="metric-cal" className="flex items-center gap-1 text-[11px] text-secondary mb-1">
              <Flame className="w-3 h-3 text-[var(--ink-amber)] shrink-0" />
              <span>Kalori</span>
            </label>
            <input
              id="metric-cal"
              type="number"
              value={calories}
              onChange={(e) => setCalories(e.target.value)}
              placeholder="2100"
              className="w-full min-h-[44px] px-2.5 rounded-xl elevated-card text-sm font-mono-num font-bold"
            />
          </div>
          <div>
            <label htmlFor="metric-protein" className="flex items-center gap-1 text-[11px] text-secondary mb-1">
              <Utensils className="w-3 h-3 text-[var(--ink-emerald)] shrink-0" />
              <span>Protein (g)</span>
            </label>
            <input
              id="metric-protein"
              type="number"
              value={protein}
              onChange={(e) => setProtein(e.target.value)}
              placeholder="145"
              className="w-full min-h-[44px] px-2.5 rounded-xl elevated-card text-sm font-mono-num font-bold"
            />
          </div>
        </div>

        {metricError && (
          <p role="alert" className="text-xs text-[var(--ink-rose)] font-medium">
            {metricError}
          </p>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            className="min-h-[44px] px-5 rounded-xl bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] text-white text-xs font-bold inline-flex items-center gap-1.5"
          >
            <Check className="w-4 h-4" />
            <span>Simpan Log Metrik</span>
          </button>
        </div>
      </form>

      {/* Grid Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Chart 1: Berat Badan 7-hari & Lingkar Perut */}
        <section className="surface-card rounded-2xl p-4 sm:p-5 space-y-3 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold flex items-center gap-2">
              <LineChartIcon className="w-4 h-4 text-[var(--ink-blue)]" />
              <span>BB 7-Hari vs Lingkar Perut</span>
            </h2>
            <div className="flex items-center gap-1">
              {([14, 30, 90] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  aria-pressed={rangeDays === d}
                  onClick={() => setRangeDays(d)}
                  className={`min-h-[40px] px-3 rounded-lg text-xs font-mono-num font-semibold ${
                    rangeDays === d
                      ? 'bg-[var(--btn-primary-bg)] text-white'
                      : 'elevated-card text-secondary'
                  }`}
                >
                  {d}h
                </button>
              ))}
            </div>
          </div>

          {weightSeries.length >= 2 ? (
            <div className="h-64 w-full min-w-0" data-no-tab-swipe="true">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={weightSeries}>
                  <CartesianGrid stroke="var(--border-subtle)" strokeDasharray="3 3" />
                  <XAxis
                    dataKey="date"
                    tickFormatter={(v) => String(v).slice(5)}
                    minTickGap={20}
                    tick={{ fontSize: 11, fill: 'var(--ink-secondary)' }}
                  />
                  <YAxis
                    yAxisId="left"
                    domain={['auto', 'auto']}
                    tick={{ fontSize: 11, fill: 'var(--ink-secondary)' }}
                    width={42}
                  />
                  {weightSeries.some((pt) => pt.waistCm !== null) && (
                    <YAxis
                      yAxisId="right"
                      orientation="right"
                      domain={['auto', 'auto']}
                      tick={{ fontSize: 11, fill: 'var(--ink-secondary)' }}
                      width={42}
                    />
                  )}
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--bg-surface)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: '10px',
                      fontSize: '12px',
                      color: 'var(--ink-primary)',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Line
                    yAxisId="left"
                    type="monotone"
                    dataKey="weightKg"
                    name="BB Harian (kg)"
                    stroke="#64748B"
                    strokeDasharray="4 4"
                    dot={{ r: 2 }}
                    isAnimationActive={false}
                  />
                  <Line
                    yAxisId="left"
                    type="monotone"
                    dataKey="avg7dKg"
                    name="Avg 7 Hari (kg)"
                    stroke="#3B82F6"
                    strokeWidth={2.5}
                    dot={false}
                    isAnimationActive={false}
                  />
                  <Line
                    yAxisId="right"
                    type="monotone"
                    dataKey="waistCm"
                    name="Pinggang (cm)"
                    stroke="#10B981"
                    strokeWidth={2}
                    connectNulls
                    dot={{ r: 3.5 }}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-48 elevated-card rounded-xl flex items-center justify-center text-xs text-secondary text-center p-4">
              Catat minimal 2 hari metrik tubuh (atau klik Muat Contoh 3 Minggu) untuk menampilkan grafik tren.
            </div>
          )}
        </section>

        {/* Chart 2: Est. 1RM Progression */}
        <section className="surface-card rounded-2xl p-4 sm:p-5 space-y-3 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[var(--ink-emerald)]" />
              <span>Tren Kekuatan (Est. 1RM)</span>
            </h2>
            <select
              aria-label="Pilih gerakan compound"
              value={selected1RMExerciseId}
              onChange={(e) => setSelected1RMExerciseId(e.target.value)}
              className="min-h-[40px] px-2.5 rounded-xl elevated-card text-xs font-semibold max-w-[200px]"
            >
              {compoundExercises.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.name}
                </option>
              ))}
            </select>
          </div>

          {oneRmStats.history.length >= 2 ? (
            <div className="h-64 w-full min-w-0" data-no-tab-swipe="true">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={oneRmStats.history}>
                  <CartesianGrid stroke="var(--border-subtle)" strokeDasharray="3 3" />
                  <XAxis
                    dataKey="date"
                    tickFormatter={(v) => String(v).slice(5)}
                    minTickGap={20}
                    tick={{ fontSize: 11, fill: 'var(--ink-secondary)' }}
                  />
                  <YAxis
                    domain={['auto', 'auto']}
                    tick={{ fontSize: 11, fill: 'var(--ink-secondary)' }}
                    width={42}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--bg-surface)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: '10px',
                      fontSize: '12px',
                      color: 'var(--ink-primary)',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Line
                    type="monotone"
                    dataKey="est1RM"
                    name="Est. 1RM (kg)"
                    stroke="#10B981"
                    strokeWidth={2.5}
                    dot={{ r: 3.5 }}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-48 elevated-card rounded-xl flex items-center justify-center text-xs text-secondary text-center p-4">
              Selesaikan minimal 2 sesi dengan gerakan terpilih untuk melihat kurva progresi 1RM.
            </div>
          )}
        </section>
      </div>

      {/* Audit Volume Otot 7 Hari Terakhir */}
      <section className="surface-card rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Activity className="w-4 h-4 text-[var(--ink-blue)]" />
          <h2 className="text-base font-bold">Audit Volume Otot (7 Hari Terakhir)</h2>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-[360px_minmax(0,1fr)] gap-4 items-start">
          <MuscleMapSvg
            mode="heatmap"
            compact
            volumeByMuscle={weeklyVolumeMap}
            selectedMuscle={inspectedVolumeMuscle}
            onSelectMuscle={(m) =>
              setInspectedVolumeMuscle((curr) => (curr === m ? null : m))
            }
          />
          {weeklyVolume.length === 0 ? (
            <div className="elevated-card rounded-xl p-6 text-xs text-secondary">
              Belum ada set terselesaikan dalam 7 hari terakhir. Selesaikan sesi latihan untuk menyalakan peta volume otot.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {weeklyVolume.map((item) => {
                const barPct = Math.min(100, (item.sets / 22) * 100);
                const barColor =
                  item.zone === 'optimal'
                    ? 'bg-[#10B981]'
                    : item.zone === 'high'
                      ? 'bg-[#F59E0B]'
                      : 'bg-[#3B82F6]';
                const active = inspectedVolumeMuscle === item.muscle;
                return (
                  <button
                    key={item.muscle}
                    type="button"
                    onClick={() =>
                      setInspectedVolumeMuscle((curr) =>
                        curr === item.muscle ? null : item.muscle,
                      )
                    }
                    className={`elevated-card rounded-xl p-3 space-y-1.5 text-left transition-colors ${
                      active ? 'border-[#3B82F6]' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold">{item.label}</span>
                      <span className="font-mono-num font-bold">
                        {item.sets} set ·{' '}
                        <span className="text-secondary">
                          {item.zone === 'optimal'
                            ? 'Optimal'
                            : item.zone === 'high'
                              ? 'Tinggi'
                              : 'Kurang'}
                        </span>
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[var(--bg-surface)] overflow-hidden">
                      <div
                        className={`h-full rounded-full ${barColor}`}
                        style={{ width: `${barPct}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Riwayat Sesi */}
      <section className="surface-card rounded-2xl p-4 sm:p-5 space-y-3">
        <h2 className="text-base font-bold flex items-center gap-2">
          <History className="w-4 h-4 text-[var(--ink-blue)]" />
          <span>Riwayat Sesi Selesai ({completedSessions.length})</span>
        </h2>
        {completedSessions.length === 0 ? (
          <p className="text-xs text-secondary">Belum ada sesi gym yang diselesaikan.</p>
        ) : (
          <div className="space-y-2">
            {completedSessions.slice(0, 15).map((sess) => {
              const sessSets = sets.filter(
                (st) => st.sessionId === sess.id && st.isCompleted && st.setType === 'working',
              );
              const sessPhotos = sessionPhotos.filter((ph) => ph.sessionId === sess.id);
              const vol = Math.round(
                sessSets.reduce((acc, st) => acc + st.weightKg * st.reps, 0),
              );
              const isConfirmingDel = confirmDeleteSessId === sess.id;
              return (
                <div
                  key={sess.id}
                  className="elevated-card rounded-xl p-3 flex flex-wrap items-center justify-between gap-2"
                >
                  <div className="min-w-0 space-y-1.5">
                    <div className="text-sm font-bold flex items-center gap-2">
                      <span className="truncate">{sess.sessionName}</span>
                      {sess.isDeload && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] bg-[#F59E0B]/15 text-[var(--ink-amber)]">
                          Deload
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-secondary font-mono-num">
                      {toLocalDateStringFromIso(sess.completedAt ?? sess.startedAt)} · {sessSets.length} set ·{' '}
                      {vol.toLocaleString('id-ID')} kg vol
                      {sess.cardioMinutes ? ` · Walk ${sess.cardioMinutes} mnt` : ''}
                      {sessPhotos.length > 0 ? ` · ${sessPhotos.length} foto` : ''}
                    </div>
                    {sessPhotos.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {sessPhotos.map((ph) => (
                          <button
                            key={ph.id}
                            type="button"
                            onClick={() => setLightboxPhoto(ph)}
                            aria-label={`Lihat foto bukti ${sess.sessionName}`}
                            className="w-11 h-11 rounded-lg overflow-hidden border border-[var(--border-subtle)] hover:border-[#3B82F6]"
                          >
                            <img
                              src={ph.dataUrl}
                              alt={ph.caption ?? `Foto ${sess.sessionName}`}
                              className="w-full h-full object-cover"
                            />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={async () => {
                      if (!isConfirmingDel) {
                        setConfirmDeleteSessId(sess.id);
                        return;
                      }
                      await softDeleteSession(sess.id);
                      setConfirmDeleteSessId(null);
                    }}
                    aria-label={
                      isConfirmingDel
                        ? `Konfirmasi hapus riwayat ${sess.sessionName}`
                        : `Hapus riwayat ${sess.sessionName}`
                    }
                    className={`min-w-[44px] h-11 px-2.5 rounded-lg border flex items-center justify-center shrink-0 text-xs font-bold ${
                      isConfirmingDel
                        ? 'bg-[#F43F5E]/15 border-[#F43F5E]/50 text-[var(--ink-rose)]'
                        : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-secondary hover:text-[var(--ink-rose)]'
                    }`}
                  >
                    {isConfirmingDel ? 'Hapus?' : <Trash2 className="w-4 h-4" />}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {sessionPhotos.length > 0 && (
        <section className="surface-card rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold flex items-center gap-2">
              <Camera className="w-4 h-4 text-[var(--ink-blue)]" />
              <span>Galeri Bukti Latihan ({sessionPhotos.length})</span>
            </h2>
            <span className="text-xs text-secondary">Ketuk foto untuk memperbesar</span>
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
            {sessionPhotos
              .slice()
              .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
              .slice(0, 18)
              .map((ph) => (
                <button
                  key={ph.id}
                  type="button"
                  onClick={() => setLightboxPhoto(ph)}
                  aria-label={`Buka foto bukti ${ph.recordedDate}`}
                  className="relative rounded-xl overflow-hidden border border-[var(--border-subtle)] hover:border-[#3B82F6] aspect-square bg-black/20"
                >
                  <img
                    src={ph.dataUrl}
                    alt={ph.caption ?? `Foto latihan ${ph.recordedDate}`}
                    className="w-full h-full object-cover"
                  />
                  <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/70 text-[10px] text-white font-mono-num">
                    {ph.recordedDate.slice(5)}
                  </span>
                </button>
              ))}
          </div>
        </section>
      )}

      {lightboxPhoto && (
        <PhotoLightbox
          photo={lightboxPhoto}
          onClose={() => setLightboxPhoto(null)}
          onDelete={async (id) => {
            await softDeleteSessionPhoto(id);
          }}
        />
      )}
    </div>
  );
}
