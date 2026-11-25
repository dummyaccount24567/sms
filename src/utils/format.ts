/**
 * Pure formatting, AED currency, calendar date math, validation, and Gantt projection utilities.
 */

export function formatAED(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') return 'AED 0.00';
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return 'AED 0.00';
  const sign = num < 0 ? '-' : '';
  const abs = Math.abs(num);
  return `${sign}AED ${abs.toLocaleString('en-AE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatNumber(value: string | number | null | undefined, decimals = 0): string {
  if (value === null || value === undefined || value === '') return '0';
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return '0';
  return num.toLocaleString('en-AE', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function parseIsoDate(dateStr: string): Date {
  const [y, m, d] = dateStr.slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1));
}

export function toIsoDate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function todayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDays(dateStr: string, offsetDays: number): string {
  const d = parseIsoDate(dateStr);
  d.setUTCDate(d.getUTCDate() + offsetDays);
  return toIsoDate(d);
}

export function diffDays(startStr: string, endStr: string): number {
  const msPerDay = 86_400_000;
  const s = parseIsoDate(startStr).getTime();
  const e = parseIsoDate(endStr).getTime();
  return Math.round((e - s) / msPerDay);
}

export function inclusiveDurationDays(startStr: string, endStr: string): number {
  return Math.max(1, diffDays(startStr, endStr) + 1);
}

export function formatDisplayDate(dateStr: string | null | undefined): string {
  if (!dateStr) return '—';
  const iso = dateStr.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return dateStr;
  const d = parseIsoDate(iso);
  return d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function daysUntilExpiry(expiresOn: string, referenceDate = todayIsoDate()): number {
  return diffDays(referenceDate, expiresOn);
}

export function isDuplicateEmployeeCode(
  code: string,
  existingCodes: Array<{ id?: string; code: string }>,
  excludeId?: string,
): boolean {
  const normalized = code.trim().toLowerCase();
  if (!normalized) return false;
  return existingCodes.some(
    (item) => item.id !== excludeId && item.code.trim().toLowerCase() === normalized,
  );
}

export function generateRequestId(prefix = 'req'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

// Gantt Timeline Projection Math
export type GanttZoom = 'day' | 'week' | 'month';

export function pxPerDayForZoom(zoom: GanttZoom): number {
  switch (zoom) {
    case 'day':
      return 34;
    case 'week':
      return 16;
    case 'month':
      return 6;
  }
}

export function dateToPx(dateStr: string, timelineStart: string, zoom: GanttZoom): number {
  return diffDays(timelineStart, dateStr) * pxPerDayForZoom(zoom);
}

export function pxToDayOffset(deltaPx: number, zoom: GanttZoom): number {
  const pxPerDay = pxPerDayForZoom(zoom);
  return Math.round(deltaPx / pxPerDay);
}

export interface TimelineTick {
  iso: string;
  label: string;
  x: number;
  width: number;
  isWeekend?: boolean;
}

export function buildTimelineTicks(
  timelineStart: string,
  totalDays: number,
  zoom: GanttZoom,
): TimelineTick[] {
  const pxPerDay = pxPerDayForZoom(zoom);
  const ticks: TimelineTick[] = [];

  if (zoom === 'day') {
    for (let i = 0; i < totalDays; i++) {
      const iso = addDays(timelineStart, i);
      const d = parseIsoDate(iso);
      const dow = d.getUTCDay();
      ticks.push({
        iso,
        label: `${d.getUTCDate()} ${d.toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' })}`,
        x: i * pxPerDay,
        width: pxPerDay,
        isWeekend: dow === 0 || dow === 6,
      });
    }
    return ticks;
  }

  if (zoom === 'week') {
    for (let i = 0; i < totalDays; i += 7) {
      const span = Math.min(7, totalDays - i);
      const iso = addDays(timelineStart, i);
      const d = parseIsoDate(iso);
      ticks.push({
        iso,
        label: `Wk ${d.getUTCDate()} ${d.toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' })}`,
        x: i * pxPerDay,
        width: span * pxPerDay,
      });
    }
    return ticks;
  }

  // Month ticks
  let cursor = 0;
  while (cursor < totalDays) {
    const iso = addDays(timelineStart, cursor);
    const d = parseIsoDate(iso);
    const year = d.getUTCFullYear();
    const month = d.getUTCMonth();
    const nextMonthStart = new Date(Date.UTC(year, month + 1, 1));
    const daysToNextMonth = Math.max(1, diffDays(iso, toIsoDate(nextMonthStart)));
    const span = Math.min(daysToNextMonth, totalDays - cursor);
    ticks.push({
      iso,
      label: d.toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' }),
      x: cursor * pxPerDay,
      width: span * pxPerDay,
    });
    cursor += span;
  }
  return ticks;
}

export const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

export function monthNumberToName(monthNum: number): string {
  return MONTHS[(monthNum - 1 + 12) % 12] ?? 'January';
}
