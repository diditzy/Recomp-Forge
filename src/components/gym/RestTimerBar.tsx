import { BellRing, Minus, Plus, RotateCcw, SkipForward, Timer, X } from 'lucide-react';
import type { RestTimerState } from '../../hooks/useRestTimer';

interface RestTimerBarProps {
  timer: RestTimerState;
  bottomNavVisible?: boolean;
  onAdjust: (deltaSec: number) => void;
  onReset: () => void;
  onSkip: () => void;
  onDismissNotice: () => void;
}

function formatSec(totalSec: number): string {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function RestTimerBar({
  timer,
  bottomNavVisible = true,
  onAdjust,
  onReset,
  onSkip,
  onDismissNotice,
}: RestTimerBarProps) {
  if (!timer.active && !timer.finishedNotice) return null;

  const bottomOffsetClass = bottomNavVisible
    ? 'bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] lg:bottom-5'
    : 'bottom-[calc(0.75rem+env(safe-area-inset-bottom,0px))] lg:bottom-5';

  if (!timer.active && timer.finishedNotice) {
    return (
      <div
        role="alert"
        aria-live="polite"
        className={`fixed ${bottomOffsetClass} left-3 right-3 lg:left-auto lg:right-6 lg:w-[420px] z-40 rounded-2xl border border-[#10B981]/50 bg-[#0F241D] text-[#ECFDF5] shadow-xl px-4 py-3 flex items-center justify-between gap-3`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <BellRing className="w-5 h-5 text-[#34D399] shrink-0" />
          <div className="min-w-0">
            <div className="text-sm font-bold leading-tight">Istirahat Selesai</div>
            <div className="text-xs text-[#A7F3D0] truncate">Siap masuk ke set berikutnya.</div>
          </div>
        </div>
        <button
          type="button"
          onClick={onDismissNotice}
          aria-label="Tutup pengingat timer"
          className="w-11 h-11 rounded-xl bg-[#10B981]/20 hover:bg-[#10B981]/30 flex items-center justify-center shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    );
  }

  const pct = timer.durationSec > 0 ? Math.min(100, (timer.remainingSec / timer.durationSec) * 100) : 0;

  return (
    <div className={`fixed ${bottomOffsetClass} left-3 right-3 lg:left-auto lg:right-6 lg:w-[440px] z-40 rounded-2xl border border-[#3B82F6]/45 bg-[var(--bg-elevated)] shadow-2xl overflow-hidden`}>
      <div className="h-1 bg-[var(--border-subtle)] w-full">
        <div
          className="h-full bg-[#3B82F6] transition-all duration-200"
          style={{ width: `${pct}%` }}
        />
      </div>
      <div className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[#3B82F6]/15 text-[#3B82F6] flex items-center justify-center shrink-0">
            <Timer className="w-4 h-4" />
          </div>
          <div className="min-w-0 flex-1 flex items-baseline justify-between sm:block gap-2">
            <div className="font-mono-num text-xl font-bold leading-none text-[var(--ink-primary)] shrink-0">
              {formatSec(timer.remainingSec)}
            </div>
            <div className="text-xs text-secondary truncate sm:mt-1">{timer.exerciseName}</div>
          </div>
        </div>

        <div className="grid grid-cols-4 sm:flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => onAdjust(-15)}
            aria-label="Kurangi 15 detik"
            className="min-h-[44px] min-w-[44px] px-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-semibold hover:border-[#3B82F6]/50 flex items-center justify-center gap-0.5"
          >
            <Minus className="w-3 h-3" />
            <span>15d</span>
          </button>
          <button
            type="button"
            onClick={() => onAdjust(15)}
            aria-label="Tambah 15 detik"
            className="min-h-[44px] min-w-[44px] px-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-semibold hover:border-[#3B82F6]/50 flex items-center justify-center gap-0.5"
          >
            <Plus className="w-3 h-3" />
            <span>15d</span>
          </button>
          <button
            type="button"
            onClick={onReset}
            aria-label="Ulangi timer"
            className="min-h-[44px] min-w-[44px] sm:w-11 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-center text-secondary hover:text-[var(--ink-primary)]"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onSkip}
            aria-label="Lewati istirahat"
            className="min-h-[44px] min-w-[44px] px-3 rounded-xl bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] text-white text-xs font-semibold flex items-center justify-center gap-1"
          >
            <SkipForward className="w-3.5 h-3.5" />
            <span>Skip</span>
          </button>
        </div>
      </div>
    </div>
  );
}
