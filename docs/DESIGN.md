# Unlisted — Design System

**Direction:** "Redaction on paper." Warm archival paper, ink-black type, editorial serif
headlines, monospace labels, and a single vermilion signal colour used for what needs attention.

## Tokens

Full token set lives in `src/styles/tokens.css`.

| Token | Light ("Paper") | Dark ("Ink") | Use |
|---|---|---|---|
| `--bg` | `#f1eee4` | `#111110` | App canvas (subtle dot grid) |
| `--bg-elev` | `#faf8f2` | `#191917` | Cards, modals |
| `--bg-sunk` | `#e9e5d8` | `#23221f` | Insets, chips, tracks |
| `--ink` | `#171614` | `#f2eee3` | Primary text, ink buttons |
| `--ink-2` | `#46433b` | `#c9c3b5` | Body copy on cards |
| `--muted` | `#726e62` | `#938e80` | Secondary copy |
| `--line` / `--line-2` | `#dbd5c6` / `#c5bead` | `#2c2b27` / `#3e3c36` | Hairlines, input borders |
| `--accent` | `#c93a1b` | `#f05532` | Primary buttons, redaction bars |
| `--on-accent` | `#fff9f4` | `#1b0b06` | Text on accent (4.8:1+) |
| `--accent-soft` | `#f5ddd3` | `#35211b` | Next-step card, exposed pills |
| `--ok` / `--ok-soft` | `#275f49` / `#dce9df` | `#86cba8` / `#1b2e25` | Removed, clear |
| `--warn` / `--warn-soft` | `#7d5312` / `#f3e5c9` | `#e8bc75` / `#33281a` | Submitted, in progress |
| `--danger` | `#b02a1e` | `#f4988c` | Destructive actions |
| `--sidebar-bg` | `#161513` | `#0b0b0a` | Always-dark sidebar |

Status colour is never the only signal — every status also has a label and a dot.

## Typography

- **Display / headlines:** Newsreader (variable, italic available). Page titles clamp 40–56px,
  line-height 0.98, tracking −0.032em. Numerals are big and editorial (score, stats).
- **UI / body:** Inter Variable, 14.5px base, 1.55 line-height. Button labels 13.5px/600.
- **Labels / data:** JetBrains Mono Variable, 9.5–10.5px, uppercase, tracking 0.12em for
  eyebrows, pills and metrics.
- Fonts are bundled via `@fontsource-variable/*` so the desktop app works offline.

## Shape, space, motion

- Radii: 8 (small controls), 10–12 (inputs/buttons), 16 (cards), 20 (modals). Pills are full-round.
- Spacing: 4px base; page padding 38/46px; cards 24–28px; grids 14–16px gaps.
- Sidebar 248px, always dark; content max-width 1220px.
- Motion: 160–260ms `cubic-bezier(.2,.7,.2,1)`. Page fade-up, modal pop, drawer slide-in,
  toast rise. `prefers-reduced-motion` disables all of it.
- Shadows are restrained; hierarchy comes from hairlines, paper/ink contrast and typography.

## Iconography & brand

- Lucide icons, 1.8–1.9 stroke, sized 13–18px inline.
- Logo mark: ink rounded square, two bone "text lines" and a vermilion blackout bar.
- Category marks use a tinted tile + category icon: people search (accent), background checks
  (blue), marketing data (amber), rights portals (green).

## UX rules applied

- Every page has one primary action; destructive or rare actions are secondary/ghost.
- Opt-out steps are always numbered and written for a first-time user.
- "Not my profile" and "I'm not listed" exist so false positives never clog the tracker.
- Empty states teach the next action. Errors appear next to the control and as a toast.
- Focus-visible rings, Esc-to-close overlays, `aria-label`s on icon buttons, `role="switch"`
  toggles, and 4.5:1+ contrast for text in both themes.
