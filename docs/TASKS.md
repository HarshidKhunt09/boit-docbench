# Build tasks

Each task ends with one or more small commits. All tasks are complete.

| # | Task | Area | Depends on | Status |
|---|---|---|---|---|
| T01 | PRD, backend and frontend design docs, task list | docs | – | ✅ |
| T02 | Monorepo scaffold: npm workspaces, strict tsconfig, scripts, .gitignore, .env.example | root | T01 | ✅ |
| T03 | Shared contract: zod schemas + types for documents, findings, analysis, errors | shared | T02 | ✅ |
| T04 | Synthetic sample documents (valid + invalid) and generator | test-files | – | ✅ |
| T05 | API foundation: config, express app, error middleware, health route | api | T03 | ✅ |
| T06 | Database: schema.sql, client, repositories | api | T05 | ✅ |
| T07 | Ingestion: validation (magic bytes, limits, sanitising) | api | T05 | ✅ |
| T08 | Ingestion: extractors (PDF, text, CSV, OCR) + chunking + upload route | api | T06, T07 | ✅ |
| T09 | Analysis: provider interface, mock provider, OpenAI provider | api | T03 | ✅ |
| T10 | Analysis: context selection, per-document → cross-document pipeline, citation verification, analyses routes | api | T08, T09 | ✅ |
| T11 | API tests: validation, citation verification, end-to-end with mock provider | api | T10 | ✅ |
| T12 | Web foundation: Vite app, tokens, layout shell, typed API client | web | T03 | ✅ |
| T13 | Documents panel: drop zone, upload, statuses, rejections, selection | web | T12 | ✅ |
| T14 | Instruction panel: presets, validation, progress, errors | web | T12 | ✅ |
| T15 | Results: tabs, summary, findings, comparison table, missing, key values | web | T14 | ✅ |
| T16 | Source viewer with quote highlighting, copy Markdown/JSON, history | web | T15 | ✅ |
| T17 | Web tests (markdown export, highlight) | web | T16 | ✅ |
| T18 | End-to-end browser QA on the sample case, fixes | all | T11, T17 | ✅ |
| T19 | Code review pass, fixes | all | T18 | ✅ |
| T20 | README: architecture, assumptions, limitations, security, productionisation, AI disclosure | docs | T19 | ✅ |
| T21 | Code review fixes (backend): bounded AI concurrency and deadline, HOST binding, upload rate limit, production static serving, rule-check safety net, fiscal periods, strict citation matching | api | T20 | ✅ |
| T22 | Code review fixes (frontend): stale responses, focus trap, copy menu keyboard, quote highlighting, selection on reload | web | T20 | ✅ |
| T23 | Design system + UI redesign | web, docs | T22 | ✅ |
| T24 | Navigation and documents-table information architecture (Case review / History pages) | web, docs | T23 | ✅ |
| T25 | Final docs and demo script | docs | T24 | ✅ |

## Definition of done
- `npm run typecheck`, `npm test` and `npm run build` pass from the repo root.
- Uploading the sample case and running the "inconsistencies" preset surfaces the PRD §8 findings, each with sources.
- Every invalid sample file is rejected with a specific reason, and the valid files in the same batch still upload.
- The app works with no API key (mock), and with `OPENAI_API_KEY` set.
