// Disposable local environment for verify:db and verify:ui. Never copy link
// metadata, reuse a developer's database, or print CLI credentials.
import { spawnSync } from "node:child_process"
import { randomBytes } from "node:crypto"
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

export function verificationConfig(source: string, project: string) {
  const config = source.replace(/^#.*\n/gm, "")
  const id = /^project_id = ".*"$/m
  const api = /^\[api\]$/m
  const smtp = /^\[auth.email.smtp\]\nenabled = (true|false)$/m
  if (!id.test(config) || !api.test(config) || !smtp.test(config)) {
    throw new Error("Unexpected Supabase config. Check verification project, ports and SMTP settings.")
  }
  return config
    .replace(id, `project_id = "${project}"`)
    .replace(api, "[db]\nport = 58322\nshadow_port = 58320\n\n[api]\nport = 58321")
    .replace(smtp, "[auth.email.smtp]\nenabled = false")
}

export function withLocalStack(run: (env: Partial<NodeJS.ProcessEnv>) => void) {
  // CLI 2.118 truncates long IDs on start but not on stop.
  const project = "verify-" + randomBytes(10).toString("hex")
  const dir = mkdtempSync(join(tmpdir(), "starter-verify-"))
  const root = join(dir, "supabase")
  function cli(...args: string[]) {
    const result = spawnSync("supabase", [...args, "--workdir", dir], {
      encoding: "utf8", stdio: ["ignore", "pipe", "inherit"],
      env: { ...process.env, SMTP_PASS: "local-only" },
    })
    if (result.error) throw result.error
    if (result.status !== 0) throw new Error(`supabase ${args[0]} failed for ${project}`)
    return result.stdout
  }

  try {
    const config = verificationConfig(readFileSync("supabase/config.toml", "utf8"), project)
    cpSync("supabase", root, { recursive: true, filter: (path) => !path.includes("/.") && path !== "supabase/config.toml" })
    writeFileSync(join(root, "config.toml"), config)
    console.log(`Starting isolated Supabase project ${project}`)
    try {
      cli("start", "-x", "studio,imgproxy,edge-runtime,logflare,vector,supavisor,realtime,mailpit,postgres-meta")
      cli("db", "reset", "--local")
      const status = JSON.parse(cli("status", "-o", "json"))
      if (status.API_URL !== "http://127.0.0.1:58321" ||
          !/^postgresql:\/\/[^@]+@127\.0\.0\.1:58322\/postgres$/.test(status.DB_URL) ||
          !status.ANON_KEY || !status.SERVICE_ROLE_KEY) {
        throw new Error("Expected local verification ports and keys from supabase status")
      }
      run({
        DATABASE_URL: status.DB_URL,
        E2E_SUPABASE_URL: status.API_URL,
        E2E_SUPABASE_PUBLISHABLE_KEY: status.ANON_KEY,
        E2E_SUPABASE_SERVICE_ROLE_KEY: status.SERVICE_ROLE_KEY,
        E2E_ROUTES: undefined, E2E_WIDTHS: undefined,
      })
    } finally {
      cli("stop", "--project-id", project, "--no-backup")
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}
