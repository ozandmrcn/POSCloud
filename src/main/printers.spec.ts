import { afterEach, describe, expect, it, vi } from 'vitest'
import type { DeviceTokenManager } from './device-token'
import type { Printer } from './printers'
import type { PrinterInfo } from 'electron'
import { PrintersController } from './printers'

const baseUrl = 'https://api.example.test'
const token = {
  accessToken: 'device-token-1',
  deviceId: '00000000-0000-4000-8000-000000000001',
  businessId: '00000000-0000-4000-8000-000000000002',
  expiresAt: Date.now() + 60_000,
}

function printerInfo(name: string): PrinterInfo {
  return { name, displayName: name, description: '', options: {} }
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function makeTokenManager(
  outcome: { ok: true; token: typeof token } | { ok: false; error: string },
) {
  return {
    getToken: vi.fn().mockResolvedValue(outcome),
    markRevoked: vi.fn(),
    reset: vi.fn(),
    wasRevoked: vi.fn().mockReturnValue(false),
  } as unknown as DeviceTokenManager
}

interface Scheduled {
  delayMs: number
  callback: () => void
  cancelled: boolean
}

interface Scheduler {
  jobs: Scheduled[]
  schedule: (delayMs: number, callback: () => void) => () => void
}

function createScheduler(): Scheduler {
  const jobs: Scheduled[] = []
  const schedule = (delayMs: number, callback: () => void) => {
    const job: Scheduled = { delayMs, callback, cancelled: false }
    jobs.push(job)
    return () => {
      job.cancelled = true
    }
  }
  return { jobs, schedule }
}

const flush = () => new Promise<void>((resolve) => setImmediate(resolve))

interface ControllerParts {
  controller: PrintersController
  tokenManager: ReturnType<typeof makeTokenManager>
  fetchFn: ReturnType<typeof vi.fn<typeof fetch>>
  scheduler: Scheduler
  onChange: (printers: Printer[]) => void
}

function makeController(
  options: {
    getPrinters?: () => Promise<PrinterInfo[]>
    tokenManager?: ReturnType<typeof makeTokenManager>
    fetchFn?: ReturnType<typeof vi.fn<typeof fetch>>
    scheduler?: Scheduler
    onChange?: (printers: Printer[]) => void
    pollIntervalMs?: number
  } = {},
): ControllerParts {
  const tokenManager = options.tokenManager ?? makeTokenManager({ ok: true, token })
  const fetchFn = options.fetchFn ?? vi.fn<typeof fetch>().mockResolvedValue(jsonResponse({}))
  const scheduler = options.scheduler ?? createScheduler()
  const onChange = options.onChange ?? vi.fn()
  const controller = new PrintersController({
    baseUrl,
    deviceTokenManager: tokenManager,
    fetchFn,
    getPrinters: options.getPrinters ?? (() => Promise.resolve([])),
    schedule: scheduler.schedule,
    onChange,
    pollIntervalMs: options.pollIntervalMs,
  })
  return { controller, tokenManager, fetchFn, scheduler, onChange }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('PrintersController', () => {
  it('lists printers and reports them to the server on start', async () => {
    const getPrinters = vi.fn().mockResolvedValue([printerInfo('EPSON TM-T20III')])
    const { controller, fetchFn, tokenManager, onChange, scheduler } = makeController({
      getPrinters,
    })

    controller.start()
    await flush()

    expect(tokenManager.getToken).toHaveBeenCalled()
    expect(fetchFn).toHaveBeenCalledWith(
      `${baseUrl}/v1/print-devices/me/printers`,
      expect.objectContaining({
        method: 'PUT',
        headers: { Authorization: 'Bearer device-token-1', 'Content-Type': 'application/json' },
      }),
    )
    expect(fetchFn).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        body: JSON.stringify({ printers: [{ name: 'EPSON TM-T20III', isDefault: true }] }),
      }),
    )
    expect(onChange).toHaveBeenCalledWith([{ name: 'EPSON TM-T20III', isDefault: true }])
    expect(scheduler.jobs.find((j: Scheduled) => j.delayMs === 60_000 && !j.cancelled)).toBeTruthy()

    controller.stop()
  })

  it('does not re-report when the printer list is unchanged', async () => {
    const getPrinters = vi.fn().mockResolvedValue([printerInfo('EPSON TM-T20III')])
    const { controller, fetchFn, scheduler } = makeController({ getPrinters })

    controller.start()
    await flush()
    expect(fetchFn).toHaveBeenCalledTimes(1)

    const poll = scheduler.jobs.find((j: Scheduled) => j.delayMs === 60_000 && !j.cancelled)
    expect(poll).toBeTruthy()
    poll?.callback()
    await flush()
    expect(fetchFn).toHaveBeenCalledTimes(1)

    controller.stop()
  })

  it('reports again when a printer is added or removed', async () => {
    const getPrinters = vi.fn().mockResolvedValue([printerInfo('EPSON TM-T20III')])
    const { controller, fetchFn, scheduler } = makeController({ getPrinters })

    controller.start()
    await flush()
    expect(fetchFn).toHaveBeenCalledTimes(1)

    getPrinters.mockResolvedValue([
      printerInfo('EPSON TM-T20III'),
      printerInfo('Microsoft Print to PDF'),
    ])
    const poll = scheduler.jobs.find((j: Scheduled) => j.delayMs === 60_000 && !j.cancelled)
    poll?.callback()
    await flush()
    expect(fetchFn).toHaveBeenCalledTimes(2)
    expect(fetchFn).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.objectContaining({
        body: JSON.stringify({
          printers: [
            { name: 'EPSON TM-T20III', isDefault: true },
            { name: 'Microsoft Print to PDF', isDefault: false },
          ],
        }),
      }),
    )

    controller.stop()
  })

  it('notices a printer that disappears (empty list means not found)', async () => {
    const getPrinters = vi.fn().mockResolvedValue([printerInfo('EPSON TM-T20III')])
    const { controller, onChange, scheduler } = makeController({ getPrinters })

    controller.start()
    await flush()
    expect(onChange).toHaveBeenLastCalledWith([{ name: 'EPSON TM-T20III', isDefault: true }])

    getPrinters.mockResolvedValue([])
    const poll = scheduler.jobs.find((j: Scheduled) => j.delayMs === 60_000 && !j.cancelled)
    poll?.callback()
    await flush()
    expect(onChange).toHaveBeenLastCalledWith([])

    controller.stop()
  })

  it('does not report when there is no paired device yet', async () => {
    const getPrinters = vi.fn().mockResolvedValue([printerInfo('EPSON TM-T20III')])
    const { controller, fetchFn, tokenManager, onChange } = makeController({
      getPrinters,
      tokenManager: makeTokenManager({ ok: false, error: 'no_device' }),
    })

    controller.start()
    await flush()

    expect(fetchFn).not.toHaveBeenCalled()
    expect(onChange).not.toHaveBeenCalled()
    expect(tokenManager.getToken).toHaveBeenCalled()

    controller.stop()
  })

  it('marks the device revoked when the server reports DEVICE_REVOKED', async () => {
    const getPrinters = vi.fn().mockResolvedValue([printerInfo('EPSON TM-T20III')])
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValue(jsonResponse({ error: { code: 'DEVICE_REVOKED' } }, 401))
    const { controller, tokenManager } = makeController({ getPrinters, fetchFn })

    controller.start()
    await flush()

    expect(tokenManager.markRevoked).toHaveBeenCalledTimes(1)

    controller.stop()
  })

  it('does not crash and keeps polling when listing printers throws', async () => {
    const getPrinters = vi.fn().mockRejectedValue(new Error('webContents gone'))
    const { controller, fetchFn, scheduler } = makeController({ getPrinters })

    controller.start()
    await flush()

    expect(fetchFn).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ body: JSON.stringify({ printers: [] }) }),
    )
    expect(scheduler.jobs.find((j: Scheduled) => j.delayMs === 60_000 && !j.cancelled)).toBeTruthy()

    controller.stop()
  })
})

describe('PrintersController retries and restarts', () => {
  it('sends the list again when the server did not take it', async () => {
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue(jsonResponse({}))
    const { controller, scheduler } = makeController({ fetchFn })

    controller.start()
    await flush()
    scheduler.jobs.at(-1)?.callback()
    await flush()

    expect(fetchFn).toHaveBeenCalledTimes(2)
    controller.stop()
  })

  it('reports again after a restart', async () => {
    const { controller, fetchFn } = makeController()

    controller.start()
    await flush()
    controller.stop()
    controller.start()
    await flush()

    expect(fetchFn).toHaveBeenCalledTimes(2)
    controller.stop()
  })
})
