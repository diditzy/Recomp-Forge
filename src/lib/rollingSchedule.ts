import type { WorkoutSession, WorkoutTemplate } from '../types/domain';

export interface RollingScheduleState {
  activeSession: WorkoutSession | null;
  nextTemplate: WorkoutTemplate | null;
  optionalTemplate: WorkoutTemplate | null;
  lastCompletedSession: WorkoutSession | null;
  sessionsLast7Days: number;
  weeklyTargetMin: number;
  weeklyTargetMax: number;
}

export function resolveNextRollingTemplate(
  templates: WorkoutTemplate[],
  sessions: WorkoutSession[],
  nowDate = new Date(),
): RollingScheduleState {
  const activeTemplates = templates
    .filter((t) => t.deletedAt === null)
    .sort((a, b) => a.orderIndex - b.orderIndex);

  const mainTemplates = activeTemplates.filter((t) => !t.isOptional);
  const optionalTemplate = activeTemplates.find((t) => t.isOptional) ?? null;

  const validSessions = sessions.filter((s) => s.deletedAt === null);
  const activeSession = validSessions.find((s) => s.status === 'in_progress') ?? null;

  const completedSessions = validSessions
    .filter((s) => s.status === 'completed')
    .sort((a, b) => (b.completedAt ?? b.startedAt).localeCompare(a.completedAt ?? a.startedAt));

  const lastCompletedSession = completedSessions[0] ?? null;

  const mainTplIds = new Set(mainTemplates.map((t) => t.id));
  const lastMainCompleted = completedSessions.find(
    (s) => s.templateId !== null && mainTplIds.has(s.templateId),
  );

  let nextTemplate: WorkoutTemplate | null = mainTemplates[0] ?? null;
  if (lastMainCompleted && mainTemplates.length > 0) {
    const idx = mainTemplates.findIndex((t) => t.id === lastMainCompleted.templateId);
    if (idx >= 0) {
      nextTemplate = mainTemplates[(idx + 1) % mainTemplates.length];
    }
  }

  const cutoffMs = nowDate.getTime() - 7 * 24 * 60 * 60 * 1000;
  const sessionsLast7Days = completedSessions.filter((s) => {
    const ms = new Date(s.completedAt ?? s.startedAt).getTime();
    return ms >= cutoffMs && ms <= nowDate.getTime() + 60_000;
  }).length;

  return {
    activeSession,
    nextTemplate,
    optionalTemplate,
    lastCompletedSession,
    sessionsLast7Days,
    weeklyTargetMin: 4,
    weeklyTargetMax: 6,
  };
}
