import { isLanguage, resolveLanguage } from '../shared/i18n'
import { loginWithPassword } from './api-client'
import type { IpcHandlers } from './ipc'
import { isLoginInput, noArgs, singleArg } from './ipc-validation'
import type { MemorySessionStore } from './session-store'
import { readSettings, writeSettings } from './settings-store'

export interface HandlerContext {
  version: string
  systemLocale: string
  settingsFile: string
  apiUrl: string
  sessionStore: MemorySessionStore
}

export function createHandlers({
  version,
  systemLocale,
  settingsFile,
  apiUrl,
  sessionStore,
}: HandlerContext): IpcHandlers {
  return {
    'app:getInfo': { parse: noArgs, run: () => ({ version }) },
    'settings:getLanguage': {
      parse: noArgs,
      run: () => resolveLanguage(readSettings(settingsFile).language, systemLocale),
    },
    'settings:setLanguage': {
      parse: singleArg(isLanguage),
      run: (language) => {
        writeSettings(settingsFile, { ...readSettings(settingsFile), language })
        return language
      },
    },
    'auth:login': {
      parse: singleArg(isLoginInput),
      run: async ({ email, password }) => {
        const result = await loginWithPassword({ baseUrl: apiUrl }, email.trim(), password)
        if (!result.ok) return result
        sessionStore.set({
          accessToken: result.accessToken,
          refreshToken: result.refreshToken,
          businesses: result.businesses,
        })
        return { ok: true, businesses: result.businesses }
      },
    },
  }
}
