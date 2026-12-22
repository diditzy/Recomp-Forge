import { useEffect, useRef, type ReactNode } from 'react';
import {
  CalendarDays,
  Dumbbell,
  Flame,
  Moon,
  Settings,
  Sun,
  TrendingUp,
} from 'lucide-react';
import type { ThemeMode } from '../../hooks/useTheme';
import type { SyncStatusKind } from '../../types/domain';
import { SyncStatusBadge } from './SyncStatusBadge';

export type NavTab = 'today' | 'program' | 'progress' | 'tools';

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

  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 });
  }, [activeTab]);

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
        className="flex-1 min-h-0 overflow-y-auto overscroll-y-contain lg:overflow-visible lg:pl-64 lg:pb-12"
      >
        <div
          className={`max-w-6xl mx-auto px-4 sm:px-6 pt-4 sm:pt-6 ${
            hideMobileBottomNav
              ? 'pb-[calc(6rem+env(safe-area-inset-bottom,0px))] lg:pb-6'
              : 'pb-6'
          }`}
        >
          {children}
        </div>
      </main>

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
