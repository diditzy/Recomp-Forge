import { EXERCISE_IDS, SEED_EXERCISES } from '../data/seedExercises';
import {
  createDefaultProfile,
  createSeedTemplateExercises,
  createSeedTemplates,
  DEFAULT_WEEKLY_SCHEDULE,
  LOCAL_DEFAULT_USER_ID,
  TEMPLATE_IDS,
} from '../data/seedTemplates';
import { getLocalDateOffset } from '../lib/date';
import { isSafeImageDataUrl } from '../lib/photoUtils';
import { db, type RecompForgeDB } from './dexie';
import type {
  BodyMetric,
  IsoWeekday,
  ScheduleMode,
  SessionExerciseSlot,
  SessionPhoto,
  SetType,
  SyncTableName,
  TemplateExercise,
  UserProfile,
  WorkoutSession,
  WorkoutSet,
} from '../types/domain';

export const FACTORY_SEED_UPDATED_AT = '2026-12-20T00:00:00.000Z';

export function generateUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }
  throw new Error('Secure random UUID generator tidak tersedia di browser ini.');
}

export function nowIso(): string {
  return new Date().toISOString();
}

export async function requestPersistentStorage(): Promise<void> {
  try {
    if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
      const persisted = await navigator.storage.persisted();
      if (!persisted) {
        await navigator.storage.persist();
      }
    }
  } catch {
    // Abaikan jika browser membatasi Storage API
  }
}

export async function enqueueSync(
  targetDb: RecompForgeDB,
  tableName: SyncTableName,
  recordId: string,
  operation: 'upsert' | 'delete',
  updatedAt: string,
): Promise<void> {
  const existing = await targetDb.sync_queue
    .where('recordId')
    .equals(recordId)
    .filter((item) => item.tableName === tableName)
    .first();

  if (existing) {
    await targetDb.sync_queue.update(existing.id, {
      operation,
      updatedAt,
      lastError: null,
    });
    return;
  }

  await targetDb.sync_queue.add({
    id: generateUuid(),
    tableName,
    recordId,
    operation,
    updatedAt,
    retryCount: 0,
    lastError: null,
  });
}

export async function ensureSeeded(
  targetDb: RecompForgeDB = db,
  userId = LOCAL_DEFAULT_USER_ID,
): Promise<void> {
  await targetDb.transaction(
    'rw',
    [targetDb.profiles, targetDb.exercises, targetDb.workout_templates, targetDb.template_exercises],
    async () => {
      const exCount = await targetDb.exercises.count();
      if (exCount === 0) {
        await targetDb.exercises.bulkPut(SEED_EXERCISES);
      }

      const profileCount = await targetDb.profiles.count();
      if (profileCount === 0) {
        await targetDb.profiles.put(createDefaultProfile(userId));
      }

      const tplCount = await targetDb.workout_templates.count();
      if (tplCount === 0) {
        await targetDb.workout_templates.bulkPut(createSeedTemplates(userId));
        await targetDb.template_exercises.bulkPut(createSeedTemplateExercises(userId));
      }
    },
  );
}

/**
 * Klaim data lokal (milik LOCAL_DEFAULT_USER_ID) ke akun cloud baru.
 * Jika cloudHasExistingData = true dan data lokal masih factory seed yang belum disentuh,
 * biarkan data cloud yang menang (tidak menimpa cloud dari perangkat kedua!).
 */
export async function migrateLocalOwnerToCloudUser(
  cloudUserId: string,
  cloudHasExistingData: boolean,
  targetDb: RecompForgeDB = db,
): Promise<void> {
  const ts = nowIso();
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
    ],
    async () => {
      const existingProfile = await targetDb.profiles.get(LOCAL_DEFAULT_USER_ID);
      if (existingProfile) {
        const isUntouchedSeed = existingProfile.updatedAt === FACTORY_SEED_UPDATED_AT;
        await targetDb.profiles.delete(LOCAL_DEFAULT_USER_ID);
        if (!cloudHasExistingData || !isUntouchedSeed) {
          const migrated: UserProfile = {
            ...existingProfile,
            id: cloudUserId,
            userId: cloudUserId,
            updatedAt: ts,
          };
          await targetDb.profiles.put(migrated);
          await enqueueSync(targetDb, 'profiles', cloudUserId, 'upsert', ts);
        }
      }

      const migrateTable = async (
        tableName: SyncTableName,
        table:
          | typeof targetDb.workout_templates
          | typeof targetDb.template_exercises
          | typeof targetDb.workout_sessions
          | typeof targetDb.workout_sets
          | typeof targetDb.body_metrics
          | typeof targetDb.session_photos,
        skipUntouchedSeeds: boolean,
      ) => {
        const rows = await table.toArray();
        for (const row of rows) {
          if (row.userId !== LOCAL_DEFAULT_USER_ID) continue;
          const isUntouchedSeed = row.updatedAt === FACTORY_SEED_UPDATED_AT;
          if (skipUntouchedSeeds && cloudHasExistingData && isUntouchedSeed) {
            await table.delete(row.id);
            continue;
          }
          const nextUpdated = isUntouchedSeed ? ts : row.updatedAt;
          await table.update(row.id, { userId: cloudUserId, updatedAt: nextUpdated } as never);
          await enqueueSync(targetDb, tableName, row.id, row.deletedAt ? 'delete' : 'upsert', nextUpdated);
        }
      };

      await migrateTable('workout_templates', targetDb.workout_templates, true);
      await migrateTable('template_exercises', targetDb.template_exercises, true);
      await migrateTable('workout_sessions', targetDb.workout_sessions, false);
      await migrateTable('workout_sets', targetDb.workout_sets, false);
      await migrateTable('body_metrics', targetDb.body_metrics, false);
      await migrateTable('session_photos', targetDb.session_photos, false);

      const customExercises = await targetDb.exercises
        .filter((e) => !e.isSystem && e.userId === LOCAL_DEFAULT_USER_ID)
        .toArray();
      for (const ex of customExercises) {
        await targetDb.exercises.update(ex.id, { userId: cloudUserId, updatedAt: ts });
        await enqueueSync(targetDb, 'exercises', ex.id, ex.deletedAt ? 'delete' : 'upsert', ts);
      }
    },
  );
}

/** Bersihkan data milik akun saat sign-out agar tidak bocor ke akun lain di perangkat yang sama */
export async function clearUserOwnedDataOnSignOut(targetDb: RecompForgeDB = db): Promise<void> {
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
      await targetDb.profiles.clear();
      await targetDb.exercises.filter((e) => !e.isSystem).delete();
      await targetDb.workout_templates.clear();
      await targetDb.template_exercises.clear();
      await targetDb.workout_sessions.clear();
      await targetDb.workout_sets.clear();
      await targetDb.body_metrics.clear();
      await targetDb.session_photos.clear();
      await targetDb.sync_queue.clear();
      await targetDb.sync_meta.clear();
    },
  );
  await ensureSeeded(targetDb, LOCAL_DEFAULT_USER_ID);
}

export async function saveProfile(
  patch: Partial<UserProfile>,
  targetDb: RecompForgeDB = db,
): Promise<UserProfile> {
  return targetDb.transaction('rw', [targetDb.profiles, targetDb.sync_queue], async () => {
    const existing = (await targetDb.profiles.toCollection().first()) ?? createDefaultProfile();
    const ts = nowIso();
    const updated: UserProfile = {
      ...existing,
      ...patch,
      updatedAt: ts,
    };
    await targetDb.profiles.put(updated);
    await enqueueSync(targetDb, 'profiles', updated.id, 'upsert', ts);
    return updated;
  });
}

export async function setScheduleMode(
  scheduleMode: ScheduleMode,
  targetDb: RecompForgeDB = db,
): Promise<UserProfile> {
  return saveProfile({ scheduleMode }, targetDb);
}

export async function setWeeklyScheduleDay(
  weekday: IsoWeekday,
  templateId: string | null,
  targetDb: RecompForgeDB = db,
): Promise<UserProfile> {
  return targetDb.transaction('rw', [targetDb.profiles, targetDb.sync_queue], async () => {
    const existing = (await targetDb.profiles.toCollection().first()) ?? createDefaultProfile();
    const ts = nowIso();
    const updated: UserProfile = {
      ...existing,
      weeklySchedule: {
        ...DEFAULT_WEEKLY_SCHEDULE,
        ...(existing.weeklySchedule ?? {}),
        [String(weekday)]: templateId,
      },
      updatedAt: ts,
    };
    await targetDb.profiles.put(updated);
    await enqueueSync(targetDb, 'profiles', updated.id, 'upsert', ts);
    return updated;
  });
}

export async function setDateScheduleOverride(
  dateStr: string,
  templateId: string | null | undefined,
  targetDb: RecompForgeDB = db,
): Promise<UserProfile> {
  return targetDb.transaction('rw', [targetDb.profiles, targetDb.sync_queue], async () => {
    const existing = (await targetDb.profiles.toCollection().first()) ?? createDefaultProfile();
    const nextOverrides = { ...(existing.dateOverrides ?? {}) };
    if (templateId === undefined) {
      delete nextOverrides[dateStr];
    } else {
      nextOverrides[dateStr] = templateId;
    }
    const ts = nowIso();
    const updated: UserProfile = {
      ...existing,
      dateOverrides: nextOverrides,
      updatedAt: ts,
    };
    await targetDb.profiles.put(updated);
    await enqueueSync(targetDb, 'profiles', updated.id, 'upsert', ts);
    return updated;
  });
}

export async function saveSessionPhoto(
  payload: {
    sessionId: string | null;
    recordedDate: string;
    caption: string | null;
    mimeType: 'image/jpeg' | 'image/webp';
    dataUrl: string;
    width: number;
    height: number;
    sizeBytes: number;
  },
  targetDb: RecompForgeDB = db,
): Promise<SessionPhoto> {
  if (!isSafeImageDataUrl(payload.dataUrl)) {
    throw new Error('Format atau ukuran foto tidak valid.');
  }
  return targetDb.transaction('rw', [targetDb.profiles, targetDb.session_photos, targetDb.sync_queue], async () => {
    const profile = (await targetDb.profiles.toCollection().first()) ?? createDefaultProfile();
    const ts = nowIso();
    const photo: SessionPhoto = {
      id: generateUuid(),
      userId: profile.userId,
      sessionId: payload.sessionId,
      recordedDate: payload.recordedDate,
      caption: payload.caption?.trim() ? payload.caption.trim().slice(0, 240) : null,
      mimeType: payload.mimeType,
      dataUrl: payload.dataUrl,
      width: Math.max(1, Math.round(payload.width)),
      height: Math.max(1, Math.round(payload.height)),
      sizeBytes: Math.max(1, Math.round(payload.sizeBytes)),
      createdAt: ts,
      updatedAt: ts,
      deletedAt: null,
    };
    await targetDb.session_photos.put(photo);
    await enqueueSync(targetDb, 'session_photos', photo.id, 'upsert', ts);
    return photo;
  });
}

export async function softDeleteSessionPhoto(
  photoId: string,
  targetDb: RecompForgeDB = db,
): Promise<void> {
  const ts = nowIso();
  await targetDb.transaction('rw', [targetDb.session_photos, targetDb.sync_queue], async () => {
    const existing = await targetDb.session_photos.get(photoId);
    if (!existing) return;
    await targetDb.session_photos.update(photoId, { deletedAt: ts, updatedAt: ts });
    await enqueueSync(targetDb, 'session_photos', photoId, 'delete', ts);
  });
}

export async function toggleDeloadMode(
  enabled: boolean,
  targetDb: RecompForgeDB = db,
): Promise<UserProfile> {
  const ts = nowIso();
  return saveProfile(
    {
      isDeloadActive: enabled,
      ...(enabled ? { lastDeloadAt: ts } : {}),
    },
    targetDb,
  );
}

function getEffectiveSets(baseSets: number, isDeload: boolean): number {
  if (!isDeload) return baseSets;
  return Math.max(2, Math.floor(baseSets * 0.55));
}

export async function startWorkoutSession(
  templateId: string,
  targetDb: RecompForgeDB = db,
): Promise<WorkoutSession> {
  return targetDb.transaction(
    'rw',
    [
      targetDb.profiles,
      targetDb.workout_templates,
      targetDb.template_exercises,
      targetDb.workout_sessions,
      targetDb.workout_sets,
      targetDb.sync_queue,
    ],
    async () => {
      const existingInProgress = await targetDb.workout_sessions
        .filter((s) => s.status === 'in_progress' && s.deletedAt === null)
        .first();
      if (existingInProgress) {
        return existingInProgress;
      }

      const profile = (await targetDb.profiles.toCollection().first()) ?? createDefaultProfile();
      const template = await targetDb.workout_templates.get(templateId);
      if (!template) {
        throw new Error('Template latihan tidak ditemukan.');
      }

      const tplExercises = (
        await targetDb.template_exercises
          .where('templateId')
          .equals(templateId)
          .filter((item) => item.deletedAt === null)
          .toArray()
      ).sort((a, b) => a.orderIndex - b.orderIndex);

      const allCompletedNonDeloadSessions = (
        await targetDb.workout_sessions
          .filter((s) => s.status === 'completed' && !s.isDeload && s.deletedAt === null)
          .toArray()
      ).sort((a, b) => (b.completedAt ?? b.startedAt).localeCompare(a.completedAt ?? a.startedAt));

      const allCompletedSets = await targetDb.workout_sets
        .filter((s) => s.deletedAt === null && s.isCompleted)
        .toArray();

      const ts = nowIso();
      const sessionId = generateUuid();
      const sessionSlots: SessionExerciseSlot[] = tplExercises.map((te) => ({
        exerciseId: te.exerciseId,
        supersetGroup: te.supersetGroup,
        targetSets: te.targetSets,
        repMin: te.repMin,
        repMax: te.repMax,
        targetRirMin: te.targetRirMin,
        targetRirMax: te.targetRirMax,
        restSeconds: te.restSeconds,
      }));

      const session: WorkoutSession = {
        id: sessionId,
        userId: profile.userId,
        templateId: template.id,
        sessionName: template.name,
        startedAt: ts,
        completedAt: null,
        isDeload: profile.isDeloadActive,
        cardioType: null,
        cardioMinutes: null,
        cardioIncline: null,
        cardioSpeed: null,
        notes: null,
        status: 'in_progress',
        exerciseOrderIds: tplExercises.map((te) => te.exerciseId),
        sessionSlots,
        createdAt: ts,
        updatedAt: ts,
        deletedAt: null,
      };

      const initialSets: WorkoutSet[] = [];
      for (const te of tplExercises) {
        const setsCount = getEffectiveSets(te.targetSets, profile.isDeloadActive);

        let lastSetsForExercise: WorkoutSet[] = [];
        for (const prevSess of allCompletedNonDeloadSessions) {
          const matched = allCompletedSets
            .filter(
              (st) =>
                st.sessionId === prevSess.id &&
                st.exerciseId === te.exerciseId &&
                st.setType === 'working',
            )
            .sort((a, b) => a.setOrder - b.setOrder);
          if (matched.length > 0) {
            lastSetsForExercise = matched;
            break;
          }
        }

        for (let i = 1; i <= setsCount; i++) {
          const prevSet =
            lastSetsForExercise[i - 1] ?? lastSetsForExercise[lastSetsForExercise.length - 1];
          initialSets.push({
            id: generateUuid(),
            userId: profile.userId,
            sessionId,
            exerciseId: te.exerciseId,
            setOrder: i,
            setType: 'working',
            weightKg: prevSet ? prevSet.weightKg : 0,
            reps: prevSet ? prevSet.reps : te.repMin,
            rir: profile.isDeloadActive ? 2 : te.targetRirMin,
            isCompleted: false,
            completedAt: null,
            createdAt: ts,
            updatedAt: ts,
            deletedAt: null,
          });
        }
      }

      await targetDb.workout_sessions.put(session);
      await enqueueSync(targetDb, 'workout_sessions', session.id, 'upsert', ts);
      if (initialSets.length > 0) {
        await targetDb.workout_sets.bulkPut(initialSets);
        for (const st of initialSets) {
          await enqueueSync(targetDb, 'workout_sets', st.id, 'upsert', ts);
        }
      }

      return session;
    },
  );
}

export async function addSetToExerciseInSession(
  sessionId: string,
  exerciseId: string,
  setType: SetType = 'working',
  targetDb: RecompForgeDB = db,
): Promise<WorkoutSet> {
  return targetDb.transaction('rw', [targetDb.workout_sessions, targetDb.workout_sets, targetDb.sync_queue], async () => {
    const session = await targetDb.workout_sessions.get(sessionId);
    if (!session) throw new Error('Sesi tidak ditemukan.');

    const existing = (
      await targetDb.workout_sets
        .where('sessionId')
        .equals(sessionId)
        .filter((s) => s.exerciseId === exerciseId && s.deletedAt === null)
        .toArray()
    ).sort((a, b) => a.setOrder - b.setOrder);

    const last = existing[existing.length - 1];
    const ts = nowIso();
    const newSet: WorkoutSet = {
      id: generateUuid(),
      userId: session.userId,
      sessionId,
      exerciseId,
      setOrder: (last?.setOrder ?? 0) + 1,
      setType,
      weightKg:
        setType === 'warmup' && last
          ? Math.max(0, Math.round((last.weightKg * 0.6) / 2.5) * 2.5)
          : last?.weightKg ?? 0,
      reps: last?.reps ?? 10,
      rir: setType === 'warmup' ? null : last?.rir ?? 1,
      isCompleted: false,
      completedAt: null,
      createdAt: ts,
      updatedAt: ts,
      deletedAt: null,
    };

    await targetDb.workout_sets.put(newSet);
    await enqueueSync(targetDb, 'workout_sets', newSet.id, 'upsert', ts);
    return newSet;
  });
}

export async function updateWorkoutSet(
  setId: string,
  patch: Partial<Pick<WorkoutSet, 'weightKg' | 'reps' | 'rir' | 'setType' | 'isCompleted' | 'completedAt'>>,
  targetDb: RecompForgeDB = db,
): Promise<void> {
  await targetDb.transaction('rw', [targetDb.workout_sets, targetDb.sync_queue], async () => {
    const existing = await targetDb.workout_sets.get(setId);
    if (!existing) return;
    const ts = nowIso();
    const updated: WorkoutSet = {
      ...existing,
      ...patch,
      completedAt:
        patch.isCompleted === undefined
          ? existing.completedAt
          : patch.isCompleted
            ? patch.completedAt ?? ts
            : null,
      updatedAt: ts,
    };

    await targetDb.workout_sets.put(updated);
    await enqueueSync(targetDb, 'workout_sets', updated.id, 'upsert', ts);
  });
}

export async function softDeleteWorkoutSet(
  setId: string,
  targetDb: RecompForgeDB = db,
): Promise<void> {
  const ts = nowIso();
  await targetDb.transaction('rw', [targetDb.workout_sets, targetDb.sync_queue], async () => {
    const existing = await targetDb.workout_sets.get(setId);
    if (!existing) return;
    await targetDb.workout_sets.update(setId, { deletedAt: ts, updatedAt: ts });
    await enqueueSync(targetDb, 'workout_sets', setId, 'delete', ts);
  });
}

export async function swapExerciseInSession(
  sessionId: string,
  oldExerciseId: string,
  newExerciseId: string,
  alsoUpdateTemplate: boolean,
  targetDb: RecompForgeDB = db,
): Promise<void> {
  const ts = nowIso();

  await targetDb.transaction(
    'rw',
    [targetDb.workout_sessions, targetDb.workout_sets, targetDb.template_exercises, targetDb.sync_queue],
    async () => {
      const session = await targetDb.workout_sessions.get(sessionId);
      if (!session || oldExerciseId === newExerciseId) return;

      const currentOrder = session.exerciseOrderIds ?? [];
      if (currentOrder.includes(newExerciseId)) {
        // Cegah duplikasi exerciseId dalam satu sesi
        return;
      }

      const nextOrder = currentOrder.includes(oldExerciseId)
        ? currentOrder.map((id) => (id === oldExerciseId ? newExerciseId : id))
        : [...currentOrder, newExerciseId];

      const nextSlots = session.sessionSlots
        ? session.sessionSlots.map((slot) =>
            slot.exerciseId === oldExerciseId ? { ...slot, exerciseId: newExerciseId } : slot,
          )
        : undefined;

      await targetDb.workout_sessions.update(sessionId, {
        exerciseOrderIds: nextOrder,
        sessionSlots: nextSlots,
        updatedAt: ts,
      });
      await enqueueSync(targetDb, 'workout_sessions', sessionId, 'upsert', ts);

      // Hanya pindahkan set yang belum selesai agar history PR set selesai tetap akurat ke gerakan aslinya
      const pendingSets = await targetDb.workout_sets
        .where('sessionId')
        .equals(sessionId)
        .filter((s) => s.exerciseId === oldExerciseId && !s.isCompleted && s.deletedAt === null)
        .toArray();

      for (const st of pendingSets) {
        await targetDb.workout_sets.update(st.id, {
          exerciseId: newExerciseId,
          updatedAt: ts,
        });
        await enqueueSync(targetDb, 'workout_sets', st.id, 'upsert', ts);
      }

      if (alsoUpdateTemplate && session.templateId) {
        const tplList = await targetDb.template_exercises
          .where('templateId')
          .equals(session.templateId)
          .filter((item) => item.deletedAt === null)
          .toArray();
        const duplicateInTemplate = tplList.some((item) => item.exerciseId === newExerciseId);
        const tplEx = tplList.find((item) => item.exerciseId === oldExerciseId);
        if (tplEx && !duplicateInTemplate) {
          await targetDb.template_exercises.update(tplEx.id, {
            exerciseId: newExerciseId,
            updatedAt: ts,
          });
          await enqueueSync(targetDb, 'template_exercises', tplEx.id, 'upsert', ts);
        }
      }
    },
  );
}

export async function completeWorkoutSession(
  sessionId: string,
  payload: {
    cardioType: string | null;
    cardioMinutes: number | null;
    cardioIncline: number | null;
    cardioSpeed: number | null;
    notes: string | null;
  },
  targetDb: RecompForgeDB = db,
): Promise<void> {
  const ts = nowIso();
  await targetDb.transaction('rw', [targetDb.workout_sessions, targetDb.sync_queue], async () => {
    const session = await targetDb.workout_sessions.get(sessionId);
    if (!session) return;
    await targetDb.workout_sessions.update(sessionId, {
      ...payload,
      status: 'completed',
      completedAt: ts,
      updatedAt: ts,
    });
    await enqueueSync(targetDb, 'workout_sessions', sessionId, 'upsert', ts);
  });
}

export async function softDeleteSession(
  sessionId: string,
  targetDb: RecompForgeDB = db,
): Promise<void> {
  const ts = nowIso();
  await targetDb.transaction(
    'rw',
    [targetDb.workout_sessions, targetDb.workout_sets, targetDb.session_photos, targetDb.sync_queue],
    async () => {
      await targetDb.workout_sessions.update(sessionId, { deletedAt: ts, updatedAt: ts });
      await enqueueSync(targetDb, 'workout_sessions', sessionId, 'delete', ts);

      const sets = await targetDb.workout_sets.where('sessionId').equals(sessionId).toArray();
      for (const st of sets) {
        await targetDb.workout_sets.update(st.id, { deletedAt: ts, updatedAt: ts });
        await enqueueSync(targetDb, 'workout_sets', st.id, 'delete', ts);
      }

      const photos = await targetDb.session_photos.where('sessionId').equals(sessionId).toArray();
      for (const ph of photos) {
        await targetDb.session_photos.update(ph.id, { deletedAt: ts, updatedAt: ts });
        await enqueueSync(targetDb, 'session_photos', ph.id, 'delete', ts);
      }
    },
  );
}

export async function saveTemplateExercise(
  item: TemplateExercise,
  targetDb: RecompForgeDB = db,
): Promise<void> {
  const ts = nowIso();
  const updated = { ...item, updatedAt: ts };
  await targetDb.transaction('rw', [targetDb.template_exercises, targetDb.sync_queue], async () => {
    await targetDb.template_exercises.put(updated);
    await enqueueSync(targetDb, 'template_exercises', updated.id, 'upsert', ts);
  });
}

export async function reorderTemplateExercises(
  items: TemplateExercise[],
  targetDb: RecompForgeDB = db,
): Promise<void> {
  const ts = nowIso();
  await targetDb.transaction('rw', [targetDb.template_exercises, targetDb.sync_queue], async () => {
    for (let i = 0; i < items.length; i++) {
      const updated: TemplateExercise = {
        ...items[i],
        orderIndex: i + 1,
        updatedAt: ts,
      };
      await targetDb.template_exercises.put(updated);
      await enqueueSync(targetDb, 'template_exercises', updated.id, 'upsert', ts);
    }
  });
}

export async function removeTemplateExercise(
  id: string,
  targetDb: RecompForgeDB = db,
): Promise<void> {
  const ts = nowIso();
  await targetDb.transaction('rw', [targetDb.template_exercises, targetDb.sync_queue], async () => {
    await targetDb.template_exercises.update(id, { deletedAt: ts, updatedAt: ts });
    await enqueueSync(targetDb, 'template_exercises', id, 'delete', ts);
  });
}

export async function addExerciseToTemplate(
  templateId: string,
  exerciseId: string,
  targetDb: RecompForgeDB = db,
): Promise<TemplateExercise | null> {
  return targetDb.transaction(
    'rw',
    [targetDb.profiles, targetDb.exercises, targetDb.template_exercises, targetDb.sync_queue],
    async () => {
      const profile = (await targetDb.profiles.toCollection().first()) ?? createDefaultProfile();
      const exercise = await targetDb.exercises.get(exerciseId);
      const existing = await targetDb.template_exercises
        .where('templateId')
        .equals(templateId)
        .filter((t) => t.deletedAt === null)
        .toArray();

      if (existing.some((t) => t.exerciseId === exerciseId)) {
        return null;
      }

      const maxOrder = existing.reduce((m, t) => Math.max(m, t.orderIndex), 0);
      const ts = nowIso();
      const created: TemplateExercise = {
        id: generateUuid(),
        userId: profile.userId,
        templateId,
        exerciseId,
        orderIndex: maxOrder + 1,
        supersetGroup: null,
        targetSets: 3,
        repMin: exercise?.category === 'compound' ? 8 : 10,
        repMax: exercise?.category === 'compound' ? 10 : 15,
        targetRirMin: exercise?.category === 'compound' ? 1 : 0,
        targetRirMax: exercise?.category === 'compound' ? 2 : 1,
        restSeconds: exercise?.defaultRestSec ?? 90,
        createdAt: ts,
        updatedAt: ts,
        deletedAt: null,
      };

      await targetDb.template_exercises.put(created);
      await enqueueSync(targetDb, 'template_exercises', created.id, 'upsert', ts);
      return created;
    },
  );
}

export async function saveBodyMetric(
  input: Omit<BodyMetric, 'id' | 'userId' | 'createdAt' | 'updatedAt' | 'deletedAt'>,
  targetDb: RecompForgeDB = db,
): Promise<BodyMetric> {
  return targetDb.transaction(
    'rw',
    [targetDb.profiles, targetDb.body_metrics, targetDb.sync_queue],
    async () => {
      const profile = (await targetDb.profiles.toCollection().first()) ?? createDefaultProfile();
      const existing = await targetDb.body_metrics
        .where('recordedDate')
        .equals(input.recordedDate)
        .filter((m) => m.deletedAt === null)
        .first();

      const ts = nowIso();
      const record: BodyMetric = existing
        ? {
            ...existing,
            ...input,
            updatedAt: ts,
          }
        : {
            id: generateUuid(),
            userId: profile.userId,
            ...input,
            createdAt: ts,
            updatedAt: ts,
            deletedAt: null,
          };

      await targetDb.body_metrics.put(record);
      await enqueueSync(targetDb, 'body_metrics', record.id, 'upsert', ts);

      if (input.weightKg !== null) {
        const allMetrics = await targetDb.body_metrics
          .filter((m) => m.deletedAt === null && m.weightKg !== null)
          .toArray();
        const latestDate = allMetrics.reduce(
          (maxD, m) => (m.recordedDate > maxD ? m.recordedDate : maxD),
          input.recordedDate,
        );
        if (input.recordedDate >= latestDate) {
          await targetDb.profiles.put({
            ...profile,
            weightKg: input.weightKg,
            updatedAt: ts,
          });
          await enqueueSync(targetDb, 'profiles', profile.id, 'upsert', ts);
        }
      }

      return record;
    },
  );
}

export async function loadDemoData3Weeks(targetDb: RecompForgeDB = db): Promise<void> {
  const profile = (await targetDb.profiles.toCollection().first()) ?? createDefaultProfile();
  const userId = profile.userId;
  const now = new Date();
  const ts = nowIso();

  // 21 hari body_metrics lokal menunjukkan tren recomp ideal
  const metrics: BodyMetric[] = [];
  for (let d = 20; d >= 0; d--) {
    const dateStr = getLocalDateOffset(-d, now);
    const progress = (20 - d) / 20;
    const wave = Math.sin(d * 1.3) * 0.22;
    const weight = Number((70.4 - progress * 0.55 + wave).toFixed(1));
    const waist = d % 5 === 0 || d === 0 ? Number((81.2 - progress * 1.3).toFixed(1)) : null;

    metrics.push({
      id: generateUuid(),
      userId,
      recordedDate: dateStr,
      weightKg: weight,
      waistCm: waist,
      steps: 8400 + ((20 - d) % 4) * 550,
      sleepHours: Number((7.2 + ((d % 3) * 0.2)).toFixed(1)),
      caloriesLogged: 2080 + ((d % 3) - 1) * 60,
      proteinLoggedG: 142 + (d % 4) * 4,
      notes: d === 0 ? 'Energi stabil, pinggang terasa lebih ramping' : null,
      createdAt: ts,
      updatedAt: ts,
      deletedAt: null,
    });
  }

  const rotation = [
    { tplId: TEMPLATE_IDS.upper, name: 'Upper (Strength & Hypertrophy)', exId: EXERCISE_IDS.inclineDbPress, baseW: 20 },
    { tplId: TEMPLATE_IDS.lowerQuad, name: 'Lower (Quad Bias)', exId: EXERCISE_IDS.backSquat, baseW: 80 },
    { tplId: TEMPLATE_IDS.push, name: 'Push (Hypertrophy)', exId: EXERCISE_IDS.flatDbPress, baseW: 22 },
    { tplId: TEMPLATE_IDS.pull, name: 'Pull (Hypertrophy)', exId: EXERCISE_IDS.seatedCableRowWide, baseW: 55 },
    { tplId: TEMPLATE_IDS.legsPosterior, name: 'Legs (Posterior Bias)', exId: EXERCISE_IDS.barbellRdl, baseW: 85 },
  ];

  const sessions: WorkoutSession[] = [];
  const sets: WorkoutSet[] = [];

  for (let idx = 0; idx < 14; idx++) {
    const daysAgo = 20 - Math.round(idx * 1.45);
    if (daysAgo < 1) continue;
    const item = rotation[idx % rotation.length];
    const startDt = new Date(now);
    startDt.setDate(startDt.getDate() - daysAgo);
    startDt.setHours(18, 0, 0, 0);
    const endDt = new Date(startDt.getTime() + 78 * 60 * 1000);
    const sessId = generateUuid();
    const cycleBump = Math.floor(idx / 5) * 2.5;

    const tplExercises = await targetDb.template_exercises
      .where('templateId')
      .equals(item.tplId)
      .filter((t) => t.deletedAt === null)
      .toArray();

    sessions.push({
      id: sessId,
      userId,
      templateId: item.tplId,
      sessionName: item.name,
      startedAt: startDt.toISOString(),
      completedAt: endDt.toISOString(),
      isDeload: false,
      cardioType: idx % 2 === 0 ? 'Incline Walk' : null,
      cardioMinutes: idx % 2 === 0 ? 18 : null,
      cardioIncline: idx % 2 === 0 ? 10 : null,
      cardioSpeed: idx % 2 === 0 ? 5.0 : null,
      notes: 'Sesi demo 3 minggu',
      status: 'completed',
      exerciseOrderIds: tplExercises.map((t) => t.exerciseId),
      createdAt: startDt.toISOString(),
      updatedAt: ts,
      deletedAt: null,
    });

    for (const te of tplExercises) {
      const baseWeight =
        te.exerciseId === item.exId
          ? item.baseW + cycleBump
          : te.exerciseId === EXERCISE_IDS.weightedPullUp
            ? 10 + cycleBump
            : te.exerciseId === EXERCISE_IDS.barbellRdl
              ? 85 + cycleBump
              : te.exerciseId === EXERCISE_IDS.chestSupportedRow
                ? 50 + cycleBump
                : 20 + Math.floor(idx / 5) * 2;

      for (let s = 1; s <= te.targetSets; s++) {
        sets.push({
          id: generateUuid(),
          userId,
          sessionId: sessId,
          exerciseId: te.exerciseId,
          setOrder: s,
          setType: 'working',
          weightKg: baseWeight,
          reps: idx >= 7 ? te.repMax : Math.min(te.repMax, te.repMin + 1),
          rir: te.targetRirMin,
          isCompleted: true,
          completedAt: endDt.toISOString(),
          createdAt: startDt.toISOString(),
          updatedAt: ts,
          deletedAt: null,
        });
      }
    }
  }

  await targetDb.transaction(
    'rw',
    [
      targetDb.body_metrics,
      targetDb.workout_sessions,
      targetDb.workout_sets,
      targetDb.session_photos,
      targetDb.sync_queue,
    ],
    async () => {
      // Soft-delete data lama bila sudah terhubung akun cloud; hapus langsung jika lokal
      if (userId !== LOCAL_DEFAULT_USER_ID) {
        const oldMetrics = await targetDb.body_metrics.filter((m) => m.deletedAt === null).toArray();
        const oldSessions = await targetDb.workout_sessions.filter((s) => s.deletedAt === null).toArray();
        const oldSets = await targetDb.workout_sets.filter((s) => s.deletedAt === null).toArray();
        const oldPhotos = await targetDb.session_photos.filter((p) => p.deletedAt === null).toArray();
        for (const m of oldMetrics) {
          await targetDb.body_metrics.update(m.id, { deletedAt: ts, updatedAt: ts });
          await enqueueSync(targetDb, 'body_metrics', m.id, 'delete', ts);
        }
        for (const s of oldSessions) {
          await targetDb.workout_sessions.update(s.id, { deletedAt: ts, updatedAt: ts });
          await enqueueSync(targetDb, 'workout_sessions', s.id, 'delete', ts);
        }
        for (const st of oldSets) {
          await targetDb.workout_sets.update(st.id, { deletedAt: ts, updatedAt: ts });
          await enqueueSync(targetDb, 'workout_sets', st.id, 'delete', ts);
        }
        for (const ph of oldPhotos) {
          await targetDb.session_photos.update(ph.id, { deletedAt: ts, updatedAt: ts });
          await enqueueSync(targetDb, 'session_photos', ph.id, 'delete', ts);
        }
      } else {
        await targetDb.body_metrics.clear();
        await targetDb.workout_sessions.clear();
        await targetDb.workout_sets.clear();
        await targetDb.session_photos.clear();
        await targetDb.sync_queue
          .filter((q) =>
            q.tableName === 'body_metrics' ||
            q.tableName === 'workout_sessions' ||
            q.tableName === 'workout_sets' ||
            q.tableName === 'session_photos',
          )
          .delete();
      }

      await targetDb.body_metrics.bulkPut(metrics);
      await targetDb.workout_sessions.bulkPut(sessions);
      await targetDb.workout_sets.bulkPut(sets);
      if (userId !== LOCAL_DEFAULT_USER_ID) {
        for (const m of metrics) await enqueueSync(targetDb, 'body_metrics', m.id, 'upsert', ts);
        for (const s of sessions) await enqueueSync(targetDb, 'workout_sessions', s.id, 'upsert', ts);
        for (const st of sets) await enqueueSync(targetDb, 'workout_sets', st.id, 'upsert', ts);
      }
    },
  );
}

export async function resetAllData(targetDb: RecompForgeDB = db): Promise<void> {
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
      await targetDb.profiles.clear();
      await targetDb.exercises.clear();
      await targetDb.workout_templates.clear();
      await targetDb.template_exercises.clear();
      await targetDb.workout_sessions.clear();
      await targetDb.workout_sets.clear();
      await targetDb.body_metrics.clear();
      await targetDb.session_photos.clear();
      await targetDb.sync_queue.clear();
      await targetDb.sync_meta.clear();
    },
  );
  await ensureSeeded(targetDb);
}
