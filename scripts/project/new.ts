import { parseArgs } from "node:util"
import { createInterface } from "node:readline/promises"
import { stdin, stdout } from "node:process"
import { configure, supported } from "./settings.ts"
import { generate } from "./generate.ts"

const usage = `pnpm project:new                  interactive
pnpm project:new --name "Casa Luna" --slug casa-luna --dir ../casa-luna
  [--locale en|es-MX] [--timezone America/Mexico_City]
  [--accent '#14532d'] [--neutral '#6b7280']
  [--url https://app.yourdomain.com] [--sender auth@mail.yourdomain.com]
  [--sender-name "Casa Luna"] [--modules overview,settings] [--feedback]

Available: ${supported.join(", ")}. Overview is required. Feedback needs Settings.
Customers and Media are placeholders. Analytics and other planned modules are unavailable.
Passing flags disables prompts. Supply only public settings, never credentials.`

async function main() {
  const { values } = parseArgs({ options: {
    name: { type: "string" }, slug: { type: "string" }, dir: { type: "string" },
    locale: { type: "string" }, timezone: { type: "string" }, accent: { type: "string" },
    neutral: { type: "string" }, url: { type: "string" }, sender: { type: "string" },
    "sender-name": { type: "string" }, modules: { type: "string" },
    feedback: { type: "boolean" }, help: { type: "boolean", short: "h" },
  } })
  if (values.help) return console.log(usage)
  const interactive = process.argv.length === 2
  if (!interactive && (!values.dir || !values.slug || !values.name)) throw new Error(usage)
  const rl = interactive ? createInterface({ input: stdin, output: stdout }) : undefined
  const ask = async (label: string, value?: string, fallback = "") =>
    rl ? (await rl.question(`${label}${fallback ? " [" + fallback + "]" : ""}: `)).trim() || fallback : (value ?? fallback)
  try {
    const name = await ask("Project name", values.name)
    const slug = await ask("Slug", values.slug)
    const dir = await ask("Empty destination", values.dir, "../" + slug)
    const locale = await ask("Language (en / es-MX)", values.locale, "en")
    const timezone = await ask("IANA timezone", values.timezone, locale === "es-MX" ? "America/Mexico_City" : "America/New_York")
    const accent = await ask("Accent hex", values.accent, "#2f4fd0")
    const neutral = await ask("Neutral hex", values.neutral, "#6b7280")
    const url = await ask("Application HTTPS origin (optional)", values.url)
    const sender = await ask("Sender email (optional)", values.sender)
    const senderName = await ask("Sender display name", values["sender-name"], name)
    const modules = await ask("Modules (overview required, settings optional)", values.modules, supported.join(","))
    const answer = await ask("Enable feedback? (yes/no)", values.feedback ? "yes" : "no", "no")
    if (!/^(y(es)?|no?)$/i.test(answer)) throw new Error("Choose yes or no for feedback.")
    const config = configure({ name, slug, locale, timezone, accent, neutral, url, sender, senderName, modules, feedback: /^y/i.test(answer) })
    const out = generate(dir, config)
    const quoted = "'" + out.replaceAll("'", "'\\''") + "'"
    console.log(`Created project. Next run:
  cd ${quoted}
  git init
  pnpm install --frozen-lockfile
  cp .env.example .env.local
  pnpm project:doctor

Follow SETUP.md to finish Supabase, Resend and Vercel. The doctor reports missing values until configured.
After setup run:
  git add .
  pnpm verify
  pnpm verify:db
  pnpm exec playwright install chromium
  pnpm verify:ui
  pnpm dev`)
  } finally {
    rl?.close()
  }
}

main().catch((error) => {
  console.error(error.message)
  process.exitCode = 1
})
