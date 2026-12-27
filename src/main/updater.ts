import type { UpdateState } from '../shared/ipc'

const CHECK_EVERY_MS = 6 * 60 * 60 * 1000

/** The part of electron-updater's `autoUpdater` the app uses. */
export interface UpdateSource {
  logger: unknown
  autoDownload: boolean
  autoInstallOnAppQuit: boolean
  on(event: 'download-progress' | 'error', listener: (payload: never) => void): unknown
  checkForUpdates: () => Promise<{
    isUpdateAvailable: boolean
    updateInfo: { version: string }
  } | null>
  downloadUpdate: () => Promise<unknown>
  quitAndInstall: () => void
}

export interface UpdaterOptions {
  source: UpdateSource
  /** False in development, where there is nothing to update. */
  packaged: boolean
  autoUpdate: () => boolean
  onChange: (state: UpdateState) => void
}

export interface Updater {
  getState: () => UpdateState
  check: () => Promise<UpdateState>
  download: () => void
  restart: () => void
  /** Call after "Update automatically" changed: turning it on fetches a version already found. */
  settingChanged: () => void
}

/**
 * Updates come only from this repository's GitHub Releases (see `electron-builder.yml`). Nothing
 * downloads unless the user asks or turned on "Update automatically". A downloaded version installs
 * on "Restart and update", or when the app quits.
 */
export function createUpdater({ source, packaged, autoUpdate, onChange }: UpdaterOptions): Updater {
  let state: UpdateState = { status: 'idle' }
  const set = (next: UpdateState) => {
    state = next
    onChange(next)
  }

  source.logger = null
  // The library's own automatic download cannot follow a setting that changes while running.
  source.autoDownload = false
  source.autoInstallOnAppQuit = true
  source.on('download-progress', ({ percent }: { percent: number }) => {
    if (state.status !== 'downloading') return
    set({ ...state, percent: Math.min(100, Math.max(0, Math.round(percent))) })
  })
  // Without a listener a network error would crash the app; the failed call itself reports it.
  source.on('error', () => {})

  const download = () => {
    if (state.status !== 'available' && state.status !== 'download_failed') return
    const { version } = state
    set({ status: 'downloading', version, percent: 0 })
    source.downloadUpdate().then(
      () => set({ status: 'ready', version }),
      () => set({ status: 'download_failed', version }),
    )
  }

  const check = async (): Promise<UpdateState> => {
    // A download that is running or finished is not thrown away by another check.
    if (state.status === 'downloading' || state.status === 'ready') return state
    if (!packaged) {
      set({ status: 'check_failed' })
      return state
    }
    try {
      const result = await source.checkForUpdates()
      if (!result) set({ status: 'check_failed' })
      else if (!result.isUpdateAvailable) set({ status: 'up_to_date' })
      else {
        set({ status: 'available', version: result.updateInfo.version })
        if (autoUpdate()) download()
      }
    } catch {
      // A version found earlier is still there; only an unknown state becomes a failure.
      if (state.status !== 'available' && state.status !== 'download_failed') {
        set({ status: 'check_failed' })
      }
    }
    return state
  }

  if (packaged) {
    void check()
    setInterval(() => void check(), CHECK_EVERY_MS).unref()
  }

  return {
    getState: () => state,
    check,
    download,
    restart: () => {
      if (state.status === 'ready') source.quitAndInstall()
    },
    settingChanged: () => {
      if (autoUpdate()) download()
    },
  }
}
