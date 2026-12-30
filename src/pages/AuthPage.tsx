import { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import { api } from '../lib/api';
import { COUNTRIES, US_STATES, guessCountry } from '../lib/countries';
import { splitList } from '../lib/format';
import { usePostcodeLookup } from '../lib/postcode';
import { LogoMark, PostcodeHint, Spinner, Wordmark } from '../components/ui';
import type { Profile } from '../types';

export function AuthPage({
  mode,
  onAuthed,
  onReset,
}: {
  mode: 'onboarding' | 'locked';
  onAuthed: () => Promise<void>;
  onReset: () => void;
}) {
  const [step, setStep] = useState<1 | 2>(1);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [fullName, setFullName] = useState('');
  const [country, setCountry] = useState(guessCountry());
  const [usState, setUsState] = useState('');
  const [city, setCity] = useState('');
  const [region, setRegion] = useState('');
  const [zip, setZip] = useState('');
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetting, setResetting] = useState(false);

  const isUs = country === 'US';

  // Auto-fill city and state/region as soon as a complete postcode is typed.
  const { status: zipStatus, result: zipResult } = usePostcodeLookup(country, zip, (r) => {
    if (r.city) setCity(r.city);
    if (country === 'US') {
      if (r.stateAbbr) setUsState(r.stateAbbr);
    } else {
      const regionName = r.state || r.stateAbbr;
      if (regionName) setRegion(regionName);
    }
  });
  const stateOptions =
    usState && !US_STATES.some((s) => s.code === usState)
      ? [...US_STATES, { code: usState, name: usState }]
      : US_STATES;

  function goStep2() {
    setError(null);
    if (password.length < 8) {
      setError('Use a password with at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError("Those passwords don't match.");
      return;
    }
    setStep(2);
  }

  async function createVault() {
    setError(null);
    if (fullName.trim().length < 2) {
      setError('Add your full name so searches and requests can be filled in.');
      return;
    }
    setBusy(true);
    try {
      const address = {
        street: '',
        city: city.trim(),
        state: isUs ? usState : region.trim(),
        zip: zip.trim(),
      };
      const hasAddress = !!(address.city || address.state || address.zip);
      const profile: Profile = {
        fullName: fullName.trim(),
        aliases: [],
        dateOfBirth: '',
        emails: splitList(email),
        phones: [],
        addresses: hasAddress ? [address] : [],
        country: country.toUpperCase(),
        usState: isUs ? usState.toUpperCase() : '',
        updatedAt: '',
      };
      await api.createVault(password, profile);
      await onAuthed();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  }

  async function unlock() {
    setError(null);
    if (!password) {
      setError('Enter your password.');
      return;
    }
    setBusy(true);
    try {
      await api.unlockVault(password);
      await onAuthed();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  }

  async function eraseAndStartOver() {
    setResetting(true);
    setError(null);
    try {
      await api.resetAllData();
      onReset();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setResetting(false);
    }
  }

  const eyebrow =
    mode === 'locked'
      ? 'WELCOME BACK'
      : step === 1
        ? 'STEP 1 OF 2 · CREATE YOUR VAULT'
        : 'STEP 2 OF 2 · ABOUT YOU';
  const title =
    mode === 'locked'
      ? 'Unlock your vault.'
      : step === 1
        ? 'Start off the record.'
        : 'Who should we remove?';

  return (
    <div className="auth-shell">
      <section className="auth-art" aria-hidden="false">
        <div className="auth-brand">
          <LogoMark size={36} />
          <Wordmark className="auth-wordmark" />
        </div>

        <div className="auth-art-main">
          <div className="redacted-doc" aria-hidden="true">
            <div className="doc-head">
              <span>SUBJECT FILE</span>
              <span>REF 0417-A</span>
            </div>
            <div className="doc-row">
              <span className="doc-label">NAME</span>
              <span className="doc-redact" style={{ width: '54%' }} />
            </div>
            <div className="doc-row">
              <span className="doc-label">ADDRESS</span>
              <span className="doc-redact" style={{ width: '70%' }} />
            </div>
            <div className="doc-row">
              <span className="doc-label">PHONE</span>
              <span className="doc-redact doc-redact-accent" style={{ width: '38%' }} />
            </div>
            <div className="doc-row">
              <span className="doc-label">RELATIVES</span>
              <span className="doc-redact" style={{ width: '62%' }} />
            </div>
            <div className="doc-row">
              <span className="doc-label">STATUS</span>
              <span className="doc-status">LISTED ON 23 SITES</span>
            </div>
            <div className="doc-foot">PUBLIC RECORD COMPILATION · FOR SALE</div>
          </div>
          <h1 className="auth-headline">
            The internet remembers.{' '}
            <em>You don't have to.</em>
          </h1>
          <p className="auth-lead">
            Unlisted finds your profiles on data broker sites, prepares the opt-out and keeps track until
            you're removed — all from your own computer.
          </p>
        </div>

        <div className="auth-art-foot">
          <span>LOCAL-FIRST</span>
          <span>ENCRYPTED</span>
          <span>NO ACCOUNT</span>
          <span>190+ COUNTRIES</span>
        </div>
      </section>

      <section className="auth-panel">
        <div className="auth-card">
          <div className="eyebrow auth-eyebrow">{eyebrow}</div>
          <h2 className="auth-title">{title}</h2>

          {mode === 'locked' ? (
            <>
              <p className="auth-text">
                Your vault is encrypted on this computer. Enter your password to decrypt it and pick up where
                you left off.
              </p>
              <form
                className="form-stack"
                onSubmit={(e) => {
                  e.preventDefault();
                  void unlock();
                }}
              >
                <label className="field">
                  <span className="field-label">Vault password</span>
                  <div className="pw-wrap">
                    <input
                      className="input"
                      type={showPw ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Your password"
                      autoFocus
                      autoComplete="current-password"
                    />
                    <button
                      type="button"
                      className="pw-toggle"
                      onClick={() => setShowPw((v) => !v)}
                      aria-label={showPw ? 'Hide password' : 'Show password'}
                    >
                      {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </label>
                {error && (
                  <div className="form-error" role="alert">
                    {error}
                  </div>
                )}
                <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={busy}>
                  {busy ? <Spinner size={16} /> : <Lock size={16} />}
                  {busy ? 'Unlocking…' : 'Unlock vault'}
                </button>
              </form>

              <div className="auth-forgot">
                {!confirmReset ? (
                  <button type="button" className="btn-link" onClick={() => setConfirmReset(true)}>
                    Forgot your password?
                  </button>
                ) : (
                  <div className="callout callout-muted auth-reset">
                    <div>
                      <strong>The vault can't be recovered without your password.</strong>
                      <p>You can erase it and start over. Your tracked requests and history will be deleted too.</p>
                      <div className="action-row" style={{ marginTop: 10 }}>
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          onClick={() => void eraseAndStartOver()}
                          disabled={resetting}
                        >
                          {resetting ? <Spinner size={14} /> : null}
                          {resetting ? 'Erasing…' : 'Erase vault & start over'}
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => setConfirmReset(false)}
                          disabled={resetting}
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </>
          ) : step === 1 ? (
            <>
              <p className="auth-text">
                Choose a password for your encrypted vault. It never leaves this computer and can't be
                recovered — so keep it somewhere safe.
              </p>
              <form
                className="form-stack"
                onSubmit={(e) => {
                  e.preventDefault();
                  goStep2();
                }}
              >
                <label className="field">
                  <span className="field-label">Vault password</span>
                  <div className="pw-wrap">
                    <input
                      className="input"
                      type={showPw ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="At least 8 characters"
                      autoFocus
                      autoComplete="new-password"
                    />
                    <button
                      type="button"
                      className="pw-toggle"
                      onClick={() => setShowPw((v) => !v)}
                      aria-label={showPw ? 'Hide password' : 'Show password'}
                    >
                      {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                  <span className="field-hint">Use a phrase you'll remember — there is no reset email.</span>
                </label>
                <label className="field">
                  <span className="field-label">Confirm password</span>
                  <input
                    className="input"
                    type={showPw ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Type it again"
                    autoComplete="new-password"
                  />
                </label>
                {error && (
                  <div className="form-error" role="alert">
                    {error}
                  </div>
                )}
                <button type="submit" className="btn btn-primary btn-lg btn-block">
                  Continue <ArrowRight size={16} />
                </button>
              </form>
              <p className="auth-trust">
                <ShieldCheck size={14} /> Encrypted with Argon2id + AES-256-GCM on this device.
              </p>
            </>
          ) : (
            <>
              <p className="auth-text">
                Just enough to pre-fill searches and match listings. You can add emails, phone numbers and
                old addresses later in your Vault.
              </p>
              <form
                className="form-stack"
                onSubmit={(e) => {
                  e.preventDefault();
                  void createVault();
                }}
              >
                <div className="form-grid">
                  <label className="field field-span-2">
                    <span className="field-label">Full name</span>
                    <input
                      className="input"
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="e.g. Alex Morgan"
                      autoFocus
                      autoComplete="name"
                    />
                  </label>
                  <label className="field">
                    <span className="field-label">Country</span>
                    <select className="select" value={country} onChange={(e) => setCountry(e.target.value)}>
                      {COUNTRIES.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  {isUs ? (
                    <label className="field">
                      <span className="field-label">US state</span>
                      <select className="select" value={usState} onChange={(e) => setUsState(e.target.value)}>
                        <option value="">Select a state</option>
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
                        value={region}
                        onChange={(e) => setRegion(e.target.value)}
                        placeholder="e.g. Ontario, Bavaria"
                      />
                    </label>
                  )}
                  <label className="field">
                    <span className="field-label">City</span>
                    <input
                      className="input"
                      type="text"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="e.g. Oakland"
                    />
                  </label>
                  <label className="field">
                    <span className="field-label">ZIP / postcode</span>
                    <input
                      className="input"
                      type="text"
                      value={zip}
                      onChange={(e) => setZip(e.target.value)}
                      placeholder={isUs ? 'e.g. 94606' : 'e.g. postcode'}
                      autoComplete="postal-code"
                    />
                    <PostcodeHint status={zipStatus} result={zipResult} />
                    {zipStatus === 'idle' && (
                      <span className="field-hint">City and state fill in automatically.</span>
                    )}
                  </label>
                  <label className="field field-span-2">
                    <span className="field-label">
                      <Mail size={13} /> Email <span className="field-optional">(optional)</span>
                    </span>
                    <input
                      className="input"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="e.g. alex@example.com"
                      autoComplete="email"
                    />
                    <span className="field-hint">Used to match listings. Confirmations go to whatever inbox you choose.</span>
                  </label>
                </div>
                {error && (
                  <div className="form-error" role="alert">
                    {error}
                  </div>
                )}
                <div className="auth-actions">
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => {
                      setError(null);
                      setStep(1);
                    }}
                    disabled={busy}
                  >
                    <ArrowLeft size={15} /> Back
                  </button>
                  <button type="submit" className="btn btn-primary btn-lg" disabled={busy}>
                    {busy ? <Spinner size={16} /> : <ArrowRight size={16} />}
                    {busy ? 'Encrypting vault…' : 'Enter Unlisted'}
                  </button>
                </div>
              </form>
              <p className="auth-trust">
                <Lock size={14} /> Your details are encrypted and stored only on this computer.
              </p>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
