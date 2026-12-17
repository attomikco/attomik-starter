import assert from "node:assert/strict"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test, type TestContext } from "node:test"
import { emailBrand } from "../../src/core/branding/email.ts"
import { projectSkin } from "../../src/core/branding/skins.ts"
import { checkProject } from "./check.ts"
import { writeProject } from "./generate.ts"
import { configure } from "./settings.ts"

const options = {
  name: "Café Norte", slug: "cafe-norte", locale: "es-MX", timezone: "America/Mexico_City",
  accent: "#14532D", neutral: "#788899", url: "https://cafe.test", sender: "auth@cafe.test",
  senderName: "Café Norte", modules: "overview,settings", feedback: true,
}
const project = configure(options)
const env = {
  NEXT_PUBLIC_SUPABASE_URL: "https://sample.supabase.co",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test_public_value",
  APP_EMAIL_FROM: "Café Norte <auth@cafe.test>",
  RESEND_API_KEY: "re_test-only-do-not-print",
}
const excluded = [".git/config", ".env", ".env.local", ".env.production", ".npmrc", ".vercel/project.json",
  "node_modules/foo/index.ts", ".next/types/routes.ts", "e2e/screenshots/audit/x.png", "test-results/auth/trace.zip",
  "supabase/.temp/project-ref", "supabase/.branches/main", "supabase/config.toml.bak", "src/credentials.json", "src/server.pem",
  "src/credentials.ts", "scripts/secrets.ts", "src/secrets/email.ts"]
const fixture = ["package.json", "README.md", "src/config/project.ts", "ai/templates/context.md",
  ".github/workflows/verify.yml", ".githooks/pre-push", "scripts/run-db-tests.sh", "ai/guardrails/secrets.ts", ...excluded]
const make = (out: string) => writeProject(out, project, fixture, "a".repeat(40), false)
function temp(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), "starter-test-"))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}

test("never overwrites an existing directory, hidden file or symlink", (t) => {
  const out = temp(t)
  writeFileSync(join(out, ".env"), "untouched")
  assert.throws(() => make(out), /empty directory/)
  assert.equal(readFileSync(join(out, ".env"), "utf8"), "untouched")
  symlinkSync(temp(t), join(out, "link"))
  assert.throws(() => make(join(out, "link")), /empty directory/)
  assert.throws(() => make("./nested-project"), /outside the starter/)
})

test("copy includes verification tooling but excludes credentials, artifacts and links", (t) => {
  const out = make(temp(t))
  for (const item of excluded) assert.equal(existsSync(join(out, item)), false, item)
  for (const item of [".github/workflows/verify.yml", ".githooks/pre-push", "scripts/run-db-tests.sh", "ai/guardrails/secrets.ts", ".env.example", "SETUP.md"]) {
    assert.ok(existsSync(join(out, item)), item)
  }
  const other = make(join(temp(t), "new"))
  const manifest = (root: string) => JSON.parse(readFileSync(join(root, "attomik.json"), "utf8"))
  assert.notEqual(manifest(out).localId, manifest(other).localId)
  assert.deepEqual(manifest(out).modules, ["overview", "settings"])
  assert.equal(manifest(out).starter.commit, "a".repeat(40))
})

test("stops before writing if public configuration contains a credential", (t) => {
  const out = join(temp(t), "blocked")
  const config = { ...project, name: "sb_" + "secret_" + "x".repeat(24) }
  assert.throws(() => writeProject(out, config, fixture, "a".repeat(40), false), /Possible credential/)
  assert.equal(existsSync(out), false)
})

test("project config, context, auth HTML and subject follow the selected identity and skin", async (t) => {
  const out = make(temp(t))
  const { projectConfig } = await import(join(out, "src/config/project.ts"))
  assert.deepEqual(projectConfig, project)
  assert.equal(projectConfig.locale, "es-MX")
  assert.equal(projectConfig.timeZone, "America/Mexico_City")
  assert.equal(projectConfig.features.feedbackWidget, true)
  const read = (path: string) => readFileSync(join(out, path), "utf8")
  assert.match(read("docs/context.md"), /Café Norte/)
  const html = read("supabase/templates/magic_link.html")
  assert.match(html, /Café Norte/)
  assert.ok(html.includes(emailBrand(projectSkin(project)).accent))
  assert.match(html, /\{\{ .ConfirmationURL \}\}/)
  assert.doesNotMatch(read("supabase/config.toml"), /Your sign-in link|auth@email.attomik.co/)
  assert.deepEqual(checkProject(out, project, env).errors, [])
})

test("refuses unavailable modules, invalid options and inconsistent features", () => {
  for (const id of ["media", "customers", "analytics", "orders", "unknown"]) {
    assert.throws(() => configure({ ...options, modules: "overview," + id }), /placeholder|planned/)
  }
  for (const invalid of [{ timezone: "+05:00" }, { timezone: "Mars/Olympus" }, { locale: "es" },
    { slug: "../oops" }, { accent: "blue" }, { url: "https://u:p@host.test" }, { name: "{{ .Token }}" },
    { modules: "settings" }, { modules: "overview" }]) {
    assert.throws(() => configure({ ...options, ...invalid }))
  }
  assert.equal(configure({ ...options, modules: "overview", feedback: false }).modules.settings, false)
})

test("doctor reports missing values and drift without exposing keys or rewriting files", (t) => {
  const out = make(temp(t))
  const missing = checkProject(out, project, {}).errors.join("\n")
  for (const name of Object.keys(env)) assert.ok(missing.includes(name))
  const template = join(out, "supabase/templates/magic_link.html")
  writeFileSync(template, "stale")
  const problems = checkProject(out, { ...project, appUrl: "https://other.test" }, { ...env, RESEND_API_KEY: "private-value" }).errors.join("\n")
  assert.match(problems, /redirect/)
  assert.match(problems, /build:auth-emails/)
  assert.match(problems, /RESEND_API_KEY/)
  assert.doesNotMatch(problems, /private-value|test_public_value/)
  assert.equal(readFileSync(template, "utf8"), "stale")
  writeFileSync(join(out, "supabase/config.toml"), "bad = private-value")
  assert.match(checkProject(out, project, env).errors.join("\n"), /config.toml/)
})

test("doctor distinguishes an absent CLI link from a conflicting hosted project", (t) => {
  const out = make(temp(t))
  assert.match(checkProject(out, project, env).warnings.join(" "), /No local Supabase link/)
  mkdirSync(join(out, "supabase/.temp"))
  writeFileSync(join(out, "supabase/.temp/project-ref"), "wrong-project")
  assert.match(checkProject(out, project, env).errors.join(" "), /linked Supabase project/)
  writeFileSync(join(out, "supabase/.temp/project-ref"), "sample")
  assert.deepEqual(checkProject(out, project, env).errors, [])
})
