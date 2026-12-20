import { MUSCLE_LABELS } from '../../data/seedExercises';
import type { MuscleGroup } from '../../types/domain';

interface MuscleMapSvgProps {
  primaryMuscles: MuscleGroup[];
  secondaryMuscles: MuscleGroup[];
  onSelectMuscle?: (muscle: MuscleGroup) => void;
}

export function MuscleMapSvg({
  primaryMuscles,
  secondaryMuscles,
  onSelectMuscle,
}: MuscleMapSvgProps) {
  const primarySet = new Set(primaryMuscles);
  const secondarySet = new Set(secondaryMuscles);

  const fillFor = (m: MuscleGroup) => {
    if (primarySet.has(m)) return '#2563EB';
    if (secondarySet.has(m)) return '#D97706';
    return 'var(--bg-surface)';
  };

  const opacityFor = (m: MuscleGroup) => {
    if (primarySet.has(m)) return 0.94;
    if (secondarySet.has(m)) return 0.78;
    return 0.7;
  };

  const strokeFor = (m: MuscleGroup) => {
    if (primarySet.has(m)) return '#60A5FA';
    if (secondarySet.has(m)) return '#FBBF24';
    return 'var(--border-subtle)';
  };

  const muscleProps = (m: MuscleGroup) => ({
    fill: fillFor(m),
    fillOpacity: opacityFor(m),
    stroke: strokeFor(m),
    strokeWidth: primarySet.has(m) || secondarySet.has(m) ? 1.5 : 1,
    className: onSelectMuscle ? 'cursor-pointer transition-opacity hover:opacity-100 focus:outline-none' : '',
    onClick: onSelectMuscle ? () => onSelectMuscle(m) : undefined,
    onKeyDown: onSelectMuscle
      ? (e: React.KeyboardEvent) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onSelectMuscle(m);
          }
        }
      : undefined,
    tabIndex: onSelectMuscle ? 0 : undefined,
    role: onSelectMuscle ? ('button' as const) : undefined,
    'aria-label': onSelectMuscle ? MUSCLE_LABELS[m] : undefined,
  });

  const bodySilhouettePath =
    'M100,8 C109,8 116,15 116,24 C116,32 111,38 107,40 L108,47 L138,56 Q155,61 157,78 L161,122 L162,162 L147,162 L142,118 L137,96 L133,156 Q137,192 130,234 L126,296 L110,296 L106,232 L100,180 L94,232 L90,296 L74,296 L70,234 Q63,192 67,156 L63,96 L58,118 L53,162 L38,162 L39,122 L43,78 Q45,61 62,56 L92,47 L93,40 C89,38 84,32 84,24 C84,15 91,8 100,8 Z';

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        {/* Tampak Depan */}
        <div className="elevated-card rounded-xl p-3 flex flex-col items-center">
          <span className="text-xs font-medium text-secondary mb-2">Tampak Depan</span>
          <svg
            viewBox="0 0 200 310"
            className="w-full max-w-[165px] h-auto"
            aria-hidden={!onSelectMuscle}
            aria-label={onSelectMuscle ? 'Peta Otot Tampak Depan' : undefined}
          >
            <path d={bodySilhouettePath} fill="var(--bg-elevated)" stroke="var(--border-subtle)" strokeWidth="1.2" />
            <circle cx="100" cy="24" r="14" fill="var(--bg-surface)" stroke="var(--border-subtle)" strokeWidth="1" />
            {/* Traps Front */}
            <path d="M88,48 L66,56 L86,58 Z" {...muscleProps('traps')} />
            <path d="M112,48 L134,56 L114,58 Z" {...muscleProps('traps')} />
            {/* Upper Chest */}
            <path d="M68,61 Q84,56 99,61 L99,73 L67,72 Z" {...muscleProps('upper_chest')} />
            <path d="M132,61 Q116,56 101,61 L101,73 L133,72 Z" {...muscleProps('upper_chest')} />
            {/* Mid/Lower Chest */}
            <path d="M67,74 L99,75 L99,94 Q80,96 68,88 Z" {...muscleProps('chest')} />
            <path d="M133,74 L101,75 L101,94 Q120,96 132,88 Z" {...muscleProps('chest')} />
            {/* Front Delts */}
            <ellipse cx="61" cy="68" rx="6.5" ry="10.5" {...muscleProps('front_delts')} />
            <ellipse cx="139" cy="68" rx="6.5" ry="10.5" {...muscleProps('front_delts')} />
            {/* Side Delts */}
            <path d="M47,65 Q43,77 48,86 L54,82 Q52,73 53,64 Z" {...muscleProps('side_delts')} />
            <path d="M153,65 Q157,77 152,86 L146,82 Q148,73 147,64 Z" {...muscleProps('side_delts')} />
            {/* Biceps */}
            <ellipse cx="51" cy="103" rx="7" ry="16" {...muscleProps('biceps')} />
            <ellipse cx="149" cy="103" rx="7" ry="16" {...muscleProps('biceps')} />
            {/* Forearms */}
            <path d="M44,123 L56,123 L53,159 L41,158 Z" {...muscleProps('forearms')} />
            <path d="M156,123 L144,123 L147,159 L159,158 Z" {...muscleProps('forearms')} />
            {/* Abs */}
            <rect x="82" y="96" width="17" height="14" rx="3" {...muscleProps('abs')} />
            <rect x="101" y="96" width="17" height="14" rx="3" {...muscleProps('abs')} />
            <rect x="82" y="112" width="17" height="14" rx="3" {...muscleProps('abs')} />
            <rect x="101" y="112" width="17" height="14" rx="3" {...muscleProps('abs')} />
            <rect x="83" y="128" width="16" height="14" rx="3" {...muscleProps('abs')} />
            <rect x="101" y="128" width="16" height="14" rx="3" {...muscleProps('abs')} />
            <path d="M84,144 L116,144 L108,161 L92,161 Z" {...muscleProps('abs')} />
            {/* Quads */}
            <path d="M68,160 L96,166 L93,229 L72,225 Q65,194 68,160 Z" {...muscleProps('quads')} />
            <path d="M132,160 L104,166 L107,229 L128,225 Q135,194 132,160 Z" {...muscleProps('quads')} />
            {/* Calves */}
            <path d="M74,241 L90,241 L87,291 L76,291 Z" {...muscleProps('calves')} />
            <path d="M126,241 L110,241 L113,291 L124,291 Z" {...muscleProps('calves')} />
          </svg>
        </div>

        {/* Tampak Belakang */}
        <div className="elevated-card rounded-xl p-3 flex flex-col items-center">
          <span className="text-xs font-medium text-secondary mb-2">Tampak Belakang</span>
          <svg
            viewBox="0 0 200 310"
            className="w-full max-w-[165px] h-auto"
            aria-hidden={!onSelectMuscle}
            aria-label={onSelectMuscle ? 'Peta Otot Tampak Belakang' : undefined}
          >
            <path d={bodySilhouettePath} fill="var(--bg-elevated)" stroke="var(--border-subtle)" strokeWidth="1.2" />
            <circle cx="100" cy="24" r="14" fill="var(--bg-surface)" stroke="var(--border-subtle)" strokeWidth="1" />
            {/* Traps (terpisah rapi di atas mid-back) */}
            <path d="M87,47 L113,47 L130,61 L100,74 L70,61 Z" {...muscleProps('traps')} />
            {/* Rear Delts */}
            <ellipse cx="60" cy="68" rx="6.5" ry="10" {...muscleProps('rear_delts')} />
            <ellipse cx="140" cy="68" rx="6.5" ry="10" {...muscleProps('rear_delts')} />
            {/* Side Delts */}
            <path d="M47,65 Q43,77 48,86 L53,82 Q51,73 52,64 Z" {...muscleProps('side_delts')} />
            <path d="M153,65 Q157,77 152,86 L147,82 Q149,73 148,64 Z" {...muscleProps('side_delts')} />
            {/* Mid Back / Rhomboids */}
            <rect x="83" y="76" width="34" height="27" rx="5" {...muscleProps('mid_back')} />
            {/* Lats */}
            <path d="M64,74 L81,82 L84,126 L68,118 Q60,96 64,74 Z" {...muscleProps('lats')} />
            <path d="M136,74 L119,82 L116,126 L132,118 Q140,96 136,74 Z" {...muscleProps('lats')} />
            {/* Lower Back */}
            <path d="M83,106 L117,106 L113,144 L87,144 Z" {...muscleProps('lower_back')} />
            {/* Triceps */}
            <ellipse cx="51" cy="101" rx="7.5" ry="17" {...muscleProps('triceps')} />
            <ellipse cx="149" cy="101" rx="7.5" ry="17" {...muscleProps('triceps')} />
            {/* Forearms Back */}
            <path d="M44,123 L56,123 L53,159 L41,158 Z" {...muscleProps('forearms')} />
            <path d="M156,123 L144,123 L147,159 L159,158 Z" {...muscleProps('forearms')} />
            {/* Glutes */}
            <path d="M69,146 L99,148 L98,178 Q80,184 68,172 Z" {...muscleProps('glutes')} />
            <path d="M131,146 L101,148 L102,178 Q120,184 132,172 Z" {...muscleProps('glutes')} />
            {/* Hamstrings */}
            <path d="M69,181 L96,181 L94,229 L72,225 Z" {...muscleProps('hamstrings')} />
            <path d="M131,181 L104,181 L106,229 L128,225 Z" {...muscleProps('hamstrings')} />
            {/* Calves */}
            <path d="M72,240 L92,240 L89,291 L75,291 Z" {...muscleProps('calves')} />
            <path d="M128,240 L108,240 L111,291 L125,291 Z" {...muscleProps('calves')} />
          </svg>
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-3 text-xs text-secondary">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-sm bg-[#2563EB] inline-block" />
          Otot Primer ({primaryMuscles.map((m) => MUSCLE_LABELS[m]).join(', ') || '-'})
        </span>
        {secondaryMuscles.length > 0 && (
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-[#D97706] inline-block" />
            Otot Sekunder ({secondaryMuscles.map((m) => MUSCLE_LABELS[m]).join(', ')})
          </span>
        )}
      </div>
    </div>
  );
}
