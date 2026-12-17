# Start a client project

Use a Git checkout of Attomik Starter with Node 24 and pnpm 10.33.0.
Install with `pnpm install --frozen-lockfile`. Run `pnpm project:new` for
prompts or supply flags for a repeatable run. Passing any flag turns
prompts off. `pnpm project:new --help` lists the options.

```sh
pnpm project:new --name "Café Norte" --slug cafe-norte --dir ../cafe-norte \
  --locale es-MX --timezone America/Mexico_City \
  --accent '#14532D' --neutral '#6B7280' \
  --url https://app.cafenorte.mx --sender auth@mail.cafenorte.mx \
  --modules overview,settings --feedback
```

| Input | Rules and defaults |
| --- | --- |
| `--name`, `--slug`, `--dir` | Required in flag mode. Use a lowercase slug with digits and hyphens. Choose an empty or new directory outside the starter. Even a hidden file or existing Git repository prevents generation. |
| `--locale`, `--timezone` | `en` defaults to `America/New_York` and `es-MX` to `America/Mexico_City`. Any valid IANA zone is accepted. |
| `--accent`, `--neutral` | Hex seeds default to `#2f4fd0` and `#6b7280`. The [branding engine](BRANDING.md) derives light and dark themes. |
| `--url` | HTTPS origin without a path. Omit to start on `http://localhost:3000`. |
| `--sender`, `--sender-name` | Public email address and display name. Defaults are `auth@example.invalid` and the project name. Never pass API keys. |
| `--modules` | Comma-separated. Overview is required for sign-in. Settings is optional and included by default. Customers and Media are placeholders. Analytics and other planned modules are unavailable. |
| `--feedback` | Opt in to the feedback widget and inbox. Requires Settings. Its migrations ship with the starter. The palette and themes are built in. Notifications are unavailable. |

## What gets written

Start from a clean checkout for a reproducible result. The generator copies
allowlisted Git-tracked working files, including the lockfile, hooks, CI, agent
instructions, reference materials, migrations and tests. It excludes history,
installed packages, builds, test results, environment files and Supabase link
state. It creates a fresh `.env.example` and assigns a random suffix to the
local Supabase ID. Nothing is provisioned or pushed.

- `src/config/project.ts` owns public identity, locale, time zone, brand
  seeds, modules and features. `package.json` uses the slug.
- `attomik.json` records the source commit, version, tracked modification
  status, initial enabled modules and local ID. It is an upgrade reference.
  Runtime flags continue to come from project configuration.
- `docs/context.md` starts from `ai/templates/context.md`. Fill in its
  TODOs. `SETUP.md` is the client checklist.
- `supabase/config.toml` and generated auth HTML use the chosen sender,
  URL, language and brand. After changing name, locale or colour seeds, run
  `pnpm build:auth-emails`. If it reports a subject or path mismatch,
  update the indicated TOML section and rerun. Never edit generated HTML.

## Check the generated project

```sh
cd ../cafe-norte
git init
pnpm install --frozen-lockfile
cp .env.example .env.local
pnpm project:doctor
```

The first doctor run should fail until setup is complete. It reads `.env`,
then `.env.local`, then shell variables with highest priority. It checks
configuration, module dependencies, key formats, SMTP and redirect settings,
and compares the auth email with a fresh render. If a local CLI link exists,
it compares standard hosted Supabase URLs with the linked project ref. It prints setting names
without credential values. `FAIL` exits nonzero, `WARN` flags a review item,
and `LIVE` lists checks that require external access. Running the doctor in
the starter itself flags its intentional defaults. It makes no network calls.

## Connect services

1. **Supabase** — create the client project. Add `NEXT_PUBLIC_SUPABASE_URL`
   and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` to `.env.local`. Use a public
   key, never a service-role key. Keep the generated `project_id` local.
   Run `supabase link --project-ref YOUR_REF` separately. Check the linked
   target and review migration files before running `supabase db push`.
   Verify RLS and grants. Once versions agree, `git config hooks.checkMigrations true`
   enables the optional pre-push comparison.
2. **Auth** — set the final `appUrl` and matching `auth.site_url`.
   Include that origin and localhost with `/**` in `additional_redirect_urls`.
   Keep signups enabled, confirmations off and the 900-second magic-link
   expiry. Review any additional preview redirects before allowing them.
3. **Resend** — verify SPF/DKIM for the sending domain. Match `senderName` and
   `senderEmail` to SMTP `sender_name` and `admin_email`. Set `APP_EMAIL_FROM`
   to `Name <address>` and `RESEND_API_KEY` to a sending-only key for the app.
   Use a separate sending-only key for Supabase Auth. Keep SMTP on
   `smtp.resend.com` port 465 with user `resend` and `pass = "env(SMTP_PASS)"`.
   Inject `SMTP_PASS` through a secret manager only for `supabase config push`
   after reviewing the linked project. Never commit keys.
4. **Verify** — rerun `pnpm project:doctor`. Review and stage the generated
   files so the secret scan covers them. Run [all three verification suites](../README.md#verification).
   Start `pnpm dev`. Confirm `/api/health/supabase` returns `{"ok":true}`,
   request a real magic link, verify its sender and callback, and check the
   first owner's workspace, activity, branding and team invitation when enabled.
5. **Vercel** — import the new repository and configure Production and Preview
   with the same four app variables. Check allowed callback origins and apply
   migrations before deploying. Follow [deployment checks](DEPLOYMENT.md)
   against the deployed domain. The doctor cannot confirm DNS, credentials,
   delivery, database state or live connectivity.


## Localhost troubleshooting

### HTTP 431 during auth

Every Supabase project you sign in to on `localhost` sets its own chunked
auth cookies, and they all share the one `localhost` cookie jar. After a
few local projects the combined headers can exceed the server's limit and
requests fail with **431 Request Header Fields Too Large** (or auth
behaves erratically).

Recovery:

- clear cookies/site data for `localhost`, or
- use a clean browser profile / incognito window.

Cookies are scoped to the host. Different ports on localhost still share
cookies. Use distinct browser profiles for concurrent projects.

### "Something went wrong" on the very first page load after login

First sign-in bootstraps the workspace, and that first load may resolve it
from several concurrent requests. The bootstrap is race-safe in the
current starter (concurrent racers converge on one workspace, one owner
membership, one settings row — see docs/WORKSPACES.md), so this should
not happen. If a project cloned from an older starter shows a fatal
"could not start this page" screen once after the magic-link callback and
works on reload, it is missing the race-safe bootstrap — port
`src/core/workspace/bootstrap.ts` and `src/app/error.tsx` from the
current starter.

## First Codex or Claude Code prompt

Paste this as the first prompt when starting product work on the clone:

```
Read AGENTS.md, CLAUDE.md, README.md, docs/context.md, docs/ARCHITECTURE.md,
docs/MODULES.md, and the detailed docs relevant to what follows
(DATA, TEAM, AUDIT, BRANDING, AUTH, SUPABASE, SHELL). Review
design-reference/ — it is the read-only visual source of truth.

Then, before writing any code, analyze the product we are building:
<describe the product here>

Produce:
- the domain model (entities and relationships)
- the project-specific modules we need, and what each owns
- which starter primitives each screen reuses (DataTable, forms,
  records, shell) — nothing custom where a canonical primitive exists
- the database tables, workspace-scoped with RLS, plus audit events
- the permission matrix per role
- the routes/screens per module
- an implementation sequence in small verifiable steps

Do not modify core architecture (src/core, src/ui, the module registry
pattern, auth, workspace, or audit foundations) merely because this
product is different — extend through the documented module contract.
```
