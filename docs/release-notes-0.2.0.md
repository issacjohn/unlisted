# Unlisted 0.2.0 — Country site lists, GitHub updates, 641 sites

The registry is now a folder of per-country files the app reads at runtime, refreshed from GitHub,
and it is much larger.

## Site list in a folder, updated from GitHub

- `registry/` now holds `index.json` plus one file per region: `US.json`, `US-registered.json`,
  `UK.json`, `EU.json`, `CA.json`, `AU.json`, `GLOBAL.json`.
- On first launch the bundled files are copied to the app's private data folder
  (`%APPDATA%\com.issacjohn.unlisted\registry\`). The app reads that folder, so edits stick.
- **Update list** on Find me (and a quiet daily check) downloads the folder from
  `raw.githubusercontent.com/<release source>/main/registry`, validates every file and entry
  (https-only URLs, known categories/regions/methods, required steps, max sizes/counts, duplicate
  detection) and atomically swaps it in. Bad or unreachable updates are rejected; the saved list
  stays active.
- Find me shows the active list source (GitHub / bundled), version, site count, how many country
  files it contains and when it was last checked, and the list is paginated (40 sites at a time)
  with a "Show 60 more" button so hundreds of entries stay fast.

## 641 sites

- **33 curated entries** with full broker-specific removal kits (unchanged core across US, UK, EU,
  Canada, Australia/NZ and global).
- **600 registered California data brokers** imported from the public California CPPA Data Broker
  Registry (snapshot 2026-12-31). They appear in a new **Registered brokers** tab for California
  residents, with generic CCPA/CPRA steps, the filing's consumer-rights page and contact email
  where provided, and a 45-day follow-up date.
- **8 global B2B data brokers** that hold work and personal contact data worldwide, including
  India: Truecaller, Apollo.io, RocketReach, Lusha, ContactOut, Cognism, People Data Labs, LeadIQ.
  Users outside the US/UK/EU/CA/AU (for example India) now get a useful "For you" list of 9 sites
  (Google Results About You + Truecaller + the 7 B2B databases) instead of 2.
- Honest limit: 10,000 verified data brokers per region do not exist in public registries; adding
  unverified sites would send people to wrong pages. The folder format is built to grow as more
  legitimate sources are imported.

## Notes

- Unsubscribes (inbox scan) and Auto mode (automatic find + one-click Unsubscribe) remain on the
  roadmap for the next releases; 0.2.0 focuses on the country site list foundation.
