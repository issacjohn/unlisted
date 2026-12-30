/**
 * Browser-only demo backend.
 *
 * The real app talks to the Rust core through Tauri commands. When the UI is
 * opened in a normal browser (for design previews and screenshots) this file
 * provides the same commands backed by realistic in-memory demo data.
 * It is never used inside the desktop app.
 */
import registryUs from '../../registry/US.json';
import registryUsRegistered from '../../registry/US-registered.json';
import registryUk from '../../registry/UK.json';
import registryEu from '../../registry/EU.json';
import registryCa from '../../registry/CA.json';
import registryAu from '../../registry/AU.json';
import registryIn from '../../registry/IN.json';
import registryGlobal from '../../registry/GLOBAL.json';
import registryIndex from '../../registry/index.json';
import type {
  Broker,
  BrokerCheck,
  Dashboard,
  EventItem,
  Exposure,
  ExposureDetail,
  Jurisdiction,
  MailboxStatus,
  NextAction,
  PostcodeLookup,
  Profile,
  ProfileField,
  RemovalKit,
  ScanSummary,
  Settings,
  Subscription,
  SubscriptionScanSummary,
  UnsubscribeOutcome,
  UpdateInfo,
  VaultStatus,
} from '../types';

const BROKERS = [
  ...registryUs,
  ...registryUsRegistered,
  ...registryUk,
  ...registryEu,
  ...registryCa,
  ...registryAu,
  ...registryIn,
  ...registryGlobal,
] as unknown as Broker[];
const REGISTRY_INDEX = registryIndex as { version: number; updatedAt: string; files: string[] };
const params = new URLSearchParams(typeof window !== 'undefined' ? window.location.search : '');
const demoMode = params.get('demo');

export const mockIsOnboarding = demoMode === 'onboarding';

function iso(d: Date): string {
  return d.toISOString().replace(/\.\d{3}Z$/, 'Z');
}
function ago(days: number, hours = 0): string {
  return iso(new Date(Date.now() - days * 86_400_000 - hours * 3_600_000));
}
function inDays(days: number): string {
  return iso(new Date(Date.now() + days * 86_400_000));
}

function demoProfile(): Profile {
  if (demoMode === 'india') {
    return {
      fullName: 'Alex Morgan',
      aliases: ['Alex J Morgan'],
      dateOfBirth: '1988-04-12',
      emails: ['alex@morganmail.com'],
      phones: ['+91 98200 55501'],
      addresses: [{ street: '12 Marine Drive', city: 'Mumbai', state: 'Maharashtra', zip: '400001' }],
      country: 'IN',
      usState: '',
      updatedAt: ago(9),
    };
  }
  return {
    fullName: 'Alex Morgan',
    aliases: ['Alex J Morgan'],
    dateOfBirth: '1988-04-12',
    emails: ['alex@morganmail.com'],
    phones: ['(510) 555-0184'],
    addresses: [
      {
        street: '1420 Lakeshore Ave',
        city: 'Oakland',
        state: 'CA',
        zip: '94606',
      },
    ],
    country: 'US',
    usState: 'CA',
    updatedAt: ago(9),
  };
}

function defaultSettings(): Settings {
  return {
    rescanDays: 14,
    autoCheckUpdates: true,
    updateRepo: 'issacjohn/unlisted',
    skippedVersion: null,
    lastUpdateCheck: null,
    lastScanAt: ago(2).slice(0, 10) + 'T09:12:00Z',
  };
}

let vaultExists = !mockIsOnboarding;
let unlocked = !mockIsOnboarding && demoMode !== 'locked';
let profile: Profile = demoProfile();
let settings: Settings = defaultSettings();
let nextEventId = 1;

const expSpokeo: Exposure = {
  id: 'exp-spokeo',
  brokerId: 'spokeo',
  profileUrl: 'https://www.spokeo.com/Alex-Morgan/CA/Oakland/p1099887766',
  status: 'exposed',
  confidence: 100,
  matchedFields: ['Full name', 'ZIP 94606', 'City & state', 'Street address'],
  source: 'auto',
  note: '',
  confirmationRef: '',
  foundAt: ago(2),
  submittedAt: null,
  followUpAt: null,
  resolvedAt: null,
  updatedAt: ago(2),
};

const expWhitepages: Exposure = {
  id: 'exp-whitepages',
  brokerId: 'whitepages',
  profileUrl: 'https://www.whitepages.com/name/Alex-Morgan/Oakland-CA/9x7k2m',
  status: 'submitted',
  confidence: 100,
  matchedFields: ['You confirmed this profile'],
  source: 'guided',
  note: 'Used my secondary email for the confirmation link.',
  confirmationRef: 'WP-4471',
  foundAt: ago(9),
  submittedAt: ago(6),
  followUpAt: inDays(5),
  resolvedAt: null,
  updatedAt: ago(6),
};

const expTruePeople: Exposure = {
  id: 'exp-truepeoplesearch',
  brokerId: 'truepeoplesearch',
  profileUrl: 'https://www.truepeoplesearch.com/find/person/pp1a2b3c4d',
  status: 'submitted',
  confidence: 100,
  matchedFields: ['You confirmed this profile'],
  source: 'guided',
  note: '',
  confirmationRef: 'TPS-88213',
  foundAt: ago(9),
  submittedAt: ago(5),
  followUpAt: inDays(6),
  resolvedAt: null,
  updatedAt: ago(5),
};

const expNuwber: Exposure = {
  id: 'exp-nuwber',
  brokerId: 'nuwber',
  profileUrl: 'https://nuwber.com/person/5f3a9c1e2b7d4a0012345678',
  status: 'exposed',
  confidence: 100,
  matchedFields: ['You confirmed this profile'],
  source: 'guided',
  note: '',
  confirmationRef: '',
  foundAt: ago(9),
  submittedAt: null,
  followUpAt: null,
  resolvedAt: null,
  updatedAt: ago(9),
};

const expBeenVerified: Exposure = {
  id: 'exp-beenverified',
  brokerId: 'beenverified',
  profileUrl: 'https://www.beenverified.com/people/alex-morgan/ca/oakland/',
  status: 'removed',
  confidence: 100,
  matchedFields: ['Full name', 'City & state'],
  source: 'guided',
  note: '',
  confirmationRef: 'BV-90210',
  foundAt: ago(22),
  submittedAt: ago(19),
  followUpAt: null,
  resolvedAt: ago(13),
  updatedAt: ago(13),
};

const expAcxiom: Exposure = {
  id: 'exp-acxiom',
  brokerId: 'acxiom',
  profileUrl: null,
  status: 'removed',
  confidence: 100,
  matchedFields: ['You confirmed this record'],
  source: 'manual',
  note: 'Opted out of US consumer marketing data.',
  confirmationRef: 'ACX-77120',
  foundAt: ago(22),
  submittedAt: ago(20),
  followUpAt: null,
  resolvedAt: ago(16),
  updatedAt: ago(16),
};

let exposures: Exposure[] = [
  expSpokeo,
  expWhitepages,
  expTruePeople,
  expNuwber,
  expBeenVerified,
  expAcxiom,
];

let checks: BrokerCheck[] = [
  { brokerId: 'spokeo', lastCheckedAt: ago(2), result: 'found', detail: '1 matching profile' },
  { brokerId: 'beenverified', lastCheckedAt: ago(13), result: 'clear', detail: 'No matching profile found' },
  { brokerId: 'acxiom', lastCheckedAt: ago(16), result: 'clear', detail: 'No matching profile found' },
  { brokerId: 'optoutprescreen', lastCheckedAt: ago(8), result: 'clear', detail: 'Checked in browser - not listed' },
  { brokerId: 'california-drop', lastCheckedAt: ago(4), result: 'clear', detail: 'Request submitted through DROP' },
];

function seedEvents(): EventItem[] {
  const items: Omit<EventItem, 'id'>[] = [
    { exposureId: 'exp-spokeo', brokerId: 'spokeo', ts: ago(2), kind: 'found', message: 'Profile found on Spokeo (matched Full name, ZIP 94606, City & state, Street address).' },
    { exposureId: null, brokerId: null, ts: ago(2), kind: 'scan', message: 'Scan finished: 1 listing found across 1 site.' },
    { exposureId: 'exp-truepeoplesearch', brokerId: 'truepeoplesearch', ts: ago(5), kind: 'submitted', message: 'Opt-out submitted to TruePeopleSearch (ref: TPS-88213).' },
    { exposureId: 'exp-whitepages', brokerId: 'whitepages', ts: ago(6), kind: 'submitted', message: 'Opt-out submitted to Whitepages (ref: WP-4471).' },
    { exposureId: null, brokerId: 'california-drop', ts: ago(4), kind: 'clear', message: 'Submitted your DROP request for California data brokers.' },
    { exposureId: 'exp-beenverified', brokerId: 'beenverified', ts: ago(13), kind: 'removed', message: 'Removal confirmed for BeenVerified.' },
    { exposureId: 'exp-acxiom', brokerId: 'acxiom', ts: ago(16), kind: 'removed', message: 'Removal confirmed for Acxiom.' },
  ];
  return items
    .map((e) => ({ id: nextEventId++, ...e }))
    .sort((a, b) => a.ts.localeCompare(b.ts));
}
let events: EventItem[] = seedEvents();

// ---- Inbox / subscriptions demo state ----
let mockRegistryCheckedAt: string | null = ago(1);

function registryStatusObj(updated = false, message = ''): Record<string, unknown> {
  return {
    source: 'github',
    version: REGISTRY_INDEX.version,
    updatedAt: REGISTRY_INDEX.updatedAt,
    count: BROKERS.length,
    folder: 'C:\\Users\\you\\AppData\\Roaming\\com.issacjohn.unlisted\\registry',
    files: REGISTRY_INDEX.files,
    lastCheckedAt: mockRegistryCheckedAt,
    updated,
    message,
  };
}

let mailboxConnected = demoMode !== 'mailbox-off';
let mailboxEmail: string | null = mailboxConnected ? 'alex@morganmail.com' : null;
let mailboxLastScanAt: string | null = mailboxConnected ? ago(1) : null;
let subscriptions: Subscription[] = [
  { id: 'news@weeklydispatch.co', name: 'The Weekly Dispatch', email: 'news@weeklydispatch.co', domain: 'weeklydispatch.co', messageCount: 23, lastReceived: ago(1), lastSubject: 'Inside the press: what we are reading this week', unsubMethod: 'one_click', unsubTarget: 'https://weeklydispatch.co/unsubscribe?t=abc123', status: 'found', updatedAt: ago(1) },
  { id: 'updates@cloudpilot.io', name: 'CloudPilot', email: 'updates@cloudpilot.io', domain: 'cloudpilot.io', messageCount: 31, lastReceived: ago(0, 5), lastSubject: 'Your January workspace digest', unsubMethod: 'one_click', unsubTarget: 'https://cloudpilot.io/unsub/tok_9f8e7d', status: 'found', updatedAt: ago(0, 5) },
  { id: 'noreply@recipesdaily.com', name: 'Recipe of the Day', email: 'noreply@recipesdaily.com', domain: 'recipesdaily.com', messageCount: 48, lastReceived: ago(0, 9), lastSubject: '15-minute lemon garlic pasta', unsubMethod: 'http', unsubTarget: 'https://recipesdaily.com/preferences?u=7712', status: 'found', updatedAt: ago(0, 9) },
  { id: 'deals@trailrunnergear.com', name: 'Trailrunner Gear', email: 'deals@trailrunnergear.com', domain: 'trailrunnergear.com', messageCount: 14, lastReceived: ago(2), lastSubject: 'Weekend sale: 20% off trail shoes', unsubMethod: 'http', unsubTarget: 'https://trailrunnergear.com/unsubscribe?e=alex', status: 'found', updatedAt: ago(2) },
  { id: 'promo@travelsteals.com', name: 'Travel Steals', email: 'promo@travelsteals.com', domain: 'travelsteals.com', messageCount: 18, lastReceived: ago(3), lastSubject: 'Flash fares to Lisbon from $299', unsubMethod: 'one_click', unsubTarget: 'https://travelsteals.com/one-click?token=tt77', status: 'failed', updatedAt: ago(1) },
  { id: 'hello@northwindbooks.com', name: 'Northwind Books', email: 'hello@northwindbooks.com', domain: 'northwindbooks.com', messageCount: 9, lastReceived: ago(4), lastSubject: 'New arrivals: winter reading list', unsubMethod: 'mailto', unsubTarget: 'mailto:unsubscribe@northwindbooks.com?subject=unsubscribe', status: 'found', updatedAt: ago(4) },
  { id: 'marketing@localdeals.example', name: 'Neighborhood Deals', email: 'marketing@localdeals.example', domain: 'localdeals.example', messageCount: 6, lastReceived: ago(6), lastSubject: 'This week near Oakland', unsubMethod: 'none', unsubTarget: null, status: 'manual', updatedAt: ago(2) },
  { id: 'offers@pulsefit.app', name: 'Pulse Fitness', email: 'offers@pulsefit.app', domain: 'pulsefit.app', messageCount: 12, lastReceived: ago(12), lastSubject: 'Your membership perks this month', unsubMethod: 'one_click', unsubTarget: 'https://pulsefit.app/unsub/123', status: 'unsubscribed', updatedAt: ago(9) },
];

function mailboxStatusObj(): MailboxStatus {
  return {
    connected: mailboxConnected,
    email: mailboxEmail,
    provider: mailboxConnected ? 'gmail' : null,
    imapHost: mailboxConnected ? 'imap.gmail.com' : null,
    smtpHost: mailboxConnected ? 'smtp.gmail.com' : null,
    lastScanAt: mailboxLastScanAt,
  };
}

function sortedSubscriptions(): Subscription[] {
  const rank: Record<string, number> = { found: 0, failed: 1, manual: 2, unsubscribed: 3 };
  return [...subscriptions].sort((a, b) => (rank[a.status] - rank[b.status]) || (b.messageCount - a.messageCount));
}

function brokerById(id: string): Broker {
  const b = BROKERS.find((x) => x.id === id);
  if (!b) throw new Error('Unknown broker.');
  return b;
}

const EU = ['AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE', 'NO', 'IS', 'LI'];

function regionBucket(country: string): string {
  const c = country.toUpperCase();
  if (c === 'US') return 'US';
  if (c === 'GB') return 'UK';
  if (c === 'CA') return 'CA';
  if (c === 'AU' || c === 'NZ') return 'AU';
  if (EU.includes(c)) return 'EU';
  return c.length === 2 ? c : 'GLOBAL';
}

function recommended(broker: Broker, country: string, usState: string): boolean {
  const c = country.toUpperCase();
  if (broker.usStates?.length) {
    return c === 'US' && broker.usStates.includes(usState.toUpperCase());
  }
  const bucket = regionBucket(c);
  if (bucket === 'GLOBAL') return broker.regions.includes('GLOBAL');
  return broker.regions.includes(bucket) || broker.regions.includes('GLOBAL');
}

function mockJurisdiction(country: string, usState: string): Jurisdiction {
  const c = country.toUpperCase();
  if (c === 'US' && usState.toUpperCase() === 'CA') {
    return {
      code: 'US-CA',
      countryName: 'United States',
      law: 'California Consumer Privacy Act, as amended by the California Privacy Rights Act (CCPA/CPRA)',
      shortLaw: 'CCPA/CPRA',
      citation: 'Cal. Civ. Code § 1798.105 (right to delete) and § 1798.120 (right to opt out of sale/sharing)',
      deadlineDays: 45,
      authority: 'California Privacy Protection Agency (CalPrivacy)',
      authorityUrl: 'https://cppa.ca.gov',
      style: 'ccpa',
      summary:
        'CCPA/CPRA gives you the right to delete your data and stop its sale or sharing. Businesses must respond within 45 days.',
    };
  }
  if (c === 'US') {
    return {
      code: 'US',
      countryName: 'United States',
      law: 'applicable state consumer privacy law (for example the Virginia CDPA, Colorado CPA, Connecticut CTDPA or Texas TDPSA)',
      shortLaw: "your state's privacy law",
      citation: 'your rights to delete, correct and opt out of the sale of personal data',
      deadlineDays: 45,
      authority: 'your state Attorney General',
      authorityUrl: 'https://www.naag.org/find-my-ag/',
      style: 'generic',
      summary:
        'Many US states give residents the right to delete their data and opt out of its sale. Businesses generally must respond within 45 days.',
    };
  }
  if (c === 'GB' || EU.includes(c)) {
    const uk = c === 'GB';
    return {
      code: uk ? 'GB' : c,
      countryName: uk ? 'United Kingdom' : c,
      law: uk ? 'UK GDPR and the Data Protection Act 2018' : 'EU General Data Protection Regulation (GDPR) 2016/679',
      shortLaw: uk ? 'UK GDPR' : 'GDPR',
      citation: uk ? 'Article 17 (right to erasure) and Article 21 (right to object) of the UK GDPR' : 'Article 17 (right to erasure) and Article 21 (right to object)',
      deadlineDays: 30,
      authority: uk ? "Information Commissioner's Office (ICO)" : 'your national data protection authority (find yours via the EDPB)',
      authorityUrl: uk ? 'https://ico.org.uk' : 'https://www.edpb.europa.eu/about-edpb/about-edpb/members_en',
      style: 'gdpr',
      summary: uk
        ? 'The UK GDPR gives you the right to erasure and to object to processing. Organisations must reply within one month.'
        : 'GDPR Article 17 gives you the right to erasure, and Article 21 lets you object to processing. Organisations must reply within one month.',
    };
  }
  return {
    code: c,
    countryName: c === 'IN' ? 'India' : c,
    law: 'applicable data protection and privacy laws',
    shortLaw: 'applicable privacy law',
    citation: 'your right to request deletion of personal data and to object to its processing',
    deadlineDays: 30,
    authority: 'your local data protection authority',
    authorityUrl: '',
    style: 'generic',
    summary:
      'This request cites the site\'s own opt-out plus your general right to deletion. Check your local privacy law for a specific statute.',
  };
}

function mockKit(broker: Broker, exposure: Exposure): RemovalKit {
  const j = mockJurisdiction(profile.country, profile.usState);
  const listingUrl = exposure.profileUrl || undefined;
  const fields: ProfileField[] = [
    { label: 'Full name', value: profile.fullName },
    ...(profile.aliases.length ? [{ label: 'Other names', value: profile.aliases.join(', ') }] : []),
    ...(profile.dateOfBirth ? [{ label: 'Date of birth', value: profile.dateOfBirth }] : []),
    ...(profile.emails.length ? [{ label: 'Email', value: profile.emails.join(', ') }] : []),
    ...(profile.phones.length ? [{ label: 'Phone', value: profile.phones.join(', ') }] : []),
    ...(profile.addresses.length
      ? [{ label: 'Address', value: profile.addresses.map((a) => `${a.street}, ${a.city}, ${a.state} ${a.zip}`).join('\n') }]
      : []),
    ...(listingUrl ? [{ label: 'Listing URL', value: listingUrl }] : []),
  ];
  const details = fields.map((f) => (f.value.includes('\n') ? `${f.label}:\n${f.value}` : `${f.label}: ${f.value}`)).join('\n');
  const name = profile.fullName;
  let body: string;
  if (j.style === 'ccpa') {
    body = `To the Privacy Team at ${broker.name},\n\nI am a California resident exercising my rights under the California Consumer Privacy Act, as amended by the California Privacy Rights Act (CCPA/CPRA), Cal. Civ. Code § 1798.100 et seq.\n\nPlease:\n1. Delete all personal information you hold about me (CCPA § 1798.105).\n2. Opt me out of the sale and sharing of my personal information (CCPA § 1798.120) and limit the use of my sensitive personal information.\n3. Direct your service providers and contractors to delete my personal information as well.\n4. Confirm in writing which categories of information you deleted and which you kept, and why.\n\nDetails to help you locate my records:\n${details}\n\nYou must respond within 45 days. Please do not sell or share my information while this request is pending. I do not need to create an account for this request to be honored.\n\nSincerely,\n${name}\n`;
  } else if (j.style === 'gdpr') {
    body = `To the Data Protection Officer at ${broker.name},\n\nI live in ${j.countryName} and I am exercising my right to erasure under Article 17(1) of the ${j.shortLaw}, together with my right to object to processing for direct marketing under Article 21.\n\nPlease:\n1. Erase all personal data you hold about me, including any profile, listing or marketing record.\n2. Stop processing, selling or sharing my personal data. Where you rely on consent, I withdraw it.\n3. Notify any third parties to whom you have disclosed my data that I have requested erasure, as required by Article 19.\n4. Confirm in writing when the erasure is complete.\n\nDetails to help you identify me:\n${details}\n\nUnder the ${j.shortLaw} you must respond without undue delay and within one month (and may extend by two further months only if you tell me why). If you refuse, please explain your reasons and tell me how to complain to the ${j.authority}. I understand I may also complain to a supervisory authority directly.\n\nSincerely,\n${name}\n`;
  } else {
    body = `To the Privacy Team at ${broker.name},\n\nI live in ${j.countryName} and I am requesting the deletion of my personal information under ${j.law}, specifically ${j.citation}.\n\nPlease:\n1. Delete all personal information you hold about me, including any profile, listing or marketing record.\n2. Stop selling, sharing or otherwise processing my personal information.\n3. Tell me whether you have shared my data with anyone else and, if so, ask them to delete it too.\n4. Confirm in writing when this is done.\n\nDetails to help you identify me:\n${details}\n\nPlease respond within ${j.deadlineDays} days. If you do not respond or refuse without a valid reason, I intend to complain to ${j.authority}.\n\nSincerely,\n${name}\n`;
  }
  const submittedDate = exposure.submittedAt ? exposure.submittedAt.slice(0, 10) : 'recently';
  const refLine = exposure.confirmationRef ? `Confirmation reference: ${exposure.confirmationRef}\n` : '';
  const legalDeadline = exposure.submittedAt
    ? iso(new Date(new Date(exposure.submittedAt).getTime() + j.deadlineDays * 86_400_000)).slice(0, 10)
    : null;
  return {
    brokerId: broker.id,
    brokerName: broker.name,
    category: broker.category,
    optOutUrl: broker.optOutUrl,
    website: broker.website,
    method: broker.method,
    email: broker.email,
    searchUrl: broker.searchUrl,
    steps: broker.steps,
    requirements: broker.requirements,
    avgDays: broker.avgDays,
    followUpDays: broker.followUpDays,
    difficulty: broker.difficulty,
    notes: broker.notes,
    legalBasis: j.law,
    legalSummary: j.summary,
    legalCitation: j.citation,
    authority: j.authority,
    authorityUrl: j.authorityUrl,
    deadlineDays: j.deadlineDays,
    jurisdictionCode: j.code,
    countryName: j.countryName,
    emailSubject: `Personal data deletion request - ${name}`,
    emailBody: body,
    escalationSubject: `Follow-up: overdue personal data deletion request - ${name}`,
    escalationBody: `To the Privacy Team at ${broker.name},\n\nI am following up on my personal data deletion request submitted on ${submittedDate}.\n${refLine}\nPlease confirm within 7 days that my data has been deleted and is no longer being processed.\n\nIf I do not receive a satisfactory response, I will file a complaint with the ${j.authority}${j.authorityUrl ? ` (${j.authorityUrl})` : ''}.\n\nSincerely,\n${name}\n`,
    profileFields: fields,
    listingUrl: listingUrl ?? null,
    legalDeadline,
  };
}

function computeDashboard(): Dashboard {
  const now = new Date().toISOString();
  const exposed = exposures.filter((e) => e.status === 'exposed').length;
  const submitted = exposures.filter((e) => e.status === 'submitted').length;
  const removed = exposures.filter((e) => e.status === 'removed').length;
  const relisted = exposures.filter((e) => e.status === 'relisted').length;
  const total = exposures.length;
  const any = total > 0 || checks.length > 0 || !!settings.lastScanAt;
  const j = mockJurisdiction(profile.country, profile.usState);
  const recommendedTotal = BROKERS.filter((b) => recommended(b, profile.country, profile.usState)).length;
  const due = exposures.filter((e) => e.status === 'submitted' && e.followUpAt && e.followUpAt <= now).length;

  let score = 50;
  let label = 'Unscanned';
  let note = 'Run your first scan to see where you stand.';
  if (any) {
    score = Math.max(5, 100 - Math.min(60, (exposed + relisted) * 12) - Math.min(16, submitted * 4));
    label = score >= 90 ? 'Off the radar' : score >= 75 ? 'Mostly private' : score >= 50 ? 'Still exposed' : 'Wide open';
    note = total === 0
      ? 'Nothing matched your profile on the sites checked so far.'
      : exposed + relisted === 0 && submitted === 0
        ? 'Every listing you found has been removed. Re-check regularly for re-listings.'
        : `Based on ${total} listing(s) found and ${submitted} request(s) in progress.`;
  }

  const firstRelisted = exposures.find((e) => e.status === 'relisted');
  const firstExposed = exposures.find((e) => e.status === 'exposed');
  const unchecked = BROKERS.filter(
    (b) => recommended(b, profile.country, profile.usState) && !checks.some((c) => c.brokerId === b.id) && !exposures.some((e) => e.brokerId === b.id),
  ).length;

  let nextAction: NextAction;
  if (!any) {
    nextAction = { kind: 'scan', title: 'Find out where you are listed', body: 'Run an automatic check on sites that allow it, then use guided browser checks for the rest.', cta: 'Run auto-scan', target: 'scan', exposureId: null, brokerId: null };
  } else if (firstRelisted) {
    nextAction = { kind: 'refile', title: `${brokerById(firstRelisted.brokerId).name} has listed you again`, body: 'A profile you removed has re-appeared. The removal kit is ready - file it again and keep the confirmation.', cta: 'File again', target: 'exposures', exposureId: firstRelisted.id, brokerId: firstRelisted.brokerId };
  } else if (firstExposed) {
    const name = brokerById(firstExposed.brokerId).name;
    nextAction = { kind: 'file', title: submitted === 0 ? 'Your first opt-out is ready' : `${name} still needs a removal request`, body: `Your profile is listed on ${name}. Open the removal kit, submit their form and mark it done.`, cta: 'Open removal kit', target: 'exposures', exposureId: firstExposed.id, brokerId: firstExposed.brokerId };
  } else if (submitted > 0) {
    nextAction = { kind: 'waiting', title: `${submitted} request${submitted === 1 ? '' : 's'} in flight`, body: 'Your requests are with the brokers now. Unlisted keeps track of when to check back so nothing gets forgotten.', cta: 'View requests', target: 'exposures', exposureId: null, brokerId: null };
  } else if (unchecked > 0) {
    nextAction = { kind: 'check', title: 'There are more places to check', body: `${unchecked} broker${unchecked === 1 ? '' : 's'} recommended for ${j.countryName} have not been checked yet. Guided browser checks take about a minute each.`, cta: 'Open Find me', target: 'brokers', exposureId: null, brokerId: null };
  } else {
    nextAction = { kind: 'rescan', title: 'You are clear on the sites checked so far', body: 'Brokers refresh their databases all the time and removed listings can return. Re-check now and then to keep it that way.', cta: 'Review brokers', target: 'brokers', exposureId: null, brokerId: null };
  }

  return {
    firstName: profile.fullName.split(/\s+/)[0] || 'there',
    score,
    scoreLabel: label,
    scoreNote: note,
    exposed,
    submitted,
    removed,
    relisted,
    totalExposures: total,
    dueFollowups: due,
    brokersTotal: BROKERS.length,
    recommendedTotal,
    brokersChecked: checks.length,
    autoBrokers: BROKERS.filter((b) => b.autoScan).length,
    lastScanAt: settings.lastScanAt,
    nextAction,
    recentEvents: [...events].sort((a, b) => b.ts.localeCompare(a.ts)).slice(0, 8),
    jurisdiction: j,
  };
}

function addEvent(exposureId: string | null, brokerId: string | null, kind: string, message: string) {
  events.push({ id: nextEventId++, exposureId, brokerId, ts: new Date().toISOString(), kind, message });
}

function findExposure(id: string): Exposure {
  const e = exposures.find((x) => x.id === id);
  if (!e) throw new Error('That exposure no longer exists.');
  return e;
}

function refreshExposureOrder() {
  exposures = [...exposures].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

const STATE_ABBR: Record<string, string> = {
  California: 'CA', Texas: 'TX', 'New York': 'NY', Ontario: 'ON', 'New South Wales': 'NSW',
  'British Columbia': 'BC', Queensland: 'QLD', Victoria: 'VIC',
};
function stateAbbr(s: string): string {
  const t = s.trim();
  if (t.length === 2) return t.toUpperCase();
  return STATE_ABBR[t] ?? t.toUpperCase();
}

function mockSearchUrl(broker: Broker): string {
  if (!broker.searchUrl) {
    throw new Error(`${broker.name} does not offer a direct search link. Open their website and search there.`);
  }
  const nameParts = profile.fullName.trim().split(/\s+/);
  const first = nameParts[0] || '';
  const last = nameParts.slice(1).join(' ');
  if (!first || !last) throw new Error('Add your full name in Vault first.');
  const addr = profile.addresses.find((a) => a.street || a.city || a.state || a.zip);
  const city = addr?.city.trim() ?? '';
  const state = addr?.state.trim() ?? '';
  const abbr = stateAbbr(state);
  const zip = addr?.zip.trim() ?? '';
  const cityState = city && abbr ? `${city}, ${abbr}` : city || abbr;
  const name = `${first} ${last}`;
  const nameHyphen = `${first}-${last}`.replace(/\s+/g, '-');
  const cityHyphen = city.replace(/\s+/g, '-');
  const tokenMap: Record<string, string> = {
    First: first, Last: last, Name: name, NameLower: name.toLowerCase(),
    NameHyphen: nameHyphen, NameHyphenLower: nameHyphen.toLowerCase(),
    City: city, CityLower: city.toLowerCase(), CityHyphen: cityHyphen, CityHyphenLower: cityHyphen.toLowerCase(),
    CityState: cityState, CityStateZip: `${cityState} ${zip}`.trim(),
    CityStateHyphen: `${cityHyphen}-${abbr}`, CityStateLowerHyphen: `${cityHyphen}-${abbr}`.toLowerCase(),
    State: state, StateAbbr: abbr, StateAbbrLower: abbr.toLowerCase(), Zip: zip,
    Phone: (profile.phones[0] || '').replace(/[^\d+]/g, ''), Email: profile.emails[0] || '',
  };
  let out = broker.searchUrl;
  for (const [k, v] of Object.entries(tokenMap)) {
    out = out.split(`{${k}}`).join(encodeURIComponent(v));
  }
  const leftover = out.match(/\{[A-Za-z]+\}/);
  if (leftover) {
    throw new Error(`Add your city, state and ZIP in Vault so ${broker.name} searches can be pre-filled.`);
  }
  return out;
}

function mockCsv(): string {
  const esc = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const header = 'Broker,Status,Profile URL,Matched info,Found,Submitted,Follow up,Removed,Confirmation ref,Note';
  const rows = exposures.map((e) => {
    const name = BROKERS.find((b) => b.id === e.brokerId)?.name ?? e.brokerId;
    return [name, e.status, e.profileUrl ?? '', e.matchedFields.join('; '), e.foundAt, e.submittedAt ?? '', e.followUpAt ?? '', e.resolvedAt ?? '', e.confirmationRef, e.note].map(esc).join(',');
  });
  return [header, ...rows].join('\n') + '\n';
}

function mockLogExposure(args: Record<string, unknown>): Exposure {
  const brokerId = String(args.brokerId);
  const broker = brokerById(brokerId);
  const url = typeof args.profileUrl === 'string' && args.profileUrl.trim() ? args.profileUrl.trim() : null;
  if (url && !/^https?:\/\//.test(url)) throw new Error('A profile link must start with http:// or https://.');
  const now = iso(new Date());
  if (url) {
    const existing = exposures.find((e) => e.brokerId === brokerId && e.profileUrl === url);
    if (existing) {
      if (existing.status === 'removed') {
        existing.status = 'relisted';
        existing.resolvedAt = null;
        existing.submittedAt = null;
        existing.followUpAt = null;
        existing.updatedAt = now;
        addEvent(existing.id, brokerId, 'relisted', `Profile re-appeared on ${broker.name}.`);
      }
      refreshExposureOrder();
      return existing;
    }
  }
  const fields = Array.isArray(args.matchedFields) && args.matchedFields.length
    ? (args.matchedFields as string[])
    : ['You confirmed this profile'];
  const e: Exposure = {
    id: `exp-${Date.now()}`,
    brokerId,
    profileUrl: url,
    status: 'exposed',
    confidence: typeof args.confidence === 'number' && args.confidence > 0 ? args.confidence : 100,
    matchedFields: fields,
    source: typeof args.source === 'string' ? args.source : 'guided',
    note: typeof args.note === 'string' ? args.note.trim() : '',
    confirmationRef: '',
    foundAt: now,
    submittedAt: null,
    followUpAt: null,
    resolvedAt: null,
    updatedAt: now,
  };
  exposures.unshift(e);
  const chk = checks.find((c) => c.brokerId === brokerId);
  if (chk) { chk.result = 'found'; chk.lastCheckedAt = now; chk.detail = 'Listing logged by you'; }
  else checks.unshift({ brokerId, lastCheckedAt: now, result: 'found', detail: 'Listing logged by you' });
  addEvent(e.id, brokerId, 'found', `You logged a listing on ${broker.name}.`);
  return e;
}

// Deliberately loose: the demo backend returns `any` so commands can be typed at call sites.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function out<T = unknown>(value: unknown): any {
  return value;
}

export async function mockInvoke<T>(cmd: string, args: Record<string, unknown> = {}): Promise<T> {
  const delay = (ms: number) => new Promise<void>((res) => setTimeout(res, ms));

  switch (cmd) {
    case 'vault_status':
      return out<VaultStatus>({ exists: vaultExists, unlocked });
    case 'create_vault': {
      const pw = String(args.password ?? '');
      const p = args.profile as Profile;
      if (pw.length < 8) throw new Error('Use a password with at least 8 characters.');
      if (!p.fullName?.trim()) throw new Error('Add your full name first.');
      vaultExists = true;
      unlocked = true;
      profile = { ...demoProfile(), ...p, aliases: p.aliases ?? [], emails: p.emails ?? [], phones: p.phones ?? [], addresses: p.addresses ?? [], updatedAt: iso(new Date()) };
      exposures = [];
      checks = [];
      events = [];
      settings = { ...defaultSettings(), lastScanAt: null };
      return out<VaultStatus>({ exists: true, unlocked: true });
    }
    case 'unlock_vault': {
      const pw = String(args.password ?? '');
      if (!vaultExists) throw new Error('No vault found on this computer.');
      if (!pw.trim()) throw new Error('Enter your password.');
      if (pw.toLowerCase() === 'wrong') throw new Error('Incorrect password.');
      unlocked = true;
      return out<VaultStatus>({ exists: true, unlocked: true });
    }
    case 'lock_vault':
      unlocked = false;
      return out<void>(undefined);
    case 'get_profile':
      if (!unlocked) throw new Error('Unlock your vault first.');
      return out<Profile>({ ...profile });
    case 'save_profile': {
      if (!unlocked) throw new Error('Unlock your vault first.');
      const p = args.profile as Profile;
      if (!p.fullName?.trim()) throw new Error('Add your full name first.');
      profile = { ...p, country: (p.country || 'US').toUpperCase(), usState: (p.usState || '').toUpperCase(), updatedAt: iso(new Date()) };
      return out<Profile>({ ...profile });
    }
    case 'reset_all_data':
      vaultExists = false;
      unlocked = false;
      profile = { fullName: '', aliases: [], dateOfBirth: '', emails: [], phones: [], addresses: [], country: 'US', usState: '', updatedAt: '' };
      exposures = [];
      checks = [];
      events = [];
      settings = defaultSettings();
      settings.lastScanAt = null;
      return out<void>(undefined);
    case 'get_app_info':
      return out({ version: '0.2.2', dataDir: 'C:\\Users\\you\\AppData\\Roaming\\com.issacjohn.unlisted', platform: 'windows' });
    case 'list_brokers':
      return out(BROKERS);
    case 'broker_registry_status':
      return out(registryStatusObj(false, 'The site list is loaded from your registry folder.'));
    case 'update_broker_registry': {
      await delay(600);
      mockRegistryCheckedAt = iso(new Date());
      const force = args.force === true;
      return out(
        registryStatusObj(
          false,
          force
            ? `Site list is up to date (v${REGISTRY_INDEX.version}, ${BROKERS.length} sites).`
            : 'Site list is up to date.',
        ),
      );
    }
    case 'list_exposures':
      return out([...exposures].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)));
    case 'list_broker_checks':
      return out([...checks]);
    case 'list_events': {
      const limit = typeof args.limit === 'number' ? args.limit : 30;
      return out([...events].sort((a, b) => b.ts.localeCompare(a.ts)).slice(0, limit));
    }
    case 'get_dashboard':
      if (!unlocked) throw new Error('Unlock your vault first.');
      return out(computeDashboard());
    case 'run_auto_scan': {
      if (!unlocked) throw new Error('Unlock your vault first.');
      await delay(700);
      const now = iso(new Date());
      const chk = checks.find((c) => c.brokerId === 'spokeo');
      if (chk) { chk.lastCheckedAt = now; chk.result = 'found'; chk.detail = '1 matching profile'; }
      else checks.unshift({ brokerId: 'spokeo', lastCheckedAt: now, result: 'found', detail: '1 matching profile' });
      settings.lastScanAt = now;
      const message = 'Scan finished: 1 listing already tracked, nothing new found.';
      addEvent(null, null, 'scan', message);
      const summary: ScanSummary = {
        startedAt: now,
        finishedAt: now,
        checked: 1,
        found: 0,
        blocked: 0,
        results: [{ brokerId: 'spokeo', outcome: 'found', foundCount: 1, message: '1 matching profile already tracked' }],
        message,
      };
      return out(summary);
    }
    case 'lookup_postcode': {
      const country = String(args.country ?? '').trim().toUpperCase();
      const rawPostcode = String(args.postcode ?? '').trim().toUpperCase();
      if (country.length !== 2) throw new Error('Choose a country first.');
      if (!rawPostcode) throw new Error('Enter a postcode first.');
      await delay(320);
      const us: Record<string, [string, string, string]> = {
        '94606': ['Oakland', 'California', 'CA'],
        '90210': ['Beverly Hills', 'California', 'CA'],
        '94103': ['San Francisco', 'California', 'CA'],
        '10001': ['New York', 'New York', 'NY'],
        '78701': ['Austin', 'Texas', 'TX'],
        '60601': ['Chicago', 'Illinois', 'IL'],
        '33101': ['Miami', 'Florida', 'FL'],
        '98101': ['Seattle', 'Washington', 'WA'],
        '80202': ['Denver', 'Colorado', 'CO'],
        '30301': ['Atlanta', 'Georgia', 'GA'],
        '02108': ['Boston', 'Massachusetts', 'MA'],
        '19103': ['Philadelphia', 'Pennsylvania', 'PA'],
        '20001': ['Washington', 'District of Columbia', 'DC'],
        '89101': ['Las Vegas', 'Nevada', 'NV'],
        '85001': ['Phoenix', 'Arizona', 'AZ'],
        '37201': ['Nashville', 'Tennessee', 'TN'],
      };
      const ca: Record<string, [string, string, string]> = {
        K1A: ['Ottawa', 'Ontario', 'ON'],
        M5V: ['Downtown Toronto', 'Ontario', 'ON'],
        V6B: ['Vancouver', 'British Columbia', 'BC'],
        H2Y: ['Montreal', 'Quebec', 'QC'],
      };
      const gb: Record<string, [string, string, string]> = {
        SW1A: ['Westminster', 'England', 'ENG'],
        M1: ['Manchester', 'England', 'ENG'],
        EH1: ['Edinburgh', 'Scotland', 'SCT'],
      };
      const misc: Record<string, [string, string, string]> = {
        'DE|10115': ['Berlin', 'Berlin', 'BE'],
        'DE|80331': ['Munich', 'Bavaria', 'BY'],
        'AU|2000': ['Sydney', 'New South Wales', 'NSW'],
        'AU|3000': ['Melbourne', 'Victoria', 'VIC'],
        'IN|110001': ['New Delhi', 'Delhi', 'DL'],
        'FR|75001': ['Paris', 'Ile-de-France', 'IDF'],
        'NL|1012': ['Amsterdam', 'North Holland', 'NH'],
      };
      let hit: [string, string, string] | undefined;
      if (country === 'US') {
        hit = us[rawPostcode.replace(/\D/g, '').slice(0, 5)];
      } else if (country === 'CA') {
        hit = ca[rawPostcode.replace(/[^A-Z0-9]/g, '').slice(0, 3)];
      } else if (country === 'GB') {
        const compact = rawPostcode.replace(/\s+/g, '');
        const outward = rawPostcode.includes(' ')
          ? rawPostcode.split(' ')[0]
          : compact.length > 3
            ? compact.slice(0, compact.length - 3)
            : compact;
        hit = gb[outward];
      } else if (country === 'NL') {
        hit = misc[`NL|${rawPostcode.replace(/\D/g, '').slice(0, 4)}`];
      } else {
        hit = misc[`${country}|${rawPostcode.replace(/\s+/g, '')}`];
      }
      if (!hit) {
        throw new Error('No match found for that postcode. Check it, or enter your city and state manually.');
      }
      return out<PostcodeLookup>({
        city: hit[0],
        state: hit[1],
        stateAbbr: hit[2],
        country,
        source: 'offline',
      });
    }
    case 'build_search_url':
      return out(mockSearchUrl(brokerById(String(args.brokerId))));
    case 'log_exposure':
      if (!unlocked) throw new Error('Unlock your vault first.');
      return out(mockLogExposure(args));
    case 'mark_not_listed': {
      const brokerId = String(args.brokerId);
      const broker = brokerById(brokerId);
      const now = iso(new Date());
      const check: BrokerCheck = { brokerId, lastCheckedAt: now, result: 'clear', detail: 'Checked in browser - not listed' };
      const existing = checks.find((c) => c.brokerId === brokerId);
      if (existing) Object.assign(existing, check);
      else checks.unshift(check);
      addEvent(null, brokerId, 'clear', `Checked ${broker.name} in your browser - no listing found.`);
      return out(check);
    }
    case 'get_exposure_detail': {
      if (!unlocked) throw new Error('Unlock your vault first.');
      const e = findExposure(String(args.id));
      const broker = brokerById(e.brokerId);
      const evs = events.filter((ev) => ev.exposureId === e.id).sort((a, b) => b.ts.localeCompare(a.ts));
      return out<ExposureDetail>({ exposure: { ...e }, events: evs, kit: mockKit(broker, e) });
    }
    case 'mark_submitted': {
      const e = findExposure(String(args.id));
      const broker = brokerById(e.brokerId);
      if (e.status === 'removed') throw new Error("This profile is already removed. Use 'It's back' first if it has been re-listed.");
      const now = iso(new Date());
      e.status = 'submitted';
      e.submittedAt = now;
      e.followUpAt = iso(new Date(Date.now() + broker.followUpDays * 86_400_000));
      e.resolvedAt = null;
      e.updatedAt = now;
      if (typeof args.confirmationRef === 'string') e.confirmationRef = args.confirmationRef.trim();
      if (typeof args.note === 'string') e.note = args.note.trim();
      addEvent(e.id, e.brokerId, 'submitted', `Opt-out submitted to ${broker.name}${e.confirmationRef ? ` (ref: ${e.confirmationRef})` : ''}.`);
      refreshExposureOrder();
      return out({ ...e });
    }
    case 'mark_removed': {
      const e = findExposure(String(args.id));
      const now = iso(new Date());
      e.status = 'removed';
      e.resolvedAt = now;
      e.followUpAt = null;
      e.updatedAt = now;
      if (typeof args.note === 'string' && args.note.trim()) e.note = args.note.trim();
      addEvent(e.id, e.brokerId, 'removed', `Removal confirmed for ${brokerById(e.brokerId).name}.`);
      refreshExposureOrder();
      return out({ ...e });
    }
    case 'mark_relisted': {
      const e = findExposure(String(args.id));
      const now = iso(new Date());
      e.status = 'relisted';
      e.resolvedAt = null;
      e.submittedAt = null;
      e.followUpAt = null;
      e.updatedAt = now;
      addEvent(e.id, e.brokerId, 'relisted', `${brokerById(e.brokerId).name} is listing this profile again.`);
      refreshExposureOrder();
      return out({ ...e });
    }
    case 'update_exposure_note': {
      const e = findExposure(String(args.id));
      e.note = String(args.note ?? '').trim();
      e.updatedAt = iso(new Date());
      refreshExposureOrder();
      return out({ ...e });
    }
    case 'delete_exposure': {
      const e = findExposure(String(args.id));
      exposures = exposures.filter((x) => x.id !== e.id);
      events = events.filter((ev) => ev.exposureId !== e.id);
      const broker = brokerById(e.brokerId);
      addEvent(null, broker.id, 'deleted', `Removed a ${broker.name} entry from your list.`);
      return out<void>(undefined);
    }
    case 'verify_exposure': {
      const e = findExposure(String(args.id));
      const broker = brokerById(e.brokerId);
      if (!broker.autoScan) throw new Error(`${broker.name} does not allow automated checks. Check in your browser, then mark it removed or re-listed.`);
      await delay(700);
      const now = iso(new Date());
      if (e.status === 'removed' || e.status === 'relisted') {
        e.status = 'relisted'; e.resolvedAt = null; e.submittedAt = null; e.followUpAt = null;
      } else if (e.status === 'submitted') {
        e.followUpAt = iso(new Date(Date.now() + 7 * 86_400_000));
      }
      e.updatedAt = now;
      addEvent(e.id, e.brokerId, 'still_listed', `Still listed on ${broker.name} as of today.`);
      refreshExposureOrder();
      return out({ exposure: { ...e }, outcome: 'found', message: `Still listed on ${broker.name}.` });
    }
    case 'exposure_report_csv':
      return out(mockCsv());
    case 'get_settings':
      return out({ ...settings });
    case 'save_settings': {
      const incoming = args.settings as Settings;
      settings = {
        ...settings,
        rescanDays: Math.min(365, Math.max(1, incoming.rescanDays || 14)),
        autoCheckUpdates: !!incoming.autoCheckUpdates,
        updateRepo: (incoming.updateRepo || settings.updateRepo).trim(),
        skippedVersion: incoming.skippedVersion?.trim() || null,
      };
      return out({ ...settings });
    }
    case 'check_for_updates': {
      await delay(450);
      const updateDemo = demoMode === 'update';
      const info: UpdateInfo = updateDemo
        ? {
            checked: true,
            current: '0.2.2',
            latest: '0.3.0',
            available: true,
            notes:
              'Unlisted 0.3.0\n\nNew\n- Auto mode: automatic find and verify, one-click Unsubscribe\n- Inbox unsubscribes: link your email to find and leave mailing lists\n- More country lists imported from public data broker registries\n\nFixed\n- Follow-up dates respect your local timezone\n- Better matching for alternate names on listings',
            publishedAt: new Date(Date.now() - 3 * 3_600_000).toISOString(),
            htmlUrl: 'https://github.com/issacjohn/unlisted/releases/tag/v0.3.0',
            assetName: 'Unlisted_0.3.0_x64-setup.exe',
            assetUrl: 'https://github.com/issacjohn/unlisted/releases/download/v0.3.0/Unlisted_0.3.0_x64-setup.exe',
            skipped: settings.skippedVersion === '0.3.0',
            error: null,
            checkedAt: iso(new Date()),
          }
        : {
            checked: true,
            current: '0.2.2',
            latest: '0.2.2',
            available: false,
            notes:
              'Unlisted 0.2.2\n\n- Fix: For you India now shows all 31 sites (21 India + 10 global)\n- App updates upgrade stale bundled country lists automatically\n- Registry format accepts two-letter country codes for future country files\n- 662 real sites across 8 country files, updated from GitHub',
            publishedAt: ago(1),
            htmlUrl: 'https://github.com/issacjohn/unlisted/releases',
            assetName: null,
            assetUrl: null,
            skipped: false,
            error: null,
            checkedAt: iso(new Date()),
          };
      settings.lastUpdateCheck = info.checkedAt;
      return out(info);
    }
    case 'skip_version': {
      settings.skippedVersion = typeof args.version === 'string' && args.version.trim() ? args.version.trim() : null;
      return out({ ...settings });
    }
    case 'install_update':
      throw new Error('Updates install automatically in the desktop app. Use the release link in this browser preview.');
    case 'open_url': {
      const url = String(args.url ?? '');
      if (!/^(https?:\/\/|mailto:)/.test(url)) throw new Error('Only web and email links can be opened.');
      window.open(url, '_blank', 'noopener,noreferrer');
      return out<void>(undefined);
    }
    default:
      throw new Error(`Unknown command: ${cmd}`);
  }
}
