import { useMemo, useState } from 'react';
import { ArrowLeftRight, Search, X } from 'lucide-react';
import { getMuscleLabel } from '../../data/seedExercises';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import type { Exercise } from '../../types/domain';

interface QuickSwapModalProps {
  currentExercise: Exercise;
  allExercises: Exercise[];
  onClose: () => void;
  onConfirmSwap: (newExerciseId: string, alsoUpdateTemplate: boolean) => void;
}

export function QuickSwapModal({
  currentExercise,
  allExercises,
  onClose,
  onConfirmSwap,
}: QuickSwapModalProps) {
  const [query, setQuery] = useState('');
  const [updateTemplate, setUpdateTemplate] = useState(false);

  useEscapeKey(true, onClose);

  const { recommended, others } = useMemo(() => {
    const swapSet = new Set(currentExercise.swapIds);
    const q = query.trim().toLowerCase();
    const candidates = allExercises.filter((e) => e.id !== currentExercise.id);
    const filtered = q
      ? candidates.filter(
          (e) =>
            e.name.toLowerCase().includes(q) ||
            e.equipment.toLowerCase().includes(q) ||
            e.primaryMuscles.some((m) => getMuscleLabel(m).toLowerCase().includes(q)),
        )
      : candidates;

    return {
      recommended: filtered.filter((e) => swapSet.has(e.id)),
      others: filtered.filter((e) => !swapSet.has(e.id)),
    };
  }, [allExercises, currentExercise, query]);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Ganti Gerakan"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="surface-card w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl max-h-[85vh] flex flex-col overflow-hidden pb-safe">
        <div className="p-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-base font-bold truncate">Ganti Gerakan: {currentExercise.name}</h3>
            <p className="text-xs text-secondary mt-0.5">
              Pilih alternatif kalau alat sedang dipakai atau ingin variasi.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal ganti gerakan"
            className="w-11 h-11 rounded-xl elevated-card flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 border-b border-[var(--border-subtle)] space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-secondary absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              aria-label="Cari gerakan alternatif"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari nama gerakan atau alat (mis. Cable, Machine)..."
              className="w-full min-h-[44px] pl-9 pr-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-sm focus:outline-none focus:border-[#3B82F6]"
            />
          </div>

          <label className="flex items-center gap-2.5 min-h-[44px] text-xs text-secondary cursor-pointer select-none">
            <input
              type="checkbox"
              checked={updateTemplate}
              onChange={(e) => setUpdateTemplate(e.target.checked)}
              className="w-4 h-4 rounded accent-[#3B82F6]"
            />
            <span>Simpan perubahan ini secara permanen ke template jadwal (bukan hari ini saja)</span>
          </label>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {recommended.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-semibold text-[var(--ink-blue)]">
                Alternatif Setara (Disarankan)
              </div>
              {recommended.map((ex) => (
                <button
                  key={ex.id}
                  type="button"
                  onClick={() => onConfirmSwap(ex.id, updateTemplate)}
                  className="w-full min-h-[52px] elevated-card rounded-xl p-3 text-left flex items-center justify-between gap-3 hover:border-[#3B82F6]/60 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold truncate">{ex.name}</div>
                    <div className="text-xs text-secondary truncate">
                      {ex.equipment} · {ex.primaryMuscles.map((m) => getMuscleLabel(m)).join(', ')}
                    </div>
                  </div>
                  <ArrowLeftRight className="w-4 h-4 text-[var(--ink-blue)] shrink-0" />
                </button>
              ))}
            </div>
          )}

          {others.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-semibold text-secondary">Gerakan Lain di Katalog</div>
              {others.slice(0, 20).map((ex) => (
                <button
                  key={ex.id}
                  type="button"
                  onClick={() => onConfirmSwap(ex.id, updateTemplate)}
                  className="w-full min-h-[52px] elevated-card rounded-xl p-3 text-left flex items-center justify-between gap-3 hover:border-[#3B82F6]/60 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold truncate">{ex.name}</div>
                    <div className="text-xs text-secondary truncate">
                      {ex.equipment} · {ex.primaryMuscles.map((m) => getMuscleLabel(m)).join(', ')}
                    </div>
                  </div>
                  <ArrowLeftRight className="w-4 h-4 text-secondary shrink-0" />
                </button>
              ))}
            </div>
          )}

          {recommended.length === 0 && others.length === 0 && (
            <p className="text-sm text-secondary text-center py-6">
              Tidak ada gerakan yang cocok dengan pencarian Anda.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
