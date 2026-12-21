import { VALID_MUSCLE_GROUPS } from '../data/seedExercises';
import { DEFAULT_WEEKLY_SCHEDULE, LOCAL_DEFAULT_USER_ID } from '../data/seedTemplates';
import { db, type RecompForgeDB } from '../db/dexie';
import { migrateLocalOwnerToCloudUser } from '../db/repository';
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
import { getSupabaseClient } from './supabase';

const TABLE_ORDER: SyncTableName[] = [
  'profiles',
  'exercises',
  'workout_templates',
  'template_exercises',
  'workout_sessions',
  'workout_sets',
  'body_metrics',
  'session_photos',
];

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function safeNum(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function safeMuscles(v: unknown): MuscleGroup[] {
  if (!Array.isArray(v)) return [];
  return v.filter((m): m is MuscleGroup => typeof m === 'string' && VALID_MUSCLE_GROUPS.has(m as MuscleGroup));
}

function parseTimestampMs(iso: string | null | undefined): number {
  if (!iso) return 0;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : 0;
}

function isMissingSchemaError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  if (err.code === 'PGRST204' || err.code === 'PGRST205' || err.code === '42703' || err.code === '42P01') {
    return true;
  }
  const msg = err.message ?? '';
  return /schema cache|does not exist|Could not find/i.test(msg);
}

function safeWeeklySchedule(raw: unknown): WeeklyScheduleMap | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const obj = raw as Record<string, unknown>;
  const out: WeeklyScheduleMap = { ...DEFAULT_WEEKLY_SCHEDULE };
  for (const k of ['1', '2', '3', '4', '5', '6', '7']) {
    if (!Object.prototype.hasOwnProperty.call(obj, k)) continue;
    const val = obj[k];
    out[k] = typeof val === 'string' && UUID_REGEX.test(val) ? val : null;
  }
  return out;
}

function safeDateOverrides(raw: unknown): DateOverrideMap | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const out: DateOverrideMap = {};
  for (const [k, val] of Object.entries(raw as Record<string, unknown>)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(k)) continue;
    out[k] = typeof val === 'string' && UUID_REGEX.test(val) ? val : null;
  }
  return out;
}

function toSnakeProfile(p: UserProfile, includeCalendarCols = true) {
  const base: Record<string, unknown> = {
    id: p.id,
    weight_kg: p.weightKg,
    height_cm: p.heightCm,
    age: p.age,
    sex: p.sex,
    activity_multiplier: p.activityMultiplier,
    body_fat_pct: p.bodyFatPct,
    goal: p.goal,
    calorie_target: p.calorieTarget,
    protein_target_g: p.proteinTargetG,
    barbell_weight_kg: p.barbellWeightKg,
    available_plates: p.availablePlates,
    deload_interval_weeks: p.deloadIntervalWeeks,
    is_deload_active: p.isDeloadActive,
    last_deload_at: p.lastDeloadAt,
    sound_enabled: p.soundEnabled,
    vibration_enabled: p.vibrationEnabled,
    created_at: p.createdAt,
    updated_at: p.updatedAt,
    deleted_at: p.deletedAt,
  };
  if (includeCalendarCols) {
    base.schedule_mode = p.scheduleMode ?? 'calendar';
    base.weekly_schedule = p.weeklySchedule ?? DEFAULT_WEEKLY_SCHEDULE;
    base.date_overrides = p.dateOverrides ?? {};
  }
  return base;
}

function fromSnakeProfile(r: Record<string, unknown>, local?: UserProfile): UserProfile | null {
  const id = typeof r.id === 'string' && UUID_REGEX.test(r.id) ? r.id : '';
  if (!id) return null;
  return {
    id,
    userId: id,
    weightKg: safeNum(r.weight_kg, 70),
    heightCm: safeNum(r.height_cm, 165),
    age: safeNum(r.age, 26),
    sex: r.sex === 'female' ? 'female' : 'male',
    activityMultiplier: safeNum(r.activity_multiplier, 1.55),
    bodyFatPct: r.body_fat_pct != null ? safeNum(r.body_fat_pct) : null,
    goal: r.goal === 'cut' || r.goal === 'lean_bulk' ? r.goal : 'recomp',
    calorieTarget: safeNum(r.calorie_target, 2100),
    proteinTargetG: safeNum(r.protein_target_g, 145),
    barbellWeightKg: safeNum(r.barbell_weight_kg, 20),
    availablePlates: Array.isArray(r.available_plates)
      ? r.available_plates.map((n) => safeNum(n, 0)).filter((n) => n > 0)
      : [20, 15, 10, 5, 2.5, 1.25],
    deloadIntervalWeeks: safeNum(r.deload_interval_weeks, 6),
    isDeloadActive: Boolean(r.is_deload_active),
    lastDeloadAt: typeof r.last_deload_at === 'string' ? r.last_deload_at : null,
    soundEnabled: r.sound_enabled !== false,
    vibrationEnabled: r.vibration_enabled !== false,
    scheduleMode:
      r.schedule_mode === 'rolling' || r.schedule_mode === 'calendar'
        ? r.schedule_mode
        : local?.scheduleMode ?? 'calendar',
    weeklySchedule: safeWeeklySchedule(r.weekly_schedule) ?? local?.weeklySchedule ?? { ...DEFAULT_WEEKLY_SCHEDULE },
    dateOverrides: safeDateOverrides(r.date_overrides) ?? local?.dateOverrides ?? {},
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
    deletedAt: typeof r.deleted_at === 'string' ? r.deleted_at : null,
  };
}

function toSnakeExercise(e: Exercise, cloudUserId: string) {
  return {
    id: e.id,
    user_id: e.isSystem ? null : cloudUserId,
    is_system: e.isSystem,
    name: e.name,
    category: e.category,
    equipment: e.equipment,
    primary_muscles: e.primaryMuscles,
    secondary_muscles: e.secondaryMuscles,
    form_cues: e.formCues,
    common_mistakes: e.commonMistakes,
    swap_ids: e.swapIds,
    default_rest_sec: e.defaultRestSec,
    created_at: e.createdAt,
    updated_at: e.updatedAt,
    deleted_at: e.deletedAt,
  };
}

function fromSnakeExercise(r: Record<string, unknown>): Exercise | null {
  const id = typeof r.id === 'string' && UUID_REGEX.test(r.id) ? r.id : '';
  if (!id || typeof r.name !== 'string') return null;
  return {
    id,
    userId: typeof r.user_id === 'string' ? r.user_id : null,
    isSystem: Boolean(r.is_system),
    name: r.name,
    category: r.category === 'isolation' ? 'isolation' : 'compound',
    equipment: typeof r.equipment === 'string' ? r.equipment : 'Machine',
    primaryMuscles: safeMuscles(r.primary_muscles),
    secondaryMuscles: safeMuscles(r.secondary_muscles),
    formCues: Array.isArray(r.form_cues) ? r.form_cues.filter((v): v is string => typeof v === 'string') : [],
    commonMistakes: Array.isArray(r.common_mistakes)
      ? r.common_mistakes.filter((v): v is string => typeof v === 'string')
      : [],
    swapIds: Array.isArray(r.swap_ids)
      ? r.swap_ids.filter((v): v is string => typeof v === 'string' && UUID_REGEX.test(v))
      : [],
    defaultRestSec: safeNum(r.default_rest_sec, 90),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
    deletedAt: typeof r.deleted_at === 'string' ? r.deleted_at : null,
  };
}

function toSnakeTemplate(t: WorkoutTemplate, cloudUserId: string) {
  return {
    id: t.id,
    user_id: cloudUserId,
    name: t.name,
    focus_tag: t.focusTag,
    order_index: t.orderIndex,
    is_optional: t.isOptional,
    estimated_duration_min: t.estimatedDurationMin,
    created_at: t.createdAt,
    updated_at: t.updatedAt,
    deleted_at: t.deletedAt,
  };
}

function fromSnakeTemplate(r: Record<string, unknown>): WorkoutTemplate | null {
  const id = typeof r.id === 'string' && UUID_REGEX.test(r.id) ? r.id : '';
  const userId = typeof r.user_id === 'string' ? r.user_id : '';
  if (!id || !userId || typeof r.name !== 'string') return null;
  return {
    id,
    userId,
    name: r.name,
    focusTag: typeof r.focus_tag === 'string' ? r.focus_tag : '',
    orderIndex: safeNum(r.order_index, 1),
    isOptional: Boolean(r.is_optional),
    estimatedDurationMin: safeNum(r.estimated_duration_min, 75),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
    deletedAt: typeof r.deleted_at === 'string' ? r.deleted_at : null,
  };
}

function toSnakeTemplateExercise(te: TemplateExercise, cloudUserId: string) {
  return {
    id: te.id,
    user_id: cloudUserId,
    template_id: te.templateId,
    exercise_id: te.exerciseId,
    order_index: te.orderIndex,
    superset_group: te.supersetGroup,
    target_sets: te.targetSets,
    rep_min: te.repMin,
    rep_max: te.repMax,
    target_rir_min: te.targetRirMin,
    target_rir_max: te.targetRirMax,
    rest_seconds: te.restSeconds,
    created_at: te.createdAt,
    updated_at: te.updatedAt,
    deleted_at: te.deletedAt,
  };
}

function fromSnakeTemplateExercise(r: Record<string, unknown>): TemplateExercise | null {
  const id = typeof r.id === 'string' && UUID_REGEX.test(r.id) ? r.id : '';
  const userId = typeof r.user_id === 'string' ? r.user_id : '';
  if (!id || !userId) return null;
  return {
    id,
    userId,
    templateId: String(r.template_id),
    exerciseId: String(r.exercise_id),
    orderIndex: safeNum(r.order_index, 1),
    supersetGroup: typeof r.superset_group === 'string' ? r.superset_group : null,
    targetSets: safeNum(r.target_sets, 3),
    repMin: safeNum(r.rep_min, 8),
    repMax: safeNum(r.rep_max, 12),
    targetRirMin: safeNum(r.target_rir_min, 1),
    targetRirMax: safeNum(r.target_rir_max, 2),
    restSeconds: safeNum(r.rest_seconds, 90),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
    deletedAt: typeof r.deleted_at === 'string' ? r.deleted_at : null,
  };
}

function toSnakeSession(s: WorkoutSession, cloudUserId: string) {
  return {
    id: s.id,
    user_id: cloudUserId,
    template_id: s.templateId,
    session_name: s.sessionName,
    started_at: s.startedAt,
    completed_at: s.completedAt,
    is_deload: s.isDeload,
    cardio_type: s.cardioType,
    cardio_minutes: s.cardioMinutes,
    cardio_incline: s.cardioIncline,
    cardio_speed: s.cardioSpeed,
    notes: s.notes,
    status: s.status,
    exercise_order_ids: s.exerciseOrderIds ?? [],
    created_at: s.createdAt,
    updated_at: s.updatedAt,
    deleted_at: s.deletedAt,
  };
}

function fromSnakeSession(r: Record<string, unknown>): WorkoutSession | null {
  const id = typeof r.id === 'string' && UUID_REGEX.test(r.id) ? r.id : '';
  const userId = typeof r.user_id === 'string' ? r.user_id : '';
  if (!id || !userId || typeof r.session_name !== 'string') return null;
  return {
    id,
    userId,
    templateId: typeof r.template_id === 'string' ? r.template_id : null,
    sessionName: r.session_name,
    startedAt: String(r.started_at),
    completedAt: typeof r.completed_at === 'string' ? r.completed_at : null,
    isDeload: Boolean(r.is_deload),
    cardioType: typeof r.cardio_type === 'string' ? r.cardio_type : null,
    cardioMinutes: r.cardio_minutes != null ? safeNum(r.cardio_minutes) : null,
    cardioIncline: r.cardio_incline != null ? safeNum(r.cardio_incline) : null,
    cardioSpeed: r.cardio_speed != null ? safeNum(r.cardio_speed) : null,
    notes: typeof r.notes === 'string' ? r.notes : null,
    status: r.status === 'completed' ? 'completed' : 'in_progress',
    exerciseOrderIds: Array.isArray(r.exercise_order_ids)
      ? r.exercise_order_ids.filter((v): v is string => typeof v === 'string' && UUID_REGEX.test(v))
      : undefined,
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
    deletedAt: typeof r.deleted_at === 'string' ? r.deleted_at : null,
  };
}

function toSnakeSet(st: WorkoutSet, cloudUserId: string) {
  return {
    id: st.id,
    user_id: cloudUserId,
    session_id: st.sessionId,
    exercise_id: st.exerciseId,
    set_order: st.setOrder,
    set_type: st.setType,
    weight_kg: st.weightKg,
    reps: st.reps,
    rir: st.rir,
    is_completed: st.isCompleted,
    completed_at: st.completedAt,
    created_at: st.createdAt,
    updated_at: st.updatedAt,
    deleted_at: st.deletedAt,
  };
}

function fromSnakeSet(r: Record<string, unknown>): WorkoutSet | null {
  const id = typeof r.id === 'string' && UUID_REGEX.test(r.id) ? r.id : '';
  const userId = typeof r.user_id === 'string' ? r.user_id : '';
  if (!id || !userId) return null;
  return {
    id,
    userId,
    sessionId: String(r.session_id),
    exerciseId: String(r.exercise_id),
    setOrder: safeNum(r.set_order, 1),
    setType: r.set_type === 'warmup' || r.set_type === 'dropset' ? r.set_type : 'working',
    weightKg: safeNum(r.weight_kg, 0),
    reps: safeNum(r.reps, 0),
    rir: r.rir != null ? safeNum(r.rir) : null,
    isCompleted: Boolean(r.is_completed),
    completedAt: typeof r.completed_at === 'string' ? r.completed_at : null,
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
    deletedAt: typeof r.deleted_at === 'string' ? r.deleted_at : null,
  };
}

function toSnakeMetric(m: BodyMetric, cloudUserId: string) {
  return {
    id: m.id,
    user_id: cloudUserId,
    recorded_date: m.recordedDate,
    weight_kg: m.weightKg,
    waist_cm: m.waistCm,
    steps: m.steps,
    sleep_hours: m.sleepHours,
    calories_logged: m.caloriesLogged,
    protein_logged_g: m.proteinLoggedG,
    notes: m.notes,
    created_at: m.createdAt,
    updated_at: m.updatedAt,
    deleted_at: m.deletedAt,
  };
}

function fromSnakeMetric(r: Record<string, unknown>): BodyMetric | null {
  const id = typeof r.id === 'string' && UUID_REGEX.test(r.id) ? r.id : '';
  const userId = typeof r.user_id === 'string' ? r.user_id : '';
  if (!id || !userId || typeof r.recorded_date !== 'string') return null;
  return {
    id,
    userId,
    recordedDate: r.recorded_date,
    weightKg: r.weight_kg != null ? safeNum(r.weight_kg) : null,
    waistCm: r.waist_cm != null ? safeNum(r.waist_cm) : null,
    steps: r.steps != null ? safeNum(r.steps) : null,
    sleepHours: r.sleep_hours != null ? safeNum(r.sleep_hours) : null,
    caloriesLogged: r.calories_logged != null ? safeNum(r.calories_logged) : null,
    proteinLoggedG: r.protein_logged_g != null ? safeNum(r.protein_logged_g) : null,
    notes: typeof r.notes === 'string' ? r.notes : null,
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
    deletedAt: typeof r.deleted_at === 'string' ? r.deleted_at : null,
  };
}

function toSnakeSessionPhoto(p: SessionPhoto, cloudUserId: string) {
  return {
    id: p.id,
    user_id: cloudUserId,
    session_id: p.sessionId,
    recorded_date: p.recordedDate,
    caption: p.caption,
    mime_type: p.mimeType,
    data_url: p.dataUrl,
    width: p.width,
    height: p.height,
    size_bytes: p.sizeBytes,
    created_at: p.createdAt,
    updated_at: p.updatedAt,
    deleted_at: p.deletedAt,
  };
}

function fromSnakeSessionPhoto(r: Record<string, unknown>): SessionPhoto | null {
  const id = typeof r.id === 'string' && UUID_REGEX.test(r.id) ? r.id : '';
  const userId = typeof r.user_id === 'string' ? r.user_id : '';
  const recordedDate = typeof r.recorded_date === 'string' ? r.recorded_date : '';
  if (!id || !userId || !recordedDate || !isSafeImageDataUrl(r.data_url)) return null;
  return {
    id,
    userId,
    sessionId: typeof r.session_id === 'string' && UUID_REGEX.test(r.session_id) ? r.session_id : null,
    recordedDate,
    caption: typeof r.caption === 'string' ? r.caption : null,
    mimeType: r.mime_type === 'image/webp' ? 'image/webp' : 'image/jpeg',
    dataUrl: r.data_url,
    width: safeNum(r.width, 720),
    height: safeNum(r.height, 720),
    sizeBytes: safeNum(r.size_bytes, 50000),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
    deletedAt: typeof r.deleted_at === 'string' ? r.deleted_at : null,
  };
}

export interface SyncRunResult {
  pushed: number;
  pulled: number;
  error: string | null;
}

let syncInFlight = false;

export async function runSupabaseSync(targetDb: RecompForgeDB = db): Promise<SyncRunResult> {
  if (syncInFlight) return { pushed: 0, pulled: 0, error: null };
  const client = getSupabaseClient();
  if (!client) return { pushed: 0, pulled: 0, error: null };
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { pushed: 0, pulled: 0, error: 'Offline' };
  }

  syncInFlight = true;
  let pushed = 0;
  let pulled = 0;

  try {
    const { data: userData, error: authErr } = await client.auth.getUser();
    if (authErr) throw new Error(authErr.message);
    const cloudUserId = userData?.user?.id;
    if (!cloudUserId) {
      return { pushed: 0, pulled: 0, error: null };
    }

    // Cek apakah akun cloud sudah punya data profil/template (untuk perangkat ke-2)
    const { data: existingCloudProfile } = await client
      .from('profiles')
      .select('id')
      .eq('id', cloudUserId)
      .maybeSingle();

    await migrateLocalOwnerToCloudUser(cloudUserId, Boolean(existingCloudProfile), targetDb);

    // 1. Pull per-table cursor agar kegagalan schema pada satu tabel tidak memajukan cursor tabel tsb
    const legacyMeta = await targetDb.sync_meta.get('last_pulled_at');
    const legacyLastPulledAt = legacyMeta?.value ?? '1970-01-01T00:00:00.000Z';

    const pullTable = async (tableName: SyncTableName) => {
      const cursorKey = `last_pulled_at:${tableName}`;
      const tableMeta = await targetDb.sync_meta.get(cursorKey);
      const lastPulledAt = tableMeta?.value ?? legacyLastPulledAt;
      let maxTableUpdatedMs = parseTimestampMs(lastPulledAt);
      const pageSize = 1000;
      let offset = 0;

      while (true) {
        const { data, error } = await client
          .from(tableName)
          .select('*')
          .gt('updated_at', lastPulledAt)
          .order('updated_at', { ascending: true })
          .range(offset, offset + pageSize - 1);

        if (error) {
          if (tableName === 'session_photos' && isMissingSchemaError(error)) {
            await targetDb.sync_meta.put({ key: 'schema_missing_v2', value: 'true' });
            return;
          }
          throw new Error(`Pull ${tableName}: ${error.message}`);
        }
        if (tableName === 'session_photos') {
          await targetDb.sync_meta.delete('schema_missing_v2');
        }
        if (!data || data.length === 0) break;

        for (const row of data as Record<string, unknown>[]) {
          const serverUpdated = String(row.updated_at ?? '');
          const serverMs = parseTimestampMs(serverUpdated);
          if (serverMs > maxTableUpdatedMs) maxTableUpdatedMs = serverMs;

          if (tableName === 'profiles') {
            const rowId = typeof row.id === 'string' ? row.id : '';
            const local = rowId ? await targetDb.profiles.get(rowId) : undefined;
            const mapped = fromSnakeProfile(row, local);
            if (!mapped || mapped.id !== cloudUserId) continue;
            if (!local || serverMs > parseTimestampMs(local.updatedAt)) {
              await targetDb.profiles.put(mapped);
              pulled++;
            }
          } else if (tableName === 'exercises') {
            const mapped = fromSnakeExercise(row);
            if (!mapped) continue;
            const local = await targetDb.exercises.get(mapped.id);
            if (!local || serverMs > parseTimestampMs(local.updatedAt)) {
              await targetDb.exercises.put(mapped);
              pulled++;
            }
          } else if (tableName === 'workout_templates') {
            const mapped = fromSnakeTemplate(row);
            if (!mapped || mapped.userId !== cloudUserId) continue;
            const local = await targetDb.workout_templates.get(mapped.id);
            if (!local || serverMs > parseTimestampMs(local.updatedAt)) {
              await targetDb.workout_templates.put(mapped);
              pulled++;
            }
          } else if (tableName === 'template_exercises') {
            const mapped = fromSnakeTemplateExercise(row);
            if (!mapped || mapped.userId !== cloudUserId) continue;
            const local = await targetDb.template_exercises.get(mapped.id);
            if (!local || serverMs > parseTimestampMs(local.updatedAt)) {
              await targetDb.template_exercises.put(mapped);
              pulled++;
            }
          } else if (tableName === 'workout_sessions') {
            const mapped = fromSnakeSession(row);
            if (!mapped || mapped.userId !== cloudUserId) continue;
            const local = await targetDb.workout_sessions.get(mapped.id);
            if (!local || serverMs > parseTimestampMs(local.updatedAt)) {
              await targetDb.workout_sessions.put({
                ...mapped,
                exerciseOrderIds:
                  mapped.exerciseOrderIds && mapped.exerciseOrderIds.length > 0
                    ? mapped.exerciseOrderIds
                    : local?.exerciseOrderIds,
                sessionSlots: local?.sessionSlots,
              });
              pulled++;
            }
          } else if (tableName === 'workout_sets') {
            const mapped = fromSnakeSet(row);
            if (!mapped || mapped.userId !== cloudUserId) continue;
            const local = await targetDb.workout_sets.get(mapped.id);
            if (!local || serverMs > parseTimestampMs(local.updatedAt)) {
              await targetDb.workout_sets.put(mapped);
              pulled++;
            }
          } else if (tableName === 'body_metrics') {
            const mapped = fromSnakeMetric(row);
            if (!mapped || mapped.userId !== cloudUserId) continue;
            const local = await targetDb.body_metrics.get(mapped.id);
            if (!local || serverMs > parseTimestampMs(local.updatedAt)) {
              await targetDb.body_metrics.put(mapped);
              pulled++;
            }
          } else if (tableName === 'session_photos') {
            const mapped = fromSnakeSessionPhoto(row);
            if (!mapped || mapped.userId !== cloudUserId) continue;
            const local = await targetDb.session_photos.get(mapped.id);
            if (!local || serverMs > parseTimestampMs(local.updatedAt)) {
              await targetDb.session_photos.put(mapped);
              pulled++;
            }
          }
        }

        if (data.length < pageSize) break;
        offset += pageSize;
      }

      const nextCursorIso =
        maxTableUpdatedMs > 0
          ? new Date(Math.max(0, maxTableUpdatedMs - 5000)).toISOString()
          : new Date().toISOString();
      await targetDb.sync_meta.put({ key: cursorKey, value: nextCursorIso });
    };

    for (const tableName of TABLE_ORDER) {
      await pullTable(tableName);
    }

    // 2. Push pending queue in dependency order (only matching owner, snapshot updatedAt)
    const queue = await targetDb.sync_queue.toArray();
    for (const tableName of TABLE_ORDER) {
      const items = queue.filter((q) => q.tableName === tableName);
      if (items.length === 0) continue;

      const recordsToPush: Record<string, unknown>[] = [];
      const pushedSnapshots: { queueId: string; updatedAt: string }[] = [];

      for (const q of items) {
        let validOwner = false;
        if (tableName === 'profiles') {
          const rec = await targetDb.profiles.get(q.recordId);
          if (rec && (rec.id === cloudUserId || rec.id === LOCAL_DEFAULT_USER_ID)) {
            recordsToPush.push(toSnakeProfile({ ...rec, id: cloudUserId, userId: cloudUserId }));
            validOwner = true;
          }
        } else if (tableName === 'exercises') {
          const rec = await targetDb.exercises.get(q.recordId);
          if (rec && !rec.isSystem && (rec.userId === cloudUserId || rec.userId === LOCAL_DEFAULT_USER_ID)) {
            recordsToPush.push(toSnakeExercise(rec, cloudUserId));
            validOwner = true;
          }
        } else if (tableName === 'workout_templates') {
          const rec = await targetDb.workout_templates.get(q.recordId);
          if (rec && (rec.userId === cloudUserId || rec.userId === LOCAL_DEFAULT_USER_ID)) {
            recordsToPush.push(toSnakeTemplate(rec, cloudUserId));
            validOwner = true;
          }
        } else if (tableName === 'template_exercises') {
          const rec = await targetDb.template_exercises.get(q.recordId);
          if (rec && (rec.userId === cloudUserId || rec.userId === LOCAL_DEFAULT_USER_ID)) {
            recordsToPush.push(toSnakeTemplateExercise(rec, cloudUserId));
            validOwner = true;
          }
        } else if (tableName === 'workout_sessions') {
          const rec = await targetDb.workout_sessions.get(q.recordId);
          if (rec && (rec.userId === cloudUserId || rec.userId === LOCAL_DEFAULT_USER_ID)) {
            recordsToPush.push(toSnakeSession(rec, cloudUserId));
            validOwner = true;
          }
        } else if (tableName === 'workout_sets') {
          const rec = await targetDb.workout_sets.get(q.recordId);
          if (rec && (rec.userId === cloudUserId || rec.userId === LOCAL_DEFAULT_USER_ID)) {
            recordsToPush.push(toSnakeSet(rec, cloudUserId));
            validOwner = true;
          }
        } else if (tableName === 'body_metrics') {
          const rec = await targetDb.body_metrics.get(q.recordId);
          if (rec && (rec.userId === cloudUserId || rec.userId === LOCAL_DEFAULT_USER_ID)) {
            recordsToPush.push(toSnakeMetric(rec, cloudUserId));
            validOwner = true;
          }
        } else if (tableName === 'session_photos') {
          const rec = await targetDb.session_photos.get(q.recordId);
          if (rec && (rec.userId === cloudUserId || rec.userId === LOCAL_DEFAULT_USER_ID)) {
            recordsToPush.push(toSnakeSessionPhoto(rec, cloudUserId));
            validOwner = true;
          }
        }

        if (validOwner) {
          pushedSnapshots.push({ queueId: q.id, updatedAt: q.updatedAt });
        } else {
          // Bersihkan item yatim/tidak valid agar pendingCount tidak macet selamanya
          await targetDb.sync_queue.delete(q.id);
        }
      }

      if (recordsToPush.length > 0) {
        let { error } = await client.from(tableName).upsert(recordsToPush, { onConflict: 'id' });
        if (error && tableName === 'profiles' && isMissingSchemaError(error)) {
          const legacyProfiles = recordsToPush.map((rec) => {
            const copy = { ...rec };
            delete copy.schedule_mode;
            delete copy.weekly_schedule;
            delete copy.date_overrides;
            return copy;
          });
          const retry = await client.from('profiles').upsert(legacyProfiles, { onConflict: 'id' });
          error = retry.error;
          if (!error) {
            await targetDb.sync_meta.put({ key: 'profiles_calendar_cols_pending', value: 'true' });
          }
        } else if (!error && tableName === 'profiles') {
          await targetDb.sync_meta.delete('profiles_calendar_cols_pending');
        }
        if (error && tableName === 'session_photos' && isMissingSchemaError(error)) {
          // Schema foto belum dijalankan di Supabase — tandai & jangan gagalkan sync data utama
          await targetDb.sync_meta.put({ key: 'schema_missing_v2', value: 'true' });
          continue;
        }
        if (!error && tableName === 'session_photos') {
          await targetDb.sync_meta.delete('schema_missing_v2');
        }
        const recordQueueError = async (errMsg: string) => {
          for (const snap of pushedSnapshots) {
            const item = await targetDb.sync_queue.get(snap.queueId);
            if (item) {
              await targetDb.sync_queue.update(snap.queueId, {
                retryCount: item.retryCount + 1,
                lastError: errMsg,
              });
            }
          }
        };
        if (error) {
          // Tangani konflik unique (user_id, recorded_date) pada body_metrics
          if (tableName === 'body_metrics' && error.code === '23505') {
            for (const rec of recordsToPush) {
              const { error: singleErr } = await client
                .from('body_metrics')
                .upsert(rec, { onConflict: 'id' });
              if (singleErr && singleErr.code === '23505') {
                const { data: existingDateRow, error: lookupErr } = await client
                  .from('body_metrics')
                  .select('id')
                  .eq('user_id', cloudUserId)
                  .eq('recorded_date', String(rec.recorded_date))
                  .is('deleted_at', null)
                  .maybeSingle();
                if (lookupErr) {
                  await recordQueueError(lookupErr.message);
                  throw new Error(`${tableName}: ${lookupErr.message}`);
                }
                if (existingDateRow?.id) {
                  const { error: updateErr } = await client
                    .from('body_metrics')
                    .update({ ...rec, id: existingDateRow.id })
                    .eq('id', existingDateRow.id);
                  if (updateErr) {
                    await recordQueueError(updateErr.message);
                    throw new Error(`${tableName}: ${updateErr.message}`);
                  }
                  const oldId = String(rec.id);
                  if (oldId !== existingDateRow.id) {
                    await targetDb.transaction('rw', [targetDb.body_metrics], async () => {
                      const localRow = await targetDb.body_metrics.get(oldId);
                      if (localRow) {
                        await targetDb.body_metrics.delete(oldId);
                        await targetDb.body_metrics.put({
                          ...localRow,
                          id: String(existingDateRow.id),
                          userId: cloudUserId,
                        });
                      }
                    });
                  }
                }
              } else if (singleErr) {
                await recordQueueError(singleErr.message);
                throw new Error(`${tableName}: ${singleErr.message}`);
              }
            }
          } else {
            await recordQueueError(error.message);
            throw new Error(`${tableName}: ${error.message}`);
          }
        }
        pushed += recordsToPush.length;
      }

      if (pushedSnapshots.length > 0) {
        // Hapus antrean hanya jika tidak ada edit baru selama request network berlangsung
        await targetDb.transaction('rw', [targetDb.sync_queue], async () => {
          for (const snap of pushedSnapshots) {
            const current = await targetDb.sync_queue.get(snap.queueId);
            if (current && current.updatedAt === snap.updatedAt) {
              await targetDb.sync_queue.delete(snap.queueId);
            }
          }
        });
      }
    }

    await targetDb.sync_meta.put({ key: 'last_synced_at', value: new Date().toISOString() });

    return { pushed, pulled, error: null };
  } catch (err) {
    return {
      pushed,
      pulled,
      error: err instanceof Error ? err.message : 'Gagal sinkronisasi ke Supabase',
    };
  } finally {
    syncInFlight = false;
  }
}
