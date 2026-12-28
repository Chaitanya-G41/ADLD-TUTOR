const NAIVE_DATETIME_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/** Format a Date or ISO timestamp as local YYYY-MM-DDTHH:mm for <input type="datetime-local">. */
export function toLocalDateTimeInput(input: Date | string = new Date()): string {
  const date = input instanceof Date ? input : parseTimestamp(input) ?? new Date(input);
  if (Number.isNaN(date.getTime())) return '';
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}T${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

/** Parse an ISO timestamp, recovering legacy UTC strings saved without a trailing Z. */
export function parseTimestamp(value: string, fallbackUtcIso?: string): Date | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (
    NAIVE_DATETIME_RE.test(trimmed) &&
    fallbackUtcIso &&
    trimmed.slice(0, 16) === fallbackUtcIso.slice(0, 16)
  ) {
    const asUtc = new Date(`${trimmed}Z`);
    if (!Number.isNaN(asUtc.getTime())) return asUtc;
  }
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/** Convert a local <input type="datetime-local"> string into a UTC ISO string. */
export function localInputToIso(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return new Date().toISOString();
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? trimmed : parsed.toISOString();
}

/** Format a timestamp into the viewer's local date/time string. */
export function formatLocalDateTime(value: string, fallbackUtcIso?: string): string {
  const parsed = parseTimestamp(value, fallbackUtcIso);
  return parsed ? parsed.toLocaleString() : value;
}
