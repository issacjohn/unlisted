import {
  BookOpen,
  Coffee,
  LayoutGrid,
  ListChecks,
  Lock,
  Radar,
  Settings2,
  ShieldCheck,
} from 'lucide-react';
import { BUY_ME_A_COFFEE, useApp } from '../state';
import type { PageKey } from '../types';
import { LogoMark, Wordmark } from './ui';
import { needsActionCount } from '../lib/workspace';

const NAV: { key: PageKey; label: string; icon: typeof LayoutGrid }[] = [
  { key: 'overview', label: 'Overview', icon: LayoutGrid },
  { key: 'brokers', label: 'Find me', icon: Radar },
  { key: 'exposures', label: 'Exposures', icon: ListChecks },
  { key: 'vault', label: 'Vault', icon: ShieldCheck },
  { key: 'settings', label: 'Settings', icon: Settings2 },
];

export function Sidebar() {
  const {
    page,
    navigate,
    exposures,
    dashboard,
    appInfo,
    updateInfo,
    lock,
    openHow,
    openUrl,
  } = useApp();
  const actionCount = needsActionCount(exposures);
  const hasUpdate = !!updateInfo?.available && !updateInfo.skipped;

  return (
    <aside className="sidebar" aria-label="Main navigation">
      <div className="sidebar-brand">
        <LogoMark size={34} />
        <Wordmark className="brand-word" />
      </div>

      <div className="sidebar-label">YOUR RECORD</div>
      <nav className="nav">
        {NAV.map((item) => {
          const Icon = item.icon;
          const active = page === item.key;
          return (
            <button
              key={item.key}
              type="button"
              className={`nav-item ${active ? 'active' : ''}`}
              aria-current={active ? 'page' : undefined}
              onClick={() => navigate(item.key)}
            >
              <Icon size={17} strokeWidth={1.9} />
              <span>{item.label}</span>
              {item.key === 'exposures' && exposures.length > 0 && (
                <span className={`nav-count ${actionCount > 0 ? 'nav-count-alert' : ''}`}>
                  {actionCount > 0 ? actionCount : exposures.length}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="sidebar-spacer" />

      <div className="sidebar-brief">
        <div className="sidebar-brief-label">PRIVACY POSTURE</div>
        <div className="sidebar-brief-row">
          <span className="sidebar-brief-score">{dashboard.score}</span>
          <span className="sidebar-brief-label-wrap">
            <span className="sidebar-brief-title">{dashboard.scoreLabel}</span>
            <span className="sidebar-brief-sub">
              {dashboard.recommendedTotal} brokers for {dashboard.jurisdiction.countryName}
            </span>
          </span>
        </div>
      </div>

      <div className="sidebar-links">
        <button type="button" className="sidebar-link" onClick={openHow}>
          <BookOpen size={16} strokeWidth={1.9} />
          <span>How opt-out works</span>
        </button>
        <button
          type="button"
          className="sidebar-link"
          onClick={() => openUrl(BUY_ME_A_COFFEE)}
          title="Buy me a coffee"
        >
          <Coffee size={16} strokeWidth={1.9} />
          <span>Buy me a coffee</span>
        </button>
      </div>

      <div className="sidebar-vault">
        <span className="sidebar-vault-dot" aria-hidden="true" />
        <span className="sidebar-vault-text">Vault unlocked</span>
        <button
          type="button"
          className="sidebar-lock"
          onClick={() => void lock()}
          aria-label="Lock vault"
          title="Lock vault"
        >
          <Lock size={14} />
        </button>
      </div>

      <div className="sidebar-meta">
        <span>v{appInfo?.version ?? '0.1.0'}</span>
        {hasUpdate ? (
          <button type="button" className="sidebar-update" onClick={() => navigate('settings')}>
            Update ready
          </button>
        ) : (
          <span>Off the record</span>
        )}
      </div>
    </aside>
  );
}
