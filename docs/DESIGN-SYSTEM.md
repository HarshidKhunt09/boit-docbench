# DocBench design system

The interface is a calm, monochrome professional tool. Hierarchy comes from typography, spacing and hairline borders, never from colour. Colour is reserved for status, and appears only in small tags and dots.

## 1. Tokens

```css
/* Neutrals (cool zinc) */
--bg: #FFFFFF;           /* content area */
--surface: #FAFAFB;      /* sidebar, table headers, subtle wells */
--muted: #F4F4F6;        /* hover fill, selected row, chips at rest */
--border: #E4E4E9;       /* all hairlines */
--border-strong: #D4D4DB;/* inputs, dashed dropzone */
--fg: #0B0B10;           /* primary text, primary button, logo */
--fg-2: #3F3F48;         /* body copy in cards */
--label: #55555F;        /* secondary text, column headers */
--subtle: #71717C;       /* meta text, placeholders, icons */
--deco: #A1A1AA;         /* separators, disabled icons */

/* Status (text / background / border) */
--ok: #166534;   --ok-bg: #F0FDF4;   --ok-bd: #BBF7D0;   --ok-dot: #16A34A;
--bad: #B91C1C;  --bad-bg: #FEF2F2;  --bad-bd: #FECACA;  --bad-dot: #DC2626;
--warn: #A16207; --warn-bg: #FFFBEB; --warn-bd: #FDE68A; --warn-dot: #D97706;
--info: #1E40AF; --info-bg: #EFF6FF; --info-bd: #BFDBFE; --info-dot: #2563EB;

/* Shape and elevation */
--r-sm: 6px;  --r: 8px;  --r-lg: 12px;
--sh-card: 0 1px 2px rgba(10,10,15,.04);
--sh-menu: 0 0 0 1px var(--border), 0 4px 12px rgba(10,10,15,.08);
--sh-pop:  0 0 0 1px var(--border), 0 12px 32px rgba(10,10,15,.12);
--focus: 0 0 0 2px #fff, 0 0 0 4px rgba(11,11,16,.28);

/* Layout */
--topbar: 56px; --sidebar: 280px; --viewer: 420px; --content-max: 1040px;
--ease: cubic-bezier(.2,.7,.3,1);
```

The **logo mark** is `--fg`: a rounded square with a white glyph. There is no other brand colour.

## 2. Typography

- **Font:** *Plus Jakarta Sans* (variable) for everything. Mono (`ui-monospace, SFMono-Regular, Menlo`) **only** for locator chips (`p.2`, `row 6`) and quoted source text.
- **Antialiasing:** body `-webkit-font-smoothing: antialiased`.
- **Numbers:** `font-variant-numeric: tabular-nums` on every number, value and table cell.

| Role | Size / line | Weight | Colour |
|---|---|---|---|
| Page title | 24 / 32 | 600, letter-spacing -0.02em | --fg |
| Section title (card) | 16 / 24 | 600 | --fg |
| Body / controls | 14 / 20 | 400 (500 for buttons, tabs, names) | --fg / --fg-2 |
| Meta / helper | 13 / 18 | 400 | --subtle |
| Small label (sidebar section, table head) | 12 / 16 | 500, uppercase only for sidebar sections, letter-spacing .04em | --subtle / --label |
| Tag | 12 / 16 | 500 | status text |

No other sizes are allowed.

## 3. Spacing and alignment

- **4px grid.** Use the steps 4, 8, 12, 16, 20, 24, 32, 40.
- **Padding:** page padding 32px (24px under 1280px, 16px on mobile). Card padding 20px. Table cell 12px 16px.
- **Shared header height:** the top bar is 56px. The sidebar header and viewer header line up with each other at 48px.
- **Inside a panel,** every left edge lines up: labels, inputs, chips, rows and buttons.
- **Icons:** 16px, stroke 1.75, centred on the text line. Gap between icon and text: 8px.

## 4. Components

- **Buttons:** 36px tall (32px for small), radius `--r`.
  - Primary: `--fg` background, white text.
  - Secondary: white with `--border-strong`.
  - Ghost: no border, `--muted` on hover.
  - Disabled: `--muted` background, `--deco` text, no shadow.
  - `--focus` ring on `:focus-visible`.
- **Inputs and textarea:** white, 1px `--border-strong`, radius `--r`. Focus = border `--fg` plus `--focus`. Placeholder in `--subtle`.
- **Chips (presets):** 32px, radius 999, `--border`, 13px text, `--fg-2`. Hover: `--muted`. Selected: `--fg` background with white text.
- **Tags:** 22px, radius 6, 12px/500, status colours (text/bg/border).
  - Neutral tag: `--muted` / `--label`.
  - **Fact:** neutral solid with a check icon.
  - **Interpretation:** white with a dashed `--border-strong` border and a sparkle icon.
- **Dots:** 6px circles, status `-dot` colours.
- **Tabs:** underline style. 40px tall, 14/500. Inactive tabs are `--subtle`. The active tab is `--fg` with a 2px `--fg` underline. Counts sit in a 20px `--muted` pill.
- **Tables:** 1px `--border` outer border, radius `--r-lg`, overflow hidden.
  - Header: `--surface`, 12px/500, `--label`.
  - Rows: at least 44px, hairline between rows, `--surface` on hover.
  - Numbers right-aligned.
- **Cards:** white, 1px `--border`, radius `--r-lg`, `--sh-card`.
- **Sidebar:** `--surface` background, 1px right border. Section labels are uppercase 12px with a count. Rows are 40–52px, radius `--r`, `--muted` on hover, and white with `--border` when selected.
- **Toasts:** dark (`--fg` background, white text), bottom centre, 14px, with a status icon (green check or red alert).
- **Motion:** 150ms `--ease` on hover and focus. Menus and drawers fade and slide 4px. Respect `prefers-reduced-motion`.

## 5. Rules

1. Never use coloured left or top accent stripes on cards, rows or callouts.
2. Never show the AI model name in the UI.
3. Keep one primary action per area: **Upload documents** in the page header, **Analyse** in the composer.
4. Never show two sentences that say the same thing.
5. Every empty, loading and error state is designed. No raw text dumps.
6. Use plain words. The UI says "Fact" and "Interpretation", not "extracted_fact".
