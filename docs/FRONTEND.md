# Frontend design (`apps/web`)

React 19 · Vite · TypeScript (strict) · plain CSS with design tokens (no UI kit) · types from `@docbench/shared`

## Look and feel

The product is a **workbench**, not a chat. It looks like a calm, dense, professional analyst tool.

- **Palette:** a warm paper background (`#F6F4EF`), white panels, ink text (`#1C1F24`), and a deep teal primary (`#0F5E5A`). Status colours are used only inside small tags and dots: mismatch red `#B42318`, warning amber `#B54708`, match green `#067647`, info slate.
- **Type:** "Inter" for the UI, "IBM Plex Mono" for values, quotes and locators. Tabular numbers in tables.
- **Separation:** 1px neutral borders, 10px radius, soft shadow on floating elements only.
- **Rule:** no coloured left or top accent stripes on cards. Status is shown with small dots and tags.
- **Labels:** **FACT** gets a neutral outline tag with a check icon. **INTERPRETATION** gets a dashed outline tag with a spark icon. Unverified citations get an amber "unverified" tag.

## Layout (desktop ≥ 1200px, three panes)

```
┌──────────────────────────────────────────────────────────────────────┐
│ DocBench · Multi-document workbench     provider: openai ● | History │
├───────────────┬─────────────────────────────────────┬────────────────┤
│ CASE DOCUMENTS│ INSTRUCTION                         │ SOURCE VIEWER  │
│ [drop zone]   │ [textarea]                          │ doc name       │
│ ☑ form.pdf    │ chips: Compare all · Inconsistencies│ p.1 … p.2      │
│   PDF·2p·Ready│  · Dates & obligations · Financials │ text with      │
│ ☑ licence.txt │ [Analyse ▸]  3 docs selected        │ <mark>quote    │
│ ✕ fake.pdf    │─────────────────────────────────────│ </mark>        │
│   Rejected:   │ Tabs: Summary | Discrepancies (8) | │                │
│   type mismatch Comparison | Missing (2) | Key values│               │
│               │ … results …        [Copy MD][JSON]  │                │
└───────────────┴─────────────────────────────────────┴────────────────┘
```

- **Tablet and mobile:** the panes stack. The source viewer becomes a slide-over drawer.

## Components

```
src/
  main.tsx, App.tsx
  api/client.ts            typed fetch wrapper, ApiError, parses with shared zod
  state/useWorkbench.ts    reducer: documents, selection, rejected, analysis, viewer
  components/
    TopBar.tsx             brand, provider status pill, history menu
    DocumentsPanel/        UploadDropzone, DocumentRow, RejectedRow
    InstructionPanel/      textarea + counter, PresetChips, AnalyseButton, ProgressSteps
    Results/
      ResultsTabs.tsx
      SummaryView.tsx      summary (interpretation tag) + stats + warnings
      FindingsList.tsx     discrepancy cards: severity dot, title, kind tag, detail, sources
      ComparisonTable.tsx  rows = field, columns = documents, mismatch cells tinted
      MissingList.tsx
      KeyValuesView.tsx    per-document accordion of extracted facts
      SourceChip.tsx       "form.pdf · p.2" → opens viewer at quote
      CopyMenu.tsx         copy Markdown / JSON → toast
    SourceViewer.tsx       renders segments, scrolls to + highlights the quote
    HistoryDrawer.tsx      past analyses
    ui/ Tag, Dot, Button, Toast, EmptyState, Spinner, Tabs
  lib/markdown.ts          AnalysisResult -> Markdown (pure, unit-tested)
  lib/highlight.ts         find quote range in text (whitespace/case tolerant)
  styles/tokens.css, app.css
```

## States

| State | Shown as |
|---|---|
| No documents | Empty state with drop zone, "Try the sample files in /test-files" |
| Uploading | A row with a spinner for each file |
| Rejected file | A row with a ✕ icon, the file name, the reason text and a dismiss button |
| No selection / short instruction | Analyse button disabled, with the reason as helper text |
| Analysing | Progress steps (Reading documents → Cross-checking → Verifying citations) and a disabled form |
| API error | An inline error box with the message and a Retry button |
| Results | Tabs, each with a count badge. A tab with nothing in it shows a friendly empty message |

## Accessibility

Semantic buttons and labels, focus rings, `aria-live` for upload and analysis status, tables with `<th scope>`, colour never the only signal (tags have text), and the drop zone is also a keyboard-accessible file input.

## Dev

Vite dev server on 5173, proxying `/api` to `http://localhost:8787`.
