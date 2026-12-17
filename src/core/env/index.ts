import { z } from "zod"
import { projectConfig } from "../../config/project.ts"

/**
 * Canonical environment layer. Builds and local UI development can run
 * without credentials. The production proxy refuses unconfigured requests.
 *
 * NEXT_PUBLIC_* values are inlined into the browser bundle at build time,
 * so they must be referenced as literal `process.env.NEXT_PUBLIC_...`
 * expressions — never via dynamic lookup.
 */

// Shape check only. Supabase verifies the actual credential. Older local
// stacks use the anon JWT instead of an sb_publishable_ key.
function isPublicKey(key: string) {
  if (/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) return true
  if (!/^[\w-]+\.[\w-]+\.[\w-]+$/.test(key)) return false
  try {
    return JSON.parse(atob(key.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).role === "anon"
  } catch {
    return false
  }
}

export const supabaseEnvSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url({
    protocol: /^https?$/,
    error: "NEXT_PUBLIC_SUPABASE_URL must be a valid URL (https://<ref>.supabase.co)",
  }),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().refine(isPublicKey, {
    error: "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY must be a publishable key or anon JWT",
  }),
})

function readSupabaseEnv() {
  return {
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  }
}

/** True when both Supabase variables are set. Never throws. */
export function hasSupabaseEnv(): boolean {
  return supabaseEnvSchema.safeParse(readSupabaseEnv()).success
}

/** Validated Supabase credentials. Throws with a clear message when missing. */
export function getSupabaseEnv(): { url: string; publishableKey: string } {
  const parsed = supabaseEnvSchema.safeParse(readSupabaseEnv())
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`)
    throw new Error(
      `Supabase environment is not configured:\n${issues.join("\n")}\n` +
        "Copy .env.example to .env.local and fill in your project values.",
    )
  }
  return {
    url: parsed.data.NEXT_PUBLIC_SUPABASE_URL,
    publishableKey: parsed.data.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  }
}

/** Server-only Resend API key for app-sent email (invitations). Optional. */
export function getResendKey(): string | null {
  const key = process.env.RESEND_API_KEY
  return key && key.trim() ? key.trim() : null
}

/**
 * The From identity for app-sent mail (invitations). Must be an address on
 * a domain verified in Resend — all app/auth email leaves from
 * email.attomik.co unless a project overrides it.
 */
export const DEFAULT_APP_EMAIL_FROM = `${projectConfig.senderName} <${projectConfig.senderEmail}>`

export function getAppEmailFrom(): string {
  return process.env.APP_EMAIL_FROM?.trim() || DEFAULT_APP_EMAIL_FROM
}
