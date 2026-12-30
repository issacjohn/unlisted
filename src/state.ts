import { createContext, useContext } from 'react';
import type {
  AppInfo,
  Broker,
  BrokerCheck,
  Dashboard,
  Exposure,
  PageKey,
  Profile,
  RegistryStatus,
  Settings,
  ToastKind,
  UpdateInfo,
} from './types';

export interface AppContextValue {
  page: PageKey;
  navigate: (page: PageKey) => void;
  profile: Profile;
  brokers: Broker[];
  exposures: Exposure[];
  checks: BrokerCheck[];
  settings: Settings;
  dashboard: Dashboard;
  appInfo: AppInfo | null;
  refresh: () => Promise<void>;
  setSettings: (settings: Settings) => void;
  toast: (message: string, kind?: ToastKind) => void;
  openExposure: (id: string) => void;
  openGuided: (brokerId: string) => void;
  openLog: (brokerId?: string) => void;
  openHow: () => void;
  runAutoScan: () => Promise<void>;
  scanning: boolean;
  openUrl: (url: string) => void;
  copy: (text: string, label?: string) => void;
  theme: 'light' | 'dark';
  setTheme: (theme: 'light' | 'dark') => void;
  registryStatus: RegistryStatus | null;
  updatingRegistry: boolean;
  updateRegistry: (force?: boolean) => Promise<void>;
  updateInfo: UpdateInfo | null;
  checkingUpdates: boolean;
  manualCheckUpdates: () => Promise<void>;
  skipUpdate: (version: string | null) => Promise<void>;
  installUpdate: () => Promise<void>;
  installingUpdate: boolean;
  lock: () => Promise<void>;
  resetEverything: () => Promise<void>;
}

export const AppContext = createContext<AppContextValue | null>(null);

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside the App provider');
  return ctx;
}

export const BUY_ME_A_COFFEE = 'https://buymeacoffee.com/issac_john';
export const HOW_IT_WORKS_URL = 'https://github.com/issacjohn/unlisted#how-opt-out-works';
