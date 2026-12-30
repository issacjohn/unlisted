import { useEffect, useRef, useState } from 'react';
import { api } from './api';
import type { PostcodeLookup } from '../types';

export type PostcodeStatus = 'idle' | 'looking' | 'found' | 'notfound';

/** Whether a postcode is complete enough to look up for the given country. */
export function isPostcodeReady(country: string, postcode: string): boolean {
  const c = country.trim().toUpperCase();
  const pc = postcode.trim();
  if (!c || pc.length < 3) return false;
  if (c === 'US') return /^\d{5}(-\d{4})?$/.test(pc);
  if (c === 'CA') return /^[A-Za-z]\d[A-Za-z]/.test(pc);
  if (c === 'GB') {
    const compact = pc.replace(/\s+/g, '').toUpperCase();
    // Outward code (SW1A, M1) or a complete postcode (SW1A 1AA).
    return /^[A-Z]{1,2}\d[A-Z\d]?(\d[A-Z]{2})?$/.test(compact);
  }
  if (pc.length > 12) return false;
  return /^[A-Za-z0-9 -]+$/.test(pc);
}

/**
 * Debounced postcode lookup. Calls `onResult` whenever a complete postcode resolves
 * to a city/state, so the form can auto-fill. Failures stay quiet (manual entry wins).
 */
export function usePostcodeLookup(
  country: string,
  postcode: string,
  onResult: (result: PostcodeLookup) => void,
): { status: PostcodeStatus; result: PostcodeLookup | null } {
  const [status, setStatus] = useState<PostcodeStatus>('idle');
  const [result, setResult] = useState<PostcodeLookup | null>(null);
  const callbackRef = useRef(onResult);
  callbackRef.current = onResult;

  const normalizedCountry = country.trim().toUpperCase();
  const normalizedPostcode = postcode.trim().toUpperCase();
  const key = `${normalizedCountry}|${normalizedPostcode}`;

  useEffect(() => {
    setResult(null);
    if (!isPostcodeReady(normalizedCountry, normalizedPostcode)) {
      setStatus('idle');
      return;
    }
    let cancelled = false;
    setStatus('looking');
    const timer = window.setTimeout(() => {
      api
        .lookupPostcode(normalizedCountry, normalizedPostcode)
        .then((res) => {
          if (cancelled) return;
          setResult(res);
          setStatus('found');
          callbackRef.current(res);
        })
        .catch(() => {
          if (!cancelled) setStatus('notfound');
        });
    }, 450);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
    // Only re-run when the country or postcode actually changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return { status, result };
}
