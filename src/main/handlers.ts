import { isLanguage, resolveLanguage } from '../shared/i18n'
import type { IpcHandlers } from './ipc'
import { noArgs, singleArg } from './ipc-validation'
import { readSettings, writeSettings } from './settings-store'

export interface HandlerContext {
  version: string
  systemLocale: string
  settingsFile: string
}

export function createHandlers({
  version,
  systemLocale,
  settingsFile,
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
  }
}
