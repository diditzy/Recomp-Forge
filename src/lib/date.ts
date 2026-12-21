export function getLocalDateString(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getLocalDateOffset(daysDelta: number, baseDate: Date = new Date()): string {
  const copy = new Date(baseDate);
  copy.setDate(copy.getDate() + daysDelta);
  return getLocalDateString(copy);
}

/** Convert an ISO timestamp (UTC) into YYYY-MM-DD in the user's local timezone */
export function toLocalDateStringFromIso(iso: string | null | undefined): string {
  if (!iso) return getLocalDateString();
  const parsed = new Date(iso);
  if (!Number.isFinite(parsed.getTime())) {
    return iso.slice(0, 10);
  }
  return getLocalDateString(parsed);
}

/** Format elapsed workout duration cleanly: 11j 59m for >= 1h, MM:SS under 1h */
export function formatSessionDuration(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  if (safe >= 3600) {
    const h = Math.floor(safe / 3600);
    const m = Math.floor((safe % 3600) / 60);
    return `${h}j ${String(m).padStart(2, '0')}m`;
  }
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
