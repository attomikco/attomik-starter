import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { parseEnv } from "node:util"
import { parse } from "smol-toml"
import { z } from "zod"
import { projectConfig, type ProjectConfig } from "../../src/config/project.ts"
import { projectSkin, skins } from "../../src/core/branding/skins.ts"
import { brandContrastIssues } from "../../src/core/branding/seeds.ts"
import { MAGIC_LINK_TTL_MINUTES } from "../../src/core/email/templates.ts"
import { supabaseEnvSchema } from "../../src/core/env/index.ts"
import { authEmails, matchesTemplate } from "../build-auth-emails.ts"
import { configProblems, localUrl, missingSender, validOrigin } from "./settings.ts"

const schema = z.object({
  project_id: z.string().regex(/^[\w-]+$/),
  api: z.object({ auto_expose_new_tables: z.literal(false) }),
  auth: z.object({
    site_url: z.string(), additional_redirect_urls: z.array(z.string()),
    email: z.object({
      enable_signup: z.literal(true), enable_confirmations: z.literal(false),
      otp_expiry: z.literal(MAGIC_LINK_TTL_MINUTES * 60),
      smtp: z.object({
        enabled: z.literal(true), host: z.literal("smtp.resend.com"),
        port: z.literal(465), user: z.literal("resend"), pass: z.literal("env(SMTP_PASS)"),
        admin_email: z.string(), sender_name: z.string(),
      }),
      template: z.record(z.string(), z.object({ subject: z.string(), content_path: z.string() })),
    }),
  }),
})

export function checkProject(root: string, c: ProjectConfig, env: Record<string, string | undefined>) {
  const read = (path: string) => readFileSync(join(root, path), "utf8")
  const errors = configProblems(c)
  const warnings: string[] = []
  if (!Object.hasOwn(skins, c.skin)) errors.push("Choose a known skin preset in src/config/project.ts.")
  if (c.name === "Attomik Starter" || c.slug === "attomik-starter" || c.senderName === "Attomik Starter") {
    errors.push("Replace the starter identity in src/config/project.ts.")
  }
  if (c.appUrl === localUrl || /^https:\/\/(localhost|127\.0\.0\.1|\[::1\])(:|$)/.test(c.appUrl)) {
    errors.push("Set appUrl to the deployed HTTPS origin and update Supabase redirects.")
  }
  if (c.senderEmail === missingSender || c.senderEmail === "auth@email.attomik.co" || c.senderEmail.endsWith(".invalid")) {
    errors.push("Replace senderEmail with your verified domain address and update SMTP and APP_EMAIL_FROM.")
  }
  if (JSON.parse(read("package.json")).name !== c.slug) errors.push("Match package.json name to the project slug.")
  const manifest = existsSync(join(root, "attomik.json")) ? JSON.parse(read("attomik.json")) : null
  if (manifest) {
    if (manifest.starter?.modified) warnings.push("The starter had uncommitted changes. Review them before upgrading.")
    if (!/^[a-f0-9]{40}$/.test(manifest.starter?.commit) || !manifest.starter.version || !Array.isArray(manifest.modules)) {
      errors.push("Restore starter revision, version and initial modules in attomik.json.")
    }
  } else warnings.push("No attomik.json found. Record the source revision before upgrading.")

  const endpoint = env.NEXT_PUBLIC_SUPABASE_URL ?? ""
  if (!validOrigin(endpoint) || !endpoint.startsWith("https://") || endpoint.includes("your-project-ref") || endpoint.includes("mduqytyqfdhymtrrjtbj")) {
    errors.push("Set NEXT_PUBLIC_SUPABASE_URL to the client project's HTTPS Supabase origin.")
  }
  const link = "supabase/.temp/project-ref"
  if (existsSync(join(root, link))) {
    const ref = read(link).trim()
    const hosted = /^https:\/\/([a-z0-9-]+)\.supabase\.co$/.exec(endpoint)
    if (!ref || ref === "mduqytyqfdhymtrrjtbj" || (hosted && hosted[1] !== ref)) {
      errors.push("Check the linked Supabase project against NEXT_PUBLIC_SUPABASE_URL before pushing migrations.")
    }
  } else warnings.push("No local Supabase link found. Confirm the intended project before applying migrations.")
  const key = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  if (!supabaseEnvSchema.shape.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.safeParse(key).success || key?.includes("your_key_here")) {
    errors.push("Set NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY to a public Supabase key.")
  }
  if (!/^re_[\w-]+$/.test(env.RESEND_API_KEY ?? "") || env.RESEND_API_KEY?.includes("your_sending_key_here")) {
    errors.push("Set RESEND_API_KEY to a sending-only key for invitations.")
  }
  if (env.APP_EMAIL_FROM !== `${c.senderName} <${c.senderEmail}>`) {
    errors.push("Match APP_EMAIL_FROM to the project sender in Name <address> format.")
  }

  try {
    const result = schema.safeParse(parse(read("supabase/config.toml")))
    if (!result.success) {
      for (const issue of result.error.issues) errors.push(`Check supabase/config.toml setting ${issue.path.join(".")} against docs/NEW_PROJECT.md.`)
    } else {
      const { project_id, auth } = result.data
      if (project_id === "mduqytyqfdhymtrrjtbj") errors.push("Replace the starter Supabase project_id with a distinct local ID.")
      if (manifest && manifest.localId !== project_id) {
        errors.push("Match Supabase project_id to attomik.json localId. Link the remote separately.")
      }
      if (auth.site_url !== c.appUrl || ![localUrl, c.appUrl].every((url) => auth.additional_redirect_urls.includes(url + "/**"))) {
        errors.push("Match auth.site_url and additional_redirect_urls to appUrl and allow localhost development.")
      }
      const { smtp, template } = auth.email
      if (smtp.admin_email !== c.senderEmail || smtp.sender_name !== c.senderName) errors.push("Match SMTP admin_email and sender_name to project settings.")
      for (const email of authEmails(c)) {
        if (!matchesTemplate(template, email)) errors.push(`Correct auth.email.template.${email.id} subject and path using pnpm build:auth-emails.`)
        if (!existsSync(join(root, email.path)) || read(email.path) !== email.html) errors.push(`Regenerate ${email.path} with pnpm build:auth-emails.`)
      }
    }
  } catch {
    errors.push("Check supabase/config.toml syntax, auth templates and the project locale and skin.")
  }
  if (errors.length === 0 && brandContrastIssues(projectSkin(c)).length) warnings.push("Review accent contrast in Settings → General.")
  return { errors, warnings }
}

export function checkLocal() {
  const settings = (file: string) => existsSync(file) ? parseEnv(readFileSync(file, "utf8")) : {}
  return checkProject(process.cwd(), projectConfig, { ...settings(".env"), ...settings(".env.local"), ...process.env })
}
