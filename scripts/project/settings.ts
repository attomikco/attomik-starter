import { z } from "zod"
import { projectConfig, type ProjectConfig } from "../../src/config/project.ts"
import { normalizeHex } from "../../src/core/branding/color.ts"
import { isTimeZone } from "../../src/core/i18n/format.ts"
import { isLocale } from "../../src/core/i18n/locales.ts"
import { moduleRegistry, type ModuleDefinition } from "../../src/core/modules/registry.ts"

export const localUrl = "http://localhost:3000"
export const missingSender = "auth@example.invalid"
const registry: Record<string, ModuleDefinition> = moduleRegistry
export const supported = Object.values(registry).filter((m) => !m.availability).map((m) => m.id)

export function availability(id: string) {
  return Object.hasOwn(registry, id) ? registry[id].availability : "planned or unknown"
}

export function validOrigin(value: string) {
  try {
    const url = new URL(value)
    return value === url.origin && (url.protocol === "https:" || value === localUrl)
  } catch {
    return false
  }
}

export function configProblems(c: ProjectConfig): string[] {
  const problems: string[] = []
  // Project names also appear in SMTP headers and static Go templates.
  const safeName = (v: string) => typeof v === "string" && v.trim().length > 0 &&
    v.length <= 80 && !/[\p{Cc}<>{}"\\$`]/u.test(v)
  if (!safeName(c.name) || !safeName(c.senderName)) problems.push("Use plain project and sender names of 1–80 characters.")
  if (typeof c.slug !== "string" || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(c.slug) || c.slug.length > 60) problems.push("Use a lowercase, hyphenated slug of up to 60 characters.")
  if (!isLocale(c.locale)) problems.push("Choose locale en or es-MX.")
  if (!isTimeZone(c.timeZone) || /^[+-]/.test(c.timeZone)) problems.push("Choose an IANA timezone such as America/Mexico_City.")
  if (!validOrigin(c.appUrl)) problems.push("Use an HTTPS application origin without a path, query or credentials.")
  if (!z.email().safeParse(c.senderEmail).success) problems.push("Set a valid sender email address.")
  if (c.brand !== null && (!normalizeHex(c.brand.accent) || !normalizeHex(c.brand.neutral))) problems.push("Provide accent and neutral hex colours.")
  if (!c.modules.overview) problems.push("Enable overview for the signed-in home route.")
  if (c.features.notifications) problems.push("Disable notifications until the feature is implemented.")
  if (c.features.feedbackWidget && !c.modules.settings) problems.push("Feedback requires settings.")
  for (const key of ["commandPalette", "darkMode", "notifications", "feedbackWidget"]) {
    if (typeof c.features[key] !== "boolean") problems.push(`Set features.${key} to true or false.`)
  }
  for (const id of Object.keys(registry)) {
    if (!Object.hasOwn(c.modules, id)) problems.push(`Set a module flag for ${id}.`)
  }
  for (const [id, on] of Object.entries(c.modules)) {
    if (typeof on !== "boolean") problems.push(`Use a boolean flag for ${id}.`)
    if (!on) continue
    const stage = availability(id)
    if (stage) problems.push(`Disable ${id} (${stage}). Available modules: ${supported.join(", ")}.`)
    else for (const dep of registry[id].dependencies ?? []) {
      if (!c.modules[dep]) problems.push(`Enable ${dep} for ${id}.`)
    }
  }
  return problems
}

export interface Options {
  name: string
  slug: string
  locale: string
  timezone: string
  accent: string
  neutral: string
  url: string
  sender: string
  senderName: string
  modules: string
  feedback: boolean
}

export function configure(o: Options): ProjectConfig {
  const ids = o.modules.split(",").map((id) => id.trim())
  for (const id of ids) {
    const stage = availability(id)
    if (stage) throw new Error(`Module ${id} is ${stage}. Choose ${supported.join(", ")}.`)
  }
  if (!isLocale(o.locale)) throw new Error("Choose locale en or es-MX.")
  const config: ProjectConfig = {
    name: o.name, slug: o.slug, locale: o.locale, timeZone: o.timezone,
    appUrl: (o.url || localUrl).replace(/\/$/, ""),
    senderEmail: o.sender || missingSender, senderName: o.senderName || o.name,
    skin: "base", brand: { accent: o.accent, neutral: o.neutral },
    modules: Object.fromEntries(Object.keys(projectConfig.modules).map((id) => [id, ids.includes(id)])),
    features: { commandPalette: true, darkMode: true, notifications: false, feedbackWidget: o.feedback },
  }
  const problems = configProblems(config)
  if (config.slug === "attomik-starter" || config.name === "Attomik Starter") problems.push("Choose a distinct project name and slug.")
  if (problems.length) throw new Error(problems.join("\n"))
  return config
}
