import type { Broker, BrokerCheck, Exposure, ExposureStatus } from '../types';

const EU_COUNTRIES = [
  'AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT',
  'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE', 'NO', 'IS', 'LI',
];

export function regionBucket(country: string): string {
  const c = country.trim().toUpperCase();
  if (c === 'US') return 'US';
  if (c === 'GB') return 'UK';
  if (c === 'CA') return 'CA';
  if (c === 'AU' || c === 'NZ') return 'AU';
  if (EU_COUNTRIES.includes(c)) return 'EU';
  // Countries with their own registry file (e.g. "IN" for India) match that code
  // plus GLOBAL entries — same rule as the Rust backend.
  return c.length === 2 ? c : 'GLOBAL';
}

export function isRecommended(broker: Broker, country: string, usState: string): boolean {
  const c = country.trim().toUpperCase();
  if (broker.usStates && broker.usStates.length > 0) {
    return c === 'US' && broker.usStates.includes(usState.trim().toUpperCase());
  }
  const bucket = regionBucket(c);
  if (bucket === 'GLOBAL') return broker.regions.includes('GLOBAL');
  return broker.regions.includes(bucket) || broker.regions.includes('GLOBAL');
}

const STATUS_ORDER: Record<ExposureStatus, number> = {
  relisted: 0,
  exposed: 1,
  submitted: 2,
  removed: 3,
};

export function sortExposures(exposures: Exposure[]): Exposure[] {
  return [...exposures].sort((a, b) => {
    const d = STATUS_ORDER[a.status] - STATUS_ORDER[b.status];
    if (d !== 0) return d;
    return b.updatedAt.localeCompare(a.updatedAt);
  });
}

export function exposuresForBroker(exposures: Exposure[], brokerId: string): Exposure[] {
  return sortExposures(exposures.filter((e) => e.brokerId === brokerId));
}

/** The most relevant exposure for a broker, if any. */
export function primaryExposure(exposures: Exposure[], brokerId: string): Exposure | null {
  const list = exposuresForBroker(exposures, brokerId);
  return list[0] ?? null;
}

export interface BrokerUiStatus {
  key: 'action' | 'submitted' | 'removed' | 'clear' | 'blocked' | 'error' | 'unchecked';
  label: string;
  pill: string;
}

export function brokerStatus(broker: Broker, exposures: Exposure[], checks: BrokerCheck[]): BrokerUiStatus {
  const forBroker = exposures.filter((e) => e.brokerId === broker.id);
  if (forBroker.some((e) => e.status === 'relisted')) {
    return { key: 'action', label: 'Re-listed', pill: 'relisted' };
  }
  if (forBroker.some((e) => e.status === 'exposed')) {
    return { key: 'action', label: 'Needs removal', pill: 'exposed' };
  }
  if (forBroker.some((e) => e.status === 'submitted')) {
    return { key: 'submitted', label: 'In progress', pill: 'submitted' };
  }
  if (forBroker.length > 0 && forBroker.every((e) => e.status === 'removed')) {
    return { key: 'removed', label: 'Removed', pill: 'removed' };
  }
  const check = checks.find((c) => c.brokerId === broker.id);
  if (check) {
    if (check.result === 'clear') return { key: 'clear', label: 'Clear', pill: 'clear' };
    if (check.result === 'blocked') return { key: 'blocked', label: 'Guided check', pill: 'blocked' };
    if (check.result === 'error') return { key: 'error', label: 'Scan failed', pill: 'blocked' };
    if (check.result === 'found') return { key: 'action', label: 'Listed', pill: 'exposed' };
  }
  return { key: 'unchecked', label: 'Not checked', pill: 'none' };
}

export function needsActionCount(exposures: Exposure[]): number {
  return exposures.filter((e) => e.status === 'exposed' || e.status === 'relisted').length;
}

export function sourceLabel(source: string): string {
  switch (source) {
    case 'auto':
      return 'Auto-scan';
    case 'guided':
      return 'Guided check';
    case 'manual':
      return 'Added manually';
    default:
      return source;
  }
}
