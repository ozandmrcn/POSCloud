import type { PosCloudApi } from '../../shared/ipc'

declare global {
  interface Window {
    posCloud: PosCloudApi
  }
}
