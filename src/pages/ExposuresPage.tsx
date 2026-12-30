import { useMemo, useState } from 'react';
import {
  ChevronRight,
  Copy,
  Plus,
  Radar,
  Search,
} from 'lucide-react';
import { api } from '../lib/api';
import { useApp } from '../state';
import { CategoryMark, Spinner, StatusPill } from '../components/ui';
import { formatDate, formatRelative, isDue } from '../lib/format';
import { sortExposures, sourceLabel } from '../lib/workspace';
import type { Exposure } from '../types';

type FilterKey = 'all' | 'action' | 'submitted' | 'removed';

const FILTERS: { key: FilterKey; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'action', label: 'Needs action' },
  { key: 'submitted', label: 'In progress' },
  { key: 'removed', label: 'Removed' },
];

function matchesFilter(e: Exposure, filter: FilterKey): boolean {
  if (filter === 'all') return true;
  if (filter === 'action') return e.status === 'exposed' || e.status === 'relisted';
  if (filter === 'submitted') return e.status === 'submitted';
  return e.status === 'removed';
}

export function ExposuresPage() {
  const {
    exposures,
    brokers,
    openExposure,
    openLog,
    navigate,
    runAutoScan,
    scanning,
    copy,
    toast,
  } = useApp();
  const [filter, setFilter] = useState<FilterKey>('all');
  const [copying, setCopying] = useState(false);

  const counts = useMemo(() => {
    const c: Record<FilterKey, number> = { all: exposures.length, action: 0, submitted: 0, removed: 0 };
    for (const e of exposures) {
      if (e.status === 'exposed' || e.status === 'relisted') c.action += 1;
      else if (e.status === 'submitted') c.submitted += 1;
      else if (e.status === 'removed') c.removed += 1;
    }
    return c;
  }, [exposures]);

  const rows = useMemo(
    () => sortExposures(exposures).filter((e) => matchesFilter(e, filter)),
    [exposures, filter],
  );

  async function handleCopyReport() {
    setCopying(true);
    try {
      const csv = await api.exposureReportCsv();
      copy(csv, 'Report');
      toast('Spreadsheet copied as CSV.', 'success');
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), 'error');
    } finally {
      setCopying(false);
    }
  }

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <div className="eyebrow">
            EXPOSURES · {exposures.length} TRACKED · {counts.action} TO FILE
          </div>
          <h1 className="page-title">
            Your exposure <em>list.</em>
          </h1>
          <p className="lede">
            Every profile Unlisted found — or you logged — with its removal status. Open any row for the
            step-by-step opt-out kit, the law-cited deletion email and its history.
          </p>
        </div>
        <div className="page-head-actions">
          {exposures.length > 0 && (
            <button type="button" className="btn btn-ghost" onClick={() => void handleCopyReport()} disabled={copying}>
              {copying ? <Spinner size={14} /> : <Copy size={14} />} Copy report
            </button>
          )}
          <button type="button" className="btn btn-secondary" onClick={() => openLog()}>
            <Plus size={15} /> Add a listing
          </button>
        </div>
      </header>

      {exposures.length === 0 ? (
        <div className="card empty-state empty-state-lg">
          <div className="empty-mark">
            <Search size={22} />
          </div>
          <h2 className="empty-title">Nothing on the record yet.</h2>
          <p className="empty-text">
            Once a scan finds your profile — or you log a listing from a guided check — it shows up here with
            a removal kit. Start with an automatic scan or browse the broker registry.
          </p>
          <div className="action-row" style={{ justifyContent: 'center' }}>
            <button type="button" className="btn btn-primary" onClick={() => void runAutoScan()} disabled={scanning}>
              {scanning ? <Spinner size={15} /> : <Radar size={15} />} {scanning ? 'Scanning…' : 'Run auto-scan'}
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => navigate('brokers')}>
              Find me
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="filter-chips" role="group" aria-label="Filter exposures">
            {FILTERS.map((f) => (
              <button
                key={f.key}
                type="button"
                className={`chip ${filter === f.key ? 'active' : ''}`}
                onClick={() => setFilter(f.key)}
              >
                {f.label} <span className="chip-count">{counts[f.key]}</span>
              </button>
            ))}
          </div>

          <div className="card exposure-table-card">
            {rows.length === 0 ? (
              <div className="mini-empty">
                <p className="mini-empty-title">Nothing in this view.</p>
                <p className="mini-empty-text">Try another filter to see the rest of your list.</p>
              </div>
            ) : (
              <>
                <div className="exposure-table-head" aria-hidden="true">
                  <span>Broker</span>
                  <span>Matched info</span>
                  <span>Status</span>
                  <span>Found</span>
                  <span>Follow-up</span>
                  <span />
                </div>
                {rows.map((e) => {
                  const broker = brokers.find((b) => b.id === e.brokerId);
                  const due = e.status === 'submitted' && isDue(e.followUpAt);
                  return (
                    <button
                      key={e.id}
                      type="button"
                      className="exposure-table-row"
                      onClick={() => openExposure(e.id)}
                    >
                      <span className="cell-broker">
                        <CategoryMark category={broker?.category ?? 'people-search'} size="sm" />
                        <span className="cell-broker-text">
                          <span className="cell-broker-name">{broker?.name ?? e.brokerId}</span>
                          <span className="cell-broker-sub">
                            {sourceLabel(e.source)}
                            {e.profileUrl ? ` · ${e.profileUrl.replace(/^https?:\/\/(www\.)?/, '').split('/')[0]}` : ''}
                          </span>
                        </span>
                      </span>
                      <span className="cell-matched">
                        {e.matchedFields.slice(0, 2).map((m) => (
                          <span key={m} className="match-chip">
                            {m}
                          </span>
                        ))}
                        {e.matchedFields.length > 2 && (
                          <span className="match-more">+{e.matchedFields.length - 2}</span>
                        )}
                      </span>
                      <span className="cell-status">
                        <StatusPill status={e.status} />
                        {e.status === 'removed' && e.resolvedAt && (
                          <span className="cell-status-sub">Removed {formatRelative(e.resolvedAt)}</span>
                        )}
                      </span>
                      <span className="cell-date">
                        {formatDate(e.foundAt)}
                        <span className="cell-date-sub">{formatRelative(e.foundAt) !== formatDate(e.foundAt) ? formatRelative(e.foundAt) : 'Found'}</span>
                      </span>
                      <span className="cell-followup">
                        {e.status === 'submitted' ? (
                          <>
                            <span className={due ? 'due-now' : ''}>{formatDate(e.followUpAt)}</span>
                            <span className="cell-date-sub">{due ? 'Follow up now' : 'Follow-up'}</span>
                          </>
                        ) : e.status === 'removed' ? (
                          <>
                            <span>{e.resolvedAt ? formatDate(e.resolvedAt) : '-'}</span>
                            <span className="cell-date-sub">Resolved</span>
                          </>
                        ) : (
                          <span className="cell-dash">-</span>
                        )}
                      </span>
                      <span className="cell-chevron">
                        <ChevronRight size={17} />
                      </span>
                    </button>
                  );
                })}
              </>
            )}
          </div>
          <p className="table-footnote">
            Removal requests are submitted by you on each broker's own page — Unlisted prepares everything
            and keeps the dates. <strong>Copy report</strong> gives you a CSV for your records.
          </p>
        </>
      )}
    </div>
  );
}
