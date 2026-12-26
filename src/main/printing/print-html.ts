import { BrowserWindow } from 'electron'
import { PrintTimeoutError } from './print-queue'

const PRINT_TIMEOUT_MS = 60_000
const PIXELS_PER_MM = 96 / 25.4
const MICRONS_PER_MM = 1000

export interface PrintTarget {
  printerName: string
  paperWidth: number
}

/** Renders the page in a hidden window and prints it without any dialog. Rejects on failure. */
export async function printHtml(html: string, target: PrintTarget): Promise<void> {
  const window = new BrowserWindow({
    show: false,
    width: Math.ceil(target.paperWidth * PIXELS_PER_MM),
    height: 600,
    useContentSize: true,
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false },
  })
  try {
    await window.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`)
    const heightPx: unknown = await window.webContents.executeJavaScript(
      'Math.ceil(document.body.getBoundingClientRect().height)',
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
