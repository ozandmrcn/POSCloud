import type { BusinessSummary } from '../shared/ipc'

// Holds short-lived user tokens only in memory during sign-in and business selection.
// Never written to disk; discarded as soon as the PC is paired.
export interface PendingUserSession {
  accessToken: string
  refreshToken: string
  businesses: BusinessSummary[]
}

export class MemorySessionStore {
  private session: PendingUserSession | null = null

  set(session: PendingUserSession): void {
    this.session = session
  }

  get(): PendingUserSession | null {
    return this.session
  }

  clear(): void {
    this.session = null
  }
}
