import type { SkinPresetId } from "@/core/branding/skins"
import type { Locale } from "@/core/i18n/locales"

/**
 * Per-project configuration. This file is the ONLY place a project decides
 * which modules are on. Module definitions live in `src/core/modules/registry.ts`;
 * everything else (navigation, routing, command palette) derives from these two files.
 */
export const projectConfig = {
  name: "Attomik Starter",
  slug: "attomik-starter",
  appUrl: "http://localhost:3000",
  senderName: "Attomik Starter",
  senderEmail: "auth@email.attomik.co",

  /**
   * Shell chrome language: <html lang>, search placeholder, rail group
   * headings, shortcuts sheet, data/empty/error states, audit summaries.
   * Dictionaries live in `src/core/i18n`; module copy is the module's own.
   */
  locale: "en",

  /**
   * Default time zone (IANA) for new workspaces; each workspace changes
   * its own on Settings → General. Dates, "today", and period boundaries
   * follow the workspace zone, never the server's.
   */
  timeZone: "America/New_York",

  // Optional hex seeds override the preset colours via the shared skin engine.
  skin: "base",
  brand: null,

  modules: {
    overview: true,
    settings: true,
    media: false,
    customers: false,
    analytics: false,
    orders: false,
    approvals: false,
    schedule: false,
    messages: false,
    assistant: false,
    imports: false,
    exports: false,
  },

  features: {
    commandPalette: true,
    darkMode: true,
    notifications: true,
    // Floating in-app feedback capture (src/core/feedback) plus the admin
    // screen at Settings → Feedback. Off by default: turning it on needs the
    // two feedback migrations applied. Also gates that screen's route and nav row.
    feedbackWidget: false,
  },
} as const satisfies ProjectConfig

export type ModuleId = keyof typeof projectConfig.modules
export type FeatureId = keyof typeof projectConfig.features

export interface ProjectConfig {
  slug: string
  appUrl: string
  senderName: string
  senderEmail: string
  brand: { accent: string; neutral: string } | null
  name: string
  locale: Locale
  timeZone: string
  skin: SkinPresetId
  modules: Record<string, boolean>
  features: Record<string, boolean>
}
