import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarCheck,
  CalendarDays,
  Camera,
  Check,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Coffee,
  Dumbbell,
  Flame,
  Footprints,
  Moon,
  Play,
  RotateCcw,
  Scale,
  Sparkles,
  Trash2,
  Utensils,
} from 'lucide-react';
import {
  saveBodyMetric,
  setDateScheduleOverride,
  softDeleteSession,
  startWorkoutSession,
  toggleDeloadMode,
} from '../../db/repository';
import { useTodayDate } from '../../hooks/useTodayDate';
import { buildWeekStrip, formatIndonesianDate } from '../../lib/calendarSchedule';
import { toLocalDateStringFromIso } from '../../lib/date';
import { detectDeloadNeed, getEffectiveTargetSets } from '../../lib/recompEngine';
import { resolveNextRollingTemplate } from '../../lib/rollingSchedule';
import type {
  BodyMetric,
  Exercise,
  SessionPhoto,
  TemplateExercise,
  UserProfile,
  WorkoutSession,
  WorkoutSet,
  WorkoutTemplate,
} from '../../types/domain';
import { ActiveSessionView, formatSessionDuration } from '../gym/ActiveSessionView';
import { PhotoCaptureControl } from '../photos/PhotoCaptureControl';

interface TodayPageProps {
  profile: UserProfile;
  exercises: Exercise[];
  templates: WorkoutTemplate[];
  templateExercises: TemplateExercise[];
  sessions: WorkoutSession[];
  sets: WorkoutSet[];
  bodyMetrics: BodyMetric[];
  sessionPhotos: SessionPhoto[];
  viewingActiveSession: boolean;
  onSetViewingActiveSession: (v: boolean) => void;
  onStartRestTimer: (seconds: number, exerciseName: string) => void;
  onStopRestTimer: () => void;
  onOpenExerciseDetail: (ex: Exercise) => void;
  onOpenProgramTab: () => void;
  onOpenCalendarTab: () => void;
}

export function TodayPage({
  profile,
  exercises,
  templates,
  templateExercises,
  sessions,
  sets,
  bodyMetrics,
  sessionPhotos,
  viewingActiveSession,
  onSetViewingActiveSession,
  onStartRestTimer,
  onStopRestTimer,
  onOpenExerciseDetail,
  onOpenProgramTab,
  onOpenCalendarTab,
}: TodayPageProps) {
  const [checkinSaved, setCheckinSaved] = useState(false);
  const [checkinError, setCheckinError] = useState<string | null>(null);
  const [confirmDiscardBanner, setConfirmDiscardBanner] = useState(false);
  const [confirmOptionalStart, setConfirmOptionalStart] = useState(false);
  const [showAllExercises, setShowAllExercises] = useState(false);

  const todayStr = useTodayDate();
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

  const weekStrip = useMemo(
    () => buildWeekStrip(todayStr, profile, templates, sessions, sessionPhotos, todayStr),
    [todayStr, profile, templates, sessions, sessionPhotos],
  );
  const [inspectedDateStr, setInspectedDateStr] = useState(todayStr);
  const inspectedDay =
    weekStrip.find((d) => d.dateStr === inspectedDateStr) ??
    weekStrip.find((d) => d.isToday) ??
    weekStrip[0];

  const scheduleMode = profile.scheduleMode ?? 'calendar';
  const activeTpl =
    scheduleMode === 'calendar'
      ? (inspectedDay?.plannedTemplate ?? null)
      : inspectedDay?.isToday
        ? rolling.nextTemplate
        : null;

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
        onExitSessionView={() => onSetViewingActiveSession(false)}
        onSessionCompleted={() => onSetViewingActiveSession(false)}
      />
    );
  }

  const nextTpl = activeTpl;
  const nextExercises = nextTpl
    ? templateExercises
        .filter((te) => te.templateId === nextTpl.id)
        .sort((a, b) => a.orderIndex - b.orderIndex)
    : [];

  const handleStartTemplate = async (templateId: string) => {
    setConfirmOptionalStart(false);
    await startWorkoutSession(templateId);
    onSetViewingActiveSession(true);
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
    <div className="space-y-4 sm:space-y-5">
      {/* Header Ringkas */}
      <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3">
        <div className="flex items-center gap-2.5 sm:items-start sm:gap-3 min-w-0">
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#3B82F6]/15 border border-[#3B82F6]/35 flex items-center justify-center text-[var(--ink-blue)] shrink-0 sm:mt-0.5">
            <Flame className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight leading-tight">Hari Ini</h1>
            <p className="hidden sm:block text-sm text-secondary mt-0.5">
              {scheduleMode === 'calendar'
                ? 'Jadwal mingguan terikat hari & tanggal — fleksibel tukar sesi atau Rest Day kapan saja.'
                : 'Jadwal rolling ULPPL — lanjut dari sesi terakhir tanpa takut jadwal bolong.'}
            </p>
          </div>
        </div>

        <div className="elevated-card rounded-xl px-3 py-1.5 sm:px-3.5 sm:py-2 flex items-center gap-2 shrink-0">
          <CalendarCheck className="w-4 h-4 text-[var(--ink-emerald)] shrink-0" />
          <div className="text-xs whitespace-nowrap">
            <span className="font-mono-num font-bold text-sm text-[var(--ink-primary)]">
              {rolling.sessionsLast7Days}
            </span>
            <span className="text-secondary">
              {' '}
              / {rolling.weeklyTargetMin}–{rolling.weeklyTargetMax} sesi
              <span className="hidden sm:inline"> (7 hari)</span>
            </span>
          </div>
        </div>

        <p className="sm:hidden w-full text-xs text-secondary leading-relaxed">
          {scheduleMode === 'calendar'
            ? 'Jadwal mingguan terikat hari & tanggal — fleksibel tukar sesi atau Rest Day kapan saja.'
            : 'Jadwal rolling ULPPL — lanjut dari sesi terakhir tanpa takut jadwal bolong.'}
        </p>
      </div>

      {/* Strip Kalender Mingguan (Sen–Min) */}
      <section className="surface-card rounded-2xl p-3 sm:p-4 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-2">
            <CalendarDays className="w-3.5 h-3.5 text-[var(--ink-blue)] shrink-0" />
            <span className="text-xs font-bold text-secondary">
              {formatIndonesianDate(inspectedDay?.dateStr ?? todayStr)}
            </span>
            {inspectedDay && !inspectedDay.isToday && (
              <button
                type="button"
                onClick={() => setInspectedDateStr(todayStr)}
                className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-[#3B82F6]/15 text-[var(--ink-blue)] border border-[#3B82F6]/30"
              >
                Kembali ke Hari Ini
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={onOpenCalendarTab}
            className="text-xs font-semibold text-[var(--ink-blue)] hover:underline min-h-[32px]"
          >
            Kalender Bulanan →
          </button>
        </div>
        <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
          {weekStrip.map((day) => {
            const isSelected = day.dateStr === (inspectedDay?.dateStr ?? todayStr);
            let tone = 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-secondary';
            if (day.completedSessions.length > 0) {
              tone = 'bg-[#10B981]/15 border-[#10B981]/45 text-[var(--ink-emerald)]';
            } else if (day.isToday && !day.isRestDay) {
              tone = 'bg-[#3B82F6]/15 border-[#3B82F6]/60 text-[var(--ink-blue)]';
            } else if (day.isToday && day.isRestDay) {
              tone = 'bg-[#F59E0B]/12 border-[#F59E0B]/45 text-[var(--ink-amber)]';
            } else if (scheduleMode === 'calendar' && !day.isRestDay) {
              tone = 'bg-[#3B82F6]/8 border-[#3B82F6]/25 text-[var(--ink-primary)]';
            }
            return (
              <button
                key={day.dateStr}
                type="button"
                onClick={() => setInspectedDateStr(day.dateStr)}
                aria-pressed={isSelected}
                aria-label={`${day.weekdayFull} ${day.dayNumber}${day.isToday ? ' (Hari Ini)' : ''}`}
                className={`relative min-h-[58px] px-1 py-1.5 sm:p-1.5 rounded-xl border flex flex-col items-center justify-between transition-colors ${tone} ${
                  isSelected ? 'ring-2 ring-[#3B82F6]' : ''
                }`}
              >
                {day.photos.length > 0 && (
                  <Camera
                    className="w-2.5 h-2.5 text-[var(--ink-blue)] absolute top-1 right-1"
                    aria-hidden="true"
                  />
                )}
                <span className="text-[10px] font-bold uppercase">{day.weekdayShort}</span>
                <span
                  className={`text-xs font-mono-num font-extrabold ${
                    day.isToday ? 'underline decoration-2 underline-offset-2' : ''
                  }`}
                >
                  {day.dayNumber}
                </span>
                <span className="text-[9px] font-semibold truncate w-full text-center flex items-center justify-center gap-0.5">
                  {day.completedSessions.length > 0 ? (
                    <CheckCircle2 className="w-3 h-3 text-[var(--ink-emerald)]" aria-label="Selesai" />
                  ) : scheduleMode === 'rolling' && !day.isToday ? (
                    '·'
                  ) : day.plannedTemplate ? (
                    <>
                      <Dumbbell className="hidden sm:inline-block w-2.5 h-2.5 shrink-0 opacity-80" aria-hidden="true" />
                      <span className="truncate">{day.plannedTemplate.name.split(' ')[0]}</span>
                    </>
                  ) : (
                    <>
                      <Coffee className="hidden sm:inline-block w-2.5 h-2.5 shrink-0 opacity-80" aria-hidden="true" />
                      <span>Rest</span>
                    </>
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Banner Sesi Sedang Berlangsung jika diminimize / ditinggal */}
      {rolling.activeSession && (() => {
        const activeSessSets = sets.filter((s) => s.sessionId === rolling.activeSession!.id);
        const doneCount = activeSessSets.filter((s) => s.isCompleted).length;
        const startMs = new Date(rolling.activeSession.startedAt).getTime();
        const elapsed = Number.isFinite(startMs)
          ? Math.max(0, Math.floor((Date.now() - startMs) / 1000))
          : 0;
        return (
          <div className="rounded-2xl border border-[#3B82F6]/50 bg-[#3B82F6]/12 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="text-sm font-bold text-[var(--ink-blue)] truncate">
                Sesi Aktif: {rolling.activeSession.sessionName}
              </div>
              <div className="text-xs text-secondary font-mono-num mt-0.5">
                {formatSessionDuration(elapsed)} berjalan · {doneCount}/{activeSessSets.length} set selesai
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={async () => {
                  if (!confirmDiscardBanner) {
                    setConfirmDiscardBanner(true);
                    return;
                  }
                  await softDeleteSession(rolling.activeSession!.id);
                  onStopRestTimer();
                  setConfirmDiscardBanner(false);
                }}
                className={`min-h-[42px] px-3 rounded-xl border text-xs font-bold flex items-center gap-1.5 ${
                  confirmDiscardBanner
                    ? 'bg-[#F43F5E]/20 border-[#F43F5E]/50 text-[var(--ink-rose)]'
                    : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-secondary hover:text-[var(--ink-rose)]'
                }`}
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{confirmDiscardBanner ? 'Hapus?' : 'Buang'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmDiscardBanner(false);
                  onSetViewingActiveSession(true);
                }}
                className="min-h-[42px] px-4 rounded-xl bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] text-white text-xs sm:text-sm font-bold flex items-center gap-1.5"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Lanjutkan</span>
              </button>
            </div>
          </div>
        );
      })()}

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

      {/* Ringkasan Sesi Selesai pada tanggal terpilih */}
      {inspectedDay && inspectedDay.completedSessions.length > 0 && (
        <section className="rounded-2xl border border-[#10B981]/40 bg-[#10B981]/10 p-4 space-y-2">
          <div className="text-sm font-bold text-[var(--ink-emerald)] flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>
              {inspectedDay.isToday ? 'Sesi Hari Ini Selesai!' : `Sesi Selesai (${inspectedDay.dateStr})`}
            </span>
          </div>
          {inspectedDay.completedSessions.map((sess) => {
            const sessSets = sets.filter(
              (st) => st.sessionId === sess.id && st.isCompleted && st.setType === 'working',
            );
            const vol = Math.round(sessSets.reduce((acc, st) => acc + st.weightKg * st.reps, 0));
            return (
              <div key={sess.id} className="text-xs text-secondary flex flex-wrap items-center gap-2">
                <span className="font-bold text-[var(--ink-primary)]">{sess.sessionName}</span>
                <span className="font-mono-num">
                  · {sessSets.length} set · {vol.toLocaleString('id-ID')} kg vol
                  {sess.cardioMinutes ? ` · Walk ${sess.cardioMinutes} mnt` : ''}
                </span>
              </div>
            );
          })}
        </section>
      )}

      {/* Hero Sesi Terjadwal atau Rest Day */}
      {nextTpl ? (
        <section className="surface-card rounded-2xl p-4 sm:p-5 space-y-3 sm:space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3 sm:gap-4">
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-lg text-xs font-semibold bg-[#3B82F6]/15 text-[var(--ink-blue)]">
                  {scheduleMode === 'calendar'
                    ? `${inspectedDay?.weekdayFull ?? 'Hari Ini'} · ${inspectedDay?.isToday ? 'Hari Ini' : inspectedDay?.isPast ? 'Terlewat' : 'Mendatang'}`
                    : `Sesi Rolling #${nextTpl.orderIndex}`}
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
              <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight flex items-center gap-2.5 pt-0.5">
                <span className="w-8 h-8 rounded-lg bg-[#3B82F6]/15 border border-[#3B82F6]/35 flex items-center justify-center text-[var(--ink-blue)] shrink-0">
                  <Dumbbell className="w-4 h-4" />
                </span>
                <span>{nextTpl.name}</span>
              </h2>
              <p className="text-sm text-secondary">{nextTpl.focusTag}</p>
            </div>

            {!rolling.activeSession && (inspectedDay?.isToday ?? true) && (
              <button
                type="button"
                onClick={() => handleStartTemplate(nextTpl.id)}
                className={`w-full sm:w-auto min-h-[48px] px-6 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-colors ${
                  inspectedDay && inspectedDay.completedSessions.length > 0
                    ? 'elevated-card hover:border-[#3B82F6]/60 text-[var(--ink-primary)]'
                    : 'bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] text-white shadow-lg shadow-[#2563EB]/20'
                }`}
              >
                <Play className="w-4 h-4 fill-current" />
                <span>
                  {inspectedDay && inspectedDay.completedSessions.length > 0
                    ? 'Tambah Sesi Ekstra'
                    : 'Mulai Sesi Ini'}
                </span>
              </button>
            )}
          </div>

          {/* Preview Gerakan (ringkas 2 teratas di mobile agar Hero Card muat penuh di atas fold) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-2.5 pt-0.5 sm:pt-1">
            {nextExercises.map((te, idx) => {
              const ex = exerciseMap.get(te.exerciseId);
              if (!ex) return null;
              const effSets = getEffectiveTargetSets(te.targetSets, profile.isDeloadActive);
              const hiddenOnMobile = !showAllExercises && idx >= 2;
              return (
                <button
                  key={te.id}
                  type="button"
                  onClick={() => onOpenExerciseDetail(ex)}
                  className={`${hiddenOnMobile ? 'hidden sm:flex' : 'flex'} elevated-card rounded-xl p-3 text-left items-center justify-between gap-3 hover:border-[#3B82F6]/50 transition-colors`}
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
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="font-mono-num text-xs font-bold px-2 py-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                      {effSets}×{te.repMin}–{te.repMax}
                    </span>
                    <ChevronRight className="w-4 h-4 text-secondary" aria-hidden="true" />
                  </div>
                </button>
              );
            })}
          </div>
          {nextExercises.length > 2 && (
            <button
              type="button"
              onClick={() => setShowAllExercises((v) => !v)}
              className="sm:hidden w-full min-h-[40px] rounded-xl elevated-card text-xs font-semibold text-[var(--ink-blue)]"
            >
              {showAllExercises ? 'Ringkas daftar gerakan' : `Lihat semua ${nextExercises.length} gerakan`}
            </button>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-secondary">
            <span>
              {rolling.lastCompletedSession
                ? `Terakhir selesai: ${rolling.lastCompletedSession.sessionName} (${toLocalDateStringFromIso(rolling.lastCompletedSession.completedAt ?? rolling.lastCompletedSession.startedAt)})`
                : 'Belum ada riwayat sesi. Mulai sesi pertama kamu hari ini.'}
            </span>
            <div className="flex items-center gap-2">
              {scheduleMode === 'calendar' && inspectedDay && (
                <select
                  aria-label="Tukar sesi hari terpilih"
                  value={nextTpl.id}
                  onChange={(e) => {
                    const val = e.target.value;
                    setDateScheduleOverride(inspectedDay.dateStr, val === '__rest__' ? null : val);
                  }}
                  className="min-h-[40px] px-2.5 rounded-lg elevated-card text-xs font-semibold"
                >
                  <option value="__rest__">Ubah ke Rest Day</option>
                  {templates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              )}
              <button
                type="button"
                onClick={onOpenProgramTab}
                className="text-[var(--ink-blue)] font-semibold hover:underline min-h-[40px] px-1"
              >
                Edit program
              </button>
            </div>
          </div>
        </section>
      ) : scheduleMode === 'rolling' && inspectedDay && !inspectedDay.isToday ? (
        <section className="surface-card rounded-2xl p-5 space-y-2">
          <span className="px-2.5 py-0.5 rounded-lg text-xs font-semibold bg-[#3B82F6]/15 text-[var(--ink-blue)]">
            Mode Rolling
          </span>
          <h2 className="text-lg font-extrabold pt-1">{formatIndonesianDate(inspectedDay.dateStr)}</h2>
          <p className="text-xs text-secondary leading-relaxed">
            Mode Rolling aktif — latihan berikutnya otomatis mengikuti antrean setelah sesi sebelumnya selesai (tidak terikat hari tertentu).
          </p>
        </section>
      ) : (
        <section className="surface-card rounded-2xl p-5 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <span className="px-2.5 py-0.5 rounded-lg text-xs font-semibold bg-[#F59E0B]/15 text-[var(--ink-amber)]">
                {inspectedDay?.weekdayFull ?? 'Hari Ini'} · Rest Day
              </span>
              <h2 className="text-xl font-extrabold flex items-center gap-2 pt-1">
                <Coffee className="w-5 h-5 text-[var(--ink-amber)]" />
                <span>Hari Istirahat &amp; Pemulihan Otot</span>
              </h2>
              <p className="text-xs text-secondary leading-relaxed">
                Otot tumbuh saat pemulihan. Jaga target protein {profile.proteinTargetG} g/hari, tidur cukup, dan jalan santai 7.000–10.000 langkah.
              </p>
            </div>
            {!rolling.activeSession && inspectedDay && (
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Tetap mau latihan hari ini"
                  defaultValue=""
                  onChange={(e) => {
                    if (!e.target.value) return;
                    setDateScheduleOverride(inspectedDay.dateStr, e.target.value);
                  }}
                  className="min-h-[42px] px-3 rounded-xl elevated-card text-xs font-semibold"
                >
                  <option value="">Tetap mau latihan?</option>
                  {templates.map((t) => (
                    <option key={t.id} value={t.id}>
                      Jadwalkan {t.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Foto Bukti Hari Ini (Opsional, secondary style agar tidak bersaing dengan CTA utama) */}
      <PhotoCaptureControl
        recordedDate={inspectedDay?.dateStr ?? todayStr}
        sessionId={inspectedDay?.completedSessions[0]?.id ?? null}
        existingPhotos={inspectedDay?.photos ?? []}
        compact={(inspectedDay?.photos.length ?? 0) === 0}
        secondaryButtons
        title={`Foto Bukti (${inspectedDay?.isToday ? 'Hari Ini' : inspectedDay?.dateStr ?? todayStr})`}
      />

      {/* Grid: Quick Daily Check-in + Sesi Ke-6 Opsional */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <form
          onSubmit={handleSaveCheckin}
          className="lg:col-span-2 surface-card rounded-2xl p-4 sm:p-5 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-start gap-2.5">
              <ClipboardCheck className="w-4 h-4 text-[var(--ink-blue)] shrink-0 mt-1" />
              <div>
                <h2 className="text-base font-bold">Check-in Harian ({formatIndonesianDate(todayStr)})</h2>
                <p className="text-xs text-secondary">
                  Catat cepat dalam 10 detik untuk menjaga akurasi grafik 7-hari &amp; Smart Tips.
                </p>
              </div>
            </div>
            {checkinSaved && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--ink-emerald)]">
                <Check className="w-4 h-4" /> Tersimpan
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div>
              <label htmlFor="checkin-weight" className="flex items-center gap-1 text-xs text-secondary mb-1">
                <Scale className="w-3.5 h-3.5 text-[var(--ink-blue)] shrink-0" />
                <span>BB Pagi (kg)</span>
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
              <label htmlFor="checkin-protein" className="flex items-center gap-1 text-xs text-secondary mb-1">
                <Utensils className="w-3.5 h-3.5 text-[var(--ink-emerald)] shrink-0" />
                <span>Protein (g)</span>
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
              <label htmlFor="checkin-steps" className="flex items-center gap-1 text-xs text-secondary mb-1">
                <Footprints className="w-3.5 h-3.5 text-[var(--ink-amber)] shrink-0" />
                <span>Langkah</span>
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
              <label htmlFor="checkin-sleep" className="flex items-center gap-1 text-xs text-secondary mb-1">
                <Moon className="w-3.5 h-3.5 text-[var(--ink-blue)] shrink-0" />
                <span>Tidur (jam)</span>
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
              className="min-h-[44px] px-4 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] hover:border-[#3B82F6]/60 text-xs font-bold inline-flex items-center gap-1.5"
            >
              <Check className="w-3.5 h-3.5 text-[var(--ink-emerald)]" />
              <span>Simpan Check-in Hari Ini</span>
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
                <div className="flex items-center gap-1 text-secondary">
                  <Flame className="w-3.5 h-3.5 text-[var(--ink-amber)] shrink-0" />
                  <span>Kalori Recomp</span>
                </div>
                <div className="font-mono-num font-bold text-sm mt-0.5">
                  {profile.calorieTarget} kkal
                </div>
              </div>
              <div className="elevated-card rounded-xl p-2.5">
                <div className="flex items-center gap-1 text-secondary">
                  <Utensils className="w-3.5 h-3.5 text-[var(--ink-emerald)] shrink-0" />
                  <span>Protein Target</span>
                </div>
                <div className="font-mono-num font-bold text-sm text-[var(--ink-emerald)] mt-0.5">
                  {profile.proteinTargetG} g/hari
                </div>
              </div>
            </div>
          </div>

          {rolling.optionalTemplate && !rolling.activeSession && (
            <button
              type="button"
              onClick={() => {
                if (!confirmOptionalStart) {
                  setConfirmOptionalStart(true);
                  return;
                }
                handleStartTemplate(rolling.optionalTemplate!.id);
              }}
              className={`w-full min-h-[44px] px-3 rounded-xl border text-xs font-semibold flex items-center justify-between gap-2 ${
                confirmOptionalStart
                  ? 'border-[#3B82F6] bg-[#3B82F6]/15 text-[var(--ink-blue)]'
                  : 'elevated-card hover:border-[#3B82F6]/60'
              }`}
            >
              <span className="flex items-center gap-2 truncate">
                <Dumbbell className="w-4 h-4 text-[var(--ink-blue)] shrink-0" />
                <span className="truncate">
                  {confirmOptionalStart
                    ? 'Ketuk lagi untuk mulai Active Recovery'
                    : 'Mulai Sesi Opsional: Active Recovery'}
                </span>
              </span>
              <RotateCcw className="w-3.5 h-3.5 text-secondary shrink-0" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
