import { execFileSync, spawnSync } from "node:child_process"
import { randomBytes } from "node:crypto"
import { lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs"
import { dirname, join, relative, resolve } from "node:path"
import { stringify } from "smol-toml"
import { scanText } from "../../ai/guardrails/secrets.ts"
import type { ProjectConfig } from "../../src/config/project.ts"
import { MAGIC_LINK_TTL_MINUTES } from "../../src/core/email/templates.ts"
import { authEmails } from "../build-auth-emails.ts"
import { localUrl } from "./settings.ts"

const rootFiles = new Set([
  ".claude/settings.json", ".githooks/pre-push", ".github/dependabot.yml",
  ".github/workflows/verify.yml", ".gitignore", "AGENTS.md", "CLAUDE.md", "README.md",
  "package.json", "pnpm-lock.yaml", "tsconfig.json", "eslint.config.mjs", "next.config.ts",
  "playwright.config.ts", "emails/.gitkeep", "supabase/modules/.gitkeep", "ai/guardrails/secrets.ts",
])

export function starterFile(path: string) {
  if (rootFiles.has(path)) return true
  if (/(^|\/)(\.|node_modules\/|dist\/|coverage\/|test-results\/|playwright-report\/|screenshots\/|credentials?\b|secrets?\b)/i.test(path)) return false
  return /^(src|scripts|e2e)\/.+\.(tsx?|css|sh)$/.test(path) ||
    /^ai\/.+\.(ts|md)$/.test(path) || path === "ai/guardrails/rls-allowlist.json" ||
    /^docs\/.+\.md$/.test(path) || /^design-reference\/.+\.(md|html|js)$/.test(path) ||
    /^supabase\/(migrations|modules|tests)\/.+\.sql$/.test(path)
}

function destination(dir: string, root: string) {
  if (!dir.trim()) throw new Error("Choose an empty destination outside the starter.")
  const out = resolve(dir)
  const entry = lstatSync(out, { throwIfNoEntry: false })
  if (entry && (!entry.isDirectory() || readdirSync(out).length)) {
    throw new Error("Destination must be an empty directory or a new path. Nothing was overwritten.")
  }
  let parent = out
  while (!lstatSync(parent, { throwIfNoEntry: false })) parent = dirname(parent)
  const physical = resolve(realpathSync(parent), relative(parent, out))
  if (physical === root || physical.startsWith(root + "/")) throw new Error("Choose a destination outside the starter.")
  return out
}

const checklist = `# Connect this project

- [ ] Set the final HTTPS origin and sender in src/config/project.ts and supabase/config.toml. Keep localhost for development redirects.
- [ ] Create a Supabase project. Put its URL and publishable key in .env.local. Keep the generated local project_id. Link with supabase link --project-ref YOUR_REF, review migrations, then run supabase db push against that project.
- [ ] Verify the sending domain in Resend. Set RESEND_API_KEY and APP_EMAIL_FROM for invitations. Supply a separate SMTP_PASS only when running supabase config push after reviewing the linked target and redirects.
- [ ] Run pnpm build:auth-emails and pnpm project:doctor. Test a real magic link, workspace bootstrap and invitation. See docs/NEW_PROJECT.md.
- [ ] Import the repository into Vercel. Configure Production and Preview environment variables and allowed auth redirects. Deploy and check /api/health/supabase and the production sign-in flow.
`

function projectFiles(config: ProjectConfig, source: Map<string, string>, commit: string, modified: boolean) {
  const files = new Map(source)
  const pkg = JSON.parse(source.get("package.json")!)
  const modules = Object.keys(config.modules).filter((id) => config.modules[id])
  const localId = config.slug.slice(0, 23) + "-" + randomBytes(6).toString("hex")
  const json = (value: unknown) => JSON.stringify(value, null, 2) + "\n"
  files.set("package.json", json({ ...pkg, name: config.slug }))
  files.set("attomik.json", json({ starter: { commit, version: pkg.version, modified }, modules, localId }))
  const original = source.get("src/config/project.ts")!
  const pattern = /export const projectConfig = \{[\s\S]*?\} as const satisfies ProjectConfig/
  if (!pattern.test(original)) throw new Error("Check the project configuration template.")
  files.set("src/config/project.ts", original.replace(pattern, () =>
    `export const projectConfig = ${JSON.stringify(config, null, 2)} as const satisfies ProjectConfig`))
  const context = source.get("ai/templates/context.md")!
    .replace("<project name>", () => config.name)
    .replace(/<!--\nCopy to docs[\s\S]*?-->\n/, "")
    .replace("## Product\n", () => `## Product\n${config.name} (${config.slug})\n`)
    .replace("## Architecture\n", "## Architecture\nNext.js and Supabase. See docs/ARCHITECTURE.md and docs/MODULES.md.\n")
    .replace("## Current state\n", () => `## Current state\n${config.locale} · ${config.timeZone}. Enabled modules: ${modules.join(", ")}. See SETUP.md.\n`)
    .replace(/<!--[\s\S]*?-->/g, "TODO")
  files.set("docs/context.md", context)
  files.set("docs/tasks.md", "# Tasks\n\n## NOW\n\nComplete SETUP.md.\n\n## NEXT\n\n## BLOCKED\n\n## IDEAS\n")
  files.set("docs/build-log.md", `# Build log\n\nCreated from starter ${commit}. See attomik.json and SETUP.md.\n`)
  files.set("SETUP.md", checklist)
  files.set("README.md", `# ${config.name}\n\nStart with [SETUP.md](SETUP.md). Starter provenance lives in attomik.json.\n\n` +
    source.get("README.md")!.slice(source.get("README.md")!.indexOf("## Verification")))
  files.set(".env.example", `# Copy to .env.local. Never commit credentials.
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
RESEND_API_KEY=
APP_EMAIL_FROM="${config.senderName} <${config.senderEmail}>"
`)
  // Construct only the starter's public settings. Never inherit linked refs,
  // SMTP passwords, URLs, or custom providers from a developer's local config.
  const emails = authEmails(config)
  for (const email of emails) files.set(email.path, email.html)
  files.set("supabase/config.toml", stringify({
    project_id: localId, api: { auto_expose_new_tables: false },
    auth: {
      site_url: config.appUrl,
      additional_redirect_urls: [...new Set([localUrl, config.appUrl])].map((url) => url + "/**"),
      email: {
        enable_signup: true, enable_confirmations: false, otp_expiry: MAGIC_LINK_TTL_MINUTES * 60,
        smtp: { enabled: true, host: "smtp.resend.com", port: 465, user: "resend",
          pass: "env(SMTP_PASS)", admin_email: config.senderEmail, sender_name: config.senderName },
        template: Object.fromEntries(emails.map((email) =>
          [email.id, { subject: email.subject, content_path: "./" + email.path }])),
      },
      rate_limit: { email_sent: 100 },
    },
  }))
  return files
}

export function generate(dir: string, config: ProjectConfig) {
  const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8" }).trimEnd()
  const commit = git("rev-parse", "HEAD")
  const changed = spawnSync("git", ["diff", "--quiet", "HEAD"])
  if (changed.status !== 0 && changed.status !== 1) throw new Error("Could not inspect starter revision.")
  return writeProject(dir, config, git("ls-files", "-z").split("\0"), commit, changed.status === 1)
}

export function writeProject(dir: string, config: ProjectConfig, tracked: string[], commit: string, modified: boolean) {
  const root = realpathSync(process.cwd())
  const out = destination(dir, root)
  const paths = tracked.filter(starterFile)
  const source = new Map<string, string>()
  const modes = new Map<string, number>()
  for (const path of paths) {
    const stat = lstatSync(path)
    if (!stat.isFile() || realpathSync(path) !== join(root, path)) throw new Error(`Refusing linked source: ${path}`)
    source.set(path, readFileSync(path, "utf8"))
    modes.set(path, stat.mode & 0o755)
  }
  const files = projectFiles(config, source, commit, modified)
  for (const [path, data] of files) {
    if (scanText(path, data).length) throw new Error(`Possible credential in ${path}. Review it before generating.`)
  }
  mkdirSync(out, { recursive: true })
  for (const [path, data] of files) {
    const file = join(out, path)
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, data, { mode: modes.get(path) ?? 0o644, flag: "wx" })
  }
  return out
}
