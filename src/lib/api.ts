import { invoke } from '@tauri-apps/api/core';
import type {
  AppInfo,
  Broker,
  BrokerCheck,
  Dashboard,
  EventItem,
  Exposure,
  ExposureDetail,
  MailboxConfigInput,
  MailboxStatus,
  PostcodeLookup,
  Profile,
  RegistryStatus,
  ScanSummary,
  Settings,
  Subscription,
  SubscriptionScanSummary,
  UnsubscribeOutcome,
  UpdateInfo,
  VaultStatus,
  VerifyResult,
} from '../types';

/** True when running inside the Tauri desktop shell. */
export const isTauri =
  typeof window !== 'undefined' && '__TAURI_INTERNALS__' in (window as unknown as Record<string, unknown>);

async function call<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  if (isTauri) {
    return invoke<T>(cmd, args);
  }
  // The browser demo backend (and its demo data) is lazy-loaded as a separate chunk,
  // so it is never shipped into the desktop app's startup bundle.
  const { mockInvoke } = await import('./mock');
  return mockInvoke<T>(cmd, args ?? {});
}

export const api = {
  vaultStatus: () => call<VaultStatus>('vault_status'),
  createVault: (password: string, profile: Profile) =>
    call<VaultStatus>('create_vault', { password, profile }),
  unlockVault: (password: string) => call<VaultStatus>('unlock_vault', { password }),
  lockVault: () => call<void>('lock_vault'),
  getProfile: () => call<Profile>('get_profile'),
  saveProfile: (profile: Profile) => call<Profile>('save_profile', { profile }),
  resetAllData: () => call<void>('reset_all_data'),
  getAppInfo: () => call<AppInfo>('get_app_info'),

  listBrokers: () => call<Broker[]>('list_brokers'),
  brokerRegistryStatus: () => call<RegistryStatus>('broker_registry_status'),
  updateBrokerRegistry: (force: boolean) => call<RegistryStatus>('update_broker_registry', { force }),
  listExposures: () => call<Exposure[]>('list_exposures'),
  listBrokerChecks: () => call<BrokerCheck[]>('list_broker_checks'),
  listEvents: (limit = 50) => call<EventItem[]>('list_events', { limit }),
  getDashboard: () => call<Dashboard>('get_dashboard'),
  runAutoScan: () => call<ScanSummary>('run_auto_scan'),
  lookupPostcode: (country: string, postcode: string) =>
    call<PostcodeLookup>('lookup_postcode', { country, postcode }),
  buildSearchUrl: (brokerId: string) => call<string>('build_search_url', { brokerId }),

  logExposure: (args: {
    brokerId: string;
    profileUrl?: string | null;
    note?: string | null;
    matchedFields?: string[] | null;
    confidence?: number | null;
    source?: string | null;
  }) => call<Exposure>('log_exposure', args),
  markNotListed: (brokerId: string) => call<BrokerCheck>('mark_not_listed', { brokerId }),
  getExposureDetail: (id: string) => call<ExposureDetail>('get_exposure_detail', { id }),
  markSubmitted: (id: string, confirmationRef?: string | null, note?: string | null) =>
    call<Exposure>('mark_submitted', { id, confirmationRef: confirmationRef ?? null, note: note ?? null }),
  markRemoved: (id: string, note?: string | null) =>
    call<Exposure>('mark_removed', { id, note: note ?? null }),
  markRelisted: (id: string, note?: string | null) =>
    call<Exposure>('mark_relisted', { id, note: note ?? null }),
  updateExposureNote: (id: string, note: string) =>
    call<Exposure>('update_exposure_note', { id, note }),
  deleteExposure: (id: string) => call<void>('delete_exposure', { id }),
  verifyExposure: (id: string) => call<VerifyResult>('verify_exposure', { id }),
  exposureReportCsv: () => call<string>('exposure_report_csv'),

  mailboxStatus: () => call<MailboxStatus>('mailbox_status'),
  connectMailbox: (config: MailboxConfigInput) => call<MailboxStatus>('connect_mailbox', { config }),
  disconnectMailbox: () => call<MailboxStatus>('disconnect_mailbox'),
  scanSubscriptions: (lookbackDays: number) =>
    call<SubscriptionScanSummary>('scan_subscriptions', { lookbackDays }),
  listSubscriptions: () => call<Subscription[]>('list_subscriptions'),
  unsubscribeSelected: (ids: string[]) => call<UnsubscribeOutcome[]>('unsubscribe_selected', { ids }),
  removeSubscription: (id: string) => call<void>('remove_subscription', { id }),

  getSettings: () => call<Settings>('get_settings'),
  saveSettings: (settings: Settings) => call<Settings>('save_settings', { settings }),
  checkForUpdates: (force: boolean) => call<UpdateInfo>('check_for_updates', { force }),
  skipVersion: (version: string | null) => call<Settings>('skip_version', { version }),
  installUpdate: (url: string, filename: string) =>
    call<void>('install_update', { url, filename }),
  openUrl: (url: string) => call<void>('open_url', { url }),
};
