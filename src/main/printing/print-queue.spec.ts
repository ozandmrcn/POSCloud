import { describe, expect, it, vi } from 'vitest'
import type { PrintJob } from '../print-jobs-api'
import { MAX_DONE, PrintQueue, PrintTimeoutError, type PrintQueueOptions } from './print-queue'
import type { PrintState, PrintStore } from './print-store'

function job(id: string, overrides: Partial<PrintJob> = {}): PrintJob {
  return {
    id,
    stationId: null,
    stationName: 'Mutfak',
    deviceId: null,
    printerName: 'POS-80',
    paperWidth: 80,
    copies: 1,
    kind: 'KITCHEN_TICKET',
    status: 'QUEUED',
    billId: null,
    receiptId: null,
    payload: null,
    attempts: 0,
    errorCode: null,
    reprintOfId: null,
    late: false,
    createdAt: `2026-12-26T10:00:${id.padStart(2, '0')}.000Z`,
    deliveredAt: null,
    printedAt: null,
    ...overrides,
  }
}

function memoryStore(): PrintStore {
  let saved: PrintState = { queue: [], done: [] }
  return {
    load: () => structuredClone(saved),
    save: (state) => {
      saved = structuredClone(state)
    },
  }
}

function makeQueue(overrides: Partial<PrintQueueOptions> = {}) {
  const printed: string[] = []
  const options: PrintQueueOptions = {
    store: memoryStore(),
    listPrinters: () => Promise.resolve(['POS-80']),
    render: (item) => item.id,
    print: (html) => {
      printed.push(html)
      return Promise.resolve()
    },
    report: vi.fn(() => Promise.resolve('ok' as const)),
    wait: () => Promise.resolve(),
    ...overrides,
  }
  return { queue: new PrintQueue(options), options, printed }
}

const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 10))

describe('PrintQueue', () => {
  it('prints oldest first and ignores a job it already has', async () => {
    const { queue, printed } = makeQueue()
    queue.add([job('2'), job('1'), job('2')])
    queue.start()
    await settle()
    expect(printed).toEqual(['1', '2'])
  })

  it('never prints a finished id again, even after a restart', async () => {
    const first = makeQueue()
    first.queue.start()
    first.queue.add([job('1')])
    await settle()

    const second = makeQueue({ store: first.options.store })
    second.queue.start()
    second.queue.add([job('1', { status: 'DELIVERED' })])
    await settle()

    expect(second.printed).toEqual([])
    expect(second.options.report).toHaveBeenCalledTimes(1)
  })

  it('keeps waiting jobs across a restart', async () => {
    const first = makeQueue()
    first.queue.add([job('1')])
    const second = makeQueue({ store: first.options.store })
    second.queue.start()
    await settle()
    expect(second.printed).toEqual(['1'])
  })

  it('tries three times, then reports the failure', async () => {
    const print = vi.fn(() => Promise.reject(new Error('jam')))
    const { queue } = makeQueue({ print })
    queue.start()
    queue.add([job('1')])
    await settle()
    expect(print).toHaveBeenCalledTimes(3)
    expect(queue.recent(1)[0]).toMatchObject({ status: 'FAILED', errorCode: 'PRINTER_ERROR' })
  })

  it('does not try again after a timeout', async () => {
    const print = vi.fn(() => Promise.reject(new PrintTimeoutError()))
    const { queue } = makeQueue({ print })
    queue.start()
    queue.add([job('1')])
    await settle()
    expect(print).toHaveBeenCalledTimes(1)
  })

  it('reports a missing printer', async () => {
    const { queue } = makeQueue({ listPrinters: () => Promise.resolve([]) })
    queue.start()
    queue.add([job('1')])
    await settle()
    expect(queue.recent(1)[0]?.errorCode).toBe('PRINTER_NOT_FOUND')
  })

  it('prints every copy', async () => {
    const { queue, printed } = makeQueue()
    queue.start()
    queue.add([job('1', { copies: 3 })])
    await settle()
    expect(printed).toEqual(['1', '1', '1'])
  })

  it('takes fifty jobs at once', async () => {
    const { queue, printed } = makeQueue()
    queue.start()
    queue.add(Array.from({ length: 50 }, (_, index) => job(String(index))))
    await settle()
    expect(printed).toHaveLength(50)
    expect(queue.recent(MAX_DONE)).toHaveLength(50)
  })

  it('drops waiting jobs on reset', async () => {
    const { queue, printed } = makeQueue()
    queue.add([job('1')])
    queue.reset()
    queue.start()
    await settle()
    expect(printed).toEqual([])
  })
})
