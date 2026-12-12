import { test } from "node:test"
import assert from "node:assert/strict"
import { supabaseRuntimeState } from "./runtime-policy.ts"

test("production rejects missing or invalid Supabase configuration", () => {
  assert.equal(supabaseRuntimeState(false, "production"), "production-unavailable")
})

test("a configured app can serve requests in any environment", () => {
  for (const env of ["production", "development", "test", undefined]) {
    assert.equal(supabaseRuntimeState(true, env), "ready")
  }
})

test("development and test builds can run without Supabase credentials", () => {
  assert.equal(supabaseRuntimeState(false, "development"), "development-unconfigured")
  assert.equal(supabaseRuntimeState(false, "test"), "development-unconfigured")
  assert.equal(supabaseRuntimeState(false, undefined), "development-unconfigured")
})
