import { app } from 'electron'

/** Passed by the Windows start entry, so the app starts in the tray without a window. */
export const HIDDEN_ARG = '--hidden'

export interface AutoStart {
  get: () => boolean
  set: (enabled: boolean) => void
}

export const windowsAutoStart: AutoStart = {
  get: () => app.getLoginItemSettings({ args: [HIDDEN_ARG] }).openAtLogin,
  set: (enabled) => app.setLoginItemSettings({ openAtLogin: enabled, args: [HIDDEN_ARG] }),
}
