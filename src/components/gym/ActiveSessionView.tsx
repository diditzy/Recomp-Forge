import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, AlertTriangle, CheckCircle2, Eye, EyeOff, Footprints, Trash2, Trophy } from 'lucide-react';
import {
  addSetToExerciseInSession,
  completeWorkoutSession,
  saveSessionPhoto,
  softDeleteSession,
  softDeleteWorkoutSet,
  swapExerciseInSession,
  updateWorkoutSet,
} from '../../db/repository';
import { formatSessionDuration, getLocalDateString } from '../../lib/date';
export { formatSessionDuration };
import { useEscapeKey } from '../../hooks/useEscapeKey';
import {
  computeDoubleProgressionNudge,
  getLastSessionWorkingSetsForExercise,
} from '../../lib/progression';
import type {
  Exercise,
  SessionExerciseSlot,
  TemplateExercise,
  UserProfile,
  WorkoutSession,
  WorkoutSet,
} from '../../types/domain';
import { PhotoCaptureControl, type StagedPhotoDraft } from '../photos/PhotoCaptureControl';
import { ExerciseLoggerCard } from './ExerciseLoggerCard';
import { PlateCalcModal } from './PlateCalcModal';
import { QuickSwapModal } from './QuickSwapModal';

interface ActiveSessionViewProps {
  session: WorkoutSession;
  profile: UserProfile;
  exercises: Exercise[];
  templateExercises: TemplateExercise[];
  allSessions: WorkoutSession[];
  allSets: WorkoutSet[];
  onStartRestTimer: (seconds: number, exerciseName: string) => void;
  onStopRestTimer: () => void;
  onOpenExerciseDetail: (ex: Exercise) => void;
  onExitSessionView: () => void;
  onSessionCompleted: () => void;
}

export function ActiveSessionView({
  session,
  profile,
  exercises,
  templateExercises,
  allSessions,
  allSets,
  onStartRestTimer,
  onStopRestTimer,
  onOpenExerciseDetail,
  onExitSessionView,
  onSessionCompleted,
}: ActiveSessionViewProps) {
  const [elapsedSec, setElapsedSec] = useState(() => {
    const startMs = new Date(session.startedAt).getTime();
    return Number.isFinite(startMs) ? Math.max(0, Math.floor((Date.now() - startMs) / 1000)) : 0;
  });
  const [staleDismissed, setStaleDismissed] = useState(false);
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const [wakeLockNotice, setWakeLockNotice] = useState<string | null>(null);
  const wakeLockWantedRef = useRef(false);
  const wakeLockRef = useRef<{
    release: () => Promise<void>;
    addEventListener?: (evt: string, fn: () => void) => void;
  } | null>(null);

  const [swapTarget, setSwapTarget] = useState<Exercise | null>(null);
  const [plateCalcWeight, setPlateCalcWeight] = useState<number | null>(null);
  const [showFinishModal, setShowFinishModal] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [includeCardio, setIncludeCardio] = useState(true);
  const [cardioMinutes, setCardioMinutes] = useState('18');
  const [cardioIncline, setCardioIncline] = useState('10');
  const [cardioSpeed, setCardioSpeed] = useState('5');
  const [sessionNotes, setSessionNotes] = useState('');
  const [stagedPhotos, setStagedPhotos] = useState<StagedPhotoDraft[]>([]);

  useEscapeKey(showFinishModal, () => {
    setShowFinishModal(false);
    setConfirmDiscard(false);
  });

  useEffect(() => {
    const id = window.setInterval(() => {
      setElapsedSec(
        Math.max(0, Math.floor((Date.now() - new Date(session.startedAt).getTime()) / 1000)),
      );
    }, 1000);
    return () => window.clearInterval(id);
  }, [session.startedAt]);

  useEffect(() => {
    const onVisibility = async () => {
      if (document.visibilityState === 'visible' && wakeLockWantedRef.current) {
        try {
          const nav = navigator as unknown as {
            wakeLock?: {
              request: (type: 'screen') => Promise<{
                release: () => Promise<void>;
                addEventListener?: (evt: string, fn: () => void) => void;
              }>;
            };
          };
          if (nav.wakeLock) {
            const sentinel = await nav.wakeLock.request('screen');
            sentinel.addEventListener?.('release', () => setWakeLockActive(false));
            wakeLockRef.current = sentinel;
            setWakeLockActive(true);
          }
        } catch {
          setWakeLockActive(false);
        }
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      wakeLockWantedRef.current = false;
      wakeLockRef.current?.release().catch(() => {});
    };
  }, []);

  const toggleWakeLock = async () => {
    setWakeLockNotice(null);
    try {
      const nav = navigator as unknown as {
        wakeLock?: {
          request: (type: 'screen') => Promise<{
            release: () => Promise<void>;
            addEventListener?: (evt: string, fn: () => void) => void;
          }>;
        };
      };
      if (!nav.wakeLock) {
        setWakeLockNotice('Browser ini tidak mendukung Screen Wake Lock.');
        return;
      }
      if (wakeLockActive && wakeLockRef.current) {
        wakeLockWantedRef.current = false;
        await wakeLockRef.current.release();
        wakeLockRef.current = null;
        setWakeLockActive(false);
      } else {
        wakeLockWantedRef.current = true;
        const sentinel = await nav.wakeLock.request('screen');
        if (!wakeLockWantedRef.current) {
          sentinel.release().catch(() => {});
          return;
        }
        sentinel.addEventListener?.('release', () => setWakeLockActive(false));
        wakeLockRef.current = sentinel;
        setWakeLockActive(true);
      }
    } catch {
      wakeLockWantedRef.current = false;
      setWakeLockActive(false);
      setWakeLockNotice('Tidak bisa mengaktifkan layar aktif di mode ini.');
    }
  };

  const exerciseMap = useMemo(() => new Map(exercises.map((e) => [e.id, e])), [exercises]);
  const sessionSets = useMemo(
    () => allSets.filter((st) => st.sessionId === session.id && st.deletedAt === null),
    [allSets, session.id],
  );

  const orderedExerciseIds = useMemo(() => {
    const ids = session.exerciseOrderIds ? [...session.exerciseOrderIds] : [];
    for (const st of sessionSets) {
      if (!ids.includes(st.exerciseId)) ids.push(st.exerciseId);
    }
    return ids;
  }, [session.exerciseOrderIds, sessionSets]);

  const slotMetaByExercise = useMemo(() => {
    const map = new Map<string, SessionExerciseSlot>();
    if (session.sessionSlots) {
      for (const slot of session.sessionSlots) {
        map.set(slot.exerciseId, slot);
      }
    }
    if (session.templateId) {
      for (const te of templateExercises) {
        if (te.templateId === session.templateId && !map.has(te.exerciseId)) {
          map.set(te.exerciseId, {
            exerciseId: te.exerciseId,
            supersetGroup: te.supersetGroup,
            targetSets: te.targetSets,
            repMin: te.repMin,
            repMax: te.repMax,
            targetRirMin: te.targetRirMin,
            targetRirMax: te.targetRirMax,
            restSeconds: te.restSeconds,
          });
        }
      }
    }
    return map;
  }, [session.sessionSlots, session.templateId, templateExercises]);

  const lastWorkingSetsByExercise = useMemo(() => {
    const map = new Map<string, WorkoutSet[]>();
    for (const exId of orderedExerciseIds) {
      map.set(exId, getLastSessionWorkingSetsForExercise(exId, allSessions, allSets));
    }
    return map;
  }, [orderedExerciseIds, allSessions, allSets]);

  const completedSetsCount = sessionSets.filter((s) => s.isCompleted).length;
  const totalVolumeKg = sessionSets
    .filter((s) => s.isCompleted && s.setType === 'working')
    .reduce((acc, s) => acc + s.weightKg * s.reps, 0);

  const handleApplySuggestedWeight = async (exerciseId: string, weightKg: number) => {
    const pending = sessionSets.filter(
      (s) => s.exerciseId === exerciseId && !s.isCompleted && s.setType === 'working',
    );
    for (const st of pending) {
      await updateWorkoutSet(st.id, { weightKg });
    }
  };

  const handleFinishSession = async () => {
    const mins = Math.max(0, Math.round(Number(cardioMinutes) || 0));
    const inc = Math.max(0, Number(cardioIncline) || 0);
    const spd = Math.max(0, Number(cardioSpeed) || 0);
    await completeWorkoutSession(session.id, {
      cardioType: includeCardio ? 'Incline Walk' : null,
      cardioMinutes: includeCardio ? mins : null,
      cardioIncline: includeCardio ? inc : null,
      cardioSpeed: includeCardio ? spd : null,
      notes: sessionNotes.trim() || null,
    });
    const recordedDate = getLocalDateString();
    const pendingDrafts = [...stagedPhotos];
    for (const draft of pendingDrafts) {
      await saveSessionPhoto({
        sessionId: session.id,
        recordedDate,
        caption: draft.caption,
        mimeType: draft.mimeType,
        dataUrl: draft.dataUrl,
        width: draft.width,
        height: draft.height,
        sizeBytes: draft.sizeBytes,
      });
      setStagedPhotos((prev) => prev.filter((p) => p.tempId !== draft.tempId));
    }
    onStopRestTimer();
    setShowFinishModal(false);
    onSessionCompleted();
  };

  const handleDiscardSession = async () => {
    if (!confirmDiscard) {
      setConfirmDiscard(true);
      return;
    }
    await softDeleteSession(session.id);
    onStopRestTimer();
    setShowFinishModal(false);
    setConfirmDiscard(false);
    onExitSessionView();
  };

  const isStaleSession =
    elapsedSec > 3 * 3600 || (elapsedSec > 1800 && completedSetsCount === 0);

  return (
    <div className="space-y-4 pb-20">
      {/* Sticky Session Control Bar */}
      <div className="surface-card rounded-2xl p-3 sm:p-4 sticky top-safe lg:top-4 z-20 shadow-lg space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <button
              type="button"
              onClick={onExitSessionView}
              aria-label="Minimalkan sesi dan kembali ke Hari Ini"
              title="Minimalkan sesi"
              className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl elevated-card flex items-center justify-center shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 min-w-0">
                <h1 className="text-sm sm:text-base font-extrabold truncate">
                  {session.sessionName}
                </h1>
                {session.isDeload && (
                  <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-[#F59E0B]/15 text-[var(--ink-amber)] shrink-0">
                    Deload
                  </span>
                )}
              </div>
              <div className="text-xs text-secondary font-mono-num flex items-center gap-1.5 truncate">
                <span>{formatSessionDuration(elapsedSec)}</span>
                <span>·</span>
                <span>
                  {completedSetsCount}/{sessionSets.length} set
                </span>
                <span className="hidden sm:inline">·</span>
                <span className="hidden sm:inline">
                  {Math.round(totalVolumeKg).toLocaleString('id-ID')} kg vol
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleDiscardSession}
              aria-label={confirmDiscard ? 'Konfirmasi buang sesi ini' : 'Batalkan & buang sesi ini'}
              title={confirmDiscard ? 'Ketuk lagi untuk menghapus sesi' : 'Batalkan sesi'}
              className={`min-h-[42px] px-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1 ${
                confirmDiscard
                  ? 'border-[#F43F5E]/60 bg-[#F43F5E]/15 text-[var(--ink-rose)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-secondary hover:text-[var(--ink-rose)]'
              }`}
            >
              <Trash2 className="w-4 h-4" />
              {confirmDiscard && <span>Buang?</span>}
            </button>
            <button
              type="button"
              onClick={toggleWakeLock}
              aria-label="Jaga layar tetap menyala selama latihan"
              aria-pressed={wakeLockActive}
              title="Jaga layar tetap menyala selama latihan"
              className={`min-h-[42px] min-w-[42px] px-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 ${
                wakeLockActive
                  ? 'border-[#10B981]/50 bg-[#10B981]/15 text-[var(--ink-emerald)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-secondary'
              }`}
            >
              {wakeLockActive ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
              <span className="hidden sm:inline">Layar Aktif</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setConfirmDiscard(false);
                if (completedSetsCount === 0) setIncludeCardio(false);
                setShowFinishModal(true);
              }}
              className="min-h-[42px] px-3 sm:px-4 rounded-xl bg-[var(--btn-emerald-bg)] hover:bg-[var(--btn-emerald-hover)] text-white text-xs sm:text-sm font-bold flex items-center gap-1.5"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Selesai</span>
            </button>
          </div>
        </div>

        {wakeLockNotice && (
          <p role="status" className="text-[11px] text-[var(--ink-amber)] px-1">
            {wakeLockNotice}
          </p>
        )}
      </div>

      {/* Peringatan Sesi Lama / Salah Klik */}
      {isStaleSession && !staleDismissed && (
        <div className="rounded-2xl border border-[#F59E0B]/45 bg-[#F59E0B]/12 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <AlertTriangle className="w-5 h-5 text-[var(--ink-amber)] shrink-0 mt-0.5" />
            <div className="min-w-0">
              <div className="text-sm font-bold text-[var(--ink-amber)]">
                Sesi ini sudah terbuka {formatSessionDuration(elapsedSec)} ({completedSetsCount}/{sessionSets.length} set)
              </div>
              <p className="text-xs text-secondary mt-0.5">
                Kalau tadi cuma salah klik atau lupa menutup sesi, kamu bisa langsung membuangnya.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleDiscardSession}
              className="min-h-[40px] px-3.5 rounded-xl bg-[#F43F5E]/15 border border-[#F43F5E]/40 text-[var(--ink-rose)] text-xs font-bold"
            >
              {confirmDiscard ? 'Konfirmasi Buang?' : 'Buang Sesi'}
            </button>
            <button
              type="button"
              onClick={() => setStaleDismissed(true)}
              className="min-h-[40px] px-3 rounded-xl elevated-card text-xs font-semibold"
            >
              Lanjutkan
            </button>
          </div>
        </div>
      )}

      {/* Daftar Kartu Gerakan */}
      <div className="space-y-4">
        {orderedExerciseIds.map((exId, idx) => {
          const ex = exerciseMap.get(exId);
          if (!ex) return null;
          const slot = slotMetaByExercise.get(exId) ?? null;
          const setsForEx = sessionSets.filter((s) => s.exerciseId === exId);
          const lastWorkingSets = lastWorkingSetsByExercise.get(exId) ?? [];
          const nudge = computeDoubleProgressionNudge(
            ex,
            slot ?? {
              repMin: ex.category === 'compound' ? 8 : 10,
              repMax: ex.category === 'compound' ? 10 : 15,
              targetRirMin: ex.category === 'compound' ? 1 : 0,
              targetSets: 3,
            },
            lastWorkingSets,
          );

          let supersetLabel: string | null = null;
          let isLastInSuperset = true;
          if (slot?.supersetGroup) {
            const sameGroup = orderedExerciseIds.filter(
              (id) => slotMetaByExercise.get(id)?.supersetGroup === slot.supersetGroup,
            );
            const pos = sameGroup.indexOf(exId);
            supersetLabel = `${slot.supersetGroup}${pos + 1}`;
            isLastInSuperset = pos === sameGroup.length - 1;
          }

          return (
            <ExerciseLoggerCard
              key={exId}
              indexNumber={idx + 1}
              exercise={ex}
              slotMeta={slot}
              sets={setsForEx}
              lastWorkingSets={lastWorkingSets}
              nudge={nudge}
              isDeload={session.isDeload}
              supersetLabel={supersetLabel}
              isLastInSuperset={isLastInSuperset}
              onUpdateSet={async (setId, patch, restToStart) => {
                await updateWorkoutSet(setId, patch);
                if (restToStart !== null) {
                  onStartRestTimer(restToStart, ex.name);
                }
              }}
              onApplySuggestedWeight={handleApplySuggestedWeight}
              onAddSet={async (exerciseId, setType) => {
                await addSetToExerciseInSession(session.id, exerciseId, setType);
              }}
              onDeleteSet={async (setId) => {
                await softDeleteWorkoutSet(setId);
              }}
              onOpenSwap={(targetEx) => setSwapTarget(targetEx)}
              onOpenInfo={onOpenExerciseDetail}
              onOpenPlateCalc={(w) => setPlateCalcWeight(w)}
            />
          );
        })}
      </div>

      {/* Modal Quick Swap */}
      {swapTarget && (
        <QuickSwapModal
          currentExercise={swapTarget}
          allExercises={exercises}
          onClose={() => setSwapTarget(null)}
          onConfirmSwap={async (newExerciseId, alsoTemplate) => {
            await swapExerciseInSession(session.id, swapTarget.id, newExerciseId, alsoTemplate);
            setSwapTarget(null);
          }}
        />
      )}

      {/* Modal Plate Calculator */}
      {plateCalcWeight !== null && (
        <PlateCalcModal
          initialWeightKg={plateCalcWeight}
          barWeightKg={profile.barbellWeightKg}
          availablePlates={profile.availablePlates}
          onClose={() => setPlateCalcWeight(null)}
        />
      )}

      {/* Modal Selesaikan Sesi */}
      {showFinishModal && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Selesaikan Sesi Latihan"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setShowFinishModal(false);
              setConfirmDiscard(false);
            }
          }}
        >
          <div className="surface-card w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-[#10B981]/15 text-[var(--ink-emerald)] flex items-center justify-center">
                <Trophy className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold">Ringkasan &amp; Simpan Sesi</h3>
                <p className="text-xs text-secondary">
                  {completedSetsCount} set selesai · Total volume{' '}
                  {Math.round(totalVolumeKg).toLocaleString('id-ID')} kg
                </p>
              </div>
            </div>

            {/* Cardio Incline Walk Opsional */}
            <div className="elevated-card rounded-xl p-3.5 space-y-3">
              <label className="flex items-center justify-between gap-2 min-h-[36px] cursor-pointer">
                <span className="text-sm font-semibold flex items-center gap-2">
                  <Footprints className="w-4 h-4 text-[var(--ink-blue)]" />
                  <span>Incline Walk (Cardio Recomp)</span>
                </span>
                <input
                  type="checkbox"
                  checked={includeCardio}
                  onChange={(e) => setIncludeCardio(e.target.checked)}
                  className="w-4 h-4 accent-[#2563EB]"
                />
              </label>
              {includeCardio && (
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label htmlFor="finish-cardio-min" className="block text-[11px] text-secondary mb-1">
                      Menit
                    </label>
                    <input
                      id="finish-cardio-min"
                      type="number"
                      value={cardioMinutes}
                      onChange={(e) => setCardioMinutes(e.target.value)}
                      className="w-full min-h-[44px] px-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] font-mono-num text-sm font-semibold text-center"
                    />
                  </div>
                  <div>
                    <label htmlFor="finish-cardio-inc" className="block text-[11px] text-secondary mb-1">
                      Incline (%)
                    </label>
                    <input
                      id="finish-cardio-inc"
                      type="number"
                      step="0.5"
                      value={cardioIncline}
                      onChange={(e) => setCardioIncline(e.target.value)}
                      className="w-full min-h-[44px] px-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] font-mono-num text-sm font-semibold text-center"
                    />
                  </div>
                  <div>
                    <label htmlFor="finish-cardio-spd" className="block text-[11px] text-secondary mb-1">
                      Speed (km/j)
                    </label>
                    <input
                      id="finish-cardio-spd"
                      type="number"
                      step="0.5"
                      value={cardioSpeed}
                      onChange={(e) => setCardioSpeed(e.target.value)}
                      className="w-full min-h-[44px] px-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] font-mono-num text-sm font-semibold text-center"
                    />
                  </div>
                </div>
              )}
            </div>

            <div>
              <label htmlFor="finish-session-notes" className="block text-xs text-secondary mb-1">
                Catatan Sesi (Opsional)
              </label>
              <textarea
                id="finish-session-notes"
                rows={2}
                value={sessionNotes}
                onChange={(e) => setSessionNotes(e.target.value)}
                placeholder="Mis. Bahu terasa aman, Incline DB naik 2 kg lancar..."
                className="w-full p-3 rounded-xl elevated-card text-sm focus:outline-none focus:border-[#3B82F6]"
              />
            </div>

            <PhotoCaptureControl
              stagedPhotos={stagedPhotos}
              onAddStagedPhoto={(draft) => setStagedPhotos((prev) => [...prev, draft])}
              onRemoveStagedPhoto={(tempId) =>
                setStagedPhotos((prev) => prev.filter((p) => p.tempId !== tempId))
              }
              title="Foto Bukti Latihan"
            />

            {completedSetsCount === 0 && (
              <div className="rounded-xl border border-[#F59E0B]/45 bg-[#F59E0B]/12 px-3 py-2 text-xs text-[var(--ink-amber)]">
                Belum ada set yang dicentang selesai. Kalau tadi hanya salah klik mulai, sebaiknya klik <strong>Batalkan &amp; hapus sesi ini</strong> di bawah.
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2">
              <button
                type="button"
                onClick={handleFinishSession}
                className="flex-1 min-h-[44px] rounded-xl bg-[var(--btn-emerald-bg)] hover:bg-[var(--btn-emerald-hover)] text-white font-bold text-sm"
              >
                Simpan &amp; Selesaikan Sesi
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowFinishModal(false);
                  setConfirmDiscard(false);
                }}
                className="min-h-[44px] px-4 rounded-xl elevated-card text-sm font-semibold"
              >
                Lanjut Latihan
              </button>
            </div>

            <button
              type="button"
              onClick={handleDiscardSession}
              className={`w-full min-h-[44px] rounded-xl text-xs font-semibold ${
                confirmDiscard
                  ? 'bg-[#F43F5E]/15 text-[var(--ink-rose)] border border-[#F43F5E]/40'
                  : 'text-[var(--ink-rose)] hover:underline'
              }`}
            >
              {confirmDiscard
                ? 'Ketuk sekali lagi untuk konfirmasi hapus sesi ini'
                : 'Batalkan & hapus sesi ini'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
