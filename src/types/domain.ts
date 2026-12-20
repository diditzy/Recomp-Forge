export type MuscleGroup =
  | 'chest'
  | 'upper_chest'
  | 'lats'
  | 'mid_back'
  | 'traps'
  | 'front_delts'
  | 'side_delts'
  | 'rear_delts'
  | 'biceps'
  | 'triceps'
  | 'forearms'
  | 'quads'
  | 'hamstrings'
  | 'glutes'
  | 'calves'
  | 'abs'
  | 'lower_back';

export type GoalType = 'recomp' | 'cut' | 'lean_bulk';
export type SexType = 'male' | 'female';
export type ExerciseCategory = 'compound' | 'isolation';
export type SetType = 'warmup' | 'working' | 'dropset';
export type SessionStatus = 'in_progress' | 'completed';

export interface BaseEntity {
  id: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export type ScheduleMode = 'calendar' | 'rolling';
export type IsoWeekday = 1 | 2 | 3 | 4 | 5 | 6 | 7; // 1=Senin .. 7=Minggu
export type WeeklyScheduleMap = Record<string, string | null>; // '1'..'7' -> templateId | null (Rest Day)
export type DateOverrideMap = Record<string, string | null>; // 'YYYY-MM-DD' -> templateId | null (Rest Day)

export interface UserProfile extends BaseEntity {
  userId: string;
  weightKg: number;
  heightCm: number;
  age: number;
  sex: SexType;
  activityMultiplier: number;
  bodyFatPct: number | null;
  goal: GoalType;
  calorieTarget: number;
  proteinTargetG: number;
  barbellWeightKg: number;
  availablePlates: number[];
  deloadIntervalWeeks: number;
  isDeloadActive: boolean;
  lastDeloadAt: string | null;
  soundEnabled: boolean;
  vibrationEnabled: boolean;
  scheduleMode?: ScheduleMode;
  weeklySchedule?: WeeklyScheduleMap;
  dateOverrides?: DateOverrideMap;
}

export interface Exercise extends BaseEntity {
  userId: string | null;
  isSystem: boolean;
  name: string;
  category: ExerciseCategory;
  equipment: string;
  primaryMuscles: MuscleGroup[];
  secondaryMuscles: MuscleGroup[];
  formCues: string[];
  commonMistakes: string[];
  swapIds: string[];
  defaultRestSec: number;
}

export interface WorkoutTemplate extends BaseEntity {
  userId: string;
  name: string;
  focusTag: string;
  orderIndex: number;
  isOptional: boolean;
  estimatedDurationMin: number;
}

export interface TemplateExercise extends BaseEntity {
  userId: string;
  templateId: string;
  exerciseId: string;
  orderIndex: number;
  supersetGroup: string | null;
  targetSets: number;
  repMin: number;
  repMax: number;
  targetRirMin: number;
  targetRirMax: number;
  restSeconds: number;
}

export interface SessionExerciseSlot {
  exerciseId: string;
  supersetGroup: string | null;
  targetSets: number;
  repMin: number;
  repMax: number;
  targetRirMin: number;
  targetRirMax: number;
  restSeconds: number;
}

export interface WorkoutSession extends BaseEntity {
  userId: string;
  templateId: string | null;
  sessionName: string;
  startedAt: string;
  completedAt: string | null;
  isDeload: boolean;
  cardioType: string | null;
  cardioMinutes: number | null;
  cardioIncline: number | null;
  cardioSpeed: number | null;
  notes: string | null;
  status: SessionStatus;
  /** Urutan exercise_id aktif selama sesi (mendukung Quick Swap sementara) */
  exerciseOrderIds?: string[];
  /** Salinan metadata slot template saat sesi dibuat agar Quick Swap tetap menjaga superset & rest timer */
  sessionSlots?: SessionExerciseSlot[];
}

export interface WorkoutSet extends BaseEntity {
  userId: string;
  sessionId: string;
  exerciseId: string;
  setOrder: number;
  setType: SetType;
  weightKg: number;
  reps: number;
  rir: number | null;
  isCompleted: boolean;
  completedAt: string | null;
}

export interface BodyMetric extends BaseEntity {
  userId: string;
  recordedDate: string; // YYYY-MM-DD
  weightKg: number | null;
  waistCm: number | null;
  steps: number | null;
  sleepHours: number | null;
  caloriesLogged: number | null;
  proteinLoggedG: number | null;
  notes: string | null;
}

export interface SessionPhoto extends BaseEntity {
  userId: string;
  sessionId: string | null;
  recordedDate: string; // YYYY-MM-DD
  caption: string | null;
  mimeType: 'image/jpeg' | 'image/webp';
  dataUrl: string;
  width: number;
  height: number;
  sizeBytes: number;
}

export type SyncTableName =
  | 'profiles'
  | 'exercises'
  | 'workout_templates'
  | 'template_exercises'
  | 'workout_sessions'
  | 'workout_sets'
  | 'body_metrics'
  | 'session_photos';

export interface SyncQueueItem {
  id: string;
  tableName: SyncTableName;
  recordId: string;
  operation: 'upsert' | 'delete';
  updatedAt: string;
  retryCount: number;
  lastError: string | null;
}

export interface SyncMetaItem {
  key: string;
  value: string;
}

export type SyncStatusKind = 'synced' | 'syncing' | 'offline' | 'error' | 'local_only';

export type ProgressionStatus =
  | 'increase_weight'
  | 'add_reps'
  | 'hold_or_evaluate'
  | 'first_session';

export interface DoubleProgressionNudge {
  status: ProgressionStatus;
  headline: string;
  detail: string;
  suggestedWeightKg: number | null;
  lastWeightKg: number | null;
  lastSessionSummary: string | null;
}

export interface RepZoneRow {
  reps: number;
  estimatedWeightKg: number;
  percentage: number;
}

export interface RecompTip {
  id: string;
  severity: 'positive' | 'info' | 'warning' | 'danger';
  title: string;
  message: string;
}

export interface RecompEvaluation {
  statusLabel: string;
  statusTone: 'ideal' | 'baseline' | 'caution' | 'warning';
  summary: string;
  weight7dCurrent: number | null;
  weight7dDelta: number | null;
  waistDelta: number | null;
  compound1RmDeltaPct: number | null;
  tips: RecompTip[];
}

export interface MuscleVolumeSummary {
  muscle: MuscleGroup;
  label: string;
  sets: number;
  zone: 'under' | 'optimal' | 'high';
}

export interface PlateBreakdown {
  perSide: { weight: number; count: number }[];
  achievedTotalKg: number;
  remainderKg: number;
}
