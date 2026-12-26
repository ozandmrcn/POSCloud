import type { PrintJob } from '../print-jobs-api'
import type { DonePrint, PrintErrorCode, PrintState, PrintStore } from './print-store'

export const MAX_DONE = 500
export const RETRY_DELAY_MS = 3_000
export const PRINT_ATTEMPTS = 3
export const LATE_AFTER_MS = 2 * 60 * 1000

/** The page may still come out after this error, so it is never tried again. */
export class PrintTimeoutError extends Error {}

/** `rejected` means the server will never take this result; `retry` means try again later. */
export type ReportOutcome = 'ok' | 'rejected' | 'retry'

export interface PrintQueueOptions {
  store: PrintStore
  listPrinters: () => Promise<string[]>
  /** The page for a job, or null when there is nothing to print. */
  render: (job: PrintJob) => string | null
  /** Prints one copy. */
  print: (html: string, job: PrintJob) => Promise<void>
  report: (result: DonePrint) => Promise<ReportOutcome>
  onChange?: () => void
  now?: () => number
  wait?: (delayMs: number) => Promise<void>
}

/**
 * One queue per printer (plan 4.1, 4.2, 4.4). Jobs on the same printer print one after another,
 * oldest first; the queue and the finished ids survive a restart.
 */
export class PrintQueue {
  private state: PrintState
  private running = false
  /** Grows on every reset, so work of the previous business is dropped. */
  private generation = 0
  private readonly busy = new Set<string>()
  private readonly reporting = new Set<string>()

  constructor(private readonly options: PrintQueueOptions) {
    this.state = options.store.load()
  }

  start(): void {
    if (this.running) return
    this.running = true
    this.pump()
    void this.flushReports()
  }

  /** Drops the waiting jobs ("change business"). Printed ids stay, so nothing prints twice. */
  reset(): void {
    this.running = false
    this.generation += 1
    this.busy.clear()
    this.state = { queue: [], done: this.state.done.map((item) => ({ ...item, reported: true })) }
    this.save()
  }

  add(jobs: PrintJob[]): void {
    let added = false
    for (const job of jobs) {
      if (job.status !== 'QUEUED' && job.status !== 'DELIVERED') continue
      const done = this.state.done.find((item) => item.id === job.id)
      if (done) {
        // The server still waits for this one: tell it again instead of printing again.
        done.reported = false
        void this.report(done)
        continue
      }
      if (this.state.queue.some((queued) => queued.id === job.id)) continue
      this.state.queue.push(job)
      added = true
    }
    if (!added) return
    this.save()
    this.pump()
  }

  /** The last finished jobs, newest first. */
  recent(count: number): DonePrint[] {
    return this.state.done.slice(-count).reverse()
  }

  async flushReports(): Promise<void> {
    for (const item of this.state.done.filter((done) => !done.reported)) {
      await this.report(item)
    }
  }

  private pump(): void {
    if (!this.running) return
    const printers = new Set(this.state.queue.map((job) => job.printerName ?? ''))
    for (const printer of printers) {
      if (!this.busy.has(printer)) void this.drain(printer, this.generation)
    }
  }

  private async drain(printer: string, generation: number): Promise<void> {
    this.busy.add(printer)
    try {
      while (this.running && generation === this.generation) {
        const job = this.state.queue
          .filter((queued) => (queued.printerName ?? '') === printer)
          .sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0]
        if (!job) return
        const errorCode = await this.printJob(job)
        if (generation !== this.generation) return
        this.finish(job, errorCode)
      }
    } finally {
      if (generation === this.generation) this.busy.delete(printer)
    }
  }

  private async printJob(job: PrintJob): Promise<PrintErrorCode | undefined> {
    const now = this.options.now?.() ?? Date.now()
    const late = job.late || now - Date.parse(job.createdAt) > LATE_AFTER_MS
    let html: string | null
    try {
      html = this.options.render({ ...job, late })
    } catch {
      html = null
    }
    if (html === null) return 'RENDER_ERROR'

    let copiesLeft = Math.max(1, job.copies || 1)
    let errorCode: PrintErrorCode = 'PRINTER_ERROR'
    for (let attempt = 1; attempt <= PRINT_ATTEMPTS; attempt++) {
      if (attempt > 1) await this.wait(RETRY_DELAY_MS)
      try {
        const printers = await this.options.listPrinters()
        if (!job.printerName || !printers.includes(job.printerName)) {
          errorCode = 'PRINTER_NOT_FOUND'
          continue
        }
        errorCode = 'PRINTER_ERROR'
        while (copiesLeft > 0) {
          await this.options.print(html, job)
          copiesLeft -= 1
        }
        return undefined
      } catch (error) {
        if (error instanceof PrintTimeoutError) return 'PRINTER_ERROR'
      }
    }
    return errorCode
  }

  private finish(job: PrintJob, errorCode: PrintErrorCode | undefined): void {
    const result: DonePrint = {
      id: job.id,
      station: job.stationName,
      status: errorCode ? 'FAILED' : 'PRINTED',
      ...(errorCode ? { errorCode } : {}),
      at: new Date(this.options.now?.() ?? Date.now()).toISOString(),
      reported: false,
    }
    this.state.queue = this.state.queue.filter((queued) => queued.id !== job.id)
    this.state.done = [...this.state.done, result].slice(-MAX_DONE)
    // Saved before reporting: a crash now must not print the job again.
    this.save()
    this.options.onChange?.()
    void this.report(result)
  }

  private async report(item: DonePrint): Promise<void> {
    if (!this.running || this.reporting.has(item.id)) return
    this.reporting.add(item.id)
    try {
      if ((await this.options.report(item)) !== 'retry') {
        item.reported = true
        this.save()
      }
    } catch {
      // Stays unreported; the next connect tries again.
    } finally {
      this.reporting.delete(item.id)
    }
  }

  private save(): void {
    try {
      this.options.store.save(this.state)
    } catch {
      // A full or locked disk must not stop printing.
    }
  }

  private wait(delayMs: number): Promise<void> {
    if (this.options.wait) return this.options.wait(delayMs)
    return new Promise((resolve) => setTimeout(resolve, delayMs))
  }
}
