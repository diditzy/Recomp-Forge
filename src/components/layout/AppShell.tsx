import { useEffect, useRef, useState, type ReactNode, type TouchEvent } from 'react';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Dumbbell,
  Flame,
  Moon,
  Settings,
  Sun,
  TrendingUp,
} from 'lucide-react';
import type { ThemeMode } from '../../hooks/useTheme';
import {
  computeRubberBandOffset,
  getSlideDirection,
  resolveAdjacentTab,
  shouldCommitTabSwipe,
  type AppTabId,
  type SlideDirection,
} from '../../lib/swipeNavigation';
import type { SyncStatusKind } from '../../types/domain';
import { SyncStatusBadge } from './SyncStatusBadge';

export type NavTab = AppTabId;

interface AppShellProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  syncStatus: SyncStatusKind;
  pendingCount: number;
  lastSyncedAt: string | null;
  onSyncClick: () => void;
  onOpenAccountSync?: () => void;
  isDeloadActive: boolean;
  hideMobileBottomNav?: boolean;
  children: ReactNode;
}

const NAV_ITEMS: { id: NavTab; label: string; icon: typeof Flame }[] = [
  { id: 'today', label: 'Hari Ini', icon: Flame },
  { id: 'program', label: 'Program', icon: CalendarDays },
  { id: 'progress', label: 'Progres', icon: TrendingUp },
  { id: 'tools', label: 'Setelan', icon: Settings },
];

const FORM_CONTROL_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT', 'OPTION']);

function shouldIgnoreSwipeStart(target: EventTarget | null, boundary: HTMLElement | null): boolean {
  if (!(target instanceof Element)) return false;
  if (document.querySelector('[role="dialog"]')) return true;
  if (FORM_CONTROL_TAGS.has(target.tagName)) return true;
  if (target.closest('[data-no-tab-swipe="true"]')) return true;

  let el: HTMLElement | null = target instanceof HTMLElement ? target : target.parentElement;
  while (el && el !== boundary) {
    const style = window.getComputedStyle(el);
    if (
      (style.overflowX === 'auto' || style.overflowX === 'scroll') &&
      el.scrollWidth > el.clientWidth + 2
    ) {
      return true;
    }
    el = el.parentElement;
  }
  return false;
}

interface TouchSwipeGesture {
  startX: number;
  startY: number;
  startTime: number;
  axis: 'none' | 'horizontal' | 'vertical';
  rawDeltaX: number;
}

export function AppShell({
  activeTab,
  onSelectTab,
  theme,
  onToggleTheme,
  syncStatus,
  pendingCount,
  lastSyncedAt,
  onSyncClick,
  onOpenAccountSync,
  isDeloadActive,
  hideMobileBottomNav = false,
  children,
}: AppShellProps) {
  const mainRef = useRef<HTMLElement | null>(null);
  const gestureRef = useRef<TouchSwipeGesture | null>(null);
  const snapTimerRef = useRef<number | null>(null);

  const [dragOffsetPx, setDragOffsetPx] = useState(0);
  const [dragTargetTab, setDragTargetTab] = useState<NavTab | null>(null);
  const [dragReadyToCommit, setDragReadyToCommit] = useState(false);
  const [isSnappingBack, setIsSnappingBack] = useState(false);

  const [transition, setTransition] = useState<{ tab: NavTab; dir: SlideDirection }>({
    tab: activeTab,
    dir: null,
  });

  if (transition.tab !== activeTab) {
    setTransition({
      tab: activeTab,
      dir: getSlideDirection(transition.tab, activeTab),
    });
  }
  const slideDir =
    transition.tab === activeTab ? transition.dir : getSlideDirection(transition.tab, activeTab);

  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 });
  }, [activeTab]);

  useEffect(() => {
    return () => {
      if (snapTimerRef.current !== null) {
        window.clearTimeout(snapTimerRef.current);
      }
    };
  }, []);

  const resetDragImmediate = () => {
    gestureRef.current = null;
    if (snapTimerRef.current !== null) {
      window.clearTimeout(snapTimerRef.current);
      snapTimerRef.current = null;
    }
    setIsSnappingBack(false);
    setDragOffsetPx(0);
    setDragTargetTab(null);
    setDragReadyToCommit(false);
  };

  const animateSnapBack = () => {
    gestureRef.current = null;
    setIsSnappingBack(true);
    setDragOffsetPx(0);
    setDragReadyToCommit(false);
    if (snapTimerRef.current !== null) {
      window.clearTimeout(snapTimerRef.current);
    }
    snapTimerRef.current = window.setTimeout(() => {
      setIsSnappingBack(false);
      setDragTargetTab(null);
      snapTimerRef.current = null;
    }, 230);
  };

  const handleTouchStart = (e: TouchEvent<HTMLElement>) => {
    if (hideMobileBottomNav || window.innerWidth >= 1024) return;
    if (e.touches.length !== 1) {
      resetDragImmediate();
      return;
    }
    if (shouldIgnoreSwipeStart(e.target, mainRef.current)) return;

    if (snapTimerRef.current !== null) {
      window.clearTimeout(snapTimerRef.current);
      snapTimerRef.current = null;
      setIsSnappingBack(false);
    }

    const touch = e.touches[0];
    gestureRef.current = {
      startX: touch.clientX,
      startY: touch.clientY,
      startTime: performance.now(),
      axis: 'none',
      rawDeltaX: 0,
    };
  };

  const handleTouchMove = (e: TouchEvent<HTMLElement>) => {
    const g = gestureRef.current;
    if (!g) return;
    if (e.touches.length !== 1) {
      resetDragImmediate();
      return;
    }
    const touch = e.touches[0];
    const dx = touch.clientX - g.startX;
    const dy = touch.clientY - g.startY;

    if (g.axis === 'none') {
      if (Math.hypot(dx, dy) < 10) return;
      if (Math.abs(dx) > Math.abs(dy) * 1.25) {
        g.axis = 'horizontal';
      } else {
        g.axis = 'vertical';
        return;
      }
    }

    if (g.axis !== 'horizontal') return;
    g.rawDeltaX = dx;
    const target = resolveAdjacentTab(activeTab, dx);
    const width = mainRef.current?.clientWidth ?? window.innerWidth;
    const offset = computeRubberBandOffset(dx, target !== null);
    const ready =
      target !== null && shouldCommitTabSwipe(dx, performance.now() - g.startTime, width);

    setDragTargetTab(target);
    setDragOffsetPx(offset);
    setDragReadyToCommit(ready);
  };

  const handleTouchEnd = () => {
    const g = gestureRef.current;
    if (!g) return;
    if (g.axis !== 'horizontal') {
      gestureRef.current = null;
      return;
    }
    const durationMs = performance.now() - g.startTime;
    const width = mainRef.current?.clientWidth ?? window.innerWidth;
    const target = resolveAdjacentTab(activeTab, g.rawDeltaX);
    if (target && shouldCommitTabSwipe(g.rawDeltaX, durationMs, width)) {
      resetDragImmediate();
      onSelectTab(target);
      return;
    }
    animateSnapBack();
  };

  const handleTouchCancel = () => {
    if (!gestureRef.current) return;
    if (gestureRef.current.axis === 'horizontal') {
      animateSnapBack();
    } else {
      gestureRef.current = null;
    }
  };

  const isDraggingHorizontally = dragOffsetPx !== 0 || isSnappingBack;
  const pageAnimClass =
    !isDraggingHorizontally && slideDir === 'from-right'
      ? 'animate-page-from-right'
      : !isDraggingHorizontally && slideDir === 'from-left'
        ? 'animate-page-from-left'
        : '';
  const dragOpacity =
    dragOffsetPx !== 0 ? Math.max(0.72, 1 - Math.abs(dragOffsetPx) / 420) : undefined;
  const previewMeta = dragTargetTab ? NAV_ITEMS.find((item) => item.id === dragTargetTab) ?? null : null;

  return (
    <div className="h-[100dvh] overflow-hidden flex flex-col lg:h-auto lg:min-h-screen lg:overflow-visible lg:flex-row bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] z-30">
        <div className="p-5 flex items-center gap-3 border-b border-[var(--border-subtle)]">
          <div className="w-10 h-10 rounded-xl bg-[#3B82F6]/15 border border-[#3B82F6]/40 flex items-center justify-center text-[#3B82F6] shrink-0">
            <Dumbbell className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="font-bold text-base tracking-tight leading-tight">RecompForge</div>
            <div className="text-xs text-secondary truncate">ULPPL &amp; Recomp Tracker</div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1" aria-label="Navigasi Utama">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => onSelectTab(item.id)}
                className={`w-full min-h-[44px] flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-colors ${
                  active
                    ? 'bg-[#3B82F6]/15 text-[var(--ink-blue)] border border-[#3B82F6]/35'
                    : 'text-secondary hover:bg-[var(--bg-elevated)] hover:text-[var(--ink-primary)] border border-transparent'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[var(--border-subtle)] space-y-3">
          {isDeloadActive && (
            <div className="rounded-xl px-3 py-2 bg-[#F59E0B]/15 border border-[#F59E0B]/40 text-xs text-[var(--ink-amber)] font-semibold">
              Mode Deload Aktif (Set -45%)
            </div>
          )}
          <div className="flex items-center justify-between gap-2">
            <SyncStatusBadge
              status={syncStatus}
              pendingCount={pendingCount}
              lastSyncedAt={lastSyncedAt}
              onSyncClick={onSyncClick}
              onOpenAccountSync={onOpenAccountSync}
            />
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
              className="w-10 h-10 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex items-center justify-center text-secondary hover:text-[var(--ink-primary)] transition-colors shrink-0"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Top Header (pinned, safe-area aware) */}
      <div className="lg:hidden shrink-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur pt-safe">
        <header className="px-4 py-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#3B82F6]/15 border border-[#3B82F6]/40 flex items-center justify-center text-[#3B82F6] shrink-0">
              <Dumbbell className="w-4 h-4" />
            </div>
            <span className="font-bold text-sm tracking-tight truncate">RecompForge</span>
            {isDeloadActive && (
              <span className="rounded-md px-1.5 py-0.5 text-[11px] font-semibold bg-[#F59E0B]/15 text-[var(--ink-amber)] border border-[#F59E0B]/35 shrink-0">
                Deload
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <SyncStatusBadge
              status={syncStatus}
              pendingCount={pendingCount}
              lastSyncedAt={lastSyncedAt}
              onSyncClick={onSyncClick}
              onOpenAccountSync={onOpenAccountSync}
            />
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
              className="w-10 h-10 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex items-center justify-center text-secondary"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>
      </div>

      {/* Main Content */}
      <main
        ref={mainRef}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchCancel}
        className="flex-1 min-h-0 overflow-y-auto overflow-x-clip overscroll-y-contain touch-pan-y-zoom lg:overflow-visible lg:pl-64 lg:pb-12"
      >
        <div
          key={activeTab}
          style={
            isDraggingHorizontally
              ? {
                  transform: `translate3d(${dragOffsetPx}px, 0, 0)`,
                  opacity: dragOpacity,
                  transition: isSnappingBack
                    ? 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms ease'
                    : undefined,
                }
              : undefined
          }
          className={`max-w-6xl mx-auto px-4 sm:px-6 pt-4 sm:pt-6 ${
            hideMobileBottomNav
              ? 'pb-[calc(6rem+env(safe-area-inset-bottom,0px))] lg:pb-6'
              : 'pb-6'
          } ${pageAnimClass}`}
        >
          {children}
        </div>
      </main>

      {/* Edge indicator pill saat user menggeser halaman di mobile */}
      {previewMeta && Math.abs(dragOffsetPx) >= 12 && (
        <div
          aria-hidden="true"
          className={`lg:hidden pointer-events-none fixed top-1/2 -translate-y-1/2 z-40 px-3 py-2 rounded-full border shadow-xl backdrop-blur flex items-center gap-1.5 text-xs font-bold transition-colors ${
            dragOffsetPx > 0 ? 'left-3' : 'right-3'
          } ${
            dragReadyToCommit
              ? 'bg-[var(--btn-primary-bg)] border-[#7DD3FC]/70 text-white'
              : 'bg-[var(--bg-surface)]/95 border-[var(--border-subtle)] text-[var(--ink-primary)]'
          }`}
        >
          {dragOffsetPx > 0 && <ChevronLeft className="w-4 h-4 shrink-0" />}
          <previewMeta.icon className="w-4 h-4 shrink-0" />
          <span>{previewMeta.label}</span>
          {dragOffsetPx < 0 && <ChevronRight className="w-4 h-4 shrink-0" />}
        </div>
      )}

      {/* Mobile Pinned Bottom Tab Bar (always visible, independent of scroll) */}
      {!hideMobileBottomNav && (
        <nav
          aria-label="Navigasi Mobile"
          className="lg:hidden shrink-0 z-30 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur pb-safe"
        >
          <div className="px-2 py-1.5 grid grid-cols-4 gap-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => onSelectTab(item.id)}
                  className={`relative min-h-[50px] flex flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-semibold transition-colors ${
                    active
                      ? 'text-[var(--ink-blue)] bg-[#3B82F6]/15 border border-[#3B82F6]/40'
                      : 'text-secondary hover:text-[var(--ink-primary)] border border-transparent'
                  }`}
                >
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-0.5 rounded-full bg-[#3B82F6]"
                    />
                  )}
                  <Icon className="w-5 h-5" strokeWidth={active ? 2.3 : 1.9} />
                  <span className="truncate max-w-full px-1">{item.label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      )}
    </div>
  );
}
