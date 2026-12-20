import Dexie, { type Table } from 'dexie';
import type {
  BodyMetric,
  Exercise,
  SessionPhoto,
  SyncMetaItem,
  SyncQueueItem,
  TemplateExercise,
  UserProfile,
  WorkoutSession,
  WorkoutSet,
  WorkoutTemplate,
} from '../types/domain';

export class RecompForgeDB extends Dexie {
  profiles!: Table<UserProfile, string>;
  exercises!: Table<Exercise, string>;
  workout_templates!: Table<WorkoutTemplate, string>;
  template_exercises!: Table<TemplateExercise, string>;
  workout_sessions!: Table<WorkoutSession, string>;
  workout_sets!: Table<WorkoutSet, string>;
  body_metrics!: Table<BodyMetric, string>;
  session_photos!: Table<SessionPhoto, string>;
  sync_queue!: Table<SyncQueueItem, string>;
  sync_meta!: Table<SyncMetaItem, string>;

  constructor(name = 'recompforge_db') {
    super(name);
    this.version(1).stores({
      profiles: 'id, userId, updatedAt, deletedAt',
      exercises: 'id, userId, isSystem, category, updatedAt, deletedAt',
      workout_templates: 'id, userId, orderIndex, isOptional, updatedAt, deletedAt',
      template_exercises: 'id, userId, templateId, exerciseId, orderIndex, updatedAt, deletedAt',
      workout_sessions: 'id, userId, templateId, status, startedAt, completedAt, updatedAt, deletedAt',
      workout_sets: 'id, userId, sessionId, exerciseId, setOrder, isCompleted, completedAt, updatedAt, deletedAt',
      body_metrics: 'id, userId, recordedDate, updatedAt, deletedAt',
      sync_queue: 'id, tableName, recordId, createdAt',
      sync_meta: 'key',
    });
    this.version(2).stores({
      sync_queue: 'id, tableName, recordId, updatedAt',
    });
    this.version(3).stores({
      session_photos: 'id, userId, sessionId, recordedDate, updatedAt, deletedAt',
    });
  }
}

export const db = new RecompForgeDB();
