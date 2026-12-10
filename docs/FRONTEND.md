# Frontend design (`apps/web`)

React 19 · Vite · TypeScript (strict) · plain CSS with design tokens (no UI kit) · types from `@docbench/shared`

## Look and feel

A calm, monochrome analyst tool. Tokens, type scale, components and rules live in [DESIGN-SYSTEM.md](DESIGN-SYSTEM.md): Plus Jakarta Sans, zinc neutrals, an ink primary button, hairline borders, and colour only in small status tags and dots. No coloured left or top stripes, and the AI model name is never shown.

## Layout

Two pages behind hash routes (`#/case`, `#/history`) with a navigation sidebar. No router dependency.

```
┌──────────────┬───────────────────────────────────────────────────────────┐
│ ■ DocBench   │ Case review                              [Upload documents]│
│              │ 7 documents · Last analysed 2 min ago                     │
│ ▣ Case review│ ┌ Documents ─────────────────────────────── 7 of 7 selected┐│
│ ◷ History  3 │ │ ☑ │ Name                    │Type│ Length │ Size │ Added ││
│              │ │ ☑ │ 01-loan-application.pdf │PDF │ 2 pages│2.1 KB│ 45 min││
│              │ │ … │                         │    │        │      │ view ✕││
│              │ │ ⚠ 2 files couldn't be used   View details        Clear   ││
│              │ └───────────────────────────────────────────────────────────┘│
│              │ ┌ Instruction ───────────────────────────────────────────────┐│
│              │ │ textarea · example chips · helper · ⌘↵ · [Analyse]        ││
│              │ └───────────────────────────────────────────────────────────┘│
│              │ ┌ Results: instruction · meta · Re-run · Copy ──────────────┐│
│ ● AI analysis│ │ Summary | Discrepancies | Comparison | Missing | Key values││
│   on         │ └───────────────────────────────────────────────────────────┘│
└──────────────┴───────────────────────────────────────────────────────────┘
```

- **Navigation (240px, left):** brand, the two pages (History shows a count), and the analyst status at the foot (`AI analysis on`, `Offline analyst`, or `Can't reach the server` with retry). It holds no documents or history rows.
- **Case review:** a page header with the one primary action (Upload documents), then three cards with the same 20px gutter and the same header style:
  1. **Documents**: a table with select-all, full file names (up to two lines), type, length, size, added, and view/remove actions (remove asks inline). Upload progress rows sit at the top. Files can be dropped anywhere on the card. With no documents the card shows a drop zone. Refused files collapse into one amber line at the foot of the card; "View details" lists each file with its reason.
  2. **Instruction**: the composer with presets, the reason Analyse is disabled, and the progress steps while a run is in flight.
  3. **Results**: the five result tabs, a skeleton while running, or a short "how it works" card before the first run.
- **History:** a table of past analyses (instruction, documents, findings, analyst, when). Clicking a row opens it on Case review and scrolls to the results. Rows are disabled while an analysis runs.
- **Source viewer:** a 420px slide-over panel from the right with a light scrim, at every width. Esc or the scrim closes it, focus stays inside it while open and returns to the chip that opened it.
- **Mobile (< 800px):** the navigation becomes a 56px top bar with the two pages; tables drop their detail columns and show them as a line under the name; no horizontal page scroll. The viewer takes the full width.

## Components

```
src/
  main.tsx, App.tsx          routes, page layout, viewer slide-over
  api/client.ts              typed fetch wrapper, ApiError, parses with shared zod
  state/useWorkbench.ts      reducer: documents, selection, uploads, rejected, analysis, viewer, history
  state/analyseBlocker.ts    why Analyse is disabled (unit-tested)
  hooks/useRoute.ts          #/case and #/history
  hooks/useFocusTrap.ts      keeps focus in the viewer
  components/
    Shell/AppNav.tsx         brand, page links, analyst status
    Shell/PageHeader.tsx     title, meta line, primary action
    DocumentsPanel/          DocumentsCard (table, drop target, empty state), DocumentRow, UploadRow, RejectedNotice
    InstructionPanel/        composer, presets, ProgressSteps
    History/HistoryPage.tsx  past analyses table
    Results/                 ResultsView, SummaryView, FindingsList, ComparisonTable, MissingList,
                             KeyValuesView, SourceChip, CopyMenu, ResultsSkeleton, Onboarding
    SourceViewer.tsx         renders segments, scrolls to and highlights the quote
    ui/                      Tag, Button, Tabs, Toast, Spinner, FileTile, EmptyState
  lib/                       format, markdown, highlight (all unit-tested), clipboard, documentCache
  styles/                    tokens, base (shell, page, cards), primitives, nav, documents, composer, results, viewer
```

## States

| State | Shown as |
|---|---|
| No documents | A drop zone inside the Documents card with a Browse files button |
| Uploading | A row per file at the top of the table with a progress bar |
| Refused file | An amber line at the foot of the Documents card; details list the reason per file, each dismissible |
| Analyse disabled | A short reason in the composer footer, e.g. "Select at least one document" |
| Analysing | Progress steps (Reading documents → Cross-checking → Verifying citations) and a results skeleton |
| API error | An inline error box with the message and a Retry button |
| Results | Tabs with counts; an empty tab shows a short message |
| No history | An empty state in the History card |

## Accessibility

Semantic buttons and labels, focus rings, `aria-live` for upload and analysis status, tables with `<th scope>`, colour never the only signal (tags have text), and the drop zone is also a keyboard-accessible file input.

## Dev

Vite dev server on 5173, proxying `/api` to `http://localhost:8787`.
