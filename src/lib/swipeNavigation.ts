export const TAB_ORDER = ['today', 'program', 'progress', 'tools'] as const;

export type AppTabId = (typeof TAB_ORDER)[number];
export type SlideDirection = 'from-right' | 'from-left' | null;

export function resolveAdjacentTab(current: AppTabId, deltaX: number): AppTabId | null {
  if (deltaX === 0) return null;
  const idx = TAB_ORDER.indexOf(current);
  if (idx === -1) return null;
  // Natural mobile ViewPager physics:
  // drag right (deltaX > 0) pulls in the page on the left (previous index);
  // drag left (deltaX < 0) pulls in the page on the right (next index).
  const nextIdx = deltaX > 0 ? idx - 1 : idx + 1;
  if (nextIdx < 0 || nextIdx >= TAB_ORDER.length) return null;
  return TAB_ORDER[nextIdx];
}

export function computeRubberBandOffset(
  deltaX: number,
  hasTarget: boolean,
  maxDragPx = 110,
): number {
  if (deltaX === 0) return 0;
  const sign = deltaX < 0 ? -1 : 1;
  const abs = Math.abs(deltaX);
  if (hasTarget) {
    return sign * Math.min(abs, maxDragPx);
  }
  return sign * Math.min(abs * 0.22, 28);
}

export function shouldCommitTabSwipe(
  deltaX: number,
  durationMs: number,
  containerWidth: number,
): boolean {
  const abs = Math.abs(deltaX);
  const safeWidth = containerWidth > 0 ? containerWidth : 390;
  const distanceThreshold = Math.min(84, safeWidth * 0.22);
  if (abs >= distanceThreshold) return true;
  const velocity = abs / Math.max(1, durationMs);
  return abs >= 32 && velocity >= 0.35;
}

export function getSlideDirection(fromTab: AppTabId, toTab: AppTabId): SlideDirection {
  const fromIdx = TAB_ORDER.indexOf(fromTab);
  const toIdx = TAB_ORDER.indexOf(toTab);
  if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) return null;
  return toIdx > fromIdx ? 'from-right' : 'from-left';
}
