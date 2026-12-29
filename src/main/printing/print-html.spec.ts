import { describe, expect, it, vi } from 'vitest'
import { printHtml } from './print-html'

type RequestFilter = (
  details: { url: string },
  callback: (response: { cancel: boolean }) => void,
) => void

const electron = vi.hoisted(() => ({
  options: [] as { webPreferences: Record<string, unknown> }[],
  filters: [] as unknown[],
}))

vi.mock('electron', () => ({
  session: {
    fromPartition: () => ({
      webRequest: { onBeforeRequest: (filter: unknown) => electron.filters.push(filter) },
      setPermissionRequestHandler: () => undefined,
      setPermissionCheckHandler: () => undefined,
    }),
  },
  BrowserWindow: class {
    webContents = {
      executeJavaScriptInIsolatedWorld: () => Promise.resolve(200),
      print: (_options: unknown, done: (success: boolean, reason: string) => void) =>
        done(true, ''),
    }
    constructor(options: { webPreferences: Record<string, unknown> }) {
      electron.options.push(options)
    }
    loadURL(): Promise<void> {
      return Promise.resolve()
    }
    destroy(): void {}
  },
}))

describe('printHtml', () => {
  it('prints with page scripts off and external addresses blocked', async () => {
    await printHtml('<script>x()</script>', { printerName: 'POS-80', paperWidth: 80 })

    expect(electron.options[0]?.webPreferences).toMatchObject({
      javascript: false,
      sandbox: true,
      nodeIntegration: false,
    })
    const callback = vi.fn()
    ;(electron.filters[0] as RequestFilter)({ url: 'https://example.com/a.js' }, callback)
    expect(callback).toHaveBeenCalledWith({ cancel: true })
  })
})
