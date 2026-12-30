import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Link2,
  Mail,
  Radar,
  RefreshCw,
  Scale,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import { useApp } from '../state';
import {
  categoryLabel,
  difficultyLabel,
  formatDate,
  formatRelative,
  isDue,
  statusLabel,
} from '../lib/format';
import { sourceLabel } from '../lib/workspace';
import { Spinner, StatusPill } from './ui';
import type { ExposureDetail } from '../types';

function detailText(fields: { label: string; value: string }[]): string {
  return fields
    .map((f) => (f.value.includes('\n') ? `${f.label}:\n${f.value}` : `${f.label}: ${f.value}`))
    .join('\n');
}

function eventTone(kind: string): string {
  switch (kind) {
    case 'found':
      return 'accent';
    case 'submitted':
      return 'warn';
    case 'removed':
    case 'verified':
    case 'clear':
      return 'ok';
    case 'relisted':
    case 'still_listed':
      return 'accent';
    default:
      return 'neutral';
  }
}

export function ExposureDrawer({
  exposureId,
  onClose,
}: {
  exposureId: string | null;
  onClose: () => void;
}) {
  const { refresh, toast, openUrl, copy, brokers } = useApp();
  const [detail, setDetail] = useState<ExposureDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [showSubmitForm, setShowSubmitForm] = useState(false);
  const [refInput, setRefInput] = useState('');
  const [submitNote, setSubmitNote] = useState('');
  const [noteDraft, setNoteDraft] = useState('');
  const [noteDirty, setNoteDirty] = useState(false);
  const [verifyResult, setVerifyResult] = useState<{ outcome: string; message: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const noteDirtyRef = useRef(false);

  const load = useCallback(async (id: string, keepDraft: boolean) => {
    const d = await api.getExposureDetail(id);
    setDetail(d);
    if (!keepDraft) {
      setNoteDraft(d.exposure.note);
      noteDirtyRef.current = false;
      setNoteDirty(false);
    }
    return d;
  }, []);

  useEffect(() => {
    setDetail(null);
    setLoadError(null);
    setActionError(null);
    setVerifyResult(null);
    setShowSubmitForm(false);
    setConfirmDelete(false);
    setRefInput('');
    setSubmitNote('');
    setBusy(null);
    setNoteDirty(false);
    noteDirtyRef.current = false;
    if (!exposureId) return;
    let cancelled = false;
    setLoading(true);
    load(exposureId, false)
      .catch((e: unknown) => {
        if (!cancelled) setLoadError(e instanceof Error ? e.message : String(e));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [exposureId, load]);

  useEffect(() => {
    if (!exposureId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
    };
  }, [exposureId, onClose]);

  if (!exposureId) return null;

  const exposure = detail?.exposure ?? null;
  const kit = detail?.kit ?? null;
  const events = detail?.events ?? [];
  const broker = kit ? brokers.find((b) => b.id === kit.brokerId) ?? null : null;

  async function reloadAll(keepDraft = true) {
    if (!exposureId) return;
    await load(exposureId, keepDraft);
    await refresh();
  }

  async function runAction(kind: string, fn: () => Promise<void>, successMessage: string) {
    setBusy(kind);
    setActionError(null);
    try {
      await fn();
      await reloadAll(true);
      toast(successMessage, 'success');
    } catch (e) {
      setActionError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }

  async function handleMarkSubmitted() {
    if (!exposureId) return;
    setBusy('submitted');
    setActionError(null);
    try {
      await api.markSubmitted(exposureId, refInput.trim() || null, submitNote.trim() || null);
      await reloadAll(false);
      setShowSubmitForm(false);
      setRefInput('');
      setSubmitNote('');
      toast('Marked as submitted. Unlisted will remind you when to follow up.', 'success');
    } catch (e) {
      setActionError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }

  async function handleVerify() {
    if (!exposureId) return;
    setBusy('verify');
    setActionError(null);
    setVerifyResult(null);
    try {
      const res = await api.verifyExposure(exposureId);
      await reloadAll(true);
      setVerifyResult({ outcome: res.outcome, message: res.message });
      toast(res.message, res.outcome === 'clear' ? 'success' : 'info');
    } catch (e) {
      setActionError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }

  async function handleSaveNote() {
    if (!exposureId) return;
    setBusy('note');
    setActionError(null);
    try {
      await api.updateExposureNote(exposureId, noteDraft);
      noteDirtyRef.current = false;
      setNoteDirty(false);
      await reloadAll(true);
      toast('Note saved.', 'success');
    } catch (e) {
      setActionError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }

  async function handleDelete() {
    if (!exposureId) return;
    setBusy('delete');
    setActionError(null);
    try {
      await api.deleteExposure(exposureId);
      await refresh();
      toast('Entry removed from your list.', 'success');
      onClose();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : String(e));
      setBusy(null);
    }
  }

  function openMail(email: string, subject: string, body: string) {
    openUrl(`mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`);
  }

  const status = exposure?.status ?? 'exposed';
  const isActionable = status === 'exposed' || status === 'relisted';
  const isSubmitted = status === 'submitted';
  const isRemoved = status === 'removed';
  const followUpDue = exposure ? isDue(exposure.followUpAt) : false;
  const searchTarget = kit ? kit.searchUrl ?? kit.website : '';
  const detailsCopy = kit ? detailText(kit.profileFields) : '';

  return (
    <div
      className="overlay overlay-drawer"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside className="drawer" role="dialog" aria-modal="true" aria-label={kit ? `Removal kit for ${kit.brokerName}` : 'Exposure details'}>
        <div className="drawer-head">
          <div className="drawer-head-top">
            <span className="eyebrow">
              {kit ? `REMOVAL KIT · ${categoryLabel(kit.category).toUpperCase()}` : 'REMOVAL KIT'}
            </span>
            <div className="drawer-head-actions">
              {exposure?.profileUrl && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => openUrl(exposure.profileUrl as string)}
                >
                  <Link2 size={13} /> Listing
                </button>
              )}
              <button type="button" className="icon-btn" onClick={onClose} aria-label="Close removal kit">
                <X size={18} />
              </button>
            </div>
          </div>
          <h2 className="drawer-title">{kit?.brokerName ?? 'Loading…'}</h2>
          {exposure && kit && (
            <div className="drawer-status-row">
              <StatusPill status={exposure.status} />
              <span className="drawer-meta">Found {formatDate(exposure.foundAt)}</span>
              <span className="drawer-meta-dot">·</span>
              <span className="drawer-meta">
                {sourceLabel(exposure.source)}
                {exposure.source === 'auto' ? ` · ${exposure.confidence}% match` : ''}
              </span>
            </div>
          )}
        </div>

        <div className="drawer-body">
          {loading && (
            <div className="drawer-loading">
              <Spinner size={18} /> Preparing your removal kit…
            </div>
          )}
          {loadError && (
            <div className="form-error" role="alert">
              {loadError}
            </div>
          )}

          {exposure && kit && (
            <>
              {exposure.status === 'relisted' && (
                <div className="callout callout-accent">
                  <AlertTriangle size={17} />
                  <div>
                    <strong>This profile came back.</strong>
                    <p>It was removed before, but the broker has listed it again. File the same opt-out a second time and keep the new confirmation.</p>
                  </div>
                </div>
              )}

              {verifyResult && (
                <div className={`callout ${verifyResult.outcome === 'clear' ? 'callout-ok' : 'callout-warn'}`} role="status">
                  {verifyResult.outcome === 'clear' ? <CheckCircle2 size={17} /> : <Clock size={17} />}
                  <div>
                    <strong>Check result</strong>
                    <p>{verifyResult.message}</p>
                  </div>
                </div>
              )}

              {actionError && (
                <div className="form-error" role="alert">
                  {actionError}
                </div>
              )}

              {/* ------------------------------ actionable ------------------------------ */}
              {isActionable && (
                <section className="drawer-section">
                  <div className="section-heading">
                    <span className="eyebrow">HOW TO OPT OUT</span>
                    <span className="section-meta">
                      Usually {kit.avgDays} {kit.avgDays === 1 ? 'day' : 'days'} · {difficultyLabel(kit.difficulty)}
                    </span>
                  </div>
                  <ol className="kit-steps">
                    {kit.steps.map((step, i) => (
                      <li key={i}>
                        <span className="kit-step-num">{i + 1}</span>
                        <span className="kit-step-text">{step}</span>
                      </li>
                    ))}
                  </ol>

                  {kit.requirements.length > 0 && (
                    <div className="kit-req">
                      <span className="mini-label">HAVE READY</span>
                      <div className="req-chips">
                        {kit.requirements.map((r) => (
                          <span key={r} className="req-chip">
                            {r}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {kit.notes && <p className="kit-notes">{kit.notes}</p>}

                  <div className="action-row">
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => openUrl(kit.optOutUrl)}
                    >
                      <ExternalLink size={15} /> Open opt-out page
                    </button>
                    {kit.email && (
                      <>
                        <button
                          type="button"
                          className="btn btn-secondary"
                          onClick={() => openMail(kit.email as string, kit.emailSubject, kit.emailBody)}
                        >
                          <Mail size={15} /> Email request
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost"
                          onClick={() => copy(`${kit.emailSubject}\n\n${kit.emailBody}`, 'Email request')}
                        >
                          <Copy size={14} /> Copy email
                        </button>
                      </>
                    )}
                  </div>

                  {!showSubmitForm ? (
                    <div className="action-row">
                      <button
                        type="button"
                        className="btn btn-ink"
                        onClick={() => {
                          setShowSubmitForm(true);
                          setSubmitNote(exposure.note);
                        }}
                      >
                        <Check size={15} /> I've submitted it — mark as submitted
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost"
                        onClick={() => copy(detailsCopy, 'Your details')}
                      >
                        <Copy size={14} /> Copy my details
                      </button>
                    </div>
                  ) : (
                    <div className="inline-form">
                      <div className="inline-form-title">
                        <Check size={15} /> Mark as submitted
                      </div>
                      <p className="inline-form-text">
                        {kit.method === 'email'
                          ? 'Send the email first, then log it here so Unlisted can track the deadline.'
                          : 'Submit the form in your browser first. If the broker showed a confirmation number, add it below.'}
                      </p>
                      <label className="field">
                        <span className="field-label">
                          Confirmation reference <span className="field-optional">(optional)</span>
                        </span>
                        <input
                          className="input"
                          type="text"
                          placeholder="e.g. request number or ticket ID"
                          value={refInput}
                          onChange={(e) => setRefInput(e.target.value)}
                        />
                      </label>
                      <label className="field">
                        <span className="field-label">
                          Note <span className="field-optional">(optional)</span>
                        </span>
                        <input
                          className="input"
                          type="text"
                          placeholder="e.g. email used, or what they said"
                          value={submitNote}
                          onChange={(e) => setSubmitNote(e.target.value)}
                        />
                      </label>
                      <div className="action-row">
                        <button
                          type="button"
                          className="btn btn-primary"
                          onClick={() => void handleMarkSubmitted()}
                          disabled={busy !== null}
                        >
                          {busy === 'submitted' ? <Spinner size={15} /> : <Check size={15} />}
                          Confirm submission
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost"
                          onClick={() => setShowSubmitForm(false)}
                          disabled={busy === 'submitted'}
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </section>
              )}

              {/* ------------------------------ submitted ------------------------------ */}
              {isSubmitted && (
                <section className="drawer-section">
                  <div className="callout callout-warn">
                    <Clock size={17} />
                    <div>
                      <strong>
                        Request filed {formatDate(exposure.submittedAt)}
                        {exposure.confirmationRef ? ` · ref ${exposure.confirmationRef}` : ''}
                      </strong>
                      <p>
                        Follow up by <strong>{formatDate(exposure.followUpAt)}</strong>
                        {followUpDue ? ' — it is due now.' : `. ${kit.brokerName} usually takes about ${kit.avgDays} ${kit.avgDays === 1 ? 'day' : 'days'}.`}
                      </p>
                      {kit.legalDeadline && (
                        <p className="callout-sub">
                          Legal deadline: {formatDate(kit.legalDeadline)} ({kit.deadlineDays} days under {kit.jurisdictionCode})
                        </p>
                      )}
                    </div>
                  </div>

                  {exposure.note && <p className="drawer-note-line">Note: {exposure.note}</p>}

                  <div className="action-row">
                    {broker?.autoScan ? (
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => void handleVerify()}
                        disabled={busy !== null}
                      >
                        {busy === 'verify' ? <Spinner size={15} /> : <Radar size={15} />}
                        Verify now
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => openUrl(searchTarget)}
                      >
                        <ExternalLink size={15} /> Check in browser
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => void runAction('removed', async () => {
                        if (!exposureId) return;
                        await api.markRemoved(exposureId);
                      }, 'Removal confirmed.')}
                      disabled={busy !== null}
                    >
                      {busy === 'removed' ? <Spinner size={15} /> : <Check size={15} />}
                      Mark as removed
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={() => void runAction('relisted', async () => {
                        if (!exposureId) return;
                        await api.markRelisted(exposureId);
                      }, 'Marked as re-listed. The removal kit is ready again.')}
                      disabled={busy !== null}
                    >
                      {busy === 'relisted' ? <Spinner size={15} /> : <RefreshCw size={14} />}
                      It came back
                    </button>
                  </div>
                  {!broker?.autoScan && (
                    <p className="drawer-hint">
                      {kit.brokerName} blocks automated checks. Open the search page in your browser: if your
                      profile is gone, mark it removed. If it is still there after the follow-up date, send
                      the follow-up email below.
                    </p>
                  )}
                </section>
              )}

              {/* ------------------------------ removed ------------------------------ */}
              {isRemoved && (
                <section className="drawer-section">
                  <div className="callout callout-ok">
                    <CheckCircle2 size={17} />
                    <div>
                      <strong>Removed {formatDate(exposure.resolvedAt)}</strong>
                      <p>
                        This profile was confirmed removed{exposure.confirmationRef ? ` (ref ${exposure.confirmationRef})` : ''}. Brokers refresh
                        their data, so check again in a few months — it can come back.
                      </p>
                    </div>
                  </div>
                  {exposure.note && <p className="drawer-note-line">Note: {exposure.note}</p>}
                  <div className="action-row">
                    {broker?.autoScan ? (
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => void handleVerify()}
                        disabled={busy !== null}
                      >
                        {busy === 'verify' ? <Spinner size={15} /> : <Radar size={15} />}
                        Verify still clear
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => openUrl(searchTarget)}
                      >
                        <ExternalLink size={15} /> Check in browser
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => void runAction('relisted', async () => {
                        if (!exposureId) return;
                        await api.markRelisted(exposureId);
                      }, 'Marked as re-listed. The removal kit is ready again.')}
                      disabled={busy !== null}
                    >
                      {busy === 'relisted' ? <Spinner size={15} /> : <RefreshCw size={14} />}
                      It's back — file again
                    </button>
                  </div>
                </section>
              )}

              {/* ------------------------------ legal basis ------------------------------ */}
              <section className="legal-box">
                <div className="legal-box-head">
                  <span className="eyebrow">
                    <Scale size={13} /> YOUR RIGHT · {kit.jurisdictionCode}
                  </span>
                  <span className="legal-deadline">{kit.deadlineDays}-day deadline</span>
                </div>
                <p className="legal-law">{kit.legalBasis}</p>
                <p className="legal-summary">{kit.legalSummary}</p>
                <p className="legal-citation">{kit.legalCitation}</p>
                <p className="legal-authority">
                  If they ignore you: complain to <strong>{kit.authority}</strong>
                  {kit.authorityUrl ? (
                    <button type="button" className="btn-link legal-link" onClick={() => openUrl(kit.authorityUrl)}>
                      {kit.authorityUrl.replace(/^https?:\/\//, '').replace(/\/$/, '')} <ArrowUpRight size={12} />
                    </button>
                  ) : null}
                </p>
              </section>

              {/* ------------------------------ email request ------------------------------ */}
              <details className="disclosure" open={isActionable}>
                <summary>
                  <span>
                    {isSubmitted || isRemoved ? 'Deletion request email (reference copy)' : 'Deletion request email'}
                  </span>
                  <span className="disclosure-hint">
                    {kit.email ? `Send to ${kit.email}` : 'Use with the broker’s privacy contact'}
                  </span>
                </summary>
                <div className="disclosure-body">
                  <div className="email-block">
                    <div className="email-subject">
                      <span className="mini-label">SUBJECT</span>
                      <span>{kit.emailSubject}</span>
                    </div>
                    <pre className="email-preview">{kit.emailBody}</pre>
                  </div>
                  <div className="action-row">
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => copy(`${kit.emailSubject}\n\n${kit.emailBody}`, 'Email request')}
                    >
                      <Copy size={14} /> Copy email request
                    </button>
                    {kit.email && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => openMail(kit.email as string, kit.emailSubject, kit.emailBody)}
                      >
                        <Mail size={14} /> Open in email app
                      </button>
                    )}
                    {(isSubmitted || isRemoved) && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => copy(`${kit.escalationSubject}\n\n${kit.escalationBody}`, 'Follow-up email')}
                      >
                        <Copy size={14} /> Copy follow-up email
                      </button>
                    )}
                  </div>
                  {(isSubmitted || isRemoved) && (
                    <details className="disclosure disclosure-nested">
                      <summary>
                        <span>Follow-up email — if they miss the deadline</span>
                      </summary>
                      <div className="disclosure-body">
                        <pre className="email-preview">{kit.escalationBody}</pre>
                      </div>
                    </details>
                  )}
                </div>
              </details>

              {/* ------------------------------ details for forms ------------------------------ */}
              <details className="disclosure">
                <summary>
                  <span>Your details for opt-out forms</span>
                  <span className="disclosure-hint">Copy & paste</span>
                </summary>
                <div className="disclosure-body">
                  <dl className="detail-list">
                    {kit.profileFields.map((f) => (
                      <div key={f.label} className="detail-row">
                        <dt>{f.label}</dt>
                        <dd>{f.value}</dd>
                      </div>
                    ))}
                  </dl>
                  <div className="action-row">
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => copy(detailsCopy, 'Your details')}
                    >
                      <Copy size={14} /> Copy all details
                    </button>
                  </div>
                  <p className="drawer-hint">
                    Only give a broker what it asks for. You never need to upload ID to a people-search opt-out.
                  </p>
                </div>
              </details>

              {/* ------------------------------ notes ------------------------------ */}
              <section className="drawer-section drawer-notes">
                <div className="section-heading">
                  <span className="eyebrow">YOUR NOTES</span>
                  {noteDirty && <span className="section-meta">Unsaved changes</span>}
                </div>
                <textarea
                  className="textarea"
                  rows={3}
                  placeholder="Email used, what the broker said, confirmation details…"
                  value={noteDraft}
                  onChange={(e) => {
                    setNoteDraft(e.target.value);
                    noteDirtyRef.current = true;
                    setNoteDirty(true);
                  }}
                  aria-label="Notes about this exposure"
                />
                {noteDirty && (
                  <div className="action-row">
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => void handleSaveNote()}
                      disabled={busy !== null}
                    >
                      {busy === 'note' ? <Spinner size={14} /> : <Check size={14} />}
                      Save note
                    </button>
                  </div>
                )}
              </section>

              {/* ------------------------------ history ------------------------------ */}
              <section className="drawer-section">
                <div className="section-heading">
                  <span className="eyebrow">HISTORY</span>
                </div>
                {events.length === 0 ? (
                  <p className="drawer-hint">No history recorded yet.</p>
                ) : (
                  <ol className="timeline">
                    {events.map((ev) => (
                      <li key={ev.id} className={`timeline-item timeline-${eventTone(ev.kind)}`}>
                        <span className="timeline-dot" aria-hidden="true" />
                        <div className="timeline-content">
                          <p className="timeline-message">{ev.message}</p>
                          <span className="timeline-time" title={formatDate(ev.ts, true)}>
                            {formatRelative(ev.ts)} · {formatDate(ev.ts)}
                          </span>
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
              </section>

              {/* ------------------------------ danger ------------------------------ */}
              <section className="drawer-danger">
                {!confirmDelete ? (
                  <button type="button" className="btn-link danger-link" onClick={() => setConfirmDelete(true)}>
                    Not your profile? Remove this entry from your list
                  </button>
                ) : (
                  <div className="callout callout-muted">
                    <div>
                      <strong>Remove this entry?</strong>
                      <p>This only removes it from Unlisted. It does not delete the listing on {kit.brokerName}.</p>
                      <div className="action-row" style={{ marginTop: 10 }}>
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          onClick={() => void handleDelete()}
                          disabled={busy !== null}
                        >
                          {busy === 'delete' ? <Spinner size={14} /> : <Trash2 size={14} />}
                          Remove entry
                        </button>
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfirmDelete(false)}>
                          Keep it
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      </aside>
    </div>
  );
}
