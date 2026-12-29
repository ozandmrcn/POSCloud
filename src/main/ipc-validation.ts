// The renderer is not trusted: every argument it sends is checked here before it is used.
import type { LoginInput, PaperWidth, StationRoute } from '../shared/ipc'

export class IpcValidationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'IpcValidationError'
  }
}

export type ArgsParser<Args extends unknown[]> = (args: unknown[]) => Args

export const noArgs: ArgsParser<[]> = (args) => {
  if (args.length !== 0) throw new IpcValidationError('Expected no arguments')
  return []
}

export function singleArg<T>(isValid: (value: unknown) => value is T): ArgsParser<[T]> {
  return (args) => {
    const [value] = args
    // The message never echoes the value: it could be a password later on.
    if (args.length !== 1 || !isValid(value)) throw new IpcValidationError('Invalid argument')
    return [value]
  }
}

export function isLoginInput(value: unknown): value is LoginInput {
  if (typeof value !== 'object' || value === null) return false
  const record = value as Record<string, unknown>
  if (typeof record.email !== 'string' || typeof record.password !== 'string') return false
  const email = record.email.trim()
  return (
    email.length >= 1 &&
    email.length <= 254 &&
    record.password.length >= 1 &&
    record.password.length <= 128
  )
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID.test(value)
}

export function isDisplayId(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value)
}

export function isBoolean(value: unknown): value is boolean {
  return typeof value === 'boolean'
}

export function isStationRoute(value: unknown): value is StationRoute | null {
  if (value === null) return true
  if (typeof value !== 'object') return false
  const record = value as Record<string, unknown>
  return (
    isPrinterName(record.printerName) &&
    isPaperWidth(record.paperWidth) &&
    typeof record.copies === 'number' &&
    [1, 2, 3].includes(record.copies) &&
    Object.keys(record).length === 3
  )
}

export function isPrinterName(value: unknown): value is string {
  return typeof value === 'string' && value.length >= 1 && value.length <= 200
}

export function isPaperWidth(value: unknown): value is PaperWidth {
  return value === 58 || value === 80
}

export function twoArgs<A, B>(
  isFirst: (value: unknown) => value is A,
  isSecond: (value: unknown) => value is B,
): ArgsParser<[A, B]> {
  return (args) => {
    const [first, second] = args
    if (args.length !== 2 || !isFirst(first) || !isSecond(second)) {
      throw new IpcValidationError('Invalid argument')
    }
    return [first, second]
  }
}
