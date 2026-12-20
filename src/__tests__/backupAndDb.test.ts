import { describe, expect, it } from 'vitest';
import { RecompForgeDB } from '../db/dexie';
import {
  ensureSeeded,
  saveBodyMetric,
  saveSessionPhoto,
  setDateScheduleOverride,
  setWeeklyScheduleDay,
  startWorkoutSession,
} from '../db/repository';
import { TEMPLATE_IDS } from '../data/seedTemplates';
import {
  escapeCsvCell,
  exportFullBackupJson,
  importBackupJson,
  parseAndValidateBackupJson,
} from '../lib/backup';
import { validateSupabaseConfig } from '../lib/supabase';

describe('backup, security validation & Dexie offline repository', () => {
  it('menyimpan seed, memulai sesi, dan export/import backup JSON secara utuh', async () => {
    const testDb = new RecompForgeDB('recompforge_test_db_1');
    await ensureSeeded(testDb);

    const exCount = await testDb.exercises.count();
    expect(exCount).toBeGreaterThanOrEqual(50);

    await saveBodyMetric(
      {
        recordedDate: '2026-12-20',
        weightKg: 70,
        waistCm: 80.5,
        steps: 9200,
        sleepHours: 7.5,
        caloriesLogged: 2100,
        proteinLoggedG: 148,
        notes: 'Test note',
      },
      testDb,
    );

    const session = await startWorkoutSession(TEMPLATE_IDS.upper, testDb);
    expect(session.status).toBe('in_progress');
    expect(session.sessionSlots?.length).toBeGreaterThan(0);
    const queueCount = await testDb.sync_queue.count();
    expect(queueCount).toBeGreaterThan(0);

    const exported = await exportFullBackupJson(testDb);
    const parsed = parseAndValidateBackupJson(JSON.stringify(exported));
    expect(parsed.data.workout_sessions).toHaveLength(1);
    expect(parsed.data.body_metrics).toHaveLength(1);

    const targetDb = new RecompForgeDB('recompforge_test_db_2');
    await importBackupJson(parsed, 'replace', targetDb);
    expect(await targetDb.workout_sessions.count()).toBe(1);
    expect(await targetDb.body_metrics.count()).toBe(1);

    await testDb.delete();
    await targetDb.delete();
  });

  it('menetralisir formula injection CSV (termasuk spasi/BOM) dan menyaring muscle group tidak valid', () => {
    expect(escapeCsvCell('=cmd|"/c calc"!A0')).toBe('"\'=cmd|""/c calc""!A0"');
    expect(escapeCsvCell('+SUM(A1:A2)')).toBe("'+SUM(A1:A2)");
    expect(escapeCsvCell('  =1+1')).toBe("'  =1+1");
    expect(escapeCsvCell('\uFEFF=HYPERLINK("x")')).toBe('"\'\uFEFF=HYPERLINK(""x"")"');
    expect(() => parseAndValidateBackupJson('{"app":"Other"}')).toThrow();

    const crafted = JSON.stringify({
      schemaVersion: 1,
      app: 'RecompForge',
      exportedAt: '2026-12-20T00:00:00.000Z',
      data: {
        exercises: [
          {
            id: '10000000-0000-4000-8000-000000000999',
            name: 'Custom Row',
            category: 'compound',
            equipment: 'Cable',
            primaryMuscles: ['lats', '__proto__', 'constructor'],
            secondaryMuscles: ['biceps'],
            isSystem: false,
          },
        ],
      },
    });
    const validated = parseAndValidateBackupJson(crafted);
    expect(validated.data.exercises[0].primaryMuscles).toEqual(['lats']);
  });

  it('menolak URL tidak valid dan kunci service_role / sb_secret_ pada konfigurasi Supabase', () => {
    expect(validateSupabaseConfig('http://evil.com', 'a'.repeat(30)).ok).toBe(false);
    expect(validateSupabaseConfig('https://abc.supabase.co/path?x=1', 'a'.repeat(30)).ok).toBe(false);
    expect(validateSupabaseConfig('https://abc.supabase.co', 'sb_secret_12345678901234567890').ok).toBe(false);
    const serviceRoleJwt =
      'eyJhbGciOiJIUzI1NiJ9.' +
      btoa(JSON.stringify({ role: 'service_role' })) +
      '.signature123456';
    expect(validateSupabaseConfig('https://abc.supabase.co', serviceRoleJwt).ok).toBe(false);

    const anonJwt =
      'eyJhbGciOiJIUzI1NiJ9.' +
      btoa(JSON.stringify({ role: 'anon' })) +
      '.signature123456';
    expect(validateSupabaseConfig('https://abc.supabase.co/', anonJwt).ok).toBe(true);
  });

  it('menyimpan jadwal mingguan, override tanggal, dan foto bukti sesi opsional ke Dexie serta backup JSON', async () => {
    const testDb = new RecompForgeDB('recompforge_test_db_calendar_photos');
    await ensureSeeded(testDb);

    await setWeeklyScheduleDay(3, TEMPLATE_IDS.push, testDb);
    await setDateScheduleOverride('2026-12-25', null, testDb);
    const photo = await saveSessionPhoto(
      {
        sessionId: null,
        recordedDate: '2026-12-20',
        caption: 'Pump check',
        mimeType: 'image/jpeg',
        dataUrl: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==',
        width: 800,
        height: 600,
        sizeBytes: 1024,
      },
      testDb,
    );
    expect(photo.id).toBeTruthy();

    const exported = await exportFullBackupJson(testDb);
    const parsed = parseAndValidateBackupJson(JSON.stringify(exported));
    expect(parsed.data.session_photos).toHaveLength(1);
    expect(parsed.data.profiles[0].weeklySchedule?.['3']).toBe(TEMPLATE_IDS.push);
    expect(parsed.data.profiles[0].dateOverrides?.['2026-12-25']).toBeNull();

    await testDb.delete();
  });
});
