import type { Category, Difficulty, ExposureStatus } from '../types';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function parse(iso?: string | null): Date | null {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function formatDate(iso?: string | null, withTime = false): string {
  const d = parse(iso);
  if (!d) return '-';
  const base = `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
  if (!withTime) return base;
  const h = d.getHours();
  const m = d.getMinutes().toString().padStart(2, '0');
  const ampm = h >= 12 ? 'pm' : 'am';
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${base} · ${hour}:${m} ${ampm}`;
}

export function formatShortDate(iso?: string | null): string {
  const d = parse(iso);
  if (!d) return '-';
  return `${MONTHS[d.getMonth()]} ${d.getDate()}`;
}

export function formatRelative(iso?: string | null): string {
  const d = parse(iso);
  if (!d) return '-';
  const diff = Date.now() - d.getTime();
  if (diff < 60_000) return 'just now';
  const mins = Math.floor(diff / 60_000);
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'yesterday';
  if (days < 7) return `${days}d ago`;
  return formatDate(iso);
}

export function todayLine(): string {
  const d = new Date();
  return `${DAYS[d.getDay()]}, ${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()}`.toUpperCase();
}

export function todayEyebrow(): string {
  const d = new Date();
  const month = d.toLocaleString('en-US', { month: 'long' }).toUpperCase();
  return `${DAYS[d.getDay()].toUpperCase()} · ${month} ${d.getDate()}, ${d.getFullYear()}`;
}

export function greeting(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

export function pluralize(n: number, single: string, plural?: string): string {
  return `${n} ${n === 1 ? single : plural ?? `${single}s`}`;
}

export function isDue(iso?: string | null): boolean {
  const d = parse(iso);
  return d ? d.getTime() <= Date.now() : false;
}

export function daysBetween(iso?: string | null): number | null {
  const d = parse(iso);
  if (!d) return null;
  return Math.round((Date.now() - d.getTime()) / 86_400_000);
}

export function categoryLabel(category: Category | string): string {
  switch (category) {
    case 'people-search':
      return 'People search';
    case 'background-checks':
      return 'Background checks';
    case 'marketing-data':
      return 'Marketing data';
    case 'portal':
      return 'Rights portal';
    case 'data-broker':
      return 'Data broker';
    default:
      return category;
  }
}

export function statusLabel(status: ExposureStatus | string): string {
  switch (status) {
    case 'exposed':
      return 'Needs removal';
    case 'submitted':
      return 'In progress';
    case 'removed':
      return 'Removed';
    case 'relisted':
      return 'Re-listed';
    default:
      return status;
  }
}

export function difficultyLabel(difficulty: Difficulty | string): string {
  switch (difficulty) {
    case 'easy':
      return 'Easy';
    case 'moderate':
      return 'Moderate';
    case 'hard':
      return 'Takes patience';
    default:
      return difficulty;
  }
}

export function regionLabel(regions: string[]): string {
  const map: Record<string, string> = {
    US: 'US',
    UK: 'UK',
    EU: 'EU',
    CA: 'Canada',
    AU: 'AU/NZ',
    IN: 'India',
    GLOBAL: 'Global',
  };
  return regions.map((r) => map[r] ?? r).join(' · ');
}

export function domainOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

export function formatAddressOneLine(addr: { street: string; city: string; state: string; zip: string }): string {
  const parts = [
    addr.street.trim(),
    [addr.city.trim(), addr.state.trim()].filter(Boolean).join(', '),
    addr.zip.trim(),
  ].filter(Boolean);
  return parts.join(', ');
}

export function splitList(value: string): string[] {
  return value
    .split(/[,\n]/)
    .map((s) => s.trim())
    .filter(Boolean);
}
