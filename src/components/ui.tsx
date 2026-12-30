import {
  Building2,
  Check,
  FileSearch,
  Globe2,
  Loader2,
  Megaphone,
  Scale,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type { Category, ExposureStatus, PostcodeLookup } from '../types';
import type { PostcodeStatus } from '../lib/postcode';
import { statusLabel } from '../lib/format';

export function LogoMark({ size = 30 }: { size?: number }) {
  return (
    <svg
      className="brand-mark"
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <rect width="40" height="40" rx="10" fill="#171614" />
      <rect x="9" y="11" width="13" height="2.6" rx="1.3" fill="#F2EFE6" />
      <rect x="9" y="26" width="11" height="2.6" rx="1.3" fill="#F2EFE6" />
      <circle cx="23.5" cy="27.3" r="1.3" fill="#F2EFE6" />
      <rect x="6.5" y="17" width="27" height="6.5" rx="2" fill="#E8492A" />
      <rect x="8.5" y="19.2" width="7.5" height="1.6" rx="0.8" fill="#171614" opacity="0.32" />
    </svg>
  );
}

export function Wordmark({ className = '' }: { className?: string }) {
  return (
    <span className={`wordmark ${className}`}>
      Unlisted<span className="wordmark-dot">.</span>
    </span>
  );
}

const CATEGORY_ICONS: Record<Category, LucideIcon> = {
  'people-search': Users,
  'background-checks': FileSearch,
  'marketing-data': Megaphone,
  portal: Scale,
  'data-broker': Building2,
};

export function CategoryMark({ category, size = 'md' }: { category: Category; size?: 'sm' | 'md' }) {
  const Icon = CATEGORY_ICONS[category] ?? Globe2;
  return (
    <span className={`broker-mark broker-mark-${category} ${size === 'sm' ? 'broker-mark-sm' : ''}`} aria-hidden="true">
      <Icon size={size === 'sm' ? 15 : 18} strokeWidth={1.8} />
    </span>
  );
}

export function StatusPill({
  status,
  label,
}: {
  status: ExposureStatus | string;
  label?: string;
}) {
  const key = status || 'none';
  return (
    <span className={`pill pill-${key}`}>
      {label ?? statusLabel(status)}
    </span>
  );
}

export function Spinner({ size = 16, className = '' }: { size?: number; className?: string }) {
  return <Loader2 size={size} className={`spin ${className}`} aria-hidden="true" />;
}

/** Small status line shown under a ZIP / postcode field during auto-fill. */
export function PostcodeHint({
  status,
  result,
}: {
  status: PostcodeStatus;
  result: PostcodeLookup | null;
}) {
  if (status === 'looking') {
    return (
      <span className="field-hint postcode-hint" role="status">
        <Spinner size={11} /> Looking up city and state…
      </span>
    );
  }
  if (status === 'found' && result) {
    const where = [result.city, result.state || result.stateAbbr].filter(Boolean).join(', ');
    return (
      <span className="field-hint postcode-hint postcode-hint-ok" role="status">
        <Check size={12} /> Auto-filled {where}
        {result.source === 'offline' ? ' · offline' : ''}
      </span>
    );
  }
  if (status === 'notfound') {
    return (
      <span className="field-hint postcode-hint postcode-hint-miss" role="status">
        No match found — enter city and state manually.
      </span>
    );
  }
  return null;
}

export function Toggle({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={`toggle ${checked ? 'toggle-on' : ''}`}
      onClick={() => onChange(!checked)}
      disabled={disabled}
    >
      <span className="toggle-knob" />
    </button>
  );
}
