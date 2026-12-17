// Supabase delivers static HTML with Go template placeholders. Generation,
// verification and the CLI all render the same catalog as Settings → Emails.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { parse } from "smol-toml"
import { projectConfig, type ProjectConfig } from "../src/config/project.ts"
import { projectSkin } from "../src/core/branding/skins.ts"
import { emailBrand } from "../src/core/branding/email.ts"
import { emailPalettes, emailTemplates, renderTemplate } from "../src/core/email/index.ts"

export function authEmails(config: ProjectConfig) {
  const skin = projectSkin(config)
  const palettes = emailPalettes({ light: emailBrand(skin, "light"), dark: emailBrand(skin, "dark") })
  return emailTemplates.flatMap((def) => {
    if (def.delivery !== "supabase" || !def.supabaseVars) return []
    const { subject, html } = renderTemplate(def, def.supabaseVars, {
      locale: config.locale, brandName: config.name, logoUrl: null, palettes,
    })
    return [{ id: def.id, path: `supabase/templates/${def.id}.html`, subject, html }]
  })
}

export type TemplateSettings = Record<string, { subject: string; content_path: string }>

export function matchesTemplate(settings: TemplateSettings | undefined, email: ReturnType<typeof authEmails>[number]) {
  return settings?.[email.id]?.subject === email.subject && settings[email.id].content_path === `./${email.path}`
}

if (import.meta.main) {
  const config = parse(readFileSync("supabase/config.toml", "utf8")) as unknown as {
    auth: { email: { template: TemplateSettings } }
  }
  mkdirSync("supabase/templates", { recursive: true })
  for (const email of authEmails(projectConfig)) {
    writeFileSync(email.path, email.html)
    console.log(`wrote ${email.path}`)
    if (!matchesTemplate(config.auth?.email?.template, email)) {
      console.error(`Check supabase/config.toml [auth.email.template.${email.id}]\nsubject = ${JSON.stringify(email.subject)}\ncontent_path = "./${email.path}"`)
      process.exitCode = 1
    }
  }
}
