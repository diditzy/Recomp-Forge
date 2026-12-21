import { Cloud, CloudOff, HardDrive, Loader2, RefreshCw } from 'lucide-react';
import type { SyncStatusKind } from '../../types/domain';

interface SyncStatusBadgeProps {
  status: SyncStatusKind;
  pendingCount: number;
  lastSyncedAt: string | null;
  onSyncClick: () => void;
  onOpenAccountSync?: () => void;
}

export function SyncStatusBadge({
  status,
  pendingCount,
  lastSyncedAt,
  onSyncClick,
  onOpenAccountSync,
}: SyncStatusBadgeProps) {
  if (status === 'local_only') {
    return (
      <button
        type="button"
        onClick={onOpenAccountSync ?? onSyncClick}
        className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs font-medium border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-secondary hover:border-[#3B82F6]/50 hover:text-[var(--ink-primary)] transition-colors whitespace-nowrap"
        title="Data tersimpan aman lokal — ketuk untuk hubungkan Supabase Cloud"
      >
        <HardDrive className="w-3.5 h-3.5 text-[var(--ink-blue)]" />
        <span>Lokal Aktif</span>
      </button>
    );
  }

  if (status === 'syncing') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium border border-[#3B82F6]/40 bg-[#3B82F6]/12 text-[var(--ink-blue)] whitespace-nowrap">
        <Loader2 className="w-3.5 h-3.5 animate-spin" />
        <span>Menyinkronkan</span>
      </span>
    );
  }

  if (status === 'offline') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium border border-[#F59E0B]/40 bg-[#F59E0B]/12 text-[var(--ink-amber)] whitespace-nowrap">
        <CloudOff className="w-3.5 h-3.5" />
        <span>Offline · {pendingCount} pending</span>
      </span>
    );
  }

  if (status === 'error') {
    return (
      <button
        type="button"
        onClick={onSyncClick}
        className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium border border-[#F43F5E]/40 bg-[#F43F5E]/12 text-[var(--ink-rose)] hover:bg-[#F43F5E]/20 transition-colors whitespace-nowrap"
      >
        <RefreshCw className="w-3.5 h-3.5" />
        <span>Gagal Sync</span>
      </button>
    );
  }

  const timeLabel = lastSyncedAt
    ? new Date(lastSyncedAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
    : '';

  return (
    <button
      type="button"
      onClick={onSyncClick}
      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium border border-[#10B981]/40 bg-[#10B981]/12 text-[var(--ink-emerald)] hover:bg-[#10B981]/20 transition-colors whitespace-nowrap"
      title={timeLabel ? `Terakhir sinkron pukul ${timeLabel}` : 'Tersinkron dengan Supabase'}
    >
      <Cloud className="w-3.5 h-3.5" />
      <span>Tersinkron{timeLabel ? ` · ${timeLabel}` : ''}</span>
    </button>
  );
}
