import { useId, useRef, useState } from 'react';
import { Camera, ImagePlus, Trash2 } from 'lucide-react';
import { saveSessionPhoto, softDeleteSessionPhoto } from '../../db/repository';
import { compressImageFileToDataUrl, type CompressedPhotoResult } from '../../lib/photoUtils';
import type { SessionPhoto } from '../../types/domain';
import { PhotoLightbox } from './PhotoLightbox';

export interface StagedPhotoDraft extends CompressedPhotoResult {
  tempId: string;
  caption: string | null;
}

interface PhotoCaptureControlProps {
  /** Mode DB langsung: simpan ke IndexedDB segera saat dipilih */
  recordedDate?: string;
  sessionId?: string | null;
  existingPhotos?: SessionPhoto[];
  /** Mode staged (mis. di modal selesai sesi): kembalikan draft ke parent */
  stagedPhotos?: StagedPhotoDraft[];
  onAddStagedPhoto?: (draft: StagedPhotoDraft) => void;
  onRemoveStagedPhoto?: (tempId: string) => void;
  title?: string;
  compact?: boolean;
  /** Gunakan gaya sekunder agar tidak bersaing dengan CTA utama halaman */
  secondaryButtons?: boolean;
}

export function PhotoCaptureControl({
  recordedDate,
  sessionId = null,
  existingPhotos = [],
  stagedPhotos,
  onAddStagedPhoto,
  onRemoveStagedPhoto,
  title = 'Foto Bukti Latihan',
  compact = false,
  secondaryButtons = false,
}: PhotoCaptureControlProps) {
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const captionId = useId();
  const [caption, setCaption] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lightboxPhoto, setLightboxPhoto] = useState<SessionPhoto | null>(null);

  const isStagedMode = Array.isArray(stagedPhotos) && Boolean(onAddStagedPhoto);

  const handleFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setBusy(true);
    setErrorMsg(null);
    try {
      const compressed = await compressImageFileToDataUrl(file);
      const cleanCaption = caption.trim() ? caption.trim().slice(0, 240) : null;

      if (isStagedMode && onAddStagedPhoto) {
        onAddStagedPhoto({
          ...compressed,
          tempId: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          caption: cleanCaption,
        });
      } else if (recordedDate) {
        await saveSessionPhoto({
          sessionId,
          recordedDate,
          caption: cleanCaption,
          mimeType: compressed.mimeType,
          dataUrl: compressed.dataUrl,
          width: compressed.width,
          height: compressed.height,
          sizeBytes: compressed.sizeBytes,
        });
      }
      setCaption('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memproses foto.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="elevated-card rounded-xl p-3.5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Camera className="w-4 h-4 text-[var(--ink-blue)] shrink-0" />
          <span className="text-xs sm:text-sm font-bold truncate">{title}</span>
          <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-[var(--bg-surface)] text-secondary border border-[var(--border-subtle)]">
            Opsional
          </span>
        </div>
        <span className="text-[11px] text-secondary font-mono-num">
          {isStagedMode ? stagedPhotos.length : existingPhotos.length} foto
        </span>
      </div>

      {!compact && (
        <div>
          <label htmlFor={captionId} className="sr-only">
            Catatan foto opsional
          </label>
          <input
            id={captionId}
            type="text"
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            maxLength={240}
            placeholder="Catatan foto (opsional, mis. Pump check setelah Upper)"
            className="w-full min-h-[40px] px-3 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs focus:outline-none focus:border-[#3B82F6]"
          />
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={handleFilePicked}
        />
        <input
          ref={galleryInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handleFilePicked}
        />
        <button
          type="button"
          disabled={busy}
          onClick={() => cameraInputRef.current?.click()}
          className={`min-h-[42px] px-3.5 rounded-xl disabled:opacity-50 text-xs font-bold flex items-center gap-1.5 ${
            secondaryButtons
              ? 'bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[#3B82F6]/60 text-[var(--ink-primary)]'
              : 'bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] text-white'
          }`}
        >
          <Camera className="w-3.5 h-3.5" />
          <span>{busy ? 'Memproses...' : 'Ambil Foto'}</span>
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => galleryInputRef.current?.click()}
          className="min-h-[42px] px-3.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[#3B82F6]/60 disabled:opacity-50 text-xs font-semibold flex items-center gap-1.5"
        >
          <ImagePlus className="w-3.5 h-3.5" />
          <span>Pilih Galeri</span>
        </button>
      </div>

      {errorMsg && (
        <p role="alert" className="text-xs text-[var(--ink-rose)] font-medium">
          {errorMsg}
        </p>
      )}

      {isStagedMode && stagedPhotos.length > 0 && (
        <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 pt-1">
          {stagedPhotos.map((ph) => (
            <div
              key={ph.tempId}
              className="relative rounded-xl overflow-hidden border border-[var(--border-subtle)] aspect-square bg-black/20"
            >
              <img
                src={ph.dataUrl}
                alt={ph.caption ?? 'Foto bukti sesi'}
                className="w-full h-full object-cover"
              />
              {onRemoveStagedPhoto && (
                <button
                  type="button"
                  aria-label="Hapus foto sementara"
                  onClick={() => onRemoveStagedPhoto(ph.tempId)}
                  className="absolute top-1 right-1 w-9 h-9 rounded-lg bg-black/75 text-white flex items-center justify-center hover:bg-[#F43F5E]"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {!isStagedMode && existingPhotos.length > 0 && (
        <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 pt-1">
          {existingPhotos.map((ph) => (
            <button
              key={ph.id}
              type="button"
              onClick={() => setLightboxPhoto(ph)}
              aria-label={`Lihat foto bukti ${ph.recordedDate}`}
              className="relative rounded-xl overflow-hidden border border-[var(--border-subtle)] hover:border-[#3B82F6] aspect-square bg-black/20 text-left"
            >
              <img
                src={ph.dataUrl}
                alt={ph.caption ?? `Foto bukti ${ph.recordedDate}`}
                className="w-full h-full object-cover"
              />
            </button>
          ))}
        </div>
      )}

      {lightboxPhoto && (
        <PhotoLightbox
          photo={lightboxPhoto}
          onClose={() => setLightboxPhoto(null)}
          onDelete={async (id) => {
            await softDeleteSessionPhoto(id);
          }}
        />
      )}
    </div>
  );
}
