# Build log

Meaningful work only — not every commit. Newest last. Entry format:

```
## YYYY-MM-DD — change
- Systems touched:
- Validation: every check that ran, with its result ("visual: not verified" when true)
- Outcome:
- Open questions:
```

## 2026-09-27 — Phase 1: agent harness foundation
- Systems touched: `ai/` (verify runner, guardrails, contract, context
  template), `eslint.config.mjs` (admin-client boundary), `package.json`
  scripts (`verify`, `verify:db`, `guardrails`, `test` glob),
  `.github/workflows/verify.yml`, `.claude/settings.json`, `docs/`
  (context, tasks, build-log, decisions; ROADMAP moved to tasks),
  `CLAUDE.md` (operating sequence). No app code changed.
- Validation: `pnpm verify` — typecheck pass, lint FAIL (26 pre-existing
  `react/jsx-no-literals` errors), test pass, build pass, guardrails pass.
  `pnpm verify:db` (local stack, Supabase CLI 2.118.0) — start pass,
  reset pass, test:db FAIL (pre-existing table_grants self-check), rls
  guardrail pass. Each guardrail was shown to fail on a planted violation
  and pass once it was removed. actionlint on the workflow: pass. The CI
  workflow itself has not run yet. Visual: not verified (no UI change).
- Outcome: the harness exists and reports every failing step in one run;
  verify and verify:db are red on pre-existing issues, recorded in
  docs/tasks.md BLOCKED.
- Open questions: the two BLOCKED items; whether ROADMAP items 1 and 3
  are already closed by `nav.modules` and `projectConfig.skin`.

## 2026-09-27 — i18n lint: 26 existing violations classified
- Systems touched: `src/ui/glyphs.ts` (new), 15 components under
  `src/ui` and `src/modules/settings`, `src/modules/{customers,media}`
  (copy.ts + index.tsx), `src/core/i18n/translator.test.ts`, docs/I18N.md.
- Validation: `pnpm typecheck` pass; `pnpm lint` 3 errors (the preview
  figures, left on purpose); `pnpm test` pass (149); `pnpm ui:audit`
  pass — 14 routes × 390/1440/2560 × light/dark, contact sheet
  `e2e/screenshots/contact-sheet.html`. Visual: glyphs checked in
  screenshots; the Customers/Media placeholders are disabled modules
  (404 in the audit), so their new copy is not visually verified.
- Outcome: 4 user-facing strings → dictionaries (en + es-MX), 19
  symbols/key legends → one reviewed list; 3 need product judgment.
- Open questions: the Appearance preview's sample figures (docs/tasks.md).

## 2026-09-27 — `auto_expose_new_tables` investigated (not changed)
- Systems touched: docs/tasks.md only (the setting is NOT committed).
- Validation: Supabase CLI v2.118.0 source read (config push encoder,
  local bootstrap); on a fresh local stack with the setting `false`
  (reverted afterwards): `pnpm test:db` pass, RLS guardrail pass,
  `pnpm e2e` pass (mobile-overflow, ui-audit). Visual: covered by ui-audit.
- Outcome: `false` is recommended as the starter default — local-only,
  not sent by `config push`, nothing depends on auto-exposure. Awaiting
  human approval.
- Open questions: residual TRUNCATE/REFERENCES/TRIGGER/MAINTAIN default
  grants (docs/tasks.md IDEAS).

## 2026-09-27 — Phase 1 blockers resolved
- Systems touched: `supabase/config.toml` (`auto_expose_new_tables =
  false`), Appearance preview figures (`brand-editor.tsx`, settings copy,
  `src/ui/glyphs.ts` gains ↑), docs (SUPABASE, I18N, tasks, decisions).
- Validation: `pnpm verify` pass (5/5); `pnpm verify:db` on a fresh stack
  pass (4/4); `pnpm ui:audit` pass (contact sheet
  `e2e/screenshots/contact-sheet.html`); the brand editor's preview
  (not covered by the audit) screenshotted in English. Visual: es-MX
  preview not verified (formatter output checked instead).
- Outcome: the preview shows plain locale-formatted sample numbers, no
  currency; the local stack matches hosted grant behaviour.
- Open questions: none blocking.

## 2026-12-17 — Integrated development foundation

- Combined the agent harness and lint fixes from #4 with #5's production
  safeguard, runtime tests, grant probe and weekly Dependabot configuration.
  Codex and Claude Code share the README verification steps and agent contract.
- Local verification passed with Node 24, pnpm 10.33.0 and Supabase CLI
  2.118.0. `pnpm verify` passed all five steps (155 tests). A production
  request without Supabase configuration returned HTTP 503 and `no-store`.
  `pnpm verify:db` passed the SQL tests and RLS guardrail. The disposable
  project uses a short random ID so the CLI can clean up its volumes.
- `pnpm verify:ui` passed all three Playwright specs including mobile overflow.
  The audit covered 14 routes × 3 widths × 2 themes with no findings in
  `e2e/screenshots/contact-sheet.html`. Spot-checked General and Team at 390px.
  Next logged early stream closures during browser navigation. Disabled
  modules and the open brand editor are outside the route audit.
- The verify workflow runs all three commands on separate runners and retains
  UI evidence. PR #1, initialization tooling and new features remain separate.

## 2026-12-17 — Project generator and setup checker

- Landed foundation PR #6 at `9042d6f`. PRs #4 and #5 were closed as
  superseded. PR #1 remains separate.
- Added `pnpm project:new` with prompts and flags, a generation manifest,
  project-owned hex seeds and sender settings, isolated Supabase identity,
  context and setup checklist. The doctor uses the auth renderer to detect
  stale HTML and checks the TOML settings without printing credentials.
- The generated Spanish project's first audit exposed overlapping team
  roles and a clipped feedback table. Sized the role column to its content
  and adjusted table widths. Hid the Profile shortcut without Settings.
- Local validation passed. `pnpm verify` ran 162 tests, types, lint, build
  and guardrails. `pnpm verify:db` passed the SQL and RLS checks.
  `pnpm verify:ui` passed all three specs with 84 cells and no findings
  in `e2e/screenshots/contact-sheet.html`.
- Generated an English Overview-only project interactively and an es-MX
  project with custom seeds, Settings and feedback via flags. Both
  installed from the frozen lockfile and passed `pnpm verify`. The latter regenerated
  identical auth HTML, and reported missing env values until supplied with
  synthetic test settings. Visually checked mobile sign-in and feedback.
- Hosted provisioning, DNS, delivery, live authentication and deployment
  remain external steps in docs/NEW_PROJECT.md.
