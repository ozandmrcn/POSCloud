import { safeStorage } from 'electron'
import { readFileSync, writeFileSync, existsSync, unlinkSync } from 'node:fs'

export interface DeviceCredentials {
  deviceId: string
  deviceSecret: string
}

export class DeviceStore {
  constructor(private readonly filePath: string) {}

  save(creds: DeviceCredentials): void {
    const payload = JSON.stringify({
      deviceId: creds.deviceId,
      secret: safeStorage.encryptString(creds.deviceSecret).toString('base64'),
    })
    writeFileSync(this.filePath, payload, 'utf8')
  }

  load(): DeviceCredentials | null {
    if (!existsSync(this.filePath)) return null
    try {
      const raw = JSON.parse(readFileSync(this.filePath, 'utf8')) as {
        deviceId?: unknown
        secret?: unknown
      }
      if (typeof raw.deviceId !== 'string' || typeof raw.secret !== 'string') return null
      const secret = safeStorage.decryptString(Buffer.from(raw.secret, 'base64'))
      return { deviceId: raw.deviceId, deviceSecret: secret }
    } catch {
      return null
    }
  }

  clear(): void {
    if (existsSync(this.filePath)) unlinkSync(this.filePath)
  }
}
