import type { IpcMain, IpcMainInvokeEvent } from 'electron'
import type { IpcChannel, IpcContract } from '../shared/ipc'
import type { ArgsParser } from './ipc-validation'
import { isAppUrl } from './security'

export type IpcHandlers = {
  [C in IpcChannel]: {
    parse: ArgsParser<IpcContract[C]['args']>
    run: (
      ...args: IpcContract[C]['args']
    ) => IpcContract[C]['result'] | Promise<IpcContract[C]['result']>
  }
}

/** Registers every handler; calls from anything but the app's own main frame are refused. */
export function registerIpc(
  ipcMain: Pick<IpcMain, 'handle'>,
  handlers: IpcHandlers,
  appUrl: string,
): void {
  for (const channel of Object.keys(handlers) as IpcChannel[]) {
    const { parse, run } = handlers[channel]
    ipcMain.handle(channel, (event: IpcMainInvokeEvent, ...args: unknown[]) => {
      const frame = event.senderFrame
      if (!frame || frame.parent !== null || !isAppUrl(frame.url, appUrl)) {
        throw new Error('Untrusted IPC sender')
      }
      return (run as (...parsed: unknown[]) => unknown)(...parse(args))
    })
  }
}
