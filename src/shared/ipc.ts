// Contract between the main process and the renderer. Channels and payload types live here.
import type { Language } from './i18n'

export interface AppInfo {
  version: string
}

export interface IpcContract {
  'app:getInfo': { args: []; result: AppInfo }
  'settings:getLanguage': { args: []; result: Language }
  'settings:setLanguage': { args: [Language]; result: Language }
}

export type IpcChannel = keyof IpcContract

/** What the preload script exposes as `window.posCloud`. */
export interface PosCloudApi {
  getAppInfo: () => Promise<AppInfo>
  getLanguage: () => Promise<Language>
  setLanguage: (language: Language) => Promise<Language>
}
