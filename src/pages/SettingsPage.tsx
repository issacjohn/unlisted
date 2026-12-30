import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Coffee,
  Download,
  ExternalLink,
  Moon,
  RefreshCw,
  Sun,
} from 'lucide-react';
import { api } from '../lib/api';
import { BUY_ME_A_COFFEE, useApp } from '../state';
import { Modal } from '../components/Modal';
import { Spinner, Toggle } from '../components/ui';
import { formatDate, formatRelative } from '../lib/format';
import type { Settings } from '../types';

export function SettingsPage() {
  const {
    settings,
    setSettings,
    appInfo,
    updateInfo,
    checkingUpdates,
    manualCheckUpdates,
    skipUpdate,
    installUpdate,
    installingUpdate,
    theme,
    setTheme,
    openUrl,
    toast,
    resetEverything,
  } = useApp();

  const [repoDraft, setRepoDraft] = useState(settings.updateRepo);
  const [savingRepo, setSavingRepo] = useState(false);
  const [repoError, setRepoError] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetting, setResetting] = useState(false);

  useEffect(() => {
    setRepoDraft(settings.updateRepo);
  }, [settings.updateRepo]);

  async function updateSettings(patch: Partial<Settings>, successMessage?: string) {
    try {
      const saved = await api.saveSettings({ ...settings, ...patch });
      setSettings(saved);
      if (successMessage) toast(successMessage, 'success');
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), 'error');
    }
  }

  async function saveRepo() {
    setSavingRepo(true);
    setRepoError(null);
    try {
      const saved = await api.saveSettings({ ...settings, updateRepo: repoDraft.trim() });
      setSettings(saved);
      setRepoDraft(saved.updateRepo);
      toast('Release source saved.', 'success');
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setRepoError(msg);
    } finally {
      setSavingRepo(false);
    }
  }

  async function handleReset() {
    setResetting(true);
    try {
      await resetEverything();
      setConfirmReset(false);
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), 'error');
      setResetting(false);
    }
  }

  const version = appInfo?.version ?? updateInfo?.current ?? '0.2.1';
  const info = updateInfo;
  const hasUpdate = !!info && info.checked && info.available && !info.skipped;
  const skippedUpdate = !!info && info.checked && info.available && info.skipped;
  const upToDate = !!info && info.checked && !info.available && !info.error;
  const canInstall = !!info?.assetUrl && !!info?.assetName;

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <div className="eyebrow">SETTINGS · LOCAL & PRIVATE</div>
          <h1 className="page-title">
            Make it <em>yours.</em>
          </h1>
          <p className="lede">
            Updates, reminders and appearance. Everything here is stored on this computer.
          </p>
        </div>
      </header>

      <div className="settings-stack">
        {/* ------------------------------- updates ------------------------------- */}
        <section className="card card-pad">
          <div className="settings-section-head">
            <span className="eyebrow">UPDATES</span>
            <h2 className="settings-title">Stay current, on your terms.</h2>
            <p className="settings-desc">
              Unlisted checks GitHub releases and shows what changed before anything is installed. You
              decide whether to update.
            </p>
          </div>

          <div className="setting-row">
            <div className="setting-info">
              <h3>Version {version}</h3>
              <p>
                {settings.lastUpdateCheck
                  ? `Last checked ${formatRelative(settings.lastUpdateCheck)}.`
                  : 'Not checked yet.'}{' '}
                Release source: <span className="mono-inline">{settings.updateRepo}</span>
              </p>
            </div>
            <div className="setting-control">
              <div className="toggle-row">
                <span className="toggle-label">Check automatically</span>
                <Toggle
                  checked={settings.autoCheckUpdates}
                  onChange={(next) => void updateSettings({ autoCheckUpdates: next })}
                  label="Check for updates automatically"
                />
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => void manualCheckUpdates()}
                disabled={checkingUpdates}
              >
                {checkingUpdates ? <Spinner size={14} /> : <RefreshCw size={14} />}
                {checkingUpdates ? 'Checking…' : 'Check for updates'}
              </button>
            </div>
          </div>

          {info?.error && (
            <div className="callout callout-muted update-callout">
              <AlertTriangle size={16} />
              <p>{info.error}</p>
            </div>
          )}

          {hasUpdate && info && (
            <div className="update-panel">
              <div className="update-panel-head">
                <div>
                  <span className="eyebrow">UPDATE AVAILABLE</span>
                  <h3 className="update-version">v{info.latest}</h3>
                </div>
                {info.publishedAt && (
                  <span className="update-date">{formatDate(info.publishedAt)}</span>
                )}
              </div>
              <pre className="release-notes">{info.notes}</pre>
              <div className="action-row">
                {canInstall ? (
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => void installUpdate()}
                    disabled={installingUpdate}
                  >
                    {installingUpdate ? <Spinner size={15} /> : <Download size={15} />}
                    {installingUpdate ? 'Downloading & installing…' : 'Download & install update'}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => info.htmlUrl && openUrl(info.htmlUrl)}
                  >
                    <ExternalLink size={15} /> Open release page
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => void skipUpdate(info.latest)}
                >
                  Skip this version
                </button>
                {info.htmlUrl && (
                  <button type="button" className="btn btn-ghost" onClick={() => openUrl(info.htmlUrl as string)}>
                    Release notes <ExternalLink size={13} />
                  </button>
                )}
              </div>
              <p className="update-note">
                {canInstall
                  ? 'Unlisted closes, runs the installer and comes back on the new version. Your vault and history are kept.'
                  : 'This release has no attached installer. Open the release page to download it.'}
              </p>
            </div>
          )}

          {skippedUpdate && info && (
            <div className="update-panel update-panel-skipped">
              <div>
                <strong>You skipped v{info.latest}.</strong>
                <p>It will stay hidden until you clear the skip.</p>
              </div>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => void skipUpdate(null)}>
                Show it again
              </button>
            </div>
          )}

          {upToDate && (
            <div className="callout callout-ok update-callout">
              <CheckCircle2 size={16} />
              <p>You're up to date{info?.latest ? ` — v${info.latest}` : ''}.</p>
            </div>
          )}

          <details className="disclosure settings-disclosure">
            <summary>
              <span>Release source</span>
              <span className="disclosure-hint">For forks</span>
            </summary>
            <div className="disclosure-body">
              <label className="field">
                <span className="field-label">GitHub repository (owner/repo)</span>
                <div className="inline-field-row">
                  <input
                    className="input"
                    type="text"
                    value={repoDraft}
                    onChange={(e) => setRepoDraft(e.target.value)}
                    placeholder="issacjohn/unlisted"
                    spellCheck={false}
                  />
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => void saveRepo()}
                    disabled={savingRepo || repoDraft.trim() === settings.updateRepo}
                  >
                    {savingRepo ? <Spinner size={14} /> : null} Save source
                  </button>
                </div>
                <span className="field-hint">Updates are read from the latest GitHub release of this repository.</span>
              </label>
              {repoError && (
                <div className="form-error" role="alert">
                  {repoError}
                </div>
              )}
            </div>
          </details>
        </section>

        {/* ------------------------------- scanning ------------------------------- */}
        <section className="card card-pad">
          <div className="settings-section-head">
            <span className="eyebrow">SCANNING & REMINDERS</span>
            <h2 className="settings-title">Keep removals from slipping.</h2>
          </div>
          <div className="setting-row">
            <div className="setting-info">
              <h3>Re-check cadence</h3>
              <p>
                Brokers re-list people when their data refreshes. Use this as a reminder in your dashboard of
                how often to run a fresh check. Last auto-scan:{' '}
                {settings.lastScanAt ? formatDate(settings.lastScanAt, true) : 'never'}.
              </p>
            </div>
            <div className="setting-control">
              <select
                className="select select-sm"
                value={settings.rescanDays}
                onChange={(e) => void updateSettings({ rescanDays: Number(e.target.value) }, 'Reminder cadence updated.')}
                aria-label="Re-check cadence"
              >
                <option value={7}>Every 7 days</option>
                <option value={14}>Every 14 days</option>
                <option value={30}>Every 30 days</option>
                <option value={60}>Every 60 days</option>
              </select>
            </div>
          </div>
        </section>

        {/* ------------------------------- appearance ------------------------------- */}
        <section className="card card-pad">
          <div className="settings-section-head">
            <span className="eyebrow">APPEARANCE</span>
            <h2 className="settings-title">Paper or ink.</h2>
          </div>
          <div className="setting-row">
            <div className="setting-info">
              <h3>Theme</h3>
              <p>Warm paper for daylight, deep ink for late-night removals.</p>
            </div>
            <div className="setting-control">
              <div className="theme-picker" role="group" aria-label="Theme">
                <button
                  type="button"
                  className={`theme-btn ${theme === 'light' ? 'active' : ''}`}
                  onClick={() => setTheme('light')}
                  aria-pressed={theme === 'light'}
                >
                  <Sun size={15} /> Paper
                </button>
                <button
                  type="button"
                  className={`theme-btn ${theme === 'dark' ? 'active' : ''}`}
                  onClick={() => setTheme('dark')}
                  aria-pressed={theme === 'dark'}
                >
                  <Moon size={15} /> Ink
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* ------------------------------- support ------------------------------- */}
        <section className="card card-pad support-card">
          <div className="support-info">
            <span className="eyebrow">SUPPORT</span>
            <h2 className="settings-title">Free, private, and built by one person.</h2>
            <p className="settings-desc">
              No subscriptions, no upsells, no data sales. If Unlisted saved you some hassle, you can buy me
              a coffee — it keeps the broker registry and updates going.
            </p>
          </div>
          <button
            type="button"
            className="btn btn-secondary coffee-btn"
            onClick={() => openUrl(BUY_ME_A_COFFEE)}
          >
            <Coffee size={16} /> Buy me a coffee
          </button>
        </section>

        {/* ------------------------------- data ------------------------------- */}
        <section className="card card-pad">
          <div className="settings-section-head">
            <span className="eyebrow">DATA & ABOUT</span>
            <h2 className="settings-title">Your data stays yours.</h2>
          </div>
          <div className="setting-row">
            <div className="setting-info">
              <h3>Start over</h3>
              <p>
                Erase your encrypted vault and removal history from this computer. This cannot be undone.
              </p>
            </div>
            <div className="setting-control">
              <button type="button" className="btn btn-danger btn-sm" onClick={() => setConfirmReset(true)}>
                Reset Unlisted
              </button>
            </div>
          </div>
          <div className="setting-row">
            <div className="setting-info">
              <h3>About Unlisted</h3>
              <p>
                Version {version} · Rust + Tauri desktop app · Runs locally, no account, no telemetry.
                Unlisted helps you exercise your own privacy rights; it is not legal advice. Broker
                processes and links change — always check a site's opt-out page before submitting.
              </p>
              {appInfo?.dataDir && (
                <p className="about-path" title={appInfo.dataDir}>
                  Data folder: <span className="mono-inline">{appInfo.dataDir}</span>
                </p>
              )}
            </div>
            <div className="setting-control">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => openUrl('https://github.com/issacjohn/unlisted')}
              >
                <ExternalLink size={14} /> Project page
              </button>
            </div>
          </div>
        </section>

        <p className="settings-foot">
          Made for privacy. No accounts. No telemetry. Off the record.
        </p>
      </div>

      <Modal
        open={confirmReset}
        onClose={() => {
          if (!resetting) setConfirmReset(false);
        }}
        eyebrow="ARE YOU SURE?"
        title="Reset Unlisted?"
      >
        <p className="modal-lede">
          This permanently erases your encrypted vault, your identity details, every tracked exposure and
          all history on this computer. Brokers you already opted out of are not affected.
        </p>
        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={() => setConfirmReset(false)} disabled={resetting}>
            Cancel
          </button>
          <button type="button" className="btn btn-danger-solid" onClick={() => void handleReset()} disabled={resetting}>
            {resetting ? <Spinner size={15} /> : null}
            {resetting ? 'Erasing…' : 'Erase everything'}
          </button>
        </div>
      </Modal>
    </div>
  );
}
