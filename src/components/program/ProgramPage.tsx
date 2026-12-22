import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BarChart3,
  BookOpen,
  CalendarDays,
  ChevronRight,
  Clock,
  Info,
  Layers,
  Play,
  Plus,
  Search,
  Shield,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { getMuscleLabel, MUSCLE_LABELS } from '../../data/seedExercises';
import {
  addExerciseToTemplate,
  removeTemplateExercise,
  reorderTemplateExercises,
  saveTemplateExercise,
  startWorkoutSession,
  toggleDeloadMode,
} from '../../db/repository';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import { calculateTemplateRotationVolume } from '../../lib/calculators';
import { getEffectiveTargetSets } from '../../lib/recompEngine';
import type {
  Exercise,
  MuscleGroup,
  SessionPhoto,
  TemplateExercise,
  UserProfile,
  WorkoutSession,
  WorkoutSet,
  WorkoutTemplate,
} from '../../types/domain';
import { WorkoutCalendar } from '../calendar/WorkoutCalendar';
import { MuscleMapSvg } from '../muscle/MuscleMapSvg';

interface ProgramPageProps {
  profile: UserProfile;
  exercises: Exercise[];
  templates: WorkoutTemplate[];
  templateExercises: TemplateExercise[];
  sessions: WorkoutSession[];
  sets: WorkoutSet[];
  sessionPhotos: SessionPhoto[];
  activeSubTab?: 'calendar' | 'schedule' | 'catalog';
  onChangeSubTab?: (tab: 'calendar' | 'schedule' | 'catalog') => void;
  hasActiveSession: boolean;
  onStartSessionFromTemplate: () => void;
  onOpenExerciseDetail: (ex: Exercise) => void;
}

export function ProgramPage({
  profile,
  exercises,
  templates,
  templateExercises,
  sessions,
  sets,
  sessionPhotos,
  activeSubTab,
  onChangeSubTab,
  hasActiveSession,
  onStartSessionFromTemplate,
  onOpenExerciseDetail,
}: ProgramPageProps) {
  const [localViewMode, setLocalViewMode] = useState<'calendar' | 'schedule' | 'catalog'>('calendar');
  const viewMode = activeSubTab ?? localViewMode;
  const setViewMode = (tab: 'calendar' | 'schedule' | 'catalog') => {
    setLocalViewMode(tab);
    onChangeSubTab?.(tab);
  };
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(
    () => templates[0]?.id ?? '',
  );
  const [showAddPicker, setShowAddPicker] = useState(false);
  const [pickerSearch, setPickerSearch] = useState('');
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);

  // Catalog filters (terpisah dari pickerSearch)
  const [catalogSearch, setCatalogSearch] = useState('');
  const [muscleFilter, setMuscleFilter] = useState<MuscleGroup | 'all'>('all');
  const [showCatalogMap, setShowCatalogMap] = useState(false);

  useEscapeKey(showAddPicker, () => setShowAddPicker(false));

  const activeTemplateId =
    templates.find((t) => t.id === selectedTemplateId)?.id ?? templates[0]?.id ?? '';

  const exerciseMap = useMemo(() => new Map(exercises.map((e) => [e.id, e])), [exercises]);

  const currentTpl = templates.find((t) => t.id === activeTemplateId) ?? null;
  const currentItems = useMemo(
    () =>
      templateExercises
        .filter((te) => te.templateId === activeTemplateId)
        .sort((a, b) => a.orderIndex - b.orderIndex),
    [templateExercises, activeTemplateId],
  );
  const currentExerciseIdSet = useMemo(
    () => new Set(currentItems.map((i) => i.exerciseId)),
    [currentItems],
  );

  const rotationVolume = useMemo(
    () => calculateTemplateRotationVolume(templates, templateExercises, exercises, false),
    [templates, templateExercises, exercises],
  );

  const rotationVolumeMap = useMemo(() => {
    const out: Partial<Record<MuscleGroup, number>> = {};
    for (const r of rotationVolume) {
      out[r.muscle] = r.sets;
    }
    return out;
  }, [rotationVolume]);

  const filteredCatalog = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase();
    return exercises.filter((ex) => {
      const matchQuery =
        !q ||
        ex.name.toLowerCase().includes(q) ||
        ex.equipment.toLowerCase().includes(q);
      const matchMuscle =
        muscleFilter === 'all' ||
        ex.primaryMuscles.includes(muscleFilter) ||
        ex.secondaryMuscles.includes(muscleFilter);
      return matchQuery && matchMuscle;
    });
  }, [exercises, catalogSearch, muscleFilter]);

  const filteredPickerExercises = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    return exercises.filter(
      (ex) =>
        !q ||
        ex.name.toLowerCase().includes(q) ||
        ex.equipment.toLowerCase().includes(q),
    );
  }, [exercises, pickerSearch]);

  const handleMove = async (idx: number, dir: -1 | 1) => {
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= currentItems.length) return;
    const copy = [...currentItems];
    const [moved] = copy.splice(idx, 1);
    copy.splice(targetIdx, 0, moved);
    await reorderTemplateExercises(copy);
  };

  return (
    <div className="space-y-5">
      {/* Header + Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#3B82F6]/15 border border-[#3B82F6]/35 flex items-center justify-center text-[var(--ink-blue)] shrink-0 mt-0.5">
            <CalendarDays className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight">Program &amp; Katalog</h1>
            <p className="text-sm text-secondary mt-0.5">
              Kalender jadwal mingguan, template latihan ULPPL, dan katalog gerakan beserta peta otot.
            </p>
          </div>
        </div>

        <div className="elevated-card p-1 rounded-xl flex flex-wrap items-center gap-1">
          <button
            type="button"
            aria-pressed={viewMode === 'calendar'}
            onClick={() => setViewMode('calendar')}
            className={`min-h-[40px] px-3 rounded-lg text-xs font-bold flex items-center gap-1.5 ${
              viewMode === 'calendar'
                ? 'bg-[var(--btn-primary-bg)] text-white'
                : 'text-secondary'
            }`}
          >
            <CalendarDays className="w-3.5 h-3.5" />
            <span>Kalender</span>
          </button>
          <button
            type="button"
            aria-pressed={viewMode === 'schedule'}
            onClick={() => setViewMode('schedule')}
            className={`min-h-[40px] px-3 rounded-lg text-xs font-bold flex items-center gap-1.5 ${
              viewMode === 'schedule'
                ? 'bg-[var(--btn-primary-bg)] text-white'
                : 'text-secondary'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Template Latihan</span>
          </button>
          <button
            type="button"
            aria-pressed={viewMode === 'catalog'}
            onClick={() => setViewMode('catalog')}
            className={`min-h-[40px] px-3 rounded-lg text-xs font-bold flex items-center gap-1.5 ${
              viewMode === 'catalog'
                ? 'bg-[var(--btn-primary-bg)] text-white'
                : 'text-secondary'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Katalog ({exercises.length})</span>
          </button>
        </div>
      </div>

      {viewMode === 'calendar' ? (
        <WorkoutCalendar
          profile={profile}
          templates={templates}
          sessions={sessions}
          sets={sets}
          sessionPhotos={sessionPhotos}
          hasActiveSession={hasActiveSession}
          onStartSessionFromCalendar={onStartSessionFromTemplate}
        />
      ) : viewMode === 'schedule' ? (
        <div className="space-y-5">
          {/* Deload Toggle Card */}
          <div className="surface-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <Shield className="w-4 h-4 text-[var(--ink-amber)] shrink-0 mt-0.5" />
              <div>
                <h2 className="text-sm font-bold flex items-center gap-2">
                  <span>Mode Deload Mingguan</span>
                  {profile.isDeloadActive && (
                    <span className="px-2 py-0.5 rounded-md text-[11px] bg-[#F59E0B]/15 text-[var(--ink-amber)]">
                      Aktif
                    </span>
                  )}
                </h2>
                <p className="text-xs text-secondary mt-0.5">
                  Saat aktif, jumlah set tiap gerakan otomatis dipangkas ~40–50% dan target RIR dinaikkan ke 2–3.
                </p>
              </div>
            </div>
            <button
              type="button"
              aria-pressed={profile.isDeloadActive}
              onClick={() => toggleDeloadMode(!profile.isDeloadActive)}
              className={`min-h-[44px] px-4 rounded-xl text-xs font-bold transition-colors ${
                profile.isDeloadActive
                  ? 'bg-[#F59E0B] text-slate-950'
                  : 'elevated-card hover:border-[#3B82F6]/60'
              }`}
            >
              {profile.isDeloadActive ? 'Matikan Mode Deload' : 'Aktifkan Mode Deload'}
            </button>
          </div>

          {/* Tabs Hari ULPPL */}
          <div className="flex gap-2 overflow-x-auto pb-1">
            {templates.map((tpl) => {
              const active = tpl.id === activeTemplateId;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setSelectedTemplateId(tpl.id);
                    setConfirmRemoveId(null);
                  }}
                  className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-left shrink-0 transition-colors ${
                    active
                      ? 'border-[#3B82F6] bg-[#3B82F6]/15 text-[var(--ink-primary)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-secondary hover:text-[var(--ink-primary)]'
                  }`}
                >
                  <div className="text-[11px] font-semibold">
                    {tpl.isOptional ? 'Opsional' : `Hari ${tpl.orderIndex}`}
                  </div>
                  <div className="text-xs font-bold whitespace-nowrap">{tpl.name}</div>
                </button>
              );
            })}
          </div>

          {/* Detail Template Terpilih */}
          {currentTpl && (
            <section className="surface-card rounded-2xl p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-extrabold">{currentTpl.name}</h2>
                  <p className="text-xs text-secondary flex flex-wrap items-center gap-1.5">
                    <span>{currentTpl.focusTag}</span>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      <span>Estimasi ~{currentTpl.estimatedDurationMin} menit</span>
                    </span>
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPickerSearch('');
                      setShowAddPicker(true);
                    }}
                    className="min-h-[44px] px-3.5 rounded-xl elevated-card text-xs font-bold flex items-center gap-1.5 hover:border-[#3B82F6]/60"
                  >
                    <Plus className="w-4 h-4 text-[var(--ink-blue)]" />
                    <span>Tambah Gerakan</span>
                  </button>
                  {!hasActiveSession && (
                    <button
                      type="button"
                      onClick={async () => {
                        await startWorkoutSession(currentTpl.id);
                        onStartSessionFromTemplate();
                      }}
                      className="min-h-[44px] px-4 rounded-xl bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] text-white text-xs font-bold flex items-center gap-1.5"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>Mulai Sesi Ini</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-2.5">
                {currentItems.map((te, idx) => {
                  const ex = exerciseMap.get(te.exerciseId);
                  if (!ex) return null;
                  const effSets = getEffectiveTargetSets(te.targetSets, profile.isDeloadActive);
                  const isConfirmingRemove = confirmRemoveId === te.id;

                  return (
                    <div
                      key={te.id}
                      className="elevated-card rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono-num text-xs font-bold text-[var(--ink-blue)]">
                            #{idx + 1}
                          </span>
                          <button
                            type="button"
                            onClick={() => onOpenExerciseDetail(ex)}
                            className="text-sm font-bold hover:text-[var(--ink-blue)] text-left flex items-center gap-1.5 min-h-[36px]"
                          >
                            <span>{ex.name}</span>
                            <Info className="w-3.5 h-3.5 text-secondary shrink-0" />
                          </button>
                          {te.supersetGroup && (
                            <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-[#F59E0B]/15 text-[var(--ink-amber)]">
                              Superset {te.supersetGroup}
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-secondary mt-0.5">
                          {ex.equipment} · Primer:{' '}
                          {ex.primaryMuscles.map((m) => getMuscleLabel(m)).join(', ')}
                        </div>
                      </div>

                      {/* Parameter Ringkas + Kontrol Urutan */}
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="flex items-center gap-1.5 text-xs">
                          <label htmlFor={`tpl-sets-${te.id}`} className="text-secondary">
                            Set
                          </label>
                          <input
                            id={`tpl-sets-${te.id}`}
                            type="number"
                            min="1"
                            max="10"
                            value={te.targetSets}
                            onChange={(e) =>
                              saveTemplateExercise({
                                ...te,
                                targetSets: Math.max(1, Math.min(30, Number(e.target.value) || 1)),
                              })
                            }
                            className="w-12 min-h-[42px] rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] font-mono-num text-center font-bold"
                          />
                          {profile.isDeloadActive && effSets !== te.targetSets && (
                            <span className="font-mono-num text-[11px] text-[var(--ink-amber)]">
                              (Deload: {effSets})
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1 text-xs">
                          <input
                            type="number"
                            min="1"
                            max="30"
                            aria-label={`Rep minimum ${ex.name}`}
                            value={te.repMin}
                            onChange={(e) => {
                              const nextMin = Math.max(1, Math.min(100, Number(e.target.value) || 1));
                              saveTemplateExercise({
                                ...te,
                                repMin: nextMin,
                                repMax: Math.max(te.repMax, nextMin),
                              });
                            }}
                            className="w-12 min-h-[42px] rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] font-mono-num text-center font-bold"
                          />
                          <span>–</span>
                          <input
                            type="number"
                            min="1"
                            max="30"
                            aria-label={`Rep maksimum ${ex.name}`}
                            value={te.repMax}
                            onChange={(e) =>
                              saveTemplateExercise({
                                ...te,
                                repMax: Math.max(te.repMin, Math.min(100, Number(e.target.value) || te.repMin)),
                              })
                            }
                            className="w-12 min-h-[42px] rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] font-mono-num text-center font-bold"
                          />
                          <span className="text-secondary">rep</span>
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleMove(idx, -1)}
                            disabled={idx === 0}
                            aria-label={`Naikkan urutan ${ex.name}`}
                            className="w-11 h-11 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex items-center justify-center disabled:opacity-40"
                          >
                            <ArrowUp className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMove(idx, 1)}
                            disabled={idx === currentItems.length - 1}
                            aria-label={`Turunkan urutan ${ex.name}`}
                            className="w-11 h-11 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex items-center justify-center disabled:opacity-40"
                          >
                            <ArrowDown className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              if (!isConfirmingRemove) {
                                setConfirmRemoveId(te.id);
                                return;
                              }
                              await removeTemplateExercise(te.id);
                              setConfirmRemoveId(null);
                            }}
                            aria-label={
                              isConfirmingRemove
                                ? `Konfirmasi hapus ${ex.name}`
                                : `Hapus ${ex.name} dari template`
                            }
                            title={isConfirmingRemove ? 'Ketuk lagi untuk hapus' : 'Hapus dari template'}
                            className={`min-w-[44px] h-11 px-2 rounded-lg border flex items-center justify-center text-xs font-bold ${
                              isConfirmingRemove
                                ? 'bg-[#F43F5E]/15 border-[#F43F5E]/50 text-[var(--ink-rose)]'
                                : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-secondary hover:text-[var(--ink-rose)]'
                            }`}
                          >
                            {isConfirmingRemove ? 'Hapus?' : <Trash2 className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Ringkasan Volume Otot + Peta Heatmap 1 Rotasi Penuh */}
          <section className="surface-card rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-start gap-2.5">
                <BarChart3 className="w-4 h-4 text-[var(--ink-blue)] shrink-0 mt-1" />
                <div>
                  <h2 className="text-base font-bold">Distribusi Volume per Rotasi ULPPL (5 Sesi)</h2>
                  <p className="text-xs text-secondary">
                    Primer = 1.0 set · Sekunder = 0.5 set · Ketuk otot pada gambar untuk membuka gerakan terkait di Katalog.
                  </p>
                </div>
              </div>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-[360px_minmax(0,1fr)] gap-4 items-start">
              <MuscleMapSvg
                mode="heatmap"
                compact
                volumeByMuscle={rotationVolumeMap}
                onSelectMuscle={(m) => {
                  setMuscleFilter(m);
                  setShowCatalogMap(true);
                  setViewMode('catalog');
                }}
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {rotationVolume.map((row) => (
                  <button
                    key={row.muscle}
                    type="button"
                    onClick={() => {
                      setMuscleFilter(row.muscle);
                      setShowCatalogMap(true);
                      setViewMode('catalog');
                    }}
                    className="elevated-card rounded-xl p-3 flex items-center justify-between gap-2 text-left hover:border-[#3B82F6]/60 transition-colors"
                  >
                    <span className="text-xs font-semibold truncate">{row.label}</span>
                    <span
                      className={`font-mono-num text-xs font-bold px-2 py-0.5 rounded-md shrink-0 ${
                        row.zone === 'optimal'
                          ? 'bg-[#10B981]/15 text-[var(--ink-emerald)]'
                          : row.zone === 'high'
                            ? 'bg-[#F59E0B]/15 text-[var(--ink-amber)]'
                            : 'bg-[var(--bg-surface)] text-secondary'
                      }`}
                    >
                      {row.sets} set
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </section>
        </div>
      ) : (
        /* Katalog Gerakan Visual */
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-secondary absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                aria-label="Cari gerakan atau alat di katalog"
                value={catalogSearch}
                onChange={(e) => setCatalogSearch(e.target.value)}
                placeholder="Cari gerakan atau alat (Squat, Cable, Dumbbell)..."
                className="w-full min-h-[44px] pl-10 pr-4 rounded-xl surface-card text-sm focus:outline-none focus:border-[#3B82F6]"
              />
            </div>

            <select
              aria-label="Filter kelompok otot"
              value={muscleFilter}
              onChange={(e) => setMuscleFilter(e.target.value as MuscleGroup | 'all')}
              className="min-h-[44px] px-3 rounded-xl surface-card text-sm font-medium focus:outline-none focus:border-[#3B82F6]"
            >
              <option value="all">Semua Kelompok Otot</option>
              {Object.entries(MUSCLE_LABELS).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>

            <button
              type="button"
              aria-pressed={showCatalogMap}
              onClick={() => setShowCatalogMap((v) => !v)}
              className={`min-h-[44px] px-3.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 shrink-0 ${
                showCatalogMap
                  ? 'border-[#3B82F6] bg-[#3B82F6]/15 text-[var(--ink-blue)]'
                  : 'surface-card text-secondary hover:text-[var(--ink-primary)]'
              }`}
            >
              <Sparkles className="w-4 h-4" />
              <span>Peta Otot Filter</span>
            </button>
          </div>

          {showCatalogMap && (
            <div className="surface-card rounded-2xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold">
                  Filter Otot Interaktif{' '}
                  {muscleFilter !== 'all' ? `— ${getMuscleLabel(muscleFilter)}` : ''}
                </span>
                {muscleFilter !== 'all' && (
                  <button
                    type="button"
                    onClick={() => setMuscleFilter('all')}
                    className="text-xs font-semibold text-[var(--ink-blue)] hover:underline"
                  >
                    Tampilkan Semua Otot
                  </button>
                )}
              </div>
              <MuscleMapSvg
                mode="exercise"
                compact
                primaryMuscles={muscleFilter === 'all' ? [] : [muscleFilter]}
                selectedMuscle={muscleFilter === 'all' ? null : muscleFilter}
                onSelectMuscle={(m) =>
                  setMuscleFilter((curr) => (curr === m ? 'all' : m))
                }
              />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {filteredCatalog.map((ex) => (
              <button
                key={ex.id}
                type="button"
                onClick={() => onOpenExerciseDetail(ex)}
                className="surface-card rounded-2xl p-4 text-left space-y-2 hover:border-[#3B82F6]/60 transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-[#3B82F6]/15 text-[var(--ink-blue)]">
                    {ex.equipment}
                  </span>
                  <span className="font-mono-num text-[11px] text-secondary inline-flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    <span>{ex.defaultRestSec} dtk</span>
                  </span>
                </div>
                <div className="text-sm font-bold leading-snug">{ex.name}</div>
                <div className="flex items-center justify-between gap-2 text-xs text-secondary">
                  <span className="truncate">
                    {ex.primaryMuscles.map((m) => getMuscleLabel(m)).join(', ')}
                  </span>
                  <ChevronRight className="w-4 h-4 shrink-0 opacity-75" aria-hidden="true" />
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Picker Tambah Gerakan ke Template */}
      {showAddPicker && currentTpl && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Tambah Gerakan ke Template"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowAddPicker(false);
          }}
        >
          <div className="surface-card w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl max-h-[80vh] flex flex-col overflow-hidden">
            <div className="p-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
              <h3 className="text-base font-bold truncate">Tambah ke {currentTpl.name}</h3>
              <button
                type="button"
                onClick={() => setShowAddPicker(false)}
                aria-label="Tutup modal tambah gerakan"
                className="w-11 h-11 rounded-xl elevated-card flex items-center justify-center shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 border-b border-[var(--border-subtle)]">
              <input
                type="text"
                aria-label="Cari gerakan untuk ditambahkan"
                value={pickerSearch}
                onChange={(e) => setPickerSearch(e.target.value)}
                placeholder="Cari gerakan..."
                className="w-full min-h-[44px] px-3 rounded-xl elevated-card text-sm focus:outline-none focus:border-[#3B82F6]"
              />
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {filteredPickerExercises.map((ex) => {
                const alreadyInTpl = currentExerciseIdSet.has(ex.id);
                return (
                  <button
                    key={ex.id}
                    type="button"
                    disabled={alreadyInTpl}
                    onClick={async () => {
                      await addExerciseToTemplate(currentTpl.id, ex.id);
                      setShowAddPicker(false);
                    }}
                    className="w-full min-h-[52px] elevated-card rounded-xl p-3 text-left flex items-center justify-between gap-2 hover:border-[#3B82F6]/60 disabled:opacity-50"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold truncate">{ex.name}</div>
                      <div className="text-xs text-secondary truncate">
                        {ex.equipment} · {ex.primaryMuscles.map((m) => getMuscleLabel(m)).join(', ')}
                      </div>
                    </div>
                    {alreadyInTpl ? (
                      <span className="text-[11px] font-semibold text-secondary shrink-0">
                        Sudah ada
                      </span>
                    ) : (
                      <Plus className="w-4 h-4 text-[var(--ink-blue)] shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
