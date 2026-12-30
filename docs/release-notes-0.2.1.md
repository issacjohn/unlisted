# Unlisted 0.2.1 — India country file

India now has its own registry file with DPDP Act 2023 steps.

## New: `registry/IN.json` — 21 India-specific platforms

JustDial, Hiya, IndiaMART, Naukri, 99acres, MagicBricks, Quikr, OLX India, Tofler,
InstaFinancials, LeadSquared, LeadSetu (7-day removal), Datavanta India, B2B DataMart, India Biz
Data, CallApp, TransUnion CIBIL, Experian India, Equifax India, CRIF High Mark and ExportersIndia.

- Each entry has the real website, grievance/opt-out route, requirements, numbered steps and
  India-specific notes (credit bureaus: suppress marketing and fix errors, since legitimate credit
  history cannot be erased; company-record sites: ask for masking where lawful).
- An India profile now gets **30 sites**: the 21 India entries plus the 9 global ones (Google
  Results About You, Truecaller, Apollo.io, RocketReach, Lusha, ContactOut, Cognism, People Data
  Labs, LeadIQ). US/UK-only entries no longer appear for India.
- Every deletion email cites Section 12 of the DPDP Act 2023, the 30-day deadline and the Data
  Protection Board of India.

## Registry format: any two-letter country code

- `regions` in a registry entry now accepts `US`, `UK`, `EU`, `CA`, `AU`, `GLOBAL` **or any
  two-letter ISO country code** (for example `IN`). A profile in India matches `IN` + `GLOBAL`.
- Because of this, future country files (`JP.json`, `BR.json`, `DE.json` …) can be added to
  `registry/` on GitHub and picked up by the daily list update without a new app build.

## Registry totals

- **662 real entries** in 8 country files: 33 curated kits + 8 global B2B brokers + 21 India
  platforms + 600 California-registered data brokers.
- List version 3 (2026-12-31); existing installs get it through **Update list** / daily check.

## Still next

- **Auto mode** (embedded browser automation: the app checks sites itself, matches and verifies,
  then you click **Unsubscribe**; only CAPTCHA / phone / ID steps pause).
- **Inbox unsubscribes** (IMAP + app password: find mailing lists you're subscribed to and send
  unsubscribe requests automatically).
