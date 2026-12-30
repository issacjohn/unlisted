# Unlisted

**Get yourself off data broker sites — locally, privately, from any country.**

Unlisted is a free, local-first desktop app (Rust + Tauri, React UI) that finds your profiles on
people-search and data broker sites, prepares the opt-out, tracks every request until it is
removed, and catches re-listings so they don't come back quietly.

No account. No cloud. No telemetry. Your identity profile is encrypted on your computer.

[**Download the Windows installer (latest release)**](https://github.com/issacjohn/unlisted/releases/latest) · [How updates work](#updates) · [How opt-out works](#how-opt-out-works)

![Unlisted overview](docs/screenshots/02-overview.png)

## How opt-out works

Removing yourself from data brokers is not one button — it is the same five-step loop repeated
across many companies. Unlisted makes the loop fast and keeps it from being forgotten:

1. **Find.** Where a site allows automated checks (Spokeo today), Unlisted scans it and matches
   only strong hits — your name **plus** a matching city, ZIP or street. Most brokers block bots
   (Cloudflare/Akamai return 403), so for those **guided checks** open a pre-filled search in your
   real browser and you confirm which profile is actually you. You can also log any listing
   manually.
2. **Prepare the removal kit.** Every listing gets the broker's own opt-out page, what they will
   ask for, expected turnaround, difficulty, broker-specific gotchas, and a ready-to-send
   **deletion email** written under the privacy law that applies where *you* live — with the
   regulator you can complain to if they ignore you.
3. **File it yourself, safely.** Unlisted opens the opt-out page (or your email app) in your
   browser. It never submits forms behind your back and never tries to bypass CAPTCHAs or
   email-verification. You stay in control of what is sent.
4. **Track deadlines.** After you mark a request submitted (with its confirmation reference),
   Unlisted records the date, sets a follow-up date from the broker's typical turnaround, and
   tracks the legal response deadline for your jurisdiction. If the deadline passes, a follow-up
   email citing the law is ready to copy.
5. **Verify and re-file.** Re-scan or re-check later to mark it removed. Brokers refresh their
   databases and removed people often come back — Unlisted detects re-listings (automatically for
   Spokeo, or when you check in the browser), flags them as **Re-listed**, and puts the removal kit
   one click away again.

### What Unlisted does

- Encrypts your vault at rest with **AES-256-GCM** and **Argon2id** key derivation.
- Auto-scans Spokeo via its public results markup; guided browser checks for everything else.
- Reads its site list from a **folder of per-country JSON files** (`registry/`), including **662
  entries**: 33 curated brokers/directories/rights portals with full removal kits, 8 global B2B
  data brokers (Truecaller, Apollo.io, RocketReach, Lusha, ContactOut, Cognism, People Data Labs,
  LeadIQ), **21 India-specific platforms** (JustDial, IndiaMART, Naukri, Hiya, CallApp, 99acres,
  MagicBricks, Quikr, OLX India, Tofler, InstaFinancials, LeadSquared, LeadSetu, Datavanta,
  B2B DataMart, India Biz Data, CIBIL, Experian India, Equifax India, CRIF High Mark,
  ExportersIndia) and **600 registered California data brokers** imported from the public CPPA
  registry — with region-aware recommendations.
- **Site list updates from GitHub:** on first launch the bundled list is copied to the app's
  `registry/` folder; Unlisted checks `github.com/<owner>/<repo>/main/registry` once a day (or when
  you click **Update list** on Find me), validates every entry, and swaps in the new files. If
  GitHub is unreachable or the list is invalid, the saved list stays active. Files are plain JSON
  and can be edited locally too.
- Writes country-aware deletion requests for **45+ jurisdictions** and a sensible fallback for
  every other country.
- **Postcode auto-fill:** type a ZIP / postcode in onboarding or the Vault and the city and
  state/region fill in automatically. US ZIP codes (42,555) and Canadian FSAs are matched
  offline from a bundled dataset; other countries use a postcode lookup (GB outward codes, CA
  FSAs, NL, DE, AU, IN, FR and more). US addresses use a populated State dropdown, and the ZIP
  also sets your US state for CCPA/CPRA wording.
- Tracks every request with an audit timeline, follow-up dates and legal deadlines.
- Exports your exposure report as CSV for your records.
- Checks GitHub releases for updates, shows release notes, lets you skip a version or install
  with one click.
- Has light ("Paper") and dark ("Ink") themes, keyboard-accessible overlays and reduced-motion
  support.

### What it can't do (honestly)

- Erase public records, court records, news articles or content posted by other people.
- Un-leak breached data — change passwords and enable 2FA for that.
- Guarantee a broker complies. It can track deadlines and escalate, but you file the request.
- Replace legal advice. Links and broker processes change; always check a site's opt-out page
  before submitting.

## Works in any country

Your **country of residence** in the Vault drives both which brokers are recommended and which
law your deletion requests cite.

- **Broker recommendations:** each registry entry lists the regions it applies to (`US`, `UK`,
  `EU`, `CA`, `AU/NZ`, `GLOBAL`). "For you" shows your region's sites plus global ones; "All
  regions" shows the full registry. California residents additionally get **California DROP**, the
  state portal that reaches every registered data broker.
- **Country-aware legal requests:** US California (CCPA/CPRA), other US states, UK GDPR, EU/EEA
  GDPR, Switzerland (FADP), Canada (PIPEDA / Law 25), Australia (Privacy Act 1988), New Zealand
  (Privacy Act 2020), Brazil (LGPD), Mexico (LFPDPPP), Japan (APPI), South Korea (PIPA), India
  (DPDP Act 2023), Singapore (PDPA), South Africa (POPIA), Argentina (PDPA 25.326), Chile,
  Colombia, Turkey (KVKK), UAE (PDPL), Saudi Arabia (PDPL), Israel, China (PIPL), Hong Kong,
  Taiwan, Thailand, Indonesia, Philippines, Malaysia, Nigeria (NDPA), Kenya (DPA), Morocco, Egypt,
  Vietnam, Ukraine, Russia, Peru, Uruguay, Costa Rica, Panama, Qatar, Kuwait, Jordan, Ghana,
  Sri Lanka and more — with a generic rights request for any other country.
- **Deadline tracking** uses that jurisdiction's response window (e.g. 30 days for GDPR/UK GDPR,
  45 days for CCPA/CPRA) and names the authority to escalate to.
- **International directories** in the registry: 192.com and UK Phone Book (UK), Canada411 and
  Whitepages Canada (CA), Whitepages Australia (AU), Experian Marketing Services and My Data
  Choices (UK), Your Online Choices (EU/UK), Google Results About You (global), plus cross-border
  US people-search sites that commonly list Canadians.

| Region | Brokers & portals in the registry |
|---|---|
| United States | Spokeo, Whitepages, BeenVerified, TruePeopleSearch, FastPeopleSearch, Nuwber, That'sThem, USPhoneBook, CyberBackgroundChecks, PeekYou, MyLife, Radaris, ClustrMaps, CheckPeople, PeopleFinders, PeopleConnect (Intelius / TruthFinder / Instant Checkmate / US Search), LexisNexis, Acxiom, Epsilon, LiveRamp, ZoomInfo, OptOutPrescreen, California DROP |
| United Kingdom | 192.com, UK Phone Book, Experian Marketing Services, My Data Choices (Sagacity), UK Open Register opt-out |
| Canada | Canada411, Whitepages Canada |
| Australia / NZ | Whitepages Australia |
| EU / UK | Your Online Choices |
| Global | Google Results About You, ZoomInfo |

## Screenshots

| | |
|---|---|
| ![Onboarding](docs/screenshots/01-onboarding.png) **Onboarding** — create the encrypted vault | ![ZIP auto-fill](docs/screenshots/01b-onboarding-autofill.png) **Postcode auto-fill** — ZIP fills city and state |
| ![Find me](docs/screenshots/03-find-me.png) **Find me** — recommended brokers and guided checks | ![Exposures](docs/screenshots/05-exposures.png) **Exposures** — every listing, status and follow-up |
| ![Removal kit](docs/screenshots/06-removal-kit.png) **Removal kit** — steps, legal basis, deletion email | ![Submitted request](docs/screenshots/07-submitted-request.png) **Submitted request** — follow-up date, legal deadline, verify |
| ![Guided check](docs/screenshots/04-guided-check.png) **Guided check** — pre-filled browser search | ![Update available](docs/screenshots/11-update-available.png) **Update available** — release notes, install or skip |
| ![Vault](docs/screenshots/08-vault.png) **Vault** — encrypted profile and country-aware rights | ![Settings](docs/screenshots/09-settings.png) **Settings** — updates, cadence, theme, support |
| ![Ink theme](docs/screenshots/10-overview-dark.png) **Ink theme** | |

Screenshots are regenerated with `npm run screenshots` (serves the built UI with its browser demo
backend and captures at 1440×900 with Playwright, headlessly).

## Privacy & security model

- **Vault:** `vault.json` in the app's private data folder contains a versioned, base64 salt/nonce
  and ciphertext. The key is derived from your password with Argon2id (19 MiB, t=2, p=1) and is
  held only in memory while unlocked. Wrong passwords and tampered ciphertext are rejected; the
  vault file never contains your plaintext details.
- **Tracker:** a local SQLite database (`unlisted.db`) stores exposures, statuses, events, check
  results and settings. It does not contain your password or encryption key.
- **Network:** automatic requests are: the Spokeo search when you click **Run auto-scan**;
  postcode lookups for auto-fill (US ZIP and Canadian FSA lookups are matched offline from the
  bundled dataset, so they never leave your computer; for other countries only the country code
  and postcode are sent to `api.zippopotam.us`); and GitHub release checks. Opt-out pages,
  listing links and emails open in your default browser. There is no analytics, account or sync
  server.
- **Reset / lock:** lock from the sidebar to wipe the in-memory key; reset in Settings erases the
  vault and database.

## Tech stack & architecture

- **Core:** Rust 2021 + Tauri 2 (`src-tauri/`)
  - `vault.rs` — Argon2id + AES-256-GCM encrypted profile vault
  - `store.rs` — SQLite tracker (exposures, events, broker checks, scan runs, settings)
  - `matcher.rs` — confidence scoring for candidate listings (name + location signals)
  - `scanner.rs` — Spokeo JSON-LD parser + HTTP auto-scanner with graceful blocked/error handling
  - `brokers.rs` + `registry/*.json` — registry folder loading, validation, GitHub download/update,
    region recommendations and search-URL templating
  - `postcode.rs` + `resources/postcodes.json` — offline US ZIP (42,555) and Canadian FSA (1,620)
    lookups with a zippopotam.us fallback for other countries
  - `legal.rs` — jurisdiction table, deletion-email and escalation-email generators
  - `requests.rs` — removal-kit builder (steps, requirements, deadlines, legal basis)
  - `updater.rs` — GitHub release checks, version comparison, safe installer download/launch
  - `commands.rs` — the typed Tauri command surface used by the UI
- **UI:** React 19 + TypeScript + Vite, custom CSS design system (no UI framework), bundled
  Newsreader / Inter / JetBrains Mono fonts, Lucide icons. See [`docs/DESIGN.md`](docs/DESIGN.md).
- **Why Rust:** local encryption, SQLite, HTTP scanning, parsing and file handling are fast and
  memory-safe in Rust, and Tauri produces a small native desktop app with no bundled browser
  runtime beyond the system WebView2.

### Project layout

```
src/                     React UI (pages, components, styles, browser demo backend)
src-tauri/               Rust core + Tauri config, icons, embedded resources
  resources/brokers.json Broker registry (33 entries)
  src/                   vault, store, matcher, scanner, brokers, legal, requests, updater, commands
docs/screenshots/        README screenshots
docs/DESIGN.md           Design system
scripts/                 Icon generator, screenshot generator
```

## Development

Prerequisites: Node 20+, Rust (stable), Tauri CLI (installed through npm), WebView2 on Windows.

```bash
npm install
npm run tauri dev        # run the desktop app with hot reload
npm run build            # type-check + build the frontend
cargo test --manifest-path src-tauri/Cargo.toml   # Rust unit tests
npm run screenshots      # regenerate README screenshots (headless, demo data)
npm run tauri build      # build the Windows installer (NSIS)
```

The frontend also runs in a plain browser (`npm run dev`) using a demo backend — open
`/?demo=onboarding`, `/?demo=locked`, `/?page=brokers`, `/?page=exposures&open=exp-spokeo`,
`/?page=vault`, `/?page=settings` to preview each screen. Demo mode never touches the real vault.

## Updates

Unlisted checks the latest GitHub release (default `issacjohn/unlisted`, configurable in
Settings) at most once a day, and has a manual **Check for updates** action. When a newer version
exists it shows the release notes and lets you:

- **Download & install update** — downloads the release installer from GitHub, launches it and
  closes the app so the installer can replace it; your vault and history are kept.
- **Skip this version** — hides that version until you clear the skip.
- **Open release page** — for releases without an attached installer.

The current version is always visible in Settings and in the sidebar footer.

### Publishing a new release (for forks / future updates)

1. Bump the version in `package.json`, `src-tauri/Cargo.toml` and `src-tauri/tauri.conf.json`.
2. Run `npm run tauri build` to produce `src-tauri/target/release/bundle/nsis/Unlisted_<version>_x64-setup.exe`.
3. Commit and push, then publish a GitHub release with a `v<version>` tag and attach the installer:
   `gh release create v<version> "<installer path>" --title "Unlisted <version>" --notes-file docs/release-notes-<version>.md`.
4. Installed apps pick it up on the next daily check or when the user clicks **Check for updates**,
   show the release notes, and can install, skip or open the release page.

## Support

Unlisted is free and has no paid tier. If it saved you some hassle, you can
[**buy me a coffee**](https://buymeacoffee.com/issac_john) from inside the app (sidebar or
Settings).

## Roadmap

- More auto-scan adapters as sites change (the adapter layer is intentionally small and testable).
- OS notifications and scheduled background re-checks.
- Multiple profiles for family members.
- Optional encrypted export/import for moving between computers.

## The site list folder (`registry/`)

```
registry/
  index.json          version, updatedAt and the ordered list of country files
  US.json             33 curated US brokers/portals with full removal kits
  US-registered.json  600 data brokers from the California CPPA registry (snapshot 2026-12-31)
  UK.json             UK brokers and rights portals
  EU.json             EU ad-choices portal
  CA.json             Canadian directories
  AU.json             Australian directories
  IN.json             21 India-specific platforms (DPDP Act 2023 steps & grievance routes)
  GLOBAL.json         global tools and B2B data brokers (works in every country)
```

Region matching: `regions` on an entry can be `US`, `UK`, `EU`, `CA`, `AU`, `GLOBAL` or any
two-letter ISO country code (for example `IN`). An India profile therefore gets `IN.json` entries
plus `GLOBAL.json` - 31 sites in total (including ZoomInfo, which carries the GLOBAL region) - and never US/UK-only entries. Because the validator
accepts two-letter country codes, future country files (for example `JP.json`, `BR.json`) can be
added to GitHub and downloaded without shipping a new app build.

- **How the app reads it:** at startup the files are loaded from
  `%APPDATA%\com.issacjohn.unlisted\registry\` (restored from the bundled copies on first run). The
  folder is the single source the app reads; `index.json` controls which files load.
- **How it updates from GitHub:** daily (and via **Update list**), Unlisted downloads
  `raw.githubusercontent.com/<updateRepo>/main/registry/index.json` and every listed file, enforces
  size limits (2 MB/file, 5,000 entries), validates every URL (https only), category, region and
  required field, then atomically replaces the files in the folder and reloads. Invalid or
  unreachable updates are rejected and the saved list stays in place.
- **Contributing sites:** add or edit entries in the right country file, bump `version`/`updatedAt`
  in `index.json`, and push to `main`. Users get it on their next check — no new installer needed.
  For another source repository, change **Release source** in Settings.
- **Coverage note:** we only list real, verifiable organisations. The public data-broker registries
  (California, Oregon, Texas, Vermont) contain roughly 1,000–1,500 entities in total, so a
  "10,000 verified data brokers per region" list does not exist; padding the registry with
  unrelated or unverified sites would send people to the wrong opt-out pages. The registry is built
  to grow as more legitimate sources are imported.

## Data credits

- California data brokers in `registry/US-registered.json` come from the public **California Privacy
  Protection Agency Data Broker Registry** (`cppa.ca.gov/data_broker_registry/registry.csv`, snapshot
  2026-12-31). Only URLs published in the filing are used; no opt-out steps are fabricated.
- India entries in `registry/IN.json` were compiled from each provider's own website/opt-out page
  and public India removal directories (checked 2026-12-31). Only companies that publish a
  grievance/privacy route are listed; all cite Section 12 of the DPDP Act 2023.
- US ZIP code and Canadian FSA city/region data derived from the BSD-licensed
  [`zipcodes`](https://github.com/davglass/zipcodes) package v8.0.0 — see
  [`src-tauri/resources/POSTCODES_LICENSE.txt`](src-tauri/resources/POSTCODES_LICENSE.txt).
- International postcode fallback: [zippopotam.us](https://www.zippopotam.us/).

## License

[MIT](LICENSE) © Issac John. Unlisted is a privacy tool, not a law firm; nothing here is legal
advice.
