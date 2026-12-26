import { safeStorage } from 'electron'
import { readFileSync, writeFileSync, existsSync, unlinkSync } from 'node:fs'

export interface DeviceCredentials {
  deviceId: string
  deviceSecret: string
}

export class DeviceStore {
  constructor(private readonly filePath: string) {}

  async save(creds: DeviceCredentials): Promise<void> {
    const encrypted = await safeStorage.encryptStringAsync(creds.deviceSecret)
    const payload = JSON.stringify({
      deviceId: creds.deviceId,
      secret: encrypted.toString('base64'),
    })
    writeFileSync(this.filePath, payload, 'utf8')
  }

  /** True when a credential is stored; it is not decrypted here. */
  has(): boolean {
    return this.read() !== null
  }

  async load(): Promise<DeviceCredentials | null> {
    const stored = this.read()
    if (!stored) return null
    try {
      const { result, shouldReEncrypt } = await safeStorage.decryptStringAsync(
        Buffer.from(stored.secret, 'base64'),
      )
      const credentials = { deviceId: stored.deviceId, deviceSecret: result }
      // Windows may rotate its key; the secret is then written again with the new one.
      if (shouldReEncrypt) await this.save(credentials)
      return credentials
    } catch {
      return null
    }
  }

  private read(): { deviceId: string; secret: string } | null {
    if (!existsSync(this.filePath)) return null
    try {
      const raw = JSON.parse(readFileSync(this.filePath, 'utf8')) as {
        deviceId?: unknown
        secret?: unknown
      }
      if (typeof raw.deviceId !== 'string' || typeof raw.secret !== 'string') return null
      return { deviceId: raw.deviceId, secret: raw.secret }
    } catch {
      return null
    }
  }

  clear(): void {
    if (existsSync(this.filePath)) unlinkSync(this.filePath)
  }
}
