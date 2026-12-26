import type { PrinterInfo } from 'electron'
import type { DeviceTokenManager } from './device-token'
import { setDevicePrinters, type SetDevicePrintersOutcome } from './api-client'

/** A printer as the PC reports it: the Windows printer name and default flag. */
export interface Printer {
  name: string
  isDefault: boolean
}

/** `defaultName` undefined means "not known how to ask": the first printer counts as the default. */
function toPrinters(info: PrinterInfo[], defaultName: string | null | undefined): Printer[] {
  return info.map((printer, index) => ({
    name: printer.name,
    isDefault: defaultName === undefined ? index === 0 : printer.name === defaultName,
  }))
}

function samePrinters(a: Printer[], b: Printer[]): boolean {
  if (a.length !== b.length) return false
  const sortedA = [...a].sort((x, y) => x.name.localeCompare(y.name))
  const sortedB = [...b].sort((x, y) => x.name.localeCompare(y.name))
  for (let i = 0; i < sortedA.length; i++) {
    const left = sortedA[i]
    const right = sortedB[i]
    if (!left || !right) return false
    if (left.name !== right.name || left.isDefault !== right.isDefault) return false
  }
  return true
}

function defaultSchedule(delayMs: number, callback: () => void): () => void {
  const timer = setTimeout(callback, Math.max(0, delayMs))
  timer.unref()
  return () => clearTimeout(timer)
}

export interface PrintersControllerOptions {
  /** Electron's webContents.getPrintersAsync, injected for testing. */
  getPrinters: () => Promise<PrinterInfo[]>
  /** The Windows default printer, or null when there is none. */
  getDefaultPrinter?: () => Promise<string | null>
  baseUrl: string
  deviceTokenManager: DeviceTokenManager
  fetchFn?: typeof fetch
  now?: () => number
  /** Returns a function that cancels the scheduled callback. */
  schedule?: (delayMs: number, callback: () => void) => () => void
  /** Called whenever the local printer list is known (including when empty). */
  onChange?: (printers: Printer[]) => void
  pollIntervalMs?: number
}

const DEFAULT_POLL_INTERVAL_MS = 60_000

/**
 * Keeps the server up to date with the PC's local printers (Phase 21.2 / plan 2.3).
 *
 * - Lists the printers with Electron's printer API.
 * - Reports them on start and whenever the list changes.
 * - Notices a printer that disappears: an empty list is reported as "no printers"
 *   so the status model can show `printer_not_found`.
 */
export class PrintersController {
  private stopped = true
  private cancelPoll: (() => void) | null = null
  private lastReported: Printer[] = []
  private reportedOnce = false
  private readonly schedule: (delayMs: number, callback: () => void) => () => void

  constructor(private readonly options: PrintersControllerOptions) {
    this.schedule = options.schedule ?? defaultSchedule
  }

  start(): void {
    if (!this.stopped) return
    this.stopped = false
    void this.report()
    this.schedulePoll()
  }

  stop(): void {
    this.stopped = true
    this.clearPoll()
    // The next business must get the list again, even if it did not change.
    this.lastReported = []
    this.reportedOnce = false
  }

  /** Reports right away, without waiting for the next poll. */
  async refresh(): Promise<void> {
    await this.report()
  }

  private schedulePoll(): void {
    this.clearPoll()
    const interval = this.options.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS
    this.cancelPoll = this.schedule(interval, () => {
      this.cancelPoll = null
      if (!this.stopped) {
        void this.report().finally(() => {
          if (!this.stopped) this.schedulePoll()
        })
      }
    })
  }

  private clearPoll(): void {
    if (this.cancelPoll) {
      this.cancelPoll()
      this.cancelPoll = null
    }
  }

  private async report(): Promise<void> {
    if (this.stopped) return
    const tokenResult = await this.options.deviceTokenManager.getToken()
    if (this.stopped || !tokenResult.ok) return
    let printers: Printer[]
    try {
      const list = await this.options.getPrinters()
      printers = toPrinters(list, await this.options.getDefaultPrinter?.())
    } catch {
      printers = []
    }
    if (this.stopped) return
    if (!this.reportedOnce || !samePrinters(printers, this.lastReported)) {
      const outcome: SetDevicePrintersOutcome = await setDevicePrinters(
        { baseUrl: this.options.baseUrl, fetchFn: this.options.fetchFn },
        tokenResult.token.accessToken,
        printers,
      )
      // A list the server did not take is sent again at the next poll.
      if (outcome.ok) {
        this.lastReported = printers
        this.reportedOnce = true
      } else if (outcome.error === 'device_revoked') {
        this.options.deviceTokenManager.markRevoked()
      }
    }
    this.options.onChange?.(printers)
  }
}
