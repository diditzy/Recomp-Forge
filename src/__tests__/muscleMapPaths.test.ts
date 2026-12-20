import { describe, expect, it } from 'vitest';
import {
  BACK_MUSCLE_PATHS,
  BACK_SILHOUETTE_PATH,
  FRONT_MUSCLE_PATHS,
  FRONT_SILHOUETTE_PATH,
  MUSCLE_ANATOMY_SUBTITLES,
} from '../data/muscleMapPaths';
import { VALID_MUSCLE_GROUPS } from '../data/seedExercises';

describe('muscleMapPaths', () => {
  it('memetakan seluruh 17 kelompok otot pada kontur SVG depan/belakang', () => {
    expect(FRONT_SILHOUETTE_PATH.startsWith('M')).toBe(true);
    expect(BACK_SILHOUETTE_PATH.startsWith('M')).toBe(true);
    expect(FRONT_MUSCLE_PATHS.length).toBeGreaterThanOrEqual(40);
    expect(BACK_MUSCLE_PATHS.length).toBeGreaterThanOrEqual(30);

    const mapped = new Set([
      ...FRONT_MUSCLE_PATHS.map((p) => p.muscle),
      ...BACK_MUSCLE_PATHS.map((p) => p.muscle),
    ]);
    for (const m of VALID_MUSCLE_GROUPS) {
      expect(mapped.has(m)).toBe(true);
      expect(MUSCLE_ANATOMY_SUBTITLES[m]).toBeTruthy();
    }
  });
});
