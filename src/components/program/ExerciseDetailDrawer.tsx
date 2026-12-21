import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Award, CheckCircle2, Dumbbell, X } from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { getMuscleLabel } from '../../data/seedExercises';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import { computeExercisePRs } from '../../lib/progression';
import type { Exercise, MuscleGroup, WorkoutSession, WorkoutSet } from '../../types/domain';
import { MuscleMapSvg } from '../muscle/MuscleMapSvg';

interface ExerciseDetailDrawerProps {
  exercise: Exercise;
  allExercises: Exercise[];
  sessions: WorkoutSession[];
  sets: WorkoutSet[];
  onClose: () => void;
  onSelectExercise: (ex: Exercise) => void;
}

export function ExerciseDetailDrawer({
  exercise,
  allExercises,
  sessions,
  sets,
  onClose,
  onSelectExercise,
}: ExerciseDetailDrawerProps) {
  const [inspectedMuscle, setInspectedMuscle] = useState<MuscleGroup | null>(null);
  const prs = computeExercisePRs(exercise.id, sessions, sets);
  useEscapeKey(true, onClose);

  useEffect(() => {
    setInspectedMuscle(null);
  }, [exercise.id]);

  const swapExercises = exercise.swapIds
    .map((id) => allExercises.find((e) => e.id === id))
    .filter((e): e is Exercise => Boolean(e));

  const relatedByInspectedMuscle = useMemo(() => {
    if (!inspectedMuscle) return [];
    return allExercises
      .filter(
        (e) =>
          e.id !== exercise.id &&
          (e.primaryMuscles.includes(inspectedMuscle) ||
            e.secondaryMuscles.includes(inspectedMuscle)),
      )
      .sort((a, b) => {
        const aPrim = a.primaryMuscles.includes(inspectedMuscle) ? 0 : 1;
        const bPrim = b.primaryMuscles.includes(inspectedMuscle) ? 0 : 1;
        return aPrim - bPrim;
      })
      .slice(0, 4);
  }, [allExercises, exercise.id, inspectedMuscle]);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={`Detail gerakan ${exercise.name}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="surface-card w-full max-w-xl h-full overflow-y-auto px-5 sm:px-6 pt-[calc(1.25rem+env(safe-area-inset-top,0px))] pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))] space-y-5 border-l border-[var(--border-subtle)]">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span className="px-2 py-0.5 rounded-md text-xs font-semibold bg-[#3B82F6]/15 text-[var(--ink-blue)]">
                {exercise.category === 'compound' ? 'Compound' : 'Isolasi'}
              </span>
              <span className="px-2 py-0.5 rounded-md text-xs font-medium elevated-card text-secondary">
                {exercise.equipment}
              </span>
              <span className="px-2 py-0.5 rounded-md text-xs font-mono-num elevated-card text-secondary">
                Rest {exercise.defaultRestSec} dtk
              </span>
            </div>
            <h2 className="text-xl font-bold leading-tight">{exercise.name}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup detail gerakan"
            className="w-11 h-11 rounded-xl elevated-card flex items-center justify-center shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Peta Otot Interaktif */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold">Peta Otot Target</h3>
            <span className="text-[11px] text-secondary">Ketuk otot untuk eksplor gerakan</span>
          </div>
          <MuscleMapSvg
            mode="exercise"
            compact
            primaryMuscles={exercise.primaryMuscles}
            secondaryMuscles={exercise.secondaryMuscles}
            selectedMuscle={inspectedMuscle}
            onSelectMuscle={(m) => setInspectedMuscle((curr) => (curr === m ? null : m))}
          />

          {inspectedMuscle && (
            <div className="elevated-card rounded-xl p-3 space-y-2 border-[#3B82F6]/35">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold flex items-center gap-1.5">
                  <Dumbbell className="w-3.5 h-3.5 text-[var(--ink-blue)]" />
                  <span>Gerakan untuk {getMuscleLabel(inspectedMuscle)}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setInspectedMuscle(null)}
                  className="text-[11px] text-secondary hover:text-[var(--ink-primary)]"
                >
                  Tutup
                </button>
              </div>
              {relatedByInspectedMuscle.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {relatedByInspectedMuscle.map((rel) => (
                    <button
                      key={rel.id}
                      type="button"
                      onClick={() => onSelectExercise(rel)}
                      className="min-h-[36px] px-2.5 py-1 rounded-lg surface-card text-xs font-semibold hover:border-[#3B82F6]/60"
                    >
                      {rel.name}
                    </button>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-secondary">Belum ada gerakan lain di katalog.</p>
              )}
            </div>
          )}
        </div>

        {/* Form Cues */}
        <div className="elevated-card rounded-xl p-4 space-y-2.5">
          <h3 className="text-sm font-bold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[var(--ink-emerald)]" />
            <span>Panduan Eksekusi (Form Cues)</span>
          </h3>
          <ul className="space-y-2 text-sm text-secondary">
            {exercise.formCues.map((cue, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <span className="font-mono-num text-xs font-bold text-[var(--ink-blue)] mt-0.5">
                  {idx + 1}.
                </span>
                <span>{cue}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Kesalahan Umum */}
        {exercise.commonMistakes.length > 0 && (
          <div className="elevated-card rounded-xl p-4 space-y-2">
            <h3 className="text-sm font-bold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-[var(--ink-amber)]" />
              <span>Kesalahan Umum yang Dihindari</span>
            </h3>
            <ul className="space-y-1.5 text-sm text-secondary list-disc pl-5">
              {exercise.commonMistakes.map((err, idx) => (
                <li key={idx}>{err}</li>
              ))}
            </ul>
          </div>
        )}

        {/* PR & Grafik 1RM */}
        <div className="elevated-card rounded-xl p-4 space-y-3">
          <h3 className="text-sm font-bold flex items-center gap-2">
            <Award className="w-4 h-4 text-[var(--ink-blue)]" />
            <span>Rekor Pribadi &amp; Tren Est. 1RM</span>
          </h3>
          <div className="grid grid-cols-3 gap-2">
            <div className="surface-card rounded-lg p-2.5">
              <div className="text-[11px] text-secondary">Beban Tertinggi</div>
              <div className="font-mono-num text-base font-bold mt-0.5">
                {prs.maxWeightKg > 0 ? `${prs.maxWeightKg} kg` : '-'}
              </div>
            </div>
            <div className="surface-card rounded-lg p-2.5">
              <div className="text-[11px] text-secondary">Best Est. 1RM</div>
              <div className="font-mono-num text-base font-bold text-[var(--ink-emerald)] mt-0.5">
                {prs.bestEst1RM > 0 ? `${prs.bestEst1RM} kg` : '-'}
              </div>
            </div>
            <div className="surface-card rounded-lg p-2.5">
              <div className="text-[11px] text-secondary">Volume Set Max</div>
              <div className="font-mono-num text-base font-bold mt-0.5">
                {prs.bestSetVolumeKg > 0 ? `${prs.bestSetVolumeKg} kg` : '-'}
              </div>
            </div>
          </div>

          {prs.history.length >= 2 ? (
            <div className="h-44 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={prs.history}>
                  <CartesianGrid stroke="var(--border-subtle)" strokeDasharray="3 3" />
                  <XAxis
                    dataKey="date"
                    tickFormatter={(v) => String(v).slice(5)}
                    minTickGap={20}
                    tick={{ fontSize: 11, fill: 'var(--ink-secondary)' }}
                  />
                  <YAxis tick={{ fontSize: 11, fill: 'var(--ink-secondary)' }} width={40} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--bg-surface)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: '10px',
                      fontSize: '12px',
                      color: 'var(--ink-primary)',
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="est1RM"
                    name="Est. 1RM (kg)"
                    stroke="#3B82F6"
                    strokeWidth={2.5}
                    dot={{ r: 3.5 }}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="text-xs text-secondary">
              Selesaikan minimal 2 sesi dengan gerakan ini untuk melihat grafik perkembangan Est. 1RM.
            </p>
          )}
        </div>

        {/* Alternatif Alat */}
        {swapExercises.length > 0 && (
          <div className="space-y-2">
            <h3 className="text-sm font-bold">Alternatif Gerakan (Quick Swap)</h3>
            <div className="flex flex-wrap gap-2">
              {swapExercises.map((alt) => (
                <button
                  key={alt.id}
                  type="button"
                  onClick={() => onSelectExercise(alt)}
                  className="min-h-[40px] px-3 py-2 rounded-xl elevated-card text-xs font-semibold hover:border-[#3B82F6]/60 transition-colors"
                >
                  {alt.name} ({alt.equipment})
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
