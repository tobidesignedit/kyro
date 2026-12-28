---
version: "1.0"
colors:
  primary: "#00C805"
  primary-hover: "#00E006"
  primary-soft: "rgba(0, 200, 5, 0.12)"
  primary-border: "rgba(0, 200, 5, 0.32)"
  on-primary: "#041405"
  secondary: "#FF3C7E"
  secondary-hover: "#FF5A93"
  secondary-soft: "rgba(255, 60, 126, 0.12)"
  secondary-border: "rgba(255, 60, 126, 0.32)"
  on-secondary: "#09040A"
  surface-canvas: "#080A0D"
  surface-card: "#0F1318"
  surface-elevated: "#151B22"
  surface-hover: "#1B222C"
  border-hairline: "rgba(255, 255, 255, 0.08)"
  border-strong: "rgba(255, 255, 255, 0.14)"
  text-primary: "#F3F6F9"
  text-secondary: "#94A3B8"
  text-muted: "#64748B"
  text-caption: "#7A899E"
  warning: "#F59E0B"
  warning-soft: "rgba(245, 158, 11, 0.12)"
  info: "#38BDF8"
  info-soft: "rgba(56, 189, 248, 0.12)"
  scrollbar-thumb: "#546479"
  scrollbar-track: "#0F1318"
  tier-scout: "#86AD8E"
  tier-runner: "#00C805"
  tier-operator: "#00C805"
  tier-operator-detail: "#B6FFB9"
  tier-apex: "#00C805"
  tier-apex-accent: "#FF3C7E"
  tier-locked-outer: "#334155"
  tier-locked-inner: "#475569"

typography:
  headline-display:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 36px
    fontWeight: 700
    lineHeight: 1.12
    letterSpacing: -0.03em
  headline-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 24px
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: -0.02em
  headline-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 1.3
    letterSpacing: -0.01em
  body-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 1.5
  body-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.5
  body-sm:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 1.45
  label-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 1.2
  label-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: 0.04em
  label-sm:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 11px
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: 0.05em
  data-lg:
    fontFamily: "JetBrains Mono"
    fontSize: 24px
    fontWeight: 600
    lineHeight: 1.2
    fontFeature: '"tnum" 1, "lnum" 1'
  data-md:
    fontFamily: "JetBrains Mono"
    fontSize: 14px
    fontWeight: 500
    lineHeight: 1.35
    fontFeature: '"tnum" 1, "lnum" 1'
  data-sm:
    fontFamily: "JetBrains Mono"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 1.35
    fontFeature: '"tnum" 1, "lnum" 1'

spacing:
  xs: 4px
  sm: 8px
  md: 16px
  lg: 24px
  xl: 32px
  2xl: 48px
  touch-target: 44px

rounded:
  none: 0px
  sm: 6px
  md: 10px
  lg: 14px
  full: 9999px

motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease

components:
  page-canvas:
    backgroundColor: "{colors.surface-canvas}"
    textColor: "{colors.text-primary}"
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    typography: "{typography.label-lg}"
    rounded: "{rounded.md}"
    height: "{spacing.touch-target}"
    padding: 16px
  button-primary-hover:
    backgroundColor: "{colors.primary-hover}"
  button-miss:
    backgroundColor: "{colors.secondary}"
    textColor: "{colors.on-secondary}"
    typography: "{typography.label-lg}"
    rounded: "{rounded.md}"
    height: "{spacing.touch-target}"
    padding: 16px
  button-miss-hover:
    backgroundColor: "{colors.secondary-hover}"
  button-secondary:
    backgroundColor: "{colors.surface-elevated}"
    textColor: "{colors.text-primary}"
    typography: "{typography.label-lg}"
    rounded: "{rounded.md}"
    height: "{spacing.touch-target}"
    padding: 16px
  button-secondary-hover:
    backgroundColor: "{colors.surface-hover}"
    textColor: "{colors.text-primary}"
  card-pool:
    backgroundColor: "{colors.surface-card}"
    textColor: "{colors.text-primary}"
    rounded: "{rounded.lg}"
    padding: 20px
  card-pool-border:
    backgroundColor: "{colors.border-hairline}"
  card-pool-border-strong:
    backgroundColor: "{colors.border-strong}"
  card-pool-kyro:
    backgroundColor: "{colors.primary-border}"
    textColor: "{colors.primary}"
    rounded: "{rounded.lg}"
  chip-status:
    backgroundColor: "{colors.surface-elevated}"
    textColor: "{colors.text-secondary}"
    typography: "{typography.label-sm}"
    rounded: "{rounded.full}"
    padding: 6px
  chip-beat:
    backgroundColor: "{colors.primary-soft}"
    textColor: "{colors.primary}"
    typography: "{typography.label-sm}"
    rounded: "{rounded.full}"
  chip-miss:
    backgroundColor: "{colors.secondary-soft}"
    textColor: "{colors.secondary}"
    typography: "{typography.label-sm}"
    rounded: "{rounded.full}"
  chip-miss-border:
    backgroundColor: "{colors.secondary-border}"
    textColor: "{colors.secondary}"
  chip-warning:
    backgroundColor: "{colors.warning-soft}"
    textColor: "{colors.warning}"
    typography: "{typography.label-sm}"
    rounded: "{rounded.full}"
  chip-info:
    backgroundColor: "{colors.info-soft}"
    textColor: "{colors.info}"
    typography: "{typography.label-sm}"
    rounded: "{rounded.full}"
  caption-text:
    textColor: "{colors.text-caption}"
    typography: "{typography.body-sm}"
  muted-text:
    textColor: "{colors.text-muted}"
    typography: "{typography.body-sm}"
  scrollbar:
    backgroundColor: "{colors.scrollbar-track}"
    textColor: "{colors.scrollbar-thumb}"
  badge-scout:
    textColor: "{colors.tier-scout}"
  badge-runner:
    backgroundColor: "{colors.tier-runner}"
    textColor: "{colors.on-primary}"
  badge-operator:
    backgroundColor: "{colors.tier-operator}"
    textColor: "{colors.tier-operator-detail}"
  badge-apex:
    backgroundColor: "{colors.tier-apex}"
    textColor: "{colors.tier-apex-accent}"
  badge-locked:
    backgroundColor: "{colors.tier-locked-outer}"
    textColor: "{colors.tier-locked-inner}"
---

# kyro Design System

## Overview

**kyro** is an on-chain parimutuel earnings prediction market on Robinhood Chain. Its interface blends institutional trading clarity with modern obsidian minimalism: crisp layered surfaces, sharp geometric typography, tabular numerals for instant scanability, and restrained semantic accents.

- **Personality:** Precise, composed, high-signal, trustworthy.
- **Inspiration:** Contemporary dark-fintech trading terminals (Robinhood Legend, Pulse, Linear-grade precision typography).
- **Explicit anti-patterns:** No `#050805` background grid lines, no cut-corner button notches, no neon glow shadows, no purple-on-dark gradients, no emoji icons, and no ambient background animations.

## Colors

All surfaces are built from cool neutral obsidian planes separated by hairline translucent borders rather than shadows or glows.

- **Primary / Beat (`#00C805`):** Kyro Emerald anchors the brand mark, active controls, and `BEAT` positions. Pair solid emerald fills with `#041405` ink (8.37:1 contrast; 10.53:1 on `#00E006` hover). Emerald text on `#0F1318` cards achieves 8.22:1 contrast.
- **Secondary / Miss (`#FF3C7E`):** High-contrast Rose identifies `MISS` positions and Apex corner crest accents. Pair solid rose fills with `#09040A` dark ink (6.00:1 contrast) rather than white (`3.39:1`, which fails AA for normal text). Rose text on `#0F1318` achieves 5.50:1 contrast.
- **Surfaces:** Canvas `#080A0D`, card `#0F1318`, elevated panel `#151B22`, subtle hover `#1B222C`. Borders use `rgba(255, 255, 255, 0.08)` default and `rgba(255, 255, 255, 0.14)` strong.
- **Text:** Primary `#F3F6F9` (17.18:1 on card), secondary `#94A3B8` (7.27:1 on card), caption `#7A899E` (5.24:1 on card). Reserve `#64748B` (3.92:1 on card) strictly for large text, disabled controls, or decorative metadata.
- **Status accents:** Warning / Dispute `#F59E0B` (8.68:1 on card); Info / Locked `#38BDF8` (8.70:1 on card).
- **Scrollbar:** Standard `scrollbar-color` uses `#546479` thumb over `#0F1318` track (`> 3.0:1` WCAG 1.4.11 non-text contrast) with a legacy WebKit fallback inside `@supports not (scrollbar-color: auto)`.
- **Tier badges:** Tier 1 Scout uses sage `#86AD8E` (7.44:1 on card); Tier 2 Runner uses filled `#00C805`; Tier 3 Operator uses `#00C805` with `#B6FFB9` circuit traces; Tier 4 Apex uses double-border `#00C805` with `#FF3C7E` crest accent; locked states use `#334155` and `#475569` outlines.
- **Accessibility rule:** `BEAT` and `MISS` states must always be differentiated by **color + explicit text label (`BEAT` / `MISS`) + directional icon** (`TrendingUp` / `TrendingDown` from `lucide-react`).

## Typography

- **Headings & UI body:** `Plus Jakarta Sans` (`--font-sans`), loaded via `next/font/google`. Tight display tracking (`-0.03em` to `-0.01em`) keeps headings crisp without visual bulk.
- **Numeric & on-chain data:** `JetBrains Mono` (`--font-mono`) with `font-variant-numeric: tabular-nums` (`"tnum" 1, "lnum" 1`) for **every** number, payout multiplier, probability, EPS estimate, pool total, countdown timer, and wallet address. This prevents layout jitter when values update live.
- **Weight discipline:** Favor `400` (body), `500` (numeric data), `600` (UI labels and card headings), and `700` (display headings and ticker symbols).

## Layout

- **Max container width:** `1280px` centered with responsive horizontal padding (`16px` mobile, `24px` tablet, `32px` desktop).
- **Spacing rhythm:** 4px/8px grid (`4px`, `8px`, `16px`, `24px`, `32px`, `48px`).
- **Grid density:** Pool cards reflow from 1 column (`< 768px`) to 2 columns (`>= 768px`) or 3 columns (`>= 1200px`) with `16px`–`24px` gutters.
- **Responsive tables:** Data tables live inside `.table-wrapper` (`container-type: inline-size; overflow: auto; max-inline-size: 100%;`) with sticky `thead` and `tbody th`. Below `600px` container width, rows convert cleanly into stacked cards labeled with `--label-N` CSS variables.
- **Touch targets:** All primary actions, tabs, inputs, and `BEAT`/`MISS` buttons maintain a minimum height of `44px`.

## Elevation & Depth

kyro communicates hierarchy through **surface tone stepping and hairline borders**, not heavy drop shadows or colored glows.

- **Level 0 (Canvas):** `#080A0D` page background.
- **Level 1 (Card):** `#0F1318` with `1px solid rgba(255, 255, 255, 0.08)`. Featured `$KYRO POOL` cards add a crisp `1px solid rgba(0, 200, 5, 0.32)` border accent — no outer glow shadow.
- **Level 2 (Elevated Panel):** `#151B22` for nested metric strips, wallet chips, tooltips, and table headers.
- **Level 3 (Interactive Hover):** `#1B222C` with `rgba(255, 255, 255, 0.14)` border.
- **Modal Backdrop:** `dialog::backdrop` uses `rgba(4, 6, 9, 0.78)` with `backdrop-filter: blur(6px)` and `overflow: hidden; overscroll-behavior: contain;`.

## Shapes

Every interactive surface uses clean rounded geometry to feel composed and tactile:

- **Cards & modals:** `14px` radius (`rounded-lg`).
- **Buttons, inputs, nested panels:** `10px` radius (`rounded-md`).
- **Small inner bars & icon frames:** `6px` radius (`rounded-sm`).
- **Status chips, tier pills, split bars, avatars:** `9999px` pill radius (`rounded-full`).
- **Icons & brand mark:** Flat geometric vector marks (`@apps/web/public/brand/kyro-mark.svg` and `@apps/web/public/badges/scout.svg`). Never use chamfered or cut-corner notches on UI containers or buttons.

## Motion & Micro-interaction

- **Restraint first:** Limit motion to subtle `120ms ease` transitions on `color`, `background-color`, `border-color`, and `opacity`.
- **Zero ambient animation:** No pulsing dots, floating gradients, spinning borders, or animated SVG glows.
- **Reduced motion:** Always honor `@media (prefers-reduced-motion: reduce)` by collapsing transition and animation durations to `0.01ms`.

## Voice & Content Strategy

- **Tone of voice:** Direct, analytical, and calm. No hype, exclamation marks, or speculative promises.
- **Capitalization:** Sentence case for headings, copy, and nav items; uppercase solely for ticker symbols (`NVDA`), explicit outcome sides (`BEAT`, `MISS`), and compact pill badges (`$KYRO POOL`, `EARLY ACCESS`).
- **Outcome clarity:** Express implied parimutuel returns in plain language: `"If you win, you get about 1.84 per 1 USDC"`.
- **Numbers & units:** Always separate values and tokens with a space (`1,250.00 USDC`, `12,400 KYRO`), format addresses as `0x7a3F...91C4`, and render countdowns in `JetBrains Mono`.
- **Empty & error states:** Explain what is missing and offer one concrete next action (for example, switching filters or connecting a wallet).

## Components

Live styles are implemented in `@apps/web/src/app/globals.css`, `@apps/web/src/components/brand/KyroLogo.tsx`, and `@apps/web/src/components/brand/TierBadgeIcon.tsx`.

- **Buttons:** `.kyro-btn-primary` (solid `#00C805`, `#041405` ink, `44px` min height), `.kyro-btn-miss` (solid `#FF3C7E`, `#09040A` ink, `44px` min height), `.kyro-btn-secondary` (`#151B22`, hairline border, `#F3F6F9` ink).
- **Cards:** `.kyro-card` (`#0F1318`, `14px` radius, hairline border) and `.kyro-card-accent` (emerald hairline border for `$KYRO POOL` boosted markets).
- **Chips & badges:** `.kyro-chip` (`9999px` pill), `TierBadgeIcon` (`24px`, `48px`, `128px`, locked outline mode, optional compact `"Team"` pill tag for granted tiers).
- **Brand mark:** `KyroLogo` renders the inline split-diamond mark in `#00C805` paired with lowercase geometric `kyro` wordmark (`variant="full" | "mark"`, `size="sm" | "md" | "lg"`).
- **Dialogs:** Native `<dialog>` elements styled via `dialog:modal`, `dialog[open]`, and `dialog::backdrop` so top-layer scroll chaining is prevented without locking `<html>` or `<body>`.
- **Tables:** `.table-wrapper` provides container-query stacked cards below `600px` and sticky column/row headers above `600px`.

## Do's and Don'ts

- **Do** use `JetBrains Mono` with `.tabular-nums` for every number, multiplier, EPS, countdown, and address.
- **Do** pair `BEAT` and `MISS` color accents with explicit uppercase text labels and directional icons.
- **Do** enforce `44px` minimum height on all primary interactive buttons and touch targets.
- **Do** keep dark text `#041405` on solid `#00C805` buttons and `#09040A` on solid `#FF3C7E` buttons for WCAG AA+ contrast.
- **Do** respect `color-scheme: dark`, `prefers-reduced-motion: reduce`, and `forced-colors: active`.
- **Don't** add background grids, neon outer glows, animated gradients, or cut-corner button notches.
- **Don't** use purple accents on dark obsidian surfaces or emojis as UI icons.
- **Don't** set `display` unconditionally on `<dialog>` (scope flex/grid layout rules to `dialog[open]`).
- **Don't** lock `<html>` or `<body>` overflow when opening a modal; rely on `dialog:modal` and `dialog::backdrop` overscroll containment.
