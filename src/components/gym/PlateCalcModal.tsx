import { useState } from 'react';
import { Disc, X } from 'lucide-react';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import { calculatePlatesPerSide } from '../../lib/calculators';

interface PlateCalcModalProps {
  initialWeightKg: number;
  barWeightKg: number;
  availablePlates: number[];
  onClose: () => void;
}

const PLATE_COLORS: Record<number, string> = {
  25: 'bg-[#EF4444] text-white h-16 w-6',
  20: 'bg-[#2563EB] text-white h-16 w-5',
  15: 'bg-[#F59E0B] text-black h-14 w-5',
  10: 'bg-[#047857] text-white h-12 w-5',
  5: 'bg-[#E2E8F0] text-slate-900 h-10 w-4',
  2.5: 'bg-[#64748B] text-white h-8 w-4',
  1.25: 'bg-[#475569] text-white h-7 w-3.5',
};

export function PlateCalcModal({
  initialWeightKg,
  barWeightKg,
  availablePlates,
  onClose,
}: PlateCalcModalProps) {
  const [targetDraft, setTargetDraft] = useState(
    String(initialWeightKg > 0 ? initialWeightKg : 60),
  );
  const [barDraft, setBarDraft] = useState(String(barWeightKg));

  useEscapeKey(true, onClose);

  const targetKg = Math.max(0, Number(targetDraft) || 0);
  const barKg = Math.max(0, Number(barDraft) || 0);
  const breakdown = calculatePlatesPerSide(targetKg, barKg, availablePlates);

  const visualPlates: number[] = [];
  for (const item of breakdown.perSide) {
    for (let i = 0; i < item.count; i++) {
      visualPlates.push(item.weight);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Kalkulator Piringan Barbel"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="surface-card w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Disc className="w-5 h-5 text-[var(--ink-blue)]" />
            <h3 className="text-base font-bold">Kalkulator Piringan Barbel</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup kalkulator piringan"
            className="w-11 h-11 rounded-xl elevated-card flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="plate-modal-target" className="block text-xs text-secondary mb-1">
              Target Total (kg)
            </label>
            <input
              id="plate-modal-target"
              type="number"
              step="1.25"
              min="0"
              value={targetDraft}
              onChange={(e) => setTargetDraft(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl elevated-card font-mono-num text-base font-semibold focus:outline-none focus:border-[#3B82F6]"
            />
          </div>
          <div>
            <label htmlFor="plate-modal-bar" className="block text-xs text-secondary mb-1">
              Berat Bar (kg)
            </label>
            <input
              id="plate-modal-bar"
              type="number"
              step="2.5"
              min="0"
              value={barDraft}
              onChange={(e) => setBarDraft(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl elevated-card font-mono-num text-base font-semibold focus:outline-none focus:border-[#3B82F6]"
            />
          </div>
        </div>

        {/* Visualisasi Barbel Satu Sisi */}
        <div className="elevated-card rounded-xl p-4 space-y-3">
          <div className="text-xs text-secondary">Susunan per 1 sisi barbel:</div>
          <div className="flex items-center justify-center gap-1 min-h-[76px]">
            <div className="h-3 w-12 bg-slate-500 rounded-l-md" />
            <div className="h-7 w-2.5 bg-slate-400 rounded-sm" />
            {visualPlates.length === 0 ? (
              <span className="text-xs text-secondary ml-2">Bar kosong saja</span>
            ) : (
              visualPlates.map((w, idx) => (
                <div
                  key={`${w}-${idx}`}
                  className={`rounded-sm flex items-center justify-center text-[10px] font-bold font-mono-num ${
                    PLATE_COLORS[w] ?? 'bg-[#2563EB] text-white h-10 w-5'
                  }`}
                  title={`${w} kg`}
                >
                  {w}
                </div>
              ))
            )}
            <div className="h-3 w-8 bg-slate-500 rounded-r-md" />
          </div>

          <div className="flex flex-wrap gap-2 justify-center">
            {breakdown.perSide.map((item) => (
              <span
                key={item.weight}
                className="px-2.5 py-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-mono-num font-semibold"
              >
                {item.count} × {item.weight} kg
              </span>
            ))}
          </div>

          <div className="text-center text-xs text-secondary">
            Total terpasang:{' '}
            <span className="font-mono-num font-bold text-[var(--ink-primary)]">
              {breakdown.achievedTotalKg} kg
            </span>
            {breakdown.remainderKg > 0 && (
              <span className="text-[var(--ink-amber)] ml-1.5">
                (Selisih {breakdown.remainderKg} kg karena keterbatasan plate)
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
