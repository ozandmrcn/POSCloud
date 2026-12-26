import { describe, expect, it } from 'vitest'
import { parseDefaultPrinter } from './default-printer'

describe('parseDefaultPrinter', () => {
  it('reads the printer name from the registry output', () => {
    const output =
      '\r\nHKEY_CURRENT_USER\\Software\r\n    Device    REG_SZ    EPSON TM-T20III,winspool,Ne01:\r\n'
    expect(parseDefaultPrinter(output)).toBe('EPSON TM-T20III')
  })

  it('returns null when there is no default printer', () => {
    expect(parseDefaultPrinter('')).toBeNull()
  })
})
