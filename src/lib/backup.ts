import { VALID_MUSCLE_GROUPS } from '../data/seedExercises';
import { DEFAULT_WEEKLY_SCHEDULE, LOCAL_DEFAULT_USER_ID } from '../data/seedTemplates';
import { db, type RecompForgeDB } from '../db/dexie';
import { enqueueSync, nowIso } from '../db/repository';
import { toLocalDateStringFromIso } from './date';
import type {
  BodyMetric,
  DateOverrideMap,
  Exercise,
  MuscleGroup,
  SessionPhoto,
  SyncTableName,
  TemplateExercise,
  UserProfile,
  WeeklyScheduleMap,
  WorkoutSession,
  WorkoutSet,
  WorkoutTemplate,
} from '../types/domain';
import { isSafeImageDataUrl } from './photoUtils';

export interface RecompForgeBackupV1 {
  schemaVersion: 1;
  exportedAt: string;
  app: 'RecompForge';
  data: {
    profiles: UserProfile[];
    exercises: Exercise[];
    workout_templates: WorkoutTemplate[];
    template_exercises: TemplateExercise[];
    workout_sessions: WorkoutSession[];
    workout_sets: WorkoutSet[];
    body_metrics: BodyMetric[];
    session_photos?: SessionPhoto[];
  };
}

export const MAX_BACKUP_BYTES = 25 * 1024 * 1024; // 25 MB (mendukung foto terkompresi opsional)

const ROW_CAPS = {
  profiles: 2,
  exercises: 500,
  workout_templates: 50,
  template_exercises: 1000,
  workout_sessions: 10000,
  workout_sets: 100000,
  body_metrics: 10000,
  session_photos: 500,
} as const;

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const YMD_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function asStr(v: unknown, fallback = '', maxLen = 500): string {
  return typeof v === 'string' ? v.slice(0, maxLen) : fallback;
}

function asUuid(v: unknown): string {
  return typeof v === 'string' && UUID_REGEX.test(v) ? v : '';
}

function asNullableStr(v: unknown, maxLen = 2000): string | null {
  return typeof v === 'string' ? v.slice(0, maxLen) : null;
}

function asNum(v: unknown, fallback: number, min = -Infinity, max = Infinity): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return fallback;
  return Math.max(min, Math.min(max, v));
}

function asNullableNum(v: unknown, min = -Infinity, max = Infinity): number | null {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v !== 'number' || !Number.isFinite(v)) return null;
  return Math.max(min, Math.min(max, v));
}

function asMuscleArray(v: unknown): MuscleGroup[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((item): item is MuscleGroup => typeof item === 'string' && VALID_MUSCLE_GROUPS.has(item as MuscleGroup))
    .slice(0, 12);
}

function asStringArray(v: unknown, maxItems = 15, maxLen = 300): string[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((item): item is string => typeof item === 'string')
    .slice(0, maxItems)
    .map((s) => s.slice(0, maxLen));
}

function sanitizeWeeklySchedule(v: unknown): WeeklyScheduleMap {
  if (!isPlainObject(v)) return { ...DEFAULT_WEEKLY_SCHEDULE };
  const out: WeeklyScheduleMap = { ...DEFAULT_WEEKLY_SCHEDULE };
  for (const k of ['1', '2', '3', '4', '5', '6', '7']) {
    if (!Object.prototype.hasOwnProperty.call(v, k)) continue;
    const raw = v[k];
    out[k] = raw === null ? null : asUuid(raw) || null;
  }
  return out;
}

function sanitizeDateOverrides(v: unknown): DateOverrideMap {
  if (!isPlainObject(v)) return {};
  const out: DateOverrideMap = {};
  let count = 0;
  for (const [k, raw] of Object.entries(v)) {
    if (count >= 400) break;
    if (!YMD_REGEX.test(k)) continue;
    out[k] = raw === null ? null : asUuid(raw) || null;
    count++;
  }
  return out;
}

function sanitizeProfile(r: Record<string, unknown>): UserProfile | null {
  const id = asUuid(r.id);
  if (!id) return null;
  return {
    id,
    userId: asUuid(r.userId) || id,
    weightKg: asNum(r.weightKg, 70, 25, 350),
    heightCm: asNum(r.heightCm, 165, 80, 250),
    age: Math.round(asNum(r.age, 26, 12, 110)),
    sex: r.sex === 'female' ? 'female' : 'male',
    activityMultiplier: asNum(r.activityMultiplier, 1.55, 1.1, 2.5),
    bodyFatPct: asNullableNum(r.bodyFatPct, 3, 70),
    goal: r.goal === 'cut' || r.goal === 'lean_bulk' ? r.goal : 'recomp',
    calorieTarget: Math.round(asNum(r.calorieTarget, 2100, 800, 10000)),
    proteinTargetG: Math.round(asNum(r.proteinTargetG, 145, 0, 600)),
    barbellWeightKg: asNum(r.barbellWeightKg, 20, 0, 100),
    availablePlates: Array.isArray(r.availablePlates)
      ? r.availablePlates
          .filter((n): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0 && n <= 100)
          .slice(0, 15)
      : [20, 15, 10, 5, 2.5, 1.25],
    deloadIntervalWeeks: Math.round(asNum(r.deloadIntervalWeeks, 6, 1, 52)),
    isDeloadActive: Boolean(r.isDeloadActive),
    lastDeloadAt: asNullableStr(r.lastDeloadAt, 64),
    soundEnabled: r.soundEnabled !== false,
    vibrationEnabled: r.vibrationEnabled !== false,
    scheduleMode: r.scheduleMode === 'rolling' ? 'rolling' : 'calendar',
    weeklySchedule: sanitizeWeeklySchedule(r.weeklySchedule),
    dateOverrides: sanitizeDateOverrides(r.dateOverrides),
    createdAt: asStr(r.createdAt, nowIso(), 64),
    updatedAt: asStr(r.updatedAt, nowIso(), 64),
    deletedAt: asNullableStr(r.deletedAt, 64),
  };
}

function sanitizeExercise(r: Record<string, unknown>): Exercise | null {
  const id = asUuid(r.id);
  const name = asStr(r.name, '', 160).trim();
  if (!id || !name) return null;
  return {
    id,
    userId: r.userId ? asUuid(r.userId) || null : null,
    isSystem: Boolean(r.isSystem),
    name,
    category: r.category === 'isolation' ? 'isolation' : 'compound',
    equipment: asStr(r.equipment, 'Machine', 80),
    primaryMuscles: asMuscleArray(r.primaryMuscles),
    secondaryMuscles: asMuscleArray(r.secondaryMuscles),
    formCues: asStringArray(r.formCues),
    commonMistakes: asStringArray(r.commonMistakes),
    swapIds: Array.isArray(r.swapIds) ? r.swapIds.map(asUuid).filter(Boolean).slice(0, 12) : [],
    defaultRestSec: Math.round(asNum(r.defaultRestSec, 90, 0, 900)),
    createdAt: asStr(r.createdAt, nowIso(), 64),
    updatedAt: asStr(r.updatedAt, nowIso(), 64),
    deletedAt: asNullableStr(r.deletedAt, 64),
  };
}

function sanitizeTemplate(r: Record<string, unknown>): WorkoutTemplate | null {
  const id = asUuid(r.id);
  const name = asStr(r.name, '', 120).trim();
  if (!id || !name) return null;
  return {
    id,
    userId: asUuid(r.userId) || LOCAL_DEFAULT_USER_ID,
    name,
    focusTag: asStr(r.focusTag, '', 200),
    orderIndex: Math.round(asNum(r.orderIndex, 1, 0, 100)),
    isOptional: Boolean(r.isOptional),
    estimatedDurationMin: Math.round(asNum(r.estimatedDurationMin, 75, 1, 600)),
    createdAt: asStr(r.createdAt, nowIso(), 64),
    updatedAt: asStr(r.updatedAt, nowIso(), 64),
    deletedAt: asNullableStr(r.deletedAt, 64),
  };
}

function sanitizeTemplateExercise(r: Record<string, unknown>): TemplateExercise | null {
  const id = asUuid(r.id);
  const templateId = asUuid(r.templateId);
  const exerciseId = asUuid(r.exerciseId);
  if (!id || !templateId || !exerciseId) return null;
  const repMin = Math.round(asNum(r.repMin, 8, 1, 100));
  const repMax = Math.max(repMin, Math.round(asNum(r.repMax, 12, 1, 100)));
  const targetRirMin = asNum(r.targetRirMin, 1, 0, 10);
  const targetRirMax = Math.max(targetRirMin, asNum(r.targetRirMax, 2, 0, 10));
  return {
    id,
    userId: asUuid(r.userId) || LOCAL_DEFAULT_USER_ID,
    templateId,
    exerciseId,
    orderIndex: Math.round(asNum(r.orderIndex, 1, 0, 200)),
    supersetGroup: asNullableStr(r.supersetGroup, 16),
    targetSets: Math.round(asNum(r.targetSets, 3, 1, 30)),
    repMin,
    repMax,
    targetRirMin,
    targetRirMax,
    restSeconds: Math.round(asNum(r.restSeconds, 90, 0, 900)),
    createdAt: asStr(r.createdAt, nowIso(), 64),
    updatedAt: asStr(r.updatedAt, nowIso(), 64),
    deletedAt: asNullableStr(r.deletedAt, 64),
  };
}

function sanitizeSession(r: Record<string, unknown>): WorkoutSession | null {
  const id = asUuid(r.id);
  const sessionName = asStr(r.sessionName, '', 120).trim();
  if (!id || !sessionName) return null;
  return {
    id,
    userId: asUuid(r.userId) || LOCAL_DEFAULT_USER_ID,
    templateId: r.templateId ? asUuid(r.templateId) || null : null,
    sessionName,
    startedAt: asStr(r.startedAt, nowIso(), 64),
    completedAt: asNullableStr(r.completedAt, 64),
    isDeload: Boolean(r.isDeload),
    cardioType: asNullableStr(r.cardioType, 80),
    cardioMinutes: asNullableNum(r.cardioMinutes, 0, 600),
    cardioIncline: asNullableNum(r.cardioIncline, 0, 45),
    cardioSpeed: asNullableNum(r.cardioSpeed, 0, 40),
    notes: asNullableStr(r.notes, 4000),
    status: r.status === 'completed' ? 'completed' : 'in_progress',
    exerciseOrderIds: Array.isArray(r.exerciseOrderIds)
      ? r.exerciseOrderIds.map(asUuid).filter(Boolean).slice(0, 60)
      : undefined,
    createdAt: asStr(r.createdAt, nowIso(), 64),
    updatedAt: asStr(r.updatedAt, nowIso(), 64),
    deletedAt: asNullableStr(r.deletedAt, 64),
  };
}

function sanitizeSet(r: Record<string, unknown>): WorkoutSet | null {
  const id = asUuid(r.id);
  const sessionId = asUuid(r.sessionId);
  const exerciseId = asUuid(r.exerciseId);
  if (!id || !sessionId || !exerciseId) return null;
  return {
    id,
    userId: asUuid(r.userId) || LOCAL_DEFAULT_USER_ID,
    sessionId,
    exerciseId,
    setOrder: Math.round(asNum(r.setOrder, 1, 1, 100)),
    setType: r.setType === 'warmup' || r.setType === 'dropset' ? r.setType : 'working',
    weightKg: asNum(r.weightKg, 0, 0, 2000),
    reps: Math.round(asNum(r.reps, 0, 0, 1000)),
    rir: asNullableNum(r.rir, 0, 10),
    isCompleted: Boolean(r.isCompleted),
    completedAt: asNullableStr(r.completedAt, 64),
    createdAt: asStr(r.createdAt, nowIso(), 64),
    updatedAt: asStr(r.updatedAt, nowIso(), 64),
    deletedAt: asNullableStr(r.deletedAt, 64),
  };
}

function sanitizeMetric(r: Record<string, unknown>): BodyMetric | null {
  const id = asUuid(r.id);
  const recordedDate = asStr(r.recordedDate, '', 10);
  if (!id || !YMD_REGEX.test(recordedDate)) return null;
  return {
    id,
    userId: asUuid(r.userId) || LOCAL_DEFAULT_USER_ID,
    recordedDate,
    weightKg: asNullableNum(r.weightKg, 20, 400),
    waistCm: asNullableNum(r.waistCm, 20, 300),
    steps: asNullableNum(r.steps, 0, 200000),
    sleepHours: asNullableNum(r.sleepHours, 0, 24),
    caloriesLogged: asNullableNum(r.caloriesLogged, 0, 20000),
    proteinLoggedG: asNullableNum(r.proteinLoggedG, 0, 1000),
    notes: asNullableStr(r.notes, 2000),
    createdAt: asStr(r.createdAt, nowIso(), 64),
    updatedAt: asStr(r.updatedAt, nowIso(), 64),
    deletedAt: asNullableStr(r.deletedAt, 64),
  };
}

function sanitizeSessionPhoto(r: Record<string, unknown>): SessionPhoto | null {
  const id = asUuid(r.id);
  const recordedDate = asStr(r.recordedDate, '', 16);
  if (!id || !YMD_REGEX.test(recordedDate) || !isSafeImageDataUrl(r.dataUrl)) return null;
  return {
    id,
    userId: asUuid(r.userId) || LOCAL_DEFAULT_USER_ID,
    sessionId: r.sessionId ? asUuid(r.sessionId) || null : null,
    recordedDate,
    caption: asNullableStr(r.caption, 240),
    mimeType: r.mimeType === 'image/webp' ? 'image/webp' : 'image/jpeg',
    dataUrl: r.dataUrl,
    width: Math.round(asNum(r.width, 720, 1, 4096)),
    height: Math.round(asNum(r.height, 720, 1, 4096)),
    sizeBytes: Math.round(asNum(r.sizeBytes, 50000, 1, 700000)),
    createdAt: asStr(r.createdAt, nowIso(), 64),
    updatedAt: asStr(r.updatedAt, nowIso(), 64),
    deletedAt: asNullableStr(r.deletedAt, 64),
  };
}

export async function exportFullBackupJson(targetDb: RecompForgeDB = db): Promise<RecompForgeBackupV1> {
  const [
    profiles,
    exercises,
    workout_templates,
    template_exercises,
    workout_sessions,
    workout_sets,
    body_metrics,
    session_photos,
  ] = await Promise.all([
    targetDb.profiles.toArray(),
    targetDb.exercises.toArray(),
    targetDb.workout_templates.toArray(),
    targetDb.template_exercises.toArray(),
    targetDb.workout_sessions.toArray(),
    targetDb.workout_sets.toArray(),
    targetDb.body_metrics.toArray(),
    targetDb.session_photos.toArray(),
  ]);

  return {
    schemaVersion: 1,
    exportedAt: nowIso(),
    app: 'RecompForge',
    data: {
      profiles,
      exercises,
      workout_templates,
      template_exercises,
      workout_sessions,
      workout_sets,
      body_metrics,
      session_photos,
    },
  };
}

export function parseAndValidateBackupJson(rawText: string): RecompForgeBackupV1 {
  const byteLen = new TextEncoder().encode(rawText).byteLength;
  if (byteLen > MAX_BACKUP_BYTES) {
    throw new Error('Ukuran file backup melebihi batas 25 MB.');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText, (key, value) => {
      if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
        return undefined;
      }
      return value;
    });
  } catch {
    throw new Error('File bukan JSON yang valid.');
  }

  if (!isPlainObject(parsed) || parsed.app !== 'RecompForge' || parsed.schemaVersion !== 1) {
    throw new Error('Format file backup tidak dikenali (bukan RecompForge v1).');
  }

  if (!isPlainObject(parsed.data)) {
    throw new Error('Bagian data pada file backup tidak lengkap.');
  }

  const d = parsed.data;
  const pickArray = <T>(
    arr: unknown,
    mapper: (obj: Record<string, unknown>) => T | null,
    cap: number,
  ): T[] => {
    if (!Array.isArray(arr)) return [];
    const out: T[] = [];
    for (const item of arr) {
      if (out.length >= cap) break;
      if (!isPlainObject(item)) continue;
      const mapped = mapper(item);
      if (mapped) out.push(mapped);
    }
    return out;
  };

  return {
    schemaVersion: 1,
    exportedAt: asStr(parsed.exportedAt, nowIso(), 64),
    app: 'RecompForge',
    data: {
      profiles: pickArray(d.profiles, sanitizeProfile, ROW_CAPS.profiles),
      exercises: pickArray(d.exercises, sanitizeExercise, ROW_CAPS.exercises),
      workout_templates: pickArray(d.workout_templates, sanitizeTemplate, ROW_CAPS.workout_templates),
      template_exercises: pickArray(d.template_exercises, sanitizeTemplateExercise, ROW_CAPS.template_exercises),
      workout_sessions: pickArray(d.workout_sessions, sanitizeSession, ROW_CAPS.workout_sessions),
      workout_sets: pickArray(d.workout_sets, sanitizeSet, ROW_CAPS.workout_sets),
      body_metrics: pickArray(d.body_metrics, sanitizeMetric, ROW_CAPS.body_metrics),
      session_photos: pickArray(d.session_photos, sanitizeSessionPhoto, ROW_CAPS.session_photos),
    },
  };
}

export async function importBackupJson(
  backup: RecompForgeBackupV1,
  mode: 'merge' | 'replace',
  targetDb: RecompForgeDB = db,
): Promise<void> {
  await targetDb.transaction(
    'rw',
    [
      targetDb.profiles,
      targetDb.exercises,
      targetDb.workout_templates,
      targetDb.template_exercises,
      targetDb.workout_sessions,
      targetDb.workout_sets,
      targetDb.body_metrics,
      targetDb.session_photos,
      targetDb.sync_queue,
      targetDb.sync_meta,
    ],
    async () => {
      const currentProfile = await targetDb.profiles.toCollection().first();
      const activeUserId = currentProfile?.userId ?? LOCAL_DEFAULT_USER_ID;
      const activeProfileId = currentProfile?.id ?? LOCAL_DEFAULT_USER_ID;
      const ts = nowIso();
      const d = backup.data;
      const incomingPhotos = d.session_photos ?? [];

      if (mode === 'replace') {
        await Promise.all([
          targetDb.profiles.clear(),
          targetDb.exercises.clear(),
          targetDb.workout_templates.clear(),
          targetDb.template_exercises.clear(),
          targetDb.workout_sessions.clear(),
          targetDb.workout_sets.clear(),
          targetDb.body_metrics.clear(),
          targetDb.session_photos.clear(),
          targetDb.sync_queue.clear(),
        ]);
        await targetDb.sync_meta.delete('last_pulled_at');

        const profiles = d.profiles.slice(0, 1).map((p) => ({
          ...p,
          id: activeProfileId,
          userId: activeUserId,
        }));
        const rebind = <T extends { userId: string }>(rows: T[]): T[] =>
          rows.map((r) => ({ ...r, userId: activeUserId }));

        if (profiles.length > 0) await targetDb.profiles.bulkPut(profiles);
        if (d.exercises.length > 0) {
          await targetDb.exercises.bulkPut(
            d.exercises.map((e) => (e.isSystem ? e : { ...e, userId: activeUserId })),
          );
        }
        if (d.workout_templates.length > 0) await targetDb.workout_templates.bulkPut(rebind(d.workout_templates));
        if (d.template_exercises.length > 0) await targetDb.template_exercises.bulkPut(rebind(d.template_exercises));
        if (d.workout_sessions.length > 0) await targetDb.workout_sessions.bulkPut(rebind(d.workout_sessions));
        if (d.workout_sets.length > 0) await targetDb.workout_sets.bulkPut(rebind(d.workout_sets));
        if (d.body_metrics.length > 0) await targetDb.body_metrics.bulkPut(rebind(d.body_metrics));
        if (incomingPhotos.length > 0) await targetDb.session_photos.bulkPut(rebind(incomingPhotos));

        if (activeUserId !== LOCAL_DEFAULT_USER_ID) {
          for (const p of profiles) await enqueueSync(targetDb, 'profiles', p.id, 'upsert', ts);
          for (const ex of d.exercises) {
            if (!ex.isSystem) await enqueueSync(targetDb, 'exercises', ex.id, ex.deletedAt ? 'delete' : 'upsert', ts);
          }
          for (const t of d.workout_templates) await enqueueSync(targetDb, 'workout_templates', t.id, 'upsert', ts);
          for (const te of d.template_exercises) await enqueueSync(targetDb, 'template_exercises', te.id, 'upsert', ts);
          for (const s of d.workout_sessions) await enqueueSync(targetDb, 'workout_sessions', s.id, 'upsert', ts);
          for (const st of d.workout_sets) await enqueueSync(targetDb, 'workout_sets', st.id, 'upsert', ts);
          for (const m of d.body_metrics) await enqueueSync(targetDb, 'body_metrics', m.id, 'upsert', ts);
          for (const ph of incomingPhotos) await enqueueSync(targetDb, 'session_photos', ph.id, 'upsert', ts);
        }
        return;
      }

      // Mode MERGE dengan LWW dan proteksi terhadap overwrite system exercises
      const mergeRows = async <T extends { id: string; userId: string; updatedAt: string; deletedAt: string | null }>(
        tableName: SyncTableName,
        table: { get: (id: string) => Promise<T | undefined>; put: (row: T) => Promise<unknown> },
        incoming: T[],
      ) => {
        for (const item of incoming) {
          const rebound = { ...item, userId: activeUserId };
          const local = await table.get(rebound.id);
          if (!local || Date.parse(rebound.updatedAt) > Date.parse(local.updatedAt)) {
            await table.put(rebound);
            if (activeUserId !== LOCAL_DEFAULT_USER_ID) {
              await enqueueSync(targetDb, tableName, rebound.id, rebound.deletedAt ? 'delete' : 'upsert', ts);
            }
          }
        }
      };

      if (d.profiles.length > 0) {
        const incProfile = { ...d.profiles[0], id: activeProfileId, userId: activeUserId };
        if (!currentProfile || Date.parse(incProfile.updatedAt) > Date.parse(currentProfile.updatedAt)) {
          await targetDb.profiles.put(incProfile);
          if (activeUserId !== LOCAL_DEFAULT_USER_ID) {
            await enqueueSync(targetDb, 'profiles', incProfile.id, 'upsert', ts);
          }
        }
      }

      for (const ex of d.exercises) {
        if (ex.isSystem) continue; // Jangan pernah menimpa katalog sistem saat merge
        const rebound = { ...ex, userId: activeUserId };
        const local = await targetDb.exercises.get(rebound.id);
        if (local?.isSystem) continue;
        if (!local || Date.parse(rebound.updatedAt) > Date.parse(local.updatedAt)) {
          await targetDb.exercises.put(rebound);
          if (activeUserId !== LOCAL_DEFAULT_USER_ID) {
            await enqueueSync(targetDb, 'exercises', rebound.id, rebound.deletedAt ? 'delete' : 'upsert', ts);
          }
        }
      }

      await mergeRows('workout_templates', targetDb.workout_templates, d.workout_templates);
      await mergeRows('template_exercises', targetDb.template_exercises, d.template_exercises);
      await mergeRows('workout_sessions', targetDb.workout_sessions, d.workout_sessions);
      await mergeRows('workout_sets', targetDb.workout_sets, d.workout_sets);
      await mergeRows('body_metrics', targetDb.body_metrics, d.body_metrics);
      await mergeRows('session_photos', targetDb.session_photos, incomingPhotos);
    },
  );
}

/** Netralisasi CSV formula injection (=, +, -, @, whitespace/BOM/newline prefix) */
export function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  let str = String(value);
  if (typeof value !== 'number' && (/^[\s\uFEFF]*[=+\-@]/.test(str) || /^[\t\r\n]/.test(str))) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export async function exportWorkoutLogsCsv(targetDb: RecompForgeDB = db): Promise<string> {
  const [sessions, sets, exercises] = await Promise.all([
    targetDb.workout_sessions.filter((s) => s.deletedAt === null).toArray(),
    targetDb.workout_sets.filter((s) => s.deletedAt === null).toArray(),
    targetDb.exercises.toArray(),
  ]);

  const sessionMap = new Map(sessions.map((s) => [s.id, s]));
  const exerciseMap = new Map(exercises.map((e) => [e.id, e]));

  const header = [
    'Tanggal',
    'Sesi',
    'Deload',
    'Gerakan',
    'Set',
    'Tipe',
    'Beban (kg)',
    'Rep',
    'RIR',
    'Selesai',
  ].join(',');

  const rows = sets
    .filter((st) => sessionMap.has(st.sessionId))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .map((st) => {
      const sess = sessionMap.get(st.sessionId)!;
      const ex = exerciseMap.get(st.exerciseId);
      return [
        escapeCsvCell(toLocalDateStringFromIso(sess.startedAt)),
        escapeCsvCell(sess.sessionName),
        escapeCsvCell(sess.isDeload ? 'Ya' : 'Tidak'),
        escapeCsvCell(ex?.name ?? st.exerciseId),
        escapeCsvCell(st.setOrder),
        escapeCsvCell(st.setType),
        escapeCsvCell(st.weightKg),
        escapeCsvCell(st.reps),
        escapeCsvCell(st.rir ?? ''),
        escapeCsvCell(st.isCompleted ? 'Ya' : 'Belum'),
      ].join(',');
    });

  return [header, ...rows].join('\n');
}

export async function exportBodyMetricsCsv(targetDb: RecompForgeDB = db): Promise<string> {
  const metrics = (await targetDb.body_metrics.filter((m) => m.deletedAt === null).toArray()).sort(
    (a, b) => a.recordedDate.localeCompare(b.recordedDate),
  );

  const header = [
    'Tanggal',
    'BB (kg)',
    'Lingkar Perut (cm)',
    'Langkah',
    'Tidur (jam)',
    'Kalori (kkal)',
    'Protein (g)',
    'Catatan',
  ].join(',');

  const rows = metrics.map((m) =>
    [
      escapeCsvCell(m.recordedDate),
      escapeCsvCell(m.weightKg ?? ''),
      escapeCsvCell(m.waistCm ?? ''),
      escapeCsvCell(m.steps ?? ''),
      escapeCsvCell(m.sleepHours ?? ''),
      escapeCsvCell(m.caloriesLogged ?? ''),
      escapeCsvCell(m.proteinLoggedG ?? ''),
      escapeCsvCell(m.notes ?? ''),
    ].join(','),
  );

  return [header, ...rows].join('\n');
}

export function triggerFileDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  // Pada Android WebView / Tauri v2, <a download> kadang no-op — coba Web Share sheet lebih dulu
  if (typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window && typeof navigator !== 'undefined') {
    const file = typeof File !== 'undefined' ? new File([blob], filename, { type: mimeType }) : null;
    if (file && typeof navigator.share === 'function' && (!navigator.canShare || navigator.canShare({ files: [file] }))) {
      navigator.share({ files: [file], title: filename }).catch(() => {
        // Fallback ke download anchor jika user menutup share sheet atau WebView menolak
      });
      return;
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
