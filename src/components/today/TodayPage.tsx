import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarCheck,
  Check,
  Clock,
  Dumbbell,
  Play,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { saveBodyMetric, startWorkoutSession, toggleDeloadMode } from '../../db/repository';
import { getLocalDateString } from '../../lib/date';
import { detectDeloadNeed, getEffectiveTargetSets } from '../../lib/recompEngine';
import { resolveNextRollingTemplate } from '../../lib/rollingSchedule';
import type {
  BodyMetric,
  Exercise,
  TemplateExercise,
  UserProfile,
  WorkoutSession,
  WorkoutSet,
  WorkoutTemplate,
} from '../../types/domain';
import { ActiveSessionView } from '../gym/ActiveSessionView';

interface TodayPageProps {
  profile: UserProfile;
  exercises: Exercise[];
  templates: WorkoutTemplate[];
  templateExercises: TemplateExercise[];
  sessions: WorkoutSession[];
  sets: WorkoutSet[];
  bodyMetrics: BodyMetric[];
  onStartRestTimer: (seconds: number, exerciseName: string) => void;
  onStopRestTimer: () => void;
  onOpenExerciseDetail: (ex: Exercise) => void;
  onOpenProgramTab: () => void;
}

export function TodayPage({
  profile,
  exercises,
  templates,
  templateExercises,
  sessions,
  sets,
  bodyMetrics,
  onStartRestTimer,
  onStopRestTimer,
  onOpenExerciseDetail,
  onOpenProgramTab,
}: TodayPageProps) {
  const [viewingActiveSession, setViewingActiveSession] = useState(true);
  const [checkinSaved, setCheckinSaved] = useState(false);
  const [checkinError, setCheckinError] = useState<string | null>(null);

  const todayStr = getLocalDateString();
  const todayMetric = useMemo(
    () => bodyMetrics.find((m) => m.recordedDate === todayStr) ?? null,
    [bodyMetrics, todayStr],
  );

  const [weightInput, setWeightInput] = useState<string>(
    () => (todayMetric?.weightKg ?? profile.weightKg).toString(),
  );
  const [proteinInput, setProteinInput] = useState<string>(
    () => (todayMetric?.proteinLoggedG ?? '').toString(),
  );
  const [stepsInput, setStepsInput] = useState<string>(
    () => (todayMetric?.steps ?? '').toString(),
  );
  const [sleepInput, setSleepInput] = useState<string>(
    () => (todayMetric?.sleepHours ?? '').toString(),
  );

  useEffect(() => {
    setWeightInput((todayMetric?.weightKg ?? profile.weightKg).toString());
    setProteinInput(todayMetric?.proteinLoggedG != null ? String(todayMetric.proteinLoggedG) : '');
    setStepsInput(todayMetric?.steps != null ? String(todayMetric.steps) : '');
    setSleepInput(todayMetric?.sleepHours != null ? String(todayMetric.sleepHours) : '');
  }, [todayStr, todayMetric?.updatedAt, profile.weightKg]);

  const rolling = useMemo(
    () => resolveNextRollingTemplate(templates, sessions),
    [templates, sessions],
  );

  const deloadAlert = useMemo(
    () => detectDeloadNeed(sessions, sets, exercises, profile),
    [sessions, sets, exercises, profile],
  );

  const exerciseMap = useMemo(() => new Map(exercises.map((e) => [e.id, e])), [exercises]);

  if (rolling.activeSession && viewingActiveSession) {
    return (
      <ActiveSessionView
        key={rolling.activeSession.id}
        session={rolling.activeSession}
        profile={profile}
        exercises={exercises}
        templateExercises={templateExercises}
        allSessions={sessions}
        allSets={sets}
        onStartRestTimer={onStartRestTimer}
        onStopRestTimer={onStopRestTimer}
        onOpenExerciseDetail={onOpenExerciseDetail}
        onExitSessionView={() => setViewingActiveSession(false)}
        onSessionCompleted={() => setViewingActiveSession(true)}
      />
    );
  }

  const nextTpl = rolling.nextTemplate;
  const nextExercises = nextTpl
    ? templateExercises
        .filter((te) => te.templateId === nextTpl.id)
        .sort((a, b) => a.orderIndex - b.orderIndex)
    : [];

  const handleStartTemplate = async (templateId: string) => {
    await startWorkoutSession(templateId);
    setViewingActiveSession(true);
  };

  const handleSaveCheckin = async (e: React.FormEvent) => {
    e.preventDefault();
    setCheckinError(null);
    if (!weightInput.trim() && !proteinInput.trim() && !stepsInput.trim() && !sleepInput.trim()) {
      setCheckinError('Isi minimal satu metrik sebelum menyimpan check-in.');
      return;
    }

    await saveBodyMetric({
      recordedDate: todayStr,
      weightKg: weightInput.trim() ? Number(weightInput) : null,
      waistCm: todayMetric?.waistCm ?? null,
      steps: stepsInput.trim() ? Math.round(Number(stepsInput)) : null,
      sleepHours: sleepInput.trim() ? Number(sleepInput) : null,
      caloriesLogged: todayMetric?.caloriesLogged ?? null,
      proteinLoggedG: proteinInput.trim() ? Math.round(Number(proteinInput)) : null,
      notes: todayMetric?.notes ?? null,
    });
    setCheckinSaved(true);
    setTimeout(() => setCheckinSaved(false), 2500);
  };

  return (
    <div className="space-y-5">
      {/* Header Ringkas */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Hari Ini</h1>
          <p className="text-sm text-secondary mt-0.5">
            Jadwal rolling ULPPL — lanjut dari sesi terakhir tanpa takut jadwal bolong.
          </p>
        </div>

        <div className="elevated-card rounded-xl px-3.5 py-2 flex items-center gap-2.5">
          <CalendarCheck className="w-4 h-4 text-[var(--ink-emerald)]" />
          <div className="text-xs">
            <span className="font-mono-num font-bold text-sm text-[var(--ink-primary)]">
              {rolling.sessionsLast7Days}
            </span>
            <span className="text-secondary">
              {' '}
              / {rolling.weeklyTargetMin}–{rolling.weeklyTargetMax} sesi (7 hari)
            </span>
          </div>
        </div>
      </div>

      {/* Banner Sesi Sedang Berlangsung jika diminimize */}
      {rolling.activeSession && (
        <div className="rounded-2xl border border-[#3B82F6]/50 bg-[#3B82F6]/12 p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-sm font-bold text-[var(--ink-blue)]">
              Sesi Aktif: {rolling.activeSession.sessionName}
            </div>
            <div className="text-xs text-secondary mt-0.5">
              Sesi masih berjalan dan tersimpan aman di perangkat.
            </div>
          </div>
          <button
            type="button"
            onClick={() => setViewingActiveSession(true)}
            className="min-h-[44px] px-4 rounded-xl bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] text-white text-sm font-bold flex items-center gap-2"
          >
            <Play className="w-4 h-4" />
            <span>Lanjutkan Sesi</span>
          </button>
        </div>
      )}

      {/* Alert Deload Otomatis */}
      {deloadAlert.needed && !profile.isDeloadActive && (
        <div className="rounded-2xl border border-[#F59E0B]/45 bg-[#F59E0B]/12 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <AlertTriangle className="w-5 h-5 text-[var(--ink-amber)] shrink-0 mt-0.5" />
            <div>
              <div className="text-sm font-bold text-[var(--ink-amber)]">Saran Minggu Deload</div>
              <p className="text-xs text-secondary mt-0.5 leading-relaxed">{deloadAlert.reason}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => toggleDeloadMode(true)}
            className="min-h-[44px] px-4 rounded-xl bg-[#F59E0B] text-slate-950 text-xs font-bold shrink-0"
          >
            Aktifkan Deload
          </button>
        </div>
      )}

      {/* Hero Sesi Rolling Berikutnya */}
      {nextTpl && (
        <section className="surface-card rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-lg text-xs font-semibold bg-[#3B82F6]/15 text-[var(--ink-blue)]">
                  Sesi Rolling #{nextTpl.orderIndex}
                </span>
                <span className="inline-flex items-center gap-1 text-xs text-secondary font-mono-num">
                  <Clock className="w-3.5 h-3.5" />~{nextTpl.estimatedDurationMin} menit
                </span>
                {profile.isDeloadActive && (
                  <span className="px-2 py-0.5 rounded-lg text-xs font-semibold bg-[#F59E0B]/15 text-[var(--ink-amber)]">
                    Mode Deload (Set -45%, RIR 2–3)
                  </span>
                )}
              </div>
              <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight">{nextTpl.name}</h2>
              <p className="text-sm text-secondary">{nextTpl.focusTag}</p>
            </div>

            {!rolling.activeSession && (
              <button
                type="button"
                onClick={() => handleStartTemplate(nextTpl.id)}
                className="w-full sm:w-auto min-h-[48px] px-6 rounded-xl bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] text-white font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-[#2563EB]/20 transition-colors"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Mulai Sesi Ini</span>
              </button>
            )}
          </div>

          {/* Preview Gerakan */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
            {nextExercises.map((te, idx) => {
              const ex = exerciseMap.get(te.exerciseId);
              if (!ex) return null;
              const effSets = getEffectiveTargetSets(te.targetSets, profile.isDeloadActive);
              return (
                <button
                  key={te.id}
                  type="button"
                  onClick={() => onOpenExerciseDetail(ex)}
                  className="elevated-card rounded-xl p-3 text-left flex items-center justify-between gap-3 hover:border-[#3B82F6]/50 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold truncate">
                      {idx + 1}. {ex.name}
                      {te.supersetGroup ? ` (Superset ${te.supersetGroup})` : ''}
                    </div>
                    <div className="text-xs text-secondary mt-0.5">
                      {ex.equipment} · Rest {te.restSeconds} dtk
                    </div>
                  </div>
                  <span className="font-mono-num text-xs font-bold px-2 py-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] shrink-0">
                    {effSets}×{te.repMin}–{te.repMax}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-secondary">
            <span>
              {rolling.lastCompletedSession
                ? `Sesi terakhir selesai: ${rolling.lastCompletedSession.sessionName} (${(rolling.lastCompletedSession.completedAt ?? rolling.lastCompletedSession.startedAt).slice(0, 10)})`
                : 'Belum ada riwayat sesi. Mulai sesi pertama Anda hari ini.'}
            </span>
            <button
              type="button"
              onClick={onOpenProgramTab}
              className="text-[var(--ink-blue)] font-semibold hover:underline min-h-[36px] px-1"
            >
              Pilih sesi lain / edit program
            </button>
          </div>
        </section>
      )}

      {/* Grid: Quick Daily Check-in + Sesi Ke-6 Opsional */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <form
          onSubmit={handleSaveCheckin}
          className="lg:col-span-2 surface-card rounded-2xl p-4 sm:p-5 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold">Check-in Harian Recomp ({todayStr})</h2>
              <p className="text-xs text-secondary">
                Catat cepat dalam 10 detik untuk menjaga akurasi grafik 7-hari &amp; Smart Tips.
              </p>
            </div>
            {checkinSaved && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--ink-emerald)]">
                <Check className="w-4 h-4" /> Tersimpan
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div>
              <label htmlFor="checkin-weight" className="block text-xs text-secondary mb-1">
                BB Pagi (kg)
              </label>
              <input
                id="checkin-weight"
                type="number"
                step="0.1"
                value={weightInput}
                onChange={(e) => setWeightInput(e.target.value)}
                placeholder="70.0"
                className="w-full min-h-[44px] px-3 rounded-xl elevated-card font-mono-num text-sm font-semibold focus:outline-none focus:border-[#3B82F6]"
              />
            </div>
            <div>
              <label htmlFor="checkin-protein" className="block text-xs text-secondary mb-1">
                Protein (g)
              </label>
              <input
                id="checkin-protein"
                type="number"
                value={proteinInput}
                onChange={(e) => setProteinInput(e.target.value)}
                placeholder={String(profile.proteinTargetG)}
                className="w-full min-h-[44px] px-3 rounded-xl elevated-card font-mono-num text-sm font-semibold focus:outline-none focus:border-[#3B82F6]"
              />
            </div>
            <div>
              <label htmlFor="checkin-steps" className="block text-xs text-secondary mb-1">
                Langkah
              </label>
              <input
                id="checkin-steps"
                type="number"
                step="100"
                value={stepsInput}
                onChange={(e) => setStepsInput(e.target.value)}
                placeholder="9000"
                className="w-full min-h-[44px] px-3 rounded-xl elevated-card font-mono-num text-sm font-semibold focus:outline-none focus:border-[#3B82F6]"
              />
            </div>
            <div>
              <label htmlFor="checkin-sleep" className="block text-xs text-secondary mb-1">
                Tidur (jam)
              </label>
              <input
                id="checkin-sleep"
                type="number"
                step="0.5"
                value={sleepInput}
                onChange={(e) => setSleepInput(e.target.value)}
                placeholder="7.5"
                className="w-full min-h-[44px] px-3 rounded-xl elevated-card font-mono-num text-sm font-semibold focus:outline-none focus:border-[#3B82F6]"
              />
            </div>
          </div>

          {checkinError && (
            <p role="alert" className="text-xs text-[var(--ink-rose)] font-medium">
              {checkinError}
            </p>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              className="min-h-[44px] px-4 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] hover:border-[#3B82F6]/60 text-xs font-bold"
            >
              Simpan Check-in Hari Ini
            </button>
          </div>
        </form>

        {/* Sesi Ke-6 Opsional & Target Recomp */}
        <div className="surface-card rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-3">
          <div className="space-y-2">
            <h2 className="flex items-center gap-2 text-sm font-bold">
              <Sparkles className="w-4 h-4 text-[var(--ink-emerald)]" />
              <span>Target Harian ({profile.weightKg} kg)</span>
            </h2>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="elevated-card rounded-xl p-2.5">
                <div className="text-secondary">Kalori Recomp</div>
                <div className="font-mono-num font-bold text-sm mt-0.5">
                  {profile.calorieTarget} kkal
                </div>
              </div>
              <div className="elevated-card rounded-xl p-2.5">
                <div className="text-secondary">Protein Target</div>
                <div className="font-mono-num font-bold text-sm text-[var(--ink-emerald)] mt-0.5">
                  {profile.proteinTargetG} g/hari
                </div>
              </div>
            </div>
          </div>

          {rolling.optionalTemplate && !rolling.activeSession && (
            <button
              type="button"
              onClick={() => handleStartTemplate(rolling.optionalTemplate!.id)}
              className="w-full min-h-[44px] px-3 rounded-xl elevated-card hover:border-[#3B82F6]/60 text-xs font-semibold flex items-center justify-between gap-2"
            >
              <span className="flex items-center gap-2 truncate">
                <Dumbbell className="w-4 h-4 text-[var(--ink-blue)] shrink-0" />
                <span className="truncate">Sesi Ke-6: Active Recovery</span>
              </span>
              <RotateCcw className="w-3.5 h-3.5 text-secondary shrink-0" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
