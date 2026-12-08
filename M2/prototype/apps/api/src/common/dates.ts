const DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Strict `YYYY-MM-DD` parser: returns UTC midnight, or null for anything else (e.g. 2026-02-30). */
export function parseDateOnly(value: unknown): Date | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!DATE_ONLY_RE.test(trimmed)) return null;
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime()) || toDateOnly(parsed) !== trimmed) return null;
  return parsed;
}

export function toDateOnly(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function startOfUtcDay(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}
