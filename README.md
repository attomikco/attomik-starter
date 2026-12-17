# Attomik Starter

The canonical Attomik foundation for multi-user product applications:
one codebase cloned per project, configured — never rewritten.

**Stack**: Next.js (App Router, TypeScript) · Supabase (auth, Postgres +
RLS, storage) · Resend (email) · Vercel.

## What you get

- Magic-link auth with protected app routes and session refresh
- Workspaces with owner/admin/member/viewer roles, invitations, and an
  append-only audit trail (Settings → Activity)
- A brandable OKLCH skin engine: per-workspace colors, type, logos, radii,
  light/dark/system — edited live in Settings → General, rendered
  server-first
- A registry-driven module system: sidebar, palette, and routes all derive
  from `src/config/project.ts` + `src/core/modules/registry.ts`
- Canonical UI primitives (shell, tables, forms, dialogs, states) ported
  from the design reference in `/design-reference` (read-only inventory)

## Create a client project

From a Git checkout, run `pnpm install --frozen-lockfile` and then
`pnpm project:new` for prompts, or use flags for automation.

```sh
pnpm project:new --name "Café Norte" --slug cafe-norte --dir ../cafe-norte --locale es-MX --timezone America/Mexico_City --accent '#14532D' --neutral '#6B7280'
```

Use an empty destination. In the new project follow `SETUP.md` and run
`pnpm project:doctor` to check local settings without printing credentials.
The [new-project guide](docs/NEW_PROJECT.md) covers modules, public sender
and URL flags, missing settings and live service checks.

## Run the starter locally

```bash
pnpm install
cp .env.example .env.local        # fill in Supabase URL + publishable key
pnpm dev                          # http://localhost:3000
```

Sign in with a magic link; the first login bootstraps your workspace.
Full project setup (Supabase project, auth SMTP via Resend, deployment):
**docs/NEW_PROJECT.md** — follow it verbatim for a new product.

## Configure

- **Identity**: `src/config/project.ts` → `name` (used until Appearance is
  configured), plus module flags. Default surface is deliberately minimal:
  Overview + Settings; everything else ships disabled.
- **Branding**: Settings → General (persists per workspace).
- **Modules**: flip a flag, add registry metadata, guard the route —
  contract in **docs/MODULES.md**.
- **Migrations**: `supabase migration new <name>`, files in
  `supabase/migrations/`; auth config is code in `supabase/config.toml`
  (`SMTP_PASS=<resend key> supabase config push`).

## Commands

`pnpm dev` · `pnpm build` · `pnpm start` · `pnpm test` (node runner) ·
`pnpm typecheck`

## Verification

Use Node 24 and pnpm 10.33.0 (pinned in `package.json`). Install with
`pnpm install --frozen-lockfile`. The [verify workflow](.github/workflows/verify.yml)
runs all three commands as blocking jobs on pull requests and pushes to main.

| Command | What must pass |
| --- | --- |
| `pnpm verify` | Next route types, TypeScript, ESLint including i18n and admin imports, unit and static UI tests, production build, tracked-file secret scan |
| `pnpm verify:db` | Fresh migrations and local reset, SQL policy and grant tests, public-table RLS check |
| `pnpm verify:ui` | Production build and Playwright with real local sign-in, 390px mobile overflow check and full light/dark [UI audit](docs/UI_AUDIT.md) |

The last two commands need Docker and Supabase CLI **2.118.0** on PATH.
Install Chromium once with `pnpm exec playwright install chromium` (add
`--with-deps` on Linux). Run the commands sequentially in a checkout.
Each database-backed command creates and removes its own [local stack](docs/SUPABASE.md#tests).
No linked project, hosted credentials or local env file is required.
Add `--verbose` to see successful step output.

Codex starts at [AGENTS.md](AGENTS.md). Claude Code starts at [CLAUDE.md](CLAUDE.md).
Both follow [the agent contract](ai/AGENT_CONTRACT.md) and update the
[backlog](docs/tasks.md) and [build log](docs/build-log.md).

## Documentation

| Doc | Covers |
| --- | --- |
| docs/NEW_PROJECT.md | exact new-project checklist |
| docs/DEPLOYMENT.md | Vercel + production config |
| docs/ARCHITECTURE.md | technical map |
| docs/MODULES.md | module extension contract |
| docs/SUPABASE.md · AUTH · WORKSPACES · TEAM · AUDIT | backend systems |
| docs/BRANDING.md · DATA.md · SHELL.md | UI systems |
| docs/context.md · decisions.md · tasks.md | project facts, decisions and backlog |

`/design-reference` is the visual blueprint inventory for future modules —
read-only, never production runtime. Dev review tools live under `/dev/*`
and are blocked in production builds.
