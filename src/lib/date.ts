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
