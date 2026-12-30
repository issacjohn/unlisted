# Unlisted 0.1.1 — Postcode auto-fill

A focused update: addresses now fill themselves in.

## New

- **Postcode auto-fill** — type a ZIP / postcode in onboarding or the Vault and the **city** and
  **state / region** fill in automatically.
- **Offline by default** — all **42,555 US ZIP codes** and **1,620 Canadian FSAs** are matched
  from a dataset bundled in the app, so those lookups never touch the network.
- **International fallback** — postcodes for the UK (outward code), Canada, Netherlands, Germany,
  Australia, India, France and other countries are looked up at `api.zippopotam.us`; only the
  country code and postcode are sent.
- **Populated state dropdown** — US addresses now use a State select instead of free text, and
  entering a ZIP also sets your US state for CCPA/CPRA request wording and the CCPA/CPRA legal
  panel.
- **Quiet field status** — the postcode field shows "Looking up city and state…", then
  "Auto-filled Oakland, California · offline", or "No match found — enter city and state
  manually." Nothing else is overwritten; you can edit any auto-filled value.

## Privacy

- US and Canadian postcode lookups run entirely on your computer.
- For all other countries only the country code and postcode are sent to fetch the city/region.

## Install

Download `Unlisted_0.1.1_x64-setup.exe` below and run it. Existing 0.1.0 installs can also use
**Check for updates** in Settings to fetch this release.
