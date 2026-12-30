import { useMemo, useState } from 'react';
import {
  Lock,
  Plus,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { api } from '../lib/api';
import { useApp } from '../state';
import { COUNTRIES, US_STATES } from '../lib/countries';
import { splitList } from '../lib/format';
import { usePostcodeLookup } from '../lib/postcode';
import { PostcodeHint, Spinner } from '../components/ui';
import type { Address, Profile } from '../types';

function rightsHint(country: string, usState: string): string {
  const c = country.toUpperCase();
  if (c === 'US') {
    if (usState === 'CA') {
      return 'California: you get CCPA/CPRA rights (45-day deadline) — and California DROP, the state portal that reaches every registered broker, is added to your recommended list.';
    }
    return 'Many US states give residents the right to delete their data and opt out of its sale, usually with a 45-day deadline. If you live in California, select CA to use CCPA/CPRA wording.';
  }
  if (c === 'GB') {
    return 'United Kingdom: UK GDPR gives you the right to erasure and to object to processing. Organisations must respond within one month.';
  }
  if (['AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE', 'NO', 'IS', 'LI'].includes(c)) {
    return 'EU / EEA: GDPR Article 17 gives you the right to erasure and Article 21 lets you object to processing. Organisations must respond within one month.';
  }
  if (c === 'CA') return "Canada: PIPEDA and provincial laws (such as Quebec's Law 25) let you ask organisations to stop using or delete your personal information.";
  if (c === 'AU') return "Australia: the Privacy Act 1988 requires organisations to destroy or de-identify data they no longer need (APP 11.2).";
  if (c === 'NZ') return "New Zealand: the Privacy Act 2020 sets retention limits (IPP 9) and gives you correction rights.";
  if (c === 'BR') return 'Brazil: LGPD Article 18 gives you the right to delete unnecessary or excessive data (15-day response).';
  if (c === 'CH') return 'Switzerland: the FADP gives you a right to erasure and to object to processing.';
  return `Unlisted will write requests under ${COUNTRIES.find((x) => x.code === c)?.name ?? c}'s applicable data protection and privacy laws, or your local statute if we know it, plus the broker's own opt-out.`;
}

function toForm(profile: Profile) {
  return {
    fullName: profile.fullName,
    aliases: profile.aliases.join(', '),
    dateOfBirth: profile.dateOfBirth,
    emails: profile.emails.join(', '),
    phones: profile.phones.join(', '),
    addresses: profile.addresses.length > 0 ? profile.addresses : [{ street: '', city: '', state: '', zip: '' }],
    country: profile.country || 'US',
    usState: profile.usState || '',
  };
}

function AddressRow({
  addr,
  index,
  country,
  isUs,
  onChange,
  onDetectState,
  onRemove,
  canRemove,
}: {
  addr: Address;
  index: number;
  country: string;
  isUs: boolean;
  onChange: (index: number, key: keyof Address, value: string) => void;
  onDetectState: (abbr: string) => void;
  onRemove: (index: number) => void;
  canRemove: boolean;
}) {
  // Typing a ZIP / postcode fills in city and state/region automatically.
  const { status, result } = usePostcodeLookup(country, addr.zip, (r) => {
    if (r.city) onChange(index, 'city', r.city);
    if (isUs) {
      if (r.stateAbbr) {
        onChange(index, 'state', r.stateAbbr);
        onDetectState(r.stateAbbr);
      }
    } else {
      const regionName = r.state || r.stateAbbr;
      if (regionName) onChange(index, 'state', regionName);
    }
  });

  const stateOptions =
    isUs && addr.state && !US_STATES.some((s) => s.code === addr.state.toUpperCase())
      ? [...US_STATES, { code: addr.state, name: addr.state }]
      : US_STATES;

  return (
    <div className="address-row">
      <label className="field">
        <span className="field-label">Street {index === 0 ? '(current)' : '(previous)'}</span>
        <input
          className="input"
          type="text"
          placeholder="Street address (optional)"
          value={addr.street}
          onChange={(e) => onChange(index, 'street', e.target.value)}
        />
      </label>
      <label className="field">
        <span className="field-label">City</span>
        <input
          className="input"
          type="text"
          placeholder="City"
          value={addr.city}
          onChange={(e) => onChange(index, 'city', e.target.value)}
        />
      </label>
      {isUs ? (
        <label className="field">
          <span className="field-label">State</span>
          <select
            className="select"
            value={addr.state}
            onChange={(e) => onChange(index, 'state', e.target.value)}
          >
            <option value="">State</option>
            {stateOptions.map((s) => (
              <option key={s.code} value={s.code}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <label className="field">
          <span className="field-label">State / region</span>
          <input
            className="input"
            type="text"
            placeholder="Region"
            value={addr.state}
            onChange={(e) => onChange(index, 'state', e.target.value)}
          />
        </label>
      )}
      <label className="field">
        <span className="field-label">ZIP / postcode</span>
        <input
          className="input"
          type="text"
          placeholder={isUs ? 'ZIP' : 'Postcode'}
          value={addr.zip}
          onChange={(e) => onChange(index, 'zip', e.target.value)}
          autoComplete="postal-code"
        />
        <PostcodeHint status={status} result={result} />
      </label>
      <button
        type="button"
        className="icon-btn address-remove"
        onClick={() => onRemove(index)}
        disabled={!canRemove}
        aria-label={`Remove address ${index + 1}`}
        title="Remove address"
      >
        <Trash2 size={15} />
      </button>
    </div>
  );
}

export function VaultPage() {
  const { profile, refresh, toast, lock, appInfo } = useApp();
  const initial = useMemo(() => toForm(profile), [profile]);
  const [form, setForm] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dirty = JSON.stringify(form) !== JSON.stringify(initial);

  function set<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  function updateAddress(index: number, key: keyof Address, value: string) {
    setForm((f) => {
      const addresses = f.addresses.map((a, i) => (i === index ? { ...a, [key]: value } : a));
      return { ...f, addresses };
    });
  }

  function addAddress() {
    setForm((f) => ({ ...f, addresses: [...f.addresses, { street: '', city: '', state: '', zip: '' }] }));
  }

  function removeAddress(index: number) {
    setForm((f) => ({
      ...f,
      addresses: f.addresses.length > 1 ? f.addresses.filter((_, i) => i !== index) : f.addresses,
    }));
  }

  function discard() {
    setForm(initial);
    setError(null);
  }

  async function save() {
    setSaving(true);
    setError(null);
    const payload: Profile = {
      fullName: form.fullName.trim(),
      aliases: splitList(form.aliases),
      dateOfBirth: form.dateOfBirth.trim(),
      emails: splitList(form.emails),
      phones: splitList(form.phones),
      addresses: form.addresses
        .map((a) => ({ street: a.street.trim(), city: a.city.trim(), state: a.state.trim(), zip: a.zip.trim() }))
        .filter((a) => a.street || a.city || a.state || a.zip),
      country: form.country.toUpperCase(),
      usState: form.country === 'US' ? form.usState.toUpperCase() : '',
      updatedAt: profile.updatedAt,
    };
    try {
      const saved = await api.saveProfile(payload);
      setForm(toForm(saved));
      await refresh();
      toast('Vault saved and encrypted.', 'success');
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setError(msg);
      toast(msg, 'error');
    } finally {
      setSaving(false);
    }
  }

  const isUs = form.country === 'US';
  const stateOptions =
    form.usState && !US_STATES.some((s) => s.code === form.usState)
      ? [...US_STATES, { code: form.usState, name: form.usState }]
      : US_STATES;

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <div className="eyebrow">VAULT · ENCRYPTED ON THIS DEVICE</div>
          <h1 className="page-title">
            Your details, <em>under lock.</em>
          </h1>
          <p className="lede">
            Unlisted uses this only to pre-fill searches, match listings and write removal requests. It
            never leaves this computer — except for the pages you choose to open.
          </p>
        </div>
      </header>

      <div className="vault-layout">
        <form
          className="vault-form"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <section className="card card-pad">
            <div className="form-card-head">
              <h2 className="form-card-title">Identity</h2>
              <p className="form-card-sub">The names a broker might use for you.</p>
            </div>
            <div className="form-grid">
              <label className="field field-span-2">
                <span className="field-label">Full name</span>
                <input
                  className="input"
                  type="text"
                  placeholder="e.g. Alex Morgan"
                  value={form.fullName}
                  onChange={(e) => set('fullName', e.target.value)}
                  required
                />
              </label>
              <label className="field">
                <span className="field-label">Other names / aliases</span>
                <input
                  className="input"
                  type="text"
                  placeholder="e.g. Alex J Morgan, maiden name"
                  value={form.aliases}
                  onChange={(e) => set('aliases', e.target.value)}
                />
                <span className="field-hint">Separate with commas.</span>
              </label>
              <label className="field">
                <span className="field-label">Date of birth</span>
                <input
                  className="input"
                  type="text"
                  placeholder="YYYY-MM-DD (optional)"
                  value={form.dateOfBirth}
                  onChange={(e) => set('dateOfBirth', e.target.value)}
                />
                <span className="field-hint">Some brokers ask for it; you can leave it blank.</span>
              </label>
            </div>
          </section>

          <section className="card card-pad">
            <div className="form-card-head">
              <h2 className="form-card-title">Contact</h2>
              <p className="form-card-sub">Emails and phone numbers that might appear on a listing.</p>
            </div>
            <div className="form-grid">
              <label className="field field-span-2">
                <span className="field-label">Email addresses</span>
                <input
                  className="input"
                  type="text"
                  placeholder="e.g. alex@example.com, alex.work@example.com"
                  value={form.emails}
                  onChange={(e) => set('emails', e.target.value)}
                />
                <span className="field-hint">Separate with commas. Used for matching only — confirmations go to whatever inbox you choose.</span>
              </label>
              <label className="field field-span-2">
                <span className="field-label">Phone numbers</span>
                <input
                  className="input"
                  type="text"
                  placeholder="e.g. (510) 555-0184"
                  value={form.phones}
                  onChange={(e) => set('phones', e.target.value)}
                />
                <span className="field-hint">Separate with commas.</span>
              </label>
            </div>
          </section>

          <section className="card card-pad">
            <div className="form-card-head">
              <h2 className="form-card-title">Where you've lived</h2>
              <p className="form-card-sub">
                People-search sites often keep old addresses. Add them all — type a ZIP / postcode and the
                city and state fill in automatically.
              </p>
            </div>
            <div className="address-list">
              {form.addresses.map((addr, i) => (
                <AddressRow
                  key={i}
                  addr={addr}
                  index={i}
                  country={form.country}
                  isUs={isUs}
                  onChange={updateAddress}
                  onDetectState={(abbr) => set('usState', abbr)}
                  onRemove={removeAddress}
                  canRemove={form.addresses.length > 1}
                />
              ))}
            </div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={addAddress}>
              <Plus size={14} /> Add another address
            </button>
          </section>

          <section className="card card-pad">
            <div className="form-card-head">
              <h2 className="form-card-title">Country & privacy rights</h2>
              <p className="form-card-sub">This decides which brokers we recommend and which law your requests cite.</p>
            </div>
            <div className="form-grid">
              <label className="field">
                <span className="field-label">Country of residence</span>
                <select
                  className="select"
                  value={form.country}
                  onChange={(e) => {
                    set('country', e.target.value);
                    if (e.target.value !== 'US') set('usState', '');
                  }}
                >
                  {COUNTRIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
              {isUs && (
                <label className="field">
                  <span className="field-label">US state</span>
                  <select className="select" value={form.usState} onChange={(e) => set('usState', e.target.value)}>
                    <option value="">Select a state</option>
                    {stateOptions.map((s) => (
                      <option key={s.code} value={s.code}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
            <div className="rights-note">
              <ShieldCheck size={15} />
              <p>{rightsHint(form.country, form.usState)}</p>
            </div>
          </section>

          {error && (
            <div className="form-error" role="alert">
              {error}
            </div>
          )}

          <div className="save-bar">
            <span className="save-bar-text">
              {dirty ? 'You have unsaved changes.' : 'All changes saved.'}
            </span>
            <div className="save-bar-actions">
              {dirty && (
                <button type="button" className="btn btn-ghost btn-sm save-bar-discard" onClick={discard}>
                  Discard
                </button>
              )}
              <button type="submit" className="btn btn-primary btn-sm" disabled={!dirty || saving}>
                {saving ? <Spinner size={14} /> : null}
                {saving ? 'Saving…' : 'Save changes'}
              </button>
            </div>
          </div>
        </form>

        <aside className="vault-side">
          <div className="ink-card">
            <div className="ink-card-icon">
              <ShieldCheck size={20} />
            </div>
            <h2 className="ink-card-title">Locked down by design.</h2>
            <p className="ink-card-lead">
              Your identity profile is encrypted before it ever touches disk.
            </p>
            <ul className="ink-list">
              <li>AES-256-GCM authenticated encryption for the vault file.</li>
              <li>Argon2id key derivation from your password — the key never leaves memory.</li>
              <li>Stored only on this computer, in the app's private data folder.</li>
              <li>No account, no cloud sync, no analytics. Nothing is sold or shared.</li>
              <li>Minimal network use: Spokeo auto-scan, postcode lookups for auto-fill (US &amp; Canada offline), and update checks.</li>
            </ul>
            <button type="button" className="btn btn-ink-inverse btn-sm" onClick={() => void lock()}>
              <Lock size={14} /> Lock vault now
            </button>
            {appInfo?.dataDir && (
              <p className="ink-card-path" title={appInfo.dataDir}>
                {appInfo.dataDir}
              </p>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
