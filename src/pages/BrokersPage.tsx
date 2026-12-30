import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  ExternalLink,
  Info,
  Plus,
  Radar,
  Search,
  Zap,
} from 'lucide-react';
import { useApp } from '../state';
import { CategoryMark, Spinner, StatusPill } from '../components/ui';
import {
  categoryLabel,
  difficultyLabel,
  pluralize,
  regionLabel,
} from '../lib/format';
import {
  brokerStatus,
  isRecommended,
  primaryExposure,
} from '../lib/workspace';
import type { Category } from '../types';

type CategoryFilter = 'all' | Category;
type RegionFilter = 'for-you' | 'all';

const CATEGORY_TABS: { key: CategoryFilter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'people-search', label: 'People search' },
  { key: 'background-checks', label: 'Background checks' },
  { key: 'marketing-data', label: 'Marketing data' },
  { key: 'portal', label: 'Rights portals' },
];

export function BrokersPage() {
  const {
    brokers,
    exposures,
    checks,
    profile,
    dashboard,
    openGuided,
    openLog,
    openExposure,
    openUrl,
    openHow,
    runAutoScan,
    scanning,
  } = useApp();

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [regionFilter, setRegionFilter] = useState<RegionFilter>('for-you');

  const country = profile.country || 'US';
  const usState = profile.usState || '';

  const withRegion = useMemo(() => {
    const list = regionFilter === 'for-you'
      ? brokers.filter((b) => isRecommended(b, country, usState))
      : brokers;
    return [...list].sort((a, b) => {
      const order = { 'people-search': 0, 'background-checks': 1, 'marketing-data': 2, portal: 3 } as Record<string, number>;
      const d = (order[a.category] ?? 9) - (order[b.category] ?? 9);
      if (d !== 0) return d;
      return a.name.localeCompare(b.name);
    });
  }, [brokers, regionFilter, country, usState]);

  const recommendedList = useMemo(
    () => brokers.filter((b) => isRecommended(b, country, usState)),
    [brokers, country, usState],
  );

  const tabCounts = useMemo(() => {
    const counts: Record<string, number> = { all: withRegion.length };
    for (const b of withRegion) counts[b.category] = (counts[b.category] ?? 0) + 1;
    return counts;
  }, [withRegion]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return withRegion.filter((b) => {
      if (category !== 'all' && b.category !== category) return false;
      if (!q) return true;
      return (
        b.name.toLowerCase().includes(q) ||
        b.notes.toLowerCase().includes(q) ||
        categoryLabel(b.category).toLowerCase().includes(q) ||
        regionLabel(b.regions).toLowerCase().includes(q) ||
        b.website.toLowerCase().includes(q)
      );
    });
  }, [withRegion, category, query]);

  const j = dashboard.jurisdiction;

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <div className="eyebrow">
            FIND ME · {pluralize(recommendedList.length, 'BROKER')} RECOMMENDED FOR {j.countryName.toUpperCase()}
          </div>
          <h1 className="page-title">
            Where are you <em>listed?</em>
          </h1>
          <p className="lede">
            Check the brokers that matter where you live. Save every listing you find and Unlisted prepares
            the opt-out — you stay in control of what gets submitted.
          </p>
        </div>
        <div className="page-head-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => openLog()}
          >
            <Plus size={15} /> Log a listing
          </button>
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

      <div className="notice-bar">
        <Info size={17} className="notice-icon" />
        <p>
          <strong>How checking works:</strong> a few sites allow automated checks, so Unlisted scans Spokeo
          for you. Most brokers block bots — for those, a guided check opens a pre-filled search in your
          real browser and you confirm the match. <strong>Nothing is ever submitted without you.</strong>
        </p>
        <button type="button" className="btn-link notice-link" onClick={openHow}>
          How it works
        </button>
      </div>

      <div className="toolbar">
        <div className="search-box">
          <Search size={16} />
          <input
            className="search-input"
            type="search"
            placeholder="Search brokers, categories, countries…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search brokers"
          />
        </div>
        <div className="tabs" role="tablist" aria-label="Broker categories">
          {CATEGORY_TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={category === tab.key}
              className={`tab ${category === tab.key ? 'active' : ''}`}
              onClick={() => setCategory(tab.key)}
            >
              {tab.label}
              <span className="tab-count">{tabCounts[tab.key] ?? 0}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="filter-row">
        <div className="seg" role="group" aria-label="Region filter">
          <button
            type="button"
            className={`seg-btn ${regionFilter === 'for-you' ? 'active' : ''}`}
            onClick={() => setRegionFilter('for-you')}
          >
            For you · {j.countryName} <span className="seg-count">{recommendedList.length}</span>
          </button>
          <button
            type="button"
            className={`seg-btn ${regionFilter === 'all' ? 'active' : ''}`}
            onClick={() => setRegionFilter('all')}
          >
            All regions <span className="seg-count">{brokers.length}</span>
          </button>
        </div>
        <span className="filter-note">
          Showing {filtered.length} of {withRegion.length} · links checked against public opt-out pages, and
          they do change — if one is broken, search the broker's site for “opt out”.
        </span>
      </div>

      {filtered.length === 0 ? (
        <div className="card empty-state">
          <div className="empty-mark">
            <Search size={22} />
          </div>
          <h2 className="empty-title">No brokers match that search.</h2>
          <p className="empty-text">Try a different word, or switch to “All regions” to see the full registry.</p>
          <div className="action-row">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                setQuery('');
                setCategory('all');
                setRegionFilter('all');
              }}
            >
              Clear filters
            </button>
          </div>
        </div>
      ) : (
        <div className="broker-list">
          {filtered.map((b) => {
            const status = brokerStatus(b, exposures, checks);
            const primary = primaryExposure(exposures, b.id);
            return (
              <article key={b.id} className="card broker-card">
                <CategoryMark category={b.category} />
                <div className="broker-main">
                  <div className="broker-title-row">
                    <h3>{b.name}</h3>
                    {b.autoScan && (
                      <span className="mini-badge badge-auto">
                        <Zap size={10} /> Auto-scan
                      </span>
                    )}
                    <span className="mini-badge">{regionLabel(b.regions)}</span>
                    {b.usStates && b.usStates.length > 0 && (
                      <span className="mini-badge">{b.usStates.join(', ')} only</span>
                    )}
                  </div>
                  <p className="broker-meta">
                    {categoryLabel(b.category)} · Usually {b.avgDays} {b.avgDays === 1 ? 'day' : 'days'} ·{' '}
                    {difficultyLabel(b.difficulty)}
                  </p>
                  {b.notes && <p className="broker-notes">{b.notes}</p>}
                </div>
                <div className="broker-side">
                  <StatusPill status={status.pill} label={status.label} />
                  {primary ? (
                    <button
                      type="button"
                      className={`btn btn-sm ${status.key === 'action' ? 'btn-primary' : 'btn-secondary'}`}
                      onClick={() => openExposure(primary.id)}
                    >
                      {status.key === 'action' ? 'Open kit' : 'View'} <ArrowUpRight size={14} />
                    </button>
                  ) : b.autoScan ? (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => void runAutoScan()}
                      disabled={scanning}
                    >
                      {scanning ? <Spinner size={14} /> : <Radar size={14} />} Scan
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => openGuided(b.id)}
                  >
                    <Search size={14} /> {primary ? 'Check' : b.autoScan ? 'Guided check' : 'Check in browser'}
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label={`Open ${b.name} opt-out page`}
                    title="Open opt-out page"
                    onClick={() => openUrl(b.optOutUrl)}
                  >
                    <ExternalLink size={16} />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
