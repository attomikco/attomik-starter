// Catch even invalid project imports without echoing source text or secrets.
try {
  const { checkLocal } = await import("./check.ts")
  const { errors, warnings } = checkLocal()
  for (const problem of errors) console.error(`FAIL  ${problem}`)
  for (const note of warnings) console.log(`WARN  ${note}`)
  if (errors.length) {
    console.error(`${errors.length} setup problem(s). Review src/config/project.ts, .env.local and supabase/config.toml.`)
    process.exitCode = 1
  } else {
    console.log("PASS  Local identity, locale, timezone, modules, environment format, redirects, SMTP settings and generated auth mail.")
  }
} catch {
  console.error("FAIL  Cannot load setup. Check dependencies, src/config/project.ts (including brand hex values), package.json and attomik.json.")
  process.exitCode = 1
}
console.log("LIVE  Still verify Supabase linking, migrations and login, Resend domain and delivery, and Vercel deployment. See docs/NEW_PROJECT.md.")
export {}
