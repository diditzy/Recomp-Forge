import { describe, expect, it } from 'vitest';
import {
  computeRubberBandOffset,
  getSlideDirection,
  resolveAdjacentTab,
  shouldCommitTabSwipe,
} from '../lib/swipeNavigation';

describe('swipeNavigation helpers', () => {
  it('resolves adjacent tabs using natural ViewPager direction and respects edges', () => {
    expect(resolveAdjacentTab('today', 60)).toBeNull();
    expect(resolveAdjacentTab('today', -60)).toBe('program');

    expect(resolveAdjacentTab('program', 60)).toBe('today');
    expect(resolveAdjacentTab('program', -60)).toBe('progress');

    expect(resolveAdjacentTab('progress', 60)).toBe('program');
    expect(resolveAdjacentTab('progress', -60)).toBe('tools');

    expect(resolveAdjacentTab('tools', 60)).toBe('progress');
    expect(resolveAdjacentTab('tools', -60)).toBeNull();

    expect(resolveAdjacentTab('program', 0)).toBeNull();
  });

  it('applies linear clamp when target exists and soft rubber-band resistance at edges', () => {
    expect(computeRubberBandOffset(0, true)).toBe(0);
    expect(computeRubberBandOffset(45, true)).toBe(45);
    expect(computeRubberBandOffset(-180, true)).toBe(-110);
    expect(computeRubberBandOffset(180, true, 90)).toBe(90);

    expect(computeRubberBandOffset(50, false)).toBeCloseTo(11, 5);
    expect(computeRubberBandOffset(-200, false)).toBe(-28);
    expect(computeRubberBandOffset(200, false)).toBe(28);
  });

  it('commits swipes on distance threshold or fast flick and cancels short slow drags', () => {
    // width 390 -> threshold = min(84, 85.8) = 84
    expect(shouldCommitTabSwipe(84, 500, 390)).toBe(true);
    expect(shouldCommitTabSwipe(-90, 600, 390)).toBe(true);
    // width 320 -> threshold = 70.4
    expect(shouldCommitTabSwipe(72, 600, 320)).toBe(true);
    // fast flick: 40px in 100ms = 0.4 px/ms (>= 0.35 and >= 32px)
    expect(shouldCommitTabSwipe(-40, 100, 390)).toBe(true);
    // short slow drag -> cancel
    expect(shouldCommitTabSwipe(25, 80, 390)).toBe(false);
    expect(shouldCommitTabSwipe(-55, 400, 390)).toBe(false);
  });

  it('computes directional slide classes accurately', () => {
    expect(getSlideDirection('today', 'program')).toBe('from-right');
    expect(getSlideDirection('today', 'tools')).toBe('from-right');
    expect(getSlideDirection('program', 'today')).toBe('from-left');
    expect(getSlideDirection('tools', 'progress')).toBe('from-left');
    expect(getSlideDirection('program', 'program')).toBeNull();
  });
});
