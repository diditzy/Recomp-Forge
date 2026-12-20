import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/dexie';
import { ensureSeeded, requestPersistentStorage } from '../db/repository';
import { createDefaultProfile } from '../data/seedTemplates';

export function useAppData() {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    ensureSeeded()
      .then(() => requestPersistentStorage())
      .finally(() => {
        if (active) setReady(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const profile = useLiveQuery(
    async () => (await db.profiles.toCollection().first()) ?? createDefaultProfile(),
    [],
    createDefaultProfile(),
  );

  const exercises = useLiveQuery(
    () => db.exercises.filter((e) => e.deletedAt === null).toArray(),
    [],
    [],
  );

  const templates = useLiveQuery(
    () => db.workout_templates.filter((t) => t.deletedAt === null).sortBy('orderIndex'),
    [],
    [],
  );

  const templateExercises = useLiveQuery(
    () => db.template_exercises.filter((te) => te.deletedAt === null).sortBy('orderIndex'),
    [],
    [],
  );

  const sessions = useLiveQuery(
    () => db.workout_sessions.filter((s) => s.deletedAt === null).toArray(),
    [],
    [],
  );

  const sets = useLiveQuery(
    () => db.workout_sets.filter((s) => s.deletedAt === null).toArray(),
    [],
    [],
  );

  const bodyMetrics = useLiveQuery(
    () => db.body_metrics.filter((m) => m.deletedAt === null).sortBy('recordedDate'),
    [],
    [],
  );

  const sessionPhotos = useLiveQuery(
    () => db.session_photos.filter((p) => p.deletedAt === null).toArray(),
    [],
    [],
  );

  const pendingSyncCount = useLiveQuery(() => db.sync_queue.count(), [], 0);
  const lastSyncedMeta = useLiveQuery(() => db.sync_meta.get('last_synced_at'), [], undefined);

  return {
    ready,
    profile,
    exercises,
    templates,
    templateExercises,
    sessions,
    sets,
    bodyMetrics,
    sessionPhotos,
    pendingSyncCount,
    lastSyncedAt: lastSyncedMeta?.value ?? null,
  };
}
