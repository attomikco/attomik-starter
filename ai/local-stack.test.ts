import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { verificationConfig } from "./local-stack.ts"

const source = readFileSync("supabase/config.toml", "utf8")

test("verification isolates ports and identity, disables SMTP and retains explicit grants", () => {
  const config = verificationConfig(source, "verify-test")
  assert.match(config, /^project_id = "verify-test"$/m)
  assert.match(config, /\[db\]\nport = 58322\nshadow_port = 58320/)
  assert.match(config, /\[api\]\nport = 58321\nauto_expose_new_tables = false/)
  assert.match(config, /\[auth.email.smtp\]\nenabled = false/)
})

test("verification refuses to start if it cannot isolate the checked-in config", () => {
  for (const marker of ["project_id", "[api]", "[auth.email.smtp]"]) {
    assert.throws(() => verificationConfig(source.replace(marker, "unknown"), "verify-test"), /Unexpected Supabase config/)
  }
})
