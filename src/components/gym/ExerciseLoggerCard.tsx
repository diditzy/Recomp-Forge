import { useEffect, useState } from 'react';
import { ArrowLeftRight, Check, Disc, Info, Plus, Trash2 } from 'lucide-react';
import type {
  DoubleProgressionNudge,
  Exercise,
  SessionExerciseSlot,
  SetType,
  WorkoutSet,
} from '../../types/domain';

interface SetRowProps {
  st: WorkoutSet;
  setBadge: string;
  prevRef: WorkoutSet | null;
  restSecondsToStart: number | null;
  onUpdateSet: (
    setId: string,
    patch: Partial<Pick<WorkoutSet, 'weightKg' | 'reps' | 'rir' | 'setType' | 'isCompleted'>>,
    restSecondsToStart: number | null,
  ) => void;
}

function SetRow({ st, setBadge, prevRef, restSecondsToStart, onUpdateSet }: SetRowProps) {
  const [weightDraft, setWeightDraft] = useState(String(st.weightKg));
  const [repsDraft, setRepsDraft] = useState(String(st.reps));

  useEffect(() => {
    setWeightDraft(String(st.weightKg));
  }, [st.id, st.weightKg]);

  useEffect(() => {
    setRepsDraft(String(st.reps));
  }, [st.id, st.reps]);

  const parseWeight = () => {
    const n = Number(weightDraft);
    return Number.isFinite(n) && n >= 0 ? n : st.weightKg;
  };

  const parseReps = () => {
    const n = Math.round(Number(repsDraft));
    return Number.isFinite(n) && n >= 0 ? n : st.reps;
  };

  const commitWeight = () => {
    const next = parseWeight();
    setWeightDraft(String(next));
    if (next !== st.weightKg) {
      onUpdateSet(st.id, { weightKg: next }, null);
    }
  };

  const commitReps = () => {
    const next = parseReps();
    setRepsDraft(String(next));
    if (next !== st.reps) {
      onUpdateSet(st.id, { reps: next }, null);
    }
  };

  const handleToggleDone = () => {
    const nextDone = !st.isCompleted;
    const weightKg = parseWeight();
    const reps = parseReps();
    onUpdateSet(
      st.id,
      { weightKg, reps, isCompleted: nextDone },
      nextDone ? restSecondsToStart : null,
    );
  };

  return (
    <div
      className={`grid grid-cols-[44px_minmax(0,1fr)_minmax(0,1fr)_56px_44px] gap-1.5 items-center rounded-xl p-1 transition-colors ${
        st.isCompleted
          ? 'bg-[#10B981]/12 border border-[#10B981]/35'
          : 'bg-[var(--bg-elevated)] border border-[var(--border-subtle)]'
      }`}
    >
      {/* Tipe Set */}
      <div className="flex flex-col items-center gap-0.5">
        <button
          type="button"
          onClick={() => {
            const nextType: SetType =
              st.setType === 'working'
                ? 'warmup'
                : st.setType === 'warmup'
                  ? 'dropset'
                  : 'working';
            onUpdateSet(st.id, { setType: nextType }, null);
          }}
          aria-label={`Ubah tipe set ${setBadge} (saat ini ${st.setType})`}
          title="Ketuk untuk ubah tipe set (Working / Warmup / Dropset)"
          className={`min-h-[44px] min-w-[44px] rounded-lg bg-[var(--bg-surface)] border font-mono-num text-xs font-bold flex items-center justify-center ${
            st.setType === 'warmup'
              ? 'border-[#F59E0B]/50 text-[var(--ink-amber)]'
              : st.setType === 'dropset'
                ? 'border-[#F43F5E]/50 text-[var(--ink-rose)]'
                : 'border-[var(--border-subtle)] text-[var(--ink-primary)]'
          }`}
        >
          <span>{setBadge}</span>
        </button>
        {prevRef && (
          <button
            type="button"
            onClick={() =>
              onUpdateSet(st.id, { weightKg: prevRef.weightKg, reps: prevRef.reps }, null)
            }
            title={`Isi otomatis dari sesi lalu (${prevRef.weightKg} kg × ${prevRef.reps})`}
            className="text-[9px] font-mono-num text-[var(--ink-blue)] hover:underline leading-none truncate max-w-[44px]"
          >
            {prevRef.weightKg}×{prevRef.reps}
          </button>
        )}
      </div>

      {/* Beban kg */}
      <input
        type="number"
        inputMode="decimal"
        step="0.5"
        min="0"
        aria-label={`Beban kg set ${setBadge}`}
        value={weightDraft}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => setWeightDraft(e.target.value)}
        onBlur={commitWeight}
        className="w-full min-w-0 min-h-[44px] px-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] font-mono-num text-sm font-bold text-center focus:outline-none focus:border-[#3B82F6]"
      />

      {/* Rep */}
      <input
        type="number"
        inputMode="numeric"
        min="0"
        aria-label={`Repetisi set ${setBadge}`}
        value={repsDraft}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => setRepsDraft(e.target.value)}
        onBlur={commitReps}
        className="w-full min-w-0 min-h-[44px] px-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] font-mono-num text-sm font-bold text-center focus:outline-none focus:border-[#3B82F6]"
      />

      {/* RIR */}
      <select
        aria-label={`RIR set ${setBadge}`}
        value={st.rir === null ? '' : String(st.rir)}
        onChange={(e) =>
          onUpdateSet(
            st.id,
            { rir: e.target.value === '' ? null : Number(e.target.value) },
            null,
          )
        }
        className="w-full min-w-0 min-h-[44px] px-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] font-mono-num text-xs font-semibold text-center focus:outline-none focus:border-[#3B82F6]"
      >
        <option value="">-</option>
        <option value="0">0</option>
        <option value="0.5">0.5</option>
        <option value="1">1</option>
        <option value="2">2</option>
        <option value="3">3+</option>
      </select>

      {/* Centang Set */}
      <button
        type="button"
        onClick={handleToggleDone}
        aria-label={st.isCompleted ? `Batalkan selesai set ${setBadge}` : `Selesaikan set ${setBadge}`}
        className={`w-11 h-11 rounded-lg flex items-center justify-center transition-colors ${
          st.isCompleted
            ? 'bg-[var(--btn-emerald-bg)] text-white'
            : 'bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-secondary hover:border-[#3B82F6]'
        }`}
      >
        <Check className="w-5 h-5" />
      </button>
    </div>
  );
}

interface ExerciseLoggerCardProps {
  indexNumber: number;
  exercise: Exercise;
  slotMeta: SessionExerciseSlot | null;
  sets: WorkoutSet[];
  lastWorkingSets: WorkoutSet[];
  nudge: DoubleProgressionNudge;
  isDeload: boolean;
  supersetLabel?: string | null;
  isLastInSuperset?: boolean;
  onUpdateSet: (
    setId: string,
    patch: Partial<Pick<WorkoutSet, 'weightKg' | 'reps' | 'rir' | 'setType' | 'isCompleted'>>,
    restSecondsToStart: number | null,
  ) => void;
  onApplySuggestedWeight: (exerciseId: string, weightKg: number) => void;
  onAddSet: (exerciseId: string, setType: SetType) => void;
  onDeleteSet: (setId: string) => void;
  onOpenSwap: (exercise: Exercise) => void;
  onOpenInfo: (exercise: Exercise) => void;
  onOpenPlateCalc: (weightKg: number) => void;
}

export function ExerciseLoggerCard({
  indexNumber,
  exercise,
  slotMeta,
  sets,
  lastWorkingSets,
  nudge,
  isDeload,
  supersetLabel,
  isLastInSuperset = true,
  onUpdateSet,
  onApplySuggestedWeight,
  onAddSet,
  onDeleteSet,
  onOpenSwap,
  onOpenInfo,
  onOpenPlateCalc,
}: ExerciseLoggerCardProps) {
  const [confirmDeleteLast, setConfirmDeleteLast] = useState(false);
  const restSeconds = slotMeta?.restSeconds ?? exercise.defaultRestSec;
  const effectiveRestForTimer = !isLastInSuperset ? null : restSeconds > 0 ? restSeconds : null;

  const repRangeLabel = slotMeta
    ? `${slotMeta.repMin}–${slotMeta.repMax} rep`
    : '8–12 rep';
  const rirLabel = isDeload
    ? 'RIR 2–3 (Deload)'
    : slotMeta
      ? slotMeta.targetRirMin === slotMeta.targetRirMax
        ? `RIR ${slotMeta.targetRirMin}`
        : `RIR ${slotMeta.targetRirMin}–${slotMeta.targetRirMax}`
      : 'RIR 1–2';

  const nudgeStyles = {
    increase_weight: 'border-[#10B981]/40 bg-[#10B981]/12 text-[var(--ink-emerald)]',
    add_reps: 'border-[#3B82F6]/40 bg-[#3B82F6]/12 text-[var(--ink-blue)]',
    hold_or_evaluate: 'border-[#F59E0B]/40 bg-[#F59E0B]/12 text-[var(--ink-amber)]',
    first_session: 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-secondary',
  }[nudge.status];

  const sortedSets = [...sets].sort((a, b) => a.setOrder - b.setOrder);
  const workingPreviewWeight = sortedSets.find((s) => s.setType === 'working')?.weightKg ?? 0;
  const isBarbellLike =
    exercise.equipment.toLowerCase().includes('barbell') ||
    exercise.equipment.toLowerCase().includes('smith');

  let workingIdx = 0;

  return (
    <section className="surface-card rounded-2xl p-4 space-y-3">
      {/* Header Kartu Gerakan */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5 mb-1">
            <span className="font-mono-num text-xs font-bold px-2 py-0.5 rounded-md bg-[#3B82F6]/15 text-[var(--ink-blue)]">
              #{indexNumber}
            </span>
            {supersetLabel && (
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-[#F59E0B]/15 text-[var(--ink-amber)]">
                Superset {supersetLabel}
              </span>
            )}
            <span className="text-xs text-secondary">{exercise.equipment}</span>
            <span className="text-xs text-secondary">· {repRangeLabel} · {rirLabel}</span>
            <span className="text-[11px] font-mono-num text-secondary">
              · {!isLastInSuperset ? 'Lanjut pasangan (tanpa rest)' : `Rest ${restSeconds} dtk`}
            </span>
          </div>
          <h2 className="text-base font-bold leading-snug">{exercise.name}</h2>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {isBarbellLike && (
            <button
              type="button"
              onClick={() => onOpenPlateCalc(workingPreviewWeight)}
              aria-label={`Kalkulator piringan untuk ${exercise.name}`}
              title="Kalkulator Piringan Barbel"
              className="w-11 h-11 rounded-xl elevated-card flex items-center justify-center text-secondary hover:text-[var(--ink-blue)]"
            >
              <Disc className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => onOpenSwap(exercise)}
            aria-label={`Ganti gerakan ${exercise.name}`}
            title="Quick Swap"
            className="w-11 h-11 rounded-xl elevated-card flex items-center justify-center text-secondary hover:text-[var(--ink-blue)]"
          >
            <ArrowLeftRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onOpenInfo(exercise)}
            aria-label={`Detail dan form cues ${exercise.name}`}
            title="Detail Gerakan & Peta Otot"
            className="w-11 h-11 rounded-xl elevated-card flex items-center justify-center text-secondary hover:text-[var(--ink-blue)]"
          >
            <Info className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Auto Double-Progression Nudge */}
      {nudge.status === 'first_session' ? (
        <div className={`rounded-xl border px-3 py-2 text-[11px] flex items-center justify-between gap-2 ${nudgeStyles}`}>
          <span className="font-semibold">{nudge.headline}</span>
          <span className="opacity-85 truncate">Isi beban awal untuk acuan progresi</span>
        </div>
      ) : (
        <div className={`rounded-xl border px-3 py-2.5 text-xs space-y-1.5 ${nudgeStyles}`}>
          <div className="font-bold flex flex-wrap items-center justify-between gap-2">
            <span>{nudge.headline}</span>
            {nudge.lastSessionSummary && (
              <span className="font-mono-num text-[11px] opacity-90">
                Lalu: {nudge.lastSessionSummary}
              </span>
            )}
          </div>
          <p className="opacity-95 leading-relaxed">{nudge.detail}</p>
          {nudge.status === 'increase_weight' && nudge.suggestedWeightKg !== null && (
            <button
              type="button"
              onClick={() => onApplySuggestedWeight(exercise.id, nudge.suggestedWeightKg!)}
              className="min-h-[36px] px-3 py-1 rounded-lg bg-[var(--bg-surface)] border border-current text-[11px] font-bold hover:opacity-90"
            >
              Terapkan {nudge.suggestedWeightKg} kg ke set belum selesai
            </button>
          )}
        </div>
      )}

      {/* Tabel Set (Compact 1-hand friendly) */}
      <div className="space-y-2">
        <div className="grid grid-cols-[44px_minmax(0,1fr)_minmax(0,1fr)_56px_44px] gap-1.5 px-1 text-[11px] font-semibold text-secondary">
          <span>Set</span>
          <span>Beban (kg)</span>
          <span>Rep</span>
          <span>RIR</span>
          <span className="text-center">OK</span>
        </div>

        {sortedSets.map((st) => {
          if (st.setType === 'working') workingIdx += 1;
          const prevRef =
            st.setType === 'working'
              ? lastWorkingSets[workingIdx - 1] ?? lastWorkingSets[lastWorkingSets.length - 1] ?? null
              : null;

          const setBadge =
            st.setType === 'warmup' ? 'W' : st.setType === 'dropset' ? 'D' : String(workingIdx);

          return (
            <SetRow
              key={st.id}
              st={st}
              setBadge={setBadge}
              prevRef={prevRef}
              restSecondsToStart={effectiveRestForTimer}
              onUpdateSet={onUpdateSet}
            />
          );
        })}
      </div>

      {/* Footer Aksi Set */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onAddSet(exercise.id, 'working')}
            className="min-h-[44px] px-3.5 rounded-xl elevated-card text-xs font-semibold flex items-center gap-1.5 hover:border-[#3B82F6]/60"
          >
            <Plus className="w-3.5 h-3.5 text-[var(--ink-blue)]" />
            <span>Tambah Set</span>
          </button>
          <button
            type="button"
            onClick={() => onAddSet(exercise.id, 'warmup')}
            className="min-h-[44px] px-3.5 rounded-xl elevated-card text-xs font-medium text-secondary hover:text-[var(--ink-primary)]"
          >
            + Warm-up
          </button>
        </div>

        {sortedSets.length > 1 && (
          <button
            type="button"
            onClick={() => {
              const lastSet = sortedSets[sortedSets.length - 1];
              if (lastSet.isCompleted && !confirmDeleteLast) {
                setConfirmDeleteLast(true);
                return;
              }
              setConfirmDeleteLast(false);
              onDeleteSet(lastSet.id);
            }}
            aria-label={
              confirmDeleteLast
                ? `Konfirmasi hapus set terakhir ${exercise.name}`
                : `Hapus set terakhir ${exercise.name}`
            }
            className={`min-h-[44px] px-3 rounded-xl text-xs font-semibold flex items-center gap-1 ${
              confirmDeleteLast
                ? 'bg-[#F43F5E]/15 text-[var(--ink-rose)] border border-[#F43F5E]/40'
                : 'text-secondary hover:text-[var(--ink-rose)]'
            }`}
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{confirmDeleteLast ? 'Hapus?' : 'Hapus Set'}</span>
          </button>
        )}
      </div>
    </section>
  );
}
