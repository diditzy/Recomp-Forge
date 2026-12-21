import { useMemo, useState } from 'react';
import {
  CalendarDays,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Coffee,
  Play,
  RotateCcw,
} from 'lucide-react';
import {
  setDateScheduleOverride,
  setScheduleMode,
  setWeeklyScheduleDay,
  startWorkoutSession,
} from '../../db/repository';
import { useTodayDate } from '../../hooks/useTodayDate';
import {
  buildMonthGrid,
  formatIndonesianDate,
  formatIndonesianMonthYear,
  getEffectiveWeeklySchedule,
  parseLocalYmd,
  resolveDaySchedule,
  WEEKDAY_META,
} from '../../lib/calendarSchedule';
import type {
  SessionPhoto,
  UserProfile,
  WorkoutSession,
  WorkoutSet,
  WorkoutTemplate,
} from '../../types/domain';
import { PhotoCaptureControl } from '../photos/PhotoCaptureControl';

interface WorkoutCalendarProps {
  profile: UserProfile;
  templates: WorkoutTemplate[];
  sessions: WorkoutSession[];
  sets: WorkoutSet[];
  sessionPhotos: SessionPhoto[];
  hasActiveSession: boolean;
  onStartSessionFromCalendar: () => void;
}

export function WorkoutCalendar({
  profile,
  templates,
  sessions,
  sets,
  sessionPhotos,
  hasActiveSession,
  onStartSessionFromCalendar,
}: WorkoutCalendarProps) {
  const todayStr = useTodayDate();
  const todayDate = parseLocalYmd(todayStr);

  const [viewYear, setViewYear] = useState(todayDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(todayDate.getMonth());
  const [selectedDateStr, setSelectedDateStr] = useState(todayStr);
  const [showWeeklyEditor, setShowWeeklyEditor] = useState(false);

  const scheduleMode = profile.scheduleMode ?? 'calendar';
  const weeklySchedule = useMemo(
    () => getEffectiveWeeklySchedule(profile, templates),
    [profile, templates],
  );

  const monthCells = useMemo(
    () => buildMonthGrid(viewYear, viewMonth, profile, templates, sessions, sessionPhotos, todayStr),
    [viewYear, viewMonth, profile, templates, sessions, sessionPhotos, todayStr],
  );

  const selectedDay = useMemo(
    () => resolveDaySchedule(selectedDateStr, profile, templates, sessions, sessionPhotos, todayStr),
    [selectedDateStr, profile, templates, sessions, sessionPhotos, todayStr],
  );

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleJumpToday = () => {
    const d = parseLocalYmd(todayStr);
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth());
    setSelectedDateStr(todayStr);
  };

  const overrideValue = Object.prototype.hasOwnProperty.call(
    profile.dateOverrides ?? {},
    selectedDateStr,
  )
    ? profile.dateOverrides?.[selectedDateStr] === null
      ? '__rest__'
      : String(profile.dateOverrides?.[selectedDateStr])
    : '__default__';

  return (
    <div className="space-y-4">
      {/* Mode Jadwal & Pengaturan Mingguan */}
      <section className="surface-card rounded-2xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold flex items-center gap-2">
              <CalendarDays className="w-4 h-4 text-[var(--ink-blue)]" />
              <span>Mode Jadwal &amp; Pola Mingguan</span>
            </h2>
            <p className="text-xs text-secondary mt-0.5">
              {scheduleMode === 'calendar'
                ? 'Latihan terikat hari (Sen–Min) & Rest Day — cocok untuk rutinitas tetap.'
                : 'Antrean otomatis (Upper → Lower → Push → Pull → Legs) tanpa terikat hari — tidak ada jadwal bolong.'}
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              aria-pressed={scheduleMode === 'calendar'}
              onClick={() => setScheduleMode('calendar')}
              className={`min-h-[40px] px-3 rounded-xl text-xs font-bold ${
                scheduleMode === 'calendar'
                  ? 'bg-[var(--btn-primary-bg)] text-white'
                  : 'elevated-card text-secondary'
              }`}
            >
              Kalender Mingguan
            </button>
            <button
              type="button"
              aria-pressed={scheduleMode === 'rolling'}
              onClick={() => setScheduleMode('rolling')}
              className={`min-h-[40px] px-3 rounded-xl text-xs font-bold ${
                scheduleMode === 'rolling'
                  ? 'bg-[var(--btn-primary-bg)] text-white'
                  : 'elevated-card text-secondary'
              }`}
            >
              Rolling
            </button>
          </div>
        </div>

        {/* Ringkasan Pola 7 Hari + Toggle Editor (hanya saat mode Kalender Mingguan) */}
        {scheduleMode === 'calendar' && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap gap-1.5">
              {WEEKDAY_META.map((meta) => {
                const tplId = weeklySchedule[String(meta.iso)];
                const tpl = templates.find((t) => t.id === tplId) ?? null;
                const shortLabel = tpl ? tpl.name.split(' ')[0] : 'Rest';
                return (
                  <button
                    key={meta.iso}
                    type="button"
                    onClick={() => setShowWeeklyEditor(true)}
                    title={`Ubah jadwal ${meta.full}`}
                    className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                      tpl
                        ? 'bg-[#3B82F6]/10 border-[#3B82F6]/30 text-[var(--ink-blue)] hover:bg-[#3B82F6]/20'
                        : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-secondary hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    {meta.short}: {shortLabel}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setShowWeeklyEditor((v) => !v)}
              className="min-h-[40px] px-3 rounded-xl elevated-card text-xs font-semibold hover:border-[#3B82F6]/60"
            >
              {showWeeklyEditor ? 'Tutup Pengaturan Hari' : 'Atur Hari (Sen–Min)'}
            </button>
          </div>
        )}

        {scheduleMode === 'calendar' && showWeeklyEditor && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-[var(--border-subtle)]">
            {WEEKDAY_META.map((meta) => {
              const currentVal = weeklySchedule[String(meta.iso)] ?? '__rest__';
              return (
                <div
                  key={meta.iso}
                  className="elevated-card rounded-xl px-3 py-2 flex items-center justify-between gap-2"
                >
                  <label
                    htmlFor={`weekly-day-${meta.iso}`}
                    className="text-xs font-bold shrink-0 w-16"
                  >
                    {meta.full}
                  </label>
                  <select
                    id={`weekly-day-${meta.iso}`}
                    value={currentVal}
                    onChange={(e) => {
                      const val = e.target.value;
                      setWeeklyScheduleDay(meta.iso, val === '__rest__' ? null : val);
                    }}
                    className="flex-1 min-w-0 min-h-[40px] px-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-semibold"
                  >
                    <option value="__rest__">Rest Day (Istirahat)</option>
                    {templates.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Grid Kalender Bulanan + Panel Detail Tanggal */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <section className="lg:col-span-7 surface-card rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-bold">
              {formatIndonesianMonthYear(viewYear, viewMonth)}
            </h3>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleJumpToday}
                className="min-h-[38px] px-2.5 rounded-lg elevated-card text-xs font-semibold"
              >
                Hari Ini
              </button>
              <button
                type="button"
                onClick={handlePrevMonth}
                aria-label="Bulan sebelumnya"
                className="w-11 h-11 rounded-lg elevated-card flex items-center justify-center"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleNextMonth}
                aria-label="Bulan berikutnya"
                className="w-11 h-11 rounded-lg elevated-card flex items-center justify-center"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center">
            {WEEKDAY_META.map((m) => (
              <div key={m.iso} className="text-[11px] font-bold text-secondary py-1">
                {m.short}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {monthCells.map(({ dateStr, inCurrentMonth, day }) => {
              const isSelected = dateStr === selectedDateStr;
              const hasPhotos = day.photos.length > 0;
              let badgeTone = 'bg-[var(--bg-surface)] text-secondary border-[var(--border-subtle)]';
              if (day.status === 'completed') {
                badgeTone = 'bg-[#10B981]/15 text-[var(--ink-emerald)] border-[#10B981]/40';
              } else if (day.status === 'active' || day.status === 'today_workout') {
                badgeTone = 'bg-[#3B82F6]/15 text-[var(--ink-blue)] border-[#3B82F6]/50';
              } else if (day.status === 'planned') {
                badgeTone = 'bg-[#3B82F6]/8 text-[var(--ink-primary)] border-[#3B82F6]/25';
              } else if (day.status === 'today_rest') {
                badgeTone = 'bg-[#F59E0B]/12 text-[var(--ink-amber)] border-[#F59E0B]/40';
              } else if (day.status === 'missed') {
                badgeTone = 'bg-[var(--bg-surface)] text-secondary border-[var(--border-subtle)] border-dashed';
              }

              return (
                <button
                  key={dateStr}
                  type="button"
                  onClick={() => setSelectedDateStr(dateStr)}
                  aria-label={`Pilih tanggal ${formatIndonesianDate(dateStr)}`}
                  aria-pressed={isSelected}
                  className={`relative min-h-[54px] sm:min-h-[60px] p-1 rounded-xl border flex flex-col items-center justify-between transition-colors ${badgeTone} ${
                    !inCurrentMonth ? 'opacity-40' : ''
                  } ${isSelected ? 'ring-2 ring-[#3B82F6] ring-offset-1 ring-offset-[var(--bg-surface)]' : ''}`}
                >
                  <div className="w-full flex items-center justify-center sm:justify-between px-0.5">
                    <span
                      className={`text-xs font-mono-num font-bold ${
                        day.isToday ? 'underline decoration-2 underline-offset-2' : ''
                      }`}
                    >
                      {day.dayNumber}
                    </span>
                    {hasPhotos && (
                      <Camera className="hidden sm:block w-3 h-3 text-[var(--ink-blue)] shrink-0" />
                    )}
                  </div>
                  {hasPhotos && (
                    <span
                      aria-hidden="true"
                      className="sm:hidden w-1.5 h-1.5 rounded-full bg-[#3B82F6] absolute top-1 right-1"
                    />
                  )}

                  <span className="text-[10px] font-semibold truncate w-full text-center leading-tight">
                    {day.completedSessions.length > 0 ? (
                      <>
                        <span className="sm:hidden">✓</span>
                        <span className="hidden sm:inline">✓ Selesai</span>
                      </>
                    ) : scheduleMode === 'rolling' && !day.isToday ? (
                      '·'
                    ) : day.plannedTemplate ? (
                      day.plannedTemplate.name.split(' ')[0]
                    ) : (
                      'Rest'
                    )}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-[11px] text-secondary pt-1">
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-[#10B981]" /> Selesai
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-[#3B82F6]" /> Jadwal Latihan
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-slate-500" /> Rest Day
            </span>
            <span className="inline-flex items-center gap-1">
              <Camera className="w-3 h-3 text-[var(--ink-blue)]" /> Ada Foto
            </span>
          </div>
        </section>

        {/* Detail Tanggal Terpilih */}
        <section className="lg:col-span-5 surface-card rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-mono-num text-secondary">{selectedDateStr}</span>
              {selectedDay.isToday && (
                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-[#3B82F6]/15 text-[var(--ink-blue)]">
                  Hari Ini
                </span>
              )}
              {selectedDay.isOverridden && (
                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-[#F59E0B]/15 text-[var(--ink-amber)]">
                  Jadwal Diubah
                </span>
              )}
            </div>
            <h3 className="text-lg font-extrabold">{formatIndonesianDate(selectedDateStr)}</h3>
          </div>

          {/* Rencana Hari Itu */}
          <div className="elevated-card rounded-xl p-3.5 space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[11px] uppercase tracking-wider text-secondary font-semibold">
                  Jadwal Terencana
                </div>
                {selectedDay.plannedTemplate ? (
                  <div className="text-sm font-bold mt-0.5">{selectedDay.plannedTemplate.name}</div>
                ) : (
                  <div className="text-sm font-bold text-secondary mt-0.5 flex items-center gap-1.5">
                    <Coffee className="w-4 h-4 text-[var(--ink-amber)]" />
                    <span>Rest Day (Istirahat &amp; Pemulihan)</span>
                  </div>
                )}
              </div>

              {selectedDay.isToday && selectedDay.plannedTemplate && !hasActiveSession && (
                <button
                  type="button"
                  onClick={async () => {
                    await startWorkoutSession(selectedDay.plannedTemplate!.id);
                    onStartSessionFromCalendar();
                  }}
                  className="min-h-[40px] px-3 rounded-xl bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] text-white text-xs font-bold flex items-center gap-1.5 shrink-0"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Mulai</span>
                </button>
              )}
            </div>

            <div className="pt-1 border-t border-[var(--border-subtle)] space-y-1.5">
              <label
                htmlFor="calendar-date-override"
                className="block text-[11px] text-secondary font-semibold"
              >
                Tukar Jadwal Khusus Tanggal Ini
              </label>
              <div className="flex items-center gap-2">
                <select
                  id="calendar-date-override"
                  value={overrideValue}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === '__default__') {
                      setDateScheduleOverride(selectedDateStr, undefined);
                    } else if (val === '__rest__') {
                      setDateScheduleOverride(selectedDateStr, null);
                    } else {
                      setDateScheduleOverride(selectedDateStr, val);
                    }
                  }}
                  className="flex-1 min-w-0 min-h-[40px] px-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-semibold"
                >
                  <option value="__default__">Ikuti Pola Mingguan Default</option>
                  <option value="__rest__">Jadikan Rest Day</option>
                  {templates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
                {selectedDay.isOverridden && (
                  <button
                    type="button"
                    aria-label="Kembalikan ke pola default"
                    onClick={() => setDateScheduleOverride(selectedDateStr, undefined)}
                    className="w-10 h-10 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex items-center justify-center text-secondary"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Sesi Selesai di Tanggal Ini */}
          <div className="space-y-2">
            <div className="text-xs font-bold text-secondary">
              Sesi Tercatat ({selectedDay.completedSessions.length})
            </div>
            {selectedDay.completedSessions.length === 0 ? (
              <p className="text-xs text-secondary elevated-card rounded-xl p-3">
                Belum ada sesi selesai pada tanggal ini.
              </p>
            ) : (
              selectedDay.completedSessions.map((sess) => {
                const sessSets = sets.filter(
                  (st) => st.sessionId === sess.id && st.isCompleted && st.setType === 'working',
                );
                const vol = Math.round(
                  sessSets.reduce((acc, st) => acc + st.weightKg * st.reps, 0),
                );
                return (
                  <div key={sess.id} className="elevated-card rounded-xl p-3 space-y-1">
                    <div className="text-xs font-bold flex items-center gap-1.5 text-[var(--ink-emerald)]">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>{sess.sessionName}</span>
                    </div>
                    <div className="text-[11px] text-secondary font-mono-num">
                      {sessSets.length} set · {vol.toLocaleString('id-ID')} kg volume
                      {sess.cardioMinutes ? ` · Walk ${sess.cardioMinutes} mnt` : ''}
                    </div>
                    {sess.notes && <p className="text-xs text-secondary italic">{sess.notes}</p>}
                  </div>
                );
              })
            )}
          </div>

          {/* Foto Bukti Latihan Opsional untuk Tanggal Terpilih */}
          <PhotoCaptureControl
            recordedDate={selectedDateStr}
            sessionId={selectedDay.completedSessions[0]?.id ?? null}
            existingPhotos={selectedDay.photos}
            title="Foto Bukti Tanggal Ini"
          />
        </section>
      </div>
    </div>
  );
}
