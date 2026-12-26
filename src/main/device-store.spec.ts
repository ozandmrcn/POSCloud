import { beforeEach, describe, expect, it, vi } from 'vitest'

const encryptString = vi.hoisted(() =>
  vi.fn((value: string) => Promise.resolve(Buffer.from(`ENCRYPTED:${value}`, 'utf8'))),
)
const decryptString = vi.hoisted(() =>
  vi.fn((value: Buffer) =>
    Promise.resolve({
      result: value.toString('utf8').replace(/^ENCRYPTED:/, ''),
      shouldReEncrypt: false,
    }),
  ),
)
const fsState = vi.hoisted(() => ({
  writeFileSync: vi.fn(),
  readFileSync: vi.fn(),
  existsSync: vi.fn(),
  unlinkSync: vi.fn(),
}))

vi.mock('electron', () => ({
  safeStorage: { encryptStringAsync: encryptString, decryptStringAsync: decryptString },
}))

vi.mock('node:fs', () => fsState)

import { DeviceStore } from './device-store'

const filePath = 'device.json'
const credentials = {
  deviceId: '00000000-0000-4000-8000-000000000001',
  deviceSecret: 'super-secret-device-credential',
}

describe('DeviceStore', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('saves the secret only through safeStorage and never writes it in plain text', async () => {
    const store = new DeviceStore(filePath)

    await store.save(credentials)

    expect(encryptString).toHaveBeenCalledTimes(1)
    expect(encryptString).toHaveBeenCalledWith(credentials.deviceSecret)
    expect(fsState.writeFileSync).toHaveBeenCalledTimes(1)

    const [writtenPath, payload, encoding] = fsState.writeFileSync.mock.calls[0] as unknown as [
      string,
      string,
      string,
    ]
    expect(writtenPath).toBe(filePath)
    expect(encoding).toBe('utf8')
    expect(payload).not.toContain(credentials.deviceSecret)

    const parsed = JSON.parse(payload) as { deviceId: string; secret: string }
    expect(parsed.deviceId).toBe(credentials.deviceId)
    expect(parsed.secret).toBe(
      Buffer.from(`ENCRYPTED:${credentials.deviceSecret}`, 'utf8').toString('base64'),
    )
    expect(parsed.secret).not.toContain(credentials.deviceSecret)
  })

  it('loads by decrypting the stored secret and returns null for missing or invalid files', async () => {
    const store = new DeviceStore(filePath)

    fsState.existsSync.mockReturnValue(false)
    expect(await store.load()).toBeNull()

    fsState.existsSync.mockReturnValue(true)
    fsState.readFileSync.mockReturnValue(
      JSON.stringify({
        deviceId: credentials.deviceId,
        secret: Buffer.from(`ENCRYPTED:${credentials.deviceSecret}`, 'utf8').toString('base64'),
      }),
    )
    expect(await store.load()).toEqual(credentials)
    expect(decryptString).toHaveBeenCalledTimes(1)

    fsState.readFileSync.mockReturnValue('not-json')
    expect(await store.load()).toBeNull()

    fsState.readFileSync.mockReturnValue(JSON.stringify({ deviceId: credentials.deviceId }))
    expect(await store.load()).toBeNull()
  })

  it('returns null when decryption fails instead of exposing broken data', async () => {
    const store = new DeviceStore(filePath)
    fsState.existsSync.mockReturnValue(true)
    fsState.readFileSync.mockReturnValue(
      JSON.stringify({ deviceId: credentials.deviceId, secret: 'bm90LXZhbGlk' }),
    )
    decryptString.mockRejectedValueOnce(new Error('decrypt failed'))

    expect(await store.load()).toBeNull()
  })

  it('clears the stored file only when it exists', () => {
    const store = new DeviceStore(filePath)

    fsState.existsSync.mockReturnValue(false)
    store.clear()
    expect(fsState.unlinkSync).not.toHaveBeenCalled()

    fsState.existsSync.mockReturnValue(true)
    store.clear()
    expect(fsState.unlinkSync).toHaveBeenCalledWith(filePath)
  })
})
