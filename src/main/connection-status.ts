import {
  deriveConnectionStatus,
  type ConnectionStatus,
  type RealtimeStatus,
} from '../shared/connection-status'

export class ConnectionStatusService {
  private realtime: RealtimeStatus = 'connecting'
  private printersKnown = false
  private printersPresent = false
  private current: ConnectionStatus = 'connecting'
  private readonly listeners = new Set<(status: ConnectionStatus) => void>()

  get(): ConnectionStatus {
    return this.current
  }

  setRealtimeStatus(status: RealtimeStatus): void {
    this.realtime = status
    this.publish()
  }

  setPrinters(known: boolean, present: boolean): void {
    this.printersKnown = known
    this.printersPresent = present
    this.publish()
  }

  subscribe(listener: (status: ConnectionStatus) => void): () => void {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  private publish(): void {
    const status = deriveConnectionStatus({
      connecting:
        this.realtime === 'connecting' ||
        this.realtime === 'no_device' ||
        this.realtime === 'revoked',
      online: this.realtime !== 'no_internet',
      apiReachable: this.realtime !== 'server_unreachable',
      printersKnown: this.printersKnown,
      printersPresent: this.printersPresent,
    })
    if (status === this.current) return
    this.current = status
    for (const listener of this.listeners) listener(status)
  }
}
