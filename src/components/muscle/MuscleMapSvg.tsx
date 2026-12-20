import { useId, useMemo, useState } from 'react';
import { Eye, Sparkles } from 'lucide-react';
import { getMuscleLabel } from '../../data/seedExercises';
import {
  BACK_MUSCLE_PATHS,
  BACK_SILHOUETTE_PATH,
  FRONT_MUSCLE_PATHS,
  FRONT_SILHOUETTE_PATH,
  MUSCLE_ANATOMY_SUBTITLES,
  MUSCLE_MAP_VIEWBOX,
  type MusclePathItem,
} from '../../data/muscleMapPaths';
import type { MuscleGroup } from '../../types/domain';

type ViewSplit = 'both' | 'front' | 'back';

interface MuscleMapSvgProps {
  mode?: 'exercise' | 'heatmap';
  primaryMuscles?: MuscleGroup[];
  secondaryMuscles?: MuscleGroup[];
  volumeByMuscle?: Partial<Record<MuscleGroup, number>>;
  selectedMuscle?: MuscleGroup | null;
  onSelectMuscle?: (muscle: MuscleGroup) => void;
  compact?: boolean;
}

function groupByMuscle(items: MusclePathItem[]): [MuscleGroup, MusclePathItem[]][] {
  const map = new Map<MuscleGroup, MusclePathItem[]>();
  for (const item of items) {
    const arr = map.get(item.muscle) ?? [];
    arr.push(item);
    map.set(item.muscle, arr);
  }
  return Array.from(map.entries());
}

export function MuscleMapSvg({
  mode = 'exercise',
  primaryMuscles = [],
  secondaryMuscles = [],
  volumeByMuscle = {},
  selectedMuscle = null,
  onSelectMuscle,
  compact = false,
}: MuscleMapSvgProps) {
  const uid = useId().replace(/:/g, '');
  const [view, setView] = useState<ViewSplit>('both');
  const [hoveredMuscle, setHoveredMuscle] = useState<MuscleGroup | null>(null);

  const primarySet = useMemo(() => new Set(primaryMuscles), [primaryMuscles]);
  const secondarySet = useMemo(() => new Set(secondaryMuscles), [secondaryMuscles]);

  const frontGroups = useMemo(() => groupByMuscle(FRONT_MUSCLE_PATHS), []);
  const backGroups = useMemo(() => groupByMuscle(BACK_MUSCLE_PATHS), []);

  const inspectedMuscle = hoveredMuscle ?? selectedMuscle ?? primaryMuscles[0] ?? null;

  const getMuscleState = (m: MuscleGroup) => {
    if (mode === 'heatmap') {
      const sets = volumeByMuscle[m] ?? 0;
      if (sets <= 0) return 'idle' as const;
      if (sets < 10) return 'heat_under' as const;
      if (sets <= 20) return 'heat_optimal' as const;
      return 'heat_high' as const;
    }
    if (primarySet.has(m)) return 'primary' as const;
    if (secondarySet.has(m)) return 'secondary' as const;
    return 'idle' as const;
  };

  const fillUrlFor = (m: MuscleGroup) => {
    const st = getMuscleState(m);
    switch (st) {
      case 'primary':
        return `url(#${uid}-primary)`;
      case 'secondary':
        return `url(#${uid}-secondary)`;
      case 'heat_under':
        return `url(#${uid}-heat-under)`;
      case 'heat_optimal':
        return `url(#${uid}-heat-optimal)`;
      case 'heat_high':
        return `url(#${uid}-heat-high)`;
      default:
        return `url(#${uid}-idle)`;
    }
  };

  const strokeFor = (m: MuscleGroup, isActive: boolean) => {
    if (isActive) return '#F8FAFC';
    const st = getMuscleState(m);
    switch (st) {
      case 'primary':
        return '#FCA5A5';
      case 'secondary':
        return '#FED7AA';
      case 'heat_under':
        return '#93C5FD';
      case 'heat_optimal':
        return '#6EE7B7';
      case 'heat_high':
        return '#FDA4AF';
      default:
        return '#1A222D';
    }
  };

  const renderBadgeInfo = (m: MuscleGroup) => {
    if (mode === 'heatmap') {
      const sets = volumeByMuscle[m] ?? 0;
      if (sets <= 0) {
        return { text: '0 set · Belum dilatih', cls: 'bg-[var(--bg-surface)] text-secondary border-[var(--border-subtle)]' };
      }
      if (sets < 10) {
        return { text: `${sets} set · Kurang (<10)`, cls: 'bg-[#3B82F6]/15 text-[var(--ink-blue)] border-[#3B82F6]/35' };
      }
      if (sets <= 20) {
        return { text: `${sets} set · Optimal`, cls: 'bg-[#10B981]/15 text-[var(--ink-emerald)] border-[#10B981]/35' };
      }
      return { text: `${sets} set · Tinggi (>20)`, cls: 'bg-[#F43F5E]/15 text-[var(--ink-rose)] border-[#F43F5E]/35' };
    }
    if (primarySet.has(m)) {
      return { text: 'Otot Primer', cls: 'bg-[#EF4444]/15 text-[#FCA5A5] border-[#EF4444]/40' };
    }
    if (secondarySet.has(m)) {
      return { text: 'Otot Sekunder', cls: 'bg-[#F97316]/15 text-[#FDBA74] border-[#F97316]/40' };
    }
    return { text: 'Otot Penunjang / Istirahat', cls: 'bg-[var(--bg-surface)] text-secondary border-[var(--border-subtle)]' };
  };

  const renderSvgDefs = () => (
    <defs>
      {/* Siluet tubuh gelap terpahat */}
      <linearGradient id={`${uid}-sil`} x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#262E3B" />
        <stop offset="50%" stopColor="#1E2530" />
        <stop offset="100%" stopColor="#171C24" />
      </linearGradient>

      {/* Otot tidak aktif (slate metalik) */}
      <linearGradient id={`${uid}-idle`} x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#8592A6" stopOpacity="0.58" />
        <stop offset="100%" stopColor="#5C6778" stopOpacity="0.55" />
      </linearGradient>

      {/* Primer (Anatomical Crimson-Coral 3D) */}
      <linearGradient id={`${uid}-primary`} x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#FF7167" />
        <stop offset="55%" stopColor="#EF4444" />
        <stop offset="100%" stopColor="#B91C1C" />
      </linearGradient>

      {/* Sekunder (Coral-Amber hangat) */}
      <linearGradient id={`${uid}-secondary`} x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#FDBA74" />
        <stop offset="60%" stopColor="#F97316" />
        <stop offset="100%" stopColor="#C2410C" />
      </linearGradient>

      {/* Heatmap gradients */}
      <linearGradient id={`${uid}-heat-under`} x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#60A5FA" />
        <stop offset="100%" stopColor="#2563EB" />
      </linearGradient>
      <linearGradient id={`${uid}-heat-optimal`} x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#34D399" />
        <stop offset="100%" stopColor="#059669" />
      </linearGradient>
      <linearGradient id={`${uid}-heat-high`} x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#FB7185" />
        <stop offset="100%" stopColor="#E11D48" />
      </linearGradient>

      <filter id={`${uid}-glow`} x="-15%" y="-15%" width="130%" height="130%">
        <feGaussianBlur stdDeviation="2.4" result="blur" />
        <feMerge>
          <feMergeNode in="blur" />
          <feMergeNode in="SourceGraphic" />
        </feMerge>
      </filter>
    </defs>
  );

  const renderFigure = (side: 'front' | 'back') => {
    const silhouetteD = side === 'front' ? FRONT_SILHOUETTE_PATH : BACK_SILHOUETTE_PATH;
    const groups = side === 'front' ? frontGroups : backGroups;
    const interactive = Boolean(onSelectMuscle);

    return (
      <div className="elevated-card rounded-2xl p-3 flex flex-col items-center">
        <span className="text-[11px] font-semibold text-secondary mb-1.5">
          {side === 'front' ? 'Tampak Depan' : 'Tampak Belakang'}
        </span>
        <svg
          viewBox={MUSCLE_MAP_VIEWBOX}
          className={`w-full h-auto select-none ${
            view === 'both'
              ? compact
                ? 'max-w-[175px]'
                : 'max-w-[195px]'
              : 'max-w-[260px]'
          }`}
          aria-hidden={!interactive}
          aria-label={interactive ? `Peta Otot Interaktif ${side === 'front' ? 'Depan' : 'Belakang'}` : undefined}
        >
          {renderSvgDefs()}

          {/* Siluet Tubuh */}
          <path
            d={silhouetteD}
            fill={`url(#${uid}-sil)`}
            stroke="#334155"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />

          {/* Grup Otot Anatomis */}
          {groups.map(([muscle, items]) => {
            const st = getMuscleState(muscle);
            const isHighlighted = hoveredMuscle === muscle || selectedMuscle === muscle;
            const shouldGlow = isHighlighted || st === 'primary' || st === 'heat_optimal' || st === 'heat_high';

            return (
              <g
                key={`${side}-${muscle}`}
                onMouseEnter={() => setHoveredMuscle(muscle)}
                onMouseLeave={() => setHoveredMuscle((curr) => (curr === muscle ? null : curr))}
                onClick={interactive ? () => onSelectMuscle!(muscle) : undefined}
                onKeyDown={
                  interactive
                    ? (e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onSelectMuscle!(muscle);
                        }
                      }
                    : undefined
                }
                tabIndex={interactive ? 0 : undefined}
                role={interactive ? 'button' : undefined}
                aria-label={
                  interactive
                    ? `${getMuscleLabel(muscle)} (${MUSCLE_ANATOMY_SUBTITLES[muscle]})`
                    : undefined
                }
                aria-pressed={interactive && selectedMuscle === muscle ? true : undefined}
                className={
                  interactive
                    ? 'cursor-pointer transition-all duration-150 focus:outline-none'
                    : 'transition-all duration-150'
                }
                style={{
                  filter: isHighlighted
                    ? `url(#${uid}-glow)`
                    : shouldGlow
                      ? 'drop-shadow(0 0 1.5px rgba(239,68,68,0.22))'
                      : undefined,
                  opacity:
                    hoveredMuscle && hoveredMuscle !== muscle && st === 'idle' ? 0.52 : 1,
                }}
              >
                {items.map((item) => (
                  <path
                    key={item.id}
                    d={item.d}
                    fill={fillUrlFor(muscle)}
                    stroke={strokeFor(muscle, isHighlighted)}
                    strokeWidth={isHighlighted ? 1.8 : 1.05}
                    strokeLinejoin="round"
                  />
                ))}
              </g>
            );
          })}
        </svg>
      </div>
    );
  };

  const badge = inspectedMuscle ? renderBadgeInfo(inspectedMuscle) : null;

  return (
    <div className="space-y-3">
      {/* Toolbar: Info Otot Aktif + Toggle View Depan/Belakang */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="elevated-card rounded-xl px-3 py-2 flex items-center gap-2.5 min-w-0 flex-1">
          <Sparkles className="w-4 h-4 text-[#EF4444] shrink-0" />
          {inspectedMuscle && badge ? (
            <div className="min-w-0 flex-1 flex flex-wrap items-center justify-between gap-1.5">
              <div className="min-w-0">
                <div className="text-xs font-bold truncate">
                  {getMuscleLabel(inspectedMuscle)}
                </div>
                <div className="text-[11px] text-secondary truncate">
                  {MUSCLE_ANATOMY_SUBTITLES[inspectedMuscle]}
                </div>
              </div>
              <span className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold shrink-0 ${badge.cls}`}>
                {badge.text}
              </span>
            </div>
          ) : (
            <span className="text-xs text-secondary truncate">
              {onSelectMuscle
                ? 'Sentuh atau arahkan kursor ke otot pada gambar'
                : 'Arahkan kursor / sentuh otot untuk melihat detail'}
            </span>
          )}
        </div>

        {/* View Zoom Switcher */}
        <div className="elevated-card p-1 rounded-xl flex items-center gap-1 shrink-0">
          {(
            [
              ['both', '2 Sisi'],
              ['front', 'Depan'],
              ['back', 'Belakang'],
            ] as const
          ).map(([v, label]) => (
            <button
              key={v}
              type="button"
              aria-pressed={view === v}
              onClick={() => setView(v)}
              className={`min-h-[34px] px-2.5 rounded-lg text-[11px] font-bold flex items-center gap-1 ${
                view === v ? 'bg-[var(--btn-primary-bg)] text-white' : 'text-secondary'
              }`}
            >
              {v === 'both' && <Eye className="w-3 h-3 hidden sm:inline" />}
              <span>{label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Canvas Siluet Anatomi */}
      <div className={view === 'both' ? 'grid grid-cols-2 gap-3' : 'grid grid-cols-1'}>
        {(view === 'both' || view === 'front') && renderFigure('front')}
        {(view === 'both' || view === 'back') && renderFigure('back')}
      </div>

      {/* Legend */}
      {mode === 'exercise' ? (
        <div className="flex flex-wrap items-center gap-3 text-xs text-secondary">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-[#EF4444] inline-block" />
            Otot Primer ({primaryMuscles.map((m) => getMuscleLabel(m)).join(', ') || '-'})
          </span>
          {secondaryMuscles.length > 0 && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-sm bg-[#F97316] inline-block" />
              Otot Sekunder ({secondaryMuscles.map((m) => getMuscleLabel(m)).join(', ')})
            </span>
          )}
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-3 text-xs text-secondary">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-[#3B82F6] inline-block" />
            &lt; 10 set (Kurang)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-[#10B981] inline-block" />
            10–20 set (Optimal)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-[#F43F5E] inline-block" />
            &gt; 20 set (Tinggi)
          </span>
        </div>
      )}
    </div>
  );
}
