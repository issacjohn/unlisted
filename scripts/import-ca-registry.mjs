#!/usr/bin/env node
/**
 * Imports the California CPPA Data Broker Registry (a public record) into
 * registry/US-registered.json as lightweight "data-broker" directory entries.
 *
 * Usage:
 *   node scripts/import-ca-registry.mjs [--csv local.csv] [--date YYYY-MM-DD]
 *
 * Every row becomes a generic CCPA/CPRA deletion target. Only verified URLs
 * from the filing are used (primary website / consumer-rights page / email).
 * Nothing is invented: rows without a usable https website are skipped.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REGISTRY_URL = 'https://cppa.ca.gov/data_broker_registry/registry.csv';
const args = process.argv.slice(2);
const getArg = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : null;
};
const csvPath = getArg('--csv');
const snapshotDate = getArg('--date') || new Date().toISOString().slice(0, 10);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cur = '';
  let inQuotes = false;
  const t = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (inQuotes) {
      if (c === '"') {
        if (t[i + 1] === '"') {
          cur += '"';
          i++;
        } else inQuotes = false;
      } else cur += c;
    } else if (c === '"') inQuotes = true;
    else if (c === ',') {
      row.push(cur);
      cur = '';
    } else if (c === '\n') {
      row.push(cur);
      rows.push(row);
      row = [];
      cur = '';
    } else if (c !== '\r') cur += c;
  }
  if (cur.length || row.length) {
    row.push(cur);
    rows.push(row);
  }
  return rows.filter((r) => r.some((cell) => cell.trim() !== ''));
}

const clean = (s) =>
  String(s ?? '')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .trim();

function firstUrl(raw) {
  const text = clean(raw);
  if (!text) return null;
  const match = text.match(/https?:\/\/[^\s,;"'<>]+/i);
  if (match) return match[0].replace(/[.)\]]+$/, '');
  // Bare domain like "example.com/privacy"
  if (/^[a-z0-9][a-z0-9.-]*\.[a-z]{2,}(\/[^\s]*)?$/i.test(text)) {
    return `https://${text}`;
  }
  return null;
}

function toHttps(raw) {
  const url = firstUrl(raw);
  if (!url) return null;
  let u;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (!u.hostname || !u.hostname.includes('.')) return null;
  u.protocol = 'https:';
  u.hash = '';
  return u.href.replace(/\/$/, '');
}

function firstEmail(raw) {
  const text = clean(raw);
  const match = text.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/);
  return match ? match[0].toLowerCase() : null;
}

function slugify(text) {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

const SOCIAL_HOSTS = new Set([
  'facebook.com', 'www.facebook.com', 'linkedin.com', 'www.linkedin.com', 'x.com', 'twitter.com',
  'www.twitter.com', 'instagram.com', 'www.instagram.com', 'youtube.com', 'www.youtube.com',
  'tiktok.com', 'www.tiktok.com',
]);

async function main() {
  let text;
  if (csvPath) {
    text = fs.readFileSync(csvPath, 'utf8');
  } else {
    const resp = await fetch(REGISTRY_URL, {
      headers: { 'User-Agent': 'Unlisted-Registry-Importer/1.0' },
    });
    if (!resp.ok) throw new Error(`Could not download the California registry (HTTP ${resp.status}).`);
    text = await resp.text();
  }
  const rows = parseCsv(text);
  if (rows.length < 2) throw new Error('The CSV has no data rows.');

  // Locate the header row and map the columns we need.
  const headerIndex = rows.findIndex((r) => r.some((c) => /data broker name/i.test(c)));
  if (headerIndex < 0) throw new Error('Could not find the header row.');
  const header = rows[headerIndex].map((h) => clean(h).toLowerCase());
  const findCol = (test) => header.findIndex(test);
  const col = {
    id: findCol((h) => /broker\s*id/.test(h)),
    name: findCol((h) => h.startsWith('data broker name')),
    dba: findCol((h) => h.includes('doing business as')),
    website: findCol((h) => h.includes('primary website') && !h.includes('consumer privacy rights')),
    email: findCol((h) => h.includes('contact email')),
    rights: findCol((h) => h.includes('consumer privacy rights')),
  };
  if (col.name < 0) throw new Error('Could not map the broker name column.');
  if (col.website < 0) throw new Error('Could not map the website column.');
  console.log('Mapped columns:', col);

  const entries = [];
  const seenIds = new Set();
  const seenDomains = new Map();
  const stats = { rows: 0, kept: 0, skippedNoWebsite: 0, skippedSocial: 0, skippedDuplicate: 0 };

  for (let r = headerIndex + 1; r < rows.length; r++) {
    const row = rows[r];
    const cell = (i) => (i >= 0 ? clean(row[i]) : '');
    const name = cell(col.name);
    if (!name) continue;
    stats.rows += 1;
    const dba = cell(col.dba);
    const email = firstEmail(cell(col.email));
    const rightsUrl = toHttps(cell(col.rights));
    let website = toHttps(cell(col.website));

    let host = '';
    try {
      host = website ? new URL(website).hostname.toLowerCase() : '';
    } catch {
      host = '';
    }
    if (website && SOCIAL_HOSTS.has(host)) {
      // Prefer the consumer-rights page when the filing only lists a social profile.
      if (rightsUrl) {
        website = rightsUrl;
        host = new URL(website).hostname.toLowerCase();
      } else {
        stats.skippedSocial += 1;
        continue;
      }
    }
    if (!website) {
      if (rightsUrl) {
        website = rightsUrl;
        host = new URL(website).hostname.toLowerCase();
      } else {
        stats.skippedNoWebsite += 1;
        continue;
      }
    }
    if (seenDomains.has(host)) {
      stats.skippedDuplicate += 1;
      continue;
    }
    seenDomains.set(host, name);

    const brokerId = cell(col.id);
    let base = slugify(brokerId ? `ca-reg-${brokerId}` : `ca-reg-${name}`) || 'ca-reg-broker';
    let id = base;
    let n = 2;
    while (seenIds.has(id)) id = `${base.slice(0, 58)}-${n++}`;
    seenIds.add(id);

    const optOutUrl = rightsUrl || website;
    const notes =
      `Registered in the California CPPA Data Broker Registry (snapshot ${snapshotDate})` +
      `${dba && dba.toLowerCase() !== name.toLowerCase() ? ` as "${dba}"` : ''}. ` +
      'Registered data brokers must honor CCPA/CPRA deletion and opt-out requests. ' +
      "There may be no dedicated people-search page — use the broker's privacy request route and keep the confirmation.";

    entries.push({
      id,
      name: name.slice(0, 140),
      category: 'data-broker',
      regions: ['US'],
      usStates: ['CA'],
      website,
      searchUrl: null,
      optOutUrl,
      method: email ? 'form_or_email' : 'form',
      email: email || null,
      autoScan: false,
      adapter: null,
      avgDays: 45,
      followUpDays: 45,
      difficulty: 'moderate',
      requirements: ['Your name and contact details', 'California residency', 'CCPA/CPRA 45-day response window'],
      steps: [
        `Open ${name}'s consumer privacy page with the "Open opt-out page" button.`,
        'Look for "Do Not Sell or Share My Personal Information", "Delete My Data" or a privacy request form.',
        'Submit your name, email and California residency. If there is no form, copy the law-cited deletion email and send it to their privacy contact.',
        'Keep the confirmation. Registered data brokers have 45 days to respond under CCPA/CPRA.',
      ],
      notes,
    });
  }

  entries.sort((a, b) => a.name.localeCompare(b.name));
  const outFile = path.join(root, 'registry', 'US-registered.json');
  fs.writeFileSync(outFile, JSON.stringify(entries, null, 2) + '\n');

  // Make sure the folder index lists the new file.
  const indexPath = path.join(root, 'registry', 'index.json');
  const index = JSON.parse(fs.readFileSync(indexPath, 'utf8'));
  if (!index.files.includes('US-registered.json')) {
    const usIdx = index.files.indexOf('US.json');
    index.files.splice(usIdx >= 0 ? usIdx + 1 : index.files.length, 0, 'US-registered.json');
    fs.writeFileSync(indexPath, JSON.stringify(index, null, 2) + '\n');
  }

  console.log('Stats:', stats);
  console.log(`Wrote ${entries.length} registered data brokers to registry/US-registered.json`);
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
