import type { IpcMain, IpcMainInvokeEvent } from 'electron'
import { describe, expect, it } from 'vitest'
import { registerIpc, type IpcHandlers } from './ipc'
import { IpcValidationError, isLoginInput, noArgs, singleArg } from './ipc-validation'
import { isStationRoute, isUuid, twoArgs } from './ipc-validation'

const appUrl = 'file:///C:/app/out/renderer/index.html'
const isText = (value: unknown): value is string => typeof value === 'string'

describe('argument parsers', () => {
  it('noArgs refuses extra arguments', () => {
    expect(noArgs([])).toEqual([])
    expect(() => noArgs(['extra'])).toThrow(IpcValidationError)
  })

  it('singleArg accepts exactly one valid value', () => {
    const parse = singleArg(isText)
    expect(parse(['a'])).toEqual(['a'])
    expect(() => parse([])).toThrow(IpcValidationError)
    expect(() => parse([1])).toThrow(IpcValidationError)
    expect(() => parse(['a', 'b'])).toThrow(IpcValidationError)
  })

  it('validates login input without echoing the password on failure', () => {
    const parse = singleArg(isLoginInput)
    expect(parse([{ email: 'owner@example.test', password: 'secret-value' }])).toEqual([
      { email: 'owner@example.test', password: 'secret-value' },
    ])
    expect(() => parse([{ email: '', password: 'secret-value' }])).toThrow(IpcValidationError)
    try {
      parse([{ email: 'owner@example.test', password: 'x'.repeat(129) }])
      throw new Error('Expected validation error')
    } catch (error) {
      expect(error).toBeInstanceOf(IpcValidationError)
      expect((error as Error).message).not.toContain('xxx')
    }
  })
})

describe('registerIpc', () => {
  type Listener = (event: IpcMainInvokeEvent, ...args: unknown[]) => unknown

  function register(): Listener {
    let listener: Listener | undefined
    const ipcMain: Pick<IpcMain, 'handle'> = {
      handle: (_channel, registered) => {
        listener = registered
      },
    }
    const handlers = { 'app:getInfo': { parse: noArgs, run: () => ({ version: '1.2.3' }) } }
    registerIpc(ipcMain, handlers as unknown as IpcHandlers, appUrl)
    if (!listener) throw new Error('No handler registered')
    return listener
  }

  function eventFrom(url: string, parent: object | null = null): IpcMainInvokeEvent {
    return { senderFrame: { url, parent } } as unknown as IpcMainInvokeEvent
  }

  it('answers the app page', () => {
    expect(register()(eventFrom(appUrl))).toEqual({ version: '1.2.3' })
  })

  it('refuses another page, a child frame and a missing frame', () => {
    const listener = register()
    expect(() => listener(eventFrom('https://example.com/'))).toThrow('Untrusted')
    expect(() => listener(eventFrom(appUrl, {}))).toThrow('Untrusted')
    expect(() => listener({ senderFrame: null } as unknown as IpcMainInvokeEvent)).toThrow(
      'Untrusted',
    )
  })

  it('refuses bad arguments', () => {
    expect(() => register()(eventFrom(appUrl), 'extra')).toThrow(IpcValidationError)
  })
})

describe('station arguments', () => {
  const parse = twoArgs(isUuid, isStationRoute)
  const id = '00000000-0000-4000-8000-000000000001'

  it('accepts a route or its removal and nothing else', () => {
    const route = { printerName: 'POS-80', paperWidth: 80, copies: 1 }
    expect(parse([id, route])).toEqual([id, route])
    expect(parse([id, null])).toEqual([id, null])
    expect(() => parse([id, { ...route, copies: 9 }])).toThrow()
    expect(() => parse([id, { ...route, deviceId: id }])).toThrow()
    expect(() => parse(['x', null])).toThrow()
  })
})
