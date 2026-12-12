/** Fail closed when production lacks valid Supabase configuration. */
export type SupabaseRuntimeState = "ready" | "development-unconfigured" | "production-unavailable"

export function supabaseRuntimeState(configured: boolean, nodeEnv: string | undefined): SupabaseRuntimeState {
  if (configured) return "ready"
  return nodeEnv === "production" ? "production-unavailable" : "development-unconfigured"
}
