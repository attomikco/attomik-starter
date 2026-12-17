import { test } from "node:test"
import assert from "node:assert/strict"
import { hasSupabaseEnv } from "../env/index.ts"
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

test("production checks the actual environment before session refresh", (t) => {
  const saved = process.env
  process.env = { ...saved }
  t.after(() => { process.env = saved })
  const url = "https://example.supabase.co"
  const key = "sb_publishable_local"
  const state = (endpoint: string, credential: string) => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = endpoint
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = credential
    return supabaseRuntimeState(hasSupabaseEnv(), "production")
  }
  const token = (role: string) => "header." + Buffer.from(JSON.stringify({ role })).toString("base64url") + ".signature"
  for (const invalid of ["", "invalid", "file:///tmp"]) {
    assert.equal(state(invalid, key), "production-unavailable")
  }
  for (const invalid of ["", "  ", "invalid", token("service_role")]) {
    assert.equal(state(url, invalid), "production-unavailable")
  }
  assert.equal(state(url, key), "ready")
  assert.equal(state("http://127.0.0.1:58321", token("anon")), "ready")
})
