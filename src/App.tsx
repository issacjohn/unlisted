import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  X,
} from 'lucide-react';
import { api } from './lib/api';
import { AppContext, type AppContextValue } from './state';
import type {
  AppInfo,
  Broker,
  BrokerCheck,
  Dashboard,
  EventItem,
  Exposure,
  PageKey,
  Profile,
  RegistryStatus,
  Settings,
  ToastKind,
  UpdateInfo,
} from './types';
import { AuthPage } from './pages/AuthPage';
import { OverviewPage } from './pages/OverviewPage';
import { BrokersPage } from './pages/BrokersPage';
import { ExposuresPage } from './pages/ExposuresPage';
import { VaultPage } from './pages/VaultPage';
import { SettingsPage } from './pages/SettingsPage';
import { Sidebar } from './components/Sidebar';
import { ExposureDrawer } from './components/ExposureDrawer';
import { GuidedSearchModal } from './components/GuidedSearchModal';
import { LogExposureModal } from './components/LogExposureModal';
import { HowItWorksModal } from './components/HowItWorksModal';
import { LogoMark, Spinner, Wordmark } from './components/ui';

type Phase = 'loading' | 'onboarding' | 'locked' | 'unlocked';

interface Toast {
  id: number;
  kind: ToastKind;
  message: string;
}

const PAGE_KEYS: PageKey[] = ['overview', 'brokers', 'exposures', 'vault', 'settings'];

function pageFromUrl(): PageKey {
  try {
    const p = new URLSearchParams(window.location.search).get('page');
    if (p && (PAGE_KEYS as string[]).includes(p)) return p as PageKey;
  } catch {
    // ignore
  }
  return 'overview';
}

function initialTheme(): 'light' | 'dark' {
  try {
    const q = new URLSearchParams(window.location.search).get('theme');
    if (q === 'dark' || q === 'light') return q;
    const saved = window.localStorage.getItem('unlisted-theme');
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // ignore
  }
  return 'light';
}

function Toasts({ toasts, dismiss }: { toasts: Toast[]; dismiss: (id: number) => void }) {
  if (toasts.length === 0) return null;
  return (
    <div className="toast-region" aria-live="polite" aria-atomic="false">
      {toasts.map((t) => (
        <div key={t.id} className={`toast toast-${t.kind}`} role="status">
          <span className="toast-icon">
            {t.kind === 'success' ? (
              <CheckCircle2 size={16} />
            ) : t.kind === 'error' ? (
              <AlertTriangle size={16} />
            ) : (
              <Info size={16} />
            )}
          </span>
          <span className="toast-text">{t.message}</span>
          <button type="button" className="toast-close" onClick={() => dismiss(t.id)} aria-label="Dismiss notification">
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}

export default function App() {
  const [phase, setPhase] = useState<Phase>('loading');
  const [page, setPage] = useState<PageKey>(pageFromUrl);
  const [theme, setThemeState] = useState<'light' | 'dark'>(initialTheme);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [brokers, setBrokers] = useState<Broker[]>([]);
  const [exposures, setExposures] = useState<Exposure[]>([]);
  const [checks, setChecks] = useState<BrokerCheck[]>([]);
  const [settings, setSettingsState] = useState<Settings | null>(null);
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [appInfo, setAppInfo] = useState<AppInfo | null>(null);

  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastId = useRef(1);

  const [drawerId, setDrawerId] = useState<string | null>(null);
  const [guidedBrokerId, setGuidedBrokerId] = useState<string | null>(null);
  const [logBrokerId, setLogBrokerId] = useState<string | null>(null);
  const [howOpen, setHowOpen] = useState(false);

  const [scanning, setScanning] = useState(false);
  const [registryStatus, setRegistryStatus] = useState<RegistryStatus | null>(null);
  const [updatingRegistry, setUpdatingRegistry] = useState(false);
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);
  const [checkingUpdates, setCheckingUpdates] = useState(false);
  const [installingUpdate, setInstallingUpdate] = useState(false);

  // Theme
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      window.localStorage.setItem('unlisted-theme', theme);
    } catch {
      // ignore
    }
  }, [theme]);

  const dismissToast = useCallback((id: number) => {
    setToasts((list) => list.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (message: string, kind: ToastKind = 'info') => {
      const id = toastId.current++;
      setToasts((list) => [...list.slice(-3), { id, kind, message }]);
      window.setTimeout(() => {
        setToasts((list) => list.filter((t) => t.id !== id));
      }, 5200);
    },
    [],
  );

  const refresh = useCallback(async () => {
    const [prof, brk, exp, chk, set, dash, reg] = await Promise.all([
      api.getProfile(),
      api.listBrokers(),
      api.listExposures(),
      api.listBrokerChecks(),
      api.getSettings(),
      api.getDashboard(),
      api.brokerRegistryStatus(),
    ]);
    setProfile(prof);
    setBrokers(brk);
    setExposures(exp);
    setChecks(chk);
    setSettingsState(set);
    setDashboard(dash);
    setRegistryStatus(reg);
  }, []);

  const loadWorkspace = useCallback(async () => {
    const [prof, brk, exp, chk, set, dash, info, reg] = await Promise.all([
      api.getProfile(),
      api.listBrokers(),
      api.listExposures(),
      api.listBrokerChecks(),
      api.getSettings(),
      api.getDashboard(),
      api.getAppInfo(),
      api.brokerRegistryStatus(),
    ]);
    setProfile(prof);
    setBrokers(brk);
    setExposures(exp);
    setChecks(chk);
    setSettingsState(set);
    setDashboard(dash);
    setAppInfo(info);
    setRegistryStatus(reg);
    setPhase('unlocked');

    // Browser preview helpers: open an overlay directly from the query string.
    try {
      const q = new URLSearchParams(window.location.search);
      const open = q.get('open');
      if (open && exp.some((e) => e.id === open)) setDrawerId(open);
      const guided = q.get('guided');
      if (guided && brk.some((b) => b.id === guided)) setGuidedBrokerId(guided);
      const log = q.get('log');
      if (log !== null && brk.some((b) => b.id === log)) setLogBrokerId(log);
    } catch {
      // ignore
    }

    // Quiet daily update check.
    api
      .checkForUpdates(false)
      .then(async (u) => {
        if (u.checked) {
          setUpdateInfo(u);
          try {
            setSettingsState(await api.getSettings());
          } catch {
            // ignore
          }
        }
      })
      .catch(() => {
        // silent: auto-check failures should never bother the user
      });

    // Quiet daily check for an updated country site list on GitHub.
    api
      .updateBrokerRegistry(false)
      .then(async (res) => {
        if (res.updated) {
          await refresh();
          pushToast(res.message || 'Site list updated from GitHub.', 'success');
        } else {
          setRegistryStatus(res);
        }
      })
      .catch(() => {
        // keep using the saved or bundled list
      });
  }, [refresh, pushToast]);

  // Boot
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const st = await api.vaultStatus();
        if (cancelled) return;
        if (!st.exists) {
          setPhase('onboarding');
        } else if (!st.unlocked) {
          setPhase('locked');
        } else {
          await loadWorkspace();
        }
      } catch {
        if (!cancelled) setPhase('onboarding');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [loadWorkspace]);

  const openUrl = useCallback(
    (url: string) => {
      api.openUrl(url).catch((e: unknown) => {
        pushToast(e instanceof Error ? e.message : String(e), 'error');
      });
    },
    [pushToast],
  );

  const copy = useCallback(
    async (text: string, label = 'Copied') => {
      try {
        await navigator.clipboard.writeText(text);
        pushToast(`${label} copied to clipboard.`, 'success');
      } catch {
        try {
          const ta = document.createElement('textarea');
          ta.value = text;
          ta.style.position = 'fixed';
          ta.style.opacity = '0';
          document.body.appendChild(ta);
          ta.select();
          document.execCommand('copy');
          document.body.removeChild(ta);
          pushToast(`${label} copied to clipboard.`, 'success');
        } catch {
          pushToast('Could not copy to the clipboard.', 'error');
        }
      }
    },
    [pushToast],
  );

  const runAutoScan = useCallback(async () => {
    if (scanning) return;
    setScanning(true);
    try {
      const summary = await api.runAutoScan();
      await refresh();
      const kind: ToastKind = summary.found > 0 ? 'success' : summary.blocked === summary.checked && summary.checked > 0 ? 'error' : 'info';
      pushToast(summary.message, kind);
    } catch (e) {
      pushToast(e instanceof Error ? e.message : String(e), 'error');
    } finally {
      setScanning(false);
    }
  }, [scanning, refresh, pushToast]);

  const updateRegistry = useCallback(
    async (force = true) => {
      if (updatingRegistry) return;
      setUpdatingRegistry(true);
      try {
        const res = await api.updateBrokerRegistry(force);
        setRegistryStatus(res);
        if (res.updated) {
          await refresh();
        }
        pushToast(res.message || 'Site list checked.', res.updated ? 'success' : 'info');
      } catch (e) {
        pushToast(e instanceof Error ? e.message : String(e), 'error');
      } finally {
        setUpdatingRegistry(false);
      }
    },
    [updatingRegistry, refresh, pushToast],
  );

  const manualCheckUpdates = useCallback(async () => {
    if (checkingUpdates) return;
    setCheckingUpdates(true);
    try {
      const info = await api.checkForUpdates(true);
      setUpdateInfo(info);
      try {
        setSettingsState(await api.getSettings());
      } catch {
        // ignore: the update result is still shown
      }
      if (info.error) {
        pushToast(info.error, 'error');
      } else if (info.available) {
        pushToast(`Update available: v${info.latest}`, 'success');
      } else {
        pushToast('You are running the latest version.', 'info');
      }
    } catch (e) {
      pushToast(e instanceof Error ? e.message : String(e), 'error');
    } finally {
      setCheckingUpdates(false);
    }
  }, [checkingUpdates, pushToast]);

  const skipUpdate = useCallback(
    async (version: string | null) => {
      try {
        const s = await api.skipVersion(version);
        setSettingsState(s);
        setUpdateInfo((prev) => (prev ? { ...prev, skipped: !!version } : prev));
        pushToast(version ? `Skipped v${version}.` : 'Update shown again.', 'info');
      } catch (e) {
        pushToast(e instanceof Error ? e.message : String(e), 'error');
      }
    },
    [pushToast],
  );

  const installUpdate = useCallback(async () => {
    if (!updateInfo) return;
    if (!updateInfo.assetUrl || !updateInfo.assetName) {
      if (updateInfo.htmlUrl) openUrl(updateInfo.htmlUrl);
      return;
    }
    setInstallingUpdate(true);
    try {
      await api.installUpdate(updateInfo.assetUrl, updateInfo.assetName);
    } catch (e) {
      pushToast(e instanceof Error ? e.message : String(e), 'error');
      setInstallingUpdate(false);
    }
  }, [updateInfo, openUrl, pushToast]);

  const lock = useCallback(async () => {
    try {
      await api.lockVault();
      setDrawerId(null);
      setGuidedBrokerId(null);
      setLogBrokerId(null);
      setHowOpen(false);
      setUpdateInfo(null);
      setPhase('locked');
    } catch (e) {
      pushToast(e instanceof Error ? e.message : String(e), 'error');
    }
  }, [pushToast]);

  const resetEverything = useCallback(async () => {
    await api.resetAllData();
    setProfile(null);
    setExposures([]);
    setChecks([]);
    setDashboard(null);
    setUpdateInfo(null);
    setDrawerId(null);
    setGuidedBrokerId(null);
    setLogBrokerId(null);
    setHowOpen(false);
    setPage('overview');
    setPhase('onboarding');
  }, []);

  const contextValue: AppContextValue | null = useMemo(() => {
    if (!profile || !settings || !dashboard) return null;
    return {
      page,
      navigate: (next: PageKey) => setPage(next),
      profile,
      brokers,
      exposures,
      checks,
      settings,
      dashboard,
      appInfo,
      refresh,
      setSettings: (next: Settings) => setSettingsState(next),
      toast: pushToast,
      openExposure: (id: string) => {
        setGuidedBrokerId(null);
        setLogBrokerId(null);
        setDrawerId(id);
      },
      openGuided: (brokerId: string) => {
        setDrawerId(null);
        setLogBrokerId(null);
        setGuidedBrokerId(brokerId);
      },
      openLog: (brokerId?: string) => {
        setDrawerId(null);
        setGuidedBrokerId(null);
        setLogBrokerId(brokerId ?? '');
      },
      openHow: () => setHowOpen(true),
      runAutoScan,
      scanning,
      openUrl,
      copy,
      theme,
      setTheme: (next: 'light' | 'dark') => setThemeState(next),
      registryStatus,
      updatingRegistry,
      updateRegistry,
      updateInfo,
      checkingUpdates,
      manualCheckUpdates,
      skipUpdate,
      installUpdate,
      installingUpdate,
      lock,
      resetEverything,
    };
  }, [
    page, profile, brokers, exposures, checks, settings, dashboard, appInfo, refresh, pushToast,
    runAutoScan, scanning, openUrl, copy, theme, registryStatus, updatingRegistry, updateRegistry,
    updateInfo, checkingUpdates, manualCheckUpdates, skipUpdate, installUpdate, installingUpdate,
    lock, resetEverything,
  ]);

  if (phase === 'loading') {
    return (
      <div className="boot-screen">
        <div className="boot-brand">
          <LogoMark size={46} />
          <Wordmark className="boot-word" />
        </div>
        <div className="boot-status">
          <Spinner size={16} /> Opening your vault…
        </div>
      </div>
    );
  }

  if (phase === 'onboarding' || phase === 'locked') {
    return (
      <>
        <AuthPage
          mode={phase}
          onAuthed={async () => {
            await loadWorkspace();
          }}
          onReset={() => {
            setProfile(null);
            setExposures([]);
            setChecks([]);
            setDashboard(null);
            setUpdateInfo(null);
            setPage('overview');
            setPhase('onboarding');
          }}
        />
        <Toasts toasts={toasts} dismiss={dismissToast} />
      </>
    );
  }

  if (!contextValue) {
    return (
      <div className="boot-screen">
        <div className="boot-brand">
          <LogoMark size={46} />
          <Wordmark className="boot-word" />
        </div>
        <div className="boot-status">
          <Spinner size={16} /> Loading your workspace…
        </div>
      </div>
    );
  }

  return (
    <AppContext.Provider value={contextValue}>
      <div className="app-shell">
        <Sidebar />
        <main className="main-view">
          <div className="main-inner">
            {page === 'overview' && <OverviewPage />}
            {page === 'brokers' && <BrokersPage />}
            {page === 'exposures' && <ExposuresPage />}
            {page === 'vault' && <VaultPage />}
            {page === 'settings' && <SettingsPage />}
          </div>
        </main>
      </div>

      <GuidedSearchModal brokerId={guidedBrokerId} onClose={() => setGuidedBrokerId(null)} />
      <LogExposureModal brokerId={logBrokerId} onClose={() => setLogBrokerId(null)} />
      <ExposureDrawer exposureId={drawerId} onClose={() => setDrawerId(null)} />
      <HowItWorksModal open={howOpen} onClose={() => setHowOpen(false)} />
      <Toasts toasts={toasts} dismiss={dismissToast} />
    </AppContext.Provider>
  );
}
