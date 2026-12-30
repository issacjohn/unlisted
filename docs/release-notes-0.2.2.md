# Unlisted 0.2.2 — India "For you" fix

## Fixed

- **For you · India now shows all 31 sites** (21 India-specific platforms from `registry/IN.json`
  plus 10 global entries including ZoomInfo). Previously the Find me page still used the old
  filter and showed only the 10 global entries even when the new v3 site list was loaded.
- **Stale bundled site list upgrades automatically:** when an app update ships a newer bundled
  registry version than the `registry/` folder left by an older version, the folder is replaced
  on startup. A newer GitHub copy is never overwritten by an older bundle.
- Version shown in Settings/sidebar is 0.2.2.

## Notes

- Registry totals unchanged: 662 real entries across 8 country files (v3, 2026-12-31).
- India profiles get Section 12 DPDP Act 2023 emails with the 30-day deadline and the Data
  Protection Board of India; 10 global entries (Google Results About You, Truecaller, Apollo.io,
  RocketReach, Lusha, ContactOut, Cognism, People Data Labs, LeadIQ, ZoomInfo) plus the 21 India
  platforms: JustDial, Hiya, IndiaMART, Naukri, 99acres, MagicBricks, Quikr, OLX India, Tofler,
  InstaFinancials, LeadSquared, LeadSetu, Datavanta India, B2B DataMart, India Biz Data, CallApp,
  TransUnion CIBIL, Experian India, Equifax India, CRIF High Mark and ExportersIndia.
