import { app } from 'electron'
import { autoUpdater } from 'electron-updater'
import type { UpdateState } from '../shared/ipc'

const CHECK_EVERY_MS = 6 * 60 * 60 * 1000

export interface Updater {
  check: () => Promise<UpdateState>
  restart: () => void
}

/**
 * Updates come only from this repository's GitHub Releases (see `electron-builder.yml`). They
 * download in the background and install when the app quits, or at once on "Restart to update".
 */
export function createUpdater(): Updater {
  let downloaded = false
  autoUpdater.logger = null
  autoUpdater.autoDownload = true
  autoUpdater.autoInstallOnAppQuit = true
  autoUpdater.on('update-downloaded', () => {
    downloaded = true
  })
  // Without a listener a network error would crash the app; the next check tries again.
  autoUpdater.on('error', () => {})

  const check = async (): Promise<UpdateState> => {
    if (!app.isPackaged) return 'unavailable'
    if (downloaded) return 'ready'
    try {
      const result = await autoUpdater.checkForUpdates()
      if (!result?.isUpdateAvailable) return 'up_to_date'
      result.downloadPromise?.catch(() => {})
      return 'downloading'
    } catch {
      return 'unavailable'
    }
  }

  if (app.isPackaged) {
    void check()
    setInterval(() => void check(), CHECK_EVERY_MS).unref()
  }

  return {
    check,
    restart: () => {
      if (downloaded) autoUpdater.quitAndInstall()
    },
  }
}
