import { useState } from 'react';
import { Trash2, X } from 'lucide-react';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import { formatIndonesianDate } from '../../lib/calendarSchedule';
import type { SessionPhoto } from '../../types/domain';

interface PhotoLightboxProps {
  photo: SessionPhoto;
  onClose: () => void;
  onDelete?: (photoId: string) => Promise<void> | void;
}

export function PhotoLightbox({ photo, onClose, onDelete }: PhotoLightboxProps) {
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEscapeKey(true, onClose);

  const handleDelete = async () => {
    if (!onDelete) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    await onDelete(photo.id);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Pratinjau foto bukti latihan"
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="surface-card w-full max-w-lg rounded-2xl overflow-hidden shadow-2xl border border-[var(--border-subtle)]">
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-[var(--border-subtle)]">
          <div className="min-w-0">
            <div className="text-sm font-bold truncate">{formatIndonesianDate(photo.recordedDate)}</div>
            <div className="text-[11px] text-secondary font-mono-num">
              {photo.width}×{photo.height} · {Math.max(1, Math.round(photo.sizeBytes / 1024))} KB
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {onDelete && (
              <button
                type="button"
                onClick={handleDelete}
                aria-label={confirmDelete ? 'Konfirmasi hapus foto' : 'Hapus foto'}
                className={`min-h-[40px] px-3 rounded-xl text-xs font-bold flex items-center gap-1.5 ${
                  confirmDelete
                    ? 'bg-[#F43F5E]/20 text-[var(--ink-rose)] border border-[#F43F5E]/50'
                    : 'elevated-card text-secondary hover:text-[var(--ink-rose)]'
                }`}
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{confirmDelete ? 'Hapus?' : 'Hapus'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup pratinjau foto"
              className="w-10 h-10 rounded-xl elevated-card flex items-center justify-center text-secondary hover:text-[var(--ink-primary)]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="bg-black/40 flex items-center justify-center max-h-[70vh] overflow-hidden">
          <img
            src={photo.dataUrl}
            alt={photo.caption ?? `Foto latihan ${photo.recordedDate}`}
            className="max-h-[70vh] w-auto object-contain"
          />
        </div>

        {photo.caption && (
          <div className="px-4 py-3 text-xs text-secondary border-t border-[var(--border-subtle)]">
            {photo.caption}
          </div>
        )}
      </div>
    </div>
  );
}
