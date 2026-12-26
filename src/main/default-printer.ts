import { execFile } from 'node:child_process'

// Electron no longer says which printer is the default, so it is read from the user's Windows settings.
const DEVICE_KEY = 'HKCU\\Software\\Microsoft\\Windows NT\\CurrentVersion\\Windows'

/** The value looks like `Device    REG_SZ    EPSON TM-T20III,winspool,Ne01:`. */
export function parseDefaultPrinter(output: string): string | null {
  const match = /^\s*Device\s+REG_SZ\s+([^,\r\n]+),/m.exec(output)
  return match?.[1]?.trim() || null
}

/** The name of the Windows default printer, or null when there is none. */
export function readDefaultPrinter(): Promise<string | null> {
  return new Promise((resolve) => {
    execFile(
      'reg',
      ['query', DEVICE_KEY, '/v', 'Device'],
      { windowsHide: true, timeout: 5_000 },
      (error, stdout) => resolve(error ? null : parseDefaultPrinter(stdout)),
    )
  })
}
