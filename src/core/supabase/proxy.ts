import { NextResponse, type NextRequest } from "next/server"
import { createServerClient } from "@supabase/ssr"
import { projectConfig } from "@/config/project"
import { moduleRegistry, type ModuleDefinition } from "@/core/modules/registry"
import { getSupabaseEnv, hasSupabaseEnv } from "@/core/env"
import { supabaseRuntimeState } from "@/core/supabase/runtime-policy"

// Route prefixes owned by modules that are DISABLED in this project's
// config. Blocking here yields a true 404 status (streaming layouts commit
// 200 before a page-level notFound throws); requireModule() in the page
// remains the authoritative guard.
const disabledModulePrefixes = Object.values(moduleRegistry)
  .filter((m) => m.navigation && m.navigation.href !== "/" && !projectConfig.modules[m.id])
  .map((m) => m.navigation!.href)

// Same idea for child routes gated by a feature flag that is off.
const disabledFeaturePrefixes = Object.values<ModuleDefinition>(moduleRegistry).flatMap((m) =>
  (m.navigation?.children ?? [])
    .filter((c) => c.feature && !projectConfig.features[c.feature])
    .map((c) => c.href),
)

let warnedMissingEnv = false

/**
 * Refreshes the Supabase auth session on every matched request and forwards
 * the refreshed cookies both upstream (to Server Components) and back to the
 * browser. Called from src/proxy.ts. Page and action guards also
 * verify identity independently of these navigation redirects.
 */
export async function updateSession(request: NextRequest): Promise<NextResponse> {
  // Development review tools are not part of the production product: block
  // them here so they return a true 404 status (page-level guards would
  // stream a 200 before throwing notFound). Body renders the root 404.
  if (process.env.NODE_ENV === "production" && request.nextUrl.pathname.startsWith("/dev/")) {
    return NextResponse.rewrite(new URL("/__dev-tools-disabled", request.url))
  }

  const path = request.nextUrl.pathname
  if ([...disabledModulePrefixes, ...disabledFeaturePrefixes].some((p) => path === p || path.startsWith(p + "/"))) {
    return NextResponse.rewrite(new URL("/__module-disabled", request.url))
  }

  // Local UI development can run without Supabase, but production must
  // never silently bypass session validation due to missing configuration.
  const runtimeState = supabaseRuntimeState(hasSupabaseEnv(), process.env.NODE_ENV)
  if (runtimeState === "production-unavailable") {
    console.error("[supabase] Production Supabase configuration is missing or invalid.")
    return new NextResponse("Service unavailable", {
      status: 503,
      headers: { "Cache-Control": "no-store" },
    })
  }
  if (runtimeState === "development-unconfigured") {
    if (!warnedMissingEnv) {
      warnedMissingEnv = true
      console.warn(
        "[supabase] NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY not set — session refresh disabled.",
      )
    }
    return NextResponse.next({ request })
  }

  let supabaseResponse = NextResponse.next({ request })
  const { url, publishableKey } = getSupabaseEnv()

  const supabase = createServerClient(url, publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll()
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
        supabaseResponse = NextResponse.next({ request })
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options),
        )
      },
    },
  })

  // Do not run code between createServerClient and getClaims(): a subtle bug
  // can make sessions randomly log out. getClaims() validates the JWT and
  // refreshes an expired token; never trust getSession() in server code.
  const { data } = await supabase.auth.getClaims()

  // Route protection: signed-out page loads go to login with a return path.
  // Only GET/HEAD — redirecting a Server Action POST hands the client HTML
  // where it expects a flight response ("An unexpected response was received
  // from the server"). Non-GET requests pass through; the (app) layout's
  // requireUser() and the actions themselves still enforce auth.
  const { pathname, search } = request.nextUrl
  const isNavigation = request.method === "GET" || request.method === "HEAD"
  if (isNavigation && !data?.claims && !isPublicPath(pathname)) {
    const url = request.nextUrl.clone()
    url.pathname = "/login"
    url.search = `next=${encodeURIComponent(pathname + search)}`
    const redirect = NextResponse.redirect(url)
    // Carry any refreshed auth cookies onto the redirect, or sessions desync.
    supabaseResponse.cookies.getAll().forEach(({ name, value }) => redirect.cookies.set(name, value))
    return redirect
  }

  return supabaseResponse
}

/** Routes reachable without a session: the auth surface and diagnostics. */
function isPublicPath(pathname: string): boolean {
  return (
    pathname === "/login" ||
    pathname === "/verify" ||
    pathname === "/expired" ||
    pathname.startsWith("/auth/") ||
    pathname === "/api/health" ||
    pathname.startsWith("/api/health/") ||
    pathname === "/dev/theme" ||
    pathname === "/dev/auth"
  )
}
