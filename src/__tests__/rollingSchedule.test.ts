import { describe, expect, it } from 'vitest';
import { createSeedTemplates, TEMPLATE_IDS } from '../data/seedTemplates';
import { resolveNextRollingTemplate } from '../lib/rollingSchedule';
import type { WorkoutSession } from '../types/domain';

describe('rollingSchedule', () => {
  const templates = createSeedTemplates();

  it('memilih sesi ke-1 (Upper) saat belum ada riwayat', () => {
    const res = resolveNextRollingTemplate(templates, []);
    expect(res.nextTemplate?.id).toBe(TEMPLATE_IDS.upper);
  });

  it('melanjutkan ke sesi berikutnya secara rolling meski ada sesi opsional atau jeda hari', () => {
    const sessions: WorkoutSession[] = [
      {
        id: 's1',
        userId: 'u1',
        templateId: TEMPLATE_IDS.lowerQuad,
        sessionName: 'Lower (Quad Bias)',
        startedAt: '2026-12-17T18:00:00.000Z',
        completedAt: '2026-12-17T19:15:00.000Z',
        isDeload: false,
        cardioType: null,
        cardioMinutes: null,
        cardioIncline: null,
        cardioSpeed: null,
        notes: null,
        status: 'completed',
        createdAt: '2026-12-17T18:00:00.000Z',
        updatedAt: '2026-12-17T19:15:00.000Z',
        deletedAt: null,
      },
      {
        id: 's2',
        userId: 'u1',
        templateId: TEMPLATE_IDS.activeRecovery,
        sessionName: 'Active Recovery',
        startedAt: '2026-12-18T18:00:00.000Z',
        completedAt: '2026-12-18T18:50:00.000Z',
        isDeload: false,
        cardioType: null,
        cardioMinutes: null,
        cardioIncline: null,
        cardioSpeed: null,
        notes: null,
        status: 'completed',
        createdAt: '2026-12-18T18:00:00.000Z',
        updatedAt: '2026-12-18T18:50:00.000Z',
        deletedAt: null,
      },
    ];

    const res = resolveNextRollingTemplate(
      templates,
      sessions,
      new Date('2026-12-20T12:00:00.000Z'),
    );
    expect(res.nextTemplate?.id).toBe(TEMPLATE_IDS.push);
    expect(res.sessionsLast7Days).toBe(2);
  });
});
