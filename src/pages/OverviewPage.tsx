import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  ChevronRight,
  Radar,
  Scale,
} from 'lucide-react';
import { useApp } from '../state';
import { CategoryMark, Spinner, StatusPill } from '../components/ui';
import {
  formatDate,
  formatRelative,
  formatShortDate,
  greeting,
  isDue,
  pluralize,
  todayEyebrow,
} from '../lib/format';
import { sortExposures, sourceLabel } from '../lib/workspace';
import type { Exposure } from '../types';

function scoreTone(label: string, score: number): string {
  if (label === 'Unscanned') return 'neutral';
  if (score >= 90) return 'ok';
  if (score >= 75) return 'info';
  if (score >= 50) return 'warn';
  return 'accent';
}

function exposureMeta(e: Exposure): string {
  switch (e.status) {
    case 'submitted':
      return `Filed ${formatDate(e.submittedAt)} · follow up ${formatShortDate(e.followUpAt)}`;
    case 'removed':
      return `Removed ${formatDate(e.resolvedAt)}${e.confirmationRef ? ` · ref ${e.confirmationRef}` : ''}`;
    case 'relisted':
      return `Re-listed ${formatRelative(e.updatedAt)} · file the opt-out again`;
    default:
      return `Found ${formatRelative(e.foundAt)} · matched ${e.matchedFields.slice(0, 2).join(', ') || sourceLabel(e.source)}`;
  }
}

export function OverviewPage() {
  const {
    dashboard,
    exposures,
    brokers,
    navigate,
    openExposure,
    openHow,
    runAutoScan,
    scanning,
  } = useApp();

  const j = dashboard.jurisdiction;
  const action = dashboard.nextAction;
  const tone = scoreTone(dashboard.scoreLabel, dashboard.score);
  const ordered = sortExposures(exposures).slice(0, 5);
  const total = dashboard.exposed + dashboard.relisted + dashboard.submitted + dashboard.removed;
  const pct = (n: number) => (total > 0 ? `${(n / total) * 100}%` : '0%');
  const brokerName = (id: string) => brokers.find((b) => b.id === id)?.name ?? id;
  const events = dashboard.recentEvents.slice(0, 6);

  function handleNext() {
    if (action.exposureId) {
      openExposure(action.exposureId);
      return;
    }
    if (action.target === 'scan') {
      void runAutoScan();
      return;
    }
    if (action.target === 'exposures' || action.target === 'brokers' || action.target === 'vault' || action.target === 'settings') {
      navigate(action.target);
    }
  }

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <div className="eyebrow">{todayEyebrow()} · OVERVIEW</div>
          <h1 className="page-title">
            {greeting()}, <em>{dashboard.firstName || 'there'}.</em>
          </h1>
          <p className="lede">
            Your listings, requests and deadlines in one place.{' '}
            {dashboard.lastScanAt
              ? `Last automatic scan ${formatRelative(dashboard.lastScanAt)}.`
              : 'Run your first scan to see where you stand.'}
          </p>
        </div>
        <div className="page-head-actions">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => void runAutoScan()}
            disabled={scanning}
          >
            {scanning ? <Spinner size={15} /> : <Radar size={15} />}
            {scanning ? 'Scanning…' : 'Run auto-scan'}
          </button>
        </div>
      </header>

      <section className="hero-grid">
        <article className="card posture-card">
          <div className="posture-head">
            <span className="eyebrow">PRIVACY POSTURE</span>
            <span className="jurisdiction-tag" title={j.law}>
              <Scale size={13} /> {j.shortLaw} · {j.countryName}
            </span>
          </div>
          <div className="posture-main">
            <div className="score-block">
              <div className="score-number" aria-label={`Privacy score ${dashboard.score} out of 100`}>
                {dashboard.score}
              </div>
              <div className="score-caption">
                <span className={`score-badge tone-${tone}`}>{dashboard.scoreLabel}</span>
                <span className="score-outof">out of 100</span>
              </div>
            </div>
            <div className="posture-side">
              <p className="score-note">{dashboard.scoreNote}</p>
              <div
                className="meter"
                role="img"
                aria-label={`${dashboard.exposed + dashboard.relisted} need action, ${dashboard.submitted} in progress, ${dashboard.removed} removed`}
              >
                {total === 0 ? (
                  <span className="meter-empty" />
                ) : (
                  <>
                    {(dashboard.exposed + dashboard.relisted) > 0 && (
                      <span className="meter-seg meter-accent" style={{ width: pct(dashboard.exposed + dashboard.relisted) }} />
                    )}
                    {dashboard.submitted > 0 && (
                      <span className="meter-seg meter-warn" style={{ width: pct(dashboard.submitted) }} />
                    )}
                    {dashboard.removed > 0 && (
                      <span className="meter-seg meter-ok" style={{ width: pct(dashboard.removed) }} />
                    )}
                  </>
                )}
              </div>
              <div className="legend">
                <span className="legend-item">
                  <i className="dot dot-accent" /> Needs action <strong>{dashboard.exposed + dashboard.relisted}</strong>
                </span>
                <span className="legend-item">
                  <i className="dot dot-warn" /> In progress <strong>{dashboard.submitted}</strong>
                </span>
                <span className="legend-item">
                  <i className="dot dot-ok" /> Removed <strong>{dashboard.removed}</strong>
                </span>
              </div>
            </div>
          </div>
          <p className="posture-foot">
            {dashboard.recommendedTotal} brokers recommended for {j.countryName} · {dashboard.brokersTotal} in the
            registry · your score rises as removals are confirmed.
          </p>
        </article>

        <article className="next-card">
          <div className="next-eyebrow">
            <span className="next-eyebrow-dot" /> NEXT BEST STEP
          </div>
          <h2 className="next-title">{action.title}</h2>
          <p className="next-body">{action.body}</p>
          <div className="next-foot">
            <button type="button" className="btn btn-primary" onClick={handleNext}>
              {action.cta} <ArrowRight size={15} />
            </button>
            <span className="next-hint">One step at a time — Unlisted remembers the rest.</span>
          </div>
        </article>
      </section>

      <section className="stat-strip" aria-label="At a glance">
        <div className="stat">
          <div className={`stat-value ${dashboard.totalExposures > 0 ? 'stat-accent' : ''}`}>
            {dashboard.totalExposures}
          </div>
          <div className="stat-label">Listings found</div>
          <div className="stat-sub">
            {dashboard.totalExposures === 0 ? 'Nothing tracked yet' : `across ${pluralize(new Set(exposures.map((e) => e.brokerId)).size, 'broker')}`}
          </div>
        </div>
        <div className="stat">
          <div className="stat-value">{dashboard.submitted}</div>
          <div className="stat-label">Requests in progress</div>
          <div className="stat-sub">
            {dashboard.dueFollowups > 0 ? `${dashboard.dueFollowups} follow-up due` : 'follow-up dates tracked'}
          </div>
        </div>
        <div className="stat">
          <div className={`stat-value ${dashboard.removed > 0 ? 'stat-ok' : ''}`}>{dashboard.removed}</div>
          <div className="stat-label">Confirmed removed</div>
          <div className="stat-sub">{dashboard.removed > 0 ? 'keep checking for re-listings' : 'removals will appear here'}</div>
        </div>
        <div className="stat">
          <div className="stat-value">
            {dashboard.brokersChecked}
            <span className="stat-value-sub"> / {dashboard.recommendedTotal}</span>
          </div>
          <div className="stat-label">Brokers checked</div>
          <div className="stat-sub">of those recommended for {j.code}</div>
        </div>
      </section>

      <section className="overview-grid">
        <article className="card list-card">
          <div className="card-head">
            <div>
              <h2 className="card-title">Your removals</h2>
              <p className="card-sub">What needs attention first, then what's in flight.</p>
            </div>
            <button type="button" className="btn-link card-link" onClick={() => navigate('exposures')}>
              View all ({exposures.length}) <ChevronRight size={14} />
            </button>
          </div>

          {ordered.length === 0 ? (
            <div className="mini-empty">
              <p className="mini-empty-title">No listings tracked yet.</p>
              <p className="mini-empty-text">
                Run an automatic scan, or open Find me to check the brokers we can't scan for you.
              </p>
              <div className="action-row" style={{ justifyContent: 'center' }}>
                <button type="button" className="btn btn-primary btn-sm" onClick={() => void runAutoScan()} disabled={scanning}>
                  {scanning ? <Spinner size={14} /> : <Radar size={14} />} Run auto-scan
                </button>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => navigate('brokers')}>
                  Open Find me
                </button>
              </div>
            </div>
          ) : (
            <div className="exposure-list">
              {ordered.map((e) => {
                const broker = brokers.find((b) => b.id === e.brokerId);
                return (
                  <button
                    key={e.id}
                    type="button"
                    className="exposure-row-btn"
                    onClick={() => openExposure(e.id)}
                  >
                    <CategoryMark category={broker?.category ?? 'people-search'} />
                    <span className="exposure-row-main">
                      <span className="exposure-row-title">{broker?.name ?? brokerName(e.brokerId)}</span>
                      <span className="exposure-row-meta">{exposureMeta(e)}</span>
                    </span>
                    <StatusPill status={e.status} />
                    <ChevronRight size={16} className="exposure-row-chevron" />
                  </button>
                );
              })}
            </div>
          )}
        </article>

        <article className="card activity-card">
          <div className="card-head">
            <div>
              <h2 className="card-title">Recent activity</h2>
              <p className="card-sub">A running record of everything Unlisted did and you confirmed.</p>
            </div>
          </div>
          {events.length === 0 ? (
            <p className="mini-empty-text" style={{ marginTop: 12 }}>
              Nothing yet. Scans, submissions and removals will show up here.
            </p>
          ) : (
            <ol className="timeline timeline-compact">
              {events.map((ev) => (
                <li key={ev.id} className={`timeline-item timeline-${ev.kind}`}>
                  <span className="timeline-dot" aria-hidden="true" />
                  <div className="timeline-content">
                    <p className="timeline-message">{ev.message}</p>
                    <span className="timeline-time">{formatRelative(ev.ts)}</span>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </article>
      </section>

      <section className="method-strip">
        <div className="method-head">
          <div>
            <span className="eyebrow">THE METHOD</span>
            <h2 className="method-title">How Unlisted opts you out</h2>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={openHow}>
            <BookOpen size={14} /> Read the full method
          </button>
        </div>
        <div className="method-grid">
          <div className="method-step">
            <span className="method-num">01</span>
            <h3>Find</h3>
            <p>Auto-scan the sites that allow it, or pre-fill a search in your browser for the rest.</p>
          </div>
          <div className="method-step">
            <span className="method-num">02</span>
            <h3>File</h3>
            <p>Open the removal kit: exact opt-out page, what they ask for, and a law-cited deletion email.</p>
          </div>
          <div className="method-step">
            <span className="method-num">03</span>
            <h3>Track</h3>
            <p>Unlisted records the submission, sets a follow-up date and tracks the legal deadline.</p>
          </div>
          <div className="method-step">
            <span className="method-num">04</span>
            <h3>Verify</h3>
            <p>Re-check later, confirm the removal, and re-file in one click if the listing comes back.</p>
          </div>
        </div>
        <button type="button" className="btn-link method-help" onClick={openHow}>
          Why does it work? Your rights under {j.shortLaw} <ArrowUpRight size={13} />
        </button>
      </section>
    </div>
  );
}
