import { BrowserWindow, session, type Session } from 'electron'
import { isAllowedPageRequest } from './finished-page'
import { PrintTimeoutError } from './print-queue'

const PRINT_TIMEOUT_MS = 60_000
const PIXELS_PER_MM = 96 / 25.4
const MICRONS_PER_MM = 1000
/** In memory only, and apart from the app's own session. */
const PRINT_PARTITION = 'print'
const MEASURE_WORLD_ID = 999

export interface PrintTarget {
  printerName: string
  paperWidth: number
}

let printSession: Session | null = null

function lockedPrintSession(): Session {
  if (printSession) return printSession
  const created = session.fromPartition(PRINT_PARTITION)
  created.webRequest.onBeforeRequest((details, callback) =>
    callback({ cancel: !isAllowedPageRequest(details.url) }),
  )
  created.setPermissionRequestHandler((_contents, _permission, callback) => callback(false))
  created.setPermissionCheckHandler(() => false)
  printSession = created
  return created
}

/** Renders the page in a hidden window and prints it without any dialog. Rejects on failure. */
export async function printHtml(html: string, target: PrintTarget): Promise<void> {
  const window = new BrowserWindow({
    show: false,
    width: Math.ceil(target.paperWidth * PIXELS_PER_MM),
    height: 600,
    useContentSize: true,
    // The page may come from the service: its scripts stay off and it loads nothing.
    webPreferences: {
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      javascript: false,
      session: lockedPrintSession(),
    },
  })
  try {
    await window.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`)
    // With page scripts off, only an isolated world can still measure the page.
    const heightPx: unknown = await window.webContents.executeJavaScriptInIsolatedWorld(
      MEASURE_WORLD_ID,
      [{ code: 'Math.ceil(document.documentElement.getBoundingClientRect().height)' }],
    )
    if (typeof heightPx !== 'number') throw new Error('Could not measure the page')
    // One page as tall as the content, so the roll is cut right after it.
    const heightMm = Math.ceil(heightPx / PIXELS_PER_MM) + 2
    await print(window, target, {
      width: target.paperWidth * MICRONS_PER_MM,
      height: heightMm * MICRONS_PER_MM,
    })
  } finally {
    window.destroy()
  }
}

function print(
  window: BrowserWindow,
  target: PrintTarget,
  pageSize: { width: number; height: number },
): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new PrintTimeoutError('Print timed out')),
      PRINT_TIMEOUT_MS,
    )
    window.webContents.print(
      {
        silent: true,
        deviceName: target.printerName,
        printBackground: true,
        margins: { marginType: 'none' },
        pageSize,
      },
      (success, reason) => {
        clearTimeout(timer)
        if (success) resolve()
        else reject(new Error(reason))
      },
    )
  })
}
