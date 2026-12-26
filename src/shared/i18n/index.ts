import { en } from './en'
import { tr } from './tr'

export const messages = { en, tr }

export type Language = keyof typeof messages
export type MessageKey = keyof typeof en

export function isLanguage(value: unknown): value is Language {
  return value === 'en' || value === 'tr'
}

/** The user's choice wins; otherwise Turkish for a Turkish system and English for any other. */
export function resolveLanguage(chosen: Language | undefined, systemLocale: string): Language {
  if (chosen) return chosen
  return systemLocale.toLowerCase().split(/[-_]/)[0] === 'tr' ? 'tr' : 'en'
}

export function translate(
  language: Language,
  key: MessageKey,
  params: Record<string, string> = {},
): string {
  return messages[language][key].replace(
    /\{(\w+)\}/g,
    (placeholder, name: string) => params[name] ?? placeholder,
  )
}
