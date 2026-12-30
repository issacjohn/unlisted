import { useEffect, useState } from 'react';
import { ArrowUpRight, Check, Copy, ExternalLink, Link2, Search } from 'lucide-react';
import { Modal } from './Modal';
import { Spinner } from './ui';
import { api } from '../lib/api';
import { useApp } from '../state';
import { categoryLabel, difficultyLabel, domainOf } from '../lib/format';

export function GuidedSearchModal({
  brokerId,
  onClose,
}: {
  brokerId: string | null;
  onClose: () => void;
}) {
  const {
    brokers,
    exposures,
    openExposure,
    openUrl,
    copy,
    refresh,
    toast,
    openHow,
  } = useApp();
  const broker = brokers.find((b) => b.id === brokerId) ?? null;
  const existing = broker ? exposures.find((e) => e.brokerId === broker.id) ?? null : null;

  const [searchUrl, setSearchUrl] = useState<string | null>(null);
  const [urlError, setUrlError] = useState<string | null>(null);
  const [loadingUrl, setLoadingUrl] = useState(false);
  const [listingUrl, setListingUrl] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<'log' | 'clear' | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setSearchUrl(null);
    setUrlError(null);
    setListingUrl('');
    setNote('');
    setError(null);
    setBusy(null);
    if (!brokerId) return;
    let cancelled = false;
    setLoadingUrl(true);
    api
      .buildSearchUrl(brokerId)
      .then((url) => {
        if (!cancelled) setSearchUrl(url);
      })
      .catch((e: unknown) => {
        if (!cancelled) setUrlError(e instanceof Error ? e.message : String(e));
      })
      .finally(() => {
        if (!cancelled) setLoadingUrl(false);
      });
    return () => {
      cancelled = true;
    };
  }, [brokerId]);

  if (!broker) return null;

  const openTarget = searchUrl ?? broker.website;
  const openLabel = searchUrl ? 'Open pre-filled search' : `Open ${domainOf(broker.website)}`;

  async function handleLog() {
    if (!broker) return;
    setBusy('log');
    setError(null);
    try {
      const created = await api.logExposure({
        brokerId: broker.id,
        profileUrl: listingUrl.trim() || null,
        note: note.trim() || null,
        matchedFields: ['You confirmed this profile'],
        confidence: 100,
        source: 'guided',
      });
      await refresh();
      toast(`Logged on ${broker.name}. The removal kit is ready.`, 'success');
      onClose();
      openExposure(created.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }

  async function handleClear() {
    if (!broker) return;
    setBusy('clear');
    setError(null);
    try {
      await api.markNotListed(broker.id);
      await refresh();
      toast(`Marked ${broker.name} as clear.`, 'success');
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(null);
    }
  }

  return (
    <Modal open={!!brokerId} onClose={onClose} eyebrow={`GUIDED CHECK · ${categoryLabel(broker.category).toUpperCase()}`} title={broker.name}>
      {existing ? (
        <div className="callout callout-warn guided-existing">
          <div>
            <strong>You already track a listing here.</strong>
            <p>{existing.status === 'removed' ? 'It is marked removed — if you find it again, re-open it from the kit.' : 'Open the removal kit to continue where you left off.'}</p>
          </div>
          <button
            type="button"
            className="btn btn-ink btn-sm"
            onClick={() => {
              onClose();
              openExposure(existing.id);
            }}
          >
            Open removal kit <ArrowUpRight size={14} />
          </button>
        </div>
      ) : null}

      <div className="guided-step">
        <div className="guided-step-head">
          <span className="guided-step-num">1</span>
          <div>
            <h3>Search for yourself</h3>
            <p>
              {searchUrl
                ? `We'll open ${broker.name}'s search page in your browser with your name and location filled in. Find the profile that is really you and copy its link.`
                : `Open ${broker.name}'s website in your browser and search for your name. Find the profile that is really you and copy its link.`}
            </p>
          </div>
        </div>
        {loadingUrl && (
          <div className="inline-hint">
            <Spinner size={14} /> Preparing your search link…
          </div>
        )}
        {urlError && <div className="callout callout-muted">{urlError}</div>}
        <div className="action-row">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => openUrl(openTarget)}
            disabled={loadingUrl}
          >
            <ExternalLink size={15} /> {openLabel}
          </button>
          {searchUrl && (
            <button type="button" className="btn btn-ghost" onClick={() => copy(searchUrl, 'Search link')}>
              <Copy size={14} /> Copy link
            </button>
          )}
        </div>
        {broker.requirements.length > 0 && (
          <div className="guided-req">
            <span className="mini-label">WHAT THEY'LL ASK FOR</span>
            <ul className="req-list">
              {broker.requirements.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          </div>
        )}
        {broker.notes && <p className="guided-notes">{broker.notes}</p>}
        <p className="guided-meta">
          Usually takes about {broker.avgDays} {broker.avgDays === 1 ? 'day' : 'days'} after filing · {difficultyLabel(broker.difficulty)}
        </p>
      </div>

      <div className="guided-step">
        <div className="guided-step-head">
          <span className="guided-step-num">2</span>
          <div>
            <h3>Did you find a profile?</h3>
            <p>
              If you found a listing, log it and Unlisted builds the removal kit. If you're not listed, mark
              it clear so your dashboard stays accurate.
            </p>
          </div>
        </div>

        <label className="field">
          <span className="field-label">
            <Link2 size={13} /> Profile link <span className="field-optional">(optional, speeds up removal)</span>
          </span>
          <input
            className="input"
            type="url"
            inputMode="url"
            placeholder={`https://${domainOf(broker.website)}/...`}
            value={listingUrl}
            onChange={(e) => setListingUrl(e.target.value)}
          />
        </label>
        <label className="field">
          <span className="field-label">
            Note <span className="field-optional">(optional)</span>
          </span>
          <input
            className="input"
            type="text"
            placeholder="e.g. listing shows my old address"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </label>

        {error && (
          <div className="form-error" role="alert">
            {error}
          </div>
        )}

        <div className="action-row guided-actions">
          <button type="button" className="btn btn-ink" onClick={() => void handleLog()} disabled={busy !== null}>
            {busy === 'log' ? <Spinner size={15} /> : <Search size={15} />}
            I found a listing — log it
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => void handleClear()} disabled={busy !== null}>
            {busy === 'clear' ? <Spinner size={15} /> : <Check size={15} />}
            Not listed — mark clear
          </button>
        </div>
      </div>

      <div className="modal-foot-row">
        <span className="how-legal">Nothing is submitted for you. You stay in control of every request.</span>
        <button type="button" className="btn btn-ghost btn-sm" onClick={openHow}>
          How opt-out works
        </button>
      </div>
    </Modal>
  );
}
