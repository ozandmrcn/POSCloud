import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import { isLanguage, type Language } from '../shared/i18n'

/** Plain preferences only. Credentials never go in this file. */
export interface Settings {
  language?: Language
}

export function readSettings(path: string): Settings {
  try {
    const data: unknown = JSON.parse(readFileSync(path, 'utf8'))
    if (typeof data !== 'object' || data === null) return {}
    const { language } = data as Record<string, unknown>
    return isLanguage(language) ? { language } : {}
  } catch {
    // Missing or damaged file: start with the defaults.
    return {}
  }
}

/** Writes to a temporary file first, so a power cut never leaves half a file. */
export function writeSettings(path: string, settings: Settings): void {
  const temporary = `${path}.tmp`
  writeFileSync(temporary, JSON.stringify(settings), 'utf8')
  renameSync(temporary, path)
}
