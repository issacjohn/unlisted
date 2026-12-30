export type Category = 'people-search' | 'background-checks' | 'marketing-data' | 'portal' | 'data-broker';
export type ExposureStatus = 'exposed' | 'submitted' | 'removed' | 'relisted';
export type Difficulty = 'easy' | 'moderate' | 'hard';
export type BrokerMethod = 'form' | 'email' | 'form_or_email';
export type PageKey = 'overview' | 'brokers' | 'exposures' | 'unsubscribes' | 'vault' | 'settings';

export interface Address {
  street: string;
  city: string;
  state: string;
  zip: string;
}

export interface Profile {
  fullName: string;
  aliases: string[];
  dateOfBirth: string;
  emails: string[];
  phones: string[];
  addresses: Address[];
  country: string;
  usState: string;
  updatedAt: string;
}

export interface Broker {
  id: string;
  name: string;
  category: Category;
  regions: string[];
  usStates?: string[];
  website: string;
  searchUrl: string | null;
  optOutUrl: string;
  method: BrokerMethod;
  email: string | null;
  autoScan: boolean;
  adapter: string | null;
  avgDays: number;
  followUpDays: number;
  difficulty: Difficulty;
  requirements: string[];
  steps: string[];
  notes: string;
}

export type BrokerCheckResult = 'found' | 'clear' | 'blocked' | 'error';

export interface BrokerCheck {
  brokerId: string;
  lastCheckedAt: string;
  result: BrokerCheckResult;
  detail: string;
}

export interface Exposure {
  id: string;
  brokerId: string;
  profileUrl: string | null;
  status: ExposureStatus;
  confidence: number;
  matchedFields: string[];
  source: string;
  note: string;
  confirmationRef: string;
  foundAt: string;
  submittedAt: string | null;
  followUpAt: string | null;
  resolvedAt: string | null;
  updatedAt: string;
}

export interface EventItem {
  id: number;
  exposureId: string | null;
  brokerId: string | null;
  ts: string;
  kind: string;
  message: string;
}

export interface Settings {
  rescanDays: number;
  autoCheckUpdates: boolean;
  updateRepo: string;
  skippedVersion: string | null;
  lastUpdateCheck: string | null;
  lastScanAt: string | null;
  lastMailScanAt?: string | null;
  lastRegistryCheck?: string | null;
}

export interface RegistryStatus {
  source: 'github' | 'bundled' | string;
  version: number;
  updatedAt: string;
  count: number;
  folder: string;
  files: string[];
  lastCheckedAt: string | null;
  updated: boolean;
  message: string;
}

export interface MailboxStatus {
  connected: boolean;
  email: string | null;
  provider: string | null;
  imapHost: string | null;
  smtpHost: string | null;
  lastScanAt: string | null;
}

export interface MailboxConfigInput {
  email: string;
  password: string;
  provider: string;
  imapHost: string;
  imapPort: number;
  smtpHost: string;
  smtpPort: number;
}

export type UnsubMethod = 'one_click' | 'http' | 'mailto' | 'none';
export type SubscriptionStatus = 'found' | 'unsubscribed' | 'manual' | 'failed';

export interface Subscription {
  id: string;
  name: string;
  email: string;
  domain: string;
  messageCount: number;
  lastReceived: string | null;
  lastSubject: string;
  unsubMethod: UnsubMethod;
  unsubTarget: string | null;
  status: SubscriptionStatus;
  updatedAt: string;
}

export interface SubscriptionScanSummary {
  scanned: number;
  senders: number;
  subscriptions: number;
  truncated: boolean;
  scannedAt: string;
  message: string;
}

export interface UnsubscribeOutcome {
  id: string;
  status: SubscriptionStatus | string;
  message: string;
  target?: string | null;
}

export interface Jurisdiction {
  code: string;
  countryName: string;
  law: string;
  shortLaw: string;
  citation: string;
  deadlineDays: number;
  authority: string;
  authorityUrl: string;
  style: string;
  summary: string;
}

export interface NextAction {
  kind: string;
  title: string;
  body: string;
  cta: string;
  target: 'scan' | 'exposures' | 'brokers' | string;
  exposureId: string | null;
  brokerId: string | null;
}

export interface Dashboard {
  firstName: string;
  score: number;
  scoreLabel: string;
  scoreNote: string;
  exposed: number;
  submitted: number;
  removed: number;
  relisted: number;
  totalExposures: number;
  dueFollowups: number;
  brokersTotal: number;
  recommendedTotal: number;
  brokersChecked: number;
  autoBrokers: number;
  lastScanAt: string | null;
  nextAction: NextAction;
  recentEvents: EventItem[];
  jurisdiction: Jurisdiction;
}

export interface ProfileField {
  label: string;
  value: string;
}

export interface RemovalKit {
  brokerId: string;
  brokerName: string;
  category: Category;
  optOutUrl: string;
  website: string;
  method: BrokerMethod;
  email: string | null;
  searchUrl: string | null;
  steps: string[];
  requirements: string[];
  avgDays: number;
  followUpDays: number;
  difficulty: Difficulty;
  notes: string;
  legalBasis: string;
  legalSummary: string;
  legalCitation: string;
  authority: string;
  authorityUrl: string;
  deadlineDays: number;
  jurisdictionCode: string;
  countryName: string;
  emailSubject: string;
  emailBody: string;
  escalationSubject: string;
  escalationBody: string;
  profileFields: ProfileField[];
  listingUrl: string | null;
  legalDeadline: string | null;
}

export interface ExposureDetail {
  exposure: Exposure;
  events: EventItem[];
  kit: RemovalKit;
}

export interface BrokerScanResult {
  brokerId: string;
  outcome: 'found' | 'clear' | 'blocked' | 'error' | string;
  foundCount: number;
  message: string;
}

export interface ScanSummary {
  startedAt: string;
  finishedAt: string;
  checked: number;
  found: number;
  blocked: number;
  results: BrokerScanResult[];
  message: string;
}

export interface VerifyResult {
  exposure: Exposure;
  outcome: 'found' | 'clear' | string;
  message: string;
}

export interface UpdateInfo {
  checked: boolean;
  current: string;
  latest: string | null;
  available: boolean;
  notes: string;
  publishedAt: string | null;
  htmlUrl: string | null;
  assetName: string | null;
  assetUrl: string | null;
  skipped: boolean;
  error: string | null;
  checkedAt: string;
}

export interface AppInfo {
  version: string;
  dataDir: string;
  platform: string;
}

export interface VaultStatus {
  exists: boolean;
  unlocked: boolean;
}

export type ToastKind = 'success' | 'error' | 'info';

export interface PostcodeLookup {
  city: string;
  state: string;
  stateAbbr: string;
  country: string;
  source: 'offline' | 'online' | string;
}
