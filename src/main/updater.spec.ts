import { describe, expect, it, vi } from 'vitest'
import type { UpdateState } from '../shared/ipc'
import { createUpdater, type UpdateSource } from './updater'

function setup({ auto = false, packaged = false } = {}) {
  const listeners: Record<string, (payload: never) => void> = {}
  const source = {
    logger: null,
    autoDownload: true,
    autoInstallOnAppQuit: false,
    on: (event: string, listener: (payload: never) => void) => {
      listeners[event] = listener
    },
    checkForUpdates: vi
      .fn<UpdateSource['checkForUpdates']>()
      .mockResolvedValue({ isUpdateAvailable: true, updateInfo: { version: '1.2.0' } }),
    downloadUpdate: vi.fn<UpdateSource['downloadUpdate']>().mockResolvedValue([]),
    quitAndInstall: vi.fn<UpdateSource['quitAndInstall']>(),
  }
  const settings = { auto }
  const states: UpdateState[] = []
  const create = () =>
    createUpdater({
      source,
      packaged,
      autoUpdate: () => settings.auto,
      onChange: (state) => states.push(state),
    })
  return { source, settings, states, listeners, create }
}

// `packaged: true` checks on creation; these tests drive the first check themselves.
const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('updater with "Update automatically" off', () => {
  it('only says that a new version exists', async () => {
    const { source, create } = setup({ packaged: true })
    const updater = create()
    await settle()
    expect(updater.getState()).toEqual({ status: 'available', version: '1.2.0' })
    expect(source.autoDownload).toBe(false)
    expect(source.downloadUpdate).not.toHaveBeenCalled()
  })

  it('downloads on request, shows the progress and installs on restart', async () => {
    const { source, listeners, create } = setup({ packaged: true })
    let finish: () => void = () => {}
    source.downloadUpdate.mockReturnValue(new Promise<void>((resolve) => (finish = resolve)))
    const updater = create()
    await settle()
    updater.download()
    listeners['download-progress']?.({ percent: 41.6 } as never)
    expect(updater.getState()).toEqual({ status: 'downloading', version: '1.2.0', percent: 42 })
    updater.restart()
    expect(source.quitAndInstall).not.toHaveBeenCalled()
    finish()
    await settle()
    expect(updater.getState()).toEqual({ status: 'ready', version: '1.2.0' })
    updater.restart()
    expect(source.quitAndInstall).toHaveBeenCalledOnce()
  })

  it('starts the download when the setting is turned on', async () => {
    const { source, settings, create } = setup({ packaged: true })
    const updater = create()
    await settle()
    settings.auto = true
    updater.settingChanged()
    expect(source.downloadUpdate).toHaveBeenCalledOnce()
  })
})

describe('updater with "Update automatically" on', () => {
  it('downloads by itself', async () => {
    const { source, create } = setup({ packaged: true, auto: true })
    const updater = create()
    await settle()
    expect(source.downloadUpdate).toHaveBeenCalledOnce()
    expect(updater.getState()).toEqual({ status: 'ready', version: '1.2.0' })
  })
})

describe('updater failures', () => {
  it('reports a check without network', async () => {
    const { source, create } = setup({ packaged: true })
    source.checkForUpdates.mockRejectedValue(new Error('offline'))
    const updater = create()
    await expect(updater.check()).resolves.toEqual({ status: 'check_failed' })
  })

  it('lets a failed download be tried again', async () => {
    const { source, create } = setup({ packaged: true })
    source.downloadUpdate.mockRejectedValueOnce(new Error('offline'))
    const updater = create()
    await settle()
    updater.download()
    await settle()
    expect(updater.getState()).toEqual({ status: 'download_failed', version: '1.2.0' })
    updater.download()
    await settle()
    expect(updater.getState()).toEqual({ status: 'ready', version: '1.2.0' })
  })

  it('has nothing to update in development', async () => {
    const { source, create } = setup()
    await expect(create().check()).resolves.toEqual({ status: 'check_failed' })
    expect(source.checkForUpdates).not.toHaveBeenCalled()
  })
})
