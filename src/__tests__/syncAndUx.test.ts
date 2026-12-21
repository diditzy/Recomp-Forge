import { describe, expect, it } from 'vitest';
import { RecompForgeDB } from '../db/dexie';
import { LOCAL_DEFAULT_USER_ID } from '../data/seedTemplates';
import { ensureSeeded, generateUuid, nowIso } from '../db/repository';
import { importBackupJson, exportFullBackupJson, parseAndValidateBackupJson } from '../lib/backup';
import { formatSessionDuration, toLocalDateStringFromIso } from '../lib/date';
import { normalizeSupabaseUrl, validateSupabaseConfig } from '../lib/supabase';
import type { Exercise } from '../types/domain';

describe('Supabase normalization, local dates, session duration & backup custom exercise sync', () => {
  it('membersihkan suffix /rest/v1 atau /auth/v1 dari URL Supabase valid namun menolak origin berbahaya', () => {
    expect(normalizeSupabaseUrl('https://jjanpmfpojrmvmmpkeeb.supabase.co/rest/v1/')).toBe(
      'https://jjanpmfpojrmvmmpkeeb.supabase.co',
    );
    expect(normalizeSupabaseUrl('https://abcd1234.supabase.co/auth/v1')).toBe(
      'https://abcd1234.supabase.co',
    );
    expect(normalizeSupabaseUrl('https://evil.example.com/rest/v1/')).toBeNull();
    expect(normalizeSupabaseUrl('http://abcd1234.supabase.co')).toBeNull();
    expect(validateSupabaseConfig('https://abcd1234.supabase.co/rest/v1/', 'a'.repeat(30)).ok).toBe(true);
  });

  it('memformat durasi sesi >= 1 jam menjadi jam & menit (bukan 719:44)', () => {
    expect(formatSessionDuration(0)).toBe('00:00');
    expect(formatSessionDuration(125)).toBe('02:05');
    expect(formatSessionDuration(719 * 60 + 44)).toBe('11j 59m');
    expect(formatSessionDuration(Number.NaN)).toBe('00:00');
  });

  it('mengonversi ISO timestamp ke YYYY-MM-DD lokal tanpa error', () => {
    const now = new Date();
    const ymd = toLocalDateStringFromIso(now.toISOString());
    expect(ymd).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('meng-enqueue custom exercise saat importBackupJson mode replace dalam akun cloud', async () => {
    const srcDb = new RecompForgeDB('recompforge_test_custom_ex_src');
    await ensureSeeded(srcDb);
    const ts = nowIso();
    const customEx: Exercise = {
      id: generateUuid(),
      userId: LOCAL_DEFAULT_USER_ID,
      isSystem: false,
      name: 'Custom Cable Fly Test',
      category: 'isolation',
      equipment: 'Cable',
      primaryMuscles: ['chest'],
      secondaryMuscles: ['front_delts'],
      formCues: ['Kontrol turun'],
      commonMistakes: ['Ayun badan'],
      swapIds: [],
      defaultRestSec: 90,
      createdAt: ts,
      updatedAt: ts,
      deletedAt: null,
    };
    await srcDb.exercises.put(customEx);

    const backup = parseAndValidateBackupJson(JSON.stringify(await exportFullBackupJson(srcDb)));

    const dstDb = new RecompForgeDB('recompforge_test_custom_ex_dst');
    const cloudUserId = '90000000-0000-4000-8000-000000000099';
    await ensureSeeded(dstDb, cloudUserId);
    await importBackupJson(backup, 'replace', dstDb);

    const queueItems = await dstDb.sync_queue.toArray();
    expect(queueItems.some((q) => q.tableName === 'exercises' && q.recordId === customEx.id)).toBe(true);

    await srcDb.delete();
    await dstDb.delete();
  });
});
