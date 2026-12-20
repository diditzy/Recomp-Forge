import { describe, expect, it } from 'vitest';
import { createDefaultProfile, createSeedTemplates, TEMPLATE_IDS } from '../data/seedTemplates';
import {
  buildMonthGrid,
  buildWeekStrip,
  formatIndonesianDate,
  parseLocalYmd,
  resolveDaySchedule,
} from '../lib/calendarSchedule';
import { isSafeImageDataUrl } from '../lib/photoUtils';

describe('calendarSchedule & photoUtils', () => {
  it('memetakan jadwal Senin-Minggu dan Rest Day Rabu/Minggu secara akurat di waktu lokal', () => {
    const profile = createDefaultProfile();
    const templates = createSeedTemplates();

    // 2026-12-21 = Senin (Upper), 2026-12-23 = Rabu (Rest), 2026-12-24 = Kamis (Push)
    expect(parseLocalYmd('2026-12-21').getDay()).toBe(1);
    const mon = resolveDaySchedule('2026-12-21', profile, templates, [], [], '2026-12-21');
    const wed = resolveDaySchedule('2026-12-23', profile, templates, [], [], '2026-12-21');
    const thu = resolveDaySchedule('2026-12-24', profile, templates, [], [], '2026-12-21');

    expect(mon.plannedTemplate?.id).toBe(TEMPLATE_IDS.upper);
    expect(mon.isRestDay).toBe(false);
    expect(mon.status).toBe('today_workout');

    expect(wed.plannedTemplate).toBeNull();
    expect(wed.isRestDay).toBe(true);
    expect(wed.status).toBe('rest');

    expect(thu.plannedTemplate?.id).toBe(TEMPLATE_IDS.push);
    expect(formatIndonesianDate('2026-12-21')).toContain('Senin');
  });

  it('mendukung override per tanggal dan membangun strip 7 hari serta grid bulanan', () => {
    const profile = {
      ...createDefaultProfile(),
      dateOverrides: {
        '2026-12-23': TEMPLATE_IDS.pull, // Rabu diganti jadi Pull
        '2026-12-21': null, // Senin dijadikan Rest
      },
    };
    const templates = createSeedTemplates();

    const wed = resolveDaySchedule('2026-12-23', profile, templates, [], [], '2026-12-20');
    const mon = resolveDaySchedule('2026-12-21', profile, templates, [], [], '2026-12-20');

    expect(wed.isOverridden).toBe(true);
    expect(wed.plannedTemplate?.id).toBe(TEMPLATE_IDS.pull);
    expect(mon.isOverridden).toBe(true);
    expect(mon.isRestDay).toBe(true);

    const week = buildWeekStrip('2026-12-23', profile, templates, [], [], '2026-12-20');
    expect(week).toHaveLength(7);
    expect(week[0].isoWeekday).toBe(1);
    expect(week[6].isoWeekday).toBe(7);

    const month = buildMonthGrid(2026, 11, profile, templates, [], [], '2026-12-20');
    expect(month.length === 35 || month.length === 42).toBe(true);
    expect(month[0].day.isoWeekday).toBe(1);
  });

  it('memvalidasi data URL foto secara ketat dan menolak SVG atau skrip berbahaya', () => {
    expect(isSafeImageDataUrl('data:image/jpeg;base64,/9j/4AAQSkZJRg==')).toBe(true);
    expect(isSafeImageDataUrl('data:image/svg+xml;base64,PHN2Zz4=')).toBe(false);
    expect(isSafeImageDataUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeImageDataUrl('')).toBe(false);
  });
});
